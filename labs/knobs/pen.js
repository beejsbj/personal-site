// Knobs (EmotiTone): the ring knob from 2025 and the two editions of the 2026 Knob, Digital Arc and
// Analog Ring. Each era keeps its own gesture code, timings and vibration. The two 2026 editions share
// one Knob, as they do in the app; only the face differs.

gsap.registerPlugin(DrawSVGPlugin);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const SVG_NS = "http://www.w3.org/2000/svg";

function svg(name, attributes = {}) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  return el;
}

// added for this pen: GSAP durations drop to zero under reduced motion
const duration = (seconds) => (reducedMotion.matches ? 0 : seconds);

// ═══ Haptics (both eras) ═════════════════════════════════════════════════════
// Vibration patterns by intensity. A no-op where navigator.vibrate is missing (iOS Safari, desktop).

function triggerHapticFeedback(intensity = "lighter") {
  // Check if the device supports basic vibration
  if ("vibrate" in navigator) {
    // Different vibration patterns for different intensities
    const patterns = {
      lighter: [10],
      light: [50],
      medium: [70],
      heavy: [100],
      string: [20, 10, 20, 10],
    };
    try {
      navigator.vibrate(patterns[intensity]);
    } catch {
      // Some embedded browsers expose the API but throw when it is invoked.
    }
  }
  // For devices with more advanced haptic feedback
  if (window.hapticFeedback) {
    try {
      window.hapticFeedback.impact(intensity);
    } catch {
      // vibration fallback above
    }
  }
}

/** Haptic feedback for UI interactions: one 10ms tick. */
const triggerUIHaptic = () => triggerHapticFeedback("lighter");

// ═══ Ring knobs, 2025 ════════════════════════════════════════════════════════
// One SVG circle draws every knob type; the gesture lives in the knob wrapper.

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

function circle(r, width) {
  return svg("circle", { cx: 50, cy: 50, r, fill: "none", stroke: "currentColor", "stroke-width": width, "stroke-linecap": "round" });
}

/** KnobCircles: a background circle and a value circle (plus an opposite one for options). */
function KnobCircles(host, type, { strokeWidth = 8, backgroundStrokeWidth = 2, backgroundOpacity = 0.4 } = {}) {
  const radius = 50 - strokeWidth;
  const root = svg("svg", { class: "ring-knob__svg", viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid meet" });
  const background = circle(radius, backgroundStrokeWidth);
  const value = circle(radius, strokeWidth);
  const opposite = type === "options" ? circle(radius, strokeWidth) : null;
  root.append(background, value, ...(opposite ? [opposite] : []));
  host.prepend(root);

  // Background arc configuration
  const backgroundArc =
    type === "options" || type === "button"
      ? { start: CONSTANTS.FULL_CIRCLE_START, end: CONSTANTS.FULL_CIRCLE_END }
      : { start: CONSTANTS.PARTIAL_ARC_START, end: CONSTANTS.PARTIAL_ARC_END };
  gsap.set(background, { drawSVG: `${backgroundArc.start}% ${backgroundArc.end}%`, opacity: backgroundOpacity });

  // Value arc configuration
  function valueArc(state) {
    const { start, end } = backgroundArc;
    switch (type) {
      case "button":
        return state.isActive
          ? { start: CONSTANTS.BUTTON_SEGMENT_START, end: CONSTANTS.BUTTON_SEGMENT_START + CONSTANTS.BUTTON_SEGMENT_SIZE }
          : { start: CONSTANTS.BUTTON_SEGMENT_START, end: CONSTANTS.BUTTON_SEGMENT_START };
      case "options": {
        if (!state.totalSegments) return { start: 0, end: 0 };
        const segmentLength = CONSTANTS.FULL_CIRCLE_END / (state.totalSegments <= 2 ? 3 : state.totalSegments);
        // Fixed segment at top position - we'll rotate this instead of redrawing
        return {
          start: CONSTANTS.OPTIONS_SEGMENT_START - segmentLength / 2,
          end: CONSTANTS.OPTIONS_SEGMENT_START + segmentLength / 2,
          // Add opposite segment
          oppositeStart: CONSTANTS.OPTIONS_SEGMENT_START + 50 - segmentLength / 2, // 50% = 180 degrees offset
          oppositeEnd: CONSTANTS.OPTIONS_SEGMENT_START + 50 + segmentLength / 2,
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

  // Animate value arc changes
  function drawArc(arc, state) {
    // Special handling for button type infinite rotation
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
      // For options type, don't animate the drawSVG - just set it once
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

  // Animate options rotation with continuous clockwise movement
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

  // Redraw only when the arc's inputs change, and rotate only when the option does.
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
    tapDuration: 200,
    themeColor: "hsla(158, 100%, 53%, 1)",
    readyColor: "hsla(120, 70%, 50%, 1)",
    activeColor: "hsla(0, 84%, 60%, 1)",
    formatValue: (value) => value.toString(),
    ...config,
  };
  const knobType = props.type;
  // The value the knob shows; a button's value is whether it is active.
  let actualValue = props.value;

  const wrapper = document.createElement("div");
  wrapper.className = "ring-knob";
  wrapper.dataset.type = knobType;
  wrapper.innerHTML = `<div class="ring-knob__face"></div><label class="ring-knob__label"></label>`;
  wrapper.querySelector(".ring-knob__label").textContent = props.label;
  const face = wrapper.querySelector(".ring-knob__face");
  host.append(wrapper);
  const circles = KnobCircles(face, knobType);

  // The centre of each knob type (range, boolean, options, button).
  const parts = {};
  if (knobType === "range") {
    face.insertAdjacentHTML("beforeend", `<span class="ring-knob__number"></span><span class="ring-knob__unit"></span>`);
    parts.number = face.querySelector(".ring-knob__number");
    parts.unit = face.querySelector(".ring-knob__unit");
  } else if (knobType === "boolean") {
    face.insertAdjacentHTML("beforeend", `<div class="ring-knob__ball"></div><span class="ring-knob__icon"></span>`);
    parts.ball = face.querySelector(".ring-knob__ball");
    parts.icon = face.querySelector(".ring-knob__icon");
    gsap.set(parts.ball, { xPercent: -50, yPercent: -50 });
  } else if (knobType === "options") {
    face.insertAdjacentHTML("beforeend", `<span class="ring-knob__option"></span>`);
    parts.option = face.querySelector(".ring-knob__option");
  } else {
    face.insertAdjacentHTML("beforeend", `<div class="ring-knob__button-icon"><span></span></div>`);
    parts.buttonIcon = face.querySelector(".ring-knob__button-icon");
  }

  const getCurrentOptionIndex = () => (props.options ?? []).findIndex((option) => option.value === actualValue);

  let lastBall = null;
  function render() {
    wrapper.dataset.value = String(actualValue);
    if (knobType === "range") {
      const formatted = String(props.formatValue(actualValue));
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
      circles({ value: (actualValue - props.min) / (props.max - props.min), color: props.themeColor });
    } else if (knobType === "boolean") {
      // Red color when OFF
      const color = actualValue ? props.themeColor : "hsla(0, 84%, 60%, 1)";
      parts.ball.style.backgroundColor = color;
      parts.icon.innerHTML = (actualValue ? props.iconTrue : props.iconFalse) ?? "";
      parts.icon.style.color = actualValue ? "black" : color;
      if (lastBall !== actualValue) {
        lastBall = actualValue;
        gsap.to(parts.ball, { scale: actualValue ? 1.2 : 0.2, duration: duration(0.6), ease: "elastic.out(1, 0.3)" });
      }
      circles({ isActive: actualValue, color });
    } else if (knobType === "options") {
      const index = getCurrentOptionIndex();
      const option = props.options[index] ?? props.options[0];
      const color = option.color || props.themeColor;
      parts.option.textContent = option.label;
      parts.option.style.color = color;
      circles({ totalSegments: props.options.length, activeSegment: index, color });
    } else {
      const color = actualValue ? props.activeColor : props.readyColor;
      parts.buttonIcon.style.color = color;
      parts.buttonIcon.firstElementChild.innerHTML = actualValue ? props.iconActive : props.icon;
      circles({ isActive: actualValue, color });
    }
  }

  // The parent's v-model: an update lands, and the knob redraws.
  function handleValueUpdate(newValue) {
    if (newValue === actualValue) return;
    actualValue = newValue;
    render();
  }

  // Enhanced interaction state with better gesture recognition
  const interaction = {
    isDragging: false,
    isHeld: false,
    gestureState: "idle", // idle | potential_tap | confirmed_drag | gesture_ended
    start: { y: 0, x: 0, value: 0, time: 0, optionIndex: 0 },
    current: { y: 0, x: 0, totalMovement: 0, velocity: 0, lastMoveTime: 0 },
    // Accumulator for smooth value changes
    valueAccumulator: 0,
    optionAccumulator: 0, // Accumulator for options movement
    lastHapticTrigger: 0,
    lastOptionChange: 0, // Separate tracker for options debouncing
    // Movement buffer for velocity calculation
    movementBuffer: [],
  };
  // added for this pen: a mouse click that ends a drag is not a tap
  let clickFollowsDrag = false;

  // Scale up while held; elastic back on release.
  function setHeld(held) {
    if (interaction.isHeld === held) return;
    interaction.isHeld = held;
    gsap.to(wrapper, { scale: held ? 1.15 : 1, duration: duration(0.6), ease: "elastic.out(1, 0.3)" });
  }

  // Enhanced gesture detection and interaction
  function handleStart(e) {
    e.preventDefault();
    e.stopPropagation();

    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const now = Date.now();

    // Reset interaction state
    interaction.gestureState = "potential_tap";
    interaction.isDragging = false;
    setHeld(true);
    interaction.valueAccumulator = 0;
    interaction.optionAccumulator = 0; // Reset options accumulator
    interaction.lastOptionChange = 0; // Reset options debounce
    interaction.movementBuffer = [];
    clickFollowsDrag = false;

    // Store initial state
    interaction.start = { y: clientY, x: clientX, value: actualValue, time: now, optionIndex: getCurrentOptionIndex() };
    interaction.current = { y: clientY, x: clientX, totalMovement: 0, velocity: 0, lastMoveTime: now };

    // Add global event listeners
    if ("touches" in e) {
      document.addEventListener("touchmove", handleMove, { passive: false });
      document.addEventListener("touchend", handleEnd);
      document.addEventListener("touchcancel", handleEnd);
    } else {
      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleEnd);
    }

    triggerUIHaptic();
  }

  function handleMove(event) {
    if (!interaction.isHeld) return;
    event.preventDefault();
    event.stopPropagation();

    const clientY = "touches" in event ? event.touches[0].clientY : event.clientY;
    const clientX = "touches" in event ? event.touches[0].clientX : event.clientX;
    const now = Date.now();

    // Update current position
    const deltaY = interaction.current.y - clientY;
    interaction.current.y = clientY;
    interaction.current.x = clientX;

    // Calculate total movement from start
    const totalMovement = Math.sqrt(
      Math.pow(clientY - interaction.start.y, 2) + Math.pow(clientX - interaction.start.x, 2),
    );
    interaction.current.totalMovement = totalMovement;

    // Update movement buffer for velocity calculation
    interaction.movementBuffer.push({ y: clientY, time: now });
    if (interaction.movementBuffer.length > 5) interaction.movementBuffer.shift();

    // Calculate velocity
    if (interaction.movementBuffer.length >= 2) {
      const recent = interaction.movementBuffer[interaction.movementBuffer.length - 1];
      const previous = interaction.movementBuffer[interaction.movementBuffer.length - 2];
      const timeDelta = recent.time - previous.time;
      if (timeDelta > 0) interaction.current.velocity = (previous.y - recent.y) / timeDelta;
    }

    // Gesture state machine
    if (interaction.gestureState === "potential_tap" && totalMovement > props.tapThreshold) {
      interaction.gestureState = "confirmed_drag";
      interaction.isDragging = true;
    }

    // Only process movement if we're in confirmed drag state
    if (interaction.gestureState !== "confirmed_drag") return;

    interaction.current.lastMoveTime = now;

    if (knobType === "range") handleRangeMovement(deltaY);
    else if (knobType === "boolean") handleBooleanMovement(deltaY);
    else if (knobType === "options" && props.options?.length) handleOptionsMovement(deltaY);
  }

  function handleRangeMovement(deltaY) {
    // Enhanced range movement with controlled sensitivity
    const range = props.max - props.min;

    // Much more conservative base sensitivity
    let sensitivity = props.sensitivity * 0.25; // Reduce base sensitivity significantly

    // More conservative dynamic scaling based on range
    if (range < 1) sensitivity *= 0.4; // Even more precise for small ranges
    else if (range > 100) sensitivity *= 1.2; // Less aggressive for large ranges

    // Reduced velocity-based acceleration (optional and subtle)
    const velocityFactor = Math.min(Math.abs(interaction.current.velocity) * 0.02, 0.3);
    const finalSensitivity = sensitivity * (1 + velocityFactor);

    // Calculate raw change with reduced multiplier
    const rawChange = deltaY * finalSensitivity * range * 0.4; // Additional reduction

    // Add to accumulator for smoother transitions
    interaction.valueAccumulator += rawChange;

    // Higher threshold for changes to require more deliberate movement
    const changeThreshold = props.step * 0.6;
    if (Math.abs(interaction.valueAccumulator) >= changeThreshold) {
      let newValue = actualValue + interaction.valueAccumulator;

      // Clamp to bounds
      newValue = Math.max(props.min, Math.min(props.max, newValue));

      // Apply step quantization - ensure we land on valid step values
      if (props.step > 0) {
        const stepsFromMin = Math.round((newValue - props.min) / props.step);
        newValue = props.min + stepsFromMin * props.step;
        // Ensure we stay within bounds after step adjustment
        newValue = Math.max(props.min, Math.min(props.max, newValue));
      }

      // Only update if value actually changed
      if (newValue !== actualValue) {
        handleValueUpdate(newValue);
        triggerSmartHaptic();
        interaction.valueAccumulator = 0; // Reset accumulator
      }
    }
  }

  function handleBooleanMovement(deltaY) {
    // Enhanced boolean toggle with higher threshold for deliberate action
    const TOGGLE_THRESHOLD = 15;

    if (Math.abs(deltaY) >= TOGGLE_THRESHOLD) {
      const newValue = deltaY > 0; // Down = true, up = false

      if (newValue !== actualValue) {
        handleValueUpdate(newValue);
        triggerSmartHaptic();
      }
    }
  }

  function handleOptionsMovement(deltaY) {
    // Enhanced options cycling with cumulative movement and smooth debouncing
    const CYCLE_THRESHOLD = 15; // Threshold for one option change
    const MIN_CYCLE_INTERVAL = 100; // Minimum time between option changes

    // Add movement to accumulator
    interaction.optionAccumulator += deltaY;

    // Check if we've accumulated enough movement for a change
    if (Math.abs(interaction.optionAccumulator) >= CYCLE_THRESHOLD) {
      const now = Date.now();
      if (now - interaction.lastOptionChange < MIN_CYCLE_INTERVAL) return; // Debounce rapid cycling

      const currentIndex = getCurrentOptionIndex();
      const direction = interaction.optionAccumulator > 0 ? 1 : -1;

      // Calculate how many steps we should take based on accumulated movement
      const steps = Math.floor(Math.abs(interaction.optionAccumulator) / CYCLE_THRESHOLD);

      const count = props.options.length;
      const nextValue = props.options[(currentIndex + direction * steps + count) % count].value;

      if (nextValue !== actualValue) {
        handleValueUpdate(nextValue);
        triggerSmartHaptic();
        interaction.lastOptionChange = now;

        // Reset accumulator after successful change
        interaction.optionAccumulator = 0;
      }
    }
  }

  function handleEnd(event) {
    event.preventDefault();
    event.stopPropagation();

    const touchDuration = Date.now() - interaction.start.time;
    const isTouchEvent = "touches" in event || "changedTouches" in event;

    // Handle tap gesture if we never entered drag state.
    // changed for this pen: only touch taps complete here; a mouse tap completes on click.
    if (
      isTouchEvent &&
      interaction.gestureState === "potential_tap" &&
      touchDuration < props.tapDuration &&
      interaction.current.totalMovement <= props.tapThreshold
    ) {
      handleTap();
    }
    clickFollowsDrag = interaction.isDragging;

    // Clean up state
    interaction.gestureState = "gesture_ended";
    interaction.isDragging = false;
    setHeld(false);
    interaction.valueAccumulator = 0;
    interaction.optionAccumulator = 0;
    interaction.movementBuffer = [];

    // Remove global event listeners
    if (isTouchEvent) {
      document.removeEventListener("touchmove", handleMove);
      document.removeEventListener("touchend", handleEnd);
      document.removeEventListener("touchcancel", handleEnd);
    } else {
      document.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseup", handleEnd);
    }

    // Reset to idle after a brief delay
    setTimeout(() => {
      interaction.gestureState = "idle";
    }, 50);
  }

  function handleClick(e) {
    if (interaction.isDragging) return;
    if (clickFollowsDrag) {
      clickFollowsDrag = false;
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    handleTap();
  }

  function handleTap() {
    if (knobType === "boolean" || knobType === "button") {
      handleValueUpdate(!actualValue);
      triggerUIHaptic();
    } else if (knobType === "options" && props.options) {
      const nextIndex = (getCurrentOptionIndex() + 1) % props.options.length;
      handleValueUpdate(props.options[nextIndex].value);
      triggerUIHaptic();
    }
  }

  // Smart haptic feedback with throttling, and a scale pulse with each tick.
  function triggerSmartHaptic() {
    const now = Date.now();
    const MIN_HAPTIC_INTERVAL = 50; // Minimum time between haptic triggers

    if (now - interaction.lastHapticTrigger >= MIN_HAPTIC_INTERVAL) {
      triggerUIHaptic();
      interaction.lastHapticTrigger = now;
      if (!reducedMotion.matches) {
        gsap.to(wrapper, { scale: 1, duration: 0.15, yoyo: true, repeat: 1, ease: "power2.inOut" });
      }
    }
  }

  wrapper.addEventListener("mousedown", handleStart);
  wrapper.addEventListener("touchstart", handleStart);
  wrapper.addEventListener("click", handleClick);
  render();
}

// ═══ The 2026 Knob: Digital Arc and Analog Ring ══════════════════════════════
// One Knob owns the gesture, value, haptics and Readout; KnobFace draws the edition.

/** Keep a formatter's semantic output while hiding floating-point noise. */
const NUMERIC_DISPLAY = /^(\s*±?)([+-]?(?:\d+\.?\d*|\.\d+))(\s*[A-Za-z%°].*|\s*)$/;
const SCIENTIFIC_DISPLAY = /^\s*±?[+-]?(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+/;
function formatKnobDisplayValue(value) {
  const formatted = String(value);
  if (SCIENTIFIC_DISPLAY.test(formatted)) return formatted;
  const match = formatted.match(NUMERIC_DISPLAY);
  if (!match) return formatted;
  const numericValue = Number(match[2]);
  if (!Number.isFinite(numericValue)) return formatted;
  const explicitPlus = match[2].startsWith("+") ? "+" : "";
  const roundedValue = Number(numericValue.toFixed(2)).toString();
  return `${match[1]}${explicitPlus}${roundedValue}${match[3]}`;
}

// ─── KnobFace ────────────────────────────────────────────────────────────────

const FACE = {
  PARTIAL_ARC_START: -37.5,
  PARTIAL_ARC_END: 37.5,
  FULL_CIRCLE_START: 0,
  FULL_CIRCLE_END: 100,
  BUTTON_SEGMENT_START: -50,
  BUTTON_SEGMENT_SIZE: 25,
  OPTIONS_SEGMENT_START: -50,
  BUTTON_ROTATION_DURATION: 2,
  VALUE_ANIMATION_DURATION: 0.3,
};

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
    case "button":
      return s.isActive;
    case "options": {
      const count = s.totalSegments;
      if (count <= 0 || s.activeSegment < 0) return false;
      if (count > COLLAR_CHADS) return index === Math.floor((s.activeSegment * COLLAR_CHADS) / count);
      return Math.floor((index * count) / COLLAR_CHADS) === s.activeSegment;
    }
    default:
      return false;
  }
}

/** The face: an LED collar round a dark dome (ring), or a flat SVG meter (arc). Returns paint(state). */
function KnobFace(host, { visual, role, tone, strokeWidth = 8, backgroundStrokeWidth = 2, backgroundOpacity = 0.4 }) {
  const face = document.createElement("div");
  face.className = `knob-face knob-face--${visual} knob-face--${role} knob-face--${tone}`;
  face.setAttribute("aria-hidden", "true");
  host.prepend(face);
  const center = document.createElement("div");
  center.className = "knob-face__center";

  if (visual === "ring") {
    // Analog Ring: the LED collar. Fifteen hand-cut chads around the 270° sweep light like LEDs;
    // the light chases chad to chad as value moves.
    face.innerHTML = `<span class="knob-face__dome"></span>`;
    const collar = svg("svg", { class: "knob-face__collar", viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid meet" });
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
    face.append(collar, center);
    return {
      center,
      paint(s) {
        face.classList.toggle("knob-face--active", Boolean(s.isActive));
        face.style.setProperty("--knob-color", s.color);
        chads.forEach((chad, index) => chad.classList.toggle("knob-face__chad--lit", isCollarChadLit(s, index)));
      },
    };
  }

  // Digital Arc: a flat SVG meter, a track and a value stroke drawn with DrawSVG.
  const radius = 50 - strokeWidth;
  const meter = svg("svg", { class: "knob-face__meter", viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid meet" });
  const track = svg("circle", { class: "knob-face__track", cx: 50, cy: 50, r: radius, fill: "none", stroke: "currentColor", "stroke-width": backgroundStrokeWidth });
  const value = svg("circle", { class: "knob-face__value", cx: 50, cy: 50, r: radius, fill: "none", stroke: "currentColor", "stroke-width": strokeWidth });
  const opposite =
    role === "options"
      ? svg("circle", { class: "knob-face__value knob-face__value--opposite", cx: 50, cy: 50, r: radius, fill: "none", stroke: "currentColor", "stroke-width": strokeWidth })
      : null;
  meter.append(track, value, ...(opposite ? [opposite] : []));
  face.append(meter, center);

  const backgroundArc =
    role === "range"
      ? { start: FACE.PARTIAL_ARC_START, end: FACE.PARTIAL_ARC_END }
      : { start: FACE.FULL_CIRCLE_START, end: FACE.FULL_CIRCLE_END };
  gsap.set(track, { x: 0, opacity: backgroundOpacity, strokeWidth: backgroundStrokeWidth, drawSVG: `${backgroundArc.start}% ${backgroundArc.end}%` });

  function valueArc(s) {
    const { start, end } = backgroundArc;
    switch (role) {
      case "button":
        return s.isActive
          ? { start: FACE.BUTTON_SEGMENT_START, end: FACE.BUTTON_SEGMENT_START + FACE.BUTTON_SEGMENT_SIZE }
          : { start: FACE.BUTTON_SEGMENT_START, end: FACE.BUTTON_SEGMENT_START };
      case "options": {
        if (s.totalSegments <= 0) return { start: 0, end: 0 };
        const segmentLength = FACE.FULL_CIRCLE_END / (s.totalSegments <= 2 ? 3 : s.totalSegments);
        return {
          start: FACE.OPTIONS_SEGMENT_START - segmentLength / 2,
          end: FACE.OPTIONS_SEGMENT_START + segmentLength / 2,
          oppositeStart: FACE.OPTIONS_SEGMENT_START + 50 - segmentLength / 2,
          oppositeEnd: FACE.OPTIONS_SEGMENT_START + 50 + segmentLength / 2,
        };
      }
      case "boolean":
        return s.isActive ? { start, end } : { start, end: start };
      default: {
        const normalizedValue = Math.max(0, Math.min(1, s.value));
        return { start, end: start + normalizedValue * (end - start) };
      }
    }
  }

  let previousArcKey = null;
  let previousSegment = 0;
  let cumulativeRotation = 0;
  let lastSegment = null;
  return {
    center,
    paint(s) {
      face.classList.toggle("knob-face--active", Boolean(s.isActive));
      face.style.setProperty("--knob-color", s.color);

      const newArc = valueArc(s);
      const arcKey = JSON.stringify(newArc);
      if (arcKey !== previousArcKey) {
        const first = previousArcKey === null;
        previousArcKey = arcKey;
        if (role === "button" && s.isActive) {
          gsap.set(value, { drawSVG: `${newArc.start}% ${newArc.end}%` });
          gsap.to(value, { rotation: 360, transformOrigin: "50% 50%", duration: FACE.BUTTON_ROTATION_DURATION, ease: "none", repeat: -1 });
        } else {
          if (role === "button") {
            gsap.killTweensOf(value);
            gsap.set(value, { rotation: 0 });
          }
          if (role === "options") {
            gsap.set(value, { drawSVG: `${newArc.start}% ${newArc.end}%` });
            gsap.set(opposite, { drawSVG: `${newArc.oppositeStart}% ${newArc.oppositeEnd}%` });
          } else if (first) {
            // A new meter takes its value without a tween.
            gsap.set(value, { drawSVG: `${newArc.start}% ${newArc.end}%` });
          } else {
            gsap.to(value, {
              drawSVG: `${newArc.start}% ${newArc.end}%`,
              duration: duration(FACE.VALUE_ANIMATION_DURATION),
              ease: "power2.out",
            });
          }
        }
      }

      if (role === "options" && s.totalSegments && s.activeSegment !== lastSegment) {
        lastSegment = s.activeSegment;
        const currentSegment = s.activeSegment ?? 0;
        const segmentAngle = 360 / s.totalSegments;
        if (previousSegment === s.totalSegments - 1 && currentSegment === 0) {
          cumulativeRotation += segmentAngle;
        } else if (previousSegment === 0 && currentSegment === s.totalSegments - 1) {
          cumulativeRotation -= segmentAngle;
        } else {
          cumulativeRotation += (currentSegment - previousSegment) * segmentAngle;
        }
        gsap.to([value, opposite], {
          rotation: cumulativeRotation,
          transformOrigin: "50% 50%",
          duration: duration(FACE.VALUE_ANIMATION_DURATION),
          ease: "power2.out",
        });
        previousSegment = currentSegment;
      }
    },
  };
}

// ─── Readout ─────────────────────────────────────────────────────────────────
// A small segment display that floats above the finger while a Knob is dragged. Lit characters sit
// over faint unlit "8" segments; each change refreshes the display and rebounds the window.

function Readout(tone) {
  const follower = document.createElement("div");
  follower.className = "readout knob-readout";
  follower.setAttribute("aria-hidden", "true");
  follower.innerHTML = `<span class="readout__window readout__window--${tone} readout__window--bounce-b"><span class="readout__ghost"></span><span class="readout__lit"></span></span>`;
  const windowEl = follower.firstElementChild;
  const ghostEl = windowEl.querySelector(".readout__ghost");
  let litEl = windowEl.querySelector(".readout__lit");
  document.body.append(follower);

  const props = { x: 0, y: 0, value: null };
  let bounceCycle = false;
  let frame = 0;
  let previousTime = 0;
  let x = 0;
  let y = 0;
  let tilt = 0;
  let velocityX = 0;
  let velocityY = 0;
  let tiltVelocity = 0;
  const hoverDistance = 56;
  let started = false;

  function setValue(value) {
    if (value === props.value) return;
    const changed = props.value !== null;
    props.value = value;
    // Unlit segments sit only under letters and digits; punctuation keeps its own gap.
    ghostEl.textContent = [...value].map((char) => (/[\p{L}\p{N}]/u.test(char) ? "8" : " ")).join("");
    if (changed) {
      bounceCycle = !bounceCycle;
      windowEl.classList.toggle("readout__window--bounce-a", bounceCycle);
      windowEl.classList.toggle("readout__window--bounce-b", !bounceCycle);
      // A fresh lit span restarts the refresh flicker.
      const next = litEl.cloneNode(false);
      litEl.replaceWith(next);
      litEl = next;
    }
    litEl.textContent = value;
  }

  const draw = (time) => {
    const elapsed = previousTime ? Math.min(time - previousTime, 64) / 1000 : 1 / 60;
    previousTime = time;
    if (reducedMotion.matches) {
      x = props.x;
      y = props.y;
      tilt = velocityX = velocityY = tiltVelocity = 0;
    } else {
      // Preserve momentum through reversals. Small physics steps keep the paper's spring stable on
      // both high-refresh screens and missed frames.
      const steps = Math.ceil(elapsed / (1 / 120));
      const dt = elapsed / steps;
      for (let i = 0; i < steps; i++) {
        // Vertical drag is the primary gesture: it must make the paper lean, too. A softer
        // rotational spring lets it rebound after position settles.
        const targetTilt = Math.max(-12, Math.min(12, (props.x - x) * 0.3 + (props.y - y) * 0.45));
        velocityX += ((props.x - x) * 300 - velocityX * 22) * dt;
        velocityY += ((props.y - y) * 300 - velocityY * 22) * dt;
        tiltVelocity += ((targetTilt - tilt) * 180 - tiltVelocity * 14) * dt;
        x += velocityX * dt;
        y += velocityY * dt;
        tilt += tiltVelocity * dt;
      }
    }

    // Leave room for both the fingertip and the paper's rotated corners. Cap upward lag so a fast
    // upward drag cannot catch the readout.
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    const viewportGutter = 16;
    const availableWidth = Math.max(0, width - viewportGutter * 2);
    const availableHeight = Math.max(0, height - viewportGutter * 2);
    follower.style.maxInlineSize = `${availableWidth}px`;

    // Preserve the full label when zoom makes the wrapped paper taller than the visual viewport.
    // Scale the complete window rather than clipping it.
    const naturalWidth = follower.offsetWidth;
    const naturalHeight = follower.offsetHeight;
    const angle = (Math.abs(tilt) * Math.PI) / 180;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const horizontalExtent = (naturalWidth / 2) * cos + naturalHeight * sin;
    const topExtent = naturalHeight * cos + (naturalWidth / 2) * sin;
    const bottomExtent = (naturalWidth / 2) * sin;
    const scale = Math.min(
      1,
      availableWidth / Math.max(1, horizontalExtent * 2),
      availableHeight / Math.max(1, topExtent + bottomExtent),
    );
    const visibleHorizontalExtent = horizontalExtent * scale;
    const visibleTopExtent = topExtent * scale;
    const visibleBottomExtent = bottomExtent * scale;

    // At the top edge there is no room above: step beside the finger.
    const beside = props.y - 48 < top + visibleTopExtent + viewportGutter;
    const targetX = beside ? props.x + (props.x < left + width / 2 ? 1 : -1) * (visibleHorizontalExtent + 48) : x;
    const minX = left + visibleHorizontalExtent + viewportGutter;
    const maxX = left + width - visibleHorizontalExtent - viewportGutter;
    const px = minX <= maxX ? Math.max(minX, Math.min(maxX, targetX)) : left + width / 2;
    const targetY = beside ? props.y + (visibleTopExtent + visibleBottomExtent) / 2 : Math.min(y - hoverDistance, props.y - 48);
    const minY = top + visibleTopExtent + viewportGutter;
    const maxY = top + height - visibleBottomExtent - viewportGutter;
    const py = minY <= maxY ? Math.max(minY, Math.min(maxY, targetY)) : top + height / 2;
    follower.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%) rotate(${tilt}deg) scale(${scale})`;
    follower.style.visibility = "visible";
    frame = requestAnimationFrame(draw);
  };

  return {
    update(nextX, nextY, value) {
      props.x = nextX;
      props.y = nextY;
      setValue(value);
      if (!started) {
        started = true;
        x = nextX;
        y = nextY;
        draw(performance.now());
      }
    },
    destroy() {
      cancelAnimationFrame(frame);
      follower.remove();
    },
  };
}

// ─── The Knob ────────────────────────────────────────────────────────────────

function Knob(host, config) {
  const props = {
    min: 0,
    max: 100,
    step: 1,
    formatValue: (value) => value.toString(),
    haptic: true,
    visual: "arc",
    tone: "ivory",
    sensitivity: 0.05,
    tapThreshold: 5,
    tapDuration: 200,
    ...config,
  };
  // Options are { label, value }; plain strings become both.
  const options = props.options?.map((option) => (typeof option === "string" ? { label: option, value: option } : option));
  const knobType = props.type;
  const isSlider = knobType === "range" || knobType === "options";
  let actualValue = props.value;

  const wrapper = document.createElement(knobType === "boolean" ? "button" : "div");
  wrapper.className = "knob-wrapper instrument-control";
  wrapper.dataset.type = knobType;
  wrapper.dataset.visual = props.visual;
  if (knobType === "boolean") wrapper.type = "button";
  if (isSlider) {
    wrapper.setAttribute("role", "slider");
    wrapper.tabIndex = 0;
    wrapper.setAttribute("aria-orientation", "vertical");
    wrapper.setAttribute("aria-valuemin", String(knobType === "range" ? props.min : 0));
    wrapper.setAttribute("aria-valuemax", String(knobType === "range" ? props.max : Math.max(0, options.length - 1)));
  }
  wrapper.setAttribute("aria-label", props.label);
  wrapper.innerHTML = `<div class="knob-wrapper__face instrument-control__face"></div><span class="knob-wrapper__label instrument-control__label"></span>`;
  wrapper.querySelector(".knob-wrapper__label").textContent = props.label;
  const faceHost = wrapper.querySelector(".knob-wrapper__face");
  host.append(wrapper);

  // Default theme color
  const defaultThemeColor = props.tone === "brass" ? "var(--brass)" : "hsla(0, 0%, 82%, 1)";
  const themeColor = props.themeColor || defaultThemeColor;

  const face = KnobFace(faceHost, { visual: props.visual, role: knobType, tone: props.tone });
  const center = face.center;

  const getCurrentOptionIndex = () => (options ?? []).findIndex((option) => option.value === actualValue);
  const currentOptionIndex = () => Math.max(0, getCurrentOptionIndex());
  const currentOptionLabel = () => options?.[currentOptionIndex()]?.label ?? String(actualValue);
  const readoutValue = () =>
    knobType === "range" ? formatKnobDisplayValue(props.formatValue(actualValue)) : currentOptionLabel();

  // The centre of each role.
  let paintCenter;
  if (knobType === "range") {
    center.insertAdjacentHTML(
      "beforeend",
      `<div class="knob-range-value"><span class="knob-range-value__number"></span><span class="knob-range-value__unit"></span></div>`,
    );
    const valueEl = center.querySelector(".knob-range-value");
    const number = center.querySelector(".knob-range-value__number");
    const unit = center.querySelector(".knob-range-value__unit");
    paintCenter = () => {
      const formatted = formatKnobDisplayValue(props.formatValue(actualValue));
      // Extract numeric and unit parts from formatted value
      const match = formatted.match(/^([+-]?(?:\d+\.?\d*|\.\d+))/);
      const unitMatch = formatted.match(/^[+-]?(?:\d+\.?\d*|\.\d+)([A-Za-z%°]+.*)$/);
      valueEl.style.color = themeColor;
      number.textContent = match ? match[1] : formatted;
      unit.textContent = unitMatch ? unitMatch[1].trim() : "";
      unit.hidden = !unit.textContent;
      face.paint({ role: knobType, value: (actualValue - props.min) / (props.max - props.min), color: themeColor });
    };
  } else if (knobType === "boolean") {
    center.insertAdjacentHTML("beforeend", `<div class="knob-boolean__ball"></div>`);
    const ball = center.querySelector(".knob-boolean__ball");
    paintCenter = () => {
      // Stroke color when active
      const activeStrokeColor = actualValue ? themeColor : "hsla(0, 0%, 38%, 1)";
      ball.style.backgroundColor = activeStrokeColor;
      ball.style.color = activeStrokeColor;
      ball.classList.toggle("brass", props.tone === "brass" && actualValue);
      ball.classList.toggle("knob-boolean__ball--active", actualValue);
      face.paint({ role: knobType, isActive: actualValue, color: activeStrokeColor });
    };
  } else {
    center.insertAdjacentHTML("beforeend", `<span class="knob-options__viewport"></span>`);
    const viewport = center.querySelector(".knob-options__viewport");
    // Continuous knob drags can produce a new option roughly every 100ms. Keep one label during
    // that burst so its text updates in place; a deliberate pause still gets the full rip.
    const RAPID_CHANGE_WINDOW = 240;
    let label = null;
    let lastChangeAt = null;
    let previousValue = actualValue;
    const makeLabel = () => {
      const el = document.createElement("span");
      el.className = "knob-options__value";
      viewport.append(el);
      return el;
    };
    const fillLabel = (el, option, color) => {
      const text = option?.label || String(actualValue);
      const compact = Math.max(...text.split("\n").map((line) => line.replace(/\s/g, "").length));
      el.textContent = text;
      el.style.color = color;
      el.classList.toggle("knob-options__value--long", compact > 7);
      el.classList.toggle("knob-options__value--multiline", text.includes(" "));
      el.classList.toggle("knob-options__value--linebreak", text.includes("\n"));
    };
    // The old label tears up while the next slides in.
    const rip = () => {
      const leaving = label;
      label = makeLabel();
      if (reducedMotion.matches) {
        leaving.remove();
        return;
      }
      label.classList.add("knob-rip-mode-enter-active");
      leaving.classList.add("knob-rip-mode-leave-active");
      const entering = label;
      const enterDone = () => entering.classList.remove("knob-rip-mode-enter-active");
      const leaveDone = () => leaving.remove();
      entering.addEventListener("animationend", enterDone, { once: true });
      leaving.addEventListener("animationend", leaveDone, { once: true });
      // In case an animation never runs, end both after the rip's 360ms.
      setTimeout(() => (enterDone(), leaveDone()), 400);
    };
    paintCenter = () => {
      const index = getCurrentOptionIndex();
      const option = options[index] || options[0];
      const activeStrokeColor = option?.color || themeColor;
      if (!label) label = makeLabel();
      else if (actualValue !== previousValue) {
        const now = Date.now();
        const isRapidChange = lastChangeAt !== null && now - lastChangeAt < RAPID_CHANGE_WINDOW;
        lastChangeAt = now;
        if (!isRapidChange) rip();
      }
      previousValue = actualValue;
      fillLabel(label, option, activeStrokeColor);
      face.paint({ role: knobType, totalSegments: options.length, activeSegment: index, color: activeStrokeColor });
    };
  }

  function render() {
    paintCenter();
    wrapper.dataset.value = String(actualValue);
    if (knobType === "boolean") wrapper.setAttribute("aria-pressed", String(Boolean(actualValue)));
    if (knobType === "range") {
      wrapper.setAttribute("aria-valuenow", String(actualValue));
      wrapper.setAttribute("aria-valuetext", readoutValue());
    }
    if (knobType === "options") {
      wrapper.setAttribute("aria-valuenow", String(currentOptionIndex()));
      wrapper.setAttribute("aria-valuetext", currentOptionLabel());
    }
    syncReadout();
  }

  // Emit handler: the parent's v-model updates and the knob redraws.
  function handleValueUpdate(newValue) {
    if (newValue === actualValue) return;
    actualValue = newValue;
    render();
  }

  // Enhanced interaction state with better gesture recognition
  const interaction = {
    isDragging: false,
    isHeld: false,
    activeTouchId: null,
    gestureState: "idle", // idle | potential_tap | horizontal_scroll | confirmed_drag | gesture_ended
    suppressClick: false,
    start: { y: 0, x: 0, value: 0, time: 0, optionIndex: 0 },
    current: { y: 0, x: 0, totalMovement: 0, velocity: 0, lastMoveTime: 0 },
    // Accumulator for smooth value changes
    valueAccumulator: 0,
    optionAccumulator: 0, // Accumulator for options movement
    lastHapticTrigger: 0,
    lastOptionChange: 0, // Separate tracker for options debouncing
    // Movement buffer for velocity calculation
    movementBuffer: [],
  };

  // The Readout follows the finger while a range or options knob is held.
  let readout = null;
  function syncReadout() {
    const show = interaction.isHeld && knobType !== "boolean" && interaction.gestureState !== "horizontal_scroll";
    if (show) {
      readout ??= Readout(props.tone);
      readout.update(interaction.current.x, interaction.current.y, readoutValue());
    } else if (readout) {
      readout.destroy();
      readout = null;
    }
  }

  // GSAP: the hold swell.
  function setHeld(held) {
    if (interaction.isHeld === held) return;
    interaction.isHeld = held;
    gsap.to(wrapper, { scale: held ? 1.15 : 1, duration: duration(0.6), ease: "elastic.out(1, 0.3)" });
  }

  let suppressClickTimeout;
  const clearSuppressedClick = () => {
    interaction.suppressClick = false;
    if (suppressClickTimeout) {
      clearTimeout(suppressClickTimeout);
      suppressClickTimeout = undefined;
    }
  };
  const armSuppressedClick = () => {
    clearSuppressedClick();
    interaction.suppressClick = true;
    // Touchstart.preventDefault usually prevents a compatibility click, but expire the guard so a
    // later real pointer click cannot be lost forever.
    suppressClickTimeout = setTimeout(clearSuppressedClick, 500);
  };

  // Enhanced gesture detection and interaction
  function handleStart(e) {
    if (interaction.isHeld) return;
    if ("button" in e && e.button !== 0) return;

    e.preventDefault();
    e.stopPropagation();
    // added for this pen: a press focuses the knob without the keyboard ring (see the CSS)
    if (isSlider) wrapper.classList.add("is-pointer-focus");
    if (isSlider) wrapper.focus();

    const initiatingTouch = "touches" in e ? e.changedTouches[0] ?? e.touches[e.touches.length - 1] : null;
    if ("touches" in e && !initiatingTouch) return;
    interaction.activeTouchId = initiatingTouch?.identifier ?? null;
    const clientY = initiatingTouch?.clientY ?? e.clientY;
    const clientX = initiatingTouch?.clientX ?? e.clientX;
    const now = Date.now();

    // Reset interaction state
    interaction.gestureState = "potential_tap";
    interaction.isDragging = false;
    clearSuppressedClick();
    interaction.valueAccumulator = 0;
    interaction.optionAccumulator = 0; // Reset options accumulator
    interaction.lastOptionChange = 0; // Reset options debounce
    interaction.movementBuffer = [];

    // Store initial state
    interaction.start = { y: clientY, x: clientX, value: actualValue, time: now, optionIndex: getCurrentOptionIndex() };
    interaction.current = { y: clientY, x: clientX, totalMovement: 0, velocity: 0, lastMoveTime: now };
    setHeld(true);
    syncReadout();

    // Add global event listeners
    window.addEventListener("blur", cancelGesture);
    if ("touches" in e) {
      document.addEventListener("touchmove", handleMove, { passive: false });
      document.addEventListener("touchend", handleEnd);
      document.addEventListener("touchcancel", handleEnd);
    } else {
      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleEnd);
    }
  }

  function handleMove(event) {
    if (!interaction.isHeld) return;

    const activeTouch =
      "touches" in event ? Array.from(event.touches).find((touch) => touch.identifier === interaction.activeTouchId) : null;
    if ("touches" in event && !activeTouch) return;
    const clientY = activeTouch?.clientY ?? event.clientY;
    const clientX = activeTouch?.clientX ?? event.clientX;
    const now = Date.now();
    const deltaFromStartX = clientX - interaction.start.x;
    const deltaFromStartY = clientY - interaction.start.y;

    // Update current position
    const deltaY = interaction.current.y - clientY;
    interaction.current.y = clientY;
    interaction.current.x = clientX;

    // Calculate total movement from start
    const totalMovement = Math.sqrt(
      Math.pow(clientY - interaction.start.y, 2) + Math.pow(clientX - interaction.start.x, 2),
    );
    interaction.current.totalMovement = totalMovement;

    // Update movement buffer for velocity calculation
    interaction.movementBuffer.push({ y: clientY, time: now });
    if (interaction.movementBuffer.length > 5) interaction.movementBuffer.shift();

    // Calculate velocity
    if (interaction.movementBuffer.length >= 2) {
      const recent = interaction.movementBuffer[interaction.movementBuffer.length - 1];
      const previous = interaction.movementBuffer[interaction.movementBuffer.length - 2];
      const timeDelta = recent.time - previous.time;
      if (timeDelta > 0) interaction.current.velocity = (previous.y - recent.y) / timeDelta;
    }
    syncReadout();

    // Gesture state machine
    if (interaction.gestureState === "potential_tap" && totalMovement > props.tapThreshold) {
      const absX = Math.abs(deltaFromStartX);
      const absY = Math.abs(deltaFromStartY);

      if (absX > absY * 1.15) {
        interaction.gestureState = "horizontal_scroll";
        interaction.isDragging = true;
        interaction.suppressClick = true;
        syncReadout();
      } else if (absY > absX * 1.05) {
        interaction.gestureState = "confirmed_drag";
        interaction.isDragging = true;
        interaction.suppressClick = true;
      } else {
        return;
      }
    }

    if (interaction.gestureState === "horizontal_scroll") {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    // Only process movement if we're in confirmed drag state
    if (interaction.gestureState !== "confirmed_drag") return;

    event.preventDefault();
    event.stopPropagation();

    interaction.current.lastMoveTime = now;

    if (knobType === "range") handleRangeMovement(deltaY);
    else if (knobType === "boolean") handleBooleanMovement(deltaY);
    else if (knobType === "options" && options?.length) handleOptionsMovement(deltaY);
  }

  // Pointer and keyboard changes share the same step grid, anchored at min.
  const quantizeRangeValue = (value) => {
    if (value <= props.min) return props.min;
    if (value >= props.max) return props.max;
    let newValue = value;
    if (props.step > 0) {
      const stepsFromMin = Math.round((newValue - props.min) / props.step);
      newValue = props.min + stepsFromMin * props.step;
    }
    return Math.max(props.min, Math.min(props.max, newValue));
  };

  // Keyboard steps move along the min-anchored grid in the direction of travel, so a max that sits
  // between steps does not make the first step down skip one.
  const stepRangeValue = (value, steps) => {
    if (!(props.step > 0)) return quantizeRangeValue(value + steps);
    const position = (value - props.min) / props.step;
    const index = steps > 0 ? Math.floor(position + 1e-9) + steps : Math.ceil(position - 1e-9) + steps;
    return quantizeRangeValue(props.min + index * props.step);
  };

  function handleRangeMovement(deltaY) {
    // Enhanced range movement with controlled sensitivity
    const range = props.max - props.min;

    // Much more conservative base sensitivity
    let sensitivity = props.sensitivity * 0.25; // Reduce base sensitivity significantly

    // More conservative dynamic scaling based on range
    if (range < 1) sensitivity *= 0.4; // Even more precise for small ranges
    else if (range > 100) sensitivity *= 1.2; // Less aggressive for large ranges

    // Reduced velocity-based acceleration (optional and subtle)
    const velocityFactor = Math.min(Math.abs(interaction.current.velocity) * 0.02, 0.3);
    const finalSensitivity = sensitivity * (1 + velocityFactor);

    // Calculate raw change with reduced multiplier
    const rawChange = deltaY * finalSensitivity * range * 0.4; // Additional reduction

    // Add to accumulator for smoother transitions
    interaction.valueAccumulator += rawChange;

    // Higher threshold for changes to require more deliberate movement
    const changeThreshold = props.step * 0.6;
    if (Math.abs(interaction.valueAccumulator) >= changeThreshold) {
      const newValue = quantizeRangeValue(actualValue + interaction.valueAccumulator);

      // Only update if value actually changed
      if (newValue !== actualValue) {
        handleValueUpdate(newValue);
        triggerSmartHaptic();
        interaction.valueAccumulator = 0; // Reset accumulator
      }
    }
  }

  function handleBooleanMovement(deltaY) {
    // Enhanced boolean toggle with higher threshold for deliberate action
    const TOGGLE_THRESHOLD = 15;

    if (Math.abs(deltaY) >= TOGGLE_THRESHOLD) {
      const newValue = deltaY > 0; // Down = true, up = false

      if (newValue !== actualValue) {
        handleValueUpdate(newValue);
        triggerSmartHaptic();
      }
    }
  }

  function handleOptionsMovement(deltaY) {
    // Enhanced options cycling with cumulative movement and smooth debouncing
    const CYCLE_THRESHOLD = 15; // Threshold for one option change
    const MIN_CYCLE_INTERVAL = 100; // Minimum time between option changes

    // Add movement to accumulator
    interaction.optionAccumulator += deltaY;

    // Check if we've accumulated enough movement for a change
    if (Math.abs(interaction.optionAccumulator) >= CYCLE_THRESHOLD) {
      const now = Date.now();
      if (now - interaction.lastOptionChange < MIN_CYCLE_INTERVAL) return; // Debounce rapid cycling

      const currentIndex = getCurrentOptionIndex();
      const direction = interaction.optionAccumulator > 0 ? 1 : -1;

      // Calculate how many steps we should take based on accumulated movement
      const steps = Math.floor(Math.abs(interaction.optionAccumulator) / CYCLE_THRESHOLD);

      const nextIndex = (currentIndex + direction * steps + options.length) % options.length;
      const nextValue = options[nextIndex].value;

      if (nextValue !== actualValue) {
        handleValueUpdate(nextValue);
        triggerSmartHaptic();
        interaction.lastOptionChange = now;

        // Reset accumulator after successful change
        interaction.optionAccumulator = 0;
      }
    }
  }

  function removeGestureListeners() {
    document.removeEventListener("touchmove", handleMove);
    document.removeEventListener("touchend", handleEnd);
    document.removeEventListener("touchcancel", handleEnd);
    document.removeEventListener("mousemove", handleMove);
    document.removeEventListener("mouseup", handleEnd);
    window.removeEventListener("blur", cancelGesture);
  }

  function cancelGesture() {
    setHeld(false);
    interaction.isDragging = false;
    interaction.activeTouchId = null;
    interaction.gestureState = "idle";
    removeGestureListeners();
    syncReadout();
  }

  function handleEnd(event) {
    const isTouchEvent = "changedTouches" in event;
    if (isTouchEvent) {
      const endedActiveTouch = Array.from(event.changedTouches).some(
        (touch) => touch.identifier === interaction.activeTouchId,
      );
      if (!endedActiveTouch) return;
      if (event.type === "touchcancel") {
        cancelGesture();
        return;
      }
    }

    if (interaction.gestureState !== "potential_tap") {
      event.preventDefault();
      event.stopPropagation();
    }

    const touchDuration = Date.now() - interaction.start.time;

    // Mouse taps are completed by the native click that follows mouseup. Touch browsers may
    // synthesize that click later, so handle touch taps here and consume the synthesized click.
    if (
      isTouchEvent &&
      interaction.gestureState === "potential_tap" &&
      touchDuration < props.tapDuration &&
      interaction.current.totalMovement <= props.tapThreshold
    ) {
      handleTap();
      armSuppressedClick();
    }

    // Clean up state
    interaction.gestureState = "gesture_ended";
    interaction.isDragging = false;
    setHeld(false);
    interaction.activeTouchId = null;
    interaction.valueAccumulator = 0;
    interaction.optionAccumulator = 0;
    interaction.movementBuffer = [];

    removeGestureListeners();
    interaction.gestureState = "idle";
    syncReadout();
  }

  function handleClick(e) {
    // Keyboard activation dispatches a click with detail 0. It must remain independent from a
    // pending pointer-click guard after a touch gesture.
    const isKeyboardClick = e.detail === 0;
    if (interaction.isDragging || (interaction.suppressClick && !isKeyboardClick)) {
      clearSuppressedClick();
      return;
    }

    clearSuppressedClick();
    e.preventDefault();
    e.stopPropagation();
    handleTap();
  }

  const selectOptionAt = (index, wrap = true) => {
    if (!options?.length) return;
    const normalizedIndex = wrap ? (index + options.length) % options.length : Math.max(0, Math.min(options.length - 1, index));
    const nextValue = options[normalizedIndex].value;
    if (nextValue === actualValue) return;
    handleValueUpdate(nextValue);
    if (props.haptic) triggerUIHaptic();
  };

  function handleKeydown(event) {
    if (knobType === "range") {
      let nextValue;
      const value = actualValue;
      switch (event.key) {
        case "ArrowUp":
        case "ArrowRight":
          nextValue = stepRangeValue(value, 1);
          break;
        case "ArrowDown":
        case "ArrowLeft":
          nextValue = stepRangeValue(value, -1);
          break;
        case "PageUp":
          nextValue = stepRangeValue(value, 10);
          break;
        case "PageDown":
          nextValue = stepRangeValue(value, -10);
          break;
        case "Home":
          nextValue = props.min;
          break;
        case "End":
          nextValue = props.max;
          break;
        default:
          return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (nextValue !== actualValue) {
        handleValueUpdate(nextValue);
        triggerSmartHaptic();
      }
      return;
    }

    if (knobType !== "options" || !options?.length) return;

    let nextIndex;
    if (event.key === "ArrowUp" || event.key === "ArrowRight") nextIndex = currentOptionIndex() + 1;
    else if (event.key === "ArrowDown" || event.key === "ArrowLeft") nextIndex = currentOptionIndex() - 1;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;

    if (nextIndex === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    selectOptionAt(nextIndex, false);
  }

  function handleTap() {
    if (knobType === "boolean") {
      handleValueUpdate(!actualValue);
      if (props.haptic) triggerUIHaptic();
    } else if (knobType === "options" && options) {
      selectOptionAt(currentOptionIndex() + 1);
    }
  }

  // Smart haptic feedback with throttling, and a scale pulse with each tick.
  function triggerSmartHaptic() {
    if (!props.haptic) return;
    const now = Date.now();
    const MIN_HAPTIC_INTERVAL = 50; // Minimum time between haptic triggers

    if (now - interaction.lastHapticTrigger >= MIN_HAPTIC_INTERVAL) {
      triggerUIHaptic();
      interaction.lastHapticTrigger = now;
      if (!reducedMotion.matches) {
        gsap.to(wrapper, { scale: 1, duration: 0.15, yoyo: true, repeat: 1, ease: "power2.inOut" });
      }
    }
  }

  wrapper.addEventListener("mousedown", handleStart);
  wrapper.addEventListener("touchstart", handleStart);
  wrapper.addEventListener("click", handleClick);
  wrapper.addEventListener("keydown", handleKeydown);
  wrapper.addEventListener("keydown", () => wrapper.classList.remove("is-pointer-focus"), { capture: true });
  wrapper.addEventListener("blur", () => wrapper.classList.remove("is-pointer-focus"));
  render();
}

// ═══ The samples ═════════════════════════════════════════════════════════════

// Lucide icons (ISC) as inline SVG.
const icon = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const SPEAKER =
  '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>';
const ICONS = {
  volume2: icon(`${SPEAKER}<path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>`),
  volumeX: icon(`${SPEAKER}<line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>`),
  play: icon('<polygon points="6 3 20 12 6 21 6 3"/>'),
  square: icon('<rect width="18" height="18" x="3" y="3" rx="2"/>'),
};

// 2025: the sequencer's knobs, and the keyboard bar.
const RING_PANEL = [
  { type: "range", label: "Tempo", value: 120, min: 60, max: 180, formatValue: (v) => `${v}`, themeColor: "hsla(43, 96%, 56%, 1)" },
  { type: "range", label: "Fade Out", value: 1.5, min: 0.1, max: 5, step: 0.1, formatValue: (v) => `${v}s` },
  { type: "boolean", label: "Sound", value: true, themeColor: "hsla(200, 70%, 50%, 1)", iconTrue: ICONS.volume2, iconFalse: ICONS.volumeX },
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
  { type: "button", label: "Play", value: false, icon: ICONS.play, iconActive: ICONS.square },
];
const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const RING_BAR = [
  { type: "range", label: "Octave", value: 4, min: 1, max: 8, step: 1 },
  { type: "range", label: "Rows", value: 3, min: 1, max: 8, step: 2 },
  { type: "options", label: "Key", value: "C", options: SHARPS.map((note) => ({ label: note, value: note })) },
  {
    type: "options",
    label: "Mode",
    value: "major",
    options: [
      { label: "Major", value: "major", color: "hsl(0, 100%, 95%)" }, // warm white
      { label: "Minor", value: "minor", color: "hsl(240, 100%, 95%)" }, // cool white
    ],
  },
  { type: "boolean", label: "Drawer", value: true },
];

// 2026: the specimen knobs, brass and ivory, and the Control Bar.
const MODES = [
  "Major", "Minor", "Dorian", "Phrygian", "Lydian", "Mixolydian", "Locrian", "Harmonic Minor", "Melodic Minor",
  "Major Pentatonic", "Minor Pentatonic", "Major Blues", "Minor Blues", "Chromatic",
].map((label) => ({ label, value: label.toLowerCase() }));
const SPECIMEN = [
  { type: "range", tone: "brass", label: "Volume", value: 64 },
  { type: "boolean", tone: "brass", label: "Sync", value: true },
  { type: "options", tone: "brass", label: "Mode", value: "phrygian", options: MODES },
  { type: "range", label: "Release", value: 3.5, min: 0, max: 10, step: 0.1, formatValue: (v) => `${v.toFixed(1)}s` },
  { type: "boolean", label: "Latch", value: false },
  { type: "options", label: "Shape", value: "TRI", options: ["SIN", "TRI", "SAW"] },
];
const KEYS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const STYLES = [
  ["together", "Together"], ["strum-up", "Strum ↑"], ["strum-down", "Strum ↓"],
  ["arp-up", "Arp ↑"], ["arp-up-down", "Arp ↕"], ["repeat", "Repeat"],
].flatMap(([value, label]) =>
  value === "repeat" || value.startsWith("arp-")
    ? [4, 8, 16].map((rate) => ({ value: `${value}:${rate}`, label: `${label}\n1/${rate}` }))
    : [{ value, label }],
);
const CONTROL_BAR = [
  { type: "options", label: "Key", value: "C", options: KEYS.map((label, i) => ({ label, value: SHARPS[i] })) },
  { type: "options", label: "Mode", value: "major", options: MODES },
  { type: "range", label: "BPM", value: 120, min: 40, max: 220, step: 1 },
  { type: "range", label: "Octave", value: 4, min: 1, max: 8, step: 1 },
  { type: "options", label: "Style", value: "together", options: STYLES },
];

for (const config of RING_PANEL) RingKnob(document.getElementById("ring2025-panel"), config);
for (const config of RING_BAR) RingKnob(document.getElementById("ring2025-bar"), config);
for (const visual of ["arc", "ring"]) {
  for (const config of SPECIMEN) Knob(document.getElementById(`${visual}-specimen`), { ...config, visual });
  for (const config of CONTROL_BAR) Knob(document.getElementById(`${visual}-bar`), { ...config, visual });
}
