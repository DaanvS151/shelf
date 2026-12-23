import { describe, expect, it } from 'vitest';
import type { Named } from '../api';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { listed } from './listing';

const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], states: [], series: [], items: [],
  authors: [{ id: 'ja', name: 'Jane Austen' }],
  works: [{ id: 'four', title: 'Jane Austen: Four Novels', authors: ['ja'] }, { id: 'emma', title: 'Emma', authors: ['ja'] }],
  copies: [{ id: 'c', work: 'four', contents: ['emma'], status: 'on_shelf' }],
  wishlist: [{ id: 'w1', title: 'Dracula', authors: ['Bram Stoker'], note: 'the hardback' }],
} as unknown as Snapshot);

const done = (...wishes: Named[]) => {
  const { put, off } = listed(library, { said: [{ who: 'nell', text: 'Emma, Stoner and Dracula are on it.', books: [], wishes }] });
  return [...put.map((b) => `+ ${b.title}, ${b.author}`), ...off.map((w) => `- ${w.id}`)];
};

describe('what the librarian does with the wish list', () => {
  it('is what it marks, on the list or off it', () => {
    expect(done({ title: 'Stoner', author: 'John Williams', put: true })).toEqual(['+ Stoner, John Williams']);
    expect(done({ title: 'Dracula', off: true })).toEqual(['- w1']);
  });

  it('is nothing without its mark', () => {
    expect(done()).toEqual([]);
    expect(done({ title: 'Stoner', author: 'John Williams' })).toEqual([]);
  });

  it('is nothing when it is so already, or when the book is here inside a volume', () => {
    expect(done({ title: 'Dracula', author: 'Bram Stoker', put: true })).toEqual([]);
    expect(done({ title: 'Emma', author: 'Jane Austen', put: true })).toEqual([]);
    expect(done({ title: 'Emma', off: true })).toEqual([]);
  });

  it('also takes off a book that has come into the house', () => {
    const bought = new Library({ ...library.data, wishlist: [{ id: 'w2', title: 'Emma', authors: ['Jane Austen'] }] });
    expect(listed(bought, { said: [{ who: 'nell', text: '', books: [], wishes: [{ title: 'Emma', off: true }] }] }).off).toHaveLength(1);
  });
});
