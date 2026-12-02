# One pseudo-element: underline, gradient, spinner

Pen: <https://codepen.io/editor/beejsbj/pen/01a23695-c7ec-7e85-8c44-cf7c5d9e67a8>

Pen: not published yet (a separate publisher owns that step).

A button whose `::before` carries three states. At rest it is a 1px, half-width underline. On hover or focus it widens to 100% with a gradient. When an ancestor has `[data-loading]` it becomes a 20px circle with two borders (left and top), drops to `bottom: -30px` and spins. Width, height and border-radius all change on that one element. A checkbox sets `data-loading` in the demo.

## Origin

- Project: a client's ecosystem site (API3's), repo `beejsbj/ecosystem-website`, history on `main`.
- Pinned commit `a990120` (1 Jul 2023, "button spinner animation", beejsbj) for the `[data-loading]` block and `@keyframes rotate`. The underline and hover rules are the `.button` block in `assets/styles/components.css` at the same commit (earlier work by beejsbj; `65ed724` on 10 Aug 2023 later refactored the styles). Token values are from `assets/styles/settings.css` at `a990120`.
- Merged; it ran on the site's "Add project" form (FormKit submit button).

### Whose is what

- **Burooj's:** everything in the CSS: the half-width underline, hover widening, the spinner state and its transition list, the keyframes, the tokens.
- **Designers':** none (2023, before the designers arrived).
- **Third-party:** the original markup came from FormKit (`[data-loading]` on the form, `[data-type="submit"]` on the wrapper); this pen writes that markup by hand.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. `index.html`, `codepen-prefill.html`: generated; run `node sync.mjs` after editing.
- `sync.mjs` from the `codepen-experiment` skill. `screenshot.png`: the left button hovered, the right form in the loading state.

No CDN libraries.

## Differences from the original

- Selectors and values as committed, including `transform: unset` and the `translateX(-50%)` inside the keyframes.
- Added for the demo: the stage, two samples (an outlined `.button` and the `.button.filled` used on the form), the checkbox that toggles `data-loading` on both, and `button { color: inherit }` (the site's reset did this).
- Tokens inlined into `:root` (`--gray`, `--color`, `--highlight`, `--corners: 16px`, `--gradient-color`); `--step-1` and `--weight-semibold` given plain values (1.25rem, 600).
- Dropped the unused rules around the block (`.loud-button`, `button:disabled`, `.text`/`.icon`).
- `prefers-reduced-motion: reduce`: the spinner stops spinning and sits as a still tilted ring, and the underline transition is instant (the original had neither).
- While loading the button has `pointer-events: none` (as written), so it cannot be hovered then.

Checked in headless Chromium only: no console errors with motion or reduced motion; hover widens `::before` (computed width 170px, gradient background); with `data-loading` the computed `::before` is 20px x 20px, `border-radius: 50%` and `animation-name: rotate`; Playwright could not hover a loading button (pointer-events none), as intended.
