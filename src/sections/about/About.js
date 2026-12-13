import './about.css';
import { ParticleText } from '../../shared/particles.js';
import { SITE } from '../../data/site.js';

export function mount(container) {
  const img = SITE.profileImage;
  container.innerHTML = `
    <div class="about-hero">
      <div class="hero-photo">
        <img src="${img.src}" srcset="${img.srcset}"
             sizes="(min-width: 900px) min(44vw, 620px), min(78vw, 380px)"
             width="${img.width}" height="${img.height}"
             alt="${SITE.name}" fetchpriority="high" decoding="async">
      </div>
      <div class="hero-text">
        <h1 class="hero-name">
          <span class="visually-hidden">${SITE.name}</span>
          <canvas class="particle-canvas" aria-hidden="true"></canvas>
        </h1>
        <p class="bio">${SITE.bio}</p>
      </div>
    </div>
  `;

  const canvas = container.querySelector('.particle-canvas');
  const particleText = new ParticleText(canvas);

  return {
    activate: () => particleText.start(),
    deactivate: () => particleText.stop(),
    destroy: () => particleText.destroy(),
  };
}
