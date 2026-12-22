import { expect, test } from 'vitest';
import type { Box } from '../data/types';
import { asides, falls } from './pile';

const FLOOR = 300;
const book = (id: string, ...box: Box) => ({ id, kind: 'book' as const, box });
const thing = (id: string, ...box: Box) => ({ id, kind: 'prop' as const, box });
const drops = (...things: Parameters<typeof falls>[0]) => Object.fromEntries(falls(things, FLOOR));

const pile = [book('top', 0, 200, 190, 230), book('second', 2, 230, 188, 255), book('third', 0, 255, 192, 280), book('bottom', 0, 280, 190, 300)];

test('a pile nothing is wrong with stays as it is', () => {
  expect(drops(...pile)).toEqual({ top: 0, second: 0, third: 0, bottom: 0 });
});

test('the books above one that has gone come down by its thickness', () => {
  expect(drops(...pile.filter((b) => b.id !== 'third'))).toEqual({ top: 25, second: 25, bottom: 0 });
  expect(drops(pile[0], pile[3])).toEqual({ top: 50, bottom: 0 });
});

test('without the bottom one the rest lies on the board', () => {
  expect(drops(...pile.slice(0, 3))).toEqual({ top: 20, second: 20, third: 20 });
});

test('a whole shelf that was measured too high or too low comes down or up as one', () => {
  const moved = (by: number) => pile.map((b) => ({ ...b, box: [b.box[0], b.box[1] + by, b.box[2], b.box[3] + by] as Box }));
  expect(drops(...moved(-28))).toEqual({ top: 28, second: 28, third: 28, bottom: 28 });
  expect(drops(...moved(7))).toEqual({ top: -7, second: -7, third: -7, bottom: -7 });
});

test('boxes that overlap a little keep doing so: the pile grows no taller', () => {
  expect(drops(book('upper', 0, 240, 190, 275), book('lower', 0, 268, 190, 300))).toEqual({ upper: 0, lower: 0 });
});

test('a pile beside standing books is held up by none of them, also where they touch', () => {
  expect(drops(book('lying', 0, 200, 195, 230), book('standing', 188, 80, 230, 300))).toEqual({ lying: 70, standing: 0 });
});

test('books stand on a lying one, and lie on standing ones', () => {
  expect(drops(book('stands', 40, 60, 65, 268), book('lies', 0, 270, 190, 300))).toEqual({ stands: 2, lies: 0 });
  expect(drops(book('lies', 0, 60, 190, 90), book('short', 0, 110, 40, 300), book('tall', 40, 95, 80, 300))).toEqual({ lies: 5, short: 0, tall: 0 });
});

test('an ornament in front holds up a book only when no book does', () => {
  const ball = thing('ball', 0, 150, 200, 300);
  expect(drops(book('upper', 0, 120, 190, 150), book('lower', 0, 170, 190, 300), ball)).toMatchObject({ upper: 20 });
  expect(drops(book('upper', 0, 120, 190, 145), ball)).toMatchObject({ upper: 5 });
});

test('an ornament comes down with the books it stands on', () => {
  expect(drops(thing('owl', 50, 130, 100, 230), book('second', 0, 230, 190, 260))).toEqual({ owl: 40, second: 40 });
});

test('a book behind an ornament stands on the board, and so does an ornament behind another', () => {
  expect(drops(book('behind', 0, 60, 30, 270), thing('pawn', 5, 250, 20, 300), thing('box', 0, 170, 90, 275))).toEqual({ behind: 30, pawn: 0, box: 25 });
});

test('a ball in front of a pile is not pushed through the board', () => {
  expect(drops(thing('ball', 0, 100, 200, 308), book('lies', 20, 250, 190, 290))).toEqual({ ball: -8, lies: 10 });
});

test('a pile is not held up by a pawn, but books stand on a chessboard', () => {
  expect(drops(book('lies', 0, 220, 190, 262), thing('pawn', 40, 260, 60, 300))).toMatchObject({ lies: 38 });
  const board = { ...thing('board', 0, 230, 400, 300), flat: true };
  expect(drops(book('stands', 10, 60, 40, 255), board)).toMatchObject({ stands: 0 });
});

test('a lying book goes aside for what stands next to it, as far as there is room', () => {
  const lies = (x0: number, x1: number, top = 270) => ({ ...book('lies', x0, top, x1, top + 30), flat: true });
  const [left, right] = [book('left', 0, 60, 50, 300), book('right', 260, 60, 300, 300)];
  const move = (...things: Parameters<typeof asides>[0]) => asides(things, falls(things, FLOOR), 0, 400).get('lies');
  expect(move(left, lies(40, 230), right)).toBe(10);
  expect(move(left, lies(80, 270), right)).toBe(-10);
  expect(move(left, lies(40, 270), right)).toBeUndefined(); // too long either way
  expect(move(left, lies(60, 250), right)).toBeUndefined();
  expect(move({ ...left, lean: 9 }, lies(40, 230), right)).toBeUndefined(); // it leans over it
  expect(move(book('low', 0, 200, 50, 300), lies(40, 230, 100), book('under', 30, 130, 240, 300))).toBeUndefined(); // it lies on top
});
