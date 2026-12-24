import { afterEach, expect, it, vi } from 'vitest';
import { Incoming } from './incoming';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** An answer that comes in piece by piece. */
function answer() {
  let to!: ReadableStreamDefaultController<Uint8Array>;
  const gone = vi.fn();
  const response = new Response(new ReadableStream<Uint8Array>({ start: (it) => void (to = it), cancel: gone }));
  return { response, gone, write: () => to.enqueue(new Uint8Array(9)), end: () => to.close() };
}

it('may take as long as it likes, as long as it goes on', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {});
  const { response, write, end, gone } = answer();
  const { ready } = new Incoming(Promise.resolve(response));
  for (let n = 0; n < 4; n++) {
    await vi.advanceTimersByTimeAsync(20_000);
    write();
  }
  end();
  expect(await ready).toBe(true);
  expect(gone).not.toHaveBeenCalled();
});

it('is given up when nothing more comes', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {});
  const { response, write, gone } = answer();
  const { ready } = new Incoming(Promise.resolve(response));
  write();
  await vi.advanceTimersByTimeAsync(31_000);
  expect(await ready).toBe(false);
  expect(gone).toHaveBeenCalled();
});
