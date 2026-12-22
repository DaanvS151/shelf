/** One book: where it is, what it is about, and what you can do with it. */
import { ArrowUpFromLine, Box as Cube, Camera, Check, ChevronRight, HandHeart, MoreVertical, Move, Star, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from '../api';
import { About } from '../components/About';
import { AskRow } from '../components/AskRow';
import { BookPicker, ShelfPicker } from '../components/Pickers';
import { Empty, Link, Section, statusLine, TopBar, VolumeShelf } from '../components/Bits';
import { BookCover, letters } from '../components/Cover';
import { Held } from '../components/Held';
import { PlacePhoto } from '../components/PlacePhoto';
import { Sheet } from '../components/Sheet';
import { Spine } from '../components/Spine';
import { toast } from '../components/Toasts';
import type { Book, Library } from '../data/library';
import { change, changeWithUndo } from '../data/store';
import { heldIn } from '../data/types';
import type { Candidate, Copy, Id, Item, ReadStatus } from '../data/types';
import { useLoad } from '../lib/hooks';
import { go, goBack } from '../lib/router';
import { capital, plural, volumeNumber, when, whoIs } from '../lib/text';
import { writtenBy } from '../lib/written';

const LANGUAGES = new Intl.DisplayNames('en', { type: 'language' });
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

export function BookScreen({ library, id, copyId }: { library: Library; id: string; copyId?: string }) {
  // It turned out to be another book, or that was taken back: this is still the page of this copy.
  const asked = library.copies.get(copyId ?? '');
  const book = library.book(asked && asked.work !== id && !asked.contents?.includes(id) ? asked.work : id);
  const [open, setOpen] = useState<'lend' | 'move' | 'menu' | 'wrong' | 'history'>();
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
  const facts = [
    work.year && String(work.year),
    copy?.publisher,
    copy?.language && copy.language !== 'en' && language(copy.language),
  ].filter(Boolean);

  /** Somebody taps "It's back" with the wrong book in their hand. */
  const backAgain = (): Parameters<typeof change>[0] | undefined => {
    if (!copy) return undefined;
    if (copy.status === 'lent') return copy.loan && { kind: 'lend', copy: copy.id, to: copy.loan.to, since: copy.loan.since, due: copy.loan.due };
    return copy.status === 'out' ? { kind: 'take_out', copy: copy.id } : undefined;
  };
  const correct = async ({ title, raw }: Candidate) => {
    if (!copy) return;
    const { work: was, authors } = library.book(copy.work)!;
    setOpen(undefined);
    const answer = await change({ kind: 'correct', copy: copy.id, book: raw });
    if (!answer) return void toast('It is corrected as soon as there is a connection');
    if (!answer.ok) return; // it has been said why
    const other = answer.work !== was.id && { work_id: was.id };
    const before = { source: 'manual', title: was.title, subtitle: was.subtitle, authors: authors.map((a) => a.name), ...other };
    toast(`Corrected to ${title}`, { action: { label: 'Undo', run: () => void change({ kind: 'correct', copy: copy.id, book: before }) } });
    if (other) go(`/book/${String(answer.work)}?copy=${copy.id}`, { replace: true });
  };
  const move = (shelf: Id) => {
    setOpen(undefined);
    const undo = changeWithUndo({ kind: 'move', copy: copy!.id, shelf });
    toast(!item ? 'It has a place now' : copy!.status === 'lent' ? `Moved. ${copy!.loan?.to ?? 'Somebody'} still has it` : 'Moved', { action: { label: 'Undo', run: () => void undo() } });
  };
  /** Without a place it can't be taken from there, or go back to it. */
  const homeless = copy && !item && (copy.status === 'on_shelf' || copy.status === 'out');
  const undoable = (text: string, what: Parameters<typeof change>[0], undo?: Parameters<typeof change>[0]) => {
    void change(what);
    toast(text, undo && { action: { label: 'Undo', run: () => void change(undo) } });
  };

  return (
    <main className="book">
      <div className="wall wall--book">
        <TopBar>
          <button type="button" className="round" aria-label="More" onClick={() => setOpen('menu')}>
            <MoreVertical />
          </button>
        </TopBar>
        <div className="book__head">
          <Held key={copy?.id ?? work.id} book={book} item={item} />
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
          </div>
        </div>
      </div>

      <div className="page">
        {copy ? (
          <Whereabouts library={library} book={book} copy={copy} item={item} inside={inside} />
        ) : (
          <Empty title="Not on your shelves">
            <p>This title is part of the catalogue, but you don't have a copy.</p>
          </Empty>
        )}

        {copy && (
          <div className="actions">
            {homeless ? (
              <button type="button" className="is-main" onClick={() => setOpen('move')}>
                <Move aria-hidden />
                Put it on a shelf
              </button>
            ) : copy.status === 'on_shelf' ? (
              <button type="button" onClick={() => undoable('Off the shelf', { kind: 'take_out', copy: copy.id }, { kind: 'put_back', copy: copy.id })}>
                <ArrowUpFromLine aria-hidden />
                Take out
              </button>
            ) : (
              <button type="button" className="is-main" onClick={() => undoable(item ? 'Back on the shelf' : "It's back", { kind: 'put_back', copy: copy.id }, backAgain())}>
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
        )}

        {book.copies.length > 1 && (
          <Section title={plural(book.copies.length, 'copy', 'copies')}>
            <div className="copies">
              {book.copies.map((c) => {
                const place = library.placeOf(c);
                return (
                  <Link key={c.id} replace to={`/book/${work.id}?copy=${c.id}`} className={c === copy ? 'is-here' : ''}>
                    {place && <Spine item={place} title={work.title} scale={0.3} />}
                    <span>
                      {statusLine(c) ?? (place ? capital(place.where.shelf || place.where.unit) : 'No place yet')}
                      <small>{[place && capital(place.where.spot), place?.where.room, c.publisher].filter(Boolean).join(' · ')}</small>
                    </span>
                  </Link>
                );
              })}
            </div>
          </Section>
        )}

        {work.about && (
          <Section title="About the book">
            <About text={work.about} />
            <p className="source">{work.aboutBy === 'model' ? 'Written by the librarian from memory' : 'From Open Library'}</p>
          </Section>
        )}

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

        {library.seriesWith(work.id).map((series) => {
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

        <Yours library={library} book={book} />

        {book.authors.slice(0, 2).map((author) => {
          const { books } = writtenBy(library, author.id);
          const others = books.filter((b) => b.work.id !== work.id && b !== inside);
          if (!author.bio && !others.length) return null;
          return (
            <Section key={author.id} title={author.name} more={others.length > 0 && <Link to={`/author/${author.id}`}>All {books.length}</Link>}>
              {author.bio && <About text={author.bio} lines={4} />}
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

function Whereabouts({ library, book, copy, item, inside }: { library: Library; book: Book; copy: Copy; item?: Item; inside?: Book }) {
  const away = statusLine(copy);
  const unit = item && library.shelves.get(item.shelf)?.unit;
  const spot = capital([item?.where.shelf, item?.where.spot].filter(Boolean).join(': ') || 'Exact spot not measured yet');
  const end = spot.lastIndexOf(' ') + 1; // the last word keeps the arrow with it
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
          <Link to={`/shelf/${item.shelf}`} className="where__shelf">
            <h2>
              {away && copy.status !== 'missing' ? 'Belongs in the ' : ''}
              {item.where.room}, {item.where.unit}
            </h2>
            <p>
              {spot.slice(0, end)}
              <span className="where__end">
                {spot.slice(end)}
                <ChevronRight aria-hidden />
              </span>
            </p>
          </Link>
          {!item.box && item.where.shelf && <p className="hint">Its exact spot comes with the next photo of this shelf.</p>}
          {unit && <PlacePhoto item={item} unit={unit} alt={`${book.work.title} on the shelf`} />}
        </>
      ) : (
        copy.status === 'on_shelf' && <p>No place yet. Put it on a shelf, or scan the shelf it stands on.</p>
      )}
      {copy.status === 'missing' && !item && <LastSeen key={copy.id} copy={copy} />}
      {(copy.status === 'on_shelf' || copy.status === 'missing') && (
        <Link className="where__find" to={`/lens?find=${book.work.id}&copy=${copy.id}`}>
          <Camera aria-hidden />
          <span>
            Find it with the camera
            <small>{item ? 'It lights up on your photo' : 'Photograph a shelf and see if it’s there'}</small>
          </span>
          <ChevronRight aria-hidden />
        </Link>
      )}
    </section>
  );
}

/** A missing book stands nowhere, but it stood somewhere. */
function LastSeen({ copy }: { copy: Copy }) {
  const { data } = useLoad(() => api.history(copy.id), [copy.id]);
  const last = data?.find((e) => e.unit || e.shelf);
  return last && <p>It last stood here: {[last.unit, last.shelf].filter(Boolean).join(', ')}.</p>;
}

const STATUSES: [ReadStatus, string][] = [
  ['unread', 'Not yet'],
  ['reading', 'Reading'],
  ['read', 'Read'],
  ['abandoned', 'Gave up'],
];

function Yours({ library, book }: { library: Library; book: Book }) {
  const mine = library.reading(book.work.id);
  const others = library.data.people.filter((p) => p.id !== library.data.me);
  const [typed, setTyped] = useState<string>(); // until it is saved; otherwise the field shows what is known, also from another phone
  const work = book.work.id;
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
    <Section title="You and this book">
      <div className="choice" role="group" aria-label="Have you read it?">
        {STATUSES.map(([status, label]) => (
          <button
            key={status}
            type="button"
            aria-pressed={(mine?.status ?? 'unread') === status}
            onClick={() => void change({ kind: 'reading', work, status })}
          >
            {label}
          </button>
        ))}
      </div>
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
      {others.flatMap((person) => {
        const state = library.reading(work, person.id);
        if (!state?.status || state.status === 'unread') return [];
        const label = { reading: 'is reading it', read: 'has read it', abandoned: 'gave up on it' }[state.status];
        return [
          <p key={person.id} className="others">
            <Check aria-hidden />
            {person.name} {label}
            {state.rating ? ` and gave it ${plural(state.rating, 'star')}` : ''}
          </p>,
        ];
      })}
    </Section>
  );
}

function Lend({ library, copy, onClose }: { library: Library; copy: Copy; onClose: () => void }) {
  const [to, setTo] = useState('');
  const before = [...new Set(library.data.copies.flatMap((c) => c.loan?.to ?? []))];
  const lend = (name: string) => {
    const to = whoIs(name);
    void change({ kind: 'lend', copy: copy.id, to });
    toast(`Lent to ${to}`, { action: { label: 'Undo', run: () => void change({ kind: copy.status === 'out' ? 'take_out' : 'put_back', copy: copy.id }) } });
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
                {name}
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
            <span>{[e.unit, e.shelf, when(e.at), e.by].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
