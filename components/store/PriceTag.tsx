import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { Price } from '../../lib/den/catalogue';
import { useTheme } from '../../lib/theme';

const BONE = require('../../assets/map/bone-icon.png');
const RARE = require('../../assets/items/golden-bone.png');

/** "🦴 60" or "✨ 2 rare finds", using the same icons as the wallet. */
export function PriceTag({ price, muted }: { price: Price; muted?: boolean }) {
  const { colors, fontSizes, fontWeights } = useTheme();
  const bones = 'bones' in price;
  const n = bones ? price.bones : price.rare;
  return (
    <View
      style={styles.row}
      // One element, so screen readers say "60 bones", not just "60".
      accessible
      accessibilityLabel={bones ? `${n} bones` : `${n} rare find${n === 1 ? '' : 's'}`}
    >
      <Image source={bones ? BONE : RARE} style={styles.icon} />
      <Text style={{ color: muted ? colors.textMuted : colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold }}>
        {n}
        {bones ? '' : ` rare`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  icon: { width: 18, height: 18 },
});
