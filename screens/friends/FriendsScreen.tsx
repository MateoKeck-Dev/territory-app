import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DogPortrait } from '../../components/DogPortrait';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { useFriends, useWardrobe } from '../../hooks/useSaveData';
import { codeFromText, formatFriendCode, friendLink } from '../../lib/social/friendCards';
import { problemText, useSocial } from '../../lib/social/SocialProvider';
import { useTheme } from '../../lib/theme';
import type { FriendsStackParamList } from '../../navigation/types';

/**
 * Friends: your dog's friend code to share, a box to type a friend's code,
 * and your dog's friends. Dogs only become friends by a code or a link,
 * never by passing each other. Nothing here shows how much anyone walks.
 */
export function FriendsScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<FriendsStackParamList, 'FriendsMain'>;
}) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const { equipped } = useWardrobe();
  const friends = useFriends();
  const social = useSocial();

  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);

  const code = social.card?.friendCode ?? null;

  async function shareCode() {
    if (!code) return;
    await Share.share({
      message:
        `Be friends with ${dog.name} on Territory! ` +
        `Open ${friendLink(code)} or type the code ${formatFriendCode(code)} in the Friends tab.`,
    });
  }

  function askNewCode() {
    Alert.alert(
      'Get a new code?',
      'Your old code and links stop working. Friends you have now stay friends.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'New code',
          onPress: () => social.newFriendCode().catch((err) => setMessage({ text: problemText(err), good: false })),
        },
      ],
    );
  }

  async function addTyped() {
    const found = codeFromText(typed);
    if (!found) {
      setMessage({ text: "That doesn't look like a code. It's 8 letters and numbers, like ABCD-2345.", good: false });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const friend = await social.addFriend(found);
      setTyped('');
      setMessage({ text: `${dog.name} and ${friend.dogName} are friends now!`, good: true });
    } catch (err) {
      setMessage({ text: problemText(err), good: false });
    } finally {
      setBusy(false);
    }
  }

  const inputStyle = {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: fontSizes.md,
  };

  return (
    <ScreenContainer style={{ gap: spacing.lg }}>
      <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold }}>Friends</Text>

      {social.status === 'not-configured' && (
        <Card>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            Friends aren't set up in this build of the app yet. Everything else works as usual.
          </Text>
        </Card>
      )}
      {social.status === 'offline' && (
        <Card style={{ gap: spacing.sm }}>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            Can't reach Territory right now. Your friends below are from last time.
          </Text>
          <Button label="Try again" variant="secondary" onPress={social.refresh} />
        </Card>
      )}

      {social.status !== 'not-configured' && (
        <Card style={{ gap: spacing.sm }}>
          <View style={styles.row}>
            <DogPortrait photoUri={dog.photoUri} markings={dog.markings} outfits={equipped} size={40} />
            <Text style={{ color: colors.text, fontWeight: fontWeights.bold }}>{dog.name}'s friend code</Text>
          </View>
          {code ? (
            <>
              <Text
                selectable
                accessibilityLabel={`Friend code ${code.split('').join(' ')}`}
                style={[styles.code, { color: colors.primaryDark, fontSize: fontSizes.xl }]}
              >
                {formatFriendCode(code)}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
                Share it with people you know. Anyone with it can become {dog.name}'s friend and see{' '}
                {dog.name}'s den and marks.
              </Text>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Button label="Share link" onPress={shareCode} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label="New code" variant="secondary" onPress={askNewCode} />
                </View>
              </View>
            </>
          ) : social.status === 'connecting' ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
              Your code shows up once Territory is reachable.
            </Text>
          )}
        </Card>
      )}

      {social.status !== 'not-configured' && (
        <Card style={{ gap: spacing.sm }}>
          <Text style={{ color: colors.text, fontWeight: fontWeights.bold }}>Add a friend</Text>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            Type the code a friend gave you, or paste their link.
          </Text>
          <View style={styles.row}>
            <TextInput
              value={typed}
              onChangeText={(t) => {
                setTyped(t);
                setMessage(null);
              }}
              placeholder="ABCD-2345"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              onSubmitEditing={addTyped}
              returnKeyType="done"
              accessibilityLabel="Friend's code"
              style={inputStyle}
            />
            <Button label={busy ? '…' : 'Add'} onPress={addTyped} disabled={busy || typed.trim() === ''} />
          </View>
          {message && (
            <Text style={{ color: message.good ? colors.primaryDark : colors.danger, fontSize: fontSizes.sm }}>
              {message.text}
            </Text>
          )}
        </Card>
      )}

      <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>
        {dog.name}'s friends
      </Text>
      {friends.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
          No friends yet. Share {dog.name}'s code to sniff each other's marks on walks and visit each other's dens.
        </Text>
      ) : (
        friends.map((friend) => (
          <Pressable
            key={friend.dogId}
            accessibilityRole="button"
            accessibilityLabel={`Visit ${friend.dogName}'s den`}
            onPress={() => navigation.navigate('FriendDen', { dogId: friend.dogId, dogName: friend.dogName })}
          >
            <Card style={styles.friendRow}>
              <DogPortrait
                photoUri={friend.photoPath ? social.photos[friend.photoPath] : null}
                markings={friend.look.markings}
                outfits={friend.look.outfits}
              />
              <Text style={{ flex: 1, color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>
                {friend.dogName}
              </Text>
              <Text style={{ color: colors.primaryDark, fontSize: fontSizes.sm }}>Visit den ›</Text>
            </Card>
          </Pressable>
        ))
      )}

    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  code: { fontWeight: '800', letterSpacing: 4, textAlign: 'center', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
