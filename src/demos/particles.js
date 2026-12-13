import './particles.css';

// A Canvas-2D miniature of the hero's particle engine (src/shared/particles.js):
// particles are born on the outline and face of a word, live a few seconds and fade,
// drift on an Fbm-like noise field, and a glowing attractor ball follows the pointer.
// Constants are the hero's (Spline units: 1 unit = cap height / 100 px).

const MAX = 4000;
const EMIT_SPEED = 3;        // 2 × Spline speed scale 1.5
const GRAVITY = 0.2;
const NOISE_SCALE = 50;
const NOISE_VARIATION = 1.5;
const FORCE_RADIUS = 100;    // attractor sphere 200 units across
const FORCE_INTENSITY = 5;
const FORCE_DAMPING = 2;
const BALL = 0.26;           // visible ball, fraction of the force radius
const HOMING_K = 42, HOMING_C = 12; // spring that carries light into a new word
const EDGE_SHARE = 0.55;     // extruded side walls make the outline brightest
const STEPS = 12;            // pre-rendered alpha levels of the dot sprite
const FONT = "'Geist Variable', system-ui, sans-serif";

function sprite(size, stops) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, a]) => grad.addColorStop(o, `rgba(255,255,255,${a})`));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function mount(root, { reducedMotion }) {
  const range = (key, name, min, max, step, value) =>
    `<label class="demo-range"><span class="label">${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-${key}><output></output></label>`;
  root.innerHTML = `
    <div class="demo-split particles">
      <div class="demo-panel particles-stage">
        <canvas class="demo-canvas" role="img" aria-label="Particles of light forming a word. Move the pointer over it to gather them."></canvas>
        <p class="label particles-tag" aria-live="polite"></p>
        <p class="label particles-tag is-bottom" aria-hidden="true">${reducedMotion ? 'Still frame · reduced motion' : 'Hover or touch to attract'}</p>
      </div>
      <div class="particles-side">
        <div class="particles-word">
          <label class="particles-field"><span class="label">Word</span>
            <input class="demo-input" type="text" maxlength="12" value="HELLO" autocomplete="off" spellcheck="false" data-word></label>
          <button type="button" class="demo-btn is-primary" data-burst>Burst</button>
        </div>
        <div class="particles-ranges">
          ${range('count', 'Particles', 500, 4000, 100, 2000)}
          ${range('attraction', 'Attraction', 0, 1, 0.05, 0.6)}
          ${range('turbulence', 'Turbulence', 0, 1, 0.05, 0.25)}
          ${range('life', 'Lifetime', 0.5, 4, 0.1, 2)}
        </div>
        <div class="demo-stats">
          <div class="demo-stat"><span class="label">Particles alive</span><b data-alive>–</b></div>
          <div class="demo-stat"><span class="label">ms / frame</span><b data-ms>–</b></div>
        </div>
      </div>
    </div>
    <p class="demo-caption">A 2D miniature of the engine behind this page’s hero: light is born on the letters, lives a moment and drifts on a noise field, and your cursor is the attractor. The real one runs on WebGL.</p>`;

  const $ = (s) => root.querySelector(s);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const wordInput = $('[data-word]');
  const inputs = ['count', 'attraction', 'turbulence', 'life'].map((k) => $(`[data-${k}]`));
  const tag = $('.particles-tag');
  const cleanups = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); cleanups.push(() => el.removeEventListener(ev, fn, opt)); };

  // Settings, read from the sliders.
  const set = { count: 2000, attraction: 0.6, turbulence: 0.25, life: 2 };
  let word = 'HELLO';

  // Particle state (flat typed arrays, like the hero).
  const px = new Float32Array(MAX), py = new Float32Array(MAX);
  const vx = new Float32Array(MAX), vy = new Float32Array(MAX);
  const age = new Float32Array(MAX);
  const offX = new Float32Array(MAX), offY = new Float32Array(MAX); // spot inside the ball
  const tx = new Float32Array(MAX), ty = new Float32Array(MAX);
  const homing = new Uint8Array(MAX);
  let edge = new Float32Array(0), face = new Float32Array(0), unit = 1;
  let w = 1, h = 1, dpr = 1, cursor = 0, debt = 0, time = 0;
  let fieldX = null, fieldY = null;
  const pointer = { x: 0, y: 0, active: false };
  const force = { x: 0, y: 0, active: false, glow: 0 };
  let visible = false, raf = 0, last = 0, ms = 0, lastStats = 0, alive = 0, destroyed = false;
  let wordTimer = 0, tagTimer = 0;

  // Dot sprites at STEPS brightness levels (no globalAlpha changes per particle).
  const dots = Array.from({ length: STEPS }, (_, i) => {
    const a = (i + 1) / STEPS;
    return sprite(16, [[0, a], [0.35, a], [1, 0]]);
  });
  const ballSprite = sprite(128, [[0, 0.55], [0.18, 0.32], [0.45, 0.08], [1, 0]]);

  // ---- Emission sites: sample the word's pixels from an offscreen canvas ----
  function buildSites() {
    const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
    const off = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const g = off.getContext('2d', { willReadFrequently: true });
    g.font = `600 100px ${FONT}`;
    const size = Math.min(H * 0.42, (100 * W * 0.84) / Math.max(1, g.measureText(word).width));
    g.font = `600 ${size}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(word, W / 2, H / 2);
    unit = (size * 0.7) / 100;
    const data = g.getImageData(0, 0, W, H).data;
    const A = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? data[(y * W + x) * 4 + 3] : 0);
    const e = [], f = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (A(x, y) < 128) continue;
        if (A(x - 1, y) < 128 || A(x + 1, y) < 128 || A(x, y - 1) < 128 || A(x, y + 1) < 128) {
          const nx = A(x - 2, y) - A(x + 2, y), ny = A(x, y - 2) - A(x, y + 2);
          const nl = Math.hypot(nx, ny) || 1;
          e.push(x, y, nx / nl, ny / nl);
        } else if (!(x & 1) && !(y & 1)) f.push(x, y);
      }
    }
    edge = Float32Array.from(e);
    face = Float32Array.from(f);
  }

  // A random point on the word (+ its outward normal on the outline).
  function site() {
    const ne = edge.length / 4, nf = face.length / 2;
    if (ne && (Math.random() < EDGE_SHARE || !nf)) {
      const k = ((Math.random() * ne) | 0) * 4;
      return [edge[k], edge[k + 1], edge[k + 2], edge[k + 3]];
    }
    if (nf) {
      const k = ((Math.random() * nf) | 0) * 2;
      return [face[k] + Math.random() * 2 - 1, face[k + 1] + Math.random() * 2 - 1, 0, 0];
    }
    return [-999, -999, 0, 0];
  }

  function spawn(i) {
    const [x, y, nx, ny] = site();
    const sp = EMIT_SPEED * unit;
    px[i] = x; py[i] = y;
    vx[i] = nx * sp + (Math.random() - 0.5) * sp;
    vy[i] = ny * sp + (Math.random() - 0.5) * sp;
    age[i] = 0; homing[i] = 0;
    let ox, oy, oz;
    do { ox = Math.random() * 2 - 1; oy = Math.random() * 2 - 1; oz = Math.random() * 2 - 1; } while (ox * ox + oy * oy + oz * oz > 1);
    offX[i] = ox; offY[i] = oy;
  }

  // A full population at evenly spread ages, so the word is there at once.
  function prewarm(from = 0) {
    for (let i = from; i < set.count; i++) {
      spawn(i);
      age[i] = set.life * (1 - (i + 0.5) / set.count);
      px[i] += vx[i] * age[i] * 0.6;
      py[i] += vy[i] * age[i] * 0.6;
    }
    if (!from) { cursor = 0; debt = 0; }
  }

  // New word (or new size): living particles fly to a spot on it.
  function reform() {
    buildSites();
    if (reducedMotion) { prewarm(); draw(); return; }
    for (let i = 0; i < set.count; i++) {
      const [x, y] = site();
      tx[i] = x; ty[i] = y; homing[i] = 1;
    }
  }

  function step(dt) {
    const n = set.count, life = set.life, u = unit;
    time += dt;
    debt += (n / life) * dt; // constant birth rate, oldest slot reused first
    while (debt >= 1) { spawn(cursor); cursor = (cursor + 1) % n; debt -= 1; }

    const want = pointer.active && set.attraction > 0;
    force.active = want;
    force.glow += ((want ? set.attraction : 0) - force.glow) * Math.min(1, dt * 6);
    if (want) {
      const k = Math.min(1, dt * 3.5);
      force.x += (pointer.x - force.x) * k;
      force.y += (pointer.y - force.y) * k;
    }
    const R2 = (FORCE_RADIUS * u) ** 2, ballR = FORCE_RADIUS * u * BALL;
    const pull = FORCE_INTENSITY * 520 * u * set.attraction;
    const pullDamp = Math.exp(-FORCE_DAMPING * 4 * dt), ballDamp = Math.exp(-10 * dt);
    const freeDamp = Math.exp(-0.6 * dt), homeDamp = Math.exp(-HOMING_C * dt);

    // Noise as a field on a coarse grid, evaluated once per frame (hero's formula),
    // scaled by turbulence: 0.25 = the hero's amount, 1 = eight times livelier.
    const amp = NOISE_VARIATION * 1.8 * u * 8 * set.turbulence ** 1.5;
    const nk = (Math.PI * 2) / (NOISE_SCALE * u * 4);
    const cell = Math.max(8, NOISE_SCALE * u * 0.5);
    const gw = Math.ceil(w / cell) + 1, gh = Math.ceil(h / cell) + 1;
    if (!fieldX || fieldX.length !== gw * gh) { fieldX = new Float32Array(gw * gh); fieldY = new Float32Array(gw * gh); }
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const x = gx * cell, y = gy * cell, k = gy * gw + gx;
        fieldX[k] = amp * (Math.sin(y * nk + x * nk * 0.37 + time * 0.9) + 0.5 * Math.sin(y * nk * 2.1 - x * nk * 0.8 - time * 1.3));
        fieldY[k] = amp * (Math.cos(x * nk - y * nk * 0.41 - time * 0.8) + 0.5 * Math.cos(x * nk * 1.9 + y * nk * 0.7 + time * 1.1)) + GRAVITY * 5 * u;
      }
    }

    for (let i = 0; i < n; i++) {
      let x = px[i], y = py[i], ax, ay, damp;
      const dx = force.x - x, dy = force.y - y;
      if (want && dx * dx + dy * dy < R2) {
        // Pulled to its own spot in the ball; eases off close in so it settles.
        const bx = dx + offX[i] * ballR, by = dy + offY[i] * ballR;
        const bd = Math.sqrt(bx * bx + by * by) + 0.001;
        const f = Math.min(pull, bd * 90);
        ax = (bx / bd) * f; ay = (by / bd) * f;
        damp = bd < ballR ? ballDamp : pullDamp;
        homing[i] = 0;
      } else if (homing[i]) {
        const hx = tx[i] - x, hy = ty[i] - y;
        ax = hx * HOMING_K; ay = hy * HOMING_K; damp = homeDamp;
        if (hx * hx + hy * hy < 4) homing[i] = 0;
      } else {
        let gx = (x / cell + 0.5) | 0, gy = (y / cell + 0.5) | 0;
        gx = gx < 0 ? 0 : gx >= gw ? gw - 1 : gx;
        gy = gy < 0 ? 0 : gy >= gh ? gh - 1 : gy;
        ax = fieldX[gy * gw + gx]; ay = fieldY[gy * gw + gx]; damp = freeDamp;
      }
      vx[i] = (vx[i] + ax * dt) * damp;
      vy[i] = (vy[i] + ay * dt) * damp;
      px[i] = x + vx[i] * dt;
      py[i] = y + vy[i] * dt;
      age[i] += dt;
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    if (force.glow > 0.01) {
      const s = FORCE_RADIUS * unit * BALL * 7;
      ctx.globalAlpha = Math.min(1, force.glow * 1.2);
      ctx.drawImage(ballSprite, force.x - s / 2, force.y - s / 2, s, s);
      ctx.globalAlpha = 1;
    }
    const s = Math.max(2.4, unit * 2.1), half = s / 2, life = set.life;
    let count = 0;
    for (let i = 0; i < set.count; i++) {
      const a = 1 - age[i] / life, x = px[i], y = py[i];
      if (a <= 0 || x < -s || y < -s || x > w + s || y > h + s) continue;
      count++;
      const lvl = (a * STEPS) | 0;
      if (lvl > 0) ctx.drawImage(dots[lvl - 1], x - half, y - half, s, s);
    }
    ctx.globalCompositeOperation = 'source-over';
    alive = count;
  }

  function showStats() {
    $('[data-alive]').textContent = alive.toLocaleString('en-US');
    $('[data-ms]').textContent = reducedMotion ? '–' : ms.toFixed(1);
  }
  function stats(now) { if (now - lastStats >= 400) { lastStats = now; showStats(); } }

  function frame(now) {
    raf = 0;
    if (!visible) return;
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    const t0 = performance.now();
    step(dt);
    draw();
    const cost = performance.now() - t0; // JS time for physics + draw calls
    ms = ms ? ms * 0.9 + cost * 0.1 : cost;
    stats(now);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!reducedMotion && visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } }

  const announce = () => { tag.textContent = `Forming “${word}” · ${set.count.toLocaleString('en-US')} particles`; };

  // ---- Controls ----
  const readRanges = () => {
    const [c, a, t, l] = inputs.map((el) => Number(el.value));
    const before = set.count;
    Object.assign(set, { count: c, attraction: a, turbulence: t, life: l });
    inputs[0].nextElementSibling.textContent = c.toLocaleString('en-US');
    inputs[1].nextElementSibling.textContent = a.toFixed(2);
    inputs[2].nextElementSibling.textContent = t.toFixed(2);
    inputs[3].nextElementSibling.textContent = `${l.toFixed(1)} s`;
    return before;
  };
  readRanges();
  inputs.forEach((el) => on(el, 'input', () => {
    const before = readRanges();
    if (reducedMotion) { prewarm(); draw(); } else if (set.count > before) prewarm(before); // new slots join at once
    cursor %= set.count;
    clearTimeout(tagTimer);
    tagTimer = setTimeout(announce, 250);
    showStats();
  }));

  on(wordInput, 'input', () => {
    clearTimeout(wordTimer);
    wordTimer = setTimeout(() => {
      const next = wordInput.value.trim().slice(0, 12);
      if (!next || next === word) return;
      word = next;
      reform();
      announce();
    }, 180);
  });

  // Burst: every particle is flung outward from the middle; newborns rebuild the word.
  on($('[data-burst]'), 'click', () => {
    for (let i = 0; i < set.count; i++) {
      const dx = px[i] - w / 2, dy = py[i] - h / 2, d = Math.hypot(dx, dy) || 1;
      const sp = 260 + Math.random() * 520;
      if (reducedMotion) { px[i] += (dx / d) * sp * 0.25; py[i] += (dy / d) * sp * 0.25; continue; }
      vx[i] = (dx / d) * sp + (Math.random() - 0.5) * 120;
      vy[i] = (dy / d) * sp + (Math.random() - 0.5) * 120;
      homing[i] = 0;
    }
    if (reducedMotion) { draw(); showStats(); }
  });

  // Pointer = attractor. No preventDefault: the canvas keeps touch-action: pan-y.
  const move = (e) => {
    if (reducedMotion) return;
    const r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    if (!pointer.active && !force.active) { force.x = pointer.x; force.y = pointer.y; }
    pointer.active = true;
  };
  // Letting go: the light held in the ball streams back into the word.
  const release = () => {
    if (!pointer.active) return;
    pointer.active = false;
    const R2 = (FORCE_RADIUS * unit) ** 2;
    for (let i = 0; i < set.count; i++) {
      if ((px[i] - force.x) ** 2 + (py[i] - force.y) ** 2 > R2) continue;
      const [x, y] = site();
      tx[i] = x; ty[i] = y; homing[i] = 1;
    }
  };
  on(canvas, 'pointermove', move);
  on(canvas, 'pointerdown', move);
  on(canvas, 'pointerleave', release);
  on(canvas, 'pointercancel', release);
  on(canvas, 'pointerup', (e) => { if (e.pointerType !== 'mouse') release(); });

  // Size: canvas follows its panel; the word is re-sampled for the new size.
  const ro = new ResizeObserver(([en]) => {
    w = Math.max(1, en.contentRect.width);
    h = Math.max(1, en.contentRect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const first = !edge.length && !face.length;
    if (first) { buildSites(); prewarm(); } else reform();
    draw();
    showStats();
  });
  ro.observe(canvas);

  // Animate only while on screen.
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) start();
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  io.observe(root);

  // Geist may still be loading: re-sample the word once it is ready.
  document.fonts?.ready.then(() => { if (!destroyed && w > 1) { reform(); draw(); } });
  announce();

  return {
    destroy() {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(wordTimer);
      clearTimeout(tagTimer);
      ro.disconnect();
      io.disconnect();
      cleanups.forEach((fn) => fn());
      root.innerHTML = '';
    },
  };
}
