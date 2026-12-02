const $ = (id) => document.getElementById(id);
const nodes = { trigger: $("trigger"), fetch: $("fetch"), parse: $("parse"), notify: $("notify") };
const edges = [...document.querySelectorAll("#edges g")].map((g) => ({
  from: g.dataset.from, to: g.dataset.to,
  base: g.querySelector(".base"), done: g.querySelector(".completed"),
}));
const state = {};
const runBtn = $("run");
let timers = [];

function set(id, s) {
  state[id] = s;
  const el = nodes[id];
  el.classList.remove("running", "completed", "failed");
  if (s !== "idle") el.classList.add(s);
  el.querySelector(".state").textContent = s;
  render();
}

// Same rules as the original BaseEdge: running if either end runs, failed if the source failed,
// the green path appears once the source completed.
function render() {
  for (const e of edges) {
    const a = state[e.from], b = state[e.to];
    e.base.classList.remove("running", "failed");
    if (a === "running" || b === "running") e.base.classList.add("running");
    if (a === "failed") e.base.classList.add("failed");
    if (a === "completed") {
      if (e.done.classList.contains("hidden")) {
        e.done.classList.remove("hidden");
        // measure once it is visible, then hand the length to CSS
        e.done.parentNode.style.setProperty("--edge-length", e.done.getTotalLength());
      }
    } else {
      e.done.classList.add("hidden");
    }
  }
}

const after = (ms, fn) => timers.push(setTimeout(fn, ms));

function reset() {
  timers.forEach(clearTimeout); timers = [];
  Object.keys(nodes).forEach((id) => set(id, "idle"));
}

function run() {
  reset();
  runBtn.disabled = true;
  set("trigger", "running");
  after(1600, () => { set("trigger", "completed"); set("fetch", "running"); set("parse", "running"); });
  after(3400, () => set("fetch", "completed"));
  after(3800, () => { set("parse", "failed"); set("notify", "running"); });
  after(5600, () => { set("notify", "completed"); runBtn.disabled = false; runBtn.textContent = "Run again"; });
}

runBtn.addEventListener("click", run);
reset();
