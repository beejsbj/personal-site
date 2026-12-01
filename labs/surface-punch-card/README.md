# Surface: punch card

Pen: <https://codepen.io/editor/beejsbj/pen/01a23031-6070-75be-a1c4-e22657c28ca1>

Part of Surfaces.

Card stock on a desk, with one hole per set. The next hole is printed in type; tap it and it is punched through (the desk colour shows in an inset-shadow hole) and a tilted handwritten number lands in it. Sets under the target are written in red pencil. Tap a punched hole to take it off. Below it, a receipt slip cut with a conic-gradient tooth mask.

How it differs from the existing pens: Brass sheen is metal and 13 Black textures are dark noise and halftone. This one is paper print: the surface is the inset-shadow "hole" and the printed-versus-written split (type on card, ink on desk). It is not the qrng-lottery "Punch-card dials" pen either, which is blend-mode slashes on a black board.

## Origin

By Burooj's agents (Claude commits, 21 to 24 November 2026), for Burooj, in the Fitness lab on bjslab: `Labs/fitness`, commit `d5346f7` (23 November 2026), `app/web/src/ui/Holes.tsx`, `styles/components.css` (the holes at ~215-250, `write` at line 40, the receipt tooth mask) and `styles/tokens.css`. The app later left the Lab for its own repo, `Projects/gym` (`be9a5df`). Nobody else's work is under it. Typefaces: Instrument Sans and Caveat (Google Fonts, SIL OFL).

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `index.html`, `codepen-prefill.html`: generated.
- `screenshot.png`

## CDN libraries

None. Instrument Sans and Caveat from Google Fonts.

## Differences from the original

- React became a ~40-line vanilla script; tap punches the next hole, tap on a written one takes it off. Dropped: long-press edit sheet, the `+` extra-set hole, timing sets, ladders, haptics, `MiniHoles`, `compact`.
- Fonts: Instrument Sans Variable and Caveat Variable (self-hosted in the app) became Google Fonts static weights.
- Token values (`--ground`, `--card`, `--ink`, `--pencil` and so on), hole sizes, the `write` keyframe and the `TILT` array are the original's. The `small` unit label is 9px with no tracking so "seconds" fits in a 60px hole (original: 10px).
- Receipt tooth mask is from the same stylesheet; the demo slip text and card layout are new.
- Reduced motion removes the transitions and the write animation.

Checked in headless Chromium, motion and reduced motion: no console errors; punch adds a hole, tap removes it.
