// Site-wide content and config. Edit text here — no layout/logic code lives in src/data.

export const SITE = {
  name: 'Nehal Alaa',
  bio: "I'm an AI engineer who builds computer-vision and deep-learning systems for healthcare and agriculture, from collecting the data to deploying the model on real hardware. I'm currently working as an AI Automation Engineer and doing an MSc in Computer Science at AUC, after an AI & Data Engineering internship at Saudi German Health where I built AI recruitment and healthcare-data pipelines.",
  profileImage: {
    src: '/images/profile/nehal-600.webp',
    srcset: '/images/profile/nehal-600.webp 600w, /images/profile/nehal-1100.webp 1100w',
    width: 1100,
    height: 1323,
  },
  socials: {
    github: 'https://github.com/nehal404/',
    linkedin: 'https://www.linkedin.com/in/nehalalaa/',
    email: 'nehalalaaadel@gmail.com',
  },
};

export const CHATBOT = {
  backendUrl: 'https://portfolio-chatbot-backend-beta.vercel.app/api/chat',
  sampleQuestions: [
    'Tell me about RoboDoc project',
    "What are Nehal's main technical skills?",
    'What awards has she won?',
    'What is she working on right now?',
  ],
};
