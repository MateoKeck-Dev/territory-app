import { MARK_LIFETIME_MS, MARK_REPASS_MIN_AGE_MS, TILE_NEW_AGAIN_AFTER_MS } from './config';
import type { TileId } from './tiles';

/** What this dog's save data remembers about one tile. */
export type TileState = {
  tile: TileId;
  /** Last time a counted walk passed through this tile (ms since epoch). */
  lastVisitedAt: number;
  /** When this dog's scent mark here was last placed or refreshed, if ever. */
  markedAt: number | null;
};

/** 1 for a fresh mark, fading linearly to 0 after MARK_LIFETIME_MS. */
export function markStrength(markedAt: number | null, now: number): number {
  if (markedAt === null) return 0;
  const age = now - markedAt;
  if (age < 0) return 1;
  if (age >= MARK_LIFETIME_MS) return 0;
  return 1 - age / MARK_LIFETIME_MS;
}

export function hasActiveMark(state: TileState | undefined, now: number): boolean {
  return !!state && markStrength(state.markedAt, now) > 0;
}

/** Never visited, or not for about a month: counts as new and pays the detour bonus. */
export function isNewTile(state: TileState | undefined, now: number): boolean {
  return !state || now - state.lastVisitedAt >= TILE_NEW_AGAIN_AFTER_MS;
}

/**
 * How a walk's first pass through a tile is scored, judged against the
 * dog's save data from before this walk began.
 * - 'mark': passed one of your own marks again (rewards the usual route)
 * - 'new': a new tile (rewards a detour; never runs out)
 * - 'plain': seen within the month, but the mark has faded (or was left
 *   less than an hour ago); leaves a fresh mark only
 */
export type TileVisitKind = 'mark' | 'new' | 'plain';

export function classifyTile(state: TileState | undefined, now: number): TileVisitKind {
  if (isNewTile(state, now)) return 'new';
  if (
    state &&
    state.markedAt !== null &&
    hasActiveMark(state, now) &&
    now - state.markedAt >= MARK_REPASS_MIN_AGE_MS
  ) {
    return 'mark';
  }
  return 'plain';
}
