import {
  BONES_FIRST_WALK_OF_DAY,
  BONES_PER_MARK_PASSED,
  BONES_PER_NEW_TILE,
  BONES_PER_WALK,
  MAX_RARE_ITEMS_PER_WALK,
  NEW_TILES_PER_RARE_ITEM,
} from './config';

export type RewardReason = 'walk' | 'first-walk-of-day' | 'marks-passed' | 'new-tiles';

export type RewardLine = { reason: RewardReason; count: number; bones: number };

export type RewardInput = {
  /** Lasted QUALIFYING_WALK_MS or covered QUALIFYING_WALK_M of counted distance. */
  qualifies: boolean;
  /** No earlier qualifying walk today (the dog's local calendar day). */
  firstWalkToday: boolean;
  marksPassed: number;
  newTiles: number;
  /** New tiles explored toward the next rare item, carried from earlier walks. */
  rareProgress: number;
};

export type RewardResult = {
  lines: RewardLine[];
  bones: number;
  rareItems: number;
  rareProgressAfter: number;
};

export function computeRewards(input: RewardInput): RewardResult {
  const lines: RewardLine[] = [];
  if (input.qualifies) {
    lines.push({ reason: 'walk', count: 1, bones: BONES_PER_WALK });
    if (input.firstWalkToday && BONES_FIRST_WALK_OF_DAY > 0) {
      lines.push({ reason: 'first-walk-of-day', count: 1, bones: BONES_FIRST_WALK_OF_DAY });
    }
  }
  if (input.marksPassed > 0) {
    lines.push({
      reason: 'marks-passed',
      count: input.marksPassed,
      bones: input.marksPassed * BONES_PER_MARK_PASSED,
    });
  }
  if (input.newTiles > 0) {
    lines.push({
      reason: 'new-tiles',
      count: input.newTiles,
      bones: input.newTiles * BONES_PER_NEW_TILE,
    });
  }

  const progress = Math.max(0, input.rareProgress) + input.newTiles;
  const rareItems = Math.min(Math.floor(progress / NEW_TILES_PER_RARE_ITEM), MAX_RARE_ITEMS_PER_WALK);
  // When the per-walk cap bites, keep the bar one tile short of the next
  // item rather than banking an unbounded surplus.
  const rareProgressAfter = Math.min(
    progress - rareItems * NEW_TILES_PER_RARE_ITEM,
    NEW_TILES_PER_RARE_ITEM - 1,
  );

  return {
    lines,
    bones: lines.reduce((sum, l) => sum + l.bones, 0),
    rareItems,
    rareProgressAfter,
  };
}

/** Local calendar day, e.g. "2026-12-18", for first-walk-of-the-day checks. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
