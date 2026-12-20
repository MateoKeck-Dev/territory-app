import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { MainTabs } from './MainTabs';
import { SocialProvider } from '../lib/social/SocialProvider';
import type { AppStackParamList } from './types';
import { WalkStackNavigator } from './WalkStackNavigator';

const Stack = createNativeStackNavigator<AppStackParamList>();

/** Main app shell once onboarding is complete: the 5-tab app, with the
 * walk flow presented as a modal stack over it. SocialProvider keeps the
 * dog's card and friends in step with the server. */
export function AppNavigator() {
  return (
    <SocialProvider>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen
          name="WalkFlow"
          component={WalkStackNavigator}
          options={{ presentation: 'modal' }}
        />
      </Stack.Navigator>
    </SocialProvider>
  );
}
