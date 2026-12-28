/** What there is to say about one picture: is it lit, about here, out of the picture, or is this another bookcase? */
import type { Point } from './plane';
import type { Seen } from './work';

export type Hint = { on?: string } & (
  | { is: 'nothing' }
  | { is: 'other' }
  /** `n`: which of the books that are wanted on this bookcase. */
  | { is: 'there' | 'about'; n: number }
  | { is: 'aside'; n: number; way: Point }
);

export const middle = (shape: Point[]): Point => [0, 1].map((k) => shape.reduce((sum, p) => sum + p[k], 0) / shape.length) as Point;

export function hint(seen: Seen, { w, h }: { w: number; h: number }, wanted?: string): Hint {
  const { on, marks } = seen;
  if (!on) return { is: 'nothing' };
  if (!marks.length) return on === wanted ? { is: 'nothing' } : { is: 'other', on };
  const places = marks.map((mark, n) => {
    const [x, y] = middle(mark.shape);
    // How far it is outside the picture, as a part of it.
    const way: Point = [Math.min(0, x / w) + Math.max(0, x / w - 1), Math.min(0, y / h) + Math.max(0, y / h - 1)];
    return { n, way, sure: mark.sure, far: Math.hypot(...way) };
  });
  const best = places.sort((a, b) => a.far - b.far || Number(b.sure) - Number(a.sure) || a.n - b.n)[0];
  if (!best.far) return { is: best.sure ? 'there' : 'about', on, n: best.n };
  const [x, y] = best.way;
  const large = Math.max(Math.abs(x), Math.abs(y));
  return { is: 'aside', on, n: best.n, way: [Math.abs(x) > large / 3 ? Math.sign(x) : 0, Math.abs(y) > large / 3 ? Math.sign(y) : 0] };
}
