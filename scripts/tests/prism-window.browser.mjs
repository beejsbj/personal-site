/** One window (issue #28): pulling out of a lens into the prism and stepping
 * back in is one continuous space, not two page loads.
 *
 *   corepack pnpm@10.6.5 build && corepack pnpm@10.6.5 test:prism
 *
 * For every lens, at desktop and phone sizes:
 * - Round trip: let the page run, scroll it, pull out, step back in. The
 *   page is never rebuilt (the same nodes), keeps its scroll, and plays no
 *   entrance. While the prism is open, its own face is the live page itself,
 *   not a reloaded copy in a frame.
 * - Crossing: pull out, turn to the next lens, step in. That lens arrives
 *   settled: no entrance plays, here or on any face.
 * - Faces never play an entrance.
 *
 * Entrances are spotted by what each lens does when it plays one: Daylight's
 * arrival keyframes, Calling Card's `data-enter="in"`, Cut Paper's entering
 * view, Back Page's book coming onto the desk or ink being written in, and
 * Hion's arriving page. Same server and Chromium as prism-parity.browser.mjs. */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { findChromium, launchChromium } from "./lib/chromium.mjs";
import test from "node:test";
import { serveRuntimeFixture } from "./lib/runtime-fixture.mjs";

const ALL = ["daylight", "calling-card", "cut-paper", "back-page", "hion"];
const LENSES = (process.env.PRISM_LENSES ?? ALL.join(",")).split(",");
const SIZES = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  },
};

/** Runs in every frame (the page and each face): logs each entrance as it
 * starts. */
function watchEntrances() {
  const DAYLIGHT = new Set([
    "sunrise",
    "wave",
    "land",
    "rise",
    "portrait-in",
    "below-in",
  ]);
  const SIGNS = [
    '.cc-screen[data-enter="in"]',
    '.cp-screen[data-state="entering"]',
    ".bp-book[data-closed]",
    ".bp-page[data-fresh], [data-fresh]",
    '.hion-page[data-state="arriving"]',
  ].join(", ");
  const log = (window.__entrances = []);
  const now = () => performance.timeOrigin + performance.now();
  const lens = () => document.documentElement.dataset.lens;
  document.addEventListener(
    "animationstart",
    (event) => {
      if (DAYLIGHT.has(event.animationName))
        log.push({ at: now(), lens: lens(), what: event.animationName });
    },
    true,
  );
  const check = (node) => {
    if (!(node instanceof Element)) return;
    const hits = node.matches(SIGNS) ? [node] : [];
    hits.push(...node.querySelectorAll(SIGNS));
    for (const hit of hits)
      log.push({
        at: now(),
        lens: lens(),
        what: hit.className.toString().split(" ")[0] || hit.tagName,
      });
  };
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") check(record.target);
      else record.addedNodes.forEach(check);
    }
  }).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-enter", "data-state", "data-closed", "data-fresh"],
  });
}

const now = (page) =>
  page.evaluate(() => performance.timeOrigin + performance.now());
const entrancesSince = (page, since) =>
  page.evaluate(
    (since) => window.__entrances.filter((entry) => entry.at > since),
    since,
  );

/** A high-density desktop, where late paint shows most. */
const HIDPI = {
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
};

async function arrive(browser, base, lens, size) {
  const context = await browser.newContext({
    ...(SIZES[size] ?? (size === "desktop-2x" ? HIDPI : {})),
  });
  await context.addInitScript(watchEntrances);
  await context.addInitScript((lenses) => {
    try {
      // The lure is already tame and every face is known: revisiting.
      localStorage.setItem("prism:found", "1");
      localStorage.setItem("prism:journey", JSON.stringify(lenses));
    } catch {}
  }, ALL);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/?lens=${lens}`, { waitUntil: "load" });
  if (lens !== "daylight")
    await page.waitForSelector("html[data-shell-ready]", { timeout: 15000 });
  await page.waitForSelector("#prism-lure");
  // let the arrival finish and the page run a while
  await page.waitForTimeout(2600);
  return { context, page, errors };
}

/** Scroll partway: the window, or the lens's own scroller. Returns where. */
function scrollPartway(page) {
  return page.evaluate(() => {
    const range = document.documentElement.scrollHeight - innerHeight;
    if (range > 200) {
      scrollTo({ top: Math.round(range * 0.3), behavior: "instant" });
      return { window: scrollY, inner: null };
    }
    const scroller = [...document.querySelectorAll("#lens-shell *")]
      .filter((el) => {
        const style = getComputedStyle(el);
        return (
          /(auto|scroll)/.test(style.overflowY) &&
          el.scrollHeight - el.clientHeight > 200 &&
          el.clientHeight > 200
        );
      })
      .sort((a, b) => b.clientHeight - a.clientHeight)[0];
    if (!scroller) return { window: scrollY, inner: null };
    scroller.dataset.oneWindowScroller = "";
    scroller.scrollTo({
      top: Math.round((scroller.scrollHeight - scroller.clientHeight) * 0.3),
      behavior: "instant",
    });
    return { window: scrollY, inner: scroller.scrollTop };
  });
}

const where = (page) =>
  page.evaluate(() => ({
    window: scrollY,
    inner:
      document.querySelector("[data-one-window-scroller]")?.scrollTop ?? null,
  }));

/** Tag what is on screen, to tell later whether it was rebuilt. */
const tag = (page) =>
  page.evaluate(() => {
    const lens = document.documentElement.dataset.lens;
    const root =
      lens === "daylight"
        ? document.querySelector(".site-frame")
        : document.getElementById("lens-shell");
    const nodes = [...(root?.querySelectorAll("*") ?? [])]
      .filter((el) => el.checkVisibility())
      .slice(0, 40);
    nodes.forEach((el) => (el.__oneWindow = true));
    return nodes.length;
  });
const kept = (page) =>
  page.evaluate(() => {
    const lens = document.documentElement.dataset.lens;
    const root =
      lens === "daylight"
        ? document.querySelector(".site-frame")
        : document.getElementById("lens-shell");
    return [...(root?.querySelectorAll("*") ?? [])].filter(
      (el) => el.__oneWindow,
    ).length;
  });

/** Wait for the prism, saying where it got stuck if it never comes. */
async function until(page, what, fn) {
  try {
    await page.waitForFunction(fn, null, { timeout: 10000 });
  } catch {
    const state = await page.evaluate(() => {
      const stage = document.getElementById("prism-stage");
      return {
        stage: stage ? { ...stage.dataset } : null,
        lens: document.documentElement.dataset.lens,
        focus: document.activeElement?.className,
      };
    });
    assert.fail(`${what}: ${JSON.stringify(state)}`);
  }
}

async function pullOut(page) {
  await page.click("#prism-lure");
  // the camera's pull plus the HUD's arrival
  await until(
    page,
    "the prism never finished opening",
    () =>
      document.querySelector('#prism-stage[data-outside="true"]') &&
      document.activeElement?.classList.contains("prism-enter") &&
      !document.querySelector("#prism-stage[data-entering]"),
  );
  await page.waitForTimeout(900);
}

async function stepIn(page) {
  await page.click("#prism-stage .prism-enter");
  await until(
    page,
    "the prism never let go",
    () => !document.getElementById("prism-stage"),
  );
  await page.waitForTimeout(1500);
}

/** Every face's entrances, by lens. */
const faceEntrances = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("#prism-stage .prism-face")].map((face) => [
        face.dataset.face,
        face.querySelector("iframe")?.contentWindow?.__entrances ?? [],
      ]),
    ),
  );

const skip = findChromium()
  ? false
  : "no Chromium: set PRISM_CHROMIUM or install a Playwright headless shell";

async function checkBypass(page, lens, key = "Tab") {
  const url = page.url();
  const historyLength = await page.evaluate(() => history.length);
  const main = await page.getByRole("main").getAttribute("id");
  await page.keyboard.press(key);
  assert.equal(
    await page.evaluate(() => document.activeElement.getAttribute("href")),
    `#${main}`,
    "the first keyboard stop targets the visible main",
  );
  if (lens === "cut-paper")
    assert.equal(
      await page.locator("a:focus").textContent(),
      (await page.locator(".skip-link").textContent()).trim(),
    );
  // A focused link can still be translated offscreen or behind the toolbar.
  await until(page, "skip link is obscured", () => {
    const link = document.activeElement;
    const { x, y, width, height } = link.getBoundingClientRect();
    return (
      link.checkVisibility({ opacityProperty: true }) &&
      x >= 0 &&
      y >= 0 &&
      x + width <= innerWidth &&
      y + height <= innerHeight &&
      document.elementFromPoint(x + width / 2, y + height / 2) === link
    );
  });
  await page.keyboard.press("Enter");
  // Back Page may focus the heading inside its book.
  assert.equal(
    await page.evaluate((lens) => {
      const active = document.activeElement;
      return lens === "back-page" ? active.closest("main")?.id : active.id;
    }, lens),
    main,
  );
  if (lens === "daylight") assert.equal(page.url(), `${url}#${main}`);
  else {
    assert.equal(page.url(), url);
    assert.equal(await page.evaluate(() => history.length), historyLength);
  }
}

test(
  "keyboard skip links reach the active lens at 360px",
  { skip, timeout: 120_000 },
  async (t) => {
    const server = await serveRuntimeFixture();
    t.after(() => server.close());
    const browser = await launchChromium();
    try {
      for (const lens of LENSES)
        await t.test(lens, async () => {
          const page = await browser.newPage({
            viewport: { width: 360, height: 780 },
            reducedMotion: "reduce",
          });
          try {
            await page.goto(`${server.base}/?lens=${lens}`);
            if (lens !== "daylight")
              await page.waitForSelector("html[data-shell-ready]");
            await checkBypass(page, lens);
            if (lens !== "cut-paper") return;

            await page.click('.cp-browser [href="/projects"]');
            await page.waitForSelector('#cp-main [data-screen="projects"]');
            for (const screen of ["home", "projects"]) {
              if (screen === "home") await page.goBack();
              else await page.goForward();
              await page.waitForSelector(`#cp-main [data-screen="${screen}"]`);
              // Route changes focus the heading. Step back from the toolbar.
              await page.focus(".cp-logo");
              await checkBypass(page, lens, "Shift+Tab");
            }
          } finally {
            await page.close();
          }
        });
    } finally {
      await browser.close();
    }
  },
);

test(
  "pulling out and stepping back in is one window",
  { skip, timeout: 20 * 60_000 },
  async (t) => {
    assert.ok(
      existsSync("dist/client/index.html"),
      "build first: dist/client is missing",
    );
    const server = await serveRuntimeFixture();
    t.after(() => server.close());
    const browser = await launchChromium();
    try {
      for (const size of Object.keys(SIZES))
        for (const lens of LENSES) {
          await t.test(
            `${size} ${lens}: round trip keeps the page`,
            async () => {
              const { context, page, errors } = await arrive(
                browser,
                server.base,
                lens,
                size,
              );
              try {
                const before = await scrollPartway(page);
                await page.waitForTimeout(600);
                const tagged = await tag(page);
                assert.ok(tagged > 0, "nothing on screen to follow");
                const start = await now(page);
                await pullOut(page);
                const outside = await page.evaluate((lens) => {
                  const face = document.querySelector(
                    `#prism-stage .prism-face[data-face="${lens}"]`,
                  );
                  return {
                    frame: !!face?.querySelector("iframe"),
                    live: getComputedStyle(document.body).transform !== "none",
                  };
                }, lens);
                assert.equal(
                  outside.frame,
                  false,
                  "its face is a reloaded copy in a frame, not the live page",
                );
                assert.ok(outside.live, "the live page is not on its face");
                const faces = await faceEntrances(page);
                for (const [face, list] of Object.entries(faces))
                  assert.deepEqual(
                    list.map((entry) => entry.what),
                    [],
                    `the ${face} face played an entrance`,
                  );
                await page.keyboard.press("Escape");
                await until(
                  page,
                  "Esc never stepped back in",
                  () => !document.getElementById("prism-stage"),
                );
                await page.waitForTimeout(1500);
                const host = await entrancesSince(page, start);
                assert.deepEqual(
                  host.map((entry) => entry.what),
                  [],
                  "stepping back in replayed an entrance",
                );
                assert.equal(
                  await kept(page),
                  tagged,
                  "stepping back in rebuilt the page",
                );
                assert.deepEqual(await where(page), before, "scroll moved");
                assert.deepEqual(errors, []);
              } finally {
                await context.close();
              }
            },
          );

          const next = ALL[(ALL.indexOf(lens) + 1) % ALL.length];
          await t.test(
            `${size} ${lens} → ${next}: arrives settled`,
            async () => {
              const { context, page, errors } = await arrive(
                browser,
                server.base,
                lens,
                size,
              );
              try {
                await pullOut(page);
                await page.keyboard.press("ArrowRight");
                await page.waitForTimeout(300);
                await until(
                  page,
                  "the prism never finished turning",
                  () =>
                    !document
                      .querySelector("#prism-stage .prism-body")
                      ?.getAnimations().length,
                );
                await page.waitForTimeout(600);
                const start = await now(page);
                await stepIn(page);
                assert.equal(
                  await page.evaluate(
                    () => document.documentElement.dataset.lens,
                  ),
                  next,
                );
                const host = await entrancesSince(page, start);
                assert.deepEqual(
                  host.map((entry) => entry.what),
                  [],
                  `${next} played its entrance coming in from the prism`,
                );
                assert.deepEqual(errors, []);
              } finally {
                await context.close();
              }
            },
          );
        }
    } finally {
      await browser.close();
    }
  },
);

/** Turning the prism once all the way round, how often the compositor drew
 * a face with tiles it hadn't painted yet ("checkerboard": blank, then
 * filled in, the pop-in Burooj saw). Faces turned away used to be culled,
 * so they lost their tiles and were painted late as they came round. */
async function lateTiles(browser, base, lens, size) {
  const { context, page, errors } = await arrive(browser, base, lens, size);
  try {
    await pullOut(page);
    await browser.startTracing(page, { categories: ["cc"] });
    for (let i = 0; i < ALL.length; i += 1) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(300);
      await until(
        page,
        "the prism never finished turning",
        () =>
          !document.querySelector("#prism-stage .prism-body")?.getAnimations()
            .length,
      );
      await page.waitForTimeout(400);
    }
    const trace = JSON.parse((await browser.stopTracing()).toString());
    const events = trace.traceEvents ?? trace;
    assert.deepEqual(errors, []);
    return events.filter(
      (event) => event.name === "PictureLayerImpl::AppendQuads checkerboard",
    ).length;
  } finally {
    await context.close();
  }
}

/** Late-tile draws in a full turn, measured in headless Chromium (software
 * compositing, so far slower to paint than a real GPU): with faces culled,
 * 18 to 154; shaded instead, 0 to 12. */
const LATE_TILES = 16;

/** Check the rendered shell at the first ready mutation and through swaps.
 * A parsed sheet alone may contain only fonts or a subset of the layers. */
function watchShell(savedLens) {
  const face = new URL(location.href).searchParams.get("prism-face");
  const lens = face ?? savedLens;
  if (!lens || lens === "daylight") return;
  if (!face) localStorage.setItem("prism:lens", lens);
  const [selector, property, expected] = {
    "calling-card": [".cc-skip", "position", "absolute"],
    "cut-paper": [".cp-app", "display", "grid"],
    "back-page": [".bp-desk", "position", "fixed"],
    hion: [".hion", "--hion-black", "#060408"],
  }[lens];
  const check = () => {
    if (!document.documentElement?.hasAttribute("data-shell-ready")) return;
    const style = document.querySelector("#lens-shell style[data-shell-style]");
    const view = document.querySelector(selector);
    window.shellStyled =
      window.shellStyled !== false &&
      style?.dataset.shellStyle === lens &&
      !!style.sheet?.cssRules.length &&
      !!view &&
      getComputedStyle(view).getPropertyValue(property).trim() === expected;
  };
  new MutationObserver(check).observe(document, {
    attributes: true,
    attributeFilter: ["data-shell-ready"],
    childList: true,
    subtree: true,
  });
  const checkPaint = () => {
    if (document.querySelector(".site-frame")?.checkVisibility())
      window.daylightFlashed = true;
    if (!document.documentElement?.hasAttribute("data-shell-ready"))
      requestAnimationFrame(checkPaint);
  };
  requestAnimationFrame(checkPaint);
}

test(
  "shell CSS arrives with the first view and survives navigation",
  { skip },
  async (t) => {
    const server = process.env.BASE ? null : await serveRuntimeFixture();
    if (server) t.after(() => server.close());
    const browser = await launchChromium();
    try {
      for (const lens of LENSES.filter((id) => id !== "daylight")) {
        await t.test(lens, async () => {
          const page = await browser.newPage({ reducedMotion: "reduce" });
          try {
            await page.addInitScript(watchShell, lens);
            await page.goto(`${process.env.BASE ?? server.base}/`);
            await page.waitForSelector("html[data-shell-ready]");
            assert.equal(await page.evaluate(() => window.shellStyled), true);
            assert.equal(
              await page.evaluate(() => !!window.daylightFlashed),
              false,
            );
            const sheet = await page
              .locator("#lens-shell style[data-shell-style]")
              .elementHandle();
            await page.evaluate(() => {
              const link = document.createElement("a");
              link.href = "/projects";
              document.body.append(link);
              link.click();
            });
            await page.waitForURL("**/projects");
            await page.waitForSelector(
              "#lens-shell [data-part='page.title'][data-ref='projects']",
            );
            assert.ok(
              await sheet.evaluate(
                (el) => el.isConnected && el.sheet.cssRules.length > 0,
              ),
            );
            assert.equal(await page.evaluate(() => window.shellStyled), true);
          } finally {
            await page.close();
          }
        });
      }
    } finally {
      await browser.close();
    }
  },
);

async function previewPage(t, savedLens) {
  const server = process.env.BASE ? null : await serveRuntimeFixture();
  if (server) t.after(() => server.close());
  const browser = await launchChromium();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.addInitScript(watchShell, savedLens);
  await page.addInitScript((all) => {
    localStorage.setItem("prism:found", "1");
    localStorage.setItem("prism:journey", JSON.stringify(all));
  }, ALL);
  return { page, base: process.env.BASE ?? server.base };
}

// Match the real stylesheet-bearing chunk without depending on its hash.
async function interceptHion(page, target, onChunk) {
  await page.route("**/*.js", async (route) => {
    const frame = route.request().frame();
    const match =
      target === "host"
        ? frame === page.mainFrame()
        : frame.url().includes("prism-face=hion");
    if (!match) return route.continue();
    const response = await route.fetch();
    if ((await response.text()).includes("--hion-black:"))
      return onChunk(route, response);
    await route.fulfill({ response });
  });
}

async function expectDormant(page) {
  await page.click("#prism-lure");
  await page.waitForSelector("#prism-lure.is-caught");
  await until(
    page,
    "the lure stayed caught while a preview was unavailable",
    () =>
      !document.querySelector("#prism-lure.is-caught") ||
      document.documentElement.classList.contains("prism-is-open"),
  );
  assert.ok(await page.locator("#prism-lure:not(.is-caught)").isVisible());
  assert.ok(await page.locator("#prism-stage[data-dormant][inert]").count());
  assert.ok(await page.locator(".site-frame").isVisible());
}

test(
  "a cold preview keeps the live page usable until the shell CSS arrives",
  { skip },
  async (t) => {
    const { page, base } = await previewPage(t);
    // Hold the response through the camera's bounded wait.
    const held = Promise.withResolvers();
    let delayed = false;
    await interceptHion(page, "preview", async (route, response) => {
      delayed = true;
      await held.promise;
      await route.fulfill({ response });
    });
    try {
      await page.goto(base, { waitUntil: "domcontentloaded" });
      await expectDormant(page);
      assert.ok(delayed, "the Hion stylesheet chunk was intercepted");
      const preview = page.frame({ url: /prism-face=hion/ });
      assert.equal(await preview.locator("html[data-shell-ready]").count(), 0);
      assert.equal(await preview.locator(".site-frame").isVisible(), false);
      assert.equal(await preview.locator("#lens-shell > *").count(), 0);

      held.resolve();
      await preview.waitForSelector("html[data-shell-ready]", {
        state: "attached",
      });
      await pullOut(page);
      await page.keyboard.press("ArrowLeft");
      await page.waitForSelector(".prism-face.is-front[data-face=hion]");
      assert.ok(await preview.locator(".hion").isVisible());
      assert.equal(await preview.evaluate(() => window.shellStyled), true);
      assert.equal(
        await preview.evaluate(() => !!window.daylightFlashed),
        false,
      );
    } finally {
      held.resolve();
      await page.unrouteAll({ behavior: "wait" });
    }
  },
);

test(
  "a cold preview retries failed documents and modules on the next opening",
  { skip },
  async (t) => {
    const { page, base } = await previewPage(t);
    let rejected = false;
    await interceptHion(page, "preview", (route) => {
      rejected = true;
      return route.fulfill({ status: 503, body: "" });
    });
    await page.route("**/*?prism-face=calling-card", (route) =>
      route.fulfill({ status: 503, contentType: "text/html", body: "Offline" }),
    );
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await expectDormant(page);
    assert.ok(rejected, "the Hion module failed");
    const card = page.frame({ url: /prism-face=calling-card/ });
    assert.equal(await card.locator("body").textContent(), "Offline");
    const healthy = page.frame({ url: /prism-face=cut-paper/ });
    await page.unrouteAll({ behavior: "wait" });
    await pullOut(page);
    assert.equal(page.frame({ url: /prism-face=cut-paper/ }), healthy);
    for (const lens of ["calling-card", "hion"]) {
      const preview = page.frame({ url: new RegExp(`prism-face=${lens}`) });
      assert.equal(await preview.evaluate(() => window.shellStyled), true);
    }
  },
);

test(
  "the live Daylight fallback can open the prism after a saved shell fails",
  { skip },
  async (t) => {
    const { page, base } = await previewPage(t, "hion");
    let rejected = false;
    await interceptHion(page, "host", (route) => {
      rejected = true;
      return route.fulfill({ status: 503, body: "" });
    });
    await page.goto(base);
    await page.waitForSelector(".site-frame");
    assert.ok(rejected, "the saved Hion module failed");
    assert.equal(await page.locator("html[data-shell-ready]").count(), 0);
    await pullOut(page);
    await page.click('.prism-dot[data-to="1"]');
    await page.waitForSelector(".prism-face.is-front[data-face=calling-card]");
  },
);

test(
  "turning the prism paints no face late",
  { skip, timeout: 20 * 60_000 },
  async (t) => {
    const server = await serveRuntimeFixture();
    t.after(() => server.close());
    const browser = await launchChromium();
    try {
      for (const size of [...Object.keys(SIZES), "desktop-2x"])
        for (const lens of size === "desktop-2x" ? ["daylight"] : LENSES)
          await t.test(`${size} ${lens}: a full turn`, async () => {
            const late = await lateTiles(browser, server.base, lens, size);
            assert.ok(
              late <= LATE_TILES,
              `${late} draws with faces painted late (at most ${LATE_TILES})`,
            );
          });
    } finally {
      await browser.close();
    }
  },
);

/** Listens to every AudioContext's output and notes every sound started:
 * when, and how far ahead of the audio clock it was set to sound. */
function earsOn() {
  const connect = AudioNode.prototype.connect;
  window.__ears = [];
  AudioNode.prototype.connect = function (target, ...rest) {
    if (target instanceof AudioDestinationNode) {
      const ear = this.context.createAnalyser();
      ear.fftSize = 2048;
      connect.call(this, ear);
      window.__ears.push(ear);
    }
    return connect.call(this, target, ...rest);
  };
  window.__strikes = [];
  const start = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (when = 0, ...rest) {
    window.__strikes.push({
      at: performance.now(),
      ahead: when - this.context.currentTime,
    });
    return start.call(this, when, ...rest);
  };
  window.__peak = () => {
    const buffer = new Float32Array(2048);
    let peak = 0;
    for (const ear of window.__ears) {
      ear.getFloatTimeDomainData(buffer);
      for (const v of buffer) peak = Math.max(peak, Math.abs(v));
    }
    return peak;
  };
}

test(
  "Cut Paper plays on unheard in the prism, and is heard again stepping back in",
  {
    skip: skip || (LENSES.includes("cut-paper") ? false : "no cut-paper"),
    timeout: 5 * 60_000,
  },
  async (t) => {
    const server = await serveRuntimeFixture();
    t.after(() => server.close());
    const browser = await launchChromium();
    try {
      const context = await browser.newContext({ ...SIZES.desktop });
      await context.addInitScript((all) => {
        try {
          localStorage.setItem("prism:found", "1");
          localStorage.setItem("prism:journey", JSON.stringify(all));
        } catch {}
      }, ALL);
      await context.addInitScript(earsOn);
      const page = await context.newPage();
      await page.goto(`${server.base}/?lens=cut-paper`);
      await page.waitForSelector("html[data-shell-ready]");
      await page.waitForTimeout(1200);
      await page.click(".cp-sound");
      await page.click(".cp-tp--play");
      await page.waitForTimeout(1500);
      const loudness = async () => {
        let peak = 0;
        for (let i = 0; i < 8; i += 1) {
          peak = Math.max(peak, await page.evaluate(() => window.__peak()));
          await page.waitForTimeout(60);
        }
        return peak;
      };
      const where = () =>
        page.evaluate(() =>
          document
            .querySelector(".cp-pos__num")
            .textContent.split(".")
            .map(Number),
        );
      const later = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || 0;
      assert.ok(
        (await loudness()) > 0.01,
        "the session is heard to begin with",
      );

      await pullOut(page);
      const onFace = await where();
      assert.ok((await loudness()) < 0.001, "heard on its face of the prism");
      await page.waitForTimeout(800);
      const stillOnFace = await where();
      assert.ok(
        later(stillOnFace, onFace) > 0,
        `the playhead stopped on the face (${onFace} → ${stillOnFace})`,
      );
      assert.ok(
        await page.evaluate(() =>
          document.querySelector(".cp-app").hasAttribute("data-playing"),
        ),
      );

      const pressed = await page.evaluate(() => performance.now());
      await page.keyboard.press("Escape");
      await until(
        page,
        "Esc never stepped back in",
        () => !document.getElementById("prism-stage"),
      );
      const back = await where();
      assert.ok(
        later(back, stillOnFace) >= 0,
        `the playhead went back (${stillOnFace} → ${back})`,
      );
      assert.ok((await loudness()) > 0.01, "not heard again stepping back in");
      await page.waitForTimeout(300);
      // Stepping in re-strikes what should already be sounding (a held
      // chord and a bass), at once, a moment before the stage is gone; what
      // comes next is set ahead to sound on its beat. Sounds started to play
      // right away, from Esc on: that held chord at most, never the notes
      // the hush passed over. A chord is struck as up to 16 oscillators.
      const atOnce = await page.evaluate(
        (t) => window.__strikes.filter((s) => s.at > t && s.ahead < 0.02).length,
        pressed,
      );
      assert.ok(atOnce <= 18, `${atOnce} sounds started at once stepping back in`);
      await context.close();
    } finally {
      await browser.close();
    }
  },
);

/** Every frame of a turn: where the stage draws the live page's face (its
 * camera, body and face transforms) against where the page actually is (its
 * own animation), and whether the two animations share a start time. */
function lockstep() {
  return new Promise((done) => {
    const stage = document.getElementById("prism-stage");
    const camera = stage.querySelector(".prism-camera");
    const body = stage.querySelector(".prism-body");
    const live = stage.querySelector(".prism-face--live");
    const move = (x, y, z = 0) => new DOMMatrix().translateSelf(x, y, z);
    const about = (el) => {
      const [x, y, z = 0] = getComputedStyle(el)
        .transformOrigin.split(" ")
        .map(parseFloat);
      return move(x, y, z)
        .multiply(new DOMMatrix(getComputedStyle(el).transform))
        .multiply(move(-x, -y, -z));
    };
    const project = (m, x, y) => {
      const p = m.transformPoint(new DOMPoint(x, y, 0, 1));
      return [p.x / p.w, p.y / p.w];
    };
    let worst = 0;
    const starts = new Set();
    let frames = 0;
    const tick = () => {
      const style = getComputedStyle(camera);
      const [px, py] = style.perspectiveOrigin.split(" ").map(parseFloat);
      const eye = new DOMMatrix();
      eye.m34 = -1 / parseFloat(style.perspective);
      const drawn = move(px, py)
        .multiply(eye)
        .multiply(move(-px, -py))
        .multiply(move(body.offsetLeft, body.offsetTop))
        .multiply(about(body))
        .multiply(about(live));
      const page = about(document.body);
      const [w, h] = [live.offsetWidth, live.offsetHeight];
      for (const [x, y] of [
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ]) {
        const a = project(drawn, x, y);
        const b = project(page, x, y);
        worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
      for (const animation of document.getAnimations())
        if (
          animation.startTime !== null &&
          (animation.effect?.target === body ||
            (animation.effect?.target === document.body &&
              animation.effect.getKeyframes().some((k) => k.transform)))
        )
          starts.add(animation.startTime);
      if (++frames < 75) requestAnimationFrame(tick);
      else done({ worst, starts: starts.size });
    };
    requestAnimationFrame(tick);
  });
}

test(
  "the live page turns in lockstep with the prism",
  { skip, timeout: 5 * 60_000 },
  async (t) => {
    const server = await serveRuntimeFixture();
    t.after(() => server.close());
    const browser = await launchChromium();
    try {
      for (const size of Object.keys(SIZES))
        await t.test(size, async () => {
          const { context, page, errors } = await arrive(
            browser,
            server.base,
            "daylight",
            size,
          );
          try {
            await pullOut(page);
            for (const key of ["ArrowRight", "ArrowLeft"]) {
              const measured = page.evaluate(lockstep);
              await page.keyboard.press(key);
              const { worst, starts } = await measured;
              assert.ok(
                worst < 1,
                `${key}: the page drifted ${worst.toFixed(2)}px from its face`,
              );
              assert.equal(starts, 1, `${key}: the two moves started apart`);
              await page.waitForTimeout(1200);
            }
            assert.deepEqual(errors, []);
          } finally {
            await context.close();
          }
        });
    } finally {
      await browser.close();
    }
  },
);
