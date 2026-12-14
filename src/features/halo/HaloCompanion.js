/**
 * Halo as a guide that follows the visitor around the site.
 *
 * A small Halo floats in the bottom-right corner on every section up to the chat (where the
 * big Halo lives). On the first visit it is born from the hero's light: a stream of the
 * name's particles peels off and gathers into it. It:
 *  - says one line the first time each section comes into view,
 *  - reacts when a case study is opened ("Drag the box onto the strawberry…"),
 *  - offers a 60-second guided tour: it scrolls the page itself, opens the best case
 *    studies and narrates each stop, with Next / Stop and a progress bar; scrolling by hand
 *    pauses it, and a boop resumes,
 *  - opens a small menu when booped (tour, ask Halo, interview me, hide),
 *  - keeps its personality: petting, stretching its fur, making it dizzy.
 *
 * createHaloCompanion(app) → { destroy }
 */
import './halo-companion.css';
import { createHaloAvatar } from './HaloAvatar.js';
import { currentMoment, MOMENTS } from './haloMoments.js';
import { listenForBlow } from './blow.js';

const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// First time each section is seen.
const INTROS = {
  about: { line: 'That’s Nehal. Nine awards, 451K records processed, and a lot of automations.', mood: 'happy' },
  projects: { line: 'Every project here has a live demo. Open one and play!', mood: 'curious' },
  journey: { line: 'Scroll slowly: the light follows her path from the lab to automation.', mood: 'curious' },
  skills: { line: 'Click any light on the lake to see which projects used that tool.', mood: 'curious' },
  awards: { line: 'Psst. She presented Oxygreen to Egypt’s Prime Minister.', mood: 'surprised' },
};

// When a case study is opened by hand.
const ON_PROJECT = {
  'AI Automation': 'Her day job! Run the demo and watch a workflow go step by step.',
  'This portfolio': 'Meta! Type a word into the demo and it turns into particles.',
  'AI Recruitment Automation': 'Score the candidates yourself, or switch to “Get interviewed” and let me interview you!',
  RoboDoc: 'RoboDoc saw 430K medical images. Try making a few of them in the demo.',
  'Orion AI': 'Drag the box onto the strawberry. Can you beat 92%?',
  PolliBotics: 'Watch the robot plan its route. It’s 38% shorter than the naive one.',
  Oxygreen: 'Add Oxygreen units and watch the CO2 drop. It breathes!',
  'MNN-Slicer': 'Pick a shape and watch it get sliced and printed.',
  'Smart Collar': 'Make the cow sick. The collar notices. Don’t worry, she’s fictional.',
};

const TOUR = [
  { section: 'about', line: 'This is Nehal: an AI Automation Engineer who started out in biotech labs.' },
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
    section: 'projects',
    project: 'RoboDoc',
    line: 'RoboDoc, her AI diagnostic platform: 430K medical images and a string of first places.',
  },
  { section: 'journey', line: 'Her path: MSA & Greenwich, an AI diploma at Zewail City, now a master’s at AUC.' },
  { section: 'skills', line: '39 tools, from n8n and LangChain to YOLOv8. Each light links to where she used it.' },
  {
    section: 'awards',
    line: '12 awards and stages, 500K EGP in funding, and a pitch to Egypt’s Prime Minister.',
  },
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
  const toured = () => store.get('halo-toured') === '1';

  // ---- bubble -----------------------------------------------------------------------
  function say(line, { ms = 6000, buttons = [], mood, step = '', duration = 0 } = {}) {
    clearTimeout(hideTimer);
    clearInterval(typing);
    stepEl.textContent = step;
    stepEl.hidden = !step;
    actions.replaceChildren(
      ...buttons.map((b) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'halo-pal-btn' + (b.quiet ? ' is-quiet' : '');
        el.textContent = b.label;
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
        if (i % 4 === 0) halo.speak();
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
    say(today && !momentSaid && (momentSaid = true) ? `${today.line} What can I do for you?` : pick(['Hi! What can I do for you?', 'You rang?', 'Hello hello!']), {
      ms: 10000,
      mood: 'happy',
      buttons: [
        { label: toured() ? 'Tour again' : '60-second tour', run: () => startTour() },
        { label: 'Ask me something', run: () => goChat() },
        { label: 'Interview me', run: () => goInterview() },
        { label: 'One-page summary', run: () => onePager() },
        { label: 'Halo stickers', run: () => stickers() },
        { label: 'Hide', quiet: true, run: () => dismiss() },
      ],
    });
  }

  // Loaded on demand: most visitors never open them.
  function onePager(jd = '') {
    import('./onePager.js').then((m) => m.openOnePager({ jd }));
  }
  function stickers() {
    say('Say cheese! Drawing myself in eight moods…', { ms: 2600, mood: 'happy' });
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
    hide();
    halo.setState('thinking', { holdMs: 900 });

    tourScrolling = true;
    await new Promise((done) => {
      if (stop.project) {
        // open the case study; the projects section scrolls it into view itself
        const go = () => {
          window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: stop.project } }));
          setTimeout(done, 900);
        };
        if (section === 'projects') go();
        else app.scrollToSection('projects', go);
      } else app.scrollToSection(stop.section, () => setTimeout(done, 250));
      setTimeout(done, 2600); // never hang on a scroll that didn't report back
    });
    tourScrolling = false;
    if (!tour || tour.step !== i || tour.paused) return;

    const duration = Math.max(5200, stop.line.length * 62);
    const last = i === TOUR.length - 1;
    halo.gesture('point', 3200); // "look, over here"
    say(stop.line, {
      ms: 0,
      mood: i === 0 ? 'happy' : pick(['happy', 'curious', 'speaking']),
      step: `Tour · ${i + 1}/${TOUR.length}`,
      duration,
      buttons: [
        { label: last ? 'Finish' : 'Next', keep: true, run: () => next() },
        { label: 'Stop', quiet: true, run: () => endTour(true) },
      ],
    });
    tour.timer = setTimeout(next, duration);
  }
  function next() {
    if (!tour) return;
    tour.step++;
    runStep();
  }
  function pauseTour() {
    if (!tour || tour.paused) return;
    clearTimeout(tour.timer);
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
    tour = null;
    root.classList.remove('is-touring');
    if (spoken) say('No problem. I’m right here if you need me.', { ms: 4000, mood: 'shy' });
    else if (!silent) hide();
  }
  function finishTour() {
    store.set('halo-toured', '1');
    tour = null;
    root.classList.remove('is-touring');
    halo.setState('happy', { holdMs: 2600 });
    say('That’s the tour! Want to see how she fits your role, or let me interview you?', {
      ms: 16000,
      mood: 'happy',
      buttons: [
        { label: 'Check a role', run: () => goChat('Is Nehal a fit for this role? ') },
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
  const ids = ['home', 'about', 'projects', 'journey', 'skills', 'awards', 'chatbot'];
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
      if (lateNight) {
        say('Up late? Me too. *yawn* Want the 60-second tour of Nehal’s work?', {
          ms: 14000,
          mood: 'sleepy',
          buttons: [
            { label: 'Show me', run: () => startTour() },
            { label: 'I’ll explore', quiet: true, run: () => say('Have fun! Boop me anytime.', { ms: 3000, mood: 'shy' }) },
          ],
        });
      } else if (toured()) {
        const today = MOMENTS[currentMoment()];
        say(today && Math.random() < 0.6 ? `Welcome back! ${today.line}` : 'Welcome back! Boop me if you want anything.', { ms: 5000 });
        halo.gesture('wave', 2200);
      } else {
        halo.gesture('wave', 2400);
        say(section === 'home' ? 'Ta-da! I’m Halo, made of Nehal’s light. Want a 60-second tour of her best work?' : 'Hi, I’m Halo! Want a 60-second tour of Nehal’s best work?', {
          ms: 14000,
          buttons: [
            { label: 'Show me', run: () => startTour() },
            { label: 'I’ll explore', quiet: true, run: () => say('Have fun! Boop me anytime.', { ms: 3000, mood: 'shy' }) },
          ],
        });
      }
      return;
    }
    if (seen.has(id) || !INTROS[id]) return;
    seen.add(id);
    if (bubble.classList.contains('is-on') && actions.childElementCount) return; // don't talk over a question
    say(INTROS[id].line, { mood: INTROS[id].mood });
  }

  let ticking = false;
  function update() {
    ticking = false;
    if (!born && !birthing && !dismissed) {
      // Reloaded halfway down the page: the name isn't on screen, so just appear.
      if (!inHero()) born = true;
    }
    const want = !dismissed && born && !inChat();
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
        delay: lead * 900 + Math.random() * 420,
        dur: 1100 + Math.random() * 600,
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
      if (arrived < total && t < 4200) requestAnimationFrame(frame);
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
    ready.then(() => setTimeout(birth, 3200));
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
      say(line, { mood: 'curious' });
    }, 700);
  };
  document.addEventListener('click', onProjectClick);

  // One nudge if they've been quiet for a while and never took the tour.
  function armIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!visible || tour || toured() || bubble.classList.contains('is-on')) return armIdle();
      say('Still exploring? I can show you the highlights in 60 seconds.', {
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
    const row = t.closest?.('.work-row, .rec-row, .jr-item, .social-links a');
    if (!row || row === lastRow) return;
    lastRow = row;
    if (row.matches('.work-row')) return nod();
    if (row.matches('.rec-row')) {
      const title = row.querySelector('.rec-title')?.textContent || '';
      const top = row.closest('.rec-item')?.classList.contains('is-top');
      halo.pulse();
      halo.setState(top ? 'surprised' : 'happy', { holdMs: 900 });
      if (!lineOk()) return;
      let line = '';
      if (/prime minister/i.test(title)) line = 'The Prime Minister one! Oxygreen went all the way to the top.';
      else if (/funding/i.test(title)) line = '500,000 EGP of funding for RoboDoc. Not bad at all.';
      else if (/1st|best/i.test(title)) line = pick(['A first place!', 'Ooh, a winner.', 'Gold!']);
      if (line) {
        lastHoverLine = performance.now();
        say(line, { ms: 3200 });
      }
      return;
    }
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
        halo.setState('sleepy', { holdMs: 2200 });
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
    hit.addEventListener(
      'pointermove',
      (e) => {
        clearTimeout(peekHideTimer);
        if (!peeking) return;
        peekTarget = peekClampX(e.clientX);
        if (!peekFollow) peekFollow = requestAnimationFrame(followPeek);
      },
      { passive: true },
    );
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
    peekX = peekTarget = peekClampX(clientX ?? slot.getBoundingClientRect().left + Math.random() * slot.offsetWidth);
    placePeek(peekX, true);
    peeks++;
    p.tag.textContent = peeks === 1 ? 'Boo!' : pick(['Hi!', 'Found me!', 'Peekaboo!', 'Shh, I’m hiding.']);
    peeking = true;
    lastPeek = performance.now();
    root.classList.add('is-away'); // the corner Halo is the one peeking
    hide();
    p.halo.start();
    p.halo.setState(peeks === 1 ? 'surprised' : 'curious', { holdMs: 1400 });
    requestAnimationFrame(() => {
      p.el.classList.add('is-on');
      p.hit.classList.add('is-on');
    });
  }
  // peek out near the pointer, but never past the ends of the name
  function peekClampX(clientX) {
    const r = slot.getBoundingClientRect();
    const w = peek.el.offsetWidth;
    return Math.min(r.right - w, Math.max(r.left, clientX - w / 2));
  }
  let peekX = 0;
  let peekTarget = 0;
  let peekTopAt = 0;
  let peekFollow = 0;
  function placePeek(x, fresh = false) {
    const p = peek;
    const r = slot.getBoundingClientRect();
    const host = name.getBoundingClientRect();
    const w = p.el.offsetWidth;
    p.el.style.left = `${x - host.left}px`;
    // The clip's bottom edge sits a little below the top of the letters. The name's box is
    // taller than the letters, so find their top from the particles under the peek
    // (re-checked a few times a second while Halo slides along the name).
    const now = performance.now();
    if (fresh || now - peekTopAt > 140) {
      peekTopAt = now;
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
      const top = letterTop - host.top + 30 - p.el.offsetHeight;
      // ease between letter heights so it doesn't jump at the gap between words
      const cur = parseFloat(p.el.style.top);
      p.el.style.top = `${fresh || Number.isNaN(cur) ? top : cur + (top - cur) * 0.5}px`;
    }
    Object.assign(p.hit.style, { left: p.el.style.left, top: p.el.style.top, width: `${w}px`, height: `${p.el.offsetHeight - 30}px` });
  }
  // While it's peeking, Halo slides along the top of the name after the pointer and leans
  // into the way it's going.
  function followPeek() {
    peekFollow = 0;
    if (!peeking) return;
    const dx = peekTarget - peekX;
    peekX += dx * 0.16;
    placePeek(peekX);
    peek.el.querySelector('.halo-peek-avatar').style.rotate = `${Math.max(-18, Math.min(18, dx * 0.25))}deg`;
    if (Math.abs(dx) > 0.5) peekFollow = requestAnimationFrame(followPeek);
    else peek.el.querySelector('.halo-peek-avatar').style.rotate = '0deg';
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
      peekTarget = peekClampX(e.clientX);
      if (!peekFollow) peekFollow = requestAnimationFrame(followPeek);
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

  // ---- hide and seek: Halo pops out from random places around the site ------------------
  // Over the top of a heading, a project row, a photo… or from the left, right or bottom
  // edge of the screen. It stays a couple of seconds; booping it counts as finding it.
  let sneak = null; // { el, halo, tag }
  let sneakTimer = 0;
  let sneakAwayTimer = 0;
  let sneaking = false;
  let lastScroll = 0;
  const SNEAK_SPOTS =
    '.about-statement, .work-title, .work-row, .jr-title, .jr-item, .kit-title, .rec-heading, .rec-row, .agent-title, .work-case img, .work-case video';
  function ensureSneak() {
    if (sneak) return sneak;
    const el = document.createElement('div');
    el.className = 'halo-sneak';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="halo-sneak-clip"><div class="halo-sneak-avatar"></div></div><span class="halo-sneak-tag"></span>';
    document.body.appendChild(el);
    const body = el.querySelector('.halo-sneak-avatar');
    const h = createHaloAvatar(body, { strands: 420 });
    h.on('boop', foundSneak);
    body.addEventListener('pointerenter', () => clearTimeout(sneakAwayTimer));
    body.addEventListener('pointerleave', () => sneaking && sneakAway(700));
    sneak = { el, halo: h, tag: el.querySelector('.halo-sneak-tag') };
    return sneak;
  }
  function sneakSpot(size) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spots = [];
    // over the top edge of something on screen
    document.querySelectorAll(SNEAK_SPOTS).forEach((n) => {
      const r = n.getBoundingClientRect();
      if (r.width > size * 1.3 && r.top > size + 70 && r.top < vh - 60 && r.left >= 0 && r.right <= vw) {
        spots.push({ side: 'up', x: r.left + Math.random() * (r.width - size), y: r.top - size });
      }
    });
    // from the edges of the screen
    const edgeY = () => vh * (0.3 + Math.random() * 0.45);
    spots.push({ side: 'left', x: 0, y: edgeY() });
    spots.push({ side: 'right', x: vw - size, y: edgeY() });
    if (vw > 700) spots.push({ side: 'bottom', x: vw * (0.15 + Math.random() * 0.5), y: vh - size });
    return spots[Math.floor(Math.random() * spots.length)];
  }
  function scheduleSneak(ms = 16000 + Math.random() * 20000) {
    clearTimeout(sneakTimer);
    sneakTimer = setTimeout(() => trySneak(), ms);
  }
  function trySneak(force = false) {
    if (!force) {
      // wait for a calm moment: not while scrolling, talking, touring or in the chat
      const busy =
        document.hidden || dismissed || !born || birthing || tour || peeking || sneaking || inHero() || inChat() || (bubble.classList.contains('is-on') && actions.childElementCount);
      if (busy || performance.now() - lastScroll < 1200) return scheduleSneak(busy ? 9000 : 2500);
    }
    const s = ensureSneak();
    const size = window.innerWidth < 600 ? 84 : 110;
    const spot = sneakSpot(size);
    s.el.dataset.side = spot.side;
    Object.assign(s.el.style, { left: `${Math.round(spot.x)}px`, top: `${Math.round(spot.y)}px` });
    const finds = Number(store.get('halo-finds') || 0);
    s.tag.textContent = finds === 0 ? 'Psst! Boop me!' : pick(['Boo!', 'Peekaboo!', 'Psst!', 'Over here!', 'Hi!', 'Can’t catch me!']);
    sneaking = true;
    root.classList.add('is-away'); // the corner Halo is the one hiding
    hide();
    s.halo.start();
    s.halo.setState(pick(['curious', 'happy', 'surprised']), { holdMs: 1200 });
    requestAnimationFrame(() => s.el.classList.add('is-on'));
    sneakAway(finds === 0 ? 3600 : 2600);
  }
  function sneakAway(delay = 0) {
    clearTimeout(sneakAwayTimer);
    sneakAwayTimer = setTimeout(() => {
      if (!sneaking) return;
      sneaking = false;
      sneak.el.classList.remove('is-on');
      setTimeout(() => {
        if (!sneaking) sneak.halo.stop();
        if (!peeking) root.classList.remove('is-away');
      }, 320);
      scheduleSneak();
    }, delay);
  }
  function foundSneak() {
    if (!sneaking) return;
    const n = Number(store.get('halo-finds') || 0) + 1;
    store.set('halo-finds', String(n));
    sneak.halo.setState('happy', { holdMs: 900 });
    sneak.tag.textContent = 'You found me!';
    sneakAway(650);
    setTimeout(() => {
      halo.gesture('wave', 1400);
      say(n === 1 ? 'You found me! I hide around the site. Keep your eyes open.' : n % 5 === 0 ? `${n} finds! You’re officially the best at hide and seek.` : `Found me again! That’s ${n}.`, {
        ms: 3200,
        mood: 'happy',
      });
    }, 1000);
  }
  const onSneakScroll = () => {
    lastScroll = performance.now();
    // the spots over things move with the page, so Halo ducks back down
    if (sneaking && sneak.el.dataset.side === 'up') sneakAway(0);
  };
  window.addEventListener('scroll', onSneakScroll, { passive: true });
  if (!reduced) scheduleSneak(9000 + Math.random() * 8000);
  if (import.meta.env.DEV) window.__sneak = () => trySneak(true);

  // ---- personality ------------------------------------------------------------------
  halo.on('boop', menu);
  // Dust: left alone for a while, Halo gets dusty. Blow into the mic (or shake the cursor
  // over it, or pet it) and it sneezes the dust away.
  halo.on('dusty', () => {
    if (tour || !visible) return;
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
    if (performance.now() - lastBored < 90000 || tour) return;
    lastBored = performance.now();
    say(pick(['*combs fur* …anyone there?', 'Just fixing my fluff. Don’t mind me.', 'Bored. Boop me?']), { ms: 3800 });
  });
  halo.on('doubleboop', () => say('Boop boop! Hi!', { ms: 2600, mood: 'happy' }));
  halo.on('pet', () => say(pick(['Mmm, nice.', 'Purr… I mean, hello.', 'More of that, please.']), { ms: 2600, mood: 'happy' }));
  halo.on('hug', () => say('Aww. Hi to you too.', { ms: 2800, mood: 'shy' }));
  halo.on('stretch', (level) => {
    if (level >= 0.66) say('Hey! Not the fur!', { ms: 2600, mood: 'angry' });
    else if (level >= 0.33) say('Careful…', { ms: 2000, mood: 'error' });
  });
  halo.on('snap', () => say('OW. Rude.', { ms: 3000, mood: 'angry' }));
  halo.on('spin', () => say('Whoa… dizzy…', { ms: 3000, mood: 'dizzy' }));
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
      window.removeEventListener('wheel', onManualScroll);
      window.removeEventListener('touchmove', onManualScroll);
      window.removeEventListener('pointerdown', onActivity);
      document.removeEventListener('click', onProjectClick);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      clearInterval(yawnTimer);
      slot?.removeEventListener('pointermove', onNameMove);
      slot?.removeEventListener('pointerleave', onNameLeave);
      slot?.removeEventListener('pointerdown', onNameTap);
      peek?.halo.destroy();
      peek?.el.remove();
      clearTimeout(sneakTimer);
      clearTimeout(sneakAwayTimer);
      window.removeEventListener('scroll', onSneakScroll);
      sneak?.halo.destroy();
      sneak?.el.remove();
      peek?.hit.remove();
      root.remove();
    },
  };
}
