import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DogPortrait } from '../../components/DogPortrait';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { formatFriendCode, normalizeFriendCode, type FriendCard } from '../../lib/social/friendCards';
import { problemText, useSocial } from '../../lib/social/SocialProvider';
import { useTheme } from '../../lib/theme';
import type { FriendsStackParamList } from '../../navigation/types';

/**
 * Opened from a friend link. Asks first: a link alone never makes friends.
 */
export function AddFriendScreen({ navigation, route }: NativeStackScreenProps<FriendsStackParamList, 'AddFriend'>) {
  const { colors, spacing, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const social = useSocial();
  const code = normalizeFriendCode(route.params?.code ?? '');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [friend, setFriend] = useState<FriendCard | null>(null);
  // A new link can open while this screen is up: start over for its code,
  // and ignore an answer that comes back for the old one.
  const generation = useRef(0);
  useEffect(() => {
    generation.current += 1; // every change, even back to an earlier code
    setFriend(null);
    setError(null);
    setBusy(false);
  }, [code]);

  async function accept() {
    if (!code) return;
    const mine = generation.current;
    setBusy(true);
    setError(null);
    try {
      const added = await social.addFriend(code);
      if (generation.current === mine) setFriend(added);
    } catch (err) {
      if (generation.current === mine) setError(problemText(err));
    } finally {
      if (generation.current === mine) setBusy(false);
    }
  }

  // Back to the list already underneath (or a fresh one, after a cold link).
  const done = () => navigation.popTo('FriendsMain');

  if (friend) {
    return (
      <ScreenContainer style={{ gap: spacing.lg, alignItems: 'center' }}>
        <DogPortrait
          photoUri={friend.photoPath ? social.photos[friend.photoPath] : null}
          markings={friend.look.markings}
          outfits={friend.look.outfits}
          size={120}
        />
        <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold, textAlign: 'center' }}>
          {dog.name} and {friend.dogName} are friends!
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm, textAlign: 'center' }}>
          You'll see {friend.dogName}'s marks on the map. Walk past one for a sniff: you both get bones.
        </Text>
        <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
          <Button
            label={`Visit ${friend.dogName}'s den`}
            onPress={() => navigation.replace('FriendDen', { dogId: friend.dogId, dogName: friend.dogName })}
          />
          <Button label="Done" variant="secondary" onPress={done} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer style={{ gap: spacing.lg }}>
      <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold }}>Add a friend?</Text>
      {code ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={{ color: colors.text, fontSize: fontSizes.md }}>
            Someone shared their dog's friend code with you:
          </Text>
          <Text style={{ color: colors.primaryDark, fontSize: fontSizes.xl, fontWeight: '800', letterSpacing: 4, textAlign: 'center' }}>
            {formatFriendCode(code)}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            If you become friends, you'll both see each other's marks and dens. Only add people you know.
          </Text>
        </Card>
      ) : (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
          This link doesn't have a working friend code in it. Ask your friend to share it again.
        </Text>
      )}
      {error && <Text style={{ color: colors.danger, fontSize: fontSizes.sm }}>{error}</Text>}
      {code && social.status !== 'not-configured' && (
        <Button label={busy ? 'Adding…' : 'Become friends'} onPress={accept} disabled={busy} />
      )}
      {social.status === 'not-configured' && (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
          Friends aren't set up in this build of the app yet.
        </Text>
      )}
      <Button label="Not now" variant="ghost" onPress={done} />
    </ScreenContainer>
  );
}
