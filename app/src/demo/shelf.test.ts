import { describe, expect, it } from 'vitest';
import type { Art, Change, Item, Snapshot, Unit } from '../data/types';
import { project } from '../lib/geometry';
import { found, Refusal, Shelf } from './shelf';

const where = (label: string, shelf: string): Item['where'] => ({ room: 'Study', unit: 'White bookcase', shelf, spot: '', label });
const bookcase: Unit = {
  id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
  outline: [[0, 0], [800, 0], [800, 660], [0, 660]],
  photo: { image: 'photos/a.jpg', width: 1600, height: 1320, fromFace: [[2, 0.1, 5], [0, 2, 7], [0, 0.0001, 1]] },
  compartments: [
    { id: 'top', label: 'A-1', name: 'top shelf', polygon: [[0, 0], [800, 0], [800, 330], [0, 330]] },
    { id: 'low', label: 'A-2', name: 'bottom shelf', polygon: [[0, 330], [800, 330], [800, 660], [0, 660]] },
  ],
};

/** Dune is number 1 of its series; the next two are not here. An unread spine stands next to it. */
const home = (parts: Partial<Snapshot> = {}): Snapshot => ({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [{ id: 'me', name: 'Me', role: 'owner' }],
  rooms: [{ id: 'r', name: 'Study' }],
  units: [bookcase],
  authors: [{ id: 'fh', name: 'Frank Herbert' }, { id: 'ja', name: 'Jane Austen' }],
  works: [{ id: 'dune', title: 'Dune', authors: ['fh'] }, { id: 'emma', title: 'Emma', authors: ['ja'] }],
  series: [
    {
      id: 's', name: 'Dune',
      volumes: [{ title: 'Dune', number: 1, work: 'dune' }, { title: 'Dune Messiah', number: 2 }, { title: 'Children of Dune', number: 3 }],
    },
  ],
  copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf' }, { id: 'c-emma', work: 'emma', status: 'on_shelf' }],
  items: [
    { id: 'i-dune', copy: 'c-dune', kind: 'book', shelf: 'top', order: 0, box: [10, 100, 40, 320], where: where('A-1', 'top shelf') },
    { id: 'i-unread', kind: 'book', shelf: 'top', order: 1, box: [42, 110, 60, 320], image: 'spines/unread.jpg', where: where('A-1', 'top shelf') },
    { id: 'i-emma', copy: 'c-emma', kind: 'book', shelf: 'low', order: 0, box: [10, 430, 30, 650], where: where('A-2', 'bottom shelf') },
  ],
  states: [], wishlist: [],
  ...parts,
});

function open(parts?: Partial<Snapshot>) {
  const shelf = new Shelf(home(parts));
  let n = 0;
  return {
    shelf,
    op: (change: Change) => shelf.op({ ...change, id: `op${++n}`, at: '2026-12-22T21:15:00.000Z' }),
    gaps: () => shelf.library.gaps.flatMap((g) => g.missing.map((v) => v.title)),
    standing: (id: string) => shelf.library.itemsOn(id).map((i) => shelf.library.titleOf(i)),
  };
}
const messiah = { title: 'Dune Messiah', authors: ['Frank Herbert'], year: 1969, series: [{ name: 'Dune', position: '2' }] };

describe('a book that is added', () => {
  it('stands at the end of its shelf and closes the gap in its series', () => {
    const { op, gaps, standing } = open();
    expect(gaps()).toEqual(['Dune Messiah', 'Children of Dune']);
    op({ kind: 'add_book', book: messiah, shelf: 'low' });
    expect(gaps()).toEqual(['Children of Dune']);
    expect(standing('low')).toEqual(['Emma', 'Dune Messiah']);
  });

  it('closes it too when nobody says it belongs to a series, but not for another writer’s book of that name', () => {
    const ours = open();
    ours.op({ kind: 'add_book', book: { title: 'Dune Messiah', authors: ['F. Herbert'] } });
    expect(ours.gaps()).toEqual(['Children of Dune']);
    const other = open();
    other.op({ kind: 'add_book', book: { title: 'Dune Messiah', authors: ['Somebody Else'] } });
    expect(other.gaps()).toEqual(['Dune Messiah', 'Children of Dune']);
  });

  it('is a second copy when we have it already, under the same writer', () => {
    const { op, shelf } = open();
    op({ kind: 'add_book', book: { title: 'DUNE', authors: ['Herbert, Frank'] } });
    op({ kind: 'add_book', book: messiah });
    expect(shelf.library.book('dune')?.copies).toHaveLength(2);
    expect(shelf.data.authors.map((a) => a.name)).toEqual(['Frank Herbert', 'Jane Austen']);
    expect(shelf.library.booksBy('fh').map((b) => b.work.title)).toEqual(['Dune', 'Dune Messiah']);
  });

  it('is no longer a wish', () => {
    const { op, shelf } = open({ wishlist: [{ id: 'w1', title: 'Dune messiah' }, { id: 'w2', title: 'Persuasion' }] });
    op({ kind: 'add_book', book: messiah });
    expect(shelf.data.wishlist.map((w) => w.title)).toEqual(['Persuasion']);
  });

  it('begins a series that is new here, and the next volume finds its place in it', () => {
    const { op, shelf } = open();
    op({ kind: 'add_book', book: { title: 'Mort', authors: ['Terry Pratchett'], series: [{ name: 'Discworld', position: '4' }] } });
    op({ kind: 'add_book', book: { title: 'Equal Rites', authors: ['Terry Pratchett'], series: 'Discworld series', volume: 3 } });
    expect(shelf.data.series.find((s) => s.name === 'Discworld')?.volumes.map((v) => [v.number, v.title])).toEqual([[3, 'Equal Rites'], [4, 'Mort']]);
  });
});

describe('a book that goes', () => {
  it('leaves its gap again, and closes it when that was a mistake', () => {
    const { op, shelf, gaps, standing } = open();
    op({ kind: 'add_book', book: messiah });
    op({ kind: 'remove', copy: 'c-dune' });
    expect(gaps()).toEqual(['Dune', 'Children of Dune']);
    expect(standing('top')).toEqual(['Not read yet']);
    op({ kind: 'restore', copy: 'c-dune' });
    expect(gaps()).toEqual(['Children of Dune']);
    expect(standing('top')).toEqual(['Dune', 'Not read yet']);
    expect(shelf.library.items.get('i-dune')?.box).toEqual([10, 100, 40, 320]);
  });

  it('leaves no gap when there is another copy', () => {
    const { op, gaps } = open({ copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf' }, { id: 'c-dune-2', work: 'dune', status: 'on_shelf' }] });
    op({ kind: 'remove', copy: 'c-dune' });
    expect(gaps()).toEqual(['Dune Messiah', 'Children of Dune']);
  });

  it('takes its volumes along when it was the whole series in one', () => {
    const { op, shelf } = open({
      works: [{ id: 'all', title: 'The Lord of the Rings' }, { id: 'hobbit', title: 'The Hobbit' }],
      copies: [{ id: 'c-all', work: 'all', status: 'on_shelf' }, { id: 'c-hobbit', work: 'hobbit', status: 'on_shelf' }],
      items: [],
      series: [{ id: 's', name: 'Middle-earth', volumes: [{ title: 'The Hobbit', number: 0, work: 'hobbit' }, { title: 'The Fellowship of the Ring', number: 1, inside: 'all' }, { title: 'The Two Towers', number: 2, inside: 'all' }] }],
    });
    op({ kind: 'remove', copy: 'c-all' });
    expect(shelf.library.gaps.map((g) => g.missing.map((v) => v.title))).toEqual([['The Fellowship of the Ring', 'The Two Towers']]);
  });

  it('can’t go twice, or be lent afterwards', () => {
    const { op } = open();
    op({ kind: 'remove', copy: 'c-emma' });
    expect(() => op({ kind: 'remove', copy: 'c-emma' })).toThrow(Refusal);
    expect(() => op({ kind: 'lend', copy: 'c-emma', to: 'a friend' })).toThrow("That book isn't in the library any more");
    expect(() => op({ kind: 'restore', copy: 'never here' })).toThrow(Refusal);
  });
});

describe('a book that was moved', () => {
  it('is back where it was when that was a mistake, and not when something else was done since', () => {
    const { op, shelf, standing } = open();
    const before = shelf.data;
    op({ kind: 'lend', copy: 'c-dune', to: 'a friend' });
    const lent = shelf.library.copies.get('c-dune');
    op({ kind: 'move', copy: 'c-dune', shelf: 'low' });
    expect(standing('low')).toEqual(['Emma', 'Dune']);
    op({ kind: 'restore', copy: 'c-dune' });
    expect(shelf.data.items).toEqual(before.items);
    expect(shelf.library.copies.get('c-dune')).toEqual(lent);

    op({ kind: 'move', copy: 'c-dune', shelf: 'low' });
    op({ kind: 'copy_notes', copy: 'c-dune', notes: 'Signed' });
    op({ kind: 'restore', copy: 'c-dune' });
    expect(standing('low')).toEqual(['Emma', 'Dune']);
  });
});

describe('a book that is shown as it was printed', () => {
  const art: Art = { spine: 'art/dune.webp', share: [0, 0.5], finish: 'matt', colour: '#224466' };
  const parts = { copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf' as const, art }, { id: 'c-emma', work: 'emma', status: 'on_shelf' as const }] };

  it('is as thick as it was after it came back, however often that happens', () => {
    const { op, shelf } = open(parts);
    const before = shelf.data.items;
    expect(shelf.library.items.get('i-dune')?.box).toEqual([10, 100, 25, 320]); // half of what was measured is its spine
    for (let n = 0; n < 2; n++) {
      op({ kind: 'move', copy: 'c-dune', shelf: 'low' });
      op({ kind: 'restore', copy: 'c-dune' });
      expect(shelf.data.items).toEqual(before);
      op({ kind: 'remove', copy: 'c-dune' });
      op({ kind: 'restore', copy: 'c-dune' });
      expect(shelf.data.items).toEqual(before);
    }
  });

  it('is so too when it was taken for another book, and put back', () => {
    const items = home().items.map((i) => (i.id === 'i-dune' ? { ...i, question: { candidate: { title: 'Dune', raw: { title: 'Dune', work_id: 'dune' } } } } : i));
    const { op, shelf } = open({ ...parts, items });
    shelf.accept('i-dune', { title: 'Persuasion', authors: ['Jane Austen'] });
    op({ kind: 'put_back', copy: 'c-dune' });
    expect(shelf.data.items.find((i) => i.copy === 'c-dune')).toMatchObject({ box: [10, 100, 40, 320] });
    expect(shelf.library.placeOf(shelf.library.copies.get('c-dune')!)?.box).toEqual([10, 100, 25, 320]);
  });
});

describe('a book that turns out to be another', () => {
  it('keeps nothing of how the wrong one was printed', () => {
    const { op, shelf } = open({ copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf', isbn: '9780441172719', publisher: 'Ace', contents: ['dune', 'emma'], notes: 'From the market' }] });
    op({ kind: 'correct', copy: 'c-dune', book: { title: 'Dune', authors: ['Frank Herbert'] } });
    expect(shelf.library.copies.get('c-dune')).toMatchObject({ isbn: '9780441172719', publisher: 'Ace' }); // it was right after all
    op({ kind: 'correct', copy: 'c-dune', book: messiah });
    const { isbn, publisher, contents, notes } = shelf.library.copies.get('c-dune')!;
    expect([isbn, publisher, contents, notes]).toEqual([undefined, undefined, undefined, 'From the market']);
  });

  it('takes over how somebody spells it, and who wrote it', () => {
    const { op, shelf } = open({ works: [{ id: 'dune', title: 'dune' }, { id: 'emma', title: 'Emma', authors: ['ja'] }] });
    const { work } = op({ kind: 'correct', copy: 'c-dune', book: { source: 'manual', title: 'Dune', authors: ['Frank Herbert'] } }) as { work: string };
    expect(work).toBe('dune');
    expect(shelf.library.book('dune')).toMatchObject({ work: { title: 'Dune' }, byline: 'Frank Herbert' });
  });

  it('stays where it stands, opens one gap and closes the other', () => {
    const { op, shelf, gaps, standing } = open();
    op({ kind: 'correct', copy: 'c-dune', book: messiah });
    expect(standing('top')).toEqual(['Dune Messiah', 'Not read yet']);
    expect(shelf.library.items.get('i-dune')?.copy).toBe('c-dune');
    expect(gaps()).toEqual(['Dune', 'Children of Dune']);
  });

  it('closes the gap and grants the wish too when the library has heard of it before', () => {
    const { op, shelf, gaps } = open({
      works: [{ id: 'dune', title: 'Dune', authors: ['fh'] }, { id: 'emma', title: 'Emma', authors: ['ja'] }, { id: 'messiah', title: 'Dune Messiah', authors: ['fh'] }],
      wishlist: [{ id: 'w1', title: 'Dune Messiah', work: 'messiah' }],
    });
    op({ kind: 'correct', copy: 'c-emma', book: messiah });
    expect(gaps()).toEqual(['Children of Dune']);
    expect(shelf.data.wishlist).toEqual([]);
  });
});

describe('a wish', () => {
  it('leaves the gap it is meant for', () => {
    const { op, shelf, gaps } = open();
    op({ kind: 'wish', title: 'Dune Messiah', authors: ['Frank Herbert'], series: 's' });
    expect(shelf.data.wishlist).toMatchObject([{ title: 'Dune Messiah', series: 's', by: 'me' }]);
    expect(gaps()).toEqual(['Dune Messiah', 'Children of Dune']);
  });

  it('leaves the gap too when it comes from the lens, with a record that names the series', () => {
    const { op, gaps } = open();
    op({ kind: 'wish', title: 'Dune Messiah', authors: ['Frank Herbert'], book: messiah });
    expect(gaps()).toEqual(['Dune Messiah', 'Children of Dune']);
  });
});

describe('a spine nobody could read', () => {
  const asked = (question: Item['question']) => home().items.map((i) => (i.id === 'i-unread' ? { ...i, label: 'Dune M…', question } : i));
  const suggestion = { candidate: { title: 'Dune Messiah', raw: messiah }, confidence: 0.7 };

  it('becomes the book that was suggested', () => {
    const { shelf, gaps, standing } = open({ items: asked(suggestion) });
    const { copy } = shelf.accept('i-unread');
    expect(standing('top')).toEqual(['Dune', 'Dune Messiah']);
    expect(shelf.library.questions).toEqual([]);
    expect(shelf.library.copies.get(copy)?.spine).toBe('spines/unread.jpg');
    expect(gaps()).toEqual(['Children of Dune']);
  });

  it('becomes another book when the person knows better', () => {
    const { shelf, standing } = open({ items: asked(suggestion) });
    shelf.accept('i-unread', { title: 'Persuasion', authors: ['Jane Austen'] });
    expect(standing('top')).toEqual(['Dune', 'Persuasion']);
    expect(shelf.library.booksBy('ja').map((b) => b.work.title)).toEqual(['Emma', 'Persuasion']);
  });

  it('may be the copy that was missing, and is not a second one then', () => {
    const { shelf } = open({ copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf' }, { id: 'c-emma', work: 'emma', status: 'missing' }], items: home().items.filter((i) => i.id !== 'i-emma') });
    expect(shelf.accept('i-unread', { title: 'Emma', authors: ['Jane Austen'] }).copy).toBe('c-emma');
    expect(shelf.library.book('emma')?.copies).toMatchObject([{ id: 'c-emma', status: 'on_shelf' }]);
  });

  it('is a second copy when the first one is only lent out', () => {
    const { shelf } = open({ copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf' }, { id: 'c-emma', work: 'emma', status: 'lent' }], items: home().items.filter((i) => i.id !== 'i-emma') });
    shelf.accept('i-unread', { title: 'Emma', authors: ['Jane Austen'] });
    expect(shelf.library.book('emma')?.copies).toHaveLength(2);
  });

  it('may be no book at all, or be left for later', () => {
    const { shelf, standing } = open({ items: asked(suggestion) });
    shelf.skip('i-unread');
    expect(shelf.library.questions).toEqual([]);
    expect(shelf.library.unread.map((i) => i.id)).toEqual(['i-unread']);
    shelf.notABook('i-unread', 'a brass owl');
    expect(standing('top')).toEqual(['Dune', 'a brass owl']);
    expect(shelf.library.unread).toEqual([]);
  });

  it('is only settled once, and not without an answer', () => {
    const { shelf } = open();
    expect(() => shelf.accept('i-unread')).toThrow('There is no suggestion to accept; search for the book');
    shelf.accept('i-unread', messiah);
    expect(() => shelf.accept('i-unread', messiah)).toThrow('That book has already been identified');
    expect(() => shelf.accept('gone', messiah)).toThrow(Refusal);
  });

  describe('when the answer was a mistake', () => {
    const plain = ({ data }: Shelf) => JSON.parse(JSON.stringify({ ...data, revision: 0, generated: '' })) as unknown;
    const wished = { id: 'w', title: 'Dune Messiah', authors: ['Frank Herbert'] };
    const left: [string, (shelf: Shelf) => unknown][] = [
      ['the suggestion', (s) => s.accept('i-unread')],
      ['another book', (s) => s.accept('i-unread', { title: 'Magrat', authors: ['Terry Pratchett'], series: [{ name: 'Discworld', position: '3' }] })],
      ['a copy that was missing', (s) => s.accept('i-unread', { title: 'Emma', authors: ['Jane Austen'] })],
      ['no book', (s) => s.notABook('i-unread')],
      ['nobody knows', (s) => s.skip('i-unread')],
    ];
    it.each(left)('has everything back as it was: %s', (_, answer) => {
      const items = asked(suggestion).filter((i) => i.id !== 'i-emma');
      const { op, shelf } = open({ items, wishlist: [wished, { id: 'w2', title: 'Persuasion' }], copies: [home().copies[0], { id: 'c-emma', work: 'emma', status: 'missing' }] });
      const before = plain(shelf);
      answer(shelf);
      expect(plain(shelf)).not.toEqual(before);
      op({ kind: 'reopen', item: 'i-unread' });
      expect(plain(shelf)).toEqual(before);
      op({ kind: 'reopen', item: 'i-unread' }); // a second time does nothing
      expect(plain(shelf)).toEqual(before);
    });

    it('leaves alone what was done since', () => {
      const spine = { ...home().items[1], id: 'i-next' };
      const { op, shelf, gaps } = open({ items: [...asked(suggestion), spine] });
      shelf.accept('i-unread');
      shelf.accept('i-next', { title: 'Children of Dune', authors: ['Frank Herbert'], series: [{ name: 'Dune', position: '3' }] });
      op({ kind: 'copy_notes', copy: 'c-dune', notes: 'From Anna' });
      op({ kind: 'reopen', item: 'i-unread' });
      expect(gaps()).toEqual(['Dune Messiah']);
      expect(shelf.library.copies.get('c-dune')?.notes).toBe('From Anna');
      expect(shelf.library.questions.map((i) => i.id)).toEqual(['i-unread']);
      expect(shelf.data.copies).toHaveLength(3);
    });

    it('keeps a book that was found twice', () => {
      const { op, shelf } = open({ items: [...asked(suggestion), { ...home().items[1], id: 'i-next' }] });
      shelf.accept('i-unread');
      shelf.accept('i-next', messiah);
      op({ kind: 'reopen', item: 'i-unread' });
      const [book] = shelf.library.owned.filter((b) => b.work.title === 'Dune Messiah');
      expect(book.copies).toHaveLength(1);
      expect(book.byline).toBe('Frank Herbert');
    });

    it('is a book after all, also after a reload and with a name', () => {
      const { shelf } = open({ items: asked(suggestion) });
      shelf.notABook('i-unread');
      expect(shelf.library.items.get('i-unread')).toMatchObject({ kind: 'prop', label: 'Dune M…', is: 'object' }); // still found by what is on it
      shelf.op({ kind: 'name_item', item: 'i-unread', label: 'Diary', is: 'Diary', id: 'n', at: '' });
      const later = new Shelf(JSON.parse(JSON.stringify(shelf.data)) as Snapshot);
      later.op({ kind: 'reopen', item: 'i-unread', id: 'o', at: '' });
      expect(later.library.items.get('i-unread')).toMatchObject({ kind: 'book', label: 'Dune M…', question: suggestion });
      expect(later.library.questions).toHaveLength(1);
    });
  });
});

describe('an ornament', () => {
  const owl: Item = { id: 'owl', kind: 'prop', label: 'Owl', shelf: 'low', order: 1, box: [100, 500, 200, 650], where: where('A-2', 'bottom shelf') };
  const only = (shelf: Shelf) => shelf.library.items.get('owl');

  it('stays what it is when it gets a name, and when a scan sees it again', () => {
    const { shelf } = open({ items: [...home().items, owl] });
    shelf.notABook('owl', 'Hedwig');
    expect(only(shelf)).toMatchObject({ label: 'Hedwig', is: 'Owl' });
    shelf.set({ items: [...home().items, { ...owl, label: 'Hedwig' }] });
    expect(only(shelf)).toMatchObject({ label: 'Hedwig', is: 'Owl' });
  });

  it('that got its name earlier is known again', () => {
    const { shelf } = open({ items: [...home().items, owl] });
    shelf.set({ items: [{ ...home().items[1], kind: 'prop', label: 'object' }, { ...owl, label: 'Hedwig' }] });
    expect(only(shelf)).toMatchObject({ label: 'Hedwig', is: 'Owl' });
    expect(shelf.library.titleOf(shelf.library.items.get('i-unread')!)).toBe('Ornament');
  });

  it('may turn out to be a book', () => {
    const { op, shelf } = open({ items: [...home().items, owl] });
    op({ kind: 'reopen', item: 'owl' });
    expect(shelf.library.unread.map((i) => i.id)).toEqual(['i-unread', 'owl']);
    expect(only(shelf)?.label).toBeUndefined();
  });
});

describe('a bookcase that has been measured', () => {
  it('grows with everything in it, and its photo still fits', () => {
    const { op, shelf } = open();
    const inPhoto = (unit: Unit, n: number) => project(unit.photo!.fromFace, unit.compartments[1].polygon[n]);
    const before = [0, 1, 2, 3].map((n) => inPhoto(bookcase, n));
    op({ kind: 'measure_unit', unit: 'u', width_mm: 1000 });
    const unit = shelf.library.units.get('u')!;
    expect(unit).toMatchObject({ width: 1000, height: 825, appearance: { measured: 'tape' } });
    expect(unit.compartments[1].polygon).toEqual([[0, 412.5], [1000, 412.5], [1000, 825], [0, 825]]);
    expect(shelf.library.items.get('i-dune')?.box).toEqual([12.5, 125, 50, 400]);
    before.forEach((point, n) => inPhoto(unit, n).forEach((v, i) => expect(v).toBeCloseTo(point[i], 6)));
  });

  it('leaves the other bookcases as they are', () => {
    const other: Unit = { ...bookcase, id: 'u2', label: 'B', compartments: bookcase.compartments.map((c) => ({ ...c, id: `${c.id}-2` })) };
    const { op, shelf } = open({ units: [bookcase, other], items: home().items.map((i) => (i.id === 'i-emma' ? { ...i, shelf: 'low-2' } : i)) });
    op({ kind: 'measure_unit', unit: 'u', width_mm: 1000 });
    expect(shelf.library.units.get('u2')).toEqual(other);
    expect(shelf.library.items.get('i-emma')?.box).toEqual([10, 430, 30, 650]);
    expect(() => op({ kind: 'measure_unit', unit: 'gone', width_mm: 1000 })).toThrow(Refusal);
  });
});

it('a room or bookcase with another name has it with every book in it', () => {
  const { op, shelf } = open();
  op({ kind: 'rename_room', room: 'r', name: 'Library' });
  op({ kind: 'rename_unit', unit: 'u', name: 'Tall bookcase' });
  expect(shelf.library.items.get('i-emma')?.where).toEqual({ ...where('A-2', 'bottom shelf'), room: 'Library', unit: 'Tall bookcase' });
});

describe('a book as it comes in', () => {
  it('may be read from a photo', () => {
    expect(found({ title: ' Dune Messiah ', authors: ['Frank Herbert', ''], series: 'Dune', volume: 2, year: '1969', language: 'en' })).toMatchObject({
      title: 'Dune Messiah', authors: ['Frank Herbert'], series: [{ name: 'Dune', position: '2' }], year: 1969, language: 'en',
    });
  });
  it('may be a record from a catalogue', () => {
    expect(found({ title: 'Dune Messiah', authors: ['Frank Herbert'], series: [{ name: 'Dune', position: '2' }], publish_year: 1969, isbn13: ['9780441172696'], description: 'Paul rules.' })).toMatchObject({
      series: [{ name: 'Dune', position: '2' }], year: 1969, isbn: '9780441172696', about: 'Paul rules.',
    });
  });
  it('may have half of it missing', () => {
    expect(found({ authors: 'Homer', year: 'long ago', series: '' })).toMatchObject({ title: 'Untitled', authors: ['Homer'], year: undefined, series: [] });
  });
});
