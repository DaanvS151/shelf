import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Item } from '../data/types';
import { coverage } from './coverage';

const where: Item['where'] = { room: '', unit: '', shelf: '', spot: '', label: '' };
const shelf = (...items: Partial<Item>[]) =>
  coverage(
    new Library({
      format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], authors: [], works: [],
      series: [], copies: [], states: [], wishlist: [], items: items.map((item, n) => ({ id: `${n}`, kind: 'book', shelf: 's', where, ...item })),
    }),
    's',
  );

it('a shelf still needs a photo for the books nobody could read', () => {
  const half = shelf({ copy: 'a' }, { question: { confidence: 0.5 } }, {}, { label: 'half a title' }, { kind: 'prop' });
  expect(half).toMatchObject({ books: 4, unread: 2 }); // one with a question has been read; an ornament never counts
  expect(shelf({ copy: 'a' }, { copy: 'b' }).unread).toBe(0);
});

it('its colour goes from still to do to done, and an empty shelf has none', () => {
  const shades = [shelf({}, {}), shelf({ copy: 'a' }, {}), shelf({ copy: 'a' }, { copy: 'b' })].map((c) => c.shade);
  expect(new Set(shades).size).toBe(3);
  expect(shades.map((shade) => Number(/ (\d+)%/.exec(shade!)![1]))).toEqual([0, 50, 100]);
  expect(shelf({ kind: 'prop' })).toEqual({ books: 0, unread: 0, shade: undefined });
});
