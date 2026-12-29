import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { chromium } from "playwright-core";

const shells = {
  "darwin-arm64": "mac-arm64",
  "darwin-x64": "mac-x64",
  "linux-x64": "linux64",
  "linux-arm64": "linux-arm64",
  "win32-x64": "win64",
};

/** Let Playwright resolve platform, XDG and PLAYWRIGHT_BROWSERS_PATH.
 * A headless-only install may omit its full Chromium executable. */
export function findChromium({
  override = process.env.PRISM_CHROMIUM,
  executable = chromium.executablePath(),
  platform = process.platform,
  arch = process.arch,
} = {}) {
  if (override) return override;
  if (existsSync(executable)) return executable;
  const suffix = shells[`${platform}-${arch}`];
  if (!suffix) return null;
  // The macOS executable sits several levels inside an app bundle.
  let installation = dirname(executable);
  while (!/^chromium-\d+$/.test(basename(installation))) {
    const parent = dirname(installation);
    if (parent === installation) return null;
    installation = parent;
  }
  const cache = dirname(installation);
  if (!existsSync(cache)) return null;
  const binary =
    platform === "win32"
      ? "chrome-headless-shell.exe"
      : "chrome-headless-shell";
  return (
    readdirSync(cache)
      .filter((name) => /^chromium_headless_shell-\d+$/.test(name))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
      .map((name) =>
        join(cache, name, `chrome-headless-shell-${suffix}`, binary),
      )
      .find((path) => existsSync(path)) ?? null
  );
}
