/** The model and the voices beside this page, and where they stay between two visits. scripts/own-voice.py makes them. */
export interface File {
  file: string;
  bytes: number;
}
export interface List {
  engine: { quick: File; plain: File };
  known: File;
  parts: (File & { at: number; sound?: boolean })[];
  voices: File & { who: Record<string, [at: number, frames: number, says?: Record<string, string>]> };
}

const NAME = 'own-voice';
const address = (file: string) => new URL(`${NAME}/${file}`, document.baseURI).href;

/** Undefined where the page has none. */
export async function list(): Promise<List | undefined> {
  try {
    const answer = await fetch(address('own-voice.json'), { cache: 'no-cache' });
    return answer.ok ? ((await answer.json()) as List) : undefined;
  } catch {
    return undefined;
  }
}

/** In some apps a page may keep nothing; then this gives undefined. */
let opened: Promise<Cache | undefined> | undefined;
const drawer = () =>
  (opened ??= (async () => {
    try {
      const cache = await caches.open(NAME);
      await cache.put(address('try'), new Response('1'));
      return (await cache.match(address('try'))) ? cache : undefined;
    } catch {
      return undefined;
    }
  })());

export const lasts = async () => Boolean(await drawer());

export async function isHere(file: string): Promise<boolean> {
  try {
    return Boolean(await (await drawer())?.match(address(file)));
  } catch {
    return false;
  }
}

const TRIES = 3;
/** From this phone, or else from the network; then it stays here if it can. */
export async function get({ file, bytes }: File, signal: AbortSignal): Promise<ArrayBuffer> {
  const cache = await drawer();
  const kept = await cache?.match(address(file)).catch(() => undefined);
  if (kept) {
    const data = await kept.arrayBuffer();
    if (data.byteLength === bytes) return data;
  }
  for (let n = 1; ; n++) {
    try {
      const answer = await fetch(address(file), { signal });
      if (!answer.ok) throw new Error(`${answer.status} for ${file}`);
      const data = await answer.arrayBuffer();
      if (data.byteLength !== bytes) throw new Error(`${file} is not whole`);
      await cache?.put(address(file), new Response(data.slice(0))).catch(() => undefined); // no room: next time again
      return data;
    } catch (error) {
      if (signal.aborted || n === TRIES) throw error;
      await new Promise((later) => setTimeout(later, 1500 * n));
    }
  }
}

/** One that turned out to be damaged is fetched again the next time. */
export const forget = async (file: string) => void (await (await drawer())?.delete(address(file)).catch(() => undefined));

/** Lets go of those of an earlier version. */
export async function tidy(files: string[]) {
  const cache = await drawer();
  const wanted = new Set(files.map(address));
  try {
    for (const { url } of (await cache?.keys()) ?? []) if (!wanted.has(url)) await cache!.delete(url);
  } catch {
    /* they take room, and that is all */
  }
}
