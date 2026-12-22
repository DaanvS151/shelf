import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Copy, Op, Snapshot } from './types';

// There is no component here to draw again: the hook hands over what the store shows now.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
}));

/** The server at home: two books on a shelf, and everything it was ever sent. */
class Server {
  received: Op[] = [];
  /** Set to answer like this instead. Throwing is what a phone without a connection sees. */
  instead?: () => Response;
  /** Set to refuse every change for this reason. */
  refusal?: string;
  /** Takes the changes, but the answer never reaches the phone. */
  losesAnswers = false;
  /** Set to keep the next snapshot back until this is done. It is written before that. */
  slow?: Promise<void>;
  revision = 1;
  copies: Copy[] = ['dune', 'emma'].map((id) => ({ id, work: id, status: 'on_shelf' }));

  readonly fetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
    if (this.instead) return this.instead();
    if (path === '/api/ops') {
      const results = (JSON.parse(init.body as string) as { ops: Op[] }).ops.map((op) => this.take(op));
      if (this.losesAnswers) throw new TypeError('Failed to fetch');
      return Response.json({ results });
    }
    const etag = `"${this.revision}"`;
    if (new Headers(init.headers).get('If-None-Match') === etag) return new Response(null, { status: 304 });
    const answer = Response.json(this.snapshot(), { headers: { etag } });
    await this.slow;
    return answer;
  };

  private take(op: Op) {
    this.received.push(op);
    if (this.refusal) return { id: op.id, ok: false, error: this.refusal };
    const change = (copy: string, to: Partial<Copy>) => (this.copies = this.copies.map((c) => (c.id === copy ? { ...c, ...to } : c)));
    if (op.kind === 'take_out') change(op.copy, { status: 'out' });
    if (op.kind === 'copy_notes') change(op.copy, { notes: op.notes });
    if (op.kind === 'remove') this.copies = this.copies.filter((c) => c.id !== op.copy);
    this.revision++;
    return op.kind === 'add_book' ? { id: op.id, ok: true, copy: 'the new one' } : { id: op.id, ok: true };
  }

  private snapshot(): Snapshot {
    return {
      format: 1, revision: this.revision, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [], units: [],
      authors: [], works: [{ id: 'dune', title: 'Dune' }, { id: 'emma', title: 'Emma' }], series: [], copies: this.copies, items: [], states: [], wishlist: [],
    };
  }
}

const away = () => {
  throw new TypeError('Failed to fetch');
};

let server: Server;
beforeEach(() => {
  server = new Server();
  vi.stubGlobal('fetch', server.fetch);
  vi.stubGlobal('indexedDB', new IDBFactory()); // a phone that has never had the app
});

/** Open the app: nothing in memory, only what was kept on the phone. */
async function open() {
  vi.resetModules();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  const store = await import('./store');
  const complaints: string[] = [];
  store.onRefusal((message) => complaints.push(message));
  return {
    ...store,
    complaints,
    now: () => store.useStore(),
    status: (copy: string) => store.useStore().library?.copies.get(copy)?.status ?? 'gone',
  };
}
async function opened() {
  const app = await open();
  await app.start();
  return app;
}
const settled = (check: () => void) => vi.waitFor(check, { interval: 5, timeout: 10_000 });

describe('a change', () => {
  it('shows at once, before the server has heard of it', async () => {
    const app = await opened();
    const sent = app.change({ kind: 'take_out', copy: 'dune' });
    expect(app.status('dune')).toBe('out');
    expect(app.now().waiting).toBe(1);
    await sent;
    expect(server.received).toMatchObject([{ kind: 'take_out', copy: 'dune' }]);
    expect(app.now().waiting).toBe(0);
    expect(app.status('dune')).toBe('out');
  });

  it('is sent once, also when the next ones follow', async () => {
    const app = await opened();
    await Promise.all([app.change({ kind: 'take_out', copy: 'dune' }), app.change({ kind: 'take_out', copy: 'emma' }), app.sync()]);
    await app.change({ kind: 'copy_notes', copy: 'emma', notes: 'signed' });
    await app.sync();
    expect(server.received.map((op) => [op.kind, 'copy' in op && op.copy])).toEqual([['take_out', 'dune'], ['take_out', 'emma'], ['copy_notes', 'emma']]);
  });

  it('keeps its number when the answer is lost, so the server can tell it had it already', async () => {
    const app = await opened();
    server.losesAnswers = true;
    await app.change({ kind: 'take_out', copy: 'dune' });
    expect(app.now().waiting).toBe(1);
    server.losesAnswers = false;
    await app.sync();
    expect(app.now().waiting).toBe(0);
    expect(server.received).toHaveLength(2);
    expect(server.received[1].id).toBe(server.received[0].id);
  });

  it('gives the server’s answer back to the screen that asked', async () => {
    const app = await opened();
    expect(await app.change({ kind: 'add_book', book: { title: 'Persuasion' } })).toMatchObject({ ok: true, copy: 'the new one' });
    server.instead = away;
    expect(await app.change({ kind: 'add_book', book: { title: 'Persuasion' } })).toBeUndefined();
  });

  it('can be undone at once, with the server or without it', async () => {
    const app = await opened();
    const back = (made: Record<string, unknown>) => ({ kind: 'remove', copy: String(made.copy) }) as const;
    const add = () => app.changeWithUndo({ kind: 'add_book', book: { source: 'manual', title: 'Piranesi' } }, back);
    await add()();
    expect(server.received).toMatchObject([{ kind: 'add_book' }, { kind: 'remove', copy: 'the new one' }]);
    server.instead = away;
    const undo = add();
    expect(app.now().waiting).toBe(1);
    await undo();
    expect(app.now().waiting).toBe(0);
    server.instead = undefined;
    await app.sync();
    expect(server.received).toHaveLength(2);
  });

  it('goes in portions after a long time without a connection, in the order it was made', async () => {
    const app = await opened();
    server.instead = away;
    for (let n = 0; n < 230; n++) void app.change({ kind: 'copy_notes', copy: 'dune', notes: `${n}` });
    await settled(() => expect(app.now().online).toBe(false));
    server.instead = undefined;
    const sizes: number[] = [];
    vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
      if (path === '/api/ops') sizes.push((JSON.parse(init!.body as string) as { ops: Op[] }).ops.length);
      return server.fetch(path, init);
    });
    await app.sync();
    expect(sizes).toEqual([100, 100, 30]);
    expect(server.received.map((op) => 'notes' in op && op.notes)).toEqual(Array.from({ length: 230 }, (_, n) => `${n}`));
  });

  it('stays on the screen when it follows shortly on another one', async () => {
    const app = await opened();
    let deliver = () => {};
    server.slow = new Promise((done) => (deliver = done));
    const first = app.change({ kind: 'take_out', copy: 'dune' });
    await settled(() => expect(app.now().waiting).toBe(0));
    const second = app.change({ kind: 'take_out', copy: 'emma' });
    await settled(() => expect(app.now().waiting).toBe(0));
    deliver();
    await Promise.all([first, second]);
    expect(app.status('dune')).toBe('out');
    expect(app.status('emma')).toBe('out');
  });
});

describe('without a connection', () => {
  it('still shows what was sent just before it was lost', async () => {
    const app = await opened();
    vi.stubGlobal('fetch', (path: string, init?: RequestInit) => (path === '/api/ops' ? server.fetch(path, init) : away()));
    await app.change({ kind: 'take_out', copy: 'dune' });
    expect(server.received).toHaveLength(1);
    server.instead = away;
    await app.change({ kind: 'take_out', copy: 'emma' });
    expect([app.status('dune'), app.status('emma')]).toEqual(['out', 'out']);
  });

  it('still shows the library and the changes after the app was closed', async () => {
    const before = await opened();
    server.instead = away;
    await before.change({ kind: 'take_out', copy: 'dune' });
    expect(before.now()).toMatchObject({ phase: 'ready', online: false, waiting: 1 });

    const app = await opened();
    expect(app.now()).toMatchObject({ phase: 'ready', online: false, waiting: 1 });
    expect(app.status('dune')).toBe('out');
    expect(server.received).toEqual([]);
  });

  it.each([
    ['there is a connection again', () => window.dispatchEvent(new Event('online'))],
    ['somebody looks at the app again', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('sends what is waiting as soon as %s', async (_when, happen) => {
    const app = await opened();
    server.instead = away;
    await app.change({ kind: 'take_out', copy: 'dune' });
    server.instead = undefined;
    happen();
    await settled(() => expect(app.now()).toMatchObject({ online: true, waiting: 0 }));
    expect(server.received).toMatchObject([{ kind: 'take_out', copy: 'dune' }]);
    expect((await opened()).status('dune')).toBe('out');
    expect(server.received).toHaveLength(1);
  });

  it('sends what was left over when the app is opened again', async () => {
    const before = await opened();
    server.instead = away;
    await before.change({ kind: 'take_out', copy: 'dune' });
    server.instead = undefined;
    const app = await opened();
    expect(server.received).toMatchObject([{ kind: 'take_out', copy: 'dune' }]);
    expect(app.now().waiting).toBe(0);
  });

  it('says so on a phone that has nothing yet, and starts when the server is there', async () => {
    server.instead = away;
    const app = await opened();
    expect(app.now().phase).toBe('unreachable');
    expect(app.now().library).toBeUndefined();
    server.instead = undefined;
    await app.sync();
    expect(app.now().phase).toBe('ready');
    expect(app.status('dune')).toBe('on_shelf');
  });

  it('works without storage too, for as long as the app is open', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const app = await opened();
    server.instead = away;
    await app.change({ kind: 'take_out', copy: 'dune' });
    expect(app.status('dune')).toBe('out');
    server.instead = undefined;
    await app.sync();
    expect(server.received).toHaveLength(1);
  });
});

describe('a server that says no', () => {
  it('is quoted, and the change is dropped for good', async () => {
    const app = await opened();
    server.refusal = 'That shelf no longer exists';
    await app.change({ kind: 'move', copy: 'dune', shelf: 'gone' });
    expect(app.complaints).toEqual(['That shelf no longer exists']);
    expect(app.now().waiting).toBe(0);
    await app.sync();
    expect((await opened()).now().waiting).toBe(0);
    expect(server.received).toHaveLength(1);
  });

  it('does not take the other changes along', async () => {
    const app = await opened();
    server.instead = () => new Response('{"detail":"not like this"}', { status: 422 });
    await app.change({ kind: 'take_out', copy: 'dune' });
    expect(app.complaints).toEqual(['That change could not be saved']);
    server.instead = undefined;
    await app.change({ kind: 'take_out', copy: 'emma' });
    expect(server.received).toMatchObject([{ copy: 'emma' }]);
  });

  it('takes the refused change off the screen', async () => {
    const app = await opened();
    server.refusal = 'That book is not in the library any more';
    await app.change({ kind: 'take_out', copy: 'dune' });
    expect(app.status('dune')).toBe('on_shelf');
  });
});

describe('a server that is not well', () => {
  it.each([
    ['breaks down', () => new Response('Internal Server Error', { status: 500 })],
    ['is being restarted', () => new Response('', { status: 503 })],
    ['is hidden behind a login page of the Wi-Fi', () => new Response('<html>Welcome</html>', { status: 200 })],
  ])('that %s keeps every change waiting', async (_what, answer) => {
    const app = await opened();
    server.instead = answer;
    await app.change({ kind: 'take_out', copy: 'dune' });
    await app.sync();
    expect(app.now()).toMatchObject({ phase: 'ready', waiting: 1 });
    expect(app.status('dune')).toBe('out');
    expect(app.complaints).toEqual([]);
    server.instead = undefined;
    expect((await opened()).now().waiting).toBe(0);
    expect(server.received).toMatchObject([{ kind: 'take_out', copy: 'dune' }]);
  });
});

describe('a book removed by mistake', () => {
  it('comes back without the server knowing, when it had not been told yet', async () => {
    const app = await opened();
    server.instead = away;
    await app.change({ kind: 'remove', copy: 'dune' });
    expect(app.status('dune')).toBe('gone');
    await app.change({ kind: 'restore', copy: 'dune' });
    expect(app.status('dune')).toBe('on_shelf');
    server.instead = undefined;
    const again = await opened();
    expect(again.status('dune')).toBe('on_shelf');
    expect(server.received).toEqual([]);
  });

  it('is asked back when the server has removed it already', async () => {
    const app = await opened();
    await app.change({ kind: 'remove', copy: 'dune' });
    await app.change({ kind: 'restore', copy: 'dune' });
    expect(server.received.map((op) => op.kind)).toEqual(['remove', 'restore']);
  });
});

describe('the kept library', () => {
  it('follows what somebody else changed', async () => {
    const app = await opened();
    server.copies = [{ id: 'dune', work: 'dune', status: 'lent' }];
    server.revision++;
    await app.sync();
    expect([app.status('dune'), app.status('emma')]).toEqual(['lent', 'gone']);
  });

  it('is gone when this phone has been signed out, also the next time', async () => {
    const app = await opened();
    server.instead = away;
    await app.change({ kind: 'take_out', copy: 'dune' });
    server.instead = () => new Response('{"detail":"sign in"}', { status: 401 });
    await app.sync();
    expect(app.now()).toMatchObject({ phase: 'signed-out', library: undefined, waiting: 0 });
    server.instead = away;
    expect((await opened()).now()).toMatchObject({ phase: 'unreachable', waiting: 0 });
  });

  it('is fetched anew when an older version of the app wrote it', async () => {
    const before = await opened();
    const { local } = await import('./local');
    await local.set('snapshot', { etag: '"1"', snapshot: { ...before.now().library!.data, format: 0 } });
    expect((await opened()).now().phase).toBe('ready');
    await local.set('snapshot', { etag: '"1"', snapshot: { ...before.now().library!.data, format: 0 } });
    server.instead = away;
    expect((await opened()).now().phase).toBe('unreachable');
  });
});
