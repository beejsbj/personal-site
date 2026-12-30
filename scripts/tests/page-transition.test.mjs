import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../../src/design/unique/page-transition.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const css = readFileSync(
  new URL("../../src/design/unique/PageTransition.astro", import.meta.url),
  "utf8",
);

const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

/** A link from the family: classes, its box, and (for text) its lines. */
const link = ({ classes = [], ball = false, box, lines = [], paint }) => ({
  classList: { contains: (name) => classes.includes(name) },
  matches: (selector) => selector === "[data-ball]" && ball,
  getBoundingClientRect: () => box,
  querySelector: (selector) =>
    selector === ".ds-link__body" ? { getClientRects: () => lines } : null,
  paint,
});

const load = () => {
  const context = {
    exports: {},
    getComputedStyle: (element, pseudo) => ({
      height: pseudo === "::before" ? (element.paint ?? "auto") : "auto",
    }),
  };
  vm.runInNewContext(compiled, context);
  return context.exports;
};

test("each family member is recognised, so a pill is never seeded as a ball", () => {
  const { linkKind } = load();
  assert.equal(linkKind(link({ ball: true })), "ball");
  assert.equal(linkKind(link({ classes: ["ds-link--pill"] })), "pill");
  assert.equal(linkKind(link({ classes: ["ds-link--text"] })), "text");
  assert.equal(linkKind(link({})), undefined);
});

test("a pill seeds from its own stretched paint: full width, its height, centred", () => {
  const { seedBox } = load();
  const pill = link({
    classes: ["ds-link--pill"],
    box: rect(600, 500, 113, 44),
    paint: "36px",
  });
  assert.deepEqual(
    { ...seedBox(pill, "pill") },
    { left: 600, top: 504, width: 113, height: 36 },
  );
});

test("a project cover uses the matching title in its own article", () => {
  const { seedSource } = load();
  const title = {
    href: "/projects/one",
    querySelector: (selector) =>
      selector === ".link-label" ? { textContent: "  One\n project  " } : null,
  };
  const cover = {
    ...link({ classes: ["ds-media"], box: rect(120, 40, 280, 200) }),
    href: title.href,
    closest: (selector) =>
      selector === "article" ? { querySelector: () => title } : null,
  };
  assert.equal(seedSource(cover).label, "One project");
  title.href = "/projects/other";
  assert.equal(seedSource(cover).label, "");
});

test("the ball seed follows the translated and squashed face", () => {
  const { seedSource } = load();
  const ball = link({ ball: true, box: rect(100, 80, 80, 80) });
  const painted = rect(102, 75, 86, 84);
  ball.querySelector = (selector) =>
    selector === ".ball-face" ? { getBoundingClientRect: () => painted } : null;
  assert.equal(seedSource(ball).rect, painted);
});

test("wrapped words stay in place as the second line starts the sheet", () => {
  const { seedSource, seedBox } = load();
  const words = link({
    classes: ["ds-link--text"],
    box: rect(12, 48, 240, 54),
    lines: [rect(12, 48, 240, 27), rect(12, 75, 82, 27)],
  });
  assert.equal(seedSource(words).wrapped, true);
  assert.deepEqual(
    { ...seedBox(words, "text", { x: 40, y: 90 }) },
    { left: 12, top: 75, width: 82, height: 27 },
  );
});

test("a text link seeds from the line of words that was clicked", () => {
  const { seedBox } = load();
  const words = link({
    classes: ["ds-link--text"],
    box: rect(100, 100, 300, 64),
    lines: [rect(250, 100, 150, 32), rect(100, 132, 120, 32)],
  });
  assert.deepEqual(
    { ...seedBox(words, "text", { x: 140, y: 150 }) },
    { left: 100, top: 132, width: 120, height: 32 },
  );
  // Keyboard (no point): the first line.
  assert.deepEqual(
    { ...seedBox(words, "text") },
    { left: 250, top: 100, width: 150, height: 32 },
  );
});

test("pills and text swell as a pill, balls as a circle", () => {
  assert.match(
    css,
    /\[data-from="pill"\], \[data-from="text"\]\) \.page-cover__sheet \{\s*animation-name: page-swell-pill/,
  );
  assert.match(
    css,
    /@keyframes page-swell-pill \{\s*from \{\s*clip-path: inset\(\s*var\(--seed-t\)/,
  );
  // The cover still takes the pointer while it is up, and a stray link's
  // fallback ball stays capped.
  assert.match(css, /\.page-cover \{[^}]*pointer-events: auto/);
  assert.match(
    css,
    /\.page-cover__ball \{[^}]*max-width: var\(--page-ball-max\)/,
  );
});

/** Fire the router events with the cover animation completed immediately.
 * Loading and swapping remain under the test's control. */
function navigation(timer = () => 1, animate = true) {
  class Element extends EventTarget {
    inert = false;
    dataset = {};
    classList = { contains: () => false };
    style = {
      setProperty(name, value) { this[name] = value; },
      removeProperty(name) { delete this[name]; },
      getPropertyValue(name) { return this[name] ?? ""; },
      getPropertyPriority() { return ""; },
    };
    getAttribute() {}
    setAttribute() {}
    removeAttribute() {}
    hasAttribute() {
      return false;
    }
    append() {}
    remove() {}
    closest() {
      return this;
    }
    querySelector(selector) {
      if (selector === ".page-cover__title" && animate) {
        queueMicrotask(() => this.dispatchEvent(new Event("animationend")));
        return this;
      }
      return null;
    }
  }
  const body = new Element();
  const document = Object.assign(new EventTarget(), {
    body,
    documentElement: new Element(),
    createElement: () => new Element(),
  });
  const motion = Object.assign(new EventTarget(), { matches: true });
  const window = Object.assign(new EventTarget(), {
    innerHeight: 800,
    innerWidth: 1200,
    matchMedia: () => motion,
    setTimeout: timer,
    clearTimeout() {},
  });
  const context = {
    exports: {},
    document,
    window,
    queueMicrotask,
    Element,
    getComputedStyle: () => ({ fontSize: "18px" }),
  };
  vm.runInNewContext(compiled, context);
  context.exports.installPageTransition();
  const prepare = (loader = async () => {}, navigationType = "push") => {
    const controller = new AbortController();
    const sourceElement = Object.assign(
      new Element(),
      link({ ball: true, box: rect(0, 0, 80, 80) }),
    );
    const event = Object.assign(new Event("astro:before-preparation", { cancelable: true }), {
      sourceElement,
      navigationType,
      signal: controller.signal,
      loader,
    });
    document.dispatchEvent(event);
    return { abort: () => controller.abort(), load: event.loader, event };
  };
  const swap = () =>
    document.dispatchEvent(
      Object.assign(new Event("astro:before-swap"), {
        newDocument: { documentElement: new Element() },
      }),
    );
  const restore = () =>
    window.dispatchEvent(
      Object.assign(new Event("pageshow"), { persisted: true }),
    );
  return { body, prepare, swap, restore, motion, document };
}

test("a slow cover blocks keyboard input until the outgoing page swaps", async () => {
  const page = navigation();
  const destination = Promise.withResolvers();
  const pending = page.prepare(() => destination.promise).load();
  await Promise.resolve();
  assert.equal(page.body.inert, true, "still covered after the animation");
  destination.resolve();
  await pending;
  assert.equal(page.body.inert, true, "still covered before the snapshot");
  page.swap();
  assert.equal(page.body.inert, false);
  page.prepare(undefined, "traverse");
  assert.equal(page.body.inert, false, "no cover on history traversal");
});

test("cover cleanup restores only the input it blocked", async () => {
  const page = navigation();
  page.prepare().abort();
  assert.equal(page.body.inert, false);
  const failed = page.prepare(async () => {
    throw new Error("failed");
  });
  await assert.rejects(failed.load(), /failed/);
  assert.equal(page.body.inert, false);
  page.prepare();
  failed.abort();
  assert.equal(page.body.inert, true, "stale abort left the next cover alone");
  page.restore();
  assert.equal(page.body.inert, false);
  page.body.inert = true;
  page.prepare().abort();
  assert.equal(page.body.inert, true, "already inert before preparation");
});

test("a prevented preparation releases input without a swap or abort", async () => {
  const page = navigation();
  const fallback = page.prepare(async () => fallback.event.preventDefault());
  const style = fallback.event.sourceElement.style;
  assert.equal(style.opacity, "0");
  await fallback.load();
  assert.equal(style.opacity, "", "the original ball is visible after fallback");
  assert.equal(fallback.event.signal.aborted, false);
  assert.equal(page.body.inert, false);
  const canceled = page.prepare();
  canceled.event.preventDefault();
  await Promise.resolve();
  assert.equal(page.body.inert, false, "a canceled dispatch skips the loader");
});

test("a covered page yields to reduced motion and to a new Prism hold", () => {
  const page = navigation();
  page.prepare();
  assert.equal(page.body.inert, true);
  page.motion.matches = false;
  page.motion.dispatchEvent(new Event("change"));
  assert.equal(page.body.inert, false, "the cover is no longer visible");

  page.motion.matches = true;
  const pending = page.prepare();
  assert.equal(page.body.inert, true);
  page.document.dispatchEvent(new Event("prism:open"));
  assert.equal(page.body.inert, false, "Prism must capture an interactive body");
  page.body.inert = true;
  pending.abort();
  assert.equal(page.body.inert, true, "the old cover cannot release Prism's hold");
});

test("Escape releases input while Astro still waits for the destination", async () => {
  const page = navigation();
  const destination = Promise.withResolvers();
  const pending = page.prepare(() => destination.promise).load();
  await Promise.resolve();
  assert.equal(page.body.inert, true);
  page.document.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
  assert.equal(page.body.inert, false);
  destination.resolve();
  await pending;
  assert.equal(page.body.inert, false);
});

test("a dismissed cover does not wait for its animation timer", async () => {
  const page = navigation(undefined, false);
  const pending = page.prepare().load();
  page.document.dispatchEvent(new Event("prism:open"));
  const result = await Promise.race([
    pending.then(() => "dismissed"),
    new Promise((resolve) => setImmediate(() => resolve("waiting"))),
  ]);
  assert.equal(result, "dismissed");
  assert.equal(page.body.inert, false);
});

test("a stalled load releases input without Escape and cannot drop a later cover", async () => {
  const timers = [];
  const page = navigation((callback, ms) => timers.push({ callback, ms }));
  const destination = Promise.withResolvers();
  const pending = page.prepare(() => destination.promise).load();
  await Promise.resolve();
  assert.equal(page.body.inert, true);
  assert.equal(timers[0].ms, 2000);
  timers[0].callback();
  assert.equal(page.body.inert, false, "no input required to recover");
  page.prepare();
  timers[0].callback();
  destination.resolve();
  await pending;
  assert.equal(page.body.inert, true, "the new cover owns the hold");
});
