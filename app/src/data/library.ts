/** The whole library in memory, indexed for instant lookups and search. */
import MiniSearch from 'minisearch';
import { heldIn } from './types';
import type { Author, Compartment, Copy, Id, Item, Reading, Room, Series, Snapshot, Unit, Volume, Wish, Work } from './types';

export interface Book {
  work: Work;
  authors: Author[];
  byline: string;
  copies: Copy[];
  /** Where the copies stand, in the same order as `copies` (undefined when not on a shelf). */
  places: (Item | undefined)[];
}

export type Hit =
  | { kind: 'book'; book: Book }
  /** Part of a series we collect, but not on the shelves. */
  | { kind: 'missing'; series: Series; volume: Volume }
  | { kind: 'wish'; wish: Wish }
  /** Something on a shelf that has not been identified. */
  | { kind: 'unknown'; item: Item };

interface Doc {
  id: string;
  title: string;
  subtitle: string;
  authors: string;
  series: string;
  subjects: string;
  spine: string;
}

export interface Place {
  shelf: Compartment;
  unit: Unit;
  room: Room;
}

const byId = <T extends { id: Id }>(list: T[]) => new Map(list.map((x) => [x.id, x]));

/** Lower case, no accents, no punctuation: "Fiela se Kind", "’n vurk" and "L'Étranger" all match. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’`´]/g, '')
    .toLowerCase();

const words = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export class Library {
  readonly rooms: Map<Id, Room>;
  readonly units: Map<Id, Unit>;
  readonly works: Map<Id, Work>;
  readonly authors: Map<Id, Author>;
  readonly copies: Map<Id, Copy>;
  readonly items: Map<Id, Item>;
  readonly series: Map<Id, Series>;
  readonly shelves = new Map<Id, Place>();
  private readonly copiesOf = new Map<Id, Copy[]>();
  private readonly itemOf = new Map<Id, Item>();
  private readonly onShelf = new Map<Id, Item[]>();
  private readonly seriesOf = new Map<Id, Series[]>();
  private readonly worksBy = new Map<Id, Work[]>();
  private readonly books = new Map<Id, Book>();
  private index?: MiniSearch<Doc>;

  constructor(readonly data: Snapshot) {
    this.rooms = byId(data.rooms);
    this.units = byId(data.units);
    this.works = byId(data.works);
    this.authors = byId(data.authors);
    this.copies = byId(data.copies);
    this.items = byId(data.items);
    this.series = byId(data.series);
    for (const unit of data.units) {
      for (const shelf of unit.compartments) {
        this.shelves.set(shelf.id, { shelf, unit, room: this.rooms.get(unit.room)! });
      }
    }
    for (const copy of data.copies) {
      for (const work of new Set([copy.work, ...(copy.contents ?? [])])) push(this.copiesOf, work, copy);
    }
    for (const item of data.items) {
      if (item.copy) this.itemOf.set(item.copy, item);
      push(this.onShelf, item.shelf, item);
    }
    for (const series of data.series) {
      for (const work of new Set(series.volumes.flatMap((v) => heldIn(v) ?? []))) push(this.seriesOf, work, series);
    }
    for (const work of data.works) {
      if (!this.copiesOf.has(work.id)) continue;
      for (const author of work.authors ?? []) push(this.worksBy, author, work);
    }
  }

  // ------------------------------------------------------------------ lookups

  book(workId: Id): Book | undefined {
    const known = this.books.get(workId);
    if (known) return known;
    const work = this.works.get(workId);
    if (!work) return undefined;
    const authors = (work.authors ?? []).flatMap((id) => this.authors.get(id) ?? []);
    const copies = this.copiesOf.get(workId) ?? [];
    const book: Book = {
      work,
      authors,
      byline: names(authors.map((a) => a.name)),
      copies,
      places: copies.map((c) => this.itemOf.get(c.id)),
    };
    this.books.set(workId, book);
    return book;
  }

  /** Every book we have, by title. */
  get owned(): Book[] {
    return [...this.copiesOf.keys()]
      .flatMap((id) => this.book(id) ?? [])
      .sort((a, b) => sortable(a.work.title).localeCompare(sortable(b.work.title)));
  }

  placeOf(copy: Copy): Item | undefined {
    return this.itemOf.get(copy.id);
  }

  itemsOn(shelf: Id): Item[] {
    return this.onShelf.get(shelf) ?? [];
  }

  bookOf(item: Item): Book | undefined {
    const copy = item.copy && this.copies.get(item.copy);
    return copy ? this.book(copy.work) : undefined;
  }

  titleOf(item: Item): string {
    return this.bookOf(item)?.work.title ?? item.label ?? (item.kind === 'prop' ? 'Ornament' : 'Not read yet');
  }

  seriesWith(workId: Id): Series[] {
    return this.seriesOf.get(workId) ?? [];
  }

  booksBy(authorId: Id): Book[] {
    return (this.worksBy.get(authorId) ?? []).flatMap((w) => this.book(w.id) ?? []);
  }

  reading(workId: Id, user = this.data.me): Reading | undefined {
    return this.data.states.find((s) => s.work === workId && s.user === user);
  }

  // ------------------------------------------------------------- what needs doing

  /** Books the checker has a question about, in walking order. */
  get questions(): Item[] {
    return this.data.items.filter((i) => i.question);
  }

  /** Books nobody could read from the photo so far. */
  get unread(): Item[] {
    return this.data.items.filter((i) => i.kind === 'book' && !i.copy && !i.question);
  }

  get lent(): { copy: Copy; book: Book }[] {
    return this.data.copies
      .filter((c) => c.status === 'lent')
      .flatMap((copy) => {
        const book = this.book(copy.work);
        return book ? [{ copy, book }] : [];
      });
  }

  /** Series we have part of, the nearly complete ones first. */
  get gaps(): { series: Series; have: number; missing: Volume[] }[] {
    return this.data.series
      .map((series) => {
        const main = series.volumes.filter((v) => !v.extra);
        const missing = main.filter((v) => !heldIn(v));
        return { series, have: main.length - missing.length, missing };
      })
      .filter((s) => s.have > 0 && s.missing.length > 0)
      .sort((a, b) => score(b) - score(a));
  }

  // ------------------------------------------------------------------- search

  search(query: string, limit = 60): Hit[] {
    const text = query.trim();
    if (!text) return [];
    this.index ??= this.buildIndex();
    const terms = words(text);
    return this.index
      .search(text, {
        // The last word may be half typed; earlier ones only forgive a typo.
        prefix: (_term, i) => i === terms.length - 1,
        fuzzy: (term) => (term.length > 4 ? 0.2 : false),
        combineWith: 'AND',
        boost: { title: 4, authors: 3, series: 2, subtitle: 1, spine: 0.6, subjects: 0.5 },
        boostDocument: (id) => ({ b: 1, w: 0.7, s: 0.5, i: 0.4 })[String(id)[0]] ?? 1,
      })
      .slice(0, limit)
      .flatMap((r) => this.hit(String(r.id)) ?? []);
  }

  private hit(key: string): Hit | undefined {
    const [kind, id, n] = key.split(':');
    if (kind === 'b') {
      const book = this.book(id);
      return book && { kind: 'book', book };
    }
    if (kind === 's') {
      const series = this.series.get(id);
      return series && { kind: 'missing', series, volume: series.volumes[Number(n)] };
    }
    if (kind === 'w') {
      const wish = this.data.wishlist.find((w) => w.id === id);
      return wish && { kind: 'wish', wish };
    }
    const item = this.items.get(id);
    return item && { kind: 'unknown', item };
  }

  private buildIndex(): MiniSearch<Doc> {
    const index = new MiniSearch<Doc>({
      fields: ['title', 'subtitle', 'authors', 'series', 'subjects', 'spine'],
      tokenize: words,
      processTerm: (term) => term,
    });
    const blank = { subtitle: '', authors: '', series: '', subjects: '', spine: '' };
    const docs: Doc[] = [];
    for (const id of this.copiesOf.keys()) {
      const book = this.book(id);
      if (!book) continue;
      docs.push({
        id: `b:${id}`,
        title: book.work.title,
        subtitle: book.work.subtitle ?? '',
        authors: book.authors.map((a) => a.name).join(' '),
        series: this.seriesWith(id).map((s) => s.name).join(' '),
        subjects: (book.work.subjects ?? []).join(' '),
        spine: book.copies.map((c) => `${c.text ?? ''} ${c.publisher ?? ''} ${c.set ?? ''}`).join(' '),
      });
    }
    for (const series of this.data.series) {
      series.volumes.forEach((volume, n) => {
        if (!heldIn(volume)) docs.push({ ...blank, id: `s:${series.id}:${n}`, title: volume.title, series: series.name });
      });
    }
    for (const wish of this.data.wishlist) {
      docs.push({ ...blank, id: `w:${wish.id}`, title: wish.title, authors: (wish.authors ?? []).join(' ') });
    }
    for (const item of this.data.items) {
      if (!item.copy && item.label) docs.push({ ...blank, id: `i:${item.id}`, title: item.label });
    }
    index.addAll(docs);
    return index;
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const score = (s: { have: number; missing: Volume[] }) => s.have / (s.have + s.missing.length) + Math.min(s.have, 5) / 10;

/** "The Hobbit" sorts under H, "Die Uile" under U. */
export const sortable = (title: string) => fold(title).replace(/^(the|a|an|die|het|de|n) /, '');

export function names(list: string[]): string {
  if (list.length <= 2) return list.join(' & ');
  return `${list[0]} and ${list.length - 1} others`;
}
