// The page-wide particle stage: one fixed canvas behind every section. Scroll morphs the
// light between forms (Igloo-style):
//
//   0  hero      the name, in .name-slot
//   1  about     the portrait, in .portrait-slot
//   2  the rest  sparse drifting dust
//
// Each transition is tied to a ScrollTrigger: progress 0 -> 1 while the About section
// scrolls in, 1 -> 2 while it scrolls out.

import { ParticleField, textShape, imageShape, ambientShape, depthCloud } from '../shared/particles.js';
import { ScrollTrigger, reducedMotion } from './scroll.js';
import { SITE } from '../data/site.js';

export function createStage() {
  const nameSlot = document.querySelector('#home-section .name-slot');
  const portraitSlot = document.querySelector('#about-section .portrait-slot');
  const about = document.getElementById('about-section');
  if (!nameSlot || !portraitSlot || !about) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'particle-stage';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const field = new ParticleField(canvas, { flow: true });
  field.setShapes([
    textShape({ anchor: nameSlot }),
    // Outline only: the real photo sits on top of the canvas, so the light traces the
    // silhouette and glows out from behind it, and never covers the face.
    imageShape({
      anchor: portraitSlot,
      src: SITE.profileImage.srcset.split(', ').pop().split(' ')[0],
      rim: 1,
      emit: 8,
      emitJitter: 0.9,
      bright: 0.78,
    }),
    ambientShape(),
  ]);
  // On a phone, these two are where a finger can play with the light.
  field.playOn(nameSlot.closest('.home-name'));
  field.playOn(portraitSlot.closest('.about-portrait'));
  // A slowly turning 3D cloud of light behind the portrait; the cursor tilts it. It
  // fades in with the portrait and out as the About section leaves.
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  field.addLayer(depthCloud({
    anchor: portraitSlot,
    count: coarse ? 800 : 1500,
    visibility: (f) => 1 - Math.abs(f.progress - 1) * 1.8,
  }));

  const parts = { in: 0, out: 0 };
  const update = () => {
    const p = parts.in + parts.out;
    field.setProgress(p);
    // The cursor ball is part of the name and the portrait; over the rest of the page
    // it would only get in the way of reading.
    field.interactive = p < 1.5;
    if (reducedMotion) field.renderFrame();
  };
  ScrollTrigger.create({
    trigger: about,
    start: 'top 80%',
    end: 'top 20%',
    onUpdate: (st) => { parts.in = st.progress; update(); },
  });
  ScrollTrigger.create({
    trigger: about,
    start: 'bottom 70%',
    end: 'bottom 10%',
    onUpdate: (st) => { parts.out = st.progress; update(); },
  });
  if (reducedMotion) window.addEventListener('scroll', () => field.renderFrame(), { passive: true });

  // Only animate while the tab is visible.
  const onVisibility = () => (document.hidden ? field.stop() : field.start());
  document.addEventListener('visibilitychange', onVisibility);

  // Fly in once fonts are in (font swaps move the layout and would re-seed the field).
  document.fonts?.ready.then(() => {
    field._scheduleBuild();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.scrollY < window.innerHeight * 0.5) field.intro();
    }));
  });

  field.start();
  return field;
}
