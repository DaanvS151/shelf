import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { firstOf, ornamentsOn, roundTheRoom } from './ornaments';

const prop = (id: string, label: string, is?: string) => ({ id, kind: 'prop', label, is, shelf: 'top', where: {} });
const library = new Library({
  rooms: [], units: [{ id: 'u', compartments: [{ id: 'top' }] }], authors: [], works: [], copies: [], series: [], states: [], wishlist: [], people: [],
  items: [prop('owl', 'Hedwig', 'Wooden owl'), prop('p1', 'Pawn'), prop('p2', 'Pawn'), prop('ball', 'Exercise ball'), prop('x', 'Something round'), { id: 'b', kind: 'book', label: 'Dune', shelf: 'top', where: {} }],
} as unknown as Snapshot);

it('ornaments of the same name on one shelf count as one find', () => {
  expect(ornamentsOn(library, 'top').map(({ name, what, many }) => [name, what, many])).toEqual([['Hedwig', 'Wooden owl', 1], ['Pawn', undefined, 2], ['Exercise ball', undefined, 1]]);
  expect(firstOf(library, library.items.get('p2')!).id).toBe('p1');
});

it('what belongs to the room is told once', () => {
  const side = 'to the right of the bookcase';
  const said = roundTheRoom(library, library.units.get('u'), [{ kind: 'ball', side }, { kind: 'clock', side }, { kind: 'chess', side }]);
  expect(said).toContain(`station clock on the wall, which shows the time, ${side}.`);
  expect(said).not.toContain('ball');
  expect(roundTheRoom(library, undefined)).toBe('');
});
