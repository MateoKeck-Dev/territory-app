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
