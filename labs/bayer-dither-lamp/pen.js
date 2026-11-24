// A pure function of time: the lamp and the posts are computed per pixel, every frame.
const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");
const Scene = {
  ink: [0x14, 0x21, 0x3d],
  paper: [0xfc, 0xa3, 0x11],
  bayer: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  draw(ctx, t, w, h) {
    const image = ctx.createImageData(w, h), data = image.data, cell = 3;
    const lx = w * (0.5 + 0.38 * Math.sin(t * 0.26)), ly = h * (0.42 + 0.12 * Math.cos(t * 0.4));
    for (let y = 0; y < h; y++) {
      const by = Math.floor(y / cell) & 3;
      for (let x = 0; x < w; x++) {
        // Posts stand in front of the light and stay in shadow; the floor below catches it.
        const post = (Math.floor((x + t * 40) / 180) % 2 === 0) && (x + t * 40) % 180 < 50 && y > h * 0.3;
        const d = Math.hypot(x - lx, (y - ly) * 1.2) / (w * 0.55);
        const light = post ? 0.02 : Math.max(0, 1 - d) ** 1.6;
        const on = light * 16 > this.bayer[by * 4 + (Math.floor(x / cell) & 3)] + 0.5;
        const [r, g, b] = on ? this.paper : this.ink, i = (y * w + x) * 4;
        data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  },
};

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let raf = 0;
const frame = (ms) => {
  Scene.draw(ctx, ms / 1000, canvas.width, canvas.height);
  raf = requestAnimationFrame(frame);
};
const start = () => {
  cancelAnimationFrame(raf);
  if (reduce.matches) Scene.draw(ctx, 2, canvas.width, canvas.height); // still frame
  else raf = requestAnimationFrame(frame);
};
// idle parking: no drawing while the tab is hidden or the canvas is off-screen
let visible = true;
const sync = () => {
  if (document.hidden || !visible) cancelAnimationFrame(raf);
  else start();
};
document.addEventListener("visibilitychange", sync);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);
reduce.addEventListener("change", start);
start();
