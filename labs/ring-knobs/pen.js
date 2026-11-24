// Ring knobs with GSAP DrawSVG. EmotiTone, July 2025.
// KnobCircles.vue draws every knob type on one circle; Knob.vue owns the gesture. Both are ported
// from emotitone-solfrege at 0d2b9157 with their constants unchanged.

gsap.registerPlugin(DrawSVGPlugin);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const SVG_NS = "http://www.w3.org/2000/svg";

// ─── KnobCircles ──────────────────────────────────────────────────────────────

// Constants for easy adjustment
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
  const el = document.createElementNS(SVG_NS, "circle");
  el.setAttribute("cx", "50");
  el.setAttribute("cy", "50");
  el.setAttribute("r", String(r));
  el.setAttribute("fill", "none");
  el.setAttribute("stroke", stroke);
  el.setAttribute("stroke-width", String(width));
  el.setAttribute("stroke-linecap", "round");
  return el;
}

/** One knob face: a background circle and a value circle (plus an opposite one for options). */
function KnobCircles(host, type, { strokeWidth = 8, backgroundStrokeWidth = 2, backgroundOpacity = 0.4 } = {}) {
  const radius = 50 - strokeWidth;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "knob__svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  const background = circle(radius, "currentColor", backgroundStrokeWidth);
  const value = circle(radius, "currentColor", strokeWidth);
  const opposite = type === "options" ? circle(radius, "currentColor", strokeWidth) : null;
  svg.append(background, value, ...(opposite ? [opposite] : []));
  host.prepend(svg);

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
    svg.style.color = state.color;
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

// ─── Knob: the gesture from Knob.vue ─────────────────────────────────────────

function Knob(host, config) {
  const props = {
    min: 0,
    max: 100,
    step: 1,
    sensitivity: 0.05,
    tapThreshold: 5,
    tapDuration: 200,
    themeColor: "hsla(158, 100%, 53%, 1)",
    formatValue: (v) => v.toString(),
    ...config,
  };
  let model = props.value;

  const wrapper = document.createElement("div");
  wrapper.className = "knob";
  wrapper.dataset.type = props.type;
  wrapper.innerHTML = `<div class="knob__face"></div><label class="knob__label"></label>`;
  wrapper.querySelector(".knob__label").textContent = props.label;
  const face = wrapper.querySelector(".knob__face");
  host.append(wrapper);
  const circles = KnobCircles(face, props.type);

  // The centre of each knob type (RangeKnob, BooleanKnob, OptionsKnob, ButtonKnob).
  const parts = {};
  if (props.type === "range") {
    face.insertAdjacentHTML("beforeend", `<span class="knob__number"></span><span class="knob__unit"></span>`);
    parts.number = face.querySelector(".knob__number");
    parts.unit = face.querySelector(".knob__unit");
  } else if (props.type === "boolean") {
    face.insertAdjacentHTML("beforeend", `<div class="knob__ball"></div><span class="knob__icon"></span>`);
    parts.ball = face.querySelector(".knob__ball");
    parts.icon = face.querySelector(".knob__icon");
    gsap.set(parts.ball, { x: 0, y: 0, xPercent: -50, yPercent: -50 });
  } else if (props.type === "options") {
    face.insertAdjacentHTML("beforeend", `<span class="knob__option"></span>`);
    parts.option = face.querySelector(".knob__option");
  } else {
    face.insertAdjacentHTML("beforeend", `<div class="knob__button-icon"><span></span></div>`);
    parts.buttonIcon = face.querySelector(".knob__button-icon");
  }

  const optionIndex = () => props.options.findIndex((o) => o.value === model);
  let lastBall = null;

  function render() {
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
      const index = optionIndex();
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
    if (next === model) return;
    model = next;
    render();
  }

  // Enhanced interaction state with better gesture recognition
  const interaction = {
    isDragging: false,
    isHeld: false,
    gestureState: "idle", // idle | potential_tap | confirmed_drag | gesture_ended
    pointerId: null,
    pointerType: "mouse",
    start: { y: 0, x: 0, value: 0, time: 0 },
    current: { y: 0, x: 0, totalMovement: 0, velocity: 0, lastMoveTime: 0 },
    valueAccumulator: 0,
    optionAccumulator: 0,
    lastHapticTrigger: 0,
    lastOptionChange: 0,
    movementBuffer: [],
  };

  // Scale up while held; elastic back on release.
  function setHeld(held) {
    interaction.isHeld = held;
    gsap.to(wrapper, { scale: held ? 1.15 : 1, duration: duration(0.6), ease: "elastic.out(1, 0.3)" });
  }

  // The 2025 knob buzzed on each step; the pulse it ran alongside is kept, the vibration is not.
  function triggerSmartHaptic() {
    const now = Date.now();
    if (now - interaction.lastHapticTrigger >= 50) {
      interaction.lastHapticTrigger = now;
      if (!reducedMotion.matches) {
        gsap.to(wrapper, { scale: 1, duration: 0.15, yoyo: true, repeat: 1, ease: "power2.inOut" });
      }
    }
  }

  function handleStart(e) {
    if (interaction.pointerId !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    const now = Date.now();
    interaction.gestureState = "potential_tap";
    interaction.isDragging = false;
    interaction.pointerId = e.pointerId;
    interaction.pointerType = e.pointerType;
    interaction.valueAccumulator = 0;
    interaction.optionAccumulator = 0;
    interaction.lastOptionChange = 0;
    interaction.movementBuffer = [];
    interaction.start = { y: e.clientY, x: e.clientX, value: model, time: now };
    interaction.current = { y: e.clientY, x: e.clientX, totalMovement: 0, velocity: 0, lastMoveTime: now };
    setHeld(true);
    document.addEventListener("pointermove", handleMove, { passive: false });
    document.addEventListener("pointerup", handleEnd);
    document.addEventListener("pointercancel", handleEnd);
  }

  function handleMove(e) {
    if (e.pointerId !== interaction.pointerId) return;
    e.preventDefault();
    const now = Date.now();
    const deltaY = interaction.current.y - e.clientY;
    interaction.current.y = e.clientY;
    interaction.current.x = e.clientX;
    interaction.current.totalMovement = Math.hypot(e.clientY - interaction.start.y, e.clientX - interaction.start.x);

    // Movement buffer for velocity calculation
    interaction.movementBuffer.push({ y: e.clientY, time: now });
    if (interaction.movementBuffer.length > 5) interaction.movementBuffer.shift();
    if (interaction.movementBuffer.length >= 2) {
      const recent = interaction.movementBuffer[interaction.movementBuffer.length - 1];
      const previous = interaction.movementBuffer[interaction.movementBuffer.length - 2];
      const timeDelta = recent.time - previous.time;
      if (timeDelta > 0) interaction.current.velocity = (previous.y - recent.y) / timeDelta;
    }

    if (interaction.gestureState === "potential_tap" && interaction.current.totalMovement > props.tapThreshold) {
      interaction.gestureState = "confirmed_drag";
      interaction.isDragging = true;
    }
    if (interaction.gestureState !== "confirmed_drag") return;
    interaction.current.lastMoveTime = now;

    if (props.type === "range") handleRangeMovement(deltaY);
    else if (props.type === "boolean") handleBooleanMovement(deltaY);
    else if (props.type === "options") handleOptionsMovement(deltaY);
  }

  function handleRangeMovement(deltaY) {
    const range = props.max - props.min;
    // Much more conservative base sensitivity
    let sensitivity = props.sensitivity * 0.25;
    if (range < 1) sensitivity *= 0.4; // Even more precise for small ranges
    else if (range > 100) sensitivity *= 1.2; // Less aggressive for large ranges
    // Reduced velocity-based acceleration (optional and subtle)
    const velocityFactor = Math.min(Math.abs(interaction.current.velocity) * 0.02, 0.3);
    const finalSensitivity = sensitivity * (1 + velocityFactor);
    const rawChange = deltaY * finalSensitivity * range * 0.4;
    interaction.valueAccumulator += rawChange;

    // Higher threshold for changes to require more deliberate movement
    const changeThreshold = props.step * 0.6;
    if (Math.abs(interaction.valueAccumulator) >= changeThreshold) {
      let newValue = model + interaction.valueAccumulator;
      newValue = Math.max(props.min, Math.min(props.max, newValue));
      if (props.step > 0) newValue = Math.round(newValue / props.step) * props.step;
      if (newValue !== model) {
        setValue(newValue);
        triggerSmartHaptic();
        interaction.valueAccumulator = 0;
      }
    }
  }

  function handleBooleanMovement(deltaY) {
    const TOGGLE_THRESHOLD = 15;
    if (Math.abs(deltaY) >= TOGGLE_THRESHOLD) {
      const newValue = deltaY > 0;
      if (newValue !== model) {
        setValue(newValue);
        triggerSmartHaptic();
      }
    }
  }

  function handleOptionsMovement(deltaY) {
    const CYCLE_THRESHOLD = 15; // Threshold for one option change
    const MIN_CYCLE_INTERVAL = 100; // Minimum time between option changes
    interaction.optionAccumulator += deltaY;
    if (Math.abs(interaction.optionAccumulator) >= CYCLE_THRESHOLD) {
      const now = Date.now();
      if (now - interaction.lastOptionChange < MIN_CYCLE_INTERVAL) return;
      const direction = interaction.optionAccumulator > 0 ? 1 : -1;
      const steps = Math.floor(Math.abs(interaction.optionAccumulator) / CYCLE_THRESHOLD);
      const count = props.options.length;
      const nextIndex = (optionIndex() + direction * steps + count) % count;
      const nextValue = props.options[nextIndex].value;
      if (nextValue !== model) {
        setValue(nextValue);
        triggerSmartHaptic();
        interaction.lastOptionChange = now;
        interaction.optionAccumulator = 0;
      }
    }
  }

  function handleEnd(e) {
    if (e.pointerId !== interaction.pointerId) return;
    const heldFor = Date.now() - interaction.start.time;
    // A tap: no drag, and quick on touch. A mouse click of any length counts, as the original's click handler did.
    const wasTap =
      e.type === "pointerup" &&
      interaction.gestureState === "potential_tap" &&
      interaction.current.totalMovement <= props.tapThreshold &&
      (interaction.pointerType === "mouse" || heldFor < props.tapDuration);
    interaction.gestureState = "gesture_ended";
    interaction.isDragging = false;
    interaction.pointerId = null;
    interaction.valueAccumulator = 0;
    interaction.optionAccumulator = 0;
    interaction.movementBuffer = [];
    setHeld(false);
    document.removeEventListener("pointermove", handleMove);
    document.removeEventListener("pointerup", handleEnd);
    document.removeEventListener("pointercancel", handleEnd);
    if (wasTap) handleTap();
    setTimeout(() => {
      interaction.gestureState = "idle";
    }, 50);
  }

  function handleTap() {
    if (props.type === "boolean" || props.type === "button") setValue(!model);
    else if (props.type === "options") {
      const nextIndex = (optionIndex() + 1) % props.options.length;
      setValue(props.options[nextIndex].value);
    }
  }

  wrapper.addEventListener("pointerdown", handleStart);
  render();
}

// ─── The samples: real knobs from the 2025 app ───────────────────────────────

const icon = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const SPEAKER =
  '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>';
const ICONS = {
  volume2: icon(`${SPEAKER}<path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>`),
  volumeX: icon(`${SPEAKER}<line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>`),
  play: icon('<polygon points="6 3 20 12 6 21 6 3"/>'),
  square: icon('<rect width="18" height="18" x="3" y="3" rx="2"/>'),
};

const SAMPLES = [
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

for (const id of ["knobs-big", "knobs-bar"]) {
  const host = document.getElementById(id);
  for (const sample of SAMPLES) Knob(host, sample);
}
