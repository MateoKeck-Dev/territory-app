import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { DenScene } from '../../components/den/DenScene';
import { DogPortrait } from '../../components/DogPortrait';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useFriends } from '../../hooks/useSaveData';
import { fetchFriendDen, type FriendDen } from '../../lib/social/cloud';
import { problemText, useSocial } from '../../lib/social/SocialProvider';
import { forgetFriend } from '../../lib/storage/saveData';
import { useTheme } from '../../lib/theme';
import type { FriendsStackParamList } from '../../navigation/types';

/**
 * Visiting a friend's den: their dog in its outfit, standing in the den
 * they decorated. Look, don't touch. No walking numbers anywhere.
 */
export function FriendDenScreen({ navigation, route }: NativeStackScreenProps<FriendsStackParamList, 'FriendDen'>) {
  const { colors, spacing, fontSizes, fontWeights } = useTheme();
  const { width } = useWindowDimensions();
  const social = useSocial();
  const saved = useFriends().find((f) => f.dogId === route.params.dogId);
  const name = saved?.dogName ?? route.params.dogName ?? 'Your friend';

  const [visit, setVisit] = useState<FriendDen | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    setError(null);
    try {
      const den = await fetchFriendDen(route.params.dogId);
      if (!den) {
        // Not friends any more (they removed you): tidy the list.
        forgetFriend(route.params.dogId);
        setState('gone');
        return;
      }
      setVisit(den);
      setState('ready');
    } catch (err) {
      setError(problemText(err));
      setState('error');
    }
  }, [route.params.dogId]);

  useEffect(() => {
    load();
  }, [load]);

  function askRemove() {
    Alert.alert(`Remove ${name}?`, `You won't see each other's marks or dens any more.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          social
            .removeFriend(route.params.dogId)
            .then(() => navigation.popTo('FriendsMain'))
            .catch((err) => setError(problemText(err))),
      },
    ]);
  }

  const card = visit?.card ?? saved;
  const sceneWidth = Math.min(width - spacing.lg * 2, 520);

  return (
    <ScreenContainer style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {card && (
          <DogPortrait
            photoUri={card.photoPath ? social.photos[card.photoPath] : null}
            markings={card.look.markings}
            outfits={card.look.outfits}
          />
        )}
        <Text style={{ flex: 1, color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold }}>
          {card?.dogName ?? name}'s den
        </Text>
      </View>

      {state === 'loading' && <ActivityIndicator color={colors.primary} />}
      {state === 'ready' && visit && (
        <DenScene
          width={sceneWidth}
          placements={visit.den}
          markings={visit.card.look.markings}
          outfits={visit.card.look.outfits}
        />
      )}
      {state === 'gone' && (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
          You and {name} aren't friends any more, so this den is closed.
        </Text>
      )}
      {state === 'error' && (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>{error}</Text>
          <Button label="Try again" variant="secondary" onPress={load} />
        </View>
      )}
      {state !== 'error' && error && <Text style={{ color: colors.danger, fontSize: fontSizes.sm }}>{error}</Text>}

      <Button label="Back to friends" variant="secondary" onPress={() => navigation.popTo('FriendsMain')} />
      {state !== 'gone' && <Button label={`Remove ${name}`} variant="ghost" onPress={askRemove} />}
    </ScreenContainer>
  );
}
