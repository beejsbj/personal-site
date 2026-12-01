# Centre line: a word thinned and written by one thread

Pen: <https://codepen.io/editor/beejsbj/pen/01a23027-ed36-7386-86d9-cd6be3eeb877>

An experiment: type a word and watch it reduced to its centre line, then written by one thread. The
word is drawn on a canvas with `fillText` and read back as a bitmap (alpha over 128 is ink). Zhang-Suen
thinning strips it pass after pass to a skeleton one pixel wide. Thinning leaves short spurs at corners
and serifs; `prune()` takes off any run from an end to a junction that is shorter than the slider. Then
`traceWord()` reads the skeleton as a graph and finds one way through the whole word: each letter in one
stroke, depth first, up from a line under the letters' feet and back down to it. A canvas of its own
writes that way at a hand's pace, as one flat cyan line 3px wide on black.

| Plate | What it shows |
|---|---|
| 1 · Ink | The bitmap the letters became |
| 2 · Thinned | The Zhang-Suen skeleton (cyan) over the ink |
| 3 · Spurs off | The skeleton in magenta with what `prune()` keeps over it in cyan, so the magenta comes off |
| 4 · One thread | The traced way, smoothed and written. **Write it** writes it again |

The sample words each test something `traceWord()` handles. **Résumé** has accents, which are marks
hung clear of the line, tied to the nearest letter and drawn out from it and back. **Hello!** has a
"!", drawn as a ring with a narrow loop above it, because a single line there reads as an I.
**Zhang-Suen** has a hyphen tied to a letter, and is long enough that the word is set smaller and drawn
up to 4x for thinning.

## Origin

Built for the Hion lens of Burooj's personal site in October 2026, by his agents (Otto and Claude)
under his direction. In Hion every heading is written by a thread instead of being set in type. The pen
is pinned to `beejsbj/personal-site`, branch `main`, commit `87b5138` (22 November 2026). The work is
merged and live.

- `src/prism/shells/hion/trace.ts`: `thin()`, `prune()`, the graph and the one-stroke walk
  (`traceWord()`). It was written in `9eae022` (Otto, 16 October 2026, "Write Hion's titles with one
  thread instead of weaving them"), refined in `b279dc7` (Otto, 17 October) and last changed in
  `6f7dace` (Claude, 17 October, "Trace a bowl's foot from its middle, not its corners").
- `src/prism/shells/hion/spun.ts`: `measure()` (the drawing scale and margin), `traceLine()` (the
  bitmap read) and `writeLocal()` (a heading written on a canvas of its own). Its resize debounce came
  from `0d15397` (Claude, 26 October).
- `src/prism/shells/hion/wind.ts` `smooth()`, `pastel.ts` (the hion colours and `THREAD`) and
  `skein.ts` (`writing()`, `tone()`, `strokeRun()`). Every thread has been drawn flat since `fd1d242`
  (Claude, 20 October, "Draw every Hion thread flat: no glow, no taper").

It builds on T. Y. Zhang and C. Y. Suen, "A fast parallel algorithm for thinning digital patterns",
*Communications of the ACM* 27(3), 1984 (https://doi.org/10.1145/357994.358023). The word is set in
Aboreto (The Aboreto Project Authors, https://github.com/domija/Aboreto, SIL OFL 1.1), Hion's display
face.

## Files

- `pen.html`, `pen.css`, `pen.js`: the demo split into CodePen's three panes. With `pen.json` (title,
  description, tags, the font stylesheet), **these are the source.**
- `index.html`: the demo as one file. Open it directly in a browser (it fetches the font from the CDN).
- `codepen-prefill.html`: opens the demo as a new, unsaved pen on CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a
  pen file, run `node labs/centreline-text/sync.mjs`. `--pen2 <dir>` also writes the three files of a
  CodePen 2.0 pen. It comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1280×900 capture 1.5 seconds after load, with "Hion" written.

`pen.js` is in sections: `trace.ts` whole (its TypeScript types stripped, without `joinLines`), then
`smooth()`, the thread's material and pace, the bitmap read and cache, and the demo. The types were
stripped with Node's `stripTypeScriptTypes`, keeping the layout and comments. esbuild's whitespace and
syntax minification of the stripped file and of the original `trace.ts` give identical code. The only
changes are the two listed below.

## CDN

- Aboreto from `@fontsource/aboreto@5.3.0` on jsDelivr
  (`https://cdn.jsdelivr.net/npm/@fontsource/aboreto@5.3.0/index.css`), the same package and version
  the site uses. There are no scripts.

## Differences from the original

The thinning, pruning, graph, walk and smoothing are the original functions with the original numbers.
These are the changes:

- **`traceWord()` takes a `spur` argument** for the slider. When it is left out, the original rule
  `max(2, round(stroke width × 1.4))` applies, and that is the slider's **Auto** value. That one line
  and the doc comment are the only edits to `trace.ts`'s code. `joinLines()` (a heading of several
  lines written as a weft goes) is left out because the pen writes one line.
- **Plates 1 to 3 are for the demo.** On the site the bitmap, the skeleton and the pruned spurs are
  never shown. The magenta for spurs is the second hion colour, used here as a marker. The thread
  itself is cyan.
- **The word comes from a text field, not a heading.** `measure()` reads a heading's lines and font
  off the page. The pen sets the field's text in `400 <size>px Aboreto` with Hion's display track
  (0.02em), as large as the plate allows between 96px and 40px, and measures its width with
  `measureText`. The scale (`5 / (size × 0.058)`, from 1 to 4), the margin (`size × 0.12 + 6`), the
  bitmap height (`size × 1.4` plus the margins), the 4-megapixel cap, the alpha threshold, the
  lead and tail (16 and 28px times the scale) and the bead width (`THREAD × scale`) are the original's.
  Mirroring alternate lines is dropped (one line).
- **The writing is `writeLocal()`'s**: in along the line from 36px before the word, smoothed every 4px,
  paced by `writing()` (1.1 to 3s for a heading), eased in and out, with the same small wobble and a
  64ms frame cap. Each frame draws the line flat up to the head, with no hot head and no glow, as at
  `87b5138`. The site's skein (the rope that sways behind a head, the approach off a hion or a weft, the
  twin thread for "said" words) is not carried. The pen's frame loop is `requestAnimationFrame` rather
  than the site's shared pulse, and it stops when the word is written.
- **Guards kept:** traces are cached by everything that makes the bitmap (with the spur length added
  to the key), up to 400, but in memory only, since the site's `localStorage` copy is dropped. A resize
  traces the word again, settled, 220ms after the plate's width stops changing. The writing begins
  when its plate comes into sight. Reduced motion shows the thread whole and disables **Write it**, and
  this updates live. A word with nothing to trace is shown in chalk (the hue at 62%), without the
  site's paper-tooth texture.
- **A late face is handled differently.** The site waits 2.5s for the face and then gives every
  heading its chalk, because a trace of a fallback face would not be the heading. The pen traces the
  fallback (Georgia) instead, says so in the readout, and traces again when Aboreto arrives.
- **Added for the demo:** the sample-word chips, the spur slider and **Auto**, **Write it**, the
  readout (ink, centre line, stroke width, spur pixels taken off, thread length and time), and the
  labelled plates. The page uses Hion's black paper and colours. Body text is in Georgia, Hion's
  fallback serif; Literata is not loaded.
- The task brief called the skeleton "glowing". At `87b5138` Hion draws every thread flat (`fd1d242`),
  so the pen does too, and the brightness comes only from the light hue on black.

## Checked

Checked in headless Chromium (Playwright) at 1280×900 and 390×844, with motion and with reduced
motion. There were no console errors or uncaught exceptions. A script of its own also checked:

- the writing in progress and then done;
- each sample word;
- the slider at 0, 30 and back, and **Auto**;
- an empty field, and a word with no ink, which falls back to chalk;
- the resize debounce: one re-trace after five quick resizes;
- the thread waiting until its plate is scrolled into sight;
- the face blocked (Georgia right away) and the face held for 4s (Georgia at 2.5s, then Aboreto,
  settled).

The pen was not checked in Safari or Firefox. Canvas `letterSpacing` is guarded with an `in` test, as in
the original. Where it is missing the word is set without the 0.02em track.

The next pen in this line could be the site's skein: a hot head on a slack rope that lags on turns,
writing the word off a passing hion.
