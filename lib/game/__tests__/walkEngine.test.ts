import { describe, expect, it } from 'vitest';

import {
  BONES_FIRST_WALK_OF_DAY,
  BONES_PER_MARK_PASSED,
  BONES_PER_NEW_TILE,
  BONES_PER_WALK,
  MARK_LIFETIME_MS,
  MAX_RARE_ITEMS_PER_WALK,
  NEW_TILES_PER_RARE_ITEM,
  TILE_NEW_AGAIN_AFTER_MS,
} from '../config';
import { distanceMeters, type LatLng } from '../geo';
import { classifyTile, markStrength, type TileState } from '../marks';
import { pickRareItems, RARE_ITEMS } from '../rareItems';
import { computeRewards, localDayKey } from '../rewards';
import { tileAt, tileRing, tilesBetween } from '../tiles';
import { finalizeWalk, newWalkProgress, processFix, type Fix, type WalkProgress } from '../walkEngine';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 18, 15, 0, 0);

/** Point `meters` east of `origin`. */
function east(origin: LatLng, meters: number): LatLng {
  const dLng = meters / (111320 * Math.cos((origin.lat * Math.PI) / 180));
  return { lat: origin.lat, lng: origin.lng + dLng };
}

const HOME: LatLng = { lat: 40.7128, lng: -74.006 };

/** A straight walk east from HOME at `speedMps`, one fix every `stepS` seconds. */
function walkEast(totalM: number, speedMps = 1.4, stepS = 10, from = HOME, t0 = T0): Fix[] {
  const fixes: Fix[] = [];
  const stepM = speedMps * stepS;
  for (let i = 0; i * stepM <= totalM; i++) {
    fixes.push({ ...east(from, i * stepM), t: t0 + i * stepS * 1000, accuracy: 5 });
  }
  return fixes;
}

function run(
  fixes: Fix[],
  save: Map<string, TileState> = new Map(),
  savedPrivacyCenters: LatLng[] = [],
  startedAt = fixes[0].t,
): WalkProgress {
  let progress = newWalkProgress(startedAt);
  for (const fix of fixes) {
    progress = processFix(progress, fix, (tile) => save.get(tile), savedPrivacyCenters).progress;
  }
  return progress;
}

describe('tiles', () => {
  it('uses hexagons about half a block wide', () => {
    const ring = tileRing(tileAt(HOME));
    expect(ring).toHaveLength(7);
    expect(ring[0]).toEqual(ring[6]);
    const [lng0, lat0] = ring[0];
    const [lng3, lat3] = ring[3];
    const width = distanceMeters({ lat: lat0, lng: lng0 }, { lat: lat3, lng: lng3 });
    expect(width).toBeGreaterThan(35);
    expect(width).toBeLessThan(70);
  });

  it('fills in the tiles between two far-apart fixes', () => {
    const path = tilesBetween(tileAt(HOME), tileAt(east(HOME, 300)));
    expect(path.length).toBeGreaterThan(4);
  });
});

describe('marks', () => {
  it('fade out over about a week', () => {
    expect(markStrength(T0, T0)).toBe(1);
    expect(markStrength(T0, T0 + MARK_LIFETIME_MS / 2)).toBeCloseTo(0.5);
    expect(markStrength(T0, T0 + MARK_LIFETIME_MS)).toBe(0);
    expect(markStrength(null, T0)).toBe(0);
  });

  it('classify tiles: new, own mark, or plain', () => {
    const tile = tileAt(HOME);
    expect(classifyTile(undefined, T0)).toBe('new');
    expect(classifyTile({ tile, lastVisitedAt: T0 - 2 * DAY, markedAt: T0 - 2 * DAY }, T0)).toBe('mark');
    expect(classifyTile({ tile, lastVisitedAt: T0 - 10 * DAY, markedAt: T0 - 10 * DAY }, T0)).toBe('plain');
    expect(
      classifyTile({ tile, lastVisitedAt: T0 - TILE_NEW_AGAIN_AFTER_MS, markedAt: T0 - TILE_NEW_AGAIN_AFTER_MS }, T0),
    ).toBe('new');
  });

  it('do not pay again for a mark left minutes ago', () => {
    const tile = tileAt(HOME);
    expect(classifyTile({ tile, lastVisitedAt: T0 - 10 * 60000, markedAt: T0 - 10 * 60000 }, T0)).toBe('plain');
  });
});

describe('walk engine', () => {
  it('places no marks near where the walk starts', () => {
    const progress = run(walkEast(1000));
    expect(progress.visits.length).toBeGreaterThan(0);
    for (const v of progress.visits) {
      // tile centres in the first ~200 m are excluded; allow half a tile of slack
      expect(v.tile).not.toBe(tileAt(HOME));
    }
    const firstVisitedAt = progress.visits[0].at;
    const metersWhenFirstMarked = ((firstVisitedAt - T0) / 1000) * 1.4;
    expect(metersWhenFirstMarked).toBeGreaterThan(150);
  });

  it('places no marks near earlier walks’ start points either', () => {
    const elsewhere = east(HOME, 2000);
    const progress = run(walkEast(1000, 1.4, 10, elsewhere), new Map(), [east(HOME, 2600)]);
    const near = progress.visits.filter(
      (v) => tileAt(east(HOME, 2600)) === v.tile || tileAt(east(HOME, 2550)) === v.tile,
    );
    expect(near).toHaveLength(0);
  });

  it('counts walking and jogging but not driving', () => {
    const walked = run(walkEast(1000, 1.4));
    expect(walked.countedDistanceM).toBeGreaterThan(950);
    expect(walked.tooFastDistanceM).toBe(0);

    const jogged = run(walkEast(1000, 3.3));
    expect(jogged.countedDistanceM).toBeGreaterThan(950);

    const drove = run(walkEast(2000, 13));
    expect(drove.countedDistanceM).toBe(0);
    expect(drove.tooFastDistanceM).toBeGreaterThan(1900);
    expect(drove.lastStretchTooFast).toBe(true);
    expect(walked.lastStretchTooFast).toBe(false);
    // only the very first fix (at home, private) could ever produce a visit
    expect(drove.visits).toHaveLength(0);
  });

  it('does not let a long stop hide a drive that follows it', () => {
    const fixes = walkEast(400);
    const stopAt = fixes[fixes.length - 1];
    // Stand still for 10 minutes, one fix every 10 s...
    for (let i = 1; i <= 60; i++) fixes.push({ ...stopAt, t: stopAt.t + i * 10000, accuracy: 5 });
    // ...then drive 1 km in a minute.
    const driveStart = fixes[fixes.length - 1].t;
    const from = { lat: stopAt.lat, lng: stopAt.lng };
    for (let i = 1; i <= 6; i++) fixes.push({ ...east(from, i * 170), t: driveStart + i * 10000, accuracy: 5 });
    const progress = run(fixes);
    expect(progress.tooFastDistanceM).toBeGreaterThan(900);
    expect(progress.countedDistanceM).toBeLessThan(450);
  });

  it('still counts slow walking when fixes come faster than the jitter threshold', () => {
    // 0.8 m/s with a fix every 4 s: each step is 3.2 m, under MIN_MOVE_M.
    const progress = run(walkEast(500, 0.8, 4));
    expect(progress.countedDistanceM).toBeGreaterThan(450);
  });

  it('ignores standing-still jitter and inaccurate fixes', () => {
    const fixes: Fix[] = [];
    for (let i = 0; i < 60; i++) {
      fixes.push({ ...east(HOME, (i % 2) * 4), t: T0 + i * 5000, accuracy: 5 });
    }
    fixes.push({ ...east(HOME, 5000), t: T0 + 61 * 5000, accuracy: 500 });
    const progress = run(fixes);
    expect(progress.countedDistanceM).toBe(0);
  });

  it('pays for passing your own marks again and for new tiles', () => {
    const first = run(walkEast(1000));
    const firstSummary = finalizeWalk(first, {
      endedAt: T0 + 20 * 60000,
      end: east(HOME, 1000),
      firstWalkToday: true,
      rareProgress: 0,
    });
    expect(firstSummary.newTiles).toBeGreaterThan(5);
    expect(firstSummary.marksPassed).toBe(0);

    const save = new Map(firstSummary.tileUpdates.map((s) => [s.tile, s]));
    const t1 = T0 + 2 * DAY;
    const second = run(walkEast(1000, 1.4, 10, HOME, t1), save);
    const secondSummary = finalizeWalk(second, {
      endedAt: t1 + 20 * 60000,
      end: east(HOME, 1000),
      firstWalkToday: true,
      rareProgress: firstSummary.rewards.rareProgressAfter,
    });
    expect(secondSummary.marksPassed).toBe(firstSummary.tileUpdates.length);
    expect(secondSummary.newTiles).toBe(0);
    expect(secondSummary.rewards.bones).toBe(
      BONES_PER_WALK + BONES_FIRST_WALK_OF_DAY + secondSummary.marksPassed * BONES_PER_MARK_PASSED,
    );

    // A month later the same tiles count as new again.
    const t2 = T0 + 40 * DAY;
    const later = run(walkEast(1000, 1.4, 10, HOME, t2), save);
    expect(later.visits.every((v) => v.kind === 'new')).toBe(true);
  });

  it('drops marks near where the walk ends', () => {
    const progress = run(walkEast(1000));
    const end = east(HOME, 1000);
    const summary = finalizeWalk(progress, { endedAt: T0 + 20 * 60000, end, firstWalkToday: false, rareProgress: 0 });
    expect(summary.visits.length).toBeLessThan(progress.visits.length);
    expect(summary.visits.some((v) => v.tile === tileAt(end))).toBe(false);
  });

  it('does not count time spent driving toward a qualifying walk', () => {
    const progress = run(walkEast(3000, 13));
    const summary = finalizeWalk(progress, { endedAt: T0 + 6 * 60000, end: east(HOME, 3000), firstWalkToday: true, rareProgress: 0 });
    expect(summary.qualifies).toBe(false);
    expect(summary.rewards.bones).toBe(0);
  });

  it('places no marks when the end point is unknown', () => {
    const progress = run(walkEast(1000));
    expect(progress.visits.length).toBeGreaterThan(0);
    const summary = finalizeWalk(progress, { endedAt: T0 + 20 * 60000, end: null, firstWalkToday: false, rareProgress: 0 });
    expect(summary.visits).toHaveLength(0);
    expect(summary.tileUpdates).toHaveLength(0);
  });

  it('a short walk still earns the base bones', () => {
    const progress = run(walkEast(150));
    const summary = finalizeWalk(progress, {
      endedAt: T0 + 6 * 60000,
      end: HOME,
      firstWalkToday: true,
      rareProgress: 0,
    });
    expect(summary.qualifies).toBe(true);
    expect(summary.rewards.bones).toBe(BONES_PER_WALK + BONES_FIRST_WALK_OF_DAY);
  });
});

describe('rewards', () => {
  it('pays a rare item every few new tiles, capped per walk', () => {
    const one = computeRewards({ qualifies: true, firstWalkToday: false, marksPassed: 0, newTiles: NEW_TILES_PER_RARE_ITEM, rareProgress: 0 });
    expect(one.rareItems).toBe(1);
    expect(one.rareProgressAfter).toBe(0);
    expect(one.bones).toBe(BONES_PER_WALK + NEW_TILES_PER_RARE_ITEM * BONES_PER_NEW_TILE);

    const carried = computeRewards({ qualifies: true, firstWalkToday: false, marksPassed: 0, newTiles: 3, rareProgress: NEW_TILES_PER_RARE_ITEM - 2 });
    expect(carried.rareItems).toBe(1);
    expect(carried.rareProgressAfter).toBe(1);

    const capped = computeRewards({ qualifies: true, firstWalkToday: false, marksPassed: 0, newTiles: 100, rareProgress: 0 });
    expect(capped.rareItems).toBe(MAX_RARE_ITEMS_PER_WALK);
    expect(capped.rareProgressAfter).toBe(NEW_TILES_PER_RARE_ITEM - 1);
  });

  it('gives nothing for the walk itself if it is only a few seconds long', () => {
    const r = computeRewards({ qualifies: false, firstWalkToday: true, marksPassed: 0, newTiles: 0, rareProgress: 0 });
    expect(r.bones).toBe(0);
  });

  it('picks rare items deterministically from the catalogue', () => {
    const a = pickRareItems(3, 42);
    expect(a).toEqual(pickRareItems(3, 42));
    expect(a.every((id) => RARE_ITEMS.some((item) => item.id === id))).toBe(true);
  });

  it('keys days by local date', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
  });
});
