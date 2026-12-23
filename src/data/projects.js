// Selected work, shown as an index of case studies (click a row to open it).
// Every fact and number here comes from the CV / chatbot knowledge base; keep them in sync.
//
// Fields
//   title, kind (short category), summary (one line)
//   media: { image, alt } — shown in the hover preview and inside the case study
//   video  (optional) — MP4 opened in the in-page player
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
      'The data behind it: 72 standardized job descriptions and 2,483 real resumes scraped and curated for testing, plus 451,185 healthcare claims records cleaned across 7 regional files.',
    ],
    results: [
      { value: '72', label: 'Job descriptions matched' },
      { value: '2,483', label: 'Resumes curated' },
      { value: '451K', label: 'Claims records cleaned' },
    ],
    stack: ['Python', 'Groq LLMs', 'Sentence-Transformers', 'BM25', 'Fairlearn', 'FastAPI', 'Next.js', 'Docker'],
    links: [{ label: 'Get interviewed by the AI', href: '#interview' }],
    demo: { id: 'hiring', title: 'Try the platform: score candidates, or get interviewed', note: 'Fictional resumes or your own CV · real weights · nothing is stored' },
  },
  {
    title: 'RoboDoc',
    kind: 'Medical AI',
    summary: 'An AI diagnostic platform, from a desktop app to mobile to a surgical model.',
    media: { image: '/images/projects/robodoc.webp', alt: 'RoboDoc device and the body areas it examines' },
    problem:
      'Early diagnosis depends on specialists who are not always available; RoboDoc puts a first AI opinion in a clinic or at home.',
    built: [
      'Deep learning models for skin, eye, scalp and oral conditions, built on 120,000+ medical images across 105 classes.',
      'Data augmentation and active learning to handle heavy class imbalance.',
      '7 versions: desktop app, Flutter mobile app, and RoboDoc-S, a surgical model based on SAM.',
    ],
    results: [
      { value: '87.8%', label: 'Average validation accuracy' },
      { value: '500K', label: 'EGP in funding' },
      { value: '1st', label: 'Smart Industry Hackathon 5.0' },
    ],
    stack: ['Python', 'TensorFlow', 'PyTorch', 'OpenCV', 'Flutter'],
    links: [
      { label: 'GitHub', href: 'https://github.com/nehal404/robodoc' },
      { label: 'Watch on YouTube', href: 'https://youtube.com/shorts/e6S4z3D4dYY' },
    ],
    demo: { id: 'augment', title: 'Augment a training image', note: 'How a small image class grows before training' },
  },
  {
    title: 'Orion AI',
    kind: 'Computer vision',
    summary: 'Strawberry health monitoring running on a real factory production line.',
    media: { image: '/images/projects/orion.webp', alt: 'Strawberries with ripeness detection boxes' },
    video: '/videos/orion.mp4',
    problem:
      'A production line needed to check strawberry health as fruit moved past, and no public dataset matched its conditions.',
    built: [
      'Collected and labeled real production data on site.',
      'Trained a YOLOv8 segmentation model and deployed it at the edge on the line.',
    ],
    results: [{ value: '92%', label: 'IoU, in production' }],
    stack: ['YOLOv8-seg', 'Python', 'OpenCV', 'Data labeling', 'Edge deployment'],
    links: [],
    demo: { id: 'iou', title: 'Score a detection with IoU', note: 'The metric behind the 92%' },
  },
  {
    title: 'PolliBotics',
    kind: 'Agri-robotics',
    summary: 'A robotic pollinator for vertical farms, taken from lab prototype to startup.',
    media: { image: '/images/projects/pollibotics.webp', alt: 'Robotic arm pollinating flowers' },
    video: '/videos/pollibotics.mp4',
    problem: 'Vertical farms have no bees: flowers have to be pollinated by hand, which caps yield.',
    built: [
      'An AI-guided robotic pollinator, started as lab research and spun out into a startup.',
      'YOLOv8 models trained and optimized on 50K+ images for flower and plant-health detection.',
    ],
    results: [
      { value: '+30%', label: 'Yield' },
      { value: '50K+', label: 'Training images' },
      { value: 'LEAP', label: 'Semi-finalist, 2025' },
    ],
    stack: ['YOLOv8', 'Python', 'Robotics', 'Computer vision'],
    links: [],
    demo: { id: 'pollinate', title: 'Plan the robot’s pollination route', note: 'Simulation' },
  },
  {
    title: 'Oxygreen',
    kind: 'Climate hardware',
    summary: 'An algae-based air purifier, presented to Egypt’s Prime Minister.',
    media: { image: '/images/projects/oxygreen.webp', alt: 'Oxygreen air purifier prototype' },
    video: '/videos/oxygreen.mp4',
    problem: 'Indoor CO2 builds up fast in closed rooms; Oxygreen uses algae to pull it back down.',
    built: [
      'Led it end to end: system design, 3D modeling and printing, programming, hardware integration and pitching.',
      'Designed and assembled 2 working prototypes, plus the 3D animations and marketing material.',
    ],
    results: [
      { value: '−60%', label: 'CO2 in 12 hours' },
      { value: '1st', label: 'Sustainability, UGRF' },
    ],
    stack: ['Hardware integration', 'Programming', 'Blender', '3D printing'],
    links: [],
    demo: { id: 'co2', title: 'Clear the CO2 from a room', note: 'Simplified model · calibrated to the prototype' },
  },
  {
    title: 'MNN-Slicer',
    kind: 'Bioprinting software',
    summary: 'An open-source, G-code-free slicer for bioprinters.',
    media: { image: '/images/projects/mnn-slicer.webp', alt: 'MNN-Slicer interface' },
    problem: 'General-purpose slicers waste time on bioprinting jobs they were never designed for.',
    built: [
      'Led a team of 3 on the technical development of a Python slicer that drives the printer without G-code.',
      'Ran a hands-on bioprinter assembly workshop at Istanbul Gelişim University.',
    ],
    results: [
      { value: '−80%', label: 'Printing time' },
      { value: '3rd', label: 'Dubai Food Safety Conf.' },
    ],
    stack: ['Python', 'G-code-free slicing', 'Bioprinting'],
    links: [{ label: 'GitHub', href: 'https://github.com/Ahmed-EGomaa/MNN-Slicer' }],
    demo: { id: 'slicer', title: 'Slice a shape into printable layers', note: 'Runs in your browser' },
  },
  {
    title: 'Smart Collar',
    kind: 'IoT',
    summary: 'A collar that monitors cow health and location in real time.',
    media: null,
    problem: 'Farmers notice a sick animal late; continuous monitoring catches it early.',
    built: [
      'An IoT collar with GPS tracking, motion sensors and vital-sign monitoring.',
      'A ResNet model that classifies the cow’s health from the sensor data, sent over Wi-Fi in real time.',
    ],
    results: [
      { value: '93%', label: 'Validation accuracy' },
      { value: '90%', label: 'Wi-Fi delivery rate' },
    ],
    stack: ['Python', 'ResNet', 'TensorFlow', 'ESP32', 'Arduino'],
    links: [],
    demo: { id: 'collar', title: 'Watch the collar catch a sick cow', note: 'Simulated sensor data' },
  },
];
