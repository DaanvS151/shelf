/** Which book to look for with the camera: the first step of "Find a book on the shelf" (screens/FindScreen.tsx is the second). */
import { Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Empty, Link, PlaceLine } from '../components/Bits';
import { BookCover } from '../components/Cover';
import { ScanSwitch } from '../components/ScanSwitch';
import type { Book, Library } from '../data/library';
import type { Copy, Item } from '../data/types';
import { note } from '../lib/router';
import { lastBooks } from '../lib/subject';
import '../styles/tiles.css';

/** What the camera can point out: a copy that stands on a shelf, and where. */
function standing(library: Library, book: Book): { copy: Copy; item: Item } | undefined {
  for (const copy of book.copies) {
    const item = copy.status === 'on_shelf' || copy.status === 'missing' ? library.placeOf(copy) : undefined;
    if (item?.box) return { copy, item };
  }
  return undefined;
}

const MOST = 30;

export default function FindBookScreen({ library }: { library: Library }) {
  const [text, setText] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const wanted = useDeferredValue(text.trim());
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => note(text.trim() ? `/find?q=${encodeURIComponent(text.trim())}` : '/find'), [text]);
  useEffect(() => {
    const timer = setTimeout(() => library.prepare(), 300);
    return () => clearTimeout(timer);
  }, [library]);
  const rows = useMemo(() => {
    const books = wanted
      ? library.find(wanted, MOST).hits.flatMap((hit) => (hit.kind === 'book' ? hit.book : []))
      : [...new Set([...lastBooks(library), ...library.wanted, ...library.owned.filter((b) => b.front)])].slice(0, 40);
    const all = books.flatMap((book) => {
      const there = standing(library, book);
      return there || wanted ? [{ book, there }] : [];
    });
    return wanted ? all : all.slice(0, 6);
  }, [library, wanted]);
  return (
    <main>
      <header className="wall wall--plain">
        <div className="page page--head">
          <ScanSwitch now="/find" questions={library.questions.length} />
          <h1>Find a book</h1>
          <p>Choose a book. Then point the camera at your bookcase, and the book lights up.</p>
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              field.current?.blur();
            }}
          >
            <Search aria-hidden />
            <input ref={field} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Which book?" aria-label="Which book are you looking for?" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} />
            {text && (
              <button type="button" aria-label="Clear" onClick={() => (setText(''), field.current?.focus())}>
                <X />
              </button>
            )}
          </form>
        </div>
      </header>
      <div className="page">
        {rows.length > 0 ? (
          <section aria-label={wanted ? 'Found' : 'For example'}>
            {!wanted && <h2 className="seek__head">For example</h2>}
            <ul>
              {rows.map(({ book, there }) => (
                <li key={book.work.id}>
                  <Link to={there ? `/lens?find=${book.work.id}&copy=${there.copy.id}` : `/book/${book.work.id}`} className="bookrow">
                    <BookCover book={book} width={46} copy={there?.copy.id} />
                    <span className="bookrow__text">
                      <b>{book.work.title}</b>
                      <span>{book.byline}</span>
                      {there ? <PlaceLine item={there.item} /> : <span className="is-away">Not on a shelf now</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Empty title={wanted ? `You have no book called “${wanted}”` : 'No books yet'}>
            <p>{wanted ? 'Try one word of the title, or the name of the author.' : 'Scan a shelf first. Then I can point out the books on it.'}</p>
          </Empty>
        )}
      </div>
    </main>
  );
}
