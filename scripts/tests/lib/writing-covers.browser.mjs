import assert from "node:assert/strict";
import {
  assertCoverIndex,
  broken,
  cover,
  excluded,
  prepareCovers,
  visible,
} from "./writing-covers.mjs";

// Exercise the real lists without prescribing a cover layout. Keep both
// successful and failed image loads local when a lens starts rendering art.
export async function checkWritingCovers(browser, server, lenses) {
  const start = server.requests.length;
  await prepareCovers(server);
  for (const lens of lenses) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (new URL(url).origin === server.base) return route.continue();
        if (url === cover)
          return route.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="teal"/></svg>',
          });
        if (url === broken) return route.fulfill({ status: 404 });
        errors.push(url);
        return route.abort();
      });
      const daylight = lens === "daylight";
      const [api, index] = await Promise.all([
        daylight
          ? null
          : page.waitForResponse(server.base + "/prism/content.json"),
        page.goto(server.base + "/writing/?lens=" + lens),
      ]);
      assert.equal(index.status(), 200, lens);
      if (api) {
        assertCoverIndex((await api.json()).writing);
        await page.waitForSelector("html[data-shell-ready]");
      }
      await page.evaluate(() => document.fonts.ready);
      const root = page.locator(
        daylight ? ".site-frame" : `#lens-shell[data-shell="${lens}"]`,
      );
      const titles = root.locator('[data-part="writing.title"]');
      const seen = [];
      // Back Page attaches only the current spread. Follow internal turns,
      // never the link to the first article at the end of the chapter.
      for (let turns = 0; ; turns++) {
        assert.doesNotMatch(await root.innerHTML(), excluded, lens);
        for (const title of await titles.all()) {
          const slug = await title.getAttribute("data-ref");
          const post = visible.find((item) => item.slug === slug);
          assert.ok(post, `${lens} unexpected title ${slug}`);
          const row = title.locator("xpath=ancestor::li[1]");
          const link = row.locator(`a[href="/writing/${slug}"]`);
          assert.equal(await link.count(), 1, `${lens} ${slug}`);
          assert.ok(await link.isVisible(), `${lens} ${slug}`);
          assert.ok((await link.textContent()).includes(post.title), lens);
          assert.ok(
            await link.evaluate(
              (el) =>
                el.tabIndex >= 0 && !el.closest("[inert], [aria-hidden=true]"),
            ),
            lens,
          );
          seen.push(slug);
        }
        const next = root.locator('[data-prism-turn="next"]:enabled');
        if (!(await next.count())) break;
        assert.ok(turns < 40, `${lens} writing list never ended`);
        const button = await next.elementHandle();
        await button.click();
        await page.waitForFunction((el) => !el.isConnected, button);
      }
      assert.deepEqual(
        seen,
        visible.map(({ slug }) => slug),
        lens,
      );
      assert.deepEqual(errors, [], lens);
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(server.requests.slice(start), [
    "/api/v1/archive",
    "/api/v1/archive",
  ]);
  assert.deepEqual(server.foreign, []);
}
