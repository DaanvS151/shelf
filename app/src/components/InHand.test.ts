import { describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '../data/types';
import { check } from '../demo/lens';
import { found, Shelf } from '../demo/shelf';
import { anotherOf } from './InHand';

vi.mock('../lib/router', () => ({ go: () => {}, goBack: () => {} })); // needs a browser

const home = (title: string, author: string) =>
  new Shelf({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [], units: [],
    authors: [{ id: 'a', name: author }], works: [{ id: 'w', title, authors: ['a'] }], copies: [{ id: 'c', work: 'w', status: 'on_shelf' }],
    items: [], series: [], states: [], wishlist: [],
  } as Snapshot);

describe('another copy of a book in your hand', () => {
  it.each([
    ['Nineteen Eighty-Four', '1984', 'George Orwell'],
    ['Seven Novels', 'Jules Verne: Seven Novels', 'Jules Verne'],
    ['Emma', 'Emma', 'Jane Austen'],
  ])('is one of ours: %s, read as %s', (ours, read, author) => {
    const shelf = home(ours, author);
    const verdict = check(found({ title: read, authors: [author] }), shelf.library);
    expect(verdict.verdict).toBe('have');
    const book = anotherOf(verdict, shelf.library);
    expect(book).toMatchObject({ source: 'catalog', work_id: 'w', title: ours }); // as the server knows it too
    shelf.op({ kind: 'add_book', book, id: 'o', at: '' });
    expect(shelf.data.works.map((w) => w.title)).toEqual([ours]);
    expect(shelf.library.book('w')?.copies).toHaveLength(2);
  });
});
