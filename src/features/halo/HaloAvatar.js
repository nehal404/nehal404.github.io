/**
 * Halo's face: a ring of light (its halo) around a soft core with two eyes of light.
 * It reacts to the conversation:
 *
 *   idle      breathes slowly, blinks, eyes follow the pointer (or wander)
 *   listening the visitor is typing: ring tightens and brightens, eyes widen and look down
 *   thinking  waiting for an answer: ring spins with a comet of light, eyes look up
 *   speaking  words are streaming in: the ring pulses with every chunk (call pulse())
 *   happy     an action worked: eyes curve into ^ ^ and the ring flares
 *   error     something failed: the light dims and the eyes go flat
 *
 * Usage:
 *   const halo = createHaloAvatar(canvas);
 *   halo.setState('thinking'); halo.pulse(); halo.start(); halo.stop(); halo.destroy();
 */

const TAU = Math.PI * 2;

const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const STATES = {
  //          ring spin  bright  radius  core  eyeH  eyeY   gazeY
  idle: { spin: 0.18, bright: 0.75, radius: 1, core: 0.55, eyeH: 1, eyeY: 0, gazeY: 0 },
  listening: { spin: 0.3, bright: 0.95, radius: 0.94, core: 0.75, eyeH: 1.2, eyeY: 0, gazeY: 0.5 },
  thinking: { spin: 2.6, bright: 0.85, radius: 1.02, core: 0.6, eyeH: 0.85, eyeY: -0.2, gazeY: -0.75 },
  speaking: { spin: 0.55, bright: 0.95, radius: 1, core: 0.8, eyeH: 1, eyeY: 0, gazeY: 0 },
  happy: { spin: 0.9, bright: 1, radius: 1.06, core: 0.95, eyeH: 1, eyeY: 0, gazeY: 0 },
  error: { spin: 0.05, bright: 0.35, radius: 0.97, core: 0.3, eyeH: 0.25, eyeY: 0.1, gazeY: 0.2 },
};

export function createHaloAvatar(canvas, { particles = 26 } = {}) {
  const ctx = canvas.getContext('2d');
  let size = 0;
  let dpr = 1;
  let state = 'idle';
  let returnTimer = 0;
  const cur = { ...STATES.idle }; // eased values
  let angle = 0;
  let pulseAmp = 0;
  let mood = 0; // 0 → normal eyes, 1 → happy ^ ^ eyes
  let blink = 0; // 0 open … 1 closed
  let nextBlink = performance.now() + 2500;
  let blinkStart = 0;
  const gaze = { x: 0, y: 0, tx: 0, ty: 0 };
  let hasPointer = false;
  let wanderAt = 0;

  // Fixed per-particle variation, so the ring looks hand-made rather than perfect.
  const dots = Array.from({ length: particles }, (_, i) => ({
    a: (i / particles) * TAU,
    r: 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.06,
    s: 0.6 + ((Math.sin(i * 78.233) * 12543.21) % 1 + 1) % 1 * 0.8,
    w: ((Math.sin(i * 3.17) * 9137.7) % 1 + 1) % 1,
  }));

  const sprite = (() => {
    const s = document.createElement('canvas');
    s.width = s.height = 32;
    const g = s.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return s;
  })();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = canvas.clientWidth || 80;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
  }

  function setState(next, { holdMs = 0 } = {}) {
    if (!STATES[next]) return;
    clearTimeout(returnTimer);
    state = next;
    if (next === 'happy') pulseAmp = 1;
    if (holdMs) returnTimer = setTimeout(() => setState('idle'), holdMs);
    if (reduced) draw(performance.now(), 0);
  }

  /** A word arrived: the ring answers with a small swell. */
  function pulse() {
    pulseAmp = Math.min(1, pulseAmp + 0.35);
  }

  /** Point the eyes at a screen position (clientX/Y). */
  function lookAt(clientX, clientY) {
    const b = canvas.getBoundingClientRect();
    const dx = clientX - (b.left + b.width / 2);
    const dy = clientY - (b.top + b.height / 2);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 420);
    gaze.tx = (dx / d) * k;
    gaze.ty = (dy / d) * k;
    hasPointer = true;
  }
  const onPointer = (e) => lookAt(e.clientX, e.clientY);
  const onLeave = () => { hasPointer = false; };
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('pointerleave', onLeave);

  function step(now, dt) {
    const t = STATES[state];
    const ease = Math.min(1, dt * 5);
    for (const k of Object.keys(t)) cur[k] += (t[k] - cur[k]) * ease;
    angle += cur.spin * dt;
    pulseAmp *= 1 - Math.min(1, dt * 3.2);
    mood += ((state === 'happy' ? 1 : 0) - mood) * Math.min(1, dt * 8);

    // Blink every few seconds (not while happy: those eyes are already closed arcs).
    if (now > nextBlink && state !== 'happy') {
      blinkStart = now;
      nextBlink = now + 2600 + Math.random() * 3800;
    }
    const bt = (now - blinkStart) / 170;
    blink = bt >= 0 && bt < 1 ? Math.sin(bt * Math.PI) : 0;

    // Gaze: pointer, or a slow look around when there is none.
    if (!hasPointer && now > wanderAt) {
      wanderAt = now + 1800 + Math.random() * 2600;
      gaze.tx = (Math.random() - 0.5) * 1.2;
      gaze.ty = (Math.random() - 0.5) * 0.6;
    }
    const gy = state === 'idle' || state === 'speaking' ? gaze.ty : cur.gazeY;
    const gx = state === 'thinking' ? Math.sin(now / 900) * 0.25 : gaze.tx;
    gaze.x += (gx - gaze.x) * Math.min(1, dt * 7);
    gaze.y += (gy - gaze.y) * Math.min(1, dt * 7);
  }

  function draw(now) {
    const c = size / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const breathe = reduced ? 0 : Math.sin(now / 1600) * 0.025;
    const R = size * 0.36 * (cur.radius + breathe + pulseAmp * 0.07);

    // Core glow
    const core = ctx.createRadialGradient(c, c, 0, c, c, R * 0.95);
    core.addColorStop(0, `rgba(255,255,255,${0.16 * cur.core + pulseAmp * 0.08})`);
    core.addColorStop(0.6, `rgba(255,255,255,${0.05 * cur.core})`);
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);

    // The halo: a thin ring of light...
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.95)';
    ctx.shadowBlur = size * 0.07;
    ctx.lineWidth = Math.max(1, size * 0.013);
    ctx.strokeStyle = `rgba(255,255,255,${0.32 * cur.bright + pulseAmp * 0.25})`;
    ctx.beginPath();
    ctx.arc(c, c, R, 0, TAU);
    ctx.stroke();

    // ...with a glint travelling round it (long and fast when thinking: the comet).
    const thinking = state === 'thinking' ? 1 : 0;
    const len = 0.9 + thinking * 1.6;
    const head = angle * (1.6 + thinking * 0.6);
    const segs = 24;
    ctx.lineCap = 'round';
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs;
      const a0 = head - len * t0;
      const a1 = head - len * (t0 + 1 / segs);
      ctx.strokeStyle = `rgba(255,255,255,${(1 - t0) * (0.55 + 0.45 * cur.bright)})`;
      ctx.lineWidth = Math.max(1, size * (0.022 - t0 * 0.012));
      ctx.beginPath();
      ctx.arc(c, c, R, a1, a0);
      ctx.stroke();
    }
    ctx.restore();

    // Sparkles drifting just on and off the ring.
    for (const d of dots) {
      const a = d.a + angle * (0.6 + d.w * 0.8);
      const wave = 0.5 + 0.5 * Math.sin(now / (500 + d.w * 700) + d.w * 40);
      const rr = R * (0.9 + Math.abs(d.r - 1) * 3.2 + Math.sin(now / 900 + d.w * TAU) * 0.02);
      const x = c + Math.cos(a) * rr;
      const y = c + Math.sin(a) * rr;
      const sz = size * 0.024 * d.s * (1 + pulseAmp * 0.6);
      ctx.globalAlpha = Math.min(1, cur.bright * wave * 0.85);
      ctx.drawImage(sprite, x - sz, y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;

    // Eyes
    const sep = size * 0.085;
    const ex = gaze.x * size * 0.07;
    const ey = gaze.y * size * 0.06 + cur.eyeY * size * 0.05 - size * 0.01;
    const w = size * 0.05;
    const h = size * 0.1 * cur.eyeH * (1 - blink * 0.9);
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = size * 0.08;
    ctx.fillStyle = `rgba(255,255,255,${0.55 + cur.bright * 0.45})`;
    ctx.strokeStyle = ctx.fillStyle;
    for (const side of [-1, 1]) {
      const x = c + side * sep + ex;
      const y = c + ey;
      if (mood > 0.5) {
        // Happy: ^ ^
        ctx.lineWidth = w * 0.55;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - w * 0.9, y + w * 0.35);
        ctx.quadraticCurveTo(x, y - w * 1.3, x + w * 0.9, y + w * 0.35);
        ctx.stroke();
      } else {
        const hh = Math.max(h, w * 0.35);
        const r = Math.min(w / 2, hh / 2);
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y - hh / 2, w, hh, r);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ---- loop ----
  let raf = 0;
  let last = performance.now();
  let running = false;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(now, dt);
    draw(now);
    raf = requestAnimationFrame(loop);
  };
  function start() {
    if (running) return;
    if (reduced) {
      Object.assign(cur, STATES[state]);
      draw(performance.now());
      return;
    }
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const ro = new ResizeObserver(() => {
    resize();
    if (!running) draw(performance.now());
  });
  ro.observe(canvas);
  resize();
  Object.assign(cur, STATES.idle);
  draw(performance.now());

  return {
    setState,
    pulse,
    lookAt,
    start,
    stop,
    get state() { return state; },
    destroy() {
      stop();
      ro.disconnect();
      clearTimeout(returnTimer);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('pointerleave', onLeave);
    },
  };
}
