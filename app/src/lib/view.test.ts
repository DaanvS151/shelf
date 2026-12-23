import { describe, expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot, Unit } from '../data/types';
import { covered, fit, lay, markOf, nowIs, roomName, seenIn, STILL, stillOf, type Seen } from './view';

const unit = (id: string, room = 'r', more: Partial<Unit> = {}): Unit => ({
  id, room, label: id, name: `Bookcase ${id}`, kind: 'bookcase', width: 2400, height: 2300, depth: 300,
  compartments: [{ id: `${id}-top`, label: '1', name: 'top shelf', polygon: [[0, 0], [2400, 0], [2400, 300], [0, 300]] }], ...more,
});
const library = (units: Unit[], items: Snapshot['items'] = []) =>
  new Library({ format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }, { id: 's', name: 'Attic' }], units, authors: [], works: [], series: [], copies: [], items, states: [], wishlist: [] });
const book = (id: string, order: number) => ({ id, kind: 'book', shelf: 'u-top', order, where: { room: '', unit: '', shelf: '', spot: '', label: '' } }) as Snapshot['items'][number];

describe('where a kept picture goes', () => {
  const aside = unit('aside', 'r', { view: { day: { image: 'd', of: '0123456789abcdef@-0.258,0.279,-0.38,0.186' } } });

  /** The middle and the size of the front of the bookcase in a picture that is laid out like this. */
  const front = (at: ReturnType<typeof lay>, u: Seen) => {
    const k = at.width / STILL.width;
    return { x: at.left + (STILL.width / 2) * k, y: at.top + ((STILL.height + STILL.top - STILL.bottom) / 2) * k, high: (u.high - u.low) * fit(u, STILL) * k };
  };

  it.each([
    ['a tall phone', { width: 412, height: 430, top: 68, bottom: 80, side: 10 }],
    ['a small phone', { width: 360, height: 320, top: 68, bottom: 80, side: 10 }],
  ])('on %s it covers everything, and the bookcase is where the live room has it', (_, frame) => {
    for (const u of [unit('wide'), unit('tall', 'r', { width: 1970, height: 3190 }), aside].map((u) => seenIn(u, 'day'))) {
      const at = lay(u, covered(u, frame));
      expect(at.left).toBeLessThanOrEqual(0);
      expect(at.top).toBeLessThanOrEqual(0);
      expect(at.left + at.width).toBeGreaterThanOrEqual(frame.width);
      expect(at.top + at.height).toBeGreaterThanOrEqual(frame.height);
      const seen = front(at, u);
      expect(seen.x).toBeCloseTo(frame.width / 2);
      expect(seen.y).toBeCloseTo((frame.top + frame.height - frame.bottom) / 2);
      expect(seen.high).toBeCloseTo((u.high - u.low) * fit(u, frame));
    }
  });

  it.each([
    ['a phone on its side', { width: 426, height: 264, top: 24, bottom: 64, side: 24 }],
    ['a very wide screen', { width: 1400, height: 300, top: 20, bottom: 60, side: 20 }],
  ])('on %s it comes nearer rather than leaving an edge bare, and the live room comes along', (_, frame) => {
    const u = seenIn(aside, 'day');
    const near = covered(u, frame);
    const at = lay(u, near);
    expect(at.width).toBeGreaterThanOrEqual(frame.width - 0.01);
    expect(at.top).toBeLessThanOrEqual(0.01);
    expect(at.top + at.height).toBeGreaterThanOrEqual(frame.height - 0.01);
    const seen = front(at, u);
    expect(seen.y).toBeCloseTo((near.top + frame.height - near.bottom) / 2);
    expect(seen.high).toBeCloseTo((u.high - u.low) * fit(u, near));
  });
});

it('the lamp is on in the evening and at night', () => {
  expect([6, 7, 17, 18, 23].map(nowIs)).toEqual(['evening', 'day', 'day', 'evening', 'evening']);
});

it('the picture of this time of day is shown, or else the other one; none that was made from another spot', () => {
  const of = markOf(library([unit('u')], []), unit('u'), { left: -0.5, right: 0.5, low: -0.4, high: 0.4 });
  const at = (view: Unit['view']) => unit('u', 'r', { view });
  const both = at({ day: { image: 'd', of }, evening: { image: 'e', of } });
  expect([stillOf(both, 'day'), stillOf(both, 'evening')]).toEqual(['d', 'e']);
  expect(stillOf(at({ day: { image: 'd', of } }), 'evening')).toBe('d');
  expect(stillOf(at({ day: { image: 'd', of: of.replace(/,\d+$/, '') }, evening: { image: 'e', of } }), 'day')).toBe('e');
  expect(stillOf(at({ day: { image: 'd', of: '0123456789abcdef@-0.5,0.5,-0.4,0.4' } }), 'day')).toBeUndefined();
  expect(stillOf(unit('u'), 'day')).toBeUndefined();
});

it('the mark changes with what stands there, and with nothing else', () => {
  const u = unit('u');
  const seen = { left: -0.25, right: 0.28, low: -0.38, high: 0.1862 };
  const mark = (at: Unit, items: Snapshot['items']) => markOf(library([at], items), at, seen);
  const before = mark(u, [book('a', 0), book('b', 1)]);
  expect(before).toMatch(/^[0-9a-f]{16}@/);
  expect(before.length).toBeLessThanOrEqual(64); // as the server keeps it
  expect(seenIn(unit('u', 'r', { view: { day: { image: 'd', of: before } } }), 'day')).toEqual({ ...seen, high: 0.186 });
  expect(markOf(library([u], [book('a', 0), book('b', 1)]), u, { ...seen, left: -0.4 })).not.toBe(before);
  expect(mark({ ...u, name: 'Another name' }, [book('a', 0), book('b', 1)])).toBe(before);
  expect(mark(u, [book('b', 0), book('a', 1)])).not.toBe(before);
  expect(mark(u, [book('a', 0)])).not.toBe(before);
  expect(mark({ ...u, appearance: { scene: 'loft' } } as Unit, [book('a', 0), book('b', 1)])).not.toBe(before);
});

it('a bookcase is called after its room, unless there are more of them in it', () => {
  const units = [unit('a'), unit('b'), unit('c', 's')];
  expect(units.map((u) => roomName(library(units), u))).toEqual(['Bookcase a', 'Bookcase b', 'Attic']);
});
