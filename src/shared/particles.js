// Shared particle-text engine (About hero today, hand-tracking Playground later).
//
// Behaviour (matches the original design): particles near the pointer are sucked into
// a tight, glowing ball that sits ON the cursor and follows it, leaving a hole in the
// letters. The further the cursor drags the ball from the name, the harder the letters
// pull back, so particles peel off in trails and drift home; when the pointer leaves
// the hero (or a finger lifts) the whole ball streams back.
//
// Layout: the canvas covers the whole hero so particles can fly anywhere over it; the
// name is fitted into an `anchor` element, so CSS decides where and how big it is.
//
// Look: a dense, bright outline along the glyph edges plus a dimmer interior dust with
// a few sparkles, drawn with ADDITIVE blending so wherever particles bunch up (the
// edges, the ball at the cursor) they add up to a bright glow.
//
// Performance:
// - Rendering is WebGL: one draw call for every particle, additive blending and the
//   shimmer are done on the GPU, so ~10k particles cost well under 1ms of CPU.
//   The old canvas-2D path cost ~2ms per 1,000 particles; it is kept as a fallback
//   (with a smaller budget) for devices without WebGL.
// - Physics runs on the CPU over flat typed arrays (struct-of-arrays): no allocation.
// - Resolution follows devicePixelRatio (capped) so it is crisp on retina/phones.
// - Touch never calls preventDefault, so the hero never blocks native page scrolling.

const MAX_DPR = 2;

export class ParticleText {
  /**
   * @param {HTMLCanvasElement} canvas  Drawing surface (usually covers the whole hero).
   * @param {object} [options]
   * @param {HTMLElement} [options.anchor] Element whose box the name is fitted into.
   *   Defaults to the canvas itself.
   * @param {(w:number,h:number)=>{lines:string[], lineHeight?:number, fill?:number}} [options.getTextConfig]
   *   Text + layout for an anchor box of w×h CSS px. Defaults to "NEHAL ALAA".
   * @param {number} [options.density] Interior fill sampling step in CSS px; smaller = denser.
   * @param {number} [options.edgeDensity] Outline sampling step in CSS px.
   * @param {number} [options.maxParticles] Upper bound; the fill grid widens to stay under it.
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.anchor = options.anchor || canvas;
    this.getTextConfig = options.getTextConfig || defaultTextConfig;
    this.density = options.density ?? 3;
    this.edgeDensity = options.edgeDensity ?? 2;

    this.renderer = createGLRenderer(canvas) || new Canvas2DRenderer(canvas);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const gl = this.renderer.kind === 'webgl';
    this.maxParticles = options.maxParticles ?? (gl ? (coarse ? 7000 : 12000) : (coarse ? 2200 : 3500));

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.pointer = { x: 0, y: 0, active: false };
    this.running = false;
    this.animationId = null;
    this.count = 0;

    // Rebuild whenever the canvas or the name's box changes size or position.
    this._layoutKey = '';
    this._resizeObserver = new ResizeObserver(() => this._relayout());
    this._onMouseMove = (e) => this._setPointer(e.clientX, e.clientY);
    this._onTouch = (e) => {
      const t = e.touches[0];
      if (t) this._setPointer(t.clientX, t.clientY);
    };
    this._release = () => { this.pointer.active = false; };
    this._onMouseOut = (e) => { if (!e.relatedTarget) this._release(); };
    this._tick = () => {
      if (!this.running) return;
      this.renderFrame(true);
      this.animationId = requestAnimationFrame(this._tick);
    };
    // A lost GPU context (driver reset, too many tabs) must not leave a blank hero.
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

    // Fit the text into the anchor box by measuring it, so it never overflows whichever
    // fallback font the device has (Arial Black isn't on Android/Linux).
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
    this.fontSize = fontSize;

    mctx.fillStyle = '#fff';
    mctx.font = `900 ${fontSize}px ${family}`;
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    cfg.lines.forEach((line, i) => mctx.fillText(line, bw / 2, lineY(i)));
    const data = mctx.getImageData(0, 0, bw, bh).data;

    // Dense outline + sparser fill. Over budget, the FILL thins out first (the outline
    // is what makes the letters read), and the outline only as a last resort.
    const inside = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && data[(y * bw + x) * 4 + 3] > 128;
    const isEdge = (x, y, r) =>
      !inside(x - r, y) || !inside(x + r, y) || !inside(x, y - r) || !inside(x, y + r) ||
      !inside(x - r, y - r) || !inside(x + r, y + r) || !inside(x - r, y + r) || !inside(x + r, y - r);
    const sample = (edgeStep, fillStep) => {
      const pts = [];
      const edge = [];
      for (let y = 0; y < bh; y += edgeStep) {
        for (let x = 0; x < bw; x += edgeStep) {
          if (!inside(x, y)) continue;
          if (isEdge(x, y, edgeStep)) {
            pts.push(bx + x, by + y);
            edge.push(1);
          } else if (x % fillStep < edgeStep && y % fillStep < edgeStep) {
            pts.push(bx + x, by + y);
            edge.push(0);
          }
        }
      }
      return { pts, edge };
    };
    let edgeStep = this.edgeDensity;
    let fillStep = this.density;
    let sampled = sample(edgeStep, fillStep);
    while (sampled.edge.length > this.maxParticles && fillStep < 12) {
      fillStep += 1;
      sampled = sample(edgeStep, fillStep);
    }
    while (sampled.edge.length > this.maxParticles && edgeStep < 8) {
      edgeStep += 1;
      fillStep = Math.max(fillStep, edgeStep * 2);
      sampled = sample(edgeStep, fillStep);
    }
    this.step = edgeStep;
    this.fillStep = fillStep;
    this._allocate(sampled.pts, sampled.edge, fontSize);
    this.renderer.resize(this);
  }

  _allocate(pts, edge, fontSize) {
    const n = pts.length / 2;
    this.count = n;
    this.ox = new Float32Array(n);
    this.oy = new Float32Array(n);
    this.pos = new Float32Array(n * 2);  // interleaved x,y: uploaded to the GPU as-is
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.phase = new Float32Array(n);    // shimmer phase
    this.pull = new Float32Array(n);     // spring back home (small = slow, trailing return)
    this.reach = new Float32Array(n);    // pointer capture radius
    this.maxSpeed = new Float32Array(n);
    // Each particle's own spot inside the ball, so captured particles fill a glowing
    // disc around the cursor instead of collapsing onto a single pixel.
    this.ballX = new Float32Array(n);
    this.ballY = new Float32Array(n);
    const ballR = Math.max(14, fontSize * 0.19);
    // Capture radius scales with the name so it feels the same on phones and monitors.
    const reachBase = Math.max(40, fontSize * 0.32);
    for (let i = 0; i < n; i++) {
      // Jitter by the grid spacing so no grid pattern shows: the outline only along its
      // own fine step (it must stay a crisp line), the fill across its whole cell.
      const j = edge[i] ? this.step : this.fillStep;
      let hx = pts[i * 2] + (Math.random() - 0.5) * j;
      let hy = pts[i * 2 + 1] + (Math.random() - 0.5) * j;
      const r = Math.random();
      if (edge[i]) {
        // Outline: bright and dense; additive blending turns it into a glowing line.
        this.size[i] = 1.6 + Math.random() * 1.0;
        this.alpha[i] = 0.9 + Math.random() * 0.1;
        if (r < 0.07) {
          // A few sparks just outside the edge, like the glow bleeding off it, and a
          // rarer few drifting further out as loose dust around the name.
          const ang = Math.random() * Math.PI * 2;
          const d = r < 0.012 ? fontSize * (0.1 + Math.random() * 0.45) : 2 + Math.random() * fontSize * 0.05;
          hx += Math.cos(ang) * d;
          hy += Math.sin(ang) * d;
          this.alpha[i] = 0.3 + Math.random() * 0.3;
        }
      } else if (r < 0.1) {
        // Interior sparkles.
        this.size[i] = 1.0 + Math.random() * 0.8;
        this.alpha[i] = 0.55 + Math.random() * 0.35;
      } else {
        // Interior dust: fine and dim, so the letters look filled but the edges lead.
        this.size[i] = 0.7 + Math.random() * 0.6;
        this.alpha[i] = 0.18 + Math.random() * 0.24;
      }
      this.ox[i] = this.pos[i * 2] = hx;
      this.oy[i] = this.pos[i * 2 + 1] = hy;
      this.phase[i] = Math.random() * Math.PI * 2;
      this.pull[i] = 0.0025 + Math.random() * 0.0045;
      this.reach[i] = reachBase * (0.75 + Math.random() * 0.5);
      this.maxSpeed[i] = 9 + Math.random() * 6;
      // Slightly rim-weighted disc: a grainy sphere with a brighter edge, like the original.
      const br = ballR * Math.pow(Math.random(), 0.38);
      const ba = Math.random() * Math.PI * 2;
      this.ballX[i] = Math.cos(ba) * br;
      this.ballY[i] = Math.sin(ba) * br;
    }
  }

  start() {
    if (this.running || this.reducedMotion) return;
    this.running = true;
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
    if (simulate) this._step();
    this.renderer.draw(this, performance.now() * 0.002);
  }

  _step() {
    const { pos, vx, vy, ox, oy, pull, reach, maxSpeed, ballX, ballY, count, pointer } = this;
    const px = pointer.x;
    const py = pointer.y;
    const active = pointer.active;
    // Slowly swirl the ball so it looks alive while the cursor rests.
    this._swirl = (this._swirl || 0) + 0.03;
    const cs = Math.cos(this._swirl);
    const sn = Math.sin(this._swirl);
    for (let i = 0; i < count; i++) {
      const xi = pos[i * 2];
      const yi = pos[i * 2 + 1];
      // Spring home (grows with distance, so a ball dragged far away sheds particles in
      // trails) + a little jitter so the letters shimmer like dust.
      let ax = (ox[i] - xi) * pull[i] + (Math.random() - 0.5) * 0.06;
      let ay = (oy[i] - yi) * pull[i] + (Math.random() - 0.5) * 0.06;
      let damping = 0.94;
      if (active) {
        const dx = px - xi;
        const dy = py - yi;
        const d2 = dx * dx + dy * dy;
        const r = reach[i];
        if (d2 < r * r) {
          // Sucked toward the cursor (aiming at this particle's own spot in the ball);
          // close in, motion is heavily damped so the ball holds together.
          const d = Math.sqrt(d2);
          const tx = px + ballX[i] * cs - ballY[i] * sn - xi;
          const ty = py + ballX[i] * sn + ballY[i] * cs - yi;
          const td = Math.sqrt(tx * tx + ty * ty) + 0.001;
          const f = Math.min(td * 0.35, 1.1 + 1.6 * (1 - d / r));
          ax += (tx / td) * f;
          ay += (ty / td) * f;
          damping = d < 24 ? 0.72 : 0.86;
        }
      }
      let nvx = (vx[i] + ax) * damping;
      let nvy = (vy[i] + ay) * damping;
      const sp2 = nvx * nvx + nvy * nvy;
      const ms = maxSpeed[i];
      if (sp2 > ms * ms) {
        const k = ms / Math.sqrt(sp2);
        nvx *= k;
        nvy *= k;
      }
      vx[i] = nvx;
      vy[i] = nvy;
      pos[i * 2] = xi + nvx;
      pos[i * 2 + 1] = yi + nvy;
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
// WebGL renderer: every particle is a point sprite with a radial glow computed in the
// fragment shader, blended additively. Static attributes (size, alpha, phase) are
// uploaded once per layout; only positions are uploaded each frame.

const VERT = `
attribute vec2 aPos;
attribute vec3 aStatic; // size, alpha, phase
uniform vec2 uRes;      // canvas size in CSS px
uniform float uDpr;
uniform float uTime;
varying float vAlpha;
void main() {
  vec2 clip = (aPos / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = aStatic.x * 3.0 * uDpr;
  vAlpha = aStatic.y * (0.75 + 0.25 * sin(uTime + aStatic.z));
}`;

const FRAG = `
precision mediump float;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  // Same falloff as the 2D sprite: bright core, soft glow, nothing past the edge.
  float a = d < 0.22 ? mix(1.0, 0.85, d / 0.22)
          : d < 0.5 ? mix(0.85, 0.18, (d - 0.22) / 0.28)
          : max(0.0, mix(0.18, 0.0, (d - 0.5) / 0.5));
  float v = a * vAlpha;
  gl_FragColor = vec4(v, v, v, v); // premultiplied white
}`;

function createGLRenderer(canvas) {
  let gl;
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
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
    stat: gl.getAttribLocation(prog, 'aStatic'),
    res: gl.getUniformLocation(prog, 'uRes'),
    dpr: gl.getUniformLocation(prog, 'uDpr'),
    time: gl.getUniformLocation(prog, 'uTime'),
  };
  const posBuf = gl.createBuffer();
  const statBuf = gl.createBuffer();

  return {
    kind: 'webgl',
    resize(pt) {
      gl.viewport(0, 0, pt.canvas.width, pt.canvas.height);
      const stat = new Float32Array(pt.count * 3);
      for (let i = 0; i < pt.count; i++) {
        stat[i * 3] = pt.size[i];
        stat[i * 3 + 1] = pt.alpha[i];
        stat[i * 3 + 2] = pt.phase[i];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, statBuf);
      gl.bufferData(gl.ARRAY_BUFFER, stat, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, pt.pos.byteLength, gl.DYNAMIC_DRAW);
    },
    draw(pt, time) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!pt.count) return;
      gl.useProgram(prog);
      gl.enable(gl.BLEND);
      // Additive, premultiplied: overlapping particles add up to a glow (clamped at white).
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform2f(loc.res, pt.w, pt.h);
      gl.uniform1f(loc.dpr, pt.dpr);
      gl.uniform1f(loc.time, time);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt.pos);
      gl.enableVertexAttribArray(loc.pos);
      gl.vertexAttribPointer(loc.pos, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, statBuf);
      gl.enableVertexAttribArray(loc.stat);
      gl.vertexAttribPointer(loc.stat, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.POINTS, 0, pt.count);
    },
    destroy() {
      gl.deleteBuffer(posBuf);
      gl.deleteBuffer(statBuf);
      gl.deleteProgram(prog);
    },
  };
}

// ---------------------------------------------------------------------------------------
// Canvas-2D fallback: stamps one pre-rendered glow sprite per particle.

class Canvas2DRenderer {
  constructor(canvas) {
    this.kind = '2d';
    this.ctx = canvas.getContext('2d');
    this.sprite = makeSprite();
  }

  resize() {}

  draw(pt, time) {
    const { ctx, sprite } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pt.canvas.width, pt.canvas.height);
    ctx.setTransform(pt.dpr, 0, 0, pt.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < pt.count; i++) {
      const s = pt.size[i] * 3;
      ctx.globalAlpha = pt.alpha[i] * (0.75 + 0.25 * Math.sin(time + pt.phase[i]));
      ctx.drawImage(sprite, pt.pos[i * 2] - s / 2, pt.pos[i * 2 + 1] - s / 2, s, s);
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
  grad.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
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
