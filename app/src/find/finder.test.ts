/// <reference types="node" />
// The black bookcase as its spines make it, and a photo of it from across the room, made months earlier with books that have moved since.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Eye } from './eye';
import { frontOf, shapeOf } from './front';
import { Finder } from './finder';
import { warped, type Grey } from './picture';
import { after, back, fit, put, scaled, type Pair, type Plane } from './plane';
import { hint } from './told';
import { Work, type Seen, type Told } from './work';

/** A PNG in grey, unpacked. */
function read(name: string): Grey {
  const file = readFileSync(new URL(`../../tests/find/${name}.png`, import.meta.url));
  const parts: Buffer[] = [];
  let [w, h] = [0, 0];
  for (let at = 8; at < file.length; ) {
    const [long, kind] = [file.readUInt32BE(at), file.toString('latin1', at + 4, at + 8)];
    if (kind === 'IHDR') [w, h] = [file.readUInt32BE(at + 8), file.readUInt32BE(at + 12)];
    if (kind === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + long));
    at += long + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const way = raw[y * (w + 1)];
    for (let x = 0; x < w; x++) {
      const [left, up, corner] = [x ? data[y * w + x - 1] : 0, y ? data[(y - 1) * w + x] : 0, x && y ? data[(y - 1) * w + x - 1] : 0];
      const p = left + up - corner;
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const guess = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][way];
      data[y * w + x] = (raw[y * (w + 1) + 1 + x] + guess) & 255;
    }
  }
  return { w, h, data };
}

const SIZE = { width: 2409.7, height: 2296.8 };
/** How the front lies in the photo, worked out beforehand with other means. */
const TRUE = [0.12072722, 0.0102232, 133.03502, -0.01164984, 0.14568162, 28.20763, -5.9600561e-5, 2.5514198e-5, 1];
const CORNERS: [number, number][] = [[0, 0], [2410, 0], [2410, 2297], [0, 2297]];
const off = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.max(...CORNERS.map(([x, y]) => Math.hypot(put(a, x, y)[0] - put(b, x, y)[0], put(a, x, y)[1] - put(b, x, y)[1])));

let front: Grey;
let photo: Grey;
beforeAll(() => {
  front = read('black-bookcase');
  photo = read('black-bookcase-seen');
});
const knowing = () => {
  const finder = new Finder();
  finder.learn({ id: 'black', ...SIZE, picture: front });
  return finder;
};

describe('finding a bookcase in the picture of the camera', () => {
  it('knows it at first sight, and stays with it while the phone moves', () => {
    const finder = knowing();
    const first = finder.see(photo)!;
    expect(first.id).toBe('black');
    expect(off(first.plane, TRUE)).toBeLessThan(8); // points; a book is some 4 thick here
    let last: Plane = first.plane;
    for (let n = 1; n < 24; n++) {
      // to the right and up, a little nearer each time and slowly round
      const [c, s, k] = [Math.cos(n / 250), Math.sin(n / 250), 1 + n / 120];
      const moved = after(Float64Array.of(k * c, -k * s, 5 * n - 100 * (k - 1), k * s, k * c, -3 * n - 60 * (k - 1), 0, 0, 1), scaled(1));
      const sight = finder.see(warped(photo, back(moved), photo.w, photo.h));
      expect(sight, `picture ${n}`).toBeDefined();
      last = sight!.plane;
      expect(off(last, after(moved, TRUE)), `picture ${n}`).toBeLessThan(11);
    }
    expect(finder.following).toBe(true);
  }, 30_000);

  it('stays with it when somebody walks up to it, from three metres to one', () => {
    const finder = knowing();
    const [x, y] = put(TRUE, 1200, 1100);
    expect(finder.see(photo)?.id).toBe('black');
    let [gone, longest] = [0, 0];
    for (let n = 1; n <= 60; n++) {
      const k = 3 / (3 - n / 30); // so much larger does it get, and the hand goes up and down with every step
      const step = Float64Array.of(k, 0, photo.w / 2 - k * x + 4 * Math.sin(n), 0, k, photo.h / 2 - k * y + 5 * Math.abs(Math.sin(n / 2)), 0, 0, 1);
      const to = n < 8 ? Float64Array.of(k, 0, (n / 8) * step[2], 0, k, (n / 8) * step[5], 0, 0, 1) : step;
      const sight = finder.see(warped(photo, back(to), photo.w, photo.h));
      gone = sight ? 0 : gone + 1;
      longest = Math.max(longest, gone);
      if (!sight) continue;
      const [a, b] = [put(sight.plane, 1200, 1100), put(after(to, TRUE), 1200, 1100)];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]) / k, `picture ${n}`).toBeLessThan(4); // points of the first picture; a book is some 4 thick
    }
    expect(longest).toBeLessThan(4); // a shake may cost a picture or three, no more
    expect(finder.following).toBe(true);
  }, 30_000);

  it('finds it back after a jerk of the hand', () => {
    const finder = knowing();
    finder.see(photo);
    const moved = Float64Array.of(1, 0, 130, 0, 1, -60, 0, 0, 1);
    expect(off(finder.see(warped(photo, back(moved), photo.w, photo.h))!.plane, after(moved, TRUE))).toBeLessThan(9);
  }, 30_000);

  it('never takes another bookcase for it', () => {
    const finder = knowing();
    const other = read('other-bookcase-seen');
    for (let n = 0; n < 7; n++) expect(finder.see(other)).toBeUndefined();
  }, 30_000);

  it('is certain of a book it knows the surroundings of', () => {
    const work = new Work();
    work.do({ do: 'learn', front: { id: 'black', ...SIZE, picture: front } });
    const shape = shapeOf({ box: [1000, 1300, 1030, 1500] })!;
    work.do({ do: 'want', wanted: { black: [shape] } });
    let seen: Seen | undefined;
    for (let n = 0; n < 12; n++) seen = work.do({ do: 'see', n, picture: photo });
    expect(seen).toMatchObject({ on: 'black', marks: [{ sure: true }] });
    const [x, y] = put(TRUE, 1015, 1400);
    const mark = seen!.marks[0].shape;
    expect(Math.hypot((mark[0][0] + mark[2][0]) / 2 - x, (mark[0][1] + mark[2][1]) / 2 - y)).toBeLessThan(5);

    // Another book in the same place on the list has to pass the test for itself.
    const sure = () => (work as unknown as { sure: Set<string> }).sure.size;
    expect(sure()).toBe(1);
    work.do({ do: 'want', wanted: { black: [shapeOf({ box: [300, 400, 330, 600] })!] } });
    expect(sure()).toBe(0);
  }, 30_000);
});

describe('when something fails', () => {
  const spines = (images: (string | undefined)[]) => {
    const items = images.map((image, n) => ({ id: `${n}`, shelf: 's', image, colour: '#777', box: [n * 30, 0, n * 30 + 30, 200] }));
    return [{ itemsOn: () => items }, { id: 'u', width: 300, height: 200, compartments: [{ id: 's', polygon: [] }] }] as unknown as Parameters<typeof frontOf>;
  };

  it('a front without its spines is not taken for the bookcase', async () => {
    const [library, unit] = spines(['a', 'b', 'c', undefined]);
    await expect(frontOf(library, unit, () => Promise.reject(new Error('offline')))).rejects.toThrow('3 of 3 spines');
    await expect(frontOf(library, unit, async (item) => (item.image === 'a' ? ({} as ImageBitmap) : undefined))).rejects.toThrow('2 of 3 spines');
  });

  it('nobody waits for an eye that has stopped', async () => {
    let worker!: { onmessage?: (event: unknown) => void; onerror?: (event: unknown) => void };
    vi.stubGlobal('Worker', class {
      constructor() {
        worker = this as typeof worker;
      }
      postMessage(what: { do: string }) {
        if (what.do === 'forget') queueMicrotask(() => worker.onmessage?.({ data: 'forget' }));
      }
      terminate() {}
    });
    const eye = new Eye();
    const picture = { w: 1, h: 1, data: new Float32Array(1) };
    const waits = eye.see(picture);
    await new Promise((done) => setTimeout(done, 20));
    worker.onerror!({ preventDefault() {}, message: 'out of memory' });
    expect(await waits).toMatchObject({ marks: [] });
    expect(eye.broken).toBe(true);
    expect(await eye.see(picture)).toMatchObject({ marks: [] });
    vi.unstubAllGlobals();
  });
});

describe('planes', () => {
  it('fits what lies in one plane, and goes back', () => {
    const pairs = CORNERS.map(([x, y]): Pair => [x, y, ...put(TRUE, x, y)]);
    expect(off(fit(pairs)!, TRUE)).toBeLessThan(0.01);
    expect(put(back(Float64Array.from(TRUE)), ...put(TRUE, 700, 900)).map(Math.round)).toEqual([700, 900]);
  });
});

describe('the shape of a book on the shelf', () => {
  it('is its box when it stands or lies straight', () => {
    expect(shapeOf({ box: [10, 20, 40, 220] })).toEqual([[10, 20], [40, 20], [40, 220], [10, 220]]);
    expect(shapeOf({ box: [10, 20, 210, 50], flat: true, lean: 3 })).toEqual([[10, 20], [210, 20], [210, 50], [10, 50]]);
    expect(shapeOf({})).toBeUndefined();
  });

  it('leans within its box when it leans', () => {
    const [a, b, c, d] = shapeOf({ box: [100, 100, 180, 300], lean: 15, size: [30, 199] })!;
    expect(a[0]).toBeGreaterThan(d[0] + 40); // the top is further to the right
    for (const [x, y] of [a, b, c, d]) expect(x > 99 && x < 181 && y > 99 && y < 301).toBe(true);
  });
});

describe('what is said about a picture', () => {
  const size = { w: 640, h: 360 };
  const mark = (x: number, y: number, sure = true): Told => ({ shape: [[x - 2, y - 9], [x + 2, y - 9], [x + 2, y + 9], [x - 2, y + 9]], near: 9, off: 4, sure });
  const seen = (on: string | undefined, ...marks: Told[]): Seen => ({ n: 1, on, marks });
  it('is where the book is, and how certain that is', () => {
    expect(hint(seen(undefined), size, 'a')).toEqual({ is: 'nothing' });
    expect(hint(seen('a', mark(300, 100)), size, 'a')).toEqual({ is: 'there', on: 'a', n: 0 });
    expect(hint(seen('a', mark(300, 100, false)), size, 'a')).toEqual({ is: 'about', on: 'a', n: 0 });
    expect(hint(seen('b'), size, 'a')).toEqual({ is: 'other', on: 'b' });
  });
  it('is which way to go when it is outside the picture', () => {
    expect(hint(seen('a', mark(800, 100)), size, 'a')).toMatchObject({ is: 'aside', way: [1, 0] });
    expect(hint(seen('a', mark(-200, -200)), size, 'a')).toMatchObject({ is: 'aside', way: [-1, -1] });
  });
  it('of two copies is about the one in view, and the one that is certain', () => {
    expect(hint(seen('a', mark(900, 100), mark(300, 100)), size, 'a')).toMatchObject({ is: 'there', n: 1 });
    expect(hint(seen('a', mark(200, 100, false), mark(300, 100)), size, 'a')).toMatchObject({ is: 'there', n: 1 });
  });
});
