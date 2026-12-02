// Paper fibre: a seeded feTurbulence SVG as a data URI, standing in for the original's paper.jpg.
const root = document.documentElement;
const fibre = document.getElementById("fibre");
const rules = document.getElementById("rules");

function paper(freq) {
  const f = (freq / 1000).toFixed(3);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'>` +
    `<filter id='p' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${f} ${(freq / 400).toFixed(3)}' numOctaves='4' seed='7' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 .78  0 0 0 0 .74  0 0 0 0 .68  0 0 0 -1.1 1.28'/>` +
    `<feComponentTransfer><feFuncA type='linear' slope='1'/></feComponentTransfer></filter>` +
    `<rect width='320' height='320' fill='#fff'/>` +
    `<rect width='320' height='320' filter='url(#p)' opacity='.95'/></svg>`;
  root.style.setProperty("--paper", `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
paper(Number(fibre.value));
fibre.addEventListener("input", () => paper(Number(fibre.value)));

document.getElementById("multiply").addEventListener("change", (e) => {
  root.style.setProperty("--blend", e.target.checked ? "multiply" : "normal");
});

const flip = () => {
  const on = rules.classList.toggle("is-flipped");
  rules.setAttribute("aria-pressed", String(on));
};
rules.addEventListener("click", flip);
rules.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
