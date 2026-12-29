/** Spun type: every heading written by one thread.
 *
 * Every heading on a screen (page and project titles, the home words,
 * strung section headings, the titles of updates, posts, roles and
 * courses, the forks, prose headings, the 404) is not inked: when the
 * drawing reaches it, a thread of its hue comes along a line under the
 * word's feet and writes it, each letter in one stroke along its centre
 * line, straight up from the line and straight down to it, and runs on a
 * little past the last letter (trace.ts). A heading of several lines is
 * written as a weft goes: the first line left to right, the next back
 * right to left, turning at the side. The thread branches off the hion if
 * one runs near on the heading's own side, otherwise comes in from the
 * page's edge or from a little before the word; a heading strung on a
 * weft is written by the weft itself, which stops either side of it in
 * a knot (weave.ts), down from the knot before and up into the knot
 * after. Only body text is type.
 *
 * Most headings are strands like every other (skein.ts, the `title` kind: a
 * hot head on a slack rope, laid on the ground as it cools, the one
 * material), so a hover loop weaves over and under thread, and a thread
 * from a click winds through it. The real text stays where it was,
 * transparent from the moment the screen is built (shell.css `WRITTEN`),
 * so nothing shows before the thread writes it, and it still reads,
 * selects, finds and speaks as text.
 *
 * Two kinds of heading are written on a canvas of their own inside the
 * heading, with the skein's material and a head of their own, rather
 * than on the page's ground: a strung heading, whose black box keeps the
 * hions and the weft from showing through its words (the thread is drawn
 * over the box), and any heading inside something that slides over the
 * page (the resume's track across, `[data-cloth-hold]`), which slides
 * with it.
 *
 * This file measures and queues: it reads a heading's letters off the
 * page as a bitmap, a line at a time, in the real face (every heading is
 * set in the display face whatever its size: a thread has one weight,
 * and so has Aboreto), and hands the way in page px to the skein, which
 * keeps it, draws it, and asks again when the page is laid out anew; a
 * line's trace is kept, so asking again costs a lookup. A heading is
 * begun when the drawing reaches it, one per idle slot; a still screen
 * (reduced motion, a prism face) gets every heading written at once,
 * those in sight first.
 *
 * Never blank: a heading the thread cannot write (too small, nothing to
 * trace, an error) gets its chalk back (`data-spun-state="chalk"`); so
 * does every heading on the screen if the face is late or will not load;
 * and a heading left in sight unwritten is begun anyway, then given its
 * chalk. */
import { measured, still } from "./dom";
import { type Hue, type Pt, THREAD } from "./pastel";
import type { Pulse } from "./pulse";
import { joinLines, type Traced, traceWord } from "./trace";
import { smooth } from "./wind";

/** What the skein needs of a spun word: its way, its letters' stroke
 * width and size, in page px. The way begins a little before the first
 * letter and ends a little past the last; the skein adds the approach,
 * unless the way already has one (`knotted`: it comes from a weft). */
export interface Spun {
  way: Pt[];
  width: number;
  /** The font size (px): the letters' scale, for the rope and pace. */
  size: number;
  /** Where its words are (page px): an approach must not cross them. */
  box: { l: number; t: number; r: number; b: number };
  knotted: boolean;
}

/** `page` gives the page's box when it is needed (a read of the layout;
 * a heading whose reads were taken ahead needs none). */
export type Measure = (page: () => DOMRect) => Spun | null;

/** The one material, lent by the skein for a heading written on its own
 * canvas: a run of thread (pts are x,y pairs; `heat` per point warms it
 * toward a head) and the head's own light. */
export interface Material {
  run(ctx: CanvasRenderingContext2D, hue: Hue, w: number, pts: number[], base: number): void;
  /** How a title is written: its width and pace (px a second), for a way
   * this long at this size. */
  pace(spun: Spun, total: number): { w: number; speed: number; tail: number };
}

export interface Spinner {
  inscribe(el: HTMLElement, hue: Hue, measure: Measure): void;
  material(): Material;
}

interface SpunOptions {
  skein: Spinner;
  pulse: Pulse;
  /** Write every heading at once. */
  instant: boolean;
  signal: AbortSignal;
}

/** What a heading on a canvas of its own needs: the material and the
 * frame loop, not a screen's skein (the nav outlives every screen). */
export type LocalOptions = Omit<SpunOptions, "skein"> & { skein: Pick<Spinner, "material"> };

/** What is written by thread: every heading on a screen, and the titles
 * of updates (set as paragraphs). Kept in step with shell.css. */
export const WRITTEN = "h1, h2, h3, h4, h5, h6, .hion-tied__title";

/** And every label: eyebrows, dates, years and meta lines, tags and
 * charms, the words of pull-cords and links on, table heads, the home's
 * greeting and the other things said (the role line, the portrait's
 * "that's me", the foot's call). Only body text (paragraphs, intros,
 * summaries, captions, links inside prose) is type. Kept in step with
 * shell.css. */
export const LABELS =
  ".hion-eyebrow, .hion-meta, .hion-year, .hion-tag, .hion-pullcord, .hion-beads li, .hion-resume__when, .hion-end__link, .hion-prose th, .hion-foot__mail, .hion-hello, .hion-role, .hion-portrait__link, .hion-foot__call";

/** A label that hangs on a drop or a pull-cord of its own is written on a
 * canvas inside it (it swings), on from the knot its drop ends in: ink.ts
 * hangs such a drop at the label's left, before its first letter, and
 * notes where (`data-knot`, "x,y" px in the holder). */
export function knotOf(el: HTMLElement): Pt | null {
  const holder = el.closest<HTMLElement>("[data-ink]");
  const at = holder?.dataset.knot;
  if (!holder || !at) return null;
  // A name on the line is its charm's label (the charm also carries words
  // only a screen reader hears).
  if (!el.matches(".hion-charm__label") && (holder.textContent ?? "").trim() !== (el.textContent ?? "").trim()) return null;
  const [x, y] = at.split(",").map(Number);
  const hb = holder.getBoundingClientRect();
  const eb = el.getBoundingClientRect();
  return [hb.left + x - eb.left, hb.top + y - eb.top];
}

/** Below this font size a thread cannot write legibly. */
const SMALLEST = 15;
/** How long the face may take before every heading gets its chalk (ms). */
const FONT_WAIT = 2500;
/** How long a heading may sit in sight unwritten before it is begun
 * anyway, and again before it gets its chalk back (ms). */
const LATE = 2500;
/** How far either side of a strung heading's words its weft stops (px).
 * weave.ts knots the weft there. */
export const WEFT_GAP = 12;

export function spinType(root: HTMLElement, options: SpunOptions) {
  const words = headings(root);
  if (!words.length) return;
  const { signal } = options;
  let given = false;
  const giveUp = () => {
    if (given || signal.aborted) return;
    given = true;
    for (const el of words) chalk(el);
  };
  // The letters have to be the real face: a trace of a fallback would not
  // be the heading. Late or missing, every heading is type instead.
  const late = window.setTimeout(giveUp, FONT_WAIT);
  signal.addEventListener("abort", () => clearTimeout(late), { once: true });
  const family = getComputedStyle(words[0]).fontFamily;
  document.fonts.load(`40px ${family}`, "A").then(
    (faces) => {
      clearTimeout(late);
      if (given || signal.aborted) return;
      if (!faces.length) giveUp();
      else write(words, options);
    },
    () => {
      clearTimeout(late);
      giveUp();
    },
  );
}

const chalk = (el: HTMLElement) => {
  if (!el.dataset.spunState) el.dataset.spunState = "chalk";
};

/** What is written: every heading in the screen, or the marked words
 * inside it (the home words, one thread each), in document order. */
function headings(root: ParentNode): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const el of root.querySelectorAll<HTMLElement>(`main :is(${WRITTEN}), main [data-spun], :is(main, .hion-foot) :is(${LABELS})`)) {
    if (el.closest(".hion-sr, [hidden]")) continue;
    // A label inside something already written is written with it.
    if (el.matches(LABELS) && el.parentElement?.closest(`${WRITTEN}, ${LABELS}`)) continue;
    if (el.matches(WRITTEN) && el.querySelector("[data-spun]")) continue;
    if (!el.hasAttribute("data-spun") && el.closest("[data-spun]")) continue;
    if (!(el.textContent ?? "").trim()) continue;
    if (!out.includes(el)) out.push(el);
  }
  return out;
}

function write(words: HTMLElement[], options: SpunOptions) {
  const { signal } = options;
  const begun = new Set<HTMLElement>();
  const begin = (el: HTMLElement) => {
    if (begun.has(el) || signal.aborted) return;
    begun.add(el);
    try {
      spin(el, options);
    } catch {
      el.dataset.spunState = "chalk";
    }
  };
  // A heading per idle slot, a few while the slot has room (their reads
  // of the page share one measuring pass: dom.ts `measured`).
  const queue: HTMLElement[] = [];
  let waiting = false;
  const host = words[0].closest<HTMLElement>(".hion-page");
  const pump = (slot?: IdleDeadline) => {
    waiting = false;
    if (signal.aborted) return;
    // The next few words' reads, under one pass, for the slots to come.
    const ahead = queue.slice(0, 6).filter((el) => !prepared.has(el) && el.isConnected && !el.closest("[data-cloth-hold]") && !el.matches(".hion-strung"));
    if (ahead.length) {
      measured(host, () => {
        const page = host?.getBoundingClientRect();
        for (const el of ahead) prepared.set(el, read(el, page));
      });
    }
    for (let n = 0; queue.length && !signal.aborted && (!n || (n < 4 && (slot?.timeRemaining() ?? 0) > 4)); n++) begin(queue.shift()!);
    if (queue.length && !signal.aborted) {
      waiting = true;
      soon(pump);
    }
  };
  const want = (el: HTMLElement) => {
    if (begun.has(el) || queue.includes(el)) return;
    queue.push(el);
    if (!waiting) {
      waiting = true;
      soon(pump);
    }
  };
  if (options.instant) {
    // Those in sight now, the rest as the page has room.
    for (const el of words) if (near(el)) begin(el);
    for (const el of words) want(el);
    return;
  }
  for (const el of words) {
    // Begun when the drawing reaches it (it lights what it hangs in).
    const lit = el.closest<HTMLElement>("[data-reveal]") ?? el;
    if (!lit.hasAttribute("data-reveal") || lit.hasAttribute("data-lit")) {
      want(el);
      continue;
    }
    const watch = new MutationObserver(() => {
      if (!lit.hasAttribute("data-lit")) return;
      watch.disconnect();
      want(el);
    });
    watch.observe(lit, { attributes: true, attributeFilter: ["data-lit"] });
    signal.addEventListener("abort", () => watch.disconnect(), { once: true });
  }
  // Never left blank in sight: begun anyway, then given its chalk.
  const after = (ms: number, run: () => void) => {
    const timer = window.setTimeout(() => signal.aborted || run(), ms);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  };
  const sight = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target as HTMLElement;
      sight.unobserve(el);
      after(LATE, () => {
        if (el.dataset.spunState) return;
        begin(el);
        after(LATE, () => chalk(el));
      });
    }
  });
  for (const el of words) sight.observe(el);
  signal.addEventListener("abort", () => sight.disconnect(), { once: true });
}

const near = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.bottom > -innerHeight * 0.5 && r.top < innerHeight * 1.5;
};

const soon = (run: (slot?: IdleDeadline) => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(run, { timeout: 300 }) : setTimeout(run, 16);

/** One a task, back to back: a label untraced is tens of milliseconds,
 * and a row of them is tied at once; one task of them all is a hitch, a
 * task each is as good as together. */
const spreading: (() => void)[] = [];
function spread(run: () => void) {
  spreading.push(run);
  if (spreading.length > 1) return;
  const next = () => {
    try {
      spreading[0]?.();
    } finally {
      spreading.shift();
      if (spreading.length) setTimeout(next, 0);
    }
  };
  setTimeout(next, 0);
}

/** A heading's hue: its weft's (weave.ts), its own or its holder's, else
 * by turns down the screen (cyan, magenta, cyan). */
function hueOf(el: HTMLElement): Hue {
  const hue = el.dataset.weftHue ?? el.closest<HTMLElement>("[data-hue]")?.dataset.hue ?? el.dataset.spun;
  if (hue === "c" || hue === "m") return hue;
  const all = [...document.querySelectorAll(`main :is(${WRITTEN})`)];
  const i = all.indexOf(el.closest(WRITTEN) ?? el);
  return i % 2 ? "m" : "c";
}

function spin(el: HTMLElement, options: SpunOptions) {
  if (el.closest("[data-cloth-hold]") || el.matches(".hion-strung")) {
    writeLocal(el, hueOf(el), options);
    return;
  }
  const host = el.closest<HTMLElement>(".hion-page");
  const r = taken(el) ?? measured(host, () => read(el));
  const knot = el.matches(LABELS) ? r.knot : null;
  if (knot) {
    // On from its drop, in its drop's hue (the hue of the cord it hangs
    // from: weave.ts).
    const hue = el.closest<HTMLElement>("[data-ink]")?.dataset.hue === "m" ? "m" : "c";
    // Once its cord has grown to it and its drop down to the knot
    // (skein.ts ties it; shell.css grows the drop).
    const holder = el.closest<HTMLElement>("[data-reveal][data-ink]");
    if (!holder || options.instant) {
      writeLocal(el, hue, options, options.instant, knot, 0, r);
      return;
    }
    // A row is tied at once: every label's reads then, under one pass
    // (measured), and the writing one label a task (spread).
    const go = () => {
      if (options.signal.aborted || !el.isConnected) return;
      const now = measured(host, () => read(el));
      spread(() => options.signal.aborted || !el.isConnected || writeLocal(el, hue, options, false, now.knot ?? knot, 600, now));
    };
    if (holder.hasAttribute("data-tied")) go();
    else {
      const watch = new MutationObserver(() => {
        if (!holder.hasAttribute("data-tied")) return;
        watch.disconnect();
        go();
      });
      watch.observe(holder, { attributes: true, attributeFilter: ["data-tied"] });
      options.signal.addEventListener("abort", () => watch.disconnect(), { once: true });
    }
    return;
  }
  let first: Read | undefined = r;
  options.skein.inscribe(el, hueOf(el), (page) => {
    const t0 = performance.now();
    // Its reads were taken with its turn in the queue; asked again (the
    // page laid out anew), it reads afresh.
    const rd = first ?? taken(el) ?? measured(host, () => read(el, page()));
    first = undefined;
    const spun = measure(rd, "page");
    // For a look while developing: how long a heading takes to read.
    if (import.meta.env.DEV) performance.measure("hion:spun", { start: t0, detail: el.textContent });
    return spun;
  });
}

/** What a word's writing needs of the page: its boxes and the words in
 * them, its face. The one part that reads the layout, taken apart from
 * the tracing so several words' reads can share one pass (every pass
 * restyles the page: dom.ts `measured`). */
interface Read {
  /** The page's box and the word's own (viewport px, as the runs). */
  page: DOMRect;
  own: DOMRect;
  /** The knot its drop ends in (a hung label), its px. */
  knot: Pt | null;
  font: string;
  size: number;
  spacing: string;
  upper: boolean;
  runs: Run[];
  /** A strung heading's box. */
  strung: DOMRect | null;
  width: number;
}

function read(el: HTMLElement, page = el.closest(".hion-page")?.getBoundingClientRect() ?? el.getBoundingClientRect()): Read {
  const style = getComputedStyle(el);
  return {
    page,
    own: el.getBoundingClientRect(),
    knot: el.matches(LABELS) ? knotOf(el) : null,
    font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
    size: parseFloat(style.fontSize) || 0,
    spacing: style.letterSpacing,
    upper: style.textTransform === "uppercase",
    runs: textRuns(el),
    strung: el.matches(".hion-strung") ? (el.querySelector(".hion-strung__box")?.getBoundingClientRect() ?? null) : null,
    width: el.clientWidth,
  };
}

/** Reads taken ahead of a word's turn (the queue takes a few at once). */
const prepared = new WeakMap<HTMLElement, Read>();
function taken(el: HTMLElement) {
  const r = prepared.get(el);
  prepared.delete(el);
  return r;
}

/** Lines already traced, by everything that makes the bitmap: a page
 * laid out anew (a resize, a font swap elsewhere) asks again, and a
 * screen come back to is the same words. Kept in localStorage too (the
 * number in the key is the tracer's version): tracing is the dearest
 * thing a screen does on arrival (the names on the line alone are over
 * 100ms), and the same words in the same face trace the same way, so the
 * second visit traces nothing it has seen. A kept way is packed (deltas
 * at a tenth of a bitmap px, as a polyline string): about 1.5KB a line,
 * where its JSON was 6. */
const TRACED = 400;
const KEPT = "hion:traced:1";
interface Kept {
  w: number;
  l: number;
  p: string;
}
const traced = new Map<string, Traced | null>();
let kept: Map<string, Kept | null> | undefined;
function load() {
  if (kept) return kept;
  kept = new Map();
  try {
    const raw = localStorage.getItem(KEPT);
    if (raw) for (const [k, v] of JSON.parse(raw) as [string, Kept | null][]) kept.set(k, v);
  } catch {
    // Nothing kept, or nowhere to keep it: traced afresh.
  }
  return kept;
}
function recall(key: string) {
  const got = traced.get(key);
  if (got !== undefined) return got;
  const k = load().get(key);
  if (k === undefined) return undefined;
  const trace = k && { way: unpack(k.p), width: k.w, line: k.l };
  traced.set(key, trace);
  return trace;
}
let keeping = 0;
function keep(key: string, trace: Traced | null) {
  traced.set(key, trace);
  if (traced.size > TRACED) traced.delete(traced.keys().next().value!);
  const all = load();
  all.set(key, trace && { w: trace.width, l: trace.line, p: pack(trace.way) });
  while (all.size > TRACED) all.delete(all.keys().next().value!);
  if (keeping) return;
  keeping = window.setTimeout(() => {
    keeping = 0;
    try {
      localStorage.setItem(KEPT, JSON.stringify([...all]));
    } catch {
      // Full, or not allowed: this visit's traces live in memory only.
    }
  }, 2500);
}

/** A way as a string: each coordinate's change from the last, in tenths,
 * five bits a character (the polyline way). */
function pack(way: Pt[]) {
  let out = "";
  let px = 0;
  let py = 0;
  const put = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    for (; n >= 0x20; n >>= 5) out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
    out += String.fromCharCode(n + 63);
  };
  for (const [x, y] of way) {
    const ix = Math.round(x * 10);
    const iy = Math.round(y * 10);
    put(ix - px);
    put(iy - py);
    px = ix;
    py = iy;
  }
  return out;
}

function unpack(s: string): Pt[] {
  const out: Pt[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < s.length; ) {
    const take = () => {
      let n = 0;
      let shift = 0;
      let b: number;
      do {
        b = s.charCodeAt(i++) - 63;
        n |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      return n & 1 ? ~(n >> 1) : n >> 1;
    };
    x += take();
    y += take();
    out.push([x / 10, y / 10]);
  }
  return out;
}

/** The face's descent, by font. */
const descents = new Map<string, number>();
function descentOf(font: string) {
  let d = descents.get(font);
  if (d === undefined) {
    const probe = document.createElement("canvas").getContext("2d");
    if (!probe) return 0;
    probe.font = font;
    d = probe.measureText("Hg").fontBoundingBoxDescent;
    descents.set(font, d);
  }
  return d;
}

/** The heading's letters, read off the page a line at a time and traced,
 * as one way in page px. Null when there is nothing to write. */
export function measure(rd: Read, rel: "page" | "own"): Spun | null {
  const page = rel === "page" ? rd.page : rd.own;
  const { font, size, runs } = rd;
  if (size < SMALLEST) return null;
  // Drawn large enough that a stroke is about five pixels, which thins
  // cleanly; a big word is drawn as it is.
  const scale = Math.max(1, Math.min(4, 5 / (size * 0.058)));
  const room = Math.round(size * 0.12) + 6;
  if (!runs.length) return null;
  // The letters as they are set (a label is set in capitals by CSS).
  if (rd.upper) for (const run of runs) run.text = run.text.toUpperCase();
  // Where the words sit is read from the bottom of their boxes (the
  // baseline is that less the face's descent): the top of a text box can
  // carry a line's extra height.
  const descent = descentOf(font);
  const lines: Run[][] = [];
  for (const run of runs) {
    const line = lines.find((ln) => Math.abs(ln[0].rect.bottom - run.rect.bottom) < run.rect.height * 0.5);
    if (line) line.push(run);
    else lines.push([run]);
  }
  lines.sort((a, b) => a[0].rect.bottom - b[0].rect.bottom);
  const ways: { way: Pt[]; line: number }[] = [];
  const widths: number[] = [];
  lines.forEach((line, k) => {
    // Every other line is written back, right to left.
    const back = k % 2 === 1;
    const l = Math.min(...line.map((r) => r.rect.left));
    const r = Math.max(...line.map((r) => r.rect.right));
    const baseline = line[0].rect.bottom - descent;
    // Room above the baseline for the capitals, below for a tail.
    const t = baseline - size * 1.05;
    const w = Math.ceil((r - l + room * 2) * scale);
    const h = Math.ceil((size * 1.4 + room * 2) * scale);
    if (w < 4 || h < 4 || w * h > 4e6) return;
    const key = [font, rd.spacing, scale, back ? "<" : ">", ...line.map((run) => `${(run.rect.left - l).toFixed(1)}:${run.text}`)].join("|");
    let trace = recall(key);
    if (trace === undefined) {
      trace = traceLine(line, { font, spacing: rd.spacing, scale, room, l, w, h, top: baseline - t + room, back });
      keep(key, trace);
    }
    if (!trace) return;
    const toPage = ([x, y]: Pt): Pt => [x / scale - room + l - page.left, y / scale - room + t - page.top];
    ways.push({ way: trace.way.map(toPage), line: toPage([0, trace.line])[1] });
    widths.push(trace.width / scale);
  });
  if (!ways.length) return null;
  let way = joinLines(ways, Math.max(6, size * 0.22));
  if (way.length < 4) return null;
  widths.sort((a, b) => a - b);
  // Strung on a weft: written by the weft, down from the knot it stops in
  // before the words, and (when it ends on that side) up into the knot
  // after.
  let knotted = false;
  const { strung } = rd;
  if (strung) {
    const first = runs.reduce((a, b) => (b.rect.top < a.rect.top ? b : a)).rect;
    const y = first.top + first.height * 0.56 - page.top;
    const from: Pt = [strung.left - WEFT_GAP - page.left, y];
    const to: Pt = [strung.right + WEFT_GAP - page.left, y];
    way = [from, ...way];
    if (ways.length % 2) way = [...way.slice(0, -1), to];
    knotted = true;
  }
  const box = {
    l: Math.min(...runs.map((r) => r.rect.left)) - page.left,
    t: Math.min(...runs.map((r) => r.rect.top)) - page.top,
    r: Math.max(...runs.map((r) => r.rect.right)) - page.left,
    b: Math.max(...runs.map((r) => r.rect.bottom)) - page.top,
  };
  return { way, width: widths[Math.floor(widths.length / 2)], size, box, knotted };
}

/** One line's letters as a bitmap, traced (written back: mirrored, traced,
 * and turned round again). Bitmap px. */
function traceLine(
  line: Run[],
  o: { font: string; spacing: string; scale: number; room: number; l: number; w: number; h: number; top: number; back: boolean },
): Traced | null {
  const canvas = document.createElement("canvas");
  canvas.width = o.w;
  canvas.height = o.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.setTransform(o.scale, 0, 0, o.scale, 0, 0);
  ctx.font = o.font;
  if ("letterSpacing" in ctx) (ctx as { letterSpacing: string }).letterSpacing = o.spacing;
  ctx.fillStyle = "#000";
  ctx.textBaseline = "alphabetic";
  for (const run of line) ctx.fillText(run.text, run.rect.left - o.l + o.room, o.top);
  const data = ctx.getImageData(0, 0, o.w, o.h).data;
  const mask = new Uint8Array(o.w * o.h);
  for (let y = 0; y < o.h; y++) {
    for (let x = 0; x < o.w; x++) {
      const from = y * o.w + (o.back ? o.w - 1 - x : x);
      mask[y * o.w + x] = data[from * 4 + 3] > 128 ? 1 : 0;
    }
  }
  const trace = traceWord(mask, o.w, o.h, 16 * o.scale, 28 * o.scale, THREAD * o.scale);
  if (!trace || !o.back) return trace;
  return { ...trace, way: trace.way.map(([x, y]) => [o.w - 1 - x, y]) };
}

interface Run {
  text: string;
  rect: DOMRect;
}

/** The heading's text, a stretch per line it sits on (viewport px). */
function textRuns(el: HTMLElement, all = false): Run[] {
  const runs: Run[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    // Hidden inside it (a screen reader's words, an icon's); a label that
    // is itself hidden from a screen reader (the years round a role, which
    // its date line says) is still drawn.
    const hidden = node.parentElement?.closest(all ? ".hion-sr, [hidden]" : ".hion-sr, [hidden], [aria-hidden='true']");
    if (hidden && hidden !== el && el.contains(hidden)) continue;
    for (const match of text.matchAll(/\S+/g)) {
      const from = match.index;
      const to = from + match[0].length;
      for (const [start, end] of lineRuns(range, node, from, to)) {
        range.setStart(node, start);
        range.setEnd(node, end);
        const rect = range.getClientRects()[0];
        if (!rect || rect.width < 1) continue;
        runs.push({ text: text.slice(start, end), rect });
      }
    }
  }
  range.detach();
  // All it shows is hidden from a screen reader (a date line whose words
  // are said elsewhere): that is what is drawn.
  if (!runs.length && !all) return textRuns(el, true);
  return runs;
}

/** The stretches of [from, to) in a text node that sit on one line each
 * (a word broken at a hyphen). */
function lineRuns(range: Range, node: Node, from: number, to: number): [number, number][] {
  range.setStart(node, from);
  range.setEnd(node, to);
  if (range.getClientRects().length < 2) return [[from, to]];
  const runs: [number, number][] = [];
  let start = from;
  let bottom: number | undefined;
  for (let i = from; i < to; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    if (bottom !== undefined && Math.abs(rect.bottom - bottom) > rect.height / 2) {
      runs.push([start, i]);
      start = i;
    }
    bottom = rect.bottom;
  }
  runs.push([start, to]);
  return runs;
}

/** A label's way, on from a knot (its drop's end, a strand beside it):
 * down from it into the line under the letters' feet and along that to
 * where the first letter rises, the lead before the knot given up; or, a
 * knot over the word itself, round above the first letter and down into
 * the line before it, never through a letter. */
function onFrom(from: Pt, way: Pt[]): Pt[] {
  const line = way[0][1];
  let rise = 0;
  while (rise < way.length - 2 && Math.abs(way[rise + 1][1] - line) < 2) rise++;
  const [fx, fy] = from;
  if (fx > way[rise][0] + 4) {
    return [from, [way[0][0] - 2, fy + (line - fy) * 0.3], [way[0][0] - 3, line - 8], ...way];
  }
  let k = 0;
  while (k < rise && way[k][0] <= fx + 5) k++;
  if (Math.abs(fy - line) <= 12) return [from, ...way.slice(k)];
  return [...bend(from, line), ...way.slice(k)];
}

/** Straight down from a knot to the line at y and into it, turning a
 * tight corner (as the thread turns at every letter's foot): dense enough
 * that the curve laid through it does not swing out into a bracket. */
function bend([x, y0]: Pt, y: number): Pt[] {
  const r = 5;
  const out: Pt[] = [];
  for (let yy = y0; yy < y - r; yy += 4) out.push([x, yy]);
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI - (k / 6) * (Math.PI / 2);
    out.push([x + r + Math.cos(a) * r, y - r + Math.sin(a) * r]);
  }
  return out;
}

/** Where a thread of the resume's track runs beside a label on it, level
 * with y (the label's own px): the circle a year sits in (its pad, weave.ts
 * `data-orbit-pad`), or the strand down the left of the role it is in. */
function strandBeside(el: HTMLElement, y: number): Pt | null {
  if (!el.closest("[data-cloth-hold]")) return null;
  if (el.hasAttribute("data-orbit")) {
    const pad = parseFloat((el.dataset.orbitPad ?? "34,30").split(",")[0]);
    return [-pad + 4, y];
  }
  const role = el.closest<HTMLElement>("[data-spine='loop']");
  if (!role) return null;
  return [role.getBoundingClientRect().left - el.getBoundingClientRect().left, y];
}

/* ---------- The names on the line ---------- */

/** The names hanging from the line at the top, written by thread like
 * every label, each on from the knot its charm's drop ends in (ink.ts),
 * in its hue. Once, when the shell mounts (the line stays from screen to
 * screen); at once on a still screen. A name the face cannot write keeps
 * its chalk. */
export function spinNav(nav: HTMLElement, options: LocalOptions) {
  const labels = [...nav.querySelectorAll<HTMLElement>(".hion-charm__label, .hion-pull__label")];
  if (!labels.length) return;
  const { signal } = options;
  const late = window.setTimeout(() => labels.forEach(chalk), FONT_WAIT);
  signal.addEventListener("abort", () => clearTimeout(late), { once: true });
  document.fonts.load(`40px ${getComputedStyle(labels[0]).fontFamily}`, "A").then(
    (faces) => {
      clearTimeout(late);
      if (signal.aborted) return;
      const write = (el: HTMLElement) => {
        const knot = faces.length ? knotOf(el) : null;
        const hue = el.closest<HTMLElement>("[data-hue]")?.dataset.hue === "m" ? "m" : "c";
        if (!knot) chalk(el);
        else {
          try {
            writeLocal(el, hue, options, options.instant, knot);
          } catch {
            el.dataset.spunState = "chalk";
          }
        }
      };
      // One a task (all of them in one was a hitch on arrival).
      for (const el of labels) {
        if (el.getClientRects().length) {
          spread(() => signal.aborted || write(el));
          continue;
        }
        // Folded away (the menu on a phone): written when it is first let
        // down, once its drop has hung.
        const shown = new ResizeObserver(() => {
          if (!el.getClientRects().length) return;
          shown.disconnect();
          const timer = window.setTimeout(() => signal.aborted || write(el), 120);
          signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
        });
        // (An inline label has no box of its own to watch: its item's.)
        shown.observe(el.closest("li") ?? el.parentElement ?? el);
        signal.addEventListener("abort", () => shown.disconnect(), { once: true });
      }
    },
    () => labels.forEach(chalk),
  );
}

/* ---------- A heading that slides: written on its own canvas ---------- */

/** What a heading written on its own canvas keeps to be written again. */
interface Watch {
  hue: Hue;
  options: LocalOptions;
  /** The width it was written at. */
  width: number;
  /** It was written on from a knot, and is again. */
  hadFrom: boolean;
}

const watchers = new WeakMap<HTMLElement, Watch>();
const RESIZE_WAIT = 220;

function watchLocal(el: HTMLElement, state: Watch) {
  watchers.set(el, state);
  let timer = 0;
  const resized = new ResizeObserver(() => {
    if (state.options.signal.aborted || el.clientWidth === state.width) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (state.options.signal.aborted || !el.isConnected || el.clientWidth === state.width) return;
      writeLocal(el, state.hue, state.options, true, state.hadFrom && knotOf(el) ? knotOf(el)! : undefined);
    }, RESIZE_WAIT);
  });
  resized.observe(el);
  state.options.signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      resized.disconnect();
      watchers.delete(el);
    },
    { once: true },
  );
}

/** Write a heading inside something that moves over the page on a
 * canvas of its own, with the skein's material and a head of its own (on
 * the screen's one frame loop), then let it lie cold. Written again,
 * settled, if the heading is laid out anew. */
function writeLocal(el: HTMLElement, hue: Hue, options: LocalOptions, settled = options.instant, from?: Pt, delay = 0, given?: Read) {
  const { signal } = options;
  const material = options.skein.material();
  // Where it rests, not where a swing has it (dom.ts `measured`): every
  // read of the page first, then the writes, so nothing is laid out twice.
  // Reads already taken (a row tied at once) need no pass at all.
  const host = el.closest<HTMLElement>(".hion-page");
  const t0 = performance.now();
  let spun: Spun | null = null;
  let width = 0;
  if (given) {
    spun = measure(given, "own");
    width = given.width;
  } else {
    measured(host, () => {
      const rd = read(el);
      spun = measure(rd, "own");
      width = rd.width;
      // Riding the resume's track: on from the track's own threads, the
      // circle round a year or the strand down the role's side.
      if (spun && !from && !spun.knotted) from = strandBeside(el, spun.way[0][1]) ?? undefined;
    });
  }
  if (import.meta.env.DEV) performance.measure("hion:spun", { start: t0, detail: el.textContent });
  el.querySelector(":scope > .hion-spun-local")?.remove();
  if (!spun) {
    el.dataset.spunState = "chalk";
    return;
  }
  el.dataset.spunState = "spun";
  el.setAttribute("data-spun-local", "");
  // For a hover: the other hion weaves through it (skein.ts).
  el.dataset.spunHue = hue;
  const lead = 36;
  // From the knot its drop ends in (a hung label), straight down into the
  // line under its feet; from the knots its weft stops in (strung); else
  // in along the line.
  const way = smooth(spun.knotted ? spun.way : from ? onFrom(from, spun.way) : [[spun.way[0][0] - lead, spun.way[0][1] + 2], ...spun.way], 4);
  const arcs = [0];
  for (let k = 1; k < way.length; k++) arcs.push(arcs[k - 1] + Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]));
  const total = arcs[arcs.length - 1];
  const { w, speed } = material.pace(spun, total);
  let l = Infinity;
  let t = Infinity;
  let r = -Infinity;
  let b = -Infinity;
  for (const [x, y] of way) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  }
  const pad = w * 4 + 10;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.className = "hion-spun-local";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = Math.ceil((r - l + pad * 2) * dpr);
  canvas.height = Math.ceil((b - t + pad * 2) * dpr);
  Object.assign(canvas.style, {
    width: `${Math.ceil(r - l + pad * 2)}px`,
    height: `${Math.ceil(b - t + pad * 2)}px`,
    left: `${l - pad}px`,
    top: `${t - pad}px`,
  });
  el.append(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    // No canvas to write on: the heading gets its chalk back.
    canvas.remove();
    el.removeAttribute("data-spun-local");
    el.dataset.spunState = "chalk";
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, (pad - l) * dpr, (pad - t) * dpr);
  const at = (s: number): Pt => {
    let i = 1;
    while (i < arcs.length - 1 && arcs[i] < s) i++;
    const u = (s - arcs[i - 1]) / (arcs[i] - arcs[i - 1] || 1);
    return [way[i - 1][0] + (way[i][0] - way[i - 1][0]) * u, way[i - 1][1] + (way[i][1] - way[i - 1][1]) * u];
  };
  // Written up to s, as it will lie: one line, no hot head, no glow.
  const paint = (s: number) => {
    ctx.clearRect(l - pad, t - pad, r - l + pad * 2, b - t + pad * 2);
    const pts: number[] = [];
    for (let k = 0; k < way.length && arcs[k] <= s; k++) pts.push(way[k][0], way[k][1]);
    if (s > 0 && s < total) pts.push(...at(s));
    if (pts.length >= 4) material.run(ctx, hue, w, pts, 1);
  };
  // Laid out anew (the track fits its roles to the window): written
  // again, settled, once the window has stopped moving. One observer an
  // element, kept across rewrites.
  const watch = watchers.get(el);
  if (watch) Object.assign(watch, { hue, options, width, hadFrom: !!from });
  else watchLocal(el, { hue, options, width, hadFrom: !!from });
  if (settled || signal.aborted) {
    paint(total);
    still(canvas);
    return;
  }
  let s = 0;
  const task = options.pulse.add((now, dt) => {
    if (signal.aborted || !canvas.isConnected) return false;
    // A persistent navigation label may still be drawing when motion stops.
    if (options.instant) s = total;
    if (s < total) {
      // Eased in and out, nearly steady between.
      const ease = Math.min(1, 0.35 + s / 60, 0.35 + (total - s) / 80);
      s = Math.min(total, s + (speed * ease * (0.92 + 0.08 * Math.sin(now * 0.0021)) * dt) / 1000);
    }
    paint(s);
    if (s < total) return true;
    still(canvas);
    return false;
  });
  if (delay) task.wakeIn(delay);
  else task.wake();
}
