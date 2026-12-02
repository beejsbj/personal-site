const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = matchMedia("(max-width: 767px)").matches; // stands in for ui.isMobile
const replay = document.getElementById("replay");

// ---- Burooj's hero load timeline (HeroLanding.vue, e55ceb7), values unchanged ----
function build() {
  const pageLoad = gsap.timeline();

  pageLoad.fromTo(
    "hero-landing .page-title",
    {
      delay: "0.5",
      duration: 0,
      y: 50,
      opacity: 0,
    },
    {
      y: 0,
      opacity: 1,
      duration: 0.5,
      ease: "power4.out",
    }
  );

  pageLoad.from("hero-landing .intro-paragraph", {
    duration: 0.5,
    y: 50,
    opacity: 0,
    ease: "power4.out",
  });

  pageLoad
    .to(
      "hero-landing",
      {
        duration: 0.5,
        "--before-width": "100%",
        opacity: 1,
        ease: "power4.inOut",
      },
      "-=1"
    )
    .fromTo(
      "hero-landing",
      {
        "--after-height": "0",
      },
      {
        duration: 0.5,
        "--after-height": isMobile ? "25%" : "50%",
        ease: "power4.in",
      },
      "-=0.5"
    );

  pageLoad.from("hero-card", {
    duration: 0.5,
    x: 50,
    opacity: 0,
    ease: "power4.out",
    stagger: 0.2,
  });

  pageLoad.from(
    ".line-decoration path",
    {
      duration: 0.5,
      scale: 0,
      transformOrigin: "bottom right",
      stagger: { each: 0.1, from: "random" },
      ease: "power4.out",
    },
    "-=1"
  );

  return pageLoad;
}

let pageLoad = null;
if (reduceMotion) {
  // still frame: the finished hero
  const hero = document.querySelector("hero-landing");
  hero.style.setProperty("--before-width", "100%");
  hero.style.setProperty("--after-height", isMobile ? "25%" : "50%");
} else {
  pageLoad = build();
  replay.addEventListener("click", () => pageLoad.restart());
}

// ---- Added for this pen: notes on hover (Burooj had planned this; his 27 May 2023 try used a guitar sample on one line) ----
const svg = document.querySelector(".line-decoration svg");
const lines = [...svg.querySelectorAll("path")].map((el) => {
  const m = el.getAttribute("d").match(/-?\d*\.?\d+/g).map(Number);
  return { el, x1: m[0], y1: m[1], x2: m[2], y2: m[3], offset: m[1] - m[0] };
});
// order the nine lines across the corner, bottom-left first, so pitch rises toward the top right
lines.sort((a, b) => b.offset - a.offset);
// C major pentatonic, C4 to G5: nine lines, nine notes
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

let ctx = null;
let notesOn = false;
let current = -1;
let lastNote = null;

function playNote(freq) {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.07, t + 0.01); // quiet
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.75);
  lastNote = freq;
}

function distanceToSegment(px, py, l) {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const t = Math.max(0, Math.min(1, ((px - l.x1) * dx + (py - l.y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (l.x1 + t * dx), py - (l.y1 + t * dy));
}

svg.addEventListener("pointermove", (e) => {
  if (!notesOn) return;
  const inv = svg.getScreenCTM().inverse();
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
  let hit = -1;
  for (let i = 0; i < lines.length; i++) {
    if (distanceToSegment(p.x, p.y, lines[i]) < 6) {
      hit = i;
      break;
    }
  }
  if (hit !== current) {
    current = hit;
    if (hit !== -1) {
      playNote(PENTATONIC[hit]);
      lines[hit].el.classList.add("struck");
      setTimeout(() => lines[hit].el.classList.remove("struck"), 250);
    }
  }
});
svg.addEventListener("pointerleave", () => {
  current = -1;
});

document.getElementById("notes").addEventListener("change", (e) => {
  notesOn = e.target.checked;
  if (notesOn) {
    // the click on the checkbox is the user gesture that lets audio start
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
  }
});
