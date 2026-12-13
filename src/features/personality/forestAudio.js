// Music and sound for "Halo's lost light", generated live with the Web Audio API (no audio files).
//
//   music:   a slow pad that walks through four chords, with a music-box melody on top.
//            Each scene sets its own mood (the party is quicker, the storm darker, the homecoming
//            moves to a major key).
//   forest:  wind, crickets, the odd owl, rain in the storm.
//   effects: sfx(name) — door creak, knock, chimes, wood taps, thunder, fireworks, the troll…
//
// createForestAudio() → { start, setScene, sfx, setRain, muted, setMuted, pause, resume, destroy }
// start() must be called from a click (browsers only allow sound after a user gesture).

const KEY = 'halo-quest-sound';
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// D minor-ish for the forest, D major for the homecoming
const MINOR = [
  [50, 57, 60, 64, 65], // Dm9
  [46, 53, 57, 62], // Bbmaj7
  [41, 60, 64, 69], // Fmaj7
  [52, 55, 60, 62], // C/E add9
];
const MAJOR = [
  [50, 57, 61, 64, 66], // Dmaj9
  [43, 59, 62, 66], // Gmaj7
  [47, 59, 62, 66], // Bm7
  [45, 57, 61, 64, 66], // A6/9
];
const BOX_MINOR = [74, 77, 79, 81, 84, 86, 89]; // D F G A C D F
const BOX_MAJOR = [74, 76, 78, 81, 83, 86, 88]; // D E F# A B D E

const MOODS = [
  { gap: [1.1, 2.4], cutoff: 1400, chords: MINOR, box: BOX_MINOR, crickets: 1, owl: true }, // door
  { gap: [0.22, 0.5], cutoff: 2200, chords: MINOR, box: BOX_MINOR, crickets: 0.6, bass: true }, // party
  { gap: [1.3, 2.8], cutoff: 1100, chords: MINOR, box: BOX_MINOR, crickets: 1, owl: true }, // bridge
  { gap: [1.6, 3.2], cutoff: 900, chords: MINOR, box: BOX_MINOR, crickets: 0.7, drone: 38 }, // troll
  { gap: [2.5, 5], cutoff: 600, chords: MINOR, box: BOX_MINOR, crickets: 0, rain: 1, wind: 2.2 }, // storm
  { gap: [0.6, 1.4], cutoff: 2600, chords: MAJOR, box: BOX_MAJOR, crickets: 0.8 }, // home
];

export function createForestAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  let muted = localStorage.getItem(KEY) === 'off';
  if (!AC) {
    const noop = () => {};
    return { start: noop, setScene: noop, sfx: noop, setRain: noop, get muted() { return true; }, setMuted: noop, pause: noop, resume: noop, destroy: noop };
  }

  let ctx = null;
  let out, music, amb, fx, verb, padFilter;
  let windGain, windFilter, rainGain, droneGain, droneOsc;
  let noise, brown;
  let mood = MOODS[0];
  let sched = 0;
  let chordAt = 0;
  let chordI = 0;
  let boxAt = 0;
  let cricketAt = 0;
  let owlAt = 0;
  let bassAt = 0;
  let alive = true;

  // ---------- building blocks ----------
  function makeNoise(seconds, brownian) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brownian) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return b;
  }
  function impulse(seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }
  const gain = (v, to) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };
  const filter = (type, f, q = 0.7, to) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    if (to) b.connect(to);
    return b;
  };
  function loop(buffer, to) {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.connect(to);
    s.start();
    return s;
  }
  /** A short tone with an envelope. */
  function tone({ f, f2, type = 'sine', at = ctx.currentTime, a = 0.005, d = 0.5, v = 0.1, to = fx, detune = 0 }) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + a + d);
    o.detune.value = detune;
    const g = gain(0, to);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
    o.connect(g);
    o.start(at);
    o.stop(at + a + d + 0.05);
    return o;
  }
  /** A burst of filtered noise. */
  function burst({ at = ctx.currentTime, type = 'bandpass', f = 1000, f2, q = 1, a = 0.005, d = 0.2, v = 0.2, to = fx, buf = noise }) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const bf = filter(type, f, q);
    if (f2) bf.frequency.exponentialRampToValueAtTime(f2, at + a + d);
    const g = gain(0, to);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
    s.connect(bf).connect(g);
    s.start(at, Math.random() * 1.5);
    s.stop(at + a + d + 0.05);
  }
  /** A music-box / bell note: a few partials that ring out. */
  function bell(f, at, v = 0.05, d = 2.2, to = music) {
    tone({ f, at, d, v, to });
    tone({ f: f * 2.01, at, d: d * 0.5, v: v * 0.35, to });
    tone({ f: f * 3.98, at, d: d * 0.25, v: v * 0.12, to });
  }

  // ---------- setup ----------
  function init() {
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    out = gain(muted ? 0 : 0.85, ctx.destination);
    comp.connect(out);
    verb = ctx.createConvolver();
    verb.buffer = impulse(3.4, 2.6);
    verb.connect(gain(0.55, comp));
    music = gain(0.55, comp);
    music.connect(gain(0.9, verb));
    amb = gain(0.7, comp);
    fx = gain(0.85, comp);
    fx.connect(gain(0.35, verb));
    noise = makeNoise(3, false);
    brown = makeNoise(4, true);

    // wind: brown noise through a slowly breathing low-pass
    windFilter = filter('lowpass', 380, 0.6);
    windGain = gain(0.22, amb);
    windFilter.connect(windGain);
    loop(brown, windFilter);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoG = gain(220);
    lfo.connect(lfoG).connect(windFilter.frequency);
    lfo.start();

    // rain (silent until the storm)
    const rainHP = filter('highpass', 1100, 0.5);
    const rainLP = filter('lowpass', 6500, 0.5);
    rainGain = gain(0, amb);
    rainHP.connect(rainLP).connect(rainGain);
    loop(noise, rainHP);

    // the troll's low drone
    droneGain = gain(0, music);
    droneOsc = ctx.createOscillator();
    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = midi(38);
    droneOsc.connect(filter('lowpass', 180, 0.8, droneGain));
    droneOsc.start();

    // pad filter, shared by every chord
    padFilter = filter('lowpass', mood.cutoff, 0.5, music);

    const t = ctx.currentTime + 0.1;
    chordAt = boxAt = cricketAt = bassAt = t;
    owlAt = t + 8;
    sched = setInterval(tick, 120);
  }

  // ---------- the music & forest scheduler ----------
  function playChord(notes, at, len) {
    for (const n of notes) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = n < 48 ? 'sine' : 'triangle';
        o.frequency.value = midi(n);
        o.detune.value = det;
        const g = gain(0, padFilter);
        const v = n < 48 ? 0.05 : 0.022;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(v, at + 2.6);
        g.gain.setValueAtTime(v, at + len - 0.5);
        g.gain.linearRampToValueAtTime(0, at + len + 2.6);
        o.connect(g);
        o.start(at);
        o.stop(at + len + 2.8);
      }
    }
  }
  function cricket(at) {
    const f = 4300 + Math.random() * 600;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) tone({ f, at: at + i * 0.075, a: 0.008, d: 0.035, v: 0.014 * mood.crickets, to: amb });
  }
  function owl(at) {
    for (const [i, f] of [[0, 392], [0.55, 370]]) tone({ f, f2: f * 0.94, at: at + i, a: 0.08, d: 0.38, v: 0.05, to: fx });
  }
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const ahead = now + 0.4;
    while (chordAt < ahead) {
      playChord(mood.chords[chordI % mood.chords.length], chordAt, 7.5);
      chordI++;
      chordAt += 8;
    }
    while (boxAt < ahead) {
      const sc = mood.box;
      const n = sc[Math.floor(Math.random() * sc.length)];
      bell(midi(n), boxAt, mood.gap[0] < 0.6 ? 0.03 : 0.045, 2);
      if (Math.random() < 0.25) bell(midi(n + (Math.random() < 0.5 ? 12 : -5)), boxAt + 0.18, 0.02, 1.6);
      boxAt += mood.gap[0] + Math.random() * (mood.gap[1] - mood.gap[0]);
    }
    if (mood.bass)
      while (bassAt < ahead) {
        const root = mood.chords[(chordI + 3) % mood.chords.length][0];
        tone({ f: midi(root + 12), at: bassAt, a: 0.01, d: 0.25, v: 0.05, type: 'triangle', to: music });
        bassAt += 0.42;
      }
    else bassAt = ahead;
    while (cricketAt < ahead) {
      if (mood.crickets > 0) cricket(cricketAt);
      cricketAt += 1.2 + Math.random() * 2.6;
    }
    if (mood.owl && owlAt < ahead) {
      owl(owlAt);
      owlAt += 14 + Math.random() * 16;
    }
  }

  // ---------- sound effects ----------
  const SFX = {
    whoosh: (t) => burst({ at: t, f: 300, f2: 2600, q: 1.2, a: 0.25, d: 0.6, v: 0.32 }),
    creak: (t, long) => {
      const len = long ? 2.2 : 0.9;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(85, t);
      o.frequency.linearRampToValueAtTime(long ? 60 : 120, t + len);
      const wob = ctx.createOscillator();
      wob.frequency.value = 11;
      const wg = gain(18);
      wob.connect(wg).connect(o.frequency);
      const g = gain(0, fx);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.1);
      g.gain.setValueAtTime(0.09, t + len - 0.2);
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(filter('bandpass', 760, 7, g));
      o.start(t);
      wob.start(t);
      o.stop(t + len + 0.1);
      wob.stop(t + len + 0.1);
    },
    creakLong: (t) => SFX.creak(t, true),
    knock: (t) => {
      for (const i of [0, 0.28]) {
        tone({ f: 150, f2: 90, at: t + i, d: 0.14, v: 0.25 });
        burst({ at: t + i, type: 'lowpass', f: 900, d: 0.06, v: 0.3 });
      }
    },
    chime: (t) => [0, 3, 7, 12].forEach((s, i) => bell(midi(81 + s), t + i * 0.09, 0.05, 1.6, fx)),
    collect: (t) => {
      [0, 4, 7, 12, 16].forEach((s, i) => bell(midi(86 + s), t + i * 0.07, 0.045, 1.4, fx));
      burst({ at: t, type: 'highpass', f: 6000, a: 0.3, d: 0.9, v: 0.05 });
    },
    rune: (t, i = 0) => bell(midi([74, 77, 79, 81, 84, 86, 89, 91, 93, 96][i % 10]), t, 0.05, 1.4, fx),
    tap: (t) => {
      tone({ f: 240, f2: 150, at: t, d: 0.08, v: 0.18 });
      burst({ at: t, f: 1800, q: 2, d: 0.05, v: 0.12 });
    },
    thud: (t) => {
      tone({ f: 80, f2: 40, at: t, d: 0.4, v: 0.4 });
      burst({ at: t, type: 'lowpass', f: 300, d: 0.3, v: 0.4 });
    },
    rustle: (t) => {
      for (let i = 0; i < 10; i++) burst({ at: t + i * 0.07 + Math.random() * 0.04, f: 2800 + Math.random() * 1500, q: 1.5, d: 0.07, v: 0.06 });
    },
    whee: (t) => tone({ f: 520, f2: 1500, at: t, a: 0.05, d: 0.7, v: 0.05, type: 'triangle' }),
    hoot: (t) => owl(t),
    flap: (t) => {
      for (let i = 0; i < 4; i++) burst({ at: t + i * 0.22, type: 'lowpass', f: 700, a: 0.03, d: 0.12, v: 0.22 });
    },
    cheer: (t) => {
      for (let i = 0; i < 18; i++) tone({ f: 1800 + Math.random() * 1800, f2: 2400 + Math.random() * 1500, at: t + Math.random() * 1.1, a: 0.01, d: 0.08, v: 0.03 });
    },
    munch: (t) => {
      for (let i = 0; i < 4; i++) burst({ at: t + i * 0.16, f: 1100, q: 1.5, d: 0.07, v: 0.2 });
    },
    laughLow: (t) => {
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(130 - i * 8, t + i * 0.24);
        o.frequency.linearRampToValueAtTime(110 - i * 8, t + i * 0.24 + 0.18);
        const g = gain(0, fx);
        g.gain.setValueAtTime(0, t + i * 0.24);
        g.gain.linearRampToValueAtTime(0.12, t + i * 0.24 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.24 + 0.2);
        o.connect(filter('bandpass', 520, 3, g));
        o.start(t + i * 0.24);
        o.stop(t + i * 0.24 + 0.25);
      }
    },
    grumble: (t) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(70, t);
      const wob = ctx.createOscillator();
      wob.frequency.value = 6;
      wob.connect(gain(14)).connect(o.frequency);
      const g = gain(0, fx);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.15);
      g.gain.linearRampToValueAtTime(0, t + 1);
      o.connect(filter('lowpass', 420, 2, g));
      o.start(t);
      wob.start(t);
      o.stop(t + 1.1);
      wob.stop(t + 1.1);
    },
    hmm: (t) => tone({ f: 170, f2: 230, at: t, a: 0.15, d: 0.9, v: 0.08, type: 'triangle' }),
    womp: (t) => {
      tone({ f: 330, f2: 300, at: t, a: 0.03, d: 0.4, v: 0.07, type: 'triangle' });
      tone({ f: 300, f2: 220, at: t + 0.42, a: 0.03, d: 0.8, v: 0.07, type: 'triangle' });
    },
    warm: (t) => [62, 66, 69, 74].forEach((n, i) => tone({ f: midi(n), at: t + i * 0.12, a: 0.5, d: 2.2, v: 0.03, type: 'triangle', to: music })),
    thunder: (t, near = 1) => {
      burst({ at: t, type: 'highpass', f: 2000, a: 0.002, d: 0.25 * near, v: 0.25 * near });
      burst({ at: t + 0.05, type: 'lowpass', f: 170, q: 0.5, a: 0.12, d: 3.2, v: 0.75 * near, buf: brown });
    },
    pop: (t) => {
      burst({ at: t, f: 900, q: 0.8, d: 0.12, v: 0.35 });
      for (let i = 0; i < 14; i++) burst({ at: t + 0.15 + Math.random() * 0.7, type: 'highpass', f: 4000, d: 0.02, v: 0.08 });
    },
    hum: (t) => {
      tone({ f: 220, at: t, a: 0.4, d: 2.2, v: 0.04, to: music });
      tone({ f: 330, at: t + 0.1, a: 0.4, d: 2, v: 0.025, to: music });
    },
    rise: (t) => {
      tone({ f: 400, f2: 1700, at: t, a: 0.05, d: 1.3, v: 0.05, type: 'triangle' });
      SFX.chime(t + 1.2);
    },
    sigh: (t) => burst({ at: t, type: 'lowpass', f: 300, f2: 700, a: 0.6, d: 0.9, v: 0.18, buf: brown }),
    boing: (t) => tone({ f: 200, f2: 520, at: t, a: 0.01, d: 0.35, v: 0.08, type: 'triangle' }),
  };

  return {
    /** Call from a click. */
    start() {
      if (!ctx) init();
      ctx.resume?.();
    },
    setScene(i) {
      mood = MOODS[i] || MOODS[0];
      if (!ctx) return;
      const t = ctx.currentTime;
      padFilter.frequency.linearRampToValueAtTime(mood.cutoff, t + 2);
      windGain.gain.linearRampToValueAtTime(0.22 * (mood.wind || 1), t + 2.5);
      windFilter.Q.value = mood.wind ? 1.2 : 0.6;
      rainGain.gain.linearRampToValueAtTime((mood.rain || 0) * 0.28, t + 2);
      droneGain.gain.linearRampToValueAtTime(mood.drone ? 0.05 : 0, t + 2);
      // start the new mood's chords soon, not 8 s later
      chordAt = Math.min(chordAt, t + 1.2);
      boxAt = Math.min(boxAt, t + 0.6);
    },
    /** Fade the storm's rain (0–1). */
    setRain(x, seconds = 2) {
      if (!ctx) return;
      const t = ctx.currentTime;
      rainGain.gain.cancelScheduledValues(t);
      rainGain.gain.setValueAtTime(rainGain.gain.value, t);
      rainGain.gain.linearRampToValueAtTime(x * 0.28, t + seconds);
      windGain.gain.linearRampToValueAtTime(0.22 * (1 + x * 1.2), t + seconds);
    },
    sfx(name, delay = 0, arg) {
      if (!ctx || ctx.state !== 'running' || !SFX[name]) return;
      SFX[name](ctx.currentTime + delay, arg);
    },
    get muted() {
      return muted;
    },
    setMuted(m) {
      muted = m;
      localStorage.setItem(KEY, m ? 'off' : 'on');
      if (ctx) out.gain.linearRampToValueAtTime(m ? 0 : 0.85, ctx.currentTime + 0.3);
    },
    pause() {
      ctx?.suspend?.();
    },
    resume() {
      if (alive) ctx?.resume?.();
    },
    destroy() {
      alive = false;
      clearInterval(sched);
      ctx?.close?.();
      ctx = null;
    },
  };
}
