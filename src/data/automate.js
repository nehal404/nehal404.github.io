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
  note: 'Designed live by AI from real n8n building blocks. Nothing you type is stored · 5 designs a day.',
  examples: [
    { label: 'Order emails', sample: true },
    {
      label: 'Showroom leads',
      task: 'People message our furniture showroom on WhatsApp asking about sofas. I ask their budget, room size and style, recommend 2–3 pieces from our catalogue, and add the serious buyers to our CRM for a sales call.',
    },
    {
      label: 'Supplier invoices',
      task: 'Suppliers email us PDF invoices. I type each one into QuickBooks and ask my manager to approve anything above 10,000 EGP.',
    },
    {
      label: 'Cake orders',
      task: 'Our bakery gets custom cake orders on Instagram DMs. I ask for the date, size and flavour, send a price from our list, take a deposit, and add it to the kitchen calendar.',
    },
    { label: 'تذكير العيادة', task: 'عندنا عيادة أسنان والسكرتيرة بتكلم كل المرضى قبل ميعادهم بيوم تفكرهم، وبتسجل مين أكد ومين لغى.' },
  ],
  thinking: {
    en: ['Hmm, let me picture that…', 'What starts it? Where does it end up?', 'Picking the right tools…', 'Looking for the tricky part…', 'Almost… sharpening my chalk.'],
    ar: ['هممم، سيبني أتخيلها…', 'إيه اللي بيبدأها؟ وبتخلص فين؟', 'بختار الأدوات الصح…', 'بدوّر على الحتة الصعبة…', 'خلاص تقريبًا… ببري الطباشير.'],
  },
  tooShort: 'Tell me a bit more: what starts it, what you do, and where it ends up.',
  offline: 'I can’t reach my chalk right now. Try again in a moment?',
};
