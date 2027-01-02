# Magnetic circles: parallax at two depths

Pen: <https://codepen.io/editor/beejsbj/pen/01a20fe0-475c-714b-9f1c-0e0a7c38a77d>

Part 2 of "The ball, 2022-2026", a series of seven pens tracing one idea (a round, bouncy, playful ball) from hand-made CSS in 2022 to spring physics in 2026. This step: **the circle moves**, leaning toward the cursor, with GSAP.

Give an element the class `.magnetic`. On `mousemove` the element follows the pointer by up to 40px and its first child by up to 20px, so the label floats at a different depth from the circle. On `mouseenter` the child squishes to scale 0.9. On `mouseleave` both spring back with `elastic.out(0.7, 0.4)`. Magnets that contain another magnet are skipped (`:not(:has(.magnetic))`).

## Origin

Built by Burooj (beejsbj) in his personal site, March 2023. All hand-made; the pattern is the common "magnetic button" parallax and no source is named in the code.

- `e9a0aaf` (21 March 2023): the **first version**, `animateIndividualMagnetic` in `scripts/default/index.js`. It only ran on the site-menu links above 1000px wide, used a bigger pull (80 for the circle, 50 for the label `<span>`), `pageX`/`pageY`, and a looser `elastic.out(1.1, 0.4)` return, and had no squish. It is not ported; it is the draft of this one.
- `b4ac8e3` (27 March 2023, "Add magnetic class to circles") and `7afdce3` (29 March 2023, "Refactor script"): the generalised `.magnetic` version. **This is what is ported**, as `versions/v1:scripts/default/animateMagnet.js` (64 lines; `versions/v2` carries it on).
- Repo: personal-site. It shipped on the site on circles, picture cards and menus.
- Builds on [GSAP](https://gsap.com) for the tweens.

## Files

- `index.html`: the demo as one file. Open it directly (needs network for GSAP).
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: after editing the pen files, run `node sync.mjs`. `--pen2 <dir>` writes a CodePen 2.0 pen. From the `codepen-experiment` skill.
- `screenshot.png`: 900px wide capture of the whole page.

CDN: GSAP 3.13.0 (`https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`).

## Differences from the original

- The movement numbers (40, 20, 0.9), durations (0.4, 0.3), eases and the `:not(:has(.magnetic))` selector are as written. The script is the same function, with `export default` dropped.
- The original `mouseenter` handler tweens the wrapper with only a duration and ease, no properties, so it does nothing. It is kept as written.
- `gsap` is a global from the CDN, as it was on the old site, not an import.
- The original was run on the site's menu circles, images and cards. The demo uses four circles, a gradient stand-in for a photo, and a dashed box with a circle in it to show the nested case.
- Palette and circle sizes are the default theme's colours (`--highlight`, `--color`, paper background) from `versions/v1:styles/default/colors.css`; sizes are for the demo. The pen sits on that paper rather than a dark stage because the colours belong to it.
- Under `prefers-reduced-motion: reduce` the listeners are not attached, so the circles stay still. This is new.
- The e9a0aaf first version is described above but not shown.

Checked in headless Chromium only: no console errors with motion and with reduced motion; hovering the first circle moved it and its label (translate about 15px and 12px, label scaled 0.9) and returned both to 0 after leaving; the outer box of the nested sample got no transform. Touch devices have no hover, so nothing happens there.
