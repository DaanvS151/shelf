/** What every room is made with: scissors for small things, walls with windows you can see through, floors, carpets, pictures and lamps. */
import { blend, shift } from '../colour';
import type { Outline, Ring } from '../cut';
import { between, box, circle, cloud, hills, land, line, star, type Dice } from '../draw';
import type { Card, Flat, Row, Scene, Setting, Rug } from '../scene';
import { HALF, sheet, type Making, type Place } from './common';

export type Point = readonly [number, number];
export type Shape = Ring | Outline;
export type High = (x: number) => number;
/** Left, foot, right, top. */
export type Rect = [number, number, number, number];

// ---- The scissors: shapes that rooms are full of ----

export const many = <T>(count: number, make: (n: number, t: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n, count > 1 ? n / (count - 1) : 0.5));
export const pick = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];
export const rect = (l: number, b: number, r: number, t: number): Ring => [[l, b], [r, b], [r, t], [l, t]];
export const mirror = (ring: Ring): Ring => ring.map(([x, y]) => [-x, y] as const);
export const both = (rings: Ring[]): Ring[] => [...rings, ...rings.map(mirror)];
export const moved = (ring: Ring, x: number, y: number, size = 1, flip = 1): Ring => ring.map(([a, b]) => [x + a * size * flip, y + b * size] as const);

/** A flowing line through these points. */
export function flow(points: readonly Point[], steps = 5, closed = false): Point[] {
  const n = points.length;
  const p = (k: number) => (closed ? points[(k + n) % n] : points[Math.min(n - 1, Math.max(0, k))]);
  const out: Point[] = [];
  for (let k = 0; k < (closed ? n : n - 1); k++)
    for (let s = 0; s < steps; s++) {
      const [a, b, c, e, t] = [p(k - 1), p(k), p(k + 1), p(k + 2), s / steps];
      const at = (i: 0 | 1) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - e[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + e[i]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  return closed ? out : [...out, points[n - 1]];
}
export const soft = (points: readonly Point[], steps = 5): Ring => flow(points, steps, true);
/** As if it came from a lathe: only the right side is given, from the foot up, as [how far out, how high]. */
export const turned = (x: number, y: number, side: readonly Point[], size = 1, round = 0): Ring => {
  const right = round ? flow(side, round) : side;
  return [...right.map(([a, b]) => [x + a * size, y + b * size] as const), ...[...right].reverse().map(([a, b]) => [x - a * size, y + b * size] as const)];
};
/** A line as paper: string, wire, a branch. It may run out thin. */
export function ribbon(points: readonly Point[], wide: number, end = wide): Ring {
  const side = (s: number) =>
    points.map(([x, y], n) => {
      const [a, b] = [points[Math.max(0, n - 1)], points[Math.min(points.length - 1, n + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const w = (s * (wide + (end - wide) * (n / (points.length - 1)))) / 2;
      return [x - ((b[1] - a[1]) / long) * w, y + ((b[0] - a[0]) / long) * w] as const;
    });
  return [...side(1), ...side(-1).reverse()];
}
export const bounds = (ring: Ring): Rect => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];
export const grown = (ring: Ring, by: number): Ring => {
  const [l, b, r, t] = bounds(ring);
  const [x, y] = [(l + r) / 2, (b + t) / 2];
  return ring.map(([a, c]) => [x + (a - x) * (1 + (2 * by) / (r - l)), y + (c - y) * (1 + (2 * by) / (t - b))] as const);
};
/** What of it lies inside this box. */
export function within(ring: Ring, [l, b, r, t]: Rect): Ring {
  let out: Point[] = [...ring];
  for (const [i, edge, way] of [[0, l, 1], [0, r, -1], [1, b, 1], [1, t, -1]] as const)
    out = out.flatMap((p, n) => {
      const q = out[(n + 1) % out.length];
      const [a, c] = [(p[i] - edge) * way, (q[i] - edge) * way];
      const kept: Point[] = a >= 0 ? [p] : [];
      if (a >= 0 !== c >= 0) kept.push([p[0] + ((q[0] - p[0]) * a) / (a - c), p[1] + ((q[1] - p[1]) * a) / (a - c)]);
      return kept;
    });
  return out;
}
/** A frame round this hole, with bars across it. */
export function frame(ring: Ring, across = 2, up = 3, bar = 0.012, rim = 0.022): Outline {
  const [l, b, r, t] = bounds(ring);
  const [w, h] = [(r - l) / across, (t - b) / up];
  const holes = many(across * up, (n) => {
    const [x, y] = [l + (n % across) * w, b + Math.floor(n / across) * h];
    return within(ring, [x + (n % across ? bar / 2 : 0.001), y + (n >= across ? bar / 2 : 0.001), x + w - bar / 2, y + h - bar / 2]);
  });
  return { ring: grown(ring, rim), holes: holes.filter((hole) => hole.length > 2) };
}
/** A pointed arch, as in a church. */
export const pointed = (x: number, y: number, wide: number, high: number, steps = 9): Ring => {
  const w = wide / 2;
  const spring = high - wide * 0.86;
  const side = line(steps, (t) => [w - wide * (1 - Math.cos((t * Math.PI) / 3)), spring + wide * Math.sin((t * Math.PI) / 3)] as [number, number]);
  return turned(x, y, [[w, 0], ...side.slice(0, -1), [0.0005, high]]);
};
/** What stays of these boxes when the windows are cut out. */
export const around = (boxes: Rect[], holes: readonly Ring[]): Ring[] =>
  holes.map(bounds).reduce(
    (all, [l, b, r, t]) =>
      all.flatMap((a): Rect[] =>
        a[0] >= r || a[2] <= l || a[1] >= t || a[3] <= b ? [a] : ([[a[0], a[1], a[2], b], [a[0], t, a[2], a[3]], [a[0], Math.max(b, a[1]), l, Math.min(t, a[3])], [r, Math.max(b, a[1]), a[2], Math.min(t, a[3])]] as Rect[]).filter((c) => c[2] - c[0] > 0.004 && c[3] - c[1] > 0.004)),
    boxes,
  ).map((a) => rect(...a));

/** A strip that follows the top of the wall. */
export const band = (high: High, from: number, to: number, half = HALF): Ring => [...line(48, (t) => [-half + 2 * half * t, high(-half + 2 * half * t) + from] as [number, number]), ...line(48, (t) => [half - 2 * half * t, high(half - 2 * half * t) + to] as [number, number])];
/** A wall with a way through it, right down to the floor: the way is given as the ring of an arch. */
export const gate = (high: High, way: Ring, half = HALF): Ring => {
  const [first, second, ...rest] = way; // left foot, right foot, then up and over
  return [[-half, 0], ...line(48, (t) => [-half + 2 * half * t, high(-half + 2 * half * t)] as [number, number]), [half, 0], second, ...rest, first];
};
/** The lower edge of a cloth or a carpet, in bows. */
export const bows = (l: number, r: number, y: number, top: number, count: number, drop: number): Ring => [[r, top], [l, top], ...line(count * 6, (t) => [l + (r - l) * t, y - drop * Math.abs(Math.sin(t * count * Math.PI))] as [number, number])];
/** A curtain that is tied back. `wide` is negative for the one on the right. */
export function curtain(x: number, wide: number, low: number, top: number): { cloth: Ring; folds: Ring[] } {
  const h = top - low;
  const inner = flow([[x + wide, top], [x + wide * 0.9, top - h * 0.3], [x + wide * 0.34, low + h * 0.36], [x + wide * 0.5, low + h * 0.18], [x + wide * 0.56, low]], 6);
  return { cloth: [[x, low], [x, top], ...inner], folds: [0.3, 0.55, 0.8].map((s) => ribbon(inner.map(([a, b]) => [x + (a - x) * s, b] as const), 0.008, 0.012)) };
}
export const flame = (x: number, y: number, high: number, lean = 0): Ring => soft([[x, y], [x + high * 0.24, y + high * 0.2], [x + high * 0.2, y + high * 0.48], [x + (0.04 + lean) * high, y + high], [x - high * 0.14, y + high * 0.56], [x - high * 0.25, y + high * 0.24]], 4);
export const leaf = (x: number, y: number, long: number, way: number, wide = 0.16): Ring => {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return flow([[0, 0], [0.35, wide], [0.75, wide * 0.7], [1, 0], [0.75, -wide * 0.5], [0.35, -wide * 0.7]], 3, true).map(([a, b]) => [x + (a * c - b * s) * long, y + (a * s + b * c) * long] as const);
};

/** A long leaf that hangs over: from here, this long, in this direction, and how far it bows down. */
export const frond = (x: number, y: number, long: number, way: number, wide = 0.1, bow = 0.5): Ring => {
  const spine = line(8, (t) => [x + Math.cos(way) * long * t, y + Math.sin(way) * long * t - bow * long * t * t * Math.abs(Math.cos(way))] as [number, number]);
  const side = (s: number) => spine.map(([a, b], n): Point => {
    const [p, q] = [spine[Math.max(0, n - 1)], spine[Math.min(8, n + 1)]];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const w = s * wide * long * 0.5 * Math.sin(Math.PI * Math.min(1, (n / 8) ** 0.7)) ** 0.8;
    return [a - ((q[1] - p[1]) / len) * w, b + ((q[0] - p[0]) / len) * w];
  });
  return [...side(1), ...side(-1).reverse().slice(1, -1)];
};
/** A leaf for a pattern: there are hundreds of them, so it has few corners. */
const leaflet = (x: number, y: number, long: number, way: number, wide = 0.2): Ring => { const [c, q] = [Math.cos(way), Math.sin(way)]; return [[0, 0], [0.3, wide * 0.8], [0.68, wide * 0.8], [1, 0], [0.6, -wide * 0.8], [0.25, -wide * 0.7]].map(([a, b]) => [x + (a * c - b * q) * long, y + (a * q + b * c) * long] as const); };
/** One motif of a wallpaper, this high round this spot: what is printed in the second colour, and in the third. */
export type Motif = (x: number, y: number, s: number) => [Ring[], Ring[]];
const MOTIFS: Record<string, { wide: number; high: number; size: number; print: Motif }> = {
  damask: { wide: 0.115, high: 0.075, size: 0.112, print: (x, y, s) => [[turned(x, y - s * 0.5, [[0.02, 0], [0.09, 0.1], [0.04, 0.2], [0.17, 0.3], [0.25, 0.46], [0.15, 0.52], [0.18, 0.64], [0.09, 0.76], [0.001, 0.96]], s), ...[-1, 1].map((q) => leaflet(x + q * s * 0.07, y - s * 0.4, s * 0.42, Math.PI / 2 - q * 1.05, 0.2))], [turned(x, y - s * 0.14, [[0.001, 0], [0.09, 0.14], [0.001, 0.34]], s)]] },
  sprig: { wide: 0.1, high: 0.066, size: 0.08, print: (x, y, s) => [[ribbon([[x - s * 0.06, y - s * 0.5], [x + s * 0.03, y - s * 0.15], [x, y + s * 0.15]], s * 0.06), leaflet(x, y - s * 0.3, s * 0.4, 0.5, 0.26), leaflet(x + s * 0.01, y - s * 0.16, s * 0.4, 2.6, 0.26)], [star(x, y + s * 0.26, s * 0.24, 5, 0.55)]] },
  ogee: { wide: 0.124, high: 0.086, size: 0.17, print: (x, y, s) => [[-1, 1].flatMap((q) => [ribbon(flow([[x, y - s * 0.5], [x + q * s * 0.2, y - s * 0.3], [x + q * s * 0.355, y], [x + q * s * 0.2, y + s * 0.3], [x, y + s * 0.5]], 2), s * 0.034)]), [turned(x, y - s * 0.24, [[0.03, 0], [0.1, 0.08], [0.15, 0.2], [0.09, 0.27], [0.1, 0.35], [0.001, 0.5]], s)]] },
  leaves: { wide: 0.09, high: 0.075, size: 0.095, print: (x, y, s) => [[ribbon([[x - s * 0.1, y - s * 0.42], [x + s * 0.04, y - s * 0.2], [x + s * 0.08, y], [x - s * 0.08, y + s * 0.4]], s * 0.045), ...many(4, (n) => leaflet(x + s * (n % 2 ? 0.03 : 0.0), y - s * 0.3 + n * s * 0.19, s * 0.36, n % 2 ? 2.7 : 0.5, 0.3))], [circle(x - s * 0.1, y + s * 0.42, s * 0.075, 6)]] },
  fleur: { wide: 0.124, high: 0.088, size: 0.075, print: (x, y, s) => [[turned(x, y - s * 0.1, [[0.05, 0], [0.13, 0.26], [0.001, 0.6]], s), ...[-1, 1].map((q) => soft([[x + q * s * 0.06, y - s * 0.08], [x + q * s * 0.2, y + s * 0.2], [x + q * s * 0.36, y + s * 0.18], [x + q * s * 0.34, y + s * 0.02], [x + q * s * 0.22, y + s * 0.02], [x + q * s * 0.12, y - s * 0.12]], 2)), turned(x, y - s * 0.46, [[0.001, 0], [0.12, 0.14], [0.05, 0.3]], s)], [box(x, y - s * 0.15, s * 0.36, s * 0.07)]] },
};

/** Stones round an arch, like the hours round a clock. */
export const arched = (ring: Ring, r: number, wide: number, count: number): Ring[] => {
  const top = bounds(ring)[3] - r;
  return many(count, (_, t) => {
    const [a, half] = [t * Math.PI, (Math.PI / count) * 0.4];
    const at = (angle: number, out: number): Point => [out * Math.cos(angle), top + out * Math.sin(angle)];
    return [at(a - half, r + 0.004), at(a - half, r + wide), at(a + half, r + wide), at(a + half, r + 0.004)];
  });
};
/** Some of the stones of a wall, beside and over the way through. */
export const blocksAround = (d: Dice, way: Ring): Ring[] => {
  const boxes: Rect[] = [];
  for (let n = 0; n < 12; n++) for (let m = 0; m < 11; m++) {
    const x = -0.92 + m * 0.168 + (n % 2) * 0.08;
    if (x < 0.76 && n * 0.084 + 0.08 < 1.08 - 0.3 * Math.max(Math.abs(x), Math.abs(x + 0.16)) ** 2 && d() < 0.6) boxes.push([x, n * 0.084 + 0.006, x + 0.16, n * 0.084 + 0.08]);
  }
  return around(boxes, [grown(way, 0.012)]);
};
/** Every other strip of the cloth of a tent, from the ground to where it hangs from the pole. */
export const strips = (high: High, way: Ring, count = 13): Ring[] =>
  many(count, (n) => n).filter((n) => n % 2).flatMap((n) => {
    const [a, b] = [n, n + 1].map((m) => -1 + (2 * m) / count);
    // Slanting lines that all go to the top of the pole; what is in the way of the door is left out.
    const edge = (u: number, t: number): Point => { const x = u * HALF * (1 - t * 0.93); return [x, Math.min(high(x) - 0.012, 0.01 + t * (high(0) - 0.02))]; };
    const ring: Ring = [...line(16, (t) => edge(a, t) as [number, number]), ...line(16, (t) => edge(b, 1 - t) as [number, number])];
    const [l, , r, t] = bounds(way);
    return bounds(ring)[0] < r && bounds(ring)[2] > l && Math.abs(a + b) / 2 < 0.45 ? [within(ring, [-HALF, t + 0.02, HALF, 2])] : [ring];
  }).filter((r) => r.length > 2);

/** What is high stands flatter, or its corners would stick out of the book when it shuts. */
export const stand = (z: number, cards: Card[]) => sheet(z, cards, z < -0.2 ? 83 : 79);

// ---- Paintings ----

export type Painting = 'lady' | 'gentleman' | 'alps' | 'sea' | 'cottage' | 'vase' | 'horse';
/** What is on a canvas, from the back to the front: the foot of it in the middle, how wide and how high. */
export function painted(d: Dice, x: number, y: number, w: number, h: number, what: Painting): [string, Shape[]][] {
  const at = (all: readonly Point[]): Ring => within(all.map(([a, b]) => [x + a * w, y + b * h] as const), [x - w / 2, y, x + w / 2, y + h]);
  const s = Math.min(w, h * 0.8); // people keep their shape
  const by = (all: readonly Point[]): Ring => within(all.map(([a, b]) => [x + a * s, y + b * s] as const), [x - w / 2, y, x + w / 2, y + h]);
  const o = (a: number, b: number, r: number, squash = 1): Ring => by(circle(a, b, r, 16, squash));
  const ground = (low: number, high: number, rough: number): Ring => within(moved(hills(d, w / 2, h * low, h * high, rough).ring, x, y), [x - w / 2, y, x + w / 2, y + h]);
  const all = (colour: string): [string, Shape[]] => [colour, [box(x, y, w, h)]];
  const [skin, hair] = [pick(d, ['#e6bb94', '#d9a57c', '#e9c4a2']), pick(d, ['#4a2e22', '#8a5a30', '#2f2830', '#a8875c'])];
  if (what === 'lady') {
    const dress = pick(d, ['#a8475a', '#3d6f8e', '#4f7447', '#c98a4a']);
    return [all(pick(d, ['#4f5f52', '#5a4a42', '#48566a'])), [hair, [o(0, 0.77, 0.19, 1.05), o(0, 0.98, 0.09)]], [skin, [by([[-0.055, 0.4], [0.055, 0.4], [0.06, 0.62], [-0.06, 0.62]]), o(0, 0.72, 0.125, 1.2), by(soft([[-0.24, 0.36], [0, 0.3], [0.24, 0.36], [0.1, 0.46], [-0.1, 0.46]], 3))]], [dress, [by(soft([[-0.46, -0.1], [-0.42, 0.28], [-0.3, 0.42], [-0.18, 0.42], [0, 0.26], [0.18, 0.42], [0.3, 0.42], [0.42, 0.28], [0.46, -0.1]], 4))]], [hair, [by(soft([[-0.14, 0.74], [-0.09, 0.86], [0, 0.89], [0.09, 0.86], [0.14, 0.74], [0.17, 0.86], [0, 0.98], [-0.17, 0.86]], 3))]], ['#f3e6c8', [o(-0.12, 0.35, 0.026), o(-0.06, 0.31, 0.026), o(0, 0.295, 0.028), o(0.06, 0.31, 0.026), o(0.12, 0.35, 0.026)]]];
  }
  if (what === 'gentleman') {
    const coat = pick(d, ['#2f3a4a', '#5a2f34', '#33463a', '#4a3a34']);
    return [all(pick(d, ['#6a5a44', '#4d5a58', '#6a4a3c'])), [skin, [by([[-0.07, 0.4], [0.07, 0.4], [0.07, 0.62], [-0.07, 0.62]]), o(0, 0.72, 0.135, 1.22)]], [coat, [by(soft([[-0.5, -0.1], [-0.47, 0.32], [-0.3, 0.45], [-0.09, 0.5], [0, 0.3], [0.09, 0.5], [0.3, 0.45], [0.47, 0.32], [0.5, -0.1]], 4))]], ['#f3ead6', [by([[-0.08, 0.5], [0.08, 0.5], [0.05, 0.2], [0, 0.12], [-0.05, 0.2]])]], [hair, [by(soft([[-0.17, 0.66], [-0.18, 0.84], [-0.06, 0.94], [0.1, 0.93], [0.18, 0.82], [0.17, 0.66], [0.125, 0.78], [0, 0.84], [-0.125, 0.78]], 3)), ...(d() < 0.5 ? [by(soft([[-0.13, 0.7], [-0.12, 0.56], [0, 0.52], [0.12, 0.56], [0.13, 0.7], [0.05, 0.655], [-0.05, 0.655]], 3))] : [by(soft([[-0.07, 0.655], [0, 0.675], [0.07, 0.655], [0, 0.638]], 3))])]]];
  }
  if (what === 'alps') return [all('#c9d9d6'), ['#f0c766', [circle(x + w * 0.24, y + h * 0.74, h * 0.09, 14)]], ['#7d9aa6', [at([[-0.5, 0.3], [-0.3, 0.68], [-0.18, 0.5], [0.02, 0.86], [0.2, 0.52], [0.34, 0.64], [0.5, 0.36], [0.5, 0], [-0.5, 0]])]], ['#f3ecda', [at([[-0.36, 0.565], [-0.3, 0.68], [-0.24, 0.59], [-0.3, 0.6]]), at([[-0.1, 0.645], [0.02, 0.86], [0.12, 0.67], [0.06, 0.7], [0.01, 0.65], [-0.04, 0.7]])]], ['#5f8a6c', [ground(0.24, 0.42, 7)]], ['#3f6646', [ground(0.08, 0.24, 9), ...many(5, (n) => at([[-0.44 + n * 0.07, 0.12], [-0.38 + n * 0.07, 0.12], [-0.41 + n * 0.07, 0.36 - (n % 2) * 0.06]]))]]];
  if (what === 'sea') return [all('#e0c08c'), ['#f3e3b8', [at([[-0.5, 0.62], [-0.2, 0.7], [0.1, 0.66], [0.5, 0.74], [0.5, 0.8], [-0.5, 0.72]])]], ['#3f6b82', [at([[-0.5, 0], [0.5, 0], [0.5, 0.34], [-0.5, 0.34]])]], ['#5a3a2a', [at([[-0.24, 0.35], [0.26, 0.37], [0.19, 0.22], [-0.17, 0.22]]), at([[-0.01, 0.3], [0.01, 0.3], [0.01, 0.92], [-0.01, 0.92]])]], ['#f7ecd2', [at([[0.025, 0.4], [0.23, 0.44], [0.025, 0.88]]), at([[-0.025, 0.4], [-0.2, 0.42], [-0.025, 0.78]])]], ['#7fa8b4', [at([[-0.5, 0.16], [-0.3, 0.2], [-0.1, 0.15], [0.1, 0.2], [0.3, 0.15], [0.5, 0.2], [0.5, 0.12], [-0.5, 0.1]])]]];
  if (what === 'cottage') return [all('#d3dfd0'), ['#8fae92', [ground(0.4, 0.62, 5)]], ['#6f9058', [ground(0.18, 0.34, 6)]], ['#f0e0bc', [at([[-0.12, 0.26], [0.2, 0.26], [0.2, 0.48], [-0.12, 0.48]])]], ['#a8553c', [at([[-0.17, 0.47], [0.25, 0.47], [0.16, 0.7], [-0.08, 0.7]]), at([[0.08, 0.66], [0.13, 0.66], [0.13, 0.8], [0.08, 0.8]])]], ['#4a3a34', [at([[0.01, 0.26], [0.07, 0.26], [0.07, 0.42], [0.01, 0.42]])]], ['#3f6646', [circle(x - w * 0.33, y + h * 0.52, h * 0.19, 16), at([[-0.345, 0.2], [-0.315, 0.2], [-0.315, 0.4], [-0.345, 0.4]])]]];
  if (what === 'horse') return [all('#c9cfae'), ['#7f9a62', [at([[-0.5, 0], [0.5, 0], [0.5, 0.26], [-0.5, 0.3]])]], ['#7a4a2e', [at(soft([[-0.26, 0.46], [-0.24, 0.64], [0.06, 0.63], [0.16, 0.86], [0.24, 0.9], [0.33, 0.76], [0.29, 0.7], [0.2, 0.72], [0.15, 0.48], [0, 0.42]], 3)), ...[-0.24, -0.17, 0.07, 0.13].map((q) => at([[q, 0.12], [q + 0.028, 0.12], [q + 0.045, 0.52], [q - 0.01, 0.52]]))]], ['#33262a', [at(soft([[-0.24, 0.62], [-0.33, 0.5], [-0.31, 0.24], [-0.27, 0.46]], 3)), at(soft([[0.05, 0.64], [0.11, 0.88], [0.2, 0.93], [0.12, 0.72]], 3))]]];
  return [all('#4a3a3a'), ['#7d9a5c', many(5, (_, t) => leaf(x, y + h * 0.42, h * 0.32, Math.PI * (0.15 + 0.7 * t), 0.2))], ['#e08a6a', many(5, (_, t) => circle(x + h * 0.24 * Math.cos(Math.PI * (0.1 + 0.8 * t)), y + h * 0.5 + h * 0.25 * Math.sin(Math.PI * (0.1 + 0.8 * t)), h * 0.09, 12))], ['#f3dfa8', many(5, (_, t) => circle(x + h * 0.24 * Math.cos(Math.PI * (0.1 + 0.8 * t)), y + h * 0.5 + h * 0.25 * Math.sin(Math.PI * (0.1 + 0.8 * t)), h * 0.034, 8))], ['#9ab0b8', [turned(x, y + h * 0.1, [[w * 0.1, 0], [w * 0.2, h * 0.14], [w * 0.16, h * 0.28], [w * 0.1, h * 0.34]], 1, 3)]], ['#8a5f3c', [box(x, y, w, h * 0.12)]]];
}

// ---- What every room is made with ----

export const tools = (making: Making, back = false) => {
  const { d, mood } = making;
  const lit = mood.dark > 0.3;
  const card = (colour: string, shapes: readonly Shape[], lift: number, far = 0, more: Partial<Card> & { high?: number } = {}): Card => {
    const { high = 0.5, ...rest } = more;
    return { shapes: shapes.map((s) => ('ring' in s ? s : { ring: s })), tone: mood.tone(colour, far, { high }), lift, ...rest };
  };
  /** Something that burns when it is dark; `at` is where it shines, how wide and how much. */
  const glows = (colour: string, shapes: readonly Shape[], lift: number, at?: [number, number, number, number?, string?], more: Partial<Card> & { always?: boolean } = {}): Card => {
    const { always, ...rest } = more;
    const burns = lit || always;
    return { ...card(colour, shapes, lift), ...(burns && { tone: { top: colour, glow: 1.1 } }), ...(burns && at && { shine: { at: [at[0], at[1]], wide: at[2], much: at[3] ?? 0.45, colour: at[4] ?? '#ffbf6b' } }), thick: 0.005, ...rest };
  };
  /** The world behind the windows. `sun`: where one can see it. */
  const outside = ({ sun, high = 0.98, half = 0.9, land: lands = 'hills', from = 0.3 }: { sun: Point[]; high?: number; half?: number; land?: 'hills' | 'town' | 'none'; from?: number }): Card[] => {
    const night = mood.time === 'night';
    const covered = !['clear', 'wind'].includes(mood.weather);
    const cards: Card[] = [{ shapes: [{ ring: rect(-half, 0, half, high) }], tone: { top: mood.top, low: mood.low, high: high * 0.95, glow: night ? 0.35 : 0.9 } }];
    /** Out there it is as light as the day: the wall keeps the light of the scene off it. */
    const beyond = (colour: string, shapes: readonly Shape[], lift: number, far: number): Card => { const c = card(colour, shapes, lift, far); return { ...c, tone: { ...c.tone, glow: night ? 0.2 : 1 } }; };
    const at = pick(d, sun.map(([x, y]): Point => [x, y - 0.05])); // seen from above, what is behind the wall seems higher
    const shown = night || d() < 0.4; // not in every window the sun
    if (covered) cards.push({ ...card(blend(mood.low, mood.top, 0.45), sun.map(([x, y]) => cloud(d, x + 0.03, y - 0.02, 0.26, 4)), 0.03, 0.3), move: { how: 'drift', far: 0.02, takes: 14 } });
    else {
      if (!shown) cards.push({ ...beyond('#fffaf0', sun.map(([x, y]) => cloud(d, x + between(d, -0.05, 0.05), y - 0.03, between(d, 0.16, 0.24), 4)), 0.014, 0.1), move: { how: 'drift', far: 0.02, takes: 14 } });
      if (night) cards.push({ shapes: many(70, () => ({ ring: star(between(d, -half, half) * 0.97, between(d, from + 0.1, high - 0.03), between(d, 0.005, 0.012)) })).filter((s) => Math.hypot(s.ring[0][0] - at[0], s.ring[0][1] - at[1]) > 0.09), tone: { top: '#fff0c0', glow: 1.6 }, lift: 0.008, thick: 0.002 });
      const sunny = night ? mood.sun : blend(mood.sun, '#ffb42e', 0.7); // so nobody takes the sun for the moon
      if (shown) cards.push({ shapes: [{ ring: circle(...at, night ? 0.052 : 0.06, 30) }], tone: { top: sunny, glow: 1.4 }, lift: 0.014, part: 'sun', shine: { at: [at[0], at[1]], wide: 0.5, much: 0.5, colour: sunny } });
    }
    // When it snows, the hills, the roofs and the trees are white.
    const white = (colour: string, snow: string, much: number) => (mood.weather === 'snow' ? blend(colour, snow, much) : colour);
    if (lands === 'hills') {
      // Hills, a village with its steeple, and trees near by, wherever there is a window.
      const seen = sun.map(([x]) => x);
      const spire = pick(d, seen) + between(d, -0.03, 0.03);
      const crown = (x: number, y: number, r: number): Ring => soft(many(7, (n) => { const a = (n / 7) * Math.PI * 2; return [x + r * Math.cos(a) * between(d, 0.85, 1.12), y + r * 1.15 * Math.sin(a) * between(d, 0.85, 1.12)] as Point; }), 3);
      const near = many(Math.round(half * 9), (_, t) => { const x = (t * 2 - 1) * half * 0.94 + between(d, -0.05, 0.05); return { x, r: between(d, 0.025, 0.048), y: from + between(d, -0.01, 0.02) }; });
      cards.push(
        beyond(white('#7fa39a', '#dbe6ea', 0.75), [hills(d, half, from + 0.06, from + 0.17, 2)], 0.018, 0.7),
        beyond(white('#5f8a6c', '#e6eeee', 0.8), [hills(d, half, from + 0.01, from + 0.1, 2.8)], 0.024, 0.45),
        beyond('#e6d3ac', [box(spire, from, 0.03, 0.115), box(spire - 0.05, from, 0.075, 0.055), box(spire + 0.055, from, 0.05, 0.045)], 0.03, 0.3),
        beyond(white('#b0523c', '#ffffff', 0.85), [[[spire - 0.02, from + 0.113], [spire + 0.02, from + 0.113], [spire, from + 0.195]], [[spire - 0.092, from + 0.053], [spire - 0.012, from + 0.053], [spire - 0.03, from + 0.088], [spire - 0.074, from + 0.088]], [[spire + 0.026, from + 0.043], [spire + 0.084, from + 0.043], [spire + 0.055, from + 0.075]]], 0.033, 0.25),
        { ...beyond(night ? '#ffd27a' : '#6a5a52', [box(spire - 0.065, from + 0.02, 0.012, 0.016), box(spire - 0.04, from + 0.02, 0.012, 0.016), box(spire + 0.055, from + 0.014, 0.012, 0.015), box(spire, from + 0.07, 0.01, 0.018)], 0.036, night ? 0 : 0.2), ...(night && { tone: { top: '#ffd27a', glow: 1.3 } }), thick: 0.002 },
        beyond(white('#4c7350', '#fafcfb', 0.9), [hills(d, half, from - 0.05, from + 0.035, 3.4)], 0.04, 0.2),
        beyond(white('#3f6646', '#dfe9e6', 0.5), near.map(({ x, y, r }) => crown(x, y + r, r)), 0.045, 0.12), beyond('#6a5038', near.map(({ x, y }) => box(x, y - 0.06, 0.009, 0.07)), 0.043, 0.12),
      );
    }
    if (lands === 'town') {
      const roofs: Shape[] = [];
      const [lights, caps]: Ring[][] = [[], []];
      for (let x = -half; x < half - 0.1; ) {
        const [w, h] = [between(d, 0.07, 0.13), from + between(d, 0.03, 0.2)];
        const peaked = d() < 0.5;
        roofs.push(peaked ? [[x, 0], [x + w, 0], [x + w, h], [x + w / 2, h + w * 0.45], [x, h]] : rect(x, 0, x + w, h));
        caps.push(peaked ? [[x - 0.003, h - 0.004], [x + w / 2, h + w * 0.45 - 0.014], [x + w + 0.003, h - 0.004], [x + w + 0.003, h + 0.006], [x + w / 2, h + w * 0.45 + 0.008], [x - 0.003, h + 0.006]] : rect(x - 0.002, h - 0.004, x + w + 0.002, h + 0.009));
        for (let y = h - 0.035; y > from - 0.1; y -= 0.036) for (const s of [0.28, 0.66]) if (d() < 0.5) lights.push(box(x + w * s, y, 0.014, 0.018));
        x += w + 0.004;
      }
      if (mood.weather === 'snow') cards.push({ ...beyond('#eef4f8', caps, 0.026, 0.3), thick: 0.002 });
      cards.push(beyond('#46536b', roofs, 0.02, 0.45), { shapes: lights.map((ring) => ({ ring })), tone: lit ? { top: '#ffd27a', glow: 1.3 } : mood.tone('#c9d6da', 0.5), lift: 0.03, thick: 0.002 });
    }
    if (mood.weather === 'rain' || mood.weather === 'storm') cards.push({ ...card('#dbe8ee', many(80, () => { const [x, y] = [between(d, -half + 0.05, half - 0.05), between(d, from, high - 0.08)]; return [[x, y], [x + 0.004, y], [x + 0.022, y + 0.06], [x + 0.018, y + 0.06]] as Ring; }), 0.05), thick: 0.002 });
    if (mood.weather === 'snow') cards.push({ ...card('#fbfaf4', many(90, () => circle(between(d, -half + 0.03, half - 0.03), between(d, from, high - 0.03), between(d, 0.005, 0.01), 7)), 0.05), thick: 0.002, move: { how: 'bob', far: 0.02, takes: 5 } });
    return cards;
  };
  /** The wall itself, with real holes for the windows and a pattern in a second tone. */
  const wall = ({ high, colour, second = shift(colour, 0.045), holes = [], pattern = 'stripes', from = 0, far = 0.16, edge, third = shift(colour, 0.1, 1.15) }: { high: number | High; colour: string; second?: string; holes?: Ring[]; pattern?: 'stripes' | 'planks' | 'blocks' | 'tiles' | 'dots' | 'damask' | 'sprig' | 'ogee' | 'leaves' | 'fleur' | 'none'; from?: number; far?: number; edge?: string; third?: string }): Card[] => {
    const top: High = typeof high === 'number' ? () => high : high;
    const flat = typeof high === 'number';
    const most = Math.max(...line(20, (t) => [0, top(-HALF + 2 * HALF * t)]).map((p) => p[1]));
    const shapes: Ring[] = [];
    const more: Ring[] = [];
    if (pattern === 'stripes' || pattern === 'planks') {
      const [step, w] = pattern === 'stripes' ? [0.075, 0.036] : [0.092, 0.084];
      const boxes: Rect[] = [];
      for (let x = -HALF + 0.012; x < HALF - 0.03; x += step) boxes.push([x, from, Math.min(HALF - 0.008, x + w), Math.min(top(x), top(x + w)) - 0.012]);
      shapes.push(...around(boxes, holes));
    } else if (pattern === 'blocks' || pattern === 'tiles') {
      const [w, h, gap] = pattern === 'blocks' ? [0.17, 0.082, 0.008] : [0.062, 0.062, 0.005];
      const boxes: Rect[] = [];
      for (let y = from, n = 0; y < most; y += h, n++)
        for (let x = -HALF - (n % 2 && pattern === 'blocks' ? w / 2 : 0); x < HALF; x += w) {
          const b: Rect = [Math.max(-HALF + 0.008, x), y, Math.min(HALF - 0.008, x + w - gap), y + h - gap];
          if (b[2] - b[0] > 0.02 && b[3] < Math.min(top(b[0]), top(b[2])) - 0.01 && (pattern === 'tiles' || d() < 0.62)) boxes.push(b);
        }
      shapes.push(...around(boxes, holes));
    } else if (pattern === 'dots')
      for (let y = from + 0.05, n = 0; y < most - 0.05; y += 0.085, n++)
        for (let x = -0.88 + (n % 2) * 0.055; x < 0.9; x += 0.11) if (holes.map(bounds).every(([l, b, r, t]) => x < l - 0.02 || x > r + 0.02 || y < b - 0.02 || y > t + 0.02) && y < top(x) - 0.04) shapes.push(star(x, y, 0.017, 4, 0.45));
    if (pattern in MOTIFS) {
      const { wide, high: h, size, print } = MOTIFS[pattern];
      const [boxes, half] = [holes.map(bounds), size / 2];
      const count = Math.floor((HALF - 0.02) / wide);
      for (let y = from + half * 0.9, n = 0; y < most - half - 0.05; y += h, n++)
        for (let c = -count; c <= count; c++) {
          const x = (c + (n % 2) / 2) * wide;
          // A motif in the crease would be cut in two: there the paper is joined, as real paper is.
          if (Math.abs(x) > HALF - half * 0.6 || y > top(x) - half - 0.05 || !boxes.every(([l, b, r, t]) => x < l - half * 0.4 || x > r + half * 0.4 || y < b - half * 0.8 || y > t + half * 0.8)) continue;
          const [a, b] = print(x, y, size);
          shapes.push(...a);
          more.push(...b);
        }
    }
    return [
      { shapes: [flat ? { ring: rect(-HALF, 0, HALF, most), holes } : { ...land(HALF, top), holes }], tone: mood.tone(colour, far, { high: 0.9 }) },
      ...(shapes.length ? [{ ...card(second, shapes, 0.003, far, { high: 0.9 }), thick: 0.0062 }] : []),
      ...(more.length ? [{ ...card(third, more, 0.0045, far, { high: 0.9 }), thick: 0.0062 }] : []),
      // The cornice: a moulding over a row of little teeth.
      ...(edge ? [
        card(edge, [band(top, -0.034, 0.014)], 0.03, far * 0.6, { high: 2 }), card(shift(edge, 0.05), [band(top, -0.004, 0.02)], 0.037, far * 0.6, { high: 2 }),
        card(shift(edge, -0.03), many(38, (n) => { const x = -0.905 + n * 0.0489; return box(x, top(x) - 0.054, 0.026, 0.024); }), 0.024, far * 0.6, { high: 2 }), card(shift(edge, -0.1), [band(top, -0.066, -0.028)], 0.012, far * 0.6, { high: 2 }),
      ] : []),
    ];
  };
  /** Wood along the foot of the wall, with panels cut into it. */
  const panelling = (high: number, colour: string, count = 11, far = 0.1): Card[] => {
    const w = (HALF * 2) / count;
    return [
      card(shift(colour, -0.05), [rect(-HALF, 0, HALF, high)], 0.01, far),
      card(colour, [{ ring: rect(-HALF, 0, HALF, high), holes: many(count, (n) => rect(-HALF + n * w + 0.024, 0.05, -HALF + (n + 1) * w - 0.024, high - 0.035)) }, rect(-HALF, high - 0.012, HALF, high + 0.012)], 0.018, far),
    ];
  };
  /** Paintings on the wall, all in one kind of frame: at, how wide, how high, and what is on them. Upright they are portraits, as a rule. */
  const pictures = (all: [number, number, number, number, Painting?][], colour: string, lift: number): Card[] => [
    ...all.flatMap(([x, y, w, h, what], n) => painted(d, x, y, w, h, what ?? (h > w ? (['lady', 'gentleman'] as const)[(n + Math.floor(d() * 2)) % 2] : pick(d, ['alps', 'sea', 'cottage'] as const))).map(([c, shapes], m) => card(c, shapes, lift + m * 0.0025, 0.1, { thick: 0.003 }))),
    card(shift(colour, -0.13), all.map(([x, y, w, h]) => ({ ring: box(x, y - 0.012, w + 0.024, h + 0.024), holes: [box(x, y + 0.002, w - 0.004, h - 0.004)] })), lift + 0.018, 0.06, { thick: 0.004 }),
    card(colour, all.flatMap(([x, y, w, h]): Shape[] => [{ ring: box(x, y - 0.024, w + 0.048, h + 0.048), holes: [box(x, y - 0.008, w + 0.016, h + 0.016)] }, ...[-1, 1].flatMap((q) => [y - 0.018, y + h + 0.018].map((c) => circle(x + q * (w / 2 + 0.018), c, 0.013, 10)))]), lift + 0.024, 0.05),
    card(shift(colour, 0.1), all.map(([x, y, w, h]) => ({ ring: box(x, y - 0.018, w + 0.036, h + 0.036), holes: [box(x, y - 0.014, w + 0.028, h + 0.028)] })), lift + 0.031, 0.05, { thick: 0.003 }),
  ];
  /** A fire that always burns: two sheets of flames that sway against each other. */
  const fire = (x: number, y: number, wide: number, high: number, lift: number): Card[] => {
    const row = (count: number, tall: number): Ring[] => many(count, (n, t) => flame(x + (t - 0.5) * wide * (count > 1 ? 0.72 : 0), y, high * tall * (1 - Math.abs(t - 0.5) * 0.9) * between(d, 0.85, 1.1), n % 2 ? 0.1 : -0.1));
    return [
      glows('#e2521f', row(4, 1), lift, [x, y + high * 0.45, wide * 3, 0.26, '#ff8a3a'], { always: true, tone: { top: '#a83200', low: '#c86a00', high: y + high * 0.9, glow: mood.dark > 0.6 ? 0.2 : 0.5 }, part: 'fire', move: { how: 'rock', far: 0.06, takes: 1.3, about: [x, y] } }),
      glows('#ffb02e', row(3, 0.62), lift + 0.008, undefined, { always: true, tone: { top: '#e0a000', glow: mood.dark > 0.6 ? 0.3 : 0.5 }, part: 'fire', move: { how: 'rock', far: 0.08, takes: 0.9, about: [x, y], after: 0.4 } }),
      glows('#ffe08a', row(2, 0.34), lift + 0.014, undefined, { always: true, tone: { top: '#ffe680', glow: 0.7 }, part: 'fire', move: { how: 'rock', far: 0.1, takes: 0.7, about: [x, y], after: 0.2 } }),
    ];
  };
  /** Candles, all on one card: at and how high. */
  const candles = (all: [number, number, number][], lift: number, wide = 0.35, much = 0.5): Card[] => [
    card('#f3e6c8', all.map(([x, y, h]) => box(x, y, 0.014, h)), lift),
    glows('#ffd37a', all.map(([x, y, h]) => flame(x, y + h + 0.002, 0.034)), lift + 0.004, [all.reduce((sum, c) => sum + c[0], 0) / all.length, all[0][1] + all[0][2] + 0.02, wide, much], { always: true, part: 'candle' }),
  ];
  const drapes = (x: number, wide: number, low: number, top: number, colour: string, lift: number, far = 0.05): Card[] => {
    const all = [curtain(x - wide / 2, wide * 0.36, low, top), curtain(x + wide / 2, -wide * 0.36, low, top)];
    return [card(colour, all.map((c) => c.cloth), lift, far), card(shift(colour, -0.07), all.flatMap((c) => c.folds), lift + 0.004, far)];
  };
  /** Bookcases full of books, all on the same few cards: left, foot, right, top, and how many shelves. Some lie, some lean, and here and there stands a thing. */
  const books = (cases: [number, number, number, number, number][], lift: number, wood: string, far = 0.08, colours = ['#a8402f', '#2f5f73', '#c99a45', '#58734c', '#6d4a6a', '#e3cfa6']): Card[] => {
    const all: Ring[][] = colours.map(() => []);
    const [bands, pots]: [Ring[], Ring[]] = [[], []];
    for (const [l, y, r, top, shelves] of cases) for (let s = 0, h = (top - y) / shelves; s < shelves; s++) {
      const foot = y + s * h + 0.012;
      let last = -1;
      for (let x = l + 0.02; x < r - 0.034; ) {
        const [w, tall, room] = [between(d, 0.014, 0.027), h * between(d, 0.54, 0.82), r - 0.018 - x];
        const what = d();
        if (what < 0.035 && room > 0.09) {
          // A few that lie on each other.
          for (let q = 0; q < 3; q++) all[Math.floor(d() * colours.length)].push(rect(x + 0.003 + q * 0.004, foot + q * h * 0.14, x + 0.068 - q * 0.005, foot + (q + 1) * h * 0.14 - 0.002));
          x += 0.078;
        } else if (what < 0.055 && room > 0.06) {
          pots.push(turned(x + 0.025, foot, [[0.01, 0], [0.018, h * 0.2], [0.009, h * 0.44], [0.013, h * 0.54]], 1, 2));
          x += 0.052;
        } else {
          let c = Math.floor(d() * colours.length);
          if (c === last) c = (c + 1) % colours.length;
          last = c;
          const lean = what > 0.95 && room > 0.06 ? h * 0.13 : 0;
          all[c].push([[x + lean, foot], [x + lean + w - 0.0025, foot], [x + w - 0.0025, foot + tall], [x, foot + tall]]);
          if (!lean && w > 0.018) bands.push(rect(x, foot + tall * 0.76, x + w - 0.0025, foot + tall * 0.81), rect(x, foot + tall * 0.18, x + w - 0.0025, foot + tall * 0.22));
          x += w + lean;
        }
      }
    }
    return [
      card(shift(wood, -0.14), cases.map(([l, y, r, top]) => rect(l, y, r, top)), lift, far),
      ...all.map((shapes, n) => card(colours[n], shapes, lift + 0.008 + n * 0.0015, far, { thick: 0.005 })),
      card('#e6c678', bands, lift + 0.0178, far, { thick: 0.0025 }), card('#8fb0b0', pots, lift + 0.012, far),
      card(wood, cases.flatMap(([l, y, r, top, shelves]) => { const h = (top - y) / shelves; return [{ ring: rect(l - 0.012, y, r + 0.012, top + 0.02), holes: many(shelves, (s) => rect(l + 0.014, y + s * h + 0.012, r - 0.014, y + (s + 1) * h - 0.004)) }, rect(l - 0.024, top + 0.018, r + 0.024, top + 0.04)]; }), lift + 0.022, far),
      card(shift(wood, 0.06), cases.flatMap(([l, y, r, top, shelves]) => [rect(l - 0.028, top + 0.034, r + 0.028, top + 0.044), ...many(shelves, (s) => rect(l + 0.014, y + (s * (top - y)) / shelves + 0.006, r - 0.014, y + (s * (top - y)) / shelves + 0.0105))]), lift + 0.0285, far, { thick: 0.003 }),
    ];
  };
  /** A lamp on a chain, or on a foot: the shade shines. */
  const shade = (x: number, y: number, wide: number, colour: string, lift: number, shine = 0.6): Card => glows(colour, [turned(x, y, [[wide / 2, 0], [wide * 0.24, wide * 0.56]])], lift, [x, y, shine]);
  /** A plant in a pot: a palm that hangs over, or broad leaves that stand up. */
  const plant = (x: number, y: number, size: number, lift: number, pot = '#b0603c', kind: 'palm' | 'broad' = 'palm'): Card[] => {
    const part = `plant${x}`;
    const sway = { how: 'rock', far: 0.02, takes: 5, about: [x, y] as [number, number] } as const;
    const [root, count] = [y + size * 0.3, kind === 'palm' ? 9 : 7];
    const all = many(count, (n, t) => {
      const way = Math.PI * (kind === 'palm' ? 0.1 + 0.8 * t : 0.2 + 0.6 * t) + between(d, -0.06, 0.06);
      const long = size * (kind === 'palm' ? 0.86 : 0.78) * between(d, 0.86, 1.08) * (0.86 + 0.24 * Math.sin(Math.PI * t));
      return { back: n % 2 === 0, ring: frond(x, root, long, way, kind === 'palm' ? 0.15 : 0.34, kind === 'palm' ? 0.55 : 0.18), rib: frond(x, root, long * 0.9, way, 0.022, kind === 'palm' ? 0.55 * 0.9 : 0.16) };
    });
    return [
      card('#2f5b45', all.filter((l) => l.back).map((l) => l.ring), lift, 0, { move: sway, part }),
      card('#5b8a55', all.filter((l) => !l.back).map((l) => l.ring), lift + 0.006, 0, { move: sway, part }),
      card('#9ab872', all.map((l) => l.rib), lift + 0.0085, 0, { move: sway, part, thick: 0.004 }),
      card(shift(pot, -0.07), [turned(x, y, [[size * 0.12, 0], [size * 0.17, size * 0.27]])], lift + 0.01, 0, { part }),
      card(pot, [turned(x, y, [[size * 0.19, size * 0.24], [size * 0.2, size * 0.34]]), turned(x - size * 0.045, y, [[size * 0.055, 0.004], [size * 0.075, size * 0.25]])], lift + 0.016, 0, { part }),
    ];
  };
  /** An armchair with wings, from the front: buttons in its back, a cushion, and lace where the head lies. */
  const armchair = (x: number, size: number, colour: string, lift: number): Card[] => {
    const at = (shape: Ring) => moved(shape, x, 0, size);
    const [part, dark, pale] = ['chair', shift(colour, -0.08), shift(colour, 0.07)];
    return [
      card('#4a2e20', [-0.38, 0.38].map((a) => at(turned(a, 0, [[0.026, 0], [0.05, 0.05], [0.036, 0.12]], 1, 2))), lift + 0.004, 0, { part }),
      card(dark, [at(soft([[-0.34, 0.1], [-0.44, 0.5], [-0.43, 0.82], [-0.34, 1.0], [-0.17, 1.02], [0, 1.09], [0.17, 1.02], [0.34, 1.0], [0.43, 0.82], [0.44, 0.5], [0.34, 0.1]]))], lift, 0, { part }),
      card(colour, [at(soft([[-0.27, 0.3], [-0.33, 0.62], [-0.3, 0.88], [-0.14, 0.93], [0, 0.99], [0.14, 0.93], [0.3, 0.88], [0.33, 0.62], [0.27, 0.3]]))], lift + 0.008, 0, { part }),
      card(dark, [[-0.17, 0.78], [0, 0.82], [0.17, 0.78], [-0.09, 0.65], [0.09, 0.65], [-0.17, 0.53], [0, 0.53], [0.17, 0.53]].map(([a, b]) => at(circle(a, b, 0.02, 8))), lift + 0.0125, 0, { part, thick: 0.004 }),
      card('#f3e6c8', [at([...flow([[-0.2, 0.93], [-0.12, 1.01], [0, 1.065], [0.12, 1.01], [0.2, 0.93]], 4), [0.2, 0.93], ...line(24, (t) => [0.2 - 0.4 * t, 0.885 - 0.06 * Math.sin(t * Math.PI) - 0.03 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number])])], lift + 0.016, 0, { part }),
      card(pale, [at(soft([[-0.3, 0.3], [-0.31, 0.43], [0, 0.47], [0.31, 0.43], [0.3, 0.3]]))], lift + 0.018, 0, { part }),
      card(colour, [at(rect(-0.34, 0.1, 0.34, 0.33)), ...[-1, 1].map((s) => at(soft([[s * 0.3, 0.1], [s * 0.29, 0.5], [s * 0.36, 0.61], [s * 0.47, 0.6], [s * 0.52, 0.5], [s * 0.47, 0.1]])))], lift + 0.024, 0, { part }),
      card(dark, [at(rect(-0.31, 0.115, 0.31, 0.135)), at(rect(-0.31, 0.3, 0.31, 0.315)), ...[-1, 1].map((s) => ({ ring: at(circle(s * 0.405, 0.51, 0.068, 16)), holes: [at(circle(s * 0.405, 0.51, 0.046, 16))] })), ...[-1, 1].map((s) => at(ribbon([[s * 0.405, 0.43], [s * 0.41, 0.12]], 0.018)))], lift + 0.031, 0, { part, thick: 0.004 }),
    ];
  };
  /** Lamps on the wall: a brass arm and a small shade. */
  const sconces = (all: [number, number][], lift: number, size = 0.1, colour = '#ffdc98'): Card[] => [
    card('#c9973f', all.flatMap(([x, y]) => [turned(x, y - size * 0.75, [[0.001, 0], [size * 0.16, size * 0.16], [size * 0.13, size * 0.5], [size * 0.2, size * 0.66], [0.001, size * 0.86]], 1, 2), turned(x, y - size * 0.08, [[size * 0.09, 0], [size * 0.26, size * 0.06], [size * 0.26, size * 0.1]])]), lift, 0.04),
    ...all.map(([x, y], n) => glows(colour, [turned(x, y, [[size * 0.42, 0], [size * 0.24, size * 0.62]])], lift + 0.012 + n * 0.0006, [x, y + size * 0.3, size * 8, 0.4])),
  ];
  /** A trunk with straps and a lock. */
  const trunk = (x: number, y: number, wide: number, tall: number, colour: string, lift: number): Card[] => [
    card(colour, [rect(x - wide / 2, y, x + wide / 2, y + tall * 0.62), soft([[x - wide / 2, y + tall * 0.6], [x - wide / 2, y + tall * 0.84], [x - wide * 0.3, y + tall], [x + wide * 0.3, y + tall], [x + wide / 2, y + tall * 0.84], [x + wide / 2, y + tall * 0.6]], 4)], lift, 0, { part: `trunk${x}` }),
    card('#4a3226', [box(x, y + tall * 0.58, wide * 1.03, tall * 0.07), box(x - wide * 0.32, y, wide * 0.07, tall * 0.97), box(x + wide * 0.32, y, wide * 0.07, tall * 0.97)], lift + 0.008, 0, { part: `trunk${x}` }),
    card('#d3a243', [box(x, y + tall * 0.47, wide * 0.1, tall * 0.2)], lift + 0.016, 0, { part: `trunk${x}` }),
  ];
  /** Letters, notes and whatever else has a right way round: rooms are often mirrored, and this undoes it, about this middle. */
  const read = (shapes: readonly Shape[], middle = 0): Shape[] => { const turn = (r: Ring): Ring => moved(mirror(r), middle * 2, 0); return back ? shapes.map((q) => ('ring' in q ? { ring: turn(q.ring), holes: q.holes?.map(turn) } : turn(q))) : [...shapes]; };
  /** One thing out of several sheets, drawn round 0 and put down here in this size: colour, how far in front, shapes. */
  const piece = (part: string, x: number, y: number, size: number, all: [string, number, readonly Shape[]][], more: { flip?: boolean; far?: number; move?: Card['move'] } = {}): Card[] => {
    const at = (r: Ring): Ring => moved(r, x, y, size, more.flip ? -1 : 1);
    return all.map(([colour, lift, shapes]) => card(colour, shapes.map((s) => ('ring' in s ? { ring: at(s.ring), holes: s.holes?.map(at) } : at(s))), lift, more.far ?? 0, { part, thick: 0.005, ...(more.move && { move: more.move }) }));
  };
  const row = (z: number, far: number, tall: number, taken?: [number, number][]): Row => ({ z, on: () => 0, far, tall, taken });
  /** The three strips where the story goes, with the sides kept free for the wings. */
  const rows = (side = 0.7, air = 0.66): Setting['rows'] => ({ back: row(-0.3, 0.12, 0.24, [[-1, -side], [side, 1]]), middle: row(-0.02, 0.05, 0.3, [[-1, -side], [side, 1]]), front: row(0.28, 0, 0.36), air: { ...row(-0.32, 0.1, 0.22), on: () => air } });
  const floor = (colour: string, drawn?: Scene['ground']['drawn']): Scene['ground'] => ({ colour: mood.tone(colour).top, far: mood.tone(shift(colour, -0.06), 0.2).top, drawn });
  const burning = (at: [number, number, number], much = 1, colour = '#ffb25e'): Scene['fire'] => ({ at, colour, much: much * (0.7 + 1.1 * mood.dark) });

  // ---- What lies flat on the pages: x as on the cards, z to the front ----

  const laid = (colour: string, shapes: readonly Shape[]): Flat => ({ colour: colour.length > 7 ? colour : mood.bare(colour, 0.05).top, shapes: shapes.map((s) => ('ring' in s ? s : { ring: s })) });
  /** A shade over the floor: more than nothing is darker, less than nothing lighter. */
  const veil = (much: number) => `${much > 0 ? '#2a1a1c' : '#fff2d6'}${Math.round(Math.abs(much) * 255).toString(16).padStart(2, '0')}`;
  const [EDGE, NEAR] = [0.955, 0.7];
  const kept = (ring: Ring) => within(ring, [-EDGE, -NEAR, EDGE, NEAR]);
  /** What a floor is made of, over its own colour. */
  const FLOORS: Record<'planks' | 'herring' | 'chequer' | 'diamonds' | 'octagons' | 'stars' | 'flags', (accent: string) => Flat[]> = {
    planks: () => {
      const tones: Ring[][] = [[], [], [], []];
      const [gaps, nails]: [Ring[], Ring[]] = [[], []];
      for (let c = -9; c < 9; c++) for (let z = -NEAR - between(d, 0, 0.3); z < NEAR; ) {
        const [x, long] = [c * 0.107, between(d, 0.32, 0.62)];
        tones[Math.floor(d() * 4)].push(rect(x, z, x + 0.107, z + long));
        gaps.push(rect(x - 0.003, z, x + 0.003, z + long), rect(x, z - 0.0035, x + 0.107, z + 0.0035));
        for (const q of [0.022, 0.085]) nails.push(circle(x + q, z + 0.022, 0.0045, 6), circle(x + q, z + long - 0.022, 0.0045, 6));
        z += long;
      }
      return [...[0.1, 0.03, -0.07, -0.14].map((v, n) => laid(veil(v), tones[n].map(kept))), laid(veil(0.36), [...gaps, ...nails])];
    },
    herring: () => {
      const tones: Ring[][] = [[], [], [], []];
      const [w, long] = [0.05, 5];
      const turn = (r: Ring): Ring => r.map(([a, b]) => [((a - b) * w) / Math.SQRT2, ((a + b) * w) / Math.SQRT2] as const);
      for (let i = -32; i < 32; i++) for (let j = -4; j < 4; j++) {
        const x = i + 2 * long * j;
        for (const [n, r] of [rect(x + 0.05, i + 0.05, x + long - 0.05, i + 0.95), rect(x + long + 0.05, i - long + 1.05, x + long + 0.95, i + 0.95)].entries()) {
          const out = turn(r);
          if (out.some(([a, b]) => Math.abs(a) < EDGE && Math.abs(b) < NEAR)) tones[n * 2 + Math.floor(d() * 2)].push(kept(out));
        }
      }
      return [laid(veil(0.26), [rect(-EDGE, -NEAR, EDGE, NEAR)]), ...[-0.06, -0.14, -0.24, -0.32].map((v, n) => laid(veil(v), tones[n]))];
    },
    chequer: (accent) => {
      const s = 0.119;
      const all = many(16 * 12, (n): Rect => { const [c, r] = [(n % 16) - 8, Math.floor(n / 16) - 6]; return [c * s + 0.003, r * s + 0.003, (c + 1) * s - 0.003, (r + 1) * s - 0.003]; });
      return [laid(veil(0.2), [rect(-EDGE, -NEAR, EDGE, NEAR)]), laid(veil(-0.4), all.filter((_, n) => (n + Math.floor(n / 16)) % 2).map((r) => kept(rect(...r)))), laid(accent, all.filter((_, n) => !((n + Math.floor(n / 16)) % 2)).map((r) => kept(rect(...r))))];
    },
    diamonds: (accent) => {
      const s = 0.135;
      const all = many(17 * 13, (n) => ({ x: ((n % 17) - 8) * s, z: (Math.floor(n / 17) - 6) * s }));
      const at = (x: number, z: number, r: number): Ring => kept([[x - r, z], [x, z - r], [x + r, z], [x, z + r]]);
      return [laid(veil(-0.3), all.map(({ x, z }) => at(x, z, s / 2 - 0.003))), laid(accent, all.map(({ x, z }) => at(x + s / 2, z + s / 2, s / 2 - 0.003))), laid(veil(-0.5), all.map(({ x, z }) => at(x + s / 2, z + s / 2, 0.016)))];
    },
    octagons: (accent) => {
      const s = 0.158;
      const all = many(13 * 11, (n) => ({ x: ((n % 13) - 6) * s, z: (Math.floor(n / 13) - 5) * s, odd: (n + Math.floor(n / 13)) % 2 }));
      const c = 0.044;
      const oct = (x: number, z: number): Ring => { const h = s / 2 - 0.004; return kept([[x - h + c, z - h], [x + h - c, z - h], [x + h, z - h + c], [x + h, z + h - c], [x + h - c, z + h], [x - h + c, z + h], [x - h, z + h - c], [x - h, z - h + c]]); };
      return [laid(veil(0.22), [rect(-EDGE, -NEAR, EDGE, NEAR)]), ...[0, 1].map((o) => laid(veil(o ? -0.5 : -0.36), all.filter((a) => a.odd === o).map((a) => oct(a.x, a.z)))), laid(accent, all.map(({ x, z }) => kept([[x + s / 2 - c + 0.006, z + s / 2], [x + s / 2, z + s / 2 - c + 0.006], [x + s / 2 + c - 0.006, z + s / 2], [x + s / 2, z + s / 2 + c - 0.006]])))];
    },
    stars: (accent) => {
      const s = 0.158;
      const all = many(13 * 11, (n) => ({ x: ((n % 13) - 6) * s, z: (Math.floor(n / 13) - 5) * s }));
      return [
        laid(veil(-0.34), all.map(({ x, z }) => kept(rect(x - s / 2 + 0.003, z - s / 2 + 0.003, x + s / 2 - 0.003, z + s / 2 - 0.003)))),
        laid(accent, [...all.map(({ x, z }) => kept(star(x, z, s * 0.4, 8, 0.6))), ...all.map(({ x, z }) => kept(circle(x + s / 2, z + s / 2, s * 0.2, 14)))]),
        laid(veil(-0.6), [...all.map(({ x, z }) => kept(circle(x, z, s * 0.13, 10))), ...all.map(({ x, z }) => kept(circle(x + s / 2, z + s / 2, s * 0.09, 10)))]),
      ];
    },
    flags: () => {
      const tones: Ring[][] = [[], [], [], []];
      for (let z = -NEAR; z < NEAR; ) {
        const deep = between(d, 0.1, 0.155);
        for (let x = -EDGE - between(d, 0, 0.15); x < EDGE; ) {
          const wide = between(d, 0.13, 0.27);
          const [a, b, e, f] = [x + 0.006, z + 0.006, x + wide - 0.006, Math.min(NEAR, z + deep) - 0.006];
          const q = () => between(d, 0.006, 0.026);
          tones[Math.floor(d() * 4)].push(kept([[a + q(), b], [e - q(), b + q() * 0.3], [e, b + q()], [e - q() * 0.3, f - q()], [e - q(), f], [a + q(), f - q() * 0.3], [a, f - q()], [a + q() * 0.3, b + q()]]));
          x += wide;
        }
        z += deep;
      }
      return [laid(veil(0.3), [rect(-EDGE, -NEAR, EDGE, NEAR)]), ...[-0.08, -0.16, -0.24, -0.34].map((v, n) => laid(veil(v), tones[n]))];
    },
  };
  /** A floor of its own colour with a pattern, and what lies on it. */
  const ground = (colour: string, kind: keyof typeof FLOORS, { accent = shift(colour, -0.16), on = [] }: { accent?: string; on?: Flat[] } = {}): Scene['ground'] => ({ ...floor(colour), flat: [...FLOORS[kind](accent), ...on] });
  /** The light of this window on the floor, pane by pane: the sun by day, the moon at night. */
  const sunlit = (window: Ring, across = 2, up = 3, { from = -0.34, deep = 0.62, lean = 0.12, much = 1 } = {}): Flat[] => {
    if (!['clear', 'wind'].includes(mood.weather) || mood.time === 'dusk') return [];
    const [l, b, r, t] = bounds(window);
    const at = ([x, y]: Point): Point => { const q = (y - b) / (t - b); return [x * 1.06 + lean * q + (x - (l + r) / 2) * 0.35 * q, from + deep * q]; };
    const [w, h] = [(r - l) / across, (t - b) / up];
    const panes = many(across * up, (n) => { const [x, y] = [l + (n % across) * w, b + Math.floor(n / across) * h]; return within(window, [x + 0.008, y + 0.012, x + w - 0.008, y + h - 0.012]); }).filter((p) => p.length > 2);
    return [laid(mood.time === 'night' ? '#b9c8ff26' : `#fff0c0${Math.round(76 * much).toString(16)}`, panes.map((p) => p.map(at)))];
  };
  type Woven = { x?: number; at?: number; wide: number; deep: number; field: string; border: string; accent: string; pale?: string };
  /** A carpet from Persia: a border full of flowers, and in the field a medallion. */
  const persian = ({ x = 0, at = 0.12, wide, deep, field, border, accent, pale = '#ecd9ae' }: Woven): Flat[] => {
    const [w, h] = [wide, deep];
    const r = (a: number, b: number): Ring => rect(x - a, at - b, x + a, at + b);
    const flower = (px: number, pz: number, s: number): Ring => star(x + px, at + pz, s, 6, 0.55);
    const edge = 0.034; // the middle of the border
    const along = (step: number): Point[] => { const [a, b] = [w - edge, h - edge]; const [nx, nz] = [Math.round((2 * a) / step), Math.round((2 * b) / step)]; return [...many(nx + 1, (_, t): Point[] => [[-a + 2 * a * t, -b], [-a + 2 * a * t, b]]).flat(), ...many(nz - 1, (n): Point[] => [[-a, -b + ((n + 1) * 2 * b) / nz], [a, -b + ((n + 1) * 2 * b) / nz]]).flat()]; };
    const eye = (a: number, b: number): Ring => line(28, (t) => { const q = t * Math.PI * 2; const k = 1 + 0.09 * Math.cos(q * 8); return [x + a * k * Math.sign(Math.cos(q)) * Math.abs(Math.cos(q)) ** 1.25, at + b * k * Math.sign(Math.sin(q)) * Math.abs(Math.sin(q)) ** 1.25] as [number, number]; }).slice(0, -1);
    const [iw, ih] = [w - 0.078, h - 0.078];
    const corner = (a: number, b: number): Ring[] => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([p, q]) => [[x + p * iw, at + q * ih], [x + p * (iw - a), at + q * ih], ...line(8, (t) => { const c = (t * Math.PI) / 2; const k = 1 + 0.12 * Math.sin(c * 6); return [x + p * (iw - a * Math.cos(c) * k * 0.86), at + q * (ih - b * Math.sin(c) * k * 0.86)] as [number, number]; }), [x + p * iw, at + q * (ih - b)]] as Ring);
    const sown = ([[0.76, 0], [0.86, 0.3], [0.62, 0.46], [0.44, 0.76], [0.2, 0.84], [0.68, 0.76]] as Point[]).flatMap(([a, b]): Point[] => [[a, b], [-a, b], [a, -b], [-a, -b]].map(([p, q]): Point => [p * iw, q * ih]));
    return [
      laid(pale, [...many(Math.round((2 * h) / 0.019), (n) => rect(x - w - 0.022, at - h + n * 0.019 + 0.004, x + w + 0.022, at - h + n * 0.019 + 0.011))]),
      laid(border, [r(w, h)]), laid(pale, [{ ring: r(w - 0.009, h - 0.009), holes: [r(w - 0.014, h - 0.014)] }, { ring: r(w - 0.056, h - 0.056), holes: [r(w - 0.063, h - 0.063)] }]),
      laid(accent, along(0.062).map(([a, b], n) => (n % 2 ? flower(a, b, 0.0165) : [[x + a - 0.013, at + b], [x + a, at + b - 0.013], [x + a + 0.013, at + b], [x + a, at + b + 0.013]]))), laid(pale, along(0.062).map(([a, b]) => circle(x + a, at + b, 0.0052, 6))),
      laid(field, [r(iw + 0.008, ih + 0.008)]), laid(pale, corner(iw * 0.31, ih * 0.52)), laid(border, corner(iw * 0.29, ih * 0.485)), laid(accent, corner(iw * 0.15, ih * 0.25)),
      laid(accent, sown.map(([a, b]) => flower(a, b, 0.017))), laid(pale, sown.map(([a, b]) => circle(x + a, at + b, 0.006, 6))),
      laid(pale, [eye(iw * 0.6, ih * 0.74)]), laid(border, [eye(iw * 0.575, ih * 0.7)]), laid(accent, [eye(iw * 0.4, ih * 0.46)]), laid(pale, [eye(iw * 0.27, ih * 0.31), ...[-1, 1].map((q) => flower(q * iw * 0.485, 0, 0.022))]), laid(field, [eye(iw * 0.22, ih * 0.25)]), laid(pale, [star(x, at, Math.min(iw * 0.13, ih * 0.17), 8, 0.5)]),
      ...threads(r(w, h)),
    ];
  };
  /** One sees that it was woven. */
  const threads = (ring: Ring): Flat[] => { const [l, b, r, t] = bounds(ring); return [laid(veil(0.055), many(Math.floor((t - b) / 0.016), (n) => within(rect(-1, b + n * 0.016, 1, b + n * 0.016 + 0.006), [l, b, r, t])))]; };
  /** A long carpet from the back to the front, with a pattern at the sides that goes on and on. */
  const runner = ({ x = 0, at = 0.05, wide, deep, field, border, accent, pale = '#ecd9ae' }: Woven): Flat[] => {
    const r = (a: number, b = deep): Ring => kept(rect(x - a, at - b, x + a, at + b));
    const rows = many(Math.floor((deep * 2) / 0.07), (n) => at - deep + 0.035 + n * 0.07);
    return [
      laid(border, [r(wide)]), laid(pale, [-1, 1].flatMap((q) => [kept(rect(x + q * (wide - 0.012) - 0.0035, at - deep, x + q * (wide - 0.012) + 0.0035, at + deep)), kept(rect(x + q * (wide - 0.05) - 0.0035, at - deep, x + q * (wide - 0.05) + 0.0035, at + deep))])),
      laid(field, [r(wide - 0.056)]), laid(accent, rows.flatMap((z) => [-1, 1].map((q) => kept([[x + q * (wide - 0.031) - 0.014, z], [x + q * (wide - 0.031), z - 0.022], [x + q * (wide - 0.031) + 0.014, z], [x + q * (wide - 0.031), z + 0.022]])))),
      laid(shift(field, 0.07), rows.filter((_, n) => n % 3 === 1).map((z) => kept([[x - (wide - 0.09), z], [x, z - 0.085], [x + (wide - 0.09), z], [x, z + 0.085]]))), laid(accent, rows.filter((_, n) => n % 3 === 1).map((z) => kept(star(x, z, 0.034, 8, 0.5)))), laid(pale, rows.filter((_, n) => n % 3 === 1).map((z) => circle(x, z, 0.009, 8))),
      ...threads(r(wide)),
    ];
  };
  /** A round one: rings of colour with petals in them. */
  const round = ({ x = 0, at = 0.12, wide, deep, field, border, accent, pale = '#ecd9ae' }: Woven): Flat[] => {
    const o = (k: number): Ring => circle(x, at, wide * k, 48, deep / wide);
    const p = (k: number, n: number, size: number, turn = 0): Ring[] => many(n, (m) => { const a = ((m + turn) / n) * Math.PI * 2; return circle(x + wide * k * Math.cos(a), at + deep * k * Math.sin(a), size, 10, 0.85); });
    return [laid(pale, many(64, (n) => { const a = (n / 64) * Math.PI * 2; return circle(x + wide * Math.cos(a), at + deep * Math.sin(a), 0.014, 6); })), laid(border, [o(0.985)]), laid(pale, [o(0.9)]), laid(border, [o(0.875)]), laid(accent, p(0.79, 28, 0.02)), laid(pale, p(0.79, 28, 0.0075)), laid(pale, [o(0.7)]), laid(field, [o(0.675)]), laid(accent, many(12, (m) => { const a = (m / 12) * Math.PI * 2; return leaf(0, 0, 1, a, 0.2).map(([u, v]) => [x + wide * 0.58 * u, at + deep * 0.58 * v] as const); })), laid(pale, p(0.6, 12, 0.012, 0.5)), laid(border, [o(0.22)]), laid(pale, [star(x, at, wide * 0.17, 8, 0.55).map(([u, v]) => [u, at + (v - at) * (deep / wide)] as const)]), ...[0.94, 0.5, 0.36].map((k) => laid(veil(0.06), [{ ring: o(k), holes: [o(k - 0.02)] }]))];
  };
  return { d, mood, abed: making.abed, lit, card, glows, outside, wall, panelling, pictures, fire, candles, drapes, books, shade, plant, armchair, trunk, rows, row, floor, piece, read, burning, sconces, laid, veil, ground, sunlit, persian, runner, round };
};
export type Tools = ReturnType<typeof tools>;

/** The same room seen in a mirror: half of all books get it that way round. */
export function mirrored(s: Setting): Setting {
  const turn = (r?: Row): Row | undefined => r && { ...r, on: (x) => r.on(-x), taken: r.taken?.map(([a, b]) => [-b, -a]) };
  return {
    ...s,
    layers: s.layers.map((l) => ({
      ...l,
      cards: l.cards.map((c) => ({
        ...c,
        shapes: c.shapes.map(({ ring, holes }) => ({ ring: mirror(ring), holes: holes?.map(mirror) })),
        ...(c.shine && { shine: { ...c.shine, at: [-c.shine.at[0], c.shine.at[1]] as [number, number] } }),
        ...(c.move?.about && { move: { ...c.move, about: [-c.move.about[0], c.move.about[1]] as [number, number] } }),
      })),
    })),
    rows: { back: turn(s.rows.back), middle: turn(s.rows.middle)!, front: turn(s.rows.front)!, air: turn(s.rows.air), ceiling: turn(s.rows.ceiling) },
    ground: { ...s.ground, flat: s.ground.flat?.map((f) => ({ ...f, shapes: f.shapes.map(({ ring, holes }) => ({ ring: mirror(ring), holes: holes?.map(mirror) })) })) },
    fire: s.fire && { ...s.fire, at: [-s.fire.at[0], s.fire.at[1], s.fire.at[2]] },
  };
}
/** On the floor, in the light of the room. */
export const rug = ({ mood }: Tools, colour: string, edge: string, shape: Omit<Rug, 'colour' | 'edge'>): Rug => ({ colour: mood.bare(colour, 0.05).top, edge: mood.bare(edge, 0.05).top, ...shape });

export const room = (when: string, make: (k: Tools) => Setting): Place => ({ when, inside: true, make: (making) => { const back = making.d() >= 0.5; const all = make(tools(making, back)); return back ? mirrored(all) : all; } });
