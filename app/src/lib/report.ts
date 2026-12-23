/** What a scan says it did. */
import type { Capture, Scan, ScanEntry } from '../api';
import type { Library } from '../data/library';
import { brief, capital, plural } from './text';
import { roomName } from './view';

/** Most of what a scan brings stood there all along, and only gets its name now: that isn't new. A second copy is one more of a book we have. */
function named(entries: Pick<ScanEntry, 'type' | 'again'>[]): { books: number; again: number } {
  const all = entries.filter((e) => e.type === 'new');
  const again = all.filter((e) => e.again).length;
  return { books: all.length - again, again };
}
const copies = (n: number) => plural(n, 'second copy', 'second copies');

/** "5 named and 8 second copies", over a long list. */
export function fresh(entries: Pick<ScanEntry, 'type' | 'again'>[]): string {
  const { books, again } = named(entries);
  return [books && `${books} named`, again && copies(again)].filter(Boolean).join(' and ');
}

/** The most telling first, and then what else there is to say. */
export function told({ counts: c, entries = [] }: Pick<Scan, 'counts' | 'entries'>, otherwise: string): [head: string, ...rest: string[]] {
  const { books, again } = named(entries);
  const parts = [
    books && `${plural(books, 'book has', 'books have')} a name now`,
    again && (books ? `${again} more ${again === 1 ? 'is a second copy' : 'are second copies'}` : copies(again)),
    c.moved_in && `${plural(c.moved_in, 'book')} moved here from another shelf`,
    c.found && `${plural(c.found, 'book')} came back`,
    c.not_seen && `${plural(c.not_seen, 'book')} ${c.not_seen === 1 ? "isn't" : "aren't"} there any more`,
    c.needs_photo && `${plural(c.needs_photo, 'book')} couldn't be read`,
    c.unchanged && `${plural(c.unchanged, 'book')} ${c.unchanged === 1 ? 'is' : 'are'} where you left ${c.unchanged === 1 ? 'it' : 'them'}`,
  ].filter((s): s is string => Boolean(s));
  return parts.length ? (parts as [string]) : [otherwise];
}

/** Which part of the house a scan was of, for a list of them: "Study · right, 5th shelf". */
export function whereOf({ shelves, overview, photos, lost, status }: Scan, library: Library): string {
  const places = shelves.flatMap((id) => library.shelves.get(id) ?? []);
  const [first] = places;
  const count = plural(photos, 'photo');
  if (!first) return status !== 'done' || overview || lost >= photos ? count : photos > 1 ? `${photos} photos of books in your hand` : 'A book in your hand';
  if (overview) return `${capital(first.unit.name)}, all of it`;
  const room = places.every((p) => p.unit === first.unit) && roomName(library, first.unit);
  const shelf = places.length > 1 ? plural(places.length, 'shelf', 'shelves') : brief(first.shelf.name);
  return capital([room, shelf].filter(Boolean).join(' · '));
}

/** What came of it: "4 named, 2 moved". A scan doesn't know what was done with a book in somebody's hand. */
export function outcome({ status, counts: c, lost, overview, shelves }: Scan): string {
  if (status === 'open') return 'not finished yet';
  if (status === 'processing') return 'being read';
  if (status === 'failed') return 'could not be finished';
  if (status === 'undone') return 'undone';
  const moved = (c.moved_in ?? 0) + (c.moved_within ?? 0);
  const parts = [c.new && `${c.new} named`, moved && `${moved} moved`, c.found && `${c.found} back`, c.not_seen && `${c.not_seen} not seen`, !overview && lost && `${plural(lost, 'photo needs', 'photos need')} your help`];
  return parts.filter(Boolean).join(', ') || (shelves.length || overview ? 'nothing changed' : '');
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

export const isRead = ({ status }: Pick<Capture, 'status'>) => status === 'done' || status === 'failed';

/** The shelves these photos were taken of. A neighbour of which a corner can be seen isn't one of them. */
export const shelvesOn = (captures: Pick<Capture, 'shelf' | 'loose'>[]) => captures.flatMap((c) => (c.shelf && !c.loose ? [c.shelf] : []));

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
