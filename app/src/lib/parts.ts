/**
 * Parts of the app that are fetched when they are needed. One that is here already opens in the same
 * moment. `lazy` by itself always waits for a promise, and then nothing is shown for a third of a second.
 */
export function part<T>(load: () => Promise<T>): () => Promise<T> {
  let here: T | undefined;
  return () => (here ? ({ then: (done: (it: T) => void) => done(here!) } as Promise<T>) : load().then((it) => (here = it)));
}

/** Fetches it before anybody needs it. What doesn't arrive is asked for again then. */
export const ahead = (load: () => Promise<unknown>) => void load().then(() => {}, () => {});

export const loadExplore = part(() => import('../screens/ExploreScreen'));
export const loadLens = part(() => import('../screens/LensScreen'));
export const loadTyped = part(() => import('../screens/TypedScreen'));
export const loadScan = part(() => import('../screens/ScanSessionScreen'));
