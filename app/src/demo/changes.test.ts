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
  slips: [{ id: 's1', copy: 'c-dune', who: 'vimes', text: 'Sand.', state: 'waiting' }],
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
  it('is not asked by a newer library: a spine that got its name keeps it', () => {
    const { kept } = visit(published(), (shelf) => shelf.accept('i-unread', { title: 'Persuasion' }));
    const newer = published();
    newer.items = newer.items.map((i) => (i.id === 'i-unread' ? { ...i, question: { candidate: { title: 'Emma', raw: {} } } } : i));
    const item = new Shelf(applied(newer, kept)).library.items.get('i-unread')!;
    expect(item.copy).toBeTruthy();
    expect(item.question).toBeUndefined();
  });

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
      op({ kind: 'slip', slip: 's1', state: 'away' });
      op({ kind: 'reading', work: 'stoner', status: 'not_for_me' });
      op({ kind: 'my_name', name: 'Anna' });
      op({ kind: 'remember', memory: 'm1', text: 'Reads in bed', by: 'nell' });
      op({ kind: 'remember', memory: 'm2', text: 'Likes short books' });
      op({ kind: 'forget', memory: 'm2' });
      op({ kind: 'remember', memory: 'm1', text: 'Reads on the train' });
      op({ kind: 'keep_talk', copy: 'c-dune', who: 'nell', text: 'Worms.', talk: [{ heard: 'Why?', said: [{ who: 'nell', text: 'Worms.' }] }] });
      op({ kind: 'add_book', book: { title: 'Mort', authors: ['Terry Pratchett'], series: 'Discworld', volume: 4 }, shelf: 'middle' });
      shelf.accept('i-unread', { title: 'Beloved', authors: ['Toni Morrison'] });
    });
    const again = applied(base, kept);
    const plain = (list: unknown[] = []) => list.map((e) => JSON.stringify(e)).sort();
    for (const list of ['people', 'removed', 'rooms', 'units', 'authors', 'works', 'series', 'copies', 'items', 'states', 'wishlist', 'slips', 'memories'] as const) {
      expect(plain(again[list]), list).toEqual(plain(now[list]));
    }
    for (const shelf of shelves) expect(standing(again, shelf), shelf).toEqual(standing(now, shelf));
  });

  it('is one memory when two phones noted the same, and the older one stays', () => {
    const memory = (id: string, at: string) => ({ [id]: { id, text: 'Reads in bed', at } });
    const { memories } = applied(published(), { memories: { ...memory('b', '2026-12-03T10:00:00Z'), ...memory('a', '2026-12-02T10:00:00+02:00') } });
    expect(memories!.map((m) => m.id)).toEqual(['a']);
  });

  it('is little: only what was touched', () => {
    const { kept } = visit(published(), (_shelf, op) => op({ kind: 'move', copy: 'c-dune', shelf: 'low' }));
    expect(Object.keys(kept)).toEqual(['items']);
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

  it('lets books stand where they stand now, after a room was given another name', () => {
    const { kept } = visit(published(), (_shelf, op) => op({ kind: 'rename_room', room: 'r', name: 'Library' }));
    const data = applied(newer(), kept);
    expect(data.rooms[0].name).toBe('Library');
    expect(standing(data, 'middle')).toEqual(['stoner']);
    expect(standing(data, 'low')).toEqual([]);
  });
});

describe('keeping it', () => {
  const at = (minute: number, more: Partial<Changes> = {}): Changes => ({ saved: `2026-12-22T10:${String(minute).padStart(2, '0')}:00.000Z`, lists: {}, scans: [], log: [], ...more });
  /** Where an earlier version of the preview kept changes, and where they are kept now. */
  const NAME = 'data/users/somebody/changes';
  const KEPT = 'data/users/somebody/kept';
  const moved = (n: number) => ({ log: [{ at: `2026-12-22T10:0${n}:00.000Z`, path: '/api/ops', body: `move ${n}` }] });

  /** What claude.ai keeps for this person, next to the page; `reads` is how it answers. */
  let account: Map<string, Record<string, unknown>>;
  function signedIn(reads: () => Promise<void> = async () => {}) {
    const doc = (path: string) => ({
      get: async () => {
        await reads();
        return { exists: account.has(path), data: () => account.get(path) };
      },
      set: async (data: Record<string, unknown>) => void account.set(path, data),
      delete: async () => void account.delete(path),
    });
    vi.stubGlobal('window', { claude: { use: async (what: string) => ({ db: { doc }, user: { id: async () => 'somebody' } })[what] } });
  }
  const anotherPhone = () => void vi.stubGlobal('indexedDB', new IDBFactory());

  /** Open the page: what the phone had, and anything newer that the account came up with. */
  async function open() {
    vi.resetModules();
    const [page, { local }] = await Promise.all([import('./changes'), import('../data/local')]);
    const newer: Changes[] = [];
    const here = await page.recall((changes) => newer.push(changes));
    await vi.advanceTimersByTimeAsync(1); // an account that answers has done so by now
    /** Change something, and wait until that has been written. */
    const save = async (changes: Changes) => {
      page.remember(changes);
      await vi.advanceTimersByTimeAsync(800);
      await vi.waitFor(async () => expect((await local.get<Changes>('changes'))?.saved).toBe(changes.saved), { timeout: 10_000 });
      await vi.advanceTimersByTimeAsync(1);
    };
    return { ...page, local, here, newer, save };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // IndexedDB keeps its own time
    vi.stubGlobal('window', {});
    anotherPhone();
    account = new Map();
  });
  afterEach(() => void vi.useRealTimers());

  it('works on this phone alone', async () => {
    await (await open()).save(at(1, { log: [{ at: '', path: '/api/ops', body: 'a move' }] }));
    expect((await open()).here?.log).toHaveLength(1);
  });

  it('is done in the account once for a flurry of changes, and on the phone at once', async () => {
    signedIn();
    const page = await open();
    const heads = vi.spyOn(account, 'set');
    for (const minute of [1, 2, 3]) page.remember(at(minute, moved(minute)));
    await vi.waitFor(async () => expect((await page.local.get<Changes>('changes'))?.saved).toBe(at(3).saved));
    await page.save(at(4, moved(4)));
    await vi.advanceTimersByTimeAsync(5000);
    expect(heads.mock.calls.filter(([path]) => path === KEPT)).toHaveLength(1);
  });

  it('with an account brings the changes to another phone', async () => {
    signedIn();
    await (await open()).save(at(5, moved(5)));
    anotherPhone();
    expect(await open()).toMatchObject({ here: undefined, newer: [moved(5)] });
  });

  it('with an account only shows what is new to this phone', async () => {
    signedIn();
    await (await open()).save(at(5, moved(5)));
    expect(await open()).toMatchObject({ here: moved(5), newer: [] });
    account.set(NAME, { text: JSON.stringify(at(3, moved(3))), parts: 1, saved: at(3).saved });
    const { here, newer } = await open();
    expect(here).toMatchObject(moved(5));
    expect(newer).toMatchObject([{ log: [...moved(3).log, ...moved(5).log] }]);
  });

  it('works for a great many changes, which the account takes in parts', async () => {
    signedIn();
    const many = at(5, { log: Array.from({ length: 6000 }, (_, n) => ({ at: 'today', path: `/api/items/${n}/accept`, body: { book: { title: `“Boek” ${n} – ’n titel` } } })) });
    await (await open()).save(many);
    expect(account.size).toBeGreaterThan(1);
    anotherPhone();
    expect((await open()).newer).toEqual([many]);
  });

  it('changes nothing of what is in the account as long as it has not answered', async () => {
    signedIn(() => new Promise(() => {}));
    await (await open()).save(at(6));
    expect([...account.keys()].filter((path) => !path.includes('/unsent/'))).toEqual([]);
  });

  it('leaves the account alone when it could not be read', async () => {
    signedIn(() => Promise.reject(new Error('unavailable')));
    const theirs = { text: JSON.stringify(at(9)), parts: 1, saved: at(9).saved };
    account.set(NAME, theirs);
    await (await open()).save(at(20));
    expect(account.get(NAME)).toEqual(theirs);
  });

  it('ends when somebody starts again: phone and account are empty', async () => {
    signedIn();
    const page = await open();
    await page.save(at(5, { log: [{ at: '', path: '/api/ops', body: 'a move' }] }));
    await page.clear();
    expect((await open()).here).toMatchObject({ lists: {}, scans: [], log: [] });
    anotherPhone();
    expect((await open()).newer).toMatchObject([{ lists: {}, scans: [], log: [] }]);
  });

  it('includes the pictures that were made here, also of two photos at once', async () => {
    const page = await open();
    page.pictures.add('preview/a', new Blob(['first'], { type: 'image/jpeg' }));
    page.pictures.add('preview/b', new Blob(['second'], { type: 'image/jpeg' }));
    await vi.waitFor(async () => expect(await page.local.get('pictures')).toHaveLength(2), { timeout: 10_000 });
    const found = await (await open()).pictures.all();
    expect(await Promise.all(found.map(async ([name, picture]) => [name, await picture.text()]))).toEqual([['preview/a', 'first'], ['preview/b', 'second']]);
  });
});
