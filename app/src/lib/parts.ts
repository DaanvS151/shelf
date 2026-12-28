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

/** A line, or somebody's wish, that leaves no room for what is only likely to be needed. */
export function isSlow(): boolean {
  const { connection } = navigator as { connection?: { saveData?: boolean; effectiveType?: string } };
  return Boolean(connection?.saveData || (connection?.effectiveType && connection.effectiveType !== '4g'));
}

export const loadExplore = part(() => import('../screens/ExploreScreen'));
export const loadLens = part(() => import('../screens/LensScreen'));
export const loadFind = part(() => import('../screens/FindScreen'));
export const loadTyped = part(() => import('../screens/TypedScreen'));
export const loadScan = part(() => import('../screens/ScanSessionScreen'));

/** Every other screen, and what a librarian does: all are fetched once the first one is there, for a phone that loses its signal. */
export const rest = {
  AskScreen: part(() => import('../screens/AskScreen')),
  ChatsScreen: part(() => import('../screens/ChatsScreen')),
  LibrariansScreen: part(() => import('../screens/LibrariansScreen')),
  HistoryScreen: part(() => import('../screens/HistoryScreen')),
  YouScreen: part(() => import('../screens/YouScreen')),
  ScanScreen: part(() => import('../screens/ScanScreen')),
  ReviewScreen: part(() => import('../screens/ReviewScreen')),
  UnnamedScreen: part(() => import('../screens/UnnamedScreen')),
  FindBookScreen: part(() => import('../screens/FindBookScreen')),
  GenresScreen: part(() => import('../screens/GenresScreen')),
  SurpriseScreen: part(() => import('../screens/SurpriseScreen')),
  BlindDateScreen: part(() => import('../screens/BlindDateScreen')),
  ColoursScreen: part(() => import('../screens/ColoursScreen')),
  YearsScreen: part(() => import('../screens/YearsScreen')),
  PopUpsScreen: part(() => import('../screens/PopUpsScreen')),
  NextScreen: part(() => import('../screens/NextScreen')),
  TasteScreen: part(() => import('../screens/TasteScreen')),
  NewPlaceScreen: part(() => import('../screens/NewPlaceScreen')),
  MoreScreens: part(() => import('../screens/MoreScreens')),
  ProblemsScreen: part(() => import('../screens/ProblemsScreen')),
  Egg: part(() => import('../eggs')),
};

/** The voices that can be fetched, a part of two of those screens. Only the preview has them. */
export const loadVoices = import.meta.env.MODE === 'demo' ? part(() => import('../demo/OwnVoices')) : undefined;
