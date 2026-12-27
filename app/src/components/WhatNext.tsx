/** "What next?": three of your own books, each held out by a librarian who says why. How they are chosen is in lib/whatnext.ts. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Book, Library } from '../data/library';
import { cutOf, TALL } from '../lib/figures';
import { tick, useOnce, useSideways } from '../lib/hooks';
import { kindsOf } from '../lib/kinds';
import { personaOf, useRoom } from '../lib/persona';
import { plural } from '../lib/text';
import { another, candidates, choose, later, offers, putBack, stay, take, type Next } from '../lib/whatnext';
import { Link, Mine } from './Bits';
import { BookCover } from './Cover';
import { PaperFigure, sits } from './PaperFigure';
import { PlaceLink } from './PlaceLink';
import { PopUpLink, PopUpSign } from './PopUpRow';
import { toast } from './Toasts';

const COVER = 86;
const FIGURE = 108;

/** Which of the three is speaking; kept for when they come back from its page. */
let last = 0;

/** The three and the one that was chosen take each other's place under a finger: then all of it has to be in sight. */
let tapped = false;
function useInSight() {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (tapped) (box.current!.closest('.section') ?? box.current!).scrollIntoView({ block: 'nearest', behavior: 'instant' });
    tapped = false;
  }, []);
  return box;
}

/** The three to choose from, when they are wanted here and there is a book to choose. */
export function useNext(library: Library, wanted: boolean): Next | undefined {
  const room = useRoom();
  const pool = useMemo(() => (wanted ? candidates(library) : []), [library, wanted]);
  return offers(library, room, pool);
}

/** The way to all books of the kind that was chosen, or to everything they want to read. */
export function AllOfThem({ library, next: { kind, three } }: { library: Library; next: Next }) {
  const wanted = library.wanted.length;
  if (kind) return <Link to={`/books?kind=${kind.key}`}>All {library.owned.filter((b) => kindsOf(b).includes(kind.key)).length}</Link>;
  if (wanted > three.filter(({ book }) => book.mine?.status === 'want').length) return <Link to="/books?show=want">{wanted > 1 && 'All '}{wanted} to read</Link>;
  return null;
}

export function WhatNext({ library, next: { three, kind, kinds, more, kept }, onChange }: { library: Library; next: Next; onChange: () => void }) {
  useEffect(() => stay(kept));
  const [open, setOpen] = useState(last);
  const row = useRef<HTMLDivElement>(null);
  const keep = useSideways('whatnext', row);
  const once = useOnce();
  const box = useInSight();
  const choice = () => {
    tapped = true;
    tick();
    take(library, book.work.id);
    onChange();
  };
  const at = Math.min(open, three.length - 1);
  const show = (n: number) => setOpen((last = n));
  const { book } = three[at];
  return (
    <div ref={box}>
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
      <div className="whatnext" onClickCapture={once} style={{ '--at': at, '--of': three.length } as CSSProperties}>
        <div className="whatnext__three" role="group" aria-label="The three books">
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
        <div className="whatnext__says">
          <div className="whatnext__words" aria-live="polite">
            {three.map(({ book, who, text }, n) => (
              <div key={book.work.id} aria-hidden={n !== at}>
                <Link to={`/book/${book.work.id}`}>
                  <h3>{book.work.title}</h3>
                  <p className="whatnext__by">
                    {[book.byline, book.work.pages && plural(book.work.pages, 'page')].filter(Boolean).join(' · ')}
                    {book.mine && <Mine of={book.mine} />}
                  </p>
                </Link>
                <p>
                  {who && <b>{personaOf(who).called}: </b>}
                  {text}
                </p>
              </div>
            ))}
          </div>
          <p className="buttons">
            <button type="button" className="button" onClick={choice}>
              This one
            </button>
            {more && (
              <button type="button" className="button button--soft" onClick={() => (another(book.work.id), onChange())}>
                Another
              </button>
            )}
            <PopUpLink work={book.work.id} className="whatnext__pop" label="Open it as a pop-up book">
              <PopUpSign />
            </PopUpLink>
          </p>
        </div>
      </div>
    </div>
  );
}

/** Sits on top of the book; whoever can't sit down stands behind it. */
function Holder({ who }: { who: string }) {
  const pose = sits(who) ? 'sit' : 'rest';
  const middle = ((cutOf(who, pose)?.cut[4] ?? 0) * FIGURE) / TALL;
  return <PaperFigure who={who} pose={pose} height={FIGURE} className={`whatnext__who whatnext__who--${pose}`} style={{ left: `calc(50% - ${middle}px)` }} />;
}

/** What they have just chosen, and where it stands. */
export function Taken({ library, book, onChange }: { library: Library; book: Book; onChange: () => void }) {
  const copy = book.copies.find((c) => c.status === 'on_shelf' && library.placeOf(c)) ?? book.copies[0];
  const place = library.placeOf(copy);
  const inside = copy.work !== book.work.id && library.works.get(copy.work);
  const { title } = book.work;
  const box = useInSight();
  const notNow = () => {
    const undo = later(library, book.work.id);
    toast(`${title} is marked as Want to read`, { action: { label: 'Undo', run: () => (undo(), onChange()) } });
    tapped = true;
    onChange();
  };
  return (
    <div ref={box}>
      <div className="whatnext__taken">
        <Link to={`/book/${book.work.id}?copy=${copy.id}`} aria-label={title}>
          <BookCover book={book} width={COVER} copy={copy.id} />
        </Link>
        <div>
          <Link to={`/book/${book.work.id}?copy=${copy.id}`}>
            <h3>{title}</h3>
            <p className="whatnext__by">{inside ? `Part of ${inside.title}` : book.byline}</p>
          </Link>
          {place ? <PlaceLink item={place} /> : <p className="whatnext__by">No place yet</p>}
        </div>
      </div>
      <p className="whatnext__after">
        <button type="button" className="chip" onClick={notNow}>
          Want to read instead
        </button>
        <button type="button" className="textlink" onClick={() => ((tapped = true), putBack(), onChange())}>
          Undo
        </button>
      </p>
    </div>
  );
}
