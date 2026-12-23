import { describe, expect, it } from 'vitest';
import { guardTaps } from './taps';

/** A button, as far as the guard looks at one. */
const button = (says: string, quick = false) => {
  const el = { textContent: says, isConnected: true, getAttribute: () => null, closest: (what: string) => (what === '[data-quick]' ? (quick ? el : null) : el) };
  return el;
};
/** What lies round a sheet: no button, though a tap there closes the sheet. */
const backdrop = () => ({ ...button(''), closest: () => null }) as unknown as ReturnType<typeof button>;
/** Taps on a page; tells whether the page got to hear of it. */
function page() {
  const on: Record<string, (e: unknown) => void> = {};
  guardTaps({ addEventListener: (what: string, does: (e: unknown) => void) => (on[what] = does) } as unknown as Document);
  const hear = (e: unknown) => on.click(e);
  const tap = (target: ReturnType<typeof button>, at: number, x = 100, detail = 1) => {
    let heard = true;
    hear({ target, timeStamp: at, clientX: x, clientY: 50, detail, preventDefault: () => undefined, stopPropagation: () => (heard = false) });
    return heard;
  };
  return Object.assign(tap, { down: (target: ReturnType<typeof button>) => on.pointerdown({ target }) });
}

describe('a tap', () => {
  it('is not for what appears under the finger once its own target has gone', () => {
    const tap = page();
    const book = button('');
    tap.down(book);
    book.isConnected = false;
    expect(tap(button('Left section'), 1000)).toBe(false);
    tap.down(button('Left section'));
    expect(tap(button('Left section'), 1900)).toBe(true);
  });
});

describe('a quick second tap', () => {
  it('does nothing when another button has come under the finger', () => {
    const tap = page();
    expect([tap(button('Take it out'), 1000), tap(button("It's back"), 1200), tap(button("It's back"), 1700)]).toEqual([true, false, true]);
  });
  it('does not close the sheet that the first one opened', () => {
    const tap = page();
    expect([tap(button('Lend'), 1000), tap(backdrop(), 1200), tap(backdrop(), 1700), tap(backdrop(), 1800)]).toEqual([true, false, true, true]);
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
    expect([tap(plus, 1000), tap(plus, 1100), tap(button('Other', true), 1200, 300), tap(button('Next', true), 1300, 300)]).toEqual([true, true, true, true]);
  });
  it('counts for a step on the way, not for the first tap that led to it', () => {
    const tap = page();
    expect([tap(button('A shelf'), 1000), tap(button('Next shelf', true), 1200), tap(button('Next shelf', true), 1700), tap(button('Another', true), 1900)]).toEqual([true, false, true, true]);
  });
  it('is not what a keyboard does', () => {
    const tap = page();
    expect([tap(button('One'), 1000, 0, 0), tap(button('Two'), 1010, 0, 0)]).toEqual([true, true]);
  });
});
