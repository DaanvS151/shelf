/**
 * What a scan changes in the library, and how that is taken back. The rules are the server's (backend
 * services/scans.py, domain/diff.py and pipeline/compartment.py), in short: a thing on two photos is
 * one thing, every book is the copy that stood nearest, and a photo only tells about what it shows.
 */
import type { Scan, ScanEntry } from '../api';
import { fold, type Library } from '../data/library';
import { heldIn, type Box, type Id, type Item, type Point, type Snapshot } from '../data/types';
import { ASKEW, bounds, sizeOf } from '../lib/geometry';
import { likeness, SAME_BOOK, seriesNames } from '../lib/likeness';
import { ordinal } from '../lib/text';
import { NAMELESS } from '../twin/decor/kinds';
import { breather } from './image';
import { around, laid, lay, match, median, middle, onto, reach, share, type Lie, type Mark } from './lay';
import { sameBook, sameSpine, sameTitle } from './match';
import type { Seen } from './reading';
import { area, endsOf, fixed, foot, inPixels, isTurned, moved, outlineOf, type Shape } from './slant';
import { candidate, inOrder, missed, textOf, worded, type Copy, type Found, type Shelf } from './shelf';

/** A photo that was read, and the shelf it shows. */
export interface View {
  shelf: Id;
  width: number;
  height: number;
  /** The photo is exactly the front of the shelf, so places in it are places on the shelf. */
  exact?: boolean;
  seen: Seen[];
  /** Where the photo lies, when that is known already. */
  lie?: Lie;
}

/** A thing in its place on the shelf; `box` is in millimetres here. */
interface Sight extends Seen {
  /** How thick and long it is, when it slants. */
  size?: Item['size'];
  /** The book it is: a work we know, or a name for a new one. */
  who?: Id;
  /** The copy we have that this is. */
  copy?: Copy;
  /** The copy that stood in this very place, when it may still be that one. */
  maybe?: Copy;
  /** The ornament that this is. */
  thing?: Item;
  photo: View;
  /** It runs over the edge of the photo. */
  cut: boolean;
  /** Where the photo was taken is a guess, and so is this place. */
  guess?: boolean;
}

/** A shelf in this scan: what stood there, what is seen there now, and the part that each photo tells about. */
interface Stand {
  old: Item[];
  sights: Sight[];
  parts: { of: Box; things: number }[];
}

interface Compare {
  isAsLarge: (sight: Sight, item: Item) => boolean;
  /** How far apart their colours are, from 0 to 441; undefined when that isn't known. */
  colours: (sight: Sight, item: Item) => number | undefined;
}
/** Dark red and dark blue are about 100 apart. */
const [SAME_COLOUR, OTHER_COLOUR] = [45, 80];

export type Report = Required<Pick<Scan, 'counts' | 'shelves' | 'entries' | 'books'>> & Pick<Scan, 'note'>;

const CLOSER = 'Come closer, one shelf at a time, for the rest.';
/** What to say about a photo that `isWide`. */
export const WIDE = `This shows more than one shelf. ${CLOSER}`;

/** A person said which book this is, whatever is on it. */
const saidSo = (copy: Copy) => Boolean(copy.answer) || (copy.sure === undefined && !copy.text);
const isAway = (copy: Copy) => copy.status === 'lent' || copy.status === 'out';

/** Compares the photos with the shelves they show, and puts everything in its place. */
export const settle = (shelf: Shelf, views: View[], overview: boolean, scannedBefore: (shelf: Id) => boolean): Promise<Report> =>
  new Settlement(shelf, views, overview, scannedBefore).run();

/** The words on a spine as one line. What stands apart on it is often read with a bar between. */
const line = (text: string) => text.split('|').map((part) => part.trim()).filter(Boolean).join(', ');

/** A photo from further to the side than this can't be read. */
const ASIDE = 20;
const steep = (degrees: number) => Math.tan((degrees * Math.PI) / 180);

/** How steeply the board goes down to the right: most of what stands has its lowest corner on it. Undefined when that isn't so. */
function boardUnder(standing: Placed[]): number | undefined {
  if (standing.length < 3) return undefined;
  const feet = standing.map((t): Point => (t.lean ? outlineOf(t).reduce((a, b) => (b[1] > a[1] ? b : a)) : foot(t)));
  const near = 0.03 * median(standing.map((t) => Math.max(...sizeOf(t))));
  // Of all lines through two of them the one that the others are nearest to. What isn't on the board counts as just as far, however far it is.
  let [best, least] = [0, 0.4 * feet.length * near];
  feet.forEach(([a, b], n) => feet.slice(n + 1).forEach(([c, d]) => {
    const slope = (d - b) / (c - a);
    const off = Math.abs(slope) < steep(ASIDE) ? feet.reduce((sum, [x, y]) => sum + Math.min(near, Math.abs(y - b - slope * (x - a))), 0) : Infinity;
    if (off < least) [best, least] = [slope, off];
  }));
  if (least === 0.4 * feet.length * near) return undefined;
  return Math.abs(best) < steep(1) ? 0 : best;
}

/**
 * How steeply what is level goes down to the right in a photo: the books in a pile, and the board under
 * them, which is further from the eye or nearer to it. Books in a pile lie level: when all of them
 * seem to slope alike, and the board as well, the photo was taken from the side. A row that fell over
 * is no pile: every book in it still has its foot on the board. When most of what stands leans just as
 * far as the board slopes, the phone was held askew, by `turned`.
 */
function slopesIn(things: Placed[]): { pile: number; board: number; turned: number } {
  const lying = things.filter((t) => t.flat);
  const isPiled = (a: Placed) => lying.some((b) => Math.abs(middle(a.box) - middle(b.box)) < Math.min(sizeOf(a)[1], sizeOf(b)[1]) / 2 && Math.abs(a.box[3] - b.box[3]) > 0.7 * Math.min(sizeOf(a)[0], sizeOf(b)[0]));
  const leans = lying.filter(isPiled).map((t) => t.lean ?? 0);
  const slope = median([...leans]);
  const alike = leans.filter((lean) => Math.abs(lean - slope) < 5);
  const isAlike = alike.length >= 3 && alike.length >= 0.7 * leans.length && Math.abs(slope) >= 4 && Math.abs(slope) <= ASIDE;
  const standing = things.filter((t) => !t.flat);
  const board = boardUnder(things.filter((t) => !isLying(t, lying))) ?? (isAlike ? steep(slope) : 0);
  const pile = isAlike && board / steep(slope) > 0.2 ? steep(slope) : board; // on a level board the pile itself slopes
  const askew = standing.filter((t) => Math.abs(steep(t.lean ?? 0) - board) < Math.abs(board) / 2);
  return { pile, board, turned: askew.length >= Math.max(3, standing.length / 2) ? board : 0 };
}

/** What was seen on a photo, with its place in pixels, as if that was taken from right in front. */
const thingsOn = (view: Pick<View, 'seen' | 'width' | 'height' | 'exact'>, who: Map<Seen, Id>) => {
  const there = view.seen.map((s) => inPixels(s, view));
  const { pile, board, turned } = view.exact ? { pile: 0, board: 0, turned: 0 } : slopesIn(there.filter((_, n) => !isCut(view.seen[n])));
  return view.seen.map((s, n) => {
    const { box: from, lean: slant, flat } = there[n];
    const at = middle(from);
    // What is straight already stays that, and only moves as a whole.
    const own = !slant ? 0 : flat ? pile : board;
    const aside = (y: number) => turned * ((slant ? y : (from[1] + from[3]) / 2) - view.height / 2);
    const { box, lean = 0, size } = board ? moved(there[n], ([x, y]) => [x + aside(y), y - own * (x - at) - board * (at - view.width / 2)]) : there[n];
    return { ...s, who: who.get(s), box, lean, size };
  });
};

/** It runs over the edge of the photo. */
const isCut = ({ box }: Seen) => box.some((v, k) => (k < 2 ? v < 8 : v > 992));

class Settlement {
  private readonly breathe = breather();
  /** The library as it was before the scan. */
  private readonly before: Library;
  private readonly stands = new Map<Id, Stand>();
  private readonly entries: ScanEntry[] = [];
  private readonly changed = new Map<Id, Copy>();
  private readonly misread: Id[] = [];
  /** Photos of many shelves at once. */
  private readonly wide: View[] = [];
  /** Books beside the bookcase: they stand on none of its shelves, but another photo may show where. */
  private readonly homeless = new Set<unknown>();
  private readonly photos: number;
  private unchanged = 0;

  constructor(
    private readonly shelf: Shelf,
    private views: View[],
    private readonly overview: boolean,
    private readonly scannedBefore: (shelf: Id) => boolean,
  ) {
    this.before = shelf.library;
    this.photos = views.length;
  }

  async run(): Promise<Report> {
    const who = await this.whoIsWho();
    await this.spread(who);
    const shelves = [...new Set(this.views.map((v) => v.shelf))];
    for (const id of shelves) this.stands.set(id, await this.look(id, who));
    this.assign();
    for (const stand of this.stands.values()) this.sameThings(stand);
    const placed: Item[] = [];
    let books = 0; // as they were put in their places: what was read as a box may be a book we know
    for (const [id, stand] of this.stands) {
      const here: Item[] = [];
      const loose = new Set<Item>();
      for (const sight of stand.sights) {
        const item = this.place(id, sight);
        here.push(item);
        if (item.kind === 'book') books++;
        if (sight.guess) loose.add(item);
        await this.breathe();
      }
      const staying = this.staying(id, stand, new Set(here.map((i) => i.id)));
      // A row that was pushed along seems to begin before its shelf. When all of it was seen, it is put in
      // its place. Otherwise what is beyond the end has no exact place. Nor has, as two things can't
      // stand in one spot, a thing whose spot is a guess and that is on something else.
      const front = this.shelf.floorOf(id);
      const isAll = !staying.some((s) => s.box) && here.some((i) => isBeyond(i.box!, front));
      const fits = isAll ? fitting(here.map((i) => i.box!), front) : (p: Point) => p;
      const now = here.map((i) => rounded(onShelf(front, moved(i as Item & { box: Box }, fits))));
      const left = new Set(now.filter((i) => middle(i.box) < front[0]).map((i) => i.id));
      const nowhere = (i: Item, n: number) => isBeyond(i.box!, front) || (loose.has(here[n]) && staying.some((s) => share(s, i) > 0.2));
      const free = now.map((i, n) => (nowhere(i, n) ? { ...i, box: undefined, size: sizeOf(i), lean: undefined } : i));
      placed.push(...arranged([...free, ...staying], left));
    }
    const { data } = this.shelf;
    const now = new Set(placed.map((i) => i.id));
    const items = [...data.items.filter((i) => !this.stands.has(i.shelf) && !now.has(i.id)), ...placed];
    this.shelf.set({ copies: data.copies.map((c) => this.changed.get(c.id) ?? c), items: inOrder(worded({ ...data, items })) });
    for (const copy of this.misread) this.shelf.op({ kind: 'remove', copy, id: crypto.randomUUID(), at: new Date().toISOString() });
    const close = [...this.stands.values()].flatMap((s) => s.sights.filter((x) => !x.object));
    const far = await this.fromAfar(who, new Set(close.map((s) => s.who)));
    for (const s of close) this.homeless.delete(s.who);
    const counts: Scan['counts'] = { unchanged: this.unchanged + far.known };
    for (const { type } of this.entries) counts[type] = (counts[type] ?? 0) + 1;
    if (far.books > far.known) counts.far = far.books - far.known;
    return { counts, shelves, entries: this.entries, books: books + far.books, note: this.note() };
  }

  /**
   * From a photo of the whole bookcase we only learn which books are where they were. It misses too
   * much, and is too far away, to put anything in another place or to say that it has gone.
   */
  private async fromAfar(who: Map<Seen, Id>, close: Set<Id | undefined>): Promise<{ books: number; /** So many of them are where they were. */ known: number }> {
    const far = new Set<unknown>();
    let known = 0;
    for (const view of this.wide) {
      const things = thingsOn(view, who).filter((t) => !t.object && !(t.who && close.has(t.who)));
      const lie = await onUnit(this.before, view.shelf, things, [view.width, view.height], this.breathe);
      for (const { who, box } of things) {
        if (who && far.has(who)) continue;
        far.add(who ?? box);
        const copies = (who && this.before.book(who)?.copies) || [];
        if (lie && copies.some((c) => c.status === 'on_shelf' && isNear(this.before.placeOf(c), onto(lie, box)))) known++;
      }
    }
    return { books: far.size, known };
  }

  private note(): string | undefined {
    const [wide, more] = [this.wide.length, this.homeless.size];
    const said = [
      wide && (this.photos === 1 ? WIDE : `${wide === 1 ? 'One photo shows' : `${wide} photos show`} more than one shelf. ${CLOSER}`),
      more && `I also saw ${more === 1 ? 'a book that stands' : `${more} books that stand`} on none of these shelves.`,
    ].filter(Boolean);
    return said.join(' ') || undefined;
  }

  private workOf = (item: Item) => (item.copy ? this.before.copies.get(item.copy)?.work : undefined);
  private titleOf = (copy: Copy) => this.before.works.get(copy.work)?.title;

  /** Which book everything is: a work we know, or a new one, which may be on several photos. */
  private async whoIsWho(): Promise<Map<Seen, Id>> {
    const who = new Map<Seen, Id>();
    const fresh: { id: Id; book: Found }[] = [];
    for (const view of this.views) {
      const here = new Set(this.before.itemsOn(view.shelf).map(this.workOf));
      for (const seen of view.seen) {
        const { book } = seen;
        if (!book) continue;
        let id = this.ours(book, here) ?? fresh.find((f) => sameBook(book, f.book.title, f.book.authors) >= 0.86)?.id;
        if (!id) fresh.push({ id: (id = crypto.randomUUID()), book });
        who.set(seen, id);
        await this.breathe();
      }
    }
    return who;
  }

  /** The work this is. A book that stood on this shelf may be read a little worse than one from elsewhere. */
  private ours(book: Found, here: Set<Id | undefined>): Id | undefined {
    const like = likeness(book, seriesNames(this.before.data.series));
    let best: Id | undefined;
    let score = SAME_BOOK;
    for (const work of this.before.data.works) {
      const s = like(work.title, this.shelf.namesOf(work), work.subtitle) + (here.has(work.id) ? 0.04 : 0);
      if (s >= score) [best, score] = [work.id, s];
    }
    return best;
  }

  /** A photo often runs on past the end of its shelf. What stands on the next one goes there. */
  private async spread(who: Map<Seen, Id>) {
    const views: View[] = [];
    for (const view of this.views) {
      const { shelf, seen } = view;
      const things = thingsOn(view, who);
      if (!view.exact && (await isWide(this.before, shelf, things, [view.width, view.height], this.breathe))) {
        this.wide.push(view);
        continue;
      }
      const [front, marks] = [this.shelf.floorOf(shelf), this.marksOn(shelf)];
      const lie = view.exact ? undefined : await lay(things, [view.width, view.height], front, marks, [], this.breathe);
      if (!lie || lie.guess) {
        views.push(view);
        continue;
      }
      const others = this.before.shelves.get(shelf)!.unit.compartments.filter((c) => c.id !== shelf).map((c) => ({ id: c.id, front: this.shelf.floorOf(c.id), marks: this.marksOn(c.id) }));
      /** Another shelf on which this book stood, in this very place. */
      const stoodAt = (it: Mark) => it.who && others.find((o) => o.marks.some((m) => m.who === it.who && Math.abs(shift(it, m)) < 2 * SIDE && (share(m, it) > 0 || isTipped(m, it))))?.id;
      const measured = things.map((t) => laid(lie, t));
      const still = nextTo(measured, { front, marks }, others);
      const { along: went, by } = this.pushed(shelf, measured, others, (n) => Boolean(stoodAt(measured[n])));
      const there = measured.map((t) => moved(t, ([x, y]) => [x - by, y]));
      const boxes = there.map((t) => t.box);
      // How high things are is measured less well: only a photo that lies right tells what is on the shelf above or below.
      const isSure = liesOn(measured, marks);
      /** Where something stands without a doubt, its middle well past the side of the shelf. */
      const clear = boxes.map((box) => others.find((o) => (isSure || isBeyond(box, front)) && isOn(o.front, box, SIDE))?.id ?? (isOn([front[0], -Infinity, front[2], Infinity], box, SIDE) ? shelf : undefined));
      const on = boxes.map((box, n) => {
        if (went.has(n)) return shelf;
        if (still[n]) return still[n];
        if (clear[n]) return clear[n];
        // On the board between two shelves, or right beside it: where it stood, or else with what it touches.
        const stood = stoodAt(there[n]);
        if (stood) return stood;
        const [next] = things[n].object ? [] : boxes.flatMap((b, m) => (clear[m] && !things[m].object && along(box, b, 1) >= 0.5 && gap(box, b, 0) < SIDE ? [m] : [])).sort((a, b) => gap(box, boxes[a], 0) - gap(box, boxes[b], 0));
        return clear[next] ?? ((isBeyond(box, front, 10) && others.find((o) => isOn(o.front, box))?.id) || shelf);
      });
      // Past the end of the bookcase stands another one, and what is there is of that one.
      const whole = around([front, ...others.map((o) => o.front)]);
      const isOut = (n: number) => isSure && !went.has(n) && isBeyond(boxes[n], whole, SIDE);
      things.forEach((t, n) => isOut(n) && !t.object && this.homeless.add(t.who ?? seen[n]));
      // Of something at the edge, on another shelf than the photo is of, only a part is seen. A book that we
      // know there stays as it was measured, and an ornament is one that we know or will see whole.
      const isHalf = (n: number) => on[n] !== shelf && isCut(seen[n]) && Boolean(things[n].object || stoodAt(there[n]));
      for (const id of new Set([shelf, ...on])) {
        // What is seen of another shelf lies on the books that stood there.
        const theirs = others.find((o) => o.id === id)?.marks ?? [];
        const lies = shifted(lie, things.filter((_, n) => on[n] === id), theirs, -by);
        views.push({ ...view, shelf: id, seen: seen.filter((_, n) => on[n] === id && !isHalf(n) && !isOut(n)), lie: id === shelf ? undefined : lies });
      }
    }
    this.views = views.filter((v) => v.seen.length);
  }

  /**
   * New books at the start of a row push the others along. The photo was laid on those others, so the
   * new ones seem to stand on the next shelf, or in the air. That is so when a row with books of this
   * shelf, and the ornaments that go with it, runs on past its end, would fit on it, and has no book
   * in it that stood on the next one. Gives all of these, and how far the photo seems to be off.
   */
  private pushed(shelf: Id, things: (Mark & Pick<Seen, 'object'>)[], others: Omit<Place, 'marks'>[], isElsewhere: (n: number) => boolean): { along: Set<number>; by: number } {
    const front = this.shelf.floorOf(shelf);
    const near = halfBoard(front, others.map((o) => o.front));
    const known = new Set(this.stoodOn(shelf).map(this.workOf));
    const boxes = things.map((t) => t.box);
    const isOf = (id: Id, object: string) => this.stoodOn(id).some((i) => i.kind === 'prop' && alike(object, i) === 'same');
    for (const row of rowsIn(things, near)) {
      if (!row.some((n) => things[n].who && known.has(things[n].who)) || row.some(isElsewhere)) continue;
      const isBeside = (box: Box) => row.some((n) => along(boxes[n], box, 1) >= 0.5 && gap(boxes[n], box, 0) < near);
      const ornaments = things.flatMap(({ object }, n) => (object && (isBeside(boxes[n]) || (isOf(shelf, object) && !others.some((o) => isOf(o.id, object)))) ? [n] : []));
      const all = [...row, ...ornaments];
      const [x0, , x1] = around(all.map((n) => boxes[n]));
      if (!all.some((n) => isBeyond(boxes[n], front)) || x1 - x0 > 1.05 * (front[2] - front[0])) continue;
      return { along: new Set(all), by: x0 < front[0] ? x0 - front[0] : Math.max(0, x1 - front[2]) };
    }
    return { along: new Set(), by: 0 };
  }

  /** What stood on a shelf, as it was measured. The library shows it narrowed to its artwork, which is not to be kept. */
  private stoodOn = (shelf: Id) => this.before.data.items.filter((i) => i.shelf === shelf);
  private marksOn = (shelf: Id) => this.stoodOn(shelf).flatMap((i) => (i.box ? [{ ...i, box: i.box, who: this.workOf(i) }] : []));

  /** Lays the photos of a shelf on it, the one with the most books we know first. */
  private async look(id: Id, who: Map<Seen, Id>): Promise<Stand> {
    const front = this.shelf.floorOf(id);
    const old = this.stoodOn(id);
    const marks = this.marksOn(id);
    const stand: Stand = { old, sights: [], parts: [] };
    const rest = this.views.filter((v) => v.shelf === id);
    while (rest.length) {
      const known = new Set([...marks, ...stand.sights].map((m) => m.who));
      const count = (view: View) => view.seen.filter((s) => who.has(s) && known.has(who.get(s))).length;
      const photo = rest.reduce((a, b) => (count(b) > count(a) ? b : a));
      rest.splice(rest.indexOf(photo), 1);
      const [w, h] = [photo.width, photo.height];
      const things = thingsOn(photo, who);
      const first: Lie = photo.exact
        ? { across: [(front[2] - front[0]) / w, front[0]], down: [(front[3] - front[1]) / h, front[1]] }
        : (photo.lie ?? (await lay(things, [w, h], front, marks, stand.sights, this.breathe)));
      // Books may have moved along since they stood there. Then two photos only fit together by what is on both.
      const lie = photo.exact ? first : shifted(first, things, stand.sights);
      const there = things.map((t) => laid(lie, t));
      const boxes = there.map((t) => t.box);
      // On what stood there, or on the photo before it, a photo lies as it lies: moved along, the books would no longer be in their places.
      const isSure = !lie.guess && liesOn(there, [...marks, ...stand.sights]);
      const fits = isSure ? (p: Point) => p : fitting(boxes.filter((_, n) => !things[n].object), front);
      const isPushed = isSure && boxes.some((box) => isBeyond(box, front)); // then its edges aren't those of the shelf yet
      const sights = unbound(once(there.map((t, n) => ({ ...(isPushed ? onBoard(front, t) : onShelf(front, moved(t, fits))), photo, guess: lie.guess, cut: !photo.exact && isCut(photo.seen[n]) }))));
      if (!lie.guess) stand.parts.push({ of: reach(lie, [w, h], front, sights.map((s) => s.box)), things: sights.length });
      stand.sights = together(stand.sights, sights.filter((s) => this.before.works.has(s.who!) || !isCase(s, sights)));
      await this.breathe();
    }
    return stand;
  }

  /** Every book is the copy of it that stood nearest, the nearest of all first. */
  private assign() {
    const pairs = [...this.stands].flatMap(([id, { old, sights }]) =>
      sights.flatMap((sight) => {
        const byTitle = (this.before.book(sight.who ?? '')?.copies ?? []).flatMap((copy) => {
          const far = copy.work === sight.who ? this.distance(copy, sight, id) : undefined;
          return far === undefined ? [] : [{ sight, copy, far }];
        });
        if (byTitle.some((p) => p.far < 0.5)) return byTitle;
        // The same words on the spine of a book that stood on this shelf: another title was made of them this time.
        const bySpine = old.flatMap((item) => {
          const copy = this.before.copies.get(item.copy ?? '');
          return copy && !isAway(copy) && this.isSpine(sight, copy, isSpot(item, sight)) === 'same' ? [{ sight, copy, far: 0.6 + off(item, sight.box) / 1e5 }] : [];
        });
        return [...byTitle, ...bySpine];
      }),
    );
    const taken = new Set<Id>();
    const take = (sight: Sight, copy: Copy) => {
      if (sight.copy || taken.has(copy.id)) return;
      sight.copy = copy;
      taken.add(copy.id);
    };
    for (const { sight, copy } of pairs.sort((a, b) => a.far - b.far)) take(sight, copy);
    // A spine that can't be read, between the books it stood between, is still that book, wherever the row is now.
    if (!this.overview) for (const stand of this.stands.values()) this.between(stand, taken).forEach(([sight, copy]) => take(sight, copy));
    // And so it is where a book stood that isn't seen anywhere.
    for (const stand of this.stands.values()) {
      const { old, sights } = stand;
      const { isAsLarge, colours } = this.compare(stand);
      for (const sight of sights) {
        if (sight.book || sight.object || sight.guess) continue;
        const free = old.filter((i) => i.copy && !taken.has(i.copy) && (match(i, sight) >= 0.5 || (isTipped(i, sight) && isAsLarge(sight, i))) && (colours(sight, i) ?? 0) < OTHER_COLOUR);
        const [there] = free.sort((a, b) => off(a, sight.box) - off(b, sight.box));
        const copy = this.before.copies.get(there?.copy ?? '');
        if (copy && !isAway(copy)) take(sight, copy);
      }
    }
    if (this.overview) return;
    // Read as something that isn't a book, in the place of a book that it could be: a box set, say. We knew better.
    for (const { old, sights } of this.stands.values()) {
      for (const sight of sights) {
        const copy = sight.object && !sight.guess ? this.freeAt(sight, old, taken) : undefined;
        if (copy && (this.isSpine(sight, copy) !== 'other' || saidSo(copy))) take(sight, copy);
      }
    }
    // Read as something else, but in the place of a book that isn't seen anywhere: only a person can tell.
    for (const { old, sights } of this.stands.values()) {
      for (const sight of sights) {
        if (sight.copy || !sight.book || sight.guess) continue;
        const copy = this.freeAt(sight, old, taken);
        if (!copy || (sight.confidence >= 0.8 && this.isSpine(sight, copy) === 'other')) continue;
        sight.maybe = copy;
        taken.add(copy.id);
      }
    }
  }

  /**
   * The spines on a shelf that can't be read, with the books they are by what stands next to them. Between
   * two books we know are as many things as before: then they are the same, unless they look different.
   * With more or fewer of them, or at the end of a row, only a book that looks the same is it, and only
   * when nothing else does. Anything else is a guess, and a wrong book is worse than an unread one.
   */
  private between(stand: Stand, taken: Set<Id>): [Sight, Copy][] {
    const { old, sights } = stand;
    const { isAsLarge, colours } = this.compare(stand);
    const before = groupsOf(old.filter((i): i is Item & { box: Box } => i.kind === 'book' && Boolean(i.box)));
    const pairs: [Sight, Item][] = [];
    for (const row of groupsOf(sights.filter((s) => !s.object))) {
      const known = row.flatMap((s, n) => (s.copy ? [n] : []));
      for (const [k, to] of [...known, row.length].entries()) {
        const from = known[k - 1] ?? -1;
        const things = row.slice(from + 1, to);
        const ends = [row[from], row[to]].map((s) => s?.copy?.id);
        if (!things.length || !(ends[0] || ends[1])) continue;
        const stood = before.find((g) => ends.every((id) => !id || g.some((i) => i.copy === id))) ?? [];
        const [first, last] = ends.map((id) => (id ? stood.findIndex((i) => i.copy === id) : -1));
        const free = stood.slice(first + 1, last < 0 ? undefined : last).filter((i) => !i.copy || (!taken.has(i.copy) && !isAway(this.before.copies.get(i.copy)!)));
        const isWhole = ends[0] && ends[1] && things.length === free.length;
        const looks = (s: Sight, i: Item) => (isWhole ? (colours(s, i) ?? 0) < OTHER_COLOUR : (colours(s, i) ?? OTHER_COLOUR) < SAME_COLOUR);
        const fits = (s: Sight, i: Item) => !s.book && !s.guess && !s.cut && isAsLarge(s, i) && looks(s, i) && !this.saysOther(s, i);
        // Next to books that didn't move, and with none gone, what is in the very place of another book isn't this one.
        const isStill = things.length >= free.length && [[from, first], [to, last]].every(([n, m]) => m < 0 || isSpot(stood[m], row[n]));
        const isElsewhere = (s: Sight, i: Item) => isStill && !isSpot(i, s) && free.some((o) => o !== i && isSpot(o, s));
        const found = things.flatMap((s, n): [Sight, Item][] => {
          const like = (isWhole ? [free[n]] : free).filter((i) => fits(s, i));
          return like.length === 1 && (isWhole || (things.filter((o) => fits(o, like[0])).length === 1 && !isElsewhere(s, like[0]))) ? [[s, like[0]]] : [];
        });
        // Books that seem to have changed places are too much alike.
        const at = found.map(([, i]) => free.findIndex((o) => o === i));
        pairs.push(...found.filter((_, n) => at.every((o, m) => m === n || o < at[n] === m < n)));
      }
    }
    return pairs.flatMap(([sight, { copy }]) => (copy ? [[sight, this.before.copies.get(copy)!] as [Sight, Copy]] : []));
  }

  /**
   * How something on a photo compares with a book that stood here. A photo of a row with new books in it is
   * laid down too narrow or too wide, and in the evening everything is darker; the books we know tell how much.
   */
  private compare({ old, sights }: Stand): Compare {
    const was = new Map(old.map((i) => [i.copy, i]));
    const looks = ({ box: [a, b, c, d] = [0, 0, 0, 0], colour }: Pick<Item, 'box' | 'colour'>) => [c - a, d - b, ...(colour?.match(/[\da-f]{2}/gi) ?? []).map((v) => parseInt(v, 16))];
    const change = (photo: View) => {
      const known = sights.flatMap((s) => { const item = s.photo === photo && !s.cut && s.copy && was.get(s.copy.id); return item && item.box ? [{ look: [looks(item), looks(s)], turned: isTurned(item, s) }] : []; });
      return [0, 1, 2, 3, 4].map((n) => {
        // A book that leans now is not as wide or as high as it was.
        const both = known.filter((k) => n > 1 || !k.turned).map((k) => k.look).filter((k) => k.every((x) => x.length > n));
        const sum = (k: number) => both.reduce((all, x) => all + x[k][n], 0);
        return both.length > 1 && sum(1) ? sum(0) / sum(1) : 1;
      });
    };
    const changes = new Map([...new Set(sights.map((s) => s.photo))].map((photo) => [photo, change(photo)]));
    return {
      isAsLarge: (sight, item) => {
        const [across, down] = changes.get(sight.photo)!;
        const [size, before] = [sizeOf(moved(sight, ([x, y]) => [x * across, y * down])), sizeOf(item)];
        return size.every((v, n) => Math.abs(v - before[n]) <= Math.max(5, 0.15 * Math.max(v, before[n])));
      },
      colours: (sight, item) => {
        const [now, before] = [looks(sight), looks(item)].map((x) => x.slice(2));
        return now.length && before.length ? Math.hypot(...now.map((v, n) => v * changes.get(sight.photo)![n + 2] - before[n])) : undefined;
      },
    };
  }

  /** A few words could be read on it, and none of them is on this book. */
  private saysOther({ text = '' }: Sight, item: Item): boolean {
    const copy = this.before.copies.get(item.copy ?? '');
    return Boolean(text.trim() && copy?.text) && sameSpine({ title: text, text }, { title: this.titleOf(copy!) ?? '', text: copy!.text! }) === 'other';
  }

  /** The book that stood in this very place, if it isn't seen anywhere. */
  private freeAt(sight: Sight, old: Item[], taken: Set<Id>): Copy | undefined {
    const free = old.filter((i) => i.copy && !taken.has(i.copy) && isSpot(i, sight)).sort((a, b) => off(a, sight.box) - off(b, sight.box))[0];
    const copy = this.before.copies.get(free?.copy ?? '');
    return copy && !isAway(copy) ? copy : undefined;
  }

  private isSpine({ book, object, text = '' }: Sight, copy: Copy, there?: boolean) {
    const title = book?.title ?? object;
    return title && copy.text ? sameSpine({ title, text }, { title: this.titleOf(copy) ?? '', text: copy.text }, there) : 'other';
  }

  /** How far this copy has come if it stands here now; undefined when it can't be the one. */
  private distance(copy: Copy, sight: Sight, shelf: Id): number | undefined {
    const place = this.before.placeOf(copy);
    const extra = isAway(copy) ? 0.5 : 0;
    if (place?.shelf === shelf) return extra + (place.box ? Math.min(0.4, Math.abs(shift(sight, place)) / 2000) : 0.4);
    if (sight.confidence < 0.6) return undefined;
    if (!place || isAway(copy)) return 0.9 + extra;
    return this.mayMove(place, shelf) ? 1 : undefined;
  }

  /**
   * On a shelf that is read for the first time, a book that we also have elsewhere is a second copy.
   * It only came from there when this scan shows that place too, and the book isn't there.
   */
  private mayMove(from: Item, to: Id): boolean {
    if (this.scannedBefore(to) || this.stands.get(to)!.old.some((i) => i.box && !i.far)) return true;
    return Boolean(this.stands.get(from.shelf)?.parts.some((p) => covers(p.of, from)));
  }

  /** Something that was seen, as an item on its shelf. */
  private place(shelf: Id, sight: Sight): Item {
    const { box, size, image, colour, book, object, confidence } = sight;
    const item: Item = { id: crypto.randomUUID(), kind: 'book', shelf, box, size, image: image || undefined, colour, flat: sight.flat || undefined, lean: sight.lean || undefined, far: this.overview || undefined, where: this.shelf.whereOf(shelf) };
    if (sight.copy) return this.known(item, sight.copy);
    if (sight.maybe) return this.doubted(item, sight, sight.maybe);
    // An ornament keeps its name, which may be one that somebody gave it.
    const { thing } = sight;
    if (object || thing) return { ...item, id: thing?.id ?? item.id, kind: 'prop', label: thing?.label ?? object };
    if (book && confidence >= 0.8) return this.fresh(item, sight);
    const entry = { compartment: shelf, placement: item.id, title: book?.title };
    this.entries.push({ type: book && !this.overview ? 'to_review' : 'needs_photo', ...entry });
    if (!book) return item;
    const question = { candidate: candidate(book), confidence, why: sight.text ? `The spine reads "${line(sight.text)}"` : undefined };
    return { ...item, label: book.title, question: this.overview ? undefined : question };
  }

  /**
   * Which ornament everything is that isn't a book. For all of them together, or a new one takes the
   * name of its neighbour. First what is in its old place, then what is called the same. After that
   * what is called something else, but in that very place, and at last what has moved a little.
   */
  private sameThings({ old, sights }: Stand) {
    const props = old.filter((i) => i.kind === 'prop');
    const pairs = sights.filter((s) => !s.book && !s.copy && !s.maybe && !s.guess).flatMap((sight) => {
      const { box, object } = sight;
      const called = props.filter((item) => object && isCalled(object, item));
      return props.flatMap((item) => {
        // A "blue vase" may be the vase, but not when another one is called just that.
        const isIt = !called.length || called.includes(item);
        const likeness = object ? alike(object, item) : undefined;
        const [x0, y0, x1, y1] = item.box ?? [0, 0, 0, 0];
        const there = match(item, sight) >= (object ? 0.3 : 0.5);
        const near = off(item, box) < 0.6 * Math.max(x1 - x0, y1 - y0);
        const round = there && likeness !== 'other' && isIt ? 1 : likeness === 'same' && isIt ? 2 : there ? 3 : object && near && likeness !== 'other' ? 4 : likeness === 'same' ? 5 : 0;
        return round ? [{ sight, item, round, far: off(item, box) }] : [];
      });
    });
    const taken = new Set<Item>();
    for (const { sight, item } of pairs.sort((a, b) => a.round - b.round || a.far - b.far)) {
      if (sight.thing || taken.has(item)) continue;
      sight.thing = item;
      taken.add(item);
    }
  }

  /** A book we have. If it was lent or missing, it is back now. */
  private known(item: Item, copy: Copy): Item {
    const place = this.before.placeOf(copy);
    const { loan: _loan, ...rest } = copy;
    this.changed.set(copy.id, { ...rest, status: 'on_shelf', spine: (this.overview && copy.spine) || (item.image ?? copy.spine) });
    const entry = { compartment: item.shelf, copy: copy.id, title: this.titleOf(copy) };
    if (!place || copy.status !== 'on_shelf') this.entries.push({ type: 'found', ...entry });
    else if (place.shelf !== item.shelf) this.entries.push({ type: 'moved_in', ...entry, from: place.shelf });
    else this.unchanged++;
    return { ...item, id: place?.id ?? item.id, copy: copy.id };
  }

  /** The book that stood here stays, with a question: is this still that one? */
  private doubted(item: Item, { book, text, confidence }: Sight, copy: Copy): Item {
    const { id } = this.before.placeOf(copy)!;
    const work = this.before.works.get(copy.work)!;
    this.entries.push({ type: 'to_review', compartment: item.shelf, placement: id, title: work.title, stood: copy.id });
    const asked = { title: work.title, authors: this.shelf.namesOf(work), year: work.year, raw: { title: work.title, work_id: work.id } };
    return { ...item, id, copy: copy.id, question: { candidate: asked, options: [candidate(book!)], confidence, why: `${work.title} stood here. The spine now reads "${line(text || book!.title)}".` } };
  }

  private fresh(item: Item, { who, book, text, confidence }: Sight): Item {
    const work = this.before.works.has(who!) ? who! : this.shelf.save(book!);
    const copy = this.shelf.addCopy(work, { language: book!.language, spine: item.image, text });
    const { works, copies } = this.shelf.library;
    if (this.overview) this.changed.set(copy, { ...copies.get(copy)!, sure: confidence }); // from close by it may turn out to be another
    this.entries.push({ type: 'new', compartment: item.shelf, copy, title: works.get(work)?.title, again: this.shelf.library.book(work)!.copies.length > 1 || undefined });
    return { ...item, copy };
  }

  /** What stood here and wasn't seen: it stays, unless a photo shows that it has gone. */
  private staying(shelf: Id, { old, sights, parts }: Stand, here: Set<Id>): Item[] {
    // One or two books by themselves say nothing about what else stands here, wherever they are taken to be.
    const telling = sights.length >= old.length / 2 ? sights : sights.filter((s) => !s.guess);
    const elsewhere = new Set([...this.stands.values()].flatMap((s) => s.sights.flatMap((x) => x.copy?.id ?? [])));
    const photoOf = (item?: Item) => sights.find((s) => item?.copy && (s.copy ?? s.maybe)?.id === item.copy)?.photo;
    return old.filter((item, n) => {
      if (here.has(item.id) || elsewhere.has(item.copy ?? '')) return false;
      // Where a photo shows much less than stood there, not everything in it was read. Then only a gap between two books tells something.
      const between = Boolean(photoOf(old[n - 1])) && photoOf(old[n - 1]) === photoOf(old[n + 1]);
      const shown = parts.filter((p) => covers(p.of, item));
      const gone = shown.length ? between || shown.some((p) => p.things >= 0.7 * old.filter((i) => covers(p.of, i)).length) : between && !item.box;
      const copy = item.copy && this.before.copies.get(item.copy);
      if (!copy) return !gone && !telling.some((s) => share(s, item) >= 0.5);
      if (!gone || isAway(copy)) return true;
      const misread = item.far && copy.sure !== undefined && copy.sure < 1;
      if (misread && this.overview) return true; // two wide photos may well disagree
      if (misread) this.misread.push(copy.id);
      else this.changed.set(copy.id, missed(copy, item));
      this.entries.push({ type: misread ? 'corrected' : 'not_seen', compartment: shelf, copy: misread ? undefined : copy.id, title: this.titleOf(copy) });
      return false;
    });
  }
}

const SIDE = 12; // mm; the boards between two shelves are 11 or more, and a photo is read a few too wide
/** Less than half of it is on the shelf, or it is `by` millimetres further away than that. */
const isBeyond = (box: Box, [left, , right]: Box, by = 0) => middle(box) < left - by || middle(box) > right + by;

/** Two things with a board between them are never closer together than half of that board. */
const halfBoard = (front: Box, others: Box[]) => Math.min(2 * SIDE, ...others.filter((o) => along(o, front, 1) > 0.5).map((o) => Math.max(o[0] - front[2], front[0] - o[2]))) / 2;

/** The books that stand or lie against each other, by their numbers. */
function rowsIn(things: (Mark & Pick<Seen, 'object'>)[], near: number): number[][] {
  const touch = (n: number, m: number) => {
    const [a, b] = [things[n].box, things[m].box];
    return (gap(a, b, 0) < near && along(a, b, 1) >= 0.5) || ((things[n].flat || things[m].flat) && gap(a, b, 1) < near && along(a, b, 0) >= 0.5);
  };
  const left = new Set(things.flatMap((t, n) => (t.object ? [] : [n])));
  const rows: number[][] = [];
  for (const first of left) {
    const row = [first];
    left.delete(first);
    for (const n of row) for (const m of left) if (touch(n, m)) left.delete(m), row.push(m);
    rows.push(row);
  }
  return rows;
}

/** How far to the right the one stood of where the other is now. */
function shift(now: Shape, was: Shape): number {
  const [[from], [to]] = fixed(now, was);
  return to - from;
}
/** The same for a book by its name; nothing when it didn't stand there, or twice. */
function shiftOf(it: Mark, marks: Mark[]): number[] {
  const stood = it.who ? marks.filter((m) => m.who === it.who) : [];
  return stood.length === 1 ? [shift(it, stood[0])] : [];
}

/** Moves a photo along until the books in it that are among these marks lie on those, or else by `otherwise`. */
function shifted(lie: Lie, things: Mark[], marks: Mark[], otherwise = 0): Lie {
  const off = things.flatMap((t) => shiftOf(laid(lie, t), marks));
  return { ...lie, across: [lie.across[0], lie.across[1] + (off.length ? median(off) : otherwise)] };
}

type Place = { id: Id; front: Box; marks: Mark[] };
/**
 * The books at the edge of a photo that still stand on the shelf next to this one, by their numbers.
 * When books were put in or taken out in the middle of a row, a photo can't lie right on both halves,
 * and what is on the next shelf seems to have moved too. But books that stood there, on that side of
 * everything from here and with room for a board in between, are there still.
 */
function nextTo(things: (Mark & Pick<Seen, 'object'>)[], here: Omit<Place, 'id'>, others: Place[]): (Id | undefined)[] {
  const still = things.map((): Id | undefined => undefined);
  const ours = things.flatMap((t, n) => (shiftOf(t, here.marks).length ? [n] : []));
  if (ours.every((n) => Math.abs(shiftOf(things[n], here.marks)[0]) < SIDE / 2)) return still;
  const beside = others.filter((o) => along(o.front, here.front, 1) > 0.5);
  for (const row of rowsIn(things, halfBoard(here.front, others.map((o) => o.front)))) {
    const isPast = (o: Place) => row.every((n) => ours.every((m) => middle(o.front) > middle(here.front) === middle(things[n].box) > middle(things[m].box)));
    const there = beside.find((o) => row.some((n) => shiftOf(things[n], o.marks).length) && isPast(o));
    if (there) for (const n of row) still[n] = there.id;
  }
  return still;
}

/** Is the middle of it on this shelf, and `by` millimetres from its edges? */
const isOn = ([x0, y0, x1, y1]: Box, box: Box, by = 0) => middle(box) > x0 + by && middle(box) < x1 - by && box[1] + box[3] > 2 * (y0 + by) && box[1] + box[3] < 2 * (y1 - by);

/** How a photo lies on the whole bookcase, going by the books in it that we know. */
async function onUnit(library: Library, shelf: Id, things: Mark[], size: Point, breathe: () => Promise<void>): Promise<Lie | undefined> {
  const { unit } = library.shelves.get(shelf)!;
  const shelves = new Set(unit.compartments.map((c) => c.id));
  const stood = new Map<Id, Item[]>();
  for (const item of library.data.items) {
    const work = item.box && shelves.has(item.shelf) && library.copies.get(item.copy ?? '')?.work;
    if (work) stood.set(work, [...(stood.get(work) ?? []), item]);
  }
  const only = things.filter((t) => t.who && stood.get(t.who)?.length === 1 && things.filter((o) => o.who === t.who).length === 1);
  if (only.length < 4) return undefined;
  const home = (t: Mark) => stood.get(t.who!)![0];
  const lie = await lay(only, size, [0, 0, unit.width, unit.height], only.map((t) => ({ ...home(t), box: home(t).box!, who: t.who })), [], breathe);
  return only.filter((t) => isNear(home(t), onto(lie, t.box))).length >= 0.6 * only.length ? lie : undefined;
}

/** Does this photo show a whole bookcase, or most of one? Then it is too far away to say where exactly things are, or that they have gone. */
export async function isWide(library: Library, shelf: Id, things: Mark[], [w, h]: Point, breathe: () => Promise<void>): Promise<boolean> {
  // From close by a book is a good part of the photo.
  if (things.length >= 8 && median(things.map((t) => Math.max(...sizeOf(t)))) < 0.1 * Math.max(w, h)) return true;
  const lie = await onUnit(library, shelf, things, [w, h], breathe);
  const photo = lie && onto(lie, [0, 0, w, h]);
  return Boolean(photo) && library.shelves.get(shelf)!.unit.compartments.filter((c) => share({ box: bounds(c.polygon) }, { box: photo }) >= 0.8).length > 2;
}

/** Are these things where they stood? Three of them say enough, or half of the ones that we know by name. */
function liesOn(things: Mark[], marks: Mark[]): boolean {
  const named = things.filter((t) => t.who && marks.some((m) => m.who === t.who));
  const there = things.filter((t) => (!named.length || named.includes(t)) && marks.some((m) => (!named.length || m.who === t.who) && match(m, t) >= 0.5)).length;
  return there >= 3 || (there > 0 && there >= named.length / 2);
}

/** A row that would stick out of its shelf was measured a little wrong: it is moved along, or made to fit. */
function fitting(row: Box[], [left, , right]: Box): (p: Point) => Point {
  if (!row.length) return (p) => p;
  const [x0, , x1] = around(row);
  if (x0 > left - 10 && x1 < right + 10) return (p) => p;
  const k = Math.min(1, (right - left) / (x1 - x0));
  const from = Math.min(right - k * (x1 - x0), Math.max(left, x0));
  return ([x, y]) => [from + k * (x - x0), y];
}

type Placed = Shape & { box: Box };
/** Nothing is higher or lower than its shelf, and what is just above the board stands on it. What slants or lies is no thicker for that. */
function onBoard<T extends Placed>([, y0, , y1]: Box, thing: T): T {
  const [a, b, c, d] = thing.box;
  const within = (y: number) => Math.min(y1, Math.max(y0, y));
  const board = y1 - within(d) < 12 ? y1 : within(d);
  if (thing.lean) return moved(thing, ([x, y]) => [x, y + board - d]);
  return { ...thing, box: [a, within(thing.flat ? b + board - d : b), c, board] };
}
/** And nothing sticks out of it. What is beyond its end stays there. */
function onShelf<T extends Placed>(front: Box, thing: T): T {
  if (isBeyond(thing.box, front)) return thing;
  const [a, , c] = thing.box;
  const [left, right] = [a, c].map((x) => Math.min(front[2], Math.max(front[0], x)));
  const it = onBoard(front, thing);
  if (it.lean) return moved(it, ([x, y]) => [x + left - a + right - c, y]);
  return { ...it, box: [left, it.box[1], right, it.box[3]] };
}
/** Whole millimetres, and tenths of a degree. */
const rounded = <T extends Placed>(thing: T): T => (thing.lean ? { ...thing, lean: Math.round(thing.lean * 10) / 10, size: thing.size?.map(Math.round) } : { ...thing, lean: undefined });

/** How far something is from where an item stood, in millimetres. */
const off = ({ box: a }: Item, b: Box) => (a ? Math.hypot(a[0] + a[2] - b[0] - b[2], a[1] + a[3] - b[1] - b[3]) / 2 : 1000);
const callings = ({ is, label }: Item) => [is, label].filter((n): n is string => Boolean(n) && n !== NAMELESS && n !== 'thing');
const isCalled = (object: string, item: Item) => object !== NAMELESS && callings(item).some((name) => sameTitle(object, name) >= 0.8);
/** Is an ornament that is called this the one that we have? Without a name, or with half of one, nobody can tell. */
function alike(object: string, item: Item): 'same' | 'other' | undefined {
  const names = callings(item);
  if (object === NAMELESS) return undefined;
  if (isCalled(object, item)) return 'same';
  const words = (text: string) => fold(text).split(/[^\p{L}]+/u).filter((w) => w.length > 2);
  const said = words(object);
  const isIn = (some: string[], all: string[]) => some.length > 0 && some.every((w) => all.includes(w));
  // A "wooden owl" is the owl.
  if (names.some((name) => isIn(words(name), said) || isIn(said, words(name)))) return 'same';
  return !names.length || names.some((name) => words(name).some((w) => said.includes(w))) ? undefined : 'other';
}
/** In the same place, as far as can be told from the other side of the room. */
const isNear = (item: Item | undefined, b: Box) => Boolean(item?.box) && off(item!, b) < 150;
/** It leans now and stood straight, or the other way round: its foot is where it was, or one end of what lies, give or take less than its own thickness. */
function isTipped(was: Shape, now: Placed): boolean {
  if (!was.box || !isTurned(was, now)) return false;
  const pairs = was.flat && now.flat ? endsOf(was).map((p, n) => [p, endsOf(now)[n]]) : [[foot(was), foot(now)]];
  return pairs.some(([[x, y], [u, v]]) => Math.hypot(x - u, y - v) < 0.6 * Math.min(...sizeOf(now)));
}
/** Exactly there, as exactly as that. */
const isSpot = (item: Item, now: Placed) => Boolean(item.box) && (match(item, now) >= 0.5 || off(item, now.box) < 0.6 * Math.min(...sizeOf(now)) || isTipped(item, now));

/** Does this part of the shelf show where an item stood? Without an exact place that takes the whole shelf. */
function covers([x0, y0, x1, y1]: Box, { box }: Item): boolean {
  if (!box) return x0 === -Infinity && x1 === Infinity;
  const height = (box[1] + box[3]) / 2;
  return box[0] >= x0 + 10 && box[2] <= x1 - 10 && height >= y0 && height <= y1;
}

/** The best of two sights of one thing: its shape from where it is whole, its words from where they could be read. */
function better(a: Sight, b: Sight): Sight {
  const rank = (s: Sight) => (s.book ? 1 : 0) + s.confidence;
  const [shape, words] = [a.cut && !b.cut ? b : a, rank(b) > rank(a) ? b : a];
  return { ...shape, who: words.who, book: words.book, object: words.object, text: words.text, confidence: words.confidence, guess: a.guess && b.guess };
}

/** One photo can show a book as two things: its back and its spine, at an angle. */
function once(sights: Sight[]): Sight[] {
  const kept: Sight[] = [];
  for (const s of sights) {
    const n = kept.findIndex((k) => k.book && s.book && share(k, s) >= 0.3 && sameTitle(k.book.title, s.book.title) >= 0.92);
    if (n < 0) kept.push(s);
    else kept[n] = better(kept[n], s);
  }
  return kept;
}

/** A box around books isn't one of them. */
function isCase(it: Sight, all: Sight[]): boolean {
  const size = (s: Sight) => area(outlineOf(s));
  const inside = it.object ? [] : all.filter((s) => s !== it && !s.object && size(s) < 0.6 * size(it) && share(s, it) >= 0.9);
  return inside.length > 1 && inside.reduce((sum, s) => sum + size(s), 0) >= 0.5 * size(it);
}

/** A ribbon around a book makes two of it, one above the other: together as tall as the books beside it, and never two titles. */
function unbound(sights: Sight[]): Sight[] {
  const stands = (s: Sight) => !s.object && !s.flat;
  const tall = (s: Sight) => s.box[3] - s.box[1];
  for (const a of sights) {
    const b = sights.find((s) => {
      if (s === a || !stands(a) || !stands(s) || (a.book && s.book && sameTitle(a.book.title, s.book.title) < 0.8)) return false;
      const both = around([a.box, s.box]);
      const others = sights.filter((o) => stands(o) && o !== a && o !== s).map(tall);
      const wide = Math.min(a.box[2], s.box[2]) - Math.max(a.box[0], s.box[0]);
      const gap = s.box[1] - a.box[3];
      return wide >= 0.8 * (both[2] - both[0]) && gap > -10 && gap < 30 && both[3] - both[1] <= 1.1 * Math.max(0, ...others);
    });
    // Neither of the two pictures shows all of it.
    if (b) return unbound([...sights.filter((s) => s !== a && s !== b), { ...better(a, b), box: around([a.box, b.box]), size: undefined, image: '' }]);
  }
  return sights;
}

/** How far apart two sights are that may be of one thing; undefined when they can't be. */
function apart(a: Sight, b: Sight): number | undefined {
  if (Boolean(a.object) !== Boolean(b.object)) return undefined;
  const across = Math.abs(middle(a.box) - middle(b.box));
  const down = Math.abs(a.box[1] + a.box[3] - b.box[1] - b.box[3]) / 2;
  if (!a.book || !b.book) return share(a, b) >= 0.5 ? across + down : undefined;
  if (sameTitle(a.book.title, b.book.title) < 0.8 || (across > 60 && !share(a, b))) return undefined;
  return down <= 0.6 * Math.max(a.box[3] - a.box[1], b.box[3] - b.box[1]) ? across : undefined;
}

/** Adds what is on one more photo. The nearest pairs go first, so two copies side by side stay two. */
function together(known: Sight[], more: Sight[]): Sight[] {
  const pairs = known.flatMap((a) => more.flatMap((b) => ({ a, b, far: apart(a, b) ?? Infinity }))).filter((p) => p.far < Infinity);
  const twin = new Map<Sight, Sight>();
  for (const { a, b } of pairs.sort((p, q) => p.far - q.far)) if (!twin.has(a) && !twin.has(b)) twin.set(a, b).set(b, a);
  return [...known.map((a) => (twin.has(a) ? better(a, twin.get(a)!) : a)), ...more.filter((b) => !twin.has(b))];
}

// ----------------------------------------------------------------------- the order on a shelf

/** How much two boxes overlap from side to side (0) or from top to bottom (1), as part of the smaller one. */
const along = (a: Box, b: Box, n: 0 | 1) => (Math.min(a[n + 2], b[n + 2]) - Math.max(a[n], b[n])) / Math.min(a[n + 2] - a[n], b[n + 2] - b[n]);
/** How far apart they are, from side to side (0) or from top to bottom (1). */
const gap = (a: Box, b: Box, n: 0 | 1) => Math.max(a[n], b[n]) - Math.min(a[n + 2], b[n + 2]);
const boxOf = (group: { box?: Box }[]) => around(group.map((i) => i.box!));
const sitsOn = (upper: Box, lower: Box) => along(upper, lower, 0) >= 0.3 && along(upper, lower, 1) < 0.3 && upper[1] + upper[3] < lower[1] + lower[3];

/**
 * Everything on a shelf in reading order, each book with its spot in words (backend domain/geometry.py).
 * What is `left` has no exact place, but comes first.
 */
export function arranged(items: Item[], left = new Set<Id>()): Item[] {
  const [books, things] = [items.filter((i) => i.kind === 'book'), items.filter((i) => i.kind !== 'book')];
  const groups = groupsOf(books.filter((i) => i.box));
  const spots = new Map(groups.flatMap((g) => spotsIn(g, groups)));
  // What was put here by hand has no exact place yet: that comes last. Nobody counts the ornaments.
  const nowhere = (first: boolean) => books.filter((i) => !i.box && left.has(i.id) === first);
  return [...nowhere(true), ...groups.flat(), ...nowhere(false), ...things].map((item, order) => ({ ...item, size: item.box && !item.lean ? undefined : item.size, order, where: { ...item.where, spot: spots.get(item.id) ?? '' } }));
}

/** What lies in a stack, or by itself. A book that has fallen against its neighbours is still one of their row. */
const isLying = (item: Shape, all: Shape[]) => Boolean(item.flat) && (Math.abs(item.lean ?? 0) <= ASKEW || all.some((o) => o !== item && o.flat && sitsOn(item.box!, o.box!)));

/** The rows and stacks on a shelf: the top level first, each level from left to right. */
function groupsOf<T extends Shape>(items: T[]): T[][] {
  const flat = items.filter((i) => isLying(i, items)).sort((a, b) => a.box![1] - b.box![1]);
  const thick = median(flat.map((i) => sizeOf(i)[0]));
  const stacks: T[][] = [];
  for (const item of flat) {
    const stack = stacks.find((s) => along(s.at(-1)!.box!, item.box!, 0) >= 0.5 && item.box![1] - s.at(-1)!.box![3] <= 2 * thick);
    if (stack) stack.push(item);
    else stacks.push([item]);
  }
  const at = (i: T) => foot(i)[0]; // of a leaning book the head may be anywhere
  const standing = items.filter((i) => !flat.includes(i)).sort((a, b) => at(a) - at(b));
  const wide = median(standing.map((i) => sizeOf(i)[0]));
  const piles = stacks.map(boxOf);
  const rows: T[][] = [];
  for (const item of standing) {
    const box = item.box!;
    const row = rows.findLast((r) => {
      const last = r.at(-1)!.box!;
      return along(last, box, 1) >= 0.5 && box[0] - last[2] <= 1.5 * wide && !piles.some((p) => middle(p) > at(r.at(-1)!) && middle(p) < at(item) && along(p, box, 1) >= 0.3);
    });
    if (row) row.push(item);
    else rows.push([item]);
  }
  const groups = [...stacks, ...rows];
  const above = (g: T[]): number => Math.max(0, ...groups.filter((o) => o !== g && sitsOn(boxOf(o), boxOf(g))).map((o) => 1 + above(o)));
  return groups.map((g) => ({ g, level: above(g), at: middle(boxOf(g)) })).sort((a, b) => a.level - b.level || a.at - b.at).map(({ g }) => g);
}

/** "3rd from the left of the row on the right", "on top of the stack" */
function spotsIn(group: Item[], groups: Item[][]): [Id, string][] {
  const isStack = (g: Item[]) => isLying(g[0], groups.flat());
  const flat = isStack(group);
  const level = (g: Item[]) => (groups.some((o) => o !== g && sitsOn(boxOf(g), boxOf(o))) ? 'upper ' : groups.some((o) => o !== g && sitsOn(boxOf(o), boxOf(g))) ? 'lower ' : '');
  const alike = groups.filter((g) => isStack(g) === flat && level(g) === level(group));
  const n = alike.indexOf(group);
  // With more than three of a kind they are counted, from the left.
  const [nth, side] = alike.length > 3 ? [`${ordinal(n + 1)} `, ''] : ['', alike.length === 1 ? '' : [' on the left', alike.length === 2 ? ' on the right' : ' in the middle', ' on the right'][n]];
  const what = flat || groups.length > 1 ? ` of the ${nth}${level(group)}${flat ? 'stack' : 'row'}${side}` : '';
  return group.map((item, i) => {
    const last = group.length - 1 - i;
    if (flat && group.length === 1) return [item.id, side ? `lying flat${side}` : 'lying flat'];
    if (flat) return [item.id, (i === 0 ? 'on top' : last === 0 ? 'at the bottom' : `${ordinal(i + 1)} from the top`) + what];
    if (group.length === 1) return [item.id, ''];
    const spot = i === 0 ? 'far left' : last === 0 ? 'far right' : i <= last ? `${ordinal(i + 1)} from the left` : `${ordinal(last + 1)} from the right`;
    return [item.id, spot + what];
  });
}

// ------------------------------------------------------------------------------ taking it back

type Named = { id: Id };
const same = (a: unknown, b: unknown) => a === b || textOf(a) === textOf(b);

/** What a scan did to a list: how each thing was, and what became of it. */
function changes<T extends Named>(before: T[], after: T[]): Map<Id, { was?: T; became?: T }> {
  const out = new Map(before.map((was) => [was.id, { was } as { was?: T; became?: T }]));
  for (const became of after) {
    const was = out.get(became.id)?.was;
    if (was === became) out.delete(became.id);
    else out.set(became.id, { was, became });
  }
  return out;
}

const TOUCHED = ['authors', 'works', 'series', 'copies', 'items', 'wishlist'] as const;
type Part = Pick<Snapshot, (typeof TOUCHED)[number]>;

/** The library before and after a scan, as far as they differ. */
export function touched(before: Snapshot, after: Snapshot): [before: Part, after: Part] {
  const all = TOUCHED.map((list) => [list, [...changes<Named>(before[list], after[list]).values()]] as const);
  const part = (which: 'was' | 'became') => Object.fromEntries(all.map(([list, both]) => [list, both.flatMap((e) => e[which] ?? [])])) as unknown as Part;
  return [part('was'), part('became')];
}

/**
 * Takes back what a scan did (the library `before` and `after` it), with the answers to the questions
 * it asked, and nothing else: what was lent, corrected, starred, wished for or moved since then stays
 * as it is.
 */
export function takeBack(shelf: Shelf, before: Part, after: Part) {
  const now = shelf.data;
  const has = <T extends Named>(list: T[]) => { const ids = new Set(list.map((e) => e.id)); return (id?: Id) => ids.has(id!); };

  const items = changes(before.items, after.items);
  const moved = (i: Item, became?: Item) => Boolean(became && (i.shelf !== became.shelf || (became.box && !i.box)));
  const stay = now.items.filter((i) => !items.has(i.id) || moved(i, items.get(i.id)!.became));
  const standing = new Set(stay.map((i) => i.copy));

  const copies = changes(before.copies, after.copies);
  /** Somebody answered what a thing on these photos is, and that made this copy or brought it back. */
  const answered = (copy: Copy) => {
    const { was, became } = items.get(copy.answer?.item ?? '') ?? {};
    return Boolean(became) && was?.copy !== copy.id && became!.copy !== copy.id && !standing.has(copy.id);
  };
  const inUse = (copy: Copy) => standing.has(copy.id) || isAway(copy) || Boolean(copy.notes);
  /** As it was before the answer; undefined when it came with that. */
  const unanswered = (copy: Copy): Copy | undefined => {
    const { answer, ...rest } = copy;
    if (!answer || !answered(copy) || isAway(copy)) return copy;
    return answer.was && { ...rest, spine: undefined, ...answer.was };
  };
  const kept = now.copies.flatMap((given): Copy[] => {
    const { was, became } = copies.get(given.id) ?? {};
    const copy = unanswered(given);
    if (!copy) return inUse(given) ? [given] : [];
    if (!became) return [copy];
    if (!was) return inUse(copy) ? [copy] : []; // a new book, unless something was done with it
    const lent = copy.status === became.status && same(copy.loan, became.loan) ? { status: was.status, loan: was.loan, stood: (was as Copy).stood } : {};
    return [{ ...copy, ...lent, spine: copy.spine === became.spine ? was.spine : copy.spine }];
  });
  const all = [...kept, ...[...copies.values()].flatMap(({ was, became }) => (was && !became && !has(now.copies)(was.id) ? [was] : []))];

  const owned = has(all);
  const known = has(stay);
  const shelves = new Set(now.units.flatMap((u) => u.compartments.map((c) => c.id))); // one may have been removed since
  const back = [...items.values()].flatMap(({ was }) => {
    if (!was || !shelves.has(was.shelf) || (was.copy ? !owned(was.copy) || standing.has(was.copy) : known(was.id))) return [];
    // Another book may have taken over its place, and the name of that, and be somewhere else by now.
    return [known(was.id) ? { ...was, id: `new-${was.copy}` } : was];
  });
  const here = new Set(back.map((i) => i.copy));
  const found = all.map((c) => (here.has(c.id) && c.status === 'missing' ? { ...c, status: 'on_shelf' as const, stood: undefined } : c));

  const gone = now.copies.filter((c) => !owned(c.id)) as Copy[];
  const wishes = [...changes(before.wishlist, after.wishlist).values()].flatMap(({ was, became }) => (was && !became ? [was] : []));
  const wishlist = [...now.wishlist, ...[...wishes, ...gone.flatMap((c) => c.answer?.wishes ?? [])].filter((w) => !has(now.wishlist)(w.id))];
  const used = new Set([...all.flatMap((c) => [c.work, ...(c.contents ?? [])]), ...now.states.map((s) => s.work), ...wishlist.map((w) => w.work)]);
  const series = changes(before.series, after.series);
  const old = [has(before.works), has(before.authors)];
  const unused = new Set(gone.map((c) => c.work).filter((w) => !used.has(w) && !old[0](w)));
  const works = now.works.filter((w) => !unused.has(w.id) && (old[0](w.id) || !has(after.works)(w.id) || used.has(w.id)));
  const writers = new Set(works.flatMap((w) => w.authors ?? []));
  const theirs = new Set(now.works.flatMap((w) => (unused.has(w.id) ? (w.authors ?? []) : [])));
  shelf.set({
    copies: found,
    items: inOrder(worded({ ...now, items: [...stay, ...back] })),
    wishlist,
    works,
    authors: now.authors.filter((a) => writers.has(a.id) || old[1](a.id) || !(has(after.authors)(a.id) || theirs.has(a.id))),
    series: now.series.flatMap((s) => {
      const { was, became } = series.get(s.id) ?? {};
      if (became && same(s, became)) return was ?? [];
      // Of a series that nobody looked up we only know the volumes that came in.
      const volumes = s.partial ? s.volumes.filter((v) => !unused.has(heldIn(v) ?? '')) : s.volumes;
      return volumes.length === s.volumes.length ? [s] : volumes.length ? [{ ...s, volumes }] : [];
    }),
  });
  shelf.tidy();
}
