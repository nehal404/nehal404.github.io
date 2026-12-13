import './recruitment.css';

/**
 * Demo: the explainable CV-scoring formula from the real recruitment platform, run in the
 * browser on fictional candidates. Weights, gates and rules follow the production scorer;
 * sentence-embedding cosine similarity is approximated with token-overlap cosine.
 */

export const NOW = 2026.5; // fixed "today" so the fictional tenures never drift

export const COMPONENTS = [
  { key: 'experience', label: 'Experience quality', short: 'Experience', weight: 0.35 },
  { key: 'skills', label: 'Skills match', short: 'Skills', weight: 0.25 },
  { key: 'education', label: 'Education', short: 'Education', weight: 0.15 },
  { key: 'domain', label: 'Domain years', short: 'Domain', weight: 0.10 },
  { key: 'preferred', label: 'Preferred skills', short: 'Preferred', weight: 0.08 },
  { key: 'hybrid', label: 'Hybrid similarity', short: 'Hybrid', weight: 0.07, informational: true },
];
const SCORED = COMPONENTS.filter((c) => !c.informational);
export const REAL_WEIGHTS = Object.fromEntries(COMPONENTS.map((c) => [c.key, c.weight]));

export const LEVELS = { none: 0, diploma: 1, bachelor: 2, master: 3, doctorate: 4 };
const SKILL_GATE = 1 / 3;
const RAMP_LO = 0.25; // domain relevance: no credit below this similarity…
const RAMP_HI = 0.45; // …full credit from here
export const SHORTLIST_AT = 0.6;
export const REVIEW_AT = 0.4;

// ---- Fictional data ----------------------------------------------------------------------

export const ROLES = [
  {
    id: 'icu',
    label: 'ICU nurse',
    responsibilities: 'Deliver direct nursing care to critically ill patients in a 20-bed intensive care unit: ' +
      'patient assessment, ventilator management, medication administration and titration of infusions, ' +
      'EHR charting, family communication and rotating night shifts.',
    required: ['Critical care', 'Ventilator management', 'ACLS', 'BLS', 'Patient assessment', 'Medication administration'],
    preferred: ['Epic', 'CCRN', 'Preceptorship'],
    years: 3,
    degree: 'bachelor',
  },
  {
    id: 'data',
    label: 'Data analyst',
    responsibilities: 'Turn hospital operations data into decisions. Build dashboards and KPI reporting on patient ' +
      'flow, bed occupancy and staffing; write SQL queries and Python analysis; present findings to clinical ' +
      'and finance stakeholders.',
    required: ['SQL', 'Python', 'Power BI', 'Excel', 'KPI reporting'],
    preferred: ['pandas', 'Tableau', 'Healthcare data', 'Statistics'],
    years: 2,
    degree: 'bachelor',
  },
  {
    id: 'hr',
    label: 'HR',
    responsibilities: 'Coordinate recruitment and onboarding across clinics. Schedule interviews, maintain employee ' +
      'records in the HRIS, prepare offer letters, support payroll and run compliance and credential ' +
      'verification checks for clinical staff.',
    required: ['Recruitment', 'Onboarding', 'HRIS', 'Interview scheduling', 'Offer letters'],
    preferred: ['Workday', 'Payroll', 'Credential verification', 'Compliance'],
    years: 4,
    degree: 'bachelor',
  },
];

// Fictional people. "group" is a neutral label assigned here for the fairness audit;
// it is never inferred from names or anything else in the profile.
export const CANDIDATES = [
  {
    id: 'c1', name: 'Maya Okafor', headline: 'ICU registered nurse', group: 'A',
    skills: ['Critical care', 'Ventilator management', 'ACLS', 'BLS', 'Patient assessment', 'Epic'],
    roles: [
      { title: 'ICU Registered Nurse', from: 2022.5, to: null,
        desc: 'Medical intensive care unit. Critically ill patients, ventilator management, patient assessment, medication administration, titration of infusions, Epic EHR charting, night shifts.' },
      { title: 'Staff Nurse, Step-down Unit', from: 2020.0, to: 2022.5,
        desc: 'Telemetry and step-down care, patient assessment, medication administration, family communication.' },
    ],
    education: [{ level: 'bachelor', name: 'BSc Nursing', year: 2019 }],
    upskilling: [{ name: 'CCRN certification', year: 2023 }],
  },
  {
    id: 'c2', name: 'Daniel Reyes', headline: 'Emergency nurse', group: 'B',
    skills: ['ACLS', 'BLS', 'Triage', 'Patient assessment', 'IV therapy', 'Cerner'],
    roles: [
      { title: 'Emergency Department Registered Nurse', from: 2022.5, to: null,
        desc: 'Triage, trauma care, IV therapy, patient assessment, medication administration, float shifts in the intensive care unit.' },
      { title: 'Nursing Assistant', from: 2021.0, to: 2022.5,
        desc: 'Patient care support on a medical ward, vital signs, charting.' },
    ],
    education: [{ level: 'bachelor', name: 'BSc Nursing', year: 2021 }],
    upskilling: [],
  },
  {
    id: 'c3', name: 'Lina Haddad', headline: 'Data analyst, hospital ops', group: 'A',
    skills: ['SQL', 'Python', 'pandas', 'Power BI', 'Excel', 'Statistics'],
    roles: [
      { title: 'Data Analyst, Hospital Operations', from: 2023.0, to: null,
        desc: 'Dashboards and KPI reporting on patient flow and bed occupancy; SQL queries, Python and pandas analysis for clinical and finance stakeholders.' },
      { title: 'Junior Analyst, Insurance', from: 2021.5, to: 2023.0,
        desc: 'Excel models, SQL reporting on claims data.' },
    ],
    education: [{ level: 'bachelor', name: 'BSc Statistics', year: 2021 }],
    upskilling: [],
  },
  {
    id: 'c4', name: 'Tom Becker', headline: 'BI developer, retail', group: 'B',
    skills: ['Tableau', 'SQL', 'ETL', 'Excel', 'Data warehouse'],
    roles: [
      { title: 'BI Developer, Retail', from: 2020.0, to: null,
        desc: 'Tableau dashboards, SQL, data warehouse and ETL pipelines, weekly KPI reporting for sales stakeholders.' },
      { title: 'Reporting Analyst', from: 2017.0, to: 2020.0,
        desc: 'Excel reporting on sales KPIs for regional managers.' },
    ],
    education: [{ level: 'bachelor', name: 'BA Business', year: 2016 }],
    upskilling: [],
  },
  {
    id: 'c5', name: 'Sara Nwosu', headline: 'HR coordinator', group: 'A',
    skills: ['Recruitment', 'Onboarding', 'Workday', 'HRIS', 'Offer letters', 'Payroll'],
    roles: [
      { title: 'HR Coordinator', from: 2023.5, to: null,
        desc: 'Interview scheduling, onboarding, employee records in Workday HRIS, offer letters, payroll support, compliance audits.' },
      { title: 'HR Intern', from: 2023.0, to: 2023.5,
        desc: 'Recruitment support, filing employee records.' },
    ],
    education: [{ level: 'bachelor', name: 'BA Human Resources', year: 2022 }],
    upskilling: [],
  },
  {
    id: 'c6', name: 'Omar Farid', headline: 'Talent acquisition, healthcare', group: 'B',
    skills: ['Recruitment', 'Sourcing', 'ATS', 'Interview scheduling', 'Credential verification', 'Offer letters'],
    roles: [
      { title: 'Talent Acquisition Specialist', from: 2024.0, to: null,
        desc: 'Recruitment for clinics: sourcing and screening, interview scheduling, offer letters, credential verification for nurses and clinical staff.' },
      { title: 'Recruiter, Staffing Agency', from: 2023.0, to: 2024.0,
        desc: 'Recruitment pipelines for temporary staff, screening calls, interview scheduling.' },
      { title: 'Recruitment Assistant', from: 2022.3, to: 2023.0,
        desc: 'Posting adverts, scheduling interviews, candidate records.' },
    ],
    education: [{ level: 'bachelor', name: 'BA Psychology', year: 2021 }],
    upskilling: [],
  },
  {
    id: 'c7', name: 'Priya Raman', headline: 'Former ICU nurse, clinical data', group: 'B',
    skills: ['Excel', 'SQL', 'Quality reporting', 'Critical care', 'BLS'],
    roles: [
      { title: 'Clinical Data Coordinator', from: 2024.0, to: null,
        desc: 'Quality reporting from EHR data extraction, Excel dashboards, basic SQL, audits of patient records.' },
      { title: 'ICU Registered Nurse', from: 2018.0, to: 2024.0,
        desc: 'Critical care nursing in an intensive care unit, ventilator management, patient assessment, medication administration.' },
    ],
    education: [{ level: 'bachelor', name: 'BSc Nursing', year: 2017 }],
    upskilling: [{ name: 'Data analytics certificate', year: 2024 }],
  },
  {
    id: 'c8', name: 'Jonas Weber', headline: 'Clinic administrator', group: 'A',
    skills: ['Scheduling', 'Excel', 'Records management', 'Payroll', 'Customer service'],
    roles: [
      { title: 'Clinic Administrator', from: 2021.0, to: null,
        desc: 'Front desk scheduling, patient registration, records management, Excel trackers, payroll paperwork, onboarding new staff.' },
      { title: 'Receptionist', from: 2019.5, to: 2021.0,
        desc: 'Appointments, phones and patient registration at a dental practice.' },
    ],
    education: [
      { level: 'diploma', name: 'Diploma, Business Admin', year: 2015 },
      { level: 'bachelor', name: 'BBA', inProgress: true },
    ],
    upskilling: [],
  },
];

// ---- Text helpers ------------------------------------------------------------------------

const STOP = new Set(('a an and are as at be by for from has have in is it its of on or our the their this to we ' +
  'will with you your who must able plus etc including within across into per can all any also new').split(' '));

// Light stemming so "nursing"/"nurse" and "critically"/"critical" meet.
function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 5 && w.endsWith('ly')) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

export function terms(text) {
  return (String(text).toLowerCase().match(/[a-z0-9+#]+/g) || [])
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
}
const termSet = (text) => new Set(terms(text));

function cosine(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return n / Math.sqrt(a.size * b.size);
}

// Stand-in for sentence-embedding cosine: token-overlap cosine, square-rooted so its range
// looks like embedding similarity (unrelated text ≈ 0.1–0.2, the same job ≈ 0.6–0.8).
export function similarity(a, b) {
  return Math.sqrt(cosine(a instanceof Set ? a : termSet(a), b instanceof Set ? b : termSet(b)));
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const end = (r) => (r.to == null ? NOW : r.to);

// Sum of time covered by roles, each instant counted once at the best credit covering it.
function coveredYears(roles, credit) {
  const pts = [...new Set(roles.flatMap((r) => [r.from, end(r)]))].sort((x, y) => x - y);
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    let best = 0;
    roles.forEach((r, j) => { if (r.from <= p && end(r) >= q) best = Math.max(best, credit(r, j)); });
    total += best * (q - p);
  }
  return total;
}

// ---- Components --------------------------------------------------------------------------

export function experienceQuality(cand, jdSet) {
  const roles = [...cand.roles].sort((a, b) => end(b) - end(a) || b.from - a.from);
  const items = roles.map((r, i) => ({
    title: r.title,
    from: r.from,
    to: r.to,
    years: end(r) - r.from,
    recency: Math.max(0.2, Math.round((1 - 0.2 * i) * 10) / 10),
    relevance: similarity(termSet(`${r.title} ${r.desc}`), jdSet),
  }));
  const wSum = items.reduce((s, it) => s + it.recency, 0);
  const raw = wSum ? items.reduce((s, it) => s + it.recency * it.relevance, 0) / wSum : 0;
  const avgTenure = items.length ? items.reduce((s, it) => s + it.years, 0) / items.length : 0;
  const turnover = avgTenure >= 1.5 ? 1 : avgTenure >= 1 ? 0.9 : 0.75;
  return { value: raw * turnover, raw, avgTenure, turnover, items };
}

function evidence(cand) {
  return {
    skills: cand.skills.map((s) => termSet(s)),
    roles: cand.roles.map((r) => termSet(`${r.title} ${r.desc}`)),
  };
}

// One skill against a profile: exact = every token found in one skill entry or role text;
// partial = best fraction of its tokens found in any single entry.
function matchSkill(skill, ev) {
  const toks = [...termSet(skill)];
  if (!toks.length) return { skill, exact: false, partial: 0, from: [] };
  const frac = (set) => toks.filter((t) => set.has(t)).length / toks.length;
  const fromSkills = ev.skills.some((s) => frac(s) === 1);
  const fromExp = ev.roles.some((s) => frac(s) === 1);
  const partial = Math.max(0, ...ev.skills.map(frac), ...ev.roles.map(frac));
  const from = [];
  if (fromSkills) from.push('skills');
  if (fromExp) from.push('experience');
  return { skill, exact: fromSkills || fromExp, partial, from };
}

export function skillsMatch(cand, required) {
  const ev = evidence(cand);
  const matches = required.map((s) => matchSkill(s, ev));
  if (!matches.length) return { value: 1, overlap: 1, semantic: 1, matches };
  const overlap = matches.filter((m) => m.exact).length / matches.length;
  const semantic = matches.reduce((s, m) => s + m.partial, 0) / matches.length;
  return { value: 0.5 * overlap + 0.5 * semantic, overlap, semantic, matches };
}

export function preferredRatio(cand, preferred) {
  const ev = evidence(cand);
  const matches = preferred.map((s) => matchSkill(s, ev));
  return { value: matches.length ? matches.filter((m) => m.exact).length / matches.length : 1, matches };
}

export function educationFit(cand, degree) {
  const req = LEVELS[degree] || 0;
  let best = { credit: req ? 0 : 1, entry: null };
  cand.education.forEach((e) => {
    const base = req ? Math.min(1, (LEVELS[e.level] || 0) / req) : 1;
    const credit = base * (e.inProgress ? 0.75 : 1);
    if (credit > best.credit || (credit === best.credit && !best.entry)) best = { credit, entry: e };
  });
  const done = cand.education.filter((e) => !e.inProgress && e.year);
  const lastGrad = done.length ? Math.max(...done.map((e) => e.year)) : null;
  const upskilled = cand.education.some((e) => e.inProgress) ||
    cand.upskilling.some((u) => lastGrad == null || u.year > lastGrad);
  const stale = lastGrad != null && NOW - lastGrad >= 8 && !upskilled;
  return { value: best.credit * (stale ? 0.85 : 1), credit: best.credit, entry: best.entry, lastGrad, stale };
}

export const domainRamp = (sim) => clamp01((sim - RAMP_LO) / (RAMP_HI - RAMP_LO));

export function domainExperience(cand, jdSet, requiredYears) {
  const ramps = cand.roles.map((r) => domainRamp(similarity(termSet(`${r.title} ${r.desc}`), jdSet)));
  const relevantYears = coveredYears(cand.roles, (_, j) => ramps[j]);
  const totalYears = coveredYears(cand.roles, () => 1);
  const value = requiredYears > 0 ? Math.min(1, relevantYears / requiredYears) : 1;
  return { value, relevantYears, totalYears };
}

// BM25 over the batch (the keyword half of the real hybrid score).
function bm25(docs, query) {
  const K1 = 1.2, B = 0.75;
  const tfs = docs.map((d) => {
    const tf = new Map();
    d.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
    return tf;
  });
  const avgdl = docs.reduce((s, d) => s + d.length, 0) / (docs.length || 1);
  const df = new Map();
  tfs.forEach((tf) => tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
  const q = [...new Set(query)];
  return tfs.map((tf, i) => q.reduce((s, t) => {
    const f = tf.get(t);
    if (!f) return s;
    const n = df.get(t);
    const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
    return s + (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * docs[i].length) / avgdl));
  }, 0));
}

// ---- Batch scoring -----------------------------------------------------------------------

// The hybrid score is batch-relative, so it is excluded and its weight is spread
// proportionally over the five scored components. Always sums to 1.
export function effectiveWeights(weights = REAL_WEIGHTS) {
  const sum = SCORED.reduce((s, c) => s + Math.max(0, weights[c.key] || 0), 0);
  const out = { hybrid: 0 };
  SCORED.forEach((c) => { out[c.key] = sum > 0 ? Math.max(0, weights[c.key] || 0) / sum : 1 / SCORED.length; });
  return out;
}

export function yearsGate(ratio) {
  return ratio >= 1 ? 1 : ratio >= 0.5 ? 0.9 : 0.7;
}

export function statusFor(final) {
  if (final >= SHORTLIST_AT) return 'Shortlist for review';
  if (final >= REVIEW_AT) return 'Review';
  return 'Low match, still reviewed';
}

export function scoreBatch(cands, jd, weights = REAL_WEIGHTS) {
  const eff = effectiveWeights(weights);
  const jdSet = termSet(jd.responsibilities);
  const jdAll = terms(`${jd.responsibilities} ${jd.required.join(' ')} ${jd.preferred.join(' ')}`);
  const cvDocs = cands.map((c) => terms(`${c.headline} ${c.skills.join(' ')} ${c.roles.map((r) => `${r.title} ${r.desc}`).join(' ')}`));
  const bm = bm25(cvDocs, jdAll);
  const bmMax = Math.max(0, ...bm);
  const hybridRaw = cands.map((_, i) => 0.5 * similarity(new Set(cvDocs[i]), new Set(jdAll)) + 0.5 * (bmMax ? bm[i] / bmMax : 0));
  const hLo = Math.min(...hybridRaw), hHi = Math.max(...hybridRaw);

  const results = cands.map((c, i) => {
    const exp = experienceQuality(c, jdSet);
    const sk = skillsMatch(c, jd.required);
    const edu = educationFit(c, jd.degree);
    const dom = domainExperience(c, jdSet, jd.years);
    const pref = preferredRatio(c, jd.preferred);
    const hybrid = hHi > hLo ? (hybridRaw[i] - hLo) / (hHi - hLo) : 0;
    const raw = { experience: exp.value, skills: sk.value, education: edu.value, domain: dom.value, preferred: pref.value, hybrid };
    const parts = {};
    COMPONENTS.forEach((k) => {
      parts[k.key] = { raw: raw[k.key], weight: eff[k.key], contribution: eff[k.key] * raw[k.key] };
    });
    const base = SCORED.reduce((s, k) => s + parts[k.key].contribution, 0);
    const skillFlag = sk.value < SKILL_GATE;
    const yearsRatio = jd.years > 0 ? dom.totalYears / jd.years : 1;
    const gates = {
      skills: { mult: skillFlag ? 0.7 : 1, blended: sk.value, flag: skillFlag },
      years: { mult: yearsGate(yearsRatio), ratio: yearsRatio, total: dom.totalYears, flag: yearsRatio < 1 },
    };
    const final = base * gates.skills.mult * gates.years.mult;
    return { c, i, parts, base, gates, final, detail: { exp, sk, edu, dom, pref } };
  });

  results.forEach((r) => {
    const lower = results.filter((o) => o !== r && o.final < r.final).length;
    r.lower = lower;
    r.percentile = results.length > 1 ? (lower / (results.length - 1)) * 100 : 0;
    r.status = statusFor(r.final);
    r.shortlisted = r.final >= SHORTLIST_AT;
  });
  return results.sort((a, b) => b.final - a.final || a.i - b.i);
}

// 4/5ths (adverse-impact) rule on shortlist rates per group.
export function adverseImpact(results) {
  const groups = ['A', 'B'].map((g) => {
    const members = results.filter((r) => r.c.group === g);
    const picked = members.filter((r) => r.shortlisted).length;
    return { g, n: members.length, picked, rate: members.length ? picked / members.length : 0 };
  });
  const hi = Math.max(...groups.map((x) => x.rate));
  const lo = Math.min(...groups.map((x) => x.rate));
  const ratio = hi > 0 ? lo / hi : null;
  return { groups, ratio, pass: ratio == null || ratio >= 0.8 };
}

// ---- UI ----------------------------------------------------------------------------------

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const SHADES = [1, 0.72, 0.5, 0.34, 0.22]; // stacked-bar opacity steps, one per scored component
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f2 = (v) => v.toFixed(2);
const pts = (v) => (v * 100).toFixed(1);
const yr = (v) => (v == null ? 'now' : String(Math.floor(v)));
const yrs = (v) => `${v.toFixed(1)} yr${v.toFixed(1) === '1.0' ? '' : 's'}`;
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const splitList = (s) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

function skillChips(matches) {
  return matches.map((m) => {
    if (m.exact) {
      const src = m.from.length === 2 ? 'skills + exp' : m.from[0] === 'skills' ? 'skills' : 'exp';
      return `<span class="demo-chip recruitment-chip is-hit">${esc(m.skill)}<i>${src}</i></span>`;
    }
    const part = m.partial > 0 ? `<i>${Math.round(m.partial * 100)}%</i>` : '';
    return `<span class="demo-chip recruitment-chip is-miss">${esc(m.skill)}${part}</span>`;
  }).join('');
}

function explainHTML(r, n) {
  const { exp, sk, edu, dom, pref } = r.detail;
  const notes = {
    experience: exp.turnover < 1 ? `×${exp.turnover} turnover` : 'recency × relevance',
    skills: `overlap ${f2(sk.overlap)} · similarity ${f2(sk.semantic)}`,
    education: edu.stale ? '×0.85 no recent upskilling' : edu.entry?.inProgress ? 'in progress · 75%' : 'degree level',
    domain: `${dom.relevantYears.toFixed(1)} relevant yrs`,
    preferred: `${pref.matches.filter((m) => m.exact).length} of ${pref.matches.length}`,
    hybrid: 'batch-relative',
  };
  const rows = COMPONENTS.map((k, idx) => {
    const p = r.parts[k.key];
    if (k.informational) {
      return `<tr class="is-info"><th scope="row">${k.label}<small>${notes[k.key]} · not scored</small></th>
        <td>${f2(p.raw)}</td><td>${Math.round(REAL_WEIGHTS.hybrid * 100)}%→0</td><td>–</td></tr>`;
    }
    return `<tr><th scope="row"><span class="recruitment-key" style="opacity:${SHADES[idx]}"></span>${k.label}<small>${notes[k.key]}</small></th>
      <td>${f2(p.raw)}</td><td>${(p.weight * 100).toFixed(1)}%</td><td>+${pts(p.contribution)}</td></tr>`;
  }).join('');
  const g = r.gates;
  const yearsWhy = g.years.ratio >= 1 ? `${yrs(g.years.total)} ≥ required` : `${yrs(g.years.total)}, ratio ${f2(g.years.ratio)}`;
  const expList = exp.items.map((it) => `<li><span>${esc(it.title)} · ${yr(it.from)}–${yr(it.to)}</span><b>${it.recency.toFixed(1)} × ${f2(it.relevance)}</b></li>`).join('');
  const eduName = edu.entry ? `${esc(edu.entry.name)}${edu.entry.inProgress ? ' (in progress)' : ` (${edu.entry.year})`}` : 'No degree listed';
  const hitReq = sk.matches.filter((m) => m.exact).length;
  const hitPref = pref.matches.filter((m) => m.exact).length;

  return `
    <div class="recruitment-explain-inner">
      <table class="recruitment-table">
        <caption class="visually-hidden">Score breakdown for ${esc(r.c.name)}</caption>
        <thead><tr><th scope="col">Component</th><th scope="col">Raw</th><th scope="col">Weight</th><th scope="col">Points</th></tr></thead>
        <tbody>${rows}</tbody>
        <tbody class="recruitment-tfoot">
          <tr><th scope="row">Weighted score</th><td></td><td></td><td>${pts(r.base)}</td></tr>
          <tr class="${g.skills.flag ? 'is-flag' : ''}"><th scope="row">Skill gate<small>blended ${f2(g.skills.blended)} ${g.skills.flag ? '<' : '≥'} 0.33</small></th><td></td><td></td><td>×${g.skills.mult.toFixed(2)}</td></tr>
          <tr class="${g.years.flag ? 'is-flag' : ''}"><th scope="row">Years gate<small>${yearsWhy}</small></th><td></td><td></td><td>×${g.years.mult.toFixed(2)}</td></tr>
          <tr class="is-final"><th scope="row">Final score<small>beats ${r.lower} of ${n - 1} · ${ordinal(Math.round(r.percentile))} percentile</small></th><td></td><td></td><td>${pts(r.final)}</td></tr>
        </tbody>
      </table>
      <div class="recruitment-evidence">
        <p class="label">Required skills · ${hitReq} of ${sk.matches.length} with evidence</p>
        <p class="recruitment-chiprow">${skillChips(sk.matches) || '<span class="recruitment-none">None listed</span>'}</p>
        <p class="label">Preferred · ${hitPref} of ${pref.matches.length}</p>
        <p class="recruitment-chiprow">${skillChips(pref.matches) || '<span class="recruitment-none">None listed</span>'}</p>
        <p class="label">Experience · recency × relevance</p>
        <ul class="recruitment-roles">${expList}<li><span>Average tenure ${yrs(exp.avgTenure)}</span><b>×${exp.turnover.toFixed(2)}</b></li></ul>
        <p class="label">Education · domain</p>
        <ul class="recruitment-roles">
          <li><span>${eduName}</span><b>fit ${f2(edu.credit)}${edu.stale ? ' ×0.85' : ''}</b></li>
          <li><span>${dom.relevantYears.toFixed(1)} relevant ÷ required yrs</span><b>${f2(dom.value)}</b></li>
        </ul>
      </div>
    </div>`;
}

let uid = 0;

export function mount(root, { reducedMotion } = {}) {
  const id = `recruitment-${++uid}`;
  let weights = { ...REAL_WEIGHTS };
  let degree = ROLES[0].degree;

  root.innerHTML = `
    <div class="recruitment${reducedMotion ? ' is-still' : ''}">
      <div class="demo-split recruitment-split">
        <div class="recruitment-jd">
          <div class="demo-seg" role="group" aria-label="Sample role">
            ${ROLES.map((r) => `<button type="button" data-role="${r.id}" aria-pressed="false">${r.label}</button>`).join('')}
          </div>
          <label class="label recruitment-field-label" for="${id}-resp">Responsibilities · edit freely</label>
          <textarea id="${id}-resp" class="demo-textarea recruitment-textarea" rows="5" spellcheck="false" data-lenis-prevent></textarea>
          <label class="label recruitment-field-label" for="${id}-req">Required skills · comma-separated</label>
          <input id="${id}-req" class="demo-input recruitment-input" type="text" spellcheck="false" autocomplete="off">
          <label class="label recruitment-field-label" for="${id}-pref">Preferred skills</label>
          <input id="${id}-pref" class="demo-input recruitment-input" type="text" spellcheck="false" autocomplete="off">
          <label class="demo-range recruitment-years"><span class="label">Required yrs</span><input type="range" min="0" max="10" step="1"><output></output></label>
          <details class="recruitment-weights">
            <summary class="label">Weights · tunable</summary>
            <div class="recruitment-weights-body">
              ${SCORED.map((c) => `<label class="demo-range recruitment-w"><span class="label">${c.short}</span><input type="range" min="0" max="0.6" step="0.01" data-w="${c.key}" aria-label="${c.label} weight"><output></output></label>`).join('')}
              <p class="recruitment-w-note">Hybrid similarity (7%) is batch-relative, so it is shown but not scored; its weight is shared out proportionally and the five weights above always sum to 100%.</p>
              <button type="button" class="demo-btn recruitment-reset">Reset to real weights</button>
            </div>
          </details>
        </div>
        <div class="recruitment-results">
          <div class="recruitment-head">
            <ol class="recruitment-pipe" aria-hidden="true">
              <li>Parse</li><li>Score</li><li>Gate</li><li>Rank</li>
            </ol>
            <p class="recruitment-summary" aria-live="polite"></p>
          </div>
          <p class="recruitment-legend" aria-hidden="true">
            ${SCORED.map((c, i) => `<span><i style="opacity:${SHADES[i]}"></i>${c.short}</span>`).join('')}
            <span><i class="is-loss"></i>Gate loss</span>
          </p>
          <ol class="demo-panel recruitment-list" aria-label="Ranked candidates. Select a candidate to explain the score."></ol>
          <button type="button" class="demo-btn recruitment-more" aria-expanded="false">Show all ${CANDIDATES.length}</button>
        </div>
      </div>
      <div class="demo-panel recruitment-fair">
        <div class="recruitment-fair-head">
          <span class="label">Fairness check · 4/5ths rule</span>
          <span class="demo-chip recruitment-fair-verdict"></span>
        </div>
        <div class="demo-stats recruitment-fair-stats"></div>
        <p class="recruitment-fair-note">Groups A and B are neutral labels assigned in the fictional data, never inferred from names. With 8 candidates one person swings the ratio, so a single run proves nothing statistically; that is why the real system logs and audits every run.</p>
      </div>
      <p class="demo-caption">Runs in your browser on fictional candidates. The weights, soft gates and rules match the real scoring engine; its sentence-embedding similarity is approximated here with token-overlap similarity, so absolute numbers differ. Nobody is auto-rejected: every candidate still reaches a recruiter.</p>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const seg = $('.demo-seg');
  const resp = $(`#${id}-resp`);
  const req = $(`#${id}-req`);
  const pref = $(`#${id}-pref`);
  const yearsInput = $('.recruitment-years input');
  const yearsOut = $('.recruitment-years output');
  const wInputs = [...root.querySelectorAll('input[data-w]')];
  const reset = $('.recruitment-reset');
  const list = $('.recruitment-list');
  const summary = $('.recruitment-summary');
  const more = $('.recruitment-more');
  const fairVerdict = $('.recruitment-fair-verdict');
  const fairStats = $('.recruitment-fair-stats');
  const steps = [...root.querySelectorAll('.recruitment-pipe li')];
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  // One persistent row per candidate, so rows move (and FLIP-animate) instead of being rebuilt.
  const rows = new Map();
  CANDIDATES.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'recruitment-row';
    const xid = `${id}-x-${c.id}`;
    li.innerHTML = `
      <button type="button" class="recruitment-toggle" aria-expanded="false" aria-controls="${xid}">
        <span class="recruitment-rank"></span>
        <span class="recruitment-main">
          <span class="recruitment-who"><span class="recruitment-name">${esc(c.name)}</span><span class="recruitment-headline">${esc(c.headline)}</span></span>
          <span class="recruitment-stack">${SCORED.map((_, i) => `<i style="opacity:${SHADES[i]}"></i>`).join('')}<i class="is-loss"></i></span>
          <span class="recruitment-chips"></span>
        </span>
        <span class="recruitment-score">
          <span class="recruitment-num"></span>
          <span class="recruitment-pct"></span>
        </span>
      </button>
      <div class="recruitment-explain" id="${xid}" hidden></div>`;
    list.appendChild(li);
    rows.set(c.id, {
      li,
      toggle: li.querySelector('.recruitment-toggle'),
      rank: li.querySelector('.recruitment-rank'),
      num: li.querySelector('.recruitment-num'),
      pct: li.querySelector('.recruitment-pct'),
      segs: [...li.querySelectorAll('.recruitment-stack i')],
      chips: li.querySelector('.recruitment-chips'),
      explain: li.querySelector('.recruitment-explain'),
      anim: null,
    });
  });

  function pulsePipeline() {
    timers.forEach(clearTimeout);
    timers.clear();
    if (reducedMotion) return;
    steps.forEach((s) => s.classList.remove('is-lit'));
    steps.forEach((s, i) => later(() => s.classList.add('is-lit'), i * 150));
    later(() => steps.forEach((s) => s.classList.remove('is-lit')), 1200);
  }

  const currentJD = () => ({
    responsibilities: resp.value,
    required: splitList(req.value),
    preferred: splitList(pref.value),
    years: Number(yearsInput.value),
    degree,
  });

  function syncWeights() {
    const eff = effectiveWeights(weights);
    wInputs.forEach((inp) => {
      inp.value = String(weights[inp.dataset.w]);
      inp.nextElementSibling.textContent = `${(eff[inp.dataset.w] * 100).toFixed(1)}%`;
    });
    const isReal = SCORED.every((c) => Math.abs(weights[c.key] - REAL_WEIGHTS[c.key]) < 1e-9);
    reset.disabled = isReal;
  }

  function rerank() {
    const jd = currentJD();
    yearsOut.textContent = String(jd.years);
    const results = scoreBatch(CANDIDATES, jd, weights);
    const n = results.length;

    const animate = !reducedMotion;
    const first = new Map();
    if (animate) rows.forEach((r, key) => first.set(key, r.li.getBoundingClientRect()));
    rows.forEach((r) => { r.anim?.cancel(); r.anim = null; });

    results.forEach((res, pos) => {
      const r = rows.get(res.c.id);
      r.rank.textContent = String(pos + 1).padStart(2, '0');
      r.num.textContent = Math.round(res.final * 100);
      r.pct.textContent = `${ordinal(Math.round(res.percentile))} pct`;
      const gate = res.gates.skills.mult * res.gates.years.mult;
      SCORED.forEach((k, i) => { r.segs[i].style.width = `${res.parts[k.key].contribution * gate * 100}%`; });
      r.segs[SCORED.length].style.width = `${(res.base - res.final) * 100}%`;
      r.li.classList.toggle('is-top', res.shortlisted);
      r.li.classList.toggle('is-low', res.final < REVIEW_AT);
      const chips = [`<span class="demo-chip recruitment-chip${res.shortlisted ? ' is-on' : ''}">${res.status}</span>`];
      if (res.gates.skills.flag) chips.push('<span class="demo-chip recruitment-chip is-flag">Low skill match ×0.7</span>');
      if (res.gates.years.flag) chips.push(`<span class="demo-chip recruitment-chip is-flag">Short on years ×${res.gates.years.mult}</span>`);
      r.chips.innerHTML = chips.join('');
      r.toggle.setAttribute('aria-label', `${res.c.name}, rank ${pos + 1}, score ${Math.round(res.final * 100)}, ${res.status}. Explain this score.`);
      r.explain.innerHTML = explainHTML(res, n);
      list.appendChild(r.li);
    });

    if (animate) {
      rows.forEach((r, key) => {
        const a = first.get(key);
        const b = r.li.getBoundingClientRect();
        if (!a.height || !b.height) return; // hidden on phones (collapsed list)
        const dy = a.top - b.top;
        if (Math.abs(dy) < 1) return;
        r.anim = r.li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 700, easing: EASE });
      });
    }

    const picked = results.filter((r) => r.shortlisted).length;
    summary.textContent = `${picked} shortlisted for review · ${n - picked} still reviewed · none auto-rejected`;

    const ai = adverseImpact(results);
    fairStats.innerHTML = ai.groups.map((g) => `<p class="demo-stat"><b>${Math.round(g.rate * 100)}%</b><span class="label">Group ${g.g} · ${g.picked} of ${g.n}</span></p>`).join('') +
      `<p class="demo-stat"><b>${ai.ratio == null ? 'n/a' : f2(ai.ratio)}</b><span class="label">Impact ratio · pass ≥ 0.80</span></p>`;
    fairVerdict.textContent = ai.ratio == null ? 'No shortlist' : ai.pass ? 'Pass' : 'Flag for review';
    fairVerdict.classList.toggle('is-on', !ai.pass);

    pulsePipeline();
  }

  function syncSeg() {
    const jd = currentJD();
    seg.querySelectorAll('button').forEach((b) => {
      const role = ROLES.find((r) => r.id === b.dataset.role);
      const same = role.responsibilities === jd.responsibilities && role.years === jd.years &&
        role.required.join('|') === jd.required.join('|') && role.preferred.join('|') === jd.preferred.join('|');
      b.setAttribute('aria-pressed', String(same));
    });
  }

  function selectRole(roleId) {
    const role = ROLES.find((r) => r.id === roleId);
    if (!role) return;
    resp.value = role.responsibilities;
    req.value = role.required.join(', ');
    pref.value = role.preferred.join(', ');
    yearsInput.value = String(role.years);
    degree = role.degree;
    syncSeg();
    clearTimeout(debounce);
    rerank();
  }

  // ---- Events --------------------------------------------------------------------------
  let debounce = 0;
  const onSeg = (e) => {
    const btn = e.target.closest('button[data-role]');
    if (btn) selectRole(btn.dataset.role);
  };
  const onText = () => {
    syncSeg();
    clearTimeout(debounce);
    debounce = setTimeout(rerank, 220);
  };
  const onYears = () => { syncSeg(); rerank(); };
  const onWeight = (e) => {
    const inp = e.target.closest('input[data-w]');
    if (!inp) return;
    weights = { ...weights, [inp.dataset.w]: Number(inp.value) };
    syncWeights();
    rerank();
  };
  const onReset = () => { weights = { ...REAL_WEIGHTS }; syncWeights(); rerank(); };
  const onList = (e) => {
    const btn = e.target.closest('.recruitment-toggle');
    if (!btn) return;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    btn.closest('.recruitment-row').classList.toggle('is-open', open);
    btn.nextElementSibling.hidden = !open;
  };
  const onMore = () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Show top 5' : `Show all ${CANDIDATES.length}`;
    list.classList.toggle('is-expanded', open);
  };
  const weightsBody = $('.recruitment-weights-body');

  seg.addEventListener('click', onSeg);
  resp.addEventListener('input', onText);
  req.addEventListener('input', onText);
  pref.addEventListener('input', onText);
  yearsInput.addEventListener('input', onYears);
  weightsBody.addEventListener('input', onWeight);
  reset.addEventListener('click', onReset);
  list.addEventListener('click', onList);
  more.addEventListener('click', onMore);

  syncWeights();
  selectRole(ROLES[0].id);

  return {
    destroy() {
      clearTimeout(debounce);
      timers.forEach(clearTimeout);
      timers.clear();
      rows.forEach((r) => r.anim?.cancel());
      seg.removeEventListener('click', onSeg);
      resp.removeEventListener('input', onText);
      req.removeEventListener('input', onText);
      pref.removeEventListener('input', onText);
      yearsInput.removeEventListener('input', onYears);
      weightsBody.removeEventListener('input', onWeight);
      reset.removeEventListener('click', onReset);
      list.removeEventListener('click', onList);
      more.removeEventListener('click', onMore);
      root.replaceChildren();
    },
  };
}
