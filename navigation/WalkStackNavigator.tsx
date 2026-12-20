import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { WalkActiveScreen } from '../screens/walk/WalkActiveScreen';
import { WalkRecapScreen } from '../screens/walk/WalkRecapScreen';
import { WalkStartScreen } from '../screens/walk/WalkStartScreen';
import { hasActiveWalk } from '../lib/walk/tracker';
import type { WalkStackParamList } from './types';

const Stack = createNativeStackNavigator<WalkStackParamList>();

/** Presented over the tabs when the center Walk button is pressed — see
 * MainTabs' tabPress listener, which intercepts the press rather than
 * switching to a "Walk" tab. Start -> Active -> Recap, then Recap's Done
 * closes the flow. Opens straight on Active if a walk is in progress
 * (e.g. the app was closed mid-walk). */
export function WalkStackNavigator() {
  return (
    <Stack.Navigator
      initialRouteName={hasActiveWalk() ? 'WalkActive' : 'WalkStart'}
      screenOptions={{ headerShown: false, gestureEnabled: false }}
    >
      <Stack.Screen name="WalkStart" component={WalkStartScreen} />
      <Stack.Screen name="WalkActive" component={WalkActiveScreen} />
      <Stack.Screen name="WalkRecap" component={WalkRecapScreen} />
    </Stack.Navigator>
  );
}
