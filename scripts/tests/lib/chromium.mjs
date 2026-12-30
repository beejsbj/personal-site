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
function* candidates({
  override = process.env.PRISM_CHROMIUM,
  executable,
} = {}) {
  if (override) {
    yield override;
    return;
  }
  try {
    executable ??= chromium.executablePath();
  } catch (error) {
    if (error.message === "Browser is not supported on current platform")
      return;
    throw error;
  }
  if (runnable(executable)) yield executable;
  // The macOS executable sits several levels inside an app bundle.
  let installation = dirname(executable);
  while (!/^chromium-\d+$/.test(basename(installation))) {
    const parent = dirname(installation);
    if (parent === installation) return;
    installation = parent;
  }
  // Use Playwright's browser build even when Node runs under emulation.
  const folder = relative(installation, executable).split(sep)[0];
  const suffix = /^chrome-(linux64|linux-arm64|mac-x64|mac-arm64|win64)$/.exec(
    folder,
  )?.[1];
  if (!suffix) return;
  const cache = dirname(installation);
  const binary = "chrome-headless-shell";
  const shell = (name) =>
    join(
      cache,
      name,
      binary + "-" + suffix,
      suffix === "win64" ? binary + ".exe" : binary,
    );
  const pinned = shell(
    basename(installation).replace("chromium-", "chromium_headless_shell-"),
  );
  if (runnable(pinned)) yield pinned;
  // Shared caches may allow traversal without directory listing.
  let names;
  try {
    names = fs.readdirSync(cache);
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code))
      return;
    throw error;
  }
  for (const path of names
    .filter((name) => /^chromium_headless_shell-\d+$/.test(name))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    .map(shell)) {
    if (path !== pinned && runnable(path)) yield path;
  }
}

export function findChromium(options) {
  return candidates(options).next().value ?? null;
}

// An executable can still be an incomplete installation. Never replace a
// caller's explicit browser or convert failed launches into a passing skip.
export async function launchChromium(options) {
  const errors = [];
  for (const executablePath of candidates(options)) {
    try {
      return await chromium.launch({ executablePath });
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  throw new AggregateError(errors, "No discovered Chromium could launch");
}
