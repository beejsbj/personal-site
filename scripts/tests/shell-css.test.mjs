import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync } from "node:zlib";

test("cold Daylight keeps full shell rules out of the critical CSS", () => {
  const client = new URL("../../dist/client/", import.meta.url);
  const html = readFileSync(new URL("index.html", client), "utf8");
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(
    ([, text]) => text,
  );
  for (const [link] of html.matchAll(/<link\b[^>]*>/g)) {
    if (!link.includes('rel="stylesheet"')) continue;
    const href = link.match(/href="([^"]+)"/)[1];
    css.push(readFileSync(new URL(href.replace(/^\//, ""), client), "utf8"));
  }
  assert.ok(css.length > 0);
  for (const text of css) {
    assert.doesNotMatch(text, /--(?:cc-red|bp-paper|hion-black|cp-ink):/);
  }
  const bytes = css.reduce((n, text) => n + gzipSync(text).length, 0);
  assert.ok(bytes < 35 * 1024, `Daylight loaded ${bytes} gzip bytes of CSS`);
});
