# Neon sign flicker-in with random flickering letters

Pen: https://codepen.io/beejsbj/pen/01a20fe1-9120-74c9-93d2-2b0ca8fae7e9

An experiment: the ROULETTE neon sign powers on in stutters (opacity steps over two seconds), then two
randomly picked letters keep flickering on their own loops (a 6s loop and a 5s loop) while the other six
hold a steady glow. The glow is a stacked `text-shadow` (white cores, then green `#0fa` halos out to 151px),
and an underline bar carries the same stack as a `box-shadow`. No library; six lines of JS pick the letters.

## Origin

Built by Burooj in `beejsbj/qrng-roulette`, a fork of Ashar2shahid/qrng-roulette. Pinned at commit
`be62143` ("Add effect for flickering", beejsbj, 27 March 2023, on `main`), which added `TitleSign.jsx`
(the random-letter pick). The CSS (`flicker-in-2`, `flicker`, `.flicker-animation`, `.flicker-animation2`,
`colorFLicker`, `h1 span` glow in `site.css`) already sat in the repo's first commit `d1b0470`
(Ashar2shahid, 21 March 2023), a squashed import of earlier work.

Builds on: the `flicker-in-2` keyframes follow the shape of [Animista](https://animista.net)'s flicker-in-2
(FreeBSD license), with `text-shadow` steps added. I could not find an Animista header on the keyframes in
the repo, so treat this as "derived from" and verify if exact provenance matters.

## Files

- `index.html`: the demo as one file.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. Run `node sync.mjs` after editing them.
- `codepen-prefill.html`: opens the demo as a new pen.
- `sync.mjs`: from the `codepen-experiment` skill.
- `screenshot.png`: capture of the sign after it has powered on.

## CDN libraries

None. The Tourney font loads from Google Fonts (a stylesheet link in `pen.json`).

## Differences from the original

- Keyframes, timings and the glow stacks are copied from `be62143` unchanged. Dropped: the unused
  `subtleFlicker` keyframes and the `#back-spin path` selector that shared the `.flicker-animation` rule
  (it targeted the roulette wheel).
- The `blackout-in` body fade-from-black runs on the demo's `.wall` panel instead of the page body.
- Background: a flat `hsla(240, 100%, 13%)` navy (the original `--paper`) replaces the `wall-bg.jpg`
  photo; the neon cursor and the rest of the app are not carried.
- Font: Tourney from Google Fonts instead of the repo's self-hosted woff files.
- `TitleSign.jsx` (a React effect) became plain JS. The `powerOn` wrapper, the `Replay` button, the labels
  and the credit line are for the demo. Like the original, both picks can land on the same letter.
- `prefers-reduced-motion`: all animations stop, leaving the sign lit at full glow.
- Not carried: the 2026 `tube-buzz` idle dip from `design/neon-atmosphere` (optional; a later add).

Checked in headless Chromium only, with motion and reduced motion: no console errors, the two random
letters get their classes, Replay restarts the power-on, reduced motion leaves no running animations.
