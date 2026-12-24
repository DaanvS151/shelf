/** What stands between the books, for the librarian (backend services/library_view.py, `ornaments`). */
import type { Library } from '../data/library';
import type { Id, Item, Unit } from '../data/types';
import { kindOf } from '../twin/decor/kinds';

export interface Ornament {
  /** The first of them. */
  item: Item;
  name: string;
  /** What it is, when it is called something else. */
  what?: string;
  /** Eight pawns on one shelf are one find, not eight. */
  many: number;
}

export function ornamentsOn(library: Library, shelf: Id): Ornament[] {
  const found = new Map<string, Ornament>();
  for (const item of library.itemsOn(shelf)) {
    const name = item.label;
    if (item.kind !== 'prop' || !name || name.startsWith('Something ')) continue; // nobody knows what it is
    const there = found.get(name);
    if (there) there.many++;
    else found.set(name, { item, name, what: item.is === name ? undefined : item.is, many: 1 });
  }
  return [...found.values()];
}

/** The one of its kind that has the number. */
export const firstOf = (library: Library, item: Item): Item => ornamentsOn(library, item.shelf).find((o) => o.name === item.label)?.item ?? item;

/** The pieces and the board are one thing in the room: a chess set. */
const isChess = (item: Item) => item.kind === 'prop' && kindOf(item) === 'chess';
export const called = (library: Library, item: Item) => (isChess(item) ? 'Chess set' : library.titleOf(item));

/** How much higher than wide it stands in the photo: a board, or a row of pieces, doesn't. */
const tall = ({ box }: Item) => (box ? box[3] - box[1] - (box[2] - box[0]) : 0);

/** What a search shows for this one: for any part of a chess set its tallest piece. */
export function asFound(library: Library, item: Item): Item {
  if (!isChess(item)) return item;
  const men = library.shelves.get(item.shelf)?.unit.compartments.flatMap((shelf) => library.itemsOn(shelf.id).filter((i) => isChess(i) && tall(i) > 0)) ?? [];
  return men.reduce((best, i) => (tall(i) > tall(best) ? i : best), men[0] ?? item);
}

/** What stands or hangs in the room itself, and on which side of the bookcase. */
export interface Around {
  kind: string;
  side: string;
}

const AROUND: Record<string, string> = { clock: 'a tall station clock on the wall, which shows the time' };

/** In words for the librarian, without what is known as an ornament of this bookcase already. */
export function roundTheRoom(library: Library, unit: Unit | undefined, around: Around[] = []): string {
  const known = new Set(unit?.compartments.flatMap((shelf) => library.itemsOn(shelf.id).map((item) => item.kind === 'prop' && kindOf(item))));
  const there = around.flatMap(({ kind, side }) => (AROUND[kind] && !known.has(kind) ? [`${AROUND[kind]}, ${side}`] : []));
  return there.length ? `In the room itself there is also ${there.join('; ')}. That has no number.` : '';
}
