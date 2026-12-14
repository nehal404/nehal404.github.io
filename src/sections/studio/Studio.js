import './studio.css';
import { STUDIO } from '../../data/automate.js';
import { SITE, CHATBOT } from '../../data/site.js';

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
  const res = await fetch(`${API}/api/design`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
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

  let mod = null; // { createChalkBoard, SAMPLE_TASK, SAMPLE_WORKFLOW }, loaded on first view
  let graph = null;
  let wf = null;
  let active = false;
  let busy = false;

  async function load() {
    if (!mod) {
      const [board, sample] = await Promise.all([import('../../features/automate/ChalkBoard.js'), import('../../features/automate/sample.js')]);
      mod = { createChalkBoard: board.createChalkBoard, ...sample };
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
        await graph.say(r.refusal || r.message || STUDIO.offline, r.refusal ? 'happy' : 'sad');
        setBusy(false);
        return;
      }
      next = r.workflow;
      remember(task, next);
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
      const ex = STUDIO.examples[c.dataset.i];
      await load();
      input.value = ex.sample ? mod.SAMPLE_TASK : ex.task;
      design(input.value.trim());
    }),
  );
  againBtn.addEventListener('click', () => {
    input.value = '';
    input.focus();
    againBtn.hidden = true;
  });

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
      graph?.destroy();
    },
  };
}
