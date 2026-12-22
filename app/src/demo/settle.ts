/**
 * What a scan changes in the library, and how that is taken back. The rules are the server's (backend
 * services/scans.py, domain/diff.py and pipeline/compartment.py), in short: a thing on two photos is
 * one thing, every book is the copy that stood nearest, and a photo only tells about what it shows.
 */
import type { EntryType, Scan, ScanEntry } from '../api';
import type { Library } from '../data/library';
import { heldIn, type Box, type Id, type Item, type Point, type Snapshot } from '../data/types';
import { ordinal } from '../lib/text';
import { bounds, sizeOf } from '../lib/geometry';
import { breather } from './image';
import { around, lay, match, median, middle, onto, reach, share, type Lie, type Mark } from './lay';
import { sameBook, sameSpine, sameTitle } from './match';
import type { Seen } from './reading';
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
  /** The book it is: a work we know, or a name for a new one. */
  who?: Id;
  /** The copy we have that this is. */
  copy?: Copy;
  /** The copy that stood in this very place, when it may still be that one. */
  maybe?: Copy;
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

/** What was seen on a photo, with its boxes in pixels. */
const inPixels = ({ seen, width, height }: Pick<View, 'seen' | 'width' | 'height'>, who: Map<Seen, Id>) =>
  seen.map((s) => ({ ...s, who: who.get(s), box: s.box.map((v, n) => (v / 1000) * (n % 2 ? height : width)) as Box }));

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
  /** The ornaments that have been seen. */
  private readonly things = new Set<Id>();
  /** Photos of many shelves at once. */
  private readonly wide: View[] = [];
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
    const placed: Item[] = [];
    for (const [id, stand] of this.stands) {
      const here: Item[] = [];
      const loose = new Set<Item>();
      for (const sight of stand.sights) {
        const item = this.place(id, stand, sight);
        here.push(item);
        if (sight.guess) loose.add(item);
        await this.breathe();
      }
      const staying = this.staying(id, stand, new Set(here.map((i) => i.id)));
      // Two things can't stand in one spot. The one whose spot is a guess has no exact place then.
      const free = here.map((i) => (loose.has(i) && staying.some((s) => s.box && share(s.box, i.box!) > 0.2) ? { ...i, box: undefined, size: sizeOf(i), lean: undefined } : i));
      placed.push(...arranged([...free, ...staying]));
    }
    const { data } = this.shelf;
    const now = new Set(placed.map((i) => i.id));
    const items = [...data.items.filter((i) => !this.stands.has(i.shelf) && !now.has(i.id)), ...placed];
    this.shelf.set({ copies: data.copies.map((c) => this.changed.get(c.id) ?? c), items: inOrder(worded({ ...data, items })) });
    for (const copy of this.misread) this.shelf.op({ kind: 'remove', copy, id: crypto.randomUUID(), at: new Date().toISOString() });
    const close = [...this.stands.values()].flatMap((s) => s.sights.filter((x) => !x.object));
    const far = await this.fromAfar(who, new Set(close.map((s) => s.who)));
    const counts: Partial<Record<EntryType | 'unchanged', number>> = { unchanged: this.unchanged };
    for (const { type } of this.entries) counts[type] = (counts[type] ?? 0) + 1;
    return { counts, shelves, entries: this.entries, books: close.length + far, note: this.note() };
  }

  /**
   * From a photo of the whole bookcase we only learn which books are where they were. It misses too
   * much, and is too far away, to put anything in another place or to say that it has gone.
   */
  private async fromAfar(who: Map<Seen, Id>, close: Set<Id | undefined>): Promise<number> {
    const far = new Map<unknown, Id | undefined>();
    for (const view of this.wide) {
      const things = inPixels(view, who).filter((t) => !t.object && !(t.who && close.has(t.who)));
      const lie = await onUnit(this.before, view.shelf, things, [view.width, view.height], this.breathe);
      for (const { who, box } of things) {
        if (who && far.has(who)) continue;
        far.set(who ?? box, who);
        const copies = (who && this.before.book(who)?.copies) || [];
        if (lie && copies.some((c) => c.status === 'on_shelf' && isNear(this.before.placeOf(c), onto(lie, box)))) this.unchanged++;
      }
    }
    return far.size;
  }

  private note(): string | undefined {
    const wide = this.wide.length;
    if (!wide) return undefined;
    return this.photos === 1 ? WIDE : `${wide === 1 ? 'One photo shows' : `${wide} photos show`} more than one shelf. ${CLOSER}`;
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
    let best: Id | undefined;
    let score = 0.86;
    for (const work of this.before.data.works) {
      const s = sameBook(book, work.title, this.shelf.namesOf(work), work.subtitle) + (here.has(work.id) ? 0.04 : 0);
      if (s >= score) [best, score] = [work.id, s];
    }
    return best;
  }

  /** A photo often runs on past the end of its shelf. What stands on the next one goes there. */
  private async spread(who: Map<Seen, Id>) {
    const views: View[] = [];
    for (const view of this.views) {
      const { shelf, seen } = view;
      const things = inPixels(view, who);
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
      const others = this.before.shelves.get(shelf)!.unit.compartments.filter((c) => c.id !== shelf).map((c) => ({ id: c.id, front: this.shelf.floorOf(c.id) }));
      const boxes = things.map(({ box }) => onto(lie, box));
      const spots = boxes.map((box) => {
        const [x, y] = [middle(box), (box[1] + box[3]) / 2];
        const holds = ([x0, y0, x1, y1]: Box) => x > x0 && x < x1 && y > y0 && y < y1;
        const beside = x < front[0] - 10 || x > front[2] + 10;
        return (beside && others.find((o) => holds(o.front))?.id) || shelf;
      });
      // Between two shelves is a board. What touches stands on one of them: the one where most of it is.
      const rows = touching(things.map((t, n) => ({ ...t, box: boxes[n] })));
      const on = rows.map((row) => mostly(spots.filter((_, n) => rows[n] === row), shelf));
      // Half an ornament at the edge, on another shelf than the photo is of, is one that we know or will see whole.
      const half = (s: Seen, n: number) => Boolean(s.object) && on[n] !== shelf && isCut(s);
      for (const id of new Set([shelf, ...on])) views.push({ ...view, shelf: id, seen: seen.filter((s, n) => on[n] === id && !half(s, n)), lie: id === shelf ? undefined : lie });
    }
    this.views = views.filter((v) => v.seen.length);
  }

  /** What stood on a shelf, as it was measured. The library shows it narrowed to its artwork, which is not to be kept. */
  private stoodOn = (shelf: Id) => this.before.data.items.filter((i) => i.shelf === shelf);
  private marksOn = (shelf: Id) => this.stoodOn(shelf).flatMap((i) => (i.box ? [{ box: i.box, who: this.workOf(i) }] : []));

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
      const things = inPixels(photo, who);
      const lie: Lie = photo.exact
        ? { across: [(front[2] - front[0]) / w, front[0]], down: [(front[3] - front[1]) / h, front[1]] }
        : (photo.lie ?? (await lay(things, [w, h], front, marks, stand.sights, this.breathe)));
      const boxes = things.map((t) => onto(lie, t.box));
      const fits = fitting(boxes.filter((_, n) => !things[n].object), front);
      const sights = unbound(once(things.map((t, n) => ({ ...t, photo, guess: lie.guess, cut: !photo.exact && isCut(photo.seen[n]), box: onShelf(front, fits(boxes[n])) }))));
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
          return copy && !isAway(copy) && this.isSpine(sight, copy, isSpot(item, sight.box)) === 'same' ? [{ sight, copy, far: 0.6 + off(item, sight.box) / 1e5 }] : [];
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
    // A spine that can't be read, where a book stood that isn't seen anywhere, is that book.
    for (const { old, sights } of this.stands.values()) {
      for (const sight of sights) {
        if (sight.book || sight.object || sight.guess) continue;
        const copy = this.before.copies.get(old.find((i) => i.copy && !taken.has(i.copy) && i.box && match(i.box, sight.box) >= 0.5)?.copy ?? '');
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

  /** The book that stood in this very place, if it isn't seen anywhere. */
  private freeAt({ box }: Sight, old: Item[], taken: Set<Id>): Copy | undefined {
    const free = old.filter((i) => i.copy && !taken.has(i.copy) && isSpot(i, box)).sort((a, b) => off(a, box) - off(b, box))[0];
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
    if (place?.shelf === shelf) return extra + (place.box ? Math.min(0.4, Math.abs(middle(place.box) - middle(sight.box)) / 2000) : 0.4);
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
  private place(shelf: Id, { old }: Stand, sight: Sight): Item {
    const { box, image, colour, book, object, confidence } = sight;
    const item: Item = { id: crypto.randomUUID(), kind: 'book', shelf, box, image: image || undefined, colour, flat: sight.flat || undefined, lean: sight.lean || undefined, far: this.overview || undefined, where: this.shelf.whereOf(shelf) };
    if (sight.copy) return this.known(item, sight.copy);
    if (sight.maybe) return this.doubted(item, sight, sight.maybe);
    // An ornament keeps its name, which may be one that somebody gave it.
    const thing = book || sight.guess ? undefined : this.thingAt(sight, old);
    if (thing) this.things.add(thing.id);
    if (object || thing) return { ...item, id: thing?.id ?? item.id, kind: 'prop', label: thing?.label ?? object };
    if (book && confidence >= 0.8) return this.fresh(item, sight);
    const entry = { compartment: shelf, placement: item.id, title: book?.title };
    this.entries.push({ type: book && !this.overview ? 'to_review' : 'needs_photo', ...entry });
    if (!book) return item;
    const question = { candidate: candidate(book), confidence, why: sight.text ? `The spine reads "${line(sight.text)}"` : undefined };
    return { ...item, label: book.title, question: this.overview ? undefined : question };
  }

  /** The ornament that this is: the one in this very place or, for what is an ornament again, the one next to it or called the same. */
  private thingAt({ box, object }: Sight, old: Item[]): Item | undefined {
    const free = old.filter((i) => i.kind === 'prop' && i.box && !this.things.has(i.id)).sort((a, b) => off(a, box) - off(b, box));
    const there = free.find((i) => match(i.box!, box) >= (object ? 0.3 : 0.5));
    if (there || !object) return there;
    const isBy = (i: Item) => off(i, box) < 0.6 * Math.max(i.box![2] - i.box![0], i.box![3] - i.box![1]);
    return free.find(isBy) ?? free.find((i) => [i.is, i.label].some((name) => name && sameTitle(object, name) >= 0.8));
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
    this.entries.push({ type: 'to_review', compartment: item.shelf, placement: id, title: work.title });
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
      const gap = Boolean(photoOf(old[n - 1])) && photoOf(old[n - 1]) === photoOf(old[n + 1]);
      const shown = parts.filter((p) => covers(p.of, item));
      const gone = shown.length ? gap || shown.some((p) => p.things >= 0.7 * old.filter((i) => covers(p.of, i)).length) : gap && !item.box;
      const copy = item.copy && this.before.copies.get(item.copy);
      if (!copy) return !gone && !telling.some((s) => item.box && share(s.box, item.box) >= 0.5);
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

/** The value that most of these have; `first` when it is one of the most common. */
function mostly(all: Id[], first: Id): Id {
  const count = (id: Id) => all.filter((x) => x === id).length;
  return all.reduce((best, id) => (count(id) > count(best) ? id : best), first);
}

const TOUCH = 12; // mm; the board between two shelves is thicker

/** Which of these stand or lie against each other: the same number for everything in one row or stack. */
function touching(things: { box: Box; flat: boolean; object?: string }[]): number[] {
  const row = things.map((_, n) => n);
  things.forEach((a, n) =>
    things.slice(0, n).forEach((b, m) => {
      const gap = (k: 0 | 1) => Math.max(a.box[k], b.box[k]) - Math.min(a.box[k + 2], b.box[k + 2]);
      const beside = gap(0) < TOUCH && along(a.box, b.box, 1) >= 0.5;
      const on = a.flat && b.flat && gap(1) < TOUCH && along(a.box, b.box, 0) >= 0.5;
      if (a.object || b.object || !(beside || on)) return;
      const [from, to] = [row[n], row[m]];
      row.forEach((r, k) => r === from && (row[k] = to));
    }),
  );
  return row;
}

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
  const lie = await lay(only, size, [0, 0, unit.width, unit.height], only.map((t) => ({ box: home(t).box!, who: t.who })), [], breathe);
  return only.filter((t) => isNear(home(t), onto(lie, t.box))).length >= 0.6 * only.length ? lie : undefined;
}

/** Does this photo show a whole bookcase, or most of one? Then it is too far away to say where exactly things are, or that they have gone. */
export async function isWide(library: Library, shelf: Id, things: Mark[], [w, h]: Point, breathe: () => Promise<void>): Promise<boolean> {
  // From close by a book is a good part of the photo.
  if (things.length >= 8 && median(things.map(({ box: [a, b, c, d] }) => Math.max(c - a, d - b))) < 0.1 * Math.max(w, h)) return true;
  const lie = await onUnit(library, shelf, things, [w, h], breathe);
  const photo = lie && onto(lie, [0, 0, w, h]);
  return Boolean(photo) && library.shelves.get(shelf)!.unit.compartments.filter((c) => share(bounds(c.polygon), photo!) >= 0.8).length > 2;
}

/** A row that would stick out of its shelf was measured a little wrong: it is moved along, or made to fit. */
function fitting(row: Box[], [left, , right]: Box): (box: Box) => Box {
  if (!row.length) return (box) => box;
  const [x0, , x1] = around(row);
  if (x0 > left - 10 && x1 < right + 10) return (box) => box;
  const k = Math.min(1, (right - left) / (x1 - x0));
  const from = Math.min(right - k * (x1 - x0), Math.max(left, x0));
  return ([a, b, c, d]) => [from + k * (a - x0), b, from + k * (c - x0), d];
}

/** Nothing stands outside its shelf, and what is just above the board stands on it. */
function onShelf([x0, y0, x1, y1]: Box, [a, b, c, d]: Box): Box {
  const [left, right] = [a, c].map((x) => Math.min(x1, Math.max(x0, x)));
  const [top, foot] = [b, d].map((y) => Math.min(y1, Math.max(y0, y)));
  return [left, top, right, y1 - foot < 12 ? y1 : foot];
}

/** How far something is from where an item stood, in millimetres. */
const off = ({ box: a }: Item, b: Box) => (a ? Math.hypot(a[0] + a[2] - b[0] - b[2], a[1] + a[3] - b[1] - b[3]) / 2 : 1000);
/** In the same place, as far as can be told from the other side of the room. */
const isNear = (item: Item | undefined, b: Box) => Boolean(item?.box) && off(item!, b) < 150;
/** Exactly there, give or take less than its own thickness. */
const isSpot = (item: Item, b: Box) => Boolean(item.box) && (match(item.box!, b) >= 0.5 || off(item, b) < 0.6 * Math.min(b[2] - b[0], b[3] - b[1]));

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
    const n = kept.findIndex((k) => k.book && s.book && share(k.box, s.box) >= 0.3 && sameTitle(k.book.title, s.book.title) >= 0.92);
    if (n < 0) kept.push(s);
    else kept[n] = better(kept[n], s);
  }
  return kept;
}

/** A box around books isn't one of them. */
function isCase(it: Sight, all: Sight[]): boolean {
  const size = ([a, b, c, d]: Box) => (c - a) * (d - b);
  const inside = it.object ? [] : all.filter((s) => s !== it && !s.object && size(s.box) < 0.6 * size(it.box) && share(s.box, it.box) >= 0.9);
  return inside.length > 1 && inside.reduce((sum, s) => sum + size(s.box), 0) >= 0.5 * size(it.box);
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
    if (b) return unbound([...sights.filter((s) => s !== a && s !== b), { ...better(a, b), box: around([a.box, b.box]), image: '' }]);
  }
  return sights;
}

/** How far apart two sights are that may be of one thing; undefined when they can't be. */
function apart(a: Sight, b: Sight): number | undefined {
  if (Boolean(a.object) !== Boolean(b.object)) return undefined;
  const across = Math.abs(middle(a.box) - middle(b.box));
  const down = Math.abs(a.box[1] + a.box[3] - b.box[1] - b.box[3]) / 2;
  if (!a.book || !b.book) return share(a.box, b.box) >= 0.5 ? across + down : undefined;
  if (sameTitle(a.book.title, b.book.title) < 0.8 || (across > 60 && !share(a.box, b.box))) return undefined;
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
const boxOf = (group: Item[]) => around(group.map((i) => i.box!));
const sitsOn = (upper: Box, lower: Box) => along(upper, lower, 0) >= 0.3 && along(upper, lower, 1) < 0.3 && upper[1] + upper[3] < lower[1] + lower[3];

/** Everything on a shelf in reading order, each book with its spot in words (backend domain/geometry.py). */
export function arranged(items: Item[]): Item[] {
  const [books, things] = [items.filter((i) => i.kind === 'book'), items.filter((i) => i.kind !== 'book')];
  const groups = groupsOf(books.filter((i) => i.box));
  const spots = new Map(groups.flatMap((g) => spotsIn(g, groups)));
  // What was put here by hand has no exact place yet: that comes last. Nobody counts the ornaments.
  return [...groups.flat(), ...books.filter((i) => !i.box), ...things].map((item, order) => ({ ...item, size: item.box ? undefined : item.size, order, where: { ...item.where, spot: spots.get(item.id) ?? '' } }));
}

/** The rows and stacks on a shelf: the top level first, each level from left to right. */
function groupsOf(items: Item[]): Item[][] {
  const flat = items.filter((i) => i.flat).sort((a, b) => a.box![1] - b.box![1]);
  const thick = median(flat.map(({ box }) => box![3] - box![1]));
  const stacks: Item[][] = [];
  for (const item of flat) {
    const stack = stacks.find((s) => along(s.at(-1)!.box!, item.box!, 0) >= 0.5 && item.box![1] - s.at(-1)!.box![3] <= 2 * thick);
    if (stack) stack.push(item);
    else stacks.push([item]);
  }
  const standing = items.filter((i) => !i.flat).sort((a, b) => middle(a.box!) - middle(b.box!));
  const wide = median(standing.map(({ box }) => box![2] - box![0]));
  const piles = stacks.map(boxOf);
  const rows: Item[][] = [];
  for (const item of standing) {
    const box = item.box!;
    const row = rows.findLast((r) => {
      const last = r.at(-1)!.box!;
      return along(last, box, 1) >= 0.5 && box[0] - last[2] <= 1.5 * wide && !piles.some((p) => middle(p) > middle(last) && middle(p) < middle(box) && along(p, box, 1) >= 0.3);
    });
    if (row) row.push(item);
    else rows.push([item]);
  }
  const groups = [...stacks, ...rows];
  const above = (g: Item[]): number => Math.max(0, ...groups.filter((o) => o !== g && sitsOn(boxOf(o), boxOf(g))).map((o) => 1 + above(o)));
  return groups.map((g) => ({ g, level: above(g), at: middle(boxOf(g)) })).sort((a, b) => a.level - b.level || a.at - b.at).map(({ g }) => g);
}

/** "3rd from the left of the row on the right", "on top of the stack" */
function spotsIn(group: Item[], groups: Item[][]): [Id, string][] {
  const flat = Boolean(group[0].flat);
  const level = (g: Item[]) => (groups.some((o) => o !== g && sitsOn(boxOf(g), boxOf(o))) ? 'upper ' : groups.some((o) => o !== g && sitsOn(boxOf(o), boxOf(g))) ? 'lower ' : '');
  const alike = groups.filter((g) => Boolean(g[0].flat) === flat && level(g) === level(group));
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
  const kept = now.copies.flatMap((copy): Copy[] => {
    const { was, became } = copies.get(copy.id) ?? {};
    if (!became) {
      const { answer, ...rest }: Copy = copy;
      if (!answer || !answered(copy) || isAway(copy)) return [copy];
      return answer.was ? [{ ...rest, spine: undefined, ...answer.was }] : inUse(copy) ? [copy] : [];
    }
    if (!was) return inUse(copy) ? [copy] : []; // a new book, unless something was done with it
    const lent = copy.status === became.status && same(copy.loan, became.loan) ? { status: was.status, loan: was.loan, stood: (was as Copy).stood } : {};
    return [{ ...copy, ...lent, spine: copy.spine === became.spine ? was.spine : copy.spine }];
  });
  const all = [...kept, ...[...copies.values()].flatMap(({ was, became }) => (was && !became && !has(now.copies)(was.id) ? [was] : []))];

  const owned = has(all);
  const known = has(stay);
  const shelves = new Set(now.units.flatMap((u) => u.compartments.map((c) => c.id))); // one may have been removed since
  const back = [...items.values()].flatMap(({ was }) => (was && shelves.has(was.shelf) && !known(was.id) && (!was.copy || (owned(was.copy) && !standing.has(was.copy))) ? [was] : []));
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
