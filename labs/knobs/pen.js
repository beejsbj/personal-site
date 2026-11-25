// Knobs, 2025–2026 (EmotiTone). Every knob in the lineage, oldest first.
// June 2025: Knob.vue at f966e23f. July 2025: knobs/ at 0d2b9157. September 2026: the Primitives lab faces
// (76ec00a7, 39810e25) and the production LED Collar (1754ab33). The July 2025 and 2026 knobs share one
// drag, KnobGesture, because the 2026 Knob still carries the code Burooj wrote in July 2025.

gsap.registerPlugin(DrawSVGPlugin);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const SVG_NS = "http://www.w3.org/2000/svg";

function svg(name, attributes = {}) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  return el;
}

/** Degrees clockwise from twelve o'clock to a point on a circle round (cx, cy). */
function polarToCartesian(centerX, centerY, radius, angleInDegrees) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return { x: centerX + radius * Math.cos(angleInRadians), y: centerY + radius * Math.sin(angleInRadians) };
}

// ═══ June 2025 · Knob.vue (f966e23f) ═════════════════════════════════════════
// The first knob: two SVG path arcs and a drag that maps distance to value. Its own gesture, as in 2025.

const knobRadius = 18;
const knobStrokeWidth = 6;
const topArcStrokeWidth = 2;
const topArcRadius = knobRadius + topArcStrokeWidth + 1;
const startAngle = -137;
const endAngle = 137;
const centerX = knobRadius + knobStrokeWidth;
const centerY = knobRadius + knobStrokeWidth;

function describeArc(x, y, radius, startAngle, endAngle) {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return ["M", start.x, start.y, "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y].join(" ");
}

function ArcKnob(host, config) {
  const props = { min: 0, max: 100, step: 1, formatValue: (value) => value.toString(), ...config };
  let value = props.value;

  // Check if this is a boolean toggle (0/1 with step 1)
  const isBooleanToggle = props.min === 0 && props.max === 1 && props.step === 1;

  const container = document.createElement("div");
  container.className = "arc-knob";
  container.dataset.type = isBooleanToggle ? "boolean" : "range";
  const wrapper = document.createElement("div");
  wrapper.className = "arc-knob__wrapper";
  const knobSvg = svg("svg", { class: "arc-knob__svg", viewBox: `0 0 ${2 * centerX} ${2 * centerY}` });
  knobSvg.style.transition = "transform 0.2s ease";
  const backgroundArc = svg("path", { fill: "none", stroke: "#666", "stroke-width": topArcStrokeWidth });
  backgroundArc.setAttribute("d", describeArc(centerX, centerY, topArcRadius, startAngle, endAngle));
  const dynamicArc = svg("path", { fill: "none", "stroke-width": knobStrokeWidth });
  const text = svg("text", {
    x: centerX,
    y: centerY,
    "text-anchor": "middle",
    "dominant-baseline": "central",
    class: "arc-knob__value",
  });
  knobSvg.append(backgroundArc, dynamicArc, text);
  wrapper.append(knobSvg);
  const title = document.createElement("span");
  title.className = "arc-knob__title";
  title.textContent = props.paramName;
  container.append(wrapper, title);
  host.append(container);

  // Calculate color intensity based on value: the green grows from 20% to 100% intensity.
  function activeColor() {
    if (isBooleanToggle && value !== 1) return "#ff6b6b";
    const normalizedValue = (value - props.min) / (props.max - props.min);
    const g = Math.round(255 * (0.2 + 0.8 * normalizedValue));
    const b = Math.round(136 * (0.2 + 0.8 * normalizedValue));
    return `rgb(0, ${g}, ${b})`;
  }

  function displayValue() {
    const formatted = props.formatValue(value);
    // If it's a number, format it with 1 decimal place, otherwise return as-is
    if (typeof formatted === "number") return formatted.toFixed(1);
    const parsed = parseFloat(formatted);
    if (!Number.isNaN(parsed) && !isBooleanToggle) return parsed.toFixed(1);
    return formatted;
  }

  function render() {
    const normalizedValue = (value - props.min) / (props.max - props.min);
    const currentAngle = startAngle + normalizedValue * (endAngle - startAngle);
    dynamicArc.setAttribute("d", describeArc(centerX, centerY, knobRadius, startAngle, currentAngle));
    dynamicArc.setAttribute("stroke", activeColor());
    text.textContent = displayValue();
    container.dataset.value = String(value);
  }

  function setHeld(held) {
    knobSvg.style.transform = held ? "scale(1.2)" : "scale(1)";
  }

  const clampValue = (next) => {
    const clamped = Math.max(props.min, Math.min(props.max, next));
    return Math.round(clamped / props.step) * props.step;
  };

  let pointerId = null;
  let dragStart = { y: 0, value: 0, time: 0, moved: false, pointerType: "mouse" };

  function handleStart(e) {
    if (pointerId !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    pointerId = e.pointerId;
    setHeld(true);
    dragStart = { y: e.clientY, value, time: Date.now(), moved: false, pointerType: e.pointerType };
    document.addEventListener("pointermove", handleMove, { passive: false });
    document.addEventListener("pointerup", handleEnd);
    document.addEventListener("pointercancel", handleEnd);
  }

  function handleMove(e) {
    if (e.pointerId !== pointerId) return;
    e.preventDefault();
    // Mark as moved if the pointer has moved more than a few pixels
    if (Math.abs(e.clientY - dragStart.y) > 5) dragStart.moved = true;
    // Only use vertical movement, inverted (up = increase)
    const yDiff = (dragStart.y - e.clientY) * 0.5; // Sensitivity factor
    const sensitivity = (props.max - props.min) / 100; // Adjust based on range
    const next = clampValue(dragStart.value + yDiff * sensitivity);
    if (next !== value) {
      value = next;
      render();
    }
  }

  function handleEnd(e) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    setHeld(false);
    document.removeEventListener("pointermove", handleMove);
    document.removeEventListener("pointerup", handleEnd);
    document.removeEventListener("pointercancel", handleEnd);
    // A tap toggles a boolean: a short touch (< 200ms) or a click, either without a drag.
    const quick = dragStart.pointerType === "mouse" || Date.now() - dragStart.time < 200;
    if (e.type === "pointerup" && isBooleanToggle && quick && !dragStart.moved) {
      value = value === 1 ? 0 : 1;
      render();
    }
  }

  wrapper.addEventListener("pointerdown", handleStart);
  wrapper.addEventListener("contextmenu", (e) => e.preventDefault());
  setHeld(false);
  render();
}

// ═══ The drag, July 2025 to 2026 ═════════════════════════════════════════════
// Knob.vue at 0d2b9157 (hand-made) and the production Knob's index.vue at 1754ab33 share this code,
// comments and all. 2026 adds a horizontal-scroll check, counts steps from min, focuses the knob and drops
// the touch tap's 200ms limit; `year` picks between them where they differ.

function KnobGesture(el, knob, setValue, { year, onHold, onStep = () => {} }) {
  const is2026 = year === 2026;
  const optionIndex = () => Math.max(0, knob.options.indexOf(knob.value));
  const g = {
    pointerId: null,
    pointerType: "mouse",
    state: "idle", // idle | potential_tap | confirmed_drag | horizontal_scroll
    start: { x: 0, y: 0, time: 0 },
    current: { y: 0, totalMovement: 0, velocity: 0 },
    valueAccumulator: 0,
    optionAccumulator: 0,
    lastOptionChange: 0,
    movementBuffer: [],
  };

  function handleStart(e) {
    if (g.pointerId !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    if (is2026 && knob.type !== "range") el.focus({ preventScroll: true });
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
    onHold(true);
    document.addEventListener("pointermove", handleMove, { passive: false });
    document.addEventListener("pointerup", handleEnd);
    document.addEventListener("pointercancel", handleEnd);
    if (is2026) window.addEventListener("blur", cancelGesture);
  }

  function handleMove(e) {
    if (e.pointerId !== g.pointerId) return;
    if (!is2026) e.preventDefault();
    const now = Date.now();
    const deltaY = g.current.y - e.clientY;
    g.current.y = e.clientY;
    const dx = e.clientX - g.start.x;
    const dy = e.clientY - g.start.y;
    g.current.totalMovement = Math.hypot(dx, dy);

    // Movement buffer for velocity calculation
    g.movementBuffer.push({ y: e.clientY, time: now });
    if (g.movementBuffer.length > 5) g.movementBuffer.shift();
    if (g.movementBuffer.length >= 2) {
      const recent = g.movementBuffer[g.movementBuffer.length - 1];
      const previous = g.movementBuffer[g.movementBuffer.length - 2];
      if (recent.time > previous.time) g.current.velocity = (previous.y - recent.y) / (recent.time - previous.time);
    }

    if (g.state === "potential_tap" && g.current.totalMovement > knob.tapThreshold) {
      if (!is2026) g.state = "confirmed_drag";
      // 2026: vertical drags set the knob; mostly horizontal ones are left to the page.
      else if (Math.abs(dx) > Math.abs(dy) * 1.15) g.state = "horizontal_scroll";
      else if (Math.abs(dy) > Math.abs(dx) * 1.05) g.state = "confirmed_drag";
      else return;
    }
    if (g.state !== "confirmed_drag") return;
    if (is2026) e.preventDefault();

    if (knob.type === "range") handleRangeMovement(deltaY);
    else if (knob.type === "boolean") handleBooleanMovement(deltaY);
    else if (knob.type === "options") handleOptionsMovement(deltaY);
  }

  function handleRangeMovement(deltaY) {
    const range = knob.max - knob.min;
    // Much more conservative base sensitivity
    let sensitivity = knob.sensitivity * 0.25;
    if (range < 1) sensitivity *= 0.4; // Even more precise for small ranges
    else if (range > 100) sensitivity *= 1.2; // Less aggressive for large ranges
    // Reduced velocity-based acceleration (optional and subtle)
    const velocityFactor = Math.min(Math.abs(g.current.velocity) * 0.02, 0.3);
    g.valueAccumulator += deltaY * sensitivity * (1 + velocityFactor) * range * 0.4;

    // Higher threshold for changes to require more deliberate movement
    if (Math.abs(g.valueAccumulator) < knob.step * 0.6) return;
    let next = Math.max(knob.min, Math.min(knob.max, knob.value + g.valueAccumulator));
    if (is2026) {
      // Land on valid steps, counted from min.
      next = knob.min + Math.round((next - knob.min) / knob.step) * knob.step;
      next = Math.max(knob.min, Math.min(knob.max, next));
    } else if (knob.step > 0) {
      next = Math.round(next / knob.step) * knob.step;
    }
    if (next !== knob.value) {
      setValue(next);
      onStep();
      g.valueAccumulator = 0;
    }
  }

  function handleBooleanMovement(deltaY) {
    const TOGGLE_THRESHOLD = 15;
    if (Math.abs(deltaY) >= TOGGLE_THRESHOLD && (deltaY > 0) !== knob.value) {
      setValue(deltaY > 0);
      onStep();
    }
  }

  function handleOptionsMovement(deltaY) {
    const CYCLE_THRESHOLD = 15; // Threshold for one option change
    const MIN_CYCLE_INTERVAL = 100; // Minimum time between option changes
    g.optionAccumulator += deltaY;
    if (Math.abs(g.optionAccumulator) < CYCLE_THRESHOLD) return;
    const now = Date.now();
    if (now - g.lastOptionChange < MIN_CYCLE_INTERVAL) return;
    const direction = g.optionAccumulator > 0 ? 1 : -1;
    const steps = Math.floor(Math.abs(g.optionAccumulator) / CYCLE_THRESHOLD);
    const count = knob.options.length;
    const next = knob.options[(optionIndex() + direction * steps + count) % count];
    // 2025 waited for a different option; 2026 settles the step either way.
    if (next === knob.value && !is2026) return;
    setValue(next);
    onStep();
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
    g.valueAccumulator = 0;
    g.optionAccumulator = 0;
    g.movementBuffer = [];
    onHold(false);
    removeGestureListeners();
  }

  function handleEnd(e) {
    if (e.pointerId !== g.pointerId) return;
    // A tap: no drag. 2025 also wanted a touch to be quick; a mouse click of any length counted.
    const quick = is2026 || g.pointerType === "mouse" || Date.now() - g.start.time < 200;
    const wasTap =
      e.type === "pointerup" && g.state === "potential_tap" && g.current.totalMovement <= knob.tapThreshold && quick;
    cancelGesture();
    if (wasTap) handleTap();
  }

  function handleTap() {
    if (knob.type === "boolean" || knob.type === "button") setValue(!knob.value);
    else if (knob.type === "options") setValue(knob.options[(optionIndex() + 1) % knob.options.length]);
  }

  el.addEventListener("pointerdown", handleStart);
  return { tap: handleTap, optionIndex };
}

// ═══ July 2025 · knobs/ (0d2b9157) ═══════════════════════════════════════════
// KnobCircles.vue draws every knob type on one circle; Knob.vue owns the gesture. Constants unchanged.

const CONSTANTS = {
  // Arc positions (percentage around circle)
  PARTIAL_ARC_START: -40,
  PARTIAL_ARC_END: 40,
  FULL_CIRCLE_START: 0,
  FULL_CIRCLE_END: 100,

  // Button segment
  BUTTON_SEGMENT_START: -50, // Top position
  BUTTON_SEGMENT_SIZE: 25, // 25% of circle

  // Options segment
  OPTIONS_SEGMENT_START: -50, // Top position

  // Animation
  BUTTON_ROTATION_DURATION: 2,
  VALUE_ANIMATION_DURATION: 0.3,
};

const duration = (seconds) => (reducedMotion.matches ? 0 : seconds);

function circle(r, stroke, width) {
  return svg("circle", { cx: 50, cy: 50, r, fill: "none", stroke, "stroke-width": width, "stroke-linecap": "round" });
}

/** One knob face: a background circle and a value circle (plus an opposite one for options). */
function KnobCircles(host, type, { strokeWidth = 8, backgroundStrokeWidth = 2, backgroundOpacity = 0.4 } = {}) {
  const radius = 50 - strokeWidth;
  const root = svg("svg", { class: "ring-knob__svg", viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid meet" });
  const background = circle(radius, "currentColor", backgroundStrokeWidth);
  const value = circle(radius, "currentColor", strokeWidth);
  const opposite = type === "options" ? circle(radius, "currentColor", strokeWidth) : null;
  root.append(background, value, ...(opposite ? [opposite] : []));
  host.prepend(root);

  // Background arc: the full circle for options and button, 80% of it for range and boolean.
  const backgroundArc =
    type === "options" || type === "button"
      ? { start: CONSTANTS.FULL_CIRCLE_START, end: CONSTANTS.FULL_CIRCLE_END }
      : { start: CONSTANTS.PARTIAL_ARC_START, end: CONSTANTS.PARTIAL_ARC_END };
  gsap.set(background, { drawSVG: `${backgroundArc.start}% ${backgroundArc.end}%`, opacity: backgroundOpacity });

  function valueArc(state) {
    const { start, end } = backgroundArc;
    switch (type) {
      case "button":
        return state.isActive
          ? { start: CONSTANTS.BUTTON_SEGMENT_START, end: CONSTANTS.BUTTON_SEGMENT_START + CONSTANTS.BUTTON_SEGMENT_SIZE }
          : { start: CONSTANTS.BUTTON_SEGMENT_START, end: CONSTANTS.BUTTON_SEGMENT_START };
      case "options": {
        if (!state.totalSegments) return { start: 0, end: 0 };
        const segmentLength = CONSTANTS.FULL_CIRCLE_END / state.totalSegments;
        // Fixed segment at top position - we'll rotate this instead of redrawing
        return {
          start: CONSTANTS.OPTIONS_SEGMENT_START,
          end: CONSTANTS.OPTIONS_SEGMENT_START + segmentLength,
          oppositeStart: CONSTANTS.OPTIONS_SEGMENT_START + 50, // 50% = 180 degrees offset
          oppositeEnd: CONSTANTS.OPTIONS_SEGMENT_START + 50 + segmentLength,
        };
      }
      case "boolean":
        return state.isActive ? { start, end } : { start, end: start };
      default: {
        const normalizedValue = Math.max(0, Math.min(1, state.value ?? 0));
        return { start, end: start + normalizedValue * (end - start) };
      }
    }
  }

  // The arc changes when its inputs do (Vue's watch on the computed arc).
  function drawArc(arc, state) {
    if (type === "button" && state.isActive) {
      gsap.set(value, { drawSVG: `${arc.start}% ${arc.end}%` });
      if (!reducedMotion.matches) {
        gsap.to(value, {
          rotation: 360,
          transformOrigin: "50% 50%",
          duration: CONSTANTS.BUTTON_ROTATION_DURATION,
          ease: "none",
          repeat: -1,
        });
      }
      return;
    }
    // Kill any existing rotation for button type
    if (type === "button") {
      gsap.killTweensOf(value);
      gsap.set(value, { rotation: 0 });
    }
    if (type === "options") {
      // For options, don't animate the drawSVG - just set it once
      gsap.set(value, { drawSVG: `${arc.start}% ${arc.end}%` });
      gsap.set(opposite, { drawSVG: `${arc.oppositeStart}% ${arc.oppositeEnd}%` });
    } else {
      gsap.to(value, {
        drawSVG: `${arc.start}% ${arc.end}%`,
        duration: duration(CONSTANTS.VALUE_ANIMATION_DURATION),
        ease: "power2.out",
      });
    }
  }

  // Options: continuous clockwise movement, even across the wrap from last to first.
  let previousSegment = 0;
  let cumulativeRotation = 0;
  function rotateTo(currentSegment, totalSegments) {
    const segmentAngle = 360 / totalSegments;
    if (previousSegment === totalSegments - 1 && currentSegment === 0) {
      // Continue forward instead of jumping back
      cumulativeRotation += segmentAngle;
    } else if (previousSegment === 0 && currentSegment === totalSegments - 1) {
      // Going backwards (from first to last) - subtract full rotation
      cumulativeRotation -= segmentAngle;
    } else {
      cumulativeRotation += (currentSegment - previousSegment) * segmentAngle;
    }
    gsap.to([value, opposite], {
      rotation: cumulativeRotation,
      transformOrigin: "50% 50%",
      duration: duration(CONSTANTS.VALUE_ANIMATION_DURATION),
      ease: "power2.out",
    });
    previousSegment = currentSegment;
  }

  let lastKey = null;
  let lastSegment = null;
  return function update(state) {
    root.style.color = state.color;
    const arc = valueArc(state);
    const key = JSON.stringify(arc) + (type === "button" ? String(state.isActive) : "");
    if (key !== lastKey) {
      lastKey = key;
      drawArc(arc, state);
    }
    if (type === "options" && state.totalSegments && state.activeSegment !== lastSegment) {
      lastSegment = state.activeSegment;
      rotateTo(state.activeSegment ?? 0, state.totalSegments);
    }
  };
}

function RingKnob(host, config) {
  const props = {
    min: 0,
    max: 100,
    step: 1,
    sensitivity: 0.05,
    tapThreshold: 5,
    themeColor: "hsla(158, 100%, 53%, 1)",
    formatValue: (v) => v.toString(),
    ...config,
  };
  // The state the gesture reads and writes; options by their values.
  const knob = { ...props, options: (props.options ?? []).map((option) => option.value) };

  const wrapper = document.createElement("div");
  wrapper.className = "ring-knob";
  wrapper.dataset.type = props.type;
  wrapper.innerHTML = `<div class="ring-knob__face"></div><label class="ring-knob__label"></label>`;
  wrapper.querySelector(".ring-knob__label").textContent = props.label;
  const face = wrapper.querySelector(".ring-knob__face");
  host.append(wrapper);
  const circles = KnobCircles(face, props.type);

  // The centre of each knob type (RangeKnob, BooleanKnob, OptionsKnob, ButtonKnob).
  const parts = {};
  if (props.type === "range") {
    face.insertAdjacentHTML("beforeend", `<span class="ring-knob__number"></span><span class="ring-knob__unit"></span>`);
    parts.number = face.querySelector(".ring-knob__number");
    parts.unit = face.querySelector(".ring-knob__unit");
  } else if (props.type === "boolean") {
    face.insertAdjacentHTML("beforeend", `<div class="ring-knob__ball"></div><span class="ring-knob__icon"></span>`);
    parts.ball = face.querySelector(".ring-knob__ball");
    parts.icon = face.querySelector(".ring-knob__icon");
    gsap.set(parts.ball, { x: 0, y: 0, xPercent: -50, yPercent: -50 });
  } else if (props.type === "options") {
    face.insertAdjacentHTML("beforeend", `<span class="ring-knob__option"></span>`);
    parts.option = face.querySelector(".ring-knob__option");
  } else {
    face.insertAdjacentHTML("beforeend", `<div class="ring-knob__button-icon"><span></span></div>`);
    parts.buttonIcon = face.querySelector(".ring-knob__button-icon");
  }

  let lastBall = null;
  function render() {
    const model = knob.value;
    wrapper.dataset.value = String(model);
    if (props.type === "range") {
      const formatted = String(props.formatValue(model));
      // Extract numeric and unit parts from formatted value
      const match = formatted.match(/^([+-]?(?:\d+\.?\d*|\.\d+))/);
      let numericPart = formatted;
      if (match) {
        const num = parseFloat(match[1]);
        // For decimal numbers, show up to 2 decimal places if needed
        numericPart = num % 1 === 0 ? num.toFixed(0) : num.toFixed(2);
      }
      const unitMatch = formatted.match(/^[+-]?(?:\d+\.?\d*|\.\d+)([A-Za-z%°]+.*)$/);
      parts.number.textContent = numericPart;
      parts.unit.textContent = unitMatch ? unitMatch[1].trim() : "";
      face.style.color = props.themeColor;
      circles({ value: (model - props.min) / (props.max - props.min), color: props.themeColor });
    } else if (props.type === "boolean") {
      // Red when off
      const color = model ? props.themeColor : "hsla(0, 84%, 60%, 1)";
      parts.ball.style.backgroundColor = color;
      parts.icon.innerHTML = model ? props.iconTrue : props.iconFalse;
      parts.icon.style.color = model ? "black" : color;
      if (lastBall !== model) {
        lastBall = model;
        gsap.to(parts.ball, { scale: model ? 1.2 : 0.2, duration: duration(0.6), ease: "elastic.out(1, 0.3)" });
      }
      circles({ isActive: model, color });
    } else if (props.type === "options") {
      const index = knob.options.indexOf(model);
      const option = props.options[index] ?? props.options[0];
      const color = option.color || props.themeColor;
      parts.option.textContent = option.label;
      parts.option.style.color = color;
      circles({ totalSegments: props.options.length, activeSegment: index, color });
    } else {
      const color = model ? props.activeColor : props.readyColor;
      parts.buttonIcon.style.color = color;
      parts.buttonIcon.firstElementChild.innerHTML = model ? props.iconActive : props.icon;
      circles({ isActive: model, color });
    }
  }

  function setValue(next) {
    if (next === knob.value) return;
    knob.value = next;
    render();
  }

  // Scale up while held; elastic back on release.
  function setHeld(held) {
    gsap.to(wrapper, { scale: held ? 1.15 : 1, duration: duration(0.6), ease: "elastic.out(1, 0.3)" });
  }

  // The 2025 knob buzzed on each step; the pulse it ran alongside is kept, the vibration is not.
  let lastHapticTrigger = 0;
  function triggerSmartHaptic() {
    const now = Date.now();
    if (now - lastHapticTrigger < 50) return;
    lastHapticTrigger = now;
    if (!reducedMotion.matches) {
      gsap.to(wrapper, { scale: 1, duration: 0.15, yoyo: true, repeat: 1, ease: "power2.inOut" });
    }
  }

  KnobGesture(wrapper, knob, setValue, { year: 2025, onHold: setHeld, onStep: triggerSmartHaptic });
  render();
}

// ═══ September 2026 · the Knob and its faces ═════════════════════════════════

// Display helpers (displayValue.ts and LabKnob.vue).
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

/** The state every face paints from: LabKnob's faceProps. */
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

// ─── Direction B · Chicken Head ──────────────────────────────────────────────
// A jazz-club amp knob: a printed skirt with a tick scale and a tapered pointer cut from the tone's
// stock. The value reads against the scale, like hardware; the number sits in the open gap at the
// bottom. Options print their names round the skirt; Boolean prints OFF/ON.

const SWEEP_START = -135;

function chickenStops(s) {
  if (s.role === "boolean") return [{ angle: -50, label: "OFF" }, { angle: 50, label: "ON" }];
  if (s.role === "options") {
    const count = s.optionLabels.length;
    return s.optionLabels.map((label, index) => ({
      angle: count <= 1 ? 0 : SWEEP_START + (index * 270) / (count - 1),
      label: label.slice(0, 3),
    }));
  }
  return Array.from({ length: 11 }, (_, index) => ({ angle: SWEEP_START + index * 27, label: index % 5 === 0 ? String(index) : "" }));
}

function ChickenHeadFace(host) {
  host.innerHTML = `
    <svg class="chicken knob__paint" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="chicken__skirt" cx="50" cy="50" r="48" />
      <g class="chicken__ticks"></g>
      <circle class="chicken__cap-shadow" cx="51.5" cy="53" r="25" />
      <circle class="chicken__cap" cx="50" cy="50" r="25" />
      <g class="chicken__pointer"><path d="M50 8 L57 44 Q50 56 43 44 Z" /><circle cx="50" cy="50" r="9" /></g>
    </svg>`;
  const root = host.firstElementChild;
  const tickGroup = root.querySelector(".chicken__ticks");
  const pointer = root.querySelector(".chicken__pointer");
  let ticks = null;
  let valueText = null;

  // The role and the option labels never change on a knob, so the scale is printed once.
  function printScale(s) {
    ticks = chickenStops(s).map((stop) => {
      const inner = polarToCartesian(50, 50, 41, stop.angle);
      const outer = polarToCartesian(50, 50, 47, stop.angle);
      const at = polarToCartesian(50, 50, s.role === "range" ? 35 : 36, stop.angle);
      const group = svg("g");
      const line = svg("line", { class: "chicken__tick", x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y });
      group.append(line);
      let print = null;
      if (stop.label && s.role !== "range") {
        print = svg("text", { class: "chicken__print", x: at.x, y: at.y });
        print.textContent = stop.label;
        group.append(print);
      }
      tickGroup.append(group);
      return { ...stop, line, print };
    });
    if (s.role === "range") {
      valueText = svg("text", { class: "chicken__value", x: 50, y: 93 });
      root.append(valueText);
    }
  }

  return (s) => {
    if (!ticks) printScale(s);
    root.setAttribute("class", `chicken knob__paint chicken--${s.tone} chicken--${s.role}`);
    ticks.forEach((tick, index) => {
      const selected =
        s.role === "options" ? index === s.optionIndex : s.role === "boolean" ? (index === 1) === s.active : false;
      tick.line.classList.toggle("chicken__tick--on", selected);
      tick.print?.classList.toggle("chicken__print--on", selected);
    });
    let pointerAngle;
    if (s.role === "boolean") pointerAngle = s.active ? 50 : -50;
    else if (s.role === "options") pointerAngle = ticks[s.optionIndex]?.angle ?? 0;
    else pointerAngle = SWEEP_START + Math.max(0, Math.min(1, s.value)) * 270;
    pointer.style.rotate = `${pointerAngle}deg`;
    if (valueText) valueText.textContent = `${s.display}${s.unit}`;
  };
}

// ─── Direction A, second round · Knurled Dial ────────────────────────────────
// A machined control: a knurled grip ring that visibly turns with the value, around a brushed Ink cap
// with an engraved index. Brass Knobs get a Brass grip — the metal you actually hold. The readout sits
// engraved in the cap.

const KNURLS = 44;

function KnurledDialFace(host) {
  host.innerHTML = `
    <span class="dial knob__paint" aria-hidden="true">
      <svg class="dial__svg" viewBox="0 0 100 100">
        <g class="dial__grip"><circle class="dial__ring" cx="50" cy="50" r="46" /></g>
      </svg>
      <span class="dial__readout"><span class="dial__value"></span><span class="dial__unit"></span></span>
    </span>`;
  const dial = host.firstElementChild;
  const grip = dial.querySelector(".dial__grip");
  const value = dial.querySelector(".dial__value");
  const unit = dial.querySelector(".dial__unit");
  for (let index = 0; index < KNURLS; index += 1) {
    const knurl = (index * 360) / KNURLS;
    grip.append(svg("line", { class: "dial__knurl", x1: 50, y1: 5.5, x2: 50, y2: 12.5, transform: `rotate(${knurl} 50 50)` }));
  }
  grip.append(
    svg("circle", { class: "dial__cap", cx: 50, cy: 50, r: 35 }),
    svg("rect", { class: "dial__index", x: 48, y: 17, width: 4, height: 12, rx: 1 }),
  );

  return (s) => {
    let angle;
    if (s.role === "boolean") angle = s.active ? 45 : -45;
    else if (s.role === "options") {
      const count = s.optionLabels.length;
      angle = count <= 1 ? 0 : -135 + (s.optionIndex * 270) / (count - 1);
    } else angle = -135 + Math.max(0, Math.min(1, s.value)) * 270;

    let readout;
    if (s.role === "range") readout = s.display;
    else if (s.role === "boolean") readout = s.active ? "ON" : "OFF";
    else readout = s.optionLabels[s.optionIndex]?.slice(0, 4) ?? "";

    dial.className = `dial knob__paint dial--${s.tone} dial--${s.role}${s.active ? " dial--on" : ""}`;
    grip.style.rotate = `${angle}deg`;
    value.textContent = readout;
    unit.textContent = s.unit;
    unit.hidden = !s.unit;
  };
}

// ─── Direction C, adopted · LED Collar ───────────────────────────────────────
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
    const rect = svg("rect", {
      class: "knob-face__chad",
      x: x - COLLAR_CHAD_SIZE / 2,
      y: y - COLLAR_CHAD_SIZE / 2,
      width: COLLAR_CHAD_SIZE,
      height: COLLAR_CHAD_SIZE,
      rx: 0.6,
      transform: `rotate(${tilt} ${x} ${y})`,
    });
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

const FACES = { pie: PaperPieFace, chicken: ChickenHeadFace, dial: KnurledDialFace, collar: LedCollarFace };

// ─── The knob shell (instrument-control) and its keyboard ────────────────────

function FaceKnob(host, faceKind, config) {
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
  el.dataset.face = faceKind;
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
  const paint = FACES[faceKind](el.querySelector(".knob__face"));

  function render() {
    paint(faceState(knob));
    el.dataset.value = String(knob.value);
    if (knob.type === "boolean") el.setAttribute("aria-pressed", String(knob.value));
    if (knob.type === "options") {
      el.setAttribute("aria-valuenow", String(gesture.optionIndex()));
      el.setAttribute("aria-valuetext", knob.value);
    }
  }
  function setValue(next) {
    if (next === knob.value) return;
    knob.value = next;
    render();
  }

  const gesture = KnobGesture(el, knob, setValue, {
    year: 2026,
    // The hold swell: scale 1.15 on --ease-bounce over 600ms, in CSS.
    onHold: (held) => el.classList.toggle("is-held", held),
  });

  // Keyboard: a boolean button clicks itself (detail 0); options step with the arrows.
  el.addEventListener("click", (e) => {
    if (knob.type === "boolean" && e.detail === 0) gesture.tap();
  });
  el.addEventListener("keydown", (e) => {
    if (knob.type !== "options") return;
    const count = knob.options.length;
    const index = gesture.optionIndex();
    let next;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") next = (index + 1) % count;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") next = (index - 1 + count) % count;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = count - 1;
    else return;
    e.preventDefault();
    setValue(knob.options[next]);
  });
  render();
}

// ═══ The samples: real knobs from each era ═══════════════════════════════════

// June 2025: PatternPlayer.vue's Tempo and Octave, and AutoDebugPanel.vue's blob settings
// (useVisualConfig.ts defaults, the panel's min, max and step).
const fmt = (value) => `${value}`;
const JUNE_PLAYER = [
  { paramName: "Tempo", value: 120, min: 60, max: 180, step: 10, formatValue: fmt },
  { paramName: "Octave", value: 4, min: 3, max: 5, step: 1, formatValue: fmt },
];
const onOff = (value) => (value === 1 ? "ON" : "OFF");
const JUNE_CONFIG = [
  { paramName: "Is Enabled", value: 1, min: 0, max: 1, step: 1, formatValue: onOff },
  { paramName: "Base Size Ratio", value: 0.4, min: 0.1, max: 1, step: 0.05 },
  { paramName: "Opacity", value: 0.4, min: 0, max: 1, step: 0.05 },
  { paramName: "Blur Radius", value: 60, min: 0, max: 100, step: 5 },
  { paramName: "Fade Out Duration", value: 1.5, min: 0.1, max: 5, step: 0.1 },
  { paramName: "Glow Enabled", value: 1, min: 0, max: 1, step: 1, formatValue: onOff },
];

// July 2025: Lucide icons (ISC) as inline SVG.
const icon = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const SPEAKER =
  '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>';
const ICONS = {
  volume2: icon(`${SPEAKER}<path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>`),
  volumeX: icon(`${SPEAKER}<line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>`),
  play: icon('<polygon points="6 3 20 12 6 21 6 3"/>'),
  square: icon('<rect width="18" height="18" x="3" y="3" rx="2"/>'),
};

const JULY = [
  // SequencerControls.vue
  { type: "range", label: "Tempo", value: 120, min: 60, max: 180, formatValue: (v) => `${v}`, themeColor: "hsla(43, 96%, 56%, 1)" },
  // visual-config-metadata.ts, fadeOutDuration
  { type: "range", label: "Fade Out", value: 1.5, min: 0.1, max: 5, step: 0.1, formatValue: (v) => `${v}s` },
  // SequencerPlayback.vue
  { type: "boolean", label: "Sound", value: true, themeColor: "hsla(200, 70%, 50%, 1)", iconTrue: ICONS.volume2, iconFalse: ICONS.volumeX },
  // SequencerProperties.vue, colorOptions
  {
    type: "options",
    label: "Color",
    value: "sunset",
    options: [
      { value: "default", label: "Default", color: "hsla(220, 9%, 46%, 1)" },
      { value: "neon", label: "Neon", color: "hsla(158, 100%, 53%, 1)" },
      { value: "sunset", label: "Sunset", color: "hsla(21, 90%, 48%, 1)" },
      { value: "ocean", label: "Ocean", color: "hsla(217, 91%, 60%, 1)" },
      { value: "purple", label: "Purple", color: "hsla(271, 91%, 65%, 1)" },
      { value: "pink", label: "Pink", color: "hsla(328, 85%, 70%, 1)" },
      { value: "gold", label: "Gold", color: "hsla(43, 96%, 56%, 1)" },
    ],
  },
  // SequencerPlayback.vue, the Play button
  {
    type: "button",
    label: "Play",
    value: false,
    readyColor: "hsla(120, 70%, 50%, 1)",
    activeColor: "hsla(0, 84%, 60%, 1)",
    icon: ICONS.play,
    iconActive: ICONS.square,
  },
];

// September 2026: KnobBench.vue's knobs, the same for every face.
const MODES = ["Ionian", "Dorian", "Phrygian", "Lydian", "Mixolydian", "Aeolian", "Locrian"];
const SHAPES = ["Sine", "Tri", "Saw"];
const BENCH = {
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

for (const config of JUNE_PLAYER) ArcKnob(document.getElementById("june-player"), config);
for (const config of JUNE_CONFIG) ArcKnob(document.getElementById("june-config"), config);
for (const id of ["ring-big", "ring-bar"]) {
  for (const config of JULY) RingKnob(document.getElementById(id), config);
}
for (const host of document.querySelectorAll(".face-row[data-face]")) {
  for (const config of BENCH[host.dataset.set]) FaceKnob(host, host.dataset.face, config);
}
