import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { chromium } from "playwright-core";

/** Let Playwright resolve platform, XDG and PLAYWRIGHT_BROWSERS_PATH.
 * A headless-only install may omit its full Chromium executable. */
export function findChromium({
  override = process.env.PRISM_CHROMIUM,
  executable,
} = {}) {
  if (override) return override;
  try {
    executable ??= chromium.executablePath();
  } catch (error) {
    if (error.message === "Browser is not supported on current platform")
      return null;
    throw error;
  }
  if (existsSync(executable)) return executable;
  // The macOS executable sits several levels inside an app bundle.
  let installation = dirname(executable);
  while (!/^chromium-\d+$/.test(basename(installation))) {
    const parent = dirname(installation);
    if (parent === installation) return null;
    installation = parent;
  }
  // Use Playwright's browser build even when Node runs under emulation.
  const folder = relative(installation, executable).split(sep)[0];
  const suffix = /^chrome-(linux64|linux-arm64|mac-x64|mac-arm64|win64)$/.exec(
    folder,
  )?.[1];
  if (!suffix) return null;
  const cache = dirname(installation);
  if (!existsSync(cache)) return null;
  const binary =
    suffix === "win64" ? "chrome-headless-shell.exe" : "chrome-headless-shell";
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
