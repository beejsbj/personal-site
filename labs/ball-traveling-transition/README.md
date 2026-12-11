# Traveling ball page transition

Pen: <https://codepen.io/editor/beejsbj/pen/01a20fe0-a53c-7151-a035-3367503ac138>

Part 3 of "The ball, 2022-2026", a series of seven pens tracing one idea (a round, bouncy, playful ball) from hand-made CSS in 2022 to spring physics in 2026. This step: **the ball becomes a page transition**, one GSAP timeline.

Click a link. A 50px ball spawns at the link's centre and arcs to the middle of the window along a motion path (`curviness: 3`, `elastic.out(0.2, 0.3)`, 0.5s). It swells to 200vw by 200vh (`expo.in`, 0.3s), squares its corners, shows the link's own text huge across the page (`.booming-voice`) and settles into the highlight colour. Then the content swaps, the text hides, and the ball shrinks to nothing at the link's position (`expo.out`, 0.3s).

## Origin

Built by Burooj (beejsbj) in his personal site, April 2023, as a Barba.js page transition (`leaveAnimation` and `enterAnimation`).

- `bbda917` (16 April 2023, "Added BarbaPage transitions"): first version. Later 16 April commits (`e1e25c7`, `3090978`) adjusted it.
- `2d8ddf8` (24 April 2023, "Page transition"): **the version ported**, `scripts/default/pageTransition.js`, 135 lines. Also carries the `.page-loader` CSS from `versions/v1:styles/default/site.css` (lines 101-125) and `.booming-voice` from `typography.css`.
- `232955b` (31 July 2023) disabled the Barba transitions; `52d9d69` (May 2024) ported the idea to swup. Neither is ported here.
- Repo: personal-site, `versions/v1`. It shipped on the site until it was disabled.
- Builds on [GSAP](https://gsap.com) with MotionPathPlugin. The original also used [Barba.js](https://barba.js.org) to fetch and swap pages; that is dropped here.

## Files

- `index.html`: the demo as one file. Open it directly (needs network for GSAP).
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: after editing the pen files, run `node sync.mjs`. `--pen2 <dir>` writes a CodePen 2.0 pen. From the `codepen-experiment` skill.
- `screenshot.png`: 900x700 capture after a round trip, back on the first panel.

CDN: GSAP 3.13.0 and MotionPathPlugin 3.13.0, from `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/`.

## Differences from the original

- `leaveAnimation` and `enterAnimation` are as committed: same tweens, order, values, easings. Only change is dropping the `export default` wrapper, `barba.init` and a commented-out hook.
- **Barba dropped.** A click handler runs leave, then enter, as Barba does, passing the same `data` shape (`trigger`, `current.container`, `next.container`).
- **The page swap is faked.** Where the original parsed the fetched HTML with `DOMParser` and replaced `html` class, `head`, `header`, `main` and `footer`, the pen shows the next of three `<section>` panels and hides the current one.
- `.page-loader` gets `top: 0; left: 0`. In the original it was fixed with no offsets and sat wherever it fell in the page; the explicit corner makes the starting point reliable.
- `.booming-voice` font size is a `clamp(3rem, 14vw, 11rem)` stand-in for the site's `--step-5` scale, in Georgia 800 instead of the site's font.
- The palette is the default theme's (`--paper`, `--color`, `--highlight`, `--color-tertiary` from `colors.css`), on its paper background, not a dark stage.
- Added for the demo: the three link circles, the panels and their text, a `busy` flag so a click is ignored mid-transition, and ignoring a click on the current page.
- Under `prefers-reduced-motion: reduce` the panels swap with no ball. This is new.
- The original used page-relative coordinates (`getBoundingClientRect` minus body) for a fixed element, which only agrees with the viewport when the page is not scrolled. It is kept as written; the demo page does not scroll.
- Also as written: the ball is positioned by its top-left corner at the link's centre, so it starts slightly down and right of the link's middle.

Checked in headless Chromium only: no console errors with motion and with reduced motion; a real click ran the full sequence (ball mid-arc, then the covering page with the link's name), left only the target panel visible and the loader at opacity 0 with inline styles cleared; a round trip back to the first panel worked; with reduced motion the panels swapped without a ball.
