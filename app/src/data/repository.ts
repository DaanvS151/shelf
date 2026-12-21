/**
 * Data access boundary.
 *
 * Screens never import fixtures directly — they talk to a LibraryRepository.
 * Today that is the in-memory FixtureRepository; later it can be swapped for
 * an HTTP client against the home-server API, or an on-device SQLite store
 * that syncs with it, without touching the UI.
 */
import MiniSearch from 'minisearch';
import * as fx from './fixtures';
import type {
  Book,
  Candidate,
  HouseLayout,
  LibraryStats,
  Resolution,
  ReviewItem,
  SearchHit,
  Series,
} from './types';

export interface LibraryRepository {
  getLayout(): Promise<HouseLayout>;
  listBooks(): Promise<Book[]>;
  getBook(id: string): Promise<Book | undefined>;
  /** Typo-tolerant search over title, author and series. */
  search(query: string, opts?: { limit?: number }): Promise<SearchHit[]>;
  listSeries(): Promise<Series[]>;
  /** All items of the current review queue, in queue order (resolved ones included). */
  getReviewQueue(): Promise<ReviewItem[]>;
  resolveReviewItem(id: string, resolution: Resolution): Promise<ReviewItem>;
  /** Put a resolved item back in the queue (undo). */
  reopenReviewItem(id: string): Promise<ReviewItem>;
  /** Look a title up in an open catalogue (Open Library / Wikidata later). */
  searchCatalog(query: string): Promise<Candidate[]>;
  getStats(): Promise<LibraryStats>;
  /** Notifies when books or the queue change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Prototype only: restore the original fixture state. */
  reset(): Promise<void>;
}

// ---------------------------------------------------------------------------

const STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'die', 'en', 'n', 'van', 'in', 'to']);

/** lower-case, strip accents (Zafón → zafon, Stanišić → stanisic) */
export function normalizeTerm(term: string): string {
  return term.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function processTerm(term: string): string | null {
  const t = normalizeTerm(term).replace(/['’]s$/, '').replace(/['’]/g, '');
  return t.length === 0 || STOPWORDS.has(t) ? null : t;
}

interface IndexDoc {
  id: string;
  title: string;
  subtitle: string;
  authors: string;
  series: string;
  subjects: string;
}

const toDoc = (b: Book): IndexDoc => ({
  id: b.id,
  title: b.title,
  subtitle: b.subtitle ?? '',
  authors: b.authors.join(' '),
  series: b.series?.name ?? '',
  subjects: b.subjects.join(' '),
});

const SEARCH_OPTIONS = {
  boost: { title: 3, authors: 2, series: 1.5, subtitle: 1, subjects: 0.4 },
  // the term being typed is matched as a prefix ("pratch" → Pratchett)
  prefix: (_t: string, i: number, terms: string[]) => i === terms.length - 1,
  // one typo per ~4 letters, none for very short words
  fuzzy: (t: string) => (t.length > 3 ? 0.25 : false),
};

function newIndex() {
  return new MiniSearch<IndexDoc>({
    fields: ['title', 'subtitle', 'authors', 'series', 'subjects'],
    processTerm,
    searchOptions: SEARCH_OPTIONS,
  });
}

const STORAGE_KEY = 'shelf.prototype.v1';

interface Persisted {
  queue: Pick<ReviewItem, 'id' | 'status' | 'resolvedAt' | 'bookId'>[];
  order: Record<string, number>;
  added: Book[];
}

const clone = <T,>(v: T): T => structuredClone(v);

export class FixtureRepository implements LibraryRepository {
  private books: Book[] = [];
  private queue: ReviewItem[] = [];
  private order: Record<string, number> = {};
  private index = newIndex();
  private catalogIndex = new MiniSearch<Candidate & { authorText: string }>({
    fields: ['title', 'authorText'],
    storeFields: ['id'],
    processTerm,
    searchOptions: { ...SEARCH_OPTIONS, boost: { title: 2, authorText: 1 } },
  });
  private catalogById = new Map<string, Candidate>();
  private listeners = new Set<() => void>();

  constructor(private readonly persist = true) {
    this.load();
    // The "open catalogue" is the stand-in list plus every candidate the agent proposed.
    const seen = new Set<string>();
    for (const cnd of [...fx.reviewQueue.flatMap((r) => r.candidates), ...fx.catalogue]) {
      const key = normalizeTerm(`${cnd.title}|${cnd.authors.join(',')}`);
      if (cnd.kind !== 'book' || seen.has(key)) continue;
      seen.add(key);
      this.catalogById.set(cnd.id, cnd);
      this.catalogIndex.add({ ...cnd, authorText: cnd.authors.join(' ') });
    }
  }

  // -- state ---------------------------------------------------------------

  private load() {
    this.books = clone(fx.books);
    this.queue = clone(fx.reviewQueue);
    this.order = Object.fromEntries(this.queue.map((r, i) => [r.id, i]));
    const saved = this.persist ? readStorage() : null;
    if (saved) {
      for (const s of saved.queue) {
        const item = this.queue.find((q) => q.id === s.id);
        if (item) Object.assign(item, s);
      }
      Object.assign(this.order, saved.order);
      this.books.push(...saved.added);
    }
    this.index = newIndex();
    this.index.addAll(this.books.map(toDoc));
  }

  private save() {
    if (!this.persist) return;
    const data: Persisted = {
      queue: this.queue.map(({ id, status, resolvedAt, bookId }) => ({ id, status, resolvedAt, bookId })),
      order: this.order,
      added: this.books.filter((b) => b.source === 'review'),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* storage full or unavailable: the prototype keeps working in memory */
    }
  }

  private emit() {
    this.save();
    for (const l of this.listeners) l();
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async reset() {
    if (this.persist) localStorage.removeItem(STORAGE_KEY);
    this.load();
    this.emit();
  }

  // -- reads ---------------------------------------------------------------

  async getLayout() {
    return clone(fx.layout);
  }

  async listBooks() {
    return clone(this.books);
  }

  async getBook(id: string) {
    const b = this.books.find((x) => x.id === id);
    return b && clone(b);
  }

  async listSeries() {
    return clone(fx.series);
  }

  async search(query: string, opts: { limit?: number } = {}): Promise<SearchHit[]> {
    const q = query.trim();
    if (!q) return [];
    // Precise first (every word must match), forgiving fallback (any word).
    let results = this.index.search(q, { combineWith: 'AND' });
    if (results.length === 0) results = this.index.search(q, { combineWith: 'OR' });
    const byId = new Map(this.books.map((b) => [b.id, b]));
    return results.slice(0, opts.limit ?? 50).flatMap((r) => {
      const book = byId.get(String(r.id));
      return book ? [{ book: clone(book), score: r.score, terms: r.terms }] : [];
    });
  }

  async getReviewQueue() {
    return clone([...this.queue].sort((a, b) => this.order[a.id] - this.order[b.id]));
  }

  async searchCatalog(query: string): Promise<Candidate[]> {
    const q = query.trim();
    if (!q) return [];
    return this.catalogIndex
      .search(q)
      .slice(0, 8)
      .flatMap((r) => {
        const cnd = this.catalogById.get(String(r.id));
        return cnd ? [clone(cnd)] : [];
      });
  }

  async getStats(): Promise<LibraryStats> {
    const byLanguage = { en: 0, af: 0 };
    const byBookcase: Record<string, number> = {};
    for (const b of this.books) {
      byLanguage[b.language]++;
      const bc = b.placement.compartmentId.split('-')[0];
      byBookcase[bc] = (byBookcase[bc] ?? 0) + 1;
    }
    return {
      books: this.books.length,
      bookcases: fx.layout.bookcases.length,
      compartmentsScanned: fx.layout.compartments.length,
      compartmentsTotal: 54, // rough count from the overview photos (A ≈ 38, B ≈ 16)
      byLanguage,
      byBookcase,
      seriesTracked: fx.series.length,
      reviewOpen: this.queue.filter((r) => r.status === 'pending' || r.status === 'skipped').length,
    };
  }

  // -- writes --------------------------------------------------------------

  async resolveReviewItem(id: string, resolution: Resolution): Promise<ReviewItem> {
    const item = this.mustGet(id);
    this.removeBookFor(item);
    const now = new Date().toISOString();

    switch (resolution.kind) {
      case 'skip':
        item.status = 'skipped';
        this.order[id] = Math.max(...Object.values(this.order)) + 1; // back of the line
        break;
      case 'not_a_book':
        item.status = 'not_a_book';
        item.resolvedAt = now;
        break;
      case 'confirm':
      case 'pick': {
        const cnd =
          resolution.kind === 'pick'
            ? resolution.candidate
            : item.candidates.find((x) => x.id === resolution.candidateId);
        if (!cnd) throw new Error(`Unknown candidate for ${id}`);
        if (cnd.kind === 'not_a_book') {
          item.status = 'not_a_book';
        } else {
          const book = bookFromCandidate(item, cnd, now);
          this.books.push(book);
          this.index.add(toDoc(book));
          item.status = 'confirmed';
          item.bookId = book.id;
        }
        item.resolvedAt = now;
        break;
      }
    }
    this.emit();
    return clone(item);
  }

  async reopenReviewItem(id: string): Promise<ReviewItem> {
    const item = this.mustGet(id);
    this.removeBookFor(item);
    item.status = 'pending';
    item.resolvedAt = undefined;
    this.emit();
    return clone(item);
  }

  private mustGet(id: string) {
    const item = this.queue.find((q) => q.id === id);
    if (!item) throw new Error(`No review item ${id}`);
    return item;
  }

  private removeBookFor(item: ReviewItem) {
    if (!item.bookId) return;
    const i = this.books.findIndex((b) => b.id === item.bookId);
    if (i >= 0) {
      this.index.discard(item.bookId);
      this.books.splice(i, 1);
    }
    item.bookId = undefined;
  }
}

function bookFromCandidate(item: ReviewItem, cnd: Candidate, now: string): Book {
  return {
    id: `rv-${item.id.replace(/^r-/, '')}`,
    title: cnd.title,
    authors: cnd.authors,
    series: cnd.series,
    year: cnd.year,
    publisher: cnd.publisher,
    edition: cnd.editionNote,
    format: cnd.format ?? 'Hardback',
    language: cnd.language ?? 'en',
    synopsis: cnd.synopsis,
    subjects: [],
    cover: cnd.cover,
    placement: { ...item.placement, photoId: item.photoId, box: item.box },
    addedAt: now,
    source: 'review',
  };
}

function readStorage(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Persisted) : null;
  } catch {
    return null;
  }
}
