# The ball, part 5: a circle that grows into a pill

Part 5 of The ball, 2022–2026. What this step added: the ball becomes a button, a dot behind the label that stretches into a pill on hover.

A `.button` has a `::before` circle (3em, `border-radius: 50%`) behind its label. On hover or focus the circle's width goes to 100% and its radius to 3em, so it stretches into a pill under the text, and the text colour inverts. `.button.outline` is the same with a ring.

## Origin

Built by Burooj on 15 May 2024 in his personal site's v2 (`beejsbj/personal-site`, branch `versions/v2`, commit `cf19b9f`, "New single page version"), `styles/default/components.css`. Hand-made. It merged. Nothing underneath it is anyone else's.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's three panes. With `pen.json` (title, description, tags, fonts), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen file, run `node labs/ball-circle-to-pill/sync.mjs`. It comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1280×800 capture.

## Pen

https://codepen.io/editor/beejsbj/pen/01a20fe1-efdb-7cbe-a239-691588b38a70

## Libraries

None, apart from Newsreader and Lato from Google Fonts.

## Differences from the original

- The CSS is the original's: same selectors, values and order. Comments and the unused `.bubble` variant were not carried.
- `aspect-ratio: unset` in the hover rule does nothing (the ball is sized with `height` and `width` of 3em), so it is kept as written. The real morph is `width` 3em to 100% and `border-radius` 50% to 3em.
- The three samples, heading and credit are demo content; the `a` elements use `href="#"`.
- Colours are v2's `colors.css` variables at hue 3, copied for the paper, ink, `--color`, `--color-light` and `--highlight` the rules use.

## Checked in

Headless Chromium (Playwright) only, with and without `prefers-reduced-motion`. Not checked in Safari or Firefox.
