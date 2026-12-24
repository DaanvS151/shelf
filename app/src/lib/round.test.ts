import { expect, test } from 'vitest';
import { inLine } from './round';

const round = ['a', 'b', 'c'].map((id) => ({ id }));
const ids = (...steps: string[]) => inLine(round, steps.map((id) => ({ id }))).map((i) => i.id).join('');

test('what is answered or left for later goes, and comes back in its place when that is undone', () => {
  expect(ids()).toBe('abc');
  expect(ids('b')).toBe('ac');
  expect(ids('b', 'a')).toBe('c');
  expect(ids('b', 'a', 'c')).toBe('');
});
