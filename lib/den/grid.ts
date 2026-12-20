/**
 * The den's snap grids. The scene is flat 2D, seen from the front: a wall
 * at the back with two shelves, a floor in front, the doghouse on the left.
 * Every placed item snaps to whole cells on one surface and may not
 * overlap another item, a blocked cell (the doghouse, the shelves, the
 * dog's spot) or the edge.
 *
 *   wall  8x3   x→ 0..7, y↓ 0..2 (0 = top)
 *   floor 8x4   x→ 0..7, y↓ 0..3 (0 = back, next to the wall)
 *   shelf 3x2   x = slot 0..2, y = shelf 0 (top) or 1
 */
import { denItem, type Surface } from './catalogue';

export type Cell = { x: number; y: number };

export type SurfaceGrid = { cols: number; rows: number; blocked: Cell[] };

function cells(xs: number[], ys: number[]): Cell[] {
  return xs.flatMap((x) => ys.map((y) => ({ x, y })));
}

/** Where the doghouse, shelves and dog's spot sit, in grid cells. */
export const DOGHOUSE = { floor: { x: 0, y: 0, w: 3, h: 2 }, wall: { x: 0, y: 1, w: 3, h: 2 } };
export const SHELVES = { wall: { x: 5, y: 0, w: 3, h: 2 } };
export const DOG_SPOT: Cell = { x: 3, y: 3 };

export const GRIDS: Record<Surface, SurfaceGrid> = {
  wall: {
    cols: 8,
    rows: 3,
    blocked: [...cells([0, 1, 2], [1, 2]), ...cells([5, 6, 7], [0, 1])],
  },
  floor: {
    cols: 8,
    rows: 4,
    blocked: [...cells([0, 1, 2], [0, 1]), DOG_SPOT],
  },
  shelf: { cols: 3, rows: 2, blocked: [] },
};

export type Placement = {
  /** One owned copy of an item: 'owned:<row id>' or 'rare:<row id>'. */
  instanceKey: string;
  itemId: string;
  surface: Surface;
  x: number;
  y: number;
};

export function footprint(itemId: string): { w: number; h: number } {
  const item = denItem(itemId);
  if (!item) return { w: 1, h: 1 };
  return item.surface === 'shelf' ? { w: 1, h: 1 } : { w: item.w, h: item.h };
}

function covers(p: { x: number; y: number; w: number; h: number }, c: Cell): boolean {
  return c.x >= p.x && c.x < p.x + p.w && c.y >= p.y && c.y < p.y + p.h;
}

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Whether `itemId` fits with its top-left cell at (x, y) on `surface`.
 * `ignoreKey` leaves out the item being moved, so it can't block itself.
 */
export function canPlace(
  placements: Placement[],
  itemId: string,
  surface: Surface,
  x: number,
  y: number,
  ignoreKey?: string,
): boolean {
  const item = denItem(itemId);
  if (!item || item.surface !== surface) return false;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  const grid = GRIDS[surface];
  const { w, h } = footprint(itemId);
  if (x < 0 || y < 0 || x + w > grid.cols || y + h > grid.rows) return false;
  const box = { x, y, w, h };
  if (grid.blocked.some((c) => covers(box, c))) return false;
  return !placements.some(
    (p) =>
      p.surface === surface &&
      p.instanceKey !== ignoreKey &&
      overlaps(box, { x: p.x, y: p.y, ...footprint(p.itemId) }),
  );
}

/** Every top-left cell where the item could go right now. */
export function freeSpots(placements: Placement[], itemId: string, ignoreKey?: string): Cell[] {
  const item = denItem(itemId);
  if (!item) return [];
  const grid = GRIDS[item.surface];
  const spots: Cell[] = [];
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      if (canPlace(placements, itemId, item.surface, x, y, ignoreKey)) spots.push({ x, y });
    }
  }
  return spots;
}

/**
 * Snaps a drop point (in cells, fractional, measured to the item's
 * top-left corner) to the nearest cell where the item fits, or null if
 * nothing within one cell fits.
 */
export function snap(
  placements: Placement[],
  itemId: string,
  fx: number,
  fy: number,
  ignoreKey?: string,
): Cell | null {
  let best: Cell | null = null;
  let bestD = Infinity;
  for (const spot of freeSpots(placements, itemId, ignoreKey)) {
    const d = Math.hypot(spot.x - fx, spot.y - fy);
    if (d < bestD) {
      best = spot;
      bestD = d;
    }
  }
  return bestD <= 1.5 ? best : null;
}
