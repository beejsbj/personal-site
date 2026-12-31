import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
import {
  createSubstackSource,
  ContentUnavailable,
  parseFeed,
} from "../../src/lib/content/substack.mjs";
import { sanitizeSubstackHtml } from "../../src/lib/content/substack-html.mjs";

const origin = "https://buroojs.substack.com";
const post = (slug = "hello", extra = {}) => ({
  slug,
  title: `Title ${slug}`,
  post_date: "2025-01-01T00:00:00.000Z",
  canonical_url: `${origin}/p/${slug}`,
  audience: "everyone",
  is_published: true,
  body_html: "<p>Hello world.</p>",
  ...extra,
});
const rss = (slug = "hello", body = "<p>Public feed content.</p>") =>
  `<rss><channel><item><title><![CDATA[Title ${slug}]]></title><link>${origin}/p/${slug}</link><pubDate>Wed, 01 Jan 2025 00:00:00 GMT</pubDate><content:encoded><![CDATA[${body}]]></content:encoded></item></channel></rss>`;
function recentFeed(...slugs) {
  return slugs
    .map((slug) => rss(slug))
    .join("")
    .replaceAll("</channel></rss><rss><channel>", "");
}
function fixture({
  shared = new Map(),
  cacheFailure = false,
  expire = false,
} = {}) {
  const deadlines = new Map();
  let time = 0;
  const requests = [];
  let routes = (url) =>
    url.pathname === "/api/v1/archive"
      ? [post()]
      : url.pathname === "/feed"
        ? rss()
        : post();
  const cache = {
    async get(key) {
      if (cacheFailure) throw new Error("cache offline");
      if (deadlines.get(key) <= time) return undefined;
      return shared.get(key);
    },
    async set(key, value, { ttl } = {}) {
      if (cacheFailure) throw new Error("cache offline");
      if (expire) deadlines.set(key, time + (ttl ?? Infinity) * 1000);
      shared.set(key, structuredClone(value));
    },
    async delete(key) {
      if (cacheFailure) throw new Error("cache offline");
      shared.delete(key);
    },
  };
  const config = {
    origin,
    cache,
    now: () => time,
    fetcher: async (url) => {
      requests.push(url.href);
      const result = await routes(url);
      if (result instanceof Error) throw result;
      if (typeof result === "number")
        return new Response("", { status: result });
      return new Response(
        typeof result === "string" ? result : JSON.stringify(result),
      );
    },
  };
  return {
    source: createSubstackSource(config),
    fresh: () => createSubstackSource(config),
    requests,
    shared,
    cache,
    advance: (ms) => {
      time += ms;
    },
    routes: (next) => {
      routes = next;
    },
  };
}

test("writing uses runtime routes and no article-commit machinery", () => {
  assert.equal(existsSync(".github/workflows/sync-writing.yml"), false);
  assert.equal(existsSync("scripts/sync-substack.mjs"), false);
  assert.equal(existsSync("src/content/writing"), false);
  const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(packageJson.scripts["sync:writing"], undefined);
  assert.ok(
    packageJson.dependencies.parse5,
    "sanitiser must ship in the runtime",
  );
  for (const file of [
    "src/pages/writing/index.astro",
    "src/pages/writing/[slug].astro",
    "src/pages/writing/sitemap.xml.ts",
  ]) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /export const prerender = false/);
    assert.doesNotMatch(source, /getStaticPaths/);
  }
  assert.match(
    readFileSync("dist/client/sitemap-index.xml", "utf8"),
    /https:\/\/burooj\.dev\/writing\/sitemap\.xml/,
  );
});

test("archive is paginated, deduplicated, newest first, and public-only", async () => {
  const f = fixture();
  const first = Array.from({ length: 12 }, (_, i) => post(`post-${i}`));
  f.routes((url) =>
    !url.searchParams.has("offset")
      ? first
      : [
          post("new", {
            post_date: "2026-01-01",
            description: "<b>Description</b>",
          }),
          post("post-0"),
          post("paid", { audience: "only_paid" }),
          post("draft", { is_published: false }),
        ],
  );
  const posts = await f.source.getPosts();
  assert.equal(posts.length, 13);
  assert.equal(posts[0].slug, "new");
  assert.equal(posts[0].data.description, "Description");
  assert.equal(f.requests.length, 2);
  assert.match(f.requests[1], /offset=12/);
});

test("repeated full archive pages terminate instead of exhausting function time", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? Array.from({ length: 12 }, (_, i) => post(`post-${i}`))
      : 500,
  );
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  assert.deepEqual(
    f.requests.map((href) => {
      const url = new URL(href);
      return [url.pathname, url.searchParams.get("offset")];
    }),
    [
      ["/api/v1/archive", null],
      ["/api/v1/archive", "12"],
    ],
  );
});

test("cursor pagination follows short pages, escapes tokens and respects exclusions", async () => {
  const f = fixture();
  const token = "+/=&?ü";
  f.routes((url) => {
    assert.equal(url.searchParams.has("offset"), false);
    assert.equal(url.searchParams.get("limit"), "12");
    if (!url.searchParams.has("cursor"))
      return {
        posts: [
          post("first"),
          post("changed"),
          post("paid", { audience: "only_paid" }),
        ],
        nextCursor: token,
      };
    assert.equal(url.searchParams.get("cursor"), token);
    return {
      posts: [
        post("last"),
        post("first"),
        post("changed", { is_published: false }),
        post("paid"),
      ],
      nextCursor: null,
    };
  });
  assert.deepEqual(
    (await f.source.getPosts()).map((p) => p.slug),
    ["first", "last"],
  );
  assert.equal(await f.source.getPost("changed"), null);
  assert.equal(await f.source.getPost("paid"), null);
  assert.equal(f.requests.length, 2);
});

test("bad continuations never replace the complete archive or grant access via RSS", async () => {
  for (const continuation of [
    { posts: [post("second")], nextCursor: "again" },
    { posts: [post("first")], nextCursor: "different" },
    { posts: [], nextCursor: "different" },
    { posts: [post("second")], nextCursor: {} },
    { posts: [post("second")] },
    [post("second")],
    503,
    403,
  ]) {
    const f = fixture();
    await f.source.getPosts();
    f.advance(300001);
    f.routes((url) =>
      url.pathname === "/feed"
        ? recentFeed("recent", "hello")
        : url.searchParams.has("cursor")
          ? continuation
          : { posts: [post("first")], nextCursor: "again" },
    );
    if (continuation === 403) {
      await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
      assert.equal(f.requests.length, 3);
    } else {
      assert.deepEqual(
        (await f.source.getArchive()).map((p) => p.slug),
        ["hello"],
      );
      f.advance(3600001);
      await assert.rejects(f.source.getArchive(), ContentUnavailable);
      assert.deepEqual(
        (await f.source.getPosts()).map((p) => p.slug),
        ["hello"],
        "Only the continuously listed post is eligible during an outage",
      );
      await assert.rejects(f.source.getArchive(), ContentUnavailable);
    }
  }
});

test("observed exclusions survive archive-only refreshes and broken continuations", async () => {
  for (const mode of [
    "overlap",
    "failure",
    "paid",
    "deleted",
    "denied",
    "mixed",
  ]) {
    const f = fixture();
    await f.source.getPost("hello");
    f.advance(300001);
    const privatePost = post("hello", { audience: "only_paid" });
    f.routes((url) => {
      if (url.pathname !== "/api/v1/archive") return 503;
      if (mode === "paid") return { posts: [privatePost], nextCursor: null };
      if (mode === "deleted") return { posts: [], nextCursor: null };
      if (!url.searchParams.has("cursor"))
        return {
          posts: [mode === "failure" ? privatePost : post()],
          nextCursor: "next",
        };
      if (mode === "mixed") return [privatePost];
      return mode === "overlap"
        ? { posts: [privatePost], nextCursor: null }
        : mode === "denied"
          ? 403
          : 503;
    });
    if (mode === "denied")
      await assert.rejects(f.source.getArchive(), ContentUnavailable);
    else assert.deepEqual(await f.source.getArchive(), [], mode);
    f.advance(300001);
    f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
    for (const source of [f.source, f.fresh()]) {
      if (mode === "denied")
        await assert.rejects(source.getPosts(), ContentUnavailable);
      else assert.deepEqual(await source.getPosts(), [], mode);
      await assert.rejects(source.getPost("hello"), ContentUnavailable);
    }
    f.advance(3600001);
    await assert.rejects(f.source.getPosts(), ContentUnavailable);
  }
});

test("malformed archive records cannot mask explicit revocations", async () => {
  for (const posts of [
    [{ slug: "hello", is_published: false }],
    [post(), post("hello", { is_published: "false" })],
    [null, post("hello", { audience: "only_paid" })],
    [
      post("missing-title", { title: null }),
      post("hello", { is_published: false }),
    ],
  ]) {
    const f = fixture();
    await f.source.getPost("hello");
    f.advance(300001);
    f.routes(() => ({ posts, nextCursor: null }));
    assert.deepEqual(await f.source.getArchive(), []);
    f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
    for (const source of [f.source, f.fresh()]) {
      assert.deepEqual(await source.getArchive(), []);
      await assert.rejects(source.getPost("hello"), ContentUnavailable);
    }
  }
});

test("body is fetched lazily and sanitised into the shared entry contract", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post(), post("other")]
      : post("hello", {
          body_html: `<h1>Heading</h1><p>Hello <a href="${origin}/p/other?utm_source=sub#part">other</a><a href="${origin}/p/absent">absent</a></p><script>alert(1)</script><img src="https://substackcdn.com/p.png" onerror="bad()">`,
        }),
  );
  const posts = await f.source.getPosts();
  assert.equal(f.requests.length, 1);
  assert.equal(posts[0].body, undefined);
  const full = await f.source.getPost("hello");
  assert.equal(f.requests.length, 2);
  assert.equal(full.id, "hello");
  assert.equal(full.data.canonical, `${origin}/p/hello`);
  assert.match(full.body, /<h2>Heading<\/h2>/);
  assert.match(full.body, /href="\/writing\/other#ss-part"/);
  assert.match(full.body, /href="https:\/\/buroojs\.substack\.com\/p\/absent"/);
  assert.doesNotMatch(full.body, /script|onerror|utm_source/);
});

test("warm and cross-instance caches deduplicate requests and revalidate edits", async () => {
  const f = fixture();
  const [a, b] = await Promise.all([
    f.source.getPost("hello"),
    f.source.getPost("hello"),
  ]);
  assert.deepEqual(a, b);
  assert.equal(f.requests.length, 2);
  assert.deepEqual(await f.fresh().getPost("hello"), a);
  assert.equal(f.requests.length, 2);
  f.advance(300_001);
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post(), post("new")]
      : post("hello", { title: "Edited", body_html: "<p>Updated.</p>" }),
  );
  assert.equal((await f.source.getPost("hello")).data.title, "Edited");
  assert.match((await f.source.getPost("hello")).body, /Updated/);
  assert.ok((await f.source.getPosts()).some((p) => p.slug === "new"));
  assert.equal(f.requests.length, 4);
});

test("last-known-good content survives a transient outage but expires from its original timestamp", async () => {
  const f = fixture();
  const initial = await f.source.getPost("hello");
  f.advance(300_001);
  f.routes(() => 500);
  assert.deepEqual(await f.fresh().getPost("hello"), initial);
  f.advance(3_300_000);
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
});

test("known paid, unpublished, deleted and missing posts do not reveal old bodies", async () => {
  for (const result of [
    post("hello", { audience: "only_paid" }),
    post("hello", { is_published: false }),
    404,
    410,
    401,
    403,
  ]) {
    const f = fixture();
    await f.source.getPost("hello");
    f.advance(300_001);
    f.routes((url) =>
      url.pathname === "/api/v1/archive"
        ? [post()]
        : url.pathname === "/feed"
          ? rss()
          : result,
    );
    assert.equal(await f.source.getPost("hello"), null);
    f.routes(() => 500);
    assert.equal(
      await f
        .fresh()
        .getPost("hello")
        .catch(() => null),
      null,
    );
  }
  const f = fixture();
  await f.source.getPost("hello");
  f.advance(300_001);
  f.routes(() => []);
  assert.equal(await f.source.getPost("hello"), null);
  assert.equal(await f.source.getPost("unknown"), null);
});

test("failed shared-cache invalidation cannot resurrect a revoked warm body", async () => {
  const f = fixture();
  await f.source.getPost("hello");
  f.advance(300_001);
  const oldSet = f.cache.set;
  f.cache.set = async (key, value, options) => {
    if (value.tombstone) throw new Error("set failed");
    return oldSet(key, value, options);
  };
  f.cache.delete = async () => {
    throw new Error("delete failed");
  };
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : 404));
  assert.equal(await f.source.getPost("hello"), null);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : 500));
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
});

test("an unavailable access cache cannot authorize cached bytes", async () => {
  const f = fixture({ cacheFailure: true });
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
  f.advance(300_001);
  f.routes(() => 500);
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
  await assert.rejects(f.source.getArchive(), ContentUnavailable);
});

test("cold outages are explicit and malformed archive does not poison known-good data", async () => {
  const f = fixture();
  f.routes(() => 500);
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : post()));
  await f.source.getPost("hello");
  f.advance(300_001);
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? { surprise: "not an array" } : 500,
  );
  assert.equal((await f.source.getPosts()).length, 1);
});

test("RSS only confirms listed metadata and never bypasses an API denial", async () => {
  const f = fixture();
  assert.equal((await f.source.getArchive()).length, 1);
  f.advance(3_600_001);
  const old = rss().replace(
    "<pubDate>",
    "<description>Old summary</description><pubDate>",
  );
  f.routes((url) => (url.pathname === "/feed" ? old : 500));
  const [summary] = await f.source.getPosts();
  assert.equal(summary.slug, "hello");
  assert.equal(summary.data.description, "");
  assert.equal(summary.body, undefined);
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
  const denied = fixture();
  denied.routes((url) => (url.pathname === "/feed" ? rss() : 403));
  await assert.rejects(denied.source.getPosts(), ContentUnavailable);
  assert.equal(denied.requests.length, 1);
});

test("RSS matches the exact UTC second, never a nearby second or changed title", async () => {
  const f = fixture();
  const date = "2025-01-01T00:00:00.718Z";
  f.routes(() => [
    post("hello", { post_date: date }),
    post("earlier", { post_date: "2024-12-31T23:59:59.999Z" }),
    post("later", { post_date: "2025-01-01T00:00:01.000Z" }),
    post("renamed", { post_date: date, title: "Replacement" }),
  ]);
  await f.source.getArchive();
  f.advance(3_600_001);
  f.routes((url) =>
    url.pathname === "/feed"
      ? recentFeed("hello", "earlier", "later", "renamed")
      : 503,
  );
  const reader = f.fresh();
  const posts = await reader.getPosts();
  assert.deepEqual(
    posts.map((p) => p.slug),
    ["hello"],
  );
  assert.equal(posts[0].body, undefined);
  await assert.rejects(reader.getArchive(), ContentUnavailable);
  await assert.rejects(reader.getPost("hello"), ContentUnavailable);
});

test("fresh RSS cannot keep an unrefreshed archive history alive for 24 hours", async () => {
  const f = fixture();
  await f.source.getArchive();
  f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
  f.advance(24 * 3_600_000 - 1);
  assert.equal((await f.source.getPosts())[0].slug, "hello");
  f.advance(1);
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  await assert.rejects(f.fresh().getPosts(), ContentUnavailable);
});

test("a confirmed article 404 needs no per-attempt settlement marker", async () => {
  const f = fixture();
  await f.source.getArchive();
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/api/v1/posts/unknown" ? 404 : 503));
  assert.equal(await f.source.getPost("unknown"), null);
  const keys = [...f.shared.keys()];
  assert.equal(
    keys.some((k) => k.includes(":settled:")),
    false,
  );
  assert.equal(await f.fresh().getPost("unknown"), null);
  assert.deepEqual([...f.shared.keys()].sort(), keys.sort());
});

test("unsafe slugs never trigger upstream requests and canonical source stays fixed", async () => {
  const f = fixture();
  for (const slug of ["../secrets", "x?admin=1", "x/#bad", "", "x".repeat(201)])
    assert.equal(await f.source.getPost(slug), null);
  assert.equal(f.requests.length, 0);
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post()]
      : post("hello", { canonical_url: "https://evil.example/p/hello" }),
  );
  assert.equal(
    (await f.source.getPost("hello")).data.canonical,
    `${origin}/p/hello`,
  );
});

test("metadata-only RSS omits article HTML and descriptions", () => {
  const xml = rss().replace(
    "</item>",
    "<description>Summary</description></item>",
  );
  const [full] = parseFeed(xml, origin);
  assert.ok(full.body);
  assert.equal(full.data.description, "Summary");
  const [metadata] = parseFeed(xml, origin, { metadataOnly: true });
  assert.equal(Object.hasOwn(metadata, "body"), false);
  assert.deepEqual(metadata.data, { ...full.data, description: "" });
});

test("RSS ignores off-origin and malformed entries and sanitises public bytes", () => {
  assert.equal(
    parseFeed(rss().replaceAll(origin, "https://evil.example"), origin).length,
    0,
  );
  assert.throws(
    () => parseFeed("<html>blocked</html>", origin),
    ContentUnavailable,
  );
  assert.doesNotMatch(
    parseFeed(rss("hello", "<p>Hello</p><script>bad</script>"), origin)[0].body,
    /script|bad/,
  );
});

test("/blog still lands on /writing", () => {
  const { redirects } = JSON.parse(readFileSync("vercel.json", "utf8"));
  const blog = redirects.filter(
    (r) =>
      r.source === "/blog" ||
      r.has?.some((h) => h.key === "page" && h.value === "blog"),
  );
  assert.equal(blog.length, 2);
  for (const redirect of blog) assert.equal(redirect.destination, "/writing");
});

test("the sanitiser strips Substack chrome and keeps the writing", () => {
  const hostile = `
    <p>Hello <strong>world</strong> and <a href="javascript:alert(1)">a bad link</a>
      <a href="https://example.com/x?utm_source=sub&amp;keep=1">a good one</a></p>
    <script>alert(1)</script>
    <iframe src="https://evil.example/frame"></iframe>
    <iframe src="https://www.youtube.com/embed/abc123"></iframe>
    <div class="subscription-widget-wrap-editor"><form><input type="email"><button>Subscribe</button></form></div>
    <div class="captioned-image-container"><figure>
      <a class="image-link image2" href="https://substackcdn.com/full.png"><div class="image2-inset"><picture>
        <source srcset="https://substackcdn.com/a.webp 424w">
        <img src="https://substackcdn.com/a.png" srcset="https://substackcdn.com/a.png 424w" width="1456" height="814.5" alt="shot" onerror="alert(1)" data-attrs="{}">
      </picture><div class="pencraft"><button class="buttonBase"><svg><path d="M0"/></svg></button></div></div></a>
      <figcaption class="image-caption">caption</figcaption></figure></div>
    <img src="https://tracker.example/p.gif" width="1" height="1">
    <h1>Big</h1><h3>Small</h3>
    <pre><code>a

b</code></pre>
    <p onclick="x()" style="color:red"><br></p>`;
  const { html } = sanitizeSubstackHtml(hostile);
  assert.doesNotMatch(
    html,
    /<(script|iframe|form|input|button|svg|source|picture)\b|onerror|onclick|style=|data-attrs|pencraft|javascript:|tracker\.example|subscription-widget|utm_source/i,
  );
  assert.match(html, /<strong>world<\/strong>/);
  assert.match(
    html,
    /<a href="https:\/\/example\.com\/x\?keep=1">a good one<\/a>/,
  );
  assert.match(html, /a bad link/, "unsafe links are unwrapped, not deleted");
  assert.match(
    html,
    /<a href="https:\/\/www\.youtube\.com\/watch\?v=abc123">Watch on YouTube<\/a>/,
  );
  assert.match(
    html,
    /<figure><img src="https:\/\/substackcdn\.com\/a\.png"[^>]*height="815"[^>]*><figcaption>caption<\/figcaption><\/figure>/,
  );
  assert.match(html, /<h2>Big<\/h2>/, "the page keeps the only h1");
  assert.match(html, /<h4>Small<\/h4>/);
  assert.match(
    html,
    /<pre tabindex="0"><code>a\n\nb<\/code><\/pre>/,
    "top-level code keeps its blank line",
  );
  assert.doesNotMatch(html.replace(/<pre[\s\S]*?<\/pre>/, ""), /\n\s*\n\s*\n/);
});

test("dropped chrome does not take an id from the real target", () => {
  const { html } = sanitizeSubstackHtml(
    `<div id="note" class="subscription-widget-wrap"><p>Subscribe!</p></div>
    <a href="#note">see note</a><p id="note">The real note</p>`,
  );
  assert.doesNotMatch(html, /Subscribe!/);
  assert.match(html, /<p id="ss-note">The real note<\/p>/);
  assert.match(html, /href="#ss-note"/);
});

test("fragment links keep namespaced targets, even on unwrapped wrappers", () => {
  const { html } = sanitizeSubstackHtml(
    `<p><a href="#toc">Contents</a> <a href="#note-1">1</a> <a class="footnote-anchor" data-component-name="FootnoteAnchorToDOM" id="footnote-anchor-1" href="#footnote-1" target="_self">2</a></p>
    <h2 id="toc" class="header-anchor-post" style="x">Contents</h2>
    <p id="note-1" onclick="bad()">A footnote</p>
    <div class="footnote" data-component-name="FootnoteToDOM"><a id="footnote-1" href="#footnote-anchor-1" class="footnote-number" contenteditable="false" target="_self">2</a><div id="wrapped" class="footnote-content"><p>Second note</p></div></div>
    <span id="loose">Loose text</span><a href="#loose">back</a><a href="#wrapped">wrapped</a>
    <p id="note-1">A duplicate id</p><p id="bad&quot; onmouseover=&quot;x()">Hostile id</p><a href="#%C2%A7caf%C3%A9">encoded</a><p id="§café">Unicode id</p><p id="">Empty</p>`,
  );
  const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const id of ids)
    assert.match(id, /^ss-[A-Za-z0-9_-]+$/, "ids are namespaced and inert");
  for (const [, href] of html.matchAll(/href="#([^"]*)"/g))
    assert.ok(ids.includes(href), `#${href} has a destination`);
  assert.match(html, /<a href="#ss-note-1">1<\/a>/);
  assert.match(html, /<p id="ss-note-1">A footnote<\/p>/);
  assert.match(html, /<h2 id="ss-toc">Contents<\/h2>/);
  assert.match(
    html,
    /<a id="ss-footnote-anchor-1" href="#ss-footnote-1">2<\/a>/,
  );
  assert.match(html, /<a id="ss-footnote-1" href="#ss-footnote-anchor-1">/);
  assert.match(html, /id="ss-wrapped">Second note/);
  assert.match(html, /id="ss-loose"/);
  assert.match(html, /A duplicate id/);
  assert.match(html, /Hostile id/);
  assert.doesNotMatch(
    html,
    /\s(on\w+|style|class|target|contenteditable|data-[\w-]+)=/,
  );
});

test("source-relative links resolve to Substack; local and on-site links stay local", async () => {
  const body = `<p><a href="/about">about</a> <a href="/subscribe?utm_source=x">subscribe</a> <a href="#note">note</a> <a href="${origin}/p/other#part">other</a> <a href="/p/other">relative other</a> <a href="/p/absent#x">absent</a> <a href="https://example.com/x#frag">external</a> <a href="mailto:a@example.com">mail</a></p><p id="note">Note</p>`;
  const check = (html) => {
    assert.match(html, new RegExp(`href="${origin}/about">about`));
    assert.match(html, new RegExp(`href="${origin}/subscribe">subscribe`));
    assert.match(html, /href="#ss-note">note/);
    assert.match(html, /id="ss-note"/);
    assert.match(html, /href="\/writing\/other#ss-part">other/);
    assert.match(html, /href="\/writing\/other">relative other/);
    assert.match(html, new RegExp(`href="${origin}/p/absent#x">absent`));
    assert.match(html, /href="https:\/\/example\.com\/x#frag">external/);
    assert.match(html, /href="mailto:a@example\.com">mail/);
    assert.doesNotMatch(html, /href="\/(about|subscribe|p\/)/);
  };
  const api = fixture();
  api.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post(), post("other")]
      : post("hello", { body_html: body }),
  );
  check((await api.source.getPost("hello")).body);

  // The standalone feed parser keeps the same sanitisation contract.
  check(
    parseFeed(rss("hello", body), origin, {
      onSite: new Set(["hello", "other"]),
    })[0].body,
  );
  // Without a known index the fallback cannot claim an on-site route.
  const parsed = parseFeed(rss("hello", body), origin)[0].body;
  assert.match(parsed, new RegExp(`href="${origin}/about">about`));
  assert.match(parsed, /href="#ss-note">note/);
});

test("RSS absence does not turn a healthy older article into a false 404", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? 500
      : url.pathname === "/feed"
        ? rss("recent")
        : post("older"),
  );
  assert.equal((await f.source.getPost("older")).slug, "older");
  assert.ok(f.requests.some((url) => url.endsWith("/api/v1/posts/older")));
});

test("a stale archive cannot exclude a new healthy article", async () => {
  const f = fixture();
  await f.source.getPosts();
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? 500 : post("new")));
  assert.equal((await f.source.getPost("new")).slug, "new");
});

test("fresh RSS cannot override a known revoked-post tombstone", async () => {
  const f = fixture();
  await f.source.getPost("hello");
  f.advance(300_001);
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post()]
      : url.pathname === "/feed"
        ? rss()
        : 404,
  );
  assert.equal(await f.source.getPost("hello"), null);
  f.routes((url) => (url.pathname === "/feed" ? rss() : 500));
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : post()));
  assert.equal(
    (await f.source.getPost("hello")).slug,
    "hello",
    "successful API response can restore public content",
  );
});

test("unknown URLs do not write cache tombstones", async () => {
  const f = fixture();
  await f.source.getPosts();
  for (let i = 0; i < 100; i++)
    assert.equal(await f.source.getPost(`missing-${i}`), null);
  const prefix = `burooj-writing-v1:${origin}:`;
  const id = f.shared.get(prefix + "publication").id;
  assert.deepEqual(
    [...f.shared.keys()].sort(),
    [
      prefix + "proposal",
      prefix + "publication",
      prefix + "revision",
      prefix + id + ":archive",
      prefix + "access:hello",
    ].sort(),
  );
});

test("cold instances tombstone shared bodies after observing archive deletion", async () => {
  const f = fixture();
  await f.source.getPost("hello");
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [] : 500));
  assert.equal(await f.fresh().getPost("hello"), null);
  f.advance(300_001);
  f.routes(() => 500);
  await assert.rejects(f.fresh().getPost("hello"), ContentUnavailable);
});

test("cache snapshot provenance cannot race a concurrently replaced archive", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post("old")] : post("old"),
  );
  await f.source.getPosts();
  f.advance(300_001);
  let archiveReads = 0;
  const oldGet = f.cache.get;
  f.cache.get = async (key) => {
    const previous = await oldGet(key);
    if (key.endsWith(":archive") && ++archiveReads > 1)
      return {
        at: 300_001,
        value: [
          {
            id: "new",
            slug: "new",
            data: { date: "2025-01-01T00:00:00.000Z" },
          },
        ],
      };
    return previous;
  };
  f.routes((url) => (url.pathname === "/api/v1/archive" ? 500 : post("new")));
  assert.equal((await f.fresh().getPost("new")).slug, "new");
  assert.equal(
    archiveReads,
    1,
    "authoritative provenance uses the exact returned snapshot",
  );
});

test("index failure and empty RSS are not false deletion evidence", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? 500
      : url.pathname === "/feed"
        ? "<rss><channel></channel></rss>"
        : post("older"),
  );
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  assert.equal((await f.source.getPost("older")).slug, "older");
});

test("authored writing page copy lives in the existing page collection", () => {
  const page = readFileSync("src/content/pages/writing.md", "utf8");
  assert.match(page, /title: Notes from building things/);
  for (const file of [
    "src/pages/writing/index.astro",
    "src/pages/writing/[slug].astro",
  ]) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /getWritingPage/);
    assert.doesNotMatch(
      source,
      /Notes from building things|Liked this one|New posts go out by email/,
    );
  }
});

test("a direct denial hides even fresh metadata across readers, without preventing a new article check", async () => {
  const f = fixture();
  const peer = f.fresh();
  let article = post();
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post(), post("stable")] : article,
  );
  await peer.getPosts();
  await f.source.getPosts();
  article = 404;
  assert.equal(await f.source.getPost("hello"), null);
  // No clock advance: the archive cannot win a timestamp tie with the denial.
  for (const reader of [f.source, peer, f.fresh()]) {
    for (const list of [reader.getArchive, reader.getPosts])
      assert.deepEqual(
        (await list()).map((p) => p.slug),
        ["stable"],
      );
  }
  article = 500;
  await assert.rejects(peer.getPost("hello"), ContentUnavailable);
  f.advance(1);
  article = post("hello", { body_html: "<p>Republished.</p>" });
  assert.match((await f.source.getPost("hello")).body, /Republished/);
  assert.deepEqual(
    (await f.source.getPosts()).map((p) => p.slug),
    ["stable"],
  );
});

test("a newer complete archive can restore metadata for a later outage, never a withdrawn body", async () => {
  const f = fixture();
  await f.source.getPost("hello");
  f.advance(300_001);
  f.routes(() => [post("hello", { audience: "only_paid" })]);
  assert.deepEqual(await f.source.getArchive(), []);
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : 500));
  assert.equal((await f.source.getPosts())[0].slug, "hello");
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/feed" ? rss() : 500));
  for (const reader of [f.source, f.fresh()]) {
    assert.equal((await reader.getArchive())[0]?.slug, "hello");
    assert.equal((await reader.getPosts())[0]?.slug, "hello");
    await assert.rejects(reader.getPost("hello"), ContentUnavailable);
  }
  f.advance(3_600_001);
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
});

test("different writers cannot overwrite one another's denials or expose warm bodies", async () => {
  const f = fixture();
  const first = f.fresh();
  const second = f.fresh();
  const archive = [post("a"), post("b"), post("c")];
  f.routes((url) => (url.pathname === "/api/v1/archive" ? archive : post("a")));
  assert.ok(await f.source.getPost("a"));
  // Leave one process warm while the shared body is evicted.
  f.shared.delete(`burooj-writing-v1:${origin}:body:a`);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? archive : 403));
  await Promise.all([first.getPost("a"), second.getPost("b")]);
  for (const reader of [first, second, f.source, f.fresh()])
    assert.deepEqual(
      (await reader.getArchive()).map((p) => p.slug),
      ["c"],
    );
  f.routes(() => 500);
  await assert.rejects(f.source.getPost("a"), ContentUnavailable);
});

test("a denial during a paginated walk wins even if the walk finishes later", async () => {
  const f = fixture();
  await f.source.getPosts();
  const peer = f.fresh();
  f.advance(300_001);
  let lastPage;
  const started = new Promise((resolve) => {
    f.routes((url) => {
      if (url.pathname !== "/api/v1/archive") return 404;
      if (!url.searchParams.has("cursor"))
        return { posts: [post()], nextCursor: "last" };
      return new Promise((finish) => {
        lastPage = finish;
        resolve();
      });
    });
  });
  const walk = f.source.getArchive();
  await started;
  f.advance(1);
  // Both walks list stable. The later walk wins, but its public copy
  // of hello cannot lift a withdrawal from the article endpoint.
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post(), post("stable")] : 404,
  );
  assert.equal(await peer.getPost("hello"), null);
  f.advance(1);
  lastPage({ posts: [post("stable")], nextCursor: null });
  assert.deepEqual(
    (await walk).map((p) => p.slug),
    ["stable"],
  );
  assert.deepEqual(
    (await f.fresh().getArchive()).map((p) => p.slug),
    ["stable"],
  );
});

test("warm archives verify each denial without loading article bodies", async () => {
  const f = fixture();
  const entries = Array.from({ length: 540 }, (_, i) => post("entry-" + i));
  f.routes((url) => {
    if (url.pathname !== "/api/v1/archive") return 410;
    const offset = Number(url.searchParams.get("offset") ?? 0);
    return entries.slice(offset, offset + 12);
  });
  await f.source.getPosts();
  const peer = f.fresh();
  await peer.getPosts();
  assert.equal(await peer.getPost("entry-0"), null);
  const ids = (posts) => posts.map((p) => p.slug);
  const expected = ids(entries.slice(1));
  let bodyReads = 0;
  let reservations = 0;
  let grants = 0;
  let reads = 0;
  let active = 0;
  let peak = 0;
  const get = f.cache.get;
  f.cache.get = async (key) => {
    if (key.includes(":body:")) bodyReads++;
    if (key.includes(":withdrawing:") || key.endsWith(":archive-withdrawing"))
      reservations++;
    else if (key.includes(":access:")) grants++;
    else reads++;
    peak = Math.max(peak, ++active);
    const result = await get(key);
    active--;
    return result;
  };
  assert.deepEqual(ids(await f.source.getArchive()), expected);
  assert.ok(
    peak <= 16,
    "an invalidated archive bounds concurrent marker reads",
  );
  reads = 0;
  reservations = 0;
  grants = 0;
  assert.deepEqual(ids(await f.source.getPosts()), expected);
  assert.equal(reservations, 2 * (1 + entries.length));
  assert.equal(bodyReads, 0);
  // Recheck the grant beside each reservation at the snapshot boundary.
  assert.equal(grants, 2 * entries.length);
  assert.equal(reads, 6 + 2 * entries.length);
  assert.ok(peak <= 16);
});

test("a transient marker read failure consults the tombstone and retries the same snapshot", async () => {
  const f = fixture();
  await f.source.getPosts();
  const peer = f.fresh();
  f.routes(() => 403);
  assert.equal(await peer.getPost("hello"), null);
  const get = f.cache.get;
  let attempts = 0;
  f.cache.get = (key) => {
    if (key.endsWith(":denied:hello") && ++attempts === 1)
      throw new Error("marker temporarily unavailable");
    return get(key);
  };
  assert.deepEqual(await f.source.getArchive(), []);
  assert.deepEqual(await f.source.getPosts(), []);
  assert.equal(attempts, 2);
  // Earlier deployments stored only the snapshot and article tombstone.
  for (const [key, entry] of f.shared) {
    if (key.endsWith(":archive")) delete entry.started;
    if (key.endsWith(":denied:hello")) f.shared.delete(key);
  }
  assert.deepEqual(await f.fresh().getPosts(), []);
});

test("a 403 during a pending body refresh beats late bytes, RSS and stale fallback", async () => {
  for (const late of ["body", "feed", "outage"]) {
    const f = fixture();
    await f.source.getPost("hello");
    f.advance(300_001);
    let finish;
    const started = new Promise((resolve) => {
      f.routes((url) =>
        url.pathname === "/api/v1/archive"
          ? [post()]
          : new Promise((done) => {
              finish = done;
              resolve();
            }),
      );
    });
    const pending = f.source.getPost("hello");
    await started;
    f.routes((url) =>
      url.pathname === "/feed" && late === "feed" ? rss() : 403,
    );
    assert.equal(await f.fresh().getPost("hello"), null);
    finish(late === "body" ? post() : 500);
    assert.equal(await pending, null, late);
    assert.deepEqual(await f.source.getPosts(), []);
    f.routes((url) => (url.pathname === "/feed" ? rss() : 500));
    await assert.rejects(f.fresh().getPost("hello"), ContentUnavailable);
  }
});

function pauseWrite(f, matches) {
  return pauseCache(f, "set", matches);
}

function pauseCache(f, operation, matches) {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const run = f.cache[operation];
  let paused = false;
  f.cache[operation] = async (key, ...args) => {
    if (!paused && matches(key, ...args)) {
      paused = true;
      started.resolve(key);
      await release.promise;
    }
    return run(key, ...args);
  };
  return { started: started.promise, release: release.resolve };
}

async function pauseLastRow() {
  const f = fixture();
  const rows = Array.from({ length: 17 }, (_, i) => post("row-" + i));
  rows[0].cover_image = "https://covers.invalid/private.jpg";
  f.routes((url) => {
    if (url.pathname !== "/api/v1/archive") return 403;
    const offset = Number(url.searchParams.get("offset"));
    return rows.slice(offset, offset + 12);
  });
  assert.equal((await f.source.getArchive()).length, rows.length);
  f.advance(1);
  const tail = pauseCache(f, "get", (key) => key.endsWith(":access:row-16"));
  const pending = f.source.getPosts();
  assert.match(await Promise.race([tail.started, pending]), /:access:row-16$/);
  f.advance(1);
  return { f, rows, tail, pending };
}

test("a denial of the first row wins while the seventeenth row is pending", async () => {
  const { f, rows, tail, pending } = await pauseLastRow();
  assert.equal(await f.fresh().getPost("row-0"), null);
  tail.release();
  const expected = rows.slice(1).map((p) => p.slug);
  assert.deepEqual(
    (await pending).map((p) => p.slug),
    expected,
  );
  assert.deepEqual(
    (await f.fresh().getArchive()).map((p) => p.slug),
    expected,
  );
});

test("a pending revision cannot authorize an earlier batch after withdrawal", async () => {
  const { f, tail, pending } = await pauseLastRow();
  const set = f.cache.set;
  const waiting = Promise.withResolvers();
  const release = Promise.withResolvers();
  let delayed = 0;
  f.cache.set = async (name, value, options) => {
    if (
      name.endsWith(":revision") &&
      f.shared.get(`burooj-writing-v1:${origin}:post:row-0`)?.tombstone
    ) {
      if (++delayed === 3) waiting.resolve(true);
      await release.promise;
    }
    await set(name, value, options);
  };
  const denial = f.fresh().getPost("row-0");
  try {
    assert.equal(await Promise.race([waiting.promise, denial]), true);
    tail.release();
    await assert.rejects(pending, ContentUnavailable);
  } finally {
    tail.release();
    release.resolve();
    await denial;
  }
  assert.equal((await f.fresh().getArchive()).length, 16);
});

test("a peer's committed denial hides the first row before body eviction finishes", async () => {
  const { f, rows, tail, pending } = await pauseLastRow();
  const eviction = pauseCache(f, "delete", (key) =>
    key.endsWith(":body:row-0"),
  );
  const denial = f.fresh().getPost("row-0");
  try {
    assert.match(
      await Promise.race([eviction.started, denial]),
      /:body:row-0$/,
    );
    const key = `burooj-writing-v1:${origin}`;
    assert.equal(f.shared.get(`${key}:post:row-0`).tombstone, true);
    assert.ok(Number.isFinite(f.shared.get(`${key}:denied:row-0`)));
    assert.equal(f.shared.get(`${key}:access:row-0`).changed, true);
    tail.release();
    const visible = await pending;
    assert.doesNotMatch(JSON.stringify(visible), /Title row-0|private\.jpg/);
    assert.deepEqual(
      visible.map((p) => p.slug),
      rows.slice(1).map((p) => p.slug),
    );
  } finally {
    tail.release();
    eviction.release();
    assert.equal(await denial, null);
  }
});

for (const method of ["getPost", "getPosts", "getArchive"]) {
  test(`a peer denial wins during the final publication check in ${method}`, async () => {
    const f = fixture();
    assert.match((await f.source.getPost("hello")).body, /Hello world/);
    f.advance(300_000);
    f.routes(() => 503);
    const payload = method === "getPost" ? ":body:hello" : ":archive";
    let loaded = false;
    const read = pauseCache(f, "get", (key) => {
      if (key.endsWith(payload)) loaded = true;
      return loaded && key.endsWith(":publication");
    });
    const pending = f.fresh()[method]("hello");
    assert.match(await Promise.race([read.started, pending]), /:publication$/);
    f.advance(1);
    f.routes((url) => (url.pathname === "/api/v1/posts/hello" ? 403 : 503));
    assert.equal(await f.fresh().getPost("hello"), null);
    f.routes(() => 503);
    read.release();
    assert.deepEqual(await pending, method === "getPost" ? null : []);
    assert.deepEqual(await f.fresh().getArchive(), []);
  });

  for (const loss of ["receipt expiry", "publication eviction"]) {
    test(`${method} recovers from ${loss} with a healthy archive`, async () => {
      const f = fixture({ expire: true });
      const healthy = (url) =>
        url.pathname === "/api/v1/archive"
          ? [post("stable")]
          : url.pathname === "/feed"
            ? rss()
            : post("stable");
      if (loss === "receipt expiry") {
        f.routes(healthy);
        await expectStable(f.source.getArchive());
        // Refresh the snapshot just before the original access receipt expires.
        f.advance(86_399_000);
        await expectStable(f.source.getArchive());
        f.advance(1_500);
      } else {
        assert.equal((await f.source.getArchive())[0].slug, "hello");
        f.advance(300_001);
        assert.ok(f.shared.delete(`burooj-writing-v1:${origin}:publication`));
        f.routes(healthy);
      }
      if (method === "getPost")
        assert.equal((await f.source.getPost("stable")).slug, "stable");
      else await expectStable(f.source[method]());
    });
  }
}

for (const delayed of ["publication", "archive-denied"]) {
  test(`a committed archive denial wins while ${delayed} is pending`, async () => {
    const f = fixture();
    assert.equal((await f.source.getArchive()).length, 1);
    f.advance(299_999);
    let reads = 0;
    const last = pauseCache(
      f,
      "get",
      (key) => key.endsWith(":revision") && ++reads === 2,
    );
    const pending = f.source.getArchive();
    assert.match(await Promise.race([last.started, pending]), /:revision$/);
    f.advance(2);
    f.routes(() => 403);
    const hold = pauseWrite(f, (key) => key.endsWith(":" + delayed));
    const peer = assert.rejects(f.fresh().getArchive(), ContentUnavailable);
    try {
      await hold.started;
      await new Promise((resolve) => setImmediate(resolve));
      const other =
        delayed === "publication" ? "archive-denied" : "publication";
      assert.ok(f.shared.get(`burooj-writing-v1:${origin}:${other}`).tombstone);
      last.release();
      await assert.rejects(pending, ContentUnavailable);
    } finally {
      last.release();
      hold.release();
      await peer;
    }
  });
}

test("a delayed archive denial and positive pointer cannot undo a newer 403", async () => {
  const f = fixture();
  f.routes(() => 403);
  const denial = pauseWrite(f, (key) => key.endsWith(":archive-denied"));
  const old = assert.rejects(f.source.getArchive(), ContentUnavailable);
  await denial.started;
  f.advance(1);
  f.routes(() => [post()]);
  const pointer = pauseWrite(
    f,
    (key, entry) => key.endsWith(":publication") && !entry.tombstone,
  );
  const positive = f.fresh().getArchive();
  await pointer.started;
  f.advance(1);
  f.routes(() => 403);
  await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  f.routes(() => 503);
  await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  denial.release();
  await old;
  pointer.release();
  const result = await positive.catch((error) => error);
  await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  assert.ok(result instanceof ContentUnavailable);
});

test("a delayed body write cannot return withdrawn bytes to its caller or another caller joining the write", async () => {
  for (const delay of [0, 1]) {
    const f = fixture();
    const write = pauseWrite(
      f,
      (key, entry) => key.endsWith(":body:hello") && !entry.tombstone,
    );
    const original = f.source.getPost("hello");
    await write.started;
    f.advance(delay);
    f.routes(() => 403);
    assert.equal(await f.fresh().getPost("hello"), null);
    assert.deepEqual(await f.source.getPosts(), []);
    const joined = f.source.getPost("hello");
    await new Promise((resolve) => setImmediate(resolve));
    write.release();
    assert.deepEqual(await Promise.all([original, joined]), [null, null]);
    assert.deepEqual(await f.fresh().getArchive(), []);
  }
});

test("a delayed marker cannot roll back a newer article tombstone", () =>
  checkDelayedDenial((key) => key.endsWith(":denied:hello")));

test("a delayed tombstone cannot roll back a newer denial marker", () =>
  checkDelayedDenial(
    (key, entry) => key.endsWith(":post:hello") && entry.tombstone,
  ));

async function checkDelayedDenial(matches) {
  const f = fixture();
  f.advance(4);
  await f.source.getPosts();
  f.advance(300_001);
  const write = pauseWrite(f, matches);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? 500 : 403));
  const old = f.source.getPost("hello");
  await write.started;
  f.advance(1);
  const peer = f.fresh();
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post(), post("stable")] : 403,
  );
  assert.equal((await peer.getArchive()).length, 2);
  f.advance(1);
  assert.equal(await peer.getPost("hello"), null);
  const ids = (posts) => posts.map((p) => p.slug);
  assert.deepEqual(ids(await f.fresh().getPosts()), ["stable"]);
  f.advance(1);
  write.release();
  assert.equal(await old, null);
  assert.deepEqual(ids(await f.fresh().getPosts()), ["stable"]);
  assert.deepEqual(ids(await f.fresh().getArchive()), ["stable"]);
}

test("a late tombstone cannot uncover a warm body fetched before a second denial", async () => {
  const f = fixture();
  f.advance(4);
  await f.source.getPosts();
  f.advance(299_999);
  const write = pauseWrite(
    f,
    (key, entry) => key.endsWith(":post:hello") && entry.tombstone,
  );
  f.routes(() => 403);
  const old = f.source.getPost("hello");
  await write.started;
  f.advance(2);
  const warm = f.fresh();
  f.routes(() => [post(), post("stable")]);
  assert.equal((await warm.getArchive()).length, 2);
  const started = Promise.withResolvers();
  const response = Promise.withResolvers();
  f.routes(() => {
    started.resolve();
    return response.promise;
  });
  const later = f.fresh().getPost("hello");
  await started.promise;
  f.routes(() => post());
  assert.ok(await warm.getPost("hello"));
  f.advance(2);
  response.resolve(403);
  assert.equal(await later, null);
  assert.deepEqual(
    (await f.fresh().getArchive()).map((p) => p.slug),
    ["stable"],
  );
  f.advance(1);
  write.release();
  assert.equal(await old, null);
  f.routes(() => 403);
  const after = await warm.getArchive();
  assert.equal(await warm.getPost("hello"), null);
  assert.deepEqual(
    after.map((p) => p.slug),
    ["stable"],
  );
});

test("losing a shared denial marker cannot hide a denial from warm or cold lists", async () => {
  const f = fixture();
  await f.source.getPosts();
  f.routes(() => 404);
  assert.equal(await f.fresh().getPost("hello"), null);
  f.shared.delete(`burooj-writing-v1:${origin}:denied:hello`);
  for (const source of [f.source, f.fresh()])
    assert.deepEqual(await source.getPosts(), []);
});

test("a successful article recheck cannot republish old RSS metadata", async () => {
  const f = fixture();
  let article = 404;
  assert.equal((await f.source.getArchive()).length, 1);
  f.advance(3_600_001);
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? 500
      : url.pathname === "/feed"
        ? rss()
        : article,
  );
  assert.equal((await f.source.getPosts()).length, 1);
  f.advance(1);
  assert.equal(await f.source.getPost("hello"), null);
  f.advance(1);
  article = post("hello", { title: "New title" });
  assert.equal((await f.source.getPost("hello")).data.title, "New title");
  for (const source of [f.source, f.fresh()])
    await assert.rejects(source.getPosts(), ContentUnavailable);
});

test("a pre-denial walk cannot outlast its revocation merely because its last page was slow", async () => {
  const f = fixture();
  await f.source.getPosts();
  f.advance(300_001);
  const started = Promise.withResolvers();
  const page = Promise.withResolvers();
  f.routes((url) => {
    if (!url.searchParams.has("cursor"))
      return { posts: [post()], nextCursor: "last" };
    started.resolve();
    return page.promise;
  });
  const walk = f.source.getArchive();
  await started.promise;
  f.advance(1);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? 500 : 403));
  assert.equal(await f.fresh().getPost("hello"), null);
  f.advance(1_100);
  page.resolve({ posts: [post("stable")], nextCursor: null });
  assert.deepEqual(
    (await walk).map((p) => p.slug),
    ["stable"],
  );
  f.advance(3_598_901);
  f.routes(() => 500);
  for (const source of [f.source, f.fresh()])
    await assert.rejects(source.getArchive(), ContentUnavailable);
});

test("a failed marker write remains blocked after a second withdrawal", async () => {
  const f = fixture();
  const posts = [post(), post("second"), post("stable")];
  f.routes((url) => (url.pathname === "/api/v1/archive" ? posts : post()));
  await f.source.getPost("hello");
  f.shared.delete(`burooj-writing-v1:${origin}:body:hello`);
  const set = f.cache.set;
  f.cache.set = (key, value, options) => {
    if (key.endsWith(":denied:hello")) throw new Error("marker unavailable");
    return set(key, value, options);
  };
  f.advance(1);
  f.routes(() => 403);
  assert.equal(await f.fresh().getPost("hello"), null);
  f.advance(1);
  assert.equal(await f.fresh().getPost("second"), null);
  f.routes(() => 500);
  for (const source of [f.source, f.fresh()]) {
    assert.deepEqual(
      (await source.getPosts()).map((p) => p.slug),
      ["stable"],
    );
    await assert.rejects(source.getPost("hello"), ContentUnavailable);
  }
});

test("a missing audience rejects the walk without revoking bounded, previously public data", async () => {
  const f = fixture();
  const known = await f.source.getPost("hello");
  f.advance(300_001);
  const malformed = (url) =>
    url.pathname === "/api/v1/archive"
      ? {
          posts: [
            post("unexpected"),
            post("hello", {
              title: "Unverified title",
              audience: undefined,
              is_published: true,
            }),
          ],
          nextCursor: null,
        }
      : 503;
  f.routes(malformed);
  for (const source of [f.source, f.fresh()]) {
    assert.deepEqual(
      (await source.getArchive()).map((p) => p.data.title),
      ["Title hello"],
    );
    assert.deepEqual(
      (await source.getPosts()).map((p) => p.slug),
      ["hello"],
    );
    assert.deepEqual(await source.getPost("hello"), known);
  }
  f.advance(3_300_000);
  const cold = fixture();
  cold.routes(malformed);
  for (const source of [f.source, cold.source]) {
    await assert.rejects(source.getArchive(), ContentUnavailable);
    await assert.rejects(source.getPosts(), ContentUnavailable);
    await assert.rejects(source.getPost("hello"), ContentUnavailable);
  }
});

test("a body recheck cannot erase the only surviving evidence of a metadata denial", async () => {
  const f = fixture();
  await f.source.getPosts();
  f.advance(1);
  const set = f.cache.set;
  f.cache.set = (key, value, options) => {
    if (key.endsWith(":denied:hello")) throw new Error("marker unavailable");
    return set(key, value, options);
  };
  f.routes(() => 403);
  assert.equal(await f.source.getPost("hello"), null);
  assert.deepEqual(await f.fresh().getPosts(), []);
  f.advance(1);
  f.routes(() => post("hello", { title: "Confirmed body" }));
  assert.equal((await f.fresh().getPost("hello")).data.title, "Confirmed body");
  assert.deepEqual(await f.fresh().getArchive(), []);
});

test("a stale archive may expire while its denial records are being read", async () => {
  const f = fixture();
  await f.source.getPosts();
  f.advance(3_599_999);
  f.routes(() => 500);
  const get = f.cache.get;
  f.cache.get = async (key) => {
    const value = await get(key);
    if (key.endsWith(":denied:hello")) f.advance(2);
    return value;
  };
  await assert.rejects(f.source.getArchive(), ContentUnavailable);
});

test("a delayed positive write cannot replace the only tombstone when the marker fails", async () => {
  const f = fixture();
  const set = f.cache.set;
  f.cache.set = (key, value, options) => {
    if (key.endsWith(":denied:hello")) throw new Error("marker unavailable");
    return set(key, value, options);
  };
  const write = pauseWrite(
    f,
    (key, entry) => key.endsWith(":body:hello") && !entry.tombstone,
  );
  const original = f.source.getPost("hello");
  await write.started;
  f.advance(1);
  f.routes(() => 403);
  assert.equal(await f.fresh().getPost("hello"), null);
  write.release();
  assert.equal(await original, null);
  assert.deepEqual(await f.fresh().getArchive(), []);
  assert.deepEqual(await f.source.getPosts(), []);
});

test("cold list validation never loads current article payloads, and legacy bodies require revalidation", async () => {
  const f = fixture();
  await f.source.getPost("hello");
  const body = `burooj-writing-v1:${origin}:body:hello`;
  const legacy = `burooj-writing-v1:${origin}:post:hello`;
  assert.ok(f.shared.has(body));
  const reads = [];
  const get = f.cache.get;
  f.cache.get = (key) => {
    reads.push(key);
    return get(key);
  };
  assert.equal((await f.fresh().getArchive()).length, 1);
  assert.ok(!reads.includes(body));
  f.shared.set(legacy, f.shared.get(body));
  f.shared.delete(body);
  f.routes(() => post("hello", { title: "Revalidated" }));
  assert.equal((await f.fresh().getPost("hello")).data.title, "Revalidated");
});

test("successive delayed writes on opposite keys cannot roll back a third denial", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post(), post("stable")] : 403,
  );
  await f.source.getArchive();
  f.advance(299_995);
  const marker = pauseWrite(f, (key) => key.endsWith(":denied:hello"));
  const first = f.source.getPost("hello");
  await marker.started;
  f.advance(1);
  const tombstone = pauseWrite(
    f,
    (key, entry) => key.endsWith(":post:hello") && entry.tombstone,
  );
  const second = f.fresh().getPost("hello");
  await tombstone.started;

  f.advance(5);
  const newer = f.fresh();
  assert.equal((await newer.getArchive()).length, 2);
  f.advance(1);
  assert.equal(await newer.getPost("hello"), null);
  for (const [write, pending] of [
    [marker, first],
    [tombstone, second],
  ]) {
    f.advance(1);
    write.release();
    assert.equal(await pending, null);
    assert.deepEqual(
      (await f.fresh().getArchive()).map((p) => p.slug),
      ["stable"],
    );
  }
});

test("a complete archive omission supersedes a separately confirmed body, even on a different reader", async () => {
  for (const cold of [false, true]) {
    const f = fixture();
    f.routes((url) =>
      url.pathname === "/api/v1/posts/changed" ? post("changed") : 503,
    );
    assert.ok(await f.source.getPost("changed"));
    f.advance(1);
    f.routes((url) =>
      url.pathname === "/api/v1/archive" ? [post("stable")] : 503,
    );
    const reader = cold ? f.fresh() : f.source;
    assert.deepEqual(
      (await reader.getArchive()).map((p) => p.slug),
      ["stable"],
    );
    assert.equal(await reader.revokedSince("changed", 0), true);
    f.advance(300_001);
    f.routes((url) => (url.pathname === "/feed" ? rss("changed") : 503));
    for (const source of [f.source, f.fresh()])
      await assert.rejects(source.getPost("changed"), ContentUnavailable);
    f.routes((url) =>
      url.pathname === "/api/v1/posts/changed"
        ? post("changed", { body_html: "<p>Fresh article.</p>" })
        : 503,
    );
    assert.match((await reader.getPost("changed")).body, /Fresh article/);
  }
});

test("an unresolved denial lookup cannot publish a partial sitemap", async () => {
  const f = fixture();
  f.routes(() => [post("changed"), post("stable")]);
  const get = f.cache.get;
  let failed = false;
  f.cache.get = (key) => {
    if (!failed && key.endsWith(":post:changed")) {
      failed = true;
      throw new Error("temporary lookup failure");
    }
    return get(key);
  };
  await assert.rejects(f.source.getArchive(), ContentUnavailable);
  assert.deepEqual(
    (await f.source.getArchive()).map((p) => p.slug),
    ["changed", "stable"],
  );
});

test("RSS list validation reads no body payloads and cannot outlive the feed", async () => {
  const f = fixture();
  assert.equal((await f.source.getArchive()).length, 1);
  f.advance(3_600_001);
  f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
  const reads = [];
  const get = f.cache.get;
  f.cache.get = async (key) => {
    reads.push(key);
    return get(key);
  };
  assert.equal((await f.source.getPosts()).length, 1);
  assert.ok(!reads.some((key) => key.endsWith(":body:hello")));
  f.advance(3_599_999);
  f.routes(() => 503);
  f.cache.get = async (key) => {
    const value = await get(key);
    if (key.endsWith(":post:hello")) f.advance(2);
    return value;
  };
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
});

test("a later listing cannot reauthorize old article bytes after an unobserved omission", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/posts/changed" ? post("changed") : 503,
  );
  assert.ok(await f.source.getPost("changed"));
  f.advance(1);
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post("stable")] : 503,
  );
  const peer = f.fresh();
  await peer.getArchive();
  f.advance(300_001);
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post("changed"), post("stable")]
      : 503,
  );
  const cold = f.fresh();
  await cold.getArchive();
  for (const reader of [cold, peer, f.source])
    await assert.rejects(reader.getPost("changed"), ContentUnavailable);
  f.routes(() => post("changed", { body_html: "<p>Republished</p>" }));
  assert.match((await cold.getPost("changed")).body, /Republished/);
});

for (const failure of ["throw", "return null"]) {
  test(`denial reads that ${failure} cannot authorize a warm body or an empty index`, async () => {
    const f = fixture();
    assert.ok(await f.source.getPost("hello"));
    f.advance(1);
    f.shared.delete(`burooj-writing-v1:${origin}:body:hello`);
    f.routes(() => 403);
    assert.equal(await f.fresh().getPost("hello"), null);
    const get = f.cache.get;
    f.cache.get = async (key) => {
      if (/:(post|denied):hello$/.test(key)) {
        if (failure === "return null") return null;
        throw new Error("cache read failed");
      }
      return get(key);
    };
    f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
    await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
    await assert.rejects(f.source.getPosts(), ContentUnavailable);
    await assert.rejects(f.source.getArchive(), ContentUnavailable);
    f.advance(3_600_001);
    await assert.rejects(f.fresh().getPosts(), ContentUnavailable);
  });
}

test("an index with one unresolved article still lists verified posts", async () => {
  const f = fixture();
  f.routes(() => [post("changed"), post("stable")]);
  const get = f.cache.get;
  f.cache.get = (key) => {
    if (key.endsWith(":post:changed")) throw new Error("cache read failed");
    return get(key);
  };
  assert.deepEqual(
    (await f.source.getPosts()).map((p) => p.slug),
    ["stable"],
  );
  await assert.rejects(f.source.getArchive(), ContentUnavailable);
});

test("a failed access update cannot overrule a committed per-article withdrawal", async () => {
  const f = fixture();
  assert.equal((await f.source.getArchive()).length, 1);
  let failures = 0;
  const set = f.cache.set;
  f.cache.set = async (key, value, options) => {
    if (key.endsWith(":access:hello")) {
      failures++;
      throw new Error("access update unavailable");
    }
    return set(key, value, options);
  };
  f.advance(1);
  f.routes(() => 403);
  assert.equal(await f.fresh().getPost("hello"), null);
  assert.equal(failures, 1);
  assert.deepEqual(await f.source.getPosts(), []);
  assert.deepEqual(await f.source.getArchive(), []);
});

test("a duplicate-only final page completes a cursor or legacy walk", async () => {
  for (const legacy of [false, true]) {
    const f = fixture();
    const first = Array.from({ length: 12 }, (_, i) => post("story-" + i));
    let calls = 0;
    f.routes(() => {
      const posts = ++calls === 1 ? first : first.slice(-1);
      return legacy
        ? posts
        : { posts, nextCursor: calls === 1 ? "last" : null };
    });
    assert.equal((await f.source.getArchive()).length, 12);
    assert.equal(calls, 2);
  }
});

test("an explicit withdrawal takes effect before a stalled continuation finishes", async () => {
  const f = fixture();
  assert.ok(await f.source.getPost("hello"));
  f.advance(300_001);
  const pending = Promise.withResolvers();
  const next = Promise.withResolvers();
  f.routes((url) => {
    if (!url.searchParams.has("cursor"))
      return {
        posts: [post("hello", { audience: "only_paid" })],
        nextCursor: "more",
      };
    next.resolve();
    return pending.promise;
  });
  const walk = f.fresh().getArchive();
  await next.promise;
  f.routes(() => 503);
  try {
    assert.deepEqual(await f.source.getArchive(), []);
    await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
  } finally {
    pending.resolve(503);
    await walk;
  }
});

test("an older walk cannot overwrite a newer omission", async () => {
  for (const pause of ["page", "write"]) {
    const f = fixture();
    const pending = Promise.withResolvers();
    const next = Promise.withResolvers();
    const writing = pauseWrite(
      f,
      (key) => pause === "write" && key.endsWith(":archive"),
    );
    f.routes((url) => {
      if (!url.searchParams.has("cursor"))
        return { posts: [post("changed")], nextCursor: "more" };
      next.resolve();
      return pause === "page"
        ? pending.promise
        : { posts: [], nextCursor: null };
    });
    const walk = f.source.getArchive();
    await (pause === "page" ? next.promise : writing.started);
    f.advance(1);
    f.routes((url) =>
      url.pathname === "/api/v1/posts/changed" ? post("changed") : 503,
    );
    assert.ok(await f.fresh().getPost("changed"));
    f.advance(1);
    f.routes((url) =>
      url.pathname === "/api/v1/archive" ? [post("stable")] : 503,
    );
    const peer = f.fresh();
    await peer.getArchive();
    assert.equal(await peer.revokedSince("changed", 1), true);
    f.advance(1);
    f.routes(() => 503);
    if (pause === "page") pending.resolve({ posts: [], nextCursor: null });
    else writing.release();
    const ids = (posts) => posts.map((p) => p.slug);
    assert.deepEqual(ids(await walk), ["stable"], pause);
    for (const reader of [f.source, f.fresh()]) {
      assert.deepEqual(ids(await reader.getArchive()), ["stable"], pause);
      assert.equal(await reader.getPost("changed"), null, pause);
    }
  }
});

test("RSS cached after a denial cannot restore a withdrawal at the one-hour cutoff", async () => {
  const f = fixture({ expire: true });
  assert.equal((await f.source.getArchive()).length, 1);
  f.advance(3_600_001);
  f.routes((url) => (url.pathname === "/api/v1/posts/hello" ? 404 : 503));
  assert.equal(await f.source.getPost("hello"), null);
  f.advance(3_000_000);
  f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  f.advance(600_001);
  f.routes(() => 503);
  for (const reader of [f.source, f.fresh()])
    await assert.rejects(reader.getPosts(), ContentUnavailable);
  f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
  await assert.rejects(f.fresh().getPost("hello"), ContentUnavailable);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : 503));
  assert.equal((await f.fresh().getArchive())[0].slug, "hello");
});

test("an unchanged public archive preserves a confirmed body only within its original stale window", async () => {
  const f = fixture();
  const initial = await f.source.getPost("hello");
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [post()] : 503));
  assert.deepEqual(await f.source.getPost("hello"), initial);
  f.advance(3_299_999);
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
});

for (const pause of [
  "API response",
  "body write",
  "cached body read",
  "stale fallback",
]) {
  test(`a peer's first complete omission wins during a pending ${pause}`, async () => {
    const f = fixture();
    const path = "/api/v1/posts/changed";
    const request = Promise.withResolvers();
    const response = Promise.withResolvers();
    if (pause === "cached body read" || pause === "stale fallback") {
      f.routes((url) => (url.pathname === path ? post("changed") : 503));
      assert.ok(await f.fresh().getPost("changed"));
      if (pause === "stale fallback") f.advance(300_001);
      else {
        const get = f.cache.get;
        f.cache.get = async (key) => {
          const value = await get(key);
          if (key.endsWith(":body:changed") && value) {
            request.resolve();
            await response.promise;
          }
          return value;
        };
      }
    }
    const write = pauseWrite(
      f,
      (key) => pause === "body write" && key.endsWith(":body:changed"),
    );
    f.routes((url) => {
      if (pause === "cached body read" || url.pathname !== path) return 503;
      request.resolve();
      return pause === "body write" ? post("changed") : response.promise;
    });
    const article = f.source.getPost("changed");
    await (pause === "body write" ? write.started : request.promise);
    f.advance(1);
    f.routes((url) =>
      url.pathname === "/api/v1/archive" ? [post("stable")] : 503,
    );
    const peer = f.fresh();
    await peer.getArchive();
    assert.equal(await peer.revokedSince("changed", 0), true);
    f.routes(() => 503);
    response.resolve(pause === "stale fallback" ? 503 : post("changed"));
    write.release();
    assert.equal(await article, null);
    assert.equal(await f.fresh().getPost("changed"), null);
  });
}

async function expectStable(result) {
  assert.deepEqual(
    (await result).map((p) => p.slug),
    ["stable"],
  );
}

// During an outage the newer snapshot might itself be unavailable.
// Returning old rows or a false empty archive is never safe.
async function checkOmission(result) {
  try {
    await expectStable(result);
  } catch (error) {
    if (!(error instanceof ContentUnavailable)) throw error;
  }
}

async function checkRecovery(f) {
  f.advance(300_001);
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post("stable")] : 503,
  );
  const reader = f.fresh();
  await expectStable(reader.getArchive());
  await expectStable(reader.getPosts());
  assert.equal(await reader.getPost("changed"), null);
}

test("walks starting in the same millisecond cannot undo a completed omission", async () => {
  const f = fixture();
  const started = Promise.withResolvers();
  const page = Promise.withResolvers();
  f.routes((url) => {
    if (!url.searchParams.has("cursor"))
      return { posts: [post("changed")], nextCursor: "more" };
    started.resolve();
    return page.promise;
  });
  const older = f.source.getArchive();
  await started.promise;
  f.routes(() => [post("stable")]);
  await expectStable(f.fresh().getArchive());
  f.routes(() => 503);
  page.resolve({ posts: [post("stable")], nextCursor: null });
  await checkOmission(older);
  for (const source of [f.source, f.fresh()]) {
    await checkOmission(source.getArchive());
    await checkOmission(source.getPosts());
  }
  await checkRecovery(f);
});

for (const outcome of ["omission", "403"]) {
  test(`two delayed snapshot writes cannot erase a newer archive ${outcome}`, async () => {
    const f = fixture();
    f.routes(() => [post("stable"), post("changed")]);
    const walks = [];
    const writes = [];
    for (let i = 0; i < 2; i++) {
      const write = pauseWrite(f, (key) => key.endsWith(":archive"));
      walks.push(f.fresh().getArchive());
      await write.started;
      writes.push(write);
      f.advance(1);
    }

    const started = Promise.withResolvers();
    const response = Promise.withResolvers();
    f.routes(() => {
      started.resolve();
      return response.promise;
    });
    const latest = f.fresh().getArchive();
    await started.promise;
    // Older adapters used two shared keys. Hold opposite copies after
    // the third walk has started cold, before either writer can finish.
    if ((await writes[0].started) === (await writes[1].started)) {
      const backup = pauseWrite(f, (key) => key.endsWith(":archive-confirmed"));
      writes[1].release();
      await backup.started;
      writes[1] = backup;
    }
    const denied = outcome === "403";
    response.resolve(denied ? 403 : [post("stable")]);
    if (denied) await assert.rejects(latest, ContentUnavailable);
    else await expectStable(latest);

    f.routes(() => 503);
    const check = (result) =>
      denied
        ? assert.rejects(result, ContentUnavailable)
        : checkOmission(result);
    for (const write of writes) write.release();
    await Promise.all(walks.map(check));
    const cold = f.fresh();
    await check(cold.getArchive());
    await check(cold.getPosts());
    await checkRecovery(f);
  });
}

test("overlapping proposals recover an empty publication with a fresh walk", async () => {
  const f = fixture();
  await f.source.getArchive();
  f.advance(300_001);
  let walks = 0;
  f.routes(() => {
    walks++;
    return [post(walks > 2 ? "stable" : "old")];
  });
  const pointer = pauseWrite(f, (key) => key.endsWith(":publication"));
  const first = f.source.getArchive();
  await pointer.started;
  const announced = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const set = f.cache.set;
  f.cache.set = async (key, ...args) => {
    await set(key, ...args);
    if (key.endsWith(":proposal") && walks === 2) {
      announced.resolve();
      await resume.promise;
    }
  };
  const peer = f.fresh();
  const second = peer.getArchive();
  await announced.promise;
  f.advance(1);
  pointer.release();
  const a = await first.catch((error) => error);
  resume.resolve();
  const b = await second.catch((error) => error);
  assert.equal(walks, 3);
  await expectStable(a);
  await expectStable(b);
  f.advance(300_001);
  f.routes(() => 503);
  for (const reader of [f.source, peer, f.fresh()]) {
    await expectStable(reader.getArchive());
    await expectStable(reader.getPosts());
  }
});

for (const freshBody of [false, true]) {
  test(`the last Prism read rejects an expired ${freshBody ? "list" : "list and body"}`, async () => {
    const f = fixture();
    if (freshBody) await f.source.getArchive();
    else await f.source.getPost("hello");
    f.advance(3_599_999);
    f.routes((url) =>
      freshBody && url.pathname === "/api/v1/posts/hello" ? post() : 503,
    );
    const get = f.cache.get;
    let revisions = 0;
    f.cache.get = async (key) => {
      // Index, article and final list each require two reads. The combined
      // check brackets the last list and article lookup with one more pair.
      if (key.endsWith(":revision") && ++revisions === 8) f.advance(3);
      return get(key);
    };
    await assert.rejects(f.source.getPrismWriting("hello"), ContentUnavailable);
    assert.equal(revisions, 8);
  });
}

test("a cursor 400 preserves the previous archive's deadline and first-page withdrawals", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post(), post("stable")] : post(),
  );
  await f.source.getPost("hello");
  f.advance(300_001);
  f.routes((url) => {
    if (url.searchParams.has("cursor")) return 400;
    return {
      posts: [post("partial"), post("hello", { is_published: false })],
      nextCursor: "expired",
    };
  });
  await expectStable(f.source.getArchive());
  f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
  await expectStable(f.fresh().getArchive());
  await assert.rejects(f.fresh().getPost("hello"), ContentUnavailable);
  f.advance(3_299_999);
  await assert.rejects(f.source.getArchive(), ContentUnavailable);
  await assert.rejects(f.fresh().getPosts(), ContentUnavailable);
});

test("a cold cursor 400 allows direct public articles but cannot undo an archive denial", async () => {
  const f = fixture();
  let status = 400;
  f.routes((url) => {
    if (url.pathname === "/api/v1/posts/recent") return post("recent");
    if (url.pathname === "/feed") return rss("recent");
    if (url.searchParams.has("cursor")) return status;
    return { posts: [post("partial")], nextCursor: "expired" };
  });
  await assert.rejects(f.source.getArchive(), ContentUnavailable);
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  assert.match((await f.source.getPost("recent")).body, /Hello world/);
  status = 403;
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  status = 400;
  await assert.rejects(f.fresh().getPosts(), ContentUnavailable);
});

for (const [peer, method] of [
  ["second withdrawal", "getPost"],
  ["second withdrawal", "getArchive"],
  ["complete archive", "getPost"],
  ["complete archive", "getArchive"],
]) {
  test(`a ${peer} cannot reopen an outstanding withdrawal in ${method}`, async () => {
    const f = fixture();
    const rows = Array.from({ length: 17 }, (_, i) => post("row-" + i));
    rows[0].cover_image = "https://covers.invalid/private.jpg";
    const publish = peer === "complete archive";
    const count = publish ? 1 : 2;
    const answers = Array.from({ length: count }, () =>
      Promise.withResolvers(),
    );
    const requests = answers.map(() => Promise.withResolvers());
    const archive = (url) => {
      const offset = Number(url.searchParams.get("offset"));
      return rows.slice(offset, offset + 12);
    };
    f.routes((url) => {
      if (url.pathname === "/api/v1/archive") return archive(url);
      const row = Number(url.pathname.at(-1));
      requests[row].resolve();
      return answers[row].promise;
    });
    await f.source.getArchive();
    const writers = answers.map((_, i) => f.fresh().getPost("row-" + i));
    await Promise.all(requests.map((request) => request.promise));
    if (publish) f.advance(299_999);
    f.routes(() => rows[0]);
    assert.match((await f.source.getPost("row-0")).body, /Hello world/);
    f.advance(1);
    const ready = Promise.withResolvers();
    const commit = Promise.withResolvers();
    const visible = Promise.withResolvers();
    const acknowledge = Promise.withResolvers();
    const set = f.cache.set;
    let waiting = 0;
    let written = 0;
    f.cache.set = async (key, value, options) => {
      if (
        /:(post|denied):row-0$/.test(key) ||
        (key.endsWith(":access:row-0") && value.changed)
      ) {
        if (++waiting === 3) ready.resolve();
        await commit.promise;
        await set(key, value, options);
        if (++written === 3) visible.resolve();
        await acknowledge.promise;
      } else await set(key, value, options);
    };
    answers[0].resolve(403);
    await ready.promise;
    let peers;
    if (publish) {
      // A walk can start even after the withdrawal, while its writes wait.
      f.advance(1);
      f.routes(archive);
      peers = await f.fresh().getPosts();
    } else {
      answers[1].resolve(403);
      assert.equal(await writers[1], null);
    }
    f.routes(() => 503);
    let reads = 0;
    const last = pauseCache(f, "get", (key) =>
      method === "getPost"
        ? key.endsWith(":revision") && ++reads === 4
        : key.endsWith(":access:row-16"),
    );
    const reader = f.source[method]("row-0").catch((error) => {
      if (!(error instanceof ContentUnavailable)) throw error;
      return null;
    });
    try {
      // A reader can refuse immediately if it already sees the withdrawal.
      await Promise.race([last.started, reader]);
      commit.resolve();
      await visible.promise;
      last.release();
      const result = await reader;
      if (method === "getPost") assert.equal(result, null);
      else if (result)
        assert.deepEqual(
          result.map((p) => p.slug),
          rows.slice(count).map((p) => p.slug),
        );
    } finally {
      last.release();
      acknowledge.resolve();
      assert.equal(await writers[0], null);
    }
    if (publish) {
      assert.deepEqual(
        peers.map((p) => p.slug),
        rows.slice(1).map((p) => p.slug),
      );
      f.advance(300_001);
      f.routes(archive);
      assert.equal((await f.fresh().getArchive()).length, 17);
    } else assert.equal((await f.fresh().getArchive()).length, 15);
  });
}

test("a committed omission wins before its revision notification finishes", async () => {
  const f = fixture();
  const prefix = `burooj-writing-v1:${origin}:`;
  const archive = (url) =>
    url.pathname === "/api/v1/archive" ? [post("stable")] : 503;
  f.routes(archive);
  await f.source.getArchive();
  const old = f.shared.get(prefix + "publication").id;
  f.advance(300_001);
  f.routes((url) =>
    url.pathname === "/api/v1/posts/changed" ? post("changed") : 503,
  );
  assert.ok(await f.source.getPost("changed"));
  f.advance(1);
  f.routes(() => 503);
  let reads = 0;
  const last = pauseCache(
    f,
    "get",
    (key) => key.endsWith(":revision") && ++reads === 4,
  );
  const reader = f.source.getPost("changed");
  assert.match(await Promise.race([last.started, reader]), /:revision$/);
  f.advance(1);
  f.routes(archive);
  const notify = pauseWrite(f, (key) => {
    const id = f.shared.get(prefix + "publication").id;
    return (
      key.endsWith(":revision") &&
      id !== old &&
      f.shared.has(prefix + id + ":archive")
    );
  });
  const writer = f.fresh().getArchive();
  try {
    assert.match(await Promise.race([notify.started, writer]), /:revision$/);
    assert.equal(f.shared.has(prefix + "denied:changed"), false);
    last.release();
    assert.equal(await reader, null);
  } finally {
    last.release();
    notify.release();
    await expectStable(writer);
  }
});

test("a warm reader replaces a missing receipt only after a newer public walk", async () => {
  const f = fixture();
  const prefix = `burooj-writing-v1:${origin}:`;
  const old = await f.source.getPost("hello");
  const body = f.shared.get(prefix + "body:hello");
  f.advance(1);
  f.shared.delete(prefix + "body:hello");
  f.routes(() => 403);
  assert.equal(await f.fresh().getPost("hello"), null);
  assert.deepEqual(await f.source.getArchive(), []);
  f.shared.delete(prefix + "access:hello");
  f.shared.set(prefix + "body:hello", body);
  f.routes(() => 503);
  assert.deepEqual(await f.source.getArchive(), []);
  f.advance(300_001);
  const restored = post("hello", {
    title: "Restored",
    body_html: "<p>New text.</p>",
  });
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [restored] : 503));
  assert.equal((await f.source.getArchive())[0].data.title, "Restored");
  assert.equal(f.shared.get(prefix + "denied:hello"), 1);
  assert.ok(f.shared.get(prefix + "post:hello").tombstone);
  for (const reader of [f.source, f.fresh()]) {
    assert.equal((await reader.getPosts())[0].data.title, "Restored");
    await assert.rejects(reader.getPost("hello"), ContentUnavailable);
  }
  f.routes(() => restored);
  const article = await f.source.getPost("hello");
  assert.notEqual(article.body, old.body);
  assert.equal(article.body, restored.body_html);
});

test("unknown URLs during an outage leave no access receipts", async () => {
  const f = fixture();
  await f.source.getArchive();
  f.advance(300_001);
  const keys = [...f.shared.keys()];
  f.routes(() => 503);
  for (let i = 0; i < 10; i++)
    await assert.rejects(f.source.getPost("missing-" + i), ContentUnavailable);
  assert.deepEqual([...f.shared.keys()], keys);
});

test("failed article denial writes leave reliable exclusion without blocking siblings", async () => {
  const f = fixture();
  const rows = [post("changed"), post("stable")];
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? rows : post("changed"),
  );
  const article = await f.source.getPost("changed");
  assert.ok(article);
  f.shared.delete(`burooj-writing-v1:${origin}:body:changed`);
  f.advance(1);
  const set = f.cache.set;
  let failures = 0;
  f.cache.set = (key, ...args) => {
    if (/:(access|post|denied):changed$/.test(key)) {
      failures++;
      throw new Error("denial store unavailable");
    }
    return set(key, ...args);
  };
  f.routes(() => 403);
  assert.equal(await f.fresh().getPost("changed"), null);
  f.cache.set = set;
  assert.equal(failures, 3);
  f.routes((url) =>
    url.pathname === "/api/v1/posts/stable" ? post("stable") : 503,
  );
  for (const reader of [f.source, f.fresh()]) {
    await expectStable(reader.getPosts());
    await expectStable(reader.getArchive());
    assert.equal((await reader.getPost("stable")).slug, "stable");
    await assert.rejects(reader.getPost("changed"), ContentUnavailable);
  }
  f.advance(300_001);
  f.routes((url) => (url.pathname === "/api/v1/archive" ? rows : 503));
  assert.equal((await f.source.getArchive()).length, 2);
  await assert.rejects(f.source.getPost("changed"), ContentUnavailable);
});

for (const failure of ["access", "publication", "revision", "body"]) {
  test(`Prism final check isolates ${failure} uncertainty`, async () => {
    const f = fixture();
    const changed = post("changed", {
      body_html: "<p>Old article</p>",
      cover_image: "https://covers.invalid/private.jpg",
    });
    const rows = [changed, post("stable")];
    f.routes((url) => (url.pathname === "/api/v1/archive" ? rows : changed));
    assert.equal((await f.source.getPost("changed")).body, changed.body_html);
    if (failure === "body") {
      f.advance(3_599_999);
      f.routes((url) => (url.pathname === "/api/v1/archive" ? rows : 503));
      await f.source.getArchive();
    }
    const get = f.cache.get;
    let revisions = 0;
    let intercepted = false;
    f.cache.get = async (key) => {
      if (key.endsWith(":revision") && ++revisions === 8) {
        if (failure === "revision") {
          intercepted = true;
          return null;
        }
        if (failure === "body") {
          intercepted = true;
          f.advance(1);
        }
      }
      if (revisions === 7 && key.endsWith(":access:changed")) {
        if (failure === "access") {
          intercepted = true;
          throw new Error("final access lookup failed");
        }
        if (failure === "publication") {
          intercepted = true;
          return { id: "unrelated" };
        }
      }
      return get(key);
    };
    const result = f.source.getPrismWriting("changed");
    if (failure === "revision") {
      await assert.rejects(result, ContentUnavailable);
    } else {
      const writing = await result;
      assert.equal(writing.entry, undefined);
      await expectStable(writing.posts);
      assert.doesNotMatch(
        JSON.stringify(writing),
        /changed|Old article|private\.jpg/,
      );
    }
    assert.equal(intercepted, true);
  });
}

test("a committed article reservation protects siblings even if every following write fails", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive"
      ? [post("changed"), post("stable")]
      : 403,
  );
  await f.source.getArchive();
  const set = f.cache.set;
  let pending = false;
  f.cache.set = async (key, value, options) => {
    if (pending) throw new Error("cache lost writes");
    await set(key, value, options);
    if (key.endsWith(":revision") && value?.withdrawing) pending = true;
  };
  assert.equal(await f.fresh().getPost("changed"), null);
  assert.ok(pending);
  f.cache.set = set;
  f.routes(() => 503);
  await expectStable(f.source.getPosts());
  await expectStable(f.fresh().getArchive());
});

test("silently dropped archive tombstones require a new complete walk before recovery", async () => {
  const f = fixture({ expire: true });
  const original = await f.source.getPost("hello");
  f.advance(300_001);
  const set = f.cache.set;
  f.cache.set = async (key, value, options) => {
    if (
      key.endsWith(":archive-denied") ||
      (key.endsWith(":publication") && value.tombstone)
    )
      return;
    await set(key, value, options);
  };
  f.routes(() => 403);
  await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  f.cache.set = set;
  f.advance(1);
  f.routes(() => 503);
  await assert.rejects(f.source.getPosts(), ContentUnavailable);
  await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  const replacement = post("hello", {
    title: "Replacement",
    body_html: "<p>Updated.</p>",
  });
  f.routes((url) => (url.pathname === "/api/v1/archive" ? [replacement] : 503));
  assert.equal((await f.fresh().getArchive())[0].data.title, replacement.title);
  assert.equal((await f.source.getPosts())[0].data.title, replacement.title);
  await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
  assert.equal((await f.fresh().getPrismWriting("hello")).entry, undefined);
  f.routes(() => replacement);
  const current = await f.fresh().getPost("hello");
  assert.notEqual(current.body, original.body);
  assert.equal(current.body, replacement.body_html);
});

for (const when of ["before", "after"]) {
  test(`evicting the archive denial ${when} recovery allows a later complete publication`, async () => {
    const f = fixture({ expire: true });
    await f.source.getPost("hello");
    f.advance(300_001);
    f.routes(() => 403);
    await assert.rejects(f.fresh().getArchive(), ContentUnavailable);

    const evict = () =>
      assert.ok(f.shared.delete(`burooj-writing-v1:${origin}:archive-denied`));
    if (when === "before") {
      evict();
      f.routes(() => 503);
      await assert.rejects(f.source.getPosts(), ContentUnavailable);
    }
    f.advance(1_000);
    const restored = post("hello", {
      title: "Restored",
      body_html: "<p>New text.</p>",
    });
    f.routes((url) =>
      url.pathname === "/api/v1/archive" ? [restored] : restored,
    );
    assert.equal((await f.fresh().getArchive())[0].data.title, restored.title);
    if (when === "after") evict();

    // Check the recovered snapshot and fresh walks up to the last
    // millisecond of the withdrawal reservation.
    let elapsed = 1_000;
    for (const at of [1_000, 301_001, 43_200_000, 86_399_999]) {
      f.advance(at - elapsed);
      elapsed = at;
      const reader = f.fresh();
      assert.equal((await reader.getArchive())[0].data.title, restored.title);
      assert.equal((await reader.getPosts())[0].data.title, restored.title);
      assert.equal((await reader.getPost("hello")).body, restored.body_html);
      assert.equal(
        (await reader.getPrismWriting("hello")).entry.body,
        restored.body_html,
      );
    }
  });
}

test("a new publication cannot settle a pending archive-wide denial", async () => {
  const f = fixture();
  await f.source.getArchive();
  f.advance(300_001);
  f.routes(() => 403);
  const pointer = pauseWrite(f, (key) => key.endsWith(":publication"));
  const denial = pauseWrite(f, (key) => key.endsWith(":archive-denied"));
  const old = assert.rejects(f.fresh().getArchive(), ContentUnavailable);
  try {
    await Promise.all([pointer.started, denial.started]);
    f.advance(1);
    f.routes(() => [post("stable")]);
    await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
    await assert.rejects(f.source.getPosts(), ContentUnavailable);
  } finally {
    pointer.release();
    denial.release();
    await old;
  }
  await checkRecovery(f);
});

for (const scope of ["article", "archive"]) {
  for (const failure of ["delayed", "failed"]) {
    test(`warm readers honor a pending ${scope} withdrawal with ${failure} revision writes`, async () => {
      const f = fixture();
      const article = scope === "article";
      f.routes((url) =>
        url.pathname === "/api/v1/archive"
          ? [post("changed"), post("stable")]
          : post("changed"),
      );
      assert.equal((await f.source.getArchive()).length, 2);
      if (!article) assert.ok((await f.source.getPost("changed")).body);

      f.advance(article ? 1 : 300_001);
      f.routes(() => 403);
      // The reservation survived. No subsequent write is visible to the reader.
      const set = f.cache.set;
      let reserved = false;
      f.cache.set = async (key, value, options) => {
        if (reserved && failure === "failed") throw new Error("write failed");
        await set(key, value, options);
        if (
          key.endsWith(
            article ? ":withdrawing:changed" : ":archive-withdrawing",
          )
        )
          reserved = true;
      };
      const marker = pauseWrite(
        f,
        (key, value) => key.endsWith(":revision") && value?.withdrawing,
      );
      const peer = f.fresh();
      const writer = article
        ? peer.getPost("changed")
        : assert.rejects(peer.getArchive(), ContentUnavailable);
      try {
        assert.match(
          await Promise.race([marker.started, writer]),
          /:revision$/,
        );
        assert.ok(reserved);
        if (failure === "failed") {
          marker.release();
          await writer;
          f.cache.set = set;
        }
        f.routes(() => 503);
        if (article) {
          await expectStable(f.source.getArchive());
          await expectStable(f.source.getPosts());
          await expectStable(
            f.source.getPrismWriting(null).then((r) => r.posts),
          );
        } else {
          await assert.rejects(f.source.getPost("changed"), ContentUnavailable);
          await assert.rejects(f.source.getArchive(), ContentUnavailable);
          await assert.rejects(f.source.getPosts(), ContentUnavailable);
        }
      } finally {
        marker.release();
        await writer;
      }
      if (failure === "delayed") await checkRecovery(f);
    });
  }
}

for (const [timing, name] of [
  [
    "normal",
    "a relisting must not inherit bodies across a surviving archive reservation",
  ],
  [
    "late",
    "a late archive reservation invalidates the body inherited by a newer listing",
  ],
  [
    "miss",
    "one missed archive reservation during a relisting cannot authorize old bytes",
  ],
]) {
  test(name, async () => {
    const f = fixture();
    const original = await f.source.getPost("hello");
    f.advance(300_001);
    const { set, get } = f.cache;
    f.cache.set = (key, value, options) => {
      if (
        key.endsWith(":archive-denied") ||
        (key.endsWith(":publication") && value.tombstone)
      )
        throw new Error("tombstones unavailable");
      return set(key, value, options);
    };
    const isReservation = (key) => key.endsWith(":archive-withdrawing");
    const delayed = timing === "late" && pauseWrite(f, isReservation);
    f.routes(() => 403);
    const denial = assert.rejects(f.fresh().getArchive(), ContentUnavailable);
    const reader = f.fresh();
    const changed = post("hello", {
      title: "Replacement",
      body_html: "<p>Updated.</p>",
    });
    try {
      if (delayed)
        assert.match(
          await Promise.race([delayed.started, denial]),
          /:archive-withdrawing$/,
        );
      else await denial;
      let missed = false;
      f.cache.get = async (key) => {
        if (timing === "miss" && !missed && isReservation(key)) {
          missed = true;
          return null;
        }
        return get(key);
      };
      f.advance(1);
      f.routes((url) => (url.pathname === "/api/v1/archive" ? [changed] : 503));
      assert.equal((await reader.getArchive())[0].data.title, "Replacement");
      assert.equal(missed, timing === "miss");
    } finally {
      if (delayed) delayed.release();
      await denial;
      Object.assign(f.cache, { set, get });
    }
    if (delayed) {
      // The earlier listing started after the 403 but inherited the old
      // body. A second walk clears the pending revision, not that history.
      f.advance(300_001);
      assert.equal((await reader.getArchive())[0].data.title, changed.title);
    }
    for (const source of [reader, f.source, f.fresh()]) {
      await assert.rejects(source.getPost("hello"), ContentUnavailable);
      const result = await source.getPrismWriting("hello");
      assert.equal(result.entry, undefined);
      assert.ok(!JSON.stringify(result).includes(original.body));
    }
    f.routes(() => changed);
    assert.equal((await reader.getPost("hello")).body, changed.body_html);
  });
}

for (const [method, lastRead] of [
  ["getArchive", 2],
  ["getPost", 4],
  ["getPrismWriting", 8],
]) {
  for (const scope of ["article", "archive", "sibling"]) {
    if (scope === "sibling" && method !== "getPrismWriting") continue;
    test(`${method} rechecks the ${scope} reservation made during the final revision read`, async () => {
      const f = fixture();
      f.routes((url) =>
        url.pathname === "/api/v1/archive" ? [post(), post("stable")] : post(),
      );
      assert.ok((await f.source.getPost("hello")).body);
      f.shared.delete(`burooj-writing-v1:${origin}:body:hello`);
      const archive = scope === "archive";
      f.advance(archive ? 299_999 : 1);
      let reads = 0;
      const tail = pauseCache(
        f,
        "get",
        (key) => key.endsWith(":revision") && ++reads === lastRead,
      );
      const reading = f.source[method]("hello").catch((error) => {
        if (!(error instanceof ContentUnavailable)) throw error;
        return null;
      });
      const set = f.cache.set;
      let reserved = false;
      try {
        assert.match(await Promise.race([tail.started, reading]), /:revision$/);
        f.advance(2);
        f.routes(() => 403);
        f.cache.set = async (key, ...args) => {
          if (reserved) throw new Error("lost follow-up write");
          await set(key, ...args);
          if (
            key.includes(":withdrawing:") ||
            key.endsWith(":archive-withdrawing")
          )
            reserved = true;
        };
        if (archive)
          await assert.rejects(f.fresh().getArchive(), ContentUnavailable);
        else
          assert.equal(
            await f.fresh().getPost(scope === "sibling" ? "stable" : "hello"),
            null,
          );
        assert.ok(reserved);
        f.routes(() => 503);
      } finally {
        f.cache.set = set;
        tail.release();
      }
      const result = await reading;
      if (archive || method === "getPost") assert.equal(result, null);
      else if (result) {
        const posts = result.posts ?? result;
        assert.deepEqual(
          posts.map((p) => p.slug),
          [scope === "sibling" ? "hello" : "stable"],
        );
        if (scope === "article") assert.ok(!result.entry);
      }
    });
  }
}

test("a scoped revision alone withholds its article and keeps verified siblings", async () => {
  const f = fixture();
  f.routes((url) =>
    url.pathname === "/api/v1/archive" ? [post(), post("stable")] : post(),
  );
  const old = await f.source.getPost("hello");
  f.shared.delete(`burooj-writing-v1:${origin}:body:hello`);
  f.advance(1);
  const set = f.cache.set;
  f.cache.set = async (key, value, options) => {
    if (key.endsWith(":revision") && value?.withdrawing)
      await set(key, value, options);
  };
  f.routes(() => 403);
  assert.equal(await f.fresh().getPost("hello"), null);
  assert.equal(
    f.shared.get(`burooj-writing-v1:${origin}:revision`).slug,
    "hello",
  );
  f.cache.set = set;
  f.routes(() => 503);
  for (const reader of [f.source, f.fresh()]) {
    await assert.rejects(reader.getPost("hello"), ContentUnavailable);
    await expectStable(reader.getArchive());
    await expectStable(reader.getPosts());
    const result = await reader.getPrismWriting("hello");
    await expectStable(result.posts);
    assert.ok(!JSON.stringify(result).includes(old.body));
    assert.ok(!result.entry);
  }
});

for (const middle of [[], [post("newest")]]) {
  test(`an advancing cursor crosses a ${middle.length ? "duplicate" : "blank"} page`, async () => {
    const f = fixture();
    const pages = new Map([
      [null, { posts: [post("newest")], nextCursor: "first" }],
      ["first", { posts: middle, nextCursor: "second" }],
      ["second", { posts: [post("oldest")], nextCursor: null }],
    ]);
    f.routes((url) => pages.get(url.searchParams.get("cursor")));
    assert.deepEqual(
      (await f.source.getArchive()).map((p) => p.slug),
      ["newest", "oldest"],
    );
    assert.equal(f.requests.length, 3);
  });
}

for (const peer of ["stale archive", "second denial"]) {
  test(`a ${peer} cannot erase the only withdrawal marker`, async () => {
    const f = fixture();
    const rows = [post(), post("stable"), post("other")];
    const listing = (url) =>
      url.pathname === "/api/v1/archive" ? rows : post();
    f.routes(listing);
    const old = await f.source.getPost("hello");
    const refresh = peer === "stale archive";
    f.advance(refresh ? 300_001 : 1);
    const started = Promise.withResolvers();
    const page = Promise.withResolvers();
    let walk;
    if (refresh) {
      f.routes(() => {
        started.resolve();
        return page.promise;
      });
      walk = f.fresh().getArchive();
      await started.promise;
      f.advance(1);
    }
    const prefix = `burooj-writing-v1:${origin}:`;
    f.shared.delete(prefix + "body:hello");
    const set = f.cache.set;
    const paused = Promise.withResolvers();
    const finish = Promise.withResolvers();
    let waiting = 0;
    f.cache.set = async (key, value, options) => {
      if (refresh) {
        if (key.endsWith(":revision") && value?.withdrawing)
          await set(key, value, options);
        return;
      }
      if (key.endsWith(":withdrawing:hello")) return;
      if (/:(post|denied|access):hello$/.test(key)) {
        if (++waiting === 3) paused.resolve();
        await finish.promise;
      }
      return set(key, value, options);
    };
    f.routes((url) => (url.pathname === "/api/v1/archive" ? 503 : 403));
    const denied = f.fresh().getPost("hello");
    try {
      if (refresh) assert.equal(await denied, null);
      else await paused.promise;
      assert.equal(f.shared.get(prefix + "revision").slug, "hello");
      if (refresh) {
        f.cache.set = set;
        page.resolve(rows);
      } else {
        assert.equal(await f.fresh().getPost("other"), null);
      }
      f.routes(() => 503);
      const expected = refresh ? ["stable", "other"] : ["stable"];
      const slugs = (posts) => posts.map((p) => p.slug);
      if (walk) assert.deepEqual(slugs(await walk), expected);
      assert.deepEqual(slugs(await f.fresh().getArchive()), expected);
      await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
      const prism = await f.source.getPrismWriting("hello");
      assert.ok(!JSON.stringify(prism).includes(old.body));
      assert.deepEqual(
        prism.posts.map((p) => p.slug),
        expected,
      );
    } finally {
      f.cache.set = set;
      page.resolve(rows);
      finish.resolve();
      await Promise.all([walk, denied]);
    }
    f.advance(300_001);
    f.routes((url) => (url.pathname === "/api/v1/archive" ? rows : 503));
    assert.equal((await f.fresh().getArchive()).length, 3);
    await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
    f.routes(() => post("hello", { body_html: "<p>Restored</p>" }));
    assert.equal((await f.source.getPost("hello")).body, "<p>Restored</p>");
  });
}

test("complete cache expiry cannot turn an omitted post into a new RSS publication", async () => {
  const f = fixture({ expire: true });
  assert.ok(await f.source.getPost("hello"));
  f.advance(300_001);
  f.routes(() => [post("stable")]);
  await expectStable(f.fresh().getArchive());
  f.advance(24 * 3_600_000 + 1);
  f.routes((url) => (url.pathname === "/feed" ? rss() : 503));
  const cold = f.fresh();
  await assert.rejects(cold.getPosts(), ContentUnavailable);
  await assert.rejects(cold.getPost("hello"), ContentUnavailable);
  await assert.rejects(cold.getArchive(), ContentUnavailable);
  const prism = await cold.getPrismWriting("hello");
  assert.equal(prism.entry, undefined);
  assert.equal(prism.posts, undefined);
  f.routes((url) => (url.pathname === "/api/v1/posts/hello" ? post() : 503));
  assert.equal((await cold.getPost("hello")).slug, "hello");
});

for (const status of [400, 404, 410]) {
  test(`legacy offset ${status} keeps the complete snapshot and direct articles`, async () => {
    const f = fixture();
    const first = Array.from({ length: 12 }, (_, i) => post(`post-${i}`));
    let next = [post()];
    f.routes((url) => {
      if (url.pathname === "/api/v1/posts/hello") return post();
      if (url.pathname !== "/api/v1/archive") return 503;
      return url.searchParams.get("offset") === "12" ? next : first;
    });
    const complete = await f.source.getArchive();
    assert.equal(complete.length, 13);
    f.advance(300_001);
    next = status;
    assert.deepEqual(await f.source.getArchive(), complete);
    assert.deepEqual(await f.fresh().getPosts(), complete);
    assert.equal((await f.fresh().getPost("hello")).body, post().body_html);
    f.advance(3_299_999);
    await assert.rejects(f.source.getArchive(), ContentUnavailable);
    next = 403;
    await assert.rejects(f.fresh().getPost("hello"), ContentUnavailable);
  });
}

test("a missing snapshot receipt requires a new walk despite a live grant", async () => {
  const f = fixture();
  const rows = [post("changed"), post("stable")];
  f.routes(() => rows);
  assert.equal((await f.source.getArchive()).length, 2);
  f.advance(300_001);
  const get = f.cache.get;
  let missed = false;
  f.cache.get = (key) => {
    if (!missed && key.endsWith(":access:changed")) {
      missed = true;
      return null;
    }
    return get(key);
  };
  let walks = 0;
  f.routes(() => (++walks === 1 ? rows : [rows[1]]));
  await expectStable(f.source.getArchive());
  assert.equal(walks, 2);
  await expectStable(f.fresh().getPosts());
  assert.equal(walks, 2);
});

test("a missing cursor page preserves only the previous complete archive until expiry", async () => {
  for (const status of [404, 410]) {
    const f = fixture();
    f.routes(() => [post("stable"), post("withdrawn")]);
    assert.equal((await f.source.getArchive()).length, 2);
    f.advance(300_001);
    f.routes((url) =>
      url.searchParams.has("cursor")
        ? status
        : {
            posts: [
              post("partial"),
              post("withdrawn", { audience: "only_paid" }),
            ],
            nextCursor: "missing",
          },
    );
    await expectStable(f.source.getArchive());
    await expectStable(f.fresh().getPosts());
    f.advance(3_299_999);
    await assert.rejects(f.source.getArchive(), ContentUnavailable);
    f.routes(() => status);
    await assert.rejects(f.fresh().getPosts(), ContentUnavailable);
  }
});

for (const cause of ["article 404", "interrupted exclusion"]) {
  test(`RSS cannot restore withdrawn content after ${cause} expires`, async () => {
    const f = fixture({ expire: true });
    const stable = post("stable");
    f.routes(() => [post(), stable]);
    assert.equal((await f.source.getArchive()).length, 2);
    f.advance(300_001);
    if (cause === "article 404") {
      f.routes((url) =>
        url.pathname === "/api/v1/archive" ? [post(), stable] : 404,
      );
      assert.equal(await f.fresh().getPost("hello"), null);
    } else {
      f.routes((url) =>
        url.searchParams.has("cursor")
          ? 503
          : {
              posts: [post("hello", { audience: "only_paid" })],
              nextCursor: "more",
            },
      );
    }
    await expectStable(f.fresh().getArchive());

    // Keep the archive live while the independent denial records expire.
    const replacement = post("hello", {
      title: "Replacement",
      body_html: "<p>New text.</p>",
    });
    const old = recentFeed("hello", "stable").replace(
      "Public feed content.",
      "Withdrawn text",
    );
    f.routes((url) =>
      url.pathname === "/api/v1/archive"
        ? [replacement, stable]
        : url.pathname === "/feed"
          ? old
          : 503,
    );
    for (const elapsed of [300_001, 23 * 3_600_000, 3_600_000]) {
      f.advance(elapsed);
      assert.equal((await f.fresh().getArchive())[0].data.title, "Replacement");
    }
    assert.equal(
      await f.cache.get(`burooj-writing-v1:${origin}:denied:hello`),
      undefined,
    );
    await assert.rejects(f.fresh().getPost("hello"), ContentUnavailable);
    const prism = await f.fresh().getPrismWriting("hello");
    assert.equal(prism.entry, undefined);
    await expectStable(prism.posts);

    // An RSS summary must not put the previous title back either.
    f.advance(3_600_001);
    f.routes((url) => (url.pathname === "/feed" ? old : 503));
    await expectStable(f.fresh().getPosts());
    f.routes((url) =>
      url.pathname === "/api/v1/posts/hello" ? replacement : 503,
    );
    assert.equal(
      (await f.fresh().getPost("hello")).body,
      replacement.body_html,
    );
  });
}

async function omittedByPeer(loss) {
  const f = fixture({ expire: true });
  f.routes((url) =>
    url.pathname === "/api/v1/posts/changed" ? post("changed") : 503,
  );
  assert.ok(await f.source.getPost("changed"));
  f.advance(loss === "receipt expiry" ? 23 * 3_600_000 : 1);
  f.routes(() => [post("stable")]);
  await expectStable(f.fresh().getArchive());
  return f;
}

for (const loss of ["intact", "receipt miss", "receipt expiry"]) {
  test(`RSS after omission cannot restore an absent summary (${loss})`, async () => {
    const f = await omittedByPeer(loss);
    f.advance(3_600_001);
    const access = `burooj-writing-v1:${origin}:access:changed`;
    const original = f.shared.get(access);
    if (loss === "receipt miss") {
      const get = f.cache.get;
      f.cache.get = (key) => {
        if (key !== access) return get(key);
        f.cache.get = get;
        return null;
      };
    }
    const feed = recentFeed("changed", "recent", "stable");
    f.routes((url) => (url.pathname === "/feed" ? feed : 503));
    for (const reader of [f.source, f.fresh()]) {
      const posts = await reader.getPosts();
      assert.ok(
        !posts.some(({ slug }) => slug === "changed"),
        "no omitted summary",
      );
      await expectStable(posts);
      assert.deepEqual(f.shared.get(access), original);
    }
    for (const reader of [f.source, f.fresh()])
      await assert.rejects(reader.getPost("changed"), ContentUnavailable);
    // No feed item can certify itself. The public post endpoint still can.
    f.routes((url) =>
      url.pathname === "/api/v1/posts/recent" ? post("recent") : 503,
    );
    assert.equal((await f.fresh().getPost("recent")).slug, "recent");
  });
}

for (const loss of ["body eviction", "body expiry", "publication eviction"]) {
  test(`RSS after omission cannot supply relisted text (${loss})`, async () => {
    const f = await omittedByPeer(loss);
    f.advance(loss === "body expiry" ? 3_600_001 : 300_001);
    if (loss === "body eviction")
      assert.ok(f.shared.delete(`burooj-writing-v1:${origin}:body:changed`));
    if (loss === "publication eviction") {
      assert.ok(f.shared.delete(`burooj-writing-v1:${origin}:publication`));
      assert.ok(f.shared.delete(`burooj-writing-v1:${origin}:body:changed`));
    }
    const replacement = post("changed", {
      title: "New title",
      body_html: "<p>New text</p>",
    });
    const feed = recentFeed("changed", "stable");
    f.routes((url) =>
      url.pathname === "/api/v1/archive"
        ? [replacement, post("stable")]
        : url.pathname === "/feed"
          ? feed
          : 503,
    );
    assert.equal((await f.fresh().getArchive())[0].data.title, "New title");
    for (const reader of [f.fresh(), f.source]) {
      await assert.rejects(reader.getPost("changed"), ContentUnavailable);
      const prism = await reader.getPrismWriting("changed");
      assert.equal(prism.entry, undefined);
      await expectStable(prism.posts);
    }
    // Further walks must preserve the interruption. A late feed still
    // cannot supply its old title or body.
    f.advance(300_001);
    await f.fresh().getArchive();
    f.advance(3_600_001);
    f.routes((url) => (url.pathname === "/feed" ? feed : 503));
    if (loss === "publication eviction")
      await assert.rejects(f.fresh().getPosts(), ContentUnavailable);
    else await expectStable(f.fresh().getPosts());
    await assert.rejects(f.fresh().getPost("changed"), ContentUnavailable);
    f.routes((url) =>
      url.pathname === "/api/v1/posts/changed" ? replacement : 503,
    );
    assert.equal(
      (await f.fresh().getPost("changed")).body,
      replacement.body_html,
    );
  });
}

for (const state of [
  "pending",
  "completed",
  "completed during an older walk",
]) {
  test(`a delayed revision cannot restore a withdrawal (${state})`, async () => {
    const completed = state !== "pending";
    const f = fixture();
    const rows = [post(), post("stable"), post("other")];
    f.routes((url) => (url.pathname === "/api/v1/archive" ? rows : post()));
    const old = await f.source.getPost("hello");
    f.advance(300_001);
    const page = Promise.withResolvers();
    let earlier;
    if (state === "completed during an older walk") {
      const fetching = Promise.withResolvers();
      f.routes(() => {
        fetching.resolve();
        return page.promise;
      });
      earlier = f.fresh().getArchive();
      await fetching.promise;
      f.advance(1);
    }
    f.routes((url) => (url.pathname === "/api/v1/archive" ? 503 : 403));

    // Hold an unrelated writer after it has read the previous revision.
    const delayed = pauseWrite(
      f,
      (key, value) => key.endsWith(":revision") && value.slug === "other",
    );
    const other = f.fresh().getPost("other");
    const paused = Promise.withResolvers();
    const release = Promise.withResolvers();
    let denied;
    try {
      assert.match(await Promise.race([delayed.started, other]), /:revision$/);
      const set = f.cache.set;
      let count = 0;
      f.cache.set = async (key, value, options) => {
        if (key.endsWith(":withdrawing:hello")) return;
        if (/:(post|access|denied):hello$/.test(key)) {
          if (completed) return;
          if (++count === 3) paused.resolve();
          await release.promise;
        }
        return set(key, value, options);
      };
      denied = f.fresh().getPost("hello");
      if (completed) assert.equal(await denied, null);
      else await paused.promise;
      assert.equal(
        f.shared.get(`burooj-writing-v1:${origin}:revision`).slug,
        "hello",
      );
      f.cache.set = set;
      delayed.release();
      assert.equal(await other, null);

      f.routes(() => 503);
      if (earlier) {
        page.resolve(rows);
        await checkOmission(earlier);
      }
      await checkOmission(f.fresh().getArchive());
      for (const reader of [f.source, f.fresh()]) {
        await expectStable(reader.getPosts());
        await assert.rejects(reader.getPost("hello"), ContentUnavailable);
        const prism = await reader.getPrismWriting("hello");
        assert.ok(!prism.entry);
        assert.ok(!JSON.stringify(prism).includes(old.body));
        await expectStable(prism.posts);
      }
    } finally {
      release.resolve();
      delayed.release();
      page.resolve(rows);
      await Promise.all([denied, other, earlier?.catch(() => {})]);
    }
    if (completed) {
      // An expired listing may fall back to RSS, but the feed cannot
      // create a replacement grant for the missing article.
      f.advance(3_600_001);
      const feed = recentFeed("hello", "stable");
      f.routes((url) => (url.pathname === "/feed" ? feed : 503));
      await expectStable(f.fresh().getPosts());
      await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
    }
    f.advance(300_001);
    f.routes((url) => (url.pathname === "/api/v1/archive" ? rows : 503));
    assert.equal((await f.fresh().getArchive()).length, 3);
    await assert.rejects(f.source.getPost("hello"), ContentUnavailable);
    f.routes(() => post("hello", { body_html: "<p>Fresh.</p>" }));
    assert.equal((await f.source.getPost("hello")).body, "<p>Fresh.</p>");
  });
}
