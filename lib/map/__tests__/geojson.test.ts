import { describe, expect, it } from 'vitest';

import { MARK_LIFETIME_MS } from '../../game/config';
import { tileAt } from '../../game/tiles';
import { boundsOf, gridGeoJSON, marksGeoJSON, routeGeoJSON, visitsGeoJSON } from '../geojson';

const T0 = Date.UTC(2026, 11, 18);
const A = tileAt({ lat: 40.7128, lng: -74.006 });
const B = tileAt({ lat: 40.7138, lng: -74.006 });

describe('map geojson', () => {
  it('draws marks fading with age and hides faded ones', () => {
    const { tiles, paws } = marksGeoJSON(
      [
        { tile: A, lastVisitedAt: T0, markedAt: T0 },
        { tile: B, lastVisitedAt: T0 - MARK_LIFETIME_MS, markedAt: T0 - MARK_LIFETIME_MS },
      ],
      T0 + MARK_LIFETIME_MS / 4,
    );
    expect(tiles.features).toHaveLength(1);
    expect(paws.features).toHaveLength(1);
    expect(tiles.features[0].properties.strength).toBeCloseTo(0.75);
    expect(tiles.features[0].geometry.coordinates[0]).toHaveLength(7);
  });

  it('puts icons only on tiles that paid', () => {
    const { tiles, icons } = visitsGeoJSON([
      { tile: A, kind: 'new' },
      { tile: B, kind: 'plain' },
    ]);
    expect(tiles.features).toHaveLength(2);
    expect(icons.features.map((f) => f.properties.kind)).toEqual(['new']);
  });

  it('draws the hex grid only when zoomed in', () => {
    const bounds = { ne: [-74.0, 40.716], sw: [-74.01, 40.71] };
    expect(gridGeoJSON(bounds, 16).features.length).toBeGreaterThan(50);
    expect(gridGeoJSON(bounds, 12).features).toHaveLength(0);
  });

  it('splits the route into counted and too-fast stretches that join up', () => {
    const route = [
      { lat: 0, lng: 0, tooFast: false },
      { lat: 0, lng: 1, tooFast: false },
      { lat: 0, lng: 2, tooFast: true },
      { lat: 0, lng: 3, tooFast: true },
      { lat: 0, lng: 4, tooFast: false },
    ];
    const lines = routeGeoJSON(route).features;
    expect(lines.map((l) => l.properties.tooFast)).toEqual([false, true, false]);
    expect(lines[0].geometry.coordinates).toEqual([[0, 0], [1, 0]]);
    expect(lines[1].geometry.coordinates).toEqual([[1, 0], [2, 0], [3, 0]]);
    expect(lines[2].geometry.coordinates).toEqual([[3, 0], [4, 0]]);
  });

  it('computes route bounds', () => {
    expect(boundsOf([])).toBeNull();
    expect(boundsOf([{ lat: 1, lng: 2 }, { lat: -1, lng: 5 }])).toEqual([[2, -1], [5, 1]]);
  });
});
