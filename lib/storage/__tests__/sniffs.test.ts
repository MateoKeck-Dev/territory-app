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

    const rexPaid = { dog: 'rex', tile: TILE_A, at: NOW - 5000, outcome: 'paid' as const };
    const paid = save.paySniffs(pending, [rexPaid], NOW);
    expect(paid).toBe(BONES_PER_SNIFF);
    expect(save.getWallet().bones).toBe(bonesBefore + BONES_PER_SNIFF);
    const walk = save.getWalkSniffs('w1');
    expect(walk.paid).toMatchObject([{ dogName: 'Rex', sniffs: 1, bones: BONES_PER_SNIFF }]);
    // Ada's waits: her mark may not have reached the server yet.
    expect(walk.waiting).toBe(1);

    // Paying the same answer twice pays nothing more.
    expect(save.paySniffs(pending, [rexPaid], NOW)).toBe(0);
  });

  it('pays the walk whose sniff the server accepted, and drops a refused one unpaid', () => {
    // Two walks pass Rex's same fresh mark; the server takes one a day.
    finishWalk(save, 'w1', [{ dog: 'rex', tile: TILE_A, at: NOW - 9000 }]);
    finishWalk(save, 'w2', [{ dog: 'rex', tile: TILE_A, at: NOW - 5000 }]);
    const pending = save.getPendingSniffs(NOW);
    expect(pending).toHaveLength(2);
    const before = save.getWallet().bones;
    const paid = save.paySniffs(
      pending,
      [
        { dog: 'rex', tile: TILE_A, at: NOW - 5000, outcome: 'paid' },
        { dog: 'rex', tile: TILE_A, at: NOW - 9000, outcome: 'refused' },
      ],
      NOW,
    );
    expect(paid).toBe(BONES_PER_SNIFF);
    expect(save.getWallet().bones).toBe(before + BONES_PER_SNIFF);
    expect(save.getWalkSniffs('w2').paid).toHaveLength(1);
    expect(save.getWalkSniffs('w1')).toEqual({ paid: [], waiting: 0 });
    expect(save.getPendingSniffs(NOW)).toEqual([]);
  });

  it('tells open screens when waiting sniffs are dropped', () => {
    finishWalk(save, 'w1', [{ dog: 'rex', tile: TILE_A, at: NOW - 5000 }]);
    const seen = vi.fn();
    const unsubscribe = save.subscribeToSaveData(seen);
    save.getPendingSniffs(NOW);
    expect(seen).not.toHaveBeenCalled(); // nothing dropped, nothing said
    save.getPendingSniffs(NOW + SNIFF_SEND_WITHIN_MS);
    expect(seen).toHaveBeenCalledTimes(1);
    unsubscribe();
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
    const bonuses = [
      { id: 1, dogId: 'rex', dogName: 'Rex' },
      { id: 2, dogId: 'rex', dogName: 'Rex' },
    ];
    expect(save.payWasSniffed(bonuses, NOW)).toBe(2 * BONES_PER_SNIFF);
    expect(save.getWallet().bones).toBe(before + 2 * BONES_PER_SNIFF);
    expect(save.getUnseenWasSniffed()).toMatchObject([{ dogName: 'Rex', sniffs: 2 }]);
    save.markSniffNewsSeen();
    expect(save.getUnseenWasSniffed()).toEqual([]);
  });

  it('pays a bonus the server sends again (a lost reply) only once', () => {
    const before = save.getWallet().bones;
    save.payWasSniffed([{ id: 1, dogId: 'rex', dogName: 'Rex' }], NOW);
    expect(save.bonusIdsToAck()).toEqual([1]);
    // The ack never reached the server: it sends #1 again, with a new #2.
    expect(save.payWasSniffed([{ id: 1, dogId: 'rex', dogName: 'Rex' }, { id: 2, dogId: 'rex', dogName: 'Rex' }], NOW)).toBe(
      BONES_PER_SNIFF,
    );
    expect(save.getWallet().bones).toBe(before + 2 * BONES_PER_SNIFF);
    save.markBonusesAcked([1, 2]);
    expect(save.bonusIdsToAck()).toEqual([]);
    // A late copy after the ack still doesn't pay.
    expect(save.payWasSniffed([{ id: 2, dogId: 'rex', dogName: 'Rex' }], NOW)).toBe(0);
  });
});
