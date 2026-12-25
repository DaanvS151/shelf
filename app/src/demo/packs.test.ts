import { describe, expect, it, vi } from 'vitest';
import { picture } from '../api';
import { ask, askAhead, dataAt, full, keepPicture, open, pictureData, pictureUrl, stock } from './packs';

/** A pack as backend preview.py writes it: the length of the index, the index, the pictures one after another. */
function pack(pictures: Record<string, [bytes: number[], type: string]>): ArrayBuffer {
  const index: Record<string, [number, number, string]> = {};
  const data: number[] = [];
  for (const [name, [bytes, type]] of Object.entries(pictures)) {
    index[name] = [data.length, bytes.length, type];
    data.push(...bytes);
  }
  const text = new TextEncoder().encode(JSON.stringify(index));
  const all = new Uint8Array(4 + text.length + data.length);
  new DataView(all.buffer).setUint32(0, text.length, true);
  all.set(text, 4);
  all.set(data, 4 + text.length);
  return all.buffer;
}
const bytes = async (picture?: Blob) => picture && [...new Uint8Array(await picture.arrayBuffer())];

describe('the pictures of the preview', () => {
  it('come out of their pack as they went in', async () => {
    vi.stubGlobal('fetch', async () => new Response(pack({ 'covers/émile.jpg': [[1, 2, 3], 'image/jpeg'], 'spines/b.png': [[4, 5], 'image/png'] })));
    await open('./data/covers.bin');
    expect(await bytes(pictureData('covers/émile.jpg'))).toEqual([1, 2, 3]);
    expect(await bytes(pictureData('spines/b.png'))).toEqual([4, 5]);
    expect(pictureData('spines/b.png')?.type).toBe('image/png');
  });

  it('have one address each, so a list does not flicker, and can be read back from it', async () => {
    keepPicture('preview/1', new Blob([new Uint8Array([7])], { type: 'image/jpeg' }));
    const url = pictureUrl('preview/1');
    expect(url).toMatch(/^blob:/);
    expect(pictureUrl('preview/1')).toBe(url);
    expect(await bytes(await dataAt(url))).toEqual([7]);
  });

  it('are an empty picture as long as they have not arrived, and their own afterwards', () => {
    const before = pictureUrl('preview/late');
    expect(before).toMatch(/^data:image/);
    keepPicture('preview/late', new Blob([new Uint8Array([8])]));
    expect(pictureUrl('preview/late')).not.toBe(before);
  });

  it('are there one by one while their pack is still coming', async () => {
    const whole = new Uint8Array(pack({ 'one.webp': [[1, 2], 'image/webp'], 'two.webp': [[3, 4, 5], 'image/webp'] }));
    let send!: ReadableStreamDefaultController<Uint8Array>;
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start: (c) => void (send = c) })));
    const coming = open('./data/small.bin');
    await vi.waitFor(() => expect(send).toBeDefined());
    for (const byte of whole.subarray(0, whole.length - 2)) send.enqueue(Uint8Array.of(byte));
    await vi.waitFor(async () => expect(await bytes(pictureData('one.webp'))).toEqual([1, 2]));
    expect(pictureData('two.webp')).toBeUndefined();
    send.enqueue(whole.subarray(whole.length - 2));
    send.close();
    await coming;
    expect(await bytes(pictureData('two.webp'))).toEqual([3, 4, 5]);
  });

  it('come in full when somebody looks at them, once for all that ask, and again when that failed', async () => {
    const asked: string[] = [];
    let works = false;
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      if (url.endsWith('full-7.bin') && !works) throw new TypeError('Failed to fetch');
      return new Response(pack({ 'spines/big.webp': [url.includes('full') ? [1, 2, 3, 4] : [1], 'image/webp'] }));
    });
    await open('./data/small.bin');
    stock({ 'spines/big.webp': 7 });
    const url = pictureUrl('spines/big.webp');
    expect(await bytes(await dataAt(url))).toEqual([1]); // no connection: the small one
    works = true;
    await Promise.all([full('spines/big.webp'), full('spines/big.webp')]);
    expect(await bytes(await dataAt(url))).toEqual([1, 2, 3, 4]); // also behind the address from before
    expect(asked).toEqual(['./data/small.bin', './data/full-7.bin', './data/full-7.bin']);
    await open('./data/small.bin');
    expect(await bytes(pictureData('spines/big.webp'))).toEqual([1, 2, 3, 4]); // a late small one doesn't take its place
    expect(full('spines/big.webp')).toBeUndefined();
  });

  it('take over what the page itself has asked for, once, and ask themselves when that failed', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => (asked.push(url), new Response('asked again')));
    vi.stubGlobal('early', { './a': Promise.resolve(new Response('early')), './b': Promise.resolve(undefined) });
    expect(await (await ask('./a')).text()).toBe('early');
    expect(await (await ask('./a')).text()).toBe('asked again');
    expect(await (await ask('./b')).text()).toBe('asked again');
    askAhead('./c');
    expect(await (await ask('./c')).text()).toBe('asked again');
    expect(asked).toEqual(['./a', './b', './c']);
  });

  it('for the lists make way for what somebody opens; what is further down the page waits for them', async () => {
    vi.resetModules();
    const fresh = await import('./packs');
    const asked: string[] = [];
    const answers: (() => void)[] = [];
    vi.stubGlobal('fetch', (url: string) => new Promise((done) => (asked.push(url), answers.push(() => done(new Response(pack({ [url]: [[1], 'image/webp'] })))))));
    const all = fresh.lists(['small-0', 'small-1', 'small-2', 'small-3'], () => {});
    await vi.waitFor(() => expect(asked).toEqual(['./data/small-0.bin', './data/small-1.bin']));
    fresh.stock({ near: 1, far: 2 });
    const [near, far] = [fresh.sharp('near'), fresh.sharp('far', 'later')];
    await vi.waitFor(() => expect(asked.at(-1)).toBe('./data/full-1.bin'));
    answers[0]();
    answers[1]();
    await new Promise((next) => setTimeout(next, 20));
    expect(asked).toHaveLength(3); // no more of the lists as long as somebody waits
    answers[2]();
    expect(await near).toBe(true);
    await vi.waitFor(() => expect(asked.slice(3)).toEqual(['./data/small-2.bin', './data/small-3.bin']));
    answers.slice(3).forEach((answer) => answer());
    await all;
    await vi.waitFor(() => expect(asked.at(-1)).toBe('./data/full-2.bin'));
    answers.at(-1)!();
    expect(await far).toBe(true);
    expect(await fresh.sharp('nobody knows it')).toBe(false);
  });

  it('for the lists don’t wait for the sharp ones of a shelf that somebody passes, unless one of those is opened', async () => {
    vi.resetModules();
    const fresh = await import('./packs');
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      if (url.includes('full')) await new Promise(() => {});
      return new Response(pack({ [url]: [[1], 'image/webp'] }));
    });
    fresh.stock({ spine: 1 });
    void fresh.sharp('spine', 'along');
    await vi.waitFor(() => expect(asked).toEqual(['./data/full-1.bin']));
    await fresh.lists(['small-0', 'small-1'], () => {});
    void fresh.sharp('spine');
    await new Promise((next) => setTimeout(next, 5));
    void fresh.lists(['small-2'], () => {});
    await new Promise((next) => setTimeout(next, 80));
    expect(asked).toEqual(['./data/full-1.bin', './data/small-0.bin', './data/small-1.bin']);
  });

  it('for the lists wait once for what never ends, not once for every pack', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const fresh = await import('./packs');
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => (asked.push(url), new Response(pack({ [url]: [[1], 'image/webp'] }))));
    void fresh.goesFirst(new Promise(() => {}));
    void fresh.lists(['small-0', 'small-1', 'small-2', 'small-3', 'small-4'], () => {});
    await vi.advanceTimersByTimeAsync(19_000);
    expect(asked).toEqual([]);
    await vi.advanceTimersByTimeAsync(2_000);
    vi.useRealTimers();
    await vi.waitFor(() => expect(asked).toHaveLength(5));
  });

  it('for the lists stay away between two steps of what somebody waits for', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const fresh = await import('./packs');
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => (asked.push(url), new Response(pack({ [url]: [[1], 'image/webp'] }))));
    const step = (long: number) => fresh.goesFirst(new Promise((done) => setTimeout(done, long)));
    void step(100).then(() => setTimeout(() => void step(3000), 10));
    void fresh.lists(['small-0'], () => {});
    await vi.advanceTimersByTimeAsync(3000);
    expect(asked).toEqual([]);
    await vi.advanceTimersByTimeAsync(300);
    vi.useRealTimers();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
  });

  it('for the lists are shown now and then while they come, however short each pack takes and also when one stays away', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const fresh = await import('./packs');
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('fetch', async (url: string) => {
      await new Promise((next) => setTimeout(next, 700));
      if (url.endsWith('small-1.bin')) throw new TypeError('Failed to fetch');
      return new Response(pack({ [url]: [[1], 'image/webp'] }));
    });
    const shown: number[] = [];
    void fresh.lists(Array.from({ length: 7 }, (_, n) => `small-${n}`), () => shown.push(fresh.arrived));
    await vi.advanceTimersByTimeAsync(1000);
    expect(shown).toEqual([1]);
    await vi.advanceTimersByTimeAsync(4500);
    vi.useRealTimers();
    expect(shown.length).toBeGreaterThan(2);
    expect(shown.length).toBeLessThan(6);
    expect(shown.at(-1)).toBe(6);
  });

  it('that broke off halfway are asked for again', async () => {
    vi.stubGlobal('fetch', async () => new Response(pack({ 'x.webp': [[1, 2, 3], 'image/webp'] }).slice(0, -1)));
    await expect(open('./data/small.bin')).rejects.toThrow('broken off');
  });

  it('that did not come are reported by name', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(open('./data/photos.bin')).rejects.toThrow('./data/photos.bin: 404');
  });

  it('are the ones every screen shows', async () => {
    vi.stubEnv('MODE', 'demo');
    vi.resetModules();
    const [api, packs] = await Promise.all([import('../api'), import('./packs')]);
    packs.keepPicture('covers/a.jpg', new Blob([new Uint8Array([9])]));
    expect(api.picture('covers/a.jpg', 90)).toBe(packs.pictureUrl('covers/a.jpg'));
    expect(picture('covers/a.jpg')).toBe('/media/covers/a.jpg'); // the real app asks its server
  });
});
