import './projects.css';
import { PROJECTS } from '../../data/projects.js';
import { gsap, ScrollTrigger, reducedMotion, scrollToElement } from '../../app/scroll.js';
import '../../demos/demos.css';

// Each project can have a small interactive demo (src/demos/<id>.js). They are loaded
// only when their case study opens, and torn down when it closes.
const DEMO_MODULES = import.meta.glob('../../demos/*.js');
const demoLoader = (id) => DEMO_MODULES[`../../demos/${id}.js`];

/**
 * Selected work: an index of projects. Each row opens into a short case study
 * (problem, what I built, results, stack, links). On desktop, hovering a closed row
 * shows its picture floating next to the cursor.
 */

const pad = (n) => String(n).padStart(2, '0');

function caseHtml(p, i) {
  const media = p.media
    ? `<figure class="case-media"><img src="${p.media.image}" alt="${p.media.alt}" loading="lazy" decoding="async"></figure>`
    : '';
  const links = [
    ...(p.video ? [`<a class="btn btn-primary" href="${p.video}" data-video="${p.video}">Watch video</a>`] : []),
    ...(p.links || []).map(
      (l) =>
        l.href.startsWith('#')
          ? `<a class="btn btn-ghost" href="${l.href}">${l.label} <span aria-hidden="true">↓</span></a>`
          : `<a class="btn btn-ghost" href="${l.href}" target="_blank" rel="noopener">${l.label} <span aria-hidden="true">↗</span></a>`
    ),
  ].join('');

  return `
    <div class="work-case" id="case-${i}" role="region" aria-labelledby="row-${i}">
      <div class="case-inner${media ? '' : ' no-media'}">
        ${media}
        <div class="case-body">
          <p class="case-summary">${p.summary}</p>
          ${p.note ? `<p class="case-note label">${p.note}</p>` : ''}
          <div class="case-block">
            <h4 class="label">${p.problemLabel || 'Problem'}</h4>
            <p>${p.problem}</p>
          </div>
          <div class="case-block">
            <h4 class="label">${p.builtLabel || 'What I built'}</h4>
            <ul>${p.built.map((b) => `<li>${b}</li>`).join('')}</ul>
          </div>
          ${p.results?.length ? `<dl class="case-results">
            ${p.results.map((r) => `<div><dt class="label">${r.label}</dt><dd>${r.value}</dd></div>`).join('')}
          </dl>` : ''}
          <ul class="case-stack" aria-label="Tools">${p.stack.map((s) => `<li>${s}</li>`).join('')}</ul>
          ${links ? `<div class="case-links">${links}</div>` : ''}
        </div>
        ${p.demo && demoLoader(p.demo.id) ? `
        <section class="case-demo" aria-label="Interactive demo: ${p.demo.title}">
          <header class="case-demo-head">
            <p class="label"><span class="pulse-dot"></span>Try it</p>
            <h4 class="case-demo-title">${p.demo.title}</h4>
            ${p.demo.note ? `<p class="case-demo-note label">${p.demo.note}</p>` : ''}
          </header>
          <div class="demo-stage" data-demo="${p.demo.id}"></div>
        </section>` : ''}
      </div>
    </div>`;
}

function rowHtml(p, i) {
  return `
    <li class="work-item">
      <button class="work-row" id="row-${i}" type="button" aria-expanded="false" aria-controls="case-${i}"
              ${p.media ? `data-preview="${p.media.image}"` : ''}>
        <span class="work-num label">${pad(i + 1)}</span>
        <span class="work-name">${p.title}</span>
        <span class="work-kind label">${p.kind}</span>
        <span class="work-toggle" aria-hidden="true"></span>
      </button>
      ${caseHtml(p, i)}
    </li>`;
}

const afterLoad = (fn) => (document.readyState === 'complete' ? setTimeout(fn, 400) : window.addEventListener('load', () => setTimeout(fn, 400), { once: true }));

export function mount(container) {
  container.innerHTML = `
    <div class="work">
      <header class="work-head">
        <p class="label work-label"><span>03</span>Selected work</p>
        <h2 class="work-title">Things I’ve built, <em class="serif-accent">end to end</em>.</h2>
        <p class="label work-count">(${pad(PROJECTS.length)})</p>
      </header>
      <ol class="work-list">${PROJECTS.map(rowHtml).join('')}</ol>
      <div class="work-preview" aria-hidden="true"><img alt=""></div>
    </div>
    <div class="video-modal" aria-hidden="true" role="dialog" aria-label="Project video">
      <div class="video-backdrop" data-close></div>
      <div class="video-container">
        <button class="video-close" type="button" aria-label="Close video" data-close>Close</button>
        <video class="project-video" controls playsinline preload="none"></video>
      </div>
    </div>
  `;

  const list = container.querySelector('.work-list');
  const rows = [...container.querySelectorAll('.work-row')];
  container.querySelectorAll('.work-case').forEach((p) => { p.inert = true; });

  // ---- Demos ---------------------------------------------------------------------
  const mountedDemos = new Map(); // stage element -> { destroy }

  async function mountDemo(panel) {
    const stage = panel.querySelector('.demo-stage');
    if (!stage || mountedDemos.has(stage)) return;
    mountedDemos.set(stage, null); // reserve: a second click while loading is a no-op
    try {
      const mod = await demoLoader(stage.dataset.demo)();
      if (!mountedDemos.has(stage)) return; // closed while loading
      mountedDemos.set(stage, mod.mount(stage, { reducedMotion }) || null);
    } catch (err) {
      console.error('Demo failed to load', err);
      stage.innerHTML = '<p class="demo-error label">This demo could not load.</p>';
    }
  }

  function unmountDemo(panel) {
    const stage = panel.querySelector('.demo-stage');
    if (!stage || !mountedDemos.has(stage)) return;
    mountedDemos.get(stage)?.destroy?.();
    mountedDemos.delete(stage);
    stage.replaceChildren();
  }

  // ---- Case studies: one open at a time ------------------------------------------
  const setOpen = async (row, open, { instant = false } = {}) => {
    const panel = row.nextElementSibling;
    // Mount the demo before measuring, so the panel opens to its full height.
    if (open) await mountDemo(panel);
    row.setAttribute('aria-expanded', String(open));
    panel.inert = !open; // closed case studies: no tabbing into hidden links
    row.parentElement.classList.toggle('is-open', open);
    gsap.killTweensOf(panel);
    if (instant || reducedMotion) {
      gsap.set(panel, { height: open ? 'auto' : 0 });
      if (!open) unmountDemo(panel);
      return;
    }
    return new Promise((resolve) => {
      gsap.to(panel, {
        height: open ? 'auto' : 0,
        duration: open ? 0.9 : 0.6,
        ease: open ? 'expo.out' : 'power3.inOut',
        onComplete: () => {
          if (!open) unmountDemo(panel);
          resolve();
        },
      });
      if (open) {
        gsap.fromTo(
          panel.querySelectorAll('.case-media, .case-body > *, .case-demo'),
          { autoAlpha: 0, y: 16 },
          { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.05, ease: 'expo.out', delay: 0.1 }
        );
      }
    });
  };

  rows.forEach((row) => {
    row.addEventListener('click', async () => {
      const opening = row.getAttribute('aria-expanded') !== 'true';
      hidePreview();
      const others = rows.filter((r) => r !== row && r.getAttribute('aria-expanded') === 'true');
      await Promise.all([...others.map((r) => setOpen(r, false)), setOpen(row, opening)]);
      ScrollTrigger.refresh();
      if (opening) {
        const top = row.getBoundingClientRect().top;
        if (top < 60 || top > window.innerHeight * 0.4) scrollToElement(row, { offset: -96 });
      }
    });
  });

  // ---- Hover preview (fine pointers only) ----------------------------------------
  const preview = container.querySelector('.work-preview');
  const previewImg = preview.querySelector('img');
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const moveX = gsap.quickTo(preview, 'x', { duration: 0.6, ease: 'expo.out' });
  const moveY = gsap.quickTo(preview, 'y', { duration: 0.6, ease: 'expo.out' });
  let previewOn = false;

  // overwrite: show and hide must cancel each other, or a slower show tween still
  // running wins over a hide and the preview gets stuck on screen.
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
    gsap.set(preview, { autoAlpha: 0, scale: 0.92, xPercent: -50, yPercent: -50 });
    list.addEventListener('pointermove', (e) => {
      const row = e.target.closest('.work-row');
      if (!row || !row.dataset.preview || row.getAttribute('aria-expanded') === 'true') {
        hidePreview();
        return;
      }
      const box = container.querySelector('.work').getBoundingClientRect();
      moveX(e.clientX - box.left + 180);
      moveY(e.clientY - box.top);
      showPreview(row.dataset.preview);
    });
    list.addEventListener('pointerleave', hidePreview);
    // Wheel scrolling moves the rows without a pointermove, so the preview would be
    // left floating over the wrong row.
    window.addEventListener('scroll', hidePreview, { passive: true });
  }

  // ---- Reveal ----------------------------------------------------------------------
  if (!reducedMotion) {
    const tl = gsap.timeline({
      defaults: { ease: 'expo.out' },
      scrollTrigger: { trigger: container.querySelector('.work'), start: 'top 70%', once: true },
    });
    tl.from(container.querySelectorAll('.work-head > *'), { autoAlpha: 0, y: 18, duration: 1.2, stagger: 0.08 })
      .from(container.querySelectorAll('.work-item'), { '--draw': 0, duration: 1.4, stagger: 0.06 }, 0.2)
      // GSAP must not tween a property that also has a CSS transition on the same
      // element (they fight and the tween sticks): the row has an opacity transition
      // (hover dimming) and the name a transform one (hover nudge). So the row moves,
      // and its children fade.
      .from(rows, { y: 20, duration: 1.1, stagger: 0.06 }, 0.3)
      .from(rows.map((r) => [...r.children]), { opacity: 0, duration: 1.1, stagger: 0.06 }, 0.3);
  }

  // ---- Video player ----------------------------------------------------------------
  const modal = container.querySelector('.video-modal');
  const videoEl = container.querySelector('.project-video');

  function openModal(src) {
    videoEl.src = src;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    videoEl.play()?.catch(() => {});
  }
  function closeModal() {
    if (!modal.classList.contains('open')) return;
    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.load();
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-video]');
    if (!btn) return;
    e.preventDefault();
    openModal(btn.dataset.video);
  });
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeModal();
  });
  const onEscape = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onEscape);

  // The agent (Chatbot section) can open a case study: dispatch
  // new CustomEvent('agent:open-project', { detail: { title } }).
  // An optional detail.tab picks a tab inside the case study's demo (e.g. 'interview').
  const onAgentOpen = async (e) => {
    const want = String(e.detail?.title || '').toLowerCase();
    const row = rows.find((r) => r.querySelector('.work-name')?.textContent.trim().toLowerCase() === want);
    if (!row) return;
    const tab = e.detail?.tab;
    const pickTab = () => {
      const stage = row.nextElementSibling.querySelector('.demo-stage');
      if (tab && stage) mountedDemos.get(stage)?.select?.(tab);
    };
    if (row.getAttribute('aria-expanded') === 'true') {
      pickTab();
      const demo = tab && row.nextElementSibling.querySelector('.case-demo');
      scrollToElement(demo || row, { offset: -96 });
      return;
    }
    if (tab) {
      // open it here (not row.click) so we can pick the tab and land on the demo
      const others = rows.filter((r) => r !== row && r.getAttribute('aria-expanded') === 'true');
      await Promise.all([...others.map((r) => setOpen(r, false)), setOpen(row, true)]);
      ScrollTrigger.refresh();
      pickTab();
      scrollToElement(row.nextElementSibling.querySelector('.case-demo') || row, { offset: -96 });
    } else row.click();
  };
  window.addEventListener('agent:open-project', onAgentOpen);

  // "#interview" (links, Halo's menu, old shared URLs): the mock interview now lives in the
  // recruitment case study.
  const openInterview = () => {
    const go = () => window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: 'AI Recruitment Automation', tab: 'interview' } }));
    if (window.portfolioApp?.currentSection === 'projects') go();
    else if (window.portfolioApp?.scrollToSection) window.portfolioApp.scrollToSection('projects', go);
    else go();
  };
  const onInterviewLink = (e) => {
    const a = e.target.closest('a[href="#interview"]');
    if (!a) return;
    e.preventDefault();
    openInterview();
  };
  const onHash = () => location.hash === '#interview' && openInterview();
  document.addEventListener('click', onInterviewLink);
  window.addEventListener('hashchange', onHash);
  // after the page has loaded: the browser restores the old scroll position on load
  if (location.hash === '#interview') afterLoad(openInterview);

  return {
    deactivate: () => {
      closeModal();
      hidePreview();
    },
    destroy: () => {
      mountedDemos.forEach((d) => d?.destroy?.());
      mountedDemos.clear();
      document.removeEventListener('keydown', onEscape);
      window.removeEventListener('scroll', hidePreview);
      window.removeEventListener('agent:open-project', onAgentOpen);
      document.removeEventListener('click', onInterviewLink);
      window.removeEventListener('hashchange', onHash);
    },
  };
}
