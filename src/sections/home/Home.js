import './home.css';
import { SITE } from '../../data/site.js';
import { gsap, SplitText, reducedMotion } from '../../app/scroll.js';

/**
 * Hero, OHZI-style: one glowing element (the particle name, drawn by the page-wide
 * particle stage into .name-slot), one line saying what I do, one primary action.
 */
export function mount(container) {
  const { hero } = SITE;
  container.innerHTML = `
    <div class="home-hero">
      <p class="home-eyebrow label"><span class="pulse-dot" aria-hidden="true"></span>${hero.eyebrow}</p>
      <h1 class="home-name">
        <span class="visually-hidden">${SITE.name}</span>
        <span class="name-slot" aria-hidden="true"></span>
      </h1>
      <p class="home-tagline">${hero.tagline}</p>
      <div class="home-actions">
        <a class="btn btn-primary" href="#chatbot" data-action="agent">Talk to my agent</a>
        <a class="btn btn-ghost" href="mailto:${SITE.socials.email}">Get in touch</a>
      </div>
      <div class="home-footer">
        <span class="label">${hero.status}</span>
        <span class="label home-scroll" aria-hidden="true">Scroll<i></i></span>
      </div>
    </div>
  `;

  if (!reducedMotion) intro(container);

  return {};
}

function intro(container) {
  const tagline = container.querySelector('.home-tagline');
  const split = new SplitText(tagline, { type: 'words', wordsClass: 'word' });
  const tl = gsap.timeline({ delay: 0.35, defaults: { ease: 'expo.out' } });
  tl.from(container.querySelector('.home-eyebrow'), { autoAlpha: 0, y: 12, duration: 1.2 })
    .from(split.words, { autoAlpha: 0, y: 18, filter: 'blur(6px)', duration: 1.3, stagger: 0.035 }, 0.55)
    .from(container.querySelectorAll('.home-actions .btn'), { autoAlpha: 0, y: 14, duration: 1.1, stagger: 0.1 }, 0.9)
    .from(container.querySelector('.home-footer'), { autoAlpha: 0, duration: 1.4 }, 1.2);
}
