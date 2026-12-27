/**
 * The library of the preview, and every change the server would make to it. Data is never edited in place.
 * What is kept comes from `data`: the items of `library` are as they are shown, narrowed to their artwork.
 */
import { apply, asRemoved, knows, now, refusal } from '../data/changes';
import { Library } from '../data/library';
import { heldIn, type Box, type Candidate, type Copy as Book, type Id, type Item, type Op, type Removed, type Series, type Snapshot, type Unit, type Volume, type Where, type Wish, type Work } from '../data/types';
import { bounds, sizeOf } from '../lib/geometry';
import { likeness, SAME_BOOK, seriesNames, volumeLikeness, writersOf } from '../lib/likeness';
import { NAMELESS, renamed } from '../twin/decor/kinds';
import { share } from './lay';
import { sameAuthors, sameTitle, seriesKey } from './match';

export type Raw = Record<string, unknown>;
export type Table = Raw;

export const isTable = (v: unknown): v is Table => typeof v === 'object' && v !== null && !Array.isArray(v);
/** The same content gives the same text, in whatever order it was put together. */
export const textOf = (value: unknown) =>
  JSON.stringify(value, (_, v: unknown) => (isTable(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** A book somebody read, searched for or picked, whatever shape it came in. */
export interface Found {
  title: string;
  subtitle?: string;
  authors: string[];
  year?: number;
  series: { name: string; position?: string }[];
  language?: string;
  isbn?: string;
  about?: string;
  work?: Id;
  /** The set this copy belongs to, and which volume of it this is. */
  set?: string;
  volume?: string;
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v ? [v] : []);

export function found(raw: Raw): Found {
  const series = list(raw.series).flatMap((s) => {
    const { name: named, position } = isTable(s) ? s : { name: s, position: raw.volume };
    const name = text(named);
    return name ? [{ name, position: position === undefined || position === null ? undefined : String(position) }] : [];
  });
  const year = Number(raw.year ?? raw.publish_year);
  // "Omnibus 1" is no number in a series: without it the title says less than the spine.
  const volume = text(raw.volume);
  const kind = !series.length && volume && /^(?!vol|book|part|deel|boek|band|number|no\b|nr\b)[a-z]{4,}/i.test(volume) ? volume : '';
  const title = text(raw.title) ?? 'Untitled';
  return {
    title: kind && !title.toLowerCase().includes(kind.toLowerCase()) ? `${title} ${kind}` : title,
    subtitle: text(raw.subtitle),
    authors: list(raw.authors).flatMap((a) => text(a) ?? []),
    year: Number.isFinite(year) && year ? Math.round(year) : undefined,
    series,
    language: text(raw.language),
    isbn: text(list(raw.isbn13 ?? raw.isbn)[0]),
    about: text(raw.description ?? raw.about),
    work: text(raw.work_id),
    set: text(raw.set_name),
    volume: text(raw.set_name) && volume,
  };
}

/** An ISBN of thirteen digits whose last one is right, so no digit of it was misread. */
const isNumber = (isbn?: string) => /^97[89]\d{10}$/.test(isbn ?? '') && [...isbn!].reduce((sum, d, n) => sum + Number(d) * (n % 2 ? 3 : 1), 0) % 10 === 0;

export const candidate = (book: Found): Candidate => ({ title: book.title, authors: book.authors, year: book.year, raw: { ...book } });

export class Refusal extends Error {}

/**
 * A copy that a scan or an answer missed remembers where it stood. One that came with the answer about
 * a thing on a shelf knows which thing, how it was before when we had it already, and the wishes it granted.
 */
export type Copy = Book & { stood?: Item; answer?: { item: Id; was?: Pick<Book, 'status' | 'spine'>; wishes?: Wish[] } };

/** A removed book with all that is needed to put it back: its place, and the volumes it was in its series. */
type Gone = Removed & { copy: Copy; item?: Item; series?: Pick<Series, 'id' | 'volumes'>[] };

export const missed = (copy: Copy, stood?: Item): Copy => ({ ...copy, status: 'missing', stood: stood && { ...stood, question: undefined } });

/** A spine that was said to be no book, and how it was before; or an ornament that was said to be a book, and what it was called. */
export type Thing = Item & { was?: Pick<Item, 'label' | 'question' | 'copy'>; named?: Pick<Item, 'label' | 'is'> };

/** Items as the server lists them: shelf by shelf, in reading order. */
export const inOrder = (items: Item[]) => [...items].sort((a, b) => a.where.label.localeCompare(b.where.label) || (a.order ?? 0) - (b.order ?? 0));

/** Every item with the names its place has now. Only its spot on the shelf is its own. */
export function worded({ rooms, units, items }: Snapshot): Item[] {
  const places = new Map(units.flatMap((u) => u.compartments.map((c) => [c.id, { room: rooms.find((r) => r.id === u.room)?.name ?? '', unit: u.name, shelf: c.name, label: c.label }])));
  return items.map((item) => {
    const [now, before] = [places.get(item.shelf), item.where];
    if (!now || (now.room === before.room && now.unit === before.unit && now.shelf === before.shelf && now.label === before.label)) return item;
    return { ...item, where: { ...before, ...now } };
  });
}

const ordinal = (position?: string) => {
  const n = position ? parseFloat(position.replace(',', '.').replace(/^[^\d]*/, '')) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export class Shelf {
  private view?: Library;
  /** How a book was before it was moved, as long as that was the last thing done to it. */
  private readonly before = new Map<Id, { copy: Copy; item?: Item; series: Series[] }>();
  /** The library around the correction of a book, as long as that was the last thing done to it. */
  private readonly corrected = new Map<Id, { book: string; before: Snapshot; after: Snapshot }>();
  /** The change being made. Another tab may be making it too, and then what is new has the same name in both. */
  private making?: { op: Id; names: Set<Id> };
  /** The library around the last answer about an unnamed spine. */
  private readonly answers = new Map<Id, { before: Snapshot; after: Snapshot }>();
  /** Since when they knew what was forgotten on this visit, for Undo. */
  private readonly forgotten = new Map<Id, string>();
  /** The items as they came along with the preview. */
  private readonly home: ReadonlyMap<Id, Item>;
  /** The library as it came along with the preview. */
  private readonly published: Snapshot;
  constructor(
    public data: Snapshot,
    private readonly changed: () => void = () => undefined,
  ) {
    this.home = new Map(data.items.map((i) => [i.id, i]));
    this.published = data;
  }

  get library(): Library {
    return (this.view ??= new Library(this.data));
  }

  set(next: Partial<Snapshot>) {
    this.data = { ...this.data, ...next, ...(next.items && { items: this.recalled(next.items) }), revision: this.data.revision + 1, generated: new Date().toISOString() };
    this.view = undefined;
    this.changed();
  }

  // ------------------------------------------------------------------------------ changes

  op(op: Op): Record<string, unknown> {
    this.making = { op: op.id, names: new Set() };
    try {
      return this.make(op);
    } finally {
      this.making = undefined;
    }
  }

  private newId(what: string): Id {
    if (!this.making) return crypto.randomUUID();
    const { op, names } = this.making;
    let id = `${what}-${op}`;
    for (let n = 2; names.has(id); n++) id = `${what}${n}-${op}`;
    names.add(id);
    return id;
  }

  private make(op: Op): Record<string, unknown> {
    const mistake = 'copy' in op ? this.corrected.get(op.copy) : undefined;
    if ('copy' in op) this.corrected.delete(op.copy);
    if ('copy' in op && op.kind !== 'restore') this.before.delete(op.copy);
    switch (op.kind) {
      case 'correct': {
        this.copy(op.copy);
        const book = found(op.book);
        // Corrected to what it was a moment ago: that is Undo, unless the same correction came twice.
        if (mistake && textOf(op.book) !== mistake.book && this.wasCalled(op.copy, book, mistake.before)) {
          this.uncorrect(op.copy, mistake);
          return { ok: true, copy: op.copy, work: this.copy(op.copy).work };
        }
        const before = this.data;
        const work = this.save(book);
        if (!book.work) this.respell(work, book);
        // What was known about the printing was about the wrong book.
        const other = { isbn: undefined, publisher: undefined, contents: undefined, set: undefined, volume: undefined, art: undefined, front: undefined, match: undefined, language: text(op.book.language) };
        this.set({ copies: this.data.copies.map((c) => (c.id === op.copy ? { ...c, ...(c.work !== work && other), work, sure: 1 } : c)), wishlist: this.wishesWithout(work) });
        this.tidy();
        this.corrected.set(op.copy, { book: textOf(op.book), before, after: this.data });
        return { ok: true, copy: op.copy, work };
      }
      case 'add_book': {
        const book = found(op.book);
        const work = this.save(book);
        // The number from the back of this very copy: the next time its barcode is enough.
        const copy = this.addCopy(work, { language: book.language, ...(isNumber(book.isbn) && { isbn: book.isbn }) });
        if (op.shelf) this.set(apply(this.data, { kind: 'move', copy, shelf: op.shelf, id: op.id, at: op.at }));
        return { ok: true, copy, work };
      }
      case 'wish': {
        const work = op.book ? this.save(found(op.book)) : undefined;
        this.set(apply(this.data, op));
        if (work) this.set({ wishlist: this.data.wishlist.map((w) => (w.id === op.id ? { ...w, work } : w)) });
        this.tidy(); // it is known now, but not here yet
        return { ok: true, wish: op.id };
      }
      case 'measure_unit': {
        const unit = this.library.units.get(op.unit);
        if (!unit) throw new Refusal("That bookcase doesn't exist");
        this.resize(unit, op.width_mm / unit.width);
        return { ok: true };
      }
      case 'remove': {
        const copy = this.copy(op.copy);
        const gone = { copy, item: this.data.items.find((i) => i.copy === op.copy), series: this.volumesOf(copy) };
        this.set(apply(this.data, op));
        this.set({ removed: this.data.removed!.map((r) => (r.id === op.copy ? ({ ...r, ...gone } satisfies Gone) : r)) });
        this.tidy();
        return { ok: true };
      }
      case 'move': {
        const copy = this.copy(op.copy);
        this.before.set(op.copy, { copy, item: this.data.items.find((i) => i.copy === op.copy), series: this.data.series });
        this.set(apply(this.data, op));
        return { ok: true };
      }
      case 'put_back': {
        const { stood } = this.copy(op.copy);
        this.set(apply(this.data, op));
        const home = !op.shelf && !this.library.placeOf(this.copy(op.copy)) && stood && this.library.shelves.has(stood.shelf);
        // Another book may have taken over its place, and the name of that.
        if (home) this.set({ items: inOrder(worded({ ...this.data, items: [...this.data.items, { ...stood, id: this.library.items.has(stood.id) ? `new-${op.copy}` : stood.id }] })) });
        return { ok: true };
      }
      case 'restore': {
        const gone = this.before.get(op.copy);
        this.before.delete(op.copy);
        const here = this.library.copies.get(op.copy);
        if (here) {
          if (mistake) this.uncorrect(op.copy, mistake);
          if (!gone) return { ok: true }; // something else was done with it since
          this.set({
            copies: this.data.copies.map((c) => (c === here ? { ...c, status: gone.copy.status, loan: gone.copy.loan } : c)),
            items: inOrder([...this.data.items.filter((i) => i.copy !== op.copy), ...(gone.item && this.library.shelves.has(gone.item.shelf) ? [gone.item] : [])]),
          });
          return { ok: true };
        }
        this.putInAgain(op.copy);
        return { ok: true };
      }
      case 'reading':
      case 'my_name':
      case 'unwish':
      case 'rename_room':
      case 'rename_unit':
      case 'name_item':
      case 'slip':
        this.set(apply(this.data, op));
        if (op.kind === 'rename_room' || op.kind === 'rename_unit') this.reword();
        return { ok: true };
      case 'remember': {
        const why = refusal(this.data, op);
        if (why) throw new Refusal(why);
        this.set(apply(this.data, { ...op, at: this.forgotten.get(op.memory) ?? op.at }));
        return { ok: true, memory: knows(this.data, op.text)!.id };
      }
      case 'forget': {
        const gone = this.library.memories.find((m) => m.id === op.memory);
        if (gone) this.forgotten.set(gone.id, gone.at);
        this.set(apply(this.data, op));
        return { ok: true };
      }
      case 'reopen':
        this.reopen(op.item);
        return { ok: true };
      default:
        this.copy(op.copy);
        this.set(apply(this.data, op));
        this.tidy();
        return { ok: true };
    }
  }

  private copy(id: Id): Copy {
    const copy = this.library.copies.get(id);
    if (!copy) throw new Refusal("That book isn't in the library any more");
    return copy;
  }

  /** In each series, the volumes that this copy is. */
  private volumesOf(copy: Copy, all = this.data.series): Pick<Series, 'id' | 'volumes'>[] {
    const held = new Set([copy.work, ...(copy.contents ?? [])]);
    return all.map(({ id, volumes }) => ({ id, volumes: volumes.filter((v) => held.has(heldIn(v) ?? '')) })).filter((s) => s.volumes.length);
  }

  /** A removed book is in the library again, on its shelf when that is still there. */
  private putInAgain(id: Id) {
    const { copies, items } = this.published;
    const home = copies.find((c) => c.id === id); // removed before the list of them was kept
    const known = this.data.removed?.find((r) => r.id === id) as Gone | undefined;
    const gone = known ?? (home && { copy: home, item: items.find((i) => i.copy === id), series: this.volumesOf(home, this.published.series) });
    if (!gone || !this.library.works.has(gone.copy.work)) throw new Refusal("That book isn't in the library any more");
    let item = gone.item && this.library.shelves.has(gone.item.shelf) ? gone.item : undefined;
    // Another thing may have taken its name, or stand in its spot by now.
    if (item && this.library.items.has(item.id)) item = { ...item, id: `new-${id}` };
    if (item?.box && this.library.itemsOn(item.shelf).some((i) => i.box && share(i as Item & { box: Box }, item as Item & { box: Box }) > 0.2)) {
      item = { ...item, box: undefined, lean: undefined, size: item.front ? undefined : (sizeOf(item).map(Math.round) as [number, number]) };
    }
    this.set({
      copies: [...this.data.copies, gone.copy],
      items: item ? inOrder(worded({ ...this.data, items: [...this.data.items, item] })) : this.data.items,
      series: this.refilled(gone.copy, gone.series ?? []),
      removed: this.data.removed?.filter((r) => r.id !== id),
    });
  }

  /** A closer photo showed that this book was never here. Nobody wants that one back. */
  misread(copy: Id) {
    this.op({ kind: 'remove', copy, id: crypto.randomUUID(), at: new Date().toISOString() });
    this.set({ removed: this.data.removed?.filter((r) => r.id !== copy) });
  }

  /**
   * What somebody removed, the last one first. `asked`: every removal that was ever asked for; before this list was
   * kept that was all there was. A book that came into the library again since isn't gone.
   */
  removed(asked: { copy: Id; at: string }[]): Removed[] {
    const known = (this.data.removed ?? []) as Gone[];
    const older = asked.filter(({ copy }, n) => !known.some((r) => r.id === copy) && !asked.some((a, m) => m > n && a.copy === copy));
    const all = [...known, ...older.flatMap(({ copy, at }) => asRemoved(this.published, copy, at).map((r) => ({ ...r, copy: this.published.copies.find((c) => c.id === copy)! })))];
    const isBack = ({ id, copy, at = '' }: Gone) => this.library.copies.has(id) || this.data.copies.some((c) => c.work === copy.work && Date.parse(c.added ?? '') > Date.parse(at));
    return all
      .filter((r) => !isBack(r) && this.library.works.has(r.copy.work))
      .sort((a, b) => Date.parse(b.at ?? '') - Date.parse(a.at ?? ''))
      .map(({ id, title, by, cover, at }) => ({ id, title, by, cover, at }));
  }

  /** The series, with the volumes that are in this copy as they were `before`. */
  private refilled(copy: Copy, before: Pick<Series, 'id' | 'volumes'>[]): Series[] {
    const held = new Set([copy.work, ...(copy.contents ?? [])]);
    const were = new Map(before.map((s) => [s.id, s.volumes.filter((v) => held.has(heldIn(v) ?? ''))]));
    return this.data.series.map((s) => ({ ...s, volumes: s.volumes.map((v) => (heldIn(v) ? v : (were.get(s.id)?.find((b) => b.title === v.title) ?? v))) }));
  }

  /** Is this what the book was called `before`? */
  private wasCalled(id: Id, book: Found, before: Snapshot): boolean {
    const work = before.works.find((w) => w.id === before.copies.find((c) => c.id === id)?.work);
    const names = work?.authors?.map((a) => before.authors.find((b) => b.id === a)?.name) ?? [];
    return (!book.work || book.work === work?.id) && book.title === work?.title && textOf(book.authors) === textOf(names);
  }

  /** The correction was a mistake: the book, and what is known about it, as it was. */
  private uncorrect(id: Id, { before, after }: { before: Snapshot; after: Snapshot }) {
    const [was, left] = [before, after].map((from) => from.copies.find((c) => c.id === id)!);
    const copy = asItWas(this.copy(id), left, was);
    const back = undone(this.data, before, after, id);
    this.set({ ...back, copies: back.copies!.map((c) => (c.id === id ? copy : c)) });
    this.set({ series: this.refilled(copy, before.series) });
    this.tidy();
  }

  // -------------------------------------------------------------------------------- books

  /** The work this book is, if the library knows it. */
  known(book: Found): Work | undefined {
    if (book.work && this.library.works.has(book.work)) return this.library.works.get(book.work);
    const like = likeness(book, seriesNames(this.data.series));
    let best: Work | undefined;
    let score = SAME_BOOK;
    for (const work of this.data.works) {
      const s = like(work.title, this.namesOf(work), work.subtitle);
      if (s >= score) [best, score] = [work, s];
    }
    // A volume that we lack may fit better: "Little Men" is not our "Little Women".
    const isGap = (s: Series) => {
      const writers = writersOf(s, this.library);
      return s.volumes.some((v) => !v.work && volumeLikeness(like, s, v, writers) > score);
    };
    return best && !this.data.series.some(isGap) ? best : undefined;
  }

  namesOf = (work: Work) => (work.authors ?? []).flatMap((a) => this.library.authors.get(a)?.name ?? []);

  /** The work this book is, made if it is new, and in its series. */
  save(book: Found): Id {
    const known = this.known(book);
    if (known) {
      if (!this.library.seriesWith(known.id).length) this.join(known, book);
      return known.id;
    }
    const work: Work = { id: this.newId('work'), title: book.title, subtitle: book.subtitle, authors: this.authorsOf(book.authors), year: book.year, about: book.about, aboutBy: book.about ? 'model' : undefined };
    this.set({ works: [...this.data.works, work] });
    this.join(work, book);
    return work.id;
  }

  /** The authors with these names, new ones made. */
  private authorsOf(names: string[]): Id[] {
    const authors = [...this.data.authors];
    const ids = names.map((name) => {
      const same = authors.find((a) => (sameAuthors([name], [a.name]) ?? 0) > 0.95);
      if (same) return same.id;
      const author = { id: this.newId('author'), name };
      authors.push(author);
      return author.id;
    });
    this.set({ authors });
    return ids;
  }

  /** Somebody says what a book is called and who wrote it: they know better than what was here. */
  private respell(id: Id, book: Found) {
    const work = this.library.works.get(id)!;
    const authors = book.authors.length ? this.authorsOf(book.authors) : work.authors;
    this.set({ works: this.data.works.map((w) => (w.id === id ? { ...w, title: book.title, authors } : w)) });
  }

  /** Put a book in the series it belongs to. */
  private join(work: Work, book: Found) {
    const like = likeness({ title: work.title, authors: [] }, seriesNames(this.data.series));
    /** The volume with this title. Without writers 0.96 is the most. */
    const titled = (s: Series) => {
      const fits = s.volumes.map((v) => volumeLikeness(like, s, v, []));
      const best = Math.max(...fits);
      return best > 0.88 ? fits.indexOf(best) : -1;
    };
    const series = this.data.series.map((s) => {
      const ref = book.series.find((r) => seriesKey(r.name) === seriesKey(s.name));
      const number = ordinal(ref?.position);
      const numbered = s.volumes.findIndex((v) => number !== undefined && v.number === number && !v.extra);
      const isTheirs = ref || this.sharesAuthor(s.volumes.flatMap((v) => heldIn(v) ?? []), work);
      const at = numbered < 0 && isTheirs ? titled(s) : numbered;
      if (at >= 0) return heldIn(s.volumes[at]) ? s : { ...s, volumes: s.volumes.map((v, n) => (n === at ? { ...v, work: work.id } : v)) };
      if (!ref) return s;
      const volume = { title: work.title, position: ref.position, number, year: work.year, work: work.id, extra: number === undefined || undefined };
      return { ...s, volumes: [...s.volumes, volume].sort((a, b) => (a.number ?? 1e6) - (b.number ?? 1e6)) };
    });
    const fresh = book.series.filter((r) => !this.data.series.some((s) => seriesKey(s.name) === seriesKey(r.name)));
    for (const ref of fresh.slice(0, 1)) {
      series.push({ id: this.newId('series'), name: ref.name, partial: true, volumes: [{ title: work.title, position: ref.position, number: ordinal(ref.position), year: work.year, work: work.id }] });
    }
    this.set({ series });
  }

  private sharesAuthor = (works: Id[], work: Work) => works.some((id) => this.library.works.get(id)?.authors?.some((a) => work.authors?.includes(a)));

  addCopy(work: Id, extra: { language?: string; spine?: string; text?: string; set?: string; volume?: string } = {}): Id {
    const id = this.newId('copy');
    const wished = this.data.wishlist.find((w) => w.work === work)?.series;
    this.set({
      copies: [...this.data.copies, { id, work, status: 'on_shelf', sure: 1, added: now(), ...extra }],
      wishlist: this.wishesWithout(work),
    });
    const known = this.library.works.get(work);
    if (known) this.join(known, { title: known.title, authors: this.namesOf(known), series: wished ? [{ name: wished }] : [] });
    return id;
  }

  /** The wish list once this book is here: a wish come true. */
  private wishesWithout(work: Id) {
    const title = this.library.works.get(work)?.title ?? '';
    return this.data.wishlist.filter((w) => w.work !== work && sameTitle(w.title, title) < 0.95);
  }

  /** Only volumes that are really here count as ours; one that has gone, or is only wished for, is missing. */
  tidy() {
    const held = new Set(this.data.copies.flatMap((c) => [c.work, ...(c.contents ?? [])]));
    const gone = (v: Volume) => Boolean(heldIn(v)) && !held.has(heldIn(v)!);
    const series = this.data.series.map((s) => (s.volumes.some(gone) ? { ...s, volumes: s.volumes.map((v) => (gone(v) ? { ...v, work: undefined, inside: undefined } : v)) } : s));
    if (series.some((s, n) => s !== this.data.series[n])) this.set({ series });
  }

  // ------------------------------------------------------------------------------- shelves

  whereOf(shelfId: Id, spot = ''): Where {
    const place = this.library.shelves.get(shelfId);
    if (!place) throw new Refusal("That shelf doesn't exist");
    return { room: place.room.name, unit: place.unit.name, shelf: place.shelf.name, spot, label: place.shelf.label };
  }

  private reword() {
    this.set({ items: worded(this.data) });
  }

  private resize(unit: Unit, k: number) {
    const shelves = new Set(unit.compartments.map((c) => c.id));
    const points = (all: [number, number][]) => all.map(([x, y]) => [x * k, y * k] as [number, number]);
    const bigger: Unit = {
      ...unit,
      width: Math.round(unit.width * k),
      height: Math.round(unit.height * k),
      outline: unit.outline && points(unit.outline),
      appearance: { ...unit.appearance, measured: 'tape' },
      compartments: unit.compartments.map((c) => ({ ...c, polygon: points(c.polygon) })),
      photo: unit.photo && {
        ...unit.photo,
        fromFace: unit.photo.fromFace.map(([a, b, c]) => [a / k, b / k, c]) as NonNullable<Unit['photo']>['fromFace'],
      },
    };
    this.set({
      units: this.data.units.map((u) => (u.id === unit.id ? bigger : u)),
      items: this.data.items.map((i) => (shelves.has(i.shelf) && i.box ? { ...i, box: i.box.map((v) => v * k) as Box, size: i.size?.map((v) => v * k) as Item['size'] } : i)),
    });
  }

  // ------------------------------------------------------------------------ unnamed spines

  private open(id: Id): Thing {
    const item = this.library.items.get(id);
    if (!item) throw new Refusal('That item is no longer there. A newer scan replaced it');
    if (item.copy && !item.question) throw new Refusal('That book has already been identified');
    return item;
  }

  /** It has been settled what this is. When that isn't the book that was thought to stand here, that one is missing. */
  private settle(id: Id, change: Partial<Thing>) {
    const before = this.data.items.find((i) => i.id === id);
    if (before?.copy && 'copy' in change && change.copy !== before.copy) this.set({ copies: this.data.copies.map((c) => (c.id === before.copy ? missed(c, before) : c)) });
    this.set({ items: this.data.items.map((i) => (i.id === id ? { ...i, question: undefined, ...change } : i)) });
  }

  /** Does what somebody answered about an item, and remembers how everything was. */
  private answer<T>(id: Id, answer: () => T): T {
    const before = this.data;
    const done = answer();
    this.answers.set(id, { before, after: this.data });
    return done;
  }

  /** The last answer was a mistake: the item as it was, with its question, and what came of the answer gone. */
  private reopen(id: Id) {
    const item: Thing | undefined = this.library.items.get(id);
    if (!item) throw new Refusal('That item is no longer there. A newer scan replaced it');
    const last = this.answers.get(id);
    this.answers.delete(id);
    const before: Thing | undefined = last?.before.items.find((i) => i.id === id) ?? (item.kind === 'prop' ? { ...item, is: undefined, label: undefined, ...item.was, was: undefined, kind: 'book' } : undefined);
    if (!before) return;
    if (last) this.set(undone(this.data, last.before, last.after, item.copy !== before.copy ? item.copy : undefined));
    else if (before.copy) this.set({ copies: this.data.copies.map((c) => (c.id === before.copy ? { ...c, status: 'on_shelf' } : c)) });
    const { kind, copy, label, is, question, was } = before;
    // It may turn out to be an ornament all the same.
    const named = item.kind === 'prop' && item.is !== NAMELESS ? { label: item.label, is: item.is } : before.named;
    this.set({ items: this.data.items.map((i) => (i.id === id ? { ...i, kind, copy, label, is, question, was, named } : i)) });
    this.tidy();
  }

  /** An ornament that is seen or named again is still what it was, also when it got its name before the two were kept apart. */
  private recalled(items: Thing[]): Item[] {
    const before = new Map(this.data.items.map((i) => [i.id, i as Thing]));
    return items.map((i) => {
      if (i.kind !== 'prop' || i.is) return i;
      const known = before.get(i.id);
      if (known?.kind === 'prop' && known.is) return { ...i, is: known.is, was: known.was };
      const home = this.home.get(i.id);
      if (home?.kind === 'prop') return home.label && home.label !== i.label ? { ...i, is: home.is ?? home.label } : i;
      if (i.label !== 'object') return i;
      // Neither a photo nor a person had a name for it.
      return home ? { ...i, is: NAMELESS, label: home.label, was: { label: home.label, question: home.question, copy: home.copy } } : { ...i, is: 'thing', label: undefined };
    });
  }

  accept = (id: Id, raw?: Raw) => this.answer(id, () => this.identify(id, raw));

  private identify(id: Id, raw?: Raw): { copy: Id; title: string } {
    const item = this.open(id);
    const guess = item.question?.candidate;
    // A library that was put together by hand may have a title there and nothing from a catalogue.
    const chosen = raw ?? guess?.raw ?? (guess && { source: 'manual', title: guess.title, authors: guess.authors });
    if (!chosen) throw new Refusal('There is no suggestion to accept. Search for the book');
    const book = found(chosen);
    const work = this.save(book);
    if (item.copy && this.library.copies.get(item.copy)?.work === work) {
      this.settle(id, {}); // it is still the same book
      return { copy: item.copy, title: this.library.works.get(work)!.title };
    }
    const lost = this.data.copies.find((c) => c.work === work && !this.library.placeOf(c) && c.status !== 'lent' && c.status !== 'out' && (!book.volume || c.volume === book.volume));
    const { wishlist } = this.data;
    const copy = lost?.id ?? this.addCopy(work, { spine: item.image, ...(book.set && { set: book.set, volume: book.volume }) });
    const answer = lost ? { item: id, was: { status: lost.status, spine: lost.spine } } : { item: id, wishes: wishlist.filter((w) => !this.data.wishlist.includes(w)) };
    this.set({ copies: this.data.copies.map((c) => (c.id === copy ? { ...c, ...(lost && { status: 'on_shelf', spine: item.image ?? c.spine }), answer } : c)) });
    this.settle(id, { copy, label: undefined, is: undefined, was: undefined, kind: 'book' });
    return { copy, title: this.library.works.get(work)!.title };
  }

  /** It is an ornament, called this. Without a name it is called what it was before somebody took it for a book, or keeps what was read on it. */
  notABook(id: Id, name?: string) {
    const item = this.open(id);
    if (item.kind === 'prop') return this.settle(id, name ? renamed(item, name) : {});
    const { label, question, copy, named = { label, is: NAMELESS } } = item;
    this.answer(id, () => this.settle(id, { kind: 'prop', copy: undefined, ...(name ? renamed(named, name) : named), was: { label, question, copy }, named: undefined }));
  }
  skip = (id: Id) => this.answer(id, () => this.settle(this.open(id).id, {}));
  ask = (id: Id, question: Item['question']) => this.settle(this.open(id).id, { question });

  floorOf = (shelfId: Id) => bounds(this.library.shelves.get(shelfId)!.shelf.polygon);
}

/** What a change made of `was` goes back, unless something else was made of it since. */
function asItWas<T extends object>(now: T, left: T, was: T): T {
  const field = (from: T, name: string) => (from as Raw)[name];
  const names = [...new Set([was, now].flatMap(Object.keys))];
  return Object.fromEntries(names.map((name) => [name, textOf(field(now, name)) === textOf(field(left, name)) ? field(was, name) : field(now, name)])) as T;
}

/** What an answer changed goes back to how it was, unless something else was done with it since. `made`: the copy it gave a place. */
function undone(now: Snapshot, before: Snapshot, after: Snapshot, made?: Id): Partial<Snapshot> {
  /** `stay`: what is new stays. */
  const back = <T extends { id: Id }>(list: (from: Snapshot) => T[], stay = false): T[] => {
    if (list(now) === list(after) && !stay) return list(before);
    const [was, left, here] = [before, after, now].map((from) => new Map(list(from).map((x) => [x.id, x])));
    const kept = list(now).flatMap((x) => (left.get(x.id) !== was.get(x.id) && (x.id === made || textOf(x) === textOf(left.get(x.id))) ? (was.get(x.id) ?? (stay ? x : [])) : [x]));
    return [...kept, ...list(before).filter((x) => !left.has(x.id) && !here.has(x.id))];
  };
  const copies = back((s) => s.copies);
  const [had, work] = [before, now].map((from) => from.copies.find((c) => c.id === made)?.work);
  const holding = (id: Id | undefined, all: Book[]) => all.filter((c) => c.id !== made && (c.work === id || c.contents?.includes(id ?? ''))).length;
  /** Since then we have got that book all the same. */
  const isOurs = work !== had && holding(work, copies) > holding(work, before.copies);
  const works = back((s) => s.works, isOurs);
  const written = new Set(works.flatMap((w) => w.authors ?? []));
  const authors = back((s) => s.authors);
  const names = { copies, works, authors: [...authors, ...now.authors.filter((a) => written.has(a.id) && !authors.some((b) => b.id === a.id))] };
  if (isOurs) return names;
  // A series that got another volume since keeps that, but not the one that came with the answer.
  const listed = (from: Snapshot, id: Id) => new Set(from.series.find((s) => s.id === id)?.volumes.map((v) => `${v.number} ${v.title}`));
  const series = back((s) => s.series).map((s) => {
    const [was, left] = [before, after].map((from) => listed(from, s.id));
    const isMade = (v: Volume) => left.has(`${v.number} ${v.title}`) && !was.has(`${v.number} ${v.title}`) && !holding(heldIn(v), copies);
    return s.volumes.some(isMade) ? { ...s, volumes: s.volumes.filter((v) => !isMade(v)) } : s;
  });
  return { ...names, series, wishlist: back((s) => s.wishlist) };
}
