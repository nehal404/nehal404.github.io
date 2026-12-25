/**
 * Halo has a life when nobody is looking. Come in late and he's in bed; come back after a while
 * and he's sweeping, cooking, eating or studying, and you've caught him at it.
 *
 * createHaloHome({ avatar, halo, say }) → { begin(scene), caught(), visit(), on, destroy() }
 *   begin(scene)   starts doing something: 'bed' | 'tidy' | 'cook' | 'eat' | 'study' (or his pick)
 *   caught()       somebody is here: he's startled, says so, and puts it away. Resolves when done
 *   visit()        both, for somebody walking in
 *   say(kind, { mood, ms })   says one of the written lines
 */
import './haloHome.css';

const line = 'stroke="#0b0b0f" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"';
const steam = [42, 50, 58].map((x, i) => `<path class="steam" d="M${x} ${66 - i % 2 * 2}q-3-3 0-6t0-6" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>`).join('');

// Each square is 100 × 100 and lies exactly over his canvas: his middle is (50, 50), the floor 92.
const SCENES = {
  bed: {
    mood: 'asleep',
    wake: 'yawn',
    back: `<path d="M8 94V44q0-16 16-16h52q16 0 16 16v50z" fill="#5b3a22" ${line}/><path d="M13 90V46q0-12 12-12h50q12 0 12 12v44z" fill="#744b2d"/>
      <rect x="15" y="33" width="70" height="34" rx="15" fill="#f4f4f5" ${line}/><path d="M22 40q6 5 2 12M78 40q-6 5-2 12" stroke="#c9ccd6" stroke-width="1" fill="none"/>`,
    front: `<g class="breathe"><path d="M7 95V72q0-9 10-9 16 5 33 1t33-1q10 0 10 9v23z" fill="#31407a" ${line}/><path d="M7 74q0-11 10-11 16 5 33 1t33-1q10 0 10 11-14 5-26 1t-27 1-33-2z" fill="#e9ebf5" ${line}/>
      ${[[20, 84], [36, 89], [50, 82], [66, 88], [81, 83]].map(([x, y]) => `<path d="M${x} ${y - 3}l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#ffe08a"/>`).join('')}</g>`,
  },
  tidy: {
    mood: 'focus',
    gesture: 'hold-right',
    back: `<g ${line}><path d="M3 94V76h22v18z" fill="#a9794a"/><path d="M3 76l4-6h22l-4 6z" fill="#c4925d"/><path d="M8 72l3-9 5 1-2 9M17 73l1-12 6 2-2 11" fill="#f4f4f5"/></g>`,
    front: `<g class="sway" ${line}><path d="M87 24l-1 46" stroke="#0b0b0f" stroke-width="3.6"/><path d="M87 24l-1 46" stroke="#d8a566" stroke-width="2"/><path d="M80 69h12l3 21q-9 4-18 0z" fill="#e9c46a"/><path d="M80 73h12M82 78l-1 12M86 78v13M90 78l1 12" fill="none" stroke="#8a6420" stroke-width=".9"/></g>
      ${[[66, 93], [70, 91.5], [62, 91.8], [58, 93.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#b9b4ad"/>`).join('')}`,
  },
  cook: {
    mood: 'focus',
    gesture: 'hold-right',
    back: '',
    front: `<g ${line}><path d="M33 13q-9-1-7-9 2-6 9-4 4-7 14-6 11-1 14 6 8-1 9 5 1 7-7 8v9H33z" transform="translate(0 3)" fill="#fff"/><path d="M33 19h32" stroke="#c9ccd6" fill="none"/></g>
      ${steam}<g class="stir"><path d="M86 52L60 76" stroke="#0b0b0f" stroke-width="3.8" stroke-linecap="round"/><path d="M86 52L60 76" stroke="#d8a566" stroke-width="2.2" stroke-linecap="round"/></g>
      <g ${line}><path d="M27 74h46v11q0 6-7 6H34q-7 0-7-6z" fill="#c23b3b"/><ellipse cx="50" cy="74" rx="23" ry="3.6" fill="#f2a65a"/><path d="M27 78h-5M73 78h5" stroke-width="3.2"/></g>
      <g class="flick"><path d="M38 97q-3-3 0-6 1 2 2 1 1 3-2 5zM50 98q-4-3 0-7 1 2 3 1 1 4-3 6zM62 97q-3-3 0-6 1 2 2 1 1 3-2 5z" fill="#ffb03a"/></g>`,
  },
  eat: {
    mood: 'happy',
    gesture: 'carry',
    chew: true,
    back: '',
    front: `${steam}<g ${line}><path d="M40 72q3-6 8-4t9-1 6 5z" fill="#ffe08a"/><path d="M43 71q4-4 7 0m1 0q4-4 7 0" fill="none" stroke="#c98d1f"/><path d="M31 72h38q0 15-12 17v3H43v-3q-12-2-12-17z" fill="#f4f4f5"/><path d="M32 77q18 4 36 0" fill="none" stroke="#c23b3b" stroke-width="1.8"/></g>
      <g class="stir"><path d="M60 71L79 47M56 71L74 45" stroke="#0b0b0f" stroke-width="2.8" stroke-linecap="round"/><path d="M60 71L79 47M56 71L74 45" stroke="#d2643c" stroke-width="1.5" stroke-linecap="round"/></g>`,
  },
  study: {
    mood: 'nerd',
    gesture: 'carry',
    down: true,
    back: `<g ${line}><path d="M1 94v-7h27v7z" fill="#31407a"/><path d="M4 87v-6h24v6z" fill="#c23b3b"/><path d="M2 81v-6h22v6z" fill="#e9c46a"/><path d="M7 75l4-9 11 2-2 7z" fill="#5f8f6b"/></g>`,
    front: `<g ${line}><path d="M50 77q-12-6-25-2v16q13-4 25 2 12-6 25-2V75q-13-4-25 2z" fill="#f4f4f5"/><path d="M50 77v16" fill="none"/><path d="M30 80q8-2 15 1M30 84q8-2 15 1M55 81q8-3 15-1M55 85q8-3 15-1" fill="none" stroke="#9aa0b0" stroke-width=".9"/><path class="page" d="M50 77q12-6 24-3v14q-12-3-24 3z" fill="#fff" stroke-width=".7"/></g>`,
  },
};
const DAY = ['tidy', 'cook', 'eat', 'study'];

export function createHaloHome({ avatar, halo, say }) {
  let on = null; // the scene he's in
  let layers = [];
  let chewing = 0;
  let lastScene = '';
  let gone = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function choose() {
    const h = new Date().getHours();
    if (h >= 23 || h < 6) return 'bed';
    const list = DAY.filter((d) => d !== lastScene);
    return list[Math.floor(Math.random() * list.length)];
  }
  function layer(svg, back) {
    if (!svg) return;
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 100 100');
    el.setAttribute('class', `halo-prop${back ? ' is-back' : ''}`);
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `left:${avatar.offsetLeft}px;top:${avatar.offsetTop}px;width:${avatar.offsetWidth}px;height:${avatar.offsetHeight}px`;
    el.innerHTML = svg;
    if (back) avatar.before(el);
    else avatar.after(el);
    layers.push(el);
  }
  function begin(name) {
    if (on || gone) return;
    const key = SCENES[name] ? name : choose();
    const s = SCENES[key];
    on = lastScene = key;
    avatar.classList.add('halo-at-home');
    layer(s.back, true);
    layer(s.front, false);
    requestAnimationFrame(() => requestAnimationFrame(() => layers.forEach((l) => l.classList.add('is-on'))));
    halo.setState(s.mood);
    if (s.gesture) halo.gesture(s.gesture, 1e7);
    chewing = setInterval(() => {
      if (s.chew) halo.speak('a');
      if (s.down) halo.look(Math.sin(performance.now() / 700) * 0.4, 1, 400);
    }, 260);
  }
  function putAway() {
    clearInterval(chewing);
    const old = layers;
    layers = [];
    old.forEach((l) => l.classList.remove('is-on'));
    setTimeout(() => {
      old.forEach((l) => l.remove());
      if (!on) avatar.classList.remove('halo-at-home');
    }, 400);
  }
  let catching = null;
  /** However many times they're noticed, he's caught once. */
  function caught() {
    if (!on && !catching) return Promise.resolve();
    return (catching ||= startle().finally(() => (catching = null)));
  }
  async function startle() {
    const key = on;
    clearInterval(chewing);
    halo.look(-0.3, -0.1, 1500);
    halo.setState(key === 'bed' ? 'surprised' : 'flushed');
    await wait(key === 'bed' ? 500 : 350);
    if (!gone) {
      say(key, { mood: SCENES[key].wake || 'flushed', ms: 2300 });
      await wait(3400);
    }
    halo.gesture('none', 0);
    on = null;
    putAway();
    if (!gone) halo.setState('idle');
    await wait(450);
  }

  return {
    begin,
    caught,
    async visit(name) {
      begin(name);
      await wait(1700);
      await caught();
    },
    get on() {
      return !!on || !!catching;
    },
    destroy() {
      gone = true;
      on = null;
      putAway();
    },
  };
}
