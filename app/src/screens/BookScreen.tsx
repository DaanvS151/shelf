/** One book: where it is, what it is about, and what you can do with it. */
import { ArrowUpFromLine, Box as Cube, Camera, Check, ChevronDown, ChevronRight, HandHeart, MoreVertical, Move, Star, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from '../api';
import { About } from '../components/About';
import { AskRow } from '../components/AskRow';
import { BookPicker, ShelfPicker } from '../components/Pickers';
import { copiesOf, Empty, Link, partOfWork, Section, statusLine, TopBar, VolumeShelf } from '../components/Bits';
import { BookCover, letters } from '../components/Cover';
import { Held } from '../components/Held';
import { isThere, Neighbours } from '../components/Neighbours';
import { PlaceLink } from '../components/PlaceLink';
import { PlacePhoto } from '../components/PlacePhoto';
import { ReadWhen } from '../components/ReadWhen';
import { Sheet } from '../components/Sheet';
import { SlipsInBook } from '../components/Slips';
import { Reached, StoryChips } from '../components/SoFar';
import { Spine } from '../components/Spine';
import { toast } from '../components/Toasts';
import type { Book, Library } from '../data/library';
import { change } from '../data/store';
import { heldIn } from '../data/types';
import type { Candidate, Copy, Id, Item, ReadStatus, Series, Work } from '../data/types';
import { useLoad } from '../lib/hooks';
import { borrowers, lendTo, putBack, putOn, takeOut } from '../lib/placing';
import { saying } from '../lib/reading';
import { go, goBack } from '../lib/router';
import { isUnderway } from '../lib/story';
import { capital, numbers, plural, shelfFirst, volumeNumber, when, whoIs } from '../lib/text';
import { writtenBy } from '../lib/written';

const LANGUAGES = new Intl.DisplayNames('en', { type: 'language' });
const ABOUT_BY: Record<string, string> = { model: 'Written by AI', written: 'Written by AI' };
/** The reader wrote the code down; for a dictionary that can be "en/af", which DisplayNames refuses. */
const language = (code: string) =>
  code
    .split(/[^a-z-]+/i)
    .flatMap((c) => {
      try {
        return LANGUAGES.of(c) ?? [];
      } catch {
        return [];
      }
    })
    .join(' and ');

/** "Miss Marple, number 11"; of a volume that holds more of them, "numbers 1 to 3". Not when it holds other things too. */
function partOf(series: Series, [work, ...inside]: Id[]): string {
  const isIn = (w: Id) => series.volumes.some((v) => heldIn(v) === w);
  if (!isIn(work) && !inside.every(isIn)) return series.name;
  const held = series.volumes.flatMap((v) => ([work, ...inside].includes(heldIn(v) ?? '') && !v.extra && v.number !== undefined ? [v.number] : []));
  return held.length ? `${series.name}, ${held.length > 1 ? 'numbers' : 'number'}\u00a0${numbers(held)}` : series.name;
}

/** Of a work in many parts, how many are listed at first. */
const FEW = 4;

export function BookScreen({ library, id, copyId }: { library: Library; id: string; copyId?: string }) {
  // It turned out to be another book, or that was taken back: this is still the page of this copy.
  const asked = library.copies.get(copyId ?? '');
  const book = library.book(asked && asked.work !== id && !asked.contents?.includes(id) ? asked.work : id);
  const [open, setOpen] = useState<'lend' | 'move' | 'menu' | 'wrong' | 'history'>();
  /** How each copy was found on opening its page. */
  const [came] = useState(() => new Map<Id, boolean>());
  const [allCopies, setAllCopies] = useState(false);
  if (!book) {
    return (
      <main>
        <TopBar />
        <Empty title="This book isn't in the library any more" />
      </main>
    );
  }
  const { work } = book;
  const copy = book.copies.find((c) => c.id === copyId) ?? book.copies.find((c) => library.placeOf(c)) ?? book.copies[0];
  const item = copy && library.placeOf(copy);
  const inside = copy && copy.work !== work.id ? library.book(copy.work) : undefined;
  /** Of what is written with each copy, only what tells them apart. */
  const differs = (of: (c: Copy) => string | undefined) => (new Set(book.copies.map(of)).size > 1 ? of : () => undefined);
  const roomOf = differs((c) => library.placeOf(c)?.where.room);
  const publisherOf = differs((c) => c.publisher);
  const copies = [...book.copies].sort((a, b) => (a.volume ?? '').localeCompare(b.volume ?? '', 'en', { numeric: true }));
  const shown = allCopies || copies.length <= FEW + 1 ? copies : copies.filter((c, n) => n < FEW || c === copy);
  const facts = [
    partOfWork(book, copy),
    work.year && String(work.year),
    copy?.publisher,
    copy?.language && copy.language !== 'en' && language(copy.language),
    book.copies.length > 1 && !partOfWork(book, copy) && copiesOf(book),
  ].filter(Boolean);

  const correct = async ({ title, raw }: Candidate) => {
    if (!copy) return;
    const { work: was, authors } = library.book(copy.work)!;
    setOpen(undefined);
    const answer = await change({ kind: 'correct', copy: copy.id, book: raw });
    if (!answer) return void toast('I correct it as soon as there is a connection');
    if (!answer.ok) return; // it has been said why
    const other = answer.work !== was.id && { work_id: was.id };
    const before = { source: 'manual', title: was.title, subtitle: was.subtitle, authors: authors.map((a) => a.name), ...other };
    toast(`Corrected to ${title}`, { action: { label: 'Undo', run: () => void change({ kind: 'correct', copy: copy.id, book: before }) } });
    if (other) go(`/book/${String(answer.work)}?copy=${copy.id}`, { replace: true });
  };
  const move = (shelf: Id) => {
    setOpen(undefined);
    putOn(library, copy!, shelf);
  };
  /** An omnibus belongs to the series of what is in it. */
  const works = [work.id, ...((!inside && copy?.contents) || [])];
  const series = [...new Set(works.flatMap((w) => library.seriesWith(w)))];
  /** Without a place it can't be taken from there, or go back to it. */
  const homeless = copy && !item && (copy.status === 'on_shelf' || copy.status === 'out');
  /** What isn't on its shelf is mostly here to go back, so then the buttons come first. They don't jump from under a finger when that changes. */
  if (copy && !came.has(copy.id)) came.set(copy.id, copy.status === 'lent' || copy.status === 'out' || Boolean(homeless));
  const isAway = copy && came.get(copy.id);
  const undoable = (text: string, what: Parameters<typeof change>[0], undo?: Parameters<typeof change>[0]) => {
    void change(what);
    toast(text, undo && { action: { label: 'Undo', run: () => void change(undo) } });
  };

  const actions = copy && (
    <div className="actions">
      {homeless ? (
        <button type="button" className="is-main" onClick={() => setOpen('move')}>
          <Move aria-hidden />
          Put it on a shelf
        </button>
      ) : copy.status === 'on_shelf' ? (
        <button type="button" onClick={() => takeOut(library, copy)}>
          <ArrowUpFromLine aria-hidden />
          Take out
        </button>
      ) : (
        <button type="button" className="is-main" onClick={() => putBack(library, copy)}>
          <Undo2 aria-hidden />
          It's back
        </button>
      )}
      {(copy.status === 'on_shelf' || copy.status === 'out') && (
        <button type="button" onClick={() => setOpen('lend')}>
          <HandHeart aria-hidden />
          Lend
        </button>
      )}
      {!homeless && (
        <button type="button" onClick={() => setOpen('move')}>
          <Move aria-hidden />
          Move
        </button>
      )}
      {item && (
        <button type="button" onClick={() => go(`/explore?item=${item.id}`)}>
          <Cube aria-hidden />
          In 3D
        </button>
      )}
    </div>
  );

  return (
    <main className="book">
      <div className="wall wall--book">
        <TopBar>
          <button type="button" className="round" aria-label="More" onClick={() => setOpen('menu')}>
            <MoreVertical />
          </button>
        </TopBar>
        <div className="book__head">
          <div className="book__holds">
            <Held key={copy?.id ?? work.id} book={book} item={item} />
            <SlipsInBook library={library} copy={copy?.id} />
          </div>
          <div className="book__name">
            <h1 style={{ '--letters': letters(work.title) } as CSSProperties}>{work.title}</h1>
            {work.subtitle && <p className="book__subtitle">{work.subtitle}</p>}
            <p className="book__by">
              {book.authors.map((a, n) => (
                <span key={a.id}>
                  {n > 0 && ', '}
                  <Link to={`/author/${a.id}`}>{a.name}</Link>
                </span>
              ))}
            </p>
            <p className="book__facts">{facts.join(' · ')}</p>
            {series[0] && (
              <p className="book__by">
                <Link to={`/series/${series[0].id}`}>{partOf(series[0], works)}</Link>
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="page">
        {copy ? (
          <Whereabouts copy={copy} item={item} inside={inside} />
        ) : (
          <Empty title="Not on your shelves">
            <p>I know this title, but you don't have the book.</p>
          </Empty>
        )}

        {isAway && actions}

        {work.about && (
          <Section title="About the book">
            <About text={work.about} lines={6} source={ABOUT_BY[work.aboutBy ?? ''] ?? 'From Open Library'} />
          </Section>
        )}

        <Yours library={library} book={book} />

        {!isAway && actions}

        <AskRow about={`book:${work.id}`} />

        {(copy?.contents?.length ?? 0) > 0 && !inside && (
          <Section title="In this volume">
            <ul className="contents">
              {copy!.contents!.map((w) => (
                <li key={w}>
                  <Link to={`/book/${w}`}>{library.works.get(w)?.title}</Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {copy && <Spot library={library} work={work} copy={copy} item={item} />}

        {book.copies.length > 1 && (
          <Section title={copiesOf(book)}>
            <div className="copies">
              {shown.map((c) => {
                const place = library.placeOf(c);
                const away = statusLine(c);
                const shelf = place && (capital(shelfFirst(place.where.shelf)) || place.where.unit);
                return (
                  <Link key={c.id} replace to={`/book/${work.id}?copy=${c.id}`} className={c === copy ? 'is-here' : ''}>
                    {place && <Spine item={place} title={work.title} scale={0.3} />}
                    <span>
                      {[partOfWork(book, c), roomOf(c), away ?? shelf ?? 'No place yet'].filter(Boolean).join(' · ')}
                      <small>{[away ? shelf : capital(place?.where.spot ?? ''), publisherOf(c)].filter(Boolean).join(' · ')}</small>
                    </span>
                  </Link>
                );
              })}
            </div>
            {shown.length < copies.length && (
              <button type="button" className="textlink" onClick={() => setAllCopies(true)}>
                Show all {copies.length}
              </button>
            )}
          </Section>
        )}

        {series.map((series) => {
          const volume = series.volumes.find((v) => v.work === work.id);
          const main = series.volumes.filter((v) => !v.extra);
          const have = main.filter(heldIn).length;
          return (
            <Link key={series.id} to={`/series/${series.id}`} className="seriescard">
              <VolumeShelf library={library} series={series} limit={16} />
              <b>{series.name}</b>
              <span>
                {volume?.number !== undefined && !volume.extra && `Number ${volumeNumber(volume.number)}. `}
                {have === main.length ? 'You have them all.' : `You have ${have} of ${main.length}.`}
              </span>
            </Link>
          );
        })}

        {book.authors.slice(0, 2).map((author) => {
          const { books } = writtenBy(library, author.id);
          const others = books.filter((b) => b.work.id !== work.id && b !== inside);
          if (!author.bio && !others.length) return null;
          return (
            <Section key={author.id} title={author.name} more={others.length > 0 && <Link to={`/author/${author.id}`}>All {books.length}</Link>}>
              {author.bio && <About text={author.bio} lines={4} source="From Open Library" />}
              {others.length > 0 && (
                <div className="covers">
                  {others.slice(0, 10).map((b) => (
                    <Link key={b.work.id} to={`/book/${b.work.id}`} aria-label={b.work.title}>
                      <BookCover book={b} width={84} />
                    </Link>
                  ))}
                </div>
              )}
            </Section>
          );
        })}
      </div>

      {open === 'lend' && copy && <Lend library={library} copy={copy} onClose={() => setOpen(undefined)} />}
      {open === 'move' && copy && (
        <ShelfPicker
          library={library}
          title={copy.status === 'lent' ? 'Where does it belong?' : homeless ? 'Where does it stand?' : 'Where does it stand now?'}
          at={item?.shelf}
          onClose={() => setOpen(undefined)}
          onPick={move}
        />
      )}
      {open === 'wrong' && copy && (
        <BookPicker
          title="Which book is it?"
          start={(inside ?? book).work.title}
          by={(inside ?? book).authors.map((a) => a.name).join(' & ')}
          onClose={() => setOpen(undefined)}
          onPick={(candidate) => void correct(candidate)}
        />
      )}
      {open === 'history' && copy && <History copy={copy} onClose={() => setOpen(undefined)} />}
      {open === 'menu' && (
        <Sheet title={work.title} onClose={() => setOpen(undefined)}>
          <div className="menu">
            {copy && (
              <>
                <button type="button" onClick={() => setOpen('wrong')}>
                  Correct the title or author
                </button>
                <button type="button" onClick={() => setOpen('history')}>
                  Where it has been
                </button>
                <button
                  type="button"
                  className="is-bad"
                  onClick={() => {
                    setOpen(undefined);
                    undoable(`${work.title} is out of the library`, { kind: 'remove', copy: copy.id }, { kind: 'restore', copy: copy.id });
                    goBack();
                  }}
                >
                  We don't have this any more
                </button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** The photo it stands on, what is beside it there, and the way to look for it. */
function Spot({ library, work: { id, title }, copy, item }: { library: Library; work: Work; copy: Copy; item?: Item }) {
  const unit = item && library.shelves.get(item.shelf)?.unit;
  const sought = copy.status === 'on_shelf' || copy.status === 'missing';
  if (!item && !sought) return null;
  return (
    <div className="spot">
      {item && unit && <PlacePhoto item={item} unit={unit} near={isThere(item)} alt={`${title} on the shelf`} />}
      {item && <Neighbours library={library} item={item} />}
      {sought && (
        <Link className="where__find" to={`/lens?find=${id}&copy=${copy.id}`}>
          <Camera aria-hidden />
          <span>
            Find it with the camera
            <small>{item ? 'It lights up on your photo' : "Photograph a shelf and see if it's there"}</small>
          </span>
          <ChevronRight aria-hidden />
        </Link>
      )}
    </div>
  );
}

function Whereabouts({ copy, item, inside }: { copy: Copy; item?: Item; inside?: Book }) {
  const away = statusLine(copy);
  return (
    <section className="where">
      {away && <p className="where__away">{away}</p>}
      {inside && (
        <p className="where__inside">
          Part of <Link to={`/book/${inside.work.id}?copy=${copy.id}`}>{inside.work.title}</Link>
        </p>
      )}
      {item ? (
        <>
          <PlaceLink item={item} belongs={Boolean(away) && copy.status !== 'missing'} />
          {!item.box && item.where.shelf && <p className="hint">Photograph this shelf again, and I'll know its exact spot.</p>}
        </>
      ) : (
        copy.status === 'on_shelf' && <p>No place yet. Put it on a shelf, or scan the shelf it stands on.</p>
      )}
      {copy.status === 'missing' && !item && <LastSeen key={copy.id} copy={copy} />}
    </section>
  );
}

/** A missing book stands nowhere, but it stood somewhere. */
function LastSeen({ copy }: { copy: Copy }) {
  const { data } = useLoad(() => api.history(copy.id), [copy.id]);
  const last = data?.find((e) => e.unit || e.shelf);
  return last && <p>It last stood here: {[shelfFirst(last.shelf ?? ''), last.unit].filter(Boolean).join(', ')}.</p>;
}

const STATUSES: [ReadStatus, string][] = [
  ['want', 'Want to read'],
  ['reading', 'Reading'],
  ['read', 'Read'],
  ['abandoned', 'Gave up'],
  ['not_for_me', 'Not for me'],
  ['unread', 'Not read'],
];

/** Three answers at first. The rest, with stars and notes, is there once you said something, or by the arrow. */
function Yours({ library, book }: { library: Library; book: Book }) {
  const mine = library.reading(book.work.id);
  const others = library.data.people.filter((p) => p.id !== library.data.me);
  const [typed, setTyped] = useState<string>(); // until it is saved; otherwise the field shows what is known, also from another phone
  const work = book.work.id;
  const [open, setOpen] = useState(false);
  if (!open && ((mine?.status ?? 'unread') !== 'unread' || mine?.rating || mine?.notes)) setOpen(true); // and it stays, also when you take that back
  // Kept after a pause in typing, and on the way out: the phone's back button doesn't blur the field.
  const save = useRef(() => {});
  save.current = () => {
    if (typed === undefined) return;
    if (typed !== (mine?.notes ?? '')) void change({ kind: 'reading', work, notes: typed });
    setTyped(undefined);
  };
  useEffect(() => {
    const pause = setTimeout(() => save.current(), 1200);
    return () => clearTimeout(pause);
  }, [typed]);
  useEffect(() => {
    const leave = () => save.current();
    addEventListener('pagehide', leave);
    return () => {
      removeEventListener('pagehide', leave);
      leave();
    };
  }, []);
  return (
    <section aria-label="You and this book">
      <div className={`choice ${open ? 'choice--threes' : 'choice--first'}`} role="group" aria-label="Have you read it?">
        {(open ? STATUSES : STATUSES.slice(0, 3)).map(([status, label]) => (
          <button
            key={status}
            type="button"
            aria-pressed={(mine?.status ?? 'unread') === status}
            onClick={() => void change({ kind: 'reading', work, ...saying(mine, status) })}
          >
            {label}
          </button>
        ))}
        {!open && (
          <button type="button" aria-label="Stars, notes and more" aria-expanded={false} onClick={() => setOpen(true)}>
            <ChevronDown aria-hidden />
          </button>
        )}
      </div>
      {(mine?.status === 'read' || mine?.status === 'reading') && (
        <div className="readfacts">
          <ReadWhen mine={mine} />
          {isUnderway(book) && <Reached mine={mine} />}
        </div>
      )}
      <StoryChips library={library} book={book} />
      {open && (
        <>
          <div className="stars" role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={plural(n, 'star')}
                aria-pressed={(mine?.rating ?? 0) >= n}
                onClick={() => void change({ kind: 'reading', work, rating: mine?.rating === n ? 0 : n })}
              >
                <Star />
              </button>
            ))}
          </div>
          <textarea
            id="notes"
            value={typed ?? mine?.notes ?? ''}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={() => save.current()}
            placeholder="Notes to yourself"
            aria-label="Your notes"
            rows={2}
          />
        </>
      )}
      {others.flatMap((person) => {
        const state = library.reading(work, person.id);
        if (!state?.status || state.status === 'unread') return [];
        const label = { want: 'wants to read it', reading: 'is reading it', read: 'has read it', abandoned: 'gave up on it', not_for_me: 'says it’s not for them' }[state.status];
        return [
          <p key={person.id} className="others">
            <Check aria-hidden />
            {person.name} {label}
            {state.rating ? ` and gave it ${plural(state.rating, 'star')}` : ''}
          </p>,
        ];
      })}
    </section>
  );
}

function Lend({ library, copy, onClose }: { library: Library; copy: Copy; onClose: () => void }) {
  const [to, setTo] = useState('');
  const before = borrowers(library);
  const lend = (name: string) => {
    lendTo(copy, whoIs(name));
    onClose();
  };
  return (
    <Sheet title="Who is borrowing it?" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (to.trim()) lend(to);
        }}
      >
        <input id="borrower" data-first value={to} onChange={(e) => setTo(e.target.value)} placeholder="Name" aria-label="Name" autoComplete="off" autoCapitalize="words" />
        {before.length > 0 && (
          <div className="chips">
            {before.map((name) => (
              <button key={name} type="button" onClick={() => lend(name)}>
                {capital(name)}
              </button>
            ))}
          </div>
        )}
        <button className="button" disabled={!to.trim()}>
          Lend
        </button>
      </form>
    </Sheet>
  );
}

const EVENTS: Record<string, string> = {
  placed: 'Added',
  moved: 'Moved',
  found: 'Found again',
  not_seen: 'Not seen in a scan',
  marked_out: 'Taken off the shelf',
  lent: 'Lent out',
  returned: 'Put back',
  removed: 'Removed',
  undone: 'Put back as it was',
};

function History({ copy, onClose }: { copy: Copy; onClose: () => void }) {
  const { data, error } = useLoad(() => api.history(copy.id), [copy.id]);
  return (
    <Sheet title="Where it has been" onClose={onClose}>
      {error && <p>{error}</p>}
      <ol className="history">
        {data?.map((e, n) => (
          <li key={n}>
            <b>
              {EVENTS[e.kind] ?? capital(e.kind.replaceAll('_', ' '))}
              {e.kind === 'lent' && e.note ? ` to ${e.note}` : ''}
            </b>
            <span>{[capital(when(e.at)), shelfFirst(e.shelf ?? ''), e.unit, e.by].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
