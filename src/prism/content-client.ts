import type { SiteContent } from "./shells/types";

// Same-origin windows share the symbol registry. Only the iframe elements
// built for this stage get a reader. A cross-origin child's frameElement is null.
const metadata = Symbol.for("prism.faceMetadata");
type Face = HTMLIFrameElement & {
  [metadata]?: (child: Window) => Promise<SiteContent> | undefined;
};

/** Shared API loader. Article bodies are requested lazily, keyed by slug,
 * and never reused as the body of another route. Rejected requests are evicted
 * so a transient failure does not freeze every lens for the rest of a visit.
 * A `stale` load answers from an expired cache at once and refreshes behind,
 * so moving between pages never waits on a cold content function. */
export function createContentLoader(
  fetcher: typeof fetch = fetch,
  now = Date.now,
) {
  const cached = new Map<string, { at: number; value: SiteContent }>();
  const pending = new Map<string, Promise<SiteContent>>();
  const cache = {
    async load(
      slug?: string,
      fresh = false,
      stale = false,
    ): Promise<SiteContent> {
      const key = slug ?? "";
      const previous = cached.get(key);
      if (!fresh && previous && now() - previous.at < 60_000)
        return previous.value;
      if (!fresh && stale && previous) {
        if (!pending.has(key)) this.load(slug, true).catch(() => {});
        return previous.value;
      }
      if (pending.has(key)) return pending.get(key)!;
      const request = (async () => {
        const query =
          slug === undefined ? "" : `?writing=${encodeURIComponent(slug)}`;
        const response = await fetcher(`/prism/content.json${query}`);
        if (!response.ok)
          throw new Error(`Portfolio content returned ${response.status}.`);
        const value = (await response.json()) as SiteContent;
        if (!value.site || !value.pages || !value.writing)
          throw new Error("Portfolio content changed shape.");
        if (
          slug !== undefined &&
          value.writing.entry &&
          value.writing.entry.slug !== slug
        )
          throw new Error(
            "Portfolio article did not match the requested route.",
          );
        // Never carry a previously requested body into the metadata-only index.
        if (slug === undefined) {
          delete value.writing.entry;
          delete value.writing.entryStatus;
        }
        return value;
      })();
      pending.set(key, request);
      try {
        const value = await request;
        // A previous opening may finish after its successor has started.
        if (pending.get(key) === request) {
          cached.delete(key);
          cached.set(key, { at: now(), value });
          while (cached.size > 32) cached.delete(cached.keys().next().value!);
        }
        return value;
      } finally {
        if (pending.get(key) === request) pending.delete(key);
      }
    },
  };

  async function load(
    slug?: string,
    fresh = false,
    stale = false,
    face?: Window,
  ) {
    if (face && slug === undefined && !fresh) {
      const frame = face.frameElement as Face | null;
      const shared = frame?.[metadata]?.(face);
      if (shared) return shared;
    }
    // Shells update their content in place. Never give one the cached object.
    return structuredClone(await cache.load(slug, fresh, stale));
  }

  function shareMetadata(frames: (Face | null)[]) {
    for (const frame of frames) {
      if (!frame) continue;
      frame[metadata] = (child) =>
        frame.isConnected &&
        frame.contentDocument &&
        frame.contentWindow === child
          ? load()
          : undefined;
    }
    return () => {
      for (const frame of frames) if (frame) delete frame[metadata];
      pending.delete("");
      cached.delete("");
    };
  }

  return { load, shareMetadata };
}

/** A same-URL sync should rebuild only when live writing actually changed. */
export function writingChanged(previous: SiteContent, next: SiteContent) {
  return JSON.stringify(previous.writing) !== JSON.stringify(next.writing);
}
