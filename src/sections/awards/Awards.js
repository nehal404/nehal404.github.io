import './awards.css';
import { AWARDS, RECOGNITION } from '../../data/awards.js';
import { gsap, ScrollTrigger, reducedMotion } from '../../app/scroll.js';

/**
 * Recognition: awards and stages as a list grouped by year. Each row shows the place,
 * the award and the project; it opens into the story with its photo. On desktop the
 * photo also floats next to the cursor while you browse the rows.
 * Content: src/data/awards.js.
 */

// "1st Place Winner" → "1st"; the strongest place in titles like "1st … & 2nd …".
function placeOf(title) {
  const m = title.match(/\b(1st|2nd|3rd)\b/);
  if (m) return m[1];
  if (/best/i.test(title)) return 'Best';
  if (/fund/i.test(title)) return 'Funded';
  if (/semi/i.test(title)) return 'Semi';
  return 'Stage'; // invited to exhibit, presented to …
}
const isTop = (title) => /\b1st\b|best/i.test(title);
const yearOf = (date) => (date.match(/\d{4}/) || ['—'])[0];

function rowHtml(a, i) {
  const place = placeOf(a.title);
  return `
    <li class="rec-item${isTop(a.title) ? ' is-top' : ''}">
      <button class="rec-row" type="button" id="rec-${i}" aria-expanded="false" aria-controls="rec-panel-${i}" data-preview="${a.image}">
        <span class="rec-place">${place}</span>
        <span class="rec-main">
          <span class="rec-title">${a.title}</span>
          <span class="rec-event">${a.event}</span>
        </span>
        <span class="label rec-date">${a.date.replace(/\s\d{4}$/, '')}</span>
        <span class="label rec-project">${a.project || ''}</span>
        <span class="rec-toggle" aria-hidden="true"></span>
      </button>
      <div class="rec-panel" id="rec-panel-${i}" role="region" aria-labelledby="rec-${i}">
        <div class="rec-panel-inner">
          <figure class="rec-media"><img src="${a.image}" alt="${a.alt}" loading="lazy" decoding="async"></figure>
          <div class="rec-story">
            <p>${a.desc}.</p>
            ${a.value ? `<p class="rec-value">${a.value}</p>` : ''}
            <div class="rec-links">
              ${a.project ? `<button type="button" class="btn btn-ghost" data-open="${a.project}">See ${a.project} <span aria-hidden="true">↑</span></button>` : ''}
              ${a.youtube ? `<a class="btn btn-ghost" href="${a.youtube}" target="_blank" rel="noopener">Watch on YouTube <span aria-hidden="true">↗</span></a>` : ''}
            </div>
          </div>
        </div>
      </div>
    </li>`;
}

export function mount(container) {
  // Group rows by year, newest first (the data is already sorted).
  const years = [];
  AWARDS.forEach((a, i) => {
    const y = yearOf(a.date);
    let g = years.find((x) => x.year === y);
    if (!g) years.push((g = { year: y, rows: [] }));
    g.rows.push(rowHtml(a, i));
  });

  container.innerHTML = `
    <div class="rec">
      <header class="rec-head">
        <p class="label rec-label"><span>${RECOGNITION.index}</span>${RECOGNITION.label}</p>
        <h2 class="rec-heading">${RECOGNITION.title}</h2>
        <dl class="rec-stats">
          ${RECOGNITION.stats
            .map((s) => `<div><dd class="rec-stat" data-value="${s.value}" data-suffix="${s.suffix || ''}">${s.value}${s.suffix || ''}</dd><dt class="label">${s.label}</dt></div>`)
            .join('')}
        </dl>
      </header>
      ${years
        .map(
          (g) => `
        <section class="rec-year" aria-label="${g.year}">
          <h3 class="rec-year-label"><span>${g.year}</span><span class="label">${g.rows.length} ${g.rows.length === 1 ? 'entry' : 'entries'}</span></h3>
          <ol class="rec-list">${g.rows.join('')}</ol>
        </section>`
        )
        .join('')}
      <div class="rec-preview" aria-hidden="true"><img alt=""></div>
    </div>
  `;

  const root = container.querySelector('.rec');
  const rows = [...container.querySelectorAll('.rec-row')];
  container.querySelectorAll('.rec-panel').forEach((p) => { p.inert = true; });

  // ---- Open / close (one at a time) ------------------------------------------------
  function setOpen(row, open) {
    const panel = row.nextElementSibling;
    row.setAttribute('aria-expanded', String(open));
    row.parentElement.classList.toggle('is-open', open);
    panel.inert = !open;
    gsap.killTweensOf(panel);
    if (reducedMotion) {
      gsap.set(panel, { height: open ? 'auto' : 0 });
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      gsap.to(panel, { height: open ? 'auto' : 0, duration: open ? 0.8 : 0.5, ease: open ? 'expo.out' : 'power3.inOut', onComplete: resolve });
      if (open) {
        gsap.fromTo(panel.querySelectorAll('.rec-media, .rec-story > *'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.05, ease: 'expo.out', delay: 0.08 });
      }
    });
  }

  rows.forEach((row) => {
    row.addEventListener('click', async () => {
      hidePreview();
      const opening = row.getAttribute('aria-expanded') !== 'true';
      const others = rows.filter((r) => r !== row && r.getAttribute('aria-expanded') === 'true');
      await Promise.all([...others.map((r) => setOpen(r, false)), setOpen(row, opening)]);
      ScrollTrigger.refresh();
    });
  });

  root.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: open.dataset.open } }));
  });

  // ---- Floating photo (fine pointers only) -----------------------------------------
  const preview = container.querySelector('.rec-preview');
  const previewImg = preview.querySelector('img');
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  let previewOn = false;
  function showPreview(src) {
    if (previewImg.getAttribute('src') !== src) previewImg.src = src;
    if (!previewOn) {
      previewOn = true;
      gsap.to(preview, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'expo.out', overwrite: 'auto' });
    }
  }
  function hidePreview() {
    if (!previewOn) return;
    previewOn = false;
    gsap.to(preview, { autoAlpha: 0, scale: 0.92, duration: 0.35, ease: 'power2.out', overwrite: 'auto' });
  }
  if (finePointer && !reducedMotion) {
    const moveX = gsap.quickTo(preview, 'x', { duration: 0.6, ease: 'expo.out' });
    const moveY = gsap.quickTo(preview, 'y', { duration: 0.6, ease: 'expo.out' });
    gsap.set(preview, { autoAlpha: 0, scale: 0.92, xPercent: -50, yPercent: -50 });
    root.addEventListener('pointermove', (e) => {
      const row = e.target.closest('.rec-row');
      if (!row || row.getAttribute('aria-expanded') === 'true') return hidePreview();
      const box = root.getBoundingClientRect();
      moveX(e.clientX - box.left + 200);
      moveY(e.clientY - box.top);
      showPreview(row.dataset.preview);
    });
    root.addEventListener('pointerleave', hidePreview);
    window.addEventListener('scroll', hidePreview, { passive: true });
  }

  // ---- Reveal ----------------------------------------------------------------------
  if (!reducedMotion) {
    const tl = gsap.timeline({
      defaults: { ease: 'expo.out' },
      scrollTrigger: { trigger: root, start: 'top 70%', once: true },
    });
    tl.from(container.querySelectorAll('.rec-label, .rec-heading'), { autoAlpha: 0, y: 18, duration: 1.2, stagger: 0.08 })
      .from(container.querySelectorAll('.rec-stats > div'), { autoAlpha: 0, y: 16, duration: 1.1, stagger: 0.08 }, 0.25);
    container.querySelectorAll('.rec-stat').forEach((el) => {
      const counter = { v: 0 };
      tl.to(counter, {
        v: Number(el.dataset.value),
        duration: 1.8,
        ease: 'power3.out',
        onUpdate: () => { el.textContent = `${Math.round(counter.v)}${el.dataset.suffix}`; },
      }, 0.3);
    });
    container.querySelectorAll('.rec-year').forEach((year) => {
      // Rows have an opacity transition (hover dimming), so their children fade instead.
      gsap.from(year.querySelectorAll('.rec-year-label, .rec-row > *'), {
        autoAlpha: 0,
        y: 16,
        duration: 1,
        stagger: 0.02,
        ease: 'expo.out',
        scrollTrigger: { trigger: year, start: 'top 80%', once: true },
      });
    });
  }

  return {
    deactivate: hidePreview,
    destroy: () => window.removeEventListener('scroll', hidePreview),
  };
}
