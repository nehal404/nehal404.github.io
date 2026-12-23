import './skills.css';
import { TOOLKIT } from '../../data/skills.js';
import { PROJECTS, PROTOTYPES } from '../../data/projects.js';
import { gsap, reducedMotion } from '../../app/scroll.js';

/**
 * Toolkit, drawn as a lake: every tool is a point of light floating on dark water,
 * grouped by what it's for and sized by how many projects used it. Moving across the
 * water sends ripples; picking a tool draws light to the tools it was used alongside
 * and lists those projects in the "Used in" panel (each opens its case study).
 *
 * The points are real <button>s (keyboard and screen readers work as for any list);
 * one canvas behind them draws the glow, the ripples and the connecting light.
 * Content: src/data/skills.js.
 */

const PROJECT = new Map([...PROJECTS, ...PROTOTYPES].map((p) => [p.title, p]));
const pad = (n) => String(n).padStart(2, '0');

// Deterministic jitter, so the layout is the same on every visit.
const jitter = (i, k) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x) - 0.5;
};

export function mount(container) {
  // Flatten tools, remembering their group, and work out which tools share projects.
  const nodes = [];
  TOOLKIT.groups.forEach((g, gi) => g.tools.forEach((t) => nodes.push({ ...t, g: gi, i: nodes.length })));
  nodes.forEach((n) => {
    n.size = 3.2 + Math.min(n.projects.length, 7) * 1.05;
    n.links = nodes.filter((m) => m !== n && m.projects.some((p) => n.projects.includes(p))).map((m) => m.i);
  });

  container.innerHTML = `
    <div class="kit">
      <header class="kit-head">
        <p class="label kit-label"><span>${TOOLKIT.index}</span>${TOOLKIT.label}</p>
        <h2 class="kit-title">${TOOLKIT.title}</h2>
        <p class="label kit-count">(${nodes.length})</p>
      </header>
      <div class="kit-grid">
        <div class="lake">
          <canvas class="lake-canvas" aria-hidden="true"></canvas>
          <div class="lake-groups">
            ${TOOLKIT.groups
              .map(
                (g, gi) => `
              <section class="lake-group" aria-labelledby="lake-g${gi}">
                <header class="lake-group-head">
                  <span class="label">${pad(gi + 1)}</span>
                  <div>
                    <h3 id="lake-g${gi}" class="lake-group-name">${g.name}</h3>
                    <p class="lake-group-line">${g.line}</p>
                  </div>
                </header>
                <div class="lake-pond" role="group" aria-label="${g.name}">
                  ${nodes
                    .filter((n) => n.g === gi)
                    .map((n) => `<button type="button" class="lake-node" data-i="${n.i}" aria-pressed="false"><span class="lake-spot" aria-hidden="true"></span><span class="lake-name">${n.name}</span></button>`)
                    .join('')}
                </div>
              </section>`
              )
              .join('')}
          </div>
        </div>
        <aside class="kit-panel" aria-live="polite">
          <div class="kit-panel-inner">
            <p class="label kit-panel-label"><span class="pulse-dot" aria-hidden="true"></span>Used in</p>
            <div class="kit-panel-body"><p class="kit-panel-hint">${TOOLKIT.hint}</p></div>
          </div>
        </aside>
      </div>
    </div>
  `;

  const lake = container.querySelector('.lake');
  const canvas = lake.querySelector('.lake-canvas');
  const ctx = canvas.getContext('2d');
  const grid = container.querySelector('.kit-grid');
  const panel = container.querySelector('.kit-panel');
  const body = panel.querySelector('.kit-panel-body');
  const buttons = [...lake.querySelectorAll('.lake-node')];
  const narrow = window.matchMedia('(max-width: 899px)');
  nodes.forEach((n) => { n.el = buttons[n.i]; n.dx = 0; n.dy = 0; n.vx = 0; n.vy = 0; n.glow = 0.55; });

  let selected = -1;
  let hovered = -1;
  let W = 0;
  let H = 0;
  let dpr = 1;

  // ---- Layout: each pond lays its tools out in loose, staggered rows --------------
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = lake.getBoundingClientRect();
    W = box.width;
    H = box.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    lake.querySelectorAll('.lake-pond').forEach((pond) => {
      const own = nodes.filter((n) => pond.contains(n.el));
      const pw = pond.clientWidth;
      const cols = pw > 300 ? 3 : 2;
      const cellW = pw / cols;
      const cellH = narrow.matches ? 66 : 72;
      const rows = Math.ceil(own.length / cols);
      pond.style.height = `${rows * cellH + 8}px`;
      own.forEach((n, k) => {
        const r = Math.floor(k / cols);
        const c = k % cols;
        // Stagger alternate rows a little, plus a small fixed jitter: lilies, not a table.
        const x = (c + 0.5) * cellW + (r % 2 ? cellW * 0.1 : -cellW * 0.06) + jitter(n.i, 1) * cellW * 0.12;
        const y = r * cellH + 22 + jitter(n.i, 2) * 10;
        n.el.style.left = `${x}px`;
        n.el.style.top = `${y}px`;
        n.el.style.setProperty('--cell', `${cellW - 6}px`);
      });
    });
    // Node centres in lake coordinates (after the ponds have their final height).
    nodes.forEach((n) => {
      const pr = n.el.parentElement.getBoundingClientRect();
      n.x = pr.left - box.left + parseFloat(n.el.style.left);
      n.y = pr.top - box.top + parseFloat(n.el.style.top);
    });
    const after = lake.getBoundingClientRect();
    if (Math.abs(after.height - H) > 1) {
      // Pond heights changed the lake's height: size the canvas again.
      H = after.height;
      canvas.height = Math.round(H * dpr);
      canvas.style.height = `${H}px`;
    }
    if (reducedMotion) draw(performance.now());
  }

  // ---- Water: ripples from the pointer, and the odd raindrop ------------------------
  const ripples = [];
  const pointer = { x: -1e4, y: -1e4, inside: false, lastRipple: 0 };
  function ripple(x, y, strength = 1) {
    if (reducedMotion) return;
    ripples.push({ x, y, r: 2, max: 70 + strength * 130, a: 0.22 * strength });
    if (ripples.length > 28) ripples.shift();
  }

  lake.addEventListener('pointermove', (e) => {
    const b = lake.getBoundingClientRect();
    pointer.x = e.clientX - b.left;
    pointer.y = e.clientY - b.top;
    pointer.inside = true;
    const now = performance.now();
    if (now - pointer.lastRipple > 110) {
      pointer.lastRipple = now;
      ripple(pointer.x, pointer.y, 0.45);
    }
  }, { passive: true });
  lake.addEventListener('pointerleave', () => {
    pointer.inside = false;
    pointer.x = pointer.y = -1e4;
    setHover(-1);
  });
  lake.addEventListener('pointerdown', (e) => {
    const b = lake.getBoundingClientRect();
    ripple(e.clientX - b.left, e.clientY - b.top, 0.8);
  }, { passive: true });

  // ---- Selection --------------------------------------------------------------------
  function setHover(i) {
    hovered = i;
    if (reducedMotion) draw(performance.now());
  }
  buttons.forEach((b) => {
    b.addEventListener('pointerenter', () => setHover(+b.dataset.i));
    b.addEventListener('pointerleave', () => setHover(-1));
    b.addEventListener('focus', () => setHover(+b.dataset.i));
    b.addEventListener('blur', () => setHover(-1));
    b.addEventListener('click', () => select(+b.dataset.i));
  });

  function render(tool) {
    const used = tool.projects.map((t) => PROJECT.get(t)).filter(Boolean);
    body.innerHTML = `
      <h4 class="kit-panel-tool">${tool.name}</h4>
      ${tool.note ? `<p class="kit-panel-note">${tool.note}</p>` : ''}
      <ul class="kit-used">
        ${used
          .map(
            (p) => `
          <li><button type="button" class="kit-used-row" data-open="${p.title}">
            <span class="kit-used-name">${p.title}</span>
            <span class="label kit-used-kind">${p.kind}</span>
            <span class="kit-used-go" aria-hidden="true">↗</span>
          </button></li>`
          )
          .join('')}
      </ul>
      <p class="label kit-panel-foot">${used.length} project${used.length === 1 ? '' : 's'} · ${tool.links.length} tools used alongside</p>`;
    if (!reducedMotion) {
      gsap.fromTo(body.children, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.04, ease: 'expo.out' });
    }
  }

  // Phones: the panel sits under the group you picked from. Desktop: a sticky column.
  function placePanel() {
    const target = narrow.matches && selected >= 0 ? nodes[selected].el.closest('.lake-group') : null;
    if (target && target.nextElementSibling !== panel) target.after(panel);
    else if (!target && panel.parentElement !== grid) grid.append(panel);
  }

  function select(i) {
    if (selected === i) return;
    if (selected >= 0) nodes[selected].el.setAttribute('aria-pressed', 'false');
    selected = i;
    const n = nodes[i];
    n.el.setAttribute('aria-pressed', 'true');
    placePanel();
    render(n);
    ripple(n.x + n.dx, n.y + n.dy, 1.2);
    if (reducedMotion) draw(performance.now());
  }

  // Projects opens the case study, or the cabinet picks the prototype up (same event Halo uses).
  panel.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: open.dataset.open } }));
  });

  // ---- Drawing ----------------------------------------------------------------------
  const sprite = (() => {
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const g = s.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return s;
  })();

  function curve(a, b, t) {
    // A gentle arc between two points (control point lifted off the midline).
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - Math.min(80, Math.hypot(b.x - a.x, b.y - a.y) * 0.18);
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y, mx, my };
  }

  let lastT = performance.now();
  let rainAt = 0;
  function step(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (now > rainAt) {
      rainAt = now + 1400 + Math.random() * 1800;
      ripple(Math.random() * W, Math.random() * H, 0.25);
    }
    for (const r of ripples) {
      r.r += dt * 95;
      r.a *= 1 - dt * 1.1;
    }
    while (ripples.length && (ripples[0].r > ripples[0].max || ripples[0].a < 0.01)) ripples.shift();

    const focus = hovered >= 0 ? hovered : selected;
    const linked = focus >= 0 ? new Set(nodes[focus].links) : null;
    for (const n of nodes) {
      // Bob on the water; drift away from a passing pointer, but keep still under it.
      const bobX = Math.sin(now / 1900 + n.i * 1.7) * 2.2;
      const bobY = Math.cos(now / 2300 + n.i * 2.3) * 2.6;
      let fx = 0;
      let fy = 0;
      if (pointer.inside) {
        const ddx = n.x - pointer.x;
        const ddy = n.y - pointer.y;
        const d = Math.hypot(ddx, ddy);
        if (d > 30 && d < 120) {
          const f = (1 - (d - 30) / 90) * 9;
          fx = (ddx / d) * f;
          fy = (ddy / d) * f;
        }
      }
      n.vx += ((bobX + fx - n.dx) * 9 - n.vx * 5) * dt;
      n.vy += ((bobY + fy - n.dy) * 9 - n.vy * 5) * dt;
      n.dx += n.vx * dt * 6;
      n.dy += n.vy * dt * 6;
      const target = focus < 0 ? 0.55 : n.i === focus || n.i === selected ? 1 : linked.has(n.i) ? 0.85 : 0.3;
      n.glow += (target - n.glow) * Math.min(1, dt * 6);
      n.el.style.transform = `translate(calc(-50% + ${n.dx.toFixed(2)}px), calc(-10px + ${n.dy.toFixed(2)}px))`;
      n.el.style.setProperty('--glow', n.glow.toFixed(3));
    }
    draw(now);
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Ripples
    ctx.lineWidth = 1;
    for (const r of ripples) {
      ctx.strokeStyle = `rgba(255,255,255,${r.a * (1 - r.r / r.max)})`;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.42, 0, 0, Math.PI * 2); // flattened: seen across water
      ctx.stroke();
    }

    // Light between the focused tool and the tools used alongside it
    const focus = hovered >= 0 ? hovered : selected;
    if (focus >= 0) {
      const a = nodes[focus];
      const A = { x: a.x + a.dx, y: a.y + a.dy };
      for (const j of a.links) {
        const b = nodes[j];
        const B = { x: b.x + b.dx, y: b.y + b.dy };
        const { mx, my } = curve(A, B, 0);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.quadraticCurveTo(mx, my, B.x, B.y);
        ctx.stroke();
        if (!reducedMotion) {
          // A spark travelling from the tool to each partner.
          const t = ((now / 1600 + j * 0.137) % 1 + 1) % 1;
          const p = curve(A, B, t);
          ctx.globalAlpha = 0.9 * Math.sin(t * Math.PI);
          ctx.drawImage(sprite, p.x - 7, p.y - 7, 14, 14);
          ctx.globalAlpha = 1;
        }
      }
    }

    // The lights themselves
    for (const n of nodes) {
      const x = n.x + n.dx;
      const y = n.y + n.dy;
      const s = n.size * (3.4 + n.glow * 2.2);
      ctx.globalAlpha = Math.min(1, n.glow);
      ctx.drawImage(sprite, x - s / 2, y - s / 2, s, s);
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255,255,255,${0.5 + n.glow * 0.5})`;
      ctx.beginPath();
      ctx.arc(x, y, n.size * 0.42, 0, Math.PI * 2);
      ctx.fill();
      // A faint reflection under each light.
      ctx.fillStyle = `rgba(255,255,255,${0.06 * n.glow})`;
      ctx.beginPath();
      ctx.ellipse(x, y + n.size + 5, n.size * 1.4, n.size * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- Loop (only while the section is on screen) -----------------------------------
  let raf = 0;
  let running = false;
  const loop = (t) => {
    step(t);
    raf = requestAnimationFrame(loop);
  };
  function activate() {
    if (running || reducedMotion) return;
    running = true;
    lastT = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function deactivate() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const ro = new ResizeObserver(() => layout());
  ro.observe(lake);
  narrow.addEventListener('change', placePanel);
  layout();
  // Start with one tool picked on desktop, so the panel is never empty. (Not Python: it
  // links to almost everything, which is a wall of lines rather than a picture.)
  if (!narrow.matches) select((nodes.find((n) => n.name === TOOLKIT.start) || nodes[0]).i);
  if (reducedMotion) nodes.forEach((n) => n.el.style.setProperty('--glow', '0.7'));

  // ---- Reveal ----------------------------------------------------------------------
  if (!reducedMotion) {
    const tl = gsap.timeline({
      defaults: { ease: 'expo.out' },
      scrollTrigger: { trigger: container.querySelector('.kit'), start: 'top 70%', once: true },
    });
    tl.from(container.querySelectorAll('.kit-head > *'), { autoAlpha: 0, y: 18, duration: 1.2, stagger: 0.08 })
      .from(container.querySelectorAll('.lake-group-head'), { autoAlpha: 0, y: 20, duration: 1.1, stagger: 0.08 }, 0.2)
      .from(canvas, { autoAlpha: 0, duration: 1.6, ease: 'power2.out' }, 0.3)
      .from(lake.querySelectorAll('.lake-name'), { autoAlpha: 0, duration: 1, stagger: 0.015 }, 0.45)
      .from(panel.querySelector('.kit-panel-inner'), { autoAlpha: 0, y: 20, duration: 1.1 }, 0.4);
  }

  return {
    activate,
    deactivate,
    destroy: () => {
      deactivate();
      ro.disconnect();
      narrow.removeEventListener('change', placePanel);
    },
  };
}
