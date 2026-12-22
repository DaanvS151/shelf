/** What a scan says it did. */
import type { Capture, Scan, ScanEntry } from '../api';
import { plural } from './text';

/** "5 new books and 8 second copies": a second copy is new on this shelf, but not in the library. */
export function fresh(entries: Pick<ScanEntry, 'type' | 'again'>[]): string {
  const all = entries.filter((e) => e.type === 'new');
  const again = all.filter((e) => e.again).length;
  const parts = [all.length > again && plural(all.length - again, 'new book'), again && plural(again, 'second copy', 'second copies')];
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

/**
 * What only a person can say about a photo: `failed`: whether to try again; `empty`: whether there is
 * a book in it after all; `title`: which book somebody holds; `shelf`: what it shows; `elsewhere`:
 * which of two shelves it is.
 */
export type Ask = 'failed' | 'empty' | 'title' | 'shelf' | 'elsewhere';
export function askOf(c: Pick<Capture, 'status' | 'loose' | 'found' | 'placed' | 'spines' | 'elsewhere' | 'left'>): Ask | undefined {
  if (c.status === 'failed') return 'failed';
  if (c.status !== 'done') return undefined;
  if (c.loose) return c.loose.length ? undefined : 'title';
  if (!c.found && (c.left || !c.placed || !c.spines?.length)) return 'empty';
  if (!c.placed) return 'shelf';
  return c.elsewhere ? 'elsewhere' : c.left ? 'shelf' : undefined;
}

/** How many books there are on these photos. One that is on two of them is one book. */
export function seenOn(captures: Pick<Capture, 'id' | 'shelf' | 'spines' | 'loose'>[]): number {
  const most = new Map<string, number>();
  for (const { id, shelf, spines, loose } of captures) {
    const here = new Map<string, number>();
    const names = loose?.map((b) => b.title) ?? spines?.flatMap((s) => (s.state === 'object' ? [] : s.state === 'unread' ? `unread on ${shelf ?? id}` : (s.title ?? ''))) ?? [];
    for (const name of names) here.set(name, (here.get(name) ?? 0) + 1);
    for (const [name, count] of here) most.set(name, Math.max(count, most.get(name) ?? 0));
  }
  return [...most.values()].reduce((sum, n) => sum + n, 0);
}
