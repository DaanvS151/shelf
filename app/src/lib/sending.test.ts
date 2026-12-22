import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, HttpError, Offline, type Capture, type Scan } from '../api';
import { allSent, forgetPhotos, moveTo, send, tidy } from './sending';

const told = vi.hoisted(() => [] as string[]);
vi.mock('../components/Toasts', () => ({ toast: (text: string) => void told.push(text) }));

vi.stubGlobal('indexedDB', new IDBFactory());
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

const photo = (name: string) => new Blob([name]);
/** What reached the server, per scan. */
let there: Record<string, string[]>;
let answers: (() => Promise<void> | void)[];
beforeEach(() => {
  told.length = 0;
  there = {};
  answers = [];
  vi.spyOn(api, 'addPhoto').mockImplementation(async (scan, blob) => {
    await answers.shift()?.();
    (there[scan] ??= []).push(await blob.text());
    return { id: `c${there[scan].length}` } as Capture;
  });
});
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
});
