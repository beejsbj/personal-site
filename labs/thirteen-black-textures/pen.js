// Demo controls only: the textures themselves are pure CSS.
const root = document.documentElement;
const body = document.body;
body.classList.add("grain");

document.getElementById("grain").addEventListener("change", (e) => {
  body.classList.toggle("grain", e.target.checked);
});

const dot = document.getElementById("dot");
const dotout = document.getElementById("dotout");
dot.addEventListener("input", () => {
  document.querySelector(".halftone").style.setProperty("--dot", `${dot.value}px`);
  dotout.textContent = `${dot.value}px`;
});

const hue = document.getElementById("hue");
const hueout = document.getElementById("hueout");
hue.addEventListener("input", () => {
  root.style.setProperty("--hue", hue.value);
  hueout.textContent = hue.value;
});
