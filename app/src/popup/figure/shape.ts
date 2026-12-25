/** Cutting people: smooth outlines through points, arms and legs along a line, and the sheets they lie on. x to the right, y down, 600 from the crown to the sole. */
import type { Outline, Ring } from '../cut';

type Pair = [number, number];
/** A point on an outline: a corner, or smooth, perhaps with the way it goes there. */
export interface Knot {
  x: number;
  y: number;
  corner?: boolean;
  way?: Pair;
}
export type Joint = [x: number, y: number, wide: number];

/** "x,y" is a point on a smooth line, "x,y!" a corner. */
export const knots = (line: string): Knot[] =>
  line.trim().split(/\s+/).map((word) => {
    const [x, y] = word.replace('!', '').split(',').map(Number);
    return { x, y, corner: word.endsWith('!') };
  });

export interface Turn {
  x?: number;
  y?: number;
  /** Degrees, clockwise. */
  rot?: number;
  size?: number;
  flip?: boolean;
  /** Only the width. */
  wide?: number;
}
export function turned(all: Knot[], { x = 0, y = 0, rot = 0, size = 1, flip, wide = 1 }: Turn): Knot[] {
  const [c, s] = [Math.cos((rot * Math.PI) / 180), Math.sin((rot * Math.PI) / 180)];
  const sx = size * wide * (flip ? -1 : 1);
  const at = (a: number, b: number): Pair => [a * sx * c - b * size * s, a * sx * s + b * size * c];
  return all.map((k) => {
    const [a, b] = at(k.x, k.y);
    const way = k.way && at(...k.way);
    const long = way && Math.hypot(...way);
    return { x: a + x, y: b + y, corner: k.corner, way: way && long ? [way[0] / long, way[1] / long] : undefined };
  });
}

/** The line through the points: straight between two corners, otherwise as smooth as it goes. */
export function ringOf(all: Knot[], steps = 5): Ring {
  const n = all.length;
  const far = (a: Knot, b: Knot) => Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
  const ways = all.map((b, i): Pair | undefined => {
    if (b.way) return b.way;
    if (b.corner) return undefined;
    const [a, c] = [all[(i + n - 1) % n], all[(i + 1) % n]];
    const [p, q] = [far(a, b), far(b, c)];
    const [x, y] = [((b.x - a.x) / p) * q + ((c.x - b.x) / q) * p, ((b.y - a.y) / p) * q + ((c.y - b.y) / q) * p];
    const long = Math.hypot(x, y) || 1e-6;
    return [x / long, y / long];
  });
  const out: Pair[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, u, v] = [all[i], all[(i + 1) % n], ways[i], ways[(i + 1) % n]];
    out.push([a.x, a.y]);
    if (!u && !v) continue;
    const pull = far(a, b) / 2.8;
    let c1: Pair | undefined = u && [a.x + u[0] * pull, a.y + u[1] * pull];
    let c2: Pair | undefined = v && [b.x - v[0] * pull, b.y - v[1] * pull];
    c1 ??= [a.x + (c2![0] - a.x) / 2, a.y + (c2![1] - a.y) / 2];
    c2 ??= [b.x + (c1[0] - b.x) / 2, b.y + (c1[1] - b.y) / 2];
    const many = Math.max(2, Math.min(steps, Math.ceil(pull / 3)));
    for (let k = 1; k < many; k++) {
      const [t, s] = [k / many, 1 - k / many];
      const mix = (p: number, q: number, r: number, e: number) => s ** 3 * p + 3 * s * s * t * q + 3 * s * t * t * r + t ** 3 * e;
      out.push([mix(a.x, c1[0], c2[0], b.x), mix(a.y, c1[1], c2[1], b.y)]);
    }
  }
  return out;
}

/** An arm, a leg, a stick: so wide at each joint. A flat end is cut straight, the others are round. */
export function limb(q: Joint[] | string, flat: 'none' | 'start' | 'end' | 'both' = 'none'): Knot[] {
  const at = typeof q === 'string' ? q.trim().split(/\s+/).map((w) => w.split(',').map(Number) as Joint) : q;
  const n = at.length;
  const ways = at.map(([x, y], i): Pair => {
    const [a, b] = [at[Math.max(0, i - 1)], at[Math.min(n - 1, i + 1)]];
    const [p, q] = [Math.hypot(x - a[0], y - a[1]) || 1, Math.hypot(b[0] - x, b[1] - y) || 1];
    const [u, v] = i && i < n - 1 ? [(x - a[0]) / p + (b[0] - x) / q, (y - a[1]) / p + (b[1] - y) / q] : [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(u, v) || 1;
    return [u / long, v / long];
  });
  const side = (i: number, s: 1 | -1): Knot => {
    const [[x, y, w], [u, v]] = [at[i], ways[i]];
    return { x: x - (s * v * w) / 2, y: y + (s * u * w) / 2, way: [s * u, s * v] };
  };
  const tip = (i: number, s: 1 | -1): Knot => {
    const [[x, y, w], [u, v]] = [at[i], ways[i]];
    return { x: x + s * u * w * 0.42, y: y + s * v * w * 0.42, way: [s * v, -s * u] };
  };
  const [start, end] = [flat === 'start' || flat === 'both', flat === 'end' || flat === 'both'];
  const cutOff = (k: Knot, off: boolean): Knot => (off ? { x: k.x, y: k.y, corner: true } : k);
  const middle = at.slice(1, -1).map((_, i) => i + 1);
  return [
    cutOff(side(0, 1), start), ...middle.map((i) => side(i, 1)), cutOff(side(n - 1, 1), end), ...(end ? [] : [tip(n - 1, 1)]),
    cutOff(side(n - 1, -1), end), ...middle.reverse().map((i) => side(i, -1)), cutOff(side(0, -1), start), ...(start ? [] : [tip(0, -1)]),
  ];
}

/** A line along a limb, `aside` times its width off the middle of it. */
export function rail(q: Joint[], aside: number, wide: number | ((w: number, n: number) => number)): Joint[] {
  return q.map(([x, y, w], i): Joint => {
    const [a, b] = [q[Math.max(0, i - 1)], q[Math.min(q.length - 1, i + 1)]];
    const [p, r] = [Math.hypot(x - a[0], y - a[1]) || 1, Math.hypot(b[0] - x, b[1] - y) || 1];
    const [u, v] = [(x - a[0]) / p + (b[0] - x) / r, (y - a[1]) / p + (b[1] - y) / r];
    const long = Math.hypot(u, v) || 1;
    return [x + (v * w * aside) / long, y - (u * w * aside) / long, typeof wide === 'number' ? wide : wide(w, i)];
  });
}
/** The side of a limb that lies in the shadow, `much` of its width. The light comes from above on the left. */
export function shady(q: Joint[], much = 0.36, other = false): Knot[] {
  const [a, z] = [q[0], q[q.length - 1]];
  const s = (z[1] - a[1]) * 0.8 - (z[0] - a[0]) * 0.6 >= 0 ? 1 : -1;
  return limb(rail(q, (other ? -s : s) * (0.49 - much / 2), (w, n) => w * much * (n ? 1 : 0.7)), 'both');
}

/** Which paper it is cut from: a part of the person, or a colour of its own. `other` is a colour that goes with the main one, for a jester. */
type Dye = 'cross' | 'blush' | 'lip' | 'shade' | 'sheen' | 'white' | 'brow' | 'rim' | 'lock' | 'main' | 'second' | 'third' | 'other' | 'skin' | 'hair' | 'strand' | 'dark' | 'light';
/** With a minus behind it a tone deeper, for the side in the shadow; with two of them deeper still, for what is behind; with a plus a tone lighter. */
export type Paper = Dye | `${Dye}-` | `${Dye}--` | `${Dye}+` | `#${string}`;
/** The same paper in the shadow. */
export const dim = (of: Paper, more = false): Paper => `${of.replace(/[-+]+$/, '')}${more ? '--' : '-'}` as Paper;
/** The same paper in the light. */
export const lit = (of: Paper): Paper => `${of.replace(/[-+]+$/, '')}+` as Paper;
export interface Piece {
  of: Paper;
  ring: Ring;
  holes?: Ring[];
  /** Part of something long in their hands, which may stick out above them. */
  over?: boolean;
}
export type Shape = string | Knot[];

/** Everything somebody is made of, from the back to the front. */
export class Pen {
  pieces: Piece[] = [];
  /** Where what is added next goes. */
  private place: Turn[] = [];
  /** Do this with everything moved there. */
  at(turn: Turn, make: (pen: Pen) => void): this {
    this.place.push(turn);
    make(this);
    this.place.pop();
    return this;
  }
  /** Where that is, for whoever adds pieces of their own. */
  here(): Turn[] {
    return this.place.slice(-1);
  }
  private ring(shape: Shape): Ring {
    return ringOf(this.place.reduceRight((all, turn) => turned(all, turn), typeof shape === 'string' ? knots(shape) : shape));
  }
  add(of: Paper, ...shapes: Shape[]): this {
    for (const shape of shapes) this.pieces.push({ of, ring: this.ring(shape) });
    return this;
  }
  /** One shape with holes in it. */
  open(of: Paper, shape: Shape, ...holes: Shape[]): this {
    this.pieces.push({ of, ring: this.ring(shape), holes: holes.map((h) => this.ring(h)) });
    return this;
  }
  /** Thin things: "x,y,wide x,y,wide". */
  line(of: Paper, ...lines: string[]): this {
    return this.add(of, ...lines.map((l) => limb(l)));
  }
  /** A fold in cloth: a thin wedge that opens towards the hem. */
  fold(of: Paper, ...lines: (string | Joint[])[]): this {
    return this.add(of, ...lines.map((l) => limb(l, 'end')));
  }
  dots(of: Paper, r: number, ...at: Pair[]): this {
    return this.add(of, ...at.map(([x, y]): Knot[] => [{ x: x - r, y }, { x, y: y - r }, { x: x + r, y }, { x, y: y + r }]));
  }
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export function boxOf(pieces: Piece[]): Box {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const { ring } of pieces)
    for (const [x, y] of ring) {
      if (x < box.left) box.left = x;
      if (x > box.right) box.right = x;
      if (y < box.top) box.top = y;
      if (y > box.bottom) box.bottom = y;
    }
  return box;
}

const CELL = 5;
/** How far the paper behind it sticks out, and how wide a gap is that the scissors don't go into. */
const EDGE = 5.2;
const GAP = 10;
interface Grid {
  wide: number;
  high: number;
  x: number;
  y: number;
}
/** The squares of the grid that a piece covers. */
function covered({ ring, holes = [] }: Piece, g: Grid): number[] {
  const rows: number[][] = [];
  for (const line of [ring, ...holes])
    for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
      const [[ax, ay], [bx, by]] = [line[j], line[i]];
      const [low, high] = ay < by ? [ay, by] : [by, ay];
      for (let row = Math.ceil((low - g.y) / CELL - 0.5); g.y + (row + 0.5) * CELL < high; row++) (rows[row] ??= []).push(ax + ((g.y + (row + 0.5) * CELL - ay) / (by - ay)) * (bx - ax));
    }
  const out: number[] = [];
  rows.forEach((cuts, row) => {
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const to = Math.min(g.wide - 1, Math.floor((cuts[k + 1] - g.x) / CELL - 0.5));
      for (let col = Math.max(0, Math.ceil((cuts[k] - g.x) / CELL - 0.5)); col <= to; col++) out.push(row * g.wide + col);
    }
  });
  // Thin ones slip between the squares.
  let last = -1;
  for (const [x, y] of ring) {
    const cell = Math.floor((y - g.y) / CELL) * g.wide + Math.floor((x - g.x) / CELL);
    if (cell !== last) out.push((last = cell));
  }
  return out;
}

export interface Leaf {
  of: Paper | 'back';
  /** How many sheets it lies on: what doesn't touch lies equally high, so a hat is close to the face under it and throws only a small shadow. */
  up: number;
  shapes: Outline[];
}
/** The edge that scissors leave round these, as a piece of its own: for somebody in front of leaves or of a dark room. */
export function edged(pieces: Piece[], of: Paper): Piece[] {
  const [box, pad] = [boxOf(pieces), EDGE + GAP + CELL * 3];
  const g: Grid = { x: box.left - pad, y: box.top - pad, wide: Math.ceil((box.right - box.left + pad * 2) / CELL), high: Math.ceil((box.bottom - box.top + pad * 2) / CELL) };
  return around(pieces, pieces.map((p) => covered(p, g)), g).map(({ ring, holes }) => ({ of, ring, holes: holes && [...holes] }));
}
/** As few sheets as it can be done with: what doesn't touch anything in between moves to a sheet of its own colour. Behind it all one sheet that sticks out a little. */
export function sheetsOf(pieces: Piece[]): Leaf[] {
  const box = boxOf(pieces);
  const pad = EDGE + GAP + CELL * 3;
  const g: Grid = { x: box.left - pad, y: box.top - pad, wide: Math.ceil((box.right - box.left + pad * 2) / CELL), high: Math.ceil((box.bottom - box.top + pad * 2) / CELL) };
  const lists = pieces.map((p) => covered(p, g));
  // What lies directly under each piece, and on it.
  const top = new Int16Array(g.wide * g.high).fill(-1);
  const count = new Uint16Array(pieces.length);
  const on: number[][] = pieces.map(() => []);
  const waits = new Uint16Array(pieces.length);
  lists.forEach((list, n) => {
    const met: number[] = [];
    for (const c of list) {
      const m = top[c];
      if (m >= 0 && m !== n && count[m]++ === 0) met.push(m);
      top[c] = n;
    }
    for (const m of met) {
      if (count[m] > 1) { on[m].push(n); waits[n]++; }
      count[m] = 0;
    }
  });
  const colours = new Map<Paper, number[]>();
  pieces.forEach(({ of }, n) => { const all = colours.get(of); if (all) all.push(n); else colours.set(of, [n]); });
  const done = new Uint8Array(pieces.length);
  /** Everything of this colour that has nothing under it any more but what is on the same sheet. */
  const sheet = (all: number[]): number[] => {
    const now: number[] = [];
    const free = new Map<number, number>();
    for (const n of all) {
      if (done[n] || waits[n] - (free.get(n) ?? 0) > 0) continue;
      now.push(n);
      for (const m of on[n]) if (pieces[m].of === pieces[n].of) free.set(m, (free.get(m) ?? 0) + 1);
    }
    return now;
  };
  const sheets: Leaf[] = [];
  const under = new Uint8Array(pieces.length);
  for (let left = pieces.length; left > 0; ) {
    // First a colour that is finished with it; otherwise the one that sets most of the others free.
    let [best, most, of]: [number[], number, Paper | undefined] = [[], -1, undefined];
    for (const [colour, all] of colours) {
      const now = sheet(all);
      if (!now.length) continue;
      let frees = 0;
      for (const n of now) for (const m of on[n]) if (waits[m] === 1 && pieces[m].of !== colour) frees++;
      const score = now.length === all.length ? 1e6 : now.length / all.length + frees * 0.6;
      if (score > most) [best, most, of] = [now, score, colour];
    }
    for (const n of best) {
      done[n] = 1;
      for (const m of on[n]) waits[m]--;
    }
    left -= best.length;
    const rest = colours.get(of!)!.filter((n) => !done[n]);
    if (rest.length) colours.set(of!, rest);
    else colours.delete(of!);
    const up = 1 + Math.max(...best.map((n) => under[n]));
    for (const n of best) for (const m of on[n]) if (up > under[m]) under[m] = up;
    // A hair more for each, where they only just touch.
    sheets.push({ of: of!, up: up + sheets.length * 0.02, shapes: best.map((n) => ({ ring: pieces[n].ring, holes: pieces[n].holes })) });
  }
  return [{ of: 'back', up: 0, shapes: around(pieces, lists, g) }, ...sheets];
}

/** Writes down in every square near the line how far away it is (squared), if that is less than what stands there. */
function measure(field: Float32Array, { wide, high, x: gx, y: gy }: Grid, [ax, ay]: readonly [number, number], [bx, by]: readonly [number, number], reach: number): void {
  const [top, low] = [Math.max(0, Math.ceil((Math.min(ay, by) - reach - gy) / CELL - 0.5)), Math.min(high - 1, Math.floor((Math.max(ay, by) + reach - gy) / CELL - 0.5))];
  const dx = bx - ax;
  const dy = by - ay;
  const long = dx * dx + dy * dy || 1e-9;
  const steep = Math.abs(dy) > 1e-6 ? 1 / dy : 0;
  for (let r = top; r <= low; r++) {
    const y = gy + (r + 0.5) * CELL - ay;
    // Only the piece of the line that is near this row counts.
    let [p, q] = [0, 1];
    if (steep) {
      const [t, u] = [(y - reach) * steep, (y + reach) * steep];
      p = Math.min(1, Math.max(0, t < u ? t : u));
      q = Math.max(0, Math.min(1, t < u ? u : t));
    }
    const [u, v] = [ax + dx * p, ax + dx * q];
    const from = Math.max(0, Math.ceil(((u < v ? u : v) - reach - gx) / CELL - 0.5));
    const to = Math.min(wide - 1, Math.floor(((u < v ? v : u) + reach - gx) / CELL - 0.5));
    for (let c = from, n = r * wide + from; c <= to; c++, n++) {
      const was = field[n];
      if (was === 0) continue;
      const x = gx + (c + 0.5) * CELL - ax;
      let t = (x * dx + y * dy) / long;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const h = x - t * dx;
      const k = y - t * dy;
      const far = h * h + k * k;
      if (far < was) field[n] = far;
    }
  }
}
/** The lines along which the field is `at`, with what is more than that on the left. */
function level(field: Float32Array, { wide, high, x: gx, y: gy }: Grid, at: number): Pair[][] {
  // Every edge of a square has a number: even along its top, odd along its left.
  const next = new Map<number, number>();
  const spot = (edge: number): Pair => {
    const n = edge >> 1;
    const [c, r] = [n % wide, Math.floor(n / wide)];
    const [a, b] = [field[n], field[edge & 1 ? n + wide : n + 1]];
    const t = (at - a) / (b - a);
    return edge & 1 ? [gx + (c + 0.5) * CELL, gy + (r + 0.5 + t) * CELL] : [gx + (c + 0.5 + t) * CELL, gy + (r + 0.5) * CELL];
  };
  for (let r = 0; r < high - 1; r++)
    for (let c = 0, n = r * wide; c < wide - 1; c++, n++) {
      const kind = (field[n] > at ? 8 : 0) | (field[n + 1] > at ? 4 : 0) | (field[n + wide + 1] > at ? 2 : 0) | (field[n + wide] > at ? 1 : 0);
      if (!kind || kind === 15) continue;
      const [t, right, b, l] = [n * 2, n * 2 + 3, (n + wide) * 2, n * 2 + 1];
      const go = (from: number, to: number) => void next.set(from, to);
      switch (kind) {
        case 1: go(l, b); break;
        case 2: go(b, right); break;
        case 3: go(l, right); break;
        case 4: go(right, t); break;
        case 5: go(l, t); go(right, b); break;
        case 6: go(b, t); break;
        case 7: go(l, t); break;
        case 8: go(t, l); break;
        case 9: go(t, b); break;
        case 10: go(t, right); go(b, l); break;
        case 11: go(t, right); break;
        case 12: go(right, l); break;
        case 13: go(right, b); break;
        case 14: go(b, l); break;
      }
    }
  const rings: Pair[][] = [];
  while (next.size) {
    const ring: Pair[] = [];
    let key = next.keys().next().value!;
    for (let to = next.get(key); to !== undefined; to = next.get(key)) {
      next.delete(key);
      ring.push(spot(key));
      key = to;
    }
    if (ring.length > 7) rings.push(ring);
  }
  return rings;
}
/** All of it together with an even edge round it, as scissors go: not into the narrow gaps, and round every inner corner. First too far out, and from there back again. */
function around(pieces: Piece[], lists: number[][], g: Grid): Outline[] {
  const { wide, high } = g;
  const out = EDGE + GAP;
  const field = new Float32Array(wide * high).fill(1e6);
  for (const list of lists) for (const c of list) field[c] = 0;
  /** Whether it is in the middle of paper, so that nothing outside is near it. */
  const deep = ([x, y]: readonly [number, number]) => { const n = Math.floor((y - g.y) / CELL) * wide + Math.floor((x - g.x) / CELL); return !(field[n] || field[n - 1] || field[n + 1] || field[n - wide] || field[n + wide]); };
  for (const { ring, holes = [] } of pieces)
    for (const line of [ring, ...holes]) {
      let a = line[line.length - 1];
      let was = deep(a);
      for (const b of line) {
        const is = deep(b);
        if (!was || !is) measure(field, g, a, b, out + CELL * 1.5);
        [a, was] = [b, is];
      }
    }
  for (let n = 0; n < field.length; n++) field[n] = Math.sqrt(field[n]);
  const back = new Float32Array(wide * high);
  for (let n = 0; n < back.length; n++) back[n] = field[n] < out ? 1e6 : 0;
  for (const ring of level(field, g, out)) {
    const line = thin(ring, 0.25);
    // Only inwards: outside it stays nothing.
    line.forEach((b, n) => measure(back, g, line[(n || line.length) - 1], b, GAP + CELL * 1.5));
  }
  for (let n = 0; n < back.length; n++) back[n] = Math.sqrt(back[n]);
  const rings = level(back, g, GAP).map((r) => thin(r, 0.4));
  const area = (r: Ring) => r.reduce((sum, [x, y], n) => sum + x * r[(n + 1) % r.length][1] - r[(n + 1) % r.length][0] * y, 0) / 2;
  const all = rings.map((ring) => ({ ring, area: area(ring) })).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  const sign = Math.sign(all[0]?.area ?? 1);
  const outer = all.filter((r) => r.area * sign > 0).map(({ ring }) => ({ ring, holes: [] as Ring[] }));
  const within = ([x, y]: readonly [number, number], ring: Ring) => ring.reduce((is, [ax, ay], n) => { const [bx, by] = ring[(n + 1) % ring.length]; return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !is : is; }, false);
  // A tiny hole looks like a mistake.
  for (const r of all) if (r.area * sign < 0 && Math.abs(r.area) > 650) outer.find((o) => within(r.ring[0], o.ring))?.holes.push(r.ring);
  return outer;
}
/** Without the points that lie on the line between their neighbours. */
function thin(ring: Pair[], most = 0.7): Pair[] {
  const keep = (a: number, b: number): Pair[] => {
    let [far, at] = [most, -1];
    const [p, q] = [ring[a], ring[b % ring.length]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let n = a + 1; n < b; n++) {
      const [x, y] = ring[n];
      const off = long < 1e-6 ? Math.hypot(x - p[0], y - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - y) - (p[0] - x) * (q[1] - p[1])) / long;
      if (off > far) [far, at] = [off, n];
    }
    return at < 0 ? [p] : [...keep(a, at), ...keep(at, b)];
  };
  return keep(0, ring.length);
}
