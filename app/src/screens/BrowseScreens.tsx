/** The lists: all books, series, authors, bookcases, single shelves, and what is lent out. */
import { BookOpen, Box as Cube, Camera, Check, ChevronLeft, ChevronRight, ImageUp, PenLine, Pencil, Plus, Ruler, ScanSearch, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react';
import { api } from '../api';
import { About } from '../components/About';
import { AskRow } from '../components/AskRow';
import { OtherLists } from '../components/MyLists';
import { AddBook } from '../components/AddBook';
import { AsideRow } from '../components/AsideRow';
import { BookRow, Empty, GhostRow, Link, pageOf, Section, statusLine, TopBar, VolumeShelf } from '../components/Bits';
import { BookRows, jumpTo } from '../components/BookRows';
import { BookCover, Cover } from '../components/Cover';
import { Guess } from '../components/Guess';
import { isThere, Neighbours, standsAt } from '../components/Neighbours';
import { WishHeart } from '../components/Lacking';
import { PlaceLink } from '../components/PlaceLink';
import { PlacePhoto } from '../components/PlacePhoto';
import { BookPicker, UnitDrawing } from '../components/Pickers';
import { Sheet } from '../components/Sheet';
import { ShelfCamera } from '../components/ShelfCamera';
import { inSight, ShelfRow } from '../components/ShelfRow';
import { toast } from '../components/Toasts';
import { UnitPhoto } from '../components/UnitPhoto';
import { isAsked, sortable, sortBy, surnameFirst, type Book, type Library } from '../data/library';
import { now } from '../data/changes';
import { change, refresh, sync } from '../data/store';
import { heldIn, runOf } from '../data/types';
import type { Candidate, Copy, Id, Item, Reading, Removed, Series, Unit, Volume } from '../data/types';
import { along } from '../lib/along';
import { bounds } from '../lib/geometry';
import { renamed } from '../twin/decor/kinds';
import { centimetres, LIKE_THIS } from '../lib/measure';
import { tick, useLoad, useSideways, useSize } from '../lib/hooks';
import { inItsYear, lastFirst, LONG_AGO } from '../lib/reading';
import { address, cameBack, go, goBack, note } from '../lib/router';
import { couldBe } from '../lib/same';
import { capital, plural, shelfFirst, surnameIn, volumeNumber, when, yearIn } from '../lib/text';
import { countLine, signOf, stockLine } from '../lib/stock';
import { wished } from '../lib/wishes';
import { guessOf } from '../lib/round';
import { howMany, volumeOf, writtenBy } from '../lib/written';
import { BookScreen } from './BookScreen';

const PREVIEW = import.meta.env.MODE === 'demo';

// ------------------------------------------------------------------------------ all books

type Order = 'title' | 'author' | 'new';
type Mine = 'want' | 'reading' | 'read' | 'abandoned' | 'not_for_me' | 'rated' | 'notes';

type List = Order | 'series' | 'genres';

const LISTS: [List, string][] = [
  ['title', 'Titles'],
  ['author', 'Authors'],
  ['genres', 'Genres'],
  ['series', 'Series'],
  ['new', 'Newest'],
];
/** Ways to see only what somebody did with their books, and what that is called with a number before it. */
const MINE: [Mine, label: string, counted: string, (reading: Reading) => boolean][] = [
  ['want', 'Want to read', 'to read', (r) => r.status === 'want'],
  ['reading', 'Reading', 'being read', (r) => r.status === 'reading'],
  ['read', 'Read', 'read', (r) => r.status === 'read'],
  ['abandoned', 'Gave up', 'given up', (r) => r.status === 'abandoned'],
  ['not_for_me', 'Not for me', 'not for you', (r) => r.status === 'not_for_me'],
  ['rated', 'With stars', 'with stars', (r) => Boolean(r.rating)],
  ['notes', 'With notes', 'with notes', (r) => Boolean(r.notes)],
];

const letterOf = (text: string) => {
  const first = text.charAt(0).toUpperCase();
  return /\p{L}/u.test(first) ? first : '0–9';
};
const surname = (b: Book) => (b.authors[0] ? surnameFirst(b.authors[0].name) : '');

/** Things in their order, under the head each of them comes with. */
function under<T>(list: readonly T[], headOf: (x: T) => string): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const head = headOf(x);
    if (out.has(head)) out.get(head)!.push(x);
    else out.set(head, [x]);
  }
  return [...out];
}

/** The first thing somebody looks for among their books, also when nothing is in it yet. */
const ALWAYS = new Set<Mine>(['want', 'reading', 'read']);

/** The books in the order somebody chose, under the letter or the day they come with. */
function grouped(books: readonly Book[], order: Order, only?: Mine): [string, Book[]][] {
  if (order === 'new' && only === 'read') {
    const read = (b: Book) => b.mine?.finished ?? '';
    return under([...books].sort((a, b) => lastFirst(read(a), read(b))), (b) => (read(b) === LONG_AGO ? 'Long ago' : read(b).slice(0, 4) || 'No date'));
  }
  if (order === 'title') return under(books, (b) => letterOf(sortable(b.work.title)));
  if (order === 'author') return under(sortBy(books, (b) => surname(b) || '\uffff'), (b) => (surname(b) ? letterOf(surname(b)) : NAMELESS));
  const added = (b: Book) => b.copies.map((c) => c.added ?? '').sort().at(-1) ?? '';
  return under([...books].sort((a, b) => added(b).localeCompare(added(a))), (b) => capital(added(b) ? when(added(b)) : 'Earlier'));
}
const NAMELESS = 'No author';

/** Under a book that you read: when, and the first line of what you wrote about it. */
function readLine({ mine }: Book): ReactNode {
  const said = [mine?.finished && capital(inItsYear(mine.finished)), mine?.notes?.split('\n', 1)[0]].filter(Boolean).join(' · ');
  return said && <span className="bookrow__said">{said}</span>;
}

/** The lists of all books, each under its own tab. */
export function BookLists({ library, title, now, turn = (to) => go(listAt(to), { replace: true, still: true }), children }: { library: Library; title: string; now: List; turn?: (to: Order) => void; children: ReactNode }) {
  const [adding, setAdding] = useState(false);
  return (
    <main>
      <TopBar title={title}>
        <button type="button" className="chip" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> Add a book
        </button>
      </TopBar>
      {adding && <AddBook library={library} onClose={() => setAdding(false)} />}
      {library.owned.length > 0 && (
        <div className="orders">
          <div className="choice" role="group" aria-label="All books">
            {LISTS.map(([list, label]) => (
              <button key={list} type="button" aria-pressed={now === list} onClick={() => (list === 'series' || list === 'genres' ? go(`/${list}`, { replace: true, still: true }) : turn(list))}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {children}
    </main>
  );
}

/** What you read begins with what you read last. */
const usual = (show?: string | null): Order => (show === 'read' ? 'new' : 'title');
const listAt = (order: Order, show?: Mine) => {
  const query = new URLSearchParams({ ...(order !== usual(show) && { sort: order }), ...(show && { show }) }).toString();
  return query ? `/books?${query}` : '/books';
};

export function BooksScreen({ library, sort, show, }: { library: Library; sort: string | null; show: string | null }) {
  const [order, setOrder] = useState<Order>((['title', 'author', 'new'] as const).find((order) => order === sort) ?? usual(show));
  const [only, setOnly] = useState(MINE.find(([mine]) => mine === show)?.[0]);
  const ways = MINE.map(([mine, label, counted, is]) => ({ mine, label, counted, books: library.owned.filter((b) => b.mine && is(b.mine)) })).filter((w) => w.books.length || w.mine === only || ALWAYS.has(w.mine));
  const way = ways.find((w) => w.mine === only);
  const chosen = way?.books;
  const people = order === 'author' && !chosen; // a list of writers, not of their books
  const groups = useMemo(() => grouped(chosen ?? library.owned, order, only), [library, order, only]);
  const writers = people ? library.writers.known.map(({ author }) => ({ author, ...writtenBy(library, author.id) })) : [];
  const heads = under(writers, (w) => letterOf(surnameFirst(w.author.name)));
  const nameless = people ? library.writers.nameless : [];
  const letters = people ? [...heads.map(([head]) => head), ...(nameless.length ? [NAMELESS] : [])] : groups.map(([head]) => head);
  const turn = (to: Order, mine?: Mine) => {
    setOrder(to);
    setOnly(mine);
    note(listAt(to, mine));
    window.scrollTo(0, 0);
  };
  const title = way ? `${way.books.length} ${way.counted}` : !library.owned.length ? 'All books' : people ? plural(library.writers.known.length, 'author') : plural(library.owned.length, 'title');
  return (
    <BookLists library={library} title={title} now={order} turn={(to) => turn(to, only)}>
      <div className="list list--books">
        {library.owned.length > 0 && (
          <div className="chips mylists" role="group" aria-label="My lists">
            {ways.map(({ mine, label, books }) => (
              <button key={mine} type="button" aria-pressed={mine === only} onClick={() => (mine === only ? turn(order === usual(only) ? 'title' : order) : turn(order === usual(only) ? usual(mine) : order, mine))}>
                {label} {books.length > 0 && <small>{books.length}</small>}
              </button>
            ))}
            <OtherLists library={library} />
          </div>
        )}
        {!library.owned.length && (
          <Empty title="No books yet">
            <p>Scan a shelf, or add a book by hand with the plus above.</p>
          </Empty>
        )}
        {chosen?.length === 0 && (
          <Empty title="No books in this list">
            <p>You say on the page of a book whether you want to read it, or have read it.</p>
          </Empty>
        )}
        {heads.map(([head, writers]) => (
          <section key={head} className="letter">
            <h2>{head}</h2>
            {writers.map(({ author, books, volumes }) => (
              <Link key={author.id} to={`/author/${author.id}`} className="bookrow writer">
                <span className="bookrow__text">
                  <Surname of={author.name} />
                  <span>{books.map((b) => b.work.title).join(', ')}</span>
                </span>
                {volumes > 1 && <span className="writer__count">{volumes}</span>}
                <ChevronRight aria-hidden />
              </Link>
            ))}
          </section>
        ))}
        {nameless.length > 0 && (
          <section className="letter">
            <h2>{NAMELESS}</h2>
            <BookRows name="nameless" books={nameless} atOnce={false} />
          </section>
        )}
        {!people &&
          groups.map(([head, books], n) => (
            <section key={head} className="letter">
              <h2>{head}</h2>
              <BookRows name={`${order}-${only ?? ''}-${head}`} books={books} atOnce={n < 4} line={only === 'read' ? readLine : undefined} />
            </section>
          ))}
        {order !== 'new' && letters.length > 5 && <Letters all={letters} />}
      </div>
    </BookLists>
  );
}

/** The list goes by surname, so that is what the eye should find first. */
function Surname({ of: name }: { of: string }) {
  const [before, surname] = surnameIn(name);
  return (
    <span className="writer__name">
      {before}
      <b>{surname}</b>
    </span>
  );
}

/** The alphabet along the edge: slide a finger over it to be at a letter at once. */
function Letters({ all }: { all: string[] }) {
  const [at, setAt] = useState<number>();
  const aim = useRef<number>(undefined);
  const slide = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { top, height } = e.currentTarget.getBoundingClientRect();
    const n = Math.min(all.length - 1, Math.max(0, Math.floor(((e.clientY - top) / height) * all.length)));
    if (e.type === 'pointermove' && n === aim.current) return;
    aim.current = n;
    setAt(n);
    tick(6);
    jumpTo(document.querySelectorAll('.letter')[n]);
  };
  const done = () => setAt(undefined);
  return (
    <div className="letters" aria-hidden onPointerDown={slide} onPointerMove={slide} onPointerUp={done} onPointerCancel={done}>
      {all.map((head, n) => (
        <span key={head} className={n === at ? 'is-here' : ''}>
          {head === '0–9' ? '#' : head === NAMELESS ? '?' : head}
          {n === at && <b>{head}</b>}
        </span>
      ))}
    </div>
  );
}

// --------------------------------------------------------------------------------- series

export function AllSeriesScreen({ library }: { library: Library }) {
  const gaps = library.gaps;
  const complete = library.data.series.filter((s) => !s.partial && !library.stock(s).missing.length);
  const shown = new Set([...complete, ...gaps.map((g) => g.series)]);
  const rest = library.data.series.filter((s) => !shown.has(s));
  const open: [string, Series[]][] = [
    ['Without numbers', rest.filter((s) => !s.partial)],
    ["I don't know how many there are", rest.filter((s) => s.partial)],
  ];
  return (
    <BookLists library={library} title={library.data.series.length ? plural(library.data.series.length, 'series', 'series') : 'Series'} now="series">
      <div className="page">
        {!library.data.series.length && <Empty title="No series found yet">
          <p>When I recognise your books, I look up which series they belong to. Then you see here what is missing.</p>
        </Empty>}
        {gaps.length > 0 && (
          <Section title="With gaps">
            <div className="serieslist">
              {gaps.map(({ series }) => (
                <SeriesCard key={series.id} library={library} series={series} line={countLine(library, series)} />
              ))}
            </div>
          </Section>
        )}
        {complete.length > 0 && (
          <Section title="Complete">
            <div className="serieslist">
              {complete.map((s) => (
                <SeriesCard key={s.id} library={library} series={s} line={library.stock(s).probably.size ? countLine(library, s) : runOf(s).length === 2 ? 'Both volumes' : `All ${plural(runOf(s).length, 'volume')}`} />
              ))}
            </div>
          </Section>
        )}
        {open.map(([title, some]) => some.length > 0 && (
          <Section key={title} title={title}>
            <div className="serieslist">
              {some.map((s) => (
                <SeriesCard key={s.id} library={library} series={s} line={s.partial ? `${plural(runOf(s).length, 'volume')} here` : `${runOf(s).filter(heldIn).length} of ${runOf(s).length}`} />
              ))}
            </div>
          </Section>
        ))}
      </div>
    </BookLists>
  );
}

function SeriesCard({ library, series, line }: { library: Library; series: Series; line: string }) {
  return (
    <Link to={`/series/${series.id}`} className="seriescard">
      <VolumeShelf library={library} series={series} limit={24} />
      <b>{series.name}</b>
      <span>{line}</span>
    </Link>
  );
}

export function SeriesScreen({ library, id }: { library: Library; id: string }) {
  const series = library.series.get(id);
  if (!series) return <Lost />;
  const main = runOf(series);
  const extras = series.volumes.filter((v) => !main.includes(v));
  const { probably } = library.stock(series);
  const numbered = main.some((v) => !v.extra);
  const writers = new Set(main.flatMap((v) => library.book(heldIn(v) ?? '')?.byline ?? []));
  const row = (volume: Volume, n: number) => {
    const book = library.book(heldIn(volume) ?? '');
    const number = volume.number !== undefined ? volumeNumber(volume.number) : '';
    const sign = probably.get(volume);
    const at = sign && signOf(library, sign);
    return (
      <li key={n} className="volume" data-volume={volume.title}>
        {numbered && <span className="volume__number">{number}</span>}
        {book && volume.inside ? (
          <Link to={`/book/${book.work.id}`} className="bookrow">
            <BookCover book={book} width={46} />
            <span className="bookrow__text">
              <b>{volume.title}</b>
              <span>In {book.work.title}</span>
            </span>
          </Link>
        ) : book ? (
          <BookRow book={book} line={writers.size === 1 ? String(volume.year ?? book.work.year ?? '') : undefined} />
        ) : at ? (
          <GhostRow title={volume.title} line={at.line} onClick={() => go(at.to)} />
        ) : (
          <>
            <GhostRow title={volume.title} line={wished(library, { title: volume.title, author: library.writersOf(series, volume)[0] }) ? 'On the wish list' : ['Not here', volume.year].filter(Boolean).join(' · ')} />
            <WishHeart library={library} series={series} volume={volume} />
          </>
        )}
      </li>
    );
  };
  return (
    <main>
      <TopBar title={series.name} back="/series" />
      <div className="page">
        <div>
          <VolumeShelf library={library} series={series} />
          <p className="lead">{stockLine(library, series)}</p>
        </div>
        <AskRow about={`series:${id}`}>about this series</AskRow>
        <ol>{main.map(row)}</ol>
        {extras.length > 0 && (
          <Section title="Side stories and collections">
            <ol>{extras.map(row)}</ol>
          </Section>
        )}
        {!series.partial && <p className="source">Volume list from Wikidata</p>}
      </div>
    </main>
  );
}

// -------------------------------------------------------------------------------- author

export function AuthorScreen({ library, id }: { library: Library; id: string }) {
  const author = library.authors.get(id);
  if (!author) return <Lost />;
  const written = writtenBy(library, id);
  const books = [...written.books].sort((a, b) => (a.work.year ?? 9999) - (b.work.year ?? 9999));
  const [born, died] = [yearIn(author.born), yearIn(author.died)];
  const life = born && (died ? `${born} to ${died}` : `Born ${born}`);
  return (
    <main>
      <TopBar title={author.name} />
      <div className="page">
        {(author.bio || life) && (
          <div>
            {life && <p className="source life">{life}</p>}
            {author.bio && <About key={id} text={author.bio} lines={6} source={author.bioBy ? 'Written by AI' : 'From Open Library'} />}
          </div>
        )}
        <Section title={`${howMany(written)} on your shelves`}>
          {books.map((book) => {
            const volume = volumeOf(library, book);
            return <BookRow key={book.work.id} book={book} line={String(book.work.year ?? '')} note={volume && <span className="bookrow__place">In {volume.work.title}</span>} />;
          })}
        </Section>
        <AskRow about={`author:${id}`}>{`about ${author.name}`}</AskRow>
      </div>
    </main>
  );
}

// ------------------------------------------------------------------- bookcases and shelves

export function UnitScreen({ library, id }: { library: Library; id: string }) {
  const unit = library.units.get(id);
  if (!unit) return <Lost />;
  const open = (shelf: Id) => go(`/shelf/${shelf}`);
  return (
    <main>
      <TopBar title={capital(unit.name)} under={<p>{library.rooms.get(unit.room)?.name}</p>} />
      <div className="page">
        <div className="unitview">
          <p className="hint">Tap a shelf to see what stands on it.</p>
          {unit.photo ? <UnitPhoto unit={unit} photo={unit.photo} onPick={open} /> : <UnitDrawing unit={unit} onPick={open} />}
        </div>
        <p className="buttons">
          <Link className="button button--soft" to={`/explore?unit=${unit.id}`}>
            <Cube aria-hidden /> See it in 3D
          </Link>
        </p>
        <UnitSettings library={library} unit={unit} />
      </div>
    </main>
  );
}

const KNOWN_BY = {
  tape: 'Measured with a tape.',
  books: 'Worked out from books of known size.',
  guess: 'A guess. Measure the width to make every size right.',
};

function UnitSettings({ library, unit }: { library: Library; unit: Unit }) {
  const [sheet, setSheet] = useState<'name' | 'size' | 'remove'>();
  const room = library.rooms.get(unit.room);
  const [wrong, setWrong] = useState<string>();
  // The preview has nothing to read on shelves that are known better already.
  const canGain = !PREVIEW || unit.compartments.some((c) => library.isGuess(c.id));
  const known = KNOWN_BY[unit.appearance?.measured || 'guess'];
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = new FormData(e.currentTarget);
    const text = (key: string) => String(typed.get(key) ?? '').trim();
    if (sheet === 'size') {
      const cm = centimetres(text('width'));
      if (!cm) return setWrong(`${LIKE_THIS}.`);
      void change({ kind: 'measure_unit', unit: unit.id, width_mm: cm * 10 });
      toast('Saved. Its shelves and books have their new size too');
    } else {
      const [name, called] = [capital(text('name')), capital(text('room'))];
      if (!name || !called) return setWrong(name ? 'The room needs a name.' : 'It needs a name.');
      if (name !== unit.name) void change({ kind: 'rename_unit', unit: unit.id, name });
      if (room && called !== room.name) void change({ kind: 'rename_room', room: room.id, name: called });
    }
    setSheet(undefined);
  };
  const show = (which: typeof sheet) => (setWrong(undefined), setSheet(which));
  return (
    <Section title="About this place">
      <div className="sets">
        <button type="button" className="set" onClick={() => show('size')}>
          <span className="set__text">
            <b>
              {Math.round(unit.width / 10)} × {Math.round(unit.height / 10)} cm
            </b>
            <span>{known}</span>
          </span>
          <Ruler aria-hidden />
        </button>
        <button type="button" className="set" onClick={() => show('name')}>
          <span className="set__text">
            <b>Change the name</b>
            <span>{[capital(unit.name), room?.name].filter(Boolean).join(', ')}</span>
          </span>
          <Pencil aria-hidden />
        </button>
        {unit.photo && canGain && (
          <Link className="set" to={`/places/new?unit=${unit.id}`}>
            <span className="set__text">
              <b>Take a better photo of it</b>
              <span>Get all of it in one picture. The sharper the photo, the more books I can recognise.</span>
            </span>
            <ImageUp aria-hidden />
          </Link>
        )}
        <button type="button" className="set" onClick={() => setSheet('remove')}>
          <span className="set__text">
            <b>Remove this place</b>
          </span>
          <Trash2 aria-hidden />
        </button>
      </div>
      {sheet === 'remove' ? (
        <RemovePlace library={library} unit={unit} onClose={() => setSheet(undefined)} />
      ) : (
        sheet && (
          <Sheet title={sheet === 'size' ? 'How wide is it?' : 'What is it called?'} onClose={() => setSheet(undefined)}>
            <form className="stack" onSubmit={submit} onInput={() => setWrong(undefined)}>
              {sheet === 'size' ? (
                <label className="field">
                  <span>Width in centimetres</span>
                  <input name="width" inputMode="decimal" autoComplete="off" defaultValue={Math.round(unit.width) / 10} onFocus={(e) => e.target.select()} data-first />
                  <small>Measure from outside edge to outside edge, at the front. I use it to work out the height and the size of every book.</small>
                </label>
              ) : (
                <>
                  <label className="field">
                    <span>Name</span>
                    <input name="name" autoComplete="off" defaultValue={capital(unit.name)} maxLength={80} onFocus={(e) => e.target.select()} data-first />
                  </label>
                  <label className="field">
                    <span>Room</span>
                    <input name="room" autoComplete="off" defaultValue={room && capital(room.name)} maxLength={80} />
                  </label>
                </>
              )}
              {wrong && (
                <p className="is-bad" role="alert">
                  {wrong}
                </p>
              )}
              <button type="submit" className="button">
                Save
              </button>
            </form>
          </Sheet>
        )
      )}
    </Section>
  );
}

/** A place goes. Its books stay in the library, or go along with it. */
function RemovePlace({ library, unit, onClose }: { library: Library; unit: Unit; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const items = unit.compartments.flatMap((c) => library.itemsOn(c.id));
  const copies = items.flatMap((i) => library.copies.get(i.copy ?? '') ?? []);
  const here = copies.filter((c) => c.status === 'on_shelf');
  const away = copies.length - here.length;
  const unnamed = items.length - copies.length;
  const remove = async (booksToo: boolean) => {
    setBusy(true);
    try {
      await sync(); // what was done here just now goes first
      for (let n = 0; booksToo && n < here.length; n += 100) {
        const results = await api.ops(here.slice(n, n + 100).map((c) => ({ kind: 'remove', copy: c.id, id: crypto.randomUUID(), at: now() })));
        const refused = results.find((r) => !r.ok);
        if (refused) throw new Error(String(refused.error));
      }
      await api.removePlace(unit.id);
      await sync();
      toast(`${capital(unit.name)} is gone${here.length ? (booksToo ? ', and its books too' : '. Its books are still in the library') : ''}`);
      goBack('/');
    } catch (error) {
      toast((error as Error).message, { bad: true });
      setBusy(false);
      void sync();
    }
  };
  return (
    <Sheet title={`Remove ${capital(unit.name)}?`} onClose={onClose}>
      <div className="stack">
        <p>
          {here.length
            ? `${plural(here.length, 'book')} ${here.length === 1 ? 'stands' : 'stand'} here. You can keep ${here.length === 1 ? 'it' : 'them'} in the library, without a place until you move or scan ${here.length === 1 ? 'it' : 'them'} somewhere else.`
            : 'No books stand here.'}
          {away > 0 && ` ${away} more ${away === 1 ? 'belongs here but is' : 'belong here but are'} not on the shelf now. ${away === 1 ? 'It stays' : 'Those stay'} in the library.`}
          {unnamed > 0 && ' Ornaments and books that aren’t recognised yet are removed too.'}
          {" This can't be undone."}
        </p>
        {here.length > 0 && (
          <button type="button" className="button" disabled={busy} onClick={() => void remove(false)}>
            Remove it, keep the {here.length === 1 ? 'book' : 'books'}
          </button>
        )}
        <button type="button" className="button button--bad" disabled={busy} onClick={() => void remove(true)}>
          {busy ? 'Removing' : here.length ? `Remove it and its ${plural(here.length, 'book')}` : 'Remove it'}
        </button>
      </div>
    </Sheet>
  );
}

/** What has to be seen of the first thing on a shelf, and the room that is left before it. */
const AT_LEAST = 40; // px

/** `at`: the book somebody came from. */
export function ShelfScreen({ library, id, at }: { library: Library; id: string; at?: Id }) {
  const place = library.shelves.get(id);
  const [ref, { width }] = useSize<HTMLDivElement>();
  const row = useRef<HTMLDivElement>(null);
  const keep = useSideways(`shelf-${id}`, row, width > 0);
  const marks = useMemo(() => new Set(at && [at]), [at]);
  useLayoutEffect(() => {
    if (!width || cameBack()) return;
    const box = row.current;
    const marked = box?.querySelector('.is-marked');
    if (marked) {
      marked.scrollIntoView({ inline: 'center', block: 'nearest' }); // gives a promise in new browsers, and React would call it
      return;
    }
    // On an empty stretch nobody can tell that something stands further on.
    const first = Math.min(...[...(box?.querySelectorAll('.row__book') ?? [])].map((b) => b.getBoundingClientRect().left));
    const edge = box?.getBoundingClientRect();
    if (box && edge && Number.isFinite(first) && first > edge.right - AT_LEAST) box.scrollLeft += first - edge.left - AT_LEAST;
  }, [at, width > 0]);
  if (!place) return <Lost />;
  const { shelf, unit, room } = place;
  const items = inSight(library, id);
  const [x0, y0, x1, y1] = bounds(shelf.polygon);
  // Fill the width when that keeps the spines readable; otherwise scroll sideways.
  const scale = Math.max(0.62, Math.min(1.1, (width - 36) / (x1 - x0), 330 / (y1 - y0)));
  const open = (item: Item, from: HTMLElement) => {
    note(`/shelf/${id}?at=${item.id}`); // back at this shelf, it is pointed out
    go(pageOf(library, item), item.copy ? { from } : {});
  };
  const books = along(items.filter((i) => i.kind === 'book'));
  const known = books.filter((i) => i.copy);
  const asks = books.filter(isAsked);
  const nameless = books.filter((i) => !i.copy && !isAsked(i)).length;
  const siblings = unit.compartments;
  const n = siblings.indexOf(shelf);
  const name = shelfFirst(shelf.name);
  const partOf = (
    <Link to={`/unit/${unit.id}`} className="partof">
      {[name && capital(unit.name), room.name].filter(Boolean).join(', ')} <ChevronRight aria-hidden />
    </Link>
  );
  return (
    <main>
      <TopBar title={capital(name || unit.name)} under={partOf} back={`/unit/${unit.id}`} />
      {siblings.length > 1 && (
        <nav className="beside beside--shelves" aria-label="Other shelves" data-quick>
          {[siblings[n - 1], siblings[n + 1]].map((other, side) =>
            other ? (
              <Link key={other.id} replace to={`/shelf/${other.id}`} aria-label={`${side ? 'Next' : 'Previous'} shelf: ${shelfFirst(other.name)}`}>
                {side ? <ChevronRight aria-hidden /> : <ChevronLeft aria-hidden />}
                <b>{side ? 'Next' : 'Previous'} shelf</b>
              </Link>
            ) : (
              <span key={side} />
            ),
          )}
        </nav>
      )}
      <div className="wall shelfview" ref={ref}>
        <div className="shelfview__scroll" ref={row} onScroll={keep}>
          <ShelfRow library={library} place={place} scale={scale} marks={marks} onPick={open} eager />
        </div>
      </div>
      <div className="page">
        {known.length > 0 && <AskRow about={`shelf:${id}`}>about this shelf</AskRow>}
        {known.length > 0 && (
          <div>
            {known.map((item) => {
              const book = library.bookOf(item);
              const copy = library.copies.get(item.copy!)!;
              const away = statusLine(copy);
              return book && <BookRow key={item.id} book={book} copy={copy} note={away ? <span className="is-away">{away}</span> : <span className="bookrow__place">{capital(item.where.spot)}</span>} />;
            })}
          </div>
        )}
        {asks.length > 0 && (
          <p>
            <Link className="button button--soft" to={`/review?only=${asks.map((i) => i.id)}`}>
              <Check aria-hidden /> {plural(asks.length, 'book')} to check
            </Link>
          </p>
        )}
        {nameless > 0 && (
          <div className="stack">
            <p className="hint">
              {plural(nameless, 'book')} here {nameless === 1 ? "isn't" : "aren't"} recognised yet. A closer photo usually helps.
            </p>
            <p className="buttons">
              <Link className="button button--soft" to={`/review?shelf=${id}`}>
                <PenLine aria-hidden /> Name {nameless === 1 ? 'it' : 'them'} yourself
              </Link>
              <ShelfCamera shelf={id} className="button button--soft">
                <Camera aria-hidden /> Take a closer photo
              </ShelfCamera>
            </p>
            <LookAgain key={id} shelf={id} />
          </div>
        )}
        {!items.length && (
          <Empty title="Nothing stands here">
            <p>Is there something on it now? Take a photo and it appears here.</p>
            <p className="buttons">
              <ShelfCamera shelf={id}>
                <Camera aria-hidden /> Photograph this shelf
              </ShelfCamera>
            </p>
          </Empty>
        )}
      </div>
    </main>
  );
}

/** When somebody last asked about a shelf. After a while whatever could be found has come, and there may be new spines. */
const asked = new Map<Id, number>();
const A_WHILE = 15 * 60_000;

/** Another look at the photos that are there, where the server has a model for that. */
function LookAgain({ shelf }: { shelf: Id }) {
  const { data: about } = useLoad(api.about, []);
  const [busy, setBusy] = useState(false);
  const looking = Date.now() - (asked.get(shelf) ?? 0) < A_WHILE;
  useEffect(() => {
    if (!looking) return;
    const timer = setInterval(() => void refresh(), 20_000); // whoever stays here sees the names come in
    return () => clearInterval(timer);
  }, [looking]);
  const ask = async () => {
    setBusy(true);
    try {
      await api.lookAgain(shelf);
      asked.set(shelf, Date.now());
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    setBusy(false);
  };
  if (looking) {
    return (
      <p className="hint" role="status">
        I'm looking at these spines again. It takes a few minutes, and you don't have to wait. The books I recognise will appear here.
      </p>
    );
  }
  if (!about?.models.detective) return null;
  return (
    <p>
      <button type="button" className="button button--soft" disabled={busy} onClick={() => void ask()}>
        <ScanSearch aria-hidden /> Look at these spines again
      </button>
    </p>
  );
}

const Figure = lazy(() => import('../components/Figure'));

/** An ornament: the thing itself, where it stands, and what you call it. */
function OrnamentScreen({ library, item }: { library: Library; item: Item }) {
  const [naming, setNaming] = useState(false);
  const unit = library.shelves.get(item.shelf)?.unit;
  const name = item.label ?? 'Ornament';
  const { id, label, is } = item;
  const asItWas = () => label && change({ kind: 'name_item', item: id, label, is });
  const rename = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get('name')).trim();
    setNaming(false);
    if (!text || text === label) return;
    void change({ kind: 'name_item', item: id, ...renamed(item, text) });
    toast(`It's called ${text} now`, label ? { action: { label: 'Undo', run: () => void asItWas() } } : {});
  };
  const isBook = () => {
    const done = change({ kind: 'reopen', item: id });
    const undo = async () => {
      try {
        await done;
        await api.notABook(id, label);
        await (asItWas() || sync());
      } catch (error) {
        toast((error as Error).message, { bad: true });
      }
    };
    toast('Back among the books', { action: { label: 'Undo', run: () => void undo() } });
  };
  return (
    <main>
      <header className="wall wall--thing">
        <TopBar>
          <button type="button" className="round" aria-label="Change the name" onClick={() => setNaming(true)}>
            <Pencil />
          </button>
        </TopBar>
        <Suspense fallback={<div className="figure" />}>
          <Figure item={item} name={name} />
        </Suspense>
        <h1>{name}</h1>
      </header>
      <div className="page">
        <div className="where">
          <PlaceLink item={item} />
          {unit && <PlacePhoto item={item} unit={unit} alt={name} />}
        </div>
        <p className="buttons">
          <Link className="button button--soft" to={`/explore?item=${item.id}`}>
            <Cube aria-hidden /> See it in 3D
          </Link>
        </p>
        <AskRow about={`item:${item.id}`} />
        <p>
          <button type="button" className="textlink" onClick={isBook}>
            <BookOpen aria-hidden /> It is a book after all
          </button>
        </p>
      </div>
      {naming && (
        <Sheet title="What do you call it?" onClose={() => setNaming(false)}>
          <form className="stack" onSubmit={rename}>
            <input name="name" defaultValue={label} placeholder="A name" aria-label="Name" required maxLength={80} autoComplete="off" data-first />
            <button className="button">Keep this name</button>
          </form>
        </Sheet>
      )}
    </main>
  );
}

/** What can be made out on a spine that has no name; not where the photo left a letter to guess, or what only describes it. */
const printed = ({ label, text }: Item) => [label, ...(text ?? '').split(/[|,;]/).filter((part) => !/[?()]/.test(part))].flatMap((part) => part?.trim() || []);

/** A book on a shelf that has no name yet. */
export function ItemScreen({ library, id }: { library: Library; id: string }) {
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const item = library.items.get(id);
  if (!item) return <Lost />;
  if (item.kind === 'prop') return <OrnamentScreen library={library} item={item} />;
  const { question, label } = item;
  const book = library.bookOf(item);
  if (book && !question) return <BookScreen library={library} id={book.work.id} copyId={item.copy} />; // somebody has said what it is
  const unit = library.shelves.get(item.shelf)?.unit;
  const guess = guessOf(library, item);
  const volume = question?.candidate ? undefined : guess;
  const spine = printed(item).join(', ');
  const seen = item.far
    ? spine
      ? `From a distance I can make out “${spine}”. A closer photo is usually enough to be sure.`
      : 'I have only seen this spine from a distance. A closer photo is usually enough to read it.'
    : `${spine ? `On the spine I can read “${spine}”.` : "I couldn't read this spine."} If you know the book, tell me.`;
  const here = address();
  const answer = async (work: Promise<unknown>, text: string, leave = false) => {
    setBusy(true);
    try {
      await work;
      toast(text, { action: { label: 'Undo', run: () => void change({ kind: 'reopen', item: id }) } });
      standsAt(id);
      await sync();
      if (address() !== here) return; // somebody didn't wait for it
      if (leave) goBack();
      else window.scrollTo(0, 0); // this is the page of that book now
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    setBusy(false);
  };
  const named = (raw?: Candidate['raw']) => void answer(api.accept(id, raw), 'Saved');
  const another = (
    <button type="button" className="button button--soft" disabled={busy} onClick={() => setNaming(true)}>
      {guess ? 'Another book' : 'I know this book'}
    </button>
  );
  const noBook = (
    <button type="button" className="button button--soft" disabled={busy} onClick={() => void answer(api.notABook(id), 'Not a book', true)}>
      Not a book
    </button>
  );
  return (
    <main>
      <TopBar title="Not recognised yet" />
      <div className="page">
        <div className="where">
          <PlaceLink item={item} />
        </div>
        {guess ? (
          <Section title="Is it this one?">
            <Guess book={guess} colour={item.colour} />
            <div className="answers">
              <button type="button" className="button" disabled={busy} onClick={() => named(volume?.raw)}>
                <Check aria-hidden /> Yes, that's it
              </button>
              {another}
              {noBook}
            </div>
            {(question?.why || spine) && <p className="hint gap-above">{question?.why ?? `${item.far ? 'From a distance I can make out' : 'The spine says'} “${spine}”.`}</p>}
          </Section>
        ) : (
          <div className="stack">
            <p>{seen}</p>
            <div className="answers">
              <ShelfCamera shelf={item.shelf}>
                <Camera aria-hidden /> Take a closer photo
              </ShelfCamera>
              {another}
              {noBook}
            </div>
          </div>
        )}
        <div className="spot">
          {unit && <PlacePhoto item={item} unit={unit} near={isThere(item)} alt="Where it stands" />}
          <Neighbours library={library} item={item} />
        </div>
        {(guess || label) && <AskRow about={`item:${id}`} />}
      </div>
      {naming && (
        <BookPicker
          title="Which book is it?"
          start={guess ? '' : label}
          options={question?.options?.filter((o) => o.title !== guess?.title && couldBe(o, label))}
          onClose={() => setNaming(false)}
          onPick={(book) => {
            setNaming(false);
            named(book.raw);
          }}
        />
      )}
    </main>
  );
}

// ------------------------------------------------------------------------------- lent out

const FEW = 10;

/** The bookcases, and the books on them that nobody has named yet. */
export function BookcasesScreen({ library }: { library: Library }) {
  const nameless = library.unread;
  const guesses = nameless.filter((i) => guessOf(library, i)).length;
  return (
    <main>
      <TopBar title="Bookcases" back="/books" />
      <div className="page">
        <div className="wides">
          {library.data.units.map((unit) => {
            const items = unit.compartments.flatMap((c) => library.itemsOn(c.id)).filter((i) => i.kind === 'book');
            const known = items.filter((i) => i.copy).length;
            return (
              <Link key={unit.id} to={`/unit/${unit.id}`} className="wide">
                <span>
                  {capital(unit.name)}
                  <small>
                    {library.rooms.get(unit.room)?.name}, {known < items.length ? `${known} of ${plural(items.length, 'book')} recognised` : plural(items.length, 'book')}
                  </small>
                </span>
                <ChevronRight aria-hidden />
              </Link>
            );
          })}
          {nameless.length > 0 && (
            <Link to="/unnamed" className="wide">
              <span>
                Name books yourself
                <small>
                  {plural(nameless.length, 'book')} without a name{guesses > 0 && `. For ${guesses} I have a suggestion`}
                </small>
              </span>
              <ChevronRight aria-hidden />
            </Link>
          )}
          <Link to="/places/new" className="wide">
            <span>
              Add a bookcase
              <small>One photo of the whole thing, and I read the spines</small>
            </span>
            <Plus aria-hidden />
          </Link>
        </div>
      </div>
    </main>
  );
}

export function LentScreen({ library }: { library: Library }) {
  const lent = library.lent.map((l) => l.copy);
  const out = library.data.copies.filter((c) => c.status === 'out');
  const homeless = library.aside.filter((c) => c.status === 'on_shelf');
  const missing = library.data.copies.filter((c) => c.status === 'missing');
  const { removed = [] } = library.data;
  const [all, setAll] = useState(false);
  const putInAgain = ({ id: copy, title }: Removed) => {
    void change({ kind: 'restore', copy });
    toast(`${title} is back in the library`, { action: { label: 'Undo', run: () => void change({ kind: 'remove', copy }) } });
  };
  const rows = (title: string, list: Copy[]) =>
    list.length > 0 && (
      <Section title={title}>
        <ul>
          {list.map((copy) => (
            <AsideRow key={copy.id} library={library} copy={copy} />
          ))}
        </ul>
      </Section>
    );
  return (
    <main>
      <TopBar title="Lent out and away" back="/books" />
      <div className="page">
        {!lent.length && !out.length && !missing.length && !homeless.length && <Empty title="Everything is where it belongs">
          <p>What you lend out or take off the shelf is listed here until it is back.</p>
        </Empty>}
        {rows('Lent out', lent)}
        {rows('Somewhere in the house', out)}
        {rows('No place yet', homeless)}
        {rows('Not seen in the last scan', missing)}
        {removed.length > 0 && (
          <Section title="Removed" more={removed.length > FEW && !all && <button type="button" className="textlink" onClick={() => setAll(true)}>All {removed.length}</button>}>
            <ul>
              {removed.slice(0, all ? undefined : FEW).map((book) => (
                <li key={book.id} className="volume">
                  <span className="bookrow">
                    <Cover title={book.title} author={book.by} image={book.cover} width={46} />
                    <span className="bookrow__text">
                      <b>{book.title}</b>
                      <span>{[book.by, book.at && `Removed ${when(book.at)}`].filter(Boolean).join(' · ')}</span>
                    </span>
                  </span>
                  <button type="button" className="chip" aria-label={`Put ${book.title} back in the library`} onClick={() => putInAgain(book)}>
                    Put it back
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </main>
  );
}

export function Lost() {
  return (
    <main>
      <TopBar />
      <Empty title="That isn't here any more">
        <p className="buttons">
          <Link className="button" to="/" replace>
            To the library
          </Link>
        </p>
      </Empty>
    </main>
  );
}

