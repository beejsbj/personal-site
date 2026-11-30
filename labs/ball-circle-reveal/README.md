# The ball, part 4: circle reveal from the click point

Part 4 of The ball, 2022–2026. What this step added: the ball stops being a thing on the page and becomes the page, a circle that opens from wherever you clicked.

Two panels swap. A click sets `--click-x` and `--click-y` on the root from the clicked button's centre; the next panel starts as `clip-path: circle(0% at var(--origin-x) var(--origin-y))` and transitions to `circle(75% at 50% 50%)` over 1s (`cubic-bezier(0.5, 0, 0.15, 1)`).

## Origin

Built by Burooj in May 2024 for his personal site's v2 (`beejsbj/personal-site`, branch `versions/v2`): commit `52d9d69` (18 May 2024, "Add swup animations") and `28d58d1` (19 May 2024, "fix swup animation"). Hand-made. It merged: v2 is in the repo's history. Source files: `styles/default/animation.css`, and the `visit:start` hook in `scripts/default/index.js`. `28d58d1` switched the origin from a viewport fraction to the clicked element's centre in px, so that is the version ported. It builds on the clip-path circle reveal in [Swup](https://swup.js.org/)'s docs examples.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's three panes. With `pen.json` (title, description, tags, fonts), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen file, run `node labs/ball-circle-reveal/sync.mjs`. It comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1280×800 capture.

## Pen

https://codepen.io/editor/beejsbj/pen/01a20fe1-a492-7163-bd43-ab0ed4665f83

## Libraries

None, apart from Newsreader and Lato from Google Fonts.

## Differences from the original

- Swup is gone. The page transition lifecycle (`is-changing`, `to-circle`, `is-next-container`, which Swup and its Parallel plugin set) is done by hand in `pen.js`: the next panel is shown with `is-next-container`, the class is removed to start the transition, and everything is cleaned up on `transitionend`.
- The `visit:start` hook became a click handler on the buttons. It still reads the element's `getBoundingClientRect()` centre. The `x`/`y` default of 0.5 and the `console.log` were dropped.
- The original `html.is-changing .transition-reveal` rule paints both panels with `--highlight` while changing, so both panels flash highlight until the transition ends. Kept.
- The two panels, buttons, headline and credit are demo content. The unrelated keyframes in the same `animation.css` (blob, toggle-flip, bounce-in-top and so on) were not carried.
- With `prefers-reduced-motion: reduce` the panels swap at once with no circle.
- The page's paper and ink colours come from v2's `colors.css` (hue 3).

## Checked in

Headless Chromium (Playwright) only, with and without `prefers-reduced-motion`. Not checked in Safari or Firefox.
