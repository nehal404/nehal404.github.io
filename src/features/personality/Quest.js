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
import { TRAITS, TRAIT_NAMES, TRAIT_ENDS, ITEMS, SCALE, SCENES, PROMPTS, UI } from './story.js';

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

/** How the visitor's Halo looks, from their scores. */
export function lookFor(s) {
  const n = (t) => s[t] / 100;
  const warm = n('A');
  const dream = n('O');
  // white light, warmed by agreeableness and tinted lilac by openness
  const tint = [
    1 - 0.05 * dream,
    1 - 0.07 * warm - 0.1 * dream,
    1 - 0.2 * warm + 0.02 * dream,
  ].map((c) => Math.max(0.7, Math.min(1, c)));
  return {
    curl: 0.5 + dream * 1.4,
    swirl: Math.max(0, dream - 0.55) * 0.5,
    tidy: n('C'),
    len: 0.82 + n('E') * 0.42,
    bright: 0.78 + n('E') * 0.42,
    frizz: Math.max(0, n('N') - 0.35) * 1.5,
    tint,
  };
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
    setDir();
    scene = 0;
    answers = {};
    choices = [];
    notes = [];
    result = null;
    root.innerHTML = `
      <div class="qs-start">
        <p class="label qs-kicker">${lang === 'ar' ? 'لعبة · حوالي ٣ دقايق' : 'A game · about 3 minutes'}</p>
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

  // ---------- the story ----------
  function progress() {
    const pct = Math.round((scene / SCENES.length) * 100);
    return `<div class="qs-progress" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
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
    if (step === 'scene') return renderScene();
    if (step === 'prompt') return renderPrompt();
    return renderItem(step);
  }

  function renderScene() {
    const sc = SCENES[scene];
    const tx = sc[lang];
    root.innerHTML = `
      ${progress()}
      <div class="qs-scene">
        <p class="label">${esc(T().step(scene + 1, SCENES.length))}</p>
        <h3 class="qs-title">${esc(tx.title)}</h3>
        <p class="qs-story">${esc(tx.text)}</p>
        <p class="qs-ask">${esc(tx.ask)}</p>
        <div class="qs-choices">
          ${sc.choices.map((c, i) => `<button type="button" class="qs-choice" data-i="${i}">${esc(c[lang])}</button>`).join('')}
        </div>
      </div>`;
    act(sc.mood, tx.ask);
    root.querySelectorAll('.qs-choice').forEach((b) =>
      b.addEventListener('click', () => {
        const c = sc.choices[Number(b.dataset.i)];
        choices[scene] = { d: c.d, text: c.en };
        b.classList.add('is-picked');
        root.querySelectorAll('.qs-choice').forEach((o) => (o.disabled = true));
        halo?.pulse?.();
        queue = [...sc.after, ...(PROMPTS[scene] ? ['prompt'] : [])];
        setTimeout(next, 380);
      }),
    );
  }

  function renderItem(i) {
    const it = ITEMS[i];
    root.innerHTML = `
      ${progress()}
      <div class="qs-item">
        <p class="label">${esc(T().quick)}</p>
        <p class="qs-statement">“${esc(it[lang])}”</p>
        <div class="qs-scale" role="group">
          ${SCALE[lang].map((s, v) => `<button type="button" class="qs-dot" data-v="${v}"><i style="--s:${0.55 + v * 0.18}"></i><span>${esc(s)}</span></button>`).join('')}
        </div>
        <button type="button" class="qs-skip label">${T().skip}</button>
      </div>`;
    act('curious');
    root.querySelectorAll('.qs-dot').forEach((b) =>
      b.addEventListener('click', () => {
        answers[i] = Number(b.dataset.v);
        b.classList.add('is-picked');
        setTimeout(next, 220);
      }),
    );
    root.querySelector('.qs-skip').addEventListener('click', next);
  }

  function renderPrompt() {
    const q = PROMPTS[scene][lang];
    root.innerHTML = `
      ${progress()}
      <form class="qs-item qs-free">
        <label class="qs-statement" for="qs-free">${esc(q)}</label>
        <textarea id="qs-free" rows="3" maxlength="300" placeholder="${esc(T().write)}"></textarea>
        <div class="qs-row">
          <button type="button" class="qs-skip label">${T().skip}</button>
          <button type="submit" class="demo-btn is-primary">${T().next}</button>
        </div>
      </form>`;
    act('listening');
    const form = root.querySelector('form');
    const ta = form.querySelector('textarea');
    ta.focus({ preventScroll: true });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const a = ta.value.trim();
      if (a) notes.push({ q: PROMPTS[scene].en, a });
      next();
    });
    form.querySelector('.qs-skip').addEventListener('click', next);
  }

  // ---------- the result ----------
  async function finish() {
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
    act('happy', r?.title ? (lang === 'ar' ? `إنت ${r.title}!` : `You’re ${r.title}!`) : null);
    root.querySelector('.qs-again').addEventListener('click', renderStart);
    root.querySelector('.qs-card-btn').addEventListener('click', makeCard);
    root.scrollTop = 0;
  }

  async function mountTwin(el) {
    const { createHaloAvatar } = await import('../halo/HaloAvatar.js');
    if (!alive || !el.isConnected) return;
    twin = createHaloAvatar(el, { strands: 900, look: lookFor(scores), moment: null });
    twin.setState('happy');
    setTimeout(() => twin?.setState?.('idle'), 2200);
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
      const portrait = twin?.snapshot?.('happy', 560);
      twin?.setState?.('idle');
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
    destroy() {
      alive = false;
      destroyTwin();
      root.replaceChildren();
    },
  };
}
