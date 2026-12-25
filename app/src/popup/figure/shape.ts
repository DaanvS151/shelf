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

/** Which paper it is cut from: a part of the person, or a colour of its own. `other` is a colour that goes with the main one, for a jester. */
export type Paper = 'blush' | 'lip' | 'shade' | 'sheen' | 'white' | 'brow' | 'rim' | 'lock' | 'main' | 'second' | 'third' | 'other' | 'skin' | 'hair' | 'strand' | 'dark' | 'light' | `#${string}`;
export interface Piece {
  of: Paper;
  ring: Ring;
  holes?: Ring[];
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
const EDGE = 10; // how far the paper behind it sticks out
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
  shapes: Outline[];
}
/** As few sheets as it can be done with: what doesn't touch anything in between moves to a sheet of its own colour. Behind it all one sheet that sticks out a little. */
export function sheetsOf(pieces: Piece[]): Leaf[] {
  const box = boxOf(pieces);
  const pad = EDGE + CELL * 3;
  const g: Grid = { x: box.left - pad, y: box.top - pad, wide: Math.ceil((box.right - box.left + pad * 2) / CELL), high: Math.ceil((box.bottom - box.top + pad * 2) / CELL) };
  const lists = pieces.map((p) => covered(p, g));
  const sheets: { of: Paper; top: Uint8Array; shapes: Outline[] }[] = [];
  pieces.forEach(({ of, ring, holes }, n) => {
    let from = 0;
    for (let k = sheets.length - 1; k >= 0 && !from; k--) {
      let both = 0;
      if (sheets[k].of !== of) for (const c of lists[n]) both += sheets[k].top[c];
      if (both > 1) from = k + 1;
    }
    let sheet = sheets.slice(from).find((s) => s.of === of);
    if (!sheet) sheets.push((sheet = { of, top: new Uint8Array(g.wide * g.high), shapes: [] }));
    for (const c of lists[n]) sheet.top[c] = 1;
    sheet.shapes.push({ ring, holes });
  });
  return [{ of: 'back', shapes: around(lists, g) }, ...sheets];
}

/** The outline of all of it together, that much bigger, with the narrow gaps filled. */
function around(lists: number[][], g: Grid): Outline[] {
  const { wide, high } = g;
  let field = new Float32Array(wide * high);
  for (const list of lists) for (const c of list) field[c] = 1;
  // Three times the mean of the neighbours is as good as a soft brush.
  const reach = 1;
  for (let pass = 0; pass < 3; pass++)
    for (const [step, lines, along, next] of [[1, high, wide, wide], [wide, wide, high, 1]]) {
      const soft = new Float32Array(wide * high);
      for (let l = 0; l < lines; l++) {
        let sum = 0;
        for (let k = -reach; k < along; k++) {
          if (k + reach < along) sum += field[l * next + (k + reach) * step];
          if (k - reach - 1 >= 0) sum -= field[l * next + (k - reach - 1) * step];
          if (k >= 0) soft[l * next + k * step] = sum / (reach * 2 + 1);
        }
      }
      field = soft;
    }
  const at = 0.12;
  // Walk round every spot that is above it, with the outside on the right.
  const v = (col: number, row: number) => field[row * wide + col];
  const next = new Map<number, [number, Pair]>();
  const cross = (a: number, b: number) => (at - a) / (b - a);
  for (let row = 0; row < high - 1; row++)
    for (let col = 0; col < wide - 1; col++) {
      const [a, b, c, d] = [v(col, row), v(col + 1, row), v(col + 1, row + 1), v(col, row + 1)];
      const kind = (a > at ? 8 : 0) | (b > at ? 4 : 0) | (c > at ? 2 : 0) | (d > at ? 1 : 0);
      if (!kind || kind === 15) continue;
      const cell = (row * wide + col) * 2; // even: an edge along the top of a square, odd: along its left
      const side: Record<string, [number, () => Pair]> = {
        t: [cell, () => [col + cross(a, b), row]], r: [cell + 3, () => [col + 1, row + cross(b, c)]],
        b: [cell + wide * 2, () => [col + cross(d, c), row + 1]], l: [cell + 1, () => [col, row + cross(a, d)]],
      };
      for (const way of ['', 'lb', 'br', 'lr', 'rt', 'lt rb', 'bt', 'lt', 'tl', 'tb', 'tr bl', 'tr', 'rl', 'rb', 'bl'][kind].split(' ')) next.set(side[way[0]][0], [side[way[1]][0], side[way[0]][1]()]);
    }
  const rings: Ring[] = [];
  while (next.size) {
    const ring: Pair[] = [];
    let key = next.keys().next().value!;
    for (let step = next.get(key); step; step = next.get(key)) {
      next.delete(key);
      ring.push([g.x + (step[1][0] + 0.5) * CELL, g.y + (step[1][1] + 0.5) * CELL]);
      key = step[0];
    }
    if (ring.length > 7) rings.push(thin(ring));
  }
  const area = (r: Ring) => r.reduce((sum, [x, y], n) => sum + x * r[(n + 1) % r.length][1] - r[(n + 1) % r.length][0] * y, 0) / 2;
  const sign = Math.sign(rings.map(area).sort((a, b) => Math.abs(b) - Math.abs(a))[0]);
  const outer = rings.filter((r) => area(r) * sign > 0).map((ring) => ({ ring, holes: [] as Ring[] }));
  const inside = ([x, y]: readonly [number, number], ring: Ring) => ring.reduce((is, [ax, ay], n) => { const [bx, by] = ring[(n + 1) % ring.length]; return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !is : is; }, false);
  // A tiny hole looks like a mistake.
  for (const hole of rings) if (area(hole) * sign < 0 && Math.abs(area(hole)) > 500) outer.find((o) => inside(hole[0], o.ring))?.holes.push(hole);
  return outer;
}
/** Without the points that lie on the line between their neighbours. */
function thin(ring: Pair[]): Ring {
  const keep = (a: number, b: number): Pair[] => {
    let [most, at] = [0.7, -1];
    const [p, q] = [ring[a], ring[b % ring.length]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let n = a + 1; n < b; n++) {
      const [x, y] = ring[n];
      const off = long < 1e-6 ? Math.hypot(x - p[0], y - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - y) - (p[0] - x) * (q[1] - p[1])) / long;
      if (off > most) [most, at] = [off, n];
    }
    return at < 0 ? [p] : [...keep(a, at), ...keep(at, b)];
  };
  return keep(0, ring.length);
}
