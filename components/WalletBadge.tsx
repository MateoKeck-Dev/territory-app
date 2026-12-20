import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useWallet } from '../hooks/useSaveData';
import { useTheme } from '../lib/theme';

const BONE = require('../assets/map/bone-icon.png');
const RARE = require('../assets/items/golden-bone.png');

/** Real bones and rare items earned on walks (save data on the phone). */
export function WalletBadge() {
  const { colors, radii, spacing, fontSizes, fontWeights } = useTheme();
  const { bones, rareItemCount } = useWallet();
  const pill = {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  };
  const label = { color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold };
  return (
    <View style={styles.row}>
      <View style={[styles.pill, pill]} accessibilityLabel={`${bones} bones`}>
        <Image source={BONE} style={styles.icon} />
        <Text style={label}>{bones}</Text>
      </View>
      <View style={[styles.pill, pill]} accessibilityLabel={`${rareItemCount} rare items`}>
        <Image source={RARE} style={styles.icon} />
        <Text style={label}>{rareItemCount}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  icon: { width: 18, height: 18 },
});
