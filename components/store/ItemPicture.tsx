import React from 'react';
import { Image, View } from 'react-native';

import { DogAvatar } from '../DogAvatar';
import { useDog } from '../../hooks/useDog';
import { denImages } from '../../lib/art/images';
import { catalogueItem } from '../../lib/den/catalogue';

/**
 * How an item looks in the store: a den item's own picture, or the
 * player's own dog trying the outfit on.
 */
export function ItemPicture({ itemId, size }: { itemId: string; size: number }) {
  const { dog } = useDog();
  const item = catalogueItem(itemId);
  if (!item) return <View style={{ width: size, height: size }} />;
  if (item.kind === 'outfit') {
    return <DogAvatar markings={dog.markings} size={size} outfits={{ [item.slot]: item.id }} />;
  }
  return <Image source={denImages[item.id]} style={{ width: size, height: size }} resizeMode="contain" />;
}
