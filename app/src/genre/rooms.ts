/** Which genres have a room of their own, and what is fetched ahead for it. Small on purpose: the 3D comes with GenreRoom. */
import { api } from '../api';
import type { Library } from '../data/library';
import { ahead, isSlow, part } from '../lib/parts';
import doors from './doors.webp';
import { askPack, packAt } from './pack';

/** Only their names are used: a pack is fetched when somebody goes there. */
const KEYS = new Set(
  Object.keys(import.meta.glob('../../public/genres/*.bin'))
    .map((path) => path.split('/').at(-1)!.replace('.bin', ''))
    .sort(),
);
/** Its picture is on doors.webp, which has them side by side in this order (twin/genres/doors.py): how far along, in percent. */
export const doorAt = (key: string) => ({ backgroundImage: `url(${doors})`, backgroundSize: `${KEYS.size * 100}% 100%`, backgroundPositionX: `${([...KEYS].indexOf(key) / Math.max(1, KEYS.size - 1)) * 100}%` });
/** What this phone can't draw: then it is the wall of covers from then on. */
const failed = new Set<string>();

export const loadRoom = part(() => import('../components/GenreRoom'));

const saves = () => Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
/** Whether this genre opens in its room, on this phone. */
export const hasRoom = (key: string) => KEYS.has(key) && !failed.has(key) && typeof WebGL2RenderingContext !== 'undefined' && !saves();
export const noRoom = (key: string) => void failed.add(key);

const PATIENCE = 6000; // ms; whoever waits longer gets the covers

/** Calls `tired` once somebody has looked for so long at what isn't there yet: from anew when they were away. Gives what calls it off. */
export function whileSeen(tired: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const begin = () => {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(tired, PATIENCE);
  };
  document.addEventListener('visibilitychange', begin);
  begin();
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', begin);
  };
}

/** Somebody looks at the list of genres: what every room needs, so that the books leave at once. */
export function getReady(library: Library) {
  if (!KEYS.size || saves()) return;
  ahead(loadRoom);
  if (isSlow()) return;
  for (const unit of library.data.units) ahead(() => api.spines(unit.id));
}

/** A finger is on this genre. */
export function aheadOf(key: string) {
  if (!hasRoom(key)) return;
  ahead(loadRoom);
  ahead(() => askPack(packAt(key)));
}
