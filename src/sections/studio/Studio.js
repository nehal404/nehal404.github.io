import './studio.css';
import { STUDIO } from '../../data/automate.js';
import { SITE, CHATBOT } from '../../data/site.js';
import { visitorId } from '../../shared/visitor.js';
import { count } from '../../shared/visits.js';

/**
 * Automation studio: the visitor describes a task they do by hand; Halo designs the
 * automation (POST /api/design), sketches it on a chalkboard, walks through it, runs a sample
 * and lets them try to break it. The board (and its fonts and WebGL) loads the first time the
 * section comes into view, and stops drawing frames while it's off screen.
 */

const accent = (s) => s.replace(/\*(.+?)\*/g, '<em class="serif-accent">$1</em>');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const API = CHATBOT.contactUrl.replace(/\/api\/contact$/, '');
const AR = /[؀-ۿ]/;
const CACHE_KEY = 'studio-designs';

// Designs already made this visit, so an example clicked twice doesn't cost a second design.
const cache = new Map(JSON.parse(sessionStorage.getItem(CACHE_KEY) || '[]'));
const remember = (task, wf) => {
  cache.set(task, wf);
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify([...cache].slice(-6)));
  } catch {
    /* storage full or blocked: the cache just lasts until reload */
  }
};

async function post(body) {
  const res = await fetch(`${API}/api/design`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, visitor: visitorId() }) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, ...data };
}

export function mount(container) {
  container.innerHTML = `
    <div class="studio">
      <header class="st-head">
        <p class="label st-label"><span>${STUDIO.index}</span>${STUDIO.label}</p>
        <h2 class="st-title">${accent(STUDIO.title)}</h2>
        <p class="st-intro">${STUDIO.intro}</p>
      </header>
      <form class="st-ask">
        <textarea rows="2" dir="auto" maxlength="700" aria-label="A task you do by hand" placeholder="${esc(STUDIO.placeholder)}"></textarea>
        <button type="submit" class="st-go">${STUDIO.button}</button>
      </form>
      <div class="st-examples" role="group" aria-label="Examples">
        ${STUDIO.examples.map((e, i) => `<button type="button" class="st-chip" data-i="${i}" dir="auto">${esc(e.label)}</button>`).join('')}
      </div>
      <div class="st-stage"></div>
      <div class="st-foot">
        <p class="st-summary" dir="auto"></p>
        <button type="button" class="st-again" hidden>${STUDIO.again}</button>
      </div>
      <p class="st-note label">${STUDIO.note}</p>
    </div>
  `;

  const form = container.querySelector('.st-ask');
  const input = form.querySelector('textarea');
  const goBtn = form.querySelector('.st-go');
  const chips = [...container.querySelectorAll('.st-chip')];
  const stage = container.querySelector('.st-stage');
  const summary = container.querySelector('.st-summary');
  const againBtn = container.querySelector('.st-again');

  let mod = null; // { createChalkBoard, SAMPLE_TASK, SAMPLE_WORKFLOW, library, closestDesign }, loaded on first view
  let graph = null;
  let wf = null;
  let active = false;
  let busy = false;

  async function load() {
    if (!mod) {
      const [board, sample, lib, data] = await Promise.all([
        import('../../features/automate/ChalkBoard.js'),
        import('../../features/automate/sample.js'),
        import('../../features/automate/library.js'),
        import('../../data/designLibrary.json'),
      ]);
      mod = { createChalkBoard: board.createChalkBoard, ...sample, library: lib.withSample(data.default), closestDesign: lib.closestDesign };
      if (!input.value) input.value = mod.SAMPLE_TASK;
      show(mod.SAMPLE_WORKFLOW);
    }
    return mod;
  }

  function show(next) {
    graph?.destroy();
    stage.innerHTML = '';
    wf = next;
    graph = mod.createChalkBoard(stage, wf, {
      contactUrl: CHATBOT.contactUrl,
      email: SITE.socials.email,
      task: () => input.value,
      whatIf: (workflow, stepId, what) => post({ action: 'break', workflow, stepId, what }),
    });
    if (!active) graph.pause();
  }

  const setBusy = (on) => {
    busy = on;
    goBtn.disabled = on;
    chips.forEach((c) => (c.disabled = on));
    container.classList.toggle('is-busy', on);
  };

  /** Draw a ready-made design (an example, or the fallback). */
  async function drawReady(entry, hello = '') {
    count('design_example', { design: entry.id });
    setBusy(true);
    againBtn.hidden = true;
    summary.classList.remove('is-on');
    // `hello` replaces Halo's opening line (used by the fallback to explain why it's a ready-made one).
    show(hello ? { ...entry.workflow, draftNotes: { ...entry.workflow.draftNotes, hello } } : entry.workflow);
    await graph.design();
    summary.textContent = wf.summary || '';
    summary.classList.add('is-on');
    againBtn.hidden = false;
    setBusy(false);
  }

  async function design(task = input.value.trim()) {
    if (busy) return;
    await load();
    if (task.length < 12) {
      graph.say(STUDIO.tooShort, 'curious');
      input.focus();
      return;
    }
    setBusy(true);
    againBtn.hidden = true;
    summary.classList.remove('is-on');
    stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
    let next = task === mod.SAMPLE_TASK.trim() ? mod.SAMPLE_WORKFLOW : cache.get(task);
    if (!next) {
      const lines = STUDIO.thinking[AR.test(task) ? 'ar' : 'en'];
      let i = 0;
      graph.think(lines[i++]);
      const tick = setInterval(() => graph.think(lines[i++ % lines.length]), 3200);
      let r;
      try {
        r = await post({ action: 'design', task });
      } catch {
        r = {};
      }
      clearInterval(tick);
      if (!r.workflow) {
        // A refusal or a too-short task is Halo's answer. Anything else (the AI is down, it
        // couldn't make a valid design, or today's designs are used up): show the closest
        // ready-made design instead of nothing.
        if (r.refusal || r.error === 'too_short') {
          await graph.say(r.refusal || r.message, r.refusal ? 'happy' : 'curious');
          setBusy(false);
          return;
        }
        const { entry, close } = mod.closestDesign(task, mod.library);
        const line = STUDIO.fallback[AR.test(task) ? 'ar' : 'en'](r.error === 'limit' ? 'limit' : 'down', entry.label, close);
        setBusy(false);
        await drawReady(entry, line);
        return;
      }
      next = r.workflow;
      remember(task, next);
      count('design_drawn');
    }
    show(next);
    await graph.design();
    summary.textContent = wf.summary || '';
    summary.classList.add('is-on');
    againBtn.hidden = false;
    setBusy(false);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    design();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      design();
    }
  });
  chips.forEach((c) =>
    c.addEventListener('click', async () => {
      if (busy) return;
      const ex = STUDIO.examples[c.dataset.i];
      await load();
      const entry = mod.library.find((e) => e.id === ex.library);
      if (!entry) return;
      input.value = entry.task;
      stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      drawReady(entry);
    }),
  );
  againBtn.addEventListener('click', () => {
    input.value = '';
    input.focus();
    againBtn.hidden = true;
  });

  // Halo's design_automation tool in the chat: bring the visitor here and draw their task.
  // new CustomEvent('agent:design', { detail: { task } })
  const onAgentDesign = (e) => {
    const task = String(e.detail?.task || '').trim().slice(0, 700);
    if (!task || busy) return;
    input.value = task;
    const go = () => design(task);
    if (window.portfolioApp?.scrollToSection) window.portfolioApp.scrollToSection('studio', go);
    else go();
  };
  window.addEventListener('agent:design', onAgentDesign);

  return {
    activate() {
      active = true;
      if (graph) graph.resume();
      else load();
    },
    deactivate() {
      active = false;
      graph?.pause();
    },
    destroy() {
      window.removeEventListener('agent:design', onAgentDesign);
      graph?.destroy();
    },
  };
}
