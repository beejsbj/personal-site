# The ball, part 6: drag, throw, bounce

Part 6 of The ball, 2022–2026. What this step added: physics. The ball can be picked up and thrown.

Four round buttons (one burgundy, three peach) drift away from the cursor on a damped spring, can be dragged with a mouse, and when released fly under gravity, bounce off the window edges and settle. A "Return balls" button brings them home when they have moved.

## Origin

Built by Burooj with his agents (Codex and Claude) in September 2026 for his personal site (`beejsbj/personal-site`), branch `codex/default-theme-play`, commit `3f18f3d` (20 September 2026, "feat: make the default circles playful and throwable"), file `src/design/unique/playful-blobs.ts` with the markup and CSS of `DecorativeBlobs.astro`. The branch has not merged into main. The step function `advancePlayfulBlob` (gravity 720, drag `exp(-2.2 dt)`, spring 190/23, restitution 0.62, dt clamp 0.032) is unchanged. It builds on his 2023 magnetic buttons and 2022 blob keyframes (parts 1 and 2 of the series).

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's three panes. With `pen.json` (title, description, tags, fonts), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen file, run `node labs/ball-playful-throw/sync.mjs`. It comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1280×800 capture.

## Pen

https://codepen.io/editor/beejsbj/pen/01a20fe2-85b8-74db-aa90-f66252665c8e

## Libraries

None, apart from Lato from Google Fonts.

## Differences from the original

- Ported from TypeScript to plain JS: types removed, nothing else in the step function or pointer drag and throw changed.
- Dropped the keyboard handling (arrow nudge, Space to toss, Home/Escape), the screen-reader help paragraph that described it, and the Astro lifecycle hooks (`astro:before-swap`, `astro:page-load`). The AbortController is only used for its signal.
- Colours and sizes are the site's `tokens.css` values (page `#d9d7d0`, peach `#e5b483`, burgundy `#7c2621`) written as CSS variables; the container is `min(20rem, 70vw)` wide instead of the site's grid column. Layout of the four balls inside it is the original's percentages.
- As in the original, `disabled` is removed from the balls on load even where motion is off, and the page is then a set of still, inert buttons (`data-motion="paused"`). The motion guard is the original's: fine pointer, hover and no reduced motion, and the page being visible.
- The stage text and credit are demo content.

## Checked in

Headless Chromium (Playwright) only, with and without `prefers-reduced-motion`. Not checked in Safari or Firefox.
