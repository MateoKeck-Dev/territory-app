/**
 * Turns save data into GeoJSON for the map's layers. Pure functions, so
 * they're unit-tested without Mapbox.
 */
import { polygonToCells } from 'h3-js';

import { TILE_RESOLUTION } from '../game/config';
import { markStrength, type TileState, type TileVisitKind } from '../game/marks';
import { tileCenter, tileRing, type TileId } from '../game/tiles';

type Props = Record<string, string | number | boolean>;
export type Polygons = GeoJSON.FeatureCollection<GeoJSON.Polygon, Props>;
export type Points = GeoJSON.FeatureCollection<GeoJSON.Point, Props>;
export type Lines = GeoJSON.FeatureCollection<GeoJSON.LineString, Props>;

function hexFeature(tile: TileId, properties: Props): GeoJSON.Feature<GeoJSON.Polygon, Props> {
  return {
    type: 'Feature',
    id: tile,
    properties: { tile, ...properties },
    geometry: { type: 'Polygon', coordinates: [tileRing(tile)] },
  };
}

function centerFeature(tile: TileId, properties: Props): GeoJSON.Feature<GeoJSON.Point, Props> {
  const c = tileCenter(tile);
  return {
    type: 'Feature',
    id: tile,
    properties: { tile, ...properties },
    geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
  };
}

/**
 * Friends' marks: one hexagon per tile (the freshest friend's mark on it),
 * fading like your own. Your own marks are drawn on top.
 */
export function friendMarksGeoJSON(
  marks: readonly { tile: TileId; markedAt: number }[],
  now: number,
): Polygons {
  const strongest = new Map<TileId, number>();
  for (const m of marks) {
    const strength = markStrength(m.markedAt, now);
    if (strength > (strongest.get(m.tile) ?? 0)) strongest.set(m.tile, strength);
  }
  return {
    type: 'FeatureCollection',
    features: [...strongest].map(([tile, strength]) => hexFeature(tile, { strength })),
  };
}

/** This dog's marks: a tinted hexagon and a paw, both fading with the mark's strength. */
export function marksGeoJSON(marks: readonly TileState[], now: number): { tiles: Polygons; paws: Points } {
  const live = marks
    .map((m) => ({ tile: m.tile, strength: markStrength(m.markedAt, now) }))
    .filter((m) => m.strength > 0);
  return {
    tiles: {
      type: 'FeatureCollection',
      features: live.map((m) => hexFeature(m.tile, { strength: m.strength })),
    },
    paws: {
      type: 'FeatureCollection',
      features: live.map((m) => centerFeature(m.tile, { strength: m.strength })),
    },
  };
}

/** Tiles a walk passed, coloured by what each one paid. */
export function visitsGeoJSON(
  visits: readonly { tile: TileId; kind: TileVisitKind }[],
): { tiles: Polygons; icons: Points } {
  return {
    tiles: {
      type: 'FeatureCollection',
      features: visits.map((v) => hexFeature(v.tile, { kind: v.kind })),
    },
    icons: {
      type: 'FeatureCollection',
      features: visits
        .filter((v) => v.kind !== 'plain')
        .map((v) => centerFeature(v.tile, { kind: v.kind })),
    },
  };
}

/** The hex grid drawn faintly over the visible map, so it reads as a game board. */
export const GRID_MIN_ZOOM = 14.5;
const GRID_MAX_TILES = 2500;

export function gridGeoJSON(
  bounds: { ne: [number, number] | number[]; sw: [number, number] | number[] },
  zoom: number,
): Polygons {
  const empty: Polygons = { type: 'FeatureCollection', features: [] };
  if (zoom < GRID_MIN_ZOOM) return empty;
  const [east, north] = bounds.ne;
  const [west, south] = bounds.sw;
  let cells: string[];
  try {
    cells = polygonToCells(
      [
        [south, west],
        [south, east],
        [north, east],
        [north, west],
      ],
      TILE_RESOLUTION,
    );
  } catch {
    return empty;
  }
  if (cells.length > GRID_MAX_TILES) return empty;
  return { type: 'FeatureCollection', features: cells.map((c) => hexFeature(c, {})) };
}

/**
 * A route as line segments: counted stretches solid, too-fast stretches
 * (which earned nothing) drawn separately so the recap can grey them out.
 */
export function routeGeoJSON(route: readonly { lat: number; lng: number; tooFast: boolean }[]): Lines {
  const features: GeoJSON.Feature<GeoJSON.LineString, Props>[] = [];
  const flush = (tooFast: boolean, coords: number[][]) => {
    if (coords.length > 1) {
      features.push({
        type: 'Feature',
        properties: { tooFast },
        geometry: { type: 'LineString', coordinates: coords },
      });
    }
  };
  let tooFast = false;
  let coords: number[][] = [];
  route.forEach((p, i) => {
    const coord = [p.lng, p.lat];
    // A point's flag describes the stretch that ended at it.
    const segmentFast = i > 0 && p.tooFast;
    if (i > 0 && segmentFast !== tooFast) {
      const joint = coords[coords.length - 1];
      flush(tooFast, coords);
      tooFast = segmentFast;
      coords = joint ? [joint] : [];
    }
    coords.push(coord);
  });
  flush(tooFast, coords);
  return { type: 'FeatureCollection', features };
}

/** [[west, south], [east, north]] around a set of points, or null if there are none. */
export function boundsOf(points: readonly { lat: number; lng: number }[]): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const p of points) {
    west = Math.min(west, p.lng);
    east = Math.max(east, p.lng);
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
  }
  return [
    [west, south],
    [east, north],
  ];
}
