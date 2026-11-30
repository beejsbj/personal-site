# Brass: gradient, screen-blend sheen and glow

Published: <https://codepen.io/editor/beejsbj/pen/01a22a66-e1b9-7e2d-980c-0df9026fda16>

An experiment: the brass finish from EmotiTone's design system, shown on a key, a button and a dial.
The fill is a 160° gradient with seven stops. The sheen is a 110° band of warm light on an `::after`
layer, blended with `mix-blend-mode: screen` and swept by animating `background-position` from -60% to
160% over 6.5 seconds (the last 45% of the cycle is a rest). A layered box-shadow gives the inset edge
light and a soft gold glow. There is no script.

| Class | What it does |
|---|---|
| `brass` | The gradient fill, the edge ink, the rest shadow and an idle sheen layer |
| `brass--ambient` | EmotiTone: the sheen sweeps all the time |
| `brass--hover` | Melograph: the sheen and a 9px glow ring appear only while a fine pointer hovers, and the face lifts |
| `brass-text` | The same fill clipped to glyphs |

## Origin

- **EmotiTone** (`beejsbj/emotitone-solfrege`, `main`). The tokens and the `.brass` utility are in
  `src/emotitone-design-system.css`, pinned at `143a807b` (27 September 2026, "promote the brass sheen
  timing to --dur-sheen / --ease-sheen"). The finish was first applied to controls in `edfbd2da`
  (8 September 2026, "brass finish") and the reduced-motion stop came in `2c74e9cd`. The brass tokens go
  back to the May 2026 design-system baseline (`850703c9`). Merged; it is what the live app uses.
- **Melograph** (`beejsbj/melograph`, `main`, also at `Projects/voice-to-strudel` on bjslab). The brass
  family was ported from EmotiTone in `0e638b1` (31 August 2026). The hover-only sheen, the lift and the
  `--shadow-brass-rest` / `--shadow-brass-hover` tokens are from `fbb33b8` and `c9910be` (1 September
  2026), pinned at `69e6759`. Merged.

All commits are by Burooj or his agents (Otto, Claude). Nothing here builds on anyone else's code. The
mic icon is Lucide's `mic` (ISC).

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's panes. With `pen.json` (title,
  description, tags, CDN styles), **these are the source.**
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen
  file, run `node labs/brass-sheen/sync.mjs`. `--pen2 <dir>` writes the three files of a CodePen 2.0 pen.
- `screenshot.png`: a 1280×900 capture.

## CDN

- Oswald 700 from `@fontsource/oswald@5.2.5` (jsDelivr), for the "Do" and "Re" keys and the wordmark.

## Differences from the original

- The tokens and `.brass`, `.brass::after`, `@keyframes brass-sheen` and `.brass-text` are EmotiTone's,
  value for value. EmotiTone's `.brass` box-shadow is written out; here it is Melograph's
  `--shadow-brass-rest`, which has the same five layers and values.
- EmotiTone runs the sheen on `.brass::after` directly. Here that is split into two modifiers so both
  behaviours sit side by side: `.brass--ambient` (EmotiTone) and `.brass--hover` (Melograph).
- Melograph's hover lift exists on two controls: the record button (`translateY(-2px) scale(1.025)`) and
  `.button` (`translateY(-1px)`). The dial is that record button (132px, dashed orbit inset 9px, mic
  icon), and the button is `.button--brass`. The key is a stand-in: a 72×112 keycap with EmotiTone's 8px
  radius. It has no brass key in either app, so it borrows the record button's lift.
- In Melograph the button is `.button.button--brass.brass` (CodePanel's "open in Strudel" link), so its
  hover sheen comes from `.brass`, as the record button's does. The label "Save take" is a stand-in.
- Reduced motion: EmotiTone stops the sweep, which leaves the band parked off the face. Melograph hides
  the band. Here the band parks across the middle of the face (`background-position: 50% 0`) so the
  still frame still shows the sheen, and the hover lift is off.
- Fonts: EmotiTone sets labels in Lets Jazz (a local file) and Melograph in Space Grotesk and IBM Plex
  Mono. The pen uses Oswald (Lets Jazz's declared fallback) for display text and the system monospace
  stack for the button and labels.
- Forced colours: a small fallback in the same spirit as EmotiTone's component owners (flat
  `ButtonFace`, no sheen). Neither utility has one of its own.
- The page, rows, captions and token swatches are for the demo.

Checked in headless Chromium only (with and without reduced motion, and hover exercised by script).
`mix-blend-mode: screen` and `background-clip: text` are supported in current Safari and Firefox, but
the pen was not opened there.
