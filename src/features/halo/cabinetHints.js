/**
 * Halo's hints inside the cabinet: he flies next to something, points at it, makes it move,
 * and says one word (Touch, Turn, Flip, Scroll…), so visitors notice that things here are alive.
 *
 * He picks things at random, leaves each hint once the visitor has done it, slows down when
 * they know their way around, and never interrupts someone who is busy.
 *
 * createCabinetHints({ halo, can, fly, tip, home }) → { destroy }
 *   can()          may he speak now? (not on a tour, not hidden, no open question)
 *   fly(x, y)      put Halo's middle at this point of the screen
 *   tip(word)      the one-word bubble over his head
 *   home()         back to his corner
 */
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const SHOW = 2600; // how long a word stays
const FIRST = 1500; // stillness before the first hint on a shelf or a device
const GAP = 5500; // between hints while the visitor is new here
const CALM = 14000; // once they've got it

export function createCabinetHints({ halo, can, fly, tip, home }) {
  let cabinet = null;
  let showing = 0; // when the current hint ends (0: none)
  let next = 0;
  let place = ''; // the shelf or device the timing belongs to
  let shelfSince = 0;
  let busyUntil = 0;
  const done = {}; // what the visitor has done by hand: touch, turn, flip, scroll…
  const shown = new Set(); // things already pointed at
  const did = (what) => done[what] || 0;

  function end() {
    if (!showing) return;
    showing = 0;
    home();
  }

  /** Stand beside a box on the screen, on the side with more room, and point at it. */
  function point(box, word, { below = false } = {}) {
    const size = halo.size();
    const half = size / 2;
    const w = innerWidth;
    const reach = box.w / 2 + half * 0.8;
    const right = box.x + reach + half < w - 6;
    const x = right ? box.x + reach : Math.max(half + 6, box.x - reach);
    const y = Math.min(innerHeight - half - 8, Math.max(half + 118, box.y + (below ? box.h / 2 : 0)));
    fly(x, y);
    halo.gesture(right ? 'point' : 'point-right', SHOW + 500);
    halo.look(right ? -1 : 1, 0.1, SHOW);
    tip(word);
    showing = performance.now() + SHOW;
  }

  /** At the bottom, pointing down (or sideways on a phone). */
  function toward(gesture, word) {
    const half = halo.size() / 2;
    if (gesture === 'point-down') say(innerWidth / 2, innerHeight - half - 46, gesture, word);
    else say(innerWidth * 0.5, innerHeight * 0.68, gesture, word);
  }

  function say(x, y, gesture, word) {
    fly(x, y);
    halo.gesture(gesture, SHOW + 500);
    tip(word);
    showing = performance.now() + SHOW;
  }

  function onShelf(s, now) {
    // been here a while: the rest of the cabinet is below
    if (now - shelfSince > 15000 && s.row < s.rows - 1 && did('scroll') < 2 && !shown.has(`scroll${s.row}`)) {
      shown.add(`scroll${s.row}`);
      return toward('point-down', 'Scroll');
    }
    if (s.narrow && did('swipe') < 1 && did('touch') > 0 && !shown.has(`swipe${s.row}`)) {
      shown.add(`swipe${s.row}`);
      return toward('point-right', 'Swipe');
    }
    const fresh = cabinet.things().filter((t) => !shown.has(t.id));
    if (!fresh.length) return;
    // mostly the prototypes and awards; now and then something small on the wall
    const big = fresh.filter((t) => !t.small);
    const t = pick(big.length && Math.random() < 0.75 ? big : fresh);
    shown.add(t.id);
    cabinet.nudge(t.id);
    point(t, t.small ? 'Look!' : did('touch') > 1 ? pick(['Look!', 'This one!']) : s.narrow ? 'Tap' : 'Touch');
  }

  function onDevice(s) {
    const t = cabinet.thing();
    if (!t) return;
    const key = `${s.out}:`;
    if (did('turn') < 2 && !shown.has(`${key}turn`)) {
      shown.add(`${key}turn`);
      cabinet.nudge(s.out);
      return point(t, 'Turn');
    }
    const a = t.actions.find((x) => did(x.what) < 2 && !shown.has(key + x.what));
    if (!a) return;
    shown.add(key + a.what);
    const r = a.el.getBoundingClientRect();
    a.el.classList.add('is-hinted');
    setTimeout(() => a.el.classList.remove('is-hinted'), SHOW);
    const word = { flip: 'Flip', play: 'Play', build: 'Build' }[a.what];
    if (!s.narrow) return point({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }, word);
    // on a phone the buttons sit close together: stand above the card and point down at it
    const card = a.el.closest('.shelf-card').getBoundingClientRect();
    say(r.left + r.width / 2, card.top - halo.size() / 2, 'point-down', word);
  }

  const timer = setInterval(() => {
    const now = performance.now();
    if (showing && now > showing) end();
    if (!cabinet || showing) return;
    const s = cabinet.state();
    const here = s.inView ? `${s.row}/${s.out || ''}` : '';
    if (here !== place) {
      if (here.split('/')[0] !== place.split('/')[0]) shelfSince = now;
      place = here;
      next = now + FIRST + (s.out ? 1300 : 0); // a device needs a moment to float out
    }
    if (!here || !s.still || now < next || now < busyUntil || document.hidden || !can()) return;
    next = now + SHOW + (did('touch') > 1 && did('turn') > 0 ? CALM : GAP);
    if (s.out) onDevice(s);
    else onShelf(s, now);
  }, 250);

  const onReady = (e) => (cabinet = e.detail);
  const onDid = (e) => {
    done[e.detail] = did(e.detail) + 1;
    end();
  };
  const onBusy = () => {
    busyUntil = performance.now() + 1200;
    end();
  };
  addEventListener('cabinet:ready', onReady);
  addEventListener('cabinet:did', onDid);
  for (const type of ['pointerdown', 'wheel', 'touchmove', 'keydown']) addEventListener(type, onBusy, { passive: true });

  return {
    get showing() {
      return showing > 0;
    },
    end,
    get cabinet() {
      return cabinet;
    },
    destroy() {
      clearInterval(timer);
      removeEventListener('cabinet:ready', onReady);
      removeEventListener('cabinet:did', onDid);
      for (const type of ['pointerdown', 'wheel', 'touchmove', 'keydown']) removeEventListener(type, onBusy);
    },
  };
}
