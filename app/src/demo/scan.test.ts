import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scan } from '../api';
import type { Change, Copy, Item, Point, Snapshot, Unit } from '../data/types';
import { bounds, project } from '../lib/geometry';
import { keepPicture } from './packs';
import { build, inFront, Scans } from './scan';
import type { Seen } from './reading';
import { Shelf, type Raw } from './shelf';
import { askOf } from '../lib/report';

let taken = 0; // no two photos are the same
const TOP = ['Dune / Frank Herbert', 'Emma / Jane Austen', 'Stoner / John Williams', 'Beloved / Toni Morrison', 'Mort / Terry Pratchett'];
const LOW = ['Ulysses / James Joyce', 'Middlemarch / George Eliot', 'Persuasion / Jane Austen'];
const STRANGERS = ['A / B', 'C / D', 'E / F', 'G / H'];
const PATIENT = { interval: 2, timeout: 10_000 };
const parts = (book: string) => book.split(' / ');
const titleOf = (book: string) => parts(book)[0];

const bookcase: Unit = {
  id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
  compartments: [
    { id: 'top', label: 'A-1', name: 'top shelf', polygon: [[0, 0], [800, 0], [800, 330], [0, 330]] },
    { id: 'low', label: 'A-2', name: 'bottom shelf', polygon: [[0, 330], [800, 330], [800, 660], [0, 660]] },
  ],
};

/** A bookcase with these books on its two shelves, each 28 mm thick and with a little air between them. */
function library(rows: Record<string, string[]> = { top: TOP, low: LOW }, more: Partial<Snapshot> = {}): Snapshot {
  const books = Object.entries(rows).flatMap(([shelf, titles]) => titles.map((book, order) => ({ shelf, order, title: titleOf(book), author: parts(book)[1] })));
  const authors = [...new Set(books.map((b) => b.author))];
  return {
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }], units: [bookcase],
    authors: authors.map((name) => ({ id: name, name })),
    works: books.map((b) => ({ id: b.title, title: b.title, authors: [b.author] })),
    copies: books.map((b) => ({ id: `c-${b.title}`, work: b.title, status: 'on_shelf' })),
    items: books.map((b): Item => {
      const floor = b.shelf === 'top' ? 330 : 660;
      return {
        id: `i-${b.title}`, copy: `c-${b.title}`, kind: 'book', shelf: b.shelf, order: b.order, box: [8 + b.order * 34, floor - 260, 36 + b.order * 34, floor],
        where: { room: 'Study', unit: 'White bookcase', shelf: b.shelf === 'top' ? 'top shelf' : 'bottom shelf', spot: '', label: b.shelf === 'top' ? 'A-1' : 'A-2' },
      };
    }),
    series: [], states: [], wishlist: [],
    ...more,
  };
}

/** What Claude reads in a photo of a row of books, from left to right: "Title / Author", or more exactly. */
const row = (...spines: (string | Raw)[]): Raw[] =>
  spines.map((spine, n) => {
    const [title, author] = typeof spine === 'string' ? parts(spine) : [];
    const read = { kind: 'book', text: title, title, authors: author ? [author] : [], confidence: 0.95, box: [50 + n * 60, 150, 100 + n * 60, 900] };
    return typeof spine === 'string' ? read : { ...read, ...spine };
  });

/** A page where a photo is no more than its size, and Claude reads what the test says is on it. */
function preview(data = library(), past: Scan[] = []) {
  const readings: (Raw[] | Error | Promise<Raw[]>)[] = [];
  const sample = Object.assign(
    async () => {
      const reading = await readings.shift();
      if (reading instanceof Error) throw reading;
      return { text: JSON.stringify({ items: reading }), truncated: false };
    },
    { limits: async () => ({ images: { maxCount: 1 } }) },
  );
  vi.stubGlobal('window', { claude: { use: async (what: string) => (what === 'sample' ? sample : null) } });
  const pixels = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const pen = { drawImage: () => {}, putImageData: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h), createImageData: pixels };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, toBlob: (done: (b: Blob) => void) => done(new Blob(['cut out'])) }) });
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1600, height: 1200, close: () => {} }));

  const shelf = new Shelf(data);
  const saved: Scan[][] = [];
  /** Of every unfinished scan that was kept, how many photos it had. */
  const open: number[] = [];
  let n = 0;
  const save = (picture: Blob) => (keepPicture(`preview/${++n}`, picture), `preview/${n}`);
  const scans = new Scans(shelf, 'Read the spines.', save, past, (all, unfinished) => (saved.push(all), open.push(...unfinished.map((o) => o.shots.length))));
  const read = (scan: string) => vi.waitFor(() => expect(scans.get(scan).captures!.map((c) => c.status)).not.toContain('reading'), PATIENT);
  /** Photograph shelves in one scan and finish it. Without a shelf the photo has to tell by itself. */
  async function scan(...photos: [shelf: string | undefined, spines: Raw[] | Error][]) {
    const { id } = scans.start();
    for (const [where, spines] of photos) {
      readings.push(spines);
      await scans.add(id, new Blob([`photo ${++taken}`]), where);
      await read(id);
    }
    scans.finish(id);
    await vi.waitFor(() => expect(scans.get(id).status).not.toBe('processing'), PATIENT);
    return scans.get(id);
  }
  return {
    shelf, scans, readings, saved, open, scan, read,
    op: (change: Change) => shelf.op({ ...change, id: `op${++n}`, at: '2026-12-22T21:15:00.000Z' }),
    standing: (id: string) => shelf.library.itemsOn(id).map((i) => shelf.library.titleOf(i)),
    copy: (title: string) => shelf.library.copies.get(`c-${title}`),
  };
}
const said = (scan: Scan) => scan.entries!.map((e) => [e.type, e.title]);

beforeEach(() => void vi.unstubAllGlobals());

describe('a shelf that is photographed again', () => {
  it('and is as it was, has nothing to report', async () => {
    const { scan, shelf, standing } = preview();
    const before = shelf.library.itemsOn('top').map((i) => i.id);
    const done = await scan(['top', row(...TOP)]);
    expect(done).toMatchObject({ status: 'done', photos: 1, lost: 0, counts: { unchanged: 5 }, entries: [], shelves: ['top'] });
    expect(standing('top')).toEqual(TOP.map(titleOf));
    expect(shelf.library.itemsOn('top').map((i) => i.id)).toEqual(before);
    expect(standing('low')).toEqual(LOW.map(titleOf));
  });

  it('and shows less than stood there, leaves the rest as it was measured, artwork or not', async () => {
    const data = library();
    const copies = data.copies.map((c): Copy => ({ ...c, art: { spine: `art/${c.work}.webp`, share: [0.4, 1], finish: 'matt', colour: '#224466' } }));
    const { scan, shelf } = preview({ ...data, copies });
    const measured = () => shelf.data.items.map(({ copy, box, colour, ...rest }) => [copy, box, colour, 'art' in rest]);
    const before = measured();
    await scan(['top', row({ kind: 'book', text: 'something', title: null, confidence: 0.2, box: [900, 150, 950, 900] })]);
    expect(measured().filter(([copy]) => copy)).toEqual(before);
    await scan(['top', row(...TOP.slice(0, 1), ...TOP.slice(2))]); // Emma isn't there any more
    expect(shelf.data.copies.find((c) => c.id === 'c-Emma')).toMatchObject({ status: 'missing', stood: { box: [42, 70, 70, 330] } });
  });

  it('knows its books by half a name, a misread letter and no accents', async () => {
    const { scan } = preview();
    expect(await scan(['top', row('DUNE / HERBERT', 'Emma / J. Austen', 'Stonar / John Williams', 'Beloved', 'Mort / Terry Pratchet')])).toMatchObject({ counts: { unchanged: 5 }, entries: [] });
  });

  it('has the new book where it stands, between its neighbours', async () => {
    const { scan, shelf, standing } = preview();
    const done = await scan(['top', row('Dune / Frank Herbert', 'Emma / Jane Austen', { title: 'Piranesi', authors: ['Susanna Clarke'], language: 'en' }, ...TOP.slice(2))]);
    expect(said(done)).toEqual([['new', 'Piranesi']]);
    expect(done.counts).toEqual({ unchanged: 5, new: 1 });
    expect(standing('top')).toEqual(['Dune', 'Emma', 'Piranesi', 'Stoner', 'Beloved', 'Mort']);
    const [x0, , x1] = shelf.library.placeOf(shelf.library.book(shelf.library.search('piranesi').flatMap((h) => (h.kind === 'book' ? h.book.work.id : []))[0])!.copies[0])!.box!;
    expect(x1 - x0).toBeGreaterThan(20); // millimetres, like the books around it
    expect(x1 - x0).toBeLessThan(40);
  });

  it('may have got a book from another shelf', async () => {
    const { scan, standing, shelf } = preview();
    const done = await scan(['top', row(...TOP, 'Ulysses / James Joyce')]);
    expect(done.entries).toMatchObject([{ type: 'moved_in', title: 'Ulysses', from: 'low', compartment: 'top' }]);
    expect(standing('top').at(-1)).toBe('Ulysses');
    expect(standing('low')).toEqual(['Middlemarch', 'Persuasion']);
    expect(shelf.library.book('Ulysses')?.copies).toHaveLength(1);
  });

  it('may have lost a book, which is missing until it turns up again', async () => {
    const { scan, standing, copy } = preview();
    const done = await scan(['top', row(...TOP.filter((b) => titleOf(b) !== 'Stoner'))]);
    expect(said(done)).toEqual([['not_seen', 'Stoner']]);
    expect(copy('Stoner')?.status).toBe('missing');
    expect(standing('top')).toEqual(['Dune', 'Emma', 'Beloved', 'Mort']);

    const later = await scan(['low', row(...LOW, 'Stoner / John Williams')]);
    expect(said(later)).toEqual([['found', 'Stoner']]);
    expect(copy('Stoner')?.status).toBe('on_shelf');
  });

  it('is only judged as far as the photo reaches', async () => {
    const { scan, standing } = preview();
    const done = await scan(['top', row('Dune / Frank Herbert', 'Emma / Jane Austen')]);
    expect(done).toMatchObject({ counts: { unchanged: 2 }, entries: [] });
    expect(standing('top')).toEqual(TOP.map(titleOf));
    const gap = await scan(['top', row('Dune / Frank Herbert', 'Stoner / John Williams')]);
    expect(said(gap)).toEqual([['not_seen', 'Emma']]); // it stood between two that are there
  });

  it('may hold a book twice', async () => {
    const { scan, shelf } = preview();
    const done = await scan(['top', row(...TOP, 'Dune / Frank Herbert')]);
    expect(done.entries).toMatchObject([{ type: 'new', title: 'Dune', again: true }]);
    expect(shelf.library.book('Dune')?.copies).toHaveLength(2);
  });

  it('keeps its own copy of a book that also stands somewhere else', async () => {
    const { copies, items, ...rest } = library();
    const second: Item = { ...items.find((i) => i.id === 'i-Persuasion')!, id: 'i-second', copy: 'c-second', order: 3 };
    const { scan, shelf } = preview({ ...rest, copies: [...copies, { id: 'c-second', work: 'Dune', status: 'on_shelf' }], items: [...items, second] });
    expect(await scan(['low', row(...LOW, 'Dune / Frank Herbert')])).toMatchObject({ counts: { unchanged: 4 }, entries: [] });
    expect(shelf.library.placeOf(shelf.library.copies.get('c-Dune')!)?.shelf).toBe('top');
  });

  it('does not take a book for its namesake', async () => {
    const { scan, copy } = preview();
    const done = await scan(['top', row('Dune / Frank Herbert', 'Emma / Alexander McCall Smith', ...TOP.slice(2))]);
    expect(said(done).sort()).toEqual([['new', 'Emma'], ['not_seen', 'Emma']]);
    expect(copy('Emma')?.status).toBe('missing');
  });
});

describe('a spine that raises a question', () => {
  it('is put before a person when the reading is not certain', async () => {
    const { scan, shelf } = preview();
    const done = await scan(['top', row(...TOP, { title: 'Piranesi', authors: ['Susanna Clarke'], text: 'PIRAN SI', confidence: 0.6 })]);
    expect(said(done)).toEqual([['to_review', 'Piranesi']]);
    const [asked] = shelf.library.questions;
    expect(asked).toMatchObject({ id: done.entries![0].placement, label: 'Piranesi', question: { candidate: { title: 'Piranesi', authors: ['Susanna Clarke'] }, confidence: 0.6, why: 'The spine reads "PIRAN SI"' } });
    expect(shelf.library.search('piranesi')).toMatchObject([{ kind: 'unknown' }]); // not ours before somebody says so
  });

  it('needs a better photo when nothing can be read', async () => {
    const { scan, shelf } = preview();
    const done = await scan(['top', row(...TOP, { title: '', confidence: 0.2 })]);
    expect(done.entries).toMatchObject([{ type: 'needs_photo' }]);
    expect(shelf.library.unread.map((i) => i.id)).toEqual([done.entries![0].placement]);
  });

  it('is gone when the next photo can read it', async () => {
    const { scan, shelf, standing } = preview();
    await scan(['top', row(...TOP, { title: '', confidence: 0.2 })]);
    await scan(['top', row(...TOP, 'Piranesi / Susanna Clarke')]);
    expect(shelf.library.unread).toEqual([]);
    expect(standing('top')).toEqual([...TOP.map(titleOf), 'Piranesi']);
  });

  it('is no question when it is an ornament', async () => {
    const { scan, standing } = preview();
    const done = await scan(['top', row(...TOP, { kind: 'object', title: 'brass owl' })]);
    expect(done).toMatchObject({ counts: { unchanged: 5 }, entries: [] });
    expect(done.captures).toMatchObject([{ found: 5 }]);
    expect(standing('top').at(-1)).toBe('brass owl');
  });
});

describe('several photos in one scan', () => {
  it('can share a long shelf between them', async () => {
    const long = [...TOP, 'Ulysses / James Joyce', 'Middlemarch / George Eliot'];
    const { scan, standing } = preview(library({ top: long, low: [] }));
    const done = await scan(['top', row(...long.slice(0, 4))], ['top', row(...long.slice(4))]);
    expect(done).toMatchObject({ photos: 2, counts: { unchanged: 7 }, entries: [] });
    expect(standing('top')).toEqual(long.map(titleOf));
  });

  it('leave the spines that nobody can read alone when they show one other book', async () => {
    const data = library();
    const items = data.items.map((i): Item => (i.shelf === 'top' ? { ...i, copy: undefined } : i));
    const { scan, shelf } = preview({ ...data, items });
    const done = await scan(['top', row('Piranesi / Susanna Clarke')]);
    expect(said(done)).toEqual([['new', 'Piranesi']]);
    const there = shelf.data.items.filter((i) => i.shelf === 'top');
    expect(there.slice(0, 5).map((i) => i.id)).toEqual(items.slice(0, 5).map((i) => i.id));
    expect(there.slice(5)).toMatchObject([{ order: 5 }]);
    expect(there[5].box).toBeUndefined();
  });

  it('can share a long shelf when its books are new, and keep them in order', async () => {
    const { scan, standing } = preview(library({ top: TOP, low: [] }));
    await scan(['low', row(...LOW)], ['low', row('Piranesi / Susanna Clarke', 'Solaris / Stanisław Lem', 'Beowulf')]);
    expect(standing('low')).toEqual([...LOW.map(titleOf), 'Piranesi', 'Solaris', 'Beowulf']);
  });

  it('may overlap: a book on two photos is one book', async () => {
    const { scan, shelf } = preview();
    const done = await scan(['top', row(...TOP.slice(0, 3))], ['top', row(...TOP.slice(2))]);
    expect(shelf.library.book('Stoner')?.copies).toHaveLength(1);
    expect(said(done)).toEqual([]);
  });

  it('follow a book from one shelf to the other', async () => {
    const { scan, standing } = preview();
    const done = await scan(['low', row(...LOW, 'Dune / Frank Herbert')], ['top', row(...TOP.slice(1))]);
    expect(done.entries).toMatchObject([{ type: 'moved_in', title: 'Dune', from: 'top' }]);
    expect(standing('low').at(-1)).toBe('Dune');
  });

  it('do not call a book lost that turns up in the next photo', async () => {
    const { scan, copy } = preview();
    const done = await scan(['top', row(...TOP.slice(1))], ['low', row(...LOW, 'Dune / Frank Herbert')]);
    expect(said(done).map(([, title]) => title)).toEqual(['Dune']);
    expect(done.counts.not_seen).toBeUndefined();
    expect(copy('Dune')?.status).toBe('on_shelf');
  });

  it('follow it in the other order too', async () => {
    const { scan } = preview();
    const done = await scan(['top', row(...TOP.slice(1))], ['low', row(...LOW, 'Dune / Frank Herbert')]);
    expect(done.entries).toMatchObject([{ type: 'moved_in', title: 'Dune', from: 'top' }]);
  });

  it('are recognised by the books on them, and one that isn’t is said to be lost', async () => {
    const { scan } = preview();
    const done = await scan([undefined, row(...LOW)], [undefined, row(...STRANGERS)]);
    expect(done).toMatchObject({ photos: 2, lost: 1, shelves: ['low'], counts: { unchanged: 3 } });
    expect(done.captures).toMatchObject([{ shelf: 'low', unit: 'u', placed: true }, { placed: false }]);
  });

  it('are not put on a shelf by guesswork', async () => {
    const { scan } = preview();
    const done = await scan(['top', row(...TOP)], [undefined, row(...STRANGERS)], [undefined, row(...LOW.slice(0, 2), ...TOP.slice(0, 2))]);
    expect(done).toMatchObject({ lost: 2, captures: [{ placed: true }, { placed: false }, { placed: false }] });
  });

  it('of one book or a few in somebody’s hand say whether we have them, until it is known which shelf it is', async () => {
    const { scans, readings, read, op } = preview();
    const { id } = scans.start();
    const take = async (...spines: Raw[]) => {
      readings.push(spines);
      await scans.add(id, new Blob([`photo ${++taken}`]));
      await read(id);
      return scans.get(id).captures!.at(-1)!;
    };
    expect((await take(...row('Emma / Jane Austen', 'Piranesi / Susanna Clarke'))).loose).toMatchObject([
      { verdict: 'have', title: 'Emma', copies: ['c-Emma'] },
      { verdict: 'new', title: 'Piranesi', authors: ['Susanna Clarke'], box: [110, 150, 160, 900] },
    ]);
    op({ kind: 'add_book', book: { source: 'manual', title: 'Piranesi', authors: ['Susanna Clarke'] }, shelf: 'low' });
    expect(scans.get(id).captures![0].loose).toMatchObject([{ verdict: 'have' }, { verdict: 'have', title: 'Piranesi' }]);
    scans.place(id, scans.get(id).captures![0].id, 'low');
    expect(scans.get(id).captures![0].loose).toBeUndefined();
    expect((await take(...row('Mort / Terry Pratchett', { text: 'a blur', title: null, confidence: 0.2 }))).loose).toMatchObject([{ verdict: 'have', title: 'Mort' }]);
    expect((await take(...row(...STRANGERS))).loose).toBeUndefined();
    expect((await take(...row({ kind: 'object', label: 'a vase', title: null }))).loose).toBeUndefined();
  });

  it('are one photo when they are the same, which may get its shelf the second time', async () => {
    const { scans, readings, read } = preview();
    const { id } = scans.start();
    readings.push(row('Piranesi / Susanna Clarke', 'A / B', 'C / D', 'E / F'));
    const photo = new Blob(['twice']);
    const { id: first } = await scans.add(id, photo);
    await read(id);
    expect((await scans.add(id, photo, 'low')).id).toBe(first);
    expect(scans.get(id).captures).toMatchObject([{ id: first, shelf: 'low' }]);
  });

  it('are read two at a time, while the others wait their turn', async () => {
    const { scans, readings } = preview();
    const { id } = scans.start();
    let answer: (spines: Raw[]) => void;
    readings.push(new Promise((done) => (answer = done)), new Promise(() => {}), []);
    for (let n = 0; n < 3; n++) await scans.add(id, new Blob([`photo ${++taken}`]), 'top');
    const states = () => scans.get(id).captures!.map((c) => c.status);
    expect(states()).toEqual(['reading', 'reading', 'queued']);
    answer!([]);
    await vi.waitFor(() => expect(states()).toEqual(['done', 'reading', 'done']), PATIENT);
  });

  it('can be put in their place by a person, or taken out', async () => {
    const { scans, readings, read } = preview();
    const { id } = scans.start();
    for (const spines of [row('Piranesi / Susanna Clarke'), row('A blur')]) {
      readings.push(spines);
      await scans.add(id, new Blob([`photo ${++taken}`]));
      await read(id);
    }
    const [first, second] = scans.get(id).captures!;
    expect(first.placed).toBe(false);
    scans.place(id, first.id, 'low');
    scans.drop(id, second.id);
    scans.finish(id);
    await vi.waitFor(() => expect(scans.get(id).status).toBe('done'), PATIENT);
    expect(scans.get(id)).toMatchObject({ photos: 1, lost: 0, shelves: ['low'], entries: [{ type: 'new', title: 'Piranesi' }] });
  });
});

describe('a book that is not at home', () => {
  const lent = { ...library(), copies: library().copies.map((c): Copy => (c.id === 'c-Stoner' ? { ...c, status: 'lent', loan: { to: 'a friend', since: '2026-12-01' } } : c)) };

  it('is not missed on its shelf', async () => {
    const { scan, copy, shelf } = preview(lent);
    const done = await scan(['top', row(...TOP.filter((b) => titleOf(b) !== 'Stoner'))]);
    expect(copy('Stoner')?.status).toBe('lent');
    expect(said(done)).toEqual([]);
    expect(shelf.library.placeOf(copy('Stoner')!)?.shelf).toBe('top');
  });

  it('is back when it is seen on its shelf', async () => {
    const { scan, copy } = preview(lent);
    await scan(['top', row(...TOP)]);
    expect(copy('Stoner')).toMatchObject({ status: 'on_shelf' });
    expect(copy('Stoner')?.loan).toBeUndefined();
  });

  it('is back when it had only been taken off the shelf', async () => {
    const { scan, copy, op } = preview();
    op({ kind: 'take_out', copy: 'c-Stoner' });
    await scan(['top', row(...TOP)]);
    expect(copy('Stoner')?.status).toBe('on_shelf');
  });
});

describe('a scan that was a mistake', () => {
  it('can be taken back once: every book is where it was', async () => {
    const { scan, scans, shelf } = preview();
    const before = structuredClone(shelf.data);
    const done = await scan(['top', row('Piranesi / Susanna Clarke', 'Ulysses / James Joyce', ...TOP.slice(2))]);
    expect(shelf.data.items).not.toEqual(before.items);
    await scans.undo(done.id);
    for (const list of ['items', 'copies', 'works', 'authors', 'series'] as const) expect(shelf.data[list], list).toEqual(before[list]);
    expect(scans.get(done.id).status).toBe('undone');
    await expect(scans.undo(done.id)).rejects.toThrow();
  });

  describe('when a place was removed since', () => {
    const box: Unit = { ...bookcase, id: 'box', label: 'B', name: 'Box', compartments: [{ ...bookcase.compartments[1], id: 'low', label: 'B-1' }] };
    const two = () => preview({ ...library(), units: [{ ...bookcase, compartments: bookcase.compartments.slice(0, 1) }, box] });
    const without = (shelf: Shelf, unit: string) => {
      const gone = shelf.library.units.get(unit)!.compartments.map((c) => c.id);
      shelf.set({ units: shelf.data.units.filter((u) => u.id !== unit), items: shelf.data.items.filter((i) => !gone.includes(i.shelf)) });
    };

    it('stays, if it was a scan of that place', async () => {
      const { scan, scans, shelf } = two();
      const done = await scan(['low', row(...LOW)]);
      expect(scans.get(done.id).undoable).toBe(true);
      without(shelf, 'box');
      expect(scans.get(done.id).undoable).toBe(false);
      await expect(scans.undo(done.id)).rejects.toThrow('was removed since');
    });

    it('puts no book back in it', async () => {
      const { scan, scans, shelf, copy } = two();
      const done = await scan(['top', row(...TOP, 'Ulysses / James Joyce')]);
      without(shelf, 'box');
      await scans.undo(done.id);
      expect(copy('Ulysses')?.status).toBe('on_shelf');
      expect(shelf.data.items.filter((i) => i.shelf === 'low' || i.copy === 'c-Ulysses')).toEqual([]);
    });
  });

  it('takes nothing else along when it is taken back', async () => {
    const { scan, scans, shelf, op } = preview();
    const done = await scan(['top', row(...TOP, 'Piranesi / Susanna Clarke')]);
    op({ kind: 'wish', title: 'The Dispossessed' });
    op({ kind: 'reading', work: 'Dune', rating: 5 });
    await scans.undo(done.id);
    expect(shelf.data.wishlist.map((w) => w.title)).toEqual(['The Dispossessed']);
    expect(shelf.library.reading('Dune')?.rating).toBe(5);
  });
});

describe('a book that somebody holds up', () => {
  /** A cover on a photo of 1600 by 1200, in front of the spines behind it. */
  const cover = (title: string | null, more: Raw = {}): Raw => ({ title, authors: ['Somebody'], box: [550, 400, 750, 800], ...more });
  const behind = [{ title: null, box: [100, 200, 600, 230] }, { title: 'Digital Fortress', box: [50, 450, 500, 490] }, 'Dune / Frank Herbert', 'Emma / Jane Austen', 'Mort / Terry Pratchett'].map((s, n) => (typeof s === 'string' ? { title: titleOf(s), authors: [parts(s)[1]], box: [n * 40, 850, n * 40 + 20, 990] } : s));

  it.each([
    ['whatever stands behind it', undefined, {}],
    ['also when the scan began at a shelf', 'low', {}],
    ['also when the reader only says that it is held', 'low', { held: true, box: [550, 400, 600, 500] }],
  ])('is that book, %s', async (_, shelf, more) => {
    const { scan, standing } = preview();
    const done = await scan([shelf, row(...behind, cover('Piranesi', more))]);
    expect(done).toMatchObject({ status: 'done', lost: 0, shelves: [], entries: undefined });
    expect(done.captures).toMatchObject([{ loose: [{ title: 'Piranesi', verdict: 'new' }] }]);
    expect(done.captures![0].shelf).toBe(shelf); // the place to suggest
    expect(standing('low')).toEqual(LOW.map(titleOf));
  });

  it('is no tin between the ornaments on a shelf', async () => {
    const { scan } = preview();
    const tin = cover('Sherlock Holmes', { box: [350, 250, 600, 800] });
    expect(await scan(['low', row(...LOW, tin, { kind: 'object', title: 'air freshener', box: [650, 250, 800, 850] })])).toMatchObject({ shelves: ['low'] });
  });

  it('is no book that faces the room on a shelf full of spines', async () => {
    const { scan } = preview();
    expect(await scan(['top', row(...TOP, { title: 'Kookboek', authors: ['Heilie Pienaar'], box: [400, 200, 600, 900] })])).toMatchObject({ shelves: ['top'], counts: { unchanged: 5, new: 1 } });
  });

  it('gets its card also when it is given with shelves, and with photos nobody can place', async () => {
    const { scan } = preview();
    const done = await scan([undefined, row(cover('Piranesi'))], ['top', row(...TOP)], [undefined, row(...STRANGERS)]);
    expect(done).toMatchObject({ status: 'done', lost: 1, shelves: ['top'], counts: { unchanged: 5 } });
    expect(done.captures!.map((c) => [c.loose?.[0].title, c.left])).toEqual([['Piranesi', undefined], [undefined, undefined], [undefined, true]]);
  });

  it('is read again when somebody says that it is one, and may stay unreadable', async () => {
    const { scans, readings, read } = preview();
    const { id } = scans.start();
    readings.push(row(...behind, cover(null)));
    const { id: photo } = await scans.add(id, new Blob([`photo ${++taken}`]));
    await read(id);
    expect(scans.get(id).captures).toMatchObject([{ placed: false, loose: undefined }]);
    readings.push(row(cover('Solaris', { confidence: 0.4 })));
    scans.place(id, photo, undefined, true);
    await read(id);
    expect(scans.get(id).captures).toMatchObject([{ loose: [{ title: 'Solaris' }] }]);
    readings.push(row(...behind));
    scans.place(id, photo, 'low'); // no, it was a shelf after all
    await read(id);
    expect(scans.get(id).captures).toMatchObject([{ loose: undefined, shelf: 'low', placed: true, found: behind.length }]);
    readings.push([], []);
    const { id: blur } = await scans.add(id, new Blob([`photo ${++taken}`]));
    await read(id);
    scans.place(id, blur, undefined, true);
    await read(id);
    expect(scans.get(id).captures![1].loose).toEqual([]);
  });
});

describe('one large book on a photo', () => {
  const SIZE = { width: 1600, height: 1200 };
  const thing = (title: string | undefined, box: Seen['box'], more: Partial<Seen> = {}): Seen => ({ book: title ? { title, authors: [], series: [] } : undefined, confidence: 0.95, flat: false, lean: 0, image: '', box, ...more });
  /** Thin spines in a row, all with their feet on the board. */
  const spines = (count: number, from = 20, foot = 900) => Array.from({ length: count }, (_, n) => thing(`Volume ${n}`, [from + n * 26, foot - 700, from + 22 + n * 26, foot]));
  const facing = (x0: number, foot = 900, w = 240, h = 600) => thing('Kookboek', [x0, foot - h, x0 + w, foot]);
  const held = (seen: Seen[], known = false) => inFront(seen, SIZE, known).map((s) => s.book?.title);

  it.each([
    ['faces the room next to a row', [...spines(20), facing(600)]],
    ['is an atlas between two halves of a row', [...spines(5), facing(200, 905, 300, 660), ...spines(5, 520)]],
    ['is a box with the volumes in it', [...spines(8), facing(300), ...[0, 1, 2, 3].map((n) => thing(`Part ${n}`, [310 + n * 55, 330, 360 + n * 55, 890]))]],
    ['stands next to a stack', [...[0, 1, 2, 3, 4].map((n) => thing(`Lying ${n}`, [100, 700 + n * 40, 400, 738 + n * 40], { flat: true })), facing(500)]],
    ['is seen on a photo that isn’t quite level', [...spines(20, 20, 930), facing(600, 880)]],
    ['has a box that is a little too wide, over the spine next to it', [...spines(6), facing(164, 900, 240, 640)]],
    ['stands on a pile', [...[0, 1, 2, 3, 4].map((n) => thing(`Lying ${n}`, [100, 700 + n * 40, 400, 738 + n * 40], { flat: true })), facing(130, 702, 200, 480)]],
  ] as [string, Seen[]][])('stands on the shelf when it %s', (_, seen) => {
    expect(held(seen)).toEqual([]);
    expect(held(seen, true)).toEqual([]);
  });

  it.each([
    ['covers a part of the row', [...spines(6), facing(110, 760), thing('Behind it', [340, 200, 362, 900])], 'Kookboek'],
    ['fills a good part of the photo, with a few spines beside it', [...spines(3), facing(300, 900, 350, 700)], 'Kookboek'],
    ['hangs in the air', [...spines(6, 20, 990).map((s) => ({ ...s, box: [s.box[0], 850, s.box[2], 990] as Seen['box'] })), facing(500, 800, 200, 400)], 'Kookboek'],
  ] as [string, Seen[], string][])('is in somebody’s hand when it %s', (_, seen, title) => {
    expect(held(seen)).toEqual([title]);
    expect(held(seen, true)).toEqual([title]);
  });

  /** The corners of a thing in this photo that is turned this far, its lowest one on the board. */
  const slanting = (title: string, x: number, turned: number, [w, h]: [number, number], foot = 1080): Seen => {
    const a = (turned * Math.PI) / 180;
    const all = [[-w / 2, -h], [w / 2, -h], [w / 2, 0], [-w / 2, 0]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]);
    const low = foot - Math.max(...all.map((p) => p[1]));
    const corners = all.map(([px, py]): Point => [px / 1.6, (py + low) / 1.2]);
    return thing(title, bounds(corners), { corners, lean: turned });
  };

  it('leans against a row: only a box around it would be over the spines', () => {
    const row = Array.from({ length: 6 }, (_, n) => slanting(`Volume ${n}`, 120 + n * 60, 30, [40, 640]));
    const cover = slanting('Kookboek', 660, 30, [300, 560]);
    expect(held([...row, cover])).toEqual([]);
    expect(held([...row, { ...cover, corners: undefined, lean: 0 }])).toEqual(['Kookboek']);
  });

  it('is in somebody’s hand at a slant, over spines that lean too', () => {
    const row = Array.from({ length: 6 }, (_, n) => slanting(`Volume ${n}`, 120 + n * 60, 30, [40, 640]));
    expect(held([...row, slanting('Kookboek', 450, -20, [380, 560], 950)])).toEqual(['Kookboek']);
  });

  it('is on the shelf in case of doubt, when many spines were read and we know which shelf it is', () => {
    const seen = [...spines(20), facing(300, 840)];
    expect(held(seen)).toEqual(['Kookboek']);
    expect(held(seen, true)).toEqual([]);
    expect(held([...seen, facing(700, 840, 200, 500)].map((s, n) => ({ ...s, held: n === 21 })), true)).toEqual(['Kookboek']); // the reader says so
  });
});

/** Twenty books that nobody would take for one another, and their spines as thin as they are. */
const MANY = ['Moon', 'River', 'Glass', 'Storm', 'Winter', 'Harbour', 'Orchid', 'Bridge', 'Candle', 'Desert', 'Engine', 'Falcon', 'Garden', 'Hammer', 'Island', 'Jungle', 'Kettle', 'Ladder', 'Mirror', 'Needle'].map((t, n) => `${t} / Writer ${n}`);
const thin = (books: string[]) => row(...books.map((book, n): Raw => ({ text: titleOf(book), title: titleOf(book), authors: [parts(book)[1]], box: [20 + n * 26, 200, 42 + n * 26, 900] })));
const COOKBOOK: Raw = { kind: 'book', title: 'Kookboek', authors: ['Heilie Pienaar'], confidence: 0.95, box: [600, 300, 840, 900] };

describe('a full shelf with one book facing the room', () => {
  it('is read as a shelf, also when nothing stood there yet', async () => {
    const { scan, standing } = preview(library({ top: TOP, low: [] }));
    const done = await scan(['low', [...thin(MANY), COOKBOOK]]);
    expect(done).toMatchObject({ lost: 0, shelves: ['low'], counts: { new: 21 } });
    expect(done.captures![0].loose).toBeUndefined();
    expect(standing('low')).toHaveLength(21);
  });

  it.each([['beside them', 345], ['in front of a few', 250]])('is recognised when nobody said which it is, the book %s', async (_, x) => {
    const dozen = MANY.slice(0, 12);
    const { scan } = preview(library({ top: dozen, low: [] }));
    const done = await scan([undefined, [...thin(dozen), { ...COOKBOOK, box: [x, 300, x + 240, 900] }]]);
    expect(done).toMatchObject({ lost: 0, shelves: ['top'], counts: { unchanged: 12, new: 1 } });
  });
});

describe('what a person says about a photo', () => {
  const start = async (p: ReturnType<typeof preview>, reading: Raw[] | Promise<Raw[]>, shelf?: string) => {
    const { id } = p.scans.start();
    p.readings.push(reading);
    const { id: photo } = await p.scans.add(id, new Blob([`photo ${++taken}`]), shelf);
    return { id, photo };
  };
  const ONE = row({ title: 'Moon', authors: ['Writer 0'], held: true, box: [20, 200, 42, 900] });

  it('may be wrong at first: after "one book" a shelf is read as a shelf again', async () => {
    const p = preview(library({ top: TOP, low: [] }));
    const { id, photo } = await start(p, thin(MANY));
    await p.read(id);
    p.readings.push(ONE);
    p.scans.place(id, photo, undefined, true);
    await p.read(id);
    p.readings.push(thin(MANY));
    p.scans.place(id, photo, 'low');
    p.scans.finish(id);
    await vi.waitFor(() => expect(p.scans.get(id).status).toBe('done'), PATIENT);
    expect(p.scans.get(id)).toMatchObject({ lost: 0, shelves: ['low'], counts: { new: 20 } });
  });

  it('counts for more than how it looks', async () => {
    const p = preview();
    const { id, photo } = await start(p, [...thin(MANY), COOKBOOK]);
    await p.read(id);
    expect(p.scans.get(id).captures![0].loose).toBeUndefined();
    p.readings.push([...thin(MANY), COOKBOOK]);
    p.scans.place(id, photo, undefined, true);
    await p.read(id);
    expect(p.scans.get(id).captures).toMatchObject([{ loose: [{ title: 'Kookboek' }] }]);
  });

  it('counts while it is still being read too', async () => {
    const p = preview();
    let late: (read: Raw[]) => void = () => {};
    const { id, photo } = await start(p, new Promise((done) => (late = done)));
    await vi.waitFor(() => expect(p.readings).toEqual([]), PATIENT); // it is being read
    p.readings.push(ONE);
    p.scans.place(id, photo, undefined, true);
    await vi.waitFor(() => expect(p.scans.get(id).captures).toMatchObject([{ status: 'done', loose: [{ title: 'Moon' }] }]), PATIENT);
    late(row(...STRANGERS)); // the reading that was broken off has nothing to say any more
    await new Promise((next) => setTimeout(next, 20));
    expect(p.scans.get(id).captures).toMatchObject([{ status: 'done', found: 1, loose: [{ title: 'Moon' }] }]);
    expect(p.readings).toEqual([]);
  });

  it('is the last shelf that was given with it', async () => {
    const p = preview();
    const { id } = p.scans.start();
    p.readings.push(row(...STRANGERS));
    const photo = new Blob([`photo ${++taken}`]);
    await p.scans.add(id, photo, 'top');
    await p.read(id);
    expect(await p.scans.add(id, photo, 'low')).toMatchObject({ shelf: 'low' });
    expect(await p.scans.add(id, photo)).toMatchObject({ shelf: 'low' });
    expect(p.scans.get(id).captures).toMatchObject([{ shelf: 'low' }]);
  });

  it('is asked again when the shelf is gone by the time that the photo is read', async () => {
    const p = preview();
    const done = await p.scan(['top', Object.assign(new Error('no'), { code: 'image_rejected' })]);
    p.shelf.set({ units: [{ ...bookcase, compartments: bookcase.compartments.slice(1) }], items: p.shelf.data.items.filter((i) => i.shelf !== 'top') });
    for (const [spines, more] of [[STRANGERS, { shelves: [], lost: 1 }], [LOW, { shelves: ['low'], lost: 0 }]] as const) {
      const again = more.lost ? done : await p.scan(['low', Object.assign(new Error('no'), { code: 'image_rejected' })]);
      p.readings.push(row(...spines));
      const { scan: next } = p.scans.place(again.id, again.captures![0].id);
      await p.read(next!);
      p.scans.finish(next!);
      await vi.waitFor(() => expect(p.scans.get(next!).status).toBe('done'), PATIENT);
      expect(p.scans.get(next!)).toMatchObject(more);
      expect(askOf(p.scans.get(next!).captures![0])).toBe(more.lost ? 'shelf' : undefined);
    }
  });

  it('is asked again when the shelf goes while the photo is waiting to be compared', async () => {
    const p = preview();
    const { id } = await start(p, row(...STRANGERS), 'top');
    await p.read(id);
    p.shelf.set({ units: [{ ...bookcase, compartments: bookcase.compartments.slice(1) }], items: p.shelf.data.items.filter((i) => i.shelf !== 'top') });
    p.scans.finish(id); // removed on another phone: nobody told this scan
    await vi.waitFor(() => expect(p.scans.get(id).status).toBe('done'), PATIENT);
    expect(askOf(p.scans.get(id).captures![0])).toBe('shelf');
  });
});

describe('a photo that nothing came of', () => {
  it('goes to a scan of its own when somebody says what it shows', async () => {
    const { scan, scans, shelf } = preview();
    const done = await scan(['top', row(...TOP)], [undefined, row(...STRANGERS)]);
    const [used, left] = done.captures!;
    expect(() => scans.place(done.id, used.id, 'low')).toThrow('finished');
    expect(() => scans.drop(done.id, used.id)).toThrow('finished');
    const { scan: next } = scans.place(done.id, left.id, 'low');
    expect(next).not.toBe(done.id);
    expect(scans.get(done.id)).toMatchObject({ photos: 1, lost: 0 });
    scans.finish(next!);
    await vi.waitFor(() => expect(scans.get(next!)).toMatchObject({ status: 'done', shelves: ['low'], counts: { new: 4 } }), PATIENT);
    await scans.undo(done.id); // each can still be taken back
    expect(shelf.library.itemsOn('low').map((i) => shelf.library.titleOf(i))).toEqual(expect.arrayContaining(['A', 'C', 'E', 'G']));
  });

  it('can be tried again, or left out', async () => {
    const { scan, scans, readings, read } = preview();
    const failure = () => Object.assign(new Error('no'), { code: 'image_rejected' });
    const done = await scan(['top', failure()], ['low', failure()]);
    scans.drop(done.id, done.captures![0].id);
    readings.push(row(...LOW));
    const { scan: next } = scans.place(done.id, done.captures![1].id);
    await read(next!);
    expect(scans.get(next!).captures).toMatchObject([{ status: 'done', shelf: 'low', found: 3 }]);
    expect(scans.list().map((s) => s.id)).toEqual([next]); // nothing is left of the first one
  });
});

it('says so when most of the books stand on another shelf than the one that was chosen', async () => {
  const { scan, scans } = preview();
  const done = await scan(['top', row(...LOW)]);
  expect(done).toMatchObject({ shelves: [], lost: 1, captures: [{ shelf: 'top', elsewhere: 'low', left: true }] });
  const { scan: next } = scans.place(done.id, done.captures![0].id, 'top');
  expect(scans.get(next!).captures).toMatchObject([{ shelf: 'top', elsewhere: undefined }]);
});

describe('a photo that can’t be used', () => {
  it('says that there are no books in it', async () => {
    const { scan, shelf } = preview();
    const before = shelf.data;
    expect(await scan(['top', []])).toMatchObject({ status: 'done', lost: 1, shelves: [], undoable: false, captures: [{ status: 'done', found: 0, left: true }] });
    expect(shelf.data).toBe(before);
  });

  it('says why, and changes nothing', async () => {
    const { scan, shelf } = preview();
    const before = shelf.data;
    const done = await scan(['top', Object.assign(new Error('403'), { code: 'not_granted' })]);
    // The owner must learn what to do about it, not only that it went wrong.
    const why = expect.stringContaining('permission to use Claude') as string;
    expect(done).toMatchObject({ status: 'done', lost: 1, captures: [{ status: 'failed', error: why, left: true }] });
    expect(shelf.data).toBe(before);
  });

  it('does not spoil the others', async () => {
    const { scan } = preview();
    expect(await scan(['top', Object.assign(new Error('no'), { code: 'image_rejected' })], ['low', row(...LOW)])).toMatchObject({ status: 'done', photos: 2, lost: 1, counts: { unchanged: 3 } });
  });

  it('is refused when it is no photo at all', async () => {
    const { scans } = preview();
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new DOMException('no', 'InvalidStateError')));
    const { id } = scans.start();
    await expect(scans.add(id, new Blob(['a letter']))).rejects.toThrow("That file isn't a photo I can open");
    expect(scans.get(id).photos).toBe(0);
  });

  it('is taken with a warning when it is small', async () => {
    const { scans } = preview();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 640, height: 480, close: () => {} }));
    expect((await scans.add(scans.start().id, new Blob([`photo ${++taken}`]), 'top')).quality).toMatchObject({ verdict: 'warn' });
  });
});

describe('the list of scans', () => {
  const old: Scan = { id: 'old', status: 'done', started: '2026-12-01T10:00:00Z', photos: 9, counts: { new: 40 }, shelves: ['top'], overview: false, lost: 0 };

  it('has the ones from before, the newest first', async () => {
    const { scan, scans, saved } = preview(library(), [old]);
    const { id } = await scan(['top', row(...TOP)]);
    expect(scans.list().map((s) => s.id)).toEqual([id, 'old']);
    expect(scans.get('old')).toEqual({ ...old, undoable: false });
    expect(saved.at(-1)?.map((s) => s.id)).toEqual([id, 'old']);
  });

  it('is kept with every scan of this visit', async () => {
    const { scan, saved } = preview(library(), [old]);
    const first = await scan(['top', row(...TOP)]);
    const second = await scan(['low', row(...LOW)]);
    expect(saved.at(-1)?.map((s) => s.id).sort()).toEqual([first.id, second.id, 'old'].sort());
  });
});

describe('where a book stands on its shelf', () => {
  it('is counted from the nearest end', async () => {
    const { scan, shelf } = preview();
    await scan(['top', row(...TOP)]);
    expect(shelf.library.itemsOn('top').map((i) => i.where.spot)).toEqual(['far left', '2nd from the left', '3rd from the left', '2nd from the right', 'far right']);
  });

  it('is told for a stack next to a row', async () => {
    const { scan, shelf, standing } = preview();
    const lying = (title: string, top: number): Raw => ({ title, authors: ['Jane Austen'], flat: true, box: [600, top, 800, top + 40] });
    await scan(['low', [...row('Ulysses / James Joyce', 'Middlemarch / George Eliot'), ...row(lying('Persuasion', 860), lying('Sanditon', 780), lying('Lady Susan', 820))]]);
    expect(standing('low')).toEqual(['Ulysses', 'Middlemarch', 'Sanditon', 'Lady Susan', 'Persuasion']);
    expect(shelf.library.itemsOn('low').map((i) => i.where.spot)).toEqual(['far left of the row', 'far right of the row', 'on top of the stack', '2nd from the top of the stack', 'at the bottom of the stack']);
  });
});

describe('a new bookcase', () => {
  const place = { name: 'Oak bookcase', room: 'Hall', rows: [1, 3, 2] };

  it('has the shelves that were counted, with the names people give them', () => {
    const unit = build(place, 'C', 'r');
    expect(unit.compartments.map((c) => [c.label, c.name])).toEqual([
      ['C-1', 'top shelf'],
      ['C-2-1', 'left section, second shelf from the top'],
      ['C-2-2', 'middle section, second shelf from the top'],
      ['C-2-3', 'right section, second shelf from the top'],
      ['C-3-1', 'left section, bottom shelf'],
      ['C-3-2', 'right section, bottom shelf'],
    ]);
    expect(build({ ...place, rows: [1] }, 'C', 'r').compartments.map((c) => [c.label, c.name])).toEqual([['C-1', '']]);
  });

  it('has shelves that lie inside it, side by side, with boards between them', () => {
    const unit = build({ ...place, width_mm: 1200, boards: [0.5, 0.75] }, 'C', 'r');
    const boxes = unit.compartments.map((c) => bounds(c.polygon));
    for (const [x0, y0, x1, y1] of boxes) {
      expect(x0).toBeGreaterThan(0);
      expect(y0).toBeGreaterThan(0);
      expect(x1).toBeLessThan(unit.width);
      expect(y1).toBeLessThan(unit.height);
    }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]).toBe(true)));
    const tall = boxes.map(([, y0, , y1]) => y1 - y0);
    expect(tall[0]).toBeGreaterThan(tall[1] * 1.8); // the first board was dragged to the middle
  });

  it('is as wide as the tape measure says, and otherwise a guess that says so', () => {
    expect(build({ ...place, width_mm: 1200 }, 'C', 'r')).toMatchObject({ width: 1200, appearance: { measured: 'tape' } });
    expect(build(place, 'C', 'r').appearance?.measured).toBe('');
  });

  describe('from a photo', () => {
    // Twice as high as it is wide, photographed a little from the left.
    const corners: Point[] = [[0.2, 0.1], [0.6, 0.12], [0.6, 0.88], [0.2, 0.9]];
    const photo = { image: 'photos/new.jpg', width: 1500, height: 1500, corners };

    it('has the proportions of the photo, and the size of the tape measure', () => {
      const unit = build({ ...place, width_mm: 1000 }, 'C', 'r', photo);
      expect(unit.width).toBe(1000);
      expect(unit.height).toBeGreaterThan(1900);
      expect(unit.height).toBeLessThan(2000);
    });

    it('is drawn on its photo exactly: its corners are the ones that were pointed out', () => {
      const unit = build(place, 'C', 'r', photo);
      unit.outline!.forEach((corner, n) => {
        const [x, y] = project(unit.photo!.fromFace, corner);
        expect(x).toBeCloseTo(corners[n][0] * 1500, 0);
        expect(y).toBeCloseTo(corners[n][1] * 1500, 0);
      });
    });

    it('is read no further once it has been removed', async () => {
      const { scans, shelf, saved } = preview();
      const unit = build({ ...place, rows: [1, 1] }, 'C', 'r', photo);
      shelf.set({ units: [...shelf.data.units, unit] });
      await scans.overview(unit, (await createImageBitmap(new Blob())) as ImageBitmap); // nobody answers
      expect(scans.list()).toMatchObject([{ status: 'processing' }]);
      scans.leave(unit.id);
      expect(scans.list()).toEqual([]);
      await new Promise((next) => setTimeout(next, 700));
      expect(saved.at(-1)).toEqual([]);
      expect(scans.list()).toEqual([]);
    });

    it('is never kept with only some of its shelves, however many there are', async () => {
      const { scans, shelf, open } = preview();
      const unit = build({ ...place, rows: Array.from({ length: 7 }, () => 2) }, 'C', 'r', photo);
      shelf.set({ units: [...shelf.data.units, unit] });
      await scans.overview(unit, (await createImageBitmap(new Blob())) as ImageBitmap);
      expect([...new Set(open)]).toEqual([14]);
      expect(scans.list()).toMatchObject([{ photos: 14 }]);
      scans.leave(unit.id);
    });

    it('has no book in somebody’s hand, and its shelves are the ones that were pointed out', async () => {
      const { scans, shelf, readings } = preview();
      const unit = build({ ...place, rows: [1, 1] }, 'C', 'r', photo);
      shelf.set({ units: [...shelf.data.units, unit] });
      readings.push([...thin(MANY.slice(0, 3)), { ...COOKBOOK, title: 'The Lord of the Rings', box: [300, 200, 700, 900] }], row(...LOW));
      const id = await scans.overview(unit, (await createImageBitmap(new Blob())) as ImageBitmap);
      await vi.waitFor(() => expect(scans.get(id).status).toBe('done'), PATIENT);
      const done = scans.get(id);
      expect(done.captures!.map((c) => [c.loose, c.elsewhere, c.shelf])).toEqual(unit.compartments.map((c) => [undefined, undefined, c.id]));
      expect(done).toMatchObject({ lost: 0, counts: { new: 7 } });
    });

    it('is filled from that one photo, shelf by shelf, and marked as seen from afar', async () => {
      const { scans, shelf, readings, standing } = preview();
      const unit = build({ ...place, rows: [1, 1] }, 'C', 'r', photo);
      shelf.set({ units: [...shelf.data.units, unit] });
      readings.push(row('Piranesi / Susanna Clarke', { title: '', confidence: 0.1 }), row('Solaris / Stanisław Lem'));
      const id = await scans.overview(unit, (await createImageBitmap(new Blob())) as ImageBitmap);
      await vi.waitFor(() => expect(scans.get(id).status).toBe('done'), PATIENT);
      expect(scans.get(id)).toMatchObject({ overview: true, photos: 2, lost: 0, counts: { new: 2, needs_photo: 1 } });
      expect(unit.compartments.map((c) => standing(c.id))).toEqual([['Piranesi', 'Not recognised yet'], ['Solaris']]);
      const items = unit.compartments.flatMap((c) => shelf.library.itemsOn(c.id));
      expect(items.every((i) => i.far)).toBe(true);
      const [x0, , x1] = bounds(unit.compartments[0].polygon);
      expect(items[0].box![0]).toBeCloseTo(x0 + 0.05 * (x1 - x0), 5); // where it is in the photo is where it is on the shelf
    });
  });
});
