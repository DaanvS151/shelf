import { beforeEach, expect, test } from 'vitest';
import { Library } from '../data/library';
import type { Item, Snapshot } from '../data/types';
import { keep } from './keep';
import { drop, guessOf, inLine, lacking, leave, nameless, readOn, setAround, toName } from './round';

const round = ['a', 'b', 'c'].map((id) => ({ id }));
const ids = (...steps: string[]) => inLine(round, steps.map((id) => ({ id }))).map((i) => i.id).join('');

test('what is answered or left for later goes, and comes back in its place when that is undone', () => {
  expect(ids()).toBe('abc');
  expect(ids('b')).toBe('ac');
  expect(ids('b', 'a')).toBe('c');
  expect(ids('b', 'a', 'c')).toBe('');
});

const where: Item['where'] = { room: 'Study', unit: 'Bookcase', shelf: '', spot: '', label: '' };
const spine = (id: string, shelf: string, n: number, more: Partial<Item> = {}): Item => ({ id, kind: 'book', shelf, order: n, box: [n * 30, 100, n * 30 + 25, 300], where, ...more });
const home = (items: Item[], parts: Partial<Snapshot> = {}) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }],
    units: [
      {
        id: 'u', room: 'r', label: 'A', name: 'Bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
        compartments: ['one', 'two'].map((id, n) => ({ id, label: id, name: id, polygon: [[0, n * 330], [800, n * 330], [800, n * 330 + 330], [0, n * 330 + 330]] })),
      },
    ],
    authors: [{ id: 'fh', name: 'Frank Herbert' }], works: [{ id: 'dune', title: 'Dune', authors: ['fh'] }], series: [], copies: [{ id: 'c', work: 'dune', status: 'on_shelf' }], states: [], wishlist: [],
    items, ...parts,
  });
const order = (library: Library, shelf?: string) => toName(library, shelf).map((i) => i.id).join(' ');

beforeEach(() => ['put-off', 'dropped'].forEach((key) => keep.set(key, undefined)));

test('the easiest books come first, and what was left for later last, also next time', () => {
  const question = { candidate: { title: 'Emma', raw: {} } };
  const library = home([
    spine('blank', 'one', 0), spine('read', 'one', 1, { label: 'Emma' }),
    spine('named', 'two', 0, { copy: 'c' }), spine('beside', 'two', 1), spine('asked', 'two', 2, { far: true, question }),
  ]);
  expect(order(library)).toBe('asked read beside blank');
  expect(order(library, 'two')).toBe('beside asked');
  expect(library.questions).toEqual([]); // nobody is asked about what was seen from afar, unless they sit down to it
  leave('asked');
  leave('read');
  expect(order(library)).toBe('beside blank asked read');
  leave('asked', true);
  expect(order(library)).toBe('asked beside blank read');
});

test('what was read is filled in, but a writer is not a title', () => {
  expect(readOn(spine('a', 'one', 0, { label: 'Dune', by: ['Frank Herbert'] }))).toEqual({ title: 'Dune', author: 'Frank Herbert' });
  expect(readOn(spine('a', 'one', 0, { label: 'FRANK HERBERT', by: ['Frank Herbert'] }))).toEqual({ title: '', author: 'Frank Herbert' });
});

test('what is missing of the series by that writer is offered', () => {
  const series = [{ id: 's', name: 'Dune', volumes: [{ title: 'Dune', number: 1, work: 'dune' }, { title: 'Dune Messiah', number: 2 }] }];
  const library = home([spine('named', 'one', 0, { copy: 'c' })], { series });
  expect(lacking(library, spine('a', 'one', 1, { by: ['Frank Herbert'] })).map((c) => c.title)).toEqual(['Dune Messiah']);
  expect(lacking(library, spine('a', 'one', 1))).toEqual([]);
});

test('a set begins as those beside each other that look alike', () => {
  const red = { colour: '#a02020' };
  const books = [spine('a', 'one', 0, { colour: '#2020a0' }), spine('b', 'one', 1, red), spine('c', 'one', 2, red), spine('d', 'one', 3, { ...red, copy: 'c' }), spine('e', 'one', 4, red)];
  expect(setAround(books, books[1])).toEqual(['b', 'c']);
  expect(setAround(books, books[0])).toEqual(['a']);
});

test('the next number of a set follows the volume before it', () => {
  const copies = [{ id: 'c', work: 'dune', status: 'on_shelf' as const, set: 'Works', volume: '12' }];
  const item = spine('d', 'one', 0, { copy: 'c' });
  expect(home([item], { copies }).volumeAfter(item, 'works')).toBe(13);
  expect(home([item], { copies }).volumeAfter(item, 'Letters')).toBeUndefined();
  expect(home([item]).volumeAfter(undefined, 'Works')).toBeUndefined();
});

test('a suggestion nobody was sure of is not made again as a missing volume, nor filled in as if it was read', () => {
  const series = [{ id: 's', name: 'Dune', volumes: [{ title: 'Dune', number: 1, work: 'dune' }, { title: 'Dune Messiah', number: 2 }] }];
  const item = spine('a', 'one', 1, { far: true, label: 'Dune Messiah', by: ['Frank Herbert'] });
  const library = home([spine('named', 'one', 0, { copy: 'c' }), item, spine('blank', 'one', 2)], { series });
  expect(guessOf(library, item)?.title).toBe('Dune Messiah');
  expect(order(library)).toBe('a blank');
  drop('a');
  expect(guessOf(library, item)).toBeUndefined();
  expect(readOn(item)).toEqual({ title: '', author: '' });
  expect(order(library)).toBe('blank a');
  drop('a', true);
  expect(guessOf(library, item)?.title).toBe('Dune Messiah');
  expect(order(library)).toBe('a blank');
});

test('all books without a name come shelf by shelf, as they stand, without those that were just answered', () => {
  const library = home([
    spine('low', 'two', 0), spine('right', 'one', 2), spine('left', 'one', 0), spine('named', 'one', 1, { copy: 'c' }), spine('owl', 'two', 1, { kind: 'prop' }),
  ]);
  const seen = (...but: string[]) => nameless(library, but).map(({ place, books }) => `${place.shelf.id}: ${books.map((i) => i.id).join(' ')}`);
  expect(seen()).toEqual(['one: left right', 'two: low']);
  expect(seen('low', 'left')).toEqual(['one: right']); // a shelf without any is left out
});
