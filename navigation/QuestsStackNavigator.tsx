import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { QuestsScreen } from '../screens/quests/QuestsScreen';
import type { QuestsStackParamList } from './types';

const Stack = createNativeStackNavigator<QuestsStackParamList>();

export function QuestsStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="QuestsMain" component={QuestsScreen} />
    </Stack.Navigator>
  );
}
