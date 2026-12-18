/// <reference types="node" />
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { CATALOGUE } from '../catalogue';
import { RARE_ITEMS } from '../../game/rareItems';

const root = join(__dirname, '../../..');

describe('art files', () => {
  it('every den item and outfit has its own image named after its id', () => {
    for (const item of CATALOGUE) {
      const file = item.kind === 'den' ? `assets/den/${item.id}.png` : `assets/outfits/${item.id}.png`;
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });

  it('every rare find also has its sticker', () => {
    for (const r of RARE_ITEMS) expect(existsSync(join(root, `assets/items/${r.id}.png`)), r.id).toBe(true);
  });

  it('the den scene pieces exist', () => {
    for (const f of ['doghouse', 'shelf']) expect(existsSync(join(root, `assets/den/scene/${f}.png`))).toBe(true);
  });
});
