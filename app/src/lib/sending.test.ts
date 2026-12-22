import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, HttpError, Offline, type Capture, type Scan } from '../api';
import { allSent, moveTo, send, tidy } from './sending';

const told = vi.hoisted(() => [] as string[]);
vi.mock('../components/Toasts', () => ({ toast: (text: string) => void told.push(text) }));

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

  it('a file that is no photo is left out, and the rest goes on', async () => {
    vi.spyOn(api, 'scan').mockResolvedValue({ status: 'open' } as Scan);
    answers = [() => { throw new HttpError(409, "That file isn't a photo I can open"); }];
    send('five', [photo('a'), photo('b')]);
    await allSent('five');
    expect(there).toEqual({ five: ['b'] });
    expect(told).toEqual(["That file isn't a photo I can open"]);
  });
});
