// Ready-made designs (src/data/designLibrary.json, made with the same AI and reviewed by hand).
// The studio shows them for its example buttons, and as a fallback when the AI is down or the
// visitor has used up today's designs: closestDesign() picks the one nearest to what they typed.

import { SAMPLE_TASK, SAMPLE_WORKFLOW } from './sample.js';

const AR = /[؀-ۿ]/;

// The hand-written sample counts as one of the library's designs.
const SAMPLE_ENTRY = {
  id: 'order-emails',
  label: 'Order emails',
  task: SAMPLE_TASK,
  keywords: ['order', 'orders', 'stock', 'inventory', 'warehouse', 'shop', 'store', 'ecommerce', 'e-commerce', 'product', 'products'],
  workflow: SAMPLE_WORKFLOW,
};

const words = (s) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ')} `;

/** How well a library entry fits the visitor's text: keyword hits, phrases count double. */
function score(text, entry) {
  let s = 0;
  for (const k of entry.keywords) {
    const kw = k.toLowerCase();
    // Arabic words take prefixes (ال، بال، وال…), so a plain "contains" is the right test there;
    // Latin keywords must be whole words, plurals allowed ("custom" shouldn't match "customers").
    const hit = AR.test(kw) ? text.includes(kw) : [` ${kw} `, ` ${kw}s `, ` ${kw}es `].some((w) => text.includes(w));
    if (hit) s += kw.includes(' ') ? 2 : 1;
  }
  return s;
}

export function withSample(library) {
  return [SAMPLE_ENTRY, ...library];
}

/**
 * The ready-made design nearest to `task`, in the visitor's language. `close` is false when
 * nothing matched and it's just the general example, so Halo doesn't claim it's similar.
 */
export function closestDesign(task, library) {
  const text = words(task);
  const ar = AR.test(task);
  let best = null;
  let bestScore = 0;
  for (const e of library) {
    // Same language only: an English visitor never gets an Arabic board, and the other way round.
    if ((e.workflow.language === 'ar') !== ar) continue;
    const s = score(text, e);
    if (s > bestScore) {
      best = e;
      bestScore = s;
    }
  }
  if (best) return { entry: best, close: true };
  return { entry: library.find((e) => e.id === (ar ? 'whatsapp-orders-ar' : 'email-triage')) || library[0], close: false };
}
