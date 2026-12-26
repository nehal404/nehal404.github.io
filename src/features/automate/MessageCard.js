// "Leave Nehal a message": a small chalk-styled form over the board.
// openMessageCard(host, { url, email, message, context }) → Promise<'sent' | 'draft' | 'closed'>
// It posts to the backend's /api/contact. If no delivery channel is set up there (or it's down),
// the visitor gets a ready email to send instead, and a direct email link is always there.

import { count } from '../../shared/visits.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mailto = (to, subject, body) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export function openMessageCard(host, { url, email, message = '', context = '' }) {
  host.querySelector('.cb-msg-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'cb-msg-wrap';
  const direct = mailto(email, 'An automation idea, via nehalalaa.com', message);
  wrap.innerHTML = `
    <form class="cb-msg" novalidate>
      <p class="cb-msg-title">Leave Nehal a message</p>
      <label><span>Your name</span><input name="name" autocomplete="name" maxlength="80" required></label>
      <label><span>Your email</span><input name="email" type="email" autocomplete="email" maxlength="254" required></label>
      <label><span>Message</span><textarea name="message" rows="4" maxlength="2000" required>${esc(message)}</textarea></label>
      <label class="cb-hp" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
      <p class="cb-msg-note" role="status"></p>
      <div class="cb-msg-actions">
        <button type="submit" class="cb-opt is-main">Send to Nehal</button>
        <button type="button" class="cb-opt" data-close>Not now</button>
      </div>
      <p class="cb-msg-alt">or <a href="${esc(direct)}">email her directly</a> at ${esc(email)}</p>
    </form>`;
  host.append(wrap);
  const form = wrap.querySelector('form');
  const note = wrap.querySelector('.cb-msg-note');
  const send = form.querySelector('[type="submit"]');
  form.elements.name.focus({ preventScroll: true });

  return new Promise((resolve) => {
    const close = (result) => {
      wrap.classList.add('is-out');
      setTimeout(() => wrap.remove(), 250);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onKey = (e) => e.key === 'Escape' && close('closed');
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap || e.target.closest('[data-close]')) close('closed');
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (!data.name.trim() || !/^\S+@\S+\.\S+$/.test(data.email) || data.message.trim().length < 5) {
        note.textContent = 'Add your name, a valid email and a short message.';
        note.className = 'cb-msg-note is-error';
        return;
      }
      send.disabled = true;
      send.textContent = 'Sending…';
      note.textContent = '';
      let res;
      let out = {};
      try {
        res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, context }) });
        out = await res.json().catch(() => ({}));
      } catch {
        res = null;
      }
      if (res?.ok && out.delivered) {
        count('message_sent');
        close('sent');
        return;
      }
      send.disabled = false;
      send.textContent = 'Send to Nehal';
      if (res?.status === 429 || res?.status === 400) {
        note.textContent = out.message || 'That didn’t go through.';
        note.className = 'cb-msg-note is-error';
        return;
      }
      // reached the server but there's no way to deliver it yet, or the server is down:
      // hand over the same message as a ready email
      const draft = out.draft || { subject: 'An automation idea, via nehalalaa.com', body: `${data.message}\n\n— ${data.name}` };
      note.innerHTML = `My mail bag is stuck right now. <a href="${esc(mailto(email, draft.subject, draft.body))}">Send it as an email instead</a>, it’s all written.`;
      note.className = 'cb-msg-note';
      note.querySelector('a').addEventListener('click', () => setTimeout(() => close('draft'), 300));
    });
  });
}
