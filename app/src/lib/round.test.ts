import { expect, test } from 'vitest';
import { inLine } from './round';

const round = ['a', 'b', 'c'].map((id) => ({ id }));
const ids = (...steps: Parameters<typeof inLine>[1]) => inLine(round, steps).map((i) => i.id).join('');
const later = (id: string) => ({ id, later: true as const });

test('what is answered goes, and what is put off comes last', () => {
  expect(ids()).toBe('abc');
  expect(ids({ id: 'a' })).toBe('bc');
  expect(ids(later('a'))).toBe('bca');
  expect(ids({ id: 'a' }, later('b'))).toBe('cb');
});

test('without its last step, the last one is the next question again', () => {
  const steps = [{ id: 'a' }, later('b'), later('c'), later('b')];
  expect(ids(...steps)).toBe('cb');
  expect(ids(...steps.slice(0, 3))).toBe('bc'); // the second time b was put off is taken back
  expect(ids(...steps.slice(0, 2))).toBe('cb');
  expect(ids(...steps.slice(0, 1))).toBe('bc'); // and the first time: a stays answered
});

test('an answer to something that was put off, taken back', () => {
  expect(ids(later('a'), later('b'), { id: 'c' }, { id: 'a' })).toBe('b');
  expect(ids(later('a'), later('b'), { id: 'c' })).toBe('ab');
});
