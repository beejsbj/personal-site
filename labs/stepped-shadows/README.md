# Stepped diagonal shadows

Published: <https://codepen.io/editor/beejsbj/pen/01a22a75-08dc-7dd0-b764-65317bd8b9c2>

Three box-shadow tokens: five magenta steps fading out diagonally to the right, the mirror to the left, and a stacked paper-and-colour line shadow that looks like layered sheets. CSS only.

## Origin

Burooj, October 2023, API3 swap demo UI. Repo `AamirAlam/swap-interface`, `main`, commit `7a84e7d` (2023-10-20, beejsbj), `styles/settings.css` lines 34-48. Builds on AamirAlam's swap-interface repo; the styling is Burooj's.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the same demo split into CodePen's panes. **These are the source.** After editing, run `node labs/stepped-shadows/sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates the derived files (from the `codepen-experiment` skill).
- `screenshot.png`: a 1280x900 capture.

## Libraries

None.

## Differences from the original

- Shadow values are verbatim.
- `--paper` and the `--color-*` ramp the line shadow reads are written out as flat hsla values (hue 255) from the original `colors.css`. The original paper was a gradient variable; here it is a flat pale grey so the sheets read as cards.
- The hover swaps (right to left, left to right, lines to right) and the three cards are mine, for the demo.

Checked in headless Chromium only, with motion and with reduced motion, no console errors.
