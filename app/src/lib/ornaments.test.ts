import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { asFound, called, firstOf, ornamentsOn, roundTheRoom } from './ornaments';

const prop = (id: string, label: string, is?: string) => ({ id, kind: 'prop', label, is, shelf: 'top', where: {} });
const library = new Library({
  rooms: [], units: [{ id: 'u', compartments: [{ id: 'top' }] }], authors: [], works: [], copies: [], series: [], states: [], wishlist: [], people: [],
  items: [prop('owl', 'Hedwig', 'Wooden owl'), prop('p1', 'Pawn'), prop('p2', 'Pawn'), prop('globe', 'Small globe'), prop('x', 'Something round'), { id: 'b', kind: 'book', label: 'Dune', shelf: 'top', where: {} }],
} as unknown as Snapshot);

it('ornaments of the same name on one shelf count as one find', () => {
  expect(ornamentsOn(library, 'top').map(({ name, what, many }) => [name, what, many])).toEqual([['Hedwig', 'Wooden owl', 1], ['Pawn', undefined, 2], ['Small globe', undefined, 1]]);
  expect(firstOf(library, library.items.get('p2')!).id).toBe('p1');
});

it('what belongs to the room is told once', () => {
  const side = 'to the right of the bookcase';
  const said = roundTheRoom(library, library.units.get('u'), [{ kind: 'clock', side }, { kind: 'chess', side }]);
  expect(said).toContain(`station clock on the wall, which shows the time, ${side}.`);
  expect(said).not.toContain('chess');
  expect(roundTheRoom(library, undefined)).toBe('');
});

it('a chess set is found as one thing, by its tallest piece', () => {
  const man = (id: string, label: string, box: number[], shelf: string) => ({ ...prop(id, label), box, shelf });
  const items = [man('pawn', 'Chess pawn', [0, 50, 28, 100], 'top'), man('king', 'Chess king', [40, 5, 70, 100], 'top'), man('board', 'Chessboard', [0, 200, 600, 300], 'low'), prop('owl', 'Owl')];
  const set = new Library({ ...library.data, units: [{ id: 'u', compartments: [{ id: 'top' }, { id: 'low' }] }], items } as unknown as Snapshot);
  expect(items.map(({ id }) => asFound(set, set.items.get(id)!).id)).toEqual(['king', 'king', 'king', 'owl']);
  expect(items.map(({ id }) => called(set, set.items.get(id)!))).toEqual(['Chess set', 'Chess set', 'Chess set', 'Owl']);
});
