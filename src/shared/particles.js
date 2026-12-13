// Shared particle-text engine (About hero today, hand-tracking Playground later).
//
// Performance notes — this runs every frame, so the hot path is deliberately simple:
// - Particles live in flat typed arrays (struct-of-arrays) instead of objects, so the
//   update loop is cache-friendly and allocation-free.
// - Each particle is drawn by stamping ONE pre-rendered glow sprite with drawImage.
//   The old version did save/restore + shadowBlur + two arc() fills per particle,
//   which cost ~7ms/frame for 2.4k particles; sprite stamping is a fraction of that.
// - The soft halo behind the name is rendered once to an offscreen canvas on resize
//   (it used to be a shadowBlur:120 fillText every frame).
// - Canvas resolution follows devicePixelRatio (capped) so the name is crisp on
//   retina/phone screens without blowing the fill-rate budget.
// - Touch never calls preventDefault, so the hero never blocks native page scrolling.

const MAX_DPR = 2;

export class ParticleText {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} [options]
   * @param {(w:number,h:number)=>{lines:string[], fontSize:number, lineHeight?:number, x?:number, y?:number}} [options.getTextConfig]
   *   Layout in CSS pixels for the current canvas size. Defaults to "NEHAL ALAA".
   * @param {number} [options.density] Interior fill sampling step in CSS px; smaller = denser.
   * @param {number} [options.edgeDensity] Outline sampling step in CSS px.
   * @param {number} [options.maxParticles] Upper bound; the grid widens to stay under it.
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getTextConfig = options.getTextConfig || defaultTextConfig;
    this.density = options.density ?? 4;        // interior fill grid (CSS px)
    this.edgeDensity = options.edgeDensity ?? 2; // outline grid (CSS px)
    // Phones get a smaller budget; the frame cost is linear in this number.
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    this.maxParticles = options.maxParticles ?? (coarse ? 2500 : 4500);

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.pointer = { x: 0, y: 0, active: false, idleFrames: 0 };
    this.running = false;
    this.animationId = null;
    this.count = 0;

    this.sprite = makeSprite();
    this.halo = document.createElement('canvas');

    // Rebuild whenever the canvas box itself changes size (window resize, rotation,
    // layout shifts) — not just on window resize.
    this._lastSize = '';
    this._resizeObserver = new ResizeObserver(() => {
      const r = this.canvas.getBoundingClientRect();
      const key = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (key === this._lastSize) return;
      this._lastSize = key;
      this.build();
      if (!this.running) this.renderFrame(false);
    });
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
    document.addEventListener('mousemove', this._onMouseMove, { passive: true });
    document.addEventListener('touchstart', this._onTouch, { passive: true });
    document.addEventListener('touchmove', this._onTouch, { passive: true });
  }

  _setPointer(clientX, clientY) {
    if (!this.running) return;
    // Map from viewport to canvas coordinates. The rect is read fresh (cheap, and
    // correct after scrolling) instead of cached, so the pointer never drifts.
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const pad = 60;
    if (x < -pad || y < -pad || x > r.width + pad || y > r.height + pad) return;
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = true;
    this.pointer.idleFrames = 0;
  }

  build() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.w = w;
    this.h = h;
    this._lastSize = `${w}x${h}`;
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);

    const cfg = this.getTextConfig(w, h);
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    const mctx = mask.getContext('2d', { willReadFrequently: true });

    // Fit the text to the box by measuring it, so it never overflows regardless of
    // which fallback font the device has (Arial Black isn't on Android/Linux).
    const family = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
    const ratio = cfg.lineHeight ?? 1;
    mctx.font = `900 100px ${family}`;
    const widest = Math.max(...cfg.lines.map((l) => mctx.measureText(l).width));
    const fontSize = Math.floor(Math.min(
      (w * (cfg.fill ?? 0.9) * 100) / widest,
      (h * 0.78) / (cfg.lines.length * ratio),
    ));
    const font = `900 ${fontSize}px ${family}`;
    const lineHeight = fontSize * ratio;
    const cx = w / 2;
    const cy = h / 2;
    this.fontSize = fontSize;

    // Rasterize the name once at CSS-pixel resolution and sample it on a grid.
    mctx.fillStyle = '#fff';
    mctx.font = font;
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    cfg.lines.forEach((line, i) => {
      mctx.fillText(line, cx, cy + (i - (cfg.lines.length - 1) / 2) * lineHeight);
    });
    const data = mctx.getImageData(0, 0, w, h).data;

    // Two layers, like the original design: a dense, bright OUTLINE along the glyph
    // edges (so the letters read sharp and glowing) plus a sparser, dimmer FILL inside.
    // On very large screens both grids widen together to keep the particle budget fixed
    // (frame cost is linear in particle count).
    const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 128;
    const isEdge = (x, y, r) =>
      !inside(x - r, y) || !inside(x + r, y) || !inside(x, y - r) || !inside(x, y + r) ||
      !inside(x - r, y - r) || !inside(x + r, y + r) || !inside(x - r, y + r) || !inside(x + r, y - r);
    const sample = (edgeStep, fillStep) => {
      const pts = [];
      const edge = [];
      for (let y = 0; y < h; y += edgeStep) {
        for (let x = 0; x < w; x += edgeStep) {
          if (!inside(x, y)) continue;
          if (isEdge(x, y, edgeStep)) {
            pts.push(x, y);
            edge.push(1);
          } else if (x % fillStep < edgeStep && y % fillStep < edgeStep) {
            pts.push(x, y);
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
    this._allocate(sampled.pts, sampled.edge);

    // Pre-render the soft halo once (was a shadowBlur:120 fillText every frame).
    this.halo.width = this.canvas.width;
    this.halo.height = this.canvas.height;
    const hctx = this.halo.getContext('2d');
    hctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    hctx.font = font;
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.filter = `blur(${Math.round(fontSize * 0.35)}px)`;
    hctx.fillStyle = 'rgba(255,255,255,0.10)';
    cfg.lines.forEach((line, i) => {
      hctx.fillText(line, cx, cy + (i - (cfg.lines.length - 1) / 2) * lineHeight);
    });
  }

  _allocate(pts, edge) {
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
    this.pull = new Float32Array(n);   // spring back to home position
    this.reach = new Float32Array(n);  // pointer attraction radius
    this.phase = new Float32Array(n);  // shimmer phase
    for (let i = 0; i < n; i++) {
      const hx = pts[i * 2] + (Math.random() - 0.5) * this.step;
      const hy = pts[i * 2 + 1] + (Math.random() - 0.5) * this.step;
      this.ox[i] = this.x[i] = hx;
      this.oy[i] = this.y[i] = hy;
      if (edge[i]) {
        // Outline: brighter and slightly bigger so the name reads as lit from its edges.
        this.size[i] = 1.1 + Math.random() * 0.8;
        this.alpha[i] = 0.85 + Math.random() * 0.15;
      } else {
        // Fill: dimmer, finer dust inside the letters.
        this.size[i] = 0.8 + Math.random() * 0.8;
        this.alpha[i] = 0.45 + Math.random() * 0.3;
      }
      this.pull[i] = 0.015 + Math.random() * 0.02;
      this.reach[i] = 110 + Math.random() * 90;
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
    ctx.drawImage(this.halo, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sprite = this.sprite;
    const t = performance.now() * 0.002;
    for (let i = 0; i < this.count; i++) {
      const s = this.size[i] * 3; // sprite includes the glow falloff around the core
      ctx.globalAlpha = this.alpha[i] * (0.75 + 0.25 * Math.sin(t + this.phase[i]));
      ctx.drawImage(sprite, this.x[i] - s / 2, this.y[i] - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    // Keep the pointer "hot" for a short moment after the last move event.
    if (pointer.active && ++pointer.idleFrames > 40) pointer.active = false;
  }

  _step() {
    const { x, y, vx, vy, ox, oy, pull, reach, count, pointer } = this;
    const px = pointer.x;
    const py = pointer.y;
    const active = pointer.active;
    for (let i = 0; i < count; i++) {
      let ax = (ox[i] - x[i]) * pull[i];
      let ay = (oy[i] - y[i]) * pull[i];
      if (active) {
        const dx = x[i] - px;
        const dy = y[i] - py;
        const d2 = dx * dx + dy * dy;
        const r = reach[i];
        if (d2 < r * r && d2 > 1) {
          // Push particles away from the pointer like dust scattering, then let the
          // spring pull them back home.
          const d = Math.sqrt(d2);
          const f = ((r - d) / r) * 2.2;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
      }
      vx[i] = (vx[i] + ax) * 0.88;
      vy[i] = (vy[i] + ay) * 0.88;
      x[i] += vx[i];
      y[i] += vy[i];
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
 * Default layout: "NEHAL ALAA" on one line in a wide box, stacked in a tall one.
 * The engine fits the font size to the box; CSS decides the box's aspect ratio.
 */
export function defaultTextConfig(w, h) {
  if (h / w > 0.42) return { lines: ['NEHAL', 'ALAA'], lineHeight: 1.0, fill: 0.86 };
  return { lines: ['NEHAL ALAA'], lineHeight: 1.0, fill: 0.92 };
}
