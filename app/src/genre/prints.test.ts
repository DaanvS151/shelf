import type { WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { Prints, runs, type Print } from './prints';

const comes = vi.hoisted(() => new Map<string, () => void>());
/** Every picture waits until it is called. */
vi.mock('../api', () => ({ api: {}, picture: (key: string) => key, bytes: (url: string) => new Promise((done) => comes.set(url, () => done(url))) }));
afterEach(() => vi.unstubAllGlobals());

it('keeps a large cover that comes late off the next book in your hand', async () => {
  vi.stubGlobal('createImageBitmap', async (from: unknown) => ({ width: 2, height: 3, of: (from as { of?: unknown }).of ?? from, close: () => {} }));
  const put: unknown[] = [];
  const renderer = { copyTextureToTexture: ({ image }: { image: { of: unknown } }) => put.push(image.of), getContext: () => ({}), properties: { get: () => ({}) } } as unknown as WebGLRenderer;
  const book = (id: string): Print => ({ id, title: id, thick: 0.02, high: 0.2, cover: id, colour: '#444', close: false });
  const prints = new Prints(renderer, [book('first'), book('second')], () => {});
  // Only these jobs: the spines are painted, and there is nothing to paint on here.
  (prints as unknown as { jobs: unknown[] }).jobs.length = 0;
  const call = async (key: string) => {
    comes.get(`/media/${key}?w=800`)!();
    await new Promise((r) => setTimeout(r));
    prints.step(5);
  };
  const [first, second] = [prints.toHand(0, 0), prints.toHand(1, 0)];
  await call('second');
  expect(await second).toBeDefined();
  await call('first');
  expect(await first).toBeUndefined();
  expect(put).toEqual(['/media/second?w=800']);
  prints.dispose();
});

it('leaves the spines of another bookcase alone that stand between these', () => {
  // Books of 10, 20, 30 and 10 dots wide, with a gap of 2 on both sides; the third is of another bookcase.
  expect(runs([[70, 2, 10, 90], [2, 2, 10, 80], [16, 2, 20, 70]])).toEqual([[0, 38], [68, 14]]);
});
