import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { DogAvatar, type WornOutfits } from './DogAvatar';
import type { DogMarkings } from '../mocks/dog';
import { useTheme } from '../lib/theme';

/**
 * A dog's picture: its photo in a circle if it has one, otherwise its
 * drawn avatar in its outfit.
 */
export function DogPortrait({
  photoUri,
  markings,
  outfits,
  size = 56,
}: {
  photoUri?: string | null;
  markings: DogMarkings;
  outfits?: WornOutfits;
  size?: number;
}) {
  const { colors } = useTheme();
  // A photo that won't load (offline, or the file is gone) shows the avatar.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  useEffect(() => setFailedUri(null), [photoUri]);
  if (photoUri && failedUri !== photoUri) {
    return (
      <Image
        source={{ uri: photoUri }}
        onError={() => setFailedUri(photoUri)}
        accessibilityIgnoresInvertColors
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: colors.primary,
          backgroundColor: colors.surfaceAlt,
        }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <DogAvatar markings={markings} outfits={outfits} size={size * 0.9} />
    </View>
  );
}
