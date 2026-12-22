import { beforeEach, describe, expect, it, vi } from 'vitest';

// Outside a component the hook only has to hand over the route of this moment.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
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
    ['/lens?ask=hello', 'lens', {}],
    ['/ask', 'ask', {}],
    ['/librarians', 'librarians', {}],
    ['/more', 'more', {}],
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

describe('with less movement', () => {
  const goToBooks = async (reduce: boolean) => {
    const router = await open();
    const startViewTransition = vi.fn(() => ({ finished: Promise.resolve() }));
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
