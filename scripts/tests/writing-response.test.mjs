import assert from "node:assert/strict";
import test from "node:test";
import { fixturePost, serveRuntimeFixture } from "./lib/runtime-fixture.mjs";

test("Prism checks the whole response across the final article lookup", async (t) => {
  const context = Symbol.for("@vercel/request-context");
  const previous = globalThis[context];
  const vercel = process.env.VERCEL;
  t.after(() => {
    if (previous === undefined) delete globalThis[context];
    else globalThis[context] = previous;
    if (vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = vercel;
  });
  const data = new Map();
  const cache = {
    async get(key) {
      return structuredClone(data.get(key) ?? null);
    },
    async set(key, value) {
      data.set(key, structuredClone(value));
    },
    async delete(key) {
      data.delete(key);
    },
  };
  process.env.VERCEL = "1";
  globalThis[context] = { get: () => ({ cache }) };
  const withdrawn = fixturePost("withdrawn", {
    cover_image: "https://covers.invalid/protected.jpg",
  });
  const server = await serveRuntimeFixture({
    posts: [fixturePost("stable"), withdrawn, fixturePost("safe")],
  });
  t.after(() => server.close());
  const api = "/prism/content.json";

  for (const archive of [false, true]) {
    await t.test(archive ? "archive 403" : "sibling 403", async (t) => {
      server.state.denied = undefined;
      server.advance(300_001);
      const initial = await (await server.fetch(api)).json();
      assert.equal(initial.writing.posts[1].cover, withdrawn.cover_image);

      // The runtime hashes keys. Match access receipts from the published
      // archive to pause the selected lookup after the list read its sibling.
      const { receipts } = [...data.values()].findLast((v) => v?.receipts);
      const started = Promise.withResolvers();
      const release = Promise.withResolvers();
      let listed = false;
      const get = cache.get;
      t.mock.method(cache, "get", async (key) => {
        const id = data.get(key)?.id;
        if (server.requests.at(-1) === "/api/v1/posts/stable") {
          if (id === receipts[1]) listed = true;
          if (listed && id === receipts[0]) {
            cache.get.mock.restore();
            started.resolve(true);
            await release.promise;
          }
        }
        return get(key);
      });
      if (archive) server.advance(299_999);
      const pending = server.fetch(api + "?writing=stable");
      try {
        assert.equal(await Promise.race([started.promise, pending]), true);
        server.advance(3);
        server.state.denied = archive
          ? "/api/v1/archive"
          : "/api/v1/posts/withdrawn";
        const peer = await server.fetch(
          archive ? "/writing/" : "/writing/withdrawn",
        );
        assert.equal(peer.status, archive ? 503 : 404);
        assert.equal(server.requests.at(-1), server.state.denied);
      } finally {
        release.resolve();
      }
      const response = await pending;
      assert.equal(response.status, 200);
      const { writing } = await response.json();
      if (archive) {
        assert.equal(writing.status, "unavailable");
        assert.deepEqual(writing.posts, []);
        assert.equal(writing.entry, undefined);
        for (const name of ["cache-control", "vercel-cdn-cache-control"])
          assert.equal(response.headers.get(name), "no-store");
      } else {
        assert.equal(writing.status, "available");
        assert.equal(writing.entry.slug, "stable");
        assert.doesNotMatch(
          JSON.stringify(writing),
          /withdrawn|protected\.jpg/,
        );
        assert.deepEqual(
          writing.posts.map((p) => p.slug),
          ["stable", "safe"],
        );
      }
    });
  }
  assert.deepEqual(server.foreign, []);
});
