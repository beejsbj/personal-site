const SVG = 'http://www.w3.org/2000/svg';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const el = (name, attrs = {}) => {
  const n = document.createElementNS(SVG, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};

let uid = 0;
// GridPattern({ width, height, x, y, strokeDasharray, squares, className })
function gridPattern(host, { width = 40, height = 40, x = -1, y = -1, strokeDasharray = '0', className = '' } = {}) {
  const id = 'grid-pattern-' + uid++;
  const svg = el('svg', { 'aria-hidden': 'true', class: 'grid-pattern ' + className });
  const pattern = el('pattern', { id, width, height, patternUnits: 'userSpaceOnUse', x, y });
  pattern.append(el('path', { d: `M.5 ${height}V.5H${width}`, fill: 'none', 'stroke-dasharray': strokeDasharray }));
  const defs = el('defs');
  defs.append(pattern);
  svg.append(defs, el('rect', { width: '100%', height: '100%', 'stroke-width': 0, fill: `url(#${id})` }));
  host.prepend(svg);

  // squares: the inner <svg x y overflow:visible> holding one rect per [col, row]
  const layer = el('svg', { x, y, style: 'overflow:visible' });
  svg.append(layer);
  return {
    setSquares(squares) {
      layer.replaceChildren(...squares.map(([cx, cy]) => el('rect', {
        class: 'cell', 'stroke-width': 0, width: width - 1, height: height - 1,
        x: cx * width + 1, y: cy * height + 1,
      })));
    },
  };
}

// CardGridPattern
gridPattern(document.getElementById('card'), { className: 'card' });

// DisplayFlow's section pattern
gridPattern(document.getElementById('section'), { className: 'section' });

// MyGridPattern: 24 random cells on a 20x20 range, re-picked every 5 seconds
const hero = gridPattern(document.getElementById('hero'), { className: 'hero' });
const generateNewSquares = () =>
  Array.from({ length: 24 }, () => [Math.floor(Math.random() * 20), Math.floor(Math.random() * 20)]);
hero.setSquares(generateNewSquares()); // demo: the original starts empty until the first tick
if (!reduce.matches) setInterval(() => hero.setSquares(generateNewSquares()), 5000);
