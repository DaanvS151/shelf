/** How far a shelf has been read, for the drawings that show where a photo is needed. */
import type { Library } from '../data/library';
import type { Id } from '../data/types';

export const SHADES = { done: '#8fb7d6', todo: '#e6c39a' };

export function coverage(library: Library, shelf: Id) {
  const books = library.itemsOn(shelf).filter((i) => i.kind === 'book');
  const unread = books.filter((i) => !i.copy && !i.question).length;
  const share = books.length ? Math.round(((books.length - unread) / books.length) * 100) : 0;
  const shade = books.length ? `color-mix(in oklab, ${SHADES.done} ${share}%, ${SHADES.todo})` : undefined;
  return { books: books.length, unread, shade };
}
