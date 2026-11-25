// AnimatedBeam (Magic UI), ported from React/motion to plain SVG + SMIL,
// with FlowBeams' discovery: every port with data-to gets a beam to its target.
const stage = document.getElementById('stage');
const SVG = 'http://www.w3.org/2000/svg';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const el = (name, attrs = {}) => {
  const n = document.createElementNS(SVG, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};

// FlowBeams: shouldReverse(from)
const shouldReverse = (from) => from === 'p-ship-back';

function createBeam(fromEl, toEl, i) {
  const o = {
    curvature: 0, reverse: shouldReverse(fromEl.id), duration: 10, delay: 0,
    pathColor: 'gray', pathWidth: 2, pathOpacity: 0.4,
    gradientStartColor: '#ffaa40', gradientStopColor: '#9c40ff',
  };
  const id = 'beam-' + i;
  const svg = el('svg', { class: 'beam', fill: 'none' });
  const base = el('path', { stroke: o.pathColor, 'stroke-width': o.pathWidth, 'stroke-opacity': o.pathOpacity, 'stroke-linecap': 'round' });
  const lit = el('path', { stroke: `url(#${id})`, 'stroke-width': o.pathWidth, 'stroke-opacity': 1, 'stroke-linecap': 'round' });
  const grad = el('linearGradient', { id, gradientUnits: 'userSpaceOnUse' });
  grad.append(
    el('stop', { 'stop-color': o.gradientStartColor, 'stop-opacity': 0 }),
    el('stop', { 'stop-color': o.gradientStartColor }),
    el('stop', { offset: '32.5%', 'stop-color': o.gradientStopColor }),
    el('stop', { offset: '100%', 'stop-color': o.gradientStopColor, 'stop-opacity': 0 }),
  );
  const defs = el('defs');
  defs.append(grad);
  svg.append(base, lit, defs);

  // Gradient coordinates from the original, per direction
  const c = o.reverse
    ? { x1: ['90%', '-10%'], x2: ['100%', '0%'] }
    : { x1: ['10%', '110%'], x2: ['0%', '100%'] };

  // motion's repeat: Infinity with ease [0.16, 1, 0.3, 1] (easeOutExpo) = SMIL spline
  const sweep = (attr, [from, to]) => el('animate', {
    attributeName: attr, values: `${from};${to}`, dur: o.duration + 's', begin: o.delay + 's',
    repeatCount: 'indefinite', calcMode: 'spline', keyTimes: '0;1', keySplines: '0.16 1 0.3 1',
  });
  const motionOn = !reduce.matches;
  grad.setAttribute('y1', '0%'); grad.setAttribute('y2', '0%');
  if (motionOn) {
    grad.append(sweep('x1', c.x1), sweep('x2', c.x2));
  } else {
    // still frame: the beam parked mid-way
    grad.setAttribute('x1', reverse50(c.x1)); grad.setAttribute('x2', reverse50(c.x2));
  }
  function reverse50([a, b]) { return (parseFloat(a) + parseFloat(b)) / 2 + '%'; }

  function update() {
    const cr = stage.getBoundingClientRect();
    const a = fromEl.getBoundingClientRect();
    const b = toEl.getBoundingClientRect();
    const w = cr.width, h = cr.height;
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const sx = a.left - cr.left + a.width / 2, sy = a.top - cr.top + a.height / 2;
    const ex = b.left - cr.left + b.width / 2, ey = b.top - cr.top + b.height / 2;
    const d = `M ${sx},${sy} Q ${(sx + ex) / 2},${sy - o.curvature} ${ex},${ey}`;
    base.setAttribute('d', d); lit.setAttribute('d', d);
  }
  return { svg, update };
}

// FlowBeams: connections = every port with a data-to whose target exists
const ports = new Map([...stage.querySelectorAll('.port')].map((p) => [p.id, p]));
const beams = [];
ports.forEach((fromEl, fromId) => {
  const toId = fromEl.getAttribute('data-to');
  const toEl = toId && ports.get(toId);
  if (!toEl) return;
  const beam = createBeam(fromEl, toEl, beams.length);
  stage.prepend(beam.svg);
  beams.push(beam);
});

const update = () => beams.forEach((b) => b.update());
new ResizeObserver(update).observe(stage);
update();
window.__beams = beams.length;
