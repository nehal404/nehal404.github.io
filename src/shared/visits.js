// Counting visits with Google Analytics: which country and device, and what gets opened. Never
// what someone types. It runs only on the live site, and only when the build is given an id
// (VITE_ANALYTICS_ID), so a copy of this repo counts nothing.
//
// Visitors in Europe are asked first, and nothing loads until they say yes. Everyone can turn it
// off (or on again) from the "Privacy" note under Halo's chat; the choice stays in their browser.
import './visits.css';

const ID = import.meta.env.VITE_ANALYTICS_ID || '';
const LIVE = /^(www\.)?nehalalaa\.com$/.test(location.hostname);
const TESTING = import.meta.env.DEV && new URLSearchParams(location.search).has('visits');
const ENABLED = Boolean(ID) && (LIVE || TESTING);
const KEY = 'count-visits'; // 'yes' | 'no'

const read = () => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};
const write = (v) => {
  try { localStorage.setItem(KEY, v); } catch { /* storage blocked: the choice lasts for this page */ }
};

let choice = read();
let on = false;

/** Europe by the device's time zone: no location lookup needed. */
function inEurope() {
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return true; }
  return !zone || /^(Europe\/|Atlantic\/(Azores|Canary|Faroe|Faeroe|Madeira|Reykjavik)|Asia\/(Nicosia|Famagusta)|Arctic\/)/.test(zone);
}

function gtag() {
  window.dataLayer.push(arguments); // Google's tag reads the `arguments` object itself
}

/** The address without anything but campaign tags (?utm_source=…). */
function cleanAddress() {
  const kept = [...new URLSearchParams(location.search)].filter(([k]) => /^utm_/.test(k));
  return location.origin + location.pathname + (kept.length ? `?${new URLSearchParams(kept)}` : '');
}

function start() {
  if (on) return;
  on = true;
  window[`ga-disable-${ID}`] = false;
  if (window.dataLayer) return; // turned off and on again: the tag is already here
  window.dataLayer = [];
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  gtag('js', new Date());
  gtag('config', ID, { page_location: cleanAddress(), allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
  document.head.append(s);
}

function stop() {
  on = false;
  window[`ga-disable-${ID}`] = true;
  for (const c of document.cookie.split('; ')) {
    const name = c.split('=')[0];
    if (!name.startsWith('_ga')) continue;
    for (const domain of ['', `; domain=.${location.hostname.replace(/^www\./, '')}`]) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

function choose(v) {
  choice = v;
  write(v);
  if (v === 'yes') start();
  else stop();
}

const seen = new Set();
// What Halo's tour opens isn't the visitor's own choice; the tour counts its stops instead.
const CHOSEN = /^(cabinet_opened|project_opened|video_played)$/;
/** Count that something happened. Only fixed names go in here, never a visitor's words. */
export function count(name, details = {}, { once = false } = {}) {
  if (!on || (CHOSEN.test(name) && document.querySelector('.is-touring'))) return;
  const key = `${name}:${JSON.stringify(details)}`;
  if (once && seen.has(key)) return;
  seen.add(key);
  gtag('event', name, details);
}

function ask() {
  const el = document.createElement('div');
  el.className = 'visits-ask';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Cookies');
  el.innerHTML = `
    <p>May this site use cookies to count visits? No ads, and never what you type.</p>
    <div><button type="button" data-v="no">No</button><button type="button" data-v="yes">Yes</button></div>`;
  el.addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (!v) return;
    choose(v);
    el.classList.remove('is-on');
    setTimeout(() => el.remove(), 400);
  });
  document.body.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-on')));
}

/** The small "Privacy" note under Halo's chat. */
export function privacyNote(parent) {
  const el = document.createElement('details');
  el.className = 'visits-note';
  el.innerHTML = `
    <summary class="label">Privacy</summary>
    <p>${ENABLED ? 'This site uses Google Analytics to count visits: rough location, device, and what gets opened or used. It uses cookies, shows no ads, and never sends Google what you type. ' : ''}Chats with Halo may be reviewed to improve him; emails and phone numbers are removed first.</p>
    ${ENABLED ? '<button type="button"></button>' : ''}`;
  const btn = el.querySelector('button');
  const label = () => btn && (btn.textContent = on ? 'Don’t count my visits' : 'Count my visits');
  btn?.addEventListener('click', () => {
    choose(on ? 'no' : 'yes');
    label();
  });
  el.addEventListener('toggle', label);
  parent.append(el);
}

export function initVisits(app) {
  if (!ENABLED) return;
  if (navigator.globalPrivacyControl && choice !== 'yes') choice = 'no'; // the browser already said no
  if (choice === 'yes' || (!choice && !inEurope())) start();
  else if (!choice) setTimeout(ask, 4000); // after the opening, so it doesn't cover the name

  // A section counts once per visit, after someone has stayed on it for a moment.
  let last = '';
  let since = 0;
  setInterval(() => {
    if (document.hidden) return;
    if (app.currentSection !== last) {
      last = app.currentSection;
      since = Date.now();
    } else if (Date.now() - since > 2500) count('section_seen', { section: last }, { once: true });
  }, 1000);
}
