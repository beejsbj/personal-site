# Bitcount breathing

Published: <https://codepen.io/editor/beejsbj/pen/01a22a71-bec3-7d8a-862a-81f865caf6a3>

A big headline in Bitcount Prop Single Ink whose pixel dots grow and shrink slowly: one `@keyframes` on `font-variation-settings`, ELXP 0 to 100 and back over 10 seconds.

## Origin

Burooj, September 2025, xPay2. Local repo, branch `implement-frontend`, commit `4c8a1f4` (2025-09-28, beejsbj, 'animate font'), `src/app/styles/globals.css` lines 166-183. Bitcount Prop Single Ink is an open-licence variable font by Mohamed Gaber, served by Google Fonts.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the same demo split into CodePen's panes. **These are the source.** After editing, run `node labs/bitcount-breathing/sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates the derived files (from the `codepen-experiment` skill).
- `screenshot.png`: a 1280x900 capture.

## Libraries

Google Fonts stylesheet: `Bitcount Prop Single Ink` with the `wght` and `ELXP` axes (listed in pen.json "styles").

## Differences from the original

- Keyframes and the `.font-display` rule are verbatim.
- The font loads from Google Fonts (axes wght 100-900 and ELXP 0-100) instead of the repo's local TTF, which had more axes.
- Added: a still frame (ELXP 50) under `prefers-reduced-motion`.
- Added for the demo: the three headline sizes at weight 600 (the app used it on headings). The halftone background from the same file is not included.

Checked in headless Chromium only, with motion and with reduced motion, no console errors.
