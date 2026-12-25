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
const BASE = { len: 1, bright: 0.85, swirl: 0, droop: 0, lean: 0, eye: 1, up: 0, lid: 0, browY: 0.2, browTilt: 0, asym: 0, tilt: 0, o: 0,
  // mouth: smile -1…1, open 0…1, wide 0…1, skew = one corner higher (a smirk), tongue 0…1
  // eyes: arc = closed in a ^, wink = only the right one, cheek = pushed up from below,
  //       cut = lids cut across the top, slanted by cutTilt (+ inner ends down: cross, sly)
  smile: 0.3, open: 0, wide: 0.1, skew: 0, tongue: 0, arc: 0, wink: 0, cheek: 0, cut: 0, cutTilt: 0 };
const MOODS = {
  idle: { ...BASE },
  listening: { ...BASE, len: 1.1, bright: 1, lean: 1, eye: 1.12, up: -0.6, browY: 0.35, tilt: 0.07, smile: 0.45 },
  thinking: { ...BASE, len: 1.04, bright: 0.9, swirl: 1, eye: 0.9, up: 0.85, browY: 0.25, asym: 0.9, tilt: -0.12, smile: -0.1, skew: 0.8 },
  speaking: { ...BASE, len: 1.06, bright: 1, browY: 0.2, smile: 0.35 },
  happy: { ...BASE, len: 1.26, bright: 1.1, swirl: 0.25, browY: 0.45, smile: 1, open: 0.4, wide: 0.6, arc: 1 },
  error: { ...BASE, len: 0.9, bright: 0.5, droop: 1, eye: 0.9, up: -0.3, browTilt: 1, browY: 0.15, tilt: -0.08, smile: -0.8 },
  surprised: { ...BASE, len: 1.42, bright: 1.08, eye: 1.4, browY: 1, o: 1 },
  curious: { ...BASE, len: 1.08, bright: 0.95, eye: 1.12, browY: 0.3, asym: 1, tilt: 0.24, smile: 0.1, skew: 0.7 },
  sleepy: { ...BASE, len: 0.94, bright: 0.5, droop: 0.35, lid: 0.82, browY: -0.25, tilt: 0.1, smile: 0, open: 0.12 },
  dizzy: { ...BASE, len: 1.15, bright: 0.95, swirl: 1.7, browTilt: 0.6, browY: 0.2 },
  angry: { ...BASE, len: 1.42, bright: 1.08, eye: 0.95, lid: 0.45, browTilt: -1.3, browY: -0.1, smile: -0.7, wide: 0.5, cut: 0.3, cutTilt: 0.5 },
  shy: { ...BASE, len: 1.1, bright: 1.05, eye: 0.95, up: -0.45, lid: 0.25, browTilt: 0.5, browY: 0.2, tilt: -0.18, smile: 0.6 },
  effort: { ...BASE, len: 1.3, bright: 1.02, eye: 0.95, lid: 0.3, browTilt: 1.1, browY: 0.1, smile: -0.5, wide: 0.6 },
  laugh: { ...BASE, len: 1.22, bright: 1.1, browY: 0.6, smile: 1, open: 1, wide: 1, arc: 1, tilt: 0.06 },
  love: { ...BASE, len: 1.24, bright: 1.12, eye: 1.2, browY: 0.7, browTilt: 0.5, smile: 1, open: 0.3, wide: 0.5 },
  amazed: { ...BASE, len: 1.36, bright: 1.12, eye: 1.35, browY: 1, smile: 0.8, open: 0.75, wide: 0.3 },
  proud: { ...BASE, len: 1.3, bright: 1.1, up: 0.5, browY: 0.7, smile: 0.9, skew: 0.5, wide: 0.5, arc: 1, tilt: -0.1 },
  sly: { ...BASE, len: 1.06, bright: 0.98, eye: 1.05, browY: 0.1, asym: 1, smile: 0.7, skew: 1.3, wide: 0.5, cut: 0.42, cutTilt: 0.12, cheek: 0.2, tilt: 0.1 },
  wink: { ...BASE, len: 1.12, bright: 1.04, eye: 1.08, browY: 0.4, smile: 0.95, open: 0.25, skew: 0.8, wide: 0.5, wink: 1, tilt: 0.14 },
  sad: { ...BASE, len: 0.88, bright: 0.62, droop: 0.8, eye: 1.18, up: -0.4, browTilt: 1.3, browY: 0.35, smile: -0.9, wide: 0.2, tilt: -0.1 },
  yuck: { ...BASE, len: 1.1, bright: 0.9, eye: 0.95, browTilt: -0.4, asym: 0.6, smile: -0.7, open: 0.35, wide: 0.5, tongue: 1, cut: 0.25, cheek: 0.45, tilt: -0.12 },
  focus: { ...BASE, len: 1.04, bright: 1, eye: 1.02, up: -0.3, browTilt: -0.35, browY: 0, smile: 0.35, skew: 0.5, tongue: 0.75, cut: 0.2, cheek: 0.15, tilt: 0.08 },
  worried: { ...BASE, len: 0.98, bright: 0.85, eye: 1.22, browTilt: 1.1, browY: 0.7, smile: -0.4, wide: 0.7 },
  // The faces people already know from their keyboard, done Halo's way (extras in STYLE below).
  joy: { ...BASE, len: 1.24, bright: 1.1, browY: 0.7, browTilt: 0.4, smile: 1, open: 1, wide: 1, arc: 1, tilt: 0.16 },
  starstruck: { ...BASE, len: 1.36, bright: 1.14, browY: 0.9, smile: 1, open: 0.8, wide: 0.9 },
  kiss: { ...BASE, len: 1.14, bright: 1.05, browY: 0.4, wink: 1, tilt: 0.12 },
  cool: { ...BASE, len: 1.12, bright: 1.05, browY: 0.5, asym: 0.6, smile: 0.7, skew: 1.2, wide: 0.6, tilt: -0.08 },
  nerd: { ...BASE, len: 1.06, bright: 1, eye: 1.05, browY: 0.6, smile: 0.9, open: 0.45, wide: 0.6 },
  inspect: { ...BASE, len: 1.02, bright: 0.98, eye: 1.05, browY: 0.2, asym: 1.5, smile: -0.25, skew: 0.5, tilt: -0.14 },
  goofy: { ...BASE, len: 1.3, bright: 1.08, browY: 0.7, asym: 1.2, smile: 1, open: 0.55, wide: 0.7, tongue: 1, tilt: 0.24 },
  eyeroll: { ...BASE, len: 0.98, bright: 0.92, browY: 0.5, smile: -0.25, wide: 0.6, tilt: -0.06 },
  grimace: { ...BASE, len: 1.04, bright: 0.95, eye: 1.1, browY: 0.4, browTilt: 0.5 },
  shush: { ...BASE, len: 1.02, bright: 0.95, browY: 0.5, asym: 0.5, smile: 0.1, tilt: 0.08 },
  giggle: { ...BASE, len: 1.16, bright: 1.05, browY: 0.5, smile: 1, open: 0.3, arc: 1, tilt: 0.1 },
  zip: { ...BASE, len: 0.98, bright: 0.92, eye: 1.12, browY: 0.5, browTilt: 0.4 },
  asleep: { ...BASE, len: 0.92, bright: 0.55, droop: 0.3, browY: 0, smile: 0.2, open: 0.16, tilt: 0.16 },
  yawn: { ...BASE, len: 1.08, bright: 0.75, browY: 0.9, browTilt: 0.5, smile: 0, open: 1, tilt: -0.1 },
  sob: { ...BASE, len: 0.92, bright: 0.8, droop: 0.5, browTilt: 1.4, browY: 0.4, smile: -1, open: 0.75, wide: 0.9 },
  plead: { ...BASE, len: 0.96, bright: 0.95, up: 0.35, browTilt: 1.4, browY: 0.75, smile: -0.35, tilt: 0.1 },
  rage: { ...BASE, len: 1.5, bright: 1.1, browTilt: -1.6, browY: -0.2, cut: 0.38, cutTilt: 0.45, smile: -0.9, wide: 0.8 },
  mindblown: { ...BASE, len: 1.3, bright: 1.12, eye: 1.45, browY: 1.1, o: 1 },
  cold: { ...BASE, len: 0.86, bright: 0.95, browTilt: 1.1, browY: 0.3 },
  hot: { ...BASE, len: 0.98, bright: 0.95, droop: 0.6, lid: 0.25, browTilt: 0.8, browY: 0.2, smile: -0.2, open: 0.5, wide: 0.5, tongue: 1, tilt: -0.1 },
  scream: { ...BASE, len: 1.46, bright: 1.05, eye: 1.25, browTilt: 0.8, browY: 1, o: 1.9 },
  flushed: { ...BASE, len: 1.12, bright: 1.05, eye: 1.32, browY: 0.9, smile: 0, wide: 0.1 },
  sick: { ...BASE, len: 0.92, bright: 0.85, droop: 0.4, browTilt: 0.9, browY: 0.1, cut: 0.3, tilt: -0.08 },
  party: { ...BASE, len: 1.32, bright: 1.12, browY: 0.6, smile: 1, arc: 1, tilt: 0.1 },
  angel: { ...BASE, len: 1.18, bright: 1.14, up: 0.6, browY: 0.7, smile: 0.9, wide: 0.4, arc: 1 },
  devil: { ...BASE, len: 1.3, bright: 1.05, browTilt: -1.2, browY: 0.2, smile: 1, skew: 1, wide: 1, cut: 0.32, cutTilt: 0.35 },
  salute: { ...BASE, len: 1.06, bright: 1.02, browY: 0.15, browTilt: -0.3, smile: 0.15, wide: 0.4 },
  peek: { ...BASE, len: 1.06, bright: 0.95, eye: 1.15, browY: 0.7, browTilt: 0.5, smile: -0.2, wide: 0.5 },
  ouch: { ...BASE, len: 1.2, bright: 1, browTilt: 0.7, browY: -0.1, smile: -0.6, open: 0.4, wide: 0.7 },
  calm: { ...BASE, len: 1.02, bright: 1, browY: 0.4, smile: 0.7, wide: 0.3 },
  melt: { ...BASE, len: 1.05, bright: 0.98, droop: 1.6, eye: 1.05, browY: 0.5, browTilt: 0.5, smile: 0.9, wide: 0.7, tilt: 0.08 },
  huff: { ...BASE, len: 1.22, bright: 0.98, browTilt: -0.9, browY: 0.1, smile: -0.6, wide: 0.5, tilt: -0.16 },
  poker: { ...BASE, len: 0.98, bright: 0.9, smile: 0, wide: 0.8, browY: 0.05, cut: 0.16 },
  watch: { ...BASE, len: 1.04, bright: 1, eye: 1.12, browY: 0.35, smile: 0.35 },
  bored: { ...BASE, len: 0.98, bright: 0.78, eye: 0.95, lid: 0.5, browY: -0.15, tilt: 0.1, smile: -0.15, wide: 0.3 },
};

// What numbers can't say: eyes and mouths with another shape, things that appear around the
// head, and a flush of colour under the fur.
const STYLE = {
  joy: { fx: 'joytears' },
  starstruck: { eyes: 'star' },
  kiss: { mouth: 'kiss', fx: 'kiss' },
  cool: { fx: 'shades' },
  nerd: { fx: 'glasses' },
  inspect: { fx: 'monocle' },
  goofy: { eyes: 'uneven' },
  eyeroll: { eyes: 'roll' },
  grimace: { mouth: 'teeth' },
  zip: { mouth: 'zip' },
  asleep: { eyes: 'shut', fx: 'zzz' },
  yawn: { eyes: 'shut' },
  sob: { eyes: 'shut', fx: 'tears' },
  plead: { eyes: 'plead' },
  rage: { fx: 'steam', flush: [255, 62, 48] },
  mindblown: { fx: 'blown' },
  cold: { eyes: 'squeeze', mouth: 'teeth', fx: 'ice', flush: [96, 176, 255] },
  hot: { fx: 'sweat', flush: [255, 128, 40] },
  scream: { flush: [120, 170, 255], soft: 0.45 },
  flushed: { fx: 'blush' },
  sick: { mouth: 'wavy', flush: [120, 200, 70] },
  party: { fx: 'party' },
  angel: { fx: 'ring' },
  devil: { fx: 'horns', flush: [170, 80, 255] },
  peek: { eyes: 'peek' },
  ouch: { eyes: 'squeeze' },
  huff: { eyes: 'shut', fx: 'steam' },
  calm: { eyes: 'shut' },
};
/** Every mood by name, for pages that want to list them. */
export const HALO_MOODS = Object.keys(MOODS);

// ---- hands -----------------------------------------------------------------------------
// Two little stick arms. Every pose gives each hand a target (in units of the canvas size,
// from the body's centre), an optional fast jiggle on top, how closed the fingers are, and
// what the hand does to the fur: 'comb' strokes it, 'pull' grabs and stretches it,
// 'touch' just pushes it aside.
const SHOULDER = { x: 0.13, y: 0.06 };
const ARM = 0.34; // arm length: shorter reach bends the elbow, longer stretches the arm
const rest = (side, now) => ({ x: side * 0.31, y: 0.27 + Math.sin(now / 1100 + side) * 0.008, rest: true });
function handPose(mood, gesture, side, now, variant, gt = 0) {
  const R = side === 1; // right hand (the visitor's right)
  // ---- at the cinema: the left arm hugs the bucket, the right one is busy (gt: ms into it)
  if (gesture === 'bucket' || gesture === 'snack' || gesture === 'toss' || gesture === 'throw' || gesture === 'scratch') {
    if (!R) return { x: -0.13, y: 0.2, grip: 0.3, dir: [1, 0.25], bend: 0.8 };
    const inside = { x: 0.045, y: 0.2, grip: 0.4, dir: [-0.2, 1], bend: 0.7 };
    if (gesture === 'bucket') return { x: 0.13, y: 0.205, grip: 0.3, dir: [-1, 0.25], bend: 0.8 };
    if (gesture === 'scratch') return { x: 0.1, y: -0.235, jx: Math.sin(now / 48) * 0.017, jy: Math.cos(now / 48) * 0.008, grip: 0.3, wiggle: 1, mode: 'touch' };
    if (gt < 380) return inside;
    if (gesture === 'snack') return gt < 1150 ? { x: 0.035, y: 0.085, grip: 0.7, dir: [-0.6, -0.8], bend: 0.5 } : inside;
    if (gesture === 'toss') return gt < 620 ? { x: 0.2, y: -0.06, grip: -0.4, dir: [0.1, -1] } : { x: 0.2, y: 0.1, grip: 0, dir: [0.4, -1] };
    return gt < 720 ? { x: 0.3, y: -0.12, grip: 0.8, dir: [0.4, -1] } : gt < 1100 ? { x: 0.12, y: -0.15, grip: -0.5, dir: [-1, -0.3] } : { x: 0.2, y: 0.12, grip: 0 };
  }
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
  if (gesture === 'hold' || gesture === 'hold-right') {
    // a hand stretched out to one side, closed around something
    const H = gesture === 'hold' ? -1 : 1;
    if (side !== H) return rest(side, now);
    return { x: H * 0.37, y: 0.03 + Math.sin(now / 260) * 0.006, grip: 0.95, bend: 0.3 };
  }
  if (gesture === 'pull') {
    // both hands over its head, closed around the edge of something heavy
    return { x: side * 0.2, y: -0.27, jx: Math.sin(now / 45 + side) * 0.003, grip: 1, bend: 0.25 };
  }
  if (gesture === 'knock') {
    // a fist against the glass
    if (!R) return rest(side, now);
    const hit = Math.max(0, Math.sin(now / 62)) ** 2;
    return { x: 0.25, y: 0.02 - hit * 0.05, grip: 1, bend: 0.5 };
  }
  if (gesture === 'scrub') {
    // rubbing its own cheeks, round and round
    const a = now / 95 + (R ? 0 : Math.PI * 0.8);
    return { x: side * (0.105 + Math.cos(a) * 0.032), y: 0.015 + Math.sin(a) * 0.045, grip: 0.15, mode: 'touch', dir: [-side * 0.3, -1], bend: 0.6 };
  }
  if (gesture === 'see-hands') {
    // both palms up in front of it, to look at them
    return { x: side * 0.13, y: 0.19 + Math.sin(now / 300 + side) * 0.006, grip: -0.4, dir: [side * 0.25, -1], bend: 0.7 };
  }
  if (gesture === 'gather') {
    // reaching down for it, one hand after the other
    const k = Math.max(0, Math.sin(now / 130 + (R ? 0 : Math.PI)));
    return { x: side * (0.2 - k * 0.03), y: 0.2 + k * 0.17, grip: 0.3, dir: [-side * 0.3, 1], low: true };
  }
  if (gesture === 'carry') {
    return { x: side * 0.085, y: 0.235, grip: 0.3, dir: [-side, -0.1], bend: 0.9 };
  }
  if (gesture === 'high-five') {
    if (!R) return rest(side, now);
    return { x: 0.33, y: -0.16 + Math.sin(now / 260) * 0.008, grip: -0.5, dir: [0.15, -1] };
  }
  if (gesture === 'hide') {
    // hands over its eyes
    return { x: side * 0.068, y: -0.015, grip: 0.05, dir: [-side * 0.15, -1], bend: 0.5 };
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
    case 'laugh':
      // holding its belly
      return { x: side * 0.1, y: 0.185, jy: Math.sin(now / 70) * 0.01, grip: 0.2, dir: [-side, 0.1], low: true };
    case 'love':
    case 'amazed':
      // hands to its cheeks
      return { x: side * 0.135, y: 0.055, jx: Math.sin(now / 240) * 0.004 * side, grip: 0, dir: [-side * 0.5, -1] };
    case 'scream':
    case 'starstruck':
      return { x: side * 0.15, y: 0.06, grip: -0.1, dir: [-side * 0.35, -1] };
    case 'joy':
      return { x: side * 0.1, y: 0.185, jy: Math.sin(now / 60) * 0.013, grip: 0.2, dir: [-side, 0.1], low: true };
    case 'kiss': {
      // blows it off its palm
      if (!R) return { x: -0.2, y: 0.17, grip: 0.8, low: true };
      const k = Math.min(1, ((now % 1700) / 1700) * 2.2);
      return { x: 0.05 + k * 0.2, y: 0.09 - k * 0.02, grip: -0.3, dir: [0.8, -0.5], bend: 0.6 };
    }
    case 'cool':
      if (!R) return { x: -0.2, y: 0.17, grip: 0.8, low: true };
      return { x: 0.16, y: -0.005, grip: 0.7, point: true, dir: [-0.9, -0.25], bend: 0.5 }; // nudging the shades up
    case 'nerd':
      if (!R) return rest(side, now);
      return { x: 0.27, y: -0.09, grip: 0.7, point: true, dir: [0, -1], bend: 0.6 }; // "actually…"
    case 'inspect':
      if (!R) return { x: -0.2, y: 0.17, grip: 0.8, low: true };
      return { x: 0.05, y: 0.125, grip: 0.7, point: true, dir: [-0.35, -1], bend: 0.3 };
    case 'goofy':
      return { x: side * 0.3, y: -0.06, jx: Math.sin(now / 90 + side) * 0.03, jy: Math.cos(now / 75 + side) * 0.03, grip: -0.5 };
    case 'shush':
      if (!R) return rest(side, now);
      return { x: 0.022, y: 0.088, grip: 0.8, point: true, dir: [-0.12, -1], bend: 0.35 };
    case 'giggle':
      if (!R) return { x: -0.2, y: 0.17, grip: 0.8, low: true };
      return { x: 0.04, y: 0.062, jy: Math.sin(now / 65) * 0.005, grip: 0.1, dir: [-0.9, -0.25], bend: 0.4 };
    case 'yawn':
      if (!R) return { x: -0.24, y: -0.17, grip: -0.2 };
      return { x: 0.095, y: 0.075, jx: Math.sin(now / 130) * 0.007, grip: 0, dir: [-0.6, -0.6], bend: 0.4 };
    case 'asleep':
      return { x: side * 0.23, y: 0.28, grip: 0.3, low: true };
    case 'sob':
      return { x: side * 0.16, y: 0.05 + Math.sin(now / 90 + side) * 0.012, grip: 0.9 };
    case 'plead':
      return { x: side * 0.028, y: 0.155, grip: 0.4, dir: [-side * 0.15, -1], bend: 0.7 };
    case 'rage': {
      const t = Math.sin(now / 45 + side);
      return { x: side * 0.27, y: 0.07 + t * 0.014, grip: 1 };
    }
    case 'mindblown':
      return { x: side * 0.24, y: -0.2, jx: Math.sin(now / 80 + side) * 0.012, grip: -0.5, dir: [side * 0.7, -1] };
    case 'cold':
      // hugging itself, rubbing for warmth
      return { x: side * 0.055, y: 0.135 + Math.sin(now / 60) * 0.013 * side, grip: 0.3, dir: [-side, -0.1], mode: 'touch', bend: 1 };
    case 'hot':
      if (!R) return { x: -0.23, y: 0.28, grip: 0.2, low: true };
      return { x: 0.21, y: -0.01, jx: Math.sin(now / 70) * 0.03, grip: -0.5, dir: [-0.5, -1] }; // fanning
    case 'flushed':
      return { x: side * 0.06, y: 0.165, grip: 0.6, point: true };
    case 'sick':
      if (!R) return { x: -0.09, y: 0.17, grip: 0.1, dir: [1, 0], low: true };
      return { x: 0.07, y: 0.1, grip: 0.1, dir: [-0.9, -0.3], bend: 0.4 };
    case 'party':
      return { x: side * 0.31, y: -0.17 + Math.sin(now / 130 + (R ? 0 : 1.6)) * 0.04, grip: -0.3 };
    case 'angel':
      return { x: side * 0.022, y: 0.16, grip: 0.1, dir: [-side * 0.08, -1], bend: 0.7 }; // palms together
    case 'devil':
      return { x: side * 0.05, y: 0.155, jx: Math.sin(now / 110) * 0.012 * side, grip: 0.4, dir: [-side * 0.5, -0.8], bend: 0.7 };
    case 'salute':
      if (!R) return { x: -0.19, y: 0.24, grip: 0.4, low: true };
      return { x: 0.135, y: -0.095, grip: 0.1, dir: [-0.95, -0.2], bend: 0.9 };
    case 'peek':
      return R ? { x: 0.085, y: 0.035, grip: -0.7, dir: [-0.1, -1], bend: 0.5 } : { x: -0.078, y: 0.03, grip: 0.05, dir: [0.12, -1], bend: 0.5 };
    case 'ouch':
      return { x: side * 0.17, y: -0.12, grip: 0.5 };
    case 'calm':
      return { x: side * 0.055, y: 0.16, grip: 0.3, dir: [-side, -0.05], low: true };
    case 'melt':
      return { x: side * 0.3, y: 0.24 + Math.sin(now / 700 + side) * 0.01, grip: -0.2 };
    case 'huff':
    case 'poker':
      return { x: side * 0.12, y: 0.24, grip: 0.4, low: true };
    case 'proud':
    case 'sly':
      return { x: side * 0.2, y: 0.17, grip: 0.8, low: true }; // hands on its hips
    case 'sad':
      return { x: side * 0.17, y: 0.27, grip: 0.2, low: true };
    case 'worried':
      return { x: side * 0.045, y: 0.125, jx: Math.sin(now / 60) * 0.004, grip: 0.7 };
    case 'wink':
      if (!R) return { x: -0.2, y: 0.17, grip: 0.8, low: true };
      return { x: 0.29, y: 0.0, grip: 0.7, point: true, dir: [0.35, -1], bend: 0.6 };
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

// The mouth for a letter while Halo talks: [open, wide, round], in English and Arabic.
function visemeOf(ch) {
  const c = (ch || '').toLowerCase();
  if (/[aáàآاأىعه]/.test(c)) return [0.75, 0.5, 0];
  if (/[ou0wوؤ]/.test(c)) return [0.55, 0, 1];
  if (/[eiyيئإ]/.test(c)) return [0.32, 1, 0];
  if (/[mbpfvمبف.,!?…]/.test(c)) return [0, 0.2, 0];
  if (/\s/.test(c)) return [0.08, 0.2, 0];
  if (!c) return [0.35 + Math.random() * 0.4, Math.random() * 0.7, Math.random() < 0.3 ? 0.8 : 0];
  return [0.28, 0.45, 0];
}

// Chalk on white fur needs a deeper colour than chalk on a black board to be seen at all.
function vivid(rgb) {
  const top = Math.max(...rgb);
  const low = Math.min(...rgb);
  if (top - low < 24) return [150, 156, 172]; // white chalk reads as a dusty grey-blue
  return rgb.map((c) => Math.round(Math.max(0, top - (top - c) * 2.1) * 0.94));
}

// A dab of chalk dust: dense in the middle, grainy at the edge. One drawing per colour.
const sprites = new Map();
function chalkSprite(rgb, kind) {
  const c8 = rgb.map((c) => Math.max(0, Math.min(255, Math.round(c / 10) * 10)));
  const key = `${kind}${c8}`;
  if (sprites.has(key)) return sprites.get(key);
  if (sprites.size > 120) sprites.clear();
  const N = 96;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const r = rng(kind === 'fingers' ? 41 : 11);
  const col = (a) => `rgba(${c8},${a})`;
  const dab = (x, y, rx, ry, grains) => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, col(0.72));
    grad.addColorStop(0.55, col(0.42));
    grad.addColorStop(1, col(0));
    g.fillStyle = grad;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    for (let i = 0; i < grains; i++) {
      const w = r() * TAU;
      const d = Math.pow(r(), 0.65) * 1.05;
      g.fillStyle = col(0.35 + r() * 0.6);
      const z = 0.8 + r() * 1.9;
      g.fillRect(x + Math.cos(w) * d * rx, y + Math.sin(w) * d * ry, z, z);
    }
  };
  if (kind === 'fingers') for (const k of [-1, 0, 1]) dab(N / 2 + k * 17, N / 2 + Math.abs(k) * 7, 8, 32 - Math.abs(k) * 5, 90);
  else dab(N / 2, N / 2, 40, 34, 300);
  sprites.set(key, cv);
  return cv;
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
const FUR_VS = `attribute vec2 pos; attribute vec2 aw; attribute vec3 dye; uniform vec2 res; varying vec2 vaw; varying vec3 vdye;
void main(){ vaw = aw; vdye = dye; vec2 z = pos / res * 2. - 1.; gl_Position = vec4(z.x, -z.y, 0., 1.); }`;
const FUR_FS = `precision mediump float; varying vec2 vaw; varying vec3 vdye; uniform vec3 tint;
void main(){ float soft = 1. - vaw.y * vaw.y; float a = vaw.x * soft; gl_FragColor = vec4(tint * vdye * a, a); }`;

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
      dye: gl.getAttribLocation(furProg, 'dye'),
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

  // 6 vertices per segment, 7 floats each (x, y, alpha, across, r, g, b)
  const FLOATS = 7;
  const verts = new Float32Array(strands * SEGMENTS * 6 * FLOATS);
  let dyeR = 1;
  let dyeG = 1;
  let dyeB = 1;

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
      fur: 1, // 0 when it has been pulled out, back to 1 as it grows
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
  let gestureSince = 0;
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
  // Chalk: smudges on its face and fur (see smudge() and cleanUp()). Rubbing one with the
  // pointer takes it off.
  const smudges = []; // { x, y (from the centre, in sizes), r, rgb, a, rot, sx, kind }
  let washing = 0; // which cleanUp() is running
  // Fur that came off: tufts falling, lying on the floor, or on their way back to its arms.
  const tufts = []; // { x, y (canvas, 0…1), vx, vy, a, va, floor, hairs, lift }
  let bare = 0; // how bald it looks, 0 → 1
  let growing = 0; // strands' lengths per second
  const popcorn = []; // pieces in the air: { x, y, vx, vy, a, home (lands in its mouth), t, ms, x0, y0 }
  let pinched = 0; // a piece between its fingers, until then
  let mendTimer = 0;
  let bundle = 0; // fur held in its arms, 0 → 1
  let sag = 0; // melting, 0 → 1
  let flushA = 0; // how strong the colour under the fur is
  let flushC = [255, 255, 255];
  let cross = 0; // eyes crossed, when the pointer is right on its nose
  // What the mouth is shaped like while talking: [open, wide, round]
  let toSay = ''; // words still to be mouthed (an answer arrives faster than anyone talks)
  let nextLetter = 0;
  const said = { open: 0, wide: 0, round: 0, to: [0, 0, 0], until: 0 };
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
  function pulse(words = '') {
    puff = Math.min(1, puff + 0.45);
    talk = 1;
    if (words) toSay = (toSay + words).slice(-90);
    else speak();
  }
  /** Mouth only (no fur puff): used while Halo "says" a bubble line. */
  function speak(letter = '') {
    talk = Math.max(talk, 0.7 + Math.random() * 0.3);
    said.to = visemeOf(letter);
    said.until = performance.now() + 130;
  }
  // ---- chalk ----------------------------------------------------------------------------
  /** A smudge of chalk ([r, g, b]) somewhere on Halo. kind: 'dab' | 'fingers' (three streaks). */
  function smudge(rgb, { x, y, r, a = 0.9, kind } = {}) {
    if (x === undefined) {
      const w = Math.random() * TAU;
      const d = 0.06 + Math.sqrt(Math.random()) * 0.17;
      x = Math.cos(w) * d;
      y = Math.sin(w) * d * 0.92;
    }
    const near = smudges.find((q) => Math.hypot(q.x - x, q.y - y) < 0.035 && q.a < 0.8);
    if (near) near.a = Math.min(1, near.a + 0.25);
    else smudges.push({ x, y, r: r ?? 0.028 + Math.random() * 0.032, rgb: vivid(rgb), a, rot: Math.random() * TAU, sx: 1 + Math.random() * 0.7, kind: kind || (Math.random() < 0.22 ? 'fingers' : 'dab') });
    if (smudges.length > 26) smudges.shift();
  }
  function puffOff(q, n = 5, force = 1) {
    for (let i = 0; i < n; i++) {
      const w = Math.atan2(q.y, q.x) + (Math.random() - 0.5) * 1.6;
      const v = (0.3 + Math.random() * 0.8) * force;
      flying.push({ x: q.x + (Math.random() - 0.5) * q.r, y: q.y + (Math.random() - 0.5) * q.r, vx: Math.cos(w) * v, vy: Math.sin(w) * v - 0.25 * force, s: 0.003 + Math.random() * 0.008, life: 0.6 + Math.random() * 0.5, rgb: q.rgb });
    }
  }
  /**
   * Halo cleans itself up: looks at its hands, scrubs its face (which only spreads the chalk),
   * then shakes like a wet dog. One smudge always survives, and it never notices.
   * `on(step)` runs at 'notice', 'scrub', 'worse', 'shake' and 'done'.
   */
  async function cleanUp({ on = () => {}, keep = 1, pace = 1 } = {}) {
    const my = ++washing;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms * pace));
    const gone = () => my !== washing;
    if (!smudges.length) return;
    setState('worried');
    gesture = 'see-hands';
    gestureUntil = Infinity;
    gaze.tx = 0;
    gaze.ty = 1;
    lookUntil = performance.now() + 1500 * pace;
    on('notice');
    await wait(1500);
    if (gone()) return;
    setState('effort');
    gesture = 'scrub';
    on('scrub');
    for (let i = 0; i < 14; i++) {
      await wait(95);
      if (gone()) return;
      for (const q of smudges) {
        // rubbed about: wider, thinner, and running into the colours next to it
        q.x += (Math.random() - 0.5) * 0.02;
        q.y += (Math.random() - 0.5) * 0.02;
        q.r = Math.min(0.085, q.r * 1.05);
        q.a = Math.max(0.5, q.a * 0.985);
        q.rot += 0.12;
        const o = smudges[Math.floor(Math.random() * smudges.length)];
        q.rgb = q.rgb.map((c, k) => c + (o.rgb[k] - c) * 0.05);
      }
      if (i % 3 === 0) puffOff(smudges[i % smudges.length], 3, 0.5);
    }
    gesture = 'see-hands';
    setState('yuck');
    on('worse');
    await wait(1250);
    if (gone()) return;
    // the wet dog
    gesture = null;
    setState('dizzy');
    on('shake');
    for (let i = 0; i < 12; i++) {
      shakeT = 1.5;
      puff = 1;
      yaw += 0.55;
      const out = smudges.filter((q) => !q.stays);
      for (const q of out) {
        q.a -= 0.1;
        puffOff(q, 2, 1.5);
      }
      if (i === 0) {
        for (const q of smudges.slice(0, keep)) Object.assign(q, { stays: true, x: 0.1, y: -0.115, r: 0.036, a: 0.95, kind: 'dab' });
      }
      await wait(75);
      if (gone()) return;
    }
    for (let i = smudges.length - 1; i >= 0; i--) if (!smudges[i].stays) smudges.splice(i, 1);
    shakeT = 0.3;
    setState('proud', { holdMs: 2600 * pace });
    celebrate();
    on('done');
    await wait(1400);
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
    // the raised hand: a high five
    const palm = handsW[1];
    if (gesture === 'high-five' && Math.hypot(d.x * size - palm.x, d.y * size - palm.y) < Math.max(size * 0.12, 26)) {
      gesture = null;
      squashV += 3;
      for (let i = 0; i < 12; i++) sparks.push({ a: Math.atan2(palm.y - size / 2, palm.x - size / 2) + (rand() - 0.5) * 0.7, r: 0.3, v: 0.1 + rand() * 0.3, life: 1 });
      emit('five');
      return;
    }
    // a finger right in its eye (only where somebody listens: a small Halo is just booped)
    for (const side of listeners.poke ? [-1, 1] : []) {
      if (Math.hypot(d.x - 0.5 - side * 0.07 - gaze.x * 0.05, d.y - 0.485 - gaze.y * 0.035) < 0.042) {
        squashV += 5;
        emit('poke', side);
        return;
      }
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
    happy += ((['happy', 'laugh', 'joy', 'party'].includes(mood) ? 1 : 0) - happy) * Math.min(1, dt * 7);
    talk *= 1 - Math.min(1, dt * 7);
    if (toSay && now > nextLetter) {
      nextLetter = now + 42;
      speak(toSay[0]);
      toSay = toSay.slice(1);
    }
    const [so, sw, sr] = now < said.until ? said.to : [0, 0, 0];
    said.open += (so - said.open) * Math.min(1, dt * 20);
    said.wide += (sw - said.wide) * Math.min(1, dt * 16);
    said.round += (sr - said.round) * Math.min(1, dt * 16);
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

    const cx0 = 0.5;
    const cy0 = 0.5;
    const inFur = Math.hypot(local.x - 0.5, local.y - 0.5) < 0.42;
    const speed = Math.hypot(local.vx, local.vy);
    if (inFur && speed > 0.6 && !drag) {
      petting = Math.min(1.6, petting + dt * speed * 0.35);
      if (petting > 1.2) {
        petting = 0;
        if (dust > 0.15) blow();
        else if (!sneezing && now - lastSneeze > 2500) emit(local.y > 0.6 ? 'tickle' : 'pet');
        if (local.y > 0.6 && listeners.tickle) setState('laugh', { holdMs: 1700 });
        else if (mood === 'idle' || mood === 'sleepy' || mood === 'curious') setState('happy', { holdMs: 1500 });
      }
    } else petting = Math.max(0, petting - dt * 0.6);
    local.vx *= 0.85;
    local.vy *= 0.85;

    // Rubbing a smudge takes it off, a bit at a time.
    if (inFur && speed > 0.5 && !drag && smudges.length) {
      for (let i = smudges.length - 1; i >= 0; i--) {
        const q = smudges[i];
        if (Math.hypot(local.x - cx0 - q.x, local.y - cy0 - q.y) > q.r + 0.045) continue;
        q.a -= dt * Math.min(5, speed) * 0.7;
        if (Math.random() < 0.4) puffOff(q, 1, 0.6);
        if (q.a <= 0.08) {
          puffOff(q, 6, 0.8);
          smudges.splice(i, 1);
          emit('rubbed', smudges.length);
        }
      }
    }
    const nose = Math.hypot(local.x - 0.5, local.y - 0.53);
    cross += ((nose < 0.075 && !drag ? 1 : 0) - cross) * Math.min(1, dt * 9);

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
        pluck(handful(drag.x, drag.y), drag.px, drag.py);
        emit('snap', left());
        if (!listeners.snap) {
          // nobody is directing this Halo (the chalkboard's, the one behind the name): he mends himself
          clearTimeout(mendTimer);
          mendTimer = setTimeout(() => regrow(3000), 7000);
        }
        puff = 1;
        squashV -= 8;
      }
    }
    shakeT *= 1 - Math.min(1, dt * 1.2);

    const S = size;
    const breathe = reduced ? 0 : Math.sin(now / 1500) * 0.02;
    const bob = reduced ? 0 : Math.sin(now / 900) * S * 0.008 - happy * Math.abs(Math.sin(now / 160)) * S * 0.02;
    const grip = drag && drag.moved && !drag.snapped ? 0.12 : 0;
    if (mood === 'cold' && !reduced) shakeT = Math.max(shakeT, 0.32);
    if (mood === 'rage' && !reduced) shakeT = Math.max(shakeT, 0.24);
    sag += ((mood === 'melt' ? 1 : 0) - sag) * Math.min(1, dt * 2);
    const cx = S / 2 + Math.sin(now / 32) * shakeT * S * 0.018 + pullX * S * grip;
    const cy = S / 2 + bob + m.lean * S * 0.02 + pullY * S * grip + sag * S * 0.07;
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
    updateTufts(dt, S, cx, cy);
    updateHands(now, dt, S, cx, cy);
    const count = simulateFur(now, dt, S, cx, cy, R, L);

    if (gl) drawFurGL(count, S, cx, cy, R);
    else drawFur2D(count, S, cx, cy, R);
    drawFace(now, dt, S, cx, cy);
    drawDust(now, dt, S, cx, cy);
    drawTufts(face, now, S, cx, cy);
    drawHands(now, S, cx, cy);
    drawPopcorn(face, now, dt, S, cx, cy);
  }

  /** Moves every strand and writes its ribbon into `verts`. Returns the vertex count. */
  function simulateFur(now, dt, S, cx, cy, R, L) {
    const sx = 1 + squash * 0.06 + sag * 0.3;
    const sy = 1 - squash * 0.06 - sag * 0.34;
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
      if (growing && f.fur < 1) f.fur = Math.min(1, f.fur + dt * growing * (0.5 + (s % 7) / 7));
      const x1 = f.x * cosY - f.z * sinY;
      const z1 = f.x * sinY + f.z * cosY;
      const y2 = f.y * cosT - z1 * sinT;
      const z2 = f.y * sinT + z1 * cosT;
      const rx = cx + x1 * R * sx;
      const ry = cy + y2 * R * sy;
      if (f.fur < 0.02) {
        tips[s * 2] = -1e4;
        continue;
      }
      const facing = 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - z2 * z2));
      const dl = Math.hypot(x1, y2) || 1;
      const dx = x1 / dl;
      const dy = y2 / dl;
      const curl = f.curl * look.curl;
      const ox = dx * Math.cos(curl) - dy * Math.sin(curl);
      const oy = dx * Math.sin(curl) + dy * Math.cos(curl);
      const len = L * (1 + (f.len - 1) * (1 - look.tidy * 0.8)) * facing * (0.25 + 0.75 * f.fur);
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
      const a0 = DEPTH_ALPHA[Math.max(depth, f.grab ? 2 : 0)] * boost * (1 + f.grab * 0.6) * Math.min(1, f.fur * 1.6);
      if (depth === 2 && s % 151 === 0) twinkles.push(t2x, t2y, s);

      // chalk near this strand colours it (seen best at the edge, where the fur isn't pure light)
      const fk = flushA * 0.85; // a flush runs out into the fur
      dyeR = 1 + (flushC[0] / 255 - 1) * fk;
      dyeG = 1 + (flushC[1] / 255 - 1) * fk;
      dyeB = 1 + (flushC[2] / 255 - 1) * fk;
      for (const q of smudges) {
        const qd = Math.hypot((rx - cx) / S - q.x, (ry - cy) / S - q.y) / (q.r * 1.7);
        if (qd > 1 || depth === 0) continue;
        const k = (1 - qd) * q.a;
        dyeR += (q.rgb[0] / 255 - dyeR) * k;
        dyeG += (q.rgb[1] / 255 - dyeG) * k;
        dyeB += (q.rgb[2] / 255 - dyeB) * k;
      }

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
    return n / FLOATS;
  }
  function put(n, x, y, a, across) {
    verts[n] = x;
    verts[n + 1] = y;
    verts[n + 2] = a;
    verts[n + 3] = across;
    verts[n + 4] = dyeR;
    verts[n + 5] = dyeG;
    verts[n + 6] = dyeB;
    return n + FLOATS;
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
    gl.uniform1f(glowLoc.b, Math.min(1, m.bright) * (1 - bare));
    gl.uniform1f(glowLoc.aura, (0.16 * m.bright + puff * 0.06) * (1 - bare * 0.55));
    gl.uniform3fv(glowLoc.tint, look.tint);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(glowLoc.p);

    // Fur
    gl.useProgram(furProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, furBuf);
    gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(furLoc.pos);
    gl.vertexAttribPointer(furLoc.pos, 2, gl.FLOAT, false, FLOATS * 4, 0);
    gl.enableVertexAttribArray(furLoc.aw);
    gl.vertexAttribPointer(furLoc.aw, 2, gl.FLOAT, false, FLOATS * 4, 8);
    gl.enableVertexAttribArray(furLoc.dye);
    gl.vertexAttribPointer(furLoc.dye, 3, gl.FLOAT, false, FLOATS * 4, 16);
    gl.uniform2f(furLoc.res, S, S);
    gl.uniform3fv(furLoc.tint, look.tint);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disableVertexAttribArray(furLoc.pos);
    gl.disableVertexAttribArray(furLoc.aw);
    gl.disableVertexAttribArray(furLoc.dye);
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
      c.moveTo(verts[v * FLOATS], verts[v * FLOATS + 1]);
      const last = (v + per - 1) * FLOATS;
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
      let p = handPose(mood, gesture, h.side, now, variant, now - gestureSince);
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

  // ---- losing its fur ---------------------------------------------------------------------
  const left = () => fur.reduce((n, f) => n + (f.fur > 0.5 ? 1 : 0), 0) / fur.length;
  /** A good third of the whole coat: what grows nearest to the hand. Three of these and it's bald. */
  function handful(x, y) {
    const near = [];
    for (let i = 0; i < fur.length; i++) if (fur[i].fur > 0.3) near.push([i, Math.hypot(tips[i * 2] / size - x, tips[i * 2 + 1] / size - y)]);
    return near.sort((a, b) => a[1] - b[1]).slice(0, Math.ceil(fur.length * 0.34)).map(([i]) => i);
  }
  /** Pull these strands out. They come off in tufts, at (px, py) or wherever they grew. */
  function pluck(ids, px, py) {
    growing = 0;
    const mine = ids.filter((i) => fur[i].fur > 0.3);
    const per = Math.max(4, Math.ceil(mine.length / 26));
    for (let k = 0; k < mine.length; k += per) {
      const i = mine[k];
      const held = px !== undefined;
      const x = held ? px + (Math.random() - 0.5) * 0.12 : tips[i * 2] / size;
      const y = held ? py + (Math.random() - 0.5) * 0.12 : tips[i * 2 + 1] / size;
      tufts.push({
        x: x < 0.12 ? 0.06 + Math.random() * 0.2 : x > 0.88 ? 0.94 - Math.random() * 0.2 : x,
        y: Math.max(0.05, Math.min(0.86, y)),
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.1 - Math.random() * 0.25,
        a: Math.random() * TAU,
        va: (Math.random() - 0.5) * 5,
        sway: Math.random() * TAU,
        floor: 0.885 + Math.random() * 0.065,
        lift: 0,
        hairs: tuftHairs(),
      });
    }
    for (const i of mine) fur[i].fur = 0;
    if (tufts.length > 110) tufts.splice(0, tufts.length - 110);
  }
  // Hairs that share a root and fan out, each with its own curl: [angle, length, curl]
  function tuftHairs(n = 17) {
    return Array.from({ length: n }, () => [(Math.random() + Math.random() - 1) * 1.15, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 1.5]);
  }
  function updateTufts(dt, S, cx, cy) {
    const target = Math.max(0, Math.min(1, (0.6 - left()) / 0.5));
    bare += (target - bare) * Math.min(1, dt * 6);
    for (let i = tufts.length - 1; i >= 0; i--) {
      const t = tufts[i];
      if (t.lift) {
        // picked up: into its arms
        t.lift = Math.min(1, t.lift + dt * 2.4);
        const k = t.lift * t.lift;
        t.x += (cx / S - t.x) * k;
        t.y += (cy / S + 0.17 - t.y) * k;
        t.a += dt * 6;
        if (t.lift >= 1) {
          tufts.splice(i, 1);
          bundle = Math.min(1, bundle + 0.03);
        }
        continue;
      }
      if (t.y >= t.floor) continue;
      // light as feathers: slow, and swinging on the way down
      t.sway += dt * 4.2;
      t.vy = Math.min(0.42, t.vy + dt * 0.9);
      t.vx *= 1 - dt * 1.6;
      t.x += (t.vx + Math.sin(t.sway) * 0.09) * dt;
      if (t.x < 0.07 || t.x > 0.93) t.vx = Math.sign(0.5 - t.x) * (0.1 + Math.random() * 0.3);
      t.y = Math.min(t.floor, t.y + t.vy * dt);
      t.a += (t.va * 0.4 + Math.cos(t.sway) * 1.2) * dt;
      if (t.y >= t.floor) t.a = Math.round(t.a / Math.PI) * Math.PI + (Math.random() - 0.5) * 0.5;
    }
  }
  function strokeHairs(ctx, S, hairs, len) {
    // soft and see-through, like the fur it came from: a wide faint pass, then a fine bright one
    for (const [wide, a] of [[0.012, 0.1], [0.0062, 0.34], [0.0032, 0.9]]) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = Math.max(0.5, S * wide);
      ctx.beginPath();
      for (const [ang, l, c] of hairs) {
        const x = Math.cos(ang) * len * l;
        const y = Math.sin(ang) * len * l;
        ctx.moveTo(-len * 0.35, 0);
        ctx.quadraticCurveTo(x * 0.45 - y * c * 0.5 - len * 0.2, y * 0.45 + x * c * 0.5, x - len * 0.35, y);
      }
      ctx.stroke();
    }
  }
  const armful = Array.from({ length: 30 }, (_, i) => [i * 2.399, tuftHairs(9)]);
  function drawTufts(ctx, now, S, cx, cy) {
    if (!tufts.length && bundle < 0.02) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    for (const t of tufts) {
      ctx.save();
      ctx.translate(t.x * S, t.y * S);
      ctx.rotate(t.a);
      strokeHairs(ctx, S, t.hairs, S * 0.1);
      ctx.restore();
    }
    if (bundle > 0.02) {
      // an armful of itself
      const r = S * (0.04 + 0.065 * bundle);
      ctx.translate(cx, cy + S * 0.185);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.25);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.6, 'rgba(240,240,246,0.7)');
      g.addColorStop(1, 'rgba(240,240,246,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
      for (const [a, hairs] of armful) {
        ctx.save();
        ctx.rotate(a + Math.sin(now / 420 + a) * 0.06);
        ctx.translate(r * 0.75, 0);
        strokeHairs(ctx, S, hairs, r * 0.85);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  /** What's under all that fur: only light. Soft, see-through, with sparks adrift in it. */
  function drawBare(ctx, now, S, cx, cy) {
    if (bare < 0.02) return;
    const r = S * 0.2 * look.size;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1 + squash * 0.06 + sag * 0.2, 1 - squash * 0.06 - sag * 0.25);
    ctx.globalCompositeOperation = 'lighter';
    const breath = 1 + Math.sin(now / 900) * 0.05;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.75 * breath);
    g.addColorStop(0, `rgba(214,226,255,${0.3 * bare})`);
    g.addColorStop(0.35, `rgba(200,216,255,${0.17 * bare})`);
    g.addColorStop(0.7, `rgba(190,208,255,${0.055 * bare})`);
    g.addColorStop(1, 'rgba(190,208,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    for (let i = 0; i < 54; i++) {
      const a = i * 2.399 + now / (5200 + (i % 7) * 900) * (i % 2 ? 1 : -1);
      const d = Math.sqrt((i + 0.5) / 54) * r * (1.12 + 0.1 * Math.sin(now / 1300 + i));
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(now / 700 + i * 1.7));
      const z = S * (0.006 + ((i * 13) % 7) * 0.0016);
      ctx.globalAlpha = bare * tw * 0.8;
      ctx.drawImage(glowSprite, Math.cos(a) * d - z, Math.sin(a) * d * 0.96 - z, z * 2, z * 2);
    }
    // the one hair that made it
    ctx.globalAlpha = bare;
    const w = Math.sin(now / 420) * 0.12;
    ctx.lineCap = 'round';
    for (const [lw, a] of [[0.02, 0.18], [0.0065, 1]]) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = S * lw;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.88);
      ctx.bezierCurveTo(-r * 0.08, -r * 1.22, r * (0.4 + w), -r * 1.34, r * (0.3 + w), -r * 1.08);
      ctx.stroke();
    }
    ctx.restore();
  }
  // ---- popcorn ------------------------------------------------------------------------------
  function piece(ctx, S, x, y, a, k = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const r = S * 0.025 * k;
    ctx.strokeStyle = 'rgba(70,45,10,0.85)';
    ctx.lineWidth = S * 0.006;
    const blobs = [[0, -0.7, 1], [0.8, 0.1, 0.95], [-0.75, 0.15, 1], [0.05, 0.75, 0.85]];
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? '#fff6dc' : 'rgba(70,45,10,0.85)';
      for (const [bx, by, z] of blobs) {
        ctx.beginPath();
        ctx.arc(bx * r, by * r, r * z + (pass ? 0 : S * 0.004), 0, TAU);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#f2b84b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function drawPopcorn(ctx, now, dt, S, cx, cy) {
    if (now < pinched) piece(ctx, S, handsW[1].x - S * 0.012, handsW[1].y - S * 0.012, 0.3);
    for (let i = popcorn.length - 1; i >= 0; i--) {
      const q = popcorn[i];
      q.a += dt * 9;
      if (q.home) {
        // up in an arc, and down into its mouth
        q.t += dt * 1000;
        const k = Math.min(1, q.t / q.ms);
        q.x = q.x0 + (cx / S + 0.002 - q.x0) * k;
        q.y = q.y0 + (cy / S + 0.055 - q.y0) * k - Math.sin(k * Math.PI) * 0.42;
        if (k >= 1) {
          popcorn.splice(i, 1);
          chew();
          continue;
        }
      } else {
        q.vy += 1.5 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.y > 1.1 || q.x < -0.2 || q.x > 1.2) {
          popcorn.splice(i, 1);
          continue;
        }
      }
      piece(ctx, S, q.x * S, q.y * S, q.a);
    }
  }
  /** Munch, munch: the mouth works and crumbs fall. */
  function chew(times = 5) {
    for (let i = 0; i < times * 2; i++) setTimeout(() => speak(i % 2 ? 'm' : 'a'), i * 125);
    for (let i = 0; i < 4; i++) flying.push({ x: (Math.random() - 0.5) * 0.05, y: 0.07, vx: (Math.random() - 0.5) * 0.35, vy: 0.05 + Math.random() * 0.15, s: 0.0035 + Math.random() * 0.003, life: 0.7, rgb: [255, 226, 150] });
  }
  /** One thing to do with popcorn: 'snack' eats it, 'toss' catches it in the mouth, 'throw' lets the screen have it. */
  function popcornBit(kind) {
    gesture = kind;
    gestureSince = performance.now();
    gestureUntil = Infinity;
    const later = (ms, fn) => setTimeout(() => gesture === kind && fn(), ms);
    const from = () => ({ x: handsW[1].x / size, y: handsW[1].y / size, a: 0 });
    later(330, () => (pinched = performance.now() + (kind === 'snack' ? 640 : kind === 'toss' ? 210 : 420)));
    if (kind === 'snack') later(970, () => chew());
    if (kind === 'toss') {
      later(560, () => {
        const f = from();
        popcorn.push({ ...f, x0: f.x, y0: f.y, home: true, t: 0, ms: 950 });
        lookUntil = performance.now() + 950;
        gaze.tx = 0.15;
        gaze.ty = -1;
      });
    }
    if (kind === 'throw') later(760, () => { for (let i = 0; i < 3; i++) popcorn.push({ ...from(), vx: -1 - Math.random() * 0.6, vy: -0.75 - Math.random() * 0.35 }); });
  }

  /** Everything left falls off. */
  function pluckAll() {
    pluck(fur.map((_, i) => i).sort(() => Math.random() - 0.5));
    puff = 0;
    squashV += 5;
  }
  /** It picks its fur up off the floor, tuft by tuft. */
  async function gather(ms = 2400) {
    const all = tufts.filter((t) => !t.lift).sort(() => Math.random() - 0.5);
    gesture = 'gather';
    gestureUntil = Infinity;
    for (const t of all) {
      t.lift = 0.01;
      lookUntil = performance.now() + 300;
      gaze.tx = Math.max(-1, Math.min(1, (t.x - 0.5) * 3));
      gaze.ty = 1;
      await new Promise((r) => setTimeout(r, ms / Math.max(1, all.length)));
    }
    await new Promise((r) => setTimeout(r, 480));
    gesture = 'carry';
  }
  /** The fur grows back over about ms. 0: at once. */
  function regrow(ms = 6000) {
    bundle = 0;
    if (gesture === 'carry' || gesture === 'gather') gesture = null;
    tufts.length = 0;
    if (!ms) for (const f of fur) f.fur = 1;
    else growing = 1600 / ms;
  }

  /** Stick arms with three-fingered hands: a white line with a dark edge.
   *  The arms are drawn on a canvas *under* the fur, so they grow out of it at the sides
   *  and the fur glows over their roots. A hand that touches the face or head is drawn a
   *  second time on top, so its fingers stay visible over the fur. */
  function drawHands(now, S, cx, cy) {
    arms.setTransform(dpr, 0, 0, dpr, 0, 0);
    arms.clearRect(0, 0, S, S);
    drawBare(arms, now, S, cx, cy);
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
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillStyle = p.rgb ? `rgb(${p.rgb.map(Math.round)})` : 'rgba(120,112,104,0.9)';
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

  /** One mouth for every feeling: it bends (smile), opens, widens, goes crooked and talks. */
  function drawMouth(ctx, now, S, mx, my) {
    const chuckle = mood === 'laugh' || mood === 'joy' ? 0.78 + 0.22 * Math.sin(now / 62) : 1;
    const open = Math.min(1, Math.max(m.open * chuckle, said.open));
    const round = said.round * 0.6;
    const smile = Math.max(-1, Math.min(1, m.smile * (1 - round) + look.smile * 0.6));
    const wide = Math.max(m.wide, said.wide) + Math.max(0, smile) * 0.3;
    const w = S * (0.0165 + 0.018 * wide) * (1 - round * 0.75);
    const bend = smile * S * (0.0105 + 0.011 * wide);
    const lift = m.skew * S * 0.0065; // the right corner goes up in a smirk
    const lx = mx - w;
    const rx = mx + w;
    const ly = my - bend * 0.5 + lift * 0.35;
    const ry = my - bend * 0.5 - lift;
    const drop0 = open * S * (0.05 + 0.014 * wide);
    ctx.beginPath();
    if (open < 0.07) {
      ctx.lineWidth = S * 0.0108;
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(mx - lift * 0.6, my + bend * 1.35, rx, ry);
      ctx.stroke();
      if (m.skew > 0.6) {
        // a dimple at the raised corner
        ctx.lineWidth = S * 0.007;
        ctx.beginPath();
        ctx.moveTo(rx + S * 0.002, ry - S * 0.006);
        ctx.quadraticCurveTo(rx + S * 0.007, ry, rx + S * 0.002, ry + S * 0.006);
        ctx.stroke();
      }
    } else {
      // upper lip: flat for a smile, arched for a wail; lower lip hangs by how open it is
      const up = my + (smile > 0 ? bend * 0.7 : bend * 1.3) - round * drop0 * 0.4;
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(mx, up, rx, ry);
      ctx.bezierCurveTo(rx + w * 0.08, ry + drop0 * 1.15, lx - w * 0.08, ly + drop0 * 1.15, lx, ly);
      ctx.closePath();
      ctx.lineWidth = S * 0.007;
      ctx.fill();
      ctx.stroke();
      if (open > 0.35) {
        ctx.save();
        ctx.clip();
        if (smile > 0.5 && open > 0.55) {
          ctx.fillStyle = 'rgba(255,255,255,0.95)'; // top teeth
          ctx.fillRect(mx - w * 0.7, my - S * 0.02, w * 1.4, S * 0.02 + bend * 0.25 + drop0 * 0.1);
        }
        ctx.fillStyle = 'rgba(228,96,114,0.96)';
        ctx.beginPath();
        ctx.ellipse(mx, my + drop0 * 0.92, w * 0.7, drop0 * 0.42, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    if (m.tongue > 0.15 && talk < 0.2) {
      // out in the middle for "yuck", at the corner when it's concentrating
      const yuck = ['yuck', 'goofy', 'hot'].includes(mood);
      const tx = yuck ? mx : mx + w * 0.55;
      const ty = my + (yuck ? drop0 * 0.62 : bend * 0.35);
      const tw = S * 0.0105 * (yuck ? 1.25 : 1);
      const th = S * 0.02 * m.tongue * (yuck ? 1.25 : 0.85 + 0.12 * Math.sin(now / 210));
      ctx.fillStyle = 'rgb(236,112,132)';
      ctx.strokeStyle = 'rgba(8,8,10,0.8)';
      ctx.lineWidth = S * 0.0045;
      ctx.beginPath();
      ctx.moveTo(tx - tw, ty);
      ctx.bezierCurveTo(tx - tw, ty + th * 1.25, tx + tw, ty + th * 1.25, tx + tw, ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx, ty + th * 0.1);
      ctx.lineTo(tx, ty + th * 0.55);
      ctx.stroke();
    }
  }

  function drawFlush(ctx, dt, S, cx, cy) {
    const st = STYLE[mood];
    if (st?.flush) flushC = st.flush;
    flushA += ((st?.flush ? st.soft ?? 0.8 : 0) - flushA) * Math.min(1, dt * 5);
    if (flushA < 0.02) return;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.33);
    g.addColorStop(0, `rgba(${flushC},${0.5 * flushA})`);
    g.addColorStop(0.55, `rgba(${flushC},${0.62 * flushA})`);
    g.addColorStop(1, `rgba(${flushC},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - S * 0.35, cy - S * 0.35, S * 0.7, S * 0.7);
  }

  /** Eyes with a shape of their own. Returns false to draw the usual one. */
  function drawEyes(ctx, now, S, kind, side, x, y, ew, eh, ink) {
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineWidth = S * 0.0155;
    if (kind === 'shut') {
      ctx.beginPath();
      ctx.moveTo(x - ew * 0.6, y - ew * 0.05);
      ctx.quadraticCurveTo(x, y + ew * 0.62, x + ew * 0.6, y - ew * 0.05);
      ctx.stroke();
      return true;
    }
    if (kind === 'squeeze') {
      ctx.beginPath();
      ctx.moveTo(x + side * ew * 0.5, y - ew * 0.45);
      ctx.lineTo(x - side * ew * 0.4, y);
      ctx.lineTo(x + side * ew * 0.5, y + ew * 0.45);
      ctx.stroke();
      return true;
    }
    if (kind === 'star') {
      const k = ew * (0.92 + 0.08 * Math.sin(now / 140));
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5 + Math.sin(now / 420) * 0.12;
        const r = i % 2 ? k * 0.48 : k;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.lineWidth = S * 0.007;
      ctx.fillStyle = 'rgb(255,196,40)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,70,0,0.9)';
      ctx.stroke();
      return true;
    }
    if (kind === 'uneven' || kind === 'roll') {
      // the whites show: one eye too big, or both looking for patience on the ceiling
      const z = kind === 'uneven' ? (side === 1 ? 1.4 : 0.92) : 1.12;
      const w = ew * 0.62 * z;
      const h = ew * 0.7 * z;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, TAU);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = S * 0.0085;
      ctx.stroke();
      const a = kind === 'uneven' ? now / 260 * side + side : -Math.PI / 2 + Math.sin(now / 520) * 1.15;
      const far = kind === 'uneven' ? 0.38 : 0.5;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * w * far, y + Math.sin(a) * h * far, w * (kind === 'uneven' ? 0.42 : 0.46), 0, TAU);
      ctx.fill();
      return true;
    }
    if (kind === 'plead') {
      const w = ew * 0.78;
      const h = ew * 0.92;
      ctx.beginPath();
      ctx.ellipse(x, y + S * 0.004, w, h, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      const sh = Math.sin(now / 190 + side) * ew * 0.035;
      for (const [ox, oy, r] of [[0.26, -0.4, 0.3], [-0.3, 0.12, 0.15], [0.18, 0.42, 0.11]]) {
        ctx.beginPath();
        ctx.arc(x + ox * w + sh, y + oy * h + sh * 0.6, w * r, 0, TAU);
        ctx.fill();
      }
      // tears gathering along the lower lid
      ctx.fillStyle = 'rgba(140,205,250,0.9)';
      ctx.beginPath();
      ctx.ellipse(x, y + h * 0.86, w * 0.72, h * 0.17, 0, 0, TAU);
      ctx.fill();
      return true;
    }
    if (kind === 'peek') {
      if (side === 1) return false;
      ctx.beginPath();
      ctx.moveTo(x - ew * 0.5, y);
      ctx.lineTo(x + ew * 0.5, y);
      ctx.stroke();
      return true;
    }
    return false;
  }

  function drawMouthShape(ctx, now, S, kind, mx, my) {
    ctx.lineWidth = S * 0.0105;
    ctx.beginPath();
    if (kind === 'teeth') {
      const chatter = mood === 'cold' ? Math.sin(now / 24) * S * 0.0035 : 0;
      const w = S * 0.088;
      const h = S * 0.036 + chatter;
      ctx.roundRect(mx - w / 2, my - h * 0.35, w, h, h * 0.42);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = S * 0.0085;
      ctx.stroke();
      ctx.lineWidth = S * 0.0045;
      ctx.beginPath();
      ctx.moveTo(mx - w * 0.47, my + h * 0.15);
      ctx.lineTo(mx + w * 0.47, my + h * 0.15);
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(mx + i * w * 0.18, my - h * 0.32);
        ctx.lineTo(mx + i * w * 0.18, my + h * 0.62);
      }
      ctx.stroke();
    } else if (kind === 'zip') {
      const w = S * 0.082;
      ctx.lineWidth = S * 0.0065;
      ctx.moveTo(mx - w / 2, my);
      ctx.lineTo(mx + w / 2, my);
      for (let i = 0; i < 8; i++) {
        const x = mx - w / 2 + (i / 7) * w;
        ctx.moveTo(x, my - S * 0.0085);
        ctx.lineTo(x, my + S * 0.0085);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgb(176,182,196)';
      ctx.beginPath();
      ctx.roundRect(mx + w / 2 - S * 0.004, my - S * 0.007, S * 0.015, S * 0.029, S * 0.006);
      ctx.fill();
      ctx.lineWidth = S * 0.0045;
      ctx.stroke();
    } else if (kind === 'wavy') {
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        ctx.lineTo(mx - S * 0.036 + t * S * 0.072, my + Math.sin(t * TAU * 1.75 + now / 260) * S * 0.0065);
      }
      ctx.stroke();
    } else if (kind === 'kiss') {
      const k = S * 0.0145 * (1 + 0.1 * Math.sin(now / 150));
      ctx.moveTo(mx - k * 0.5, my - k);
      ctx.bezierCurveTo(mx + k * 1.15, my - k * 1.1, mx + k * 1.05, my, mx - k * 0.05, my);
      ctx.bezierCurveTo(mx + k * 1.05, my, mx + k * 1.15, my + k * 1.1, mx - k * 0.5, my + k);
      ctx.stroke();
    }
  }

  /** Things around the head. (x, y) offsets are in sizes, so they scale with Halo. */
  function drawFx(ctx, now, S, fx, cx, cy, ex, ey, sep, ew) {
    const t0 = now - moodSince;
    const pop = Math.min(1, t0 / 260);
    const spring = pop < 1 ? 1 - Math.cos(pop * 5) * (1 - pop) : 1;
    const eyeY = cy + ey;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    if (fx === 'tears' || fx === 'joytears') {
      if (fx === 'tears') {
        // two rivers
        for (const side of [-1, 1]) {
          const x = cx + side * sep + ex;
          const w = S * 0.017;
          const wob = (k) => Math.sin(now / 95 + k * 2 + side) * S * 0.004;
          const g = ctx.createLinearGradient(0, eyeY, 0, eyeY + S * 0.2);
          g.addColorStop(0, 'rgba(110,190,250,0.95)');
          g.addColorStop(1, 'rgba(110,190,250,0.15)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x - w, eyeY + S * 0.018);
          ctx.quadraticCurveTo(x - w * 1.5 + wob(1), eyeY + S * 0.1, x - w * 1.6 + side * S * 0.014, eyeY + S * 0.2 * pop);
          ctx.lineTo(x + w * 1.6 + side * S * 0.014, eyeY + S * 0.2 * pop);
          ctx.quadraticCurveTo(x + w * 1.5 + wob(2), eyeY + S * 0.1, x + w, eyeY + S * 0.018);
          ctx.fill();
        }
      } else {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(cx + side * (sep + S * 0.05) + ex, eyeY + S * 0.018);
          ctx.rotate(side * -0.95);
          drop(ctx, S, 0, 0, S * 0.0175 * spring * (1 + 0.08 * Math.sin(now / 80)), 1);
          ctx.restore();
        }
        for (let i = 0; i < 4; i++) {
          const t = ((now / 620 + i * 0.25) % 1);
          const side = i % 2 ? 1 : -1;
          drop(ctx, S, cx + side * (sep + S * (0.06 + t * 0.13)), eyeY + S * (0.01 - t * 0.09 + t * t * 0.2), S * 0.0075, 1 - t);
        }
      }
    } else if (fx === 'kiss') {
      const t = (t0 % 1700) / 1700;
      if (t > 0.2) heart(ctx, cx + S * (0.12 + (t - 0.2) * 0.32), cy + S * (0.06 - (t - 0.2) * 0.3) + Math.sin(t * 12) * S * 0.008, S * (0.018 + t * 0.018), Math.min(1, (1 - t) * 3));
    } else if (fx === 'zzz') {
      ctx.fillStyle = 'rgba(190,205,255,1)';
      for (let i = 0; i < 3; i++) {
        const t = (now / 2600 + i / 3) % 1;
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.font = `700 ${S * (0.032 + t * 0.04)}px 'Geist Variable', system-ui, sans-serif`;
        ctx.fillText('z', cx + S * (0.12 + t * 0.14) + Math.sin(t * 7) * S * 0.012, cy - S * (0.13 + t * 0.2));
      }
    } else if (fx === 'shades' || fx === 'glasses') {
      const dark = fx === 'shades';
      const slide = dark ? (1 - Math.min(1, t0 / 420)) ** 2 * -S * 0.16 : 0; // the shades drop into place
      const y = eyeY + slide;
      const w = ew * (dark ? 1.55 : 1.3);
      const h = ew * (dark ? 1.15 : 1.3);
      ctx.strokeStyle = 'rgba(10,10,14,0.97)';
      ctx.lineWidth = S * (dark ? 0.011 : 0.009);
      for (const side of [-1, 1]) {
        const x = cx + side * sep * 1.02 + ex;
        ctx.beginPath();
        if (dark) ctx.roundRect(x - w / 2, y - h * 0.48, w, h, [w * 0.16, w * 0.16, w * 0.46, w * 0.46]);
        else ctx.ellipse(x, y, w * 0.6, h * 0.6, 0, 0, TAU);
        if (dark) {
          ctx.fillStyle = 'rgba(12,12,18,0.98)';
          ctx.fill();
          const g = ((now / 2400) % 1) * 1.8 - 0.4;
          ctx.save();
          ctx.clip();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = S * 0.009;
          ctx.beginPath();
          ctx.moveTo(x - w / 2 + g * w, y - h * 0.5);
          ctx.lineTo(x - w / 2 + g * w - w * 0.3, y + h * 0.55);
          ctx.stroke();
          ctx.restore();
          ctx.strokeStyle = 'rgba(10,10,14,0.97)';
          ctx.lineWidth = S * 0.011;
        } else {
          ctx.fillStyle = 'rgba(180,215,255,0.16)';
          ctx.fill();
        }
        ctx.stroke();
        ctx.beginPath(); // the arm
        ctx.moveTo(x + side * w * (dark ? 0.5 : 0.6), y - h * (dark ? 0.3 : 0.05));
        ctx.lineTo(x + side * w * 0.98, y - h * (dark ? 0.36 : 0.16));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx + ex - sep * 0.42, y - h * (dark ? 0.32 : 0.04));
      ctx.quadraticCurveTo(cx + ex, y - h * (dark ? 0.42 : 0.24), cx + ex + sep * 0.42, y - h * (dark ? 0.32 : 0.04));
      ctx.stroke();
    } else if (fx === 'monocle') {
      const x = cx + sep + ex;
      const r = ew * 0.86;
      ctx.strokeStyle = 'rgb(196,150,56)';
      ctx.lineWidth = S * 0.0095;
      ctx.beginPath();
      ctx.arc(x, eyeY, r, 0, TAU);
      ctx.fillStyle = 'rgba(190,220,255,0.18)';
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = S * 0.0045;
      ctx.beginPath();
      ctx.moveTo(x + r * 0.7, eyeY + r * 0.7);
      ctx.quadraticCurveTo(x + r * 1.5 + Math.sin(now / 500) * S * 0.008, eyeY + S * 0.1, x + r * 0.7, eyeY + S * 0.17);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(x, eyeY, r * 0.72, -2.5, -1.8);
      ctx.stroke();
    } else if (fx === 'steam') {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const t = (now / 720 + i / 4 + (side > 0 ? 0.12 : 0)) % 1;
          const g = S * (0.02 + t * 0.045);
          ctx.globalAlpha = 0.75 * (1 - t);
          ctx.drawImage(glowSprite, cx + side * S * (0.2 + t * 0.2) - g, cy - S * (0.1 + t * 0.1) - g, g * 2, g * 2);
        }
      }
    } else if (fx === 'blown') {
      // the top of its head goes off
      const t = (t0 % 2200) / 2200;
      const hue = ['255,196,60', '255,120,50', '255,240,190', '230,80,50'];
      for (let i = 0; i < 26; i++) {
        const a = -Math.PI / 2 + ((i / 25) - 0.5) * 1.9;
        const d = (0.14 + ((i * 37) % 11) / 60) * (1 - (1 - t) ** 3);
        ctx.fillStyle = `rgba(${hue[i % 4]},${1 - t})`;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * S * (0.13 + d), cy - S * 0.09 + Math.sin(a) * S * (0.13 + d) + t * t * S * 0.1, S * (0.013 + ((i * 13) % 5) * 0.003) * (1 - t * 0.5), 0, TAU);
        ctx.fill();
      }
      const g = S * (0.11 + t * 0.13);
      ctx.globalAlpha = 0.85 * (1 - t);
      ctx.drawImage(glowSprite, cx - g, cy - S * 0.24 - g, g * 2, g * 2);
    } else if (fx === 'ice') {
      // icicles from its chin and flakes around it
      ctx.fillStyle = 'rgba(214,238,255,0.95)';
      ctx.strokeStyle = 'rgba(70,130,200,0.8)';
      ctx.lineWidth = S * 0.004;
      [[-0.085, 0.045], [-0.05, 0.065], [0.045, 0.06], [0.08, 0.04]].forEach(([ox, len]) => {
        ctx.beginPath();
        ctx.moveTo(cx + S * (ox - 0.012), cy + S * 0.125);
        ctx.lineTo(cx + S * (ox + 0.012), cy + S * 0.125);
        ctx.lineTo(cx + S * ox, cy + S * (0.125 + len * spring));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      ctx.strokeStyle = 'rgba(200,230,255,1)';
      ctx.lineWidth = S * 0.0045;
      for (let i = 0; i < 6; i++) {
        const t = (now / 3400 + i / 6) % 1;
        const x = cx + S * (((i * 0.37) % 0.7) - 0.35) + Math.sin(t * 9 + i) * S * 0.014;
        const y = cy - S * 0.32 + t * S * 0.6;
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.9;
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3 + t * 2;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(a) * S * 0.013, y - Math.sin(a) * S * 0.013);
          ctx.lineTo(x + Math.cos(a) * S * 0.013, y + Math.sin(a) * S * 0.013);
          ctx.stroke();
        }
      }
    } else if (fx === 'sweat') {
      for (let i = 0; i < 4; i++) {
        const t = (now / 1500 + i / 4) % 1;
        const side = i % 2 ? 1 : -1;
        drop(ctx, S, cx + side * S * (0.12 + (i > 1 ? 0.03 : 0)), cy - S * 0.12 + t * S * 0.17, S * 0.0115, Math.sin(t * Math.PI));
      }
    } else if (fx === 'blush') {
      for (const side of [-1, 1]) {
        const x = cx + side * sep * 1.5 + ex;
        const y = eyeY + S * 0.05;
        const g = ctx.createRadialGradient(x, y, 0, x, y, S * 0.055);
        g.addColorStop(0, `rgba(255,70,90,${0.75 * pop})`);
        g.addColorStop(1, 'rgba(255,70,90,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - S * 0.06, y - S * 0.06, S * 0.12, S * 0.12);
      }
    } else if (fx === 'party') {
      // a paper horn rolling in and out, and confetti
      const k = 0.35 + 0.65 * Math.abs(Math.sin(now / 330));
      const x0 = cx + ex * 0.7;
      const y0 = eyeY + S * 0.066;
      ctx.strokeStyle = 'rgb(240,90,120)';
      ctx.lineWidth = S * 0.022;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + S * 0.17 * k, y0 + S * 0.035 * k);
      ctx.stroke();
      ctx.setLineDash([S * 0.014, S * 0.02]);
      ctx.strokeStyle = 'rgb(255,214,90)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = S * 0.011;
      ctx.strokeStyle = 'rgb(240,90,120)';
      ctx.beginPath();
      ctx.arc(x0 + S * 0.17 * k, y0 + S * 0.035 * k - S * 0.017, S * 0.017 * (1.25 - k * 0.6), Math.PI / 2, Math.PI * 2.1, true);
      ctx.stroke();
      const cols = ['#ffd65a', '#ff5a8c', '#5ac8ff', '#8ce86a', '#b48cff'];
      for (let i = 0; i < 18; i++) {
        const t = (now / 2100 + i * 0.137) % 1;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - t) * 3);
        ctx.translate(cx + S * (((i * 0.171) % 0.84) - 0.42), cy - S * 0.42 + t * S * 0.8);
        ctx.rotate(now / 240 + i);
        ctx.fillStyle = cols[i % 5];
        ctx.fillRect(-S * 0.008, -S * 0.004, S * 0.016, S * 0.008 * Math.abs(Math.cos(now / 170 + i)) + 1);
        ctx.restore();
      }
    } else if (fx === 'ring') {
      // its own name, at last: a halo
      const y = cy - S * (0.275 + 0.008 * Math.sin(now / 520)) - (1 - pop) * S * 0.08;
      ctx.globalAlpha = pop;
      for (const [w, a] of [[0.042, 0.16], [0.024, 0.4], [0.0105, 1]]) {
        ctx.strokeStyle = `rgba(255,222,130,${a})`;
        ctx.lineWidth = S * w;
        ctx.beginPath();
        ctx.ellipse(cx, y, S * 0.115, S * 0.03, 0, 0, TAU);
        ctx.stroke();
      }
    } else if (fx === 'horns') {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * S * 0.112, cy - S * 0.155);
        ctx.scale(side * spring, spring);
        ctx.fillStyle = 'rgb(150,52,215)';
        ctx.strokeStyle = 'rgba(30,8,50,0.9)';
        ctx.lineWidth = S * 0.006;
        ctx.beginPath();
        ctx.moveTo(-S * 0.026, S * 0.01);
        ctx.quadraticCurveTo(S * 0.0, -S * 0.05, S * 0.052, -S * 0.098);
        ctx.quadraticCurveTo(S * 0.062, -S * 0.03, S * 0.03, S * 0.022);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function heart(ctx, x, y, k, alpha) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = 'rgb(236,64,104)';
    ctx.beginPath();
    ctx.moveTo(x, y + k * 0.85);
    ctx.bezierCurveTo(x - k * 1.5, y - k * 0.1, x - k * 0.7, y - k * 1.15, x, y - k * 0.35);
    ctx.bezierCurveTo(x + k * 0.7, y - k * 1.15, x + k * 1.5, y - k * 0.1, x, y + k * 0.85);
    ctx.fill();
    ctx.restore();
  }

  function drop(ctx, S, x, y, r, alpha) {
    if (alpha <= 0 || r <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = 'rgb(120,190,245)';
    ctx.strokeStyle = 'rgba(30,70,120,0.75)';
    ctx.lineWidth = S * 0.0035;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.7);
    ctx.bezierCurveTo(x + r * 0.5, y - r * 0.7, x + r, y - r * 0.2, x + r, y + r * 0.2);
    ctx.arc(x, y + r * 0.2, r, 0, Math.PI);
    ctx.bezierCurveTo(x - r, y - r * 0.2, x - r * 0.5, y - r * 0.7, x, y - r * 1.7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawSmudges(ctx, S, cx, cy) {
    for (const q of smudges) {
      const sprite = chalkSprite(q.rgb, q.kind);
      const r = q.r * S * 1.5;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, q.a));
      ctx.translate(cx + q.x * S, cy + q.y * S);
      ctx.rotate(q.kind === 'fingers' ? -0.5 + Math.sin(q.rot) * 0.4 : q.rot);
      ctx.scale(q.kind === 'fingers' ? 1 : q.sx, 1);
      ctx.drawImage(sprite, -r, -r, r * 2, r * 2);
      ctx.restore();
    }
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

    // Bald, there is no white to draw a dark face on: the face itself is light.
    const ghost = bare > 0.5;
    const ink = ghost ? 'rgba(255,255,255,0.97)' : 'rgba(8,8,10,0.92)';
    // Head tilt (dizzy wobbles), applied to the whole face.
    const tilt = m.tilt + (mood === 'dizzy' ? Math.sin(now / 180) * 0.16 : 0);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.translate(-cx, -cy);

    drawFlush(ctx, dt, S, cx, cy);
    drawSmudges(ctx, S, cx, cy);
    const style = STYLE[mood] || {};

    const ex = gaze.x * S * 0.05 * (1 - cross * 0.8);
    const ey = gaze.y * S * 0.035 - S * 0.015;
    const sep = S * 0.07;
    const ew = S * 0.05 * m.eye * look.eye;
    const lid = Math.min(1, m.lid + look.lid);
    const open = (1 - blink * 0.92) * (1 - m.droop * 0.4) * (1 - lid * 0.85);
    const eh = S * 0.066 * m.eye * look.eye * open;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const x = cx + side * (sep - cross * S * 0.02) + ex;
      const y = cy + ey + cross * S * 0.008;
      // brows: raised, worried (inner ends up) and quizzical (one higher)
      const by = y - S * 0.066 * Math.max(0.75, m.eye) - m.browY * S * 0.026 - (side === 1 ? m.asym * S * 0.022 : 0);
      const inner = (m.browTilt + look.brow * 0.7) * S * 0.014;
      ctx.strokeStyle = ink;
      ctx.lineWidth = S * 0.0095;
      ctx.beginPath();
      ctx.moveTo(x + side * ew * 0.6, by + S * 0.004 + inner * 0.45); // outer end
      ctx.quadraticCurveTo(x, by - S * 0.014 * (1 - Math.min(0.7, Math.abs(m.browTilt) * 0.5)), x - side * ew * 0.55, by + S * 0.002 - inner); // inner end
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
      if (style.eyes && drawEyes(ctx, now, S, style.eyes, side, x, y, ew, eh, ink)) continue;
      if (mood === 'love' && now - moodSince > 120) {
        const k = ew * 0.86 * (1 + 0.1 * Math.sin(now / 130));
        ctx.fillStyle = 'rgb(232,72,110)';
        ctx.beginPath();
        ctx.moveTo(x, y + k * 0.85);
        ctx.bezierCurveTo(x - k * 1.5, y - k * 0.1, x - k * 0.7, y - k * 1.15, x, y - k * 0.35);
        ctx.bezierCurveTo(x + k * 0.7, y - k * 1.15, x + k * 1.5, y - k * 0.1, x, y + k * 0.85);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(x - k * 0.42, y - k * 0.38, k * 0.2, k * 0.13, -0.6, 0, TAU);
        ctx.fill();
        continue;
      }
      if (happy > 0.5 || m.arc > 0.5 || (side === 1 && m.wink > 0.5)) {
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
      // lids: rubbed out of the eye, from above (slanted) and from below
      if ((m.cut > 0.03 || m.cheek > 0.03) && eh > S * 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(x, y, ew * 0.56, eh * 0.56, 0, 0, TAU);
        ctx.clip(); // only the eye: never the brow above it
        ctx.globalCompositeOperation = 'destination-out';
        if (m.cut > 0.03) {
          ctx.save();
          ctx.translate(x, y - eh * 0.56 + eh * m.cut);
          ctx.rotate(side * -m.cutTilt);
          ctx.fillRect(-ew, -eh, ew * 2, eh);
          ctx.restore();
        }
        if (m.cheek > 0.03) {
          ctx.beginPath();
          ctx.ellipse(x, y + eh * (0.95 - m.cheek * 0.55), ew * 0.95, eh * 0.5, 0, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        if (m.cut > 0.1) {
          ctx.save();
          ctx.translate(x, y - eh * 0.56 + eh * m.cut);
          ctx.rotate(side * -m.cutTilt);
          ctx.strokeStyle = ink;
          ctx.lineWidth = S * 0.009;
          ctx.beginPath();
          ctx.moveTo(-ew * 0.58, 0);
          ctx.lineTo(ew * 0.58, 0);
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = ink;
        }
      }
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
        const hx = x + ew * 0.16 + gaze.x * ew * 0.08 - side * cross * ew * 0.16;
        const hy = y - eh * 0.2 + eh * Math.max(0, m.cut - 0.15) * 0.9 + cross * eh * 0.12;
        ctx.fillStyle = ghost ? 'rgba(12,14,22,0.92)' : 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        if (look.eyes === 'sparkle' || mood === 'amazed') {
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
        if (look.eyes === 'glossy' || look.eyes === 'sparkle' || ['amazed', 'sad', 'worried'].includes(mood)) {
          ctx.beginPath();
          ctx.arc(x - ew * 0.18, y + eh * 0.22, ew * 0.08, 0, TAU);
          ctx.fill();
        }
      }
    }
    // Cheeks: two soft grey blushes when happy or shy
    if (mood === 'sad' && now - moodSince > 700) {
      const t = ((now - moodSince - 700) % 2100) / 2100;
      drop(ctx, S, cx - sep * 1.12 + ex, cy + ey + S * (0.035 + t * t * 0.13), S * 0.011 * Math.min(1, t * 5), 1 - Math.max(0, t - 0.75) * 4);
    }
    if (style.fx) drawFx(ctx, now, S, style.fx, cx, cy, ex, ey, sep, ew);
    if ((mood === 'worried' || mood === 'effort') && now - moodSince > 250) {
      const t = ((now - moodSince) % 1500) / 1500;
      drop(ctx, S, cx + S * 0.135, cy - S * (0.105 - t * 0.055), S * 0.012, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    }
    const blush = Math.max(happy, ['shy', 'love', 'laugh', 'proud', 'wink', 'joy', 'kiss', 'giggle', 'party', 'angel', 'calm', 'plead', 'starstruck'].includes(mood) ? 1 : 0, look.blush);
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
    ctx.fillStyle = ctx.strokeStyle = ghost ? 'rgba(255,255,255,0.95)' : 'rgba(8,8,10,0.85)';
    const voice = globalThis.__haloMouth; // [how open, how wide], from a recorded voice (lab/film)
    if (voice && voice[0] > 0.07) {
      const [o, wide] = voice, round = m.o > 0.4;
      const w = S * (round ? 0.015 + 0.007 * o : 0.013 + 0.015 * wide + 0.004 * o), h = S * (0.004 + (round ? 0.034 : 0.027) * o);
      ctx.beginPath();
      if (happy > 0.4) {
        // an open smile: flat on top, round below
        ctx.moveTo(mx - w * 1.15, my - S * 0.004);
        ctx.quadraticCurveTo(mx, my + S * 0.001, mx + w * 1.15, my - S * 0.004);
        ctx.bezierCurveTo(mx + w * 1.05, my + h * 1.45, mx - w * 1.05, my + h * 1.45, mx - w * 1.15, my - S * 0.004);
      } else ctx.ellipse(mx, my + h * 0.35, w, h, 0, 0, TAU);
      ctx.fill();
      if (o > 0.45) {
        // the tongue
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(225,95,110,0.95)';
        ctx.beginPath();
        ctx.ellipse(mx, my + h * (happy > 0.4 ? 1.12 : 1.15), w * 0.72, h * 0.5, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    } else if (style.mouth && talk < 0.15) drawMouthShape(ctx, now, S, style.mouth, mx, my);
    else if (mood === 'dizzy') {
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
    } else if (m.o > 0.4 && talk < 0.15) {
      ctx.beginPath();
      ctx.ellipse(mx, my + S * 0.006, S * 0.014 * m.o, S * 0.019 * m.o, 0, 0, TAU);
      ctx.fill();
    } else if (['angry', 'effort'].includes(mood) && talk < 0.15 && m.wide > 0.3) {
      // gritted teeth
      const w = S * 0.052;
      const h = S * 0.021;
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
    } else drawMouth(ctx, now, S, mx, my);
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
    moodSince = t - 260; // so what comes with the mood (tears, stars, a kiss) is well under way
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
    popcorn: popcornBit,
    /** Chalk on its face and fur, and the little scene where it cleans itself. */
    /** Fur: how much is left (0…1), all of it off, picked up, and grown back. */
    get furLeft() {
      return left();
    },
    pluckAll,
    gather,
    regrow,
    smudge,
    cleanUp,
    /** Drop everything if it was in the middle of cleaning itself. */
    stopCleaning() {
      washing++;
      if (gesture === 'scrub' || gesture === 'see-hands') gesture = null;
    },
    get smudges() {
      return smudges.length;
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
    /** A short gesture on top of the mood: 'wave', 'point', 'point-right', 'point-down', 'hold', 'hold-right', 'chalk', 'chalk-left', 'wipe', 'scrub', 'see-hands', 'high-five' or 'hide'. */
    gesture(name, ms = 1800) {
      gesture = name;
      gestureSince = performance.now();
      gestureUntil = gestureSince + ms;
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
      washing++;
      clearTimeout(mendTimer);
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
