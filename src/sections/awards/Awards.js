import './awards.css';

const AWARDS = [
  { icon: '/assets/ieee.jpeg', alt: 'IEEE Competition', date: 'June 2025', title: 'Best Innovative Idea', event: 'IEEE Zewail City APPX Competition, Egypt', desc: 'Pollibotics project recognized for innovative AI robotic pollinator technology for vertical farms' },
  { icon: '/assets/women.jpeg', alt: 'Cairo University Conference', date: 'March 2025', title: '1st Place Award', event: 'Role of Women in Science Conference, Cairo University', desc: 'RoboDoc5 AI diagnostic tool achieved first place recognition for medical innovation' },
  { icon: '/assets/creativia.png', alt: 'Smart Industry Hackathon', date: 'March 2025', title: '1st Place Winner', event: 'Smart Industry Hackathon 5.0, Egypt', desc: 'RoboDoc5 won first place with substantial prize for smart healthcare innovation', value: 'Prize: 20,000 EGP' },
  { icon: '/assets/leap2.jpeg', alt: 'LEAP 2025 Riyadh', date: 'February 2025', title: 'Semi-Finalist & Exhibitor', event: 'LEAP 2025 Rocket Fuel, Riyadh, KSA', desc: 'Pollibotics reached semi-finals in prestigious international startup competition' },
  { icon: '/assets/aidc.jpeg', alt: 'Al Azhar Dental Conference', date: 'February 2025', title: '2nd Place Award', event: 'Al Azhar International Dental Conference, Egypt', desc: 'RoboDoc5 received second place for dental diagnostic applications' },
  { icon: '/assets/genz.png', alt: 'GenZ TV Funding', date: 'January 2025', title: 'Funding Winner', event: 'GenZ TV Funding, Egypt', desc: 'RoboDoc4 secured major funding for continued development and scaling', value: 'Funding: 500,000 EGP', youtube: 'https://youtu.be/mc5CbZx5E_4?si=ydFJVQcZ-IC2Pt3E' },
  { icon: '/assets/ict.jpeg', alt: 'Cairo ICT Forum', date: 'December 2024', title: 'Invited to Exhibit', event: 'Cairo International Technology Forum ICT24, Egypt', desc: 'RoboDoc4 selected for exhibition at premier technology showcase' },
  { icon: '/assets/beko.jpeg', alt: 'Prime Minister Presentation', date: 'October 2024', title: 'Presented to Prime Minister', event: 'Beko Factory Grand Opening, Egypt', desc: 'Oxygreen algae-based CO2 reduction system presented at high-level government event' },
  { icon: '/assets/nu.jpeg', alt: 'UGRF Competition', date: 'September 2024', title: '1st Place (Sustainability) & 2nd Place (Beko)', event: '18th UGRF Competition, Egypt', desc: 'Oxygreen won dual awards for sustainability innovation and overall excellence' },
  { icon: '/assets/isf.jpeg', alt: 'MSA Startup Olympics', date: 'August 2024', title: '2nd Place Award', event: 'MSA-ISF Startup Olympics, Egypt', desc: 'RoboDoc3 achieved second place in university startup competition' },
  { icon: '/assets/sole.jpeg', alt: 'Sole Entrepreneurship Competition', date: 'February 2024', title: '2nd Place Award', event: 'Sole Entrepreneurship Competition, Egypt', desc: 'RoboDoc2 earned second place in early-stage entrepreneurship competition' },
];

function iconHtml(award) {
  const img = `<img src="${award.icon}" alt="${award.alt}" loading="lazy" decoding="async">`;
  if (!award.youtube) return img;
  return `
    <a href="${award.youtube}" target="_blank" rel="noopener" title="Watch video">
      <span class="youtube-badge">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <circle cx="14" cy="14" r="13" fill="#FF0000" stroke="#FF0000" stroke-width="2"/>
          <polygon points="11,9 21,14 11,19" fill="#fff"/>
        </svg>
      </span>
      ${img}
    </a>
  `;
}

function cardHtml(award, index) {
  return `
    <div class="award-card" data-index="${index}">
      <div class="award-icon">${iconHtml(award)}</div>
      <div class="award-date">${award.date}</div>
      <div class="award-title">${award.title}</div>
      <div class="award-event">${award.event}</div>
      <div class="award-description">${award.desc}</div>
      ${award.value ? `<div class="award-value">${award.value}</div>` : ''}
    </div>
  `;
}

export function mount(container) {
  container.innerHTML = `
    <div class="awards-section">
      <div class="noise-overlay"></div>
      <div class="awards-container">
        <h2 class="section-title">ACHIEVEMENTS</h2>
        <div class="timeline-wrapper">
          <div class="awards-carousel" mask>
            ${AWARDS.map(cardHtml).join('')}
          </div>
        </div>
        <div class="progress-indicator"></div>
      </div>
    </div>
  `;

  const carousel = container.querySelector('.awards-carousel');
  const isTouch = window.matchMedia?.('(hover: none)').matches;
  let handleTap;

  if (isTouch && carousel) {
    handleTap = (e) => {
      const anchor = e.target.closest('a');
      const isPaused = carousel.classList.contains('paused');
      if (anchor && !isPaused) {
        e.preventDefault();
        carousel.classList.add('paused');
        return;
      }
      if (!anchor) carousel.classList.toggle('paused');
    };
    carousel.addEventListener('click', handleTap, { capture: true });
    carousel.addEventListener('touchstart', handleTap, { passive: false, capture: true });
  }

  return {
    destroy: () => {
      if (handleTap) {
        carousel.removeEventListener('click', handleTap, { capture: true });
        carousel.removeEventListener('touchstart', handleTap, { capture: true });
      }
    },
  };
}
