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
  const pen = { drawImage: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(256) }) };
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
