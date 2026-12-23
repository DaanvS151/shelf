/** Choosing a shelf on a drawing of the bookcase, and naming a book by hand. */
import { ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../api';
import { sortable, type Library } from '../data/library';
import type { Candidate, Id, Unit } from '../data/types';
import { wordIn } from '../lib/geometry';
import { isbnIn, numbers, plural, shelfFirst, tidied } from '../lib/text';
import { roomName } from '../lib/view';
import { BookRow } from './Bits';
import { Cover } from './Cover';
import { Sheet } from './Sheet';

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

/** Search the open catalogue, or take the title as typed. */
export function BookPicker({
  title,
  start = '',
  by: wrote = '',
  eager = false,
  options = [],
  onPick,
  onClose,
  library,
}: {
  title: string;
  start?: string;
  /** Who wrote it, as far as we know. More names go with an "&" between them. */
  by?: string;
  /** Look `start` up at once, instead of waiting for a better title. */
  eager?: boolean;
  /** What else it could be, until somebody types a title. */
  options?: Candidate[];
  onPick: (book: Candidate) => void;
  onClose: () => void;
  /** To say so when it is there already. */
  library?: Library;
}) {
  const [name, setName] = useState(start);
  const [author, setAuthor] = useState(wrote);
  /** The writer of the old title. Of another one that may be somebody else, so then it is only offered. */
  const [before, setBefore] = useState('');
  const retitle = (title: string) => {
    setName(title);
    if (!start || !wrote || author !== wrote || before) return;
    setBefore(wrote);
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
    if (name.trim().length < 3 || (wait && !eager && untouched)) return;
    setBusy(true);
    let current = true; // an answer that comes after the next letter is about something else
    const timer = setTimeout(() => {
      api
        .catalogue(isbn ? { isbn } : { title: name.trim(), author: author.trim() })
        .then(
          (books) => current && (setFound(isbn ? books.map((b) => ({ ...b, raw: { ...b.raw, isbn } })) : books), setTrouble(undefined)),
          (error: Error) => current && (setFound(undefined), setTrouble(error.message)),
        )
        .finally(() => current && setBusy(false));
    }, wait);
    return () => {
      current = false;
      clearTimeout(timer);
      setBusy(false);
    };
  }, [name, author, isbn, untouched, eager, now]);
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
  const shown = found ?? others;
  const ours = library && plain.length > 2 ? library.owned.find((b) => sortable(b.work.title) === sortable(plain) && (!by || b.byline.toLowerCase().includes(by.toLowerCase()))) : undefined;
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <input id="pick-title" enterKeyHint="search" onKeyDown={look} value={name} onFocus={(e) => e.currentTarget.select()} onChange={(e) => retitle(e.target.value)} placeholder="Title or ISBN" aria-label="Title" autoComplete="off" autoCapitalize="words" data-first={start ? undefined : true} />
        <input id="pick-author" enterKeyHint="search" onKeyDown={look} value={author} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" aria-label="Author" autoComplete="off" autoCapitalize="words" />
        {before && !author && (
          <p className="chips">
            <button type="button" className="chip" onClick={() => setAuthor(before)}>
              Also by {before}
            </button>
          </p>
        )}
        {ours && (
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
          {!found && others.length > 0 && <h3>What else it could be</h3>}
          {shown.map((c, n) => (
            <button key={n} type="button" className="bookrow" onClick={() => onPick(c)}>
              <Cover title={c.title} url={c.coverUrl} width={46} />
              <span className="bookrow__text">
                <b>{c.title}</b>
                <span>{[c.authors?.join(', '), c.year].filter(Boolean).join(' · ')}</span>
              </span>
              <ChevronRight aria-hidden />
            </button>
          ))}
          {found && !found.length && !busy && <p>{isbn ? 'No book found with this ISBN. Type its title instead.' : 'No book found by that name. You can still use what you typed.'}</p>}
          {trouble && !busy && <p>{trouble}{!isbn && ' You can still use what you typed.'}</p>}
        </div>
        {isbn ? null : shown.length > 0 && plain.length > 1 ? (
          <button type="button" className="textlink" onClick={() => onPick(typed)}>
            {shown.length > 1 ? 'None of these' : 'Not this one'}? Use what I typed
          </button>
        ) : (
          <button type="button" className="button button--soft" disabled={plain.length < 2} onClick={() => onPick(typed)}>
            {plain.length > 1 ? `Use “${plain}”${by && ` by ${by}`}` : 'Type a title first'}
          </button>
        )}
      </div>
    </Sheet>
  );
}
