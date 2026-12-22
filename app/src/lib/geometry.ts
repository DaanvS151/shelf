import type { Box, Matrix, Point, Item } from '../data/types';

/** Where a point on the front of a bookcase (mm) appears in its photo (px). */
export function project(m: Matrix, [x, y]: Point): Point {
  const w = m[2][0] * x + m[2][1] * y + m[2][2];
  return [(m[0][0] * x + m[0][1] * y + m[0][2]) / w, (m[1][0] * x + m[1][1] * y + m[1][2]) / w];
}

export const corners = ([x0, y0, x1, y1]: Box): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

export function bounds(points: Point[]): Box {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * The real width and height of a leaning book. A rectangle of w × h turned by an angle fills a
 * larger upright box; this solves the two equations for w and h.
 */
export function unlean([x0, y0, x1, y1]: Box, degrees: number): [width: number, height: number] {
  const [W, H] = [x1 - x0, y1 - y0];
  const a = Math.abs((degrees * Math.PI) / 180);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const d = c * c - s * s;
  if (d < 0.2) return [W, H];
  const w = (W * c - H * s) / d;
  const h = (H * c - W * s) / d;
  return w > 2 && h > 2 ? [w, h] : [W, H];
}

/** A lying book that looks less askew than this in a photo lies flat; from here on it is propped against something. */
export const ASKEW = 12;

const USUAL: [number, number] = [28, 205];

/** Thickness and height of a book in millimetres, whichever way it lies. */
export function sizeOf(item: Pick<Item, 'box' | 'lean' | 'flat' | 'size'>): [thickness: number, height: number] {
  if (item.size) return item.size;
  if (!item.box) return USUAL;
  const [w, h] = item.lean ? unlean(item.box, item.lean) : [item.box[2] - item.box[0], item.box[3] - item.box[1]];
  return item.flat ? [h, w] : [w, h];
}

/** The mapping from the unit square to four points (clockwise from the top left). */
export function fromSquare([a, b, c, d]: Point[]): Matrix {
  const [dx1, dx2, sx] = [b[0] - c[0], d[0] - c[0], a[0] - b[0] + c[0] - d[0]];
  const [dy1, dy2, sy] = [b[1] - c[1], d[1] - c[1], a[1] - b[1] + c[1] - d[1]];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return [
    [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0]],
    [b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]],
    [g, h, 1],
  ];
}

/** The way back: from a point in the picture to where it lies in the square. */
export function inverse(m: Matrix): Matrix {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g];
  const det = a * A + b * B + c * C;
  return [
    [A / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [C / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
}

/** Four corners that can be the front of a bookcase: in order, not folded over. */
export function isFront(corners: Point[]): boolean {
  return corners.every((p, n) => {
    const [q, r] = [corners[(n + 1) % 4], corners[(n + 2) % 4]];
    return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > 0.002;
  });
}

/** The middle of a shape by its weight: of a slanted one that isn't the middle of the box around it. */
export function middleOf(points: Point[]): Point {
  let [area, x, y] = [0, 0, 0];
  points.forEach((p, n) => {
    const q = points[(n + 1) % points.length];
    const cross = p[0] * q[1] - q[0] * p[1];
    [area, x, y] = [area + cross, x + (p[0] + q[0]) * cross, y + (p[1] + q[1]) * cross];
  });
  if (Math.abs(area) > 1) return [x / (3 * area), y / (3 * area)];
  const [x0, y0, x1, y1] = bounds(points);
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

const isIn = ([x, y]: Point, points: Point[]) =>
  points.filter(([ax, ay], n) => {
    const [bx, by] = points[(n + 1) % points.length];
    return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax);
  }).length % 2 === 1;

/** Where a few letters stand in a shape, and how large they can be to stay inside it. */
export function wordIn(points: Point[], letters: number, most: number): { x: number; y: number; size: number } {
  const [x, y] = middleOf(points);
  let size = most;
  const pokesOut = () => {
    const [w, h] = [0.36 * letters * size, 0.48 * size]; // half of it, with some air around it
    return ![[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]].every((p) => isIn(p as Point, points));
  };
  while (size > most / 3 && pokesOut()) size *= 0.92;
  return { x, y, size };
}
