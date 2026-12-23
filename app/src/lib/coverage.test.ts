import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Item, Unit } from '../data/types';
import { coverage, nextShelf, presumed } from './coverage';

const where: Item['where'] = { room: '', unit: '', shelf: '', spot: '', label: '' };
const library = (items: Partial<Item>[], units: Unit[] = []) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units, authors: [], works: [],
    series: [], copies: [], states: [], wishlist: [], items: items.map((item, n) => ({ id: `${n}`, kind: 'book', shelf: 's', where, ...item })),
  });
const shelf = (...items: Partial<Item>[]) => coverage(library(items), 's');

it('a shelf still needs a photo for the books nobody could read', () => {
  const half = shelf({ copy: 'a' }, { question: { confidence: 0.5 } }, {}, { label: 'half a title' }, { kind: 'prop' });
  expect(half).toMatchObject({ books: 4, unread: 3 }); // one with a question has no name yet; an ornament never counts
  expect(shelf({ copy: 'a' }, { copy: 'b' }).unread).toBe(0);
});

it('its colour goes from still to do to done, and an empty shelf has none', () => {
  const shades = [shelf({}, {}), shelf({ copy: 'a' }, {}), shelf({ copy: 'a' }, { copy: 'b' })].map((c) => c.shade);
  expect(new Set(shades).size).toBe(3);
  expect(shades.map((shade) => Number(/ (\d+)%/.exec(shade!)![1]))).toEqual([0, 50, 100]);
  expect(shelf({ kind: 'prop' })).toEqual({ books: 0, unread: 0, shade: undefined });
});

it('the shelf with the most books without a name comes next, until it is photographed', () => {
  const unit = { id: 'u', compartments: ['high', 'low', 'done'].map((id) => ({ id, name: id, polygon: [] })) } as unknown as Unit;
  const home = library([{ shelf: 'high' }, { shelf: 'low' }, { shelf: 'low' }, { shelf: 'done', copy: 'a' }], [unit]);
  expect(nextShelf(home, unit)?.id).toBe('low');
  expect(nextShelf(home, unit, new Set(['low']))?.id).toBe('high');
  expect(nextShelf(home, unit, new Set(['low', 'high']))).toBeUndefined();
  expect(nextShelf(home, undefined)).toBeUndefined();
});

it('a shelf that was photographed from close by has less to gain from another photo', () => {
  const unit = { id: 'u', compartments: ['tried', 'far'].map((id) => ({ id, name: id, polygon: [] })) } as unknown as Unit;
  const tried = { shelf: 'tried' };
  const far = { shelf: 'far', far: true };
  expect(nextShelf(library([tried, tried, tried, far], [unit]), unit)?.id).toBe('far');
  expect(nextShelf(library([tried, tried, tried, tried, tried, far], [unit]), unit)?.id).toBe('tried');
});

it('a photo is taken to be of the shelf that came next, until it has been read', () => {
  const shots = [{ next: 'a' }, { id: '1', next: 'b' }, { id: '2', next: 'c' }, { id: '3', next: 'd' }, {}];
  expect(presumed(shots, [{ id: '1', status: 'reading' }, { id: '2', status: 'done' }, { id: '3', status: 'failed' }])).toEqual(['a', 'b']);
});
