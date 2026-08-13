import './skills.css';

const SKILLS = [
  { name: 'Computer Vision', size: 90, description: 'Expert in YOLO models for object detection and segmentation. Trained YOLOv8-seg for strawberry health detection with 92% accuracy and YOLOv11n for urine analysis with 89% mAP@0.5.', proficiency: 95, experience: 'Led multiple CV projects including RoboDoc AI diagnostic tool with 430K images detecting 140 diseases at 95% accuracy. Specialized in medical imaging and agricultural applications.' },
  { name: 'Python', size: 85, description: 'Advanced Python programming for AI/ML, desktop applications, and data processing. Proficient in TensorFlow, PyTorch, OpenCV, NumPy, SciPy, and PyQt.', proficiency: 92, experience: 'Developed RoboDoc V5 desktop version, built custom G-code-free slicer reducing bioprinting time by 80%, and multiple AI model deployments.' },
  { name: 'Deep Learning', size: 88, description: 'Expert in neural networks, transformers, and model optimization. Specialized in medical AI, computer vision, and NLP applications.', proficiency: 90, experience: 'Trained models achieving 94% accuracy in plant disease detection, managed class imbalance using augmentation and active learning techniques.' },
  { name: 'YOLO', size: 80, description: 'Specialized in YOLO architectures for real-time object detection and segmentation. Experience with YOLOv8-seg and YOLOv11n deployments.', proficiency: 93, experience: 'Successfully deployed YOLO models in production environments including Raspberry Pi 4 deployment and real-time agricultural monitoring systems.' },
  { name: 'Model Deployment', size: 75, description: 'Expert in deploying AI models to edge devices and production environments. Experience with Raspberry Pi, mobile platforms, and desktop applications.', proficiency: 88, experience: 'Deployed YOLOv11n on Raspberry Pi 4, developed mobile app using Flutter with MCP, and created desktop applications for hospital use.' },
  { name: 'Flutter & Dart', size: 70, description: 'Mobile app development using Flutter framework. Built RoboDoc V6 mobile application with AI diagnostic capabilities.', proficiency: 82, experience: 'Led development of RoboDoc V6 mobile app version using Flutter and model context protocol (MCP) for medical diagnostics.' },
  { name: 'Embedded Systems', size: 78, description: 'Hardware programming with Raspberry Pi, Arduino, and ESP microcontrollers for IoT and AI edge computing applications.', proficiency: 85, experience: 'Deployed AI models on Raspberry Pi 4, developed IoT solutions for agricultural monitoring, and prototyped embedded AI systems.' },
  { name: '3D Design & Printing', size: 72, description: '3D modeling with Blender, slicing with Cura, and expertise in FDM/DLP printing technologies. Specialized in bioprinting applications.', proficiency: 80, experience: 'Collaborated on open-source MNN Slicer, led bioprinting workshops at Istanbul Gelişim University, and assembled custom DIY 3D bioprinters.' },
  { name: 'Biotech AI', size: 95, description: 'Intersection of biotechnology and artificial intelligence. Published first-author research on "The Role of Agentic AI in Biotechnology".', proficiency: 94, experience: 'Bachelor in Biotechnology with AI specialization, published in IJBRI, developed AI robotic pollinator raising yield by 30%, and algae-based CO2 reduction systems.' },
  { name: 'Medical AI', size: 85, description: 'AI applications in healthcare and medical diagnostics. Developed RoboDoc series for disease detection and surgical precision.', proficiency: 91, experience: 'Built RoboDoc AI diagnostic tool, developed RoboDoc-S with finetuned SAM model for surgical precision, won multiple medical AI competitions.' },
  { name: 'Data Science', size: 77, description: 'Data analysis, augmentation, and processing for machine learning applications. Expert in handling large datasets and class imbalance.', proficiency: 84, experience: 'Managed 430K image datasets, implemented data augmentation techniques, collected and labeled real production data for training models.' },
  { name: 'Research & Innovation', size: 82, description: 'Research methodology, innovation in biotech-AI intersection, and academic publishing. Strong background in undergraduate research.', proficiency: 89, experience: 'Undergraduate Research Assistant, published first-author paper in IJBRI, won 15+ innovation awards including Best Innovative Idea at IEEE competition.' },
  { name: 'Leadership', size: 75, description: 'Team leadership, project management, and public speaking. Led workshops, managed development teams, and presented to government officials.', proficiency: 87, experience: 'Led RoboDoc development team, conducted workshops at Istanbul Gelişim University, presented projects to Prime Minister, managed multiple concurrent projects.' },
  { name: 'Problem Solving', size: 73, description: 'Analytical thinking and innovative solution development. Expertise in tackling complex biotechnology and AI challenges.', proficiency: 90, experience: 'Solved agricultural yield problems with AI pollinator, addressed CO2 reduction with algae systems, innovated bioprinting efficiency improvements.' },
];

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

    this.element.style.left = `${this.x}px`;
    this.element.style.top = `${this.y}px`;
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

  const onResize = () => {
    resizeCanvas();
    initParticles();
    positionSpheresInitially();
  };
  const onMouseMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; };
  // Touch just updates the repulsion point — no preventDefault, so the page still
  // scrolls normally while a visitor's finger is over the skill lake.
  const onTouchMove = (e) => {
    const touch = e.touches[0];
    if (!touch) return;
    mouse.x = touch.clientX;
    mouse.y = touch.clientY;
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
      document.addEventListener('mousemove', onMouseMove);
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
