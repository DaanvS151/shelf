import { describe, expect, it } from 'vitest';
import type { Capture, Outline, Scan, ScanEntry } from '../api';
import { Library } from '../data/library';
import type { Unit } from '../data/types';
import { askOf, fresh, isDoubtful, outcome, seenOn, shelvesOn, told, whereOf } from './report';

const books = (count: number, again = false) => Array.from({ length: count }, (): ScanEntry => ({ type: 'new', again: again || undefined }));

describe('what a scan says it did', () => {
  it.each([
    [books(1), '1 recognised'],
    [[...books(5), ...books(8, true)], '5 recognised and 8 second copies'],
    [books(1, true), '1 second copy'],
    [[], ''],
  ])('%#', (entries, text) => expect(fresh(entries)).toBe(text));

  it('begins with the most telling', () => {
    expect(told({ entries: books(2), counts: { new: 2, needs_photo: 1, unchanged: 4 } }, 'Nothing has changed')).toEqual(['2 books recognised', "1 book couldn't be read", "4 books haven't moved"]);
    expect(told({ entries: [], counts: { unchanged: 0 } }, 'Nothing has changed')).toEqual(['Nothing has changed']);
  });
});

describe('a scan in the list of them', () => {
  const unit = (id: string, room: string, shelves: string[]) =>
    ({ id, room, name: `${id} case`, compartments: shelves.map((name) => ({ id: `${id} ${name}`, name, polygon: [] })) }) as unknown as Unit;
  const library = new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], authors: [], works: [], series: [], copies: [], states: [], wishlist: [], items: [],
    rooms: [{ id: 'study', name: 'Study' }, { id: 'hall', name: 'Hall' }],
    units: [unit('tall', 'study', ['right section, third shelf from the top', 'bottom shelf']), unit('low', 'hall', ['top shelf'])],
  });
  const scan = (more: Partial<Scan>): Scan => ({ id: 's', status: 'done', started: '', photos: 1, counts: {}, overview: false, lost: 0, shelves: [], ...more });
  const [third, bottom, top] = ['tall right section, third shelf from the top', 'tall bottom shelf', 'low top shelf'];
  it.each([
    ['one shelf', { shelves: [third] }, 'Study · right, 3rd shelf'],
    ['a few of one bookcase', { shelves: [third, bottom], photos: 2 }, 'Study · 2 shelves'],
    ['shelves in two rooms', { shelves: [third, top], photos: 2 }, '2 shelves'],
    ['all of a bookcase', { shelves: [third, bottom], overview: true }, 'Tall case, all of it'],
    ['a book in a hand', {}, 'A book in your hand'],
    ['two of them', { photos: 2 }, '2 photos of books in your hand'],
    ['a photo nothing came of', { lost: 1 }, '1 photo'],
    ['one that is still going on', { status: 'open' as const, photos: 3 }, '3 photos'],
    ['a shelf that is gone since', { shelves: ['old'], lost: 1 }, '1 photo'],
  ])('%s: where', (_, more, where) => expect(whereOf(scan(more), library)).toBe(where));

  it.each([
    ['what changed', { counts: { new: 4, moved_in: 1, moved_within: 1, not_seen: 1 } }, '4 recognised, 2 moved, 1 not seen'],
    ['nothing did', { shelves: ['s'], counts: { unchanged: 9 } }, 'nothing changed'],
    ['a book in a hand', { shelves: [] }, ''],
    ['a photo that waits for an answer', { lost: 2 }, '2 photos need your help'],
    ['shelves a wide photo is too far away for', { lost: 2, overview: true }, 'nothing changed'],
    ['one that was undone', { status: 'undone' as const, counts: { new: 4 } }, 'undone'],
  ])('%s: what came of it', (_, more, text) => expect(outcome(scan(more))).toBe(text));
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

it('a book in a hand is no photo of the shelf behind it', () => {
  expect(shelvesOn([{ shelf: 'top' }, { shelf: 'low', loose: [] }, { shelf: null }])).toEqual(['top']);
});
