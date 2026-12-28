/** Places in a picture that can be found back in another one, each with what it looks like round there. */
import { blurred, smaller, type Grey } from './picture';

export interface Features {
  /** x, y in the picture, and the size at which it was seen. */
  at: Float32Array;
  /** 128 numbers for each: how strong the edges round it run each way. */
  looks: Uint8Array;
  count: number;
}

export const STEP = Math.SQRT1_2;
const CELLS = 4;
const WAYS = 8;
export const SIZE = CELLS * CELLS * WAYS;
const CELL = 4.5; // points
const TILE = 26; // points; so many places from every piece of the picture, or one bright shelf takes them all

/** `most`: how many places to keep in the largest size. */
export function featuresOf(picture: Grey, most: number, least = 60): Features {
  const at: number[] = [];
  const looks: Uint8Array[] = [];
  let keep = most;
  for (const { scale, picture: level } of smaller(picture, STEP, least)) {
    const near = blurred(level, 1);
    const found = placesIn(near, blurred(near, 1.6), Math.max(40, keep));
    for (const [x, y] of found) {
      at.push((x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5, 1 / scale);
      looks.push(lookAt(near, x, y));
    }
    keep *= 0.62;
  }
  const all = new Uint8Array(looks.length * SIZE);
  looks.forEach((l, n) => all.set(l, n * SIZE));
  return { at: Float32Array.from(at), looks: all, count: looks.length };
}

/** Blobs and corners, not edges: along an edge one place looks like the next, and a shelf of books is all edges. */
export function placesIn(near: Grey, far: Grey, most: number, edge = 14): [x: number, y: number, strength: number][] {
  const { w, h } = near;
  const d = new Float32Array(w * h);
  for (let n = 0; n < d.length; n++) d[n] = near.data[n] - far.data[n];
  const tiles = new Map<number, [number, number, number][]>();
  const across = Math.ceil(w / TILE);
  for (let y = edge; y < h - edge; y++) {
    for (let x = edge; x < w - edge; x++) {
      const n = y * w + x;
      const v = d[n];
      if (v > -1.2 && v < 1.2) continue;
      if (v > 0) {
        if (v <= d[n - 1] || v < d[n + 1] || v <= d[n - w] || v < d[n + w] || v <= d[n - w - 1] || v < d[n - w + 1] || v < d[n + w - 1] || v < d[n + w + 1]) continue;
      } else if (v >= d[n - 1] || v > d[n + 1] || v >= d[n - w] || v > d[n + w] || v >= d[n - w - 1] || v > d[n - w + 1] || v > d[n + w - 1] || v > d[n + w + 1]) continue;
      const xx = d[n - 1] + d[n + 1] - 2 * v;
      const yy = d[n - w] + d[n + w] - 2 * v;
      const xy = (d[n + w + 1] + d[n - w - 1] - d[n + w - 1] - d[n - w + 1]) / 4;
      const [sum, det] = [xx + yy, xx * yy - xy * xy];
      if (det <= 0 || (sum * sum) / det > 14) continue;
      const tile = Math.floor(y / TILE) * across + Math.floor(x / TILE);
      const dx = Math.max(-0.5, Math.min(0.5, (d[n - 1] - d[n + 1]) / (2 * xx)));
      const dy = Math.max(-0.5, Math.min(0.5, (d[n - w] - d[n + w]) / (2 * yy)));
      const list = tiles.get(tile);
      const place: [number, number, number] = [x + dx, y + dy, Math.abs(v)];
      if (list) list.push(place);
      else tiles.set(tile, [place]);
    }
  }
  // The strongest of each piece, and then the second of each, until there are enough.
  const lists = [...tiles.values()];
  for (const list of lists) list.sort((a, b) => b[2] - a[2]);
  const out: [number, number, number][] = [];
  for (let n = 0; out.length < most; n++) {
    const round = lists.flatMap((l) => (l[n] ? [l[n]] : []));
    if (!round.length) break;
    if (round.length > most - out.length) round.sort((a, b) => b[2] - a[2]);
    out.push(...round.slice(0, most - out.length));
  }
  return out;
}

const REACH = Math.ceil((CELL * (CELLS + 1)) / 2);
const FALL = Float32Array.from({ length: 2 * REACH + 1 }, (_, n) => Math.exp(-((n - REACH) ** 2) / (2 * (CELL * CELLS * 0.5) ** 2)));
const sums = new Float32Array(SIZE);

function lookAt({ w, h, data }: Grey, x: number, y: number): Uint8Array {
  sums.fill(0);
  const [cx, cy] = [Math.round(x), Math.round(y)];
  for (let j = -REACH; j <= REACH; j++) {
    const py = cy + j;
    if (py < 1 || py > h - 2) continue;
    const row = (py - y) / CELL + CELLS / 2 - 0.5;
    if (row <= -1 || row >= CELLS) continue;
    const r0 = Math.floor(row);
    const fr = row - r0;
    for (let i = -REACH; i <= REACH; i++) {
      const px = cx + i;
      if (px < 1 || px > w - 2) continue;
      const col = (px - x) / CELL + CELLS / 2 - 0.5;
      if (col <= -1 || col >= CELLS) continue;
      const n = py * w + px;
      const gx = data[n + 1] - data[n - 1];
      const gy = data[n + w] - data[n - w];
      const strong = Math.sqrt(gx * gx + gy * gy) * FALL[i + REACH] * FALL[j + REACH];
      if (strong < 0.01) continue;
      const c0 = Math.floor(col);
      const fc = col - c0;
      // Which of the eight ways, and how far on to the next: as good as an arc tangent, and much faster.
      const [ax, ay] = [gx < 0 ? -gx : gx, gy < 0 ? -gy : gy];
      const t = ax > ay ? ay / ax : ax / ay;
      const part = t * (1.273 - 0.273 * t);
      let way = ax > ay ? part : 2 - part;
      if (gx < 0) way = 4 - way;
      if (gy < 0) way = 8 - way;
      const whole = way | 0;
      const w0 = whole % WAYS;
      const fw = way - whole;
      const w1 = (w0 + 1) % WAYS;
      for (let a = 0; a < 2; a++) {
        const r = r0 + a;
        if (r < 0 || r >= CELLS) continue;
        const sr = strong * (a ? fr : 1 - fr);
        for (let b = 0; b < 2; b++) {
          const c = c0 + b;
          if (c < 0 || c >= CELLS) continue;
          const s = sr * (b ? fc : 1 - fc);
          const at = (r * CELLS + c) * WAYS;
          sums[at + w0] += s * (1 - fw);
          sums[at + w1] += s * fw;
        }
      }
    }
  }
  let all = 0;
  for (let n = 0; n < SIZE; n++) all += sums[n];
  const out = new Uint8Array(SIZE);
  if (all > 0) for (let n = 0; n < SIZE; n++) out[n] = Math.min(255, 512 * Math.sqrt(sums[n] / all));
  return out;
}
