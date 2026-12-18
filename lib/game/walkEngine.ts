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

export type TileVisit = { tile: TileId; kind: TileVisitKind; at: number };

export type WalkProgress = {
  startedAt: number;
  /** First usable fix: the centre of this walk's start privacy zone. */
  start: LatLng | null;
  /** Last fix that distance and speed are measured from. */
  last: Fix | null;
  countedDistanceM: number;
  /** Distance and time covered above the speed limit, which earn nothing. */
  tooFastDistanceM: number;
  tooFastMs: number;
  /** Whether the latest stretch was above the speed limit (for the live screen). */
  lastStretchTooFast: boolean;
  /** First pass through each tile this walk, in the order walked. */
  visits: TileVisit[];
};

export type TileLookup = (tile: TileId) => TileState | undefined;

export function newWalkProgress(startedAt: number): WalkProgress {
  return {
    startedAt,
    start: null,
    last: null,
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
): FixOutcome {
  const rejected: FixOutcome = { progress, newVisits: [], accepted: false, tooFast: false };
  if (fix.accuracy != null && fix.accuracy > MAX_FIX_ACCURACY_M) return rejected;

  const start = progress.start ?? { lat: fix.lat, lng: fix.lng };
  const privacyCenters = [start, ...savedPrivacyCenters];

  if (!progress.last) {
    const next: WalkProgress = { ...progress, start, last: fix };
    const newVisits = visitTiles(next, [tileAt(fix)], fix.t, lookup, privacyCenters);
    return { progress: next, newVisits, accepted: true, tooFast: false };
  }

  const last = progress.last;
  const dt = fix.t - last.t;
  const d = distanceMeters(last, fix);
  // Too soon or too close to judge: hold on to `last` and wait for a
  // fix that's clearly moved, so standing still doesn't add distance and
  // GPS jitter over a second or two never looks like a sprint.
  if (dt < MIN_SPEED_SAMPLE_MS || d < MIN_MOVE_M) return rejected;

  if (d / (dt / 1000) > MAX_SPEED_MPS) {
    const next: WalkProgress = {
      ...progress,
      start,
      last: fix,
      tooFastDistanceM: progress.tooFastDistanceM + d,
      tooFastMs: progress.tooFastMs + dt,
      lastStretchTooFast: true,
    };
    return { progress: next, newVisits: [], accepted: true, tooFast: true };
  }

  const tiles = d <= MAX_GAP_FILL_M ? tilesBetween(tileAt(last), tileAt(fix)) : [tileAt(fix)];
  const next: WalkProgress = {
    ...progress,
    start,
    last: fix,
    countedDistanceM: progress.countedDistanceM + d,
    lastStretchTooFast: false,
  };
  const newVisits = visitTiles(next, tiles, fix.t, lookup, privacyCenters);
  return { progress: next, newVisits, accepted: true, tooFast: false };
}

/** Appends first-time visits to `progress.visits` (mutates the fresh copy only). */
function visitTiles(
  progress: WalkProgress,
  tiles: TileId[],
  at: number,
  lookup: TileLookup,
  privacyCenters: readonly LatLng[],
): TileVisit[] {
  const seen = new Set(progress.visits.map((v) => v.tile));
  const added: TileVisit[] = [];
  for (const tile of tiles) {
    if (seen.has(tile) || isPrivateTile(tile, privacyCenters)) continue;
    seen.add(tile);
    added.push({ tile, kind: classifyTile(lookup(tile), progress.startedAt), at });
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
  rewards: RewardResult;
  /** Save-data rows to write back: every visited tile gets a fresh mark. */
  tileUpdates: TileState[];
};

export type FinalizeInput = {
  endedAt: number;
  /** Where the walk ended (usually home): no marks near it either. */
  end: LatLng | null;
  firstWalkToday: boolean;
  rareProgress: number;
};

export function finalizeWalk(progress: WalkProgress, input: FinalizeInput): WalkSummary {
  const visits = input.end
    ? progress.visits.filter((v) => !isPrivateTile(v.tile, [input.end as LatLng]))
    : progress.visits;
  const durationMs = Math.max(0, input.endedAt - progress.startedAt);
  const qualifies =
    durationMs >= QUALIFYING_WALK_MS || progress.countedDistanceM >= QUALIFYING_WALK_M;
  const marksPassed = visits.filter((v) => v.kind === 'mark').length;
  const newTiles = visits.filter((v) => v.kind === 'new').length;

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
