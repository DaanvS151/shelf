/** Which places of one picture are which of another, and how the one lies in the other. */
import { SIZE, type Features } from './features';
import { fit, fitWell, possible, put, sizeAt, type Pair, type Plane } from './plane';

/** The looks of the bookcase, each also in 128 bits: whether each of its numbers is more than is usual for that one. */
export interface Drawers {
  features: Features;
  usual: Uint8Array;
  bits: Uint32Array;
}

export function sorted(features: Features): Drawers {
  const { looks, count } = features;
  const usual = new Uint8Array(SIZE);
  for (let d = 0; d < SIZE; d++) {
    const row = new Uint8Array(count);
    for (let n = 0; n < count; n++) row[n] = looks[n * SIZE + d];
    usual[d] = row.sort()[count >> 1];
  }
  return { features, usual, bits: inBits(features, usual) };
}

const WORDS = SIZE / 32;

function inBits({ looks, count }: Features, usual: Uint8Array): Uint32Array {
  const bits = new Uint32Array(count * WORDS);
  for (let n = 0; n < count; n++) for (let d = 0; d < SIZE; d++) if (looks[n * SIZE + d] > usual[d]) bits[n * WORDS + (d >> 5)] |= 1 << (d & 31);
  return bits;
}

function ones(v: number): number {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** So many are held against it exactly; the others differ too much in their bits already. */
const CLOSER = 28;

/** Of each place in the camera's picture the one it looks like, when no other comes near. The surest first. */
export function matched(seen: Features, { features: known, usual, bits }: Drawers, clear = 0.86): Pair[] {
  const out: { pair: Pair; sure: number }[] = [];
  const [a, b] = [seen.looks, known.looks];
  const mine = inBits(seen, usual);
  const apart = new Uint8Array(known.count);
  const often = new Uint32Array(SIZE + 1);
  for (let n = 0; n < seen.count; n++) {
    const [p, q, r, s] = [mine[WORDS * n], mine[WORDS * n + 1], mine[WORDS * n + 2], mine[WORDS * n + 3]];
    often.fill(0);
    for (let m = 0, k = 0; m < known.count; m++, k += WORDS) often[(apart[m] = ones(p ^ bits[k]) + ones(q ^ bits[k + 1]) + ones(r ^ bits[k + 2]) + ones(s ^ bits[k + 3]))]++;
    let most = 0;
    for (let sum = often[0]; sum < CLOSER && most < SIZE; ) sum += often[++most];
    const at = n * SIZE;
    let [first, second, which] = [Infinity, Infinity, -1];
    for (let m = 0; m < known.count; m++) {
      if (apart[m] > most) continue;
      const from = m * SIZE;
      let sum = 0;
      for (let d = 0; d < SIZE && sum < second; d += 16) {
        for (let e = d; e < d + 16; e++) {
          const v = a[at + e] - b[from + e];
          sum += v * v;
        }
      }
      if (sum >= second) continue;
      if (sum < first) {
        // The same place in the next size isn't another one.
        if (which < 0 || !same(known.at, m, which)) second = first;
        [first, which] = [sum, m];
      } else if (!same(known.at, m, which)) second = sum;
    }
    const sure = Math.sqrt(first / second);
    if (which >= 0 && sure < clear) out.push({ pair: [known.at[3 * which], known.at[3 * which + 1], seen.at[3 * n], seen.at[3 * n + 1]], sure });
  }
  return out.sort((p, q) => p.sure - q.sure).map((m) => m.pair);
}
const same = (at: Float32Array, a: number, b: number) => Math.hypot(at[3 * a] - at[3 * b], at[3 * a + 1] - at[3 * b + 1]) < 3 * Math.max(at[3 * a + 2], at[3 * b + 2]);

/** A row of numbers that looks like chance, and is the same every time. */
function chance(seed: number) {
  let s = seed;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32;
}

/** How the bookcase lies in the picture, by trying four pairs at a time and counting who agrees. */
export function agreed(pairs: Pair[], width: number, height: number, loose: number, tries = 12_000): { plane: Plane; count: number } | undefined {
  if (pairs.length < 8) return undefined;
  const random = chance(7);
  const n = pairs.length;
  let best: Plane | undefined;
  let count = 0;
  let need = tries;
  for (let t = 0; t < need; t++) {
    // The surest first, and all of them in the end.
    const among = Math.min(n, 12 + Math.floor((n * t) / 1500));
    const four = [0, 1, 2, 3].map(() => pairs[Math.floor(random() * among)]);
    if (new Set(four).size < 4 || !alike(four)) continue;
    const h = fit(four);
    if (!h || !possible(h, width, height)) continue;
    let agree = 0;
    for (let k = 0; k < n && agree + n - k > count; k++) {
      const [x, y, u, v] = pairs[k];
      const w = h[6] * x + h[7] * y + h[8];
      const dx = (h[0] * x + h[1] * y + h[2]) / w - u;
      const dy = (h[3] * x + h[4] * y + h[5]) / w - v;
      if (dx * dx + dy * dy < loose * loose) agree++;
    }
    if (agree > count) {
      [best, count] = [h, agree];
      need = Math.min(tries, Math.max(t + 400, 5 / (agree / n) ** 4));
    }
  }
  if (!best || count < 8) return undefined;
  const plane = fitWell(pairs, best, loose, 6) ?? best;
  if (!possible(plane, width, height)) return undefined;
  return { plane, count: pairs.filter(([x, y, u, v]) => { const [a, b] = put(plane, x, y); return Math.hypot(a - u, b - v) < loose; }).length };
}

/** Four pairs that lie the same way round here and there, and not on one line. */
function alike(four: Pair[]): boolean {
  for (let k = 0; k < 4; k++) {
    const [a, b, c] = [four[k], four[(k + 1) % 4], four[(k + 2) % 4]];
    const there = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const here = (b[2] - a[2]) * (c[3] - a[3]) - (b[3] - a[3]) * (c[2] - a[2]);
    if (there * here <= 0) return false;
  }
  return true;
}

/**
 * Once it is known roughly how the bookcase lies, each of its places only has to be looked for where it should be. That finds
 * several times as many as before, also in the corners where nothing was sure enough by itself.
 */
export function nearby(seen: Features, known: Features, h: Plane, reach: number, clear = 0.88): Pair[] {
  const cells = new Map<number, number[]>();
  const cell = (u: number, v: number) => Math.floor(v / reach) * 4096 + Math.floor(u / reach);
  for (let n = 0; n < seen.count; n++) {
    const key = cell(seen.at[3 * n], seen.at[3 * n + 1]);
    const list = cells.get(key);
    if (list) list.push(n);
    else cells.set(key, [n]);
  }
  const found = new Map<number, { pair: Pair; sum: number }>();
  const [a, b] = [seen.looks, known.looks];
  for (let m = 0; m < known.count; m++) {
    const [x, y, size] = [known.at[3 * m], known.at[3 * m + 1], known.at[3 * m + 2]];
    const [u, v] = put(h, x, y);
    const list = [-1, 0, 1].flatMap((j) => [-1, 0, 1].flatMap((i) => cells.get(cell(u + i * reach, v + j * reach)) ?? []));
    if (!list.length) continue;
    const large = size * sizeAt(h, x, y);
    let [first, second, which] = [Infinity, 45_000, -1];
    for (const n of list) {
      const [p, q, r] = [seen.at[3 * n], seen.at[3 * n + 1], seen.at[3 * n + 2] / large];
      if (r < 0.6 || r > 1.7 || (p - u) ** 2 + (q - v) ** 2 > reach * reach) continue;
      let sum = 0;
      for (let d = 0; d < SIZE && sum < second; d += 16) {
        for (let e = d; e < d + 16; e++) {
          const w = a[n * SIZE + e] - b[m * SIZE + e];
          sum += w * w;
        }
      }
      if (sum >= second) continue;
      const again = which >= 0 && Math.hypot(p - seen.at[3 * which], q - seen.at[3 * which + 1]) < 3;
      if (sum < first) {
        if (!again) second = Math.min(second, first);
        [first, which] = [sum, n];
      } else if (!again) second = sum;
    }
    const sure = Math.sqrt(first / second);
    if (which < 0 || sure > clear) continue;
    // Two places of the bookcase can't both be this one.
    const other = found.get(which);
    if (!other || other.sum > first) found.set(which, { pair: [x, y, seen.at[3 * which], seen.at[3 * which + 1], 1.1 - sure], sum: first });
  }
  return [...found.values()].map((f) => f.pair);
}
