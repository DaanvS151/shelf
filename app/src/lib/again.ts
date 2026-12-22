/**
 * When is it worth asking the server again? The phone only says "online" after it said "offline",
 * and with one bar of signal, or a server at home that is restarting, it never does. So: when the
 * phone says so, when somebody looks at the app again, and otherwise after a while.
 */
const FIRST = 10_000;
const LONGEST = 60_000;

/** Calls `what` once, as soon as it is worth trying. `failed`: how often it went wrong before; then it waits longer. Gives what calls it off. */
export function whenBack(what: () => void, failed = 0): () => void {
  const page = globalThis.document as Document | undefined;
  const seen = () => page?.visibilityState !== 'hidden';
  const stop = () => {
    clearTimeout(timer);
    globalThis.removeEventListener?.('online', go);
    page?.removeEventListener('visibilitychange', look);
  };
  const go = () => {
    stop();
    what();
  };
  // Nobody is looking: then it waits until somebody is.
  const look = () => void (seen() && go());
  const timer = setTimeout(look, Math.min(FIRST * (failed + 1), LONGEST));
  globalThis.addEventListener?.('online', go);
  page?.addEventListener('visibilitychange', look);
  return stop;
}
