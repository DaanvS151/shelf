import { describe, expect, it, vi } from 'vitest';
import { sheet, views } from './image';

interface Drawn {
  w: number;
  h: number;
}

/** A browser whose pictures are only a size: "28x205" is a picture of 28 by 205. Returns every canvas that was used. */
function browser() {
  const used: (Drawn & { width: number; height: number; parts: number[][] })[] = [];
  vi.stubGlobal('createImageBitmap', async (picture: Blob) => {
    const [width, height] = (await picture.text()).split('x').map(Number);
    return { width, height, close: () => {} };
  });
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = {
        width: 0, height: 0, parts: [] as number[][],
        getContext: () => ({ fillRect: () => {}, drawImage: (_from: unknown, ...at: number[]) => canvas.parts.push(at) }),
        toBlob: (done: (b: Blob) => void) => done(new Blob([`${canvas.width}x${canvas.height}`])),
      };
      used.push(canvas as unknown as (typeof used)[number]);
      return canvas;
    },
  });
  return used;
}

describe('the sheet with all spines of a bookcase', () => {
  const spines = (count: number, scale = 1) =>
    Array.from({ length: count }, (_, n) => {
      const [w, h] = [Math.round((60 + ((n * 37) % 90)) * scale), Math.round((500 + ((n * 91) % 260)) * scale)];
      return { id: `i${n}`, picture: new Blob([`${w}x${h}`]), longest: 200, w, h };
    });

  it.each([1, 40, 420])('has room for %i of them, each in its own place', async (count) => {
    browser();
    const books = spines(count);
    const { width, height, at } = await sheet(books);
    expect(Object.keys(at)).toHaveLength(count);
    expect(height).toBeLessThanOrEqual(4096); // what every phone can show
    const boxes = Object.values(at);
    for (const [x, y, w, h] of boxes) expect(x >= 0 && y >= 0 && x + w <= width && y + h <= height).toBe(true);
    boxes.forEach(([x, y, w, h], i) => {
      for (const [a, b, c, d] of boxes.slice(i + 1)) if (x < a + c && a < x + w && y < b + d && b < y + h) throw new Error('two spines overlap');
    });
  });

  it('keeps the shape of every spine, and no more detail than can be seen', async () => {
    browser();
    const books = spines(12);
    const { at } = await sheet(books);
    for (const { id, w, h, longest } of books) {
      const [, , wide, high] = at[id];
      expect(wide / high).toBeCloseTo(w / h, 1);
      expect(high).toBeLessThanOrEqual(1.6 * longest);
    }
  });
});

describe('a photo for reading', () => {
  const pieces = async (w: number, h: number, most = 4) => {
    browser();
    const picture = await createImageBitmap(new Blob([`${w}x${h}`]));
    return Promise.all((await views(picture, most)).map(async (p) => (await p.text()).split('x').map(Number)));
  };

  it('is shown whole first, and a large one closer in parts', async () => {
    expect(await pieces(1200, 900)).toEqual([[1200, 900]]);
    expect(await pieces(4000, 3000)).toHaveLength(4);
    expect(await pieces(3000, 4000)).toHaveLength(3);
    expect((await pieces(4000, 3000))[0]).toEqual([1500, 1125]);
  });

  it('is never shown in more pictures than are allowed', async () => {
    expect(await pieces(4000, 3000, 2)).toHaveLength(2);
    expect(await pieces(4000, 3000, 1)).toHaveLength(1);
  });

  it('has parts that overlap by more than a thick book, so no spine is cut in every one', async () => {
    const used = browser();
    await views(await createImageBitmap(new Blob(['4000x3000'])), 4);
    const spans = used.slice(1).map((c) => [c.parts[0][0], c.parts[0][0] + c.parts[0][2]]);
    expect(spans[0][0]).toBe(0);
    expect(spans.at(-1)![1]).toBe(4000);
    for (let n = 1; n < spans.length; n++) expect(spans[n - 1][1] - spans[n][0]).toBeGreaterThan(250); // 5 cm on a shelf of 80
  });
});
