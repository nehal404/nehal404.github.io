import './journey.css';
import { JOURNEY } from '../../data/journey.js';
import { gsap, ScrollTrigger, reducedMotion } from '../../app/scroll.js';

/**
 * Journey: experience + education as one timeline, most recent first.
 * A line of light runs down the timeline as you scroll; each step lights up when the
 * light reaches it. A filter shows all steps, or only work, study or research.
 * Content lives in src/data/journey.js.
 */

const TYPES = { work: 'Work', study: 'Study', research: 'Research' };
const accent = (s) => s.replace(/\*(.+?)\*/g, '<em class="serif-accent">$1</em>');

function itemHtml(it) {
  return `
    <li class="jr-item${it.now ? ' is-now' : ''}" data-type="${it.type}">
      <p class="jr-when label">${it.now ? '<span class="pulse-dot" aria-hidden="true"></span>' : ''}${it.when}</p>
      <span class="jr-node" aria-hidden="true"></span>
      <div class="jr-body">
        <p class="jr-type label">${TYPES[it.type] || it.type}</p>
        <h3 class="jr-role">${it.role}</h3>
        ${it.org ? `<p class="jr-org">${it.org}</p>` : ''}
        ${it.points?.length ? `<ul class="jr-points">${it.points.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}
        ${it.tags?.length ? `<ul class="jr-tags" aria-label="Tools">${it.tags.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
        ${it.link ? `<a class="jr-link label" href="${it.link.href}" target="_blank" rel="noopener">${it.link.label} <span aria-hidden="true">↗</span></a>` : ''}
      </div>
    </li>`;
}

export function mount(container) {
  const counts = Object.fromEntries(Object.keys(TYPES).map((t) => [t, JOURNEY.items.filter((i) => i.type === t).length]));

  container.innerHTML = `
    <div class="journey">
      <header class="jr-head">
        <p class="label jr-label"><span>${JOURNEY.index}</span>${JOURNEY.label}</p>
        <h2 class="jr-title">${accent(JOURNEY.title)}</h2>
        <p class="jr-intro">${JOURNEY.intro}</p>
        <div class="demo-seg jr-filter" role="group" aria-label="Show">
          <button type="button" data-filter="all" aria-pressed="true">All <span>${JOURNEY.items.length}</span></button>
          ${Object.entries(TYPES)
            .filter(([t]) => counts[t])
            .map(([t, l]) => `<button type="button" data-filter="${t}" aria-pressed="false">${l} <span>${counts[t]}</span></button>`)
            .join('')}
        </div>
      </header>
      <div class="jr-track">
        <span class="jr-rail" aria-hidden="true"><span class="jr-beam"></span><span class="jr-tip"></span></span>
        <ol class="jr-list">${JOURNEY.items.map(itemHtml).join('')}</ol>
      </div>
    </div>
  `;

  const items = [...container.querySelectorAll('.jr-item')];
  const beam = container.querySelector('.jr-beam');
  const tip = container.querySelector('.jr-tip');
  const track = container.querySelector('.jr-track');
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const triggers = [];

  // ---- Filter --------------------------------------------------------------------
  const filter = container.querySelector('.jr-filter');
  filter.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    const f = b.dataset.filter;
    filter.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const show = items.filter((it) => f === 'all' || it.dataset.type === f);
    const hide = items.filter((it) => !show.includes(it));
    hide.forEach((it) => { it.hidden = true; });
    show.forEach((it) => { it.hidden = false; });
    if (!reducedMotion) {
      gsap.fromTo(show, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out' });
    }
    ScrollTrigger.refresh();
  });

  // ---- Light ----------------------------------------------------------------------
  if (reducedMotion) {
    items.forEach((it) => it.classList.add('is-lit'));
    gsap.set(beam, { scaleY: 1 });
    tip.remove();
    return {};
  }

  // The beam grows with scroll; a step lights up when the beam's tip passes its node.
  triggers.push(
    ScrollTrigger.create({
      trigger: track,
      start: 'top 65%',
      end: 'bottom 65%',
      scrub: touch ? 0.12 : 0.6,
      animation: gsap.timeline({ defaults: { ease: 'none', duration: 1 } })
        .fromTo(beam, { scaleY: 0 }, { scaleY: 1 }, 0)
        .fromTo(tip, { yPercent: -100 }, { yPercent: 0 }, 0),
    })
  );
  items.forEach((it) => {
    triggers.push(
      ScrollTrigger.create({
        trigger: it.querySelector('.jr-node'),
        start: 'center 65%',
        onEnter: () => it.classList.add('is-lit'),
        onLeaveBack: () => it.classList.remove('is-lit'),
      })
    );
  });

  // Header and steps rise in once.
  const tl = gsap.timeline({
    defaults: { ease: 'expo.out' },
    scrollTrigger: { trigger: container.querySelector('.journey'), start: 'top 70%', once: true },
  });
  tl.from(container.querySelectorAll('.jr-head > *'), { autoAlpha: 0, y: 18, duration: 1.2, stagger: 0.08 });
  // .jr-body has a CSS opacity transition (its lit state), and GSAP must not tween a
  // property that also transitions in CSS, so its children fade instead.
  items.forEach((it) => {
    gsap.from(it.querySelectorAll('.jr-when, .jr-body > *'), {
      autoAlpha: 0,
      y: 24,
      duration: 1.1,
      stagger: 0.05,
      ease: 'expo.out',
      scrollTrigger: { trigger: it, start: 'top 85%', once: true },
    });
  });

  return {
    destroy: () => triggers.forEach((t) => t.kill()),
  };
}
