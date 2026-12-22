import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The app after it was closed and opened again. */
async function open() {
  vi.resetModules();
  const [{ keep }, { persona, PERSONAS }] = await Promise.all([import('./keep'), import('./persona')]);
  return { keep, persona, PERSONAS };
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

  it('of a librarian is kept, and one that no longer works here is replaced', async () => {
    const first = await open();
    expect(first.persona.current).toBe(first.PERSONAS[0]);
    first.persona.choose('plain');
    expect((await open()).persona.current.name).toBe('The librarian');
    first.persona.choose('somebody who left');
    const later = await open();
    expect(later.persona.current).toBe(later.PERSONAS[0]);
  });
});

it('a frame that allows no storage remembers it while the app is open', async () => {
  const refuse = () => {
    throw new DOMException('no', 'SecurityError');
  };
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
  const { keep } = await open();
  keep.set('theme', 'dark');
  expect(keep.get('theme')).toBe('dark');
  keep.set('theme', undefined);
  expect(keep.get('theme')).toBeUndefined();
});
