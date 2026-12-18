import { describe, expect, it } from 'vitest';

import { CATALOGUE, STARTER_DEN, catalogueItem, shopItems } from '../catalogue';
import { GRIDS, canPlace, freeSpots, snap, type Placement } from '../grid';
import { chooseTradeIns, planPurchase, type RareInstance } from '../shop';
import { RARE_ITEMS } from '../../game/rareItems';

const at = (instanceKey: string, itemId: string, x: number, y: number): Placement => {
  const item = catalogueItem(itemId);
  if (item?.kind !== 'den') throw new Error(itemId);
  return { instanceKey, itemId, surface: item.surface, x, y };
};

describe('catalogue', () => {
  it('has unique lowercase-dash ids, which are also the art file names', () => {
    const ids = CATALOGUE.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('lists every rare find and never sells one', () => {
    for (const r of RARE_ITEMS) {
      const item = catalogueItem(r.id);
      expect(item).toBeDefined();
      expect(item?.price).toBeNull();
    }
    expect(shopItems('den').every((i) => i.price !== null)).toBe(true);
  });

  it('can earn everything by walking: no outfit is cash-only', () => {
    for (const item of CATALOGUE) if (item.cashPrice) expect(item.price).not.toBeNull();
  });

  it('every den item fits its surface somewhere in an empty den', () => {
    for (const item of CATALOGUE) {
      if (item.kind === 'den') expect(freeSpots([], item.id).length, item.id).toBeGreaterThan(0);
    }
  });

  it('the starter den is a valid layout', () => {
    const placed: Placement[] = [];
    STARTER_DEN.forEach((s, i) => {
      expect(canPlace(placed, s.itemId, s.surface, s.x, s.y), s.itemId).toBe(true);
      placed.push(at(`s${i}`, s.itemId, s.x, s.y));
    });
  });
});

describe('snap grid', () => {
  it('keeps items inside the grid', () => {
    expect(canPlace([], 'dog-bed', 'floor', 6, 3)).toBe(true);
    expect(canPlace([], 'dog-bed', 'floor', 7, 3)).toBe(false); // 2 wide, would hang off the right
    expect(canPlace([], 'food-bowl', 'floor', -1, 3)).toBe(false);
    expect(canPlace([], 'food-bowl', 'floor', 0, GRIDS.floor.rows)).toBe(false);
  });

  it('only on the item’s own surface', () => {
    expect(canPlace([], 'window', 'floor', 4, 0)).toBe(false);
    expect(canPlace([], 'food-bowl', 'wall', 3, 0)).toBe(false);
    expect(canPlace([], 'candle', 'shelf', 2, 1)).toBe(true);
  });

  it('never on the doghouse, the shelves or the dog’s spot', () => {
    expect(canPlace([], 'food-bowl', 'floor', 1, 1)).toBe(false); // doghouse
    expect(canPlace([], 'food-bowl', 'floor', 3, 3)).toBe(false); // the dog
    expect(canPlace([], 'paw-print-frame', 'wall', 6, 1)).toBe(false); // shelves
    expect(canPlace([], 'paw-print-frame', 'wall', 1, 0)).toBe(true); // above the doghouse roof
  });

  it('items can’t overlap, but a moved item doesn’t block itself', () => {
    const bed = at('a', 'dog-bed', 4, 2);
    expect(canPlace([bed], 'food-bowl', 'floor', 5, 2)).toBe(false);
    expect(canPlace([bed], 'food-bowl', 'floor', 6, 2)).toBe(true);
    expect(canPlace([bed], 'dog-bed', 'floor', 5, 2, 'a')).toBe(true);
    expect(canPlace([bed], 'dog-bed', 'floor', 5, 2, 'other')).toBe(false);
  });

  it('snaps a drop to the nearest cell that fits', () => {
    expect(snap([], 'food-bowl', 5.3, 1.6)).toEqual({ x: 5, y: 2 });
    // The dog's spot is taken, so the next nearest free cell wins.
    const s = snap([], 'food-bowl', 3, 3);
    expect(s).not.toBeNull();
    expect(s).not.toEqual({ x: 3, y: 3 });
    // Nothing near fits: no snap.
    const full = freeSpots([], 'candle').map((c, i) => at(`c${i}`, 'candle', c.x, c.y));
    expect(snap(full, 'toy-duck', 1, 0)).toBeNull();
  });
});

describe('buying', () => {
  const rare = (id: number, itemId: string, earnedAt: number, inUse = false): RareInstance => ({
    id, itemId, earnedAt, inUse,
  });

  it('trades in spare copies first, oldest first, and keeps one of each kind', () => {
    const owned = [
      rare(1, 'golden-bone', 10),
      rare(2, 'golden-bone', 20),
      rare(3, 'rainbow-ball', 5),
      rare(4, 'golden-bone', 30),
    ];
    expect(chooseTradeIns(owned, 2)?.map((i) => i.id)).toEqual([1, 2]);
    // Only once spares run out do last copies go.
    expect(chooseTradeIns(owned, 3)?.map((i) => i.id)).toEqual([1, 2, 3]);
  });

  it('never trades in something placed or worn', () => {
    const owned = [rare(1, 'golden-bone', 10, true), rare(2, 'golden-bone', 20), rare(3, 'moon-frisbee', 1)];
    expect(chooseTradeIns(owned, 2)?.map((i) => i.id)).toEqual([2, 3]);
    expect(chooseTradeIns(owned, 3)).toBeNull();
  });

  it('plans bone and rare purchases and says how short you are', () => {
    const none = () => false;
    expect(planPurchase('food-bowl', { bones: 25, rare: [], ownsOutfit: none })).toMatchObject({ ok: true, bones: 20 });
    expect(planPurchase('armchair', { bones: 25, rare: [], ownsOutfit: none })).toEqual({
      ok: false, reason: 'need-bones', short: 95,
    });
    expect(planPurchase('treasure-chest', { bones: 999, rare: [rare(1, 'golden-bone', 1)], ownsOutfit: none })).toEqual({
      ok: false, reason: 'need-rare', short: 2,
    });
    expect(planPurchase('golden-bone', { bones: 999, rare: [], ownsOutfit: none })).toEqual({ ok: false, reason: 'not-for-sale' });
    expect(planPurchase('party-hat', { bones: 999, rare: [], ownsOutfit: (id) => id === 'party-hat' })).toEqual({
      ok: false, reason: 'already-owned',
    });
  });
});
