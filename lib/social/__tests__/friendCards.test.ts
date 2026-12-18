import { describe, expect, it } from 'vitest';

import {
  codeFromText,
  formatFriendCode,
  friendCardFromRow,
  friendLink,
  normalizeFriendCode,
  sanitizeDen,
  sanitizeLook,
  sanitizeName,
  shareableDen,
} from '../friendCards';
import { mockDog } from '../../../mocks/dog';

describe('friend codes and links', () => {
  it('reads codes however they are typed', () => {
    expect(normalizeFriendCode('abcd-2345')).toBe('ABCD2345');
    expect(normalizeFriendCode(' ab cd 23 45 ')).toBe('ABCD2345');
    // Letters the server never uses (0, 1, I, L, O) can't be a code.
    expect(normalizeFriendCode('ABCD1234')).toBeNull();
    expect(normalizeFriendCode('ABCDO234')).toBeNull();
    expect(normalizeFriendCode('ABC2345')).toBeNull();
  });

  it('formats a code in two halves', () => {
    expect(formatFriendCode('ABCD2345')).toBe('ABCD-2345');
  });

  it('finds the code in a pasted message or link', () => {
    const link = friendLink('WXYZ6789');
    expect(link).toBe('territoryapp://friend/WXYZ6789');
    expect(codeFromText(`Be friends with Rex on Territory! Open ${link} or type the code WXYZ-6789.`)).toBe(
      'WXYZ6789',
    );
    expect(codeFromText('wxyz-6789')).toBe('WXYZ6789');
    expect(codeFromText('wxyz 6789')).toBe('WXYZ6789');
    expect(codeFromText(' WXYZ  6789 ')).toBe('WXYZ6789');
    expect(codeFromText('hello there')).toBeNull();
  });
});

describe("a friend's card from the server", () => {
  it('keeps only real colours, styles and outfits in the right slots', () => {
    const look = sanitizeLook({
      markings: { baseColor: '#112233', markingColor: 'url(evil)', pattern: 'spots', earStyle: 'wings', tailStyle: 'fluffy' },
      outfits: { head: 'party-hat', neck: 'party-hat', body: 'no-such-thing' },
    });
    expect(look.markings).toEqual({
      baseColor: '#112233',
      markingColor: mockDog.markings.markingColor,
      pattern: 'spots',
      earStyle: mockDog.markings.earStyle,
      tailStyle: 'fluffy',
    });
    expect(look.outfits).toEqual({ head: 'party-hat' });
    expect(sanitizeLook(null).outfits).toEqual({});
  });

  it('keeps names short and never empty', () => {
    expect(sanitizeName('  Rex   the\n dog ')).toBe('Rex the dog');
    expect(sanitizeName('x'.repeat(100))).toHaveLength(24);
    expect(sanitizeName('')).toBe('A good dog');
    expect(sanitizeName(42)).toBe('A good dog');
  });

  it('places only real den items on free spots', () => {
    const den = sanitizeDen([
      { itemId: 'dog-bed', surface: 'floor', x: 4, y: 2 },
      { itemId: 'dog-bed', surface: 'floor', x: 4, y: 2 }, // on top of the first
      { itemId: 'window', surface: 'floor', x: 6, y: 3 }, // wrong surface
      { itemId: 'food-bowl', surface: 'floor', x: 3, y: 3 }, // the dog's spot
      { itemId: 'food-bowl', surface: 'floor', x: 1.5, y: 3 },
      { itemId: 'nope', surface: 'floor', x: 7, y: 3 },
      'junk',
      { itemId: 'window', surface: 'wall', x: 3, y: 0 },
    ]);
    expect(den.map((p) => `${p.itemId}@${p.surface}:${p.x},${p.y}`)).toEqual(['dog-bed@floor:4,2', 'window@wall:3,0']);
    expect(sanitizeDen({})).toEqual([]);
  });

  it('shares the den without this phone row ids', () => {
    expect(shareableDen([{ instanceKey: 'owned:7', itemId: 'window', surface: 'wall', x: 3, y: 0 }])).toEqual([
      { itemId: 'window', surface: 'wall', x: 3, y: 0 },
    ]);
  });

  it('turns a server row into a card, or nothing', () => {
    expect(friendCardFromRow({ dog_id: 'd1', dog_name: 'Rex', look: {}, photo_path: 'd1/p.jpg' })).toMatchObject({
      dogId: 'd1',
      dogName: 'Rex',
      photoPath: 'd1/p.jpg',
    });
    // add_friend's "no dog has that code" comes back as an all-null row.
    expect(friendCardFromRow({ dog_id: null, dog_name: null, look: null, photo_path: null })).toBeNull();
    expect(friendCardFromRow(null)).toBeNull();
  });
});
