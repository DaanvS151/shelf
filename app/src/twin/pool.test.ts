import { expect, it } from 'vitest';
import { poolsOf, type Find } from './pool';

const SIDE = 128;
const at = (pools: Float32Array, x: number, y: number) => pools[Math.round(((y + 0.12) / 2.24) * SIDE - 0.5) * SIDE + Math.round(((x + 0.12) / 2.24) * SIDE - 0.5)];
const book = (x: number, y = 1): Find => ({ x, y, wide: 0.02, high: 0.2 });

it('it is light round what was found, softly, and dark further off', () => {
  const pools = poolsOf([book(1)], 2, 2);
  expect(at(pools, 1, 1)).toBeGreaterThan(0.85);
  const beside = [0.05, 0.1, 0.15, 0.2].map((off) => at(pools, 1 + off, 1));
  expect(beside).toEqual([...beside].sort((a, b) => b - a));
  expect(at(pools, 1.4, 1)).toBe(0);
  expect(at(pools, 1, 1.5)).toBe(0);
});

it('a row of finds is no lighter than full, nor is one at the edge of the bookcase lost', () => {
  const pools = poolsOf([...Array.from({ length: 60 }, (_, n) => book(0.4 + n * 0.02)), book(0, 0.1)], 2, 2);
  expect(Math.max(...pools)).toBeLessThanOrEqual(1);
  expect(at(pools, 1, 1)).toBeGreaterThan(0.99);
  expect(at(pools, 0, 0.1)).toBeGreaterThan(0.85);
});
