/** Small shared pieces: links, the bar at the top of a screen, book rows, the volumes of a series. */
import { ArrowLeft, Bookmark, BookOpen, Check, MapPin, Star, ThumbsDown } from 'lucide-react';
import { useLayoutEffect, useRef, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import type { Book, Library } from '../data/library';
import type { Copy, Item, Reading, Series, Volume } from '../data/types';
import { go, goBack, goToTab } from '../lib/router';
import { brief, volumeNumber, when } from '../lib/text';
import { BookCover, Cover } from './Cover';
import { Spine } from './Spine';
import { heldIn, runOf } from '../data/types';
import { sizeOf } from '../lib/geometry';

export function Link({
  to,
  replace,
  still,
  tab,
  onClick,
  ...rest
}: { to: string; replace?: boolean; /** Nothing slides. */ still?: boolean; /** In the menu. */ tab?: boolean } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (tab) return goToTab(to);
    go(to, { replace, still, from: to.startsWith('/book/') ? e.currentTarget.querySelector<HTMLElement>('[data-held]') : undefined });
  };
  return <a href={to} onClick={click} {...rest} />;
}

export function TopBar({ title, under, back = '/', children }: { title?: string; /** What it is part of. */ under?: ReactNode; back?: string; children?: ReactNode }) {
  return (
    <div className="topbar">
      <button type="button" className="round" aria-label="Back" onClick={() => goBack(back)}>
        <ArrowLeft />
      </button>
      {title && (
        <div className="topbar__title">
          <h1>{title}</h1>
          {under}
        </div>
      )}
      {children}
    </div>
  );
}

export function Section({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <header>
        <h2>{title}</h2>
        {more}
      </header>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** "Study · middle, 3rd shelf, left half" */
export const placeLine = (item: Item) => [item.where.room, brief(item.where.shelf) || item.where.unit].filter(Boolean).join(' · ');

/** Under the title of a spine that nobody said yes to. */
export const howSure = (item: Item) => (item.question ? 'I’m not sure. Please check it' : 'This is what I can read on the spine');

/** The page of what stands here: of the book, or of the spine while it has no name. */
export function pageOf(library: Library, item: Item): string {
  const book = library.bookOf(item);
  return book ? `/book/${book.work.id}?copy=${item.copy}` : `/item/${item.id}`;
}

export function statusLine(copy: Copy): string | undefined {
  if (copy.status === 'lent') {
    return copy.loan ? `Lent to ${copy.loan.to}, ${when(copy.loan.since)}` : 'Lent out';
  }
  if (copy.status === 'out') return 'Off the shelf';
  if (copy.status === 'missing') return 'Not seen in the last scan';
  return undefined;
}

export const PlaceLine = ({ item }: { item: Item }) => (
  <span className="bookrow__place">
    <MapPin aria-hidden /> {placeLine(item)}
  </span>
);

/** What I thought of a book, small enough for a list. */
export function Mine({ of: { status, rating } }: { of: Reading }) {
  if (rating) {
    return (
      <span className="opinion" role="img" aria-label={`You gave it ${rating} out of 5`}>
        {Array.from({ length: rating }, (_, n) => (
          <Star key={n} aria-hidden />
        ))}
      </span>
    );
  }
  if (status === 'read') return <Check className="opinion" role="img" aria-label="You have read it" />;
  if (status === 'reading') return <BookOpen className="opinion" role="img" aria-label="You are reading it" />;
  if (status === 'want') return <Bookmark className="opinion" role="img" aria-label="You want to read it" />;
  if (status === 'not_for_me') return <ThumbsDown className="opinion" role="img" aria-label="Not for you" />;
  return null;
}

/** A work in parts has more copies too, and then each of them says which part it is. */
const inParts = ({ copies }: Book) => copies.every((c) => c.volume) && new Set(copies.map((c) => c.volume)).size > 1;
export const partOfWork = (book: Book, copy?: Copy) => (copy?.volume && inParts(book) ? `Volume ${copy.volume}` : undefined);
export const copiesOf = (book: Book) => `${book.copies.length} ${inParts(book) ? 'volumes' : 'copies'}`;

/** Where the copies of one book are, when there are more. */
export function copiesLine(book: Book): string {
  const where = book.copies.map((copy, n) => (copy.status !== 'on_shelf' && statusLine(copy)) || (book.places[n] ? placeLine(book.places[n]) : 'no place yet'));
  if (new Set(where).size === 1) return `${copiesOf(book)}, ${where[0]}`;
  let said = ''; // the room that was named last
  const short = [...new Set(where)].map((at) => {
    const [room, shelf] = at.split(' · ');
    const same = where.filter((other) => other === at).length;
    const count = same > 1 ? ` (${same})` : '';
    if (!shelf) return at + count;
    if (room === said) return shelf + count;
    said = room;
    return at + count;
  });
  return `${copiesOf(book)}: ${short.join(short.join().includes(', ') ? '; ' : ' and ')}`;
}

const Copies = ({ book }: { book: Book }) => (
  <span className="bookrow__place">
    <MapPin aria-hidden /> {copiesLine(book)}
  </span>
);

export function BookRow({ book, copy, note, line, number, why }: { book: Book; /** When it is about this one of its copies. */ copy?: Copy; note?: ReactNode; /** What to say instead of who wrote it, on a page of one writer. */ line?: string; /** Which volume of its series it is, where that matters. */ number?: number; /** Why it is in this list. */ why?: string }) {
  const away = copy ? statusLine(copy) : book.copies.map(statusLine).find(Boolean);
  const place = copy ? book.places[book.copies.indexOf(copy)] : book.places.find(Boolean);
  const several = !copy && book.copies.length > 1;
  return (
    <Link to={`/book/${book.work.id}${copy ? `?copy=${copy.id}` : ''}`} className="bookrow">
      <BookCover book={book} width={46} copy={copy?.id} />
      <span className="bookrow__text">
        <b>{book.work.title}</b>
        <span>
          {[number !== undefined && `Number ${volumeNumber(number)}`, partOfWork(book, copy), line ?? book.byline].filter(Boolean).join(' · ')}
          {book.mine && <Mine of={book.mine} />}
        </span>
        {why && !(!several && away?.startsWith(why)) && <span className="bookrow__why">{why}</span>}
        {note ??
          (several ? <Copies book={book} /> : away ? <span className="is-away">{away}</span> : place ? <PlaceLine item={place} /> : <span className="bookrow__place">No place yet</span>)}
      </span>
    </Link>
  );
}

/** The run of a series standing on a shelf: our real spines, and gaps where one is missing. */
export function VolumeShelf({ library, series, limit }: { library: Library; series: Series; /** How many fit; without it the whole run is there, to walk along. */ limit?: number }) {
  const all = runOf(series);
  const first = Math.max(0, all.findIndex(heldIn)); // a long run may start with nothing but gaps
  const start = limit ? Math.max(0, Math.min(first - 2, all.length - limit)) : 0;
  const main = all.slice(start, limit && start + limit);
  const height = 92;
  const { probably } = library.stock(series);
  const standing = (volume: Volume) => library.book(heldIn(volume) ?? '')?.places.find(Boolean);
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const ours = box.current?.querySelector<HTMLElement>(':scope > :not(.volumes__gap)');
    if (!limit && ours) box.current!.scrollLeft = ours.offsetLeft - box.current!.offsetLeft - 60;
  }, [limit, series.id]);
  return (
    <span className={`volumes${limit ? '' : ' volumes--all'}`} ref={box}>
      {main.map((volume, n) => {
        const label = volume.number !== undefined ? volumeNumber(volume.number) : '';
        const held = heldIn(volume);
        const item = standing(volume);
        if (held && n && (volume.inside ? main[n - 1].inside === volume.inside : item && item === standing(main[n - 1]))) return null; // one spine for them all
        if (!held) {
          const perhaps = probably.has(volume);
          return (
            <span key={n} className={`volumes__gap${perhaps ? ' is-probable' : ''}`} title={volume.title}>
              {label}
              {perhaps && '?'}
            </span>
          );
        }
        if (!item) return <span key={n} className="volumes__own">{label}</span>;
        const [, tall] = sizeOf(item);
        return <Spine key={n} item={item} title={volume.title} scale={Math.min(height / tall, 0.44)} />;
      })}
    </span>
  );
}

export function GhostRow({ title, line, more, volume, onClick }: { title: string; line: ReactNode; /** On a line of its own. */ more?: string; /** Of a series: its own page finds it by this. */ volume?: string; onClick?: () => void }) {
  const row = (
    <>
      <Cover title={title} width={46} ghost />
      <span className="bookrow__text">
        <b>{title}</b>
        <span>{line}</span>
        {more && <span>{more}</span>}
      </span>
    </>
  );
  if (!onClick) return <div className="bookrow">{row}</div>;
  return (
    <button type="button" className="bookrow" data-volume={volume} onClick={onClick}>
      {row}
    </button>
  );
}
