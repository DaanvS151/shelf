import { describe, expect, it } from 'vitest';
import type { Block, Space } from './arrange';
import { fits, spotOn } from './dwellers';

const shelf = (over: Partial<Space> = {}): Space => ({ shelf: 's', left: 0, right: 0.8, floor: 1, tallest: 1.3, roof: () => 1.3, ...over });
const book = (n: number, left: number, right: number, high: number): Block => ({ id: `b${n}`, left, right, low: 1, high });
const row = (from: number, to: number, high = 1.24) => Array.from({ length: Math.round((to - from) / 0.02) }, (_, n) => book(n, from + n * 0.02, from + n * 0.02 + 0.02, high));

describe('where a paper figure stands', () => {
  it('on the empty part of a shelf, clear of the books', () => {
    const spot = spotOn(shelf(), row(0, 0.6), [])!;
    expect(spot.foot).toBe(1);
    expect(spot.x).toBeGreaterThan(0.63);
    expect(spot.high).toBeLessThanOrEqual(0.25);
  });
  it('on top of low books when there is no other room, and nowhere when there is none', () => {
    expect(spotOn(shelf(), [...row(0, 0.4), ...row(0.4, 0.8, 1.15)], [])).toMatchObject({ foot: 1.15 });
    expect(spotOn(shelf(), row(0, 0.8), [])).toBeUndefined();
  });
  it('not across a gap, not on a slope, and not where an ornament stands', () => {
    expect(spotOn(shelf({ right: 0.13 }), [book(1, 0, 0.05, 1.15), book(2, 0.09, 0.13, 1.15)], [])).toBeUndefined();
    expect(spotOn(shelf({ right: 0.12 }), [book(1, 0, 0.06, 1.15), book(2, 0.06, 0.12, 1.1)], [])).toBeUndefined();
    expect(spotOn(shelf({ right: 0.12 }), [{ ...book(1, 0, 0.12, 1.15), slants: true }], [])).toBeUndefined();
    expect(spotOn(shelf({ right: 0.12 }), [], [[0, 1, 0.1, 1.2, 0.1]])).toBeUndefined();
  });
  it('keeps their head under a slanting roof', () => {
    const spot = spotOn(shelf({ roof: (x) => 1 + x * 0.35 }), [], [])!;
    expect(spot.x).toBeGreaterThan(0.7);
    expect(spot.foot + spot.high).toBeLessThan(1 + (spot.x - 0.04) * 0.35);
  });

  it('makes somebody with a broad book smaller at the side of a bookcase, not in the middle', () => {
    const spot = { shelf: 's', x: 0.055, foot: 0, high: 0.25 };
    expect(fits('gandalf', spot, { left: 0, right: 0.8 }, false)).toBeLessThan(0.24);
    expect(fits('gandalf', { ...spot, x: 0.4 }, { left: 0, right: 0.8 }, false)).toBe(0.25);
  });
});
