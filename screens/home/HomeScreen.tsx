import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ProgressBar } from '../../components/ProgressBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { DenScene } from '../../components/den/DenScene';
import { TerritoryMap } from '../../components/map/TerritoryMap';
import { WalletBadge } from '../../components/WalletBadge';
import { useActiveMarks, useDen, useWardrobe } from '../../hooks/useSaveData';
import { useChallenges } from '../../hooks/useChallenges';
import { useDog } from '../../hooks/useDog';
import { useOnboarding } from '../../hooks/useOnboarding';
import { APP_NAME, useTheme } from '../../lib/theme';
import type { HomeStackParamList } from '../../navigation/types';

export function HomeScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<HomeStackParamList, 'HomeMain'>;
}) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const marks = useActiveMarks();
  const den = useDen();
  const { equipped } = useWardrobe();
  const { width } = useWindowDimensions();
  const { challenges } = useChallenges();
  const { justOnboarded } = useOnboarding();
  const todayChallenge = challenges.find((c) => c.period === 'daily') ?? challenges[0];

  return (
    <ScreenContainer>
      <View style={styles.headerRow}>
        <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: fontWeights.bold }}>
          {APP_NAME}
        </Text>
        <WalletBadge />
      </View>

      <Card style={{ backgroundColor: colors.secondary }}>
        <Text style={{ color: '#FFFFFF', fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>
          {justOnboarded
            ? `🐕 Take ${dog.name} on their first walk!`
            : `🐕 ${dog.name} is restless — time for a walk?`}
        </Text>
      </Card>

      <Pressable
        onPress={() => navigation.navigate('Territory')}
        accessibilityRole="button"
        accessibilityLabel="Open your territory map"
        style={[styles.mapCard, { borderRadius: radii.xl, borderColor: colors.border }]}
      >
        <View pointerEvents="none" style={styles.mapPreview}>
          <TerritoryMap marks={marks} />
        </View>
        <View style={[styles.mapLabel, { backgroundColor: colors.surface, borderRadius: radii.md }]}>
          <Text style={{ color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold }}>
            {marks.length === 0
              ? `${dog.name}'s territory starts on your first walk`
              : `${dog.name}'s territory · ${marks.length} mark${marks.length === 1 ? '' : 's'}`}
          </Text>
        </View>
      </Pressable>

      {todayChallenge && (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>
              TODAY'S CHALLENGE
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>{todayChallenge.reward}</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: fontSizes.sm, marginTop: 4, marginBottom: 8 }}>
            {todayChallenge.title}
          </Text>
          <ProgressBar progress={todayChallenge.progress} />
        </Card>
      )}

      <Pressable
        onPress={() => navigation.navigate('Den')}
        accessibilityRole="button"
        accessibilityLabel={`Open ${dog.name}'s den`}
        style={{ alignItems: 'center', gap: 6 }}
      >
        <View pointerEvents="none">
          <DenScene
            width={width - spacing.lg * 2}
            placements={den.placements}
            markings={dog.markings}
            outfits={equipped}
          />
        </View>
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>Tap to visit {dog.name}'s den</Text>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Store" variant="secondary" onPress={() => navigation.navigate('Store')} style={{ flex: 1 }} />
        <Button label="Wardrobe" variant="secondary" onPress={() => navigation.navigate('Wardrobe')} style={{ flex: 1 }} />
        <Button label="Profile" variant="secondary" onPress={() => navigation.navigate('DogProfile')} style={{ flex: 1 }} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  mapCard: { height: 200, overflow: 'hidden', borderWidth: 1 },
  mapPreview: { flex: 1 },
  mapLabel: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 6 },
});
