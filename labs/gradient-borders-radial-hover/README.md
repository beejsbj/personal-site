# Gradient hairline borders with radial-wash hover

Pen: <https://codepen.io/editor/beejsbj/pen/01a23694-2cb5-7a63-ad73-a91ce4bcc7ff>

Pen: not published yet (a separate publisher owns that step).

A 1px gradient "border" made without `border`: an `::after` pushed out by `inset: -1px`, sent behind the card with `z-index: -1`, and hidden everywhere except the rim by the card's own `--paper` background. A second layer, a radial wash from the top edge, swells and brightens on `:hover`. Green, blue and violet variants come from custom properties alone. No script.

## Origin

- Project: a client's ecosystem site (API3's), repo `beejsbj/ecosystem-website`, branch `main` (the work is in `main` history).
- `assets/styles/components.css` lines 99-185 and the gradient tokens in `assets/styles/settings.css`, read at HEAD `8d70618`.
- Blame: the `.border-gradient-*` rules date from 18-22 Sep 2023 (`65e0ba6` "Updated boreders" first adds them); the radial tokens from Aug-Sep 2023. Every line is by beejsbj.
- Shipped on the site; merged.

### Whose is what

- **Burooj's:** all of the technique: the `::after` rim, the radial washes and their hover swap, the three tinted variants, the hue-offset trick (`calc(60 + var(--hue))`, `calc(90 + var(--hue))`) and the token values.
- **Designers':** the underlying palette (emerald, purple and indigo scales in `api3-design-tokens.css`) belongs to the site's design system, which the designers who joined in 2024 extended. This pen uses none of their tokens: the hues are computed from `--hue: 166` as he wrote them.
- **Third-party:** none.
- The stage (dark page, headline, code box) is made for the demo.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source (`pen.js` is only a comment).
- `index.html`, `codepen-prefill.html`: generated. After editing the pen files, run `node sync.mjs`.
- `sync.mjs`, from the `codepen-experiment` skill. `screenshot.png`: 1280x900 at 2x with the blue card hovered.

No CDN libraries.

## Differences from the original

- Token values and rules are as committed. Tokens are inlined into `:root` from `settings.css` (only the ones the slice uses); `--paper` is the site's `--black` (#030303) written out, `--corners: 0.5rem`, `--line-width: 1px`.
- Dropped: `.border-gradient`, `.border`, `.border-light`, `.border-color`, `.border-highlight` (siblings in the same block that the pen does not use).
- Added for the demo: `isolation: isolate` on `body` so the `z-index: -1` rims stay above the page background; a stage and code box; focus ring and `tabindex` on the cards; a `reduce`-motion rule that removes the 0.2s transition on the rim.
- Added for touch screens (`@media (hover: none)`): the middle card shows its hovered wash permanently, since touch cannot hover.

Checked in headless Chromium only: no console errors with motion or reduced motion; every screenshot scrolled; hover confirmed visually (wash swells on the hovered card).
