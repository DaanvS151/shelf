import { describe, expect, it } from 'vitest';
import type { Point, Unit } from '../data/types';
import { carcassOf, sameShelves } from './carcass';

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const unit = (board: number) => ({ width: 800, height: 900, depth: 300, compartments: [{ polygon: box(20, 20, 780, board) }, { polygon: box(20, board + 20, 780, 880) }] }) as Unit;

describe('a bookcase that was measured again', () => {
  it('is another one when a board has moved, not when somebody measured a little better', () => {
    const shelves = unit(400).compartments.map((c) => c.polygon);
    expect(sameShelves(unit(404), shelves)).toBe(true);
    expect(sameShelves(unit(450), shelves)).toBe(false);
    expect(sameShelves(unit(400), shelves.slice(1))).toBe(false);
  });

  it('is drawn with its board where it is now', () => {
    const heights = (board: number) => new Set(carcassOf(unit(board)).position.filter((_, n) => n % 3 === 1).map((y) => +y.toFixed(3)));
    expect(heights(450)).toContain(0.45);
    expect(heights(450)).not.toContain(0.5);
  });
});
