# Knobs (EmotiTone)

Pen: https://codepen.io/editor/beejsbj/pen/01a20fea-b9ee-724d-bee4-150b32635d9d

Three knobs from EmotiTone, each with its own gesture code, timings and vibration:

1. **Ring knob, July 2025, hand-made.** The knob Burooj made that stayed in the app longest.
2. **Digital Arc, 2026, made with AI agents.** The current Knob in its `visual="arc"` edition.
3. **Analog Ring, 2026, made with AI agents.** The current Knob in its `visual="ring"` edition (the LED
   collar).

On 10 December 2026 Burooj tried the earlier version of this pen (every knob EmotiTone has had, six
variants) and said the knobs felt terrible next to EmotiTone's, asked for the vibration back, and asked
for only these three. This version ports each knob's gesture and feedback code as literally as
possible and drops the rest.

## Why these three

Measured on `main` (first-parent history of `beejsbj/emotitone-solfrege`, which Vercel deploys; no other
branch changes the Knob files):

| Knob | On `main` from | until | Days | Made |
|---|---|---|---|---|
| June 2025 arc knob, `src/components/Knob.vue` | `f966e23f`, 26 Jun 2025 | `d0394e16`, 3 Jul 2025 | 7 | by hand |
| Ring knobs, `src/components/knobs/` | `d0394e16` (PR #1), 3 Jul 2025 | `03930d7d` (PR #27), 7 Sep 2026 | 431 | by hand, later touched by agents |
| 2026 Knob, `src/components/primatives/Knob/` | `03930d7d`, 7 Sep 2026 | in use (`fab798b2`, 22 Nov 2026) | 94 so far | by agents |

Inside the ring knobs' 431 days, the hand-made commits are `3179a93d` (3 Jul 2025, "big changes"),
`0d2b9157` (28 Jul, "fix") and `e83bbd77` (25 Aug 2025, "new keyboard settings"), all by beejsbj. The
`e83bbd77` state is the one that lasted: its gesture was unchanged for 207 days, until `29f930bf`
(20 Mar 2026) added a horizontal-scroll state and removed the press vibration; its look was unchanged
for 257 days, until `d381a98d` (merged in `78bd3e3a`, 9 May 2026) turned the default colours grey.
The only commit in between, `6d149901` (1 Mar 2026), removed a `console.log`. The 2026 commits read as
agent work (long structured messages, the fixed-movable-music-colors branch). So this pen pins the ring
knob at **`e83bbd77`**.

Digital and analog are explicit in the code: the Knob's `visual` prop is `"arc" | "ring"`, named
"Digital Arc" and "Analog Ring" in the style guide (`PrimitiveKnobsDigital.vue`,
`PrimitiveKnobsAnalog.vue`), the tests and the design log. Both editions are one component
(`primatives/Knob/index.vue` for gesture, value and haptics; `KnobFace.vue` for the face), and the app
picks one per load from its edition family (`useEditionFamily`, `9fcb64b8`). Arc came first: the
visual treatments were formalised in `c14c8d01` (26 Aug 2026) and merged with the Knob in `03930d7d`;
the LED collar replaced Ring's continuous stroke in `1754ab33` (PR #112, 29 Sep 2026). The pen follows
`main` at `fab798b2`; the last Knob changes there are `308e9f60` (10 Oct, keyboard for range knobs),
`184bd4aa` (11 Oct, 44px touch floor), `d501f9b3` and `9fcb64b8` (16 Oct, unlit LED colour; edition
families).

## Checked against the running apps

Both versions of EmotiTone were run locally (a `git archive` of `e83bbd77` and of `origin/main` in a
temp folder, `bun install`, `vite`), driven with Playwright in a 390px touch viewport with
`navigator.vibrate` stubbed, and the pen was driven by the same script. They agree:

| Gesture (touch) | EmotiTone | Pen |
|---|---|---|
| 2025 Octave (1 to 8) dragged up 60px in 2px moves | 4 → 5 after 20px, 6 after 38px, 7 after 56px; 4 vibrations | same sequence; 4 |
| 2025 Key (12 options) dragged up 90px | one option per 15px; press + 5 = 6 vibrations | same; 6 |
| 2025 tap on an options knob | next option; 2 vibrations (press, tap) | same |
| 2026 Octave, Key | same steps as 2025; 3 and 5 vibrations (no press tick) | same, both editions |
| 2026 BPM (40 to 220) dragged up 60px | 120 → 176 in steps of 2 | same, both editions |
| 2026 tap on Mode | next mode; 1 vibration | same |
| 2026 sideways drag on BPM | unchanged | unchanged |

Every vibration is `navigator.vibrate([10])` (the "lighter" pattern). In 2025 it fires on press, on each
drag step (at most every 50ms) and on each tap; in 2026 on each drag step (same throttle), each tap and
each keyboard step, but not on press.

## The knobs

### Ring knob, July 2025 (pinned at `e83bbd77`)

Every type is one SVG circle (two for options) drawn with GSAP's DrawSVGPlugin in a 100-unit viewBox
turned −90°. Range: a 2px background arc from −40% to 40% and an 8px value arc that eases (0.3s,
`power2.out`). Toggle: the arc fills or empties; a ball swells to 1.2 or shrinks to 0.2
(`elastic.out(1, 0.3)`, 0.6s), red when off. Options: a segment of `100 / count`% (at least a third
for two options) centred at the top, plus the opposite one, rotated one step per option and cumulative
across the wrap. Button: a 25% arc spinning once every 2s while active.

The drag (`Knob.vue`): mouse and touch listeners; past a 5px threshold a vertical drag feeds a step
accumulator (`sensitivity 0.05 × 0.25`, ×0.4 for ranges under 1, ×1.2 over 100, plus up to 30% for
velocity, × range × 0.4; a step lands at 0.6 of `step`, counted from `min`). Booleans flip on a 15px
move, options step every 15px with a 100ms debounce. A touch tap under 200ms toggles, cycles or presses.
The knob swells to 1.15 while held (`elastic.out(1, 0.3)`, 0.6s) and pulses on each step (0.15s yoyo).

Samples: Tempo, Fade Out, Sound, Color and Play from the July 2025 sequencer (`SequencerControls.vue`,
`visual-config-metadata.ts`, `SequencerPlayback.vue`, `SequencerProperties.vue` at `0d2b9157`); the 48px
bar is the keyboard bar at `e83bbd77` (`KeyboardActionBar.vue`: Octave 1–8, Rows 1–8 step 2, Key in
sharps, Mode Major/Minor in warm and cool white, Drawer on).

### The 2026 Knob: Digital Arc and Analog Ring (`main` at `fab798b2`)

The gesture is the 2025 code plus: a mostly horizontal drag (|dx| > 1.15|dy|) becomes
`horizontal_scroll` and is ignored; a drag must be mostly vertical (|dy| > 1.05|dx|) to set; the first
touch is tracked by identifier; mouse taps complete on `click` and touch taps on `touchend` (under 200ms)
with a 500ms guard against the synthesized click; a slider takes focus on press; range knobs take
Arrow, Page and Home/End keys on a min-anchored grid, options knobs Arrow and Home/End; booleans are
buttons. The Readout (`Readout.vue`) floats a segment display 56px above the finger while a range or
options knob is held: a spring (300 stiffness, 22 damping, 1/120s substeps) with up to 12° of lean,
a 600ms rebound and a 140ms flicker on each change, kept inside the viewport.

- **Digital Arc** (`KnobFace.vue`, `visual="arc"`): a flat meter, track 2 units at 40% opacity, value 8
  units, butt caps, `drop-shadow(0 0 6cqi)` glow (brass adds edge highlights). Range sweeps −37.5% to
  37.5%; boolean and options use the full circle. Value changes ease 0.3s `power2.out`; options rotate
  cumulatively.
- **Analog Ring** (`visual="ring"`): a dark well inset 16% inside fifteen 6.4-unit chads on a 270°
  sweep, each with a fixed tilt and a `transition-delay` 14ms more than the last; unlit `--led-off`, lit
  in the knob colour with a glow.

Centres (both editions): range number and unit (`formatKnobDisplayValue`, two decimals at most);
boolean ball (scale 0.2 ↔ 1.2 on `--ease-bounce`, 600ms; brass ball with sheen); options label with
the rip transition (`rip-mode-out`/`rip-mode-in`, 360ms, `--ease-bend`), skipped for changes less than
240ms apart.

Samples: the style-guide specimens (`PrimitiveKnobsDigital.vue`, `PrimitiveKnobsAnalog.vue`: Volume
64, Sync, Mode in brass; Release 3.5s, Latch, Shape in ivory) and the production Control Bar
(`ControlBar.vue`: Key, Mode with all 14 modes, BPM 40–220, Octave 1–8, Style with its rates).

## Files

- `pen.html`, `pen.css`, `pen.js`, with `pen.json` (title, description, tags, CDN scripts and
  styles): **the source.**
- `index.html`: the demo as one file. `codepen-prefill.html`: opens it as a new pen.
- `sync.mjs`: regenerates both from the source. Run `node labs/knobs/sync.mjs` after editing;
  `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: a 1280×900 capture.

## CDN

- `gsap@3.13.0` and `DrawSVGPlugin` (jsDelivr), for the ring knob and the Digital Arc meter.
- Oswald 500/600/700 (`@fontsource/oswald@5.2.5`) and JetBrains Mono 700
  (`@fontsource/jetbrains-mono@5.2.5`).

## Differences from the original

### Both eras

- Vue became plain JS. The parent's `v-model` is a local value updated synchronously; Vue's watchers
  (`isHeld`, `lastHapticTrigger`, the arc and segment watchers) became direct calls on change.
- The haptics helper is `main`'s (`try` around `navigator.vibrate`); `e83bbd77` called it without the
  `try`. Same patterns and call sites.
- Added: under reduced motion, GSAP durations are zero and the step pulse and button spin are skipped.
  Neither app does this for GSAP.
- Fonts: the app's Lets Jazz is a local file; the pen uses Oswald, its declared fallback, with
  synthesized small caps in place of Lets Jazz's `smcp`.
- The page, copy, captions and stage panels are for the demo. `data-value` on each knob is for testing.

### Ring knob, 2025

- **Mouse taps complete on `click` only, and a click that ends a drag is not a tap.** In the original, a
  mouse click under 200ms ran the tap twice (once on `mouseup`, again on `click`, after Vue had already
  re-rendered), so a quick desktop click on a toggle or options knob changed nothing and vibrated three
  times; seen in the running app. Touch is unchanged: the tap completes on `touchend` and `touchstart`'s
  `preventDefault` suppresses the click.
- Disabled and display modes, ButtonKnob's loading state, and its two refs that were never bound are not
  ported. The button is the July 2025 Play button (in August it was used only disabled).
- `RangeKnob`'s `mode`, `KnobCircles`'s `isDisplay` offset and the `click` emit are not needed here.

### 2026 Knob

- Not ported: UIBeat (the face scales with the music's beat only while the transport runs; idle it is
  1), the context bounce on externally driven changes (`changeSignal`), `isDisabled`/`isDisplay`, and the
  `.action-scroll` host (no production composition has one, so a sideways drag only gets ignored, as
  here).
- Added: a press-focused slider gets no focus ring until a key is pressed. In the app a pointer has
  always focused something first (the Play gate), so Chrome never rings a knob focused by a press; on
  this page the first press would ring it and every later one would follow.
- Key labels are spelled for major (C, C#, D, Eb, …, Bb, B); the app respells them per mode.
- The Readout is a plain element appended to `body` while held, as Vue's `Teleport` + `v-if` did.

## Removed from the earlier version of this pen

The June 2025 arc knob (7 days in the app) and the three Primitives-lab faces (Paper Pie, Chicken Head,
Knurled Dial, never merged) are gone, with their CSS and JS. The shared `KnobGesture` is gone: each era
has its own code again. The LED Collar face is now the Analog Ring edition, read at `main` rather than
`1754ab33`.

## Checked

Headless Chromium only. `check.mjs` with and without reduced motion: no console errors; every section
renders. A Playwright script (touch at 390px and mouse at 1280px, `navigator.vibrate` stubbed) dragged
and tapped one of each type in all three knobs, with the results in the table above, plus: quick and
slow desktop clicks toggle once (2025: two vibrations, press and tap; 2026: one); the Readout shows
while a 2026 range or options knob is held and is removed on release; ArrowUp then PageUp on BPM 120
gives 131; Enter on a boolean toggles it. Not checked: a real phone. Vibration needs Android Chrome
(iOS Safari has no `navigator.vibrate`), and inside CodePen's cross-origin preview frame Chrome allows
it only after the first tap in that frame.
