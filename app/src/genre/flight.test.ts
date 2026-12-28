import { describe, expect, it } from 'vitest';
import { LONGEST, OPENS, over, pathOf, sample, timeFor, waves, type Leaving } from './flight';

const leaving = (n: number, more: Partial<Leaving> = {}): Leaving => ({
  id: `b${n}`,
  from: { p: [-1 + (n % 20) * 0.1, (n % 6) * 0.3 - 0.8, -3], e: [0, 0, 0], out: [0, 0, 1] },
  to: { p: [1 - (n % 15) * 0.12, (n % 5) * 0.3 - 0.6, -4], e: [0.3, 0, 0], out: [0, 0, 1] },
  thick: 0.02 + (n % 5) * 0.01,
  turn: (n % 50) / 50,
  near: n % 9 === 0,
  ...more,
});
const all = Array.from({ length: 100 }, (_, n) => leaving(n, n % 8 ? {} : { from: undefined }));
const paths = all.map((b) => pathOf(b, 0.45));

describe('the flight', () => {
  it('begins in the row and ends exactly in its place', () => {
    paths.forEach((path, n) => {
      if (all[n].from) sample(path, 0).p.forEach((v, i) => expect(v).toBeCloseTo(all[n].from!.p[i], 4));
      const end = sample(path, LONGEST + 1);
      end.p.forEach((v, i) => expect(v).toBeCloseTo(all[n].to.p[i], 2));
      expect(Math.cos(end.e[0] - all[n].to.e[0])).toBeCloseTo(1, 3); // it may have gone right round
      expect(end).toMatchObject({ out: 1, there: 1 });
    });
  });
  it('is never over later than it says', () => {
    expect(over(paths)).toBeLessThanOrEqual(LONGEST);
    expect(over(paths)).toBeGreaterThan(2.5);
  });
  it('has no jumps', () => {
    for (const path of paths) {
      let was = sample(path, 0).p;
      for (let t = 0.01; t < LONGEST; t += 0.01) {
        const p = [...sample(path, t).p] as typeof was;
        expect(Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2])).toBeLessThan(0.2);
        was = p;
      }
    }
  });
  it('puts down the best known one last of all, right before you', () => {
    const last = [0, 1, 2].map((n) => pathOf(leaving(n, { last: n, fronts: true }), 0.45));
    expect(last[0].land).toBeGreaterThan(last[1].land);
    expect(last[1].land).toBeGreaterThan(last[2].land);
    expect(last[2].land).toBeGreaterThan(Math.max(...paths.map((p) => p.land)) - 0.3);
    expect(over(last)).toBeLessThanOrEqual(LONGEST);
  });
});

describe('while the room is on its way', () => {
  it('nobody lands, and time never goes back', () => {
    for (const path of paths) {
      let was = 0;
      for (let waited = 0; waited < 6; waited += 0.05) {
        const t = timeFor(path, OPENS, waited, true);
        expect(t).toBeGreaterThanOrEqual(was - 1e-6);
        expect(t).toBeLessThanOrEqual(Math.max(OPENS, path.at[3]) + 0.01);
        was = t;
      }
      // The room is there: on from where it was, without a jump.
      const from = timeFor(path, OPENS, 5.95, false);
      expect(Math.abs(from - was)).toBeLessThan(0.12);
      for (let t = OPENS; t < 7; t += 0.05) {
        const now = timeFor(path, t, 5.95, false);
        expect(now).toBeGreaterThanOrEqual(was - 0.12);
        was = now;
      }
      expect(was).toBeGreaterThan(LONGEST);
    }
  });
  it('nothing changes when nobody waited', () => expect(timeFor(paths[1], 1.234, 0, false)).toBe(1.234));
});

it('goes through the bookcase as a wave', () => {
  const turns = waves(all.map((b) => ({ id: b.id, x: b.to.p[0], y: b.to.p[1] })));
  expect(turns.size).toBe(100);
  for (const t of turns.values()) expect(t).toBeGreaterThanOrEqual(0), expect(t).toBeLessThanOrEqual(1);
});
