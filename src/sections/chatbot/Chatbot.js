// The agent section: two modes in one panel.
//  - Ask: questions about Nehal, streamed from the portfolio backend (api/chat).
//  - Interview: upload a CV, get matched to job profiles, then a mock interview
//    (src/features/interview, loaded on first use).
// Links to "#interview" anywhere on the page open this section in interview mode.

import './chatbot.css';
import { CHATBOT, SITE } from '../../data/site.js';
import { createHaloAvatar } from '../../features/halo/HaloAvatar.js';
import { createHaloMind } from '../../features/halo/HaloMind.js';
import { createHaloVoice } from '../../features/halo/HaloVoice.js';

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
        <div class="halo-avatar" aria-hidden="true"></div>
        <button type="button" class="halo-sound" aria-pressed="false" aria-label="Halo’s voice: off" title="Halo’s voice">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path class="halo-sound-on" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path class="halo-sound-off" d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        </button>
        <div class="halo-bubble">
          <p class="halo-bubble-text"></p>
          <div class="halo-bubble-actions"></div>
        </div>
        <p class="label agent-label"><span class="pulse-dot" aria-hidden="true"></span>Halo · Nehal’s agent · online</p>
        <h2 class="agent-title">Ask Halo, or let it <em class="serif-accent">interview you</em>.</h2>
        <div class="demo-seg agent-modes" role="tablist" aria-label="Agent mode">
          <button type="button" role="tab" data-mode="ask" aria-pressed="true" aria-selected="true">Ask about me</button>
          <button type="button" role="tab" data-mode="interview" aria-pressed="false" aria-selected="false">Mock interview</button>
        </div>
      </header>

      <div class="agent-panel">
        <div class="agent-mode agent-ask" data-pane="ask" role="tabpanel">
          <div class="agent-log" data-lenis-prevent aria-live="polite">
            <div class="agent-msg agent-welcome">
              <p class="label"><span class="halo-mini" aria-hidden="true"></span>Halo</p>
              <p class="agent-text">Hi, I’m Halo, Nehal’s agent. I don’t just answer: I can open any of her projects for you, check how she fits a role you’re hiring for, pass her a message, or interview you. I only use what she’s told me.</p>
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

  // ---------- Halo's face ----------
  const halo = createHaloAvatar(container.querySelector('.halo-avatar'));
  let busy = false;
  let quietTimer = 0;
  input.addEventListener('input', () => {
    if (busy) return;
    halo.setState('listening');
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => !busy && halo.setState('idle'), 3500);
  });
  input.addEventListener('blur', () => !busy && halo.state === 'listening' && halo.setState('idle'));

  const voice = createHaloVoice();
  const soundBtn = container.querySelector('.halo-sound');
  const syncSound = (on) => {
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', `Halo’s voice: ${on ? 'on' : 'off'}`);
  };
  syncSound(voice.enabled);
  voice.onChange(syncSound);
  soundBtn.addEventListener('click', () => {
    voice.setEnabled(!voice.enabled);
    if (voice.enabled) voice.chirp('on');
  });

  const mind = createHaloMind({
    halo,
    voice,
    bubble: container.querySelector('.halo-bubble'),
    input,
    ask: (q) => send(q),
    interview: () => setMode('interview'),
    isBusy: () => busy,
  });

  const scrollDown = () => requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));

  function addMessage(who, html) {
    const el = document.createElement('div');
    el.className = `agent-msg${who === 'me' ? ' is-me' : ''}`;
    el.innerHTML = `<p class="label">${who === 'me' ? 'You' : '<span class="halo-mini" aria-hidden="true"></span>Halo'}</p><div class="agent-text">${html}</div>`;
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

  // ---------- agent actions ----------
  // Halo's tools arrive in the stream as a call (9:) and a result (a:). Each one renders
  // a card under its message and, where it makes sense, acts on the page.
  let actionNote = '';
  const SECTIONS = { About: 'about', Journey: 'journey', Skills: 'skills', Awards: 'awards' };

  function trace(out, label) {
    out.insertAdjacentHTML('beforebegin', `<p class="label agent-trace">↳ ${esc(label)}</p>`);
  }
  function card(out, html) {
    const el = document.createElement('div');
    el.className = 'agent-card';
    el.innerHTML = html;
    out.after(el);
    scrollDown();
    return el;
  }
  function openTarget(target) {
    if (SECTIONS[target]) window.portfolioApp?.scrollToSection?.(SECTIONS[target]);
    else window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: target } }));
  }

  /** Returns true when the tool produced something visible. */
  function runTool(name, args, result, out) {
    if (name === 'open_on_site' && result.opened) {
      // The backend uses section ids; show the names visitors see on the page.
      const shown = { Skills: 'Toolkit', Awards: 'Recognition' }[result.opened] || result.opened;
      trace(out, `Opened ${shown}`);
      actionNote = `Opening ${shown} for you.`;
      const c = card(out, `<p>${esc(shown)} is open on the page.</p><button type="button" class="demo-btn">Show it again</button>`);
      c.querySelector('button').addEventListener('click', () => openTarget(result.opened));
      setTimeout(() => openTarget(result.opened), 700);
      return true;
    }
    if (name === 'assess_fit' && args.role) {
      trace(out, 'Checked fit against the role');
      actionNote = 'Here’s how Nehal lines up with that role.';
      const c = card(
        out,
        `<div class="agent-fit-head"><p class="label">Fit check · ${esc(args.role)}</p><p class="agent-fit-level" data-fit="${esc(args.fit)}">${esc(args.fit || '')} fit</p></div>
        <ul class="agent-fit-list">${(args.matches || [])
          .slice(0, 5)
          .map((m) => `<li><span>${esc(m.requirement)}</span><span>${esc(m.evidence)}</span></li>`)
          .join('')}</ul>
        ${(args.gaps || []).length ? `<p class="label">Gaps</p><ul class="agent-gaps">${args.gaps.slice(0, 3).map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
        ${args.summary ? `<p class="agent-fit-sum">${esc(args.summary)}</p>` : ''}
        <button type="button" class="demo-btn is-primary">Message Nehal about this role</button>`,
      );
      c.querySelector('button').addEventListener('click', () => {
        input.value = `I'd like to contact Nehal about the ${args.role} role.`;
        autosize();
        input.focus();
      });
      return true;
    }
    if (name === 'contact_nehal') {
      if (result.delivered) {
        trace(out, 'Sent your message to Nehal');
        actionNote = 'Done. Nehal has your message.';
        card(out, `<p><strong>Delivered.</strong> Nehal will reply to the email you gave.</p>`);
        return true;
      }
      if (result.draft) {
        trace(out, 'Prepared your message');
        actionNote = 'Your message is ready. One tap sends it from your own email.';
        const href = `mailto:${SITE.socials.email}?subject=${encodeURIComponent(result.draft.subject)}&body=${encodeURIComponent(result.draft.body)}`;
        card(
          out,
          `<p class="label">Ready to send · to Nehal</p><p class="agent-draft-subject">${esc(result.draft.subject)}</p><p class="agent-draft-body">${esc(result.draft.body)}</p>
          <a class="demo-btn is-primary" href="${href}">Send from my email</a>`,
        );
        return true;
      }
      // Not sent: the server needs the details, or an explicit yes in the latest message.
      trace(out, result.needsConfirmation ? 'Waiting for your confirmation' : 'Collecting your details');
      actionNote = result.needsConfirmation
        ? `Before I send it to Nehal: ${args.name ? `${args.name}, ` : ''}${args.email ? `${args.email} · ` : ''}“${args.message || ''}”. Reply “yes, send it” to confirm.`
        : 'Happy to pass a message to Nehal. What’s your name, your email, and the message?';
      return true;
    }
    if (name === 'start_mock_interview') {
      trace(out, 'Started the mock interview');
      actionNote = 'Switching to the mock interview. Upload your CV to begin.';
      setTimeout(() => setMode('interview'), 900);
      return true;
    }
    return false;
  }

  async function send(raw) {
    const message = raw.trim();
    if (!message || input.disabled) return;
    container.querySelector('.agent-suggest')?.remove();
    input.value = '';
    autosize();
    input.disabled = sendBtn.disabled = true;

    actionNote = '';
    history.push({ role: 'user', content: message });
    addMessage('me', `<p>${esc(message)}</p>`);
    const out = addMessage('ai', '<span class="agent-typing"><i></i><i></i><i></i></span>');
    busy = true;
    clearTimeout(quietTimer);
    halo.setState('thinking');
    mind.thinking();
    let ended = 'idle';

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
      let acted = false;
      let voiced = true;
      const calls = new Map();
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
          if (halo.state !== 'speaking') {
            halo.setState('speaking');
            mind.answering();
            voiced = false;
          }
          halo.pulse();
          text += payload;
          // Babble the opening of the reply (once), then let the text do the talking.
          if (!voiced && (/[.!?]\s/.test(text) || text.length > 90)) {
            voiced = true;
            voice.say(text.slice(0, 90), 'speaking');
          }
          out.innerHTML = formatMessage(text);
          scrollDown();
        } else if (type === '9' && payload?.toolName) {
          calls.set(payload.toolCallId, payload);
        } else if (type === 'a' && calls.has(payload?.toolCallId)) {
          const call = calls.get(payload.toolCallId);
          const did = runTool(call.toolName, call.args || {}, payload.result || {}, out);
          if (did) mind.acted(call.toolName);
          acted = did || acted;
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

      if (!text.trim() && acted) {
        // Halo acted without adding words: the action card speaks for itself.
        text = actionNote;
        out.innerHTML = formatMessage(text);
      }
      if (!text.trim()) throw new Error(streamError || 'No answer came back. Please try again.');
      history.push({ role: 'assistant', content: text });
      if (acted) ended = 'happy';
    } catch (err) {
      ended = 'error';
      mind.failed();
      out.closest('.agent-msg').remove();
      history.pop();
      notice(/fetch|network/i.test(err.message) ? 'Could not reach the agent. Check your connection and try again.' : err.message);
    } finally {
      busy = false;
      mind.done();
      if (ended === 'idle') halo.setState('idle');
      else halo.setState(ended, { holdMs: ended === 'happy' ? 1800 : 2200 });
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
    activate: () => {
      halo.start();
      mind.activate();
    },
    deactivate: () => {
      halo.stop();
      mind.deactivate();
    },
    destroy() {
      mind.destroy();
      voice.destroy();
      halo.destroy();
      document.removeEventListener('click', onInterviewLink);
      window.removeEventListener('hashchange', onHash);
      interview?.destroy();
    },
  };
}
