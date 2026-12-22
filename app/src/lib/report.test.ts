import { describe, expect, it } from 'vitest';
import type { Capture, Outline, Scan, ScanEntry } from '../api';
import { askOf, fresh, isDoubtful, seenOn, told } from './report';

const books = (count: number, again = false) => Array.from({ length: count }, (): ScanEntry => ({ type: 'new', again: again || undefined }));

describe('what a scan says it did', () => {
  it.each([
    [books(1), '1 new book'],
    [[...books(5), ...books(8, true)], '5 new books and 8 second copies'],
    [books(1, true), '1 second copy'],
    [[], ''],
  ])('%#', (entries, text) => expect(fresh(entries)).toBe(text));

  it('begins with the most telling', () => {
    expect(told({ entries: books(2), counts: { new: 2, needs_photo: 1, unchanged: 4 } }, 'All as it was')).toEqual(['2 new books', "1 book couldn't be read", '4 books are where you left them']);
    expect(told({ entries: [], counts: { unchanged: 0 } }, 'All as it was')).toEqual(['All as it was']);
  });
});

describe('a photo that may not be of a bookcase', () => {
  const scan = (shelves: number, things: number, more: Partial<Scan> = {}): Scan => ({
    id: 's', status: 'done', started: '', photos: 1, counts: {}, overview: true, lost: 0, shelves: Array.from({ length: shelves }, (_, n) => String(n)), entries: books(things), ...more,
  });
  it.each([
    ['one book cut into five shelves', scan(5, 5), true],
    ['a bookcase', scan(5, 40), false],
    ['one shelf with one book', scan(1, 1), false],
    ['a photo from close by', scan(5, 5, { overview: false }), false],
    ['a scan that was undone', scan(5, 5, { status: 'undone' }), false],
  ])('%s', (_, what, doubtful) => expect(isDoubtful(what)).toBe(doubtful));
});

describe('what only a person can say about a photo', () => {
  const read = { status: 'done', placed: false, found: 4, spines: [{ quad: [], state: 'sure' }] } as Parameters<typeof askOf>[0];
  it.each([
    ['one that is being read', { ...read, status: 'reading' }, undefined],
    ['one that failed', { ...read, status: 'failed' }, 'failed'],
    ['a view from a window', { ...read, found: 0, spines: [] }, 'empty'],
    ['a shelf nobody knows', read, 'shelf'],
    ['a shelf we know', { ...read, placed: true }, undefined],
    ['a shelf full of vases', { ...read, placed: true, found: 0, spines: [{ quad: [], state: 'object' }] }, undefined],
    ['books that stand on another shelf', { ...read, placed: true, elsewhere: 'low' }, 'elsewhere'],
    ['one that nothing came of, whatever the reason', { ...read, placed: true, left: true }, 'shelf'],
    ['a book in somebody’s hand', { ...read, loose: [{}] }, undefined],
    ['a book that can’t be read', { ...read, loose: [] }, 'title'],
  ] as [string, Parameters<typeof askOf>[0], string | undefined][])('%s', (_, photo, ask) => expect(askOf(photo)).toBe(ask));
});

it('counts a book that is on two photos once', () => {
  const photo = (id: string, titles: (string | null)[], more: Partial<Capture> = {}) => ({ id, shelf: 'top', spines: titles.map((title): Outline => ({ quad: [], title, state: title ? 'sure' : 'unread' })), ...more });
  expect(seenOn([photo('a', ['Dune', 'Emma', null]), photo('b', ['Emma', 'Stoner', null])])).toBe(4);
  expect(seenOn([photo('a', ['Dune', 'Dune'])])).toBe(2);
  expect(seenOn([photo('a', ['Dune', null, null], { loose: [{ title: 'Emma', authors: [], confidence: 1, verdict: 'have' }] })])).toBe(1);
});
