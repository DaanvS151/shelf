/**
 * Where the things in a photo of a shelf are on the front of the bookcase, in millimetres. The server
 * finds that out from the picture itself (backend imaging/); here the things in it have to tell.
 */
import type { Box, Id, Point } from '../data/types';
import { sizeOf } from '../lib/geometry';
import { area, fixed, isTurned, moved, outlineOf, shared, type Shape } from './slant';

/** A thing with a place and, when that is known, the book it is. */
export interface Mark extends Shape {
  box: Box;
  who?: Id;
}

type Line = [scale: number, shift: number];

/** From the pixels of a photo to millimetres. */
export interface Lie {
  across: Line;
  down: Line;
  /** Good enough to put new books in order, but not to say that a book is gone. */
  guess?: boolean;
}

export const onto = ({ across: [kx, x], down: [ky, y] }: Lie, [a, b, c, d]: Box): Box => [x + kx * a, y + ky * b, x + kx * c, y + ky * d];

/** The same for a thing, which may slant. */
export const laid = <T extends Mark>({ across: [kx, dx], down: [ky, dy] }: Lie, thing: T): T => moved(thing, ([x, y]) => [dx + kx * x, dy + ky * y]);

const room = (thing: Shape) => area(outlineOf(thing));
/** How well two things lie on each other, 0 to 1. */
export function match(a: Shape, b: Shape): number {
  const both = shared(a, b);
  return both && both / (room(a) + room(b) - both);
}
/** How much of the smaller of two things lies on the other, 0 to 1. */
export const share = (a: Shape, b: Shape) => shared(a, b) / (Math.min(room(a), room(b)) || 1);

/** Where a box is from left to right. */
export const middle = (box: Box) => (box[0] + box[2]) / 2;

export const around = (boxes: Box[]): Box => [
  Math.min(...boxes.map((b) => b[0])),
  Math.min(...boxes.map((b) => b[1])),
  Math.max(...boxes.map((b) => b[2])),
  Math.max(...boxes.map((b) => b[3])),
];

export function median(values: number[]): number {
  const all = values.sort((a, b) => a - b);
  return (all[(all.length - 1) >> 1] + all[all.length >> 1]) / 2;
}

const near = (k: number, by: number, times = 1.5) => k > by / times && k < by * times;

/** The line on which most of these points lie (pixels, millimetres), however far off the others are. */
function line(points: Point[], scale: number): Line {
  const slopes = points.flatMap(([a, u], n) => points.slice(n + 1).flatMap(([b, v]) => (Math.abs(v - u) > 100 ? [(v - u) / (b - a)] : [])));
  const slope = median(slopes);
  // The more books agree, the less it matters what the scale was thought to be.
  const k = near(slope, scale, points.length > 7 ? 3 : undefined) ? slope : scale;
  return [k, median(points.map(([a, u]) => u - k * a))];
}

type Pair = [inPhoto: Shape & { box: Box }, onShelf: Shape & { box: Box }];

function fit(pairs: Pair[], scale: number): Lie {
  // Of a book that leans now and didn't before, only its foot is where it was.
  const ends = (n: 0 | 1) => pairs.flatMap(([a, b]): Point[] => (isTurned(a, b) ? [fixed(a, b).map((p) => p[n]) as Point] : [[a.box[n], b.box[n]], [a.box[n + 2], b.box[n + 2]]]));
  const down = line(ends(1), scale);
  return { across: line(ends(0), down[0]), down };
}

/** The books in the photo that are known to stand here, once each. */
function byName(things: Mark[], known: Mark[]): Pair[] {
  const only = (all: Mark[], who?: Id) => (who && all.filter((m) => m.who === who).length === 1 ? all.find((m) => m.who === who) : undefined);
  return things.flatMap((t): Pair[] => {
    const there = only(things, t.who) && only(known, t.who);
    return there ? [[t, there]] : [];
  });
}

/** Slides the photo along the shelf until the things in it lie on what stood there, whatever that is called. */
async function byShape(things: Mark[], old: Mark[], scale: number, breathe: () => Promise<void>): Promise<Pair[]> {
  if (things.length < 4 || old.length < 4) return [];
  const [all, was] = [around(things.map((t) => t.box)), around(old.map((o) => o.box))];
  /** What stood where this is now, and how well they lie on each other. */
  const under = (t: Mark) => {
    let [best, most] = [old[0], 0];
    for (const o of old) {
      const fit = o.box[0] < t.box[2] && o.box[2] > t.box[0] ? match(o, t) : 0;
      if (fit > most) [best, most] = [o, fit];
    }
    return { best, most };
  };
  const tries: { lie: Lie; middle: number; fit: number }[] = [];
  for (let k = scale * 0.8; k < scale * 1.27; k *= 1.05) {
    const [first, last] = [was[0] - k * all[0], was[2] - k * all[2]].sort((a, b) => a - b);
    for (let x = first - 15; x <= last + 15; x += 6) {
      const lie: Lie = { across: [k, x], down: [k, was[3] - k * all[3]] };
      const fit = things.map((t) => laid(lie, t)).reduce((sum, t) => sum + under(t).most, 0) / things.length;
      tries.push({ lie, middle: x + (k * (all[0] + all[2])) / 2, fit });
    }
    await breathe();
  }
  const [best, ...others] = tries.sort((a, b) => b.fit - a.fit);
  const other = others.find((o) => Math.abs(o.middle - best.middle) > 40);
  if (best.fit < 0.55 || (other && other.fit > 0.95 * best.fit)) return []; // it could be anywhere
  return things.map((t) => [t, under(laid(best.lie, t)).best]);
}

/**
 * Lays a photo of `size` pixels on a shelf: on the books we know, on the shapes of what stood there,
 * or else next to the photo before it. `old` stood here before the scan, `earlier` is on earlier photos.
 */
export async function lay(things: Mark[], [w]: Point, shelf: Box, old: Mark[], earlier: Mark[], breathe: () => Promise<void>): Promise<Lie> {
  const long = (all: Mark[]) => median(all.map((m) => Math.max(...sizeOf(m))));
  const all = around(things.map((t) => t.box));
  const known = [...old, ...earlier];
  const scale = known.length ? long(known) / long(things) : Math.min((shelf[2] - shelf[0]) / w, (0.96 * (shelf[3] - shelf[1])) / long(things));
  const names = [old, earlier].flatMap((marks) => byName(things, marks));
  if (names.length > 3) return fit(names, scale);
  const shapes = await byShape(things, old, scale, breathe);
  if (shapes.length) return fit(shapes, scale);
  if (names.length > 1) return fit(names, scale);
  if (old.length && things.length >= 0.75 * old.length) {
    // As many things as stood here: this is the whole shelf.
    const was = around(old.map((o) => o.box));
    if (near((was[2] - was[0]) / (all[2] - all[0]), scale)) return fit([[{ box: all }, { box: was }]], scale);
  }
  if (names.length) return { ...fit(names, scale), guess: true };
  const start = earlier.length ? around(earlier.map((e) => e.box))[2] + 2 : shelf[0] + 8;
  const wide = Math.min(scale, Math.max(1, shelf[2] - start) / (all[2] - all[0])); // it ends where the shelf ends
  return { across: [wide, start - wide * all[0]], down: [scale, shelf[3] - scale * all[3]], guess: true };
}

/**
 * The part of the shelf that a photo tells about: between the outermost things in it, and up to the
 * end of the shelf where the photo runs past that. What stood just outside may only be out of view.
 */
export function reach(lie: Lie, [w, h]: Point, shelf: Box, things: Box[]): Box {
  const [photo, seen] = [onto(lie, [0, 0, w, h]), around(things)];
  return seen.map((edge, n) => (n < 2 ? (photo[n] < shelf[n] + 10 ? -Infinity : edge) : photo[n] > shelf[n] - 10 ? Infinity : edge)) as Box;
}
