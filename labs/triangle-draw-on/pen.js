// demo only: the stroke-width toggle and Replay.
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const paths = "picture.loading-triangle path";

const draw = gsap.fromTo(
  paths,
  {
    strokeDashoffset: "888",
    strokeDasharray: "888",
  },
  {
    duration: 3,
    strokeDashoffset: 0,
    ease: "power2.in",
    stagger: 0.05,
  }
);

if (reduceMotion) {
  draw.progress(1).pause();
  document.getElementById("replay").hidden = true;
} else {
  document.getElementById("replay").addEventListener("click", () => draw.restart());
}

for (const input of document.querySelectorAll('input[name="w"]')) {
  input.addEventListener("change", () => {
    document.querySelector(".decoration-triangle").style.strokeWidth = input.value;
    if (!reduceMotion) draw.restart();
  });
}
