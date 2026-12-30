import type { ShellContext } from "./shells/types";

/** A frame can read the new preference before Chromium dispatches change.
 * Reading matches can consume that change on the list being read, so keep
 * a separate list for notifications and never poll it. */
export function createShellMotion(
  signal: AbortSignal,
  media = matchMedia,
): Pick<ShellContext, "reducedMotion" | "onMotionChange"> {
  const query = "(prefers-reduced-motion: reduce)";
  const current = media(query);
  const changes = media(query);
  return {
    get reducedMotion() {
      return current.matches;
    },
    onMotionChange(listener) {
      changes.addEventListener("change", () => listener(current.matches), {
        signal,
      });
    },
  };
}
