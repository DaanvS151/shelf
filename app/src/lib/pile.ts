/**
 * What stands and lies on a shelf rests on something: on what is under it, or else on the board. The
 * photo says where everything was; a book that has gone since, or that nobody could make out, leaves no hole.
 */
import type { Box, Id, Item } from '../data/types';
import { ASKEW } from './geometry';

type Thing = Pick<Item, 'id' | 'kind' | 'flat'> & { box: Box };

/** How much of the narrower of the two has to be over the other for it to rest on that. */
const ENOUGH = 0.3;

/** Whether the upper one stood or lay on the lower one, or above it. Measured boxes overlap a little. */
function isOver({ kind, box: [a0, top, a1, bottom] }: Thing, other: Thing): boolean {
  const [b0, under, b1] = other.box;
  const height = bottom - top;
  const plain = kind === 'book' && (other.kind === 'book' || other.flat); // books stand on a chessboard as they do on a book
  // What overlaps an ornament more than this has it in front of it, and stands on the board behind it.
  const most = plain ? height / 2 : Math.max(8, height / 14);
  if (bottom - under >= most) return false;
  // A pile isn't held up by the pawn in front of it.
  const narrow = kind === 'book' && other.kind !== 'book' ? a1 - a0 : Math.min(a1 - a0, b1 - b0);
  return Math.min(a1, b1) - Math.max(a0, b0) >= ENOUGH * narrow;
}

/** How far each of them has to come down from where it was measured, in mm; less than nothing is up. */
export function falls(things: Thing[], floor: number): Map<Id, number> {
  const down = new Map<Id, number>();
  // From the bottom up, so what is under it has its place already.
  const upwards = [...things].sort((a, b) => b.box[1] + b.box[3] - a.box[1] - a.box[3]);
  for (const thing of upwards) {
    const bottom = thing.box[3];
    const under = upwards.filter((other) => down.has(other.id) && isOver(thing, other));
    // An ornament mostly stands in front of the books, so a book only rests on one when there is no book under it.
    const books = thing.kind === 'book' ? under.filter((other) => other.kind === 'book') : [];
    // Where the two boxes overlapped they still do: only a gap closes.
    const rests = (books.length ? books : under).map((other) => down.get(other.id)! + Math.max(0, other.box[1] - bottom));
    down.set(thing.id, Math.min(floor - bottom, ...rests)); // never through the board
  }
  return down;
}

/**
 * How far a lying book has to go to the side so that it isn't drawn over what stands next to it, in mm.
 * In the house it sticks out a little in front of that; from the front it looks as if it goes through it.
 */
export function asides(things: (Thing & Pick<Item, 'lean'>)[], down: Map<Id, number>, left: number, right: number): Map<Id, number> {
  const aside = new Map<Id, number>();
  const standing = things.filter((t) => t.kind === 'book' && !t.flat && Math.abs(t.lean ?? 0) < 3);
  for (const { id, kind, flat, lean = 0, box: [x0, top, x1, bottom] } of things) {
    if (kind !== 'book' || !flat || Math.abs(lean) > ASKEW) continue;
    const fallen = down.get(id) ?? 0;
    const beside = standing.filter(({ id: other, box }) => {
      const lower = down.get(other) ?? 0;
      return Math.min(bottom + fallen, box[3] + lower) - Math.max(top + fallen, box[1] + lower) > (bottom - top) / 2;
    });
    // Whatever has its middle to the left of this one's stands to the left of it.
    const isLeft = ({ box }: Thing) => box[0] + box[2] < x0 + x1;
    const [from, to] = [Math.max(left, ...beside.filter(isLeft).map((t) => t.box[2])), Math.min(right, ...beside.filter((t) => !isLeft(t)).map((t) => t.box[0]))];
    const [least, most] = [from - x0, to - x1];
    const move = least <= most ? Math.min(most, Math.max(least, 0)) : (least + most) / 2; // too long for its room: as much over either side
    if (Math.abs(move) > 1 && Math.abs(move) < 60) aside.set(id, move);
  }
  return aside;
}
