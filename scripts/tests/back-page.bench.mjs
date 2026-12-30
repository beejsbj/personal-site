// Run after pnpm build with PRISM_CHROMIUM set to a Chromium executable.
// node scripts/tests/back-page.bench.mjs [post counts, e.g. 2 50 100 150]
// Keep the shell, styles, content and font metrics the same for both runs.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { serveRuntimeFixture } from "./lib/runtime-fixture.mjs";

// Use the bundler already installed with Astro's pinned Vite dependency.
const require = createRequire(import.meta.url);
const vite = createRequire(require.resolve("astro")).resolve("vite");
const { build } = createRequire(vite)("esbuild");
const dir = "src/prism/shells/back-page";
const baseline = "ef9a867c45cf5843724801852bd6b45259683f63";
const original = execFileSync(
  "git",
  ["show", `${baseline}:${dir}/paginate.ts`],
  { encoding: "utf8" },
);
const originalPaginator = {
  name: "original-paginator",
  setup(bundle) {
    bundle.onLoad({ filter: /[/\\]back-page[/\\]paginate\.ts$/ }, () => ({
      loader: "ts",
      contents: original,
    }));
  },
};

const counts =
  process.argv.length > 2
    ? process.argv.slice(2).map(Number)
    : [2, 50, 100, 150];
if (counts.some((n) => !Number.isInteger(n) || n < 1 || n > 500))
  throw Error("Choose post counts from 1 to 500");
const versions = ["before", "after"];
const server = await serveRuntimeFixture();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PRISM_CHROMIUM,
  });
  console.log(
    "Chromium",
    browser.version(),
    "baseline",
    baseline,
    "– median of five warm runs in ms. Each case checks identical generated HTML.",
  );
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto(server.base + "/prism/harness?lens=back-page&route=/writing");
  await page.waitForFunction(() => window.prismHarness?.ready);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const name of versions) {
    const bundle = await build({
      entryPoints: [resolve(dir, "chapters.ts")],
      write: false,
      bundle: true,
      format: "iife",
      globalName: name,
      plugins: name === "before" ? [originalPaginator] : [],
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 844 });
    await page.waitForFunction(
      (w) =>
        document.querySelector(".bp-stage")?.dataset.mode ===
        (w > 880 ? "spread" : "single"),
      width,
    );
    await page.waitForTimeout(500);
    for (const n of counts) {
      const result = await page.evaluate(
        ({ n, versions }) => {
          const content = structuredClone(window.prismHarness.content);
          const copy = content.lenses["back-page"];
          const stage = document.querySelector(".bp-stage");
          const spread = stage.dataset.mode === "spread";
          const sample = content.writing.posts[0];
          content.writing.posts = Array.from({ length: n }, (_, i) => ({
            ...sample,
            title:
              "Notes on building an interactive portfolio, part " + (i + 1),
            subtitle:
              "How the design changed as I tried it in the browser and what I learned along the way.",
            slug: "demo-" + i,
            href: "/writing/demo-" + i,
            date: 2025 - Math.floor(i / 12) + "-01-01T00:00:00.000Z",
          }));
          const route = { path: "/writing", kind: "writing" };
          const snapshots = [];
          const stats = {};
          // Include ordering, building the DOM and paginating. Exclude network and animation.
          const run = (name) => {
            const impl = window[name];
            const start = performance.now();
            const ch = impl.chapter({
              content,
              route,
              copy,
              order: impl.bookOrder(content, copy),
              spread,
              stage,
              today: "12 May 2026",
            });
            const ms = performance.now() - start;
            return { ms, pages: ch.pages };
          };
          // Count layout reads during warm-up only. Restore the native getter for timing.
          const scroll = Object.getOwnPropertyDescriptor(
            Element.prototype,
            "scrollHeight",
          );
          for (const name of versions) {
            let checks = 0;
            Object.defineProperty(Element.prototype, "scrollHeight", {
              ...scroll,
              get() {
                if (++checks > n * n + 100)
                  throw Error("Excessive layout reads");
                return scroll.get.call(this);
              },
            });
            try {
              const { pages } = run(name);
              snapshots.push(pages.map((p) => p.outerHTML).join(""));
              stats[name] = { checks, times: [], pages: pages.length };
            } finally {
              Object.defineProperty(Element.prototype, "scrollHeight", scroll);
            }
          }
          if (snapshots.some((s) => s !== snapshots[0]))
            throw Error("Output changed at " + n + " posts");
          for (let rep = 0; rep < 5; rep++)
            for (const name of rep % 2 ? [...versions].reverse() : versions)
              stats[name].times.push(run(name).ms);
          for (const item of Object.values(stats)) {
            item.medianMs = +item.times.sort((a, b) => a - b)[2].toFixed(2);
            delete item.times;
          }
          return {
            spread,
            ...stats,
            speedup: +(stats.before.medianMs / stats.after.medianMs).toFixed(1),
          };
        },
        { n, versions },
      );
      console.log({ width, n, ...result });
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
