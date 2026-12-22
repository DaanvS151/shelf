/** Looking for one book with the camera: is it in the photo, and if not, which way from here? */
import type { Verdict } from '../api';
import { placeLine } from '../components/Bits';
import type { Library, Place } from '../data/library';
import type { Id, Item } from '../data/types';
import { bounds } from './geometry';
import { capital } from './text';

export interface Hunt {
  head: string;
  line?: string;
  say: string;
  /** Where to look in the photo: the book itself, or the ones it stands between. */
  target?: number[];
  near?: number[];
  /** From this shelf to the right one: steps to the right and down. */
  way?: [x: number, y: number];
}

const COUNT = ['', 'One shelf', 'Two shelves', 'Three shelves', 'Four shelves', 'Five shelves', 'Six shelves'];
const pair = (names: string[]) => (names.length > 1 ? `between ${names[0]} and ${names[1]}` : `beside ${names[0]}`);
const middle = (place: Place) => {
  const [x0, y0, x1, y1] = bounds(place.shelf.polygon);
  return [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
};

export function hunt(library: Library, work: Id, books: Verdict[]): Hunt {
  const book = library.book(work);
  const title = book?.work.title ?? 'That book';
  const target = books.flatMap((v, n) => (v.work === work && v.box ? [n] : []));
  if (books.some((v) => v.work === work)) {
    const names = target.length ? beside(books, target[0]) : [];
    const line = names.length ? capital(pair(names)) : undefined;
    return { head: 'There it is', line, say: `There it is${names.length ? `, ${pair(names)}` : ''}.`, target };
  }

  const item = book?.copies.filter((c) => c.status === 'on_shelf').map((c) => library.placeOf(c)).find(Boolean) ?? book?.places.find(Boolean);
  const there = item && library.shelves.get(item.shelf);
  if (!item || !there) return { head: 'Not in this photo', line: 'Nobody knows where it stands. Try another shelf.', say: `I don’t see ${title} here.` };
  const should = placeLine(item);
  const here = shelfOf(library, books);
  if (!here) return { head: 'Not in this photo', line: `It should be in the ${should}`, say: `I don’t see ${title} here. It should be in the ${item.where.room}, ${item.where.shelf || item.where.unit}.` };

  if (here.shelf.id === there.shelf.id) {
    const names = neighbours(library, item);
    const near = books.flatMap((v, n) => (v.box && names.some((b) => b.work === v.work) ? [n] : []));
    const where = names.length ? pair(names.map((b) => b.title)) : undefined;
    return {
      head: 'The right shelf, but I don’t see it',
      line: where ? `It should stand ${where}` : 'Take a photo from closer by',
      say: `This is the right shelf, but I don’t see it. ${where ? `It should stand ${where}.` : ''}`.trim(),
      near,
    };
  }
  if (here.unit.id === there.unit.id) {
    const { head, way } = direction(here, there);
    return { head, line: `From here to the ${should}`, say: `Not here. ${head}.`, way };
  }
  const line = `This is the ${library.rooms.get(here.unit.room)?.name ?? here.unit.name}. Go to the ${should}`;
  return { head: 'Another bookcase', line, say: `It isn’t here. It’s in the ${item.where.room}, ${item.where.shelf || item.where.unit}.` };
}

/** The shelf in the photo: where most of the books in it belong. */
function shelfOf(library: Library, books: Verdict[]): Place | undefined {
  const votes = new Map<Id, number>();
  for (const v of books) {
    const shelves = new Set((v.copies ?? []).flatMap((id) => library.copies.get(id) ?? []).flatMap((c) => library.placeOf(c)?.shelf ?? []));
    for (const shelf of shelves) votes.set(shelf, (votes.get(shelf) ?? 0) + 1 / shelves.size);
  }
  const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
  return first && first[1] > (second?.[1] ?? 0) ? library.shelves.get(first[0]) : undefined;
}

/** "Two shelves down, to the left" */
function direction(here: Place, there: Place): { head: string; way: [number, number] } {
  const [x0, y0, , h0] = middle(here);
  const [x1, y1, w1, h1] = middle(there);
  const board = 25; // millimetres
  const rows = Math.round((y1 - y0) / ((h0 + h1) / 2 + board));
  const across = Math.abs(x1 - x0) > 0.5 * w1 ? Math.sign(x1 - x0) : 0;
  const side = across ? (across > 0 ? 'to the right' : 'to the left') : '';
  const level = rows ? `${COUNT[Math.abs(rows)] ?? 'Further'} ${rows > 0 ? 'down' : 'up'}` : side ? 'Same height' : 'The shelf next to this one';
  return { head: [level, side].filter(Boolean).join(', '), way: [across, Math.sign(rows)] };
}

/** The books that are recorded on either side of it, in the same row or stack. */
function neighbours(library: Library, item: Item): { work: Id; title: string }[] {
  const row = library.itemsOn(item.shelf);
  const n = row.findIndex((i) => i.id === item.id);
  return [row[n - 1], row[n + 1]].flatMap((other) => {
    const book = other && library.bookOf(other);
    return book ? [{ work: book.work.id, title: book.work.title }] : [];
  });
}

/** What is on either side of it in the photo; above and below when it lies in a stack. */
function beside(books: Verdict[], n: number): string[] {
  const me = books[n].box!;
  const flat = me[2] - me[0] > 1.5 * (me[3] - me[1]);
  const [a, b, c, d] = flat ? [1, 3, 0, 2] : [0, 2, 1, 3]; // along the row, and across it
  const others = books.filter((v, k) => k !== n && v.box && Math.min(v.box[d], me[d]) - Math.max(v.box[c], me[c]) > 0.4 * (me[d] - me[c]));
  const at = (v: Verdict) => v.box![a] + v.box![b];
  const mine = me[a] + me[b];
  const close = (v?: Verdict) => (v && Math.min(Math.abs(v.box![a] - me[b]), Math.abs(me[a] - v.box![b])) < 2.5 * (me[b] - me[a]) ? [v.title] : []);
  const before = others.filter((v) => at(v) < mine).sort((x, y) => at(y) - at(x))[0];
  const after = others.filter((v) => at(v) > mine).sort((x, y) => at(x) - at(y))[0];
  return [...close(before), ...close(after)];
}
