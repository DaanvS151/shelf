import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Unit } from '../data/types';
import { expect as soon, loadRoom, NoSuchRoom } from './room';

const unit = { width: 800, height: 2000 } as Unit;
const { signal } = new AbortController();
let asked: string[];

describe('a room that is wanted in a moment', () => {
  beforeEach(() => void (asked = []));
  afterEach(() => vi.unstubAllGlobals());

  it('is asked for once, and used once', () => {
    vi.stubGlobal('fetch', (url: string) => (asked.push(url.split('/').at(-1)!), new Promise(() => {})));
    const files = ['room.json', 'shell.json', 'shell.bin', 'bake.json'];
    soon('attic');
    soon('attic');
    void loadRoom('attic', unit, 12, signal);
    expect(asked).toEqual(files);
    void loadRoom('attic', unit, 12, signal);
    expect(asked).toEqual([...files, ...files]);
  });

  it('is asked for again when that failed', async () => {
    vi.stubGlobal('fetch', async (url: string) => (asked.push(url), new Response('', { status: 404 })));
    soon('cellar');
    await expect(loadRoom('cellar', unit, 12, signal)).rejects.toThrow(NoSuchRoom);
    expect(asked).toHaveLength(8);
  });
});
