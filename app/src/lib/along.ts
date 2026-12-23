/**
 * The books on a shelf as you come past them: every row from left to right, every stack from the top
 * down. The library lists the top level of a shelf first, which is right for reading, but not for walking.
 */
import type { Box, Item } from '../data/types';
import { ASKEW, bounds, corners } from './geometry';

type Placed = Item & { box: Box };

const middle = ([x0, , x1]: Box) => (x0 + x1) / 2;
const isLeft = (a: Placed, b: Placed) => middle(a.box) < middle(b.box);
/** A book that has fallen against its neighbours is still one of their row. */
const lies = ({ flat, lean = 0 }: Item) => Boolean(flat) && Math.abs(lean) <= ASKEW;
/** Whether the middle of the first one is beside the second one, and not above or below it. */
const beside = ({ box: [, top, , bottom] }: Placed, { box }: Placed) => (top + bottom) / 2 > box[1] && (top + bottom) / 2 < box[3];
const overlap = ({ box: a }: Placed, { box: b }: Placed) => (Math.min(a[2], b[2]) - Math.max(a[0], b[0])) / Math.min(a[2] - a[0], b[2] - b[0]);

/** Whether two books lie in one stack. */
export const stacked = (a: Item, b: Item) => Boolean(lies(a) && lies(b) && a.box && b.box && overlap(a as Placed, b as Placed) > 0.5);

export function along(books: Item[]): Item[] {
  const placed = books.filter((b): b is Placed => Boolean(b.box));
  const stacks: Placed[][] = [];
  for (const book of placed.filter(lies).sort((a, b) => a.box[1] - b.box[1])) {
    const stack = stacks.find((s) => stacked(s.at(-1)!, book));
    if (stack) stack.push(book);
    else stacks.push([book]);
  }
  const rows: Placed[][] = [];
  let last: Placed | undefined;
  for (const book of placed.filter((b) => !lies(b))) {
    // A row ends where the next one begins further back, or where a stack stands in between.
    const goesOn = last && isLeft(last, book) && !stacks.flat().some((s) => isLeft(last!, s) && isLeft(s, book) && beside(s, book));
    if (goesOn) rows.at(-1)!.push(book);
    else rows.push([book]);
    last = book;
  }
  const at = (group: Placed[]) => middle(bounds(group.flatMap(({ box }) => corners(box))));
  return [...[...stacks, ...rows].sort((a, b) => at(a) - at(b)).flat(), ...books.filter((b) => !b.box)];
}
