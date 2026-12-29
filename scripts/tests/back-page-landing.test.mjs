import assert from "node:assert/strict";
import test from "node:test";
import { onSameTabClick } from "../../src/prism/shells/back-page/dom.ts";

test("only a same-tab previous chapter click arms the last page", () => {
  const link = new EventTarget();
  link.hasAttribute = (name) => name === "download" && link.download;
  let landAtEnd = false;
  onSameTabClick(link, () => (landAtEnd = true));

  function click(props = {}, canceled = false) {
    landAtEnd = false;
    const event = Object.assign(new Event("click", { cancelable: true }), {
      button: 0,
      detail: 1,
      ...props,
    });
    if (canceled) event.preventDefault();
    link.dispatchEvent(event);
    assert.equal(
      event.defaultPrevented,
      canceled,
      "leave navigation to the link",
    );
    return landAtEnd;
  }

  for (const key of ["ctrlKey", "metaKey", "shiftKey", "altKey"]) {
    assert.equal(click({ [key]: true }), false, key);
  }
  assert.equal(click({ button: 1 }), false, "middle click");
  assert.equal(click({ button: 2 }), false, "secondary click");
  assert.equal(click({}, true), false, "already canceled");
  link.target = "_blank";
  assert.equal(click(), false, "new tab");
  link.target = "_self";
  link.download = true;
  assert.equal(click(), false, "download");
  link.download = false;
  assert.equal(click(), true, "primary click");
  link.target = "";
  assert.equal(click({ detail: 0 }), true, "Enter on the link");
});
