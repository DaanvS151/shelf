import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claude, type SampleOptions } from './claude';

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
