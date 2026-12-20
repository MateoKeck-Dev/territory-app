import { describe, expect, it } from 'vitest';

import { MARK_LIFETIME_MS, PRIVACY_RADIUS_M } from '../config';
import type { LatLng } from '../geo';
import { tileAt, type TileId } from '../tiles';
import { finalizeWalk, newWalkProgress, processFix, type Fix, type FriendMarkLookup } from '../walkEngine';

const T0 = Date.UTC(2026, 11, 18, 15, 0, 0);
const HOME: LatLng = { lat: 40.7128, lng: -74.006 };

function east(origin: LatLng, meters: number): LatLng {
  return { lat: origin.lat, lng: origin.lng + meters / (111320 * Math.cos((origin.lat * Math.PI) / 180)) };
}

function walkEast(totalM: number): Fix[] {
  const fixes: Fix[] = [];
  for (let i = 0; i * 14 <= totalM; i++) fixes.push({ ...east(HOME, i * 14), t: T0 + i * 10_000, accuracy: 5 });
  return fixes;
}

/** Friends' marks: tile → [dog, marked at]. */
function friendLookup(marks: Map<TileId, [string, number][]>): FriendMarkLookup {
  return (tile, at) =>
    (marks.get(tile) ?? []).filter(([, markedAt]) => markedAt <= at && markedAt > at - MARK_LIFETIME_MS).map(([dog]) => dog);
}

function walk(fixes: Fix[], lookup: FriendMarkLookup, endAt = fixes.at(-1)!) {
  let progress = newWalkProgress(fixes[0].t);
  const buzzedFor: TileId[] = [];
  for (const fix of fixes) {
    const outcome = processFix(progress, fix, () => undefined, [], lookup);
    progress = outcome.progress;
    for (const v of outcome.newVisits) if (v.sniffs) buzzedFor.push(v.tile);
  }
  const summary = finalizeWalk(progress, {
    endedAt: fixes.at(-1)!.t,
    end: { lat: endAt.lat, lng: endAt.lng },
    firstWalkToday: false,
    rareProgress: 0,
  });
  return { summary, buzzedFor };
}

describe("sniffing friends' marks", () => {
  const route = walkEast(1500);
  const farTile = tileAt(east(HOME, 800));
  const nearHomeTile = tileAt(east(HOME, 40));
  const fadedTile = tileAt(east(HOME, 1000));

  const marks = new Map<TileId, [string, number][]>([
    [farTile, [['rex', T0 - 3600_000], ['ada', T0 - 7200_000]]],
    [nearHomeTile, [['rex', T0 - 3600_000]]],
    [fadedTile, [['rex', T0 - MARK_LIFETIME_MS - 1]]],
  ]);

  it('sniffs fresh friend marks along the way, and buzzes for them', () => {
    const { summary, buzzedFor } = walk(route, friendLookup(marks));
    const sniffs = summary.sniffList ?? [];
    expect(sniffs.filter((s) => s.tile === farTile).map((s) => s.dog).sort()).toEqual(['ada', 'rex']);
    expect(summary.sniffs).toBe(sniffs.length);
    expect(buzzedFor).toContain(farTile);
  });

  it('never sniffs a faded mark', () => {
    const { summary } = walk(route, friendLookup(marks));
    expect((summary.sniffList ?? []).some((s) => s.tile === fadedTile)).toBe(false);
  });

  it('never sniffs near where the walk started or ended', () => {
    expect(PRIVACY_RADIUS_M).toBeGreaterThan(40);
    const { summary } = walk(route, friendLookup(marks));
    expect((summary.sniffList ?? []).some((s) => s.tile === nearHomeTile)).toBe(false);

    // Ending the walk right by Rex and Ada's tile: no sniff there either.
    const endTile = walk(route, friendLookup(marks), { ...east(HOME, 800), t: 0 }).summary;
    expect((endTile.sniffList ?? []).some((s) => s.tile === farTile)).toBe(false);
  });

  it('counts no sniffs on a walk too short to count', () => {
    const { summary } = walk(walkEast(1500).slice(0, 5), friendLookup(new Map([[tileAt(east(HOME, 30)), [['rex', T0 - 1]]]])));
    expect(summary.qualifies).toBe(false);
    expect(summary.sniffList).toEqual([]);
  });

  it('works without friends: no lookup, no sniffs', () => {
    let progress = newWalkProgress(T0);
    for (const fix of route) progress = processFix(progress, fix, () => undefined, []).progress;
    expect(progress.visits.every((v) => v.sniffs === undefined)).toBe(true);
  });
});
