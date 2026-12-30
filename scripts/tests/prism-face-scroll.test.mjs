import assert from "node:assert/strict";
import test from "node:test";
import { alignFaces, rememberColumn } from "../../src/prism/face-scroll.ts";

function pane(range, top = 0, overflowY = "auto") {
  return {
    clientHeight: 400,
    scrollHeight: 400 + range,
    scrollTop: top,
    overflowY,
    closest: () => null,
    scrollTo({ top, behavior }) {
      assert.equal(behavior, "instant");
      this.scrollTop = top;
    },
  };
}

function page(main, children = {}) {
  if (main)
    main.querySelectorAll = (selectors) =>
      selectors.split(", ").flatMap((selector) => children[selector] ?? []);
  return {
    readyState: "complete",
    URL: "https://example.test/about/resume",
    documentElement: { hasAttribute: () => !!main },
    scrollingElement: pane(1200),
    defaultView: { getComputedStyle: (el) => el },
    querySelector: (selector) =>
      selector === "#lens-shell main" ? main : null,
  };
}

test("a Calling Card column aligns both the document and Cut Paper without moving the live face", () => {
  for (const name of [".cc-item__file", ".cc-status__body"]) {
    const file = pane(800, 300);
    const host = page(pane(400, 0, "hidden"), { [name]: file });
    const daylight = page();
    const paper = pane(1600);
    const code = pane(900, 40);
    const cutPaper = page(paper, { pre: code });
    alignFaces(
      host,
      [
        null,
        { contentDocument: daylight },
        { contentDocument: cutPaper },
        Object.assign(new EventTarget(), { contentDocument: null }),
      ],
      0,
      new AbortController().signal,
    );
    assert.equal(daylight.scrollingElement.scrollTop, 450);
    assert.equal(paper.scrollTop, 600);
    assert.equal(cutPaper.scrollingElement.scrollTop, 0);
    assert.equal(code.scrollTop, 40);
    assert.equal(file.scrollTop, 300);
    assert.equal(rememberColumn(null), undefined);
  }
});

test("a window aligns a narrow screen and entry restores its exact latest offset", () => {
  const main = pane(1400);
  const file = pane(400, 0, "visible");
  const preview = page(main, { ".cc-item__file": file });
  alignFaces(
    page(),
    [{ contentDocument: preview }],
    0.25,
    new AbortController().signal,
  );
  assert.equal(main.scrollTop, 350);
  assert.equal(file.scrollTop, 0);
  main.scrollTop = 393;
  const restore = rememberColumn(preview);
  main.scrollTop = 0;
  const mounted = pane(1500);
  restore(page(mounted));
  assert.equal(mounted.scrollTop, 393);
});

test("inert and non-scrolling panels leave window progress in control", () => {
  const hidden = pane(600, 125);
  hidden.closest = () => ({ inert: true });
  const host = page(pane(0), { ".bp-flow": hidden });
  const target = page();
  alignFaces(
    host,
    [{ contentDocument: target }],
    1.2,
    new AbortController().signal,
  );
  assert.equal(target.scrollingElement.scrollTop, 1200);
  assert.equal(rememberColumn(host), undefined);
});

test("late documents and shells align once, early entry uses the original progress", (t) => {
  const watched = new Map();
  const previous = globalThis.MutationObserver;
  t.after(() => {
    if (previous) globalThis.MutationObserver = previous;
    else delete globalThis.MutationObserver;
  });
  globalThis.MutationObserver = class {
    constructor(notify) {
      this.notify = notify;
    }
    observe(root) {
      this.root = root;
      watched.set(root, this.notify);
    }
    disconnect() {
      watched.delete(this.root);
    }
  };
  const pending = (main) => {
    const doc = page(main);
    doc.documentElement.hasAttribute = (key) => key === "data-lens-shell";
    return doc;
  };
  const host = page(pane(0), { ".cc-status__body": pane(896, 332) });
  const early = Object.assign(new EventTarget(), {
    contentDocument: { URL: "about:blank" },
  });
  const paper = pane(913);
  const late = { contentDocument: pending(paper) };
  const canceled = { contentDocument: pending(pane(1000)) };
  const waiting = new EventTarget();
  const controller = new AbortController();
  const landingFor = alignFaces(
    host,
    [early, late, canceled, waiting],
    0,
    controller.signal,
  );
  assert.equal(watched.size, 2);
  assert.equal(paper.scrollTop, 0);
  const destination = pane(913);
  landingFor(early)(page(destination));
  assert.equal(Math.round(destination.scrollTop), 338);

  const root = late.contentDocument.documentElement;
  root.hasAttribute = () => true;
  watched.get(root)();
  assert.equal(Math.round(paper.scrollTop), 338);
  assert.equal(watched.has(root), false);
  paper.scrollTop = 444;
  landingFor(late)(page(destination));
  assert.equal(destination.scrollTop, 444);

  early.contentDocument = { ...page(), documentElement: null };
  early.dispatchEvent(new Event("load"));
  early.contentDocument = page(pane(896));
  early.dispatchEvent(new Event("load"));
  assert.equal(
    early.contentDocument.querySelector("#lens-shell main").scrollTop,
    332,
  );
  assert.equal(paper.scrollTop, 444, "late sibling cannot reset this face");
  controller.abort();
  assert.equal(watched.size, 0);
  waiting.contentDocument = page();
  waiting.dispatchEvent(new Event("load"));
  assert.equal(waiting.contentDocument.scrollingElement.scrollTop, 0);
});

test("a mounted shell aligns before its last image finishes loading", () => {
  const main = pane(1000);
  const preview = page(main);
  preview.readyState = "interactive";
  const frame = Object.assign(new EventTarget(), { contentDocument: preview });
  const land = alignFaces(page(), [frame], 0.32, new AbortController().signal);
  assert.equal(main.scrollTop, 320);
  main.scrollTop = 406;
  frame.dispatchEvent(new Event("load"));
  const mounted = pane(1000);
  land(frame)(page(mounted));
  assert.equal(mounted.scrollTop, 406);
});
