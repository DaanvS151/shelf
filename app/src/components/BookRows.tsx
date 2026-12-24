/**
 * A long list of books. Only what is near the screen is drawn, a block at a time; the rest keeps its
 * place empty. How tall a block turned out to be is remembered, so that going back ends up exactly
 * where somebody left.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Book } from '../data/library';
import { cameBack } from '../lib/router';
import { BookRow } from './Bits';

const BLOCK = 20;
const ROW = 90; // px, of a book with a title on one line
const AHEAD = 1400; // px above and below the screen

/** Of every block that was drawn: its height, and whether it was near the screen last. */
const blocks = new Map<string, { height: number; near: boolean }>();

/** What to say of a book instead of where it stands. Nothing: where it stands after all. */
type Line = (book: Book) => ReactNode;

function Block({ name, books, atOnce, line }: { name: string; books: Book[]; atOnce: boolean; line?: Line }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => (cameBack() ? Boolean(blocks.get(name)?.near) : atOnce));
  const drawn = useRef(near);
  useLayoutEffect(() => void (drawn.current = near), [near]);
  useEffect(() => {
    const el = box.current!;
    const keep = (isNear: boolean) => {
      if (drawn.current) blocks.set(name, { height: el.getBoundingClientRect().height, near: isNear });
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        keep(entry.isIntersecting);
        setNear(entry.isIntersecting);
      },
      { rootMargin: `${AHEAD}px 0px` },
    );
    watch.observe(el);
    const now = () => setNear(true);
    el.addEventListener('near', now);
    const size = new ResizeObserver(() => keep(true)); // a picture or a wider screen
    size.observe(el);
    return () => {
      watch.disconnect();
      size.disconnect();
      el.removeEventListener('near', now);
    };
  }, [name]);
  return (
    <div ref={box} className="block" style={near ? undefined : { height: blocks.get(name)?.height ?? books.length * ROW }}>
      {near && books.map((book) => <BookRow key={book.work.id} book={book} note={line?.(book) || undefined} />)}
    </div>
  );
}

/** Scrolls to a place in the list. What is around it is drawn first, or it would move once it is. */
export function jumpTo(place: Element) {
  const { top } = place.getBoundingClientRect();
  flushSync(() => {
    for (const block of document.querySelectorAll('.block')) {
      const at = block.getBoundingClientRect();
      if (at.bottom > top - AHEAD && at.top < top + innerHeight + AHEAD) block.dispatchEvent(new Event('near'));
    }
  });
  place.scrollIntoView({ behavior: 'instant' });
}

export function BookRows({ name, books, atOnce, line }: { name: string; books: Book[]; /** On the screen when it opens. */ atOnce: boolean; line?: Line }) {
  const starts = Array.from({ length: Math.ceil(books.length / BLOCK) }, (_, n) => n * BLOCK);
  return starts.map((at) => <Block key={at} name={`${name}-${at}`} books={books.slice(at, at + BLOCK)} atOnce={atOnce && !at} line={line} />);
}
