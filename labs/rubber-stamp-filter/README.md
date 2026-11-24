# Rubber stamp: two noises, uneven pressure

Pen: https://codepen.io/editor/beejsbj/pen/01a20fe3-3085-74f2-8d9c-e609e9ea48ed

An experiment: the ink-stamp SVG filter from the washi-tape Day Shaper, on three impressions (a round seal, a
red word seal, a date). Two `feTurbulence` layers: a fine speckle (baseFrequency 1.15, seed 7) and a
low-frequency pressure noise (0.03, seed 3). Each becomes an alpha mask through `feColorMatrix`
(speckle `-4.2 ... 3.35`, pressure `-1.1 ... 1.5`), the masks are multiplied with an arithmetic
`feComposite` (k1=1), the artwork is clipped to the result with `in`, and `feDisplacementMap` (scale .9, driven
by the speckle) gives a hair of bleed. No animation, no JavaScript.

## Origin

Built with Burooj's agents (Claude and Otto) in September 2026 for the Day Shaper washi branch
(`beejsbj/day-shaper`, bjslab `Projects/day-shaper`, branch `washi-polish`, `washi/index.html:231-240`,
filter `#stamp`; used at lines 769, 784, 790). Ported from the tip of `origin/washi-polish` (`03863d2`,
25 September 2026); the stamp filter itself came in with the polish commit `5198b6e`. The branch has
not merged. No one else's work underneath.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js` (empty), `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`, `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: 1280x900 capture.

CDN: Google Fonts stylesheet for Fraunces and DM Mono (the fonts the original uses), listed in `pen.json` `styles`.

## Differences from the original

- The filter graph is identical, same order and values.
- In Day Shaper the stamp is applied to groups inside the hub SVG (`rotate(-1.6)` seal rings and text, a
  `rotate(-7)` red "bin it" seal). Here they are three standalone samples; the geometry and rotations are the
  same idea but sizes are rescaled to fit a small sheet (ring radii 65/61, bin seal 46/34, "bin it" at 19px
  rather than 25px) and the date is new, set in DM Mono.
- The seal sits on Day Shaper's card colour `#f8f2e7` over its paper `#efe6d4`, with ink `#23242f`, red `#f15060`.
- Dropped: the dashed carry lip, the riso dot pattern, the rotating text ring, the live time and free-hours readout.
- No seed or pressure slider (the catalogue note suggested one; not in the original).

Checked in headless Chromium only (no console errors, with and without reduced motion). Rendering of
`feTurbulence` differs slightly across browsers, so the speckle may vary in Safari and Firefox.
