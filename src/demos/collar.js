import './collar.css';

/**
 * Demo: a simulated smart-collar stream. Three vital-sign traces, a GPS paddock and a
 * health verdict from a simple rule-based scorer (a stand-in for the real ResNet model).
 */

const RATE = 4;              // samples per second
const WINDOW = 120;          // samples drawn per trace (30 s)
const SCORE_WIN = 40;        // samples scored (last 10 s)
const SICK_SECONDS = 8;      // time to fully develop / recover
const DROP = { normal: 0.1, weak: 0.4 };

const TRACES = [
  { key: 'hr', label: 'Heart rate', unit: 'bpm', min: 50, max: 105, lo: 60, hi: 80, dp: 0 },
  { key: 'temp', label: 'Body temp', unit: '°C', min: 38, max: 41, lo: 38.5, hi: 39.3, dp: 1 },
  { key: 'act', label: 'Activity', unit: 'index', min: 0, max: 100, lo: 25, hi: 85, dp: 0 },
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const noise = () => Math.random() + Math.random() + Math.random() - 1.5; // soft bell, ±1.5

// ---- Simulation ----------------------------------------------------------------------
function createSim() {
  return { t: 0, sick: false, weak: false, s: 0, act: 55, actGoal: 55, x: 0.5, y: 0.5, heading: Math.random() * 6.28, samples: [] };
}

function step(sim) {
  const dt = 1 / RATE;
  sim.t += dt;
  sim.s = clamp(sim.s + ((sim.sick ? 1 : -1) * dt) / SICK_SECONDS, 0, 1);

  // Grazing: activity drifts between calm and busy; illness suppresses it.
  if (Math.random() < 0.02) sim.actGoal = 35 + Math.random() * 40;
  sim.act += (sim.actGoal - sim.act) * 0.05 + noise() * 1.5;
  const act = clamp(sim.act * (1 - 0.8 * sim.s) + noise() * 2, 0, 100);
  const hr = 64 + act * 0.12 + 26 * sim.s + noise() * 1.4;
  const temp = 38.85 + 0.12 * Math.sin(sim.t / 25) + 1.5 * sim.s + noise() * 0.04;

  // GPS: a slow random walk, faster when she is active, bouncing off the fence.
  sim.heading += noise() * 0.35;
  const speed = 0.0012 + (act / 100) * 0.006;
  sim.x += Math.cos(sim.heading) * speed;
  sim.y += Math.sin(sim.heading) * speed;
  if (sim.x < 0.06 || sim.x > 0.94) { sim.heading = Math.PI - sim.heading; sim.x = clamp(sim.x, 0.06, 0.94); }
  // Top fence is lower: the panel's label sits in the top-left corner.
  if (sim.y < 0.24 || sim.y > 0.92) { sim.heading = -sim.heading; sim.y = clamp(sim.y, 0.24, 0.92); }

  const ok = Math.random() >= (sim.weak ? DROP.weak : DROP.normal);
  sim.samples.push({ hr, temp, act, x: sim.x, y: sim.y, ok });
  if (sim.samples.length > WINDOW + 2) sim.samples.shift();
}

// Rule-based scorer over the last 10 s of delivered packets.
// Hysteresis (wasRisk) keeps the verdict from flickering at the threshold.
function assess(sim, wasRisk = false) {
  const recent = sim.samples.slice(-SCORE_WIN);
  const win = recent.filter((s) => s.ok);
  const delivered = recent.length ? win.length / recent.length : 1;
  if (win.length < 6) return { atRisk: false, conf: 0, why: 'Waiting for data', delivered, unknown: true };
  const mean = (k) => win.reduce((a, s) => a + s[k], 0) / win.length;
  const T = mean('temp'), H = mean('hr'), A = mean('act');
  const fT = clamp((T - 39.3) / 0.8, 0, 1);
  const fH = clamp((H - 80) / 12, 0, 1);
  const fA = clamp((25 - A) / 15, 0, 1);
  const risk = 0.5 * fT + 0.25 * fH + 0.25 * fA;
  const atRisk = risk >= (wasRisk ? 0.35 : 0.45);
  const margin = clamp(Math.abs(risk - 0.45) / (atRisk ? 0.55 : 0.45), 0, 1);
  const conf = Math.round(clamp((0.62 + 0.33 * margin) * (0.9 + 0.1 * delivered), 0.5, 0.97) * 100);
  const why = [];
  if (fT > 0.1) why.push(`fever ${T.toFixed(1)} °C`);
  if (fH > 0.1) why.push(`heart rate ${Math.round(H)} bpm`);
  if (fA > 0.1) why.push('low activity');
  const text = why.length ? `${atRisk ? '' : 'Watching: '}${why.join(' · ')}` : 'Vitals in normal range';
  return { atRisk, conf, delivered, why: text };
}

// ---- Canvas helpers ------------------------------------------------------------------
function fitCanvas(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.el.getBoundingClientRect();
  c.w = Math.max(1, r.width);
  c.h = Math.max(1, r.height);
  c.el.width = Math.round(c.w * dpr);
  c.el.height = Math.round(c.h * dpr);
  c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawTrace(c, tr, samples, phase) {
  const { ctx, w, h } = c;
  ctx.clearRect(0, 0, w, h);
  const pad = 8;
  const y = (v) => h - pad - ((clamp(v, tr.min, tr.max) - tr.min) / (tr.max - tr.min)) * (h - 2 * pad);
  // Normal range band.
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, y(tr.hi), w, y(tr.lo) - y(tr.hi));
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(0, Math.round(y(tr.hi)), w, 1);
  ctx.fillRect(0, Math.round(y(tr.lo)), w, 1);

  const dx = w / (WINDOW - 1);
  const xAt = (i) => w - 6 - (samples.length - 1 - i + phase) * dx;
  // The line breaks wherever a packet was dropped.
  ctx.save();
  ctx.beginPath();
  let pen = false;
  samples.forEach((s, i) => {
    if (!s.ok) { pen = false; return; }
    const px = xAt(i), py = y(s[tr.key]);
    if (pen) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    pen = true;
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255,255,255,0.6)';
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.restore();

  // Dropped packets: faint ticks on the baseline.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  samples.forEach((s, i) => { if (!s.ok) ctx.fillRect(xAt(i) - 0.5, h - 4, 1, 3); });

  // Glowing head on the newest delivered sample.
  for (let i = samples.length - 1; i >= 0; i--) {
    if (!samples[i].ok) continue;
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(xAt(i), y(samples[i][tr.key]), 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    break;
  }
}

function drawPaddock(c, samples, dot, atRisk) {
  const { ctx, w, h } = c;
  ctx.clearRect(0, 0, w, h);
  // Faint survey grid.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let gx = 24; gx < w; gx += 24) ctx.fillRect(Math.round(gx), 0, 1, h);
  for (let gy = 24; gy < h; gy += 24) ctx.fillRect(0, Math.round(gy), w, 1);
  // Trail of delivered GPS fixes, brighter towards now.
  const fixes = samples.filter((s) => s.ok);
  ctx.lineWidth = 1;
  for (let i = 1; i < fixes.length; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.35 * i) / fixes.length})`;
    ctx.beginPath();
    ctx.moveTo(fixes[i - 1].x * w, fixes[i - 1].y * h);
    ctx.lineTo(fixes[i].x * w, fixes[i].y * h);
    ctx.stroke();
  }
  if (!dot) return;
  const px = dot.x * w, py = dot.y * h;
  if (atRisk) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(255,255,255,0.95)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(px, py, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- Mount ---------------------------------------------------------------------------
export function mount(root, { reducedMotion } = {}) {
  const sim = createSim();
  for (let i = 0; i < WINDOW; i++) step(sim); // start with a full window of history

  root.innerHTML = `
    <div class="collar">
      <div class="demo-split">
        <div class="demo-panel collar-traces">
          ${TRACES.map((t) => `
            <div class="collar-trace" data-key="${t.key}">
              <div class="collar-read">
                <span class="label">${t.label}</span>
                <p class="collar-value"><b>–</b><span>${t.unit}</span></p>
                <span class="collar-range">normal ${t.lo}–${t.hi}</span>
              </div>
              <div class="collar-plot"><canvas class="demo-canvas" aria-hidden="true"></canvas></div>
            </div>`).join('')}
        </div>
        <div class="collar-side">
          <div class="demo-panel collar-paddock">
            <span class="label collar-tag">GPS · paddock</span>
            <canvas class="demo-canvas" role="img" aria-label="Top-down paddock map showing the cow's simulated GPS trail"></canvas>
          </div>
          <div class="demo-panel collar-status">
            <span class="label">Health status</span>
            <p class="collar-verdict" aria-live="polite"><span class="collar-word">–</span><span class="visually-hidden collar-sr"></span></p>
            <p class="collar-conf"><span class="label">Confidence</span><b>–</b></p>
            <p class="collar-why"></p>
          </div>
        </div>
      </div>
      <div class="demo-controls">
        <button type="button" class="demo-btn collar-sick" aria-pressed="false">Make her sick</button>
        <button type="button" class="demo-btn collar-wifi" aria-pressed="false">Weak Wi-Fi</button>
        <div class="demo-stats collar-stats">
          <p class="demo-stat"><b class="collar-delivered">–</b><span class="label">Packets delivered</span></p>
        </div>
      </div>
      <p class="demo-caption">Simulated sensor data at 4 samples/s. The status comes from a simple rule-based scorer over the last 10 s (temperature, heart rate, activity), a stand-in for the project's ResNet classifier (93% validation accuracy). Gaps are dropped Wi-Fi packets.</p>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const traceEls = TRACES.map((tr) => {
    const row = root.querySelector(`.collar-trace[data-key="${tr.key}"]`);
    const el = row.querySelector('canvas');
    return { tr, row, value: row.querySelector('.collar-value b'), c: { el, ctx: el.getContext('2d'), w: 1, h: 1 } };
  });
  const padEl = $('.collar-paddock canvas');
  const pad = { el: padEl, ctx: padEl.getContext('2d'), w: 1, h: 1 };
  const statusBox = $('.collar-status');
  const word = $('.collar-word');
  const sr = $('.collar-sr');
  const confEl = $('.collar-conf b');
  const whyEl = $('.collar-why');
  const deliveredEl = $('.collar-delivered');
  const sickBtn = $('.collar-sick');
  const wifiBtn = $('.collar-wifi');

  let verdict = assess(sim);
  let lastStatus = '';
  let dot = null; // displayed GPS position, eased towards the latest fix

  const latestFix = () => {
    for (let i = sim.samples.length - 1; i >= 0; i--) if (sim.samples[i].ok) return sim.samples[i];
    return null;
  };

  // Text readouts change once per sample, not every frame.
  function updateReadouts() {
    verdict = assess(sim, verdict.atRisk);
    traceEls.forEach(({ tr, row, value }) => {
      const s = latestFix();
      if (!s) return;
      const v = s[tr.key];
      value.textContent = v.toFixed(tr.dp);
      row.classList.toggle('is-out', v > tr.hi || v < tr.lo);
    });
    const status = verdict.unknown ? 'NO SIGNAL' : verdict.atRisk ? 'AT RISK' : 'HEALTHY';
    if (status !== lastStatus) {
      word.textContent = status;
      sr.textContent = ` (${verdict.why})`;
      statusBox.classList.toggle('is-risk', verdict.atRisk);
      lastStatus = status;
    }
    confEl.textContent = verdict.unknown ? '–' : `${verdict.conf}%`;
    whyEl.textContent = verdict.why;
    deliveredEl.textContent = `${Math.round(verdict.delivered * 100)}%`;
  }

  function draw(phase) {
    traceEls.forEach(({ tr, c }) => drawTrace(c, tr, sim.samples, phase));
    const fix = latestFix();
    if (fix) {
      if (!dot || reducedMotion) dot = { x: fix.x, y: fix.y };
      else { dot.x += (fix.x - dot.x) * 0.12; dot.y += (fix.y - dot.y) * 0.12; }
    }
    drawPaddock(pad, sim.samples, dot, verdict.atRisk);
  }

  // ---- Loop: rAF while visible; reduced motion steps once a second instead ------------
  const PERIOD = 1000 / RATE;
  let raf = 0, interval = 0, last = 0, acc = 0, running = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - (last || now), 250); // no burst after a hidden tab
    last = now;
    acc += dt;
    let stepped = false;
    while (acc >= PERIOD) { acc -= PERIOD; step(sim); stepped = true; }
    if (stepped) updateReadouts();
    draw(acc / PERIOD);
  }

  function start() {
    if (running) return;
    running = true;
    if (reducedMotion) {
      interval = setInterval(() => { for (let i = 0; i < RATE; i++) step(sim); updateReadouts(); draw(0); }, 1000);
    } else {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    clearInterval(interval);
  }

  const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()));
  io.observe(root);

  const ro = new ResizeObserver(() => {
    traceEls.forEach(({ c }) => fitCanvas(c));
    fitCanvas(pad);
    draw(0);
  });
  traceEls.forEach(({ c }) => ro.observe(c.el));
  ro.observe(pad.el);

  // ---- Controls -----------------------------------------------------------------------
  const onSick = () => {
    sim.sick = !sim.sick;
    sickBtn.setAttribute('aria-pressed', String(sim.sick));
    sickBtn.classList.toggle('is-primary', sim.sick);
  };
  const onWifi = () => {
    sim.weak = !sim.weak;
    wifiBtn.setAttribute('aria-pressed', String(sim.weak));
    wifiBtn.classList.toggle('is-primary', sim.weak);
  };
  sickBtn.addEventListener('click', onSick);
  wifiBtn.addEventListener('click', onWifi);

  updateReadouts();

  return {
    destroy() {
      stop();
      io.disconnect();
      ro.disconnect();
      sickBtn.removeEventListener('click', onSick);
      wifiBtn.removeEventListener('click', onWifi);
      root.replaceChildren();
    },
  };
}
