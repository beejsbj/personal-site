import assert from "node:assert/strict";
import test from "node:test";
import { fixturePost, serveRuntimeFixture } from "./lib/runtime-fixture.mjs";

test("a later archive denial suppresses the article already fetched for the same Prism response", async (t) => {
  const first = fixturePost("changed");
  const stable = fixturePost("stable");
  const server = await serveRuntimeFixture({ posts: [first, stable] });
  t.after(() => server.close());
  const api = "/prism/content.json";
  assert.equal(
    (await (await server.fetch(api)).json()).writing.posts.length,
    2,
  );
  server.advance(299_999);
  server.state.posts = [
    {
      ...first,
      toJSON() {
        if (server.requests.at(-1) === "/api/v1/posts/changed") {
          server.advance(3);
          server.state.posts = [{ ...first, audience: "only_paid" }, stable];
        }
        return first;
      },
    },
    stable,
  ];
  const { writing } = await (
    await server.fetch(api + "?writing=changed")
  ).json();
  assert.equal(writing.entryStatus, "missing");
  assert.equal(writing.entry, undefined);
  assert.deepEqual(
    writing.posts.map((p) => p.slug),
    ["stable"],
  );
  assert.deepEqual(server.requests, [
    "/api/v1/archive",
    "/api/v1/posts/changed",
    "/api/v1/archive",
  ]);
  assert.deepEqual(server.foreign, []);
});
