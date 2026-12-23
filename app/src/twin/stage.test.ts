import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../data/types';
import type { Solid } from './arrange';
import { plainRoom } from './plain';
import { picture } from './room';
import { Stage, type Shown } from './stage';

vi.mock('./plain', () => ({ plainRoom: vi.fn(() => Promise.reject(new Error('the plain room'))) }));
vi.mock('./room', async (original) => ({ ...(await original<object>()), picture: vi.fn() }));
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
  Object.assign(Object.create(Stage.prototype), { scene: { add: () => {}, remove: () => {} }, wake: () => {}, leave: () => {}, release: () => {}, within: (v: object) => v, orbit: {}, speed: {}, ...parts });

describe('the book in your hand', () => {
  const book = (title: string) => ({ solid: { id: 'b', size: [0.02, 0.2, 0.14], colour: '#445566', faceOut: false, item: {} as Item }, title, byline: '' });

  it('changes when somebody says what it is, and stays as it was turned', () => {
    const on = stage({ room: {}, books: { poses: new Map([['b', {}]]), lightOf: () => 1, takeOut: vi.fn() } });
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
    await expect(show(() => Promise.reject(new TypeError('Failed to fetch')))).rejects.toThrow('Failed to fetch');
    await expect(show(async () => new Response('', { status: 502 }))).rejects.toThrow('502');
    expect(plainRoom).not.toHaveBeenCalled();
  });
});

describe('sharp spines', () => {
  it('are asked for where you will stop gliding, not for every book that passes', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const solids = Array.from({ length: 60 }, (_, n) => ({ id: `b${n}`, size: [0.03, 0.2, 0.14], item: {} }) as Solid);
    const look = vi.fn();
    const on = stage({
      books: { solids, fineness: () => 500 },
      closeUps: { look },
      shown: { unit: { width: 1800, height: 2000 }, spine: (s: Solid) => `/${s.id}` },
      arrangement: { poses: new Map(solids.map((s, n) => [s.id, { x: n * 0.03, y: 0.1, roll: 0 }])) },
      fov: 60,
      sway: { yaw: 0, pitch: 0 },
      height: 860,
      halfWide: () => 0.27,
      halfTall: () => 0.5,
      fingers: new Map(),
      insets: {},
      rest: {},
      goal: { x: 0.2, y: 0.1, z: 0, d: 0.5, yaw: 0, pitch: 0 },
      view: { x: 0.2, y: 0.1, z: 0, d: 0.5, yaw: 0, pitch: 0 },
      speed: { x: 1.2, y: 0 },
    });
    for (let n = 0; n < 120; n++) on.move(1 / 60), on.lookCloser();
    expect(on.goal.x).toBeGreaterThan(0.45);
    const asked = look.mock.calls.map(([wanted]) => wanted.map((w: { id: string }) => w.id).sort().join());
    expect(asked[0]).not.toBe('');
    expect(new Set(asked).size).toBeLessThan(3); // it would be 19
  });
});
