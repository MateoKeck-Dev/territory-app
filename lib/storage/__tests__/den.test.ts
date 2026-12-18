/// <reference types="node" />
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => import('../../test/fakeSqlite'));

type Save = typeof import('../saveData');

/** Gives the wallet bones and rare finds the way a walk would. */
function earn(save: Save, bones: number, rareItemIds: string[], walkId = `w${Math.random()}`) {
  const progress = { startedAt: 1 } as never;
  save.createWalk(walkId, progress);
  save.completeWalk({
    walkId,
    progress,
    summary: {
      endedAt: 1000,
      qualifies: true,
      tileUpdates: [],
      rewards: { bones, rareProgressAfter: 0 },
    } as never,
    end: null,
    rareItemIds,
    walkDay: '2026-12-18',
  });
}

describe('den, store and outfits on the phone', () => {
  let save: Save;
  beforeEach(async () => {
    vi.resetModules();
    save = await import('../saveData');
  });

  it('starts with a small furnished den and nothing to spend', () => {
    const den = save.getDen();
    expect(den.placements.map((p) => p.itemId).sort()).toEqual(['dog-bed', 'food-bowl', 'window']);
    expect(den.unplaced).toEqual([]);
    expect(save.getWallet().bones).toBe(0);
  });

  it('buys with bones, then the item waits to be placed', () => {
    earn(save, 50, []);
    expect(save.buyItem('armchair')).toMatchObject({ ok: false, reason: 'need-bones', short: 70 });
    const res = save.buyItem('potted-plant');
    expect(res.ok).toBe(true);
    expect(save.getWallet().bones).toBe(15);
    const [plant] = save.getDen().unplaced;
    expect(plant.itemId).toBe('potted-plant');

    expect(save.placeItem(plant.instanceKey, 3, 3)).toBe(false); // the dog's spot
    expect(save.placeItem(plant.instanceKey, 0, 3)).toBe(true);
    expect(save.getDen().unplaced).toEqual([]);
    // Moving it again; then back into the dog's things.
    expect(save.placeItem(plant.instanceKey, 1, 3)).toBe(true);
    expect(save.getDen().placements.find((p) => p.instanceKey === plant.instanceKey)).toMatchObject({ x: 1, y: 3 });
    save.removeFromDen(plant.instanceKey);
    expect(save.getDen().unplaced).toHaveLength(1);
  });

  it('pays in rare finds by trading in spares, never ones that are placed', () => {
    earn(save, 0, ['golden-bone', 'golden-bone', 'royal-cushion']);
    const cushion = save.getDen().unplaced.find((i) => i.itemId === 'royal-cushion')!;
    expect(save.placeItem(cushion.instanceKey, 0, 2)).toBe(true);

    expect(save.previewPurchase('treasure-chest')).toMatchObject({ ok: false, reason: 'need-rare', short: 1 });
    expect(save.buyItem('neon-bone-sign')).toMatchObject({ ok: true });
    expect(save.getWallet().rareItemCount).toBe(1); // only the placed cushion is left
    expect(save.getRareItems().map((r) => r.itemId)).toEqual(['royal-cushion']);
    expect(save.getDen().placements.some((p) => p.itemId === 'royal-cushion')).toBe(true);
  });

  it('never trades in a different find from the one the player was shown', () => {
    earn(save, 0, ['royal-cushion', 'star-bandana']);
    const shown = save.previewPurchase('disco-ball');
    expect(shown).toMatchObject({ ok: true });
    const offered = shown.ok ? shown.tradeIns[0].itemId : '';
    // Before confirming, the offered find goes into the den (or onto the dog).
    const instance = save.getDen().unplaced.find((i) => i.itemId === offered);
    if (instance) expect(save.placeItem(instance.instanceKey, 0, 2)).toBe(true);
    else expect(save.wearOutfit(offered)).toBe(true);

    expect(save.buyItem('disco-ball', { expect: shown })).toMatchObject({ ok: false, reason: 'price-changed' });
    expect(save.getWallet().rareItemCount).toBe(2); // nothing spent

    const again = save.previewPurchase('disco-ball');
    expect(again.ok && again.tradeIns[0].itemId).not.toBe(offered);
    expect(save.buyItem('disco-ball', { expect: again }).ok).toBe(true);
  });

  it('a failing listener does not hide a purchase that went through', () => {
    earn(save, 50, []);
    const unsubscribe = save.subscribeToSaveData(() => {
      throw new Error('screen blew up');
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(save.buyItem('potted-plant').ok).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    unsubscribe();
  });

  it('buys, wears and swaps outfits, one per slot, each bought once', () => {
    earn(save, 200, []);
    expect(save.wearOutfit('party-hat')).toBe(false); // not owned yet
    expect(save.buyItem('party-hat').ok).toBe(true);
    expect(save.buyItem('party-hat')).toMatchObject({ ok: false, reason: 'already-owned' });
    expect(save.buyItem('red-beanie').ok).toBe(true);
    expect(save.wearOutfit('party-hat')).toBe(true);
    expect(save.wearOutfit('red-beanie')).toBe(true);
    expect(save.getWardrobe().equipped).toEqual({ head: 'red-beanie' });
    save.takeOffOutfit('head');
    expect(save.getWardrobe().equipped).toEqual({});
    // Outfits never show up as den items.
    expect(save.getDen().unplaced).toEqual([]);
  });

  it('a worn rare outfit can’t be traded in', () => {
    earn(save, 0, ['star-bandana']);
    expect(save.wearOutfit('star-bandana')).toBe(true);
    expect(save.buyItem('disco-ball')).toMatchObject({ ok: false, reason: 'need-rare' });
    save.takeOffOutfit('neck');
    expect(save.buyItem('disco-ball').ok).toBe(true);
    expect(save.getWardrobe().owned).not.toContain('star-bandana');
  });

  it('test purchases take no bones and only work for items with a cash price', () => {
    expect(save.buyItem('party-hat', { testCash: true }).ok).toBe(false);
    expect(save.buyItem('astronaut-suit', { testCash: true }).ok).toBe(true);
    expect(save.getWardrobe().owned).toContain('astronaut-suit');
    expect(save.getWallet().bones).toBe(0);
  });

  it('the welcome outfit is given once and worn', () => {
    save.grantWelcomeOutfit('blue-bandana');
    save.grantWelcomeOutfit('blue-bandana');
    expect(save.getWardrobe()).toEqual({ owned: ['blue-bandana'], equipped: { neck: 'blue-bandana' } });
    // Already-owned: the store won't sell it again.
    expect(save.previewPurchase('blue-bandana')).toMatchObject({ ok: false, reason: 'already-owned' });
  });
});

describe('quests and achievements on the phone', () => {
  let save: Save;
  beforeEach(async () => {
    vi.resetModules();
    save = await import('../saveData');
  });

  function doneWalk(id: string, endedAt: number, over: Record<string, unknown> = {}) {
    const progress = { startedAt: endedAt - 1_200_000 } as never;
    save.createWalk(id, progress);
    save.completeWalk({
      walkId: id,
      progress,
      summary: {
        startedAt: endedAt - 1_200_000,
        endedAt,
        qualifies: true,
        countedDistanceM: 1200,
        marksPassed: 0,
        newTiles: 3,
        visits: [],
        tileUpdates: [],
        rewards: { bones: 10, rareProgressAfter: 0 },
        ...over,
      } as never,
      end: null,
      rareItemIds: [],
      walkDay: '2026-12-18',
    });
  }

  it('pays each finished quest and achievement exactly once', () => {
    const now = new Date(2026, 11, 18, 10).getTime();
    doneWalk('w1', now);
    const paid = save.settleQuests(now, 'w1');
    expect(paid.map((p) => p.key)).toEqual(expect.arrayContaining(['walk-today:2026-12-18', 'achievement:walks-1']));
    const bones = save.getWallet().bones;
    expect(bones).toBe(10 + paid.reduce((n, p) => n + p.bones, 0));

    expect(save.settleQuests(now + 1000, null)).toEqual([]);
    expect(save.getWallet().bones).toBe(bones);
    expect(save.getRewardsForWalk('w1').length).toBe(paid.length);

    const board = save.getQuestBoard(now);
    expect(board.quests.find((q) => q.quest.id === 'walk-today')).toMatchObject({ done: true, paid: true });
    expect(board.achievements.find((a) => a.achievement.id === 'walks-1')?.earnedAt).toBe(now);
  });

  it("tomorrow's walk quest is new again", () => {
    const today = new Date(2026, 11, 18, 10).getTime();
    doneWalk('w1', today);
    save.settleQuests(today, 'w1');
    const tomorrow = today + 86_400_000;
    expect(save.getQuestBoard(tomorrow).quests.find((q) => q.quest.id === 'walk-today')).toMatchObject({ done: false, paid: false });
    doneWalk('w2', tomorrow);
    expect(save.settleQuests(tomorrow, 'w2').map((p) => p.key)).toContain('walk-today:2026-12-19');
  });

  it('picks the star tile again if a walk later ends next to it', async () => {
    const { tileAt, tileCenter } = await import('../../game/tiles');
    const { distanceMeters } = await import('../../game/geo');
    const now = new Date(2026, 11, 16, 10).getTime();
    const home = { lat: 51.51, lng: -0.12 };
    const progress = { startedAt: now - 1_200_000 } as never;
    save.createWalk('w1', progress);
    save.completeWalk({
      walkId: 'w1',
      progress,
      summary: { endedAt: now, qualifies: true, countedDistanceM: 0, marksPassed: 0, newTiles: 0, visits: [], tileUpdates: [{ tile: tileAt(home), lastVisitedAt: now, markedAt: now }], rewards: { bones: 0, rareProgressAfter: 0 } } as never,
      end: null,
      rareItemIds: [],
      walkDay: '2026-12-16',
    });
    const first = save.getQuestBoard(now).targetTile!;
    expect(first).toBeTruthy();
    expect(save.getQuestBoard(now + 1000).targetTile).toBe(first);

    const later = now + 3_600_000;
    const p2 = { startedAt: later - 1_200_000 } as never;
    save.createWalk('w2', p2);
    save.completeWalk({
      walkId: 'w2',
      progress: p2,
      summary: { endedAt: later, qualifies: true, countedDistanceM: 0, marksPassed: 0, newTiles: 0, visits: [], tileUpdates: [], rewards: { bones: 0, rareProgressAfter: 0 } } as never,
      end: tileCenter(first),
      rareItemIds: [],
      walkDay: '2026-12-16',
    });
    const next = save.getQuestBoard(later).targetTile;
    expect(next).not.toBe(first);
    if (next) expect(distanceMeters(tileCenter(next), tileCenter(first))).toBeGreaterThan(200);
  });

  it('an earned badge stays earned after a den item is put away', async () => {
    const { freeSpots } = await import('../../den/grid');
    const now = new Date(2026, 11, 18, 10).getTime();
    earn(save, 1000, []);
    while (save.getDen().placements.length < 10) {
      expect(save.buyItem('potted-plant').ok).toBe(true);
      const [item] = save.getDen().unplaced;
      const [spot] = freeSpots(save.getDen().placements, item.itemId);
      expect(save.placeItem(item.instanceKey, spot.x, spot.y)).toBe(true);
    }
    expect(save.settleQuests(now, null).map((p) => p.key)).toContain('achievement:decorator');
    save.removeFromDen(save.getDen().placements[0].instanceKey);
    const badge = save.getQuestBoard(now).achievements.find((a) => a.achievement.id === 'decorator')!;
    expect(badge).toMatchObject({ done: true, progress: 10, earnedAt: now });
  });

  it('a rare-item achievement adds a rare find', () => {
    const now = new Date(2026, 11, 18, 10).getTime();
    for (let i = 0; i < 50; i++) doneWalk(`w${i}`, now - i * 3_600_000);
    const paid = save.settleQuests(now, null);
    const fifty = paid.find((p) => p.key === 'achievement:walks-50')!;
    expect(fifty.rareItemIds).toHaveLength(1);
    expect(save.getRareItems().map((r) => r.itemId)).toContain(fifty.rareItemIds[0]);
  });
});
