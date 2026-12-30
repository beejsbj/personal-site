/** Browser parity: every lens shows every part of every route the content
 * generates, and every fixture in the fuzz harness, with no console errors
 * and exactly one visible <h1>.
 *
 *   corepack pnpm@10.6.5 build && corepack pnpm@10.6.5 test:prism
 *
 * Serves the built Vercel handler with deterministic public writing fixtures
 * (or tests BASE=http://127.0.0.1:4407 when given).
 * Chromium: PRISM_CHROMIUM, else installed Playwright Chromium or a cached headless
 * shell; the test skips, saying so, when neither exists. Only these:
 * PRISM_LENSES=hion,cut-paper  PRISM_ONLY=routes|fixtures. */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { findChromium, launchChromium } from "./lib/chromium.mjs";
import test from "node:test";
import { serveRuntimeFixture } from "./lib/runtime-fixture.mjs";
import {
  expectedParts,
  isGap,
  normalize,
  routesFor,
} from "../../src/prism/parity.ts";

const LENSES = (
  process.env.PRISM_LENSES ?? "daylight,calling-card,cut-paper,back-page,hion"
).split(",");
const SHELLS = LENSES.filter((lens) => lens !== "daylight");
const ONLY = process.env.PRISM_ONLY ?? "";

/** Everything a page shows: its parts (inside the active lens's own root),
 * its visible h1 count. Back Page turns its pages and keeps looking. */
async function survey(page, lens) {
  const collect = () =>
    page.evaluate((lens) => {
      const root =
        lens === "daylight"
          ? document.querySelector(".site-frame")
          : document.getElementById("lens-shell");
      const shown = (el) =>
        el.checkVisibility() && !el.closest("[aria-hidden='true'], [inert]");
      const parts = [...(root?.querySelectorAll("[data-part]") ?? [])]
        .filter((el) => el.checkVisibility())
        .map((el) => ({
          part: el.getAttribute("data-part"),
          ref: el.getAttribute("data-ref"),
          text: el.textContent ?? "",
        }));
      const h1 = [...document.querySelectorAll("h1")].filter(shown).length;
      const turn = !!root?.querySelector(
        "[data-prism-turn='next']:not([disabled])",
      );
      return { parts, h1, turn };
    }, lens);
  let seen = await collect();
  const parts = [...seen.parts];
  const h1 = seen.h1;
  for (let i = 0; seen.turn && i < 40; i += 1) {
    await page.click("[data-prism-turn='next']");
    await page.waitForTimeout(450);
    seen = await collect();
    parts.push(...seen.parts);
  }
  return { parts, h1 };
}

/** What's wrong with one lens on one route, as sentences. */
function problems({ lens, route, expected, parts, h1, errors }) {
  const out = errors.map((error) => `console error: ${error}`);
  if (h1 !== 1) out.push(`${h1} visible h1 elements, not 1`);
  for (const want of expected) {
    if (isGap(lens, route.kind, want.part)) continue;
    const matching = parts.filter(
      (p) =>
        p.part === want.part && (want.ref === undefined || p.ref === want.ref),
    );
    const label = `${want.part}${want.ref === undefined ? "" : `[${want.ref}]`}`;
    if (!matching.length) {
      out.push(`missing ${label}`);
      continue;
    }
    const text = normalize(matching.map((p) => p.text).join(" "));
    for (const words of want.texts)
      if (!text.includes(normalize(words)))
        out.push(`${label} lacks "${words.slice(0, 50)}"`);
  }
  return out;
}

async function visit(context, url, lens) {
  const page = await context.newPage();
  const errors = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !/Failed to load resource/.test(message.text())
    )
      errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: "load" });
  if (lens !== "daylight")
    await page
      .waitForSelector("html[data-shell-ready]", { timeout: 15000 })
      .catch(() => errors.push("the shell never became ready"));
  await page.waitForTimeout(700);
  return { page, errors };
}

test(
  "Back Page follows article fragments across spreads and single pages",
  { timeout: 90_000 },
  async (t) => {
    // Synthetic posts need a local handler. BASE checks an existing site
    // whose writing archive is outside the test runner's control.
    if (process.env.BASE) return t.skip("requires a local writing fixture");
    if (skip || !SHELLS.includes("back-page") || ONLY === "fixtures")
      return t.skip(skip || "Back Page routes excluded");
    const { fixturePost } = await import("./lib/runtime-fixture.mjs");
    const article = [
      '<p><a id="citation" href="#note">Read note</a> <a href="#part">Contents</a></p>',
      '<p><a href="https://buroojs.substack.com/p/second-post#part">Next post</a> <a href="https://buroojs.substack.com/p/first-post#note">Absolute note</a></p>',
      '<ol id="contents">' +
        "<li>Text before the heading.</li>".repeat(70) +
        "</ol>",
      '<h2 id="part">Section</h2>',
      "<p>Text before the note.</p>".repeat(48),
      '<details><summary>Footnotes</summary><p><a id="note" href="#citation">Return to text</a> <a href="https://buroojs.substack.com/p/first-post">Article start</a></p></details>',
    ].join("");
    const server = await serveRuntimeFixture({
      posts: ["first-post", "second-post"].map((slug) =>
        fixturePost(slug, { body_html: article }),
      ),
    });
    t.after(() => server.close());
    const browser = await launchChromium();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const spread = page.locator("#bp-main");
    async function landed(id, post = "first-post") {
      await page.waitForFunction(
        ({ id, post }) => {
          const target = document.activeElement;
          const flow = target?.closest("#bp-main .bp-flow");
          if (
            !flow ||
            location.hash !== "#ss-" + id ||
            target.dataset.bpFragment !== "ss-" + id ||
            target.closest("[data-ref]")?.dataset.ref !== post
          )
            return false;
          const rect = target.getBoundingClientRect();
          const view = flow.getBoundingClientRect();
          return (
            rect.height > 0 &&
            rect.top >= view.top - 1 &&
            rect.bottom <= view.bottom + 1
          );
        },
        { id, post },
      );
      assert.equal(await page.locator("#ss-" + id).count(), 1);
      assert.equal(
        await spread.locator('[data-bp-fragment="ss-' + id + '"]').count(),
        1,
      );
    }
    await page.goto(server.base + "/writing/first-post?lens=back-page#ss-note");
    await landed("note");
    assert.equal(await spread.locator('[href="#ss-note"]').count(), 0);
    await page.keyboard.press("Enter");
    await landed("citation");
    await page.keyboard.press("Enter");
    await landed("note");
    await page.evaluate(() => history.back());
    await landed("citation");
    await page.evaluate(() => history.forward());
    await landed("note");

    // Both leaves contain part of this list, but only its start is a target.
    await page.evaluate(() => {
      location.hash = "#ss-contents";
    });
    await landed("contents");
    assert.equal(await spread.locator("ol").count(), 2);
    await page.evaluate(() => {
      location.hash = "#ss-note";
    });
    await landed("note");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForSelector('.bp-book[data-mode="single"]');
    await landed("note");
    await page.keyboard.press("Enter");
    await landed("citation");
    await spread.getByText("Contents", { exact: true }).click();
    await landed("part");
    await page.evaluate(() => history.back());
    await landed("citation");
    await spread.getByText("Next post").click();
    await landed("part", "second-post");

    // Rebuilding a spread must reveal the targeted note even after focus
    // has moved elsewhere, without returning keyboard focus to the note.
    const url = server.base + "/writing/first-post?lens=back-page";
    const desktop = { width: 1280, height: 800 };
    const phone = { width: 390, height: 844 };
    const note = spread.locator('[data-bp-fragment="ss-note"]');
    async function resizeNote(key, size, mode) {
      await page.keyboard.press(key);
      await page.setViewportSize(size);
      await page.waitForSelector('.bp-book[data-mode="' + mode + '"]');
      assert.equal(await page.evaluate(() => location.hash), "#ss-note");
      assert.ok(await note.isVisible());
      assert.equal(
        await note.evaluate((el) => el === document.activeElement),
        false,
      );
    }
    await page.setViewportSize(desktop);
    await page.goto(url + "#ss-note");
    await landed("note");
    await resizeNote("Tab", phone, "single");

    // Absolute links to this article can also drop the lens query. Both a
    // direct return and a history return to a hashless URL start at page one.
    await spread.getByText("Article start").click();
    await page.waitForURL(server.base + "/writing/first-post");
    const citation = spread.locator('[data-bp-fragment="ss-citation"]');
    await citation.waitFor({ state: "visible" });
    await page.goto(url);
    await spread.getByText("Absolute note").click();
    await landed("note");
    await page.evaluate(() => history.back());
    await page.waitForURL(url);
    await citation.waitFor({ state: "visible" });
    await page.evaluate(() => history.forward());
    await landed("note");
    await resizeNote("Shift+Tab", desktop, "spread");

    // An unchanged URL must not drag the reader back after a manual turn.
    await page.keyboard.press("PageUp");
    await note.waitFor({ state: "detached" });
    await page.setViewportSize(phone);
    await page.waitForSelector('.bp-book[data-mode="single"]');
    assert.equal(await note.count(), 0);
    assert.deepEqual(errors, []);
  },
);

/** Run jobs a few at a time. */
async function pool(jobs, size = 4) {
  const results = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        results.push(await job());
      }
    }),
  );
  return results;
}

const skip = findChromium()
  ? false
  : "no Chromium: set PRISM_CHROMIUM or install a Playwright headless shell";

/** Use real layout with fixed item heights. Count measurements instead of
 * timing the browser so a slow machine can't make the test flaky. */
async function checkListPagination(browser) {
  const page = await browser.newPage();
  try {
    const source = readFileSync(
      "src/prism/shells/back-page/paginate.ts",
      "utf8",
    );
    const code = Buffer.from(stripTypeScriptTypes(source)).toString("base64");
    await page.addStyleTag({
      content: "ol, h2 { margin: 0 } li, h2 { height: 20px }",
    });
    const result = await page.evaluate(async (url) => {
      const { paginate } = await import(url);
      const blocks = document.createElement("div");
      blocks.innerHTML = `
        <div style="height:60px"></div><h2>Archive</h2>
        <ol id="posts" start="7">${Array.from({ length: 80 }, (_, i) => `<li>${i}</li>`).join("")}</ol>`;
      let reads = 0;
      const blank = () => {
        const flow = document.createElement("div");
        flow.style.height = "80px";
        Object.defineProperty(flow, "scrollHeight", {
          get() {
            if (++reads > 160)
              throw new Error("Exceeded two layout reads per item");
            return Reflect.get(Element.prototype, "scrollHeight", this);
          },
        });
        return { page: flow, flow };
      };
      const pages = paginate([...blocks.children], blank, document.body, {
        spread: false,
      });
      const lists = pages.flatMap((p) => [...p.querySelectorAll("ol")]);
      return {
        headingPage: pages.findIndex((p) => p.querySelector("h2")),
        starts: lists.map((ol) => ol.start),
        ids: lists.map((ol) => ol.id).filter(Boolean),
        items: lists.flatMap((ol) =>
          [...ol.children].map((li) => Number(li.textContent)),
        ),
      };
    }, `data:text/javascript;base64,${code}`);
    assert.equal(result.headingPage, 1);
    assert.deepEqual(result.starts, [
      7,
      ...Array.from({ length: 20 }, (_, i) => 10 + 4 * i),
    ]);
    assert.deepEqual(result.ids, ["posts"]);
    assert.deepEqual(
      result.items,
      Array.from({ length: 80 }, (_, i) => i),
    );
  } finally {
    await page.close();
  }
}

test(
  "every lens shows every part, error-free, with one h1",
  { skip, timeout: 30 * 60_000 },
  async (t) => {
    const external = process.env.BASE;
    if (!external)
      assert.ok(
        existsSync("dist/client/index.html"),
        "build first: dist/client is missing",
      );
    const server = external ? null : await serveRuntimeFixture();
    if (server) t.after(() => server.close());
    const base = external ?? server.base;
    const browser = await launchChromium();
    const failures = [];
    const record = (where, list) =>
      list.length && failures.push(`${where}\n    ${list.join("\n    ")}`);
    try {
      const content = await (await fetch(`${base}/prism/content.json`)).json();
      if (SHELLS.includes("back-page") && ONLY !== "routes")
        await t.test(
          "Back Page splits a numbered list with bounded layout reads",
          () => checkListPagination(browser),
        );
      if (ONLY !== "fixtures") {
        if (SHELLS.includes("calling-card")) {
          await t.test("Calling Card keeps focus in both panels", async () => {
            const page = await browser.newPage({ reducedMotion: "reduce" });
            await page.goto(`${base}/?lens=calling-card`);
            const focused = (locator) =>
              locator.evaluate((el) => el === document.activeElement);
            for (const kind of ["phone", "card"]) {
              const opener = page.locator(`[data-cmd="${kind}"]`);
              await opener.press("Enter");
              const panel = page.locator(`.cc-${kind}[aria-modal="true"]`);
              const controls = panel.locator("a[href], button");
              assert.ok(await focused(panel.locator("h2")), kind);
              await page.keyboard.press("Shift+Tab");
              assert.ok(await focused(controls.last()), `${kind} from heading`);
              await page.keyboard.press("Tab");
              assert.ok(await focused(controls.first()), `${kind} wraps forward`);
              await page.keyboard.press("Tab");
              assert.ok(await focused(controls.nth(1)), `${kind} advances`);
              await page.keyboard.press("Shift+Tab");
              await page.keyboard.press("Shift+Tab");
              assert.ok(await focused(controls.last()), `${kind} wraps backward`);
              await page.keyboard.press("Escape");
              assert.ok(await focused(opener), `${kind} returns to opener`);
            }
            await page.close();
          });
          await t.test("Calling Card opens project actions in new tabs", async () => {
            const page = await browser.newPage({ reducedMotion: "reduce" });
            await page.goto(`${base}/projects/dayshaper?lens=calling-card`);
            const actions = page.locator(".cc-shop__card");
            await actions.first().waitFor();
            for (const action of await actions.all()) {
              assert.equal(await action.getAttribute("target"), "_blank");
              assert.match(await action.getAttribute("rel"), /\bnoreferrer\b/);
            }
            await page.close();
          });
        }
        const jobs = LENSES.flatMap((lens) =>
          routesFor(content).map((route) => async () => {
            const context = await browser.newContext({
              viewport: { width: 1280, height: 800 },
              reducedMotion: "reduce",
            });
            const { page, errors } = await visit(
              context,
              `${base}${route.path}?lens=${lens}`,
              lens,
            );
            const { parts, h1 } = await survey(page, lens);
            const data =
              route.kind === "writing-entry"
                ? await (
                    await fetch(
                      `${base}/prism/content.json?writing=${encodeURIComponent(route.slug)}`,
                    )
                  ).json()
                : content;
            record(
              `${lens} ${route.path}`,
              problems({
                lens,
                route,
                expected: expectedParts(route, data),
                parts,
                h1,
                errors,
              }),
            );
            await context.close();
          }),
        );
        await t.test(`${jobs.length} lens × route pages`, async () => {
          await pool(jobs);
        });
      }
      if (ONLY !== "routes") {
        // the harness lists its fixtures and each fixture's routes
        const context = await browser.newContext();
        const probe = await context.newPage();
        await probe.goto(`${base}/prism/harness?lens=daylight`);
        await probe.waitForFunction(() => window.prismHarness?.ready);
        const fixtures = await probe.evaluate(
          () => window.prismHarness.fixtures,
        );
        const plans = [];
        for (const fixture of fixtures) {
          await probe.goto(
            `${base}/prism/harness?lens=daylight&fixture=${fixture}`,
          );
          await probe.waitForFunction(() => window.prismHarness?.ready);
          const routes = await probe.evaluate(() => window.prismHarness.routes);
          for (const route of routes)
            for (const lens of SHELLS) plans.push({ fixture, route, lens });
        }
        await context.close();
        const jobs = plans.map(({ fixture, route, lens }) => async () => {
          const context = await browser.newContext({
            viewport: { width: 1280, height: 800 },
            reducedMotion: "reduce",
          });
          const url = `${base}/prism/harness?lens=${lens}&fixture=${fixture}&route=${encodeURIComponent(route.path)}`;
          const { page, errors } = await visit(context, url, lens);
          await page
            .waitForFunction(() => window.prismHarness?.ready, null, {
              timeout: 15000,
            })
            .catch(() => {});
          const state = await page.evaluate(() => ({
            expected: window.prismHarness?.expected ?? [],
            error: window.prismHarness?.error,
          }));
          if (state.error) errors.push(state.error);
          const { parts, h1 } = await survey(page, lens);
          record(
            `${lens} fixture ${fixture} ${route.path}`,
            problems({
              lens,
              route,
              expected: state.expected,
              parts,
              h1,
              errors,
            }),
          );
          await context.close();
        });
        await t.test(`${jobs.length} lens × fixture pages`, async () => {
          await pool(jobs);
        });
      }
    } finally {
      await browser.close();
    }
    assert.equal(failures.length, 0, `\n${failures.sort().join("\n")}`);
  },
);
