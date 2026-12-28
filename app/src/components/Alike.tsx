/** More like this, on the page of a book: other books on these shelves for whoever liked this one. */
import { useEffect, useRef, useState } from 'react';
import type { Book, Library } from '../data/library';
import type { Id } from '../data/types';
import { alike, prepareAlike } from '../lib/alike';
import { useSideways } from '../lib/hooks';
import { Link, Section, statusLine } from './Bits';
import { BookCover } from './Cover';
import '../styles/alike.css';

/** What was found before, by book. Coming back, the page has to be as long as it was straight away. */
const found = new Map<Id, { library: Library; row: { id: Id; why?: string }[] }>();

export function Alike({ library, book }: { library: Library; book: Book }) {
  const id = book.work.id;
  const box = useRef<HTMLDivElement>(null);
  const [, show] = useState(0);
  const known = found.get(id);

  useEffect(() => {
    if (found.get(id)?.library === library) return;
    let gone = false;
    void prepareAlike(library).then(() => {
      if (gone) return;
      found.set(id, { library, row: alike(library, book).map(({ book: { work }, why }) => ({ id: work.id, why })) });
      show((n) => n + 1);
    });
    return () => void (gone = true);
  }, [library, book, id]);

  const row = (known?.row ?? []).flatMap(({ id: other, why }) => {
    const like = library.book(other);
    return like ? [{ like, why }] : [];
  });
  const scrolled = useSideways(`alike-${id}`, box, row.length > 0);
  if (!row.length) return null;
  return (
    <Section title="More like this">
      <div className="covers alike" ref={box} onScroll={scrolled}>
        {row.map(({ like, why }) => {
          // Only when no copy is at home.
          const lines = like.copies.map(statusLine);
          const away = lines.every(Boolean) ? lines[0] : undefined;
          return (
            <Link key={like.work.id} to={`/book/${like.work.id}`} className="alike__book" aria-label={[like.work.title, like.byline, why, away].filter(Boolean).join(', ')}>
              <BookCover book={like} width={96} />
              {why && <span className="alike__why">{why}</span>}
              {away && <span className="alike__away">{away}</span>}
            </Link>
          );
        })}
      </div>
    </Section>
  );
}
