import assert from "node:assert/strict";
import test from "node:test";
import { createShellMotion } from "../../src/prism/shell-motion.ts";

test("a frame reading reduced motion cannot consume a shell notification", () => {
  let reduced = false;
  const lists = [];
  // Chromium can update a list's last seen value on a synchronous read,
  // before the scheduled change notifications run.
  class Query extends EventTarget {
    seen = reduced;
    get matches() {
      this.seen = reduced;
      return reduced;
    }
    flush() {
      if (this.seen === reduced) return;
      this.seen = reduced;
      this.dispatchEvent(
        Object.assign(new Event("change"), { matches: reduced }),
      );
    }
  }
  const controller = new AbortController();
  const motion = createShellMotion(controller.signal, (query) => {
    assert.equal(query, "(prefers-reduced-motion: reduce)");
    const list = new Query();
    lists.push(list);
    return list;
  });
  const changes = [];
  motion.onMotionChange((value) => changes.push(value));
  assert.equal(motion.reducedMotion, false);
  function toggle() {
    reduced = !reduced;
    assert.equal(motion.reducedMotion, reduced);
    for (const list of lists) list.flush();
  }
  toggle();
  assert.deepEqual(changes, [true]);
  toggle();
  assert.deepEqual(changes, [true, false]);
  controller.abort();
  toggle();
  assert.deepEqual(changes, [true, false]);
});
