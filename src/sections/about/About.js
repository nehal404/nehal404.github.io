import './about.css';
import { SITE } from '../../data/site.js';
import { gsap, ScrollTrigger, SplitText, reducedMotion } from '../../app/scroll.js';

/**
 * About: the portrait (drawn in light by the page-wide particle stage into
 * .portrait-slot, with the real photo fading in underneath), a one-sentence statement,
 * a short bio and a row of numbers.
 */
export function mount(container) {
  const { about, profileImage: img } = SITE;
  // "*word*" in the statement is set in the serif accent.
  const statement = about.statement.replace(/\*(.+?)\*/g, '<em class="serif-accent">$1</em>');

  container.innerHTML = `
    <div class="about">
      <div class="about-portrait">
        <div class="portrait-slot" aria-hidden="true"></div>
        <img class="portrait-photo" src="${img.src}" srcset="${img.srcset}"
             sizes="(min-width: 900px) 40vw, 80vw"
             width="${img.width}" height="${img.height}" alt="${SITE.name}"
             loading="lazy" decoding="async">
      </div>
      <div class="about-copy">
        <p class="label about-label"><span>${about.index}</span>${about.label}</p>
        <h2 class="about-statement">${statement}</h2>
        <p class="about-bio">${about.bio}</p>
        <dl class="about-stats">
          ${about.stats
            .map(
              (s) => `
            <div class="stat">
              <dt class="label">${s.label}</dt>
              <dd><span class="stat-value" data-value="${s.value}">${s.value}</span>${s.suffix}</dd>
            </div>`
            )
            .join('')}
        </dl>
      </div>
    </div>
  `;

  if (!reducedMotion) reveal(container);
  return {};
}

function reveal(container) {
  const root = container.querySelector('.about');
  const statement = container.querySelector('.about-statement');
  const split = new SplitText(statement, { type: 'lines', linesClass: 'line', mask: 'lines' });

  const tl = gsap.timeline({
    defaults: { ease: 'expo.out' },
    scrollTrigger: { trigger: root, start: 'top 62%', once: true },
  });
  tl.from(container.querySelector('.about-label'), { autoAlpha: 0, y: 10, duration: 1 })
    .from(split.lines, { yPercent: 110, duration: 1.4, stagger: 0.08 }, 0.1)
    .from(container.querySelector('.about-bio'), { autoAlpha: 0, y: 16, duration: 1.2 }, 0.45)
    .from(container.querySelectorAll('.stat'), { autoAlpha: 0, y: 16, duration: 1.1, stagger: 0.08 }, 0.6);

  // Numbers count up once, as they appear.
  container.querySelectorAll('.stat-value').forEach((el) => {
    const target = Number(el.dataset.value);
    const counter = { v: 0 };
    el.textContent = '0';
    tl.to(counter, {
      v: target,
      duration: 1.8,
      ease: 'power3.out',
      onUpdate: () => { el.textContent = String(Math.round(counter.v)); },
    }, 0.7);
  });

  // The light draws the outline first, then the photo appears inside it (fully opaque
  // by the time the section fills the screen).
  gsap.fromTo(
    container.querySelector('.portrait-photo'),
    { opacity: 0 },
    {
      opacity: 1,
      ease: 'none',
      scrollTrigger: { trigger: root, start: 'top 60%', end: 'top 10%', scrub: true },
    }
  );
  ScrollTrigger.refresh();
}
