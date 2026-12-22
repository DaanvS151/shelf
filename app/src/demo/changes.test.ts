import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Change, Item, Snapshot } from '../data/types';
import type { Changes } from './changes';
import { applied, difference } from './changes';
import { Shelf } from './shelf';

const where = (label: string, shelf: string): Item['where'] => ({ room: 'Study', unit: 'White bookcase', shelf, spot: '', label });
const shelves = ['top', 'middle', 'low'];
const book = (id: string, shelf: string, order: number): Item => ({
  id: `i-${id}`, copy: `c-${id}`, kind: 'book', shelf, order, box: [order * 30, 0, order * 30 + 25, 200], where: where(`A-${shelves.indexOf(shelf) + 1}`, `${shelf} shelf`),
});

/** The library as it was when the preview was published: Dune and Emma on top, Stoner and an unread spine below. */
const published = (): Snapshot => ({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [{ id: 'me', name: 'Me', role: 'owner' }],
  rooms: [{ id: 'r', name: 'Study' }],
  units: [
    {
      id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 990, depth: 280,
      compartments: shelves.map((id, n) => ({ id, label: `A-${n + 1}`, name: `${id} shelf`, polygon: [[0, n * 330], [800, n * 330], [800, n * 330 + 330], [0, n * 330 + 330]] })),
    },
  ],
  authors: [],
  works: ['dune', 'emma', 'stoner'].map((id) => ({ id, title: id })),
  series: [],
  copies: ['dune', 'emma', 'stoner'].map((id) => ({ id: `c-${id}`, work: id, status: 'on_shelf' })),
  items: [book('dune', 'top', 0), book('emma', 'top', 1), book('stoner', 'low', 0), { ...book('unread', 'low', 1), copy: undefined }],
  states: [{ user: 'me', work: 'dune', rating: 3 }],
  wishlist: [{ id: 'w1', title: 'Persuasion' }],
});

/** Somebody does this in the preview; what is kept of it is what is found on the next visit. */
function visit(base: Snapshot, act: (shelf: Shelf, op: (change: Change) => void) => void) {
  const shelf = new Shelf(base);
  let n = 0;
  act(shelf, (change) => shelf.op({ ...change, id: `op${++n}`, at: '2026-12-22T21:15:00.000Z' }));
  return { now: shelf.data, kept: JSON.parse(JSON.stringify(difference(base, shelf.data))) as Changes['lists'] };
}
const standing = (data: Snapshot, shelf: string) => data.items.filter((i) => i.shelf === shelf).map((i) => i.copy?.slice(2) ?? '?');

describe('what somebody changed', () => {
  it('is all there on the next visit', () => {
    const base = published();
    const { now, kept } = visit(base, (shelf, op) => {
      op({ kind: 'move', copy: 'c-dune', shelf: 'low' });
      op({ kind: 'lend', copy: 'c-emma', to: 'a friend' });
      op({ kind: 'remove', copy: 'c-stoner' });
      op({ kind: 'reading', work: 'dune', rating: 5 });
      op({ kind: 'reading', work: 'emma', status: 'read' });
      op({ kind: 'unwish', wish: 'w1' });
      op({ kind: 'wish', title: 'The Dispossessed' });
      op({ kind: 'add_book', book: { title: 'Mort', authors: ['Terry Pratchett'], series: 'Discworld', volume: 4 }, shelf: 'middle' });
      shelf.accept('i-unread', { title: 'Beloved', authors: ['Toni Morrison'] });
    });
    const again = applied(base, kept);
    const plain = (list: unknown[]) => list.map((e) => JSON.stringify(e)).sort();
    for (const list of ['rooms', 'units', 'authors', 'works', 'series', 'copies', 'items', 'states', 'wishlist'] as const) {
      expect(plain(again[list]), list).toEqual(plain(now[list]));
    }
    for (const shelf of shelves) expect(standing(again, shelf), shelf).toEqual(standing(now, shelf));
  });

  it('is little: only what was touched', () => {
    const { kept } = visit(published(), (_shelf, op) => op({ kind: 'move', copy: 'c-dune', shelf: 'low' }));
    expect(Object.keys(kept).sort()).toEqual(['copies', 'items']);
    expect(Object.keys(kept.items!)).toEqual(['i-dune']);
    const base = published();
    expect(difference(base, base)).toEqual({});
  });
});

describe('a newer library under older changes', () => {
  /** Published again later: Stoner was moved, a book came, another went, and the lowest shelf was read again. */
  const newer = (): Snapshot => {
    const base = published();
    return {
      ...base,
      works: [...base.works, { id: 'mort', title: 'Mort' }],
      copies: [...base.copies.filter((c) => c.id !== 'c-emma'), { id: 'c-mort', work: 'mort', status: 'on_shelf' }],
      items: [book('dune', 'top', 0), book('mort', 'top', 1), book('stoner', 'middle', 0)],
    };
  };

  it('keeps the new books, and does the old changes again', () => {
    const { kept } = visit(published(), (_shelf, op) => {
      op({ kind: 'move', copy: 'c-dune', shelf: 'low' });
      op({ kind: 'reading', work: 'emma', rating: 4 });
    });
    const data = applied(newer(), kept);
    expect([standing(data, 'top'), standing(data, 'middle'), standing(data, 'low')]).toEqual([['mort'], ['stoner'], ['dune']]);
    expect(data.states).toHaveLength(2);
    expect(data.copies.map((c) => c.id)).not.toContain('c-emma');
  });

  it('does not bring back what was removed here, nor a shelf that is gone', () => {
    const { kept } = visit(published(), (_shelf, op) => {
      op({ kind: 'remove', copy: 'c-stoner' });
      op({ kind: 'move', copy: 'c-dune', shelf: 'middle' });
    });
    const base = newer();
    const without = { ...base, units: base.units.map((u) => ({ ...u, compartments: u.compartments.filter((c) => c.id !== 'middle') })), items: base.items.filter((i) => i.shelf !== 'middle') };
    const data = applied(without, kept);
    expect(data.copies.map((c) => c.id)).not.toContain('c-stoner');
    expect(data.items.map((i) => i.copy)).toEqual(['c-mort']); // Dune waits for a place on a shelf that exists
  });

  it('has every shelf in reading order, whoever changed what', () => {
    const { kept } = visit(published(), (_shelf, op) => {
      op({ kind: 'move', copy: 'c-stoner', shelf: 'top' });
      op({ kind: 'move', copy: 'c-dune', shelf: 'middle' });
      op({ kind: 'move', copy: 'c-dune', shelf: 'top' });
    });
    expect(standing(applied(published(), kept), 'top')).toEqual(['emma', 'stoner', 'dune']);
  });

  // reword() writes the new name in every item of the library, so all of them count as changed,
  // with the shelf they were on at the time.
  it.fails('lets books stand where they stand now, after a room was given another name', () => {
    const { kept } = visit(published(), (_shelf, op) => op({ kind: 'rename_room', room: 'r', name: 'Library' }));
    const data = applied(newer(), kept);
    expect(data.rooms[0].name).toBe('Library');
    expect(standing(data, 'middle')).toEqual(['stoner']);
    expect(standing(data, 'low')).toEqual([]);
  });
});

describe('keeping it', () => {
  const at = (minute: number, more: Partial<Changes> = {}): Changes => ({ saved: `2026-12-22T10:${String(minute).padStart(2, '0')}:00.000Z`, lists: {}, scans: [], log: [], ...more });

  /** What claude.ai keeps for this person, next to the page. */
  let account: Map<string, Record<string, unknown>>;
  let broken: boolean;
  const signedIn = () => {
    const doc = (path: string) => ({
      get: async () => {
        if (broken) throw new Error('unavailable');
        return { exists: account.has(path), data: () => account.get(path) };
      },
      set: async (data: Record<string, unknown>) => void account.set(path, data),
    });
    vi.stubGlobal('window', { claude: { use: async (what: string) => ({ db: { doc }, user: { id: async () => 'somebody' } })[what] } });
  };
  const visited = async () => {
    vi.resetModules();
    return import('./changes');
  };
  /** Save as the page does, and wait until it has been written. */
  const save = async (page: typeof import('./changes'), changes: Changes, where: 'phone' | 'account' = 'account') => {
    page.remember(changes);
    await vi.advanceTimersByTimeAsync(800);
    const { local } = await import('../data/local');
    await vi.waitFor(async () => expect((await local.get<Changes>('changes'))?.saved).toBe(changes.saved));
    if (where === 'account') await vi.waitFor(() => expect([...account.values()][0]?.saved).toBe(changes.saved));
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // IndexedDB keeps its own time
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('window', {});
    account = new Map();
    broken = false;
  });
  afterEach(() => void vi.useRealTimers());

  it('on the phone works without an account', async () => {
    await save(await visited(), at(1, { log: [{ at: '', path: '/api/ops', body: 'a move' }] }), 'phone');
    expect((await (await visited()).recall(() => {}))?.log).toHaveLength(1);
  });

  it('is done once for a flurry of changes, with the last of them', async () => {
    const page = await visited();
    const { local } = await import('../data/local');
    const set = vi.spyOn(local, 'set');
    for (const minute of [1, 2, 3]) page.remember(at(minute));
    await save(page, at(4), 'phone');
    expect(set.mock.calls.map(([, value]) => (value as Changes).saved)).toEqual([at(4).saved]);
  });

  it('with the account brings the changes to another phone', async () => {
    signedIn();
    const page = await visited();
    await page.recall(() => {});
    await vi.waitFor(async () => save(page, at(5)));

    vi.stubGlobal('indexedDB', new IDBFactory()); // the other phone
    const later = vi.fn();
    const other = await visited();
    expect(await other.recall(later)).toBeUndefined();
    await vi.waitFor(() => expect(later).toHaveBeenCalledWith(at(5)));
  });

  it('with the account only counts when that is newer than what the phone has', async () => {
    signedIn();
    const page = await visited();
    await page.recall(() => {});
    await vi.waitFor(async () => save(page, at(5)));
    account.set('data/users/somebody/changes', { text: JSON.stringify(at(3)), parts: 1, saved: at(3).saved });
    const later = vi.fn();
    expect((await (await visited()).recall(later))?.saved).toBe(at(5).saved);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(later).not.toHaveBeenCalled();
  });

  it('with the account works for a great many changes too', async () => {
    signedIn();
    const page = await visited();
    await page.recall(() => {});
    const many = at(5, { log: Array.from({ length: 6000 }, (_, n) => ({ at: 'today', path: `/api/items/${n}/accept`, body: { book: { title: `“Boek” ${n} – ’n titel` } } })) });
    await vi.waitFor(async () => save(page, many));
    expect(account.size).toBeGreaterThan(1);
    vi.stubGlobal('indexedDB', new IDBFactory());
    const later = vi.fn();
    await (await visited()).recall(later);
    await vi.waitFor(() => expect(later).toHaveBeenCalledWith(many));
  });

  it('never writes over an account that has not answered yet', async () => {
    signedIn();
    const page = await visited(); // recall() has not been called: nothing is known about the account
    await save(page, at(6), 'phone');
    expect(account.size).toBe(0);
  });

  // recall() takes a download that failed for an answer ("nothing there") and allows writing.
  it.fails('never writes over an account that could not be read', async () => {
    signedIn();
    const text = JSON.stringify(at(9));
    account.set('data/users/somebody/changes', { text, parts: 1, saved: at(9).saved });
    broken = true;
    const page = await visited();
    await page.recall(() => {});
    await vi.advanceTimersByTimeAsync(30_000);
    await save(page, at(20), 'phone');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(account.get('data/users/somebody/changes')?.text).toBe(text);
  });

  it('ends when somebody starts again: phone and account are empty', async () => {
    signedIn();
    const page = await visited();
    await page.recall(() => {});
    await vi.waitFor(async () => save(page, at(5, { log: [{ at: '', path: '', body: 'a move' }] })));
    await page.clear();
    const later = vi.fn();
    expect((await (await visited()).recall(later))?.log).toEqual([]);
    vi.stubGlobal('indexedDB', new IDBFactory());
    await (await visited()).recall(later);
    await vi.waitFor(() => expect(later).toHaveBeenCalled());
    expect(later.mock.calls[0][0]).toMatchObject({ lists: {}, scans: [], log: [] });
  });

  it('includes the pictures that were made here, also of two photos at once', async () => {
    const page = await visited();
    page.pictures.add('preview/a', new Blob(['first'], { type: 'image/jpeg' }));
    page.pictures.add('preview/b', new Blob(['second'], { type: 'image/jpeg' }));
    const { local } = await import('../data/local');
    await vi.waitFor(async () => expect(await local.get('pictures')).toHaveLength(2));
    const found = await (await visited()).pictures.all();
    expect(await Promise.all(found.map(async ([name, picture]) => [name, await picture.text()]))).toEqual([['preview/a', 'first'], ['preview/b', 'second']]);
  });
});
