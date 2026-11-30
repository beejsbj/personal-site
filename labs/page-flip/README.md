# Page flip: a book whose leaves turn like paper

Published: <https://codepen.io/editor/beejsbj/pen/01a22a78-2b3c-7e58-b2b8-208769805af6>

An experiment: an exercise book lying open on a desk under a lamp, whose leaves turn like paper bound
at one edge. As a leaf turns, it lifts about the spine and its corner curls over along a fold and stands up
off the page. Its back shows, and it throws shadows, all seen in perspective from above. Then it
settles. There is no canvas, no WebGL and no library. Each leaf is a pair of DOM boxes, the front and
the back, each clipped along the fold. Matrix maths in plain JS places them with `matrix()` and
`matrix3d()`. Only transforms and opacity change while a leaf is in the air.

One number drives the book: the **position**, the count of leaves turned. At 2.4, leaf 2 is 40% of the
way over. Every input moves that number:

| Input | What it does |
|---|---|
| Scroll or trackpad | The leaf follows the wheel, eased. When the scrolling stops it finishes, or falls back |
| Swipe or drag, sideways or up | The leaf follows the finger. Let go and a flick turns it, while a slow drag goes to the nearer page |
| Tap or click a page's outer edge | Turns one page. The cover opens wherever you tap it |
| Mouse near a corner | The corner lifts a little (0.035 of a turn) |
| Arrow keys, Page Up/Down, Space | One page |
| Home, End, the contents slip | A **flurry**: up to five leaves in the air at once, staggered |

It has two modes. A wide screen opens it to spreads, where a leaf's back is the next left-hand page.
Otherwise it turns one page at a time round a stitched left spine. There, a leaf's back is its own front,
mirrored at 8.5% opacity, like ballpoint showing through cheap paper. Resizing binds the book again
and keeps your page.

The pieces, all from the original:

- `fold()` puts the corner on a shallow arc. The arc rises by `0.3 W · min(1, W/H) · sin(πt)`, and the
  corner is kept within a page's width of the spine and a diagonal of the far corner. The fold line is
  the perpendicular bisector between where the corner was and where it is now. The back is the page
  reflected across the fold and then read from behind, which comes out as a rotation by 2φ.
- `hinge()` is a Rodrigues rotation about a line in the page. It is used twice: the whole leaf lifts
  about the spine (0.55 rad × sin(πt)), and the folded part stands up about the fold
  (`riseAt`: 0.95 · sin(πt)^0.85). `eye()` looks down from 2.1 × max(H, 1.4 W) above the book.
- Four kinds of shade: the turning leaf's soft box shadow, the cast of the lifted part on its own leaf
  (offset away from the lamp as it rises), the band of shade on the page being uncovered, and a crease
  gradient along the fold.
- `arrange()` changes which face each leaf shows, and the z-order, only when a leaf lifts or lands.
  Style work stays off the moving frames. A leaf lying still has no clipping box.

## Origin

Built by Burooj in September 2026 as the rulebook of **Dotfight**, his pen-and-paper flick-war game
(`beejsbj/dotfight`, public). It is live at https://dotfight.vercel.app/rules. Ported from `main` at
commit `0316d38`, which is merged and is the current main:

- `src/rulebook/book.ts`: the pure maths (leaves, positions, `frameAt`, `flurryFrame`, `fold`,
  `hinge`, `eye`), 235 lines and DOM-free.
- `src/rulebook/flip.ts`: the book and its gestures. The pen keeps its leaf-turning core and drops
  pagination, sound and addresses (722 lines in the original).
- `src/rulebook/book.css` and `src/rulebook/rulebook.css`: the bound book, the paper, the desk and the lamp.
- `src/textures.ts` (`woodTexture`), `src/ink.ts` (`paperGrain`), `src/geom.ts` (`rng`) and
  `src/rulebook/main.ts` (painting the desk and the paper, waiting for the fonts).

History of the slice, all commits by beejsbj:

| Commit | Date | Change |
|---|---|---|
| `119b631` | 26 Sep 2026 | Rulebook as a book: page model, fold geometry, pagination |
| `225d203` | 26 Sep 2026 | Page-turning rulebook: scroll-scrubbed page flips |
| `b5025dd` | 27 Sep 2026 | The turned part lifts off the page; smooth wheel scrubbing |
| `c621914` | 27 Sep 2026 | The whole leaf lifts about the spine as its corner curls over |
| `c69186c` | 28 Sep 2026 | A turning leaf moves as one picture |
| `5341e34` | 29 Sep 2026 | Review fixes: canceled drags, figure taps and others |

None of the slice's code is anyone else's. The handwriting is three Google Fonts, served by
[Fontsource](https://fontsource.org): Caveat (Pablo Impallari), Patrick Hand (Patrick Wagesreiter) and
Special Elite (Astigmatic), the same fonts and versions the game uses.

## Files

- `index.html`: the demo as one file. Open it directly in a browser (the fonts need a network).
- `pen.html`, `pen.css`, `pen.js`: the same demo split into CodePen's three panes. With `pen.json`
  (title, description, tags, the font stylesheets), **these are the source.** `pen.js` is laid out in the
  original's files: `book.ts`, then `flip.ts`, then the textures, then `main.ts`.
- `codepen-prefill.html`: opens the demo as a new pen in CodePen.
- `sync.mjs`: regenerates `index.html` and `codepen-prefill.html` from the pen files. After editing a pen
  file, run `node labs/page-flip/sync.mjs`. `--pen2 <dir>` also writes the three files of a CodePen 2.0
  pen. It comes from the `codepen-experiment` skill.
- `screenshot.png`: a 1280×900 capture of the spread with leaf 1 a third of the way over
  (`book.settle(1); book.show(1.35)`).

`window.book` is the original's handle for filming and measuring: `book.show(2.4)` draws any position,
`book.show(2.4, true)` turns by the top corner, `book.flurryAt(0, 4, 0.5)` draws a flurry halfway, and
`book.go`, `book.jump`, `book.next` and `book.prev` turn the pages.

## CDN libraries

Fonts only, from jsDelivr, pinned to the versions in the game's `package.json`:

- `@fontsource/caveat@5.3.0` (`latin-400.css`, `latin-700.css`)
- `@fontsource/patrick-hand@5.3.0` (`latin-400.css`)
- `@fontsource/special-elite@5.3.0` (`latin-400.css`)

## Put it on CodePen

Not published yet. A later stage creates the pen. To make a copy by hand, open `codepen-prefill.html`
and press **Open in CodePen**, or paste the three pen files into a new pen and add the four stylesheet
URLs above under CSS settings.

## Differences from the original

The matrix maths, the turn and its gestures keep the original's values: durations, easings,
thresholds, shadow strengths, the crease gradient, z-orders, the paper and the desk. The changes:

- **Pages.** The game writes its rules as plain HTML and pours them onto as many pages as the screen
  needs (`paginate.ts`, and `DomSink` in `flip.ts`). The pen has seven pages written out in advance:
  stand-ins in the rulebook's style, each about one part of the turn. To fit a short screen, each page's
  writing is shrunk with CSS `zoom` to the largest size that fits, found by halving, down to 0.3. That is
  the floor `DomSink.squeeze` uses for one item that can't fit, where the game scales by room ÷ height in
  one step. The CSS for sections carried onto the next page went with pagination.
- **Figures.** `figures.ts` was dropped (774 lines of canvas drawings that write themselves in with the
  game's ink renderer, are frozen into images, and are redrawn faintly for the backs of pages). Four
  static inline SVG sketches stand in. The base in fig. 4 follows the game's own fig. 1 ("a base, jotted
  full, one man stepping out"). The rule that caps a drawing at about half a page is kept. It reads the
  SVG's `viewBox` instead of the canvas's aspect ratio. A ghost page clones the SVG, so the `laidOut`,
  `opened` and `ghost` callbacks, the `ghosted` flag and the idle-callback helper were dropped.
- **Sound.** The page rustle (`../sound`) and its unlock listeners were dropped.
- **Addresses.** The hash addressing was dropped: `hashFor`, the pinned section, `replaceState` and
  `pushState`, `popstate` and `hashchange`, and the "read as one page" link. The contents slip still
  jumps with a flurry, through `pageOf` over the pages' ids.
- **One mode.** The long-page mode (`?read=all`), the share card (`?og`), the 6-second fallback to the
  long page and the try/catch fallback were dropped. The pen is always the book, so `html.paged`
  selectors became plain ones, and the unbound `.sheet` and cover styles were folded into the bound ones.
  Styles no stand-in page uses (`.tag`, `ol.steps`, `.modes`, `.pointer`, `.sub`, `.icon`, `ul.open`,
  `.links`, `.origin`, and the `--tilt` variables) were dropped.
- **Mouse drag (added).** In the game only touch and pen drag a leaf, and a mouse peeks at the corner
  and clicks the edge. In the pen, the left mouse button drags a leaf too, except from a link or button.
  The corner peek waits while the button is held, and `selectstart` is blocked during a mouse drag so
  the page's words aren't selected.
- **Reduced motion.** As in the game, pages change at once, nothing curls, and the lamp doesn't
  flicker. The pen adds a still frame: on load it holds leaf 1 at 1.4, a picture of the turn, until the
  first page turn lays it flat.
- **Rebinding.** The game builds fresh pages each time it lays the book out. The pen binds the same page
  elements again, so `build()` first clears their `recto` and `verso` classes, transforms and creases.
  On a resize it keeps your place by page number, where the game keeps an anchor element.
- **book.ts.** The TypeScript types became comments. `apply`, `apply4` and `hashFor`, which flip.ts
  doesn't use, were dropped. `clock.ts` (one line) is inlined.
- **The cover and the desk.** The label reads "Burooj / A page, turning" where the game's reads
  "Dawood & Burooj / Core Rules", and the slip lists the stand-in pages, with no link to book 2. The
  game's "← play" and "read as one page" pills became the credit and a hint, in the same style. The
  pages are dated 27 · 9 · 26, where the game's are dated 26 · 9 · 26.

## Checked

In headless Chromium only, through `playwright-core`:

- The skill's `check.mjs`: no console errors, warnings or exceptions, with motion and with reduced motion.
- Mid-turn frames at 1280×900 (spread), 390×780 (single, the ink-through backs) and 1000×420 (a
  CodePen-sized pane, where pages squeeze to zoom 0.59 to 0.88): the cover opening, bottom-corner and
  top-corner turns, and a flurry.
- Gestures from mid-book. Arrow, End and Home keys. A contents link jumps with a flurry. The edge click
  turns forward and back. A slow short drag falls back, and a quick short flick turns. The mouse peek
  rises to 1.035 and falls back. Wheel scrubbing finishes the turn, and a small scroll back returns.
  Tabbing onto the cover's contents turns back to the cover. Touch swipes sideways and up, sent through
  CDP. A touch tap on the left edge goes back. Resizing from spread to single keeps the page.
- Reduced motion: the still frame holds at 1.4, then keys snap a page at a time with no leaf in the air.

Not checked: Safari, Firefox and real touch devices. The squeeze uses CSS `zoom`, which Firefox has
supported only since version 126.
