import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keep } from './keep';
import { dress } from './look';

const load = vi.fn(async () => []);
beforeEach(() => {
  const letters: Record<string, string> = { '--ui': "'Plain', sans-serif", '--title': "'Fancy', serif", '--wall': 'light-dark(#fff, #000)' };
  vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelector: () => null, fonts: { load } });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => letters[name] ?? '' }));
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => (keep.set('look', undefined), load.mockClear(), vi.unstubAllGlobals()));

it('sends for the letters of a look once it is certain that nobody chose another', () => {
  dress();
  expect(load).not.toHaveBeenCalled(); // the account may still say which
  dress(true);
  expect(load.mock.calls).toEqual([["400 16px 'Plain'"], ["700 16px 'Fancy'"]]); // not those it falls back on
  load.mockClear();
  keep.set('look', 'paper');
  dress();
  expect(load).toHaveBeenCalledTimes(2);
});
