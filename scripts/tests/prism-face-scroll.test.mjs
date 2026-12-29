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
        { contentDocument: null },
      ],
      0,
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
  alignFaces(page(), [{ contentDocument: preview }], 0.25);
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
  alignFaces(host, [{ contentDocument: target }], 1.2);
  assert.equal(target.scrollingElement.scrollTop, 1200);
  assert.equal(rememberColumn(host), undefined);
});
