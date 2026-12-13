// The agent section: two modes in one panel.
//  - Ask: questions about Nehal, streamed from the portfolio backend (api/chat).
//  - Interview: upload a CV, get matched to job profiles, then a mock interview
//    (src/features/interview, loaded on first use).
// Links to "#interview" anywhere on the page open this section in interview mode.

import './chatbot.css';
import { CHATBOT } from '../../data/site.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(text) {
  return esc(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

/** Small markdown renderer: paragraphs, "-"/"*" bullet lists, bold, italic, code, links. */
function formatMessage(content) {
  const html = [];
  let list = [];
  const flush = () => {
    if (list.length) html.push(`<ul>${list.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`);
    list = [];
  };
  for (const raw of content.split('\n')) {
    const line = raw.trim();
    const item = /^[-*•]\s+(.*)$/.exec(line);
    if (item) {
      list.push(item[1]);
      continue;
    }
    flush();
    if (line) html.push(`<p>${inline(line.replace(/^#+\s*/, ''))}</p>`);
  }
  flush();
  return html.join('');
}

export function mount(container) {
  container.innerHTML = `
    <div class="agent">
      <header class="agent-head">
        <p class="label agent-label"><span class="pulse-dot" aria-hidden="true"></span>Agent · online</p>
        <h2 class="agent-title">Ask my agent, or let it <em class="serif-accent">interview you</em>.</h2>
        <div class="demo-seg agent-modes" role="tablist" aria-label="Agent mode">
          <button type="button" role="tab" data-mode="ask" aria-pressed="true" aria-selected="true">Ask about me</button>
          <button type="button" role="tab" data-mode="interview" aria-pressed="false" aria-selected="false">Mock interview</button>
        </div>
      </header>

      <div class="agent-panel">
        <div class="agent-mode agent-ask" data-pane="ask" role="tabpanel">
          <div class="agent-log" data-lenis-prevent aria-live="polite">
            <div class="agent-msg agent-welcome">
              <p class="label">Agent</p>
              <p class="agent-text">Hi, I’m Nehal’s agent. Ask me about her work in AI automation, her projects, awards or studies. I only answer from what she’s told me.</p>
            </div>
            <div class="agent-suggest">
              ${CHATBOT.sampleQuestions.map((q) => `<button type="button" class="demo-chip">${esc(q)}</button>`).join('')}
            </div>
          </div>
          <form class="agent-form">
            <textarea rows="1" maxlength="1000" placeholder="Ask anything about Nehal…" aria-label="Your question"></textarea>
            <button type="submit" class="agent-send" aria-label="Send">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </form>
        </div>
        <div class="agent-mode agent-interview" data-pane="interview" role="tabpanel" hidden></div>
      </div>
    </div>
  `;

  const log = container.querySelector('.agent-log');
  const form = container.querySelector('.agent-form');
  const input = form.querySelector('textarea');
  const sendBtn = form.querySelector('.agent-send');
  const interviewPane = container.querySelector('[data-pane="interview"]');
  const history = [];
  let interview = null;
  let loadingInterview = null;

  // ---------- modes ----------

  async function setMode(mode) {
    container.querySelectorAll('.agent-modes button').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-selected', String(on));
    });
    container.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== mode));
    if (mode === 'interview' && !interview) {
      loadingInterview ||= import('../../features/interview/Interview.js').then(({ mountInterview }) => {
        interview = mountInterview(interviewPane, { endpoint: CHATBOT.interviewUrl });
      });
      await loadingInterview;
    }
  }

  container.querySelector('.agent-modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b) setMode(b.dataset.mode);
  });

  const onInterviewLink = (e) => {
    const a = e.target.closest('a[href="#interview"]');
    if (!a) return;
    e.preventDefault();
    setMode('interview');
    window.portfolioApp?.scrollToSection?.('chatbot');
  };
  const onHash = () => {
    if (location.hash !== '#interview') return;
    setMode('interview');
    window.portfolioApp?.scrollToSection?.('chatbot');
  };
  document.addEventListener('click', onInterviewLink);
  window.addEventListener('hashchange', onHash);
  if (location.hash === '#interview') setMode('interview');

  // ---------- ask mode ----------

  const scrollDown = () => requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));

  function addMessage(who, html) {
    const el = document.createElement('div');
    el.className = `agent-msg${who === 'me' ? ' is-me' : ''}`;
    el.innerHTML = `<p class="label">${who === 'me' ? 'You' : 'Agent'}</p><div class="agent-text">${html}</div>`;
    log.appendChild(el);
    scrollDown();
    return el.querySelector('.agent-text');
  }

  function notice(text) {
    const el = document.createElement('p');
    el.className = 'agent-notice';
    el.textContent = text;
    log.appendChild(el);
    scrollDown();
  }

  async function send(raw) {
    const message = raw.trim();
    if (!message || input.disabled) return;
    container.querySelector('.agent-suggest')?.remove();
    input.value = '';
    autosize();
    input.disabled = sendBtn.disabled = true;

    history.push({ role: 'user', content: message });
    addMessage('me', `<p>${esc(message)}</p>`);
    const out = addMessage('ai', '<span class="agent-typing"><i></i><i></i><i></i></span>');

    try {
      const res = await fetch(CHATBOT.backendUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
      });
      if (!res.ok) {
        let msg = 'Something went wrong. Please try again in a moment.';
        try {
          msg = (await res.json()).message || msg;
        } catch {
          /* keep default */
        }
        throw new Error(msg);
      }

      // AI SDK data stream: one `<type>:<json>` part per line; keep partial lines buffered.
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = '';
      let buffer = '';
      let streamError = '';
      const handle = (line) => {
        const sep = line.indexOf(':');
        if (sep < 1) return;
        let payload;
        try {
          payload = JSON.parse(line.slice(sep + 1));
        } catch {
          return;
        }
        const type = line.slice(0, sep);
        if (type === '0' && typeof payload === 'string') {
          text += payload;
          out.innerHTML = formatMessage(text);
          scrollDown();
        } else if (type === '3') {
          streamError = typeof payload === 'string' ? payload : 'Something went wrong.';
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(handle);
      }
      buffer += decoder.decode();
      if (buffer) handle(buffer);

      if (!text.trim()) throw new Error(streamError || 'No answer came back. Please try again.');
      history.push({ role: 'assistant', content: text });
    } catch (err) {
      out.closest('.agent-msg').remove();
      history.pop();
      notice(/fetch|network/i.test(err.message) ? 'Could not reach the agent. Check your connection and try again.' : err.message);
    } finally {
      input.disabled = sendBtn.disabled = false;
      input.focus({ preventScroll: true });
    }
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send(input.value);
  });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input.value);
    }
  });
  log.addEventListener('click', (e) => {
    const chip = e.target.closest('.agent-suggest .demo-chip');
    if (chip) send(chip.textContent);
  });

  return {
    destroy() {
      document.removeEventListener('click', onInterviewLink);
      window.removeEventListener('hashchange', onHash);
      interview?.destroy();
    },
  };
}
