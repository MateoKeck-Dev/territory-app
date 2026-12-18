import { cellToBoundary, cellToLatLng, gridPathCells, latLngToCell } from 'h3-js';

import { PRIVACY_RADIUS_M, TILE_RESOLUTION } from './config';
import { isNearAny, type LatLng } from './geo';

/** An H3 cell index at TILE_RESOLUTION. */
export type TileId = string;

export function tileAt(point: LatLng): TileId {
  return latLngToCell(point.lat, point.lng, TILE_RESOLUTION);
}

export function tileCenter(tile: TileId): LatLng {
  const [lat, lng] = cellToLatLng(tile);
  return { lat, lng };
}

/**
 * Tiles crossed walking in a straight line from one tile to another,
 * both ends included. Used to fill in tiles skipped between two GPS fixes
 * (the phone may only report every ~10-20 m, or less often with the
 * screen off). Falls back to just the two ends if H3 can't find a path
 * (e.g. across a pentagon).
 */
export function tilesBetween(from: TileId, to: TileId): TileId[] {
  if (from === to) return [from];
  try {
    return gridPathCells(from, to);
  } catch {
    return [from, to];
  }
}

/** True if a tile's center lies inside any privacy zone. */
export function isPrivateTile(tile: TileId, privacyCenters: readonly LatLng[]): boolean {
  return isNearAny(tileCenter(tile), privacyCenters, PRIVACY_RADIUS_M);
}

/** A tile's hexagon as a closed GeoJSON ring of [lng, lat] positions. */
export function tileRing(tile: TileId): [number, number][] {
  const ring = cellToBoundary(tile, true) as [number, number][];
  const [first] = ring;
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
  return ring;
}
