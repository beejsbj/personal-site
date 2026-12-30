import assert from "node:assert/strict";
import test from "node:test";
import { serveRuntimeFixture } from "./lib/runtime-fixture.mjs";
import {
  assertCoverIndex,
  excluded,
  prepareCovers,
  visible,
} from "./lib/writing-covers.mjs";

test("built writing lists keep public HTTPS covers and drop revoked posts on refresh", async (t) => {
  const server = await serveRuntimeFixture();
  t.after(() => server.close());
  await prepareCovers(server);

  const index = await server.fetch("/writing/");
  assert.equal(index.status, 200);
  const html = await index.text();
  for (const { slug } of visible)
    assert.ok(html.includes(`href="/writing/${slug}"`), slug);
  assert.doesNotMatch(html, excluded);

  const response = await server.fetch("/prism/content.json");
  assert.equal(response.status, 200);
  assertCoverIndex((await response.json()).writing);
  assert.deepEqual(server.requests, ["/api/v1/archive", "/api/v1/archive"]);
  assert.deepEqual(server.foreign, []);
});
