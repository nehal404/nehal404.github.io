import './awards.css';
import { AWARDS } from '../../data/awards.js';
import { enableTapToPause } from '../../shared/carouselTap.js';

function iconHtml(award) {
  const img = `<img src="${award.image}" alt="${award.alt}" loading="lazy" decoding="async">`;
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

  const disableTap = enableTapToPause(container.querySelector('.awards-carousel'));
  return { destroy: disableTap };
}
