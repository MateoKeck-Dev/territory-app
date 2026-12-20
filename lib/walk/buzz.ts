/**
 * The buzz when the dog passes a mark, so nobody needs to look at the
 * phone. With the app open we use haptics. With the screen off or the app
 * in the background, iOS ignores haptics, so we post a local notification
 * instead: it vibrates (and on iOS plays the default sound, since iOS only
 * vibrates for notifications that make a sound). Each new buzz replaces
 * the last one, so they never pile up on the lock screen.
 */
import { AppState, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';

import { MIN_BUZZ_INTERVAL_MS } from '../game/config';
import type { TileVisitKind } from '../game/marks';

const CHANNEL_ID = 'walk-buzz';
const NOTIFICATION_ID = 'walk-buzz';
/** A quiet channel for notices (no buzz), so they aren't mistaken for a mark. */
const NOTICE_CHANNEL_ID = 'walk-notices';

let lastBuzzAt = 0;

/**
 * Call once before a walk starts (asks for notification permission).
 * Returns false if buzzes can't reach a locked phone because
 * notifications are off. The walk still counts either way.
 */
export async function prepareBuzz(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Walk buzzes',
      description: 'A short buzz when your dog passes a mark during a walk',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: null,
      enableVibrate: true,
      vibrationPattern: [0, 200, 120, 200],
    });
    await Notifications.setNotificationChannelAsync(NOTICE_CHANNEL_ID, {
      name: 'Walk notices',
      description: 'Quiet notes about your walks, such as a forgotten walk being saved',
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return asked.granted;
}

/** What a batch of tile visits can buzz for: a tile kind, or a friend's mark. */
export type BuzzKind = TileVisitKind | 'sniff';

const MESSAGES: Record<Exclude<BuzzKind, 'plain'>, { title: string; body: string }> = {
  mark: { title: 'Back on your trail', body: 'Passed one of your marks' },
  sniff: { title: 'Sniff sniff', body: "Passed a friend's mark" },
  new: { title: 'New ground!', body: 'Explored a new tile' },
};

/**
 * Buzzes for the best thing that happened in a batch of tile visits.
 * Throttled so a street full of marks doesn't buzz nonstop.
 */
export async function buzzFor(kinds: BuzzKind[], now = Date.now()): Promise<void> {
  const kind = kinds.includes('new')
    ? 'new'
    : kinds.includes('sniff')
      ? 'sniff'
      : kinds.includes('mark')
        ? 'mark'
        : null;
  if (!kind) return;
  if (now - lastBuzzAt < MIN_BUZZ_INTERVAL_MS) return;
  lastBuzzAt = now;

  try {
    if (AppState.currentState === 'active') {
      if (kind === 'new') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (kind === 'sniff') {
        // Three quick taps, like the pocket pattern, so it feels different from your own mark.
        for (let i = 0; i < 3; i++) {
          if (i > 0) await new Promise((resolve) => setTimeout(resolve, 110));
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } else {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      }
      return;
    }
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        ...MESSAGES[kind],
        sound: Platform.OS === 'ios' ? 'default' : false,
        vibrate: kind === 'new' ? [0, 200, 120, 200] : kind === 'sniff' ? [0, 120, 80, 120, 80, 120] : [0, 250],
        interruptionLevel: 'active',
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    });
  } catch (err) {
    console.warn('[walk] buzz failed:', err);
  }
}

/** Clears the last buzz notification (when the walk ends). */
export async function clearBuzz(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
  } catch {
    // nothing to clear
  }
}

/** Tells the owner a forgotten walk was ended for them (no shaming, just a heads-up). */
export async function notifyWalkAutoEnded(): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Walk saved',
        body: "Looks like you got home, so we ended the walk for you. Open Territory to see what you earned.",
        sound: false,
      },
      trigger: Platform.OS === 'android' ? { channelId: NOTICE_CHANNEL_ID } : null,
    });
  } catch (err) {
    console.warn('[walk] could not post auto-end notice:', err);
  }
}
