// "Clear the CO2 from a room": a first-order model of CO2 in one sealed, well-mixed room.
//   dC/dt = G·people/V − K·units·(C − 420)/V        (C in ppm, t in hours, V in m³)
// G: CO2 a seated adult breathes out, ~18 L/h = 18,000 ppm·m³/h.
// K: air that one Oxygreen unit clears of excess CO2, in m³/h. Calibrated to the
//    prototype's result (60% less excess CO2 in 12 h, 1 unit, 30 m³ room):
//    K = −ln(0.4) · 30 / 12 ≈ 2.29 m³/h, so e^(−2.29·12/30) = 0.400.
import './co2.css';

const OUTDOOR = 420;
const G_PERSON = 18000;
const K_UNIT = 2.29;
const HOURS = 12;
const PLAY_S = 6;          // seconds to play 12 hours
const MAX_DOTS = 240;
const PAD = { l: 48, r: 18, t: 26, b: 26 }; // chart plot margins

// Closed-form solution: ppm after t hours.
function ppmAt(p, units, t) {
  const a = (K_UNIT * units) / p.volume, b = (G_PERSON * p.people) / p.volume, e0 = p.start - OUTDOOR;
  return OUTDOOR + (a > 0 ? b / a + (e0 - b / a) * Math.exp(-a * t) : e0 + b * t);
}

// Hours until the room first drops below 1000 ppm: 0 if it starts there, null if not within 12 h.
function hoursToFresh(p) {
  const target = 1000 - OUTDOOR, e0 = p.start - OUTDOOR;
  if (e0 <= target) return 0;
  const a = (K_UNIT * p.units) / p.volume, steady = a > 0 ? (G_PERSON * p.people) / p.volume / a : Infinity;
  if (steady >= target) return null;
  const hrs = -Math.log((target - steady) / (e0 - steady)) / a;
  return hrs <= HOURS ? hrs : null;
}

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const SLIDERS = [
  { key: 'volume', name: 'Room', aria: 'Room volume, cubic metres', min: 15, max: 120, step: 5, out: (v) => `${v} m³` },
// No "people" slider: the prototype's 60% was measured in an empty test room, and one
// breathing adult (~18 L/h) outpaces what a small algae unit absorbs. The model still
// supports p.people for completeness.
  { key: 'units', name: 'Oxygreen', aria: 'Oxygreen units', min: 0, max: 4, step: 1, out: (v) => `${v} unit${v === 1 ? '' : 's'}` },
  { key: 'start', name: 'Start', aria: 'Starting CO2, ppm', min: 800, max: 2000, step: 50, out: (v) => `${v} ppm` },
];

export function mount(root, { reducedMotion = false } = {}) {
  const p = { volume: 30, people: 0, units: 1, start: 1200 };
  let t = 0, playing = false, clock = 0, ymax = 2000, tick = 500, chartDirty = true;
  let raf = 0, last = 0, visible = false, drag = null;

  root.innerHTML = `
    <div class="co2">
      <div class="demo-split">
        <div class="demo-panel co2-chart"><canvas class="demo-canvas" role="img"></canvas></div>
        <div class="demo-panel co2-room"><canvas class="demo-canvas" role="img"></canvas></div>
      </div>
      <div class="co2-bar">
        <div class="co2-play">
          <button type="button" class="demo-btn is-primary" data-play>Play</button>
          <label class="demo-range"><span class="label">Hour</span>
            <input type="range" min="0" max="${HOURS}" step="0.1" value="0" aria-label="Hour of the 12-hour run" data-time>
            <output>0.0 h</output></label>
        </div>
        <div class="demo-stats co2-stats">
          <div class="demo-stat"><span class="label">ppm now</span><b data-stat="now"></b></div>
          <div class="demo-stat"><span class="label">Cut at 12 h</span><b data-stat="cut"></b></div>
          <div class="demo-stat"><span class="label">Under 1000</span><b data-stat="fresh"></b></div>
        </div>
      </div>
      <div class="co2-sliders">${SLIDERS.map((s) => `
        <label class="demo-range"><span class="label">${s.name}</span>
          <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${p[s.key]}" aria-label="${s.aria}" data-key="${s.key}">
          <output>${s.out(p[s.key])}</output></label>`).join('')}
      </div>
      <p class="visually-hidden" aria-live="polite" data-status></p>
      <p class="demo-caption">Simplified model, not a lab measurement: one sealed, well-mixed room, calibrated to the
        prototype’s 60% CO₂ cut in 12 h (1 unit, 30 m³, empty room, as in the test).</p>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace';
  const chart = { el: $('.co2-chart canvas') }, room = { el: $('.co2-room canvas') };
  chart.ctx = chart.el.getContext('2d');
  room.ctx = room.el.getContext('2d');
  const playBtn = $('[data-play]'), timeIn = $('[data-time]'), timeOut = timeIn.nextElementSibling;
  const statusEl = $('[data-status]');
  const dots = Array.from({ length: MAX_DOTS }, () => ({ u: Math.random(), v: Math.random(), vx: 0, vy: 0, a: 0, on: false }));

  // ---- State and readouts --------------------------------------------------------------

  function recompute() {
    const end = ppmAt(p, p.units, HOURS), endNo = ppmAt(p, 0, HOURS);
    const top = Math.max(p.start, end, endNo) * 1.08;
    tick = top > 2500 ? 1000 : 500;
    ymax = clamp(Math.ceil(top / tick) * tick, 2000, 6000);
    const cut = endNo > OUTDOOR ? (1 - (end - OUTDOOR) / (endNo - OUTDOOR)) * 100 : 0;
    $('[data-stat="cut"]').innerHTML = `${Math.round(cut)}<small>%</small>`;
    const hf = hoursToFresh(p);
    $('[data-stat="fresh"]').innerHTML = hf === null ? '&gt;12<small>h</small>' : `${hf.toFixed(1)}<small>h</small>`;
    chart.el.setAttribute('aria-label', `Chart of CO₂ over 12 hours: from ${fmt(p.start)} ppm to ${fmt(end)} ppm with ${p.units} Oxygreen units, ${fmt(endNo)} ppm without.`);
    room.el.setAttribute('aria-label', `Room of ${p.volume} cubic metres with ${p.people} people and ${p.units} Oxygreen units.`);
    syncTime();
  }

  function announce() {
    const end = fmt(ppmAt(p, p.units, HOURS)), endNo = fmt(ppmAt(p, 0, HOURS)), hf = hoursToFresh(p);
    statusEl.textContent = (p.units
      ? `After 12 hours: ${end} ppm with ${p.units} Oxygreen unit${p.units === 1 ? '' : 's'}, ${endNo} ppm without.`
      : `With no Oxygreen units the room is at ${endNo} ppm after 12 hours.`) +
      (hf === 0 ? ' It starts below 1000 ppm.' : hf === null ? ' It stays above 1000 ppm for all 12 hours.' : ` It drops below 1000 ppm after ${hf.toFixed(1)} hours.`);
  }

  function syncTime() {
    timeIn.value = t;
    timeOut.textContent = `${t.toFixed(1)} h`;
    $('[data-stat="now"]').textContent = fmt(ppmAt(p, p.units, t));
    playBtn.textContent = playing ? 'Pause' : t >= HOURS && !reducedMotion ? 'Replay' : 'Play';
    chartDirty = true;
    if (reducedMotion || !visible) render(0); // otherwise the running loop draws it
  }

  function setTime(v) { t = clamp(v, 0, HOURS); playing = false; syncTime(); }

  // ---- Chart -------------------------------------------------------------------------

  function drawChart() {
    chartDirty = false;
    const c = chart.ctx, { w, h } = chart;
    if (!w) return;
    c.setTransform(chart.dpr, 0, 0, chart.dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const pw = w - PAD.l - PAD.r, ph = h - PAD.t - PAD.b;
    const X = (hr) => PAD.l + (hr / HOURS) * pw, Y = (v) => PAD.t + ph - (v / ymax) * ph;
    const hair = (x1, y1, x2, y2, a) => {
      c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    };
    const text = (s, x, y, a, align, base) => {
      c.fillStyle = `rgba(244,244,245,${a})`; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y);
    };
    c.font = `10px ${mono}`;
    for (let v = 0; v <= ymax; v += tick) {
      const y = Math.round(Y(v)) + 0.5;
      hair(PAD.l, y, w - PAD.r, y, 0.07);
      text(fmt(v), PAD.l - 8, y, 0.42, 'right', 'middle');
    }
    for (let hr = 0; hr <= HOURS; hr += 3) {
      const x = Math.round(X(hr)) + 0.5;
      hair(x, PAD.t, x, PAD.t + ph, 0.05);
      text(`${hr} h`, x, PAD.t + ph + 8, 0.42, 'center', 'top');
    }
    // Reference lines.
    [[1000, 'STUFFY · 1000', 0.38], [OUTDOOR, 'OUTDOOR · 420', 0.26]].forEach(([v, label, a]) => {
      const y = Math.round(Y(v)) + 0.5;
      c.setLineDash([3, 4]); hair(PAD.l, y, w - PAD.r, y, a); c.setLineDash([]);
      text(label, w - PAD.r - 4, y - 4, a + 0.15, 'right', 'bottom');
    });
    // Legend, in the top margin.
    c.setLineDash([]); hair(PAD.l, 12.5, PAD.l + 14, 12.5, 0.9);
    text('WITH OXYGREEN', PAD.l + 20, 13, 0.6, 'left', 'middle');
    const lx = PAD.l + 32 + c.measureText('WITH OXYGREEN').width;
    if (p.units) {
      c.setLineDash([2, 3]); hair(lx, 12.5, lx + 14, 12.5, 0.5); c.setLineDash([]);
      text('WITHOUT', lx + 20, 13, 0.42, 'left', 'middle');
    }
    // Curves, clipped to the plot.
    const curve = (t1, units, alpha, width, dash) => {
      const n = Math.max(2, Math.ceil((t1 / HOURS) * 120));
      c.strokeStyle = `rgba(255,255,255,${alpha})`; c.lineWidth = width; c.setLineDash(dash);
      c.beginPath();
      for (let i = 0; i <= n; i++) { const hr = (i / n) * t1; c[i ? 'lineTo' : 'moveTo'](X(hr), Y(ppmAt(p, units, hr))); }
      c.stroke(); c.setLineDash([]);
    };
    c.save();
    c.beginPath(); c.rect(PAD.l, PAD.t - 6, pw, ph + 6); c.clip();
    if (p.units) curve(HOURS, 0, 0.32, 1, [2, 3]);
    curve(HOURS, p.units, 0.3, 1, []);
    c.shadowColor = 'rgba(255,255,255,0.75)'; c.shadowBlur = 8;
    if (t > 0) curve(t, p.units, 0.95, 1.5, []);
    c.restore();
    // Playhead.
    const x = X(t), v = ppmAt(p, p.units, t), y = Y(v);
    hair(Math.round(x) + 0.5, PAD.t, Math.round(x) + 0.5, PAD.t + ph, 0.22);
    if (v <= ymax) {
      c.save(); c.shadowColor = '#fff'; c.shadowBlur = 12; c.fillStyle = '#fff';
      c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.fill(); c.restore();
      const right = x > w - 100;
      text(`${fmt(v)} ppm`, x + (right ? -9 : 9), y - 8, 0.9, right ? 'right' : 'left', 'bottom');
    }
  }

  // ---- Room --------------------------------------------------------------------------

  function roomLayout() {
    const f = (p.volume - 15) / 105, W = room.w - 28, H = room.h - 40;
    const rw = W * (0.62 + 0.38 * f), rh = H * (0.62 + 0.38 * f), floor = room.h - 16;
    const g = { x: (room.w - rw) / 2, y: floor - rh, rw, rh, floor, full: W * H };
    g.people = Array.from({ length: p.people }, (_, i) => g.x + 16 + i * 18);
    const th = Math.min(52, rh * 0.5);
    g.tanks = Array.from({ length: p.units }, (_, i) => ({ x: g.x + rw - 25 - i * 20, y: floor - th, w: 13, h: th }));
    return g;
  }

  // Each dot is a pocket of CO2: the dot density follows the ppm at the playhead.
  function stepDots(dt, g, count) {
    for (let i = 0; i < MAX_DOTS; i++) {
      const d = dots[i], on = i < count;
      if (reducedMotion || !dt) { d.a = on ? 1 : 0; d.on = on; continue; }
      if (on && !d.on && d.a < 0.05) { // a new pocket: breathed out by someone, or drifting in
        const who = g.people[i % (g.people.length || 1)];
        if (who !== undefined) { d.u = (who + 5 - g.x) / g.rw; d.v = (g.floor - 27 - g.y) / g.rh; d.vx = 0.06; }
        else { d.u = Math.random(); d.v = Math.random(); }
      }
      d.on = on;
      let ax = (Math.random() - 0.5) * 0.6, ay = (Math.random() - 0.5) * 0.6;
      const tk = g.tanks[i % (g.tanks.length || 1)];
      if (!on && tk) { // fading pockets are drawn into a tank
        ax += ((tk.x + tk.w / 2 - g.x) / g.rw - d.u) * 3;
        ay += ((tk.y + tk.h / 2 - g.y) / g.rh - d.v) * 3;
      }
      d.vx = clamp((d.vx + ax * dt) * 0.97, -0.12, 0.12);
      d.vy = clamp((d.vy + ay * dt) * 0.97, -0.12, 0.12);
      d.u += d.vx * dt; d.v += d.vy * dt;
      if (d.u < 0.02 || d.u > 0.98) { d.u = clamp(d.u, 0.02, 0.98); d.vx *= -1; }
      if (d.v < 0.02 || d.v > 0.98) { d.v = clamp(d.v, 0.02, 0.98); d.vy *= -1; }
      d.a += ((on ? 1 : 0) - d.a) * Math.min(1, dt * (on ? 2 : 1.2));
    }
  }

  function drawRoom(dt) {
    const c = room.ctx;
    if (!room.w) return;
    const g = roomLayout(), ppm = ppmAt(p, p.units, t);
    const count = Math.min(MAX_DOTS, Math.round((ppm / 14) * ((g.rw * g.rh) / g.full)));
    stepDots(dt, g, count);
    c.setTransform(room.dpr, 0, 0, room.dpr, 0, 0);
    c.clearRect(0, 0, room.w, room.h);
    c.lineWidth = 1; c.lineCap = 'round'; c.lineJoin = 'round';
    const stroke = (a) => { c.strokeStyle = `rgba(255,255,255,${a})`; };
    // Floor, walls and ceiling.
    stroke(0.22);
    c.beginPath(); c.moveTo(10, g.floor + 0.5); c.lineTo(room.w - 10, g.floor + 0.5); c.stroke();
    stroke(0.38);
    c.beginPath(); c.moveTo(Math.round(g.x) + 0.5, g.floor); c.lineTo(Math.round(g.x) + 0.5, Math.round(g.y) + 0.5);
    c.lineTo(Math.round(g.x + g.rw) + 0.5, Math.round(g.y) + 0.5); c.lineTo(Math.round(g.x + g.rw) + 0.5, g.floor); c.stroke();
    c.font = `10px ${mono}`; c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(244,244,245,0.42)';
    c.fillText(`${p.volume} m³`, g.x + 8, g.y + 7);
    // CO2 pockets.
    dots.forEach((d) => {
      if (d.a < 0.02) return;
      const x = g.x + d.u * g.rw, y = g.y + d.v * g.rh;
      c.fillStyle = `rgba(255,255,255,${0.07 * d.a})`;
      c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = `rgba(255,255,255,${0.75 * d.a})`;
      c.beginPath(); c.arc(x, y, 1.2, 0, Math.PI * 2); c.fill();
    });
    // People: a head and shoulders in outline.
    stroke(0.5);
    g.people.forEach((x) => {
      const f = g.floor;
      c.beginPath(); c.arc(x, f - 27, 4.2, 0, Math.PI * 2);
      c.moveTo(x - 6.5, f); c.lineTo(x - 6.5, f - 14); c.quadraticCurveTo(x - 6.5, f - 20, x, f - 20);
      c.quadraticCurveTo(x + 6.5, f - 20, x + 6.5, f - 14); c.lineTo(x + 6.5, f); c.stroke();
    });
    // Algae tanks: they glow with how fast they are absorbing CO2 right now.
    const a = (K_UNIT * p.units) / p.volume, absorb = a * (ppm - OUTDOOR);
    const level = Math.min(1, Math.sqrt(Math.max(0, absorb) / 120));
    const pulse = reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(clock * 2.4);
    const glow = 0.3 + 0.7 * level * pulse;
    g.tanks.forEach((tk, n) => {
      c.save();
      c.shadowColor = 'rgba(255,255,255,0.85)'; c.shadowBlur = 14 * glow;
      stroke(0.35 + 0.5 * glow);
      c.beginPath();
      if (c.roundRect) c.roundRect(tk.x, tk.y, tk.w, tk.h, 3); else c.rect(tk.x, tk.y, tk.w, tk.h);
      c.stroke();
      c.restore();
      stroke(0.3);
      c.beginPath(); c.moveTo(tk.x + 2, tk.y + 5.5); c.lineTo(tk.x + tk.w - 2, tk.y + 5.5); c.stroke();
      stroke(0.2 + 0.4 * glow); // algae strands
      c.beginPath();
      [0.33, 0.67].forEach((s, k) => {
        for (let j = 0; j <= 8; j++) {
          const y = tk.y + tk.h - 2 - (j * (tk.h - 10)) / 8;
          const x = tk.x + tk.w * s + Math.sin(j * 0.9 + (reducedMotion ? 0 : clock * 1.3) + k * 2) * 1.6;
          c[j ? 'lineTo' : 'moveTo'](x, y);
        }
      });
      c.stroke();
      if (reducedMotion) return;
      for (let b = 0; b < 3; b++) { // oxygen bubbles rising
        const ph = (clock * 0.3 * (0.5 + level) + b / 3 + n * 0.17) % 1;
        c.fillStyle = `rgba(255,255,255,${0.55 * level * (1 - ph)})`;
        c.beginPath(); c.arc(tk.x + tk.w * (0.3 + 0.2 * b), tk.y + tk.h - 4 - ph * (tk.h - 10), 1.1, 0, Math.PI * 2); c.fill();
      }
    });
  }

  function render(dt) {
    if (chartDirty) drawChart();
    drawRoom(dt);
  }

  // ---- Loop (only while on screen) -----------------------------------------------------

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    if (playing) {
      t = Math.min(HOURS, t + (dt * HOURS) / PLAY_S);
      if (t >= HOURS) playing = false;
      syncTime();
    }
    render(dt);
    if (visible) raf = requestAnimationFrame(frame);
  }

  function kick() {
    if (raf || !visible || reducedMotion) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // ---- Input -------------------------------------------------------------------------

  function onPlay() {
    if (reducedMotion) return setTime(HOURS); // no animation: show the end state
    if (playing) playing = false;
    else { if (t >= HOURS) t = 0; playing = true; kick(); }
    syncTime();
  }

  function onInput(e) {
    const el = e.target;
    if (el === timeIn) return setTime(+el.value);
    if (!el.dataset.key) return;
    const s = SLIDERS.find((x) => x.key === el.dataset.key);
    p[s.key] = +el.value;
    el.nextElementSibling.textContent = s.out(p[s.key]);
    recompute();
  }

  function onChange(e) { if (e.target.dataset.key) announce(); }

  // Drag across the chart to scrub. Touch only scrubs on a tap or a sideways drag,
  // so a vertical swipe still scrolls the page.
  function hourAt(e) {
    const r = chart.el.getBoundingClientRect();
    return ((e.clientX - r.left - PAD.l) / (r.width - PAD.l - PAD.r)) * HOURS;
  }
  function onDown(e) {
    if (e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', moved: false };
    if (!drag.touch) { chart.el.setPointerCapture?.(e.pointerId); setTime(hourAt(e)); }
  }
  function onMove(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.touch && !drag.moved) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      if (dy > 8 && dy > dx) { drag = null; return; } // a scroll: let it go
      if (dx < 8) return;
    }
    drag.moved = true;
    setTime(hourAt(e));
  }
  function onUp(e) {
    if (drag && drag.id === e.pointerId && drag.touch && !drag.moved && e.type === 'pointerup') setTime(hourAt(e));
    drag = null;
  }

  playBtn.addEventListener('click', onPlay);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  chart.el.addEventListener('pointerdown', onDown);
  chart.el.addEventListener('pointermove', onMove);
  chart.el.addEventListener('pointerup', onUp);
  chart.el.addEventListener('pointercancel', onUp);

  const ro = new ResizeObserver(() => {
    [chart, room].forEach((cv) => {
      cv.w = cv.el.clientWidth; cv.h = cv.el.clientHeight;
      cv.dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.el.width = Math.round(cv.w * cv.dpr);
      cv.el.height = Math.round(cv.h * cv.dpr);
    });
    chartDirty = true;
    render(0);
  });
  ro.observe(chart.el);
  ro.observe(room.el);

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) kick();
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  io.observe(root);

  recompute();
  announce();

  return {
    destroy() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      playBtn.removeEventListener('click', onPlay);
      root.removeEventListener('input', onInput);
      root.removeEventListener('change', onChange);
      chart.el.removeEventListener('pointerdown', onDown);
      chart.el.removeEventListener('pointermove', onMove);
      chart.el.removeEventListener('pointerup', onUp);
      chart.el.removeEventListener('pointercancel', onUp);
      root.innerHTML = '';
    },
  };
}
