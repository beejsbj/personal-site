# 13 Black: the constant grain (textures)

Published: <https://codepen.io/editor/beejsbj/pen/01a22a72-a533-7a0c-8078-d02faeb9b30f>

A swatch board of the texture system behind 13 Black, Burooj's monochrome-poker identity. All CSS:
no images, no libraries. Four ideas on one page:

1. **Crushed grain.** An inline-SVG `feTurbulence` data-URI (`--noise`, fractal noise at 0.65, 3 octaves)
   laid over the whole page at 0.35 opacity, with `filter: contrast(1.4) brightness(1.2) saturate(0.5)`
   on the body so the noise crushes into paper grain. A checkbox turns it off and on.
2. **Dot tokens.** `--points` (16px), `--points-tight` (10px) and `--radial-points`, a radial vignette
   stacked over the dot tile.
3. **Halftone fade.** A `radial-gradient` dot tile masked by a second `radial-gradient`, so dots
   dissolve toward the edges. A slider changes the dot size.
4. **Pattern tiles and blur blobs.** 4-6px checkers, diagonal and point tiles (black at low opacity, so they tint any surface), and two
   large blurred circles that glow in the corners (`blur(30vmin) opacity(0.4)`, colour from `--hue`).

## How this differs from "Various ways to do noisy Gradients"

Burooj's March 2024 pen (https://codepen.io/beejsbj/pen/ZEZbMmK) is about one thing: the same
feTurbulence noise as a single overlay on a light, coloured page, showing that it turns flat CSS
gradients and coloured cards into noisy ones (multiply-blended cards, orange and blue, a photo, five
noise variants and their filter values). This pen is not about gradients. It is monochrome and
black-first, and noise is one swatch of six. The point here is the rest of the texture system: the
dot-grid tokens, the radial-masked halftone, the pattern tiles, the blur blobs, and noise as a page-level
filter with a toggle. The pen shares a base snippet with the old one, which is the same `--noise` data-URI;
the grain filter and everything else are new.

## Origin

- Noise token, body grain filter and blur blobs: 13 Black site, March 2024
  (`beejsbj/13-black`, `assets/styles/settings.css`, `site.css`, `components/BlurDecoration.vue`;
  commits `1b6088b` to `4f3e0bb`, 9 to 12 March 2024, by beejsbj; repo HEAD `a003d8e`).
- Swatch board, dot tokens, halftone mask, crushed-grain card: the 13 Black Design System preview
  `preview/textures.html`, `_card.css` and `colors_and_type.css`, May 2026. These files are untracked in
  the repo's working tree (not committed), so there is no commit to pin; they were read from the Mac
  working tree. They were made with Burooj's agents.
- Pattern tiles (`--checkers`, `--diagnol`, `--points` at 4px): Burooj's 2023 CSS starter kit,
  `TimesThreeDX/timesthreedx.github.io` `styles/settings.css` at `f35fe25` (24 November 2023, beejsbj).
  **Builds on** [Hero Patterns](https://heropatterns.com) by Steve Schoger (CC BY 4.0): the tiles are
  in that style and likely derived from it, which is why the demo credits it.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: CodePen's panes and metadata. **These are the source.**
  After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: 1280x900 capture of the first rows.

No CDN libraries.

## Differences from the original

- The swatch board merges the 13 Black preview card with settings from the 2024 site and a pattern set
  from 2023; none of the originals had all of it on one page.
- The 2024 `--noise` data-URI carried `<script xmlns=''/>` fragments (browser-extension junk); removed.
  The 2026 `--points` was a Serif-exported SVG with a transform stack; the pen uses the 2026 design-system
  tile (`r=3.16` circle, 16px) instead. `--points-tight` is from the 2026 system only.
- The halftone swatch is the original (1.2px dot at 8px, mask 30% to 75%); the dot-size slider, the
  grain toggle and the hue slider are added.
- Blur blobs were `position: fixed` circles in `vmin` over the whole page. Here they sit in one swatch and
  use `cqmin` (container query units) with the same proportions, blur and opacity. In a swatch they are
  subtle, as in the original.
- Pattern tiles are drawn on a mid-grey and on `--color` instead of a white card: on the page's brightness
  filter, white clips and hides the tiles. Tiles themselves are unchanged.
- Fonts: system UI and monospace stand in for Unbounded, Lato and JetBrains Mono (no external fonts).
- `--card-red`, the token layout and other design-system parts not about texture are dropped.
- With `prefers-reduced-motion` nothing needs to change: there is no motion.

Checked in headless Chromium only: no console errors with motion or reduced motion, and the toggle and
both sliders were exercised. Not checked in Safari or Firefox (`mask` and `container-type` are both
widely supported but were not looked at).
