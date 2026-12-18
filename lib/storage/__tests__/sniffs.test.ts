/// <reference types="node" />
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BONES_PER_SNIFF, MARK_LIFETIME_MS, SNIFF_SEND_WITHIN_MS } from '../../game/config';

vi.mock('expo-sqlite', () => import('../../test/fakeSqlite'));

type Save = typeof import('../saveData');

const DAY = 24 * 3600 * 1000;
const NOW = Date.UTC(2026, 11, 18, 18, 0, 0);
const TILE_A = '8b2a1072b59ffff';
const TILE_B = '8b2a1072b5bffff';
const look = { markings: { baseColor: '#E8A866', markingColor: '#4A3A2E', pattern: 'solid', earStyle: 'floppy', tailStyle: 'curly' }, outfits: {} } as never;

function finishWalk(save: Save, walkId: string, sniffList: { dog: string; tile: string; at: number }[]) {
  const progress = { startedAt: NOW - 3600_000 } as never;
  save.createWalk(walkId, progress);
  return save.completeWalk({
    walkId,
    progress,
    summary: {
      endedAt: NOW - 1000,
      qualifies: true,
      tileUpdates: [{ tile: TILE_A, lastVisitedAt: NOW - 2000, markedAt: NOW - 2000 }],
      rewards: { bones: 10, rareProgressAfter: 0 },
      sniffs: sniffList.length,
      sniffList,
    } as never,
    end: null,
    rareItemIds: [],
    walkDay: '2026-12-18',
  });
}

describe('sniffs on the phone', () => {
  let save: Save;
  beforeEach(async () => {
    vi.resetModules();
    save = await import('../saveData');
    save.setFriends([
      { dogId: 'rex', dogName: 'Rex', look, photoPath: null },
      { dogId: 'ada', dogName: 'Ada', look, photoPath: null },
    ]);
  });

  it("keeps friends' marks, fading after a week, and only friends'", () => {
    save.setFriendMarks([
      { dogId: 'rex', tile: TILE_A, markedAt: NOW - DAY },
      { dogId: 'ada', tile: TILE_A, markedAt: NOW - 8 * DAY },
      { dogId: 'stranger', tile: TILE_B, markedAt: NOW - DAY },
    ]);
    expect(save.getFriendMarks(NOW).map((m) => m.dogId)).toEqual(['rex']);
    expect(save.getFriendMarksAt(TILE_A, NOW)).toEqual(['rex']);
    // Ada's mark was fresh a week ago.
    expect(save.getFriendMarksAt(TILE_A, NOW - 7 * DAY).sort()).toEqual(['ada']);
    // A mark made after the dog passed isn't a sniff.
    expect(save.getFriendMarksAt(TILE_A, NOW - 2 * DAY)).toEqual(['ada']);
    expect(save.getFriendMarksAt(TILE_B, NOW)).toEqual([]);

    // Removing a friend hides their marks at once.
    save.forgetFriend('rex');
    expect(save.getFriendMarks(NOW)).toEqual([]);
  });

  it('shares only marks that have not faded', () => {
    finishWalk(save, 'w1', []);
    expect(save.getMarksToShare(NOW).map((m) => m.tile)).toEqual([TILE_A]);
    expect(save.getMarksToShare(NOW + MARK_LIFETIME_MS)).toEqual([]);
  });

  it('queues sniffs from a walk and pays only the ones the server accepts', () => {
    finishWalk(save, 'w1', [
      { dog: 'rex', tile: TILE_A, at: NOW - 5000 },
      { dog: 'ada', tile: TILE_A, at: NOW - 5000 },
    ]);
    const bonesBefore = save.getWallet().bones;
    const pending = save.getPendingSniffs(NOW);
    expect(pending).toHaveLength(2);
    expect(save.getWalkSniffs('w1')).toEqual({ paid: [], waiting: 2 });

    const paid = save.paySniffs(pending, [{ dog: 'rex', tile: TILE_A }], NOW);
    expect(paid).toBe(BONES_PER_SNIFF);
    expect(save.getWallet().bones).toBe(bonesBefore + BONES_PER_SNIFF);
    const walk = save.getWalkSniffs('w1');
    expect(walk.paid).toMatchObject([{ dogName: 'Rex', sniffs: 1, bones: BONES_PER_SNIFF }]);
    // Ada's waits: her mark may not have reached the server yet.
    expect(walk.waiting).toBe(1);

    // Paying the same answer twice pays nothing more.
    expect(save.paySniffs(pending, [{ dog: 'rex', tile: TILE_A }], NOW)).toBe(0);
  });

  it("drops sniffs the server won't take: too old, or no longer friends", () => {
    finishWalk(save, 'w1', [
      { dog: 'rex', tile: TILE_A, at: NOW - 5000 },
      { dog: 'ada', tile: TILE_B, at: NOW - 5000 },
    ]);
    save.forgetFriend('ada');
    expect(save.getPendingSniffs(NOW).map((s) => s.dog)).toEqual(['rex']);
    expect(save.getPendingSniffs(NOW + SNIFF_SEND_WITHIN_MS)).toEqual([]);
  });

  it('pays the sniffed dog too, and shows it once', () => {
    const before = save.getWallet().bones;
    expect(save.payWasSniffed([{ dogId: 'rex', dogName: 'Rex', sniffs: 2 }, { dogId: 'x', dogName: 'X', sniffs: -4 }], NOW)).toBe(
      2 * BONES_PER_SNIFF,
    );
    expect(save.getWallet().bones).toBe(before + 2 * BONES_PER_SNIFF);
    expect(save.getUnseenWasSniffed()).toMatchObject([{ dogName: 'Rex', sniffs: 2 }]);
    save.markSniffNewsSeen();
    expect(save.getUnseenWasSniffed()).toEqual([]);
  });
});
