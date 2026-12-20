/**
 * Emoji placeholders for the screens that are still mock (mini-games and
 * the onboarding gift), plus the dog's ear and tail style options. Den
 * item, outfit and rare-find art is one PNG per item, listed in
 * lib/art/images.ts; the dog avatar is drawn in components/DogAvatar.tsx.
 */

export type EarStyle = 'floppy' | 'perked' | 'cropped';
export type TailStyle = 'curly' | 'straight' | 'fluffy';

export const earStyleOptions: EarStyle[] = ['floppy', 'perked', 'cropped'];
export const tailStyleOptions: TailStyle[] = ['curly', 'straight', 'fluffy'];

/**
 * Found-item / catalogue / mini-game glyphs. Keyed by each item's stable
 * id (see mocks/items.ts, mocks/catalogue.ts, mocks/miniGames.ts, which
 * import from here rather than inlining emoji themselves) so every visual
 * still funnels through this one file even though these don't need
 * layering the way the dog avatar does.
 */
export const itemAssetGlyphs: Record<string, string> = {
  'item-1': '🌲',
  'item-2': '🎾',
  'item-3': '🟫',
  'item-4': '💎',
  'item-5': '✨',
  'item-6': '🎃',
  'item-7': '🌰',
  'item-8': '🦴',
  'drop-pinecone': '🌲',
  'drop-acorn': '🌰',
  'drop-stick': '🪵',
  'drop-feather': '🪶',
  'drop-fairy-lights': '✨',
  'drop-cosy-rug': '🟫',
  'drop-lucky-clover': '🍀',
  'drop-shiny-pebble': '💎',
  'drop-golden-bone': '🦴',
  'drop-pumpkin': '🎃',
};

export const catalogueAssetGlyphs: Record<string, string> = {
  'cat-1': '🧶',
  'cat-2': '🪔',
  'cat-3': '🛋️',
  'cat-4': '☕',
  'cat-5': '🚀',
  'cat-6': '🌌',
  'cat-7': '🤖',
  'cat-8': '🎃',
  'cat-9': '🕸️',
  'cat-10': '🦇',
  'cat-11': '🎄',
  'cat-12': '🧦',
  'cat-13': '❄️',
};

export const miniGameAssetGlyphs: Record<string, string> = {
  fetch: '🎾',
  frisbee: '🥏',
  agility: '🏃',
  hideseek: '🙈',
};
