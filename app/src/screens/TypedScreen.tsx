/**
 * "Do I have it?" without the camera: a title, a writer or the number under the barcode. What is in the
 * library is there with every letter, also without a connection. Only a book that isn't is looked up.
 */
import { Camera, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { api, Offline, type Verdict } from '../api';
import { BookRow, GhostRow, Link, PlaceLine, TopBar } from '../components/Bits';
import { SeriesFound } from '../components/Lacking';
import { Seen } from '../components/Seen';
import { Spine } from '../components/Spine';
import { sortable, type Hit, type Library } from '../data/library';
import type { Candidate, Id, Item } from '../data/types';
import { whenBack } from '../lib/again';
import { sizeOf } from '../lib/geometry';
import { checkCandidate } from '../lib/have';
import { note as writeDown } from '../lib/diary';
import { useSlow } from '../lib/hooks';
import { looking, useLookWaits } from '../lib/looking';
import { loadLooks, useLooks } from '../lib/looks';
import { go, note, type Route } from '../lib/router';
import { plural, publisherOf, theSeries, tidied, volumeNumber } from '../lib/text';
import { halfNumber, meant, typed } from '../lib/typing';
import { renew } from '../lib/verdict';
import '../styles/shop.css';

/** How long somebody has stopped typing before a book is looked up. In the preview it's Claude who looks, which takes longer. */
const PAUSE = import.meta.env.MODE === 'demo' ? 1200 : 600;
const FEW = 5; // of the books that were looked up; the right one is among the first
const CLOSE = 3; // of what only comes close
const MANY = 8; // of our own, before the rest is folded away

interface Looked {
  text: string;
  books?: Candidate[];
  trouble?: string;
  offline?: boolean;
  /** The answer to which try, and how many of them in a row found no connection. */
  tries: number;
  failed: number;
}
/** Whoever comes back from a book finds what was looked up as it was. */
let last: Looked | undefined;
const REST = 2500; // ms without typing: this is the book they meant
/** The one that went into the history last. */
let kept = '';

export default function TypedScreen({ library, route }: { library: Library; route: Route }) {
  const { looks } = useLooks();
  /** The photo that couldn't be sent when they came here to type. */
  const photoRead = useLookWaits();
  const [text, setText] = useState(route.query.get('q') ?? '');
  const wanted = useDeferredValue(text.trim());
  const field = useRef<HTMLInputElement>(null);
  const [looked, setLooked] = useState(last);
  /** What somebody asked to have looked up, though there are books of ours like it. */
  const [asked, setAsked] = useState(last?.text);
  const [tries, setTries] = useState(last?.tries ?? 0);
  const [bought, setBought] = useState<string[]>([]);
  const [all, setAll] = useState('');
  /** The number of a barcode nobody knew. It goes along with the book that is chosen here. */
  const { loose } = looking;

  useEffect(() => note(text.trim() ? `/lens/type?q=${encodeURIComponent(text.trim())}` : '/lens/type'), [text]);
  useEffect(() => {
    if (!text) field.current?.focus();
    void loadLooks();
    const timer = setTimeout(() => library.prepare(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const own = useMemo(() => typed(wanted, library, looks), [wanted, library, looks]);
  const { isbn, sure } = own;
  const half = halfNumber(wanted);
  const mine = own.books;
  /** Something here goes by what was typed. */
  const here = mine.length > 0 || own.spines.length > 0 || Boolean(own.series);
  const near = here ? [] : own.near.slice(0, CLOSE);
  const known = looked?.text === wanted ? looked : undefined;
  // One or two letters are looked up only when somebody asks for it: there are books called "It" and "Emma".
  const enough = !half && (wanted.length > 2 || (Boolean(wanted) && asked === wanted));
  const wants = enough && !sure && (asked === wanted || Boolean(isbn) || !here);
  const busy = wants && !known;
  const slow = useSlow(12, wanted);
  const once = () => setTries((n) => n + 1);
  const again = () => {
    setLooked((last = undefined));
    once();
  };
  // By itself when the connection is back. Until there is an answer what stands here stays.
  useEffect(() => (known?.offline ? whenBack(once, known.failed - 1) : undefined), [known]);
  useEffect(() => {
    if (!wants || known?.tries === tries) return;
    let current = true; // an answer that comes after the next letter is about something else
    const done = (answer: Pick<Looked, 'books' | 'trouble' | 'offline'>) => {
      if (current) setLooked((last = { text: wanted, tries, failed: answer.offline ? (known?.failed ?? 0) + 1 : 0, ...answer }));
    };
    const timer = setTimeout(
      () =>
        void api.catalogue(isbn ? { isbn } : { title: wanted }).then(
          (books) => {
            if (isbn && !books.length) writeDown('barcode', { what: 'typed', why: 'nothing found' });
            done({ books });
          },
          (error: Error) => done({ trouble: error.message, offline: error instanceof Offline || !navigator.onLine }),
        ),
      asked === wanted || known ? 0 : PAUSE,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants, wanted, isbn, asked, tries]);

  const number = isbn ?? loose;
  const found = useMemo(() => (known?.books ?? []).slice(0, FEW).map((c) => checkCandidate(c, library, number)), [known, library, number]);
  const isOurs = (v: Verdict) => v.verdict === 'have' || v.verdict === 'inside';
  // One of ours that is called something else in the catalogue is there already.
  const theirs = found.filter((v) => !mine.some((b) => (b.work && b.work === v.work) || (sortable(b.title) === sortable(v.title) && isOurs(b) === isOurs(v))));
  /** Nobody could say which book it is, but the title they typed can be kept all the same. */
  const plain = useMemo<Verdict>(() => {
    const title = tidied(wanted);
    return checkCandidate({ title, authors: [], raw: { source: 'manual', title, authors: [] } }, library, loose);
  }, [wanted, library, loose]);
  /** The very book they typed goes into the history: once they have stopped typing, or when they go to it. */
  const one = own.exact ? mine[0] : known?.books && (meant(wanted, known.books) ?? (isbn ? known.books[0] : undefined));
  const typedBook = one && ('verdict' in one ? one : checkCandidate(one, library, isbn));
  const keeping = useRef<() => void>(undefined);
  useEffect(() => {
    if (!typedBook) return;
    const keep = () => {
      clearTimeout(timer);
      keeping.current = undefined;
      const key = `${isbn ?? ''} ${typedBook.title}`;
      if (key === kept) return;
      kept = key;
      void api.keepLook(typedBook, isbn).catch(() => (kept = '')); // it is only the history
    };
    const timer = setTimeout(keep, REST);
    keeping.current = keep;
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, typedBook?.title]);
  useEffect(() => () => keeping.current?.(), []);
  const none = Boolean(known) && !known?.trouble && !theirs.length;
  const nothing = Boolean(known) && !theirs.length && !here;

  const card = (v: Verdict, big: boolean) => (
    <li key={`${v.title}${v.authors[0]}${v.year}`}>
      <Seen
        verdict={renew(v, library)}
        library={library}
        big={big}
        added={bought.includes(v.title)}
        onBought={() => {
          setBought((b) => [...b, v.title]);
          return (became) => void (became || setBought((b) => b.filter((t) => t !== v.title)));
        }}
      />
    </li>
  );
  const only = mine.length + theirs.length + own.spines.length === 1;
  const alone = only && (!mine.length || own.exact);
  const shown = all === wanted ? mine : mine.slice(0, MANY);
  // The book that is called what they typed comes before the series of that name.
  const series = own.series && <SeriesFound key={own.series.id} library={library} series={own.series} />;
  const [unread, named] = [library.unread.length, library.owned.length];
  return (
    <main>
      <TopBar title="Do I have it?" back="/lens" />
      <div className="page typein">
        <form
          className="search search--plain"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            field.current?.blur();
            if (!halfNumber(text.trim())) setAsked(text.trim() || undefined);
            if (known?.trouble) again();
          }}
        >
          <Search aria-hidden />
          <input
            ref={field}
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Title, writer or ISBN"
            aria-label="Title, writer or ISBN"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {text && (
            <button type="button" aria-label="Clear" onClick={() => (setText(''), field.current?.focus())}>
              <X />
            </button>
          )}
        </form>
        {photoRead && (
          <Link to="/lens" className="button">
            Your photo has been read: look at it
          </Link>
        )}
        {loose && !isbn && <p className="hint">ISBN {loose} goes with the book, if you add it.</p>}

        {!own.exact && series}
        {(shown.length > 0 || own.spines.length > 0) && (
          <ul className={`verdicts verdicts--inhand${alone ? ' is-one' : ''}`} aria-label="From your library">
            {shown.map((v, n) => {
              // Only the book that was typed gets a "You have it". Of anything else the title has to be read first.
              const book = !(own.exact && !n) && isOurs(v) && v.work ? library.book(v.work) : undefined;
              return book ? (
                <li key={book.work.id}>
                  <BookRow book={book} />
                </li>
              ) : (
                card(v, alone)
              );
            })}
            {own.spines.slice(0, 3).map((item) => (
              <SpineRow key={item.id} item={item} library={library} />
            ))}
          </ul>
        )}
        {own.exact && series}
        {shown.length < mine.length && (
          <button type="button" className="textlink" onClick={() => setAll(wanted)}>
            Show all {mine.length}
          </button>
        )}

        {enough && !here && !near.length && theirs.length !== 1 && (
          <p>
            Not among your {plural(named, 'book')} that {named === 1 ? 'has' : 'have'} a name.
            {unread > 0 && ` ${unread} of your books ${unread === 1 ? 'isn’t' : 'aren’t'} recognised yet, so it may be ${unread === 1 ? 'that one' : 'one of those'}.`}
          </p>
        )}
        {Boolean(wanted) && !enough && !half && !here && !near.length && <p>You have nothing by that name. Type a little more of it.</p>}
        {near.length > 0 && (
          <section>
            <h2 className="results__perhaps">Did you mean</h2>
            {near.map((hit) => (
              <Near key={hit.kind === 'book' ? hit.book.work.id : hit.kind === 'missing' ? hit.volume.title : hit.kind === 'wish' ? hit.wish.id : hit.item.id} hit={hit} />
            ))}
          </section>
        )}
        {theirs.length > 0 && (
          <>
            {(here || theirs.length > 1) && <h2 className="results__perhaps">{here ? 'Other books it can be' : 'Which one is it?'}</h2>}
            <ul className={`verdicts verdicts--inhand${only ? ' is-one' : ''}`} aria-label="From the catalogue">
              {theirs.map((v) => card(v, only))}
            </ul>
          </>
        )}

        {half && !here && <p>{half === 'short' ? 'An ISBN has 10 or 13 digits. This one isn’t complete yet.' : 'That ISBN isn’t right. Check the digits.'}</p>}
        {busy && (
          <p className="looking" role="status">
            {slow ? 'Still looking it up. This takes longer than usual.' : 'Looking it up…'}
          </p>
        )}
        {known?.trouble && (
          <>
            <p>{known.offline ? 'No connection, so I can’t look up which book this is.' : known.trouble}</p>
            <button type="button" className="button button--soft" onClick={again}>
              Try again
            </button>
          </>
        )}
        {none && here && <p role="status">I found no other book by that name. Type more of the title, or add the writer.</p>}
        {nothing && !known?.trouble && (
          <p>{isbn ? `I couldn’t find which book this number is of${publisherOf(isbn) ? `. It is a number from ${publisherOf(isbn)}` : ''}.` : 'I found no book by that name either.'}</p>
        )}
        {nothing && isbn && (
          <p className="buttons">
            <button type="button" className="button" onClick={() => (looking.unknown(isbn), go('/lens'))}>
              <Camera aria-hidden /> Photograph the front
            </button>
          </p>
        )}
        {(nothing || (none && asked === wanted && !isOurs(plain))) && !isbn && (
          <ul className="verdicts verdicts--inhand" aria-label="As you typed it">
            {card(plain, false)}
          </ul>
        )}
        {enough && !sure && !wants && (
          <button type="button" className="button button--soft" onClick={() => setAsked(wanted)}>
            It’s another book: look it up
          </button>
        )}
        {!wanted && (
          <p>
            <Link to="/lens" className="textlink" replace>
              Use the camera
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}

/** Something that is called nearly like what was typed. Whether it is here stands small, or it reads as an answer. */
function Near({ hit }: { hit: Hit }) {
  if (hit.kind === 'book') return <BookRow book={hit.book} why={hit.why} />;
  if (hit.kind === 'missing') {
    const { series, volume } = hit;
    return <GhostRow title={volume.title} line={`Not here, ${volume.number !== undefined ? `number ${volumeNumber(volume.number)}` : 'part'} of ${theSeries(series.name)}`} onClick={() => go(`/series/${series.id}`, { level: `[data-volume=${JSON.stringify(volume.title)}]` })} />;
  }
  return hit.kind === 'wish' ? <GhostRow title={hit.wish.title} line="On the wish list" onClick={() => go('/wishes')} /> : null;
}

/** A spine at home that nobody has recognised yet, with these words on it. */
function SpineRow({ item, library }: { item: Item & { id: Id }; library: Library }) {
  const title = library.titleOf(item);
  return (
    <li>
      <Link to={`/item/${item.id}`} className="bookrow">
        <span className="bookrow__spine">
          <Spine item={item} title={title} scale={Math.min(68 / sizeOf(item)[1], 46 / sizeOf(item)[0])} />
        </span>
        <span className="bookrow__text">
          <b>{title}</b>
          <span>You probably have it, but this one isn’t checked yet</span>
          <PlaceLine item={item} />
        </span>
      </Link>
    </li>
  );
}
