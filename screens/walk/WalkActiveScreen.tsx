import React, { useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { useActiveWalk, useTicker } from '../../hooks/useSaveData';
import * as Location from 'expo-location';
import { endWalk, ensureTracking, simulateWalking } from '../../lib/walk/tracker';
import { formatDistance, formatDuration } from '../../lib/format';
import { useTheme } from '../../lib/theme';
import type { WalkStackParamList } from '../../navigation/types';

/**
 * Deliberately minimal: this screen is meant to be glanced at, not
 * watched. The walk is tracked in the background with the screen off.
 */
export function WalkActiveScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<WalkStackParamList, 'WalkActive'>;
}) {
  const { colors, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const walk = useActiveWalk();
  const [ending, setEnding] = useState(false);
  const [trackingLost, setTrackingLost] = useState(false);
  const [trackingConfirmed, setTrackingConfirmed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  useTicker(1000);

  // If the app was closed mid-walk, make sure the OS is still sending
  // locations. If that fails, say so rather than tell the walker to pocket
  // a phone that isn't tracking.
  async function resumeTracking() {
    try {
      await ensureTracking();
      setTrackingLost(false);
      setTrackingConfirmed(true);
    } catch (err) {
      console.warn('[walk] could not resume tracking:', err);
      setTrackingLost(true);
    }
  }

  useEffect(() => {
    if (walk) resumeTracking();
  }, [walk?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function retryTracking() {
    setRetrying(true);
    await resumeTracking();
    setRetrying(false);
  }

  async function finish() {
    setEnding(true);
    try {
      const walkId = await endWalk();
      if (walkId) navigation.replace('WalkRecap', { walkId });
      else navigation.getParent()?.goBack();
    } catch (err) {
      console.warn('[walk] could not end:', err);
      setEnding(false);
      // endWalk restarts tracking when saving fails; check it actually did.
      await resumeTracking();
      Alert.alert('Could not end the walk', 'Your walk is still going. Please try again.');
    }
  }

  function confirmEnd() {
    Alert.alert('End walk?', `Home already? We'll add up what ${dog.name} earned.`, [
      { text: 'Keep walking', style: 'cancel' },
      { text: 'End walk', onPress: finish },
    ]);
  }

  if (!walk) {
    return (
      <ScreenContainer style={{ alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>No walk in progress.</Text>
        <Button label="Close" variant="secondary" onPress={() => navigation.getParent()?.goBack()} />
      </ScreenContainer>
    );
  }

  const { progress } = walk;
  const marks = progress.visits.filter((v) => v.kind === 'mark').length;
  const newTiles = progress.visits.filter((v) => v.kind === 'new').length;
  const elapsed = Date.now() - walk.startedAt;
  const movingFast =
    progress.lastStretchTooFast && !!progress.last && Date.now() - progress.last.t < 60 * 1000;

  return (
    <ScreenContainer style={{ alignItems: 'center', justifyContent: 'center', gap: 28 }}>
      {trackingLost ? (
        <>
          <Text style={{ color: colors.danger, fontSize: fontSizes.sm, textAlign: 'center' }}>
            Tracking stopped, so this part of the walk isn't counting. Check that Location is set to
            "Always" for Territory, then try again.
          </Text>
          <Button label="Try again" variant="secondary" loading={retrying} disabled={retrying} onPress={retryTracking} />
          <Button label="Open Settings" variant="ghost" onPress={() => Linking.openSettings()} />
        </>
      ) : (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm, textAlign: 'center' }}>
          {trackingConfirmed
            ? `Walking with ${dog.name}. Pop your phone in your pocket.`
            : `Getting ${dog.name}'s walk going…`}
        </Text>
      )}

      <Text style={{ color: colors.text, fontSize: 56, fontWeight: fontWeights.bold }}>{formatDuration(elapsed)}</Text>

      <View style={styles.statsRow}>
        <Stat label="distance" value={formatDistance(progress.countedDistanceM)} />
        <Stat label="marks passed" value={String(marks)} />
        <Stat label="new tiles" value={String(newTiles)} />
      </View>

      {movingFast && (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm, textAlign: 'center' }}>
          Moving faster than a jog, so this stretch isn't counting.
        </Text>
      )}

      <Button label="End walk" size="lg" variant="danger" loading={ending} disabled={ending} onPress={confirmEnd} />

      {__DEV__ && <DevSimulator />}
    </ScreenContainer>
  );
}

/** Development builds only: fake some walking to test marks, buzz and the recap at a desk. */
function DevSimulator() {
  const { colors, fontSizes } = useTheme();
  const [busy, setBusy] = useState(false);
  const [legs, setLegs] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  async function simulate() {
    setBusy(true);
    setNote(null);
    try {
      const here = await Location.getLastKnownPositionAsync().catch(() => null);
      const from = here ? { lat: here.coords.latitude, lng: here.coords.longitude } : undefined;
      // Turn 90° each leg so a few taps walk a loop through new tiles.
      const ran = await simulateWalking(400, (legs % 4) * 90, from);
      if (ran) setLegs((n) => n + 1);
      else setNote('No location yet to start from. Wait for a GPS fix, then try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <Button label="Simulate 400 m (dev)" variant="ghost" loading={busy} disabled={busy} onPress={simulate} />
      <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>{note ?? 'Development builds only'}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors, fontSizes, fontWeights } = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  statsRow: { flexDirection: 'row', gap: 28 },
  stat: { alignItems: 'center' },
});
