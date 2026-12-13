import './workflow.css';

/**
 * "Run an automation": three typical automations (lead intake, inbox triage, invoice
 * processing) as a chain of steps. Everything runs in the browser on the text in the
 * input box. The "AI" steps are small rule-based stand-ins, so nothing leaves the page;
 * in production those steps are LLM calls inside n8n / Make.
 */

// ---- Helpers -------------------------------------------------------------------------

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const has = (text, words) => words.filter((w) => new RegExp(`\\b${w}`, 'i').test(text));
const firstMatch = (text, re) => (text.match(re) || [])[1]?.trim() || null;
const money = (s) => (s == null ? null : Number(String(s).replace(/[^\d.]/g, '')) || null);

/** JSON with keys dimmed and values bright. */
function jsonHtml(obj) {
  return esc(JSON.stringify(obj, null, 2))
    .replace(/&quot;([^&]+?)&quot;:/g, '<span class="workflow-k">"$1"</span>:')
    .replace(/: (&quot;.*?&quot;|-?\d+(?:\.\d+)?|true|false|null)/g, ': <span class="workflow-v">$1</span>');
}

// ---- Scenarios ----------------------------------------------------------------------
// Each step: { name, tool, ms (simulated latency), run(input, prev) -> data }

const COMPANIES = { 'northwind.io': ['Northwind', 120], 'acme.com': ['Acme Corp', 2300], 'clinic-plus.org': ['Clinic Plus', 45] };

const SCENARIOS = {
  lead: {
    label: 'New lead',
    manualMin: 12,
    sample:
      'From: Sara Kamal <sara@northwind.io>\n\nHi! We are a team of 120 and want to automate our onboarding. We have budget approved for this quarter and would like a demo next week.',
    steps: [
      { name: 'Form submitted', tool: 'Webhook', ms: 40, run: (t) => ({
        name: firstMatch(t, /From:\s*([^<\n]+)/i) || 'Unknown',
        email: firstMatch(t, /<([^>]+)>/) || firstMatch(t, /([\w.+-]+@[\w-]+\.[\w.]+)/) || null,
        message: t.split(/\n\s*\n/).slice(1).join(' ').trim() || t.trim(),
      }) },
      { name: 'Enrich company', tool: 'HTTP request', ms: 320, run: (_, d) => {
        const domain = d.email?.split('@')[1]?.toLowerCase() || null;
        const [company, size] = COMPANIES[domain] || [domain ? domain.split('.')[0] : null, null];
        return { ...d, domain, company, employees: size ?? (Number(firstMatch(d.message, /(\d{2,6})\s*(?:people|employees|staff)?/i)) || null) };
      } },
      { name: 'Qualify lead', tool: 'AI agent', ms: 900, run: (_, d) => {
        const intent = has(d.message, ['demo', 'quote', 'pricing', 'price', 'buy', 'automate', 'proposal']);
        const budget = has(d.message, ['budget', 'approved', 'funded', 'invoice']);
        const urgent = has(d.message, ['asap', 'urgent', 'this week', 'next week', 'this quarter', 'today']);
        let score = 15 + intent.length * 15 + budget.length * 20 + urgent.length * 12 + (d.employees >= 50 ? 15 : 0);
        score = Math.min(99, score);
        const stage = score >= 70 ? 'Hot' : score >= 40 ? 'Warm' : 'Cold';
        const signals = [...intent, ...budget, ...urgent];
        return { score, stage, reason: signals.length ? `Signals: ${signals.join(', ')}` : 'No buying signals found' };
      } },
      { name: 'Add to CRM', tool: 'Airtable', ms: 260, run: (_, d, all) => ({
        record: `rec${Math.random().toString(36).slice(2, 9)}`,
        fields: { Name: all[0].name, Company: all[1].company, Stage: d.stage, Score: d.score },
      }) },
      { name: 'Notify sales', tool: 'Email', ms: 180, run: (_, d, all) => (all[2].stage === 'Cold'
        ? { action: 'Added to nurture sequence', to: null }
        : { action: 'Alert sent', to: 'sales@yourcompany.com', subject: `${all[2].stage} lead: ${all[0].name} (${all[1].company || 'unknown'}), score ${all[2].score}` }) },
    ],
  },

  inbox: {
    label: 'Inbox triage',
    manualMin: 4,
    sample:
      'Subject: Charged twice this month\n\nHello, I was charged twice for my subscription in March. Please refund the second payment as soon as possible. Order #48213.',
    steps: [
      { name: 'Email received', tool: 'Gmail', ms: 60, run: (t) => ({
        subject: firstMatch(t, /Subject:\s*(.+)/i) || '(no subject)',
        body: t.split(/\n\s*\n/).slice(1).join(' ').trim() || t.trim(),
      }) },
      { name: 'Classify', tool: 'AI agent', ms: 850, run: (_, d) => {
        const text = `${d.subject} ${d.body}`;
        const scores = {
          Billing: has(text, ['charge', 'refund', 'invoice', 'payment', 'billing', 'paid']).length,
          Support: has(text, ['error', 'bug', 'broken', 'not working', 'help', 'issue', 'login']).length,
          Sales: has(text, ['pricing', 'demo', 'quote', 'buy', 'plan', 'partnership']).length,
          Spam: has(text, ['winner', 'crypto', 'free money', 'click here', 'lottery']).length * 2,
        };
        const [category, hits] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
        const urgent = has(text, ['asap', 'urgent', 'immediately', 'as soon as possible', 'twice']).length > 0;
        const angry = has(text, ['unacceptable', 'angry', 'terrible', 'worst', 'charged twice']).length > 0;
        return { category: hits ? category : 'Other', urgency: urgent ? 'High' : 'Normal', sentiment: angry ? 'Negative' : 'Neutral', order: firstMatch(text, /#\s?(\d{3,})/) };
      } },
      { name: 'Route', tool: 'Router', ms: 30, run: (_, d) => ({
        queue: { Billing: 'Finance', Support: 'Support', Sales: 'Sales', Spam: 'Archive', Other: 'Shared inbox' }[d.category],
        priority: d.urgency === 'High' ? 'P1' : 'P3',
      }) },
      { name: 'Draft reply', tool: 'AI agent', ms: 1100, run: (_, d, all) => {
        const c = all[1];
        if (c.category === 'Spam') return { draft: null, note: 'Archived, no reply' };
        const opener = c.sentiment === 'Negative' ? 'Sorry about this, and thanks for flagging it.' : 'Thanks for reaching out.';
        const middle = {
          Billing: `I’ve passed${c.order ? ` order #${c.order}` : ' this'} to our finance team; they’ll check the payment and confirm within one business day.`,
          Support: 'Our support team has your message and will follow up shortly with next steps.',
          Sales: 'I’ve shared this with our team; someone will reach out to set up a call.',
          Other: 'Your message has been forwarded to the right person.',
        }[c.category];
        return { draft: `${opener} ${middle}`, needsApproval: true };
      } },
      { name: 'Open ticket', tool: 'Helpdesk', ms: 220, run: (_, d, all) => ({
        ticket: `T-${Math.floor(1000 + Math.random() * 9000)}`, queue: all[2].queue, priority: all[2].priority, status: all[1].category === 'Spam' ? 'Closed' : 'Waiting for approval',
      }) },
    ],
  },

  invoice: {
    label: 'Invoice in',
    manualMin: 9,
    sample:
      'INVOICE\nVendor: BrightLab Supplies\nInvoice No: INV-2041\nDate: 2026-11-28\nDue: 2026-12-28\n\n3 × Pipette set ...... 1,200.00\n1 × Centrifuge rotor ... 4,850.00\n\nTotal: EGP 6,050.00',
    steps: [
      { name: 'Attachment received', tool: 'Gmail', ms: 70, run: (t) => ({ file: 'invoice.pdf', characters: t.length }) },
      { name: 'Extract fields', tool: 'OCR + AI', ms: 1300, run: (t) => ({
        vendor: firstMatch(t, /Vendor:\s*(.+)/i),
        number: firstMatch(t, /Invoice\s*(?:No|Number|#)\.?:?\s*([\w-]+)/i),
        date: firstMatch(t, /\bDate:\s*([\d-/.]+)/i),
        due: firstMatch(t, /\bDue(?: date)?:\s*([\d-/.]+)/i),
        currency: firstMatch(t, /Total:\s*([A-Z]{3})/i) || null,
        total: money(firstMatch(t, /Total:\s*(?:[A-Z]{3}\s*)?([\d,]+(?:\.\d+)?)/i)),
      }) },
      { name: 'Validate', tool: 'Code', ms: 40, run: (_, d) => {
        const issues = [];
        if (!d.vendor) issues.push('vendor missing');
        if (!d.number) issues.push('invoice number missing');
        if (!d.total) issues.push('total missing');
        if (d.date && d.due && new Date(d.due) < new Date(d.date)) issues.push('due date before invoice date');
        if (d.number === 'INV-1999') issues.push('duplicate: already in the ledger');
        return { valid: issues.length === 0, issues };
      } },
      { name: 'Add to ledger', tool: 'Google Sheets', ms: 300, run: (_, d, all) => (d.valid
        ? { sheet: 'Invoices 2026', row: 214, values: [all[1].date, all[1].vendor, all[1].number, all[1].total] }
        : { sheet: null, skipped: true, reason: d.issues.join('; ') }) },
      { name: 'Request approval', tool: 'Email', ms: 160, run: (_, d, all) => {
        const inv = all[1];
        if (!all[2].valid) return { action: 'Sent back to accounts for review', issues: all[2].issues };
        return inv.total > 5000
          ? { action: 'Approval requested', approver: 'finance manager', reason: `Total ${inv.total} > 5,000 limit` }
          : { action: 'Auto-approved', reason: 'Under the 5,000 limit' };
      } },
    ],
  },
};

// ---- Demo -----------------------------------------------------------------------------

export function mount(root, { reducedMotion } = {}) {
  root.innerHTML = `
    <div class="workflow">
      <div class="workflow-bar">
        <div class="demo-seg" role="group" aria-label="Automation">
          ${Object.entries(SCENARIOS).map(([id, s], i) => `<button type="button" data-scn="${id}" aria-pressed="${i === 0}">${s.label}</button>`).join('')}
        </div>
        <button class="demo-btn is-primary workflow-run" type="button">Run automation</button>
      </div>
      <ol class="workflow-flow" aria-label="Steps"></ol>
      <div class="demo-split workflow-io">
        <label class="workflow-col">
          <span class="label">Input · edit me</span>
          <textarea class="demo-textarea workflow-input" rows="7" spellcheck="false"></textarea>
        </label>
        <div class="workflow-col">
          <span class="label workflow-out-label">Output</span>
          <pre class="demo-panel workflow-out" aria-live="polite"></pre>
        </div>
      </div>
      <div class="workflow-foot">
        <div class="demo-stats">
          <div class="demo-stat"><span class="label">Steps</span><b class="wf-steps">0</b></div>
          <div class="demo-stat"><span class="label">Run time</span><b class="wf-time">0.0s</b></div>
          <div class="demo-stat"><span class="label">Manual work saved</span><b class="wf-saved">0 min</b></div>
        </div>
        <p class="demo-caption">Runs in your browser on the text above. The AI steps are simple rule-based stand-ins, so nothing leaves this page; in production they are LLM calls inside n8n or Make. The time saved is an estimate per item.</p>
      </div>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const flow = $('.workflow-flow');
  const input = $('.workflow-input');
  const out = $('.workflow-out');
  const outLabel = $('.workflow-out-label');
  const runBtn = $('.workflow-run');
  let scenario = 'lead';
  let results = [];
  let runId = 0;
  const timers = new Set();
  const wait = (ms) => new Promise((r) => { const t = setTimeout(() => { timers.delete(t); r(); }, ms); timers.add(t); });

  function renderFlow() {
    const steps = SCENARIOS[scenario].steps;
    flow.innerHTML = steps.map((s, i) => `
      <li class="workflow-node" data-i="${i}">
        <button type="button" class="workflow-node-btn" disabled aria-label="Inspect step ${i + 1}: ${s.name}">
          <span class="workflow-node-num label">${String(i + 1).padStart(2, '0')}</span>
          <span class="workflow-node-name">${s.name}</span>
          <span class="workflow-node-tool label">${s.tool}</span>
          <span class="workflow-node-ms label"></span>
        </button>
        ${i < steps.length - 1 ? '<span class="workflow-link" aria-hidden="true"><i></i></span>' : ''}
      </li>`).join('');
  }

  function inspect(i) {
    flow.querySelectorAll('.workflow-node').forEach((n) => n.classList.toggle('is-selected', Number(n.dataset.i) === i));
    const step = SCENARIOS[scenario].steps[i];
    outLabel.textContent = `Output · ${String(i + 1).padStart(2, '0')} ${step.name}`;
    out.innerHTML = jsonHtml(results[i]);
  }

  function reset() {
    runId++;
    timers.forEach(clearTimeout);
    timers.clear();
    results = [];
    renderFlow();
    out.innerHTML = '<span class="workflow-k">// Press “Run automation” to see each step’s output.</span>';
    outLabel.textContent = 'Output';
    root.querySelector('.wf-steps').textContent = '0';
    root.querySelector('.wf-time').textContent = '0.0s';
    root.querySelector('.wf-saved').textContent = '0 min';
    runBtn.disabled = false;
  }

  async function run() {
    reset();
    const id = runId;
    const { steps, manualMin } = SCENARIOS[scenario];
    const text = input.value;
    runBtn.disabled = true;
    let total = 0;
    for (let i = 0; i < steps.length; i++) {
      const node = flow.children[i];
      node.classList.add('is-running');
      // Real latency would dwarf the animation; play it ~2× faster than the label.
      if (!reducedMotion) await wait(Math.max(260, steps[i].ms * 0.5));
      if (id !== runId) return;
      try {
        results[i] = steps[i].run(text, results[i - 1] || {}, results);
      } catch (err) {
        results[i] = { error: String(err.message || err) };
      }
      total += steps[i].ms;
      node.classList.remove('is-running');
      node.classList.add('is-done');
      node.querySelector('.workflow-node-ms').textContent = `${steps[i].ms} ms`;
      node.querySelector('.workflow-node-btn').disabled = false;
      inspect(i);
      root.querySelector('.wf-steps').textContent = String(i + 1);
      root.querySelector('.wf-time').textContent = `${(total / 1000).toFixed(1)}s`;
    }
    root.querySelector('.wf-saved').textContent = `~${manualMin} min`;
    runBtn.disabled = false;
  }

  function choose(id) {
    scenario = id;
    root.querySelectorAll('[data-scn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scn === id)));
    input.value = SCENARIOS[id].sample;
    reset();
  }

  const onSeg = (e) => {
    const b = e.target.closest('[data-scn]');
    if (b) choose(b.dataset.scn);
  };
  const onFlow = (e) => {
    const n = e.target.closest('.workflow-node');
    if (n && results[n.dataset.i]) inspect(Number(n.dataset.i));
  };
  const onInput = () => { if (results.length) reset(); };

  root.querySelector('.demo-seg').addEventListener('click', onSeg);
  flow.addEventListener('click', onFlow);
  runBtn.addEventListener('click', run);
  input.addEventListener('input', onInput);
  choose('lead');

  return {
    destroy() {
      runId++;
      timers.forEach(clearTimeout);
      timers.clear();
      root.querySelector('.demo-seg').removeEventListener('click', onSeg);
      flow.removeEventListener('click', onFlow);
      runBtn.removeEventListener('click', run);
      input.removeEventListener('input', onInput);
    },
  };
}
