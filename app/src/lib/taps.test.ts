import { describe, expect, it } from 'vitest';
import { guardTaps } from './taps';

/** A button, as far as the guard looks at one. */
const button = (says: string, quick = false) => {
  const el = { textContent: says, getAttribute: () => null, closest: (what: string) => (what === '[data-quick]' ? (quick ? el : null) : el) };
  return el;
};
/** Taps on a page; tells whether the page got to hear of it. */
function page() {
  let hear: (e: unknown) => void = () => undefined;
  guardTaps({ addEventListener: (_: string, on: typeof hear) => (hear = on) } as unknown as Document);
  return (target: ReturnType<typeof button>, at: number, x = 100, detail = 1) => {
    let heard = true;
    hear({ target, timeStamp: at, clientX: x, clientY: 50, detail, preventDefault: () => undefined, stopPropagation: () => (heard = false) });
    return heard;
  };
}

describe('a quick second tap', () => {
  it('does nothing when another button has come under the finger', () => {
    const tap = page();
    expect([tap(button('Take it out'), 1000), tap(button("It's back"), 1200), tap(button("It's back"), 1700)]).toEqual([true, false, true]);
  });
  it('does nothing when the button now says something else', () => {
    const tap = page();
    const heart = button('Wish');
    tap(heart, 1000);
    heart.textContent = 'No longer wish';
    expect(tap(heart, 1200)).toBe(false);
  });
  it('counts on a button that is the same, elsewhere on the screen, or meant to be tapped fast', () => {
    const tap = page();
    const plus = button('+');
    expect([tap(plus, 1000), tap(plus, 1100), tap(button('Other'), 1200, 300), tap(button('Next', true), 1300, 300)]).toEqual([true, true, true, true]);
  });
  it('is not what a keyboard does', () => {
    const tap = page();
    expect([tap(button('One'), 1000, 0, 0), tap(button('Two'), 1010, 0, 0)]).toEqual([true, true]);
  });
});
