# Harmony Joystick: gate plate and octant stick

Published: <https://codepen.io/editor/beejsbj/pen/01a22a68-afe8-7e82-b1ff-2c4b88b7c094>

An experiment in two labelled parts, then the two together. EmotiTone's Harmony Joystick picks a chord
character: the centre is Automatic and the eight directions around it alter the chord.

- **A · The gate plate.** A brass plate with an eight-slot shifter gate engraved into it. The gate is one
  SVG, built in script and set as a `data:image/svg+xml` URI in a custom property: a hub (r 10) and
  eight 7.5-unit round-capped lines out to 31% of the face. That mask is used twice: on the dark well,
  and on a `--brass-hi` layer shifted 1.2% down, which shows as the machined lip on the lower wall of
  each cut. A lamp sits at 40% past each slot, lit ivory with a brass glow when latched. Shown static
  in the bench's three states: Automatic, Latched Jazzy, Latched Dreamy.
- **B · The stick.** The production joystick: a brass plate with a dark well, a sheen masked to the rim,
  eight detent lamps at 44%, and a 29% brass stick. Drag past 5px and the stick follows (gain: 27% of
  the plate per unit), clamped to the unit circle. `directionFromVector` picks the nearest of eight
  octants, or Automatic within 0.24 of the centre; that direction's lamp lights. Released within 260ms,
  the drag latches and the stick snaps to the slot. Held past 260ms, the choice is momentary and
  release restores the latched one. A tap returns to Automatic. Nine hidden radios give arrow-key and
  screen-reader access. A map of the nine directions sits beside it.
- **A + B · Together.** The gate face painted over the production stick, as the lab did: the stick rides
  the slot of the effective direction, with its distance from the drag and its angle from the gate. The
  trace in the chosen slot lights while the stick is held, and the stick shrinks to 0.9.

## Origin

EmotiTone (`beejsbj/emotitone-solfrege`), September 2026.

- **Gate plate**: `src/style-guide/lab/uniques/joystick/GateFace.vue`, written by Otto (Burooj's agent)
  in `aa7597a6` and read at `d3b2faff` (29 September 2026, "Uniques iteration on Burooj's feedback") on
  `design/lab-uniques`. It never merged. The three states come from `JoystickBench.vue` there.
- **Stick**: `src/components/uniques/Joystick/index.vue` and `joystickOptions.ts` at `683fc18b`
  (8 September 2026, Burooj's PR #44, "Add playable scale chord row and Harmony Joystick"), merged on
  `main`. `joystickOptions.ts` is the same at both commits.
- **Together**: the overlay idea is `LabJoystick.vue` at `d3b2faff`.

Builds on: the eight directions adapt HiChord's default-mode chord characters
(https://manual.hichord.shop/), as noted in the source. No one else's code.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's panes. With `pen.json` (title,
  description, tags, CDN styles), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen
  file, run `node labs/joystick/sync.mjs`. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: a 1280×900 capture.

## CDN

- Oswald 500 and 700 from `@fontsource/oswald@5.2.5` (jsDelivr), for the label and title.

## Differences from the original

- Vue became plain JS: one `Joystick` function with two faces, `"plate"` (production) and `"gate"`
  (the lab's). The gate mask, slot geometry, octant mapping, gain, thresholds, keyboard grid and all
  CSS values are the originals'.
- The lab mounted the production joystick and read its state back from the stick's inline style with a
  MutationObserver. Here the state is passed to the gate face directly. As in the lab, the gate mode
  keeps the plate's radios and focus ring and drops its paint.
- Pointer capture is taken on the face, as in the later `d3b2faff` production file; `683fc18b` took it on
  the plate. Gain is still measured from the plate.
- The floating readout (`DragValue`) and its 420ms "latched" badge are dropped. A status line under the
  label shows the direction and whether it is a preview, momentary, latched or automatic; the
  `aria-live` text is production's. Haptics and the `update:modelValue` / `effectiveChange` events are
  dropped; the direction map listens through a small callback instead.
- Not carried from later production commits: the UI-beat scale, the stick's 0.9 press scale and the
  Readout (all after `683fc18b`). The gate face keeps its own 0.9 press scale, which is part of
  `GateFace.vue`.
- The digital edition and the forced-colours rules for it are left out; the analog plate and the gate's
  forced-colours rules are kept.
- Sizes: production is about 72px and the lab bench showed 112px and 64px. Here the live joysticks are
  220px and the static gates 160px. Everything inside is in percentages, so they scale as one.
- Fonts: Oswald stands in for Lets Jazz, its declared fallback.
- The direction map, the part labels, the starting value of the combined joystick (Bluesy) and the
  page are for the demo.

Checked in headless Chromium only, with and without reduced motion. A script flicked the stick right
(latched Jazzy, stick at 77%), held and dragged down (Open, momentary, the stick free at 42.5%/76%),
released (back to Jazzy), nudged 8px from the centre (stays Automatic), tapped (Automatic), used the
arrow keys (Dreamy), dispatched `blur` mid-drag (cancelled, back to the latched value), and in the
combined joystick held and dragged left (the stick snapped to the Dark slot at 25.8%, trace lit) and
flicked down-left (latched Sweet).
