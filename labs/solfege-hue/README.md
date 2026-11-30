# Solfège hue wobble with @property

Published: <https://codepen.io/editor/beejsbj/pen/01a22a74-229f-7a29-bc7c-aa5e90867882>

An experiment: seven solfège swatches (Do to Ti) whose hue breathes. A registered custom property,
`@property --music-animated-hue` (`syntax: '<angle>'`), is what lets a keyframe animation interpolate a hue.
Each note's keyframes swing the hue 15deg either side of its note hue (centres of seven equal slices of the wheel).
Every swatch has a complement 180deg across the wheel. A second row shows octaves 2 to 8 of Do, which only
change lightness. No JavaScript and no library.

## Origin

Made by Burooj in a Claude chat, "Dynamic Musical Color System Design" (`claude:c3fc1bd6-9e1c-48e1-abfb-834e4a61c8ce`),
3 July 2025, at his direction. Burooj's own Vue composable `useColorSystem` was the starting point (user message
`c576281b`): base hue at the centre of each solfège interval, octave lightness, and a primary and complement per
note. He asked for it as a CSS variable system for Tailwind 4, using calc, keyframes and `@property`.

The CSS is from the demo artifact (message `95f5f118`), which builds on the system in `54837359` and `8ee0913f`.
Nothing here merged into a repo. No one else's code is under it.

## Files

- `index.html`: the demo as one file. Open it directly.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`. `pen.js` is empty.
- `codepen-prefill.html`: opens the demo as a new pen. `sync.mjs` comes from the `codepen-experiment` skill.
- `screenshot.png`: 1280x900 capture of the stage.

## Differences from the original

- Dropped: the conic gradient, linear gradient and glassmorphism cards, the Static vs Animated row, and the
  toggle and speed buttons. Their `.music-gradient`, `.music-conic-gradient`, `.music-glassmorphism` and
  `.music-static` classes are gone too.
- The seven note classes each repeated the same `--music-primary`, `--music-complement` and `animation` lines.
  They are now one shared rule, plus one `--music-note-hue` line per note. The values are unchanged.
- The Complement row is kept as in the demo. The chromatic hue table from the first message is not carried.
- The 3s animation speed is the demo's (the first message had 2s).
- The reduced-motion rule is the original's, so swatches show a still frame at each note's hue.
- Added for the demo: heading, short description, row labels, credit line, and the demo's page layout.

## Checked in

Headless Chromium only. No console errors. The Do swatch's computed colour changed over 700ms with motion
(rgb(230,62,26) to rgb(230,115,26)) and stayed fixed under reduced motion. `@property` and `hsl()` with an
angle need a current browser; Firefox is not checked.
