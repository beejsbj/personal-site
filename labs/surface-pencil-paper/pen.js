// From the smoke film scene: fixed paper grain, two-pass pencil, reseeded eight times a second.
const W = 1080, H = 720;
const PAPER = "#efe7d4", GRAPHITE = "#3b3a38", SOFT = "rgba(59,58,56,0.35)";
const cv = document.getElementById("c"), ctx = cv.getContext("2d");
const wob = document.getElementById("wob"), gr = document.getElementById("gr");

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// Paper grain is fixed: the same specks every frame.
const grain = [];
{
  const r = rng(11);
  for (let i = 0; i < 2600; i++) grain.push([r() * W, r() * H, 0.5 + r() * 1.6, 0.04 + r() * 0.08]);
}
function paper() {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  const k = Number(gr.value);
  for (const [x, y, s, a] of grain) { ctx.fillStyle = `rgba(90,80,60,${Math.min(1, a * k)})`; ctx.fillRect(x, y, s, s); }
}

// Two jittered passes; the offset is reseeded per eighth of a second, so the line boils.
function pencil(t, seed, draw, width = 5) {
  const r = rng(seed * 97 + Math.floor(t * 8));
  const j = Number(wob.value);
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    ctx.translate((r() - 0.5) * j, (r() - 0.5) * j);
    ctx.strokeStyle = pass ? SOFT : GRAPHITE; ctx.lineWidth = pass ? width * 0.6 : width;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); draw(); ctx.stroke();
    ctx.restore();
  }
}

function scene(t) {
  paper();
  // a case with a handle and tag: the stand-in subject
  ctx.save(); ctx.translate(380, 420);
  ctx.fillStyle = "rgba(70,64,56,0.10)"; ctx.fillRect(-150, -105, 300, 210);
  pencil(t, 3, () => { ctx.rect(-150, -105, 300, 210); ctx.moveTo(-130, -69); ctx.lineTo(130, -69); }, 6);
  pencil(t, 4, () => { ctx.moveTo(-50, -105); ctx.lineTo(-40, -139); ctx.lineTo(40, -139); ctx.lineTo(50, -105); }, 6);
  ctx.fillStyle = "#c4512d"; ctx.beginPath(); ctx.moveTo(60, -95); ctx.lineTo(100, -95); ctx.lineTo(110, -71); ctx.lineTo(70, -71); ctx.closePath(); ctx.fill();
  ctx.restore();
  // a ledge and a circle, to show the line on straights and curves
  pencil(t, 5, () => { ctx.moveTo(40, 560); ctx.lineTo(1040, 560); }, 5);
  pencil(t, 6, () => { ctx.arc(800, 330, 120, 0, Math.PI * 2); }, 5);
  pencil(t, 7, () => { ctx.arc(800, 330, 60, 0.4, 5.2); }, 4);
}

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let raf = 0, visible = true;
function frame(ms) { scene(ms / 1000); if (!still && visible) raf = requestAnimationFrame(frame); }
scene(0);
// Park when off screen: no frames drawn while the canvas is not visible.
new IntersectionObserver(([e]) => {
  visible = e.isIntersecting;
  cancelAnimationFrame(raf);
  if (visible && !still) raf = requestAnimationFrame(frame);
}).observe(cv);
for (const el of [wob, gr]) el.addEventListener("input", () => scene(performance.now() / 1000));
