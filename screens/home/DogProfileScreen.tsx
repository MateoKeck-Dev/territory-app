import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Card } from '../../components/Card';
import { DogAvatar } from '../../components/DogAvatar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { useRareItems, useRecentWalks, useTicker, useWardrobe } from '../../hooks/useSaveData';
import { rareItemName } from '../../lib/game/rareItems';
import { formatDistance, formatMinutes } from '../../lib/format';
import { rareItemImage } from '../../lib/itemImages';
import { useTheme } from '../../lib/theme';
import type { AppStackParamList } from '../../navigation/types';

function dayLabel(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * The dog's profile: the dog, their rare finds, and (below a clear line)
 * the owner's own walk history, which nobody else ever sees.
 */
export function DogProfileScreen() {
  const { colors, fontSizes, fontWeights } = useTheme();
  const rootNavigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  // Re-render each minute so "Today" and "Yesterday" stay right past midnight.
  useTicker(60 * 1000);
  const { dog } = useDog();
  const rareItems = useRareItems();
  const { equipped } = useWardrobe();
  const walks = useRecentWalks();

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <DogAvatar markings={dog.markings} size={96} outfits={equipped} />
        <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold }}>{dog.name}</Text>
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>{dog.breed}</Text>
      </View>

      <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>Rare finds</Text>
      {rareItems.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
          Explore tiles you haven't visited this month to find rare items.
        </Text>
      ) : (
        <View style={styles.rareGrid}>
          {rareItems.map((item) => {
            const image = rareItemImage(item.itemId);
            return (
              <View key={item.id} style={styles.rareItem}>
                {image && <Image source={image} style={styles.rareImage} />}
                <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, textAlign: 'center' }}>
                  {rareItemName(item.itemId)}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold, marginTop: 8 }}>
        Your walks
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>Only you can see this.</Text>
      {walks.length === 0 && (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>Your walks will show up here.</Text>
      )}
      {walks.map((walk) =>
        walk.summary ? (
          <Pressable
            key={walk.id}
            accessibilityRole="button"
            accessibilityHint="Opens this walk's recap"
            onPress={() => rootNavigation.navigate('WalkFlow', { screen: 'WalkRecap', params: { walkId: walk.id } })}
          >
            <Card style={styles.walkRow}>
              <Text style={{ color: colors.text, fontWeight: fontWeights.bold }}>{dayLabel(walk.startedAt)}</Text>
              <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
                {formatMinutes(walk.summary.durationMs)} · {formatDistance(walk.summary.countedDistanceM)} ·{' '}
                {walk.summary.rewards.bones} bones
                {walk.rareItemIds.length > 0 ? ` · ${walk.rareItemIds.length} rare` : ''}
              </Text>
            </Card>
          </Pressable>
        ) : null,
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4 },
  rareGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  rareItem: { width: 72, alignItems: 'center', gap: 2 },
  rareImage: { width: 56, height: 56 },
  walkRow: { gap: 4 },
});
