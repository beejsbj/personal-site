import fs from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { chromium } from "playwright-core";

function runnable(path) {
  try {
    fs.accessSync(path, fs.constants.X_OK);
    return fs.statSync(path).isFile();
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code))
      return false;
    throw error;
  }
}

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
  const full = runnable(executable) ? executable : null;
  // The macOS executable sits several levels inside an app bundle.
  let installation = dirname(executable);
  while (!/^chromium-\d+$/.test(basename(installation))) {
    const parent = dirname(installation);
    if (parent === installation) return full;
    installation = parent;
  }
  // Use Playwright's browser build even when Node runs under emulation.
  const folder = relative(installation, executable).split(sep)[0];
  const suffix = /^chrome-(linux64|linux-arm64|mac-x64|mac-arm64|win64)$/.exec(
    folder,
  )?.[1];
  if (!suffix) return full;
  const cache = dirname(installation);
  const binary = "chrome-headless-shell";
  const shell = (name) =>
    join(
      cache,
      name,
      binary + "-" + suffix,
      suffix === "win64" ? binary + ".exe" : binary,
    );
  // Playwright can expose an executable before extraction has finished.
  if (full && fs.existsSync(join(installation, "INSTALLATION_COMPLETE")))
    return full;
  const pinned = shell(
    basename(installation).replace("chromium-", "chromium_headless_shell-"),
  );
  if (runnable(pinned)) return pinned;
  if (full) return full;
  // Shared caches may allow traversal without directory listing.
  let names;
  try {
    names = fs.readdirSync(cache);
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code))
      return null;
    throw error;
  }
  return (
    names
      .filter((name) => /^chromium_headless_shell-\d+$/.test(name))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
      .map(shell)
      .find(runnable) ?? null
  );
}
