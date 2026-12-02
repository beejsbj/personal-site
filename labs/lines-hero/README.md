# Hero line decoration: a line of lines, top right (GSAP)

Pen: <https://codepen.io/editor/beejsbj/pen/01a23696-7f14-7e9f-b0e2-84e3c1c41860>

Pen: not published yet (a separate publisher owns that step).

The hero landing's decoration before the curves existed: nine parallel diagonal lines in the top-right corner. On load each line scales up from the bottom-right, in random order, 0.1s apart with `power4.out`. Hovering a line changes its colour. This pen ports the whole May 2023 hero load timeline (title, paragraph, hairline frame, cards, then the lines) around stand-in copy.

Optional, off by default, and clearly labelled in the demo: **"Added for this pen: notes on hover, which Burooj had planned"**. When on, crossing a line plays a short, quiet Web Audio note.

## Where it was found

Search of `beejsbj/ecosystem-website` history before June 2024 (`git log --all --diff-filter=A --name-only` for decoration and hero files; `git log -S` for `LineDecoration`, `AudioContext`, `Tone`):

- `components/decoration/LineDecoration.vue` was added in `c2621c1` (20 May 2023, "Move to folder", beejsbj): nine hard-coded stroke paths, 292x292, stroke `#74D5BF`.
- Used in the hero from `b60b016` (20 May 2023, "Create hero landing page"): `<picture class="line-decoration decoration"><LineDecoration /></picture>`.
- `efb8d65` (24 May 2023) and `344fdc0` (24 May 2023, "Add animations"): the scale-in animation in `HeroLanding.vue`, and the hover colour (`path:hover { stroke: var(--highlight) }`).
- `f967557` (27 May 2023, "testing sounds"): `public/sounds/guitar-A.wav` added. `e55ceb7` (27 May 2023, "misc"): `LineDecoration.vue` imports Howler, `@mouseenter="strum('A')"` on one path only (the `0.97,93.86` line) and `@click="stopGuitar()"` on the svg. So the note-on-hover idea was started and never extended past one line.
- `848f21b` (9 Aug 2023): the lines were restyled to match new SVGs (stroke from `--green` to `--violet`); `3cf4221` (22 Sep 2023) added the first background curves (`CurvesDecoration2`), and `582a451` (22 Sep 2023, "Fix website hero page") rewrote the hero without the lines. Everything before the 2024 OEV curves.
- Pinned: **`e55ceb7`** (27 May 2023), the last version with the full timeline and his sound experiment. The `HeroCards`, tokens and typography are from the same commit.

## Whose is what

- **Burooj's:** the line artwork (9 paths), the whole GSAP timeline (every duration, ease, offset, stagger `{ each: 0.1, from: "random" }`, `transformOrigin: "bottom right"`), the hero layout CSS (`hero-landing`, `::before`/`::after` hairlines, `.line-decoration` placement and scale), the hover rule, and the tokens (`--color`, `--highlight`, gradient).
- **Designers':** none. This is the May 2023 version, before the designers who joined in 2024 and before the OEV curves.
- **Third-party:** GSAP 3.13.0 from a CDN. The original notes experiment used Howler.js with a guitar sample; this pen does not use either.
- **Added for the pen (mine, not his):** the notes feature, the stand-in hero copy and cards, the stage.

## Files

- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. `index.html`, `codepen-prefill.html`: generated; run `node sync.mjs` after editing.
- `sync.mjs` from the `codepen-experiment` skill. `screenshot.png`: 1280x1280 at 2x with notes on and the middle line hovered (violet).

CDN: `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`.

## The notes feature (added for this pen)

- Off by default. Ticking the checkbox is the user gesture that creates and resumes the `AudioContext`; nothing plays or is created before that.
- Pentatonic (C major pentatonic, C4 to G5, nine notes for nine lines). Pitch rises with the line's position across the corner, from the bottom-left line to the top-right one.
- Triangle wave, 10ms attack, 0.7s exponential decay, peak gain 0.07 (quiet). One note per crossing: it fires when the pointer enters a line (within 6 viewBox units) and not again until it has left it.
- The struck line also flashes the hover colour for 250ms (touch screens have no hover).

## Differences from the original

- Values and selectors as at `e55ceb7`. The line paths, the `matrix` of the hero timeline and its `-=` offsets are unchanged; `ui.isMobile` becomes `matchMedia("(max-width: 767px)")`.
- Dropped from the timeline: the `className` tween on the title (it swapped `booming-voice` / `loud-voice`); the title uses its `booming` styling directly in CSS. Dropped: Howler and the single-line guitar strum (replaced by the optional notes above), `CoinDecoration`, `LogoWhite` and the cards' logo icons.
- Stroke: his `344fdc0` hover version uses `var(--color)` (mint) at 2px with hover `var(--highlight)`. The first commit's hard-coded `#74D5BF` is not used.
- The hero is inside a frame rather than the page (`min-height: 680px` instead of `height: 100vh`; `isolation: isolate` on the frame so the `z-index: -2` hairlines stay inside). Copy, card text and Inter-or-system font are stand-ins (the site loaded Inter from Google Fonts; the pen falls back to system fonts unless Inter is installed).
- The 2px strokes are as he wrote them, so the hover target is thin. That is how it was.
- `prefers-reduced-motion: reduce`: no timeline; the finished hero is shown (hairlines drawn, lines in place) and Replay is hidden.
- Added: Replay (`timeline.restart()`).

Checked in headless Chromium only: no console errors with motion or reduced motion; the timeline lasts 2.2s and the hero is at opacity 1 after it; with notes on, a pointer sweep across the corner played nine rising notes (261.63 to 783.99 Hz) in order and `AudioContext` was `running` after the click; reduced motion shows the finished hero (hairlines 1034px and 351px). Actual audio output was not listened to.
