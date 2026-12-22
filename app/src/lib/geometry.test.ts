import { describe, expect, it } from 'vitest';
import type { Box, Point } from '../data/types';
import { bounds, corners, fromSquare, inverse, isFront, project, unlean, wordIn } from './geometry';

const near = (a: readonly number[], b: readonly number[], digits = 6) => b.forEach((v, n) => expect(a[n]).toBeCloseTo(v, digits));

/** A bookcase photographed from the left: its right side is further away, so smaller. */
const slanted: Point[] = [[100, 80], [900, 200], [880, 1300], [120, 1500]];

describe('a bookcase in a photo', () => {
  it('has its corners where they were pointed out', () => {
    const m = fromSquare(slanted);
    ([[0, 0], [1, 0], [1, 1], [0, 1]] as Point[]).forEach((corner, n) => near(project(m, corner), slanted[n]));
  });

  it('has its middle where the diagonals cross, not halfway across the picture', () => {
    const [x, y] = project(fromSquare(slanted), [0.5, 0.5]);
    // On both diagonals: the areas of the triangles are nothing.
    const off = ([ax, ay]: Point, [bx, by]: Point) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    expect(off(slanted[0], slanted[2])).toBeCloseTo(0, 3);
    expect(off(slanted[1], slanted[3])).toBeCloseTo(0, 3);
    expect(x).toBeGreaterThan(510); // the near half takes more of the picture than the far half
  });

  it('can be measured from the photo: there and back is the same point', () => {
    const m = fromSquare(slanted);
    for (const point of [[0.1, 0.9], [0.73, 0.2], [0.5, 0.5]] as Point[]) near(project(inverse(m), project(m, point)), point);
  });

  it('is only accepted with its corners in order and not folded over', () => {
    const square: Point[] = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]];
    expect(isFront(square)).toBe(true);
    expect(isFront([[0.1, 0.1], [0.9, 0.2], [0.8, 0.9], [0.2, 0.8]])).toBe(true);
    expect(isFront([square[0], square[1], square[3], square[2]])).toBe(false); // two swapped: a bow tie
    expect(isFront([...square].reverse())).toBe(false);
    expect(isFront([[0.1, 0.1], [0.9, 0.1], [0.3, 0.3], [0.1, 0.9]])).toBe(false); // one corner pushed in
    expect(isFront([[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]])).toBe(false);
  });
});

describe('a leaning book', () => {
  /** The upright box around a book of this size, leaning this far. */
  const around = (w: number, h: number, degrees: number): Box => {
    const a = (Math.abs(degrees) * Math.PI) / 180;
    return [0, 0, w * Math.cos(a) + h * Math.sin(a), h * Math.cos(a) + w * Math.sin(a)];
  };

  it.each([0, 6, -14, 35])('of 28 by 205 mm is still that size at %i degrees', (degrees) => {
    near(unlean(around(28, 205, degrees), degrees), [28, 205]);
  });

  it('keeps its box when the lean can’t be right, instead of a size below nothing', () => {
    expect(unlean([0, 0, 30, 200], 30)).toEqual([30, 200]);
    expect(unlean([0, 0, 150, 150], 45)).toEqual([150, 150]);
  });
});

it('the box around some points, and the corners of a box', () => {
  expect(bounds(slanted)).toEqual([100, 80, 900, 1500]);
  expect(corners([1, 2, 3, 4])).toEqual([[1, 2], [3, 2], [3, 4], [1, 4]]);
});

describe('a number in a shelf', () => {
  const plain: Point[] = [[0, 0], [400, 0], [400, 300], [0, 300]];
  const slanted: Point[] = [[0, 0], [30, 0], [240, 260], [0, 260]]; // under the ceiling

  it('stands in the middle of a plain one', () => {
    expect(wordIn(plain, 2, 88)).toEqual({ x: 200, y: 150, size: 88 });
  });

  it('stands well inside a slanted one, smaller if it has to', () => {
    const { x, y, size } = wordIn(slanted, 1, 120);
    expect(x).toBeLessThan(100);
    expect(y).toBeGreaterThan(150);
    expect(size).toBeGreaterThan(50);
    expect(wordIn(slanted, 3, 120).size).toBeLessThan(size);
  });

  it('is smaller in a low one, and never too small to read', () => {
    expect(wordIn([[0, 0], [400, 0], [400, 60], [0, 60]], 2, 88).size).toBeLessThan(65);
    expect(wordIn([[0, 0], [400, 0], [400, 5], [0, 5]], 2, 90).size).toBeGreaterThan(25);
  });
});
