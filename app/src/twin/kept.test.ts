import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Library } from '../data/library';
import type { Unit } from '../data/types';
import type { Hooks, Stage } from './stage';

const api = { spines: vi.fn(), keepView: vi.fn() };
const refresh = vi.fn(async () => {});
class HttpError extends Error {}
vi.mock('../api', () => ({ api, HttpError, picture: (name: string) => `/media/${name}` }));
vi.mock('../data/store', () => ({ refresh }));
vi.mock('../lib/view', () => ({ STILL: {}, contents: (l: { books: string }, u: Unit) => u.id + l.books, markOf: (l: { books: string }) => `mark of ${l.books}` }));

const library = (books = 'emma') => ({ books }) as unknown as Library;
const unit = (id: string, view?: Unit['view']) => ({ id, view }) as Unit;
const nothing = {} as Hooks;

/** A stage that draws nothing, and says what it was asked. */
class Drawing {
  lost = false;
  time = 'day';
  hooks = nothing;
  expect = vi.fn();
  show = vi.fn(async () => true);
  refresh = vi.fn(async () => true);
  sleep = vi.fn();
  told = () => ({ pictures: 0, quality: 'all of it' });
  dispose = vi.fn();
  resume = (hooks: Hooks) => void (this.hooks = hooks);
  portrait = vi.fn(() => ({ toBlob: (done: (b: Blob) => void) => done(new Blob(['a picture'])) }));
}
const Made = Drawing as unknown as typeof Stage;
const settled = () => new Promise((done) => setTimeout(done));

let kept: typeof import('./kept');
const open = () => {
  const mine = kept.take(nothing, Made);
  return { mine, stage: mine.stage as unknown as Drawing };
};

beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubGlobal('document', { createElement: () => ({ remove: vi.fn() }) });
  api.spines.mockResolvedValue({ image: 'sheet.webp', at: { a: [0, 0, 1, 1] } });
  api.keepView.mockResolvedValue({});
  kept = await import('./kept');
});

describe('the one room', () => {
  it('goes from screen to screen, and is drawn once', async () => {
    const home = open();
    const drawing = kept.showUnit(home.mine, library(), unit('blue'), true);
    kept.leave(home.mine); // tapped before it was ready
    const explore = open();
    expect(explore.mine).toBe(home.mine);
    expect(await Promise.all([drawing, kept.showUnit(explore.mine, library(), unit('blue'), true)])).toEqual([true, true]);
    expect(explore.stage.show).toHaveBeenCalledTimes(1);
    expect(kept.standsThere('blue')).toBe(true);
    expect(kept.lately.unit).toBe('blue');
  });

  it('shows the bookcase that was asked for last', async () => {
    const { mine, stage } = open();
    const [first, second] = [kept.showUnit(mine, library(), unit('blue'), false), kept.showUnit(mine, library(), unit('loft'), false)];
    expect([await first, await second]).toEqual([false, true]);
    expect(stage.show).toHaveBeenCalledTimes(1);
    expect(kept.standsThere('blue')).toBe(false);
    await kept.showUnit(mine, library('dune'), unit('loft'), false);
    expect(stage.refresh).toHaveBeenCalledTimes(1); // the same room with other books
  });

  it('has its files on their way while its spines are still coming, and not again for other books', async () => {
    const { mine, stage } = open();
    const blue = { ...unit('blue'), appearance: { scene: 'blue-room' } } as Unit;
    let come!: (sheet: undefined) => void;
    api.spines.mockImplementationOnce(() => new Promise((done) => (come = done)));
    const there = kept.showUnit(mine, library(), blue, false);
    expect(stage.expect.mock.calls).toEqual([[expect.objectContaining({ unit: blue, scene: 'blue-room' })]]);
    expect(stage.show).not.toHaveBeenCalled();
    come(undefined);
    await there;
    await kept.showUnit(mine, library('dune'), blue, false);
    expect(stage.expect).toHaveBeenCalledTimes(1);
  });

  it('is finished when pictures of its books arrive meanwhile, and only then gets those', async () => {
    const { mine, stage } = open();
    let finish!: (whole: boolean) => void;
    stage.show.mockImplementationOnce(() => new Promise((done) => (finish = done)));
    const all = ['', 'e', 'em', 'emma'].map((books) => kept.showUnit(mine, library(books), unit('blue'), false));
    await settled();
    expect([stage.show.mock.calls.length, stage.refresh.mock.calls.length]).toEqual([1, 0]);
    finish(true);
    expect(await Promise.all(all)).toEqual([false, false, false, true]);
    expect([stage.show.mock.calls.length, stage.refresh.mock.calls.length]).toEqual([1, 1]); // with what came last
    expect(kept.standsThere('blue')).toBe(true);
  });

  it('is made after all when that failed while pictures arrived', async () => {
    const { mine, stage } = open();
    stage.show.mockRejectedValueOnce(new Error('502'));
    const first = kept.showUnit(mine, library(), unit('blue'), false);
    expect(await Promise.all([first, kept.showUnit(mine, library('dune'), unit('blue'), false)])).toEqual([false, true]);
    expect([stage.show.mock.calls.length, stage.refresh.mock.calls.length]).toEqual([2, 0]);
  });

  it('is not there yet while the one before still stands in it', async () => {
    const { mine, stage } = open();
    await kept.showUnit(mine, library(), unit('blue'), false);
    const rests = vi.fn();
    kept.wake(mine, { ...nothing, rests });
    const coming = kept.showUnit(mine, library(), unit('loft'), false);
    stage.hooks.rests!();
    expect(rests).not.toHaveBeenCalled();
    await coming;
    stage.hooks.rests!();
    expect(rests).toHaveBeenCalledTimes(1);
  });

  it('tries again what failed, and what came without its pictures', async () => {
    const { mine, stage } = open();
    stage.show.mockRejectedValueOnce(new Error('502'));
    await expect(kept.showUnit(mine, library(), unit('blue'), false)).rejects.toThrow('502');
    api.spines.mockRejectedValueOnce(new Error('offline'));
    expect(await kept.showUnit(mine, library(), unit('blue'), false)).toBe(true);
    await kept.showUnit(mine, library(), unit('blue'), false);
    expect([stage.show.mock.calls.length, stage.refresh.mock.calls.length]).toEqual([2, 1]);
  });

  it('is made anew when the browser took the drawing board away', () => {
    const { mine, stage } = open();
    stage.lost = true;
    expect(kept.room()).toBeUndefined();
    expect(stage.dispose).toHaveBeenCalled();
    expect(open().mine).not.toBe(mine);
  });
});

describe('the picture of the first screen', () => {
  const rest = async (at: Unit, books = 'emma') => {
    const { mine, stage } = open();
    await kept.showUnit(mine, library(books), at, false);
    stage.hooks.rests!();
    await settled();
    return stage;
  };

  it('is made once, when other books stand there than in the one we have', async () => {
    const stage = await rest(unit('blue', { day: { image: 'old', of: 'mark of dune' } }));
    stage.hooks.rests!();
    expect(api.keepView.mock.calls).toEqual([['blue', 'day', expect.any(Blob), 'mark of emma']]);
    await settled();
    expect(refresh).toHaveBeenCalledTimes(1);
    stage.time = 'evening';
    stage.hooks.rests!();
    expect(api.keepView).toHaveBeenLastCalledWith('blue', 'evening', expect.any(Blob), 'mark of emma');
  });

  it('is made again when a book comes back to where it was', async () => {
    const { mine, stage } = open();
    for (const books of ['emma', 'dune', 'emma', 'emma']) {
      await kept.showUnit(mine, library(books), unit('blue', { day: { image: 'x', of: 'mark of emma' } }), false);
      stage.hooks.rests!();
    }
    expect(api.keepView.mock.calls.map(([, , , of]) => of)).toEqual(['mark of dune', 'mark of emma']);
  });

  it('is left alone when it is right, or when pictures of books are missing', async () => {
    await rest(unit('blue', { day: { image: 'x', of: 'mark of emma' } }));
    api.spines.mockRejectedValueOnce(new Error('offline'));
    const stage = await rest(unit('loft'));
    expect(stage.portrait).not.toHaveBeenCalled();
  });

  it('is sent again after the connection was gone, but not when it was refused', async () => {
    api.keepView.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockRejectedValueOnce(new HttpError('409'));
    const stage = await rest(unit('blue'));
    for (let n = 0; n < 2; n++) stage.hooks.rests!(), await settled();
    expect(api.keepView).toHaveBeenCalledTimes(2);
  });
});
