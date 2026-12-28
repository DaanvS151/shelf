import { describe, expect, it } from 'vitest';
import { closer, edges, focal, gives, held, NEAREST, pulled, USUAL } from './gaze';

const DEG = 180 / Math.PI;
const phones: [number, number][] = [[384, 832], [384, 760], [384, 597], [412, 915], [320, 568]];
const wide = (w: number, f: number) => 2 * Math.atan(w / 2 / f) * DEG;

describe('what you see of a room', () => {
  it.each([...phones, [1280, 800], [820, 1180], [844, 390]] as [number, number][])('is never more than there is, at %i by %i', (w, h) => {
    const f = focal(w, h);
    // Every corner, looked at from every side you can turn to.
    for (const zoom of [1, 1.7, NEAREST])
      for (const lat of [-90, 0, 90])
        for (const lon of [-90, 0, 90]) {
          const g = held({ lon, lat, zoom }, USUAL, w, h);
          const up = g.lat / DEG;
          for (const x of [-w / 2, 0, w / 2])
            for (const y of [-h / 2, 0, h / 2]) {
              const [a, b] = [x / f / zoom, y / f / zoom];
              const [ahead, high] = [Math.cos(up) - b * Math.sin(up), Math.sin(up) + b * Math.cos(up)];
              const side = Math.atan2(a, ahead);
              expect(Math.abs(g.lon + side * DEG)).toBeLessThan(62.01);
              const at = Math.atan2(high, Math.hypot(a, ahead)) * DEG;
              expect(at).toBeGreaterThan(-42.01);
              expect(at).toBeLessThan(40.01);
            }
        }
  });
  it('is about as wide as two bookcases on a phone', () => {
    for (const [w, h] of phones) expect(wide(w, focal(w, h))).toBeLessThan(54.01), expect(wide(w, focal(w, h))).toBeGreaterThan(40);
  });
  it('comes closer to what is far away', () => {
    const [w, h] = [384, 760];
    const near = closer(w, h, USUAL, 2);
    expect(wide(w, focal(w, h) * near)).toBeLessThan(32);
    expect(closer(w, h, USUAL, 5)).toBeGreaterThan(near);
    expect(closer(w, h, USUAL, 50)).toBeLessThanOrEqual(NEAREST);
  });
  it('lets a finger point at a book on the far side, from as near as you can get', () => {
    for (const [w, h] of phones) expect((focal(w, h) * NEAREST * 0.025) / 4).toBeGreaterThan(9); // pixels, 4 metres away
  });
  it('stays in the middle where all of it fits', () => {
    expect(edges({ lon: [-30, 30], lat: [-10, 20] }, 400, 400, 1, 0, 100)).toEqual({ lon: [0, 0], lat: [5, 5] });
  });
});

describe('the edge', () => {
  it('gives a little and less and less, and back again', () => {
    expect(gives(3, [-10, 10])).toBe(3);
    expect(gives(14, [-10, 10])).toBeGreaterThan(10);
    expect(gives(500, [-10, 10])).toBeLessThanOrEqual(16);
    for (const v of [-14, -10, 0, 11, 13]) expect(gives(pulled(gives(v, [-10, 10]), [-10, 10]), [-10, 10])).toBeCloseTo(gives(v, [-10, 10]), 4);
  });
});
