// Recognition, newest first. Images live in public/images/awards (WebP, max 480px wide).
// `project` must match a title in src/data/projects.js (its "Open" button opens it).
// Optional: `value` (prize/funding line), `youtube` (video link).

export const RECOGNITION = {
  index: '05',
  label: 'Recognition',
  title: 'Prizes, stages and a <em class="serif-accent">Prime Minister</em>.',
  stats: [
    { value: 12, label: 'Awards & stages' },
    { value: 520, suffix: 'K', label: 'EGP won & raised' },
    { value: 3, label: 'Countries' },
  ],
};

export const AWARDS = [
  { image: '/images/awards/ieee.webp', project: 'PolliBotics', alt: 'IEEE Competition', date: 'April 2025', title: 'Best Innovative Idea', event: 'IEEE Zewail City APPX Competition, Egypt', desc: 'Pollibotics project recognized for innovative AI robotic pollinator technology for vertical farms' },
  { image: '/images/awards/creativia.webp', project: 'RoboDoc', alt: 'Smart Industry Hackathon', date: 'March 2025', title: '1st Place Winner', event: 'Smart Industry Hackathon 5.0, Egypt', desc: 'RoboDoc5 won first place with substantial prize for smart healthcare innovation', value: 'Prize: 20,000 EGP' },
  { image: '/images/awards/women.webp', project: 'RoboDoc', alt: 'Cairo University Conference', date: 'February 2025', title: '1st Place Award', event: 'Role of Women in Science Conference, Cairo University', desc: 'RoboDoc5 AI diagnostic tool achieved first place recognition for medical innovation' },
  { image: '/images/awards/leap2.webp', project: 'PolliBotics', alt: 'LEAP 2025 Riyadh', date: 'February 2025', title: 'Semi-Finalist & Exhibitor', event: 'LEAP 2025 Rocket Fuel, Riyadh, KSA', desc: 'Pollibotics reached semi-finals in prestigious international startup competition' },
  { image: '/images/awards/aidc.webp', project: 'RoboDoc', alt: 'Al Azhar Dental Conference', date: 'February 2025', title: '2nd Place Award', event: 'Al Azhar International Dental Conference, Egypt', desc: 'RoboDoc5 received second place for dental diagnostic applications' },
  { image: '/images/awards/genz.webp', project: 'RoboDoc', alt: 'GenZ TV Funding', date: 'December 2024', title: 'Funding Winner', event: 'GenZ TV Funding, Egypt', desc: 'RoboDoc4 secured major funding for continued development and scaling', value: 'Funding: 500,000 EGP', youtube: 'https://youtu.be/mc5CbZx5E_4?si=ydFJVQcZ-IC2Pt3E' },
  { image: '/images/awards/ict.webp', project: 'RoboDoc', alt: 'Cairo ICT Forum', date: 'November 2024', title: 'Invited to Exhibit', event: 'Cairo International Technology Forum ICT24, Egypt', desc: 'RoboDoc4 selected for exhibition at premier technology showcase' },
  { image: '/images/projects/mnn-slicer.webp', project: 'MNN-Slicer', alt: 'Dubai Food Safety', date: 'September 2024', title: '3rd Place Award', event: 'Dubai International Food Safety Conference, UAE', desc: 'MNN-Slicer bioprinter slicing software; led a team of 3 through its technical development' },
  { image: '/images/awards/beko.webp', project: 'Oxygreen', alt: 'Prime Minister Presentation', date: 'August 2024', title: 'Presented to Prime Minister', event: 'Beko Factory Grand Opening, Egypt', desc: 'Oxygreen algae-based CO2 reduction system presented at high-level government event' },
  { image: '/images/awards/nu.webp', project: 'Oxygreen', alt: 'UGRF Competition', date: 'July 2024', title: '1st Place (Sustainability) & 2nd Place (Beko)', event: '18th UGRF Competition, Egypt', desc: 'Oxygreen won dual awards for sustainability innovation and overall excellence' },
  { image: '/images/awards/isf.webp', project: 'RoboDoc', alt: 'MSA Startup Olympics', date: 'June 2024', title: '2nd Place Award', event: 'MSA-ISF Startup Olympics, Egypt', desc: 'RoboDoc3 took second place against 13 cross-faculty teams and reached the GenZ TV program finals' },
  { image: '/images/awards/sole.webp', project: 'RoboDoc', alt: 'Sole Entrepreneurship Competition', date: 'February 2024', title: '2nd Place Award', event: 'Sole Entrepreneurship Competition, Egypt', desc: 'RoboDoc2 earned second place in early-stage entrepreneurship competition' },
];
