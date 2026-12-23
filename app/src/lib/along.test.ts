import { expect, it } from 'vitest';
import type { Box, Item } from '../data/types';
import { along, stacked } from './along';

const stands = (id: string, x: number, more: Partial<Item> = {}) => ({ id, kind: 'book', box: [x, 0, x + 30, 200] as Box, ...more }) as Item;
const lies = (id: string, x: number, y: number) => ({ id, kind: 'book', flat: true, box: [x, y, x + 200, y + 30] as Box }) as Item;
const names = (books: Item[]) => along(books).map((b) => b.id).join(' ');

it('goes past rows and stacks from left to right, and down a stack', () => {
  // As the library lists them: what lies on top of a row comes before that row.
  expect(names([stands('a', 0), stands('b', 30), lies('c2', 70, 100), lies('c1', 70, 60), lies('f', 400, 100), stands('d', 280), stands('e', 310)])).toBe('a b c1 c2 d e f');
});

it('keeps a row together with a stack on top of it, and two rows over one another apart', () => {
  expect(names([lies('top', 20, -28), stands('a', 0), stands('b', 60), stands('c', 150)])).toBe('a b c top');
  const upper = [stands('u1', 0, { box: [0, -260, 30, -60] }), stands('u2', 60, { box: [60, -260, 90, -60] })];
  expect(names([...upper, stands('a', 0), stands('b', 60), stands('c', 90)])).toBe('u1 u2 a b c');
});

it('puts what was moved by hand last, and leaves a fallen book in its row', () => {
  expect(names([stands('moved', 0, { box: undefined }), stands('a', 0), stands('fell', 40, { flat: true, lean: 40 }), stands('b', 120)])).toBe('a fell b moved');
});

it('knows what lies in one stack', () => {
  expect([stacked(lies('a', 0, 0), lies('b', 40, 30)), stacked(lies('a', 0, 0), lies('b', 180, 30)), stacked(lies('a', 0, 0), stands('b', 0))]).toEqual([true, false, false]);
});
