import './recruitment.css';

/**
 * Demo: rank fictional candidates against a job description with BM25, in the browser.
 * The production engine combined sentence embeddings with BM25; this is the keyword half only.
 */

const ROLES = [
  {
    id: 'icu',
    label: 'ICU nurse',
    jd: 'Registered nurse for a 20-bed intensive care unit. Active RN license with BLS and ACLS certification. ' +
      'Experience in critical care, ventilator management, patient assessment and medication administration. ' +
      'Comfortable with EHR charting in Epic and rotating night shifts.',
  },
  {
    id: 'data',
    label: 'Data analyst',
    jd: 'Data analyst to turn hospital operations data into decisions. Strong SQL and Python (pandas), ' +
      'building dashboards in Power BI or Tableau, Excel modelling and KPI reporting. ' +
      'You will work with clinical and finance stakeholders on patient flow and staffing data.',
  },
  {
    id: 'hr',
    label: 'HR',
    jd: 'HR coordinator to support recruitment and onboarding across our clinics. Schedule interviews, ' +
      'maintain employee records in the HRIS (Workday), prepare offer letters and support payroll and ' +
      'compliance checks, including credential verification for clinical staff.',
  },
];

// Fictional people. Mixed fits so every role produces a different ranking.
const CANDIDATES = [
  { id: 'c1', name: 'Maya Okafor', headline: 'ICU registered nurse · 6 yrs',
    text: 'Registered nurse RN in a medical intensive care unit. Critical care, ventilator management, patient assessment, medication administration, BLS and ACLS certified, Epic EHR charting, night shifts.' },
  { id: 'c2', name: 'Daniel Reyes', headline: 'Emergency nurse · 4 yrs',
    text: 'Emergency department registered nurse. Triage, trauma care, IV therapy, patient assessment, ACLS and BLS certified, float shifts in the ICU, Cerner charting.' },
  { id: 'c3', name: 'Lina Haddad', headline: 'Data analyst, hospital operations',
    text: 'Data analyst for hospital operations. SQL, Python, pandas, Power BI dashboards, Excel models, KPI reporting on patient flow and bed occupancy for finance and clinical stakeholders.' },
  { id: 'c4', name: 'Tom Becker', headline: 'BI developer · retail',
    text: 'Business intelligence developer. Tableau dashboards, SQL, data warehouse and ETL pipelines, Excel, weekly KPI reporting for sales stakeholders.' },
  { id: 'c5', name: 'Sara Nwosu', headline: 'HR coordinator · 3 yrs',
    text: 'HR coordinator. Interview scheduling, onboarding, employee records in Workday HRIS, offer letters, payroll support, compliance audits, recruitment coordination.' },
  { id: 'c6', name: 'Omar Farid', headline: 'Talent acquisition, healthcare',
    text: 'Talent acquisition specialist for clinics. Sourcing and screening, ATS pipelines, interviews, offer letters, credential verification for nurses and clinical staff, onboarding.' },
  { id: 'c7', name: 'Priya Raman', headline: 'Former nurse, clinical data',
    text: 'Registered nurse turned clinical data coordinator. Quality reporting, Excel, basic SQL, audits of patient records, critical care background, EHR data extraction.' },
  { id: 'c8', name: 'Jonas Weber', headline: 'Clinic administrator',
    text: 'Clinic administrator. Scheduling, patient registration, records management, Excel trackers, payroll paperwork, onboarding new staff, front desk.' },
];

const STOP = new Set(('a an and are as at be by for from has have in is it its of on or our the their this to we ' +
  'will with you your who must able plus etc including within across into per can all any also new').split(' '));

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const K1 = 1.2;
const B = 0.75;
const MAX_CHIPS = 5;

// Very light stemming: drop plurals so "nurses" matches "nurse".
function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

// Lowercase words -> [{ raw, term }], minus stopwords and bare numbers.
function words(text) {
  return (text.toLowerCase().match(/[a-z0-9+#]+/g) || [])
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w))
    .map((raw) => ({ raw, term: stem(raw) }));
}

// Index the candidate texts once: term frequencies, lengths, document frequencies.
function buildIndex(cands) {
  const docs = cands.map((c) => {
    const tf = new Map();
    const toks = words(`${c.headline} ${c.text}`);
    toks.forEach(({ term }) => tf.set(term, (tf.get(term) || 0) + 1));
    return { tf, len: toks.length };
  });
  const df = new Map();
  docs.forEach((d) => d.tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
  const avgdl = docs.reduce((a, d) => a + d.len, 0) / docs.length;
  return { docs, df, avgdl, N: docs.length };
}

// BM25 of every candidate against the query. Returns raw scores + matched terms by weight.
function bm25(index, query) {
  const terms = [...new Set(query.map((q) => q.term))];
  return index.docs.map((d) => {
    let s = 0;
    const hits = [];
    for (const t of terms) {
      const f = d.tf.get(t);
      if (!f) continue;
      const n = index.df.get(t);
      const idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
      const part = (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.len) / index.avgdl));
      s += part;
      hits.push([t, part]);
    }
    hits.sort((a, b) => b[1] - a[1]);
    return { s, hits: hits.map((h) => h[0]) };
  });
}

let uid = 0;

export function mount(root, { reducedMotion } = {}) {
  const id = `recruitment-${++uid}`;
  const index = buildIndex(CANDIDATES);
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.innerHTML = `
    <div class="recruitment${reducedMotion ? ' is-still' : ''}">
      <div class="demo-split recruitment-split">
        <div class="recruitment-jd">
          <div class="demo-seg" role="group" aria-label="Sample role">
            ${ROLES.map((r) => `<button type="button" data-role="${r.id}" aria-pressed="false">${r.label}</button>`).join('')}
          </div>
          <label class="label recruitment-jd-label" for="${id}-jd">Job description · edit or paste your own</label>
          <textarea id="${id}-jd" class="demo-textarea recruitment-textarea" rows="7" spellcheck="false" data-lenis-prevent></textarea>
          <p class="label recruitment-terms"></p>
        </div>
        <div class="recruitment-results">
          <div class="recruitment-head">
            <ol class="recruitment-pipe" aria-hidden="true">
              <li>Parse</li><li>Match</li><li>Rank</li>
            </ol>
            <p class="recruitment-summary" aria-live="polite"></p>
          </div>
          <ol class="demo-panel recruitment-list" aria-label="Ranked candidates"></ol>
          <button type="button" class="demo-btn recruitment-more" aria-expanded="false">Show all ${CANDIDATES.length}</button>
        </div>
      </div>
      <p class="demo-caption">Fictional resumes. Simplified keyword scoring (BM25), 0–100 relative to the best match; the production engine combined sentence embeddings with BM25.</p>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const seg = $('.demo-seg');
  const textarea = $('.recruitment-textarea');
  const list = $('.recruitment-list');
  const termsEl = $('.recruitment-terms');
  const summary = $('.recruitment-summary');
  const more = $('.recruitment-more');
  const steps = [...root.querySelectorAll('.recruitment-pipe li')];

  // One persistent row per candidate, so rows can be moved (and FLIP-animated) not rebuilt.
  const rows = new Map();
  CANDIDATES.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'recruitment-row';
    li.innerHTML = `
      <span class="recruitment-rank"></span>
      <div class="recruitment-main">
        <p class="recruitment-who"><span class="recruitment-name">${c.name}</span><span class="recruitment-headline">${c.headline}</span></p>
        <p class="recruitment-chips"></p>
      </div>
      <div class="recruitment-score">
        <span class="recruitment-num"></span>
        <span class="recruitment-bar"><span class="recruitment-fill"></span></span>
      </div>`;
    list.appendChild(li);
    rows.set(c.id, {
      li,
      rank: li.querySelector('.recruitment-rank'),
      num: li.querySelector('.recruitment-num'),
      fill: li.querySelector('.recruitment-fill'),
      chips: li.querySelector('.recruitment-chips'),
      anim: null,
    });
  });

  // Light Parse → Match → Rank in sequence, then let them settle.
  function pulsePipeline() {
    timers.forEach(clearTimeout);
    timers.clear();
    if (reducedMotion) return;
    steps.forEach((s) => s.classList.remove('is-lit'));
    steps.forEach((s, i) => later(() => s.classList.add('is-lit'), i * 170));
    later(() => steps.forEach((s) => s.classList.remove('is-lit')), 1200);
  }

  function rerank() {
    const query = words(textarea.value);
    // Show the JD's own spelling on chips (e.g. "acls", not the stem "acl").
    const surface = new Map();
    query.forEach(({ raw, term }) => { if (!surface.has(term)) surface.set(term, raw); });
    termsEl.textContent = `${surface.size} key term${surface.size === 1 ? '' : 's'} parsed`;

    const results = bm25(index, query).map((r, i) => ({ ...r, c: CANDIDATES[i], i }));
    const best = Math.max(0, ...results.map((r) => r.s));
    results.forEach((r) => { r.pct = best > 0 ? Math.round((r.s / best) * 100) : 0; });
    results.sort((a, b) => b.s - a.s || a.i - b.i);

    // FLIP: First positions (including any running animation), then reorder, then Last.
    const animate = !reducedMotion;
    const first = new Map();
    if (animate) rows.forEach((r, key) => first.set(key, r.li.getBoundingClientRect()));
    rows.forEach((r) => { r.anim?.cancel(); r.anim = null; });

    results.forEach((res, pos) => {
      const r = rows.get(res.c.id);
      r.rank.textContent = String(pos + 1).padStart(2, '0');
      r.num.textContent = res.pct;
      r.fill.style.width = `${res.pct}%`;
      r.li.classList.toggle('is-top', pos < 3 && res.pct > 0);
      r.li.classList.toggle('is-zero', res.pct === 0);
      r.chips.replaceChildren(...res.hits.slice(0, MAX_CHIPS).map((t) => {
        const chip = document.createElement('span');
        chip.className = 'demo-chip recruitment-chip';
        chip.textContent = surface.get(t) || t;
        return chip;
      }));
      if (!res.hits.length) r.chips.innerHTML = '<span class="recruitment-none">No matching keywords</span>';
      list.appendChild(r.li);
    });

    if (animate) {
      rows.forEach((r, key) => {
        const a = first.get(key);
        const b = r.li.getBoundingClientRect();
        if (!a.height || !b.height) return; // hidden on phones (collapsed list)
        const dy = a.top - b.top;
        if (Math.abs(dy) < 1) return;
        r.anim = r.li.animate(
          [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
          { duration: 700, easing: EASE },
        );
      });
    }

    const matched = results.filter((r) => r.s > 0).length;
    summary.textContent = matched
      ? `Top match: ${results[0].c.name} · ${matched} of ${CANDIDATES.length} share keywords`
      : 'No keyword overlap yet. Type or paste a job description.';
    pulsePipeline();
  }

  function selectRole(roleId) {
    const role = ROLES.find((r) => r.id === roleId);
    if (!role) return;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === roleId)));
    textarea.value = role.jd;
    clearTimeout(debounce);
    rerank();
  }

  // ---- Events --------------------------------------------------------------------
  let debounce = 0;
  const onSeg = (e) => {
    const btn = e.target.closest('button[data-role]');
    if (btn) selectRole(btn.dataset.role);
  };
  const onInput = () => {
    // Edited text no longer matches a sample: un-press the role buttons.
    seg.querySelectorAll('button').forEach((b) => {
      const role = ROLES.find((r) => r.id === b.dataset.role);
      b.setAttribute('aria-pressed', String(role.jd === textarea.value));
    });
    clearTimeout(debounce);
    debounce = setTimeout(rerank, 200);
  };
  const onMore = () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Show top 5' : `Show all ${CANDIDATES.length}`;
    list.classList.toggle('is-expanded', open);
  };

  seg.addEventListener('click', onSeg);
  textarea.addEventListener('input', onInput);
  more.addEventListener('click', onMore);

  selectRole(ROLES[0].id);

  return {
    destroy() {
      clearTimeout(debounce);
      timers.forEach(clearTimeout);
      timers.clear();
      rows.forEach((r) => r.anim?.cancel());
      seg.removeEventListener('click', onSeg);
      textarea.removeEventListener('input', onInput);
      more.removeEventListener('click', onMore);
      root.replaceChildren();
    },
  };
}
