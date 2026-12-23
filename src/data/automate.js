// The Automation studio section: Halo designs an automation for a task the visitor types.
// The first example is hand-written (src/features/automate/sample.js) and needs no AI.

export const STUDIO = {
  index: '02',
  label: 'Automation studio',
  title: 'Tell Halo what you do *by hand*.',
  intro: 'He’ll sketch the automation right in front of you: the tools, the tricky part, and the hours it gives back. Then try to break it.',
  placeholder: 'e.g. Every order email, I copy it into a sheet, check stock and message the warehouse…',
  button: 'Design it',
  again: 'Design another',
  note: 'Designed live by AI from real n8n building blocks. Nothing you type is stored · 1 new design a day each, ready-made ones any time.',
  // Each example opens a ready-made design from the library (by id), so it costs no AI call.
  examples: [
    { label: 'Order emails', library: 'order-emails' },
    { label: 'Showroom leads', library: 'showroom-leads' },
    { label: 'Supplier invoices', library: 'supplier-invoices' },
    { label: 'Cake orders', library: 'cake-orders' },
    { label: 'تذكير العيادة', library: 'clinic-reminders-ar' },
  ],
  thinking: {
    en: ['Hmm, let me picture that…', 'What starts it? Where does it end up?', 'Picking the right tools…', 'Looking for the tricky part…', 'Almost… sharpening my chalk.'],
    ar: ['هممم، سيبني أتخيلها…', 'إيه اللي بيبدأها؟ وبتخلص فين؟', 'بختار الأدوات الصح…', 'بدوّر على الحتة الصعبة…', 'خلاص تقريبًا… ببري الطباشير.'],
  },
  tooShort: 'Tell me a bit more: what starts it, what you do, and where it ends up.',
  offline: 'I can’t reach my chalk right now. Try again in a moment?',
  // When the AI is down or today's designs are used up, Halo shows the closest ready-made one.
  // why: 'limit' (today's designs used up) or 'down' (the AI is unavailable);
  // close: whether the ready-made design actually resembles the visitor's task.
  fallback: {
    en: (why, label, close) =>
      why === 'limit'
        ? `I’m in high demand, so it’s one new drawing each a day. Here’s one I solved earlier: “${label}”. Try the other examples too!`
        : `My chalk’s tired right now, but here’s one I drew earlier: “${label}”. ${close ? 'It’s close to yours!' : 'Same idea, different job!'}`,
    ar: (why, label, close) =>
      why === 'limit'
        ? `عليا ضغط كبير، فرسمة جديدة واحدة لكل واحد في اليوم. دي واحدة حلّيتها قبل كده: «${label}». جرّب الأمثلة التانية كمان!`
        : `الطباشير تعبان دلوقتي، بس دي واحدة رسمتها قبل كده: «${label}». ${close ? 'قريبة من بتاعتك!' : 'نفس الفكرة بس في شغل تاني!'}`,
  },
};
