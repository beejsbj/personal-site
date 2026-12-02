# Nested-triangle stroke draw-on (GSAP)

Pen: <https://codepen.io/editor/beejsbj/pen/01a23695-48d6-7f98-93be-1a4c85f0afc9>

Pen: not published yet (a separate publisher owns that step).

A loading-screen effect: one triangle cut into 31 nested paths. Each path has `stroke-dasharray: 888` and its `stroke-dashoffset` tweens 888 to 0 over 3s with `power2.in`, staggered 0.05s, so the hairlines spiral in toward the centre. Replay button and a stroke-width toggle.

## Origin

- Project: a client's ecosystem site (API3's), repo `beejsbj/ecosystem-website`, history on `main`.
- Pinned commit `621642d` (10 Jul 2023, "Implement a loading screen WIP", beejsbj): `components/LoadingScreen.vue` (the tween) and `components/icons/DecorationTriangle.vue` (the 31 paths, `stroke-width: 0.1`).
- The triangle appears in the repo as `components/icons/DecorationTriangle.vue` in `a922c7c` (author date 8 May 2023, "Add Vue icons for logo and decoration") and as `assets/images/triangle.svg` in `3573a8b` (17 May 2023, "Create triangle svg"). The dates are the commits' author dates; I did not untangle which file was made first. Later commits changed the stroke width to 0.4. The loading-screen component was a work in progress; it did not ship as the main loader.
- Authorship: all commits are beejsbj. The paths are a Serif/Affinity export (`serif:id` metadata, matrix transforms). Burooj said he drew the triangle, so it is used here; no designer commits exist this early.

### Whose is what

- **Burooj's:** the triangle artwork (as drawn and exported), the dash-offset draw-on, its `888` value, 3s duration, `power2.in`, 0.05 stagger, and the colour and dark gradient tokens.
- **Designers':** none; the work predates the designers who joined in 2024.
- **Third-party:** GSAP 3.13.0 from a CDN.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. `index.html`, `codepen-prefill.html`: generated; run `node sync.mjs` after editing.
- `sync.mjs` from the `codepen-experiment` skill. `screenshot.png`: the finished drawing at stroke 0.4.

CDN: `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`.

## Differences from the original

- Path data, `matrix` wrappers, `viewBox="0 0 251 220"`, the `fromTo` call and its values: as committed. The default stroke width is 0.1, as at `621642d`.
- Added for the demo: Replay (`restart()`); a stroke-width radio group: 0.1 (as committed), 0.4 (what later commits used) and 1 (heavier, mine). On a 16:9 frame the 0.1 stroke is only a fraction of a pixel and is faint, which is why the toggle exists. Changing it replays the draw.
- The loading screen is a 16:9 block (`position: relative`, `aspect-ratio`) instead of `position: absolute; inset: 0` over the viewport.
- The original set `background-color: var(--gradient-dark)`; a gradient is not valid there, so it did nothing. The pen uses `background` so the dark gradient shows (token values from `621642d`'s settings.css).
- The stroke linejoin and miterlimit that came from the SVG's inline style are set in CSS.
- `prefers-reduced-motion: reduce` shows the finished drawing (tween at progress 1) and hides Replay.

Checked in headless Chromium only: no console errors with motion or reduced motion; 31 paths found; initial dash state 888/888 confirmed; toggling the width sets the stroke and replays; end state offset 0.
