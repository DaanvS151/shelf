import { describe, expect, it, vi } from 'vitest';
import { cover, shrink } from './photo';

describe('a photo on its way to the server', () => {
  /** A browser that opens this photo as a picture of w × h. Returns the size of what was drawn. */
  function picture(w: number, h: number) {
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toBlob: (done: (b: Blob) => void) => done(new Blob(['small'], { type: 'image/jpeg' })) };
    vi.stubGlobal('createImageBitmap', async () => ({ width: w, height: h, close: () => {} }));
    vi.stubGlobal('document', { createElement: () => canvas });
    return canvas;
  }
  const photo = (bytes: number, type = 'image/jpeg') => new Blob([new Uint8Array(bytes)], { type });

  it('is made as small as the server needs it, with the same proportions', async () => {
    const drawn = picture(4000, 3000);
    const sent = await shrink(photo(5_000_000));
    expect([drawn.width, drawn.height]).toEqual([1600, 1200]);
    expect(await sent.text()).toBe('small');
    const tall = picture(3000, 4000);
    await shrink(photo(5_000_000), 800);
    expect([tall.width, tall.height]).toEqual([600, 800]);
  });

  it('goes as it is when it is small already', async () => {
    picture(1200, 900);
    const small = photo(300_000);
    expect(await shrink(small)).toBe(small);
  });

  it('is written again when it is not a JPEG or far too heavy, but never enlarged', async () => {
    const drawn = picture(1200, 900);
    expect((await shrink(photo(300_000, 'image/png'))).type).toBe('image/jpeg');
    expect(await (await shrink(photo(3_000_000))).text()).toBe('small');
    expect([drawn.width, drawn.height]).toEqual([1200, 900]);
  });

  it('that this browser can’t open goes as it is; the server may know it', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new DOMException('no', 'InvalidStateError')));
    const strange = photo(5_000_000, 'image/heic');
    expect(await shrink(strange)).toBe(strange);
  });
});

it('a picture fills its frame, with as much cut off on either side', () => {
  expect(cover(4000, 3000, 400, 400)).toEqual({ scale: 400 / 3000, x: (400 - 4000 * (400 / 3000)) / 2, y: 0 });
  const { scale, x, y } = cover(300, 400, 600, 400);
  expect([scale, x, y]).toEqual([2, 0, -200]);
});
