/** What stands on either side of a book, to go along the shelf without going back to it. */
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { MouseEvent } from 'react';
import type { Library } from '../data/library';
import type { Id, Item } from '../data/types';
import { along, stacked } from '../lib/along';
import { sizeOf } from '../lib/geometry';
import { go } from '../lib/router';
import { Link, pageOf, partOfWork } from './Bits';
import { Spine } from './Spine';

const TALL = 44; // px, of the spine of a neighbour

/** The book somebody has got to already: they needn't walk up to its shelf again. */
let at: Id | undefined;
export const standsAt = (item: Id) => void (at = item);
export const isThere = (item: Item) => at === item.id;

export function Neighbours({ library, item }: { library: Library; item: Item }) {
  const books = along(library.itemsOn(item.shelf).filter((i) => i.kind === 'book'));
  const n = books.findIndex((i) => i.id === item.id);
  const step = (to: Item) => (e: MouseEvent) => {
    e.preventDefault();
    standsAt(to.id);
    go(pageOf(library, to), { replace: true, still: true, level: '.beside' });
  };
  if (books.length < 2) return null;
  return (
    <nav className="beside" aria-label="Beside it" data-quick>
      {[books[n - 1], books[n + 1]].map((other, side) => {
        if (!other) return <span key={side} />;
        const book = library.bookOf(other);
        const title = [library.titleOf(other), book && partOfWork(book, library.copies.get(other.copy!))].filter(Boolean).join(', ');
        const Arrow = stacked(item, other) ? (side ? ChevronDown : ChevronUp) : side ? ChevronRight : ChevronLeft;
        return (
          <Link key={side} to={pageOf(library, other)} aria-label={`${side ? 'Next' : 'Before'}: ${title}`} onClick={step(other)}>
            <Arrow aria-hidden />
            <Spine item={other} title={title} scale={TALL / sizeOf(other)[1]} />
            <b>{title}</b>
          </Link>
        );
      })}
    </nav>
  );
}
