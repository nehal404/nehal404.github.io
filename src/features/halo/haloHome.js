/**
 * Halo has a life when nobody is looking. Come in late and he's in bed; come back after a while
 * and he's cooking, in the bath, at the gym, losing a game… and you've caught him at it.
 *
 * createHaloHome({ avatar, halo, say }) → { begin, caught, visit, join, leave, on, along, destroy }
 *   begin(scene)   starts doing something (a key of SCENES, or his own pick)
 *   caught()       somebody is here: he's startled, says so, and puts it away. Resolves when done
 *   visit()        both, for somebody walking in
 *   join(scene)    does something alongside the visitor (popcorn while a film plays); nobody is
 *                  startled, and leave() ends it quietly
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
      <rect x="9" y="30" width="82" height="38" rx="15" fill="#1f5c66" ${line}/><path d="M15 38q6 5 2 13M85 38q-6 5-2 13" stroke="#3f8b96" stroke-width="1" fill="none"/>`,
    front: `<g class="breathe"><path d="M7 95V72q0-9 10-9 16 5 33 1t33-1q10 0 10 9v23z" fill="#31407a" ${line}/><path d="M7 74q0-11 10-11 16 5 33 1t33-1q10 0 10 11-14 5-26 1t-27 1-33-2z" fill="#8ea2e0" ${line}/>
      ${[[20, 84], [36, 89], [50, 82], [66, 88], [81, 83]].map(([x, y]) => `<path d="M${x} ${y - 3}l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#ffe08a"/>`).join('')}</g>`,
  },
  tidy: {
    bits: ['sick', 'proud', 'scratch', 'eyeroll'],
    mood: 'focus',
    gesture: 'hold-right',
    back: `<g ${line}><path d="M3 94V76h22v18z" fill="#a9794a"/><path d="M3 76l4-6h22l-4 6z" fill="#c4925d"/><path d="M8 72l3-9 5 1-2 9M17 73l1-12 6 2-2 11" fill="#f4f4f5"/></g>`,
    front: `<g class="sway" ${line}><path d="M87 24l-1 46" stroke="#0b0b0f" stroke-width="3.6"/><path d="M87 24l-1 46" stroke="#d8a566" stroke-width="2"/><path d="M80 69h12l3 21q-9 4-18 0z" fill="#e9c46a"/><path d="M80 73h12M82 78l-1 12M86 78v13M90 78l1 12" fill="none" stroke="#8a6420" stroke-width=".9"/></g>
      ${[[66, 93], [70, 91.5], [62, 91.8], [58, 93.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#b9b4ad"/>`).join('')}`,
  },
  cook: {
    bits: ['yuck', 'thinking', 'love', 'hot', 'proud'],
    mood: 'focus',
    gesture: 'hold-right',
    back: '',
    front: `<g ${line}><path d="M33 13q-9-1-7-9 2-6 9-4 4-7 14-6 11-1 14 6 8-1 9 5 1 7-7 8v9H33z" transform="translate(0 3)" fill="#fff"/><path d="M33 19h32" stroke="#c9ccd6" fill="none"/></g>
      ${steam}<g class="stir"><path d="M86 52L60 76" stroke="#0b0b0f" stroke-width="3.8" stroke-linecap="round"/><path d="M86 52L60 76" stroke="#d8a566" stroke-width="2.2" stroke-linecap="round"/></g>
      <g ${line}><path d="M27 74h46v11q0 6-7 6H34q-7 0-7-6z" fill="#c23b3b"/><ellipse cx="50" cy="74" rx="23" ry="3.6" fill="#f2a65a"/><path d="M27 78h-5M73 78h5" stroke-width="3.2"/></g>
      <g class="flick"><path d="M38 97q-3-3 0-6 1 2 2 1 1 3-2 5zM50 98q-4-3 0-7 1 2 3 1 1 4-3 6zM62 97q-3-3 0-6 1 2 2 1 1 3-2 5z" fill="#ffb03a"/></g>`,
  },
  eat: {
    bits: ['love', 'hot', 'joy', 'calm'],
    free: true,
    mood: 'happy',
    gesture: 'carry',
    chew: true,
    back: '',
    front: `${steam}<g ${line}><path d="M40 72q3-6 8-4t9-1 6 5z" fill="#ffe08a"/><path d="M43 71q4-4 7 0m1 0q4-4 7 0" fill="none" stroke="#c98d1f"/><path d="M31 72h38q0 15-12 17v3H43v-3q-12-2-12-17z" fill="#2f6f8f"/><path d="M32 77q18 4 36 0" fill="none" stroke="#ffe08a" stroke-width="1.8"/></g>
      <g class="stir"><path d="M60 71L79 47M56 71L74 45" stroke="#0b0b0f" stroke-width="2.8" stroke-linecap="round"/><path d="M60 71L79 47M56 71L74 45" stroke="#d2643c" stroke-width="1.5" stroke-linecap="round"/></g>`,
  },
  study: {
    bits: ['thinking', 'yawn', 'mindblown', 'scratch', 'inspect'],
    free: true,
    mood: 'nerd',
    gesture: 'carry',
    down: true,
    back: `<g ${line}><path d="M1 94v-7h27v7z" fill="#31407a"/><path d="M4 87v-6h24v6z" fill="#c23b3b"/><path d="M2 81v-6h22v6z" fill="#e9c46a"/><path d="M7 75l4-9 11 2-2 7z" fill="#5f8f6b"/></g>`,
    front: `<g ${line}><path d="M50 77q-12-6-25-2v16q13-4 25 2 12-6 25-2V75q-13-4-25 2z" fill="#f4f4f5"/><path d="M50 77v16" fill="none"/><path d="M30 80q8-2 15 1M30 84q8-2 15 1M55 81q8-3 15-1M55 85q8-3 15-1" fill="none" stroke="#9aa0b0" stroke-width=".9"/><path class="page" d="M50 77q12-6 24-3v14q-12-3-24 3z" fill="#fff" stroke-width=".7"/></g>`,
  },
  bath: {
    bits: ['giggle', 'happy', 'kiss', 'surprised'],
    free: true,
    mood: 'calm',
    back: '',
    front: `<g ${line}><path d="M8 66h84q-1 27-16 27H24Q9 93 8 66z" fill="#7fb4c9"/><path d="M5 66h90" stroke="#0b0b0f" stroke-width="5"/><path d="M5 66h90" stroke="#b5dbe8" stroke-width="3"/><path d="M22 93l-3 5M78 93l3 5" stroke-width="3"/></g>
      <g stroke="#8fb7e8" stroke-width=".7" fill="#fff">${[[16, 62, 5], [25, 60, 6.5], [35, 62, 5], [44, 61, 6], [55, 62, 5.5], [65, 60, 6.5], [83, 62, 5], [30, 56, 4], [60, 56, 4], [88, 60, 3.5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
      <g class="stir" ${line}><path d="M68 59q1-6 7-6 1-5 5.5-5t5 5q0 3-3 4 2 5-4 6-9 1-10.5-4z" fill="#ffd23f"/><path d="M85.5 52l4 1-4 1.800z" fill="#ff8c1a"/><circle cx="81.5" cy="51.5" r=".9" fill="#0b0b0f"/></g>
      ${[[20, 40, 2.2], [79, 34, 1.7], [86, 42, 2.6], [12, 48, 1.6]].map(([x, y, r]) => `<circle class="steam" cx="${x}" cy="${y}" r="${r}" fill="rgba(190,220,255,.35)" stroke="#fff" stroke-width=".6"/>`).join('')}`,
  },
  music: {
    bits: ['joy', 'cool', 'love', 'laugh'],
    free: true,
    mood: 'happy',
    back: '',
    front: `<g ${line}><path d="M18 47C16 2 84 2 82 47" fill="none" stroke="#0b0b0f" stroke-width="5.6"/><path d="M18 47C16 2 84 2 82 47" fill="none" stroke="#e85d75" stroke-width="3.4"/><rect x="11" y="39" width="12" height="20" rx="5.5" fill="#e85d75"/><rect x="77" y="39" width="12" height="20" rx="5.5" fill="#e85d75"/><path d="M15 44v10M85 44v10" stroke="#ffb3c1" stroke-width="1.6"/></g>
      ${[[8, 24, '♪', '#ffe08a'], [88, 20, '♫', '#a0d6ff'], [95, 36, '♪', '#ffb3c1'], [2, 40, '♫', '#b0eec4']].map(([x, y, n, c]) => `<text class="steam" x="${x}" y="${y}" font-size="11" fill="${c}">${n}</text>`).join('')}`,
  },
  gym: {
    bits: ['effort', 'hot', 'proud', 'scream'],
    mood: 'effort',
    gesture: 'pull',
    back: '',
    front: `<g class="lift" ${line}><path d="M8 22h84" stroke="#0b0b0f" stroke-width="4.2"/><path d="M8 22h84" stroke="#cfd4e0" stroke-width="2.4"/><rect x="9" y="8" width="6" height="28" rx="2" fill="#31407a"/><rect x="16" y="12" width="4.5" height="20" rx="1.8" fill="#c23b3b"/><rect x="85" y="8" width="6" height="28" rx="2" fill="#31407a"/><rect x="79.5" y="12" width="4.5" height="20" rx="1.8" fill="#c23b3b"/></g>`,
  },
  game: {
    bits: ['rage', 'joy', 'scream', 'starstruck', 'grimace'],
    mood: 'focus',
    gesture: 'carry',
    down: true,
    back: '',
    front: `<g class="jolt" ${line}><path d="M29 72q21-6 42 0 8 4 9 16 0 8-6 7-4-1-9-9H35q-5 8-9 9-6 1-6-7 1-12 9-16z" fill="#2b2f3f"/><path d="M36 75v8M32 79h8" stroke="#f4f4f5" stroke-width="2.6"/><circle cx="64" cy="76" r="1.9" fill="#ffd23f"/><circle cx="68" cy="79.5" r="1.9" fill="#e85d75"/><circle cx="60" cy="79.5" r="1.9" fill="#5ac8ff"/><circle cx="64" cy="83" r="1.9" fill="#8ce86a"/><path d="M47 77h2.500M51 77h2.5" stroke="#8a90a6" stroke-width="1.6"/></g>
      <text class="steam" x="82" y="38" font-size="8" font-weight="800" fill="#ffd23f">+1</text><text class="steam" x="8" y="34" font-size="8" font-weight="800" fill="#e85d75">K.O.</text>`,
  },
  paint: {
    bits: ['inspect', 'proud', 'thinking', 'love'],
    mood: 'focus',
    gesture: 'hold-right',
    back: `<g ${line}><path d="M14 40L4 97M18 40l11 57M16 40v46" stroke="#0b0b0f" stroke-width="4"/><path d="M14 40L4 97M18 40l11 57M16 40v46" stroke="#a9794a" stroke-width="2.2"/><rect x="-6" y="44" width="38" height="33" rx="1.5" fill="#f7f3e8"/><circle cx="13" cy="61" r="8.5" fill="#fff" stroke="#9aa0b0"/><path d="M5 55l-3-4M9 52l-2-5M14 51v-5M19 53l3-4M22 58l5-2M22 64l5 2M4 64l-5 2" stroke="#9aa0b0"/><circle cx="10.5" cy="60" r="1" fill="#0b0b0f"/><circle cx="15.5" cy="60" r="1" fill="#0b0b0f"/><path d="M10 64q3 2.5 6 0" fill="none"/><path d="M27 48l1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2-1.5-1.5 2-.3z" fill="#ffd23f" stroke-width=".5"/></g>`,
    front: `<g ${line}><path d="M31 17q-3-9 14-11 22-3 25 7 1 5-8 5-17-3-31-1z" fill="#c23b3b"/><path d="M50 6l1-4" stroke-width="2.2"/></g>
      <g class="stir" ${line}><path d="M87 53L76 37" stroke="#0b0b0f" stroke-width="3.4"/><path d="M87 53L76 37" stroke="#d8a566" stroke-width="1.9"/><path d="M77.5 39.500l-6.5-7 1.5-3.5 6.5 7.500z" fill="#5ac8ff"/></g>`,
  },
  code: {
    bits: ['thinking', 'rage', 'mindblown', 'joy', 'scratch', 'eyeroll'],
    free: true,
    mood: 'nerd',
    gesture: 'carry',
    down: true,
    back: '',
    front: `<g ${line}><path d="M27 64h46q2.5 0 2.5 2.500V90h-51V66.500Q24.5 64 27 64z" fill="#c9cedb"/><path d="M18 90h64l2 4.500H16z" fill="#e6e9f1"/><circle cx="50" cy="77" r="4.6" fill="#fff" stroke="#9aa0b0"/><path d="M50 70.500v-2M50 85.500v-2M43.5 77h-2M58.5 77h-2" stroke="#fff"/></g>
      ${[[12, 40, '{ }', '#a0d6ff'], [82, 34, '404', '#ff8080'], [88, 48, '</>', '#b0eec4'], [6, 54, '???', '#ffe08a']].map(([x, y, n, c]) => `<text class="steam" x="${x}" y="${y}" font-size="7.5" font-family="monospace" font-weight="700" fill="${c}">${n}</text>`).join('')}`,
  },
  plant: {
    bits: ['kiss', 'giggle', 'starstruck', 'plead'],
    free: true,
    mood: 'love',
    gesture: 'carry',
    back: '',
    front: `<g class="sway2" ${line}><path d="M50 78q-1-9 1-15" fill="none" stroke="#0b0b0f" stroke-width="3.6"/><path d="M50 78q-1-9 1-15" fill="none" stroke="#5fae6b" stroke-width="2"/><path d="M50 74q-9 0-10-7 9-1 10 7zM50.5 71q8 0 9.5-7-9-1-9.5 7z" fill="#6fc47c"/><g fill="#ffb3c1">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="51" cy="57.5" rx="2.9" ry="4.2" transform="rotate(${a} 51 62)"/>`).join('')}</g><circle cx="51" cy="62" r="2.6" fill="#ffd23f"/></g>
      <g ${line}><path d="M38 78h24l-3 16H41z" fill="#c4703f"/><path d="M36 77h28v4.500H36z" fill="#d98452"/><circle cx="46.5" cy="87" r=".9" fill="#0b0b0f"/><circle cx="53.5" cy="87" r=".9" fill="#0b0b0f"/><path d="M48 89.500q2 1.6 4 0" fill="none"/></g>`,
  },
  movie: {
    mood: 'watch',
    gesture: 'bucket',
    screen: true, // he looks at it, not around
    bits: ['snack', 'snack', 'toss', 'snack', 'throw', 'snack', 'scratch', 'amazed', 'snack', 'laugh', 'toss', 'scream', 'sob', 'love'],
    back: '',
    front: `<g ${line}><path d="M32 73h36l-4 22H36z" fill="#f4f4f5"/><path d="M38.5 73l2 22h4.500l-1-22zM50 73v22h4.800l.8-22zM61.5 73l-2.5 22H64l4-22z" fill="#c23b3b" stroke="none"/><path d="M32 73h36l-4 22H36z" fill="none"/>${[[35, 71], [41, 69], [47, 71], [53, 68.5], [59, 70.5], [65, 71], [44, 66], [56, 65.5], [50, 64.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.7" fill="#fff3cf" stroke-width=".7"/>`).join('')}</g>
      <g ${line} transform="translate(-1.5 -3) translate(50 48) scale(.86 .82) translate(-50 -48)"><path d="M31 43h38v8q0 5-7 5t-9-6q-3-2-6 0-2 6-9 6t-7-5z" fill="#fff"/><path d="M34 45.500h13q0 8-6 8t-7-4z" fill="#e8364f" fill-opacity=".86"/><path d="M53 45.500h13v4q-1 4-7 4t-6-8z" fill="#2a7be0" fill-opacity=".86"/></g>`,
  },
  yoga: {
    bits: ['peek', 'angel', 'asleep', 'giggle'],
    free: true,
    mood: 'calm',
    float: true,
    back: `<g ${line}><path d="M4 93q46-7 92 0l-4 5q-42-5-84 0z" fill="#7a5bb5"/></g>`,
    front: `<g ${line}><rect x="5" y="82" width="7" height="11" rx="1" fill="#f7f3e8"/><rect x="88" y="80" width="7" height="13" rx="1" fill="#f7f3e8"/></g><g class="flick" fill="#ffb03a"><path d="M8.5 81.500q-3-3 0-7 3 4 0 7z"/><path d="M91.5 79.500q-3-3 0-7 3 4 0 7z"/></g>
      <text class="steam" x="78" y="28" font-size="8" fill="#d9ccff">ommm</text>`,
  },
};
/** Everything he gets up to, apart from sleeping. */
export const HOME_SCENES = Object.keys(SCENES).filter((k) => k !== 'bed');

export function createHaloHome({ avatar, halo, say }) {
  let on = null; // the scene he's in
  let along = false; // he's doing it together with the visitor
  let layers = [];
  let chewing = 0;
  let lastScene = '';
  let gone = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Dealt like a deck: he does everything once before he repeats himself. Late at night whoever
  // walks in first finds him in bed.
  let deck = [];
  function choose(arriving) {
    const forced = new URLSearchParams(location.search).get('home'); // ?home=bath shows one scene
    if (SCENES[forced]) return forced;
    const h = new Date().getHours();
    if (arriving && (h >= 23 || h < 6)) return 'bed';
    if (!deck.length) deck = [...HOME_SCENES].sort(() => Math.random() - 0.5);
    if (deck[deck.length - 1] === lastScene) deck.reverse();
    return deck.pop();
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
  function begin(name, arriving = false) {
    if (on || gone) return;
    const key = SCENES[name] ? name : choose(arriving);
    const s = SCENES[key];
    on = lastScene = key;
    avatar.classList.add('halo-at-home');
    avatar.dataset.doing = key;
    avatar.classList.toggle('is-floating', !!s.float);
    layer(s.back, true);
    layer(s.front, false);
    requestAnimationFrame(() => requestAnimationFrame(() => layers.forEach((l) => l.classList.add('is-on'))));
    halo.setState(s.mood);
    if (s.gesture) halo.gesture(s.gesture, 1e7);
    bitAt = performance.now() + 1300;
    chewing = setInterval(() => {
      if (s.chew && Math.random() < 0.7) halo.speak(Math.random() < 0.5 ? 'a' : 'm');
      if (s.screen && halo.state === 'watch') halo.look(...(window.innerWidth <= 760 ? [Math.sin(performance.now() / 900) * 0.2, -0.3] : [-0.45, -0.1]), 400);
      bit(s);
      if (s.down) halo.look(Math.sin(performance.now() / 700) * 0.4, 1, 400);
      // after he has said or felt something, back to what he was doing
      if (halo.state === 'idle' && !catching) {
        halo.setState(s.mood);
        if (s.gesture) halo.gesture(s.gesture, 1e7);
      }
    }, 260);
  }
  // Nobody sits still: every few seconds he does something that belongs to the scene.
  let bitAt = 0;
  let bitNo = 0;
  function bit(s) {
    const now = performance.now();
    if (!s.bits || catching || now < bitAt || halo.state !== s.mood) return;
    const b = s.bits[bitNo++ % s.bits.length];
    if (b === 'snack' || b === 'toss' || b === 'throw') {
      halo.popcorn(b);
      bitAt = now + 2000;
      setTimeout(() => on && SCENES[on] === s && !catching && halo.state === s.mood && now + 1500 < performance.now() && halo.gesture(s.gesture, 1e7), 1750);
      return;
    }
    if (b === 'scratch') halo.gesture('scratch', 1500);
    else {
      halo.setState(b, { holdMs: 1700 });
      if (s.free) halo.gesture('none', 0); // both hands for the feeling
    }
    bitAt = now + 2900 + Math.random() * 1200;
    if (b === 'scratch') setTimeout(() => on && SCENES[on] === s && !catching && halo.state === s.mood && halo.gesture(s.gesture || 'none', 1e7), 1500);
  }
  function putAway() {
    delete avatar.dataset.doing;
    clearInterval(chewing);
    const old = layers;
    layers = [];
    old.forEach((l) => l.classList.remove('is-on'));
    setTimeout(() => {
      old.forEach((l) => l.remove());
      if (!on) avatar.classList.remove('halo-at-home', 'is-floating');
    }, 400);
  }
  let catching = null;
  /** However many times they're noticed, he's caught once. */
  function caught() {
    if (along || (!on && !catching)) return Promise.resolve();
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

  function join(key) {
    if (on || catching || !SCENES[key]) return false;
    begin(key);
    along = true;
    return true;
  }
  /** quiet: something bigger has taken over his face and hands already. */
  function leave(quiet = false) {
    if (!along) return;
    along = false;
    on = null;
    putAway();
    if (quiet) return;
    halo.gesture('none', 0);
    halo.setState('idle');
  }

  return {
    begin,
    caught,
    join,
    leave,
    get along() {
      return along ? on : null;
    },
    async visit(name) {
      begin(name, true);
      await wait(1700);
      await caught();
    },
    get on() {
      return !!on || !!catching;
    },
    destroy() {
      gone = true;
      along = false;
      on = null;
      putAway();
    },
  };
}
