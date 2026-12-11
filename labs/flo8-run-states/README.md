# Run states on a node graph

An experiment: the three run states of a workflow builder's nodes and edges, together on one small graph.
Press **Run** and the graph steps through running, completed and failed.

Pen: https://codepen.io/editor/beejsbj/pen/01a20fe2-6528-7cc4-9b5c-e0cdd8aa95e4

- **Running node:** a registered `@property --angle` is animated 0 to 360deg and drives a `conic-gradient(from var(--angle), ...)` on a `::before` halo.
- **Running edge:** `stroke-dasharray: 5` with `stroke-dashoffset` animated, so dashes march along the bezier.
- **Completed edge:** a second green path is measured with `getTotalLength()`, the length goes into `--edge-length`, and CSS draws it (dasharray and dashoffset, `animation-direction: reverse`, `forwards`).
- **Failed node:** a red `::before` at `scale: 0.65` running a ping animation; the edge leaving it takes a stuttering `steps(4)` reverse dash.

The edge rules match the original: an edge runs while either end runs, fails when its source failed, and draws green when its source completed.

## Origin

Built by Burooj on a client's workflow-builder frontend (the client's name and marks are not used here), February 2025.
Local repo `flow3-frontend` (remote `flo8-io/frontend`), `src/styles/site.css` lines 84-170,
`src/components/workspace/edges/BaseEdge.tsx`, `src/components/workspace/nodes/core/BaseNode.tsx`.
Ported from `520ff45` on `main` (25 Feb 2025). The run-state CSS and BaseEdge were written by beejsbj on 12 to 25 Feb 2025 (mainly `c4a0c0e4`). Client work, so this is the first public view.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: CodePen's panes and metadata. **These are the source.**
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` (`node sync.mjs`; `--pen2 <dir>` writes a CodePen 2.0 pen). From the `codepen-experiment` skill.
- `screenshot.png`: a capture at the end of a run.

No CDN libraries.

## Differences from the original

- React Flow became four hand-placed nodes and hand-written SVG cubic beziers (the original used `getSmoothStepPath`, so its edges had right-angle steps).
- The state is plain JS (`setTimeout` steps and a class per node), not the workspace store. The sequence (trigger, then two branches where one fails, then the last node) is made up for the demo.
- The green path is measured when it becomes visible. The original measured at render while the SVG was `hidden`, which likely gave 0 in the app.
- Node chrome is a minimal card with a state label and dot; the original's Card, icons, actions and forms are dropped. Stand-in names for the nodes.
- Colours are the app's dark theme values written out (`--color-success` hsl(127 100% 30%), `--color-destructive` hsl(0 100% 30%), card and paper from its base hue 160 scale), and the page has a dark stage.
- `--animate-ping` was Tailwind's variable; it and the `ping` keyframes are written out.
- Edge stroke width is 1 for the idle path (the dark theme) and 2 for the green one, as in the original CSS variables.
- `isolation: isolate` on the graph so the `z-index: -1` halos sit behind the cards, not the page.
- With `prefers-reduced-motion: reduce`, running borders hold a still angle, dashes stop, and the failed halo is a still ring. The original had no reduced-motion handling.
- The legend, Run button and credit are demo-only.

Checked in headless Chromium only, with motion and with reduced motion, no console errors; stepped through a full run and read the screenshots at several moments. Other browsers are unchecked (`@property` needs Firefox 128+).
