# Drum text micro hits

An experiment: fourteen drum abbreviations (`bd sd sh rim hh oh ch rd rc cr tom1 tom2 tom3 cb`) set in a
line of text. Click one and it plays its own CSS keyframe animation: a thump, a rattle, a growing outline,
a golden wobble. A script adds the `.active` class and removes it 800ms later. No library.

Related: the abbreviations are the drum names used by Burooj's midi-strudel project, and this is one of the
visual ideas for it: https://github.com/beejsbj/midi-strudel/issues/36

Pen: https://codepen.io/editor/beejsbj/pen/01a20fe7-b8f6-7d37-b784-94395d41ba92

## Origin

Made by Burooj in two chats, September 2025, at his direction.

- The base document is ChatGPT's final message in "Micro animation demo" (`chatgpt:68c1f3a9-09e4-8330-8afd-c62ee2e7a555`,
  message `e0395e06-d49e-42b8-9ad5-1a7a02939e69`, 10 September 2025): 14 spans, plain CSS, click toggles `.active` for 800ms.
- The `rim-outline`, `hh-golden-wobble` and `oh-golden-wobble` keyframes come from the Claude chat "Removing Tailwind CSS"
  (`claude:03c8710d-351e-4a8e-a033-b5935a260c60`). Those keyframes originate in Burooj's own drum-trigger app, which he
  pasted into that chat. The `--hihat` and `--open-hihat` colours there are `#ffd700`.

No one else's code is under it.

## Files

- `index.html`: the demo as one file. Open it directly.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen. `sync.mjs` comes from the `codepen-experiment` skill.
- `screenshot.png`: 1280x900 capture of the stage.

## Differences from the original

- `rim`, `hh` and `oh` use the drum-trigger keyframes instead of ChatGPT's text-shadow rim, 0.6s hh and 0.8s oh wobbles.
  Their durations became 0.5s, 0.3s and 0.6s. The earlier static gold colour on `.hh.active`/`.oh.active` and the white
  rim colour are now driven by the keyframes (rim keeps `color: #fff`).
- The keyframes read `--default-drum-color` (set to `#ccc`, the page's text colour; the app used grey `#888`), `--hihat` and
  `--open-hihat` (`#ffd700`).
- The other eleven animations are ChatGPT's, unchanged.
- Added for the demo: a "Click a drum." hint and the credit line.
- Added: `prefers-reduced-motion` shows a still frame (gold text, or a white outline for rim) while a drum is active.

## Checked in

Headless Chromium only: no console errors with motion or reduced motion; clicking `rim` and `oh` showed the outline and
the gold wobble, and `.active` cleared after 800ms.
