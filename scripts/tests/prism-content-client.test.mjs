import assert from "node:assert/strict";
import test from "node:test";
import { kindOf } from "../../src/prism/routes.ts";
import {
  createContentLoader,
  writingChanged,
} from "../../src/prism/content-client.ts";
const payload = (slug) => ({
  site: {},
  pages: {},
  writing: {
    posts: [],
    status: "available",
    ...(slug
      ? { entry: { slug, html: `<p>${slug}</p>` }, entryStatus: "available" }
      : {}),
  },
});

test("lens content cache expires and writing requests force refresh", async () => {
  let now = 0;
  let requests = 0;
  const loader = createContentLoader(
    async () => {
      requests += 1;
      return Response.json(payload());
    },
    () => now,
  );
  await loader.load();
  await loader.load();
  assert.equal(requests, 1);
  now = 60_001;
  await loader.load();
  assert.equal(requests, 2);
  await loader.load(undefined, true);
  assert.equal(requests, 3);
});

test("a stale load answers at once from the cache and refreshes behind", async () => {
  let now = 0;
  let requests = 0;
  let release;
  const loader = createContentLoader(
    async () => {
      requests += 1;
      if (requests > 1) await new Promise((resolve) => (release = resolve));
      return Response.json({ ...payload(), site: { n: requests } });
    },
    () => now,
  );
  await loader.load();
  now = 60_001;
  // Expired: answered from the cache without waiting on the network.
  const quick = await loader.load(undefined, false, true);
  assert.equal(quick.site.n, 1);
  assert.equal(requests, 2);
  release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  // The refresh landed; nothing more was asked for.
  assert.equal((await loader.load()).site.n, 2);
  assert.equal(requests, 2);
});

test("concurrent content requests deduplicate and rejected requests can recover", async () => {
  let requests = 0;
  let broken = true;
  const loader = createContentLoader(async () => {
    requests += 1;
    if (broken) return new Response("", { status: 503 });
    return Response.json(payload());
  });
  await Promise.all([
    assert.rejects(loader.load()),
    assert.rejects(loader.load()),
  ]);
  assert.equal(requests, 1);
  broken = false;
  await Promise.all([loader.load(), loader.load()]);
  assert.equal(requests, 2);
});

function makeFace() {
  const child = {};
  child.frameElement = {
    isConnected: true,
    contentDocument: {},
    contentWindow: child,
  };
  return child;
}

test("only registered same-origin faces share metadata, never writing or mutable objects", async () => {
  const first = makeFace();
  const second = makeFace();
  let now = 0;
  let requests = 0;
  const host = createContentLoader(
    async () => {
      requests++;
      return Response.json(payload("unexpected-body"));
    },
    () => now,
  );
  const local = [];
  const loader = createContentLoader(async (path) => {
    local.push(path);
    return Response.json(payload(path.endsWith("=one") ? "one" : undefined));
  });
  const release = host.shareMetadata([
    first.frameElement,
    null,
    second.frameElement,
  ]);
  const read = (child) => loader.load(undefined, false, false, child);
  const [page, a, b] = await Promise.all([
    host.load(),
    read(first),
    read(second),
  ]);
  assert.equal(requests, 1);
  a.writing.posts.push("edit");
  page.writing.entry = { slug: "private-to-host" };
  assert.deepEqual(b, payload());
  assert.deepEqual(await read(first), payload());
  assert.deepEqual(local, []);
  now = 60_001;
  await read(second);
  assert.equal(requests, 2);

  await loader.load(undefined, true, false, first);
  await loader.load(undefined, true, false, first);
  const article = await loader.load("one", true, false, first);
  assert.equal(article.writing.entry.slug, "one");
  assert.deepEqual(local, [
    "/prism/content.json",
    "/prism/content.json",
    "/prism/content.json?writing=one",
  ]);

  second.frameElement.contentDocument = null;
  const expectLocal = async (child) => {
    const independent = createContentLoader(async () =>
      Response.json({
        ...payload(),
        site: { local: true },
      }),
    );
    const data = await independent.load(undefined, false, false, child);
    assert.equal(data.site.local, true);
  };
  await expectLocal(second);
  await expectLocal(makeFace());
  await expectLocal({ frameElement: first.frameElement });
  await expectLocal({ frameElement: null });
  release();
  await expectLocal(first);
});

test("failed face requests retry and late responses cannot prime a later opening", async () => {
  const first = makeFace();
  const next = makeFace();
  const pending = [];
  const loader = createContentLoader(
    () => new Promise((resolve) => pending.push(resolve)),
  );
  const face = createContentLoader(() => assert.fail("unexpected local fetch"));
  const read = (child) => face.load(undefined, false, false, child);
  const release = loader.shareMetadata([first.frameElement]);
  const failed = Promise.all([
    assert.rejects(read(first)),
    assert.rejects(loader.load()),
  ]);
  assert.equal(pending.length, 1);
  pending[0](new Response("", { status: 503 }));
  await failed;
  const retry = read(first);
  assert.equal(pending.length, 2);
  release();
  const close = loader.shareMetadata([next.frameElement]);
  const opening = read(next);
  assert.equal(pending.length, 3);
  pending[1](Response.json({ ...payload(), site: { old: true } }));
  await retry;
  const entering = loader.load();
  assert.equal(pending.length, 3);
  pending[2](Response.json(payload()));
  assert.deepEqual(await entering, payload());
  assert.deepEqual(await opening, payload());
  close();
});

test("articles are lazy, slug-keyed and never carried into the index", async () => {
  const requests = [];
  const loader = createContentLoader(async (input) => {
    requests.push(input);
    const slug = new URL(input, "https://burooj.dev").searchParams.get(
      "writing",
    );
    return Response.json(payload(slug ?? "accidental-old-body"));
  });
  const first = await loader.load("first");
  const second = await loader.load("second");
  const index = await loader.load();
  assert.equal(first.writing.entry.slug, "first");
  assert.equal(second.writing.entry.slug, "second");
  assert.equal(index.writing.entry, undefined);
  assert.equal(index.writing.entryStatus, undefined);
  assert.deepEqual(requests, [
    "/prism/content.json?writing=first",
    "/prism/content.json?writing=second",
    "/prism/content.json",
  ]);
});

test("a mismatched article response is rejected and not cached", async () => {
  let wrong = true;
  let requests = 0;
  const loader = createContentLoader(async () => {
    requests += 1;
    return Response.json(payload(wrong ? "wrong" : "right"));
  });
  await assert.rejects(loader.load("right"), /did not match/);
  wrong = false;
  assert.equal((await loader.load("right")).writing.entry.slug, "right");
  assert.equal(requests, 2);
});

test("same-URL screens refresh for edits, revocations and outages, not identical data", () => {
  const initial = payload("first");
  assert.equal(writingChanged(initial, structuredClone(initial)), false);
  const edited = structuredClone(initial);
  edited.writing.entry.html = "<p>Edited</p>";
  assert.equal(writingChanged(initial, edited), true);
  const revoked = structuredClone(initial);
  delete revoked.writing.entry;
  revoked.writing.entryStatus = "missing";
  assert.equal(writingChanged(initial, revoked), true);
  const outage = structuredClone(initial);
  delete outage.writing.entry;
  outage.writing.entryStatus = "unavailable";
  outage.writing.status = "unavailable";
  assert.equal(writingChanged(initial, outage), true);
});

test("writing route classification rejects surplus segments and malformed slugs", () => {
  assert.equal(kindOf("/writing").kind, "writing");
  assert.equal(kindOf("/writing/").kind, "writing");
  assert.deepEqual(kindOf("/writing/hello"), {
    kind: "writing-entry",
    slug: "hello",
  });
  assert.deepEqual(kindOf("/writing/hello/"), {
    kind: "writing-entry",
    slug: "hello",
  });
  for (const path of [
    "/writing/hello/extra",
    "/writing//hello",
    "/writing/hello//",
    "/writing/..",
    "/writing/hello%2Fextra",
    `/writing/${"x".repeat(201)}`,
  ])
    assert.equal(kindOf(path).kind, "other", path);
});

test("the resume is classified under About, and nowhere else", () => {
  assert.equal(kindOf("/about").kind, "about");
  assert.equal(kindOf("/about/").kind, "about");
  assert.equal(kindOf("/about/resume").kind, "resume");
  assert.equal(kindOf("/about/resume/").kind, "resume");
  assert.equal(kindOf("/about/elsewhere").kind, "other");
  for (const path of [
    "/about/resume/extra",
    "/about/resume/extra/",
    "/about/resume//",
    "/about//resume",
  ])
    assert.equal(kindOf(path).kind, "other", path);
  assert.equal(kindOf("/resume").kind, "other");
});
