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
};

export type PlayStackParamList = {
  PlayMain: undefined;
  ComingSoon: { gameName: string; emoji: string };
};

export type ChallengesStackParamList = {
  ChallengesMain: undefined;
  Leaderboards: undefined;
};

export type SocialStackParamList = {
  SocialMain: undefined;
  FriendHouse: { friendId: string };
  AddFriends: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Play: undefined;
  Walk: undefined;
  Challenges: undefined;
  Social: undefined;
};

export type WalkStackParamList = {
  WalkStart: undefined;
  WalkActive: undefined;
  WalkRecap: { walkId: string };
};

export type AppStackParamList = {
  MainTabs: undefined;
  /** Opens on Start (or Active mid-walk); pass a screen to open a saved walk's recap. */
  WalkFlow: NavigatorScreenParams<WalkStackParamList> | undefined;
};
