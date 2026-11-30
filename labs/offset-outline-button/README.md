# Offset outline button

Published: <https://codepen.io/editor/beejsbj/pen/01a22a74-9874-7dbe-ba9b-e552f5ed9d95>

A gradient button with a second outlined box peeking out, tilted -2deg and offset by 3px. Hover or focus snaps the outline flush over the button. CSS only.

## Origin

Burooj, October 2023, API3 swap demo UI. Repo `AamirAlam/swap-interface` (a fork), `main`, commit `7a84e7d` (2023-10-20, beejsbj), `styles/components.css`; earlier styling commits 5f0d6ea, 32900ca, b3340fd are also beejsbj. Builds on AamirAlam's swap-interface repo (contract and logic); the styling is Burooj's.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the same demo split into CodePen's panes. **These are the source.** After editing, run `node labs/offset-outline-button/sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates the derived files (from the `codepen-experiment` skill).
- `screenshot.png`: a 1280x900 capture.

## Libraries

None.

## Differences from the original

- The original's custom properties (`--gradient-color`, `--corners`, `--line-width`, `--ink`) come from `colors.css` and `settings.css` at the same commit. Written out here with hue 255.
- `--ink` is set per sample: white on the dark panel (the original's dark-mode value) and black on the light panel.
- Button text is always near-black, so it reads on the light gradient on the dark panel too. The original inherited ink, which was white in dark mode.
- `button:hover/focus { scale: 1.1 }` and `button:active` are from the original `setup.css`; `a.button` display/colour from the same file.
- The stage, the two panels and the `<a>` and `<button>` samples are for the demo. The gsap flip button from the same repo is not included.

Checked in headless Chromium only, with motion and with reduced motion, no console errors.
