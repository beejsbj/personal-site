# Gooey filter: blur, alpha threshold, atop

Pen: https://codepen.io/editor/beejsbj/pen/01a20fe3-018a-74e6-b829-f280d2318310

An experiment: the SVG gooey filter from Day Shaper, on its own. Five clay blobs that you can drag; they
melt into each other when they touch. The filter is three primitives: `feGaussianBlur` (stdDeviation 5),
`feColorMatrix` with the alpha row `0 0 0 20 -9` (a hard threshold on the blurred alpha), and
`feComposite operator="atop"` of the sharp source over the result, so each blob keeps its own gradient
and only the neck between blobs is new.

## Origin

Built by Burooj in July 2026 for Day Shaper (`beejsbj/day-shaper`, branch `master`, commit `6b11c44`,
20 July 2026, a single commit by beejsbj, agent-assisted). The filter is `index.html:188-193` and is applied
to `<g id="gClay">` at line 233. Builds on the classic gooey SVG filter recipe popularised by Lucas Bebber;
the `atop` composite is the variation Day Shaper uses.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen on CodePen.
- `sync.mjs`: from the `codepen-experiment` skill. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: 1280x900 capture.

No CDN libraries.

## Differences from the original

- In Day Shaper the filter wraps the ring arcs and clay blocks of a 24-hour dial. Here it wraps five plain
  circles, so the demo is just the filter.
- A second set of five balls, all in one colour (the `move` green gradient), with its own copy of the same filter, labelled "same colour: one material", was added for the demo at Burooj's request, so the merge reads as one material next to the multi-colour clay. The viewBox grew from 390x300 to 390x430 and each set is clamped to its own band. Filter values are unchanged.
- Dragging the circles (pointer events, clamped to the viewBox, dragged blob brought to front) is added for the
  demo. In the source the blocks are dragged by the dial's own gesture code.
- The five fills are Day Shaper's clay gradients (sleep, work, eat, move, rest: `c0`, `c1`, and the
  `lighten(c0, .14)` highlight written out as a fixed hex).
- The page uses Day Shaper's default light-sky gradient instead of the dark stage, because the clay colours are
  designed for that surface. The filter numbers are unchanged.
- Not carried: the white lip highlights, lift drop shadows and the rest of the dial.
- The filter has no animation, so `prefers-reduced-motion` only drops the grab cursor.

Checked in headless Chromium only (no console errors, with and without reduced motion; a scripted drag moved a
blob and merged it with a neighbour).
