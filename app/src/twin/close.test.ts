import type { Texture, Vector2, WebGLRenderer } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Books, Place } from './books';
import { CloseUps, layOut, type Wanted } from './close';

const book = (id: string, wide: number, high: number): Wanted => ({ id, url: `/${id}`, size: [wide, high] });

/** The same for each run, but as mixed as a real shelf. */
const shelf = (count: number) =>
  Array.from({ length: count }, (_, n) => (n % 3 ? book(`b${n}`, 0.015 + (n % 7) * 0.006, 0.18 + (n % 5) * 0.02) : book(`b${n}`, 0.2 + (n % 4) * 0.01, 0.02 + (n % 6) * 0.005)));

describe('the sheet for close by', () => {
  it('gives every book a place of its own, inside its half', () => {
    const spots = layOut(shelf(90), 6000);
    expect(spots.map((s) => s.id)).toEqual(shelf(90).map((s) => s.id));
    for (const [n, a] of spots.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(2);
      expect(a.y).toBeGreaterThanOrEqual(2);
      expect(a.x + a.w).toBeLessThanOrEqual(2046);
      expect(a.y + a.h).toBeLessThanOrEqual(2046);
      for (const b of spots.slice(n + 1)) expect(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y).toBe(true);
    }
  });

  it('is as fine as was asked for when there is room', () => {
    const [spot] = layOut([book('a', 0.03, 0.2)], 5000);
    expect([spot.w, spot.h]).toEqual([150, 1000]);
  });

  it('is never finer than the pictures themselves', () => {
    expect(layOut([book('a', 0.03, 0.2)], 50_000)[0].h).toBe(1280);
  });

  it('keeps the shape of a book when many have to share the room', () => {
    for (const [n, s] of layOut(shelf(90), 6000).entries()) {
      const [w, h] = shelf(90)[n].size;
      expect(Math.abs(s.w / s.h / (w / h) - 1)).toBeLessThan(0.06);
    }
  });

  it('has nothing to do without books', () => {
    expect(layOut([], 5000)).toEqual([]);
  });
});

describe('spines for close by', () => {
  const books = Array.from({ length: 13 }, (_, n) => book(`b${n}`, 0.02 + (n % 5) * 0.004, 0.18 + n * 0.005));
  /** Pictures that don't arrive, or fail to. */
  const slow = new Set<string>();
  const failing = new Set<string>();
  /** Where each book is shown from, and what was painted on the sheet. */
  const shown = new Map<string, Place>();
  let painted: { name: string; x: number; y: number; w: number; h: number }[] = [];
  let asked = 0;
  let wire: EventTarget;
  let closeUps: CloseUps;

  /** The books that are shown sharp, each with whose picture it is. */
  const seen = () =>
    [...shown].map(([id, [x, y, w, h]]) => {
      const [at, up] = [(x + w / 2) * 4096, (y + h / 2) * 2048];
      return [id, painted.findLast((p) => at > p.x && at < p.x + p.w && up > p.y && up < p.y + p.h)?.name];
    });
  const names = (from: number, to: number) => books.slice(from, to).map((b) => b.id);
  const all = (from: number, to: number) => names(from, to).map((id) => [id, id]);
  const look = (from: number, to: number) => closeUps.look(books.slice(from, to), 4000);
  const shows = (from: number, to: number) => vi.waitFor(() => expect(seen()).toEqual(expect.arrayContaining(all(from, to))));

  beforeEach(() => {
    [slow, failing, shown].forEach((all) => all.clear());
    [painted, asked, wire] = [[], 0, new EventTarget()];
    vi.stubGlobal('addEventListener', wire.addEventListener.bind(wire));
    vi.stubGlobal('fetch', async (url: string, { signal }: { signal: AbortSignal }) => {
      asked++;
      const name = url.slice(1);
      if (failing.has(name)) throw new TypeError('Failed to fetch');
      if (slow.has(name)) await new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
      return new Response(name);
    });
    vi.stubGlobal('createImageBitmap', async (blob: Blob, { resizeWidth: w, resizeHeight: h }: { resizeWidth: number; resizeHeight: number }) => ({ name: await blob.text(), w, h, close: () => {} }));
    const renderer = {
      initRenderTarget: () => (painted = []),
      copyTextureToTexture: (from: Texture, _to: Texture, _all: null, { x, y }: Vector2) => {
        const { name, w, h } = from.image as { name: string; w: number; h: number };
        painted.push({ name, x, y, w, h });
      },
    };
    const shelf = { fineness: () => 1000, closer: (id: string, place?: Place) => (place ? shown.set(id, place) : shown.delete(id)) };
    closeUps = new CloseUps(renderer as unknown as WebGLRenderer, shelf as unknown as Books, () => expect(seen().filter(([id, name]) => id !== name)).toEqual([]));
  });

  it('are always of the book they are on, also when you go on before all have arrived', async () => {
    look(0, 10);
    await shows(0, 10);
    slow.add('b10');
    look(1, 11);
    await vi.waitFor(() => expect(painted).toHaveLength(10 + 9));
    slow.clear();
    names(2, 5).forEach((id) => slow.add(id));
    look(2, 13); // the last is the tallest, and comes where another was
    await vi.waitFor(() => expect(seen()).toContainEqual(['b12', 'b12']));
    expect(seen().sort()).toEqual(all(0, 13).sort());
  });

  it('are not fetched again when you turn back halfway', async () => {
    look(0, 10);
    await shows(0, 10);
    slow.add('b11');
    look(1, 12);
    await vi.waitFor(() => expect(painted).toHaveLength(10 + 10));
    const before = asked;
    look(0, 10);
    slow.clear();
    look(0, 10);
    expect(asked).toBe(before);
    await shows(0, 10);
  });

  it('arrive when others fail, and those that failed come once the connection is back', async () => {
    names(0, 6).forEach((id) => failing.add(id));
    look(0, 12);
    await shows(6, 12);
    await vi.waitFor(() => expect(asked).toBe(12));
    await new Promise((go) => setTimeout(go));
    look(0, 12);
    expect(asked).toBe(12); // not at every drawing
    failing.clear();
    wire.dispatchEvent(new Event('online'));
    await shows(0, 12);
    expect(asked).toBe(18);
  });

  it('are asked for again by themselves', async () => {
    vi.useFakeTimers();
    failing.add('b3');
    look(0, 12);
    await vi.advanceTimersByTimeAsync(1000);
    expect(seen()).toHaveLength(11);
    await vi.advanceTimersByTimeAsync(2000);
    expect(asked).toBe(13);
    failing.clear();
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen()).toHaveLength(12);
    vi.useRealTimers();
  });

  it('are made again when the browser took the sheet away', async () => {
    look(0, 10);
    await shows(0, 10);
    closeUps.again();
    expect(seen()).toEqual([]);
    look(0, 10);
    await shows(0, 10);
  });
});
