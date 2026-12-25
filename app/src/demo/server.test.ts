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
    await change({ kind: 'my_name', name: 'Reader' });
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

  it('still knows what you like, on this phone and on another one, with a library that has no memories', async () => {
    const kept = new Map<string, unknown>();
    account(kept);
    const first = await visit();
    await first.change({ kind: 'take_out', copy: 'c-dune' }); // kept, as before there were memories
    expect((await first.snapshot()).memories).toBeUndefined();
    const [noted] = await first.change({ kind: 'remember', memory: 'm1', text: 'Likes dystopian science fiction', by: 'nell' }, { kind: 'remember', memory: 'm2', text: 'Reads in bed' }, { kind: 'forget', memory: 'm2' });
    expect(noted).toMatchObject({ ok: true, memory: 'm1' });
    const known = [{ id: 'm1', text: 'Likes dystopian science fiction', by: 'nell', at: '2026-12-22T10:00:00Z' }];
    expect((await first.snapshot()).memories).toEqual(known);
    await first.written();
    await vi.waitFor(() => expect(JSON.stringify([...kept.values()])).toContain('dystopian'), PATIENT);
    expect(JSON.stringify([...kept.values()])).not.toContain('Reads in bed'); // forgotten is gone
    expect((await (await visit()).snapshot()).memories).toEqual(known);
    vi.stubGlobal('indexedDB', new IDBFactory());
    account(kept);
    const there = await visit();
    await vi.waitFor(async () => expect((await there.snapshot()).memories).toEqual(known), PATIENT);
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

describe('a barcode', () => {
  const options: { webSearch?: boolean; tools?: unknown }[] = [];
  /** Claude with the web, or without it. */
  const looksUp = (answer: (question: string) => unknown, webSearch = true) => {
    options.length = 0;
    lends({ sample: { limits: async () => ({ webSearch }), json: async (question: string, how: object) => (asked.push(question), options.push(how), answer(question)) } });
  };
  const scan = async (isbn: string) => (await visit()).send('POST', '/api/lens', form({ isbn }));
  const workbook = { title: 'Smart-Kids English First Additional Language Grade 1 Workbook', authors: [] };

  it('is looked up on the web by its number, and nothing else goes along', async () => {
    looksUp(() => ({ books: [workbook] }));
    const { send, change } = await visit();
    const { body } = await send('POST', '/api/lens', form({ isbn: '9781485701156' }));
    expect(body).toMatchObject({ books: [{ title: workbook.title, verdict: 'new', book: { isbn: '9781485701156' } }] });
    expect(options).toMatchObject([{ webSearch: true, cache: false }]);
    expect(asked[0]).toContain('9781485701156 book');
    expect(asked[0]).not.toMatch(/Dune|Home|Reader/);

    // The second time its number is enough, also when it isn't on a shelf.
    expect((await send('POST', '/api/lens', form({ isbn: '9781485701156' }))).body).toMatchObject({ books: [{ title: workbook.title, verdict: 'new', book: { isbn: '9781485701156' } }] });
    expect(asked).toHaveLength(1);
    await change({ kind: 'add_book', book: (body as { books: { book: Record<string, unknown> }[] }).books[0].book, shelf: 'top' });
    expect((await send('POST', '/api/lens', form({ isbn: '9781485701156' }))).body).toMatchObject({ books: [{ title: workbook.title, verdict: 'have' }] });
    expect(asked).toHaveLength(1);
  });

  it('of a book of ours asks nobody', async () => {
    looksUp(() => ({ books: [] }));
    expect((await scan('9780441172719')).body).toMatchObject({ books: [{ title: 'Dune', verdict: 'have' }] });
    expect(asked).toEqual([]);
  });

  it('is asked without the web where there is none, and may stay unknown', async () => {
    looksUp(() => ({ books: [] }), false);
    expect((await scan('9781485701156')).body).toMatchObject({ books: [] });
    expect(options[0].webSearch).toBeUndefined();
    expect(asked[0]).toContain('never make one up');
  });

  it('says so when nobody could look it up', async () => {
    looksUp(() => Promise.reject({ code: 'rate_limited' }));
    expect(await scan('9781485701156')).toMatchObject({ status: 400, body: { detail: expect.stringContaining('Too many questions') as string } });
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

describe('a better photo of a bookcase that is here', () => {
  const CORNERS = JSON.stringify([[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]);
  const shelves = ['top', 'low'];
  const seen = (title: string, n: number) => ({ kind: 'book', text: title, title, authors: [], confidence: 0.95, box: [50 + n * 100, 150, 130 + n * 100, 900] });
  /** Nothing was read on the low shelf yet; on the top one Dune was, from close by. */
  async function better(items: unknown[] | Error, corners?: string, ready = Promise.resolve()) {
    const [unit] = library.units;
    library.units = [{ ...unit, height: 660, photo: { image: 'units/old.jpg', width: 800, height: 660, fromFace: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, compartments: shelves.map((id, n) => ({ id, label: `A-${n + 1}`, name: `${id} shelf`, polygon: [[0, n * 330], [800, n * 330], [800, (n + 1) * 330], [0, (n + 1) * 330]] })) }];
    library.items.push({ id: 'i-far', kind: 'book', shelf: 'low', far: true, box: [40, 400, 104, 650], where });
    vi.useRealTimers();
    const pixels = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
    const pen = { drawImage: () => {}, putImageData: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h), createImageData: pixels };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, toBlob: (done: (b: Blob) => void) => done(new Blob(['cut out'])) }) });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1000, height: 900, close: () => {} }));
    const read = async () => {
      await ready;
      if (items instanceof Error) throw items;
      return { text: JSON.stringify({ items }), truncated: false };
    };
    lends({ sample: Object.assign(read, { limits: async () => ({ images: { maxCount: 1 } }) }) });
    const page = await visit();
    const body = form(corners ? { corners } : {});
    body.append('photo', new Blob(['a sharp photo']));
    const answer = await page.send('POST', '/api/units/u/photo', body);
    const scan = async () => (await page.send('GET', `/api/scans/${String(answer.body.scan)}`)).body as unknown as Scan;
    return { ...page, answer, scan, over: () => vi.waitFor(async () => expect((await scan()).status).not.toBe('processing'), PATIENT) };
  }

  it('asks where the bookcase is, and changes nothing yet', async () => {
    const { answer, snapshot, send } = await better([]);
    expect(answer).toMatchObject({ status: 200, body: { scan: null, corners: true } });
    expect((await snapshot()).units[0].photo?.image).toBe('units/old.jpg');
    expect((await send('GET', '/api/scans')).body).toHaveLength(1);
  });

  it('is read for the shelves that nobody has looked at from close by, and leaves the others alone', async () => {
    const { answer, scan, over, snapshot } = await better([seen('Solaris', 0), seen('Ubik', 1)], CORNERS);
    expect(answer.status).toBe(200);
    await over();
    expect(await scan()).toMatchObject({ status: 'done', overview: true, photos: 1, shelves: ['low'], counts: { new: 2 } });
    const now = await snapshot();
    expect(now.items.filter((i) => i.shelf === 'top')).toEqual(library.items.filter((i) => i.shelf === 'top'));
    expect(now.items.filter((i) => i.shelf === 'low').map((i) => [Boolean(i.copy), i.far])).toEqual([[true, true], [true, true]]);
    await vi.waitFor(async () => expect((await snapshot()).units[0].photo).toMatchObject({ width: 1000, height: 900 }), PATIENT);
    const { fromFace } = (await snapshot()).units[0].photo!;
    expect(fromFace[0][2]).toBeCloseTo(100); // its top left corner is where somebody put it
    expect(fromFace[1][2]).toBeCloseTo(90);
  });

  it('of something else does not become its photo', async () => {
    const { scan, over, snapshot } = await better([], CORNERS);
    await over();
    expect(await scan()).toMatchObject({ status: 'failed', error: 'I see no books in this photo' });
    await new Promise((next) => setTimeout(next, 1200));
    const now = await snapshot();
    expect(now.units[0].photo?.image).toBe('units/old.jpg');
    expect(now.items).toEqual(library.items);
  });

  it('gives its place back to the old photo when the scan is undone', async () => {
    const { answer, over, send, snapshot, change } = await better([seen('Solaris', 0)], CORNERS);
    await over();
    const photo = async () => (await snapshot()).units[0].photo!;
    await vi.waitFor(async () => expect((await photo()).width).toBe(1000), PATIENT);
    await change({ kind: 'measure_unit', unit: 'u', width_mm: 1600 }); // both photos still lie on it
    expect((await photo()).fromFace[0][0]).toBeCloseTo(0.5);
    expect((await send('POST', `/api/scans/${String(answer.body.scan)}/undo`)).status).toBe(200);
    expect(await photo()).toMatchObject({ image: 'units/old.jpg', width: 800, height: 660 });
    expect((await photo()).fromFace[0][0]).toBeCloseTo(0.5);
  });

  it('takes its place all the same when the page was closed while it was being read', async () => {
    let read = () => {};
    const first = await better([seen('Solaris', 0)], CORNERS, new Promise((done) => (read = done)));
    const { local } = await import('../data/local');
    await vi.waitFor(async () => {
      const { lists } = (await local.get<{ lists: { units: { u: { better: { other: { image: string } } } } } }>('changes'))!;
      expect(await local.get('pictures')).toContain(lists.units.u.better.other.image);
    }, PATIENT);
    const later = await visit();
    expect((await later.snapshot()).units[0].photo?.image).toBe('units/old.jpg');
    read();
    await vi.waitFor(async () => expect((await later.snapshot()).units[0].photo).toMatchObject({ width: 1000, height: 900 }), PATIENT);
    expect((await later.send('GET', `/api/scans/${String(first.answer.body.scan)}`)).body.status).toBe('done');
  });

  it('is refused for a bookcase that is gone', async () => {
    const { send } = await visit();
    expect(await send('POST', '/api/units/nowhere/photo', form({ corners: CORNERS }))).toMatchObject({ status: 409, body: { detail: "That bookcase doesn't exist" } });
  });
});

it('the first screen has its library before the rest that came along is here, unless this phone has changes', async () => {
  const { fetch } = globalThis;
  let send: (() => void) | undefined;
  vi.stubGlobal('fetch', async (path: string) => {
    if (path === './data/extra.json') await new Promise<void>((done) => (send = done));
    return fetch(path);
  });
  const first = await visit();
  expect((await first.snapshot()).copies).toHaveLength(2);
  const asked = first.change({ kind: 'take_out', copy: 'c-dune' }); // waits for all of it
  send!();
  expect(await asked).toMatchObject([{ ok: true }]);
  expect(await first.status('c-dune')).toBe('out');
  await first.written();

  send = undefined;
  const second = await visit();
  let shown = false;
  const status = second.status('c-dune').then((is) => ((shown = true), is));
  await vi.waitFor(() => expect(send).toBeDefined());
  await vi.advanceTimersByTimeAsync(100);
  expect(shown).toBe(false);
  send!();
  expect(await status).toBe('out');
});

it('a picture of the room is there until the page closes', async () => {
  const picture = (of: string) => {
    const it = new FormData();
    it.append('photo', new Blob([of], { type: 'image/webp' }));
    it.append('of', of);
    return it;
  };
  library.units[0].view = { day: { image: 'views/not-here.webp', of: 'before' } };
  const { send, snapshot } = await visit();
  expect((await snapshot()).units[0].view).toEqual({}); // its picture didn't come along
  await send('PUT', '/api/units/u/view/day', picture('these books'));
  await send('PUT', '/api/units/u/view/evening', picture('the same'));
  expect((await snapshot()).units[0].view).toMatchObject({ day: { of: 'these books' }, evening: { of: 'the same' } });
  expect((await (await visit()).snapshot()).units[0].view).toEqual({});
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
