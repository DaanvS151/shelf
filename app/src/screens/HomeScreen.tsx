/** A bookcase in its room, search, and every way to the books. */
import { ChevronDown, ChevronRight, Search, Settings, X } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { AddBook } from '../components/AddBook';
import { AsideRow } from '../components/AsideRow';
import { BookRow, Empty, GhostRow, howSure, Link, PlaceLine, Section } from '../components/Bits';
import { Host } from '../components/Faces';
import { Hero } from '../components/Hero';
import { SeriesFound, WishHeart } from '../components/Lacking';
import { MyLists } from '../components/MyLists';
import { Reading } from '../components/Reading';
import { ShelfRow } from '../components/ShelfRow';
import { Spine } from '../components/Spine';
import * as Art from '../components/TileArt';
import { toast } from '../components/Toasts';
import { AllOfThem, Taken, useNext, WhatNext } from '../components/WhatNext';
import { sortable, type Book, type Found, type Hit, type Library, type Place } from '../data/library';
import type { Item, Series, Volume } from '../data/types';
import { useStore } from '../data/store';
import { bounds, sizeOf } from '../lib/geometry';
import { useSideways, useSize, useTall } from '../lib/hooks';
import { nameOf, persona, useRoom } from '../lib/persona';
import { useAnswerWaits } from '../lib/talk';
import { go, note, push, type Route } from '../lib/router';
import { wished } from '../lib/wishes';
import { listsFor } from '../lib/lists';
import { brief, capital, plural, theSeries, volumeNumber } from '../lib/text';
import { goesOn, isDue, putAway, takenOf } from '../lib/whatnext';
import '../styles/tiles.css';

export function HomeScreen({ library, route }: { library: Library; route: Route }) {
  const { online, waiting } = useStore();
  const [text, setText] = useState(route.query.get('q') ?? '');
  const [at, setAt] = useState(route);
  if (at !== route) {
    // The tab was tapped, or somebody went back: show what the address says.
    setAt(route);
    setText(route.query.get('q') ?? '');
  }
  /** Whether the search has a step of its own in the history, for back to end it. */
  const stepped = useRef(false);
  const wanted = useDeferredValue(text);
  const field = useRef<HTMLInputElement>(null);
  const found = useMemo(() => library.find(wanted, MOST), [library, wanted]);
  const searching = Boolean(text.trim() && wanted.trim()); // home stays until there is something to show
  const tall = useTall();
  const rooms = library.data.units.length > 0 && !searching;

  useEffect(() => void (stepped.current = route.query.has('q')), [route]);
  useEffect(() => {
    (text && !stepped.current ? push : note)(text ? `/?q=${encodeURIComponent(text)}` : '/');
    if (text) stepped.current = true;
  }, [text]);
  useEffect(() => {
    // Ready before the first letter, but not while the screen is still coming in.
    const timer = setTimeout(() => library.prepare(), 600);
    return () => clearTimeout(timer);
  }, [library]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== field.current) {
        e.preventDefault();
        field.current?.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className="home" style={{ '--tall': `${tall}px` } as CSSProperties}>
      <header className={`wall${searching ? ' wall--slim' : rooms ? ' wall--room' : ''}`}>
        {!searching && (
          <div className="wall__top">
            <h1>{library.data.library.name}</h1>
            <Link to="/more" className="wall__settings">
              <Settings aria-hidden /> Settings
            </Link>
          </div>
        )}
        {rooms && <Hero library={library} />}
        <div className="wall__search">
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              field.current?.blur();
              const [first, second] = found.hits;
              if (first?.kind === 'book' && !second && !found.perhaps) go(`/book/${first.book.work.id}`);
            }}
          >
            <Search aria-hidden />
            <input
              ref={field}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Title, author or series"
              aria-label="Search the library"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {searching && (
              <button type="button" aria-label="Clear" onClick={() => (setText(''), field.current?.focus())}>
                <X />
              </button>
            )}
          </form>
        </div>
      </header>
      {!online && (
        <p className="offline">
          No connection. {waiting ? `${plural(waiting, 'change')} will be sent later.` : 'Everything here still works.'}
        </p>
      )}
      {searching ? <Results library={library} found={found} text={wanted.trim()} /> : <Front library={library} />}
    </main>
  );
}

// ------------------------------------------------------------------------------- results

const MOST = 60; // hits on the screen; nobody looks further

/** Which volume each book is, when more of its series was found: then that tells them apart. */
function numbersOf(library: Library, hits: Hit[]): Map<Book, number> {
  const parts = hits.flatMap((hit): { series: Series; book?: Book; volume?: Volume }[] => {
    if (hit.kind === 'missing') return [{ series: hit.series, volume: hit.volume }];
    if (hit.kind !== 'book') return [];
    return library.seriesWith(hit.book.work.id).map((series) => ({ series, book: hit.book, volume: series.volumes.find((v) => v.work === hit.book.work.id) }));
  });
  const out = new Map<Book, number>();
  for (const { series, book, volume } of parts) {
    const together = parts.filter((p) => p.series === series).length > 1;
    if (book && together && volume?.number !== undefined && !volume.extra) out.set(book, volume.number);
  }
  return out;
}

/** Where to go from a search, whatever it found. Asking is the main one when that was nothing. */
function WaysOn({ library, text, main }: { library: Library; text: string; main?: boolean }) {
  const [adding, setAdding] = useState(false);
  const soft = main ? 'button button--soft' : 'chip';
  return (
    <>
      <p className={main ? 'buttons' : 'chips'}>
        <Link className={main ? 'button' : 'chip'} to={`/ask?q=${encodeURIComponent(text)}`}>
          Ask {nameOf(persona.room)}
        </Link>
        <Link className={soft} to={`/wishes?add=${encodeURIComponent(text)}`}>
          Wish list
        </Link>
        <button type="button" className={soft} onClick={() => setAdding(true)}>
          Add a book
        </button>
      </p>
      {adding && <AddBook library={library} title={text} onClose={() => setAdding(false)} />}
    </>
  );
}

/** A long run of volumes that aren't here is folded, for what comes after it… */
const FEW = 3;
/** …until somebody wants to see it; kept for when they come back from one of them. */
let unfolded = '';

/** Drawn again when there are other hits, not with every letter. */
const Results = memo(function Results({ library, found: { hits: all, perhaps, series }, text }: { library: Library; found: Found; text: string }) {
  const [open, setOpen] = useState(unfolded);
  const unknown = library.unread.length;
  const lists = useMemo(() => listsFor(text, library), [text, library]);
  const ways = lists.length > 0 && (
    <div className="wides">
      {lists.map(({ name, line, to }) => (
        <Link key={to} to={to} className="wide">
          <span>
            {name} <small>{line}</small>
          </span>
          <ChevronRight aria-hidden />
        </Link>
      ))}
    </div>
  );
  // What is missing from the series they typed stands together, on the card of that series.
  const hits = series ? all.filter((hit) => !(hit.kind === 'missing' && hit.series === series)) : all;
  // The list they asked for is the answer; what only comes close to its name is no use next to it.
  if (ways && (perhaps || !all.length)) return <div className="results">{ways}</div>;
  if (!all.length) {
    return (
      <Empty title={text.length > 40 ? 'Nothing found for all of this' : `Nothing found for “${text}”`}>
        {unknown > 0 && (
          <p>
            {plural(unknown, 'book')} here {unknown === 1 ? "isn't" : "aren't"} recognised yet, so it may be {unknown === 1 ? 'that one' : 'one of those'}.
          </p>
        )}
        <WaysOn library={library} text={text} main />
      </Empty>
    );
  }
  const numbered = numbersOf(library, all);
  const lacking = hits.filter((hit) => hit.kind === 'missing');
  const missing = new Set(lacking.map((hit) => sortable(hit.volume.title)));
  const oneSeries = lacking.length > 1 && new Set(lacking.map((hit) => hit.series)).size === 1; // then they said which one
  const end = hits.findLastIndex((hit) => hit.kind !== 'missing') + 1 + FEW;
  const folded = open === text || hits.length < end + FEW ? 0 : hits.length - end;
  // A book that is called what they typed comes before the series of that name.
  const named = series && hits[0]?.kind === 'book' && sortable(hits[0].book.work.title) === sortable(text) ? hits[0].book : undefined;
  const card = series && <SeriesFound key={series.id} library={library} series={series} />;
  const isPart = (book: Book) => Boolean(series && library.seriesWith(book.work.id).includes(series));
  return (
    <div className="results">
      {ways}
      {!named && card}
      {perhaps && <h2 className="results__perhaps">Perhaps {hits.length > 1 ? 'one of these' : 'this one'}</h2>}
      {hits.slice(0, hits.length - folded).map((hit) => {
        if (hit.kind === 'book') {
          const row = <BookRow key={hit.book.work.id} book={hit.book} number={numbered.get(hit.book)} why={hit.holds || !isPart(hit.book) ? hit.why : undefined} />;
          return hit.book === named ? [row, card] : row;
        }
        if (hit.kind === 'missing') {
          const n = hit.volume.number;
          return (
            <div key={`${hit.series.id}-${hit.volume.title}`} className="volume">
              <GhostRow
                title={hit.volume.title}
                line={`${wished(library, hit.volume) ? 'On the wish list' : 'Not here'}, ${n !== undefined ? `number ${volumeNumber(n)}${oneSeries ? '' : ` of ${theSeries(hit.series.name)}`}` : `part of ${theSeries(hit.series.name)}`}`}
                volume={hit.volume.title}
                // In a long series it stays where it was tapped.
                onClick={() => go(`/series/${hit.series.id}`, { level: `[data-volume=${JSON.stringify(hit.volume.title)}]` })}
              />
              <WishHeart library={library} series={hit.series} volume={hit.volume} />
            </div>
          );
        }
        if (hit.kind === 'wish') {
          if (missing.has(sortable(hit.wish.title))) return null; // it is there already, with its series
          return <GhostRow key={hit.wish.id} title={hit.wish.title} line={['On the wish list', ...(hit.wish.authors ?? [])].join(' · ')} onClick={() => go('/wishes')} />;
        }
        const title = library.titleOf(hit.item);
        return (
          <Link key={hit.item.id} to={`/item/${hit.item.id}`} className="bookrow">
            <span className="bookrow__spine">
              <Spine item={hit.item} title={title} scale={Math.min(68 / sizeOf(hit.item)[1], 46 / sizeOf(hit.item)[0])} />
            </span>
            <span className="bookrow__text">
              <b>{title}</b>
              {hit.why && <span className="bookrow__why">{hit.why}</span>}
              <span>{hit.item.kind === 'prop' ? `Ornament${hit.more ? `, with ${hit.more} more like it` : ''}` : howSure(hit.item)}</span>
              <PlaceLine item={hit.item} />
            </span>
          </Link>
        );
      })}
      {folded > 0 && (
        <button type="button" className="results__more" onClick={() => setOpen((unfolded = text))}>
          {folded} more that you don't have <ChevronDown aria-hidden />
        </button>
      )}
      {hits.length === MOST && !folded && <p className="hint gap-above">These are the first {MOST}. Type one more word to find the right one.</p>}
      <div className="results__on">
        <p className="hint">Not the one you mean?</p>
        <WaysOn library={library} text={text} />
      </div>
    </div>
  );
});

// ------------------------------------------------------------------ walking along the shelves

/** Shelves in walking order, starting with a different well-photographed one every day. */
function useWalk(library: Library): Place[] {
  return useMemo(() => {
    const worth = [...library.shelves.values()].filter((p) => {
      const items = library.itemsOn(p.shelf.id);
      const sharp = items.filter((i) => i.kind === 'book' && !i.far).length;
      return sharp >= 5 && sharp >= items.length * 0.4;
    });
    const all = worth.length ? worth : [...library.shelves.values()].filter((p) => library.itemsOn(p.shelf.id).length > 2);
    if (!all.length) return [];
    const today = Math.floor(Date.now() / 86_400_000) % all.length;
    return [...all.slice(today), ...all.slice(0, today)];
  }, [library]);
}

/** How many shelves of the walk have been drawn; kept for when somebody comes back from a book. */
let reached = 2;

function Walk({ library }: { library: Library }) {
  const walk = useWalk(library);
  const [ref, { width, height }, box] = useSize<HTMLDivElement>();
  const [shown, setShown] = useState(reached);
  const keep = useSideways('walk', box, height > 0);
  const [picked, setPicked] = useState<string>();
  /** One shelf more when the end comes near; a wide screen starts with room for several. */
  const goOn = useCallback(() => {
    const row = box.current;
    if (row && height && shown < walk.length && row.scrollLeft + 2 * width > row.scrollWidth) setShown((reached = shown + 1));
  }, [box, width, height, shown, walk]);
  useEffect(goOn, [goOn]);
  if (!walk.length) return null;
  const tallest = Math.min(330, Math.max(...walk.map((p) => span(p)[1])));
  const scale = height ? (height - 14) / tallest : 0.6;
  const open = (item: Item, from: HTMLElement) => {
    setPicked(item.id);
    const book = library.bookOf(item);
    setTimeout(() => (book ? go(`/book/${book.work.id}?copy=${item.copy}`, { from }) : go(`/item/${item.id}`)), 110);
  };
  return (
    <Section title="Look along your shelves">
      <div
        className="walk"
        ref={ref}
        onScroll={(e) => {
          keep(e);
          goOn();
        }}
      >
        {walk.slice(0, shown).map((place, n) => (
          <figure key={place.shelf.id} className="walk__shelf">
            <ShelfRow library={library} place={place} scale={scale} headroom={tallest} picked={picked} onPick={open} eager={!n} />
            <figcaption>
              <Link to={`/shelf/${place.shelf.id}`}>
                {/* As in `placeLine`: a shelf has one name everywhere. */}
                {place.room.name}
                <span> · {brief(place.shelf.name) || place.unit.name}</span>
              </Link>
            </figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}

function span(place: Place): [width: number, height: number] {
  const [x0, y0, x1, y1] = bounds(place.shelf.polygon);
  return [x1 - x0, y1 - y0];
}

// ------------------------------------------------------------------------------- the rest

/** Puts the three away. There is a tile for them, and they come back by themselves once a book is finished. */
function PutAway({ onPut }: { onPut: () => void }) {
  const put = (away: boolean) => {
    putAway(away);
    onPut();
  };
  return (
    <button
      type="button"
      className="round"
      aria-label="Put What next? away"
      onClick={() => {
        put(true);
        toast('You can still find this under “What shall I read next?”', { action: { label: 'Undo', run: () => put(false) } });
      }}
    >
      <X />
    </button>
  );
}

/** What people come for, in the words they would use. Everything the app can do is one tap from here. */
const TODO: [to: string, name: string, art: ComponentType][] = [
  ['/find', 'Find a book on the shelf', Art.FindArt],
  ['/lens', 'Do I have this book?', Art.HaveArt],
  ['/next', 'What shall I read next?', Art.NextArt],
  ['/scan', 'Scan my shelves', Art.ScanArt],
];
const BROWSE: [to: string, name: string, art: ComponentType][] = [
  ['/genres', 'Genres', Art.GenresArt],
  ['/popups', 'Pop-up books', Art.PopUpsArt],
  ['/surprise', 'Surprise me', Art.SurpriseArt],
  ['/blind', 'Blind date', Art.BlindArt],
  ['/colours', 'By colour', Art.ColoursArt],
  ['/years', 'Through time', Art.YearsArt],
];

function Tiles({ library }: { library: Library }) {
  const [adding, setAdding] = useState(false);
  const room = useRoom();
  const answer = useAnswerWaits('talk');
  const tile = ([to, name, Picture]: (typeof TODO)[number]) => (
    <Link key={to} to={to} className="tile">
      <Picture />
      <span>{name}</span>
    </Link>
  );
  return (
    <>
      <nav className="tiles" aria-label="What you can do">
        {TODO.slice(0, 3).map(tile)}
        <Link to="/ask" className={`tile${answer ? ' has-answer' : ''}`}>
          <Host room={room} size={46} />
          <span>{answer ? `${capital(nameOf(room))} answered` : `Ask ${nameOf(room)}`}</span>
        </Link>
        {TODO.slice(3).map(tile)}
        <button type="button" className="tile" onClick={() => setAdding(true)}>
          <Art.AddArt />
          <span>Add a book</span>
        </button>
      </nav>
      {adding && <AddBook library={library} onClose={() => setAdding(false)} />}
      {library.owned.length > 0 && (
        <Section title="Look around">
          <nav className="tiles tiles--small" aria-label="Look around">
            {BROWSE.map(tile)}
          </nav>
        </Section>
      )}
      <Section title="My lists" more={<Link to="/books">All {plural(library.owned.length, 'book')}</Link>}>
        <MyLists library={library} />
      </Section>
    </>
  );
}

/** The tiles; then what is going on now, and the shelves to walk along. */
function Front({ library }: { library: Library }) {
  const [, look] = useState(0);
  const again = () => look((n) => n + 1);
  const next = useNext(library, isDue(library));
  useEffect(() => goesOn(library));
  const questions = library.questions;
  if (!library.data.units.length && !library.owned.length) {
    return (
      <Empty title="Nothing on the shelves yet">
        <p>Take one photo of a whole bookcase, and I'll start reading the spines.</p>
        <p className="buttons">
          <Link className="button" to="/places/new">
            Add a bookcase
          </Link>
        </p>
      </Empty>
    );
  }
  const taken = takenOf(library);
  const underway = taken ? [taken, ...library.underway.filter((book) => book !== taken)] : library.underway;
  const aside = library.aside;
  const above = [...underway, ...(next?.three ?? []).map(({ book }) => book)];
  const others = aside.filter((copy) => !above.some((book) => book.copies.includes(copy))); // a book stands here once
  return (
    <div className="page">
      <Tiles library={library} />

      <Reading library={library} />

      {questions.length > 0 && (
        <Link to="/review" className="ask">
          <span className="ask__spines" aria-hidden>
            {questions.slice(0, 4).map((i) => (
              <Spine key={i.id} item={i} title={i.label ?? ''} scale={0.2} />
            ))}
          </span>
          <span className="ask__text">
            <b>{plural(questions.length, 'book')} to check</b>
            <span>{questions.length === 1 ? 'I think I know the title. Is it right?' : 'I think I know the titles. Are they right?'}</span>
          </span>
          <ChevronRight aria-hidden />
        </Link>
      )}

      {underway.length > 0 && (
        <Section title="You are reading">
          <ul>
            {underway.map((book) => {
              const out = aside.find((copy) => book.copies.includes(copy));
              return book === taken ? (
                <li key={book.work.id}>
                  <Taken library={library} book={book} onChange={again} />
                </li>
              ) : out ? (
                <AsideRow key={book.work.id} library={library} copy={out} />
              ) : (
                <li key={book.work.id} className="volume">
                  <BookRow book={book} />
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {next && (
        <Section
          title="What next?"
          more={
            <span className="whatnext__ways">
              <AllOfThem library={library} next={next} />
              <PutAway onPut={again} />
            </span>
          }
        >
          <WhatNext library={library} next={next} onChange={again} />
        </Section>
      )}

      {others.length > 0 && (
        <Section title="Lent out and away" more={others.length > 3 && <Link to="/lent">All {aside.length}</Link>}>
          <ul>
            {others.slice(0, 3).map((copy) => (
              <AsideRow key={copy.id} library={library} copy={copy} />
            ))}
          </ul>
        </Section>
      )}

      <Walk library={library} />

    </div>
  );
}
