/** Mounts, updates and unmounts lens shells. A shell module and its CSS load
 * only when its lens is active. If a shell fails, the server-rendered
 * Daylight page is revealed rather than leaving the visitor with nothing. */
import { DEFAULT_LENS } from "./lenses";
import { kindOf } from "./routes";
export { kindOf } from "./routes";
import { createContentLoader, writingChanged } from "./content-client";
import type { LensShell, Route, SiteContent } from "./shells/types";

const SHELLS: Record<string, () => Promise<{ default: LensShell }>> = {
  "calling-card": () => import("./shells/calling-card/index"),
  "cut-paper": () => import("./shells/cut-paper/index"),
  "back-page": () => import("./shells/back-page/index"),
  hion: () => import("./shells/hion/index"),
};

export const hasShell = (lens: string) => lens in SHELLS;

/** Fetch and evaluate a shell without mounting it. */
export function prewarmShell(lens: string) {
  if (!hasShell(lens)) return;
  SHELLS[lens]().catch(() => {});
  loadContent().catch(() => {});
}

const SHELL_TIMEOUT_MS = 5_000;
// This request may have started in prewarmShell. Abort it at the source
// so a stalled request leaves the loader's pending map and a retry can run.
function createShellLoader() {
  return createContentLoader((input, init) => {
    const controller = new AbortController();
    // Keep the deadline through response.json(), including in browsers
    // without AbortSignal.timeout.
    window.setTimeout(() => controller.abort(), SHELL_TIMEOUT_MS);
    return fetch(input, { ...init, signal: controller.signal });
  });
}
let contentLoader = createShellLoader();
let fixtureContent: SiteContent | undefined;
/** `stale`: a page change within a mounted shell need not wait on the
 * network; content refreshes behind it. Writing always asks fresh. */
const loadContent = (route?: Route, stale = false) =>
  fixtureContent
    ? Promise.resolve(fixtureContent)
    : contentLoader.load(
        route?.kind === "writing-entry" ? route.slug : undefined,
        route?.kind === "writing" || route?.kind === "writing-entry",
        stale,
      );

/** The test harness mounts shells on fixture content at a pretend route. */
let pretend: (() => Route) | undefined;
export function useSource(source: {
  content: SiteContent;
  route: () => Route;
}) {
  fixtureContent = source.content;
  pretend = source.route;
}

export function currentRoute(): Route {
  if (pretend) return pretend();
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const { kind, slug } = kindOf(location.pathname);
  const main = (document.getElementById("main-content")?.cloneNode(true) ??
    document.createElement("main")) as HTMLElement;
  main.removeAttribute("id");
  const notFound = !!main.querySelector(
    '[data-part="page.title"][data-ref="not-found"]',
  );
  const safeKind =
    notFound && (kind === "writing" || kind === "writing-entry")
      ? "other"
      : kind;
  return {
    kind: safeKind,
    path,
    slug: safeKind === "other" ? undefined : slug,
    title: document.title,
    notFound,
    main,
  };
}

// A prism face is a preview inside someone else's page: it must never take
// focus from the host, whatever a shell does on route change.
if (document.documentElement.hasAttribute("data-prism-face")) {
  HTMLElement.prototype.focus = () => {};
}

const idleListeners = new Set<(idle: boolean) => void>();
const prismListeners = new Set<(open: boolean) => void>();
/** The page is on its face of the open prism (Prism Exit to stepping in). */
const inPrism = () =>
  document.documentElement.classList.contains("prism-is-open");
let wasInPrism = inPrism();
new MutationObserver((records) => {
  if (records.some((record) => record.attributeName === "data-prism-idle")) {
    const idle = document.documentElement.hasAttribute("data-prism-idle");
    idleListeners.forEach((listener) => listener(idle));
  }
  const open = inPrism();
  if (open !== wasInPrism) {
    wasInPrism = open;
    prismListeners.forEach((listener) => listener(open));
  }
}).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-prism-idle", "class"],
});

let active:
  | {
      lens: string;
      shell: LensShell;
      controller: AbortController;
      content: SiteContent;
    }
  | undefined;
let pending: Promise<void> = Promise.resolve();

function shellRoot() {
  let root = document.getElementById("lens-shell");
  if (!root) {
    root = document.createElement("div");
    root.id = "lens-shell";
    document.body.prepend(root);
  }
  return root;
}

async function mount(lens: string) {
  const html = document.documentElement;
  // A page-load sync can already be queued when the first attempt fails.
  if (html.dataset.lens !== lens) return;
  if (!hasShell(lens)) return unmount();

  const root = shellRoot();
  const route = currentRoute();
  // Back can revisit this path and lens while the first visit is loading.
  // Astro replaces the main content on each swap but keeps the shell root.
  const main = document.getElementById("main-content");
  const current = () =>
    html.dataset.lens === lens &&
    document.getElementById("main-content") === main &&
    currentRoute().path === route.path;
  // Race the waits themselves. A late import or response cannot resume
  // mounting after the deadline, even if the visitor retries the same lens.
  let timer = 0;
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      // A queued visit can start before the fetch abort reaches the
      // pending map. Retire that map before releasing the next visit.
      contentLoader = createShellLoader();
      reject(new Error("Lens shell timed out."));
    }, SHELL_TIMEOUT_MS);
  });
  try {
    if (active?.lens === lens) {
      const data = await Promise.race([loadContent(route, true), deadline]);
      if (!current()) return;
      const refresh =
        (route.kind === "writing" || route.kind === "writing-entry") &&
        writingChanged(active.content, data);
      Object.assign(active.content, data);
      return await active.shell.update({ ...route, refresh });
    }
    unmount();
    const [module, data] = await Promise.race([
      Promise.all([SHELLS[lens](), loadContent(route)]),
      deadline,
    ]);
    if (!current()) return;
    const controller = new AbortController();
    const shell = module.default;
    const settled = document.documentElement.hasAttribute("data-prism-settled");
    active = { lens, shell, controller, content: data };
    root.dataset.shell = lens;
    const listeners = new Set<(idle: boolean) => void>();
    const prismWatchers = new Set<(open: boolean) => void>();
    controller.signal.addEventListener("abort", () => {
      listeners.forEach((listener) => idleListeners.delete(listener));
      prismWatchers.forEach((listener) => prismListeners.delete(listener));
    });
    const mounted = shell.mount({
      root,
      content: data,
      route,
      face: document.documentElement.hasAttribute("data-prism-face"),
      settled,
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      signal: controller.signal,
      isIdle: () => document.documentElement.hasAttribute("data-prism-idle"),
      onIdleChange(listener) {
        listeners.add(listener);
        idleListeners.add(listener);
        return () => {
          listeners.delete(listener);
          idleListeners.delete(listener);
        };
      },
      inPrism,
      onPrismChange(listener) {
        prismWatchers.add(listener);
        prismListeners.add(listener);
      },
    });
    await Promise.race([mounted, deadline]);
    if (!current()) return unmount();
    if (settled) settle(root);
    html.setAttribute("data-lens-shell", "");
    html.setAttribute("data-shell-ready", "");
  } catch (error) {
    if (current()) {
      console.error(`Lens shell "${lens}" failed; showing Daylight.`, error);
      // Reset only the live page. LensBoot can retry the saved preference.
      html.dataset.lens = DEFAULT_LENS;
      html.removeAttribute("data-lens-shell");
    }
    unmount();
  } finally {
    clearTimeout(timer);
  }
}

/** A settled arrival lands at rest: whatever entrance the first screen
 * started on its own (any finite CSS or Web animation, or transition, in the
 * shell) jumps to its end before it is painted. Loops keep running. Shells
 * skip the entrances they drive from script themselves (ShellContext.settled). */
export function settle(root: Element) {
  for (const animation of root.getAnimations({ subtree: true })) {
    if (animation.effect?.getComputedTiming().iterations === Infinity) continue;
    try {
      animation.finish();
    } catch {}
  }
}

function unmount() {
  if (!active) return;
  const { controller, shell } = active;
  active = undefined;
  controller.abort();
  try {
    shell.unmount?.();
  } finally {
    const root = shellRoot();
    root.replaceChildren();
    delete root.dataset.shell;
    document.documentElement.removeAttribute("data-shell-ready");
  }
}

/** Bring the shell in line with the current lens and URL. Serialised, so
 * rapid lens changes and navigations settle in order. */
export function syncShell(): Promise<void> {
  const lens = document.documentElement.dataset.lens ?? DEFAULT_LENS;
  pending = pending.then(() => mount(lens)).catch(() => {});
  return pending;
}
