import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import type { Item, Snapshot } from '../data/types';
import { keep } from './keep';
import { lastBook, lookedAt, onScreen, pointsAtBook, subject, subjectOn, withNumbers } from './subject';

vi.stubGlobal('history', { state: null, replaceState() {} });
vi.stubGlobal('location', { pathname: '/', search: '', hash: '' });
vi.stubGlobal('window', new EventTarget());
const { parse } = await import('./router');

const where = (spot: string): Item['where'] => ({ room: 'Study', unit: 'white bookcase', shelf: 'top shelf', spot, label: 'A' });
const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], wishlist: [],
  rooms: [{ id: 'r', name: 'Study' }],
  units: [{ id: 'u', room: 'r', label: 'A', name: 'white bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280, compartments: [{ id: 'top', label: 'A-1', name: 'top shelf', polygon: [] }] }],
  authors: [{ id: 'fh', name: 'Frank Herbert', bio: 'He grew up in Tacoma.' }],
  works: [{ id: 'dune', title: 'Dune', authors: ['fh'], year: 1965, about: 'A desert planet.' }, { id: 'emma', title: 'Emma' }],
  copies: [{ id: 'c1', work: 'dune', status: 'on_shelf' }, { id: 'c2', work: 'emma', status: 'lent', loan: { to: 'a friend', since: '2026-12-01' } }],
  items: [
    { id: 'i1', copy: 'c1', kind: 'book', shelf: 'top', where: where('far left') },
    { id: 'owl', kind: 'prop', label: 'Wooden owl', shelf: 'top', where: where('far right') },
    { id: 'dim', kind: 'book', label: 'TIDES', shelf: 'top', where: where('middle') },
    { id: 'blank', kind: 'book', shelf: 'top', where: where('middle') },
  ],
  series: [{ id: 's', name: 'Dune Chronicles', volumes: [{ title: 'Dune', number: 1, position: '1', work: 'dune' }, { title: 'Dune Messiah', number: 2, position: '2' }] }],
  states: [{ user: 'me', work: 'dune', status: 'read', rating: 4, notes: 'The appendix!' }],
} as Snapshot);

/** The owl has a name now. */
const named = new Library({ ...library.data, items: library.data.items.map((i) => (i.id === 'owl' ? { ...i, label: 'Hedwig', is: 'Wooden owl' } : i)) });

beforeEach(() => {
  keep.set('looked', undefined);
});

describe('what a question is about', () => {
  it.each([
    ['/book/dune?copy=c1', 'book:dune'], ['/series/s', 'series:s'], ['/author/fh', 'author:fh'], ['/shelf/top', 'shelf:top'], ['/unit/u', 'unit:u'],
    ['/item/owl', 'item:owl'], ['/explore?item=i1', 'item:i1'], [`/ask?about=${encodeURIComponent('book:dune')}`, 'book:dune'], ['/librarians?about=book%3Adune', 'book:dune'],
    ['/', undefined], ['/explore', undefined], ['/ask', undefined], ['/scan', undefined],
  ])('on %s', (path, key) => expect(subjectOn(parse(path))).toBe(key));

  it('is everything known about the book that is open', () => {
    const text = onScreen(library, 'book:dune');
    expect(text.split('\n')[0]).toBe('On their screen: the book Dune [book:dune] by Frank Herbert.');
    for (const part of ['1965', 'Study, white bookcase, top shelf, far left', 'number 1', 'missing: Dune Messiah', 'They have read it.', '4 of 5', 'The appendix!', 'A desert planet.', 'Tacoma']) expect(text).toContain(part);
    expect(onScreen(library, 'item:i1')).toContain('the book Dune'); // the one in your hand in 3D
    expect(onScreen(library, 'book:emma')).toContain('Lent to a friend since 2026-12-01.');
  });

  it('can be anything else that has a page', () => {
    expect(onScreen(library, 'series:s')).toContain('1. Dune [book:dune], read; 2. Dune Messiah [+Dune Messiah | Frank Herbert], NOT HERE');
    expect(onScreen(library, 'author:fh')).toContain('On their shelves: Dune [book:dune]');
    expect(onScreen(library, 'shelf:top')).toContain('Also there: Wooden owl.');
    expect(onScreen(library, 'item:owl')).toContain('not a book: Wooden owl [item:owl]');
    expect(onScreen(named, 'item:owl')).toContain('not a book: Hedwig (Wooden owl)');
    expect(onScreen(named, 'shelf:top')).toContain('Also there: Hedwig (Wooden owl).');
    expect(onScreen(library, 'item:dim')).toContain('it says "TIDES"');
    expect(onScreen(library, 'unit:u')).toContain('white bookcase');
    expect(subject(library, 'item:dim')!.questions).toContain('What is it about?');
    expect(subject(library, 'item:blank')!.questions).toEqual(['What could this be?']);
  });

  it('is also what stands beside it, known or not', () => {
    const at = (id: string, box: [number, number, number, number], more: Partial<Item>): Item => ({ id, kind: 'book', shelf: 'top', where: where(''), box, ...more });
    const row = new Library({
      ...library.data,
      items: [
        at('e', [0, 0, 30, 200], { copy: 'c2' }),
        at('blank', [30, 0, 60, 200], {}),
        at('i1', [60, 0, 100, 200], { copy: 'c1' }),
        at('owl', [110, 80, 150, 200], { kind: 'prop', label: 'Hedwig' }),
        at('dim', [160, 0, 200, 200], { label: 'TIDES', question: { candidate: { title: 'The Tides', authors: ['A. Sailor'] } } as Item['question'] }),
        at('low', [220, 170, 420, 200], { label: 'LOW', flat: true }),
        at('high', [225, 140, 420, 170], { label: 'HIGH', flat: true }),
      ],
    });
    expect(onScreen(row, 'book:dune')).toContain(
      "Beside it: on its left Emma [book:emma], with a book that isn't recognised yet in between; on its right probably The Tides [spine:dim] by A. Sailor (read on the spine, not confirmed yet), with an ornament, Hedwig [item:owl], in between.",
    );
    expect(onScreen(row, 'item:low')).toMatch(/on top of it probably HIGH \[spine:high\] \(/);
    expect(onScreen(row, 'shelf:top')).toContain('Also on it: probably The Tides [spine:dim] by A. Sailor');
    expect(onScreen(row, 'unit:u')).toContain('in full view: Hedwig [item:owl], top shelf.');
  });

  it('has questions that go without its name', () => {
    for (const key of ['book:dune', 'book:emma', 'series:s', 'author:fh', 'shelf:top', 'unit:u', 'item:owl', 'item:dim']) {
      const { title, questions } = subject(library, key)!;
      expect(questions.length).toBeGreaterThan(0);
      for (const q of questions) expect(q).not.toContain(title);
    }
  });

  it('is nothing when the thing is gone', () => {
    for (const key of ['book:x', 'item:x', 'series:x', 'author:x', 'shelf:x', 'unit:x', 'nonsense', '', undefined]) expect(onScreen(library, key)).toBe('');
  });
});

describe('what they looked at before', () => {
  it.each(['Give me a vibe check on this one', 'Would I like it?', 'Is it any good?', 'Tell me about it', 'What is this', 'What is it about?', 'Has anybody read this book?'])('is what they point at: %s', (question) => expect(pointsAtBook(question)).toBe(true));
  it.each(['Hello', 'What shall I read next?', 'A book that makes me laugh', 'It rained all day', 'What did you like that year?', 'How many books do I have?'])('is not: %s', (question) => expect(pointsAtBook(question)).toBe(false));

  it('gives the book, also when it was in their hand in 3D and something else came after', () => {
    expect(lastBook(library)).toBeUndefined();
    for (const key of ['book:emma', 'item:i1', 'author:fh']) lookedAt(key);
    expect(lastBook(library)?.work.id).toBe('dune');
    expect(lastBook(library, Date.now() + 1)).toBeUndefined();
  });

  it('goes along, the latest first, without what is open now', () => {
    for (const key of ['author:fh', 'book:emma', 'item:i1', 'book:dune']) lookedAt(key);
    expect(onScreen(library)).toBe('A moment ago they looked at, the latest first: the book Dune [book:dune] by Frank Herbert; the book Emma [book:emma]; the page of the author Frank Herbert.');
    const open = onScreen(library, 'book:dune');
    expect(open).toContain('Before this they looked at, the latest first: the book Emma [book:emma]; the page');
    expect(open.split('\n').at(-1)).not.toContain('Dune [');
  });
});

it('the librarian gets the numbers of the catalogue', () => {
  expect(withNumbers('Dune [book:dune]; Stoner [book:gone].', new Map([['dune', 12]]))).toBe('Dune [b12]; Stoner.');
  expect(withNumbers('Wooden owl [item:owl], and this [item:gone].', new Map([['item:owl', 5]]))).toBe('Wooden owl [o5], and this.');
  expect(withNumbers('TIDES [spine:dim].', new Map([['item:dim', 6]]))).toBe('TIDES [s6].');
});
