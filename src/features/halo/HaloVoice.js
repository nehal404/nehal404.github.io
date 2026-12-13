/**
 * Halo's voice: a tiny, high-pitched creature babble synthesized live with the Web Audio API
 * (no recordings, no text-to-speech). Each line becomes a run of short chirpy syllables:
 *   - pitch and speed follow the mood (happy: bright and bouncy, angry: low and buzzy,
 *     sleepy: slow and soft, dizzy: wobbly, shy: quiet and high),
 *   - questions rise at the end, exclamations jump up,
 *   - vowels in the text colour the sound (a formant filter per syllable),
 *   - a little breathy noise rides on top: the "fuzz".
 * Gestures have their own sounds: boop (pip), pet (purr), snap (boing), dizzy, hug, snore.
 *
 * Off by default: browsers only allow audio after a user gesture, and surprise sound is
 * rude. The choice is remembered in localStorage.
 */

const KEY = 'halo-voice';

// Mood → base pitch (Hz), syllable length (s), wave, loudness, wobble
const MOOD = {
  idle: { f: 820, len: 0.075, wave: 'triangle', gain: 0.9, wob: 0 },
  listening: { f: 860, len: 0.07, wave: 'triangle', gain: 0.8, wob: 0 },
  speaking: { f: 840, len: 0.07, wave: 'triangle', gain: 0.9, wob: 0 },
  happy: { f: 980, len: 0.065, wave: 'triangle', gain: 1, wob: 0 },
  curious: { f: 900, len: 0.075, wave: 'triangle', gain: 0.85, wob: 0 },
  surprised: { f: 1150, len: 0.06, wave: 'triangle', gain: 1, wob: 0 },
  shy: { f: 1050, len: 0.08, wave: 'sine', gain: 0.55, wob: 0 },
  thinking: { f: 700, len: 0.1, wave: 'sine', gain: 0.6, wob: 0 },
  sleepy: { f: 520, len: 0.13, wave: 'sine', gain: 0.5, wob: 0 },
  error: { f: 640, len: 0.09, wave: 'triangle', gain: 0.75, wob: 0 },
  dizzy: { f: 860, len: 0.085, wave: 'triangle', gain: 0.85, wob: 1 },
  angry: { f: 430, len: 0.06, wave: 'square', gain: 0.7, wob: 0 },
};
// Vowel → formant (bandpass centre, Hz) for a hint of "words"
const VOWEL = { a: 1500, e: 2300, i: 2800, o: 1100, u: 900, y: 2600 };

export function createHaloVoice() {
  let ctx = null;
  let out = null;
  let noise = null;
  let enabled = localStorage.getItem(KEY) === 'on';
  let busyUntil = 0;
  const subs = [];

  function ensure() {
    if (ctx) return ctx.state === 'suspended' ? ctx.resume().then(() => ctx) : Promise.resolve(ctx);
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve(null);
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    out = ctx.createGain();
    out.gain.value = 0.16;
    out.connect(comp).connect(ctx.destination);
    // one second of white noise, reused for the fuzz
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return Promise.resolve(ctx);
  }

  /** One syllable: a chirp through a vowel filter, plus a breath of fuzz. */
  function syllable(t, f0, f1, len, wave, vowelHz, gain, wob) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + len);
    if (wob) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 18;
      lg.gain.value = f0 * 0.08;
      lfo.connect(lg).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + len + 0.05);
    }
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = vowelHz;
    formant.Q.value = 1.4;
    const body = ctx.createGain(); // keep some of the dry tone so it stays round
    body.gain.value = 0.55;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(gain * 0.6, t + len * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(formant).connect(env);
    osc.connect(body).connect(env);
    env.connect(out);
    osc.start(t);
    osc.stop(t + len + 0.02);

    // fuzz: a short breath of high-passed noise
    const n = ctx.createBufferSource();
    n.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3500;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(gain * 0.12, t + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.8);
    n.connect(hp).connect(ng).connect(out);
    n.start(t, Math.random() * 0.8, len);
  }

  /** Babble a line in Halo's voice. Returns its duration in seconds. */
  function say(line, mood = 'idle') {
    if (!enabled || !line) return 0;
    const p = MOOD[mood] || MOOD.idle;
    const letters = line.replace(/[^a-z]/gi, '');
    const count = Math.max(2, Math.min(22, Math.round(letters.length / 2.6)));
    const question = /\?\s*$/.test(line);
    const exclaim = /!\s*$/.test(line);
    const vowels = (line.toLowerCase().match(/[aeiouy]/g) || ['a']).slice(0, count);
    ensure().then(() => {
      if (!ctx) return;
      let t = Math.max(ctx.currentTime + 0.02, busyUntil);
      for (let i = 0; i < count; i++) {
        const last = i >= count - 2;
        const jitter = 0.88 + Math.random() * 0.26;
        let f = p.f * jitter * (1 + Math.sin(i * 1.7) * 0.06);
        if (question && last) f *= 1.25 + (i === count - 1 ? 0.2 : 0);
        if (exclaim && last) f *= 1.15;
        const glide = question && last ? 1.18 : mood === 'angry' ? 0.92 : 1 + (Math.random() - 0.5) * 0.18;
        const len = p.len * (0.85 + Math.random() * 0.35) * (last && question ? 1.3 : 1);
        const vowel = VOWEL[vowels[i % vowels.length]] || 1500;
        syllable(t, f, f * glide, len, p.wave, vowel, p.gain * (exclaim && last ? 1.1 : 1), p.wob);
        t += len + 0.02 + Math.random() * 0.03 + (/[,.]/.test(line[Math.round((i / count) * line.length)]) ? 0.06 : 0);
      }
      busyUntil = t;
    });
    return count * (p.len + 0.035);
  }

  /** Little sound effects for gestures. */
  function chirp(kind) {
    if (!enabled) return;
    ensure().then(() => {
      if (!ctx) return;
      const t = ctx.currentTime + 0.01;
      const tone = (f0, f1, len, wave = 'sine', gain = 0.8, at = t) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = wave;
        o.frequency.setValueAtTime(f0, at);
        o.frequency.exponentialRampToValueAtTime(f1, at + len);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(g).connect(out);
        o.start(at);
        o.stop(at + len + 0.02);
        return o;
      };
      switch (kind) {
        case 'boop':
          tone(1300, 2100, 0.09, 'sine', 0.9);
          break;
        case 'doubleboop':
          tone(1300, 2100, 0.08, 'sine', 0.9);
          tone(1500, 2500, 0.08, 'sine', 0.9, t + 0.1);
          break;
        case 'pet': {
          // purr: a low-ish tone trembling fast
          const o = tone(320, 300, 0.9, 'triangle', 0.5);
          const lfo = ctx.createOscillator();
          const lg = ctx.createGain();
          lfo.frequency.value = 26;
          lg.gain.value = 60;
          lfo.connect(lg).connect(o.frequency);
          lfo.start(t);
          lfo.stop(t + 0.95);
          break;
        }
        case 'snap':
          tone(180, 900, 0.12, 'square', 0.6);
          tone(900, 140, 0.45, 'triangle', 0.7, t + 0.12); // boing
          break;
        case 'stretch':
          tone(700, 1400, 0.25, 'triangle', 0.4);
          break;
        case 'hug':
          tone(900, 1400, 0.25, 'sine', 0.6);
          tone(1400, 1000, 0.35, 'sine', 0.5, t + 0.25);
          break;
        case 'dizzy':
          for (let i = 0; i < 4; i++) tone(1200 - i * 180, 900 - i * 180, 0.12, 'triangle', 0.6, t + i * 0.13);
          break;
        case 'snore':
          tone(150, 110, 0.9, 'sawtooth', 0.18);
          break;
        case 'on':
          tone(700, 1100, 0.08, 'sine', 0.8);
          tone(1100, 1650, 0.1, 'sine', 0.8, t + 0.09);
          break;
      }
    });
  }

  function setEnabled(on) {
    enabled = on;
    localStorage.setItem(KEY, on ? 'on' : 'off');
    if (on) ensure();
    else if (ctx) ctx.suspend();
    subs.forEach((fn) => fn(on));
  }

  return {
    get enabled() {
      return enabled;
    },
    setEnabled,
    onChange: (fn) => subs.push(fn),
    say,
    chirp,
    destroy() {
      ctx?.close();
    },
  };
}
