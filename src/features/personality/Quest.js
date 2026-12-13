// "Help Halo find its lost light": the personality game in Halo's section.
//
// Flow: pick a language → six story scenes (each choice nudges the Big Five traits) with
// two quick IPIP items after most scenes and three optional free-text questions → scores
// are computed here in the browser → the backend (api/personality) writes the explanation
// in the chosen language → the visitor gets their own Halo, shaped by their scores, plus a
// teammate page and a shareable card.
//
// The big Halo in the section header acts the story out (its mood follows each scene).
// For fun and self-reflection only; nothing is stored.

import './quest.css';
import { TRAITS, TRAIT_NAMES, TRAIT_ENDS, ITEMS, SCALE, SCENES, PROMPTS, REACTIONS, UI } from './story.js';
import { createForestAudio } from './forestAudio.js';
import { createHaloAvatar } from '../halo/HaloAvatar.js';

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Scores 0..100 per trait: quick items (60%) blended with story choices (40%). */
export function scoreQuest(answers, choices) {
  const out = {};
  for (const t of TRAITS) {
    const items = ITEMS.map((it, i) => ({ it, v: answers[i] })).filter(({ it, v }) => it.t === t && v != null);
    const itemScore = items.length ? items.reduce((s, { it, v }) => s + (it.r ? 1 - v / 4 : v / 4), 0) / items.length : null;
    const nudge = choices.reduce((s, c) => s + (c?.d?.[t] || 0), 0);
    const choiceScore = clamp01(0.5 + nudge * 0.16);
    const v = itemScore == null ? choiceScore : itemScore * 0.6 + choiceScore * 0.4;
    out[t] = Math.round(v * 100);
  }
  return out;
}

// Each end of each trait has its own colour and (for some) a signature accessory. The two
// strongest ends decide the colour; the strongest one with an accessory gives it.
const POLES = {
  'O+': { rgb: [0.72, 0.55, 1], acc: 'star', en: 'violet light and a star antenna: your imagination', ar: 'نور بنفسجي وأنتينا فيها نجمة: عشان خيالك واسع' , enPlain: 'violet light: your imagination', arPlain: 'نور بنفسجي: عشان خيالك واسع' },
  'O-': { rgb: [1, 0.86, 0.62], acc: null, en: 'warm sand light: your practical side', ar: 'نور رملي دافي: عشان إنت عملي ورجلك على الأرض' },
  'C+': { rgb: [0.5, 0.78, 1], acc: 'glasses', en: 'sky-blue light and round glasses: you like things organised', ar: 'نور لبني ونضارة: عشان بتحب كل حاجة تبقى في مكانها' , enPlain: 'sky-blue light: you like things organised', arPlain: 'نور لبني: عشان بتحب كل حاجة تبقى في مكانها' },
  'C-': { rgb: [1, 0.62, 0.42], acc: null, en: 'coral light: you go with the flow', ar: 'نور برتقاني: عشان بتمشي مع اللحظة' },
  'E+': { rgb: [1, 0.8, 0.36], acc: 'orbit', en: 'golden light and orbiting sparks: you light up a room', ar: 'نور دهبي وشرارات حواليه: عشان بتنوّر أي قعدة' , enPlain: 'golden light: you light up a room', arPlain: 'نور دهبي: عشان بتنوّر أي قعدة' },
  'E-': { rgb: [0.7, 0.76, 1], acc: null, en: 'moonlight blue: you recharge in quiet', ar: 'نور أزرق زي القمر: عشان بتشحن طاقتك في الهدوء' },
  'A+': { rgb: [1, 0.56, 0.72], acc: 'heart', en: 'rose light and a floating heart: your warmth', ar: 'نور بمبي وقلب طاير: عشان قلبك أبيض' , enPlain: 'rose light: your warmth', arPlain: 'نور بمبي: عشان قلبك أبيض' },
  'A-': { rgb: [0.5, 0.95, 1], acc: null, en: 'icy cyan and determined brows: you say it straight', ar: 'نور تلجي وحواجب مكشّرة: عشان بتقول اللي في قلبك على طول' },
  'N+': { rgb: [0.95, 0.6, 1], acc: null, en: 'big eyes and frizzy fur: you feel things deeply', ar: 'عيون كبيرة وفرو منكوش: عشان بتحس بكل حاجة' },
  'N-': { rgb: [0.62, 0.95, 0.62], acc: 'leaf', en: 'a calm green sprout: you stay steady', ar: 'ورقة خضرا رايقة: عشان أعصابك هادية' , enPlain: 'calm green light: you stay steady', arPlain: 'نور أخضر رايق: عشان أعصابك هادية' },
};

function poles(s) {
  return TRAITS.map((t) => ({ key: `${t}${s[t] >= 50 ? '+' : '-'}`, w: Math.abs(s[t] - 50) })).sort((a, b) => b.w - a.w);
}

/** How the visitor's Halo looks, from their scores: shape, face, colour, accessory. */
export function lookFor(s) {
  const n = (t) => s[t] / 100;
  const [p1, p2] = poles(s);
  const c1 = POLES[p1.key].rgb;
  const c2 = POLES[p2.key].rgb;
  const k = p1.w / (p1.w + p2.w || 1);
  const mix = c1.map((c, i) => c * (0.4 + k * 0.6) + c2[i] * (0.6 - k * 0.6));
  // push the colour away from white so it reads even where the fur glows brightest
  const lo = Math.min(...mix);
  const tint = mix.map((c) => Math.max(0.12, (c - lo * 0.55) / (1 - lo * 0.55)));
  const hair = hairFor(s);
  // only a clearly strong trait earns an accessory, and not one that clashes with the hair
  const onTop = ['bows', 'mohawk', 'bun', 'cowlick', 'fringe'].includes(hair);
  const acc =
    poles(s)
      .filter((p) => p.w >= 15)
      .map((p) => POLES[p.key].acc)
      .find((a) => a && !(onTop && (a === 'star' || a === 'leaf'))) || null;
  return {
    tint: tint.map((c) => Math.min(1, c)),
    acc,
    hair,
    eyes: eyesFor(s),
    size: 0.8 + n('E') * 0.38,
    len: 0.72 + n('E') * 0.5,
    bright: 0.72 + n('E') * 0.48,
    curl: 0.25 + n('O') * 1.9,
    swirl: Math.max(0, n('O') - 0.6) * 0.6,
    tidy: n('C'),
    frizz: Math.max(0, n('N') - 0.4) * 1.8,
    eye: 0.82 + n('N') * 0.38 + n('O') * 0.08,
    lid: Math.max(0, 0.45 - n('E')) * 1.1 + Math.max(0, 0.35 - n('N')) * 0.7,
    brow: (n('N') - 0.5) * 1.6 - Math.max(0, 0.45 - n('A')) * 2.6,
    blush: Math.max(0, n('A') - 0.55) * 2,
    smile: Math.max(0, (n('E') + n('A')) / 2 - 0.45) * 1.8,
  };
}

// A small number from the scores, so people in the middle still get varied looks.
const mixOf = (s, n) => (s.O * 7 + s.C * 13 + s.E * 17 + s.A * 19 + s.N * 23) % n;

/** Hairstyle: the boldest trait picks it. */
export function hairFor(s) {
  if (s.O >= 68 && s.E >= 60) return 'mohawk';
  if (s.A >= 70) return 'bows';
  if (s.O >= 65) return 'braid';
  if (s.C >= 65) return 'bun';
  if (s.C <= 35) return 'cowlick';
  if (s.E <= 38) return 'fringe';
  return ['braid', 'bun', 'fringe', 'cowlick', 'bows', null][mixOf(s, 6)];
}

/** Eye style. */
export function eyesFor(s) {
  if (s.N >= 65) return 'glossy';
  if (s.A <= 35) return 'sharp';
  if (s.O >= 65) return 'sparkle';
  if (s.A >= 65) return 'lashes';
  return ['round', 'sparkle', 'lashes', 'round'][mixOf(s, 4)];
}

/** The face their Halo rests with: grumpy, shy, happy, curious, sleepy or plain. */
export function restFor(s) {
  if (s.A <= 35) return 'angry';
  if (s.N >= 62 && s.E <= 52) return 'shy';
  if (s.E >= 65 || (s.E + s.A) / 2 >= 66) return 'happy';
  if (s.O >= 70) return 'curious';
  if (s.N <= 28 && s.E <= 50) return 'sleepy';
  return 'idle';
}

/** One line on why their Halo looks like this (its two strongest traits). */
export function lookWhy(s, lang) {
  const { acc } = lookFor(s);
  const say = (p) => {
    const pole = POLES[p.key];
    return pole.acc && pole.acc !== acc ? pole[`${lang}Plain`] : pole[lang];
  };
  const [p1, p2] = poles(s);
  return `${say(p1)} · ${say(p2)}`;
}

export function mountQuest(root, { endpoint, halo, say }) {
  let lang = /^ar\b/i.test(navigator.language || '') ? 'ar' : 'en';
  let scene = 0;
  let queue = []; // what comes next inside the current scene: 'scene' | item index | 'prompt'
  let answers = {};
  let choices = [];
  let notes = [];
  let twin = null;
  let alive = true;
  let scores = null;
  let result = null;
  let visible = true; // the section is on screen (Chatbot calls pause/resume)

  root.classList.add('qs');
  const T = () => UI[lang];
  const setDir = () => {
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    root.lang = lang;
  };

  function act(mood, line) {
    halo?.setState?.(mood || 'idle');
    if (line) say?.(line, mood);
  }

  // ---------- start ----------
  function renderStart() {
    destroyTwin();
    destroyWorld();
    light = 0;
    setDir();
    scene = 0;
    answers = {};
    choices = [];
    notes = [];
    result = null;
    root.innerHTML = `
      <div class="qs-start">
        <p class="label qs-kicker">${lang === 'ar' ? 'لعبة · ٣ دقايق' : 'A game · about 3 minutes'}</p>
        <h3 class="qs-h">${lang === 'ar' ? 'ساعد Halo يلاقي <em class="serif-accent">نوره</em>.' : 'Help Halo find its <em class="serif-accent">light</em>.'}</h3>
        <p class="qs-p">${T().intro}</p>
        <div class="qs-lang" role="group" aria-label="${T().lang}">
          <button type="button" class="demo-chip" data-lang="en" aria-pressed="${lang === 'en'}">English</button>
          <button type="button" class="demo-chip" data-lang="ar" aria-pressed="${lang === 'ar'}">مصري</button>
        </div>
        <button type="button" class="demo-btn is-primary qs-go">${T().start}</button>
        <p class="qs-fine">${T().note}</p>
      </div>`;
    root.querySelectorAll('[data-lang]').forEach((b) =>
      b.addEventListener('click', () => {
        lang = b.dataset.lang;
        renderStart();
      }),
    );
    root.querySelector('.qs-go').addEventListener('click', () => {
      queue = ['scene'];
      next();
    });
    act('idle');
  }

  // ---------- the story, played inside the 3D forest ----------
  let world = null;
  let wHalo = null;
  let wEl = null;
  let audio = null;
  let light = 0; // pieces of light Halo has got back
  let typer = 0;
  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));
  const sleep = (ms) => new Promise((r) => later(r, ms));
  const MOVES = ['hop', 'lean', 'turn', 'hesitate', 'bounce', 'peek', 'nod', 'tiptoe', 'jump', 'swing', 'squeeze'];

  function haloAt() {
    const c = wEl?.querySelector('.qs-canvas')?.getBoundingClientRect();
    const h = wEl?.querySelector('.qs-wh')?.getBoundingClientRect();
    if (!c || !h) return null;
    return { x: h.left - c.left + h.width / 2, y: h.top - c.top + h.height * 0.45 };
  }

  function soundLabel() {
    const off = audio?.muted;
    return lang === 'ar' ? (off ? 'شغّل الصوت' : 'اقفل الصوت') : off ? 'Sound on' : 'Sound off';
  }

  async function ensureWorld() {
    if (wEl?.isConnected) return;
    root.innerHTML = `
      <div class="qs-world">
        <canvas class="qs-canvas" aria-hidden="true"></canvas>
        <div class="qs-wh halo-avatar" aria-hidden="true"></div>
        <div class="qs-hud">
          <div class="qs-progress" aria-hidden="true"><i></i></div>
          <span class="label qs-step"></span>
          <button type="button" class="qs-sound label"></button>
        </div>
        <div class="qs-caption" aria-live="polite"></div>
        <div class="qs-pop" hidden></div>
        <p class="qs-loading label">${lang === 'ar' ? 'بنجهّز الغابة…' : 'Growing the forest…'}</p>
      </div>`;
    root.classList.add('is-world');
    wEl = root.querySelector('.qs-world');
    const el = wEl;

    // sound: starts here because this runs from the visitor's click
    audio = audio || createForestAudio();
    audio.start();
    const sb = el.querySelector('.qs-sound');
    const paintSound = () => {
      sb.textContent = `${audio.muted ? '♪̸' : '♪'}  ${soundLabel()}`;
      sb.setAttribute('aria-pressed', String(!audio.muted));
    };
    paintSound();
    sb.addEventListener('click', () => {
      audio.setMuted(!audio.muted);
      paintSound();
    });

    const canvas = el.querySelector('.qs-canvas');
    const opts = {
      haloAt,
      reduced: reducedMotion,
      rtl: lang === 'ar',
      sfx: (n, d, a) => audio?.sfx(n, d, a),
      setRain: (x, sec) => audio?.setRain(x, sec),
      onOrb: () => {
        light++;
        wHalo?.setLook({ bright: 0.42 + light * 0.11, len: 0.82 + light * 0.04 });
        wHalo?.pulse?.();
        wHalo?.setState('happy');
        later(() => wHalo?.setState('idle'), 1400);
      },
    };
    let w = null;
    try {
      const { createWorld3D } = await import('./world3d.js');
      if (!alive || wEl !== el) return;
      w = createWorld3D(canvas, opts);
    } catch (err) {
      // no WebGL (or the 3D code failed to load): fall back to the drawn 2D forest
      console.warn('3D forest unavailable, using the 2D one', err);
      const fresh = canvas.cloneNode();
      canvas.replaceWith(fresh);
      const { createWorld } = await import('./world.js');
      if (!alive || wEl !== el) return;
      const w2 = createWorld(fresh, opts);
      w = {
        setScene: async (i) => {
          w2.setScene(i);
          await sleep(900);
        },
        react: async () => {
          w2.resolve();
          await sleep(1800);
        },
        start: () => w2.start(),
        stop: () => w2.stop(),
        destroy: () => w2.destroy(),
      };
    }
    world = w;
    if (import.meta.env.DEV) window.__questWorld = w; // for testing scenes directly
    wHalo = createHaloAvatar(el.querySelector('.qs-wh'), { strands: 700, moment: null, look: { bright: 0.42, len: 0.82 } });
    el.querySelector('.qs-loading')?.remove();
    if (visible) {
      world.start();
      wHalo.start();
    }
  }

  function destroyWorld() {
    timers.forEach(clearTimeout);
    timers = [];
    clearInterval(typer);
    world?.destroy();
    wHalo?.destroy();
    audio?.destroy();
    world = wHalo = wEl = audio = null;
    root.classList.remove('is-world');
  }

  function next() {
    if (!alive) return;
    const step = queue.shift();
    if (step === undefined) {
      scene++;
      if (scene >= SCENES.length) return finish();
      queue = ['scene'];
      return next();
    }
    if (step === 'scene') return playScene();
    if (step === 'prompt') return popPrompt();
    return popItem(step);
  }

  function hud() {
    wEl.querySelector('.qs-progress i').style.width = `${Math.round((scene / SCENES.length) * 100)}%`;
    wEl.querySelector('.qs-step').textContent = T().step(scene + 1, SCENES.length);
  }

  function hidePop() {
    const pop = wEl?.querySelector('.qs-pop');
    if (!pop) return;
    pop.classList.remove('is-in', 'is-small');
    pop.hidden = true;
  }
  function showPop(html, mood) {
    const pop = wEl.querySelector('.qs-pop');
    pop.innerHTML = html;
    pop.hidden = false;
    requestAnimationFrame(() => pop.classList.add('is-in'));
    if (mood) wHalo?.setState(mood);
    return pop;
  }

  /** Halo's body reacts: a hop, a hesitant back-and-forth, a swing… */
  function haloMove(name) {
    const wh = wEl?.querySelector('.qs-wh');
    if (!wh || !name) return;
    MOVES.forEach((m) => wh.classList.remove(`m-${m}`));
    void wh.offsetWidth;
    wh.classList.add(`m-${name}`);
  }

  /**
   * Tell a passage in the caption, typed out like it's being read aloud. The Next button only
   * appears when the text is done (and `ready`, e.g. the world's reaction, has finished), and the
   * story only moves on when the visitor presses it.
   */
  function tell(title, text, ready = Promise.resolve()) {
    return new Promise((resolve) => {
      const cap = wEl.querySelector('.qs-caption');
      cap.innerHTML = `${title ? `<p class="qs-cap-title">${esc(title)}</p>` : ''}<p class="qs-cap-text"></p>
        <button type="button" class="demo-btn is-primary qs-next" hidden>${esc(T().next)} <span aria-hidden="true">${lang === 'ar' ? '‹' : '›'}</span></button>`;
      cap.classList.add('is-in');
      const out = cap.querySelector('.qs-cap-text');
      const btn = cap.querySelector('.qs-next');
      let typed = false;
      let isReady = false;
      const showNext = () => {
        if (!typed || !isReady || !alive) return;
        btn.hidden = false;
        btn.focus({ preventScroll: true });
      };
      const finishTyping = () => {
        if (typed) return;
        typed = true;
        clearInterval(typer);
        out.textContent = text;
        showNext();
      };
      ready.then(() => {
        isReady = true;
        showNext();
      });
      clearInterval(typer);
      if (reducedMotion) finishTyping();
      else {
        let i = 0;
        typer = setInterval(() => {
          i++;
          out.textContent = text.slice(0, i);
          if (i >= text.length) finishTyping();
        }, 34);
      }
      out.addEventListener('click', finishTyping); // impatient? tap the text to show it all
      btn.addEventListener(
        'click',
        () => {
          btn.disabled = true;
          cap.classList.remove('is-in');
          resolve();
        },
        { once: true },
      );
    });
  }

  /** A scene: the camera flies to it, the story is told, and only on Next does the question pop up. */
  async function playScene() {
    await ensureWorld();
    if (!alive || !world || !wEl) return;
    const sc = SCENES[scene];
    const tx = sc[lang];
    hidePop();
    hud();
    audio?.setScene(scene);
    act(sc.mood);
    const wh = wEl.querySelector('.qs-wh');
    MOVES.forEach((m) => wh.classList.remove(`m-${m}`));
    wh.classList.remove('is-here', 'is-placed');
    void wh.offsetWidth;
    wh.classList.add('is-here');
    // once it has walked in, keep it visible while its reaction moves replace the animation
    later(() => {
      wh.classList.remove('is-here');
      wh.classList.add('is-placed');
    }, reducedMotion ? 0 : 1350);
    wHalo.setState('idle');
    later(() => wHalo?.setState(sc.mood), 1300);

    const arrived = world.setScene(scene);
    await Promise.race([arrived, sleep(reducedMotion ? 0 : 1800)]);
    if (!alive || !wEl) return;
    await tell(tx.title, tx.text, arrived);
    if (!alive || !wEl) return;
    ask();
  }

  function ask() {
    const sc = SCENES[scene];
    const tx = sc[lang];
    const pop = showPop(
      `<p class="qs-ask">${esc(tx.ask)}</p>
       <div class="qs-choices">${sc.choices.map((c, k) => `<button type="button" class="qs-choice" data-i="${k}">${esc(c[lang])}</button>`).join('')}</div>`,
      'curious',
    );
    pop.querySelectorAll('.qs-choice').forEach((b) =>
      b.addEventListener('click', () => {
        const k = Number(b.dataset.i);
        const c = sc.choices[k];
        choices[scene] = { d: c.d, text: c.en };
        b.classList.add('is-picked');
        pop.querySelectorAll('.qs-choice').forEach((o) => (o.disabled = true));
        halo?.pulse?.();
        audio?.sfx('tap');
        later(async () => {
          hidePop();
          const r = REACTIONS[scene]?.[k];
          if (r) {
            wHalo?.setState(r.mood);
            act(r.mood);
            haloMove(r.halo);
          }
          // the world plays this choice's own reaction while the outcome is told
          const reacted = world.react(k).catch((err) => console.error('Reaction failed', err));
          await tell('', r ? r[lang] : '', reacted);
          if (!alive || !wEl) return;
          queue = [...sc.after, ...(PROMPTS[scene] ? ['prompt'] : [])];
          next();
        }, 320);
      }),
    );
  }

  function popItem(i) {
    const it = ITEMS[i];
    const pop = showPop(
      `<p class="label">${esc(T().quick)}</p>
       <p class="qs-statement">“${esc(it[lang])}”</p>
       <div class="qs-scale" role="group">
         ${SCALE[lang].map((s, v) => `<button type="button" class="qs-dot" data-v="${v}"><i style="--s:${0.55 + v * 0.18}"></i><span>${esc(s)}</span></button>`).join('')}
       </div>
       <button type="button" class="qs-skip label">${T().skip}</button>`,
      'listening',
    );
    pop.classList.add('is-small');
    let done = false; // a double click must not skip ahead
    const go = (fn) => () => {
      if (done) return;
      done = true;
      pop.querySelectorAll('button').forEach((x) => (x.disabled = true));
      fn();
    };
    pop.querySelectorAll('.qs-dot').forEach((b) =>
      b.addEventListener(
        'click',
        go(() => {
          answers[i] = Number(b.dataset.v);
          b.classList.add('is-picked');
          audio?.sfx('tap');
          later(next, 260);
        }),
      ),
    );
    pop.querySelector('.qs-skip').addEventListener('click', go(next));
  }

  function popPrompt() {
    const q = PROMPTS[scene][lang];
    const pop = showPop(
      `<form class="qs-free">
         <label class="qs-statement" for="qs-free">${esc(q)}</label>
         <textarea id="qs-free" rows="2" maxlength="300" placeholder="${esc(T().write)}"></textarea>
         <div class="qs-row">
           <button type="button" class="qs-skip label">${T().skip}</button>
           <button type="submit" class="demo-btn is-primary">${T().next}</button>
         </div>
       </form>`,
      'listening',
    );
    pop.classList.add('is-small');
    const form = pop.querySelector('form');
    const ta = form.querySelector('textarea');
    ta.focus({ preventScroll: true });
    let done = false;
    const go = () => {
      if (done) return false;
      done = true;
      return true;
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!go()) return;
      const a = ta.value.trim();
      if (a) notes.push({ q: PROMPTS[scene].en, a });
      next();
    });
    form.querySelector('.qs-skip').addEventListener('click', () => go() && next());
  }

  // ---------- the result ----------
  async function finish() {
    destroyWorld();
    scores = scoreQuest(answers, choices);
    root.innerHTML = `<div class="qs-reading"><span class="agent-typing" aria-hidden="true"><i></i><i></i><i></i></span><p class="label">${T().reading}</p></div>`;
    act('thinking');
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang, scores, path: choices.map((c) => c?.text).filter(Boolean), notes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.title) throw new Error(data?.error || `HTTP ${res.status}`);
      result = data;
    } catch (err) {
      console.error('Personality read failed', err);
      result = null;
    }
    if (!alive) return;
    renderResult();
  }

  function bars() {
    return TRAITS.map((t) => {
      const [lo, hi] = TRAIT_ENDS[lang][t];
      return `
        <div class="qs-bar">
          <p class="qs-bar-name">${esc(TRAIT_NAMES[lang][t])}</p>
          <div class="qs-bar-track"><i style="${lang === 'ar' ? 'right' : 'left'}:${scores[t]}%"></i></div>
          <p class="qs-bar-ends label"><span>${esc(lo)}</span><span>${esc(hi)}</span></p>
          ${result?.traits?.[t] ? `<p class="qs-bar-why">${esc(result.traits[t])}</p>` : ''}
        </div>`;
    }).join('');
  }

  function renderResult() {
    const r = result;
    root.innerHTML = `
      <div class="qs-result">
        <div class="qs-hero">
          <div class="qs-twin halo-avatar" aria-hidden="true"></div>
          <div>
            <p class="label">${T().yourHalo}</p>
            <h3 class="qs-type">${esc(r?.title || (lang === 'ar' ? 'Halo بتاعك' : 'Your Halo'))}</h3>
            <p class="qs-why label">${esc(lookWhy(scores, lang))}</p>
            ${r?.summary ? `<p class="qs-p">${esc(r.summary)}</p>` : `<p class="qs-fine">${T().error}</p>`}
          </div>
        </div>
        <div class="qs-bars">${bars()}</div>
        ${r?.teammate ? `
          <div class="qs-team">
            <p class="label">${T().teammate}</p>
            <div class="qs-team-grid">
              <div><h4>${T().strengths}</h4><ul>${(r.teammate.strengths || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
              <div><h4>${T().worksBest}</h4><p>${esc(r.teammate.worksBest)}</p></div>
              <div><h4>${T().collaborate}</h4><p>${esc(r.teammate.collaborate)}</p></div>
            </div>
            ${r.withNehal ? `<p class="qs-nehal"><span class="label">${T().withNehal}</span>${esc(r.withNehal)}</p>` : ''}
          </div>` : ''}
        <div class="qs-row qs-actions">
          <button type="button" class="demo-btn is-primary qs-card-btn">${T().card}</button>
          <button type="button" class="demo-btn qs-again">${T().again}</button>
        </div>
        <div class="qs-card" hidden></div>
        <p class="qs-fine">${T().note}</p>
      </div>`;
    mountTwin(root.querySelector('.qs-twin'));
    act('happy', r?.title ? (lang === 'ar' ? `طلعت ${r.title}!` : `You’re ${r.title}!`) : null);
    root.querySelector('.qs-again').addEventListener('click', renderStart);
    root.querySelector('.qs-card-btn').addEventListener('click', makeCard);
    root.scrollTop = 0;
  }

  async function mountTwin(el) {
    if (!alive || !el.isConnected) return;
    twin = createHaloAvatar(el, { strands: 900, look: lookFor(scores), moment: null });
    if (visible) twin.start();
    // a happy hello, then the face it rests with
    twin.setState('happy');
    setTimeout(() => twin?.setState?.(restFor(scores)), 2200);
  }
  function destroyTwin() {
    twin?.destroy?.();
    twin = null;
  }

  async function makeCard(e) {
    const btn = e.currentTarget;
    const box = root.querySelector('.qs-card');
    btn.disabled = true;
    try {
      const { drawQuestCard } = await import('./questCard.js');
      const rest = restFor(scores);
      const portrait = twin?.snapshot?.(rest === 'idle' ? 'happy' : rest, 560);
      twin?.setState?.(rest);
      const canvas = drawQuestCard({ lang, scores, title: result?.title, portrait });
      const url = canvas.toDataURL('image/png');
      const name = 'my-halo.png';
      box.hidden = false;
      box.innerHTML = `
        <img src="${url}" alt="${esc(result?.title || 'My Halo')}" />
        <div class="qs-row">
          <a class="demo-btn is-primary" href="${url}" download="${name}">${T().download}</a>
          <button type="button" class="demo-btn qs-share" hidden>${T().share}</button>
        </div>`;
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const file = blob && new File([blob], name, { type: 'image/png' });
      const share = box.querySelector('.qs-share');
      if (file && navigator.canShare?.({ files: [file] })) {
        share.hidden = false;
        share.addEventListener('click', () =>
          navigator.share({ files: [file], title: 'My Halo', text: 'I found my Halo on nehalalaa.com' }).catch(() => {}),
        );
      }
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (err) {
      console.error('Quest card failed', err);
    } finally {
      btn.disabled = false;
    }
  }

  renderStart();

  return {
    pause() {
      visible = false;
      twin?.stop?.();
      world?.stop();
      wHalo?.stop();
      audio?.pause();
    },
    resume() {
      visible = true;
      twin?.start?.();
      world?.start();
      wHalo?.start();
      audio?.resume();
    },
    destroy() {
      alive = false;
      destroyWorld();
      destroyTwin();
      root.replaceChildren();
    },
  };
}
