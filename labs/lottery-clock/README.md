# Lottery clock: a FlipDown countdown, restyled

Published: <https://codepen.io/editor/beejsbj/pen/01a22a6b-3afd-7928-b072-000dea233f65>

An experiment: Burooj's styling of the FlipDown flip-clock from the qrng-lottery app. The Days / Hours /
Minutes / Seconds rotors use Luckiest Guy for the digits and the headings, with large white headings on the
red page. At desktop width the four rotor groups break apart: each is absolutely positioned, scaled and
tilted (Days at 3x, Hours 1.2x at 10deg, Minutes 1.1x at -10deg, Seconds 0.9x at -10deg), so the clock
reads as a collage rather than a row. The demo shows both: the row, and the scattered layout.

## Origin

Built by Burooj in `beejsbj/qrng-lottery` (a fork of Ashar2shahid/qrng-lottery). The styling is his edits to
`styles/flipdown.css` on `origin/checkpoint/static-lottery-app`, commit `154fddd` (27 October 2022, "Move
project to its own repo", a branch tip of `818103b`, 14 November 2022). He changed the font, the heading
color and size, the centering, and added the scatter block marked `/*stuff i added*/`. The app never shipped
as a public pen.

Builds on [FlipDown](https://github.com/PButcher/flipdown) 0.3.2 by Peter Butcher (MIT license). The
repo's `scripts/flipdown.js` is that library (the same version), and the structural rules in `flipdown.css`
(rotor, leaf, hinge and theme rules) are the library's stylesheet. The library JS loads from a CDN here.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: both layouts.

## CDN libraries

- FlipDown 0.3.2: `https://cdn.jsdelivr.net/npm/flipdown@0.3.2/dist/flipdown.min.js`
- Luckiest Guy from Google Fonts

## Differences from the original

- `pen.css` is his whole `flipdown.css` (library rules plus his edits), not the CDN stylesheet, since his
  edits live inside it. The JS is the CDN copy of the same version.
- The scatter rules were in `@media (min-width: 1180px)`, with `.flipdown` itself positioned and tilted
  until 1500px and reset above it. They are now the `.flipdown--scatter` class (the 1500px look: `.flipdown`
  relative and unrotated, the groups at his positions), scoped to that class, so both layouts show at once.
  The 1180 to 1500px tilted-container variant is not carried.
- Font: his stack is `'expose', 'Luckiest Guy'`; `expose.otf` is a local font that is not carried, so the
  clock renders in Luckiest Guy (his fallback).
- Same countdown as `index.html`: seven days from load. The second clock is a second instance.
- `prefers-reduced-motion`: the leaf flip transition is switched off; the clock still ticks.
- Page, labels, spacing, the red surface and the credit are for the demo. The rest of the lottery app
  (board, buttons, cards, stars video) is not carried.

Checked in headless Chromium only: no console errors with motion and reduced motion, and the seconds rotor
ticked from 59 to 58 during the run.
