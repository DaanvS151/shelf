/** What a scan may and may not do to a library somebody lives with (scan.ts, settle.ts, reading.ts). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scan } from '../api';
import type { Change, Item, Point, Snapshot, Unit } from '../data/types';
import { applied, difference, type Changes } from './changes';
import { sameSpine } from './match';
import { Scans, type OpenScan } from './scan';
import { Shelf, type Raw } from './shelf';

let taken = 0; // no two photos are the same
const PATIENT = { interval: 2, timeout: 10_000 };
const TITLES = ['Dune', 'Emma', 'Stoner', 'Beloved', 'Mort', 'Ulysses', 'Middlemarch', 'Persuasion', 'Solaris', 'Piranesi', 'Lolita', 'Shantaram'];
const WRITER = (title: string) => `Writer of ${title}`;
const WIDE = 1600; // pixels of a photo, two to a millimetre
const box = (x0: number, x1: number): Point[] => [[x0, 0], [x1, 0], [x1, 330], [x0, 330]];
const bookcase: Unit = {
  id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 1640, height: 330, depth: 280,
  compartments: [{ id: 'left', label: 'A-1', name: 'left shelf', polygon: box(0, 800) }, { id: 'right', label: 'A-2', name: 'right shelf', polygon: box(840, 1640) }],
};
const start = { left: 0, right: 840 };
type Where = keyof typeof start;

/** Every shelf with these books on it, 30 mm thick each, from 10 mm. A star: seen in the wide photo only. */
function library(rows: Partial<Record<Where, string[]>>): Snapshot {
  const books = Object.entries(rows).flatMap(([shelf, all]) => all.map((t, order) => ({ shelf: shelf as Where, order, far: t.endsWith('*'), title: t.replace('*', '') })));
  const titles = [...new Set(books.map((b) => b.title))];
  return {
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }], units: [bookcase],
    authors: titles.map((t) => ({ id: WRITER(t), name: WRITER(t) })),
    works: titles.map((t) => ({ id: t, title: t, authors: [WRITER(t)] })),
    copies: books.map((b) => ({ id: `c-${b.title}`, work: b.title, status: 'on_shelf' })),
    items: books.map((b): Item => ({
      id: `i-${b.title}`, copy: `c-${b.title}`, kind: 'book', shelf: b.shelf, order: b.order, far: b.far || undefined,
      box: [start[b.shelf] + 10 + b.order * 32, 70, start[b.shelf] + 40 + b.order * 32, 330],
      where: { room: 'Study', unit: 'White bookcase', shelf: `${b.shelf} shelf`, spot: '', label: b.shelf === 'left' ? 'A-1' : 'A-2' },
    })),
    series: [], states: [], wishlist: [],
  };
}

/** A photo of part of a row: these books where they stand, seen by a camera that starts at `from` millimetres. */
const photo = (books: string[], from = 0, first = 0): Raw[] =>
  books.map((title, n) => {
    const x = 10 + (first + n) * 32 - from;
    return { kind: 'book', text: title, title, authors: [WRITER(title)], confidence: 0.95, box: [(x * 2000) / WIDE, 120, ((x + 30) * 2000) / WIDE, 987] };
  });

type Reading = Raw[] | Error;
function preview(data: Snapshot, past: Scan[] = [], open: OpenScan[] = []) {
  const readings: Reading[] = [];
  const asked = vi.fn(async (): Promise<{ items: Raw[] }> => {
    const reading = readings.shift();
    if (!reading) return new Promise<never>(() => {}); // Claude is still reading
    if (reading instanceof Error) throw reading;
    return { items: reading };
  });
  vi.stubGlobal('window', { claude: { use: async (what: string) => (what === 'sample' ? Object.assign(async () => ({ text: JSON.stringify(await asked()), truncated: false }), { limits: async () => ({ images: { maxCount: 1 } }) }) : null) } });
  const pixels = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const pen = { drawImage: () => {}, putImageData: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h), createImageData: pixels };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, toBlob: (done: (b: Blob) => void) => done(new Blob(['cut out'])) }) });
  vi.stubGlobal('createImageBitmap', async () => ({ width: WIDE, height: 600, close: () => {} }));
  const shelf = new Shelf(data);
  let kept: { past: Scan[]; open: OpenScan[] } = { past, open };
  let n = 0;
  const scans = new Scans(shelf, 'Read the spines.', () => `preview/${++n}`, past, (p, o) => void (kept = { past: p, open: o }));
  scans.recall(past, open);
  const settled = (id: string) => vi.waitFor(() => expect(['done', 'failed']).toContain(scans.get(id).status), PATIENT).then(() => scans.get(id));
  return {
    shelf, scans, readings, asked, settled,
    kept: () => JSON.parse(JSON.stringify(kept)) as typeof kept,
    async scan(...photos: [Where, Reading][]) {
      const { id } = scans.start();
      for (const [where, spines] of photos) (readings.push(spines), await scans.add(id, new Blob([`photo ${++taken}`]), where));
      scans.finish(id);
      return settled(id);
    },
    op: (change: Change) => shelf.op({ ...change, id: `op${++n}`, at: '2026-12-22T21:15:00.000Z' }),
    standing: (id: Where) => shelf.library.itemsOn(id).map((i) => shelf.library.titleOf(i)),
    copies: (title: string) => shelf.data.copies.filter((c) => shelf.library.works.get(c.work)?.title === title),
  };
}

beforeEach(() => void vi.unstubAllGlobals());

describe('a photo tells only about what it shows', () => {
  it('books beside it stay as they were', async () => {
    const { scan, standing } = preview(library({ left: TITLES }));
    const done = await scan(['left', photo(TITLES.slice(3, 8), 90, 3)]);
    expect(done.counts).toMatchObject({ unchanged: 5 });
    expect(done.entries).toEqual([]);
    expect(standing('left')).toEqual(TITLES);
  });

  it('what stands on the next shelf is not taken from there', async () => {
    const [left, right] = [TITLES.slice(0, 8), TITLES.slice(8, 11)];
    const { scan, standing } = preview(library({ left, right: right.slice(0, 1) }));
    // From 130 mm: the end of the left row, and the first two books past the upright, one of them new.
    const done = await scan(['left', [...photo(left.slice(4), 130, 4), ...photo(right.slice(0, 2), 130 - 840)]]);
    expect(done.entries).toMatchObject([{ type: 'new', title: right[1], compartment: 'right' }]);
    expect([standing('left'), standing('right')]).toEqual([left, right.slice(0, 2)]);
  });

  it('a book that is gone from the middle of it is missed', async () => {
    const { scan, copies } = preview(library({ left: TITLES }));
    const seen = photo(TITLES).filter((r) => r.title !== 'Beloved');
    expect((await scan(['left', seen])).entries).toMatchObject([{ type: 'not_seen', title: 'Beloved' }]);
    expect(copies('Beloved')[0].status).toBe('missing');
  });

  it('and stands in its old place when somebody finds it there after all', async () => {
    const { scan, op, shelf, standing, copies } = preview(library({ left: TITLES }));
    await scan(['left', photo(TITLES).filter((r) => r.title !== 'Beloved')]);
    expect(standing('left')).not.toContain('Beloved');
    const again = new Shelf(applied(library({ left: TITLES }), JSON.parse(JSON.stringify(difference(library({ left: TITLES }), shelf.data))) as Changes['lists']));
    again.op({ kind: 'put_back', copy: 'c-Beloved', id: 'back', at: '' }); // after a reload
    op({ kind: 'put_back', copy: 'c-Beloved' });
    expect(copies('Beloved')[0].status).toBe('on_shelf');
    expect([...standing('left')].sort()).toEqual([...TITLES].sort());
    for (const { library: l } of [shelf, again]) expect(l.placeOf(l.copies.get('c-Beloved')!)?.box).toEqual([106, 70, 136, 330]);
  });

  it('a book below the edge of the photo is not gone, also when the books before and after it were seen', async () => {
    // Two stacks next to each other; the lowest book of the first one is out of the picture.
    const stack = ['Dune', 'Emma', 'Stoner', 'Beloved', 'Mort', 'Ulysses', 'Lolita', 'Solaris'];
    const spot = (n: number) => [10 + Math.floor(n / 4) * 240, 130 + (n % 4) * 50, 240 + Math.floor(n / 4) * 240, 175 + (n % 4) * 50] as Item['box'];
    const data = library({ left: stack });
    data.items = data.items.map((i, n) => ({ ...i, flat: true, box: spot(n), far: n === 3 || undefined }));
    data.copies = data.copies.map((c, n) => (n === 3 ? { ...c, sure: 0.97 } : c));
    const { scan, standing, copies } = preview(data);
    const lying = (title: string): Raw => {
      const [x0, y0, x1, y1] = spot(stack.indexOf(title))!;
      return { kind: 'book', title, text: title, authors: [WRITER(title)], confidence: 0.95, flat: true, box: [(x0 * 2000) / WIDE, (y0 - 100) * 5, (x1 * 2000) / WIDE, (y1 - 100) * 5] };
    };
    const done = await scan(['left', stack.filter((t) => !['Beloved', 'Solaris'].includes(t)).map(lying)]);
    expect(done).toMatchObject({ entries: [], counts: { unchanged: 6 } });
    expect(standing('left')).toHaveLength(8);
    expect(copies('Beloved')).toHaveLength(1);
  });

  it('two photos that overlap are one row of books', async () => {
    const { scan, standing } = preview(library({ left: TITLES }));
    const done = await scan(['left', photo(TITLES.slice(0, 7))], ['left', photo(TITLES.slice(4), 130, 4)]);
    expect(done.entries).toEqual([]);
    expect(done.counts).toMatchObject({ unchanged: 12 });
    expect(standing('left')).toEqual(TITLES);
  });

  it('two overlapping photos of an empty shelf add every book once', async () => {
    const { scan, standing, shelf } = preview(library({}));
    await scan(['left', photo(TITLES.slice(0, 7))], ['left', photo(TITLES.slice(4), 130, 4)]);
    expect(shelf.data.copies).toHaveLength(12);
    expect(standing('left')).toEqual(TITLES);
  });
});

/** The first of these books as it stands in the library, with other words on its spine than its title. */
function printed(data: Snapshot, title: string, text: string): Snapshot {
  return { ...data, copies: data.copies.map((c) => (c.work === title ? { ...c, text } : c)) };
}

describe('a book that is read a little differently in the place where it stood', () => {
  const ROW = ['Dune', 'Emma', 'Classics Appreciation Society Condensations', 'Stoner', 'Mort'];
  const SPINE = 'Grolier Classics | LES MISERABLES | Hugo | THE AUTOBIOGRAPHY OF BENJAMIN FRANKLIN | THE FRENCH REVOLUTION | Carlyle';
  const seen = (change: Raw) => photo(ROW).map((raw, n) => (n === 2 ? { ...raw, authors: [], ...change } : raw));

  it('is that book when the same words are on its spine', async () => {
    const { scan, standing, copies } = preview(printed(library({ left: ROW, right: ['Les Miserables'] }), ROW[2], SPINE));
    const done = await scan(['left', seen({ title: 'Les Miserables; The Autobiography of Benjamin Franklin; The French Revolution', text: 'Grolier Classics LES MISERABLES Hugo THE AUTO-BIOGRAPHY OF BENJAMIN FRANKLIN THE FRENCH REVOLUTION Carlyle' })]);
    expect(done).toMatchObject({ entries: [], counts: { unchanged: 5 } });
    expect(standing('left')).toEqual(ROW);
    expect(copies('Les Miserables')).toHaveLength(1);
  });

  it('stays there with one question when only part of it is the same', async () => {
    const data = printed(library({ left: ROW }), ROW[2], SPINE);
    const { scan, scans, shelf, standing, copies } = preview(data);
    const done = await scan(['left', seen({ title: 'The French Revolution and Napoleon', text: 'THE FRENCH REVOLUTION and NAPOLEON' })]);
    expect(done.entries).toMatchObject([{ type: 'to_review', title: ROW[2], placement: `i-${ROW[2]}` }]);
    expect(standing('left')).toEqual(ROW); // and it can still be found
    const [asked] = shelf.library.questions;
    expect(asked.question).toMatchObject({ candidate: { title: ROW[2] }, options: [{ title: 'The French Revolution and Napoleon' }] });

    await scans.undo(done.id);
    expect(shelf.library.questions).toEqual([]);
    expect(copies(ROW[2])[0]).toMatchObject({ status: 'on_shelf' });
  });

  it('is settled by the answer: still that book, or another one', async () => {
    const data = printed(library({ left: ROW }), ROW[2], SPINE);
    const reading = seen({ title: 'The French Revolution and Napoleon', text: 'THE FRENCH REVOLUTION and NAPOLEON' });
    for (const other of [false, true]) {
      const { scan, shelf, standing, copies } = preview(data);
      await scan(['left', reading]);
      const [{ id, question }] = shelf.library.questions;
      shelf.accept(id, other ? question!.options![0].raw : undefined);
      expect(shelf.library.questions).toEqual([]);
      expect(copies(ROW[2])[0].status).toBe(other ? 'missing' : 'on_shelf');
      expect(standing('left')[2]).toBe(other ? 'The French Revolution and Napoleon' : ROW[2]);
      expect(shelf.data.copies).toHaveLength(other ? 6 : 5);
    }
  });

  it('is asked about when it was hardly readable', async () => {
    const { scan } = preview(library({ left: TITLES }));
    const done = await scan(['left', photo(TITLES).map((raw, n) => (n === 4 ? { ...raw, title: 'Mirth', text: 'M.r.', authors: [], confidence: 0.5 } : raw))]);
    expect(done.entries).toMatchObject([{ type: 'to_review', title: 'Mort' }]);
  });

  it('is another book when nothing about it is the same', async () => {
    const { scan, copies } = preview(printed(library({ left: TITLES }), 'Mort', 'TERRY PRATCHETT | MORT | CORGI'));
    const done = await scan(['left', photo(TITLES).map((raw, n) => (n === 4 ? { ...raw, title: 'Sourcery', text: 'TERRY PRATCHETT SOURCERY CORGI', authors: [WRITER('Mort')] } : raw))]);
    expect(done.entries!.map((e) => [e.type, e.title]).sort()).toEqual([['new', 'Sourcery'], ['not_seen', 'Mort']]);
    expect(copies('Mort')[0].status).toBe('missing');
  });

  it.each([
    ['of which we knew little more than the writer', 'Treasury of World Masterpieces, Thomas Hardy', 'THOMAS HARDY | OCTOPUS', { title: 'Tess of the d’Urbervilles; Far from the Madding Crowd', text: 'TREASURY OF WORLD MASTERPIECES THOMAS HARDY TESS OF THE D’URBERVILLES FAR FROM THE MADDING CROWD OCTOPUS' }],
    ['that was taken for a game', 'Sherlock Holmes', 'CTIVE | LOCK | MES | WATSON, M.D.', { kind: 'object', title: 'Sherlock Holmes mystery game box', text: 'INTERACTIVE LOCK MES WATSON, M.D.' }],
  ])('is that book: one %s', async (_, title, text, read) => {
    const row = ['Dune', 'Emma', title, 'Stoner', 'Mort'];
    const { scan, standing } = preview(printed(library({ left: row }), title, text));
    const done = await scan(['left', photo(row).map((raw, n) => (n === 2 ? { ...raw, authors: [], ...read } : raw))]);
    expect(done).toMatchObject({ entries: [], counts: { unchanged: 5 } });
    expect(standing('left')).toEqual(row);
  });

  it.each([
    ['Dune', 'DUNE | Frank Herbert', 'Dune Messiah', 'DUNE MESSIAH Frank Herbert'],
    ['Works 3', 'LANGENHOVEN | WORKS | 3', 'Works 4', 'LANGENHOVEN WORKS 4'],
  ])('is not simply %s when it says something more, or has another number', (title, spine, read, text) => {
    expect(sameSpine({ title, text: spine }, { title: read, text })).not.toBe('same');
  });
});

describe('a book we also have somewhere else', () => {
  const right = (...books: string[]) => photo(books);

  it('is a second copy on a shelf that was only seen in the wide photo', async () => {
    const { scan, copies, standing } = preview(library({ left: ['Dune', 'Emma'], right: ['Lolita*', 'Solaris*'] }));
    // The wide photo could read nothing on the right shelf.
    const done = await scan(['right', right('Lolita', 'Dune', 'Solaris')]);
    expect(done.entries).toMatchObject([{ type: 'new', title: 'Dune', again: true }]);
    expect(copies('Dune')).toHaveLength(2);
    expect(standing('left')).toEqual(['Dune', 'Emma']);
  });

  it('has moved when that shelf had been scanned before', async () => {
    const { scan, copies, standing } = preview(library({ left: ['Dune', 'Emma'], right: ['Lolita', 'Solaris', 'Mort'] }));
    const done = await scan(['right', right('Lolita', 'Solaris', 'Mort', 'Dune')]);
    expect(done.entries).toMatchObject([{ type: 'moved_in', title: 'Dune', from: 'left' }]);
    expect(copies('Dune')).toHaveLength(1);
    expect(standing('left')).toEqual(['Emma']);
  });
});

describe('taking a scan back', () => {
  it('leaves everything else that happened since', async () => {
    const { scan, scans, op, copies, standing } = preview(library({ left: ['Dune', 'Emma', 'Stoner'], right: ['Mort'] }));
    const { id } = await scan(['left', photo(['Dune', 'Emma', 'Stoner', 'Piranesi'])]);
    op({ kind: 'lend', copy: 'c-Mort', to: 'a friend' });
    op({ kind: 'wish', title: 'The Dispossessed' });
    await scans.undo(id);
    expect(copies('Piranesi')).toEqual([]);
    expect(standing('left')).toEqual(['Dune', 'Emma', 'Stoner']);
    expect(copies('Mort')[0]).toMatchObject({ status: 'lent', loan: { to: 'a friend' } } );
  });

  it('is refused when a newer scan shows the same shelf', async () => {
    const { scan, scans } = preview(library({ left: ['Dune', 'Emma', 'Stoner'] }));
    const first = await scan(['left', photo(['Dune', 'Emma', 'Stoner', 'Piranesi'])]);
    await new Promise((next) => setTimeout(next, 5));
    await scan(['left', photo(['Dune', 'Emma', 'Stoner', 'Piranesi', 'Solaris'])]);
    await expect(scans.undo(first.id)).rejects.toThrow('A newer scan covers the same shelves');
    expect(first.undoable).toBe(true);
  });

  it('still works after a reload, for the latest five', async () => {
    const { scan, shelf, kept } = preview(library({ left: ['Dune', 'Emma', 'Stoner'] }));
    const ids = [];
    for (const n of [4, 5, 6, 7, 8, 9]) {
      ids.push((await scan(['left', photo([...'Dune Emma Stoner'.split(' '), ...TITLES.slice(3, n)])])).id);
      await new Promise((next) => setTimeout(next, 5));
    }
    const { past } = kept();
    expect(JSON.stringify(past)).not.toContain('"was"');
    const later = preview(JSON.parse(JSON.stringify(shelf.data)) as Snapshot, past);
    expect(ids.map((id) => later.scans.get(id).undoable)).toEqual([false, true, true, true, true, true]);
    await later.scans.undo(ids[5]);
    expect(later.standing('left')).toEqual(TITLES.slice(0, 8));
    expect(later.scans.get(ids[5]).status).toBe('undone');
    await expect(later.scans.undo(ids[0])).rejects.toThrow('can’t be undone any more');
  });
});

describe('a scan that was not finished', () => {
  it('goes on after a reload, and what had been read isn’t read again', async () => {
    const data = library({ left: ['Dune', 'Emma', 'Stoner'] });
    const before = preview(data);
    const { id } = before.scans.start();
    before.readings.push(photo(['Dune', 'Emma', 'Stoner', 'Piranesi']));
    await before.scans.add(id, new Blob([`photo ${++taken}`]), 'left');
    await vi.waitFor(() => expect(before.scans.get(id).captures![0].status).toBe('done'), PATIENT);
    await before.scans.add(id, new Blob(['another']), 'right'); // Claude never gets round to this one
    expect(before.kept().open).toHaveLength(1);

    const after = preview(data, before.kept().past, before.kept().open);
    after.readings.push(photo(['Mort']));
    expect(after.scans.list().map((s) => s.id)).toEqual([id]);
    expect(after.scans.start().id).toBe(id);
    after.scans.finish(id);
    const done = await after.settled(id);
    expect(done).toMatchObject({ status: 'done', photos: 2, counts: { unchanged: 3, new: 2 } });
    expect(after.asked).toHaveBeenCalledTimes(1);
    expect(after.kept().open).toEqual([]);
  });

  it('is left alone when the account answers late', async () => {
    const { scans, readings } = preview(library({ left: ['Dune'] }));
    const { id } = scans.start();
    readings.push(photo(['Dune']));
    await scans.add(id, new Blob([`photo ${++taken}`]), 'left');
    scans.recall([], []);
    expect(scans.get(id).photos).toBe(1);
  });
});

describe('a scan that is stopped halfway', () => {
  const ROW = ['Dune', 'Emma', 'Stoner'];
  /** One photo is read, another is being read, and a third waits behind it. */
  async function halfway(data = library({ left: ROW })) {
    const page = preview(data);
    const { scans, readings } = page;
    const { id } = scans.start();
    readings.push(photo([...ROW, 'Piranesi']));
    await scans.add(id, new Blob([`photo ${++taken}`]), 'left');
    await vi.waitFor(() => expect(scans.get(id).captures![0].status).toBe('done'), PATIENT);
    for (let n = 0; n < 3; n++) await scans.add(id, new Blob([`photo ${++taken}`]), 'right');
    await vi.waitFor(() => expect(page.asked).toHaveBeenCalledTimes(3), PATIENT);
    return { ...page, id };
  }

  it('keeps what was read, and has the rest read when somebody wants that', async () => {
    const { scans, readings, asked, standing, settled, id } = await halfway();
    await scans.stop(id, true);
    const done = await settled(id);
    expect(done).toMatchObject({ status: 'done', photos: 4, lost: 3, counts: { unchanged: 3, new: 1 } });
    expect(done.captures!.map((c) => [c.status, c.stopped, c.left])).toEqual([['done', undefined, undefined], ...Array(3).fill(['failed', true, true])]);
    expect(standing('left')).toEqual([...ROW, 'Piranesi']);
    expect(asked).toHaveBeenCalledTimes(3); // the one that waited is never sent
    readings.push(photo(['Mort']));
    const moved = scans.place(id, done.captures![1].id);
    expect(moved.scan).not.toBe(id);
    await vi.waitFor(() => expect(scans.get(moved.scan!).captures![0]).toMatchObject({ status: 'done', found: 1 }), PATIENT);
    expect(scans.get(id)).toMatchObject({ photos: 3, lost: 2 });
  });

  it('while the last photos are waited for as well', async () => {
    const { scans, settled, standing, id } = await halfway();
    scans.finish(id);
    await scans.stop(id, true);
    expect(await settled(id)).toMatchObject({ status: 'done', counts: { unchanged: 3, new: 1 } });
    expect(standing('left')).toHaveLength(4);
  });

  it.each([['while photos are taken', false], ['while the last photos are waited for', true]])('is gone when it is thrown away %s, on every phone', async (_, finished) => {
    const { scans, readings, asked, standing, kept, id } = await halfway();
    if (finished) scans.finish(id);
    const other = preview(library({ left: ROW }), kept().past, kept().open);
    vi.unstubAllGlobals();
    await scans.stop(id, false);
    expect(scans.list()).toEqual([]);
    readings.push(photo(['Mort'])); // for nobody
    await new Promise((next) => setTimeout(next, 700));
    expect(asked).toHaveBeenCalledTimes(3);
    expect(scans.get(id)).toMatchObject({ status: 'undone', photos: 0 });
    expect(standing('left')).toEqual(ROW);
    await expect(scans.add(id, new Blob(['too late']), 'left')).rejects.toThrow('That scan has been finished');
    expect(kept().open).toEqual([]);
    other.scans.recall(kept().past, kept().open);
    expect(other.scans.list()).toEqual([]);
    const later = preview(library({ left: ROW }), kept().past, kept().open);
    expect(later.scans.at(id).status).toBe('undone'); // an old link doesn't begin it again
    expect(later.scans.start().id).not.toBe(id);
  });

  it('is undone when it was finished just before', async () => {
    const { scans, scan, standing } = preview(library({ left: ROW }));
    const { id } = await scan(['left', photo([...ROW, 'Piranesi'])]);
    expect((await scans.stop(id, true)).status).toBe('done');
    expect((await scans.stop(id, false)).status).toBe('undone');
    expect(standing('left')).toEqual(ROW);
  });
});

describe('a scan that is open on two phones', () => {
  const ROW = ['Dune', 'Emma', 'Stoner'];

  it('is not finished again when the other one has done that', async () => {
    const one = preview(library({ left: ROW }));
    const { id } = one.scans.start();
    one.readings.push(photo([...ROW, 'Piranesi']));
    await one.scans.add(id, new Blob([`photo ${++taken}`]), 'left');
    await vi.waitFor(() => expect(one.scans.get(id).captures![0].status).toBe('done'), PATIENT);
    const two = preview(library({ left: ROW }), one.kept().past, one.kept().open);
    expect(two.scans.start().id).toBe(id);
    one.scans.finish(id);
    await one.settled(id);
    two.scans.recall(one.kept().past, one.kept().open); // as the account tells it
    expect(two.scans.list().map((s) => s.status)).toEqual(['done']);
    expect(two.scans.start().id).not.toBe(id);
    expect(() => two.scans.place(id, 'any')).toThrow('That scan has been finished');
    await one.scans.undo(id);
    two.scans.recall(one.kept().past, one.kept().open);
    expect(two.scans.get(id).status).toBe('undone');
  });
});

describe('a photo that goes wrong', () => {
  it('can be tried again', async () => {
    const { scans, readings } = preview(library({ left: ['Dune'] }));
    const { id } = scans.start();
    readings.push(Object.assign(new Error('no'), { code: 'session_expired' }), photo(['Dune']));
    const { id: shot } = await scans.add(id, new Blob([`photo ${++taken}`]), 'left');
    await vi.waitFor(() => expect(scans.get(id).captures![0].status).toBe('failed'), PATIENT);
    scans.place(id, shot);
    await vi.waitFor(() => expect(scans.get(id).captures![0]).toMatchObject({ status: 'done', shelf: 'left', found: 1 }), PATIENT);
  });

  it('is tried three times by itself when Claude is only busy', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    try {
      const { scans, readings, asked } = preview(library({ left: ['Dune'] }));
      const busy = () => Object.assign(new Error('busy'), { code: 'upstream_error' });
      readings.push(busy(), busy(), photo(['Dune']));
      const { id } = scans.start();
      await scans.add(id, new Blob([`photo ${++taken}`]), 'left');
      for (let s = 0; s < 80; s++) await vi.advanceTimersByTimeAsync(1000);
      expect(asked).toHaveBeenCalledTimes(3);
      expect(scans.get(id).captures![0].status).toBe('done');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not wait for ever', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    try {
      const { scans } = preview(library({ left: ['Dune'] }));
      const { id } = scans.start();
      await scans.add(id, new Blob([`photo ${++taken}`]), 'left');
      for (let s = 0; s < 62; s++) await vi.advanceTimersByTimeAsync(5000);
      expect(scans.get(id).captures![0]).toMatchObject({ status: 'failed', error: 'Reading this photo took too long' });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('what was read on a photo', () => {
  it('is outlined where it is, also when it leans', async () => {
    const { scans, readings } = preview(library({}));
    const { id } = scans.start();
    const [dune, blur, owl] = photo(['Dune', 'Emma', 'Owl']);
    const [left] = dune.box as number[];
    readings.push([dune, { ...blur, title: '', text: 'E..a', lean: 12, box: [100, 100, 260, 900] }, { ...owl, kind: 'non_book', box: [400, 500, 500, 900] }]);
    await scans.add(id, new Blob([`photo ${++taken}`]), 'left');
    await vi.waitFor(() => expect(scans.get(id).captures![0].status).toBe('done'), PATIENT);
    const [a, b, c] = scans.get(id).captures![0].spines!;
    expect([a, b, c].map((s) => [s.title, s.state])).toEqual([['Dune', 'sure'], ['E..a', 'unread'], ['Owl', 'object']]);
    expect(a.quad[0][0]).toBeCloseTo(left / 1000);
    const xs = b.quad.map(([x]) => x);
    expect(b.quad[0][0]).toBeGreaterThan(b.quad[3][0]); // its top is further to the right than its foot
    expect(Math.min(...xs)).toBeCloseTo(0.1, 1);
    expect(Math.max(...xs)).toBeCloseTo(0.26, 1);
  });
});
