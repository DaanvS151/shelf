/**
 * Two fingers never zoom the page itself: rooms and photos have a zoom of their own. But the page can be zoomed all
 * the same, from the bar of a site around the app or by a setting of the phone. Then two fingers must bring it back,
 * wherever they land, or the app is stuck like that.
 *
 * Inside a frame nobody tells whether the page is zoomed, and what a browser says about the glass isn't to be trusted
 * (Brave makes it up). So it isn't asked. And once a browser has a pinch, the app can't take it back: fingers that
 * come together a little and then part, or a second finger that lands while the first one scrolls, would zoom the
 * page. So the browser gets none (`touch-action` of the page in base.css, and `preventDefault` for a phone that is
 * set to allow zoom everywhere), except this: fingers came together, and there was nothing in the app that could
 * become smaller. That does nothing, so whoever is stuck does it again at once; and that second time, in which
 * `data-loose` stands on the page, is for the browser. On a page that isn't zoomed it does nothing either.
 *
 * A room or a photo that is looked at from closer by is marked `data-closer`, until it is all in view again.
 */
import { note } from './diary';

type Spot = Pick<Touch, 'clientX' | 'clientY'>;

/** Fingers tremble. A browser waits longer than this before it does something. */
const SURE = 5;
/** So long the next pinch is for the browser. */
const AGAIN = 4000;
const OVER = ['touchend', 'touchcancel'] as const;

const apart = ([a, b]: Spot[]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/** What two fingers do: still nothing, come together, or anything else. */
export function meant(from: Spot[], to: Spot[]): 'nothing' | 'together' | 'else' {
  const moved = Math.max(...to.map((t, n) => Math.hypot(t.clientX - from[n].clientX, t.clientY - from[n].clientY)));
  if (moved < SURE) return 'nothing';
  return apart(from) - apart(to) > moved * 0.4 ? 'together' : 'else';
}

const two = ({ touches }: TouchEvent): Spot[] => [...touches].slice(0, 2).map(({ clientX, clientY }) => ({ clientX, clientY }));

export function guardZoom(page = document.documentElement) {
  let from: Spot[] = [];
  let to: Spot[] = [];
  let widest = 0;
  let again = false; // the second time, for the browser
  let theirs: boolean | undefined; // the browser's
  let timer = 0;
  let swapped = new AbortController();
  const loose = (yes: boolean) => {
    clearTimeout(timer);
    page.toggleAttribute('data-loose', yes);
    if (yes) timer = window.setTimeout(loose, AGAIN, false);
  };
  const nearer = (e: TouchEvent) => [...e.touches].every((t) => (t.target as Element).closest?.('[data-closer]'));
  const start = (e: TouchEvent) => {
    if (e.touches.length !== 2) return;
    from = to = two(e);
    widest = apart(from);
    theirs = undefined;
    // Settled when the fingers land: a slow phone may only get round to them when the time is up.
    again = page.hasAttribute('data-loose');
    clearTimeout(timer);
    // What they touch may be taken away under them: a still, once the room itself is there. Then the page hears nothing of them any more, only that thing does.
    swapped.abort();
    swapped = new AbortController();
    for (const target of new Set([...e.touches].map((t) => t.target as Element))) {
      const alone = (act: (e: TouchEvent) => void) => (e: Event) => void (target.isConnected || act(e as TouchEvent));
      target.addEventListener('touchmove', alone(move), { passive: false, signal: swapped.signal });
      for (const over of OVER) target.addEventListener(over, alone(end), { passive: true, signal: swapped.signal });
    }
  };
  const move = (e: TouchEvent) => {
    if (e.touches.length < 2) return;
    to = two(e);
    widest = Math.max(widest, apart(to));
    if (theirs === undefined) {
      const does = meant(from, to);
      if (does !== 'nothing') theirs = does === 'together' && again && !nearer(e);
    }
    if (!theirs && e.cancelable) e.preventDefault();
  };
  const end = (e: TouchEvent) => {
    if (e.touches.length > 1 || !from.length) return;
    // All the way together, from as far as they ever were. A room that has just stepped back all the way counts as well.
    const together = widest === apart(from) && apart(to) < widest * 0.75;
    from = [];
    const { target } = e.changedTouches[0] ?? e;
    const stuck = together && !(target as Element).closest?.('[data-closer]');
    if (stuck) note('zoom', { why: 'fingers came together' }); // whoever does that may have a page that is too large
    loose(stuck);
  };
  window.addEventListener('touchstart', start, { capture: true, passive: true });
  window.addEventListener('touchmove', move, { capture: true, passive: false }); // or it could not be stopped
  for (const over of OVER) window.addEventListener(over, end, { capture: true, passive: true });
}
