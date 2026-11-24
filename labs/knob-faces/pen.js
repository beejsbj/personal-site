// Knob faces. EmotiTone, September 2026.
// One knob, two painted faces. The drag is the production Knob's (index.vue at 1754ab33); the faces
// only read the knob's state: Paper Pie from PaperPieFace.vue, LED Collar from KnobFace.vue.

const SVG_NS = "http://www.w3.org/2000/svg";

// ─── Display helpers (displayValue.ts and LabKnob.vue) ───────────────────────

const NUMERIC_DISPLAY = /^(\s*±?)([+-]?(?:\d+\.?\d*|\.\d+))(\s*[A-Za-z%°].*|\s*)$/;

/** Keep a formatter's output while hiding floating-point noise. */
function formatKnobDisplayValue(value) {
  const formatted = String(value);
  const match = formatted.match(NUMERIC_DISPLAY);
  if (!match) return formatted;
  const numericValue = Number(match[2]);
  if (!Number.isFinite(numericValue)) return formatted;
  const explicitPlus = match[2].startsWith("+") ? "+" : "";
  return `${match[1]}${explicitPlus}${Number(numericValue.toFixed(2)).toString()}${match[3]}`;
}

/** The state a face paints from: LabKnob's faceProps. */
function faceState(knob) {
  const formatted = knob.type === "range" ? formatKnobDisplayValue(knob.formatValue(knob.value)) : "";
  const [, number = formatted, unit = ""] = formatted.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(.*)$/) ?? [];
  return {
    role: knob.type,
    tone: knob.tone,
    value: knob.type === "range" ? (knob.value - knob.min) / (knob.max - knob.min) : 0,
    display: number,
    unit: unit.trim(),
    active: knob.type === "boolean" && Boolean(knob.value),
    optionIndex: Math.max(0, knob.options.indexOf(knob.value)),
    optionLabels: knob.options,
  };
}

// ─── Direction A · Paper Pie ─────────────────────────────────────────────────
// The value is a solid wedge of paper, not a stroke. Options become a pie of equal slices with the
// chosen one cut out in paper; Boolean is the whole disc or an empty plate.

function PaperPieFace(host) {
  host.innerHTML = `
    <span class="pie" aria-hidden="true">
      <span class="pie__plate"></span>
      <span class="pie__slot"></span>
      <span class="pie__wedge"></span>
      <span class="pie__cap"><span class="pie__value"></span><span class="pie__unit"></span></span>
    </span>`;
  const pie = host.firstElementChild;
  const value = pie.querySelector(".pie__value");
  const unit = pie.querySelector(".pie__unit");

  return (s) => {
    const count = Math.max(1, s.optionLabels.length);
    let sweep;
    let from;
    let center;
    if (s.role === "range") {
      sweep = `${Math.max(0, Math.min(1, s.value)) * 270}deg`;
      from = "225deg";
      center = s.display;
    } else if (s.role === "boolean") {
      sweep = s.active ? "360deg" : "0deg";
      from = "0deg";
      center = s.active ? "On" : "Off";
    } else {
      sweep = `${360 / count - 6}deg`;
      from = `${s.optionIndex * (360 / count) + 3 - 180 / count}deg`;
      center = s.optionLabels[s.optionIndex]?.slice(0, 4) ?? "";
    }
    pie.className = `pie pie--${s.tone} pie--${s.role}${s.active ? " pie--active" : ""}`;
    pie.style.setProperty("--lab-pie-sweep", sweep);
    pie.style.setProperty("--pie-from", from);
    pie.style.setProperty("--pie-count", String(count));
    value.textContent = center;
    unit.textContent = s.unit;
  };
}

// ─── Analog Ring · LED Collar ────────────────────────────────────────────────
// Fifteen hand-cut chads around the 270° sweep light like LEDs; the light chases chad to chad as
// the value moves.

const COLLAR_CHADS = 15;
const COLLAR_START_DEGREES = -135;
const COLLAR_SWEEP_DEGREES = 270;
const COLLAR_RADIUS = 44;
const COLLAR_CHAD_SIZE = 6.4;
const COLLAR_CHASE_STEP_MS = 14;

function isCollarChadLit(s, index) {
  switch (s.role) {
    case "range":
      return index < Math.round(Math.max(0, Math.min(1, s.value)) * COLLAR_CHADS);
    case "boolean":
      return s.active;
    case "options": {
      const count = s.optionLabels.length;
      if (count <= 0 || s.optionIndex < 0) return false;
      if (count > COLLAR_CHADS) return index === Math.floor((s.optionIndex * COLLAR_CHADS) / count);
      return Math.floor((index * count) / COLLAR_CHADS) === s.optionIndex;
    }
    default:
      return false;
  }
}

function LedCollarFace(host) {
  host.innerHTML = `
    <div class="knob-face knob-face--ring" aria-hidden="true">
      <span class="knob-face__dome"></span>
      <svg class="knob-face__collar" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet"></svg>
    </div>`;
  const face = host.firstElementChild;
  const collar = face.querySelector("svg");
  const chads = Array.from({ length: COLLAR_CHADS }, (_, index) => {
    const angle = COLLAR_START_DEGREES + (index * COLLAR_SWEEP_DEGREES) / (COLLAR_CHADS - 1);
    const radians = ((angle - 90) * Math.PI) / 180;
    const x = Number((50 + Math.cos(radians) * COLLAR_RADIUS).toFixed(2));
    const y = Number((50 + Math.sin(radians) * COLLAR_RADIUS).toFixed(2));
    // A small fixed per-chad tilt so the collar reads as hand-cut paper.
    const tilt = angle + ((index * 37) % 11) - 5;
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("class", "knob-face__chad");
    rect.setAttribute("x", String(x - COLLAR_CHAD_SIZE / 2));
    rect.setAttribute("y", String(y - COLLAR_CHAD_SIZE / 2));
    rect.setAttribute("width", String(COLLAR_CHAD_SIZE));
    rect.setAttribute("height", String(COLLAR_CHAD_SIZE));
    rect.setAttribute("rx", "0.6");
    rect.setAttribute("transform", `rotate(${tilt} ${x} ${y})`);
    rect.style.transitionDelay = `${index * COLLAR_CHASE_STEP_MS}ms`;
    collar.append(rect);
    return rect;
  });

  // The centre belongs to the role: RangeKnob's number and unit, BooleanKnob's ball, OptionsKnob's label.
  host.insertAdjacentHTML(
    "beforeend",
    `<div class="knob-range-value"><span class="knob-range-value__number"></span><span class="knob-range-value__unit"></span></div>
     <div class="knob-boolean__ball"></div>
     <span class="knob-options__viewport"><span class="knob-options__value"></span></span>`,
  );
  const rangeValue = host.querySelector(".knob-range-value");
  const number = host.querySelector(".knob-range-value__number");
  const unit = host.querySelector(".knob-range-value__unit");
  const ball = host.querySelector(".knob-boolean__ball");
  const viewport = host.querySelector(".knob-options__viewport");
  const optionValue = host.querySelector(".knob-options__value");

  return (s) => {
    // The production default colours: brass, or a light grey for ivory; a boolean that is off is darker.
    const theme = s.tone === "brass" ? "var(--brass)" : "hsla(0, 0%, 82%, 1)";
    const color = s.role === "boolean" && !s.active ? "hsla(0, 0%, 38%, 1)" : theme;
    face.className = `knob-face knob-face--ring knob-face--${s.role} knob-face--${s.tone}${s.active ? " knob-face--active" : ""}`;
    face.style.setProperty("--knob-color", color);
    chads.forEach((chad, index) => chad.classList.toggle("knob-face__chad--lit", isCollarChadLit(s, index)));

    rangeValue.hidden = s.role !== "range";
    ball.hidden = s.role !== "boolean";
    viewport.hidden = s.role !== "options";
    if (s.role === "range") {
      rangeValue.style.color = color;
      number.textContent = s.display;
      unit.textContent = s.unit;
      unit.hidden = !s.unit;
    } else if (s.role === "boolean") {
      ball.style.backgroundColor = color;
      ball.style.color = color;
      ball.classList.toggle("brass", s.tone === "brass" && s.active);
      ball.classList.toggle("knob-boolean__ball--active", s.active);
    } else {
      const label = s.optionLabels[s.optionIndex] ?? "";
      optionValue.textContent = label;
      optionValue.style.color = color;
      optionValue.classList.toggle("knob-options__value--long", label.replace(/\s/g, "").length > 7);
    }
  };
}

// ─── The knob: production Knob's gesture ─────────────────────────────────────

function Knob(host, faceKind, config) {
  const knob = {
    min: 0,
    max: 100,
    step: 1,
    options: [],
    formatValue: (v) => v.toString(),
    tone: "ivory",
    sensitivity: 0.05,
    tapThreshold: 5,
    ...config,
  };

  // Booleans are buttons; options are sliders with arrow keys; range had no keyboard path at this commit.
  const el = document.createElement(knob.type === "boolean" ? "button" : "div");
  el.className = "knob";
  el.dataset.type = knob.type;
  if (knob.type === "boolean") el.type = "button";
  if (knob.type === "options") {
    el.tabIndex = 0;
    el.setAttribute("role", "slider");
    el.setAttribute("aria-orientation", "vertical");
    el.setAttribute("aria-valuemin", "0");
    el.setAttribute("aria-valuemax", String(knob.options.length - 1));
  }
  if (knob.type !== "range") el.setAttribute("aria-label", knob.label);
  el.innerHTML = `<div class="knob__face"></div><span class="knob__label"></span>`;
  el.querySelector(".knob__label").textContent = knob.label;
  host.append(el);
  const paint = (faceKind === "pie" ? PaperPieFace : LedCollarFace)(el.querySelector(".knob__face"));

  const optionIndex = () => Math.max(0, knob.options.indexOf(knob.value));
  function render() {
    paint(faceState(knob));
    if (knob.type === "boolean") el.setAttribute("aria-pressed", String(knob.value));
    if (knob.type === "options") {
      el.setAttribute("aria-valuenow", String(optionIndex()));
      el.setAttribute("aria-valuetext", knob.value);
    }
  }
  function setValue(next) {
    if (next === knob.value) return;
    knob.value = next;
    render();
  }

  const g = {
    pointerId: null,
    pointerType: "mouse",
    state: "idle", // idle | potential_tap | confirmed_drag | horizontal_scroll
    start: { x: 0, y: 0 },
    current: { y: 0, totalMovement: 0, velocity: 0 },
    valueAccumulator: 0,
    optionAccumulator: 0,
    lastOptionChange: 0,
    movementBuffer: [],
  };

  function handleStart(e) {
    if (g.pointerId !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    if (knob.type !== "range") el.focus({ preventScroll: true });
    Object.assign(g, {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      state: "potential_tap",
      start: { x: e.clientX, y: e.clientY, time: Date.now() },
      current: { y: e.clientY, totalMovement: 0, velocity: 0 },
      valueAccumulator: 0,
      optionAccumulator: 0,
      lastOptionChange: 0,
      movementBuffer: [],
    });
    el.classList.add("is-held");
    document.addEventListener("pointermove", handleMove, { passive: false });
    document.addEventListener("pointerup", handleEnd);
    document.addEventListener("pointercancel", handleEnd);
    window.addEventListener("blur", cancelGesture);
  }

  function handleMove(e) {
    if (e.pointerId !== g.pointerId) return;
    const now = Date.now();
    const deltaY = g.current.y - e.clientY;
    g.current.y = e.clientY;
    const dx = e.clientX - g.start.x;
    const dy = e.clientY - g.start.y;
    g.current.totalMovement = Math.hypot(dx, dy);
    g.movementBuffer.push({ y: e.clientY, time: now });
    if (g.movementBuffer.length > 5) g.movementBuffer.shift();
    if (g.movementBuffer.length >= 2) {
      const recent = g.movementBuffer[g.movementBuffer.length - 1];
      const previous = g.movementBuffer[g.movementBuffer.length - 2];
      if (recent.time > previous.time) g.current.velocity = (previous.y - recent.y) / (recent.time - previous.time);
    }

    // Vertical drags set the knob; mostly horizontal ones are left to the page.
    if (g.state === "potential_tap" && g.current.totalMovement > knob.tapThreshold) {
      if (Math.abs(dx) > Math.abs(dy) * 1.15) g.state = "horizontal_scroll";
      else if (Math.abs(dy) > Math.abs(dx) * 1.05) g.state = "confirmed_drag";
      else return;
    }
    if (g.state !== "confirmed_drag") return;
    e.preventDefault();

    if (knob.type === "range") handleRangeMovement(deltaY);
    else if (knob.type === "boolean") handleBooleanMovement(deltaY);
    else handleOptionsMovement(deltaY);
  }

  function handleRangeMovement(deltaY) {
    const range = knob.max - knob.min;
    let sensitivity = knob.sensitivity * 0.25;
    if (range < 1) sensitivity *= 0.4;
    else if (range > 100) sensitivity *= 1.2;
    const velocityFactor = Math.min(Math.abs(g.current.velocity) * 0.02, 0.3);
    g.valueAccumulator += deltaY * sensitivity * (1 + velocityFactor) * range * 0.4;
    if (Math.abs(g.valueAccumulator) >= knob.step * 0.6) {
      let next = Math.max(knob.min, Math.min(knob.max, knob.value + g.valueAccumulator));
      // Land on valid steps, counted from min.
      next = knob.min + Math.round((next - knob.min) / knob.step) * knob.step;
      next = Math.max(knob.min, Math.min(knob.max, next));
      if (next !== knob.value) {
        setValue(next);
        g.valueAccumulator = 0;
      }
    }
  }

  function handleBooleanMovement(deltaY) {
    if (Math.abs(deltaY) >= 15) setValue(deltaY > 0);
  }

  function handleOptionsMovement(deltaY) {
    g.optionAccumulator += deltaY;
    if (Math.abs(g.optionAccumulator) < 15) return;
    const now = Date.now();
    if (now - g.lastOptionChange < 100) return;
    const direction = g.optionAccumulator > 0 ? 1 : -1;
    const steps = Math.floor(Math.abs(g.optionAccumulator) / 15);
    const count = knob.options.length;
    setValue(knob.options[(optionIndex() + direction * steps + count) % count]);
    g.lastOptionChange = now;
    g.optionAccumulator = 0;
  }

  function removeGestureListeners() {
    document.removeEventListener("pointermove", handleMove);
    document.removeEventListener("pointerup", handleEnd);
    document.removeEventListener("pointercancel", handleEnd);
    window.removeEventListener("blur", cancelGesture);
  }

  function cancelGesture() {
    g.pointerId = null;
    g.state = "idle";
    el.classList.remove("is-held");
    removeGestureListeners();
  }

  function handleEnd(e) {
    if (e.pointerId !== g.pointerId) return;
    const tap = e.type === "pointerup" && g.state === "potential_tap" && g.current.totalMovement <= knob.tapThreshold;
    cancelGesture();
    if (tap) handleTap();
  }

  function handleTap() {
    if (knob.type === "boolean") setValue(!knob.value);
    else if (knob.type === "options") setValue(knob.options[(optionIndex() + 1) % knob.options.length]);
  }

  el.addEventListener("pointerdown", handleStart);
  // Keyboard: a boolean button clicks itself (detail 0); options step with the arrows.
  el.addEventListener("click", (e) => {
    if (knob.type === "boolean" && e.detail === 0) handleTap();
  });
  el.addEventListener("keydown", (e) => {
    if (knob.type !== "options") return;
    const count = knob.options.length;
    let next;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") next = (optionIndex() + 1) % count;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") next = (optionIndex() - 1 + count) % count;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = count - 1;
    else return;
    e.preventDefault();
    setValue(knob.options[next]);
  });
  render();
}

// ─── The bench: KnobBench.vue's knobs ────────────────────────────────────────

const MODES = ["Ionian", "Dorian", "Phrygian", "Lydian", "Mixolydian", "Aeolian", "Locrian"];
const SHAPES = ["Sine", "Tri", "Saw"];
const SETS = {
  brass: [
    { type: "range", tone: "brass", label: "Volume", value: 64 },
    { type: "boolean", tone: "brass", label: "Sync", value: true },
    { type: "options", tone: "brass", label: "Mode", value: "Phrygian", options: MODES },
  ],
  ivory: [
    { type: "range", label: "Release", value: 3.5, min: 0, max: 10, step: 0.1, formatValue: (v) => `${v.toFixed(1)}s` },
    { type: "boolean", label: "Latch", value: false },
    { type: "options", label: "Shape", value: "Tri", options: SHAPES },
  ],
};

for (const host of document.querySelectorAll(".knobs[data-face]")) {
  for (const config of SETS[host.dataset.set]) Knob(host, host.dataset.face, config);
}
