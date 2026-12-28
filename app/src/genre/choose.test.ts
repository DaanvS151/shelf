import { describe, expect, it } from 'vitest';
import { byNearness, forStands, MOST, place, type Volume } from './choose';
import type { Board, Stand } from './pack';

const book = (n: number, more: Partial<Volume> = {}): Volume => ({ id: `b${n}`, thick: 0.012 + (n % 7) * 0.006, high: 0.18 + (n % 5) * 0.015, deep: 0.12 + (n % 3) * 0.02, front: true, known: 1000 - n, writer: `w${n % 23}`, ...more });
const books = (n: number, more?: Partial<Volume>) => Array.from({ length: n }, (_, i) => book(i, more));
const boards: Board[] = Array.from({ length: 14 }, (_, n) => ({ at: [-1 + (n % 2) * 1.1, 0.4 + (n >> 1) * 0.3, -3], to: [(n % 2) * 1.1, 0.4 + (n >> 1) * 0.3, -3], high: 0.28, deep: 0.25, rank: n + 1 }));
const stands: Stand[] = [
  { at: [0, 1.2, -4], turn: 0, lean: 8, high: 0.3 },
  { at: [0.3, 0.8, -1.4], turn: -10, lean: 12, high: 0.3 },
  { at: [-0.2, 0.8, -1.3], turn: 8, lean: 12, high: 0.3 },
  { at: [2.4, 0.8, -0.4], turn: -60, lean: 12, high: 0.3 },
];

describe('the books of a room', () => {
  it('all have a place when there is room, and always the same one', () => {
    const one = place(books(100), boards, stands);
    expect(one.places.length).toBe(100);
    expect(one.left).toEqual([]);
    expect(place(books(100).reverse(), boards, stands).places.map((p) => p.id).sort()).toEqual(one.places.map((p) => p.id).sort());
    expect(place(books(100), boards, stands)).toEqual(one);
  });
  it('are the best known ones when there are too many', () => {
    const { places, left } = place(books(600), boards, stands);
    expect(places.length).toBeLessThanOrEqual(MOST);
    expect(places.length + left.length).toBe(600);
    const ids = places.map((p) => p.id);
    expect(ids.includes('b0')).toBe(true);
    expect(ids.includes('b599')).toBe(false);
  });
  it('stand beside each other, not in each other, and on the board', () => {
    const { places } = place(books(160), boards, stands);
    boards.forEach((board, n) => {
      const row = places.filter((p) => p.on === n && !p.lies);
      const all = books(160);
      const straight = row.filter((p) => Math.abs(p.e[2]) < 0.001).map((p) => ({ x: p.p[0], half: (all.find((b) => b.id === p.id)!.thick * p.scale) / 2 })).sort((a, b) => a.x - b.x);
      straight.forEach(({ x, half }, i) => {
        expect(x - half).toBeGreaterThan(board.at[0]);
        expect(x + half).toBeLessThan(board.to[0]);
        if (i) expect(x - half).toBeGreaterThanOrEqual(straight[i - 1].x + straight[i - 1].half - 0.0001);
      });
      for (const p of places) if (p.on === n) expect(p.p[1]).toBeGreaterThan(board.at[1]), expect(p.p[1]).toBeLessThan(board.at[1] + board.high);
    });
  });
  it('fill the boards they stand on well, so that no shelf looks bare', () => {
    const all = books(110);
    const { places } = place(all, boards, stands);
    const full = boards.map((_, n) => places.filter((p) => p.on === n).reduce((sum, p) => sum + all.find((b) => b.id === p.id)!.thick * p.scale, 0)).filter(Boolean);
    expect(full.reduce((a, b) => a + b, 0) / full.length).toBeGreaterThan(0.6); // boards of one metre
  });
  it('show the best known covers closest by', () => {
    expect(byNearness(stands).stands.map((s) => stands.indexOf(s)).slice(0, 2)).toEqual([2, 1]);
    const { close, places } = place(books(60), boards, stands);
    expect(close).toEqual(['b0', 'b1']);
    const first = places.find((p) => p.id === 'b0')!;
    expect(first).toMatchObject({ on: 'stand' });
    expect(first.p[2]).toBeGreaterThan(-1.6);
  });
  it('only stand with their cover to you if they have one, as long as some do', () => {
    const some = [...books(20, { front: false }), ...books(3).map((b, n) => ({ ...b, id: `c${n}`, known: 1 }))];
    expect(forStands(some, 3).map((b) => b.id).sort()).toEqual(['c0', 'c1', 'c2']);
  });
  it('make do with nothing', () => expect(place([], boards, stands).places.length).toBe(0));
});
