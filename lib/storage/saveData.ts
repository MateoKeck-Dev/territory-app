/**
 * The dog's save data, kept on the phone in SQLite. Routes and tiles
 * never leave the device in phase 1. Uses expo-sqlite's synchronous API
 * on purpose: the background location task (which can run headless, with
 * no screen mounted) and the screens share one connection, and each write
 * is a few rows inside one transaction.
 */
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { BONES_PER_SNIFF, MARK_LIFETIME_MS, PRIVACY_RADIUS_M, PRIVACY_ZONE_MEMORY_MS, SNIFF_SEND_WITHIN_MS } from '../game/config';
import { isNearAny, type LatLng } from '../game/geo';
import type { TileState } from '../game/marks';
import { tileCenter, type TileId } from '../game/tiles';
import type { Sniff, WalkProgress, WalkSummary } from '../game/walkEngine';
import { STARTER_DEN, catalogueItem, denItem, outfitItem, type OutfitSlot, type Surface } from '../den/catalogue';
import { canPlace, type Placement } from '../den/grid';
import { planPurchase, type PurchasePlan, type RareInstance } from '../den/shop';
import { pickRareItems } from '../game/rareItems';
import { sanitizeLook, sanitizeName, type FriendCard } from '../social/friendCards';
import { localDayKey } from '../game/rewards';
import {
  RECENTLY_VISITED_MS,
  achievementStates,
  periodKey,
  pickTargetTile,
  questStates,
  rewardSeed,
  startOfPeriod,
  type AchievementState,
  type Lifetime,
  type QuestState,
  type Reward,
  type WalkFact,
} from '../quests/quests';

const SCHEMA_VERSION = 4;

let db: SQLiteDatabase | null = null;

function database(): SQLiteDatabase {
  if (db) return db;
  const opened = openDatabaseSync('territory.db');
  opened.execSync('PRAGMA journal_mode = WAL;');
  const row = opened.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version < 1) {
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
        PRAGMA user_version = 1;
      `);
    });
  }
  if (version < 2) {
    // Phase 2: the den, the store and outfits.
    opened.withTransactionSync(() => {
      opened.execSync(`
        ALTER TABLE rare_items ADD COLUMN traded_at INTEGER;
        CREATE TABLE IF NOT EXISTS owned_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          item_id TEXT NOT NULL,
          source TEXT NOT NULL CHECK (source IN ('starter', 'bones', 'rare', 'test-purchase')),
          acquired_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS den_placements (
          instance_key TEXT PRIMARY KEY NOT NULL,
          item_id TEXT NOT NULL,
          surface TEXT NOT NULL CHECK (surface IN ('floor', 'wall', 'shelf')),
          x INTEGER NOT NULL,
          y INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS outfit_slots (
          slot TEXT PRIMARY KEY NOT NULL,
          item_id TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS purchases (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          item_id TEXT NOT NULL,
          bones INTEGER NOT NULL DEFAULT 0,
          rare_item_row_ids_json TEXT NOT NULL DEFAULT '[]',
          test_cash_price TEXT,
          at INTEGER NOT NULL
        );
      `);
      const now = Date.now();
      for (const s of STARTER_DEN) {
        const res = opened.runSync(
          "INSERT INTO owned_items (item_id, source, acquired_at) VALUES (?, 'starter', ?)",
          s.itemId,
          now,
        );
        opened.runSync(
          'INSERT INTO den_placements (instance_key, item_id, surface, x, y) VALUES (?, ?, ?, ?, ?)',
          `owned:${res.lastInsertRowId}`,
          s.itemId,
          s.surface,
          s.x,
          s.y,
        );
      }
      opened.execSync('PRAGMA user_version = 2;');
    });
  }
  if (version < 3) {
    // Phase 3: quests, achievements and friends.
    opened.withTransactionSync(() => {
      opened.execSync(`
        CREATE TABLE IF NOT EXISTS quest_rewards (
          key TEXT PRIMARY KEY NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('quest', 'achievement')),
          title TEXT NOT NULL,
          bones INTEGER NOT NULL DEFAULT 0,
          rare_item_ids_json TEXT NOT NULL DEFAULT '[]',
          walk_id TEXT,
          at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS quest_targets (
          week_key TEXT PRIMARY KEY NOT NULL,
          tile TEXT
        );
        CREATE TABLE IF NOT EXISTS friends (
          dog_id TEXT PRIMARY KEY NOT NULL,
          dog_name TEXT NOT NULL,
          look_json TEXT NOT NULL DEFAULT '{}',
          photo_path TEXT,
          updated_at INTEGER NOT NULL
        );
        PRAGMA user_version = 3;
      `);
    });
  }
  if (version < 4) {
    // Phase 3: friends' marks and sniffs.
    opened.withTransactionSync(() => {
      opened.execSync(`
        CREATE TABLE IF NOT EXISTS friend_marks (
          dog_id TEXT NOT NULL,
          tile TEXT NOT NULL,
          marked_at INTEGER NOT NULL,
          PRIMARY KEY (dog_id, tile)
        );
        CREATE INDEX IF NOT EXISTS friend_marks_tile ON friend_marks (tile);
        CREATE TABLE IF NOT EXISTS pending_sniffs (
          dog_id TEXT NOT NULL,
          tile TEXT NOT NULL,
          at INTEGER NOT NULL,
          walk_id TEXT NOT NULL,
          PRIMARY KEY (dog_id, tile, walk_id)
        );
        CREATE TABLE IF NOT EXISTS sniff_rewards (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          kind TEXT NOT NULL CHECK (kind IN ('sniffed', 'was-sniffed')),
          dog_id TEXT NOT NULL,
          dog_name TEXT NOT NULL,
          sniffs INTEGER NOT NULL,
          bones INTEGER NOT NULL,
          walk_id TEXT,
          at INTEGER NOT NULL,
          seen INTEGER NOT NULL DEFAULT 0
        );
        PRAGMA user_version = 4;
      `);
    });
  }
  if (version < 5) {
    // Bonuses for being sniffed, by the server's id, so one sent twice
    // (its reply was lost before we said we'd saved it) pays once.
    opened.withTransactionSync(() => {
      opened.execSync(`
        CREATE TABLE IF NOT EXISTS sniff_bonus_ids (
          id INTEGER PRIMARY KEY,
          acked INTEGER NOT NULL DEFAULT 0
        );
        PRAGMA user_version = 5;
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
  // A failing listener must not stop the others, or hide from the caller
  // that its write (a purchase, say) already went through.
  for (const listener of listeners) {
    try {
      listener();
    } catch (err) {
      console.warn('[save] listener failed:', err);
    }
  }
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
  const rare = d.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM rare_items WHERE traded_at IS NULL');
  return {
    bones: w?.bones ?? 0,
    rareProgress: w?.rare_progress ?? 0,
    lastWalkDay: w?.last_walk_day ?? null,
    rareItemCount: rare?.n ?? 0,
  };
}

export type RareItemRow = { id: number; itemId: string; walkId: string; earnedAt: number };

/** Rare finds the dog still has (traded-in ones are left out). */
export function getRareItems(): RareItemRow[] {
  return database()
    .getAllSync<{ id: number; item_id: string; walk_id: string; earned_at: number }>(
      'SELECT * FROM rare_items WHERE traded_at IS NULL ORDER BY earned_at DESC',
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
    // Sniffs wait here until the server has checked them; it pays both dogs.
    for (const sniff of args.summary.sniffList ?? []) {
      d.runSync(
        'INSERT OR IGNORE INTO pending_sniffs (dog_id, tile, at, walk_id) VALUES (?, ?, ?, ?)',
        sniff.dog,
        sniff.tile,
        sniff.at,
        args.walkId,
      );
    }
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

// --- den, store and outfits ---------------------------------------------

/** One owned copy of a den item or outfit. */
export type OwnedInstance = {
  instanceKey: string;
  itemId: string;
  source: 'starter' | 'bones' | 'rare' | 'test-purchase' | 'found';
  acquiredAt: number;
};

function ownedInstances(d: SQLiteDatabase): OwnedInstance[] {
  const owned = d
    .getAllSync<{ id: number; item_id: string; source: OwnedInstance['source']; acquired_at: number }>(
      'SELECT id, item_id, source, acquired_at FROM owned_items ORDER BY acquired_at DESC, id DESC',
    )
    .map((r) => ({ instanceKey: `owned:${r.id}`, itemId: r.item_id, source: r.source, acquiredAt: r.acquired_at }));
  const found = d
    .getAllSync<{ id: number; item_id: string; earned_at: number }>(
      'SELECT id, item_id, earned_at FROM rare_items WHERE traded_at IS NULL ORDER BY earned_at DESC, id DESC',
    )
    .map((r) => ({ instanceKey: `rare:${r.id}`, itemId: r.item_id, source: 'found' as const, acquiredAt: r.earned_at }));
  return [...owned, ...found];
}

function placements(d: SQLiteDatabase): Placement[] {
  return d
    .getAllSync<{ instance_key: string; item_id: string; surface: Surface; x: number; y: number }>(
      'SELECT * FROM den_placements',
    )
    .map((r) => ({ instanceKey: r.instance_key, itemId: r.item_id, surface: r.surface, x: r.x, y: r.y }));
}

function equipped(d: SQLiteDatabase): Partial<Record<OutfitSlot, string>> {
  const out: Partial<Record<OutfitSlot, string>> = {};
  for (const r of d.getAllSync<{ slot: OutfitSlot; item_id: string }>('SELECT slot, item_id FROM outfit_slots')) {
    out[r.slot] = r.item_id;
  }
  return out;
}

function rareInstances(d: SQLiteDatabase): RareInstance[] {
  const placed = new Set(placements(d).map((p) => p.instanceKey));
  const worn = new Set(Object.values(equipped(d)));
  return d
    .getAllSync<{ id: number; item_id: string; earned_at: number }>(
      'SELECT id, item_id, earned_at FROM rare_items WHERE traded_at IS NULL',
    )
    .map((r) => ({
      id: r.id,
      itemId: r.item_id,
      earnedAt: r.earned_at,
      // A worn outfit is one item, so every copy of it stays while it's worn.
      inUse: placed.has(`rare:${r.id}`) || worn.has(r.item_id),
    }));
}

export type Den = {
  placements: Placement[];
  /** Den items owned but not placed. */
  unplaced: OwnedInstance[];
};

export function getDen(): Den {
  const d = database();
  const placed = placements(d);
  const placedKeys = new Set(placed.map((p) => p.instanceKey));
  return {
    placements: placed,
    unplaced: ownedInstances(d).filter((i) => denItem(i.itemId) && !placedKeys.has(i.instanceKey)),
  };
}

/**
 * Puts an owned den item at (x, y), or moves it there. Refuses (returns
 * false) if the spot doesn't fit or the item isn't owned.
 */
export function placeItem(instanceKey: string, x: number, y: number): boolean {
  const d = database();
  let ok = false;
  d.withTransactionSync(() => {
    const inst = ownedInstances(d).find((i) => i.instanceKey === instanceKey);
    const item = inst && denItem(inst.itemId);
    if (!inst || !item) return;
    if (!canPlace(placements(d), inst.itemId, item.surface, x, y, instanceKey)) return;
    d.runSync(
      `INSERT INTO den_placements (instance_key, item_id, surface, x, y) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (instance_key) DO UPDATE SET x = excluded.x, y = excluded.y`,
      instanceKey,
      inst.itemId,
      item.surface,
      x,
      y,
    );
    ok = true;
  });
  if (ok) notify();
  return ok;
}

/** Puts a placed item back in the dog's things. */
export function removeFromDen(instanceKey: string): void {
  database().runSync('DELETE FROM den_placements WHERE instance_key = ?', instanceKey);
  notify();
}

export type Wardrobe = {
  /** Outfit ids the dog owns (bought or found). */
  owned: string[];
  equipped: Partial<Record<OutfitSlot, string>>;
};

function ownedOutfitIds(d: SQLiteDatabase): string[] {
  return [...new Set(ownedInstances(d).map((i) => i.itemId).filter((id) => outfitItem(id)))];
}

export function getWardrobe(): Wardrobe {
  const d = database();
  return { owned: ownedOutfitIds(d), equipped: equipped(d) };
}

/** Wears an owned outfit in its slot, replacing what was there. */
export function wearOutfit(itemId: string): boolean {
  const d = database();
  const item = outfitItem(itemId);
  if (!item || !ownedOutfitIds(d).includes(itemId)) return false;
  d.runSync(
    'INSERT INTO outfit_slots (slot, item_id) VALUES (?, ?) ON CONFLICT (slot) DO UPDATE SET item_id = excluded.item_id',
    item.slot,
    itemId,
  );
  notify();
  return true;
}

export function takeOffOutfit(slot: OutfitSlot): void {
  database().runSync('DELETE FROM outfit_slots WHERE slot = ?', slot);
  notify();
}

/** Rare finds the dog has, and whether each is placed or worn. */
export function getRareInstances(): RareInstance[] {
  return rareInstances(database());
}

/** What buying an item would cost right now (nothing is changed). */
export function previewPurchase(itemId: string): PurchasePlan {
  const d = database();
  const owned = ownedOutfitIds(d);
  return planPurchase(itemId, {
    bones: getWallet().bones,
    rare: rareInstances(d),
    ownsOutfit: (id) => owned.includes(id),
  });
}

export type PurchaseResult = (PurchasePlan | { ok: false; reason: 'price-changed'; short?: undefined }) & {
  instanceKey?: string;
};

/**
 * Buys an item with bones or rare finds, in one transaction: the plan is
 * worked out again inside it, so a stale preview can't overspend.
 * `expect` is the preview the player was shown: if the price or the rare
 * finds it would trade in are no longer the same, nothing is spent and the
 * result is 'price-changed', so the player sees the new price first.
 * `testCash` takes the item's cash price instead, as a test purchase: no
 * money changes hands tonight (App Store payments come later).
 */
export function buyItem(
  itemId: string,
  opts: { testCash?: boolean; expect?: PurchasePlan | null } = {},
): PurchaseResult {
  const d = database();
  let result: PurchaseResult = { ok: false, reason: 'not-for-sale' };
  d.withTransactionSync(() => {
    const now = Date.now();
    const owned = ownedOutfitIds(d);
    if (opts.testCash) {
      const item = catalogueItem(itemId);
      if (!item?.cashPrice) return;
      if (item.kind === 'outfit' && owned.includes(itemId)) {
        result = { ok: false, reason: 'already-owned' };
        return;
      }
      const res = d.runSync(
        "INSERT INTO owned_items (item_id, source, acquired_at) VALUES (?, 'test-purchase', ?)",
        itemId,
        now,
      );
      d.runSync(
        'INSERT INTO purchases (item_id, test_cash_price, at) VALUES (?, ?, ?)',
        itemId,
        item.cashPrice,
        now,
      );
      result = { ok: true, item, bones: 0, tradeIns: [], instanceKey: `owned:${res.lastInsertRowId}` };
      return;
    }
    const w = d.getFirstSync<{ bones: number }>('SELECT bones FROM wallet WHERE id = 1');
    const plan = planPurchase(itemId, {
      bones: w?.bones ?? 0,
      rare: rareInstances(d),
      ownsOutfit: (id) => owned.includes(id),
    });
    if (!plan.ok) {
      result = plan;
      return;
    }
    if (opts.expect && !samePrice(plan, opts.expect)) {
      result = { ok: false, reason: 'price-changed' };
      return;
    }
    if (plan.bones > 0) d.runSync('UPDATE wallet SET bones = bones - ? WHERE id = 1', plan.bones);
    for (const t of plan.tradeIns) d.runSync('UPDATE rare_items SET traded_at = ? WHERE id = ?', now, t.id);
    const res = d.runSync(
      'INSERT INTO owned_items (item_id, source, acquired_at) VALUES (?, ?, ?)',
      itemId,
      plan.tradeIns.length > 0 ? 'rare' : 'bones',
      now,
    );
    d.runSync(
      'INSERT INTO purchases (item_id, bones, rare_item_row_ids_json, at) VALUES (?, ?, ?, ?)',
      itemId,
      plan.bones,
      JSON.stringify(plan.tradeIns.map((t) => t.id)),
      now,
    );
    result = { ...plan, instanceKey: `owned:${res.lastInsertRowId}` };
  });
  if (result.ok) notify();
  return result;
}

/**
 * The welcome gift from onboarding: an outfit the dog owns and wears from
 * the start. Safe to call again; it is only given once.
 */
export function grantWelcomeOutfit(itemId: string): void {
  const d = database();
  const item = outfitItem(itemId);
  if (!item) return;
  d.withTransactionSync(() => {
    if (ownedOutfitIds(d).includes(itemId)) return;
    d.runSync("INSERT INTO owned_items (item_id, source, acquired_at) VALUES (?, 'starter', ?)", itemId, Date.now());
    d.runSync('INSERT OR IGNORE INTO outfit_slots (slot, item_id) VALUES (?, ?)', item.slot, itemId);
  });
  notify();
}

/** Whether two plans charge the same bones and trade in the very same finds. */
function samePrice(a: PurchasePlan, b: PurchasePlan): boolean {
  if (!a.ok || !b.ok) return false;
  const ids = (p: typeof a) => p.tradeIns.map((t) => t.id).sort((x, y) => x - y).join(',');
  return a.bones === b.bones && ids(a) === ids(b);
}

// --- quests and achievements --------------------------------------------

function doneWalkSummaries(d: SQLiteDatabase, since: number): { id: string; summary: WalkSummary }[] {
  return d
    .getAllSync<{ id: string; summary_json: string | null }>(
      "SELECT id, summary_json FROM walks WHERE status = 'done' AND ended_at >= ? ORDER BY ended_at",
      since,
    )
    .flatMap((r) => (r.summary_json ? [{ id: r.id, summary: JSON.parse(r.summary_json) as WalkSummary }] : []));
}

function toFact(s: WalkSummary): WalkFact {
  return {
    endedAt: s.endedAt,
    qualifies: s.qualifies,
    distanceM: s.countedDistanceM,
    marksPassed: s.marksPassed,
    newTiles: s.newTiles,
    sniffs: s.sniffs ?? 0,
    tiles: s.visits.map((v) => v.tile),
  };
}

function lifetime(d: SQLiteDatabase): Lifetime {
  const walks = doneWalkSummaries(d, 0).map((w) => w.summary);
  const counted = walks.filter((w) => w.qualifies);
  const tiles = d.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM tiles');
  const placed = d.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM den_placements');
  return {
    walks: counted.length,
    distanceM: counted.reduce((n, w) => n + w.countedDistanceM, 0),
    walkDays: new Set(counted.map((w) => localDayKey(w.endedAt))).size,
    tilesVisited: tiles?.n ?? 0,
    detourWalks: counted.filter((w) => w.newTiles > 0).length,
    sniffs: walks.reduce((n, w) => n + (w.sniffs ?? 0), 0),
    denItemsPlaced: placed?.n ?? 0,
  };
}

/**
 * This week's star tile: picked once, then kept for the week. If a walk
 * has since started or ended near it, it is picked again (unless it was
 * already found), so the star never sits by someone's door and the
 * quest stays one a walk can finish.
 */
function targetTile(d: SQLiteDatabase, now: number, facts: WalkFact[]): string | null {
  const week = periodKey('week', now);
  const privacy = getPrivacyCenters(now);
  const saved = d.getFirstSync<{ tile: string | null }>('SELECT tile FROM quest_targets WHERE week_key = ?', week);
  if (saved?.tile) {
    const weekStart = startOfPeriod('week', now);
    const found = facts.some((f) => f.endedAt >= weekStart && f.tiles.includes(saved.tile!));
    if (found || !isNearAny(tileCenter(saved.tile), privacy, PRIVACY_RADIUS_M)) return saved.tile;
    d.runSync('DELETE FROM quest_targets WHERE week_key = ?', week);
  }
  const recent = d
    .getAllSync<{ tile: string }>('SELECT tile FROM tiles WHERE last_visited_at >= ?', now - RECENTLY_VISITED_MS)
    .map((r) => r.tile);
  if (recent.length === 0) return null; // no walks yet: try again later
  const recentSet = new Set(recent);
  const tile = pickTargetTile(week, recent, (t) => recentSet.has(t), privacy);
  // No tile fits yet: use the stand-in quest, and try again next time.
  if (tile !== null) d.runSync('INSERT OR IGNORE INTO quest_targets (week_key, tile) VALUES (?, ?)', week, tile);
  return tile;
}

export function getFriendCount(): number {
  return database().getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM friends')?.n ?? 0;
}

// --- friends (a copy of the server's list, so the tab works offline) -------

type FriendRow = { dog_id: string; dog_name: string; look_json: string; photo_path: string | null };

export function getFriends(): FriendCard[] {
  return database()
    .getAllSync<FriendRow>('SELECT dog_id, dog_name, look_json, photo_path FROM friends ORDER BY dog_name COLLATE NOCASE')
    .map((r) => {
      let look: unknown = {};
      try {
        look = JSON.parse(r.look_json);
      } catch {
        // A broken row still shows the dog, in the default look.
      }
      return { dogId: r.dog_id, dogName: sanitizeName(r.dog_name), look: sanitizeLook(look), photoPath: r.photo_path };
    });
}

/** Replaces the saved list with the server's. */
export function setFriends(friends: FriendCard[], now = Date.now()): void {
  const d = database();
  d.withTransactionSync(() => {
    d.runSync('DELETE FROM friends');
    for (const f of friends) saveFriendRow(d, f, now);
  });
  notify();
}

/** Adds or updates one friend. */
export function saveFriend(friend: FriendCard, now = Date.now()): void {
  saveFriendRow(database(), friend, now);
  notify();
}

function saveFriendRow(d: SQLiteDatabase, f: FriendCard, now: number): void {
  d.runSync(
    `INSERT INTO friends (dog_id, dog_name, look_json, photo_path, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(dog_id) DO UPDATE SET dog_name = excluded.dog_name, look_json = excluded.look_json,
       photo_path = excluded.photo_path, updated_at = excluded.updated_at`,
    f.dogId,
    f.dogName,
    JSON.stringify(f.look),
    f.photoPath,
    now,
  );
}

export function forgetFriend(dogId: string): void {
  database().runSync('DELETE FROM friends WHERE dog_id = ?', dogId);
  notify();
}

export type PaidReward = { key: string; kind: 'quest' | 'achievement'; title: string; bones: number; rareItemIds: string[]; at: number };

export type QuestBoard = {
  quests: (QuestState & { paid: boolean })[];
  achievements: (AchievementState & { earnedAt: number | null })[];
  targetTile: string | null;
  lifetime: Lifetime;
};

function paidKeys(d: SQLiteDatabase): Map<string, number> {
  return new Map(
    d.getAllSync<{ key: string; at: number }>('SELECT key, at FROM quest_rewards').map((r) => [r.key, r.at]),
  );
}

function board(d: SQLiteDatabase, now: number): QuestBoard {
  const since = Math.min(startOfPeriod('week', now), startOfPeriod('month', now));
  const facts = doneWalkSummaries(d, since).map((w) => toFact(w.summary));
  const tile = targetTile(d, now, facts);
  const paid = paidKeys(d);
  const life = lifetime(d);
  const hasFriends = getFriendCount() > 0;
  return {
    quests: questStates(now, facts, { hasFriends, targetTile: tile }).map((q) => ({
      ...q,
      paid: paid.has(q.key),
    })),
    achievements: achievementStates(life, { hasFriends }).map((a) => {
      const earnedAt = paid.get(`achievement:${a.achievement.id}`) ?? null;
      // Once earned, a badge stays earned (e.g. after putting a den item away).
      return earnedAt === null ? { ...a, earnedAt } : { ...a, earnedAt, done: true, progress: a.achievement.goal };
    }),
    targetTile: tile,
    lifetime: life,
  };
}

export function getQuestBoard(now = Date.now()): QuestBoard {
  return board(database(), now);
}

/**
 * Pays out every finished quest and achievement not yet paid, once each.
 * Runs when a walk ends (so the recap can show them) and when the quests
 * screen opens. Returns what was just paid.
 */
export function settleQuests(now: number, walkId: string | null): PaidReward[] {
  const d = database();
  const paidNow: PaidReward[] = [];
  d.withTransactionSync(() => {
    const b = board(d, now);
    const due: { key: string; kind: PaidReward['kind']; title: string; reward: Reward }[] = [
      ...b.quests.filter((q) => q.done && !q.paid).map((q) => ({ key: q.key, kind: 'quest' as const, title: q.quest.title, reward: q.quest.reward })),
      ...b.achievements
        .filter((a) => a.done && a.earnedAt === null)
        .map((a) => ({ key: `achievement:${a.achievement.id}`, kind: 'achievement' as const, title: a.achievement.title, reward: a.achievement.reward })),
    ];
    for (const r of due) {
      const bones = 'bones' in r.reward ? r.reward.bones : 0;
      const rareItemIds = 'rare' in r.reward ? pickRareItems(r.reward.rare, rewardSeed(r.key)) : [];
      const res = d.runSync(
        `INSERT OR IGNORE INTO quest_rewards (key, kind, title, bones, rare_item_ids_json, walk_id, at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        r.key,
        r.kind,
        r.title,
        bones,
        JSON.stringify(rareItemIds),
        walkId,
        now,
      );
      if (res.changes === 0) continue;
      if (bones > 0) d.runSync('UPDATE wallet SET bones = bones + ? WHERE id = 1', bones);
      for (const itemId of rareItemIds) {
        d.runSync('INSERT INTO rare_items (item_id, walk_id, earned_at) VALUES (?, ?, ?)', itemId, walkId ?? r.key, now);
      }
      paidNow.push({ key: r.key, kind: r.kind, title: r.title, bones, rareItemIds, at: now });
    }
  });
  if (paidNow.length > 0) notify();
  return paidNow;
}

/** Quests and achievements a walk completed, for its recap. */
export function getRewardsForWalk(walkId: string): PaidReward[] {
  return database()
    .getAllSync<{ key: string; kind: PaidReward['kind']; title: string; bones: number; rare_item_ids_json: string; at: number }>(
      'SELECT * FROM quest_rewards WHERE walk_id = ? ORDER BY kind DESC, at',
      walkId,
    )
    .map((r) => ({ key: r.key, kind: r.kind, title: r.title, bones: r.bones, rareItemIds: JSON.parse(r.rare_item_ids_json), at: r.at }));
}

// --- friends' marks and sniffs -------------------------------------------

export type FriendMark = { dogId: string; tile: TileId; markedAt: number };

/** Replaces the saved copy of friends' marks with the server's. */
export function setFriendMarks(marks: FriendMark[]): void {
  const d = database();
  d.withTransactionSync(() => {
    d.runSync('DELETE FROM friend_marks');
    for (const m of marks) {
      d.runSync(
        `INSERT INTO friend_marks (dog_id, tile, marked_at) VALUES (?, ?, ?)
         ON CONFLICT (dog_id, tile) DO UPDATE SET marked_at = MAX(marked_at, excluded.marked_at)`,
        m.dogId,
        m.tile,
        m.markedAt,
      );
    }
  });
  notify();
}

/** Friends' marks that haven't faded by `now`, for the map. */
export function getFriendMarks(now = Date.now()): FriendMark[] {
  return database()
    .getAllSync<{ dog_id: string; tile: string; marked_at: number }>(
      `SELECT fm.dog_id, fm.tile, fm.marked_at FROM friend_marks fm
       JOIN friends f ON f.dog_id = fm.dog_id
       WHERE fm.marked_at > ?`,
      now - MARK_LIFETIME_MS,
    )
    .map((r) => ({ dogId: r.dog_id, tile: r.tile, markedAt: r.marked_at }));
}

/** Friends whose mark on `tile` was fresh at `at`: a sniff, if the dog passes. */
export function getFriendMarksAt(tile: TileId, at: number): string[] {
  return database()
    .getAllSync<{ dog_id: string }>(
      `SELECT fm.dog_id FROM friend_marks fm JOIN friends f ON f.dog_id = fm.dog_id
       WHERE fm.tile = ? AND fm.marked_at <= ? AND fm.marked_at > ?`,
      tile,
      at,
      at - MARK_LIFETIME_MS,
    )
    .map((r) => r.dog_id);
}

/** This dog's marks that haven't faded, newest first, to share with friends. */
export function getMarksToShare(now = Date.now(), limit = 2000): { tile: TileId; markedAt: number }[] {
  return database()
    .getAllSync<{ tile: string; marked_at: number }>(
      'SELECT tile, marked_at FROM tiles WHERE marked_at IS NOT NULL AND marked_at > ? ORDER BY marked_at DESC LIMIT ?',
      now - MARK_LIFETIME_MS,
      limit,
    )
    .map((r) => ({ tile: r.tile, markedAt: r.marked_at }));
}

export type PendingSniff = Sniff & { walkId: string };

/**
 * Sniffs waiting for the server. Drops ones too old for it to take, and
 * ones for dogs that aren't friends any more.
 */
export function getPendingSniffs(now = Date.now()): PendingSniff[] {
  const d = database();
  const old = d.runSync('DELETE FROM pending_sniffs WHERE at < ?', now - SNIFF_SEND_WITHIN_MS);
  const unfriended = d.runSync('DELETE FROM pending_sniffs WHERE dog_id NOT IN (SELECT dog_id FROM friends)');
  // An open recap shows how many sniffs wait: tell it they're gone.
  if (old.changes > 0 || unfriended.changes > 0) notify();
  return d
    .getAllSync<{ dog_id: string; tile: string; at: number; walk_id: string }>(
      'SELECT * FROM pending_sniffs ORDER BY at LIMIT 200',
    )
    .map((r) => ({ dog: r.dog_id, tile: r.tile, at: r.at, walkId: r.walk_id }));
}

/** What the server said about a sniff it settled (see recordSniffs). */
export type SettledSniff = { dog: string; tile: string; at: number; outcome: 'paid' | 'refused' };

/**
 * Pays for the sniffs the server says count, and stops sending the ones it
 * settled either way. Each answer names its sniff by friend, tile and time,
 * so it pays exactly that walk's sniff, and an answer given twice (a retry
 * after a lost reply) pays once. Sniffs it didn't answer stay a while: the
 * friend's marks may not have reached it yet.
 */
export function paySniffs(sent: PendingSniff[], settled: SettledSniff[], now = Date.now()): number {
  const d = database();
  const names = new Map(getFriends().map((f) => [f.dogId, f.dogName]));
  const outcome = new Map(settled.map((r) => [`${r.dog}|${r.tile}|${r.at}`, r.outcome]));
  const paid = new Map<string, { dog: string; walkId: string; sniffs: number }>();
  let bones = 0;
  let dropped = 0;
  d.withTransactionSync(() => {
    for (const s of sent) {
      const result = outcome.get(`${s.dog}|${s.tile}|${s.at}`);
      if (!result) continue;
      // Only if it was still waiting: two overlapping syncs mustn't both pay.
      const removed = d.runSync(
        'DELETE FROM pending_sniffs WHERE dog_id = ? AND tile = ? AND walk_id = ?',
        s.dog,
        s.tile,
        s.walkId,
      );
      if (removed.changes === 0) continue;
      if (result !== 'paid') {
        dropped++;
        continue;
      }
      const key = `${s.dog}|${s.walkId}`;
      const entry = paid.get(key) ?? { dog: s.dog, walkId: s.walkId, sniffs: 0 };
      entry.sniffs++;
      paid.set(key, entry);
    }
    for (const p of paid.values()) {
      const b = p.sniffs * BONES_PER_SNIFF;
      bones += b;
      d.runSync(
        `INSERT INTO sniff_rewards (kind, dog_id, dog_name, sniffs, bones, walk_id, at, seen)
         VALUES ('sniffed', ?, ?, ?, ?, ?, ?, 1)`,
        p.dog,
        names.get(p.dog) ?? 'A friend',
        p.sniffs,
        b,
        p.walkId,
        now,
      );
    }
    if (bones > 0) d.runSync('UPDATE wallet SET bones = bones + ? WHERE id = 1', bones);
  });
  if (bones > 0 || dropped > 0) notify();
  return bones;
}

/** A friend sniffed one of this dog's marks: the server's id for it, and who. */
export type SniffBonus = { id: number; dogId: string; dogName: string };

/**
 * Pays bonuses for friends sniffing this dog's marks. The server hands them
 * over again until we say we saved them (see bonusIdsToAck), so each is
 * paid once by its id, in the same save as the bones.
 */
export function payWasSniffed(bonuses: SniffBonus[], now = Date.now()): number {
  const d = database();
  let bones = 0;
  d.withTransactionSync(() => {
    const byDog = new Map<string, { dogName: string; sniffs: number }>();
    for (const b of bonuses) {
      if (!Number.isSafeInteger(b.id)) continue;
      const added = d.runSync('INSERT OR IGNORE INTO sniff_bonus_ids (id) VALUES (?)', b.id);
      if (added.changes === 0) continue; // already paid
      const entry = byDog.get(b.dogId) ?? { dogName: b.dogName, sniffs: 0 };
      entry.sniffs++;
      byDog.set(b.dogId, entry);
    }
    for (const [dogId, c] of byDog) {
      const b = c.sniffs * BONES_PER_SNIFF;
      bones += b;
      d.runSync(
        `INSERT INTO sniff_rewards (kind, dog_id, dog_name, sniffs, bones, walk_id, at) VALUES ('was-sniffed', ?, ?, ?, ?, NULL, ?)`,
        dogId,
        sanitizeName(c.dogName),
        c.sniffs,
        b,
        now,
      );
    }
    if (bones > 0) d.runSync('UPDATE wallet SET bones = bones + ? WHERE id = 1', bones);
  });
  if (bones > 0) notify();
  return bones;
}

/** Bonus ids saved here that the server hasn't heard we saved yet. */
export function bonusIdsToAck(): number[] {
  return database()
    .getAllSync<{ id: number }>('SELECT id FROM sniff_bonus_ids WHERE acked = 0 ORDER BY id LIMIT 500')
    .map((r) => r.id);
}

/**
 * The server knows these are saved and won't send them again: forget
 * them, keeping the newest few in case a reply sent before the ack lands late.
 */
export function markBonusesAcked(ids: number[]): void {
  const d = database();
  d.withTransactionSync(() => {
    for (const id of ids) d.runSync('UPDATE sniff_bonus_ids SET acked = 1 WHERE id = ?', id);
    d.runSync(
      'DELETE FROM sniff_bonus_ids WHERE acked = 1 AND id NOT IN (SELECT id FROM sniff_bonus_ids ORDER BY id DESC LIMIT 500)',
    );
  });
}

export type SniffReward = {
  id: number;
  kind: 'sniffed' | 'was-sniffed';
  dogId: string;
  dogName: string;
  sniffs: number;
  bones: number;
  walkId: string | null;
  at: number;
};

type SniffRewardRow = {
  id: number;
  kind: 'sniffed' | 'was-sniffed';
  dog_id: string;
  dog_name: string;
  sniffs: number;
  bones: number;
  walk_id: string | null;
  at: number;
};

const toSniffReward = (r: SniffRewardRow): SniffReward => ({
  id: r.id,
  kind: r.kind,
  dogId: r.dog_id,
  dogName: r.dog_name,
  sniffs: r.sniffs,
  bones: r.bones,
  walkId: r.walk_id,
  at: r.at,
});

/** Sniff bones paid for a walk, and how many of its sniffs still wait for the server. */
export function getWalkSniffs(walkId: string): { paid: SniffReward[]; waiting: number } {
  const d = database();
  const paid = d
    .getAllSync<SniffRewardRow>("SELECT * FROM sniff_rewards WHERE kind = 'sniffed' AND walk_id = ? ORDER BY id", walkId)
    .map(toSniffReward);
  const waiting = d.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM pending_sniffs WHERE walk_id = ?', walkId)?.n ?? 0;
  return { paid, waiting };
}

/** Friends who sniffed this dog's marks, not yet shown on Home. */
export function getUnseenWasSniffed(): SniffReward[] {
  return database()
    .getAllSync<SniffRewardRow>("SELECT * FROM sniff_rewards WHERE kind = 'was-sniffed' AND seen = 0 ORDER BY id")
    .map(toSniffReward);
}

export function markSniffNewsSeen(): void {
  database().runSync("UPDATE sniff_rewards SET seen = 1 WHERE kind = 'was-sniffed' AND seen = 0");
  notify();
}

