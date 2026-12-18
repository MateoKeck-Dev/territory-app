import type { NavigatorScreenParams } from '@react-navigation/native';

export type OnboardingStackParamList = {
  CreateDog: undefined;
  MeetHouse: undefined;
  WelcomeGift: undefined;
  SignUp: undefined;
  LocationPermission: undefined;
};

export type HomeStackParamList = {
  HomeMain: undefined;
  Territory: undefined;
  Den: { decorate?: boolean } | undefined;
  DogProfile: undefined;
  Store: { tab?: 'den' | 'outfits' } | undefined;
  Wardrobe: undefined;
  /** Adds an email to the guest account, from the dog's profile. */
  SaveAccount: undefined;
};

export type PlayStackParamList = {
  PlayMain: undefined;
  ComingSoon: { gameName: string; emoji: string };
};

export type QuestsStackParamList = {
  QuestsMain: { tab?: 'quests' | 'achievements' } | undefined;
};

export type FriendsStackParamList = {
  FriendsMain: undefined;
  /** Visiting a friend's den. The name shows while it loads. */
  FriendDen: { dogId: string; dogName?: string };
  /** Opened from a friend link: territoryapp://friend/<code>. */
  AddFriend: { code: string };
};

export type MainTabParamList = {
  Home: undefined;
  Play: undefined;
  Walk: undefined;
  Quests: undefined;
  Friends: NavigatorScreenParams<FriendsStackParamList> | undefined;
};

export type WalkStackParamList = {
  WalkStart: undefined;
  WalkActive: undefined;
  WalkRecap: { walkId: string };
};

export type AppStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  /** Opens on Start (or Active mid-walk); pass a screen to open a saved walk's recap. */
  WalkFlow: NavigatorScreenParams<WalkStackParamList> | undefined;
};
