import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The app after it was closed and opened again. */
async function open() {
  vi.resetModules();
  return import('./keep');
}

describe('a choice made on this phone', () => {
  beforeEach(() => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    });
  });

  it('is kept until it is changed or taken back', async () => {
    (await open()).keep.set('theme', 'dark');
    const { keep } = await open();
    expect(keep.get('theme')).toBe('dark');
    keep.set('theme', undefined);
    expect(keep.get('theme')).toBeUndefined();
    expect((await open()).keep.get('theme')).toBeUndefined();
  });
});

it.each([
  ['a frame that allows no storage', () => refuse()],
  ['a phone without room for it', () => null],
])('%s remembers it while the app is open', async (_what, getItem) => {
  vi.stubGlobal('localStorage', { getItem, setItem: refuse, removeItem: refuse });
  const { keep } = await open();
  keep.set('theme', 'dark');
  expect(keep.get('theme')).toBe('dark');
  keep.set('theme', undefined);
  expect(keep.get('theme')).toBeUndefined();
});

function refuse(): never {
  throw new DOMException('no', 'QuotaExceededError');
}
