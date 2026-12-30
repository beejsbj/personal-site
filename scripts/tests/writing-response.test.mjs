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

  function pauseRead(t, matches) {
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    const get = cache.get;
    t.mock.method(cache, "get", async (key) => {
      if (matches(key)) {
        cache.get.mock.restore();
        started.resolve(true);
        await release.promise;
      }
      return get(key);
    });
    return { started, release };
  }

  function assertNoStore(response) {
    for (const name of ["cache-control", "vercel-cdn-cache-control"])
      assert.equal(response.headers.get(name), "no-store");
  }

  for (const archive of [false, true]) {
    await t.test(archive ? "archive 403" : "sibling 403", async (t) => {
      server.state.denied = undefined;
      server.advance(300_001);
      const initial = await (await server.fetch(api)).json();
      assert.equal(initial.writing.posts[1].cover, withdrawn.cover_image);

      // The runtime hashes keys. Match access receipts from the published
      // archive to pause the selected lookup after the list read its sibling.
      const { receipts } = [...data.values()].findLast((v) => v?.receipts);
      let listed = false;
      const { started, release } = pauseRead(t, (key) => {
        if (server.requests.at(-1) !== "/api/v1/posts/stable") return false;
        const id = data.get(key)?.id;
        if (id === receipts[1]) listed = true;
        return listed && id === receipts[0];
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
        assertNoStore(response);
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

  for (const slug of ["relisted", "expired"]) {
    await t.test(`article ${slug} before serialization`, async (t) => {
      const expired = slug === "expired";
      const path = "/api/v1/posts/" + slug;
      const url = api + "?writing=" + slug;
      const old = fixturePost(slug, {
        body_html: "<p>Withdrawn text</p>",
        cover_image: "https://covers.invalid/private.jpg",
      });
      const fresh = fixturePost(slug, {
        title: "Restored listing",
        body_html: "<p>Updated text</p>",
      });
      server.state.denied = undefined;
      server.state.posts = [old, fixturePost("stable")];
      server.advance(300_001);
      const initial = await (await server.fetch(expired ? url : api)).json();
      assert.equal(initial.writing.posts[0].cover, old.cover_image);
      if (expired) assert.equal(initial.writing.entry.html, old.body_html);

      // Only the revision and the archive proposal are string values.
      const { id } = [...data.values()].findLast((v) => v?.receipts);
      const [revision] = [...data].find(
        ([, value]) => typeof value === "string" && value !== id,
      );
      server.advance(expired ? 3_599_999 : 299_999);
      server.state.outage = expired;
      // Two revision reads bracket the article check. Pause at the start
      // of the combined check, after selecting the fresh or stale body.
      let reads = 0;
      const { started, release } = pauseRead(
        t,
        (key) =>
          key === revision &&
          server.requests.at(-1) === (expired ? "/feed" : path) &&
          ++reads === 3,
      );
      const pending = server.fetch(url);
      try {
        assert.equal(await Promise.race([started.promise, pending]), true);
        server.advance(3);
        server.state.outage = false;
        server.state.posts = [fresh, fixturePost("stable")];
        if (!expired) {
          server.state.denied = "/api/v1/archive";
          assert.equal((await server.fetch("/writing/")).status, 503);
          server.advance(1);
          server.state.denied = path;
          assert.equal((await server.fetch("/writing/")).status, 200);
        }
      } finally {
        release.resolve();
      }
      const response = await pending;
      assert.equal(response.status, 200);
      const { writing } = await response.json();
      assert.doesNotMatch(
        JSON.stringify(writing),
        /Withdrawn text|private\.jpg/,
      );
      if (writing.entryStatus === "unavailable") {
        assert.equal(writing.entry, undefined);
        assertNoStore(response);
      } else if (expired) {
        assert.equal(writing.status, "available");
        assert.equal(writing.entryStatus, "available");
        assert.equal(writing.entry.slug, slug);
        assert.equal(writing.entry.html, fresh.body_html);
        assert.equal(writing.posts[0].title, fresh.title);
      } else {
        assert.equal(writing.entryStatus, "missing");
        assert.equal(writing.entry, undefined);
        assert.ok(!writing.posts.some((post) => post.slug === slug));
        assert.equal(server.requests.at(-1), path);
      }
    });
  }
  for (const failure of ["access", "body age"]) {
    await t.test(
      `article-only ${failure} failure keeps safe siblings`,
      async (t) => {
        const slug = failure === "access" ? "unknown-access" : "old-body";
        const url = api + "?writing=" + slug;
        const selected = fixturePost(slug, {
          body_html: "<p>Private article text</p>",
          cover_image: "https://covers.invalid/private.jpg",
        });
        server.state.denied = undefined;
        server.state.outage = false;
        server.state.posts = [selected, fixturePost("stable")];
        server.advance(300_001);
        const first = await (await server.fetch(url)).json();
        assert.equal(first.writing.entry.html, selected.body_html);
        if (failure === "body age") {
          server.advance(3_599_999);
          assert.equal((await server.fetch("/writing/")).status, 200);
          server.state.outage = true;
        }
        const { receipts } = [...data.values()].findLast((v) => v?.receipts);
        const get = cache.get;
        let siblingReads = 0;
        let intercepted = false;
        t.mock.method(cache, "get", async (key) => {
          const value = await get(key);
          if (value?.id === receipts[1]) siblingReads++;
          // The second list has checked the sibling. Only the final article
          // recheck and the enclosing revision verification remain.
          if (siblingReads === 2 && value?.id === receipts[0]) {
            intercepted = true;
            if (failure === "access") return null;
            server.advance(1);
          }
          return value;
        });
        const response = await server.fetch(url);
        const { writing } = await response.json();
        assert.equal(intercepted, true);
        assert.equal(writing.status, "available");
        assert.equal(writing.entryStatus, "unavailable");
        assert.equal(writing.entry, undefined);
        assert.deepEqual(
          writing.posts.map((post) => post.slug),
          ["stable"],
        );
        assert.doesNotMatch(
          JSON.stringify(writing),
          /Private article text|private\.jpg|unknown-access|old-body/,
        );
        assertNoStore(response);
      },
    );
  }
  assert.deepEqual(server.foreign, []);
});
