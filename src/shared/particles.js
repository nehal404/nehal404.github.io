// Shared particle-text engine (About hero today, hand-tracking Playground later).
//
// A 2D port of the original Spline scene ("final particle worked"), using its settings:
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
// band along the edges; the front/back faces spread theirs over the whole letter. We
// reproduce that with area-weighted emission: outline sites carry perimeter × depth,
// interior sites carry 2 × face area. Side-wall particles also move outward (along
// their normal), which gives the sparks bleeding off the edges.
//
// Units: 1 Spline unit = capHeight / 100 px, so the effect scales with the name.
//
// Performance: WebGL point sprites, one draw call per pass (particles + a soft bloom
// pass), additive blending. Physics is a flat typed-array loop. Canvas 2D fallback.
// Touch never calls preventDefault, so the hero never blocks page scrolling.

const MAX_DPR = 2;
const LIFETIME = 2;            // s
const DEPTH = 123;             // extrusion depth, units (text height = 100)
const EMIT_SPEED = 2;          // along the surface normal
const SPEED_SCALE = 1.5;         // Spline's particle speed unit vs scene units (tuned by eye)
const GRAVITY = 0.2;
const NOISE_SCALE = 50;        // units
const NOISE_VARIATION = 1.5;
const FORCE_RADIUS = 100;      // units (sphere size 200)
const FORCE_INTENSITY = 5;
const FORCE_DAMPING = 2;
const FOLLOW_DAMPING = 1;
const BALL_RADIUS = 0.26;      // visible ball, as a fraction of the force radius (from the recording)

export class ParticleText {
  /**
   * @param {HTMLCanvasElement} canvas  Drawing surface (usually covers the whole hero).
   * @param {object} [options]
   * @param {HTMLElement} [options.anchor] Element whose box the name is fitted into.
   * @param {(w:number,h:number)=>{lines:string[], lineHeight?:number, fill?:number}} [options.getTextConfig]
   * @param {number} [options.maxParticles] Live particles (birth rate = this / lifetime).
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.anchor = options.anchor || canvas;
    this.getTextConfig = options.getTextConfig || defaultTextConfig;

    this.renderer = createGLRenderer(canvas) || new Canvas2DRenderer(canvas);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const gl = this.renderer.kind === 'webgl';
    this.maxParticles = options.maxParticles ?? (gl ? (coarse ? 7000 : 12000) : (coarse ? 1800 : 2600));

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.pointer = { x: 0, y: 0, active: false };
    this.force = { x: 0, y: 0, active: false };
    this.running = false;
    this.animationId = null;
    this.count = 0;
    this.time = 0;
    this._last = 0;

    this._layoutKey = '';
    this._resizeObserver = new ResizeObserver(() => this._relayout());
    this._onMouseMove = (e) => this._setPointer(e.clientX, e.clientY);
    this._onTouch = (e) => {
      const t = e.touches[0];
      if (t) this._setPointer(t.clientX, t.clientY);
    };
    this._release = () => { this.pointer.active = false; };
    this._onMouseOut = (e) => { if (!e.relatedTarget) this._release(); };
    this._tick = (now) => {
      if (!this.running) return;
      const dt = this._last ? Math.min((now - this._last) / 1000, 1 / 30) : 1 / 60;
      this._last = now;
      this._step(dt);
      this.renderer.draw(this);
      this.animationId = requestAnimationFrame(this._tick);
    };
    this._onContextLost = (e) => { e.preventDefault(); this._contextLost = true; };
    this._onContextRestored = () => {
      this._contextLost = false;
      this.renderer = createGLRenderer(canvas) || this.renderer;
      this.build();
      this.renderFrame(false);
    };
    canvas.addEventListener('webglcontextlost', this._onContextLost);
    canvas.addEventListener('webglcontextrestored', this._onContextRestored);

    this.build();
    this.renderFrame(false);
    this._resizeObserver.observe(canvas);
    if (this.anchor !== canvas) this._resizeObserver.observe(this.anchor);
    document.addEventListener('mousemove', this._onMouseMove, { passive: true });
    document.addEventListener('touchstart', this._onTouch, { passive: true });
    document.addEventListener('touchmove', this._onTouch, { passive: true });
    document.addEventListener('touchend', this._release, { passive: true });
    document.addEventListener('touchcancel', this._release, { passive: true });
    document.addEventListener('mouseout', this._onMouseOut);
  }

  _relayout() {
    const c = this.canvas.getBoundingClientRect();
    const a = this.anchor.getBoundingClientRect();
    const key = [c.width, c.height, a.left - c.left, a.top - c.top, a.width, a.height]
      .map(Math.round).join(',');
    if (key === this._layoutKey) return;
    this.build();
    if (!this.running) this.renderFrame(false);
  }

  _setPointer(clientX, clientY) {
    if (!this.running) return;
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) {
      this.pointer.active = false;
      return;
    }
    if (!this.pointer.active && !this.force.active) {
      // Entering: the force starts at the cursor rather than sweeping in from afar.
      this.force.x = x;
      this.force.y = y;
    }
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = true;
  }

  build() {
    const c = this.canvas.getBoundingClientRect();
    const a = this.anchor.getBoundingClientRect();
    const w = Math.max(1, Math.round(c.width));
    const h = Math.max(1, Math.round(c.height));
    const bx = Math.round(a.left - c.left);
    const by = Math.round(a.top - c.top);
    const bw = Math.max(1, Math.round(a.width));
    const bh = Math.max(1, Math.round(a.height));
    this._layoutKey = [w, h, bx, by, bw, bh].join(',');

    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);

    // Rasterize the name into the anchor box (font fitted by measuring, so it never
    // overflows whichever fallback font the device has).
    const cfg = this.getTextConfig(bw, bh);
    const mask = document.createElement('canvas');
    mask.width = bw;
    mask.height = bh;
    const mctx = mask.getContext('2d', { willReadFrequently: true });
    const family = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
    const ratio = cfg.lineHeight ?? 1;
    mctx.font = `900 100px ${family}`;
    const widest = Math.max(...cfg.lines.map((l) => mctx.measureText(l).width));
    const fontSize = Math.floor(Math.min(
      (bw * (cfg.fill ?? 0.92) * 100) / widest,
      (bh * 0.9) / (cfg.lines.length * ratio),
    ));
    const lineHeight = fontSize * ratio;
    const lineY = (i) => bh / 2 + (i - (cfg.lines.length - 1) / 2) * lineHeight;
    mctx.fillStyle = '#fff';
    mctx.font = `900 ${fontSize}px ${family}`;
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    cfg.lines.forEach((line, i) => mctx.fillText(line, bw / 2, lineY(i)));
    // Cap height (measured from the alphabetic baseline; 'middle' would give half of it).
    mctx.textBaseline = 'alphabetic';
    const capHeight = mctx.measureText('H').actualBoundingBoxAscent || fontSize * 0.72;
    const data = mctx.getImageData(0, 0, bw, bh).data;
    this.fontSize = fontSize;
    this.unit = capHeight / 100; // px per Spline unit

    // Emission sites. Outline pixels (with their outward normal) stand for the side
    // walls; every inside pixel stands for the front + back faces.
    const A = (x, y) => (x >= 0 && y >= 0 && x < bw && y < bh ? data[(y * bw + x) * 4 + 3] : 0);
    const edge = [];
    const face = [];
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        if (A(x, y) < 128) continue;
        face.push(bx + x, by + y);
        if (A(x - 1, y) < 128 || A(x + 1, y) < 128 || A(x, y - 1) < 128 || A(x, y + 1) < 128) {
          const nx = A(x - 2, y) - A(x + 2, y);
          const ny = A(x, y - 2) - A(x, y + 2);
          const nl = Math.hypot(nx, ny) || 1;
          edge.push(bx + x, by + y, nx / nl, ny / nl);
        }
      }
    }
    this.edgeSites = new Float32Array(edge);
    this.faceSites = new Float32Array(face);
    const perimeter = edge.length / 4;
    const area = face.length / 2;
    const sideWeight = perimeter * DEPTH * this.unit;
    const faceWeight = 2 * area;
    this.edgeShare = sideWeight / (sideWeight + faceWeight || 1);

    this._allocate();
    this.renderer.resize(this);
  }

  _allocate() {
    const n = this.maxParticles;
    this.count = n;
    this.pos = new Float32Array(n * 3);  // x, y, alpha: uploaded to the GPU as-is
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.age = new Float32Array(n);
    // Each particle's resting spot inside the ball, as a unit offset from the force
    // centre. In Spline the captured particles settle in 3D around the force centre and
    // read as a fuzzy sphere; in 2D they would all collapse onto one pixel, so each aims
    // at its own point of a sphere projected to 2D (denser in the middle, soft rim).
    this.offX = new Float32Array(n);
    this.offY = new Float32Array(n);
    this._cursor = 0;
    this._spawnDebt = 0;
    // Pre-warm: a full population at evenly spread ages, so the name is there at once.
    // Slot 0 is the oldest, which is the next one the ring buffer reuses.
    for (let i = 0; i < n; i++) {
      const age = LIFETIME * (1 - (i + 0.5) / n);
      this._spawn(i);
      this.age[i] = age;
      this.pos[i * 3] += this.vx[i] * age * 0.6;
      this.pos[i * 3 + 1] += this.vy[i] * age * 0.6;
      this.pos[i * 3 + 2] = 1 - age / LIFETIME;
    }
  }

  _spawn(i) {
    const speed = EMIT_SPEED * SPEED_SCALE * this.unit;
    let x;
    let y;
    let vx = 0;
    let vy = 0;
    if (Math.random() < this.edgeShare && this.edgeSites.length) {
      const k = (Math.random() * (this.edgeSites.length / 4)) | 0;
      x = this.edgeSites[k * 4] + (Math.random() - 0.5);
      y = this.edgeSites[k * 4 + 1] + (Math.random() - 0.5);
      vx = this.edgeSites[k * 4 + 2] * speed;
      vy = this.edgeSites[k * 4 + 3] * speed;
    } else if (this.faceSites.length) {
      const k = (Math.random() * (this.faceSites.length / 2)) | 0;
      x = this.faceSites[k * 2] + Math.random() - 0.5;
      y = this.faceSites[k * 2 + 1] + Math.random() - 0.5;
    } else {
      x = y = -100;
    }
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = 1;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.age[i] = 0;
    // Uniform point in a unit sphere, projected onto the screen plane.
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
    if (this.running || this.reducedMotion) return;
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

  renderFrame(simulate) {
    if (this._contextLost) return;
    if (simulate) this._step(1 / 60);
    this.renderer.draw(this);
  }

  _step(dt) {
    const { pos, vx, vy, age, offX, offY, count, pointer, force } = this;
    const u = this.unit;
    this.time += dt;
    const t = this.time;

    // Births: constant rate, reusing the oldest slot (all particles share one lifetime).
    this._spawnDebt += (count / LIFETIME) * dt;
    while (this._spawnDebt >= 1) {
      this._spawn(this._cursor);
      this._cursor = (this._cursor + 1) % count;
      this._spawnDebt -= 1;
    }

    // The force follows the cursor with a little lag (Follow, damping 1).
    force.active = pointer.active;
    if (pointer.active) {
      // Time constant read off the recording: the ball trails the cursor by ~0.3s.
      const k = Math.min(1, dt * (3.5 / FOLLOW_DAMPING));
      force.x += (pointer.x - force.x) * k;
      force.y += (pointer.y - force.y) * k;
    }
    const R = FORCE_RADIUS * u;
    const R2 = R * R;
    const ballR = R * BALL_RADIUS;
    const pullAcc = FORCE_INTENSITY * 520 * u;          // px/s² toward the centre
    const pullDamp = Math.exp(-FORCE_DAMPING * 4 * dt);  // inside the sphere
    const freeDamp = Math.exp(-0.6 * dt);
    const ballDamp = Math.exp(-10 * dt);
    const ballStiff = 90; // 1/s², spring toward the resting spot once close
    const g = GRAVITY * 5 * u;
    // Fbm noise is a field in space (as in Spline), so evaluate it once per frame on a
    // coarse grid and let particles look it up: ~1k trig calls instead of ~60k.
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
      const py = gy * cell;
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
    const forceOn = force.active;

    for (let i = 0; i < count; i++) {
      const j = i * 3;
      let x = pos[j];
      let y = pos[j + 1];
      let gx = (x * invCell + 0.5) | 0;
      let gy = (y * invCell + 0.5) | 0;
      gx = gx < 0 ? 0 : gx >= gw ? gw - 1 : gx;
      gy = gy < 0 ? 0 : gy >= gh ? gh - 1 : gy;
      const fk = gy * gw + gx;
      let ax = fieldX[fk];
      let ay = fieldY[fk];
      let damp = freeDamp;
      if (forceOn) {
        const dx = fx - x;
        const dy = fy - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          // Pulled toward its own spot in the ball. Far out the pull is the constant
          // attractor strength; close in it eases off so the ball settles, not jitters.
          const tx = dx + offX[i] * ballR;
          const ty = dy + offY[i] * ballR;
          const td = Math.sqrt(tx * tx + ty * ty) + 0.001;
          const f = Math.min(pullAcc, td * ballStiff);
          ax += (tx / td) * f;
          ay += (ty / td) * f;
          damp = td < ballR ? ballDamp : pullDamp;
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
      pos[j + 2] = a >= LIFETIME ? 0 : 1 - a / LIFETIME; // linear fade-out
    }
  }

  destroy() {
    this.stop();
    this._resizeObserver.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('touchstart', this._onTouch);
    document.removeEventListener('touchmove', this._onTouch);
    document.removeEventListener('touchend', this._release);
    document.removeEventListener('touchcancel', this._release);
    document.removeEventListener('mouseout', this._onMouseOut);
    this.renderer.destroy?.();
  }
}

// ---------------------------------------------------------------------------------------
// WebGL renderer. Pass 1: a big, very faint copy of every particle (cheap stand-in for
// Spline's bloom: it only adds up into a visible halo where particles are dense).
// Pass 2: the particles themselves as soft "dot blur" sprites. Both additive.

const VERT = `
attribute vec3 aPos;   // x, y (CSS px), alpha
uniform vec2 uRes;
uniform float uSize;   // sprite diameter in device px
varying float vAlpha;
void main() {
  vec2 clip = (aPos.xy / uRes) * 2.0 - 1.0;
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
    size: gl.getUniformLocation(prog, 'uSize'),
    alpha: gl.getUniformLocation(prog, 'uAlpha'),
    soft: gl.getUniformLocation(prog, 'uSoft'),
  };
  const buf = gl.createBuffer();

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
    },
    destroy() {
      gl.deleteBuffer(buf);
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
    ctx.setTransform(pt.dpr, 0, 0, pt.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    const s = Math.max(2.5, pt.unit * 2.1);
    for (let i = 0; i < pt.count; i++) {
      const a = pt.pos[i * 3 + 2];
      if (a <= 0) continue;
      ctx.globalAlpha = a * 0.85;
      ctx.drawImage(sprite, pt.pos[i * 3] - s / 2, pt.pos[i * 3 + 1] - s / 2, s, s);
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
