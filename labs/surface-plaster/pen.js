// Lime plaster. The filters are the SVG in the HTML pane, as drawn in the deck;
// this only moves their seeds and the plaster's frequency for the sliders.
const $ = (id) => document.getElementById(id);

function bind(input, out, apply) {
  const run = () => {
    $(out).value = $(input).value;
    apply($(input).value);
  };
  $(input).addEventListener("input", run);
  run();
}

bind("p-seed", "p-seed-out", (v) => $("plaster-noise").setAttribute("seed", v));
bind("p-freq", "p-freq-out", (v) => $("plaster-noise").setAttribute("baseFrequency", v));
bind("w-seed", "w-seed-out", (v) => $("wood-noise").setAttribute("seed", v));
$("veil").addEventListener("change", (e) => $("sheet").classList.toggle("no-veil", !e.target.checked));
