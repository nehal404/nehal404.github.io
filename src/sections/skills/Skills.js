import './skills.css';
import { TOOLKIT } from '../../data/skills.js';
import { PROJECTS } from '../../data/projects.js';
import { gsap, reducedMotion } from '../../app/scroll.js';

/**
 * Toolkit: tools grouped by what they're for. Picking a tool lights it up and shows
 * the projects it was used in, each with a button that opens that case study
 * (same `agent:open-project` event Halo uses). Content: src/data/skills.js.
 */

const PROJECT = new Map(PROJECTS.map((p) => [p.title, p]));
const pad = (n) => String(n).padStart(2, '0');

export function mount(container) {
  const total = TOOLKIT.groups.reduce((n, g) => n + g.tools.length, 0);

  container.innerHTML = `
    <div class="kit">
      <header class="kit-head">
        <p class="label kit-label"><span>${TOOLKIT.index}</span>${TOOLKIT.label}</p>
        <h2 class="kit-title">${TOOLKIT.title}</h2>
        <p class="label kit-count">(${total})</p>
      </header>
      <div class="kit-grid">
        <ol class="kit-groups">
          ${TOOLKIT.groups
            .map(
              (g, gi) => `
            <li class="kit-group">
              <div class="kit-group-head">
                <span class="label kit-num">${pad(gi + 1)}</span>
                <div>
                  <h3 class="kit-group-name">${g.name}</h3>
                  <p class="kit-group-line">${g.line}</p>
                </div>
              </div>
              <ul class="kit-tools">
                ${g.tools
                  .map((t, ti) => `<li><button type="button" class="kit-tool" data-g="${gi}" data-t="${ti}" aria-pressed="false">${t.name}</button></li>`)
                  .join('')}
              </ul>
            </li>`
            )
            .join('')}
        </ol>
        <aside class="kit-panel" aria-live="polite">
          <div class="kit-panel-inner">
            <p class="label kit-panel-label"><span class="pulse-dot" aria-hidden="true"></span>Used in</p>
            <div class="kit-panel-body">
              <p class="kit-panel-hint">${TOOLKIT.hint}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  `;

  const grid = container.querySelector('.kit-grid');
  const panel = container.querySelector('.kit-panel');
  const body = panel.querySelector('.kit-panel-body');
  const tools = [...container.querySelectorAll('.kit-tool')];
  const narrow = window.matchMedia('(max-width: 899px)');
  let active = null;

  function render(tool) {
    const used = tool.projects.map((t) => PROJECT.get(t)).filter(Boolean);
    body.innerHTML = `
      <h4 class="kit-panel-tool">${tool.name}</h4>
      ${tool.note ? `<p class="kit-panel-note">${tool.note}</p>` : ''}
      <ul class="kit-used">
        ${used
          .map(
            (p) => `
          <li>
            <button type="button" class="kit-used-row" data-open="${p.title}">
              <span class="kit-used-name">${p.title}</span>
              <span class="label kit-used-kind">${p.kind}</span>
              <span class="kit-used-go" aria-hidden="true">↗</span>
            </button>
          </li>`
          )
          .join('')}
      </ul>
      <p class="label kit-panel-foot">${used.length} project${used.length === 1 ? '' : 's'} · open one to see it</p>`;
    if (!reducedMotion) {
      gsap.fromTo(body.children, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.04, ease: 'expo.out' });
    }
  }

  // Phones: the panel sits under the group you picked from. Desktop: a sticky column.
  function placePanel() {
    if (narrow.matches && active) active.closest('.kit-group').after(panel);
    else if (panel.parentElement !== grid) grid.append(panel);
  }

  function select(btn) {
    if (active === btn) return;
    active?.setAttribute('aria-pressed', 'false');
    active = btn;
    btn.setAttribute('aria-pressed', 'true');
    placePanel();
    render(TOOLKIT.groups[btn.dataset.g].tools[btn.dataset.t]);
  }

  // Projects opens the case study and scrolls to it (same event Halo uses).
  function openProject(title) {
    window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title } }));
  }

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.kit-tool');
    if (btn) return select(btn);
    const open = e.target.closest('[data-open]');
    if (open) openProject(open.dataset.open);
  });
  narrow.addEventListener('change', placePanel);

  // Start with the first tool picked on desktop, so the panel is never empty.
  if (!narrow.matches) select(tools[0]);

  // ---- Reveal ----------------------------------------------------------------------
  if (!reducedMotion) {
    const tl = gsap.timeline({
      defaults: { ease: 'expo.out' },
      scrollTrigger: { trigger: container.querySelector('.kit'), start: 'top 70%', once: true },
    });
    tl.from(container.querySelectorAll('.kit-head > *'), { autoAlpha: 0, y: 18, duration: 1.2, stagger: 0.08 })
      .from(container.querySelectorAll('.kit-group-head'), { autoAlpha: 0, y: 20, duration: 1.1, stagger: 0.08 }, 0.2)
      // .kit-tool has CSS transitions on colour only, so tweening its parent <li> is safe.
      .from(tools.map((t) => t.parentElement), { autoAlpha: 0, y: 8, duration: 0.8, stagger: 0.012 }, 0.35)
      .from(panel.querySelector('.kit-panel-inner'), { autoAlpha: 0, y: 20, duration: 1.1 }, 0.4);
  }

  return {
    destroy: () => narrow.removeEventListener('change', placePanel),
  };
}
