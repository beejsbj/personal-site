/** Only reading columns participate. A shell may also have independently
 * scrolling navigation, dialogs and code samples. On narrow screens Calling
 * Card moves scrolling from its paper or file to the main element itself. */
const columns = [
  ".cc-item__file",
  ".cc-status__body",
  ".cc-confidant__file",
  ".cc-brief__paper",
  ".cc-doc__sheet",
  ".cc-equip__list",
  ".bp-loose",
  ".bp-flow",
].join(", ");

function readingColumn(doc: Document) {
  if (!doc.documentElement?.hasAttribute("data-lens-shell")) return;
  const main = doc.querySelector<HTMLElement>("#lens-shell main");
  if (!main) return;
  for (const el of [main, ...main.querySelectorAll<HTMLElement>(columns)]) {
    if (!el.clientHeight || el.scrollHeight <= el.clientHeight) continue;
    if (el.closest('[inert], [aria-hidden="true"]')) continue;
    const overflow = doc.defaultView?.getComputedStyle(el).overflowY;
    if (overflow === "auto" || overflow === "scroll") return el;
  }
}

export function awaitingShell(root: Element) {
  return (
    root.hasAttribute("data-lens-shell") &&
    !root.hasAttribute("data-shell-ready")
  );
}

/** The camera's wait is bounded. A slow document can still be about:blank,
 * or its shell can mount after load. Follow each pending face just once. */
function whenReady(
  frame: HTMLIFrameElement,
  signal: AbortSignal,
  align: (page: Document) => void,
) {
  const loaded = () => {
    const page = frame.contentDocument;
    if (
      !page?.documentElement ||
      page.URL === "about:blank" ||
      page.readyState !== "complete"
    ) {
      frame.addEventListener("load", loaded, { once: true, signal });
      return;
    }
    const root = page.documentElement;
    if (!awaitingShell(root)) return align(page);

    const disconnect = () => observer.disconnect();
    const observer = new MutationObserver(() => {
      if (awaitingShell(root)) return;
      disconnect();
      signal.removeEventListener("abort", disconnect);
      if (!signal.aborted && frame.contentDocument === page) align(page);
    });
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-lens-shell", "data-shell-ready"],
    });
    signal.addEventListener("abort", disconnect, { once: true });
  };
  loaded();
}

/** Different layouts have different lengths. Match progress before the
 * camera takes the live page, without writing to that page on a round trip. */
export function alignFaces(
  doc: Document,
  frames: (HTMLIFrameElement | null)[],
  windowProgress: number,
  signal: AbortSignal,
) {
  const source = readingColumn(doc);
  const progress = source
    ? source.scrollTop / (source.scrollHeight - source.clientHeight)
    : windowProgress;
  const ratio = Math.max(0, Math.min(1, progress));
  const place = (page: Document) => {
    const target =
      readingColumn(page) ?? page.scrollingElement ?? page.documentElement;
    target.scrollTo({
      top: ratio * Math.max(0, target.scrollHeight - target.clientHeight),
      behavior: "instant",
    });
  };
  const aligned = new WeakSet<HTMLIFrameElement>();
  for (const frame of frames) {
    if (!frame) continue;
    whenReady(frame, signal, (page) => {
      place(page);
      aligned.add(frame);
    });
  }

  // Entering before the preview is ready: apply the original fraction to
  // the mounted lens. Otherwise take the preview's latest position.
  return (frame: HTMLIFrameElement | null) =>
    frame && !aligned.has(frame)
      ? place
      : rememberColumn(frame?.contentDocument);
}

/** The new shell is the same layout as the face. Restore its exact offset
 * after mount, without retaining a reference to the iframe's DOM. */
export function rememberColumn(face?: Document | null) {
  const top = face && readingColumn(face)?.scrollTop;
  if (top == null) return;
  return (page: Document) =>
    readingColumn(page)?.scrollTo({ top, behavior: "instant" });
}
