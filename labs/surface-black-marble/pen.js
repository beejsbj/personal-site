// Black marble. The tile itself is pure CSS (--bp-marble in the CSS pane, verbatim
// from the site). This script only takes that one data URI apart to show each
// noise layer alone, and swaps the two feTurbulence seeds for the sliders.

const root = document.documentElement;
const $ = (id) => document.getElementById(id);

// the data URI inside url("…"), as written in the CSS
const SRC = getComputedStyle(root).getPropertyValue("--bp-marble").trim().replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
const A = SRC.indexOf("%3Cfilter id='a'");
const B = SRC.indexOf("%3Cfilter id='b'");
const END = "%3C/svg%3E";
const head = SRC.slice(0, A); // the svg tag and the near-black ground
const veins = SRC.slice(A, B); // filter a and the rect it paints
const speck = SRC.slice(B, SRC.length - END.length); // filter b and its rect

const seeded = (part, seed) => part.replace(/seed='\d+'/, `seed='${seed}'`);
const url = (...parts) => `url("${head}${parts.join("")}${END}")`;

function apply() {
  const a = Number($("seed-a").value);
  const b = Number($("seed-b").value);
  $("seed-a-out").value = a;
  $("seed-b-out").value = b;
  const va = seeded(veins, a);
  const sb = seeded(speck, b);
  if (a === 6 && b === 2) root.style.removeProperty("--bp-marble"); // the original, untouched
  else root.style.setProperty("--bp-marble", url(va, sb));
  $("layer-a").style.setProperty("--layer", url(va));
  $("layer-b").style.setProperty("--layer", url(sb));
}

$("seed-a").addEventListener("input", apply);
$("seed-b").addEventListener("input", apply);
$("reset").addEventListener("click", () => {
  $("seed-a").value = 6;
  $("seed-b").value = 2;
  apply();
});
$("edges").addEventListener("change", (e) => root.classList.toggle("show-edges", e.target.checked));

apply();
