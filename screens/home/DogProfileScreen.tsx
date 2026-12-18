import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { DogPortrait } from '../../components/DogPortrait';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useDog } from '../../hooks/useDog';
import { useRareItems, useRecentWalks, useTicker, useWardrobe } from '../../hooks/useSaveData';
import { rareItemName } from '../../lib/game/rareItems';
import { formatDistance, formatMinutes } from '../../lib/format';
import { rareItemImage } from '../../lib/itemImages';
import { canPickDogPhoto, pickDogPhoto } from '../../lib/social/dogPhoto';
import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { sanitizeName } from '../../lib/social/friendCards';
import { useTheme } from '../../lib/theme';
import type { AppStackParamList, HomeStackParamList } from '../../navigation/types';

function dayLabel(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * The dog's profile: the dog's photo and name (there is no owner name
 * anywhere in Territory), their rare finds, and (below a clear line) the
 * owner's own walk history, which nobody else ever sees.
 */
export function DogProfileScreen() {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const { dog, updateDog } = useDog();
  const rootNavigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const homeNavigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { session } = useAuth();
  // A guest (or no account yet) can add an email any time, so the dog and
  // its friends aren't lost with the phone.
  const canSaveAccount = !!supabase && (!session || !!session.user.is_anonymous);
  // Re-render each minute so "Today" and "Yesterday" stay right past midnight.
  useTicker(60 * 1000);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  async function choosePhoto() {
    setPhotoError(null);
    try {
      const uri = await pickDogPhoto();
      if (!uri) return;
      // The old photo file is tidied away at the next start-up, once the
      // profile pointing at the new one has surely been saved.
      updateDog({ photoUri: uri });
    } catch (err) {
      console.warn('[profile] photo failed:', err);
      setPhotoError("Couldn't use that photo. Try another one.");
    }
  }

  function removePhoto() {
    updateDog({ photoUri: undefined }); // the file goes at the next start-up
  }

  function saveName() {
    if (renaming !== null && renaming.trim()) updateDog({ name: sanitizeName(renaming) });
    setRenaming(null);
  }
  const rareItems = useRareItems();
  const { equipped } = useWardrobe();
  const walks = useRecentWalks();

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <DogPortrait photoUri={dog.photoUri} markings={dog.markings} outfits={equipped} size={128} />
        {canPickDogPhoto ? (
          <View style={styles.photoButtons}>
            <Button label={dog.photoUri ? 'Change photo' : 'Add a photo'} variant="secondary" onPress={choosePhoto} />
            {dog.photoUri && <Button label="Remove" variant="ghost" onPress={removePhoto} />}
          </View>
        ) : (
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>Add a photo from the app on your phone.</Text>
        )}
        {photoError && <Text style={{ color: colors.danger, fontSize: fontSizes.sm }}>{photoError}</Text>}
        {renaming === null ? (
          <Text
            accessibilityRole="button"
            accessibilityHint="Tap to change your dog's name"
            onPress={() => setRenaming(dog.name)}
            style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold }}
          >
            {dog.name} ✏️
          </Text>
        ) : (
          <View style={styles.photoButtons}>
            <TextInput
              value={renaming}
              onChangeText={setRenaming}
              onSubmitEditing={saveName}
              autoFocus
              maxLength={24}
              accessibilityLabel="Your dog's name"
              style={{
                minWidth: 160,
                backgroundColor: colors.surfaceAlt,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                color: colors.text,
                fontSize: fontSizes.md,
              }}
            />
            <Button label="Save" onPress={saveName} />
          </View>
        )}
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>{dog.breed}</Text>
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, textAlign: 'center' }}>
          Friends see {dog.name}'s photo, name, outfit and den. Never your name, and never your walks.
        </Text>
      </View>

      {canSaveAccount && (
        <Button
          label={`Keep ${dog.name} safe with an email`}
          variant="secondary"
          onPress={() => homeNavigation.navigate('SaveAccount')}
        />
      )}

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
  header: { alignItems: 'center', gap: 6 },
  photoButtons: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rareGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  rareItem: { width: 72, alignItems: 'center', gap: 2 },
  rareImage: { width: 56, height: 56 },
  walkRow: { gap: 4 },
});
