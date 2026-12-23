// Selected work, shown as an index of case studies (click a row to open it).
// Every fact and number here comes from the CV / chatbot knowledge base; keep them in sync.
//
// Fields
//   title, kind (short category), summary (one line)
//   media: { image, alt } — shown in the hover preview and inside the case study
//   problem (one or two sentences), built (bullets), results ([{ value, label }])
//   stack (tags), links ([{ label, href }])
// Images live in public/images/projects (WebP ≤800px wide, or SVG).

export const PROJECTS = [
  {
    title: 'AI Automation',
    kind: 'Now · current role',
    summary: 'I design and run automations and AI agents that take whole processes off people’s hands.',
    problemLabel: 'The work',
    problem:
      'Teams lose hours every week to work a system could do: copying data between tools, sorting inboxes, chasing approvals, rebuilding the same report. I find those processes and automate them end to end.',
    builtLabel: 'What I automate',
    built: [
      'Workflow automations that connect the tools a team already uses and move data between them, with no copy-pasting.',
      'AI agents that read, classify and act: triaging email and support tickets, qualifying leads, drafting replies for a human to approve.',
      'Document pipelines that pull structured data out of invoices, forms and CVs and file it where it belongs.',
      'Scheduled reporting that gathers the numbers and sends the summary on its own.',
      'Assistants that answer questions from a company’s own documents (RAG).',
    ],
    results: [],
    stack: ['n8n', 'Make', 'Zapier', 'LangChain', 'LangGraph', 'OpenAI API', 'Claude API', 'Python', 'APIs & webhooks', 'Google Workspace', 'Airtable'],
    links: [],
    media: null,
    demo: { id: 'workflow', title: 'Run an automation', note: 'Sample data · no real accounts touched' },
  },
  {
    title: 'This portfolio',
    kind: 'Web',
    summary: 'The site you are on: a particle engine, an automation studio, and an AI agent that knows my work.',
    media: { image: '/images/projects/portfolio.webp', alt: 'The portfolio hero' },
    problem: 'A CV can’t show how I build, so the site itself is a working sample.',
    built: [
      'A WebGL particle engine, ported from a Spline scene, that changes form as you scroll.',
      'An AI assistant on a serverless API (Vercel + Groq) that answers questions about my work.',
      'An automation studio: describe a task you do by hand and an AI designs its automation from ~40 real n8n building blocks, checked in code and drawn on a chalkboard.',
    ],
    results: [{ value: '~1ms', label: 'Physics per frame' }],
    stack: ['JavaScript', 'WebGL', 'GSAP', 'Vite', 'Vercel'],
    links: [{ label: 'GitHub', href: 'https://github.com/nehal404/nehal404.github.io' }],
    demo: { id: 'particles', title: 'Play with the particle engine', note: 'Live · same engine as the hero' },
  },
  {
    title: 'AI Recruitment Automation',
    kind: 'Automation',
    summary: 'A hiring platform that reads CVs, scores them with an explainable formula and interviews candidates.',
    note: 'AI & Data Engineering internship · Saudi German Health',
    media: { image: '/images/projects/recruitment.svg', alt: 'Recruitment pipeline: resumes, parsing, matching, ranking, shortlist' },
    problem:
      'HR at Saudi German Health screened applicant batches by hand against dozens of roles. Shortlists were slow, inconsistent and hard to justify.',
    built: [
      'A pipeline from CV to shortlist: parsing and OCR, LLM extraction into structured profiles, hybrid matching (embeddings + BM25) and a weighted score across experience, skills, education and domain years.',
      'Explainable by design: every score shows which fields matched or were missing, gaps lower a score softly instead of filtering people out, and a 4/5ths adverse-impact audit checks every run for bias.',
      'Human in the loop: the system ranks and explains, a recruiter decides. HR can ask questions about a candidate and have outreach emails drafted, never sent automatically.',
      'A full platform around it: HR and candidate portals, job requests, assessments, and an AI interviewer whose question order is enforced in code, after testing showed the model would not pace itself.',
      'The data behind it: 72 standardized job descriptions and a test set of 2,483 resumes, plus 451,185 healthcare claims records cleaned across 7 regional files.',
    ],
    results: [
      { value: '72', label: 'Job descriptions matched' },
      { value: '2,483', label: 'Resumes in the test set' },
      { value: '451K', label: 'Claims records cleaned' },
    ],
    stack: ['Python', 'Groq LLMs', 'Sentence-Transformers', 'BM25', 'Fairlearn', 'FastAPI', 'Next.js', 'Docker'],
    links: [{ label: 'Get interviewed by the AI', href: '#interview' }],
    demo: { id: 'hiring', title: 'Try the platform: score candidates, or get interviewed', note: 'Fictional resumes or your own CV · nothing is stored' },
  },
];

// The prototypes. Their stories are told in the cabinet (src/features/cabinet/content.js);
// this is the short version, for the toolkit, the one-pager and Halo's links.
//   device: which thing in the cabinet to pick up when the project is opened
export const PROTOTYPES = [
  {
    title: 'RoboDoc',
    kind: 'Medical AI',
    device: 'robo',
    summary: 'An AI diagnostic platform, from a desktop app to mobile to a surgical model.',
    results: [
      { value: '87.8%', label: 'Average validation accuracy' },
      { value: '500K', label: 'EGP in funding' },
      { value: '1st', label: 'Smart Industry Hackathon 5.0' },
    ],
    stack: ['Python', 'TensorFlow', 'PyTorch', 'OpenCV', 'Flutter'],
  },
  {
    title: 'Orion AI',
    kind: 'Computer vision',
    device: 'ori',
    summary: 'A camera that counts ripe, unripe and rotten strawberries live.',
    results: [
      { value: '87.8%', label: 'mAP@0.5, validation' },
      { value: '8,067', label: 'Images merged' },
    ],
    stack: ['YOLO11', 'Python', 'OpenCV', 'Dataset building'],
  },
  {
    title: 'PolliBotics',
    kind: 'Agri-robotics',
    device: 'pol',
    summary: 'A robotic pollinator for vertical farms, taken from lab prototype to startup.',
    results: [
      { value: 'LEAP', label: 'Semi-finalist, 2025' },
      { value: 'IEEE', label: 'Best Innovative Idea' },
    ],
    stack: ['Python', 'Robotics', 'Computer vision', 'Arduino'],
  },
  {
    title: 'Oxygreen',
    kind: 'Climate hardware',
    device: 'oxy',
    summary: 'An algae-based air purifier, presented to Egypt’s Prime Minister.',
    results: [
      { value: '−40%', label: 'CO2 reading in 10 h, one test' },
      { value: '1st', label: 'Sustainability, UGRF' },
    ],
    stack: ['Hardware integration', 'Programming', 'Blender', '3D printing'],
  },
  {
    title: 'MNN-Slicer',
    kind: 'Bioprinting software',
    device: 'mnn',
    summary: 'An open-source, G-code-free slicer for bioprinters.',
    results: [{ value: '3rd', label: 'Dubai Food Safety Conf.' }],
    stack: ['Python', 'G-code-free slicing', 'Bioprinting'],
  },
  {
    title: 'Smart Collar',
    kind: 'IoT',
    device: 'cow',
    summary: 'A cow collar that reports every five seconds, and an AI that turns the readings into a health check.',
    results: [
      { value: '5 s', label: 'Between readings' },
      { value: '4', label: 'Sensors on one collar' },
    ],
    stack: ['ESP32', 'Arduino', 'Google Apps Script', 'Google Sheets', 'Flutter', 'Groq LLMs'],
  },
];
