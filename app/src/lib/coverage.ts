/** How far a shelf has been read, for the drawings that show where a photo is needed. */
import type { Capture } from '../api';
import type { Library } from '../data/library';
import type { Compartment, Id, Unit } from '../data/types';
import { isRead } from './report';
import type { Shot } from './sending';

export const SHADES = { done: '#8fb7d6', todo: '#e6c39a' };

export function coverage(library: Library, shelf: Id) {
  const books = library.itemsOn(shelf).filter((i) => i.kind === 'book');
  const unread = books.filter((i) => !i.copy).length;
  const share = books.length ? Math.round(((books.length - unread) / books.length) * 100) : 0;
  const shade = books.length ? `color-mix(in oklab, ${SHADES.done} ${share}%, ${SHADES.todo})` : undefined;
  return { books: books.length, unread, shade };
}

/** What a photo of this shelf may bring. Where one was taken from close by already, the next one brings less. */
const gain = (library: Library, shelf: Id) => library.itemsOn(shelf).reduce((sum, { kind, copy, far }) => sum + (kind !== 'book' || copy ? 0 : far ? 1 : 0.25), 0);

/** The shelf of a bookcase where a photo helps most, apart from those that were photographed just now. */
export function nextShelf(library: Library, unit?: Unit, done: ReadonlySet<Id> = new Set()): Compartment | undefined {
  const open = unit?.compartments.filter(({ id }) => !done.has(id) && gain(library, id));
  return open?.sort((a, b) => gain(library, b.id) - gain(library, a.id))[0];
}

/** Of all bookcases: where to begin. */
export function bestShelf(library: Library): { unit: Unit; shelf: Compartment } | undefined {
  const each = library.data.units.flatMap((unit) => {
    const shelf = nextShelf(library, unit);
    return shelf?.name ? [{ unit, shelf }] : [];
  });
  return each.sort((a, b) => gain(library, b.shelf.id) - gain(library, a.shelf.id))[0];
}

/** The shelves that came next when these photos were taken, as long as nobody has read which one it was. */
export const presumed = (shots: Pick<Shot, 'id' | 'next'>[], captures: Pick<Capture, 'id' | 'status'>[]): Id[] =>
  shots.flatMap(({ id, next }) => (next && !captures.some((c) => c.id === id && isRead(c)) ? next : []));
