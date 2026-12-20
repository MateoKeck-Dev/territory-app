import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../../components/Button';
import { TerritoryMap } from '../../components/map/TerritoryMap';
import { WalletBadge } from '../../components/WalletBadge';
import { useActiveMarks, useActiveWalk, useFriendMarks, useQuestBoard } from '../../hooks/useSaveData';
import { mapPalette } from '../../lib/map/palette';
import { useTheme } from '../../lib/theme';
import type { AppStackParamList } from '../../navigation/types';

/** Full-screen map of this dog's marks and its friends' marks, which fade over about a week. */
export function TerritoryMapScreen() {
  const { colors, radii, spacing, fontSizes, fontWeights } = useTheme();
  const insets = useSafeAreaInsets();
  const marks = useActiveMarks();
  const friendMarks = useFriendMarks();
  const activeWalk = useActiveWalk();
  const { targetTile, quests } = useQuestBoard();
  const starOpen = !!targetTile && quests.some((q) => q.quest.id === 'star-tile' && !q.done);
  const rootNavigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();

  const panel = {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderColor: colors.border,
  };

  return (
    <View style={styles.fill}>
      <TerritoryMap marks={marks} friendMarks={friendMarks} followUser targetTile={starOpen ? targetTile : null} />

      <View style={[styles.topBar, { top: spacing.md }]} pointerEvents="box-none">
        <View style={[styles.panel, panel]}>
          <Text style={{ color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold }}>
            {marks.length === 0 ? 'No marks yet' : `${marks.length} scent mark${marks.length === 1 ? '' : 's'}`}
          </Text>
          <View style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: mapPalette.mark }]} />
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>Your marks fade over a week</Text>
          </View>
          {friendMarks.length > 0 && (
            <View style={styles.legendRow}>
              <View style={[styles.swatch, { backgroundColor: mapPalette.friendMark }]} />
              <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>Friends' marks: pass one for a sniff</Text>
            </View>
          )}
          {starOpen && (
            <View style={styles.legendRow}>
              <View style={[styles.swatch, { backgroundColor: mapPalette.newTile }]} />
              <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>This week's star tile: find it for a rare find</Text>
            </View>
          )}
        </View>
        <WalletBadge />
      </View>

      <View style={[styles.bottom, { bottom: insets.bottom + spacing.lg }]}>
        <Button
          label={activeWalk ? 'Back to your walk' : 'Start a walk'}
          size="lg"
          onPress={() => rootNavigation.navigate('WalkFlow')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  panel: { borderWidth: 1, gap: 4 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  bottom: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
