/**
 * The library of the preview, and every change the server would make to it. Data is never edited in place.
 * What is kept comes from `data`: the items of `library` are as they are shown, narrowed to their artwork.
 */
import { apply, now } from '../data/changes';
import { Library } from '../data/library';
import { heldIn, type Box, type Candidate, type Copy as Book, type Id, type Item, type Op, type Series, type Snapshot, type Unit, type Volume, type Where, type Wish, type Work } from '../data/types';
import { bounds } from '../lib/geometry';
import { NAMELESS, renamed } from '../twin/decor/kinds';
import { sameAuthors, sameBook, sameTitle, seriesKey } from './match';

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
  return {
    title: text(raw.title) ?? 'Untitled',
    subtitle: text(raw.subtitle),
    authors: list(raw.authors).flatMap((a) => text(a) ?? []),
    year: Number.isFinite(year) && year ? Math.round(year) : undefined,
    series,
    language: text(raw.language),
    isbn: text(list(raw.isbn13 ?? raw.isbn)[0]),
    about: text(raw.description ?? raw.about),
    work: text(raw.work_id),
  };
}

export const candidate = (book: Found): Candidate => ({ title: book.title, authors: book.authors, year: book.year, raw: { ...book } });

export class Refusal extends Error {}

/**
 * A copy that a scan or an answer missed remembers where it stood. One that came with the answer about
 * a thing on a shelf knows which thing, how it was before when we had it already, and the wishes it granted.
 */
export type Copy = Book & { stood?: Item; answer?: { item: Id; was?: Pick<Book, 'status' | 'spine'>; wishes?: Wish[] } };

export const missed = (copy: Copy, stood?: Item): Copy => ({ ...copy, status: 'missing', stood: stood && { ...stood, question: undefined } });

/** A spine that was said to be no book, and how it was before. */
export type Thing = Item & { was?: Pick<Item, 'label' | 'question' | 'copy'> };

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
  /** How a book was before it was removed or moved, as long as that was the last thing done to it. */
  private readonly before = new Map<Id, { copy: Copy; item?: Item; series: Series[] }>();
  /** The change being made. Another tab may be making it too, and then what is new has the same name in both. */
  private making?: { op: Id; names: Set<Id> };
  /** The library around the last answer about an unnamed spine. */
  private readonly answers = new Map<Id, { before: Snapshot; after: Snapshot }>();
  /** The items as they came along with the preview. */
  private readonly home: ReadonlyMap<Id, Item>;
  constructor(
    public data: Snapshot,
    private readonly changed: () => void = () => undefined,
  ) {
    this.home = new Map(data.items.map((i) => [i.id, i]));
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
    if ('copy' in op && op.kind !== 'restore') this.before.delete(op.copy);
    switch (op.kind) {
      case 'correct': {
        this.copy(op.copy);
        const book = found(op.book);
        const work = this.save(book);
        if (!book.work) this.respell(work, book);
        // What was known about the printing was about the wrong book.
        const other = { isbn: undefined, publisher: undefined, contents: undefined, set: undefined, volume: undefined, art: undefined, front: undefined, match: undefined, language: text(op.book.language) };
        this.set({ copies: this.data.copies.map((c) => (c.id === op.copy ? { ...c, ...(c.work !== work && other), work, sure: 1 } : c)), wishlist: this.wishesWithout(work) });
        this.tidy();
        return { ok: true, copy: op.copy, work };
      }
      case 'add_book': {
        const work = this.save(found(op.book));
        const copy = this.addCopy(work, { language: text(op.book.language) });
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
        this.before.set(op.copy, { copy, item: this.data.items.find((i) => i.copy === op.copy), series: this.data.series });
        this.set(apply(this.data, op));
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
          if (!gone) return { ok: true }; // something else was done with it since
          this.set({
            copies: this.data.copies.map((c) => (c === here ? { ...c, status: gone.copy.status, loan: gone.copy.loan } : c)),
            items: inOrder([...this.data.items.filter((i) => i.copy !== op.copy), ...(gone.item && this.library.shelves.has(gone.item.shelf) ? [gone.item] : [])]),
          });
          return { ok: true };
        }
        if (!gone) throw new Refusal("That book isn't in the library any more");
        const held = new Set([gone.copy.work, ...(gone.copy.contents ?? [])]);
        const before = new Map(gone.series.map((s) => [s.id, s.volumes.filter((v) => held.has(heldIn(v) ?? ''))]));
        this.set({
          copies: [...this.data.copies, gone.copy],
          items: gone.item ? inOrder([...this.data.items, gone.item]) : this.data.items,
          series: this.data.series.map((s) => ({ ...s, volumes: s.volumes.map((v) => (heldIn(v) ? v : (before.get(s.id)?.find((b) => b.title === v.title) ?? v))) })),
        });
        return { ok: true };
      }
      case 'reading':
      case 'unwish':
      case 'rename_room':
      case 'rename_unit':
      case 'name_item':
        this.set(apply(this.data, op));
        if (op.kind === 'rename_room' || op.kind === 'rename_unit') this.reword();
        return { ok: true };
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

  // -------------------------------------------------------------------------------- books

  /** The work this book is, if the library knows it. */
  known(book: Found): Work | undefined {
    if (book.work && this.library.works.has(book.work)) return this.library.works.get(book.work);
    let best: Work | undefined;
    let score = 0.86;
    for (const work of this.data.works) {
      const s = sameBook(book, work.title, this.namesOf(work), work.subtitle);
      if (s >= score) [best, score] = [work, s];
    }
    return best;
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
    const series = this.data.series.map((s) => {
      const ref = book.series.find((r) => seriesKey(r.name) === seriesKey(s.name));
      const number = ordinal(ref?.position);
      const at = s.volumes.findIndex((v) => (number !== undefined && v.number === number && !v.extra) || (sameTitle(work.title, v.title) > 0.92 && (ref || this.sharesAuthor(s.volumes.flatMap((x) => heldIn(x) ?? []), work))));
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

  addCopy(work: Id, extra: { language?: string; spine?: string; text?: string } = {}): Id {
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
      items: this.data.items.map((i) => (shelves.has(i.shelf) && i.box ? { ...i, box: i.box.map((v) => v * k) as Box } : i)),
    });
  }

  // ------------------------------------------------------------------------ unnamed spines

  private open(id: Id): Item {
    const item = this.library.items.get(id);
    if (!item) throw new Refusal('That item is no longer there; a newer scan replaced it');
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
    if (!item) throw new Refusal('That item is no longer there; a newer scan replaced it');
    const last = this.answers.get(id);
    this.answers.delete(id);
    const before: Thing | undefined = last?.before.items.find((i) => i.id === id) ?? (item.kind === 'prop' ? { ...item, is: undefined, label: undefined, ...item.was, was: undefined, kind: 'book' } : undefined);
    if (!before) return;
    if (last) this.set(undone(this.data, last.before, last.after, item.copy !== before.copy ? item.copy : undefined));
    else if (before.copy) this.set({ copies: this.data.copies.map((c) => (c.id === before.copy ? { ...c, status: 'on_shelf' } : c)) });
    const { kind, copy, label, is, question, was } = before;
    this.set({ items: this.data.items.map((i) => (i.id === id ? { ...i, kind, copy, label, is, question, was } : i)) });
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
    const chosen = raw ?? item.question?.candidate?.raw;
    if (!chosen) throw new Refusal('There is no suggestion to accept; search for the book');
    const work = this.save(found(chosen));
    if (item.copy && this.library.copies.get(item.copy)?.work === work) {
      this.settle(id, {}); // it is still the same book
      return { copy: item.copy, title: this.library.works.get(work)!.title };
    }
    const lost = this.data.copies.find((c) => c.work === work && !this.library.placeOf(c) && c.status !== 'lent' && c.status !== 'out');
    const { wishlist } = this.data;
    const copy = lost?.id ?? this.addCopy(work, { spine: item.image });
    const answer = lost ? { item: id, was: { status: lost.status, spine: lost.spine } } : { item: id, wishes: wishlist.filter((w) => !this.data.wishlist.includes(w)) };
    this.set({ copies: this.data.copies.map((c) => (c.id === copy ? { ...c, ...(lost && { status: 'on_shelf', spine: item.image ?? c.spine }), answer } : c)) });
    this.settle(id, { copy, label: undefined, is: undefined, was: undefined, kind: 'book' });
    return { copy, title: this.library.works.get(work)!.title };
  }

  /** It is an ornament, called this. Without a name it keeps what was read on it. */
  notABook(id: Id, name?: string) {
    const item = this.open(id);
    if (item.kind === 'prop') return this.settle(id, name ? renamed(item, name) : {});
    const { label, question, copy } = item;
    this.answer(id, () => this.settle(id, { kind: 'prop', copy: undefined, label: name || label, is: name || NAMELESS, was: { label, question, copy } }));
  }
  skip = (id: Id) => this.answer(id, () => this.settle(this.open(id).id, {}));
  ask = (id: Id, question: Item['question']) => this.settle(this.open(id).id, { question });

  floorOf = (shelfId: Id) => bounds(this.library.shelves.get(shelfId)!.shelf.polygon);
}

/** What an answer changed goes back to how it was, unless something else was done with it since. `made`: the copy it gave a place. */
function undone(now: Snapshot, before: Snapshot, after: Snapshot, made?: Id): Partial<Snapshot> {
  const back = <T extends { id: Id }>(list: (from: Snapshot) => T[]): T[] => {
    if (list(now) === list(after)) return list(before);
    const [was, left, here] = [before, after, now].map((from) => new Map(list(from).map((x) => [x.id, x])));
    const kept = list(now).flatMap((x) => (left.get(x.id) !== was.get(x.id) && (x.id === made || textOf(x) === textOf(left.get(x.id))) ? (was.get(x.id) ?? []) : [x]));
    return [...kept, ...list(before).filter((x) => !left.has(x.id) && !here.has(x.id))];
  };
  const copies = back((s) => s.copies);
  const work = now.copies.find((c) => c.id === made)?.work;
  if (copies.some((c) => c.work === work || c.contents?.includes(work ?? ''))) return { copies }; // we have it all the same
  const works = back((s) => s.works);
  const written = new Set(works.flatMap((w) => w.authors ?? []));
  const authors = back((s) => s.authors);
  return { copies, works, authors: [...authors, ...now.authors.filter((a) => written.has(a.id) && !authors.some((b) => b.id === a.id))], series: back((s) => s.series), wishlist: back((s) => s.wishlist) };
}
