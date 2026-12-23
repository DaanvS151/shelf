import { expect, it } from 'vitest';
import { meant } from './pinch';

const at = (...xs: number[]) => xs.map((clientX) => ({ clientX, clientY: 300 }));

it('knows fingers that come together from all others', () => {
  const from = at(100, 300);
  expect(meant(from, at(102, 299))).toBe('nothing'); // they tremble
  expect(meant(from, at(106, 294))).toBe('together');
  expect(meant(from, at(100, 294))).toBe('together'); // one of them stays where it is
  expect(meant(from, at(94, 306))).toBe('else'); // apart
  expect(meant(from, at(108, 308))).toBe('else'); // side by side
});
