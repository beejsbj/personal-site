import { articleHash, sanitizeSubstackHtml } from "./substack-html.mjs";

export class ContentUnavailable extends Error {}
class SourceError extends ContentUnavailable {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$/;
const FRESH = 300_000;
const MAX_STALE = 3_600_000;

/** Sanitises a post body whose links still belong to the publication at
 * `origin`. Source-relative links resolve against the post's Substack URL;
 * links to posts in `onSite` become local `/writing/<slug>` routes, with the
 * fragment namespaced like the target post's sanitised ids. */
function sanitizeBody(html, { origin, canonical, onSite = new Set() }) {
  return sanitizeSubstackHtml(html, {
    baseUrl: canonical,
    rewriteHref: (href) => {
      try {
        const url = new URL(href);
        const target = url.pathname.match(/^\/p\/([\w-]+)\/?$/)?.[1];
        return url.origin === origin && onSite.has(target)
          ? `/writing/${target}${articleHash(url.hash)}`
          : href;
      } catch {
        return href;
      }
    },
  });
}

/** Public-only content source. Cache entries carry timestamps independently of
 * cache storage TTL; a failed request never renews a stale entry's lifetime. */
export function createSubstackSource({
  origin,
  fetcher = fetch,
  cache,
  now = Date.now,
}) {
  const base = new URL(origin).origin;
  const memory = new Map();
  const pending = new Map();
  const key = (part) => `burooj-writing-v1:${base}:${part}`;
  // Keep payload writes separate from the two denial records. Older
  // post: entries can still carry a denial date, but never supply a body.
  const payloadKey = (part) => key(part.replace(/^post:/, "body:"));
  // A denial must outlive both the 512-entry body cache and a later
  // successful body fetch. Only a newer complete walk restores list metadata.
  const denied = new Map();
  let lastComplete;
  const ttl = MAX_STALE / 1000;
  async function inBatches(items, fn) {
    for (let i = 0; i < items.length; i += 16)
      await Promise.all(items.slice(i, i + 16).map(fn));
  }
  const began = (entry) => entry.started ?? entry.at;
  const age = (entry) => now() - began(entry);
  async function refreshDenial(slug) {
    let at;
    let failed = false;
    try {
      at = await cache?.get(key(`denied:${slug}`));
    } catch {
      failed = true;
    }
    // A delayed marker write can overwrite a newer marker, or vice versa
    // for a body. Neither cache key can vouch for the other.
    try {
      const post = await cache?.get(key(`post:${slug}`));
      const latest = post?.tombstone ? post.at : post?.deniedAt;
      if (Number.isFinite(latest)) at = Math.max(at ?? -Infinity, latest);
    } catch {
      failed = true;
    }
    if (Number.isFinite(at) && at > (denied.get(slug) ?? -Infinity))
      denied.set(slug, at);
    return !failed;
  }
  async function discardBody(slug) {
    try {
      await cache?.delete(key(`body:${slug}`));
    } catch {
      // The denial records protect readers even if eviction fails.
    }
  }
  async function revoke(slugs, at = now()) {
    for (const slug of slugs)
      denied.set(slug, Math.max(at, denied.get(slug) ?? at));
    await inBatches([...slugs], async (slug) => {
      await forget(`post:${slug}`, denied.get(slug) ?? at);
      await discardBody(slug);
      // A peer may have recorded a later denial while the tombstone
      // write was suspended. Never propagate the old time to both keys.
      await refreshDenial(slug);
      try {
        const marker = key(`denied:${slug}`);
        const sent = denied.get(slug) ?? at;
        await cache?.set(marker, sent, { ttl });
        // The marker can itself arrive late. Carry a newer tombstone
        // forward once before another delayed writer can replace it.
        await refreshDenial(slug);
        const latest = denied.get(slug);
        if (latest > sent) await cache?.set(marker, latest, { ttl });
      } catch {
        // The independent body tombstone still records this denial.
      }
    });
  }
  async function listedPosts(snapshot, requireComplete) {
    const started = began(snapshot);
    const cutoff = now() - MAX_STALE;
    for (const [slug, at] of denied) if (at <= cutoff) denied.delete(slug);
    // A peer can persist a denial while global invalidation fails. Check
    // the records themselves, including on warm snapshots and RSS reads.
    const unresolved = new Set();
    if (cache) {
      await inBatches(snapshot.value, async (post) => {
        if (!(await refreshDenial(post.slug))) unresolved.add(post.slug);
      });
    }
    // A known denial is an exclusion. A failed lookup alone cannot
    // establish that a sitemap with this slug missing is complete.
    if (requireComplete) {
      for (const slug of unresolved)
        if ((denied.get(slug) ?? -Infinity) < started)
          throw new ContentUnavailable("Archive access could not be verified.");
    }
    return snapshot.value.filter(
      (p) =>
        !unresolved.has(p.slug) && (denied.get(p.slug) ?? -Infinity) < started,
    );
  }
  async function read(part) {
    const entry = await readCache(part);
    if (part.startsWith("post:")) {
      const at = denied.get(part.slice(5));
      if (at !== undefined && (!entry || began(entry) <= at))
        return { at, tombstone: true };
    }
    return entry;
  }
  // A slow continuation or cache write must not replace a later
  // complete omission. Keep a second copy while replacing the first,
  // and compare walk starts, never the order the writes finished.
  const archiveKeys = [key("archive"), key("archive-confirmed")];
  async function latestArchive(latest) {
    if (!cache) return latest;
    for (const name of archiveKeys) {
      try {
        const candidate = await cache.get(name);
        if (
          candidate &&
          (!latest ||
            began(candidate) > began(latest) ||
            (began(candidate) === began(latest) && candidate.tombstone))
        )
          latest = candidate;
      } catch {
        // The other copy and per-slug denials still apply.
      }
    }
    return latest;
  }
  async function publishArchive(entry) {
    if (cache) {
      for (const name of archiveKeys) {
        entry = await latestArchive(entry);
        try {
          await cache.set(name, entry, { ttl });
        } catch {
          // The warm copy retains its original freshness bound.
        }
      }
      entry = await latestArchive(entry);
    }
    remember("archive", entry);
    return entry;
  }
  async function readCache(part) {
    const local = memory.get(part);
    if (part === "archive") {
      const current = await latestArchive(local ?? lastComplete);
      if (current) remember(part, current);
      return current;
    }
    if (local && age(local) < FRESH) return local;
    try {
      const shared = await cache?.get(payloadKey(part));
      if (shared && (!local || shared.at > local.at)) {
        remember(part, shared);
        return shared;
      }
    } catch {
      /* Cache failure must not take down the source. */
    }
    return local;
  }
  function remember(part, entry) {
    memory.delete(part);
    memory.set(part, entry);
    while (memory.size > 512) memory.delete(memory.keys().next().value);
  }
  async function write(part, value, started) {
    const entry = { at: now(), value, started };
    if (part === "archive") {
      const current = await publishArchive(entry);
      if (current.tombstone)
        throw new SourceError("Archive access has not been restored.", 403);
      return current;
    }
    remember(part, entry);
    try {
      await cache?.set(payloadKey(part), entry, { ttl });
    } catch {
      /* Warm-process cache still works if the shared cache is unavailable. */
    }
    return entry;
  }
  async function forget(part, at = now()) {
    // A deletion alone can fail and allow a later shared-cache read to resurrect
    // an old body. Keep a warm tombstone and publish it to the shared cache.
    const entry = { at, tombstone: true };
    if (part === "archive") return publishArchive(entry);
    remember(part, entry);
    try {
      await cache?.set(key(part), entry, { ttl });
    } catch {
      // Do not delete a peer's post tombstone on a failed denial write.
      if (part.startsWith("post:")) return;
      try {
        await cache?.delete(key(part));
      } catch {
        /* warm tombstone remains */
      }
    }
  }
  // Check again before committing a body or falling back to stale bytes.
  // Another reader may have observed a denial while the API or RSS was pending.
  async function loadBody(slug, load) {
    const before = denied.get(slug);
    let value, failure;
    try {
      value = await load();
    } catch (error) {
      failure = error;
    }
    await refreshDenial(slug);
    if (denied.get(slug) !== before)
      throw new SourceError("Post access changed during fetch.", 403);
    if (failure) throw failure;
    return value;
  }
  // A peer may have omitted and then relisted this slug since its
  // body was cached. New metadata cannot authorize old bytes.
  const needsFreshBody = (entry) =>
    entry &&
    !entry.tombstone &&
    lastComplete &&
    began(entry) < began(lastComplete);
  async function cached(part, load, { stale = true } = {}) {
    if (pending.has(part)) return pending.get(part);
    const promise = (async () => {
      const slug = part.startsWith("post:") ? part.slice(5) : null;
      const entry = await read(part);
      const previous = slug && needsFreshBody(entry) ? undefined : entry;
      if (previous && !previous.tombstone && age(previous) < FRESH)
        return previous;
      try {
        // A walk that began before a denial cannot undo it just by finishing later.
        const started = now();
        const value = slug
          ? await loadBody(slug, load)
          : await load(previous?.value);
        return await write(part, value, started);
      } catch (error) {
        // A later network failure cannot lift an earlier archive denial.
        if (part === "archive" && previous?.tombstone)
          throw new SourceError("Archive access has not been restored.", 403);
        // Known 4xx/deletion/private responses must never reveal an old public body.
        const transient =
          !(error instanceof SourceError) ||
          error.status === 429 ||
          error.status >= 500;
        if (
          stale &&
          transient &&
          previous &&
          !previous.tombstone &&
          age(previous) < MAX_STALE
        )
          return previous;
        if (!transient) {
          if (slug) await revoke([slug]);
          else await forget(part);
        }
        throw error;
      }
    })();
    pending.set(part, promise);
    try {
      return await promise;
    } finally {
      pending.delete(part);
    }
  }
  async function text(path) {
    const url = new URL(path, base);
    let response;
    try {
      response = await fetcher(url, {
        headers: {
          "user-agent": "burooj.dev public writing (+https://burooj.dev)",
        },
        signal: AbortSignal.timeout(6000),
        redirect: "error",
      });
    } catch {
      throw new ContentUnavailable("Substack could not be reached.");
    }
    if (!response.ok)
      throw new SourceError(
        `Substack returned ${response.status}.`,
        response.status,
      );
    const result = await response.text();
    if (result.length > 2_000_000)
      throw new ContentUnavailable(
        "Substack response exceeded the content limit.",
      );
    return result;
  }
  async function json(path) {
    try {
      return JSON.parse(await text(path));
    } catch (error) {
      if (error instanceof SourceError || error instanceof ContentUnavailable)
        throw error;
      throw new ContentUnavailable("Substack returned invalid JSON.");
    }
  }
  const published = (post) =>
    post.audience === "everyone" &&
    (post.is_published === undefined || post.is_published === true);
  function metadata(post) {
    const date = new Date(post.post_date);
    if (
      typeof post.slug !== "string" ||
      !SLUG.test(post.slug) ||
      typeof post.post_date !== "string" ||
      typeof post.title !== "string" ||
      !post.title.trim() ||
      !Number.isFinite(date.getTime())
    ) {
      throw new ContentUnavailable("Substack post metadata changed shape.");
    }
    const plain = (value) =>
      sanitizeSubstackHtml(typeof value === "string" ? value : "").text;
    const subtitle = plain(post.subtitle);
    const description = plain(post.description) || subtitle;
    let cover;
    try {
      const url = new URL(post.cover_image);
      if (url.protocol === "https:") cover = url.href;
    } catch {
      /* optional */
    }
    return {
      id: post.slug,
      slug: post.slug,
      data: {
        title: post.title.trim(),
        subtitle: subtitle || undefined,
        date: date.toISOString(),
        canonical: `${base}/p/${post.slug}`,
        cover,
        description: description.slice(0, 200),
      },
    };
  }
  // A partial walk cannot establish publication, but an explicit denial
  // takes effect immediately, even when the next page is unreachable.
  async function archive(previous = []) {
    const started = now();
    const excluded = new Set();
    const posts = await walkArchive(excluded);
    const listed = new Set(posts.map((post) => post.slug));
    const omitted = new Set();
    for (const post of previous)
      if (!listed.has(post.slug)) omitted.add(post.slug);
    // A public direct read can predate the first complete list.
    for (const [part, entry] of memory) {
      if (
        !part.startsWith("post:") ||
        entry.tombstone ||
        began(entry) > started
      )
        continue;
      const slug = part.slice(5);
      if (!listed.has(slug)) omitted.add(slug);
    }
    for (const slug of excluded) omitted.delete(slug);
    if (omitted.size) await revoke(omitted, started);
    return posts;
  }
  async function walkArchive(excluded) {
    const result = new Map();
    const seen = new Set();
    const cursors = new Set();
    const limit = 12;
    let cursor;
    let legacy;
    for (let pageNumber = 0; pageNumber * limit < 10_000; pageNumber++) {
      const params = new URLSearchParams({ sort: "new", limit: String(limit) });
      if (cursor) params.set("cursor", cursor);
      else if (legacy) params.set("offset", String(pageNumber * limit));
      const response = await json(`/api/v1/archive?${params}`);
      // Older publications return arrays. Never switch pagination protocols
      // mid-walk or infer the end of a cursor archive from its page length.
      const arrayPage = Array.isArray(response);
      legacy ??= arrayPage;
      const page = arrayPage ? response : response?.posts;
      // An unrelated malformed item must not hide a sibling's revocation.
      // Scan the entire supplied page before rejecting any of its metadata.
      // Missing audience invalidates the walk below without itself revoking
      // an older confirmed copy. A negative publication flag still revokes.
      if (Array.isArray(page)) {
        const deniedHere = new Set();
        for (const post of page) {
          if (
            typeof post?.slug === "string" &&
            SLUG.test(post.slug) &&
            ((post.audience !== undefined && post.audience !== "everyone") ||
              (post.is_published !== undefined && post.is_published !== true))
          ) {
            excluded.add(post.slug);
            deniedHere.add(post.slug);
          }
        }
        if (deniedHere.size) await revoke(deniedHere);
      }
      if (legacy !== arrayPage || !Array.isArray(page) || page.length > limit)
        throw new ContentUnavailable("Substack archive changed shape.");
      const next = legacy ? null : response.nextCursor;
      let discovered = 0;
      for (const post of page) {
        if (
          !post ||
          typeof post !== "object" ||
          typeof post.audience !== "string" ||
          (post.is_published !== undefined &&
            typeof post.is_published !== "boolean")
        )
          throw new ContentUnavailable("Substack archive changed shape.");
        const entry = metadata(post);
        if (!seen.has(entry.slug)) discovered += 1;
        seen.add(entry.slug);
        // Overlapping pages can straddle an access change. Denial wins
        // regardless of which copy arrived first.
        if (!published(post)) {
          if (result.has(entry.slug)) discovered += 1;
          result.delete(entry.slug);
        } else if (!excluded.has(entry.slug)) result.set(entry.slug, entry);
      }
      if (next !== null) {
        if (typeof next !== "string" || !next.trim() || cursors.has(next))
          throw new ContentUnavailable("Invalid or repeated archive cursor.");
        cursors.add(next);
        cursor = next;
      }
      const done = legacy ? page.length < limit : next === null;
      if (discovered === 0 && !done)
        throw new ContentUnavailable(
          "Substack archive pagination repeated a page.",
        );
      if (done)
        return [...result.values()].sort((a, b) =>
          b.data.date.localeCompare(a.data.date),
        );
    }
    throw new ContentUnavailable(
      "Substack archive pagination did not terminate.",
    );
  }
  async function feed(onSite) {
    return parseFeed(await text("/feed"), base, { onSite });
  }
  async function visibleFeed(snapshot) {
    // RSS can never restore publication or clear an article tombstone.
    // Validate metadata without loading any cached article payloads.
    const visible = await listedPosts(snapshot, false);
    if (age(snapshot) >= MAX_STALE)
      throw new ContentUnavailable("The fallback feed expired.");
    return visible
      .filter(
        ({ slug }) =>
          !denied.has(slug) && !memory.get(`post:${slug}`)?.tombstone,
      )
      .map(({ body, ...post }) => post);
  }
  async function completeIndex(requireComplete = false) {
    const snapshot = await cached("archive", archive);
    const posts = await listedPosts(snapshot, requireComplete);
    // Shared reads can cross either freshness boundary.
    const elapsed = age(snapshot);
    if (elapsed >= MAX_STALE)
      throw new ContentUnavailable("Archive took too long to refresh.");
    if (!lastComplete || began(snapshot) > began(lastComplete))
      lastComplete = snapshot;
    return { posts, snapshot, authoritative: elapsed < FRESH };
  }
  async function getIndex() {
    try {
      return await completeIndex();
    } catch (error) {
      // The official feed is a recent-post fallback, never a full-history claim.
      // Do not substitute it for an authoritative access-denied archive response.
      if (
        error instanceof SourceError &&
        error.status < 500 &&
        error.status !== 429
      )
        throw new ContentUnavailable(error.message, { cause: error });
      try {
        const posts = await visibleFeed(await cached("feed", () => feed()));
        if (!posts.length)
          throw new ContentUnavailable(
            "The fallback feed contains no public posts.",
          );
        return { posts, authoritative: false };
      } catch {
        throw new ContentUnavailable("Writing is temporarily unavailable.");
      }
    }
  }
  async function getPosts() {
    return (await getIndex()).posts;
  }
  // Only a complete archive can establish an omission. RSS and a
  // partial walk have no bearing on independently confirmed articles.
  const omitted = (snapshot, slug) =>
    !snapshot.value.some((post) => post.slug === slug);
  async function revokedSince(slug, started) {
    if (!(await refreshDenial(slug)))
      throw new ContentUnavailable("Post access could not be verified.");
    return (
      (denied.get(slug) ?? -Infinity) >= started ||
      (lastComplete !== undefined &&
        began(lastComplete) >= started &&
        omitted(lastComplete, slug))
    );
  }
  async function getPost(slug) {
    if (!SLUG.test(slug ?? "")) return null;
    let index;
    try {
      index = await getIndex();
    } catch (error) {
      // An archive/feed outage is not evidence that a known URL was deleted.
      // The article endpoint can independently establish its public status.
      if (error.cause instanceof SourceError) throw error;
      index = { posts: [], authoritative: false };
    }
    const { posts, snapshot, authoritative } = index;
    if (snapshot && omitted(snapshot, slug)) {
      // A different reader may have cached a body before the latest
      // complete snapshot. Never allocate records for never-seen URLs.
      const previous = await read(`post:${slug}`);
      if (previous && !previous.tombstone && began(previous) <= began(snapshot))
        await revoke([slug], began(snapshot));
      // Stale lists cannot rule out a new public article API response.
      if (authoritative) return null;
    }
    await refreshDenial(slug);
    try {
      const before = denied.get(slug);
      let confirmed = false;
      const result = await cached(`post:${slug}`, async () => {
        const prior = await read(`post:${slug}`);
        const wasRevoked =
          denied.has(slug) || prior?.tombstone || needsFreshBody(prior);
        const onSite = new Set(posts.map((post) => post.slug));
        let full;
        try {
          full = await json(`/api/v1/posts/${encodeURIComponent(slug)}`);
        } catch (error) {
          if (
            wasRevoked ||
            (error instanceof SourceError &&
              error.status < 500 &&
              error.status !== 429)
          )
            throw error;
          // Feed bodies can be previews. Render only the actual public bytes
          // present; never infer a full or paid post from RSS metadata.
          const fallback = (await feed(onSite)).find(
            (entry) => entry.slug === slug,
          );
          if (!fallback?.body) throw error;
          return fallback;
        }
        if (!full || full.slug !== slug || !published(full)) {
          throw new SourceError(
            "This post is no longer publicly available.",
            404,
          );
        }
        confirmed = true;
        const entry = metadata(full);
        if (typeof full.body_html !== "string")
          throw new ContentUnavailable("Substack post body changed shape.");
        const body = sanitizeBody(full.body_html, {
          origin: base,
          canonical: entry.data.canonical,
          onSite,
        });
        return {
          ...entry,
          data: {
            ...entry.data,
            description: entry.data.description || body.text.slice(0, 200),
          },
          body: body.html,
        };
      });
      // This guard belongs outside the shared promise. A denial can arrive
      // during cache.set, and callers joining that write must check it too.
      // Only a direct, successful API retry can confirm an already-known
      // denial in the same clock tick. Cached and RSS results cannot.
      if (await revokedSince(slug, began(result))) {
        const at = denied.get(slug);
        if (!confirmed || before !== at || began(result) !== at) {
          if (confirmed) await discardBody(slug);
          return null;
        }
      }
      if (age(result) >= MAX_STALE)
        throw new ContentUnavailable("Post took too long to refresh.");
      return result.value;
    } catch (error) {
      if (
        error instanceof SourceError &&
        [401, 403, 404, 410].includes(error.status)
      )
        return null;
      throw new ContentUnavailable("This post is temporarily unavailable.");
    }
  }
  // A recent feed is useful to readers, but cannot enumerate a sitemap.
  const getArchive = async () => (await completeIndex(true)).posts;
  return { getPosts, getPost, getArchive, revokedSince };
}

/** RSS fallback exposes exactly the public content: it does not establish an
 * uncapped archive, free audience status, or completeness of a post body. */
export function parseFeed(xml, origin, { onSite } = {}) {
  if (!/<rss\b/.test(xml) || !/<channel\b/.test(xml))
    throw new ContentUnavailable("Substack feed changed shape.");
  const decode = (s) =>
    s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, "&");
  const field = (item, name) => {
    const value = item.match(
      new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`),
    )?.[1];
    return value === undefined
      ? ""
      : (value.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/)?.[1] ??
          decode(value));
  };
  const entries = [];
  for (const [, item] of xml.matchAll(
    /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g,
  )) {
    let url;
    try {
      url = new URL(field(item, "link"));
    } catch {
      continue;
    }
    const slug = url.pathname.match(/^\/p\/([\w-]+)\/?$/)?.[1];
    const date = new Date(field(item, "pubDate"));
    const title = field(item, "title");
    if (
      url.origin !== origin ||
      !SLUG.test(slug ?? "") ||
      !title ||
      !Number.isFinite(date.getTime())
    )
      continue;
    const canonical = `${origin}/p/${slug}`;
    const body = sanitizeBody(field(item, "content:encoded"), {
      origin,
      canonical,
      onSite,
    });
    entries.push({
      id: slug,
      slug,
      data: {
        title,
        date: date.toISOString(),
        canonical,
        description: sanitizeSubstackHtml(
          field(item, "description"),
        ).text.slice(0, 200),
      },
      body: body.html,
    });
  }
  return entries.sort((a, b) => b.data.date.localeCompare(a.data.date));
}
