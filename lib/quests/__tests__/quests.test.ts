import { describe, expect, it } from 'vitest';

import { ACHIEVEMENTS, ALL_QUESTS, achievementStates, activeQuests, periodKey, pickTargetTile, questStates, startOfPeriod, type WalkFact } from '../quests';
import { distanceMeters } from '../../game/geo';
import { tileAt, tileCenter } from '../../game/tiles';

const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).getTime();
const walk = (endedAt: number, over: Partial<WalkFact> = {}): WalkFact => ({
  endedAt,
  qualifies: true,
  distanceM: 600,
  marksPassed: 0,
  newTiles: 0,
  sniffs: 0,
  tiles: [],
  ...over,
});
const noFriends = { hasFriends: false, targetTile: null };

describe('periods', () => {
  it('weeks start on Monday, months on the 1st, in local time', () => {
    const fri = at(2026, 12, 18);
    expect(new Date(startOfPeriod('week', fri)).getDay()).toBe(1);
    expect(new Date(startOfPeriod('week', fri)).getDate()).toBe(14);
    expect(new Date(startOfPeriod('month', fri)).getDate()).toBe(1);
    expect(periodKey('day', fri)).toBe('2026-12-18');
    expect(periodKey('week', fri)).toBe('week-of-2026-12-14');
    expect(periodKey('month', fri)).toBe('2026-12');
    // Sunday still belongs to the week that started on Monday.
    expect(periodKey('week', at(2026, 12, 20))).toBe('week-of-2026-12-14');
  });
});

describe('quests', () => {
  it('every day offers "Go for a walk" plus two others, the same all day', () => {
    for (let d = 1; d <= 28; d++) {
      const morning = activeQuests(at(2026, 12, d, 7), noFriends).filter((q) => q.period === 'day');
      const evening = activeQuests(at(2026, 12, d, 21), noFriends).filter((q) => q.period === 'day');
      expect(morning.map((q) => q.id)).toEqual(evening.map((q) => q.id));
      expect(morning[0].id).toBe('walk-today');
      expect(new Set(morning.map((q) => q.id)).size).toBe(3);
    }
  });

  it("never asks a dog with no friends to sniff a friend's mark", () => {
    for (let d = 1; d <= 60; d++) {
      expect(activeQuests(at(2026, 11, 1) + d * 86400000, noFriends).some((q) => q.id === 'sniff')).toBe(false);
    }
  });

  it('a short walk completes the daily walk quest', () => {
    const now = at(2026, 12, 18, 12);
    const states = questStates(now, [walk(at(2026, 12, 18, 8), { distanceM: 300 })], noFriends);
    expect(states.find((s) => s.quest.id === 'walk-today')).toMatchObject({ done: true, key: 'walk-today:2026-12-18' });
  });

  it("yesterday's walks don't count today, but this week's do for weekly quests", () => {
    const now = at(2026, 12, 18, 12);
    const walks = [walk(at(2026, 12, 15)), walk(at(2026, 12, 16)), walk(at(2026, 12, 17))];
    const states = questStates(now, walks, noFriends);
    expect(states.find((s) => s.quest.id === 'walk-today')?.done).toBe(false);
    expect(states.find((s) => s.quest.id === 'three-days-week')?.done).toBe(true);
  });

  it('keeps distance out of the daily quests (it is for lifetime badges)', () => {
    // Walking further changes no daily quest's progress.
    const now = at(2026, 12, 18, 20);
    for (const q of ALL_QUESTS.filter((x) => x.period === 'day')) {
      const short = q.measure([walk(now, { distanceM: 300 })], { targetTile: null });
      const long = q.measure([walk(now, { distanceM: 5000 })], { targetTile: null });
      expect(long, q.id).toBe(short);
    }
  });

  it('lists sniff badges only once the dog has a friend', () => {
    const life = { walks: 0, distanceM: 0, walkDays: 0, tilesVisited: 0, detourWalks: 0, sniffs: 0, denItemsPlaced: 0 };
    const ids = (hasFriends: boolean) => achievementStates(life, { hasFriends }).map((a) => a.achievement.id);
    expect(ids(false)).not.toContain('sniffs-1');
    expect(ids(true)).toContain('sniffs-1');
  });

  it('the star tile quest is done only by walking through that tile', () => {
    const target = tileAt({ lat: 51.51, lng: -0.12 });
    const opts = { hasFriends: false, targetTile: target };
    const now = at(2026, 12, 18);
    expect(questStates(now, [walk(now, { tiles: ['8b1f1d48964efff'] })], opts).find((s) => s.quest.id === 'star-tile')?.done).toBe(false);
    expect(questStates(now, [walk(now, { tiles: [target] })], opts).find((s) => s.quest.id === 'star-tile')?.done).toBe(true);
  });
});

describe('the weekly star tile', () => {
  const home = { lat: 51.5074, lng: -0.1278 };
  const usual = Array.from({ length: 20 }, (_, i) => tileAt({ lat: home.lat + 0.0005 * i, lng: home.lng + 0.0007 * i }));
  const middle = (() => {
    const cs = usual.map(tileCenter);
    return { lat: cs.reduce((n, c) => n + c.lat, 0) / cs.length, lng: cs.reduce((n, c) => n + c.lng, 0) / cs.length };
  })();

  it('is 300–600 m from where you usually walk, somewhere not recently visited, and away from home', () => {
    const tile = pickTargetTile('week-of-2026-12-14', usual, (t) => usual.includes(t), [home])!;
    expect(tile).not.toBeNull();
    const d = distanceMeters(tileCenter(tile), middle);
    expect(d).toBeGreaterThanOrEqual(300);
    expect(d).toBeLessThanOrEqual(600);
    expect(usual).not.toContain(tile);
    expect(distanceMeters(tileCenter(tile), home)).toBeGreaterThan(200);
  });

  it('is the same all week and changes between weeks', () => {
    const a = pickTargetTile('week-of-2026-12-14', usual, () => false, []);
    expect(pickTargetTile('week-of-2026-12-14', usual, () => false, [])).toBe(a);
    const others = ['week-of-2026-12-21', 'week-of-2026-12-28', 'week-of-2027-01-04'].map((w) => pickTargetTile(w, usual, () => false, []));
    expect(others.some((t) => t !== a)).toBe(true);
  });

  it('waits for a first walk', () => {
    expect(pickTargetTile('week-of-2026-12-14', [], () => false, [])).toBeNull();
  });
});

describe('achievements', () => {
  const none = { walks: 0, distanceM: 0, walkDays: 0, tilesVisited: 0, detourWalks: 0, sniffs: 0, denItemsPlaced: 0 };

  it('have unique ids, and distance only ever appears here, as lifetime totals', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ACHIEVEMENTS.filter((a) => a.unit === 'km').length).toBeGreaterThan(0);
  });

  it('track progress and cap at the goal', () => {
    const states = achievementStates({ ...none, walks: 12, distanceM: 12_400 });
    expect(states.find((s) => s.achievement.id === 'walks-10')).toMatchObject({ done: true, progress: 10 });
    expect(states.find((s) => s.achievement.id === 'km-10')?.done).toBe(true);
    expect(states.find((s) => s.achievement.id === 'km-50')).toMatchObject({ done: false, progress: 12_400 });
  });

  it('some pay rare items, as the brief asks', () => {
    expect(ACHIEVEMENTS.some((a) => 'rare' in a.reward)).toBe(true);
  });
});
