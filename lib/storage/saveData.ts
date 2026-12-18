/**
 * The dog's save data, kept on the phone in SQLite. Routes and tiles
 * never leave the device in phase 1. Uses expo-sqlite's synchronous API
 * on purpose: the background location task (which can run headless, with
 * no screen mounted) and the screens share one connection, and each write
 * is a few rows inside one transaction.
 */
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { PRIVACY_ZONE_MEMORY_MS } from '../game/config';
import type { LatLng } from '../game/geo';
import type { TileState } from '../game/marks';
import type { TileId } from '../game/tiles';
import type { WalkProgress, WalkSummary } from '../game/walkEngine';

const SCHEMA_VERSION = 1;

let db: SQLiteDatabase | null = null;

function database(): SQLiteDatabase {
  if (db) return db;
  const opened = openDatabaseSync('territory.db');
  opened.execSync('PRAGMA journal_mode = WAL;');
  const row = opened.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  if ((row?.user_version ?? 0) < SCHEMA_VERSION) {
    opened.withTransactionSync(() => {
      opened.execSync(`
        CREATE TABLE IF NOT EXISTS tiles (
          tile TEXT PRIMARY KEY NOT NULL,
          last_visited_at INTEGER NOT NULL,
          marked_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS walks (
          id TEXT PRIMARY KEY NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('active', 'done')),
          started_at INTEGER NOT NULL,
          ended_at INTEGER,
          start_lat REAL, start_lng REAL,
          end_lat REAL, end_lng REAL,
          progress_json TEXT NOT NULL,
          summary_json TEXT,
          rare_item_ids_json TEXT
        );
        CREATE INDEX IF NOT EXISTS walks_started_at ON walks (started_at);
        CREATE TABLE IF NOT EXISTS walk_points (
          walk_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          lat REAL NOT NULL,
          lng REAL NOT NULL,
          t INTEGER NOT NULL,
          too_fast INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (walk_id, seq)
        );
        CREATE TABLE IF NOT EXISTS wallet (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          bones INTEGER NOT NULL DEFAULT 0,
          rare_progress INTEGER NOT NULL DEFAULT 0,
          last_walk_day TEXT
        );
        INSERT OR IGNORE INTO wallet (id) VALUES (1);
        CREATE TABLE IF NOT EXISTS rare_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          item_id TEXT NOT NULL,
          walk_id TEXT NOT NULL,
          earned_at INTEGER NOT NULL
        );
        PRAGMA user_version = ${SCHEMA_VERSION};
      `);
    });
  }
  db = opened;
  return opened;
}

// --- change notifications, so hooks re-read after a write ---------------

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeToSaveData(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  for (const listener of listeners) listener();
}

// --- tiles --------------------------------------------------------------

type TileRow = { tile: string; last_visited_at: number; marked_at: number | null };

const toTileState = (r: TileRow): TileState => ({
  tile: r.tile,
  lastVisitedAt: r.last_visited_at,
  markedAt: r.marked_at,
});

export function getTile(tile: TileId): TileState | undefined {
  const row = database().getFirstSync<TileRow>('SELECT * FROM tiles WHERE tile = ?', tile);
  return row ? toTileState(row) : undefined;
}

/** Tiles with a mark placed after `since` (i.e. marks that haven't faded yet). */
export function getMarkedTiles(since: number): TileState[] {
  return database()
    .getAllSync<TileRow>('SELECT * FROM tiles WHERE marked_at IS NOT NULL AND marked_at > ?', since)
    .map(toTileState);
}

// --- walks --------------------------------------------------------------

export type WalkRow = {
  id: string;
  status: 'active' | 'done';
  started_at: number;
  ended_at: number | null;
  progress_json: string;
  summary_json: string | null;
  rare_item_ids_json: string | null;
};

export type SavedWalk = {
  id: string;
  status: 'active' | 'done';
  startedAt: number;
  endedAt: number | null;
  progress: WalkProgress;
  summary: WalkSummary | null;
  rareItemIds: string[];
};

function toSavedWalk(row: WalkRow): SavedWalk {
  return {
    id: row.id,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    progress: JSON.parse(row.progress_json) as WalkProgress,
    summary: row.summary_json ? (JSON.parse(row.summary_json) as WalkSummary) : null,
    rareItemIds: row.rare_item_ids_json ? (JSON.parse(row.rare_item_ids_json) as string[]) : [],
  };
}

export function getActiveWalk(): SavedWalk | null {
  const row = database().getFirstSync<WalkRow>(
    "SELECT * FROM walks WHERE status = 'active' ORDER BY started_at DESC LIMIT 1",
  );
  return row ? toSavedWalk(row) : null;
}

export function getWalk(id: string): SavedWalk | null {
  const row = database().getFirstSync<WalkRow>('SELECT * FROM walks WHERE id = ?', id);
  return row ? toSavedWalk(row) : null;
}

export function createWalk(id: string, progress: WalkProgress): void {
  database().runSync(
    "INSERT INTO walks (id, status, started_at, progress_json) VALUES (?, 'active', ?, ?)",
    id,
    progress.startedAt,
    JSON.stringify(progress),
  );
  notify();
}

/** Saves a walk's progress and the fixes that produced it, atomically. */
/** Removes a walk that never got going (tracking failed to start). */
export function deleteWalk(id: string): void {
  const d = database();
  d.withTransactionSync(() => {
    d.runSync("DELETE FROM walks WHERE id = ? AND status = 'active'", id);
    d.runSync('DELETE FROM walk_points WHERE walk_id = ? AND NOT EXISTS (SELECT 1 FROM walks WHERE id = ?)', id, id);
  });
  notify();
}

export function saveWalkProgress(
  id: string,
  progress: WalkProgress,
  points: { lat: number; lng: number; t: number; tooFast: boolean }[],
): void {
  const d = database();
  d.withTransactionSync(() => {
    const next = d.getFirstSync<{ n: number }>(
      'SELECT COALESCE(MAX(seq) + 1, 0) AS n FROM walk_points WHERE walk_id = ?',
      id,
    );
    let seq = next?.n ?? 0;
    for (const p of points) {
      d.runSync(
        'INSERT INTO walk_points (walk_id, seq, lat, lng, t, too_fast) VALUES (?, ?, ?, ?, ?, ?)',
        id,
        seq++,
        p.lat,
        p.lng,
        p.t,
        p.tooFast ? 1 : 0,
      );
    }
    d.runSync(
      "UPDATE walks SET progress_json = ?, start_lat = ?, start_lng = ? WHERE id = ? AND status = 'active'",
      JSON.stringify(progress),
      progress.start?.lat ?? null,
      progress.start?.lng ?? null,
      id,
    );
  });
  notify();
}

export type RoutePoint = { lat: number; lng: number; t: number; tooFast: boolean };

/** Finished walks, newest first: the owner's private walk history. */
export function getRecentWalks(limit: number): SavedWalk[] {
  return database()
    .getAllSync<WalkRow>(
      "SELECT * FROM walks WHERE status = 'done' ORDER BY started_at DESC LIMIT ?",
      limit,
    )
    .map(toSavedWalk);
}

export function getRoute(walkId: string): RoutePoint[] {
  return database()
    .getAllSync<{ lat: number; lng: number; t: number; too_fast: number }>(
      'SELECT lat, lng, t, too_fast FROM walk_points WHERE walk_id = ? ORDER BY seq',
      walkId,
    )
    .map((r) => ({ lat: r.lat, lng: r.lng, t: r.t, tooFast: r.too_fast === 1 }));
}

/**
 * Start and end points of recent walks: the privacy zones no marks are
 * ever placed in. Kept on the phone only.
 */
export function getPrivacyCenters(now: number): LatLng[] {
  const rows = database().getAllSync<{
    start_lat: number | null;
    start_lng: number | null;
    end_lat: number | null;
    end_lng: number | null;
  }>(
    'SELECT start_lat, start_lng, end_lat, end_lng FROM walks WHERE started_at > ?',
    now - PRIVACY_ZONE_MEMORY_MS,
  );
  const centers: LatLng[] = [];
  for (const r of rows) {
    if (r.start_lat != null && r.start_lng != null) centers.push({ lat: r.start_lat, lng: r.start_lng });
    if (r.end_lat != null && r.end_lng != null) centers.push({ lat: r.end_lat, lng: r.end_lng });
  }
  return centers;
}

// --- wallet -------------------------------------------------------------

export type Wallet = { bones: number; rareProgress: number; lastWalkDay: string | null; rareItemCount: number };

export function getWallet(): Wallet {
  const d = database();
  const w = d.getFirstSync<{ bones: number; rare_progress: number; last_walk_day: string | null }>(
    'SELECT bones, rare_progress, last_walk_day FROM wallet WHERE id = 1',
  );
  const rare = d.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM rare_items');
  return {
    bones: w?.bones ?? 0,
    rareProgress: w?.rare_progress ?? 0,
    lastWalkDay: w?.last_walk_day ?? null,
    rareItemCount: rare?.n ?? 0,
  };
}

export type RareItemRow = { id: number; itemId: string; walkId: string; earnedAt: number };

export function getRareItems(): RareItemRow[] {
  return database()
    .getAllSync<{ id: number; item_id: string; walk_id: string; earned_at: number }>(
      'SELECT * FROM rare_items ORDER BY earned_at DESC',
    )
    .map((r) => ({ id: r.id, itemId: r.item_id, walkId: r.walk_id, earnedAt: r.earned_at }));
}

/**
 * Ends a walk in one transaction: writes the fresh marks, pays out bones
 * and rare items, and stores the summary for the recap screen. Returns
 * false (and changes nothing) if the walk was already finished.
 */
export function completeWalk(args: {
  walkId: string;
  progress: WalkProgress;
  summary: WalkSummary;
  end: LatLng | null;
  rareItemIds: string[];
  walkDay: string;
}): boolean {
  const d = database();
  let done = false;
  d.withTransactionSync(() => {
    const row = d.getFirstSync<{ status: string }>('SELECT status FROM walks WHERE id = ?', args.walkId);
    if (row?.status !== 'active') return;

    for (const t of args.summary.tileUpdates) {
      d.runSync(
        `INSERT INTO tiles (tile, last_visited_at, marked_at) VALUES (?, ?, ?)
         ON CONFLICT (tile) DO UPDATE SET
           last_visited_at = MAX(last_visited_at, excluded.last_visited_at),
           marked_at = MAX(COALESCE(marked_at, 0), excluded.marked_at)`,
        t.tile,
        t.lastVisitedAt,
        t.markedAt,
      );
    }
    d.runSync(
      `UPDATE wallet SET
         bones = bones + ?,
         rare_progress = ?,
         last_walk_day = CASE WHEN ? THEN ? ELSE last_walk_day END
       WHERE id = 1`,
      args.summary.rewards.bones,
      args.summary.rewards.rareProgressAfter,
      args.summary.qualifies ? 1 : 0,
      args.walkDay,
    );
    for (const itemId of args.rareItemIds) {
      d.runSync(
        'INSERT INTO rare_items (item_id, walk_id, earned_at) VALUES (?, ?, ?)',
        itemId,
        args.walkId,
        args.summary.endedAt,
      );
    }
    d.runSync(
      `UPDATE walks SET status = 'done', ended_at = ?, end_lat = ?, end_lng = ?,
         progress_json = ?, summary_json = ?, rare_item_ids_json = ?
       WHERE id = ?`,
      args.summary.endedAt,
      args.end?.lat ?? null,
      args.end?.lng ?? null,
      JSON.stringify(args.progress),
      JSON.stringify(args.summary),
      JSON.stringify(args.rareItemIds),
      args.walkId,
    );
    done = true;
  });
  if (done) notify();
  return done;
}
