/** The library of the preview, and every change the server would make to it. Data is never edited in place. */
import { apply } from '../data/changes';
import { Library } from '../data/library';
import { heldIn, type Box, type Candidate, type Copy, type Id, type Item, type Op, type Snapshot, type Unit, type Where, type Work } from '../data/types';
import { bounds } from '../lib/geometry';
import { sameAuthors, sameBook, sameTitle, seriesKey } from './match';

export type Raw = Record<string, unknown>;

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
    const name = typeof s === 'string' ? text(s) : text((s as Raw).name);
    const position = typeof s === 'string' ? raw.volume : (s as Raw).position;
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

/** Items as the server lists them: shelf by shelf, in reading order. */
export const inOrder = (items: Item[]) => [...items].sort((a, b) => a.where.label.localeCompare(b.where.label) || (a.order ?? 0) - (b.order ?? 0));

const ordinal = (position?: string) => {
  const n = position ? parseFloat(position.replace(',', '.').replace(/^[^\d]*/, '')) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export class Shelf {
  private view?: Library;
  /** Taken out of the library since this page was opened, in case that was a mistake. */
  private readonly removed = new Map<Id, { copy: Copy; item?: Item }>();
  constructor(
    public data: Snapshot,
    private readonly changed: () => void = () => undefined,
  ) {}

  get library(): Library {
    return (this.view ??= new Library(this.data));
  }

  set(next: Partial<Snapshot>) {
    this.data = { ...this.data, ...next, revision: this.data.revision + 1, generated: new Date().toISOString() };
    this.view = undefined;
    this.changed();
  }

  // ------------------------------------------------------------------------------ changes

  op(op: Op): Record<string, unknown> {
    switch (op.kind) {
      case 'correct': {
        this.copy(op.copy);
        const work = this.save(found(op.book));
        this.set({ copies: this.data.copies.map((c) => (c.id === op.copy ? { ...c, work, sure: 1 } : c)) });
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
        this.removed.set(op.copy, { copy, item: this.library.placeOf(copy) });
        this.set(apply(this.data, op));
        this.tidy();
        return { ok: true };
      }
      case 'restore': {
        const gone = this.removed.get(op.copy);
        if (!gone) throw new Refusal("That book isn't in the library any more");
        this.removed.delete(op.copy);
        this.set({ copies: [...this.data.copies, gone.copy], items: gone.item ? inOrder([...this.data.items, gone.item]) : this.data.items });
        const work = this.library.works.get(gone.copy.work);
        if (work) this.join(work, { title: work.title, authors: this.namesOf(work), series: [] });
        return { ok: true };
      }
      case 'reading':
      case 'unwish':
      case 'rename_room':
      case 'rename_unit':
        this.set(apply(this.data, op));
        if (op.kind === 'rename_room' || op.kind === 'rename_unit') this.reword();
        return { ok: true };
      default:
        this.copy(op.copy);
        this.set(apply(this.data, op));
        this.tidy();
        return { ok: true };
    }
  }

  private copy(id: Id) {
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

  /** The work this book is, made if it is new. */
  save(book: Found): Id {
    const known = this.known(book);
    if (known) return known.id;
    const authors = [...this.data.authors];
    const ids = book.authors.map((name) => {
      const same = authors.find((a) => (sameAuthors([name], [a.name]) ?? 0) > 0.95);
      if (same) return same.id;
      const author = { id: crypto.randomUUID(), name };
      authors.push(author);
      return author.id;
    });
    const work: Work = { id: crypto.randomUUID(), title: book.title, subtitle: book.subtitle, authors: ids, year: book.year, about: book.about, aboutBy: book.about ? 'model' : undefined };
    this.set({ authors, works: [...this.data.works, work] });
    this.join(work, book);
    return work.id;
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
      series.push({ id: crypto.randomUUID(), name: ref.name, volumes: [{ title: work.title, position: ref.position, number: ordinal(ref.position), year: work.year, work: work.id }] });
    }
    this.set({ series });
  }

  private sharesAuthor = (works: Id[], work: Work) => works.some((id) => this.library.works.get(id)?.authors?.some((a) => work.authors?.includes(a)));

  addCopy(work: Id, extra: { language?: string; spine?: string } = {}): Id {
    const id = crypto.randomUUID();
    const title = this.library.works.get(work)?.title ?? '';
    this.set({
      copies: [...this.data.copies, { id, work, status: 'on_shelf', sure: 1, added: new Date().toISOString().slice(0, 10), ...extra }],
      wishlist: this.data.wishlist.filter((w) => w.work !== work && sameTitle(w.title, title) < 0.95), // a wish come true
    });
    const known = this.library.works.get(work);
    if (known) this.join(known, { title: known.title, authors: this.namesOf(known), series: [] });
    return id;
  }

  /** After a book has gone: a volume we no longer have is missing again. */
  private tidy() {
    const held = new Set(this.data.copies.flatMap((c) => [c.work, ...(c.contents ?? [])]));
    const series = this.data.series.map((s) =>
      s.volumes.some((v) => v.work && !held.has(v.work)) ? { ...s, volumes: s.volumes.map((v) => (v.work && !held.has(v.work) ? { ...v, work: undefined } : v)) } : s,
    );
    if (series.some((s, n) => s !== this.data.series[n])) this.set({ series });
  }

  // ------------------------------------------------------------------------------- shelves

  whereOf(shelfId: Id, spot = ''): Where {
    const place = this.library.shelves.get(shelfId);
    if (!place) throw new Refusal("That shelf doesn't exist");
    return { room: place.room.name, unit: place.unit.name, shelf: place.shelf.name, spot, label: place.shelf.label };
  }

  private reword() {
    this.set({ items: this.data.items.map((i) => ({ ...i, where: this.whereOf(i.shelf, i.where.spot) })) });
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
    if (item.copy) throw new Refusal('That book has already been identified');
    return item;
  }

  private settle(id: Id, change: Partial<Item>) {
    this.set({ items: this.data.items.map((i) => (i.id === id ? { ...i, question: undefined, ...change } : i)) });
  }

  accept(id: Id, raw?: Raw): { copy: Id; title: string } {
    const item = this.open(id);
    const chosen = raw ?? item.question?.candidate?.raw;
    if (!chosen) throw new Refusal('There is no suggestion to accept; search for the book');
    const work = this.save(found(chosen));
    const lost = this.data.copies.find((c) => c.work === work && !this.library.placeOf(c) && c.status !== 'lent' && c.status !== 'out');
    const copy = lost?.id ?? this.addCopy(work, { spine: item.image });
    if (lost) this.set({ copies: this.data.copies.map((c) => (c === lost ? { ...c, status: 'on_shelf', spine: item.image ?? c.spine } : c)) });
    this.settle(id, { copy, label: undefined, kind: 'book' });
    return { copy, title: this.library.works.get(work)!.title };
  }

  notABook = (id: Id, label?: string) => this.settle(this.open(id).id, { kind: 'prop', label: label || 'object' });
  skip = (id: Id) => this.settle(this.open(id).id, {});
  ask = (id: Id, question: Item['question']) => this.settle(this.open(id).id, { question });

  floorOf = (shelfId: Id) => bounds(this.library.shelves.get(shelfId)!.shelf.polygon);
}
