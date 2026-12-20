import type { ImageSourcePropType } from 'react-native';

import type { RareItemId } from './game/rareItems';

/**
 * Art for each rare item: one PNG per item, named after its id. Replacing
 * a file in assets/items/ with real art (same name) is all it takes to
 * update it. React Native needs static requires, hence the explicit list.
 */
export const rareItemImages: Record<RareItemId, ImageSourcePropType> = {
  'golden-bone': require('../assets/items/golden-bone.png'),
  'crystal-collar': require('../assets/items/crystal-collar.png'),
  'star-bandana': require('../assets/items/star-bandana.png'),
  'moon-frisbee': require('../assets/items/moon-frisbee.png'),
  'royal-cushion': require('../assets/items/royal-cushion.png'),
  'rainbow-ball': require('../assets/items/rainbow-ball.png'),
};

export function rareItemImage(id: string): ImageSourcePropType | undefined {
  return (rareItemImages as Record<string, ImageSourcePropType>)[id];
}
