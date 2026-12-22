import { expect, test } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { howMany, volumeOf, writtenBy } from './written';

const people = ['Hugo', 'Carlyle', 'Hardy'];
const titles: [title: string, ...authors: string[]][] = [
  ['Condensations', 'Hugo', 'Carlyle'],
  ['Les Misérables', 'Hugo'],
  ['The French Revolution', 'Carlyle'],
  ['Heroes', 'Carlyle'],
  ['Treasury', 'Hardy'],
  ['Tess', 'Hardy'],
  ['Casterbridge', 'Hardy'],
];
const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [], units: [], series: [], items: [], states: [], wishlist: [],
  authors: people.map((name) => ({ id: name, name })),
  works: titles.map(([title, ...authors]) => ({ id: title, title, authors })),
  copies: [
    { id: '1', work: 'Condensations', status: 'on_shelf', contents: ['Les Misérables', 'The French Revolution'] },
    { id: '2', work: 'Heroes', status: 'on_shelf' },
    { id: '3', work: 'Treasury', status: 'on_shelf', contents: ['Tess', 'Casterbridge'] },
    { id: '4', work: 'Casterbridge', status: 'on_shelf' },
  ],
} satisfies Snapshot);
const by = (author: string) => writtenBy(library, author);
const names = (author: string) => by(author).books.map((b) => b.work.title);

test('a volume by many hands is one book of each of them, called by their own part', () => {
  expect(names('Hugo')).toEqual(['Les Misérables']);
  expect(howMany(by('Hugo'))).toBe('1 book');
  expect(names('Carlyle')).toEqual(['The French Revolution', 'Heroes']);
  expect(howMany(by('Carlyle'))).toBe('2 books');
});

test('of a collection of their own the parts are named too, and it counts once', () => {
  expect(names('Hardy')).toEqual(['Treasury', 'Tess', 'Casterbridge']);
  expect(howMany(by('Hardy'))).toBe('3 titles in 2 books');
});

test('which volume a title is in', () => {
  expect(volumeOf(library, library.book('Tess')!)?.work.title).toBe('Treasury');
  expect(volumeOf(library, library.book('Casterbridge')!)).toBeUndefined(); // it is there by itself as well
});
