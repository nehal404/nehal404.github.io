// Projects carousel content. Each card needs: image, title, desc, and either
// `video` (opens the in-page player) or `links` (external buttons).
// Images live in public/images/projects (WebP, max 800px wide).

export const PROJECTS = [
  {
    image: '/images/projects/robodoc.webp',
    title: 'RoboDoc',
    desc: 'AI diagnostic tool series across desktop and mobile.',
    links: [{ label: 'GitHub', href: 'https://github.com/nehal404/robodoc' }],
  },
  {
    image: '/images/projects/pollibotics.webp',
    title: 'Pollibotics',
    desc: 'AI robotic pollinator for vertical farms; increased yield.',
    video: '/videos/pollibotics.mp4',
  },
  {
    image: '/images/projects/orion.webp',
    title: 'Orion AI',
    desc: 'Intelligent system for predictive insights and automation.',
    video: '/videos/orion.mp4',
  },
  {
    image: '/images/projects/mnn-slicer.webp',
    title: 'MNN Slicer',
    desc: 'Custom G-code-free slicer; reduced bioprinting time by 80%.',
    links: [{ label: 'GitHub', href: 'https://github.com/Ahmed-EGomaa/MNN-Slicer' }],
  },
  {
    image: '/images/projects/oxygreen.webp',
    title: 'Oxygreen',
    desc: 'Algae-based CO2 reduction system.',
    video: '/videos/oxygreen.mp4',
  },
  {
    image: '/images/projects/portfolio.webp',
    title: 'This Portfolio',
    desc: 'Interactive, performance-optimized site with AI chatbot.',
    links: [{ label: 'Visit site', href: 'https://nehalalaa.com/' }],
  },
];
