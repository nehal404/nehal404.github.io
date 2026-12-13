import './skills.css';
import { SKILLS } from '../../data/skills.js';


class LakeParticle {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.originalX = x;
    this.originalY = y;
    this.vx = 0;
    this.vy = 0;
    this.size = Math.random() * 3 + 1;
    this.opacity = Math.random() * 0.3 + 0.1;
    this.mass = this.size * 0.5;
    this.radius = this.size;
  }

  update(canvas, mouse) {
    const mouseMoved = Math.abs(mouse.x - mouse.lastX) > 1 || Math.abs(mouse.y - mouse.lastY) > 1;
    if (mouseMoved) {
      mouse.moving = true;
      mouse.stillTimer = 0;
    } else {
      mouse.stillTimer++;
      if (mouse.stillTimer > 30) mouse.moving = false;
    }

    const dx = this.x - mouse.x;
    const dy = this.y - mouse.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const baseMinDistance = window.innerWidth <= 768 ? 150 : 300;
    const minDistance = mouse.moving ? baseMinDistance : 0;

    if (distance < minDistance && minDistance > 0) {
      const force = (minDistance - distance) / minDistance;
      const angle = Math.atan2(dy, dx);
      this.vx += Math.cos(angle) * force * 50;
      this.vy += Math.sin(angle) * force * 50;
    }

    this.vx += (this.originalX - this.x) * 0.005;
    this.vy += (this.originalY - this.y) * 0.005;
    this.vy += 0.02;

    this.x += this.vx;
    this.y += this.vy;

    if (this.x < 0) { this.x = 0; this.vx *= -0.3; }
    if (this.x > canvas.width) { this.x = canvas.width; this.vx *= -0.3; }
    if (this.y < canvas.height * 0.3) { this.y = canvas.height * 0.3; this.vy *= -0.2; }
    if (this.y > canvas.height) { this.y = canvas.height; this.vy *= -0.6; }

    this.vx *= 0.88;
    this.vy *= 0.9;

    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    this.opacity = Math.min(0.8, 0.1 + speed * 0.08);
  }

  checkCollisionWithSphere(sphere) {
    const dx = this.x - (sphere.x + sphere.radius);
    const dy = this.y - (sphere.y + sphere.radius);
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = this.radius + sphere.radius;
    if (distance < minDistance && distance > 0) {
      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = minDistance - distance;
      this.x += nx * overlap * 0.8;
      this.y += ny * overlap * 0.8;
      sphere.x -= nx * overlap * 0.2;
      sphere.y -= ny * overlap * 0.2;

      const relVelX = this.vx - sphere.vx;
      const relVelY = this.vy - sphere.vy;
      const velAlongNormal = relVelX * nx + relVelY * ny;
      if (velAlongNormal > 0) return;

      const restitution = 0.4;
      const impulse = -(1 + restitution) * velAlongNormal;
      const totalMass = this.mass + sphere.mass;
      const impulseScalar = impulse / totalMass;
      this.vx += impulseScalar * nx * sphere.mass;
      this.vy += impulseScalar * ny * sphere.mass;
      sphere.vx -= impulseScalar * nx * this.mass * 0.3;
      sphere.vy -= impulseScalar * ny * this.mass * 0.3;
    }
  }

  draw(ctx) {
    ctx.globalAlpha = this.opacity;
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

class SkillSphere {
  constructor(skill, root, onSelect) {
    this.skill = skill;
    this.radius = skill.size / 2;
    this.mass = skill.size / 5;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.stabilityRadius = skill.size / 2 + 30;
    this.restingHeight = 0;
    this.isResting = false;
    this.element = document.createElement('div');
    this.element.className = 'skill-sphere';
    this.element.textContent = skill.name;
    this.element.style.width = `${skill.size}px`;
    this.element.style.height = `${skill.size}px`;
    this.element.style.fontSize = `${Math.max(8, skill.size / 7)}px`;
    this.element.addEventListener('click', () => onSelect(skill, this.element));
    root.appendChild(this.element);
  }

  findRestingHeight(particles, canvas) {
    let totalHeight = 0;
    let count = 0;
    particles.forEach((p) => {
      const dx = this.x + this.radius - p.x;
      const dy = this.y + this.radius - p.y;
      if (Math.sqrt(dx * dx + dy * dy) < this.stabilityRadius) {
        totalHeight += p.y;
        count++;
      }
    });
    this.restingHeight = count > 0 ? totalHeight / count - this.skill.size - 10 : canvas.height * 0.6;
  }

  checkCollisionWith(other) {
    const dx = this.x + this.radius - (other.x + other.radius);
    const dy = this.y + this.radius - (other.y + other.radius);
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = this.radius + other.radius;
    if (distance < minDistance && distance > 0) {
      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = minDistance - distance;
      this.x += nx * overlap * 0.5;
      this.y += ny * overlap * 0.5;
      other.x -= nx * overlap * 0.5;
      other.y -= ny * overlap * 0.5;

      const relVelX = this.vx - other.vx;
      const relVelY = this.vy - other.vy;
      const velAlongNormal = relVelX * nx + relVelY * ny;
      if (velAlongNormal > 0) return;

      const restitution = 0.3;
      const impulse = -(1 + restitution) * velAlongNormal;
      const totalMass = this.mass + other.mass;
      const impulseScalar = impulse / totalMass;
      this.vx += impulseScalar * nx * other.mass;
      this.vy += impulseScalar * ny * other.mass;
      other.vx -= impulseScalar * nx * this.mass;
      other.vy -= impulseScalar * ny * this.mass;

      this.vx *= 0.95; this.vy *= 0.95;
      other.vx *= 0.95; other.vy *= 0.95;
    }
  }

  update(particles, canvas) {
    this.findRestingHeight(particles, canvas);
    this.bobPhase += 0.015;
    const naturalBob = Math.sin(this.bobPhase) * 1.5;

    if (Math.abs(this.y - this.restingHeight) < 20 && Math.abs(this.vy) < 1) {
      this.isResting = true;
      this.vy += (this.restingHeight + naturalBob - this.y) * 0.01;
    } else {
      this.isResting = false;
      this.vy += 0.15;
    }

    this.x += this.vx;
    this.y += this.vy;

    if (this.x <= 0) { this.x = 0; this.vx = Math.abs(this.vx) * 0.4; }
    if (this.x >= canvas.width - this.skill.size) { this.x = canvas.width - this.skill.size; this.vx = -Math.abs(this.vx) * 0.4; }
    if (this.y <= 100) { this.y = 100; this.vy = Math.abs(this.vy) * 0.3; }
    if (this.y >= canvas.height - this.skill.size) { this.y = canvas.height - this.skill.size; this.vy = -Math.abs(this.vy) * 0.7; }

    this.vx *= 0.98;
    this.vy *= 0.99;

    // transform (compositor-only) instead of left/top, which forced a layout per frame.
    this.element.style.transform = `translate3d(${this.x}px, ${this.y}px, 0)`;
  }
}

export function mount(container) {
  container.innerHTML = `
    <div class="skills-lake">
      <canvas class="particle-canvas"></canvas>
      <h1 class="skills-title">My Skill Lake</h1>
      <div class="info-panel">
        <button class="close-btn" aria-label="Close">&times;</button>
        <h2 class="skill-title"></h2>
        <p class="skill-description"></p>
        <div class="skill-level">
          <span>Proficiency:</span>
          <div class="progress-bar"><div class="progress-fill"></div></div>
        </div>
        <p class="skill-experience"></p>
      </div>
    </div>
  `;

  const root = container.querySelector('.skills-lake');
  const canvas = root.querySelector('.particle-canvas');
  const ctx = canvas.getContext('2d');
  const infoPanel = root.querySelector('.info-panel');

  let particles = [];
  let spheres = [];
  let animationId = null;
  let running = false;

  const mouse = { x: 0, y: 0, lastX: 0, lastY: 0, moving: false, stillTimer: 0 };

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function positionSpheresInitially() {
    const cols = Math.ceil(Math.sqrt(SKILLS.length));
    const spacing = 120;
    const startX = (canvas.width - (cols - 1) * spacing) / 2;
    const startY = 200;

    spheres.forEach((sphere, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * spacing - sphere.skill.size / 2;
      const y = startY + row * spacing;
      sphere.x = Math.max(0, Math.min(canvas.width - sphere.skill.size, x));
      sphere.y = Math.max(100, y);
      sphere.vx = (Math.random() - 0.5) * 2;
      sphere.vy = Math.random() * 1;
    });
  }

  function initParticles() {
    particles = [];
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const count = reduce ? 1000 : 1800;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * canvas.width;
      const y = canvas.height * 0.5 + Math.random() * canvas.height * 0.5;
      particles.push(new LakeParticle(x, y));
    }
  }

  function showSkillInfo(skill, sphereEl) {
    root.querySelectorAll('.skill-sphere').forEach((s) => s.classList.remove('clicked'));
    sphereEl.classList.add('clicked');
    infoPanel.querySelector('.skill-title').textContent = skill.name;
    infoPanel.querySelector('.skill-description').textContent = skill.description;
    infoPanel.querySelector('.skill-experience').textContent = skill.experience;
    const fill = infoPanel.querySelector('.progress-fill');
    fill.style.width = '0%';
    setTimeout(() => { fill.style.width = `${skill.proficiency}%`; }, 300);
    infoPanel.classList.add('active');
  }

  function closeInfo() {
    infoPanel.classList.remove('active');
    root.querySelectorAll('.skill-sphere').forEach((s) => s.classList.remove('clicked'));
  }

  infoPanel.querySelector('.close-btn').addEventListener('click', closeInfo);

  function initSpheres() {
    spheres.forEach((s) => s.element.remove());
    spheres = SKILLS.map((skill) => new SkillSphere(skill, root, showSkillInfo));
    positionSpheresInitially();
  }

  function animate() {
    if (!running) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach((particle) => {
      particle.update(canvas, mouse);
      spheres.forEach((sphere) => particle.checkCollisionWithSphere(sphere));
      particle.draw(ctx);
    });

    spheres.forEach((sphere, i) => {
      sphere.update(particles, canvas);
      for (let j = i + 1; j < spheres.length; j++) sphere.checkCollisionWith(spheres[j]);
    });

    mouse.lastX = mouse.x;
    mouse.lastY = mouse.y;

    animationId = requestAnimationFrame(animate);
  }

  // Mobile browsers fire `resize` when the address bar shows/hides during scroll; only
  // rebuild the lake when the width really changes, otherwise it reset mid-scroll.
  let lastWidth = window.innerWidth;
  const onResize = () => {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    resizeCanvas();
    initParticles();
    positionSpheresInitially();
  };
  // Canvas coordinates, not viewport coordinates (they differ once the section is
  // partly scrolled).
  const onMouseMove = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  };
  // Touch just updates the repulsion point — no preventDefault, so the page still
  // scrolls normally while a visitor's finger is over the skill lake.
  const onTouchMove = (e) => {
    const touch = e.touches[0];
    if (!touch) return;
    const r = canvas.getBoundingClientRect();
    mouse.x = touch.clientX - r.left;
    mouse.y = touch.clientY - r.top;
    mouse.moving = true;
    mouse.stillTimer = 0;
  };

  window.addEventListener('resize', onResize);

  resizeCanvas();
  initParticles();
  initSpheres();

  return {
    activate: () => {
      if (running) return;
      running = true;
      document.addEventListener('mousemove', onMouseMove, { passive: true });
      document.addEventListener('touchstart', onTouchMove, { passive: true });
      document.addEventListener('touchmove', onTouchMove, { passive: true });
      animate();
    },
    deactivate: () => {
      running = false;
      if (animationId) cancelAnimationFrame(animationId);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('touchstart', onTouchMove);
      document.removeEventListener('touchmove', onTouchMove);
    },
    destroy: () => {
      window.removeEventListener('resize', onResize);
      spheres.forEach((s) => s.element.remove());
    },
  };
}
