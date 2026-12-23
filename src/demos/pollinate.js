// "Plan the robot's pollination route": a side-on line drawing of a vertical-farm rack.
// A robot head on a gantry visits every flower, either in the order they were found
// (shelf by shelf, left to right) or along a planned route (nearest neighbour + 2-opt).
// Distances are in metres on a 2.4 m wide rack.
import './pollinate.css';

const RACK_W = 2.4;                      // metres
const RACK_H = 1.4;
const SHELVES = [0.35, 0.7, 1.05, 1.4];  // shelf surfaces, metres below the rack top
const HOME = { x: 0, y: 0.06 };          // where the robot parks (top left)
const REAL_SPEED = 0.4;                  // m/s, assumed gantry speed for the time readout
const ANIM_SPEED = 2.2;                  // m/s on screen, so a run lasts a few seconds
const DETECT_S = 0.9;                    // length of the "detecting" sweep
const START_COUNT = 14;
const MAX_COUNT = 24;
const MIN_GAP = 0.12;                    // metres between two flowers on one shelf
const VIEW = { x0: -0.12, x1: RACK_W + 0.12, y0: -0.18, y1: RACK_H + 0.3 };

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pathLength = (pts) => pts.reduce((s, pt, i) => (i ? s + dist(pts[i - 1], pt) : 0), 0);

function makeFlower(shelf, x) {
  const h = 0.13 + Math.random() * 0.09; // stem height
  return { shelf, x, y: SHELVES[shelf] - h, conf: 0.82 + Math.random() * 0.16 };
}

const fits = (list, shelf, x) => x >= 0.1 && x <= RACK_W - 0.1 &&
  list.every((f) => f.shelf !== shelf || Math.abs(f.x - x) >= MIN_GAP);

function addRandom(list) {
  for (let tries = 0; tries < 200; tries++) {
    const shelf = Math.floor(Math.random() * SHELVES.length);
    const x = 0.12 + Math.random() * (RACK_W - 0.24);
    if (fits(list, shelf, x)) { list.push(makeFlower(shelf, x)); return true; }
  }
  return false;
}

// Naive: the order a scan lists them in. Top shelf first, left to right.
const orderFound = (list) => [...list].sort((a, b) => a.shelf - b.shelf || a.x - b.x);

// Greedy: always fly to the closest flower not yet visited.
function nearestNeighbour(list) {
  const left = [...list], out = [];
  let cur = HOME;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) if (dist(cur, left[i]) < dist(cur, left[best])) best = i;
    cur = left.splice(best, 1)[0];
    out.push(cur);
  }
  return out;
}

// 2-opt on an open path that starts at HOME: reverse a stretch whenever that shortens it.
function twoOpt(order) {
  const p = [HOME, ...order];
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < p.length - 2; i++) {
      for (let j = i + 2; j < p.length; j++) {
        const a = p[i], b = p[i + 1], c = p[j], d = p[j + 1];
        const delta = dist(a, c) - dist(a, b) + (d ? dist(b, d) - dist(c, d) : 0);
        if (delta < -1e-9) {
          for (let l = i + 1, r = j; l < r; l++, r--) [p[l], p[r]] = [p[r], p[l]];
          improved = true;
        }
      }
    }
  }
  return p.slice(1);
}

// Planned route: improve both starting orders with 2-opt and keep the shorter one.
function planRoute(list) {
  const a = twoOpt(nearestNeighbour(list)), b = twoOpt(orderFound(list));
  return pathLength([HOME, ...a]) <= pathLength([HOME, ...b]) ? a : b;
}

export function mount(root, { reducedMotion = false } = {}) {
  root.innerHTML = `
    <div class="demo-split pollinate">
      <div class="demo-panel pollinate-stage">
        <canvas class="demo-canvas" role="img"></canvas>
        <p class="label pollinate-hint" aria-hidden="true">Tap a shelf to add · tap a flower to remove</p>
      </div>
      <div class="pollinate-side">
        <div class="demo-controls">
          <button type="button" class="demo-btn" data-run="naive">Visit in order found</button>
          <button type="button" class="demo-btn is-primary" data-run="planned">Plan route</button>
          <button type="button" class="demo-btn" data-act="add">Add flower</button>
          <button type="button" class="demo-btn" data-act="reset">Reset</button>
        </div>
        <div class="demo-stats pollinate-stats">
          <div class="demo-stat"><span class="label">Flowers</span><b data-stat="n">0</b></div>
          <div class="demo-stat"><span class="label">Path</span><b data-stat="len">—</b></div>
          <div class="demo-stat"><span class="label">Time</span><b data-stat="time">—</b></div>
          <div class="demo-stat"><span class="label">Shorter</span><b data-stat="gain">—</b></div>
        </div>
        <p class="pollinate-status" aria-live="polite"></p>
        <p class="demo-caption">A simulation of the route-planning step, at an assumed robot speed of 0.4 m/s.
          The flowers are placed at random. The prototype ran a fixed routine; this shows where it was heading.</p>
      </div>
    </div>`;

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const statusEl = root.querySelector('.pollinate-status');
  const stat = (k) => root.querySelector(`[data-stat="${k}"]`);
  const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace';

  let flowers = [];
  let run = null;      // the current or last run
  let ghost = null;    // the other mode's last route, drawn faintly for comparison
  let results = {};    // path length per mode, for the current layout
  let clock = 0;       // seconds of animation, drives the bloom pulses
  let w = 0, h = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
  let raf = 0, last = 0, visible = false;

  const sx = (x) => ox + x * scale;
  const sy = (y) => oy + y * scale;
  const px = (v) => Math.round(v) + 0.5; // crisp 1px hairlines
  const say = (msg) => { statusEl.textContent = msg; };
  const secs = (m) => Math.round(m / REAL_SPEED);
  const gain = () => (results.naive && results.planned ? Math.round((1 - results.planned / results.naive) * 100) : null);

  function layoutChanged() {
    run = null; ghost = null; results = {};
    canvas.setAttribute('aria-label', `Side view of a vertical-farm rack with ${flowers.length} flowers on four shelves`);
    updateStats();
    say(`${flowers.length} flowers on the rack. Run a route to compare.`);
    draw();
  }

  function newLayout() {
    flowers = [];
    for (let i = 0; i < START_COUNT; i++) addRandom(flowers);
    layoutChanged();
  }

  function updateStats() {
    const done = run && run.phase === 'done', g = gain();
    stat('n').textContent = flowers.length;
    stat('len').innerHTML = done ? `${run.total.toFixed(1)}<small>m</small>` : '—';
    stat('time').innerHTML = done ? `${secs(run.total)}<small>s</small>` : '—';
    stat('gain').innerHTML = g !== null ? `${g}<small>%</small>` : '—';
  }

  // ---- Runs --------------------------------------------------------------------------

  function startRun(mode) {
    if (!flowers.length) return;
    const from = robotPos();
    if (run && run.phase === 'done' && run.mode !== mode) ghost = run.pts;
    const pts = [HOME, ...(mode === 'planned' ? planRoute(flowers) : orderFound(flowers))];
    const cum = pts.map((pt, i) => (i ? pathLength(pts.slice(0, i + 1)) : 0));
    run = { mode, pts, cum, total: cum[cum.length - 1], phase: 'detect', t: 0, from, reached: new Map() };
    updateStats();
    if (reducedMotion) return finish();
    say('Detecting flowers…');
    kick();
  }

  function finish() {
    run.phase = 'done';
    run.doneAt = clock;
    run.pts.forEach((pt, i) => { if (i && !run.reached.has(pt)) run.reached.set(pt, reducedMotion ? -9 : clock); });
    results[run.mode] = run.total;
    updateStats();
    const head = `${run.total.toFixed(1)} m, ${secs(run.total)} s of travel.`, g = gain();
    say(run.mode === 'planned'
      ? `Planned route: ${head}` + (g !== null ? ` ${g}% shorter than the order found.` : ' Now try the order found to compare.')
      : `Order found: ${head}` + (g !== null ? ` The planned route is ${g}% shorter.` : ' Now plan a route to compare.'));
    draw();
  }

  function step(dt) {
    clock += dt;
    if (!run || run.phase === 'done') return;
    run.t += dt;
    if (run.phase === 'detect') {
      if (run.t >= DETECT_S) { run.phase = 'move'; run.t = 0; }
      return;
    }
    const d = run.t * ANIM_SPEED;
    for (let i = 1; i < run.pts.length && run.cum[i] <= d; i++) {
      if (!run.reached.has(run.pts[i])) run.reached.set(run.pts[i], clock);
    }
    if (d >= run.total) finish();
  }

  const animating = () => run && (run.phase !== 'done' || clock - run.doneAt < 1.2);

  function frame(now) {
    raf = 0;
    step(Math.min(0.05, (now - last) / 1000));
    last = now;
    draw();
    if (visible && animating()) raf = requestAnimationFrame(frame);
  }

  function kick() {
    if (raf || !visible || reducedMotion) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function robotPos() {
    if (!run) return HOME;
    const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    if (run.phase === 'detect') return lerp(run.from, HOME, 1 - Math.pow(1 - Math.min(1, run.t / DETECT_S), 3));
    if (run.phase === 'done') return run.pts[run.pts.length - 1];
    const d = run.t * ANIM_SPEED;
    let i = 1;
    while (i < run.cum.length - 1 && run.cum[i] < d) i++;
    const k = (d - run.cum[i - 1]) / (run.cum[i] - run.cum[i - 1] || 1);
    return lerp(run.pts[i - 1], run.pts[i], Math.min(1, Math.max(0, k)));
  }

  // ---- Drawing -----------------------------------------------------------------------

  function line(x1, y1, x2, y2, alpha, width = 1) {
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function glow(blur, fn) {
    ctx.save(); ctx.shadowColor = 'rgba(255,255,255,0.85)'; ctx.shadowBlur = blur; fn(); ctx.restore();
  }

  function drawRack() {
    const left = px(sx(0)), right = px(sx(RACK_W)), mid = px(sx(RACK_W / 2)), top = px(sy(0)), bottom = sy(RACK_H + 0.03);
    [left, right].forEach((x) => line(x, top, x, bottom, 0.3));
    line(mid, top, mid, bottom, 0.1);
    line(left, top, right, top, 0.3);
    SHELVES.forEach((s) => { line(left, px(sy(s)), right, px(sy(s)), 0.38); line(left, px(sy(s + 0.02)), right, px(sy(s + 0.02)), 0.12); });
    // Grow lights under each beam: the only light the plants get.
    glow(10, () => [0, ...SHELVES.slice(0, -1)].forEach((s) => {
      [1, 3, 5].forEach((k) => line(sx((RACK_W * k) / 6 - 0.23), sy(s + 0.035), sx((RACK_W * k) / 6 + 0.23), sy(s + 0.035), 0.55, 2));
    }));
    // Dimension line: the scale every distance is measured in.
    const y = px(sy(RACK_H + 0.22)), label = `${RACK_W} m`;
    ctx.font = `10px ${mono}`;
    const tw = ctx.measureText(label).width / 2 + 8;
    line(left, y, mid - tw, y, 0.2); line(mid + tw, y, right, y, 0.2);
    [left, right].forEach((x) => line(x, y - 4, x, y + 4, 0.2));
    ctx.fillStyle = 'rgba(244,244,245,0.42)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, mid, y);
  }

  function drawGantry(bot) {
    const top = px(sy(-0.1)), bottom = px(sy(RACK_H + 0.08)), x = sx(bot.x);
    [top, bottom].forEach((y) => line(sx(-0.08), y, sx(RACK_W + 0.08), y, 0.2));
    line(x, top, x, bottom, 0.32);
    ctx.fillStyle = '#050505';
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    [top, bottom].forEach((y) => { ctx.fillRect(x - 6, y - 3, 12, 6); ctx.strokeRect(px(x - 6), px(y - 3), 12, 6); });
  }

  function polyline(pts, n, end, alpha, dash) {
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = 1;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
    for (let i = 1; i <= n; i++) ctx.lineTo(sx(pts[i].x), sy(pts[i].y));
    if (end) ctx.lineTo(sx(end.x), sy(end.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawFlower(f) {
    const x = sx(f.x), y = sy(f.y), base = sy(SHELVES[f.shelf]);
    const r = Math.max(1.8, Math.min(3, scale * 0.011));
    const at = run ? run.reached.get(f) : undefined, bloomed = at !== undefined;
    // Stem and two leaves.
    const leaf = scale * 0.035, m = (base + y) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, base); ctx.lineTo(x, y + r * 2);
    ctx.moveTo(x, m + 3); ctx.quadraticCurveTo(x + leaf * 0.6, m - leaf * 0.4, x + leaf, m);
    ctx.moveTo(x, m - 2); ctx.quadraticCurveTo(x - leaf * 0.6, m - leaf * 0.7, x - leaf, m - leaf * 0.3);
    ctx.stroke();
    // Five petals around a centre.
    const a = bloomed ? 0.9 : run ? 0.42 : 0.62;
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = (k * Math.PI * 2) / 5 - Math.PI / 2;
      const cx = x + Math.cos(ang) * r * 1.6, cy = y + Math.sin(ang) * r * 1.6;
      ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
    ctx.stroke();
    glow(bloomed ? 12 : 0, () => {
      ctx.fillStyle = `rgba(255,255,255,${bloomed ? 1 : a})`;
      ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.fill();
    });
    // The bloom: a ring of light that spreads and fades when the robot arrives.
    const age = bloomed ? clock - at : 9;
    if (age < 1.2) {
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - age / 1.2)})`;
      ctx.beginPath(); ctx.arc(x, y, r * 2.6 + age * 22, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // The vision step: a sweep across the rack that boxes every flower it passes.
  function drawDetection() {
    const sweeping = run.phase === 'detect';
    const scanX = sweeping ? (run.t / DETECT_S) * RACK_W : Infinity;
    ctx.font = `9px ${mono}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    flowers.forEach((f) => {
      if (f.x > scanX) return;
      const alpha = sweeping ? Math.min(1, (scanX - f.x) / 0.15) * 0.7 : 0.18;
      const s = Math.max(9, scale * 0.05), c = Math.max(3, s * 0.4);
      const x0 = px(sx(f.x) - s), x1 = px(sx(f.x) + s), y0 = px(sy(f.y) - s), y1 = px(sy(f.y) + s);
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath(); // four corner brackets
      [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].forEach(([bx, by, dx, dy]) => {
        ctx.moveTo(bx, by + c * dy); ctx.lineTo(bx, by); ctx.lineTo(bx + c * dx, by);
      });
      ctx.stroke();
      if (sweeping && scale > 150) {
        ctx.fillStyle = `rgba(244,244,245,${alpha * 0.8})`;
        ctx.fillText(f.conf.toFixed(2), x0, y0 - 2);
      }
    });
    if (sweeping) glow(8, () => line(px(sx(scanX)), sy(0), px(sx(scanX)), sy(RACK_H), 0.5));
  }

  function drawHead(bot) {
    const x = sx(bot.x), y = sy(bot.y);
    ctx.fillStyle = '#050505';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - 8, y - 6, 16, 12, 3); else ctx.rect(x - 8, y - 6, 16, 12);
    ctx.fill(); ctx.stroke();
    glow(10, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); });
  }

  function draw() {
    if (!w) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const bot = robotPos();
    drawRack();
    drawGantry(bot);
    if (ghost) polyline(ghost, ghost.length - 1, null, 0.12, [2, 5]);
    if (run && run.phase !== 'detect') { // the trail behind the robot
      const d = run.phase === 'done' ? run.total : run.t * ANIM_SPEED;
      let n = 0;
      while (n + 1 < run.pts.length && run.cum[n + 1] <= d) n++;
      polyline(run.pts, n, bot, 0.32, []);
    }
    flowers.forEach(drawFlower);
    if (run) drawDetection();
    drawHead(bot);
  }

  // ---- Input -------------------------------------------------------------------------

  function local(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function hitFlower(mx, my) {
    let best = null, bd = 16;
    flowers.forEach((f) => { const d = Math.hypot(sx(f.x) - mx, sy(f.y) - my); if (d < bd) { bd = d; best = f; } });
    return best;
  }

  function hitShelf(mx, my) {
    const x = (mx - ox) / scale, y = (my - oy) / scale;
    if (x < 0.05 || x > RACK_W - 0.05) return -1;
    return SHELVES.findIndex((s) => y > s - 0.3 && y <= s + 0.03);
  }

  // A click fires for a tap but not for a scroll, so page scrolling stays free on phones.
  function onCanvasClick(e) {
    const [mx, my] = local(e);
    const hit = hitFlower(mx, my);
    if (hit) {
      if (flowers.length > 1) { flowers.splice(flowers.indexOf(hit), 1); layoutChanged(); }
      return;
    }
    const shelf = hitShelf(mx, my), x = (mx - ox) / scale;
    if (shelf < 0) return;
    if (flowers.length >= MAX_COUNT) return say(`The rack is full at ${MAX_COUNT} flowers.`);
    if (!fits(flowers, shelf, x)) return;
    flowers.push(makeFlower(shelf, x));
    layoutChanged();
  }

  function onCanvasMove(e) {
    if (e.pointerType !== 'mouse') return;
    const [mx, my] = local(e);
    canvas.style.cursor = hitFlower(mx, my) || hitShelf(mx, my) >= 0 ? 'pointer' : '';
  }

  function onButton(e) {
    const btn = e.target.closest('button');
    if (!btn || !root.contains(btn)) return;
    if (btn.dataset.run) startRun(btn.dataset.run);
    else if (btn.dataset.act === 'reset') newLayout();
    else if (btn.dataset.act === 'add') {
      if (flowers.length < MAX_COUNT && addRandom(flowers)) layoutChanged();
      else say(`The rack is full at ${MAX_COUNT} flowers.`);
    }
  }

  canvas.addEventListener('click', onCanvasClick);
  canvas.addEventListener('pointermove', onCanvasMove);
  root.addEventListener('click', onButton);

  const ro = new ResizeObserver(() => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const vw = VIEW.x1 - VIEW.x0, vh = VIEW.y1 - VIEW.y0, top = 34; // top: room for the hint
    scale = Math.min((w - 24) / vw, (h - top - 10) / vh);
    ox = (w - vw * scale) / 2 - VIEW.x0 * scale;
    oy = top + (h - top - 10 - vh * scale) / 2 - VIEW.y0 * scale;
    draw();
  });
  ro.observe(canvas);

  // Animate only while the demo is on screen.
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && animating()) kick();
    else if (!visible && raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  io.observe(root);

  newLayout();

  return {
    destroy() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('pointermove', onCanvasMove);
      root.removeEventListener('click', onButton);
      root.innerHTML = '';
    },
  };
}
