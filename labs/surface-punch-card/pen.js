// One row per exercise: written values first, then the next printed hole, then outlines ahead.
const TILT = [-4, 3, -2, 5, -3, 2, -5, 4];
const rows = [...document.querySelectorAll(".row")].map((el) => ({
  el,
  name: el.dataset.name,
  target: Number(el.dataset.target),
  unit: el.dataset.unit || "",
  count: Number(el.dataset.count),
  // written values: a value under the target shows in red pencil
  sets: el.dataset.done.split(",").filter(Boolean).map(Number),
}));

function draw(r) {
  const holes = [];
  const total = Math.max(r.count, r.sets.length);
  for (let i = 0; i < total; i++) {
    const small = r.unit ? `<small>${r.unit}</small>` : "";
    if (i < r.sets.length) {
      const v = r.sets[i];
      holes.push(`<button class="hole punched${v < r.target ? " miss" : ""}" data-i="${i}" aria-label="Set ${i + 1}: ${v}. Tap to take it off."><span class="ink" style="rotate:${TILT[i % TILT.length]}deg">${v}</span></button>`);
    } else if (i === r.sets.length) {
      holes.push(`<button class="hole next" data-punch aria-label="Punch set ${i + 1}: ${r.target}"><span>${r.target}</span>${small}</button>`);
    } else {
      holes.push(`<div class="hole ahead" aria-hidden="true"><span>${r.target}</span>${small}</div>`);
    }
  }
  r.el.innerHTML = `<h2>${r.name}</h2><div class="holes">${holes.join("")}</div>`;
}
for (const r of rows) {
  draw(r);
  r.el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-punch")) r.sets.push(r.target);
    else r.sets.splice(Number(b.dataset.i), 1);
    draw(r);
  });
}
