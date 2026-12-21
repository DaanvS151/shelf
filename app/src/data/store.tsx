/**
 * Client-side snapshot of the library for synchronous reads in render.
 *
 * The repository is async (it will become a network / SQLite client); this
 * provider loads a snapshot up front and refreshes it whenever the repository
 * reports a change, so screens render without loading flashes.
 */
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LibraryRepository } from './repository';
import type { Book, HouseLayout, ReviewItem, Series } from './types';

export interface LibrarySnapshot {
  layout: HouseLayout;
  books: Book[];
  series: Series[];
  queue: ReviewItem[];
}

interface LibraryContextValue extends LibrarySnapshot {
  repo: LibraryRepository;
  booksById: Map<string, Book>;
  seriesById: Map<string, Series>;
  /** pending + skipped items, in queue order */
  openReviews: ReviewItem[];
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

async function loadSnapshot(repo: LibraryRepository): Promise<LibrarySnapshot> {
  const [layout, books, series, queue] = await Promise.all([
    repo.getLayout(),
    repo.listBooks(),
    repo.listSeries(),
    repo.getReviewQueue(),
  ]);
  return { layout, books, series, queue };
}

export function LibraryProvider({
  repo,
  children,
  fallback = null,
}: {
  repo: LibraryRepository;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const [snap, setSnap] = useState<LibrarySnapshot | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () =>
      loadSnapshot(repo).then((s) => {
        if (alive) setSnap(s);
      });
    refresh();
    const unsubscribe = repo.subscribe(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [repo]);

  const value = useMemo<LibraryContextValue | null>(() => {
    if (!snap) return null;
    return {
      ...snap,
      repo,
      booksById: new Map(snap.books.map((b) => [b.id, b])),
      seriesById: new Map(snap.series.map((s) => [s.id, s])),
      openReviews: snap.queue.filter((r) => r.status === 'pending' || r.status === 'skipped'),
    };
  }, [snap, repo]);

  if (!value) return <>{fallback}</>;
  return <LibraryContext value={value}>{children}</LibraryContext>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = use(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside <LibraryProvider>');
  return ctx;
}
