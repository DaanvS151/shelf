/**
 * Two fingers never zoom the page itself: rooms and photos have a zoom of their own. But the page can be
 * zoomed all the same, from the bar of a site around the app or by a setting of the phone. Then two fingers
 * must bring it back, wherever they land, or the app is stuck like that.
 *
 * Inside a frame nobody tells whether the page is zoomed, and what a browser says about the glass isn't to be
 * trusted (Brave makes it up). So it isn't asked. Fingers that move apart stay with the app, which means the
 * page can't zoom in. Fingers that come together go to the browser: on a page that isn't zoomed that does
 * nothing. Only a room or a photo that is looked at from closer by, marked `data-closer`, has them first when both
 * are on it, until it is all in view again. The style sheets therefore allow a pinch everywhere (`touch-action: … pinch-zoom`).
 */
type Spot = Pick<Touch, 'clientX' | 'clientY'>;

/** Fingers tremble. A browser waits longer than this before it does something. */
const SURE = 5;

/** What two fingers do: still nothing, come together, or anything else. */
export function meant(from: Spot[], to: Spot[]): 'nothing' | 'together' | 'else' {
  const apart = ([a, b]: Spot[]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const moved = Math.max(...to.map((t, n) => Math.hypot(t.clientX - from[n].clientX, t.clientY - from[n].clientY)));
  if (moved < SURE) return 'nothing';
  return apart(from) - apart(to) > moved * 0.4 ? 'together' : 'else';
}

const two = ({ touches }: TouchEvent): Spot[] => [...touches].slice(0, 2).map(({ clientX, clientY }) => ({ clientX, clientY }));

export function guardZoom() {
  let from: Spot[] = [];
  let ours: boolean | undefined;
  const start = (e: TouchEvent) => {
    if (e.touches.length !== 2) return;
    from = two(e);
    ours = undefined;
  };
  const move = (e: TouchEvent) => {
    if (e.touches.length < 2) return;
    if (ours === undefined) {
      const does = meant(from, two(e));
      if (does !== 'nothing') ours = does === 'else' || [...e.touches].every((t) => (t.target as Element).closest?.('[data-closer]'));
    }
    if (ours && e.cancelable) e.preventDefault();
  };
  window.addEventListener('touchstart', start, { capture: true, passive: true });
  window.addEventListener('touchmove', move, { capture: true, passive: false }); // or it could not be stopped
}
