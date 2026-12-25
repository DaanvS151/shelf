/** A book's cover, or one set in type on the colour of its spine when we have no picture. */
import { useState } from 'react';
import { picture } from '../api';
import { useSharp } from '../lib/sharp';
import type { Book } from '../data/library';
import type { Id } from '../data/types';

/** Black or white text, whichever reads better on this colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1b1b19' : '#fbfaf6';
}

const CLOTHS = ['#7a2e2b', '#2f4b43', '#33475f', '#6d5a36', '#4d3a55', '#8a5a34', '#37505a', '#59402f'];

/** Always the same cloth for the same title. */
export function clothFor(title: string): string {
  let n = 0;
  for (const c of title) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return CLOTHS[n % CLOTHS.length];
}

/** The longest word has to fit on one line: a word broken in two looks like a mistake. */
export const letters = (title: string) => Math.max(...title.split(/[\s-]+/).map((word) => word.length));

const initial = (title: string) => title.replace(/^(the|a|an|die|het|de|'n) /i, '').charAt(0).toUpperCase();

export function Cover({
  title,
  author,
  image,
  url,
  colour,
  width,
  ghost = false,
  held,
  ahead = false,
}: {
  title: string;
  author?: string;
  image?: string;
  url?: string;
  colour?: string;
  width: number;
  ghost?: boolean;
  /** Its name when it travels to the book page (see lib/router.ts). */
  held?: string;
  /** Waits its turn out of sight, and has to be there at once when that comes. */
  ahead?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useSharp(width, [image]);
  const src = image ? picture(image, width) : url;
  if (src && !failed && !ghost) {
    return (
      <span className="cover" style={{ width }} data-held={held}>
        <img src={src} alt="" loading={ahead ? 'eager' : 'lazy'} decoding={ahead ? 'sync' : 'async'} onError={() => setFailed(true)} />
      </span>
    );
  }
  const cloth = colour ?? clothFor(title);
  const small = width < 70; // too small for words: a monogram instead
  return (
    <span
      className={`cover cover--set${small ? ' cover--small' : ''}${ghost ? ' cover--ghost' : ''}`}
      style={{ width, ...(ghost ? {} : { background: cloth, color: inkOn(cloth) }), fontSize: width / (small ? 2.1 : Math.max(9.5, 2.2 + 0.64 * letters(title))) }}
      data-held={held}
      aria-hidden
    >
      <b>{small ? initial(title) : title}</b>
      {author && !small && <i>{author}</i>}
    </span>
  );
}

/** The cover of a book, or of one copy of it: two printings can look quite different. */
export function BookCover({ book, width, copy }: { book: Book; width: number; copy?: Id }) {
  const place = book.places[book.copies.findIndex((c) => c.id === copy)] ?? book.places.find(Boolean);
  return (
    <Cover
      title={book.work.title}
      author={book.byline}
      image={book.copies.find((c) => c.id === copy)?.front ?? book.work.cover}
      colour={place?.colour}
      width={width}
      held={`cover-${book.work.id}`}
    />
  );
}
