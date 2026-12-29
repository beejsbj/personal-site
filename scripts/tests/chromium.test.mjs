import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { findChromium } from "./lib/chromium.mjs";

test("Prism discovers the native Playwright shell and respects explicit overrides", (t) => {
  const cache = mkdtempSync(join(tmpdir(), "prism-browser-"));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const executable = join(
    cache,
    "chromium-100",
    "app",
    "Contents",
    "MacOS",
    "Chrome",
  );
  const find = (platform, arch) =>
    findChromium({ override: "", executable, platform, arch });
  const touch = (path) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "");
    return path;
  };
  assert.equal(find("linux", "x64"), null);
  for (const [platform, arch, suffix] of [
    ["linux", "x64", "linux64"],
    ["linux", "arm64", "linux-arm64"],
    ["darwin", "x64", "mac-x64"],
    ["darwin", "arm64", "mac-arm64"],
    ["win32", "x64", "win64"],
  ]) {
    const shell = (n) =>
      touch(
        join(
          cache,
          "chromium_headless_shell-" + n,
          "chrome-headless-shell-" + suffix,
          platform === "win32"
            ? "chrome-headless-shell.exe"
            : "chrome-headless-shell",
        ),
      );
    shell(99);
    const newest = shell(100);
    assert.equal(find(platform, arch), newest);
  }
  touch(executable);
  assert.equal(find("darwin", "arm64"), executable);
  assert.equal(
    findChromium({ override: "no-silent-fallback", executable }),
    "no-silent-fallback",
  );
});
