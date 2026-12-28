import { expect, it } from 'vitest';
import { seenFrom } from '../twin/place';
import { eyeFrom } from './home';
import { shelve } from './prints';


it('finds where a bookcase was looked at from', () => {
  const outline: [number, number][] = [[0, 0], [2.4, 0], [2.4, 2.1], [0, 2.1]];
  for (const eye of [{ x: 1.1, y: 1.5, z: 3, yaw: 0.1 }, { x: 2.6, y: 1.4, z: 3.4, yaw: 0.35 }]) {
    const seen = seenFrom({ outline }, eye);
    const found = seenFrom({ outline }, eyeFrom(seen, outline));
    for (const k of ['left', 'right', 'low', 'high'] as const) expect(found[k]).toBeCloseTo(seen[k], 3);
    const hinted = eyeFrom(seen, outline, { x: eye.x + 0.2, z: eye.z - 0.3, yaw: eye.yaw - 0.05 });
    expect(hinted.x).toBeCloseTo(eye.x, 2);
    expect(hinted.z).toBeCloseTo(eye.z, 2);
  }
});

it('puts pictures on one sheet beside each other, none over another', () => {
  const sizes = Array.from({ length: 180 }, (_, n): [number, number] => [40 + ((n * 37) % 90), 60 + ((n * 53) % 140)]);
  const { at, bottom } = shelve(sizes, 1024);
  at.forEach(([x, y], n) => {
    const [w, h] = sizes[n];
    expect(x + w).toBeLessThanOrEqual(1024);
    expect(y + h).toBeLessThanOrEqual(bottom);
    for (let m = 0; m < n; m++) expect(x + w <= at[m][0] || at[m][0] + sizes[m][0] <= x || y + h <= at[m][1] || at[m][1] + sizes[m][1] <= y).toBe(true);
  });
});
