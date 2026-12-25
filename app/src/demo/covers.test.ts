import { expect, it } from 'vitest';
import { isFront, whichOf } from './covers';

const all: Parameters<typeof whichOf>[0] = [
  ['Saturday', 'Ian McEwan', 0],
  ['Dune', 'Frank Herbert', 0],
  ['Dune Messiah', 'Frank Herbert', 0],
  ['The Innocent', 'Harlan Coben', 0],
  ['The Innocent', 'Ian McEwan', 1],
];

it('finds the cover of the book with that title by that writer', () => {
  expect(whichOf(all, { title: 'The innocent', authors: ['Ian McEwan'] })).toBe(4);
  expect(whichOf(all, { title: 'Dune Messiah', authors: ['F. Herbert'] })).toBe(2);
});

it('shows no cover rather than that of another book', () => {
  expect(whichOf(all, { title: 'Children of Dune', authors: ['Frank Herbert'] })).toBe(-1);
  expect(whichOf(all, { title: 'Saturday', authors: [] })).toBe(-1);
  expect(whichOf(all, { title: 'Saturday', authors: ['Oge Mora'] })).toBe(-1);
});

it('knows a front from a spine, a book on its side and one that is far away', () => {
  expect(isFront([200, 100, 800, 800], 900, 1200)).toBe(true);
  expect(isFront([400, 50, 500, 950], 900, 1200)).toBe(false);
  expect(isFront([50, 400, 950, 700], 900, 1200)).toBe(false);
  expect(isFront([100, 100, 250, 280], 900, 1200)).toBe(false);
});
