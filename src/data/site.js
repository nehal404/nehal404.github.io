// Site-wide content and config. Edit text here — no layout/logic code lives in src/data.

export const SITE = {
  name: 'Nehal Alaa',
  bio: "Hello, I'm an AI Engineer with experience in machine learning, computer vision, natural language processing, and IoT systems. Skilled in prototyping, developing and deploying ML models, and integrating embedded hardware. My approach combines a scientific mindset with practical implementation skills to make a meaningful impact.",
  profileImage: {
    src: '/images/profile/nehal-600.webp',
    srcset: '/images/profile/nehal-600.webp 600w, /images/profile/nehal-1100.webp 1100w',
    width: 1100,
    height: 1323,
  },
  socials: {
    github: 'https://github.com/nehal404/',
    linkedin: 'https://www.linkedin.com/in/nehalalaa/',
    email: 'nehalalaa030@gmail.com',
  },
};

export const CHATBOT = {
  backendUrl: 'https://portfolio-chatbot-backend-8kcn113s5-nehals-projects-166c9d08.vercel.app/api/chat',
  sampleQuestions: [
    'Tell me about RoboDoc project',
    "What are Nehal's main technical skills?",
    'What awards has she won?',
    'Tell me about her AI and IoT projects',
  ],
};
