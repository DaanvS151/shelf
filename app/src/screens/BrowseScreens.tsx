/** The lists: all books, series, authors, bookcases, single shelves, and what is lent out. */
import { BookOpen, Box as Cube, Camera, ChevronLeft, ChevronRight, Heart, Pencil, Plus, Ruler, Trash2 } from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { api } from '../api';
import { About } from '../components/About';
import { AskRow } from '../components/AskRow';
import { AddBook } from '../components/AddBook';
import { BookRow, Empty, GhostRow, Link, placeLine, Section, statusLine, TopBar, VolumeShelf } from '../components/Bits';
import { BookRows, jumpTo } from '../components/BookRows';
import { BookCover } from '../components/Cover';
import { PlacePhoto } from '../components/PlacePhoto';
import { BookPicker, UnitDrawing } from '../components/Pickers';
import { Sheet } from '../components/Sheet';
import { inSight, ShelfRow } from '../components/ShelfRow';
import { toast } from '../components/Toasts';
import { sortable, sortBy, surnameFirst, type Book, type Library } from '../data/library';
import { now } from '../data/changes';
import { change, changeWithUndo, sync } from '../data/store';
import { heldIn, runOf } from '../data/types';
import type { Item, Reading, Series, Unit, Volume, Wish } from '../data/types';
import { bounds } from '../lib/geometry';
import { renamed } from '../twin/decor/kinds';
import { centimetres, LIKE_THIS } from '../lib/measure';
import { tick, useSideways, useSize } from '../lib/hooks';
import { go, goBack, note } from '../lib/router';
import { brief, capital, numbers, plural, volumeNumber, when, yearIn } from '../lib/text';
import { howMany, volumeOf, writtenBy } from '../lib/written';
import { BookScreen } from './BookScreen';

// ------------------------------------------------------------------------------ all books

type Order = 'title' | 'author' | 'new';
type Mine = 'reading' | 'read' | 'abandoned' | 'rated' | 'notes';

const ORDERS: [Order, string][] = [
  ['title', 'Title'],
  ['author', 'Author'],
  ['new', 'Newest'],
];
/** Ways to see only what somebody did with their books. */
const MINE: [Mine, string, (reading: Reading) => boolean][] = [
  ['reading', 'Reading', (r) => r.status === 'reading'],
  ['read', 'Read', (r) => r.status === 'read'],
  ['abandoned', 'Gave up', (r) => r.status === 'abandoned'],
  ['rated', 'With stars', (r) => Boolean(r.rating)],
  ['notes', 'With notes', (r) => Boolean(r.notes)],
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

/** The books in the order somebody chose, under the letter or the day they come with. */
function grouped(books: readonly Book[], order: Order): [string, Book[]][] {
  if (order === 'title') return under(books, (b) => letterOf(sortable(b.work.title)));
  if (order === 'author') return under(sortBy(books, (b) => surname(b) || '\uffff'), (b) => (surname(b) ? letterOf(surname(b)) : NAMELESS));
  const added = (b: Book) => b.copies.map((c) => c.added ?? '').sort().at(-1) ?? '';
  return under([...books].sort((a, b) => added(b).localeCompare(added(a))), (b) => capital(added(b) ? when(added(b)) : 'Earlier'));
}
const NAMELESS = 'No author';

export function BooksScreen({ library, sort, show }: { library: Library; sort: string | null; show: string | null }) {
  const [order, setOrder] = useState<Order>(sort === 'author' || sort === 'new' ? sort : 'title');
  const [only, setOnly] = useState(MINE.find(([mine]) => mine === show)?.[0]);
  const [adding, setAdding] = useState(false);
  const ways = MINE.map(([mine, label, is]) => ({ mine, label, books: library.owned.filter((b) => b.mine && is(b.mine)) })).filter((w) => w.books.length || w.mine === only);
  const chosen = ways.find((w) => w.mine === only)?.books;
  const people = order === 'author' && !chosen; // a list of writers, not of their books
  const groups = useMemo(() => grouped(chosen ?? library.owned, order), [library, order, only]);
  const writers = people ? library.writers.known.map(({ author }) => ({ author, ...writtenBy(library, author.id) })) : [];
  const heads = under(writers, (w) => letterOf(surnameFirst(w.author.name)));
  const nameless = people ? library.writers.nameless : [];
  const letters = people ? [...heads.map(([head]) => head), ...(nameless.length ? [NAMELESS] : [])] : groups.map(([head]) => head);
  const turn = (to: Order, mine?: Mine) => {
    setOrder(to);
    setOnly(mine);
    const query = new URLSearchParams({ ...(to !== 'title' && { sort: to }), ...(mine && { show: mine }) }).toString();
    note(query ? `/books?${query}` : '/books');
    window.scrollTo(0, 0);
  };
  return (
    <main>
      <TopBar title={people ? plural(library.writers.known.length, 'author') : library.owned.length ? plural((chosen ?? library.owned).length, 'title') : 'All books'}>
        <button type="button" className="round" aria-label="Add a book" onClick={() => setAdding(true)}>
          <Plus />
        </button>
      </TopBar>
      {adding && <AddBook library={library} onClose={() => setAdding(false)} />}
      {library.owned.length > 0 && (
        <div className="orders">
          <div className="choice" role="group" aria-label="Sort by">
            {ORDERS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={order === value} onClick={() => turn(value, only)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="list list--books">
        {ways.length > 0 && (
          <div className="chips chips--row" role="group" aria-label="Show only">
            {ways.map(({ mine, label, books }) => (
              <button key={mine} type="button" aria-pressed={mine === only} onClick={() => turn(order, mine === only ? undefined : mine)}>
                {label} <small>{books.length}</small>
              </button>
            ))}
          </div>
        )}
        {!library.owned.length && (
          <Empty title="No books yet">
            <p>Scan a shelf, or add a book by hand with the plus above.</p>
          </Empty>
        )}
        {chosen?.length === 0 && (
          <Empty title="None any more">
            <p>Open a book and scroll to “You and this book” to say how far you are with it.</p>
          </Empty>
        )}
        {heads.map(([head, writers]) => (
          <section key={head} className="letter">
            <h2>{head}</h2>
            {writers.map(({ author, books, volumes }) => (
              <Link key={author.id} to={`/author/${author.id}`} className="bookrow writer">
                <span className="bookrow__text">
                  <b>{author.name}</b>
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
              <BookRows name={`${order}-${only ?? ''}-${head}`} books={books} atOnce={n < 4} />
            </section>
          ))}
        {order !== 'new' && letters.length > 5 && <Letters all={letters} />}
      </div>
    </main>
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
  const complete = library.data.series.filter((s) => !s.partial && runOf(s).every(heldIn));
  const shown = new Set([...complete, ...gaps.map((g) => g.series)]);
  const rest = library.data.series.filter((s) => !shown.has(s)); // nobody numbered these, so nobody can say what is missing
  return (
    <main>
      <TopBar title="Series" />
      <div className="page">
        {!library.data.series.length && <Empty title="No series found yet">
          <p>Once books are recognised, their series are looked up on Wikidata and appear here with the gaps.</p>
        </Empty>}
        {complete.length > 0 && (
          <Section title="Complete">
            <div className="serieslist">
              {complete.map((s) => (
                <SeriesCard key={s.id} library={library} series={s} line={runOf(s).length === 2 ? 'Both volumes' : `All ${plural(runOf(s).length, 'volume')}`} />
              ))}
            </div>
          </Section>
        )}
        {gaps.length > 0 && (
          <Section title="With gaps">
            <div className="serieslist">
              {gaps.map(({ series, have, missing }) => (
                <SeriesCard key={series.id} library={library} series={series} line={`${have} of ${have + missing.length}`} />
              ))}
            </div>
          </Section>
        )}
        {rest.length > 0 && (
          <Section title="Not known how many there are">
            <div className="serieslist">
              {rest.map((s) => (
                <SeriesCard key={s.id} library={library} series={s} line={s.partial ? `${plural(runOf(s).length, 'volume')} here` : `${runOf(s).filter(heldIn).length} of ${runOf(s).length}`} />
              ))}
            </div>
          </Section>
        )}
      </div>
    </main>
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
  const absent = main.filter((v) => !heldIn(v));
  const have = main.length - absent.length;
  /** Spines on our own shelves that read like a volume we seem to miss. */
  const maybe = new Map(absent.flatMap((v) => { const item = library.reads(v.title, library.writersOf(series)); return item ? [[v, item] as const] : []; }));
  const missing = absent.filter((v) => !maybe.has(v));
  const numbered = main.some((v) => !v.extra);
  const missingNumbers = missing.flatMap((v) => (v.number !== undefined ? [v.number] : []));
  const wished = new Map(library.data.wishlist.map((w) => [sortable(w.title), w]));
  const author = main.flatMap((v) => library.book(heldIn(v) ?? '')?.byline ?? [])[0];
  const wish = (volume: Volume) => {
    const undo = changeWithUndo({ kind: 'wish', title: volume.title, authors: author ? [author] : [], series: series.id });
    toast(`${volume.title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
  };
  const unwish = ({ id, title, authors, series, note }: Wish) => {
    void change({ kind: 'unwish', wish: id });
    toast(`${title} is off the wish list`, { action: { label: 'Undo', run: () => void change({ kind: 'wish', title, authors, series, note }) } });
  };
  const row = (volume: Volume, n: number) => {
    const book = library.book(heldIn(volume) ?? '');
    const number = volume.number !== undefined ? volumeNumber(volume.number) : '';
    const wanted = wished.get(sortable(volume.title));
    const spine = maybe.get(volume);
    return (
      <li key={n} className="volume">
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
          <BookRow book={book} />
        ) : spine ? (
          <GhostRow title={volume.title} line={`Probably here: ${placeLine(spine)}. Not confirmed yet`} onClick={() => go(spine.question ? `/review?item=${spine.id}` : `/item/${spine.id}`)} />
        ) : (
          <>
            <GhostRow title={volume.title} line={wanted ? 'On the wish list' : ['Not here', volume.year].filter(Boolean).join(' · ')} />
            <button
              type="button"
              className="round heart"
              aria-pressed={Boolean(wanted)}
              aria-label={wanted ? `Take ${volume.title} off the wish list` : `Add ${volume.title} to the wish list`}
              onClick={() => (wanted ? unwish(wanted) : wish(volume))}
            >
              <Heart />
            </button>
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
          <p className="lead">
            {series.partial
              ? `You have ${plural(have, 'volume')}. How many there are hasn't been looked up yet.`
              : absent.length === 0
              ? `You have all ${main.length}.`
              : `You have ${have} of ${numbered ? '' : 'these '}${main.length}. ${missingNumbers.length && missingNumbers.length < 12 ? `Missing: ${numbers(missingNumbers)}.` : ''}${maybe.size ? ` ${maybe.size === 1 ? 'One more seems' : `${maybe.size} more seem`} to be here, not confirmed yet.` : ''}`}
          </p>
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
            {author.bio && <About key={id} text={author.bio} lines={6} />}
          </div>
        )}
        <AskRow about={`author:${id}`}>{`about ${author.name}`}</AskRow>
        <Section title={`${howMany(written)} on your shelves`}>
          {books.map((book) => {
            const volume = volumeOf(library, book);
            return <BookRow key={book.work.id} book={book} note={volume && <span className="bookrow__place">In {volume.work.title}</span>} />;
          })}
        </Section>
      </div>
    </main>
  );
}

// ------------------------------------------------------------------- bookcases and shelves

export function UnitScreen({ library, id }: { library: Library; id: string }) {
  const unit = library.units.get(id);
  if (!unit) return <Lost />;
  const count = (shelf: string) => {
    const books = library.itemsOn(shelf).filter((i) => i.kind === 'book');
    return { all: books.length, known: books.filter((i) => i.copy).length };
  };
  const total = unit.compartments.map((c) => count(c.id)).reduce((a, b) => ({ all: a.all + b.all, known: a.known + b.known }), { all: 0, known: 0 });
  const shade = (shelf: string) => {
    const { all, known } = count(shelf);
    if (!all) return undefined;
    return `color-mix(in oklab, #8fb7d6 ${Math.round((known / all) * 100)}%, #e6c39a)`;
  };
  return (
    <main>
      <TopBar title={capital(unit.name)} />
      <div className="page">
        <p className="lead">
          {library.rooms.get(unit.room)?.name}. {plural(total.all, 'book')} seen, {total.known} recognised. This is how many stand on each shelf.
        </p>
        <UnitDrawing unit={unit} onPick={(shelf) => go(`/shelf/${shelf}`)} fill={shade} label={(shelf) => String(count(shelf).all || '')} />
        <p className="key">
          <span>
            <i style={{ background: '#8fb7d6' }} /> recognised
          </span>
          <span>
            <i style={{ background: '#e6c39a' }} /> needs a closer photo
          </span>
        </p>
        <p className="buttons">
          <Link className="button" to="/scan">
            <Camera aria-hidden /> Scan shelves
          </Link>
          <Link className="button button--soft" to={`/explore?unit=${unit.id}`}>
            See it in 3D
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
  const known = KNOWN_BY[unit.appearance?.measured || 'guess'];
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = new FormData(e.currentTarget);
    const text = (key: string) => String(typed.get(key) ?? '').trim();
    if (sheet === 'size') {
      const cm = centimetres(text('width'));
      if (!cm) return setWrong(`${LIKE_THIS}.`);
      void change({ kind: 'measure_unit', unit: unit.id, width_mm: cm * 10 });
      toast('Every size in this bookcase follows');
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
                  <small>Outside edge to outside edge, at the front. The height and every book follow from it.</small>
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
          {unnamed > 0 && ' Ornaments and spines without a name go with it.'}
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

export function ShelfScreen({ library, id }: { library: Library; id: string }) {
  const place = library.shelves.get(id);
  const [ref, { width }] = useSize<HTMLDivElement>();
  const row = useRef<HTMLDivElement>(null);
  const keep = useSideways(`shelf-${id}`, row, width > 0);
  if (!place) return <Lost />;
  const items = inSight(library, id);
  const [x0, y0, x1, y1] = bounds(place.shelf.polygon);
  // Fill the width when that keeps the spines readable; otherwise scroll sideways.
  const scale = Math.max(0.62, Math.min(1.1, (width - 36) / (x1 - x0), 330 / (y1 - y0)));
  const open = (item: Item, from: HTMLElement) => {
    const book = library.bookOf(item);
    if (book) go(`/book/${book.work.id}?copy=${item.copy}`, { from });
    else go(`/item/${item.id}`);
  };
  const known = items.filter((i) => i.copy);
  const unread = items.filter((i) => i.kind === 'book' && !i.copy).length;
  const siblings = place.unit.compartments;
  const n = siblings.indexOf(place.shelf);
  return (
    <main>
      <TopBar title={capital(brief(place.shelf.name) || place.unit.name)} back={`/unit/${place.unit.id}`} />
      <div className="wall shelfview" ref={ref}>
        <div className="shelfview__scroll" ref={row} onScroll={keep}>
          <ShelfRow library={library} place={place} scale={scale} onPick={open} eager />
        </div>
      </div>
      <div className="page">
        <nav className="beside" aria-label="Other shelves" data-quick>
          {[siblings[n - 1], siblings[n + 1]].map((other, side) =>
            other ? (
              <Link key={other.id} replace to={`/shelf/${other.id}`} aria-label={`${side ? 'Next' : 'Before'}: ${other.name || other.label}`}>
                {!side && <ChevronLeft aria-hidden />}
                {capital(brief(other.name) || other.label)}
                {side > 0 && <ChevronRight aria-hidden />}
              </Link>
            ) : (
              <span key={side} />
            ),
          )}
        </nav>
        <Link to={`/unit/${place.unit.id}`} className="partof">
          {capital(place.unit.name)}, {place.room.name}
        </Link>
        {items.length > 0 && <AskRow about={`shelf:${id}`}>about this shelf</AskRow>}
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
        {unread > 0 && (
          <div className="stack">
            <p className="hint">
              {plural(unread, 'book')} here {unread === 1 ? "isn't" : "aren't"} recognised yet. A closer photo usually settles it.
            </p>
            <p>
              <Link className="button button--soft" to={`/scan?shelf=${id}`}>
                <Camera aria-hidden /> Take a closer photo
              </Link>
            </p>
          </div>
        )}
        {!items.length && <Empty title="Nothing stands here" />}
      </div>
    </main>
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
          <h2>{placeLine(item)}</h2>
          {item.where.spot && <p>{capital(item.where.spot)}</p>}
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

/** Something on the shelf the app couldn't name. */
export function ItemScreen({ library, id }: { library: Library; id: string }) {
  const [naming, setNaming] = useState(false);
  const item = library.items.get(id);
  if (!item) return <Lost />;
  if (item.kind === 'prop') return <OrnamentScreen library={library} item={item} />;
  const book = library.bookOf(item);
  if (book && !item.question) return <BookScreen library={library} id={book.work.id} copyId={item.copy} />; // somebody has said what it is
  const unit = library.shelves.get(item.shelf)?.unit;
  const name = book?.work.title ?? item.label ?? 'Not read yet';
  const answer = async (work: Promise<unknown>, text: string, leave = false) => {
    try {
      await work;
      toast(text, { action: { label: 'Undo', run: () => void change({ kind: 'reopen', item: id }) } });
      await sync();
      if (leave) goBack(); // a book that has a name now stays: this is its page
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
  };
  return (
    <main>
      <TopBar />
      <div className="page">
        <div className="where">
          <h2>{name}</h2>
          <p>
            {placeLine(item)}
            {item.where.spot && `: ${item.where.spot}`}
          </p>
          {unit && <PlacePhoto item={item} unit={unit} alt={name} />}
        </div>
        {item.kind === 'book' && (
          <>
            {item.text && <p className="gap-above">Also on the spine: {item.text}.</p>}
            <p className="lead">
              {item.question
                ? 'The checker has a suggestion for this one.'
                : item.far
                  ? 'This spine was only seen from a distance. A closer photo of the shelf is usually enough to read it.'
                  : "This spine couldn't be read. If you know the book, name it here."}
            </p>
            <p className="buttons">
              {item.question ? (
                <Link className="button" to={`/review?item=${item.id}`}>
                  Look at it
                </Link>
              ) : (
                <Link className="button" to={`/scan?shelf=${item.shelf}`}>
                  <Camera aria-hidden /> Take a closer photo
                </Link>
              )}
              <button type="button" className="button button--soft" onClick={() => setNaming(true)}>
                I know this book
              </button>
              <button type="button" className="button button--soft" onClick={() => void answer(api.notABook(item.id), 'Not a book', true)}>
                Not a book
              </button>
            </p>
            <AskRow about={`item:${item.id}`}>what it could be</AskRow>
          </>
        )}
      </div>
      {naming && (
        <BookPicker
          title="Which book is it?"
          start={item.label ?? ''}
          onClose={() => setNaming(false)}
          onPick={(book) => {
            setNaming(false);
            void answer(api.accept(item.id, book.raw), `${book.title} added`);
          }}
        />
      )}
    </main>
  );
}

// ------------------------------------------------------------------------------- lent out

export function LentScreen({ library }: { library: Library }) {
  const lent = library.lent;
  const out = library.data.copies.filter((c) => c.status === 'out');
  const homeless = library.aside.filter((c) => c.status === 'on_shelf');
  const missing = library.data.copies.filter((c) => c.status === 'missing');
  const row = (list: typeof out) =>
    list.flatMap((copy) => {
      const book = library.book(copy.work);
      return book ? [<BookRow key={copy.id} book={book} copy={copy} />] : [];
    });
  return (
    <main>
      <TopBar title="Off the shelves" back="/more" />
      <div className="page">
        {!lent.length && !out.length && !missing.length && !homeless.length && <Empty title="Everything is where it belongs">
          <p>What you lend out or take off the shelf is listed here until it is back.</p>
        </Empty>}
        {homeless.length > 0 && <Section title="No place yet">{row(homeless)}</Section>}
        {lent.length > 0 && <Section title="Lent out">{row(lent.map((l) => l.copy))}</Section>}
        {out.length > 0 && <Section title="Somewhere in the house">{row(out)}</Section>}
        {missing.length > 0 && <Section title="Not seen in the last scan">{row(missing)}</Section>}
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

