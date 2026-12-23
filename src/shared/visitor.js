// A random id for this browser, sent with each AI request so the daily limits count visitors one
// by one, even when many share an address (an office, a campus, a mobile network). It says nothing
// about the person, and the server only keeps it as a code that changes every day.
const KEY = 'visitor-id';

function make() {
  // randomUUID needs a secure page; a local network preview doesn't have it
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

let id = '';
export function visitorId() {
  if (id) return id;
  try {
    id = localStorage.getItem(KEY) || make();
    localStorage.setItem(KEY, id);
  } catch {
    id = id || make(); // storage blocked: the id lasts until the page is closed
  }
  return id;
}
