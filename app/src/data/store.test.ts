import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Copy, Op, Snapshot, Wish } from './types';

// There is no component here to draw again: the hook hands over what the store shows now.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
}));

/** The server at home: two books on a shelf, and everything it was ever sent. */
class Server {
  received: Op[] = [];
  /** How often the phone tried to send something. */
  tries = 0;
  /** Set to answer like this instead. Throwing is what a phone without a connection sees. */
  instead?: () => Response | Promise<Response>;
  /** Set to refuse every change for this reason. */
  refusal?: string;
  /** Takes the changes, but the answer never reaches the phone. */
  losesAnswers = false;
  /** Set to keep the next snapshot back until this is done. It is written before that. */
  slow?: Promise<void>;
  revision = 1;
  copies: Copy[] = ['dune', 'emma'].map((id) => ({ id, work: id, status: 'on_shelf' }));
  wishlist: Wish[] = [];
  /** What it said to every change it took, so that one that is sent again isn't done again. */
  private readonly done = new Map<string, Record<string, unknown>>();
  private readonly removed = new Map<string, Copy>();

  readonly fetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
    if (path === '/api/ops') this.tries++;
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
    const before = this.done.get(op.id);
    if (before) return before;
    if (this.refusal) return { id: op.id, ok: false, error: this.refusal };
    if (op.kind === 'copy_notes' && !this.copies.some((c) => c.id === op.copy)) return { id: op.id, ok: false, error: 'That book is gone' };
    const change = (copy: string, to: Partial<Copy>) => (this.copies = this.copies.map((c) => (c.id === copy ? { ...c, ...to } : c)));
    if (op.kind === 'take_out') change(op.copy, { status: 'out' });
    if (op.kind === 'copy_notes') change(op.copy, { notes: op.notes });
    if (op.kind === 'remove') {
      this.removed.set(op.copy, this.copies.find((c) => c.id === op.copy)!);
      this.copies = this.copies.filter((c) => c.id !== op.copy);
    }
    if (op.kind === 'restore' && this.removed.has(op.copy)) this.copies = [...this.copies, this.removed.get(op.copy)!];
    if (op.kind === 'add_book') this.copies = [...this.copies, { id: 'the new one', work: 'dune', status: 'on_shelf' }];
    if (op.kind === 'wish') this.wishlist = [...this.wishlist, { id: op.id, title: op.title }];
    if (op.kind === 'unwish') this.wishlist = this.wishlist.filter((w) => w.id !== op.wish);
    this.revision++;
    const answer = { id: op.id, ok: true, ...(op.kind === 'add_book' && { copy: 'the new one', work: 'dune' }) };
    this.done.set(op.id, answer);
    return answer;
  }

  private snapshot(): Snapshot {
    return {
      format: 1, revision: this.revision, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [], units: [],
      authors: [], works: [{ id: 'dune', title: 'Dune' }, { id: 'emma', title: 'Emma' }], series: [], copies: this.copies, items: [], states: [], wishlist: this.wishlist,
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

  it('is there when it says so, also one that comes just as nothing was waiting', async () => {
    const app = await opened();
    const before = app.sync(); // has nothing to send
    await app.change({ kind: 'take_out', copy: 'dune' });
    expect(server.received).toHaveLength(1);
    await before;
    expect(await app.caughtUp()).toBe(true);
    server.instead = away;
    await app.change({ kind: 'take_out', copy: 'emma' });
    expect(await app.caughtUp()).toBe(false); // so nothing else may go before it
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
  it('gets what is waiting once it is back, though the phone never said it was offline', async () => {
    const app = await opened();
    server.instead = () => new Response('', { status: 502 });
    vi.useFakeTimers();
    try {
      await app.change({ kind: 'take_out', copy: 'dune' });
      expect(app.now()).toMatchObject({ online: false, waiting: 1 });
      server.instead = undefined;
      await vi.advanceTimersByTimeAsync(20_000);
      expect(server.received).toMatchObject([{ kind: 'take_out', copy: 'dune' }]);
      expect(app.now()).toMatchObject({ online: true, waiting: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('is tried again soon, however many changes were made and however often somebody looked', async () => {
    const app = await opened();
    server.instead = () => new Response('', { status: 502 });
    vi.useFakeTimers();
    try {
      for (let n = 0; n < 6; n++) void app.change({ kind: 'copy_notes', copy: 'dune', notes: `${n}` });
      for (let n = 0; n < 3; n++) {
        await vi.advanceTimersByTimeAsync(500);
        document.dispatchEvent(new Event('visibilitychange'));
      }
      await vi.advanceTimersByTimeAsync(500);
      server.instead = undefined;
      await vi.advanceTimersByTimeAsync(20_000);
      expect(app.now()).toMatchObject({ online: true, waiting: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts the app by itself once it is well, also on a phone that has nothing yet', async () => {
    server.instead = () => new Response('Internal Server Error', { status: 500 });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const app = await opened();
      expect(app.now().phase).toBe('unreachable');
      server.instead = undefined;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(app.now().phase).toBe('ready');
    } finally {
      vi.useRealTimers();
    }
  });

  it('is left alone after signing out', async () => {
    const app = await opened();
    // The next person on this phone begins their own round through the books.
    const { keep } = await import('../lib/keep');
    keep.set('taste', '{"count":3}');
    keep.set('talk', '{"id":"t","at":0,"past":[]}');
    keep.set('look', 'karoo');
    server.instead = away;
    await app.change({ kind: 'take_out', copy: 'dune' });
    vi.useFakeTimers();
    try {
      await app.sync();
      const { tries } = server;
      app.forget();
      await vi.advanceTimersByTimeAsync(600_000);
      expect(server.tries).toBe(tries);
      expect(app.now().phase).toBe('signed-out');
      expect([keep.get('taste'), keep.get('talk'), keep.get('look')]).toEqual([undefined, undefined, 'karoo']);
    } finally {
      vi.useRealTimers();
    }
  });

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

describe('a change that is taken back', () => {
  type App = Awaited<ReturnType<typeof opened>>;
  const book = { kind: 'add_book', book: { source: 'manual', title: 'Piranesi' } } as const;
  /** Each makes a change, and gives what undoes it. */
  const changes: [what: string, make: (app: App) => () => Promise<unknown>][] = [
    ['a book that was bought', (app) => app.changeWithUndo(book)],
    ['a wish', (app) => app.changeWithUndo({ kind: 'wish', title: 'Piranesi' })],
    ['a book that was removed', (app) => (void app.change({ kind: 'remove', copy: 'dune' }), () => app.change({ kind: 'restore', copy: 'dune' }))],
  ];
  const asBefore = { books: ['dune', 'emma'], wishes: [] as string[] };
  const atHome = () => ({ books: server.copies.map((c) => c.id).sort(), wishes: server.wishlist.map((w) => w.title) });
  const shown = (app: App) => ({ books: [...app.now().library!.copies.keys()].sort(), wishes: app.now().library!.data.wishlist.map((w) => w.title) });

  describe.each(changes)('%s', (_what, make) => {
    it('and was never sent is forgotten', async () => {
      const app = await opened();
      let fail = () => {};
      server.instead = () => new Promise((_, no) => (fail = () => no(new TypeError('Failed to fetch'))));
      void app.change({ kind: 'take_out', copy: 'emma' }); // this one is under way, so the next has to wait
      const undone = make(app)();
      expect(app.now().waiting).toBe(1);
      expect(shown(app)).toEqual(asBefore);
      server.instead = undefined;
      fail();
      await undone;
      await app.sync();
      expect(server.received.map((op) => op.kind)).toEqual(['take_out']);
    });

    it.each([
      ['arrived', () => (server.losesAnswers = true)],
      ['did not arrive', () => (server.instead = away)],
    ])('and was sent, but nobody knows whether it %s, is undone as soon as there is a connection', async (_how, lose) => {
      const app = await opened();
      lose();
      const undo = make(app);
      await settled(() => expect(server.tries).toBe(1));
      server.instead = away;
      await undo();
      [server.losesAnswers, server.instead] = [false, undefined];
      await app.sync();
      expect(app.now().waiting).toBe(0);
      expect(atHome()).toEqual(asBefore);
      expect(shown(app)).toEqual(asBefore);
      expect(app.complaints).toEqual([]);
    });

    it('is undone too when the app was closed before there was a connection', async () => {
      const app = await opened();
      server.losesAnswers = true;
      const undo = make(app);
      await settled(() => expect(server.received).toHaveLength(1));
      server.instead = away;
      await undo();
      [server.losesAnswers, server.instead] = [false, undefined];
      expect(shown(await opened())).toEqual(asBefore);
      expect(atHome()).toEqual(asBefore);
    });

    it('and went out by itself after the first try had failed, is undone at the server', async () => {
      const app = await opened();
      server.instead = away;
      const undo = make(app);
      await settled(() => expect(app.now().online).toBe(false));
      server.instead = undefined;
      await app.sync();
      expect(atHome()).not.toEqual(asBefore);
      await undo();
      expect(atHome()).toEqual(asBefore);
      expect(shown(app)).toEqual(asBefore);
    });

    it('while it is under way is undone after the answer', async () => {
      const app = await opened();
      let answer = () => {};
      vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
        const response = await server.fetch(path, init);
        if (path === '/api/ops') await new Promise<void>((done) => (answer = done));
        return response;
      });
      const undo = make(app);
      await settled(() => expect(server.received).toHaveLength(1));
      vi.stubGlobal('fetch', server.fetch);
      const undone = undo();
      expect(shown(app)).toEqual(asBefore); // she sees it at once
      answer();
      await undone;
      expect(atHome()).toEqual(asBefore);
      expect(shown(app)).toEqual(asBefore);
    });

    it('after the answer is undone at the server', async () => {
      const app = await opened();
      const undo = make(app);
      await settled(() => expect(app.now().waiting).toBe(0));
      await undo();
      expect(server.received).toHaveLength(2);
      expect(atHome()).toEqual(asBefore);
      expect(shown(app)).toEqual(asBefore);
    });

    it('and was refused leaves everything as it was', async () => {
      const app = await opened();
      server.refusal = 'Not today';
      const undo = make(app);
      await settled(() => expect(app.complaints).toEqual(['Not today']));
      server.refusal = undefined;
      await undo();
      await app.sync();
      expect(app.now().waiting).toBe(0);
      expect(atHome()).toEqual(asBefore);
      expect(shown(app)).toEqual(asBefore);
    });
  });

  it('is undone before what was done after it', async () => {
    const app = await opened();
    server.losesAnswers = true;
    await app.change({ kind: 'remove', copy: 'dune' });
    server.instead = away;
    await app.change({ kind: 'restore', copy: 'dune' });
    await app.change({ kind: 'copy_notes', copy: 'dune', notes: 'signed' });
    [server.losesAnswers, server.instead] = [false, undefined];
    await app.sync();
    expect(app.complaints).toEqual([]);
    expect(server.copies.find((c) => c.id === 'dune')?.notes).toBe('signed');
  });

  it('puts a book that was moved back at once', async () => {
    const app = await opened();
    server.instead = away;
    await app.change({ kind: 'move', copy: 'dune', shelf: 's' });
    await app.change({ kind: 'restore', copy: 'dune' });
    server.instead = undefined;
    await app.sync();
    expect(server.received.map((op) => op.kind)).toEqual(['move', 'restore']);
  });
});

describe('who made a change', () => {
  const book = { kind: 'add_book', book: { source: 'manual', title: 'Piranesi' } } as const;
  it('hears what became of it, also when that takes a while', async () => {
    const app = await opened();
    const heard = vi.fn();
    server.instead = away;
    app.changeWithUndo(book, heard);
    await settled(() => expect(app.now().online).toBe(false));
    expect(heard).not.toHaveBeenCalled();
    server.instead = undefined;
    await app.sync();
    expect(heard).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ ok: true, work: 'dune' }));
  });

  it.each([
    ['refuses it', () => (server.refusal = 'That shelf is gone')],
    ['takes nothing of the kind', () => (server.instead = () => new Response('{}', { status: 422 }))],
  ])('hears it when the server %s', async (_how, refuse) => {
    const app = await opened();
    const heard = vi.fn();
    refuse();
    app.changeWithUndo(book, heard);
    await settled(() => expect(heard).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ ok: false })));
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
