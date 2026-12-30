import assert from "node:assert/strict";

export async function checkStageControls(t, browser, base) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // Hold two documents past the four-second fallback. Only the front face
  // should animate when both documents arrive after the first turn.
  const { promise, resolve } = Promise.withResolvers();
  await page.route(
    (url) => url.searchParams.has("prism-face"),
    async (route) => {
      const id = new URL(route.request().url()).searchParams.get("prism-face");
      if (id === "calling-card" || id === "cut-paper") await promise;
      await route.fulfill({
        contentType: "text/html",
        body: `<html ${id === "calling-card" ? "data-prism-idle" : ""}><body>${id}</body></html>`,
      });
    },
  );
  await page.goto(`${base}/?lens=daylight&prism=open`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForSelector(".prism-enter:focus");

  const focus = async (key, selector) => {
    await page.keyboard.press(key);
    assert.ok(await page.locator(selector + ":focus").count(), selector);
  };
  const tap = async (id, expected) => {
    const face = page.locator(`.prism-face[data-face="${id}"]`);
    await face.dispatchEvent("pointerdown");
    await face.dispatchEvent("pointerup");
    assert.equal(
      await page.locator(".prism-face.is-front").getAttribute("data-face"),
      expected,
    );
    await page.waitForFunction(
      () => !document.querySelector(".prism-body").getAnimations().length,
    );
  };

  await focus("Tab", '[data-go="1"]');
  await focus("Shift+Tab", ".prism-enter");
  await tap("hion", "daylight");
  await tap("calling-card", "calling-card");
  resolve();
  await page.waitForLoadState("load");
  for (const id of ["calling-card", "cut-paper"]) {
    const frame = page.frameLocator(`[data-face="${id}"] iframe`);
    assert.equal(await frame.locator("body").textContent(), id);
    assert.equal(
      await frame.locator("html[data-prism-idle]").count(),
      id === "cut-paper" ? 1 : 0,
    );
  }

  for (const id of ["cut-paper", "back-page", "hion"]) await tap(id, id);
  await focus("Tab", '[data-go="-1"]');
  await tap("back-page", "back-page");
  assert.deepEqual(errors, []);
}
