import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { DogAvatar, type WornOutfits } from '../DogAvatar';
import { denImages, sceneImages } from '../../lib/art/images';
import { denItem, type Surface } from '../../lib/den/catalogue';
import { DOGHOUSE, DOG_SPOT, GRIDS, SHELVES, footprint, freeSpots, snap, type Cell, type Placement } from '../../lib/den/grid';
import type { DogMarkings } from '../../mocks/dog';

/** The scene is 8 cells wide: 3 rows of wall above 4 rows of floor. */
export const SCENE_COLS = 8;
const WALL_ROWS = GRIDS.wall.rows;
export const SCENE_ROWS = WALL_ROWS + GRIDS.floor.rows;

/** Where a surface cell sits in the scene, in scene cells. */
function toScene(surface: Surface, x: number, y: number): Cell {
  if (surface === 'floor') return { x, y: y + WALL_ROWS };
  if (surface === 'shelf') return { x: SHELVES.wall.x + x, y: SHELVES.wall.y + y };
  return { x, y };
}

/** Draw order: wall, then shelf items, then the floor from back to front. */
function depth(p: { surface: Surface; y: number }): number {
  if (p.surface === 'wall') return 0;
  if (p.surface === 'shelf') return 1;
  return 2 + p.y;
}

const BORDER = 3;

/** An item the player is placing: picked from their things, or moved. */
export type Held = { itemId: string; instanceKey: string };

const PALETTE = {
  wall: '#F6E2C3',
  wallStripe: '#EED2A8',
  skirting: '#B9855A',
  floor: '#D9A86C',
  plank: '#C8955A',
  spot: 'rgba(76, 195, 138, 0.35)',
  spotBorder: '#2E9D6A',
  selected: '#FF8A5B',
  bad: 'rgba(232, 96, 76, 0.45)',
};

/**
 * The den, drawn flat from the front: wallpaper and shelves at the back,
 * floorboards in front, the doghouse on the left and the dog on its spot.
 * Read-only unless `editing` is set (a friend's den is always read-only).
 *
 * While editing: tap an item to select it, drag it to move it (it snaps
 * to the nearest cell where it fits), and while an item is held, every
 * cell where it fits is shown; tap one to put it there.
 */
export function DenScene({
  width,
  placements,
  markings,
  outfits,
  editing = false,
  selectedKey,
  held,
  onSelect,
  onPlace,
}: {
  width: number;
  placements: Placement[];
  markings: DogMarkings;
  outfits?: WornOutfits;
  editing?: boolean;
  selectedKey?: string | null;
  held?: Held | null;
  onSelect?: (instanceKey: string | null) => void;
  /** Put `instanceKey` with its top-left cell at (x, y) on its surface. */
  onPlace?: (instanceKey: string, x: number, y: number) => void;
}) {
  const cell = (width - BORDER * 2) / SCENE_COLS;
  const height = cell * SCENE_ROWS + BORDER * 2;
  const at = (c: Cell, w: number, h: number) => ({
    position: 'absolute' as const,
    left: c.x * cell,
    top: c.y * cell,
    width: w * cell,
    height: h * cell,
  });

  const spots = useMemo(
    () => (editing && held ? freeSpots(placements, held.itemId, held.instanceKey) : []),
    [editing, held, placements],
  );
  const heldSurface = held ? surfaceOf(held.itemId) : null;

  const sorted = useMemo(() => [...placements].sort((a, b) => depth(a) - depth(b) || a.x - b.x), [placements]);
  const dogScene = toScene('floor', DOG_SPOT.x, DOG_SPOT.y);

  return (
    <View
      style={[styles.scene, { width, height }]}
      accessibilityLabel="Your dog's den"
    >
      {/* Wallpaper and floorboards */}
      <View style={[at({ x: 0, y: 0 }, SCENE_COLS, WALL_ROWS), { backgroundColor: PALETTE.wall }]}>
        {Array.from({ length: SCENE_COLS }, (_, i) => (
          <View
            key={i}
            style={{ position: 'absolute', left: (i + 0.42) * cell, top: 0, bottom: 0, width: cell * 0.16, backgroundColor: PALETTE.wallStripe }}
          />
        ))}
      </View>
      <View style={[at({ x: 0, y: WALL_ROWS }, SCENE_COLS, GRIDS.floor.rows), { backgroundColor: PALETTE.floor }]}>
        {Array.from({ length: GRIDS.floor.rows }, (_, i) => (
          <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i + 1) * cell - 2, height: 2, backgroundColor: PALETTE.plank }} />
        ))}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: WALL_ROWS * cell - cell * 0.12, height: cell * 0.14, backgroundColor: PALETTE.skirting }} />

      {/* Shelves and doghouse are fixed. */}
      {Array.from({ length: SHELVES.wall.h }, (_, i) => (
        <Image
          key={`shelf${i}`}
          source={sceneImages.shelf}
          style={at({ x: SHELVES.wall.x, y: SHELVES.wall.y + i }, SHELVES.wall.w, 1)}
          resizeMode="stretch"
        />
      ))}
      <Image
        source={sceneImages.doghouse}
        style={at({ x: DOGHOUSE.floor.x, y: DOGHOUSE.wall.y }, DOGHOUSE.floor.w, DOGHOUSE.wall.h + DOGHOUSE.floor.h)}
        resizeMode="stretch"
      />

      {/* Items, back to front. The dog stands among the floor items. */}
      {sorted.map((p) => (
        <PlacedItem
            key={p.instanceKey}
            placement={p}
            cell={cell}
            sceneCell={toScene(p.surface, p.x, p.y)}
            editing={editing}
            selected={selectedKey === p.instanceKey}
            placements={placements}
            onSelect={onSelect}
            onPlace={onPlace}
          />
      ))}
      {/* Where the held item fits. */}
      {heldSurface &&
        spots.map((s) => {
          const c = toScene(heldSurface, s.x, s.y);
          return (
            <Pressable
              key={`${s.x},${s.y}`}
              onPress={() => held && onPlace?.(held.instanceKey, s.x, s.y)}
              accessibilityRole="button"
              accessibilityLabel={`Put it here: ${heldSurface} ${s.x + 1}, ${s.y + 1}`}
              style={[at(c, 1, 1), styles.spot]}
            />
          );
        })}
      {/* The dog's spot is in the front row, so it's drawn over everything behind it
          (and over the spot markers, letting taps through to them). */}
      <Dog cell={cell} spot={dogScene} markings={markings} outfits={outfits} idle={!editing} />

    </View>
  );
}

function surfaceOf(itemId: string): Surface | null {
  return denItem(itemId)?.surface ?? null;
}

/** One placed item. While editing it can be tapped (select) or dragged (move). */
function PlacedItem({
  placement,
  cell,
  sceneCell,
  editing,
  selected,
  placements,
  onSelect,
  onPlace,
}: {
  placement: Placement;
  cell: number;
  sceneCell: Cell;
  editing: boolean;
  selected: boolean;
  placements: Placement[];
  onSelect?: (key: string | null) => void;
  onPlace?: (key: string, x: number, y: number) => void;
}) {
  const { w, h } = footprint(placement.itemId);
  const [drag, setDrag] = useState<{ dx: number; dy: number; target: Cell | null } | null>(null);

  // Latest props for the responder, which is created once.
  const live = useRef({ placement, placements, cell, onSelect, onPlace, editing });
  live.current = { placement, placements, cell, onSelect, onPlace, editing };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => live.current.editing,
        onMoveShouldSetPanResponder: (_, g) => live.current.editing && Math.hypot(g.dx, g.dy) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          live.current.onSelect?.(live.current.placement.instanceKey);
        },
        onPanResponderMove: (_, g) => {
          const { placement: p, placements: all, cell: c } = live.current;
          const target = snap(all, p.itemId, p.x + g.dx / c, p.y + g.dy / c, p.instanceKey);
          setDrag({ dx: g.dx, dy: g.dy, target });
        },
        onPanResponderRelease: (_, g) => {
          const { placement: p, placements: all, cell: c, onPlace: place } = live.current;
          setDrag(null);
          if (Math.hypot(g.dx, g.dy) < 6) return; // a tap: it's selected, that's all
          const target = snap(all, p.itemId, p.x + g.dx / c, p.y + g.dy / c, p.instanceKey);
          if (target && (target.x !== p.x || target.y !== p.y)) place?.(p.instanceKey, target.x, target.y);
        },
        onPanResponderTerminate: () => setDrag(null),
      }),
    [],
  );

  const box: ViewStyle = {
    position: 'absolute',
    left: sceneCell.x * cell,
    top: sceneCell.y * cell,
    width: w * cell,
    height: h * cell,
  };
  const source = denImages[placement.itemId];

  return (
    <>
      {drag && (
        <View
          pointerEvents="none"
          style={[
            box,
            drag.target
              ? {
                  left: (sceneCell.x + drag.target.x - placement.x) * cell,
                  top: (sceneCell.y + drag.target.y - placement.y) * cell,
                  backgroundColor: PALETTE.spot,
                  borderColor: PALETTE.spotBorder,
                }
              : { left: box.left as number + drag.dx, top: box.top as number + drag.dy, backgroundColor: PALETTE.bad, borderColor: PALETTE.bad },
            styles.ghost,
          ]}
        />
      )}
      <View
        {...(editing ? responder.panHandlers : {})}
        accessible={editing}
        accessibilityRole={editing ? 'button' : undefined}
        accessibilityLabel={editing ? `Select ${placement.itemId.replace(/-/g, ' ')}` : undefined}
        // Screen readers activate instead of touching, which the drag responder
        // never sees. VoiceOver's double tap calls onAccessibilityTap (iOS only);
        // TalkBack's sends the 'activate' action. Selecting twice is harmless.
        onAccessibilityTap={editing ? () => onSelect?.(placement.instanceKey) : undefined}
        accessibilityActions={editing ? [{ name: 'activate' }] : undefined}
        onAccessibilityAction={
          editing
            ? (e) => {
                if (e.nativeEvent.actionName === 'activate') onSelect?.(placement.instanceKey);
              }
            : undefined
        }
        style={[
          box,
          drag && { transform: [{ translateX: drag.dx }, { translateY: drag.dy }], opacity: 0.85, zIndex: 10 },
          selected && styles.selected,
        ]}
      >
        {source && <Image source={source} style={styles.fill} resizeMode="contain" />}
      </View>
    </>
  );
}

/** The dog on its spot, bobbing gently when the den isn't being edited. */
function Dog({
  cell,
  spot,
  markings,
  outfits,
  idle,
}: {
  cell: number;
  spot: Cell;
  markings: DogMarkings;
  outfits?: WornOutfits;
  idle: boolean;
}) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!idle) {
      bob.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, idle]);

  const size = cell * 1.6;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: spot.x * cell + (cell - size) / 2,
        top: (spot.y + 1) * cell - size,
        transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -cell * 0.06] }) }],
      }}
    >
      <DogAvatar markings={markings} size={size} outfits={outfits} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { overflow: 'hidden', borderRadius: 16, borderWidth: BORDER, borderColor: '#3b2a1a' },
  fill: { width: '100%', height: '100%' },
  spot: { backgroundColor: PALETTE.spot, borderColor: PALETTE.spotBorder, borderWidth: 2, borderStyle: 'dashed', borderRadius: 6 },
  ghost: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 6 },
  selected: { borderWidth: 3, borderColor: PALETTE.selected, borderRadius: 8, borderStyle: 'dashed' },
});
