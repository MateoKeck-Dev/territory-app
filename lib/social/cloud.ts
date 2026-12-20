import type { SupabaseClient } from '@supabase/supabase-js';

import { supabase } from '../supabase';
import { friendCardFromRow, sanitizeDen, sanitizeName, type DogLook, type FriendCard } from './friendCards';
import type { Placement } from '../den/grid';

/**
 * Talks to Territory's server for everything friends need: your dog's card
 * (name, look, den, photo), your friend code, and your friends. The server
 * never gets an owner name, an email for friends to see, or any walking
 * numbers: see territory-api migration 005.
 */

export type CloudProblem =
  | 'not-configured' // this build has no server set up
  | 'offline' // couldn't reach the server
  | 'not-found' // no dog has that code
  | 'own-code'
  | 'too-many-tries'
  | 'failed';

export class CloudError extends Error {
  constructor(
    readonly problem: CloudProblem,
    message?: string,
  ) {
    super(message ?? problem);
    this.name = 'CloudError';
  }
}

export const cloudConfigured = supabase !== null;

const PHOTO_BUCKET = 'dog-photos';
const PHOTO_URL_SECONDS = 60 * 60;

function client(): SupabaseClient {
  if (!supabase) throw new CloudError('not-configured');
  return supabase;
}

function problemOf(error: { message?: string } | null | undefined): CloudError {
  const message = error?.message ?? '';
  for (const problem of ['own-code', 'too-many-tries'] as const) {
    if (message.includes(problem)) return new CloudError(problem, message);
  }
  if (/network|fetch|timed? ?out|offline/i.test(message)) return new CloudError('offline', message);
  return new CloudError('failed', message);
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  let result;
  try {
    result = await client().rpc(name, args);
  } catch (err) {
    if (err instanceof CloudError) throw err;
    throw new CloudError('offline', err instanceof Error ? err.message : String(err));
  }
  if (result.error) throw problemOf(result.error);
  return result.data as T;
}

/**
 * Makes sure there's a session. Without an account, that's a guest one:
 * nobody has to sign up to have friends. Adding an email later keeps it.
 */
let signingIn: Promise<void> | null = null;

export function ensureSignedIn(): Promise<void> {
  // One sign-in at a time: two guest sign-ins at once would leave the card
  // and the friends under different guest accounts.
  if (!signingIn) {
    signingIn = signIn().finally(() => {
      signingIn = null;
    });
  }
  return signingIn;
}

async function signIn(): Promise<void> {
  const auth = client().auth;
  try {
    const { data } = await auth.getSession();
    if (data.session) return;
    const { error } = await auth.signInAnonymously();
    if (error) throw problemOf(error);
  } catch (err) {
    if (err instanceof CloudError) throw err;
    throw new CloudError('offline', err instanceof Error ? err.message : String(err));
  }
}

export type MyCard = { dogId: string; friendCode: string; photoPath: string | null };

type DogCardRow = { id: string; friend_code: string; photo_path: string | null };

/** Saves the dog's card (creating it, with a friend code, the first time). */
export async function syncMyDog(
  name: string,
  look: DogLook,
  den: { itemId: string; surface: string; x: number; y: number }[],
): Promise<MyCard> {
  const row = await rpc<DogCardRow>('upsert_my_dog', { p_name: name, p_look: look, p_den: den });
  return { dogId: row.id, friendCode: row.friend_code, photoPath: row.photo_path };
}

export async function fetchFriends(): Promise<FriendCard[]> {
  const rows = await rpc<unknown[]>('list_friends');
  return (rows ?? []).map(friendCardFromRow).filter((f): f is FriendCard => f !== null);
}

/** Becomes friends with the dog whose code this is. */
export async function addFriendByCode(code: string): Promise<FriendCard> {
  const row = await rpc<unknown>('add_friend', { p_code: code });
  const card = friendCardFromRow(row);
  if (!card) throw new CloudError('not-found');
  return card;
}

export async function removeFriend(dogId: string): Promise<void> {
  await rpc('remove_friend', { p_dog: dogId });
}

export type FriendDen = { card: FriendCard; den: Placement[] };

/** A friend's den, to visit. Null if you aren't friends (any more). */
export async function fetchFriendDen(dogId: string): Promise<FriendDen | null> {
  const rows = await rpc<Record<string, unknown>[]>('friend_den', { p_dog: dogId });
  const row = rows?.[0];
  const card = friendCardFromRow(row);
  if (!row || !card) return null;
  return { card, den: sanitizeDen(row.den) };
}

/** A new code. The old one (and links with it) stop working. */
export async function resetFriendCode(): Promise<string> {
  return rpc<string>('reset_friend_code');
}

/**
 * Uploads the dog's photo (already shrunk and re-encoded on the phone, so it
 * carries no location data) and makes it the card's photo. Removes the old
 * one. Returns the new path.
 */
export async function uploadDogPhoto(
  dogId: string,
  bytes: ArrayBuffer,
  oldPath: string | null,
): Promise<string> {
  const storage = client().storage.from(PHOTO_BUCKET);
  const path = `${dogId}/photo-${Date.now()}.jpg`;
  const { error } = await storage.upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw problemOf(error);
  // If this fails, the new file is kept: an error (even a gateway one)
  // doesn't prove the card wasn't moved to it, and deleting the photo a
  // card points at is worse than a stray file. Files no card points at
  // are for a server-side tidy-up (see the README's release list).
  await rpc('set_my_photo', { p_path: path });
  if (oldPath && oldPath !== path) await storage.remove([oldPath]).catch(() => {});
  return path;
}

export async function removeDogPhoto(oldPath: string | null): Promise<void> {
  await rpc('set_my_photo', { p_path: null });
  if (oldPath) await client().storage.from(PHOTO_BUCKET).remove([oldPath]).catch(() => {});
}

/** Short-lived links to dogs' photos (yours and your friends' only). */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await client().storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_URL_SECONDS);
  if (error || !data) return {};
  const urls: Record<string, string> = {};
  for (const entry of data) {
    if (entry.path && entry.signedUrl) urls[entry.path] = entry.signedUrl;
  }
  return urls;
}

// --- marks and sniffs ---------------------------------------------------------

/** Shares this dog's fresh marks with its friends. Never marks near home: those were never placed. */
export async function uploadMarks(marks: { tile: string; markedAt: number }[]): Promise<void> {
  await rpc('upload_marks', { p_marks: marks.map((m) => ({ tile: m.tile, marked_at: m.markedAt })) });
}

/** Friends' marks that haven't faded. The server never sends anyone else's. */
export async function fetchFriendMarks(): Promise<{ dogId: string; tile: string; markedAt: number }[]> {
  const rows = await rpc<{ dog_id: unknown; tile: unknown; marked_at: unknown }[]>('friend_marks');
  const marks: { dogId: string; tile: string; markedAt: number }[] = [];
  for (const r of rows ?? []) {
    const markedAt = typeof r.marked_at === 'string' ? Date.parse(r.marked_at) : NaN;
    if (typeof r.dog_id !== 'string' || typeof r.tile !== 'string' || !/^[0-9a-f]{15}$/.test(r.tile)) continue;
    if (!Number.isFinite(markedAt)) continue;
    marks.push({ dogId: r.dog_id, tile: r.tile, markedAt });
  }
  return marks;
}

/**
 * Sends sniffs from walks. Returns the ones the server settled, each with
 * its time: 'paid' ones count (also when sent before and the reply was
 * lost), 'refused' ones never will. Others may count on a later try.
 */
export async function recordSniffs(
  sniffs: { dog: string; tile: string; at: number }[],
): Promise<{ dog: string; tile: string; at: number; outcome: 'paid' | 'refused' }[]> {
  if (sniffs.length === 0) return [];
  const rows = await rpc<{ dog: unknown; tile: unknown; at: unknown; outcome: unknown }[]>('record_sniffs', {
    p_sniffs: sniffs.map((s) => ({ dog: s.dog, tile: s.tile, at: s.at })),
  });
  const settled: { dog: string; tile: string; at: number; outcome: 'paid' | 'refused' }[] = [];
  for (const r of rows ?? []) {
    const at = typeof r.at === 'string' ? Number(r.at) : r.at;
    if (typeof r.dog !== 'string' || typeof r.tile !== 'string' || typeof at !== 'number' || !Number.isSafeInteger(at)) continue;
    if (r.outcome !== 'paid' && r.outcome !== 'refused') continue;
    settled.push({ dog: r.dog, tile: r.tile, at, outcome: r.outcome });
  }
  return settled;
}

/**
 * Friends' sniffs of this dog's marks not yet acknowledged, one per sniff.
 * The server sends them again until ackSniffBonuses, so nothing is lost.
 */
export async function claimSniffBonuses(): Promise<{ id: number; dogId: string; dogName: string }[]> {
  const rows = await rpc<{ id: unknown; dog_id: unknown; dog_name: unknown }[]>('claim_sniff_bonuses');
  const bonuses: { id: number; dogId: string; dogName: string }[] = [];
  for (const r of rows ?? []) {
    const id = typeof r.id === 'string' ? Number(r.id) : r.id;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || typeof r.dog_id !== 'string') continue;
    bonuses.push({ id, dogId: r.dog_id, dogName: sanitizeName(r.dog_name) });
  }
  return bonuses;
}

/** Tells the server these bonuses are saved on the phone, so it stops sending them. */
export async function ackSniffBonuses(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  await rpc('ack_sniff_bonuses', { p_ids: ids });
}
