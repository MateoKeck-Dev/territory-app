import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { DropRevealSequence, type Drop } from '../../components/DropRevealSequence';
import { outfitImages } from '../../lib/art/images';
import { grantWelcomeOutfit } from '../../lib/storage/saveData';
import type { OnboardingStackParamList } from '../../navigation/types';

/** Every new dog gets this to wear from day one. */
const WELCOME_OUTFIT = 'blue-bandana';

const GIFT: Drop[] = [
  { id: WELCOME_OUTFIT, name: 'Blue Bandana', rarity: 'common', image: outfitImages[WELCOME_OUTFIT] },
];

export function WelcomeGiftScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<OnboardingStackParamList, 'WelcomeGift'>;
}) {
  function handleContinue() {
    grantWelcomeOutfit(WELCOME_OUTFIT);
    navigation.navigate('SignUp');
  }

  return <DropRevealSequence drops={GIFT} footer={<Button label="Put it on" onPress={handleContinue} />} />;
}
