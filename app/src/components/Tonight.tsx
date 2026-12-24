/** "Three for tonight": three of your own books, each held out by a librarian who says why. How they are chosen is in lib/tonight.ts. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Book, Library } from '../data/library';
import { cutOf, TALL } from '../lib/figures';
import { tick, useOnce, useSideways } from '../lib/hooks';
import { kindsOf } from '../lib/kinds';
import { personaOf, useRoom } from '../lib/persona';
import { plural } from '../lib/text';
import { another, candidates, chips, choose, evening, mark, offers, pickedOf, putBack, stay, take, THREE } from '../lib/tonight';
import { Link, Section } from './Bits';
import { BookCover } from './Cover';
import { PaperFigure, sits } from './PaperFigure';
import { PlaceLink } from './PlaceLink';

const COVER = 86;
const FIGURE = 108;

/** Which of the three is speaking; kept for when they come back from its page. */
let last = 0;

export function Tonight({ library }: { library: Library }) {
  const room = useRoom();
  const [turn, setTurn] = useState(0);
  const again = () => setTurn((n) => n + 1);
  useEffect(() => {
    // The app can stay open until the next day.
    const day = evening();
    const look = () => !document.hidden && evening() !== day && again();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [turn]);
  const picked = pickedOf(library);
  const pool = useMemo(() => candidates(library), [library]);
  if (picked) return <Picked library={library} book={picked} onChange={again} />;
  return pool.length ? <Three library={library} pool={pool} room={room} onChange={again} /> : null;
}

function Three({ library, pool, room, onChange }: { library: Library; pool: Book[]; room: ReturnType<typeof useRoom>; onChange: () => void }) {
  const { three, kept } = offers(library, room, pool);
  useEffect(() => stay(kept));
  const [open, setOpen] = useState(last);
  const row = useRef<HTMLDivElement>(null);
  const keep = useSideways('tonight', row);
  const once = useOnce();
  const kinds = useMemo(() => chips(pool), [pool]);
  const kind = kinds.find((k) => k.key === kept.kind);
  const all = kind && library.owned.filter((b) => kindsOf(b).includes(kind.key)).length;
  const at = Math.min(open, three.length - 1);
  const show = (n: number) => setOpen((last = n));
  const { book } = three[at];
  const more = pool.filter((b) => !kind || kindsOf(b).includes(kind.key)).length > THREE;
  return (
    <Section title="Three for tonight" more={kind && <Link to={`/books?kind=${kind.key}`}>All {all}</Link>}>
      {kinds.length > 1 && (
        <div className="chips chips--row" role="group" aria-label="What would you like?" ref={row} onScroll={keep}>
          {kinds.map(({ key, name }) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === kind?.key}
              onClick={() => {
                choose(key === kind?.key ? undefined : key);
                show(0);
                onChange();
              }}
            >
              {name.replace(/([^’]\w) books$/, '$1')}
            </button>
          ))}
        </div>
      )}
      <div className="tonight" onClickCapture={once} style={{ '--at': at, '--of': three.length } as CSSProperties}>
        <div className="tonight__three" role="group" aria-label="The three books">
          {three.map((offer, n) => (
            <button
              key={offer.book.work.id}
              type="button"
              aria-pressed={n === at}
              aria-label={`${offer.book.work.title}${offer.who ? `, from ${personaOf(offer.who).called}` : ''}`}
              onClick={() => (tick(8), show(n))}
            >
              {offer.who && <Holder who={offer.who} />}
              <BookCover book={offer.book} width={COVER} />
            </button>
          ))}
        </div>
        <div className="tonight__says">
          <div className="tonight__words" aria-live="polite">
            {three.map(({ book, who, text }, n) => (
              <div key={book.work.id} aria-hidden={n !== at}>
                <Link to={`/book/${book.work.id}`}>
                  <h3>{book.work.title}</h3>
                  <p className="tonight__by">{[book.byline, book.work.pages && plural(book.work.pages, 'page')].filter(Boolean).join(' · ')}</p>
                </Link>
                <p>
                  {who && <b>{personaOf(who).called}: </b>}
                  {text}
                </p>
              </div>
            ))}
          </div>
          <p className="buttons">
            <button type="button" className="button" onClick={() => (tick(), take(library, book.work.id), onChange())}>
              This one
            </button>
            {more && (
              <button type="button" className="button button--soft" onClick={() => (another(book.work.id), onChange())}>
                Another
              </button>
            )}
          </p>
        </div>
      </div>
    </Section>
  );
}

/** Sits on top of the book; whoever can't sit down stands behind it. */
function Holder({ who }: { who: string }) {
  const pose = sits(who) ? 'sit' : 'rest';
  const middle = ((cutOf(who, pose)?.cut[4] ?? 0) * FIGURE) / TALL;
  return <PaperFigure who={who} pose={pose} height={FIGURE} className={`tonight__who tonight__who--${pose}`} style={{ left: `calc(50% - ${middle}px)` }} />;
}

/** What they took for tonight, and where it stands. */
function Picked({ library, book, onChange }: { library: Library; book: Book; onChange: () => void }) {
  const copy = book.copies.find((c) => c.status === 'on_shelf' && library.placeOf(c)) ?? book.copies[0];
  const place = library.placeOf(copy);
  const inside = copy.work !== book.work.id && library.works.get(copy.work);
  const status = library.reading(book.work.id)?.status;
  return (
    <Section title="For tonight">
      <div className="tonight__picked">
        <Link to={`/book/${book.work.id}?copy=${copy.id}`} aria-label={book.work.title}>
          <BookCover book={book} width={COVER} copy={copy.id} />
        </Link>
        <div>
          <Link to={`/book/${book.work.id}?copy=${copy.id}`}>
            <h3>{book.work.title}</h3>
            {inside && <p className="tonight__by">Part of {inside.title}</p>}
          </Link>
          {place && <PlaceLink item={place} />}
        </div>
      </div>
      <div className="tonight__marks">
        <div className="choice" role="group" aria-label="How far are you?">
          {(['reading', 'want'] as const).map((as) => (
            <button key={as} type="button" aria-pressed={status === as} onClick={() => status !== as && mark(book.work.id, as)}>
              {as === 'reading' ? 'Reading' : 'Want to read'}
            </button>
          ))}
        </div>
        <button type="button" className="textlink" onClick={() => (putBack(), onChange())}>
          Undo
        </button>
      </div>
    </Section>
  );
}
