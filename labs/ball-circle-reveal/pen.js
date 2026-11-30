// The original's visit:start hook set --click-x/--click-y to the clicked
// element's centre; swup's class lifecycle is done by hand here.
const root = document.documentElement;
const stage = document.getElementById("stage");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let busy = false;

function reveal(trigger) {
  if (busy) return;
  const current = stage.querySelector(".panel.is-current");
  const next = stage.querySelector(".panel:not(.is-current)");

  const rect = trigger.getBoundingClientRect();
  root.style.setProperty("--click-x", rect.left + rect.width / 2);
  root.style.setProperty("--click-y", rect.top + rect.height / 2);

  if (reduced.matches) {
    // still frame: swap without the circle
    current.hidden = true;
    current.classList.remove("is-current");
    next.hidden = false;
    next.classList.add("is-current");
    return;
  }

  busy = true;
  root.classList.add("is-changing", "to-circle");
  next.classList.add("is-next-container");
  next.hidden = false;
  next.getBoundingClientRect(); // commit circle(0%) at the click point
  next.classList.remove("is-next-container"); // transition to circle(75%)

  const done = () => {
    if (!busy) return;
    root.classList.remove("is-changing", "to-circle");
    current.hidden = true;
    current.classList.remove("is-current");
    next.classList.add("is-current");
    busy = false;
  };
  next.addEventListener(
    "transitionend",
    (e) => { if (e.propertyName === "clip-path") done(); },
    { once: false, signal: AbortSignal.timeout(1500) }
  );
  setTimeout(() => busy && done(), 1100);
}

stage.addEventListener("click", (e) => {
  const button = e.target.closest(".go");
  if (button) reveal(button);
});
