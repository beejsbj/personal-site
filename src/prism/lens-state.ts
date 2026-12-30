import { DEFAULT_LENS, isLens } from "./lenses";
import { hasShell, syncShell } from "./shell-runtime";

/** Lens persistence. The pre-paint copy of this logic lives inline in
 * LensBoot.astro; keep the two in step. */
export const LENS_KEY = "prism:lens";
export const FACE_PARAM = "prism-face";

export function isFace() {
  return document.documentElement.hasAttribute("data-prism-face");
}

export function currentLens() {
  const lens = document.documentElement.dataset.lens;
  return isLens(lens) ? lens : DEFAULT_LENS;
}

/** Adopt a lens. Resolves once its shell (if any) has painted. */
export function setLens(id: string): Promise<void> {
  if (!isLens(id)) return Promise.resolve();
  const root = document.documentElement;
  root.dataset.lens = id;
  root.toggleAttribute("data-lens-shell", hasShell(id));
  if (!isFace()) {
    try {
      localStorage.setItem(LENS_KEY, id);
    } catch {}
    // LensBoot reads a shared URL before storage. Keep that entry in sync
    // without adding a Back step or losing Astro's scroll and history state.
    const url = new URL(location.href);
    if (url.searchParams.has("lens") && url.searchParams.get("lens") !== id) {
      // URLSearchParams.set would also rewrite unrelated fields such as
      // `flag` or `tag=a%20b`. Only replace the explicit lens fields.
      url.search = url.search.slice(1).split("&").map((field) =>
        new URLSearchParams("&" + field).has("lens") ? `lens=${id}` : field,
      ).join("&");
      try {
        history.replaceState(history.state, "", url);
      } catch {
        // A browser may throttle history writes. Still mount and close.
      }
    }
  }
  return syncShell();
}
