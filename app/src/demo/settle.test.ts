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

/** Eleven books, 30 mm each: a shelf of 380 mm is full of them. */
const FULL = ['Dune', 'Emma', 'Stoner', 'Beloved', 'Mort', 'Ulysses', 'Persuasion', 'Solaris', 'Lolita', 'Shantaram', 'Piranesi'];
/** The last of them stands against the right side. */
const flush = (n: number): Box => [corner('a')[0] + wide - 32 * (FULL.length - n), corner('a')[1] + high - 240, corner('a')[0] + wide - 32 * (FULL.length - n) + 30, corner('a')[1] + high];
const placed = (shelf: Shelf, at: (title: string) => Box) => (shelf.set({ items: shelf.data.items.map((i) => ({ ...i, box: at(i.copy!.slice(2)) })) }), shelf);

describe('a photo that runs on past the end of its shelf', () => {
  const NEXT = ['Middlemarch', 'Sanditon', 'Beowulf', 'Hamlet', 'Macbeth'];
  it.each([[11, 0], [11, 2], [15, 4], [18, 4], [22, 6]])('takes nothing from the next one: %i mm between them, boxes %i mm too wide', async (between, slop) => {
    // The same two shelves with another board between them.
    const [x, y] = [corner('a')[0] + wide, corner('a')[1] + high];
    const at = (title: string): Box => (FULL.includes(title) ? flush(FULL.indexOf(title)) : [x + between + 32 * NEXT.indexOf(title), y - 240, x + between + 30 + 32 * NEXT.indexOf(title), y]);
    const shelf = placed(home({ a: FULL, b: NEXT }), at);
    shelf.set({ units: shelf.data.units.map((u) => ({ ...u, compartments: u.compartments.map((c) => (c.id === 'b' ? { ...c, polygon: [[x + between, y - high], [x + between + wide, y - high], [x + between + wide, y], [x + between, y]] as Point[] } : c)) })) });
    const seen = [...FULL.slice(-3), ...NEXT].map((title) => ({ title, at: at(title).map((v, k) => v + [-slop, 0, slop, 0][k]) as Box }));
    const report = await look(shelf, view('b', [x - 110, y - high - 30, x + between + wide + 40, y + 30], seen));
    expect(report).toMatchObject({ counts: { unchanged: 8 }, entries: [] });
    expect([standing(shelf, 'a'), standing(shelf, 'b')]).toEqual([FULL, NEXT]);
  });

  it.each([0, 11, 14, 22])('lies where it lies, with its last book measured %i mm too far', async (over) => {
    const shelf = placed(home({ a: FULL }), (title) => flush(FULL.indexOf(title)));
    const seen = FULL.map((title, n) => ({ title: n === 5 ? undefined : title, at: flush(n) })); // Ulysses is there, but can't be read
    seen[10].at[2] += over;
    expect(await look(shelf, view('a', of('a'), seen))).toMatchObject({ counts: { unchanged: 11 }, entries: [] });
    const [, , right] = shelf.library.itemsOn('a').at(-1)!.box!;
    expect(right).toBeLessThanOrEqual(corner('a')[0] + wide + 1e-6);
  });

  it('may show the next bookcase: nothing that stands there comes to this one', async () => {
    const shelf = home({ b: FULL });
    const other = { ...shelf.data.units[0], id: 'v', label: 'B', compartments: [{ ...shelf.data.units[0].compartments[0], id: 'z', label: 'z' }] };
    const hamlet: Item = { id: 'i-Hamlet', copy: 'c-Hamlet', kind: 'book', shelf: 'z', order: 0, box: upright('a', 0), where: where('z') };
    shelf.set({
      units: [...shelf.data.units, other], items: [...shelf.data.items, hamlet], authors: [...shelf.data.authors, { id: 'w-Hamlet', name: 'Writer of Hamlet' }],
      works: [...shelf.data.works, { id: 'Hamlet', title: 'Hamlet', authors: ['w-Hamlet'] }], copies: [...shelf.data.copies, { id: 'c-Hamlet', work: 'Hamlet', status: 'on_shelf', sure: 1, text: 'Hamlet' }],
    });
    const [x, y] = [corner('b')[0], corner('b')[1] + high];
    const more = ['Hamlet', 'Macbeth'].map((title, n) => ({ title, at: [x + wide + 45 + 32 * n, y - 240, x + wide + 75 + 32 * n, y] as Box }));
    const seen = FULL.map((title, n) => ({ title: n === 5 ? undefined : title, at: upright('b', n) }));
    const vase = { object: 'vase', at: [x + wide + 110, y - 200, x + wide + 160, y] as Box };
    const report = await look(shelf, view('b', [x - 40, y - high - 30, x + wide + 200, y + 30], [...seen, ...more, vase]));
    expect(shelf.data.items.filter((i) => i.kind === 'prop')).toEqual([]); // that is of the next one too
    expect(report).toMatchObject({ counts: { unchanged: 11 }, entries: [], note: 'I also saw 2 books that stand on none of these shelves.' });
    expect([standing(shelf, 'z'), standing(shelf, 'b')]).toEqual([['Hamlet'], FULL]);
    // With a photo of that shelf in the same scan there is nothing to say about them.
    const both = await look(shelf, view('b', [x - 40, y - high - 30, x + wide + 200, y + 30], [...seen, ...more]), view('z', of('a'), row('a', ['Hamlet', 'Macbeth'])));
    expect(both).toMatchObject({ counts: { unchanged: 12, new: 1 } });
    expect(both.note).toBeUndefined();
  });
});

describe('a row that has changed', () => {
  const NEW = ['Iliad', 'Odyssey', 'Aeneid', 'Ramayana'];
  const OLD = ['Middlemarch', 'Sanditon', 'Beowulf', 'Hamlet', 'Macbeth'];
  const rowOf = (shelf: string, titles: string[], from = 5) => titles.map((title, n) => ({ title, at: upright(shelf, n).map((v, k) => (k % 2 ? v : v + from - 10)) as Box }));
  /** A photo of everything here, with this much around it. */
  const photo = (shelf: string, things: Parameters<typeof view>[2], margin = 40) =>
    view(shelf, [Math.min(...things.map((t) => t.at[0])) - margin, corner(shelf)[1] - 30, Math.max(...things.map((t) => t.at[2])) + margin, corner(shelf)[1] + high + 30], things);

  it.each([['a', 1], ['a', 2], ['a', 4], ['b', 1], ['b', 2], ['b', 4]])('has its new books at the start, which push the others along: on %s, %i of them', async (shelf, count) => {
    const other = shelf === 'a' ? 'b' : 'a';
    const known = home({ [shelf]: OLD, [other]: FULL });
    const titles = [...NEW.slice(0, count), ...OLD];
    const report = await look(known, photo(shelf, rowOf(shelf, titles)));
    expect(report).toMatchObject({ shelves: [shelf], counts: { unchanged: 5, new: count } });
    expect(report.note).toBeUndefined();
    expect([standing(known, shelf), standing(known, other)]).toEqual([titles, FULL]);
    expect(known.library.itemsOn(shelf).every((i) => i.box![0] >= corner(shelf)[0] - 1e-6)).toBe(true);
    // With all of them in place the next photo changes nothing.
    expect(await look(known, photo(shelf, rowOf(shelf, titles)))).toMatchObject({ counts: { unchanged: 5 + count }, entries: [] });
  });

  it('keeps the ornament that went along', async () => {
    const shelf = home({ a: OLD });
    const [x, y] = [corner('a')[0], corner('a')[1] + high];
    shelf.set({ items: [...shelf.data.items.map((i) => ({ ...i, box: i.box!.map((v, k) => (k % 2 ? v : v + 80)) as Box })), { id: 'clock', kind: 'prop', label: "Grandpa's clock", is: 'clock', shelf: 'a', order: 9, box: [x + 5, y - 100, x + 75, y], where: where('a') }] });
    await look(shelf, photo('a', [{ object: 'clock', at: [x + 5, y - 100, x + 75, y] }, ...rowOf('a', [...NEW.slice(0, 3), ...OLD], 100)]));
    expect(standing(shelf, 'a')).toEqual([...NEW.slice(0, 3), ...OLD, "Grandpa's clock"]);
    expect(shelf.data.items.find((i) => i.id === 'clock')).toMatchObject({ shelf: 'a' });
  });

  it('may have its new books in the middle: what is seen of the next shelf stays there, and no book is counted twice', async () => {
    const shelf = home({ a: OLD, b: FULL });
    const titles = [...OLD.slice(0, 2), ...NEW.slice(0, 3), ...OLD.slice(2)];
    const [here, next] = [rowOf('a', titles), rowOf('b', FULL)];
    const report = await look(shelf, photo('a', [...here, ...next.slice(0, 2)], 15), photo('b', [...here.slice(-2), ...next], 15));
    expect(report).toMatchObject({ counts: { unchanged: 16, new: 3 } });
    expect([standing(shelf, 'a'), standing(shelf, 'b')]).toEqual([titles, FULL]);
  });

  it.each([1, 3])('stands next to one that was never photographed, with %i of its books in view', async (count) => {
    const shelf = home({ b: OLD });
    const [x] = corner('b');
    const shared = FULL.slice(0, count).map((title, n) => ({ title, at: [x - board - 32 * (count - n), corner('b')[1] + 90, x - board - 32 * (count - n) + 32, corner('b')[1] + high] as Box }));
    await look(shelf, photo('b', [...shared, ...rowOf('b', OLD)]));
    expect([standing(shelf, 'a'), standing(shelf, 'b')]).toEqual([FULL.slice(0, count), OLD]);
  });
});

describe('two shelves above each other', () => {
  const [UP, DOWN] = [FULL.slice(0, 6), ['Middlemarch', 'Sanditon', 'Beowulf', 'Hamlet', 'Macbeth']];
  const [x, y] = corner('a');

  it('are both seen on one photo', async () => {
    const shelf = home({ a: UP, c: DOWN });
    expect(await look(shelf, view('a', [x - 40, y - 30, x + wide + 40, y + 2 * high + board + 20], [...row('a', UP), ...row('c', DOWN)]))).toMatchObject({ counts: { unchanged: 11 }, entries: [] });
    expect([standing(shelf, 'a'), standing(shelf, 'c')]).toEqual([UP, DOWN]);
  });

  it('and of the lower one only the tops: those books stay as they are', async () => {
    const shelf = home({ a: UP, c: DOWN });
    const before = shelf.library.itemsOn('c');
    const end = corner('c')[1] + 150;
    const tops = row('c', DOWN).map(({ title, at: [a, b, c] }) => ({ title, at: [a, b, c, end] as Box }));
    expect(await look(shelf, view('a', [x - 40, y - 30, x + wide + 40, end], [...row('a', UP), ...tops]))).toMatchObject({ shelves: ['a'], counts: { unchanged: 6 }, entries: [] });
    expect(shelf.library.itemsOn('c')).toEqual(before);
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

  describe('an ornament with a name of its own', () => {
    const spot = (from: number, thick: number, tall: number): Box => [left + from, bottom - tall, left + from + thick, bottom];
    const vase: Item = { id: 'vase', kind: 'prop', label: "Grandma's vase", is: 'vase', shelf: 'a', order: 9, box: spot(250, 80, 220), where: where('a') };
    it.each([
      ['next to the new one', [['candle', spot(170, 30, 100)], ['vase', spot(250, 80, 220)]], [[170, 'candle', false], [250, "Grandma's vase", true]]],
      ['moved along, with the new one in its place', [['candle', spot(260, 70, 150)], ['vase', spot(140, 80, 220)]], [[140, "Grandma's vase", true], [260, 'candle', false]]],
      ['gone, with the new one near it', [['candle', spot(170, 30, 100)]], [[170, 'candle', false]]],
      ['moved a little, and called something like it', [['blue vase', spot(330, 80, 220)]], [[330, "Grandma's vase", true]]],
      ['in its place, and called something else', [['jug', spot(252, 80, 220)]], [[250, "Grandma's vase", true]]],
    ] as [string, [string, Box][], [number, string, boolean][]][])('keeps it: %s', async (_, seen, there) => {
      const shelf = home({ a: ['Dune', 'Emma', 'Stoner'] });
      shelf.set({ items: [...shelf.data.items, vase] });
      await look(shelf, view('a', of('a'), [...row('a', ROWS.a), ...seen.map(([object, at]) => ({ object, at }))]));
      const props = shelf.library.itemsOn('a').filter((i) => i.kind === 'prop');
      expect(props.map((i) => [Math.round((i.box![0] - left) / 10) * 10, i.label, i.id === 'vase']).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual(there);
    });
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

  it('a book that the scan missed and somebody recognised is as it was, with its own picture', async () => {
    const shelf = home({ a: ['Dune', 'Emma', 'Stoner'] });
    await undo(shelf, [{ title: 'Dune', at: upright('a', 0) }, { title: 'Stoner', at: upright('a', 2) }, { ...doubtful, at: upright('a', 5) }], (asked) => {
      expect(shelf.library.copies.get('c-Emma')).toMatchObject({ status: 'missing' });
      shelf.accept(asked.at(-1)!.id, { title: 'Emma', authors: ['Writer of Emma'] });
      expect(standing(shelf, 'a')).toEqual(['Dune', 'Stoner', 'Emma']);
    });
  });

  it('the book that stood there stands there again', async () => {
    const shelf = home({ a: ['Dune', 'Emma', 'Stoner'] });
    await undo(shelf, [...row('a', ['Dune', 'Emma']), { title: 'Mort', text: 'Stoner Mort', confidence: 0.6, at: upright('a', 2) }], ([asked]) => {
      shelf.accept(asked.id, { title: 'Mort', authors: ['Terry Pratchett'] });
      expect(standing(shelf, 'a')).toEqual(['Dune', 'Emma', 'Mort']);
    });
  });

  it('the book that stood there stands there again, also when the one that came in its place was moved', async () => {
    const shelf = home({ a: ['Dune', 'Emma', 'Stoner'], c: ['Lolita'] });
    const before = shelf.data;
    await look(shelf, view('a', of('a'), [...row('a', ['Dune', 'Emma']), { title: 'Mort', text: 'Stoner Mort', confidence: 0.6, at: upright('a', 2) }]));
    const [was, became] = touched(before, shelf.data);
    const { copy } = shelf.accept(shelf.library.itemsOn('a').find((i) => i.question)!.id, { title: 'Mort', authors: ['Terry Pratchett'] })!;
    shelf.op({ kind: 'move', copy, shelf: 'c', id: 'm', at: '2026-12-22T10:00:00Z' });
    takeBack(shelf, was, became);
    expect([standing(shelf, 'a'), standing(shelf, 'c')]).toEqual([['Dune', 'Emma', 'Stoner'], ['Lolita', 'Mort']]);
    expect(shelf.library.copies.get('c-Stoner')).toMatchObject({ status: 'on_shelf' });
    expect(shelf.library.placeOf(shelf.library.copies.get('c-Stoner')!)?.box).toEqual(upright('a', 2));
    expect(new Set(shelf.data.items.map((i) => i.id)).size).toBe(shelf.data.items.length);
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
