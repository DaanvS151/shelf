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
  const stored = new Map<string, unknown>([['choices', { kept: { talks: JSON.stringify(old), next: 'away', borrowers: 'Jan', bonds: '{}', look: 'paper' } }]]);
  let answer = (_: unknown) => {};
  const { keep, ready } = await open(stored, new Promise((done) => (answer = done)));
  keep.set('talks', JSON.stringify([{ id: 'b', asked: 'New' }]));
  keep.set('next', 'begun');
  keep.set('borrowers', 'Piet');
  keep.set('borrowers', undefined); // lent and taken back
  keep.set('bonds', 'not to be read');
  keep.set('look', 'karoo');
  answer(undefined);
  await ready;
  await vi.advanceTimersByTimeAsync(3000);
  const talks = JSON.stringify([{ id: 'b', asked: 'New' }, ...old]);
  expect([keep.get('talks'), keep.get('next'), keep.get('look')]).toEqual([talks, 'away', 'karoo']);
  expect(stored.get('choices')).toEqual({ kept: { talks, next: 'away', borrowers: 'Jan', bonds: '{}', look: 'karoo' } });
});

/** The account answers late, and in the meantime something was done. */
async function late(there: Record<string, string>, meanwhile: () => Promise<void>) {
  const stored = new Map<string, unknown>([['choices', { kept: there }]]);
  let answer = (_: unknown) => {};
  const { keep, ready } = await open(stored, new Promise((done) => (answer = done)));
  await meanwhile();
  answer(undefined);
  await ready;
  await vi.advanceTimersByTimeAsync(3000);
  expect((stored.get('choices') as { kept: unknown }).kept).toMatchObject(Object.fromEntries(Object.keys(there).map((key) => [key, keep.get(key)])));
  return keep;
}

it('a spine that was put off early comes after the others, and a suggestion that was dropped stays so', async () => {
  const keep = await late({ 'put-off': 'aaaaaaaa bbbbbbbb', dropped: 'cccccccc' }, async () => {
    const { drop, leave } = await import('../lib/round');
    leave('dddddddd-1');
    drop('eeeeeeee-1');
    leave('eeeeeeee-1', true);
  });
  expect(keep.get('put-off')).toBe('aaaaaaaa bbbbbbbb dddddddd');
  expect(keep.get('dropped')?.split(' ').sort()).toEqual(['cccccccc', 'eeeeeeee']);
});

it('a loan to a new name comes before the names that were there', async () => {
  const keep = await late({ borrowers: 'Jan\nMaria' }, async () => (await import('../lib/keep')).keep.set('borrowers', 'Piet\nMaria'));
  expect(keep.get('borrowers')).toBe('Piet\nMaria\nJan');
});

it('what the book club made of a book is added to other evenings', async () => {
  const mind = (note: string) => ({ note, cares: 3 });
  const there = { between: [{ who: ['vimes', 'poirot'], what: 'agreed', at: 1 }], minds: { emma: { at: 1, of: { vimes: mind('slow'), poirot: mind('neat') } }, dune: { at: 1, of: { vimes: mind('dry') } } } };
  await late({ bonds: JSON.stringify(there) }, async () => {
    const { happened, madeUp } = await import('../lib/bonds');
    happened([{ who: ['vimes', 'granny'], what: 'quarrelled' }], 'Emma', 2);
    madeUp('emma', 'vimes', mind('better'), 2);
  });
  const { between, mindsOf } = await import('../lib/bonds');
  expect(between(['vimes', 'poirot', 'granny'], undefined, 3).split('\n')).toHaveLength(2);
  expect([mindsOf('emma'), mindsOf('dune')]).toEqual([{ vimes: mind('better'), poirot: mind('neat') }, { vimes: mind('dry') }]);
});

it('a round through the books that began early goes on from where it was', async () => {
  const card = (key: string) => ({ key, books: [key] });
  const there = { begun: true, kinds: { crime: 'like', horror: 'not' }, own: 'Short ones', noted: { likes: { id: 'm', text: 'Likes crime' } }, skipped: ['emma'], split: ['s'], steps: [{ card: card('emma'), did: 'skip' }], count: 12, next: 'dune' };
  await late({ taste: JSON.stringify(there) }, async () => {
    const { answer, save } = await import('../lib/taste');
    save({ begun: true, kinds: { horror: 'like' } });
    answer(card('ulysses'), 'skip', card('stoner'));
  });
  const { round } = await import('../lib/taste');
  expect(round()).toMatchObject({ begun: true, kinds: { crime: 'like', horror: 'like' }, own: 'Short ones', noted: there.noted, skipped: ['emma', 'ulysses'], split: ['s'], count: 12, next: 'stoner' });
  expect(round().steps.map((s) => s.card.key)).toEqual(['emma', 'ulysses']);
});

it('the three that were held out stay, but for one that was passed over early', async () => {
  const there = { kind: 'crime', held: { '': [{ work: 'emma', who: 'vimes' }, { work: 'dune' }, null] }, passed: ['ulysses', 'stoner'], busy: true };
  await late({ next: JSON.stringify(there) }, async () => {
    const { another, stay } = await import('../lib/whatnext');
    stay({ held: { '': [{ work: 'emma' }, { work: 'stoner' }, { work: 'persuasion' }] }, passed: [] });
    another('emma');
    another('stoner');
  });
  const { keep } = await import('../lib/keep');
  expect(JSON.parse(keep.get('next')!)).toEqual({ kind: 'crime', held: { '': [null, { work: 'dune' }, null] }, passed: ['ulysses', 'emma', 'stoner'], busy: true });
});

it('a page that comes back takes over what another one kept, and doesn’t put its older ones in their place', async () => {
  const stored = new Map<string, unknown>([['choices', { kept: { taste: 'old', noted: '1', look: 'paper' } }]]);
  const { keep, ready } = await open(stored);
  await ready;
  stored.set('choices', { kept: { taste: 'new', look: 'paper', talks: '[]' } });
  window.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(100);
  expect([keep.get('taste'), keep.get('noted')]).toEqual(['new', undefined]);
  keep.set('look', 'karoo');
  await vi.advanceTimersByTimeAsync(2000);
  expect(stored.get('choices')).toEqual({ kept: { taste: 'new', look: 'karoo', talks: '[]' } });
});

it('older chats have documents of their own, and are there after a reload and on another phone', async () => {
  const stored = new Map<string, unknown>();
  const { keep, ready } = await open(stored);
  await ready;
  keep.set('talks-1', '["old"]');
  keep.set('talk-pages', '1 a');
  keep.set('talks', '["new"]');
  await vi.advanceTimersByTimeAsync(3000);
  expect(stored.get('chats-1')).toEqual({ text: '["old"]' });
  expect(stored.get('choices')).toEqual({ kept: { 'talk-pages': '1 a', talks: '["new"]' } });
  const next = await open(stored);
  await next.ready;
  expect([next.keep.get('talks'), next.keep.get('talks-1')]).toEqual(['["new"]', '["old"]']);
  // The other one turns over something on that page.
  stored.set('chats-1', { text: '["older"]' });
  stored.set('choices', { kept: { 'talk-pages': '1 b', talks: '["new"]' } });
  window.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(3000);
  expect(next.keep.get('talks-1')).toBe('["older"]');
});
