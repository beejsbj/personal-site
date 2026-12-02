# Beams between node ports

Pen: <https://codepen.io/editor/beejsbj/pen/01a23691-eb58-7dc0-9c18-fbd0c18c8bb1>

An experiment: gradient beams travelling between the ports of hand-placed nodes. Each port declares its target with `data-to`; the beams are discovered from the DOM, measured, and redrawn when the stage resizes.

## Origin

Built by Burooj on a client's workflow-builder frontend (the client's name and marks are not used here), February 2025.
Local repo `flow3-frontend` (remote `flo8-io/frontend`), pinned at `520ff45` on `main`:
`src/components/home/FlowBeams.tsx` (beejsbj, 23 Feb 2025: `70fc8e6`, `ca4193c`, `ab1a6de`), `src/components/magicui/animated-beam.tsx` (added by beejsbj in `70fc8e6`) and the port rendering in `src/components/home/FlowNode.tsx` (`renderPort`).
Client work, so this is the first public view.

**Builds on** [Magic UI's Animated Beam](https://magicui.design/docs/components/animated-beam) (MIT). The path maths, gradient stops, easing and sweep coordinates come from that component. What Burooj built on it is FlowBeams: ports registered by id, `data-to` links read from the DOM, one beam per link, a reversed beam for one port, `pathOpacity` 0.4 and `duration` 10.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: CodePen's panes and metadata. **These are the source.**
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` (`node sync.mjs`; `--pen2 <dir>` writes a CodePen 2.0 pen). From the `codepen-experiment` skill.
- `screenshot.png`: a capture.

No CDN libraries.

## Differences from the original

- React, `motion/react` and `useId` became plain DOM and SVG. The gradient sweep that `motion` animated (x1/x2 keyframes, easeOutExpo `[0.16, 1, 0.3, 1]`, infinite repeat) is an SVG `<animate>` with `calcMode="spline"` and `keySplines="0.16 1 0.3 1"`.
- Port discovery: the original waited for React refs by polling every 100 ms (5 s cap). Here the ports exist in the markup, so beams are built once.
- The original `shouldReverse` matched one real port id; here it matches `p-ship-back`.
- Nodes, labels and layout are stand-ins; the original's cards, code blocks and forms are dropped. The port dots use the original's 8px primary-coloured circles.
- Curvature is 0 as in FlowBeams, so beams are quadratic curves whose control point sits at the start height.
- With `prefers-reduced-motion: reduce` the beam is parked mid-sweep as a still frame. The original had no reduced-motion handling.
- The original beams were SVGs sized to the container and updated by a ResizeObserver on the container; same here. The `console.log` calls were dropped.

Checked in headless Chromium only, with motion and with reduced motion, no console errors; read the screenshot. The sweep over time and other browsers are unchecked.
