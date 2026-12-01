# Perspective dissonance

Pen: <https://codepen.io/editor/beejsbj/pen/01a23021-f0f7-7876-9830-7e0d1291b079>

An experiment: a raw WebGL fragment shader, no library. A high-frequency sine "terrain" sits behind a layer of
glass. The cursor is the viewing angle:

1. **Macro-refraction.** The terrain is sampled at `uv + delta * 0.5 * (1 - length(delta))`, where `delta` runs from the cursor.
2. **Binocular dissonance.** Red, green and blue sample the terrain at three offsets (`divergence = 0.08`), so colour splits apart.
3. **Mirror threshold.** A `smoothstep(0.4, 0.9, ...)` glare washes the picture out far from the cursor.

Hold **Space** to close one eye. `u_focus` eases toward 1 at 0.1 per frame, which zeroes the divergence and the
glare. The picture goes grey and clear, then slides back out on release.

## Origin

Made with Gemini at Burooj Rashid's direction, May 2026. Gemini wrote the shader and he shares it as an
exploration. Source: the Gemini chat "Let's do it. Built the first prototype" (`gemini:apps-f610bec22a004687`,
8 May 2026), which has one HTML document with everything inline. It has not been in a repo. No one else's code is under it.

## Files

- `index.html`: the demo as one file. Open it directly.
- `pen.html`, `pen.css`, `pen.js`, `pen.json`: the source. After editing, run `node sync.mjs`.
- `codepen-prefill.html`: opens the demo as a new pen. `sync.mjs` comes from the `codepen-experiment` skill.
- `screenshot.png`: capture at 1280x900.

## Differences from the original

The shader source, the buffer, uniforms, easing and instruction text are unchanged. Differences:

- `mousemove` is `pointermove`, so touch can drag the viewing point.
- Space calls `preventDefault`, so the page doesn't scroll in the pen.
- With `prefers-reduced-motion: reduce`, `u_time` is held at 0, so the texture stops drifting. The cursor still bends it.
- Added: a credit line bottom left. The page is the original's own dark `#050505`.
- Not changed: the canvas ignores `devicePixelRatio`, as the original did, and there is no shader compile error reporting.

## Checked in

Headless Chromium only (software GL). No console errors or GL errors. After moving the pointer, the frame
is colour-split. After holding Space for 1.2s, it is greyscale. The only console output is Chromium's
"GPU stall due to ReadPixels" warnings from screenshots.
