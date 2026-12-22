import { describe, expect, it } from 'vitest';
import { layOut, type Wanted } from './close';

const book = (id: string, wide: number, high: number): Wanted => ({ id, url: `/${id}`, size: [wide, high] });

/** The same for each run, but as mixed as a real shelf. */
const shelf = (count: number) =>
  Array.from({ length: count }, (_, n) => (n % 3 ? book(`b${n}`, 0.015 + (n % 7) * 0.006, 0.18 + (n % 5) * 0.02) : book(`b${n}`, 0.2 + (n % 4) * 0.01, 0.02 + (n % 6) * 0.005)));

describe('the sheet for close by', () => {
  it('gives every book a place of its own, inside its half', () => {
    const spots = layOut(shelf(90), 6000);
    expect(spots.map((s) => s.id)).toEqual(shelf(90).map((s) => s.id));
    for (const [n, a] of spots.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(2);
      expect(a.y).toBeGreaterThanOrEqual(2);
      expect(a.x + a.w).toBeLessThanOrEqual(2046);
      expect(a.y + a.h).toBeLessThanOrEqual(2046);
      for (const b of spots.slice(n + 1)) expect(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y).toBe(true);
    }
  });

  it('is as fine as was asked for when there is room', () => {
    const [spot] = layOut([book('a', 0.03, 0.2)], 5000);
    expect([spot.w, spot.h]).toEqual([150, 1000]);
  });

  it('is never finer than the pictures themselves', () => {
    expect(layOut([book('a', 0.03, 0.2)], 50_000)[0].h).toBe(1280);
  });

  it('keeps the shape of a book when many have to share the room', () => {
    for (const [n, s] of layOut(shelf(90), 6000).entries()) {
      const [w, h] = shelf(90)[n].size;
      expect(Math.abs(s.w / s.h / (w / h) - 1)).toBeLessThan(0.06);
    }
  });

  it('has nothing to do without books', () => {
    expect(layOut([], 5000)).toEqual([]);
  });
});
