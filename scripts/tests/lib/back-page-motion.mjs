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
  const soldier = page.locator('.bp-man[data-side="blue"] .bp-man__hit').first();
  await soldier.dispatchEvent("pointerdown", { pointerId: 1, clientX: 300 });
  await soldier.dispatchEvent("pointermove", { pointerId: 1, clientX: 240 });
  await page.waitForSelector(".bp-life-aim", { state: "attached" });
  await motion(false);
  await page.locator(".bp-desk").dispatchEvent("pointerup", { pointerId: 1 });
  await quiet();
  assert.ok(await open());
  assert.deepEqual(errors, []);
}
