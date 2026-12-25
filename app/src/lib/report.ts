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
  return [books && `${books} recognised`, again && copies(again)].filter(Boolean).join(' and ');
}

type Now = Pick<Scan, 'counts'> & { entries: ScanEntry[] };

/**
 * What came of the books on the photos, as things are now: somebody may have answered a question since,
 * or named a spine that couldn't be read. `isHere`: the library is the one after this scan.
 */
export function asNow({ counts, entries }: Pick<Scan, 'counts' | 'entries'>, library: Library, isHere = true): Now {
  if (!entries) return { counts, entries: [] };
  const now = entries.flatMap((e): ScanEntry[] => {
    if (!e.placement || (e.type !== 'to_review' && e.type !== 'needs_photo')) return [e];
    const item = library.items.get(e.placement);
    if (!item) return [isHere ? { ...e, type: 'needs_photo' } : e];
    if (item.question) return [{ ...e, type: 'to_review' }];
    if (item.copy && item.copy === e.stood) return [{ ...e, type: 'moved_within', copy: item.copy }]; // it is still that book
    const stood = e.stood && library.copies.get(e.stood);
    const gone: ScanEntry[] = stood && stood.status === 'missing' && !entries.some((o) => o.copy === e.stood) ? [{ type: 'not_seen', compartment: e.compartment, copy: e.stood, title: library.works.get(stood.work)?.title }] : [];
    if (item.kind === 'prop') return [{ ...e, type: 'prop' }, ...gone];
    return [item.copy ? { ...e, type: 'new', copy: item.copy, title: library.bookOf(item)?.work.title ?? e.title } : { ...e, type: 'needs_photo' }, ...gone];
  });
  const sums: Scan['counts'] = { unchanged: counts.unchanged, far: counts.far };
  for (const { type } of now) sums[type] = (sums[type] ?? 0) + 1;
  const { again } = named(now);
  if (again) sums.again = again;
  return { entries: now, counts: sums };
}

/** Every book on the photos is in one of these, so together they are all of them. */
const ON_PHOTO = ['new', 'moved_in', 'found', 'to_review', 'unchanged', 'moved_within', 'needs_photo', 'far'] as const;

/** How many books there are on the photos of a scan that is over, a book on two of them counted once. */
export const booksIn = ({ counts }: Pick<Scan, 'counts'>) => ON_PHOTO.reduce((sum, type) => sum + (counts[type] ?? 0), 0);

/**
 * What a scan did, the most telling first. Then how many books it was of, and what became of each. `hands`: the
 * books in it that somebody held.
 */
export function told({ counts: c, entries }: Now, otherwise: string, hands = 0): [head: string, ...rest: string[]] {
  const { books, again } = named(entries);
  const stood = (c.unchanged ?? 0) + (c.moved_within ?? 0);
  const gone = c.not_seen && `${plural(c.not_seen, 'book')} ${c.not_seen === 1 ? "isn't" : "aren't"} there any more`;
  const [head = otherwise] = [
    books && `${plural(books, 'book')} recognised`,
    again && copies(again),
    c.moved_in && `${plural(c.moved_in, 'book')} moved here from another shelf`,
    c.found && `${plural(c.found, 'book was', 'books were')} found again`,
    gone,
    c.to_review && `${plural(c.to_review, 'book')} to check`,
    c.needs_photo && `${plural(c.needs_photo, 'book')} couldn't be read`,
  ].filter((s): s is string => Boolean(s));
  const parts = [
    books && `${books} recognised`,
    again && copies(again),
    c.moved_in && `${c.moved_in} moved here`,
    c.found && `${c.found} found again`,
    c.to_review && `${c.to_review} to check`,
    stood && `${stood} ${stood === 1 ? 'was' : 'were'} there already`,
    c.needs_photo && `${c.needs_photo} couldn't be read`,
    c.far && `${c.far} too far away to read`,
    hands && `${hands} in your hand`,
  ].filter(Boolean);
  const all = booksIn({ counts: { ...c, new: books + again } }) + hands;
  const sum = parts.length > 1 ? `${all} books in this scan: ${parts.join(', ')}` : all === stood && stood ? (stood === 1 ? 'The one book in this scan was there already' : `All ${stood} books in this scan were there already`) : '';
  return [head, sum, head === gone ? '' : gone].filter((s): s is string => Boolean(s)) as [string];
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

/** What came of it, in the numbers of the report: "4 recognised, 2 moved here". A scan doesn't know what was done with a book in somebody's hand. */
export function outcome({ status, counts: c, lost, overview, shelves }: Scan): string {
  if (status === 'open') return 'not finished yet';
  if (status === 'processing') return 'being read';
  if (status === 'failed') return 'could not be finished';
  if (status === 'undone') return 'undone';
  const again = c.again ?? 0;
  const books = (c.new ?? 0) - again;
  const parts = [books && `${books} recognised`, again && copies(again), c.moved_in && `${c.moved_in} moved here`, c.found && `${c.found} found again`, c.to_review && `${c.to_review} to check`, c.not_seen && `${c.not_seen} not seen`, !overview && lost && `${plural(lost, 'photo needs', 'photos need')} your help`];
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
