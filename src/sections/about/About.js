import './about.css';
import { ParticleText } from '../../shared/particles.js';

export function mount(container) {
  container.innerHTML = `
    <div class="about-hero">
      <canvas class="particle-canvas"></canvas>
      <div class="profile-section">
        <img src="/assets/black profile.PNG" alt="Nehal Alaa" class="profile-image" fetchpriority="high" decoding="sync">
        <div class="bio">
          Hello, I'm an AI Engineer with experience in machine learning, computer vision, natural language processing, and IoT systems. Skilled in prototyping, developing and deploying ML models, and integrating embedded hardware. My approach combines a scientific mindset with practical implementation skills to make a meaningful impact.
        </div>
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
