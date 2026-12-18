/**
 * Quests and achievements: pure rules, worked out from the walks saved on
 * the phone. Nothing here is ever shown to anyone else.
 *
 * Following the brief's rule (nobody should feel bad about how much they
 * walk), daily quests are about variety (a detour, an old haunt, a friend's
 * mark), and the only daily distance quest is short and can be split over
 * several walks. Big distances live in lifetime achievements, which only
 * ever go up. Nothing is ever "failed" or "missed": a day's quests are
 * simply replaced by the next day's.
 */
import { gridDisk } from 'h3-js';

import { distanceMeters, isNearAny, type LatLng } from '../game/geo';
import { localDayKey } from '../game/rewards';
import { PRIVACY_RADIUS_M, TILE_NEW_AGAIN_AFTER_MS } from '../game/config';
import { tileAt, tileCenter, type TileId } from '../game/tiles';

export type Reward = { bones: number } | { rare: number };

/** What one finished walk contributed. */
export type WalkFact = {
  endedAt: number;
  qualifies: boolean;
  distanceM: number;
  marksPassed: number;
  newTiles: number;
  sniffs: number;
  tiles: TileId[];
};

export type QuestPeriod = 'day' | 'week' | 'month';

export type QuestDef = {
  id: string;
  period: QuestPeriod;
  title: string;
  goal: number;
  reward: Reward;
  /** Only offered to dogs with friends. */
  needsFriends?: boolean;
  /** Progress from this period's walks. */
  measure: (walks: WalkFact[], ctx: { targetTile: TileId | null }) => number;
};

const qualifying = (walks: WalkFact[]) => walks.filter((w) => w.qualifies);
const sum = (walks: WalkFact[], f: (w: WalkFact) => number) => walks.reduce((n, w) => n + f(w), 0);
const distinctDays = (walks: WalkFact[]) => new Set(qualifying(walks).map((w) => localDayKey(w.endedAt))).size;

/** Always one of today's quests: going for a walk is the whole point. */
const WALK_TODAY: QuestDef = {
  id: 'walk-today',
  period: 'day',
  title: 'Go for a walk',
  goal: 1,
  reward: { bones: 10 },
  measure: (w) => qualifying(w).length,
};

/** Two more are picked from these each day. */
const DAILY_POOL: QuestDef[] = [
  {
    id: 'detour',
    period: 'day',
    title: 'Take a detour into a new tile',
    goal: 1,
    reward: { bones: 15 },
    measure: (w) => sum(w, (x) => x.newTiles),
  },
  {
    id: 'old-haunts',
    period: 'day',
    title: 'Pass 5 of your own marks',
    goal: 5,
    reward: { bones: 10 },
    measure: (w) => sum(w, (x) => x.marksPassed),
  },
  {
    id: 'sniff',
    period: 'day',
    title: "Sniff a friend's mark",
    goal: 1,
    reward: { bones: 15 },
    needsFriends: true,
    measure: (w) => sum(w, (x) => x.sniffs),
  },
  {
    id: 'two-walks',
    period: 'day',
    title: 'Two walks today',
    goal: 2,
    reward: { bones: 15 },
    measure: (w) => qualifying(w).length,
  },
];

const TARGET_TILE_QUEST: QuestDef = {
  id: 'star-tile',
  period: 'week',
  title: 'Find the star tile on your map',
  goal: 1,
  reward: { rare: 1 },
  measure: (w, { targetTile }) => (targetTile && w.some((x) => x.tiles.includes(targetTile)) ? 1 : 0),
};

const NEW_TILES_WEEK: QuestDef = {
  id: 'new-tiles-week',
  period: 'week',
  title: 'Visit 10 new tiles this week',
  goal: 10,
  reward: { bones: 40 },
  measure: (w) => sum(w, (x) => x.newTiles),
};

const WEEKLY: QuestDef[] = [
  {
    id: 'three-days-week',
    period: 'week',
    title: 'Walk on 3 different days this week',
    goal: 3,
    reward: { bones: 40 },
    measure: distinctDays,
  },
];

const MONTHLY: QuestDef[] = [
  {
    id: 'walk-days-month',
    period: 'month',
    title: 'Walk on 12 different days this month',
    goal: 12,
    reward: { rare: 1 },
    measure: distinctDays,
  },
  {
    id: 'explorer-month',
    period: 'month',
    title: 'Visit 30 new tiles this month',
    goal: 30,
    reward: { rare: 1 },
    measure: (w) => sum(w, (x) => x.newTiles),
  },
];

export const ALL_QUESTS: QuestDef[] = [WALK_TODAY, ...DAILY_POOL, TARGET_TILE_QUEST, NEW_TILES_WEEK, ...WEEKLY, ...MONTHLY];

// --- periods (local time) --------------------------------------------------

function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Weeks start on Monday. */
export function startOfPeriod(period: QuestPeriod, t: number): number {
  const d = new Date(startOfDay(t));
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period === 'month') d.setDate(1);
  return d.getTime();
}

export function periodKey(period: QuestPeriod, t: number): string {
  const start = new Date(startOfPeriod(period, t));
  const ymd = localDayKey(start.getTime());
  if (period === 'day') return ymd;
  if (period === 'week') return `week-of-${ymd}`;
  return ymd.slice(0, 7);
}

/** Small stable hash, to pick each day's quests and each week's star tile. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The quests on offer for the periods containing `now`. */
export function activeQuests(now: number, opts: { hasFriends: boolean; targetTile: TileId | null }): QuestDef[] {
  const pool = DAILY_POOL.filter((q) => opts.hasFriends || !q.needsFriends);
  const seed = hash(periodKey('day', now));
  const first = pool[seed % pool.length];
  const rest = pool.filter((q) => q !== first);
  const second = rest[Math.floor(seed / pool.length) % rest.length];
  return [WALK_TODAY, first, second, opts.targetTile ? TARGET_TILE_QUEST : NEW_TILES_WEEK, ...WEEKLY, ...MONTHLY];
}

export type QuestState = {
  quest: QuestDef;
  key: string;
  progress: number;
  done: boolean;
};

/** Progress on each active quest, from all walks so far this month or week. */
export function questStates(
  now: number,
  walks: WalkFact[],
  opts: { hasFriends: boolean; targetTile: TileId | null },
): QuestState[] {
  return activeQuests(now, opts).map((quest) => {
    const from = startOfPeriod(quest.period, now);
    const inPeriod = walks.filter((w) => w.endedAt >= from && w.endedAt <= now);
    const progress = Math.min(quest.goal, quest.measure(inPeriod, { targetTile: opts.targetTile }));
    return { quest, key: `${quest.id}:${periodKey(quest.period, now)}`, progress, done: progress >= quest.goal };
  });
}

// --- the weekly star tile --------------------------------------------------

/**
 * Somewhere specific to go this week: a tile 300–600 m from the middle of
 * where the dog usually walks, not visited for a month, and never near
 * where walks start or end. Null until there are walks to go on.
 */
export function pickTargetTile(
  weekKey: string,
  recentTiles: TileId[],
  isRecentlyVisited: (tile: TileId) => boolean,
  privacyCenters: LatLng[],
): TileId | null {
  if (recentTiles.length === 0) return null;
  const centers = recentTiles.map(tileCenter);
  const middle = {
    lat: centers.reduce((n, c) => n + c.lat, 0) / centers.length,
    lng: centers.reduce((n, c) => n + c.lng, 0) / centers.length,
  };
  const candidates = gridDisk(tileAt(middle), 16).filter((tile) => {
    const c = tileCenter(tile);
    const d = distanceMeters(middle, c);
    return d >= 300 && d <= 600 && !isRecentlyVisited(tile) && !isNearAny(c, privacyCenters, PRIVACY_RADIUS_M);
  });
  if (candidates.length === 0) return null;
  candidates.sort();
  return candidates[hash(weekKey) % candidates.length];
}

export const RECENTLY_VISITED_MS = TILE_NEW_AGAIN_AFTER_MS;

// --- achievements ------------------------------------------------------------

/** Lifetime totals. Private to the dog's owner. */
export type Lifetime = {
  walks: number;
  distanceM: number;
  walkDays: number;
  tilesVisited: number;
  detourWalks: number;
  sniffs: number;
  denItemsPlaced: number;
};

export type AchievementDef = {
  id: string;
  title: string;
  description: string;
  goal: number;
  reward: Reward;
  measure: (l: Lifetime) => number;
  /** How to show progress, e.g. "3.2 of 10 km". */
  unit?: 'km';
  /** Only listed once the dog has a friend (or has already sniffed). */
  needsFriends?: boolean;
};

const walksBadge = (n: number, reward: Reward): AchievementDef => ({
  id: `walks-${n}`,
  title: n === 1 ? 'First walk' : `${n} walks`,
  description: n === 1 ? 'Go on your first walk.' : `Go on ${n} walks.`,
  goal: n,
  reward,
  measure: (l) => l.walks,
});
const kmBadge = (km: number, reward: Reward): AchievementDef => ({
  id: `km-${km}`,
  title: `${km} km`,
  description: `Walk ${km} km in all, over any number of walks.`,
  goal: km * 1000,
  reward,
  unit: 'km',
  measure: (l) => Math.round(l.distanceM),
});

export const ACHIEVEMENTS: AchievementDef[] = [
  walksBadge(1, { bones: 20 }),
  walksBadge(10, { bones: 50 }),
  walksBadge(50, { rare: 1 }),
  walksBadge(100, { rare: 1 }),
  kmBadge(10, { bones: 50 }),
  kmBadge(50, { rare: 1 }),
  kmBadge(100, { rare: 1 }),
  kmBadge(500, { rare: 1 }),
  { id: 'days-7', title: 'Regular', description: 'Walk on 7 different days.', goal: 7, reward: { bones: 30 }, measure: (l) => l.walkDays },
  { id: 'days-30', title: 'Creature of habit', description: 'Walk on 30 different days.', goal: 30, reward: { rare: 1 }, measure: (l) => l.walkDays },
  { id: 'tiles-50', title: 'Neighbourhood', description: 'Visit 50 tiles.', goal: 50, reward: { bones: 40 }, measure: (l) => l.tilesVisited },
  { id: 'tiles-250', title: 'Explorer', description: 'Visit 250 tiles.', goal: 250, reward: { rare: 1 }, measure: (l) => l.tilesVisited },
  { id: 'tiles-1000', title: 'Cartographer', description: 'Visit 1,000 tiles.', goal: 1000, reward: { rare: 1 }, measure: (l) => l.tilesVisited },
  { id: 'detours-10', title: 'Detour dog', description: 'Take 10 walks with a detour into a new tile.', goal: 10, reward: { bones: 40 }, measure: (l) => l.detourWalks },
  { id: 'sniffs-1', title: 'Hello, friend', description: "Sniff a friend's mark.", goal: 1, reward: { bones: 20 }, needsFriends: true, measure: (l) => l.sniffs },
  { id: 'sniffs-25', title: 'Social sniffer', description: "Sniff 25 friends' marks.", goal: 25, reward: { rare: 1 }, needsFriends: true, measure: (l) => l.sniffs },
  { id: 'decorator', title: 'Interior decorator', description: 'Have 10 things placed in your den.', goal: 10, reward: { bones: 30 }, measure: (l) => l.denItemsPlaced },
];

export type AchievementState = { achievement: AchievementDef; progress: number; done: boolean };

export function achievementStates(l: Lifetime, opts: { hasFriends: boolean } = { hasFriends: true }): AchievementState[] {
  const shown = ACHIEVEMENTS.filter((a) => !a.needsFriends || opts.hasFriends || a.measure(l) > 0);
  return shown.map((a) => {
    const progress = Math.min(a.goal, a.measure(l));
    return { achievement: a, progress, done: progress >= a.goal };
  });
}

/** Seed for a reward's rare item, so the pick is stable for a given key. */
export function rewardSeed(key: string): number {
  return hash(key);
}
