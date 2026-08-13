// Shared particle-text engine used by the About hero and the hand-tracking Playground.
// Extracted from the old js/mainpage.js iframe script and fixed so touch interaction
// never blocks native page scrolling (previously e.preventDefault() fired on almost
// any touchmove because the canvas covered the full hero viewport).

class Particle {
  constructor(x, y) {
    this.originalX = x;
    this.originalY = y;
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 0.4;
    this.vy = (Math.random() - 0.5) * 0.4;
    this.size = Math.random() * 1 + 0.5;
    this.alpha = Math.random() * 0.5 + 0.5;
    this.returnSpeed = 0.005 + Math.random() * 0.01;
    this.attractionRadius = 150 + Math.random() * 150;
    this.maxSpeed = 5 + Math.random() * 3;

    this.randomMovement = 0.01 + Math.random() * 0.02;
    this.driftAngle = Math.random() * Math.PI * 2;
    this.isDead = false;
    this.lifespan = 1300 + Math.random() * 200;
    this.age = 0;
    this.regenerationDelay = Math.random();
  }

  update(mouseX, mouseY, isInteracting) {
    this.age++;

    this.driftAngle += (Math.random() - 0.5) * 0.2;
    this.vx += Math.cos(this.driftAngle) * this.randomMovement * (Math.random() * 0.5);
    this.vy += Math.sin(this.driftAngle) * this.randomMovement * (Math.random() * 0.5);

    if (isInteracting && mouseX !== undefined && mouseY !== undefined) {
      const dx = mouseX - this.x;
      const dy = mouseY - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < this.attractionRadius && distance > 0) {
        const force = (this.attractionRadius - distance) / this.attractionRadius;
        const attractionStrength = 15.0 + Math.random() * 8.0;
        const normalizedDx = dx / distance;
        const normalizedDy = dy / distance;

        this.vx += normalizedDx * force * attractionStrength;
        this.vy += normalizedDy * force * attractionStrength;
      }
    }

    const returnDx = this.originalX - this.x;
    const returnDy = this.originalY - this.y;
    this.vx += returnDx * this.returnSpeed * (0.5 + Math.random() * 0.5);
    this.vy += returnDy * this.returnSpeed * (0.5 + Math.random() * 0.5);

    const friction = 0.9 + Math.random() * 0.05;
    this.vx *= friction;
    this.vy *= friction;

    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > this.maxSpeed) {
      this.vx = (this.vx / speed) * this.maxSpeed;
      this.vy = (this.vy / speed) * this.maxSpeed;
    }

    this.x += this.vx;
    this.y += this.vy;

    if (
      this.y < -100 ||
      Math.abs(this.x - this.originalX) > 400 ||
      Math.abs(this.y - this.originalY) > 400 ||
      this.age > this.lifespan
    ) {
      this.isDead = true;
    }
  }

  reset() {
    this.x = this.originalX + (Math.random() - 0.5) * 6;
    this.y = this.originalY + (Math.random() - 0.5) * 6;
    this.vx = (Math.random() - 0.5) * 0.4;
    this.vy = (Math.random() - 0.5) * 0.4;
    this.isDead = false;
    this.age = 0;
    this.driftAngle = Math.random() * Math.PI * 2;

    this.randomMovement = 0.01 + Math.random() * 0.02;
    this.lifespan = 1300 + Math.random() * 200;
    this.regenerationDelay = Math.random();
  }

  draw(ctx) {
    const ageAlpha = Math.max(0.3, 1 - this.age / this.lifespan);

    ctx.save();
    ctx.globalAlpha = this.alpha * ageAlpha;
    ctx.fillStyle = '#ffffff';

    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 0.5 + Math.random() * 0.5;

    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.globalAlpha = this.alpha * ageAlpha * 1.5;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

export class ParticleText {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} [options]
   * @param {(w:number)=>{text:string|string[], fontSize:number, isMultiLine?:boolean, lineSpacing?:number}} [options.getTextConfig]
   *   Returns the text + layout to render for the current canvas width. Defaults to "NEHAL ALAA".
   * @param {number} [options.interiorFillStride] Sample every Nth interior pixel (in addition to
   *   the edge) so the glyph reads as a filled mass instead of an outline. 0 disables interior fill.
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.mouse = { x: undefined, y: undefined };
    this.isInteracting = false;
    this.interactionTimer = 0;
    this.animationId = null;
    this.running = false;

    this.getTextConfig = options.getTextConfig || defaultTextConfig;
    this.interiorFillStride = options.interiorFillStride ?? 6;

    this._onResize = () => {
      this.resize();
      this.createTextParticles();
    };
    this._onPointerMove = (x, y) => this.updateInteractionState(x, y);

    this.resize();
    this.createTextParticles();
    this.bindEvents();
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    this.canvas.width = rect?.width || window.innerWidth || 1920;
    this.canvas.height = rect?.height || window.innerHeight || 1080;
  }

  createTextParticles() {
    const { textX, textY, fontSize, text, isMultiLine, lineSpacing } = this._getLayout();

    const canvasWidth = this.canvas.width || window.innerWidth || 1920;
    const canvasHeight = this.canvas.height || window.innerHeight || 1080;

    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    tempCanvas.width = canvasWidth;
    tempCanvas.height = canvasHeight;

    if (tempCanvas.width === 0 || tempCanvas.height === 0) return;

    tempCtx.fillStyle = '#ffffff';
    tempCtx.font = `1000 ${fontSize}px Arial`;
    tempCtx.textAlign = 'center';
    tempCtx.textBaseline = 'middle';

    if (isMultiLine && Array.isArray(text)) {
      text.forEach((line, index) => {
        const lineY = textY + (index - (text.length - 1) / 2) * lineSpacing;
        tempCtx.fillText(line, textX, lineY);
      });
    } else {
      const textString = Array.isArray(text) ? text.join(' ') : text;
      tempCtx.fillText(textString, textX, textY);
    }

    const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
    const data = imageData.data;

    this.particles = [];
    const stride = this.interiorFillStride;

    for (let y = 2; y < tempCanvas.height - 2; y += 2) {
      for (let x = 2; x < tempCanvas.width - 2; x += 2) {
        const index = (y * tempCanvas.width + x) * 4;
        const alpha = data[index + 3];
        if (alpha <= 128) continue;

        const isEdge = isEdgePixel(data, x, y, tempCanvas.width, tempCanvas.height);
        // Edges always get a particle (crisp outline); interior pixels are sampled at
        // a lower density (every `stride`) so the glyph reads as a filled mass without
        // multiplying the particle count by the full interior area.
        const isSampledInterior =
          stride > 0 && (x % stride === 0) && (y % stride === 0);

        if (isEdge || isSampledInterior) {
          const offsetX = (Math.random() - 0.5) * 2;
          const offsetY = (Math.random() - 0.5) * 2;
          this.particles.push(new Particle(x + offsetX, y + offsetY));
        }
      }
    }
  }

  _getLayout() {
    const canvasWidth = this.canvas.width || window.innerWidth || 1920;
    const canvasHeight = this.canvas.height || window.innerHeight || 1080;
    const cfg = this.getTextConfig(canvasWidth, canvasHeight);
    const textX = canvasWidth / 2;
    const textY = cfg.textY ?? canvasHeight / 2;
    return {
      textX,
      textY,
      fontSize: cfg.fontSize,
      text: cfg.text,
      isMultiLine: !!cfg.isMultiLine,
      lineSpacing: cfg.lineSpacing || 0,
    };
  }

  updateInteractionState(x, y) {
    this.mouse.x = x;
    this.mouse.y = y;
    this.isInteracting = true;
    this.interactionTimer = 0;
  }

  bindEvents() {
    window.addEventListener('resize', this._onResize);

    this._onMouseMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      this.updateInteractionState(x, y);
    };
    document.addEventListener('mousemove', this._onMouseMove);

    // Touch: update particle attraction from the touch position, but never call
    // preventDefault — the particles don't need exclusive control of the gesture,
    // and blocking it is what broke scrolling on mobile.
    this._onTouchMove = (e) => {
      const touch = e.touches[0];
      if (!touch) return;
      const rect = this.canvas.getBoundingClientRect();
      const isOnCanvas =
        touch.clientX >= rect.left &&
        touch.clientX <= rect.right &&
        touch.clientY >= rect.top &&
        touch.clientY <= rect.bottom;
      if (!isOnCanvas) return;

      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const x = (touch.clientX - rect.left) * scaleX;
      const y = (touch.clientY - rect.top) * scaleY;
      this.updateInteractionState(x, y);
    };
    document.addEventListener('touchstart', this._onTouchMove, { passive: true });
    document.addEventListener('touchmove', this._onTouchMove, { passive: true });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.animate();
  }

  animate() {
    if (!this.running) return;

    if (this.isInteracting) {
      this.interactionTimer++;
      if (this.interactionTimer > 30) {
        this.isInteracting = false;
        this.mouse.x = undefined;
        this.mouse.y = undefined;
      }
    }

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawGlowingText();

    for (let i = 0; i < this.particles.length; i++) {
      const particle = this.particles[i];
      particle.update(this.mouse.x, this.mouse.y, this.isInteracting);

      if (particle.isDead) {
        if (particle.regenerationDelay <= 0) {
          particle.reset();
        } else {
          particle.regenerationDelay--;
          continue;
        }
      }

      if (!particle.isDead || particle.regenerationDelay <= 0) {
        particle.draw(this.ctx);
      }
    }

    this.animationId = requestAnimationFrame(() => this.animate());
  }

  drawGlowingText() {
    const { textX, textY, fontSize, text, isMultiLine, lineSpacing } = this._getLayout();

    this.ctx.save();
    this.ctx.font = `1000 ${fontSize}px Arial`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.shadowColor = '#fff';
    this.ctx.shadowBlur = 120;
    this.ctx.fillStyle = 'rgba(255,255,255,0.01)';

    if (isMultiLine && Array.isArray(text)) {
      text.forEach((line, index) => {
        const lineY = textY + (index - (text.length - 1) / 2) * lineSpacing;
        this.ctx.fillText(line, textX, lineY);
      });
    } else {
      const textString = Array.isArray(text) ? text.join(' ') : text;
      this.ctx.fillText(textString, textX, textY);
    }

    this.ctx.restore();
  }

  stop() {
    this.running = false;
    if (this.animationId) cancelAnimationFrame(this.animationId);
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('touchstart', this._onTouchMove);
    document.removeEventListener('touchmove', this._onTouchMove);
  }
}

function isEdgePixel(data, x, y, width, height) {
  const getAlpha = (px, py) => {
    if (px < 0 || px >= width || py < 0 || py >= height) return 0;
    return data[(py * width + px) * 4 + 3];
  };

  const currentAlpha = getAlpha(x, y);
  if (currentAlpha < 128) return false;

  const neighbors = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0], [1, 0],
    [-1, 1], [0, 1], [1, 1],
    [-2, 0], [2, 0], [0, -2], [0, 2],
  ];

  for (const [dx, dy] of neighbors) {
    if (getAlpha(x + dx, y + dy) < 128) return true;
  }
  return false;
}

function defaultTextConfig(canvasWidth, canvasHeight) {
  const isSmallMobile = canvasWidth <= 400;
  const isMobile = canvasWidth <= 700;
  // Matches the original vertical placement (legacy/js/mainpage.js getTextPosition):
  // the name sits above center so it clears the profile photo underneath it.
  const textY = isMobile ? canvasHeight / 2 - 150 : canvasHeight / 2 - 100;

  if (isSmallMobile) {
    // Matches the original behavior exactly (see legacy/js/mainpage.js): on very
    // narrow screens only " NEHAL" renders. isMultiLine is intentionally inert here
    // because `text` is a plain string, not an array — preserved as-is for Phase 0
    // (zero-regression port); revisit as part of the Phase 1 copy/polish pass.
    return {
      fontSize: Math.min(canvasWidth / 3.5, 120),
      text: ' NEHAL',
      isMultiLine: true,
      lineSpacing: Math.min(canvasWidth / 3.5, 120) * 1.2,
      textY,
    };
  }
  if (isMobile) {
    return { fontSize: Math.min(canvasWidth / 6, 60), text: 'NEHAL ALAA', textY };
  }
  return { fontSize: Math.min(canvasWidth / 8, 120), text: 'NEHAL ALAA', textY };
}
