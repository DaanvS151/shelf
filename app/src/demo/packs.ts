/**
 * The pictures of the preview. They come in packs, because a page can't ask a server for each: first all of them in the
 * size of a list, and the full ones of a shelf when somebody looks at them (see backend preview.py).
 */

import { broke } from '../lib/diary';

interface Kept {
  data: Blob;
  url?: string;
}

/** Seconds to wait before something that failed is tried again; the last one from then on. */
export const PAUSES = [2, 5, 15, 30];

/** Does it until it works. A phone that is back online doesn't wait for its turn. */
export async function again<T>(work: () => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await work();
    } catch (error) {
      if (n === 1) broke(error, 'fetching the library'); // the first time may be a hiccup
      await new Promise<unknown>((next) => {
        const timer = setTimeout(next, (PAUSES[n] ?? PAUSES.at(-1)!) * 1000);
        window.addEventListener('online', () => (clearTimeout(timer), next(undefined)), { once: true });
      });
    }
  }
}

/** Asks for a file of the preview, or takes the answer to what the page itself has asked already (vite.config.ts). That one serves once: what broke off is asked for anew. */
export async function ask(url: string): Promise<Response> {
  const { early } = globalThis as { early?: Record<string, Promise<Response | undefined>> };
  const coming = early?.[url];
  delete early?.[url];
  return (await coming) ?? fetch(url);
}
/** Asks for it now, for whoever opens it in a moment. */
export function askAhead(url: string) {
  const page = globalThis as { early?: Record<string, Promise<Response | undefined>> };
  (page.early ??= {})[url] = fetch(url).catch(() => undefined);
}

const pictures = new Map<string, Kept>();
const behind = new Map<string, string>(); // address to name
/** In which pack the full picture is, of those that are here in small. */
const apart = new Map<string, number>();
const whole = new Map<number, Promise<void>>();
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * A pack: the length of the index, the index (name to [start, size, type]), then the pictures.
 * Each picture is there as soon as its bytes are; `some` hears of it when there are more.
 */
export async function open(url: string, { full = false, some }: { full?: boolean; some?: () => void } = {}): Promise<void> {
  const response = await ask(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const reader = response.body!.getReader();
  let bytes = new Uint8Array(1 << 16);
  let filled = 0;
  let index: [string, [number, number, string]][] | undefined;
  let from = 0;
  let next = 0;
  for (;;) {
    const before = next;
    const { done, value } = await reader.read();
    if (value) {
      if (filled + value.length > bytes.length) {
        const more = new Uint8Array(Math.max(2 * bytes.length, filled + value.length));
        more.set(bytes.subarray(0, filled));
        bytes = more;
      }
      bytes.set(value, filled);
      filled += value.length;
    }
    const length = filled < 4 ? Infinity : new DataView(bytes.buffer).getUint32(0, true);
    if (!index && filled >= 4 + length) {
      index = Object.entries(JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Record<string, [number, number, string]>);
      from = 4 + length;
    }
    for (; index && next < index.length; next++) {
      const [name, [start, size, type]] = index[next];
      if (from + start + size > filled) break;
      if (full || !pictures.has(name)) keepPicture(name, new Blob([bytes.slice(from + start, from + start + size)], { type }), !full);
    }
    if (next > before) some?.();
    if (done) {
      if (!index || next < index.length) throw new Error(`${url}: broken off`);
      return;
    }
  }
}

let stocked = () => {};
const known = new Promise<void>((done) => (stocked = done));
/** Which full pictures there are, and in which pack. */
export function stock(packs: Record<string, number> = {}) {
  for (const [name, n] of Object.entries(packs)) apart.set(name, n);
  stocked();
}

/** What somebody waits for. The pictures for the lists, which come by themselves, make way for it. */
const hurried = new Set<Promise<void>>();
const LONG = 20_000; // ms; a line that is so slow has to be shared, and what never ends may not keep it
const STEP = 50; // ms; what somebody waits for often comes in steps, and the next begins at once
export function goesFirst<T>(work: Promise<T>): Promise<T> {
  const nothing = () => {};
  const over: Promise<void> = Promise.race([work.then(nothing, nothing), new Promise<void>((next) => setTimeout(next, LONG))]).then(() => void hurried.delete(over));
  hurried.add(over);
  return work;
}
const clear = async () => {
  while (hurried.size) {
    await Promise.race(hurried);
    await new Promise((next) => setTimeout(next, STEP));
  }
};

let listed = () => {};
/** All pictures are here in the size of a list, so the line is free for what somebody may look at next. */
export const quiet = new Promise<void>((done) => (listed = done));

const EVERY = 1200; // ms from one time that what has come is shown to the next, as a slow phone needs a moment for all of it
/**
 * All pictures in the size of a list, from these packs. Two at a time, so the line never waits for the next one to begin.
 * `some` is told now and then that there are more, whichever pack they were in.
 */
export async function lists(names: string[], some: () => void): Promise<void> {
  const left = [...names];
  let told = performance.now() - EVERY / 2; // the first two are on their way already
  let timer: ReturnType<typeof setTimeout> | undefined;
  const more = () => (timer ??= setTimeout(() => ((timer = undefined), (told = performance.now()), some()), told + EVERY - performance.now()));
  const fetchSome = async () => {
    for (let name = left.shift(); name; name = left.shift()) {
      const url = `./data/${name}.bin`;
      await clear();
      await again(() => open(url, { some: more }));
    }
  };
  await Promise.all([fetchSome(), fetchSome()]);
  clearTimeout(timer); // whoever waits for all of them shows them
  listed();
}

/** `first`: before the pictures for the lists. `along`: together with those, as it is one of many and the others may not be here at all. `later`: only once the line is free. */
export type When = 'first' | 'along' | 'later';
/** The full picture for a screen, which may be there before it is known where to find it. True when there is something new to see. */
export async function sharp(name: string, when: When = 'first'): Promise<boolean> {
  await Promise.all([known, when === 'later' && quiet]);
  const coming = full(name, when === 'first');
  await coming;
  return Boolean(coming);
}

/** Fetches the full picture, when only a small one is here. */
export function full(name: string, first = true): Promise<void> | undefined {
  const n = apart.get(name);
  if (n === undefined) return undefined;
  const known = whole.get(n);
  if (known) return first ? goesFirst(known) : known;
  const work = open(`./data/full-${n}.bin`, { full: true });
  const coming = (first ? goesFirst(work) : work).then(
    () => apart.forEach((pack, one) => pack === n && apart.delete(one)),
    () => void whole.delete(n), // the small one stays, and the next look asks again
  );
  whole.set(n, coming);
  return coming;
}

/** How many pictures have arrived: another number is another view of the library. */
export let arrived = 0;

export function keepPicture(name: string, data: Blob, first = true) {
  pictures.set(name, { data });
  if (first) arrived++;
}

/** The pictures made in the preview that something mentions. */
export const namesIn = (what: unknown) => [...(JSON.stringify(what) ?? '').matchAll(/"(preview\/[^"]+)"/g)].map((m) => m[1]);

export function pictureUrl(name: string): string {
  const kept = pictures.get(name);
  if (!kept) return NOTHING;
  if (!kept.url) {
    kept.url = URL.createObjectURL(kept.data);
    behind.set(kept.url, name);
  }
  return kept.url;
}

export const pictureData = (name: string) => pictures.get(name)?.data;
/** What is behind one of our own addresses, in full; a page there may show it but not fetch it. */
export async function dataAt(url: string): Promise<Blob | undefined> {
  const name = behind.get(url);
  if (!name) return undefined;
  await full(name);
  return pictureData(name);
}
