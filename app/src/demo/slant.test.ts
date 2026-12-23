/** The outline of a book at any angle, and what follows from it (slant.ts). */
import { describe, expect, it } from 'vitest';
import type { Box, Point } from '../data/types';
import { bounds, fromSquare, project, sizeOf } from '../lib/geometry';
import { area, common, foot, inPixels, isTurned, moved, outlineOf, shapeOf, shared, spineOf, type Shape } from './slant';

const turnOf = ({ flat, lean = 0 }: Shape) => ((flat ? 90 : 0) + lean + 360) % 180;
/** The corners of a book of this size, turned to the right around this middle. */
function book([x, y]: Point, [t, l]: [number, number], turned: number): Point[] {
  const a = (turned * Math.PI) / 180;
  return ([[-t, -l], [t, -l], [t, l], [-t, l]] as Point[]).map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) / 2, y + (u * Math.sin(a) + v * Math.cos(a)) / 2]);
}
/** A steady row of numbers from 0 to 1. */
function dice(seed: number) {
  let n = seed;
  return (from = 0, to = 1) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return from + ((to - from) * n) / 2 ** 32;
  };
}
const mix = (points: Point[], from: number, back: boolean) => { const all = back ? [...points].reverse() : points; return [...all.slice(from), ...all.slice(0, from)]; };

describe('four corners of a book', () => {
  it('say how it stands or lies, whatever its size, place and angle, and wherever they begin', () => {
    const roll = dice(7);
    for (let n = 0; n < 2000; n++) {
      const [thick, turned] = [roll(4, 90), roll(-180, 180)];
      const size: [number, number] = [thick, thick * roll(1.3, 12)];
      const corners = book([roll(0, 3000), roll(0, 2000)], size, turned);
      const { corners: seen, flat } = spineOf(mix(corners, Math.floor(roll(0, 4)), roll() > 0.5), size[1] > 2 * thick ? roll() > 0.5 : Math.abs(turned) > 45 && Math.abs(turned) < 135)!;
      const shape = shapeOf(seen, flat);
      const off = Math.abs(((turnOf(shape) - turned + 720 + 90) % 180) - 90);
      const what = `${size.map(Math.round).join(' by ')} at ${turned}`;
      expect(off, what).toBeLessThan(shape.lean ? 1e-6 : 2.6); // almost straight is straight
      sizeOf(shape).forEach((v, k) => expect(v, what).toBeCloseTo(size[k], 6));
      // The drawing side makes the same outline of it again: a box around it, its middle in the middle.
      if (!shape.lean) continue;
      shape.box.forEach((v, k) => expect(v, what).toBeCloseTo(bounds(corners)[k], 6));
      outlineOf(shape).forEach((p, k) => p.forEach((v, m) => expect(v, what).toBeCloseTo(seen[k][m], 6)));
      expect(Math.abs(shape.lean)).toBeLessThan(54); // standing or lying, whichever is nearer
    }
  });

  it('are measured through the perspective of the photo', () => {
    const roll = dice(11);
    const front = fromSquare([[210, 150], [1430, 260], [1390, 1010], [160, 1120]]); // from the left, and a little askew
    const m = front.map(([a, b, c]) => [a / 800, b / 500, c]) as typeof front;
    const back = (points: Point[]) => {
      // From the photo to millimetres.
      const [[a, b, c], [d, e, f], [g, h, i]] = m;
      const inv = [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]] as typeof front;
      return points.map((p) => project(inv, p));
    };
    for (let n = 0; n < 300; n++) {
      const [size, turned] = [[roll(10, 70), roll(150, 260)] as [number, number], roll(0, 180)];
      const middle: Point = [roll(150, 650), roll(120, 210)];
      const { corners, flat } = spineOf(book(middle, size, turned).map((p) => project(m, p)), turned > 45 && turned < 135)!;
      const shape = shapeOf(back(corners), flat);
      sizeOf(shape).forEach((v, k) => expect(v).toBeCloseTo(size[k], 4));
      expect(Math.abs(Math.sin(((turnOf(shape) - turned) * Math.PI) / 180))).toBeLessThan(shape.lean ? 1e-6 : 0.045);
    }
  });

  it('are none when two are the same, or one lies inside the others', () => {
    expect(spineOf([[0, 0], [0, 0], [50, 0], [50, 200]])).toBeUndefined();
    expect(spineOf([[0, 0], [100, 0], [40, 40], [0, 100]])).toBeUndefined();
    expect(spineOf([[0, 0], [100, 100], [200, 200], [300, 300]])).toBeUndefined();
  });

  it('lie or stand as they were called at 45 degrees only', () => {
    const at = (turned: number, called: boolean) => spineOf(book([500, 500], [30, 220], turned), called)!.flat;
    expect([at(45, false), at(45, true), at(30, true), at(60, false)]).toEqual([false, true, false, true]);
  });
});

describe('two things', () => {
  const upright = (x: number, thick = 30, tall = 220): Shape => ({ box: [x, 330 - tall, x + thick, 330] });
  const leaning = (x: number, turned: number, size: [number, number] = [30, 220]): Shape => shapeOf(spineOf(book([x, 200], size, turned))!.corners);

  it('overlap as far as their outlines do, not the boxes around them', () => {
    const [a, b] = [leaning(200, 40), leaning(200 + 32 / Math.cos((40 * Math.PI) / 180), 40)];
    expect(shared({ box: a.box }, { box: b.box })).toBeGreaterThan(0.6 * area(outlineOf({ box: a.box })));
    expect(shared(a, b)).toBe(0);
    expect(shared(a, a)).toBeCloseTo(30 * 220, 4);
    expect(shared(upright(100), upright(110))).toBe(20 * 220);
    expect(shared(a, {})).toBe(0);
    // A cross: only the square in the middle.
    expect(area(common(leaning(300, 45), leaning(300, -45)))).toBeCloseTo(900, 4);
  });

  it('are at another angle, whichever way that is said', () => {
    expect(isTurned({ lean: 60 }, { flat: true, lean: -30 })).toBe(false);
    expect(isTurned({}, { lean: 3 })).toBe(false);
    expect(isTurned({}, { lean: -12 })).toBe(true);
    expect(isTurned({}, { flat: true })).toBe(true);
  });

  it('stand where their foot is', () => {
    const size: [number, number] = [30, 200];
    const mid = 100 * Math.SQRT1_2;
    expect(foot(leaning(300, 45, size)).map(Math.round)).toEqual([Math.round(300 - mid), Math.round(200 + mid)]);
    expect(foot(leaning(300, -45, size)).map(Math.round)).toEqual([Math.round(300 + mid), Math.round(200 + mid)]);
    expect(foot({ box: [0, 0, 200, 30], flat: true })).toEqual([100, 15]);
    expect(foot(upright(100))).toEqual([115, 330]);
  });
});

describe('a place in a photo', () => {
  const size = { width: 1600, height: 900 };
  it('without corners is a box, with a lean when it had that', () => {
    expect(inPixels({ box: [100, 100, 200, 900], lean: 0, flat: false }, size)).toMatchObject({ box: [160, 90, 320, 810], lean: 0 });
    // A narrow box can't have a book in it that leans that far.
    expect(inPixels({ box: [100, 100, 120, 900], lean: 30, flat: false }, size)).toMatchObject({ box: [160, 90, 192, 810], lean: 0 });
  });
  it('is measured again when the photo turns out to be wider than high', () => {
    const it = shapeOf(book([400, 300], [30, 220], 45));
    const wider = moved(it, ([x, y]) => [x * 1.2, y]);
    expect(wider.lean).toBeCloseTo((Math.atan(1.2) * 180) / Math.PI, 6);
    expect(area(outlineOf(wider))).toBeCloseTo(1.2 * 30 * 220, 4);
    expect((moved({ box: [1, 2, 3, 4] as Box }, ([x, y]) => [x + 1, y])).box).toEqual([2, 2, 4, 4]);
  });
});
