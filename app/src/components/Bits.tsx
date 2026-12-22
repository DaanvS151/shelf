/** Small shared pieces: links, the bar at the top of a screen, book rows, the volumes of a series. */
import { ArrowLeft, MapPin } from 'lucide-react';
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react';
import type { Book, Library } from '../data/library';
import type { Copy, Item, Series } from '../data/types';
import { go, goBack } from '../lib/router';
import { brief, volumeNumber, when } from '../lib/text';
import { BookCover, Cover } from './Cover';
import { sizeOf, Spine } from './Spine';
import { heldIn } from '../data/types';

export function Link({
  to,
  replace,
  onClick,
  ...rest
}: { to: string; replace?: boolean } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    go(to, { replace, from: to.startsWith('/book/') ? e.currentTarget.querySelector<HTMLElement>('[data-held]') : undefined });
  };
  return <a href={to} onClick={click} {...rest} />;
}

export function TopBar({ title, back = '/', children }: { title?: string; back?: string; children?: ReactNode }) {
  return (
    <div className="topbar">
      <button type="button" className="round" aria-label="Back" onClick={() => goBack(back)}>
        <ArrowLeft />
      </button>
      <h1>{title}</h1>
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

export function statusLine(copy: Copy): string | undefined {
  if (copy.status === 'lent') {
    return copy.loan ? `Lent to ${copy.loan.to}, ${when(copy.loan.since)}` : 'Lent out';
  }
  if (copy.status === 'out') return 'Off the shelf';
  if (copy.status === 'missing') return 'Not seen in the last scan';
  return undefined;
}

export function BookRow({ book, note }: { book: Book; note?: ReactNode }) {
  const away = book.copies.map(statusLine).find(Boolean);
  const place = book.places.find(Boolean);
  return (
    <Link to={`/book/${book.work.id}`} className="bookrow">
      <BookCover book={book} width={46} />
      <span className="bookrow__text">
        <b>{book.work.title}</b>
        <span>{book.byline}</span>
        {note ?? (away && !(book.copies.length > 1 && place) ? (
          <span className="is-away">{away}</span>
        ) : (
          place && (
            <span className="bookrow__place">
              <MapPin aria-hidden />
              {placeLine(place)}
            </span>
          )
        ))}
      </span>
    </Link>
  );
}

/** The run of a series standing on a shelf: our real spines, and gaps where one is missing. */
export function VolumeShelf({ library, series, limit = 40 }: { library: Library; series: Series; limit?: number }) {
  const main = series.volumes.filter((v) => !v.extra).slice(0, limit);
  const height = 92;
  return (
    <span className="volumes">
      {main.map((volume, n) => {
        const label = volume.number !== undefined ? volumeNumber(volume.number) : '';
        const held = heldIn(volume);
        const item = held ? library.book(held)?.places.find(Boolean) : undefined;
        if (volume.inside && main[n - 1]?.inside === volume.inside) return null; // one spine for them all
        if (!held) {
          return (
            <span key={n} className="volumes__gap" title={volume.title}>
              {label}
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

export function GhostRow({ title, line, onClick }: { title: string; line: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="bookrow" onClick={onClick}>
      <Cover title={title} width={46} ghost />
      <span className="bookrow__text">
        <b>{title}</b>
        <span className="is-missing">{line}</span>
      </span>
    </button>
  );
}
