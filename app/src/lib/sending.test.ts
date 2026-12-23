import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, HttpError, Offline, type Capture, type Scan } from '../api';
import { local } from '../data/local';
import { allSent, begin, beginAgain, forget, forgetPhotos, leaveOut, moveTo, NEXT, send, sendAgain, tidy, tooLate, useShots } from './sending';

const told = vi.hoisted(() => [] as string[]);
// Outside a component the hook only has to hand over what there is now.
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useSyncExternalStore: (look: (l: () => void) => void, now: () => unknown) => (look(() => {}), now()) }));
vi.mock('../components/Toasts', () => ({ toast: (text: string) => void told.push(text) }));

const phone = new IDBFactory();
vi.stubGlobal('indexedDB', phone);
vi.stubGlobal('IDBKeyRange', IDBKeyRange);

/** This part of the app after it was closed and opened again, with what stood on the phone. */
async function reopened() {
  vi.resetModules();
  const [sending, home] = await Promise.all([import('./sending'), import('../api')]);
  const arrived: string[] = [];
  vi.spyOn(home.api, 'addPhoto').mockImplementation(async (scan, blob, shelf) => {
    arrived.push([scan, await blob.text(), shelf].join(' ').trim());
    return { id: `d${arrived.length}` } as Capture;
  });
  return { ...sending, arrived };
}

const shotsOf = (scan: string) => useShots(scan).map((s) => s.id);
const photo = (name: string) => new Blob([name]);
/** What reached the server, per scan. */
let there: Record<string, string[]>;
let answers: (() => Promise<void> | void)[];
beforeEach(async () => {
  await local.clear();
  told.length = 0;
  there = {};
  answers = [];
  vi.spyOn(api, 'addPhoto').mockImplementation(async (scan, blob) => {
    await answers.shift()?.();
    (there[scan] ??= []).push(await blob.text());
    return { id: `c${there[scan].length}` } as Capture;
  });
});
/** What stands on the phone, for when the app is closed. */
const kept = async () => (await local.all<{ photo: Blob; late?: boolean }>('photo/')).length;
const fails = (error: Error) => () => {
  throw error;
};
const finished = () => {
  throw new HttpError(409, 'This scan is already finished; start a new one');
};

describe('photos on their way to a scan', () => {
  it('whoever opens the scan again waits for the ones that are still being sent', async () => {
    let arrive = () => {};
    answers = [() => new Promise<void>((done) => (arrive = done))];
    send('one', [photo('a'), photo('b')]);
    send('one', [photo('c')]);
    tidy('one'); // the camera is left
    const all = allSent('one');
    expect(there).toEqual({});
    arrive();
    await all;
    expect(there).toEqual({ one: ['a', 'b', 'c'] });
  });

  it('without a connection a photo waits, and keeps its turn', async () => {
    vi.useFakeTimers();
    answers = [() => { throw new Offline(); }];
    send('two', [photo('a'), photo('b')]);
    await vi.advanceTimersByTimeAsync(4100);
    vi.useRealTimers();
    await allSent('two');
    expect(there).toEqual({ two: ['a', 'b'] });
  });

  it('what comes too late for a finished scan is kept for the next', async () => {
    vi.spyOn(api, 'scan').mockResolvedValue({ status: 'done' } as Scan);
    answers = [() => {}, finished, finished];
    send('three', [photo('a'), photo('b'), photo('c')]);
    await allSent('three');
    expect(told).toEqual([]);
    moveTo('three', 'four');
    await allSent('four');
    expect(there).toEqual({ three: ['a'], four: ['b', 'c'] });
  });

  it('go on after the app was closed, in their order, and only once', async () => {
    answers = [() => {}, () => new Promise(() => {})]; // the second never gets an answer
    send('six', [photo('a'), photo('b')], 'top');
    send('six', [photo('c')]);
    await vi.waitFor(() => expect(answers).toEqual([]));
    const next = await reopened();
    await next.resume();
    await next.allSent('six');
    expect(next.arrived).toEqual(['six b top', 'six c']);
    const later = await reopened();
    await later.resume();
    expect(later.arrived).toEqual([]);
  });

  it('leave the phone with somebody who signs out', async () => {
    answers = [() => { throw new HttpError(401, 'Sign in first'); }];
    send('seven', [photo('a')]);
    await allSent('seven');
    forgetPhotos();
    const next = await reopened();
    await next.resume();
    expect(next.arrived).toEqual([]);
  });

  it('a file that is no photo is left out, and the rest goes on', async () => {
    vi.spyOn(api, 'scan').mockResolvedValue({ status: 'open' } as Scan);
    answers = [() => { throw new HttpError(409, "That file isn't a photo I can open"); }];
    send('five', [photo('a'), photo('b')]);
    await allSent('five');
    expect(there).toEqual({ five: ['b'] });
    expect(told).toEqual(["That file isn't a photo I can open"]);
  });

  it('are not lost when nobody can say whether the scan is over', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    vi.spyOn(api, 'scan').mockRejectedValueOnce(new Offline()).mockRejectedValueOnce(new HttpError(500, 'Oops')).mockResolvedValue({ status: 'done' } as Scan);
    answers = [finished, finished, finished, finished];
    send('eight', [photo('a'), photo('b')]);
    const all = allSent('eight');
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
    await all;
    expect(told).toEqual([]);
    expect(await kept()).toBe(2);
    moveTo('eight', 'nine');
    await allSent('nine');
    expect(there).toEqual({ nine: ['a', 'b'] });
  });

  it('are kept when the server is in trouble, and sent when somebody asks', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const full = fails(new HttpError(507, 'The disk of the server is full'));
    answers = [full, full, full, full];
    send('ten', [photo('a'), photo('b')], 'top');
    const all = allSent('ten');
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
    await all;
    expect(there).toEqual({});
    expect(told).toEqual(['The disk of the server is full. The photo is kept, and you can send it again.']);
    expect(await kept()).toBe(2);
    sendAgain('ten');
    await allSent('ten');
    expect(there).toEqual({ ten: ['a', 'b'] });
    expect(await kept()).toBe(0);
  });

  it('that never got there before the scan was finished can go to a new one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const oops = fails(new HttpError(500, 'Something went wrong (500)'));
    answers = [oops, oops, oops];
    send('eleven', [photo('a')]);
    const all = allSent('eleven');
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
    await all;
    tooLate('eleven');
    moveTo('eleven', 'twelve');
    await allSent('twelve');
    expect(there).toEqual({ twelve: ['a'] });
  });

  it('of a scan that is gone are kept until somebody leaves them out', async () => {
    answers = [fails(new HttpError(404, "That scan doesn't exist"))];
    send('gone', [photo('a')]);
    await allSent('gone');
    expect(told).toEqual([]);
    expect(await kept()).toBe(1);
    leaveOut('gone');
    await vi.waitFor(async () => expect(await kept()).toBe(0));
    moveTo('gone', 'next');
    await allSent('next');
    expect(there).toEqual({});
  });

  it('are made smaller first when they have a hundred megapixels', async () => {
    const drawn = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toBlob: (done: (b: Blob) => void) => done(new Blob(['small'])) };
    vi.stubGlobal('createImageBitmap', async () => ({ width: 12_000, height: 9000, close: () => {} }));
    vi.stubGlobal('document', { createElement: () => drawn });
    send('thirteen', [new Blob([new Uint8Array(30_000_000)], { type: 'image/jpeg' })]);
    await allSent('thirteen');
    expect([drawn.width, drawn.height]).toEqual([4096, 3072]);
    expect(there).toEqual({ thirteen: ['small'] });
    vi.unstubAllGlobals();
    vi.stubGlobal('indexedDB', phone);
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  it('that were left out of the scan are gone here as well', async () => {
    useShots('fourteen'); // somebody stands at the camera, so what has arrived stays in the strip
    send('fourteen', [photo('a'), photo('b')]);
    await allSent('fourteen');
    forget('fourteen', 'c1');
    expect(shotsOf('fourteen')).toEqual(['c2']);
  });
});

describe('photos that are there before their scan', () => {
  const scan = (id: string) => vi.spyOn(api, 'startScan').mockResolvedValue({ id } as Scan);

  it('go to the scan that begins with them', async () => {
    scan('eleven');
    expect(await begin([photo('a')], 'top')).toBe('eleven');
    await allSent('eleven');
    expect(there).toEqual({ eleven: ['a'] });
    expect(api.addPhoto).toHaveBeenCalledWith('eleven', expect.anything(), 'top');
    expect(await kept()).toBe(0);
  });

  it('are kept when no scan can begin, and go to the first one that can', async () => {
    vi.spyOn(api, 'startScan').mockRejectedValue(new Offline());
    await expect(begin([photo('a'), photo('b')], 'top')).rejects.toThrow();
    expect(useShots(NEXT)).toMatchObject([{ late: true, shelf: 'top' }, { late: true }]);
    expect(await kept()).toBe(2);
    scan('twelve');
    await beginAgain(NEXT);
    await allSent('twelve');
    expect(there).toEqual({ twelve: ['a', 'b'] });
    expect([useShots(NEXT), await kept()]).toEqual([[], 0]);
  });

  it('are still there when the app was closed before the server answered', async () => {
    vi.spyOn(api, 'startScan').mockReturnValue(new Promise(() => {}));
    void begin([photo('a')], 'top');
    await vi.waitFor(async () => expect(await kept()).toBe(1));
    const { resume, useLate } = await reopened();
    await resume();
    expect(useLate()).toBe(NEXT);
  });
});
