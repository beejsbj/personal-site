# Image filters from burooj.dev: three inks, print, woven

Pen: <https://codepen.io/editor/beejsbj/pen/01a23693-93ce-7a1c-afb9-6a1a356ab65e>

One photo, shown through three treatments from burooj.dev side by side. Choose a sample (Wall, Sea,
Meadow) or give it your own image with the file input or by dropping it anywhere on the page. A photo you
add stays in the browser: it becomes a `blob:` URL, is read by the page's own script and is never uploaded.
A file the browser cannot decode shows an error and leaves the last photo in place.

It merges three earlier pens, `image-three-ink`, `image-hion-print` and `image-hion-woven`, whose values
are unchanged. The only thing shared is the loading: one measured, decoded photo is handed to each
treatment.

| Treatment | Technique | Where it came from |
|---|---|---|
| Three inks | One SVG filter: `feColorMatrix` to luminance, blur 1.6, `feComponentTransfer` discrete tables of 10 black, 8 red, 12 white; on the Wall portrait a hand-traced cut-out | Calling Card lens of burooj.dev, Oct 2026 |
| Hion print | CSS `grayscale(1) contrast(1.12) brightness(1.04)` multiplied into a cyan or magenta frame, canvas-drawn paper tooth over it | Hion lens of burooj.dev, Oct 2026 |
| Hion woven | Canvas: one sample per crossing, 4x4 Bayer dither, pastel thread floats, seven weaves | Hion lens of burooj.dev, Oct 2026 |

## Is the look made at runtime?

Yes, for all three; that is why this is a slice. Checked on 2026-11-25:

- The photo is an unprocessed colour selfie, `public/images/burooj4.jpg` (1260 x 2240, 279,115 bytes,
  `932a121`, June 2026). `src/prism/shells/calling-card/portrait.ts` builds an inline SVG whose `<image href>`
  is that photo with `filter="url(#cc-portrait-N-ink)"`; on the live site (`?prism-face=calling-card`) its
  computed `filter` is `url("#cc-portrait-1-ink")`.
- On `?prism-face=hion` the portrait's `<img>` has a computed `filter` of
  `grayscale(1) contrast(1.12) brightness(1.04)` and `mix-blend-mode: multiply` on an `rgb(255, 92, 200)` frame
  with a `blob:` tile at `128px 128px`, opacity 0.55. A 300 x 375 capture of the live portrait against the
  pen's magenta print: mean level 129.8 against 129.3 of 255, mean per-pixel difference 5.2 (10.5 with the
  tooth, which is high-frequency grain).
- `src/prism/shells/hion/woven.ts` reads each `[data-woven-cover]` figure's own `<img>` with `getImageData`
  and paints the cloth onto a new canvas; there is no pre-woven asset. The port draws byte-identical canvases
  to the original: I bundled the pinned `woven.ts`, `stitch.ts`, `fabric.ts` and `pastel.ts` with esbuild
  (`still()` stubbed) and ran `weaveCovers()` on the same photo in the same 300 x 375 frames, 0 differing
  bytes for both hues across plain, twill, satin and herringbone at device pixel ratios 1 and 2.

## Origin

- Project: burooj.dev, the Calling Card and Hion lenses, behind the Prism lure.
- Repo `beejsbj/personal-site`, branch `main`, pinned at `87b5138` (lens files unchanged at the current
  `6df4515`). Merged and live.
- Three inks: `portrait.ts` by beejsbj, `529285b` (2026-09-30, "Rebuild Calling Card as the Persona 5 game
  UI") and `5493b82` (2026-10-01, content contract). Styles in `home.css` (`.cc-portrait*`); the dot flash is
  `flashPortrait()` in `micro.ts`.
- Hion print: `src/prism/shells/hion/shell.css` "Portraits and pictures", beejsbj `b37946a` (2026-10-01,
  "Hion, second pass: one braided cord, drawn in pastel on black"); `5493b82` (beejsbj) and `4d5761f` (Otto)
  later added video and woven-cover rules. The tooth: `toothTile()` and `rng()` in `pastel.ts`, same commit,
  turned into a CSS custom property by `cssTextures()` in `index.ts`.
- Hion woven, made with Burooj's agents: `woven.ts` by Otto (`4d5761f`, 2026-10-06; `58ad70c`, 2026-10-12,
  weaving in slices); `paintCrossing()`, `drape()` and the ground sprites in `stitch.ts` by Otto (`d8947fb`,
  `0f79fdf`, `ba26416`, `9cf4f5f`, 2026-10-06 to 10-12), last touched by Claude (`1574b85`, 2026-10-26);
  `topAt()` in `fabric.ts` by Otto (`ba26416`); `paint()` and `rng()` in `pastel.ts` from beejsbj `b37946a`,
  flattened to one smooth line by Otto and Claude (`f67143c`, `e149e73`, `d673410`, `1574b85`, 2026-10-16 to
  10-26).
- Builds on: the look of the cut-out character portraits in the Persona 5 menus (Atlus), no code from it.
  Hion is after the hion lights of Kilahito in Brandon Sanderson's *Yumi and the Nightmare Painter*
  (`docs/grilling/prism-pause.md`), no code from it. The 4x4 Bayer matrix is the standard one.
- Photos: Burooj's own, loaded from the URLs burooj.dev already serves (`https://burooj.dev/images/burooj4.jpg`
  (default), `burooj5.jpg`, `burooj1.jpg`). CodePen's free plan has no asset upload, so the pen depends on
  those URLs staying up. Reading their pixels (woven) needs CORS: burooj.dev sends
  `access-control-allow-origin: *` today and every image loads with `crossorigin="anonymous"`. If that header
  went away the samples would fail to load; an uploaded file always works.
- Fonts: Aboreto and Literata from Google Fonts, as the Hion lens uses them.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`, `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: 1280 px wide at 2x, the default Wall photo through all three treatments.

CDN: Google Fonts stylesheet for Aboreto and Literata (unversioned). No scripts.

## Differences from the originals

Unchanged, per treatment:

- Three inks: the filter (matrix values, blur 1.6, the 10/8/12 `table()` and its ink values), the silhouette
  path, the `full` view box `-60 560 1380 1680`, shadow offset `translate(-46 26)`, 52-unit mitred white edge,
  18-unit dot pattern rotated 30 degrees, and `flashPortrait()` (dot flash in `steps(3, end)` over 260 ms plus
  a 0.018 squash, skipped under reduced motion). Photos are laid out 1260 units wide; the dot band is
  proportional (25% to 43.75% of height).
- Hion print: the frame, filter, blend, 0.5 s transitions, tooth layer, 4:5 crop at `50% 30%`, caption type and
  palette; `toothTile()` and `rng()` as they are (tone `[6, 4, 8]`, cover 0.4, seed 17).
- Hion woven: `weaveCover()` (pitch rule, cover crop, luminance weights, Bayer thresholds `0.55 + b * 0.45`
  and `b * 0.6`, 8 ms slices through `requestIdleCallback`, the `plain` fallback), `drape()` seed 31,
  `variant()`, `paintCrossing()`, `topAt()` for all seven weaves, the ground sprites, `float()`, `paint()`,
  `rng()`, the frame, cover and hover CSS. Its crop is centred, as before.

Carried from the earlier ports (see their commits): the original `.hion-work:hover` rule becomes each
figure's own hover and focus, and figures are focusable; both hues are shown at once (the site assigns one
at runtime); the cut-out is offered only for the Wall portrait; weave is a menu; `stitches()` keeps only the
ground sprites; `mark()` is folded into `paint()`; the `IntersectionObserver` and `still()` are dropped.
Dropped from the site: `bust` variant, fly-up entrance, the COMMAND screen, the threads, wound corners, the
caption link and other textures.

Changed in the merge:

- One loader. A single `use()` probes the photo (`crossOrigin = "anonymous"`, so the woven pixel read works),
  then hands the same `{src, alt, w, h, traced}` to the three treatments. Later picks win over slow earlier
  ones; a photo that fails keeps the last one. This replaces three copies of the sample table and the upload
  handler.
- One paper tooth: the print and woven pens each drew the same tile (same tone, cover and seed); it is drawn
  once.
- The ink pen's own "before" SVG panel is replaced by one plain photo panel, cropped as the prints crop it
  (4:5, `50% 30%`), shown next to the three inks. The ink panel is 4:5 at the panel width instead of a
  64vh-high box.
- `.hion-picture__frame img` keeps `object-position: 50% 30%` only for prints (`data-kind="print"`), as the
  separate pens had it; woven frames stay centred.
- Under reduced motion the one reduced-motion rule from the woven pen (no animation or transition on
  `.hion-picture`) now covers the print too, as the print pen had already turned its transition off.

Added for the demo: the drop target (the whole page, with a highlight while a file is held over it), the
error line, the privacy line, a lens heading with technique and origin per row, notes per row, the status
line and the credit.

## Checked

Headless Chromium (Playwright 1.63) only. The skill's `check.mjs`: no console errors with or without
reduced motion. My own script, in the same browser: for the default Wall photo, the Sea sample, an uploaded
PNG set on the file input, and a PNG delivered by a synthetic drop event, the ink panel, the plain photo, both
prints and both woven canvases all rendered (woven canvases counted, image widths read) and the sample
buttons' `aria-pressed` followed; the cut-out is on for Wall and off for the others; a text file renamed as
upload shows the error, with `role="status"` text in the error colour, and keeps the previous photo; hovering a
print gives `filter: none`; at 390 px there is no sideways scroll and the covers re-weave. Not checked in
Safari or Firefox, with a real drag from the desktop, or with a very large photo.
