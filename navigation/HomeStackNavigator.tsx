import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { DenScreen } from '../screens/den/DenScreen';
import { DogProfileScreen } from '../screens/home/DogProfileScreen';
import { SaveAccountScreen } from '../screens/onboarding/SignUpScreen';
import { HomeScreen } from '../screens/home/HomeScreen';
import { TerritoryMapScreen } from '../screens/map/TerritoryMapScreen';
import { StoreScreen } from '../screens/store/StoreScreen';
import { WardrobeScreen } from '../screens/store/WardrobeScreen';
import type { HomeStackParamList } from './types';

const Stack = createNativeStackNavigator<HomeStackParamList>();

export function HomeStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={HomeScreen} />
      <Stack.Screen name="Territory" component={TerritoryMapScreen} options={{ headerShown: true, title: 'Your territory' }} />
      <Stack.Screen name="Den" component={DenScreen} options={{ headerShown: true, title: 'Den' }} />
      <Stack.Screen name="DogProfile" component={DogProfileScreen} options={{ headerShown: true, title: 'Dog profile' }} />
      <Stack.Screen name="Store" component={StoreScreen} options={{ headerShown: true, title: 'Store' }} />
      <Stack.Screen name="Wardrobe" component={WardrobeScreen} options={{ headerShown: true, title: 'Wardrobe' }} />
      <Stack.Screen name="SaveAccount" component={SaveAccountScreen} options={{ headerShown: true, title: 'Save your dog' }} />
    </Stack.Navigator>
  );
}
