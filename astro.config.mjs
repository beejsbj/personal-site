import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { variants, variantPath } from "./src/lib/responsive-images.mjs";
import vercel from "@astrojs/vercel";

const excludedPaths = new Set([
  "/e4p/",
  "/garden/",
  "/style-guide/",
  "/design-system/",
  // only redirects to /about/resume now
  "/resume/",
  "/lab/e4p/",
  "/lab/garden/",
  "/lab/flashcards/",
  "/lab/style-guide/",
  "/prism/harness/",
  "/prism/atlas/",
]);

export default defineConfig({
  site: "https://burooj.dev",
  redirects: {
    "/lab/e4p": "/projects/e4p",
    "/lab/garden": "/projects/garden",
    "/lab/flashcards": "/projects/flashcards",
    "/lab/style-guide": "/style-guide",
  },
  integrations: [
    {
      name: "portfolio-images",
      hooks: {
        "astro:build:generated": async ({ dir }) => {
          for (const [src, widths] of variants) {
            const original = fileURLToPath(
              new URL(`./public${src}`, import.meta.url),
            );
            for (const width of widths) {
              const path = new URL(variantPath(src, width).slice(1), dir);
              await sharp(original)
                .resize({ width })
                .webp({ quality: 82 })
                .toFile(fileURLToPath(path));
            }
          }
        },
      },
    },
    sitemap({
      customSitemaps: ["https://burooj.dev/writing/sitemap.xml"],
      filter: (page) => !excludedPaths.has(new URL(page).pathname),
    }),
  ],
  // Runtime writing must not change the authored update snapshot that the
  // static Daylight homepage and every lens share within this deployment.
  vite: {
    define: {
      __PORTFOLIO_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
  },
  adapter: vercel(),
});
