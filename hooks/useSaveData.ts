import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { MARK_LIFETIME_MS } from '../lib/game/config';
import {
  getActiveWalk,
  getDen,
  getFriends,
  getFriendMarks,
  getUnseenWasSniffed,
  getWalkSniffs,
  getQuestBoard,
  getRewardsForWalk,
  getWardrobe,
  getMarkedTiles,
  getRareItems,
  getRecentWalks,
  getRoute,
  getWalk,
  getWallet,
  subscribeToSaveData,
  type Den,
  type FriendMark,
  type SniffReward,
  type PaidReward,
  type QuestBoard,
  type RareItemRow,
  type Wardrobe,
  type RoutePoint,
  type SavedWalk,
  type Wallet,
} from '../lib/storage/saveData';
import type { TileState } from '../lib/game/marks';
import type { FriendCard } from '../lib/social/friendCards';

/**
 * Re-reads `read` whenever save data changes, whenever the app comes
 * back to the foreground (the background walk task writes while no
 * screen is listening), and just after local midnight.
 */
function useSaveDataQuery<T>(read: () => T): T {
  const [value, setValue] = useState<T>(read);
  const refresh = useCallback(() => setValue(read()), [read]);

  useEffect(() => {
    refresh();
    const unsubscribe = subscribeToSaveData(refresh);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    // Today's quests turn over at midnight, even with the app left open.
    let midnight: ReturnType<typeof setTimeout>;
    const scheduleMidnight = () => {
      const next = new Date();
      next.setHours(24, 0, 1, 0);
      midnight = setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, next.getTime() - Date.now());
    };
    scheduleMidnight();
    return () => {
      unsubscribe();
      appState.remove();
      clearTimeout(midnight);
    };
  }, [refresh]);

  return value;
}

/** Friends saved on this phone (refreshed from the server when online). */
export function useFriends(): FriendCard[] {
  return useSaveDataQuery(getFriends);
}

const readFriendMarks = () => getFriendMarks(Date.now());

/** Friends' marks that haven't faded, for the map. */
export function useFriendMarks(): FriendMark[] {
  return useFadingMarks(readFriendMarks, (m) => m.markedAt);
}

/** Sniff bones paid for a walk, and how many of its sniffs still wait for the server. */
export function useWalkSniffs(walkId: string): { paid: SniffReward[]; waiting: number } {
  const read = useCallback(() => getWalkSniffs(walkId), [walkId]);
  return useSaveDataQuery(read);
}

/** Friends who sniffed your dog's marks, not yet shown. */
export function useWasSniffedNews(): SniffReward[] {
  return useSaveDataQuery(getUnseenWasSniffed);
}

export function useWallet(): Wallet {
  return useSaveDataQuery(getWallet);
}

/** What's placed in the den, and owned den items waiting to be placed. */
export function useDen(): Den {
  return useSaveDataQuery(getDen);
}

/** Outfits the dog owns and what it's wearing. */
export function useWardrobe(): Wardrobe {
  return useSaveDataQuery(getWardrobe);
}

const readQuestBoard = () => getQuestBoard();

/** Quest progress and achievements, worked out from saved walks. */
export function useQuestBoard(): QuestBoard {
  return useSaveDataQuery(readQuestBoard);
}

/** Quests and achievements a walk finished (for its recap). */
export function useWalkQuestRewards(walkId: string): PaidReward[] {
  const read = useCallback(() => getRewardsForWalk(walkId), [walkId]);
  return useSaveDataQuery(read);
}

export function useRareItems(): RareItemRow[] {
  return useSaveDataQuery(getRareItems);
}

const readActiveMarks = () => getMarkedTiles(Date.now() - MARK_LIFETIME_MS);

/** Tiles with one of this dog's marks that hasn't faded yet. */
export function useActiveMarks(): TileState[] {
  return useFadingMarks(readActiveMarks, (m) => m.markedAt);
}

/**
 * Reads marks, and reads again when the oldest one fades: marks fade with
 * time, not only when save data changes, so counts and the map stay right
 * on a screen left open.
 */
function useFadingMarks<T>(reader: () => T[], markedAt: (m: T) => number | null): T[] {
  // Bumping `expired` gives a new reader, which makes the query re-read.
  const [expired, setExpired] = useState(0);
  const read = useCallback(() => reader(), [reader, expired]); // eslint-disable-line react-hooks/exhaustive-deps
  const marks = useSaveDataQuery(read);

  useEffect(() => {
    let oldest = Infinity;
    for (const m of marks) {
      const at = markedAt(m);
      if (at !== null && at < oldest) oldest = at;
    }
    if (!Number.isFinite(oldest)) return;
    const wait = Math.max(1000, Math.min(oldest + MARK_LIFETIME_MS - Date.now() + 1000, 2 ** 31 - 1));
    const timer = setTimeout(() => setExpired((n) => n + 1), wait);
    return () => clearTimeout(timer);
  }, [marks]); // eslint-disable-line react-hooks/exhaustive-deps

  return marks;
}

const readRecentWalks = () => getRecentWalks(20);

/** The owner's own recent walks. Private: never shown to anyone else. */
export function useRecentWalks(): SavedWalk[] {
  return useSaveDataQuery(readRecentWalks);
}

export function useActiveWalk(): SavedWalk | null {
  return useSaveDataQuery(getActiveWalk);
}

/** A finished (or active) walk and its route, for the recap screen. */
export function useWalk(walkId: string | null): { walk: SavedWalk | null; route: RoutePoint[] } {
  const read = useCallback(
    () => (walkId ? { walk: getWalk(walkId), route: getRoute(walkId) } : { walk: null, route: [] }),
    [walkId],
  );
  return useSaveDataQuery(read);
}

/** Re-renders every `intervalMs` so live walk numbers stay fresh while the screen is on. */
export function useTicker(intervalMs: number): number {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const id = setInterval(onChange, intervalMs);
      return () => clearInterval(id);
    },
    [intervalMs],
  );
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / intervalMs));
}
