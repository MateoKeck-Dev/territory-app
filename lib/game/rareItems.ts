/**
 * Rare items: the show-off items, earned by exploring new tiles (and,
 * later, achievements). Each id doubles as the item's art file name:
 * assets/items/<id>.png. Each is a den item or an outfit (see lib/den/catalogue.ts), and exclusive store items are paid for by trading rare finds in.
 */
export const RARE_ITEMS = [
  { id: 'golden-bone', name: 'Golden Bone' },
  { id: 'crystal-collar', name: 'Crystal Collar' },
  { id: 'star-bandana', name: 'Star Bandana' },
  { id: 'moon-frisbee', name: 'Moon Frisbee' },
  { id: 'royal-cushion', name: 'Royal Cushion' },
  { id: 'rainbow-ball', name: 'Rainbow Ball' },
] as const;

export type RareItemId = (typeof RARE_ITEMS)[number]['id'];

export function rareItemName(id: string): string {
  return RARE_ITEMS.find((item) => item.id === id)?.name ?? id;
}

/** Small deterministic PRNG (mulberry32) so a walk's picks are reproducible from its seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks `count` rare items (repeats allowed) for a walk. */
export function pickRareItems(count: number, seed: number): RareItemId[] {
  const rand = mulberry32(seed);
  return Array.from(
    { length: count },
    () => RARE_ITEMS[Math.floor(rand() * RARE_ITEMS.length)].id,
  );
}
