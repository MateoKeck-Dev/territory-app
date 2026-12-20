/**
 * Placeholder outfit art. Each outfit is a 256x256 transparent layer
 * drawn over the dog avatar (components/DogAvatar.tsx), which uses the
 * same frame:
 *   head   circle centre (128, 92), radius 61
 *   eyes   (105, 87) and (151, 87)
 *   neck   around y = 150
 *   body   rounded box x 69..187, y 133..243
 */
const O = '#3b2a1a';
const S = `stroke="${O}" stroke-width="6" stroke-linejoin="round"`;
const layer = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">${body}</svg>`;

const star = (cx, cy, r, fill) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${O}" stroke-width="4" stroke-linejoin="round"/>`;
};

const bodyCoat = (fill, extra = '') => `
  <path d="M66 150 q62 -26 124 0 v70 q0 24 -24 24 h-76 q-24 0 -24 -24z" fill="${fill}" ${S}/>${extra}`;

export const outfitArt = {
  // Head
  'party-hat': layer(`
    <polygon points="96,46 160,46 136,2" fill="#ff4fd8" ${S}/>
    <circle cx="112" cy="30" r="5" fill="#ffe066"/><circle cx="138" cy="20" r="5" fill="#4c8dff"/><circle cx="146" cy="38" r="5" fill="#4cc38a"/>
    <circle cx="136" cy="4" r="8" fill="#ffe066" ${S}/>`),
  'red-beanie': layer(`
    <path d="M66 66 q62 -76 124 0z" fill="#e8484f" ${S}/>
    <rect x="62" y="58" width="132" height="20" rx="10" fill="#c0392b" ${S}/>
    <circle cx="128" cy="16" r="12" fill="#fff" ${S}/>`),
  'flower-crown': layer(`
    <path d="M70 58 q58 -28 116 0" fill="none" stroke="#4cc38a" stroke-width="8"/>
    ${[[76, 56, '#ff7a45'], [102, 42, '#ffe066'], [128, 38, '#ff4fd8'], [154, 42, '#4c8dff'], [180, 56, '#ffe066']]
      .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="11" fill="${c}" ${S}/><circle cx="${x}" cy="${y}" r="4" fill="#fff8e7"/>`)
      .join('')}`),
  'cowboy-hat': layer(`
    <path d="M92 52 q0 -46 36 -46 q36 0 36 46z" fill="#a0652e" ${S}/>
    <rect x="92" y="38" width="72" height="12" fill="#5d4037"/>
    <ellipse cx="128" cy="54" rx="96" ry="16" fill="#8d5524" ${S}/>`),
  'paper-crown': layer(`
    <polygon points="78,60 78,18 100,40 128,8 156,40 178,18 178,60" fill="#ffe066" ${S}/>
    <circle cx="128" cy="44" r="7" fill="#e8484f" ${S}/>`),
  // Face
  'cool-sunglasses': layer(`
    <rect x="82" y="74" width="40" height="26" rx="8" fill="#212121" ${S}/>
    <rect x="134" y="74" width="40" height="26" rx="8" fill="#212121" ${S}/>
    <path d="M122 84 h12 M82 82 l-14 -6 M174 82 l14 -6" stroke="${O}" stroke-width="6"/>
    <path d="M90 80 l10 0" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`),
  'round-glasses': layer(`
    <circle cx="105" cy="87" r="17" fill="rgba(255,255,255,0.25)" stroke="${O}" stroke-width="6"/>
    <circle cx="151" cy="87" r="17" fill="rgba(255,255,255,0.25)" stroke="${O}" stroke-width="6"/>
    <path d="M122 85 h12" stroke="${O}" stroke-width="6"/>`),
  // Neck
  'bow-tie': layer(`
    <polygon points="128,156 96,140 96,172" fill="#e8484f" ${S}/>
    <polygon points="128,156 160,140 160,172" fill="#e8484f" ${S}/>
    <circle cx="128" cy="156" r="9" fill="#c0392b" ${S}/>`),
  'blue-bandana': layer(`
    <polygon points="78,146 178,146 128,206" fill="#4c8dff" ${S}/>
    <circle cx="112" cy="162" r="4" fill="#fff"/><circle cx="140" cy="164" r="4" fill="#fff"/><circle cx="128" cy="184" r="4" fill="#fff"/>`),
  'striped-scarf': layer(`
    <rect x="72" y="140" width="112" height="24" rx="12" fill="#ff9f1c" ${S}/>
    <rect x="150" y="150" width="24" height="60" rx="6" fill="#ff9f1c" ${S}/>
    <path d="M96 142 v20 M120 142 v20 M144 142 v20 M152 174 h20 M152 194 h20" stroke="#e8484f" stroke-width="8"/>`),
  'crystal-collar': layer(`
    <path d="M76 148 q52 22 104 0" fill="none" stroke="${O}" stroke-width="16" stroke-linecap="round"/>
    <path d="M76 148 q52 22 104 0" fill="none" stroke="#8fd3ff" stroke-width="8" stroke-linecap="round"/>
    <polygon points="128,160 116,174 128,192 140,174" fill="#c9a7ff" ${S}/>`),
  'star-bandana': layer(`
    <polygon points="78,146 178,146 128,206" fill="#e8484f" ${S}/>
    ${star(128, 166, 14, '#ffe066')}`),
  // Body
  'green-hoodie': layer(bodyCoat('#4cc38a', `
    <rect x="100" y="196" width="56" height="26" rx="8" fill="#3aa876" ${S}/>
    <path d="M118 152 v18 M138 152 v18" stroke="#fff" stroke-width="4"/>`)),
  'yellow-raincoat': layer(bodyCoat('#ffd166', `
    <path d="M128 140 v104" stroke="${O}" stroke-width="4"/>
    <circle cx="118" cy="170" r="5" fill="${O}"/><circle cx="118" cy="200" r="5" fill="${O}"/><circle cx="118" cy="230" r="5" fill="${O}"/>`)),
  'holiday-sweater': layer(bodyCoat('#c0392b', `
    <path d="M70 190 l12 -12 l12 12 l12 -12 l12 12 l12 -12 l12 12 l12 -12 l12 12 l12 -12 l10 10" fill="none" stroke="#fff" stroke-width="5"/>
    ${star(128, 216, 12, '#ffe066')}`)),
  'superhero-cape': layer(`
    <path d="M70 144 q-28 50 -30 104 h176 q-2 -54 -30 -104z" fill="#e8484f" ${S}/>
    <path d="M70 144 q58 22 116 0" fill="none" stroke="#c0392b" stroke-width="10"/>
    <circle cx="128" cy="156" r="10" fill="#ffe066" ${S}/>`),
  'astronaut-suit': layer(bodyCoat('#eceff1', `
    <rect x="104" y="172" width="48" height="34" rx="6" fill="#90a4ae" ${S}/>
    <circle cx="116" cy="189" r="5" fill="#e8484f"/><circle cx="140" cy="189" r="5" fill="#4cc38a"/>
    <path d="M60 148 q68 -30 136 0" fill="none" stroke="#b0bec5" stroke-width="12"/>`)),
};
