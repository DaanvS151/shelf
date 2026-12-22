/** The pictures of the preview. They come in a few packs, because a page can't ask a server for each. */

interface Kept {
  data: Blob;
  url?: string;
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
    pictures.set(name, { data: new Blob([new Uint8Array(bytes, 4 + length + start, size)], { type }) });
  }
}

export const keepPicture = (name: string, data: Blob) => void pictures.set(name, { data });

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
