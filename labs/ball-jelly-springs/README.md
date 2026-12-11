# The ball, part 7: jelly springs

Part 7 of The ball, 2022–2026. What this step added: the ball gets a body, a painted face that leans, wobbles, jostles its neighbours and squashes.

A cluster of six peach balls (the current one burgundy) with serif labels. Only the painted face and label move, through `--face-x`, `--face-y`, `--face-sx` and `--face-sy`; the link's own circle never moves, so every press lands. The hovered ball leans toward the cursor and swells with a jelly wobble, its neighbours shove aside, a press squashes it and the release bounces. The loop parks when everything is still.

## Origin

Built by Burooj with his agents in October 2026 for his personal site (`beejsbj/personal-site`, main, `src/design/unique/ball-life.ts` at commit `1199a93`, 5 October 2026; `BallNav.astro` and `src/design/primitives/Link.astro` for the markup, geometry and CSS). Main was at `87b5138` when read. It merged. Nobody else's work underneath.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's three panes. With `pen.json` (title, description, tags, fonts), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen file, run `node labs/ball-jelly-springs/sync.mjs`. It comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1280×800 capture.

## Pen

https://codepen.io/editor/beejsbj/pen/01a20fe3-2952-7cd3-b3a1-e9d3eb0fd9f6

## Libraries

None, apart from Newsreader from Google Fonts.

## Differences from the original

- Ported from TypeScript to plain JS with one nav on the page. The `LIFE` constants (spring 300, damping 15, scale spring 520/17, press 0.88, bounce 3.2, squash 0.0008) are unchanged.
- Dropped the poke (a fast swipe knocking a face), the keyboard hop, the compact and row forms of the nav (only the cluster is built, so `tuning()` always returns the cluster numbers and the `(min-width: 62.501rem)` query is gone), the page-arrival sunrise animation, the current ball's breathing ring, and the satellite arrow on the external "Say hello" ball.
- Kept: hover lean, neighbour jostle, press squash and release bounce, the idle parking (no frame is scheduled while all faces are still, and the faces are handed back to CSS), and the guards: reduced motion, a fine pointer for hover, a hidden tab, resize re-measuring. Reduced motion leaves still balls with the CSS hover.
- The Link/BallNav CSS is flattened out of Astro scoping into plain CSS with the site's token values copied in as variables. The cluster geometry is the original's (300 x 336 box, centres and radii); the labels are stand-ins for the site's content.
- Links go nowhere (`preventDefault`); the stage and credit are demo content.

## Checked in

Headless Chromium (Playwright) only, with and without `prefers-reduced-motion`. Not checked in Safari or Firefox.
