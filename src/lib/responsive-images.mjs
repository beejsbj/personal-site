// Generate only the public images used on the portfolio lists and welcome.
// Original URLs remain the fallback, and are still used for social cards
// and project details. Conduit Market is only 670px wide.
const covers = [400, 800, 1200];
export const variants = new Map([
  ["/images/burooj4.jpg", [160, 320, 480, 640]],
  ["/images/projects/dayshaper.png", covers],
  ["/images/projects/conduit-market.jpg", [400, 670]],
  ["/images/projects/api3-ecosystem.jpg", covers],
  ["/images/projects/flashcards.png", covers],
  ["/images/projects/lottery-app.jpg", covers],
  ["/images/projects/e4p.png", covers],
  ["/images/projects/garden.png", covers],
]);

export const variantPath = (src, width) => `${src}.${width}.webp`;

export function responsiveImage(src, sizes) {
  const widths = variants.get(src);
  if (!widths || !import.meta.env.PROD) return {};
  return {
    sizes,
    srcset: widths
      .map((width) => `${variantPath(src, width)} ${width}w`)
      .join(", "),
  };
}

export function shellPortrait(src, sizes) {
  return src === "/images/burooj4.jpg" ? responsiveImage(src, sizes) : {};
}

// On phones the preloaded lenses share Daylight's cover candidates. A
// separate thumbnail size in every face can cost more than the visible list.
export function listCover(src, desktop = "25rem") {
  return responsiveImage(src, `(max-width: 40.625rem) calc(100vw - 4rem), ${desktop}`);
}
