import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keep } from '../../lib/keep';
import type { Maker } from './can';
import type { List } from './files';
import { Own, type Host, type State } from './own';
import type { FromWorker, ToWorker } from './worker';

const file = (name: string, megabytes: number) => ({ file: name, bytes: megabytes * 1e6 });
const LIST: List = {
  engine: { quick: file('quick', 5), plain: file('plain', 4) },
  known: file('known', 15),
  parts: [{ ...file('one', 100), at: 0 }, { ...file('two', 80), at: 100 }],
  voices: { ...file('voices', 10), who: { plain: [0, 10], vimes: [10, 10] } },
};
const ALL = 210e6;

/** A phone: how quick it is, what it allows, and what it has. */
function phone({ speed = 3, wasm = 'yes', stores = true, breaks = '', error = 'RuntimeError' } = {}) {
  const here = new Set<string>();
  const asked: ToWorker[] = [];
  let maker: Maker;
  let ended = 0;
  const answer = (what: ToWorker): FromWorker | undefined => {
    if (breaks === `do ${what.do}`) return { did: 'fail', name: error, message: 'it broke' };
    if (what.do === 'begin') return { did: 'begin', way: 1 };
    if (what.do === 'part' || what.do === 'voices') return { did: what.do };
    if (what.do === 'say') return { did: 'say', id: what.id, sound: 3, work: 3 / speed, first: 0.2, bytes: 1e8 };
  };
  let hold: Promise<void> | undefined;
  const host: Host = {
    list: async () => LIST,
    isHere: async (name) => here.has(name),
    lasts: async () => stores,
    tidy: async () => {},
    forget: async (name) => void here.delete(name),
    async get({ file: name }, signal) {
      await hold;
      signal.throwIfAborted();
      if (breaks === name) throw new TypeError('Failed to fetch');
      if (stores) here.add(name);
      return new ArrayBuffer(8);
    },
    can: async () => {
      maker = {
        send: (what) => {
          asked.push(what);
          const back = answer(what);
          if (back) queueMicrotask(() => maker.hears(back));
        },
        hears: () => {},
        end: () => void ended++,
      };
      return wasm === 'yes' ? { maker, wasm, worker: 'file', quick: true } : { wasm, worker: 'blob', quick: false };
    },
    loudspeaker: () => ({ now: 0, wake: async () => true, play: (_sound, _at, heard) => (queueMicrotask(heard), () => {}) }),
  };
  const own = new Own(host);
  const states: State[] = [];
  own.subscribe(() => states.push(own.now()));
  return { own, asked, states, here, says: (what: FromWorker) => maker.hears(what), ended: () => ended, wait: (until?: Promise<void>) => (hold = until), mend: () => (breaks = '') };
}
const report = () => JSON.parse(keep.get('ownvoice') ?? '{}') as Record<string, unknown>;

beforeEach(() => {
  keep.set('voices', undefined);
  keep.set('ownvoice', undefined);
});

describe('their own voices', () => {
  it('are off until somebody asks for them, and tell what that takes', async () => {
    const { own, asked } = phone();
    await own.wake();
    expect(own.now()).toEqual({ is: 'absent' });
    await own.look();
    expect(own.now()).toMatchObject({ is: 'off', size: ALL, once: true });
    expect(asked).toEqual([]);
    expect(await own.say('Hello.', 'vimes')).toBe(false);
  });

  it('are fetched, tried and ready', async () => {
    const { own, states, asked } = phone();
    await own.on();
    expect(states.map(({ is }) => is).filter((is, n, all) => is !== all[n - 1])).toEqual(['fetching', 'trying', 'ready']);
    expect(states.filter((s) => s.is === 'fetching').at(-1)).toMatchObject({ size: ALL, done: ALL });
    expect(report()).toMatchObject({ wasm: 'yes', worker: 'file', way: 1, speed: 3, first: 0.2, stored: true });
    expect(keep.get('voices')).toBe('own');
    void own.say('Hello.', 'vimes');
    void own.say('Hello.', 'somebody new');
    await vi.waitFor(() => expect(asked.filter((what) => what.do === 'say' && what.id > 0)).toMatchObject([{ who: 'vimes' }, { who: 'plain' }]));
  });

  it('go back to the voices there were on a phone that is too slow', async () => {
    const { own, ended } = phone({ speed: 1.1 });
    await own.on();
    expect(own.now()).toEqual({ is: 'slow', speed: 1.1 });
    expect(own.ready).toBe(false);
    expect(ended()).toBe(1);
    expect(keep.get('voices')).toBeUndefined();
  });

  it('end when a phone gets slower and slower', async () => {
    const { own, says } = phone();
    await own.on();
    for (let n = 0; n < 5; n++) says({ did: 'say', id: 99, sound: 3, work: 4, first: 0.5, bytes: 1 });
    expect(own.now()).toEqual({ is: 'slow', speed: 0.75 });
  });

  it('are not possible where a page may not run them', async () => {
    const { own, states } = phone({ wasm: 'CompileError: refused' });
    await own.on();
    expect(own.now()).toEqual({ is: 'impossible' });
    expect(report()).toMatchObject({ wasm: 'CompileError: refused' });
    expect(states.some((s) => s.is === 'fetching' && s.done > 0)).toBe(false);
  });

  it('can be stopped while they are fetched, and go on later with what is here', async () => {
    const { own, here, wait, states } = phone();
    let go = () => {};
    wait(new Promise((next) => (go = next)));
    const first = own.on();
    await vi.waitFor(() => expect(own.now().is).toBe('fetching'));
    own.off();
    go();
    wait();
    await first;
    await vi.waitFor(() => expect(own.now()).toMatchObject({ is: 'off', size: ALL }));
    here.add('one');
    states.length = 0;
    await own.on();
    expect(states[0]).toEqual({ is: 'fetching', size: ALL - 100e6, done: 0 });
    expect(own.ready).toBe(true);
  });

  it('say so when the connection drops, and try again', async () => {
    const { own, mend } = phone({ breaks: 'two' });
    await own.on();
    await vi.waitFor(() => expect(own.now()).toMatchObject({ is: 'off', trouble: expect.stringContaining('connection') as string }));
    mend();
    await own.on();
    expect(own.ready).toBe(true);
  });

  it('fetch a damaged part again, and only that', async () => {
    const { own, here, mend } = phone({ breaks: 'do voices', error: 'TypeError' });
    await own.on();
    await vi.waitFor(() => expect(own.now()).toMatchObject({ is: 'off', size: 10e6, trouble: expect.stringContaining('damaged') as string }));
    expect(here.has('voices')).toBe(false);
    mend();
    await own.on();
    expect(own.ready).toBe(true);
  });

  it('say so when there is no memory for them', async () => {
    const { own, here } = phone({ breaks: 'do begin', error: 'RangeError' });
    await own.on();
    await vi.waitFor(() => expect(own.now()).toMatchObject({ is: 'off', trouble: expect.stringContaining('memory') as string }));
    expect(here.has('known')).toBe(true);
  });

  it('come back by themselves when everything is here, and are never fetched unasked', async () => {
    const { own, here } = phone();
    keep.set('voices', 'own');
    await own.wake();
    expect(own.now()).toMatchObject({ is: 'off' });
    for (const name of ['quick', 'known', 'one', 'two', 'voices']) here.add(name);
    await own.wake();
    expect(own.ready).toBe(true);
  });

  it('take a voice that has changed without asking again', async () => {
    const { own, here } = phone();
    keep.set('voices', 'own');
    for (const name of ['quick', 'known', 'one', 'two']) here.add(name);
    const { bytes } = LIST.voices;
    LIST.voices.bytes = 1.2e6;
    await own.wake();
    LIST.voices.bytes = bytes;
    expect(own.ready).toBe(true);
  });

  it('that break in the middle leave the rest to somebody else', async () => {
    const { own, says } = phone();
    await own.on();
    const said = own.say('One.', 'vimes');
    await Promise.resolve();
    await Promise.resolve();
    says({ did: 'fail', name: 'RuntimeError', message: 'out of bounds' });
    expect(await said).toBe(false);
    await vi.waitFor(() => expect(own.now()).toMatchObject({ is: 'off', trouble: expect.stringContaining('stopped') as string }));
  });
});
