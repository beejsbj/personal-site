import assert from "node:assert/strict";

export async function checkBookMotion(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const book = page.locator(".bp-book");
  const leaf = page.locator(".bp-leaf");
  const next = page.locator('button[data-prism-turn="next"]');
  const ready = async () => {
    await page.waitForFunction(
      () =>
        document.querySelector("#bp-main .bp-page") &&
        !document
          .querySelector(".bp-book")
          .getAnimations()
          .some((a) => a.playState === "running") &&
        !document.querySelector(
          '.bp-leaf, .bp-cast, .bp-book[data-closed], .bp-corners[data-state="turning"], .bp-page[data-fresh]',
        ),
    );
    assert.equal(await book.evaluate((el) => el.style.transform), "");
  };
  const motion = async (enabled) => {
    await page.emulateMedia({
      reducedMotion: enabled ? "no-preference" : "reduce",
    });
    await page.locator(".bp-motes").waitFor({
      state: enabled ? "attached" : "detached",
    });
    await ready();
  };
  const quiet = async () => {
    const running = await page.locator(".bp-desk").evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter((a) => ["running", "paused"].includes(a.playState))
        .map(
          (a) =>
            a.effect.target.getAttribute("class") +
            " " +
            (a.transitionProperty ?? a.animationName ?? "script"),
        ),
    );
    assert.deepEqual(running, []);
    assert.equal(
      await page
        .locator(".bp-life[data-boil], .bp-life-aim, .bp-scribble")
        .count(),
      0,
    );
  };

  // Stop the cover as the book arrives, then interrupt a change of book.
  await page.goto(base + "/?lens=back-page", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".bp-book[data-closed]");
  await motion(false);
  await quiet();
  await motion(true);
  await page.locator('.bp-shelf a[href="/about"]').click();
  await leaf.first().waitFor({ state: "attached" });
  await motion(false);
  await page.waitForSelector('.bp-shelf a[href="/about"][aria-current]');
  await ready();
  await quiet();

  // A paused drag rolls back when motion stops. Its eventual pointerup
  // must not advance the page, and the next keyboard turn must still work.
  await page.goto(base + "/about/resume?lens=back-page");
  await next.waitFor();
  const first = await page.locator("#bp-main .bp-page").first().elementHandle();
  const open = () => first.evaluate((el) => el.isConnected);
  const touch = (type, x) =>
    page.locator("#bp-main").dispatchEvent(type, {
      pointerType: "touch",
      pointerId: 12,
      clientX: x,
      clientY: 400,
    });
  await motion(true);
  await touch("pointerdown", 1050);
  await touch("pointermove", 500);
  await leaf.first().waitFor({ state: "attached" });
  await motion(false);
  await touch("pointerup", 500);
  assert.ok(await open());
  await quiet();
  await touch("pointerdown", 1050);
  await touch("pointermove", 500);
  await touch("pointercancel", 500);
  assert.ok(await open());
  await page.keyboard.press("PageDown");
  await page.waitForFunction((el) => !el.isConnected, first);
  await quiet();

  // A committed turn finishes instead, preserving the reader's page.
  await motion(true);
  await page.keyboard.press("PageUp");
  await leaf.first().waitFor({ state: "attached" });
  await motion(false);
  assert.ok(await open());
  await quiet();

  // Opting back in restarts one set of decorations, with no replay.
  await motion(true);
  await page.waitForSelector(".bp-life[data-boil]", { state: "attached" });
  assert.equal(await page.locator(".bp-motes").count(), 1);
  assert.equal(await page.locator(".bp-life-defs").count(), 1);
  const soldier = page
    .locator('.bp-man[data-side="blue"] .bp-man__hit')
    .first();
  await soldier.dispatchEvent("pointerdown", { pointerId: 1, clientX: 300 });
  await soldier.dispatchEvent("pointermove", { pointerId: 1, clientX: 240 });
  await page.waitForSelector(".bp-life-aim", { state: "attached" });
  await motion(false);
  await page.locator(".bp-desk").dispatchEvent("pointerup", { pointerId: 1 });
  await quiet();
  assert.ok(await open());
  // An ink drawing can outlive its spread. Hold the real map effects so
  // this also exercises a slow return, after the original duration.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(base + "/projects?lens=back-page");
  const map = page.locator("#bp-main .bp-map");
  const projects = page.locator('#bp-main .bp-page[data-kind="projects"]');
  // The roster can span pages. Only a within-chapter turn has a next
  // button. PageDown at the chapter boundary would open a project.
  const findMap = async () => {
    for (let turns = 0; ; turns++) {
      await ready();
      assert.equal(new URL(page.url()).pathname, "/projects");
      if (await map.isVisible()) return;
      assert.ok(turns < 40, "Projects page turns did not reach the map");
      assert.ok(await next.isVisible(), "Projects ended without a map");
      const previous = await projects.first().elementHandle();
      await page.keyboard.press("PageDown");
      await page.waitForFunction((el) => !el.isConnected, previous);
    }
  };
  await findMap();
  const held = await map.evaluate((el) => {
    const ink = el.getAnimations({ subtree: true });
    for (const effect of ink) effect.pause();
    return ink.length;
  });
  assert.ok(held > 0);
  await page.keyboard.press("PageUp");
  await map.waitFor({ state: "detached" });
  await ready();
  await motion(false);
  await page.keyboard.press("PageDown");
  await map.waitFor();
  await ready();
  await quiet();
  // A turn held during a route change must not revive the old chapter.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + "/about/resume?lens=back-page");
  await motion(true);
  await touch("pointerdown", 1020);
  await touch("pointermove", 640);
  await leaf.first().waitFor({ state: "attached" });
  await page.locator('.bp-shelf a[href="/projects"]').click();
  await page.waitForSelector('.bp-shelf a[href="/projects"][aria-current]');
  await projects.first().waitFor();
  await motion(false);
  // Verify the original Projects spread before looking for a later map.
  const spread = await projects.elementHandles();
  assert.equal(spread.length, 2);
  await touch("pointerup", 640);
  await ready();
  assert.ok(
    await page.evaluate((before) => {
      const after = document.querySelectorAll("#bp-main .bp-page");
      return (
        before.length === after.length &&
        before.every((el, i) => el === after[i])
      );
    }, spread),
    "Late pointerup replaced the Projects spread",
  );
  await findMap();
  assert.ok(await map.isVisible());

  // Resizing the book also replaces the page set.
  await page.goto(base + "/about/resume?lens=back-page");
  await motion(true);
  const wide = await page.locator("#bp-main .bp-page").first().elementHandle();
  await touch("pointerdown", 1020);
  await touch("pointermove", 640);
  await leaf.first().waitFor({ state: "attached" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector('.bp-book[data-mode="single"]');
  await motion(false);
  assert.equal(await wide.evaluate((el) => el.isConnected), false);
  await quiet();
  assert.deepEqual(errors, []);
}
