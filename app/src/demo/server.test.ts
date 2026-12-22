import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scan } from '../api';
import type { Change, Item, Snapshot } from '../data/types';

// Outside a component the hook only has to hand over what the store shows now.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
}));

const PATIENT = { timeout: 10_000 };
const where: Item['where'] = { room: 'Study', unit: 'White bookcase', shelf: 'top shelf', spot: '', label: 'A-1' };
/** The library that came along with the preview, and what else came with it. */
const published = (): Snapshot => ({
  format: 1, revision: 7, generated: '2026-12-01T10:00:00Z', library: { id: 'l', name: 'Home' }, me: 'me', people: [{ id: 'me', name: 'Reader', role: 'owner' }],
  rooms: [{ id: 'r', name: 'Study' }],
  units: [
    {
      id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 330, depth: 280,
      compartments: [{ id: 'top', label: 'A-1', name: 'top shelf', polygon: [[0, 0], [800, 0], [800, 330], [0, 330]] }],
    },
  ],
  authors: [{ id: 'fh', name: 'Frank Herbert' }],
  works: [{ id: 'dune', title: 'Dune', authors: ['fh'] }, { id: 'emma', title: 'Emma' }],
  series: [],
  copies: [{ id: 'c-dune', work: 'dune', status: 'on_shelf', isbn: '9780441172719' }, { id: 'c-emma', work: 'emma', status: 'on_shelf' }],
  items: [{ id: 'i-dune', copy: 'c-dune', kind: 'book', shelf: 'top', order: 0, where }, { id: 'i-unread', kind: 'book', shelf: 'top', order: 1, where }],
  states: [], wishlist: [],
});
const scanAtHome: Scan = { id: 'home', status: 'done', started: '2026-11-30T10:00:00Z', photos: 9, counts: { new: 2 }, shelves: ['top'], overview: false, lost: 0 };
const extra = {
  prompts: { personas: {}, lens: '', reader: '', colours: {} },
  history: { 'c-dune': [{ kind: 'placed', at: '2026-11-30T10:00:00Z' }] },
  scans: [scanAtHome],
  sheets: {},
};

let library: Snapshot;
let asked: string[];
/** Claude answers every question like this. */
const claude = (answer: unknown) =>
  lends({ sample: { json: async (question: string) => (asked.push(question), answer) } });

/** What claude.ai keeps for this person next to the page. It answers once `ready` has come. */
function account(kept: Map<string, unknown>, ready = Promise.resolve()) {
  const doc = (path: string) => ({ get: () => ready.then(() => ({ exists: kept.has(path), data: () => kept.get(path) })), set: async (data: unknown) => void kept.set(path, data) });
  lends({ db: { doc }, user: { id: async () => 'somebody' } });
}
const lends = (what: Record<string, unknown>) => vi.stubGlobal('window', Object.assign(new EventTarget(), { claude: { use: async (name: string) => what[name] ?? null } }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // IndexedDB keeps its own time
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('window', new EventTarget());
  library = published();
  asked = [];
  // The packs with pictures are left out: without them the preview has to work too.
  vi.stubGlobal('fetch', async (path: string) => (path === './data/library.json' ? Response.json(library) : path === './data/extra.json' ? Response.json(extra) : new Response('', { status: 404 })));
});
afterEach(() => void vi.useRealTimers());

/** Open the preview in a page that has just been loaded. */
async function visit() {
  vi.resetModules();
  const { handle } = await import('./server');
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await handle(path, { method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: (await response.json()) as Record<string, unknown> & { detail?: string } };
  };
  let n = 0;
  const change = async (...changes: Change[]) =>
    (await send('POST', '/api/ops', { ops: changes.map((c) => ({ ...c, id: `op${++n}`, at: '2026-12-22T10:00:00Z' })) })).body.results as { ok: boolean; error?: string }[];
  const snapshot = async () => (await send('GET', '/api/snapshot')).body as unknown as Snapshot;
  return {
    handle, send, change, snapshot,
    status: async (copy: string) => (await snapshot()).copies.find((c) => c.id === copy)?.status,
    /** Changes are written down a moment after the last one. */
    written: async () => {
      await vi.advanceTimersByTimeAsync(800);
      const { local } = await import('../data/local');
      await vi.waitFor(async () => expect(await local.get('changes')).toBeDefined(), PATIENT);
    },
  };
}
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
};

describe('the preview answers like the server at home', () => {
  it('with the library, and only again when it has changed', async () => {
    const { handle, change } = await visit();
    const first = await handle('/api/snapshot');
    const etag = first.headers.get('etag')!;
    expect(((await first.json()) as Snapshot).works).toHaveLength(2);
    const ask = () => handle('/api/snapshot', { headers: { 'If-None-Match': etag } });
    expect((await ask()).status).toBe(304);
    await change({ kind: 'take_out', copy: 'c-dune' });
    expect((await ask()).status).toBe(200);
  });

  it('about every change by itself: one that can’t be made does not stop the others', async () => {
    const { change, status } = await visit();
    const [gone, lent] = await change({ kind: 'take_out', copy: 'nobody has this' }, { kind: 'lend', copy: 'c-dune', to: 'a friend' });
    expect(gone).toMatchObject({ ok: false, error: "That book isn't in the library any more" });
    expect(lent).toMatchObject({ ok: true });
    expect(await status('c-dune')).toBe('lent');
  });

  it('with the first answer when a change is sent again, also after a reload', async () => {
    const op = { kind: 'add_book', book: { title: 'Persuasion', authors: ['Jane Austen'] }, shelf: 'top', id: '5f0c1f3e-0000-4000-8000-000000000001', at: '2026-12-22T10:00:00Z' };
    const lend = { kind: 'lend', copy: 'c-dune', to: 'a friend', id: '5f0c1f3e-0000-4000-8000-000000000002', at: '2026-12-22T10:00:00Z' };
    const first = await visit();
    const ask = async (page: typeof first) => (await page.send('POST', '/api/ops', { ops: [op, lend] })).body.results as Record<string, unknown>[];
    const [answer, lent] = await ask(first);
    expect(answer).toMatchObject({ id: op.id, ok: true, copy: expect.any(String) as string, work: expect.any(String) as string });
    await first.change({ kind: 'correct', copy: String(answer.copy), book: { title: 'Sanditon', authors: ['Jane Austen'] } });
    expect(await ask(first)).toEqual([answer, lent]);
    await first.written();
    const later = await visit();
    expect(await ask(later)).toEqual([answer, lent]);
    expect((await later.snapshot()).copies).toHaveLength(3);
  });

  it('with what happened to a book, the newest first', async () => {
    const { change, send } = await visit();
    await change({ kind: 'lend', copy: 'c-dune', to: 'a friend' });
    await change({ kind: 'put_back', copy: 'c-dune' });
    expect((await send('GET', '/api/history/c-dune')).body).toMatchObject([{ kind: 'returned', by: 'Reader' }, { kind: 'lent', note: 'a friend' }, { kind: 'placed' }]);
  });

  it('that something needs the real server', async () => {
    const { send } = await visit();
    for (const [method, path] of [['POST', '/api/links'], ['POST', '/api/tokens'], ['POST', '/api/voice/hear'], ['GET', '/api/no/such/thing']]) {
      expect(await send(method, path, {}), path).toMatchObject({ status: 409, body: { detail: expect.stringContaining('This preview has no server at home') as string } });
    }
  });

  it('with the scans made at home', async () => {
    const { send } = await visit();
    expect((await send('GET', '/api/scans')).body).toEqual([scanAtHome]);
  });
  it('with an empty scan where one was lost by a reload, before it had a photo', async () => {
    const { send } = await visit();
    const answer = send('GET', '/api/scans/lost');
    await vi.advanceTimersByTimeAsync(12_000); // the account may know it, and is asked first
    expect(await answer).toMatchObject({ status: 200, body: { id: 'lost', status: 'open', photos: 0 } });
    expect((await send('GET', '/api/scans')).body).toEqual([scanAtHome]);
  });
  it('and a photo that goes on after that reload is taken, unless its scan is over', async () => {
    const { send } = await visit();
    const photo = new FormData();
    photo.append('photo', new Blob(['no photo']));
    const answer = send('POST', '/api/scans/lost/photos', photo);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await answer).toMatchObject({ body: { detail: "That file isn't a photo I can open" } }); // so it did look
    expect(await send('POST', '/api/scans/home/photos', photo)).toMatchObject({ status: 409, body: { detail: 'That scan has been finished' } });
  });
});

describe('the next visit', () => {
  it('finds everything as it was left, on top of a newer library', async () => {
    const first = await visit();
    await first.change({ kind: 'take_out', copy: 'c-dune' }, { kind: 'wish', title: 'The Dispossessed' });
    await first.written();
    library = { ...published(), revision: 8, works: [...published().works, { id: 'mort', title: 'Mort' }], copies: [...published().copies, { id: 'c-mort', work: 'mort', status: 'on_shelf' }] };
    const later = await visit();
    expect(await later.status('c-dune')).toBe('out');
    expect(await later.status('c-mort')).toBe('on_shelf');
    expect((await later.snapshot()).wishlist.map((w) => w.title)).toEqual(['The Dispossessed']);
  });

  it('on another phone brings what was done on this one', async () => {
    const kept = new Map<string, unknown>();
    await afterAWish(kept);
    account(kept);
    const there = await visit();
    await vi.waitFor(async () => expect((await there.snapshot()).wishlist).toHaveLength(1), PATIENT);
  });

  it('keeps what was done before the account had answered', async () => {
    const kept = new Map<string, unknown>();
    await afterAWish(kept);
    let answer = () => {};
    account(kept, new Promise((done) => (answer = done)));
    const there = await visit();
    await there.change({ kind: 'lend', copy: 'c-dune', to: 'a friend' });
    answer();
    await vi.waitFor(async () => expect((await there.snapshot()).wishlist).toHaveLength(1), PATIENT);
    expect(await there.status('c-dune')).toBe('lent');
  });

  it('still knows what happened to a book', async () => {
    const first = await visit();
    await first.change({ kind: 'lend', copy: 'c-dune', to: 'a friend' });
    await first.written();
    expect((await (await visit()).send('GET', '/api/history/c-dune')).body).toMatchObject([{ kind: 'lent' }, { kind: 'placed' }]);
  });

  it('starts afresh when somebody asked for that', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const first = await visit();
    await first.change({ kind: 'take_out', copy: 'c-dune' });
    await first.written();
    void first.send('POST', '/api/leave');
    await vi.waitFor(() => expect(reload).toHaveBeenCalled(), PATIENT);
    expect(await (await visit()).status('c-dune')).toBe('on_shelf');
  });
});

/** Somebody wished for a book on one phone, the account knows it, and now they take another phone. */
async function afterAWish(kept: Map<string, unknown>) {
  account(kept);
  const here = await visit();
  await here.change({ kind: 'wish', title: 'The Dispossessed' });
  await here.written();
  await vi.waitFor(() => expect(kept.size).toBe(1), PATIENT);
  vi.stubGlobal('indexedDB', new IDBFactory());
}

describe('looking for a book', () => {
  it('gives what Claude knows of it, ready to be added', async () => {
    claude({ books: [{ title: 'Dune Messiah', authors: ['Frank Herbert'], year: 1969, series: 'Dune', volume: '2' }, { title: '' }] });
    const { send, change, snapshot } = await visit();
    const { body } = await send('GET', '/api/catalogue?title=dune%20messiah');
    expect(body).toMatchObject([{ title: 'Dune Messiah', authors: ['Frank Herbert'], year: 1969 }]);
    expect(asked[0]).toContain('Title: dune messiah.');
    await change({ kind: 'add_book', book: (body as unknown as { raw: Record<string, unknown> }[])[0].raw, shelf: 'top' });
    const data = await snapshot();
    expect(data.works.at(-1)).toMatchObject({ title: 'Dune Messiah', authors: ['fh'], year: 1969 });
    expect(data.series).toMatchObject([{ name: 'Dune', volumes: [{ number: 2 }] }]);
  });

  it('says so when Claude is not there', async () => {
    expect(await (await visit()).send('GET', '/api/catalogue?title=dune')).toMatchObject({ status: 400, body: { detail: expect.stringContaining('This part needs Claude') as string } });
  });

  it('by the barcode of our own copy asks nobody', async () => {
    claude({ books: [] });
    const { send } = await visit();
    expect((await send('POST', '/api/lens', form({ isbn: '9780441172719' }))).body).toMatchObject({ books: [{ verdict: 'have', title: 'Dune', copies: ['c-dune'] }] });
    expect(asked).toEqual([]);
    expect((await send('POST', '/api/lens', form({ isbn: '9780000000002' }))).body).toMatchObject({ books: [] });
    expect(asked).toHaveLength(1);
  });
});

describe('a spine nobody could read', () => {
  it('gets a suggestion from what the owner says, which can then be accepted', async () => {
    claude({ books: [{ title: 'Persuasion', authors: ['Jane Austen'] }, { title: 'Lady Susan', authors: ['Jane Austen'] }] });
    const { send, snapshot } = await visit();
    expect((await send('POST', '/api/items/i-unread/hint', { text: 'the last one by Austen' })).body).toMatchObject({ title: 'Persuasion' });
    expect((await snapshot()).items[1].question).toMatchObject({ candidate: { title: 'Persuasion' }, options: [{ title: 'Lady Susan' }], why: 'From what you said: "the last one by Austen"' });
    await send('POST', '/api/items/i-unread/accept', {});
    const data = await snapshot();
    expect(data.items[1]).toMatchObject({ id: 'i-unread', copy: data.copies.at(-1)!.id });
    expect(await send('POST', '/api/items/i-unread/accept', {})).toMatchObject({ status: 409, body: { detail: 'That book has already been identified' } });
  });

  it('stays as it is when even that says nothing', async () => {
    claude({ books: [] });
    const { send, snapshot } = await visit();
    expect((await send('POST', '/api/items/i-unread/hint', { text: 'a blue one' })).body).toEqual({});
    expect((await snapshot()).items).toEqual(published().items);
  });
});

describe('a new place', () => {
  it('gets the next letter, in a room that is there or a new one', async () => {
    const { send, snapshot } = await visit();
    await send('POST', '/api/units', form({ place: JSON.stringify({ name: 'Oak bookcase', room: 'Hall', rows: [1, 2] }) }));
    await send('POST', '/api/units', form({ place: JSON.stringify({ name: 'Window sill', room: 'Study', rows: [1] }) }));
    const data = await snapshot();
    expect(data.rooms.map((r) => r.name)).toEqual(['Study', 'Hall']);
    expect(data.units.map((u) => [u.label, u.name, u.compartments.length])).toEqual([['A', 'White bookcase', 1], ['B', 'Oak bookcase', 3], ['C', 'Window sill', 1]]);
    expect(data.units[2].room).toBe('r');
  });

  it('can go again with its room, and its books stay in the library without a place', async () => {
    const { send, change, snapshot } = await visit();
    const { body } = await send('POST', '/api/units', form({ place: JSON.stringify({ name: 'Box', room: 'Hall', rows: [1] }) }));
    const box = (await snapshot()).units.find((u) => u.id === body.unit)!;
    await change({ kind: 'move', copy: 'c-dune', shelf: box.compartments[0].id });
    await send('DELETE', `/api/units/${box.id}`);
    const data = await snapshot();
    expect(data.units.map((u) => u.label)).toEqual(['A']);
    expect(data.rooms.map((r) => r.name)).toEqual(['Study']);
    expect(data.copies.find((c) => c.id === 'c-dune')).toMatchObject({ status: 'on_shelf' });
    expect(data.items.map((i) => i.id)).toEqual(['i-unread']);
    await change({ kind: 'move', copy: 'c-dune', shelf: 'top' });
    expect((await snapshot()).items).toHaveLength(2);
  });
});

it('the app itself works on it, and finds its changes again the next time', async () => {
  vi.stubEnv('MODE', 'demo');
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  const openApp = async () => {
    vi.resetModules();
    const store = await import('../data/store');
    await store.start();
    return store;
  };
  const app = await openApp();
  expect(app.useStore()).toMatchObject({ phase: 'ready', online: true });
  expect(app.useLibrary().search('dune')).toMatchObject([{ kind: 'book' }]);
  await app.change({ kind: 'lend', copy: 'c-dune', to: 'a friend' });
  expect(app.useLibrary().lent.map((l) => l.copy.loan?.to)).toEqual(['a friend']);
  expect(app.useStore().waiting).toBe(0);
  await vi.advanceTimersByTimeAsync(800);
  const { local } = await import('../data/local');
  await vi.waitFor(async () => expect(await local.get('changes')).toBeDefined(), PATIENT);
  expect((await openApp()).useLibrary().lent.map((l) => l.copy.loan?.to)).toEqual(['a friend']);
});
