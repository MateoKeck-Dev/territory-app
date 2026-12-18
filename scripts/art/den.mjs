/**
 * Placeholder art for den items and the den scene, drawn in SVG.
 * One cell of the den grid is 128px, so a 2x1 item is 256x128.
 * Items stand on the bottom edge of their box (floor and shelf) or hang
 * centred in it (wall).
 */
export const O = '#3b2a1a'; // outline
const S = `stroke="${O}" stroke-width="6" stroke-linejoin="round"`;

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 128}" height="${h * 128}" viewBox="0 0 ${w * 128} ${h * 128}">${body}</svg>`;

const boneShape = (cx, cy, len, r, fill) => `
  <g ${S} fill="${fill}">
    <circle cx="${cx - len / 2}" cy="${cy - r * 0.7}" r="${r}"/><circle cx="${cx - len / 2}" cy="${cy + r * 0.7}" r="${r}"/>
    <circle cx="${cx + len / 2}" cy="${cy - r * 0.7}" r="${r}"/><circle cx="${cx + len / 2}" cy="${cy + r * 0.7}" r="${r}"/>
    <rect x="${cx - len / 2}" y="${cy - r}" width="${len}" height="${r * 2}" rx="${r / 2}"/>
  </g>
  <rect x="${cx - len / 2 - 2}" y="${cy - r + 3}" width="${len + 4}" height="${r * 2 - 6}" fill="${fill}"/>`;

const star = (cx, cy, r, fill) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" ${S}/>`;
};

const paw = (cx, cy, s, fill) => `
  <g fill="${fill}">
    <ellipse cx="${cx}" cy="${cy + 6 * s}" rx="${10 * s}" ry="${8 * s}"/>
    <circle cx="${cx - 11 * s}" cy="${cy - 5 * s}" r="${4.5 * s}"/><circle cx="${cx - 4 * s}" cy="${cy - 11 * s}" r="${4.5 * s}"/>
    <circle cx="${cx + 4 * s}" cy="${cy - 11 * s}" r="${4.5 * s}"/><circle cx="${cx + 11 * s}" cy="${cy - 5 * s}" r="${4.5 * s}"/>
  </g>`;

export const denArt = {
  // Floor
  'dog-bed': svg(2, 1, `
    <ellipse cx="128" cy="92" rx="118" ry="30" fill="#c0392b" ${S}/>
    <ellipse cx="128" cy="84" rx="92" ry="18" fill="#f5d7a1" ${S}/>`),
  'food-bowl': svg(1, 1, `
    <ellipse cx="64" cy="82" rx="44" ry="12" fill="#c98b55"/>
    <path d="M16 82 h96 l-12 34 h-72z" fill="#e8484f" ${S}/>
    <ellipse cx="64" cy="82" rx="48" ry="10" fill="#e8484f" ${S}/>`),
  'water-bowl': svg(1, 1, `
    <path d="M16 82 h96 l-12 34 h-72z" fill="#4c8dff" ${S}/>
    <ellipse cx="64" cy="82" rx="48" ry="10" fill="#9fd4ff" ${S}/>`),
  'tennis-ball': svg(1, 1, `
    <circle cx="64" cy="88" r="30" fill="#d4e157" ${S}/>
    <path d="M38 72 q26 16 0 34 M90 72 q-26 16 0 34" fill="none" stroke="#fff" stroke-width="5"/>`),
  'toy-box': svg(1, 1, `
    <rect x="14" y="54" width="100" height="66" rx="6" fill="#4cc38a" ${S}/>
    <rect x="8" y="44" width="112" height="18" rx="5" fill="#2e9d6a" ${S}/>
    <circle cx="64" cy="40" r="12" fill="#ffd166" ${S}/>`),
  'potted-plant': svg(1, 1, `
    <path d="M40 84 h48 l-6 36 h-36z" fill="#d9743a" ${S}/>
    <ellipse cx="46" cy="52" rx="14" ry="30" fill="#4cc38a" ${S} transform="rotate(-25 46 52)"/>
    <ellipse cx="82" cy="52" rx="14" ry="30" fill="#4cc38a" ${S} transform="rotate(25 82 52)"/>
    <ellipse cx="64" cy="40" rx="14" ry="34" fill="#5bd69a" ${S}/>`),
  'welcome-mat': svg(2, 1, `
    <rect x="16" y="88" width="224" height="32" rx="8" fill="#a1887f" ${S}/>
    ${paw(80, 104, 1, '#6d4c41')}${paw(176, 104, 1, '#6d4c41')}`),
  armchair: svg(2, 1, `
    <rect x="40" y="14" width="176" height="70" rx="22" fill="#7e57c2" ${S}/>
    <rect x="16" y="52" width="48" height="66" rx="14" fill="#9575cd" ${S}/>
    <rect x="192" y="52" width="48" height="66" rx="14" fill="#9575cd" ${S}/>
    <rect x="56" y="70" width="144" height="40" rx="10" fill="#b39ddb" ${S}/>`),
  'floor-lamp': svg(1, 1, `
    <rect x="60" y="34" width="8" height="80" fill="${O}"/>
    <ellipse cx="64" cy="118" rx="26" ry="6" fill="${O}"/>
    <path d="M36 40 l12 -34 h32 l12 34z" fill="#ffe066" ${S}/>`),
  'gold-fire-hydrant': svg(1, 1, `
    <rect x="40" y="40" width="48" height="76" rx="10" fill="#f5b301" ${S}/>
    <rect x="24" y="60" width="80" height="18" rx="8" fill="#f5b301" ${S}/>
    <path d="M38 40 q26 -34 52 0z" fill="#ffd54f" ${S}/>
    <rect x="32" y="110" width="64" height="12" rx="4" fill="#c79100" ${S}/>`),
  'treasure-chest': svg(1, 1, `
    <rect x="12" y="62" width="104" height="58" rx="6" fill="#8d5524" ${S}/>
    <path d="M12 62 q52 -46 104 0z" fill="#a0652e" ${S}/>
    <rect x="56" y="54" width="16" height="22" rx="3" fill="#f5b301" ${S}/>
    ${star(100, 40, 10, '#ffe066')}`),
  'royal-cushion': svg(1, 1, `
    <rect x="10" y="74" width="108" height="46" rx="16" fill="#8e44ad" ${S}/>
    <circle cx="16" cy="118" r="7" fill="#f5b301" ${S}/><circle cx="112" cy="118" r="7" fill="#f5b301" ${S}/>
    <path d="M44 72 l8 -26 l12 14 l12 -14 l8 26z" fill="#f5b301" ${S}/>`),
  'rainbow-ball': svg(1, 1, `
    <clipPath id="rb"><circle cx="64" cy="86" r="34"/></clipPath>
    <g clip-path="url(#rb)">
      <rect x="20" y="50" width="88" height="14" fill="#e8484f"/><rect x="20" y="64" width="88" height="14" fill="#ff9f1c"/>
      <rect x="20" y="78" width="88" height="14" fill="#ffe066"/><rect x="20" y="92" width="88" height="14" fill="#4cc38a"/>
      <rect x="20" y="106" width="88" height="16" fill="#4c8dff"/>
    </g>
    <circle cx="64" cy="86" r="34" fill="none" ${S}/>`),
  // Wall
  window: svg(2, 2, `
    <rect x="24" y="24" width="208" height="200" rx="10" fill="#bde3ff" ${S}/>
    <circle cx="180" cy="70" r="22" fill="#ffe066"/>
    <path d="M24 180 q60 -40 120 0 q50 -30 88 -6 v50 h-208z" fill="#7ccf8a"/>
    <path d="M128 24 v200 M24 124 h208" stroke="#fff" stroke-width="12"/>
    <rect x="24" y="24" width="208" height="200" rx="10" fill="none" ${S}/>
    <rect x="12" y="220" width="232" height="16" rx="6" fill="#e0c9a6" ${S}/>`),
  'paw-print-frame': svg(1, 1, `
    <rect x="18" y="18" width="92" height="92" rx="6" fill="#fff8e7" stroke="#8d5524" stroke-width="12"/>
    ${paw(64, 66, 2, '#ff7a45')}`),
  'bone-clock': svg(1, 1, `
    ${boneShape(64, 64, 64, 22, '#fff8e7')}
    <circle cx="64" cy="64" r="18" fill="#fff" ${S}/>
    <path d="M64 64 v-12 M64 64 h9" stroke="${O}" stroke-width="5" stroke-linecap="round"/>`),
  bunting: svg(2, 1, `
    <path d="M8 30 q120 40 240 0" fill="none" stroke="${O}" stroke-width="5"/>
    ${[0, 1, 2, 3, 4]
      .map((i) => {
        const x = 24 + i * 48;
        const y = 30 + Math.sin((i + 0.5) / 5 * Math.PI) * 20;
        const fill = ['#e8484f', '#ffe066', '#4c8dff', '#4cc38a', '#ff9f1c'][i];
        return `<polygon points="${x - 18},${y} ${x + 18},${y} ${x},${y + 44}" fill="${fill}" ${S}/>`;
      })
      .join('')}`),
  'leash-hook': svg(1, 1, `
    <rect x="34" y="20" width="60" height="18" rx="6" fill="#8d5524" ${S}/>
    <path d="M64 38 v8 q-16 0 -16 16" fill="none" stroke="${O}" stroke-width="6"/>
    <path d="M48 62 q-6 40 20 56" fill="none" stroke="#e8484f" stroke-width="10" stroke-linecap="round"/>`),
  'map-poster': svg(2, 1, `
    <rect x="16" y="12" width="224" height="104" rx="4" fill="#fff3c4" ${S}/>
    <path d="M30 90 q40 -40 80 -10 t90 -30" fill="none" stroke="#ff7a45" stroke-width="6" stroke-dasharray="10 8"/>
    ${star(200, 48, 14, '#ffe066')}
    <circle cx="36" cy="92" r="8" fill="#4cc38a" ${S}/>`),
  'neon-bone-sign': svg(2, 1, `
    <rect x="12" y="14" width="232" height="100" rx="18" fill="#2c2f6b" ${S}/>
    ${boneShape(128, 64, 120, 20, 'none')}
    <g fill="none" stroke="#ff4fd8" stroke-width="7">
      <circle cx="68" cy="50" r="18"/><circle cx="68" cy="78" r="18"/><circle cx="188" cy="50" r="18"/><circle cx="188" cy="78" r="18"/>
      <path d="M78 46 h100 M78 82 h100"/>
    </g>`),
  'disco-ball': svg(1, 1, `
    <path d="M64 0 v30" stroke="${O}" stroke-width="4"/>
    <circle cx="64" cy="70" r="40" fill="#cfd8dc" ${S}/>
    <path d="M24 70 h80 M64 30 v80 M32 50 h64 M32 90 h64 M44 36 q-14 34 0 68 M84 36 q14 34 0 68" stroke="#90a4ae" stroke-width="3" fill="none"/>
    ${star(92, 48, 9, '#fff')}`),
  'moon-frisbee': svg(1, 1, `
    <ellipse cx="64" cy="64" rx="48" ry="30" fill="#b9c3ff" ${S}/>
    <ellipse cx="64" cy="58" rx="30" ry="16" fill="#dfe4ff" ${S}/>
    <path d="M72 44 a14 14 0 1 0 10 22 a11 11 0 1 1 -10 -22z" fill="#ffe066" stroke="${O}" stroke-width="3"/>`),
  // Shelf
  'trophy-cup': svg(1, 1, `
    <path d="M36 34 h56 v18 q0 30 -28 34 q-28 -4 -28 -34z" fill="#f5b301" ${S}/>
    <path d="M36 42 h-14 q0 22 18 24 M92 42 h14 q0 22 -18 24" fill="none" stroke="${O}" stroke-width="6"/>
    <rect x="56" y="86" width="16" height="16" fill="#f5b301" ${S}/>
    <rect x="40" y="102" width="48" height="18" rx="4" fill="#8d5524" ${S}/>`),
  'toy-duck': svg(1, 1, `
    <ellipse cx="60" cy="98" rx="40" ry="22" fill="#ffe066" ${S}/>
    <circle cx="80" cy="62" r="20" fill="#ffe066" ${S}/>
    <path d="M98 62 l18 4 l-18 6z" fill="#ff9f1c" ${S}/>
    <circle cx="84" cy="58" r="4" fill="${O}"/>`),
  'book-stack': svg(1, 1, `
    <rect x="18" y="94" width="92" height="26" rx="3" fill="#4c8dff" ${S}/>
    <rect x="26" y="70" width="80" height="24" rx="3" fill="#e8484f" ${S}/>
    <rect x="22" y="48" width="84" height="22" rx="3" fill="#4cc38a" ${S}/>`),
  'small-cactus': svg(1, 1, `
    <path d="M38 92 h52 l-6 28 h-40z" fill="#d9743a" ${S}/>
    <rect x="50" y="34" width="28" height="60" rx="14" fill="#4cc38a" ${S}/>
    <path d="M50 66 h-12 v-18" fill="none" stroke="${O}" stroke-width="12" stroke-linecap="round"/>
    <path d="M50 66 h-12 v-18" fill="none" stroke="#4cc38a" stroke-width="6" stroke-linecap="round"/>`),
  candle: svg(1, 1, `
    <rect x="44" y="56" width="40" height="64" rx="6" fill="#fff8e7" ${S}/>
    <path d="M64 56 v-8" stroke="${O}" stroke-width="4"/>
    <path d="M64 18 q14 16 0 28 q-14 -12 0 -28z" fill="#ff9f1c" ${S}/>`),
  'snow-globe': svg(1, 1, `
    <circle cx="64" cy="62" r="40" fill="#e3f4ff" ${S}/>
    <path d="M44 80 l20 -34 l20 34z" fill="#4cc38a"/>
    <circle cx="44" cy="44" r="3" fill="#fff"/><circle cx="82" cy="52" r="3" fill="#fff"/><circle cx="60" cy="36" r="3" fill="#fff"/>
    <rect x="30" y="98" width="68" height="22" rx="6" fill="#8d5524" ${S}/>`),
  'crystal-geode': svg(1, 1, `
    <ellipse cx="64" cy="94" rx="46" ry="26" fill="#8d6e63" ${S}/>
    <polygon points="40,96 50,52 60,96" fill="#c9a7ff" ${S}/>
    <polygon points="56,96 68,36 80,96" fill="#b388ff" ${S}/>
    <polygon points="74,96 84,58 92,96" fill="#e1bee7" ${S}/>`),
  'golden-bone': svg(1, 1, `${boneShape(64, 96, 56, 14, '#f5b301')}${star(98, 52, 10, '#fff8c4')}`),
};

/** Fixed parts of the den scene. */
export const sceneArt = {
  // 3 cells wide, 4 tall: rises from floor row 1 up to wall row 1.
  doghouse: svg(3, 4, `
    <rect x="40" y="200" width="304" height="300" fill="#d9743a" ${S}/>
    <path d="M20 214 L192 40 L364 214z" fill="#c0392b" ${S}/>
    <path d="M128 500 v-140 q64 -80 128 0 v140z" fill="#3b2a1a"/>
    ${[240, 300, 360, 420].map((y) => `<path d="M40 ${y} h304" stroke="#b55d2c" stroke-width="4"/>`).join('')}
    ${boneShape(192, 150, 70, 14, '#fff8e7')}
    <rect x="40" y="200" width="304" height="300" fill="none" ${S}/>`),
  // A plank for 3 slots, one cell high (item sits above, plank at the bottom).
  shelf: svg(3, 1, `
    <rect x="4" y="112" width="376" height="14" rx="3" fill="#a1652e" ${S}/>
    <path d="M40 124 l14 0 l-14 0z" stroke="${O}"/>
    <rect x="30" y="122" width="10" height="6" fill="#6d4c41"/><rect x="344" y="122" width="10" height="6" fill="#6d4c41"/>`),
};
