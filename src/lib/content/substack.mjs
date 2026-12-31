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
  const denialWindow = 24 * MAX_STALE;
  const denialTtl = denialWindow / 1000;
  const ttl = MAX_STALE / 1000;
  const denied = new Map();
  let lastComplete;
  async function inBatches(items, fn) {
    for (let i = 0; i < items.length; i += 16)
      await Promise.all(items.slice(i, i + 16).map(fn));
  }
  const began = (entry) => entry.started ?? entry.at;
  const age = (entry) => now() - began(entry);
  const gone = (slug, started) => (denied.get(slug) ?? -Infinity) >= started;

  // Vercel can return null on either a miss or a failed lookup. Keep the
  // withdrawal records write-only for denials. A separate receipt lets a
  // reader distinguish an uneventful miss from a hidden withdrawal. Losing
  // a receipt never authorizes cached data or resets a withdrawal.
  async function receipt(slug, initialize, walkStarted = -Infinity) {
    if (!cache) return { id: "local" };
    try {
      const name = key(`access:${slug}`);
      const access = await cache.get(name);
      // Only a complete walk begun strictly after a withdrawal can replace
      // lost proof. A new id never matches a pre-withdrawal body or listing.
      if (
        access?.id ||
        !initialize ||
        (denied.has(slug) && gone(slug, walkStarted))
      )
        return access;
      await cache.set(name, { id: crypto.randomUUID() }, { ttl: denialTtl });
      return await cache.get(name);
    } catch {
      return null;
    }
  }
  async function authorize(entry, previous, missing) {
    if (!cache) return;
    // A walk that discovers a lost grant can predate the withdrawal.
    // Only a new walk started after that loss can issue a replacement.
    // RSS only reuses existing grants. It cannot establish public access.
    const listed = new Set(previous?.value?.map((post) => post.slug));
    const ids = new Map();
    await inBatches(entry.value, async ({ slug }) => {
      const initialize = entry.id && (!listed.has(slug) || missing?.has(slug));
      const access = await receipt(
        slug,
        initialize,
        entry.id ? entry.started : undefined,
      );
      ids.set(slug, access?.id ?? null);
    });
    entry.receipts = entry.value.map(({ slug }) => ids.get(slug));
  }
  async function reservation(part, observations) {
    const name = key(part);
    const intent = await cache.get(name);
    if (observations && !observations.has(name))
      observations.set(name, intent?.id);
    return intent;
  }
  async function refreshDenial(
    slug,
    { initialize = false, onMissing, observations } = {},
  ) {
    const access = await receipt(slug, initialize);
    if (!cache) return access;
    // A lost reservation can invalidate a reader by removing the grant
    // alone. Include the receipt in the same final check as reservations.
    const grant = key(`access:${slug}`);
    if (access?.id && observations && !observations.has(grant))
      observations.set(grant, access.id);
    if (!access?.id) onMissing?.();
    let failed = false;
    let recorded = -Infinity;
    for (const part of ["denied", "post"]) {
      try {
        const record = await cache.get(key(`${part}:${slug}`));
        const at = Number.isFinite(record)
          ? record
          : record?.tombstone
            ? record.at
            : record?.deniedAt;
        if (Number.isFinite(at)) {
          recorded = Math.max(recorded, at);
          if (at > (denied.get(slug) ?? -Infinity)) denied.set(slug, at);
        }
      } catch {
        failed = true;
      }
    }
    if (access?.changed && !Number.isFinite(recorded)) return null;
    if (access?.at > denied.get(slug)) denied.set(slug, access.at);
    try {
      const intent = await reservation(`withdrawing:${slug}`, observations);
      if (intent && intent.at > recorded) {
        denied.set(slug, Math.max(intent.at, denied.get(slug) ?? -Infinity));
        // A later walk can start while all the denial writes are stalled.
        // Do not trust its old receipt until the withdrawal has settled.
        if (
          !intent.recovered &&
          !(await cache.get(key(`settled:${intent.id}`)))
        )
          return null;
      }
    } catch {
      return null;
    }
    return failed || !access?.id ? null : access;
  }
  async function discardBody(slug) {
    memory.delete(`post:${slug}`);
    try {
      await cache?.delete(key(`body:${slug}`));
    } catch {
      // The denial records protect readers even if eviction fails.
    }
  }
  // Bracket a read across all batches, including its last async lookup.
  // Each withdrawal record can invalidate a reader independently. Never
  // wait for the other writes or best-effort eviction to signal the change.
  let revision;
  const revisionId = (value) => value?.id ?? value;
  const changes = () => (cache ? cache.get(key("revision")) : revision);
  const reservationKey = (slug) =>
    slug ? `withdrawing:${slug}` : "archive-withdrawing";
  async function changed(next = crypto.randomUUID()) {
    if (!cache) {
      revision = next;
      return;
    }
    // A resolved set need not have persisted the reservation. Every writer,
    // including another denial, must preserve the old marker before replacing
    // it. A failed handoff leaves the marker in place.
    const previous = await changes();
    if (previous?.withdrawing && previous.id) {
      const name = key(reservationKey(previous.slug));
      const covers = (entry) =>
        entry?.id === previous.id || entry?.at >= previous.at;
      if (!covers(await cache.get(name))) {
        const { id, at = now() } = previous;
        await cache.set(name, { id, at, recovered: true }, { ttl: denialTtl });
        if (!covers(await cache.get(name))) throw uncertain();
      }
    }
    await cache.set(key("revision"), next, {
      ttl: next.withdrawing ? ttl : denialTtl,
    });
  }
  async function verifyArchiveWithdrawal(observations) {
    const intent = await reservation("archive-withdrawing", observations);
    if (!intent) return;
    const denial = await cache.get(key("archive-denied"));
    const committed =
      intent.recovered || denial?.id === intent.id || denial?.at > intent.at;
    if (!committed && !(await cache.get(key(`settled:${intent.id}`))))
      throw uncertain();
    const current = await publication();
    if (!current || current.tombstone || began(current) <= intent.at)
      throw uncertain();
  }
  async function verified(check, parent) {
    for (let i = 0; i < 2; i++) {
      let before = await changes();
      if (!before) {
        await changed();
        before = await changes();
        if (!before) throw uncertain();
      }
      // A scoped reservation only blocks its own slug. Legacy or archive
      // markers have no such proof, so no list can be verified under them.
      const withdrawing = before?.withdrawing ? before.slug : undefined;
      if (before?.withdrawing) {
        if (!withdrawing) throw uncertain();
        // This marker may be the only write that stuck. Exclude its slug
        // even if both reads of the individual reservation return null.
        denied.set(
          withdrawing,
          Math.max(now(), denied.get(withdrawing) ?? -Infinity),
        );
      }
      const id = revisionId(before);
      // Reservations become visible before the revision write. Recheck
      // both the archive and individual articles even on a warm snapshot.
      const observations = new Map();
      if (cache) await verifyArchiveWithdrawal(observations);
      const result = await check(observations, withdrawing);
      const after = await changes();
      if (!after) throw uncertain();
      if (id === revisionId(after)) {
        // The revision read is our snapshot boundary. A writer can commit
        // only its reservation and then lose every other write. Compare
        // each observed id across that boundary, including Prism siblings.
        if (parent) {
          for (const [name, seen] of observations)
            if (!parent.has(name)) parent.set(name, seen);
        } else {
          await inBatches([...observations], async ([name, seen]) => {
            if ((await cache.get(name))?.id !== seen) throw uncertain();
          });
        }
        return result;
      }
      if (after.withdrawing) throw uncertain();
    }
    throw uncertain();
  }
  async function recordDenials(intent, records, slug) {
    if (!cache) return changed();
    // A set can resolve without storing anything. A delayed writer can
    // then replace the shared marker without ever seeing it. Revoke the
    // old grant before publishing that marker if the reservation is lost.
    const name = key(reservationKey(slug));
    let reserved = false;
    try {
      await cache.set(name, intent, { ttl: denialTtl });
      reserved = (await cache.get(name))?.id === intent.id;
    } catch {
      // Treat an unverified reservation as missing.
    }
    if (!reserved) {
      try {
        await cache.delete(key(slug ? `access:${slug}` : "publication"));
      } catch {
        // Still try the marker and independent denial records.
      }
    }
    // Stop reads spanning the change before exposing any record. New reads
    // can verify siblings even if the cache rejects every subsequent write.
    try {
      await changed({ withdrawing: true, id: intent.id, at: intent.at, slug });
    } catch {
      // Still persist the independent denials on a best-effort cache.
    }
    await Promise.allSettled(
      records.map(async ([part, record]) => {
        await cache?.set(key(part), record, { ttl: denialTtl });
        await changed();
      }),
    );
    // A resolved write is not proof of storage. After the attempts finish,
    // check the same record readers use before adding a separate marker.
    // Never release another writer's reservation.
    if (reserved) {
      try {
        const proof = await cache.get(
          key(slug ? `denied:${slug}` : "archive-denied"),
        );
        if (
          slug
            ? Number.isFinite(proof) && proof >= intent.at
            : proof?.id === intent.id
        )
          return;
      } catch {
        // Missing proof and an unavailable read both need the marker.
      }
      try {
        await cache.set(key(`settled:${intent.id}`), true, { ttl: denialTtl });
      } catch {
        // The reservation still excludes the affected content.
      }
    }
  }
  async function revoke(slugs, at = now()) {
    for (const slug of slugs)
      denied.set(slug, Math.max(at, denied.get(slug) ?? at));
    await inBatches([...slugs], async (slug) => {
      const time = denied.get(slug);
      const intent = { id: crypto.randomUUID(), at: time };
      const records = [
        [`post:${slug}`, { at: time, tombstone: true }],
        [`denied:${slug}`, time],
        [`access:${slug}`, { ...intent, changed: true }],
      ];
      await recordDenials(intent, records, slug);
      await discardBody(slug);
    });
  }
  async function listedPosts(snapshot, observations, requireComplete, missing) {
    const started = began(snapshot);
    const cutoff = now() - denialWindow;
    for (const [slug, at] of denied) if (at <= cutoff) denied.delete(slug);
    const unresolved = new Set();
    if (cache) {
      await inBatches(Array.from(snapshot.value.keys()), async (index) => {
        const { slug } = snapshot.value[index];
        const access = await refreshDenial(slug, {
          observations,
          onMissing() {
            if (!gone(slug, started)) missing?.add(slug);
          },
        });
        const recorded = snapshot.receipts?.[index];
        // A miss during publication can leave this slot empty even when
        // the live receipt is intact. Only a fresh walk can fill the gap.
        if (recorded === null && access && !gone(slug, started))
          missing?.add(slug);
        if (!access || access.id !== recorded) unresolved.add(slug);
      });
    }
    if (missing?.size) return;
    const visible = snapshot.value.filter(
      ({ slug }) => !unresolved.has(slug) && !gone(slug, started),
    );
    if (requireComplete || !visible.length) {
      for (const slug of unresolved)
        if (!gone(slug, started))
          throw new ContentUnavailable("Archive access could not be verified.");
    }
    return visible;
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
  const uncertain = () =>
    new ContentUnavailable("Archive publication could not be verified.");
  async function publication() {
    if (!cache) return lastComplete;
    try {
      const head = await cache.get(key("publication"));
      // A successful walk never writes the archive-wide access denial.
      // Even a silently dropped pointer update cannot erase a 403.
      const denial = await cache.get(key("archive-denied"));
      // A later write by an older denial must never re-authorize a walk
      // that raced another 403. Only admit walks that started after this
      // exact denial, regardless of when either write reached the cache.
      if (denial && (denial.id !== head?.after || denial.at >= began(head)))
        return { ...denial, after: denial.id };
      if (
        lastComplete?.tombstone &&
        (!head || lastComplete.at >= began(head)) &&
        age(lastComplete) < denialWindow
      )
        return lastComplete;
      return head;
    } catch {
      throw uncertain();
    }
  }
  async function latestArchive(verifyAbsence = false) {
    const head = await publication();
    if (
      !head &&
      verifyAbsence &&
      (lastComplete || (await cache?.get(key("proposal"))))
    )
      throw uncertain();
    if (!head || head.tombstone || !cache) return head;
    if (head.id === lastComplete?.id) return lastComplete;
    const entry = await cache.get(key(`${head.id}:archive`));
    if (entry?.id === head.id) {
      lastComplete = entry;
      return entry;
    }
    return { ...head, pending: true };
  }
  async function reconcile(current, entry) {
    // A competing complete omission wins a tie. This applies even if the
    // competing publication arrived during the proposal write.
    if (current?.value && began(current) <= began(entry)) {
      const listed = new Set(entry.value.map(({ slug }) => slug));
      const missing = current.value
        .map(({ slug }) => slug)
        .filter((slug) => !listed.has(slug));
      if (missing.length) await revoke(missing, entry.started);
    }
    return current;
  }
  // Never put positive bytes directly under a shared, mutable key. A writer
  // first announces a unique proposal, then checks the prior publication.
  // After changing the pointer it must still own the proposal before it can
  // fill that one private slot. A delayed pointer update can only select an
  // empty slot, and no delayed payload write can replace a peer's bytes.
  async function publishArchive(entry, previous, missing) {
    const id = crypto.randomUUID();
    entry.id = id;
    if (!entry.tombstone) {
      entry.after = previous?.after;
      // A reservation can survive even if both archive tombstones fail.
      // Carry membership only across walks on the same side of that denial.
      const withdrawal = await cache?.get(key("archive-withdrawing"));
      const continuous =
        !withdrawal || (previous && began(previous) > withdrawal.at);
      const prior = new Map(
        continuous
          ? previous?.value?.map(({ slug }, i) => [slug, previous.since[i]])
          : [],
      );
      // Only uninterrupted membership from the first complete list can
      // corroborate RSS. Preserve this boundary independently of short-lived
      // bodies and receipts. Losing a pointer is not a fresh start.
      entry.firstArchive = previous?.firstArchive;
      if (!previous && !lastComplete && !(await cache?.get(key("proposal"))))
        entry.firstArchive = id;
      entry.since = entry.value.map(({ slug }) => prior.get(slug) ?? id);
      await authorize(entry, previous, missing);
    }
    if (entry.tombstone) {
      lastComplete = entry;
      await recordDenials(entry, [
        ["archive-denied", entry],
        ["publication", entry],
      ]);
      return entry;
    }
    if (!cache) {
      lastComplete = entry;
      return entry;
    }
    const current = await latestArchive();
    if (current && current.id !== previous?.id) {
      if (began(current) >= began(entry)) return reconcile(current, entry);
      entry.firstArchive = undefined;
      entry.since.fill(id);
    }
    await cache.set(key("proposal"), id, { ttl: denialTtl });
    const prior = await publication();
    if (current?.id !== prior?.id)
      return reconcile(await latestArchive(), entry);
    const head = { id, started: entry.started, after: entry.after };
    await cache.set(key("publication"), head, { ttl: denialTtl });
    if ((await cache.get(key("proposal"))) === id) {
      // The pointer now selects an empty slot. Invalidate readers of its
      // predecessor before making the new complete list visible, even if
      // the notification after publication is delayed.
      await changed();
      await cache.set(key(`${id}:archive`), entry, { ttl: denialTtl });
    }
    const committed = await latestArchive();
    if (!committed || committed.id === prior?.id) throw uncertain();

    return committed.id === id ? committed : reconcile(committed, entry);
  }
  async function readCache(part) {
    const local = memory.get(part);
    if (part === "archive") return latestArchive();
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
  async function write(part, value, started, previous, context) {
    const entry = { at: now(), value, started };
    if (part === "archive") {
      let current = await publishArchive(entry, previous, context);
      if (current?.pending && current.id === entry.id) {
        // A competing proposal can leave our pointer selected but empty.
        // Only its owner retries, once, using a new walk. Filling the old
        // slot could restore bytes superseded by a withdrawal.
        const started = now();
        const value = await archive(previous?.value);
        current = await publishArchive({ started, at: now(), value }, current);
      }
      await changed();
      if (current?.tombstone)
        throw new SourceError("Archive access has not been restored.", 403);
      if (!current || current.pending) throw uncertain();
      return current;
    }

    if (part === "feed-index")
      await authorize(entry, await latestArchive(true));
    entry.publication = context;
    remember(part, entry);
    try {
      await cache?.set(payloadKey(part), entry, { ttl });
    } catch {
      /* Warm-process cache still works if the shared cache is unavailable. */
    }

    return entry;
  }
  async function forget(part, at = now()) {
    const entry = { at, tombstone: true };
    if (part === "archive") {
      return publishArchive(entry);
    }
    remember(part, entry);
    try {
      await cache?.set(key(part), entry, { ttl });
    } catch {
      // No payload is served in this process after a refusal.
    }
  }
  // Check again before committing a body or falling back to stale bytes.
  // Another reader may have observed a denial while the API was pending.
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
  // Carry a body's original authorization through uninterrupted complete
  // listings. An omission, absence of a complete list or a failed read
  // always breaks this chain.
  const membership = (snapshot, slug) => {
    if (!snapshot || snapshot.tombstone) return;
    if (snapshot.pending) return `pending:${snapshot.id}`;
    const index = snapshot.value.findIndex((post) => post.slug === slug);
    return index < 0 ? `absent:${snapshot.id}` : snapshot.since[index];
  };
  async function cached(part, load, context, force = false) {
    if (pending.has(part)) return pending.get(part);
    const promise = (async () => {
      const slug = part.startsWith("post:") ? part.slice(5) : null;
      const entry = await read(part);
      const previous =
        slug && entry && entry.publication !== context() ? undefined : entry;
      if (!force && previous?.value && age(previous) < FRESH) return previous;
      try {
        const started = now();
        const value = slug
          ? await loadBody(slug, load)
          : await load(previous?.value);
        return await write(part, value, started, entry, context?.());
      } catch (error) {
        const transient =
          !(error instanceof SourceError) ||
          error.status === 429 ||
          error.status >= 500;
        if (!transient) {
          if (slug) await revoke([slug]);
          else await forget(part);
          throw error;
        }
        if (part === "archive" && previous?.tombstone)
          throw new SourceError("Archive access has not been restored.", 403);
        if (previous?.value && age(previous) < MAX_STALE) return previous;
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
      let response;
      try {
        response = await json(`/api/v1/archive?${params}`);
      } catch (error) {
        // A missing or expired continuation invalidates the walk, not the
        // publication. Keep first-page failures and permission denials distinct.
        if (
          pageNumber > 0 &&
          error instanceof SourceError &&
          [400, 404, 410].includes(error.status)
        )
          throw new ContentUnavailable(error.message, { cause: error });
        throw error;
      }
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
      // An advancing opaque cursor is progress even across empty or
      // duplicate-only pages. Only offset arrays need a content check.
      if (legacy && discovered === 0 && !done)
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
  async function feed() {
    // Never cache RSS bodies or descriptions as article content.
    return parseFeed(await text("/feed"), base).map(({ id, slug, data }) => ({
      id,
      slug,
      data: {
        title: data.title,
        date: data.date,
        canonical: data.canonical,
        description: "",
      },
    }));
  }
  async function checkFeed(snapshot, observations) {
    const visible = await listedPosts(snapshot, observations, false);
    const current = await latestArchive(true);
    if (
      !current?.firstArchive ||
      !current.value ||
      age(current) >= denialWindow
    )
      throw uncertain();
    // No cache history is indistinguishable from an expired omission.
    // A feed can corroborate a title and date, never establish them alone.
    const listed = new Map(
      current.value
        .filter((_, i) => current.since[i] === current.firstArchive)
        .map(({ slug, data }) => [slug, data]),
    );
    // RSS pubDate omits the archive's fractional seconds. Truncate both
    // UTC timestamps, since rounding could match a different second.
    const second = (iso) => Math.floor(Date.parse(iso) / 1000);
    return visible.filter(({ slug, data }) => {
      const prior = listed.get(slug);
      return (
        !denied.has(slug) &&
        prior?.title === data.title &&
        second(prior.date) === second(data.date)
      );
    });
  }
  async function completeIndex(requireComplete = false, parent) {
    let snapshot = await cached("archive", archive);
    for (let attempt = 0; attempt < 2; attempt++) {
      const missing = attempt === 0 ? new Set() : undefined;
      const { posts, head } = await verified(
        async (observations) => ({
          posts: await listedPosts(
            snapshot,
            observations,
            requireComplete,
            missing,
          ),
          head: await publication(),
        }),
        parent,
      );
      if (!posts) {
        // Receipts may expire between two successful five-minute refreshes.
        // Only a new complete walk can replace missing access proof.
        snapshot = await cached("archive", archive, () => missing, true);
        continue;
      }
      if (head?.id === snapshot.id) {
        const elapsed = age(snapshot);
        if (elapsed >= MAX_STALE)
          throw new ContentUnavailable("Archive took too long to refresh.");
        return {
          posts,
          snapshot,
          listedAt: began(snapshot),
          authoritative: elapsed < FRESH,
        };
      }
      snapshot = await latestArchive();
      if (snapshot?.tombstone || snapshot?.pending || !snapshot)
        throw new SourceError("Archive access has not been restored.", 403);
    }
    throw uncertain();
  }
  async function getIndex(parent) {
    try {
      return await completeIndex(false, parent);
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
        const latest = await latestArchive(true);
        if (!latest?.firstArchive || !latest.value) throw uncertain();
        const fallback = await cached("feed-index", feed);
        const posts = await verified(
          (observations) => checkFeed(fallback, observations),
          parent,
        );
        if (age(fallback) >= MAX_STALE) throw uncertain();
        if (!posts.length)
          throw new ContentUnavailable(
            "The fallback feed contains no public posts.",
          );
        return {
          posts,
          listedAt: began(fallback),
          authoritative: false,
          snapshot: latest,
        };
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
  // A relisting can inherit membership before the archive withdrawal
  // reaches the cache. Bind bytes to the reservation seen at fetch time,
  // independently of the walk that supplied the listing.
  const postContext = (snapshot, slug, access, archiveWithdrawal) =>
    JSON.stringify([membership(snapshot, slug), access?.id, archiveWithdrawal]);
  async function postAccess(slug, started) {
    const check = await verified((observations, withdrawing) =>
      checkPost(slug, started, observations, withdrawing),
    );
    if (!check.access && !check.revoked) throw uncertain();
    return check;
  }
  async function checkPost(slug, started, observations, withdrawing) {
    if (slug === withdrawing) return { revoked: true };
    const access = await refreshDenial(slug, { observations });
    const snapshot = await latestArchive(true);
    const removed =
      snapshot &&
      !snapshot.pending &&
      (snapshot.tombstone ||
        (snapshot.at >= started && omitted(snapshot, slug)));
    return {
      snapshot,
      access,
      revoked: !!removed || gone(slug, started),
      publication: postContext(
        snapshot,
        slug,
        access,
        observations.get(key("archive-withdrawing")),
      ),
    };
  }
  async function revokedSince(slug, started) {
    const check = await postAccess(slug, started);
    if (check.snapshot?.pending) throw uncertain();
    return check.revoked;
  }
  async function readPost(slug) {
    if (!SLUG.test(slug ?? "")) return null;
    let index;
    try {
      index = await getIndex();
    } catch (error) {
      // An archive/feed outage is not evidence that a known URL was deleted.
      // The article endpoint can independently establish its public status.
      if (error.cause instanceof SourceError) throw error;
      const latest = await latestArchive();
      if (latest?.tombstone) throw error;
      index = {
        posts: [],
        authoritative: false,
        snapshot: latest,
      };
    }
    const { posts, snapshot, authoritative } = index;
    const absent = snapshot && !snapshot.pending && omitted(snapshot, slug);
    if (absent) {
      // A different reader may have cached a body before the latest
      // complete snapshot. Never allocate records for never-seen URLs.
      const previous = await read(`post:${slug}`);
      if (previous && !previous.tombstone && began(previous) <= began(snapshot))
        await revoke([slug], began(snapshot));
      // Stale lists cannot rule out a new public article API response.
      if (authoritative) return null;
    }
    let access = await refreshDenial(slug);
    try {
      const archiveWithdrawal = (await cache?.get(key("archive-withdrawing")))
        ?.id;
      const context = () =>
        postContext(snapshot, slug, access, archiveWithdrawal);
      const before = denied.get(slug);
      let confirmed = false;
      const result = await cached(
        `post:${slug}`,
        async () => {
          // RSS can carry text from a previous version of the same slug.
          // Only the article endpoint can supply a new body. cached() may
          // still reuse a confirmed body within its original stale window.
          const onSite = new Set(posts.map((post) => post.slug));
          const full = await json(`/api/v1/posts/${encodeURIComponent(slug)}`);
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
          // Unknown URLs need no receipt until the API confirms public bytes.
          // loadBody still checks for a withdrawal across this entire fetch.
          if (!access && (!snapshot || snapshot.pending || absent))
            access = await refreshDenial(slug, { initialize: true });
          if (!access) throw uncertain();
          return {
            ...entry,
            data: {
              ...entry.data,
              description: entry.data.description || body.text.slice(0, 200),
            },
            body: body.html,
          };
        },
        context,
      );
      // This guard belongs outside the shared promise. A denial can arrive
      // during cache.set, and callers joining that write must check it too.
      // Only a direct, successful API retry can confirm an already-known
      // denial in the same clock tick. Cached results cannot.
      const check = await postAccess(slug, began(result));
      if (check.revoked) {
        const at = denied.get(slug);
        if (
          !confirmed ||
          !check.access ||
          before !== at ||
          began(result) !== at ||
          check.snapshot?.tombstone
        ) {
          await discardBody(slug);
          return null;
        }
      }
      if (
        !check.access ||
        (check.snapshot?.pending && !confirmed) ||
        result.publication !== check.publication
      ) {
        if (check.snapshot?.value && omitted(check.snapshot, slug)) {
          await discardBody(slug);
          return null;
        }
        throw uncertain();
      }
      if (age(result) >= MAX_STALE)
        throw new ContentUnavailable("Post took too long to refresh.");
      return result;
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
  const getPost = async (slug) => (await readPost(slug))?.value ?? null;

  // Keep the body's original access proof until the whole response is ready.
  // A slug can disappear and be listed again between the article and list.
  async function getPrismWriting(slug) {
    if (slug === null) return { posts: await getPosts() };
    const started = now();
    const article = await readPost(slug).catch(() => undefined);
    const siblings = (posts) => posts?.filter((post) => post.slug !== slug);
    if (!article)
      return {
        entry: article,
        posts: siblings(await getPosts().catch(() => undefined)),
      };
    const { index, entry } = await verified(
      async (observations, withdrawing) => {
        const index = await getIndex(observations).catch(() => undefined);
        const { snapshot, access, revoked, publication } = await checkPost(
          slug,
          started,
          observations,
          withdrawing,
        );
        if (snapshot?.pending || snapshot?.tombstone) throw uncertain();
        if (revoked) return { index, entry: null };
        if (!access || article.publication !== publication) return { index };
        return { index, entry: article.value };
      },
    );
    // Even the final revision read can outlast either stale deadline.
    if (index && now() - index.listedAt >= MAX_STALE) throw uncertain();
    if (entry && age(article) < MAX_STALE)
      return { entry, posts: index?.posts };
    return {
      entry: entry === null ? null : undefined,
      posts: siblings(index?.posts),
    };
  }
  return { getPosts, getPost, getArchive, revokedSince, getPrismWriting };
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
