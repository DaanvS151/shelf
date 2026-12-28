import { describe, expect, it } from 'vitest';
import { quatOf } from './turn';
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
      expect(end.q.angleTo(quatOf(all[n].to.e))).toBeLessThan(0.001);
      expect(end).toMatchObject({ out: 1, there: 1, open: 0, bend: 0 });
    });
  });
  it('is never over later than it says', () => {
    expect(over(paths)).toBeLessThanOrEqual(LONGEST);
    expect(over(paths)).toBeGreaterThan(2.5);
  });
  it('has no jumps: not in where a book is, nor in how it is turned or how far it is open', () => {
    const step = 1 / 120;
    for (const path of [...paths, pathOf(leaving(1, { last: 0, fronts: true }), 0.29)]) {
      let was = sample(path, 0);
      for (let t = step; t < LONGEST; t += step) {
        const now = sample(path, t);
        expect(Math.hypot(...now.p.map((v, i) => v - was.p[i]))).toBeLessThan(0.09);
        expect(now.q.angleTo(was.q)).toBeLessThan(now.p[2] < 0 ? 0.15 : 0.5); // behind you it may turn faster
        expect(Math.abs(now.open - was.open)).toBeLessThan(0.2); // the fastest beat of a thin book is 0.165
        expect(Math.hypot(now.q.x, now.q.y, now.q.z, now.q.w)).toBeCloseTo(1, 4);
        was = now;
      }
    }
  });
  it('leaves the view free while the new room opens, and is shut before it slides in', () => {
    const inView = (t: number) => paths.filter((path) => sample(path, t).p[2] < -0.5).length / paths.length;
    expect(inView(OPENS - 0.9)).toBeGreaterThan(0.7);
    expect(inView(OPENS + 0.6)).toBeLessThan(0.15);
    for (const path of paths) expect(sample(path, path.at[7]).open).toBe(0);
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
        expect(t).toBeLessThanOrEqual(Math.max(OPENS, path.at[4]) + 0.01);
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
