/** The pictures of the preview. They come in a few packs, because a page can't ask a server for each. */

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
    } catch {
      await new Promise<unknown>((next) => {
        const timer = setTimeout(next, (PAUSES[n] ?? PAUSES.at(-1)!) * 1000);
        window.addEventListener('online', () => (clearTimeout(timer), next(undefined)), { once: true });
      });
    }
  }
}

const pictures = new Map<string, Kept>();
const behind = new Map<string, Blob>();
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** A pack: the length of the index, the index (name to [start, size, type]), then the pictures. */
export async function open(url: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  const length = new DataView(bytes).getUint32(0, true);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length))) as Record<string, [number, number, string]>;
  for (const [name, [start, size, type]] of Object.entries(index)) {
    keepPicture(name, new Blob([new Uint8Array(bytes, 4 + length + start, size)], { type }));
  }
}

/** How many pictures have arrived: another number is another view of the library. */
export let arrived = 0;

export function keepPicture(name: string, data: Blob) {
  pictures.set(name, { data });
  arrived++;
}

/** The pictures made in the preview that something mentions. */
export const namesIn = (what: unknown) => [...(JSON.stringify(what) ?? '').matchAll(/"(preview\/[^"]+)"/g)].map((m) => m[1]);

export function pictureUrl(name: string): string {
  const kept = pictures.get(name);
  if (!kept) return NOTHING;
  if (!kept.url) {
    kept.url = URL.createObjectURL(kept.data);
    behind.set(kept.url, kept.data);
  }
  return kept.url;
}

export const pictureData = (name: string) => pictures.get(name)?.data;
/** What is behind one of our own addresses; a page there may show it but not fetch it. */
export const dataAt = (url: string) => behind.get(url);
