// Centre line: a word thinned to its centre line, then written by one thread.
// By Burooj Rashid, from the Hion lens of his personal site, October 2026
// (personal-site, src/prism/shells/hion, main at 87b5138).
//
// In order: trace.ts whole, with its types stripped and joinLines left out (the
// pen writes one line); smooth() from wind.ts; the thread's colour, width,
// material and pace from pastel.ts and skein.ts; the bitmap read and the
// own-canvas writer from spun.ts; then the demo.
//
// Builds on T. Y. Zhang and C. Y. Suen, "A fast parallel algorithm for thinning
// digital patterns", Communications of the ACM 27(3), 1984.

/* ---------- trace.ts ---------- */

/** Trace: a word's letters as one thread's way.
 *
 * Pure functions over a bitmap of the word (1 = ink). The letters are
 * thinned to their centre lines (Zhang-Suen), the centre lines read as a
 * graph (ends, junctions, sharp corners and the foot of a round letter,
 * joined by runs), and each letter is drawn as one stroke through its
 * runs, depth first. Between letters the thread runs along a line under
 * their feet, straight down to it and straight up from it, as a hand
 * writes in one line. The rule that keeps letters legible: no thread
 * stands where a letter has no ink. A connector that would (the drop from
 * the top of an S, which reads as an I beside it; the rise into the end
 * of a C, which makes it a Q; the foot of an L bent down to the line) is
 * weighed against going back along what is already drawn to leave from a
 * lower node, and doubling back nearly always wins: drawn twice, a stroke
 * is still one line. Short spurs gone up and straight back are taken off.
 *
 * Punctuation is beads and loops, never a letter's stroke: a full stop is
 * a knot; the dot of a "!" is a ring, its bar a narrow loop above it (a
 * single line there is an I); a colon two rings; a mark hung clear of the
 * line (an apostrophe, a hyphen) is tied to the nearest letter and drawn
 * out from it and back.
 *
 * A heading of several lines is one thread as a weft goes (`joinLines`):
 * every other line is traced mirrored, so it runs back right to left, and
 * each line turns down into the next at the side, beyond both.
 *
 * Everything is in the bitmap's pixels; the caller scales and places the
 * way on the page. */

/** Zhang-Suen thinning, visiting only ink: a list of live pixels, kept
 * compact as they are cleared. */
function thin(mask, w, h) {
  const a = new Uint8Array(mask);
  let live = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (a[y * w + x]) live.push(y * w + x);
  for (let x = 0; x < w; x++) a[x] = a[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) a[y * w] = a[y * w + w - 1] = 0;
  const del = [];
  let changed = true;
  let guard = 200;
  while (changed && guard--) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      del.length = 0;
      for (const i of live) {
        if (!a[i]) continue;
        const p2 = a[i - w], p3 = a[i - w + 1], p4 = a[i + 1], p5 = a[i + w + 1];
        const p6 = a[i + w], p7 = a[i + w - 1], p8 = a[i - 1], p9 = a[i - w - 1];
        const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (b < 2 || b > 6) continue;
        let t = 0;
        if (!p2 && p3) t++;
        if (!p3 && p4) t++;
        if (!p4 && p5) t++;
        if (!p5 && p6) t++;
        if (!p6 && p7) t++;
        if (!p7 && p8) t++;
        if (!p8 && p9) t++;
        if (!p9 && p2) t++;
        if (t !== 1) continue;
        if (step === 0 ? p2 * p4 * p6 || p4 * p6 * p8 : p2 * p4 * p8 || p2 * p6 * p8) continue;
        del.push(i);
      }
      if (del.length) {
        changed = true;
        for (const i of del) a[i] = 0;
      }
    }
    if (changed) live = live.filter((i) => a[i]);
  }
  return a;
}

/** Neighbours of a skeleton pixel: the eight round it, but a diagonal is
 * not a neighbour where an orthogonal path between the two exists (no
 * triangles, so a line is a line). */
function neighbours(s, w, i) {
  const out = [];
  const u = s[i - w], d = s[i + w], l = s[i - 1], r = s[i + 1];
  if (u) out.push(i - w);
  if (s[i - w + 1] && !u && !r) out.push(i - w + 1);
  if (r) out.push(i + 1);
  if (s[i + w + 1] && !d && !r) out.push(i + w + 1);
  if (d) out.push(i + w);
  if (s[i + w - 1] && !d && !l) out.push(i + w - 1);
  if (l) out.push(i - 1);
  if (s[i - w - 1] && !u && !l) out.push(i - w - 1);
  return out;
}

/** How many neighbours a skeleton pixel has (as `neighbours` counts). */
function degree(s, w, i) {
  const u = s[i - w], d = s[i + w], l = s[i - 1], r = s[i + 1];
  return (
    u + d + l + r +
    (s[i - w + 1] && !u && !r ? 1 : 0) +
    (s[i + w + 1] && !d && !r ? 1 : 0) +
    (s[i + w - 1] && !d && !l ? 1 : 0) +
    (s[i - w - 1] && !u && !l ? 1 : 0)
  );
}

/** Take off spurs: runs from an end shorter than `max` that meet a
 * junction (thinning leaves them at corners). The border is clear. */
function prune(skel, w, max) {
  const s = new Uint8Array(skel);
  const n = s.length;
  const pixels = [];
  for (let i = w + 1; i < n - w - 1; i++) if (s[i]) pixels.push(i);
  const deg = new Uint8Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (const i of pixels) deg[i] = s[i] ? degree(s, w, i) : 0;
    for (const i of pixels) {
      if (!s[i] || deg[i] !== 1) continue;
      const chain = [i];
      let prev = -1;
      let cur = i;
      let junction = false;
      while (chain.length <= max) {
        const nb = neighbours(s, w, cur).filter((p) => p !== prev);
        if (nb.length !== 1) {
          junction = nb.length > 1;
          break;
        }
        if (deg[nb[0]] >= 3) {
          junction = true;
          break;
        }
        prev = cur;
        cur = nb[0];
        chain.push(cur);
      }
      if (junction && chain.length <= max) for (const c of chain) s[c] = 0;
    }
  }
  return s;
}

/** Split a run at its k-th pixel: a node there, and two runs. */
function splitEdge(e, k, nodes, edges, w) {
  const p = e.pts[k];
  const node = { id: nodes.length, x: p % w, y: Math.floor(p / w), members: [p], edges: [] };
  nodes.push(node);
  const b = e.b;
  const second = { a: node, b, pts: e.pts.slice(k) };
  e.pts = e.pts.slice(0, k + 1);
  e.b = node;
  node.edges.push(e, second);
  if (b === e.a) b.edges.push(second);
  else {
    const i = b.edges.indexOf(e);
    if (i >= 0) b.edges[i] = second;
    else b.edges.push(second);
  }
  edges.push(second);
  return node;
}

/** The skeleton as a graph: nodes (pixels not of degree 2, merged when
 * adjacent) and edges (runs between them), by connected component. A
 * ring without a node gets one at its lowest pixel; a letter whose
 * lowest point is partway along a run gets one there. A dot is a node
 * with no runs. */
function graph(s, w, h, short = 0) {
  const n = w * h;
  const nbs = new Map ();
  for (let i = w + 1; i < n - w - 1; i++) if (s[i]) nbs.set(i, neighbours(s, w, i));
  const comp = new Int32Array(n).fill(-1);
  const comps = [];
  for (const [i] of nbs) {
    if (comp[i] >= 0) continue;
    const id = comps.length;
    const pixels = [];
    const stack = [i];
    comp[i] = id;
    while (stack.length) {
      const p = stack.pop();
      pixels.push(p);
      for (const q of nbs.get(p)) {
        if (comp[q] < 0) {
          comp[q] = id;
          stack.push(q);
        }
      }
    }
    comps.push(pixels);
  }
  const nodeOf = new Int32Array(n).fill(-1);
  const nodes = [];
  const out = [];
  for (const pixels of comps) {
    // A dot thins to a pixel or two: kept, as a node with no runs.
    let nodePixels = pixels.filter((p) => nbs.get(p).length !== 2);
    if (!nodePixels.length) {
      let best = pixels[0];
      for (const p of pixels) {
        const py = Math.floor(p / w);
        const by = Math.floor(best / w);
        if (py > by || (py === by && p % w < best % w)) best = p;
      }
      nodePixels = [best];
    }
    const cnodes = [];
    for (const p of nodePixels) {
      if (nodeOf[p] >= 0) continue;
      const id = nodes.length;
      const members = [];
      const stack = [p];
      nodeOf[p] = id;
      while (stack.length) {
        const q = stack.pop();
        members.push(q);
        for (const r of nbs.get(q)) {
          if (nbs.get(r).length !== 2 && nodeOf[r] < 0) {
            nodeOf[r] = id;
            stack.push(r);
          }
        }
      }
      let sx = 0;
      let sy = 0;
      for (const m of members) {
        sx += m % w;
        sy += Math.floor(m / w);
      }
      const node = { id, x: sx / members.length, y: sy / members.length, members, edges: [] };
      nodes.push(node);
      cnodes.push(node);
    }
    const used = new Set();
    const edges = [];
    for (const node of cnodes) {
      for (const m of node.members) {
        for (const q of nbs.get(m)) {
          if (nodeOf[q] >= 0) {
            // Two nodes touching: the shortest of edges.
            if (nodeOf[q] !== node.id) {
              const key = Math.min(m, q) * n + Math.max(m, q);
              if (used.has(key)) continue;
              used.add(key);
              const e = { a: node, b: nodes[nodeOf[q]], pts: [m, q] };
              edges.push(e);
              node.edges.push(e);
              e.b.edges.push(e);
            }
            continue;
          }
          if (used.has(q)) continue;
          const pts = [m, q];
          used.add(q);
          let prev = m;
          let cur = q;
          let end = null;
          let guard = n;
          while (guard--) {
            const nb = nbs.get(cur).filter((r) => r !== prev);
            const toNode = nb.find((r) => nodeOf[r] >= 0);
            if (toNode !== undefined) {
              end = nodes[nodeOf[toNode]];
              pts.push(toNode);
              break;
            }
            const next = nb.find((r) => !used.has(r));
            if (next === undefined) break;
            used.add(next);
            pts.push(next);
            prev = cur;
            cur = next;
          }
          if (!end) continue;
          const e = { a: node, b: end, pts };
          edges.push(e);
          node.edges.push(e);
          if (end !== node) end.edges.push(e);
        }
      }
    }
    // Thinning splits a junction into two or three a pixel or two apart:
    // one node, not a stub between them.
    for (let merged = true; merged;) {
      merged = false;
      for (const e of edges) {
        if (e.a === e.b || e.pts.length - 1 >= short || e.a.edges.length < 3 || e.b.edges.length < 3) continue;
        const { a, b } = e;
        a.x = (a.x + b.x) / 2;
        a.y = (a.y + b.y) / 2;
        a.members.push(...b.members);
        for (const f of b.edges) {
          if (f === e) continue;
          if (f.a === b) f.a = a;
          if (f.b === b) f.b = a;
          if (!a.edges.includes(f)) a.edges.push(f);
        }
        const keep = (f) => f !== e && !(f.a === f.b && f.pts.length - 1 < short);
        a.edges = a.edges.filter(keep);
        edges.splice(0, edges.length, ...edges.filter(keep));
        cnodes.splice(cnodes.indexOf(b), 1);
        merged = true;
        break;
      }
    }
    // A sharp corner partway along a run (the foot of an L, the corners
    // of an E, a Z, an N) is a node too: the thread can come into the
    // letter or leave it there, where a stroke meets the line square.
    const reach = Math.max(3, Math.round(short * 1.5));
    const todo = edges.slice();
    while (todo.length) {
      const e = todo.pop();
      const p = e.pts;
      let at = -1;
      let sharpest = 0.35;
      for (let k = reach; k < p.length - reach; k++) {
        const ax = (p[k] % w) - (p[k - reach] % w);
        const ay = Math.floor(p[k] / w) - Math.floor(p[k - reach] / w);
        const bx = (p[k + reach] % w) - (p[k] % w);
        const by = Math.floor(p[k + reach] / w) - Math.floor(p[k] / w);
        const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
        if (cos < sharpest) {
          sharpest = cos;
          at = k;
        }
      }
      if (at < 0) continue;
      cnodes.push(splitEdge(e, at, nodes, edges, w));
      todo.push(e, edges[edges.length - 1]);
    }
    // The foot of a round letter (the bottom of a C, an S, a U) is
    // partway along a run: a node there, so the thread can come up into
    // the letter where it sits on the line rather than at a terminal.
    let low = null;
    for (const e of edges) {
      for (let k = 1; k < e.pts.length - 1; k++) {
        const y = Math.floor(e.pts[k] / w);
        if (!low || y > low.y) low = { e, k, y };
      }
    }
    const lowestNode = Math.max(...cnodes.map((nd) => nd.y));
    if (low && low.y > lowestNode + Math.max(2, short)) {
      // The middle of where it lies lowest: a flat bottom's first lowest
      // pixel is its corner, under a stem.
      const p = low.e.pts;
      let a = low.k;
      let b = low.k;
      while (a > 1 && Math.floor(p[a - 1] / w) >= low.y - 1) a--;
      while (b < p.length - 2 && Math.floor(p[b + 1] / w) >= low.y - 1) b++;
      cnodes.push(splitEdge(low.e, Math.round((a + b) / 2), nodes, edges, w));
    }
    // A bowl's bottom run between two corners (a U's cup, the lower bowl
    // of a D or a B), sitting on the line no lower than its corners: a node
    // in its middle too. Small letters have square corners there, and a
    // connector from a corner, straight under the stem above it, reads as
    // the stem run on down (a U becomes an H, a D a P); from the middle it
    // is a stalk under the bowl. Feet that end in a terminal (an L, an E)
    // keep theirs.
    else if (low) {
      const bottom = Math.max(...cnodes.map((nd) => nd.y));
      for (const e of edges.slice()) {
        if (e.a === e.b || e.a.edges.length < 2 || e.b.edges.length < 2) continue;
        let k = -1;
        let ky = -1;
        for (let j = 1; j < e.pts.length - 1; j++) {
          const y = Math.floor(e.pts[j] / w);
          if (y > ky) {
            ky = y;
            k = j;
          }
        }
        if (k < 0 || ky < bottom - Math.max(2, short)) continue;
        const x = e.pts[k] % w;
        const far = Math.max(4, short * 2.5);
        if (Math.abs(x - e.a.x) < far || Math.abs(x - e.b.x) < far) continue;
        // Its middle, where it lies on the line, rather than its lowest
        // pixel (a flat run's lowest is anywhere along it).
        let a = k;
        let b = k;
        while (a > 1 && Math.floor(e.pts[a - 1] / w) >= ky - 1) a--;
        while (b < e.pts.length - 2 && Math.floor(e.pts[b + 1] / w) >= ky - 1) b++;
        cnodes.push(splitEdge(e, Math.round((a + b) / 2), nodes, edges, w));
        break;
      }
    }
    let l = Infinity;
    let r = -Infinity;
    let t = Infinity;
    let b = -Infinity;
    for (const p of pixels) {
      const x = p % w;
      const y = Math.floor(p / w);
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
    }
    out.push({ nodes: cnodes, edges, box: { l, t, r, b } });
  }
  return out;
}

/** One stroke through a component from `start`: depth first, preferring
 * (by `prefer`, 1 or -1) the run whose far end is higher or lower, then
 * the one that continues the heading; back along a run when stuck; done
 * once every run is drawn. Also what it passed through (`stack`), so the
 * caller can go back down along what it drew to leave from a lower node. */
function stroke(comp, start, prefer, w) {
  const seen = new Set();
  const path = [];
  const total = comp.edges.length;
  let hx = 1;
  let hy = 0;
  const push = (pts) => {
    for (const p of pts) if (path[path.length - 1] !== p) path.push(p);
    if (pts.length >= 2) {
      const a = pts[pts.length - 2];
      const b = pts[pts.length - 1];
      const dx = (b % w) - (a % w);
      const dy = Math.floor(b / w) - Math.floor(a / w);
      const d = Math.hypot(dx, dy) || 1;
      hx = dx / d;
      hy = dy / d;
    }
  };
  const stack = [];
  let node = start;
  path.push(node.members[0]);
  for (;;) {
    let best = null;
    let bestScore = -Infinity;
    for (const e of node.edges) {
      if (seen.has(e)) continue;
      const far = e.a === node ? e.b : e.a;
      const pts = e.a === node ? e.pts : e.pts.slice().reverse();
      const a = pts[0];
      const b = pts[Math.min(pts.length - 1, 4)];
      const dx = (b % w) - (a % w);
      const dy = Math.floor(b / w) - Math.floor(a / w);
      const d = Math.hypot(dx, dy) || 1;
      const score = prefer * (node.y - far.y) * 2 + ((dx / d) * hx + (dy / d) * hy) * 6 + (e.a === e.b ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { far, pts, e };
      }
    }
    if (best) {
      seen.add(best.e);
      push(best.pts);
      stack.push({ node, pts: best.pts });
      node = best.far;
      if (seen.size === total) break;
      continue;
    }
    if (!stack.length) break;
    const back = stack.pop();
    push(back.pts.slice().reverse());
    node = back.node;
  }
  return { path, end: node, stack };
}

/** A closed stroke through a component: from its lowest node through
 * every run and back down along what it drew to where it began. */
function tour(comp, w) {
  const low = comp.nodes.reduce((a, b) => (b.y > a.y ? b : a));
  const { path, stack } = stroke(comp, low, 1, w);
  const back = [];
  for (let k = stack.length - 1; k >= 0; k--) back.push(...stack[k].pts.slice().reverse());
  return path.concat(back);
}

const length = (path, w) => {
  let len = 0;
  for (let k = 1; k < path.length; k++) len += Math.hypot((path[k] % w) - (path[k - 1] % w), Math.floor(path[k] / w) - Math.floor(path[k - 1] / w));
  return len;
};

/** What a straight drop from (x, y) to the letters' feet would show:
 * how much of it lies clear of the letter's own ink (read as a stroke of
 * its own: an I beside an S, the tail that makes a C a Q), and whether
 * it meets ink again after leaving it (crosses the letter). */
function drop(mask, w, x, y, base, width) {
  const band = Math.max(1, Math.round(width * 0.9));
  const x0 = Math.round(x);
  let bare = 0;
  let gap = 0;
  let cross = false;
  for (let yy = Math.round(y); yy < base; yy++) {
    let ink = false;
    for (let xx = Math.max(0, x0 - band); xx <= Math.min(w - 1, x0 + band) && !ink; xx++) ink = !!mask[yy * w + xx];
    if (ink) {
      if (gap > width * 1.2) cross = true;
      gap = 0;
    } else {
      bare++;
      gap++;
    }
  }
  return { bare, cross };
}

/** What a stretch of bare connector costs against thread drawn twice: a
 * stroke where the letter has none reads as another letter, while going
 * back along what is drawn only takes a moment longer. */
const BARE = 4;

/** The best stroke for a letter arriving from `from`, its feet at `base`:
 * up into it from the line and back down to it, with as little thread
 * standing where the letter has no ink as can be (it goes back along what
 * it has drawn instead), never crossing the letter, then as little thread
 * as that allows. Also whether each end is a terminal (where thinning ate
 * half a stroke). */
function letterStroke(comp, from, base, w, mask, width) {
  // A stroke that ends running across (the foot of an L, of an E): a
  // connector there bends it down, and the bend reads as the letter's.
  const across = (n) => {
    if (n.edges.length !== 1) return false;
    const e = n.edges[0];
    const pts = e.a === n ? e.pts : e.pts.slice().reverse();
    const q = pts[Math.min(pts.length - 1, Math.round(width * 2))];
    const dx = (pts[0] % w) - (q % w);
    const dy = Math.floor(pts[0] / w) - Math.floor(q / w);
    return Math.abs(dy) < Math.hypot(dx, dy) * 0.6;
  };
  // A corner with a stem straight up from it and the letter running on
  // across from it (the bottom of a U's, a D's stem): a connector there
  // reads as the stem run on down to the line.
  const stem = (n) => {
    if (n.edges.length !== 2) return false;
    let up = false;
    let side = false;
    for (const e of n.edges) {
      const pts = e.a === n ? e.pts : e.pts.slice().reverse();
      const q = pts[Math.min(pts.length - 1, Math.round(width * 2.5))];
      const dx = (q % w) - (pts[0] % w);
      const dy = Math.floor(q / w) - Math.floor(pts[0] / w);
      if (dy < 0 && Math.abs(dx) < -dy * 0.35) up = true;
      else if (Math.abs(dy) < Math.hypot(dx, dy) * 0.6) side = true;
    }
    return up && side;
  };
  // A terminal high in a letter that also has a node on the line (the top
  // of a U's stem): a drop from it runs down the stem and on past the
  // bowl, so the bowl reads as a bar across two stems (a U as an H).
  const tall = comp.box.b - comp.box.t;
  const footed = comp.nodes.some((n) => n.y >= comp.box.b - width * 2);
  const high = (n) => footed && n.edges.length === 1 && n.y < comp.box.t + tall * 0.35;
  const nodes = comp.nodes.slice().sort((p, q) => q.y - p.y);
  const starts = nodes.length > 8 ? nodes.slice(0, 6) : nodes;
  const costs = new Map ();
  const end = (n) => {
    let c = costs.get(n);
    if (c === undefined) {
      const d = drop(mask, w, n.x, n.y, base, width);
      c = d.cross ? 1e6 : (d.bare + (across(n) ? width * 3 : 0) + (stem(n) ? width * 3 : 0) + (high(n) ? tall * 0.6 : 0)) * BARE;
      costs.set(n, c);
    }
    return c;
  };
  let best = null;
  for (const start of starts) {
    const entry = end(start) + Math.abs(start.x - from[0]) * 0.15;
    for (const prefer of [1, -1]) {
      const run = stroke(comp, start, prefer, w);
      let len = length(run.path, w);
      // Leave from where it ends, or from a node it passed, back down
      // along what it drew to get there.
      let pick = { path: run.path, score: len + entry + end(run.end), end: run.end };
      const back = [];
      for (let k = run.stack.length - 1; k >= 0; k--) {
        const pts = run.stack[k].pts.slice().reverse();
        back.push(...pts);
        len += length(pts, w);
        const score = len + entry + end(run.stack[k].node);
        if (score < pick.score) pick = { path: run.path.concat(back), score, end: run.stack[k].node };
      }
      if (!best || pick.score < best.score) best = { ...pick, start };
    }
  }
  const b = best;
  return { path: b.path, open: [b.start.edges.length === 1, b.end.edges.length === 1] };
}

const median = (xs) => {
  const s = xs.slice().sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** Thinning eats half a stroke's width at a terminal: put it back, unless
 * that runs into a neighbour. Only at a terminal: at a corner or a
 * junction it would be a stub. */
function extendEnds(path, by, others, clear, open) {
  if (path.length < 4) return;
  const ext = (a, b) => {
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    return [a[0] + ((a[0] - b[0]) / d) * by, a[1] + ((a[1] - b[1]) / d) * by];
  };
  const free = ([x, y]) => !others.some((b) => x > b.l - clear && x < b.r + clear && y > b.t - clear && y < b.b + clear);
  const head = ext(path[0], path[3]);
  const tail = ext(path[path.length - 1], path[path.length - 4]);
  if (open[0] && free(head)) path.unshift(head);
  if (open[1] && free(tail)) path.push(tail);
}

/** Take short out-and-back excursions off a stroke (a spur thinning left
 * at a flared end or a corner, gone up and straight back): smoothed, each
 * would be a little loop. `max` is the longest taken off (px, one way). */
function trim(path, max) {
  const out = path.slice();
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  for (let j = 1; j < out.length - 1; j++) {
    let k = 0;
    while (j - k - 1 >= 0 && j + k + 1 < out.length && same(out[j - k - 1], out[j + k + 1])) k++;
    if (k === 0 || k > max) continue;
    out.splice(j - k + 1, 2 * k);
    j = Math.max(0, j - k - 1);
  }
  return out;
}

/** A polyline at roughly `step` spacing, ends kept. */
function decimate(pts, step) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc >= step) {
      out.push(pts[i]);
      acc = 0;
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Pixels on the straight line from a to b. */
function pixelLine(a, b, w) {
  const x0 = a % w;
  const y0 = Math.floor(a / w);
  const x1 = b % w;
  const y1 = Math.floor(b / w);
  const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
  const out = [];
  for (let i = 0; i <= n; i++) out.push(Math.round(y0 + ((y1 - y0) * i) / n) * w + Math.round(x0 + ((x1 - x0) * i) / n));
  return out;
}

/** Tie a mark that hangs clear of the line (an apostrophe, a hyphen) to
 * a letter: a short run from the nearest point of the letter to the
 * nearest end of the mark. The thread goes out to it from the letter and
 * back along it, and no stroke stands for it in the gap. */
function attach(host, mark, extra, w) {
  const best = { d: Infinity, p: -1, e: null, k: -1, node: null, m: null };
  for (const m of mark.nodes) {
    const consider = (p, e, k, node) => {
      const d = Math.hypot((p % w) - m.x, Math.floor(p / w) - m.y);
      if (d < best.d) Object.assign(best, { d, p, e, k, node, m });
    };
    for (const e of host.edges) e.pts.forEach((p, k) => consider(p, e, k, null));
    for (const nd of host.nodes) for (const p of nd.members) consider(p, null, -1, nd);
  }
  const { e, k, m } = best;
  if (!m) return;
  let at;
  if (best.node) at = best.node;
  else if (!e) return;
  else if (k === 0) at = e.a;
  else if (k === e.pts.length - 1) at = e.b;
  else {
    at = splitEdge(e, k, extra, host.edges, w);
    host.nodes.push(at);
  }
  const bridge = { a: at, b: m, pts: pixelLine(best.p, m.members[0], w) };
  at.edges.push(bridge);
  m.edges.push(bridge);
  host.nodes.push(...mark.nodes);
  host.edges.push(...mark.edges, bridge);
  host.box = {
    l: Math.min(host.box.l, mark.box.l),
    t: Math.min(host.box.t, mark.box.t),
    r: Math.max(host.box.r, mark.box.r),
    b: Math.max(host.box.b, mark.box.b),
  };
}

/** An arc round (cx, cy) from angle a0 through `sweep` (radians; a
 * quarter turn on is downward). */
function arc(cx, cy, r, a0, sweep) {
  const n = Math.max(8, Math.ceil((Math.abs(sweep) * r) / 1.5));
  const out = [];
  for (let k = 0; k <= n; k++) {
    const a = a0 + (sweep * k) / n;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

const BELOW = Math.PI / 2;
const ABOVE = -Math.PI / 2;

/** The bar of a "!" as a narrow loop: from its tip up one side, round its
 * head and down the other. A single line there would be an I. */
function teardrop(x, top, tip, r) {
  const out = [];
  const cy = top + r;
  const n = 10;
  for (let k = 0; k <= n; k++) out.push([x - r * Math.sqrt(k / n), tip + (cy - tip) * (k / n)]);
  out.push(...arc(x, cy, r, Math.PI, Math.PI).slice(1, -1));
  for (let k = n; k >= 0; k--) out.push([x + r * Math.sqrt(k / n), tip + (cy - tip) * (k / n)]);
  return out;
}

/** Trace a word. `lead`: how far before the first letter the thread
 * begins, `tail` how far past the last it runs, and `thread` how wide the
 * thread that writes it is (bitmap px: a bead or a loop is never smaller
 * than the thread can draw open). Null when there is nothing to trace.
 *
 * Letters are strokes; punctuation is beads and loops, so it never reads
 * as a letter: a full stop is a knot tied where it sits; the dot of a "!"
 * (or "?", or the foot of a ":") a ring the thread comes up into, goes
 * on up from to draw what is above it (the bar of a "!" as a narrow loop,
 * the hook of a "?", the colon's other ring) and comes back down to; a
 * mark hung clear of the line (an apostrophe, a hyphen) is tied to the
 * nearest letter and drawn out from it and back.
 *
 * `spur` (added for this pen, from the slider): the longest spur taken
 * off, bitmap px. Left out, it is the original rule. */
function traceWord(mask, w, h, lead, tail, thread = 0, spur) {
  let ink = 0;
  for (let i = 0; i < mask.length; i++) ink += mask[i];
  if (ink < 12) return null;
  let s = thin(mask, w, h);
  let spine = 0;
  for (let i = 0; i < s.length; i++) spine += s[i];
  if (!spine) return null;
  const width = ink / spine;
  s = prune(s, w, spur ?? Math.max(2, Math.round(width * 1.4)));
  const comps = graph(s, w, h, Math.max(2, Math.round(width * 0.8))).sort((a, b) => a.box.l - b.box.l);
  if (!comps.length) return null;
  const small = (c) => c.box.r - c.box.l < width * 2.6 && c.box.b - c.box.t < width * 2.6;
  const body = comps.some((c) => !small(c)) ? comps.filter((c) => !small(c)) : comps;
  const base = median(body.map((c) => c.box.b));
  const cap = Math.max(width * 3, base - Math.min(...body.map((c) => c.box.t)));
  // Under their feet, with room between for the thread to read as its own.
  const line = base + Math.max(width * 2.2, thread * 2.6);
  const centre = (c) => [(c.box.l + c.box.r) / 2, (c.box.t + c.box.b) / 2];
  const bead = (c) => Math.max(width * 1.2, thread * 0.9, (c.box.r - c.box.l) / 2 + width * 0.4);
  // A dot with something over it (a "!", a "?", a ":"): one mark.
  const over = new Map ();
  for (const d of comps) {
    if (!small(d) || d.box.b < base - cap * 0.45) continue;
    const [cx] = centre(d);
    const u = comps.find(
      (o) =>
        o !== d &&
        !over.has(o) &&
        o.box.b < d.box.t - width * 0.5 &&
        d.box.t - o.box.b < cap * 0.8 &&
        cx > o.box.l - width &&
        cx < o.box.r + width,
    );
    if (u) over.set(d, u);
  }
  const tops = new Set(over.values());
  // Marks clear of the line, tied to the nearest letter.
  const letters = [];
  const marks = [];
  for (const c of comps) {
    if (over.has(c) || tops.has(c)) continue;
    if (c.box.b < base - cap * 0.25 && (small(c) || c.box.b - c.box.t < cap * 0.55)) marks.push(c);
    else letters.push(c);
  }
  const extra = [];
  for (const m of marks) {
    let host = null;
    let gap = Infinity;
    for (const c of letters) {
      if (small(c) || !c.edges.length) continue;
      const g = Math.max(c.box.l - m.box.r, m.box.l - c.box.r, 0);
      if (g < gap) {
        gap = g;
        host = c;
      }
    }
    if (host && gap < cap * 0.6) attach(host, m, extra, w);
    else letters.push(m);
  }
  const toPt = (p) => [p % w, Math.floor(p / w)];
  const pieces = [];
  for (const c of letters) {
    if (!c.edges.length) {
      // A dot on the line: a knot tied where it sits.
      const [cx, cy] = centre(c);
      const r = bead(c);
      pieces.push({ box: c.box, make: () => arc(cx, cy, r, BELOW, Math.PI * 2.15) });
      continue;
    }
    pieces.push({
      box: c.box,
      make: (prev) => {
        const { path, open } = letterStroke(c, prev, base, w, mask, width);
        const pts = trim(path.map(toPt), width * 2.5);
        extendEnds(pts, width * 0.5, comps.filter((o) => o !== c).map((o) => o.box), width * 1.6, open);
        return pts;
      },
    });
  }
  for (const [d, u] of over) {
    const [cx, cy] = centre(d);
    const r = bead(d);
    const box = { l: Math.min(d.box.l, u.box.l), t: u.box.t, r: Math.max(d.box.r, u.box.r), b: d.box.b };
    pieces.push({
      box,
      make: () => {
        // Up into the ring from below, round, on up from its top...
        const pts = arc(cx, cy, r, BELOW, Math.PI * 3);
        if (small(u) || !u.edges.length) {
          const [ux, uy] = centre(u);
          pts.push(...arc(ux, uy, bead(u), BELOW, Math.PI * 2));
        } else if (u.edges.length === 1 && u.box.r - u.box.l < width * 2.6 && u.box.b - u.box.t > width * 2.5) {
          pts.push(...teardrop((u.box.l + u.box.r) / 2, u.box.t, u.box.b, Math.max(width * 1.15, thread * 0.9, (u.box.r - u.box.l) / 2 + width * 0.5)));
        } else pts.push(...tour(u, w).map(toPt));
        // ...and back down to it, round its far side, and down.
        pts.push(...arc(cx, cy, r, ABOVE, Math.PI));
        return pts;
      },
    });
  }
  pieces.sort((a, b) => a.box.l - b.box.l);
  // Assemble: along the line, straight up into each, through it, straight
  // down, and on.
  const pts = [];
  const push = (...ps) => {
    for (const p of ps) {
      const q = pts[pts.length - 1];
      if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5) pts.push(p);
    }
  };
  let prev = [-lead, line];
  let last = null;
  for (const piece of pieces) {
    const path = piece.make(prev);
    const p0 = path[0];
    if (last) {
      if (last[1] < line - width) push([last[0], (last[1] + line) / 2], [last[0], line]);
      if (p0[1] < line - width) push([p0[0], line], [p0[0], (p0[1] + line) / 2]);
    } else {
      push([Math.min(p0[0], piece.box.l) - lead, line]);
      if (p0[1] < line - width) push([p0[0], line], [p0[0], (p0[1] + line) / 2]);
    }
    for (const p of decimate(path, Math.max(2.5, width * 0.9))) push(p);
    last = path[path.length - 1];
    prev = last;
  }
  if (last) {
    if (last[1] < line - width) push([last[0], line]);
    push([last[0] + tail * 0.5, line + 1], [last[0] + tail, line + 3]);
  }
  return { way: pts, width, line };
}

/* ---------- wind.ts ---------- */

/** A smooth curve through points (Catmull-Rom), resampled every `step` px. */
function smooth(points, step = 4) {
  if (points.length < 2) return points.slice();
  const dense = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(2, Math.ceil(len / 2));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const t2 = t * t;
      const t3 = t2 * t;
      dense.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  dense.push(points[n - 1]);
  // Even steps along it.
  const out = [dense[0]];
  let carry = 0;
  for (let i = 1; i < dense.length; i++) {
    const [ax, ay] = dense[i - 1];
    const [bx, by] = dense[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (!seg) continue;
    let d = step - carry;
    while (d <= seg) {
      out.push([ax + ((bx - ax) * d) / seg, ay + ((by - ay) * d) / seg]);
      d += step;
    }
    carry = seg - (d - step);
  }
  const last = dense[dense.length - 1];
  const end = out[out.length - 1];
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > step * 0.3) out.push(last);
  return out;
}

/* ---------- pastel.ts and skein.ts: the one thread ---------- */

/** The two hion colours and the light at their heart. */
const RGB = {
  c: [79, 233, 245],
  m: [255, 92, 200],
  cl: [214, 251, 255],
  ml: [255, 216, 241],
  k: [6, 4, 8],
};
const css = (tone, alpha = 1) => `rgba(${RGB[tone].join(",")},${alpha})`;

/** The one width of every thread on a Hion screen (css px): the hions,
 * the ground, what hangs from them, the line at the top, a hover loop.
 * Brightness differs by kind; width never. */
const THREAD = 3;

/** How a heading is written: at a hand's pace for letters its size (a
 * few capitals a second, so larger letters go faster), every heading in
 * one to three seconds and every label in under two; the warm run
 * behind the head about a capital long. */
function writing(spun, total) {
  // A label (small, and there are many) is a quick hand: a screen is not
  // left half written.
  const small = spun.size < 30;
  const time = Math.max(small ? 0.6 : 1.1, Math.min(small ? 1.6 : 3, total / (spun.size * (small ? 16 : 11))));
  return { speed: total / time, tail: Math.max(22, Math.min(70, spun.size * 1.1)) };
}

/** The colour of a thread at a strength, over black paper: the hue
 * dimmed, not made see-through, so pieces of one thread meet without a
 * seam and nothing shows through. */
function tone(hue, strength, pale = 0) {
  const [r, g, b] = RGB[hue];
  const [lr, lg, lb] = RGB[hue === "c" ? "cl" : "ml"];
  const k = Math.max(0, Math.min(1, strength));
  return `rgb(${((r + (lr - r) * pale) * k) | 0} ${((g + (lg - g) * pale) * k) | 0} ${((b + (lb - b) * pale) * k) | 0})`;
}

/** One run of thread, the one way every thread is drawn: one smooth
 * line of the hue at the thread's strength, flat light, no glow and no
 * taper (a thread is as strong at its ends as along it). `pts` are x,y
 * pairs. */
function strokeRun(ctx, hue, w, pts, base) {
  const n = pts.length / 2;
  if (n < 2 || base <= 0) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let k = 1; k < n; k++) ctx.lineTo(pts[k * 2], pts[k * 2 + 1]);
  ctx.strokeStyle = tone(hue, base);
  ctx.lineWidth = w;
  ctx.stroke();
}

/** The one material, lent to a heading written on a canvas of its own. */
const material = {
  run: strokeRun,
  pace: (spun, total) => ({ w: THREAD, ...writing(spun, total) }),
};

/* ---------- spun.ts: the word read off as a bitmap, and written ---------- */

/** How long the face may take (ms). */
const FONT_WAIT = 2500;
/** How long after the last resize the word is traced again (ms). */
const RESIZE_WAIT = 220;
/** How many traces are kept. */
const TRACED = 400;

/** What a heading of this size is drawn at (measure): large enough that
 * a stroke is about five pixels, which thins cleanly; a big word is drawn
 * as it is. `room`: the margin round it. */
function setting(size) {
  return { scale: Math.max(1, Math.min(4, 5 / (size * 0.058))), room: Math.round(size * 0.12) + 6 };
}

/** One line's letters as a bitmap (traceLine's read): 1 where the alpha
 * is over 128. Bitmap px. Null when there is nothing to draw on. */
function bitmap(text, o) {
  const { scale, room } = setting(o.size);
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  probe.font = o.font;
  if ("letterSpacing" in probe) probe.letterSpacing = o.spacing;
  const width = probe.measureText(text).width;
  const w = Math.ceil((width + room * 2) * scale);
  const h = Math.ceil((o.size * 1.4 + room * 2) * scale);
  if (w < 4 || h < 4 || w * h > 4e6) return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.font = o.font;
  if ("letterSpacing" in ctx) ctx.letterSpacing = o.spacing;
  ctx.fillStyle = "#000";
  ctx.textBaseline = "alphabetic";
  // Room above the baseline for the capitals, below for a tail.
  ctx.fillText(text, room, o.size * 1.05 + room);
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 128 ? 1 : 0;
  return { mask, w, h, scale, room };
}

/** Lines already traced, by everything that makes the bitmap (here, and
 * the spur length): asking again costs a lookup. */
const traced = new Map();
function recall(key, make) {
  let trace = traced.get(key);
  if (trace === undefined) {
    trace = make();
    traced.set(key, trace);
    if (traced.size > TRACED) traced.delete(traced.keys().next().value);
  }
  return trace;
}

/* ---------- The demo ---------- */

const HUE = "c";
const FACE = '"Aboreto", Georgia, serif';
const FALLBACK = "Georgia, serif";
/** The word is set as large as its plate allows, between these (css px). */
const LARGEST = 96;
const LEAST = 40;
/** How far before the word the thread comes in along the line (writeLocal, css px). */
const LEAD = 36;
/** Round what each plate shows (css px). */
const MARGIN = 14;

const $ = (id) => document.getElementById(id);
const form = $("controls");
const input = $("word");
const slider = $("spur");
const spurOut = $("spur-out");
const autoButton = $("spur-auto");
const writeButton = $("write");
const readout = $("readout");
const plates = { ink: $("p-ink"), thin: $("p-thin"), pruned: $("p-pruned"), thread: $("p-thread") };
const plateBox = plates.thread.parentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const dpr = Math.min(devicePixelRatio || 1, 2);
const INK = [205, 240, 245];

/** The face, once it has loaded or is late. */
let family = null;
let faceNote = "";
let spurAuto = true;
/** Everything about the word on show. */
let word = null;
let laidWidth = 0;
let frame = 0;
/** A thread waiting for its plate to come into sight. */
let pending = false;
let inSight = false;

/** As large as the plate allows. */
function sizeFor(text) {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return LARGEST;
  probe.font = `400 ${LARGEST}px ${family}`;
  if ("letterSpacing" in probe) probe.letterSpacing = `${LARGEST * 0.02}px`;
  const set = probe.measureText(text).width;
  const room = plateBox.clientWidth - (LEAD + 16 + 28 + MARGIN * 2 + 8);
  return Math.max(LEAST, Math.min(LARGEST, Math.floor((LARGEST * room) / Math.max(1, set))));
}

/** The word in the field, drawn, thinned, pruned and traced. */
function compute() {
  const text = input.value.trim();
  if (!text || !family) return null;
  const size = sizeFor(text);
  const font = `400 ${size}px ${family}`;
  // Hion's display track, 0.02em.
  const spacing = `${(size * 0.02).toFixed(2)}px`;
  const bm = bitmap(text, { font, spacing, size });
  if (!bm) return { text, size, font, spacing, bm: null };
  const { mask, w, h, scale } = bm;
  let ink = 0;
  for (let i = 0; i < mask.length; i++) ink += mask[i];
  const skel = thin(mask, w, h);
  let spine = 0;
  for (let i = 0; i < skel.length; i++) spine += skel[i];
  const width = spine ? ink / spine : 0;
  // traceWord's own rule: about one and a half stroke widths.
  const auto = Math.max(2, Math.round(width * 1.4));
  const spur = spurAuto ? auto : Number(slider.value);
  if (spurAuto) slider.value = String(auto);
  const pruned = prune(skel, w, spur);
  let off = 0;
  for (let i = 0; i < skel.length; i++) if (skel[i] && !pruned[i]) off++;
  const key = [font, spacing, scale, text, spur].join("|");
  const trace = recall(key, () => traceWord(mask, w, h, 16 * scale, 28 * scale, THREAD * scale, spur));
  // The way in the plate's px, in along the line from a little before the
  // word (writeLocal), smoothed.
  let way = null;
  let arcs = null;
  let total = 0;
  let pace = null;
  if (trace && trace.way.length >= 4) {
    const pts = trace.way.map(([x, y]) => [x / scale, y / scale]);
    way = smooth([[pts[0][0] - LEAD, pts[0][1] + 2], ...pts], 4);
    arcs = [0];
    for (let k = 1; k < way.length; k++) arcs.push(arcs[k - 1] + Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]));
    total = arcs[arcs.length - 1];
    pace = material.pace({ size }, total);
  }
  // One frame for all four plates: the ink and the thread, with a margin.
  let l = Infinity;
  let t = Infinity;
  let r = -Infinity;
  let b = -Infinity;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
    }
  }
  if (l > r) [l, t, r, b] = [0, 0, w, h];
  l /= scale;
  t /= scale;
  r = (r + 1) / scale;
  b = (b + 1) / scale;
  for (const [x, y] of way ?? []) {
    l = Math.min(l, x - THREAD);
    r = Math.max(r, x + THREAD);
    t = Math.min(t, y - THREAD);
    b = Math.max(b, y + THREAD);
  }
  const box = { l: Math.floor(l - MARGIN), t: Math.floor(t - MARGIN), r: Math.ceil(r + MARGIN), b: Math.ceil(b + MARGIN) };
  return { text, size, font, spacing, bm, ink, skel, spine, width, auto, spur, pruned, off, way, arcs, total, pace, box, ctx: null };
}

/** A plate the size of the word's frame, its context in plate px with the
 * bitmap's corner (over its scale) at 0,0. */
function sizePlate(canvas, box) {
  const cw = box.r - box.l;
  const ch = box.b - box.t;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, -box.l * dpr, -box.t * dpr);
  return ctx;
}

/** A plate of pixels: each layer's pixels in its colour, later over earlier. */
function pixels(canvas, layers) {
  const { bm, box } = word;
  const ctx = sizePlate(canvas, box);
  if (!ctx) return;
  const img = new ImageData(bm.w, bm.h);
  const d = img.data;
  for (const { px, rgb, a } of layers) {
    for (let i = 0; i < px.length; i++) {
      if (!px[i]) continue;
      d[i * 4] = rgb[0];
      d[i * 4 + 1] = rgb[1];
      d[i * 4 + 2] = rgb[2];
      d[i * 4 + 3] = Math.round(a * 255);
    }
  }
  const off = document.createElement("canvas");
  off.width = bm.w;
  off.height = bm.h;
  const octx = off.getContext("2d");
  if (!octx) return;
  octx.putImageData(img, 0, 0);
  // A device pixel or more to a bitmap pixel: crisp blocks. Less (a small
  // word is drawn up to four times over): smoothed, so a one-pixel line
  // does not drop out.
  ctx.imageSmoothingEnabled = dpr / bm.scale < 1;
  ctx.drawImage(off, 0, 0, bm.w / bm.scale, bm.h / bm.scale);
}

function blank(canvas) {
  canvas.width = 0;
  canvas.height = 0;
  canvas.style.width = "0px";
  canvas.style.height = "0px";
}

function draw() {
  if (!word?.bm) {
    for (const canvas of Object.values(plates)) blank(canvas);
    return;
  }
  const { bm, skel, pruned, text } = word;
  pixels(plates.ink, [{ px: bm.mask, rgb: INK, a: 0.9 }]);
  pixels(plates.thin, [
    { px: bm.mask, rgb: INK, a: 0.14 },
    { px: skel, rgb: RGB.c, a: 1 },
  ]);
  // The whole centre line in magenta, what is kept over it in cyan: what
  // shows magenta comes off.
  pixels(plates.pruned, [
    { px: bm.mask, rgb: INK, a: 0.14 },
    { px: skel, rgb: RGB.m, a: 1 },
    { px: pruned, rgb: RGB.c, a: 1 },
  ]);
  word.ctx = sizePlate(plates.thread, word.box);
  plates.ink.setAttribute("aria-label", `“${text}” drawn and read back as a bitmap`);
  plates.thin.setAttribute("aria-label", `“${text}” thinned to its centre line, one pixel wide`);
  plates.pruned.setAttribute("aria-label", `The centre line of “${text}” with its short spurs marked`);
  plates.thread.setAttribute("aria-label", word.way ? `“${text}” written by one thread` : `“${text}” in chalk: nothing to trace`);
}

/** Where along the way s is. */
function at(s) {
  const { way, arcs } = word;
  let i = 1;
  while (i < arcs.length - 1 && arcs[i] < s) i++;
  const u = (s - arcs[i - 1]) / (arcs[i] - arcs[i - 1] || 1);
  return [way[i - 1][0] + (way[i][0] - way[i - 1][0]) * u, way[i - 1][1] + (way[i][1] - way[i - 1][1]) * u];
}

/** Written up to s, as it will lie: one line, no hot head, no glow. */
function paint(s) {
  const { ctx, box, way, arcs, total, pace } = word;
  ctx.clearRect(box.l, box.t, box.r - box.l, box.b - box.t);
  const pts = [];
  for (let k = 0; k < way.length && arcs[k] <= s; k++) pts.push(way[k][0], way[k][1]);
  if (s > 0 && s < total) pts.push(...at(s));
  if (pts.length >= 4) material.run(ctx, HUE, pace.w, pts, 1);
}

/** Nothing the thread can write: the word in chalk instead. */
function chalk() {
  const { ctx, box, bm, text, font, spacing, size } = word;
  ctx.clearRect(box.l, box.t, box.r - box.l, box.b - box.t);
  ctx.font = font;
  if ("letterSpacing" in ctx) ctx.letterSpacing = spacing;
  ctx.fillStyle = css(HUE, 0.62);
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, bm.room, size * 1.05 + bm.room);
}

/** Write the word on its plate: at a hand's pace, or settled at once. */
function write(settled = still.matches) {
  cancelAnimationFrame(frame);
  frame = 0;
  pending = false;
  buttons();
  if (!word?.ctx) return;
  if (!word.way) {
    chalk();
    return;
  }
  if (settled) {
    paint(word.total);
    return;
  }
  const { total, pace } = word;
  let s = 0;
  let last = 0;
  const step = (now) => {
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    if (s < total) {
      // Eased in and out, nearly steady between.
      const ease = Math.min(1, 0.35 + s / 60, 0.35 + (total - s) / 80);
      s = Math.min(total, s + (pace.speed * ease * (0.92 + 0.08 * Math.sin(now * 0.0021)) * dt) / 1000);
    }
    paint(s);
    frame = s < total ? requestAnimationFrame(step) : 0;
    if (!frame) buttons();
  };
  frame = requestAnimationFrame(step);
  buttons();
}

function buttons() {
  autoButton.disabled = spurAuto;
  if (still.matches) {
    writeButton.disabled = true;
    writeButton.textContent = "Written whole";
    writeButton.title = "Reduced motion: the thread is shown settled";
  } else {
    writeButton.disabled = !word?.way || frame !== 0;
    writeButton.textContent = frame ? "Writing" : "Write it";
    writeButton.removeAttribute("title");
  }
}

function status() {
  spurOut.value = slider.value;
  spurOut.textContent = slider.value;
  buttons();
  if (!family) {
    readout.textContent = "Waiting for Aboreto…";
    return;
  }
  if (!word) {
    readout.textContent = "Type a word to trace it.";
    return;
  }
  if (!word.bm) {
    readout.textContent = "Too large to draw.";
    return;
  }
  const n = (v) => Math.round(v).toLocaleString("en");
  const parts = [
    `${n(word.ink)} px of ink`,
    `${n(word.spine)} px of centre line`,
    `stroke about ${word.width.toFixed(1)} px`,
    `${n(word.off)} spur pixels off${spurAuto ? " (auto length)" : ""}`,
    word.way ? `${n(word.total)} px of thread in ${(word.total / word.pace.speed).toFixed(1)} s` : "nothing to trace, so chalk",
    `set at ${word.size} px, drawn ×${word.bm.scale.toFixed(2)}`,
  ];
  if (faceNote) parts.push(faceNote);
  readout.textContent = parts.join(" · ");
}

/** Trace the word again and lay it out; write it ("write") when its plate
 * is in sight, or show it settled. */
function refresh(how) {
  cancelAnimationFrame(frame);
  frame = 0;
  word = compute();
  laidWidth = plateBox.clientWidth;
  draw();
  status();
  if (!word?.ctx) return;
  if (how === "settled" || still.matches) write(true);
  else if (inSight) write(false);
  else {
    // Begun when it comes into sight.
    word.ctx.clearRect(word.box.l, word.box.t, word.box.r - word.box.l, word.box.b - word.box.t);
    pending = true;
  }
}

/** One refresh a frame, however many events. */
let queued = null;
function schedule(how) {
  if (queued) {
    if (how === "write") queued = how;
    return;
  }
  queued = how;
  requestAnimationFrame(() => {
    const next = queued;
    queued = null;
    refresh(next);
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  refresh("write");
});
input.addEventListener("input", () => schedule("write"));
slider.addEventListener("input", () => {
  spurAuto = false;
  schedule("settled");
});
autoButton.addEventListener("click", () => {
  spurAuto = true;
  refresh("settled");
});
writeButton.addEventListener("click", () => write(false));
for (const chip of document.querySelectorAll("[data-word]")) {
  chip.addEventListener("click", () => {
    input.value = chip.dataset.word;
    refresh("write");
  });
}
still.addEventListener("change", () => {
  if (still.matches && word?.ctx) write(true);
  buttons();
});

// The thread is written when its plate comes into sight.
const sight = new IntersectionObserver(
  ([entry]) => {
    inSight = entry.isIntersecting;
    if (inSight && pending) write(false);
  },
  { threshold: 0.5 },
);
sight.observe(plates.thread.closest(".stage"));

// Laid out anew: traced again, settled, once the window has stopped moving.
let resizing = 0;
new ResizeObserver(() => {
  if (!family || plateBox.clientWidth === laidWidth) return;
  clearTimeout(resizing);
  resizing = window.setTimeout(() => {
    if (plateBox.clientWidth !== laidWidth) refresh("settled");
  }, RESIZE_WAIT);
}).observe(plateBox);

// The letters have to be the real face. Late or missing, the pen traces
// the fallback and says so; the face arriving later is traced again.
status();
let given = false;
const late = window.setTimeout(() => {
  given = true;
  family = FALLBACK;
  faceNote = "Aboreto was late, so this is Georgia";
  refresh("write");
}, FONT_WAIT);
document.fonts.load(`40px ${FACE}`, "A").then(
  (faces) => {
    clearTimeout(late);
    if (!faces.length) {
      if (given) return;
      given = true;
      family = FALLBACK;
      faceNote = "Aboreto did not load, so this is Georgia";
      refresh("write");
      return;
    }
    family = FACE;
    faceNote = "";
    refresh(given ? "settled" : "write");
  },
  () => {
    clearTimeout(late);
    if (given) return;
    given = true;
    family = FALLBACK;
    faceNote = "Aboreto did not load, so this is Georgia";
    refresh("write");
  },
);
