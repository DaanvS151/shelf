/** Small pieces of a known picture, looked for in a new one close to where they should be. It takes a few milliseconds, so it can be done for every picture of the camera. */
import { placesIn } from './features';
import { blurred, smaller, type Grey } from './picture';
import { put, sizeAt, type Pair, type Plane } from './plane';

const STEP = 0.75;
const HALF = 5; // points: a piece is eleven wide
const SIDE = 2 * HALF + 1;
const AREA = SIDE * SIDE;

interface Level {
  /** Its points for one of the whole. */
  scale: number;
  /** x, y in the known picture. */
  at: Float32Array;
  /** The pieces, each made even: nought on average, and one together. */
  pieces: Float32Array;
  count: number;
}

export type Known = Level[];

/** `inside` leaves out what doesn't belong to the bookcase. Smaller than `least` it is no longer looked for. */
export function known(picture: Grey, most: number, least = 48, inside?: (x: number, y: number) => boolean): Known {
  return smaller(picture, STEP, least).map(({ scale, picture: level }): Level => {
    const near = blurred(level, 0.7);
    const places = placesIn(near, blurred(near, 1.8), Math.max(120, Math.round(most * Math.sqrt(scale))), HALF + 2).filter(([x, y]) => !inside || inside((x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5));
    const at = new Float32Array(2 * places.length);
    const pieces = new Float32Array(AREA * places.length);
    places.forEach(([x, y], n) => {
      at.set([(x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5], 2 * n);
      cut(near, x, y, 1, 0, 0, 1, HALF, pieces, AREA * n);
      even(pieces, AREA * n);
    });
    return { scale, at, pieces, count: places.length };
  });
}

/** A square of a picture round x, y, whose sides run along (a, b) and (c, d). */
function cut({ w, h, data }: Grey, x: number, y: number, a: number, b: number, c: number, d: number, half: number, out: Float32Array, at = 0) {
  for (let j = -half, n = at; j <= half; j++) {
    for (let i = -half; i <= half; i++, n++) {
      let u = x + a * i + c * j;
      let v = y + b * i + d * j;
      u = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u;
      v = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v;
      const [x0, y0] = [u | 0, v | 0];
      const [fx, fy] = [u - x0, v - y0];
      const k = y0 * w + x0;
      out[n] = (1 - fy) * ((1 - fx) * data[k] + fx * data[k + 1]) + fy * ((1 - fx) * data[k + w] + fx * data[k + w + 1]);
    }
  }
}

function even(pieces: Float32Array, at: number): void {
  let [sum, all] = [0, 0];
  for (let n = at; n < at + AREA; n++) sum += pieces[n];
  sum /= AREA;
  for (let n = at; n < at + AREA; n++) all += (pieces[n] -= sum) ** 2;
  const f = all > 1 ? 1 / Math.sqrt(all) : 0;
  for (let n = at; n < at + AREA; n++) pieces[n] *= f;
}

export interface Held {
  pairs: Pair[];
  asked: number;
}

const WIDE = 2 * (HALF + 8) + 1;
const area = new Float32Array(WIDE * WIDE);
const likes = new Float32Array(17 * 17);

/** Where the pieces are in this picture, with `h` for where they should be. `reach` is how far from there to look, in points, and `alike` what is still taken for the same. */
export function look(known: Known, seen: Grey, h: Plane, reach: number, most: number, alike = 0.62): Held {
  const chosen: { level: Level; n: number; x: number; y: number; u: number; v: number }[] = [];
  for (const level of known) {
    for (let n = 0; n < level.count; n++) {
      const [x, y] = [level.at[2 * n], level.at[2 * n + 1]];
      const larger = sizeAt(h, x, y) / level.scale;
      if (larger < 0.84 || larger > (level.scale === 1 ? 1.4 : 1.19)) continue; // of what is nearer than ever there is no larger one
      const [u, v] = put(h, x, y);
      if (u < HALF || v < HALF || u > seen.w - HALF || v > seen.h - HALF) continue;
      chosen.push({ level, n, x, y, u, v });
    }
  }
  // Spread over the picture: they are sorted by strength per level already, so one of every so many would leave holes.
  const some = chosen.length > most ? spread(chosen, seen, most) : chosen;
  const pairs: Pair[] = [];
  const half = HALF + reach;
  const wide = 2 * half + 1;
  const many = 2 * reach + 1;
  for (const { level, n, x, y, u, v } of some) {
    const one = 1 / level.scale;
    const [ax, ay] = put(h, x + one, y);
    const [cx, cy] = put(h, x, y + one);
    const [a, b, c, d] = [ax - u, ay - v, cx - u, cy - v];
    cut(seen, u, v, a, b, c, d, half, area);
    let [best, bi, bj] = [-1, 0, 0];
    const p = AREA * n;
    for (let j = 0; j < many; j++) {
      for (let i = 0; i < many; i++) {
        let [sum, all, with_] = [0, 0, 0];
        for (let r = 0, k = p; r < SIDE; r++) {
          for (let q = (j + r) * wide + i, end = q + SIDE; q < end; q++, k++) {
            const w = area[q];
            sum += w;
            all += w * w;
            with_ += w * level.pieces[k];
          }
        }
        const spreadOut = all - (sum * sum) / AREA;
        const like = spreadOut > 60 ? with_ / Math.sqrt(spreadOut) : 0;
        likes[j * many + i] = like;
        if (like > best) [best, bi, bj] = [like, i, j];
      }
    }
    if (best < alike || bi === 0 || bj === 0 || bi === many - 1 || bj === many - 1) continue;
    const at = bj * many + bi;
    const between = (before: number, after: number) => Math.max(-0.5, Math.min(0.5, (before - after) / (2 * (before + after - 2 * best) || 1)));
    const i = bi - reach + between(likes[at - 1], likes[at + 1]);
    const j = bj - reach + between(likes[at - many], likes[at + many]);
    pairs.push([x, y, u + a * i + c * j, v + b * i + d * j, best - alike + 0.1]);
  }
  return { pairs, asked: some.length };
}

function spread<T extends { u: number; v: number }>(all: T[], { w, h }: Grey, most: number): T[] {
  const side = Math.sqrt((w * h) / most);
  const taken = new Map<number, T[]>();
  for (const one of all) {
    const tile = Math.floor(one.v / side) * 1000 + Math.floor(one.u / side);
    const list = taken.get(tile);
    if (list) list.push(one);
    else taken.set(tile, [one]);
  }
  const out: T[] = [];
  for (let n = 0; out.length < most; n++) {
    const round = [...taken.values()].flatMap((l) => (l[n] ? [l[n]] : []));
    if (!round.length) break;
    out.push(...round.slice(0, most - out.length));
  }
  return out;
}
