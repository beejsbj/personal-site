# Misprint jelly hover

An experiment: hover a list entry and the label tilts and bounces (-7deg on odd rows, +7deg on even rows)
while a red and cyan polygon pair jolts in behind it and keeps jelly-wobbling, like a misregistered
risograph print. The shapes are two inline SVG polygons under `filter: sepia(50%) saturate(3)`, the cyan one
with `mix-blend-mode: screen`, the red one at 0.8 opacity. It is all CSS keyframes (`jolt`, `jelly`, `tiltBounce`,
`tiltBounceAlt`), with no script and no library.

## Origin

Built by Burooj in July 2022 for the e4p "57 Exercises" project (PE apprenticeship exercises, PHP), repo
`beejsbj/pe-projects`, branch `main`, path `projects/e4p/`. Pinned: `css/animation.css` as of `693f7fb`
(2022-11-20, "fixed hover animation"; first written in `e6e5129`, 2022-07-17), `shape.php` (the two polygons)
and `list.php` (the markup). The list rules are from `list.php`'s inline style block. The page colour is from
`css/style.css`. Hand-written; the look is inspired by the UI of Persona 5 (Atlus, 2016), but the code is Burooj's and builds on no one else's work. It merged: it was part of the working project.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `screenshot.png`: row 2 hovered, 900x700.
- CodePen: https://codepen.io/editor/beejsbj/pen/01a20fe0-1728-7145-a377-7994b3f4e0f9 (public, published from commit `88fb584`).

## CDN libraries

Google Fonts "Bungee" (a stylesheet link in `pen.json`). No scripts.

## Differences from the original

- The original label font `expose` is a local `.otf`. Bungee stands in, with `expose` kept second in the stack.
- `list.php` generated rows from the exercise files with PHP. They are written out as 8 static `li` elements
  (real exercise names, with the PHP-derived numbers). Links are inert (`href="#"` and `onclick` return false).
- The page is the original red (`hsla(360, 88%, 30%)`) with a heading, a hint and a credit line added for the demo.
  The `ol`, `li`, `a` and `.ex-number` rules come from the `list.php` style block; `* { box-sizing }`, `a` and
  list resets are from the e4p `setup.css` and Meyer reset.
- Left out: the `stamp`, `pickmeBounce` and `glitch` keyframes that share `animation.css` (other pens).
- Added: `prefers-reduced-motion` shows a still frame (tilt kept, shapes shown, nothing moves).
- The keyframes, durations, delays, polygon points and filter values are unchanged.

Checked in headless Chromium only, with motion and with reduced motion: no console errors; hover was
exercised with a Playwright script and looked at. Firefox and Safari were not checked.
