/**
 * The game map: Mapbox Standard restyled to look like a board game (warm
 * flat colours, no shop/transit labels, no 3D), with a faint hexagon grid
 * and the dog's fading scent marks on top. The walk recap passes a route
 * and the tiles that walk passed.
 *
 * Needs EXPO_PUBLIC_MAPBOX_TOKEN (a public "pk." token) and a development
 * build: Mapbox doesn't run in Expo Go.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Mapbox, {
  Camera,
  FillLayer,
  Images,
  LineLayer,
  LocationPuck,
  MapView,
  ShapeSource,
  StyleImport,
  SymbolLayer,
  type MapState,
} from '@rnmapbox/maps';

import type { TileState, TileVisitKind } from '../../lib/game/marks';
import { tileCenter, type TileId } from '../../lib/game/tiles';
import {
  boundsOf,
  GRID_MIN_ZOOM,
  gridGeoJSON,
  friendMarksGeoJSON,
  marksGeoJSON,
  routeGeoJSON,
  visitsGeoJSON,
  type Polygons,
} from '../../lib/map/geojson';
import { mapPalette } from '../../lib/map/palette';
import { useTheme } from '../../lib/theme';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '';
if (MAPBOX_TOKEN) {
  Mapbox.setAccessToken(MAPBOX_TOKEN).catch(() => {});
}

export const hasMapboxToken = MAPBOX_TOKEN.startsWith('pk.');

const MAP_IMAGES = {
  'mark-paw': require('../../assets/map/mark-paw.png'),
  'mark-passed': require('../../assets/map/mark-passed.png'),
  'new-tile-star': require('../../assets/map/new-tile-star.png'),
};

type Props = {
  marks: readonly TileState[];
  /** Friends' marks (never strangers'): walk past one for a sniff. */
  friendMarks?: readonly { tile: TileId; markedAt: number }[];
  /** Recap mode: the walk's route and the tiles it passed. */
  route?: readonly { lat: number; lng: number; tooFast: boolean }[];
  visits?: readonly { tile: TileId; kind: TileVisitKind }[];
  /** Keep the camera on the dog (home map). Otherwise fits the route. */
  followUser?: boolean;
  /** Pass the time the marks should be drawn at (defaults to now). */
  now?: number;
  /** This week's star-tile quest: somewhere specific to go. */
  targetTile?: TileId | null;
  style?: StyleProp<ViewStyle>;
};

export function TerritoryMap({ marks, friendMarks, route, visits, followUser = false, now, targetTile, style }: Props) {
  const { colors, fontSizes } = useTheme();
  const [grid, setGrid] = useState<Polygons>({ type: 'FeatureCollection', features: [] });

  const drawnAt = now ?? Date.now();
  const markShapes = useMemo(() => marksGeoJSON(marks, drawnAt), [marks, drawnAt]);
  const friendShapes = useMemo(
    () => (friendMarks && friendMarks.length > 0 ? friendMarksGeoJSON(friendMarks, drawnAt) : null),
    [friendMarks, drawnAt],
  );
  const visitShapes = useMemo(() => (visits ? visitsGeoJSON(visits) : null), [visits]);
  const targetShape = useMemo(
    () => (targetTile ? visitsGeoJSON([{ tile: targetTile, kind: 'new' }]) : null),
    [targetTile],
  );
  const routeShape = useMemo(() => (route ? routeGeoJSON(route) : null), [route]);
  const routeBounds = useMemo(() => (route ? boundsOf(route) : null), [route]);
  // A passive preview (no route, not following) frames the dog's marks, so
  // it doesn't need the phone's location. With no marks yet it falls back to
  // showing where the phone is.
  const markBounds = useMemo(
    () => (route || followUser ? null : boundsOf(marks.map((m) => tileCenter(m.tile)))),
    [marks, route, followUser],
  );
  const framed = routeBounds ?? markBounds;
  const showsUser = followUser || !framed;

  const onMapIdle = useCallback((state: MapState) => {
    setGrid(gridGeoJSON(state.properties.bounds, state.properties.zoom));
  }, []);

  if (!hasMapboxToken) {
    return (
      <View style={[styles.fallback, { backgroundColor: mapPalette.land }, style]}>
        <Text style={{ color: colors.text, fontSize: fontSizes.sm, textAlign: 'center' }}>
          Map needs a Mapbox token. Add EXPO_PUBLIC_MAPBOX_TOKEN to .env. Then rebuild the app on your phone.
        </Text>
      </View>
    );
  }

  return (
    <MapView
      style={[styles.map, style]}
      styleURL="mapbox://styles/mapbox/standard"
      pitchEnabled={false}
      rotateEnabled={false}
      scaleBarEnabled={false}
      compassEnabled={false}
      onMapIdle={onMapIdle}
    >
      <StyleImport
        id="basemap"
        existing
        config={{
          lightPreset: 'day',
          theme: 'default',
          show3dObjects: false,
          show3dBuildings: false,
          show3dTrees: false,
          show3dLandmarks: false,
          show3dFacades: false,
          showPointOfInterestLabels: false,
          showTransitLabels: false,
          showPlaceLabels: false,
          showPedestrianRoads: true,
          colorLand: mapPalette.land,
          colorGreenspaces: mapPalette.grass,
          colorWater: mapPalette.water,
          colorRoads: mapPalette.road,
          colorMotorways: mapPalette.bigRoad,
          colorBuildings: mapPalette.building,
          colorCommercial: mapPalette.land,
          colorEducation: mapPalette.land,
          colorIndustrial: mapPalette.land,
          colorMedical: mapPalette.land,
        }}
      />

      {followUser ? (
        <Camera followUserLocation followZoomLevel={16} animationMode="flyTo" />
      ) : framed ? (
        <Camera
          bounds={{
            ne: framed[1],
            sw: framed[0],
            paddingTop: 60,
            paddingBottom: 60,
            paddingLeft: 40,
            paddingRight: 40,
          }}
          animationDuration={0}
        />
      ) : (
        <Camera followUserLocation followZoomLevel={15} />
      )}

      <Images images={MAP_IMAGES} />

      <ShapeSource id="grid" shape={grid}>
        <LineLayer
          id="grid-lines"
          minZoomLevel={GRID_MIN_ZOOM}
          style={{ lineColor: mapPalette.gridLine, lineWidth: 1, lineOpacity: 0.55 }}
        />
      </ShapeSource>

      {!visitShapes && friendShapes && (
        <ShapeSource id="friend-mark-tiles" shape={friendShapes}>
          <FillLayer
            id="friend-mark-tiles-fill"
            style={{
              fillColor: mapPalette.friendMark,
              fillOpacity: ['*', 0.4, ['get', 'strength']],
              fillOutlineColor: mapPalette.friendMarkOutline,
            }}
          />
        </ShapeSource>
      )}

      {!visitShapes && (
        <>
          <ShapeSource id="mark-tiles" shape={markShapes.tiles}>
            <FillLayer
              id="mark-tiles-fill"
              style={{
                fillColor: mapPalette.mark,
                fillOpacity: ['*', 0.45, ['get', 'strength']],
                fillOutlineColor: mapPalette.markOutline,
              }}
            />
          </ShapeSource>
          <ShapeSource id="mark-paws" shape={markShapes.paws}>
            <SymbolLayer
              id="mark-paws-icon"
              minZoomLevel={14}
              style={{
                iconImage: 'mark-paw',
                iconSize: ['interpolate', ['linear'], ['zoom'], 14, 0.12, 18, 0.3],
                iconOpacity: ['max', 0.25, ['get', 'strength']],
                iconAllowOverlap: true,
              }}
            />
          </ShapeSource>
        </>
      )}

      {targetShape && (
        <>
          <ShapeSource id="target-tile" shape={targetShape.tiles}>
            <FillLayer id="target-tile-fill" style={{ fillColor: mapPalette.newTile, fillOpacity: 0.55, fillOutlineColor: mapPalette.markOutline }} />
          </ShapeSource>
          <ShapeSource id="target-icon" shape={targetShape.icons}>
            <SymbolLayer
              id="target-icon-symbol"
              style={{
                iconImage: 'new-tile-star',
                iconSize: ['interpolate', ['linear'], ['zoom'], 12, 0.25, 18, 0.5],
                iconAllowOverlap: true,
              }}
            />
          </ShapeSource>
        </>
      )}

      {visitShapes && (
        <>
          <ShapeSource id="visit-tiles" shape={visitShapes.tiles}>
            <FillLayer
              id="visit-tiles-fill"
              style={{
                fillColor: [
                  'match',
                  ['get', 'kind'],
                  'mark',
                  mapPalette.markPassed,
                  'new',
                  mapPalette.newTile,
                  mapPalette.mark,
                ],
                fillOpacity: 0.5,
                fillOutlineColor: mapPalette.markOutline,
              }}
            />
          </ShapeSource>
          <ShapeSource id="visit-icons" shape={visitShapes.icons}>
            <SymbolLayer
              id="visit-icons-symbol"
              style={{
                iconImage: ['match', ['get', 'kind'], 'new', 'new-tile-star', 'mark-passed'],
                iconSize: ['interpolate', ['linear'], ['zoom'], 13, 0.12, 18, 0.32],
                iconAllowOverlap: true,
              }}
            />
          </ShapeSource>
        </>
      )}

      {routeShape && (
        <ShapeSource id="route" shape={routeShape}>
          <LineLayer
            id="route-casing"
            style={{
              lineColor: mapPalette.routeCasing,
              lineWidth: 8,
              lineCap: 'round',
              lineJoin: 'round',
              lineOpacity: ['case', ['get', 'tooFast'], 0, 1],
            }}
          />
          <LineLayer
            id="route-line"
            aboveLayerID="route-casing"
            style={{
              lineColor: ['case', ['get', 'tooFast'], mapPalette.routeTooFast, mapPalette.route],
              lineWidth: 5,
              lineCap: 'round',
              lineJoin: 'round',
              lineDasharray: ['case', ['get', 'tooFast'], ['literal', [1, 2]], ['literal', [1, 0]]],
            }}
          />
        </ShapeSource>
      )}

      {showsUser && <LocationPuck puckBearingEnabled={false} pulsing={{ isEnabled: true }} />}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
