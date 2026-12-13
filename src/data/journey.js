// Experience + education timeline, most recent first. Facts come from the CV and the
// chatbot knowledge base (portfolio-chatbot-backend/api/chat.js); keep them in sync.
// The internship employer is kept confidential on purpose ("a large healthcare group").
//
// type: 'work' | 'study' | 'research'   when: shown as-is   now: pulses as current
// points: short bullets (optional)       tags: small chips (optional)   link: optional

export const JOURNEY = {
  index: '03',
  label: 'Journey',
  title: 'From the lab to *automation*.',
  intro:
    'Biotech labs taught me to build things that work outside a notebook. Now I build systems that take work off people’s hands.',
  items: [
    {
      type: 'work',
      now: true,
      when: 'Now',
      role: 'AI Automation Engineer',
      org: 'Company kept confidential',
      points: ['Automations and AI agents that run business processes end to end: workflows, triage agents, document pipelines and reporting.'],
      tags: ['n8n', 'Make', 'LangChain', 'LangGraph', 'Python'],
    },
    {
      type: 'work',
      when: 'From Jul 2026',
      role: 'AI & Data Engineering Intern',
      org: 'A large healthcare group',
      points: [
        'Built an AI-automated recruitment workflow for HR that processes applicant batches.',
        'A matching engine that scores and ranks candidates against 72 job descriptions.',
        'Curated 2,483 real resumes; cleaned and visualized 451,185 claims records across 7 regional files.',
      ],
      tags: ['Python', 'LLMs', 'BM25', 'Embeddings'],
    },
    {
      type: 'study',
      now: true,
      when: 'Jan 2026 – present',
      role: 'MSc in Computer Science',
      org: 'The American University in Cairo (AUC)',
    },
    {
      type: 'study',
      when: 'Oct 2025 – Jun 2026',
      role: 'Engineering Diploma in Artificial Intelligence',
      org: 'Zewail City of Science and Technology',
    },
    {
      type: 'research',
      when: '2025',
      role: 'First-author paper',
      org: 'International Journal for Biotech Research and Innovations',
      points: ['“The Role of Agentic AI in Revolutionizing Biotechnology: An Overview”.'],
      link: { label: 'Read the paper', href: 'https://ijbraj.journals.ekb.eg/article_445441.html' },
    },
    {
      type: 'work',
      when: 'Sep 2024 – May 2025',
      role: 'Computer Vision Engineer',
      org: 'PolliBotics · agri-tech startup',
      points: [
        'A robotic pollinator for vertical farms that raised yield by 30%.',
        'Trained and optimized YOLOv8 models on 50K+ images for plant-health detection.',
      ],
      tags: ['YOLOv8', 'Robotics'],
    },
    {
      type: 'work',
      when: 'Sep 2023 – Jul 2025',
      role: 'Research Assistant · AI & Prototype Engineering',
      org: 'Prototyping Lab, MSA University',
      points: [
        'Built 10+ prototypes across AI, IoT, mobile and VR for healthcare and agriculture.',
        'Took PolliBotics from lab research to a funded startup; built 7 versions of RoboDoc (500K EGP raised).',
        'Represented the lab at 12 global events and presented to Egypt’s Prime Minister.',
      ],
      tags: ['TensorFlow', 'PyTorch', 'IoT', 'Flutter'],
    },
    {
      type: 'study',
      when: 'Sep 2021 – Jul 2025',
      role: 'BSc in Biotechnology · dual degree',
      org: 'MSA University & University of Greenwich (UK)',
      points: ['GPA 3.61 / 4.0 · UK 2:1 (Upper Second-Class Honours).', 'Graduation project: RoboDoc, graded A.', 'IELTS 7.0.'],
    },
  ],
};
