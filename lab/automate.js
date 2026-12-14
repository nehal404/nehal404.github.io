// Lab page for the automation designer: type a task, Halo designs it with the brain
// (/api/design) and draws it on the chalkboard. The sample task skips the API.
import '../src/app/tokens.css';
import './lab.css';
import { createChalkBoard } from '../src/features/automate/ChalkBoard.js';
import { SAMPLE_TASK, SAMPLE_WORKFLOW } from '../src/features/automate/sample.js';
import { SITE, CHATBOT } from '../src/data/site.js';

const form = document.querySelector('.ad-ask');
const input = form.querySelector('textarea');
const goBtn = form.querySelector('button');
const stage = document.querySelector('.ad-stage');
const summary = document.querySelector('.ad-summary');
const againBtn = document.querySelector('[data-act="again"]');
input.value = SAMPLE_TASK;

// ?api=<backend origin> points the lab at another backend deployment (a Vercel preview, say)
const api = (new URLSearchParams(location.search).get('api') || CHATBOT.contactUrl.replace(/\/api\/contact$/, '')).replace(/\/$/, '');

async function post(body) {
  const res = await fetch(`${api}/api/design`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, ...data };
}

let graph = null;
let wf = SAMPLE_WORKFLOW;
function mount(next) {
  graph?.destroy();
  stage.innerHTML = '';
  wf = next;
  graph = createChalkBoard(stage, wf, {
    contactUrl: `${api}/api/contact`,
    email: SITE.socials.email,
    task: () => input.value,
    whatIf: (workflow, stepId, what) => post({ action: 'break', workflow, stepId, what }),
  });
  window.__graph = graph;
}
mount(SAMPLE_WORKFLOW);
window.__mount = mount; // lab only: lets a saved design be replayed without calling the AI

const THINKING = {
  en: ['Hmm, let me picture that…', 'What starts it? Where does it end up?', 'Picking the right tools…', 'Looking for the tricky part…', 'Almost… sharpening my chalk.'],
  ar: ['هممم، سيبني أتخيلها…', 'إيه اللي بيبدأها؟ وبتخلص فين؟', 'بختار الأدوات الصح…', 'بدوّر على الحتة الصعبة…', 'خلاص تقريبًا… ببري الطباشير.'],
};

let busy = false;
async function design() {
  if (busy) return;
  const task = input.value.trim();
  if (task.length < 12) {
    graph.say('Tell me a bit more: what starts it, what you do, and where it ends up.', 'curious');
    input.focus();
    return;
  }
  busy = true;
  goBtn.disabled = true;
  againBtn.hidden = true;
  summary.classList.remove('is-on');
  let next = SAMPLE_WORKFLOW;
  if (task !== SAMPLE_TASK.trim()) {
    const lines = THINKING[/[؀-ۿ]/.test(task) ? 'ar' : 'en'];
    let i = 0;
    graph.think(lines[i++]);
    const tick = setInterval(() => graph.think(lines[i++ % lines.length]), 3200);
    let r;
    try {
      r = await post({ action: 'design', task });
    } catch {
      r = { ok: false };
    }
    clearInterval(tick);
    if (!r.workflow) {
      await graph.say(r.refusal || r.message || 'I can’t reach my chalk right now. Try again in a moment?', r.refusal ? 'happy' : 'sad');
      busy = false;
      goBtn.disabled = false;
      return;
    }
    next = r.workflow;
  }
  mount(next);
  await graph.design();
  summary.textContent = wf.summary;
  summary.dir = 'auto';
  summary.classList.add('is-on');
  againBtn.hidden = false;
  goBtn.disabled = false;
  busy = false;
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
againBtn.addEventListener('click', design);
