import './iou.css';
import { gsap } from '../app/scroll.js';

// "Score a detection with IoU" (Orion AI). A hand-placed ground-truth box around one
// strawberry; the visitor moves a prediction box and sees Intersection over Union live.
// Everything is computed in source-image pixels (800 x 502).

const SRC = '/images/projects/orion.webp';
const IW = 800;
const IH = 502;
const GT = { x: 344, y: 104, w: 160, h: 166 }; // the large ripe strawberry, upper centre
const GCX = GT.x + GT.w / 2;
const GCY = GT.y + GT.h / 2;
const DX = 160; // slider ranges for the prediction's offset from the truth
const DY = 120;
const ORION = 0.92;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

function iouOf(a, b) {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = ix * iy;
  const union = a.w * a.h + b.w * b.h - inter;
  return { inter, union, iou: union > 0 ? inter / union : 0, ix, iy };
}

export function mount(root, { reducedMotion }) {
  const ac = new AbortController();
  const on = (el, type, fn, opts = {}) => el.addEventListener(type, fn, { ...opts, signal: ac.signal });

  root.innerHTML = `
    <div class="demo-split">
      <div class="demo-panel iou-stage">
        <canvas class="demo-canvas" role="img" aria-label="Strawberry photo with a dashed true box and a movable prediction box"></canvas>
      </div>
      <div class="iou-side">
        <div class="demo-stats iou-stats">
          <div class="demo-stat iou-big"><span class="label">IoU</span><b data-iou>0%</b></div>
          <div class="demo-stat iou-small"><span class="label">Intersection px²</span><b data-inter>0</b></div>
          <div class="demo-stat iou-small"><span class="label">Union px²</span><b data-union>0</b></div>
        </div>
        <div class="iou-meter" aria-hidden="true">
          <div class="iou-meter-track"><div class="iou-meter-fill"></div></div>
          <div class="iou-tick is-thr"><span></span></div>
          <div class="iou-tick is-orion" style="left:${ORION * 100}%"><span>Orion avg 92%</span></div>
        </div>
        <p class="iou-verdict"><span class="demo-chip" data-chip>Hit</span><span data-verdict></span></p>
        <p class="visually-hidden" aria-live="polite" data-live></p>
        <div class="iou-controls">
          ${range('x', 'Move x', -DX, DX, 1)}
          ${range('y', 'Move y', -DY, DY, 1)}
          ${range('s', 'Scale', 0.3, 2, 0.01)}
          ${range('t', 'Threshold', 0.3, 0.9, 0.05)}
        </div>
        <div class="iou-buttons">
          <button type="button" class="demo-btn is-primary" data-snap>Snap to perfect</button>
          <button type="button" class="demo-btn" data-random>Random guess</button>
        </div>
        <p class="iou-legend label" data-legend></p>
      </div>
    </div>
    <p class="demo-caption">IoU measures overlap: the shared area of prediction and truth divided by the area they cover together. A detection counts only if its IoU clears the threshold. Orion's segmentation masks averaged 92% IoU on the production line; the boxes here are a simplified version of those masks, and the true box was placed by hand for this demo.</p>`;

  function range(key, label, min, max, step) {
    return `<label class="demo-range"><span class="label">${label}</span>
      <input type="range" min="${min}" max="${max}" step="${step}" data-key="${key}"><output></output></label>`;
  }

  const $ = (sel) => root.querySelector(sel);
  const stage = $('.iou-stage');
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const out = { iou: $('[data-iou]'), inter: $('[data-inter]'), union: $('[data-union]') };
  const chip = $('[data-chip]');
  const verdict = $('[data-verdict]');
  const live = $('[data-live]');
  const fill = $('.iou-meter-fill');
  const thrTick = $('.iou-tick.is-thr');
  const inputs = Object.fromEntries([...root.querySelectorAll('input[data-key]')].map((i) => [i.dataset.key, i]));
  const fine = window.matchMedia('(pointer: fine)');

  // Prediction box (centre + size, image px) and the threshold.
  const pred = { cx: GCX + 34, cy: GCY - 22, w: GT.w * 1.1, h: GT.h * 1.02 };
  let threshold = 0.5;
  let size = { w: 0, h: 0 };
  let raf = 0;
  let liveTimer = 0;
  let tween = null;
  let drag = null;

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => requestDraw();
  img.src = SRC;

  const predRect = () => ({ x: pred.cx - pred.w / 2, y: pred.cy - pred.h / 2, w: pred.w, h: pred.h });

  // Keep the prediction inside the slider ranges and the photo.
  function clampPred() {
    pred.w = clamp(pred.w, GT.w * 0.3, Math.min(GT.w * 2, IW));
    pred.h = clamp(pred.h, GT.h * 0.3, Math.min(GT.h * 2, IH));
    pred.cx = clamp(pred.cx, Math.max(GCX - DX, pred.w / 2), Math.min(GCX + DX, IW - pred.w / 2));
    pred.cy = clamp(pred.cy, Math.max(GCY - DY, pred.h / 2), Math.min(GCY + DY, IH - pred.h / 2));
  }

  // ---- Drawing ------------------------------------------------------------------------
  function tag(text, x, y, solid) {
    ctx.font = '500 10px "Geist Mono Variable", ui-monospace, monospace';
    const w = ctx.measureText(text).width + 12;
    x = clamp(x, 2, size.w - w - 2);
    y = clamp(y, 2, size.h - 18);
    ctx.fillStyle = solid ? '#f4f4f5' : 'rgba(0,0,0,0.75)';
    ctx.fillRect(x, y, w, 16);
    if (!solid) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 15); }
    ctx.fillStyle = solid ? '#000' : '#f4f4f5';
    ctx.fillText(text, x + 6, y + 11.5);
  }

  function draw() {
    const { w, h } = size;
    if (!w || !h) return;
    const k = w / IW;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (img.complete && img.naturalWidth) {
      ctx.drawImage(img, 0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; // dim the photo so the light reads
      ctx.fillRect(0, 0, w, h);
    }
    const s = (r) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k });
    const g = s(GT);
    const p = s(predRect());
    const m = iouOf(GT, predRect());

    // Union: one faint fill, and a hairline traced just outside its edge.
    ctx.beginPath();
    ctx.rect(g.x, g.y, g.w, g.h);
    ctx.rect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    const pad = 5;
    const grow = (r) => ({ x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 });
    const [gg, pp] = [grow(g), grow(p)];
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    for (const [r, other] of [[gg, pp], [pp, gg]]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(other.x, other.y, other.w, other.h);
      ctx.clip('evenodd'); // only the parts outside the other box
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    }

    // Intersection: a soft white glow.
    if (m.inter > 0) {
      const ix = Math.max(GT.x, predRect().x) * k;
      const iy = Math.max(GT.y, predRect().y) * k;
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.7)';
      ctx.shadowBlur = 28;
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(ix, iy, m.ix * k, m.iy * k);
      ctx.restore();
    }

    // Truth: dashed. Prediction: solid, with a resize handle on fine pointers.
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeRect(g.x + 0.5, g.y + 0.5, g.w - 1, g.h - 1);
    ctx.setLineDash([]);
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.6)';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    if (fine.matches) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(p.x + p.w - 5, p.y + p.h - 5, 10, 10);
    }
    ctx.restore();

    tag('TRUE', g.x + g.w - 46, g.y - 22, false);
    tag('PREDICTION', p.x, p.y + p.h + 8, true);
  }

  function requestDraw() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; draw(); });
  }

  // ---- Readouts -----------------------------------------------------------------------
  function update() {
    clampPred();
    const m = iouOf(GT, predRect());
    const pct = Math.round(m.iou * 100);
    const hit = pct >= Math.round(threshold * 100);
    out.iou.textContent = `${pct}%`;
    out.inter.textContent = fmt(m.inter);
    out.union.textContent = fmt(m.union);
    fill.style.width = `${m.iou * 100}%`;
    thrTick.style.left = `${threshold * 100}%`;
    thrTick.firstElementChild.textContent = `Threshold ${threshold.toFixed(2)}`;
    chip.textContent = hit ? 'Hit' : 'Miss';
    chip.classList.toggle('is-on', hit);
    verdict.textContent = hit ? 'Counts as a correct detection' : 'Miss: not enough overlap';

    const vals = { x: Math.round(pred.cx - GCX), y: Math.round(pred.cy - GCY), s: Math.sqrt((pred.w * pred.h) / (GT.w * GT.h)), t: threshold };
    for (const [key, input] of Object.entries(inputs)) {
      input.value = String(vals[key]);
      input.nextElementSibling.textContent = key === 's' ? `${vals.s.toFixed(2)}×` : key === 't' ? vals.t.toFixed(2) : `${signed(vals[key])} px`;
    }

    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      live.textContent = `IoU ${pct}%. ${hit ? 'Counts as a correct detection' : 'Miss'} at threshold ${threshold.toFixed(2)}.`;
    }, 500);
    requestDraw();
  }

  function moveTo(target) {
    tween?.kill();
    tween = null;
    if (reducedMotion) { Object.assign(pred, target); update(); return; }
    tween = gsap.to(pred, { ...target, duration: 0.7, ease: 'expo.out', onUpdate: update });
  }

  // ---- Sliders and buttons ------------------------------------------------------------
  on(inputs.x, 'input', () => { tween?.kill(); pred.cx = GCX + Number(inputs.x.value); update(); });
  on(inputs.y, 'input', () => { tween?.kill(); pred.cy = GCY + Number(inputs.y.value); update(); });
  on(inputs.s, 'input', () => {
    tween?.kill();
    const f = Number(inputs.s.value) / Math.sqrt((pred.w * pred.h) / (GT.w * GT.h)); // keep aspect
    pred.w *= f;
    pred.h *= f;
    update();
  });
  on(inputs.t, 'input', () => { threshold = Number(inputs.t.value); update(); });
  on($('[data-snap]'), 'click', () => moveTo({ cx: GCX, cy: GCY, w: GT.w, h: GT.h }));
  on($('[data-random]'), 'click', () => moveTo({
    cx: GCX + (Math.random() * 2 - 1) * 90,
    cy: GCY + (Math.random() * 2 - 1) * 70,
    w: GT.w * (0.6 + Math.random() * 0.9),
    h: GT.h * (0.6 + Math.random() * 0.9),
  }));

  // ---- Dragging (fine pointers only; touch keeps scrolling the page) -------------------
  function applyPointerMode() {
    canvas.style.touchAction = fine.matches ? 'none' : 'pan-y';
    $('[data-legend]').textContent = fine.matches
      ? 'Drag the box to move it, its corner to resize · glow = intersection · outer line = union'
      : 'Use the sliders to move the box · glow = intersection · outer line = union';
    requestDraw();
  }
  applyPointerMode();
  on(fine, 'change', applyPointerMode);

  const toImage = (e) => {
    const r = canvas.getBoundingClientRect();
    const k = IW / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k };
  };

  function hitTest(pt) {
    const r = predRect();
    const tol = 12 * pt.k; // 12 css px around the corner handle
    if (Math.abs(pt.x - (r.x + r.w)) < tol && Math.abs(pt.y - (r.y + r.h)) < tol) return 'resize';
    if (pt.x > r.x && pt.x < r.x + r.w && pt.y > r.y && pt.y < r.y + r.h) return 'move';
    return null;
  }

  on(canvas, 'pointerdown', (e) => {
    if (!fine.matches) return;
    const pt = toImage(e);
    const mode = hitTest(pt);
    if (!mode) return;
    e.preventDefault();
    tween?.kill();
    canvas.setPointerCapture(e.pointerId);
    drag = { mode, x: pt.x, y: pt.y, start: { ...pred }, left: pred.cx - pred.w / 2, top: pred.cy - pred.h / 2 };
  });
  on(canvas, 'pointermove', (e) => {
    if (!fine.matches) return;
    const pt = toImage(e);
    if (!drag) {
      const mode = hitTest(pt);
      canvas.style.cursor = mode === 'resize' ? 'nwse-resize' : mode === 'move' ? 'move' : '';
      return;
    }
    const dx = pt.x - drag.x;
    const dy = pt.y - drag.y;
    if (drag.mode === 'move') {
      pred.cx = drag.start.cx + dx;
      pred.cy = drag.start.cy + dy;
    } else {
      // Resize from the bottom-right corner; the top-left corner stays put.
      pred.w = clamp(drag.start.w + dx, GT.w * 0.3, GT.w * 2);
      pred.h = clamp(drag.start.h + dy, GT.h * 0.3, GT.h * 2);
      pred.cx = drag.left + pred.w / 2;
      pred.cy = drag.top + pred.h / 2;
    }
    update();
  });
  const endDrag = (e) => {
    if (!drag) return;
    drag = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  on(canvas, 'pointerup', endDrag);
  on(canvas, 'pointercancel', endDrag);

  // ---- Size ---------------------------------------------------------------------------
  const ro = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = { w: width, h: height };
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    draw();
  });
  ro.observe(stage);

  update();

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
