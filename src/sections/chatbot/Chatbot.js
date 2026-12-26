// The agent section, two modes in one panel:
//  - Ask: questions about Nehal, streamed from the portfolio backend (api/chat).
// The mock interview lives in the AI Recruitment Automation case study (src/demos/hiring.js);
// Halo's start_mock_interview tool opens it there.

import './chatbot.css';
import { CHATBOT, SITE } from '../../data/site.js';
import { createHaloAvatar } from '../../features/halo/HaloAvatar.js';
import { createHaloMind } from '../../features/halo/HaloMind.js';
import { feelMessage, feelAnswer } from '../../features/halo/haloFeel.js';
import { visitorId } from '../../shared/visitor.js';
import { count, privacyNote } from '../../shared/visits.js';
import { t, lang, setLang, langOf, onLang } from '../../features/halo/haloLang.js';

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
        <div class="halo-bubble">
          <p class="halo-bubble-text"></p>
          <div class="halo-bubble-actions"></div>
        </div>
        <p class="label agent-label"><span class="pulse-dot" aria-hidden="true"></span>Halo · Nehal’s agent · online</p>
        <h2 class="agent-title">Ask Halo, it <em class="serif-accent">does things</em>.</h2>
      </header>

      <div class="agent-panel">
        <div class="agent-mode agent-ask">
          <div class="agent-log" data-lenis-prevent aria-live="polite">
            <div class="agent-msg agent-welcome">
              <p class="label"><span class="halo-mini" aria-hidden="true"></span>Halo</p>
              <p class="agent-text">Hi, I’m Halo, Nehal’s agent. I don’t just answer: I can open any of her projects for you, draw an automation for a task you do by hand, check how she fits a role you’re hiring for, pass her a message, or interview you. I only use what she’s told me.</p>
            </div>
            <div class="agent-suggest">
              ${CHATBOT.sampleQuestions.map((q) => `<button type="button" class="demo-chip">${esc(q)}</button>`).join('')}
            </div>
          </div>
          <form class="agent-form">
            <textarea rows="1" maxlength="1000" placeholder="Ask anything about Nehal…" aria-label="Your question"></textarea>
            <button type="button" class="agent-info" aria-label="About this chat" aria-expanded="false" aria-controls="agent-info-note">!</button>
            <p class="agent-info-note" id="agent-info-note" role="note">Halo is an AI and can make mistakes. Chats may be reviewed to improve him.</p>
            <button type="submit" class="agent-send" aria-label="Send">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  `;

  privacyNote(container.querySelector('.agent'));

  // What Halo says around the chat follows the language he speaks.
  const paint = () => {
    const say = (sel, text) => {
      const el = container.querySelector(sel);
      if (el) el.textContent = t(text);
      if (el) el.dir = lang() === 'ar' ? 'rtl' : 'ltr';
    };
    say('.agent-welcome .agent-text', 'Hi, I’m Halo, Nehal’s agent. I don’t just answer: I can open any of her projects for you, draw an automation for a task you do by hand, check how she fits a role you’re hiring for, pass her a message, or interview you. I only use what she’s told me.');
    say('.agent-info-note', 'Halo is an AI and can make mistakes. Chats may be reviewed to improve him.');
    container.querySelectorAll('.agent-suggest .demo-chip').forEach((c, i) => (c.textContent = t(CHATBOT.sampleQuestions[i])));
    const box = container.querySelector('.agent-form textarea');
    box.placeholder = t('Ask anything about Nehal…');
    box.dir = lang() === 'ar' && !box.value ? 'rtl' : 'auto';
  };
  const offLang = onLang(paint);
  paint();

  const log = container.querySelector('.agent-log');
  const form = container.querySelector('.agent-form');
  const input = form.querySelector('textarea');
  const sendBtn = form.querySelector('.agent-send');
  const history = [];
  // The mock interview: in the recruitment case study now.
  const openInterview = () => {
    if (location.hash === '#interview') history_replace();
    location.hash = 'interview';
  };
  const history_replace = () => window.history.replaceState(null, '', location.pathname + location.search);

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


  const mind = createHaloMind({
    halo,
    bubble: container.querySelector('.halo-bubble'),
    input,
    ask: (q) => send(q),
    interview: () => openInterview(),
    isBusy: () => busy,
  });


  // The note behind the "!": it opens by itself once, the first time someone starts a chat, then
  // folds back into the circle.
  const info = form.querySelector('.agent-info');
  let infoTimer = 0;
  const showInfo = (on) => {
    clearTimeout(infoTimer);
    form.classList.toggle('is-info', on);
    info.setAttribute('aria-expanded', String(on));
  };
  const introduceInfo = () => {
    try {
      if (localStorage.getItem('chat-note')) return;
      localStorage.setItem('chat-note', '1');
    } catch {
      if (info.dataset.shown) return;
    }
    info.dataset.shown = '1';
    showInfo(true);
    infoTimer = setTimeout(() => showInfo(false), 7000);
  };
  const onOutside = (e) => !e.target.closest?.('.agent-info, .agent-info-note, .agent-form textarea') && showInfo(false);
  info.addEventListener('click', () => showInfo(!form.classList.contains('is-info')));
  info.addEventListener('keydown', (e) => e.key === 'Escape' && showInfo(false));
  input.addEventListener('focus', introduceInfo);
  document.addEventListener('pointerdown', onOutside);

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
  const SECTIONS = { About: 'about', 'Automation studio': 'studio', Journey: 'journey', Skills: 'skills', Cabinet: 'cabinet' };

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
    if (target === 'Awards') window.dispatchEvent(new CustomEvent('agent:open-awards'));
    else if (SECTIONS[target]) window.portfolioApp?.scrollToSection?.(SECTIONS[target]);
    else window.dispatchEvent(new CustomEvent('agent:open-project', { detail: { title: target } }));
  }

  /** Returns true when the tool produced something visible. */
  function runTool(name, args, result, out) {
    if (name === 'open_on_site' && result.opened) {
      // The backend uses section ids; show the names visitors see on the page.
      const shown = { Skills: 'Toolkit', Awards: 'The list of awards', Cabinet: 'The cabinet' }[result.opened] || result.opened;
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
        <div class="agent-card-btns">
          <button type="button" class="demo-btn is-primary agent-msg-btn">Message Nehal about this role</button>
          <button type="button" class="demo-btn agent-onepager-btn">One-pager for this role</button>
        </div>`,
      );
      // The recruiter fast lane: her CV on one page, tailored to the description they pasted.
      c.querySelector('.agent-onepager-btn').addEventListener('click', () => {
        const jd = [...history].reverse().find((h) => h.role === 'user')?.content || args.role;
        window.haloGuide?.onePager(jd);
      });
      c.querySelector('.agent-msg-btn').addEventListener('click', () => {
        input.value = `I'd like to contact Nehal about the ${args.role} role.`;
        autosize();
        input.focus();
      });
      return true;
    }
    if (name === 'contact_nehal') {
      if (result.delivered) {
        trace(out, 'Sent your message to Nehal');
        count('message_sent');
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
    if (name === 'design_automation' && result.task) {
      trace(out, 'Took your task to the automation studio');
      actionNote = 'Drawing it on the chalkboard in the automation studio. Scroll up if it didn’t take you there.';
      const c = card(out, `<p class="label">Automation studio · your task</p><p class="agent-draft-body" dir="auto">${esc(result.task)}</p><button type="button" class="demo-btn">Show me the board</button>`);
      c.querySelector('button').addEventListener('click', () => window.portfolioApp?.scrollToSection?.('studio'));
      setTimeout(() => window.dispatchEvent(new CustomEvent('agent:design', { detail: { task: result.task } })), 900);
      return true;
    }
    if (name === 'design_automation') {
      // The server refused a task the visitor didn't actually describe.
      actionNote = 'Yes! I can design an automation for any task you do by hand and draw it in the automation studio. What’s the task: what starts it, what do you do, and where does it end up?';
      return true;
    }
    if (name === 'start_mock_interview') {
      trace(out, 'Opened the mock interview');
      actionNote = 'Opening the mock interview in her recruitment project. Upload your CV to begin.';
      setTimeout(() => openInterview(), 900);
      return true;
    }
    return false;
  }

  async function send(raw) {
    const message = raw.trim();
    if (!message || input.disabled) return;
    // written to in another language, he switches to it
    const wrote = langOf(message);
    if (wrote && wrote !== lang()) setLang(wrote);
    introduceInfo();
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
    // what they said lands on his face first, then he gets to work
    const felt = feelMessage(message);
    halo.setState(felt?.mood || 'thinking');
    if (felt?.gesture) halo.gesture(felt.gesture, 1700);
    if (felt) setTimeout(() => busy && halo.state === felt.mood && halo.setState('thinking'), 1900);
    mind.thinking(felt?.line);
    const feltUntil = felt ? performance.now() + 1500 : 0;
    let ended = 'idle';

    try {
      const res = await fetch(CHATBOT.backendUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, visitor: visitorId() }),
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
          if (halo.state !== 'speaking' && performance.now() > feltUntil) {
            halo.setState('speaking');
            mind.answering();
          }
          halo.pulse(payload);
          text += payload;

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
      if (!acted) ended = feelAnswer(text) || 'idle';
      count('halo_answered');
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
      else halo.setState(ended, { holdMs: ended === 'happy' ? 1800 : ended === 'error' ? 2200 : 3200 });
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
      clearTimeout(infoTimer);
      offLang();
      document.removeEventListener('pointerdown', onOutside);
      mind.destroy();
      halo.destroy();
    },
  };
}
