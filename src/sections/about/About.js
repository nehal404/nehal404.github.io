import './about.css';
import { ParticleText } from '../../shared/particles.js';
import { SITE } from '../../data/site.js';

export function mount(container) {
  const img = SITE.profileImage;
  container.innerHTML = `
    <div class="about-hero">
      <canvas class="particle-canvas" aria-hidden="true"></canvas>
      <div class="hero-photo">
        <img src="${img.src}" srcset="${img.srcset}"
             sizes="(min-width: 900px) min(52vw, 820px), min(78vw, 380px)"
             width="${img.width}" height="${img.height}"
             alt="${SITE.name}" fetchpriority="high" decoding="async">
      </div>
      <div class="hero-text">
        <h1 class="hero-name">
          <span class="visually-hidden">${SITE.name}</span>
          <span class="name-slot" aria-hidden="true"></span>
        </h1>
        <p class="bio">${SITE.bio}</p>
      </div>
    </div>
  `;

  const canvas = container.querySelector('.particle-canvas');
  // The canvas spans the whole hero so particles can fly to the cursor anywhere in it;
  // the name itself is fitted into .name-slot, whose size/position CSS controls.
  const particleText = new ParticleText(canvas, { anchor: container.querySelector('.name-slot') });

  return {
    activate: () => particleText.start(),
    deactivate: () => particleText.stop(),
    destroy: () => particleText.destroy(),
  };
}
