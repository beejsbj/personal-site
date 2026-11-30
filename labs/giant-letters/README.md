# Giant B and J with links clipped inside

Published: <https://codepen.io/editor/beejsbj/pen/01a22a6d-2093-796e-b208-8697440e8834>

Two oversized SVG letters, B and J, bleed off the page edges. The link GOALS is clipped inside the B
(a `clipPath` built from the letter's own outline) and is the same colour as the letter, so it appears
only when the B is hovered and turns dark. Hovering the J makes the word "webdev" go bold and change
colour. Both letters drift back and forth on a 5 second keyframe loop with a cycling stroke colour.
No JavaScript.

## Origin

Burooj's first personal site, built by hand in May 2022 (`beejsbj/personal-site`, branch `versions/v0`,
tip `10a13b9`; the homepage first appears in `7ed1190`, 16 May 2022, and `index.html` was last changed
in `4a20cf2`, 27 Sep 2022). It was the site's live homepage until the move to the PE theme. The letterforms
were drawn by Burooj and exported from Affinity Designer (the `serif:` namespace in the markup). Tokens
come from `common-style.css`, placement and hover rules from `css/style.css`, and the loop keyframes
(`bletter`, `jletter`) from lines 131-185 of the same file.

## Files

- `index.html`: the demo as one file. Open it directly.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source (`pen.js` is empty on purpose). After editing,
  run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: from the `codepen-experiment` skill; `--pen2 <dir>` writes a CodePen 2.0 pen.
- `screenshot.png`: 1280x900 capture at 2x.

## Libraries

None. Fonts: Newsreader and Lato from Google Fonts (the site's own fonts).

## Differences from the original

- The paper surface is kept: the site's light beige by default, black under `prefers-color-scheme: dark`.
- The B, J paths, clip, transforms and numbers are verbatim. The page's heading and text block between
  the letters, and the `<head>`, were dropped. A credit line was added at the bottom.
- The GOALS link points at `#goals` instead of `goals/index.php`.
- `prefers-reduced-motion: reduce` stops the drift animation (added).
- Fonts load from a CodePen stylesheet link instead of `@import`.
- The earlier candidate note said the keyframes were unused. They are applied in `common-style.css`
  (`5s bletter` / `5s jletter` from 1070px up, `30s` below).
- Below 1070px wide the letters are outline-only with `pointer-events: none`, as in the original.

Checked in headless Chromium at 1280x900 only: no console errors, the B hover reveals GOALS, the J
hover bolds "webdev". Not checked in Safari or Firefox.
