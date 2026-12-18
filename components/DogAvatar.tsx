import React from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

import { outfitImages } from '../lib/art/images';
import type { OutfitSlot } from '../lib/den/catalogue';
import type { DogMarkings } from '../mocks/dog';

const OUTLINE = '#3b2a1a';

/** Bottom to top, so a scarf sits over a coat and a hat over glasses. */
const SLOT_ORDER: OutfitSlot[] = ['body', 'neck', 'face', 'head'];

export type WornOutfits = Partial<Record<OutfitSlot, string>>;

/**
 * The dog, standing and facing you, drawn from the colours and styles
 * picked when it was created. It uses the same 256-unit frame as the
 * outfit art in assets/outfits/ (see scripts/art/outfits.mjs): head circle
 * at (128, 92) r 61, body box x 69..187 y 133..243. Each worn outfit is
 * its own image laid over the whole frame, so new outfit art needs no
 * code change.
 */
export function DogAvatar({
  markings,
  size = 96,
  outfits,
}: {
  markings: DogMarkings;
  size?: number;
  outfits?: WornOutfits;
}) {
  const k = size / 256;
  const line = Math.max(1.5, 5 * k);
  const box = (x: number, y: number, w: number, h: number, extra: ViewStyle = {}): ViewStyle => ({
    position: 'absolute',
    left: x * k,
    top: y * k,
    width: w * k,
    height: h * k,
    ...extra,
  });
  const part = (fill: string, radius: number): ViewStyle => ({
    backgroundColor: fill,
    borderColor: OUTLINE,
    borderWidth: line,
    borderRadius: radius * k,
  });
  const base = markings.baseColor;

  const ears = (() => {
    switch (markings.earStyle) {
      case 'perked':
        return [
          box(66, 22, 48, 48, { ...part(base, 8), transform: [{ rotate: '45deg' }] }),
          box(142, 22, 48, 48, { ...part(base, 8), transform: [{ rotate: '45deg' }] }),
        ];
      case 'cropped':
        return [box(60, 26, 40, 40, part(base, 20)), box(156, 26, 40, 40, part(base, 20))];
      default:
        return [
          box(52, 50, 40, 84, { ...part(base, 20), transform: [{ rotate: '18deg' }] }),
          box(164, 50, 40, 84, { ...part(base, 20), transform: [{ rotate: '-18deg' }] }),
        ];
    }
  })();

  const tail = (() => {
    switch (markings.tailStyle) {
      case 'straight':
        return box(172, 150, 64, 18, { ...part(base, 9), transform: [{ rotate: '-35deg' }] });
      case 'fluffy':
        return box(170, 138, 60, 44, part(base, 22));
      default:
        return box(176, 146, 40, 40, part(base, 20));
    }
  })();

  // Floppy ears hang beside the head; the others stand behind it.
  const earsInFront = markings.earStyle === 'floppy';

  return (
    <View style={{ width: size, height: size }} accessibilityRole="image">
      <View style={tail} />
      {!earsInFront && ears.map((s, i) => <View key={`ear${i}`} style={s} />)}

      {/* Body and front feet */}
      <View style={box(69, 133, 118, 110, part(base, 40))} />
      {markings.pattern === 'spots' && (
        <>
          <View style={box(92, 170, 26, 26, { backgroundColor: markings.markingColor, borderRadius: 13 * k })} />
          <View style={box(140, 196, 20, 20, { backgroundColor: markings.markingColor, borderRadius: 10 * k })} />
        </>
      )}
      <View style={box(86, 226, 38, 22, part(base, 11))} />
      <View style={box(132, 226, 38, 22, part(base, 11))} />

      {/* Head */}
      <View style={box(67, 31, 122, 122, { ...part(base, 61), overflow: 'hidden' })}>
        {markings.pattern === 'patch' && (
          <View
            style={box(14, 30, 58, 50, { backgroundColor: markings.markingColor, borderRadius: 26 * k })}
          />
        )}
        {markings.pattern === 'spots' && (
          <View style={box(78, 14, 22, 22, { backgroundColor: markings.markingColor, borderRadius: 11 * k })} />
        )}
      </View>
      {earsInFront && ears.map((s, i) => <View key={`ear${i}`} style={s} />)}

      {/* Face */}
      <View style={box(98, 80, 14, 14, { backgroundColor: OUTLINE, borderRadius: 7 * k })} />
      <View style={box(144, 80, 14, 14, { backgroundColor: OUTLINE, borderRadius: 7 * k })} />
      <View style={box(116, 104, 24, 16, { backgroundColor: OUTLINE, borderRadius: 8 * k })} />
      <View style={box(114, 124, 28, 10, { borderBottomWidth: line, borderColor: OUTLINE, borderRadius: 10 * k })} />

      {SLOT_ORDER.map((slot) => {
        const id = outfits?.[slot];
        const source = id ? outfitImages[id] : undefined;
        return source ? (
          <Image key={slot} source={source} style={[StyleSheet.absoluteFill, { width: size, height: size }]} />
        ) : null;
      })}
    </View>
  );
}
