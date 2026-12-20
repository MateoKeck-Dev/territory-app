/**
 * Walk tracking, on the phone, with the screen off.
 *
 * Start: asks for location ("Always", so it keeps going in a pocket) and
 * notification permission, saves a new active walk, and starts OS
 * background location updates. Each batch of GPS fixes is fed through the
 * game rules (lib/game/walkEngine) inside the background task, saved to
 * SQLite, and buzzes when the dog passes a mark or a new tile.
 *
 * End: stops updates, scores the walk, and writes marks and rewards back
 * in one transaction. The task can run headless (iOS relaunches the app
 * in the background to deliver locations), so all state lives in SQLite,
 * not in React.
 *
 * Needs a development build: background location does not work in Expo Go.
 */
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { AUTO_END_AFTER_STILL_MS } from '../game/config';
import { finalizeWalk, newWalkProgress, processFix, type Fix, type WalkProgress } from '../game/walkEngine';
import { pickRareItems } from '../game/rareItems';
import { localDayKey } from '../game/rewards';
import {
  completeWalk,
  createWalk,
  settleQuests,
  deleteWalk,
  getActiveWalk,
  getPrivacyCenters,
  getTile,
  getFriendMarksAt,
  getWallet,
  saveWalkProgress,
  type SavedWalk,
} from '../storage/saveData';
import { buzzFor, clearBuzz, notifyWalkAutoEnded, prepareBuzz, type BuzzKind } from './buzz';

export const WALK_LOCATION_TASK = 'territory-walk-location-task';

export type StartWalkResult =
  /** buzzOff: notifications are off, so a locked phone won't buzz (the walk still counts). */
  | { ok: true; walkId: string; buzzOff?: boolean }
  | { ok: false; reason: 'location-denied' | 'background-denied' | 'location-off' };

/**
 * Fixes from the OS arrive in batches and the task callback may be invoked
 * again before the last one finished: chain them so each batch reads the
 * progress the previous one saved.
 */
let queue: Promise<void> = Promise.resolve();

function enqueue(job: () => Promise<void>): Promise<void> {
  const next = queue.then(job).catch((err) => {
    console.warn('[walk] failed to process location batch:', err);
  });
  queue = next;
  return next;
}

/** A gap this long between good fixes, filled with poor ones, restarts the stillness clock. */
const POOR_GPS_GAP_MS = 2 * 60 * 1000;

async function ingest(locations: Location.LocationObject[]): Promise<void> {
  const walk = getActiveWalk();
  if (!walk) {
    // Locations are still arriving with no walk to add them to: an earlier
    // stop must have failed. Try again so the phone stops tracking.
    await stopTracking();
    return;
  }

  const savedPrivacyCenters = getPrivacyCenters(walk.startedAt);
  const fixes: Fix[] = locations
    .map((loc) => ({
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      t: loc.timestamp,
      accuracy: loc.coords.accuracy,
    }))
    .filter((f) => f.t >= walk.startedAt)
    .sort((a, b) => a.t - b.t);

  let progress = walk.progress;
  const points: { lat: number; lng: number; t: number; tooFast: boolean }[] = [];
  const kinds: BuzzKind[] = [];
  let stale = false;
  for (const fix of fixes) {
    // Checked fix by fix, so a forgotten walk ends at the stop even if the
    // same batch goes on to a drive the next morning.
    if (isStale(walk.startedAt, progress, fix.t)) {
      stale = true;
      break;
    }
    const outcome = processFix(progress, fix, getTile, savedPrivacyCenters, getFriendMarksAt);
    const prevRef = progress.speedRef;
    const prevSeen = progress.lastSeenAt ?? 0;
    progress = { ...outcome.progress, lastSeenAt: fix.t };
    // Good GPS is back after a long stretch of poor fixes: the dog may have
    // walked a loop in the meantime, so stillness is only counted from here.
    if (prevRef && progress.speedRef !== prevRef && prevSeen > prevRef.t && fix.t - prevRef.t >= POOR_GPS_GAP_MS) {
      progress = { ...progress, stillFrom: fix.t };
    }
    if (outcome.accepted) {
      points.push({ lat: fix.lat, lng: fix.lng, t: fix.t, tooFast: outcome.tooFast });
    }
    for (const v of outcome.newVisits) kinds.push(v.sniffs ? 'sniff' : v.kind);
    if (isStale(walk.startedAt, progress, fix.t)) {
      stale = true;
      break;
    }
  }
  // Save even when no fix was accepted: standing still still moves the
  // speed reference, and losing that between batches would let a long
  // stop dilute the speed of a drive that follows it.
  if (progress !== walk.progress) {
    saveWalkProgress(walk.id, progress, points);
    await buzzFor(kinds);
  }
  if (stale) await autoEnd();
}

/** When the dog last clearly moved (or the walk started, if it never did). */
function lastMovedAt(startedAt: number, progress: WalkProgress): number {
  return progress.last?.t ?? startedAt;
}

/**
 * Whether the walk looks forgotten. Two kinds of evidence count:
 * - good fixes that kept coming with the dog standing in one place
 *   (speedRef moves on accurate fixes only, even when standing still);
 * - the phone sending nothing at all for that long (iOS suspended it).
 * A long run of poor-accuracy fixes is neither: the walker may still be
 * walking, so the walk carries on until GPS recovers.
 */
function isStale(startedAt: number, progress: WalkProgress, now: number): boolean {
  const movedAt = lastMovedAt(startedAt, progress);
  const stillSince = Math.max(movedAt, progress.stillFrom ?? 0);
  const stillFor = (progress.speedRef?.t ?? movedAt) - stillSince;
  const quietFor = now - Math.max(movedAt, progress.lastSeenAt ?? 0, progress.speedRef?.t ?? 0);
  return stillFor >= AUTO_END_AFTER_STILL_MS || quietFor >= AUTO_END_AFTER_STILL_MS;
}

/** Ends a forgotten walk as of the last time the dog moved. Runs inside the queue. */
async function autoEnd(): Promise<string | null> {
  const walk = getActiveWalk();
  if (!walk) return null;
  await stopTracking();
  await clearBuzz();
  let id: string | null;
  try {
    id = finishWalk(walk, lastMovedAt(walk.startedAt, walk.progress));
  } catch (err) {
    // Not saved, so the walk is still active: keep tracking it rather
    // than leave it stopped. The next batch or app start tries again.
    if (getActiveWalk()?.id === walk.id) {
      await ensureTracking().catch((e) => console.warn('[walk] could not resume tracking:', e));
    }
    throw err;
  }
  // Only tell the walker if this call is the one that saved it.
  if (id) await notifyWalkAutoEnded();
  return id;
}

/**
 * Call when the app opens: if the active walk has had no movement for
 * AUTO_END_AFTER_STILL_MS, ends it (iOS stops sending locations while the
 * phone sits still, so the background task can't always catch this).
 * Returns the ended walk's id, or null.
 */
export async function endStaleWalk(now = Date.now()): Promise<string | null> {
  let ended: string | null = null;
  await enqueue(async () => {
    const walk = getActiveWalk();
    if (walk && isStale(walk.startedAt, walk.progress, now)) ended = await autoEnd();
  });
  return ended;
}

type LocationTaskData = { locations: Location.LocationObject[] };

TaskManager.defineTask<LocationTaskData>(WALK_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[walk] location task error:', error.message);
    return;
  }
  const locations = data?.locations ?? [];
  if (locations.length === 0) return;
  await enqueue(() => ingest(locations));
});

function newWalkId(now: number): string {
  return `walk-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

let starting: Promise<StartWalkResult> | null = null;

/**
 * Starts a walk, or resumes the one already running. Overlapping calls
 * (a double tap) share one start, so they can't create two walks.
 */
export function startWalk(): Promise<StartWalkResult> {
  if (!starting) {
    // Wait for any automatic end still stopping location, so a new walk
    // never mistakes the old walk's tracking for its own.
    starting = queue.then(startOrResume).finally(() => {
      starting = null;
    });
  }
  return starting;
}

async function startOrResume(): Promise<StartWalkResult> {
  const existing = getActiveWalk();
  if (existing) {
    await ensureTracking();
    return { ok: true, walkId: existing.id };
  }

  if (!(await Location.hasServicesEnabledAsync())) return { ok: false, reason: 'location-off' };
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return { ok: false, reason: 'location-denied' };
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) return { ok: false, reason: 'background-denied' };

  const buzzOn = await prepareBuzz().catch(() => false);

  const now = Date.now();
  const walkId = newWalkId(now);
  createWalk(walkId, newWalkProgress(now));
  try {
    await ensureTracking();
  } catch (err) {
    // Tracking never started, so this walk never really began: drop it
    // rather than leave it active to be resumed later with dead time.
    deleteWalk(walkId);
    throw err;
  }
  return { ok: true, walkId, buzzOff: !buzzOn };
}

/** Starts OS location updates if they aren't already running (e.g. after an app restart mid-walk). */
export async function ensureTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(WALK_LOCATION_TASK)) return;
  await Location.startLocationUpdatesAsync(WALK_LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    // No movement filter: fixes keep coming while the dog stands still, so
    // the speed check always measures from a recent fix. With a filter, the
    // first fix after a long stop would be measured against the time before
    // the stop and a car pulling away could pass as walking.
    distanceInterval: 0,
    timeInterval: 3000,
    activityType: Location.LocationActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Walk in progress',
      notificationBody: 'Territory is tracking your walk. Press End walk when you get home.',
      notificationColor: '#FF7A45',
      killServiceOnDestroy: false,
    },
  });
}

/**
 * Stops OS location updates. A failure is logged, not thrown: the walk is
 * still ended and saved, and the next batch that arrives without an
 * active walk retries the stop (see ingest), as does the next app start.
 */
async function stopTracking(): Promise<boolean> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(WALK_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(WALK_LOCATION_TASK);
    }
    return true;
  } catch (err) {
    console.warn('[walk] could not stop location updates:', err);
    return false;
  }
}

/** On app start: stops location updates left running with no walk active. */
export async function stopStrayTracking(): Promise<void> {
  if (!getActiveWalk()) await stopTracking();
}

/**
 * Ends the active walk, scores it and pays out. Returns the walk id for
 * the recap screen, or null if no walk was active.
 */
export async function endWalk(): Promise<string | null> {
  // The walk the walker meant to end. Stopping and settling both run in the
  // queue, after any batch already delivered, so End and an automatic end
  // never settle the same walk twice, and a late stop can't touch a walk
  // started after this one ended.
  const target = getActiveWalk()?.id ?? null;
  let result: { id: string | null } | { error: unknown } = { id: null };
  await enqueue(async () => {
    const active = getActiveWalk()?.id ?? null;
    if (active !== target) return; // already ended (and maybe a new one started)
    await stopTracking();
    if (!target) return;
    try {
      result = { id: await settleEnd() };
    } catch (error) {
      result = { error };
    }
  });
  if ('error' in result) throw result.error;
  return result.id;
}

async function settleEnd(): Promise<string | null> {
  await clearBuzz();
  const walk = getActiveWalk();
  if (!walk) return null;
  try {
    return finishWalk(walk, Date.now());
  } catch (err) {
    // The walk wasn't saved and is still active: keep tracking it so the
    // walker can press End again without losing the rest of the walk.
    await ensureTracking().catch((e) => console.warn('[walk] could not resume tracking:', e));
    throw err;
  }
}

/** Settles the walk. Returns its id, or null if it had already been settled. */
function finishWalk(walk: SavedWalk, endedAt: number): string | null {
  const wallet = getWallet();
  const walkDay = localDayKey(walk.startedAt);
  const last = walk.progress.last;
  const end = last ? { lat: last.lat, lng: last.lng } : null;
  const summary = finalizeWalk(walk.progress, {
    endedAt,
    end,
    firstWalkToday: wallet.lastWalkDay !== walkDay,
    rareProgress: wallet.rareProgress,
  });
  const rareItemIds = pickRareItems(summary.rewards.rareItems, walk.startedAt);
  const saved = completeWalk({ walkId: walk.id, progress: walk.progress, summary, end, rareItemIds, walkDay });
  if (!saved) return null;
  // Quests and achievements this walk finished, paid now so the recap shows them.
  try {
    settleQuests(endedAt, walk.id);
  } catch (err) {
    console.warn('[walk] could not settle quests:', err);
  }
  return walk.id;
}

/** Whether a walk is in progress (e.g. the app was closed mid-walk). */
export function hasActiveWalk(): boolean {
  return getActiveWalk() !== null;
}

/**
 * DEVELOPMENT ONLY: feeds a fake stretch of walking into the active walk,
 * exactly as if the OS had delivered it, so the whole loop (marks, buzz,
 * recap, bones) can be tried at a desk. Walks `meters` at 1.4 m/s from the
 * last position (or `from`), heading `bearingDeg`. Timestamps run forward
 * from now, so real GPS fixes are ignored until the clock catches up.
 */
export async function simulateWalking(
  meters: number,
  bearingDeg: number,
  from?: { lat: number; lng: number },
): Promise<boolean> {
  if (!__DEV__) return false;
  const walk = getActiveWalk();
  if (!walk) return false;
  const origin = walk.progress.last ?? from;
  if (!origin) return false;
  const t0 = Math.max(Date.now(), (walk.progress.last?.t ?? 0) + 10000);
  const rad = (bearingDeg * Math.PI) / 180;
  const stepM = 14; // 10 s at walking pace
  const locations: Location.LocationObject[] = [];
  for (let i = 1; i * stepM <= meters; i++) {
    const north = Math.cos(rad) * i * stepM;
    const east = Math.sin(rad) * i * stepM;
    locations.push({
      timestamp: t0 + i * 10000,
      coords: {
        latitude: origin.lat + north / 111320,
        longitude: origin.lng + east / (111320 * Math.cos((origin.lat * Math.PI) / 180)),
        accuracy: 5,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: 1.4,
      },
    });
  }
  await enqueue(() => ingest(locations));
  return true;
}
