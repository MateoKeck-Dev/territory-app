import type { ImageSourcePropType } from 'react-native';

import { itemImages } from './art/images';

/**
 * Sticker art for a rare find (assets/items/<id>.png). Replacing the file
 * with real art of the same name is all it takes to update it.
 */
export function rareItemImage(id: string): ImageSourcePropType | undefined {
  return itemImages[id];
}
