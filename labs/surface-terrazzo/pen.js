// Saffron terrazzo, from the Coffee N Chai concept deck (round 1), September 2026.
// The chip loop is the deck's, with its seed and count as arguments; `wrap` is
// added for the demo and draws copies of edge chips on the far side of the tile.

const NS = "http://www.w3.org/2000/svg";
const colors = ["#E0892B", "#E0892B", "#C8421B", "#6B3FA0", "#8A62C0", "#3B2418", "#B8683A", "#D9C8AE", "#9A8F80"];
const TILE = 120;

/* ---- terrazzo chips (seeded, so the pattern is stable) ---- */
function terrazzo(g, seed = 20260926, count = 90, wrap = false) {
  let s = seed;
  const r = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  g.replaceChildren();
  const used = new Map(colors.map((c) => [c, 0]));
  for (let i = 0; i < count; i++) {
    const cx = r() * 120, cy = r() * 120, size = 1.5 + r() * r() * 6.5, n = 4 + Math.floor(r() * 3);
    const pts = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + r() * .8, rr = size * (.55 + r() * .6); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    const fill = colors[Math.floor(r() * colors.length)];
    used.set(fill, used.get(fill) + 1);
    // as drawn: one polygon. With wrap, the parts cut off at an edge reappear opposite.
    const reach = size * 1.15;
    const xs = wrap ? [0, cx - reach < 0 ? TILE : 0, cx + reach > TILE ? -TILE : 0] : [0];
    const ys = wrap ? [0, cy - reach < 0 ? TILE : 0, cy + reach > TILE ? -TILE : 0] : [0];
    const seen = new Set();
    for (const dx of xs) for (const dy of ys) {
      if (seen.has(`${dx},${dy}`)) continue;
      seen.add(`${dx},${dy}`);
      const p = document.createElementNS(NS, "polygon");
      p.setAttribute("points", pts.map(([x, y]) => (x + dx).toFixed(1) + "," + (y + dy).toFixed(1)).join(" "));
      p.setAttribute("fill", fill);
      g.appendChild(p);
    }
  }
  return used;
}

// ---- the demo -----------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const DEFAULT = 20260926;

function paint() {
  const seed = Math.min(4294967295, Math.max(0, Math.floor(Number($("seed").value) || 0)));
  const count = Number($("count").value);
  $("count-out").value = count;
  const used = terrazzo($("terrazzo-chips"), seed, count, $("wrap").checked);
  $("palette").replaceChildren(
    ...colors.map((c, i) => {
      const li = document.createElement("li");
      const sw = document.createElement("i");
      sw.style.background = c;
      const code = document.createElement("code");
      code.textContent = c;
      const n = document.createElement("span");
      // the duplicate saffron entry shares its count with the first
      n.textContent = colors.indexOf(c) === i ? `${used.get(c)} in this tile` : "(listed twice)";
      li.append(sw, code, n);
      return li;
    }),
  );
}

$("seed").addEventListener("change", paint);
$("count").addEventListener("input", paint);
$("wrap").addEventListener("change", paint);
$("edges").addEventListener("change", (e) => document.body.classList.toggle("show-edges", e.target.checked));
$("reseed").addEventListener("click", () => {
  $("seed").value = Math.floor(Math.random() * 4294967296);
  paint();
});
$("reset").addEventListener("click", () => {
  $("seed").value = DEFAULT;
  $("count").value = 90;
  paint();
});

paint();
