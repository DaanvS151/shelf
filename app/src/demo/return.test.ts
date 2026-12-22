/** claude.ai makes the page anew after a permission. That must not cost somebody their place. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comeBack, stay } from './return';

const went = vi.hoisted(() => {
  // The router looks at these as soon as it is loaded.
  vi.stubGlobal('history', { state: null, replaceState: () => {} });
  vi.stubGlobal('location', { pathname: '/', search: '', hash: '' });
  vi.stubGlobal('window', { name: '', addEventListener: () => {} });
  return [] as string[];
});
let kept: { path: string; at: number } | undefined;
vi.mock('../lib/router', async (original) => ({ ...(await original<typeof import('../lib/router')>()), go: (path: string) => void went.push(path) }));
vi.mock('./changes', () => ({
  account: async () => ({ read: async () => kept, write: async (_: string, place: typeof kept) => void (kept = place) }),
}));

const at = (path: string) => vi.stubGlobal('history', { state: { path, depth: path === '/' ? 0 : 1 } });
/** The page is made anew: in the same frame, which keeps its name, or in another one. */
const anew = (frame: 'same' | 'new') => {
  at('/');
  if (frame === 'new') vi.stubGlobal('window', { name: '' });
  comeBack();
};
const settled = () => new Promise((done) => setTimeout(done, 20));

beforeEach(() => {
  went.length = 0;
  kept = undefined;
  vi.stubGlobal('window', { name: '' });
});

describe('back to where somebody was', () => {
  it.each(['same', 'new'] as const)('a scan is on the screen again: %s frame', async (frame) => {
    at('/scan/preview-1');
    stay();
    await settled();
    anew(frame);
    await settled();
    expect(went).toEqual(['/scan/preview-1']);
  });

  it('any other screen only in the same frame: another tab starts at the beginning', async () => {
    at('/book/dune');
    stay();
    await settled();
    anew('new');
    await settled();
    expect(went).toEqual([]);
  });

  it('not to a scan that was left', async () => {
    for (const path of ['/scan/preview-1', '/']) {
      at(path);
      stay();
      await settled();
    }
    anew('new');
    await settled();
    expect(went).toEqual([]);
  });

  it('not when it was a while ago', async () => {
    kept = { path: '/lens', at: Date.now() - 5 * 60_000 };
    anew('new');
    await settled();
    expect(went).toEqual([]);
  });
});
