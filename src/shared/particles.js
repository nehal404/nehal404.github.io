// Shared particle-text engine (About hero today, hand-tracking Playground later).
//
// Behaviour (matches the original design): particles are ATTRACTED to the pointer and
// stream toward it at speed; when the pointer goes idle or leaves, they drift slowly
// back into the letters. The canvas covers the whole hero, so particles can fly over
// the page instead of being clipped to a small box around the name. The name itself is
// laid out inside an `anchor` element, so CSS decides where and how big it is.
//
// Look: two layers — a dense, bright outline along the glyph edges plus a dimmer
// interior fill, so the letters read as lit from their edges.
//
// Performance — this runs every frame, so the hot path is deliberately simple:
// - Particles live in flat typed arrays (struct-of-arrays): cache-friendly, no allocation.
// - Each particle is one drawImage of a pre-rendered glow sprite (the old version did
//   save/restore + shadowBlur + two arc() fills per particle: ~20ms/frame).
// - The soft halo behind the name is pre-rendered once per resize, only around the name.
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
   * @param {number} [options.maxParticles] Upper bound; the grids widen to stay under it.
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.anchor = options.anchor || canvas;
    this.ctx = canvas.getContext('2d');
    this.getTextConfig = options.getTextConfig || defaultTextConfig;
    this.density = options.density ?? 4;
    this.edgeDensity = options.edgeDensity ?? 2;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    this.maxParticles = options.maxParticles ?? (coarse ? 2200 : 3500);

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.pointer = { x: 0, y: 0, active: false, idleFrames: 0 };
    this.running = false;
    this.animationId = null;
    this.count = 0;

    this.sprite = makeSprite();
    this.halo = document.createElement('canvas');
    this.haloX = 0;
    this.haloY = 0;

    // Rebuild whenever the canvas or the name's box changes size or position.
    this._layoutKey = '';
    this._resizeObserver = new ResizeObserver(() => this._relayout());
    this._onMouseMove = (e) => this._setPointer(e.clientX, e.clientY);
    this._onTouch = (e) => {
      const t = e.touches[0];
      if (t) this._setPointer(t.clientX, t.clientY);
    };
    this._tick = () => {
      if (!this.running) return;
      this.renderFrame(true);
      this.animationId = requestAnimationFrame(this._tick);
    };

    this.build();
    this.renderFrame(false);
    this._resizeObserver.observe(canvas);
    if (this.anchor !== canvas) this._resizeObserver.observe(this.anchor);
    document.addEventListener('mousemove', this._onMouseMove, { passive: true });
    document.addEventListener('touchstart', this._onTouch, { passive: true });
    document.addEventListener('touchmove', this._onTouch, { passive: true });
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
    if (x < 0 || y < 0 || x > r.width || y > r.height) return;
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = true;
    this.pointer.idleFrames = 0;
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
    const font = `900 ${fontSize}px ${family}`;
    const lineHeight = fontSize * ratio;
    const lineY = (i) => bh / 2 + (i - (cfg.lines.length - 1) / 2) * lineHeight;
    this.fontSize = fontSize;

    mctx.fillStyle = '#fff';
    mctx.font = font;
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    cfg.lines.forEach((line, i) => mctx.fillText(line, bw / 2, lineY(i)));
    const data = mctx.getImageData(0, 0, bw, bh).data;

    // Dense bright outline + sparser dim fill. Both grids widen together on huge
    // screens to keep the particle budget (frame cost is linear in particle count).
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
    if (sampled.edge.length > this.maxParticles) {
      const k = Math.sqrt(sampled.edge.length / this.maxParticles);
      edgeStep = Math.max(edgeStep, Math.round(edgeStep * k));
      fillStep = Math.ceil(fillStep * k);
      sampled = sample(edgeStep, fillStep);
    }
    this.step = edgeStep;
    this._allocate(sampled.pts, sampled.edge, fontSize);

    // Soft halo, rendered once and only around the name (not the whole hero).
    const pad = Math.round(fontSize * 0.8);
    this.haloX = (bx - pad) * this.dpr;
    this.haloY = (by - pad) * this.dpr;
    this.halo.width = Math.round((bw + pad * 2) * this.dpr);
    this.halo.height = Math.round((bh + pad * 2) * this.dpr);
    const hctx = this.halo.getContext('2d');
    hctx.setTransform(this.dpr, 0, 0, this.dpr, pad * this.dpr, pad * this.dpr);
    hctx.font = font;
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.filter = `blur(${Math.round(fontSize * 0.3)}px)`;
    hctx.fillStyle = 'rgba(255,255,255,0.13)';
    cfg.lines.forEach((line, i) => hctx.fillText(line, bw / 2, lineY(i)));
  }

  _allocate(pts, edge, fontSize) {
    const n = pts.length / 2;
    this.count = n;
    this.ox = new Float32Array(n);
    this.oy = new Float32Array(n);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.pull = new Float32Array(n);     // spring back home (small = slow, trailing return)
    this.reach = new Float32Array(n);    // pointer attraction radius
    this.maxSpeed = new Float32Array(n);
    this.phase = new Float32Array(n);    // shimmer phase
    // Scale attraction to the hero so it feels the same on phones and big monitors.
    const reachBase = Math.max(140, fontSize * 2.2);
    for (let i = 0; i < n; i++) {
      const hx = pts[i * 2] + (Math.random() - 0.5) * this.step;
      const hy = pts[i * 2 + 1] + (Math.random() - 0.5) * this.step;
      this.ox[i] = this.x[i] = hx;
      this.oy[i] = this.y[i] = hy;
      if (edge[i]) {
        this.size[i] = 1.1 + Math.random() * 0.8;
        this.alpha[i] = 0.85 + Math.random() * 0.15;
      } else {
        this.size[i] = 0.8 + Math.random() * 0.8;
        this.alpha[i] = 0.45 + Math.random() * 0.3;
      }
      this.pull[i] = 0.004 + Math.random() * 0.01;
      this.reach[i] = reachBase * (1 + Math.random());
      this.maxSpeed[i] = 5 + Math.random() * 4;
      this.phase[i] = Math.random() * Math.PI * 2;
    }
  }

  start() {
    if (this.running || this.reducedMotion) return;
    this.running = true;
    this.animationId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animationId = null;
  }

  renderFrame(simulate) {
    const { ctx, dpr, pointer } = this;
    if (simulate) this._step();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.halo, this.haloX, this.haloY);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sprite = this.sprite;
    const t = performance.now() * 0.002;
    for (let i = 0; i < this.count; i++) {
      const s = this.size[i] * 3; // sprite includes the glow falloff around the core
      ctx.globalAlpha = this.alpha[i] * (0.75 + 0.25 * Math.sin(t + this.phase[i]));
      ctx.drawImage(sprite, this.x[i] - s / 2, this.y[i] - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    // Release the pointer shortly after it stops moving, so the name re-forms.
    if (pointer.active && ++pointer.idleFrames > 45) pointer.active = false;
  }

  _step() {
    const { x, y, vx, vy, ox, oy, pull, reach, maxSpeed, count, pointer } = this;
    const px = pointer.x;
    const py = pointer.y;
    const active = pointer.active;
    for (let i = 0; i < count; i++) {
      // Weak spring home + a little jitter so the letters shimmer like dust.
      let ax = (ox[i] - x[i]) * pull[i] + (Math.random() - 0.5) * 0.08;
      let ay = (oy[i] - y[i]) * pull[i] + (Math.random() - 0.5) * 0.08;
      if (active) {
        const dx = px - x[i];
        const dy = py - y[i];
        const d2 = dx * dx + dy * dy;
        const r = reach[i];
        if (d2 < r * r && d2 > 4) {
          // Strong pull TOWARD the pointer, stronger the closer it is.
          const d = Math.sqrt(d2);
          const f = ((r - d) / r) * 3.2;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
      }
      let nvx = (vx[i] + ax) * 0.92;
      let nvy = (vy[i] + ay) * 0.92;
      const sp2 = nvx * nvx + nvy * nvy;
      const ms = maxSpeed[i];
      if (sp2 > ms * ms) {
        const k = ms / Math.sqrt(sp2);
        nvx *= k;
        nvy *= k;
      }
      vx[i] = nvx;
      vy[i] = nvy;
      x[i] += nvx;
      y[i] += nvy;
    }
  }

  destroy() {
    this.stop();
    this._resizeObserver.disconnect();
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('touchstart', this._onTouch);
    document.removeEventListener('touchmove', this._onTouch);
  }
}

function makeSprite() {
  const size = 16;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.25)');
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
