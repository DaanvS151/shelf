import { describe, expect, it } from 'vitest';
import { build } from '../demo/scan';
import { bounds } from '../lib/geometry';
import { boardsOf, kindOf, styleOf, type Colour } from './made';

const boards = (colour: Colour, others: Colour[] = []) => [...Array.from({ length: 40 }, (_, n) => colour.map((v) => v + (n % 5) * 3) as Colour), ...others];
const books: Colour[] = [[250, 240, 230], [10, 10, 60], [200, 30, 30], [0, 0, 0], [240, 220, 40]];

describe('what a bookcase is made of', () => {
  it.each<[string, Colour, string]>([
    ['the black one in the study', [50, 43, 38], 'painted-black'],
    ['the pine one in the loft', [130, 70, 30], 'pine'],
    ['oak in good light', [196, 154, 108], 'pine'],
    ['walnut', [88, 60, 42], 'dark-wood'],
    ['white, by day', [215, 214, 208], 'white'],
    ['white, by the light of a lamp', [214, 186, 146], 'white'],
    ['grey', [88, 90, 94], 'grey'],
  ])('%s', (_, colour, kind) => expect(kindOf(boards(colour, books))).toBe(kind));

  it('is white when nobody can tell', async () => {
    const { signal } = new AbortController();
    const place = { name: 'Box', room: 'Hall', rows: [1, 2] };
    expect(kindOf([])).toBe('white');
    expect(await styleOf(build(place, 'C', 'r'), signal)).toBe('painted-white');
    const photo = { image: 'gone', width: 100, height: 100, corners: [[0, 0], [1, 0], [1, 1], [0, 1]] as [number, number][] };
    expect(await styleOf(build(place, 'C', 'r', photo), signal)).toBe('white');
  });

  it('is seen on the boards, never in an opening', () => {
    const unit = build({ name: 'Box', room: 'Hall', rows: [1, 2] }, 'C', 'r');
    const inside = ([x, y]: number[]) => unit.compartments.some((c) => ((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3])(bounds(c.polygon)));
    const points = boardsOf(unit);
    expect(points).toHaveLength(60);
    expect(points.some(inside)).toBe(false);
    expect(points.every(([x, y]) => x > 0 && y > 0 && x < unit.width && y < unit.height)).toBe(true);
  });
});
