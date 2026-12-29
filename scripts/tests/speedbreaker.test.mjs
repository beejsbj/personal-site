import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";

test("Speedbreaker is listed with the upstream release, cover and three screens", async () => {
  const projects = new URL("../../dist/client/projects/", import.meta.url);
  const list = readFileSync(new URL("index.html", projects), "utf8");
  assert.ok(list.includes('href="/projects/speedbreaker"'));
  const page = readFileSync(
    new URL("speedbreaker/index.html", projects),
    "utf8",
  );
  assert.match(page, /After the first eight seconds you can leave/);
  assert.match(page, /Continue unlocks when the full breath ends/);
  for (const path of ["", "/releases/latest"]) {
    assert.ok(
      page.includes(`href="https://github.com/beejsbj/speedbreaker${path}"`),
    );
  }
  const images = [
    ...page.matchAll(/<img [^>]*src="(\/images\/speedbreaker\/[^"]+)"[^>]*>/g),
  ];
  assert.equal(images.length, 4);
  assert.equal(new Set(images.map(([, src]) => src)).size, 4);
  for (const [tag, src] of images) {
    const { width, height } = await sharp(
      new URL(`..${src}`, projects).pathname,
    ).metadata();
    assert.ok(tag.includes(`width="${width}"`));
    assert.ok(tag.includes(`height="${height}"`));
    assert.match(tag, /alt="[^"]+"/);
  }
});
