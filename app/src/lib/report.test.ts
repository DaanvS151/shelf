import { describe, expect, it } from 'vitest';
import type { Scan, ScanEntry } from '../api';
import { fresh, isDoubtful, told } from './report';

const books = (count: number, again = false) => Array.from({ length: count }, (): ScanEntry => ({ type: 'new', again: again || undefined }));

describe('what a scan says it did', () => {
  it.each([
    [books(1), '1 new book'],
    [[...books(5), ...books(8, true)], '5 new books and 8 you already had'],
    [books(3, true), '3 books you already had'],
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
