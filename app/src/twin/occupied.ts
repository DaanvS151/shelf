/**
 * How full the shelves are: for every centimetre of the bookcase, how far books and ornaments stand
 * round it and how deep they go. The bookcase is baked empty; this is what makes the wood behind and
 * between the books dark. It is worked out from the books as they stand, so when one moves its
 * shade moves along.
 */
import type { Space } from './arrange';

export const CELL = 0.01;
/** Standing on its shelf or lying: the middle of what you see from the front, its size and its slant, and from where to where it is deep. */
export interface Taken {
  x: number;
  y: number;
  wide: number;
  high: number;
  roll: number;
  front: number;
  back: number;
}

export interface Occupied {
  width: number;
  height: number;
  /** Per cell: taken close by, taken in the wider surroundings, where it begins and where it ends (0 the front edge, 255 half a metre in). */
  data: Uint8Array;
}

const DEEP = 0.5;

/** The mean over a square round every cell; nothing beyond the shelf counts, so no board lets a shade through. */
function spread(from: Float32Array, wide: number, high: number, reach: number): Float32Array {
  let out = from;
  for (const [n, m, step, line] of [[wide, high, 1, wide], [high, wide, wide, 1]]) {
    const next = new Float32Array(out.length);
    for (let j = 0; j < m; j++) {
      // From one cell to the next one comes in and one goes out.
      const at = j * line, last = at + (n - 1) * step;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += out[Math.min(n - 1, Math.max(0, k)) * step + at];
      for (let i = 0; i < n; i++) {
        next[i * step + at] = sum / (2 * reach + 1);
        sum += (i + reach + 1 < n ? out[(i + reach + 1) * step + at] : out[last]) - (i > reach ? out[(i - reach) * step + at] : out[at]);
      }
    }
    out = next;
  }
  return out;
}

type Shelves = Pick<Space, 'left' | 'right' | 'floor' | 'tallest'>[];

/** All of it at once. */
export function occupied(unit: { width: number; height: number }, spaces: Shelves, taken: Taken[]): Occupied {
  const work = occupying(unit, spaces, taken);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** The same, one shelf at a time: between two of them there can be a picture. */
export function* occupying(unit: { width: number; height: number }, spaces: Shelves, taken: Taken[]): Generator<void, Occupied> {
  const [width, height] = [Math.ceil(unit.width / CELL), Math.ceil(unit.height / CELL)];
  const data = new Uint8Array(width * height * 4);
  for (const s of spaces) {
    const [x0, x1] = [Math.max(0, Math.round(s.left / CELL)), Math.min(width, Math.round(s.right / CELL))];
    const [y0, y1] = [Math.max(0, Math.round(s.floor / CELL)), Math.min(height, Math.round(s.tallest / CELL))];
    const [wide, high] = [x1 - x0, y1 - y0];
    if (wide <= 0 || high <= 0) continue;
    const full = new Float32Array(wide * high);
    const front = new Float32Array(wide * high);
    const back = new Float32Array(wide * high);
    for (const t of taken) {
      if (t.x < s.left - 0.03 || t.x > s.right + 0.03 || t.y < s.floor - 0.03 || t.y > s.tallest + 0.03) continue;
      const [c, n] = [Math.cos(t.roll), Math.sin(t.roll)];
      const [ex, ey] = [(Math.abs(c) * t.wide + Math.abs(n) * t.high) / 2, (Math.abs(n) * t.wide + Math.abs(c) * t.high) / 2];
      const to = (v: number, low: number, most: number) => Math.min(most, Math.max(0, Math.round(v / CELL) - low));
      const [i0, i1, j0, j1] = [to(t.x - ex, x0, wide), to(t.x + ex, x0, wide), to(t.y - ey, y0, high), to(t.y + ey, y0, high)];
      for (let j = j0; j < j1; j++)
        for (let i = i0; i < i1; i++) {
          const dx = (x0 + i + 0.5) * CELL - t.x;
          const dy = (y0 + j + 0.5) * CELL - t.y;
          if (Math.abs(c * dx + n * dy) > t.wide / 2 + CELL / 2 || Math.abs(c * dy - n * dx) > t.high / 2 + CELL / 2) continue;
          const at = j * wide + i;
          full[at] = 1;
          front[at] = Math.max(front[at], 1 - t.front / DEEP); // the one furthest forward
          back[at] = Math.max(back[at], t.back / DEEP);
        }
    }
    const [near, round, fore, aft] = [spread(full, wide, high, 1), spread(full, wide, high, 5), spread(front, wide, high, 2), spread(back, wide, high, 2)];
    const sum = spread(full, wide, high, 2);
    for (let j = 0; j < high; j++)
      for (let i = 0; i < wide; i++) {
        const at = j * wide + i;
        const share = Math.max(sum[at], 1e-3);
        const to = ((y0 + j) * width + x0 + i) * 4;
        data[to] = near[at] * 255;
        data[to + 1] = round[at] * 255;
        data[to + 2] = sum[at] > 1e-6 ? (1 - fore[at] / share) * 255 : 255;
        data[to + 3] = (aft[at] / share) * 255;
      }
    yield;
  }
  return { width, height, data };
}
