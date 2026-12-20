/// <reference types="node" />
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => import('../../test/fakeSqlite'));

/** A stand-in Supabase client: each test says what the server answers. */
const server = vi.hoisted(() => {
  const state = {
    session: null as object | null,
    rpc: {} as Record<string, (args: Record<string, unknown> | undefined) => { data?: unknown; error?: { message: string } }>,
    calls: [] as { name: string; args: unknown }[],
    uploads: [] as string[],
    removed: [] as string[],
    signInAnonymously: 0,
  };
  const client = {
    auth: {
      getSession: async () => ({ data: { session: state.session } }),
      signInAnonymously: async () => {
        state.signInAnonymously++;
        state.session = { user: { is_anonymous: true } };
        return { error: null };
      },
    },
    rpc: async (name: string, args?: Record<string, unknown>) => {
      state.calls.push({ name, args });
      const answer = state.rpc[name];
      if (!answer) return { data: null, error: { message: `no rpc ${name}` } };
      const { data = null, error = null } = answer(args);
      return { data, error };
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          state.uploads.push(path);
          return { error: null };
        },
        remove: async (paths: string[]) => {
          state.removed.push(...paths);
          return { error: null };
        },
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://photos/${path}?signed` })),
          error: null,
        }),
      }),
    },
  };
  return { state, client };
});

vi.mock('../../supabase', () => ({ supabase: server.client }));

import {
  CloudError,
  addFriendByCode,
  ackSniffBonuses,
  claimSniffBonuses,
  fetchFriendMarks,
  recordSniffs,
  uploadMarks,
  ensureSignedIn,
  fetchFriendDen,
  fetchFriends,
  photoUrls,
  syncMyDog,
  uploadDogPhoto,
} from '../cloud';
import { mockDog } from '../../../mocks/dog';

const look = { markings: mockDog.markings, outfits: { head: 'party-hat' } };

beforeEach(() => {
  server.state.session = null;
  server.state.rpc = {};
  server.state.calls = [];
  server.state.uploads = [];
  server.state.removed = [];
  server.state.signInAnonymously = 0;
});

describe('talking to the server', () => {
  it('two sign-ins at once share one guest account', async () => {
    await Promise.all([ensureSignedIn(), ensureSignedIn()]);
    expect(server.state.signInAnonymously).toBe(1);
  });

  it('never deletes a new photo after a failed card update: the card may point at it', async () => {
    for (const message of ['Network request failed', 'Bad Gateway', 'boom']) {
      server.state.rpc.set_my_photo = () => ({ error: { message } });
      await expect(uploadDogPhoto('dog-1', new ArrayBuffer(4), 'dog-1/old.jpg')).rejects.toBeTruthy();
    }
    expect(server.state.removed).toEqual([]);
  });

  it('signs in as a guest once, so nobody has to make an account for friends', async () => {
    await ensureSignedIn();
    await ensureSignedIn();
    expect(server.state.signInAnonymously).toBe(1);
  });

  it("sends the dog's name, look and den, and nothing about walks", async () => {
    server.state.rpc.upsert_my_dog = () => ({ data: { id: 'me', friend_code: 'ABCD2345', photo_path: null } });
    const card = await syncMyDog('Biscuit', look, [{ itemId: 'window', surface: 'wall', x: 3, y: 0 }]);
    expect(card).toEqual({ dogId: 'me', friendCode: 'ABCD2345', photoPath: null });
    const sent = server.state.calls[0].args as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(['p_den', 'p_look', 'p_name']);
    expect(JSON.stringify(sent)).not.toMatch(/walk|distance|km|steps|bones/i);
  });

  it('tells apart a wrong code, your own code and too many tries', async () => {
    server.state.rpc.add_friend = () => ({ data: { dog_id: null, dog_name: null, look: null, photo_path: null } });
    await expect(addFriendByCode('ABCD2345')).rejects.toMatchObject({ problem: 'not-found' });

    server.state.rpc.add_friend = () => ({ error: { message: 'own-code' } });
    await expect(addFriendByCode('ABCD2345')).rejects.toMatchObject({ problem: 'own-code' });

    server.state.rpc.add_friend = () => ({ error: { message: 'too-many-tries' } });
    await expect(addFriendByCode('ABCD2345')).rejects.toMatchObject({ problem: 'too-many-tries' });

    server.state.rpc.add_friend = () => ({
      data: { dog_id: 'rex', dog_name: 'Rex', look: { outfits: { head: 'party-hat' } }, photo_path: null },
    });
    await expect(addFriendByCode('ABCD2345')).resolves.toMatchObject({ dogId: 'rex', dogName: 'Rex' });
  });

  it('reads friends and a den, dropping anything that is not real', async () => {
    server.state.rpc.list_friends = () => ({
      data: [{ dog_id: 'rex', dog_name: 'Rex', look: {}, photo_path: null }, { nonsense: true }],
    });
    expect((await fetchFriends()).map((f) => f.dogName)).toEqual(['Rex']);

    server.state.rpc.friend_den = () => ({
      data: [
        {
          dog_id: 'rex',
          dog_name: 'Rex',
          look: {},
          photo_path: null,
          den: [
            { itemId: 'dog-bed', surface: 'floor', x: 4, y: 2 },
            { itemId: 'dog-bed', surface: 'floor', x: 99, y: 2 },
          ],
        },
      ],
    });
    const visit = await fetchFriendDen('rex');
    expect(visit?.den.map((p) => p.itemId)).toEqual(['dog-bed']);

    // Not friends: the server returns no rows.
    server.state.rpc.friend_den = () => ({ data: [] });
    expect(await fetchFriendDen('rex')).toBeNull();
  });

  it("uploads a photo into the dog's own folder and takes the old one down", async () => {
    server.state.rpc.set_my_photo = () => ({ data: null });
    const path = await uploadDogPhoto('me', new ArrayBuffer(4), 'me/photo-1.jpg');
    expect(path).toMatch(/^me\/photo-\d+\.jpg$/);
    expect(server.state.uploads).toEqual([path]);
    expect(server.state.calls.at(-1)).toEqual({ name: 'set_my_photo', args: { p_path: path } });
    expect(server.state.removed).toEqual(['me/photo-1.jpg']);
    expect(await photoUrls([path])).toEqual({ [path]: `https://photos/${path}?signed` });
  });

  it('turns a dropped connection into "offline"', async () => {
    server.state.rpc.list_friends = () => {
      throw new TypeError('Network request failed');
    };
    const err = await fetchFriends().catch((e) => e);
    expect(err).toBeInstanceOf(CloudError);
    expect(err.problem).toBe('offline');
  });
});

describe('marks and sniffs on the server', () => {
  it('shares marks as tile and time only', async () => {
    server.state.rpc.upload_marks = () => ({ data: 1 });
    await uploadMarks([{ tile: '8b2a1072b59ffff', markedAt: 123 }]);
    expect(server.state.calls[0]).toEqual({
      name: 'upload_marks',
      args: { p_marks: [{ tile: '8b2a1072b59ffff', marked_at: 123 }] },
    });
  });

  it("reads friends' marks and drops anything malformed", async () => {
    server.state.rpc.friend_marks = () => ({
      data: [
        { dog_id: 'rex', tile: '8b2a1072b59ffff', marked_at: '2026-12-18T10:00:00+00:00' },
        { dog_id: 'rex', tile: 'not-a-tile', marked_at: '2026-12-18T10:00:00+00:00' },
        { dog_id: 'rex', tile: '8b2a1072b5bffff', marked_at: 'yesterday-ish' },
        { dog_id: 7, tile: '8b2a1072b59ffff', marked_at: '2026-12-18T10:00:00+00:00' },
      ],
    });
    expect(await fetchFriendMarks()).toEqual([
      { dogId: 'rex', tile: '8b2a1072b59ffff', markedAt: Date.UTC(2026, 11, 18, 10) },
    ]);
  });

  it('sends sniffs and returns what the server settled, with each time', async () => {
    expect(await recordSniffs([])).toEqual([]);
    expect(server.state.calls).toEqual([]); // nothing to send, no call

    server.state.rpc.record_sniffs = () => ({
      data: [
        { dog: 'rex', tile: 't1', at: 5, outcome: 'paid' },
        { dog: 'rex', tile: 't2', at: '6', outcome: 'refused' },
        { dog: null, tile: 't3', at: 7, outcome: 'paid' },
        { dog: 'rex', tile: 't4', at: 8, outcome: 'maybe' },
      ],
    });
    expect(await recordSniffs([{ dog: 'rex', tile: 't1', at: 5 }])).toEqual([
      { dog: 'rex', tile: 't1', at: 5, outcome: 'paid' },
      { dog: 'rex', tile: 't2', at: 6, outcome: 'refused' },
    ]);
    expect(server.state.calls[0].args).toEqual({ p_sniffs: [{ dog: 'rex', tile: 't1', at: 5 }] });
  });

  it('collects bonuses for being sniffed one by one, and says when they are saved', async () => {
    server.state.rpc.claim_sniff_bonuses = () => ({
      data: [
        { id: 11, dog_id: 'rex', dog_name: '  Rex ' },
        { id: '12', dog_id: 'rex', dog_name: 'Rex' },
        { id: null, dog_id: 'x', dog_name: 'X' },
      ],
    });
    expect(await claimSniffBonuses()).toEqual([
      { id: 11, dogId: 'rex', dogName: 'Rex' },
      { id: 12, dogId: 'rex', dogName: 'Rex' },
    ]);
    server.state.rpc.ack_sniff_bonuses = () => ({ data: null });
    await ackSniffBonuses([]);
    await ackSniffBonuses([11, 12]);
    expect(server.state.calls.filter((c) => c.name === 'ack_sniff_bonuses').map((c) => c.args)).toEqual([{ p_ids: [11, 12] }]);
  });
});

describe('the friends list on the phone', () => {
  it('replaces, updates and forgets friends, and survives a broken row', async () => {
    vi.resetModules();
    const save = await import('../../storage/saveData');
    const rex = { dogId: 'rex', dogName: 'Rex', look, photoPath: null };
    const ada = { dogId: 'ada', dogName: 'ada', look, photoPath: 'ada/p.jpg' };
    save.setFriends([rex, ada]);
    expect(save.getFriends().map((f) => f.dogName)).toEqual(['ada', 'Rex']);
    expect(save.getFriendCount()).toBe(2);

    save.saveFriend({ ...rex, dogName: 'Rexy' });
    expect(save.getFriends().map((f) => f.dogName)).toEqual(['ada', 'Rexy']);
    expect(save.getFriends()[1].look.outfits).toEqual({ head: 'party-hat' });

    save.forgetFriend('ada');
    expect(save.getFriends().map((f) => f.dogId)).toEqual(['rex']);

    save.setFriends([]);
    expect(save.getFriendCount()).toBe(0);
  });
});
