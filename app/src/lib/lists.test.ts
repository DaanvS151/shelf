import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { listsFor } from './lists';

const library = new Library({
  authors: [], rooms: [], units: [], items: [], series: [], people: [], me: 'me',
  works: [{ id: 'w', title: 'Nemesis', subjects: ['Detective and mystery stories'] }],
  copies: [{ id: 'c', work: 'w', status: 'lent' }],
  states: [{ user: 'me', work: 'w', status: 'reading' }],
  wishlist: [],
} as unknown as Snapshot);

it.each([
  ['lent out', 'Off the shelves', '1 book', '/lent'],
  ['Wish list', 'Wish list', 'Nothing at the moment', '/wishes'],
  ['reading', 'Reading', '1 book', '/books?show=reading'],
  ['crime', 'Crime', '1 book', '/books?kind=crime'],
  ['detective stories', 'Crime', '1 book', '/books?kind=crime'],
])('"%s" opens a list', (typed, name, line, to) => {
  expect(listsFor(typed, library)).toEqual([{ name, line, to }]);
});

it.each(['nemesis', 'the', 'books', 'cookbooks', 'reading lolita in tehran'])('"%s" opens none', (typed) => {
  expect(listsFor(typed, library)).toEqual([]);
});
