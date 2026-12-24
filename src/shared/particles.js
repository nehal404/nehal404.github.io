// Shared particle engine: one field of light that lives behind the whole page and is
// re-shaped as you scroll (hero name -> portrait -> ambient dust), Igloo-style.
//
// The look of a single shape is a 2D port of the original Spline scene
// ("final particle worked"):
//
//   Text "NEHAL ALAA"   3D extruded text, 891 × 100 × 123 units, mesh itself hidden.
//   Particle Emitter    emits from the text's SURFACE, birth rate 2000/s, lifetime 2s,
//                       speed 2 along the surface normals, linear alpha fade-out,
//                       constant size, white "Dot Blur" sprite, gravity 0.2,
//                       Fbm noise (scale 50, variation 1.5).
//   Particle Force      Attractor, sphere 200 units across (radius = letter height),
//                       inside-area only, intensity 5, damping 2. A "Follow" event moves
//                       it after the cursor (damping 1); it resets on hover-out.
//   Effects             Bloom (large, intensity 1, threshold 0.25).
//
// Why the edges glow: the extrusion's side walls are 123 units deep but, seen from the
// front, collapse onto the outline, so a large share of all particles is born on a thin
// band along the edges. We reproduce that with area-weighted emission: outline sites
// carry perimeter × depth, interior sites carry 2 × face area.
//
// Shapes & morphing: `setShapes([...])` takes an ordered list (see textShape,
// imageShape, ambientShape); `setProgress(p)` with p in [0, n-1] picks which shape new
// particles are born on. Between two shapes, newborns of the next shape start on the
// previous one and fly to their spot (homing), so light visibly streams from one form
// into the next while the old form fades with its particles' lifetime.
//
// Coordinates: particles live in DOCUMENT space (px, scroll included); the canvas is
// fixed to the viewport and the shader subtracts the scroll offset. So forms scroll with
// their section, and particles in flight keep flying while the page moves.
//
// On touch screens the browser scrolls the page without waiting for us, so a fixed canvas
// would trail behind the photo it surrounds. There the canvas is part of the page instead
// (`flow`): taller than the screen, scrolled by the browser with everything else, and moved
// along only when its spare edge runs out.
//
// Units: 1 Spline unit = capHeight / 100 px of the name, so the effect scales with it.
// Performance: WebGL point sprites, one draw call per pass (particles + a soft bloom
// pass), additive blending; physics is a flat typed-array loop, the noise field is
// evaluated on a coarse grid. Canvas 2D fallback. Touch only plays inside the elements
// given to playOn(), and everywhere else it only scrolls.

const MAX_DPR = 2;
const LIFETIME = 2;            // s
const DEPTH = 123;             // extrusion depth, units (text height = 100)
const EMIT_SPEED = 2;          // along the surface normal
const SPEED_SCALE = 1.5;       // Spline's particle speed unit vs scene units (tuned by eye)
const GRAVITY = 0.2;
const NOISE_SCALE = 50;        // units
const NOISE_VARIATION = 1.5;
const FORCE_RADIUS = 100;      // units (sphere size 200)
const FORCE_INTENSITY = 5;
const FORCE_DAMPING = 2;
const FOLLOW_DAMPING = 1;
const BALL_RADIUS = 0.26;      // visible ball, as a fraction of the force radius
const HOMING_K = 42;           // 1/s², spring pulling a morphing particle to its new spot
const HOMING_C = 12;           // 1/s, its damping (≈ critical)
const FLOW = 1.6;              // height of a flowing canvas, in screens (matches global.css)
const HOLD = 120;              // ms: a finger that moves sooner is scrolling, later is playing

export class ParticleField {
  /**
   * @param {HTMLCanvasElement} canvas  Fixed, viewport-sized drawing surface.
   * @param {object} [options]
   * @param {number} [options.maxParticles] Live particles (birth rate = this / lifetime).
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.renderer = createGLRenderer(canvas) || new Canvas2DRenderer(canvas);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const gl = this.renderer.kind === 'webgl';
    this.maxParticles = options.maxParticles ?? (gl ? (coarse ? 7000 : 12000) : (coarse ? 1800 : 2600));

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.flow = Boolean(options.flow && coarse && !this.reducedMotion);
    canvas.classList.toggle('is-flowing', this.flow);
    this.top = window.scrollY;   // document y of the canvas's top edge
    this.docH = 0;
    this.shapes = [];
    this.layers = [];
    this.progress = 0;
    this.interactive = true;
    this.pointer = { cx: 0, cy: 0, active: false };   // client coords
    this.force = { x: 0, y: 0, active: false };        // document coords
    this.scrollY = window.scrollY;
    this.unit = 1;
    this.running = false;
    this.animationId = null;
    this.count = 0;
    this.time = 0;
    this._last = 0;

    this._touchedAt = -1e9;
    this._scrolledAt = -1e9;
    // A tap is followed by a made-up mouse move, which would leave the light stuck there.
    this._onMouseMove = (e) => performance.now() - this._touchedAt > 900 && this._setPointer(e.clientX, e.clientY);
    this._onTouch = () => { this._touchedAt = performance.now(); };
    this._onScroll = () => { this._scrolledAt = performance.now(); };
    this._cleanups = [];
    this._release = () => { this.pointer.active = false; };
    this._onMouseOut = (e) => { if (!e.relatedTarget) this._release(); };
    this._tick = (now) => {
      if (!this.running) return;
      const dt = this._last ? Math.min((now - this._last) / 1000, 1 / 30) : 1 / 60;
      this._last = now;
      this.scrollY = window.scrollY;
      this._place();
      this._step(dt);
      for (const l of this.layers) l.update(this, dt);
      this.renderer.draw(this);
      this.animationId = requestAnimationFrame(this._tick);
    };
    this._onContextLost = (e) => { e.preventDefault(); this._contextLost = true; };
    this._onContextRestored = () => {
      this._contextLost = false;
      this.renderer = createGLRenderer(canvas) || this.renderer;
      this.build();
      this.renderFrame();
    };
    // Re-layout when the viewport or anything in the page changes size (fonts loading,
    // images decoding, sections reflowing). Batched to one rebuild per frame.
    this._scheduled = false;
    this._force = false;
    this._layoutKey = '';
    this._scheduleBuild = (force = false) => {
      this.docH = document.body.offsetHeight;
      this._force ||= force === true;
      if (this._scheduled) return;
      this._scheduled = true;
      requestAnimationFrame(() => {
        this._scheduled = false;
        const forced = this._force;
        this._force = false;
        if (!forced && this._computeLayoutKey() === this._layoutKey) return;
        this.build();
        if (!this.running) this.renderFrame();
      });
    };
    this._resizeObserver = new ResizeObserver(this._scheduleBuild);
    this._resizeObserver.observe(document.body);
    window.addEventListener('resize', this._scheduleBuild);

    canvas.addEventListener('webglcontextlost', this._onContextLost);
    canvas.addEventListener('webglcontextrestored', this._onContextRestored);
    document.addEventListener('mousemove', this._onMouseMove, { passive: true });
    document.addEventListener('touchstart', this._onTouch, { passive: true });
    document.addEventListener('touchend', this._onTouch, { passive: true });
    window.addEventListener('scroll', this._onScroll, { passive: true });
    document.addEventListener('mouseout', this._onMouseOut);
  }

  /**
   * Let a finger play with the light inside `el` without the page scrolling away: holding or
   * dragging sideways plays, a quick flick still scrolls.
   */
  playOn(el) {
    let mode = '';
    let x = 0;
    let y = 0;
    let at = 0;
    let timer = 0;
    const play = (px, py) => { mode = 'play'; this._setPointer(px, py); };
    const start = (e) => {
      clearTimeout(timer);
      if (mode === 'play') this._release();
      mode = '';
      // two fingers zoom; a finger that stops a moving page only stops it
      if (e.touches.length > 1 || performance.now() - this._scrolledAt < 120 || e.target.closest?.('.halo-peek-hit')) return;
      mode = 'wait';
      at = performance.now();
      ({ clientX: x, clientY: y } = e.touches[0]);
      timer = setTimeout(() => mode === 'wait' && play(x, y), HOLD);
    };
    const move = (e) => {
      if (!mode) return;
      const t = e.touches[0];
      if (mode === 'wait') {
        clearTimeout(timer);
        if (Math.abs(t.clientX - x) <= Math.abs(t.clientY - y) && performance.now() - at < HOLD) return void (mode = '');
      }
      if (!e.cancelable) return end(); // the page has already started to scroll
      e.preventDefault();
      play(t.clientX, t.clientY);
    };
    const end = () => {
      clearTimeout(timer);
      if (mode === 'play') this._release();
      mode = '';
    };
    const list = [['touchstart', start, true], ['touchmove', move, false], ['touchend', end, true], ['touchcancel', end, true]];
    list.forEach(([type, fn, passive]) => el.addEventListener(type, fn, { passive }));
    this._cleanups.push(() => list.forEach(([type, fn]) => el.removeEventListener(type, fn)));
  }

  /** Where the canvas is on the page. A flowing one moves only when the screen nears its edge. */
  _place() {
    if (!this.flow) {
      this.top = this.scrollY;
      return;
    }
    const spare = (this.h - this.viewH) / 2;
    const want = this.scrollY - spare;
    if (Math.abs(want - this.top) < spare * 0.45 && this._placed) return;
    this._placed = true;
    const top = Math.round(Math.max(0, Math.min(want, this.docH - this.h)));
    if (top === this.top && this.canvas.style.transform) return;
    this.top = top;
    this.canvas.style.transform = `translate3d(0, ${top}px, 0)`;
  }

  /** Ordered list of shapes the field can take (see the shape factories below). */
  setShapes(shapes) {
    this.shapes = shapes;
    shapes.forEach((s) => s.onChange?.(() => this._scheduleBuild(true)));
    this.build();
  }

  // Viewport size + every anchor's box in document coords: if none of these moved, the
  // emission sites are still right and a rebuild (which re-seeds every particle) is skipped.
  _computeLayoutKey() {
    const sx = window.scrollX;
    const sy = window.scrollY;
    // on a phone the height changes whenever the browser's bar slides away: not a new layout
    const parts = [window.innerWidth, this.flow ? 0 : window.innerHeight];
    [...this.shapes, ...this.layers].forEach((s) => {
      if (!s.anchor) return;
      const r = s.anchor.getBoundingClientRect();
      parts.push(r.left + sx, r.top + sy, r.width, r.height);
    });
    return parts.map(Math.round).join(',');
  }

  /**
   * Extra layers drawn with the field (e.g. depthCloud). Each has build(ctx),
   * update(field, dt) and exposes pos (Float32Array x,y,alpha), count, size (px).
   */
  addLayer(layer) {
    this.layers.push(layer);
    layer.build({ w: this.w, h: this.viewH, scrollX: window.scrollX, scrollY: window.scrollY });
    if (layer.anchor) this._layoutKey = ''; // include it in the next layout check
    return layer;
  }

  /** 0 = first shape, 1 = second, fractions = morphing between neighbours. */
  setProgress(p) {
    const max = Math.max(0, this.shapes.length - 1);
    this.progress = Math.min(max, Math.max(0, p));
  }

  /** Scatter every particle over the screen and let it fly into the first shape. */
  intro() {
    const { pos, tx, ty, homing, vx, vy, count } = this;
    if (!count || this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      tx[i] = pos[i * 3];
      ty[i] = pos[i * 3 + 1];
      homing[i] = 1;
      pos[i * 3] = Math.random() * this.w;
      pos[i * 3 + 1] = this.top + Math.random() * this.h;
      vx[i] = 0;
      vy[i] = 0;
    }
  }

  _setPointer(clientX, clientY) {
    if (!this.running) return;
    if (!this.pointer.active && !this.force.active) {
      // Entering: the force starts at the cursor rather than sweeping in from afar.
      this.force.x = clientX;
      this.force.y = clientY + window.scrollY;
    }
    this.pointer.cx = clientX;
    this.pointer.cy = clientY;
    this.pointer.active = true;
  }

  build() {
    this._layoutKey = this._computeLayoutKey();
    const c = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(c.width));
    this.h = Math.max(1, Math.round(c.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.viewH = this.flow ? this.h / FLOW : this.h;
    this.scrollY = window.scrollY;
    this.docH = document.body.offsetHeight;
    this._placed = false;
    this._place();

    const ctx = { w: this.w, h: this.viewH, scrollX: window.scrollX, scrollY: window.scrollY };
    this.shapes.forEach((s) => { s.data = s.build(ctx); });
    this.layers.forEach((l) => l.build(ctx));
    // Physics scale comes from the first shape that defines one (the name).
    this.unit = this.shapes.find((s) => s.data?.unit)?.data.unit || Math.max(0.6, this.viewH / 900);

    this._allocate();
    this.renderer.resize(this);
    this._prewarm();
  }

  _allocate() {
    const n = this.maxParticles;
    if (this.count === n) return;
    this.count = n;
    this.pos = new Float32Array(n * 3);  // x, y (document px), alpha: uploaded as-is
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.age = new Float32Array(n);
    this.bright = new Float32Array(n);  // per-particle intensity (shape's)
    this.tx = new Float32Array(n);      // homing target
    this.ty = new Float32Array(n);
    this.homing = new Uint8Array(n);
    // Each particle's resting spot inside the cursor ball, as a unit offset from the
    // force centre (a point of a sphere projected to 2D: fuzzy ball, not a single dot).
    this.offX = new Float32Array(n);
    this.offY = new Float32Array(n);
    this._cursor = 0;
    this._spawnDebt = 0;
  }

  // A full population at evenly spread ages, so the current shape is there at once.
  // Slot 0 is the oldest, which is the next one the ring buffer reuses.
  _prewarm() {
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const age = LIFETIME * (1 - (i + 0.5) / n);
      this._spawn(i, true);
      this.age[i] = age;
      this.pos[i * 3] += this.vx[i] * age * 0.6;
      this.pos[i * 3 + 1] += this.vy[i] * age * 0.6;
      this.pos[i * 3 + 2] = (1 - age / LIFETIME) * this.bright[i];
    }
    this._cursor = 0;
  }

  _pick() {
    const n = this.shapes.length;
    if (!n) return { to: null, from: null, f: 0 };
    const p = this.progress;
    const i0 = Math.min(n - 1, Math.floor(p));
    const f = p - i0;
    if (f > 0 && i0 + 1 < n && Math.random() < f) {
      return { to: this.shapes[i0 + 1], from: f < 0.97 ? this.shapes[i0] : null, f };
    }
    // Still the current shape; while the next one takes over, the old form loosens.
    return { to: this.shapes[i0], from: null, f, leaving: f > 0 };
  }

  _spawn(i, settled = false) {
    const speed = EMIT_SPEED * SPEED_SCALE * this.unit;
    const { to, from, f, leaving } = settled ? { to: this.shapes[Math.round(this.progress)] } : this._pick();
    const s = sampleShape(to, this, speed);
    let { x, y, vx, vy } = s;
    if (leaving) {
      // The form being left sheds its light: newborns drift off faster as it fades.
      const a = Math.random() * Math.PI * 2;
      vx += Math.cos(a) * speed * 3 * f;
      vy += Math.sin(a) * speed * 3 * f - speed * 2 * f;
    }
    this.homing[i] = 0;
    if (from && s.alive && !settled) {
      const o = sampleShape(from, this, speed);
      if (o.alive) {
        this.tx[i] = x;
        this.ty[i] = y;
        x = o.x;
        y = o.y;
        vx = 0;
        vy = 0;
        this.homing[i] = 1;
      }
    }
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.bright[i] = s.alive ? s.bright : 0;
    this.pos[i * 3 + 2] = this.bright[i];
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.age[i] = 0;
    let ox;
    let oy;
    let oz;
    do {
      ox = Math.random() * 2 - 1;
      oy = Math.random() * 2 - 1;
      oz = Math.random() * 2 - 1;
    } while (ox * ox + oy * oy + oz * oz > 1);
    this.offX[i] = ox;
    this.offY[i] = oy;
  }

  start() {
    if (this.running) return;
    if (this.reducedMotion) {
      this.renderFrame();
      return;
    }
    this.running = true;
    this._last = 0;
    this.animationId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    this.pointer.active = false;
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animationId = null;
  }

  /** Draw once without animating (reduced motion, or while stopped). */
  renderFrame() {
    if (this._contextLost) return;
    this.scrollY = window.scrollY;
    this._place();
    for (const l of this.layers) l.update(this, 0);
    this.renderer.draw(this);
  }

  _step(dt) {
    const { pos, vx, vy, age, bright, offX, offY, tx, ty, homing, count, pointer, force } = this;
    const u = this.unit;
    this.time += dt;
    const t = this.time;
    const sy = this.top;

    // Births: constant rate, reusing the oldest slot (all particles share one lifetime).
    this._spawnDebt += (count / LIFETIME) * dt;
    while (this._spawnDebt >= 1) {
      this._spawn(this._cursor);
      this._cursor = (this._cursor + 1) % count;
      this._spawnDebt -= 1;
    }

    // The force follows the cursor with a little lag (Follow, damping 1).
    const wantForce = pointer.active && this.interactive;
    force.active = wantForce;
    if (wantForce) {
      const k = Math.min(1, dt * (3.5 / FOLLOW_DAMPING));
      force.x += (pointer.cx - force.x) * k;
      force.y += (pointer.cy + this.scrollY - force.y) * k;
    }
    const R = FORCE_RADIUS * u;
    const R2 = R * R;
    const ballR = R * BALL_RADIUS;
    const pullAcc = FORCE_INTENSITY * 520 * u;
    const pullDamp = Math.exp(-FORCE_DAMPING * 4 * dt);
    const freeDamp = Math.exp(-0.6 * dt);
    const ballDamp = Math.exp(-10 * dt);
    const homeDamp = Math.exp(-HOMING_C * dt);
    const ballStiff = 90;
    const g = GRAVITY * 5 * u;

    // Fbm-like noise as a field in space, evaluated once per frame on a coarse grid
    // covering the canvas (in document coords), then looked up per particle.
    const nAmp = NOISE_VARIATION * 1.8 * u;
    const nk = (Math.PI * 2) / (NOISE_SCALE * u * 4);
    const cell = Math.max(8, NOISE_SCALE * u * 0.5);
    const gw = Math.ceil(this.w / cell) + 1;
    const gh = Math.ceil(this.h / cell) + 1;
    if (!this._fieldX || this._fieldX.length !== gw * gh) {
      this._fieldX = new Float32Array(gw * gh);
      this._fieldY = new Float32Array(gw * gh);
    }
    const fieldX = this._fieldX;
    const fieldY = this._fieldY;
    for (let gy = 0; gy < gh; gy++) {
      const py = sy + gy * cell;
      for (let gx = 0; gx < gw; gx++) {
        const px = gx * cell;
        const k = gy * gw + gx;
        fieldX[k] = nAmp * (Math.sin(py * nk + px * nk * 0.37 + t * 0.9) + 0.5 * Math.sin(py * nk * 2.1 - px * nk * 0.8 - t * 1.3));
        fieldY[k] = nAmp * (Math.cos(px * nk - py * nk * 0.41 - t * 0.8) + 0.5 * Math.cos(px * nk * 1.9 + py * nk * 0.7 + t * 1.1)) + g;
      }
    }
    const invCell = 1 / cell;
    const fx = force.x;
    const fy = force.y;

    for (let i = 0; i < count; i++) {
      const j = i * 3;
      let x = pos[j];
      let y = pos[j + 1];
      let ax;
      let ay;
      let damp;
      let captured = false;
      if (wantForce) {
        const dx = fx - x;
        const dy = fy - y;
        if (dx * dx + dy * dy < R2) {
          // Pulled toward its own spot in the ball; eases off close in so it settles.
          const bx = dx + offX[i] * ballR;
          const by = dy + offY[i] * ballR;
          const bd = Math.sqrt(bx * bx + by * by) + 0.001;
          const f = Math.min(pullAcc, bd * ballStiff);
          ax = (bx / bd) * f;
          ay = (by / bd) * f;
          damp = bd < ballR ? ballDamp : pullDamp;
          captured = true;
          homing[i] = 0;
        }
      }
      if (!captured) {
        if (homing[i]) {
          const hx = tx[i] - x;
          const hy = ty[i] - y;
          ax = hx * HOMING_K;
          ay = hy * HOMING_K;
          damp = homeDamp;
          if (hx * hx + hy * hy < 4) homing[i] = 0; // arrived: back to the shape's own drift
        } else {
          let gx = (x * invCell + 0.5) | 0;
          let gy = ((y - sy) * invCell + 0.5) | 0;
          gx = gx < 0 ? 0 : gx >= gw ? gw - 1 : gx;
          gy = gy < 0 ? 0 : gy >= gh ? gh - 1 : gy;
          const fk = gy * gw + gx;
          ax = fieldX[fk];
          ay = fieldY[fk];
          damp = freeDamp;
        }
      }
      const nvx = (vx[i] + ax * dt) * damp;
      const nvy = (vy[i] + ay * dt) * damp;
      vx[i] = nvx;
      vy[i] = nvy;
      x += nvx * dt;
      y += nvy * dt;
      const a = (age[i] += dt);
      pos[j] = x;
      pos[j + 1] = y;
      pos[j + 2] = a >= LIFETIME ? 0 : (1 - a / LIFETIME) * bright[i]; // linear fade-out
    }
  }

  destroy() {
    this.stop();
    this._resizeObserver.disconnect();
    window.removeEventListener('resize', this._scheduleBuild);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('touchstart', this._onTouch);
    document.removeEventListener('touchend', this._onTouch);
    window.removeEventListener('scroll', this._onScroll);
    this._cleanups.forEach((off) => off());
    document.removeEventListener('mouseout', this._onMouseOut);
    this.renderer.destroy?.();
  }
}

// ---------------------------------------------------------------------------------------
// Shapes. Each factory returns { build(ctx) -> data, onChange?(cb) }. `data` holds the
// emission sites in document coordinates:
//   edge      Float32Array [x, y, nx, ny, ...]  outline sites + outward normals
//   face      Float32Array [x, y, ...]          interior sites
//   faceCdf   Float32Array (optional)           cumulative weights over face sites
//   edgeShare fraction of births on the outline
//   emit      emission speed factor along the normal
//   bright    particle intensity
//   unit      px per Spline unit (only the name defines it)

function boxOf(anchor, ctx) {
  const r = anchor.getBoundingClientRect();
  return {
    x: Math.round(r.left + ctx.scrollX),
    y: Math.round(r.top + ctx.scrollY),
    w: Math.max(1, Math.round(r.width)),
    h: Math.max(1, Math.round(r.height)),
  };
}

// Outline + interior sites from an alpha mask (and optional per-pixel face weights).
function sitesFromMask(data, bw, bh, ox, oy, weightAt) {
  const A = (x, y) => (x >= 0 && y >= 0 && x < bw && y < bh ? data[(y * bw + x) * 4 + 3] : 0);
  const edge = [];
  const face = [];
  const cdf = weightAt ? [] : null;
  let acc = 0;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (A(x, y) < 128) continue;
      if (weightAt) {
        const wgt = weightAt((y * bw + x) * 4);
        if (wgt > 0) {
          face.push(ox + x, oy + y);
          acc += wgt;
          cdf.push(acc);
        }
      } else {
        face.push(ox + x, oy + y);
      }
      if (A(x - 1, y) < 128 || A(x + 1, y) < 128 || A(x, y - 1) < 128 || A(x, y + 1) < 128) {
        const nx = A(x - 2, y) - A(x + 2, y);
        const ny = A(x, y - 2) - A(x, y + 2);
        const nl = Math.hypot(nx, ny) || 1;
        edge.push(ox + x, oy + y, nx / nl, ny / nl);
      }
    }
  }
  return {
    edge: new Float32Array(edge),
    face: new Float32Array(face),
    faceCdf: cdf ? new Float32Array(cdf) : null,
  };
}

/**
 * The Spline name: text fitted into `anchor`, edges glowing.
 * @param {{anchor:HTMLElement, getTextConfig?:(w:number,h:number)=>object}} opts
 */
export function textShape({ anchor, getTextConfig = defaultTextConfig, bright = 1 }) {
  return {
    kind: 'text',
    anchor,
    build(ctx) {
      const b = boxOf(anchor, ctx);
      const cfg = getTextConfig(b.w, b.h);
      const mask = document.createElement('canvas');
      mask.width = b.w;
      mask.height = b.h;
      const mctx = mask.getContext('2d', { willReadFrequently: true });
      const family = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
      const ratio = cfg.lineHeight ?? 1;
      mctx.font = `900 100px ${family}`;
      const widest = Math.max(...cfg.lines.map((l) => mctx.measureText(l).width));
      const fontSize = Math.floor(Math.min(
        (b.w * (cfg.fill ?? 0.92) * 100) / widest,
        (b.h * 0.9) / (cfg.lines.length * ratio),
      ));
      const lineHeight = fontSize * ratio;
      const lineY = (i) => b.h / 2 + (i - (cfg.lines.length - 1) / 2) * lineHeight;
      mctx.fillStyle = '#fff';
      mctx.font = `900 ${fontSize}px ${family}`;
      mctx.textAlign = 'center';
      mctx.textBaseline = 'middle';
      cfg.lines.forEach((line, i) => mctx.fillText(line, b.w / 2, lineY(i)));
      // Cap height (measured from the alphabetic baseline; 'middle' would give half).
      mctx.textBaseline = 'alphabetic';
      const capHeight = mctx.measureText('H').actualBoundingBoxAscent || fontSize * 0.72;
      const unit = capHeight / 100;
      const sites = sitesFromMask(mctx.getImageData(0, 0, b.w, b.h).data, b.w, b.h, b.x, b.y);
      const sideWeight = (sites.edge.length / 4) * DEPTH * unit;
      const faceWeight = 2 * (sites.face.length / 2);
      return { ...sites, edgeShare: sideWeight / (sideWeight + faceWeight || 1), emit: 1, bright, unit };
    },
  };
}

/**
 * A picture drawn in light: particles are born more often where the image is bright,
 * plus a thin rim along its silhouette. The image is fitted ('contain', bottom-aligned)
 * into `anchor`.
 * With `rim: 1` only the silhouette emits: an outline / aura of light around the picture
 * (use it when the real photo sits on top, so no particle ever covers the face).
 * @param {{anchor:HTMLElement, src:string, bright?:number, rim?:number, gamma?:number,
 *          emit?:number, emitJitter?:number}} opts
 */
export function imageShape({ anchor, src, bright = 0.85, rim = 0.16, gamma = 1.5, floor = 0.035, emit = 0.18, emitJitter = 0 }) {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  let notify = null;
  img.addEventListener('load', () => notify?.());
  return {
    kind: 'image',
    anchor,
    onChange(cb) { notify = cb; },
    build(ctx) {
      if (!img.complete || !img.naturalWidth) return null;
      const b = boxOf(anchor, ctx);
      // Sample at most ~600px tall: plenty of sites, bounded setup cost.
      const s = Math.min(1, 600 / b.h);
      const mw = Math.max(1, Math.round(b.w * s));
      const mh = Math.max(1, Math.round(b.h * s));
      const fit = Math.min(mw / img.naturalWidth, mh / img.naturalHeight);
      const dw = img.naturalWidth * fit;
      const dh = img.naturalHeight * fit;
      const mask = document.createElement('canvas');
      mask.width = mw;
      mask.height = mh;
      const mctx = mask.getContext('2d', { willReadFrequently: true });
      mctx.drawImage(img, (mw - dw) / 2, mh - dh, dw, dh);
      const data = mctx.getImageData(0, 0, mw, mh).data;
      const weightAt = (k) => {
        const lum = (0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]) / 255;
        // A small floor keeps dark areas (the hijab) faintly present, not empty.
        return floor + lum ** gamma;
      };
      const sites = sitesFromMask(data, mw, mh, 0, 0, weightAt);
      // Scale mask coords back to page px.
      const inv = 1 / s;
      for (let i = 0; i < sites.face.length; i += 2) {
        sites.face[i] = b.x + sites.face[i] * inv;
        sites.face[i + 1] = b.y + sites.face[i + 1] * inv;
      }
      const edge = [];
      const bottom = b.y + (mh - 2) * inv;
      for (let i = 0; i < sites.edge.length; i += 4) {
        const y = b.y + sites.edge[i + 1] * inv;
        if (y >= bottom) continue; // the cut at the bottom of the photo is not a rim
        edge.push(b.x + sites.edge[i] * inv, y, sites.edge[i + 2], sites.edge[i + 3]);
      }
      sites.edge = new Float32Array(edge);
      sites.jitter = inv;
      return { ...sites, edgeShare: rim, emit, emitJitter, bright, fadeBottom: { y0: b.y + b.h * 0.8, y1: b.y + b.h } };
    },
  };
}

/** Sparse drifting dust over whatever part of the page is on screen. */
export function ambientShape({ density = 0.07, bright = 0.45 } = {}) {
  return { kind: 'ambient', build: () => ({ density, bright }) };
}

/**
 * A cloud of light points in real 3D around a point of the page (e.g. behind the
 * portrait): slowly turning, tilted by the cursor, perspective-projected so near points
 * are bigger, brighter and move more (parallax). Anything in front of the canvas, like the
 * photo, hides the part of the cloud behind it, so the cloud reads as depth behind it.
 *
 * @param {{anchor:HTMLElement, count?:number, radius?:number, centerY?:number,
 *          visibility?:(field:ParticleField)=>number}} opts
 *   radius   cloud radius as a fraction of the anchor's width
 *   centerY  vertical centre as a fraction of the anchor's height
 */
export function depthCloud({ anchor, count = 1400, radius = 0.95, centerY = 0.42, visibility = () => 1 }) {
  // Unit-sphere points: most in a soft volume, some on a thin shell, which is what
  // makes the rotation read as a 3D form rather than flat noise.
  const P = new Float32Array(count * 4); // x, y, z, twinkle phase
  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let z;
    do {
      x = Math.random() * 2 - 1;
      y = Math.random() * 2 - 1;
      z = Math.random() * 2 - 1;
    } while (x * x + y * y + z * z > 1);
    if (i % 3 === 0) {
      const l = Math.hypot(x, y, z) || 1;
      const r = 0.92 + Math.random() * 0.08;
      x = (x / l) * r;
      y = (y / l) * r;
      z = (z / l) * r;
    }
    P[i * 4] = x;
    P[i * 4 + 1] = y * 0.9;
    P[i * 4 + 2] = z;
    P[i * 4 + 3] = Math.random() * Math.PI * 2;
  }
  const layer = {
    anchor,
    count,
    pos: new Float32Array(count * 3),
    size: 2,
    cx: 0,
    cy: 0,
    R: 100,
    yaw: 0,
    tiltX: 0,
    tiltY: 0,
    time: 0,
    build(ctx) {
      const b = boxOf(anchor, ctx);
      this.cx = b.x + b.w / 2;
      this.cy = b.y + b.h * centerY;
      this.R = b.w * radius;
    },
    update(field, dt) {
      const vis = Math.max(0, Math.min(1, visibility(field)));
      const pos = this.pos;
      if (vis <= 0) {
        for (let i = 0; i < count; i++) pos[i * 3 + 2] = 0;
        return;
      }
      this.time += dt;
      this.yaw += dt * 0.12;
      // Cursor tilt (smoothed); eases back to rest when the cursor leaves.
      const p = field.pointer;
      const tx = p.active ? ((p.cx / field.w) * 2 - 1) * 0.45 : 0;
      const ty = p.active ? ((p.cy / field.viewH) * 2 - 1) * 0.3 : 0;
      const k = Math.min(1, dt * 2.5);
      this.tiltX += (tx - this.tiltX) * k;
      this.tiltY += (ty - this.tiltY) * k;
      const yaw = this.yaw + this.tiltX;
      const pitch = this.tiltY;
      const cyw = Math.cos(yaw);
      const syw = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const R = this.R;
      const D = 2.8; // camera distance, in radii
      const t = this.time;
      this.size = Math.max(1.6, field.unit * 1.6);
      // Points are written into three depth tiers (far | mid | near) so the renderer can
      // draw each tier at its own sprite size: size is the strongest depth cue.
      const bins = this.bins;
      bins[0] = bins[1] = bins[2] = 0;
      const tierOf = this._tier || (this._tier = new Uint8Array(count));
      const tmp = this._tmp || (this._tmp = new Float32Array(count * 3));
      for (let i = 0; i < count; i++) {
        const j = i * 4;
        const x0 = P[j];
        const y0 = P[j + 1];
        const z0 = P[j + 2];
        // Rotate around Y (yaw), then X (pitch).
        const x1 = x0 * cyw + z0 * syw;
        const z1 = -x0 * syw + z0 * cyw;
        const y2 = y0 * cp - z1 * sp;
        const z2 = y0 * sp + z1 * cp;
        const s = D / (D - z2);            // perspective: z toward the viewer is +
        const near = (z2 + 1) * 0.5;       // 0 far .. 1 near
        const tw = 0.7 + 0.3 * Math.sin(t * 1.7 + P[j + 3]);
        tmp[i * 3] = this.cx + x1 * R * s;
        tmp[i * 3 + 1] = this.cy + y2 * R * s;
        tmp[i * 3 + 2] = vis * tw * (0.18 + 0.82 * near * near);
        const tier = near < 0.45 ? 0 : near < 0.78 ? 1 : 2;
        tierOf[i] = tier;
        bins[tier]++;
      }
      // Counting sort into [far…, mid…, near…].
      let o0 = 0;
      let o1 = bins[0];
      let o2 = bins[0] + bins[1];
      for (let i = 0; i < count; i++) {
        const tier = tierOf[i];
        const o = tier === 0 ? o0++ : tier === 1 ? o1++ : o2++;
        pos[o * 3] = tmp[i * 3];
        pos[o * 3 + 1] = tmp[i * 3 + 1];
        pos[o * 3 + 2] = tmp[i * 3 + 2];
      }
    },
  };
  layer.bins = [count, 0, 0];
  layer.binScale = [0.8, 1.35, 2.1];
  return layer;
}

function sampleShape(shape, field, speed) {
  const d = shape?.data;
  const out = { x: -9999, y: -9999, vx: 0, vy: 0, bright: 0, alive: false };
  if (!d) return out;
  if (shape.kind === 'ambient') {
    if (Math.random() > d.density * (field.h / field.viewH)) return out;
    out.x = Math.random() * field.w;
    out.y = field.top + Math.random() * field.h;
    const a = Math.random() * Math.PI * 2;
    out.vx = Math.cos(a) * speed * 0.6;
    out.vy = Math.sin(a) * speed * 0.6;
    out.bright = d.bright * (0.4 + Math.random() * 0.6);
    out.alive = true;
    return out;
  }
  const j = d.jitter || 1;
  if (Math.random() < d.edgeShare && d.edge.length) {
    const k = (Math.random() * (d.edge.length / 4)) | 0;
    out.x = d.edge[k * 4] + (Math.random() - 0.5) * j;
    out.y = d.edge[k * 4 + 1] + (Math.random() - 0.5) * j;
    // Optional per-particle spread in launch speed: a soft aura instead of one hard band.
    const e = d.emit * (d.emitJitter ? 1 - d.emitJitter + Math.random() * 2 * d.emitJitter : 1);
    out.vx = d.edge[k * 4 + 2] * speed * e;
    out.vy = d.edge[k * 4 + 3] * speed * e;
  } else if (d.face.length) {
    let k;
    if (d.faceCdf) {
      // Weighted pick: binary search the cumulative weights.
      const total = d.faceCdf[d.faceCdf.length - 1];
      const r = Math.random() * total;
      let lo = 0;
      let hi = d.faceCdf.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (d.faceCdf[mid] < r) lo = mid + 1;
        else hi = mid;
      }
      k = lo;
    } else {
      k = (Math.random() * (d.face.length / 2)) | 0;
    }
    out.x = d.face[k * 2] + (Math.random() - 0.5) * j;
    out.y = d.face[k * 2 + 1] + (Math.random() - 0.5) * j;
  } else {
    return out;
  }
  out.bright = d.bright;
  if (d.fadeBottom && out.y > d.fadeBottom.y0) {
    out.bright *= Math.max(0, 1 - (out.y - d.fadeBottom.y0) / (d.fadeBottom.y1 - d.fadeBottom.y0));
  }
  out.alive = true;
  return out;
}

// ---------------------------------------------------------------------------------------
// WebGL renderer. Pass 1: a big, very faint copy of every particle (cheap stand-in for
// Spline's bloom: it only adds up into a visible halo where particles are dense).
// Pass 2: the particles themselves as soft "dot blur" sprites. Both additive.

const VERT = `
attribute vec3 aPos;   // x, y (document px), alpha
uniform vec2 uRes;
uniform float uScroll;
uniform float uSize;   // sprite diameter in device px
varying float vAlpha;
void main() {
  vec2 p = vec2(aPos.x, aPos.y - uScroll);
  vec2 clip = (p / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = uSize;
  vAlpha = aPos.z;
}`;

const FRAG = `
precision mediump float;
varying float vAlpha;
uniform float uAlpha;
uniform float uSoft;   // 0 = dot with a soft rim, 1 = gaussian glow
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float dotA = d < 0.35 ? 1.0 : 1.0 - smoothstep(0.35, 1.0, d);
  float glow = exp(-d * d * 4.0);
  float v = mix(dotA, glow, uSoft) * vAlpha * uAlpha;
  gl_FragColor = vec4(v, v, v, v);
}`;

function createGLRenderer(canvas) {
  let gl;
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  const loc = {
    pos: gl.getAttribLocation(prog, 'aPos'),
    res: gl.getUniformLocation(prog, 'uRes'),
    scroll: gl.getUniformLocation(prog, 'uScroll'),
    size: gl.getUniformLocation(prog, 'uSize'),
    alpha: gl.getUniformLocation(prog, 'uAlpha'),
    soft: gl.getUniformLocation(prog, 'uSoft'),
  };
  const buf = gl.createBuffer();
  const layerBufs = new Map();

  return {
    kind: 'webgl',
    resize(pt) {
      gl.viewport(0, 0, pt.canvas.width, pt.canvas.height);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, pt.pos.byteLength, gl.DYNAMIC_DRAW);
    },
    draw(pt) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!pt.count) return;
      gl.useProgram(prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE); // additive, premultiplied white
      gl.uniform2f(loc.res, pt.w, pt.h);
      gl.uniform1f(loc.scroll, pt.top);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt.pos);
      gl.enableVertexAttribArray(loc.pos);
      gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
      const dot = Math.max(2.5, pt.unit * 2.1) * pt.dpr; // "Size 4" relative to 100-unit text
      // Bloom pass.
      gl.uniform1f(loc.size, dot * 4);
      gl.uniform1f(loc.alpha, 0.035);
      gl.uniform1f(loc.soft, 1);
      gl.drawArrays(gl.POINTS, 0, pt.count);
      // Particles.
      gl.uniform1f(loc.size, dot);
      gl.uniform1f(loc.alpha, 0.7);
      gl.uniform1f(loc.soft, 0);
      gl.drawArrays(gl.POINTS, 0, pt.count);
      // Extra layers (depth cloud…), each with its own buffer.
      for (const layer of pt.layers) {
        let lb = layerBufs.get(layer);
        if (!lb) {
          lb = { buf: gl.createBuffer(), bytes: 0 };
          layerBufs.set(layer, lb);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, lb.buf);
        if (lb.bytes !== layer.pos.byteLength) {
          gl.bufferData(gl.ARRAY_BUFFER, layer.pos, gl.DYNAMIC_DRAW);
          lb.bytes = layer.pos.byteLength;
        } else {
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, layer.pos);
        }
        gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
        // One draw per depth tier (or one for layers without tiers): a faint glow, then
        // the points.
        const bins = layer.bins || [layer.count];
        const scales = layer.binScale || [1];
        let first = 0;
        for (let b = 0; b < bins.length; b++) {
          const n = bins[b];
          if (n > 0) {
            const sz = layer.size * scales[b] * pt.dpr;
            gl.uniform1f(loc.size, sz * 3.5);
            gl.uniform1f(loc.alpha, 0.06);
            gl.uniform1f(loc.soft, 1);
            gl.drawArrays(gl.POINTS, first, n);
            gl.uniform1f(loc.size, sz);
            gl.uniform1f(loc.alpha, 1);
            gl.uniform1f(loc.soft, 0);
            gl.drawArrays(gl.POINTS, first, n);
          }
          first += n;
        }
      }
    },
    destroy() {
      gl.deleteBuffer(buf);
      layerBufs.forEach((lb) => gl.deleteBuffer(lb.buf));
      gl.deleteProgram(prog);
    },
  };
}

// ---------------------------------------------------------------------------------------
// Canvas-2D fallback: one pre-rendered dot sprite per particle, additive.

class Canvas2DRenderer {
  constructor(canvas) {
    this.kind = '2d';
    this.ctx = canvas.getContext('2d');
    this.sprite = makeSprite();
  }

  resize() {}

  draw(pt) {
    const { ctx, sprite } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pt.canvas.width, pt.canvas.height);
    ctx.setTransform(pt.dpr, 0, 0, pt.dpr, 0, -pt.top * pt.dpr);
    ctx.globalCompositeOperation = 'lighter';
    const s = Math.max(2.5, pt.unit * 2.1);
    const top = pt.top - s;
    const bottom = pt.top + pt.h + s;
    for (let i = 0; i < pt.count; i++) {
      const a = pt.pos[i * 3 + 2];
      const y = pt.pos[i * 3 + 1];
      if (a <= 0 || y < top || y > bottom) continue;
      ctx.globalAlpha = a * 0.85;
      ctx.drawImage(sprite, pt.pos[i * 3] - s / 2, y - s / 2, s, s);
    }
    for (const layer of pt.layers) {
      const bins = layer.bins || [layer.count];
      const scales = layer.binScale || [1];
      let i = 0;
      for (let b = 0; b < bins.length; b++) {
        const ls = layer.size * scales[b];
        for (const end = i + bins[b]; i < end; i++) {
          const a = layer.pos[i * 3 + 2];
          const y = layer.pos[i * 3 + 1];
          if (a <= 0 || y < top || y > bottom) continue;
          ctx.globalAlpha = Math.min(1, a);
          ctx.drawImage(sprite, layer.pos[i * 3] - ls / 2, y - ls / 2, ls, ls);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

function makeSprite() {
  const size = 16;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/**
 * Default layout: "NEHAL ALAA" on one line in a wide box, stacked in a taller one.
 * The engine fits the font size to the box; CSS decides the box's aspect ratio.
 */
export function defaultTextConfig(w, h) {
  if (h / w > 0.42) return { lines: ['NEHAL', 'ALAA'], lineHeight: 1.0, fill: 0.9 };
  return { lines: ['NEHAL ALAA'], lineHeight: 1.0, fill: 0.92 };
}
