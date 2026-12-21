import { ChevronRight, Search, SearchX, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Highlight, EmptyState, LocationChip } from '../components/Bits';
import { CoverArt } from '../components/CoverArt';
import { normalizeTerm } from '../data/repository';
import { useLibrary } from '../data/store';
import type { Book, SearchHit } from '../data/types';
import { navigate, replaceQuery } from '../lib/router';

type FilterId = 'all' | 'A' | 'B' | 'af' | 'series';
const FILTERS: { id: FilterId; label: string; test: (b: Book) => boolean }[] = [
  { id: 'all', label: 'All books', test: () => true },
  { id: 'A', label: 'Bookcase A', test: (b) => b.placement.compartmentId.startsWith('A-') },
  { id: 'B', label: 'Bookcase B', test: (b) => b.placement.compartmentId.startsWith('B-') },
  { id: 'af', label: 'Afrikaans', test: (b) => b.language === 'af' },
  { id: 'series', label: 'In a series', test: (b) => !!b.series },
];

// Survives navigation so "back" from a book shows results instantly.
let lastSearch: { q: string; hits: SearchHit[] } = { q: '', hits: [] };
let lastFilter: FilterId = 'all';
let lastOpened = '';

const sortKey = (t: string) => normalizeTerm(t.replace(/^(the|a|an|die)\s+/i, ''));

export function SearchScreen({ initialQuery }: { initialQuery: string }) {
  const { repo, books, layout, openReviews } = useLibrary();
  const [q, setQ] = useState(initialQuery);
  const [hits, setHits] = useState<SearchHit[] | null>(() =>
    lastSearch.q === initialQuery.trim() && initialQuery.trim() ? lastSearch.hits : null,
  );
  const [filter, setFilter] = useState<FilterId>(lastFilter);
  const inputRef = useRef<HTMLInputElement>(null);
  const query = q.trim();

  useEffect(() => {
    replaceQuery(query ? `/?q=${encodeURIComponent(query)}` : '/');
    if (!query) {
      setHits(null);
      return;
    }
    let alive = true;
    repo.search(query).then((h) => {
      if (!alive) return;
      lastSearch = { q: query, hits: h };
      setHits(h);
    });
    return () => {
      alive = false;
    };
  }, [query, repo, books]);

  // "/" focuses search on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const browse = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0];
    return books.filter(f.test).sort((a, b) => sortKey(a.title).localeCompare(sortKey(b.title)));
  }, [books, filter]);

  const open = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    lastOpened = id;
    const cover = e.currentTarget.querySelector<HTMLElement>('.cover');
    if (cover) cover.style.viewTransitionName = `cover-${id}`;
    inputRef.current?.blur();
    navigate(`/book/${id}`);
  };

  const scanned = layout.compartments.length;

  return (
    <div className="page">
      <header className="search-head">
        <p className="eyebrow">Shelf · home library</p>
        <h1 className="display">Find a book</h1>
        <p className="page-sub">
          {books.length} books catalogued · {layout.bookcases.length} bookcases · {scanned} compartments photographed
        </p>
      </header>

      <div className="searchbar" role="search">
        <label className="searchbar__field">
          <Search className="searchbar__icon" size={20} aria-hidden="true" />
          <span className="sr-only">Search the library</span>
          <input
            ref={inputRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Title, author or series…"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          {q && (
            <button
              type="button"
              className="searchbar__clear"
              onClick={() => {
                setQ('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
            >
              <X size={19} />
            </button>
          )}
        </label>
      </div>

      {!query && (
        <>
          {openReviews.length > 0 && (
            <a
              href="/review"
              className="review-banner"
              onClick={(e) => {
                e.preventDefault();
                navigate('/review', { direction: 'tab' });
              }}
            >
              <span className="review-banner__icon">
                <Sparkles size={22} />
              </span>
              <span>
                <span className="review-banner__title">
                  {openReviews.length} {openReviews.length === 1 ? 'spine needs' : 'spines need'} you
                </span>
                <span className="review-banner__text" style={{ display: 'block' }}>
                  The agent couldn't settle these from the last scan of Bookcase A.
                </span>
              </span>
              <ChevronRight className="review-banner__chev" size={22} />
            </a>
          )}

          <div className="chip-row" role="toolbar" aria-label="Filter">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                className="chip"
                aria-pressed={filter === f.id}
                onClick={() => {
                  lastFilter = f.id;
                  setFilter(f.id);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="section-head">
            <h2 className="section-title">{FILTERS.find((f) => f.id === filter)?.label}</h2>
            <span className="section-note">{browse.length} · A–Z</span>
          </div>
          <BookList books={browse.map((book) => ({ book, terms: [] }))} onOpen={open} />
        </>
      )}

      {query && hits && (
        <>
          <div className="section-head">
            <h2 className="section-title">{hits.length === 0 ? 'No matches' : hits.length === 1 ? '1 book' : `${hits.length} books`}</h2>
            <span className="section-note">typo-tolerant</span>
          </div>
          {hits.length > 0 ? (
            <BookList books={hits} onOpen={open} />
          ) : (
            <EmptyState icon={<SearchX size={24} />} title={`Nothing for “${query}”`}>
              Try an author, a series, or part of a title. Afrikaans titles work too.
            </EmptyState>
          )}
        </>
      )}
    </div>
  );
}

function BookList({
  books,
  onOpen,
}: {
  books: { book: Book; terms: string[] }[];
  onOpen: (e: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  return (
    <ul className="book-list">
      {books.map(({ book, terms }) => (
        <li key={book.id}>
          <a href={`/book/${book.id}`} className="book-row" onClick={(e) => onOpen(e, book.id)}>
            <CoverArt
              title={book.title}
              authors={book.authors}
              cover={book.cover}
              size="sm"
              style={lastOpened === book.id ? { viewTransitionName: `cover-${book.id}` } : undefined}
            />
            <div className="book-row__body">
              <div className="book-row__title">
                <Highlight text={book.title} terms={terms} normalize={normalizeTerm} />
              </div>
              <div className="book-row__meta">
                <Highlight text={book.authors.join(', ')} terms={terms} normalize={normalizeTerm} />
                {book.year ? ` · ${book.year}` : ''}
                {book.language === 'af' && <span className="lang-tag">AF</span>}
              </div>
              {book.series && (
                <div className="book-row__series">
                  <Highlight text={book.series.name} terms={terms} normalize={normalizeTerm} />
                  {book.series.number ? ` · #${book.series.number}` : ''}
                </div>
              )}
            </div>
            <LocationChip id={book.placement.compartmentId} />
          </a>
        </li>
      ))}
    </ul>
  );
}
