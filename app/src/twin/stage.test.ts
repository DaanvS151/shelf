import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../data/types';
import type { Solid } from './arrange';
import { Body } from './body';
import { plainRoom } from './plain';
import { picture } from './picture';
import { Stage, type Shown } from './stage';

vi.mock('./plain', () => ({ plainRoom: vi.fn(() => Promise.reject(new Error('the plain room'))) }));
vi.mock('./picture', () => ({ picture: vi.fn() }));
vi.mock('./hero', () => ({
  Hero: class {
    turn = 0;
    group = {};
    constructor(readonly book: unknown) {}
    follow = (before: { turn: number }) => (this.turn = before.turn);
    dispose = vi.fn();
  },
}));

/** The part of a stage that a test needs: nothing here can draw. */
const stage = (parts: object) =>
  Object.assign(Object.create(Stage.prototype), { scene: { add: () => {}, remove: () => {} }, wake: () => {}, leave: () => {}, release: () => {}, ...parts });

describe('the book in your hand', () => {
  const book = (title: string) => ({ solid: { id: 'b', size: [0.02, 0.2, 0.14], colour: '#445566', faceOut: false, item: {} as Item }, title, byline: '' });

  it('changes when somebody says what it is, and stays as it was turned', () => {
    const on = stage({ room: {}, body: new Body(), books: { poses: new Map([['b', {}]]), lightOf: () => 1, takeOut: vi.fn() } });
    on.choose(book('Not recognised yet'));
    const before = on.hero;
    before.turn = 2;
    on.choose(book('Not recognised yet'));
    expect(on.hero).toBe(before);
    on.choose(book('Born Free'));
    expect(on.hero.book.title).toBe('Born Free');
    expect(on.hero.turn).toBe(2);
    expect(before.dispose).toHaveBeenCalled();
    expect(on.books.takeOut).toHaveBeenCalledTimes(1);
  });
});

it('asks for one picture at a time, also when an ornament asked for one while the last was made', () => {
  const asked = new Set<number>();
  let n = 0;
  vi.stubGlobal('requestAnimationFrame', () => (asked.add(++n), n));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => asked.delete(id));
  const on = stage({ frame: 0, wake: Stage.prototype['wake'] });
  for (let time = 16; time < 160; time += 16) {
    on.frame = 0; // as every picture begins
    asked.clear();
    on.wake();
    on.goOn(time);
    expect(asked.size).toBe(1);
  }
  vi.unstubAllGlobals();
});

describe('what arrives late', () => {
  it('a slow sheet of spines doesn’t bring back how the shelves were before', async () => {
    let drop = (_: Error) => {};
    vi.mocked(picture).mockReturnValueOnce(new Promise((_, no) => (drop = no)));
    const on = stage({ room: {}, loading: new AbortController() });
    const first = on.refresh({ sheet: 'old' } as Shown);
    on.latest = { sheet: 'new' }; // the next change was drawn meanwhile
    drop(new Error('dropped'));
    expect(await first).toBe(false);
    expect(on.shown).toBeUndefined();
  });

  it('ornaments that were on their way stay away when others take their place', () => {
    const furnishing = new AbortController();
    stage({ furnishing, things: [], hooks: { table: () => {}, speak: () => {}, say: () => {} } }).unfurnish();
    expect(furnishing.signal.aborted).toBe(true);
  });
});

describe('a room', () => {
  const shown = { scene: 'loft', unit: {} } as Shown;
  const show = (answer: () => Promise<Response>) => {
    vi.stubGlobal('fetch', answer);
    return stage({ loading: new AbortController(), furnishing: new AbortController(), wish: 'day' }).show(shown);
  };

  it('is a plain one when nobody made it', async () => {
    await expect(show(async () => new Response('', { status: 404 }))).rejects.toThrow('the plain room');
    await expect(show(async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }))).rejects.toThrow('the plain room');
  });

  it('is not replaced by a plain one when the connection drops', async () => {
    vi.mocked(plainRoom).mockClear();
    vi.stubGlobal('addEventListener', () => {});
    await expect(show(() => Promise.reject(new TypeError('Failed to fetch')))).rejects.toThrow('Failed to fetch');
    await expect(show(async () => new Response('', { status: 502 }))).rejects.toThrow('502');
    expect(plainRoom).not.toHaveBeenCalled();
  });
});

describe('a room that nobody sees yet', () => {
  const unit = {} as Shown['unit'];
  const made = () => ({ room: { dispose: vi.fn(), group: {} }, furniture: { dispose: vi.fn() }, things: Promise.resolve() });

  it('is made once: the one that was expected is the one that is shown', async () => {
    const make = vi.fn(async (_: Shown, __: AbortSignal) => made());
    const on = stage({ loading: new AbortController(), furnishing: new AbortController(), make, clear: () => { throw new Error('so far') } });
    on.expect({ unit });
    await expect(on.show({ unit })).rejects.toThrow('so far');
    expect(make).toHaveBeenCalledTimes(1);
    await expect(on.show({ unit: {} })).rejects.toThrow('so far');
    expect(make).toHaveBeenCalledTimes(2);
    expect(make.mock.calls[0][1].aborted).toBe(true); // what was still coming for the first
  });

  it('goes away again when another is wanted', async () => {
    const [first, second] = [made(), made()];
    const make = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const on = stage({ make });
    on.expect({ unit });
    on.expect({ unit: {} });
    await vi.waitFor(() => expect(first.room.dispose).toHaveBeenCalled());
    expect(first.furniture.dispose).toHaveBeenCalled();
    expect(second.room.dispose).not.toHaveBeenCalled();
  });

  it('takes no copy of the screen to fade from', () => {
    const again = vi.fn();
    stage({ open: false, settle: { again }, canvas: { parentElement: {} } }).dissolve();
    expect(again).not.toHaveBeenCalled();
  });
});

describe('sharp spines', () => {
  it('are asked for where you will stop gliding, not for every book that passes', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const solids = Array.from({ length: 60 }, (_, n) => ({ id: `b${n}`, size: [0.03, 0.2, 0.14], item: {} }) as Solid);
    const look = vi.fn();
    const body = new Body();
    const lens = { width: 412, height: 860, top: 0, bottom: 0, right: 0, aim: 660 };
    Object.assign(body, { place: { width: 1.8, height: 2, outline: [[0, 0], [1.8, 0], [1.8, 2], [0, 2]], left: -1, right: 3, back: 4, ceiling: 2.6, slope: 0, sights: [], blocks: [], walls: [], marks: [], things: [], corners: [] }, now: lens, then: lens });
    body.toShelf(0.4, 1, 0.8);
    body.arrive();
    body.grab(300, 430, 0);
    for (let n = 1; n <= 5; n++) body.drag(300 - n * 16, 430, n * 16);
    body.drop(82);
    const on = stage({
      books: { solids, fineness: () => 500 },
      closeUps: { look },
      shown: { unit: { width: 1800, height: 2000 }, spine: (s: Solid) => `/${s.id}` },
      arrangement: { poses: new Map(solids.map((s, n) => [s.id, { x: n * 0.03, y: 0.9, roll: 0 }])) },
      sway: { side: 0, up: 0 },
      width: 412,
      height: 860,
      fingers: new Map(),
      insets: { top: 0, bottom: 0, right: 0 },
      rest: { top: 0, bottom: 0, right: 0 },
      free: () => 1,
      body,
    });
    for (let n = 0; n < 120; n++) on.move(1 / 60), on.lookCloser();
    expect(body.goal.x).toBeGreaterThan(0.6);
    const asked = look.mock.calls.map(([wanted]) => wanted.map((w: { id: string }) => w.id).sort().join());
    expect(asked[0]).not.toBe('');
    expect(new Set(asked).size).toBeLessThan(3); // it would be 19
  });
});
