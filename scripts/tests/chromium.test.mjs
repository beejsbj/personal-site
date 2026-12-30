import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";
import { findChromium, launchChromium } from "./lib/chromium.mjs";

test("Prism discovers the native Playwright shell and respects explicit overrides", async (t) => {
  const cache = fs.mkdtempSync(join(tmpdir(), "prism-browser-"));
  t.after(() => fs.rmSync(cache, { recursive: true, force: true }));
  const touch = (path) => {
    fs.mkdirSync(dirname(path), { recursive: true });
    fs.writeFileSync(path, "", { mode: 0o755 });
    return path;
  };
  // Playwright uses mac-arm64 under Rosetta and win64 on Windows ARM64.
  const app = "Google Chrome for Testing";
  const mac = join(app + ".app", "Contents", "MacOS", app);
  const builds = {
    linux64: "chrome",
    "linux-arm64": "chrome",
    "mac-x64": mac,
    "mac-arm64": mac,
    win64: "chrome.exe",
  };
  for (const [suffix, binary] of Object.entries(builds)) {
    const installation = join(cache, "chromium-100");
    const executable = join(installation, "chrome-" + suffix, binary);
    const find = () => findChromium({ override: "", executable });
    assert.equal(find(), null);
    const name = "chrome-headless-shell";
    const shell = (n) =>
      touch(
        join(
          cache,
          "chromium_headless_shell-" + n,
          name + "-" + suffix,
          suffix === "win64" ? name + ".exe" : name,
        ),
      );
    shell(99);
    const fallback = shell(101);
    assert.equal(find(), fallback);
    const pinned = shell(100);
    const newest = shell(102);
    assert.equal(find(), pinned);
    if (process.platform !== "win32") {
      fs.chmodSync(dirname(installation), 0o100);
      try {
        assert.equal(find(), pinned);
      } finally {
        fs.chmodSync(dirname(installation), 0o700);
      }
      fs.chmodSync(pinned, 0o600);
      fs.chmodSync(touch(executable), 0o600);
      assert.equal(find(), newest);
      fs.chmodSync(executable, 0o755);
      fs.chmodSync(pinned, 0o755);
    }
    touch(executable);
    assert.equal(find(), executable);
    if (suffix === "linux64") {
      const launch = t.mock.method(
        chromium,
        "launch",
        async ({ executablePath }) => {
          if (executablePath !== fallback) throw new Error("broken install");
          return executablePath;
        },
      );
      assert.equal(
        await launchChromium({ override: "", executable }),
        fallback,
      );
      assert.equal(launch.mock.callCount(), 4);
      await assert.rejects(
        launchChromium({ override: executable }),
        /broken install/,
      );
      launch.mock.restore();
    }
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
