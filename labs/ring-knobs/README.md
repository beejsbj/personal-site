# Ring knobs with GSAP DrawSVG

Pen: https://codepen.io/editor/beejsbj/pen/01a20fea-b9ee-724d-bee4-150b32635d9d

An experiment: the July 2025 EmotiTone knob family. Every knob is one SVG circle (two for options)
drawn with GSAP's DrawSVGPlugin, in a 100-unit viewBox turned -90° so 0% sits at twelve o'clock.

| Knob | What the circle does |
|---|---|
| Range | A 2px background arc from -40% to 40%; the 8px value arc eases (0.3s, `power2.out`) to its share of it |
| Toggle | The value arc fills the whole -40%…40% sweep or empties to nothing; a ball swells to 1.2 or shrinks to 0.2 (`elastic.out(1, 0.3)`) and turns red when off |
| Options | A segment of `100 / count`% plus the opposite one, drawn once and then rotated one step per option. The rotation is cumulative, so Gold → Default keeps turning clockwise instead of spinning back |
| Button | A 25% arc that spins once every 2s while the button is on |

The gesture is Knob.vue's: drag vertically past a 5px threshold to set a value, with a step
accumulator, a small velocity boost and a sensitivity that scales with the range. Tap to toggle, cycle
or press. The knob swells to 1.15 while held and pulses on each step.

## Origin

Hand-made by Burooj in EmotiTone (`beejsbj/emotitone-solfrege`). The first knob was a single
`src/components/Knob.vue` (`f966e23f`, 26 June 2025). On 3 July 2025 (`3179a93d`, "big changes") he split
it into `src/components/knobs/`: `Knob.vue` (gesture), `KnobCircles.vue` (the circle), and `RangeKnob`,
`BooleanKnob`, `OptionsKnob`, `ButtonKnob`. This port is pinned at `0d2b9157` (28 July 2025, "fix"),
which only added the number and unit split in RangeKnob. All commits are by beejsbj. Both commits are on `main`
(the folder arrived with PR merge `c1eb78ce`, 4 July 2025). The 2026 Knob primitive still carries the
cumulative rotation and most of these constants (its range sweep narrowed to ±37.5%).

The sample knobs are real ones from that commit: Tempo (`SequencerControls.vue`), Fade Out
(`visual-config-metadata.ts`), the sound toggle and Play (`SequencerPlayback.vue`), and Color
(`SequencerProperties.vue`'s seven colour options).

Builds on GSAP and DrawSVGPlugin (GreenSock). Icons are Lucide's `volume-2`, `volume-x`, `play` and
`square` (ISC).

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's panes. With `pen.json` (title,
  description, tags, CDN scripts), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen
  file, run `node labs/ring-knobs/sync.mjs`. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: a 1280×900 capture.

## CDN

- `gsap@3.13.0` and its `DrawSVGPlugin` from jsDelivr (free in 3.13).

## Differences from the original

- The six Vue components became two functions: `KnobCircles` (the circle, its constants unchanged) and
  `Knob` (the gesture and the centre of each knob type). Vue's watchers became an `update(state)` call
  that redraws the arc only when its inputs change and rotates the options pair only when the option
  changes, which is when the watchers fired.
- Tailwind became plain CSS. All sizes are Tailwind's at the 48px knob (`max-w-12`), written as
  multiples of `--u` (one 48th of the knob), so the 2× row is the same knob scaled.
- `useGSAP`'s context became direct GSAP calls. Draggable, InertiaPlugin and Flip, registered by the
  composable but unused by the knobs, are not loaded.
- Mouse and touch listeners became pointer events. The original handled a tap twice, once on release
  and once on `click`; Vue's batched updates made both land on the same value. Here a tap is handled
  once, on release: any short mouse click, or a touch under 200ms. A click after a drag no longer
  counts as a tap.
- The haptic calls (`triggerUIHaptic`) are dropped. The scale pulse that ran beside them is kept,
  including the way it competes with the hold swell, as in the original.
- Dropped: display mode (`isDisplay`, the -70 offset), ButtonKnob's loading state, and two refs it never
  bound (`spinnerRef`, `wrapperRef`), so their tweens never ran.
- The sound toggle is labelled "Sound" rather than "Mute": in the original, `true` showed the speaker
  with waves. The lucide-vue-next icon components became inline Lucide SVGs.
- Added: reduced motion. Tween durations drop to zero, the button arc stays still instead of spinning,
  and the step pulse is skipped. The original had no reduced-motion handling.
- Not added: keyboard control, which the 2025 knobs did not have either.
- Starting values (Tempo 120, Fade Out 1.5s, Color Sunset) are chosen for the demo. The page, panels
  and the 48px "control bar" row (`bg-gray-900/95`, `border-white/20`, as in `SequencerControls.vue`)
  are for the demo.

Checked in headless Chromium only, with and without reduced motion. A script dragged Tempo to both
ends (180 and 60), dragged Fade Out (4.40 s), tapped the toggle (ball 0.2, red), tapped Color seven
times (rotation 154 → 206 → 257 → 309 → 360 → 411 → 463, so no spin-back at the wrap), and ran Play
(spinning, then rotation 0 when stopped; still under reduced motion).
