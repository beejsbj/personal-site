import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the archived Roulette entry shares the QRNG project's demo and source", () => {
  const links = (path) => {
    const file = new URL(`../../src/content/${path}.md`, import.meta.url);
    const header = readFileSync(file, "utf8").split("---")[1];
    return [...header.matchAll(/^    url: "([^"]+)"/gm)].map(([, url]) => url);
  };
  const current = links("projects/qrng").filter((url) =>
    url.includes("qrng-roulette"),
  );
  assert.equal(current.length, 2);
  assert.deepEqual(links("lab/roulette"), current);
  for (const url of current) {
    assert.ok(!new URL(url).hostname.endsWith(".netlify.app"));
  }
});
