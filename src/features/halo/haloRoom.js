/**
 * When his fur is all gone, Halo goes to his room.
 *
 * He stares at the floor, cries, picks up every tuft, walks through a little door and shuts it.
 * Then he waits for whoever did it to go away: the door opens a crack, he looks, and if somebody
 * is still there it shuts again. When they've left he comes out with his fur back on.
 *
 * createHaloRoom({ avatar, halo, say, shift, doorAt }) → { play(), playing, destroy() }
 *   avatar          his element; the door is put next to it, in the same parent
 *   say(kind, opts) says one of the written lines
 *   shift, doorAt   how far he steps back, and where the door stands, in widths of himself
 */
import { count } from '../../shared/visits.js';
import './haloRoom.css';

const PEEKS = 4; // after this many looks he comes out whatever happens

export function createHaloRoom({ avatar, halo, say, shift = -0.55, doorAt = 0.5, sign = () => 'do not\ndisturb' }) {
  let playing = false;
  let gone = false; // destroyed
  let door = null;
  let lastNear = 0;
  let anims = [];

  // Is somebody hanging around? A pointer near him, or a finger on the page just now.
  const near = (e) => {
    const r = avatar.getBoundingClientRect();
    const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    if (e.pointerType !== 'mouse' || d < Math.max(230, r.width * 0.8)) lastNear = performance.now();
  };
  addEventListener('pointermove', near, { passive: true });
  addEventListener('pointerdown', near, { passive: true });
  // a mouse left lying on him counts as well
  const still = (e) => e && avatar.matches(':hover');
  const somebody = (ms = 1500) => performance.now() - lastNear < ms || still(true);

  const wait = (ms) => new Promise((ok, no) => setTimeout(() => (gone ? no(new Error('gone')) : ok()), ms));
  /** Walks (well, bounces) from where he is to x, in widths of himself. */
  let at = { x: 0, k: 1, o: 1 };
  function walk(x, { k = 1, o = 1, ms = 900, steps = 4 } = {}) {
    const from = at;
    at = { x, k, o };
    const frames = Array.from({ length: steps * 2 + 1 }, (_, i) => {
      const t = i / (steps * 2);
      const up = i % 2 ? -0.045 : 0;
      return {
        transform: `translate(${(from.x + (x - from.x) * t) * 100}%, ${up * 100}%) rotate(${i % 2 ? (i % 4 === 1 ? 5 : -5) : 0}deg) scale(${from.k + (k - from.k) * t})`,
        opacity: t < 0.8 ? from.o : from.o + (o - from.o) * ((t - 0.8) / 0.2),
      };
    });
    const a = avatar.animate(frames, { duration: ms, fill: 'forwards', easing: 'linear' });
    anims.push(a);
    return a.finished.catch(() => {});
  }
  function place(x, k, o, clip = '') {
    at = { x, k, o };
    avatar.style.clipPath = clip;
    anims.push(avatar.animate([{ transform: `translate(${x * 100}%, 0) scale(${k})`, opacity: o }], { duration: 1, fill: 'forwards' }));
  }
  function buildDoor() {
    const s = avatar.offsetWidth;
    door = document.createElement('div');
    door.className = 'halo-door';
    door.setAttribute('aria-hidden', 'true');
    door.style.setProperty('--s', `${s}px`);
    door.innerHTML = '<span class="halo-door-in"></span><span class="halo-door-leaf"><span class="halo-door-sign"></span></span>';
    door.querySelector('.halo-door-sign').innerText = sign();
    door.style.left = `${avatar.offsetLeft + s * (0.5 + doorAt - 0.3)}px`;
    door.style.top = `${avatar.offsetTop + s * 0.03}px`;
    avatar.before(door);
    avatar.classList.add('halo-in-room');
    void door.offsetWidth;
    door.classList.add('is-on');
  }
  const set = (state) => {
    door.classList.toggle('is-open', state === 'open');
    door.classList.toggle('is-ajar', state === 'ajar');
  };
  function shut(slam) {
    set('');
    if (!slam) return;
    door.classList.remove('is-slam');
    void door.offsetWidth;
    door.classList.add('is-slam');
  }

  async function play() {
    if (playing) return;
    playing = true;
    count('halo_moment', { halo_moment: 'pulled bald' }, { once: true });
    lastNear = performance.now();
    try {
      // it takes a moment to sink in
      halo.pluckAll();
      halo.setState('poker');
      await wait(1500);
      halo.look(0, 1, 1700);
      halo.setState('worried');
      await wait(1300);
      say('bald', { mood: 'sob', ms: 2600 });
      await wait(3900);
      // picks it all up
      say('gather', { mood: 'sad', ms: 2200 });
      walk(shift, { ms: 1100, steps: 3 });
      await halo.gather(3000);
      buildDoor();
      await wait(550);
      say('leave', { mood: 'huff', ms: 1700 });
      halo.gesture('carry', 1e7);
      await wait(1500);
      set('open');
      await wait(420);
      halo.setState('sad');
      await walk(doorAt, { k: 0.72, o: 0, ms: 1500, steps: 4 });
      shut(true);
      halo.regrow(0);
      halo.gesture('none', 0);
      await wait(1100);
      say('noises', { ms: 1500 });
      await wait(3000);
      say('noises', { ms: 1500 });
      await wait(2700);

      // is it safe?
      let alone = false;
      for (let i = 0; i < PEEKS && !alone; i++) {
        set('ajar');
        halo.setState('peek');
        halo.look(-0.9, 0.1, 4000);
        place(doorAt - 0.1, 0.62, 0, 'inset(0 34% 0 0)');
        await wait(120);
        place(doorAt - 0.1, 0.62, 1, 'inset(0 34% 0 0)');
        await wait(1300);
        alone = !somebody(1300);
        if (alone) break;
        say('stillThere', { mood: 'scream', ms: 1100 });
        await wait(1200);
        place(doorAt, 0.62, 0);
        shut(true);
        // waits until it's quiet, though not for ever
        const until = performance.now() + 6500;
        await wait(2200);
        while (somebody(1800) && performance.now() < until) await wait(250);
      }
      say(alone ? 'finally' : 'fine', { mood: alone ? 'calm' : 'huff', ms: 2600 });
      await wait(900);
      set('open');
      avatar.style.clipPath = '';
      await walk(0, { ms: 1500, steps: 4 });
      halo.setState(alone ? 'proud' : 'sly', { holdMs: 2400 });
      shut();
      await wait(350);
      door.classList.remove('is-on');
      await wait(450);
      tidy();
      // and then they come back
      if (alone) {
        const until = performance.now() + 40000;
        await wait(1500);
        while (!somebody(400) && performance.now() < until) await wait(200);
        if (somebody(400)) say('caught', { mood: 'flushed', ms: 2600 });
      }
    } catch {
      /* taken down in the middle of it */
    }
    playing = false;
  }
  function tidy() {
    anims.forEach((a) => a.cancel());
    anims = [];
    at = { x: 0, k: 1, o: 1 };
    avatar.style.clipPath = '';
    avatar.classList.remove('halo-in-room');
    door?.remove();
    door = null;
  }

  return {
    play,
    get playing() {
      return playing;
    },
    destroy() {
      gone = true;
      removeEventListener('pointermove', near);
      removeEventListener('pointerdown', near);
      tidy();
    },
  };
}
