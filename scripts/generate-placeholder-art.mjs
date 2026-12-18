#!/usr/bin/env node
/**
 * Draws Territory's placeholder art in code (SVG) and saves each piece as
 * its own PNG, named in lowercase with dashes:
 *
 *   assets/items/<item-id>.png   rare items (ids from lib/game/rareItems.ts)
 *   assets/map/<name>.png        map and walk pieces (marks, new-tile star…)
 *   assets/den/<item-id>.png     den items (ids from lib/den/catalogue.ts)
 *   assets/den/scene/<name>.png  the doghouse and shelf plank
 *   assets/outfits/<item-id>.png outfits, as layers over the dog avatar
 *
 * It also writes lib/art/images.ts, the list React Native needs to load
 * them (it can only load images named in a static require).
 *
 * Real art (GPT Image, see the "Territory art prompt" doc) replaces these
 * files one for one, same names and sizes: nothing else needs to change.
 * Re-run with `npm run art` after adding an item. Needs Playwright's
 * Chromium (preinstalled in the cloud build box; `npx playwright install
 * chromium` elsewhere).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { denArt, sceneArt } from './art/den.mjs';
import { outfitArt } from './art/outfits.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const outline = '#3b2a1a';

/** 256x256 rounded "sticker" behind each item so they read as collectibles. */
function sticker(bg, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <circle cx="128" cy="128" r="118" fill="${bg}" stroke="${outline}" stroke-width="8"/>
  ${body}
</svg>`;
}

const bone = (fill) => `
  <g stroke="${outline}" stroke-width="8" fill="${fill}" stroke-linejoin="round">
    <circle cx="72" cy="98" r="24"/><circle cx="72" cy="158" r="24"/>
    <circle cx="184" cy="98" r="24"/><circle cx="184" cy="158" r="24"/>
    <rect x="72" y="104" width="112" height="48" rx="12"/>
  </g>
  <rect x="70" y="108" width="116" height="40" fill="${fill}"/>`;

const star = (cx, cy, r, fill) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${outline}" stroke-width="7" stroke-linejoin="round"/>`;
};

const paw = (fill, scale = 1) => `
  <g transform="translate(128 128) scale(${scale}) translate(-128 -128)" fill="${fill}" stroke="${outline}" stroke-width="7">
    <ellipse cx="128" cy="160" rx="44" ry="36"/>
    <ellipse cx="78" cy="112" rx="18" ry="24"/><ellipse cx="108" cy="82" rx="18" ry="24"/>
    <ellipse cx="148" cy="82" rx="18" ry="24"/><ellipse cx="178" cy="112" rx="18" ry="24"/>
  </g>`;

const items = {
  'items/golden-bone': sticker('#fff3c4', bone('#f5b301')),
  'items/crystal-collar': sticker(
    '#e3f4ff',
    `<ellipse cx="128" cy="128" rx="78" ry="60" fill="none" stroke="${outline}" stroke-width="26"/>
     <ellipse cx="128" cy="128" rx="78" ry="60" fill="none" stroke="#8fd3ff" stroke-width="14"/>
     <polygon points="128,170 104,196 128,226 152,196" fill="#c9a7ff" stroke="${outline}" stroke-width="7" stroke-linejoin="round"/>`,
  ),
  'items/star-bandana': sticker(
    '#ffe1e1',
    `<polygon points="40,84 216,84 128,212" fill="#e8484f" stroke="${outline}" stroke-width="8" stroke-linejoin="round"/>
     ${star(128, 124, 30, '#ffe066')}`,
  ),
  'items/moon-frisbee': sticker(
    '#2c2f6b',
    `<ellipse cx="128" cy="140" rx="92" ry="52" fill="#b9c3ff" stroke="${outline}" stroke-width="8"/>
     <ellipse cx="128" cy="132" rx="62" ry="30" fill="#dfe4ff" stroke="${outline}" stroke-width="6"/>
     <path d="M150 60 a34 34 0 1 0 22 54 a28 28 0 1 1 -22 -54z" fill="#ffe066" stroke="${outline}" stroke-width="6"/>`,
  ),
  'items/royal-cushion': sticker(
    '#f3e3ff',
    `<rect x="48" y="104" width="160" height="96" rx="28" fill="#8e44ad" stroke="${outline}" stroke-width="8"/>
     <circle cx="56" cy="200" r="10" fill="#f5b301" stroke="${outline}" stroke-width="5"/>
     <circle cx="200" cy="200" r="10" fill="#f5b301" stroke="${outline}" stroke-width="5"/>
     <path d="M88 100 l14 -40 l26 26 l26 -26 l14 40z" fill="#f5b301" stroke="${outline}" stroke-width="7" stroke-linejoin="round"/>`,
  ),
  'items/rainbow-ball': sticker(
    '#ffffff',
    `<clipPath id="b"><circle cx="128" cy="128" r="76"/></clipPath>
     <g clip-path="url(#b)">
       <rect x="40" y="40" width="176" height="36" fill="#e8484f"/><rect x="40" y="76" width="176" height="30" fill="#ff9f1c"/>
       <rect x="40" y="106" width="176" height="30" fill="#ffe066"/><rect x="40" y="136" width="176" height="30" fill="#4cc38a"/>
       <rect x="40" y="166" width="176" height="50" fill="#4c8dff"/>
     </g>
     <circle cx="128" cy="128" r="76" fill="none" stroke="${outline}" stroke-width="8"/>`,
  ),

  // Map pieces. Drawn at 128px and shown small on the map.
  'map/mark-paw': `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 256 256">${paw('#ff7a45', 1.05)}</svg>`,
  'map/mark-passed': `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 256 256">
    <circle cx="128" cy="128" r="116" fill="#ffd166" stroke="${outline}" stroke-width="10"/>${paw('#ff7a45', 0.8)}</svg>`,
  'map/new-tile-star': `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 256 256">${star(128, 134, 112, '#ffe066')}</svg>`,
  'map/walk-start': `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 256 256">
    <circle cx="128" cy="128" r="104" fill="#4cc38a" stroke="${outline}" stroke-width="14"/>
    <circle cx="128" cy="128" r="40" fill="#ffffff"/></svg>`,
  'map/dog-marker': `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 256 256">
    <circle cx="128" cy="128" r="112" fill="#ffffff" stroke="${outline}" stroke-width="12"/>
    <ellipse cx="128" cy="142" rx="60" ry="54" fill="#c98b55" stroke="${outline}" stroke-width="8"/>
    <ellipse cx="74" cy="104" rx="22" ry="40" fill="#8a5a33" stroke="${outline}" stroke-width="8" transform="rotate(20 74 104)"/>
    <ellipse cx="182" cy="104" rx="22" ry="40" fill="#8a5a33" stroke="${outline}" stroke-width="8" transform="rotate(-20 182 104)"/>
    <circle cx="106" cy="132" r="8" fill="${outline}"/><circle cx="150" cy="132" r="8" fill="${outline}"/>
    <ellipse cx="128" cy="162" rx="14" ry="10" fill="${outline}"/></svg>`,
  'map/bone-icon': `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 256 256">${bone('#fff8e7')}</svg>`,
};

for (const [id, svg] of Object.entries(denArt)) items[`den/${id}`] = svg;
for (const [id, svg] of Object.entries(sceneArt)) items[`den/scene/${id}`] = svg;
for (const [id, svg] of Object.entries(outfitArt)) items[`outfits/${id}`] = svg;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, svg] of Object.entries(items)) {
  const width = Number(/width="(\d+)"/.exec(svg)[1]);
  const height = Number(/height="(\d+)"/.exec(svg)[1]);
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg}</body></html>`,
  );
  const png = await page.locator('svg').screenshot({ omitBackground: true });
  const file = join(root, 'assets', `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png);
  console.log('wrote', `assets/${name}.png`);
}
await browser.close();

// lib/art/images.ts: one static require per file, grouped by folder.
const group = (prefix) =>
  Object.keys(items)
    .filter((name) => name.startsWith(prefix) && !name.slice(prefix.length).includes('/'))
    .map((name) => `  '${name.slice(prefix.length)}': require('../../assets/${name}.png'),`)
    .join('\n');
const registry = `// Generated by scripts/generate-placeholder-art.mjs (npm run art). Do not edit.
// To change a picture, replace its PNG (same name) — this list stays the same.
import type { ImageSourcePropType } from 'react-native';

type Images = Record<string, ImageSourcePropType>;

/** Rare finds as collectible stickers: assets/items/. */
export const itemImages: Images = {
${group('items/')}
};

/** Den items: assets/den/. */
export const denImages: Images = {
${group('den/')}
};

/** Fixed den scene parts: assets/den/scene/. */
export const sceneImages: Images = {
${group('den/scene/')}
};

/** Outfit layers over the dog avatar: assets/outfits/. */
export const outfitImages: Images = {
${group('outfits/')}
};

/** Map pieces: assets/map/. */
export const mapImages: Images = {
${group('map/')}
};
`;
mkdirSync(join(root, 'lib/art'), { recursive: true });
writeFileSync(join(root, 'lib/art/images.ts'), registry);
console.log('wrote lib/art/images.ts');
