import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from '../lib/diary';
import { claude, explain, inTime, listed, type SampleOptions } from './claude';

/** Claude, who fails a number of times before the answer comes. */
function failing(...errors: unknown[]) {
  const asked = vi.fn(async (_: unknown, options?: SampleOptions) => {
    if (errors.length) throw errors.shift();
    options?.onText?.({ text: 'Yes.', delta: 'Yes.' });
    return { text: 'Yes.', truncated: false };
  });
  vi.stubGlobal('window', { claude: { use: async () => Object.assign(asked, { json: asked, limits: async () => ({}) }) } });
  return asked;
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => (vi.useRealTimers(), void vi.unstubAllGlobals()));
const ask = async (options?: SampleOptions) => {
  const answer = (await claude())('Well?', options).then((a) => a.text, (e: { code?: string }) => `no: ${e.code ?? 'broken'}`);
  await vi.runAllTimersAsync();
  return answer;
};

describe('a question whose connection breaks', () => {
  it('is asked once more by itself', async () => {
    const asked = failing(new TypeError('network error'));
    expect(await ask()).toBe('Yes.');
    expect(asked).toHaveBeenCalledTimes(2);
  });
  it('is given up the second time', async () => {
    failing(new TypeError('network error'), { code: 'upstream_error' });
    expect(await ask()).toBe('no: upstream_error');
  });
  it('is not asked again when it was refused, or stopped, or half answered', async () => {
    const refused = failing({ code: 'rate_limited' });
    expect(await ask()).toBe('no: rate_limited');
    expect(refused).toHaveBeenCalledTimes(1);
    const stopped = failing(new TypeError('network error'));
    expect(await ask({ signal: AbortSignal.abort() })).toBe('no: broken');
    expect(stopped).toHaveBeenCalledTimes(1);
    const half = vi.fn(async (_: unknown, options?: SampleOptions) => {
      options?.onText?.({ text: 'Ye', delta: 'Ye' });
      throw new TypeError('network error');
    });
    vi.stubGlobal('window', { claude: { use: async () => half } });
    expect(await ask({ onText: () => undefined })).toBe('no: broken');
    expect(half).toHaveBeenCalledTimes(1);
  });
});

describe('an answer that never comes', () => {
  it('is given up after a while, which is in the log, also when whoever was asked doesn’t listen', async () => {
    const given = inTime(90, () => new Promise(() => undefined)).catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(91_000);
    expect(await given).toContain('There was no answer');
    expect(log.lines.at(-1)).toMatchObject({ kind: 'answer', facts: { why: 'too late', seconds: 90 } });
    expect(await inTime(90, async () => 'Yes.')).toBe('Yes.');
  });
});

describe('what went wrong', () => {
  it('is told in plain words when the answer isn’t what was asked for', () => {
    const garbled = (() => {
      try {
        return JSON.parse('Good, that helps.') as Error;
      } catch (error) {
        return error;
      }
    })();
    expect(explain(garbled).message).toBe('That didn’t work this time. Try again.');
    expect(() => listed(['Dune'], 'books')).toThrow('didn’t work this time');
    expect(log.lines.at(-1)).toMatchObject({ kind: 'answer', facts: { why: 'garbled' } });
  });
  it('is put down to this app when this app stumbled, and to the connection when that broke', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(explain(new TypeError("Cannot read properties of undefined (reading 'x')")).message).toContain('in this app');
    expect(explain(new TypeError('Failed to fetch')).message).toContain('There was no answer');
    expect(explain({ code: 'prompt_too_large' }).message).toContain('too much at once');
    expect(explain({ code: 'upstream_error' }).message).toContain('There was no answer');
  });
});
