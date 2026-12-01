# Tendrils from LEDs, with a mainframe grid mode

Pen: <https://codepen.io/editor/beejsbj/pen/01a23023-61d7-78bb-b291-a33992e0398e>

An experiment: click a glowing LED and GSAP-drawn SVG tendrils crawl out of it, with branches. Each
tendril is a path whose `stroke-dashoffset` tweens to 0, over a primary-to-secondary gradient (20% primary,
80% secondary) and a Gaussian-blur glow. Two options shape the paths:

- **Smoothness** (0 to 1): above 0.5 organic paths are chained quadratic curves (`Q` then `T`); at 0.5 or below they are straight `L` segments, so they read as angular.
- **Mainframe grid mode:** every segment runs along an axis and turns 90 degrees with 40% odds, like traces on a circuit board. Branches leave at right angles too.

Click the LED again to retract its tendrils. Toggling a control restarts any tendrils that are showing.

## Origin

Made by Burooj with Claude, 7 and 8 July 2025, in two chats at his direction.

- **7 July 2025**, "Interactive LED Toggle List Animation" (`claude:ff6324d0-0685-4b1b-8e3b-79c7a1265f37`). His first message
  (`06b134c0`) asked for a dark list with an LED-like toggle that sends roots out when clicked. Claude wrote the
  "Interactive LED Roots Demo", and then at his request (`8be4e163`) the modular `TendrilEffect` class with a config
  panel and a soil-emergence option. That class is the original he pasted into the second chat.
- **8 July 2025**, "Modular Tendril Animation System" (`claude:79955776-0fb7-48e0-80bb-6e88968f111e`). He pasted the
  class (`23b93669`, `24c10325`) and asked for an uneven 20/80 gradient, a smoothness option and a grid mode.
  This pen is the artifact "Enhanced Tendril Effect System" in the reply `ace32b94-e919-44da-b5cd-711c2be32873`.

I searched for the class in Burooj's repos with `git log --all -S TendrilEffect` (personal-site, emotitone-solfrege and
beejsbj/conduit-market-client's clone). It was not found there, so the chats are the only origin I could find. The
Conduit Market connection mentioned in the brief did not show up. No one else's code is under it beyond GSAP.

## Files

- `index.html`: the demo as one file. Open it directly.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen. `sync.mjs` comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1100x700 capture after clicking two LEDs.

## CDN libraries

GSAP 3.13.0 from jsDelivr (`https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`).

## Differences from the original

- **Bug fix.** In the artifact, `this.id` was set after the gradients and filters were written, so their ids read
  `tendrilGradient-undefined` while the paths referenced the real id. Until a config change rebuilt the
  defs, a click drew nothing. The port sets `this.id` first. Nothing else in the class changed.
- The `TendrilEffect` class, including soil emergence, `destroy()` and every default, is kept as is.
- The config panel (colours, widths, counts, curviness, glow, blur, speed, length, soil emergence and the reset
  button) became a small control box with the grid mode checkbox and the smoothness slider. The grid-mode
  indicator stays. The `DOMContentLoaded` wrapper is gone since the pen script runs after the markup.
- GSAP is 3.13.0 from jsDelivr, up from the artifact's 3.12.2 from cdnjs.
- Reduced motion: `animateTendrilGrowth` draws each main tendril at once and skips its endless pulse. Branches still draw
  in over 0.8s. Added with the control box, a "Click an LED." hint and the credit line.

## Checked in

Headless Chromium only. No console errors with motion or reduced motion. Two LEDs clicked drew organic tendrils;
with grid mode on, 45 paths had no diagonal segment and no curve commands; at smoothness 0 none had `Q` or `T`;
clicking the LEDs again removed every tendril.
