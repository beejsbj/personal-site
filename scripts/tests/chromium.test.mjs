import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";
import { findChromium } from "./lib/chromium.mjs";

test("Prism discovers the native Playwright shell and respects explicit overrides", (t) => {
  const cache = fs.mkdtempSync(join(tmpdir(), "prism-browser-"));
  t.after(() => fs.rmSync(cache, { recursive: true, force: true }));
  const touch = (path) => {
    fs.mkdirSync(dirname(path), { recursive: true });
    fs.writeFileSync(path, "", { mode: 0o755 });
    return path;
  };
  for (const suffix of [
    "linux64",
    "linux-arm64",
    "mac-x64",
    "mac-arm64",
    "win64",
  ]) {
    // Playwright uses mac-arm64 under Rosetta and win64 on Windows ARM64.
    const binary = suffix.startsWith("mac-")
      ? join(
          "Google Chrome for Testing.app",
          "Contents",
          "MacOS",
          "Google Chrome for Testing",
        )
      : suffix === "win64"
        ? "chrome.exe"
        : "chrome";
    const executable = join(cache, "chromium-100", "chrome-" + suffix, binary);
    const find = () => findChromium({ override: "", executable });
    assert.equal(find(), null);
    const shell = (n) =>
      touch(
        join(
          cache,
          "chromium_headless_shell-" + n,
          "chrome-headless-shell-" + suffix,
          suffix === "win64"
            ? "chrome-headless-shell.exe"
            : "chrome-headless-shell",
        ),
      );
    shell(98);
    const fallback = shell(99);
    assert.equal(find(), fallback);
    const pinned = shell(100);
    const newest = shell(102);
    assert.equal(find(), pinned);
    if (process.platform !== "win32") {
      fs.chmodSync(pinned, 0o600);
      fs.chmodSync(touch(executable), 0o600);
      assert.equal(find(), newest);
      fs.chmodSync(executable, 0o755);
    }
    touch(executable);
    assert.equal(find(), executable);
    assert.equal(
      findChromium({ override: "explicit", executable }),
      "explicit",
    );
  }
});

test("an explicit browser works even on an unsupported Playwright host", (t) => {
  const lookup = t.mock.method(chromium, "executablePath", () => {
    throw new Error("Browser is not supported on current platform");
  });
  assert.equal(findChromium({ override: "explicit" }), "explicit");
  assert.equal(lookup.mock.callCount(), 0);
  assert.equal(findChromium({ override: "" }), null);
});
