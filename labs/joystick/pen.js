// Harmony Joystick. EmotiTone, September 2026.
// joystickOptions.ts and the production Joystick (index.vue at 683fc18b), plus the lab's GateFace.vue
// (design/lab-uniques, d3b2faff), ported from Vue to plain JS.

const SVG_NS = "http://www.w3.org/2000/svg";

// ─── joystickOptions.ts ──────────────────────────────────────────────────────

/** HiChord default-mode directions, with centre reserved for EmotiTone Auto. */
const JOYSTICK_OPTIONS = [
  { value: "augmented", glyph: "↖", label: "Dreamy", description: "Augmented chord" },
  { value: "flip", glyph: "↑", label: "Flip", description: "Switch major and minor character" },
  { value: "dominant7", glyph: "↗", label: "Bluesy", description: "Dominant seventh chord" },
  { value: "dark", glyph: "←", label: "Dark", description: "Minor or diminished chord" },
  { value: "auto", glyph: "•", label: "Automatic", description: "Scale-derived harmony" },
  { value: "jazzy7", glyph: "→", label: "Jazzy", description: "Major or minor seventh chord" },
  { value: "sweet", glyph: "↙", label: "Sweet", description: "Sixth or suspended second chord" },
  { value: "sus4", glyph: "↓", label: "Open", description: "Suspended fourth chord" },
  { value: "lush9", glyph: "↘", label: "Lush", description: "Major or minor ninth chord" },
];
const labelOf = (value) => JOYSTICK_OPTIONS.find((option) => option.value === value)?.label ?? value;

/** Screen-space octants, clockwise from right; radius is normalized to travel. */
function directionFromVector(x, y) {
  if (Math.hypot(x, y) < 0.24) return "auto";
  const octants = ["jazzy7", "lush9", "sus4", "sweet", "dark", "augmented", "flip", "dominant7"];
  return octants[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8];
}

function vectorFromDirection(value) {
  const index = JOYSTICK_OPTIONS.findIndex((option) => option.value === value);
  const x = (index % 3) - 1;
  const y = Math.floor(index / 3) - 1;
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

// ─── (A) Gate Plate face (GateFace.vue) ──────────────────────────────────────
// The dark well is cut into the brass plate as an eight-slot shifter gate, so the choices are
// physical channels. The stick rides the slot of the effective direction; each slot end has a lamp.

const TRAVEL = 27; // Production's stick travel, % of the face.
const SLOT_END = 31;
const slots = JOYSTICK_OPTIONS.filter((option) => option.value !== "auto").map((option) => {
  const { x, y } = vectorFromDirection(option.value);
  const length = Math.hypot(x, y) || 1;
  return { value: option.value, ux: x / length, uy: y / length };
});

// Cut the gate as a mask in face coordinates: a hub plus eight round-ended slots.
const gateMask = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><g stroke='#000' stroke-width='7.5' stroke-linecap='round'>${slots
    .map((slot) => `<line x1='50' y1='50' x2='${50 + slot.ux * SLOT_END}' y2='${50 + slot.uy * SLOT_END}'/>`)
    .join("")}</g><circle cx='50' cy='50' r='10'/></svg>`,
)}")`;

function svgEl(name, attrs) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

function GateFace(host) {
  const gate = document.createElement("div");
  gate.className = "gate";
  gate.innerHTML = `<span class="gate__plate"></span><span class="gate__lip"></span><span class="gate__well"></span>`;
  gate.querySelector(".gate__lip").style.setProperty("--gate-mask", gateMask);
  gate.querySelector(".gate__well").style.setProperty("--gate-mask", gateMask);
  const lamps = svgEl("svg", { class: "gate__lamps", viewBox: "0 0 100 100", "aria-hidden": "true" });
  const traces = slots.map((slot) =>
    svgEl("line", { class: "gate__trace", x1: 50, y1: 50, x2: 50 + slot.ux * SLOT_END, y2: 50 + slot.uy * SLOT_END }),
  );
  const lampDots = slots.map((slot) =>
    svgEl("circle", { class: "gate__lamp", cx: 50 + slot.ux * 40, cy: 50 + slot.uy * 40, r: 2.3 }),
  );
  lamps.append(...traces, ...lampDots);
  const stick = document.createElement("span");
  stick.className = "gate__stick";
  gate.append(lamps, stick);
  host.append(gate);

  // The stick is held in its slot: magnitude from the real stick, angle from the gate.
  return ({ x, y, effective, latched, active }) => {
    gate.classList.toggle("gate--active", active);
    slots.forEach((slot, i) => {
      traces[i].classList.toggle("gate__trace--on", active && effective === slot.value);
      lampDots[i].classList.toggle("gate__lamp--latched", latched === slot.value);
      lampDots[i].classList.toggle("gate__lamp--effective", effective === slot.value);
    });
    const magnitude = Math.min(1, Math.hypot(x, y));
    const slot = slots.find((item) => item.value === effective);
    const left = slot ? 50 + slot.ux * magnitude * TRAVEL : 50 + x * 6;
    const top = slot ? 50 + slot.uy * magnitude * TRAVEL : 50 + y * 6;
    stick.style.left = `${left}%`;
    stick.style.top = `${top}%`;
  };
}

// ─── (B) The production joystick (index.vue) ─────────────────────────────────

function Joystick(host, { face = "plate", label = "Harmony", holdThreshold = 260, onChange = () => {} } = {}) {
  const root = document.createElement("div");
  root.className = `joystick instrument-control${face === "gate" ? " joystick--gate" : ""}`;
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", label);
  root.innerHTML = `
    <div class="joystick__face instrument-control__face" role="radiogroup" aria-label="${label} chord character">
      <div class="joystick__plate"></div>
    </div>
    <span class="joystick__label instrument-control__label" aria-hidden="true">${label}</span>
    <span class="joystick__status" aria-hidden="true"></span>
    <span class="sr-only" aria-live="polite"></span>`;
  host.append(root);
  const faceEl = root.querySelector(".joystick__face");
  const plate = root.querySelector(".joystick__plate");
  const caption = root.querySelector(".joystick__status");
  const status = root.querySelector('[aria-live="polite"]');

  // The plate face: eight detent lamps at 44% and the stick.
  const detents = new Map();
  let stickEl = null;
  if (face === "plate") {
    for (const option of JOYSTICK_OPTIONS) {
      if (option.value === "auto") continue;
      const point = vectorFromDirection(option.value);
      const detent = document.createElement("span");
      detent.className = "joystick__detent";
      detent.setAttribute("aria-hidden", "true");
      detent.style.left = `${50 + point.x * 44}%`;
      detent.style.top = `${50 + point.y * 44}%`;
      plate.append(detent);
      detents.set(option.value, detent);
    }
    stickEl = document.createElement("span");
    stickEl.className = "joystick__stick";
    stickEl.setAttribute("aria-hidden", "true");
    plate.append(stickEl);
  }
  const paintGate = face === "gate" ? GateFace(faceEl) : null;

  // One visually hidden radio per direction, for keyboard and screen readers.
  const optionElements = new Map();
  for (const option of JOYSTICK_OPTIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "joystick__option sr-only";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-label", `${option.label}: ${option.description}`);
    button.textContent = option.label;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      // Pointer compatibility clicks are always inert; native keyboard clicks have detail 0.
      if (event.detail === 0) selectKeyboardValue(option.value);
    });
    button.addEventListener("keydown", (event) => handleKeydown(event, option.value));
    plate.append(button);
    optionElements.set(option.value, button);
  }

  const state = {
    modelValue: "auto",
    pointerValue: null,
    pointerVector: { x: 0, y: 0 },
    held: false,
    dragging: false,
    pointerId: null,
    rovingValue: "auto",
  };
  let startVector = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };
  let radius = 1;
  let holdTimer;

  const effectiveValue = () => state.pointerValue ?? state.modelValue;
  const vector = () => (state.pointerId === null ? vectorFromDirection(state.modelValue) : state.pointerVector);

  function render() {
    const effective = effectiveValue();
    const v = vector();
    root.toggleAttribute("data-active", state.pointerId !== null);
    root.toggleAttribute("data-dragging", state.dragging);
    root.toggleAttribute("data-momentary", state.held);
    root.dataset.latched = state.modelValue;
    root.dataset.effective = effective;
    if (stickEl) {
      stickEl.style.left = `${50 + v.x * 27}%`;
      stickEl.style.top = `${50 + v.y * 27}%`;
      for (const [value, detent] of detents) detent.classList.toggle("joystick__detent--effective", effective === value);
    }
    paintGate?.({ x: v.x, y: v.y, effective, latched: state.modelValue, active: state.pointerId !== null });
    for (const [value, button] of optionElements) {
      button.setAttribute("aria-checked", String(effective === value));
      button.tabIndex = state.rovingValue === value ? 0 : -1;
    }
    const mode = state.held
      ? "momentary"
      : state.pointerId !== null
        ? "preview"
        : state.modelValue === "auto"
          ? "automatic"
          : "latched";
    status.textContent = `${labelOf(effective)}, ${mode}`;
    caption.textContent = mode === "automatic" ? "Automatic" : `${labelOf(effective)} · ${mode}`;
    onChange({ effective, latched: state.modelValue });
  }

  function setModel(value) {
    state.modelValue = value;
    state.rovingValue = value;
  }

  function updateVector(event) {
    const x = startVector.x + (event.clientX - start.x) / radius;
    const y = startVector.y + (event.clientY - start.y) / radius;
    const length = Math.max(1, Math.hypot(x, y));
    state.pointerVector = { x: x / length, y: y / length };
    state.pointerValue = directionFromVector(x, y);
  }

  function beginPointer(event) {
    if (state.pointerId !== null || event.button !== 0) return;
    event.preventDefault();
    const bounds = plate.getBoundingClientRect();
    radius = Math.max(1, Math.min(bounds.width, bounds.height) * 0.27);
    start = { x: event.clientX, y: event.clientY };
    startVector = vectorFromDirection(effectiveValue());
    state.pointerVector = { ...startVector };
    state.pointerValue = effectiveValue();
    state.pointerId = event.pointerId;
    state.held = false;
    state.dragging = false;
    optionElements.get(state.modelValue)?.focus({ preventScroll: true });
    try {
      faceEl.setPointerCapture?.(event.pointerId);
    } catch {
      // Global tracking covers unavailable capture.
    }
    document.addEventListener("pointermove", movePointer, { passive: false });
    document.addEventListener("pointerup", finishPointer);
    document.addEventListener("pointercancel", cancelPointer);
    holdTimer = setTimeout(() => {
      state.held = true;
      render();
    }, Math.max(0, holdThreshold));
    render();
  }

  function movePointer(event) {
    if (event.pointerId !== state.pointerId) return;
    event.preventDefault();
    // Knob's 5px activation threshold applies radially: both axes belong to the stick.
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) state.dragging = true;
    if (!state.dragging) return;
    updateVector(event);
    render();
  }

  function cleanup() {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    const previousId = state.pointerId;
    state.pointerId = null;
    state.pointerValue = null;
    state.held = false;
    state.dragging = false;
    document.removeEventListener("pointermove", movePointer);
    document.removeEventListener("pointerup", finishPointer);
    document.removeEventListener("pointercancel", cancelPointer);
    if (previousId !== null && faceEl.hasPointerCapture?.(previousId)) faceEl.releasePointerCapture(previousId);
  }

  function finishPointer(event) {
    if (event.pointerId !== state.pointerId) return;
    event.preventDefault();
    movePointer(event);
    const value = state.pointerValue ?? state.modelValue;
    const restore = state.held;
    const completedDrag = state.dragging;
    cleanup();
    // A tap returns to Automatic; a held drag restores the latched value; a quick drag latches.
    if (!completedDrag) {
      if (!restore && state.modelValue !== "auto") setModel("auto");
    } else if (!restore) {
      setModel(value);
    }
    render();
  }

  function cancelActivePointer() {
    if (state.pointerId === null) return;
    cleanup();
    render();
  }

  function cancelPointer(event) {
    if (event.pointerId === state.pointerId) cancelActivePointer();
  }

  function selectKeyboardValue(value) {
    cancelActivePointer();
    setModel(value);
    render();
  }

  function handleKeydown(event, value) {
    const index = JOYSTICK_OPTIONS.findIndex((option) => option.value === value);
    const row = Math.floor(index / 3);
    const column = index % 3;
    let next = index;
    if (event.key === "ArrowLeft") next = row * 3 + Math.max(0, column - 1);
    else if (event.key === "ArrowRight") next = row * 3 + Math.min(2, column + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, row - 1) * 3 + column;
    else if (event.key === "ArrowDown") next = Math.min(2, row + 1) * 3 + column;
    else if (event.key === "Home") next = 4;
    else return;
    event.preventDefault();
    const nextValue = JOYSTICK_OPTIONS[next].value;
    selectKeyboardValue(nextValue);
    optionElements.get(nextValue)?.focus({ preventScroll: true });
  }

  faceEl.addEventListener("pointerdown", beginPointer);
  faceEl.addEventListener("lostpointercapture", cancelPointer);
  window.addEventListener("blur", cancelActivePointer);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") cancelActivePointer();
  });
  render();
  return { root, select: selectKeyboardValue };
}

// ─── The demo ────────────────────────────────────────────────────────────────

// (A) The gate plate alone, in JoystickBench's three states.
const gates = document.getElementById("gates");
for (const [value, caption] of [
  ["auto", "Automatic"],
  ["jazzy7", "Latched · Jazzy"],
  ["augmented", "Latched · Dreamy (diagonal)"],
]) {
  const figure = document.createElement("figure");
  figure.className = "gate-sample";
  figure.innerHTML = `<div class="instrument-control" style="--joystick-size: 160px"><div class="instrument-control__face"></div></div><figcaption></figcaption>`;
  figure.querySelector("figcaption").textContent = caption;
  gates.append(figure);
  const { x, y } = vectorFromDirection(value);
  GateFace(figure.querySelector(".instrument-control__face"))({ x, y, effective: value, latched: value, active: false });
}

// (B) The production stick, with a map of the nine directions beside it.
const compass = document.getElementById("compass");
const cells = new Map(
  JOYSTICK_OPTIONS.map((option) => {
    const li = document.createElement("li");
    li.innerHTML = `<b aria-hidden="true">${option.glyph}</b><span>${option.label}</span>`;
    compass.append(li);
    return [option.value, li];
  }),
);
Joystick(document.getElementById("stick"), {
  onChange: ({ effective, latched }) => {
    for (const [value, li] of cells) {
      li.classList.toggle("is-effective", value === effective);
      li.classList.toggle("is-latched", value === latched && value !== "auto");
    }
  },
});

// (A + B) The gate over the production stick.
Joystick(document.getElementById("both"), { face: "gate" }).select("dominant7");
