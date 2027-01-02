# Blob hover: two ghost circles

Pen: <https://codepen.io/editor/beejsbj/pen/01a20fdf-d24a-7481-82d9-13f804069247>

Part 1 of "The ball, 2022-2026", a series of seven pens tracing one idea (a round, bouncy, playful ball) from hand-made CSS in 2022 to spring physics in 2026. This step: **a circle that wobbles into a blob, in plain CSS.**

Each link is a circle. Two more circles sit behind it as `::before` and `::after`. On hover they run the same `blob` keyframes (`rotate` + `skew` + `scale(1.13)`) at 15s and 25s, in opposite directions and with different easings, so the outline never lines up with itself. No script and no library.

## Origin

Built by Burooj (beejsbj) in his personal site, 4 September 2022, in the `site-menu` component.

- `eea2ad9` (19:39): the `blob` keyframes in `styles/animation.css`.
- `7f38c91` (19:40): the `::before`/`::after` ghosts on the whole `.site-menu` circle, 15s `ease-in-out alternate-reverse` and 25s `linear alternate`.
- `e76393b` (21:37): the same ghosts on each individual link circle (`.site-menu a`), `z-index: -10`, dark fill. **This is the version ported.**
- Repo: personal-site, `main` history; the keyframes survive unchanged at `versions/v1:styles/default/animation.css`. The per-link ghost rules do not survive in v1 (it has a float animation instead), so the 2022 commits are the source.
- It was Burooj's own work, nobody else's code underneath. It shipped on the site.

## Files

- `index.html`: the demo as one file. Open it directly.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. `pen.js` is only a comment.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: after editing the pen files, run `node sync.mjs`. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen. From the `codepen-experiment` skill.
- `screenshot.png`: 900x900 capture with the fast row's first circle hovered.

No CDN libraries.

## Differences from the original

- The keyframes, the 15s and 25s durations, the easings, the `skew`/`scale` values and `z-index: -10` are as committed.
- The original fills used `--light-color` and `--dark-color`, which are not defined in the pen's palette. I used the default theme's `--highlight` for the resting fill and `--color` for hover, from `versions/v1:styles/default/colors.css`, and kept the 5px highlight outline on hover.
- Added `isolation: isolate` on each link so the `z-index: -10` ghosts stay behind the link's text but do not disappear behind the page.
- Added a `--speed` custom property. The second row sets it to 20 so the durations become 0.75s and 1.25s. At 15s and 25s the wobble is real but slow to read, so the demo shows both. The first row is exactly as written.
- The original was absolutely positioned circles in a site menu; here they are a flex row. Sizes (112px, scale 0.85 and 1.2) are for the demo.
- `prefers-reduced-motion: reduce` holds the ghosts on a fixed skewed, enlarged frame instead of animating.
- The page is on the old site's paper colour instead of the usual dark stage, because the look depends on it.

Checked in headless Chromium only (no console errors, with motion and with reduced motion; hover confirmed to start the `blob` animation).
