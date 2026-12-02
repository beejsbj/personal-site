# Surface: pencil on grain paper

Pen: <https://codepen.io/editor/beejsbj/pen/01a23691-39f4-7ea9-87bf-4fd374a80219>

Part of Surfaces.

Cream paper from 2,600 seeded specks that never move, and a graphite line drawn in two jittered passes (a hard one and a soft, thinner one), reseeded eight times a second so the line boils while the paper stays still. Sliders set the wobble and the grain strength. Canvas 2D, no libraries.

How it differs from the existing pens: Noisy Gradients and 13 Black textures are CSS and SVG noise on a fill; this is a canvas surface where the texture is fixed and the mark on it moves. It has no colour gradient and no blend mode.

## Origin

By Burooj's agents (bjscockpit[bot]) for Burooj, in `Projects/tasting-kitchen`, `smoke/heavy-little-suitcase/scene.js` lines 7-40 (`rng`, `paper`, `pencil`), commit `e254e8c` (8 November 2026, "Smoke a film Recipe end to end without a model"), working tree on the Mac. The film is Kitchen's no-model smoke reference. Nobody else's work is under it. (The ledger also listed this as in-house; the source is in Tasting Kitchen.)

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `index.html`, `codepen-prefill.html`: generated.
- `screenshot.png`

## CDN libraries

None.

## Differences from the original

- `rng`, the 2,600-speck grain (seed 11, fixed) and the two-pass `pencil()` are copied with their values; the original canvas is 1080x1920 and runs as a film clock, here it is 1080x720 on a loop of real time.
- The suitcase, tag and a ledge are redrawn at demo scale; a circle and an inner arc show curves. The traveler, platform and the action beats are dropped.
- Added: the wobble amplitude (original 2.2) and grain strength sliders (grain default 2.4 since the original's specks are subtle at screen size), `IntersectionObserver` parking so no frames draw off screen, and a still frame for `prefers-reduced-motion`.

Checked in headless Chromium, motion and reduced motion: no console errors; the canvas changes between frames (the line boils); zero animation frames run while the canvas is scrolled out of view.
