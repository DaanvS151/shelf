import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => void vi.stubGlobal('indexedDB', new IDBFactory()));

/** The module as it is after the app was closed and opened again. */
async function local() {
  vi.resetModules();
  return (await import('./local')).local;
}

describe('what is kept on the phone', () => {
  it('is still there after a restart, and the newest counts', async () => {
    const phone = await local();
    await phone.set('snapshot', { revision: 1 });
    await phone.set('snapshot', { revision: 2 });
    expect(await (await local()).get('snapshot')).toEqual({ revision: 2 });
    expect(await phone.get('something else')).toBeUndefined();
  });

  it('is all gone after signing out', async () => {
    const phone = await local();
    await phone.set('snapshot', { revision: 1 });
    await phone.set('outbox', [1, 2]);
    await phone.clear();
    const again = await local();
    expect([await again.get('snapshot'), await again.get('outbox')]).toEqual([undefined, undefined]);
  });
});

describe('a browser that keeps nothing', () => {
  it.each([
    ['has no storage', undefined],
    ['refuses it', { open: () => { throw new DOMException('no', 'SecurityError'); } }],
  ])('and %s is not an error', async (_what, indexedDB) => {
    vi.stubGlobal('indexedDB', indexedDB);
    const phone = await local();
    await expect(phone.set('snapshot', 1)).resolves.toBeUndefined();
    await expect(phone.get('snapshot')).resolves.toBeUndefined();
    await expect(phone.clear()).resolves.toBeUndefined();
  });
});
