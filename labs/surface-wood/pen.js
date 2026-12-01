// Tileable wood, from Dotfight's src/textures.ts (woodTexture, deskTexture,
// sheetShadow) at commit 0316d38. By Burooj Rashid, September 2026.

/** mulberry32 (Tommy Ettinger, public domain): a small seeded generator, as in Dotfight src/geom.ts. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable wood: long straight grain along x, gently wandering, with the odd
// darker figure. Frequencies are whole numbers over the tile so edges meet.
// Walnut by default; `dark`/`light` are the two ends of the grain's tone.
function woodTexture(size = 512, seed = 5, dark = [58, 37, 25], light = [92, 59, 39], pore = [22, 12, 6], rings = 11) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  const r = rng(seed);
  const TAU = Math.PI * 2;
  const waves = Array.from({ length: 4 }, (_, i) => ({ f: i + 1, ph: r() * TAU, a: 0.012 / (i + 1) }));
  const rowTone = Array.from({ length: size }, () => r());
  const fibre = Array.from({ length: size }, () => r());
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      let warp = 0;
      for (const w of waves) warp += Math.sin(TAU * w.f * u + w.ph) * w.a;
      const vv = v + warp;
      const ring = Math.sin(TAU * vv * rings) * 0.5 + Math.sin(TAU * vv * 29 + 1.3) * 0.25;
      const fine = (fibre[(Math.floor(vv * size) % size + size) % size] - 0.5) * 0.5;
      const tone = (rowTone[(Math.floor(vv * size * 0.5) % size + size) % size] - 0.5) * 0.12;
      const k = Math.max(0, Math.min(1, 0.5 + ring * 0.28 + fine * 0.35 + tone));
      const i = (y * size + x) * 4;
      img.data[i] = dark[0] + k * (light[0] - dark[0]);
      img.data[i + 1] = dark[1] + k * (light[1] - dark[1]);
      img.data[i + 2] = dark[2] + k * (light[2] - dark[2]);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // pores: short dark dashes along the grain
  for (let k = 0; k < 1400; k++) {
    g.fillStyle = `rgba(${pore[0]}, ${pore[1]}, ${pore[2]}, ${0.12 + r() * 0.18})`;
    g.fillRect(r() * size, r() * size, 2 + r() * 6, 1);
  }
  return c;
}

// The desk around the sheet, painted once in page units at low resolution:
// the wood, and the sheet's soft shadow on it.
const DESK = { pad: 1400, S: 0.4 };
const PAGE = { w: 1000, h: 1700 }; // Dotfight's page, in world units
const SHADOW_PAD = 24;

// A soft, feathered rectangle: the shadow a sheet of paper throws on the desk.
// Drawn small and stretched: blur is free at low resolution.
function sheetShadow(w, h) {
  const pad = 24, sc = 0.18;
  const c = document.createElement("canvas");
  c.width = Math.round((w + pad * 2) * sc);
  c.height = Math.round((h + pad * 2) * sc);
  const g = c.getContext("2d");
  // shadowBlur rather than ctx.filter: older iOS Safari has no canvas filters.
  // The rect itself is drawn off-canvas; only its shadow lands.
  const off = c.width * 2;
  g.shadowColor = "rgba(0,0,0,1)";
  g.shadowBlur = Math.max(2, pad * sc * 0.8);
  g.shadowOffsetX = off;
  g.fillStyle = "#000";
  g.fillRect(pad * sc - off, pad * sc, w * sc, h * sc);
  return c;
}

function tile(g, tex, scale, w, h) {
  const p = g.createPattern(tex, "repeat");
  p.setTransform(new DOMMatrix().scale(scale));
  g.fillStyle = p;
  g.fillRect(0, 0, w, h);
}

function deskTexture(canvas, wood, tileScale) {
  const { pad, S } = DESK;
  canvas.width = Math.round((PAGE.w + pad * 2) * S);
  canvas.height = Math.round((PAGE.h + pad * 2) * S);
  const g = canvas.getContext("2d");
  tile(g, wood, tileScale * S, canvas.width, canvas.height);
  // the sheet's shadow, thrown down and to the right of an up-left lamp
  const sh = sheetShadow(PAGE.w, PAGE.h);
  g.globalAlpha = 0.6;
  g.drawImage(sh, (pad - SHADOW_PAD + 6) * S, (pad - SHADOW_PAD + 10) * S, (PAGE.w + SHADOW_PAD * 2) * S, (PAGE.h + SHADOW_PAD * 2) * S);
  g.globalAlpha = 1;
}

// Dotfight's four wood desks (src/theme.ts and the desk switch in textures.ts):
// seed, the grain's two tones, pore colour, ring count and how large the tile lies.
const WOODS = {
  walnut: { seed: 5, dark: [58, 37, 25], light: [92, 59, 39], pore: [22, 12, 6], rings: 11, scale: 1.5 },
  school: { seed: 12, dark: [120, 78, 40], light: [172, 122, 68], pore: [60, 34, 14], rings: 7, scale: 1.8 },
  mahogany: { seed: 21, dark: [62, 26, 18], light: [104, 48, 32], pore: [30, 10, 6], rings: 15, scale: 1.4 },
  birch: { seed: 33, dark: [186, 154, 110], light: [224, 198, 154], pore: [120, 90, 50], rings: 5, scale: 2.2 },
};

// Tiles are painted once and kept, so going back to a seed is instant. The
// original kept one per theme; with free sliders the cache is capped.
const tiles = new Map();
function cached(species, seed, rings) {
  const key = `${species}:${seed}:${rings}`;
  let c = tiles.get(key);
  if (!c) {
    const w = WOODS[species];
    c = woodTexture(512, seed, w.dark, w.light, w.pore, rings);
    tiles.set(key, c);
    if (tiles.size > 32) tiles.delete(tiles.keys().next().value);
  }
  return c;
}

// ---- the demo -----------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const state = { species: "walnut", seed: 5, rings: 11 };

const four = document.createElement("canvas");
four.width = four.height = 1024;
$("four").append(four);

const SEEDS = [1, 2, 3, 4, 5, 6];
const seedTiles = SEEDS.map((seed) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "seed";
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const label = document.createElement("span");
  label.textContent = `seed ${seed}`;
  b.append(c, label);
  b.addEventListener("click", () => {
    state.seed = seed;
    $("seed").value = seed;
    paint();
  });
  $("seeds").append(b);
  return { seed, b, c };
});

function draw(target, src) {
  const g = target.getContext("2d");
  g.clearRect(0, 0, target.width, target.height);
  g.drawImage(src, 0, 0, target.width, target.height);
}

function paint() {
  const { species, seed, rings } = state;
  const wood = cached(species, seed, rings);
  draw($("tile"), wood);
  const g = four.getContext("2d");
  g.fillStyle = g.createPattern(wood, "repeat");
  g.fillRect(0, 0, 1024, 1024);
  deskTexture($("desk-canvas"), wood, WOODS[species].scale);
  for (const t of seedTiles) {
    draw(t.c, cached(species, t.seed, rings));
    t.b.setAttribute("aria-pressed", String(t.seed === seed));
  }
  $("seed-out").value = seed;
  $("rings-out").value = rings;
  document.body.dataset.species = species;
}

// sliders repaint at most once a frame
let queued = 0;
function schedule() {
  if (queued) return;
  queued = requestAnimationFrame(() => {
    queued = 0;
    paint();
  });
}

$("species").addEventListener("change", (e) => {
  const w = WOODS[e.target.value];
  state.species = e.target.value;
  state.seed = w.seed;
  state.rings = w.rings;
  $("seed").value = w.seed;
  $("rings").value = w.rings;
  paint();
});
$("seed").addEventListener("input", (e) => {
  state.seed = Number(e.target.value);
  schedule();
});
$("rings").addEventListener("input", (e) => {
  state.rings = Number(e.target.value);
  schedule();
});
$("seams").addEventListener("change", (e) => {
  document.body.classList.toggle("show-seams", e.target.checked);
});

paint();
