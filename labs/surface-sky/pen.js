// Ten skies, mixed in OKLab. Day Shaper (beejsbj/dayshaper, master 63d988d):
// src/color.js, src/sky.js and src/moon.js as written (ES module syntax removed),
// and the sky half of src/scene.js. By Burooj Rashid with his agents, September 2026.

/* ---- src/engine.js: the ring of 24 hours ---- */
const DAY = 24;
const mod24 = (t) => ((t % DAY) + DAY) % DAY;
/** signed shortest distance on the ring, in (-12, 12] */
const wrapDelta = (d) => { d = mod24(d); return d > DAY / 2 ? d - DAY : d; };

/* ---- src/color.js ---- */
/* Colour mixing in OKLab so the sky moves through light, not through grey:
   navy → peach crosses violet and rose instead of mud. */

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function hexToRgb(hex) {
  let h = String(hex).trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const rgbToHex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toSrgb = (c) => 255 * clamp01(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return rgbToHex([
    toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  ]);
}

const cache = new Map();
const lab = (hex) => { let v = cache.get(hex); if (!v) { v = toOklab(hex); cache.set(hex, v); } return v; };

function mix(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const A = lab(a), B = lab(b);
  return fromOklab([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}


function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${+a.toFixed(3)})`;
}

/** WCAG relative luminance, 0..1 */
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Deep-mix two same-shaped objects of colours/numbers/arrays. */
function mixDeep(a, b, t) {
  if (typeof a === "number") return a + (b - a) * t;
  if (typeof a === "string") return a.startsWith("#") ? mix(a, b, t) : t < 0.5 ? a : b;
  if (Array.isArray(a)) return a.map((v, i) => mixDeep(v, b[i], t));
  if (a && typeof a === "object") {
    const out = {};
    for (const k in a) out[k] = k in b ? mixDeep(a[k], b[k], t) : a[k];
    return out;
  }
  return t < 0.5 ? a : b;
}

/* ---- src/sky.js ---- */
/* The sky: ten moments lifted from the mood board, pinned to the real sun.
   Each moment is a whole atmosphere — gradient, ridges, haze, stars, clouds,
   ink, and the orb's material — and the sky at any minute is an OKLab blend of
   the two moments either side of it. One screen is always one moment. */


/* orb: hi/mid/lo = sphere shading, rim = edge light, glow = halo, ink = text on the orb.
   dark: 0 light sky … 1 night sky (drives surfaces). inkLow: text over the ridges. */
const MOMENTS = {
  midnight: {
    top: "#0a1230", mid: "#101a42", bot: "#1a2656", ridge: ["#1d2856", "#151e47", "#0f1738"], haze: "#2b3871",
    stars: 1, clouds: 0, moon: 1, ink: "#eef1fb", inkLow: "#e3e8f7", dark: 1,
    orb: { hi: "#34428a", mid: "#1f2a66", lo: "#111944", rim: "#8b9eee", rimA: 0.38, glow: "#4c5fc4", glowA: 0.22, ink: "#e8ecfa" },
  },
  predawn: {
    top: "#222460", mid: "#2e2d6b", bot: "#423b7b", ridge: ["#37336f", "#2b2963", "#211f52"], haze: "#4d4789",
    stars: 0.7, clouds: 0, moon: 0.5, ink: "#eeeefb", inkLow: "#e8e6f8", dark: 1,
    orb: { hi: "#4f4d9b", mid: "#34327a", lo: "#201e56", rim: "#aaa2f2", rimA: 0.32, glow: "#6d64c8", glowA: 0.2, ink: "#ecebfb" },
  },
  dawn: {
    top: "#6c72ad", mid: "#b19ab9", bot: "#efb99f", ridge: ["#a78db2", "#8b75a1", "#6e5c8d"], haze: "#e6b4a8",
    stars: 0.1, clouds: 0.15, moon: 0, ink: "#fdfaf9", inkLow: "#fff8f4", dark: 0.6,
    orb: { hi: "#fff4ee", mid: "#f3d0c3", lo: "#d3a2a8", rim: "#ffffff", rimA: 0.45, glow: "#ffc7a8", glowA: 0.35, ink: "#5b4a6a" },
  },
  sunrise: {
    top: "#a4bedf", mid: "#e1d7e0", bot: "#f7dcc3", ridge: ["#dcc7cd", "#ccb3bc", "#b89eae"], haze: "#f6e1d0",
    stars: 0, clouds: 0.55, moon: 0, ink: "#3e5580", inkLow: "#495980", dark: 0.08,
    orb: { hi: "#ffffff", mid: "#fbf2eb", lo: "#e2d2c9", rim: "#ffffff", rimA: 0.65, glow: "#ffe2c8", glowA: 0.35, ink: "#3d5580" },
  },
  morning: {
    top: "#b3cce8", mid: "#d6e2ee", bot: "#f3ebe1", ridge: ["#e3e9f0", "#d8e0ea", "#ccd7e4"], haze: "#f5efe7",
    stars: 0, clouds: 0.95, moon: 0, ink: "#3b5783", inkLow: "#3f5a84", dark: 0,
    orb: { hi: "#ffffff", mid: "#f6f3ef", lo: "#dbd5cf", rim: "#ffffff", rimA: 0.75, glow: "#ffffff", glowA: 0.3, ink: "#3b5783" },
  },
  noon: {
    top: "#9dc1ea", mid: "#cddff3", bot: "#eef4f9", ridge: ["#d7e3ef", "#c9d9e9", "#bacde2"], haze: "#eff5fa",
    stars: 0, clouds: 0.8, moon: 0, ink: "#35547f", inkLow: "#3a5780", dark: 0,
    orb: { hi: "#ffffff", mid: "#eff5fb", lo: "#cad8e8", rim: "#ffffff", rimA: 0.75, glow: "#ffffff", glowA: 0.3, ink: "#35547f" },
  },
  afternoon: {
    top: "#a9c0e1", mid: "#d4dbeb", bot: "#f1e7de", ridge: ["#ddd7e1", "#cfc7d7", "#bdb3c9"], haze: "#f3e9e2",
    stars: 0, clouds: 0.6, moon: 0, ink: "#415a83", inkLow: "#465b80", dark: 0,
    orb: { hi: "#ffffff", mid: "#f8f2ed", lo: "#ddd2cb", rim: "#ffffff", rimA: 0.65, glow: "#fff0e0", glowA: 0.3, ink: "#415a83" },
  },
  golden: {
    top: "#ebdce6", mid: "#f4c9ae", bot: "#f2a781", ridge: ["#efb694", "#e6a189", "#d98e85"], haze: "#f8c8a7",
    stars: 0, clouds: 0.2, moon: 0, ink: "#52475c", inkLow: "#553a44", dark: 0.15,
    orb: { hi: "#fdd9ae", mid: "#f8bb88", lo: "#ef9c6d", rim: "#ffe6c6", rimA: 0.5, glow: "#ffbe86", glowA: 0.55, ink: "#7a4436" },
  },
  dusk: {
    top: "#8a82b8", mid: "#c19ab4", bot: "#e8a995", ridge: ["#8f7dac", "#78699f", "#5e5391"], haze: "#d9a0a7",
    stars: 0.08, clouds: 0.1, moon: 0, ink: "#fdf8fa", inkLow: "#fbf4f8", dark: 0.55,
    orb: { hi: "#d9c5e4", mid: "#9a83b8", lo: "#6f5e98", rim: "#fff0f5", rimA: 0.42, glow: "#f3b9c0", glowA: 0.3, ink: "#ffffff" },
  },
  bluehour: {
    top: "#1e3163", mid: "#28407b", bot: "#395692", ridge: ["#2d437b", "#23386c", "#1b2d5d"], haze: "#45619d",
    stars: 0.45, clouds: 0, moon: 0.6, ink: "#eef2fb", inkLow: "#e6ecfa", dark: 0.95,
    orb: { hi: "#6184c7", mid: "#3d5e9d", lo: "#25407a", rim: "#adc5f3", rimA: 0.36, glow: "#5b80c0", glowA: 0.3, ink: "#f0f4fc" },
  },
};

/* Where each moment sits, relative to the sun. Offsets shrink on short days or
   short nights so the order never tangles (Oslo in June, Delhi in December). */
function anchors(sun) {
  const { sunrise: sr, sunset: ss, noon } = sun;
  const midnight = mod24(noon + 12);
  if (sun.polar === "day") {
    return [["noon", noon], ["afternoon", noon + 5], ["golden", noon + 10], ["dusk", noon + 12],
      ["golden", noon + 14], ["sunrise", noon - 7], ["morning", noon - 4]];
  }
  if (sun.polar === "night") {
    return [["midnight", midnight], ["predawn", noon - 4], ["bluehour", noon], ["predawn", noon + 4]];
  }
  const D = mod24(ss - sr), N = 24 - D;
  const kd = Math.min(1, (0.45 * D) / 2.6), kn = Math.min(1, (0.45 * N) / 1.4);
  return [
    ["midnight", midnight],
    ["predawn", sr - 1.4 * kn],
    ["dawn", sr - 0.25 * kn],
    ["sunrise", sr + 0.6 * kd],
    ["morning", sr + 2.4 * kd],
    ["noon", noon],
    ["afternoon", ss - 2.6 * kd],
    ["golden", ss - 0.9 * kd],
    ["dusk", ss + 0.15 * kn],
    ["bluehour", ss + 1.0 * kn],
  ];
}

const smooth = (u) => u * u * (3 - 2 * u);

/** The full atmosphere at hour t. */
function skyAt(t, sun) {
  const list = anchors(sun).map(([key, h]) => ({ key, h: mod24(h) })).sort((a, b) => a.h - b.h);
  t = mod24(t);
  let i = list.length - 1;
  for (let k = 0; k < list.length; k++) if (list[k].h <= t) i = k;
  const a = list[i], b = list[(i + 1) % list.length];
  const span = mod24(b.h - a.h) || 24;
  const u = smooth(Math.min(1, mod24(t - a.h) / span));
  const A = MOMENTS[a.key], B = MOMENTS[b.key];
  const sky = mixDeep(A, B, u);
  /* Ink is chosen, never blended: white fading toward slate passes through a
     grey that vanishes on a mid-tone dawn. Take whichever end reads better on
     the colour actually behind it, then deepen or brighten it until it clears
     3:1 there — the blend between two moments can be harder than either. */
  inkUp(sky, A, B);
  sky.from = a.key; sky.to = b.key; sky.u = u;
  return sky;
}

/** Where the words sit: the top of the sky, down to a third of the way to the middle. */
const headerBgs = (sky) => [sky.top, mix(sky.top, sky.mid, 0.35)];

/** Re-choose every ink on `sky` so it reads at ≥3:1. A and B are candidate sources (moments). */
function inkUp(sky, A = sky, B = sky) {
  sky.ink = legible(pick(A.ink, B.ink, headerBgs(sky)), headerBgs(sky));
  sky.inkLow = legible(pick(A.inkLow, B.inkLow, [sky.ridge[1]]), [sky.ridge[1]]);
  sky.orb.ink = legible(pick(A.orb.ink, B.orb.ink, [sky.orb.mid]), [sky.orb.mid]);
  return sky;
}

const worst = (ink, bgs) => Math.min(...bgs.map((bg) => contrast(ink, bg)));
const pick = (x, y, bgs) => (worst(x, bgs) >= worst(y, bgs) ? x : y);
const DEEP = "#141b36", PALE = "#ffffff";

/** Push `ink` away from its background, keeping its hue, until it clears `min`. */
function legible(ink, bgs, min = 3) {
  if (worst(ink, bgs) >= min) return ink;
  const bgLum = bgs.reduce((s, bg) => s + luminance(bg), 0) / bgs.length;
  const toward = luminance(ink) >= bgLum ? [PALE, DEEP] : [DEEP, PALE];
  let best = ink;
  for (const end of toward) {
    for (let k = 0.1; k <= 1.0001; k += 0.1) {
      const c = mix(ink, end, k);
      if (worst(c, bgs) >= min) return c;
      if (worst(c, bgs) > worst(best, bgs)) best = c;
    }
  }
  return best;
}


/** Which horizon the sun is nearer to at hour t: "rise" or "set". */
function sunSide(t, sun) {
  return Math.abs(wrapDelta(t - sun.sunrise)) <= Math.abs(wrapDelta(t - sun.sunset)) ? "rise" : "set";
}

/** 0 at the horizon, 1 at solar noon; negative below the horizon. Rough, for placing the sun. */
function sunHeight(t, sun) {
  if (sun.polar === "day") return 0.6 + 0.4 * Math.cos((wrapDelta(t - sun.noon) / 12) * Math.PI);
  if (sun.polar === "night") return -1;
  const D = mod24(sun.sunset - sun.sunrise);
  const into = mod24(t - sun.sunrise);
  if (into <= D) return Math.sin((into / D) * Math.PI);
  const N = 24 - D;
  return -Math.sin(((into - D) / N) * Math.PI);
}

/* ---- src/moon.js ---- */
/* The moon as it really is tonight: its phase from the synodic month, and a
   rough window when it is above the horizon (it transits about 50 minutes
   later each day: at noon when new, at midnight when full). Pure. */


const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 864e5; // a known new moon, in days since 1970

const NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];

/** phase: 0 new → 0.5 full → 1 new. illum: lit fraction of the disc. */
function moonPhase(date) {
  const days = date.getTime() / 864e5 - NEW_MOON;
  const age = ((days % SYNODIC) + SYNODIC) % SYNODIC;
  const phase = age / SYNODIC;
  const illum = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  return { phase, age, illum, name: NAMES[Math.round(phase * 8) % 8] };
}

/** 0…1: how far above the horizon the moon roughly is at local hour t, given the sun's noon. */
function moonUp(t, phase, noon = 12) {
  const transit = noon + phase * 24;
  const ha = Math.abs(wrapDelta(t - transit)); // hours from its highest point
  return ha >= 6.2 ? 0 : Math.min(1, (6.2 - ha) / 0.8);
}

/**
 * SVG path of the lit part of a moon of radius r centred on (cx, cy).
 * Waxing moons are lit on the right as seen from the north; `south` mirrors it.
 */
function moonPath(phase, r, cx = 0, cy = 0, south = false) {
  const waxing = phase < 0.5;
  const rx = Math.abs(Math.cos(phase * 2 * Math.PI)) * r;
  let outer = waxing ? 1 : 0;                                   // top → bottom round the lit limb
  let term = waxing ? (phase < 0.25 ? 0 : 1) : (phase > 0.75 ? 1 : 0); // bottom → top along the terminator
  if (south) { outer = 1 - outer; term = 1 - term; }
  const f = (n) => Math.round(n * 100) / 100;
  return `M${f(cx)} ${f(cy - r)}A${f(r)} ${f(r)} 0 0 ${outer} ${f(cx)} ${f(cy + r)}A${f(rx)} ${f(r)} 0 0 ${term} ${f(cx)} ${f(cy - r)}Z`;
}

/* ---- src/scene.js: the atmosphere (sky, ridges, stars, clouds, moon, low sun) ---- */

/* Smooth hills from a few summed sines; deterministic so the land never jumps. */
function ridge(width, height, base, amp, seed, steps = 48) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const u = i / steps;
    const y = base
      - amp * (0.55 * Math.sin(u * 5.1 + seed) + 0.3 * Math.sin(u * 11.3 + seed * 2.1) + 0.15 * Math.sin(u * 23.7 + seed * 0.7));
    pts.push([x, y]);
  }
  let d = `M0 ${height}L${pts[0][0]} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    d += `Q${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`;
  }
  return d + `L${width} ${pts[pts.length - 1][1].toFixed(1)}L${width} ${height}Z`;
}

// In the app the scene fills the screen; here it fills one window, so sizes come from the window.
function createScene(root) {
  const ridges = root.querySelector(".ridges");
  const W = 400, H = 200;
  ridges.setAttribute("viewBox", `0 0 ${W} ${H}`);
  ridges.innerHTML = `
    <defs>
      <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:var(--haze);stop-opacity:0"/>
        <stop offset="1" style="stop-color:var(--haze);stop-opacity:.55"/>
      </linearGradient>
    </defs>
    <path class="r0" d="${ridge(W, H, 70, 26, 1.7)}"/>
    <rect class="mist" x="0" y="40" width="${W}" height="80" fill="url(#mist)"/>
    <path class="r1" d="${ridge(W, H, 112, 22, 4.2)}"/>
    <rect class="mist" x="0" y="90" width="${W}" height="70" fill="url(#mist)" opacity=".7"/>
    <path class="r2" d="${ridge(W, H, 150, 16, 8.9)}"/>`;

  const stars = root.querySelector(".stars");
  const sunEl = root.querySelector(".hsun");
  function scatterStars() {
    const w = root.clientWidth, h = root.clientHeight, out = [];
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      const x = Math.round(rnd() * w), y = Math.round(rnd() * rnd() * h * 0.78);
      const big = rnd() < 0.14;
      out.push(`${x}px ${y}px 0 ${big ? 1.2 : 0.5}px rgba(255,255,255,${(0.35 + rnd() * 0.6).toFixed(2)})`);
    }
    stars.style.boxShadow = out.join(",");
  }
  scatterStars();
  new ResizeObserver(scatterStars).observe(root);

  const R = root.style;
  const moonLit = root.querySelector(".moon-lit");
  let last = "", lastMoon = "";

  /** Paint the sky for hour t. `moon` is tonight's phase. */
  function paint(sky, t, sun, { moon = null, south = false } = {}) {
    // the real moon: its shape, and only while it is above the horizon
    let moonOp = sky.moon;
    if (moon) {
      moonOp *= moonUp(t, moon.phase, sun.noon) * (moon.illum < 0.03 ? 0 : 1);
      const d = moonPath(moon.phase, 16, 20, 20, south);
      if (d !== lastMoon) { moonLit.setAttribute("d", d); lastMoon = d; }
    }
    const v = {
      "--sky-top": sky.top, "--sky-mid": sky.mid, "--sky-bot": sky.bot,
      "--ridge-0": sky.ridge[0], "--ridge-1": sky.ridge[1], "--ridge-2": sky.ridge[2],
      "--haze": sky.haze,
      "--ink": sky.ink, "--ink-low": sky.inkLow,
      "--stars": sky.stars.toFixed(3), "--clouds": sky.clouds.toFixed(3), "--moon": moonOp.toFixed(3),
      "--cloud": mix("#ffffff", sky.haze, 0.35),
    };
    const key = JSON.stringify(v);
    if (key !== last) { for (const k in v) R.setProperty(k, v[k]); last = key; }

    // the low sun: rises on the left (where sunrise sits on the dial), sets on the right
    const h = sunHeight(t, sun);
    const nearRise = sunSide(t, sun) === "rise";
    // only when it is genuinely low — resting on the ridges, never floating beside the dial
    if (!sun.polar && h > -0.1 && h < 0.22) {
      const x = nearRise ? 22 - h * 20 : 78 + h * 20;
      const y = 77 - h * 40;
      sunEl.style.transform = `translate(${(x / 100) * root.clientWidth}px, ${(y / 100) * root.clientHeight}px)`;
      sunEl.style.opacity = (Math.min(1, (0.22 - h) / 0.1) * Math.min(1, (h + 0.1) / 0.08)).toFixed(3);
    } else {
      sunEl.style.opacity = "0";
    }
  }

  return { paint };
}

/* ---- the demo: one day, scrubbed or played ---- */

const $ = (id) => document.getElementById(id);
const scene = $("scene");
const view = createScene(scene);
const moon = moonPhase(new Date()); // tonight's real phase, as the app shows it
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const hhmm = (t) => { const m = Math.round(mod24(t) * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const LABELS = { midnight: "midnight", predawn: "predawn", dawn: "dawn", sunrise: "sunrise", morning: "morning", noon: "noon", afternoon: "afternoon", golden: "golden hour", dusk: "dusk", bluehour: "blue hour" };

// a fixed day instead of the app's location: sunrise and sunset from the two sliders, noon between them
function sunFor() {
  const sunrise = Number($("sunrise").value), sunset = Number($("sunset").value);
  return { sunrise, sunset, noon: (sunrise + sunset) / 2, polar: null };
}

let t = Number($("time").value) / 60; // the slider is in minutes
function render() {
  const sun = sunFor();
  const sky = skyAt(t, sun);
  view.paint(sky, t, sun, { moon });
  $("time").value = Math.round(mod24(t) * 60) % 1440;
  $("time-out").value = hhmm(t);
  $("clock").textContent = hhmm(t);
  $("between").textContent = sky.from === sky.to ? LABELS[sky.from] : `${LABELS[sky.from]} → ${LABELS[sky.to]}, ${Math.round(sky.u * 100)}%`;
  $("sunline").textContent = `sunrise ${hhmm(sun.sunrise)} · sunset ${hhmm(sun.sunset)} · tonight: ${moon.name.toLowerCase()}`;
  $("sunrise-out").value = hhmm(sun.sunrise);
  $("sunset-out").value = hhmm(sun.sunset);
  const at = new Map(anchors(sun).map(([k, h]) => [k, mod24(h)]));
  for (const b of chips) {
    b.dataset.h = at.get(b.dataset.key);
    b.querySelector("span").textContent = hhmm(at.get(b.dataset.key));
    b.setAttribute("aria-pressed", String(sky.from === b.dataset.key && sky.u < 0.02));
  }
}

// the ten moments as chips: each one's gradient and ridges, and its anchor hour today
const chips = Object.entries(MOMENTS).map(([key, m]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "moment";
  b.dataset.key = key;
  b.style.background = `linear-gradient(180deg, ${m.top} 0%, ${m.mid} 52%, ${m.bot} 72%, ${m.ridge[0]} 72% 80%, ${m.ridge[1]} 80% 88%, ${m.ridge[2]} 88%)`;
  b.style.color = m.ink;
  b.innerHTML = `<b>${LABELS[key]}</b><span></span>`;
  b.addEventListener("click", () => {
    stop();
    t = Number(b.dataset.h);
    render(); // the sky crossfades (CSS transitions on the registered colours)
  });
  $("moments").append(b);
  return b;
});

// scrubbing and playing are instant; a jump to a moment crossfades
let scrubbing = 0;
$("time").addEventListener("input", (e) => {
  stop();
  scene.classList.add("playing");
  clearTimeout(scrubbing);
  scrubbing = setTimeout(() => scene.classList.remove("playing"), 200);
  t = Number(e.target.value) / 60;
  render();
});
for (const id of ["sunrise", "sunset"]) $(id).addEventListener("input", () => { scene.classList.add("playing"); render(); scene.classList.remove("playing"); });

/* play the day: 24 s for 24 hours (12 s with reduced motion), as in the app */
let play = null;
function frame(now) {
  if (!play) return;
  const k = (now - play.t0) / play.dur;
  if (k >= 1) { t = mod24(play.from + 24); stop(); render(); return; }
  t = mod24(play.from + k * 24);
  render();
  requestAnimationFrame(frame);
}
function start() {
  play = { from: t, t0: performance.now(), dur: reduceMotion.matches ? 12000 : 24000 };
  scene.classList.add("playing");
  $("play").textContent = "stop";
  requestAnimationFrame(frame);
}
function stop() {
  if (!play) return;
  play = null;
  scene.classList.remove("playing");
  $("play").textContent = "play the day";
}
$("play").addEventListener("click", () => (play ? stop() : start()));
// the scene is off-screen or the tab is hidden: stop playing
new IntersectionObserver(([e]) => { if (!e.isIntersecting) stop(); }).observe(scene);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

scene.classList.add("playing");
render();
requestAnimationFrame(() => requestAnimationFrame(() => scene.classList.remove("playing")));
