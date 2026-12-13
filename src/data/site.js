// Site-wide content and config. Edit text here — no layout/logic code lives in src/data.

export const SITE = {
  name: 'Nehal Alaa',
  role: 'AI Automation Engineer',

  // Hero: one line that says what I do, one primary action.
  hero: {
    eyebrow: 'AI Automation Engineer',
    tagline: 'I build AI agents and automations that take the busywork off people’s hands.',
    status: 'Open to collaborations',
  },

  // About: a statement (the *starred* word is set in the serif accent), a short bio,
  // and a few numbers. Every number is from the CV.
  about: {
    index: '01',
    label: 'About',
    statement: 'From lab prototypes to real workflows, I turn *manual* work into systems that run on their own.',
    bio: "I started in biotech labs building computer-vision prototypes for healthcare and agriculture, and moved on to AI automation: workflows, matching engines and agents that replace hours of manual work. I'm now an AI Automation Engineer, doing an MSc in Computer Science at AUC.",
    stats: [
      { value: 9, suffix: '', label: 'Awards & podiums' },
      { value: 500, suffix: 'K', label: 'EGP raised' },
      { value: 451, suffix: 'K', label: 'Records processed' },
      { value: 10, suffix: '+', label: 'Prototypes built' },
    ],
  },

  bio: "I'm an AI engineer who builds computer-vision and deep-learning systems for healthcare and agriculture, from collecting the data to deploying the model on real hardware. I'm currently working as an AI Automation Engineer and doing an MSc in Computer Science at AUC, after an AI & Data Engineering internship at Saudi German Health where I built AI recruitment and healthcare-data pipelines.",
  profileImage: {
    src: '/images/profile/nehal-600.webp',
    srcset: '/images/profile/nehal-600.webp 600w, /images/profile/nehal-1100.webp 1100w',
    width: 1100,
    height: 1339,
  },
  socials: {
    github: 'https://github.com/nehal404/',
    linkedin: 'https://www.linkedin.com/in/nehalalaa/',
    email: 'nehalalaaadel@gmail.com',
  },
};

export const CHATBOT = {
  // VITE_AGENT_API (optional, e.g. in .env.local) points the site at another backend
  // deployment, such as a Vercel preview, while testing.
  backendUrl: `${import.meta.env.VITE_AGENT_API || 'https://portfolio-chatbot-backend-beta.vercel.app'}/api/chat`,
  interviewUrl: `${import.meta.env.VITE_AGENT_API || 'https://portfolio-chatbot-backend-beta.vercel.app'}/api/interview`,
  personalityUrl: `${import.meta.env.VITE_AGENT_API || 'https://portfolio-chatbot-backend-beta.vercel.app'}/api/personality`,
  sampleQuestions: [
    'Show me her best automation work',
    'Does she fit my role?',
    'Leave Nehal a message',
    'What does she automate?',
  ],
};
