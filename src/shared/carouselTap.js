// Touch behaviour shared by the auto-scrolling carousels (Projects, Awards):
// first tap pauses the carousel so a card can be read; a tap on a link while paused
// follows it; a tap elsewhere toggles pause. Returns a cleanup function.

export function enableTapToPause(carousel) {
  const isTouch = window.matchMedia?.('(hover: none)').matches;
  if (!isTouch || !carousel) return () => {};

  const onClick = (e) => {
    const anchor = e.target.closest('a');
    const isPaused = carousel.classList.contains('paused');
    if (anchor && !isPaused) {
      e.preventDefault();
      carousel.classList.add('paused');
      return;
    }
    if (!anchor) carousel.classList.toggle('paused');
  };

  // `click` alone is enough: it fires once per tap on every mobile browser. The old
  // extra non-passive touchstart listener toggled the state twice per tap and blocked
  // scroll-start on the carousel.
  carousel.addEventListener('click', onClick, { capture: true });
  return () => carousel.removeEventListener('click', onClick, { capture: true });
}
