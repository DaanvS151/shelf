import { beforeEach, expect, it, vi } from 'vitest';

const story = { openings: [{ place: 'parlour', say: 'Four friends in a retirement village meet every Thursday.' }] };
let scenesOf: typeof import('./popup').scenesOf;
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('window', {});
  ({ scenesOf } = await import('./popup'));
});

it('gives the scenes that came along, and none for a book that has none', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ w: story }) }));
  expect(await scenesOf('w')).toEqual(story);
  expect(await scenesOf('another')).toEqual({ openings: [] });
});

it('says so when they could not be fetched, and tries again the next time', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: false, status: 503 }));
  await expect(scenesOf('w')).rejects.toThrow('503');
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ w: story }) }));
  expect(await scenesOf('w')).toEqual(story);
});
