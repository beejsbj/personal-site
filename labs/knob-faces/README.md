# Knob faces: Paper Pie and LED Collar

An experiment: two faces for EmotiTone's knob, each shown in range, boolean and options mode, in brass
and in ivory. The knob shell and its vertical drag are shared; each face only paints the knob's state.

- **Paper Pie.** The value is a solid wedge of paper laid on a dark plate. `--lab-pie-sweep` is
  registered with `@property` as an `<angle>`, so `conic-gradient(from var(--pie-from), paper 0
  var(--lab-pie-sweep), transparent …)` eases from one angle to the next with a plain 220ms CSS
  transition (`--ease-swing`). Range sweeps up to 270° from 225°; options become equal slices cut with a
  `repeating-conic-gradient`, the chosen one in paper; boolean is the whole disc or an empty plate. A
  hard `drop-shadow(1.5px 2px 0)` and a -0.8° rotation make it cut paper. Brass wedges are two-tone.
- **LED Collar.** Fifteen 6.4-unit SVG squares on a 270° sweep at radius 44 around a dark dome. Each has
  a fixed tilt (`angle + (index × 37 mod 11) − 5`) so the ring reads as hand-cut, and a
  `transition-delay` 14ms longer than the last, so the light chases round the collar. Lit chads take
  `currentColor` with a `drop-shadow` glow (2.5px, or 3px for brass). Options light one group of chads.
  The centre is the production knob's: a number and unit, a ball that swells on a bounce curve (brass
  when on), or the option's name.

## Origin

EmotiTone (`beejsbj/emotitone-solfrege`), September 2026, made by Burooj's agents under his direction.

- **Paper Pie**: `src/style-guide/lab/primitives/knob/PaperPieFace.vue`, written by Otto in `76ec00a7`
  (26 September 2026, "Primitives lab directions and benches") on `design/lab-primitives`, and cut in
  the next day's lab review (`39810e25`). It never merged; this port reads it at `39810e25^`. The bench
  values (Volume 64, Sync, Mode in seven modes; Release 3.5s, Latch, Shape) are from `KnobBench.vue` at
  the same commit.
- **LED Collar**: the lab's `LedCollarFace.vue` (same commit), adopted into the production Analog knob by
  Burooj in `1754ab33` (29 September 2026, PR #112). This port follows the adopted
  `src/components/primatives/Knob/KnobFace.vue` and its `RangeKnob`, `BooleanKnob` and `OptionsKnob` at
  `1754ab33`, on `main`. The only later change to the collar is `d501f9b3`, which swaps the unlit chad
  fill for a contrast token.
- The drag is `src/components/primatives/Knob/index.vue` at `1754ab33`, which carries the same
  sensitivity code Burooj wrote by hand in July 2025 (see `labs/ring-knobs`).

Nothing here builds on anyone else's code.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's panes. With `pen.json` (title,
  description, tags, CDN styles), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen
  file, run `node labs/knob-faces/sync.mjs`. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: a 1280×900 capture.

## CDN

- Oswald 500, 600 and 700 from `@fontsource/oswald@5.2.5` (jsDelivr).

## Differences from the original

- Vue became plain JS. `PaperPieFace` and `LedCollarFace` are functions that paint from LabKnob's
  face props (role, tone, value, display, unit, active, option index and labels), computed the same way.
  The CSS rules and every value in them are the originals'.
- In the lab, Paper Pie painted over a hidden production knob that owned the gesture and label. Here
  both faces sit in one plain knob shell (`instrument-control`: the label at 18cqi, 3cqi below).
- The gesture is the production algorithm for range, boolean and options: the 5px tap threshold, the
  vertical-or-horizontal decision (a mostly horizontal drag is left alone), the step accumulator with
  steps counted from `min`, and the 15px option threshold with a 100ms debounce. Mouse and touch
  listeners became pointer events with one tap path. Dropped: the horizontal scrolling of a parent
  `.action-scroll`, the DragValue readout that followed the finger, haptics (off in the lab anyway),
  the context bounce, and the UI-beat scale.
- The hold swell (production: GSAP, scale 1.15, `elastic.out(1, 0.3)`, 0.6s) is a CSS transition on
  `scale` with the design system's `--ease-bounce` curve over the same 600ms, so the pen needs no
  library.
- The options label's rip transition (`--dur-rip-mode` keyframes on a keyed Vue `<Transition>`) is
  dropped; the label changes in place.
- Keyboard: booleans are buttons and options knobs are sliders with arrow keys, Home and End, as in
  production at `1754ab33`. The range knob has no keyboard path, as at that commit (it arrived in
  `308e9f60`).
- The default knob colours are production's: `var(--brass)`, or `hsla(0, 0%, 82%, 1)` for ivory, and
  `hsla(0, 0%, 38%, 1)` for a boolean that is off. The unlit chad fill is `--ink-5`, as at `1754ab33`.
- Fonts: the app's first face, Lets Jazz, is a local file; the pen uses Oswald, its declared fallback.
- Size: the bench showed 72px knobs; here they are 112px (88px on narrow screens). All face sizes are
  in `cqi` or viewBox units, so they scale as one.
- The page, the copy and the captions are for the demo. The forced-colours rules are the originals'.

Checked in headless Chromium only, with and without reduced motion. A script dragged the Paper Pie
Volume (64 → 94), read `--lab-pie-sweep` 90ms into a toggle (118.6°, on its way to 360°; 360° at once
under reduced motion), stepped Shape with the arrow keys (Tri → Saw → Sine, End → Saw), dragged the
LED Collar Volume down to 22 (3 chads lit), read the chase delays (0, 14ms … 196ms), toggled Sync by tap
and by Enter (0 and 15 chads), tapped Mode to Lydian (chads 7 and 8 lit) and confirmed a horizontal drag
leaves Release at 3.5.
