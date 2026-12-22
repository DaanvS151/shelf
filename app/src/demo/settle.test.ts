/** What photos do to a bookcase with several shelves, and taking that back (settle.ts), without the screens and the reading. */
import { describe, expect, it } from 'vitest';
import type { Box, Item, Point, Snapshot } from '../data/types';
import type { Seen } from './reading';
import { settle, takeBack, touched, WIDE } from './settle';
import { Shelf } from './shelf';

const board = 22;
const [wide, high] = [380, 330];
const SHELVES = ['a', 'b', 'c', 'd', 'e', 'f']; // three rows of two
const corner = (shelf: string): Point => { const n = SHELVES.indexOf(shelf); return [(n % 2) * (wide + board), Math.floor(n / 2) * (high + board)]; };
const SIZE: Point = [2 * wide + board, 3 * high + 2 * board];
const upright = (shelf: string, n: number, thick = 30, tall = 240): Box => { const [x, y] = corner(shelf); return [x + 10 + n * 32, y + high - tall, x + 10 + n * 32 + thick, y + high]; };

const where = (shelf: string) => ({ room: 'Study', unit: 'Bookcase', shelf, spot: '', label: shelf });
function home(rows: Record<string, string[]>, more: Partial<Snapshot> = {}): Shelf {
  const books = Object.entries(rows).flatMap(([shelf, titles]) => titles.map((title, order) => ({ shelf, title, order })));
  return new Shelf({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }],
    units: [{ id: 'u', room: 'r', label: 'A', name: 'Bookcase', kind: 'bookcase', width: SIZE[0], height: SIZE[1], depth: 280, compartments: SHELVES.map((id) => {
      const [x, y] = corner(id);
      return { id, label: id, name: id, polygon: [[x, y], [x + wide, y], [x + wide, y + high], [x, y + high]] as Point[] };
    }) }],
    authors: books.map(({ title }) => ({ id: `w-${title}`, name: `Writer of ${title}` })),
    works: books.map(({ title }) => ({ id: title, title, authors: [`w-${title}`] })),
    copies: books.map(({ title }) => ({ id: `c-${title}`, work: title, status: 'on_shelf', sure: 1, text: title })),
    items: books.map(({ shelf, title, order }): Item => ({ id: `i-${title}`, copy: `c-${title}`, kind: 'book', shelf, order, box: upright(shelf, order), where: where(shelf) })),
    series: [], states: [], wishlist: [], ...more,
  });
}

/** A photo of this part of the bookcase, with these things on it. */
const view = (shelf: string, part: Box, things: (Partial<Seen> & { at: Box; title?: string })[]) => {
  const [w, h] = [part[2] - part[0], part[3] - part[1]];
  const seen = things.map(({ at, title, ...rest }): Seen => ({
    book: title ? { title, authors: [`Writer of ${title}`], series: [] } : undefined, text: title, confidence: 0.95, flat: false, lean: 0, image: `cut-${title ?? 'x'}`,
    box: at.map((v, k) => ((v - part[k % 2]) / (k % 2 ? h : w)) * 1000) as Box, ...rest,
  }));
  return { shelf, seen, width: w * 4, height: h * 4 };
};
const of = (shelf: string): Box => { const [x, y] = corner(shelf); return [x - 40, y - 30, x + wide + 40, y + high + 30]; };
const look = (shelf: Shelf, ...views: ReturnType<typeof view>[]) => settle(shelf, views, false, () => true);
const standing = (shelf: Shelf, id: string) => shelf.library.itemsOn(id).map((i) => shelf.library.titleOf(i) || i.label);
const row = (shelf: string, titles: string[]) => titles.map((title, n) => ({ title, at: upright(shelf, n) }));

const ROWS = { a: ['Dune', 'Emma', 'Stoner'], b: ['Beloved', 'Mort', 'Ulysses'], c: ['Middlemarch', 'Persuasion'], d: ['Solaris', 'Piranesi'], e: ['Lolita'], f: ['Shantaram'] };

describe('a photo of a whole bookcase', () => {
  const all = Object.entries(ROWS).flatMap(([shelf, titles]) => row(shelf, titles));
  const whole: Box = [-60, -60, SIZE[0] + 60, SIZE[1] + 60];
  // Emma is read on another shelf, and two books not at all; there is one that we don't have.
  const read = [...all.filter((b) => !['Emma', 'Lolita', 'Mort'].includes(b.title)), { title: 'Emma', at: upright('f', 4) }, { title: 'It', at: upright('e', 3) }];

  it('moves nothing and misses nothing, and says to come closer', async () => {
    const shelf = home(ROWS);
    const before = JSON.stringify(shelf.data.items);
    const report = await look(shelf, view('a', whole, read));
    expect(report).toEqual({ counts: { unchanged: 9 }, shelves: [], entries: [], books: 11, note: WIDE });
    expect(JSON.stringify(shelf.data.items)).toBe(before);
    expect(shelf.data.copies.every((c) => c.status === 'on_shelf')).toBe(true);
  });

  it('leaves the word to a photo from close by', async () => {
    const shelf = home(ROWS);
    const report = await look(shelf, view('a', whole, read), view('b', of('b'), row('b', ['Beloved', 'Mort', 'It'])));
    expect(report).toMatchObject({ shelves: ['b'], note: expect.stringMatching(/^One photo shows more than one shelf/) as string });
    expect(standing(shelf, 'b')).toEqual(['Beloved', 'Mort', 'It']);
    expect(standing(shelf, 'a')).toEqual(ROWS.a);
  });

  it('is not what a photo of one shelf with a bit of the next ones is', async () => {
    const report = await look(home(ROWS), view('a', of('a'), row('a', ROWS.a)));
    expect(report).toMatchObject({ shelves: ['a'], counts: { unchanged: 3 }, books: 3 });
    expect(report.note).toBeUndefined();
  });
});

describe('a photo of one shelf', () => {
  it('keeps a row together, also when it seems to begin past the board', async () => {
    const shelf = home({ a: ['Dune', 'Emma'], b: ['Mort', 'Ulysses', 'Stoner'] });
    // The first of the row on b is new, and measured just on the other side of the board.
    const [x, y] = corner('b');
    const at: Box = [x - 50, y + 90, x + 5, y + high];
    await look(shelf, view('b', [x - 200, y - 30, x + wide + 40, y + high + 30], [{ title: 'It', at }, ...row('b', ['Mort', 'Ulysses', 'Stoner'])]));
    expect(standing(shelf, 'b')).toEqual(['It', 'Mort', 'Ulysses', 'Stoner']);
    expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma']);
  });

  const tin = (at: Box): Item => ({ id: 'tin', kind: 'prop', label: 'Painted tin', shelf: 'a', order: 9, box: at, where: where('a') });
  const [left, bottom] = [corner('a')[0], corner('a')[1] + high];

  it('shows an ornament once, wherever it is on the shelf now', async () => {
    const shelf = home({ a: ['Dune', 'Emma', 'Stoner'] });
    shelf.set({ items: [...shelf.data.items, tin([left + 150, bottom - 100, left + 230, bottom])] });
    await look(shelf, view('a', of('a'), [...row('a', ROWS.a), { object: 'painted tin', at: [left + 280, bottom - 90, left + 350, bottom] }]));
    expect(shelf.library.itemsOn('a').filter((i) => i.kind === 'prop')).toMatchObject([{ id: 'tin', label: 'Painted tin' }]);
  });

  it('knows a slipcase from the books in it, and one book with a ribbon from two', async () => {
    const shelf = home({ a: ['Dune'] });
    const [e, s, m] = [1, 2, 4].map((n) => upright('a', n));
    const cut = (m[1] + m[3]) / 2;
    await look(shelf, view('a', of('a'), [
      ...row('a', ['Dune', 'Emma', 'Stoner']), { text: 'THE BOX', at: [e[0] - 1, e[1] - 6, s[2] + 1, s[3]] },
      { title: 'Mort', at: [m[0], m[1], m[2], cut - 5] }, { text: 'PRATCHETT', at: [m[0], cut + 5, m[2], m[3]] },
    ]));
    expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma', 'Stoner', 'Mort']);
    const mort = shelf.library.itemsOn('a')[3];
    expect(mort.box![3] - mort.box![1]).toBeCloseTo(240, -1);
    expect(mort.image).toBeUndefined();
  });

  it('believes somebody who said that this ornament is a book', async () => {
    const shelf = home({ a: ['Dune', 'Emma'] });
    const box = [...row('a', ['Dune', 'Emma']), { object: 'wooden box', at: upright('a', 3, 60) }];
    await look(shelf, view('a', of('a'), box));
    const thing = shelf.library.itemsOn('a').find((i) => i.kind === 'prop')!;
    shelf.op({ kind: 'reopen', item: thing.id, id: 'o', at: '' });
    shelf.accept(thing.id, { title: 'Mort', authors: ['Terry Pratchett'] });
    const again = await look(shelf, view('a', of('a'), box));
    expect(again.entries).toEqual([]);
    expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma', 'Mort']);
  });

  it('asks in words that can be read aloud', async () => {
    const shelf = home({ a: ['Dune'] });
    await look(shelf, view('a', of('a'), [...row('a', ['Dune']), { title: 'It', text: 'IT | STEPHEN KING', confidence: 0.5, at: upright('a', 1) }]));
    expect(shelf.library.itemsOn('a')[1].question?.why).toBe('The spine reads "IT, STEPHEN KING"');
  });
});

describe('taking a scan back after its questions were answered', () => {
  /** Scans shelf a, lets somebody answer, and takes it back. */
  async function undo(shelf: Shelf, seen: Parameters<typeof view>[2], answer: (asked: Item[]) => void) {
    const before = shelf.data;
    await look(shelf, view('a', of('a'), seen));
    const [was, became] = JSON.parse(JSON.stringify(touched(before, shelf.data))) as ReturnType<typeof touched>;
    const old = new Set(before.items.map((i) => i.id));
    answer(shelf.library.itemsOn('a').filter((i) => i.question || !old.has(i.id)));
    takeBack(shelf, was, became);
    const plain = ({ items, copies, works, authors, wishlist, series }: Snapshot) =>
      JSON.parse(JSON.stringify([items, copies, works, authors, wishlist, series].map((list) => [...list].sort((a, b) => a.id.localeCompare(b.id))))) as unknown;
    expect(plain(shelf.data)).toEqual(plain(before));
  }
  const doubtful = { text: '', confidence: 0.3, at: upright('a', 2) };

  it('a book that got its name from somebody goes, with its wish and its series', async () => {
    const shelf = home({ a: ['Dune', 'Emma'] }, { wishlist: [{ id: 'wish', title: 'Mort', authors: ['Terry Pratchett'] }] });
    await undo(shelf, [...row('a', ['Dune', 'Emma']), doubtful], ([asked]) => {
      shelf.accept(asked.id, { title: 'Mort', authors: ['Terry Pratchett'], series: 'Discworld', number: 4 } as never);
      expect(shelf.data.wishlist).toEqual([]);
      expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma', 'Mort']);
    });
  });

  it('a missing book that somebody recognised is missing again', async () => {
    const shelf = home({ a: ['Dune', 'Emma'], b: ['Mort'] });
    shelf.set({ items: shelf.data.items.filter((i) => i.copy !== 'c-Mort'), copies: shelf.data.copies.map((c) => (c.id === 'c-Mort' ? { ...c, status: 'missing' } : c)) });
    await undo(shelf, [...row('a', ['Dune', 'Emma']), doubtful], ([asked]) => {
      shelf.accept(asked.id, { title: 'Mort', authors: ['Writer of Mort'] });
      expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma', 'Mort']);
    });
  });

  it('the book that stood there stands there again', async () => {
    const shelf = home({ a: ['Dune', 'Emma', 'Stoner'] });
    await undo(shelf, [...row('a', ['Dune', 'Emma']), { title: 'Mort', text: 'Stoner Mort', confidence: 0.6, at: upright('a', 2) }], ([asked]) => {
      shelf.accept(asked.id, { title: 'Mort', authors: ['Terry Pratchett'] });
      expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma', 'Mort']);
    });
  });

  it('but one that has been lent since stays', async () => {
    const shelf = home({ a: ['Dune', 'Emma'] });
    const before = shelf.data;
    await look(shelf, view('a', of('a'), [...row('a', ['Dune', 'Emma']), doubtful]));
    const [was, became] = touched(before, shelf.data);
    const { copy } = shelf.accept(shelf.library.itemsOn('a')[2].id, { title: 'Mort', authors: ['Terry Pratchett'] })!;
    shelf.op({ kind: 'lend', copy, person: 'Anna', id: 'o', at: '2026-12-22T10:00:00Z' } as never);
    takeBack(shelf, was, became);
    expect(shelf.library.copies.get(copy)).toMatchObject({ status: 'lent' });
  });
});
