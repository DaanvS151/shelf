/** A round of questions, and the way back through what was done with them; and a round along the books without a name. */
import { fold, type Library, type Place } from '../data/library';
import type { Candidate, Id, Item } from '../data/types';
import { along } from './along';
import { sizeOf } from './geometry';
import { keep } from './keep';

export interface Step {
  id: Id;
  /** The others of its set, which were named with it. */
  with?: Id[];
  /** It was left for later. */
  later?: true;
  undo: () => void;
}

/** The questions still to come. What is answered goes, and so does what is left for later: that is for another round. */
export const inLine = <T extends { id: Id }>(round: T[], steps: Pick<Step, 'id' | 'with'>[]): T[] => round.filter((i) => !steps.some((s) => s.id === i.id || s.with?.includes(i.id)));

// ------------------------------------------------------------------------ books without a name

const short = (id: Id) => id.slice(0, 8);
const listed = (key: string) => (keep.get(key) ?? '').split(' ').filter(Boolean);
function list(key: string, id: Id, not: boolean) {
  const rest = listed(key).filter((one) => one !== short(id));
  keep.set(key, (not ? rest : [...rest, short(id)]).join(' ') || undefined);
}

/** Somebody doesn't know this one now: it comes last from then on, also in a next round. `not`: they do after all. */
export const leave = (id: Id, not = false) => list('put-off', id, not);

/** Nobody could say whether the suggestion was right, so it isn't made a second time. `not`: that was taken back. */
export function drop(id: Id, not = false) {
  list('dropped', id, not);
  leave(id, not);
}
const isDropped = (item: Item) => !item.question && listed('dropped').includes(short(item.id));

/** What the book may be: what was asked about it, or a volume that is missing from a series. */
export const guessOf = (library: Library, item: Item): Candidate | undefined => item.question?.candidate ?? (isDropped(item) ? undefined : library.volumeOn(item));

/**
 * The books without a name in the order in which they are easiest. On one shelf that is as they stand. In the whole
 * house first those with a suggestion, then those with something on them that can be read, and then shelf by shelf: where
 * most books have a name the photo shows most, and the neighbours help.
 */
export function toName(library: Library, shelf?: Id): Item[] {
  const later = listed('put-off');
  const inTurn = (items: Item[]) => [...items.filter((i) => !later.includes(short(i.id))), ...later.flatMap((id) => items.filter((i) => short(i.id) === id))];
  const onShelf = (id: Id) => along(library.itemsOn(id).filter((i) => i.kind === 'book'));
  const nameless = (items: Item[]) => items.filter((i) => !i.copy);
  if (shelf) return inTurn(nameless(onShelf(shelf)));
  const shelves = [...library.shelves.keys()].map(onShelf).filter((books) => books.length);
  const named = (books: Item[]) => books.filter((i) => i.copy).length / books.length;
  const all = nameless(shelves.sort((a, b) => named(b) - named(a)).flat());
  const ease = (item: Item) => (guessOf(library, item) ? 0 : item.label ? 1 : 2);
  return inTurn([0, 1, 2].flatMap((n) => all.filter((i) => ease(i) === n)));
}

/** The shelves with books that have no name, as you walk past them: bookcase by bookcase, and on each shelf as they stand. */
export const nameless = (library: Library, but: Id[] = []): { place: Place; books: Item[] }[] =>
  library.data.units.flatMap((unit) =>
    unit.compartments.flatMap(({ id }) => {
      const books = along(library.itemsOn(id).filter((i) => i.kind === 'book')).filter((i) => !i.copy && !but.includes(i.id));
      return books.length ? [{ place: library.shelves.get(id)!, books }] : [];
    }),
  );

/** What can be filled in already: the title that was read, or only who wrote it. */
export function readOn(item: Item): { title: string; author: string } {
  if (isDropped(item)) return { title: '', author: '' }; // what stands there is that same suggestion
  const { label = '', by = [] } = item;
  const onlyWriter = by.some((name) => fold(name) === fold(label));
  return { title: onlyWriter ? '' : label, author: by.join(' & ') };
}

/** What we lack of the series this writer made: one of those it may well be. */
export function lacking(library: Library, { by = [] }: Item, most = 6): Candidate[] {
  const names = by.map(fold);
  return library.gaps
    .filter(({ series }) => library.writersOf(series).some((name) => names.includes(fold(name))))
    .flatMap(({ series, missing }) => missing.map((volume) => library.asBook(series, volume)))
    .slice(0, most);
}

const rgb = (hex = '') => (/^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16)) : undefined);
/** Whether two spines look like volumes of one set: as tall, and of the same colour or with the same words on them. */
export function matching(a: Item, b: Item): boolean {
  if (a.label && b.label) return fold(a.label) === fold(b.label);
  const [tall, other] = [sizeOf(a)[1], sizeOf(b)[1]];
  const [x, y] = [rgb(a.colour), rgb(b.colour)];
  return Math.abs(tall - other) < 0.05 * tall && Boolean(x && y && Math.hypot(...x.map((v, n) => v - y[n])) < 45);
}

/** This one and those beside it that look like volumes of the same set. */
export function setAround(books: Item[], item: Item, named = (i: Item) => Boolean(i.copy)): Id[] {
  const at = books.findIndex((i) => i.id === item.id);
  const fits = (i?: Item) => i && !named(i) && matching(item, i);
  let [from, to] = [at, at];
  while (fits(books[from - 1])) from--;
  while (fits(books[to + 1])) to++;
  return books.slice(from, to + 1).map((i) => i.id);
}
