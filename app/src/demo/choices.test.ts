import { beforeEach, expect, it, vi } from 'vitest';

/** The page after a reload, inside claude.ai: no storage of its own, only the account. */
async function open(stored: Map<string, unknown>, slow?: Promise<unknown>, down = () => false) {
  const answered = <T>(what: () => T) => {
    if (down()) throw new Error('unavailable');
    return what();
  };
  vi.resetModules();
  vi.doMock('./changes', () => ({
    account: async () => {
      await slow;
      return { read: async (name: string) => answered(() => stored.get(name)), write: async (name: string, data: unknown) => answered(() => void stored.set(name, structuredClone(data))) };
    },
  }));
  const [{ keep }, { choices, written }] = await Promise.all([import('../lib/keep'), import('./choices')]);
  return { keep, written, ready: choices() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', new EventTarget());
  const refuse = () => {
    throw new DOMException('no', 'SecurityError');
  };
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
});

it('a choice and the talk are still there after a reload', async () => {
  const stored = new Map<string, unknown>();
  const { keep, ready } = await open(stored);
  await ready;
  keep.set('librarian', 'vimes');
  keep.set('theme', 'dark');
  keep.set('theme', undefined);
  await vi.advanceTimersByTimeAsync(2000);
  const next = await open(stored);
  await next.ready;
  expect([next.keep.get('librarian'), next.keep.get('theme')]).toEqual(['vimes', undefined]);
});

it('is written at once, and what follows soon after goes together', async () => {
  const stored = new Map<string, unknown>();
  const { keep, ready } = await open(stored);
  await ready;
  keep.set('sound', 'off');
  expect(stored.get('choices')).toEqual({ kept: { sound: 'off' } });
  keep.set('librarian', 'vimes');
  keep.set('librarian', 'granny');
  expect(stored.get('choices')).toEqual({ kept: { sound: 'off' } });
  await vi.advanceTimersByTimeAsync(1300);
  expect(stored.get('choices')).toEqual({ kept: { sound: 'off', librarian: 'granny' } });
});

it('is written at once when the page goes', async () => {
  const stored = new Map<string, unknown>();
  const { keep, ready } = await open(stored);
  await ready;
  keep.set('librarian', 'granny');
  window.dispatchEvent(new Event('pagehide'));
  expect(stored.get('choices')).toEqual({ kept: { librarian: 'granny' } });
});

it('all of it is written before a page that waits for that goes', async () => {
  const stored = new Map<string, unknown>([['choices', { kept: { taste: '{}', noted: '1', talk: 'long', look: 'karoo' } }]]);
  const { keep, written, ready } = await open(stored);
  await ready;
  for (const key of ['taste', 'noted', 'talk']) keep.set(key, undefined);
  await written();
  expect(stored.get('choices')).toEqual({ kept: { look: 'karoo' } });
});

it('what was chosen before the account answered counts', async () => {
  const stored = new Map<string, unknown>([['choices', { kept: { librarian: 'nell', sound: 'off' } }]]);
  let answer = () => undefined as void;
  const { keep, ready } = await open(stored, new Promise<void>((done) => (answer = done)));
  keep.set('librarian', 'poirot');
  answer();
  await ready;
  expect([keep.get('librarian'), keep.get('sound')]).toEqual(['poirot', 'off']);
  await vi.advanceTimersByTimeAsync(2000);
  expect(stored.get('choices')).toEqual({ kept: { librarian: 'poirot', sound: 'off' } });
});

it('without a connection at the start, or when something is kept, it is tried again until it is', async () => {
  const stored = new Map<string, unknown>([['choices', { kept: { look: 'paper' } }]]);
  let down = true;
  const { keep, ready, written } = await open(stored, undefined, () => down);
  keep.set('talk', 'about Dune');
  await vi.advanceTimersByTimeAsync(3000);
  await expect(written()).rejects.toThrow('unavailable');
  expect(keep.get('look')).toBeUndefined();
  down = false;
  await vi.advanceTimersByTimeAsync(60_000);
  await ready;
  expect(keep.get('look')).toBe('paper');
  expect(stored.get('choices')).toEqual({ kept: { look: 'paper', talk: 'about Dune' } });

  down = true;
  keep.set('talk', 'about Emma');
  await vi.advanceTimersByTimeAsync(3000);
  down = false;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(stored.get('choices')).toEqual({ kept: { look: 'paper', talk: 'about Emma' } });
});

it('what was begun before the account answered does not take the place of what grew over the weeks', async () => {
  const old = [{ id: 'a', asked: 'Old' }];
  const stored = new Map<string, unknown>([['choices', { kept: { talks: JSON.stringify(old), next: 'away', borrowers: 'Jan', look: 'paper' } }]]);
  let answer = (_: unknown) => {};
  const { keep, ready } = await open(stored, new Promise((done) => (answer = done)));
  keep.set('talks', JSON.stringify([{ id: 'b', asked: 'New' }]));
  keep.set('next', 'begun');
  keep.set('borrowers', 'Piet');
  keep.set('borrowers', undefined); // lent and taken back
  keep.set('look', 'karoo');
  answer(undefined);
  await ready;
  await vi.advanceTimersByTimeAsync(3000);
  const talks = JSON.stringify([{ id: 'b', asked: 'New' }, ...old]);
  expect([keep.get('talks'), keep.get('next'), keep.get('look')]).toEqual([talks, 'away', 'karoo']);
  expect(stored.get('choices')).toEqual({ kept: { talks, next: 'away', borrowers: 'Jan', look: 'karoo' } });
});
