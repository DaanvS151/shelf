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

  it.each([
    ['Dune: Dune Messiah', { series: 'Dune', volume: '2' }, 'Dune Messiah'],
    ['Dune: Dune Messiah', { series: 'Dune' }, 'Dune Messiah'],
    ['Dune: Children of Dune', {}, 'Children of Dune'],
    ['Children of Dune: Dune', { series: 'Dune', volume: '3' }, 'Children of Dune'],
  ])('is not the first book of its series because that name is in its title: %s %j', (title, more, volume) => {
    const { op, shelf, gaps } = open();
    const { work } = op({ kind: 'add_book', book: { title, authors: ['Frank Herbert'], ...more } });
    expect(work).not.toBe('dune');
    expect(shelf.library.book('dune')?.copies).toHaveLength(1);
    expect(['Dune Messiah', 'Children of Dune'].filter((t) => !gaps().includes(t))).toEqual([volume]);
  });

  it.each(['Dune - Dune', 'Dune: Book 1 of Dune', 'Dune: Dune'])('is the first book of its series all the same when only that name is with its title: %s', (title) => {
    const { op, shelf } = open();
    expect(op({ kind: 'add_book', book: { title, authors: ['Frank Herbert'] } }).work).toBe('dune');
    expect(shelf.library.book('dune')?.copies).toHaveLength(2);
  });

  it('is not one of ours that looks like it, when a volume we lack fits better', () => {
    const { op, gaps } = open({
      works: [{ id: 'women', title: 'Little Women', authors: ['lma'] }], authors: [{ id: 'lma', name: 'Louisa May Alcott' }],
      copies: [{ id: 'c-women', work: 'women', status: 'on_shelf' }], items: [],
      series: [{ id: 's', name: 'March Trilogy', volumes: [{ title: 'Little Women', number: 1, work: 'women' }, { title: 'Little Men', number: 2 }] }],
    });
    const { work } = op({ kind: 'add_book', book: { title: 'Little Men', authors: ['Louisa May Alcott'] } });
    expect(work).not.toBe('women');
    expect(gaps()).toEqual([]);
  });

  it('is ours in another edition, whatever follows the title', () => {
    const { op, shelf } = open();
    for (const title of ['Dune: Deluxe Edition', 'Dune (Dune, Book 1)', 'Dune: A Novel']) op({ kind: 'add_book', book: { title, authors: ['Frank Herbert'] } });
    expect(shelf.library.book('dune')?.copies).toHaveLength(4);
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
    expect(standing('top')).toEqual(['Not recognised yet']);
    op({ kind: 'restore', copy: 'c-dune' });
    expect(gaps()).toEqual(['Children of Dune']);
    expect(standing('top')).toEqual(['Dune', 'Not recognised yet']);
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

describe('a book that was removed on an earlier visit', () => {
  const later = (before: Shelf) => {
    const shelf = new Shelf(home());
    shelf.set(JSON.parse(JSON.stringify(before.data)) as Snapshot);
    return shelf;
  };
  const back = (shelf: Shelf, copy = 'c-dune') => shelf.op({ kind: 'restore', copy, id: 'back', at: '2026-12-24T10:00:00.000Z' });

  it('is listed, and comes back in its place and its series', () => {
    const { shelf, op } = open();
    const { items, copies } = shelf.data;
    op({ kind: 'remove', copy: 'c-dune' });
    const again = later(shelf);
    expect(again.removed([])).toEqual([{ id: 'c-dune', title: 'Dune', by: 'Frank Herbert', at: '2026-12-22T21:15:00.000Z' }]);
    back(again);
    expect(again.data.items).toEqual(items);
    expect(new Set(again.data.copies)).toEqual(new Set(copies));
    expect(again.data.series[0].volumes[0].work).toBe('dune');
    expect(again.removed([])).toEqual([]);
  });

  it('is found in the published library when it was removed before there was a list', () => {
    const shelf = new Shelf(home());
    const { items, copies, removed: _, ...rest } = home();
    shelf.set({ ...rest, copies: copies.slice(1), items: items.slice(1) });
    const asked = [{ copy: 'c-dune', at: '2026-12-20T10:00:00.000Z' }];
    expect(shelf.removed([])).toEqual([]); // nobody asked for that
    expect(shelf.removed(asked)).toMatchObject([{ id: 'c-dune', title: 'Dune' }]);
    back(shelf);
    expect(shelf.data.items).toEqual(items);
    expect(shelf.removed(asked)).toEqual([]);
  });

  it('has no exact place when another one stands there by now, and none at all without its shelf', () => {
    const { shelf, op } = open();
    op({ kind: 'remove', copy: 'c-dune' });
    const again = later(shelf);
    again.set({ items: again.data.items.map((i) => (i.id === 'i-unread' ? { ...i, id: 'i-dune', box: [12, 100, 38, 320] } : i)) });
    back(again);
    expect(again.data.items.find((i) => i.copy === 'c-dune')).toMatchObject({ id: 'new-c-dune', shelf: 'top', size: [30, 220], box: undefined });

    const bare = later(shelf);
    bare.set({ units: [{ ...bookcase, compartments: bookcase.compartments.slice(1) }], items: bare.data.items.filter((i) => i.shelf !== 'top') });
    back(bare);
    expect(bare.library.aside.map((c) => c.id)).toEqual(['c-dune']);
  });

  it('is not listed once it was bought again', () => {
    const { shelf, op } = open();
    op({ kind: 'remove', copy: 'c-dune' });
    op({ kind: 'add_book', book: { title: 'Dune', authors: ['Frank Herbert'] } });
    expect(shelf.removed([])).toEqual([]);
  });

  it('is not listed when a photo showed that it was never here', () => {
    const { shelf } = open();
    shelf.misread('c-dune');
    expect(shelf.library.copies.has('c-dune')).toBe(false);
    expect(shelf.removed([])).toEqual([]);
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
    expect(standing('top')).toEqual(['Dune Messiah', 'Not recognised yet']);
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

describe('a correction that was a mistake', () => {
  const plain = ({ data }: Shelf) => JSON.parse(JSON.stringify({ ...data, revision: 0, generated: '' })) as unknown;
  const printed = { isbn: '9780441172719', publisher: 'Ace', language: 'en', contents: ['dune', 'emma'], art: { spine: 'art/dune.webp' }, front: 'covers/dune.webp', match: 'exact' as const, sure: 0.9 };
  const ours = () => open({
    works: [{ id: 'dune', title: 'Dune', subtitle: 'Book One', authors: ['fh'], year: 1965, cover: 'covers/dune.jpg' }, home().works[1]],
    copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf', ...printed }, home().copies[1]],
    wishlist: [{ id: 'w1', title: 'Dune Messiah', authors: ['Frank Herbert'] }],
  });
  const wrong: [string, Record<string, unknown>][] = [
    ['another book', messiah],
    ['one in a series that is new here', { title: 'Mort', authors: ['Terry Pratchett'], series: [{ name: 'Discworld', position: '4' }] }],
    ['one that we have too', { title: 'EMMA', authors: ['Jane Austen', 'Somebody Else'] }],
    ['another way to write it', { source: 'manual', title: 'DUNE', authors: ['Herbert, F.', 'Somebody Else'] }],
  ];
  it.each(wrong)('leaves nothing behind: %s', (_, book) => {
    const { op, shelf } = ours();
    const before = plain(shelf);
    op({ kind: 'correct', copy: 'c-dune', book });
    expect(plain(shelf)).not.toEqual(before);
    op({ kind: 'restore', copy: 'c-dune' });
    expect(plain(shelf)).toEqual(before);
    op({ kind: 'restore', copy: 'c-dune' }); // a second time does nothing
    expect(plain(shelf)).toEqual(before);
  });

  it.each(wrong)('leaves nothing behind when it is corrected to what it was: %s', (_, book) => {
    const { op, shelf } = ours();
    const before = plain(shelf);
    const { work } = op({ kind: 'correct', copy: 'c-dune', book });
    // This is what Undo on the page of a book asks for.
    const back = { source: 'manual', title: 'Dune', subtitle: 'Book One', authors: ['Frank Herbert'], ...(work !== 'dune' && { work_id: 'dune' }) };
    expect(op({ kind: 'correct', copy: 'c-dune', book: back })).toEqual({ ok: true, copy: 'c-dune', work: 'dune' });
    expect(plain(shelf)).toEqual(before);
  });

  it('keeps what was done in the meantime', () => {
    const { op, shelf, gaps } = ours();
    op({ kind: 'correct', copy: 'c-dune', book: messiah });
    op({ kind: 'add_book', book: messiah });
    op({ kind: 'copy_notes', copy: 'c-emma', notes: 'From Anna' });
    shelf.set({ copies: shelf.data.copies.map((c) => (c.id === 'c-dune' ? { ...c, spine: 'spines/newer.jpg' } : c)) }); // a scan saw it again
    op({ kind: 'restore', copy: 'c-dune' });
    expect(shelf.library.copies.get('c-dune')).toMatchObject({ work: 'dune', ...printed, spine: 'spines/newer.jpg' });
    expect(shelf.library.copies.get('c-emma')?.notes).toBe('From Anna');
    expect(shelf.library.owned.map((b) => b.work.title).sort()).toEqual(['Dune', 'Dune Messiah', 'Emma']);
    expect(gaps()).toEqual(['Children of Dune']);
  });

  it('is no mistake when the same correction comes twice', () => {
    const { op, shelf } = ours();
    const other = { id: 'other', title: 'Dune', authors: ['fh'] }; // two works with one name
    shelf.set({ works: [...shelf.data.works, other] });
    const book = { title: 'Dune', authors: ['Frank Herbert'], work_id: 'other' };
    for (let n = 0; n < 2; n++) expect(op({ kind: 'correct', copy: 'c-dune', book })).toMatchObject({ work: 'other' });
    expect(shelf.library.copies.get('c-dune')).toMatchObject({ work: 'other', sure: 1 });
  });

  it('gives back a wish that came true with it, also for a book that is a part of another', () => {
    const { op, shelf } = ours();
    shelf.set({ copies: [...shelf.data.copies, { id: 'c-all', work: 'dune', status: 'on_shelf', contents: ['emma'] }], wishlist: [{ id: 'w2', title: 'Emma', authors: ['Jane Austen'] }] });
    const before = plain(shelf);
    op({ kind: 'correct', copy: 'c-dune', book: { title: 'Emma', authors: ['Jane Austen'] } });
    expect(shelf.data.wishlist).toEqual([]);
    op({ kind: 'restore', copy: 'c-dune' });
    expect(plain(shelf)).toEqual(before);
  });

  it('leaves no volume behind in a series that got another one since', () => {
    const { op, gaps } = ours();
    op({ kind: 'correct', copy: 'c-dune', book: { title: 'Sandworms of Dune', authors: ['Frank Herbert'], series: [{ name: 'Dune', position: '8' }] } });
    op({ kind: 'add_book', book: messiah });
    op({ kind: 'restore', copy: 'c-dune' });
    expect(gaps()).toEqual(['Children of Dune']);
  });

  it('is not put right by undoing something that was done before it', () => {
    const { op, shelf, standing } = ours();
    op({ kind: 'move', copy: 'c-dune', shelf: 'low' });
    op({ kind: 'correct', copy: 'c-dune', book: messiah });
    op({ kind: 'restore', copy: 'c-dune' });
    expect(standing('low')).toEqual(['Emma', 'Dune']);
    op({ kind: 'correct', copy: 'c-dune', book: messiah });
    op({ kind: 'lend', copy: 'c-dune', to: 'a friend' });
    op({ kind: 'restore', copy: 'c-dune' });
    expect(shelf.library.copies.get('c-dune')).toMatchObject({ status: 'lent' });
    expect(standing('low')).toEqual(['Emma', 'Dune Messiah']);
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

  it('may be a volume of a set, and is not the volume that is missing', () => {
    const volume = (n: string) => ({ source: 'manual', title: 'Works', set_name: 'Works', volume: n });
    const { shelf, op } = open();
    const seventh = shelf.accept('i-unread', volume('7')).copy;
    expect(shelf.library.copies.get(seventh)).toMatchObject({ set: 'Works', volume: '7' });
    op({ kind: 'reopen', item: 'i-unread' });
    expect(shelf.library.unread.map((i) => i.id)).toEqual(['i-unread']);
    const lost = open({ works: [...home().works, { id: 'w', title: 'Works' }], copies: [...home().copies, { id: 'c-7', work: 'w', status: 'missing', set: 'Works', volume: '7' }] });
    expect(lost.shelf.accept('i-unread', volume('3')).copy).not.toBe('c-7');
  });

  it('takes a suggestion that is only a title', () => {
    const { raw: _, ...bare } = suggestion.candidate!;
    const { shelf } = open({ items: asked({ ...suggestion, candidate: bare as typeof suggestion.candidate }) });
    const { copy } = shelf.accept('i-unread');
    expect(shelf.data.works.find((w) => w.id === shelf.library.copies.get(copy)?.work)?.title).toBe(bare.title);
    expect(shelf.library.unread).toEqual([]);
  });

  it('is only settled once, and not without an answer', () => {
    const { shelf } = open();
    expect(() => shelf.accept('i-unread')).toThrow('There is no suggestion to accept. Search for the book');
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
      expect(gaps()).toEqual([]); // a spine that reads like it stands there again
      expect([...shelf.library.stock(shelf.data.series[0]).probably.keys()].map((v) => v.title)).toEqual(['Dune Messiah']);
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

  it.each([
    ['Hedwig', { ...owl, label: 'Hedwig', is: 'Owl' }],
    ['without a kind', owl],
  ])('that is not a book after all has its old name and kind back, also after a reload: %s', (_, thing) => {
    const { op, shelf } = open({ items: [...home().items, thing] });
    op({ kind: 'reopen', item: 'owl' });
    expect(only(shelf)).toMatchObject({ kind: 'book' });
    const later = new Shelf(JSON.parse(JSON.stringify(shelf.data)) as Snapshot);
    for (const one of [later, shelf]) {
      one.skip('owl');
      one.notABook('owl');
      expect(only(one)).toMatchObject({ kind: 'prop', label: thing.label });
      expect(only(one)?.is).toBe(thing.is);
    }
    op({ kind: 'reopen', item: 'owl' });
    shelf.notABook('owl', 'Errol');
    expect(only(shelf)).toMatchObject({ kind: 'prop', label: 'Errol', is: 'Owl' });
  });

  it('has them back too when it was taken for a certain book', () => {
    const { op, shelf } = open({ items: [...home().items, { ...owl, label: 'Hedwig', is: 'Owl' }] });
    op({ kind: 'reopen', item: 'owl' });
    shelf.accept('owl', { title: 'Persuasion', authors: ['Jane Austen'] });
    op({ kind: 'reopen', item: 'owl' });
    shelf.notABook('owl');
    expect(only(shelf)).toMatchObject({ kind: 'prop', label: 'Hedwig', is: 'Owl' });
    expect(shelf.data.copies).toHaveLength(2);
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
  it('keeps what kind of volume it is, as the spine does', () => {
    expect(found({ title: 'Die Uile', volume: 'Omnibus 1' }).title).toBe('Die Uile Omnibus 1');
    expect(found({ title: 'Die Uile Omnibus 1', volume: 'Omnibus 1' }).title).toBe('Die Uile Omnibus 1');
    for (const volume of ['Book 1', 'Volume II', 'Deel 2', 3]) expect(found({ title: 'Dune', volume }).title).toBe('Dune');
  });
  it('may have half of it missing', () => {
    expect(found({ authors: 'Homer', year: 'long ago', series: '' })).toMatchObject({ title: 'Untitled', authors: ['Homer'], year: undefined, series: [] });
  });
});

describe('what the librarians know', () => {
  it('comes back after Undo with since when they know it', () => {
    const { shelf } = open();
    const op = (change: Change, at: string) => shelf.op({ ...change, id: at, at });
    const fact: Change = { kind: 'remember', memory: 'm', text: 'Reads in bed', by: 'nell' };
    expect(op(fact, '2026-12-01T10:00:00Z')).toEqual({ ok: true, memory: 'm' });
    const known = shelf.data.memories;
    op({ kind: 'forget', memory: 'm' }, '2026-12-22T10:00:00Z');
    expect(shelf.data.memories).toEqual([]);
    op(fact, '2026-12-22T10:00:05Z');
    expect(shelf.data.memories).toEqual(known);
    expect(op({ ...fact, memory: 'other' }, '2026-12-23T10:00:00Z')).toEqual({ ok: true, memory: 'm' });
  });

  it('is refused in plain words when there is no more room', () => {
    const memories = Array.from({ length: 100 }, (_, n) => ({ id: `m${n}`, text: `Fact ${n}`, at: '2026-12-01T10:00:00Z' }));
    const { op, shelf } = open({ memories });
    expect(() => op({ kind: 'remember', memory: 'new', text: 'One more' })).toThrow('Your librarians can remember 100 things about you. Remove one to add another');
    expect(shelf.data.memories).toHaveLength(100);
  });
});
