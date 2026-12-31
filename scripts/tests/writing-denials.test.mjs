import assert from "node:assert/strict";
import test from "node:test";
import { fixturePost, serveRuntimeFixture } from "./lib/runtime-fixture.mjs";

test("an article denial removes the cover and summary from the same JSON response, lists and sitemap", async (t) => {
  const changed = fixturePost("withdrawn", {
    cover_image: "https://covers.invalid/restricted.svg",
  });
  const stable = fixturePost("stable");
  const removed = fixturePost("deleted");
  const server = await serveRuntimeFixture({
    posts: [changed, removed, stable],
  });
  t.after(() => server.close());
  const api = "/prism/content.json";
  const first = await (await server.fetch(api)).json();
  assert.equal(
    first.writing.posts.find((p) => p.slug === changed.slug).cover,
    changed.cover_image,
  );

  server.state.posts = [{ ...changed, audience: "only_paid" }, stable];
  const article = await server.fetch("/writing/deleted");
  assert.equal(article.status, 404);
  assert.doesNotMatch(await article.text(), /Full native body/);
  const denied = await (await server.fetch(api + "?writing=withdrawn")).json();
  assert.equal(denied.writing.entryStatus, "missing");
  assert.equal(denied.writing.entry, undefined);
  const excluded =
    /withdrawn|\/writing\/deleted|restricted\.svg|Full native body/;
  assert.doesNotMatch(JSON.stringify(denied.writing), excluded);
  for (const path of [api, "/writing/", "/writing/sitemap.xml"]) {
    const response = await server.fetch(path);
    assert.equal(response.status, 200, path);
    const text = await response.text();
    assert.match(text, /\/writing\/stable/);
    assert.doesNotMatch(text, excluded, path);
  }
  assert.deepEqual(server.requests, [
    "/api/v1/archive",
    "/api/v1/posts/deleted",
    "/api/v1/posts/withdrawn",
  ]);
  assert.deepEqual(server.foreign, []);
});
