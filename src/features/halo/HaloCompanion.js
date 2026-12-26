/**
 * Halo as a guide that follows the visitor around the site.
 *
 * A small Halo floats in the bottom-right corner on every section up to the chat (where the
 * big Halo lives). On the first visit it is born from the hero's light: a stream of the
 * name's particles peels off and gathers into it. It:
 *  - says one line the first time each section comes into view,
 *  - reacts when a case study is opened ("Drag the box onto the strawberry…"),
 *  - offers a short guided tour: it scrolls the page itself, opens the best case
 *    studies and narrates each stop, with Next / Stop and a progress bar; scrolling by hand
 *    pauses it, and a boop resumes,
 *  - opens a small menu when booped (tour, ask Halo, automate my task, interview me, hide),
 *  - keeps its personality: petting, stretching its fur, making it dizzy.
 *
 * createHaloCompanion(app) → { destroy }
 */
import './halo-companion.css';
import { createHaloAvatar } from './HaloAvatar.js';
import { currentMoment, MOMENTS } from './haloMoments.js';
import { listenForBlow } from './blow.js';
import { createCabinetHints } from './cabinetHints.js';
import { createHaloPlay } from './haloPlay.js';
import { LINES, pickLine } from './haloLines.js';
import { createHaloHome } from './haloHome.js';
import { t, lang, setLang, langChosen } from './haloLang.js';
import { count } from '../../shared/visits.js';

const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// First time each section is seen.
const INTROS = {
  about: { line: 'That’s Nehal. Nine awards, 451K records processed, and a lot of automations.', mood: 'proud' },
  projects: { line: 'Every project here has a live demo. Open one and play!', mood: 'nerd' },
  cabinet: { line: 'She was on national TV! Want to see?', mood: 'starstruck' }, // with a button: see showTv()
  journey: { line: 'Scroll slowly: the light follows her path from the lab to automation.', mood: 'curious' },
  skills: { line: 'Click any light on the lake to see which projects used that tool.', mood: 'amazed' },
};

// When a case study is opened by hand.
const ON_PROJECT = {
  'AI Automation': 'Her day job! Run the demo and watch a workflow go step by step.',
  'This portfolio': 'Meta! Type a word into the demo and it turns into particles.',
  'AI Recruitment Automation': 'Score the candidates yourself, or switch to “Get interviewed” and let me interview you!',
};

const TOUR = [
  { section: 'about', line: 'This is Nehal: an AI Automation Engineer who started out in biotech labs.' },
  {
    section: 'studio',
    line: 'Her automation studio: tell me a task you do by hand and I’ll draw its automation on this chalkboard. Try it after the tour!',
  },
  {
    section: 'projects',
    project: 'AI Automation',
    line: 'Her current work: automations and AI agents that take whole processes off people’s hands.',
  },
  {
    section: 'projects',
    project: 'AI Recruitment Automation',
    line: 'A hiring platform she built: it reads CVs, scores them with an explainable formula and interviews candidates.',
  },
  {
    section: 'cabinet',
    device: 'tv',
    act: 'play',
    stay: true,
    line: 'She was on national TV! Hold on, I’ll turn it on for you.',
  },
  {
    section: 'cabinet',
    device: 'second',
    act: 'flip',
    line: 'Her cabinet. Flip… hello, Prime Minister!',
  },
  {
    section: 'cabinet',
    device: 'mnn',
    act: 'print',
    stay: true,
    line: 'Look at this one. It prints MEAT!',
  },
  { section: 'journey', line: 'Her path: MSA & Greenwich, an AI diploma at Zewail City, now a master’s at AUC.' },
  { section: 'skills', line: '38 tools, from n8n and LangChain to YOLO11. Each light links to where she used it.' },
];

export function createHaloCompanion(app) {
  const root = document.createElement('aside');
  root.className = 'halo-pal';
  root.setAttribute('aria-label', 'Halo, your guide');
  root.innerHTML = `
    <div class="halo-pal-bubble" role="status" aria-live="polite">
      <p class="halo-pal-step label"></p>
      <p class="halo-pal-text"></p>
      <div class="halo-pal-actions"></div>
      <span class="halo-pal-progress" aria-hidden="true"></span>
    </div>
    <div class="halo-pal-avatar" aria-hidden="true"></div>
    <button type="button" class="halo-pal-key">Talk to Halo</button>
  `;
  document.body.appendChild(root);

  const bubble = root.querySelector('.halo-pal-bubble');
  const stepEl = root.querySelector('.halo-pal-step');
  const text = root.querySelector('.halo-pal-text');
  const actions = root.querySelector('.halo-pal-actions');
  const progress = root.querySelector('.halo-pal-progress');
  const halo = createHaloAvatar(root.querySelector('.halo-pal-avatar'), { strands: 520 });

  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch {
        /* private mode */
      }
    },
  };

  let visible = false;
  let dismissed = sessionStorage.getItem('halo-pal') === 'off';
  let section = '';
  const seen = new Set();
  let typing = 0;
  let hideTimer = 0;
  let idleTimer = 0;
  let lastProjectLine = 0;
  let greeted = false;
  let tour = null; // { step, timer, paused }
  let tourScrolling = false;
  let born = reduced || sessionStorage.getItem('halo-born') === '1';
  let birthing = false;
  let cabinetOut = false; // on a phone, a prototype is out
  let hinting = false; // flying around the cabinet with a hint
  const toured = () => store.get('halo-toured') === '1';

  // ---- bubble -----------------------------------------------------------------------
  function say(line, { ms = 6000, buttons = [], mood, step = '', duration = 0 } = {}) {
    line = t(line);
    bubble.dir = /[\u0621-\u064a]/.test(line) && !/^Ta-da|^Hi,/.test(line) ? 'rtl' : 'ltr';
    clearTimeout(hideTimer);
    clearInterval(typing);
    stepEl.textContent = step;
    stepEl.hidden = !step;
    actions.replaceChildren(
      ...buttons.map((b) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'halo-pal-btn' + (b.quiet ? ' is-quiet' : '');
        el.textContent = t(b.label);
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!b.keep) hide();
          b.run();
        });
        return el;
      }),
    );
    // a bar that drains while the tour waits on this stop
    progress.style.transition = 'none';
    progress.style.transform = 'scaleX(1)';
    progress.hidden = !duration;
    if (duration) {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          progress.style.transition = `transform ${duration}ms linear`;
          progress.style.transform = 'scaleX(0)';
        }),
      );
    }
    // size the bubble for the whole line first, so it doesn't grow while typing
    bubble.style.width = '';
    text.textContent = line;
    bubble.style.width = `${bubble.offsetWidth + 1}px`;
    bubble.classList.add('is-on');
    if (mood) halo.setState(mood, { holdMs: 1800 });
    if (reduced) text.textContent = line;
    else {
      let i = 0;
      text.textContent = '';
      typing = setInterval(() => {
        i += 2;
        text.textContent = line.slice(0, i);
        halo.speak(line[i - 1]);
        if (i >= line.length) clearInterval(typing);
      }, 26);
    }
    if (ms) hideTimer = setTimeout(hide, ms + line.length * 22);
  }
  function hide() {
    clearTimeout(hideTimer);
    clearInterval(typing);
    bubble.classList.remove('is-on');
  }

  // ---- flying -----------------------------------------------------------------------
  // In the cabinet Halo leaves his corner to stand next to things.
  function flyTo(x, y) {
    const r = { w: root.offsetWidth, h: root.offsetHeight };
    const css = getComputedStyle(root);
    const homeX = window.innerWidth - parseFloat(css.right) - r.w / 2;
    const homeY = window.innerHeight - parseFloat(css.bottom) - r.h / 2;
    root.style.setProperty('--fly-x', `${Math.round(x - homeX)}px`);
    root.style.setProperty('--fly-y', `${Math.round(y - homeY)}px`);
    root.classList.add('is-flying');
  }
  function flyHome() {
    root.classList.remove('is-flying', 'is-tip');
    document.documentElement.classList.remove('is-halo-tour');
  }
  const hints = reduced
    ? null
    : createCabinetHints({
        halo: { gesture: halo.gesture, look: halo.look, size: () => root.offsetWidth },
        can: () => born && !dismissed && !tour && !filming && !turningOn && (visible || cabinetOut) && !bubble.classList.contains('is-on'),
        fly: (x, y) => {
          hinting = true;
          update();
          flyTo(x, y);
        },
        tip: (word) => {
          root.classList.add('is-tip');
          say(word, { ms: 0 });
        },
        home: () => {
          hinting = false;
          if (root.classList.contains('is-tip')) hide();
          flyHome();
          update();
        },
      });

  // ---- menu -------------------------------------------------------------------------
  let momentSaid = false;
  function menu() {
    if (tour?.paused) {
      say('Pick up where we left off?', {
        ms: 9000,
        mood: 'curious',
        buttons: [
          { label: 'Resume tour', run: () => resumeTour() },
          { label: 'End it', quiet: true, run: () => endTour(false) },
        ],
      });
      return;
    }
    const today = MOMENTS[currentMoment()];
    say(today && !momentSaid && (momentSaid = true) ? `${t(today.line)} ${t('What can I do for you?')}` : pick(['Hi! What can I do for you?', 'You rang?', 'Hello hello!']), {
      ms: 10000,
      mood: 'happy',
      buttons: [
        { label: toured() ? 'Tour again' : 'Quick tour', run: () => startTour() },
        { label: 'Ask me something', run: () => goChat() },
        { label: 'Automate my task', run: () => goStudio() },
        { label: 'Interview me', run: () => goInterview() },
        { label: 'One-page summary', run: () => onePager() },
        { label: 'Halo stickers', run: () => stickers() },
        { label: lang() === 'ar' ? 'English' : 'عربي', quiet: true, run: () => switchTo(lang() === 'ar' ? 'en' : 'ar') },
        { label: 'Hide', quiet: true, run: () => dismiss() },
      ],
    });
  }

  // Loaded on demand: most visitors never open them.
  function onePager(jd = '') {
    count('halo_moment', { halo_moment: 'one-page summary' }, { once: true });
    import('./onePager.js').then((m) => m.openOnePager({ jd }));
  }
  function stickers() {
    count('halo_moment', { halo_moment: 'stickers' }, { once: true });
    say('Say cheese! Drawing my best faces…', { ms: 2600, mood: 'party' });
    import('./haloStickers.js').then((m) => m.openStickerPack());
  }

  function goChat(prefill = '') {
    app.scrollToSection('chatbot', () => {
      const input = document.querySelector('#chatbot-section textarea, #chatbot-section input[type="text"]');
      if (!input) return;
      if (prefill) input.value = prefill;
      input.focus({ preventScroll: true });
    });
  }
  function goStudio() {
    app.scrollToSection('studio', () => document.querySelector('#studio-section .st-ask textarea')?.focus({ preventScroll: true }));
  }
  function goInterview() {
    if (location.hash === '#interview') history.replaceState(null, '', location.pathname + location.search);
    location.hash = 'interview';
  }
  function dismiss() {
    dismissed = true;
    sessionStorage.setItem('halo-pal', 'off');
    setVisible(false);
  }

  // ---- tour -------------------------------------------------------------------------
  function startTour() {
    endTour(false, true);
    tour = { step: 0, timer: 0, paused: false };
    root.classList.add('is-touring');
    runStep();
  }

  async function runStep() {
    if (!tour) return;
    clearTimeout(tour.timer);
    const i = tour.step;
    if (i >= TOUR.length) return finishTour();
    const stop = TOUR[i];
    count('tour_stop', { tour_stop: `${i + 1} ${{ tv: 'TV', second: 'Prime Minister', mnn: 'Meat printer' }[stop.device] || stop.project || stop.section}` }, { once: true });
    hide();
    halo.setState('thinking', { holdMs: 900 });

    tourScrolling = true;
    await new Promise((done) => {
      if (stop.device) {
        // the cabinet scrolls to its shelf and picks it up by itself, then says so
        const out = (e) => e.detail && finish();
        const finish = () => {
          window.removeEventListener('cabinet:out', out);
          setTimeout(done, 1500); // let it float out
        };
        window.addEventListener('cabinet:out', out);
        setTimeout(finish, 9000);
        window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { device: stop.device } }));
      } else if (stop.project) {
        // open the case study; the projects section scrolls it into view itself
        const go = () => {
          window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: stop.project } }));
          setTimeout(done, 900);
        };
        if (section === 'projects') go();
        else app.scrollToSection('projects', go);
      } else app.scrollToSection(stop.section, () => setTimeout(done, 250));
      setTimeout(done, stop.device ? 11000 : 2600); // never hang on a scroll that didn't report back
    });
    tourScrolling = false;
    if (!tour || tour.step !== i || tour.paused) return;

    const cabinet = stop.device && hints?.cabinet;
    if (cabinet) {
      // short words, and the thing itself does the talking
      document.documentElement.classList.add('is-halo-tour');
      const box = window.innerWidth > 1000 && cabinet.thing();
      if (box) flyTo(Math.max(130, box.x - box.w / 2 - 90), Math.min(window.innerHeight - 90, box.y + box.h * 0.2));
      setTimeout(() => tour?.step === i && cabinet.do(stop.act), stop.act === 'play' ? 1900 : 700);
    }
    // Something to watch (the episode, the steak) goes on until they press Next. The rest gives
    // them time to read it and look around.
    const duration = stop.stay ? 0 : Math.max(stop.device ? 13000 : 11000, stop.line.length * 110);
    const last = i === TOUR.length - 1;
    halo.gesture(root.classList.contains('is-flying') ? 'point-right' : 'point', 3200); // "look, over here"
    say(stop.line, {
      ms: 0,
      mood: i === 0 ? 'happy' : pick(['happy', 'curious', 'speaking']),
      step: `${t('Tour')} · ${i + 1}/${TOUR.length}`,
      duration,
      buttons: [
        { label: last ? 'Finish' : 'Next', keep: true, run: () => next() },
        { label: 'Stop', quiet: true, run: () => endTour(true) },
      ],
    });
    if (duration) tour.timer = setTimeout(next, duration);
  }
  function next() {
    if (!tour) return;
    tour.step++;
    flyHome();
    runStep();
  }
  function pauseTour() {
    if (!tour || tour.paused) return;
    clearTimeout(tour.timer);
    flyHome();
    tour.paused = true;
    root.classList.remove('is-touring');
    say('Okay, you drive! Boop me to pick the tour back up.', { ms: 5200, mood: 'shy' });
  }
  function resumeTour() {
    if (!tour) return startTour();
    tour.paused = false;
    root.classList.add('is-touring');
    runStep();
  }
  function endTour(spoken, silent = false) {
    if (tour) clearTimeout(tour.timer);
    if (tour) flyHome();
    tour = null;
    root.classList.remove('is-touring');
    if (spoken) say('No problem. I’m right here if you need me.', { ms: 4000, mood: 'shy' });
    else if (!silent) hide();
  }
  function finishTour() {
    store.set('halo-toured', '1');
    count('tour_finished');
    tour = null;
    root.classList.remove('is-touring');
    halo.setState('happy', { holdMs: 2600 });
    say('That’s the tour! Want to see how she fits your role, or let me interview you?', {
      ms: 16000,
      mood: 'happy',
      buttons: [
        { label: 'Check a role', run: () => goChat(t('Is Nehal a fit for this role? ')) },
        { label: 'Interview me', run: () => goInterview() },
        { label: 'Keep exploring', quiet: true, run: () => {} },
      ],
    });
  }

  // A hand on the wheel or the screen pauses the tour (not the tour's own scrolling).
  const onManualScroll = () => {
    if (tour && !tour.paused && !tourScrolling) pauseTour();
  };
  window.addEventListener('wheel', onManualScroll, { passive: true });
  window.addEventListener('touchmove', onManualScroll, { passive: true });

  // ---- where are we? --------------------------------------------------------------------
  const ids = ['home', 'about', 'studio', 'projects', 'cabinet', 'journey', 'skills', 'chatbot'];
  function currentSection() {
    const mid = window.innerHeight / 2;
    for (const id of ids) {
      const r = document.getElementById(`${id}-section`)?.getBoundingClientRect();
      if (r && r.top <= mid && r.bottom >= mid) return id;
    }
    return section;
  }
  function inHero() {
    const r = document.getElementById('home-section')?.getBoundingClientRect();
    return !!r && r.bottom > window.innerHeight * 0.35;
  }
  function inChat() {
    const r = document.getElementById('chatbot-section')?.getBoundingClientRect();
    return !!r && r.top < window.innerHeight * 0.55;
  }
  /** The studio has its own Halo at the chalkboard; one Halo on screen at a time. */
  function inStudio() {
    const r = document.getElementById('studio-section')?.getBoundingClientRect();
    return !!r && r.top < window.innerHeight * 0.6 && r.bottom > window.innerHeight * 0.4;
  }

  function setVisible(on) {
    if (on === visible) return;
    visible = on;
    root.classList.toggle('is-on', on);
    if (on) {
      halo.start();
      armIdle();
      // the section may have changed while it was hidden: greet / introduce it now
      setTimeout(() => visible && onSection(section), 700);
    } else {
      halo.stop();
      hide();
      clearTimeout(idleTimer);
    }
  }

  function onSection(id) {
    if (!visible || tour) return;
    if (!greeted) {
      greeted = true;
      seen.add(id);
      arrive();
      return;
    }
    if ((home.on && !home.along) || play.busy) return;
    // the question about the TV only makes sense in front of it
    if (id !== 'cabinet' && bubble.classList.contains('is-on') && text.textContent === t(INTROS.cabinet.line)) hide();
    if (seen.has(id) || !INTROS[id]) return;
    seen.add(id);
    if (bubble.classList.contains('is-on') && actions.childElementCount) return; // don't talk over a question
    if (id === 'cabinet') {
      return say(INTROS[id].line, { mood: INTROS[id].mood, ms: 12000, buttons: [{ label: 'Show me', run: () => window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { device: 'tv' } })) }] });
    }
    say(INTROS[id].line, { mood: INTROS[id].mood });
  }

  // ---- somebody walks in ------------------------------------------------------------
  // They catch him in the middle of something, he asks which language to speak, then says hello.
  const home = createHaloHome({
    avatar: root.querySelector('.halo-pal-avatar'),
    halo,
    say: (kind, { mood, ms }) => play.react(kind, mood, { ms, always: true }),
  });
  async function arrive() {
    if (!reduced) await home.visit();
    if (!visible || tour) return;
    if (langChosen()) return greet();
    let answered = false;
    const answer = (l) => {
      answered = true;
      setLang(l);
      greet();
    };
    halo.gesture('wave', 2400);
    say(`${section === 'home' ? 'Ta-da!' : 'Hi,'} I’m Halo. English, ولا نتكلم عربي؟`, {
      ms: 11000,
      mood: 'happy',
      buttons: [
        { label: 'English', run: () => answer('en') },
        { label: 'عربي', run: () => answer('ar') },
      ],
    });
    // no answer: English it is, for this visit
    setTimeout(() => !answered && visible && !tour && !play.busy && !bubble.classList.contains('is-on') && greet(), 14500);
  }
  function switchTo(l) {
    setLang(l);
    say(pick(['Hi! What can I do for you?', 'Hello hello!']), { ms: 3500, mood: 'happy' });
  }
  function greet() {
    const offer = [
      { label: 'Show me', run: () => startTour() },
      { label: 'I’ll explore', quiet: true, run: () => say('Have fun! Boop me anytime.', { ms: 3000, mood: 'shy' }) },
    ];
    if (toured()) {
      const today = MOMENTS[currentMoment()];
      say(today && Math.random() < 0.6 ? `${t('Welcome back!')} ${t(today.line)}` : 'Welcome back! Boop me if you want anything.', { ms: 5000, mood: 'happy' });
      halo.gesture('wave', 2200);
      return;
    }
    halo.gesture('wave', 2400);
    say(lateNight ? 'Want a quick tour of Nehal’s work?' : section === 'home' ? 'Ta-da! I’m Halo, made of Nehal’s light. Want a quick tour of her best work?' : 'Hi, I’m Halo! Want a quick tour of Nehal’s best work?', { ms: 14000, buttons: offer });
  }
  // Left alone for a while he gets on with his life, and is caught at it when they come back.
  let around = performance.now();
  const onAround = () => {
    around = performance.now();
    if (home.on && !home.along && greeted) home.caught();
  };
  window.addEventListener('pointermove', onAround, { passive: true });
  window.addEventListener('pointerdown', onAround, { passive: true });
  window.addEventListener('scroll', onAround, { passive: true });
  let hiddenAt = 0;
  const canSettle = () => visible && !tour && !play.busy && !home.on && born && section !== 'cabinet' && !cabinetOut && !bubble.classList.contains('is-on');
  const onTab = () => {
    if (document.hidden) hiddenAt = performance.now();
    else if (greeted && performance.now() - hiddenAt > 45000 && canSettle() && !reduced) home.visit();
  };
  document.addEventListener('visibilitychange', onTab);

  // ---- doing things together ---------------------------------------------------------
  // What the visitor is busy with, and what he does next to them meanwhile.
  const WITH_PROJECT = { 'AI Automation': 'code', 'This portfolio': 'paint', 'AI Recruitment Automation': 'study' };
  const WITH_SECTION = { home: ['music', 'game'], about: ['plant', 'eat'], journey: ['gym', 'eat'], skills: ['yoga', 'music'] };
  let filming = false; // a film is playing in the cabinet
  let freeUntil = 0; // he has something else to do first
  let wantKey = null;
  let wantSince = 0;
  const together = new Set(); // what he has already said something about
  const onFilm = (e) => {
    filming = e.detail;
    if (filming) besideTv();
    else if (!hinting && !tour) flyHome();
    update();
  };
  window.addEventListener('cabinet:film', onFilm);
  /** On a phone he sits in the gap between the screen and the words under it. */
  function besideTv() {
    if (window.innerWidth > 760 || tour) return;
    const words = document.querySelector('.shelf-card')?.getBoundingClientRect().top || window.innerHeight * 0.75;
    flyTo(window.innerWidth / 2, words - root.offsetHeight / 2 - 12);
  }
  // Whoever presses the TV gets it turned on for them, the first time: that press is their yes to
  // YouTube. Then he sits down with popcorn (withVisitor).
  let turningOn = false;
  let tvSeen = false;
  const onPicked = async (e) => {
    if (!e.detail || tour || tvSeen || dismissed || !hints) return;
    const isTv = () => hints.cabinet?.state().out === 'tv';
    await wait(60);
    if (!isTv()) return;
    tvSeen = true;
    turningOn = true;
    home.leave();
    update();
    await wait(1500); // let it float out
    if (isTv() && !filming) {
      besideTv();
      say('Hold on, I’ll turn it on for you.', { ms: 1500, mood: 'happy' });
      halo.gesture('point', 2200);
      await wait(2300);
      if (isTv() && !filming) hints.cabinet.do('play');
    }
    turningOn = false;
    if (!filming) flyHome();
    update();
  };
  window.addEventListener('cabinet:out', onPicked);
  // Spinning one of her prototypes like a top makes him nervous.
  let whirlAt = -Infinity;
  const onWhirl = async () => {
    const now = performance.now();
    if (now - whirlAt < 14000 || tour || filming || turningOn || dismissed || play.busy) return;
    whirlAt = now;
    turningOn = true; // on a phone he is usually out of the way here
    home.leave();
    update();
    besideTv();
    const l = pickLine('careful', lang());
    say(l.text, { ms: 1900 });
    halo.setState(l.mood || 'scream', { holdMs: 2600 });
    await wait(3600);
    turningOn = false;
    if (!filming) flyHome();
    update();
  };
  window.addEventListener('cabinet:whirl', onWhirl);
  for (const k in WITH_SECTION) WITH_SECTION[k] = pick(WITH_SECTION[k]); // one each for this visit
  function withVisitor() {
    if (filming) return ['movie', 600];
    if (section === 'projects') {
      const name = document.querySelector('.work-row[aria-expanded="true"] .work-name')?.textContent.trim();
      return name && WITH_PROJECT[name] ? [WITH_PROJECT[name], 2500] : null;
    }
    return WITH_SECTION[section] ? [WITH_SECTION[section], 7000] : null;
  }
  const followTimer = setInterval(() => {
    if (reduced) return;
    const now = performance.now();
    const ok = visible && born && greeted && (!tour || filming) && !play.busy && !hinting && !turningOn;
    const [key, after] = (ok && withVisitor()) || [null, 0];
    if (key !== wantKey) {
      wantKey = key;
      wantSince = now;
    }
    if (home.along && home.along !== key) return home.leave(play.busy);
    if (!key || home.on || now < freeUntil || now - wantSince < after) return;
    if (key !== 'movie' && (halo.state !== 'idle' || bubble.classList.contains('is-on'))) return;
    if (!home.join(key) || together.has(key) || tour) return;
    together.add(key);
    setTimeout(() => home.along === key && play.react(`with_${key}`, undefined, { ms: 2600 }), 900);
  }, 400);

  let ticking = false;
  function update() {
    ticking = false;
    if (!born && !birthing && !dismissed) {
      // Reloaded halfway down the page: the name isn't on screen, so just appear.
      if (!inHero()) born = true;
    }
    // The tour keeps its guide on screen, even at the studio stop.
    const want = !dismissed && born && !inChat() && (!inStudio() || !!tour) && (!cabinetOut || !!tour || hinting || filming || turningOn);
    setVisible(want);
    root.classList.toggle('is-hero', inHero()); // sit above the hero's footer line
    const id = currentSection();
    if (id !== section) {
      section = id;
      onSection(id);
    }
  }
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  // On a phone the card of a prototype needs the corner Halo sits in.
  const onCabinet = (e) => {
    cabinetOut = e.detail && window.innerWidth <= 760;
    update();
  };
  window.addEventListener('cabinet:out', onCabinet);
  setTimeout(update, 600);

  // ---- born from the hero's light ---------------------------------------------------
  // Once the name has formed, a stream of its particles peels off, arcs down to the corner
  // and gathers into a ball of light that becomes Halo.
  function birth() {
    if (born || birthing || dismissed) return;
    if (!inHero()) {
      born = true;
      return update();
    }
    birthing = true;
    const target = root.getBoundingClientRect();
    const tx = target.left + target.width / 2;
    const ty = target.top + target.height / 2;

    // Sources: the live particles of the name, else points scattered over where it sits.
    const starts = [];
    const field = window.particleStage;
    const slot = document.querySelector('#home-section .name-slot')?.getBoundingClientRect();
    if (field?.pos && slot) {
      const { pos, count } = field;
      const sy = window.scrollY;
      const idx = [];
      for (let i = 0; i < count; i++) {
        const x = pos[i * 3];
        const y = pos[i * 3 + 1] - sy;
        if (pos[i * 3 + 2] > 0.25 && x > slot.left && x < slot.right && y > slot.top && y < slot.bottom) idx.push(i);
      }
      for (let k = 0; k < 340 && idx.length; k++) {
        const i = idx.splice(Math.floor(Math.random() * idx.length), 1)[0];
        starts.push([pos[i * 3], pos[i * 3 + 1] - sy]);
      }
    }
    if (starts.length < 80 && slot) {
      for (let k = starts.length; k < 300; k++) {
        starts.push([slot.left + Math.random() * slot.width, slot.top + Math.random() * slot.height]);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.className = 'halo-birth';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // Each mote flies on a curved path, the rightmost ones leaving first.
    const maxX = Math.max(...starts.map((p) => p[0]));
    const motes = starts.map(([x, y]) => {
      const lead = (maxX - x) / Math.max(1, innerWidth);
      return {
        x0: x,
        y0: y,
        cx: x + (tx - x) * (0.2 + Math.random() * 0.4) + (Math.random() - 0.5) * 220,
        cy: Math.min(y, ty) - 60 - Math.random() * 160,
        delay: lead * 420 + Math.random() * 220,
        dur: 650 + Math.random() * 350,
        size: 0.8 + Math.random() * 1.4,
        px: x,
        py: y,
      };
    });
    const total = motes.length;
    const t0 = performance.now();
    let arrived = 0;

    const frame = (now) => {
      const t = now - t0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalCompositeOperation = 'lighter';
      arrived = 0;
      for (const m of motes) {
        const k = Math.min(1, Math.max(0, (t - m.delay) / m.dur));
        if (k >= 1) {
          arrived++;
          continue;
        }
        if (k <= 0) continue;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ease in-out
        const u = 1 - e;
        const x = u * u * m.x0 + 2 * u * e * m.cx + e * e * tx;
        const y = u * u * m.y0 + 2 * u * e * m.cy + e * e * ty;
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k * 0.4)})`;
        ctx.lineWidth = m.size;
        ctx.beginPath();
        ctx.moveTo(m.px, m.py);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
        m.px = x;
        m.py = y;
      }
      // the gathering ball of light
      const g = arrived / total;
      if (g > 0) {
        const r = 8 + g * target.width * 0.32;
        const grad = ctx.createRadialGradient(tx, ty, 0, tx, ty, r * 1.8);
        grad.addColorStop(0, `rgba(255,255,255,${0.35 + g * 0.6})`);
        grad.addColorStop(0.45, `rgba(255,255,255,${0.15 + g * 0.3})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(tx, ty, r * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (arrived < total && t < 2400) requestAnimationFrame(frame);
      else hatch();
    };
    requestAnimationFrame(frame);

    function hatch() {
      born = true;
      birthing = false;
      sessionStorage.setItem('halo-born', '1');
      root.classList.add('is-hatching');
      update();
      halo.setState('surprised', { holdMs: 900 });
      canvas.style.transition = 'opacity 0.6s ease';
      canvas.style.opacity = '0';
      setTimeout(() => {
        canvas.remove();
        root.classList.remove('is-hatching');
      }, 700);
    }
  }

  if (!born) {
    const ready = document.fonts?.ready || Promise.resolve();
    // after the name has flown in and settled
    ready.then(() => setTimeout(birth, 1100));
  }

  // A case study opened by hand.
  const opened = new Map(); // case study title → when it was opened
  let fastLaneOffered = false;
  const onProjectClick = (e) => {
    const row = e.target.closest?.('.work-row');
    if (!row || tour || !visible) return;
    setTimeout(() => {
      if (row.getAttribute('aria-expanded') !== 'true') return;
      const title = row.querySelector('.work-name')?.textContent.trim();
      // Recruiter fast lane: three case studies opened within three minutes.
      opened.set(title, performance.now());
      const recent = [...opened.values()].filter((t) => performance.now() - t < 180000).length;
      if (recent >= 3 && !fastLaneOffered) {
        fastLaneOffered = true;
        say('Evaluating Nehal? I can put her on one page for you, tailored to your role if you like.', {
          ms: 14000,
          mood: 'curious',
          buttons: [
            { label: 'One-page summary', run: () => onePager() },
            { label: 'Not now', quiet: true, run: () => {} },
          ],
        });
        return;
      }
      const line = ON_PROJECT[title];
      if (!line || performance.now() - lastProjectLine < 15000) return;
      lastProjectLine = performance.now();
      say(line, { mood: 'nerd' });
    }, 700);
  };
  document.addEventListener('click', onProjectClick);

  // One nudge if they've been quiet for a while and never took the tour.
  function armIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!visible || tour || toured() || section === 'cabinet' || bubble.classList.contains('is-on')) return armIdle();
      say('Still exploring? I can show you the highlights.', {
        ms: 9000,
        mood: 'curious',
        buttons: [{ label: 'Show me', run: () => startTour() }],
      });
    }, 45000);
  }
  const onActivity = () => visible && armIdle();
  window.addEventListener('pointerdown', onActivity, { passive: true });

  // ---- reacting to where the visitor is ------------------------------------------------
  const hour = new Date().getHours();
  const lateNight = hour >= 23 || hour < 5;
  let lastHoverLine = 0;
  const lineOk = (gap = 20000) =>
    visible && !tour && !bubble.classList.contains('is-on') && performance.now() - lastHoverLine > gap;
  const nod = () => {
    avatarEl.classList.remove('is-nod');
    void avatarEl.offsetWidth;
    avatarEl.classList.add('is-nod');
  };
  const avatarEl = root.querySelector('.halo-pal-avatar');
  let lastRow = null;
  const onOver = (e) => {
    if (!visible || tour) return;
    const t = e.target;
    const row = t.closest?.('.work-row, .jr-item, .social-links a');
    if (!row || row === lastRow) return;
    lastRow = row;
    if (row.matches('.work-row')) return nod();
    if (row.matches('.social-links a')) {
      if (!lineOk(30000)) return;
      lastHoverLine = performance.now();
      const which = row.classList.contains('linkedin-icon') ? 'Say hi to her on LinkedIn!' : row.classList.contains('github-icon') ? 'Her code lives there. Go peek!' : 'Write to her. She reads every email.';
      say(which, { ms: 3000, mood: 'happy' });
      return;
    }
    nod();
  };
  const onOut = (e) => {
    if (lastRow && !lastRow.contains(e.relatedTarget)) lastRow = null;
  };
  document.addEventListener('pointerover', onOver, { passive: true });
  document.addEventListener('pointerout', onOut, { passive: true });

  // Late at night Halo is a little sleepy: it yawns now and then.
  let yawnTimer = 0;
  if (lateNight && !reduced) {
    yawnTimer = setInterval(() => {
      if (visible && !tour && halo.state === 'idle' && !bubble.classList.contains('is-on')) {
        halo.setState(Math.random() < 0.6 ? 'yawn' : 'sleepy', { holdMs: 2200 });
      }
    }, 38000);
  }

  // ---- peeking out from behind the name ---------------------------------------------
  const name = document.querySelector('#home-section .home-name');
  const slot = name?.querySelector('.name-slot');
  let peek = null; // { el, halo, tag }
  let peekTimer = 0;
  let peekHideTimer = 0;
  let peeking = false;
  let lastPeek = -Infinity;
  let peeks = 0;
  function ensurePeek() {
    if (peek || !name) return peek;
    const el = document.createElement('div');
    el.className = 'halo-peek';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="halo-peek-clip"><div class="halo-peek-avatar"></div></div><span class="halo-peek-tag"></span>';
    name.appendChild(el);
    const body = el.querySelector('.halo-peek-avatar');
    const ph = createHaloAvatar(body, { strands: 420 });
    // The peek is drawn *behind* the letters' particle canvas, so the page covers it. An
    // invisible hit area over its visible top half takes the pointer and hands it on.
    const hit = document.createElement('div');
    hit.className = 'halo-peek-hit';
    hit.setAttribute('aria-hidden', 'true');
    name.appendChild(hit);
    hit.addEventListener('pointerdown', (e) => body.dispatchEvent(new PointerEvent('pointerdown', e)));
    hit.addEventListener('pointermove', () => clearTimeout(peekHideTimer), { passive: true });
    hit.addEventListener('pointerleave', (e) => {
      body.dispatchEvent(new PointerEvent('pointerleave', e));
      if (!slot?.contains(e.relatedTarget)) hidePeek();
    });
    ph.on('boop', () => {
      hidePeek(0);
      setTimeout(menu, 500);
    });
    peek = { el, hit, halo: ph, tag: el.querySelector('.halo-peek-tag') };
    return peek;
  }
  function showPeek(clientX) {
    if (peeking || dismissed || birthing || !born || !inHero()) return;
    const p = ensurePeek();
    if (!p) return;
    const r = slot.getBoundingClientRect();
    const host = name.getBoundingClientRect();
    // peek out near where the pointer is, but never past the ends of the name
    const w = p.el.offsetWidth;
    const x = Math.min(r.right - w, Math.max(r.left, (clientX ?? r.left + Math.random() * r.width) - w / 2));
    p.el.style.left = `${x - host.left}px`;
    // The clip's bottom edge sits a little below the top of the letters. The name's box is
    // taller than the letters, so find their top from the particles under the peek.
    let letterTop = r.top + r.height * 0.22;
    const field = window.particleStage;
    if (field?.pos) {
      const sy = window.scrollY;
      let min = Infinity;
      for (let i = 0; i < field.count; i++) {
        const px = field.pos[i * 3];
        const py = field.pos[i * 3 + 1] - sy;
        if (field.pos[i * 3 + 2] > 0.3 && px > x && px < x + w && py > r.top && py < r.bottom && py < min) min = py;
      }
      if (min < Infinity) letterTop = min;
    }
    p.el.style.top = `${letterTop - host.top + 30 - p.el.offsetHeight}px`;
    Object.assign(p.hit.style, { left: p.el.style.left, top: p.el.style.top, width: `${w}px`, height: `${p.el.offsetHeight - 30}px` });
    peeks++;
    p.tag.textContent = t(peeks === 1 ? 'Boo!' : pick(['Hi!', 'Found me!', 'Peekaboo!', 'Shh, I’m hiding.']));
    peeking = true;
    lastPeek = performance.now();
    root.classList.add('is-away'); // the corner Halo is the one peeking
    hide();
    p.halo.start();
    p.halo.setState(peeks === 1 ? 'surprised' : pick(['peek', 'giggle', 'shush', 'wink', 'goofy']), { holdMs: 2200 });
    requestAnimationFrame(() => {
      p.el.classList.add('is-on');
      p.hit.classList.add('is-on');
    });
  }
  function hidePeek(delay = 600) {
    clearTimeout(peekTimer);
    peekTimer = 0;
    clearTimeout(peekHideTimer);
    if (!peeking) return;
    peekHideTimer = setTimeout(() => {
      peeking = false;
      peek.el.classList.remove('is-on');
      peek.hit.classList.remove('is-on');
      root.classList.remove('is-away');
      setTimeout(() => !peeking && peek.halo.stop(), 600);
    }, delay);
  }
  let lastX = 0;
  const onNameMove = (e) => {
    lastX = e.clientX;
    if (peeking) {
      clearTimeout(peekHideTimer);
      return;
    }
    if (peekTimer || performance.now() - lastPeek < 5000) return;
    // after hovering the name for a moment (moving or not)
    peekTimer = setTimeout(() => {
      peekTimer = 0;
      showPeek(lastX);
    }, 280);
  };
  const onNameLeave = (e) => {
    if (peek?.hit.contains(e.relatedTarget)) return;
    clearTimeout(peekTimer);
    peekTimer = 0;
    hidePeek();
  };
  const onNameTap = (e) => {
    if (e.pointerType === 'mouse' || peek?.hit.contains(e.target)) return;
    showPeek(e.clientX);
    hidePeek(2600);
  };
  slot?.addEventListener('pointermove', onNameMove, { passive: true });
  slot?.addEventListener('pointerleave', onNameLeave);
  slot?.addEventListener('pointerdown', onNameTap, { passive: true });

  // ---- personality ------------------------------------------------------------------
  halo.on('boop', () => {
    if (play.busy || (home.on && !home.along)) return;
    freeUntil = performance.now() + 14000;
    home.leave();
    menu();
  });
  // Dust: left alone for a while, Halo gets dusty. Blow into the mic (or shake the cursor
  // over it, or pet it) and it sneezes the dust away.
  halo.on('dusty', () => {
    if (tour || !visible || section === 'cabinet' || play.busy || home.on) return; // in the cabinet he only points
    say('I’m getting dusty… Blow it off?', {
      ms: 12000,
      mood: 'sleepy',
      buttons: [
        { label: 'Blow (uses your mic)', run: () => blowOff() },
        { label: matchMedia('(pointer: coarse)').matches ? 'Pet it off' : 'Shake it off', quiet: true, run: () => say(matchMedia('(pointer: coarse)').matches ? 'Stroke my fur!' : 'Wiggle your cursor over me, fast!', { ms: 4000 }) },
      ],
    });
  });
  async function blowOff() {
    say('Blow on your microphone!', { ms: 9000, mood: 'curious' });
    const blew = await listenForBlow();
    if (blew) halo.blow();
    else say('Couldn’t hear you. Wiggle your cursor over me instead!', { ms: 4200 });
  }
  halo.on('sneeze', () => say(pick(['ACHOO! …Thanks, much better.', 'Ah… ah… CHOO! Squeaky clean.']), { ms: 3400, mood: 'happy' }));

  // Left alone, Halo combs its fur. Now and then it says so.
  let lastBored = -Infinity;
  halo.on('bored', () => {
    if (performance.now() - lastBored < 90000 || tour || section === 'cabinet') return;
    lastBored = performance.now();
    play.react('bored', 'bored', { ms: 3800 });
  });
  const play = createHaloPlay({
    halo,
    lang,
    can: () => !tour && visible && (!home.on || !!home.along) && !(bubble.classList.contains('is-on') && actions.childElementCount),
    speak: (text, { ms }) => say(text, { ms }),
    room: { avatar: root.querySelector('.halo-pal-avatar'), shift: -0.62, doorAt: 0.12 },
  });
  halo.on('doubleboop', () => play.react('boop', 'laugh'));

  // Every so often, when nothing else is going on, Halo has a thought or wants a high five.
  let whims = 0;
  let whimAt = performance.now() + 50000;
  const whimTimer = setInterval(() => {
    const now = performance.now();
    if (now < whimAt || whims >= 7 || document.hidden) return;
    if (!visible || tour || !born || section === 'cabinet' || cabinetOut || play.busy || (home.on && !home.along) || (halo.state !== 'idle' && !home.along) || bubble.classList.contains('is-on')) return;
    if (now - around > 22000 && !reduced && !home.along) {
      whimAt = now + 30000;
      home.begin();
      return;
    }
    whims++;
    whimAt = now + 45000 + Math.random() * 35000;
    if (whims % 3 === 2) {
      freeUntil = now + 9000; // he needs his hands
      home.leave();
      play.highFive();
    }
    else if (whims % 3 === 1 && LINES.en[section]) play.react(section, 'curious', { ms: 3600 });
    else play.react('idle', 'curious', { ms: 3600 });
  }, 1000);
  root.querySelector('.halo-pal-key').addEventListener('click', menu);

  return {
    startTour,
    birth,
    onePager,
    stickers,
    destroy() {
      endTour(false, true);
      halo.destroy();
      clearTimeout(idleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('cabinet:out', onCabinet);
      hints?.destroy();
      window.removeEventListener('wheel', onManualScroll);
      window.removeEventListener('touchmove', onManualScroll);
      window.removeEventListener('pointerdown', onActivity);
      document.removeEventListener('click', onProjectClick);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      clearInterval(yawnTimer);
      clearInterval(whimTimer);
      play.destroy();
      home.destroy();
      clearInterval(followTimer);
      window.removeEventListener('cabinet:film', onFilm);
      window.removeEventListener('cabinet:out', onPicked);
      window.removeEventListener('cabinet:whirl', onWhirl);
      window.removeEventListener('pointermove', onAround);
      window.removeEventListener('scroll', onAround);
      window.removeEventListener('pointerdown', onAround);
      document.removeEventListener('visibilitychange', onTab);
      slot?.removeEventListener('pointermove', onNameMove);
      slot?.removeEventListener('pointerleave', onNameLeave);
      slot?.removeEventListener('pointerdown', onNameTap);
      peek?.halo.destroy();
      peek?.el.remove();
      peek?.hit.remove();
      root.remove();
    },
  };
}
