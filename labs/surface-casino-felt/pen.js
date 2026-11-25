// Build the board from a few lines so the markup stays small. Click a tile to drop a chip.
const felt = document.getElementById("felt");
const nums = Array.from({ length: 12 }, (_, i) => i + 1);
felt.innerHTML = `
  <div class="zero"><button type="button"><span>0</span></button></div>
  <div class="chunks">
    <button type="button"><span>1st 12</span></button>
    <button type="button" class="blue"><span>2nd 12</span></button>
    <button type="button"><span>3rd 12</span></button>
  </div>
  <div class="chunks">
    <button type="button" class="blue"><span>odd</span></button>
    <button type="button"><span>red</span></button>
    <button type="button" class="blue"><span>even</span></button>
  </div>
  <div class="numbers">${nums.map((n) => `<button type="button" class="${n % 3 === 0 ? "blue" : ""}"><span>${n}</span></button>`).join("")}</div>`;
// Opening state: a few chips already down, so the still frame shows the stack.
for (const i of [2, 5, 6, 10]) felt.querySelectorAll(".numbers button")[i].classList.add("checked");
felt.addEventListener("click", (e) => e.target.closest("button")?.classList.toggle("checked"));
document.getElementById("hue").addEventListener("input", (e) => felt.style.setProperty("--hue", e.target.value));
document.getElementById("weave").addEventListener("change", (e) => document.querySelectorAll(".felt").forEach((f) => f.classList.toggle("no-weave", !e.target.checked)));
