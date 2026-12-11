# Glitch slice button

Pen: <https://codepen.io/editor/beejsbj/pen/01a23021-5695-7865-b158-f7846d1b65dd>

An experiment: a big monospace PUSH ME button. On hover, a ghost copy of the label (`:after`) jitters through
sliced `clip-path: inset()` windows with a yellow and cyan split `text-shadow`, while a black plate under the
button (`:before`) slides from bottom-right to top-left and glitches through the same keyframes. Pressing
snaps the plate flat. Plain CSS, no script, no library.

## Origin

Built by Burooj in July 2022 for the e4p "57 Exercises" project (repo `beejsbj/pe-projects`, branch `main`,
`projects/e4p/css/style.css` button rules at `a110483`, `animation.css` `@keyframes glitch` at `693f7fb`;
the `--slice-N` variables arrived in `f904dbb`, 2022-07-24). It was part of the working project.

**Inspiration.** Burooj (2026-11-29): inspired by Persona 5 (Atlus, 2016), combining various glitch code ideas he
had seen. One of them is the widely shared slice-variable glitch (`--slice-1` to `--slice-5`, yellow `#F8F005` and
cyan `#00E6F6` text-shadow, `clip-path: var(--slice-N)` stepped in keyframes). No single source to name.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `screenshot.png`: hovered 2.4s, so the glitch is mid-run.

## CDN libraries

None.

## Differences from the original

- `html { --delay: 2s }` is in the original and is kept: the glitch starts 2s after the pointer lands (the
  earlier candidate ledger said `--delay` was undefined; it is defined on `html` in `style.css`). The demo says so.
- Stage: the original red page, a heading, a hint and a credit line. The button sits in a 520px column rather than
  a form field. The `button` rules are global in the original and still are.
- Added: `prefers-reduced-motion` shows one still slice and no looping.
- The slice values, keyframes, durations, shadows and colours are unchanged. The `h1` glitch that was commented
  out in the original is not included.

Checked in headless Chromium only, motion and reduced motion: no console errors; a hover run with a 2.4s wait
was looked at. Firefox and Safari were not checked.
