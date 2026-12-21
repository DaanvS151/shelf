import type { Box, Matrix, Point } from '../data/types';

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
