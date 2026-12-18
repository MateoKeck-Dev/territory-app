/**
 * Everything the dog can own: den items (placed on the floor, the wall or
 * a shelf) and outfits (worn in a slot). Each id is also the art file:
 * assets/den/<id>.png or assets/outfits/<id>.png (rare finds keep theirs in
 * assets/items/). Swap a file for real art with the same name and nothing
 * else changes.
 *
 * Prices: basic items cost bones. Exclusive items cost rare finds, which
 * only come from detours into new tiles (and, later, achievements), so
 * they stay show-off items. Some outfits also show a cash price; tonight
 * that is a test purchase and takes no money. Everything can be earned by
 * walking: nothing is cash-only.
 */
import { RARE_ITEMS, type RareItemId } from '../game/rareItems';

export type Surface = 'floor' | 'wall' | 'shelf';
export type OutfitSlot = 'head' | 'face' | 'neck' | 'body';

export type Price = { bones: number } | { rare: number };

type Base = {
  id: string;
  name: string;
  /** null: not sold, only found on walks (rare finds). */
  price: Price | null;
  /** Shown next to the play price; tonight a test purchase, no money taken. */
  cashPrice?: string;
};

export type DenItem = Base & {
  kind: 'den';
  surface: Surface;
  /** Footprint in grid cells. Shelf items are always 1x1. */
  w: number;
  h: number;
};

export type Outfit = Base & { kind: 'outfit'; slot: OutfitSlot };

export type CatalogueItem = DenItem | Outfit;

const floor = (id: string, name: string, price: Price | null, w = 1, h = 1): DenItem => ({
  kind: 'den', id, name, price, surface: 'floor', w, h,
});
const wall = (id: string, name: string, price: Price | null, w = 1, h = 1): DenItem => ({
  kind: 'den', id, name, price, surface: 'wall', w, h,
});
const shelf = (id: string, name: string, price: Price | null): DenItem => ({
  kind: 'den', id, name, price, surface: 'shelf', w: 1, h: 1,
});
const outfit = (id: string, name: string, slot: OutfitSlot, price: Price | null, cashPrice?: string): Outfit => ({
  kind: 'outfit', id, name, slot, price, ...(cashPrice ? { cashPrice } : {}),
});

const b = (bones: number): Price => ({ bones });
const r = (rare: number): Price => ({ rare });

/** Rare finds: earned on walks, never sold. Ids match lib/game/rareItems.ts. */
const RARE_FINDS: Record<RareItemId, CatalogueItem> = {
  'golden-bone': shelf('golden-bone', 'Golden Bone', null),
  'moon-frisbee': wall('moon-frisbee', 'Moon Frisbee', null),
  'royal-cushion': floor('royal-cushion', 'Royal Cushion', null),
  'rainbow-ball': floor('rainbow-ball', 'Rainbow Ball', null),
  'crystal-collar': outfit('crystal-collar', 'Crystal Collar', 'neck', null),
  'star-bandana': outfit('star-bandana', 'Star Bandana', 'neck', null),
};

export const CATALOGUE: CatalogueItem[] = [
  // Floor
  floor('dog-bed', 'Dog Bed', b(60), 2, 1),
  floor('food-bowl', 'Food Bowl', b(20)),
  floor('water-bowl', 'Water Bowl', b(20)),
  floor('tennis-ball', 'Tennis Ball', b(10)),
  floor('toy-box', 'Toy Box', b(40)),
  floor('potted-plant', 'Potted Plant', b(35)),
  floor('welcome-mat', 'Welcome Mat', b(30), 2, 1),
  floor('armchair', 'Armchair', b(120), 2, 1),
  floor('floor-lamp', 'Floor Lamp', b(50)),
  floor('gold-fire-hydrant', 'Gold Fire Hydrant', r(2)),
  floor('treasure-chest', 'Treasure Chest', r(3)),
  // Wall
  wall('window', 'Window', b(90), 2, 2),
  wall('paw-print-frame', 'Paw Print Frame', b(30)),
  wall('bone-clock', 'Bone Clock', b(45)),
  wall('bunting', 'Bunting', b(35), 2, 1),
  wall('leash-hook', 'Leash Hook', b(25)),
  wall('map-poster', 'Map Poster', b(55), 2, 1),
  wall('neon-bone-sign', 'Neon Bone Sign', r(2), 2, 1),
  wall('disco-ball', 'Disco Ball', r(1)),
  // Shelf
  shelf('trophy-cup', 'Trophy Cup', b(40)),
  shelf('toy-duck', 'Toy Duck', b(15)),
  shelf('book-stack', 'Book Stack', b(20)),
  shelf('small-cactus', 'Small Cactus', b(20)),
  shelf('candle', 'Candle', b(15)),
  shelf('snow-globe', 'Snow Globe', b(50)),
  shelf('crystal-geode', 'Crystal Geode', r(1)),
  // Outfits
  outfit('party-hat', 'Party Hat', 'head', b(40)),
  outfit('red-beanie', 'Red Beanie', 'head', b(60)),
  outfit('flower-crown', 'Flower Crown', 'head', b(70)),
  outfit('cowboy-hat', 'Cowboy Hat', 'head', b(90)),
  outfit('paper-crown', 'Paper Crown', 'head', r(2)),
  outfit('cool-sunglasses', 'Cool Sunglasses', 'face', b(45)),
  outfit('round-glasses', 'Round Glasses', 'face', b(35)),
  outfit('bow-tie', 'Bow Tie', 'neck', b(30)),
  outfit('blue-bandana', 'Blue Bandana', 'neck', b(35)),
  outfit('striped-scarf', 'Striped Scarf', 'neck', b(50)),
  outfit('green-hoodie', 'Green Hoodie', 'body', b(100)),
  outfit('yellow-raincoat', 'Yellow Raincoat', 'body', b(120)),
  outfit('holiday-sweater', 'Holiday Sweater', 'body', b(150), '$1.99'),
  outfit('superhero-cape', 'Superhero Cape', 'body', r(3), '$2.99'),
  outfit('astronaut-suit', 'Astronaut Suit', 'body', r(5), '$4.99'),
  ...RARE_ITEMS.map((item) => RARE_FINDS[item.id]),
];

const byId = new Map(CATALOGUE.map((item) => [item.id, item]));

export function catalogueItem(id: string): CatalogueItem | undefined {
  return byId.get(id);
}

export function itemName(id: string): string {
  return byId.get(id)?.name ?? id;
}

export function isRareFind(id: string): boolean {
  return id in RARE_FINDS;
}

export function denItem(id: string): DenItem | undefined {
  const item = byId.get(id);
  return item?.kind === 'den' ? item : undefined;
}

export function outfitItem(id: string): Outfit | undefined {
  const item = byId.get(id);
  return item?.kind === 'outfit' ? item : undefined;
}

/** Den items and outfits on sale (rare finds are never sold). */
export function shopItems(kind: CatalogueItem['kind']): CatalogueItem[] {
  return CATALOGUE.filter((item) => item.kind === kind && item.price !== null);
}

/** Owned by every dog from the start, already placed (see saveData). */
export const STARTER_DEN: { itemId: string; surface: Surface; x: number; y: number }[] = [
  { itemId: 'dog-bed', surface: 'floor', x: 4, y: 2 },
  { itemId: 'food-bowl', surface: 'floor', x: 7, y: 3 },
  { itemId: 'window', surface: 'wall', x: 3, y: 0 },
];
