/**
 * Every tunable number in the walk game lives here, so balancing is a
 * one-file change. The rule behind all of them: reward going on a walk.
 * Longer walks can earn more, but a short walk on your own schedule must
 * still earn enough to want to come back, and nothing here should ever make
 * anyone feel bad about how much they walk.
 */

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/**
 * H3 resolution for the map's hexagon tiles. Resolution 11 cells are
 * about 50 m corner to corner (~25 m edge), roughly half a city block.
 */
export const TILE_RESOLUTION = 11;

/** A scent mark fades out over this long after it was last placed. */
export const MARK_LIFETIME_MS = 7 * DAY;

/**
 * A mark only pays again once it is at least this old, so starting and
 * stopping lots of tiny walks over the same spot doesn't farm bones. A
 * morning and an evening walk on the same route both still pay.
 */
export const MARK_REPASS_MIN_AGE_MS = 60 * MINUTE;

/** A tile not visited for this long counts as new again and pays the detour bonus. */
export const TILE_NEW_AGAIN_AFTER_MS = 30 * DAY;

/**
 * No marks (and no tile rewards) within this distance of where a walk
 * starts or ends, or of any recent walk's start, so the map never shows
 * where anyone lives. About a block or two.
 */
export const PRIVACY_RADIUS_M = 200;

/** How long past walk starts are remembered as privacy zones. */
export const PRIVACY_ZONE_MEMORY_MS = 90 * DAY;

/**
 * Above this speed a stretch of the walk does not count: no distance, no
 * tiles, no rewards. Brisk jogging with a dog tops out around 12-14 km/h;
 * this stops people driving or cycling the route.
 */
export const MAX_COUNTED_SPEED_KMH = 15;

/** GPS fixes less accurate than this are ignored entirely. */
export const MAX_FIX_ACCURACY_M = 50;

/**
 * Two fixes closer in time than this are not used to judge speed on their
 * own (GPS jitter over a second or two looks like sprinting).
 */
export const MIN_SPEED_SAMPLE_MS = 3 * 1000;

/**
 * Gaps longer than this between fixes (phone lost signal, OS paused
 * updates) are not filled in with the tiles in between: we don't know
 * which way the dog went.
 */
export const MAX_GAP_FILL_M = 400;

/** A walk earns its base bones once it lasts this long or covers this far. */
export const QUALIFYING_WALK_MS = 5 * MINUTE;
export const QUALIFYING_WALK_M = 300;

/** Bones for any qualifying walk, whatever its length. */
export const BONES_PER_WALK = 10;

/**
 * Extra bones for the first qualifying walk of the day, whatever its length.
 * SUGGESTED in the brief but not yet confirmed by Mateo: set to 0 to turn
 * it off.
 */
export const BONES_FIRST_WALK_OF_DAY = 15;

/** Bones for each of your own marks you pass again (once per tile per walk). */
export const BONES_PER_MARK_PASSED = 2;

/** Bones for each tile that is new (never visited, or not for a month). */
export const BONES_PER_NEW_TILE = 5;

/** Every this many new tiles explored earns one rare item. Progress carries over between walks. */
export const NEW_TILES_PER_RARE_ITEM = 8;

/** At most this many rare items from exploring in a single walk, so they stay rare. */
export const MAX_RARE_ITEMS_PER_WALK = 2;

/** GPS movement smaller than this is treated as standing still (jitter). */
export const MIN_MOVE_M = 8;

/**
 * A walk with no movement for this long was almost certainly forgotten
 * (End never pressed): it ends itself, as of the last time the dog moved,
 * so tracking doesn't run all day.
 */
export const AUTO_END_AFTER_STILL_MS = 45 * MINUTE;

/** Minimum time between two buzzes, so a dense street does not buzz nonstop. */
export const MIN_BUZZ_INTERVAL_MS = 20 * 1000;

/**
 * Bones for a sniff (passing a friend's mark), paid to both dogs once the
 * server has checked it. The server also caps sniffs per day.
 */
export const BONES_PER_SNIFF = 3;

/** The server only takes sniffs this recent, so older unsent ones are dropped. */
export const SNIFF_SEND_WITHIN_MS = 2 * DAY;
