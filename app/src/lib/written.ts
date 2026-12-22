/** What somebody wrote, as it stands on our shelves: volumes, and what is inside them. */
import type { Book, Library } from '../data/library';
import type { Id } from '../data/types';
import { plural } from './text';

/** The volume a book is in when it has none of its own: a collection. */
export const volumeOf = (library: Library, { work, copies }: Book): Book | undefined =>
  copies.some((c) => c.work === work.id) ? undefined : copies[0] && library.book(copies[0].work);

/**
 * The titles by an author, and in how many books on the shelf those are. A collection by many hands is
 * left out when their own part of it is there: it would be the same book twice.
 */
export function writtenBy(library: Library, author: Id): { books: Book[]; volumes: number } {
  const all = library.booksBy(author);
  const books = all.filter((b) => b.authors.length < 2 || !all.some((part) => volumeOf(library, part) === b));
  return { books, volumes: new Set(books.map((b) => (volumeOf(library, b) ?? b).work.id)).size };
}

/** "3 books", or "5 titles in 2 books" when some are in one volume. */
export const howMany = ({ books, volumes }: { books: Book[]; volumes: number }) =>
  books.length === volumes ? plural(volumes, 'book') : `${plural(books.length, 'title')} in ${plural(volumes, 'book')}`;
