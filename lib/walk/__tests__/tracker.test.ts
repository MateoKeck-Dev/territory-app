/// <reference types="node" />
/**
 * End-to-end test of a walk on the phone: GPS fixes go into the background
 * task, get scored and saved, and "End walk" pays out. expo-sqlite is
 * replaced by Node's built-in SQLite (same SQL), and the OS location and
 * notification APIs by fakes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type LocationObject = {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
};
type TaskBody = (arg: { data?: { locations: LocationObject[] }; error?: { message: string } }) => Promise<void>;

const h = vi.hoisted(() => ({
  task: null as null | TaskBody,
  started: false,
  buzzes: [] as string[][],
  autoEnded: 0,
  startOptions: null as null | Record<string, unknown>,
  failStart: false,
  buzzDenied: false,
  stopDelay: null as null | Promise<void>,
}));

vi.mock('expo-sqlite', () => import('../../test/fakeSqlite'));

vi.mock('expo-task-manager', () => ({
  defineTask: (_name: string, body: TaskBody) => {
    h.task = body;
  },
}));

vi.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  LocationActivityType: { Fitness: 3 },
  hasServicesEnabledAsync: async () => true,
  requestForegroundPermissionsAsync: async () => ({ granted: true }),
  requestBackgroundPermissionsAsync: async () => ({ granted: true }),
  hasStartedLocationUpdatesAsync: async () => h.started,
  startLocationUpdatesAsync: async (_task: string, options: Record<string, unknown>) => {
    // Let overlapping starts interleave, as permission prompts would.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (h.failStart) throw new Error('foreground service not allowed');
    h.started = true;
    h.startOptions = options;
  },
  stopLocationUpdatesAsync: async () => {
    // A slow native stop: only the next call waits for it.
    const delay = h.stopDelay;
    h.stopDelay = null;
    if (delay) await delay;
    h.started = false;
  },
}));

vi.mock('../buzz', () => ({
  prepareBuzz: async () => !h.buzzDenied,
  clearBuzz: async () => {},
  notifyWalkAutoEnded: async () => {
    h.autoEnded += 1;
  },
  buzzFor: async (kinds: string[]) => {
    if (kinds.some((k) => k !== 'plain')) h.buzzes.push(kinds);
  },
}));

const HOME = { lat: 51.5074, lng: -0.1278 };
const DAY = 24 * 3600 * 1000;

function east(meters: number) {
  return { lat: HOME.lat, lng: HOME.lng + meters / (111320 * Math.cos((HOME.lat * Math.PI) / 180)) };
}

/** Out 800 m east and back home, at walking pace, one fix every 10 s. */
function outAndBack(t0: number, speedMps = 1.4): LocationObject[] {
  const fixes: LocationObject[] = [];
  const step = speedMps * 10;
  const legs = Math.floor(800 / step);
  for (let i = 0; i <= 2 * legs; i++) {
    const m = i <= legs ? i * step : (2 * legs - i) * step;
    const p = east(m);
    fixes.push({ coords: { latitude: p.lat, longitude: p.lng, accuracy: 5 }, timestamp: t0 + i * 10000 });
  }
  return fixes;
}

async function deliver(fixes: LocationObject[]) {
  // The OS hands fixes over in batches.
  for (let i = 0; i < fixes.length; i += 7) {
    await h.task!({ data: { locations: fixes.slice(i, i + 7) } });
  }
}

describe('walk tracker', () => {
  beforeEach(() => {
    vi.resetModules();
    h.task = null;
    h.started = false;
    h.buzzes = [];
    h.autoEnded = 0;
    h.startOptions = null;
    h.failStart = false;
    h.buzzDenied = false;
    h.stopDelay = null;
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  async function load() {
    const tracker = await import('../tracker');
    const save = await import('../../storage/saveData');
    return { tracker, save };
  }

  it('tracks a walk, places marks away from home, and pays out', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);

    const started = await tracker.startWalk();
    expect(started.ok).toBe(true);
    expect(h.started).toBe(true);

    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    vi.setSystemTime(fixes[fixes.length - 1].timestamp + 1000);
    const walkId = await tracker.endWalk();
    expect(walkId).toBeTruthy();
    expect(h.started).toBe(false);

    const walk = save.getWalk(walkId!)!;
    expect(walk.status).toBe('done');
    const summary = walk.summary!;
    expect(summary.countedDistanceM).toBeGreaterThan(1500);
    expect(summary.newTiles).toBeGreaterThan(5);
    expect(summary.qualifies).toBe(true);
    expect(h.buzzes.length).toBeGreaterThan(0);

    const route = save.getRoute(walkId!);
    expect(route.length).toBeGreaterThan(100);

    // No mark anywhere near home.
    const { distanceMeters } = await import('../../game/geo');
    const { tileCenter } = await import('../../game/tiles');
    const marks = save.getMarkedTiles(0);
    expect(marks.length).toBe(summary.visits.length);
    for (const m of marks) expect(distanceMeters(tileCenter(m.tile), HOME)).toBeGreaterThan(200);

    // The walk's own bones, plus the quests and achievements it finished
    // (the first walk always completes "Go for a walk" and "First walk").
    const quests = save.getRewardsForWalk(walkId!);
    expect(quests.map((q) => q.key)).toEqual(expect.arrayContaining(['walk-today:2026-12-18', 'achievement:walks-1']));
    const questBones = quests.reduce((n, q) => n + q.bones, 0);
    const questRare = quests.reduce((n, q) => n + q.rareItemIds.length, 0);
    const wallet = save.getWallet();
    expect(wallet.bones).toBe(summary.rewards.bones + questBones);
    expect(wallet.rareItemCount).toBe(summary.rewards.rareItems + questRare);
    expect(save.getRareItems()).toHaveLength(summary.rewards.rareItems + questRare);
    expect(wallet.lastWalkDay).toBe('2026-12-18');

    // Ending twice pays nothing more.
    expect(await tracker.endWalk()).toBeNull();
    expect(save.getWallet().bones).toBe(wallet.bones);
  });

  it("sniffs a friend's mark on the route, buzzes, and queues it for the server", async () => {
    const { tracker, save } = await load();
    const { tileAt } = await import('../../game/tiles');
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    const look = { markings: {}, outfits: {} } as never;
    save.setFriends([{ dogId: 'rex', dogName: 'Rex', look, photoPath: null }]);
    const rexTile = tileAt(east(600));
    save.setFriendMarks([
      { dogId: 'rex', tile: rexTile, markedAt: t0 - DAY },
      // A stranger's mark would never be on the phone; an ex-friend's is ignored.
      { dogId: 'gone', tile: tileAt(east(500)), markedAt: t0 - DAY },
    ]);

    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    vi.setSystemTime(fixes[fixes.length - 1].timestamp + 1000);
    const walkId = (await tracker.endWalk())!;

    expect(h.buzzes.some((kinds) => kinds.includes('sniff'))).toBe(true);
    const summary = save.getWalk(walkId)!.summary!;
    expect(summary.sniffList?.map((x) => [x.dog, x.tile])).toEqual([['rex', rexTile]]);
    expect(save.getPendingSniffs(Date.now()).map((x) => x.dog)).toEqual(['rex']);
    // Sniffing feeds the friend quests and achievements too.
    expect(save.getRewardsForWalk(walkId).some((r) => r.key.includes('sniffs-1'))).toBe(true);
  });

  it('pays for passing your own marks on the next walk', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const first = outAndBack(t0 + 1000);
    await deliver(first);
    vi.setSystemTime(first[first.length - 1].timestamp + 1000);
    await tracker.endWalk();
    const bonesAfterFirst = save.getWallet().bones;

    const t1 = t0 + 2 * DAY;
    vi.setSystemTime(t1);
    await tracker.startWalk();
    const second = outAndBack(t1 + 1000);
    await deliver(second);
    vi.setSystemTime(second[second.length - 1].timestamp + 1000);
    const id = await tracker.endWalk();
    const summary = save.getWalk(id!)!.summary!;
    expect(summary.marksPassed).toBeGreaterThan(5);
    expect(summary.newTiles).toBe(0);
    const questBones = save.getRewardsForWalk(id!).reduce((n, q) => n + q.bones, 0);
    expect(save.getWallet().bones).toBe(bonesAfterFirst + summary.rewards.bones + questBones);
  });

  it('does not count a drive', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000, 14);
    await deliver(fixes);
    vi.setSystemTime(fixes[fixes.length - 1].timestamp + 1000);
    const id = await tracker.endWalk();
    const summary = save.getWalk(id!)!.summary!;
    expect(summary.countedDistanceM).toBe(0);
    expect(summary.visits).toHaveLength(0);
    expect(save.getMarkedTiles(0)).toHaveLength(0);
  });

  it('does not count a drive after a long stop, across separate GPS batches', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const walkOut = outAndBack(t0 + 1000).slice(0, 40); // ~550 m out
    await deliver(walkOut);
    const stop = walkOut[walkOut.length - 1];
    // 10 minutes standing still, delivered one fix per batch (as iOS might).
    for (let i = 1; i <= 60; i++) {
      await h.task!({ data: { locations: [{ ...stop, timestamp: stop.timestamp + i * 10000 }] } });
    }
    // Then drive 1.2 km in a minute.
    const driveFrom = stop.timestamp + 600000;
    const drive: LocationObject[] = [];
    for (let i = 1; i <= 6; i++) {
      const p = east(560 + i * 200);
      drive.push({ coords: { latitude: p.lat, longitude: p.lng, accuracy: 5 }, timestamp: driveFrom + i * 10000 });
    }
    for (const fix of drive) await h.task!({ data: { locations: [fix] } });
    vi.setSystemTime(driveFrom + 70000);
    const id = await tracker.endWalk();
    const summary = save.getWalk(id!)!.summary!;
    expect(summary.tooFastDistanceM).toBeGreaterThan(1000);
    expect(summary.countedDistanceM).toBeLessThan(700);
  });

  it('ends a forgotten walk by itself, as of the last time the dog moved', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    const home = fixes[fixes.length - 1];
    // Phone sits on the hall table, still reporting, for 50 minutes.
    const still: LocationObject[] = [];
    for (let i = 1; i <= 50; i++) still.push({ ...home, timestamp: home.timestamp + i * 60000 });
    await deliver(still);

    expect(tracker.hasActiveWalk()).toBe(false);
    expect(h.started).toBe(false);
    expect(h.autoEnded).toBe(1);
    const walks = save.getRecentWalks(5);
    expect(walks).toHaveLength(1);
    expect(walks[0].endedAt).toBe(home.timestamp);
    expect(walks[0].summary!.qualifies).toBe(true);
  });

  it('ends a forgotten walk when the app opens, if the OS stopped sending locations', async () => {
    const { tracker } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    await deliver(outAndBack(t0 + 1000));
    expect(await tracker.endStaleWalk(t0 + 20 * 60000)).toBeNull();
    expect(await tracker.endStaleWalk(t0 + 3 * 3600000)).toBeTruthy();
    expect(tracker.hasActiveWalk()).toBe(false);
  });

  it('does not end a walk just because GPS was poor for a long time', async () => {
    const { tracker } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    const last = fixes[fixes.length - 1];
    // 50 minutes of fixes too inaccurate to use, as under tall buildings.
    const poor: LocationObject[] = [];
    for (let i = 1; i <= 50; i++) {
      poor.push({ ...last, coords: { ...last.coords, accuracy: 500 }, timestamp: last.timestamp + i * 60000 });
    }
    await deliver(poor);
    expect(tracker.hasActiveWalk()).toBe(true);
    expect(h.autoEnded).toBe(0);
  });

  it('does not count poor GPS as standing still when good GPS comes back near the last point', async () => {
    const { tracker } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    const last = fixes[fixes.length - 1];
    // 50 minutes of poor fixes (the dog may have walked a loop)...
    const batch: LocationObject[] = [];
    for (let i = 1; i <= 50; i++) {
      batch.push({ ...last, coords: { ...last.coords, accuracy: 500 }, timestamp: last.timestamp + i * 60000 });
    }
    // ...then good GPS again, back near where it was lost.
    batch.push({ ...last, timestamp: last.timestamp + 51 * 60000 });
    batch.push({ ...last, timestamp: last.timestamp + 52 * 60000 });
    await deliver(batch);
    expect(tracker.hasActiveWalk()).toBe(true);
    expect(h.autoEnded).toBe(0);
  });

  it('still ends a forgotten walk when a phone indoors mixes good and poor fixes', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    const home = fixes[fixes.length - 1];
    // On the hall table: a good fix every 90 s, poor ones in between.
    // Short gaps like these don't restart the stillness clock on purpose,
    // or a forgotten walk indoors would never end.
    const indoors: LocationObject[] = [];
    for (let i = 1; i <= 40; i++) {
      const t = home.timestamp + i * 90000;
      indoors.push({ ...home, coords: { ...home.coords, accuracy: 300 }, timestamp: t - 45000 });
      indoors.push({ ...home, timestamp: t });
    }
    await deliver(indoors);
    expect(tracker.hasActiveWalk()).toBe(false);
    expect(save.getRecentWalks(5)[0].endedAt).toBe(home.timestamp);
  });

  it('End pressed as the walk ends by itself, with a slow stop, leaves the next walk alone', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    const home = fixes[fixes.length - 1];
    const still: LocationObject[] = [];
    for (let i = 1; i <= 50; i++) still.push({ ...home, timestamp: home.timestamp + i * 60000 });
    let release!: () => void;
    h.stopDelay = new Promise<void>((r) => (release = r));
    // The auto-end batch, End, and a new walk all land together.
    const autoEnding = h.task!({ data: { locations: still } });
    const ending = tracker.endWalk();
    vi.setSystemTime(home.timestamp + 60 * 60000);
    const starting = tracker.startWalk();
    // Let everything that isn't waiting on the slow stop run, then finish it.
    await new Promise((r) => setTimeout(r, 20));
    release();
    await autoEnding;
    expect(await ending).toBeNull(); // already ended by itself
    const second = await starting;
    expect(second.ok).toBe(true);
    expect(save.getActiveWalk()?.id).toBe(second.ok && second.walkId);
    expect(h.started).toBe(true);
    expect(save.getRecentWalks(5)).toHaveLength(1);
  });

  it('ends at the stop even if the same batch then carries on moving', async () => {
    const { tracker, save } = await load();
    const t0 = new Date(2026, 11, 18, 8, 0).getTime();
    vi.setSystemTime(t0);
    await tracker.startWalk();
    const fixes = outAndBack(t0 + 1000);
    await deliver(fixes);
    const home = fixes[fixes.length - 1];
    const batch: LocationObject[] = [];
    for (let i = 1; i <= 50; i++) batch.push({ ...home, timestamp: home.timestamp + i * 60000 });
    // ...and the next morning's walk arrives in the same batch.
    for (const f of outAndBack(home.timestamp + 20 * 3600000)) batch.push(f);
    await h.task!({ data: { locations: batch } });
    expect(tracker.hasActiveWalk()).toBe(false);
    expect(save.getRecentWalks(5)[0].endedAt).toBe(home.timestamp);
    expect(h.autoEnded).toBe(1);
  });

  it('resumes the same walk if start is pressed again', async () => {
    const { tracker } = await load();
    vi.setSystemTime(new Date(2026, 11, 18, 8, 0).getTime());
    const a = await tracker.startWalk();
    const b = await tracker.startWalk();
    expect(a.ok && b.ok && a.walkId === b.walkId).toBe(true);
  });

  it('a double tap on start makes one walk, not two', async () => {
    const { tracker, save } = await load();
    const [a, b] = await Promise.all([tracker.startWalk(), tracker.startWalk()]);
    expect(a).toEqual(b);
    // With two walks started, ending one would bring the other back.
    await tracker.endWalk();
    expect(save.getActiveWalk()).toBeNull();
  });

  it('starts the walk even with notifications off, and says buzzes are off', async () => {
    const { tracker } = await load();
    h.buzzDenied = true;
    const res = await tracker.startWalk();
    expect(res).toMatchObject({ ok: true, buzzOff: true });
    expect(h.started).toBe(true);
  });

  it('stops tracking if locations keep arriving after the walk ended', async () => {
    const { tracker } = await load();
    await tracker.startWalk();
    await tracker.endWalk();
    h.started = true; // as if the stop had failed
    await deliver(outAndBack(Date.now()).slice(0, 3));
    expect(h.started).toBe(false);
  });

  it('if tracking fails to start, no walk is left running', async () => {
    const { tracker, save } = await load();
    h.failStart = true;
    await expect(tracker.startWalk()).rejects.toThrow('foreground service');
    expect(save.getActiveWalk()).toBeNull();
    h.failStart = false;
    const res = await tracker.startWalk();
    expect(res.ok).toBe(true);
  });

  it('asks for fixes with no movement filter, so standing still keeps the speed check fresh', async () => {
    const { tracker } = await load();
    await tracker.startWalk();
    expect(h.startOptions).toMatchObject({ distanceInterval: 0 });
  });
});
