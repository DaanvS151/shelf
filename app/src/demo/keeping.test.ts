/** Nothing somebody changed in the preview gets lost: not by a bad line, another phone, or a page that closes halfway. */
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Change, Item, Snapshot } from '../data/types';
import { merge, type Changes } from './changes';
import { apart } from './unsent';

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
}));

let taken = 0; // no two photos are the same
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
/** For these the first answer comes from the cache: there would be nothing. */
let cached: (path: string) => boolean;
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
/** A phone that keeps the small things only. */
function smallStorage() {
  const all = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v), removeItem: (k: string) => void all.delete(k), key: (n: number) => [...all.keys()][n] ?? null, get length() { return all.size; } });
  return all;
}
const noStorage = () => void vi.stubGlobal('indexedDB', { open: () => { throw new Error('not here'); } });

const soon = (globalThis as unknown as { setImmediate: (work: (value: unknown) => void) => void }).setImmediate;

/** Time goes by, and everything that was waiting for it gets its turn. */
async function pass(seconds: number) {
  for (let n = 0; n < seconds * 4; n++) {
    await vi.advanceTimersByTimeAsync(250);
    await new Promise((done) => void soon(done));
  }
}

/** Time goes by until this is over. */
async function until<T>(work: Promise<T>): Promise<T> {
  let over = false;
  void work.finally(() => (over = true));
  while (!over) await pass(0.25);
  return work;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  anotherPhone();
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  kept = new Map();
  line = () => {};
  cached = () => false;
  library = published();
  fetched = [];
  broken = () => false;
  const held = new Map<string, string>();
  const doc = (path: string) => ({
    acquire: async ({ holder, ttlMs }: { holder: string; ttlMs: number }) => {
      const before = held.get(path);
      if (before && before !== holder) return { acquired: false };
      held.set(path, holder);
      setTimeout(() => held.delete(path), ttlMs);
      return { acquired: true };
    },
    get: async () => {
      await line('get', path);
      if (cached(path)) return { exists: false, data: () => undefined, metadata: { fromCache: true } };
      return { exists: kept.has(path), data: () => structuredClone(kept.get(path)), metadata: { fromCache: false } };
    },
    set: async (data: Record<string, unknown>) => {
      await line('set', path);
      expect(JSON.stringify(data).length).toBeLessThan(260_000);
      kept.set(path, structuredClone(data));
    },
    delete: async () => {
      await line('set', path);
      kept.delete(path);
    },
  });
  const collection = (path: string) => ({
    limit: () => ({
      get: async () => {
        await line('get', path);
        const docs = [...kept].flatMap(([name, data]) => (name.startsWith(`${path}/`) ? [{ id: name.slice(path.length + 1), data: () => structuredClone(data) }] : []));
        return cached(path) ? { docs: [], metadata: { fromCache: true } } : { docs, metadata: { fromCache: false } };
      },
    }),
  });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { claude: { use: async (what: string) => ({ db: { doc, collection }, user: { id: async () => 'somebody' } })[what] ?? null } }));
  vi.stubGlobal('fetch', async (path: string) => {
    fetched.push(path);
    if (broken(path)) throw new TypeError('Failed to fetch');
    if (path === './data/library.json') return Response.json(library);
    if (path === './data/extra.json') return Response.json(extra);
    return new Response(packed(path === './data/small.bin' ? books.map((id) => `spines/${id}`) : []));
  });
});
afterEach(() => (vi.useRealTimers(), void vi.restoreAllMocks()));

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
/** Claude reads photos here. `answer` is what it says, `size` how large a picture on a canvas becomes. */
function reads(answer: () => Promise<unknown>, size = 100) {
  const around = (window as unknown as { claude: { use: (what: string) => Promise<unknown> } }).claude;
  const { use } = around;
  around.use = async (what) => (what === 'sample' ? Object.assign(async () => ({ text: JSON.stringify(await answer()), truncated: false }), { limits: async () => ({ images: { maxCount: 1 } }) }) : use(what));
  const pixels = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const pen = { drawImage: () => {}, putImageData: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h), createImageData: pixels };
  vi.stubGlobal('document', Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => pen, toBlob: (done: (b: Blob) => void) => done(new Blob([new Uint8Array(size)])) }) }));
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1600, height: 600, close: () => {} }));
  vi.stubGlobal('OffscreenCanvas', class {
    getContext = () => ({ drawImage: () => {} });
    convertToBlob = async () => new Blob([new Uint8Array(100)], { type: 'image/webp' });
  });
}
const spine = (title: string, n: number) => ({ kind: 'book', title, text: title, authors: [`Writer of ${title}`], confidence: 0.95, box: [20 + n * 40, 120, 55 + n * 40, 987] });
type Page = Awaited<ReturnType<typeof open>>;
const post = async (page: Page, path: string, body: BodyInit = '{}') => (await page.handle(path, { method: 'POST', body })).json() as Promise<{ id: string }>;
async function photograph(page: Page, scan: string) {
  const form = new FormData();
  form.append('photo', new Blob([`photo ${++taken}`]));
  form.append('shelf', 'low');
  await post(page, `/api/scans/${scan}/photos`, form);
}
async function standing(page: Page, shelf: string) {
  const { items, copies, works } = await page.snapshot();
  return items.filter((i) => i.shelf === shelf).map((i) => works.find((w) => w.id === copies.find((c) => c.id === i.copy)?.work)?.title);
}

const wish = (title: string): Change => ({ kind: 'wish', title });
const old = (changes: Partial<Changes>, saved = '2026-12-21T10:00:00.000Z') => JSON.stringify({ saved, lists: {}, scans: [], log: [], ...changes });

describe('the first screen', () => {
  /** What the first answer shows; undefined as long as there is none. */
  async function first() {
    const page = await open();
    let seen: Snapshot | undefined;
    void page.snapshot().then((is) => (seen = is));
    return { page, seen: () => seen, wishes: () => seen?.wishlist.map((w) => w.title).sort() };
  }
  /** What comes with the library after it, once this is called. */
  function held() {
    const { fetch } = globalThis;
    let send = () => {};
    const sent = new Promise<void>((done) => (send = done));
    vi.stubGlobal('fetch', async (path: string) => (path === './data/extra.json' && (await sent), fetch(path)));
    return send;
  }
  const slow = (seconds: number) => (line = (what) => (what === 'get' ? new Promise((done) => setTimeout(done, seconds * 1000)) : undefined));
  async function afterAWish() {
    const before = await open();
    await before.change(wish('Persuasion'));
    await pass(40);
    anotherPhone();
  }

  it('waits for the library and the account, not for the rest that comes along', async () => {
    held();
    slow(1);
    const { seen } = await first();
    await pass(0.5);
    expect(seen()).toBeUndefined();
    await pass(1);
    expect(seen()?.copies).toHaveLength(3);
  });

  it('has what somebody changed on another phone from the first moment', async () => {
    await afterAWish();
    held();
    slow(0.5);
    const { wishes } = await first();
    await pass(1);
    expect(wishes()).toEqual(['Persuasion']);
  });

  it('has what a page that is gone couldn’t send any more: with the account, or on this phone', async () => {
    noStorage();
    for (const here of [false, true]) {
      kept.clear();
      if (here) smallStorage();
      line = (what) => (what === 'get' || here ? new Promise(() => {}) : undefined);
      const before = await open();
      await pass(4);
      await before.change(wish('Mort'));
      line = () => new Promise(() => {});
      expect([...kept.keys()].filter((path) => path.includes('/unsent/'))).toHaveLength(here ? 0 : 1);
      slow(0.5);
      const { wishes } = await first();
      await pass(2);
      expect(wishes()).toEqual(['Mort']);
    }
    Reflect.deleteProperty(globalThis, 'localStorage');
  });

  it('has the note that this phone kept itself, also when what it kept of everything is older', async () => {
    smallStorage();
    const before = await open();
    await before.change(wish('Persuasion'));
    await pass(3);
    const older = globalThis.indexedDB;
    const { local } = await import('../data/local');
    vi.spyOn(local, 'set').mockResolvedValue(undefined); // the page is gone before this is written
    line = () => new Promise(() => {});
    await before.change(wish('Mort'));
    vi.stubGlobal('indexedDB', older);
    slow(0.5);
    const { wishes } = await first();
    await pass(2);
    expect(wishes()).toEqual(['Mort', 'Persuasion']);
    Reflect.deleteProperty(globalThis, 'localStorage');
  });

  it('comes after three seconds, but not before the rest, when the account says nothing', async () => {
    const send = held();
    line = () => new Promise(() => {});
    const { seen } = await first();
    await pass(10);
    expect(seen()).toBeUndefined();
    send();
    await pass(0.5);
    expect(seen()?.copies).toHaveLength(3);
  });

  it('keeps what is done on it before the rest has come', async () => {
    held();
    const { page } = await first();
    await pass(1);
    await page.change({ kind: 'lend', copy: 'c-emma', to: 'Maria' }, wish('Mort'));
    expect((await page.snapshot()).wishlist).toHaveLength(1);
    await pass(3);
    expect(JSON.stringify(kept.get(`${HOME}/kept`))).toContain('Maria');
    anotherPhone();
    const { wishes } = await first();
    await pass(1);
    expect(wishes()).toEqual(['Mort']);
  });

  it('keeps the scans that nobody can go on with yet', async () => {
    const scans = { scans: [{ id: 'done', status: 'done', started: '2026-12-20T10:00:00Z', photos: 1, counts: {}, shelves: [], overview: false, lost: 0 }], open: [{ id: 'busy', status: 'open', started: '2026-12-21T10:00:00Z', overview: false, shots: [{ id: 'p', status: 'failed', error: 'Too dark', image: 'preview/p', width: 1, height: 1, placed: false }] }] } as unknown as Partial<Changes>;
    kept.set(`${HOME}/changes`, { text: old(scans), parts: 1, saved: '1' });
    const send = held();
    const { page } = await first();
    await pass(1);
    await page.change(wish('Mort'));
    await pass(3);
    for (const part of ['"done"', '"busy"', 'Mort']) expect(String(kept.get(`${HOME}/kept`)?.text)).toContain(part);
    send();
    expect((await page.get<{ id: string }[]>('/api/scans')).map(({ id }) => id)).toEqual(['busy', 'done']);
    await page.change(wish('Emma'));
    await pass(3);
    for (const part of ['"done"', '"busy"', 'Mort', 'Emma']) expect(String(kept.get(`${HOME}/kept`)?.text)).toContain(part);
  });

  it('knows what was sent just after it asked', async () => {
    await afterAWish();
    noStorage();
    let late = true;
    line = (what, path) => (what === 'set' && path.includes('/unsent/') && late ? new Promise((done) => setTimeout(done, 700)) : what === 'set' ? new Promise(() => {}) : undefined);
    const before = await open();
    await before.snapshot();
    await before.change(wish('Mort'));
    late = false;
    const { fetch } = globalThis;
    vi.stubGlobal('fetch', async (path: string) => (await new Promise((done) => setTimeout(done, 1500)), fetch(path))); // the library takes longer than the note
    const { page } = await first();
    await pass(6);
    expect(await page.wishes()).toEqual(['Mort', 'Persuasion']);
  });
});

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

  it('nor is an old answer, that says there is nothing', async () => {
    const before = await open();
    await before.change(wish('Persuasion'), { kind: 'lend', copy: 'c-emma', to: 'a friend' });
    await pass(40); // so long that the first phone doesn't look any more
    anotherPhone();
    let old = 5;
    cached = () => old-- > 0;
    const page = await open();
    await until(page.change(wish('Mort')));
    await pass(30);
    anotherPhone();
    const later = await open();
    await later.snapshot();
    await pass(2);
    expect(await later.wishes()).toEqual(['Mort', 'Persuasion']);
    expect((await later.snapshot()).copies.find((c) => c.id === 'c-emma')!.status).toBe('lent');
  });

  it('is tried again after 2, 5, 15 and 30 seconds, and as soon as the phone is back online', async () => {
    let tries = 0;
    line = (_what, path) => (path.endsWith('/kept') && tries++, Promise.reject(new Error('unavailable')));
    await open().then((page) => page.snapshot());
    await pass(1);
    const seen = [tries];
    for (const seconds of [2, 5, 15, 30, 30]) seen.push((await pass(seconds), tries));
    expect(seen).toEqual([2, 3, 4, 5, 6, 7]); // the very first is asked while the library is on its way
    window.dispatchEvent(new Event('online'));
    await pass(1);
    expect(tries).toBe(8);
  });

  it('may take more than twenty seconds to answer', async () => {
    kept.set(`${HOME}/changes`, { text: old({ lists: { wishlist: { w: { id: 'w', title: 'Persuasion' } } } }), parts: 1, saved: '1' });
    line = (what) => (what === 'get' ? new Promise((done) => setTimeout(done, 25_000)) : undefined);
    const page = await open();
    await until(page.change(wish('Mort')));
    await pass(20);
    expect(kept.has(`${HOME}/kept`)).toBe(false);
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

  it('two tabs that send the same change do it once', async () => {
    const [one, two] = [await open(), await open()];
    await Promise.all([one.snapshot(), two.snapshot()]);
    await pass(2);
    const body = JSON.stringify({ ops: [{ kind: 'add_book', book: { title: 'Mort', authors: ['Terry Pratchett'], series: 'Discworld', volume: 4 }, shelf: 'low', id: crypto.randomUUID(), at: '2026-12-22T10:00:00Z' }] });
    for (const page of [one, one, two]) expect(await post(page, '/api/ops', body)).toMatchObject({ results: [{ ok: true }] });
    await pass(12);
    for (const page of [one, two]) (page.save(), await pass(1));
    for (const page of [one, two, await open()]) {
      const { copies, works, authors, series } = await page.snapshot();
      expect([copies, works, authors, series].map((list) => list.length)).toEqual([4, 4, 1, 2]);
      expect(await standing(page, 'low')).toEqual(['Mort']);
    }
  });

  it('a scan that is open on both is finished once', async () => {
    reads(async () => (await new Promise((done) => setTimeout(done, 40_000)), { items: ['Mort', 'Piranesi', 'Solaris'].map(spine) }));
    const phone = await open();
    await phone.snapshot();
    await pass(2);
    const { id } = await post(phone, '/api/scans');
    await photograph(phone, id);
    await post(phone, `/api/scans/${id}/finish`);
    await pass(3);
    anotherPhone();
    const laptop = await open();
    await laptop.snapshot();
    await pass(120);
    for (const page of [phone, laptop]) (page.save(), await pass(2));
    anotherPhone();
    const later = await open();
    await later.snapshot();
    await pass(3);
    for (const page of [phone, laptop, later]) {
      expect(await standing(page, 'low')).toEqual(['Mort', 'Piranesi', 'Solaris']);
      expect(await page.get('/api/scans')).toMatchObject([{ id, status: 'done' }]);
    }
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
      await until(pages[Math.floor(chance() * 3)].change({ kind: 'wish', title: `Wish ${i}`, note: `${i}`.repeat(i % 2 ? 15_000 : 10) }));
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

describe('a scan', () => {
  it('can be undone after a reload, and on another phone', async () => {
    reads(async () => ({ items: ['Mort', 'Piranesi'].map(spine) }));
    for (const other of [false, true]) {
      kept.clear();
      anotherPhone();
      const page = await open();
      const { id } = await post(page, '/api/scans');
      await photograph(page, id);
      await post(page, `/api/scans/${id}/finish`);
      await pass(6);
      expect(await standing(page, 'low')).toEqual(['Mort', 'Piranesi']);
      await page.change({ kind: 'lend', copy: 'c-emma', to: 'a friend' });
      await pass(6);
      if (other) anotherPhone();
      const later = await open();
      await later.snapshot();
      await pass(3);
      expect(await later.get(`/api/scans/${id}`)).toMatchObject({ undoable: true });
      expect((await later.handle(`/api/scans/${id}/undo`, { method: 'POST' })).status).toBe(200);
      expect(await standing(later, 'low')).toEqual([]);
      expect((await later.snapshot()).copies.map((c) => c.status)).toEqual(['on_shelf', 'lent', 'on_shelf']);
      await pass(6);
      expect([...kept.keys()].filter((path) => path.includes('undo-'))).toEqual([]);
    }
  });

  it('with many photos waiting doesn’t send them again and again', async () => {
    const PHOTO = 95_000;
    reads(() => new Promise(() => {}), PHOTO);
    const page = await open();
    const { id } = await post(page, '/api/scans');
    for (let n = 0; n < 10; n++) (await photograph(page, id), await pass(3));
    await pass(40);
    let [up, down] = [0, 0];
    line = (what, path) => void (what === 'get' ? (down += JSON.stringify(kept.get(path) ?? '').length) : up++);
    await page.change(wish('Mort'));
    await pass(40);
    expect(up).toBeLessThan(4);
    expect(down).toBeLessThan(PHOTO);
    expect([...kept.keys()].filter((path) => path.includes('photo-'))).toHaveLength(10);
    // They are still there on another phone, and go when the scan needs them no more.
    anotherPhone();
    const other = await open();
    await other.snapshot();
    await pass(3);
    const { captures } = await other.get<{ captures: { id: string; status: string }[] }>(`/api/scans/${id}`);
    expect(captures.map((c) => c.status).sort()).toEqual([...Array<string>(8).fill('queued'), 'reading', 'reading']);
    await page.handle(`/api/scans/${id}/photos/${captures[0].id}`, { method: 'DELETE' });
    await pass(5);
    expect([...kept.keys()].filter((path) => path.includes('photo-'))).toHaveLength(9);
  });

  it('that an earlier version kept goes on, with its photos', async () => {
    reads(async () => ({ items: [spine('Mort', 0)] }));
    const shot = { id: 'shot', status: 'queued', width: 1600, height: 600, image: 'preview/lost', placed: true, shelf: 'low', unit: 'u', photo: btoa('photo') };
    const open_ = [{ id: 'scan', status: 'processing', started: new Date().toISOString(), overview: false, shots: [shot] }];
    kept.set(`${HOME}/kept`, { id: 'x', saved: '1', past: [], text: old({ open: open_ as unknown as Changes['open'] }) });
    const page = await open();
    await page.snapshot();
    await pass(12);
    expect(await standing(page, 'low')).toEqual(['Mort']);
  });
});

describe('a newer library', () => {
  const mort = (): Change => ({ kind: 'add_book', book: { title: 'Mort', authors: ['Terry Pratchett'], series: 'Discworld', volume: 4 }, shelf: 'low' });
  /** Published again, after Mort was scanned at home as well. */
  function published2() {
    library = { ...published(), generated: '2026-12-24T10:00:00Z' };
    library.authors.push({ id: 'tp', name: 'Terry Pratchett' });
    library.works.push({ id: 'mort', title: 'Mort', authors: ['tp'] });
    library.series.push({ id: 'dw', name: 'Discworld', volumes: [{ number: 3, title: 'Equal Rites' }, { number: 4, title: 'Mort', work: 'mort' }] });
    library.copies.push({ id: 'c-mort', work: 'mort', status: 'on_shelf', added: '2026-12-23' });
    library.items.push({ ...library.items[0], id: 'i-mort', copy: 'c-mort', shelf: 'low', order: 0 });
  }

  it('has a book once that was added in both, with what was done to it since', async () => {
    const page = await open();
    await page.change(mort());
    const [copy] = (await page.snapshot()).copies.slice(-1);
    await page.change({ kind: 'lend', copy: copy.id, to: 'a friend' }, { kind: 'copy_notes', copy: copy.id, notes: 'From the market' }, { kind: 'reading', work: copy.work, rating: 5 });
    await pass(5);
    published2();
    for (const again of [false, true]) {
      if (again) anotherPhone();
      const later = await open();
      await later.snapshot();
      await pass(5);
      const { copies, works, authors, series, states } = await later.snapshot();
      expect([copies, works, authors, series].map((list) => list.length)).toEqual([4, 4, 1, 2]);
      expect(await standing(later, 'low')).toEqual(['Mort']);
      expect(copies.at(-1)).toMatchObject({ id: 'c-mort', status: 'lent', loan: { to: 'a friend' }, notes: 'From the market' });
      expect(states).toMatchObject([{ work: 'mort', rating: 5 }]);
      expect(series[1].volumes.map((v) => v.work)).toEqual([undefined, 'mort']);
      expect(await later.get('/api/history/c-mort')).toHaveLength(2);
    }
  });

  it('nor twice when that was the last thing a page did, and only its note arrived', async () => {
    noStorage();
    const page = await open();
    await page.snapshot();
    await pass(2);
    line = (what, path) => (path.includes('/unsent/') && what === 'set' ? undefined : new Promise(() => {}));
    await page.change(mort());
    await new Promise((done) => void soon(done));
    vi.clearAllTimers();
    line = () => {};
    published2();
    const later = await open();
    await pass(5);
    const { copies, works } = await later.snapshot();
    expect([copies, works].map((list) => list.length)).toEqual([4, 4]);
    expect(await later.get('/api/history/c-mort')).toHaveLength(1);
  });

  it('keeps a second copy that was really added here', async () => {
    published2();
    library.generated = '2026-12-01T10:00:00Z';
    library.copies.at(-1)!.added = '2026-11-01';
    const page = await open();
    await page.change(mort());
    await pass(5);
    library.generated = '2026-12-24T10:00:00Z';
    expect(await standing(await open(), 'low')).toEqual(['Mort', 'Mort']);
  });

  it('knows more volumes of a series than there were when one was added here', async () => {
    const page = await open();
    await page.change({ kind: 'add_book', book: { title: 'Children of Dune', authors: [], series: 'Dune', volume: 3 }, shelf: 'low' });
    await pass(5);
    library = { ...published(), generated: '2026-12-24T10:00:00Z' };
    library.works.push({ id: 'messiah', title: 'Dune Messiah' });
    library.copies.push({ id: 'c-messiah', work: 'messiah', status: 'on_shelf' });
    library.series[0].volumes = [{ number: 1, title: 'dune', work: 'dune' }, { number: 2, title: 'Dune Messiah', work: 'messiah' }, { number: 4, title: 'God Emperor of Dune' }];
    const later = await open();
    const [{ volumes }] = (await later.snapshot()).series;
    expect(volumes.map((v) => [v.number, Boolean(v.work)])).toEqual([[1, true], [2, true], [3, true], [4, false]]);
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
  it('leaves nothing, also not when another phone still knew it', async () => {
    vi.stubGlobal('location', { reload: () => {} });
    const one = await open();
    await one.change({ kind: 'lend', copy: 'c-emma', to: 'Secret friend' });
    await pass(5);
    const first = indexedDB;
    anotherPhone();
    const two = await open();
    await two.snapshot();
    await pass(3);
    const [{ pictures }, { local }] = await Promise.all([import('./changes'), import('../data/local')]);
    pictures.add('preview/a', new Blob(['a spine']));
    await pass(1);
    void two.handle('/api/leave', { method: 'POST' });
    await pass(8);
    expect([await local.get('pictures'), await local.get('picture:preview/a')]).toEqual([[], undefined]);
    vi.stubGlobal('indexedDB', first);
    const again = await open();
    await again.snapshot();
    await pass(5);
    expect(JSON.stringify([...kept.values()])).not.toContain('Secret friend');
    expect(await again.get('/api/history/c-emma')).toEqual([]);
  });

  it('leaves nothing of what was told to the librarians either', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const page = await open();
    await page.snapshot();
    await pass(3);
    const { keep } = await import('../lib/keep');
    for (const key of ['look', 'taste', 'noted', 'talk', 'talks']) keep.set(key, `"secret ${key}"`);
    await pass(5);
    expect(JSON.stringify([...kept.values()])).toContain('secret talks');
    void page.handle('/api/leave', { method: 'POST' });
    await pass(8);
    expect(reload).toHaveBeenCalledOnce();
    expect(JSON.stringify([...kept.values()]).match(/secret \w+/g)).toEqual(['secret look']);
  });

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

describe('a great many pictures', () => {
  /** Copies with these pictures for their spines. */
  const spines = (names: string[]): Changes['lists'] => ({ copies: Object.fromEntries(names.map((spine, n) => [`c${n}`, { id: `c${n}`, work: 'emma', status: 'on_shelf', spine }])) });
  beforeEach(() => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 300, height: 3000, close: () => {} }));
    vi.stubGlobal('OffscreenCanvas', class {
      getContext = () => ({ drawImage: () => {} });
      convertToBlob = async () => new Blob([new Uint8Array(4500)], { type: 'image/webp' });
    });
  });

  it('all go with the account, for the whole library', async () => {
    const names = Array.from({ length: 860 }, (_, n) => `preview/${n}`);
    kept.set(`${HOME}/changes`, { text: old({ lists: spines(names) }), parts: 1, saved: '1' });
    const page = await open();
    for (const name of names) page.packs.keepPicture(name, new Blob(['large']));
    await page.snapshot();
    await pass(60);
    anotherPhone();
    const later = await open();
    await later.snapshot();
    await pass(5);
    expect((await later.snapshot()).copies.filter((c) => c.spine?.startsWith('preview/'))).toHaveLength(860);
  });

  it('are swept from this phone when nothing shows them any more', async () => {
    kept.set(`${HOME}/changes`, { text: old({ lists: spines(['preview/used']) }), parts: 1, saved: '1' });
    vi.resetModules();
    const { local } = await import('../data/local');
    await local.set('pictures', ['preview/used', 'preview/old']);
    for (const name of ['used', 'old']) await local.set(`picture:preview/${name}`, new Blob([name]));
    await open().then((page) => page.snapshot());
    await pass(10);
    expect(await local.get('picture:preview/old')).toBeDefined();
    await pass(300);
    expect([await local.get('pictures'), await local.get('picture:preview/old')]).toEqual([['preview/used'], undefined]);
    expect(await local.get('picture:preview/used')).toBeDefined();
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

describe('the name of whoever opens it', () => {
  const called = async (page: Page) => (await page.snapshot()).people.map((p) => p.name);
  it('is nobody’s until they say so, and is there the next time', async () => {
    const page = await open();
    expect(await called(page)).toEqual(['']);
    await page.change({ kind: 'my_name', name: 'Reader' }); // also when it is the name it was published with
    await pass(2);
    expect(await called(await open())).toEqual(['Reader']);
  });
});

describe('a page that is gone directly after a change', () => {
  /** What it had sent by then arrives, and nothing comes after it. */
  async function gone() {
    await new Promise((done) => void soon(done));
    vi.clearAllTimers();
    line = () => {};
  }
  const notes = () => [...kept.keys()].filter((path) => path.includes('/unsent/'));
  const lentTo = async (page: Page, copy = 'c-emma') => (await page.snapshot()).copies.find((c) => c.id === copy)?.loan?.to;
  beforeEach(noStorage);
  afterEach(() => void Reflect.deleteProperty(globalThis, 'localStorage'));

  it('had sent it already, also before the account had answered', async () => {
    const first = await open();
    line = (what) => (what === 'get' ? new Promise(() => {}) : undefined); // it never gets to a save
    await until(first.change(wish('Mort')));
    await gone();
    expect(kept.has(`${HOME}/kept`)).toBe(false);
    const next = await open();
    await pass(3);
    expect(await next.wishes()).toEqual(['Mort']);
    expect(JSON.stringify(kept.get(`${HOME}/kept`))).toContain('Mort');
    // Once it is among the rest it isn't needed any more, and what is taken back since doesn't come again.
    const { id } = (await next.snapshot()).wishlist[0];
    await next.change({ kind: 'unwish', wish: id });
    await pass(3);
    await open();
    await pass(3);
    expect(notes()).toEqual([]);
    const last = await open();
    await pass(3);
    expect(await last.wishes()).toEqual([]);
  });

  it('had its last changes sent as it went', async () => {
    const page = await open();
    await page.snapshot();
    await pass(1);
    line = (what, path) => (what === 'get' || path.endsWith('/kept') ? new Promise(() => {}) : new Promise((done) => setTimeout(done, 5000)));
    for (const title of ['Mort', 'Sourcery', 'Pyramids']) await page.change(wish(title));
    const sent: string[] = [];
    line = (_, path) => void sent.push(path);
    window.dispatchEvent(new Event('pagehide'));
    await gone();
    expect(sent[0]).toContain('/unsent/');
    const next = await open();
    await pass(3);
    expect(await next.wishes()).toEqual(['Mort', 'Pyramids', 'Sourcery']);
  });

  it('kept it on a phone with only a little storage, when nothing could be sent', async () => {
    const all = smallStorage();
    const page = await open();
    await page.snapshot();
    await pass(2);
    line = () => Promise.reject(new Error('no line'));
    await page.change({ kind: 'lend', copy: 'c-emma', to: 'Maria' });
    await gone();
    const next = await open();
    await pass(3);
    expect(await lentTo(next)).toBe('Maria');
    expect(JSON.stringify(kept.get(`${HOME}/kept`))).toContain('Maria');
    await open();
    await pass(3);
    expect([...all.keys()].filter((key) => key.startsWith('unsent'))).toEqual([]);
  });

  it('takes nothing back that was changed elsewhere since', async () => {
    const page = await open();
    await page.snapshot();
    await pass(2);
    line = (what, path) => (path.includes('/unsent/') && what === 'set' ? undefined : new Promise(() => {}));
    await page.change({ kind: 'lend', copy: 'c-emma', to: 'Maria' }, wish('Mort'));
    await gone();
    const note = kept.get(notes()[0])!;
    kept.delete(notes()[0]);
    const other = await open(); // doesn't know of it
    await other.snapshot();
    await new Promise((done) => void soon(done));
    await pass(2);
    await other.change({ kind: 'lend', copy: 'c-emma', to: 'Jan' });
    await pass(3);
    kept.set(`${HOME}/lists/unsent/gone`, note);
    const next = await open();
    await pass(3);
    expect(await lentTo(next)).toBe('Jan');
    expect(await next.wishes()).toEqual(['Mort']);
  });

  it('keeps nobody waiting when the notes don’t come, and is taken along when they do', async () => {
    const page = await open();
    await page.change(wish('Persuasion'));
    await pass(5);
    line = (what, path) => (path.includes('/unsent/') && what === 'set' ? undefined : new Promise(() => {}));
    await page.change(wish('Mort'));
    await gone();
    let come = () => {};
    line = (what, path) => (what === 'get' && path.endsWith('/unsent') ? new Promise((done) => (come = done)) : undefined);
    const next = await open();
    await pass(3);
    expect(await next.wishes()).toEqual(['Persuasion']);
    await next.change(wish('Emma'));
    await pass(3);
    come();
    await pass(3);
    expect(await next.wishes()).toEqual(['Emma', 'Mort', 'Persuasion']);
    expect(JSON.stringify(kept.get(`${HOME}/kept`))).toContain('Mort');
  });

  it('leaves nothing when somebody starts again', async () => {
    smallStorage();
    vi.stubGlobal('location', { reload: () => {} });
    const page = await open();
    await page.snapshot();
    await pass(2);
    await page.change({ kind: 'lend', copy: 'c-emma', to: 'Secret friend' });
    await pass(3);
    void page.handle('/api/leave', { method: 'POST' });
    await pass(8);
    expect(notes()).toEqual([]);
    const next = await open();
    await pass(3);
    expect(await lentTo(next)).toBeUndefined();
  });

  it('a note does what the whole would have done, and is small', () => {
    const entry = (n: number) => ({ at: `2026-12-0${n}`, path: `${n}`, body: n });
    const before = { saved: '1', lists: { copies: { a: { status: 'lent' }, b: { status: 'out' } }, wishlist: { w: { id: 'w' } } }, scans: [], log: [entry(1), entry(2)], events: { a: [{ kind: 'lent', at: '1' }] } } as unknown as Changes;
    const mine = { saved: '3', lists: { copies: { a: { status: 'out' }, b: { status: 'out' } } }, scans: [], log: [entry(1), entry(2), entry(3)], events: { a: [{ kind: 'out', at: '3' }, { kind: 'lent', at: '1' }] } } as unknown as Changes;
    const theirs = { ...before, saved: '2', lists: { ...before.lists, copies: { ...before.lists.copies, c: { status: 'lent' } } } } as Changes;
    const note = apart(before, mine);
    expect(merge(note.before, note.mine, theirs)).toEqual(merge(before, mine, theirs));
    expect(note.mine).toMatchObject({ lists: { copies: { a: { status: 'out' } } }, log: [entry(3)] });
    expect(note.mine.lists.copies).not.toHaveProperty('b');
  });
});

describe('merge', () => {
  it('leaves what was changed on both sides as the newer one has it, and takes the rest along', () => {
    const [before, mine, theirs] = [{ a: { id: 'a', note: 'x' }, b: { id: 'b' } }, { a: { id: 'a', note: 'mine' }, c: { id: 'c' } }, { a: { id: 'a', note: 'theirs' }, b: { id: 'b', note: 'theirs' } }].map((wishlist): Changes => ({ saved: '1', lists: { wishlist }, scans: [], log: [] }));
    expect(merge(before, mine, theirs, true).lists.wishlist).toEqual({ a: { id: 'a', note: 'theirs' }, b: { id: 'b', note: 'theirs' }, c: { id: 'c' } });
  });
  const of = (wishlist: Record<string, unknown>): Changes => ({ saved: '1', lists: { wishlist }, scans: [], log: [] });
  it('puts only what changed here on top of what is there', () => {
    const all = merge(of({ a: { id: 'a', note: 'x' }, b: { id: 'b' } }), of({ a: { id: 'a', note: 'y' }, c: { id: 'c' } }), of({ a: { id: 'a', note: 'x', title: 'T' }, b: { id: 'b' }, d: { id: 'd' } }));
    expect(all.lists.wishlist).toEqual({ a: { id: 'a', note: 'y', title: 'T' }, c: { id: 'c' }, d: { id: 'd' } });
  });
});

describe('what was looked up with the lens', () => {
  const isbns = { dune: '9780441172719', emma: '9780141439587' };
  const looks = async (page: Page) => (await page.get<{ id: string; photo?: string; books: { title: string }[] }[]>('/api/looks')).map((l) => ({ ...l, titles: l.books.map((b) => b.title) }));
  async function lookUp(page: Page, book: keyof typeof isbns, wanted?: string) {
    const form = new FormData();
    form.append('isbn', isbns[book]);
    form.append('photo', new Blob([`the back of ${book}`]));
    if (wanted) form.append('wanted', wanted);
    await post(page, '/api/lens', form);
    await pass(1);
  }
  beforeEach(() => {
    for (const [book, isbn] of Object.entries(isbns)) library.copies.find((c) => c.work === book)!.isbn = isbn;
    reads(async () => ({ books: [] }));
  });

  it('is there on another phone, with its photo, and what is removed there is gone here', async () => {
    const here = await open();
    await lookUp(here, 'dune');
    await lookUp(here, 'emma');
    await lookUp(here, 'emma'); // the same question once more
    await lookUp(here, 'emma', 'emma'); // looking for our own book on a shelf
    await pass(3);
    expect((await looks(here)).map((l) => l.titles)).toEqual([['emma'], ['dune']]);

    anotherPhone();
    const there = await open();
    const [emma, dune] = await looks(there);
    expect([emma.titles, dune.titles]).toEqual([['emma'], ['dune']]);
    expect(there.packs.pictureUrl(emma.photo!)).toMatch(/^blob:/);
    expect((await (await there.handle(`/api/looks/${dune.id}/photo`)).blob()).size).toBeGreaterThan(0);
    await there.handle(`/api/looks/${dune.id}`, { method: 'DELETE' });
    expect((await looks(there)).map((l) => l.titles)).toEqual([['emma']]);
    expect((await looks(here)).map((l) => l.titles)).toEqual([['emma']]);
  });

  it('has what was typed as well, and leaves the photo of a book that is typed after it', async () => {
    const page = await open();
    const type = (title: string) => post(page, '/api/looks', JSON.stringify({ book: { title, authors: [], confidence: 1, verdict: 'new' } }));
    await type('persuasion');
    await pass(1);
    await lookUp(page, 'emma');
    await type('emma');
    const all = await looks(page);
    expect(all.map((l) => l.titles)).toEqual([['emma'], ['persuasion']]);
    expect(all.map((l) => Boolean(l.photo))).toEqual([true, false]);
  });

  it('counts the same question once, also when all of it is within one millisecond', async () => {
    vi.spyOn(Date.prototype, 'toISOString').mockReturnValue(new Date().toISOString());
    const page = await open();
    for (const book of ['dune', 'emma', 'emma'] as const) await lookUp(page, book);
    expect((await looks(page)).map((l) => l.titles)).toEqual([['emma'], ['dune']]);
  });

  it('waits on this phone for a line that fails, and an old answer deletes nothing', async () => {
    line = () => Promise.reject(new Error('unavailable'));
    const page = await open();
    await lookUp(page, 'dune');
    expect((await looks(page)).map((l) => l.titles)).toEqual([['dune']]);
    line = () => {};
    await looks(page);
    await pass(3);
    expect([...kept.keys()].filter((name) => name.includes('/lists/'))).toHaveLength(2);
    cached = (path) => path.endsWith('/looks');
    expect((await looks(page)).map((l) => l.titles)).toEqual([['dune']]);

    // One that can't be removed everywhere stays, and says so.
    line = () => Promise.reject(new Error('unavailable'));
    const [dune] = await looks(page);
    const answer = await page.handle(`/api/looks/${dune.id}`, { method: 'DELETE' });
    expect(answer.status).toBe(409);
    expect(await looks(page)).toHaveLength(1);
  });

  it('is erased with everything else', async () => {
    const page = await open();
    await lookUp(page, 'dune');
    await pass(3);
    await page.handle('/api/looks', { method: 'DELETE' });
    expect(await looks(page)).toEqual([]);
    expect([...kept.keys()].filter((name) => name.includes('/lists/'))).toEqual([]);
  });
});
