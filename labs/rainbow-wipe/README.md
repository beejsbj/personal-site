# Rainbow stripe wipe page transition

Published: <https://codepen.io/editor/beejsbj/pen/01a22a6d-d909-7f42-8ece-11ee38f08cc8>

Fourteen pastel bands (the seven rainbow colours, twice) with ink borders fill a fixed full-screen
`display: grid` loader. On a click, the loader widens to 100vw, every band starts one screen to the
right, then slides in with a GSAP stagger `from: "end"` (0.5s each, 0.05s apart, `circ.out` on the
stagger distribution), which builds a staircase from the bottom-right. The page content changes while
the screen is covered. The bands then slide on out to the left in the same order, and the loader
collapses to width 0. The grid has no column template, so the 14 children stack as horizontal bands;
they are not full-height columns.

## Origin

Burooj's PE-theme personal site, April 2023: `beejsbj/personal-site`, branch `versions/v1`.
Pinned at `16159f2` ("Speed up animation", 19 Apr 2023: halved the durations and stagger), which sits on
`b38ace0` ("PE theme page transition", 17 Apr 2023). Files: `scripts/pe-site/pageTransition.js`,
`styles/pe-site/site.css` (`.page-loader`), `styles/pe-site/settings.css` (the HSL colour variables with the
`--hue` knob). In the site it was wired to Barba.js page changes and later ported to Swup (`52d9d69`,
May 2024). Hand-made by Burooj.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing.
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: from the `codepen-experiment` skill; `--pen2 <dir>` writes a CodePen 2.0 pen.
- `screenshot.png`: 1280x900 at 2x, resting state.

## Libraries

GSAP 3.13.0 from jsDelivr (`https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`). Barba.js is not
needed.

## Differences from the original

- Barba is gone. A button triggers the same leave timeline, then the enter timeline, chained in one
  timeline, in place of Barba's leave and enter hooks.
- The original's `onComplete` replaced the document's `<html>` class, `<head>`, header, main and footer with
  the next page's. Here it swaps a heading and page number on a fake page. The step that hid the
  current Barba container (`display: none`, 0.01s) is dropped.
- `gsap.registerPlugin(MotionPathPlugin)` was dropped; the code never used it.
- The loader gets `top: 0; left: 0` and, for the demo, `overflow: hidden` so the offscreen bands add no
  scrollbar. The rest of `.page-loader` and the 5px/10px (900px and up) ink borders are as written.
- Colours are the `settings.css` rainbow variables (hue 0) and `--ink`/`--paper`, copied as values. The
  original page used the site's paper (white) and ink (`hsla(0,0%,7%,1)`), so the stage is a white
  page rather than the usual dark one.
- Added: the fake page, a button that disables itself while the transition runs, a credit line, and
  `prefers-reduced-motion: reduce` skipping the sweep and swapping the page directly.
- The unused `.booming-voice` rule was dropped.

Checked in headless Chromium: no console errors with motion or reduced motion; a mid-transition capture
shows the staircase, and after the run the loader is back to 0px wide, the page number has changed and
the button is enabled again. Not checked in Safari or Firefox.
