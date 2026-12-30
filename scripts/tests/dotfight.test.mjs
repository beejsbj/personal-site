import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";

test("Dotfight credits its creator and keeps the original game and project links distinct", async () => {
  const root = new URL("../../dist/client/", import.meta.url);
  const html = (path) => readFileSync(new URL(path, root), "utf8");
  assert.match(html("projects/index.html"), /href="\/projects\/dotfight"/);
  assert.doesNotMatch(html("index.html"), /href="\/projects\/dotfight"/);
  const page = html("projects/dotfight/index.html");
  assert.match(page, /Dawood invented at school/);
  for (const target of [
    "https://dotfight.vercel.app",
    "https://dotfight.vercel.app/rules",
    "https://github.com/beejsbj/dotfight",
  ])
    assert.ok(page.includes(`href="${target}"`));

  const images = [
    ...page.matchAll(
      /<img [^>]*src="(\/images\/projects\/dotfight\/[^"]+)"[^>]*>/g,
    ),
  ];
  assert.equal(images.length, 4);
  assert.equal(new Set(images.map(([, src]) => src)).size, 4);
  for (const [tag, src] of images) {
    const { width, height } = await sharp(
      new URL(src.slice(1), root).pathname,
    ).metadata();
    assert.ok(tag.includes(`width="${width}"`));
    assert.ok(tag.includes(`height="${height}"`));
    assert.match(tag, /alt="[^"]+"/);
  }
  assert.match(html("images/projects/dotfight/LICENSE"), /MIT License/);
});
