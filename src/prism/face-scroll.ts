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
  if (!doc.documentElement.hasAttribute("data-lens-shell")) return;
  const main = doc.querySelector<HTMLElement>("#lens-shell main");
  if (!main) return;
  for (const el of [main, ...main.querySelectorAll<HTMLElement>(columns)]) {
    if (!el.clientHeight || el.scrollHeight <= el.clientHeight) continue;
    if (el.closest('[inert], [aria-hidden="true"]')) continue;
    const overflow = doc.defaultView?.getComputedStyle(el).overflowY;
    if (overflow === "auto" || overflow === "scroll") return el;
  }
}

/** Different layouts have different lengths. Match progress before the
 * camera takes the live page, without writing to that page on a round trip. */
export function alignFaces(
  doc: Document,
  frames: (HTMLIFrameElement | null)[],
  windowProgress: number,
) {
  const source = readingColumn(doc);
  const progress = source
    ? source.scrollTop / (source.scrollHeight - source.clientHeight)
    : windowProgress;
  const ratio = Math.max(0, Math.min(1, progress));
  for (const frame of frames) {
    const page = frame?.contentDocument;
    if (!page) continue;
    const target =
      readingColumn(page) ?? page.scrollingElement ?? page.documentElement;
    target.scrollTo({
      top: ratio * Math.max(0, target.scrollHeight - target.clientHeight),
      behavior: "instant",
    });
  }
}

/** The new shell is the same layout as the face. Restore its exact offset
 * after mount, without retaining a reference to the iframe's DOM. */
export function rememberColumn(face?: Document | null) {
  const top = face && readingColumn(face)?.scrollTop;
  if (top == null) return;
  return (page: Document) =>
    readingColumn(page)?.scrollTo({ top, behavior: "instant" });
}
