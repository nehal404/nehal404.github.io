/**
 * How Halo takes being played with, wherever he is: petted, tickled, hugged, stretched, spun,
 * stared at, left hanging. Each reaction is a line from haloLines.js and a face.
 *
 * createHaloPlay({ halo, speak, can, lang, poke }) → { react, highFive, destroy }
 *   speak(text, { mood, ms, shout })   shows the bubble and sets the face
 *   can()                              may he talk now?
 *   room                               { avatar, shift, doorAt }: where his door goes (haloRoom.js)
 *   poke                               react to a finger in the eye (only where he is big enough)
 */
import { pickLine } from './haloLines.js';
import { createHaloRoom } from './haloRoom.js';
import { count } from '../../shared/visits.js';

const HANGING = 2600; // how long he holds his hand up before it hurts

export function createHaloPlay({ halo, speak, can = () => true, lang = () => 'en', poke = false, room: place = null }) {
  let snaps = 0;
  let fiveTimer = 0;
  let toldTimer = 0;
  let lastPet = -Infinity;
  let mendTimer = 0;
  const room = place && createHaloRoom({
    ...place,
    halo,
    say: (kind, { mood, ms }) => {
      const l = pickLine(kind, lang());
      speak(l.text, { mood, ms });
      if (mood) halo.setState(l.mood || mood);
    },
    sign: () => (lang() === 'ar' ? 'ممنوع\nاللمس' : 'do not\ndisturb'),
  });

  function react(kind, mood, { ms = 2600, holdMs = 2400, shout = false, always = false } = {}) {
    if (room?.playing || (!always && !can())) return false;
    const l = pickLine(kind, lang());
    speak(l.text, { mood: l.mood || mood, ms, shout });
    if (l.mood || mood) halo.setState(l.mood || mood, { holdMs: holdMs + l.text.length * 26 });
    return true;
  }

  halo.on('pet', () => {
    if (performance.now() - lastPet < 5000) return;
    lastPet = performance.now();
    react('pet', 'love');
  });
  halo.on('tickle', () => react('tickle', 'laugh'));
  halo.on('hug', () => react('hug', 'love'));
  halo.on('stretch', (level) => {
    if (level >= 0.5) react('stretch', 'worried', { ms: 1500, holdMs: 1000 });
  });
  halo.on('snap', (left) => {
    clearTimeout(toldTimer);
    clearTimeout(mendTimer);
    if (room?.playing) return;
    snaps++;
    // the third handful, or too little left to hide it: that's all of it
    if (room && (left < 0.25 || snaps % 3 === 0)) {
      snaps = 0;
      room.play();
      return;
    }
    // otherwise he sticks it back on once things calm down
    mendTimer = setTimeout(async () => {
      if (room?.playing) return;
      await halo.gather(1300);
      react('gather', 'sad', { ms: 1400 });
      await new Promise((r) => setTimeout(r, 1300));
      if (!room?.playing) halo.regrow(2600);
    }, 16000);
    if (snaps > 1 && snaps % 2 === 0) {
      react('snapAgain', 'rage', { ms: 3000, shout: true, always: true });
      return;
    }
    react('snap', 'rage', { ms: 2600, shout: true, always: true });
    // and he does tell her
    if (snaps === 1) toldTimer = setTimeout(() => react('told', 'huff', { ms: 3200 }), 4600);
  });
  halo.on('spin', () => react('spin', 'dizzy'));
  halo.on('shake', () => react('shake', 'surprised'));
  halo.on('stare', () => react('stare', 'sly'));
  if (poke) {
    halo.on('poke', () => {
      if (react('poke', 'ouch', { holdMs: 900 })) halo.gesture('hide', 1300);
    });
  }
  halo.on('rubbed', (left) => {
    if (!left) react('rubbedLast', 'surprised');
    else if (Math.random() < 0.35) react('rubbed', 'laugh', { ms: 1200, holdMs: 700 });
  });

  /** Puts his hand up. Tap it quickly, or it hurts. */
  function highFive() {
    if (room?.playing || !can()) return false;
    const l = pickLine('fiveAsk', lang());
    clearTimeout(fiveTimer);
    speak(l.text, { mood: 'amazed', ms: HANGING });
    halo.setState('amazed', { holdMs: HANGING });
    halo.gesture('high-five', HANGING);
    fiveTimer = setTimeout(() => {
      fiveTimer = 0;
      react('fiveMissed', 'sad', { ms: 2800, holdMs: 2600, always: true });
    }, HANGING);
    return true;
  }
  halo.on('five', () => {
    count('halo_moment', { halo_moment: 'high five' }, { once: true });
    clearTimeout(fiveTimer);
    fiveTimer = 0;
    react('five', 'amazed', { always: true });
  });

  return {
    react,
    highFive,
    get waiting() {
      return fiveTimer !== 0;
    },
    /** Off to his room, whatever is left of him. */
    goBald: () => room?.play(),
    get busy() {
      return !!room?.playing;
    },
    destroy() {
      room?.destroy();
      clearTimeout(mendTimer);
      clearTimeout(fiveTimer);
      clearTimeout(toldTimer);
    },
  };
}
