/** What a scan says it did. */
import type { Scan, ScanEntry } from '../api';
import { plural } from './text';

/** "5 new books and 8 you already had": a second copy is new on this shelf, but not in the library. */
export function fresh(entries: Pick<ScanEntry, 'type' | 'again'>[]): string {
  const all = entries.filter((e) => e.type === 'new');
  const again = all.filter((e) => e.again).length;
  const parts = [all.length > again && plural(all.length - again, 'new book'), again && (all.length > again ? `${again} you already had` : `${plural(again, 'book')} you already had`)];
  return parts.filter(Boolean).join(' and ');
}

/** The most telling first, and then what else there is to say. */
export function told({ counts: c, entries = [] }: Pick<Scan, 'counts' | 'entries'>, otherwise: string): [head: string, ...rest: string[]] {
  const parts = [
    fresh(entries),
    c.moved_in && `${plural(c.moved_in, 'book')} moved here from another shelf`,
    c.found && `${plural(c.found, 'book')} came back`,
    c.not_seen && `${plural(c.not_seen, 'book')} ${c.not_seen === 1 ? "isn't" : "aren't"} there any more`,
    c.needs_photo && `${plural(c.needs_photo, 'book')} couldn't be read`,
    c.unchanged && `${plural(c.unchanged, 'book')} ${c.unchanged === 1 ? 'is' : 'are'} where you left ${c.unchanged === 1 ? 'it' : 'them'}`,
  ].filter((s): s is string => Boolean(s));
  return parts.length ? (parts as [string]) : [otherwise];
}

/** The first look at a new place with hardly a thing on every shelf: perhaps the photo was of something else. */
export const isDoubtful = ({ overview, status, shelves, entries = [], counts }: Scan) =>
  overview && status === 'done' && shelves.length > 2 && entries.length + (counts.unchanged ?? 0) <= shelves.length;
