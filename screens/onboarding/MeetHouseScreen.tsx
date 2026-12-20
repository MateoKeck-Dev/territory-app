import React from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { ScreenContainer } from '../../components/ScreenContainer';
import { DenScene } from '../../components/den/DenScene';
import { useDog } from '../../hooks/useDog';
import { useDen, useWardrobe } from '../../hooks/useSaveData';
import { useTheme } from '../../lib/theme';
import type { OnboardingStackParamList } from '../../navigation/types';

/** Shows the new dog its den: a bed, a bowl and a window to start with. */
export function MeetHouseScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<OnboardingStackParamList, 'MeetHouse'>;
}) {
  const { colors, spacing, fontSizes, fontWeights } = useTheme();
  const { width } = useWindowDimensions();
  const { dog } = useDog();
  const den = useDen();
  const { equipped } = useWardrobe();

  return (
    <ScreenContainer style={{ alignItems: 'center', justifyContent: 'center', gap: 20 }}>
      <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold, textAlign: 'center' }}>
        Welcome home, {dog.name}!
      </Text>

      <View pointerEvents="none">
        <DenScene
          width={Math.min(width - spacing.lg * 2, 520)}
          placements={den.placements}
          markings={dog.markings}
          outfits={equipped}
        />
      </View>

      <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm, textAlign: 'center' }}>
        This is {dog.name}'s den. Walks earn bones, and bones buy things to make it yours.
      </Text>

      <Button label="Continue" size="lg" onPress={() => navigation.navigate('WelcomeGift')} />
    </ScreenContainer>
  );
}
