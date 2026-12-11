const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const vsSource = `
    attribute vec4 aVertexPosition;
    void main() { gl_Position = aVertexPosition; }
`;

// The Fragment Shader: where the physics happens
const fsSource = `
    precision highp float;
    uniform vec2 u_res;
    uniform vec2 u_mouse;
    uniform float u_time;
    uniform float u_focus;

    // Generates the "leather texture" - a complex, high-frequency terrain
    float terrain(vec2 p) {
        p *= 8.0;
        float t = sin(p.x) * cos(p.y) + sin(p.x * 2.1 - u_time * 0.2) * cos(p.y * 1.8 + u_time * 0.1);
        t += sin(p.x * 5.0 + p.y * 4.0) * 0.5; // micro-texture
        return t;
    }

    void main() {
        vec2 uv = gl_FragCoord.xy / u_res.xy;
        vec2 mouse = u_mouse / u_res.xy;

        // 1. Macro-Refraction: The glass bends reality based on where you look
        vec2 delta = uv - mouse;
        vec2 refraction = delta * 0.5 * (1.0 - length(delta));

        // 2. Binocular Dissonance: The channels split wildly unless focused
        // When u_focus approaches 1.0 (spacebar held), the divergence shrinks to 0
        float divergence = 0.08 * (1.0 - u_focus);

        // We sample reality three slightly different ways
        vec2 uv_r = uv + refraction + vec2(divergence, divergence * 0.5);
        vec2 uv_g = uv + refraction;
        vec2 uv_b = uv + refraction - vec2(divergence, divergence * 0.2);

        float r = terrain(uv_r);
        float g = terrain(uv_g);
        float b = terrain(uv_b);

        // 3. The Mirror Threshold: Glare that washes out the texture at extreme angles
        float angleIntensity = length(delta);
        float glare = smoothstep(0.4, 0.9, angleIntensity) * (1.0 - u_focus);

        // Combine it all
        vec3 color = vec3(r, g, b) * 0.4 + 0.5;
        color += vec3(glare * 0.8, glare * 0.9, glare); // harsh white/blue glare

        gl_FragColor = vec4(color, 1.0);
    }
`;

// Boilerplate WebGL setup
function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

const shaderProgram = gl.createProgram();
gl.attachShader(shaderProgram, compileShader(gl, gl.VERTEX_SHADER, vsSource));
gl.attachShader(shaderProgram, compileShader(gl, gl.FRAGMENT_SHADER, fsSource));
gl.linkProgram(shaderProgram);
gl.useProgram(shaderProgram);

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

const positionLocation = gl.getAttribLocation(shaderProgram, "aVertexPosition");
gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

const uRes = gl.getUniformLocation(shaderProgram, "u_res");
const uMouse = gl.getUniformLocation(shaderProgram, "u_mouse");
const uTime = gl.getUniformLocation(shaderProgram, "u_time");
const uFocus = gl.getUniformLocation(shaderProgram, "u_focus");

let mouseX = canvas.width / 2;
let mouseY = canvas.height / 2;
let targetFocus = 0.0;
let currentFocus = 0.0;

// added for this pen: reduced motion freezes the drifting texture (the cursor still bends it).
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

window.addEventListener('pointermove', (e) => {
  mouseX = e.clientX;
  mouseY = canvas.height - e.clientY; // WebGL y is inverted
});

window.addEventListener('keydown', (e) => { if (e.code === 'Space') { targetFocus = 1.0; e.preventDefault(); } });
window.addEventListener('keyup', (e) => { if (e.code === 'Space') targetFocus = 0.0; });
window.addEventListener('resize', () => {
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  gl.viewport(0, 0, canvas.width, canvas.height);
});

function render(time) {
  // Smoothly interpolate the eye closing so it feels organic, not like a digital switch
  currentFocus += (targetFocus - currentFocus) * 0.1;

  gl.uniform2f(uRes, canvas.width, canvas.height);
  gl.uniform2f(uMouse, mouseX, mouseY);
  gl.uniform1f(uTime, reduceMotion.matches ? 0 : time * 0.001);
  gl.uniform1f(uFocus, currentFocus);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  requestAnimationFrame(render);
}

gl.viewport(0, 0, canvas.width, canvas.height);
requestAnimationFrame(render);
