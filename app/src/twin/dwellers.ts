/**
 * The librarians who live in a bookcase: paper figures that stand where there is room, on an empty stretch of a shelf or on
 * top of the books, so that they never hide one. Others stand elsewhere the next day.
 */
import type { Library } from '../data/library';
import type { Id, Slip, Unit } from '../data/types';
import { persona, PERSONAS } from '../lib/persona';
import { slipsIn } from '../lib/slips';
import { cutOf, TALL, type Pose } from '../lib/figures';
import { chance, type Block, type Footprint, type Space } from './arrange';
import type { Placed } from './decor';

/** Metres: how much of a shelf somebody takes, how tall they are at most and at least, and the air over their head. */
const [WIDE, TALLEST, SHORTEST, AIR] = [0.085, 0.25, 0.12, 0.018];
const [STEP, EVEN] = [0.01, 0.006];
const MOST = 3; // in one bookcase

export interface Spot {
  shelf: Id;
  x: number;
  foot: number;
  high: number;
}

/** The best place on this shelf, if there is one: level, and with the most air above it. */
export function spotOn(space: Space, blocks: Block[], things: Footprint[]): Spot | undefined {
  let best: Spot | undefined;
  for (let left = space.left + 0.01; left + WIDE <= space.right - 0.01; left += STEP) {
    const right = left + WIDE;
    if (things.some((t) => t[0] < right + 0.01 && t[2] > left - 0.01 && t[1] < space.tallest && t[3] > space.floor)) continue;
    const below = blocks.filter((b) => b.left < right && b.right > left);
    if (below.some((b) => b.slants)) continue;
    const foot = Math.max(space.floor, ...below.map((b) => b.high));
    // Their foot is in the middle, and there it has to be level.
    const middle = below.filter((b) => b.left < left + WIDE * 0.72 && b.right > left + WIDE * 0.28);
    const under = middle.length ? middle.map((b) => b.high) : [space.floor];
    if (foot - Math.min(...under) > EVEN || (foot > space.floor + EVEN && !covers(middle, left + WIDE * 0.3, right - WIDE * 0.3))) continue;
    const high = Math.min(TALLEST, Math.min(space.roof(left), space.roof(right), space.tallest) - foot - AIR);
    if (high >= SHORTEST && (!best || high > best.high + 0.004)) best = { shelf: space.shelf, x: left + WIDE / 2, foot, high };
  }
  return best;
}

/** No gap between the books they would stand on. */
function covers(blocks: Block[], from: number, to: number): boolean {
  let at = from;
  for (const b of [...blocks].sort((a, c) => a.left - c.left)) if (b.left <= at + EVEN) at = Math.max(at, b.right);
  return at >= to;
}

/** Who lives in this bookcase today: whoever looks after the books first, and some callers. */
export function residents(library: Library, unit: Unit, day: string): string[] {
  const { units } = library.data;
  const n = units.findIndex((u) => u.id === unit.id);
  const { room } = persona;
  const here = room.map((p) => p.key);
  // Of a book club everybody has a bookcase; one librarian is wherever you are.
  const mine = here.length > MOST ? here.filter((_, k) => k % units.length === n) : here;
  const others = PERSONAS.filter((p) => p.key !== 'plain' && !here.includes(p.key))
    .map((p) => p.key)
    .sort((a, b) => chance(day + a) - chance(day + b))
    .filter((_, k) => k % units.length === n);
  return [...mine, ...others].slice(0, MOST);
}

const POSES: Pose[] = ['rest', 'show', 'read'];

/** How tall somebody can be here without an elbow or a book going through the side of the bookcase. */
export function fits(who: string, { x, high }: Spot, { left, right }: Pick<Space, 'left' | 'right'>, mirrored: boolean): number {
  const cuts = POSES.map((pose) => cutOf(who, pose)?.cut).filter((cut) => cut !== undefined);
  const [before, after] = [Math.max(1, ...cuts.map(([, , , , foot]) => foot)), Math.max(1, ...cuts.map(([, , w, , foot]) => w - foot))];
  const [a, b] = mirrored ? [after, before] : [before, after];
  return Math.min(high, ((x - left - 0.004) * TALL) / a, ((right - x - 0.004) * TALL) / b);
}

/** What somebody wrote about books in this bookcase, for when they are asked: another one first every day. */
export const notesOf = (library: Library, unit: Unit, who: string, day: string): Slip[] =>
  unit.compartments
    .flatMap((shelf) => library.itemsOn(shelf.id))
    .flatMap((item) => slipsIn(library, item.copy))
    .filter((slip) => slip.who === who && !slip.talk)
    .sort((a, b) => chance(day + a.id) - chance(day + b.id));

/** Where they stand, one on a shelf and not all in one corner. */
export function dwellersOf(library: Library, unit: Unit, spaces: Space[], blocks: (shelf: Id) => Block[], things: Footprint[], inSight: (spot: Spot) => boolean = () => true, day = new Date().toDateString()): Placed[] {
  const spots = spaces.flatMap((space) => spotOn(space, blocks(space.shelf), things) ?? []).filter(inSight);
  const taken: Spot[] = [];
  return residents(library, unit, day).flatMap((who, n) => {
    const far = (s: Spot) => Math.min(1, ...taken.map((t) => Math.hypot(t.x - s.x, t.foot - s.foot)));
    // At the height of the eyes rather than on the floor, and away from the others.
    const worth = (s: Spot) => far(s) * 1.2 + s.high * 2 - Math.abs(s.foot - 1.25) * 0.5 + 0.5 * chance(day + who + s.shelf);
    const spot = spots.filter((s) => !taken.some((t) => t.shelf === s.shelf)).sort((a, b) => worth(b) - worth(a))[0];
    if (!spot) return [];
    taken.push(spot);
    const left = spot.x > (unit.width * 0.001) / 2;
    const high = fits(who, spot, spaces.find((space) => space.shelf === spot.shelf)!, left);
    return { id: `who-${who}`, of: [], spec: { kind: 'librarian', label: who, size: [WIDE, high], deepest: 0.1, left, notes: notesOf(library, unit, who, day).slice(0, 8), turn: n }, at: [spot.x, spot.foot, 0], turn: 0, onShelf: true };
  });
}
