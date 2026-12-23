/**
 * A tap belongs to what was under the finger when it came down. When that has gone before the finger
 * is up (a book in 3D that opened its page), it is not for what lies there now.
 *
 * A quick second tap on the same spot was meant for the button that was there. When that has made
 * way for another one, or now does something else, the second tap does nothing. Only where somebody
 * goes along step by step (`data-quick`) is every tap a step.
 */
const TWICE = 450; // ms
const NEAR = 24; // px

const says = (el: Element) => `${el.getAttribute('aria-label') ?? ''} ${el.textContent}`;

const TAPPED = 'button, a, [role="button"], summary';
const isGone = (el: Element) => !el.isConnected || el.checkVisibility?.() === false;

export function guardTaps(on: Document = document) {
  let under: Element | undefined;
  on.addEventListener(
    'pointerdown',
    (e) => {
      const el = e.target as Element;
      under = el.closest(`${TAPPED}, canvas`) ?? el;
    },
    { capture: true },
  );
  let last: { at: number; x: number; y: number; el: Element; said: string; quick: boolean } | undefined;
  on.addEventListener(
    'click',
    (e) => {
      // A click by the keyboard or by a label has no spot.
      const el = e.detail ? (e.target as Element).closest(TAPPED) : undefined;
      const other = e.detail && last && el !== last.el; // also what lies round a sheet that has just opened
      const astray = el && under && el !== under && isGone(under);
      const again = last && e.timeStamp - last.at < TWICE && Math.hypot(e.clientX - last.x, e.clientY - last.y) < NEAR;
      const quick = Boolean(el?.closest('[data-quick]'));
      if (astray || (again && !(quick && last!.quick) && (other || (el && says(el) !== last!.said)))) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      last = el ? { at: e.timeStamp, x: e.clientX, y: e.clientY, el, said: says(el), quick } : undefined;
    },
    { capture: true },
  );
}
