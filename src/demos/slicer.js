import './slicer.css';

// A tiny slicer. Each shape gives, for a height z (mm), the 2D signed distance d(x, y)
// of its slice (negative inside). Slicing = marching squares on a 64 × 64 grid per
// layer; the toolpath per layer = wall loops + infill, chained into one path.

const L = 10.6;            // half-width of the build area shown (mm)
const N = 64;              // grid cells per side
const NP = N + 1;
const CELL = (2 * L) / N;
const LINE_W = 0.6;        // extrusion width (mm), a common bioprinting needle
const SPEED = 10;          // mm/s while extruding (time estimate)
const TRAVEL = 30;         // mm/s while moving without extruding
const WALL = 1, INFILL = 2; // segment kinds (0 = travel)

const circ = (x, y, cx, r) => Math.sqrt((x - cx) ** 2 + y * y) - r;
const shell = (d, wall) => Math.max(d, -d - wall); // hollow: keep a band `wall` thick
const SHAPES = {
  vessel: { // hollow tube whose radius swells and narrows with height
    label: 'Vessel', h: 20,
    at: (z) => { const r = 6 + 1.6 * Math.sin(z * 0.32 + 0.5); return (x, y) => shell(circ(x, y, 0, r), 2.6); },
  },
  sphere: { label: 'Sphere', h: 19, at: (z) => { const r = Math.sqrt(Math.max(0, 90.25 - (z - 9.5) ** 2)); return (x, y) => circ(x, y, 0, r); } },
  torus: { // ring of tube radius 3.6 around a 6.2 mm circle
    label: 'Torus', h: 7.2,
    at: (z) => { const w = Math.sqrt(Math.max(0, 12.96 - (z - 3.6) ** 2)); return (x, y) => Math.abs(Math.sqrt(x * x + y * y) - 6.2) - w; },
  },
  branch: { // one hollow trunk that splits into two narrowing branches (a Y)
    label: 'Branch', h: 20,
    at: (z) => {
      const t = Math.max(0, (z - 7) / 13);
      const b = 6.2 * t ** 0.85, r = 4.4 - 1.2 * t;
      return (x, y) => shell(Math.min(circ(x, y, -b, r), circ(x, y, b, r)), 2.2);
    },
  },
};
const PATTERNS = { lines: 'Lines', grid: 'Grid', concentric: 'Concentric' };

// ---- Marching squares ---------------------------------------------------------------
// Crossing points live on grid edges (horizontal edges first, then vertical); every
// edge point joins exactly two cells, so linking them gives closed loops.
const EDGES = 2 * NP * NP;
const nb = new Int32Array(EDGES * 2).fill(-1); // the two neighbours of each edge point
const pts = new Float32Array(EDGES * 2);
const seen = new Uint8Array(EDGES);              // 1 = has a point, 2 = walked
const keys = [];
// Cell edges: 0 bottom, 1 right, 2 top, 3 left. Pairs per corner case (5, 10 = saddles).
const CASES = [[], [3, 0], [0, 1], [3, 1], [1, 2], null, [0, 2], [3, 2], [2, 3], [0, 2], null, [1, 2], [3, 1], [0, 1], [3, 0], []];

function contours(g, c) {
  keys.length = 0;
  const edge = (i, j, e) => {
    let k, a, b, x, y, t;
    if (e === 0 || e === 2) {
      const jj = e === 2 ? j + 1 : j;
      k = jj * NP + i; a = g[k]; b = g[k + 1];
      t = (c - a) / (b - a); x = i + t; y = jj;
    } else {
      const ii = e === 1 ? i + 1 : i;
      k = NP * NP + j * NP + ii; a = g[j * NP + ii]; b = g[(j + 1) * NP + ii];
      t = (c - a) / (b - a); x = ii; y = j + t;
    }
    if (!seen[k]) { pts[k * 2] = -L + x * CELL; pts[k * 2 + 1] = -L + y * CELL; seen[k] = 1; keys.push(k); }
    return k;
  };
  const link = (a, b) => { nb[a * 2 + (nb[a * 2] < 0 ? 0 : 1)] = b; nb[b * 2 + (nb[b * 2] < 0 ? 0 : 1)] = a; };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const o = j * NP + i;
      const v0 = g[o], v1 = g[o + 1], v2 = g[o + NP + 1], v3 = g[o + NP];
      const id = (v0 < c) | ((v1 < c) << 1) | ((v2 < c) << 2) | ((v3 < c) << 3);
      if (id === 0 || id === 15) continue;
      let segs = CASES[id];
      if (!segs) {
        const mid = (v0 + v1 + v2 + v3) / 4 < c;
        segs = id === 5 ? (mid ? [3, 2, 0, 1] : [3, 0, 1, 2]) : (mid ? [3, 0, 1, 2] : [0, 1, 2, 3]);
      }
      for (let s = 0; s < segs.length; s += 2) link(edge(i, j, segs[s]), edge(i, j, segs[s + 1]));
    }
  }
  const loops = [];
  for (const start of keys) {
    if (seen[start] === 2) continue;
    const out = [];
    let prev = -1, cur = start;
    while (cur >= 0 && seen[cur] !== 2) {
      seen[cur] = 2;
      out.push(pts[cur * 2], pts[cur * 2 + 1]);
      const n0 = nb[cur * 2];
      const next = n0 !== prev ? n0 : nb[cur * 2 + 1];
      prev = cur; cur = next;
    }
    if (out.length >= 6) loops.push(out);
  }
  for (const k of keys) { seen[k] = 0; nb[k * 2] = nb[k * 2 + 1] = -1; } // reset only what we used
  return loops;
}

// ---- Toolpath -----------------------------------------------------------------------
// P is a flat list [x, y, kind, ...]; kind says how the move INTO that point is made.
function addLoop(P, lp, kind) {
  P.push(lp[0], lp[1], 0);
  for (let k = 2; k < lp.length; k += 2) P.push(lp[k], lp[k + 1], kind);
  P.push(lp[0], lp[1], kind);
}

// Parallel lines at `angle`, clipped to the loops (even-odd). Spans are taken nearest
// first, so each region fills as a zig-zag; neighbouring spans are joined by a short
// extrusion and only real jumps become travel moves.
function addLines(P, loops, angle, spacing) {
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const rot = loops.map((lp) => lp.map((v, k) => (k % 2 ? -lp[k - 1] * sa + v * ca : v * ca + lp[k + 1] * sa)));
  const spans = [];
  for (let y = -L + spacing / 2; y < L; y += spacing) {
    const xs = [];
    for (const r of rot) {
      for (let k = 0, n = r.length; k < n; k += 2) {
        const k2 = (k + 2) % n, ya = r[k + 1], yb = r[k2 + 1];
        if ((ya <= y) !== (yb <= y)) xs.push(r[k] + ((y - ya) * (r[k2] - r[k])) / (yb - ya));
      }
    }
    xs.sort((a, b) => a - b);
    for (let p = 0; p + 1 < xs.length; p += 2) {
      const a = xs[p] + LINE_W * 0.75, b = xs[p + 1] - LINE_W * 0.75;
      if (b > a) spans.push([a * ca - y * sa, a * sa + y * ca, b * ca - y * sa, b * sa + y * ca]);
    }
  }
  let lx = P.length ? P[P.length - 3] : 0, ly = P.length ? P[P.length - 2] : 0;
  const near = (spacing * 1.8) ** 2;
  while (spans.length) {
    let best = 0, flip = false, bd = Infinity;
    spans.forEach((q, s) => {
      const d0 = (q[0] - lx) ** 2 + (q[1] - ly) ** 2, d1 = (q[2] - lx) ** 2 + (q[3] - ly) ** 2;
      if (d0 < bd) { bd = d0; best = s; flip = false; }
      if (d1 < bd) { bd = d1; best = s; flip = true; }
    });
    const q = spans.splice(best, 1)[0];
    if (flip) P.push(q[2], q[3], bd < near ? INFILL : 0, q[0], q[1], INFILL);
    else P.push(q[0], q[1], bd < near ? INFILL : 0, q[2], q[3], INFILL);
    lx = P[P.length - 3]; ly = P[P.length - 2];
  }
}

function sliceLayer(shape, z, index, pattern, density, g) {
  const d = shape.at(z);
  for (let j = 0; j < NP; j++) for (let i = 0; i < NP; i++) g[j * NP + i] = d(-L + i * CELL, -L + j * CELL);
  const walls = contours(g, -LINE_W / 2);
  const P = [];
  walls.forEach((lp) => addLoop(P, lp, WALL));
  const sp = LINE_W / density;
  if (pattern === 'concentric') {
    for (let c = -LINE_W / 2 - sp, k = 0; k < 60; c -= sp, k++) {
      const rings = contours(g, c);
      if (!rings.length) break;
      rings.forEach((lp) => addLoop(P, lp, INFILL));
    }
  } else if (pattern === 'grid') {
    addLines(P, walls, Math.PI / 4, sp * 2);
    addLines(P, walls, -Math.PI / 4, sp * 2);
  } else {
    addLines(P, walls, (index % 2 ? 1 : -1) * (Math.PI / 4), sp);
  }
  // Cumulative length along the path, and the time it takes.
  const n = P.length / 3;
  const cum = new Float32Array(n);
  let ext = 0, time = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.sqrt((P[i * 3] - P[i * 3 - 3]) ** 2 + (P[i * 3 + 1] - P[i * 3 - 2]) ** 2);
    cum[i] = cum[i - 1] + d;
    if (P[i * 3 + 2]) { ext += d; time += d / SPEED; } else time += d / TRAVEL;
  }
  return { z, walls, P: Float32Array.from(P), cum, len: n ? cum[n - 1] : 0, ext, time };
}

const fmtTime = (s) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

// ---- Demo ---------------------------------------------------------------------------
export function mount(root, { reducedMotion }) {
  const seg = (name, items, on) => `<div class="demo-seg" role="group" aria-label="${name}">${Object.entries(items)
    .map(([id, v]) => `<button type="button" data-${name.toLowerCase().split(' ')[0]}="${id}" aria-pressed="${id === on}">${v.label || v}</button>`).join('')}</div>`;
  root.innerHTML = `
    <div class="slicer">
      <div class="slicer-row">${seg('Shape', SHAPES, 'vessel')}${seg('Infill pattern', PATTERNS, 'lines')}</div>
      <div class="demo-split">
        <div class="demo-panel slicer-panel slicer-stack">
          <canvas class="demo-canvas" tabindex="0" role="slider" aria-label="Current layer (tap the stack or use the arrow keys)"></canvas>
          <p class="label slicer-tag">Layers</p>
          <p class="label slicer-tag is-bottom" data-z></p>
        </div>
        <div class="demo-panel slicer-panel slicer-top">
          <canvas class="demo-canvas" role="img" aria-label="Top view of the current layer and its toolpath"></canvas>
          <p class="label slicer-tag">Top view<span class="slicer-wide"> · toolpath</span></p>
          <p class="label slicer-tag is-bottom slicer-wide">Wall · infill · <span class="slicer-dots">travel</span></p>
        </div>
      </div>
      <div class="demo-controls">
        <button type="button" class="demo-btn is-primary slicer-play" data-play>${reducedMotion ? 'Next layer' : 'Play'}</button>
        <label class="demo-range"><span class="label">Layer height</span><input type="range" min="0.2" max="1" step="0.1" value="0.4" data-lh><output>0.4 mm</output></label>
        <label class="demo-range"><span class="label">Infill</span><input type="range" min="10" max="100" step="5" value="40" data-density><output>40%</output></label>
      </div>
      <div class="slicer-foot">
        <div class="demo-stats" aria-live="polite" aria-atomic="true">
          <div class="demo-stat"><span class="label">Layers</span><b data-layers>–</b></div>
          <div class="demo-stat"><span class="label">Path · m</span><b data-path>–</b></div>
          <div class="demo-stat"><span class="label">Print time · ${SPEED} mm/s</span><b data-time>–</b></div>
        </div>
        <p class="demo-caption">A simplified slicer running in your browser: it cuts the shape into layers and plans a wall and infill path for each one. Times are illustrative, at a fixed speed. MNN-Slicer itself is Python and talks to the printer directly instead of through G-code.</p>
      </div>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const stackCv = $('.slicer-stack canvas');
  const topCv = $('.slicer-top canvas');
  const sctx = stackCv.getContext('2d');
  const tctx = topCv.getContext('2d');
  const lhInput = $('[data-lh]');
  const densInput = $('[data-density]');
  const playBtn = $('[data-play]');
  const cleanups = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); cleanups.push(() => el.removeEventListener(ev, fn, opt)); };

  let shapeId = 'vessel', pattern = 'lines';
  let layers = [], cur = 0, lh = 0.4;
  let prog = Infinity;              // mm printed on the current layer (Infinity = done)
  let playing = false, visible = false, raf = 0, last = 0, timer = 0;
  const size = { stack: { w: 1, h: 1 }, top: { w: 1, h: 1 } };
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
  const g = new Float32Array(NP * NP);

  // Nozzle glow, drawn once.
  const glow = Object.assign(document.createElement('canvas'), { width: 48, height: 48 });
  const gg = glow.getContext('2d');
  const grad = gg.createRadialGradient(24, 24, 0, 24, 24, 24);
  [[0, 0.9], [0.25, 0.25], [1, 0]].forEach(([o, a]) => grad.addColorStop(o, `rgba(255,255,255,${a})`));
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 48, 48);

  function reslice() {
    const frac = layers.length ? cur / layers.length : 0;
    const shape = SHAPES[shapeId];
    const density = densInput.value / 100;
    const n = Math.max(1, Math.floor(shape.h / lh));
    layers = [];
    for (let i = 0; i < n; i++) layers.push(sliceLayer(shape, (i + 0.5) * lh, i, pattern, density, g));
    cur = Math.min(n - 1, Math.round(frac * n));
    if (playing) prog = 0;
    const ext = layers.reduce((s, l) => s + l.ext, 0);
    const time = layers.reduce((s, l) => s + l.time, 0);
    $('[data-layers]').textContent = n;
    $('[data-path]').textContent = (ext / 1000).toFixed(ext < 10000 ? 2 : 1);
    $('[data-time]').textContent = fmtTime(time);
    drawAll();
  }

  // ---- Drawing ----
  function stackView() {
    const { w, h } = size.stack;
    const S = Math.min((w - 16) / 35, (h - 52) / (SHAPES[shapeId].h + 15));
    return { S, ox: w / 2, oy: h / 2 + (SHAPES[shapeId].h * S) / 2 + 4 };
  }

  function drawStack() {
    const { w, h } = size.stack, r = dpr(), ctx = sctx;
    const { S, ox, oy } = stackView();
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Oblique projection is affine per layer: build each path with the layer's transform.
    const at = (z) => ctx.setTransform(r * S * 0.82, r * S * 0.36, -r * S * 0.82, r * S * 0.36, r * ox, r * (oy - S * z));
    const strokeLayers = (from, to, style, width) => {
      ctx.beginPath();
      for (let i = from; i < to; i++) {
        at(layers[i].z);
        for (const lp of layers[i].walls) {
          ctx.moveTo(lp[0], lp[1]);
          for (let k = 2; k < lp.length; k += 2) ctx.lineTo(lp[k], lp[k + 1]);
          ctx.closePath();
        }
      }
      ctx.setTransform(r, 0, 0, r, 0, 0);
      ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
    };
    at(0);
    ctx.beginPath(); ctx.rect(-L, -L, 2 * L, 2 * L);
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1; ctx.stroke();
    strokeLayers(cur + 1, layers.length, 'rgba(255,255,255,0.07)', 1);
    strokeLayers(0, cur, 'rgba(255,255,255,0.26)', 1);
    strokeLayers(cur, cur + 1, 'rgba(255,255,255,0.08)', 6);
    strokeLayers(cur, cur + 1, 'rgba(255,255,255,0.2)', 3);
    strokeLayers(cur, cur + 1, '#fff', 1.2);
    const l = layers[cur];
    $('[data-z]').textContent = `${cur + 1} / ${layers.length} · z ${l.z.toFixed(1)} mm`;
    Object.entries({ min: 1, max: layers.length, now: cur + 1, text: `Layer ${cur + 1} of ${layers.length}, height ${l.z.toFixed(1)} millimetres` })
      .forEach(([k, v]) => stackCv.setAttribute(`aria-value${k}`, String(v)));
  }

  // Stroke the segments of one kind among the first `upto` points.
  function trace(ctx, P, upto, kind) {
    ctx.beginPath();
    let pen = false;
    for (let i = 1; i < upto; i++) {
      if (P[i * 3 + 2] !== kind) { pen = false; continue; }
      if (!pen) { ctx.moveTo(P[i * 3 - 3], P[i * 3 - 2]); pen = true; }
      ctx.lineTo(P[i * 3], P[i * 3 + 1]);
    }
  }

  function drawTop() {
    const { w, h } = size.top, r = dpr(), ctx = tctx;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const l = layers[cur];
    if (!l) return;
    const S = Math.min(w - 24, h - 64) / (2 * L);
    const cx = w / 2, cy = h / 2 + 2, px = 1 / S;
    ctx.setTransform(r * S, 0, 0, -r * S, r * cx, r * cy); // model mm, y up
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L, 0); ctx.moveTo(0, -L); ctx.lineTo(0, L);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = px; ctx.stroke();
    const { P, cum } = l;
    const n = P.length / 3;
    const printing = prog < l.len;
    // Index of the segment the nozzle is on, and the nozzle itself.
    let m = n, nx = 0, ny = 0;
    if (printing) {
      m = 1;
      while (m < n - 1 && cum[m] < prog) m++;
      const t = Math.min(1, Math.max(0, (prog - cum[m - 1]) / (cum[m] - cum[m - 1] || 1)));
      nx = P[m * 3 - 3] + (P[m * 3] - P[m * 3 - 3]) * t;
      ny = P[m * 3 - 2] + (P[m * 3 + 1] - P[m * 3 - 2]) * t;
    }
    const pass = (upto, wallA, fillA, travelA) => {
      ctx.setLineDash([1.5 * px, 4 * px]);
      trace(ctx, P, upto, 0); ctx.strokeStyle = `rgba(255,255,255,${travelA})`; ctx.lineWidth = px; ctx.stroke();
      ctx.setLineDash([]);
      trace(ctx, P, upto, INFILL); ctx.strokeStyle = `rgba(255,255,255,${fillA})`; ctx.lineWidth = px; ctx.stroke();
      trace(ctx, P, upto, WALL); ctx.strokeStyle = `rgba(255,255,255,${wallA * 0.12})`; ctx.lineWidth = 4 * px; ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${wallA})`; ctx.lineWidth = 1.3 * px; ctx.stroke();
    };
    if (printing) pass(n, 0.2, 0.08, 0.1);
    pass(m, 0.95, 0.5, 0.3);
    if (printing) {
      const k = P[m * 3 + 2];
      if (k) {
        ctx.beginPath(); ctx.moveTo(P[m * 3 - 3], P[m * 3 - 2]); ctx.lineTo(nx, ny);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = (k === WALL ? 1.3 : 1) * px; ctx.stroke();
      }
      ctx.setTransform(r, 0, 0, r, 0, 0);
      const sx = cx + nx * S, sy = cy - ny * S;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(glow, sx - 18, sy - 18, 36, 36);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawAll() { if (size.stack.w > 20) { drawStack(); drawTop(); } }

  // ---- Printing ----
  function frame(now) {
    raf = 0;
    if (!playing || !visible) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const l = layers[cur];
    const dur = Math.min(2, Math.max(0.6, 0.4 + l.len / 500)); // seconds per layer, on screen
    prog += (Math.max(l.len, 1) / dur) * dt;
    if (prog >= l.len * 1.12) { // a short pause on the finished layer
      if (cur + 1 >= layers.length) { stop(); drawTop(); return; }
      cur++; prog = 0; drawStack();
    }
    drawTop();
    raf = requestAnimationFrame(frame);
  }
  function kick() { if (playing && visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() {
    playing = false; prog = Infinity;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    playBtn.textContent = reducedMotion ? 'Next layer' : 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  }
  function setLayer(i) {
    cur = Math.max(0, Math.min(layers.length - 1, i));
    if (playing) prog = 0;
    drawAll();
  }

  on(playBtn, 'click', () => {
    if (reducedMotion) { setLayer(cur + 1 >= layers.length ? 0 : cur + 1); return; }
    if (playing) { stop(); drawTop(); return; }
    if (cur >= layers.length - 1) cur = 0;
    playing = true; prog = 0;
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    drawAll(); kick();
  });

  // Shape / pattern buttons.
  root.querySelectorAll('.demo-seg button').forEach((b) => on(b, 'click', () => {
    const key = b.dataset.shape ? 'shape' : 'infill';
    b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (key === 'shape') shapeId = b.dataset.shape; else pattern = b.dataset.infill;
    reslice();
  }));

  // Sliders: labels update at once, slicing is debounced while dragging.
  const onRange = () => {
    lh = Number(lhInput.value);
    lhInput.nextElementSibling.textContent = `${lh.toFixed(1)} mm`;
    densInput.nextElementSibling.textContent = `${densInput.value}%`;
    clearTimeout(timer);
    timer = setTimeout(reslice, 60);
  };
  on(lhInput, 'input', onRange);
  on(densInput, 'input', onRange);

  // Pick a layer: tap the stack (by height) or use the keyboard.
  on(stackCv, 'click', (e) => {
    const rect = stackCv.getBoundingClientRect();
    const { S, oy } = stackView();
    setLayer(Math.floor((oy - (e.clientY - rect.top)) / S / lh));
  });
  on(stackCv, 'keydown', (e) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (step) setLayer(cur + step);
    else if (e.key === 'Home') setLayer(0);
    else if (e.key === 'End') setLayer(layers.length - 1);
    else return;
    e.preventDefault();
  });

  // Canvas sizes follow their panels.
  const ro = new ResizeObserver((entries) => {
    for (const en of entries) {
      const cv = en.target, s = cv === stackCv ? size.stack : size.top;
      s.w = Math.max(1, en.contentRect.width); s.h = Math.max(1, en.contentRect.height);
      cv.width = Math.round(s.w * dpr()); cv.height = Math.round(s.h * dpr());
    }
    if (layers.length) drawAll();
  });
  ro.observe(stackCv); ro.observe(topCv);

  // Animate only while on screen.
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) kick();
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  io.observe(root);

  reslice();

  return {
    destroy() {
      stop();
      clearTimeout(timer);
      ro.disconnect();
      io.disconnect();
      cleanups.forEach((fn) => fn());
      root.innerHTML = '';
    },
  };
}
