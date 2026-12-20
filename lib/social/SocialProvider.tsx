import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import Storage from 'expo-sqlite/kv-store';

import { useDog } from '../../hooks/useDog';
import { useDen, useFriends, useRecentWalks, useWardrobe } from '../../hooks/useSaveData';
import {
  bonusIdsToAck,
  forgetFriend,
  getFriendMarks,
  getMarksToShare,
  markBonusesAcked,
  getPendingSniffs,
  paySniffs,
  payWasSniffed,
  saveFriend,
  setFriendMarks,
  setFriends,
} from '../storage/saveData';
import {
  CloudError,
  ackSniffBonuses,
  addFriendByCode,
  claimSniffBonuses,
  fetchFriendMarks,
  cloudConfigured,
  ensureSignedIn,
  fetchFriends,
  photoUrls,
  recordSniffs,
  removeDogPhoto,
  removeFriend as removeFriendOnServer,
  resetFriendCode,
  syncMyDog,
  uploadMarks,
  uploadDogPhoto,
  type CloudProblem,
  type MyCard,
} from './cloud';
import { photoBytes } from './dogPhoto';
import { shareableDen, type FriendCard } from './friendCards';

export type SocialStatus = 'not-configured' | 'connecting' | 'ready' | 'offline';

type Social = {
  status: SocialStatus;
  /** Your dog's card on the server: its friend code. Null until synced. */
  card: MyCard | null;
  /** Signed links to photos, by storage path. */
  photos: Record<string, string>;
  /** Tries the server again now. */
  refresh: () => void;
  addFriend: (code: string) => Promise<FriendCard>;
  removeFriend: (dogId: string) => Promise<void>;
  newFriendCode: () => Promise<void>;
};

const SocialContext = createContext<Social | undefined>(undefined);

/** Which local photo is on the server, and where, so it's uploaded once. */
const UPLOADED_PHOTO_KEY = 'territory.uploadedPhotoUri';
const SYNC_DELAY_MS = 1500;
/** Signed photo links last an hour (see cloud.ts); renew well before. */
const PHOTO_URL_RENEW_MS = 45 * 60 * 1000;

/**
 * Keeps the dog's card on the server in step with the phone (name, look,
 * den and photo) and the friends list in step with the server. Everything
 * else in the game works with no server at all.
 */
export function SocialProvider({ children }: { children: React.ReactNode }) {
  const { dog } = useDog();
  const { equipped } = useWardrobe();
  const { placements } = useDen();
  const friends = useFriends();
  // A walk just ended: share its marks and send its sniffs.
  const lastWalkId = useRecentWalks()[0]?.id ?? null;

  const [status, setStatus] = useState<SocialStatus>(cloudConfigured ? 'connecting' : 'not-configured');
  const [card, setCard] = useState<MyCard | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const cardRef = useRef<MyCard | null>(null);
  cardRef.current = card;

  const look = useMemo(() => ({ markings: dog.markings, outfits: equipped }), [dog.markings, equipped]);
  const den = useMemo(() => shareableDen(placements), [placements]);
  // One string so the effect runs only when something friends see changed.
  const shared = JSON.stringify([dog.name, look, den, dog.photoUri ?? null]);
  const latest = useRef({ name: dog.name, look, den, photoUri: dog.photoUri });
  latest.current = { name: dog.name, look, den, photoUri: dog.photoUri };
  // One sync runs at a time, so an older one can't finish last and undo a
  // newer one (like putting back a photo that was just removed).
  const syncing = useRef<Promise<void>>(Promise.resolve());
  // Bumped by adding or removing a friend and by a new code: a sync that
  // started before one of those mustn't overwrite what it changed.
  const changes = useRef(0);

  useEffect(() => {
    if (!cloudConfigured) {
      // Friends are off in this build: don't keep showing (or sniffing)
      // friends' marks saved while they were on.
      if (getFriendMarks().length > 0) setFriendMarks([]);
      return;
    }
    let cancelled = false;
    const run = async () => {
      if (cancelled) return;
      const startedAt = changes.current;
      try {
        await ensureSignedIn();
        // Always the latest profile, even if this sync waited behind another.
        const now = latest.current;
        let mine = await syncMyDog(now.name, now.look, now.den);
        mine = await syncPhoto(mine, now.photoUri);
        const list = await fetchFriends();
        if (cancelled) return;
        if (changes.current !== startedAt) {
          setAttempt((n) => n + 1); // something changed meanwhile: fetch again
          return;
        }
        setCard(mine);
        setFriends(list);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.warn('[friends] sync failed:', err instanceof Error ? err.message : err);
        setStatus(err instanceof CloudError && err.problem === 'not-configured' ? 'not-configured' : 'offline');
        return;
      }
      // Separate, so a problem with marks or sniffs doesn't take down
      // friends and their photos. Whatever didn't settle is tried next time.
      if (cancelled) return; // a newer sync is queued and will do this
      try {
        await syncMarksAndSniffs();
      } catch (err) {
        if (cancelled) return;
        console.warn('[friends] marks and sniffs sync failed:', err instanceof Error ? err.message : err);
      }
    };
    const timer = setTimeout(() => {
      syncing.current = syncing.current.then(run, run);
    }, SYNC_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // `shared` stands for dog.name, look, den and dog.photoUri.
  }, [shared, attempt, lastWalkId]);

  // Try again whenever the app comes back to the front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setAttempt((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // Photo links for you and your friends.
  const photoPaths = [card?.photoPath, ...friends.map((f) => f.photoPath)].filter((p): p is string => !!p);
  const photoKey = photoPaths.join('|');
  useEffect(() => {
    if (status !== 'ready' || photoPaths.length === 0) return;
    let cancelled = false;
    const sign = () =>
      photoUrls(photoPaths)
        .then((urls) => {
          if (!cancelled) setPhotos(urls);
        })
        .catch(() => {});
    sign();
    // Links expire after an hour, so sign new ones before then.
    const renew = setInterval(sign, PHOTO_URL_RENEW_MS);
    return () => {
      cancelled = true;
      clearInterval(renew);
    };
    // `photoKey` stands for photoPaths; `attempt` renews them on each refresh.
  }, [status, photoKey, attempt]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  const addFriend = useCallback(async (code: string) => {
    await ensureSignedIn();
    // The server needs your dog's card before it can make friends.
    if (!cardRef.current) {
      const { name, look: myLook, den: myDen } = latest.current;
      const mine = await syncMyDog(name, myLook, myDen);
      setCard(mine);
      setStatus('ready');
    }
    const friend = await addFriendByCode(code);
    changes.current += 1;
    saveFriend(friend);
    setAttempt((n) => n + 1); // fetch the new friend's marks now
    return friend;
  }, []);

  const removeFriend = useCallback(async (dogId: string) => {
    await removeFriendOnServer(dogId);
    changes.current += 1;
    forgetFriend(dogId);
  }, []);

  const newFriendCode = useCallback(async () => {
    const code = await resetFriendCode();
    changes.current += 1;
    setCard((prev) => (prev ? { ...prev, friendCode: code } : prev));
  }, []);

  const value = useMemo<Social>(
    () => ({ status, card, photos, refresh, addFriend, removeFriend, newFriendCode }),
    [status, card, photos, refresh, addFriend, removeFriend, newFriendCode],
  );
  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

/**
 * Shares this dog's marks, fetches friends' marks, sends sniffs from walks
 * (paying for the ones the server accepts) and collects bonuses for friends
 * sniffing this dog's marks. Both dogs get BONES_PER_SNIFF per sniff.
 */
async function syncMarksAndSniffs(now = Date.now()): Promise<void> {
  await uploadMarks(getMarksToShare(now));
  setFriendMarks(await fetchFriendMarks());
  const pending = getPendingSniffs(now);
  if (pending.length > 0) paySniffs(pending, await recordSniffs(pending), now);
  // Bonuses come again until we say they're saved, and each pays once by
  // its id, so neither a lost reply nor a crash loses or doubles them.
  await ackSaved();
  payWasSniffed(await claimSniffBonuses(), now);
  await ackSaved();
}

async function ackSaved(): Promise<void> {
  const ids = bonusIdsToAck();
  if (ids.length === 0) return;
  await ackSniffBonuses(ids);
  markBonusesAcked(ids);
}

/** Uploads a new photo, or takes a removed one down. */
async function syncPhoto(card: MyCard, photoUri: string | undefined): Promise<MyCard> {
  if (!photoUri) {
    if (card.photoPath) await removeDogPhoto(card.photoPath);
    Storage.removeItemSync(UPLOADED_PHOTO_KEY);
    return { ...card, photoPath: null };
  }
  // Already up only if the card points at exactly the file uploaded for it.
  if (card.photoPath && Storage.getItemSync(UPLOADED_PHOTO_KEY) === JSON.stringify([photoUri, card.photoPath])) return card;
  const path = await uploadDogPhoto(card.dogId, await photoBytes(photoUri), card.photoPath);
  Storage.setItemSync(UPLOADED_PHOTO_KEY, JSON.stringify([photoUri, path]));
  return { ...card, photoPath: path };
}

export function useSocial(): Social {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error('useSocial must be used within a <SocialProvider>');
  return ctx;
}

/** Friendly words for what went wrong, for the Friends screens. */
export function problemText(err: unknown): string {
  const problem: CloudProblem = err instanceof CloudError ? err.problem : 'failed';
  switch (problem) {
    case 'not-configured':
      return "Friends aren't set up in this build of the app yet.";
    case 'offline':
      return "Can't reach Territory right now. Check your connection and try again.";
    case 'not-found':
      return "No dog has that code. Check it with your friend: it's 8 letters and numbers.";
    case 'own-code':
      return "That's your own dog's code! Share it with a friend instead.";
    case 'too-many-tries':
      return 'Too many codes tried for now. Have a break and try again in an hour.';
    default:
      return 'Something went wrong. Try again in a moment.';
  }
}
