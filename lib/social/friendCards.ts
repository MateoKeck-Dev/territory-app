import type { WornOutfits } from '../../components/DogAvatar';
import { earStyleOptions, tailStyleOptions } from '../assetRegistry';
import { outfitItem, type OutfitSlot } from '../den/catalogue';
import { canPlace, type Placement } from '../den/grid';
import { dogPatterns, mockDog, type DogMarkings } from '../../mocks/dog';

/**
 * What friends see of a dog, and checks on what comes back from the server.
 * A friend's card is someone else's data: anything that isn't a real item
 * or a real spot is dropped rather than drawn.
 */

/** How a dog looks: markings and what it's wearing. Never any walking numbers. */
export type DogLook = { markings: DogMarkings; outfits: WornOutfits };

export type FriendCard = {
  dogId: string;
  dogName: string;
  look: DogLook;
  /** Path of the dog's photo in storage, if it has one. */
  photoPath: string | null;
};

const SLOTS: OutfitSlot[] = ['head', 'face', 'neck', 'body'];
const COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_NAME = 24;
const MAX_DEN_ITEMS = 80;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function sanitizeName(value: unknown): string {
  const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  return name || 'A good dog';
}

export function sanitizeLook(value: unknown): DogLook {
  const look = isRecord(value) ? value : {};
  const m = isRecord(look.markings) ? look.markings : {};
  const base = mockDog.markings;
  const markings: DogMarkings = {
    baseColor: typeof m.baseColor === 'string' && COLOR.test(m.baseColor) ? m.baseColor : base.baseColor,
    markingColor:
      typeof m.markingColor === 'string' && COLOR.test(m.markingColor) ? m.markingColor : base.markingColor,
    pattern: pick(m.pattern, dogPatterns, base.pattern),
    earStyle: pick(m.earStyle, earStyleOptions, base.earStyle),
    tailStyle: pick(m.tailStyle, tailStyleOptions, base.tailStyle),
  };
  const worn = isRecord(look.outfits) ? look.outfits : {};
  const outfits: WornOutfits = {};
  for (const slot of SLOTS) {
    const id = worn[slot];
    if (typeof id === 'string' && outfitItem(id)?.slot === slot) outfits[slot] = id;
  }
  return { markings, outfits };
}

/** A friend's den: only real den items, each on a free spot, in order. */
export function sanitizeDen(value: unknown): Placement[] {
  if (!Array.isArray(value)) return [];
  const den: Placement[] = [];
  for (const raw of value.slice(0, MAX_DEN_ITEMS)) {
    if (!isRecord(raw)) continue;
    const { itemId, surface, x, y } = raw;
    if (typeof itemId !== 'string' || (surface !== 'floor' && surface !== 'wall' && surface !== 'shelf')) continue;
    if (typeof x !== 'number' || typeof y !== 'number') continue;
    if (!canPlace(den, itemId, surface, x, y)) continue;
    den.push({ instanceKey: `friend:${den.length}`, itemId, surface, x, y });
  }
  return den;
}

/** The den as it's shared: no instance keys, which are this phone's row ids. */
export function shareableDen(placements: Placement[]): { itemId: string; surface: string; x: number; y: number }[] {
  return placements.map(({ itemId, surface, x, y }) => ({ itemId, surface, x, y }));
}

export function friendCardFromRow(row: unknown): FriendCard | null {
  if (!isRecord(row) || typeof row.dog_id !== 'string') return null;
  return {
    dogId: row.dog_id,
    dogName: sanitizeName(row.dog_name),
    look: sanitizeLook(row.look),
    photoPath: typeof row.photo_path === 'string' ? row.photo_path : null,
  };
}

// --- friend codes and links -------------------------------------------------

/** The letters a code can use: no 0/O, 1/I/L, so it reads aloud cleanly. */
const CODE_LETTERS = /^[2-9A-HJKMNP-Z]{8}$/;

/** Upper-cases and drops spaces and dashes. Null if it can't be a code. */
export function normalizeFriendCode(input: string): string | null {
  const code = input.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  return CODE_LETTERS.test(code) ? code : null;
}

/** 'ABCD2345' → 'ABCD-2345', easier to read out. */
export function formatFriendCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export const FRIEND_LINK_PREFIX = 'territoryapp://friend/';

export function friendLink(code: string): string {
  return `${FRIEND_LINK_PREFIX}${code}`;
}

/**
 * The code in a friend link or a pasted message, if there is one. Accepts
 * the bare code too, so "paste what your friend sent" just works.
 */
export function codeFromText(text: string): string | null {
  // Just the code, however it's spaced ("ABCD 2345", "abcd-2345").
  if (/^[\s0-9A-Za-z-]{8,12}$/.test(text.trim())) {
    const bare = normalizeFriendCode(text);
    if (bare) return bare;
  }
  const link = text.match(/friend\/([0-9A-Za-z-]{8,9})/);
  if (link) return normalizeFriendCode(link[1]);
  const words = text.match(/[0-9A-Za-z]{4}-?[0-9A-Za-z]{4}/g) ?? [];
  for (const word of words) {
    const code = normalizeFriendCode(word);
    if (code) return code;
  }
  return null;
}
