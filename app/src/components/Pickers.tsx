/** Choosing a shelf on a drawing of the bookcase, and naming a book by hand. */
import { useEffect, useState } from 'react';
import { api } from '../api';
import { sortable, type Library } from '../data/library';
import type { Candidate, Id, Unit } from '../data/types';
import { bounds } from '../lib/geometry';
import { brief, capital, tidied } from '../lib/text';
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
}: {
  unit: Unit;
  picked?: Id;
  onPick?: (shelf: Id) => void;
  fill?: (shelf: Id) => string | undefined;
  label?: (shelf: Id) => string | undefined;
}) {
  const outline = unit.outline ?? [[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]];
  return (
    <svg className={`drawing drawing--${unit.appearance?.style ?? 'plain'}`} viewBox={`-20 -20 ${unit.width + 40} ${unit.height + 40}`}>
      <polygon className="drawing__case" points={outline.map((p) => p.join(',')).join(' ')} />
      {unit.compartments.map((c) => {
        const [x0, y0, x1, y1] = bounds(c.polygon);
        return (
          <g key={c.id}>
            <polygon
              className={`drawing__shelf${c.id === picked ? ' is-picked' : ''}${onPick ? ' is-button' : ''}`}
              points={c.polygon.map((p) => p.join(',')).join(' ')}
              style={{ fill: fill?.(c.id) }}
              onClick={() => onPick?.(c.id)}
              tabIndex={onPick ? 0 : undefined}
              role={onPick ? 'button' : undefined}
              aria-label={c.name}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick?.(c.id)}
            />
            {label?.(c.id) && (
              <text x={(x0 + x1) / 2} y={(y0 + y1) / 2} dy="0.35em" textAnchor="middle">
                {label(c.id)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function ShelfPicker({
  library,
  title,
  at,
  onPick,
  onClose,
  later,
}: {
  library: Library;
  title: string;
  /** The shelf it stands on now. */
  at?: Id;
  onPick: (shelf: Id) => void;
  onClose: () => void;
  /** Offer to choose a shelf another time. */
  later?: () => void;
}) {
  const [unitId, setUnit] = useState(() => (at && library.shelves.get(at)?.unit.id) || library.data.units[0]?.id);
  const [picked, setPicked] = useState<Id>();
  const unit = library.units.get(unitId);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        {library.data.units.length > 1 && (
          <div className="choice">
            {library.data.units.map((u) => (
              <button key={u.id} type="button" aria-pressed={u.id === unitId} onClick={() => (setUnit(u.id), setPicked(undefined))}>
                {u.name}
              </button>
            ))}
          </div>
        )}
        {unit && <UnitDrawing unit={unit} picked={picked} onPick={setPicked} label={(shelf) => (shelf === at ? 'Now' : undefined)} />}
        <button type="button" className="button" disabled={!picked} onClick={() => picked && onPick(picked)}>
          {picked ? capital(brief(library.shelves.get(picked)?.shelf.name ?? '') || 'Put it here') : 'Tap a shelf'}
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
  eager = false,
  options = [],
  onPick,
  onClose,
  library,
}: {
  title: string;
  start?: string;
  /** Look `start` up at once, instead of waiting for a better title. */
  eager?: boolean;
  options?: Candidate[];
  onPick: (book: Candidate) => void;
  onClose: () => void;
  /** To say so when it is there already. */
  library?: Library;
}) {
  const [name, setName] = useState(start);
  const [author, setAuthor] = useState('');
  const [found, setFound] = useState<Candidate[]>();
  const [trouble, setTrouble] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (name.trim().length < 3 || (!eager && name === start && !author)) return;
    let current = true; // an answer that comes after the next letter is about something else
    const timer = setTimeout(() => {
      setBusy(true);
      api
        .catalogue({ title: name.trim(), author: author.trim() })
        .then(
          (books) => current && (setFound(books), setTrouble(undefined)),
          (error: Error) => current && (setFound(undefined), setTrouble(error.message)),
        )
        .finally(() => current && setBusy(false));
    }, PAUSE);
    return () => {
      current = false;
      clearTimeout(timer);
      setBusy(false);
    };
  }, [name, author, start, eager]);
  const [plain, by] = [tidied(name), tidied(author)];
  const typed: Candidate = { title: plain, authors: by ? [by] : [], raw: { source: 'manual', title: plain, authors: by ? [by] : [] } };
  const ours = library && plain.length > 2 ? library.owned.find((b) => sortable(b.work.title) === sortable(plain) && (!by || b.byline.toLowerCase().includes(by.toLowerCase()))) : undefined;
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <input id="pick-title" value={name} onChange={(e) => setName(e.target.value)} placeholder="Title" aria-label="Title" autoComplete="off" autoCapitalize="words" data-first={start ? undefined : true} />
        <input id="pick-author" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" aria-label="Author" autoComplete="off" autoCapitalize="words" />
        {ours && (
          <div className="stack stack--tight">
            <p>You already have this one. Go on if it is a second copy.</p>
            <BookRow book={ours} />
          </div>
        )}
        <div className="found" aria-busy={busy}>
          {(found ?? options).map((c, n) => (
            <button key={n} type="button" className="bookrow" onClick={() => onPick(c)}>
              <Cover title={c.title} url={c.coverUrl} width={46} />
              <span className="bookrow__text">
                <b>{c.title}</b>
                <span>{[c.authors?.join(', '), c.year].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          ))}
          {found && !found.length && !busy && <p>The open catalogue doesn't know it. You can still use what you typed.</p>}
          {trouble && !busy && <p>{trouble} You can still use what you typed.</p>}
        </div>
        <button type="button" className="button button--soft" disabled={name.trim().length < 2} onClick={() => onPick(typed)}>
          Use “{plain || '…'}”{by && ` by ${by}`}
        </button>
      </div>
    </Sheet>
  );
}
