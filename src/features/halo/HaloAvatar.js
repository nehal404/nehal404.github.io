/**
 * Halo: a small creature made of glowing white fur.
 *
 * Two stacked canvases inside the host element:
 *   - fur (WebGL): ~1,300 strands, each a soft tapered ribbon that fades towards its tip,
 *     blended additively over a body glow, so the fur builds up into fuzzy white light.
 *     Strand physics runs on the CPU (cheap); the GPU does the drawing.
 *   - face (2D, full resolution): dark glossy eyes that blink and follow the pointer, a
 *     tiny mouth, sparkles and twinkles.
 *
 * Moods (setState):
 *   idle       sways in a breeze, blinks, looks at the pointer
 *   listening  fur perks up, eyes widen and look down at the text box
 *   thinking   fur swirls into a slow vortex, eyes look up and drift
 *   speaking   fur puffs and the mouth opens with every chunk (call pulse())
 *   happy      fur fluffs up, sparkles burst, eyes ^ ^, smile, a little bounce
 *   error      fur droops, light dims, eyes go flat
 * Interaction: moving the pointer through the fur bends it (petting it long enough makes
 * Halo happy); a click or tap boops it.
 *
 * API: const halo = createHaloAvatar(hostElement);
 *      halo.setState(name, { holdMs }); halo.pulse(); halo.start(); halo.stop(); halo.destroy();
 */

const TAU = Math.PI * 2;
const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// Every mood is a set of numbers the face and fur ease towards:
//   len/bright/swirl/droop/lean: fur      eye: eye size      up: gaze up (+) / down (-)
//   lid: eyelids closed 0..1      browY: brows raised      browTilt: inner ends up (worried)
//   asym: one brow raised (quizzical)      tilt: head tilt (rad)      o: round "o" mouth
const BASE = { len: 1, bright: 0.85, swirl: 0, droop: 0, lean: 0, eye: 1, up: 0, lid: 0, browY: 0.2, browTilt: 0, asym: 0, tilt: 0, o: 0 };
const MOODS = {
  idle: { ...BASE },
  listening: { ...BASE, len: 1.1, bright: 1, lean: 1, eye: 1.12, up: -0.6, browY: 0.35, tilt: 0.07 },
  thinking: { ...BASE, len: 1.04, bright: 0.9, swirl: 1, eye: 0.9, up: 0.85, browY: 0.25, asym: 0.9, tilt: -0.12 },
  speaking: { ...BASE, len: 1.06, bright: 1, browY: 0.2 },
  happy: { ...BASE, len: 1.26, bright: 1.1, swirl: 0.25, browY: 0.45 },
  error: { ...BASE, len: 0.9, bright: 0.5, droop: 1, eye: 0.9, up: -0.3, browTilt: 1, browY: 0.15, tilt: -0.08 },
  surprised: { ...BASE, len: 1.42, bright: 1.08, eye: 1.4, browY: 1, o: 1 },
  curious: { ...BASE, len: 1.08, bright: 0.95, eye: 1.12, browY: 0.3, asym: 1, tilt: 0.24 },
  sleepy: { ...BASE, len: 0.94, bright: 0.5, droop: 0.35, lid: 0.82, browY: -0.25, tilt: 0.1 },
  dizzy: { ...BASE, len: 1.15, bright: 0.95, swirl: 1.7, browTilt: 0.6, browY: 0.2 },
  angry: { ...BASE, len: 1.42, bright: 1.08, eye: 0.95, lid: 0.45, browTilt: -1.3, browY: -0.1 },
  shy: { ...BASE, len: 1.1, bright: 1.05, eye: 0.95, up: -0.45, lid: 0.25, browTilt: 0.5, browY: 0.2, tilt: -0.18 },
};

const SEGMENTS = 4; // pieces per strand along its curve
const DEPTH_ALPHA = [0.26, 0.4, 0.58]; // back, side, front strands

// Small deterministic random, so the creature looks the same on every visit.
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// ---- WebGL ------------------------------------------------------------------------------
const GLOW_VS = `attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0., 1.); }`;
const GLOW_FS = `precision mediump float; varying vec2 v;
uniform vec2 c; uniform float r; uniform float b; uniform float aura;
void main(){
  float d = length(v - c) / r;
  float body = b * 0.8 * smoothstep(1.5, 0.0, d);
  float halo = aura * smoothstep(3.0, 0.8, d);
  float a = clamp(body + halo, 0., 1.);
  gl_FragColor = vec4(vec3(a), a);
}`;
const FUR_VS = `attribute vec2 pos; attribute vec2 aw; uniform vec2 res; varying vec2 vaw;
void main(){ vaw = aw; vec2 z = pos / res * 2. - 1.; gl_Position = vec4(z.x, -z.y, 0., 1.); }`;
const FUR_FS = `precision mediump float; varying vec2 vaw;
void main(){ float soft = 1. - vaw.y * vaw.y; float a = vaw.x * soft; gl_FragColor = vec4(vec3(a), a); }`;

function compile(gl, vs, fs) {
  const prog = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
}

export function createHaloAvatar(host, { strands = 1300 } = {}) {
  const furCanvas = document.createElement('canvas');
  const faceCanvas = document.createElement('canvas');
  host.append(furCanvas, faceCanvas);
  const face = faceCanvas.getContext('2d');
  let gl = furCanvas.getContext('webgl', { premultipliedAlpha: true, antialias: true, alpha: true });

  let glowProg;
  let furProg;
  let quadBuf;
  let furBuf;
  let furLoc;
  let glowLoc;
  if (gl) {
    glowProg = compile(gl, GLOW_VS, GLOW_FS);
    furProg = compile(gl, FUR_VS, FUR_FS);
    if (!glowProg || !furProg) gl = null;
  }
  if (gl) {
    quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    furBuf = gl.createBuffer();
    furLoc = {
      pos: gl.getAttribLocation(furProg, 'pos'),
      aw: gl.getAttribLocation(furProg, 'aw'),
      res: gl.getUniformLocation(furProg, 'res'),
    };
    glowLoc = {
      p: gl.getAttribLocation(glowProg, 'p'),
      c: gl.getUniformLocation(glowProg, 'c'),
      r: gl.getUniformLocation(glowProg, 'r'),
      b: gl.getUniformLocation(glowProg, 'b'),
      aura: gl.getUniformLocation(glowProg, 'aura'),
    };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE); // additive: overlapping fur builds up into light
  } else {
    strands = Math.min(strands, 500); // the 2D fallback draws fewer
  }
  const fur2d = gl ? null : furCanvas.getContext('2d');

  // 6 vertices per segment, 4 floats each (x, y, alpha, across)
  const verts = new Float32Array(strands * SEGMENTS * 6 * 4);

  const rand = rng(7);
  const fur = Array.from({ length: strands }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / strands;
    const r = Math.sqrt(1 - y * y);
    const phi = i * 2.399963229728653; // Fibonacci lattice: even roots over the sphere
    return {
      x: Math.cos(phi) * r,
      y,
      z: Math.sin(phi) * r,
      len: 0.75 + rand() * 0.5,
      curl: (rand() - 0.5) * 1.1,
      bend: (rand() - 0.5) * 1.9,
      phase: rand() * TAU,
      bx: 0,
      by: 0,
      vx: 0,
      vy: 0,
    };
  });

  let size = 0;
  let dpr = 1;
  let mood = 'idle';
  let returnTimer = 0;
  const m = { ...MOODS.idle };
  let happy = 0;
  let talk = 0;
  let puff = 0;
  let squash = 0;
  let squashV = 0;
  let yaw = 0;
  let blink = 0;
  let nextBlink = performance.now() + 2000;
  let blinkAt = -1;
  const gaze = { x: 0, y: 0, tx: 0, ty: 0 };
  let wanderAt = 0;
  let pointerSeen = 0;
  const local = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: 0 };
  let petting = 0;
  const sparks = [];
  const twinkles = [];
  const listeners = {};
  const emit = (name, arg) => (listeners[name] || []).forEach((fn) => fn(arg));
  const tips = new Float32Array(strands * 2); // last drawn tip of every strand (css px)
  let drag = null; // { x, y, t, px, py, moved, grabbed: [[index, weight]], level, snapped }
  let lastUp = 0;
  let lastBoop = 0;
  let shakeT = 0; // angry shake, 1 → 0
  const spin = { a: null, acc: 0, t: 0 };
  const shake = { dir: 0, flips: 0, t: 0 };
  let stareT = 0;
  let stared = false;

  const glowSprite = (() => {
    const s = document.createElement('canvas');
    s.width = s.height = 32;
    const g = s.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return s;
  })();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = host.clientWidth || 160;
    for (const cv of [furCanvas, faceCanvas]) {
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
    }
  }

  // ---- public controls ------------------------------------------------------------------
  function setState(next, { holdMs = 0 } = {}) {
    if (!MOODS[next]) return;
    clearTimeout(returnTimer);
    if (next === 'happy' && mood !== 'happy') celebrate();
    if (next === 'angry') {
      shakeT = 1;
      puff = 1;
    }
    mood = next;
    if (holdMs) returnTimer = setTimeout(() => setState('idle'), holdMs);
    if (reduced) {
      Object.assign(m, MOODS[mood]);
      happy = mood === 'happy' ? 1 : 0;
      render(performance.now(), 0.016);
    }
  }
  function pulse() {
    puff = Math.min(1, puff + 0.45);
    talk = 1;
  }
  /** Mouth only (no fur puff): used while Halo "says" a bubble line. */
  function speak() {
    talk = Math.max(talk, 0.7 + Math.random() * 0.3);
  }
  function celebrate() {
    puff = 1;
    squashV -= 4;
    for (let i = 0; i < 16; i++) sparks.push({ a: rand() * TAU, r: 0.3, v: 0.25 + rand() * 0.35, life: 1 });
  }

  // ---- pointer --------------------------------------------------------------------------
  function toLocal(e) {
    const b = host.getBoundingClientRect();
    return { b, x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height };
  }

  function onMove(e) {
    const { b, x: nx, y: ny } = toLocal(e);
    const cxs = b.left + b.width / 2;
    const cys = b.top + b.height / 2;
    const dx = e.clientX - cxs;
    const dy = e.clientY - cys;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 380);
    gaze.tx = (dx / d) * k;
    gaze.ty = (dy / d) * k;
    const now = performance.now();
    pointerSeen = now;
    const dt = Math.max(16, now - local.t) / 1000;
    if (local.t && now - local.t < 120) {
      local.vx = (nx - local.x) / dt;
      local.vy = (ny - local.y) / dt;
    } else local.vx = local.vy = 0;
    local.x = nx;
    local.y = ny;
    local.t = now;

    if (drag) {
      drag.px = nx;
      drag.py = ny;
      if (!drag.moved && Math.hypot(nx - drag.x, ny - drag.y) > 0.03) drag.moved = true;
      return;
    }

    // Circling the pointer around Halo: two full turns make it dizzy.
    const ring = d / b.width;
    if (ring > 0.25 && ring < 1.6) {
      const a = Math.atan2(dy, dx);
      if (spin.a !== null && now - spin.t < 400) {
        let da = a - spin.a;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        spin.acc += da;
        if (Math.abs(spin.acc) > Math.PI * 4) {
          spin.acc = 0;
          emit('spin');
        }
      } else spin.acc = 0;
      spin.a = a;
      spin.t = now;
    } else spin.a = null;

    // Shaking the pointer quickly over Halo: static fur.
    const over = Math.hypot(nx - 0.5, ny - 0.5) < 0.45;
    const fast = Math.abs(local.vx) > 6 && now - lastUp > 800;
    if (over && fast) {
      const dir = Math.sign(local.vx);
      if (shake.dir && dir !== shake.dir) {
        shake.flips = now - shake.t < 700 ? shake.flips + 1 : 1;
        shake.t = now;
        if (shake.flips >= 5) {
          shake.flips = 0;
          emit('shake');
        }
      }
      shake.dir = dir;
    }

    // Holding the pointer still on its face: it notices the stare.
    if (Math.hypot(nx - 0.5, ny - 0.5) < 0.22) {
      if (!stareT) stareT = now;
    } else {
      stareT = 0;
      stared = false;
    }
  }
  function onLeave() {
    local.x = local.y = -1e4;
  }
  function onDown(e) {
    const { x, y } = toLocal(e);
    try {
      host.setPointerCapture(e.pointerId); // keep receiving the drag outside the avatar
    } catch {
      /* synthetic or already-released pointer: the window listeners still track it */
    }
    // Grab the strands whose tips are near the pointer.
    const S = size;
    const r = S * 0.2;
    const grabbed = [];
    for (let i = 0; i < fur.length; i++) {
      const d = Math.hypot(tips[i * 2] - x * S, tips[i * 2 + 1] - y * S);
      if (d < r) grabbed.push([i, 1 - d / r]);
    }
    drag = { x, y, px: x, py: y, t: performance.now(), moved: false, grabbed, level: 0, snapped: false };
    squashV += 3;
  }
  function onUp() {
    if (!drag) return;
    const now = performance.now();
    const d = drag;
    drag = null;
    lastUp = now;
    if (d.snapped) return;
    if (d.moved) {
      emit('release', d.level);
      squashV += 4;
      return;
    }
    if (now - d.t > 650) {
      emit('hug');
      puff = 1;
      return;
    }
    squashV += 6;
    pulse();
    emit(now - lastBoop < 320 ? 'doubleboop' : 'boop');
    lastBoop = now;
  }
  window.addEventListener('pointermove', onMove, { passive: true });
  host.addEventListener('pointerleave', onLeave);
  host.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  // ---- frame ----------------------------------------------------------------------------
  function render(now, dt) {
    const T = MOODS[mood];
    const e = Math.min(1, dt * 4);
    for (const k in T) m[k] += (T[k] - m[k]) * e;
    happy += ((mood === 'happy' ? 1 : 0) - happy) * Math.min(1, dt * 7);
    talk *= 1 - Math.min(1, dt * 7);
    puff *= 1 - Math.min(1, dt * 2.6);
    squashV += (-squash * 120 - squashV * 9) * dt;
    squash += squashV * dt;
    yaw += dt * (0.18 + m.swirl * 0.5);

    if (now > nextBlink && mood !== 'happy' && mood !== 'dizzy') {
      blinkAt = now;
      nextBlink = now + 2400 + Math.random() * 3600;
    }
    const bt = (now - blinkAt) / 160;
    blink = bt >= 0 && bt < 1 ? Math.sin(bt * Math.PI) : 0;

    if (now - pointerSeen > 2500 && now > wanderAt) {
      wanderAt = now + 1500 + Math.random() * 2500;
      gaze.tx = (Math.random() - 0.5) * 1.2;
      gaze.ty = (Math.random() - 0.5) * 0.7;
    }
    const gtx = mood === 'thinking' ? 0.5 + Math.sin(now / 1100) * 0.2 : mood === 'shy' ? -0.6 : gaze.tx;
    const gty = ['thinking', 'listening', 'error', 'shy'].includes(mood) ? -m.up : gaze.ty;
    gaze.x += (gtx - gaze.x) * Math.min(1, dt * 8);
    gaze.y += (gty - gaze.y) * Math.min(1, dt * 8);

    const inFur = Math.hypot(local.x - 0.5, local.y - 0.5) < 0.42;
    const speed = Math.hypot(local.vx, local.vy);
    if (inFur && speed > 0.6 && !drag) {
      petting = Math.min(1.6, petting + dt * speed * 0.35);
      if (petting > 1.2) {
        petting = 0;
        emit('pet');
        if (mood === 'idle' || mood === 'sleepy' || mood === 'curious') setState('happy', { holdMs: 1500 });
      }
    } else petting = Math.max(0, petting - dt * 0.6);
    local.vx *= 0.85;
    local.vy *= 0.85;

    if (stareT && !stared && now - stareT > 2200 && !drag) {
      stared = true;
      emit('stare');
    }
    // Stretching: how far the fur is pulled (1 = too far → it snaps back).
    let pullX = 0;
    let pullY = 0;
    if (drag && drag.moved && !drag.snapped) {
      pullX = drag.px - drag.x;
      pullY = drag.py - drag.y;
      const level = Math.hypot(pullX, pullY) / 0.42;
      const bucket = Math.min(3, Math.floor(level * 3));
      if (bucket !== Math.floor(drag.level * 3)) emit('stretch', level);
      drag.level = level;
      if (level >= 1) {
        drag.snapped = true;
        emit('snap');
        puff = 1;
        squashV -= 8;
      }
    }
    shakeT *= 1 - Math.min(1, dt * 1.2);

    const S = size;
    const breathe = reduced ? 0 : Math.sin(now / 1500) * 0.02;
    const bob = reduced ? 0 : Math.sin(now / 900) * S * 0.008 - happy * Math.abs(Math.sin(now / 160)) * S * 0.02;
    const grip = drag && drag.moved && !drag.snapped ? 0.12 : 0;
    const cx = S / 2 + Math.sin(now / 32) * shakeT * S * 0.018 + pullX * S * grip;
    const cy = S / 2 + bob + m.lean * S * 0.02 + pullY * S * grip;
    const R = S * 0.17 * (1 + breathe);
    const L = S * 0.17 * m.len * (1 + puff * 0.18);
    const count = simulateFur(now, dt, S, cx, cy, R, L);

    if (gl) drawFurGL(count, S, cx, cy, R);
    else drawFur2D(count, S, cx, cy, R);
    drawFace(now, dt, S, cx, cy);
  }

  /** Moves every strand and writes its ribbon into `verts`. Returns the vertex count. */
  function simulateFur(now, dt, S, cx, cy, R, L) {
    const sx = 1 + squash * 0.06;
    const sy = 1 - squash * 0.06;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosT = Math.cos(0.25);
    const sinT = Math.sin(0.25);
    const breeze = S * 0.006;
    const w0 = S * 0.011; // ribbon width at the root, in css px
    const boost = Math.min(1.4, m.bright * (1 + puff * 0.35));
    const pointerOn = local.x > -100;
    const px = local.x * S;
    const py = local.y * S;
    const reach = S * 0.16;
    twinkles.length = 0;
    let n = 0;
    for (const f of fur) f.grab = 0;
    if (drag && drag.moved && !drag.snapped) for (const [i, w] of drag.grabbed) fur[i].grab = w;

    for (let s = 0; s < fur.length; s++) {
      const f = fur[s];
      const x1 = f.x * cosY - f.z * sinY;
      const z1 = f.x * sinY + f.z * cosY;
      const y2 = f.y * cosT - z1 * sinT;
      const z2 = f.y * sinT + z1 * cosT;
      const rx = cx + x1 * R * sx;
      const ry = cy + y2 * R * sy;
      const facing = 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - z2 * z2));
      const dl = Math.hypot(x1, y2) || 1;
      const dx = x1 / dl;
      const dy = y2 / dl;
      const ox = dx * Math.cos(f.curl) - dy * Math.sin(f.curl);
      const oy = dx * Math.sin(f.curl) + dy * Math.cos(f.curl);
      const len = L * f.len * facing;
      const tx0 = rx + ox * len;
      const ty0 = ry + oy * len;

      let fx = Math.sin(now / 1300 + f.phase) * breeze;
      let fy = Math.cos(now / 1700 + f.phase * 1.3) * breeze * 0.7;
      if (m.swirl > 0.01) {
        fx += -oy * m.swirl * S * 0.05;
        fy += ox * m.swirl * S * 0.05;
      }
      fy += m.droop * S * 0.06 * (0.5 + 0.5 * Math.max(0, oy + 0.3));
      if (pointerOn) {
        const ddx = tx0 - px;
        const ddy = ty0 - py;
        const d = Math.hypot(ddx, ddy);
        if (d < reach) {
          const k = (1 - d / reach) ** 2;
          fx += (ddx / (d || 1)) * k * S * 0.09 + local.vx * k * S * 0.05;
          fy += (ddy / (d || 1)) * k * S * 0.09 + local.vy * k * S * 0.05;
        }
      }
      if (f.grab) {
        // pulled strands follow the pointer, stretching out from their roots
        const g = Math.min(1, f.grab * 1.4);
        fx += (drag.px - drag.x) * S * g * 1.1;
        fy += (drag.py - drag.y) * S * g * 1.1;
      }
      if (shakeT > 0.05) {
        fx += Math.sin(now / 25 + f.phase * 7) * shakeT * S * 0.012;
        fy += Math.cos(now / 29 + f.phase * 5) * shakeT * S * 0.012;
      }
      f.vx += ((fx - f.bx) * (f.grab ? 140 : 60) - f.vx * 9) * dt;
      f.vy += ((fy - f.by) * 60 - f.vy * 9) * dt;
      f.bx += f.vx * dt;
      f.by += f.vy * dt;

      // Quadratic curve root → control → tip; control pushed sideways so it curls.
      const side = f.bend * len * 0.45;
      const c1x = rx + ox * len * 0.55 - oy * side + f.bx * 0.35;
      const c1y = ry + oy * len * 0.55 + ox * side + f.by * 0.35;
      const t2x = tx0 + f.bx;
      const t2y = ty0 + f.by;
      tips[s * 2] = t2x;
      tips[s * 2 + 1] = t2y;
      const depth = z2 < -0.25 ? 0 : z2 < 0.3 ? 1 : 2;
      const a0 = DEPTH_ALPHA[Math.max(depth, f.grab ? 2 : 0)] * boost * (1 + f.grab * 0.6);
      if (depth === 2 && s % 151 === 0) twinkles.push(t2x, t2y, s);

      let prevX = rx;
      let prevY = ry;
      let prevNx = 0;
      let prevNy = 0;
      for (let k = 0; k <= SEGMENTS; k++) {
        const t = k / SEGMENTS;
        const u = 1 - t;
        const bx = u * u * rx + 2 * u * t * c1x + t * t * t2x;
        const by = u * u * ry + 2 * u * t * c1y + t * t * t2y;
        const gx = 2 * u * (c1x - rx) + 2 * t * (t2x - c1x);
        const gy = 2 * u * (c1y - ry) + 2 * t * (t2y - c1y);
        const glen = Math.hypot(gx, gy) || 1;
        const hw = (w0 * (1 - t * 0.8)) / 2;
        const nx = (-gy / glen) * hw;
        const ny = (gx / glen) * hw;
        if (k > 0) {
          const ta = a0 * (1 - (t - 1 / SEGMENTS)); // alpha at the previous point
          const tb = a0 * (1 - t);
          n = put(n, prevX - prevNx, prevY - prevNy, ta, -1);
          n = put(n, prevX + prevNx, prevY + prevNy, ta, 1);
          n = put(n, bx - nx, by - ny, tb, -1);
          n = put(n, bx - nx, by - ny, tb, -1);
          n = put(n, prevX + prevNx, prevY + prevNy, ta, 1);
          n = put(n, bx + nx, by + ny, tb, 1);
        }
        prevX = bx;
        prevY = by;
        prevNx = nx;
        prevNy = ny;
      }
    }
    return n / 4;
  }
  function put(n, x, y, a, across) {
    verts[n] = x;
    verts[n + 1] = y;
    verts[n + 2] = a;
    verts[n + 3] = across;
    return n + 4;
  }

  function drawFurGL(count, S, cx, cy, R) {
    gl.viewport(0, 0, furCanvas.width, furCanvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Body glow + aura
    gl.useProgram(glowProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(glowLoc.p);
    gl.vertexAttribPointer(glowLoc.p, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(glowLoc.c, (cx / S) * 2 - 1, 1 - (cy / S) * 2);
    gl.uniform1f(glowLoc.r, (R / S) * 2);
    gl.uniform1f(glowLoc.b, Math.min(1, m.bright));
    gl.uniform1f(glowLoc.aura, 0.16 * m.bright + puff * 0.06);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(glowLoc.p);

    // Fur
    gl.useProgram(furProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, furBuf);
    gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, count * 4), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(furLoc.pos);
    gl.vertexAttribPointer(furLoc.pos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(furLoc.aw);
    gl.vertexAttribPointer(furLoc.aw, 2, gl.FLOAT, false, 16, 8);
    gl.uniform2f(furLoc.res, S, S);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disableVertexAttribArray(furLoc.pos);
    gl.disableVertexAttribArray(furLoc.aw);
  }

  /** Fallback without WebGL: fewer strands as plain strokes. */
  function drawFur2D(count, S, cx, cy, R) {
    const c = fur2d;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, S, S);
    const body = c.createRadialGradient(cx, cy, 0, cx, cy, R * 1.6);
    body.addColorStop(0, `rgba(255,255,255,${0.95 * m.bright})`);
    body.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = body;
    c.fillRect(0, 0, S, S);
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(255,255,255,${0.16 * m.bright})`;
    c.lineWidth = S * 0.006;
    c.beginPath();
    const per = 6 * SEGMENTS; // vertices per strand
    for (let v = 0; v < count; v += per) {
      c.moveTo(verts[v * 4], verts[v * 4 + 1]);
      const last = (v + per - 1) * 4;
      c.lineTo(verts[last], verts[last + 1]);
    }
    c.stroke();
    c.globalCompositeOperation = 'source-over';
  }

  function drawFace(now, dt, S, cx, cy) {
    const ctx = face;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);

    // Twinkles caught in the fur, and the happy burst
    for (let i = 0; i < twinkles.length; i += 3) {
      const a = 0.5 + 0.5 * Math.sin(now / 420 + twinkles[i + 2]);
      const g = S * 0.02 * a;
      ctx.globalAlpha = a * 0.8 * Math.min(1, m.bright);
      ctx.drawImage(glowSprite, twinkles[i] - g, twinkles[i + 1] - g, g * 2, g * 2);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.r += p.v * dt;
      p.life -= dt * 1.1;
      if (p.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      const g = S * 0.03 * p.life;
      ctx.globalAlpha = p.life;
      ctx.drawImage(glowSprite, cx + Math.cos(p.a) * p.r * S - g, cy + Math.sin(p.a) * p.r * S - g, g * 2, g * 2);
    }
    ctx.globalAlpha = 1;

    const ink = 'rgba(8,8,10,0.92)';
    // Head tilt (dizzy wobbles), applied to the whole face.
    const tilt = m.tilt + (mood === 'dizzy' ? Math.sin(now / 180) * 0.16 : 0);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.translate(-cx, -cy);

    const ex = gaze.x * S * 0.05;
    const ey = gaze.y * S * 0.035 - S * 0.015;
    const sep = S * 0.07;
    const ew = S * 0.05 * m.eye;
    const open = (1 - blink * 0.92) * (1 - m.droop * 0.4) * (1 - m.lid * 0.85);
    const eh = S * 0.066 * m.eye * open;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const x = cx + side * sep + ex;
      const y = cy + ey;
      // brows: raised, worried (inner ends up) and quizzical (one higher)
      const by = y - S * 0.066 * Math.max(0.75, m.eye) - m.browY * S * 0.026 - (side === 1 ? m.asym * S * 0.022 : 0);
      const inner = m.browTilt * S * 0.014;
      ctx.strokeStyle = ink;
      ctx.lineWidth = S * 0.0095;
      ctx.beginPath();
      ctx.moveTo(x - side * ew * 0.6, by + S * 0.004 + inner * 0.2); // outer end
      ctx.quadraticCurveTo(x, by - S * 0.014, x + side * ew * 0.55, by + S * 0.002 - inner); // inner end
      ctx.stroke();

      if (mood === 'dizzy') {
        // spiral eyes
        ctx.lineWidth = S * 0.009;
        ctx.beginPath();
        for (let a = 0; a < TAU * 2.2; a += 0.3) {
          const rr = (a / (TAU * 2.2)) * ew * 0.62;
          const aa = a + side * now / 140;
          const px = x + Math.cos(aa) * rr;
          const py = y + Math.sin(aa) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        continue;
      }
      if (happy > 0.5) {
        ctx.lineWidth = S * 0.016;
        ctx.beginPath();
        ctx.moveTo(x - ew * 0.6, y + ew * 0.15);
        ctx.quadraticCurveTo(x, y - ew * 0.8, x + ew * 0.6, y + ew * 0.15);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(x, y, ew / 2, Math.max(eh / 2, S * 0.004), 0, 0, TAU);
      ctx.fill();
      if (m.lid > 0.15 && eh > S * 0.008) {
        // heavy lid: a flat top edge across the eye
        ctx.strokeStyle = ink;
        ctx.lineWidth = S * 0.01;
        ctx.beginPath();
        ctx.moveTo(x - ew * 0.62, y - eh * 0.35);
        ctx.lineTo(x + ew * 0.62, y - eh * 0.35);
        ctx.stroke();
      }
      if (eh > ew * 0.5) {
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(x + ew * 0.16 + gaze.x * ew * 0.08, y - eh * 0.2, ew * (m.o > 0.5 ? 0.12 : 0.16), 0, TAU);
        ctx.fill();
      }
    }
    // Cheeks: two soft grey blushes when happy or shy
    const blush = Math.max(happy, mood === 'shy' ? 1 : 0);
    if (blush > 0.05) {
      for (const side of [-1, 1]) {
        const g = ctx.createRadialGradient(cx + side * sep * 1.55 + ex, cy + ey + S * 0.04, 0, cx + side * sep * 1.55 + ex, cy + ey + S * 0.04, S * 0.035);
        g.addColorStop(0, `rgba(120,120,130,${0.45 * blush})`);
        g.addColorStop(1, 'rgba(120,120,130,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - S * 0.3, cy - S * 0.2, S * 0.6, S * 0.4);
      }
    }
    // Mouth
    const mx = cx + ex * 0.7;
    const my = cy + ey + S * 0.062;
    ctx.fillStyle = ctx.strokeStyle = 'rgba(8,8,10,0.85)';
    if (m.o > 0.4) {
      ctx.beginPath();
      ctx.ellipse(mx, my + S * 0.006, S * 0.014 * m.o, S * 0.019 * m.o, 0, 0, TAU);
      ctx.fill();
    } else if (mood === 'dizzy') {
      ctx.lineWidth = S * 0.009;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const px = mx - S * 0.026 + t * S * 0.052;
        const py = my + Math.sin(t * TAU * 1.5 + now / 120) * S * 0.006;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (talk > 0.08 && happy < 0.5) {
      ctx.beginPath();
      ctx.ellipse(mx, my, S * 0.015, S * 0.004 + talk * S * 0.015, 0, 0, TAU);
      ctx.fill();
    } else if (happy > 0.3) {
      ctx.lineWidth = S * 0.011;
      ctx.beginPath();
      ctx.moveTo(mx - S * 0.022, my - S * 0.004);
      ctx.quadraticCurveTo(mx, my + S * 0.022 * happy, mx + S * 0.022, my - S * 0.004);
      ctx.stroke();
    } else if (m.browTilt < -0.6) {
      // gritted teeth
      const w = S * 0.05;
      const h = S * 0.02;
      ctx.beginPath();
      ctx.roundRect(mx - w / 2, my - h / 2, w, h, h / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = S * 0.004;
      ctx.beginPath();
      ctx.moveTo(mx - w * 0.38, my);
      ctx.lineTo(mx + w * 0.38, my);
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(mx + i * w * 0.2, my - h * 0.38);
        ctx.lineTo(mx + i * w * 0.2, my + h * 0.38);
      }
      ctx.stroke();
    } else if (m.droop > 0.4 || m.browTilt > 0.5) {
      ctx.lineWidth = S * 0.009;
      ctx.beginPath();
      ctx.moveTo(mx - S * 0.016, my + S * 0.006);
      ctx.quadraticCurveTo(mx, my - S * 0.008, mx + S * 0.016, my + S * 0.006);
      ctx.stroke();
    } else if (mood === 'sleepy') {
      ctx.beginPath();
      ctx.ellipse(mx, my, S * 0.008, S * 0.006 + Math.sin(now / 900) * S * 0.003, 0, 0, TAU);
      ctx.fill();
    } else if (mood === 'curious' || mood === 'thinking') {
      ctx.lineWidth = S * 0.009;
      ctx.beginPath();
      ctx.moveTo(mx - S * 0.012, my);
      ctx.lineTo(mx + S * 0.01, my - S * 0.004);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- loop -----------------------------------------------------------------------------
  let raf = 0;
  let last = performance.now();
  let running = false;
  const loop = (now) => {
    render(now, Math.min(0.05, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(loop);
  };
  function start() {
    if (running) return;
    if (reduced) {
      Object.assign(m, MOODS[mood]);
      render(performance.now(), 0.016);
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
    if (!running) render(performance.now(), 0.016);
  });
  ro.observe(host);
  resize();
  render(performance.now(), 0.016);

  /**
   * Draw Halo in a mood, fully settled, and return it as a square 2D canvas (used for the
   * sticker pack). Captured in the same task as the draw, so the WebGL buffer is intact.
   */
  function snapshot(forMood = 'idle', out = 512) {
    const wasRunning = running;
    stop();
    clearTimeout(returnTimer);
    mood = MOODS[forMood] ? forMood : 'idle';
    Object.assign(m, MOODS[mood]);
    happy = mood === 'happy' ? 1 : 0;
    gaze.x = gaze.y = gaze.tx = gaze.ty = 0;
    sparks.length = 0;
    let t = performance.now();
    for (let i = 0; i < 45; i++) {
      t += 16;
      nextBlink = t + 1e9;
      blinkAt = -1e9;
      pointerSeen = t;
      wanderAt = t + 1e9;
      if (mood === 'speaking') talk = 0.8;
      if (mood === 'happy' && i === 30) celebrate();
      render(t, 0.016);
    }
    const c = document.createElement('canvas');
    c.width = c.height = out;
    const g = c.getContext('2d');
    g.drawImage(furCanvas, 0, 0, out, out);
    g.drawImage(faceCanvas, 0, 0, out, out);
    if (wasRunning) start();
    return c;
  }

  return {
    setState,
    pulse,
    speak,
    snapshot,
    on(name, fn) {
      (listeners[name] ||= []).push(fn);
    },
    start,
    stop,
    get state() {
      return mood;
    },
    destroy() {
      stop();
      ro.disconnect();
      clearTimeout(returnTimer);
      window.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      furCanvas.remove();
      faceCanvas.remove();
    },
  };
}
