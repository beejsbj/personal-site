# Two colours, no grey: Bayer dither lamp

Published: <https://codepen.io/editor/beejsbj/pen/01a22a73-6ae4-7fe4-92ea-3b2200a607d2>

An experiment: a warm orange lamp drifts across a navy field. Its light is an ordered dither: a radial
falloff compared per pixel against a 4x4 Bayer matrix in 3px cells, so every pixel is exactly ink
(`#14213d`) or paper (`#fca311`), with no antialiasing. Dark posts scroll past in front of the lamp. It is a pure
function of time, drawn with `putImageData` on a plain canvas. No libraries.

## Origin

Built with Burooj's agents (bjscockpit[bot] / Otto) in November 2026 for the Tasting Kitchen smoke film
references, scene `smoke/two-colours-no-grey/scene.js` (`Projects/tasting-kitchen`, Mac working tree;
file last changed in commit `6eb2630`, 23 November 2026, "Smoke references for nine film Recipes, with a
shared kit"). Not published from that repo. No one else's work underneath (the Bayer matrix is the standard one).

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`, `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: 1280x900 capture.

No CDN libraries.

## Differences from the original

- `draw(ctx, t, w, h)`, the Bayer matrix, colours, lamp path, posts and falloff are copied unchanged (`scene.js` lines 6-27).
- Dropped: `sound()` (the hum) and the film's `background` property; the render script that drives the scene frame by frame.
- Added for the demo: a 640x360 canvas scaled up with `image-rendering: pixelated`, a `requestAnimationFrame` loop
  with `t` in seconds, a page, kicker and credit. The canvas size is my choice; the original's size comes from its renderer.
  Downscaled views (small screens, screenshots) show moire in the dither.
- Added guards (not in the source): the loop stops while the tab is hidden or the canvas is off-screen
  (checked: 30 frames in half a second visible, 0 off-screen), and `prefers-reduced-motion` draws one still frame at t = 2 s.
- The page is a dark navy stage; the original surface is the canvas itself.

Checked in headless Chromium only (no console errors, with and without reduced motion).
