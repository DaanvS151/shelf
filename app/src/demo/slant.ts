/**
 * Books at any angle. A box around one that slants says little: near 45 degrees a thick short book
 * fills it just like a thin long one, and most of it is air or other books. So its corners tell how
 * thick, how long and how far askew it is, and two of them overlap where their outlines do.
 */
import type { Box, Item, Point } from '../data/types';
import { bounds, corners, sizeOf } from '../lib/geometry';

/** Where something is, in pixels or in millimetres, in the way an item has it. `size` goes with a lean. */
export type Shape = Pick<Item, 'box' | 'lean' | 'size' | 'flat'>;
type Placed = Shape & { box: Box };

/** What slants less than this stands straight, or lies level: no photo is taken quite level (backend imaging/spines.py). */
const STRAIGHT = { standing: 1.5, lying: 2.5 };
/** How thick a book is for its length, when that can't be told. */
const USUAL = 0.14;

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (dx: number, dy: number) => (Math.atan2(dy, dx) * 180) / Math.PI;
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const between = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** On which side of the line from `a` to `b` this is: more than nothing is the inside of an outline. */
const side = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

export const area = (points: Point[]) => points.reduce((sum, [x, y], n) => sum + x * points[(n + 1) % points.length][1] - points[(n + 1) % points.length][0] * y, 0) / 2;

/** As wide and as high as it is itself, seen the way it stands or lies. */
export function sidesOf(shape: Shape): [width: number, height: number] {
  const [thick, long] = sizeOf(shape);
  return shape.flat ? [long, thick] : [thick, long];
}

/** The four corners, clockwise from the top left as it stands or lies. */
export function outlineOf(shape: Shape): Point[] {
  const { box, lean } = shape;
  if (!box) return [];
  if (!lean) return corners(box);
  const [w, h] = sidesOf(shape);
  const [c, s] = [Math.cos(radians(lean)), Math.sin(radians(lean))];
  const [x, y] = between([box[0], box[1]], [box[2], box[3]]);
  return corners([-w / 2, -h / 2, w / 2, h / 2]).map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}

/**
 * Puts the corners of a spine in order, wherever they begin and whichever way round they go. What runs
 * more across than down lies; halfway between the two it is what it was called, and so is what is almost
 * as thick as it is long, such as a set in its box. Nothing when they are no four corners.
 */
export function spineOf(points: Point[], called = false): { corners: Point[]; flat: boolean } | undefined {
  const [x, y] = between(between(points[0], points[1]), between(points[2], points[3]));
  // The angle grows clockwise, as y runs down.
  const round = [...points].sort((a, b) => degrees(a[0] - x, a[1] - y) - degrees(b[0] - x, b[1] - y));
  if (!round.every((p, n) => side(p, round[(n + 1) % 4], round[(n + 2) % 4]) > 1)) return undefined;
  /** With its ends at this side and the one across. */
  const from = (n: number) => {
    const [a, b, c, d] = [...round.slice(n), ...round.slice(0, n)];
    const [one, other] = [between(a, b), between(c, d)];
    const [across, down] = [Math.abs(one[0] - other[0]), Math.abs(one[1] - other[1])];
    const flat = Math.min(across, down) > 0.75 * Math.max(across, down) ? called : across > down;
    const corners = flat ? (one[0] < other[0] ? [b, c, d, a] : [d, a, b, c]) : one[1] < other[1] ? [a, b, c, d] : [c, d, a, b];
    return { corners, flat, long: far(one, other) };
  };
  const [spine, other] = [from(0), from(1)].sort((a, b) => b.long - a.long);
  return spine.flat !== called && spine.long < 2 * other.long ? other : spine;
}

/** What four corners in that order say: the line through the middle from end to end, and how thick it is around that. */
export function shapeOf(points: Point[], flat = false): Placed {
  const [tl, tr, br, bl] = points;
  const [a, b] = flat ? [between(tl, bl), between(tr, br)] : [between(tl, tr), between(bl, br)];
  const slant = flat ? degrees(b[0] - a[0], b[1] - a[1]) : degrees(b[1] - a[1], a[0] - b[0]);
  const long = far(a, b);
  const size: [number, number] = [area(points) / long, long];
  const [x, y] = between(a, b);
  const [w, h] = flat ? [long, size[0]] : size;
  const box: Box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  if (Math.abs(slant) < (flat ? STRAIGHT.lying : STRAIGHT.standing)) return { box, lean: 0, size: undefined, flat };
  return { box: bounds(outlineOf({ box, lean: slant, size, flat })), lean: slant, size, flat };
}

/** A standing book of which only its box and its lean are known. At 45 degrees every book fits: then it is as thick as most are. */
function leaning(box: Box, lean: number): Placed {
  const [W, H] = [box[2] - box[0], box[3] - box[1]];
  const [c, s] = [Math.cos(radians(lean)), Math.abs(Math.sin(radians(lean)))];
  const d = c * c - s * s;
  const long = (W + H) / ((1 + USUAL) * (c + s));
  const size: [number, number] = Math.abs(d) < 0.2 ? [USUAL * long, long] : [(W * c - H * s) / d, (H * c - W * s) / d];
  // In a box that is too narrow for it, it can't lean like that.
  return Math.min(...size) > 0.02 * Math.max(...size) ? { box, lean, size, flat: false } : { box, lean: 0, size: undefined, flat: false };
}

type Size = { width: number; height: number };
/** From thousandths of a photo to its pixels. */
export const pixels = (points: Point[], { width, height }: Size) => points.map(([x, y]): Point => [(x * width) / 1000, (y * height) / 1000]);

/** Where something that was read is in a photo of this size, in pixels. */
export function inPixels({ box, corners: points, lean, flat }: { box: Box; corners?: Point[]; lean: number; flat: boolean }, size: Size): Placed {
  if (points) return shapeOf(pixels(points, size), flat);
  const px = bounds(pixels(corners(box), size));
  return lean && !flat ? leaning(px, lean) : { box: px, lean: 0, size: undefined, flat };
}

/** The same thing where this puts every point of it: moved, scaled or both. */
export function moved<T extends Placed>(thing: T, to: (p: Point) => Point): T {
  if (thing.lean) return { ...thing, ...shapeOf(outlineOf(thing).map(to), thing.flat) };
  const [x0, y0, x1, y1] = thing.box;
  return { ...thing, box: [...to([x0, y0]), ...to([x1, y1])] };
}

/** The part of the one that lies on the other. */
export const common = (a: Shape, b: Shape): Point[] =>
  outlineOf(b).reduce((part, p, n, all) => {
    const q = all[(n + 1) % 4];
    return part.flatMap((r, m): Point[] => {
      const next = part[(m + 1) % part.length];
      const [u, v] = [side(p, q, r), side(p, q, next)];
      const edge: Point[] = u * v < 0 ? [[r[0] + ((next[0] - r[0]) * u) / (u - v), r[1] + ((next[1] - r[1]) * u) / (u - v)]] : [];
      return u >= 0 ? [r, ...edge] : edge;
    });
  }, b.box ? outlineOf(a) : []);

/** How large that part is. */
export function shared(a: Shape, b: Shape): number {
  if (!a.box || !b.box) return 0;
  const [w, h] = [0, 1].map((n) => Math.min(a.box![n + 2], b.box![n + 2]) - Math.max(a.box![n], b.box![n]));
  if (w <= 0 || h <= 0) return 0;
  return a.lean || b.lean ? area(common(a, b)) : w * h;
}

/** The ends of the line through its middle: its head and its foot, or of what lies the left and the right one. */
export function endsOf(shape: Shape): [Point, Point] {
  const [tl, tr, br, bl] = outlineOf(shape);
  return shape.flat ? [between(tl, bl), between(tr, br)] : [between(tl, tr), between(bl, br)];
}

/** Where it stands: the lower one of its ends. Of what lies level that is its middle. */
export function foot(shape: Shape): Point {
  const [one, other] = endsOf(shape);
  if (!shape.flat) return other;
  return !shape.lean ? between(one, other) : shape.lean > 0 ? other : one;
}

/** The point of each that is in one place when they are the same thing, though it may lean now: their feet, or the middles of what lies. */
export const fixed = (a: Shape, b: Shape): [Point, Point] => (a.flat && b.flat ? [between(...endsOf(a)), between(...endsOf(b))] : [foot(a), foot(b)]);

/** Does the one stand or lie at another angle than the other? */
export function isTurned(a: Shape, b: Shape): boolean {
  const [one, other] = [a, b].map(({ flat, lean = 0 }) => (flat ? 90 : 0) + lean);
  return Math.abs(Math.sin(radians(one - other))) > 0.1;
}
