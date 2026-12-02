# Surface: casino felt

Pen: <https://codepen.io/editor/beejsbj/pen/01a23030-cf74-7af2-b5b5-b8a02c354470>

Part of Surfaces.

A dark felt table made of three CSS gradients and no images: two crossed `repeating-linear-gradient`s for the woven nap (45 and -45 degrees, 1px lines every 5px), a soft radial light from above, and an inset box-shadow rail with a blue outer glow. Click a tile to drop a glowing chip (ridged dashed edge, lit face, stacked shadow). A hue slider recolours the cloth and a checkbox turns the weave off.

How it differs from the existing pens: Brass sheen is a metal gradient, 13 Black textures are dark noise and halftone swatches, the Noisy Gradients pen is colour plus grain. This is a woven cloth made from line gradients, lit from above, with the neon tube light recipe sitting on top.

## Origin

By Burooj Rashid with his agents, in `beejsbj/qrng-roulette`, branch `origin/design/neon-atmosphere` at `e5f5d5c`, `frontend/src/styles/numbers-grid.css` (felt block and the checked chip), commits `3899225` and `a59d7bb` (14 June 2026, beejsbj). The glow recipe and hue tokens are from the same branch's `settings.css`. The branch had not merged when read. Nobody else's work is under the slice.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `index.html`, `codepen-prefill.html`: generated.
- `screenshot.png`

## CDN libraries

None.

## Differences from the original

- The custom elements (`numbers-grid`, `zero-number`) and hidden checkbox/label pairs became divs and buttons; `.checked` is toggled by a click handler in `pen.js`.
- The board is a 12-number slice (0, three dozens, odd/red/even, numbers 1-12) with a few chips already down; the original has 36 numbers.
- `--felt` takes its hue from a `--hue` variable (default 168, the original's). Hue slider, weave toggle, the three bare-cloth swatches and the stage are added for the demo.
- Felt, label and chip rules are copied with their values. The glow custom properties are inlined (`--glow-box-soft` and `--glow-box` expanded) on the felt and chip.
- Dropped: the 1700px breakpoint, `.halves` rules, the neon text tokens beyond the chip.
- Reduced motion removes the chip transitions.

Checked in headless Chromium, motion and reduced motion: no console errors, click toggles chips, hue slider and weave toggle apply.
