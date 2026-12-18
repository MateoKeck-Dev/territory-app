/**
 * Rules for buying, kept apart from storage so they can be tested alone.
 *
 * Bones are a number in the wallet. Rare finds are real items the dog
 * owns, so paying in rare finds trades some in. The player is shown which
 * ones first, and the rule protects their favourites: duplicates go first,
 * and anything placed in the den or being worn is never traded.
 */
import { catalogueItem, type CatalogueItem } from './catalogue';

export type RareInstance = { id: number; itemId: string; earnedAt: number; inUse: boolean };

/**
 * Picks `count` rare finds to trade in, or null if there aren't enough
 * free ones. Spare copies go first (oldest first) so the last copy of a
 * kind is kept for as long as possible.
 */
export function chooseTradeIns(instances: RareInstance[], count: number): RareInstance[] | null {
  if (count <= 0) return [];
  const free = instances.filter((i) => !i.inUse);
  if (free.length < count) return null;

  const copies = new Map<string, number>();
  for (const i of instances) copies.set(i.itemId, (copies.get(i.itemId) ?? 0) + 1);

  const picked: RareInstance[] = [];
  const left = new Map(copies);
  // Spares: copies beyond the one the player keeps of each kind.
  const byAge = [...free].sort((a, b) => a.earnedAt - b.earnedAt || a.id - b.id);
  for (const i of byAge) {
    if (picked.length === count) break;
    if ((left.get(i.itemId) ?? 0) > 1) {
      picked.push(i);
      left.set(i.itemId, (left.get(i.itemId) ?? 0) - 1);
    }
  }
  // Still short: last copies, oldest first.
  for (const i of byAge) {
    if (picked.length === count) break;
    if (!picked.includes(i)) picked.push(i);
  }
  return picked;
}

export type PurchasePlan =
  | { ok: true; item: CatalogueItem; bones: number; tradeIns: RareInstance[] }
  | { ok: false; reason: 'not-for-sale' | 'already-owned' | 'need-bones' | 'need-rare'; short?: number };

/** What buying `itemId` would cost right now, without changing anything. */
export function planPurchase(
  itemId: string,
  state: { bones: number; rare: RareInstance[]; ownsOutfit: (id: string) => boolean },
): PurchasePlan {
  const item = catalogueItem(itemId);
  if (!item || !item.price) return { ok: false, reason: 'not-for-sale' };
  if (item.kind === 'outfit' && state.ownsOutfit(item.id)) return { ok: false, reason: 'already-owned' };
  if ('bones' in item.price) {
    if (state.bones < item.price.bones) {
      return { ok: false, reason: 'need-bones', short: item.price.bones - state.bones };
    }
    return { ok: true, item, bones: item.price.bones, tradeIns: [] };
  }
  const tradeIns = chooseTradeIns(state.rare, item.price.rare);
  if (!tradeIns) {
    const free = state.rare.filter((i) => !i.inUse).length;
    return { ok: false, reason: 'need-rare', short: item.price.rare - free };
  }
  return { ok: true, item, bones: 0, tradeIns };
}
