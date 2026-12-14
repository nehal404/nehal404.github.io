// A hand-written workflow in the exact shape /api/automate will return (see
// docs/automation-designer-plan.md §4.1). Step 1 of the plan uses it to get the look right
// before any model is involved. All data is fictional.

export const SAMPLE_TASK =
  'Every time an order email comes in, I copy it into our sheet, check stock, message the warehouse on WhatsApp and reply to the customer.';

export const SAMPLE_WORKFLOW = {
  title: 'Order email → warehouse, hands-free',
  summary: 'Reads each order email, checks stock, logs it, tells the warehouse and confirms to the customer. Anything out of stock goes to a person.',
  nodes: [
    {
      id: 'mail', kind: 'trigger', tool: 'Gmail', label: 'New order email',
      detail: 'Starts the moment an order lands in the inbox.',
      explain: 'It starts here. The second an order lands in your inbox, I wake up. Nobody has to sit and watch the inbox.',
      sample: { title: 'Incoming email', rows: [['From', 'Mariam H.'], ['Subject', 'Order: 2 mugs + tote bag'], ['Body', '“…deliver to Nasr City please”']] },
    },
    {
      id: 'read', kind: 'ai', tool: 'LLM', label: 'Read the order',
      detail: 'An LLM turns the free-text email into clean fields.',
      explain: 'I read the email the way a person would and pull out who, what, how many and where. Messy emails are fine.',
      breaks: { what: 'What if the email just says “the usual, ×2”?', fix: ['check their last order', 'still unsure? → ask them'], say: 'I look up what “the usual” was last time. Still not sure? I ask the customer, nicely. I never guess an order.' },
      sample: { title: 'Extracted fields', rows: [['customer', 'Mariam H.'], ['items', '2× Ceramic mug, 1× Tote bag'], ['total', '1,150 EGP'], ['address', 'Nasr City, Cairo']] },
    },
    {
      id: 'stock', kind: 'logic', tool: 'If', label: 'All in stock?',
      detail: 'Looks every item up in the inventory sheet.',
      explain: 'Before promising anything, I check every item against your stock sheet.',
      sample: { title: 'Stock check', rows: [['Ceramic mug', '38 left ✓'], ['Tote bag', '12 left ✓'], ['→', 'yes']] },
    },
    {
      id: 'log', kind: 'app', tool: 'Google Sheets', label: 'Log the order',
      detail: 'Adds a row to the orders sheet.',
      explain: 'All there? It goes straight into your orders sheet. No more copy and paste.',
      sample: { title: 'New row', rows: [['#', '1284'], ['status', 'confirmed'], ['sheet', 'Orders · 2026']] },
    },
    {
      id: 'review', kind: 'human', tool: 'Slack', label: 'Flag for a person',
      detail: 'Out of stock? A teammate decides: restock, swap or refund.',
      explain: 'Something missing? I don’t guess. I ping a teammate on Slack to restock, swap or refund.',
      sample: null,
    },
    {
      id: 'wh', kind: 'app', tool: 'WhatsApp', label: 'Tell the warehouse',
      detail: 'Sends the packing list to the warehouse group.',
      explain: 'The warehouse gets the packing list on WhatsApp, where they already are.',
      breaks: { what: 'What if WhatsApp is down?', fix: ['retry 3×', 'then email the warehouse'], say: 'I retry three times, then switch to email and flag it. The packing list always gets there.' },
      sample: { title: 'Message sent', rows: [['to', 'Warehouse group'], ['text', '#1284 · 2× Ceramic mug, 1× Tote bag → Nasr City']] },
    },
    {
      id: 'reply', kind: 'ai', tool: 'LLM + Gmail', label: 'Confirm to customer',
      detail: 'Drafts a friendly reply in the customer’s language and sends it.',
      explain: 'And the customer gets a friendly confirmation in their own language, within seconds.',
      sample: { title: 'Reply sent', rows: [['to', 'Mariam H.'], ['text', '“Your order #1284 is confirmed and ships tomorrow.”']] },
    },
  ],
  edges: [
    { from: 'mail', to: 'read' },
    { from: 'read', to: 'stock' },
    { from: 'stock', to: 'log', label: 'yes' },
    { from: 'stock', to: 'review', label: 'no' },
    { from: 'log', to: 'wh' },
    { from: 'wh', to: 'reply' },
  ],
  // the path the sample item takes when it runs
  run: ['mail', 'read', 'stock', 'log', 'wh', 'reply'],
  roiInputs: { volumePerWeek: 40, minutesPerItem: 6, automatedShare: 0.9, unit: 'orders', autoSeconds: 5 },
  // what Halo says while it sketches (the API will write these per task later)
  draftNotes: {
    tangle: 'Hmm… that’s spaghetti.',
    missingAi: 'Wait… who reads the order?',
    missingLogic: 'And when something’s out of stock?',
    logicMark: 'out of stock?',
    offer: 'Want me to walk you through it, step by step?',
    showRun: 'Now let me show you. Here comes a real order.',
    pitchTail: 'And the tricky orders still go to a person.',
  },
  humanSteps: ['Out-of-stock orders'],
};
