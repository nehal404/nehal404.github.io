// Turns a designed workflow into an n8n workflow file (Workflows → Import from file).
// Steps map to real n8n nodes by their tool; a step that uses two tools ("LLM + Gmail") becomes
// two nodes in a row. Anything unknown becomes a No-op with the step's description as a note,
// so the shape always imports. Credentials are left for the person importing it to connect.

const NODE_TYPES = [
  // [test on the tool name, trigger?, n8n node]
  [/gmail/i, true, { type: 'n8n-nodes-base.gmailTrigger', typeVersion: 1.2, parameters: { pollTimes: { item: [{ mode: 'everyMinute' }] }, filters: {} } }],
  [/gmail|email|mail/i, false, { type: 'n8n-nodes-base.gmail', typeVersion: 2.1, parameters: { operation: 'reply' } }],
  [/sheet/i, false, { type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, parameters: { operation: 'append' } }],
  [/slack/i, false, { type: 'n8n-nodes-base.slack', typeVersion: 2.2, parameters: { select: 'channel', text: '' } }],
  [/whatsapp/i, false, { type: 'n8n-nodes-base.whatsApp', typeVersion: 1, parameters: { operation: 'send' } }],
  [/telegram/i, false, { type: 'n8n-nodes-base.telegram', typeVersion: 1.2, parameters: { text: '' } }],
  [/airtable/i, false, { type: 'n8n-nodes-base.airtable', typeVersion: 2.1, parameters: { operation: 'create' } }],
  [/notion/i, false, { type: 'n8n-nodes-base.notion', typeVersion: 2.2, parameters: { resource: 'databasePage', operation: 'create' } }],
  [/hubspot/i, false, { type: 'n8n-nodes-base.hubspot', typeVersion: 2.1, parameters: {} }],
  [/webhook|form/i, true, { type: 'n8n-nodes-base.webhook', typeVersion: 2, parameters: { httpMethod: 'POST', path: 'new-item' } }],
  [/schedule|cron|every/i, true, { type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, parameters: { rule: { interval: [{}] } } }],
  [/llm|gpt|ai|openai|claude/i, false, { type: '@n8n/n8n-nodes-langchain.openAi', typeVersion: 1.8, parameters: { resource: 'text', operation: 'message' } }],
  [/^if$|switch|filter/i, false, { type: 'n8n-nodes-base.if', typeVersion: 2.2, parameters: { conditions: { options: { caseSensitive: true, typeValidation: 'loose' }, conditions: [], combinator: 'and' } } }],
];

function nodeFor(tool, isTrigger, kind) {
  if (kind === 'logic') return NODE_TYPES.find(([re]) => re.test('if'))[2];
  for (const [re, trig, node] of NODE_TYPES) if (trig === isTrigger && re.test(tool)) return node;
  if (isTrigger) return { type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, parameters: {} };
  return { type: 'n8n-nodes-base.noOp', typeVersion: 1, parameters: {} };
}

/** wf → an object n8n can import. `positions` maps step id → { col, row } (from the board layout). */
export function toN8n(wf, positions) {
  const nodes = [];
  const connections = {};
  const firstOf = new Map(); // step id → the n8n node that receives its input
  const lastOf = new Map(); // step id → the n8n node its output leaves from
  const used = new Set();
  const uniq = (name) => {
    let n = name;
    for (let i = 2; used.has(n); i++) n = `${name} ${i}`;
    used.add(n);
    return n;
  };
  let id = 0;
  for (const step of wf.nodes) {
    const tools = String(step.tool || '').split('+').map((t) => t.trim()).filter(Boolean);
    const p = positions?.get(step.id) || { col: nodes.length, row: 0 };
    tools.forEach((tool, i) => {
      const base = nodeFor(tool, step.kind === 'trigger' && i === 0, step.kind);
      const name = uniq(tools.length > 1 ? `${step.label} · ${tool}` : step.label);
      nodes.push({
        id: `halo-${++id}`,
        name,
        type: base.type,
        typeVersion: base.typeVersion,
        position: [p.col * 280 + i * 200, p.row * 220],
        parameters: structuredClone(base.parameters),
        notes: [step.detail, base.type.endsWith('noOp') ? `Tool: ${tool}` : ''].filter(Boolean).join('\n'),
        notesInFlow: true,
      });
      if (i === 0) firstOf.set(step.id, name);
      lastOf.set(step.id, name);
      if (i > 0) link(connections, nodes[nodes.length - 2].name, name, 0);
    });
  }
  for (const e of wf.edges) {
    const from = lastOf.get(e.from);
    const to = firstOf.get(e.to);
    if (!from || !to) continue;
    const src = wf.nodes.find((n) => n.id === e.from);
    const out = src?.kind === 'logic' && /^(no|false)$/i.test(e.label || '') ? 1 : 0;
    link(connections, from, to, out);
  }
  nodes.push({
    id: 'halo-note',
    name: 'About this workflow',
    type: 'n8n-nodes-base.stickyNote',
    typeVersion: 1,
    position: [-40, -260],
    parameters: {
      width: 520,
      height: 200,
      content: `## ${wf.title}\n${wf.summary || ''}\n\nDesigned by Halo on nehalalaa.com. Connect your own credentials on each node, then test with one real item before switching it on.`,
    },
  });
  return { name: wf.title, nodes, connections, pinData: {}, settings: { executionOrder: 'v1' }, meta: { templateCredsSetupCompleted: false } };
}

function link(connections, from, to, output) {
  const c = (connections[from] ||= { main: [] });
  while (c.main.length <= output) c.main.push([]);
  c.main[output].push({ node: to, type: 'main', index: 0 });
}

export function downloadN8n(wf, positions) {
  const blob = new Blob([JSON.stringify(toN8n(wf, positions), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${wf.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workflow'}.n8n.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
