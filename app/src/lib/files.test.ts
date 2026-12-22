import { beforeEach, describe, expect, it, vi } from 'vitest';
import { photosIn } from './files';

const told = vi.hoisted(() => [] as string[]);
vi.mock('../components/Toasts', () => ({ toast: (text: string) => void told.push(text) }));
beforeEach(() => void (told.length = 0));

const file = (name: string, type = 'image/jpeg', contents = 'photo') => new File([contents], name, { type });
const names = async (files: File[], heicToo?: boolean) => (await photosIn(files, heicToo)).map((f) => f.name);
const browser = (canOpen: boolean) => vi.stubGlobal('createImageBitmap', async () => (canOpen ? { close: () => {} } : Promise.reject(new DOMException('no', 'InvalidStateError'))));

describe('files that a phone hands over', () => {
  it('without anything in them are left out, and it says so once', async () => {
    const gone = Object.assign(file('gone.jpg'), { arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotReadableError')) });
    expect(await names([file('a.jpg'), file('empty.jpg', 'image/jpeg', ''), gone, file('b.jpg')])).toEqual(['a.jpg', 'b.jpg']);
    expect(told).toEqual(["That photo couldn't be read. Take it again, or choose another one."]);
  });

  it('are kept with what is in them, also when the phone takes them back', async () => {
    const lent = file('a.jpg');
    const [photo] = await photosIn([lent]);
    expect(photo).not.toBe(lent);
    expect([photo.name, photo.type, await photo.text()]).toEqual(['a.jpg', 'image/jpeg', 'photo']);
  });

  it('as HEIC come with what to do about it, unless they can be opened', async () => {
    const photos = [file('20261222_101500.heic', ''), file('b', 'image/heif'), file('c.jpg')];
    browser(false);
    expect(await names(photos)).toEqual(['c.jpg']);
    expect(told).toEqual(["This phone saves photos as HEIC, which can't be opened here. In the camera's settings, choose JPEG."]);
    expect(await names(photos, true)).toHaveLength(3); // the server at home opens them
    browser(true);
    expect(await names(photos)).toHaveLength(3);
    expect(told).toHaveLength(1);
  });
});
