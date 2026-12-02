// Image filters from burooj.dev: one photo, shown through three treatments
// side by side. Pick a sample or give it your own photo (it never leaves the
// browser) and the same image feeds all of them.
//   Three inks  : Calling Card lens (portrait.ts), one SVG filter.
//   Hion print  : Hion lens (shell.css), CSS filter and multiply blend.
//   Hion woven  : Hion lens (woven.ts, stitch.ts, fabric.ts), a Bayer dither into thread.
// Each treatment's values are the ones ported earlier; only the loading is shared.

const BASE = "https://burooj.dev/images/";
const SAMPLES = {
  wall: { src: BASE + "burooj4.jpg", alt: "Burooj in round sunglasses against a block wall", traced: true },
  sea: { src: BASE + "burooj5.jpg", alt: "Burooj by the sea under strung lights" },
  meadow: { src: BASE + "burooj1.jpg", alt: "Burooj on a horse in a green meadow" },
};

const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- pastel.ts: colours, seeded randomness, marks ---------- */

const RGB = {
  c: [79, 233, 245],
  m: [255, 92, 200],
  k: [6, 4, 8],
};

function rng(seed) {
  let s = (Math.abs(Math.floor(seed * 9301 + 49297)) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** One smooth line of the hue. The hue is dimmed for a fainter mark, not
 * made see-through, so marks of one thread meet without a seam. */
function paint(ctx, hue, w, a, pts) {
  const n = pts.length / 2;
  if (n < 2) return;
  const [r, g, b] = RGB[hue];
  const k = Math.max(0, Math.min(1, a));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = `rgb(${(r * k) | 0} ${(g * k) | 0} ${(b * k) | 0})`;
  ctx.lineWidth = Math.max(0.9, w);
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/* Paper tooth: the near-black grain over every picture. */
const TOOTH = 256;
function toothTile(rgb, cover, seed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TOOTH;
  const ctx = canvas.getContext("2d");
  const rand = rng(seed);
  const img = ctx.createImageData(TOOTH, TOOTH);
  const g = 24;
  const grid = Array.from({ length: g * g }, rand);
  const at = (a, b) => grid[(b % g) * g + (a % g)];
  for (let py = 0; py < TOOTH; py++) {
    for (let px = 0; px < TOOTH; px++) {
      const fx = (px / TOOTH) * g;
      const fy = (py / TOOTH) * g;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const value =
        (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) +
        (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
      // Laid paper: faint diagonal ridges the pigment catches on.
      const ridge = 0.5 + 0.5 * Math.sin((px * 0.9 + py * 0.35) * 0.9);
      const n = rand() * 0.55 + value * 0.3 + ridge * 0.15;
      const alpha = n < 1 - cover ? 0 : Math.min(1, (n - (1 - cover)) / 0.3);
      const i = (py * TOOTH + px) * 4;
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
      img.data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

toothTile(RGB.k, 0.4, 17).toBlob((blob) => {
  if (blob) document.documentElement.style.setProperty("--hion-tooth-k", `url("${URL.createObjectURL(blob)}")`);
});

// Traced over the home portrait, burooj4.jpg (1260 x 2240), so the cut-out
// only fits that photo.
const SILHOUETTE =
  "M170 2240 L96 2080 L128 1960 L30 1840 L60 1720 L0 1620 L0 1470 L90 1432 L200 1398 L262 1372 L300 1330 L258 1252 L284 1182 L236 1160 L274 1090 L258 990 L294 880 L338 800 L420 735 L470 718 L540 664 L612 638 L662 622 L702 654 L782 688 L862 734 L932 800 L986 880 L1014 980 L1000 1062 L966 1122 L962 1230 L906 1310 L884 1398 L962 1450 L1082 1510 L1192 1580 L1260 1640 L1224 1760 L1260 1850 L1170 1990 L1210 2090 L1120 2240 L1010 2180 L880 2236 L720 2168 L560 2230 L420 2174 L290 2232 Z";

// Three inks. Luminance below 1/3 prints black, below ~0.6 red, the rest paper.
const table = (black, red, white) =>
  [...Array(10).fill(black), ...Array(8).fill(red), ...Array(12).fill(white)].join(" ");

// Every photo is laid out at the portrait's width, so the 1.6 blur reads the
// same on any of them.
const WIDTH = 1260;

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Draw the panel: the photo through the ink filter. */
function draw(svg) {
  const cut = Boolean(photo.traced && cutout.checked);
  const h = cut ? 2240 : Math.round((WIDTH * photo.h) / photo.w);
  const id = svg.id;
  // portrait.ts: the "full" view, cropped to the shoulders up.
  svg.setAttribute("viewBox", cut ? "-60 560 1380 1680" : `0 0 ${WIDTH} ${h}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMin meet");
  svg.toggleAttribute("data-cut", cut);
  const image = `<image href="${escape(photo.src)}" width="${WIDTH}" height="${h}" preserveAspectRatio="none" filter="url(#${id}-ink)"/>`;
  // The dot band sits over the face: 560 to 980 of 2240 on the portrait.
  const dots = `<rect class="cc-portrait__dots" x="0" y="${Math.round(h * 0.25)}" width="${WIDTH}" height="${Math.round(
    h * 0.1875,
  )}" fill="url(#${id}-dots)"/>`;
  svg.innerHTML = `
    <defs>
      <clipPath id="${id}-clip"><path d="${SILHOUETTE}"/></clipPath>
      <filter id="${id}-ink" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0 0 0 1 0"/>
        <feGaussianBlur stdDeviation="1.6"/>
        <feComponentTransfer>
          <feFuncR type="discrete" tableValues="${table(0.04, 0.898, 1)}"/>
          <feFuncG type="discrete" tableValues="${table(0.04, 0.098, 1)}"/>
          <feFuncB type="discrete" tableValues="${table(0.04, 0.11, 1)}"/>
        </feComponentTransfer>
      </filter>
      <pattern id="${id}-dots" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <circle cx="9" cy="9" r="4.2" fill="#0a0a0a"/>
      </pattern>
    </defs>
    ${
      cut
        ? `<path class="cc-portrait__shadow" d="${SILHOUETTE}" transform="translate(-46 26)"/>
    <path class="cc-portrait__edge" d="${SILHOUETTE}"/>
    <g clip-path="url(#${id}-clip)">${image}${dots}</g>`
        : `<g>${image}${dots}</g>`
    }`;
}

/** micro.ts flashPortrait: the halftone flashes and the cut-out swells for a
 * frame, like the character reacting to the menu. Skipped under reduced motion. */
function flash() {
  if (reduced.matches) return;
  after
    .querySelector(".cc-portrait__dots")
    ?.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.15 }, { opacity: 0.9, offset: 0.4 }, { opacity: 0 }], {
      duration: 260,
      easing: "steps(3, end)",
    });
  const amount = 0.018;
  after.animate(
    [
      { transform: "scale(1)" },
      { transform: `scale(${1 + amount}, ${1 - amount * 0.6})`, offset: 0.35 },
      { transform: `scale(${1 - amount * 0.4}, ${1 + amount * 0.4})`, offset: 0.7 },
      { transform: "scale(1)" },
    ],
    { duration: 220, easing: "ease-out", composite: "add" },
  );
}


/* ---------- Three inks: the panel ---------- */

const after = document.getElementById("three-inks");
const cutout = document.getElementById("cutout");
const inkNote = document.getElementById("ink-note");
let photo = null; // { src, w, h, alt, traced }

function showInks(next) {
  photo = next;
  cutout.disabled = !photo.traced;
  draw(after);
  after.setAttribute("aria-label", `${photo.alt}, in three inks`);
  inkNote.textContent = photo.traced
    ? cutout.checked
      ? "The cut-out's silhouette was traced by hand over this photo."
      : "Cut-out off: the filter alone."
    : "The cut-out is traced over the Wall portrait only, so other photos show the filter alone.";
  flash();
}

cutout.addEventListener("change", () => {
  if (!photo) return;
  showInks(photo);
});


/* ---------- Hion print: the frames take the photo, the CSS does the rest ---------- */

const plainImg = document.querySelector("[data-plain]");
const printImgs = [...document.querySelectorAll("[data-print]")];

function showPrints(next) {
  plainImg.src = next.src;
  plainImg.alt = next.alt;
  for (const img of printImgs) {
    img.src = next.src;
    img.alt = `${next.alt}, printed in ${img.dataset.print}`;
  }
}

/* ---------- fabric.ts: which colour lies on top ---------- */

/** Where both colours have crossed at (x, y): 1 cyan (the warp), 2 magenta (the weft). */
function topAt(fabric, x, y) {
  switch (fabric) {
    case "plain":
      return (x + y) & 1 ? 2 : 1;
    case "twill":
      return ((x + y) & 3) < 2 ? 1 : 2;
    case "basket":
      return ((x >> 1) + (y >> 1)) & 1 ? 1 : 2;
    case "satin":
      // A five-end satin: magenta's face, with cyan at scattered points.
      return (((x * 2 + y) % 5) + 5) % 5 === 0 ? 1 : 2;
    case "broken":
      return ((x + y + ((x >> 2) & 1) * 2) & 3) < 2 ? 1 : 2;
    case "herringbone": {
      // A twill whose diagonal turns back every four ends.
      const d = x & 4 ? 3 - (x & 3) : x & 3;
      return ((d + y) & 3) < 2 ? 1 : 2;
    }
    default: {
      let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
      h ^= h >>> 15;
      return h & 1 ? 1 : 2;
    }
  }
}

/* ---------- stitch.ts: the woven ground ---------- */

const HUES = ["c", "m"];
const VARIANTS = 4;

function sprite(w, h, dpr) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { canvas, ctx };
}

/** Points along a short thread from a to b, sagging a little and wobbling
 * like a hand, running a touch past both ends so neighbours overlap. */
function float(a, b, rand, over) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const sag = (rand() - 0.5) * len * 0.3;
  const out = [];
  const steps = 7;
  for (let k = 0; k <= steps; k++) {
    const u = -over + (1 + over * 2) * (k / steps);
    const bow = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) * sag + (rand() - 0.5) * 0.9;
    out.push(a[0] + dx * u + nx * bow, a[1] + dy * u + ny * bow);
  }
  return out;
}

const sewn = new Map();

/** The ground sprites for a cloth of crossings `size` apart, drawn once per
 * kind of cloth: [hue][variant], a cyan float up the warp, a magenta one
 * along the weft. `heavy` lays thicker thread for a fine cloth that has to
 * read. */
function stitches(size, dpr, heavy = false, strength = 1) {
  const key = `${size}:${dpr}:${heavy}:${strength}`;
  let made = sewn.get(key);
  if (made) return made;
  const pad = Math.ceil(size * 0.7 + 6);
  const weight =
    (heavy ? size * 0.5 : size >= 17 ? Math.min(4.4, size * 0.13) : Math.max(1.5, size * 0.15)) * 0.85;
  const ground = HUES.map((hue, hi) =>
    Array.from({ length: VARIANTS }, (_, v) => {
      const { canvas, ctx } = sprite(pad * 2, pad * 2, dpr);
      const rand = rng(hi * 31 + v * 17 + size * 3);
      const half = size * (0.68 + rand() * 0.06);
      const a = hi ? [pad - half, pad] : [pad, pad - half];
      const b = hi ? [pad + half, pad] : [pad, pad + half];
      // (Arguments in the original's order, so the seeded draws line up:
      // alpha, then the float's points, then the mark's own seed.)
      const alpha = (heavy ? 0.8 : 0.24) + rand() * 0.08;
      const pts = float(a, b, rand, 0);
      rand();
      paint(ctx, hue, weight * 0.75, alpha, pts);
      return canvas;
    }),
  );
  made = { size, pad, ground, dpr, strength };
  sewn.set(key, made);
  return made;
}

/** How the cloth hangs: a smooth offset for every crossing, so its rows and
 * columns wave a little, like cloth hung up rather than a grid. */
function drape(w, h, size, seed) {
  const rand = rng(seed);
  const dx = new Float32Array(w * h);
  const dy = new Float32Array(w * h);
  const a = size * 0.3;
  const p = Array.from({ length: 6 }, () => rand() * Math.PI * 2);
  const f = Array.from({ length: 6 }, () => 0.28 + rand() * 0.22);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = x + y * w;
      dx[i] = a * (Math.sin(y * f[0] + p[0]) * 0.7 + Math.sin((x + y) * f[1] * 0.6 + p[1]) * 0.45);
      dy[i] = a * (Math.sin(x * f[2] + p[2]) * 0.6 + Math.sin((x - y) * f[3] * 0.5 + p[3]) * 0.4);
    }
  }
  return { dx, dy, w };
}

/** Variant for a thread, the same every time it is drawn. */
const variant = (x, y, d) => ((x * 73856093) ^ (y * 19349663) ^ (d * 83492791)) >>> 0;

/** Lay one crossing: the float of each colour that has passed through
 * (`bits`: 1 cyan, 2 magenta), and where both have, only the one the
 * fabric puts on top, as in a real weave. */
function paintCrossing(ctx, st, x, y, bits, hang, fabric) {
  if (!bits) return;
  const S = st.size;
  const di = x + y * hang.w;
  const px = x * S + S / 2 - st.pad + hang.dx[di];
  const py = y * S + S / 2 - st.pad + hang.dy[di];
  const bit = bits === 3 ? topAt(fabric, x, y) : bits;
  const g = st.ground[bit - 1][variant(x, y, 5) % VARIANTS];
  ctx.globalAlpha = st.strength;
  ctx.drawImage(g, px, py, g.width / st.dpr, g.height / st.dpr);
  ctx.globalAlpha = 1;
}

/* ---------- woven.ts: weaving a cover ---------- */

const soon = (run) =>
  "requestIdleCallback" in window ? requestIdleCallback(run, { timeout: 300 }) : setTimeout(run, 16);

/** 4x4 ordered dither, so a picture's greys become a pattern of crossings. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** Weave one cover, a few rows a slice so the page never stalls. `done` gets
 * what was woven, or null when the picture could not be read. */
function weaveCover(figure, fabric, signal, done) {
  const frameEl = figure.querySelector(".hion-picture__frame");
  const img = figure.querySelector("img");
  if (!frameEl || !img) return done(null);
  const w = frameEl.clientWidth;
  const h = frameEl.clientHeight;
  if (w < 20 || h < 20) {
    frameEl.dataset.wovenState = "plain";
    return done(null);
  }
  const pitch = w < 260 ? 3 : 4;
  const cols = Math.ceil(w / pitch);
  const rows = Math.ceil(h / pitch);
  // The picture at one sample per crossing, cropped as the frame crops it.
  const sample = document.createElement("canvas");
  sample.width = cols;
  sample.height = rows;
  const sctx = sample.getContext("2d", { willReadFrequently: true });
  const scale = Math.max(cols / img.naturalWidth, rows / img.naturalHeight);
  const sw = img.naturalWidth * scale;
  const sh = img.naturalHeight * scale;
  sctx.drawImage(img, (cols - sw) / 2, (rows - sh) / 2, sw, sh);
  let data;
  try {
    data = sctx.getImageData(0, 0, cols, rows).data;
  } catch {
    // A picture from elsewhere cannot be read: it stays a picture.
    frameEl.dataset.wovenState = "plain";
    return done(null);
  }
  const hue = figure.dataset.hue === "m" ? 2 : 1;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.className = "hion-woven-cover";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = Math.ceil(cols * pitch * dpr);
  canvas.height = Math.ceil(rows * pitch * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const st = stitches(pitch, dpr, true);
  const hang = drape(cols, rows, pitch, 31);
  let y = 0;
  const slice = () => {
    if (signal.aborted) return;
    const end = performance.now() + 8;
    for (; y < rows && performance.now() < end; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const light = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
        const b = BAYER[(y & 3) * 4 + (x & 3)];
        const bits = light > 0.55 + b * 0.45 ? 3 : light > b * 0.6 ? hue : 0;
        paintCrossing(ctx, st, x, y, bits, hang, fabric);
      }
    }
    if (y < rows) {
      soon(slice);
      return;
    }
    frameEl.querySelector(".hion-woven-cover")?.remove();
    frameEl.append(canvas);
    frameEl.dataset.wovenState = "done";
    done({ cols, rows, pitch });
  };
  slice();
}


/* ---------- Hion woven: weave again when the photo, the weave or the width changes ---------- */

const covers = [...document.querySelectorAll("[data-woven-cover]")];
const wovenImgs = covers.map((figure) => figure.querySelector("img"));
const fabricEl = document.getElementById("fabric");
const weaveNote = document.getElementById("weave-note");
let controller = new AbortController();
let wovenWidth = 0;
let wovenToken = 0;

/** Weave every cover again, one at a time. */
function weaveAll() {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  const fabric = fabricEl.value;
  const queue = covers.slice();
  weaveNote.textContent = "Weaving...";
  let last = null;
  const next = () => {
    if (signal.aborted) return;
    const figure = queue.shift();
    if (!figure) {
      wovenWidth = covers[0].querySelector(".hion-picture__frame").clientWidth;
      weaveNote.textContent = last
        ? `Woven: ${last.cols} x ${last.rows} crossings, ${last.pitch} px apart, ${fabricEl.selectedOptions[0].textContent.replace(/ \(.*\)/, "")} weave. Hover or focus a cover to see the picture.`
        : "This picture cannot be read across origins, so it stays a print.";
      return;
    }
    weaveCover(figure, fabric, signal, (result) => {
      last = result ?? last;
      requestAnimationFrame(next);
    });
  };
  next();
}

/** Load the photo into the woven frames, decoded before it is read. */
function showWoven(next) {
  const mine = ++wovenToken;
  controller.abort();
  for (const frame of document.querySelectorAll("[data-woven-cover] .hion-picture__frame")) {
    frame.querySelector(".hion-woven-cover")?.remove();
    delete frame.dataset.wovenState;
  }
  weaveNote.textContent = "Weaving...";
  const loads = wovenImgs.map((img) => {
    img.alt = `${next.alt}, woven in ${img.dataset.woven}`;
    img.src = next.src;
    return img.decode().catch(() => {});
  });
  Promise.all(loads).then(() => {
    if (mine === wovenToken) weaveAll();
  });
}

fabricEl.addEventListener("change", () => {
  if (wovenImgs[0].complete && wovenImgs[0].naturalWidth) weaveAll();
});

// The frame's width sets the pitch and the crossings: weave again when it changes.
let resizeTimer = 0;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const w = covers[0].querySelector(".hion-picture__frame").clientWidth;
    if (wovenWidth && w !== wovenWidth && wovenImgs[0].naturalWidth) weaveAll();
  }, 200);
});


/* ---------- Shared: one photo, loaded once, handed to every treatment ---------- */

const buttons = [...document.querySelectorAll("[data-sample]")];
const upload = document.getElementById("upload");
const status = document.getElementById("status");
let objectUrl = ""; // the visitor's file, as a blob: URL; it never leaves the browser
let token = 0;

const say = (text, error = false) => {
  status.textContent = text;
  status.classList.toggle("is-error", error);
};

/** Measure the photo once, then show it through every treatment. Later picks
 * win over slow earlier ones; a photo that cannot be read leaves the last one
 * in place. `own` marks a blob: URL for the visitor's file. */
function use({ src, alt, traced = false, sample = null, own = false }) {
  const mine = ++token;
  say("Loading the photo...");
  const probe = new Image();
  probe.crossOrigin = "anonymous";
  probe.decoding = "async";
  probe.onload = () => {
    if (mine !== token) {
      if (own) URL.revokeObjectURL(src);
      return;
    }
    const previous = objectUrl;
    objectUrl = own ? src : "";
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.sample === sample));
    const next = { src, alt, traced, w: probe.naturalWidth, h: probe.naturalHeight };
    showInks(next);
    showPrints(next);
    showWoven(next);
    if (previous) URL.revokeObjectURL(previous);
    say(
      own
        ? "Your photo stays in this browser: nothing is uploaded. Hover or focus a print or a cover to see the picture."
        : "Hover or focus a print or a woven cover to see the picture come back.",
    );
  };
  probe.onerror = () => {
    if (own) URL.revokeObjectURL(src);
    if (mine !== token) return;
    say("That file could not be read as an image. Try a JPEG, PNG, WebP or GIF.", true);
  };
  probe.src = src;
}

function pick(name) {
  const sample = SAMPLES[name];
  use({ src: sample.src, alt: sample.alt, traced: Boolean(sample.traced), sample: name });
}

/** A file from the input or a drop. Whatever it is, the browser decides if it is an image. */
function take(file) {
  if (!file) return;
  use({ src: URL.createObjectURL(file), alt: file.name || "Your photo", own: true });
}

for (const b of buttons) b.addEventListener("click", () => pick(b.dataset.sample));

upload.addEventListener("change", () => {
  take(upload.files?.[0]);
  upload.value = "";
});

// Drag and drop anywhere on the page.
const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes("Files");
addEventListener("dragenter", (e) => {
  if (hasFiles(e)) document.body.classList.add("is-dragging");
});
addEventListener("dragover", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  document.body.classList.add("is-dragging");
});
addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("is-dragging");
});
addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  document.body.classList.remove("is-dragging");
  take(e.dataTransfer.files[0]);
});

pick("wall");
