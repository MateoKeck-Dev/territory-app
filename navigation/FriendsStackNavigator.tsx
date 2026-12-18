import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AddFriendScreen } from '../screens/friends/AddFriendScreen';
import { FriendDenScreen } from '../screens/friends/FriendDenScreen';
import { FriendsScreen } from '../screens/friends/FriendsScreen';
import type { FriendsStackParamList } from './types';

const Stack = createNativeStackNavigator<FriendsStackParamList>();

export function FriendsStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="FriendsMain" component={FriendsScreen} />
      <Stack.Screen name="FriendDen" component={FriendDenScreen} />
      <Stack.Screen name="AddFriend" component={AddFriendScreen} />
    </Stack.Navigator>
  );
}
