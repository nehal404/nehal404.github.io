import './projects.css';

const CARDS = [
  {
    icon: '/assets/robodoc.jpeg',
    alt: 'RoboDoc',
    title: 'RoboDoc',
    desc: 'AI diagnostic tool series across desktop and mobile.',
    link: 'https://github.com/nehal404/robodoc',
    actions: [{ label: 'GitHub', href: 'https://github.com/nehal404/robodoc' }],
  },
  {
    icon: '/assets/pollibotics.jpeg',
    alt: 'Pollibotics',
    title: 'Pollibotics',
    desc: 'AI robotic pollinator for vertical farms; increased yield.',
    watch: '/assets/pollibotics.MOV',
  },
  {
    icon: '/assets/orion.jpeg',
    alt: 'Orion AI',
    title: 'Orion AI',
    desc: 'Intelligent system for predictive insights and automation.',
    watch: '/assets/orion.mov',
  },
  {
    icon: '/assets/mnn slicer.jpeg',
    alt: 'MNN Slicer',
    title: 'MNN Slicer',
    desc: 'Custom G-code-free slicer; reduced bioprinting time by 80%.',
    link: 'https://github.com/Ahmed-EGomaa/MNN-Slicer',
    actions: [{ label: 'GitHub', href: 'https://github.com/Ahmed-EGomaa/MNN-Slicer' }],
  },
  {
    icon: '/assets/oxygreen.jpeg',
    alt: 'Oxygreen',
    title: 'Oxygreen',
    desc: 'Algea-based CO2 reduction system',
    watch: '/assets/oxygreen.mov',
  },
  {
    icon: '/assets/portofollio.jpeg',
    alt: 'This Portfolio',
    title: 'This Portfolio',
    desc: 'Interactive, performance-optimized site with AI chatbot.',
    link: 'https://nehalalaa.com/',
    actions: [{ label: 'Visit site', href: 'https://nehalalaa.com/' }],
  },
];

function cardHtml(card) {
  const linkOverlay = card.link
    ? `<a class="card-link" href="${card.link}" target="_blank" rel="noopener"></a>`
    : '';
  const actionsHtml = card.watch
    ? `<a class="btn btn-watch" href="#" data-video="${card.watch}">Watch video</a>`
    : (card.actions || []).map((a) => `<a class="btn" href="${a.href}" target="_blank" rel="noopener">${a.label}</a>`).join('');

  return `
    <article>
      <div class="card">
        ${linkOverlay}
        <div class="light-layer">
          <div class="slit"></div>
          <div class="lumen"><div class="min"></div><div class="mid"></div><div class="hi"></div></div>
          <div class="darken"><div class="sl"></div><div class="ll"></div><div class="slt"></div><div class="srt"></div></div>
        </div>
        <div class="content">
          <div class="icon"><img src="${card.icon}" alt="${card.alt}" /></div>
          <div class="bottom">
            <h4>${card.title}</h4>
            <p>${card.desc}</p>
            <div class="card-actions">${actionsHtml}</div>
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
          ${CARDS.map(cardHtml).join('')}
        </div>
      </div>
    </div>
    <div class="video-modal" aria-hidden="true" role="dialog" aria-label="Project video">
      <div class="video-backdrop" data-close></div>
      <div class="video-container">
        <button class="video-close" type="button" aria-label="Close video" data-close>&#10005;</button>
        <video class="project-video" controls playsinline></video>
      </div>
    </div>
  `;

  const modal = container.querySelector('.video-modal');
  const videoEl = container.querySelector('.project-video');
  const watchButtons = Array.from(container.querySelectorAll('.btn-watch'));
  const carousel = container.querySelector('.carousel');
  const modalCloseEls = Array.from(container.querySelectorAll('[data-close]'));
  const modalContainer = modal.querySelector('.video-container');

  function openModal(src) {
    videoEl.src = src;
    videoEl.currentTime = 0;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    const playPromise = videoEl.play();
    if (playPromise?.catch) playPromise.catch(() => {});
  }

  function closeModal() {
    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.load();
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  watchButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const src = btn.getAttribute('data-video');
      if (src) openModal(src);
    });
  });

  modal.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-close') || e.target === modal) closeModal();
  });
  modalCloseEls.forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeModal();
    });
  });
  modalContainer.addEventListener('click', (e) => e.stopPropagation());

  const onEscape = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onEscape);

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
      document.removeEventListener('keydown', onEscape);
      if (handleTap) {
        carousel.removeEventListener('click', handleTap, { capture: true });
        carousel.removeEventListener('touchstart', handleTap, { capture: true });
      }
    },
  };
}
