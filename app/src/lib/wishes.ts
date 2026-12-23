/**
 * The books in an answer that aren't in the house, each with a "Wish list" button under it. Only what the
 * librarian marked counts, not the words around it: guesses gave a button for "don't put The Road on my list".
 */
import type { Named } from '../api';
import { sortable, type Library } from '../data/library';
import { heldIn, type Id, type Wish } from '../data/types';
import { isSame } from './same';
import type { Exchange } from './talk';

const by = ({ author }: Named) => (author ? [author] : []);

/** Whether it is on our shelves, by itself or inside a volume. */
const ours = (library: Library, book: Named) => Boolean(library.titled(book.title, by(book)) ?? library.resembles(book.title, by(book)));

/** Whether a spine that nobody has confirmed yet is probably this book, or a volume with it inside. A subtitle is seldom written the same way twice. */
function maybeHere(library: Library, book: Named): boolean {
  if (library.reads(book.title, by(book))) return true;
  const words = (text: string) => new Set(sortable(text).match(/[\p{L}\p{N}]{3,}/gu)?.filter((w) => !['the', 'and', 'for'].includes(w)));
  const mine = words(book.title);
  return library.unread.some((item) => {
    const read = words(item.question?.candidate?.title ?? item.label ?? '');
    return [...mine].filter((w) => read.has(w)).length > 0.6 * Math.max(mine.size, read.size);
  });
}

/** With who wrote it, when only the series we collect says so. */
function signed(library: Library, book: Named): Named {
  const series = !book.author && library.data.series.find((s) => s.volumes.some((v) => sortable(v.title) === sortable(book.title)));
  const [author] = series ? library.writersOf(series) : [];
  return author ? { ...book, author } : book;
}

/** For each turn of an answer, the books to offer. One that may be here is offered only when they want it all the same. */
export const wishesIn = (library: Library, { said }: Pick<Exchange, 'said'>): Named[][] =>
  said.map(({ wishes = [] }) => wishes.filter((book) => !ours(library, book) && (book.put || !maybeHere(library, book))).map((book) => signed(library, book)));

/** The series a new book belongs to, also when we have only its title: one that stands somewhere, so it can go next to the others. */
export const seriesOf = (library: Library, { title, series }: Pick<Wish, 'title' | 'series'>): Id | undefined =>
  series ?? library.data.series.find((s) => s.volumes.some((v) => !heldIn(v) && sortable(v.title) === sortable(title)) && library.besides(s.id))?.id;

/** The wish for this book, when it is on the list. */
export const wished = (library: Library, { title, author }: Named): Wish | undefined => library.data.wishlist.find((w) => isSame({ title, authors: author ? [author] : [] }, w));
