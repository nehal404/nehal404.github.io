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

import { currentMoment } from './haloMoments.js';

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
  bored: { ...BASE, len: 0.98, bright: 0.78, eye: 0.95, lid: 0.5, browY: -0.15, tilt: 0.1 },
};

// ---- hands -----------------------------------------------------------------------------
// Two little stick arms. Every pose gives each hand a target (in units of the canvas size,
// from the body's centre), an optional fast jiggle on top, how closed the fingers are, and
// what the hand does to the fur: 'comb' strokes it, 'pull' grabs and stretches it,
// 'touch' just pushes it aside.
const SHOULDER = { x: 0.13, y: 0.06 };
const ARM = 0.34; // arm length: shorter reach bends the elbow, longer stretches the arm
const rest = (side, now) => ({ x: side * 0.31, y: 0.27 + Math.sin(now / 1100 + side) * 0.008, rest: true });
function handPose(mood, gesture, side, now, variant) {
  const R = side === 1; // right hand (the visitor's right)
  if (gesture === 'wave') {
    if (!R) return rest(side, now);
    return { x: 0.31, y: -0.2, jx: Math.sin(now / 105) * 0.04, grip: -0.2 };
  }
  if (gesture === 'chalk' || gesture === 'chalk-left') {
    // holds a stick of chalk out to one side, writing; the other hand rests on its hip
    const H = gesture === 'chalk' ? 1 : -1;
    if (side !== H) return { x: -H * 0.2, y: 0.17, grip: 0.8, low: true };
    return { x: H * 0.36, y: 0.12, jx: Math.sin(now / 37) * 0.006, jy: Math.cos(now / 29) * 0.005, grip: 0.95, dir: [H * 0.6, 0.8], bend: 0.5 };
  }
  if (gesture === 'wipe') {
    // both hands out front, scrubbing
    return { x: side * 0.33, y: -0.02 + Math.sin(now / 80 + side) * 0.03, jx: Math.sin(now / 60 + side) * 0.03, grip: -0.3 };
  }
  if (gesture === 'point') {
    // the left hand points out to the left, at whatever Halo is talking about
    if (R) return rest(side, now);
    return { x: -0.34, y: 0.02 + Math.sin(now / 300) * 0.012, grip: 0.7, point: true, dir: [-1, 0.12], bend: 0.4 };
  }
  if (gesture === 'point-right') {
    // the same, mirrored: the right hand points out to the right
    if (!R) return rest(side, now);
    return { x: 0.34, y: 0.02 + Math.sin(now / 300) * 0.012, grip: 0.7, point: true, dir: [1, 0.12], bend: 0.4 };
  }
  if (gesture === 'point-down') {
    if (!R) return rest(side, now);
    return { x: 0.24, y: 0.3 + Math.sin(now / 240) * 0.022, grip: 0.7, point: true, dir: [0.05, 1], bend: 0.4 };
  }
  switch (mood) {
    case 'thinking':
      // scratches its head, the other hand on its hip
      if (R) return { x: 0.09, y: -0.235, jx: Math.sin(now / 55) * 0.013, jy: Math.cos(now / 55) * 0.006, grip: 0.35, wiggle: 1, mode: 'touch' };
      return { x: -0.2, y: 0.17, grip: 0.8, low: true };
    case 'curious':
      // a finger on its chin (or on its lips), tapping
      if (R) {
        const tap = Math.max(0, Math.sin(now / 170)) * 0.01;
        return variant < 0.5
          ? { x: 0.05, y: 0.115 - tap, grip: 0.7, point: true, dir: [-0.35, -1], bend: 0.25 }
          : { x: 0.035, y: 0.075 - tap * 0.5, grip: 0.7, point: true, dir: [-0.5, -1], bend: 0.25 };
      }
      return { x: -0.2, y: 0.17, grip: 0.8, low: true };
    case 'bored': {
      // combs its fur, over and over
      if (!R) return { x: -0.24, y: 0.26, grip: 0.2, low: true };
      const p = (now % 1900) / 1900;
      if (p < 0.65) {
        const t = p / 0.65;
        const e = t * t * (3 - 2 * t);
        return { x: 0.05 + e * 0.2, y: -0.22 + e * 0.05 - Math.sin(e * Math.PI) * 0.04, grip: 0.1, mode: 'comb', dir: [0.2, 1] };
      }
      const t = (p - 0.65) / 0.35;
      return { x: 0.25 - t * 0.2, y: -0.17 - t * 0.05 - Math.sin(t * Math.PI) * 0.08, grip: 0.1, dir: [0.2, 1] };
    }
    case 'angry': {
      // grabs its own fur and yanks it out at both sides
      const yank = Math.max(0, Math.sin(now / 150 + (R ? 0 : 1.6))) ** 3;
      return { x: side * (0.27 + yank * 0.11), y: -0.06 + yank * 0.03, grip: 1, mode: 'pull' };
    }
    case 'happy':
      // both hands up, waving
      return { x: side * 0.3, y: -0.19, jx: Math.sin(now / 115 + (R ? 0 : Math.PI)) * 0.03, jy: Math.cos(now / 115) * 0.012, grip: -0.2 };
    case 'surprised':
      return { x: side * 0.15, y: 0.025, grip: -0.4 };
    case 'shy':
      // fingertips together under its mouth, fidgeting
      return { x: side * 0.03, y: 0.15, jx: Math.sin(now / 260) * 0.006 * side, grip: 0.5, point: true };
    case 'sleepy':
      // rubs an eye
      if (R) return { x: 0.075, y: -0.015, jx: Math.cos(now / 190) * 0.011, jy: Math.sin(now / 190) * 0.008, grip: 0.6 };
      return { x: -0.23, y: 0.28, grip: 0.2, low: true };
    case 'dizzy':
      return { x: side * 0.28 + Math.cos(now / 150 + side) * 0.05, y: Math.sin(now / 150 + side) * 0.09, grip: -0.2 };
    case 'error':
      // facepalm
      if (R) return { x: 0.07, y: -0.02, grip: 0.1 };
      return { x: -0.23, y: 0.28, grip: 0.2, low: true };
    case 'listening':
      // a hand by its "ear"
      if (R) return { x: 0.23, y: -0.05, grip: 0.2 };
      return rest(side, now);
    case 'speaking':
      return { x: side * 0.27, y: 0.1 + Math.sin(now / (R ? 230 : 270) + side) * 0.04, grip: 0.1 };
    default:
      return rest(side, now);
  }
}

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
uniform vec2 c; uniform float r; uniform float b; uniform float aura; uniform vec3 tint;
void main(){
  float d = length(v - c) / r;
  float body = b * 0.8 * smoothstep(1.5, 0.0, d);
  float halo = aura * smoothstep(3.0, 0.8, d);
  float a = clamp(body + halo, 0., 1.);
  gl_FragColor = vec4(tint * a, a);
}`;
const FUR_VS = `attribute vec2 pos; attribute vec2 aw; uniform vec2 res; varying vec2 vaw;
void main(){ vaw = aw; vec2 z = pos / res * 2. - 1.; gl_Position = vec4(z.x, -z.y, 0., 1.); }`;
const FUR_FS = `precision mediump float; varying vec2 vaw; uniform vec3 tint;
void main(){ float soft = 1. - vaw.y * vaw.y; float a = vaw.x * soft; gl_FragColor = vec4(tint * a, a); }`;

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

// A "look" reshapes the creature itself (used for the visitor's personality twin):
//   len/bright: fur length and glow   curl: how much strands curl   tidy: 0 messy → 1 combed
//   frizz: restless jitter   swirl: a constant gentle vortex   tint: fur colour (rgb 0..1)
//   size: body size   eye: eye size   lid: sleepy lids   brow: -1 determined … 1 soft/worried
//   blush: rosy cheeks   smile: resting smile   acc: a signature accessory
//   ('star' antenna, 'glasses', 'orbit' of sparks, 'heart', 'leaf')
//   hair: 'bows' (two hair bows) | 'braid' | 'mohawk' | 'bun' | 'fringe' | 'cowlick'
//   eyes: 'round' | 'sparkle' | 'glossy' | 'sharp' | 'lashes'
const LOOK = { len: 1, bright: 1, curl: 1, tidy: 0, frizz: 0, swirl: 0, tint: [1, 1, 1], size: 1, eye: 1, lid: 0, brow: 0, blush: 0, smile: 0, acc: null, hair: null, eyes: 'round' };

export function createHaloAvatar(host, { strands = 1300, moment = currentMoment(), look: look0 = null } = {}) {
  let look = { ...LOOK, ...(look0 || {}) };
  const furCanvas = document.createElement('canvas');
  const faceCanvas = document.createElement('canvas');
  const armCanvas = document.createElement('canvas'); // under the fur
  host.append(armCanvas, furCanvas, faceCanvas);
  const face = faceCanvas.getContext('2d');
  const arms = armCanvas.getContext('2d');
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
      tint: gl.getUniformLocation(furProg, 'tint'),
    };
    glowLoc = {
      p: gl.getAttribLocation(glowProg, 'p'),
      c: gl.getUniformLocation(glowProg, 'c'),
      r: gl.getUniformLocation(glowProg, 'r'),
      b: gl.getUniformLocation(glowProg, 'b'),
      aura: gl.getUniformLocation(glowProg, 'aura'),
      tint: gl.getUniformLocation(glowProg, 'tint'),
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
  let lookUntil = 0; // a look() wins over the pointer until then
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
  let moodSince = performance.now();
  let variant = 0.3; // picks between two takes of some poses
  let gesture = null;
  let gestureUntil = 0;
  // hand state: position/velocity in units of the size, from the centre
  const hands = [-1, 1].map((side) => ({ side, x: side * 0.27, y: 0.22, vx: 0, vy: 0, grip: 0, jx: 0, jy: 0, pose: {} }));
  const handsW = hands.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, mode: null }));
  // Dust: settles on Halo while nobody plays with it; blow it off (or shake the cursor over
  // it, or pet it) and it sneezes.
  let dust = 0;
  let dustyTold = false;
  const specks = Array.from({ length: 70 }, () => {
    const a = -Math.PI * (0.06 + rand() * 0.88); // the upper half, where dust lands
    const r = 0.1 + rand() * 0.2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.95, s: 0.004 + rand() * 0.006, at: rand() };
  }).filter((p) => !(Math.abs(p.x) < 0.11 && p.y > -0.12)); // keep the face clear
  const flying = []; // dust blown off: { x, y, vx, vy, s, life }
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
    for (const cv of [armCanvas, furCanvas, faceCanvas]) {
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
    if (next !== mood) {
      moodSince = performance.now();
      variant = Math.random();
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
    const now = performance.now();
    if (now >= lookUntil) {
      gaze.tx = (dx / d) * k;
      gaze.ty = (dy / d) * k;
    }
    pointerSeen = now;
    if (mood === 'bored') setState('idle');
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
          if (dust > 0.15) blow();
          else emit('shake');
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

    if (now - pointerSeen > 2500 && now > wanderAt && now >= lookUntil) {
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
        if (dust > 0.15) blow();
        else if (!sneezing && now - lastSneeze > 2500) emit('pet');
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
    const R = S * 0.17 * look.size * (1 + breathe);
    const L = S * 0.17 * m.len * look.len * look.size * (1 + puff * 0.18);
    // Left alone long enough, Halo gets bored and starts combing its fur.
    if (mood === 'idle' && !gesture && now - pointerSeen > 15000 && now - moodSince > 10000 && !reduced) {
      setState('bored');
      emit('bored');
    }
    if (now - pointerSeen > 25000 && !reduced) {
      dust = Math.min(1, dust + dt / 70);
      if (dust > 0.5 && !dustyTold) {
        dustyTold = true;
        emit('dusty');
      }
    }
    updateHands(now, dt, S, cx, cy);
    const count = simulateFur(now, dt, S, cx, cy, R, L);

    if (gl) drawFurGL(count, S, cx, cy, R);
    else drawFur2D(count, S, cx, cy, R);
    drawFace(now, dt, S, cx, cy);
    drawDust(now, dt, S, cx, cy);
    drawHands(now, S, cx, cy);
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
    const boost = Math.min(1.4, m.bright * look.bright * (1 + puff * 0.35)) * (1 - dust * 0.35);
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
      const curl = f.curl * look.curl;
      const ox = dx * Math.cos(curl) - dy * Math.sin(curl);
      const oy = dx * Math.sin(curl) + dy * Math.cos(curl);
      const len = L * (1 + (f.len - 1) * (1 - look.tidy * 0.8)) * facing;
      const tx0 = rx + ox * len;
      const ty0 = ry + oy * len;

      let fx = Math.sin(now / 1300 + f.phase) * breeze;
      let fy = Math.cos(now / 1700 + f.phase * 1.3) * breeze * 0.7;
      const swirl = m.swirl + look.swirl;
      if (swirl > 0.01) {
        fx += -oy * swirl * S * 0.05;
        fy += ox * swirl * S * 0.05;
      }
      if (look.frizz > 0.01) {
        fx += Math.sin(now / 33 + f.phase * 9) * look.frizz * S * 0.01;
        fy += Math.cos(now / 41 + f.phase * 7) * look.frizz * S * 0.01;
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
      for (let h = 0; h < 2; h++) {
        const hw = handsW[h];
        if (!hw.mode) continue;
        const hx = tx0 - hw.x;
        const hy = ty0 - hw.y;
        const hd = Math.hypot(hx, hy);
        const hr = S * (hw.mode === 'pull' ? 0.15 : 0.1);
        if (hd > hr) continue;
        const k = (1 - hd / hr) ** 2;
        if (hw.mode === 'pull') {
          // grabbed: the tip is dragged to the fist, so the fur stretches out after it
          fx -= hx * k * 1.5;
          fy -= hy * k * 1.5;
        } else if (hw.mode === 'comb') {
          // stroked along with the hand, and smoothed down a little
          fx += hw.vx * k * S * 0.07 - ox * k * S * 0.03;
          fy += hw.vy * k * S * 0.07 - oy * k * S * 0.03;
        } else {
          fx += (hx / (hd || 1)) * k * S * 0.05;
          fy += (hy / (hd || 1)) * k * S * 0.05;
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
      const side = f.bend * (1 - look.tidy * 0.75) * len * 0.45;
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
    gl.uniform3fv(glowLoc.tint, look.tint);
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
    gl.uniform3fv(furLoc.tint, look.tint);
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

  /** Springs each hand toward its pose; works out where it is on the canvas. */
  function updateHands(now, dt, S, cx, cy) {
    if (gesture && now > gestureUntil) gesture = null;
    const tilt = m.tilt;
    for (let i = 0; i < 2; i++) {
      const h = hands[i];
      let p = handPose(mood, gesture, h.side, now, variant);
      if (moment === 'ramadan' && h.side === -1 && (p.rest || p.low)) p = { x: -0.29, y: 0.09 + Math.sin(now / 900) * 0.01, grip: 0.9, lantern: true };
      h.pose = p;
      // poses near the face follow the head's tilt
      const near = Math.hypot(p.x, p.y) < 0.2;
      const tx = near ? p.x * Math.cos(tilt) - p.y * Math.sin(tilt) : p.x;
      const ty = near ? p.x * Math.sin(tilt) + p.y * Math.cos(tilt) : p.y;
      if (reduced || dt === 0) {
        h.x = tx;
        h.y = ty;
        h.vx = h.vy = 0;
      } else {
        const d = Math.min(dt, 0.05);
        h.vx += ((tx - h.x) * 110 - h.vx * 15) * d;
        h.vy += ((ty - h.y) * 110 - h.vy * 15) * d;
        h.x += h.vx * d;
        h.y += h.vy * d;
      }
      h.jx += ((reduced ? 0 : p.jx || 0) - h.jx) * Math.min(1, dt * 20);
      h.jy += ((reduced ? 0 : p.jy || 0) - h.jy) * Math.min(1, dt * 20);
      h.grip += ((p.grip ?? 0) - h.grip) * Math.min(1, dt * 10);
      const w = handsW[i];
      const nx = cx + (h.x + h.jx) * S;
      const ny = cy + (h.y + h.jy) * S;
      const fresh = w.x === 0 && w.y === 0;
      w.vx = dt > 0 && !fresh ? (nx - w.x) / S / dt : 0;
      w.vy = dt > 0 && !fresh ? (ny - w.y) / S / dt : 0;
      w.x = nx;
      w.y = ny;
      w.mode = p.mode || null;
    }
  }

  /** Stick arms with three-fingered hands: a white line with a dark edge.
   *  The arms are drawn on a canvas *under* the fur, so they grow out of it at the sides
   *  and the fur glows over their roots. A hand that touches the face or head is drawn a
   *  second time on top, so its fingers stay visible over the fur. */
  function drawHands(now, S, cx, cy) {
    arms.setTransform(dpr, 0, 0, dpr, 0, 0);
    arms.clearRect(0, 0, S, S);
    const core = S * 0.011;
    const edge = core + S * 0.009;
    for (const ctx of [arms, face]) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    for (let i = 0; i < 2; i++) {
      const h = hands[i];
      const p = h.pose;
      const sx = cx + h.side * SHOULDER.x * S;
      const sy = cy + SHOULDER.y * S;
      const hx = handsW[i].x;
      const hy = handsW[i].y;
      // rubber-hose elbow: bend outwards by however much the arm is longer than the reach
      const dx = hx - sx;
      const dy = hy - sy;
      const dist = Math.hypot(dx, dy) || 1;
      const slack = Math.sqrt(Math.max(0, (ARM * S) ** 2 - dist * dist)) * 0.55 * (p.bend ?? 1);
      let nx = -dy / dist;
      let ny = dx / dist;
      if (nx * h.side < 0 || (Math.abs(nx) < 0.2 && ny < 0)) {
        nx = -nx;
        ny = -ny;
      }
      const ex = (sx + hx) / 2 + nx * slack;
      const ey = (sy + hy) / 2 + ny * slack;
      // direction the hand points: along the forearm
      let ux = p.dir ? p.dir[0] : hx - ex;
      let uy = p.dir ? p.dir[1] : hy - ey;
      const ul = Math.hypot(ux, uy) || 1;
      ux /= ul;
      uy /= ul;
      const grip = h.grip;
      const fl = S * 0.022 * (1 - Math.max(0, grip) * 0.55) * (1 - Math.min(0, grip) * 0.25);
      const spread = 0.62 * (1 - Math.max(0, grip) * 0.5) * (1 - Math.min(0, grip) * 0.5);
      const wig = p.wiggle ? Math.sin(now / 45) * 0.35 : 0;
      const fingers = p.point ? [[0, 1.35], [-0.9, 0.35], [0.9, 0.35]] : [[-spread, 1], [0, 1.08], [spread, 1]];
      const onBody = Math.hypot(hx - cx, hy - cy) < S * 0.27;
      for (const ctx of onBody ? [arms, face] : [arms]) {
        const top = ctx === face;
        for (const pass of [0, 1]) {
          ctx.strokeStyle = pass ? 'rgba(255,255,255,0.97)' : 'rgba(8,8,10,0.9)';
          ctx.fillStyle = ctx.strokeStyle;
          ctx.lineWidth = pass ? core : edge;
          ctx.beginPath();
          if (!top) {
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(ex, ey, hx, hy);
          } else {
            // just the wrist and hand on top of the fur
            const t = 0.82;
            const u = 1 - t;
            ctx.moveTo(u * u * sx + 2 * u * t * ex + t * t * hx, u * u * sy + 2 * u * t * ey + t * t * hy);
            ctx.lineTo(hx, hy);
          }
          for (const [a0, k] of fingers) {
            const a = a0 + (a0 ? wig * Math.sign(a0) : wig * 0.5);
            const fx = ux * Math.cos(a) - uy * Math.sin(a);
            const fy = ux * Math.sin(a) + uy * Math.cos(a);
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + fx * fl * k, hy + fy * fl * k);
          }
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(hx, hy, (pass ? S * 0.011 : S * 0.011 + (edge - core) / 2) * (1 + Math.max(0, grip) * 0.25), 0, TAU);
          ctx.fill();
        }
      }
      if (p.lantern) drawLantern(face, now, S, hx, hy);
    }
    arms.restore();
    face.restore();
  }

  // ---- seasons and moments ----------------------------------------------------------------
  function drawLantern(ctx, now, S, hx, hy) {
    // a fanous hanging from Halo's hand, glowing warm
    const top = hy + S * 0.012;
    const by = hy + S * 0.09;
    const w = S * 0.07;
    const h = S * 0.105;
    const flick = 0.85 + Math.sin(now / 90) * 0.06 + Math.sin(now / 37) * 0.04;
    const g = ctx.createRadialGradient(hx, by, 0, hx, by, S * 0.16);
    g.addColorStop(0, `rgba(255,205,110,${0.75 * flick})`);
    g.addColorStop(0.4, `rgba(255,190,90,${0.25 * flick})`);
    g.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(hx - S * 0.16, by - S * 0.16, S * 0.32, S * 0.32);
    ctx.strokeStyle = 'rgba(70,50,20,0.95)';
    ctx.lineWidth = S * 0.005;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx, top);
    ctx.stroke();
    // cap
    ctx.fillStyle = '#b8862e';
    ctx.beginPath();
    ctx.moveTo(hx, top);
    ctx.lineTo(hx + w * 0.55, top + h * 0.22);
    ctx.lineTo(hx - w * 0.55, top + h * 0.22);
    ctx.closePath();
    ctx.fill();
    // glass body
    const y0 = top + h * 0.22;
    const y1 = top + h * 0.82;
    ctx.fillStyle = `rgba(255,214,130,${0.95 * flick})`;
    ctx.beginPath();
    ctx.moveTo(hx - w * 0.5, y0);
    ctx.lineTo(hx + w * 0.5, y0);
    ctx.lineTo(hx + w * 0.38, y1);
    ctx.lineTo(hx - w * 0.38, y1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8a6420';
    ctx.lineWidth = S * 0.004;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx, y0);
    ctx.lineTo(hx, y1);
    ctx.stroke();
    // bottom
    ctx.fillStyle = '#b8862e';
    ctx.beginPath();
    ctx.moveTo(hx - w * 0.38, y1);
    ctx.lineTo(hx + w * 0.38, y1);
    ctx.lineTo(hx, top + h);
    ctx.closePath();
    ctx.fill();
  }

  /** What Halo wears on its head and body today. Drawn with the face, so it tilts too. */
  /** The personality twin's hairstyle (look.hair), in its own light colour with an ink edge. */
  function drawHair(ctx, now, S, cx, cy, ex) {
    const z = look.size;
    const [r, g, b] = look.tint.map((c) => Math.round(170 + c * 85));
    const hairFill = `rgb(${r},${g},${b})`;
    const ink = 'rgba(8,8,10,0.85)';
    const sway = Math.sin(now / 900) * 0.05;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const shape = (draw, fill = hairFill) => {
      ctx.beginPath();
      draw();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = S * 0.006;
      ctx.stroke();
    };
    if (look.hair === 'bows') {
      // two hair bows (توكتين), one on each side of the head
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * S * 0.15 * z, cy - S * 0.19 * z);
        ctx.rotate(side * (0.45 + sway));
        const w = S * 0.05;
        for (const k of [-1, 1]) {
          shape(() => {
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(k * w * 0.6, -w * 0.9, k * w * 1.5, -w * 0.5, k * w * 1.2, 0);
            ctx.bezierCurveTo(k * w * 1.5, w * 0.5, k * w * 0.6, w * 0.9, 0, 0);
          }, 'rgb(245,120,155)');
        }
        shape(() => ctx.ellipse(0, 0, w * 0.28, w * 0.34, 0, 0, TAU), 'rgb(220,80,120)');
        ctx.restore();
      }
    } else if (look.hair === 'braid') {
      // one long braid falling over the right shoulder
      const p0 = [cx + S * 0.13 * z, cy - S * 0.17 * z];
      const p1 = [cx + S * (0.34 + sway * 0.3) * z, cy - S * 0.05 * z];
      const p2 = [cx + S * 0.29 * z, cy + S * 0.25 * z];
      const at = (t) => [
        (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
        (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
      ];
      for (let i = 0; i < 7; i++) {
        const t = 0.08 + i * 0.12;
        const [x, y] = at(t);
        const [x2, y2] = at(t + 0.05);
        const a = Math.atan2(y2 - y, x2 - x);
        const off = (i % 2 ? 1 : -1) * S * 0.008;
        shape(() => ctx.ellipse(x + Math.cos(a + Math.PI / 2) * off, y + Math.sin(a + Math.PI / 2) * off, S * 0.03 * z, S * 0.02 * z, a + (i % 2 ? 0.5 : -0.5), 0, TAU));
      }
      const [tx, ty] = at(0.94);
      shape(() => ctx.ellipse(tx, ty, S * 0.016, S * 0.01, 0.3, 0, TAU), 'rgb(245,120,155)');
      ctx.strokeStyle = hairFill;
      ctx.lineWidth = S * 0.008;
      ctx.beginPath();
      for (const d of [-0.4, 0, 0.4]) {
        ctx.moveTo(tx, ty + S * 0.008);
        ctx.lineTo(tx + d * S * 0.03, ty + S * 0.045);
      }
      ctx.stroke();
    } else if (look.hair === 'mohawk') {
      // a row of bold spikes over the top
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI / 2 + i * 0.24 + sway * 0.3;
        const base = S * 0.17 * z;
        const tip = S * (0.32 - Math.abs(i) * 0.03) * z;
        shape(() => {
          ctx.moveTo(cx + Math.cos(a - 0.12) * base, cy + Math.sin(a - 0.12) * base);
          ctx.quadraticCurveTo(cx + Math.cos(a - 0.05) * tip * 0.85, cy + Math.sin(a - 0.05) * tip * 0.85, cx + Math.cos(a + 0.06) * tip, cy + Math.sin(a + 0.06) * tip);
          ctx.lineTo(cx + Math.cos(a + 0.12) * base, cy + Math.sin(a + 0.12) * base);
          ctx.closePath();
        });
      }
    } else if (look.hair === 'bun') {
      // a neat top bun with a band
      const by = cy - S * 0.27 * z;
      shape(() => ctx.arc(cx, by, S * 0.055 * z, 0, TAU));
      ctx.strokeStyle = ink;
      ctx.lineWidth = S * 0.005;
      ctx.beginPath();
      ctx.arc(cx, by, S * 0.03 * z, 0.4, 4.2);
      ctx.stroke();
      shape(() => ctx.ellipse(cx, by + S * 0.05 * z, S * 0.04 * z, S * 0.011, 0, 0, TAU), 'rgb(245,120,155)');
    } else if (look.hair === 'fringe') {
      // side-swept bangs across the forehead
      const y0 = cy - S * 0.19 * z;
      shape(() => {
        ctx.moveTo(cx - S * 0.16 * z + ex, y0 + S * 0.03);
        ctx.quadraticCurveTo(cx - S * 0.02 + ex, y0 - S * 0.06, cx + S * 0.16 * z + ex, y0 + S * 0.01);
        ctx.quadraticCurveTo(cx + S * 0.12 + ex, y0 + S * 0.07, cx + S * 0.1 + ex, y0 + S * 0.1);
        ctx.lineTo(cx + S * 0.05 + ex, y0 + S * 0.075);
        ctx.lineTo(cx + S * 0.01 + ex, y0 + S * 0.11);
        ctx.lineTo(cx - S * 0.04 + ex, y0 + S * 0.08);
        ctx.lineTo(cx - S * 0.09 + ex, y0 + S * 0.105);
        ctx.quadraticCurveTo(cx - S * 0.14 + ex, y0 + S * 0.07, cx - S * 0.16 * z + ex, y0 + S * 0.03);
      });
    } else if (look.hair === 'cowlick') {
      // one big curl sticking up
      const bx = cx + S * 0.01;
      const by = cy - S * 0.18 * z;
      const curl = () => {
        ctx.beginPath();
        ctx.moveTo(bx - S * 0.03, by + S * 0.02);
        ctx.bezierCurveTo(bx - S * 0.04, by - S * 0.1, bx + S * (0.08 + sway * 0.2), by - S * 0.14, bx + S * 0.06, by - S * 0.07);
        ctx.bezierCurveTo(bx + S * 0.04, by - S * 0.03, bx + S * 0.005, by - S * 0.06, bx + S * 0.025, by - S * 0.085);
      };
      curl();
      ctx.strokeStyle = ink;
      ctx.lineWidth = S * 0.026;
      ctx.stroke();
      curl();
      ctx.strokeStyle = hairFill;
      ctx.lineWidth = S * 0.015;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The personality twin's signature accessory (look.acc). */
  function drawPersona(ctx, now, S, cx, cy, sep, ex, ey) {
    if (look.hair) drawHair(ctx, now, S, cx, cy, ex);
    const acc = look.acc;
    if (!acc) return;
    const z = look.size;
    const [r, g, b] = look.tint.map((c) => Math.round(150 + c * 105));
    const glowAt = (x, y, rad, a = 1) => {
      ctx.globalAlpha = a;
      ctx.drawImage(glowSprite, x - rad, y - rad, rad * 2, rad * 2);
      ctx.globalAlpha = 1;
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (acc === 'star') {
      // a curly antenna with a glowing star: the imaginative one
      const bx = cx - S * 0.02;
      const by = cy - S * 0.2 * z;
      const sway = Math.sin(now / 700) * S * 0.02;
      const tx = bx + S * 0.05 + sway;
      const ty = by - S * 0.13;
      ctx.strokeStyle = 'rgba(8,8,10,0.85)';
      ctx.lineWidth = S * 0.008;
      ctx.beginPath();
      ctx.moveTo(bx, by + S * 0.03);
      ctx.bezierCurveTo(bx - S * 0.04, by - S * 0.04, bx + S * 0.08 + sway, by - S * 0.06, tx, ty);
      ctx.stroke();
      glowAt(tx, ty, S * 0.07, 0.9);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.strokeStyle = 'rgba(8,8,10,0.7)';
      ctx.lineWidth = S * 0.004;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5 + now / 1400;
        const rr = i % 2 ? S * 0.014 : S * 0.032;
        ctx.lineTo(tx + Math.cos(a) * rr, ty + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (acc === 'glasses') {
      // round glasses: the organised one
      const y = cy + ey;
      const rad = S * 0.036 * look.eye;
      ctx.strokeStyle = 'rgba(8,8,10,0.9)';
      ctx.lineWidth = S * 0.008;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * sep + ex, y, rad, 0, TAU);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx - sep + rad + ex, y - S * 0.004);
      ctx.quadraticCurveTo(cx + ex, y - S * 0.014, cx + sep - rad + ex, y - S * 0.004);
      ctx.moveTo(cx - sep - rad + ex, y - S * 0.006);
      ctx.lineTo(cx - sep - rad - S * 0.04 + ex, y - S * 0.016);
      ctx.moveTo(cx + sep + rad + ex, y - S * 0.006);
      ctx.lineTo(cx + sep + rad + S * 0.04 + ex, y - S * 0.016);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = S * 0.004;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * sep + ex, y, rad * 0.75, -2.4, -1.7);
        ctx.stroke();
      }
    } else if (acc === 'orbit') {
      // sparks orbiting the head: the outgoing one
      for (let i = 0; i < 4; i++) {
        const a = now / 900 + (i * TAU) / 4;
        const x = cx + Math.cos(a) * S * 0.33 * z;
        const y = cy - S * 0.02 + Math.sin(a) * S * 0.1 * z;
        const front = Math.sin(a) > -0.2;
        glowAt(x, y, S * (front ? 0.05 : 0.03), front ? 0.95 : 0.4);
        ctx.fillStyle = `rgba(${r},${g},${b},${front ? 1 : 0.5})`;
        ctx.beginPath();
        ctx.arc(x, y, S * (front ? 0.011 : 0.007), 0, TAU);
        ctx.fill();
      }
    } else if (acc === 'heart') {
      // a little heart floating up: the warm one
      const t = (now / 2600) % 1;
      const x = cx + S * 0.2 * z + Math.sin(t * TAU * 2) * S * 0.012;
      const y = cy - S * 0.12 * z - t * S * 0.12;
      const k = S * 0.022 * (0.7 + 0.3 * Math.sin(now / 260));
      ctx.globalAlpha = t < 0.8 ? 1 : (1 - t) * 5;
      glowAt(x, y, S * 0.06, 0.7 * ctx.globalAlpha);
      ctx.globalAlpha = t < 0.8 ? 1 : (1 - t) * 5;
      ctx.fillStyle = 'rgb(240,110,145)';
      ctx.beginPath();
      ctx.moveTo(x, y + k * 0.9);
      ctx.bezierCurveTo(x - k * 1.4, y - k * 0.1, x - k * 0.6, y - k * 1.2, x, y - k * 0.4);
      ctx.bezierCurveTo(x + k * 0.6, y - k * 1.2, x + k * 1.4, y - k * 0.1, x, y + k * 0.9);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (acc === 'leaf') {
      // a calm little sprout on top: the steady one
      const bx = cx + S * 0.01;
      const by = cy - S * 0.2 * z;
      const sway = Math.sin(now / 1500) * 0.12;
      ctx.translate(bx, by);
      ctx.rotate(sway);
      ctx.strokeStyle = 'rgba(8,8,10,0.85)';
      ctx.lineWidth = S * 0.007;
      ctx.beginPath();
      ctx.moveTo(0, S * 0.03);
      ctx.lineTo(0, -S * 0.05);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(0, -S * 0.045);
        ctx.rotate(side * 0.7);
        ctx.fillStyle = 'rgb(140,215,150)';
        ctx.strokeStyle = 'rgba(8,8,10,0.6)';
        ctx.lineWidth = S * 0.004;
        ctx.beginPath();
        ctx.ellipse(side * S * 0.026, 0, S * 0.028, S * 0.013, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawAccessory(ctx, now, S, cx, cy) {
    if (!moment || moment === 'ramadan') return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (moment === 'newyear' || moment === 'eid') {
      // party hat, cocked to one side
      const gold = moment === 'eid';
      ctx.translate(cx + S * 0.075, cy - S * 0.2);
      ctx.rotate(0.32);
      ctx.scale(1.25, 1.25);
      const w = S * 0.065;
      const h = S * 0.15;
      ctx.beginPath();
      ctx.moveTo(-w, 0);
      ctx.lineTo(0, -h);
      ctx.lineTo(w, 0);
      ctx.quadraticCurveTo(0, S * 0.02, -w, 0);
      ctx.closePath();
      ctx.fillStyle = gold ? '#d9a63a' : '#141418';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = gold ? 'rgba(255,245,220,0.9)' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = S * 0.012;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-w * 1.5, i * S * 0.04);
        ctx.lineTo(w * 1.5, i * S * 0.04 - S * 0.05);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(8,8,10,0.9)';
      ctx.lineWidth = S * 0.005;
      ctx.stroke();
      ctx.fillStyle = gold ? '#fff2cc' : '#f2c14e';
      ctx.beginPath();
      ctx.arc(0, -h, S * 0.017, 0, TAU);
      ctx.fill();
      // confetti
      ctx.rotate(-0.32);
      const colors = ['#f2c14e', '#ffffff', '#e86a5c', '#7cc6d8'];
      for (let i = 0; i < 6; i++) {
        const a = now / 900 + i * 1.05;
        const r = S * (0.1 + 0.03 * Math.sin(now / 400 + i));
        ctx.fillStyle = colors[i % 4];
        ctx.save();
        ctx.translate(Math.cos(a) * r, -S * 0.08 + Math.sin(a) * r * 0.5);
        ctx.rotate(a * 2);
        ctx.fillRect(-S * 0.006, -S * 0.003, S * 0.012, S * 0.006);
        ctx.restore();
      }
    } else if (moment === 'winter') {
      // a red scarf with a hanging end
      const y = cy + S * 0.11;
      const red = '#b3262e';
      ctx.strokeStyle = 'rgba(8,8,10,0.85)';
      ctx.fillStyle = red;
      ctx.lineWidth = S * 0.005;
      ctx.beginPath();
      ctx.moveTo(cx - S * 0.2, y - S * 0.015);
      ctx.quadraticCurveTo(cx, y + S * 0.045, cx + S * 0.2, y - S * 0.015);
      ctx.lineTo(cx + S * 0.19, y + S * 0.04);
      ctx.quadraticCurveTo(cx, y + S * 0.1, cx - S * 0.19, y + S * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const sway = Math.sin(now / 800) * S * 0.006;
      ctx.beginPath();
      ctx.moveTo(cx + S * 0.07, y + S * 0.05);
      ctx.lineTo(cx + S * 0.125, y + S * 0.045);
      ctx.lineTo(cx + S * 0.13 + sway, y + S * 0.16);
      ctx.lineTo(cx + S * 0.08 + sway, y + S * 0.165);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // stripes and fringe
      ctx.strokeStyle = 'rgba(255,240,230,0.9)';
      ctx.lineWidth = S * 0.007;
      for (const t of [0.42, 0.62]) {
        ctx.beginPath();
        ctx.moveTo(cx + S * (0.072 + t * 0.008) + sway * t, y + S * (0.05 + t * 0.11));
        ctx.lineTo(cx + S * (0.127 + t * 0.005) + sway * t, y + S * (0.045 + t * 0.11));
        ctx.stroke();
      }
      ctx.strokeStyle = red;
      ctx.lineWidth = S * 0.005;
      for (let i = 0; i < 4; i++) {
        const fx = cx + S * (0.084 + i * 0.014) + sway;
        ctx.beginPath();
        ctx.moveTo(fx, y + S * 0.163);
        ctx.lineTo(fx, y + S * 0.185);
        ctx.stroke();
      }
    } else if (moment === 'summer') {
      // sunglasses pushed up on its head
      const y = cy - S * 0.165;
      ctx.fillStyle = 'rgba(14,14,18,0.95)';
      ctx.strokeStyle = 'rgba(14,14,18,0.95)';
      ctx.lineWidth = S * 0.008;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(cx + side * S * 0.047 - S * 0.037, y - S * 0.022, S * 0.074, S * 0.046, S * 0.018);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = S * 0.004;
        ctx.beginPath();
        ctx.moveTo(cx + side * S * 0.047 - S * 0.02, y - S * 0.008);
        ctx.lineTo(cx + side * S * 0.047 - S * 0.006, y - S * 0.014);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(14,14,18,0.95)';
        ctx.lineWidth = S * 0.008;
      }
      ctx.beginPath();
      ctx.moveTo(cx - S * 0.012, y - S * 0.006);
      ctx.quadraticCurveTo(cx, y - S * 0.014, cx + S * 0.012, y - S * 0.006);
      ctx.stroke();
    } else if (moment === 'spring') {
      // a flower tucked in its fur
      const fx = cx - S * 0.12;
      const fy = cy - S * 0.19;
      ctx.translate(fx, fy);
      ctx.scale(1.5, 1.5);
      ctx.translate(-fx, -fy);
      const spin = Math.sin(now / 1400) * 0.15;
      for (let i = 0; i < 5; i++) {
        const a = spin + (i / 5) * TAU;
        ctx.fillStyle = '#f4a7c0';
        ctx.beginPath();
        ctx.ellipse(fx + Math.cos(a) * S * 0.018, fy + Math.sin(a) * S * 0.018, S * 0.016, S * 0.011, a, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(fx, fy, S * 0.011, 0, TAU);
      ctx.fill();
    } else if (moment === 'autumn') {
      // a leaf stuck in its fur
      ctx.translate(cx + S * 0.12, cy - S * 0.19);
      ctx.rotate(0.6 + Math.sin(now / 1100) * 0.12);
      ctx.scale(1.45, 1.45);
      ctx.fillStyle = '#d9822b';
      ctx.beginPath();
      ctx.moveTo(0, -S * 0.04);
      ctx.quadraticCurveTo(S * 0.03, -S * 0.01, 0, S * 0.035);
      ctx.quadraticCurveTo(-S * 0.03, -S * 0.01, 0, -S * 0.04);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,45,10,0.9)';
      ctx.lineWidth = S * 0.004;
      ctx.beginPath();
      ctx.moveTo(0, -S * 0.035);
      ctx.lineTo(0, S * 0.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Dust settled on the fur, and dust flying off after a sneeze. */
  function drawDust(now, dt, S, cx, cy) {
    const ctx = face;
    if (dust > 0.02) {
      ctx.fillStyle = 'rgba(64,58,52,0.85)';
      for (const p of specks) {
        if (p.at > dust) continue;
        ctx.globalAlpha = Math.min(1, (dust - p.at) * 6);
        ctx.beginPath();
        ctx.arc(cx + p.x * S, cy + p.y * S, p.s * S, 0, TAU);
        ctx.fill();
      }
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const p = flying[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.6 * dt;
      p.life -= dt * 0.9;
      if (p.life <= 0) {
        flying.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = 'rgba(120,112,104,0.9)';
      ctx.beginPath();
      ctx.arc(cx + p.x * S, cy + p.y * S, p.s * S, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Blows the dust off: a little sneeze, and the dust flies away. */
  let sneezing = false;
  let lastSneeze = -Infinity;
  function blow() {
    if (sneezing) return;
    sneezing = true;
    setState('surprised', { holdMs: 700 });
    setTimeout(() => {
      for (const p of specks) {
        if (p.at > dust) continue;
        const d = Math.hypot(p.x, p.y) || 1;
        flying.push({ x: p.x, y: p.y, vx: (p.x / d) * (0.5 + rand() * 0.6), vy: (p.y / d) * (0.5 + rand() * 0.6) - 0.2, s: p.s, life: 1 });
      }
      dust = 0;
      dustyTold = false;
      pointerSeen = performance.now();
      puff = 1;
      squashV -= 10;
      sneezing = false;
      lastSneeze = performance.now();
      emit('sneeze');
    }, 450);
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
    const ew = S * 0.05 * m.eye * look.eye;
    const lid = Math.min(1, m.lid + look.lid);
    const open = (1 - blink * 0.92) * (1 - m.droop * 0.4) * (1 - lid * 0.85);
    const eh = S * 0.066 * m.eye * look.eye * open;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const x = cx + side * sep + ex;
      const y = cy + ey;
      // brows: raised, worried (inner ends up) and quizzical (one higher)
      const by = y - S * 0.066 * Math.max(0.75, m.eye) - m.browY * S * 0.026 - (side === 1 ? m.asym * S * 0.022 : 0);
      const inner = (m.browTilt + look.brow * 0.7) * S * 0.014;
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
      if (look.eyes === 'sharp') ctx.ellipse(x, y, ew * 0.58, Math.max(eh * 0.3, S * 0.004), -side * 0.28, 0, TAU);
      else if (look.eyes === 'glossy') ctx.ellipse(x, y, ew * 0.6, Math.max(eh * 0.6, S * 0.004), 0, 0, TAU);
      else ctx.ellipse(x, y, ew / 2, Math.max(eh / 2, S * 0.004), 0, 0, TAU);
      ctx.fill();
      if (look.eyes === 'lashes' && eh > S * 0.01) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = S * 0.006;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + side * (0.55 + i * 0.32);
          const ox = x + Math.cos(a) * ew * 0.5;
          const oy = y + Math.sin(a) * eh * 0.5;
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(a) * S * 0.016, oy + Math.sin(a) * S * 0.016);
        }
        ctx.stroke();
      }
      if (lid > 0.15 && eh > S * 0.008) {
        // heavy lid: a flat top edge across the eye
        ctx.strokeStyle = ink;
        ctx.lineWidth = S * 0.01;
        ctx.beginPath();
        ctx.moveTo(x - ew * 0.62, y - eh * 0.35);
        ctx.lineTo(x + ew * 0.62, y - eh * 0.35);
        ctx.stroke();
      }
      if (eh > ew * 0.5 && look.eyes !== 'sharp') {
        const hx = x + ew * 0.16 + gaze.x * ew * 0.08;
        const hy = y - eh * 0.2;
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        if (look.eyes === 'sparkle') {
          // a four-point star catchlight
          const k = ew * 0.3 * (0.85 + 0.15 * Math.sin(now / 300 + side));
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const rr = i % 2 ? k * 0.3 : k;
            ctx.lineTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr);
          }
          ctx.closePath();
        } else ctx.arc(hx, hy, ew * (look.eyes === 'glossy' ? 0.22 : m.o > 0.5 ? 0.12 : 0.16), 0, TAU);
        ctx.fill();
        if (look.eyes === 'glossy' || look.eyes === 'sparkle') {
          ctx.beginPath();
          ctx.arc(x - ew * 0.18, y + eh * 0.22, ew * 0.08, 0, TAU);
          ctx.fill();
        }
      }
    }
    // Cheeks: two soft grey blushes when happy or shy
    const blush = Math.max(happy, mood === 'shy' ? 1 : 0, look.blush);
    if (blush > 0.05) {
      // grey on white fur; a rosy pink for a warm personality
      const rc = look.blush > 0.3 ? '235,110,140' : '120,120,130';
      for (const side of [-1, 1]) {
        const g = ctx.createRadialGradient(cx + side * sep * 1.55 + ex, cy + ey + S * 0.04, 0, cx + side * sep * 1.55 + ex, cy + ey + S * 0.04, S * 0.035);
        g.addColorStop(0, `rgba(${rc},${0.5 * blush})`);
        g.addColorStop(1, `rgba(${rc},0)`);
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
    } else if (mood === 'bored') {
      ctx.lineWidth = S * 0.009;
      ctx.beginPath();
      ctx.moveTo(mx - S * 0.016, my + S * 0.002);
      ctx.lineTo(mx + S * 0.014, my - S * 0.003);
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
    } else if (look.smile > 0.15) {
      // a resting smile, wider for a sunnier personality
      const w = S * (0.014 + look.smile * 0.014);
      ctx.lineWidth = S * 0.01;
      ctx.beginPath();
      ctx.moveTo(mx - w, my - S * 0.003);
      ctx.quadraticCurveTo(mx, my + S * 0.02 * look.smile, mx + w, my - S * 0.003);
      ctx.stroke();
    }
    drawAccessory(ctx, now, S, cx, cy);
    drawPersona(ctx, now, S, cx, cy, sep, ex, ey);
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
    g.drawImage(armCanvas, 0, 0, out, out);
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
    /** Reshape the creature (see LOOK). */
    setLook(l) {
      look = { ...LOOK, ...(l || {}) };
    },
    /** Blow the dust off (it sneezes). */
    blow,
    get dust() {
      return dust;
    },
    set dust(v) {
      dust = Math.max(0, Math.min(1, v));
    },
    /** Look this way (-1…1 on each axis) for ms, whatever the pointer does. */
    look(x, y, ms = 600) {
      gaze.tx = Math.max(-1, Math.min(1, x));
      gaze.ty = Math.max(-1, Math.min(1, y));
      lookUntil = performance.now() + ms;
    },
    /** Where a hand is now, in px from the avatar's top-left corner (side: -1 left, 1 right). */
    handAt(side = 1) {
      const w = handsW[side === 1 ? 1 : 0];
      return { x: w.x, y: w.y };
    },
    /** A short gesture on top of the mood: 'wave', 'point', 'point-right', 'point-down', 'chalk', 'chalk-left' or 'wipe'. */
    gesture(name, ms = 1800) {
      gesture = name;
      gestureUntil = performance.now() + ms;
    },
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
      armCanvas.remove();
      faceCanvas.remove();
    },
  };
}
