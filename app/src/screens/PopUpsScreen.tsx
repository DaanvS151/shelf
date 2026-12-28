/** Every book that opens as a pop-up book. */
import { useEffect, useMemo } from 'react';
import { Empty, Link, TopBar } from '../components/Bits';
import { BookCover } from '../components/Cover';
import type { Library } from '../data/library';
import { ahead } from '../lib/parts';
import { loadPopUp, usePopUps } from '../lib/popup';
import '../styles/tiles.css';

export default function PopUpsScreen({ library }: { library: Library }) {
  const some = usePopUps();
  const books = useMemo(() => {
    const all = library.owned.filter((b) => some?.has(b.work.id));
    const today = Math.floor(Date.now() / 864e5);
    const from = all.length ? (today * 17) % all.length : 0; // others are at the top tomorrow
    const turned = [...all.slice(from), ...all.slice(0, from)];
    return [...turned.filter((b) => b.front), ...turned.filter((b) => !b.front)];
  }, [library, some]);
  useEffect(() => void ahead(loadPopUp), []);
  return (
    <main>
      <TopBar title="Pop-up books" back="/" />
      <div className="page">
        <p>{books.length ? `${books.length} of your books open as a pop-up book: three scenes from the story, without spoilers. ` : ''}Tap a cover to open it.</p>
        {some && !books.length && (
          <Empty title="No pop-up books yet">
            <p>Open a book and tap “Open as a pop-up book”. It takes a minute the first time.</p>
          </Empty>
        )}
        <div className="coverwall">
          {books.map((book) => (
            <Link key={book.work.id} to={`/popup/${book.work.id}`} aria-label={book.work.title}>
              <BookCover book={book} width={104} />
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
