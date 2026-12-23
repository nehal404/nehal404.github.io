import './augment.css';
import { gsap } from '../app/scroll.js';

// "Augment a training image" (RoboDoc). One real photo crop is flipped, rotated,
// zoomed, relit and noised in the browser, the way rare classes were multiplied
// before training. Illustrative: the real pipeline ran in Python.

const SRC = '/images/projects/robodoc.webp';
const CROP = { x: 362, y: 151, size: 100 }; // the eye, in source-image pixels (800x634)
const N = 224; // models see small square inputs; render every sample at 224 x 224
const BATCH = 8;
const RARE = 120; // an example rare class
const AVG = Math.round(123849 / 105); // average images per class in the real dataset

const NEUTRAL = { flip: false, rot: 0, zoom: 1, ox: 0, oy: 0, bright: 0, contrast: 0, noise: 0, seed: 1 };

const SLIDERS = [
  { key: 'rot', label: 'Rotate', min: -30, max: 30, step: 1, fmt: (v) => `${signed(Math.round(v))}°` },
  { key: 'zoom', label: 'Zoom', min: 1, max: 1.6, step: 0.05, fmt: (v) => `${v.toFixed(2)}×` },
  { key: 'bright', label: 'Bright', min: -40, max: 40, step: 1, fmt: (v) => `${signed(Math.round(v))}%` },
  { key: 'contrast', label: 'Contrast', min: -40, max: 40, step: 1, fmt: (v) => `${signed(Math.round(v))}%` },
  { key: 'noise', label: 'Noise', min: 0, max: 40, step: 1, fmt: (v) => `σ ${Math.round(v)}` },
];

const rand = (a, b) => a + Math.random() * (b - a);
const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

// Small seeded PRNG, so the noise stays put while other sliders move.
function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomParams() {
  return {
    flip: Math.random() < 0.5,
    rot: Math.round(rand(-30, 30)),
    zoom: Math.round(rand(1, 1.6) * 20) / 20,
    ox: rand(-1, 1),
    oy: rand(-1, 1),
    bright: Math.round(rand(-30, 30)),
    contrast: Math.round(rand(-30, 30)),
    noise: Math.random() < 0.4 ? 0 : Math.round(rand(4, 28)),
    seed: (Math.random() * 4294967296) >>> 0,
  };
}

function describe(p) {
  const parts = [];
  if (p.flip) parts.push('flipped');
  if (Math.round(p.rot)) parts.push(`rotated ${signed(Math.round(p.rot))}°`);
  if (p.zoom > 1.01) parts.push(`zoom ${p.zoom.toFixed(2)}×`);
  if (Math.round(p.bright)) parts.push(`brightness ${signed(Math.round(p.bright))}%`);
  if (Math.round(p.contrast)) parts.push(`contrast ${signed(Math.round(p.contrast))}%`);
  if (Math.round(p.noise)) parts.push(`noise σ ${Math.round(p.noise)}`);
  return parts.length ? parts.join(' · ') : 'original, no augmentation';
}

export function mount(root, { reducedMotion }) {
  const ac = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: ac.signal });

  root.innerHTML = `
    <div class="demo-split">
      <div>
        <div class="demo-panel augment-stage">
          <canvas class="demo-canvas" role="img" aria-label="Augmented training sample"></canvas>
          <p class="augment-tag label">Training sample · ${N} px</p>
          <p class="augment-summary" aria-hidden="true"></p>
        </div>
        <p class="visually-hidden" aria-live="polite" data-live></p>
        <div class="augment-controls">
          ${SLIDERS.map((s) => `
            <label class="demo-range"><span class="label">${s.label}</span>
              <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" data-key="${s.key}"><output></output>
            </label>`).join('')}
          <div class="augment-buttons">
            <button type="button" class="demo-btn augment-flip" aria-pressed="false">Flip</button>
            <button type="button" class="demo-btn" data-random>Random</button>
            <button type="button" class="demo-btn" data-reset>Reset</button>
          </div>
        </div>
      </div>
      <div class="augment-side">
        <div class="augment-side-head">
          <div class="demo-stat"><span class="label">Image → training samples</span><b>1 → ${BATCH}</b></div>
          <button type="button" class="demo-btn is-primary" data-batch>Generate batch</button>
        </div>
        <div class="augment-thumbs" role="group" aria-label="Batch of ${BATCH} augmented samples">
          ${Array.from({ length: BATCH }, (_, i) => `
            <button type="button" class="augment-thumb" style="--i:${i}" data-i="${i}" aria-label="Sample ${i + 1}">
              <canvas width="${N}" height="${N}"></canvas>
            </button>`).join('')}
        </div>
        <dl class="augment-bars">
          ${bar('Rare class, real images', RARE, false)}
          ${bar(`Same class after ×${BATCH} augmentation`, RARE * BATCH, true)}
          ${bar('Average class (124K ÷ 105)', AVG, false)}
        </dl>
      </div>
    </div>
    <p class="demo-caption">A real photo crop, augmented live in your browser. This is how rare disease classes were multiplied before training RoboDoc: each image yields many plausible variants, so a 120-image class (an example) grows to ${(RARE * BATCH).toLocaleString('en-US')}. Illustrative only; the real pipeline ran in Python on 120,000+ medical images.</p>`;

  function bar(label, value, on) {
    return `<div class="augment-bar${on ? ' is-on' : ''}"><dt class="label">${label}</dt>
      <dd><div class="augment-bar-track"><div class="augment-bar-fill" style="width:${((value / AVG) * 100).toFixed(1)}%"></div></div>
      <span class="augment-bar-num">${value.toLocaleString('en-US')}</span></dd></div>`;
  }

  const stage = root.querySelector('.augment-stage');
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const summary = root.querySelector('.augment-summary');
  const live = root.querySelector('[data-live]');
  const flipBtn = root.querySelector('.augment-flip');
  const thumbsEl = root.querySelector('.augment-thumbs');
  const thumbs = [...root.querySelectorAll('.augment-thumb')];
  const inputs = [...root.querySelectorAll('input[data-key]')];

  // Offscreen 224 x 224 sample buffer.
  const sample = document.createElement('canvas');
  sample.width = sample.height = N;
  const sctx = sample.getContext('2d', { willReadFrequently: true });

  let state = { ...NEUTRAL, ox: 0.4, oy: -0.3 };
  let batch = [];
  let selected = -1;
  let raf = 0;
  let liveTimer = 0;
  let tween = null;
  let size = { w: 0, h: 0 };

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { generateBatch(true); requestDraw(); };
  img.src = SRC;
  const ready = () => img.complete && img.naturalWidth > 0;

  // Geometry first (like torchvision's transforms), then a per-pixel colour pass.
  function renderSample(p) {
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.fillStyle = '#000'; // rotated corners are zero-padded
    sctx.fillRect(0, 0, N, N);
    if (!ready()) return;
    const pan = (N / 2) * (1 - 1 / p.zoom); // how far a zoomed crop may move
    sctx.translate(N / 2, N / 2);
    sctx.rotate((p.rot * Math.PI) / 180);
    sctx.scale(p.flip ? -p.zoom : p.zoom, p.zoom);
    sctx.translate(-p.ox * pan, -p.oy * pan);
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(img, CROP.x, CROP.y, CROP.size, CROP.size, -N / 2, -N / 2, N, N);
    sctx.setTransform(1, 0, 0, 1, 0, 0);

    const b = 1 + p.bright / 100;
    const c = 1 + p.contrast / 100;
    const sigma = p.noise;
    if (b === 1 && c === 1 && sigma < 0.5) return;
    const data = sctx.getImageData(0, 0, N, N);
    const a = data.data;
    const r = mulberry32(p.seed);
    for (let i = 0; i < a.length; i += 4) {
      for (let k = 0; k < 3; k++) {
        let v = (a[i + k] * b - 128) * c + 128;
        if (sigma >= 0.5) v += (r() + r() + r() - 1.5) * 2 * sigma; // ~Gaussian, std = sigma
        a[i + k] = v; // Uint8ClampedArray clamps and rounds
      }
    }
    sctx.putImageData(data, 0, 0);
  }

  function drawMain() {
    const { w, h } = size;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const s = Math.max(40, Math.min(h - 64, w - 32));
    const x = Math.round((w - s) / 2);
    const y = Math.round((h - s) / 2);
    renderSample(state);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sample, x, y, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y - 0.5, s + 1, s + 1);

    // The untouched source crop, when there is room beside the sample.
    const is = Math.round(s * 0.32);
    if (ready() && x >= is + 56) {
      const ix = x - 40 - is;
      const iy = y + s - is;
      ctx.drawImage(img, CROP.x, CROP.y, CROP.size, CROP.size, ix, iy, is, is);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.strokeRect(ix - 0.5, iy - 0.5, is + 1, is + 1);
      ctx.fillStyle = 'rgba(244,244,245,0.42)';
      ctx.font = '500 10px "Geist Mono Variable", ui-monospace, monospace';
      ctx.fillText('SOURCE', ix, iy - 10);
      // A quiet hairline arrow from source to sample.
      const ay = iy + is / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(ix + is + 10, ay); ctx.lineTo(x - 10, ay);
      ctx.moveTo(x - 15, ay - 4); ctx.lineTo(x - 10, ay); ctx.lineTo(x - 15, ay + 4);
      ctx.stroke();
    }
  }

  function syncControls() {
    inputs.forEach((input) => {
      const s = SLIDERS.find((d) => d.key === input.dataset.key);
      input.value = String(state[s.key]);
      input.nextElementSibling.textContent = s.fmt(state[s.key]);
    });
    flipBtn.setAttribute('aria-pressed', String(state.flip));
    summary.textContent = describe(state);
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { live.textContent = `Sample: ${describe(state)}.`; }, 450);
  }

  function requestDraw() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; drawMain(); });
  }

  function update() { syncControls(); requestDraw(); }

  function select(i) {
    selected = i;
    thumbs.forEach((t, k) => t.classList.toggle('is-on', k === i));
  }

  function setState(next, animate) {
    tween?.kill();
    tween = null;
    if (!animate || reducedMotion) {
      state = { ...next };
      update();
      return;
    }
    // Discrete values switch at once; continuous ones glide.
    state.flip = next.flip;
    state.seed = next.seed;
    const { flip, seed, ...numeric } = next;
    tween = gsap.to(state, { ...numeric, duration: 0.6, ease: 'expo.out', onUpdate: update });
  }

  function generateBatch(silent) {
    batch = Array.from({ length: BATCH }, randomParams);
    batch.forEach((p, i) => {
      renderSample(p);
      thumbs[i].querySelector('canvas').getContext('2d').drawImage(sample, 0, 0);
      thumbs[i].setAttribute('aria-label', `Sample ${i + 1}: ${describe(p)}. Load into the editor`);
    });
    select(-1);
    if (!reducedMotion && !silent) {
      thumbsEl.classList.add('is-fresh');
      void thumbsEl.offsetWidth; // restart the staggered fade-in
      thumbsEl.classList.remove('is-fresh');
    }
    if (!silent) live.textContent = `New batch: 1 image became ${BATCH} training samples.`;
    requestDraw();
  }

  // ---- Events -----------------------------------------------------------------------
  inputs.forEach((input) => on(input, 'input', () => {
    tween?.kill();
    state[input.dataset.key] = Number(input.value);
    select(-1);
    update();
  }));
  on(flipBtn, 'click', () => { state.flip = !state.flip; select(-1); update(); });
  on(root.querySelector('[data-random]'), 'click', () => { select(-1); setState(randomParams(), true); });
  on(root.querySelector('[data-reset]'), 'click', () => { select(-1); setState(NEUTRAL, true); });
  on(root.querySelector('[data-batch]'), 'click', () => generateBatch(false));
  thumbs.forEach((t, i) => on(t, 'click', () => {
    if (!batch[i]) return;
    select(i);
    setState(batch[i], false);
  }));

  const ro = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = { w: width, h: height };
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    drawMain();
  });
  ro.observe(stage);

  syncControls();

  return {
    destroy() {
      ac.abort();
      ro.disconnect();
      tween?.kill();
      cancelAnimationFrame(raf);
      clearTimeout(liveTimer);
      img.onload = null;
    },
  };
}
