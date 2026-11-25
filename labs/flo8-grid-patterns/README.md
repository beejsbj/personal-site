# Grid patterns

An experiment: the node-canvas grid background as one SVG pattern, shown with the three masks the landing page used: a linear fade for a card, a wide radial fade for a section, and a radial fade on a skewed layer for a hero, where 24 random cells are re-picked every 5 seconds.

## Origin

Built by Burooj on a client's workflow-builder frontend (the client's name and marks are not used here), February 2025.
Local repo `flow3-frontend` (remote `flo8-io/frontend`), pinned at `520ff45` on `main`: `src/components/ui/grid-pattern.tsx`
(`GridPattern`, `CardGridPattern`, `MyGridPattern`), by beejsbj in `70fc8e6` (23 Feb 2025) and `f174597` (24 Feb 2025). Usage read from `home/DisplayFlow.tsx`, `home/FlowNode.tsx`, `home/Cta.tsx`, `pages/index.tsx`.
Client work, so this is the first public view. The `GridPattern` shape (pattern path `M.5 H V.5 H W`, optional `squares` layer) follows the widely shared shadcn/Magic UI grid-pattern snippet, which the file appears to start from; its upstream author is not recorded in the repo.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: CodePen's panes and metadata. **These are the source.**
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` (`node sync.mjs`; `--pen2 <dir>` writes a CodePen 2.0 pen). From the `codepen-experiment` skill.
- `screenshot.png`: a capture.

No CDN libraries.

## Differences from the original

- React components became one `gridPattern(host, options)` function building the same SVG: `<pattern>` with a `M.5 {h}V.5H{w}` path, a full-size `<rect>` filled with it, and an inner overflow-visible `<svg>` holding the cell rects (`width-1`, `height-1`, offset +1).
- Tailwind classes became CSS: gray-400 at 30% for fill and stroke, `mask-image` values and opacities as in the original; the hero layer keeps `inset-y-[-30%]`, `h-[200%]`, `skew-y-12`.
- Cell fade: the original used `animate-in fade-in` from tailwindcss-animate (150 ms; its `duration-1000` class does not change an animation's length), written out as a 150 ms keyframe.
- The original `MyGridPattern` starts with no cells until the first 5 s tick; here 24 are picked at load so the screenshot shows them. The original comment says "3 seconds" while the code uses 5000 ms; 5 s kept.
- The page-level pattern in `DisplayFlow` (radial mask at `center`) is shown on a small box, where a 1600px radius barely fades; that is how the numbers behave at this size.
- With `prefers-reduced-motion: reduce` the cells are not re-picked and do not fade. The original had no reduced-motion handling.
- Stage, labels and sample content are demo-only.

Checked in headless Chromium only, with motion and with reduced motion, no console errors; read the screenshot. The 5 s re-pick over time and other browsers are unchecked.
