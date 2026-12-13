import './projects.css';
import { PROJECTS } from '../../data/projects.js';
import { enableTapToPause } from '../../shared/carouselTap.js';

function cardHtml(p) {
  const primaryLink = p.links?.[0]?.href;
  const linkOverlay = primaryLink
    ? `<a class="card-link" href="${primaryLink}" target="_blank" rel="noopener" aria-label="${p.title}"></a>`
    : '';
  const actions = p.video
    ? `<a class="btn btn-watch" href="${p.video}" data-video="${p.video}">Watch video</a>`
    : (p.links || []).map((a) => `<a class="btn" href="${a.href}" target="_blank" rel="noopener">${a.label}</a>`).join('');

  return `
    <article>
      <div class="card">
        ${linkOverlay}
        <div class="content">
          <div class="icon"><img src="${p.image}" alt="${p.title}" loading="lazy" decoding="async"></div>
          <div class="bottom">
            <h4>${p.title}</h4>
            <p>${p.desc}</p>
            <div class="card-actions">${actions}</div>
          </div>
        </div>
      </div>
    </article>
  `;
}

export function mount(container) {
  container.innerHTML = `
    <div class="projects">
      <div class="carousel-wrapper">
        <h2 class="projects-title">Projects</h2>
        <div class="carousel" mask>
          ${PROJECTS.map(cardHtml).join('')}
        </div>
      </div>
    </div>
    <div class="video-modal" aria-hidden="true" role="dialog" aria-label="Project video">
      <div class="video-backdrop" data-close></div>
      <div class="video-container">
        <button class="video-close" type="button" aria-label="Close video" data-close>&#10005;</button>
        <video class="project-video" controls playsinline preload="none"></video>
      </div>
    </div>
  `;

  const modal = container.querySelector('.video-modal');
  const videoEl = container.querySelector('.project-video');
  const carousel = container.querySelector('.carousel');

  function openModal(src) {
    videoEl.src = src;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    videoEl.play()?.catch(() => {});
  }

  function closeModal() {
    if (!modal.classList.contains('open')) return;
    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.load();
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  carousel.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-watch');
    if (!btn || e.defaultPrevented) return;
    e.preventDefault();
    openModal(btn.dataset.video);
  });
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeModal();
  });

  const onEscape = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onEscape);
  const disableTap = enableTapToPause(carousel);

  return {
    deactivate: closeModal,
    destroy: () => {
      document.removeEventListener('keydown', onEscape);
      disableTap();
    },
  };
}
