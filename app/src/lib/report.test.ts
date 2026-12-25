import { describe, expect, it } from 'vitest';
import type { Capture, Outline, Scan, ScanEntry } from '../api';
import { Library } from '../data/library';
import type { Item, Snapshot, Unit } from '../data/types';
import { asNow, askOf, fresh, isDoubtful, outcome, seenOn, shelvesOn, told, whereOf } from './report';

const books = (count: number, again = false) => Array.from({ length: count }, (): ScanEntry => ({ type: 'new', again: again || undefined }));

describe('what a scan says it did', () => {
  it.each([
    [books(1), '1 recognised'],
    [[...books(5), ...books(8, true)], '5 recognised and 8 second copies'],
    [books(1, true), '1 second copy'],
    [[], ''],
  ])('%#', (entries, text) => expect(fresh(entries)).toBe(text));

  it('begins with the most telling', () => {
    expect(told({ entries: books(2), counts: { new: 2, needs_photo: 1, unchanged: 4 } }, 'Nothing has changed')).toEqual(['2 books recognised', "7 books in this scan: 2 recognised, 4 were there already, 1 couldn't be read"]);
    expect(told({ entries: [], counts: { unchanged: 0 } }, 'Nothing has changed')).toEqual(['Nothing has changed']);
  });

  it.each([
    [[...books(1), ...books(1, true)], { unchanged: 5, moved_within: 1, not_seen: 2, far: 3 }, 1, ['1 book recognised', '12 books in this scan: 1 recognised, 1 second copy, 6 were there already, 3 too far away to read, 1 in your hand', "2 books aren't there any more"]],
    [[], { unchanged: 6 }, 0, ['Nothing has changed', 'All 6 books in this scan were there already']],
    [[], { unchanged: 1 }, 0, ['Nothing has changed', 'The one book in this scan was there already']],
    [[], { to_review: 2 }, 0, ['2 books to check']],
    [books(3), {}, 0, ['3 books recognised']],
    [books(3), { not_seen: 1 }, 0, ['3 books recognised', "1 book isn't there any more"]],
    [[], { not_seen: 1, unchanged: 4 }, 0, ["1 book isn't there any more", 'All 4 books in this scan were there already']],
  ] as [ScanEntry[], Scan['counts'], number, string[]][])('gives every book one place, and together they are all of them: %#', (entries, counts, hands, said) => {
    expect(told({ entries, counts }, 'Nothing has changed', hands)).toEqual(said);
  });
});

describe('what came of the books, as things are now', () => {
  const at = (id: string, more: Partial<Item>): Item => ({ id, kind: 'book', shelf: 's', where: {}, ...more }) as Item;
  const library = new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], authors: [], series: [], states: [], wishlist: [], rooms: [],
    units: [{ id: 'u', name: 'case', compartments: [{ id: 's', name: 'top shelf', polygon: [] }] }] as unknown as Unit[],
    works: [{ id: 'w-emma', title: 'Emma', authors: [] }, { id: 'w-dune', title: 'Dune', authors: [] }],
    copies: [{ id: 'c-emma', work: 'w-emma', status: 'on_shelf' }, { id: 'c-dune', work: 'w-dune', status: 'missing' }],
    items: [at('named', { copy: 'c-emma' }), at('asked', { question: {} }), at('vase', { kind: 'prop' }), at('nameless', {})],
  } as unknown as Snapshot);
  const now = (...entries: ScanEntry[]) => asNow({ counts: { to_review: entries.length, unchanged: 2 }, entries }, library);
  it.each([
    ['a question that is still open', { placement: 'asked' }, { to_review: 1 }],
    ['one that was answered', { placement: 'named' }, { new: 1 }],
    ['is it still that book? It is', { placement: 'named', stood: 'c-emma' }, { moved_within: 1 }],
    ['is it still that book? It is another', { placement: 'named', stood: 'c-dune' }, { new: 1, not_seen: 1 }],
    ['not a book after all', { placement: 'vase' }, { prop: 1 }],
    ['nobody knows it', { placement: 'nameless' }, { needs_photo: 1 }],
    ['gone since', { placement: 'gone' }, { needs_photo: 1 }],
  ])('%s', (_, entry, counts) => expect(now({ type: 'to_review', title: 'Read wrong', ...entry }).counts).toEqual({ unchanged: 2, ...counts }));

  it('the list of scans gives the same numbers as the report', () => {
    const { counts, entries } = asNow({ counts: { new: 95, unchanged: 2 }, entries: [...books(92), ...books(3, true)] }, library);
    expect(told({ counts, entries }, '')).toEqual(['92 books recognised', '97 books in this scan: 92 recognised, 3 second copies, 2 were there already']);
    expect(outcome({ id: 's', status: 'done', started: '', photos: 1, overview: false, lost: 0, shelves: ['s'], counts })).toBe('92 recognised, 3 second copies');
  });

  it('has the title that somebody gave it, and leaves a question alone until the library is there', () => {
    const entry: ScanEntry = { type: 'to_review', title: 'Read wrong', placement: 'named' };
    expect(now(entry).entries).toMatchObject([{ type: 'new', copy: 'c-emma', title: 'Emma' }]);
    expect(asNow({ counts: {}, entries: [{ ...entry, placement: 'gone' }] }, library, false).counts).toEqual({ to_review: 1 });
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
    ['what changed', { counts: { new: 4, moved_in: 1, moved_within: 1, to_review: 2, not_seen: 1 } }, '4 recognised, 1 moved here, 2 to check, 1 not seen'],
    ['second copies apart', { counts: { new: 95, again: 3 } }, '92 recognised, 3 second copies'],
    ['only a second copy', { counts: { new: 1, again: 1 } }, '1 second copy'],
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
