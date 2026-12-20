import React, { useState } from 'react';
import { Alert, Linking, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { useOnboarding } from '../../hooks/useOnboarding';
import { startWalk, type StartWalkResult } from '../../lib/walk/tracker';
import { useTheme } from '../../lib/theme';
import type { AppStackParamList, WalkStackParamList } from '../../navigation/types';

const PROBLEMS: Record<Exclude<StartWalkResult, { ok: true }>['reason'], string> = {
  'location-off': 'Location is turned off on this phone. Turn it on in Settings to track walks.',
  'location-denied': 'Territory needs your location to track walks. You can allow it in Settings.',
  'background-denied':
    'To track the walk with your phone in your pocket, set Location to "Always" for Territory in Settings.',
};

export function WalkStartScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<WalkStackParamList, 'WalkStart'>;
}) {
  const { colors, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const { justOnboarded, acknowledgeFirstWalkNudge } = useOnboarding();
  const rootNavigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function handleStart() {
    setStarting(true);
    setProblem(null);
    try {
      const result = await startWalk();
      if (!result.ok) {
        setProblem(PROBLEMS[result.reason]);
        return;
      }
      if (justOnboarded) acknowledgeFirstWalkNudge();
      navigation.replace('WalkActive');
      if (result.buzzOff) {
        // Not a reason to block the walk: it still counts, it just can't buzz.
        Alert.alert(
          'Buzzes are off',
          `Your walk is being tracked. To feel a buzz when ${dog.name} passes a mark with your phone in your pocket, allow notifications for Territory in Settings.`,
          [
            { text: 'OK', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ],
        );
      }
    } catch (err) {
      console.warn('[walk] could not start:', err);
      setProblem('Something went wrong starting the walk. Please try again.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <ScreenContainer style={{ alignItems: 'center', justifyContent: 'center', gap: 20 }}>
      <Text style={{ fontSize: 64 }}>🐾</Text>
      <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold, textAlign: 'center' }}>
        Ready, {dog.name}?
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm, textAlign: 'center' }}>
        Press start, put your phone in your pocket, and press End when you get home. Your phone
        buzzes when {dog.name} passes a mark. No need to look.
      </Text>
      {problem && (
        <>
          <Text style={{ color: colors.danger, fontSize: fontSizes.sm, textAlign: 'center' }}>{problem}</Text>
          <Button label="Open Settings" variant="secondary" onPress={() => Linking.openSettings()} />
        </>
      )}
      <Button label="Start walk" size="lg" loading={starting} disabled={starting} onPress={handleStart} />
      <Button label="Not now" variant="ghost" disabled={starting} onPress={() => rootNavigation.goBack()} />
    </ScreenContainer>
  );
}
