import { expect, it } from 'vitest';
import { sizeOf } from '../lib/geometry';

it('a book is as thick and as high as it looks on its shelf, standing or lying down', () => {
  expect(sizeOf({ box: [100, 50, 130, 260] })).toEqual([30, 210]);
  expect(sizeOf({ box: [100, 230, 310, 260], flat: true })).toEqual([30, 210]);
});

it('a leaning book is no thicker than when it stands up', () => {
  const [a, [w, h]] = [(15 * Math.PI) / 180, [30, 210]];
  const wide = w * Math.cos(a) + h * Math.sin(a);
  const high = h * Math.cos(a) + w * Math.sin(a);
  const [thickness, height] = sizeOf({ box: [0, 0, wide, high], lean: 15 });
  expect(thickness).toBeCloseTo(30, 5);
  expect(height).toBeCloseTo(210, 5);
});

it('a book nobody has seen has the size of a usual one', () => {
  const [thickness, height] = sizeOf({});
  expect(thickness).toBeGreaterThan(10);
  expect(height).toBeGreaterThan(thickness * 4);
});
