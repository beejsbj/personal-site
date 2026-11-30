// Sand and gypsum: the texture layer of a procedural pattern engine Burooj built
// (October 2026).
// textureDefs and textureOverlay are copied as written; each swatch is its own
// inline SVG, so the demo gives every swatch's ids a suffix.

/* ----------------------------------------------- seeded randomness */
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeRng(seed) {
  const r = mulberry32(xmur3(String(seed))());
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.n = () => r() * 2 - 1; // -1..1
  return r;
}
function seedWord(rng) {
  const a = ['dune', 'najd', 'sidr', 'tuwaiq', 'ghaf', 'wadi', 'reem', 'sadu', 'qasr', 'dahna', 'hijaz', 'asir', 'tihama', 'rub', 'khali', 'diriyah', 'ushaiqer', 'shaqra', 'thumama', 'hofuf'];
  const r = rng || makeRng(Date.now() + Math.random());
  return r.pick(a) + '-' + r.int(100, 999);
}

/* ----------------------------------------------- colour */
// the engine's grounds and structure colours (the rest of its palette is not used by the texture)
const P = {
  gypsum: '#EFE6D6', paleSand: '#E3D3B8', dune: '#D4B98F', limestone: '#CBBFAE',
  tuwaiq: '#A38C73', mudBrick: '#9A6A46', date: '#6A4430', umber: '#43302A', basalt: '#2F2925',
};
function hexToRgb(h) {
  h = h.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
const f1 = (n) => Math.round(n * 10) / 10;

/* ------------------------------------------------------- 6. textures */

function textureDefs(rng, u, cw) {
  const seed = rng.int(1, 999);
  // speckle tiles: deterministic flecks
  function speckTile(id, size, n, tones, dmin, dmax, op) {
    let s = `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">`;
    for (let i = 0; i < n; i++) {
      const d = dmin + rng() * (dmax - dmin);
      s += `<ellipse cx="${f1(rng() * size)}" cy="${f1(rng() * size)}" rx="${f1(d)}" ry="${f1(d * (0.6 + rng() * 0.6))}" transform="rotate(${rng.int(0, 180)} ${f1(size / 2)} ${f1(size / 2)})" fill="${rng.pick(tones)}" opacity="${f1(op * (0.5 + rng() * 0.5))}"/>`;
    }
    return s + '</pattern>';
  }
  const light = [P.gypsum, P.paleSand, '#FFFFFF'];
  const darkF = [P.umber, P.tuwaiq, P.basalt, P.date];
  const warm = [P.dune, P.tuwaiq, P.limestone];
  return `
<filter id="grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="${seed}" stitchTiles="stitch" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.27  0 0 0 0 0.2  0 0 0 0 0.16  0 0 0 0.9 -0.25"/>
</filter>
<filter id="grainLight" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="${seed + 3}" stitchTiles="stitch" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.98  0 0 0 0 0.94  0 0 0 0 0.86  0 0 0 0.8 -0.3"/>
</filter>
${speckTile('speckMarble', 160, 90, cw.onDark ? warm : darkF, 0.5, 1.9, cw.onDark ? 0.35 : 0.22)}
${speckTile('speckMarbleLight', 160, 70, light, 0.6, 2.2, cw.onDark ? 0.18 : 0.55)}
${speckTile('speckMica', 260, 14, cw.onDark ? [P.dune, P.limestone] : [P.tuwaiq, P.mudBrick, P.limestone], 1.6, 3.4, cw.onDark ? 0.3 : 0.3)}
${speckTile('speckStone', 48, 26, light.concat([P.limestone]), 0.4, 1.3, 0.5)}
${speckTile('speckBrick', 40, 22, [P.basalt, P.umber], 0.3, 0.8, 0.28)}`;
}

function textureOverlay(w, h, strength) {
  const k = strength == null ? 1 : strength;
  return `
<rect width="${w}" height="${h}" fill="url(#speckMarbleLight)" opacity="${f1(0.9 * k)}"/>
<rect width="${w}" height="${h}" fill="url(#speckMarble)" opacity="${f1(0.8 * k)}"/>
<rect width="${w}" height="${h}" fill="url(#speckMica)" opacity="${f1(Math.max(0, k - 0.6) * 0.9)}"/>
<rect width="${w}" height="${h}" filter="url(#grain)" opacity="${f1(0.22 * k)}" style="mix-blend-mode:multiply"/>
<rect width="${w}" height="${h}" filter="url(#grainLight)" opacity="${f1(0.16 * k)}" style="mix-blend-mode:screen"/>`;
}

// ---- the demo -----------------------------------------------------------------

let uid = 0;
/** One swatch: the ground, then the overlay. `only` keeps a single layer of the five. */
function swatch(w, h, ground, k, seed, only) {
  const cw = { ground, onDark: luminance(ground) < 0.45 };
  const tag = `s${uid++}`;
  // as composeBands does: the texture's stream is the seed plus ':tex'; u (26) is not read by textureDefs
  let overlay = textureOverlay(w, h, k);
  if (only) overlay = overlay.split('\n').filter((line) => line.includes(`#${only})`)).join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${only || 'finish'} on ${ground}"><defs>${textureDefs(makeRng(seed + ':tex'), 26, cw)}</defs><rect width="${w}" height="${h}" fill="${ground}"/>${overlay}</svg>`;
  // every swatch is its own inline SVG in one document, so its ids get a suffix
  return svg.replace(/id="(\w+)"/g, `id="$1-${tag}"`).replace(/url\(#(\w+)\)/g, `url(#$1-${tag})`);
}

const $ = (id) => document.getElementById(id);
const NAMES = { '#EFE6D6': 'gypsum', '#E3D3B8': 'pale sand', '#D4B98F': 'dune', '#CBBFAE': 'limestone', '#43302A': 'umber', '#2F2925': 'basalt' };
const cell = (svg, caption) => `<figure><div class="swatch">${svg}</div><figcaption>${caption}</figcaption></figure>`;
const LAYERS = [
  ['speckMarbleLight', 'light marble flecks: 70 per 160'],
  ['speckMarble', 'dark marble flecks: 90 per 160'],
  ['speckMica', 'mica: 14 per 260, past 0.6 only'],
  ['grain', 'dark grain, multiplied'],
  ['grainLight', 'light grain, screened'],
  [null, 'all five'],
];

function paint() {
  const seed = $('seed').value.trim() || 'ghaf-611';
  const k = Number($('k').value);
  const ground = $('ground').value;
  $('k-out').value = k.toFixed(2);
  uid = 0;
  $('big').innerHTML = swatch(1120, 300, ground, k, seed);
  $('big-cap').textContent = seed === 'ghaf-611' && ground === P.gypsum && Math.abs(k - 2.88) < 0.01
    ? 'Gypsum marble, the engine\'s texture-only finish: "Speckle and grain alone. For shells, boxes and the inside of a lid." One unit to one pixel.'
    : `${NAMES[ground]}, seed ${seed}, strength ${k.toFixed(2)}. One unit to one pixel.`;
  $('grounds').innerHTML = Object.keys(NAMES).map((g) => cell(swatch(180, 180, g, 1, seed), `${NAMES[g]} <code>${g}</code>`)).join('');
  $('strengths').innerHTML = [0, 0.6, 1, 1.6, 2.88].map((s) => cell(swatch(210, 210, P.dune, s, seed), `strength ${s}`)).join('');
  $('layers').innerHTML = LAYERS.map(([id, label]) => cell(swatch(180, 180, P.dune, 2.88, seed, id), label)).join('');
}

let queued = 0;
const schedule = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; paint(); }); };
$('seed').addEventListener('change', paint);
$('ground').addEventListener('change', paint);
$('k').addEventListener('input', schedule);
$('reseed').addEventListener('click', () => { $('seed').value = seedWord(); paint(); });
$('preset').addEventListener('click', () => {
  $('seed').value = 'ghaf-611';
  $('ground').value = P.gypsum;
  $('k').value = 2.88;
  paint();
});

paint();
