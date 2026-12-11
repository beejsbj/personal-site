# Logo-assembly loader (GSAP timeline)

Pen: <https://codepen.io/editor/beejsbj/pen/01a23694-b46c-7f79-a198-e93d31b09727>

Pen: not published yet (a separate publisher owns that step).

Two letters rise with `back.out(1.7)` on a stagger, three bars drop in with `elastic.out(1,0.6)`, tilt to -20deg and snap straight with `back.out(4)`, a caption fades in, and the overlay fades out. All overlaps are negative offsets on a single timeline. A Replay button restarts it.

## Origin

- Project: a client's ecosystem site (API3's), repo `beejsbj/ecosystem-website`, branch `main`.
- `components/oev/OEVLoader.vue` lines 25-115, read at HEAD `8d70618`. History: `8106a4c` "Add splach loader" and `abb3677` "add network" (18 Feb 2024), `727f5c1` (17 Mar 2024, moved into a `useGsap` composable, the 78-line timeline), later edits `f53f5d6` (25 Jun 2024), `45402d9` (4 Jul 2024), `d1c2ce2` (10 Sep 2024, docs and comments). All by beejsbj. Merged.
- The timeline ported is the HEAD version, whose values are identical to the March 2024 one apart from the comments.

### Whose is what

- **Burooj's:** the whole GSAP timeline: every duration, ease, stagger and offset (`-=0.7`, `-=0.6`, `-=0.35`, `-=0.6`, `-=0.3`), the starting state (`y: 100`, `y: -100`, `scale: 0.5`, `rotate: 10`) and the overlay CSS.
- **Not his:** the logo artwork. The original SVG is a Serif/Affinity export of the client's mark, so it is not reproduced. The ring, three bars and V here are simple shapes I drew in the same rough proportions (viewBox 370x128, same ids `O`, `E`, `V`, `tilted-E` so the selectors are his). The caption word is "LOADING" in place of the client's name.
- **Designers':** the mark and brand belong to the client and its designers. The timeline does not use any of their code.
- **Third-party:** GSAP 3.13.0 from a CDN.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. `index.html`, `codepen-prefill.html`: generated; run `node sync.mjs` after editing.
- `sync.mjs` from the `codepen-experiment` skill. `screenshot.png`: timeline paused at 1.3s, bars mid-tilt.

CDN: `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`.

## Differences from the original

- Timeline values unchanged. `useGsap((gsap) => ...)` becomes plain `gsap`, wrapped in `build()`.
- Letterforms redrawn (see above); fills set in CSS (`fill: #ebebeb`) rather than inline `rgb(235,235,235)`; the SVG matrix wrappers are gone because the shapes are drawn at their final size.
- The overlay is `position: absolute` inside a 16:9 demo frame instead of `fixed` over the viewport (`100%` instead of `100vw`/`100vh`; `70cqmin` instead of `70vmin`). A stand-in "page underneath" shows when the overlay fades out.
- Caption colour: `var(--indigo, var(--blue))` as written; `--blue` is set to a periwinkle (`#7f8cff`) since the site's palette is not carried over.
- Added: `overflow: visible` on the SVG so the tilted bars are not clipped; a Replay button (`timeline.restart()`); the demo frame and stage.
- Under `prefers-reduced-motion: reduce` the timeline does not run: the finished mark and caption show as a still frame and the Replay button is hidden. (The original had no reduced-motion handling.)

Checked in headless Chromium only: no console errors with motion or reduced motion; screenshots looked at; after the timeline ends the overlay is `display: none`; clicking Replay restores `display: grid; opacity: 1`; the reduced-motion still frame rendered.
