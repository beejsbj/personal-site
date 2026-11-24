// Builds the swatch rows and wires the sliders. The colour system itself is all in pen.css.
const STEPS = ["lightest", "lighter", "light", "", "dark", "darker", "darkest"];
const RAMPS = {
  hsl: [
    ["Grays", "gray"],
    ["Primary", "color"],
    ["Highlight", "highlight"],
    ["Tertiary", "tertiary-color"],
  ],
  oklch: [
    ["Grays", "gray"],
    ["Primary", "color"],
    ["Highlight", "highlight"],
    ["Accent", "accent"],
  ],
};

for (const board of document.querySelectorAll(".board")) {
  const ramps = board.querySelector(".ramps");
  for (const [title, base] of RAMPS[board.dataset.mode]) {
    const row = document.createElement("div");
    row.className = "ramp";
    row.innerHTML = `<h2>${title}</h2><div class="swatches">${STEPS.map((step) => {
      const name = `--${base}${step ? "-" + step : ""}`;
      return `<div class="swatch"><i style="background:var(${name})"></i><code>${name}</code></div>`;
    }).join("")}</div>`;
    ramps.append(row);
  }

  for (const input of board.querySelectorAll("input")) {
    const out = input.parentElement.querySelector("output");
    const apply = () => {
      const unit = input.dataset.unit || "";
      board.style.setProperty(input.name, input.value + unit);
      out.textContent = input.value + unit;
    };
    input.addEventListener("input", apply);
    apply();
  }
}

const tabs = document.querySelectorAll("[role=tab]");
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", String(t === tab));
      document.getElementById("board-" + t.dataset.mode).hidden = t !== tab;
    }
  });
}
