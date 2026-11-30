# One hue, whole palette

Published: <https://codepen.io/editor/beejsbj/pen/01a22a71-21ce-7f9c-9b4a-ef7252156652>

Every ramp of a colour system derived from one `--hue` with `color-mix`. Two modes: the 2023 HSL version (hue and saturation; highlight at hue-56, tertiary at hue+66) and the 2024 OKLCH version (hue, chroma, lightness; highlight at hue+120, accent at hue-120).

## Origin

Burooj. HSL mode: `TimesThreeDX/timesthreedx.github.io`, `main`, commit `f35fe25` (2023-11-24, beejsbj, 'Add styling'), `styles/colors.css`. OKLCH mode: personal-site `styles/colors.css` at commit `c3c59ce` (2024-05-23, beejsbj, 'new style guide'; the candidate ledger called it versions/v2, but the file is at the repo root in that commit) with the swatch list from `templates/modules/color-guide/color-guide.php`. Both are Burooj's own CSS. The 13-black `colors.css` is a simpler plain-hsla sibling and is not used.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the same demo split into CodePen's panes. **These are the source.** After editing, run `node labs/one-hue-palette/sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates the derived files (from the `codepen-experiment` skill).
- `screenshot.png`: a 1280x900 capture.

## Libraries

None. Needs a browser with `color-mix` (all current ones).

## Differences from the original

- Colour definitions are verbatim, scoped to `.board[data-mode=...]` so both can live in one pen. The sliders set `--hue`, `--saturation`, `--chroma` and `--lightness` on the board; the originals had no slider.
- The grays are flat hsla values from the original (the OKLCH original used oklch grays; here one shared set, plus a `gray-lightest`/`gray-darkest` pair, is shown in both modes).
- Dropped: black/white, paper/ink, gradients, success/warning/error tokens, the dark/light media queries and the spacing scale (Utopia, not part of this slice).
- Initial hues are the originals' defaults: 6 (HSL) and 120 (OKLCH).
- The swatch board, tabs and slider labels are for the demo.

Checked in headless Chromium only, with motion and with reduced motion, no console errors.
