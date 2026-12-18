/**
 * The walk, as pure functions over plain data. The background location
 * task feeds each GPS fix through processFix(); at "End walk",
 * finalizeWalk() works out what the walk earned and which tiles get a
 * fresh mark. No React Native imports, so all of it is unit-tested.
 *
 * Every tile is scored against the dog's save data from BEFORE the walk:
 * the walk only writes its marks back at the end, in finalizeWalk().
 */
import {
  MAX_COUNTED_SPEED_KMH,
  MAX_FIX_ACCURACY_M,
  MAX_GAP_FILL_M,
  MIN_MOVE_M,
  MIN_SPEED_SAMPLE_MS,
  PRIVACY_RADIUS_M,
  QUALIFYING_WALK_M,
  QUALIFYING_WALK_MS,
} from './config';
import { distanceMeters, isNearAny, type LatLng } from './geo';
import { classifyTile, type TileState, type TileVisitKind } from './marks';
import { computeRewards, type RewardResult } from './rewards';
import { isPrivateTile, tileAt, tilesBetween, type TileId } from './tiles';

export type Fix = LatLng & {
  /** ms since epoch */
  t: number;
  /** Horizontal accuracy in meters, if the OS reported one. */
  accuracy?: number | null;
};

export type TileVisit = {
  tile: TileId;
  kind: TileVisitKind;
  at: number;
  /** Friends (dog ids) whose fresh mark was on this tile when the dog passed: sniffs. */
  sniffs?: string[];
};

/** Friends whose mark on `tile` was fresh at time `at`. */
export type FriendMarkLookup = (tile: TileId, at: number) => string[];

/** One sniff: a friend's mark passed on a walk. */
export type Sniff = { dog: string; tile: TileId; at: number };

export type WalkProgress = {
  startedAt: number;
  /** First usable fix: the centre of this walk's start privacy zone. */
  start: LatLng | null;
  /** Last fix that distance is measured from (only moves once the dog has clearly moved). */
  last: Fix | null;
  /**
   * Last fix that speed is measured from. Unlike `last` it also moves
   * while standing still, so a long stop doesn't dilute the speed of
   * whatever comes next (stop at a light, then drive off).
   */
  speedRef: Fix | null;
  countedDistanceM: number;
  /** Distance and time covered above the speed limit, which earn nothing. */
  tooFastDistanceM: number;
  tooFastMs: number;
  /** Whether the latest stretch was above the speed limit (for the live screen). */
  lastStretchTooFast: boolean;
  /** First pass through each tile this walk, in the order walked. */
  visits: TileVisit[];
  /**
   * Time of the latest fix the phone delivered, usable or not. Lets the
   * tracker tell "the phone went quiet" from "GPS was poor while walking".
   */
  lastSeenAt?: number;
  /**
   * Start of the current run of good fixes, set by the tracker when good
   * GPS comes back after a long poor stretch. What happened during the
   * poor stretch is unknown, so it never counts as standing still.
   */
  stillFrom?: number;
};

export type TileLookup = (tile: TileId) => TileState | undefined;

export function newWalkProgress(startedAt: number): WalkProgress {
  return {
    startedAt,
    start: null,
    last: null,
    speedRef: null,
    countedDistanceM: 0,
    tooFastDistanceM: 0,
    tooFastMs: 0,
    lastStretchTooFast: false,
    visits: [],
  };
}

const MAX_SPEED_MPS = (MAX_COUNTED_SPEED_KMH * 1000) / 3600;

export type FixOutcome = {
  progress: WalkProgress;
  /** Tiles entered for the first time this walk with this fix: buzz on 'mark' and 'new'. */
  newVisits: TileVisit[];
  /** Whether the fix was used at all (false for inaccurate, out-of-order or jitter fixes). */
  accepted: boolean;
  /** True if this stretch was above the speed limit and didn't count. */
  tooFast: boolean;
};

/**
 * @param savedPrivacyCenters start and end points of recent walks: tiles near any of them
 *   never get marks, same as the tiles around this walk's own start.
 */
export function processFix(
  progress: WalkProgress,
  fix: Fix,
  lookup: TileLookup,
  savedPrivacyCenters: readonly LatLng[],
  friendMarks?: FriendMarkLookup,
): FixOutcome {
  const rejected: FixOutcome = { progress, newVisits: [], accepted: false, tooFast: false };
  if (fix.accuracy != null && fix.accuracy > MAX_FIX_ACCURACY_M) return rejected;

  const start = progress.start ?? { lat: fix.lat, lng: fix.lng };
  const privacyCenters = [start, ...savedPrivacyCenters];

  if (!progress.last) {
    const next: WalkProgress = { ...progress, start, last: fix, speedRef: fix };
    const newVisits = visitTiles(next, [tileAt(fix)], fix.t, lookup, privacyCenters, friendMarks);
    return { progress: next, newVisits, accepted: true, tooFast: false };
  }

  const last = progress.last;
  // Progress saved before speedRef existed falls back to `last`.
  const speedRef = progress.speedRef ?? last;
  const speedDt = fix.t - speedRef.t;
  // Too soon to judge speed: GPS jitter over a second or two looks like a sprint.
  if (speedDt < MIN_SPEED_SAMPLE_MS) return rejected;
  const tooFast = distanceMeters(speedRef, fix) / (speedDt / 1000) > MAX_SPEED_MPS;

  const d = distanceMeters(last, fix);
  if (tooFast) {
    const next: WalkProgress = {
      ...progress,
      start,
      last: fix,
      speedRef: fix,
      tooFastDistanceM: progress.tooFastDistanceM + d,
      tooFastMs: progress.tooFastMs + speedDt,
      lastStretchTooFast: true,
    };
    return { progress: next, newVisits: [], accepted: true, tooFast: true };
  }

  // Not clearly moved yet: keep the distance anchor so standing still
  // doesn't add distance, but slow walking still adds up across fixes.
  if (d < MIN_MOVE_M) {
    return { ...rejected, progress: { ...progress, start, speedRef: fix, lastStretchTooFast: false } };
  }

  const tiles = d <= MAX_GAP_FILL_M ? tilesBetween(tileAt(last), tileAt(fix)) : [tileAt(fix)];
  const next: WalkProgress = {
    ...progress,
    start,
    last: fix,
    speedRef: fix,
    countedDistanceM: progress.countedDistanceM + d,
    lastStretchTooFast: false,
  };
  const newVisits = visitTiles(next, tiles, fix.t, lookup, privacyCenters, friendMarks);
  return { progress: next, newVisits, accepted: true, tooFast: false };
}

/** Appends first-time visits to `progress.visits` (mutates the fresh copy only). */
function visitTiles(
  progress: WalkProgress,
  tiles: TileId[],
  at: number,
  lookup: TileLookup,
  privacyCenters: readonly LatLng[],
  friendMarks?: FriendMarkLookup,
): TileVisit[] {
  const seen = new Set(progress.visits.map((v) => v.tile));
  const added: TileVisit[] = [];
  for (const tile of tiles) {
    if (seen.has(tile) || isPrivateTile(tile, privacyCenters)) continue;
    seen.add(tile);
    const visit: TileVisit = { tile, kind: classifyTile(lookup(tile), progress.startedAt), at };
    const sniffs = friendMarks?.(tile, at) ?? [];
    if (sniffs.length > 0) visit.sniffs = [...new Set(sniffs)];
    added.push(visit);
  }
  if (added.length > 0) progress.visits = [...progress.visits, ...added];
  return added;
}

export type WalkSummary = {
  startedAt: number;
  endedAt: number;
  durationMs: number;
  countedDistanceM: number;
  tooFastDistanceM: number;
  tooFastMs: number;
  qualifies: boolean;
  /** Visits that survived the end-of-walk privacy zone, in walk order. */
  visits: TileVisit[];
  marksPassed: number;
  newTiles: number;
  /** Friends' marks passed. Missing on older walks. */
  sniffs?: number;
  /** Each sniff, to send to the server, which pays both dogs. Missing on older walks. */
  sniffList?: Sniff[];
  rewards: RewardResult;
  /** Save-data rows to write back: every visited tile gets a fresh mark. */
  tileUpdates: TileState[];
};

export type FinalizeInput = {
  endedAt: number;
  /** Where the walk ended (usually home): no marks near it either. If null, the walk places no marks. */
  end: LatLng | null;
  firstWalkToday: boolean;
  rareProgress: number;
};

export function finalizeWalk(progress: WalkProgress, input: FinalizeInput): WalkSummary {
  // Without a known end point we can't keep marks away from where the
  // walk ended (usually home), so the walk places no marks at all.
  const end = input.end;
  const visits = end ? progress.visits.filter((v) => !isPrivateTile(v.tile, [end])) : [];
  const durationMs = Math.max(0, input.endedAt - progress.startedAt);
  // Time spent above the speed limit doesn't count toward a qualifying walk.
  const countedMs = Math.max(0, durationMs - progress.tooFastMs);
  const qualifies =
    countedMs >= QUALIFYING_WALK_MS || progress.countedDistanceM >= QUALIFYING_WALK_M;
  const marksPassed = visits.filter((v) => v.kind === 'mark').length;
  const newTiles = visits.filter((v) => v.kind === 'new').length;
  // Sniffs only count on a walk that counts, and never near home (the
  // visits above already left those tiles out).
  const sniffList: Sniff[] = qualifies
    ? visits.flatMap((v) => (v.sniffs ?? []).map((dog) => ({ dog, tile: v.tile, at: v.at })))
    : [];

  return {
    startedAt: progress.startedAt,
    endedAt: input.endedAt,
    durationMs,
    countedDistanceM: progress.countedDistanceM,
    tooFastDistanceM: progress.tooFastDistanceM,
    tooFastMs: progress.tooFastMs,
    qualifies,
    visits,
    marksPassed,
    newTiles,
    sniffs: sniffList.length,
    sniffList,
    rewards: computeRewards({
      qualifies,
      firstWalkToday: input.firstWalkToday,
      marksPassed,
      newTiles,
      rareProgress: input.rareProgress,
    }),
    tileUpdates: visits.map((v) => ({ tile: v.tile, lastVisitedAt: v.at, markedAt: v.at })),
  };
}

/** True if a point is inside the privacy zone around any of `centers`. */
export function isInPrivacyZone(point: LatLng, centers: readonly LatLng[]): boolean {
  return isNearAny(point, centers, PRIVACY_RADIUS_M);
}
