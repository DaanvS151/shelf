/** The genres in this house, each with a few of its covers; and all the books of one genre. */
import { Dices } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Empty, Link, TopBar } from '../components/Bits';
import { BookCover } from '../components/Cover';
import { RoomTop } from '../components/RoomTop';
import { Spine } from '../components/Spine';
import type { Book, Library } from '../data/library';
import type { Item } from '../data/types';
import { aheadOf, doorAt, getReady, hasRoom, loadRoom, noRoom, whileSeen } from '../genre/rooms';
import { sizeOf } from '../lib/geometry';
import { tick } from '../lib/hooks';
import { KINDS, kindsOf, type Kind } from '../lib/kinds';
import { cameBack, useRoute } from '../lib/router';
import { plural } from '../lib/text';
import { BookLists } from './BrowseScreens';
import '../styles/tiles.css';
import '../styles/genres.css';

// ------------------------------------------------------------------------------ all genres

const FEW = 3; // books: with fewer it isn't a section yet
const FRONTS = 3; // covers on a card

export interface Genre {
  kind: Kind;
  books: Book[];
}

/** The genres with books. In a house with few books one book is enough. */
export function genresOf(library: Library): Genre[] {
  const all = KINDS.map((kind) => ({ kind, books: library.owned.filter((b) => kindsOf(b).includes(kind.key)) })).filter((g) => g.books.length);
  const some = all.filter((g) => g.books.length >= FEW);
  return some.length >= 4 ? some : all;
}

/** Which covers stand on which card. A cover is on one card only, and a genre with few covers chooses first. */
export function frontsOf(genres: Genre[]): Map<string, Book[]> {
  const taken = new Set<string>();
  const fronts = new Map<string, Book[]>();
  const withCover = genres.map(({ kind, books }) => ({
    key: kind.key,
    // First what is this genre and little else, and of those what most people know.
    books: books.filter((b) => b.front).sort((a, b) => kindsOf(a).length - kindsOf(b).length || (b.work.known ?? 0) - (a.work.known ?? 0)),
  }));
  for (const { key, books } of withCover.sort((a, b) => a.books.length - b.books.length)) {
    const chosen: Book[] = [];
    const writer = (b: Book) => b.authors[0]?.id;
    const take = (from: Book[]) => {
      for (const book of from) {
        if (chosen.length === FRONTS) return;
        if (taken.has(book.front!)) continue;
        taken.add(book.front!);
        chosen.push(book);
      }
    };
    const seen = new Set<string | undefined>();
    take(books.filter((b) => !taken.has(b.front!) && (!writer(b) || (!seen.has(writer(b)) && seen.add(writer(b)))))); // three writers rather than one
    take(books);
    fronts.set(key, chosen);
  }
  return fronts;
}

const TALL = 64; // px, the highest spine

const spineOf = (book: Book) => book.places.find((i) => i && (i.art?.spine ?? i.image));

/** Real spines, for a card with too few covers. */
function spinesOf({ books }: Genre, but: Book[], most: number): { item: Item; title: string }[] {
  return books
    .filter((b) => !but.includes(b))
    .flatMap((b) => {
      const item = spineOf(b);
      return item ? [{ item, title: b.work.title }] : [];
    })
    .slice(0, most);
}

function Card({ genre, fronts }: { genre: Genre; fronts: Book[] }) {
  const { kind, books } = genre;
  const short = FRONTS - fronts.length;
  const spines = short ? spinesOf(genre, fronts, short * 5) : [];
  return (
    <Link to={`/genre/${kind.key}`} className="genre">
      <b>{kind.name}</b>
      <span>{plural(books.length, 'book')}</span>
      <span className={`genre__books${short ? ' genre__books--row' : ''}`} aria-hidden>
        {fronts.map((book) => (
          <BookCover key={book.work.id} book={book} width={short && spines.length ? 52 : 64} />
        ))}
        {spines.map(({ item, title }) => (
          <Spine key={item.id} item={item} title={title} scale={Math.min(0.32, TALL / sizeOf(item)[1])} />
        ))}
        {!fronts.length && !spines.length && books.slice(0, FRONTS).map((book) => <BookCover key={book.work.id} book={book} width={64} />)}
      </span>
    </Link>
  );
}

/** A genre with a room of its own: you see where you will be. */
function Door({ genre: { kind, books } }: { genre: Genre }) {
  return (
    <Link to={`/genre/${kind.key}`} className="genre-door" style={doorAt(kind.key)} still onPointerDown={() => aheadOf(kind.key)}>
      <b>{kind.name}</b>
      <span>{plural(books.length, 'book')}</span>
    </Link>
  );
}

function Overview({ library }: { library: Library }) {
  const genres = useMemo(() => genresOf(library), [library]);
  const [rooms, others] = useMemo(() => [genres.filter((g) => hasRoom(g.kind.key)), genres.filter((g) => !hasRoom(g.kind.key))], [genres]);
  const fronts = useMemo(() => frontsOf(others), [others]);
  useEffect(() => getReady(library), [library]);
  return (
    <BookLists library={library} title={genres.length ? plural(genres.length, 'genre') : 'Genres'} now="genres">
      {rooms.length > 0 && (
        <div className="genre-doors">
          {rooms.map((genre) => (
            <Door key={genre.kind.key} genre={genre} />
          ))}
        </div>
      )}
      <div className="genres">
        {others.map((genre) => (
          <Card key={genre.kind.key} genre={genre} fronts={fronts.get(genre.kind.key) ?? []} />
        ))}
      </div>
      {!genres.length && (
        <Empty title={library.owned.length ? 'No genres yet' : 'No books yet'}>
          <p>{library.owned.length ? 'I don’t know yet what kind of books these are.' : 'Scan a shelf first. Then you can see your books by genre here.'}</p>
        </Empty>
      )}
    </BookLists>
  );
}

// ------------------------------------------------------------------------------- one genre

type Filter = 'unread' | 'short' | 'old' | 'new';

const SHORT = 200; // pages
/** The last year in it: "24 Aug 1936". */
const diedIn = (died = '') => (/bc/i.test(died) ? 0 : Number(/\d{3,4}(?=\D*$)/.exec(died)?.[0] ?? NaN));
/** Also when we only know the year of a later printing: whoever died before 1950 wrote it before. */
const isOld = ({ work, authors }: Book) => (work.year ?? Infinity) < 1950 || authors.some((a) => diedIn(a.died) < 1950);

const FILTERS: [Filter, label: string, (book: Book) => boolean][] = [
  ['unread', 'Not read yet', (b) => b.mine?.status !== 'read'],
  ['short', 'Short books', ({ work: { pages } }) => Boolean(pages && pages <= SHORT)],
  ['old', 'Before 1950', isOld],
  ['new', 'Since 2000', (b) => (b.work.year ?? 0) >= 2000 && !isOld(b)],
];

/** The filters that leave something out and keep a few. */
export const filtersFor = (books: Book[]): Filter[] =>
  FILTERS.filter(([, , is]) => {
    const n = books.filter(is).length;
    return n >= FEW && n < books.length;
  }).map(([key]) => key);

export const filtered = (books: Book[], on: Filter[]): Book[] => books.filter((b) => FILTERS.every(([key, , is]) => !on.includes(key) || is(b)));

/** What was chosen in each genre, for whoever comes back from a book. */
const chosen = new Map<string, Filter[]>();

const AWAY = { lent: 'Lent out', out: 'Off the shelf', missing: 'Not seen lately' } as Record<string, string>;
/** Where it is when no copy of it is on its shelf. */
const awayOf = ({ copies }: Book) => (copies.every((c) => AWAY[c.status]) ? AWAY[copies[0]?.status] : undefined);

const WIDE = 104; // px
const HIGH = WIDE * 1.5;

/** A cover on the wall. Without a picture of it the real spine stands beside the title. */
function Front({ book }: { book: Book }) {
  const item = book.front ? undefined : spineOf(book);
  if (!item) return <BookCover book={book} width={WIDE} />;
  const [thick, tall] = sizeOf(item);
  const scale = HIGH / tall;
  const wide = Math.min(thick * scale, 34); // a very thick one is cut off at the sides, or there is no room for the title
  return (
    <span className="genre-one__bound">
      <Spine item={item} title={book.work.title} scale={scale} style={{ width: wide }} />
      <BookCover book={book} width={WIDE - wide} />
    </span>
  );
}

/** Genres that had no room the last time because something was slow or dropped: whoever comes back there finds the covers again. */
const instead = new Set<string>();

/** The books of a genre in a room of their own, or all of them in a wall of covers: that has its own address, so that back leads to the room. */
function OneGenre({ library, kind }: { library: Library; kind: Kind }) {
  const wall = useRoute().query.has('all');
  const [none, setNone] = useState(() => !hasRoom(kind.key) || (cameBack() && instead.has(kind.key)));
  const [Room, setRoom] = useState<Awaited<ReturnType<typeof loadRoom>>['default']>();
  const books = useMemo(() => {
    const all = library.owned.filter((b) => kindsOf(b).includes(kind.key));
    return [...all.filter((b) => b.front), ...all.filter((b) => !b.front)];
  }, [library, kind]);
  const covers = wall || none || !books.length;
  const fail = (never = false) => {
    if (never) noRoom(kind.key);
    instead.add(kind.key);
    setNone(true);
  };
  // Not `lazy`: without a connection that gives an error for the whole screen, and the covers need none of this.
  useLayoutEffect(() => {
    if (covers) return;
    instead.delete(kind.key);
    let gone = false;
    const came = whileSeen(fail);
    void loadRoom().then(
      (it) => (came(), gone || setRoom(() => it.default)),
      () => gone || fail(),
    );
    return () => ((gone = true), came());
  }, [covers]); // eslint-disable-line react-hooks/exhaustive-deps
  if (covers) return <Wall kind={kind} books={books} back={wall && !none ? `/genre/${kind.key}` : '/genres'} />;
  if (Room) return <Room library={library} of={kind} books={books} onFail={fail} />;
  return (
    <main className="genreroom">
      <RoomTop name={kind.name} line={plural(books.length, 'book')} />
      <span className="unseen" role="status">
        The room is opening.
      </span>
    </main>
  );
}

function Wall({ kind, books, back }: { kind: Kind; books: Book[]; back: string }) {
  const useful = useMemo(() => filtersFor(books), [books]);
  const [on, setOn] = useState<Filter[]>(() => (cameBack() ? (chosen.get(kind.key) ?? []) : []));
  const now = on.filter((key) => useful.includes(key));
  const shown = filtered(books, now);
  const turn = (to: Filter[]) => {
    tick();
    if (to.at(-1) === 'old') to = to.filter((key) => key !== 'new'); // never both
    if (to.at(-1) === 'new') to = to.filter((key) => key !== 'old');
    chosen.set(kind.key, to);
    setOn(to);
  };
  return (
    <main>
      <TopBar title={kind.name} back={back} under={books.length > 0 && <p role="status">{now.length ? `${shown.length} of ${plural(books.length, 'book')}` : plural(books.length, 'book')}</p>} />
      <div className="page">
        {books.length ? (
          <div className="genre-one">
            {books.length > 1 && (
              <Link to={`/surprise?kind=${kind.key}`} className="button">
                <Dices aria-hidden /> Pick one for me
              </Link>
            )}
            {useful.length > 0 && (
              <div className="chips" role="group" aria-label="Show only">
                {FILTERS.filter(([key]) => useful.includes(key)).map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={now.includes(key)} onClick={() => turn(now.includes(key) ? now.filter((k) => k !== key) : [...now, key])}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {shown.length ? (
              <div className="coverwall">
                {shown.map((book) => {
                  const away = awayOf(book);
                  return (
                    <Link key={book.work.id} to={`/book/${book.work.id}`} className="genre-one__book" aria-label={[book.work.title, book.byline, away].filter(Boolean).join(', ')}>
                      <Front book={book} />
                      {away && <small>{away}</small>}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Empty title="No books like that here">
                <div className="buttons">
                  <button type="button" className="button button--soft" onClick={() => turn([])}>
                    Show all {books.length}
                  </button>
                </div>
              </Empty>
            )}
          </div>
        ) : (
          <Empty title="No books here yet">
            <p>You have no {kind.say} on your shelves.</p>
            <div className="buttons">
              <Link to="/genres" replace className="button button--soft">
                See all genres
              </Link>
            </div>
          </Empty>
        )}
      </div>
    </main>
  );
}

export default function GenresScreen({ library, genre }: { library: Library; genre?: string }) {
  if (genre === undefined) return <Overview library={library} />;
  const kind = KINDS.find((k) => k.key === genre);
  if (kind) return <OneGenre library={library} kind={kind} />;
  return (
    <main>
      <TopBar title="Genres" back="/genres" />
      <Empty title="I don’t know this genre">
        <p>The link may be old. All your genres are in one list.</p>
        <div className="buttons">
          <Link to="/genres" replace className="button button--soft">
            See all genres
          </Link>
        </div>
      </Empty>
    </main>
  );
}
