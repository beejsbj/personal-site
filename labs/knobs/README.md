# Knobs, 2025–2026 (EmotiTone)

Pen: https://codepen.io/editor/beejsbj/pen/01a20fea-b9ee-724d-bee4-150b32635d9d

An experiment: every knob EmotiTone has had, oldest first, each labelled with its date and how it was
made. Each keeps its own look and numbers. The July 2025 knobs and the 2026 Knob share one drag
(`KnobGesture` in `pen.js`), because the 2026 production Knob still carries the code Burooj wrote in
July 2025, comments and all. The June 2025 knob has its own drag, as it did.

This folder was `labs/ring-knobs` (published as the ring-knobs pen) and `labs/knob-faces` (never
published). Burooj asked for all the knobs in one pen on 24 November 2026; the published pen now holds
this one.

## The knobs

### June 2025 · the first knob · hand-made

A 48px SVG with two path arcs from `describeArc`: a 2px `#666` arc at radius 21 from −137° to 137°, and
a 6px arc at radius 18 that grows to the value. Its colour is `rgb(0, g, b)` with g and b at 20% to
100% of `#00ff88` as the value rises; a 0-to-1 toggle that is off turns it `#ff6b6b`. The value prints
in 9px bold monospace with one decimal. Dragging maps distance to value: half a unit per pixel, times
the range over 100, from the value at press, rounded to the step. A tap toggles a 0-to-1 knob. Hover
scales the knob to 1.1; holding scales the SVG to 1.2 and the wrapper to 1.2 on `:active`.

### July 2025 · ring knobs · hand-made

Every knob is one SVG circle (two for options) drawn with GSAP's DrawSVGPlugin, in a 100-unit viewBox
turned −90° so 0% sits at twelve o'clock.

| Knob | What the circle does |
|---|---|
| Range | A 2px background arc from −40% to 40%; the 8px value arc eases (0.3s, `power2.out`) to its share of it |
| Toggle | The value arc fills the whole −40%…40% sweep or empties to nothing; a ball swells to 1.2 or shrinks to 0.2 (`elastic.out(1, 0.3)`) and turns red when off |
| Options | A segment of `100 / count`% plus the opposite one, drawn once and then rotated one step per option. The rotation is cumulative, so Gold → Default keeps turning clockwise instead of spinning back |
| Button | A 25% arc that spins once every 2s while the button is on |

The drag: past a 5px threshold a vertical drag sets the value, with a step accumulator, a small
velocity boost and a sensitivity that scales with the range. Booleans flip on a 15px move, options step
every 15px with a 100ms debounce. Tap to toggle, cycle or press. The knob swells to 1.15 while held
and pulses on each step.

### September 2026 · faces for the Knob · made by his agents

Four faces painted from LabKnob's state (role, tone, value, display, unit, active, option index and
labels) on one knob shell, each in range, boolean and options mode, in brass and in ivory. The drag is
the July 2025 code plus the 2026 additions: a mostly horizontal drag is left to the page, steps count
from `min`, the knob takes focus, and a touch tap has no 200ms limit. The hold swell is CSS.

- **Paper Pie.** The value is a solid wedge of paper laid on a dark plate. `--lab-pie-sweep` is
  registered with `@property` as an `<angle>`, so `conic-gradient(from var(--pie-from), paper 0
  var(--lab-pie-sweep), transparent …)` eases from one angle to the next with a plain 220ms CSS
  transition (`--ease-swing`). Range sweeps up to 270° from 225°; options become equal slices cut with a
  `repeating-conic-gradient`, the chosen one in paper; boolean is the whole disc or an empty plate. A
  hard `drop-shadow(1.5px 2px 0)` and a −0.8° rotation make it cut paper. Brass wedges are two-tone.
- **Chicken Head.** A jazz-club amp knob in one SVG: an `--ink-2` skirt (r 48), a tick scale from 41
  to 47 units, a cap (r 25) over an offset shadow, and a tapered pointer path with a hub (r 9) cut from
  the tone's stock (ivory, or brass with a `--brass-lo` hub). The pointer turns with a CSS `rotate`
  transition (220ms, `--ease-swing`) over −135°…135°. Range has 11 ticks every 27° and prints the value
  in the gap at the bottom; options print their first three letters round the skirt; boolean prints
  OFF at −50° and ON at 50°. The selected tick and print take the stock colour (`--ease-brush`).
- **Knurled Dial.** A machined dial: a grip ring (r 46) with 44 knurls (2.2-unit strokes from 5.5 to
  12.5), an ink cap (r 35) and a 4×12 engraved index, all in one group that turns with the value
  (−135°…135°; boolean ±45°; options spread over the sweep) by a CSS `rotate` transition. Brass gets a
  brass grip with `--brass-lo` knurls and a `--brass-hi` index. The readout sits still in the cap,
  12% low; an off boolean dims its index to `--ivory-4`.
- **LED Collar.** Fifteen 6.4-unit SVG squares on a 270° sweep at radius 44 around a dark dome. Each has
  a fixed tilt (`angle + (index × 37 mod 11) − 5`) so the ring reads as hand-cut, and a
  `transition-delay` 14ms longer than the last, so the light chases round the collar. Lit chads take
  `currentColor` with a `drop-shadow` glow (2.5px, or 3px for brass). Options light one group of chads.
  The centre is the production knob's: a number and unit, a ball that swells on a bounce curve (brass
  when on), or the option's name.

## Origin

EmotiTone (`beejsbj/emotitone-solfrege`), read from the Mac clone with `git show` and left untouched.

- **June 2025**, hand-made by Burooj: `src/components/Knob.vue`, created in `f966e23f` (26 June 2025,
  "big update", beejsbj), on `main`. On 1 July he added options, a tooltip and string values
  (`5b82797c`) and moved its CSS to Tailwind (`b642105b`); on 3 July (`330b2fda`) the file gave way to the
  ring-knob folder. The samples are real: Tempo and Octave from `PatternPlayer.vue`, and the blob
  settings from `AutoDebugPanel.vue` (its min, max and step) with `useVisualConfig.ts` defaults, all at
  `f966e23f`.
- **July 2025**, hand-made by Burooj: on 3 July 2025 (`3179a93d`, "big changes") he split the knob into
  `src/components/knobs/`: `Knob.vue` (gesture), `KnobCircles.vue` (the circle), and `RangeKnob`,
  `BooleanKnob`, `OptionsKnob`, `ButtonKnob`. This port is pinned at `0d2b9157` (28 July 2025, "fix"),
  which only added the number and unit split in RangeKnob. All commits are by beejsbj, on `main` (the
  folder arrived with PR merge `c1eb78ce`, 4 July 2025). The samples are real ones from that commit:
  Tempo (`SequencerControls.vue`), Fade Out (`visual-config-metadata.ts`), the sound toggle and Play
  (`SequencerPlayback.vue`), and Color (`SequencerProperties.vue`'s seven colour options).
- **September 2026**, made by Burooj's agents under his direction, in the Primitives lab
  (`src/style-guide/lab/primitives/knob/` on `design/lab-primitives`, never merged):
  - **Paper Pie**: `PaperPieFace.vue`, written by Otto in `76ec00a7` (26 September 2026, "Primitives
    lab directions and benches") and cut in the next day's lab review (`39810e25`). Read at `39810e25^`.
  - **Chicken Head**: `ChickenHeadFace.vue`, same commit, unchanged since; read at `39810e25^`.
  - **Knurled Dial**: `KnurledDialFace.vue`, added by Otto in `39810e25` (27 September 2026, "judge the
    Primitives lab against the design bible") to replace Paper Pie. It is not in `39810e25^`; read at
    `39810e25`, unchanged at the branch head.
  - **LED Collar**: the lab's `LedCollarFace.vue` (`76ec00a7`), adopted into the production Analog knob by
    Burooj in `1754ab33` (29 September 2026, PR #112). This port follows the adopted
    `src/components/primatives/Knob/KnobFace.vue` and its `RangeKnob`, `BooleanKnob` and `OptionsKnob`
    at `1754ab33`, on `main`. The only later change to the collar is `d501f9b3`, which swaps the unlit
    chad fill for a contrast token.
  - The bench values (Volume 64, Sync, Mode in seven modes; Release 3.5s, Latch, Shape) are from
    `KnobBench.vue`, the face state from `LabKnob.vue`, both at `39810e25^`. The drag is
    `src/components/primatives/Knob/index.vue` at `1754ab33`.

Builds on GSAP and DrawSVGPlugin (GreenSock) for the ring knobs. Icons are Lucide's `volume-2`,
`volume-x`, `play` and `square` (ISC). Oswald is by Vernon Adams (OFL), loaded from Fontsource.
No one else's code.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's panes. With `pen.json` (title,
  description, tags, CDN scripts and styles), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen
  file, run `node labs/knobs/sync.mjs`. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: a 1280×900 capture.

## CDN

- `gsap@3.13.0` and its `DrawSVGPlugin` from jsDelivr (free in 3.13), for the July 2025 knobs.
- Oswald 500, 600 and 700 from `@fontsource/oswald@5.2.5` (jsDelivr), for the 2026 faces.

## Differences from the original

### All

- Vue became plain JS: `ArcKnob` (June 2025), `RingKnob` with `KnobCircles` (July 2025) and `FaceKnob`
  with four face functions (2026). The July and 2026 knobs share `KnobGesture`; a `year` switch keeps
  each era's rules where they differ (the 2026 horizontal-scroll check, steps counted from `min`,
  focus, the touch tap's 200ms limit in 2025, and whether an options drag settles when it lands on the
  same option).
- Mouse and touch listeners became pointer events with one tap path, on release. A click after a drag
  no longer counts as a tap.
- Haptics are dropped everywhere.
- Class names are the port's own where the originals used Tailwind or would collide: `arc-knob*` for
  June, `ring-knob*` for July. A `data-value` attribute on each knob is added for testing.
- The page, the copy, the era labels, the captions and the stage panels are for the demo.

### June 2025

- The SVG gained a `viewBox` so the 2× row scales the same drawing; `--s` scales the 10px label with it.
- The original toggled a boolean on mouse `click` even after a drag (its `isDragging` was already false
  by then). Here a click toggles only when the pointer did not move more than 5px.
- Added: reduced motion turns off the hover and hold transitions. The original had none.
- Not carried: the disabled state (`#333`/`#444` arcs, 0.4 opacity), the `click` event the parent never
  received, and the section emoji in the config panel's headings.
- Values keep the original's display: one decimal for numbers, so a formatter's `%` or `x` is lost
  (`parseFloat` then `toFixed(1)`), as at `f966e23f`.

### July 2025

- The six Vue components became `KnobCircles` (the circle, its constants unchanged) and `RingKnob` (the
  centre of each knob type). Vue's watchers became an `update(state)` call that redraws the arc only when
  its inputs change and rotates the options pair only when the option changes, which is when the
  watchers fired.
- Tailwind became plain CSS. All sizes are Tailwind's at the 48px knob (`max-w-12`), written as
  multiples of `--u` (one 48th of the knob), so the 2× row is the same knob scaled.
- `useGSAP`'s context became direct GSAP calls. Draggable, InertiaPlugin and Flip, registered by the
  composable but unused by the knobs, are not loaded.
- The original handled a tap twice, once on release and once on `click`; Vue's batched updates made both
  land on the same value. Here a tap is handled once: any short mouse click, or a touch under 200ms. The
  50ms timer that reset the unused gesture state is dropped.
- The scale pulse that ran beside the haptic call is kept, including the way it competes with the hold
  swell, as in the original.
- Dropped: display mode (`isDisplay`, the −70 offset), ButtonKnob's loading state, and two refs it never
  bound (`spinnerRef`, `wrapperRef`), so their tweens never ran.
- The sound toggle is labelled "Sound" rather than "Mute": in the original, `true` showed the speaker
  with waves. The lucide-vue-next icon components became inline Lucide SVGs.
- Added: reduced motion. Tween durations drop to zero, the button arc stays still instead of spinning,
  and the step pulse is skipped. The original had no reduced-motion handling.
- Not added: keyboard control, which the 2025 knobs did not have either.
- Starting values (Tempo 120, Fade Out 1.5s, Color Sunset) are chosen for the demo. The 48px "control
  bar" row (`bg-gray-900/95`, `border-white/20`, as in `SequencerControls.vue`) is for the demo.

### September 2026

- The faces are functions that paint from LabKnob's face props, computed the same way. The CSS rules and
  every value in them are the originals'. Chicken Head prints its scale once per knob and then toggles
  classes, which is what Vue's keyed `v-for` did, so the tick transitions still run.
- In the lab, a face painted over a hidden production knob that owned the gesture and label. Here every
  face sits in one plain knob shell (`instrument-control`: the label at 18cqi, 3cqi below), with a
  `knob__paint` class standing in for LabKnob's `.lab-knob__paint` (full size).
- The gesture is the production algorithm for range, boolean and options at `1754ab33`: the 5px tap
  threshold, the vertical-or-horizontal decision, the step accumulator with steps counted from `min`,
  and the 15px option threshold with a 100ms debounce. Dropped: the horizontal scrolling of a parent
  `.action-scroll`, the DragValue readout that followed the finger, the context bounce and the UI-beat
  scale.
- The hold swell (production: GSAP, scale 1.15, `elastic.out(1, 0.3)`, 0.6s) is a CSS transition on
  `scale` with the design system's `--ease-bounce` curve over the same 600ms.
- The options label's rip transition (`--dur-rip-mode` keyframes on a keyed Vue `<Transition>`) is
  dropped; the label changes in place.
- Keyboard: booleans are buttons and options knobs are sliders with arrow keys, Home and End, as in
  production at `1754ab33`. The range knob has no keyboard path, as at that commit (it arrived in
  `308e9f60`).
- Tokens are the design system's at `1754ab33`, plus `--ivory-4` and `--ease-brush` for Chicken Head
  and Knurled Dial. Two differ by one step from the lab's `39810e25` values: `--ink-3` is `#1C1916`
  (lab `#1B1815`) and `--ivory-3` is `#8F877B` (lab `#8E867A`).
- The LED Collar's default colours are production's: `var(--brass)`, or `hsla(0, 0%, 82%, 1)` for
  ivory, and `hsla(0, 0%, 38%, 1)` for a boolean that is off. The unlit chad fill is `--ink-5`, as at
  `1754ab33`.
- Fonts: the app's first face, Lets Jazz, is a local file; the pen uses Oswald, its declared fallback.
- Size: the bench showed 72px knobs; here they are 112px (88px on narrow screens). All face sizes are in
  `cqi` or viewBox units, so they scale as one. The cells are `--ink`, as LabCell's stage was.
- The bench's Control Bar density row and disabled cell are not shown. The forced-colours rules are the
  originals'.

## Checked

In headless Chromium only, with and without reduced motion: no console errors, every era renders, and
a script dragged and tapped one of each knob type.

- June 2025: Tempo dragged up 40px to 140 (`140.0`, green `rgb(0, 187, 100)`, the SVG at `scale(1.2)`
  while held), Octave down to 3, Fade Out Duration up 50px to 2.7, Glow Enabled tapped off (`OFF`,
  `#ff6b6b`) and dragged back on.
- July 2025: Tempo dragged to 177, Fade Out to 0.10 s, Sound tapped off (ball 0.2) and flicked back on,
  Color tapped from Sunset round to Default (rotation 103 → 154 → 206 → 257 → 309 → 360, no spin-back)
  and dragged on to Sunset (463), Play spinning, then rotation 0 when stopped; still under reduced motion.
- 2026, for each of Paper Pie, Chicken Head, Knurled Dial and LED Collar: Volume dragged from 64 to 100
  (pie 172.8° → 270°, pointer and grip 37.8° → 135°, chads 10 → 15), Sync tapped off, Mode tapped to
  Lydian and dragged to Aeolian, Release dragged down to 1.7 (`1.7s` printed in Chicken Head's gap), a
  horizontal drag left Release at 3.5 while the knob still swelled, Shape stepped with ArrowUp (Saw),
  and Latch toggled by Enter. 90ms into a toggle the pie sweep read 50.2° and the dial grip −15.3° (360°
  and 45° at once under reduced motion).
