import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { patient } from './patient';

const wire = new EventTarget();
beforeEach(() => (vi.useFakeTimers(), vi.stubGlobal('addEventListener', wire.addEventListener.bind(wire))));
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

const gone = () => new TypeError('Failed to fetch');

describe('what a dropped connection kept back', () => {
  it('is asked for again, and comes', async () => {
    const ask = vi.fn().mockRejectedValueOnce(gone()).mockRejectedValueOnce(gone()).mockResolvedValue('rug');
    const got = patient(ask);
    await vi.advanceTimersByTimeAsync(700 + 2500);
    await expect(got).resolves.toBe('rug');
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('comes as soon as the connection is back', async () => {
    const ask = vi.fn().mockRejectedValueOnce(gone()).mockResolvedValue('rug');
    const got = patient(ask, undefined, [60_000]);
    await vi.advanceTimersByTimeAsync(10);
    wire.dispatchEvent(new Event('online'));
    await expect(got).resolves.toBe('rug');
  });

  it('is given up in the end, with the reason', async () => {
    const ask = vi.fn().mockRejectedValue(gone());
    const got = expect(patient(ask)).rejects.toThrow('Failed to fetch');
    await vi.runAllTimersAsync();
    await got;
    expect(ask).toHaveBeenCalledTimes(4);
  });

  it('is not asked for again when there is none, or nobody waits for it any more', async () => {
    const none = vi.fn().mockRejectedValue(new Error('404'));
    await expect(patient(none)).rejects.toThrow('404');
    expect(none).toHaveBeenCalledOnce();

    const left = new AbortController();
    const ask = vi.fn().mockRejectedValue(gone());
    const got = expect(patient(ask, left.signal)).rejects.toThrow('left');
    await vi.advanceTimersByTimeAsync(10);
    left.abort(new Error('left'));
    await vi.runAllTimersAsync();
    await got;
    expect(ask).toHaveBeenCalledOnce();
  });
});
