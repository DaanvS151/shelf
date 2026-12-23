/** Looking for one book with the camera: is it in the photo, and if not, which way from here? */
import type { Verdict } from '../api';
import { placeLine } from '../components/Bits';
import type { Library, Place } from '../data/library';
import type { Copy, Id, Item } from '../data/types';
import { bounds } from './geometry';
import { capital } from './text';
import { farAway } from './verdict';

export interface Hunt {
  head: string;
  line?: string;
  say: string;
  /** Where to look in the photo: the book itself, or the ones it stands between. */
  target?: number[];
  near?: number[];
  /** From this shelf to the right one: steps to the right and down. */
  way?: [x: number, y: number];
  /** Which copy it is that was found. More than one when the photo doesn't tell. */
  copies?: Copy[];
}

const COUNT = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const pair = (names: string[]) => (names.length > 1 ? `between ${names[0]} and ${names[1]}` : `beside ${names[0]}`);

/** `asked` is the copy somebody came from, when there are more. */
export function hunt(library: Library, work: Id, books: Verdict[], asked?: Id): Hunt {
  const book = library.book(work);
  const here = shelfOf(library, books);
  const seen = sightings(library, work, books);
  if (seen.length) {
    const target = seen.filter((n) => books[n].box);
    const names = target.length ? beside(books, target[0]) : [];
    const whole = books[seen[0]].work === work ? undefined : books[seen[0]].title;
    const line = [whole && `inside ${whole}`, names.length && pair(names)].filter(Boolean).join(', ');
    const copies = whichOf(library, book?.copies.filter((c) => seen.some((n) => books[n].copies?.includes(c.id))) ?? [], here);
    return { head: 'There it is', line: capital(line) || undefined, say: `There it is${line && `, ${line}`}.`, target, copies };
  }

  const { item, whole, line: should } = whereToLook(library, work, asked, here);
  if (!books.length) {
    const how = 'Hold the phone closer and keep it still.';
    return { head: 'I couldn’t read this photo', line: `${how} ${should}`, say: `I couldn’t read this photo. ${how}` };
  }
  const title = whole ?? book?.work.title ?? 'that book';
  const there = item && library.shelves.get(item.shelf);
  if (!item || !there) return { head: 'I don’t see it here', line: `${should}. Try another shelf.`, say: `I don’t see ${title} here.` };
  const aloud = `${item.where.room}, ${item.where.shelf || item.where.unit}`;
  // From so far away its spine can't be read, and "two shelves down" from a whole bookcase means nothing.
  if (wholeCase(library, books, there.unit.id)) {
    return { head: 'Come closer', line: `I see more than one shelf. ${whole ? `${whole} is in` : 'Go to'} the ${placeLine(item)}`, say: `I see more than one shelf. Come closer to the ${item.where.shelf || item.where.unit}.` };
  }
  if (!here) return { head: 'I can’t tell which shelf this is', line: should, say: `I don’t see ${title}, and I can’t tell which shelf this is. It should be in the ${aloud}.` };

  if (here.shelf.id === there.shelf.id) {
    const names = neighbours(library, item);
    const near = books.flatMap((v, n) => (v.box && names.some((b) => b.work === v.work) ? [n] : []));
    const where = names.length ? `${whole ?? 'It'} should stand ${pair(names.map((b) => b.title))}` : undefined;
    return {
      head: 'This is the right shelf, but I don’t see it',
      line: where ?? 'Take a photo from closer by',
      say: `This is the right shelf, but I don’t see it. ${where ? `${where}.` : ''}`.trim(),
      near,
    };
  }
  if (here.unit.id === there.unit.id) {
    const { head, way } = direction(here, there);
    return { head, line: whole ? `${whole} is in the ${placeLine(item)}` : `Go to the ${placeLine(item)}`, say: `Not here. ${head}.`, way };
  }
  const line = `This is the ${library.rooms.get(here.unit.room)?.name ?? here.unit.name}. ${whole ? `${whole} is in` : 'Go to'} the ${placeLine(item)}`;
  return { head: 'Another bookcase', line, say: `It isn’t here. It’s in the ${aloud}.` };
}

/** Which place to look at, and that in words. The nearest copy will do, unless the one that was asked for got lost. */
export function whereToLook(library: Library, work: Id, asked?: Id, here?: Place): { item?: Item; whole?: string; line: string } {
  const copies = [...(library.book(work)?.copies ?? [])].sort((a, b) => Number(b.id === asked) - Number(a.id === asked));
  const lost = copies.filter((c) => c.id === asked && c.status !== 'on_shelf');
  const standing = copies.filter((c) => c.status === 'on_shelf');
  const items = [lost, standing, copies].map((list) => list.flatMap((c) => library.placeOf(c) ?? [])).find((list) => list.length) ?? [];
  const item = items.find((i) => i.shelf === here?.shelf.id) ?? items.find((i) => library.shelves.get(i.shelf)?.unit === here?.unit) ?? items[0];
  const volume = item ? library.bookOf(item) : copies[0] && library.book(copies[0].work);
  const whole = volume && volume.work.id !== work ? volume.work.title : undefined;
  const line = item ? `${whole ? `It is inside ${whole}, which` : 'It'} should be in the ${placeLine(item)}` : `${whole ? `It is inside ${whole}. ` : ''}I don’t know where it stands`;
  return { item, whole, line };
}

/** Where in the list of what was read it is: under its own title, or else as the volume it is part of. */
function sightings(library: Library, work: Id, books: Verdict[]): number[] {
  const all = [...books.keys()];
  const itself = all.filter((n) => books[n].work === work);
  const ours = library.book(work)?.copies.map((c) => c.id);
  return itself.length ? itself : all.filter((n) => books[n].verdict === 'have' && books[n].copies?.some((id) => ours?.includes(id)));
}

/** A copy that belongs on this shelf, and sooner one that is known to be there than one that was missed. */
function whichOf(library: Library, copies: Copy[], here?: Place): Copy[] {
  const belong = copies.filter((c) => here && library.placeOf(c)?.shelf === here.shelf.id);
  const standing = belong.filter((c) => c.status === 'on_shelf');
  return standing.length ? standing : belong.length ? belong : copies;
}

/** The shelves that the books in the photo belong on, the one with most of them first. */
function shelvesIn(library: Library, books: Verdict[]): [shelf: Id, votes: number][] {
  const votes = new Map<Id, number>();
  for (const v of books) {
    const shelves = new Set((v.copies ?? []).flatMap((id) => library.copies.get(id) ?? []).flatMap((c) => library.placeOf(c)?.shelf ?? []));
    for (const shelf of shelves) votes.set(shelf, (votes.get(shelf) ?? 0) + 1 / shelves.size);
  }
  return [...votes].sort((a, b) => b[1] - a[1]);
}

/** Books of three shelves or more of this bookcase, from far away or with no shelf that most of them stand on. */
function wholeCase(library: Library, books: Verdict[], unit: Id): boolean {
  const shelves = shelvesIn(library, books);
  const all = shelves.reduce((sum, [, votes]) => sum + votes, 0);
  const inIt = shelves.filter(([shelf]) => library.shelves.get(shelf)?.unit.id === unit);
  return inIt.length > 2 && inIt.length > shelves.length / 2 && (farAway(books) || shelves[0][1] <= all / 2);
}

/** The shelf in the photo: where most of the books in it belong. */
function shelfOf(library: Library, books: Verdict[]): Place | undefined {
  const [first, second] = shelvesIn(library, books);
  return first && first[1] > (second?.[1] ?? 0) ? library.shelves.get(first[0]) : undefined;
}

/** "Two shelves down, to the left" */
function direction(here: Place, there: Place): { head: string; way: [number, number] } {
  const [left, top, right, bottom] = bounds(here.shelf.polygon);
  const [x0, y0, x1, y1] = bounds(there.shelf.polygon);
  // The shelves above and below the right one, counted; halves side by side are one row.
  const rows: [top: number, bottom: number][] = [];
  for (const [a, y, b, end] of there.unit.compartments.map((c) => bounds(c.polygon)).sort((p, q) => p[1] - q[1])) {
    const above = Math.min(b, x1) - Math.max(a, x0) > 0.5 * Math.min(b - a, x1 - x0);
    if (above && (y + end) / 2 > (rows.at(-1)?.[1] ?? -Infinity)) rows.push([y, end]);
  }
  const rowAt = (y: number) => {
    const far = rows.map(([from, to]) => Math.max(from - y, y - to, 0));
    return far.indexOf(Math.min(...far));
  };
  const down = rowAt((y0 + y1) / 2) - rowAt((top + bottom) / 2);
  const aside = (x0 + x1) / 2 - (left + right) / 2;
  const across = Math.abs(aside) > 0.5 * (x1 - x0) ? Math.sign(aside) : 0;
  const side = across ? (across > 0 ? 'to the right' : 'to the left') : '';
  const count = Math.abs(down);
  const level = count ? `${COUNT[count - 1] ?? count} ${count === 1 ? 'shelf' : 'shelves'} ${down > 0 ? 'down' : 'up'}` : side ? 'Same height' : 'The shelf next to this one';
  return { head: [level, side].filter(Boolean).join(', '), way: [across, Math.sign(down)] };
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
  // Another copy next to it, or the same one read twice, is no help.
  const others = books.filter((v, k) => k !== n && !(v.work && v.work === books[n].work) && v.box && Math.min(v.box[d], me[d]) - Math.max(v.box[c], me[c]) > 0.4 * (me[d] - me[c]));
  const at = (v: Verdict) => v.box![a] + v.box![b];
  const mine = me[a] + me[b];
  const close = (v?: Verdict) => (v && Math.min(Math.abs(v.box![a] - me[b]), Math.abs(me[a] - v.box![b])) < 2.5 * (me[b] - me[a]) ? [v.title] : []);
  const before = others.filter((v) => at(v) < mine).sort((x, y) => at(y) - at(x))[0];
  const after = others.filter((v) => at(v) > mine).sort((x, y) => at(x) - at(y))[0];
  return [...close(before), ...close(after)];
}
