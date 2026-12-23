/** A photo that Claude reads: everything that can happen to an answer on its way here. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { written } from './claude';
import { readPhoto, type Read } from './reading';

type Answer = (told: { onText: (u: { text: string }) => void; signal: AbortSignal; prompt: string }) => Promise<{ text: string; truncated: boolean }>;
const book = (title: string, x = 0) => ({ kind: 'book', title, text: title, confidence: 0.9, box: [x, 100, x + 40, 900] });
const ORDER = ['Dune', 'Emma', 'Stoner'];
const all = (...titles: string[]) => JSON.stringify({ items: titles.map((t) => book(t, (ORDER.indexOf(t) + 1) * 50)) });
const whole = (text: string) => ({ text, truncated: false });

let asked: string[];
function claude(...answers: Answer[]) {
  asked = [];
  const sample = Object.assign(
    async (prompt: string, { onText, signal }: { onText: (u: { text: string }) => void; signal: AbortSignal }) => {
      asked.push(prompt);
      return answers.shift()!({ onText, signal, prompt });
    },
    { limits: async () => ({ images: { maxCount: 5 } }) },
  );
  vi.stubGlobal('window', { claude: { use: async () => sample } });
}
/** The pauses between tries pass at once. */
async function read(sofar?: (r: Read[]) => void) {
  let over = false;
  const reading = readPhoto(new Blob(['photo']), 'Read the spines.', () => 'picture', new AbortController(), sofar).finally(() => (over = true));
  reading.catch(() => undefined);
  while (!over) await vi.advanceTimersByTimeAsync(1000);
  return reading;
}
const titles = (r: Read[]) => r.map((s) => s.book?.title);

beforeEach(() => {
  vi.useFakeTimers();
  const some = () => ({ data: new Uint8ClampedArray(256) });
  const pen = { drawImage: () => {}, putImageData: () => {}, getImageData: some, createImageData: some };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, toBlob: (done: (b: Blob) => void) => done(new Blob(['cut out'])) }) });
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1600, height: 1200, close: () => {} }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('what has been written of a list', () => {
  it('is every item that is complete', () => {
    const text = all('Dune', 'Emma');
    expect(written(text.slice(0, -20))).toMatchObject([{ title: 'Dune' }]);
    expect(written(`Here it is:\n\`\`\`json\n${text}\n\`\`\``)).toHaveLength(2);
  });
  it('also with brackets and quotes in a title', () => {
    expect(written(all('The "}]" of {it}', 'C:\\'))).toMatchObject([{ title: 'The "}]" of {it}' }, { title: 'C:\\' }]);
  });
  it('is nothing when there is no list', () => {
    expect(written('I see no shelf here.')).toEqual([]);
    expect(written('{"items":[]}')).toEqual([]);
  });
});

describe('reading a photo', () => {
  it('tells what has been read while Claude is still writing', async () => {
    const text = all('Dune', 'Emma', 'Stoner');
    claude(async ({ onText }) => {
      for (let n = 10; n < text.length; n += 25) onText({ text: text.slice(0, n) });
      return whole(text);
    });
    const heard: number[] = [];
    expect(titles(await read((r) => heard.push(r.length)))).toEqual(['Dune', 'Emma', 'Stoner']);
    expect(heard).toEqual([1, 2, 3]);
  });

  it('goes on where an answer was cut short', async () => {
    claude(async () => ({ text: all('Dune', 'Emma', 'Stoner').slice(0, -30), truncated: true }), async () => whole(all('Emma', 'Stoner'))); // one twice
    expect(titles(await read())).toEqual(['Dune', 'Emma', 'Stoner']);
    expect(asked[0]).not.toContain('already');
    expect(asked[1]).toContain('You have listed 2 items of this photo already');
  });

  it('and where the connection broke', async () => {
    claude(
      async () => { throw { code: 'upstream_error', text: all('Dune', 'Emma').slice(0, -30) }; },
      async () => whole(all('Emma')),
    );
    expect(titles(await read())).toEqual(['Dune', 'Emma']);
  });

  it('takes an empty shelf for an answer, and a talk for none', async () => {
    claude(async () => whole('{"items":[]}'));
    expect(await read()).toEqual([]);
    claude(async () => whole('What a nice shelf!'), async () => whole(all('Dune')));
    expect(titles(await read())).toEqual(['Dune']);
  });

  it('does not keep asking when the account has reached its limit', async () => {
    claude(async () => { throw { code: 'rate_limited', reason: 'usage_limit' }; });
    await expect(read()).rejects.toThrow('You have reached the limit of your Claude account');
    expect(asked).toHaveLength(1);
  });

  it('gives up after three tries', async () => {
    const down: Answer = async () => { throw { code: 'upstream_error' }; };
    claude(down, down, down);
    await expect(read()).rejects.toThrow('Claude didn’t answer');
    expect(asked).toHaveLength(3);
  });

  it('waits for a connection as long as it takes, and that is no try', async () => {
    const line = { onLine: false };
    vi.stubGlobal('navigator', line);
    claude(async () => whole(all('Dune')));
    const page = Object.assign(new EventTarget(), window);
    vi.stubGlobal('window', page);
    const waits: boolean[] = [];
    const reading = readPhoto(new Blob(['photo']), 'Read the spines.', () => 'picture', new AbortController(), undefined, (w) => waits.push(w));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect([waits, asked]).toEqual([[true], []]);
    line.onLine = true;
    page.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(titles(await reading)).toEqual(['Dune']);
    expect(waits).toEqual([true, false]);
  });

  it('speaks of the photo when Claude would rather not', async () => {
    claude(async () => { throw { code: 'refused' }; });
    await expect(read()).rejects.toThrow('couldn’t use this photo');
  });
});

describe('a book at a slant', () => {
  const PHOTO = { width: 1600, height: 1200 };
  const [THICK, LONG] = [80, 520];
  /** Where a point of the photo is on a book in the middle of it that is turned this far: from its left side (0 to 1), and from its head. */
  const onBook = (x: number, y: number, turned: number) => {
    const a = (turned * Math.PI) / 180;
    const [dx, dy] = [x - 800, y - 600];
    return [(dx * Math.cos(a) + dy * Math.sin(a)) / THICK + 0.5, (dy * Math.cos(a) - dx * Math.sin(a)) / LONG + 0.5];
  };
  const cornersAt = (turned: number) => {
    const a = (turned * Math.PI) / 180;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [
      ((800 + (u * THICK * Math.cos(a) - v * LONG * Math.sin(a)) / 2) / PHOTO.width) * 1000,
      ((600 + (u * THICK * Math.sin(a) + v * LONG * Math.cos(a)) / 2) / PHOTO.height) * 1000,
    ]);
  };

  /** What is cut out of a photo in which every colour says which part of the book it is: from its left side, and from its head. */
  async function cutOut(turned: number, raw: object) {
    const made: { width: number; height: number; data: Uint8ClampedArray }[] = [];
    vi.stubGlobal('createImageBitmap', async () => ({ ...PHOTO, close: () => {} }));
    vi.stubGlobal('document', {
      createElement: () => {
        let [left, top] = [0, 0];
        const canvas = {
          width: 0, height: 0,
          getContext: () => ({
            drawImage: (_from: unknown, x: number, y: number) => void ([left, top] = [x, y]),
            createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
            putImageData: ({ data }: { data: Uint8ClampedArray }) => made.push({ width: canvas.width, height: canvas.height, data }),
            getImageData: (_x: number, _y: number, w: number, h: number) => {
              const data = new Uint8ClampedArray(w * h * 4);
              for (let n = 0; n < w * h; n++) data.set(onBook(left + (n % w) + 0.5, top + Math.floor(n / w) + 0.5, turned).map((v) => v * 255), n * 4);
              return { data };
            },
          }),
          toBlob: (done: (b: Blob) => void) => done(new Blob(['cut out'])),
        };
        return canvas;
      },
    });
    claude(async () => whole(JSON.stringify({ items: [{ kind: 'book', title: 'Dune', confidence: 0.9, ...raw }] })));
    const [seen] = await read() as unknown as [Read];
    const [{ width, height, data }] = made;
    const at = (x: number, y: number) => [...data.slice((Math.floor(y * height) * width + Math.floor(x * width)) * 4).slice(0, 2)].map((v) => Math.round((v / 255) * 10) / 10);
    return { seen, width, height, at };
  }

  it('is asked for by its corners, in few words', async () => {
    claude(async () => whole(all('Dune')));
    await read();
    expect(asked[0]).toMatch(/isn't straight up or level[^]*"corners" instead of "box"/);
    expect(asked[0]).not.toContain('"lean"');
    expect(asked[0].length).toBeLessThan(2100);
  });

  it.each([10, 30, 44, -10, -30, -44])('is cut out along its spine and upright: turned %i degrees', async (turned) => {
    const { seen, width, height, at } = await cutOut(turned, { corners: cornersAt(turned) });
    expect(seen).toMatchObject({ flat: false, lean: turned });
    expect([width, height]).toEqual([THICK, LONG]);
    expect([at(0.1, 0.1), at(0.9, 0.1), at(0.9, 0.9), at(0.1, 0.9)]).toEqual([[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]);
  });

  it.each([60, 80, 100, -60, -80, -100])('is cut out along its spine and level when it lies more than it stands: turned %i degrees', async (turned) => {
    const { seen, width, height, at } = await cutOut(turned, { corners: cornersAt(turned) });
    expect(seen).toMatchObject({ flat: true, lean: turned > 0 ? turned - 90 : turned + 90 });
    expect([width, height]).toEqual([LONG, THICK]);
    // As it lies: with its head to the right its left side is on top.
    const [a, b] = turned > 0 ? [0.1, 0.9] : [0.9, 0.1];
    expect([at(0.1, 0.1), at(0.9, 0.1), at(0.9, 0.9), at(0.1, 0.9)]).toEqual([[a, b], [a, a], [b, a], [b, b]]);
  });

  it('is cut out like that from an answer that only says how far it leans', async () => {
    const [x, y] = [0, 1].map((n) => cornersAt(30).filter((_, k) => k % 2 === n));
    const { seen, height, at } = await cutOut(30, { lean: 30, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] });
    expect(seen).toMatchObject({ lean: 30 });
    expect(seen.corners).toBeUndefined();
    expect(height).toBe(LONG);
    expect([at(0.1, 0.1), at(0.9, 0.9)]).toEqual([[0.1, 0.1], [0.9, 0.9]]);
  });

  it('is not read twice when an answer was cut short', async () => {
    const leaning = (title: string, by: number) => ({ kind: 'book', title, text: title, confidence: 0.9, corners: cornersAt(30).map((v, n) => (n % 2 ? v : v + by)) });
    const [dune, emma] = [leaning('Dune', 0), leaning('Emma', 60)];
    claude(async () => ({ text: JSON.stringify({ items: [dune, emma] }).slice(0, -3), truncated: true }), async () => whole(JSON.stringify({ items: [dune, emma] })));
    expect(titles(await read())).toEqual(['Dune', 'Emma']);
    expect(asked[1]).toContain('"corners":[');
  });
});
