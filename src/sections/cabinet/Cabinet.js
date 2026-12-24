import './cabinet.css';
import { INTRO, ROWS } from '../../features/cabinet/content.js';
import { AWARDS } from '../../data/awards.js';
import { PROTOTYPES } from '../../data/projects.js';
import { ScrollTrigger, scrollToElement } from '../../app/scroll.js';

/**
 * The cabinet: her prototypes, on shelves you scroll down. Pick one up and it runs.
 * The words are in src/features/cabinet/content.js, the 3D in cabinet.js next to it (loaded
 * only when the visitor gets near), the models and photos in public/cabinet.
 * Under it, every award and stage as one closed list.
 */

const yearOf = (a) => a.date.match(/\d{4}/)[0];

function awardsHtml() {
  const years = [...new Set(AWARDS.map(yearOf))];
  return `
    <details class="cab-awards">
      <summary><span class="label">All awards and stages (${AWARDS.length})</span><i aria-hidden="true"></i></summary>
      ${years
        .map(
          (y) => `
        <h3 class="label">${y}</h3>
        <ul>${AWARDS.filter((a) => yearOf(a) === y)
          .map(
            (a) => `<li><b>${a.title}</b><span>${a.event}${a.value ? ` · ${a.value}` : ''}</span><span class="label">${a.project}</span></li>`,
          )
          .join('')}</ul>`,
        )
        .join('')}
    </details>`;
}

/** The same stories as plain text, for a browser that can't draw 3D. */
const plainHtml = () =>
  ROWS.map(
    (r) => `<h3>${r.title}</h3><p>${r.line}</p><ul>${r.devices
      .filter((d) => d.role)
      .map((d) => `<li><b>${d.name}</b> ${d.text} ${d.role}</li>`)
      .join('')}</ul>`,
  ).join('');

export function mount(container) {
  container.innerHTML = `
    <header class="cab-intro">
      <p class="label"><span>${INTRO.index}</span>${INTRO.label}</p>
      <h2>${INTRO.title}</h2>
      <p>${INTRO.text}</p>
      <p class="cab-thanks">${INTRO.thanks}</p>
    </header>
    <div class="cab-page" data-cabinet-page style="height: ${ROWS.length * 130}svh">
      <div class="shelf" role="group" aria-label="A cabinet of prototypes"></div>
    </div>
    ${awardsHtml()}
  `;
  const page = container.querySelector('.cab-page');
  const root = container.querySelector('.shelf');
  const awards = container.querySelector('.cab-awards');
  awards.addEventListener('toggle', () => ScrollTrigger.refresh()); // the page below has moved

  let cabinet = null; // a promise, once asked for
  const load = () =>
    (cabinet ??= import('../../features/cabinet/cabinet.js')
      .then(({ createCabinet }) => createCabinet(root, { cine: window.__cine }))
      .then((c) => {
        window.dispatchEvent(new CustomEvent('cabinet:ready', { detail: c })); // Halo's hints start here
        return c;
      })
      .catch((err) => {
        console.error('The cabinet could not open', err);
        page.style.height = 'auto';
        root.className = 'cab-plain';
        root.innerHTML = plainHtml();
        ScrollTrigger.refresh();
        return null;
      }));
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      load();
    },
    { rootMargin: '1400px' },
  );
  io.observe(root);

  // Once the page has settled, fetch the cabinet quietly, so it is there even after a fast scroll.
  // (public/cabinet/models/files.json lists the models, first shelf first.)
  const early = async () => {
    const net = navigator.connection;
    if (net?.saveData || /2g/.test(net?.effectiveType ?? '')) return;
    import('../../features/cabinet/cabinet.js').catch(() => {});
    const list = await fetch('/cabinet/models/files.json').then((r) => r.json()).catch(() => []);
    const next = async () => {
      while (list.length) await fetch(`/cabinet/models/${list.shift()}`, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {});
    };
    for (let i = 0; i < 4; i++) next();
  };
  const settled = () => setTimeout(early, 1200);
  if (document.readyState === 'complete') settled();
  else window.addEventListener('load', settled, { once: true });

  // Skills, Halo and the tour open a prototype by its title; Projects handles its own.
  const onOpen = async (e) => {
    const want = String(e.detail?.title || '').toLowerCase();
    // by title, or straight by its id in the cabinet (Halo's tour)
    const device = e.detail?.device || PROTOTYPES.find((x) => x.title.toLowerCase() === want)?.device;
    if (!device) return;
    const c = await load();
    if (c) c.show(device);
    else scrollToElement(root, { offset: -80 });
  };
  const onAwards = () => {
    awards.open = true;
    // its toggle event measures the page again; scroll after that, or the scroll is cut short
    setTimeout(() => scrollToElement(awards, { offset: -110 }), 120);
  };
  window.addEventListener('agent:open-project', onOpen);
  window.addEventListener('agent:open-awards', onAwards);

  return {
    destroy: () => {
      io.disconnect();
      window.removeEventListener('agent:open-project', onOpen);
      window.removeEventListener('agent:open-awards', onAwards);
      cabinet?.then((c) => c?.destroy());
    },
  };
}
