// Drag a ball: the filter on its group (#gClay or #gSame) does all the melting.
const svg = document.getElementById("stage");
let active = null, dx = 0, dy = 0;
const point = (e) => {
  const p = svg.createSVGPoint();
  p.x = e.clientX; p.y = e.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse());
};
svg.addEventListener("pointerdown", (e) => {
  const blob = e.target.closest(".blob");
  if (!blob) return;
  active = blob;
  const p = point(e);
  dx = +blob.getAttribute("cx") - p.x;
  dy = +blob.getAttribute("cy") - p.y;
  blob.parentNode.appendChild(blob); // bring to front
  blob.classList.add("drag");
  svg.setPointerCapture(e.pointerId);
});
svg.addEventListener("pointermove", (e) => {
  if (!active) return;
  const p = point(e), r = +active.getAttribute("r"), g = active.parentNode;
  const top = +g.dataset.top, bottom = +g.dataset.bottom; // each set stays in its own band
  active.setAttribute("cx", Math.min(390 - r, Math.max(r, p.x + dx)).toFixed(1));
  active.setAttribute("cy", Math.min(bottom - r, Math.max(top + r, p.y + dy)).toFixed(1));
});
const release = () => { if (active) active.classList.remove("drag"); active = null; };
svg.addEventListener("pointerup", release);
svg.addEventListener("pointercancel", release);
