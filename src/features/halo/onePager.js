/**
 * Recruiter fast lane: Nehal on one printable page, optionally tailored to a job
 * description. Everything is built in the browser from src/data (no API call). Tailoring
 * is honest keyword matching: it reorders the projects by overlap with the role, lists the
 * role's skills found in her toolkit, and the ones it could not find ("worth asking about").
 * "Save as PDF" uses the browser's print dialog, with print styles that show only the page.
 *
 * openOnePager({ jd }) → opens the overlay
 */
import './one-pager.css';
import { SITE } from '../../data/site.js';
import { PROJECTS as CASES, PROTOTYPES } from '../../data/projects.js';
import { JOURNEY } from '../../data/journey.js';
import { TOOLKIT } from '../../data/skills.js';
import { AWARDS } from '../../data/awards.js';

const PROJECTS = [...CASES, ...PROTOTYPES];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plain = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\*/g, '');

// Skills a role might ask for that are worth recognising in a job description, even when
// they're not in her toolkit (so they can show up as "worth asking about").
const COMMON = [
  'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C#', 'Rust', 'SQL', 'NoSQL', 'PostgreSQL', 'MySQL', 'MongoDB',
  'React', 'Node.js', 'Django', 'Flask', 'FastAPI', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Terraform',
  'n8n', 'Make', 'Zapier', 'Power Automate', 'UiPath', 'RPA', 'Airflow', 'LangChain', 'LangGraph', 'LlamaIndex',
  'Pinecone', 'Weaviate', 'Vector database', 'PyTorch', 'TensorFlow', 'Keras', 'scikit-learn', 'OpenCV', 'YOLO',
  'NLP', 'MLOps', 'Salesforce', 'HubSpot', 'CRM', 'ERP', 'Odoo', 'SAP', 'Airtable', 'Excel', 'Power BI', 'Tableau',
  'ETL', 'GraphQL', 'Git', 'CI/CD', 'Linux', 'Spark',
];
// Words a description uses for something she has under another name.
const ALIAS = {
  rest: 'APIs & webhooks', 'rest api': 'APIs & webhooks', apis: 'APIs & webhooks', api: 'APIs & webhooks', webhooks: 'APIs & webhooks',
  integrations: 'APIs & webhooks', llm: 'Groq LLMs', llms: 'Groq LLMs', 'large language models': 'Groq LLMs',
  agents: 'Tool-calling agents', 'ai agents': 'Tool-calling agents', embeddings: 'Sentence-Transformers',
  'computer vision': 'OpenCV', 'deep learning': 'PyTorch', 'machine learning': 'PyTorch', openai: 'OpenAI API',
  claude: 'Claude API', anthropic: 'Claude API', 'gpt': 'OpenAI API', 'google sheets': 'Google Workspace', gmail: 'Google Workspace',
  'prompt engineering': 'Groq LLMs', retrieval: 'RAG', 'vector search': 'Sentence-Transformers', yolo: 'YOLO11',
};

function toolIndex() {
  const tools = [];
  for (const g of TOOLKIT.groups) for (const t of g.tools) tools.push(t.name);
  for (const p of PROJECTS) for (const s of p.stack || []) if (!tools.includes(s)) tools.push(s);
  return tools;
}
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();
function mentions(text, term) {
  const t = norm(term);
  if (!t) return false;
  const re = new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
  return re.test(text);
}

// Tool names that are also everyday words: only count them in an automation context.
const STRICT = {
  Make: /\bMake\.com\b|\bIntegromat\b|\b(n8n|Zapier)\b[^.\n]{0,40}\bMake\b|\bMake\b[^.\n]{0,40}\b(n8n|Zapier)\b/,
};

function tailor(jd) {
  const text = norm(jd);
  if (text.length < 30) return null;
  const tools = toolIndex();
  const has = (t) => (STRICT[t] ? STRICT[t].test(jd) : mentions(text, t) || mentions(text, t.replace(/ API$/, '')));
  const matched = tools.filter(has);
  for (const [word, tool] of Object.entries(ALIAS)) if (mentions(text, word) && tools.includes(tool)) matched.push(tool);
  const mine = tools.map((t) => norm(t).replace(/ api$/, ''));
  const missing = COMMON.filter((c) => {
    const n = norm(c);
    if (STRICT[c] ? !STRICT[c].test(jd) : !mentions(text, c)) return false;
    if (ALIAS[n]) return false;
    return !mine.some((m) => m === n || m.split(' ').includes(n) || n.split(' ').includes(m));
  });
  const projects = PROJECTS.map((p) => {
    const words = [p.title, p.summary, ...(p.stack || []), ...(p.built || [])].join(' ');
    const score = (p.stack || []).filter(has).length * 2 + matched.filter((m) => mentions(norm(words), m)).length;
    return { p, score };
  })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
  const titleLine = jd.split('\n').map((l) => l.trim()).find((l) => l.length > 3 && l.length < 70) || '';
  return { matched: [...new Set(matched)].slice(0, 14), missing: [...new Set(missing)].slice(0, 6), projects, titleLine };
}

function pageHtml(fit) {
  const projects = (fit ? fit.projects : PROJECTS.filter((p) => p.title !== 'This portfolio')).slice(0, 4);
  const top = AWARDS.filter((a) => /1st|best|prime|funding/i.test(a.title)).slice(0, 5);
  const work = JOURNEY.items.filter((i) => i.type !== 'study');
  const study = JOURNEY.items.filter((i) => i.type === 'study');
  return `
    <header class="op-head">
      <div>
        <h1>${esc(SITE.name)}</h1>
        <p class="op-role">${esc(SITE.role)}</p>
      </div>
      <p class="op-contact">nehalalaa.com<br>${esc(SITE.socials.email)}<br>linkedin.com/in/nehalalaa · github.com/nehal404</p>
    </header>
    <p class="op-bio">${esc(SITE.about.bio)}</p>
    ${
      fit
        ? `<section class="op-fit">
            <h2>For this role${fit.titleLine ? `: ${esc(fit.titleLine)}` : ''}</h2>
            ${fit.matched.length ? `<p><b>In her toolkit:</b> ${fit.matched.map(esc).join(', ')}</p>` : '<p>No direct tool matches found in the description.</p>'}
            ${fit.missing.length ? `<p><b>Worth asking about:</b> ${fit.missing.map(esc).join(', ')}</p>` : ''}
            <p class="op-small">Matched by keywords against her portfolio. Projects below are ordered by relevance to this description.</p>
          </section>`
        : ''
    }
    <section>
      <h2>Selected work</h2>
      ${projects
        .map(
          (p) => `<div class="op-item">
            <p class="op-item-title"><b>${esc(p.title)}</b> <span>· ${esc(p.kind)}</span></p>
            <p>${esc(p.summary)}</p>
            ${(p.results || []).length ? `<p class="op-results">${p.results.slice(0, 3).map((r) => `<b>${esc(r.value)}</b> ${esc(r.label)}`).join(' · ')}</p>` : ''}
            ${(p.stack || []).length ? `<p class="op-small">${p.stack.slice(0, 8).map(esc).join(' · ')}</p>` : ''}
          </div>`,
        )
        .join('')}
    </section>
    <div class="op-cols">
      <section>
        <h2>Experience & research</h2>
        ${work.map((i) => `<p class="op-line"><b>${esc(i.role)}</b><br><span>${esc(i.org)} · ${esc(i.when)}</span></p>`).join('')}
      </section>
      <section>
        <h2>Education</h2>
        ${study.map((i) => `<p class="op-line"><b>${esc(i.role)}</b><br><span>${esc(i.org)} · ${esc(i.when)}</span></p>`).join('')}
        <h2>Recognition</h2>
        ${top.map((a) => `<p class="op-line"><b>${esc(a.title)}</b><br><span>${esc(a.event)} · ${esc(a.date)}</span></p>`).join('')}
      </section>
    </div>
    <section>
      <h2>Toolkit</h2>
      ${TOOLKIT.groups.map((g) => `<p class="op-line"><b>${esc(g.name)}:</b> ${g.tools.map((t) => esc(t.name)).join(', ')}</p>`).join('')}
    </section>
    <p class="op-foot">Generated by Halo on nehalalaa.com${fit ? ', tailored to a job description' : ''}. See the work itself on the site.</p>`;
}

export function openOnePager({ jd = '' } = {}) {
  document.querySelector('.op-modal')?.remove();
  const modal = document.createElement('div');
  modal.className = 'op-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', 'One-page summary');
  modal.innerHTML = `
    <div class="op-backdrop" data-close></div>
    <div class="op-wrap">
      <div class="op-controls">
        <p class="label">Halo · one-page summary</p>
        <div class="op-btns">
          <button type="button" class="demo-btn op-tailor-btn">Tailor to a role</button>
          <button type="button" class="demo-btn is-primary op-print">Save as PDF</button>
          <button type="button" class="demo-btn" data-close>Close</button>
        </div>
        <div class="op-tailor" hidden>
          <textarea rows="5" placeholder="Paste the job description here…" data-lenis-prevent></textarea>
          <button type="button" class="demo-btn is-primary op-apply">Tailor it</button>
        </div>
      </div>
      <article class="op-page" data-lenis-prevent></article>
    </div>`;
  document.body.appendChild(modal);
  document.body.classList.add('op-open');

  const page = modal.querySelector('.op-page');
  const box = modal.querySelector('.op-tailor');
  const area = box.querySelector('textarea');
  const render = (text) => {
    page.innerHTML = pageHtml(text ? tailor(text) : null);
  };
  area.value = jd;
  render(jd);

  const close = () => {
    modal.remove();
    document.body.classList.remove('op-open');
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  modal.querySelector('.op-tailor-btn').addEventListener('click', () => {
    box.hidden = !box.hidden;
    if (!box.hidden) area.focus();
  });
  modal.querySelector('.op-apply').addEventListener('click', () => {
    render(area.value.trim());
    page.scrollTop = 0;
  });
  modal.querySelector('.op-print').addEventListener('click', () => window.print());
  modal.querySelector('.op-print').focus();
  return { close };
}

export { plain };
