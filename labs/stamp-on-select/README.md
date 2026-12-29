# Stamp on select

Published: <https://codepen.io/editor/beejsbj/pen/01a22a6a-8852-7ece-a9d0-6925b9721af6>

An experiment: radio choices that shake in place (`pickmeBounce`) until one is picked. Hover tilts a choice
by -4deg and scales it 1.5x. Picking one plays a black SELECTED stamp (`:checked + label::after`, keyframe
`stamp`: from `translateY(-100%) scale(4) rotate(30deg)` at opacity 0 to `scale(0.9)` at 50%) slamming over the
label. All CSS state, no script, no library.

## Origin

Built by Burooj in July 2022 for the e4p "57 Exercises" project (repo `beejsbj/pe-projects`, branch `main`).
Ported from `projects/e4p/css/style.css` lines 242-300 and `css/animation.css` `stamp` and `pickmeBounce`, at
the stamp's own commit `aa2066b` (2022-07-25, "animation of stamp"). The CSS is the same at `main` (`style.css`
was last touched by `a110483`, which does not change these rules). The markup comes from
`exercises/07-area-of-a-rectangular-room.php` (the feet/meter radios) and `17-blood-alcohol-calculator.php`.
Hand-written; it builds on no one else's work.

The ledger also listed a copy in personal-site history (the dynamic e4p added to the portfolio on 2022-08-28,
`8a8c1c9`, and the 2022-09 `versions/v1` copies). It is the same code, so I ported the original in pe-projects
and did not diff the later copy rule by rule.

## Files

- `index.html`: the demo as one file. Open it directly in a browser.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `screenshot.png`: after picking "meter" and "female".

## CDN libraries

Google Fonts "Bungee" (a stylesheet link in `pen.json`). No scripts.

## Differences from the original

- The stamp font `Expose` is a local `.otf` in the original. Bungee stands in, with `Expose` first in the stack
  (it will not resolve, so Bungee shows).
- Stage: the original red page, a heading, a hint and a credit line. Two radio groups (feet/meter with feet
  checked, as in exercise 07, and male/female) in the `.radio-list` layout, with the `.input-field` and `form`
  rules the labels depend on. Everything else on the e4p form (text fields, range, output) is left out.
- A default-checked radio plays its stamp on page load, as it does in the original.
- Added: `prefers-reduced-motion` stops the shaking and the slam; the stamp just sits on the label.
- The border, sizes, rotations, durations and keyframes are unchanged. `aa2066b` also added two unused assets
  (`paint.png`, `whip-whoosh-03.wav`), which nothing references; they are not carried over.

Checked in headless Chromium only, motion and reduced motion: no console errors. A Playwright run clicked both
groups (the labels shake, so the click is forced) and the result was looked at. Firefox and Safari were not checked.
