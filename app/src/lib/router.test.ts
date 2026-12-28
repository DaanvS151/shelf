import { beforeEach, describe, expect, it, vi } from 'vitest';

// Outside a component the hook only has to hand over the route of this moment.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
  useRef: (current: unknown) => ({ current }),
  useEffect: (does: () => unknown) => void does(),
}));

interface Visited {
  state: unknown;
  url: string;
}

/** A browser tab, as far as the router uses one: its history, its address and how far it has scrolled. */
class Tab {
  readonly visited: Visited[];
  at: number;
  scrolled = 0;
  constructor(visited: Visited[] = [{ state: null, url: '/' }], at = visited.length - 1) {
    [this.visited, this.at] = [visited, at];
    const window = Object.assign(new EventTarget(), {
      scrollTo: (x: number | ScrollToOptions, y?: number) => void (this.scrolled = typeof x === 'number' ? (y ?? 0) : (x.top ?? 0)),
    });
    Object.defineProperty(window, 'scrollY', { get: () => this.scrolled });
    const here = () => this.visited[this.at];
    vi.stubGlobal('window', window);
    vi.stubGlobal('location', {
      get pathname() { return new URL(here().url, 'http://shelf').pathname; },
      get search() { return new URL(here().url, 'http://shelf').search; },
      get hash() { return new URL(here().url, 'http://shelf').hash; },
    });
    vi.stubGlobal('history', {
      get state() { return here().state; },
      pushState: (state: unknown, _: string, url?: string) => {
        this.visited.splice(this.at + 1, Infinity, { state: structuredClone(state), url: url ?? here().url });
        this.at++;
      },
      replaceState: (state: unknown, _: string, url?: string) => void (this.visited[this.at] = { state: structuredClone(state), url: url ?? here().url }),
      back: () => this.back(),
      go: (by: number) => this.back(-by),
    });
    vi.stubGlobal('document', { visibilityState: 'visible', querySelector: () => null });
  }
  /** The back gesture of the phone. */
  back(steps = 1) {
    this.at -= steps;
    window.dispatchEvent(Object.assign(new Event('popstate'), { state: this.visited[this.at].state }));
  }
  get address() {
    return this.visited[this.at].url;
  }
}

let tab: Tab;
async function open(visited?: Visited[], at?: number) {
  tab = new Tab(visited, at);
  vi.resetModules();
  const router = await import('./router');
  return { ...router, screen: () => router.useRoute() };
}
const openAt = (url: string) => open([{ state: null, url }]);

beforeEach(() => void vi.unstubAllEnvs());

describe('an address', () => {
  it.each([
    ['/', 'home', {}],
    ['/books', 'books', {}],
    ['/book/w1', 'book', { id: 'w1' }],
    ['/book/w1/', 'book', { id: 'w1' }],
    ['/series', 'all-series', {}],
    ['/series/s1', 'series', { id: 's1' }],
    ['/author/a1', 'author', { id: 'a1' }],
    ['/unit/u1', 'unit', { id: 'u1' }],
    ['/shelf/s1', 'shelf', { id: 's1' }],
    ['/item/i1', 'item', { id: 'i1' }],
    ['/explore?item=i1', 'explore', {}],
    ['/scan', 'scan', {}],
    ['/scan/x1?shelf=s1', 'scan-session', { id: 'x1' }],
    ['/review', 'review', {}],
    ['/lens?find=w1', 'lens', {}],
    ['/ask', 'ask', {}],
    ['/librarians', 'librarians', {}],
    ['/more', 'more', {}],
    ['/find', 'find', {}],
    ['/popups', 'popups', {}],
    ['/genre/space', 'genre', { id: 'space' }],
    ['/wishes', 'wishes', {}],
    ['/lent', 'lent', {}],
    ['/people', 'people', {}],
    ['/places/new', 'new-place', {}],
    ['/join#secret', 'join', {}],
  ])('%s opens %s', async (path, name, params) => {
    expect((await open()).parse(path)).toMatchObject({ name, params });
  });

  it.each(['/bookss', '/book', '/book/w1/more', '/places', '/admin/users', '/BOOKS'])('%s is lost', async (path) => {
    expect((await open()).parse(path)).toMatchObject({ name: 'lost', params: {} });
  });

  it('may hold any sign, in a name and in what was typed', async () => {
    const { parse } = await open();
    const odd = 'Brontë & co: 100% “half/half”?#';
    expect(parse(`/author/${encodeURIComponent(odd)}`).params.id).toBe(odd);
    expect(parse(`/?q=${encodeURIComponent(odd)}`).query.get('q')).toBe(odd);
    expect(parse(`/join#${'a'.repeat(43)}`).hash).toBe('a'.repeat(43));
  });

  it('with half a percent code still opens the app', async () => {
    const { screen } = await openAt('/book/100%');
    expect(['lost', 'book']).toContain(screen().name);
  });
});

describe('going around', () => {
  it('starts at the address in the bar', async () => {
    const { screen } = await openAt('/series/s1?from=mail');
    expect(screen()).toMatchObject({ name: 'series', params: { id: 's1' } });
    expect(screen().query.get('from')).toBe('mail');
  });

  it('leaves the steps behind once they are done', async () => {
    const { go, finish, screen } = await openAt('/scan');
    for (const step of ['', '?step=shelves', '?step=name']) go(`/places/new${step}`);
    finish('/unit/u1', 2);
    expect([screen().name, tab.address]).toEqual(['unit', '/unit/u1']);
    tab.back();
    expect(screen().name).toBe('scan');
  });

  it('leads back only once to a screen that had something open on top of itself', async () => {
    const { go, letGo, screen } = await open();
    go('/explore');
    go('/explore?item=i1');
    letGo('/explore?unit=u1');
    expect([screen().name, tab.address]).toEqual(['explore', '/explore?unit=u1']);
    go('/explore?item=i2');
    letGo('/explore?unit=u1'); // where it was already
    expect(screen().query.get('item')).toBeNull();
    tab.back();
    expect(screen().name).toBe('home');
  });

  it('goes past a search that was emptied', async () => {
    const { go, note, push, goBack, screen } = await open();
    go('/book/w1');
    go('/');
    push('/?q=dune');
    note('/');
    goBack();
    expect([screen().name, tab.address]).toEqual(['book', '/book/w1']);
  });

  it('goes back as well when that is asked while the last step is still being taken', async () => {
    const { go, goBack, letGo, screen } = await open();
    go('/scan');
    go('/scan/s1');
    go('/scan/s2');
    // A browser takes its time, and of two requests at once only the last one counts.
    const asked: number[] = [];
    history.go = (by = 0) => void asked.push(by);
    const answer = () => tab.back(-asked.splice(0).pop()!);
    letGo('/scan/s2');
    goBack('/scan');
    answer();
    expect(tab.address).toBe('/scan/s2');
    answer();
    expect([screen().name, tab.address]).toEqual(['scan', '/scan']);
  });

  it('stays on that screen when it was opened with it from somewhere else', async () => {
    const { go, letGo, screen } = await open();
    go('/book/w1');
    go('/explore?item=i1');
    letGo('/explore?unit=u1');
    expect(tab.address).toBe('/explore?unit=u1');
    tab.back();
    expect(screen().name).toBe('book');
  });

  it('opens a screen at its top, and coming back finds the last one where it was', async () => {
    const { go, goBack, screen } = await open();
    tab.scrolled = 840;
    go('/book/w1');
    expect(screen()).toMatchObject({ name: 'book', params: { id: 'w1' } });
    expect([tab.address, tab.scrolled]).toEqual(['/book/w1', 0]);
    tab.scrolled = 120;
    go('/author/a1');
    goBack();
    expect([screen().name, tab.scrolled]).toEqual(['book', 120]);
    tab.back();
    expect([screen().name, tab.address, tab.scrolled]).toEqual(['home', '/', 840]);
  });

  it('to the screen you are on only scrolls to its top', async () => {
    const { go } = await open();
    go('/books');
    tab.scrolled = 2000;
    go('/books');
    expect(tab.scrolled).toBe(0);
    expect(tab.visited).toHaveLength(2);
  });

  it('can replace a screen, so that back passes over it', async () => {
    const { go, goBack, screen } = await open();
    go('/scan');
    go('/places/new');
    go('/scan/x1', { replace: true });
    expect(tab.address).toBe('/scan/x1');
    goBack();
    expect(screen().name).toBe('scan');
  });

  it('back from a screen that was opened from outside goes up instead of out of the app', async () => {
    const { goBack, screen } = await openAt('/series/s1');
    goBack('/series');
    expect(screen().name).toBe('all-series');
    expect(tab.visited).toHaveLength(1);
  });

  it('back still works after the page was loaded again', async () => {
    const before = await open();
    before.go('/books');
    before.go('/book/w1');
    const { goBack, screen } = await open(tab.visited, tab.at);
    expect(screen().name).toBe('book');
    goBack();
    expect(screen().name).toBe('books');
  });
});

describe('a tab that is tapped', () => {
  // Without a component around it an effect is done at once, and nothing has to be remembered.
  const start = (router: Awaited<ReturnType<typeof open>>, what: () => boolean | void) => router.useTabAgain(what);

  it('leads to its start from another screen, which has nothing to put away', async () => {
    const router = await open();
    const away = vi.fn();
    start(router, away);
    router.goToTab('/lens');
    expect([away.mock.calls.length, router.screen().name]).toEqual([0, 'lens']);
  });

  it('puts away what is open when somebody is in it already', async () => {
    const router = await openAt('/lens');
    const away = vi.fn();
    start(router, away);
    router.goToTab('/lens');
    expect(away).toHaveBeenCalledOnce();
    expect(tab.visited).toHaveLength(1);
  });

  it('leaves what is in the address one step back, unless the screen has done all there is', async () => {
    const router = await openAt('/explore?item=i1');
    let done = false;
    start(router, () => done);
    router.goToTab('/explore');
    expect(router.screen().query.get('item')).toBeNull();
    tab.back();
    expect(router.screen().query.get('item')).toBe('i1');
    done = true;
    router.goToTab('/explore');
    expect(router.screen().query.get('item')).toBe('i1');
  });
});

describe('a search', () => {
  it('stays in the address while typing, without a step for every letter', async () => {
    const { note } = await open();
    for (const text of ['h', 'ho', 'hobbit & co']) note(`/?q=${encodeURIComponent(text)}`);
    expect(tab.visited).toHaveLength(1);
    expect(new URL(tab.address, 'http://shelf').searchParams.get('q')).toBe('hobbit & co');
  });

  it('is still there when you come back from a book', async () => {
    const { note, go, goBack, screen } = await open();
    note('/?q=hobbit');
    go('/book/w1');
    goBack();
    expect(screen().query.get('q')).toBe('hobbit');
  });
});

describe('a sheet over a screen', () => {
  type Router = Awaited<ReturnType<typeof at>>;
  const settled = () => new Promise((next) => setTimeout(next));
  const at = async (path: string) => {
    const router = await open();
    router.go('/books');
    router.go(path);
    const close = vi.fn();
    return { ...router, close, gone: router.cover(close) };
  };

  it('is what back closes, and the screen stays', async () => {
    const { close, gone, screen, goBack } = await at('/book/w1');
    tab.back();
    expect(close).toHaveBeenCalledOnce();
    expect(screen().name).toBe('book');
    gone();
    await settled();
    goBack();
    expect(screen().name).toBe('books');
  });

  it('takes its step along when it is closed with its own button', async () => {
    const { close, gone, screen } = await at('/book/w1');
    gone();
    await settled();
    expect(close).not.toHaveBeenCalled();
    expect(screen().name).toBe('book');
    tab.back();
    expect(screen().name).toBe('books');
  });

  it('may make way for the next one', async () => {
    const { cover, gone, screen, close } = await at('/book/w1');
    gone();
    const next = vi.fn();
    cover(next);
    await settled();
    tab.back();
    expect([next.mock.calls.length, close.mock.calls.length, screen().name]).toEqual([1, 0, 'book']);
    tab.back();
    expect(screen().name).toBe('books');
  });

  it.each([
    ['opens another screen', (r: Router) => r.go('/shelf/s1'), 'shelf', 'book'],
    ['replaces the screen', (r: Router) => r.go('/book/w2', { replace: true }), 'book', 'books'],
    ['leaves the screen', (r: Router) => r.goBack(), 'books', 'home'],
  ])('%s', async (_what, does, now, before) => {
    const router = await at('/book/w1');
    router.gone();
    does(router);
    await settled();
    expect(router.screen().name).toBe(now);
    tab.back();
    expect(router.screen().name).toBe(before);
  });

  it('does so too when it had already gone', async () => {
    const router = await at('/book/w1');
    router.gone();
    vi.stubGlobal('history', { ...history, state: null, go: () => setTimeout(() => tab.back(), 5) });
    await settled();
    router.go('/book/w2', { replace: true });
    await new Promise((next) => setTimeout(next, 15));
    expect(router.screen().params.id).toBe('w2');
    tab.back();
    expect(router.screen().name).toBe('books');
  });

  it('may have another on top, and back takes one at a time', async () => {
    const { cover, gone, close, screen } = await at('/book/w1');
    const top = vi.fn();
    const topGone = cover(top);
    tab.back();
    topGone();
    await settled();
    expect([top.mock.calls.length, close.mock.calls.length]).toEqual([1, 0]);
    tab.back();
    gone();
    await settled();
    expect([top.mock.calls.length, close.mock.calls.length, screen().name]).toEqual([1, 1, 'book']);
    tab.back();
    expect(screen().name).toBe('books');
  });

  it.each([
    ['close together', (r: Router) => r.gone(), 'book', 'books'],
    ['make way for another screen', (r: Router) => r.go('/shelf/s1'), 'shelf', 'book'],
    ['go with the screen that is replaced', (r: Router) => r.go('/lent', { replace: true }), 'lent', 'books'],
    ['go with the screen that is left', (r: Router) => r.goBack(), 'books', 'home'],
  ])('two of them %s', async (_what, does, now, before) => {
    const router = await at('/book/w1');
    router.cover(vi.fn())();
    const two = router.cover(vi.fn());
    does({ ...router, gone: () => (two(), router.gone()) });
    await settled();
    await settled();
    expect(router.screen().name).toBe(now);
    tab.back();
    expect(router.screen().name).toBe(before);
  });

  it('that opens while another is going gets its own step', async () => {
    const { cover, gone, screen, close } = await at('/book/w1');
    const go = history.go;
    let back = () => undefined as void;
    vi.stubGlobal('history', { ...history, state: null, go: (n: number) => (back = () => go(n)) });
    gone();
    await settled();
    const next = vi.fn();
    cover(next);
    back();
    tab.back();
    expect([next.mock.calls.length, close.mock.calls.length, screen().name]).toEqual([1, 0, 'book']);
  });

  it('that opens while something on the screen is let go gets its step where that ends', async () => {
    const { cover, go, letGo, screen } = await open();
    go('/explore');
    go('/explore?item=i1');
    const real = history.go;
    let back = () => undefined as void;
    vi.stubGlobal('history', { ...history, state: null, go: (n: number) => (back = () => real(n)) });
    letGo('/explore?unit=u1');
    const close = vi.fn();
    cover(close);
    back();
    tab.back();
    expect([close.mock.calls.length, tab.address]).toEqual([1, '/explore?unit=u1']);
    tab.back();
    expect(screen().name).toBe('home');
  });

  it('keeps what was noted under it', async () => {
    const { gone, note, screen, go } = await at('/wishes?add=Dune');
    note('/wishes');
    gone();
    await settled();
    go('/more');
    tab.back();
    expect([screen().name, screen().query.has('add')]).toEqual(['wishes', false]);
  });
});

describe('while one screen makes way for the next', () => {
  it('a finger on the page ends that, so the tap lands on what is there', async () => {
    const { go } = await open();
    let arrived = () => {};
    const page = { dataset: {} };
    const skipTransition = vi.fn();
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      documentElement: page,
      querySelector: () => null,
      startViewTransition: () => ({ ready: Promise.resolve(), skipTransition, finished: new Promise<void>((done) => (arrived = done)) }),
    });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const touch = (target: unknown) => window.dispatchEvent(Object.defineProperty(new Event('pointerdown'), 'target', { value: target }));
    go('/books');
    touch({}); // something that can be hit
    expect(skipTransition).not.toHaveBeenCalled();
    touch(page);
    expect(skipTransition).toHaveBeenCalledTimes(1);
    arrived();
    await new Promise((next) => setTimeout(next));
    touch(page);
    expect(skipTransition).toHaveBeenCalledTimes(1);
  });
});

describe('with less movement', () => {
  const goToBooks = async (reduce: boolean) => {
    const router = await open();
    const startViewTransition = vi.fn(() => ({ ready: Promise.resolve(), finished: Promise.resolve() }));
    vi.stubGlobal('document', { visibilityState: 'visible', documentElement: { dataset: {} }, querySelector: () => null, startViewTransition });
    vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
    router.go('/books');
    return { moved: startViewTransition.mock.calls.length, name: router.screen().name };
  };
  it('nothing slides when the phone asks for that', async () => {
    expect((await goToBooks(false)).moved).toBe(1);
    expect(await goToBooks(true)).toEqual({ moved: 0, name: 'books' });
  });
});

describe('the preview, which has no address of its own', () => {
  const preview = async (visited?: Visited[]) => {
    vi.stubEnv('MODE', 'demo');
    return open(visited);
  };

  it('leaves the address of the page around it alone', async () => {
    const { go, screen } = await preview([{ state: null, url: '/artifact/123' }]);
    expect(screen().name).toBe('home');
    go('/book/w1');
    expect(screen().name).toBe('book');
    expect(tab.address).toBe('/artifact/123');
  });
});
