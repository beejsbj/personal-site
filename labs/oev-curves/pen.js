// OEV hero curves: GSAP stroke draw-on, then a staggered yoyo float on every path.
const curvesPath = document.querySelectorAll(".oev-hero-curves-decoration path");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

const curvesLength = 9000;
const duration = 5;
const easing = "linear";

let context;
let floatTimeline;

function animateIntro() {
  context?.revert();
  context = gsap.context(() => {
    const timeline = gsap.timeline();
    timeline.set(curvesPath, {
      strokeDashoffset: 1 * curvesLength,
      strokeDasharray: curvesLength,
    });
    timeline.to(curvesPath, {
      duration: duration,
      strokeDashoffset: 0,
      ease: easing,
    });
  });
  // Original: the draw context is killed after 2s, leaving the curves fully drawn.
  setTimeout(() => context.kill(), 2000);
}

function startFloat() {
  floatTimeline?.kill();
  gsap.set(curvesPath, { y: 0 });
  floatTimeline = gsap.timeline({ repeat: -1 });
  floatTimeline.fromTo(
    curvesPath,
    { y: 15 },
    {
      duration: 5,
      y: -15,
      transformOrigin: "center center",
      ease: "power1.inOut",
      stagger: { each: 0.5, repeat: "-1", from: "start", yoyo: true },
    }
  );
}

function run() {
  if (reduced.matches) {
    // Still frame: fully drawn, no motion.
    context?.revert();
    floatTimeline?.kill();
    gsap.set(curvesPath, { y: 0, clearProps: "strokeDasharray,strokeDashoffset" });
    return;
  }
  animateIntro();
  startFloat();
}

run();
reduced.addEventListener("change", run);
document.getElementById("replay").addEventListener("click", () => {
  if (!reduced.matches) run();
});
