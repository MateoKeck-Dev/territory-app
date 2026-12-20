import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { DogAvatar } from '../../components/DogAvatar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { useWardrobe } from '../../hooks/useSaveData';
import { outfitItem, type OutfitSlot } from '../../lib/den/catalogue';
import { takeOffOutfit, wearOutfit } from '../../lib/storage/saveData';
import { useTheme } from '../../lib/theme';
import type { HomeStackParamList } from '../../navigation/types';

const SLOTS: { slot: OutfitSlot; title: string }[] = [
  { slot: 'head', title: 'Head' },
  { slot: 'face', title: 'Face' },
  { slot: 'neck', title: 'Neck' },
  { slot: 'body', title: 'Body' },
];

/** Dress the dog: one outfit per slot, from the ones it owns. */
export function WardrobeScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<HomeStackParamList, 'Wardrobe'>;
}) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const { owned, equipped } = useWardrobe();

  return (
    <ScreenContainer>
      <View style={{ alignItems: 'center' }}>
        <DogAvatar markings={dog.markings} size={180} outfits={equipped} />
      </View>

      {SLOTS.map(({ slot, title }) => {
        const options = owned.filter((id) => outfitItem(id)?.slot === slot);
        const chip = (active: boolean) => [
          styles.chip,
          {
            borderRadius: radii.lg,
            backgroundColor: active ? colors.primary : colors.surface,
            borderColor: active ? colors.primary : colors.border,
          },
        ];
        const chipText = (active: boolean) => ({
          color: active ? colors.textOnPrimary : colors.text,
          fontSize: fontSizes.xs,
          fontWeight: fontWeights.bold,
        });
        return (
          <View key={slot} style={{ gap: spacing.sm }}>
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>
              {title.toUpperCase()}
            </Text>
            {options.length === 0 ? (
              <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>Nothing yet. The store has some.</Text>
            ) : (
              <View style={styles.row}>
                <Pressable
                  onPress={() => takeOffOutfit(slot)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: !equipped[slot] }}
                  style={chip(!equipped[slot])}
                >
                  <Text style={chipText(!equipped[slot])}>None</Text>
                </Pressable>
                {options.map((id) => {
                  const active = equipped[slot] === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => wearOutfit(id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={chip(active)}
                    >
                      <DogAvatar markings={dog.markings} size={44} outfits={{ [slot]: id }} />
                      <Text style={chipText(active)}>{outfitItem(id)?.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}

      <Button label="Outfit shop" variant="secondary" onPress={() => navigation.navigate('Store', { tab: 'outfits' })} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 2, minHeight: 44 },
});
