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

/** A journey picture opens full size in every lens, in that lens's own
 * dress: the dialog mounts inside the lens (so the lens's shell CSS reaches
 * it) and isn't Daylight's paper; Esc closes it, lets the page go and
 * leaves the reader where they were. */
test(
  "a journey picture opens in the lens that drew it",
  { skip, timeout: 5 * 60_000 },
  async (t) => {
    if (ONLY) return t.skip(`PRISM_ONLY=${ONLY}`);
    const { chromium: browserType } = await import("playwright-core");
    const external = process.env.BASE;
    const server = external ? null : await serveRuntimeFixture();
    const base = external ?? server.base;
    const browser = await browserType.launch({ executablePath: executable });
    const content = await (await fetch(`${base}/prism/content.json`)).json();
    const project = content.projects.find((p) =>
      p.html?.includes("journey__zoom"),
    );
    const failures = [];
    try {
      assert.ok(project, "no project has a journey picture to open");
      const path = `/projects/${project.slug}`;
      for (const lens of LENSES) {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 800 },
          reducedMotion: "reduce",
        });
        const { page, errors } = await visit(
          context,
          `${base}${path}?lens=${lens}`,
          lens,
        );
        // Back Page writes its pages as they're turned to: turn until one
        // holds a picture
        for (let turn = 0; lens !== "daylight" && turn < 16; turn++) {
          const ready = await page.evaluate(
            () => !!document.querySelector("#lens-shell a.journey__zoom"),
          );
          if (ready) break;
          await page.keyboard.press("ArrowRight");
          await page.waitForTimeout(500);
        }
        const opened = await page.evaluate((lens) => {
          const scope =
            lens === "daylight"
              ? document
              : document.getElementById("lens-shell");
          const link = scope?.querySelector("a.journey__zoom");
          if (!link) return null;
          link.click();
          const dialog = document.querySelector("dialog.site-lightbox");
          return {
            open: !!dialog?.open,
            inLens: !!dialog?.closest("#lens-shell"),
            paper: dialog ? getComputedStyle(dialog).backgroundColor : "",
            shows: dialog?.querySelector("img")?.src ?? "",
            href: link.href,
          };
        }, lens);
        const out = [];
        if (!opened) out.push("no picture to open");
        else {
          if (!opened.open) out.push("the picture didn't open");
          if (opened.shows !== opened.href)
            out.push(`it showed ${opened.shows}, not ${opened.href}`);
          if (lens === "daylight" && opened.inLens)
            out.push("Daylight's dialog sits inside a lens");
          if (lens !== "daylight" && !opened.inLens)
            out.push("the dialog sits outside the lens, in Daylight's dress");
          // Daylight's paper is --color-page
          if (lens !== "daylight" && opened.paper === "rgb(217, 215, 208)")
            out.push("the dialog wears Daylight's paper");
          await page.keyboard.press("Escape");
          await page.waitForTimeout(300);
          const after = await page.evaluate(() => ({
            open: !!document.querySelector("dialog.site-lightbox[open]"),
            locked: document.documentElement.classList.contains("has-lightbox"),
            path: location.pathname,
          }));
          if (after.open) out.push("Esc didn't close it");
          if (after.locked) out.push("the page stayed locked after closing");
          if (after.path !== path) out.push(`Esc also left for ${after.path}`);
        }
        out.push(...errors);
        if (out.length) failures.push(`${lens}\n    ${out.join("\n    ")}`);
        await context.close();
      }
    } finally {
      await browser.close();
      await server?.close();
    }
    assert.equal(failures.length, 0, `\n${failures.join("\n")}`);
  },
);
