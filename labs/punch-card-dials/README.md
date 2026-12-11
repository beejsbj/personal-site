# Punch-card dials: blend-mode slashes

Pen: https://codepen.io/beejsbj/pen/01a20fe0-f668-74a5-ac1b-47c37d37ee3b

An experiment: a black board of white numbered tiles, pure CSS on checkbox + label pairs. At rest each tile
skew-wobbles (`passiveSkew`, three phase offsets by `nth-of-type`). On hover it tilts and scales (odd tiles
left, even right) while two skewed pseudo-element slashes, one red and one cyan, jolt in and then jelly
forever under three blend modes (`screen` on the cyan, `color-burn` then `difference` on the red). When
checked, the tile goes yellow and the slashes freeze into a crossed-out stamp. No JS and no library.

## Origin

Built by Burooj in `beejsbj/qrng-lottery`, a fork of Ashar2shahid/qrng-lottery; this slice is Burooj's own
hand-made 2022 work. Pinned at `origin/checkpoint/static-lottery-app`, commit `818103b` (14 November 2022),
the vanilla HTML/CSS version of the app: `styles/lottery.css` (tile, hover and checked rules) and
`styles/animation.css` (`tiltScale`, `alttiltScale`, `jolt`, `joltalt`, `jelly`, `passiveSkew`), plus the label
reset from `styles/reset.css`. The slice first appeared in `6d501f5` (1 September 2022) and was moved to its
own repo in `154fddd` (27 October 2022). The app never shipped as a public pen. The look is inspired by the UI of Persona 5 (Atlus, 2016); the code is Burooj's and nobody else's work is under it.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: the board and the held states.

## CDN libraries

None. Fonts load from Google Fonts: Luckiest Guy and Archivo Black.

## Differences from the original

- Keyframes, timings, colors and transforms are copied unchanged from `818103b`.
- Font: the original's local `expose.otf` (used on hover and when checked) became Archivo Black from Google
  Fonts. Luckiest Guy is the same as the original.
- `label` gets `display: inline-block; vertical-align: middle; line-height: 1` from the original `reset.css`,
  because that is what makes the empty label a 40px square. `li` font settings come from the original
  `typography.css`.
- Selectors for hover are written `:is(:hover, .is-hover)`, so the second sample can hold the hover state still.
  That sample, the captions, the page layout and the credit line are for the demo.
- The board has 15 tiles (3 pre-checked) instead of 50, and sits on the original page's red (`--shade`).
- `prefers-reduced-motion`: no wobble, no jelly; hover slashes rest on the last frame of the jolt.
- Not carried: the ROLL / SUBMIT buttons and the lottery logic, the `bigStamp` result slip, the shuffle, the
  FlipDown clock, and the 2026 `slipPunch` stepped punch from `origin/main` (a later variant of the checked state).

Checked in headless Chromium only, with motion and reduced motion: no console errors, real hover starts the
jelly, a click checks the tile (yellow), and reduced motion leaves no running animations.
