import { describe, expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { bookMeant, booksIn, withoutMarks } from './marked';

const TITLES = { qa: 'Q & A', hobbit: 'The Hobbit', dune: 'Dune', children: 'Children of Dune', it: 'It', enders: 'Ender’s Game', poems: 'Poems', others: 'Poems' };
const library = new Library({
  rooms: [], units: [], authors: [], series: [], items: [], states: [], wishlist: [], people: [],
  works: [...Object.entries(TITLES).map(([id, title]) => ({ id, title })), { id: 'emma', title: 'Emma' }],
  copies: Object.keys(TITLES).map((id) => ({ id: `c-${id}`, work: id, status: 'on_shelf' })),
} as unknown as Snapshot);

describe('the book a number stands for', () => {
  it.each([
    ['another whole title right before it is that book', 'qa', 'I left my own story, The Hobbit', 'hobbit'],
    ['also between marks and quotes', 'qa', 'You mean *The Hobbit*,', 'hobbit'],
    ['the longest title counts', 'qa', 'Then Children of Dune', 'children'],
    ['an apostrophe is an apostrophe', 'qa', "Try Ender's Game", 'enders'],
    ['its own title said before that', 'dune', 'Dune is shorter than The Hobbit', 'dune'],
    ['no title', 'dune', 'It is about sand', 'dune'],
    ['a small word is no title', 'dune', 'You have it', 'dune'],
    ['half a word is no title', 'dune', 'the Unfit, or MeIt', 'dune'],
    ['a title that isn’t in the house', 'dune', 'unlike Emma', 'dune'],
    ['a title two books have', 'dune', 'the Poems', 'dune'],
    ['nothing was said since the last number', 'dune', '', 'dune'],
  ])('%s', (_, marked, text, book) => expect(bookMeant(library, marked, text)).toBe(book));

  it('is the one they asked about', () => {
    expect(bookMeant(library, 'dune', 'It stands beside The Hobbit', 'Where is Dune?')).toBe('dune');
  });
});

it('knows the books in an answer that has no numbers', () => {
  expect(booksIn(library, "For me it is Children of Dune. Or *The Hobbit*, and then Ender's Game.")).toEqual(['children', 'hobbit', 'enders']);
  expect(booksIn(library, 'It is about sand, and Poems, and The Hobbits, and a room with Dune in it')).toEqual([]);
});

it.each([
  ['Emma [b12], or (b3).', 'Emma, or.'],
  ['Good. [remember Likes books like Dune [b1]]', 'Good.'],
  ['Good [forget m3] and [+Stoner | John Williams] and [note: tall]', 'Good and and'],
  ['Good. [remember Likes', 'Good.'],
  ['He said [sic] it (before noon) [once].', 'He said [sic] it (before noon) [once].'],
])('takes the marks out of what nobody writes marks in: %s', (text, clean) => expect(withoutMarks(text)).toBe(clean));
