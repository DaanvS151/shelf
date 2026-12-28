/** Choosing a shelf on a drawing of the bookcase, and naming a book by hand. */
import { ChevronRight, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { api } from '../api';
import { fold, sortable, type Library } from '../data/library';
import type { Candidate, Id, Item, Unit } from '../data/types';
import { sizeOf, wordIn } from '../lib/geometry';
import { useHeight, useSize } from '../lib/hooks';
import { isSame } from '../lib/same';
import { isbnIn, numbers, plural, shelfFirst, tidied } from '../lib/text';
import { meant } from '../lib/typing';
import { roomName } from '../lib/view';
import { BookRow } from './Bits';
import { Cover } from './Cover';
import { Sheet } from './Sheet';
import { Spine } from './Spine';

/** The front of a bookcase as a drawing; `fill` decides how each compartment looks. */
export function UnitDrawing({
  unit,
  picked,
  onPick,
  fill,
  label,
  at,
}: {
  unit: Unit;
  picked?: Id;
  /** Where it stands now. */
  at?: Id;
  onPick?: (shelf: Id) => void;
  fill?: (shelf: Id) => string | undefined;
  label?: (shelf: Id) => string | undefined;
}) {
  const outline = unit.outline ?? [[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]];
  const most = Math.max(88, unit.height / 28); // a tall bookcase is drawn smaller, and its numbers have to be read all the same
  return (
    <svg className={`drawing drawing--${unit.appearance?.style ?? 'plain'}`} viewBox={`-20 -20 ${unit.width + 40} ${unit.height + 40}`}>
      <polygon className="drawing__case" points={outline.map((p) => p.join(',')).join(' ')} />
      {unit.compartments.map((c) => {
        const word = label?.(c.id);
        const spot = word ? wordIn(c.polygon, word.length, most) : undefined;
        return (
          <g key={c.id}>
            <polygon
              className={`drawing__shelf${c.id === picked ? ' is-picked' : ''}${c.id === at ? ' is-now' : ''}${onPick ? ' is-button' : ''}`}
              points={c.polygon.map((p) => p.join(',')).join(' ')}
              style={{ fill: fill?.(c.id) }}
              onClick={() => onPick?.(c.id)}
              tabIndex={onPick ? 0 : undefined}
              role={onPick ? 'button' : undefined}
              aria-label={c.name}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick?.(c.id)}
            />
            {spot && (
              <text className={c.id === picked ? 'on-picked' : fill?.(c.id) ? 'on-colour' : undefined} x={spot.x} y={spot.y} dy="0.35em" textAnchor="middle" style={{ fontSize: spot.size }}>
                {word}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The bookcase that was chosen last. */
let lately: Id | undefined;

export function ShelfPicker({
  library,
  title,
  confirm = 'Put it here',
  at,
  unit: near,
  series,
  fill,
  label,
  onPick,
  onClose,
  later,
}: {
  library: Library;
  title: string;
  /** What the button does, in front of the shelf that was tapped. */
  confirm?: string;
  /** The bookcase to open on. */
  unit?: Id;
  /** How the shelves look, and what stands on them. */
  fill?: (shelf: Id) => string | undefined;
  label?: (shelf: Id) => string | undefined;
  /** It belongs to this one, so it goes next to the others unless they say something else. */
  series?: Id;
  /** The shelf it stands on now. */
  at?: Id;
  onPick: (shelf: Id) => void;
  onClose: () => void;
  /** Offer to choose a shelf another time. */
  later?: () => void;
}) {
  const [others] = useState(() => (at || !series ? undefined : library.besides(series)));
  const [unitId, setUnit] = useState(() => library.shelves.get(at ?? others?.shelf ?? '')?.unit.id ?? library.units.get(near ?? lately ?? '')?.id ?? library.data.units[0]?.id);
  const [picked, setPicked] = useState(others?.shelf);
  const beside = others && picked === others.shelf && numbers(others.volumes.flatMap((v) => v.number ?? []));
  const unit = library.units.get(unitId);
  const shelf = picked && shelfFirst(library.shelves.get(picked)?.shelf.name ?? '');
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        {library.data.units.length > 1 && (
          <div className="choice">
            {library.data.units.map((u) => (
              <button key={u.id} type="button" aria-pressed={u.id === unitId} onClick={() => (setUnit(u.id), setPicked(undefined))}>
                {roomName(library, u)}
              </button>
            ))}
          </div>
        )}
        {unit && <UnitDrawing unit={unit} picked={picked} at={at} onPick={setPicked} fill={fill} label={(id) => (id === at ? 'Now' : label?.(id))} />}
        {others && picked === others.shelf && (
          <p>
            {beside ? `${others.volumes.length > 1 ? 'Numbers' : 'Number'} ${beside}` : plural(others.volumes.length, 'book')} of {library.series.get(series!)?.name} {others.volumes.length > 1 ? 'stand' : 'stands'} here.
          </p>
        )}
        <button type="button" className="button picker__put" disabled={!picked} onClick={() => picked && ((lately = unitId), onPick(picked))}>
          {picked ? [confirm, shelf].filter(Boolean).join(': ') : 'Tap a shelf'}
        </button>
        {later && (
          <button type="button" className="button button--soft" onClick={later}>
            Decide later
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** How long somebody has stopped typing before we look. In the preview it's Claude who looks, which takes longer. */
const PAUSE = import.meta.env.MODE === 'demo' ? 1200 : 450;

/** A spine lying down and as large as the screen allows, so nobody has to tilt their head. */
export function Closer({ item, title }: { item: Item; title: string }) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const height = useHeight();
  const [head, setHead] = useState(false);
  const [thick, long] = sizeOf(item);
  const beside = item.copy ? 0 : 44; // room for the button
  const scale = Math.min((width - 36 - beside) / long, Math.min(132, height * 0.13) / thick);
  const image = item.cut ?? item.image;
  if (!image) return null;
  return (
    <div className={`wall closer${beside ? ' closer--turns' : ''}`} ref={ref}>
      {width > 0 && <Spine item={{ ...item, image }} title={title} scale={scale} lying eager style={head ? { rotate: '180deg' } : undefined} />}
      {!item.copy && (
        <button type="button" className="round closer__turn" aria-label="Turn it round" onClick={() => setHead(!head)}>
          <RotateCw />
        </button>
      )}
    </div>
  );
}

interface Searching {
  /** What the button says that takes what was typed as it is. */
  use?: (book: string) => string;
  start?: string;
  /** Who wrote it, as far as we know. More names go with an "&" between them. */
  by?: string;
  /** Look `start` up at once, instead of waiting for a better title. It comes from a search, so there may be a writer in it as well. */
  eager?: boolean;
  /** What else it could be, until somebody types a title. */
  options?: Candidate[];
  onPick: (book: Candidate) => void;
  /** To say so when it is there already. */
  library?: Library;
  /** One after another: what we know ourselves is shown while somebody types, and `begin` puts the cursor in the field. */
  quick?: boolean;
  begin?: boolean;
}

/** Search the open catalogue, or take the title as typed. */
export function BookPicker({ title, onClose, item, foot, ...search }: Omit<Searching, 'quick' | 'begin'> & { title: string; foot?: ReactNode; onClose: () => void; /** The spine it is about: nobody can read what a sheet covers. */ item?: Item }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {item && <Closer item={item} title="" />}
      <BookSearch {...search} />
      {foot}
    </Sheet>
  );
}

export function BookSearch({ start = '', by: wrote = '', eager = false, options = [], onPick, use = (book) => `Use ${book}`, library, quick = false, begin = false }: Searching) {
  const [name, setName] = useState(start);
  const [author, setAuthor] = useState(wrote);
  /** The writer of the old title. Of another one that may be somebody else, so then it is only offered. */
  const [before, setBefore] = useState('');
  /** The book that `start` can only be: its title and writer are put in the fields once. */
  const [filled, setFilled] = useState<{ title: string; by: string }>();
  const isFilled = filled?.title === name && filled.by === author;
  const retitle = (title: string) => {
    const known = filled?.by ?? wrote;
    setName(title);
    if (!start || !known || author !== known || before) return;
    setBefore(known);
    setAuthor('');
  };
  const [found, setFound] = useState<Candidate[]>();
  const [trouble, setTrouble] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** The enter key: look now, and again when it is pressed again. */
  const [now, setNow] = useState(0);
  const entered = useRef(0);
  const untouched = name === start && author === wrote;
  const isbn = isbnIn(name);
  useEffect(() => {
    const wait = now === entered.current ? PAUSE : 0;
    entered.current = now;
    if (name.trim().length < 3) {
      // What was found belonged to a title that isn't there any more.
      setFound(undefined);
      setTrouble(undefined);
      return;
    }
    if (wait && (filled ? isFilled || untouched : !eager && untouched)) return; // what was found stays
    setBusy(true);
    let current = true; // an answer that comes after the next letter is about something else
    const timer = setTimeout(() => {
      api
        .catalogue(isbn ? { isbn } : { title: name.trim(), author: author.trim() })
        .then(
          (books) => {
            if (!current) return;
            setFound(isbn ? books.map((b) => ({ ...b, raw: { ...b.raw, isbn } })) : books);
            setTrouble(undefined);
            const one = eager && untouched && !wrote && !isbn && !filled ? meant(name, books) : undefined;
            if (!one) return;
            const [title, by] = [one.title, (one.authors ?? []).join(' & ')];
            setFilled({ title, by });
            setName(title);
            setAuthor(by);
          },
          (error: Error) => current && (setFound(undefined), setTrouble(error.message)),
        )
        .finally(() => current && setBusy(false));
    }, wait);
    return () => {
      current = false;
      clearTimeout(timer);
      setBusy(false);
    };
  }, [name, author, isbn, untouched, isFilled, eager, now]);
  const look = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.currentTarget.blur();
    setNow((n) => n + 1);
  };
  const [plain, by] = [tidied(name), tidied(author)];
  const authors = by.split(/\s*&\s*/).filter(Boolean);
  const typed: Candidate = { title: plain, authors, raw: { source: 'manual', title: plain, authors } };
  const others = untouched && !busy ? options : [];
  const known = quick && library ? knownBooks(library, name, author) : [];
  const shown = [...known, ...(found?.filter((c) => !known.some((k) => isSame(c, k))) ?? others)];
  const writers = quick && library ? writersLike(library, author) : [];
  const ours = library && plain.length > 2 ? library.owned.find((b) => sortable(b.work.title) === sortable(plain) && (!by || b.byline.toLowerCase().includes(by.toLowerCase()))) : undefined;
  return (
    <div className="stack">
      <input id="pick-title" enterKeyHint="search" onKeyDown={look} value={name} onFocus={(e) => e.currentTarget.select()} onChange={(e) => retitle(e.target.value)} placeholder="Title or ISBN" aria-label="Title" autoComplete="off" autoCapitalize="words" data-first={start ? undefined : true} autoFocus={begin} />
      <input id="pick-author" enterKeyHint="search" onKeyDown={look} value={author} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" aria-label="Author" autoComplete="off" autoCapitalize="words" />
      {writers.length > 0 && (
        <p className="chips">
          {writers.map((writer) => (
            <button key={writer} type="button" className="chip" onClick={() => setAuthor(writer)}>
              {writer}
            </button>
          ))}
        </p>
      )}
      {before && !author && (
        <p className="chips">
          <button type="button" className="chip" onClick={() => setAuthor(before)}>
            Also by {before}
          </button>
        </p>
      )}
      {ours && !known.length && (
        <div className="stack stack--tight">
          <p>You already have this one. Go on if it is a second copy.</p>
          <BookRow book={ours} />
        </div>
      )}
      <div className="found" aria-busy={busy}>
        {busy && (
          <p className="looking" role="status">
            Looking it up…
          </p>
        )}
        {!found && others.length > 0 && <h3>{quick ? 'Is it one of these?' : 'What else it could be'}</h3>}
        {shown.map((c, n) => (
          <button key={n} type="button" className="bookrow" onClick={() => onPick(c)}>
            <Cover title={c.title} url={c.coverUrl} width={46} />
            <span className="bookrow__text">
              <b>{c.title}</b>
              <span>{[c.authors?.join(', '), c.year].filter(Boolean).join(' · ')}</span>
              {c.raw.source === 'catalog' && c.raw.work_id ? <span>You have this one already</span> : null}
            </span>
            <ChevronRight aria-hidden />
          </button>
        ))}
        {found && !shown.length && !busy && <p>{isbn ? 'No book found with this ISBN. Type its title instead.' : 'No book found by that name. You can go on with what you typed.'}</p>}
        {trouble && !busy && <p>{isbn ? trouble : 'I couldn’t look it up just now. You can go on with what you typed.'}</p>}
      </div>
      {isbn || (quick && plain.length < 2) ? null : shown.length > 0 && plain.length > 1 ? (
        <button type="button" className="textlink" onClick={() => (isFilled && !untouched ? (setName(start), setAuthor('')) : onPick(typed))}>
          {shown.length > 1 ? 'None of these' : 'Not this one'}? {isFilled && !untouched ? 'Back to' : 'Use'} what I typed
        </button>
      ) : (
        <button type="button" className="button button--soft" disabled={plain.length < 2} onClick={() => onPick(typed)}>
          {plain.length > 1 ? use(`“${plain}”${by && ` by ${by}`}`) : 'Type a title first'}
        </button>
      )}
    </div>
  );
}

/** What we know ourselves with this title: books that are here, volumes that are missing from a series, and wishes. */
function knownBooks(library: Library, title: string, author: string, most = 3): Candidate[] {
  if (title.trim().length < 3) return [];
  const begins = (known: string) => sortable(known).startsWith(sortable(title.trim()));
  return library
    .search(`${title} ${author}`.trim(), 12)
    .flatMap((hit): Candidate[] => {
      if (hit.kind === 'missing') return begins(hit.volume.title) ? [library.asBook(hit.series, hit.volume)] : [];
      if (hit.kind === 'book') {
        const { work, authors } = hit.book;
        const names = authors.map((a) => a.name);
        return begins(work.title) ? [{ title: work.title, authors: names, year: work.year, raw: { source: 'catalog', work_id: work.id, title: work.title, authors: names } }] : [];
      }
      if (hit.kind === 'wish' && begins(hit.wish.title)) return [{ title: hit.wish.title, authors: hit.wish.authors, raw: { source: 'manual', title: hit.wish.title, authors: hit.wish.authors ?? [] } }];
      return [];
    })
    .slice(0, most);
}

/** Writers on our shelves with a name that begins like this. */
function writersLike(library: Library, typed: string, most = 3): string[] {
  const start = fold(typed.trim());
  if (start.length < 2 || library.data.authors.some((a) => fold(a.name) === start)) return [];
  return library.writers.known
    .map((w) => w.author.name)
    .filter((name) => fold(name).startsWith(start) || fold(name).split(' ').some((word) => word.startsWith(start)))
    .slice(0, most);
}
