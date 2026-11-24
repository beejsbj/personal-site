// Page flip: a bound book whose leaves turn like paper.
// By Burooj Rashid, from Dotfight's rulebook (dotfight.vercel.app/rules), September 2026.
// Ported from beejsbj/dotfight@0316d38: src/rulebook/book.ts (the maths, unchanged but for
// the types), src/rulebook/flip.ts (the turning) and the desk and paper textures.
//
// The leaf lifts about the spine, its corner curls over along a fold and stands up off the
// page, showing its back, throwing shadows, all seen in perspective from above; then it
// settles. Scrolling, swiping, dragging, the arrow keys, tapping a page's edge and the
// contents slip all move one number, the position, so a turn follows your finger or wheel
// and then settles. Only transforms and opacity change while a leaf is in the air, so the
// compositor does the work. `window.book` is a handle for filming and measuring.

// ===================================================================================
// book.ts: the book as a bound book, in numbers. No DOM here.
//
// A "position" counts leaves turned. At a whole number the book lies open;
// 2.4 means leaf 2 is 40% of the way over. Content pages are numbered from 1;
// page 0 is the cover.
// ===================================================================================

/** The leaves of a book of n pages. Phones turn single pages round a left spine,
 *  each leaf's back showing its own ink through the paper; wide screens open
 *  to spreads, a leaf's back being the next left-hand page. */
function leaves(mode, n) {
  if (mode === "single") {
    return Array.from({ length: n + 1 }, (_, j) => (j === 0 ? { front: { kind: "cover" }, back: { kind: "inside" } } : { front: { kind: "page", n: j }, back: { kind: "ghost", n: j } }));
  }
  const sides = [{ kind: "cover" }, { kind: "inside" }];
  for (let p = 1; p <= n; p++) sides.push({ kind: "page", n: p });
  if (sides.length % 2) sides.push({ kind: "blank" });
  const out = [];
  for (let i = 0; i < sides.length; i += 2) out.push({ front: sides[i], back: sides[i + 1] });
  return out;
}

/** The side index of page p in a spread book: cover 0, inside cover 1, page p at p + 1. */
const sideOf = (p) => (p === 0 ? 0 : p + 1);

/** The position at which page p (0 = cover) faces you. */
function posOfPage(mode, p) {
  if (mode === "single") return p;
  return Math.ceil(sideOf(p) / 2);
}

/** The furthest the book opens: its last page facing you. */
function maxPos(mode, n) {
  return posOfPage(mode, n);
}

/** The pages facing you when the book lies open at whole position k, left to right. */
function pagesAt(mode, k, n) {
  if (mode === "single") return [Math.max(0, Math.min(n, k))];
  if (k <= 0) return [0];
  const out = [];
  for (const side of [2 * k - 1, 2 * k]) {
    const p = side - 1; // side 1 is the inside cover, page p is side p + 1
    if (p >= 1 && p <= n) out.push(p);
  }
  return out;
}

/** Which page an id is on, given the ids on each page (index = page number). */
function pageOf(id, ids) {
  const p = ids.findIndex((list) => list.includes(id));
  return p < 0 ? undefined : p;
}

// --- what's moving --------------------------------------------------------------
// A picture of the book (a Frame): leaves in the air ({ leaf, t }), the leaf lying
// open on the right (its front showing) and the one lying open on the left (its back showing).

function frameAt(pos) {
  const i = Math.floor(pos + 1e-6);
  const t = pos - i;
  if (t < 1e-4) return { turning: [], right: i, left: i - 1 };
  return { turning: [{ leaf: i, t }], right: i + 1, left: i - 1 };
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Jumping from one place to another: a flurry of leaves, several in the air at
 *  once, staggered. Long jumps turn the first leaf and the last few; the leaves
 *  between are hidden under them and simply land. u runs 0..1. */
function flurryFrame(from, to, u, most = 5, overlap = 2.2) {
  if (from === to) return frameAt(to);
  const fwd = to > from;
  const lo = Math.min(from, to), hi = Math.max(from, to);
  let list = [];
  for (let j = lo; j < hi; j++) list.push(j);
  if (list.length > most) list = [list[0], ...list.slice(list.length - (most - 1))];
  if (!fwd) list.reverse(); // going back, the top of the left-hand pile moves first
  const m = list.length;
  const turning = list.map((leaf, k) => {
    const g = clamp01((u * (m - 1 + overlap) - k) / overlap);
    return { leaf, t: fwd ? g : 1 - g };
  });
  return fwd ? { turning, right: to, left: from - 1 } : { turning, right: from, left: to - 1 };
}

// --- the fold ---------------------------------------------------------------------

/** A 2D affine matrix in CSS order: x' = a x + c y + e, y' = b x + d y + f. */
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
function inv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
const tr = (x, y) => [1, 0, 0, 1, x, y];
const rot = (r) => [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
const css = (m) => `matrix(${m.map((v) => Math.round(v * 1e4) / 1e4).join(",")})`;

// --- in the air: the folded part of a leaf lifts off the page ------------------------

/** A 4×4 matrix in CSS matrix3d order (column-major). */
const from2d = (m) => [m[0], m[1], 0, 0, m[2], m[3], 0, 0, 0, 0, 1, 0, m[4], m[5], 0, 1];
function mul4(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
/** Turn by angle a about the line through (x, y) running along (ux, uy) in the page;
 *  z points up off the page, towards the reader, as in CSS. */
function hinge(x, y, ux, uy, a) {
  const c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  // Rodrigues, for a unit axis (ux, uy, 0)
  const r = [
    c + ux * ux * k, uy * ux * k, -uy * s, 0,
    ux * uy * k, c + uy * uy * k, ux * s, 0,
    uy * s, -ux * s, c, 0,
    0, 0, 0, 1,
  ];
  return mul4(mul4(from2d(tr(x, y)), r), from2d(tr(-x, -y)));
}
/** A reader's eye d above the point (x, y). */
function eye(x, y, d) {
  const p = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / d, 0, 0, 0, 1];
  return mul4(mul4(from2d(tr(x, y)), p), from2d(tr(-x, -y)));
}
const css4 = (m) => `matrix3d(${m.map((v) => Math.round(v * 1e6) / 1e6).join(",")})`;

/** How far the folded part of a leaf stands up off the page, t of the way over:
 *  flat as the corner starts to peel and as the leaf lands, most in the middle. */
const riseAt = (t, most = 0.95) => most * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.85);

/** A leaf of width W and height H, turned t of the way over, by its bottom
 *  (or top) outer corner. The corner swings over in a shallow arc; the fold is
 *  the line the paper bends along, halfway between where the corner was and
 *  where it is. L is the size of the clipping box (big enough for the book).
 *  Returns where the corner has got to; the fold's own frame (origin mid-fold, x
 *  pointing away from the spine); an L×L box covering the spine side of the fold
 *  and its inverse; the leaf's back laid over the fold; how far the folded part
 *  reaches from the fold; how high the leaf is lifted (0 flat, 1 standing up);
 *  how far the folded part stands up, in radians; and the matrix that lifts it. */
function fold(t, W, H, top = false, L = 4 * (W + H)) {
  const ay = top ? 0 : H;
  // how far the corner rises: less on a tall page, so the fold leans rather than peels
  const rise = 0.3 * W * Math.min(1, W / H) * Math.sin(Math.PI * t);
  let px = W - 2 * W * t, py = ay + (top ? rise : -rise);
  // paper doesn't stretch: the corner stays within a page's width of the spine end...
  let dx = px, dy = py - ay, r = Math.hypot(dx, dy);
  if (r > W) { px = (dx * W) / r; py = ay + (dy * W) / r; }
  // ...and within a diagonal of the other end
  const oy = H - ay, D = Math.hypot(W, H);
  dx = px; dy = py - oy; r = Math.hypot(dx, dy);
  if (r > D) { px = (dx * D) / r; py = oy + (dy * D) / r; }

  let nx = W - px, ny = ay - py;
  const len = Math.hypot(nx, ny) || 1e-6;
  nx /= len; ny /= len;
  const phi = Math.atan2(ny, nx);
  const mx = (W + px) / 2, my = (ay + py) / 2;
  const frame = mul(tr(mx, my), rot(phi));
  const clip = mul(frame, tr(-L, -L / 2));
  // The back: reflect the page across the fold, then read it from behind. The two
  // mirrorings cancel into a rotation by 2φ that carries the outer edge (W, 0) to
  // its reflection.
  const c2 = Math.cos(2 * phi), s2 = Math.sin(2 * phi);
  const qx = W - mx, qy = -my;
  const back = [c2, s2, -s2, c2, mx - c2 * qx - s2 * qy, my - s2 * qx + c2 * qy];
  const a = riseAt(t);
  return { corner: [px, py], frame, clip, unclip: inv(clip), back, depth: len / 2, lift: Math.sin(Math.PI * t), rise: a, air: hinge(mx, my, -ny, nx, a) };
}

// ===================================================================================
// flip.ts: the book you turn.
// ===================================================================================

// The book's one clock (clock.ts), so every animation can be stepped frame by frame when filmed.
const clock = { now: () => performance.now() };

const el = (tag, cls = "") => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (u) => u * u * (3 - 2 * u);
const out = (u) => 1 - Math.pow(1 - u, 2.4);
/** matrix for a 100×100 box stretched to w×h, then placed by m */
const box = (m, x, y, w, h) => mul(m, [w / 100, 0, 0, h / 100, x, y]);

/** o.still: reduced motion, so pages change at once and nothing curls. */
function openBook(o) {
  const html = document.documentElement;
  const cover = document.querySelector("header.book");
  const main = document.querySelector("main");
  // The game flows its rules onto as many pages as the screen needs (paginate.ts); here the
  // pages are written out already, and each one's writing is squeezed to fit (see build).
  const pages = [...main.querySelectorAll(":scope > .pg")];
  const n = pages.length;
  pages.forEach((pg, i) => { pg.setAttribute("role", "group"); pg.setAttribute("aria-label", `Page ${i + 1}`); });
  const ids = [[], ...pages.map((pg) => [...pg.querySelectorAll("[id]")].map((e) => e.id))];

  // the desk: an area for the book between the controls, the book on it
  const stage = el("div", "stage");
  const area = el("div", "area");
  const bk = el("div", "bk");
  const boardL = el("div", "board l"), boardR = el("div", "board r");
  const edgesL = el("div", "edges l"), edgesR = el("div", "edges r");
  const leavesBox = el("div", "leaves");
  const underClip = el("div", "under-clip"), under = el("div", "under");
  for (const d of [boardL, boardR, edgesL, edgesR, underClip]) d.setAttribute("aria-hidden", "true");
  underClip.append(under);
  bk.append(boardL, boardR, edgesL, edgesR, leavesBox, underClip);
  area.append(bk);
  stage.append(area);
  main.before(stage);

  // controls: back a page, the contents, where you are, on a page
  const turner = el("nav", "turner");
  turner.setAttribute("aria-label", "Pages");
  const prevB = el("button", "prev");
  const tocB = el("button", "toc");
  const where = el("span", "where");
  const nextB = el("button", "next");
  prevB.type = tocB.type = nextB.type = "button";
  prevB.innerHTML = "<span aria-hidden=\"true\">‹</span>";
  nextB.innerHTML = "<span aria-hidden=\"true\">›</span>";
  prevB.setAttribute("aria-label", "Previous page");
  nextB.setAttribute("aria-label", "Next page");
  tocB.textContent = "contents";
  where.setAttribute("aria-live", "polite");
  turner.append(prevB, tocB, where, nextB);
  document.body.append(turner);

  let mode = "single";
  let W = 0, H = 0, L = 0, max = 0;
  let les = [];
  let coverSide;
  let staging = el("div");

  function size() {
    const r = area.getBoundingClientRect();
    const h = Math.floor(r.height);
    const half = Math.floor(Math.min(h * 0.74, (r.width - 30) / 2));
    if (half >= 380 && r.width > r.height * 1.05) return { mode: "spread", W: half, H: h, aw: r.width };
    return { mode: "single", W: Math.floor(Math.min(r.width - 18, 660)), H: h, aw: r.width };
  }

  function ghostOf(pg) {
    const g = el("div", "side pg ghost");
    g.setAttribute("aria-hidden", "true");
    g.inert = true;
    const ink = el("div", "ink");
    for (const c of pg.children) ink.append(c.cloneNode(true));
    ink.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
    g.append(ink);
    return g;
  }

  function sideEl(s) {
    switch (s.kind) {
      case "cover": { const d = el("div", "side cover"); d.append(cover); coverSide = d; return d; }
      case "inside": { const d = el("div", "side inside"); d.setAttribute("aria-hidden", "true"); return d; }
      case "blank": { const d = el("div", "side pg blank"); d.setAttribute("aria-hidden", "true"); return d; }
      case "page": return pages[s.n - 1];
      case "ghost": return ghostOf(pages[s.n - 1]);
    }
  }

  function leafEl(l) {
    const root = el("div", "leaf x");
    const clipF = el("div", "clip"), unF = el("div", "unclip"), front = sideEl(l.front);
    const clipB = el("div", "clip"), unB = el("div", "unclip"), back = sideEl(l.back);
    const crease = el("div", "crease");
    crease.setAttribute("aria-hidden", "true");
    // the shadow the lifted part throws on the rest of its own leaf
    const cast = el("div", "cast");
    cast.setAttribute("aria-hidden", "true");
    front.classList.add("recto");
    back.classList.add("verso");
    back.append(crease);
    unF.append(front, cast); clipF.append(unF);
    unB.append(back); clipB.append(unB);
    root.append(clipF, clipB);
    return { root, clipF, unF, front, clipB, unB, back, crease, cast, state: "x" };
  }

  /** Bind the pages into leaves at the size the screen allows, open at page `at`. */
  function build(at) {
    const s = size();
    mode = s.mode; W = s.W; H = s.H;
    L = Math.ceil(3 * (2 * W + H));
    const bw = mode === "spread" ? 2 * W : W;
    html.classList.toggle("spread", mode === "spread");
    html.classList.toggle("single", mode === "single");
    bk.style.setProperty("--pw", `${W}px`);
    bk.style.setProperty("--ph", `${H}px`);
    bk.style.setProperty("--L", `${L}px`);
    bk.style.setProperty("--sx", `${mode === "spread" ? W : 0}px`);
    view = eye(mode === "spread" ? 0 : W / 2, H * 0.45, 2.1 * Math.max(H, 1.4 * W));
    bk.style.width = `${bw}px`;
    bk.style.left = `${Math.round((s.aw - bw) / 2 + (mode === "single" ? 5 : 0))}px`;

    // take the last binding apart: each page back to plain paper, laid out unseen
    leavesBox.replaceChildren();
    main.replaceChildren();
    staging = el("div", "staging");
    bk.append(staging);
    for (const pg of pages) {
      pg.classList.remove("recto", "verso");
      pg.style.transform = pg.style.opacity = "";
      for (const c of pg.querySelectorAll(":scope > .crease")) c.remove();
      staging.append(pg);
    }

    // drawings no taller than about half a page
    const room = H - 53 - 24;
    for (const fig of pages.flatMap((pg) => [...pg.querySelectorAll("figure")])) {
      fig.style.maxWidth = fig.style.marginLeft = fig.style.marginRight = "";
      const [, , fw, fh] = (fig.querySelector("svg")?.getAttribute("viewBox") ?? "").split(" ").map(Number);
      if (!fw || !fh) continue;
      const most = Math.floor(room * 0.52 * (fw / fh));
      if (most < W - 80) { fig.style.maxWidth = `${most}px`; fig.style.marginLeft = fig.style.marginRight = "auto"; }
    }
    // writing that runs off the bottom of its page is written smaller, as the game squeezes
    // what can't fit (zoom, down to 0.3): here the largest zoom that fits, found by halving
    for (const pg of pages) {
      const flow = pg.querySelector(".flow");
      const kids = [...flow.children];
      const zoom = (z) => { for (const k of kids) k.style.zoom = z === 1 ? "" : String(z); };
      const fits = () => flow.scrollHeight <= flow.clientHeight + 0.5;
      zoom(1);
      if (fits()) continue;
      let lo = 0.3, hi = 1;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        zoom(mid);
        if (fits()) lo = mid; else hi = mid;
      }
      zoom(Math.floor(lo * 100) / 100);
    }

    max = maxPos(mode, n);
    const book = leaves(mode, n);
    les = book.map(leafEl);
    les.forEach((le, j) => (j === 0 ? leavesBox : main).append(le.root));
    leavesBox.append(main);
    staging.remove();

    shownKey = "";
    anim = null;
    rest = -1;
    settle(posOfPage(mode, clamp(at, 0, n)));
  }

  // --- drawing a moment of the book ----------------------------------------------------

  let shownKey = "";
  let top = false; // turning by the top corner

  /** Which leaves show which face, and in what order, for this picture. Changes
   *  only when a leaf lands or lifts, so style work stays off the moving frames. */
  function arrange(fr) {
    const want = new Map();
    for (const { leaf } of fr.turning) want.set(leaf, ["t", 0]);
    const put = (j, s, z) => { if (j >= 0 && j < les.length && !want.has(j)) want.set(j, [s, z]); };
    // the open pages, and a couple under each so the next turn has them ready
    for (let k = 0; k < 3; k++) put(fr.right + k, "f", 50 - k);
    if (mode === "spread") for (let k = 0; k < 3; k++) put(fr.left - k, "b", 50 - k);
    else for (let k = 0; k < 2; k++) put(fr.left - k, "f", 47 - k); // turned leaves wait face up under the pile
    const N = les.length;
    les.forEach((le, j) => {
      const [s, z] = want.get(j) ?? ["x", 0];
      if (le.state !== s) {
        if (le.state === "t") for (const e of [le.clipF, le.unF, le.clipB, le.unB, le.back, le.crease, le.cast]) { e.style.transform = ""; e.style.opacity = ""; }
        le.root.className = `leaf ${s}`;
        le.state = s;
      }
      if (s === "t") { le.clipF.style.zIndex = String(100 + N - j); le.clipB.style.zIndex = String(300 + j); }
      else le.clipF.style.zIndex = le.clipB.style.zIndex = String(z);
    });
  }

  /** How far a leaf lifts about the spine at the middle of its turn, in radians. */
  const SPINE = 0.55;
  /** The reader's eye, above the middle of the book, in page coordinates. */
  let view = from2d([1, 0, 0, 1, 0, 0]);

  function bend(le, t) {
    const f = fold(t, W, H, top, L);
    const unclip = css(f.unclip);
    // the whole leaf lifts off the page about the spine, and the folded part stands up
    // further about the fold, like paper bound at one edge, all seen from above
    const lifted = mul4(view, hinge(0, 0, 0, -1, SPINE * Math.sin(Math.PI * t)));
    le.clipF.style.transform = css4(mul4(lifted, from2d(f.clip))); le.unF.style.transform = unclip;
    le.clipB.style.transform = css4(mul4(mul4(lifted, f.air), from2d(f.clip))); le.unB.style.transform = unclip;
    le.back.style.transform = css(f.back);
    // ...throwing its shadow on the leaf where it would lie flat, a little away from the lamp
    const sh = Math.sin(f.rise);
    le.cast.style.transform = css(mul(tr(4 + 10 * sh, 6 + 14 * sh), f.back));
    le.cast.style.opacity = (0.9 * sh).toFixed(3);
    // the crease: a band of shade and highlight along the fold, on the back
    const D = Math.hypot(W, H);
    const cw = Math.max(1, Math.min(f.depth, W * 0.5));
    le.crease.style.transform = css(mul(inv(f.back), box(f.frame, -cw, -D, cw, 2 * D)));
    le.crease.style.opacity = (0.35 + 0.65 * f.lift).toFixed(3);
    return f;
  }

  function render(fr) {
    const key = `${fr.turning.map((x) => x.leaf).join(",")}|${fr.right}|${fr.left}`;
    if (key !== shownKey) { shownKey = key; arrange(fr); }
    let nearest = null;
    for (const { leaf, t } of fr.turning) {
      const f = bend(les[leaf], t);
      if (leaf === fr.right - 1) nearest = { f, leaf };
    }
    // the lifted leaf's shadow on the page it's uncovering
    if (nearest) {
      const D = Math.hypot(W, H);
      const uw = Math.max(1, Math.min(nearest.f.depth * 0.9, W * 0.4) * (0.3 + 0.7 * nearest.f.lift));
      under.style.transform = css(box(nearest.f.frame, 0, -D, uw, 2 * D));
      under.style.opacity = (0.25 + 0.75 * nearest.f.lift).toFixed(3);
    } else under.style.opacity = "0";
    // a closed book sits in the middle of the desk, and slides over as its cover opens
    if (mode === "spread") {
      const open = fr.left >= 0 ? 1 : fr.turning.find((x) => x.leaf === 0)?.t ?? 0;
      bk.style.transform = `translateX(${(-(1 - open) * W) / 2}px)`;
      // the cover's own board lands on the left only as the cover does
      boardL.style.opacity = String(clamp((open - 0.82) / 0.18, 0, 1));
    } else bk.style.transform = "";
  }

  // --- moving ---------------------------------------------------------------------------

  let pos = 0, rest = 0;
  // anim: { kind: "to" | "flurry", from, to, t0, dur, ease }, or, following a scroll,
  // { kind: "follow", to, last }: the leaf eases after the wheel, so notchy wheels still turn smoothly
  let anim = null;
  let raf = 0;

  function loop() {
    raf = 0;
    if (!anim) return;
    const a = anim;
    const now = clock.now();
    if (a.kind === "follow") {
      const k = 1 - Math.exp(-Math.max(0, now - a.last) / 70);
      a.last = now;
      pos += (a.to - pos) * k;
      if (Math.abs(a.to - pos) < 2e-4) { pos = a.to; anim = null; }
      render(frameAt(pos));
      if (anim) raf = requestAnimationFrame(loop);
      return;
    }
    const u = Math.min(1, (now - a.t0) / a.dur);
    const e = a.ease(u);
    pos = a.from + (a.to - a.from) * e;
    render(a.kind === "flurry" ? flurryFrame(a.from, a.to, e) : frameAt(pos));
    if (u < 1) { raf = requestAnimationFrame(loop); return; }
    anim = null;
    if (Number.isInteger(a.to)) settle(a.to);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  /** where the book is heading: the end of the running turn, or where it lies */
  const heading = () => (anim && anim.kind !== "follow" && Number.isInteger(anim.to) ? anim.to : Math.round(pos));

  function go(to, dur, ease) {
    to = clamp(to, 0, max);
    const d = Math.abs(to - pos);
    if (o.still || d < 1e-4) {
      anim = null; pos = to; render(frameAt(to));
      if (Number.isInteger(to)) settle(to);
      return;
    }
    anim = { kind: "to", from: pos, to, t0: clock.now(), dur: dur ?? 160 + 460 * Math.min(d, 2.5), ease: ease ?? (d > 0.7 ? smooth : out) };
    kick();
  }

  /** Straight to a page: a flurry of leaves if it's more than one away. */
  function jump(to) {
    to = clamp(to, 0, max);
    const from = heading();
    if (o.still || Math.abs(to - from) <= 1) { top = false; return go(to); }
    top = false;
    pos = from;
    render(frameAt(from));
    const k = Math.min(Math.abs(to - from), 5);
    anim = { kind: "flurry", from, to, t0: clock.now(), dur: 480 + 130 * k, ease: smooth };
    kick();
  }

  const next = () => { top = false; go(heading() + 1); };
  const prev = () => { top = false; go(heading() - 1); };

  /** The book has come to rest open at k. */
  function settle(k) {
    rest = k; pos = k;
    render(frameAt(k));
    const faces = pagesAt(mode, k, n);
    const shown = faces.filter((p) => p > 0);
    where.textContent = shown.length ? `${shown.join("–")} / ${n}` : "cover";
    tocB.setAttribute("aria-label", shown.length ? `Contents. You're on page ${shown.join(" and ")} of ${n}` : "Contents");
    prevB.disabled = k <= 0;
    nextB.disabled = k >= max;
    stacks();
  }

  /** The thickness of paper under each side. */
  function stacks() {
    const lines = (count, dir) => {
      const k = Math.min(7, Math.ceil(count / 2));
      if (!k) return "none";
      return Array.from({ length: k }, (_, i) => `${dir * (i + 1)}px ${i + 1}px 0 ${i % 2 ? "#e6dfd0" : "#c9c0ad"}`).join(",");
    };
    const leftCount = mode === "spread" ? rest : 0;
    const rightCount = les.length - rest - 1;
    edgesR.style.boxShadow = lines(rightCount, 1);
    edgesR.style.opacity = rightCount >= 0 ? "1" : "0";
    edgesL.style.boxShadow = lines(leftCount - 1, -1);
    edgesL.style.opacity = leftCount > 0 ? "1" : "0";
  }

  // --- reading gestures -----------------------------------------------------------------

  // Wheel and trackpad: scrolling turns the leaves, the page following the
  // scroll part of the way; when the scrolling stops the page finishes turning
  // (or, if you scrolled back, falls back). Scroll on and the next leaf lifts.
  let wg = null; // { last, dir, to, done }
  let watching = 0;
  const watch = () => {
    watching = 0;
    if (!wg) return;
    if (clock.now() - wg.last > 200) endWheel();
    else watching = requestAnimationFrame(watch);
  };
  addEventListener("wheel", (e) => {
    if (e.ctrlKey) return; // pinch zoom
    e.preventDefault();
    if (anim?.kind === "flurry") return;
    const k = e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? H : 1;
    const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * k;
    if (!d) return;
    const now = clock.now();
    if (!wg || now - wg.last > 200) {
      // a fresh scroll picks the page up wherever it is, even mid-turn
      wg = { last: now, dir: 0, to: anim && anim.kind === "to" ? pos : anim?.kind === "follow" ? anim.to : pos, done: false };
      if (anim?.kind === "to") anim = null;
      top = false;
    }
    wg.last = now; wg.dir = Math.sign(d);
    if (!watching) watching = requestAnimationFrame(watch);
    if (o.still) { if (!wg.done) { wg.done = true; go(heading() + wg.dir); } return; }
    wg.to = clamp(wg.to + d / Math.max(420, 0.72 * H), 0, max);
    if (anim?.kind === "follow") anim.to = wg.to;
    else { anim = { kind: "follow", to: wg.to, last: now }; kick(); }
  }, { passive: false });
  function endWheel() {
    const g = wg;
    wg = null;
    if (!g || g.done) return;
    const lo = Math.floor(g.to + 1e-6), frac = g.to - lo;
    if (frac < 1e-4) return go(lo);
    // a little way along the way you were scrolling is enough to turn it
    go(g.dir > 0 ? (frac > 0.12 ? lo + 1 : lo) : (frac < 0.88 ? lo : lo + 1));
  }

  // Touch (and, in this pen, a mouse too): drag the page over, sideways or up; let go and
  // it finishes or falls back.
  let drag = null; // { id, mouse, x0, y0, p0, base, axis: "" | "x" | "y", trail: [time, pos][], to }
  let dragged = false;
  stage.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || drag || anim?.kind === "flurry") return;
    const mouse = e.pointerType === "mouse";
    if (mouse && (e.button !== 0 || e.target.closest("a, button, input, select, textarea, summary"))) return;
    drag = { id: e.pointerId, mouse, x0: e.clientX, y0: e.clientY, p0: pos, base: heading(), axis: "", trail: [], to: pos };
    dragged = false;
  });
  // a mouse held down on a page is picking it up, not selecting its words
  stage.addEventListener("selectstart", (e) => { if (drag?.mouse) e.preventDefault(); });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      stage.setPointerCapture(e.pointerId);
      dragged = true;
      anim = null;
      drag.p0 = pos;
      const y = drag.y0 - bk.getBoundingClientRect().top;
      top = drag.axis === "x" && y < H * 0.38;
    }
    const fwd = drag.axis === "x" ? -dx / (W * 0.9) : -dy / (Math.min(H, 760) * 0.55);
    const p = clamp(drag.p0 + fwd, Math.max(0, drag.base - 1), Math.min(max, drag.base + 1));
    // when the finger was there (the event's own time: a busy frame doesn't slow the flick)
    drag.trail.push([e.timeStamp, p]);
    while (drag.trail.length > 2 && e.timeStamp - drag.trail[0][0] > 120) drag.trail.shift();
    drag.to = p;
    if (o.still) return; // reduced motion: nothing curls; letting go turns the page at once
    pos = p;
    render(frameAt(p));
  });
  const release = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.id) return;
    const g = drag;
    drag = null;
    if (!g.axis) return;
    if (o.still) { if (!cancelled && Math.abs(g.to - g.base) > 0.08) go(g.base + Math.sign(g.to - g.base)); return; }
    const [a, b] = [g.trail[0], g.trail[g.trail.length - 1]];
    // how fast it was going as it left the finger, in leaves per ms; a finger that stopped has no flick
    const v = a && b && b[0] > a[0] && e.timeStamp - b[0] < 120 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
    let to = Math.round(pos);
    if (cancelled) to = g.base;
    else if (Math.abs(v) > 0.0009) to = v > 0 ? Math.ceil(pos - 1e-6) : Math.floor(pos + 1e-6);
    go(clamp(to, g.base - 1, g.base + 1));
  };
  stage.addEventListener("pointerup", (e) => release(e, false));
  stage.addEventListener("pointercancel", (e) => release(e, true));

  // Tap or click a page's outer edge to turn it; the cover opens anywhere.
  const spineAt = (x) => x - (bk.getBoundingClientRect().left + (mode === "spread" ? W : 0));
  stage.addEventListener("click", (e) => {
    if (dragged) { dragged = false; return; }
    const t = e.target;
    if (t.closest("a, button, canvas, img.fig, input, select, textarea, summary")) return;
    if (!document.getSelection()?.isCollapsed) return;
    const x = spineAt(e.clientX), y = e.clientY - bk.getBoundingClientRect().top;
    top = y < H * 0.38;
    if (rest === 0 && x > 0) return next();
    if (x > W * 0.7) next();
    else if (mode === "spread" ? x < -W * 0.7 : x < W * 0.3) prev();
  });

  // With a mouse, the corner lifts a little when you reach for it.
  let peek = null;
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || o.still || drag || wg || (anim && anim.kind === "flurry") || (anim && Number.isInteger(anim.to) && anim.to !== rest)) return;
    const x = spineAt(e.clientX), y = e.clientY - bk.getBoundingClientRect().top;
    const inside = y > 0 && y < H;
    const nextZone = inside && x > W * 0.7 && x < W && rest < max;
    const prevZone = inside && (mode === "spread" ? x < -W * 0.7 && x > -W : x < W * 0.3 && x > 0) && rest > 0;
    stage.style.cursor = nextZone || (prevZone && !(rest === 0)) ? "pointer" : "";
    const corner = (y > H - 120 || y < 120) && (nextZone ? x > W - 110 : prevZone && mode === "spread" && x < -W + 110);
    const want = corner ? rest + (nextZone ? 0.035 : -0.035) : null;
    if (want !== peek) {
      peek = want;
      if (want !== null) top = y < 120;
      go(want ?? rest, 280, out);
    }
  });
  stage.addEventListener("pointerleave", () => { if (peek !== null) { peek = null; go(rest, 280, out); } });

  // Keys, as in any reader.
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t.closest?.("input, textarea, select, [contenteditable]")) return;
    const onControl = !!t.closest?.("a, button");
    const k = e.key;
    let act = null;
    if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || (k === " " && !e.shiftKey && !onControl)) act = next;
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || (k === " " && e.shiftKey && !onControl)) act = prev;
    else if (k === "Home") act = () => jump(0);
    else if (k === "End") act = () => jump(max);
    if (act) { e.preventDefault(); act(); }
  });

  prevB.addEventListener("click", prev);
  nextB.addEventListener("click", next);
  tocB.addEventListener("click", () => jump(0));

  // The contents slip, and any link to a section: straight there, a flurry of pages.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;
    const p = pageOf(decodeURIComponent(a.hash.slice(1)), ids);
    if (p === undefined) return;
    e.preventDefault();
    jump(posOfPage(mode, p));
  });

  // Tabbing onto something on a page that's shut turns to that page.
  document.addEventListener("focusin", (e) => {
    const side = e.target.closest?.(".side");
    if (!side) return;
    const p = side === coverSide ? 0 : pages.indexOf(side) + 1;
    if (p < 0 || (p === 0 && side !== coverSide)) return;
    if (!pagesAt(mode, rest, n).includes(p)) jump(posOfPage(mode, p));
  });

  // A new screen shape: bind the pages again, keeping your place.
  let rz = 0;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = window.setTimeout(() => {
      const s = size();
      if (s.mode === mode && s.W === W && s.H === H) { bk.style.left = `${Math.round((s.aw - (mode === "spread" ? 2 * W : W)) / 2 + (mode === "single" ? 5 : 0))}px`; return; }
      build(pagesAt(mode, rest, n).find((p) => p > 0) ?? 0);
    }, 200);
  });

  build(0);

  // a handle for filming and measuring
  const api = {
    get pos() { return pos; },
    get rest() { return rest; },
    get max() { return max; },
    get mode() { return mode; },
    get pages() { return n; },
    go, jump, next, prev, clock,
    show(p, fromTop = false) { anim = null; top = fromTop; pos = p; render(frameAt(p)); },
    flurryAt(from, to, u) { anim = null; render(flurryFrame(from, to, u)); },
    settle,
  };
  window.book = api;
  return api;
}

// ===================================================================================
// The desk and the paper, painted by the game's own texture code (textures.ts, ink.ts).
// ===================================================================================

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
// darker figure. Frequencies are whole numbers over the tile so edges meet. Walnut.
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

// Grain for the paper, rendered once per paper. `tooth` scales the speckle,
// `foxing` is the colour of the few soft age stains.
function paperGrain(w, h, seed, tooth = 1, foxing = "rgba(170, 130, 60, 0.07)") {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  const img = g.createImageData(w, h);
  const r = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r();
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v < 0.5 ? 60 : 255;
    img.data[i + 3] = Math.floor(Math.pow(r(), 3) * 26 * tooth);
  }
  g.putImageData(img, 0, 0);
  // a few soft foxing stains
  for (let k = 0; k < 5; k++) {
    const x = r() * w, y = r() * h, rad = 30 + r() * 90;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, foxing);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return c;
}

// ===================================================================================
// main.ts: paint the desk and the paper, wait for the handwriting, bind the book.
// ===================================================================================

const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
root.style.setProperty("--wood", `url(${woodTexture(512, 5).toDataURL("image/jpeg", 0.82)})`);
root.style.setProperty("--grain", `url(${paperGrain(320, 320, 7).toDataURL()})`);

const fonts = ["400 18px Caveat", "700 18px Caveat", "400 18px 'Patrick Hand'", "400 12px 'Special Elite'"];
Promise.all(fonts.map((f) => document.fonts.load(f))).finally(() => {
  const book = openBook({ still });
  // Reduced motion: nothing moves, so hold one leaf partway over as a still picture of the
  // turn. Any turn, key or tap lays it flat again.
  if (still) { book.settle(1); book.show(1.4); }
  root.classList.add("ready");
});
