/**
 * Halo's mind: what it thinks and says in the bubble next to its face, and how it reacts.
 *
 *  - Talks: lines type out letter by letter while its mouth moves.
 *  - Thinks: while an answer is on its way, thought bubbles cycle ("Hmm…", "Checking her CV…").
 *  - Nudges: when the visitor is idle it alternates between suggesting something to ask (with
 *    a button that does it) and challenging them to play: pet it, stretch its fur gently,
 *    boop it once, make it dizzy, hug it, hide from it…
 *  - Reacts to every gesture the avatar reports: boop, double boop, pet, hug, stretch (it
 *    gets worried, then angry, and furious if the fur snaps), spin, shake, stare; to the
 *    pointer leaving the page and coming back; to what is typed; to its own actions and
 *    errors; and it dozes off when nobody is around.
 *
 * createHaloMind({ halo, bubble, input, ask, interview, isBusy }) → controller
 */

import { currentMoment, MOMENTS } from './haloMoments.js';
import { listenForBlow } from './blow.js';
import { pickLine } from './haloLines.js';
import { createHaloRoom } from './haloRoom.js';
import { count } from '../../shared/visits.js';
import { t, lang } from './haloLang.js';

const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const touch = window.matchMedia?.('(hover: none)').matches ?? false;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createHaloMind({ halo, bubble, input, ask, interview, isBusy }) {
  const text = bubble.querySelector('.halo-bubble-text');
  text.dir = 'auto';
  const actions = bubble.querySelector('.halo-bubble-actions');
  const avatarEl = bubble.parentElement.querySelector('.halo-avatar');

  let typing = 0;
  let hideTimer = 0;
  let thinkTimer = 0;
  let readTimer = 0;
  let reading = 0; // a reaction is on screen until then
  let nudgeTimer = 0;
  let sleepTimer = 0;
  let active = false;
  let greeted = false;
  let leftAt = 0;
  let asked = 0;
  let nudgeIndex = 0;
  let lastSaid = 0;
  let boops = [];
  let lastPetLine = 0;
  let typedReaction = '';
  let curiousShown = false;
  let mendTimer = 0;
  let snaps = 0; // times the fur came off
  let anger = 0; // grows when the fur is pulled too hard, cools down over time
  let challenge = null; // { expect, until, onWin, onLose, timer }
  let hidden = false;
  let lastHide = 0;
  let typeStart = 0;
  let fastTypistShown = false;

  // ---- the bubble ---------------------------------------------------------------------
  function say(line, { kind = 'speech', ms = 5200, buttons = [], mood, moodMs = 1600 } = {}) {
    line = t(line);
    clearTimeout(hideTimer);
    clearInterval(typing);
    lastSaid = performance.now();
    bubble.classList.toggle('is-thought', kind === 'thought');
    bubble.classList.toggle('is-shout', kind === 'shout');
    bubble.classList.add('is-on');
    actions.replaceChildren(
      ...buttons.map((b) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'halo-bubble-btn';
        el.textContent = t(b.label);
        el.addEventListener('click', () => {
          hide();
          b.run();
        });
        return el;
      }),
    );
    if (mood) halo.setState(mood, { holdMs: moodMs });

    if (reduced) text.textContent = line;
    else {
      let i = 0;
      text.textContent = '';
      typing = setInterval(() => {
        i += 2;
        text.textContent = line.slice(0, i);
        if (kind !== 'thought') halo.speak(line[i - 1]);
        if (i >= line.length) clearInterval(typing);
      }, 28);
    }
    if (ms) hideTimer = setTimeout(hide, ms + line.length * 30);
  }
  /** One of the written lines, with its own face if it has one. */
  function sayOne(kind, mood, opts = {}) {
    const l = pickLine(kind, lang());
    say(l.text, { mood: l.mood || mood, moodMs: 2200 + l.text.length * 26, ...opts });
  }
  function hide() {
    clearInterval(typing);
    bubble.classList.remove('is-on');
  }
  const free = () => !isBusy() && !room.playing;

  // ---- challenges: Halo asks for something and watches for it ----------------------------
  function startChallenge(c) {
    endChallenge();
    say(c.ask, { mood: c.mood || 'curious', moodMs: 2000, ms: 9000 });
    challenge = {
      ...c,
      timer: setTimeout(() => {
        challenge = null;
        if (active && free()) say(pick(c.timeout || ['Too shy? That’s okay.', 'No? Fine. I’ll just float here.']), { mood: 'shy', moodMs: 1800 });
      }, 15000),
    };
  }
  function endChallenge() {
    if (challenge) clearTimeout(challenge.timer);
    challenge = null;
  }
  /** Returns true if the event completed (or broke) the current challenge. */
  function judge(event, arg) {
    if (!challenge) return false;
    const verdict = challenge.check(event, arg);
    if (!verdict) return false;
    const c = challenge;
    endChallenge();
    if (verdict === 'win') say(pick(c.win), { mood: 'happy', moodMs: 2000 });
    else say(pick(c.lose), { mood: c.loseMood || 'angry', moodMs: 2200, kind: c.loseMood === 'angry' ? 'shout' : 'speech' });
    return true;
  }

  const CHALLENGES = [
    {
      ask: touch ? 'Pet me? Slide your finger over my fur.' : 'Pet me! Move your cursor back and forth through my fur.',
      check: (e) => e === 'pet' && 'win',
      win: ['Mmm. You’re hired.', 'Hehe, perfect. Again tomorrow?'],
    },
    {
      ask: 'Grab my fur and stretch it a little. Gently!',
      gentle: true,
      check: (e, lvl) => (e === 'snap' ? 'lose' : e === 'release' && lvl > 0.2 ? 'win' : false),
      win: ['Ahh, that’s the spot.', 'Good stretch. Very professional.'],
      lose: ['I SAID GENTLY!', 'That was NOT gentle!'],
    },
    {
      ask: 'Boop my nose. Just once.',
      check: (e) => (e === 'boop' ? 'win' : e === 'doubleboop' ? 'lose' : false),
      win: ['Perfect boop. 10/10.', 'Textbook boop.'],
      lose: ['I said ONCE.'],
      loseMood: 'surprised',
    },
    {
      ask: touch ? 'Hold your finger on me. I could use a hug.' : 'Hold the click on me. I could use a hug.',
      check: (e) => e === 'hug' && 'win',
      win: ['Aww. Okay, I’m blushing.'],
      mood: 'shy',
    },
    ...(touch
      ? []
      : [
          {
            ask: 'Bet you can’t make me dizzy. Circle your cursor around me.',
            check: (e) => e === 'spin' && 'win',
            win: ['Wheee… okay, you win.', 'Whoa, two of you now.'],
          },
          {
            ask: 'Let’s play hide and seek. Move your cursor off the page.',
            check: (e) => e === 'found' && 'win',
            win: ['Found you!', 'Ha! Found you.'],
          },
        ]),
  ];

  // ---- idle nudges: alternate between "ask this" and "play with me" ----------------------
  const ASKS = [
    () => say('…wondering what you’re hiring for.', { kind: 'thought', mood: 'thinking', ms: 3600 }),
    () => say('Hiring? Paste a job description and I’ll check how she fits.', { ms: 7000, buttons: [{ label: 'Check a role', run: () => prefill('Does she fit this role? ') }] }),
    () => say('I can interview you too. Fair warning: I ask follow-ups.', { ms: 7000, mood: 'happy', buttons: [{ label: 'Interview me', run: interview }] }),
    () => say('Ask me how her algae purifier ended up in front of Egypt’s Prime Minister.', { ms: 7000, buttons: [{ label: 'Tell me', run: () => ask(t('How did Oxygreen end up in front of the Prime Minister?')) }] }),
    () => say('Want to see her best automation work? I’ll open it for you.', { ms: 7000, buttons: [{ label: 'Show me', run: () => ask(t('Show me her best automation work')) }] }),
    () => say('Leave her a message? I’ll draft it, you send it.', { ms: 7000, buttons: [{ label: 'Write one', run: () => prefill('I’d like to leave Nehal a message: ') }] }),
    () => say('…wondering what you’re building.', { kind: 'thought', mood: 'thinking', ms: 3600 }),
  ];
  let playIndex = 0;
  function prefill(value) {
    value = t(value);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.focus();
    input.setSelectionRange(value.length, value.length);
  }
  function scheduleNudge() {
    clearTimeout(nudgeTimer);
    if (!active) return;
    const wait = asked === 0 ? 10000 : 24000;
    nudgeTimer = setTimeout(() => {
      const quiet = performance.now() - lastSaid > 7000;
      if (active && quiet && free() && !challenge && !input.value.trim() && halo.state !== 'sleepy' && anger < 0.5) {
        if (nudgeIndex % 5 === 2) {
          nudgeIndex++;
          highFive();
        } else if (nudgeIndex % 5 === 4) {
          nudgeIndex++;
          sayOne('idle', 'curious', { ms: 3800 });
        } else if (nudgeIndex++ % 2 === 0) startChallenge(CHALLENGES[playIndex++ % CHALLENGES.length]);
        else ASKS[Math.floor(nudgeIndex / 2) % ASKS.length]();
      }
      scheduleNudge();
    }, wait + Math.random() * 4000);
  }

  // ---- dozing off and waking up ---------------------------------------------------------
  function poke() {
    if (halo.state === 'sleepy') say(pick(['Huh! I’m awake, I’m awake.', 'Oh! You’re back.', 'Mm? Was I snoring?']), { mood: 'surprised', moodMs: 1200 });
    clearTimeout(sleepTimer);
    if (active) {
      sleepTimer = setTimeout(() => {
        if (free() && !input.value.trim()) {
          endChallenge();
          halo.setState('sleepy');
          say('zz z…', { kind: 'thought', ms: 0 });
        }
      }, 45000);
    }
  }

  // ---- gestures -------------------------------------------------------------------------
  function cool() {
    anger = Math.max(0, anger - 0.5);
  }
  const coolTimer = setInterval(cool, 8000);

  halo.on('boop', () => {
    if (room.playing) return;
    poke();
    if (judge('boop') || isBusy()) return;
    const now = performance.now();
    boops = boops.filter((t) => now - t < 3500);
    boops.push(now);
    if (anger >= 1) return say(pick(['Don’t boop me, I’m mad at you.', 'Hmph.']), { mood: 'angry', moodMs: 1400 });
    if (boops.length >= 5) {
      boops = [];
      say(pick(['Whoa… the room is spinning.', 'Too… many… boops.']), { mood: 'dizzy', moodMs: 2600 });
    } else if (boops.length === 3) say('Okay, okay! I’m awake!', { mood: 'surprised', moodMs: 900 });
    else if (boops.length === 1) sayOne('boop', 'happy');
  });
  halo.on('doubleboop', () => {
    if (room.playing) return;
    poke();
    if (judge('doubleboop') || isBusy()) return;
    say(pick(['Double boop! Bold move.', 'Boop-boop. Respect.']), { mood: 'surprised', moodMs: 1000 });
  });
  halo.on('pet', () => {
    if (room.playing) return;
    poke();
    if (judge('pet') || isBusy()) return;
    const now = performance.now();
    if (now - lastPetLine < 6000) return;
    lastPetLine = now;
    if (anger >= 1) {
      anger = 0;
      return say('…okay. Apology accepted.', { mood: 'shy', moodMs: 2000 });
    }
    sayOne('pet', 'love');
  });
  halo.on('tickle', () => {
    if (room.playing) return;
    poke();
    if (judge('pet') || isBusy()) return;
    anger = 0;
    sayOne('tickle', 'laugh');
  });
  halo.on('poke', () => {
    if (room.playing) return;
    poke();
    if (judge('boop') || isBusy()) return;
    sayOne('poke', 'ouch');
    halo.gesture('hide', 1300);
  });
  // A high five: tap his hand quickly, or it hurts.
  let fiveTimer = 0;
  function highFive() {
    clearTimeout(fiveTimer);
    sayOne('fiveAsk', 'amazed', { moodMs: 2600, ms: 2600 });
    halo.gesture('high-five', 2600);
    fiveTimer = setTimeout(() => active && free() && sayOne('fiveMissed', 'sad'), 2600);
  }
  halo.on('five', () => {
    count('halo_moment', { halo_moment: 'high five' }, { once: true });
    clearTimeout(fiveTimer);
    sayOne('five', 'amazed');
  });
  halo.on('hug', () => {
    if (room.playing) return;
    poke();
    if (judge('hug') || isBusy()) return;
    sayOne('hug', 'love');
  });
  halo.on('stretch', (level) => {
    if (room.playing) return;
    poke();
    if (isBusy()) return;
    if (challenge?.gentle && level < 0.66) return; // stretching gently is the point of that challenge
    if (level >= 0.66) {
      anger = Math.max(anger, 0.8);
      say(pick(['STOP. That’s attached to me!', 'Too far, TOO FAR!', 'Let. Go. Of. My. Fur.']), { kind: 'shout', mood: 'angry', moodMs: 3600 });
    } else if (level >= 0.33) {
      sayOne('stretch', 'worried', { moodMs: 1600 });
    } else if (level > 0.05) {
      say(pick(['Hey… what are you doing?', 'Uh. Hello?']), { mood: 'surprised', moodMs: 1200 });
    }
  });
  halo.on('release', (level) => {
    if (room.playing) return;
    if (judge('release', level) || isBusy()) return;
    if (level >= 0.66) say(pick(['Hmph. Don’t do that again.', 'My poor fur…']), { mood: 'angry', moodMs: 1800 });
    else if (level >= 0.33) say('Phew. Boing.', { mood: 'happy', moodMs: 1200 });
    else say('…boing!', { mood: 'happy', moodMs: 1000 });
  });
  const room = createHaloRoom({
    avatar: avatarEl,
    halo,
    shift: 0.05,
    doorAt: 0.78,
    say: (kind, { mood, ms }) => {
      sayOne(kind, mood, { ms, moodMs: 0 });
      if (mood) halo.setState(mood);
    },
    sign: () => (lang() === 'ar' ? 'ممنوع\nاللمس' : 'do not\ndisturb'),
  });
  halo.on('snap', () => {
    if (room.playing) return;
    anger = 1.5;
    snaps++;
    clearTimeout(mendTimer);
    if (snaps % 3) mendTimer = setTimeout(() => !room.playing && halo.gather(1300).then(() => !room.playing && halo.regrow(2600)), 16000);
    if (snaps % 3 === 0) {
      endChallenge();
      room.play();
      return;
    }
    if (judge('snap')) return;
    if (snaps > 1 && snaps % 2 === 0) return sayOne('snapAgain', 'rage', { kind: 'shout', ms: 3200 });
    sayOne('snap', 'rage', { kind: 'shout', moodMs: 3800, ms: 3000 });
    // and he does tell her
    if (snaps === 1) setTimeout(() => active && free() && snaps < 3 && sayOne('told', 'huff', { ms: 3600 }), 5000);
  });
  halo.on('spin', () => {
    if (room.playing) return;
    poke();
    if (judge('spin') || isBusy()) return;
    sayOne('spin', 'dizzy');
  });
  halo.on('shake', () => {
    if (room.playing) return;
    poke();
    if (judge('shake') || isBusy()) return;
    sayOne('shake', 'surprised');
  });
  halo.on('dusty', () => {
    if (isBusy() || !free()) return;
    say('I’m getting dusty… Blow it off?', {
      ms: 12000,
      mood: 'sleepy',
      moodMs: 3000,
      buttons: [
        {
          label: 'Blow (uses your mic)',
          run: async () => {
            say('Blow on your microphone!', { ms: 9000, mood: 'curious', moodMs: 9000 });
            if (await listenForBlow()) halo.blow();
            else say(touch ? 'Couldn’t hear you. Stroke my fur instead!' : 'Couldn’t hear you. Wiggle your cursor over me instead!', { ms: 4200 });
          },
        },
      ],
    });
  });
  halo.on('sneeze', () => say(pick(['ACHOO! …Thanks, much better.', 'Ah… ah… CHOO! Squeaky clean.']), { mood: 'happy', moodMs: 1600 }));
  let lastBored = -Infinity;
  halo.on('bored', () => {
    if (performance.now() - lastBored < 90000 || isBusy() || !free()) return;
    lastBored = performance.now();
    sayOne('bored', 'bored', { kind: 'thought', ms: 3800 });
  });
  halo.on('stare', () => {
    if (judge('stare') || isBusy() || !free()) return;
    sayOne('stare', 'sly');
  });

  // Pointer near: a curious look (once). Leaving the page and coming back: hide and seek.
  function onPointer(e) {
    if (hidden) {
      hidden = false;
      if (active && !judge('found') && free() && performance.now() - lastHide > 1500) say(pick(['There you are!', 'Found you!']), { mood: 'surprised', moodMs: 1200 });
    }
    poke();
    if (curiousShown || isBusy() || challenge) return;
    const b = avatarEl.getBoundingClientRect();
    const d = Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2));
    if (d < b.width * 0.9 && halo.state === 'idle') {
      curiousShown = true;
      say(pick(['Oh? Hello there.', 'Hmm? Need something?']), { mood: 'curious', moodMs: 1800 });
    }
  }
  function onOut(e) {
    if (e.relatedTarget || !active) return;
    const now = performance.now();
    if (now - lastHide < 20000 && !challenge) return;
    hidden = true;
    lastHide = now;
    if (free()) say('Where’d you go…?', { kind: 'thought', mood: 'curious', moodMs: 6000, ms: 0 });
  }
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('mouseout', onOut);

  // What the visitor types.
  let typeTimer = 0;
  function onType() {
    poke();
    const now = performance.now();
    if (!typeStart || input.value.length < 2) typeStart = now;
    const cps = input.value.length / Math.max(0.5, (now - typeStart) / 1000);
    clearTimeout(typeTimer);
    typeTimer = setTimeout(() => {
      const v = input.value.toLowerCase();
      let key = '';
      let line = '';
      let mood = 'listening';
      if (v.length > 400) [key, line, mood] = ['long', 'That’s a long one. I’ll read every word.', 'surprised'];
      else if (/\b(job|role|hiring|position|vacancy|recruit)/.test(v)) [key, line] = ['role', 'Ooh, a role? Paste the whole description if you have it.'];
      else if (/interview/.test(v)) [key, line] = ['interview', 'An interview? I’m ready when you are.'];
      else if (/\b(salary|money|pay)\b/.test(v)) [key, line, mood] = ['pay', 'Hmm, that one’s for Nehal herself.', 'shy'];
      else if (/\b(sorry|apolog)/.test(v) && anger > 0) [key, line, mood] = ['sorry', 'Hmph. …Fine. Apology accepted.', 'shy'];
      else if (/\b(hi|hello|hey)\b/.test(v)) [key, line, mood] = ['hi', 'Hi! Ask me anything.', 'happy'];
      else if (!fastTypistShown && v.length > 25 && cps > 9) {
        fastTypistShown = true;
        [key, line, mood] = ['fast', 'Whoa, fast typist.', 'surprised'];
      }
      if (key === 'sorry') anger = 0;
      if (line && key !== typedReaction) {
        typedReaction = key;
        say(line, { mood, moodMs: 1400, ms: 3800 });
      }
    }, 650);
  }
  input.addEventListener('input', onType);

  function greeting() {
    const h = new Date().getHours();
    const hello = h < 5 ? 'Up late? Me too.' : h < 12 ? 'Good morning!' : h < 18 ? 'Good afternoon!' : 'Good evening!';
    const today = MOMENTS[currentMoment()];
    return `${t(hello)} ${today ? `${t(today.line)} ` : ''}${t('I’m Halo. Ask me anything about Nehal, or poke me.')}`;
  }

  // ---- hooks for the chat ---------------------------------------------------------------
  const THOUGHTS = ['Hmm…', 'Checking her CV…', 'Looking through her projects…', 'Connecting the dots…', 'Almost there…'];
  return {
    activate() {
      active = true;
      const away = leftAt ? performance.now() - leftAt : 0;
      if (!greeted) {
        greeted = true;
        setTimeout(() => {
          if (!active || !free()) return;
          halo.gesture('wave', 2200);
          say(greeting());
        }, 700);
      } else if (away > 20000) {
        setTimeout(() => {
          if (!active || !free()) return;
          halo.gesture('wave', 2000);
          say(pick(['You came back!', 'Oh, hi again!']));
        }, 500);
      }
      poke();
      scheduleNudge();
    },
    deactivate() {
      active = false;
      clearTimeout(readTimer);
      leftAt = performance.now();
      clearTimeout(nudgeTimer);
      clearTimeout(sleepTimer);
      endChallenge();
      hide();
    },
    /** A line from outside (the game uses it to narrate). */
    say: (line, mood) => say(line, { mood, ms: 6500 }),
    thinking(first = '') {
      asked++;
      typedReaction = '';
      typeStart = 0;
      endChallenge();
      poke();
      let i = 0;
      // a reaction to what they said is spoken, and stays long enough to be read
      if (first) say(first, { ms: 0 });
      else say(THOUGHTS[0], { kind: 'thought', ms: 0 });
      clearInterval(thinkTimer);
      clearTimeout(readTimer);
      reading = first ? performance.now() + 1500 + first.length * 26 : 0;
      thinkTimer = setInterval(() => performance.now() > reading && say(THOUGHTS[++i % THOUGHTS.length], { kind: 'thought', ms: 0 }), 1500);
    },
    answering() {
      clearInterval(thinkTimer);
      clearTimeout(readTimer);
      const left = reading - performance.now();
      if (left > 0) readTimer = setTimeout(hide, left);
      else hide();
    },
    acted(tool) {
      clearInterval(thinkTimer);
      const lines = {
        open_on_site: 'Opened it for you. Have a look!',
        assess_fit: 'There’s the fit card. Honest gaps included.',
        contact_nehal: 'Drafted! You just hit send.',
        start_mock_interview: 'Interview mode. Deep breath, you’ve got this.',
        design_automation: 'To the chalkboard! Watch me draw it.',
      };
      if (lines[tool]) say(lines[tool], { mood: 'happy', moodMs: 1800 });
    },
    failed() {
      clearInterval(thinkTimer);
      say(pick(['Ouch, something got tangled. Try again?', 'Hmm, my signal dropped. One more time?']), { mood: 'error', moodMs: 2600 });
    },
    done() {
      clearInterval(thinkTimer);
      poke();
      scheduleNudge();
    },
    destroy() {
      this.deactivate();
      clearInterval(thinkTimer);
      clearInterval(coolTimer);
      clearTimeout(typeTimer);
      clearTimeout(fiveTimer);
      room.destroy();
      clearTimeout(mendTimer);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('mouseout', onOut);
      input.removeEventListener('input', onType);
    },
  };
}
