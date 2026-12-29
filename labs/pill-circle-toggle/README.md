# Pill and circle swap toggle

Published: <https://codepen.io/editor/beejsbj/pen/01a22a6b-f320-793a-aa38-c8d34c885721>

A two-language switch in pure CSS. Two pseudo-elements (`::before` and `::after`) of one `<label>` trade
size and position when the hidden checkbox is `:checked`: a 54px circle grows into a 140x70 pill while the
pill shrinks to a circle at the other end. A 0.5s transition runs on `top`, `left`, `right`, `width` and
`height`, and z-index swaps so the circle always sits above the pill. No JavaScript.

## Origin

Burooj's e4p exercise app (PHP exercises with a PHP/JS runner toggle), November 2022:
`beejsbj/personal-site`, history, commit `ddeeec0` ("fix checked animaiton", 11 Nov 2022), file
`styles/components.css` (the `toggle-switch` custom element). The toggle first came in with the e4p
exercise detail page at `265f57d` (31 Oct 2022). In the app a small script saved the state to
`localStorage` and switched the runner; only the CSS is ported. The `toggle-flip` keyframes in
`styles/animation.css` were unused and are not carried. Not merged work; it was on the site's main line.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source (`pen.js` is empty on purpose). Run
  `node sync.mjs` after editing.
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: from the `codepen-experiment` skill; `--pen2 <dir>` writes a CodePen 2.0 pen.
- `screenshot.png`: 1280x900 at 2x.

## Libraries

None.

## Differences from the original

- The two imgur logo images (PHP and JS) are gone. They are replaced by inline SVG data URIs of the words
  "PHP" and "JS", with the same `background-position` and `background-size: contain` rules. The text
  anchors in the SVGs were nudged so the pill's word is not hidden by the circle.
- `toggle-switch` gets `display: block` with the 140x70 size, and the `label` gets `display: block`. In the
  app these came from a global reset; here they are explicit. The 0.6 scale, colours, radii, offsets and
  transition values are as written.
- Dropped the app's JS (localStorage and the runner).
- Demo stage: dark page, two samples (one starting unchecked, one checked), captions and a credit line.
- `prefers-reduced-motion: reduce` removes the transition (added).

Checked in headless Chromium only: no console errors with motion or reduced motion; clicking both
switches toggled their state and swapped the shapes. Not checked in Safari or Firefox.
