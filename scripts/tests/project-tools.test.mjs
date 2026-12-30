import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";

const root = new URL("../../dist/client/", import.meta.url);
const html = (path) => readFileSync(new URL(path, root), "utf8");

for (const [slug, targets] of [
  ["chat-scrobbler", ["https://github.com/beejsbj/chat-scrobbler"]],
  [
    "emotitone",
    [
      "https://emotitone-solfrege.vercel.app",
      "https://github.com/beejsbj/emotitone-solfrege",
    ],
  ],
]) {
  test(`${slug} appears in Projects with a responsive cover and public links`, async () => {
    const route = `projects/${slug}`;
    const link = `href="/${route}"`;
    const cover = `/images/${route}.png`;
    const list = html("projects/index.html");
    assert.ok(list.includes(link));
    assert.ok(list.includes(`${cover}.800.webp 800w`));
    for (const path of ["index.html", "lab/index.html"])
      assert.ok(!html(path).includes(link));

    const page = html(`${route}/index.html`);
    const actions = page.match(
      /<div class="entry-page__links"[^>]*>([\s\S]*?)<\/div>/,
    );
    assert.ok(actions);
    assert.deepEqual(
      [...actions[1].matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
      targets,
    );
    assert.doesNotMatch(page, /<(?:audio|iframe|video)\b/i);
    const media = page
      .match(/<img\b[^>]*>/g)
      ?.find((tag) => tag.includes(`src="${cover}"`));
    assert.ok(media);
    const { width, height } = await sharp(
      new URL(cover.slice(1), root).pathname,
    ).metadata();
    assert.deepEqual([width, height], [1200, 630]);
    assert.ok(media.includes(`width="${width}"`));
    assert.ok(media.includes(`height="${height}"`));
    assert.match(media, /alt="[^"]+"/);
    assert.ok(
      page.includes(`property="og:image" content="https://burooj.dev${cover}"`),
    );
  });
}
