/**
 * Emoji placeholders for the mock mini-games, plus the dog's ear and tail style options. Den
 * item, outfit and rare-find art is one PNG per item, listed in
 * lib/art/images.ts; the dog avatar is drawn in components/DogAvatar.tsx.
 */

export type EarStyle = 'floppy' | 'perked' | 'cropped';
export type TailStyle = 'curly' | 'straight' | 'fluffy';

export const earStyleOptions: EarStyle[] = ['floppy', 'perked', 'cropped'];
export const tailStyleOptions: TailStyle[] = ['curly', 'straight', 'fluffy'];

/** Mini-game glyphs (the Play tab is still mock). */
export const miniGameAssetGlyphs: Record<string, string> = {
  fetch: '🎾',
  frisbee: '🥏',
  agility: '🏃',
  hideseek: '🙈',
};
