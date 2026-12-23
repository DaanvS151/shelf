import { expect, it } from 'vitest';
import { MOST, PERSONAS } from '../lib/persona';
import { places, REACH } from './ClubRoom';

const keys = PERSONAS.map((p) => p.key);

it('has a place for everybody, in their order and in sight, whoever they are', () => {
  for (let n = 1; n <= MOST; n++)
    for (let from = 0; from < keys.length; from++) {
      const room = Array.from({ length: n }, (_, k) => keys[(from + k) % keys.length]);
      const at = places(room).map((p) => p.x);
      expect(at).toHaveLength(n);
      for (const [k, x] of at.entries()) {
        expect(x).toBeGreaterThan(110);
        expect(x).toBeLessThan(960);
        if (k) expect(x - at[k - 1]).toBeGreaterThanOrEqual(2 * REACH); // nobody hides behind somebody else
      }
    }
});

it('sits down who can', () => {
  expect(places(['granny']).map((p) => p.pose)).toEqual(['sit']);
  expect(places(['nell', 'plain']).map((p) => p.pose)).toEqual(['sit', 'rest']);
});
