# Surface: lottery paper

Pen: <https://codepen.io/editor/beejsbj/pen/01a23030-3d2a-7ac8-ae2a-3ab7a28d8ffb>

Part of Surfaces.

Flat-colour cards that read as printed paper: a fibre texture multiplied into the ink (`background-blend-mode: multiply`), a hard offset shadow, a torn black tape bar, and a rules card that flips on the Y axis. Two controls: turn the multiply off to see what the blend does, and slide the fibre scale.

How it differs from the existing pens: Brass sheen is a metal gradient and 13 Black textures are dark noise and halftone swatches. This one is paper and ink: the texture only shows because it is multiplied into a flat colour.

## Origin

By Burooj Rashid, in `beejsbj/qrng-lottery` (a fork of Ashar2shahid/qrng-lottery), `origin/main` at `6e60cb2`, `frontend/src/styles/lottery.css:30-140` (the paper cards were polished in `a8d87c2` and `e632c15`, June 2026, by beejsbj with his agents). Not a public pen before. Nobody else's work is under the slice.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `index.html`, `codepen-prefill.html`: generated.
- `screenshot.png`

## CDN libraries

None. Luckiest Guy from Google Fonts.

## Differences from the original

- `paper.jpg` is not carried. A seeded `feTurbulence` (fractalNoise, seed 7, four octaves) rendered as an SVG data URI stands in. `pen.js` builds it; the slider changes its base frequency.
- The `expose` local font is dropped; Luckiest Guy only.
- `--shade` is the red `hsla(0, 88%, 30%, 1)` from the lottery app's page, since the variable is not defined in the stylesheet slice.
- Elements `bid-card`, `past-card`, `rules-card` became `section`/`div` with classes. The bid card keeps the ticket kicker and counter; the form is not carried.
- Added for the demo: the stage, controls, sample numbers, and keyboard flip (Enter or Space).
- The Y-axis flip transition is the original's. Reduced motion removes the transition.

Checked in headless Chromium, motion and reduced motion: no console errors; flip toggles; the multiply toggle changes `--blend`.
