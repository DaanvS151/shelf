import { describe, expect, it } from 'vitest';
import { boards, FAMILIES, familyOf, lch, rainbow, shaded } from './colours';

describe('familyOf', () => {
  it('calls the swatches by their own name', () => {
    for (const { id, show } of FAMILIES) expect([show, familyOf(show)]).toEqual([show, id]);
  });
  // Averages of real photos, with what somebody who saw the spine called it.
  it.each([
    ['#ff0000', 'red'],
    ['#0000ff', 'blue'],
    ['#ffff00', 'yellow'],
    ['#00a000', 'green'],
    ['#ffffff', 'white'],
    ['#000000', 'black'],
    ['#808080', 'grey'],
    ['#7da38b', 'green'],
    ['#1c2540', 'blue'],
    ['#4a4c38', 'green'], // green leather with gold on it
    ['#d9cbb0', 'white'], // old white paper in warm light
    ['#6b2a2c', 'red'],
  ])('%s is %s', (hex, name) => expect(familyOf(hex)).toBe(name));
});

describe('the rainbow', () => {
  const of = (...list: (string | undefined)[]) => list.map((colour) => ({ colour }));
  it('goes from red to black, and leaves out what is not there or has no colour', () => {
    expect(rainbow(of('#000000', '#0000ff', undefined, 'blue', '#ff0000')).map((r) => [r.family, r.items.length])).toEqual([
      ['red', 1],
      ['blue', 1],
      ['black', 1],
    ]);
  });
  it('goes from light to dark within a colour, and loses nothing', () => {
    const blues = Array.from({ length: 40 }, (_, n) => ({ colour: `#1020${(80 + n * 4).toString(16)}` }));
    const out = shaded(blues);
    expect(new Set(out).size).toBe(40);
    expect(lch(out[0].colour)![0]).toBeGreaterThan(lch(out[39].colour)![0]);
  });
});

describe('boards', () => {
  it('puts as many on each as fit', () => {
    expect(boards([10, 10, 10, 10], 25)).toEqual([[0, 2], [2, 4]]);
    expect(boards([10, 10, 10], 25, 6)).toEqual([[0, 1], [1, 2], [2, 3]]);
  });
  it('gives something too wide one to itself, and nothing to nothing', () => {
    expect(boards([10, 99, 10], 25)).toEqual([[0, 1], [1, 2], [2, 3]]);
    expect(boards([], 25)).toEqual([]);
  });
});
