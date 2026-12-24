/** So many milliseconds from now, or once there is a connection again. */
export const later = (ms: number) =>
  new Promise<unknown>((go) => {
    setTimeout(go, ms);
    addEventListener('online', go, { once: true });
  });

/**
 * Asks once more for what didn't arrive because the connection dropped. That happens most when a phone wakes up: the page
 * is drawn before its connection is back. Any other answer, "there is no such file" too, counts at once.
 */
export async function patient<T>(ask: () => Promise<T>, signal?: AbortSignal, waits = [700, 2500, 8000]): Promise<T> {
  for (const wait of waits) {
    try {
      return await ask();
    } catch (error) {
      if (!(error instanceof TypeError) || signal?.aborted) throw error; // what fetch and import() give without a connection
    }
    await later(wait);
    signal?.throwIfAborted();
  }
  return ask();
}
