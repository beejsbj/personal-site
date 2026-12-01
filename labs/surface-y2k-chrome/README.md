# Surface: Y2K chrome plates

Pen: <https://codepen.io/editor/beejsbj/pen/01a23031-fbb5-75d1-bbc7-af696bf785b5>

Part of Surfaces.

Seven plates from one button file: classic bevel, chrome, hot pink, matrix, cyber, holographic foil and glass. The material is made of three things: a three-stop gradient, a 1px white highlight and a 1px dark inset-shadow bevel, and a light "scan" band that sweeps across on hover. A checkbox flips the warm-grey scale from dark (bronze-gunmetal) to light (brushed silver), as the original theme does ("dark mode just inverts the lightness values").

How it differs from the existing pens: Brass sheen is a gold gradient with a screen-blend sheen on emotitone's tokens; this is bevelled chrome and foil on a warm-grey scale, and its sweep is a translated gradient band, not a blend. It is not 13 Black's noise and halftone, and it has no grain.

## Origin

By Burooj Rashid, in the xPay2 frontend, branches `implement-frontend` and `design-lab/project-workbench`, `src/app/components/ui/button.tsx:7-160` at `54f7dbe` (28 September 2025; first `602e4d5`, 27 September), with the scale from `src/app/styles/theme.css`. Written with AI assistance. xPay2 is a client-facing project forked from a team repo; the button file and theme are Burooj's commits. Not on `main` when read.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `index.html`, `codepen-prefill.html`: generated.
- `screenshot.png`

## CDN libraries

None. Tailwind and cva are not used; the classes became plain CSS.

## Differences from the original

- Tailwind utilities became plain CSS. Tailwind keeps only the last `via-*`, so the gradients as rendered are used: chrome is `base-300 > base-200 > base-500` (not the four stops the class string suggests), holo is `purple-400 > cyan-400 > purple-400`. Tailwind v3 colour hexes stand in for the palette.
- Size is the `xl` size (56px, text-lg) so the surface is readable; the original default is 36px. The `scan` effect is applied to all plates (it is the default effect); `glow`, `pulse`, `bounce`, `shake`, `rainbow` and the `destructive` variant are not carried.
- The warm-grey scale is `hsl(26, 24%, L)`: dark lightness values as in `theme.css`, light by inverting them (my reading of the theme comment). The stage, labels, the glass sample's backdrop and the toggle are added.
- Holo background animation is the original `gradient` keyframe. Reduced motion stops it and removes the scan transition.

Checked in headless Chromium, motion and reduced motion: no console errors; the light-scale toggle applies; hover runs the scan.
