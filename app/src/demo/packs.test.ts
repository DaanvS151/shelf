import { describe, expect, it, vi } from 'vitest';
import { picture } from '../api';
import { dataAt, keepPicture, open, pictureData, pictureUrl } from './packs';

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
    expect(await bytes(dataAt(url))).toEqual([7]);
  });

  it('are an empty picture as long as they have not arrived, and their own afterwards', () => {
    const before = pictureUrl('preview/late');
    expect(before).toMatch(/^data:image/);
    keepPicture('preview/late', new Blob([new Uint8Array([8])]));
    expect(pictureUrl('preview/late')).not.toBe(before);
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
