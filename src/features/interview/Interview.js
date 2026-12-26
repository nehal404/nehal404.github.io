// Mock AI interview: upload a CV → predicted job profiles (real platform's weighted
// scoring) → a 5-question structured interview → a rubric report.
// The server (portfolio-chatbot-backend/api/interview.js) owns the question order and the
// one-follow-up cap; this file is only the interface. Nothing is stored: the CV and the
// transcript live in this page's memory and are gone on reload.

import './interview.css';
import { readCv, redact, tidy, CvError } from './cvText.js';
import { SAMPLE_CVS } from './samples.js';
import { visitorId } from '../../shared/visitor.js';
import { count } from '../../shared/visits.js';

const QUESTIONS = 5;
const PARTS = [
  { key: 'experience', label: 'Experience' },
  { key: 'skills', label: 'Required skills' },
  { key: 'education', label: 'Education' },
  { key: 'domain', label: 'Domain years' },
  { key: 'preferred', label: 'Preferred skills' },
];
const PIPELINE = ['Parse', 'Extract profile', 'Match 72 job profiles', 'Score'];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function mountInterview(root, { endpoint }) {
  let cv = '';
  let profile = null;
  let matches = [];
  let role = null;
  let history = [];
  let state = { q: -1, fu: false };
  let busy = false;
  let alive = true;
  let pipelineTimer = 0;

  root.classList.add('iv');
  root.innerHTML = `
    <ol class="iv-steps label" aria-label="Steps">
      <li data-step="start"><span>01</span>Your CV</li>
      <li data-step="match"><span>02</span>Matched roles</li>
      <li data-step="chat"><span>03</span>Interview</li>
      <li data-step="report"><span>04</span>Report</li>
    </ol>
    <p class="iv-error" role="alert" hidden></p>
    <div class="iv-stage" data-lenis-prevent></div>
  `;
  const stage = root.querySelector('.iv-stage');
  const errorEl = root.querySelector('.iv-error');

  async function api(action, payload) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload, visitor: visitorId() }),
    });
    let data = {};
    try {
      data = await res.json();
    } catch {
      /* fall through */
    }
    if (!res.ok) throw new Error(data.message || 'Something went wrong. Please try again.');
    return data;
  }

  function showError(msg) {
    errorEl.textContent = msg || '';
    errorEl.hidden = !msg;
  }

  function setStep(step) {
    const order = ['start', 'match', 'chat', 'report'];
    root.querySelectorAll('.iv-steps li').forEach((li) => {
      const i = order.indexOf(li.dataset.step);
      li.classList.toggle('is-on', li.dataset.step === step);
      li.classList.toggle('is-done', i < order.indexOf(step));
    });
    root.dataset.step = step;
    stage.scrollTop = 0;
  }

  // ---------- 01 start ----------

  function renderStart() {
    setStep('start');
    showError('');
    stage.innerHTML = `
      <div class="iv-start">
        <div class="iv-intro">
          <h3 class="iv-h">Get interviewed by <em class="serif-accent">an agent</em>.</h3>
          <p>Upload your CV. The agent predicts the roles you fit, using the weighted scoring from the hiring platform I built, then interviews you for one of them: five questions, at most one follow-up each, and a rubric report at the end.</p>
          <p class="iv-privacy label">Read in your browser · contact details removed · nothing stored</p>
        </div>
        <div class="iv-input">
          <label class="iv-drop" tabindex="0">
            <input type="file" accept=".pdf,.docx,.txt,application/pdf" hidden />
            <span class="iv-drop-icon" aria-hidden="true"></span>
            <span class="iv-drop-main">Drop your CV here, or <u>choose a file</u></span>
            <span class="label">PDF · DOCX · TXT</span>
          </label>
          <div class="iv-or label"><span>or</span></div>
          <div class="iv-samples">
            <span class="label">Try a sample CV</span>
            <div class="iv-sample-list">
              ${SAMPLE_CVS.map((s) => `<button type="button" class="demo-chip" data-sample="${s.id}">${esc(s.label)}</button>`).join('')}
            </div>
          </div>
          <details class="iv-paste">
            <summary class="label">Paste text instead</summary>
            <textarea class="demo-textarea" rows="7" placeholder="Paste your CV text here"></textarea>
            <button type="button" class="demo-btn is-primary iv-paste-go">Analyze</button>
          </details>
        </div>
      </div>
      <p class="iv-fineprint">The text (with emails, phone numbers and links removed) is sent to an outside AI service to generate the questions and the report. It is not saved. One interview per person a day.</p>
    `;
    const fileInput = stage.querySelector('input[type=file]');
    const drop = stage.querySelector('.iv-drop');
    fileInput.addEventListener('change', () => fileInput.files[0] && fromFile(fileInput.files[0]));
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation(); // Space would otherwise trigger the page's section navigation
        fileInput.click();
      }
    });
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('is-over');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('is-over');
      const f = e.dataTransfer?.files?.[0];
      if (f) fromFile(f);
    });
    stage.querySelectorAll('[data-sample]').forEach((b) =>
      b.addEventListener('click', () => analyze(SAMPLE_CVS.find((s) => s.id === b.dataset.sample).text)),
    );
    stage.querySelector('.iv-paste-go').addEventListener('click', () => {
      const t = tidy(stage.querySelector('.iv-paste textarea').value);
      if (t.length < 200) return showError('That looks too short for a CV. Paste more of it.');
      analyze(t);
    });
  }

  async function fromFile(file) {
    showError('');
    try {
      analyze(await readCv(file));
    } catch (err) {
      if (!(err instanceof CvError)) console.error('CV read failed:', err);
      showError(err instanceof CvError ? err.message : 'That file could not be read.');
    }
  }

  async function analyze(text) {
    if (busy) return;
    busy = true;
    cv = redact(text).slice(0, 14000);
    renderPipeline();
    try {
      const data = await api('analyze', { cv });
      count('interview_started');
      if (!alive) return;
      profile = data.profile;
      matches = data.matches;
      renderMatches();
    } catch (err) {
      if (!alive) return;
      renderStart();
      showError(err.message);
    } finally {
      clearInterval(pipelineTimer);
      busy = false;
    }
  }

  function renderPipeline() {
    setStep('match');
    showError('');
    stage.innerHTML = `
      <div class="iv-pipeline">
        ${PIPELINE.map((p, i) => `<div class="iv-pipe" data-i="${i}"><span class="label">0${i + 1}</span>${p}</div>`).join('')}
      </div>`;
    let i = 0;
    const steps = stage.querySelectorAll('.iv-pipe');
    steps[0].classList.add('is-on');
    clearInterval(pipelineTimer);
    pipelineTimer = setInterval(() => {
      if (i < steps.length - 1) {
        steps[i].classList.replace('is-on', 'is-done');
        steps[++i].classList.add('is-on');
      }
    }, 900);
  }

  // ---------- 02 matches ----------

  function bar(m) {
    return `<div class="iv-bar" role="img" aria-label="Score breakdown">${PARTS.map(
      (p, i) => `<span style="flex:${(m.parts[p.key] * m.weights[p.key]).toFixed(4)};opacity:${[1, 0.72, 0.5, 0.34, 0.22][i]}"></span>`,
    ).join('')}<span class="iv-bar-rest" style="flex:${Math.max(0, 1 - m.fit / 100).toFixed(4)}"></span></div>`;
  }

  function renderMatches() {
    setStep('match');
    showError('');
    stage.innerHTML = `
      <div class="iv-profile">
        <p class="label">What the agent read</p>
        <p class="iv-headline">${esc(profile.headline)}</p>
        <p class="iv-meta label">${esc(profile.level)} · ${esc(profile.years)} yrs · ${esc(profile.education)}</p>
        <div class="iv-chips">${profile.skills.map((s) => `<span class="demo-chip">${esc(s)}</span>`).join('')}</div>
      </div>
      <p class="label iv-sub">Predicted roles · pick one to be interviewed for</p>
      <div class="iv-matches">
        ${matches
          .map(
            (m, i) => `
          <article class="iv-match${i === 0 ? ' is-top' : ''}">
            <header>
              <div><p class="iv-role">${esc(m.title)}</p><p class="label">${esc(m.level)}${i === 0 ? ' · best fit' : ''}</p></div>
              <p class="iv-fit">${m.fit}<span>%</span></p>
            </header>
            ${bar(m)}
            <details class="iv-explain">
              <summary class="label">Explain this score</summary>
              <table>
                ${PARTS.map((p) => `<tr><td>${p.label}</td><td>${Math.round(m.parts[p.key] * 100)}%</td><td class="label">× ${(m.weights[p.key] * 100).toFixed(0)}</td></tr>`).join('')}
                ${m.multiplier < 1 ? `<tr><td>Soft gates</td><td>× ${m.multiplier.toFixed(2)}</td><td></td></tr>` : ''}
              </table>
              <p class="iv-why">${esc(m.why)}</p>
            </details>
            <div class="iv-chips">
              ${m.matched.map((s) => `<span class="demo-chip is-on">${esc(s)}</span>`).join('')}
              ${m.missing.map((s) => `<span class="demo-chip iv-missing">${esc(s)}</span>`).join('')}
            </div>
            ${m.flags.map((f) => `<p class="iv-flag label">${esc(f)}</p>`).join('')}
            <button type="button" class="demo-btn${i === 0 ? ' is-primary' : ''}" data-pick="${i}">Interview me for this</button>
          </article>`,
          )
          .join('')}
      </div>
      <p class="iv-fineprint">Weights from the real platform: experience 35, required skills 25, education 15, domain years 10, preferred skills 8 (the batch-relative similarity score is left out and its weight shared out). Gaps only lower the score softly; nobody is filtered out automatically.</p>
      <button type="button" class="demo-btn iv-restart">Use another CV</button>
    `;
    stage.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => startInterview(matches[+b.dataset.pick])));
    stage.querySelector('.iv-restart').addEventListener('click', renderStart);
  }

  // ---------- 03 interview ----------

  function startInterview(m) {
    role = { field: m.field, level: m.level, title: m.title };
    history = [];
    state = { q: -1, fu: false };
    setStep('chat');
    showError('');
    stage.innerHTML = `
      <div class="iv-chat">
        <div class="iv-chat-head">
          <p class="label">${esc(role.level)} ${esc(role.title)}</p>
          <p class="label iv-progress"><span class="iv-q">Question 1 of ${QUESTIONS}</span><span class="iv-dots">${'<i></i>'.repeat(QUESTIONS)}</span></p>
        </div>
        <div class="iv-log" aria-live="polite"></div>
        <form class="iv-answer">
          <textarea rows="2" placeholder="Type your answer… (Enter to send, Shift+Enter for a new line)" maxlength="1500" disabled></textarea>
          <div class="iv-answer-row">
            <button type="button" class="demo-btn iv-finish" disabled>Finish &amp; get report</button>
            <button type="submit" class="demo-btn is-primary" disabled>Send</button>
          </div>
        </form>
      </div>`;
    const form = stage.querySelector('.iv-answer');
    const input = form.querySelector('textarea');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      sendAnswer(input.value);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendAnswer(input.value);
      }
    });
    form.querySelector('.iv-finish').addEventListener('click', finish);
    nextTurn();
  }

  function addMsg(who, text, tag) {
    const log = stage.querySelector('.iv-log');
    if (!log) return null;
    const el = document.createElement('div');
    el.className = `agent-msg ${who === 'me' ? 'is-me' : ''}`;
    el.innerHTML = `<p class="label">${who === 'me' ? 'You' : 'Interviewer'}${tag ? ` · ${tag}` : ''}</p><p class="agent-text">${esc(text)}</p>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    stage.scrollTop = stage.scrollHeight;
    return el;
  }

  function typing(on) {
    const log = stage.querySelector('.iv-log');
    if (!log) return;
    log.querySelector('.agent-typing')?.remove();
    if (on) {
      log.insertAdjacentHTML('beforeend', '<div class="agent-typing" aria-label="Interviewer is typing"><i></i><i></i><i></i></div>');
      log.scrollTop = log.scrollHeight;
    }
  }

  function setInputEnabled(on) {
    const form = stage.querySelector('.iv-answer');
    if (!form) return;
    form.querySelector('textarea').disabled = !on;
    form.querySelector('[type=submit]').disabled = !on;
    form.querySelector('.iv-finish').disabled = !on || history.filter((m) => m.who === 'me').length < 2;
    if (on) form.querySelector('textarea').focus({ preventScroll: true });
  }

  function updateProgress() {
    const q = Math.max(0, state.q);
    const label = stage.querySelector('.iv-q');
    if (label) label.textContent = `Question ${q + 1} of ${QUESTIONS}${state.fu ? ' · follow-up' : ''}`;
    stage.querySelectorAll('.iv-dots i').forEach((d, i) => {
      d.classList.toggle('is-done', i < q);
      d.classList.toggle('is-on', i === q);
    });
  }

  async function nextTurn() {
    busy = true;
    setInputEnabled(false);
    typing(true);
    try {
      const r = await api('turn', { profile, role, history, state });
      if (!alive) return;
      typing(false);
      history.push({ who: 'ai', text: r.say });
      addMsg('ai', r.say, r.followUp ? 'follow-up' : '');
      state = r.state;
      updateProgress();
      if (r.done) {
        busy = false;
        return finish();
      }
      setInputEnabled(true);
    } catch (err) {
      if (!alive) return;
      typing(false);
      showError(err.message);
      setInputEnabled(true);
    } finally {
      busy = false;
    }
  }

  function sendAnswer(raw) {
    const text = raw.trim();
    if (!text || busy) return;
    showError('');
    const input = stage.querySelector('.iv-answer textarea');
    input.value = '';
    history.push({ who: 'me', text: text.slice(0, 1500) });
    addMsg('me', text);
    nextTurn();
  }

  // ---------- 04 report ----------

  async function finish() {
    if (busy) return;
    busy = true;
    setInputEnabled(false);
    typing(false);
    const log = stage.querySelector('.iv-log');
    log?.insertAdjacentHTML('beforeend', '<p class="iv-writing label">Writing the report…</p>');
    try {
      const rep = await api('report', { profile, role, history });
      count('interview_finished');
      if (!alive) return;
      renderReport(rep);
    } catch (err) {
      if (!alive) return;
      stage.querySelector('.iv-writing')?.remove();
      showError(err.message);
      setInputEnabled(true);
    } finally {
      busy = false;
    }
  }

  function renderReport(rep) {
    setStep('report');
    showError('');
    stage.innerHTML = `
      <div class="iv-report">
        <header class="iv-report-head">
          <div>
            <p class="label">${esc(role.level)} ${esc(role.title)} · interview report</p>
            <p class="iv-overall">${rep.overall.toFixed(1)}<span>/ 5</span></p>
          </div>
          <div class="iv-reco">
            <p class="demo-chip is-on">${esc(rep.recommendation)}</p>
            <p class="iv-fineprint">A recruiter makes the decision. The system only ranks and explains.</p>
          </div>
        </header>
        <p class="iv-summary">${esc(rep.summary)}</p>
        <div class="iv-rubric">
          ${rep.dimensions
            .map(
              (d) => `
            <div class="iv-dim">
              <div class="iv-dim-top"><p>${esc(d.label)}</p><p class="iv-score" aria-label="${d.score} out of 5">${'<i class="is-on"></i>'.repeat(d.score)}${'<i></i>'.repeat(5 - d.score)}</p></div>
              <p class="iv-evidence">${esc(d.evidence)}</p>
            </div>`,
            )
            .join('')}
        </div>
        <div class="iv-lists">
          <div><p class="label">Strengths</p><ul>${rep.strengths.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
          <div><p class="label">To work on</p><ul>${rep.improve.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
        </div>
        <div class="iv-actions">
          <button type="button" class="demo-btn is-primary iv-card-btn">Get my Halo card</button>
          <button type="button" class="demo-btn iv-again">Try another role</button>
          <button type="button" class="demo-btn iv-restart">Use another CV</button>
        </div>
        <div class="iv-card" hidden></div>
      </div>`;
    stage.querySelector('.iv-again').addEventListener('click', renderMatches);
    stage.querySelector('.iv-card-btn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const box = stage.querySelector('.iv-card');
      btn.disabled = true;
      try {
        const { drawHaloCard } = await import('./haloCard.js');
        const canvas = await drawHaloCard({ role, report: rep });
        const url = canvas.toDataURL('image/png');
        const name = `interviewed-by-halo-${String(role.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
        box.hidden = false;
        box.innerHTML = `
          <img src="${url}" alt="Interviewed by Halo: ${esc(role.title)}, ${rep.overall.toFixed(1)} out of 5" />
          <div class="iv-actions">
            <a class="demo-btn is-primary" href="${url}" download="${name}">Download</a>
            <button type="button" class="demo-btn iv-share" hidden>Share</button>
          </div>`;
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        const file = blob && new File([blob], name, { type: 'image/png' });
        const share = box.querySelector('.iv-share');
        if (file && navigator.canShare?.({ files: [file] })) {
          share.hidden = false;
          share.addEventListener('click', () =>
            navigator
              .share({ files: [file], title: 'Interviewed by Halo', text: 'I just got interviewed by Halo, Nehal Alaa’s AI agent: nehalalaa.com' })
              .catch(() => {}),
          );
        }
        box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (err) {
        console.error('Halo card failed', err);
        box.hidden = false;
        box.innerHTML = '<p class="iv-fineprint">The card could not be drawn in this browser.</p>';
      } finally {
        btn.disabled = false;
      }
    });
    stage.querySelector('.iv-restart').addEventListener('click', renderStart);
  }

  renderStart();

  return {
    destroy() {
      alive = false;
      clearInterval(pipelineTimer);
      root.innerHTML = '';
    },
  };
}
