// The Saudi German Health recruitment platform, two ways to try it:
//  - Score candidates: the explainable matching formula on fictional resumes (./recruitment.js)
//  - Get interviewed: upload a CV (or a sample), see matched roles, then a mock interview with
//    Halo (src/features/interview, loaded the first time the tab opens).
// The returned controller's select('interview') is used by "#interview" links and Halo.

import { mount as mountRanking } from './recruitment.js';
import { CHATBOT } from '../data/site.js';

export function mount(root, opts = {}) {
  root.innerHTML = `
    <div class="hiring">
      <div class="demo-seg hiring-tabs" role="tablist" aria-label="Try the platform">
        <button type="button" role="tab" data-tab="rank" aria-selected="true" aria-pressed="true">Score candidates</button>
        <button type="button" role="tab" data-tab="interview" aria-selected="false" aria-pressed="false">Get interviewed</button>
      </div>
      <div class="hiring-pane" data-pane="rank" role="tabpanel"></div>
      <div class="hiring-pane" data-pane="interview" role="tabpanel" hidden></div>
    </div>
  `;
  const rank = mountRanking(root.querySelector('[data-pane="rank"]'), opts);
  const ivPane = root.querySelector('[data-pane="interview"]');
  let iv = null;
  let loading = null;
  let alive = true;

  async function select(tab) {
    root.querySelectorAll('.hiring-tabs [data-tab]').forEach((b) => {
      const on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', String(on));
      b.setAttribute('aria-pressed', String(on));
    });
    root.querySelectorAll('.hiring-pane').forEach((p) => (p.hidden = p.dataset.pane !== tab));
    if (tab === 'interview' && !iv) {
      loading ||= import('../features/interview/Interview.js').then(({ mountInterview }) => {
        if (alive) iv = mountInterview(ivPane, { endpoint: CHATBOT.interviewUrl });
      });
      await loading;
    }
  }
  root.querySelector('.hiring-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) select(b.dataset.tab);
  });

  return {
    select,
    destroy() {
      alive = false;
      rank?.destroy?.();
      iv?.destroy?.();
    },
  };
}
