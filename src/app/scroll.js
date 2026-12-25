// Smooth scrolling (Lenis) driven by GSAP's ticker, so ScrollTrigger animations and the
// scroll position always update on the same frame. Inner scrollable areas (e.g. the
// chat log) opt out with the `data-lenis-prevent` attribute.

import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// Whatever can scroll by itself (a window over the page, a list, a text box) keeps the wheel.
function scrollsItself(node) {
  if (!(node instanceof Element) || node === document.body || node === document.documentElement) return false;
  if (node.matches('[role="dialog"], [data-lenis-prevent]')) return true;
  return node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(node).overflowY);
}

export const lenis = reducedMotion
  ? null
  : new Lenis({
      autoRaf: false,
      lerp: 0.1,
      // Touch keeps the device's native scrolling (momentum, overscroll) — smoother
      // and cheaper than re-simulating it.
      syncTouch: false,
      prevent: scrollsItself,
    });

if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

// Sections load and grow after the page is measured. Without this, everything below them would
// react to the scroll too early or too late.
let pageH = 0;
let measure = 0;
new ResizeObserver(() => {
  const h = document.body.offsetHeight;
  if (Math.abs(h - pageH) < 4) return;
  pageH = h;
  clearTimeout(measure);
  measure = setTimeout(() => ScrollTrigger.refresh(true), 250);
}).observe(document.body);

/** Scroll to an element (smooth unless the visitor prefers reduced motion). */
export function scrollToElement(el, { offset = 0, onComplete } = {}) {
  if (!el) return;
  if (lenis) {
    // Sections above can load and grow on the way there, so the first stop may be short of it.
    const arrive = (tries) => () => {
      const miss = Math.abs(el.getBoundingClientRect().top + offset);
      const end = lenis.limit - lenis.scroll < 2;
      if (miss > 40 && !end && tries) lenis.scrollTo(el, { offset, duration: 0.7, onComplete: arrive(tries - 1) });
      else onComplete?.();
    };
    lenis.scrollTo(el, { offset, duration: 1.4, onComplete: arrive(2) });
  } else {
    el.scrollIntoView({ behavior: 'auto', block: 'start' });
    onComplete?.();
  }
}

export { gsap, ScrollTrigger, SplitText, reducedMotion };
