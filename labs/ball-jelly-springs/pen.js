// ball-life.ts, trimmed to lean, jostle, press and bounce. Only the painted
// face moves (through --face-x/-y/-sx/-sy); the link's own hit area never does.
const MOTION = "(prefers-reduced-motion: no-preference)";
const FINE = "(hover: hover) and (pointer: fine)";

const LIFE = {
  cluster: { lean: 5, jostle: 6, hover: 1.08, reach: 18 },
  press: 0.88, // face scale while pressed
  bounce: 3.2, // scale velocity kicked in on release
  spring: 300, // pull of the face back to its target
  damping: 15, // under-damped: a wobble, not a slide
  scaleSpring: 520,
  scaleDamping: 17,
  squash: 0.0008, // stretch along the direction of travel
  squashLimit: 0.1,
  still: 0.02, // offsets and speeds below this park the loop
};

const motion = matchMedia(MOTION);
const fine = matchMedia(FINE);
const nav = document.querySelector("[data-ball-nav]");
const { signal } = new AbortController();

const faces = [...nav.querySelectorAll("[data-ball]")].map((el) => ({
  el, cx: 0, cy: 0, r: 0,
  x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0,
  tx: 0, ty: 0, ts: 1,
}));
let frame = 0;
let last = 0;
let hovered;
let pressed;
let pointer;

const tuning = () => LIFE.cluster;
const alive = () => motion.matches && !document.hidden;

const write = (face) => {
  const speed = Math.hypot(face.vx, face.vy);
  const q = Math.min(LIFE.squashLimit, speed * LIFE.squash);
  const ux = speed ? face.vx / speed : 0;
  const uy = speed ? face.vy / speed : 0;
  const sx = face.s * (1 + q * (ux * ux - uy * uy * 0.5));
  const sy = face.s * (1 + q * (uy * uy - ux * ux * 0.5));
  const style = face.el.style;
  style.setProperty("--face-x", `${face.x.toFixed(2)}px`);
  style.setProperty("--face-y", `${face.y.toFixed(2)}px`);
  style.setProperty("--face-sx", sx.toFixed(4));
  style.setProperty("--face-sy", sy.toFixed(4));
};
const wake = (face) => {
  if (face.el.dataset.alive !== undefined) return;
  write(face);
  face.el.dataset.alive = "";
};
const rest = (face) => {
  Object.assign(face, { x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0 });
  Object.assign(face, { tx: 0, ty: 0, ts: 1 });
  delete face.el.dataset.alive;
  for (const name of ["--face-x", "--face-y", "--face-sx", "--face-sy"])
    face.el.style.removeProperty(name);
};
const reset = () => {
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
  hovered = pressed = pointer = undefined;
  faces.forEach(rest);
};

// Centres in the nav's own coordinates, read from the still hit areas.
const measure = () => {
  const box = nav.getBoundingClientRect();
  for (const face of faces) {
    const rect = face.el.getBoundingClientRect();
    face.r = rect.width / 2;
    face.cx = rect.left - box.left + face.r;
    face.cy = rect.top - box.top + face.r;
  }
  return box;
};

const aim = () => {
  const { lean, jostle, hover } = tuning();
  for (const face of faces) {
    face.tx = face.ty = 0;
    face.ts = face === pressed ? LIFE.press : face === hovered ? hover : 1;
  }
  if (!hovered || !pointer) return;
  const box = nav.getBoundingClientRect();
  const px = pointer.x - box.left;
  const py = pointer.y - box.top;
  const h = hovered;
  const nx = Math.max(-1, Math.min(1, (px - h.cx) / (h.r || 1)));
  const ny = Math.max(-1, Math.min(1, (py - h.cy) / (h.r || 1)));
  h.tx = nx * lean;
  h.ty = ny * lean;
  for (const face of faces) {
    if (face === h) continue;
    const dx = face.cx - h.cx;
    const dy = face.cy - h.cy;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > face.r + h.r + tuning().reach * 2) continue;
    face.tx = (dx / distance) * jostle;
    face.ty = (dy / distance) * jostle;
  }
};

const tick = (time) => {
  const dt = Math.min((time - (last || time - 16.67)) / 1000, 0.032);
  last = time;
  let moving = false;
  for (const face of faces) {
    face.vx += ((face.tx - face.x) * LIFE.spring - face.vx * LIFE.damping) * dt;
    face.vy += ((face.ty - face.y) * LIFE.spring - face.vy * LIFE.damping) * dt;
    face.x += face.vx * dt;
    face.y += face.vy * dt;
    face.vs += ((face.ts - face.s) * LIFE.scaleSpring - face.vs * LIFE.scaleDamping) * dt;
    face.s += face.vs * dt;
    const settled =
      Math.abs(face.x - face.tx) < LIFE.still &&
      Math.abs(face.y - face.ty) < LIFE.still &&
      Math.abs(face.vx) + Math.abs(face.vy) < LIFE.still * 10 &&
      Math.abs(face.s - face.ts) < LIFE.still / 10 &&
      Math.abs(face.vs) < LIFE.still;
    if (settled) {
      Object.assign(face, { x: face.tx, y: face.ty, s: face.ts, vx: 0, vy: 0, vs: 0 });
    } else moving = true;
    write(face);
  }
  if (moving) {
    frame = requestAnimationFrame(tick);
    return;
  }
  // Idle parking: no frame is scheduled while everything is still.
  frame = 0;
  last = 0;
  // Fully home: hand the faces back to CSS.
  for (const face of faces)
    if (!face.x && !face.y && face.s === 1 && face.ts === 1) rest(face);
};
const start = () => {
  faces.forEach(wake);
  if (!frame) frame = requestAnimationFrame(tick);
};

const faceOf = (target) => {
  const el = target?.closest?.("[data-ball]");
  return faces.find((face) => face.el === el);
};

nav.addEventListener("pointerenter", (event) => {
  if (event.pointerType === "touch") return;
  measure();
}, { signal });
nav.addEventListener("pointermove", (event) => {
  if (!alive() || !fine.matches || event.pointerType === "touch") return;
  pointer = { x: event.clientX, y: event.clientY, t: event.timeStamp || performance.now() };
  if (!faces[0]?.r) measure();
  hovered = faceOf(event.target);
  aim();
  start();
}, { signal, passive: true });
nav.addEventListener("pointerleave", () => {
  hovered = pointer = undefined;
  if (!alive()) return;
  aim();
  start();
}, { signal });
nav.addEventListener("pointerdown", (event) => {
  if (!alive() || event.button) return;
  pressed = faceOf(event.target);
  if (!pressed) return;
  if (!pressed.r) measure();
  aim();
  start();
}, { signal });
const release = () => {
  if (!pressed) return;
  const face = pressed;
  pressed = undefined;
  aim();
  face.vs += LIFE.bounce;
  start();
};
document.addEventListener("pointerup", release, { signal });
document.addEventListener("pointercancel", release, { signal });
const refresh = () => {
  if (!alive()) reset();
};
motion.addEventListener("change", refresh, { signal });
document.addEventListener("visibilitychange", refresh, { signal });
addEventListener("resize", () => faces.forEach((face) => (face.r = 0)), { signal, passive: true });

// Demo only: the links go nowhere.
nav.addEventListener("click", (event) => event.preventDefault());
