# Hero curves: draw-on, then float

Pen: <https://codepen.io/editor/beejsbj/pen/01a23029-d8e2-79a9-ac71-99219e6336b2>

Thirty hairline mint curves draw themselves across a dark ground with a GSAP `strokeDashoffset`
tween, then every path floats up and down on a phase-shifted yoyo. Each stroke has its own
linear gradient that fades to near-black at both ends, so the bundle reads as a ribbon of light.

## Origin

Built by Burooj for the API3 OEV Network site in June 2024, as `OEVHeroCurvesDecoration.vue`
(`beejsbj/ecosystem-website`, branch `main`, file at `8d70618`; the animation was written in
`7a85ec8` (19 June 2024) and finished by `3ee6683` (24 June 2024), all by beejsbj). It shipped in
the OEV hero. The desktop variant is ported; the 30-path mobile variant is dropped.

**Who made what.** Burooj (2026-11-29): he copied the curves from API3's Figma and re-exported them
through Affinity for cleaner ids, then animated them. So the curve shapes are API3's design; the GSAP
timelines, the dash trick and the stagger are his. The credit line on the demo says so. His earlier,
fully hand-made hero decoration (a fan of lines, May 2023) is the `lines-hero` pen.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: CodePen's panes and metadata. **These are the source.**
  After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: from the `codepen-experiment` skill; also `--pen2 <dir>` for a CodePen 2.0 pen.
- `screenshot.png`: 1280x900 capture.

## Libraries

- GSAP 3.13.0 from jsDelivr (`https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`).

## Differences from the original

- Vue component to plain markup. `useGsap` and `gsap.context` are plain `gsap` calls; the
  `ui.isMobile` / `ui.isDesktop` switch is gone, only the desktop SVG remains.
- Same numbers: dash length 9000, 5s linear draw, float `y: 15` to `-15`, 5s `power1.inOut`,
  stagger `each: 0.5`, `yoyo`, `repeat: -1`.
- The original ran the draw in a context and killed it after 2s; that is kept.
- The original CSS (`picture` absolute and filling the hero, `z-index: -1`) is kept but the
  `z-index` is 0 so it sits behind the labels inside the demo stage; the mobile `150%` width is dropped.
- Added for the demo: dark `#030303` stage (the gradient end colour), a label, a Replay button and
  the credit line.
- Added: `prefers-reduced-motion: reduce` shows the fully drawn curves as a still frame (the
  original has no handling). It reacts live to the setting.

## Checked

Headless Chromium via `check.mjs`: no console errors or exceptions with motion or reduced motion;
30 paths found; the reduced-motion render matches the end of the draw. Not checked in Safari or Firefox.
