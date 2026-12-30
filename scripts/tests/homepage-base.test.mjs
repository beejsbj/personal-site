import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import test from "node:test";
import { isServerRoute } from "./lib/server-routes.mjs";

// Run after `pnpm build`: these assertions inspect what will actually ship.
const outputDir = fileURLToPath(new URL("../../dist/client/", import.meta.url));
const html = readFileSync(join(outputDir, "index.html"), "utf8");
const siteUrl = new URL("https://burooj.dev/");

function attributes(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(
      ([, name, doubleQuoted, singleQuoted, unquoted]) => [
        name.toLowerCase(),
        doubleQuoted ?? singleQuoted ?? unquoted,
      ],
    ),
  );
}

function tags(name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map(
    ([tag]) => attributes(tag),
  );
}

function plainText(value) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function meta(key, value) {
  return tags("meta").find((tag) => tag[key] === value)?.content;
}

test("approved warm welcome is the production homepage, without comparison controls", () => {
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  assert.equal(headings.length, 1, "Homepage must have exactly one h1");
  assert.match(plainText(headings[0][1]), /Burooj here\s*!/);
  assert.doesNotMatch(html, /prototype-switcher|data-variant-panel|noindex/i);
  for (const tag of tags("a")) {
    if (tag.href) {
      assert.equal(
        new URL(tag.href.replaceAll("&amp;", "&"), siteUrl).searchParams.has(
          "variant",
        ),
        false,
        `Comparison query leaked into link: ${tag.href}`,
      );
    }
  }
});

test("main landmark and keyboard skip destination remain accessible", () => {
  const main = tags("main");
  assert.equal(main.length, 1, "Homepage must have exactly one main landmark");
  assert.equal(main[0].id, "main-content");
  assert.equal(main[0].tabindex, "-1");
  assert.ok(
    tags("a").some(
      (tag) =>
        tag.href === "#main-content" &&
        tag.class?.split(/\s+/).includes("skip-link"),
    ),
    "Missing skip-to-content link",
  );
  assert.equal(
    [...html.matchAll(/\bid=["']main-content["']/g)].length,
    1,
    "Skip target must be unique",
  );
});

test("opening work uses one real feature without duplicating the selected projects", () => {
  const projects = [
    ...html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/gi),
  ]
    .map(([, attrs, body]) => ({ ...attributes(attrs), body }))
    .filter((article) => article.class?.split(/\s+/).includes("project-row"));
  assert.equal(projects.length, 3);
  assert.equal(
    projects.filter((article) =>
      article.class.split(/\s+/).includes("project-row--feature"),
    ).length,
    1,
  );
  assert.ok(projects[0].class.split(/\s+/).includes("project-row--feature"));
  assert.match(projects[0].body, /href="\/projects\/dayshaper"/);
  assert.match(projects[0].body, /<img\b/);
  assert.match(
    plainText(projects[0].body),
    /Personal design &amp; development/,
  );
});

test("the ball nav is the one navigation, its homepage form a real labelled list", () => {
  // Round 4 reversed "balls beside the text menu": one nav, the balls,
  // with all six destinations and native tab order.
  const navs = [...html.matchAll(/<nav\b([^>]*)>([\s\S]*?)<\/nav>/gi)].map(
    ([, attrs, body]) => ({ ...attributes(`<nav ${attrs}>`), attrs, body }),
  );
  assert.equal(navs.length, 1, "One nav, not two");
  const [balls] = navs;
  assert.match(balls.attrs, /\bdata-ball-nav\b/);
  assert.equal(balls["aria-label"], "Main navigation");
  assert.equal(balls["data-form"], "cluster", "Homepage uses the cluster form");
  assert.equal(balls["aria-hidden"], undefined);
  const links = [...balls.body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(
    ([, attrs, body]) => ({
      ...attributes(`<a ${attrs}>`),
      attrs,
      text: plainText(body),
    }),
  );
  assert.deepEqual(
    links.map((link) => link.text),
    [
      "Home",
      "Projects",
      "Lab",
      "About",
      "Writing",
      "Say hello (email)",
    ],
    "Six balls in order; Writing is on the site now, and the outbound ball says where it goes",
  );
  for (const link of links) {
    assert.ok(link.href, "Every ball is a real link");
    assert.match(link.attrs, /\bdata-ball\b/);
    assert.equal(link["aria-hidden"], undefined);
    assert.equal(link.tabindex, undefined, "Balls keep native tab order");
  }
  const current = links.filter((link) => link["aria-current"] === "page");
  assert.equal(current.length, 1, "The current page's ball is marked");
  assert.equal(current[0].href, "/");
  assert.equal(current[0]["data-tone"], "wine", "Current ball is burgundy");
  // The giant initials no longer sit at the foot of the page; they peek
  // from script only, so nothing of them ships in the markup.
  assert.doesNotMatch(html, /giant-initials|class="initial-peek/);
});

test("nothing focusable hides from assistive technology or jumps the tab order", () => {
  assert.doesNotMatch(html, /\btabindex\s*=\s*["']?[1-9]/i);
  for (const [, body] of html.matchAll(
    /<(\w+)\b[^>]*\baria-hidden=["']true["'][^>]*>([\s\S]*?)<\/\1>/gi,
  )) {
    assert.doesNotMatch(
      body,
      /<(?:a|button|input|select|textarea)\b|\btabindex\s*=\s*["']?0/i,
      "Focusable content inside aria-hidden",
    );
  }
});

test("homepage preserves canonical and social metadata", () => {
  assert.equal(
    tags("link").find((tag) => tag.rel === "canonical")?.href,
    siteUrl.href,
  );
  assert.ok(meta("name", "description")?.trim(), "Missing description");
  assert.equal(meta("property", "og:description"), meta("name", "description"));
  assert.ok(meta("property", "og:title")?.includes("Burooj"));
  assert.equal(
    meta("property", "og:image"),
    "https://burooj.dev/images/burooj4.jpg",
  );
  assert.equal(meta("name", "twitter:image"), meta("property", "og:image"));
});

test("homepage projects, current work, and dated updates remain present", () => {
  const links = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(
    ([, attrs, body]) => ({ ...attributes(attrs), text: plainText(body) }),
  );
  for (const [slug, title] of [
    ["dayshaper", "Dayshaper"],
    ["api3-ecosystem", "API3 Ecosystem"],
    ["conduit-market", "Conduit Market"],
  ]) {
    assert.ok(
      links.some(
        (link) =>
          link.href?.replace(/\/$/, "") === `/projects/${slug}` &&
          link.text.includes(title),
      ),
      `Missing project link: ${title}`,
    );
  }
  for (const text of [
    "Currently",
    "bjslab",
    "Recent updates",
    "A stable home for the API3 showcase",
    "Conduit Market joins the portfolio",
    "The QRNG demos are playable again",
  ]) {
    assert.ok(
      plainText(html).includes(text),
      `Missing homepage content: ${text}`,
    );
  }
  for (const date of ["2026-09-02", "2026-07-01", "2026-06-20"]) {
    assert.ok(
      tags("time").some((tag) => tag.datetime === date),
      `Missing update date: ${date}`,
    );
  }
});

test("local links, stylesheets, icons, and image sources resolve in built output", () => {
  const references = [
    ...tags("a").map((tag) => tag.href),
    ...tags("link").map((tag) => tag.href),
    ...tags("img").map((tag) => tag.src),
  ].filter(Boolean);
  assert.ok(tags("img").length > 0, "Expected portrait and project images");
  for (const reference of references) {
    const url = new URL(reference.replaceAll("&amp;", "&"), siteUrl);
    if (url.origin !== siteUrl.origin) continue;
    const pathname = decodeURIComponent(url.pathname);
    const candidates = [
      join(outputDir, pathname),
      join(outputDir, pathname, "index.html"),
    ];
    assert.ok(
      isServerRoute(pathname) ||
        candidates.some((path) => {
          try {
            return statSync(path).isFile();
          } catch {
            return false;
          }
        }),
      `Local reference does not resolve in dist/client: ${reference}`,
    );
  }
});

test("selected list covers and portrait stay within their image budgets", async () => {
  const { default: sharp } = await import("sharp");
  const candidate = async (image, width) => {
    const choices = image.srcset.split(", ").map((item) => {
      const [url, descriptor] = item.split(" ");
      return { url, pixels: Number.parseInt(descriptor, 10) };
    });
    const selected = choices.find(({ pixels }) => pixels >= width);
    assert.ok(selected, image.src);
    const file = join(outputDir, selected.url);
    const info = await sharp(file).metadata();
    assert.equal(info.format, "webp");
    assert.equal(info.width, selected.pixels);
    assert.ok(statSync(join(outputDir, image.src)).isFile());
    return statSync(file).size;
  };
  const portrait = tags("img").find((image) => image.fetchpriority === "high");
  assert.equal(
    portrait.sizes,
    "(max-width: 40.625rem) 4.25rem, (max-width: 62.5rem) 9.75rem, 8.75rem",
  );
  assert.ok((await candidate(portrait, 156 * 2)) <= 40 * 1024);
  assert.ok((await candidate(portrait, 160)) <= 40 * 1024);
  assert.ok((await candidate(portrait, 304)) <= 80 * 1024);
  for (const [path, slot, budget] of [
    ["index.html", 326, 100],
    ["projects/index.html", 294, 350],
  ]) {
    const page = readFileSync(join(outputDir, path), "utf8");
    const covers = [...page.matchAll(/<img\b[^>]*>/gi)]
      .map(([tag]) => attributes(tag))
      .filter(
        (img) =>
          img.src.startsWith("/images/projects/") ||
          img.src === "/images/speedbreaker/hero.png",
      );
    assert.ok(covers.length > 0);
    let bytes = 0;
    for (const cover of covers) {
      assert.equal(cover.loading, "lazy");
      if (path === "index.html") {
        const desktop = cover === covers[0]
          ? "min(45vw - 12.46875rem, 21.84375rem)"
          : "10.375rem";
        assert.equal(
          cover.sizes,
          `(max-width: 40.625rem) calc(100vw - 4rem), (max-width: 62.5rem) calc(100vw - 23.6875rem), ${desktop}`,
        );
      } else assert.match(cover.sizes, /^auto,/);
      bytes += await candidate(cover, slot * 2);
    }
    assert.ok(bytes <= budget * 1024, `${path} requested ${bytes} bytes`);
  }
});
