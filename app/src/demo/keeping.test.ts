/** Nothing somebody changed in the preview gets lost: not by a bad line, another phone, or a page that closes halfway. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Change, Item, Snapshot } from '../data/types';
import { merge, type Changes } from './changes';

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
}));

const where: Item['where'] = { room: 'Study', unit: 'White bookcase', shelf: 'top shelf', spot: '', label: 'A-1' };
const books = ['dune', 'emma', 'stoner'];
const published = (): Snapshot => ({
  format: 1, revision: 1, generated: '2026-12-01T10:00:00Z', library: { id: 'l', name: 'Home' }, me: 'me', people: [{ id: 'me', name: 'Reader', role: 'owner' }],
  rooms: [{ id: 'r', name: 'Study' }],
  units: [
    {
      id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
      compartments: ['top', 'low'].map((id, n) => ({ id, label: `A-${n + 1}`, name: `${id} shelf`, polygon: [[0, n * 330], [800, n * 330], [800, n * 330 + 330], [0, n * 330 + 330]] })),
    },
  ],
  authors: [], works: books.map((id) => ({ id, title: id })),
  series: [{ id: 's', name: 'Dune', volumes: [{ number: 1, title: 'dune', work: 'dune' }, { number: 2, title: 'Dune Messiah' }] }],
  copies: books.map((id) => ({ id: `c-${id}`, work: id, status: 'on_shelf', spine: `spines/${id}` })),
  items: books.map((id, order) => ({ id: `i-${id}`, copy: `c-${id}`, kind: 'book', shelf: 'top', order, where, image: `spines/${id}` })),
  states: [], wishlist: [],
});
const extra = { prompts: { personas: {}, lens: '', reader: '', colours: {} }, history: {}, scans: [], sheets: {} };

/** What claude.ai keeps for this person. `line` is what happens to each request on its way. */
type Kept = Map<string, Record<string, unknown>>;
let kept: Kept;
let line: (what: 'get' | 'set', path: string) => Promise<void> | void;
let library: Snapshot;
let fetched: string[];
let broken: (path: string) => boolean;
const HOME = 'data/users/somebody';

/** A pack with one picture for every name. */
function packed(names: string[]) {
  const index = new TextEncoder().encode(JSON.stringify(Object.fromEntries(names.map((name, n) => [name, [n, 1, 'image/webp']]))));
  const file = new Uint8Array(4 + index.length + names.length);
  new DataView(file.buffer).setUint32(0, index.length, true);
  file.set(index, 4);
  return file;
}

const anotherPhone = () => void vi.stubGlobal('indexedDB', new IDBFactory());
const noStorage = () => void vi.stubGlobal('indexedDB', { open: () => { throw new Error('not here'); } });

const soon = (globalThis as unknown as { setImmediate: (work: (value: unknown) => void) => void }).setImmediate;

/** Time goes by, and everything that was waiting for it gets its turn. */
async function pass(seconds: number) {
  for (let n = 0; n < seconds * 4; n++) {
    await vi.advanceTimersByTimeAsync(250);
    await new Promise((done) => void soon(done));
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  anotherPhone();
  kept = new Map();
  line = () => {};
  library = published();
  fetched = [];
  broken = () => false;
  const doc = (path: string) => ({
    get: async () => {
      await line('get', path);
      return { exists: kept.has(path), data: () => structuredClone(kept.get(path)) };
    },
    set: async (data: Record<string, unknown>) => {
      await line('set', path);
      expect(JSON.stringify(data).length).toBeLessThan(260_000);
      kept.set(path, structuredClone(data));
    },
  });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { claude: { use: async (what: string) => ({ db: { doc }, user: { id: async () => 'somebody' } })[what] ?? null } }));
  vi.stubGlobal('fetch', async (path: string) => {
    fetched.push(path);
    if (broken(path)) throw new TypeError('Failed to fetch');
    if (path === './data/library.json') return Response.json(library);
    if (path === './data/extra.json') return Response.json(extra);
    return new Response(packed(path === './data/spines.bin' ? books.map((id) => `spines/${id}`) : []));
  });
});
afterEach(() => void vi.useRealTimers());

/** Open the preview. Several can be open at the same time: tabs, or with another phone in between. */
async function open() {
  vi.resetModules();
  const [{ handle }, packs, { save }, toasts] = await Promise.all([import('./server'), import('./packs'), import('./changes'), import('../components/Toasts')]);
  const said = vi.spyOn(toasts, 'toast');
  void handle('/api/snapshot'); // the first thing the app asks
  const get = async <T>(path: string) => (await (await handle(path)).json()) as T;
  const change = async (...changes: Change[]) => {
    const ops = changes.map((c) => ({ ...c, id: crypto.randomUUID(), at: '2026-12-22T10:00:00Z' }));
    return (await handle('/api/ops', { method: 'POST', body: JSON.stringify({ ops }) })).json();
  };
  const snapshot = () => get<Snapshot>('/api/snapshot');
  return { handle, get, change, snapshot, save, packs, said, wishes: async () => (await snapshot()).wishlist.map((w) => w.title).sort() };
}
const wish = (title: string): Change => ({ kind: 'wish', title });
const old = (changes: Partial<Changes>, saved = '2026-12-21T10:00:00.000Z') => JSON.stringify({ saved, lists: {}, scans: [], log: [], ...changes });

describe('a line that fails', () => {
  it('is never taken for an account with nothing in it', async () => {
    const before = await open();
    await before.change(wish('Persuasion'));
    await pass(5);
    anotherPhone();
    const there = structuredClone(kept);
    line = () => Promise.reject(new Error('unavailable'));
    const page = await open();
    await page.change(wish('Mort'));
    await pass(60);
    expect(kept).toEqual(there);
    line = () => {};
    await pass(31);
    expect(await page.wishes()).toEqual(['Mort', 'Persuasion']);
    anotherPhone();
    const later = await open();
    await pass(2);
    expect(await later.wishes()).toEqual(['Mort', 'Persuasion']);
  });

  it('is tried again after 2, 5, 15 and 30 seconds, and as soon as the phone is back online', async () => {
    let tries = 0;
    line = (_what, path) => (path.endsWith('/kept') && tries++, Promise.reject(new Error('unavailable')));
    await open().then((page) => page.snapshot());
    await pass(1);
    const seen = [tries];
    for (const seconds of [2, 5, 15, 30, 30]) seen.push((await pass(seconds), tries));
    expect(seen).toEqual([1, 2, 3, 4, 5, 6]);
    window.dispatchEvent(new Event('online'));
    await pass(1);
    expect(tries).toBe(7);
  });

  it('may take more than twenty seconds to answer', async () => {
    kept.set(`${HOME}/changes`, { text: old({ lists: { wishlist: { w: { id: 'w', title: 'Persuasion' } } } }), parts: 1, saved: '1' });
    line = (what) => (what === 'get' ? new Promise((done) => setTimeout(done, 25_000)) : undefined);
    const page = await open();
    await page.change(wish('Mort'));
    await pass(24);
    expect(kept.size).toBe(1);
    await pass(120);
    expect(await page.wishes()).toEqual(['Mort', 'Persuasion']);
  });

  it('is said once, in calm words, when this phone keeps nothing either', async () => {
    noStorage();
    line = () => Promise.reject(new Error('unavailable'));
    const page = await open();
    await page.change(wish('Mort'));
    await pass(120);
    expect(page.said).toHaveBeenCalledOnce();
    expect(page.said.mock.calls[0][0]).toContain('I’ll keep trying');
  });

  it('is no reason for words when this phone keeps it', async () => {
    line = () => Promise.reject(new Error('unavailable'));
    const page = await open();
    await page.change(wish('Mort'));
    await pass(60);
    expect(page.said).not.toHaveBeenCalled();
    expect(await (await open()).wishes()).toEqual(['Mort']);
  });
});

describe('more than one at a time', () => {
  it('two tabs both keep everything', async () => {
    const [one, two] = [await open(), await open()];
    await Promise.all([one.snapshot(), two.snapshot()]);
    await pass(2);
    await one.change(wish('Mort'), { kind: 'lend', copy: 'c-dune', to: 'a friend' });
    await two.change(wish('Persuasion'), { kind: 'reading', work: 'dune', rating: 5 });
    await pass(12);
    for (const page of [one, two]) {
      await page.save();
      await pass(1);
      expect(await page.wishes()).toEqual(['Mort', 'Persuasion']);
      expect((await page.snapshot()).copies[0].status).toBe('lent');
      expect((await page.snapshot()).states).toMatchObject([{ rating: 5 }]);
    }
  });

  it('two phones each change something else about one book', async () => {
    const one = await open();
    await one.snapshot();
    anotherPhone();
    const two = await open();
    await two.snapshot();
    await pass(1);
    await one.change({ kind: 'lend', copy: 'c-emma', to: 'a friend' });
    await pass(1);
    await two.change({ kind: 'copy_notes', copy: 'c-emma', notes: 'From the market' });
    await pass(5);
    expect((await two.snapshot()).copies.find((c) => c.id === 'c-emma')).toMatchObject({ status: 'lent', notes: 'From the market' });
  });

  it('what one takes back stays gone, also when the other phone still had it', async () => {
    const one = await open();
    await one.change(wish('Mort'), wish('Persuasion'));
    await pass(5);
    const first = indexedDB;
    anotherPhone();
    const two = await open();
    await two.snapshot();
    await pass(2);
    const { wishlist } = await two.snapshot();
    await two.change({ kind: 'unwish', wish: wishlist.find((w) => w.title === 'Mort')!.id });
    await pass(5);
    vi.stubGlobal('indexedDB', first);
    const again = await open();
    await again.snapshot();
    await pass(2);
    expect(await again.wishes()).toEqual(['Persuasion']);
  });

  it('a tab that closes too early takes nothing of the other with it', async () => {
    const [one, two] = [await open(), await open()];
    await Promise.all([one.snapshot(), two.snapshot()]);
    await pass(2);
    await one.change(wish('Mort'));
    await pass(2);
    line = () => new Promise(() => {}); // the second never gets through any more
    await two.change(wish('Persuasion'));
    await pass(2);
    line = () => {};
    const later = await open();
    await later.snapshot();
    await pass(2);
    expect(await later.wishes()).toEqual(['Mort', 'Persuasion']);
  });
});

describe('a bad day', () => {
  // Three at once, on a line that is slow and fails one time in five, with more than one document can hold.
  it.each([3, 17, 34, 51, 56, 77])('ends with everybody’s changes (%i)', async (seed) => {
    let n = seed * 7919;
    const chance = () => (n = (n * 48271) % 2147483647) / 2147483647;
    const pages = [];
    for (let i = 0; i < 3; i++) {
      anotherPhone();
      pages.push(await open());
    }
    line = async () => {
      await new Promise((done) => setTimeout(done, chance() * 1500));
      if (chance() < 0.2) throw new Error('unavailable');
    };
    const all: string[] = [];
    for (let i = 0; i < 12; i++) {
      all.push(`Wish ${i}`);
      await pages[Math.floor(chance() * 3)].change({ kind: 'wish', title: `Wish ${i}`, note: `${i}`.repeat(i % 2 ? 15_000 : 10) });
      await pass(chance() * 3);
    }
    await pass(40);
    line = () => {};
    await pass(40);
    anotherPhone();
    const later = await open();
    await pass(3);
    expect(await later.wishes()).toEqual(all.sort());
  }, 60_000);
});

describe('a save that breaks off', () => {
  const long = (n: number) => ({ kind: 'reading', work: books[n % 3], notes: `${n} `.repeat(90_000) }) as unknown as Change;

  it('leaves the one before as it was, wherever it stops', async () => {
    for (let stop = 0; stop < 6; stop++) {
      kept = new Map();
      line = () => {};
      anotherPhone();
      const page = await open();
      await page.change(long(1), wish('Persuasion'));
      await pass(5);
      let writes = 0;
      line = (what) => (what === 'set' && writes++ >= stop ? new Promise(() => {}) : undefined);
      await page.change(long(2), wish('Mort'));
      await pass(5);
      line = () => {};
      anotherPhone();
      const later = await open();
      await later.snapshot();
      await pass(3);
      expect(await later.wishes(), `after ${stop} writes`).toContain('Persuasion');
      expect((await later.snapshot()).states.length, `after ${stop} writes`).toBeGreaterThan(0);
    }
  });

  it('is made good again from the pieces, when there is nothing else left', async () => {
    const page = await open();
    await page.change(long(1), wish('Persuasion'));
    await pass(5);
    await page.change(wish('Mort'));
    await pass(5);
    for (const [path, value] of kept) if (/kept-\w-1$/.test(path)) kept.set(path, { ...value, id: 'from somebody who broke off' });
    anotherPhone();
    const later = await open();
    await pass(30);
    expect(await later.wishes()).toEqual(['Mort', 'Persuasion']);
    anotherPhone();
    const next = await open();
    await pass(3);
    expect(await next.wishes()).toEqual(['Mort', 'Persuasion']);
  });

  it('is tried again without another change', async () => {
    const page = await open();
    await page.snapshot();
    await pass(1);
    line = (what) => (what === 'set' ? Promise.reject(new Error('rate limited')) : undefined);
    await page.change(wish('Mort'));
    await pass(2);
    expect(kept.size).toBe(0);
    line = () => {};
    await pass(6);
    expect(JSON.stringify([...kept.values()])).toContain('Mort');
  });

  it('does not wait when the page is put away', async () => {
    const page = await open();
    await page.snapshot();
    await pass(1);
    await page.change(wish('Mort'));
    window.dispatchEvent(new Event('visibilitychange'));
    await pass(0.25);
    expect(JSON.stringify([...kept.values()])).toContain('Mort');
  });
});

describe('what the first preview kept', () => {
  const many = Object.fromEntries(Array.from({ length: 3000 }, (_, n) => [`0a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`, n]));
  const lists = (word: string): Changes['lists'] => ({ wishlist: Object.fromEntries(Object.entries(many).map(([id, n]) => [id, { id, title: `${word} "${n}" {`, authors: ['Somebody'], by: 'me', added: '2026-12-20' }])) });
  /** As it was written then: from the last part to the first. */
  function write(text: string, saved: string, stop = 0) {
    const parts = text.match(/[^]{1,180000}/g)!;
    for (let n = parts.length - 1; n >= stop; n--) kept.set(`${HOME}/changes${n ? `-${n}` : ''}`, { text: parts[n], parts: parts.length, saved });
    return parts.length;
  }

  it('comes along whole, and stays where it was', async () => {
    write(old({ lists: lists('Wish') }), '2026-12-21T10:00:00.000Z');
    const page = await open();
    await page.snapshot();
    await pass(5);
    expect(await page.wishes()).toHaveLength(3000);
    expect(kept.get(`${HOME}/kept`)).toMatchObject({ old: '2026-12-21T10:00:00.000Z' });
    expect(kept.has(`${HOME}/changes-1`)).toBe(true);
  });

  it('comes along as far as it can be read when two saves are mixed', async () => {
    write(old({ lists: lists('Before') }), '2026-12-21T10:00:00.000Z');
    write(old({ lists: lists('After') }), '2026-12-21T11:00:00.000Z', 1);
    const page = await open();
    await page.snapshot();
    await pass(5);
    const wishes = await page.wishes();
    expect(wishes.length).toBeGreaterThan(2990); // only what the cut went through can be missing
    expect(wishes.some((w) => w.startsWith('Before'))).toBe(true);
    expect(wishes.some((w) => w.startsWith('After'))).toBe(true);
  });

  it('is put under what was changed since', async () => {
    write(old({ lists: { wishlist: { w: { id: 'w', title: 'Persuasion' } }, copies: { 'c-dune': { id: 'c-dune', work: 'dune', status: 'lent' } } } }), '1');
    const page = await open();
    await page.change({ kind: 'put_back', copy: 'c-dune' }, wish('Mort'));
    await pass(5);
    expect(await page.wishes()).toEqual(['Mort', 'Persuasion']);
    const again = await open();
    await again.snapshot();
    await pass(5);
    expect(await again.wishes()).toEqual(['Mort', 'Persuasion']);
  });

  it('is not brought back after starting again', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    write(old({ lists: lists('Wish') }), '1');
    const page = await open();
    await page.snapshot();
    await pass(5);
    void page.handle('/api/leave', { method: 'POST' }); // the page loads again, so nobody gets an answer
    await pass(6);
    expect(reload).toHaveBeenCalledOnce();
    anotherPhone();
    const later = await open();
    await later.snapshot();
    await pass(3);
    expect(await later.wishes()).toEqual([]);
    expect(JSON.stringify([...kept.values()])).not.toContain('Wish');
  });
});

describe('starting again', () => {
  it('says so when the account can’t be reached, and keeps everything', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const page = await open();
    await page.change(wish('Mort'));
    await pass(5);
    line = () => Promise.reject(new Error('unavailable'));
    const answer = await page.handle('/api/leave', { method: 'POST' });
    expect(answer.ok).toBe(false);
    expect(((await answer.json()) as { detail: string }).detail).toContain('nothing has been erased');
    expect(reload).not.toHaveBeenCalled();
    line = () => {};
    await pass(5);
    expect(await (await open()).wishes()).toEqual(['Mort']);
  });
});

describe('pictures', () => {
  it('a picture that got lost gives way to the one the book had at home', async () => {
    const lists: Changes['lists'] = { items: { 'i-dune': { image: 'preview/gone' }, 'new': { id: 'new', copy: 'c-new', kind: 'book', shelf: 'top', order: 9, where, image: 'preview/gone-too' } }, copies: { 'c-dune': { spine: 'preview/gone' }, 'c-new': { id: 'c-new', work: 'emma', status: 'on_shelf' } } };
    kept.set(`${HOME}/changes`, { text: old({ lists }), parts: 1, saved: '1' });
    const page = await open();
    await page.snapshot();
    await pass(5);
    const { items, copies } = await page.snapshot();
    expect(items.find((i) => i.id === 'i-dune')!.image).toBe('spines/dune');
    expect(copies.find((c) => c.id === 'c-dune')!.spine).toBe('spines/dune');
    expect(items.find((i) => i.id === 'new')).toBeDefined();
    expect(items.find((i) => i.id === 'new')!.image).toBeUndefined();
  });

  it('go with the account in few documents, small, and are there on another phone', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 300, height: 3000, close: () => {} }));
    const sizes: number[] = [];
    vi.stubGlobal('OffscreenCanvas', class {
      constructor(width: number, height: number) { sizes.push(width, height); }
      getContext = () => ({ drawImage: () => {} });
      convertToBlob = async () => new Blob([new Uint8Array(6000)], { type: 'image/webp' });
    });
    const images = Array.from({ length: 60 }, (_, n) => `preview/${n}`);
    kept.set(`${HOME}/changes`, {
      text: old({ lists: { copies: Object.fromEntries(images.map((spine, n) => [`c${n}`, { id: `c${n}`, work: 'emma', status: 'on_shelf', spine }])) } }), parts: 1, saved: '1',
    });
    const page = await open();
    for (const name of images) page.packs.keepPicture(name, new Blob(['large']));
    await page.snapshot();
    await pass(20);
    expect(Math.max(...sizes)).toBe(320);
    const docs = [...kept.keys()].filter((path) => path.includes('/pictures-'));
    expect(docs.length).toBeLessThan(5);
    for (const path of docs) expect((kept.get(path)!.text as string).length).toBeLessThanOrEqual(180_000);
    anotherPhone();
    const later = await open();
    await later.snapshot();
    await pass(5);
    expect((await later.snapshot()).copies.filter((c) => c.spine?.startsWith('preview/'))).toHaveLength(60);
  });
});

describe('getting going', () => {
  it('tries a failed download again, and does not wait for the pictures', async () => {
    broken = (path) => path.endsWith('.bin') || fetched.length < 4;
    const page = await open();
    const asked = page.snapshot();
    await pass(8);
    const first = await asked;
    expect(first.works).toHaveLength(3);
    expect(first.items[0].image).toBeUndefined();
    broken = () => false;
    await pass(31);
    expect((await page.snapshot()).items[0].image).toBe('spines/dune');
  });
});

describe('what is ours', () => {
  const volume = async (page: Awaited<ReturnType<typeof open>>) => (await page.snapshot()).series[0].volumes[1];

  it('is not a volume that is only wished for', async () => {
    const page = await open();
    await page.change({ kind: 'wish', title: 'Dune Messiah', series: 'Dune', book: { title: 'Dune Messiah', authors: ['Frank Herbert'], series: 'Dune', volume: 2 } });
    expect((await volume(page)).work).toBeUndefined();
    await page.change({ kind: 'add_book', book: { title: 'Dune Messiah', authors: [] }, shelf: 'low' });
    expect((await volume(page)).work).toBeDefined();
    expect(await page.wishes()).toEqual([]);
  });

  it('is again what was removed and put back', async () => {
    const page = await open();
    await page.change({ kind: 'remove', copy: 'c-dune' });
    expect((await page.snapshot()).series[0].volumes[0].work).toBeUndefined();
    await page.change({ kind: 'restore', copy: 'c-dune' });
    expect((await page.snapshot()).series[0].volumes[0].work).toBe('dune');
  });
});

describe('merge', () => {
  const of = (wishlist: Record<string, unknown>): Changes => ({ saved: '1', lists: { wishlist }, scans: [], log: [] });
  it('puts only what changed here on top of what is there', () => {
    const all = merge(of({ a: { id: 'a', note: 'x' }, b: { id: 'b' } }), of({ a: { id: 'a', note: 'y' }, c: { id: 'c' } }), of({ a: { id: 'a', note: 'x', title: 'T' }, b: { id: 'b' }, d: { id: 'd' } }));
    expect(all.lists.wishlist).toEqual({ a: { id: 'a', note: 'y', title: 'T' }, c: { id: 'c' }, d: { id: 'd' } });
  });
});
