import { describe, expect, it } from 'vitest';
import { CELL, occupied, occupying, type Taken } from './occupied';

const unit = { width: 1, height: 0.8 };
const spaces = [
  { left: 0.02, right: 0.48, floor: 0.02, tallest: 0.38 },
  { left: 0.52, right: 0.98, floor: 0.02, tallest: 0.38 },
  { left: 0.02, right: 0.48, floor: 0.42, tallest: 0.78 },
];
const book = (more: Partial<Taken> = {}): Taken => ({ x: 0.2, y: 0.12, wide: 0.04, high: 0.2, roll: 0, front: 0.02, back: 0.16, ...more });

/** How full it is round this point, close by; and where that begins and ends, in metres. */
const at = (map: ReturnType<typeof occupied>, x: number, y: number) => {
  const n = (Math.floor(y / CELL) * map.width + Math.floor(x / CELL)) * 4;
  return { near: map.data[n] / 255, front: map.data[n + 2] / 510, back: map.data[n + 3] / 510 };
};

describe('what stands on the shelves', () => {
  it('is known where it stands, and how deep', () => {
    const { near, front, back } = at(occupied(unit, spaces, [book()]), 0.2, 0.12);
    expect(near).toBe(1);
    expect(front).toBeCloseTo(0.02, 1);
    expect(back).toBeCloseTo(0.16, 1);
  });

  it('leaves nothing behind when it moves to another shelf', () => {
    const map = occupied(unit, spaces, [book({ x: 0.7 })]);
    expect(at(map, 0.7, 0.12).near).toBe(1);
    expect(map.data).toEqual(occupied(unit, spaces, [book({ x: 0.7 })]).data);
    expect(at(map, 0.2, 0.12).near).toBe(0);
  });

  it('never shades the shelf above or beside it', () => {
    const map = occupied(unit, spaces, [book({ x: 0.46, y: 0.28 })]);
    expect(at(map, 0.46, 0.44).near).toBe(0);
    expect(at(map, 0.53, 0.28).near).toBe(0);
  });

  it('knows a book that lies down, or leans', () => {
    const flat = occupied(unit, spaces, [book({ y: 0.04, roll: Math.PI / 2 })]);
    expect(at(flat, 0.28, 0.04).near).toBeGreaterThan(0.6);
    expect(at(flat, 0.2, 0.2).near).toBe(0);
    const leans = occupied(unit, spaces, [book({ roll: 0.4 })]);
    expect(at(leans, 0.2, 0.12).near).toBe(1);
    expect(at(leans, 0.165, 0.2).near).toBeGreaterThan(0.5); // its top went to the left
    expect(at(leans, 0.235, 0.2).near).toBe(0);
  });

  it('can be reckoned one shelf at a time, with a picture between two of them', () => {
    const work = occupying(unit, spaces, [book()]);
    for (const _ of spaces) expect(work.next().done).toBe(false);
    expect(work.next()).toEqual({ done: true, value: occupied(unit, spaces, [book()]) });
  });
});
