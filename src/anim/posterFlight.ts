/**
 * The tapped poster travels to its place on the article page.
 *
 * Two halves, on either side of a navigation: the link notes where the poster
 * was, the article page starts its own poster from there. The note lives in the
 * module because the page that wrote it is gone by the time it is read, and it
 * goes stale at once: a link opened in a new tab, or an article reached some
 * other way a minute later, must not send a poster flying from nowhere.
 */
const DURATION_MS = 420;
const FRESH_MS = 1000;
/** `--ease-enter`: the Web Animations API does not read custom properties. */
const EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

let departure: { left: number; top: number; width: number; at: number } | undefined;

export function departPoster(poster: Element | null | undefined): void {
  if (!poster) return;
  const { left, top, width } = poster.getBoundingClientRect();
  departure = { left, top, width, at: performance.now() };
}

export function landPoster(poster: HTMLElement | null): void {
  const from = departure;
  departure = undefined;
  if (!from || !poster || performance.now() - from.at > FRESH_MS) return;
  // jsdom has neither; an old browser may miss the first.
  if (!poster.animate || !window.matchMedia) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const to = poster.getBoundingClientRect();
  if (!to.width || !from.width) return;
  poster.animate(
    [
      {
        transformOrigin: '0 0',
        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
      },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    { duration: DURATION_MS, easing: EASING },
  );
}
