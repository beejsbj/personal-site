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
  "shell routes copy Daylight only for fallback content",
  { skip, timeout: 120_000 },
  async (t) => {
    const server = process.env.BASE ? null : await serveRuntimeFixture();
    const base = process.env.BASE ?? server.base;
    t.after(() => server?.close());
    const browser = await launchChromium();
    try {
      if (SHELLS.includes("calling-card"))
        await t.test("Calling Card leaves hidden covers unloaded", async () => {
          const context = await browser.newContext();
          const requests = new Set();
          context.on("request", (request) => requests.add(request.url()));
          await context.addInitScript(() => {
            const clone = Node.prototype.cloneNode;
            window.mainClones = 0;
            Node.prototype.cloneNode = function (deep) {
              if (deep && this.id === "main-content") window.mainClones++;
              return clone.call(this, deep);
            };
          });
          const { page, errors } = await visit(
            context,
            `${base}/?lens=calling-card`,
            "calling-card",
          );
          const covers = await page
            .locator("#main-content .project-row img")
            .evaluateAll((images) => images.map((image) => image.src));
          assert.deepEqual(errors, []);
          assert.ok(covers.length > 0);
          assert.deepEqual(
            {
              clones: await page.evaluate(() => window.mainClones),
              requested: covers.filter((url) => requests.has(url)),
            },
            { clones: 0, requested: [] },
          );
          await context.close();
        });

      if (SHELLS.includes("cut-paper"))
        await t.test("fallback cleanup leaves Daylight intact", async () => {
          const context = await browser.newContext({ reducedMotion: "reduce" });
          // Serve labelled Daylight markup at a route with no shell design.
          const url = `${base}/fallback-example?lens=cut-paper`;
          const body = await (await fetch(`${base}/`)).text();
          await context.route(url, (route) =>
            route.fulfill({ contentType: "text/html", body }),
          );
          const { page, errors } = await visit(context, url, "cut-paper");
          assert.deepEqual(errors, []);
          const paper = page.locator(".cp-sheet__paper");
          assert.equal(
            await paper.locator("h1").textContent(),
            await page.locator("#main-content h1").textContent(),
          );
          assert.equal(
            await paper.locator("[id], [aria-labelledby]").count(),
            0,
          );
          assert.ok(
            await page.locator("#main-content [aria-labelledby]").count(),
          );
          await context.close();
        });

      // Vercel serves this document for missing paths outside the handler.
      const body = await (await fetch(`${base}/404.html`)).text();
      if (SHELLS.includes("cut-paper"))
        await t.test(
          "a client-side 404 replaces the current project",
          async () => {
            const context = await browser.newContext({
              reducedMotion: "reduce",
            });
            const project = `${base}/projects/dayshaper`;
            const { page, errors } = await visit(
              context,
              `${project}?lens=cut-paper`,
              "cut-paper",
            );
            // Navigate through Astro, keeping the same shell mounted.
            const follow = (href) =>
              page.evaluate((href) => {
                const link = document.createElement("a");
                link.href = href;
                document.body.append(link);
                link.click();
              }, href);
            const screen = '#cp-main [data-screen="project"]';
            const missing = '[data-part="page.title"][data-ref="not-found"]';
            await page.waitForSelector(screen);
            const shell = await page.locator("#cp-main").elementHandle();
            for (const url of [`${project}//`, `${project}?missing=1`]) {
              await page.route(url, (route) =>
                route.fulfill({ status: 404, contentType: "text/html", body }),
              );
              await follow(url);
              await page.waitForSelector(`#main-content ${missing}`, {
                state: "attached",
              });
              await page.waitForSelector(`#cp-main ${missing}`, {
                timeout: 5000,
              });
              assert.equal(await page.locator(screen).count(), 0);
              await follow(project);
              await page.waitForSelector(screen, { timeout: 5000 });
              assert.equal(
                await page.locator(`#cp-main ${missing}`).count(),
                0,
              );
              assert.ok(await shell.evaluate((node) => node.isConnected));
            }
            assert.deepEqual(errors, []);
            await context.close();
          },
        );

      for (const lens of SHELLS)
        await t.test(`${lens} respects the rendered 404`, async () => {
          const context = await browser.newContext({ reducedMotion: "reduce" });
          await context.addInitScript(
            (lens) => localStorage.setItem("prism:lens", lens),
            lens,
          );
          // Even a URL matching a known project must defer to the server.
          for (const path of [
            "/projects/dayshaper",
            "/projects/dayshaper/extra",
            "/lab/quantumon/extra",
          ]) {
            const url = base + path;
            await context.route(url, (route) =>
              route.fulfill({ status: 404, contentType: "text/html", body }),
            );
            const { page, errors } = await visit(context, url, lens);
            assert.deepEqual(errors, []);
            const title = '[data-part="page.title"][data-ref="not-found"]';
            assert.ok(
              await page.locator(`#lens-shell ${title}`).isVisible(),
              path,
            );
            assert.equal(
              await page.locator(`#main-content ${title}`).count(),
              1,
            );
            await page.close();
          }
          await context.close();
        });
    } finally {
      await browser.close();
    }
  },
);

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
