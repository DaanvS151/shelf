import { beforeEach, expect, it, vi } from 'vitest';

const stored = new Map<string, unknown>();

/** The page after a reload, inside claude.ai: no storage of its own, only the account. */
async function open() {
  vi.resetModules();
  vi.doMock('./changes', () => ({
    account: async () => ({ read: async (name: string) => stored.get(name), write: async (name: string, data: unknown) => void stored.set(name, structuredClone(data)) }),
  }));
  vi.doMock('./choices', () => ({ known: Promise.resolve() }));
  const [diary, { keepWithAccount }] = await Promise.all([import('../lib/diary'), import('./log')]);
  await keepWithAccount();
  return diary;
}

beforeEach(() => void vi.useFakeTimers());

it('the log stands with the account in a document of its own, and the old lines stay after a reload', async () => {
  (await open()).note('freeze', { seconds: 2 });
  await vi.advanceTimersByTimeAsync(1000);
  const { note, log } = await open();
  expect(log.lines).toHaveLength(1);
  note('tap', { what: 'button.chip' });
  await vi.advanceTimersByTimeAsync(1000);
  expect([...stored.keys()]).toEqual(['log']);
  expect(stored.get('log')).toMatchObject({ lines: [{ kind: 'freeze', facts: { seconds: 2 } }, { kind: 'tap', facts: { what: 'button.chip' } }] });
});
