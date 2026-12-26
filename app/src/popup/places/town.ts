/** Places with houses, walls and streets. The windows are real holes: at night a sheet that gives light lies behind them. */
import { arch, between, box, circle, hills, land, line, star, waves, type Dice } from '../draw';
import { blend, shift } from '../colour';
import type { Outline, Ring } from '../cut';
import type { Mood } from '../mood';
import type { Card, Flat, Layer, Motion, Row, Setting } from '../scene';
import { HALF, heaven, sheet, type Making, type Place } from './common';
import { crowd } from './other';

export type Spot = readonly [number, number];
type Cut = Ring | Outline;
export const LAMP = '#ffc566';
export const GLASS = '#33414f';
export const IRON = '#2b2c36';
export const CREAM = '#f0e2c2';
export const SNOW = '#f3f5f8';

const pick = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const count = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));
export const side = (d: Dice): 1 | -1 => (d() < 0.5 ? -1 : 1);

/* ---- Shapes ---- */

/** The same on both sides of x: only the right half is given, from the foot to the top. */
export const lathe = (x: number, y: number, half: readonly Spot[]): Ring => [...half.map(([r, h]) => [x + r, y + h] as const), ...half.filter(([r]) => r > 0).reverse().map(([r, h]) => [x - r, y + h] as const)];
export const beam = (a: Spot, b: Spot, thick: number): Ring => rope([a, b], thick);
/** A strip along these points, from one thickness to another. */
export function rope(points: readonly Spot[], thick: number, end = thick): Ring {
  const edge = points.map(([x, y], n) => {
    const [a, b] = [points[Math.max(0, n - 1)], points[Math.min(points.length - 1, n + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = mix(thick, end, n / (points.length - 1)) / 2;
    return { x, y, dx: (-(b[1] - a[1]) / long) * t, dy: ((b[0] - a[0]) / long) * t };
  });
  return [...edge.map((e) => [e.x - e.dx, e.y - e.dy] as const), ...edge.reverse().map((e) => [e.x + e.dx, e.y + e.dy] as const)];
}
/** What hangs between two points. */
export const sag = (a: Spot, b: Spot, deep: number, steps = 14): Spot[] => line(steps, (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t) - deep * 4 * t * (1 - t)]);
/** A wall with battlements. */
export function battlement(from: number, to: number, high: number, size: number, y = 0): Ring {
  const n = Math.max(1, Math.round((to - from) / size / 2)) * 2 + 1;
  const step = (to - from) / n;
  return [[from, y], [to, y], ...count(n, (k) => [[to - k * step, high + (k % 2 ? 0 : size)], [to - (k + 1) * step, high + (k % 2 ? 0 : size)]] as Spot[]).flat()];
}
/** The crown of a tree, or a bush: a ring of round bumps. */
export const bush = (d: Dice, x: number, y: number, r: number, bumps = 9, squash = 0.9): Ring => {
  const turn = d() * 3;
  const size = count(bumps, () => between(d, 0.9, 1.08));
  return line(bumps * 5, (t) => {
    const at = t * bumps;
    const far = r * size[Math.floor(at) % bumps] * (0.86 + 0.16 * Math.sin((at % 1) * Math.PI));
    return [x + far * Math.cos(t * Math.PI * 2 + turn), Math.max(0, y + far * squash * Math.sin(t * Math.PI * 2 + turn))];
  }).slice(0, -1);
};
/** Rows of tiles with round ends on a roof that is `low` wide at its foot and `top` wide at its ridge. */
export function tiles(x: number, y: number, low: number, top: number, high: number, size: number): Ring[] {
  const rows = Math.max(2, Math.round(high / (size * 1.15)));
  return count(rows, (k) => {
    const [a, b] = [mix(low, top, k / rows) / 2, mix(low, top, (k + 0.74) / rows) / 2];
    const n = Math.max(2, Math.round((a * 2) / size));
    const dip = (high / rows) * 0.34;
    const foot = y + (high * k) / rows + dip;
    return [...count(n, (i) => [0, 0.3, 0.7].map((t) => [x - a + ((i + t) * 2 * a) / n, foot - (t ? dip : 0)] as Spot)).flat(), [x + a, foot], [x + b, y + (high * (k + 0.74)) / rows], [x - b, y + (high * (k + 0.74)) / rows]];
  });
}
export const flag = (x: number, y: number, wide: number, high: number, way = 1): Ring => [[x, y], [x + way * wide * 0.5, y + high * 0.12], [x + way * wide, y], [x + way * wide * 0.72, y - high * 0.5], [x + way * wide, y - high], [x + way * wide * 0.5, y - high * 0.88], [x, y - high]];
const bird = (x: number, y: number, r: number): Ring => [[x - r, y + r * 0.5], [x - r * 0.45, y + r * 0.42], [x, y], [x + r * 0.45, y + r * 0.42], [x + r, y + r * 0.5], [x + r * 0.4, y + r * 0.14], [x, y - r * 0.24], [x - r * 0.4, y + r * 0.14]];

/** How different two colours are, roughly: 0 to 765. */
const apart = (a: string, b: string) => [1, 3, 5].reduce((sum, n) => sum + Math.abs(parseInt(a.slice(n, n + 2), 16) - parseInt(b.slice(n, n + 2), 16)), 0);

const green = (c: string) => { const [r, g, b] = [1, 3, 5].map((n) => parseInt(c.slice(n, n + 2), 16)); return g > b + 15 && g > r - 6; };

/* ---- One layer of a town ---- */

interface Stack {
  level: number;
  /** Which paper, and what moves with it. */
  kind: string;
  shapes: Outline[];
  card: Omit<Card, 'shapes'>;
}
const frame = ({ ring }: Outline) => [Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([x]) => x)), Math.min(...ring.map(([, y]) => y)), Math.max(...ring.map(([, y]) => y))];
/** The same paper at two depths becomes one card, wherever nothing lies between the two. */
function joined(all: Stack[]): Stack[] {
  const frames = new Map(all.flatMap((s) => s.shapes.map((o) => [o, frame(o)] as const)));
  const free = (mine: Outline[], others: Outline[]) => mine.every((m) => { const [a, b, c, e] = frames.get(m)!; return others.every((o) => { const [p, q, r, s] = frames.get(o)!; return p >= b || q <= a || r >= e || s <= c; }); });
  for (let up = all.length - 1; up > 0; up--)
    for (let low = up - 1; low >= 0; low--) {
      const [a, b] = [all[low], all[up]];
      if (a.kind !== b.kind) continue;
      const between = all.slice(low + 1, up).flatMap((s) => s.shapes);
      const down = free(b.shapes, between);
      if (!down && !free(a.shapes, between)) continue;
      (down ? a : b).shapes.push(...(down ? b : a).shapes);
      return joined(all.filter((s) => s !== (down ? b : a)));
    }
  return all;
}

/** Whatever is cut from the same paper at the same depth becomes one card: a whole street is then only a few. */
export class Pile {
  readonly d: Dice;
  readonly mood: Mood;
  readonly night: boolean;
  readonly chimneys: Spot[] = [];
  /** What lies open to the sky: white when it snows. */
  open(colour: string, much = 0.84) {
    return this.mood.weather === 'snow' ? blend(colour, SNOW, much) : colour;
  }
  private last = '';
  private readonly all = new Map<string, Stack>();

  constructor(making: Making, readonly far: number) {
    [this.d, this.mood, this.night] = [making.d, making.mood, making.mood.dark > 0.3];
  }

  /** Never the same as its neighbour. */
  other(all: readonly string[]) {
    return (this.last = pick(this.d, all.length > 1 ? all.filter((c) => c !== this.last) : all));
  }

  private readonly used: string[] = [];
  private readonly few = new Map<Style, Style>();
  /** One layer has only a few of the colours of its style: that is calmer, and every colour is another card. */
  style(s: Style): Style {
    const some = (all: readonly string[], n: number) => {
      const from = Math.floor(this.d() * all.length);
      return count(Math.min(n, all.length), (k) => all[(from + k) % all.length]);
    };
    const mine = this.few.get(s) ?? { ...s, walls: some(s.walls, this.far > 0.3 ? 2 : 3), roofs: some(s.roofs, 1).map((c) => this.open(c)), doors: some(s.doors, 1) };
    this.few.set(s, mine);
    return mine;
  }

  /** `level`: 0 is behind the windows, 1 the light, 2 the walls, 3 what is stuck on them, 4 the roofs, 5 to 8 what is on those. */
  put(level: number, dry: string, shapes: readonly Cut[], more: Partial<Card> & { far?: number; high?: number } = {}): this {
    const colour = this.mood.weather === 'snow' && green(dry) ? this.open(dry, 0.6) : dry;
    const { far = this.far, high = 0.35, ...rest } = more;
    // Nearly the same colour, as it looks from here: the same sheet of paper.
    const paper = rest.part ? colour : (this.used.find((c) => apart(c, colour) < 36 + 130 * far) ?? (this.used.push(colour), colour));
    const kind = `${paper} ${far} ${high} ${rest.part}`;
    const known = this.all.get(`${level} ${kind}`) ?? { level, kind, shapes: [], card: { tone: this.mood.bare(paper, far, { high }, 0.5), ...rest } };
    known.shapes.push(...shapes.map((s) => ('ring' in s ? s : { ring: s })));
    this.all.set(`${level} ${kind}`, known);
    return this;
  }

  /** Behind so many of the windows somebody is at home; by day most of them stay dark. */
  home = (much: number) => this.d() < (this.night ? much : much * 0.3);

  /** Paper with a lamp behind it; by day it is a pale curtain. */
  lit(shapes: readonly Cut[], level = 1, colour = LAMP, more: Partial<Card> = {}): this {
    return this.put(level, colour, shapes, { part: colour, tone: this.night ? { top: blend(colour, this.mood.haze, this.far * 0.3), glow: 1.35 - this.far * 0.5 } : this.mood.bare(blend(colour, '#f4ead0', 0.72), this.far, {}, 0.5), ...more });
  }

  private cloth?: string;
  /** Two curtains, drawn aside: cloth with the lamp behind it, or pale behind dark glass. */
  curtains(x: number, y: number, w: number, h: number, burns: boolean): this {
    const cloth = (this.cloth ??= pick(this.d, ['#c96f5a', '#d9a25a', '#8fa58a', '#b9788a']));
    const open = between(this.d, 0.16, 0.34);
    const both = [-1, 1].map((k): Ring => [[x + k * w * 0.54, y + h], [x + k * w * 0.03, y + h], [x + k * w * 0.1, y + h * 0.72], [x + k * w * (open + 0.05), y + h * 0.4], [x + k * w * open, y], [x + k * w * 0.54, y]]);
    if (burns && this.night) return this.put(1.4, cloth, both, { part: 'cloth', thick: 0.003, tone: { top: blend(cloth, '#ff9d4d', 0.45), glow: 0.75 } });
    return this.put(1.4, '#eadcc0', both, { thick: 0.003, far: Math.min(1, this.far + 0.1) });
  }

  private bloom?: string;
  /** A box of flowers that hangs under a window, `y` is its upper edge. */
  flowers(x: number, y: number, wide: number): this {
    const { d } = this;
    const bloom = (this.bloom ??= pick(d, ['#cf4a3c', '#e07f8f', '#e5b53c']));
    const n = Math.max(3, Math.round(wide / 0.013));
    return this.put(5, '#7d5238', [box(x, y - 0.012, wide, 0.015)])
      .put(6, '#5f8a4a', count(n, (k) => circle(x + ((k + 0.5) / n - 0.5) * wide, y + 0.006 + (k % 2) * 0.003, 0.0095, 8)))
      .put(7, bloom, count(n, (k) => circle(x + ((k + 0.5) / n - 0.5) * wide * 0.96, y + between(d, 0.002, 0.016), 0.0056, 7)), { thick: 0.004 });
  }

  /** From some of the chimneys: puffs that get wider. */
  smoke(most = 2, size = 1, colour = '#f3ece0'): this {
    const { d } = this;
    const way = side(d);
    for (const [n, [x, y]] of this.chimneys.filter((_, k, all) => k % Math.ceil(all.length / most) === 0).entries()) {
      const lean = (Math.abs(x + way * 0.2) > 0.85 ? -way : way) * between(d, 0.8, 1.2);
      const puffs = count(9, (k) => circle(x + lean * (0.0045 * k ** 1.7 + (k % 2 ? 0.007 : -0.004)) * size, y + (0.012 + 0.019 * k) * size, (0.011 + 0.0032 * k + (k % 3 === 1 ? 0.004 : 0)) * size, 18));
      this.put(1, colour, puffs, { part: `smoke${n}`, far: Math.min(1, this.far + 0.18), move: { how: 'rock', far: 0.07, takes: 6 + n, about: [x, y], after: n * 2 } });
    }
    return this;
  }

  layer(z: number, degrees?: number, way?: 1 | -1): Layer {
    const [seen, cards] = [new Map<number, number>(), [] as Card[]];
    for (const { level, shapes, card } of joined([...this.all.values()].sort((a, b) => a.level - b.level))) {
      const n = seen.get(level) ?? 0;
      seen.set(level, n + 1);
      cards.push({ lift: 0.002 + level * 0.0105 + n * 0.0014, ...card, shapes });
    }
    // Tall things lean the way the sky leans when the book shuts, or they would come through it.
    const tall = way === undefined && z < 0.12 && cards.some((c) => c.shapes.some(({ ring }) => ring.some(([, y]) => y > 0.42)));
    return tall ? sheet(z, cards, 81, -1) : sheet(z, cards, degrees, way);
  }
}

/* ---- Houses ---- */

type Top = 'gable' | 'step' | 'bell' | 'flat' | 'eaves' | 'neck' | 'hip' | 'mansard';
export interface Style {
  walls: readonly string[];
  roofs: readonly string[];
  /** Frames, sills and cornices. */
  trim: string;
  /** Doors and shutters. */
  doors: readonly string[];
  tops: readonly Top[];
  pane: 'cross' | 'sash' | 'round' | 'plain';
  /** How often a house has beams, shutters, or a shop. */
  timber?: number;
  shutters?: number;
  shop?: number;
  tile?: number;
  /** Bricks that show in the wall, so many to a storey; and dressed stones at the corners. */
  bricks?: number;
  corners?: boolean;
  /** How often there are flowers under a window. */
  flowers?: number;
}

/** The right half of a gable, from the eaves up. */
const GABLES: Record<Exclude<Top, 'flat' | 'eaves' | 'mansard'>, (w: number, rise: number) => Spot[]> = {
  hip: (w, rise) => [[w, 0], [w * 0.42, rise * 0.62], [0, rise * 0.62]],
  gable: (w, rise) => [[w, 0], [0, rise]],
  step: (w, rise) => [...count(4, (k) => [[w * (1 - k * 0.22), (rise * k) / 4], [w * (1 - k * 0.22), (rise * (k + 1)) / 4]] as Spot[]).flat(), [w * 0.16, rise], [w * 0.16, rise * 1.1]],
  bell: (w, rise) => [[w, 0], ...line(8, (t) => [w * (0.4 + 0.52 * (1 - Math.sin((t * Math.PI) / 2))), rise * (0.05 + 0.7 * t)]), [w * 0.46, rise * 0.78], [w * 0.4, rise * 0.86], ...line(5, (t) => [w * 0.36 * Math.cos((t * Math.PI) / 2), rise * (0.86 + 0.16 * Math.sin((t * Math.PI) / 2))])],
  neck: (w, rise) => [[w, 0], [w, rise * 0.1], [w * 0.8, rise * 0.14], [w * 0.62, rise * 0.24], [w * 0.55, rise * 0.4], [w * 0.55, rise * 0.76], [w * 0.62, rise * 0.76], [0, rise * 1.05]],
};

/** A window: gives the hole for the wall, and puts the light and the curtains behind it and the frame round it. */
export function glass(p: Pile, s: Style, x: number, y: number, w: number, h: number, fine: boolean, shutters = '', chance = 0.66): Ring[] {
  const { d } = p;
  const round = s.pane === 'round';
  const burns = d() < (p.night ? chance : 0.22);
  if (burns) p.lit([box(x, y - 0.004, w + 0.008, h + 0.008)], 1, p.far > 0.3 || p.far < 0.15 || d() < 0.75 ? LAMP : '#ff9d4d');
  if (!fine) return [round ? arch(x, y, w, h, 6) : box(x, y, w, h)];
  if (w > 0.026 && d() < 0.8) p.curtains(x, y, w, h, burns);
  const e = Math.min(0.009, w * 0.14);
  const bar = Math.max(0.0042, w * 0.075);
  const many = s.pane === 'plain' ? 1 : 2;
  const [cw, ch] = [(w - bar) / 2, (h - bar * (many - 1)) / many];
  const panes = round
    ? [box(x - w / 4 - bar / 4, y, w / 2 - bar / 2, h * 0.52), box(x + w / 4 + bar / 4, y, w / 2 - bar / 2, h * 0.52), arch(x, y + h * 0.52 + bar, w, h * 0.48 - bar, 10)]
    : count(many * 2, (n) => box(x - w / 2 + cw / 2 + (n % 2) * (cw + bar), y + Math.floor(n / 2) * (ch + bar), cw, ch));
  p.put(3, s.trim, [{ ring: round ? arch(x, y - e, w + e * 2, h + e * 2, 10) : box(x, y - e, w + e * 2, h + e * 2), holes: panes }, box(x, y - e * 2, w + e * 4.6, e * 1.7), ...(round || shutters ? [] : [box(x, y + h + e * 0.9, w + e * 4, e * 1.1)])]);
  if (shutters) {
    const leaf = [-1, 1].map((k) => box(x + k * (w * 0.78 + e), y - e * 0.5, w * 0.48, h + e));
    p.put(3, shutters, leaf);
    if (p.far < 0.35) p.put(4, shift(shutters, 0.07), [-1, 1].flatMap((k) => count(Math.max(3, Math.round(h / 0.016)), (n, all = Math.max(3, Math.round(h / 0.016))) => box(x + k * (w * 0.78 + e), y + ((n + 0.25) * h) / all, w * 0.32, (h / all) * 0.4))));
  }
  if (d() < (s.flowers ?? 0) && p.mood.weather !== 'snow') p.flowers(x, y - e * 2, w * 1.35);
  return [round ? arch(x, y, w, h, 10) : box(x, y, w, h)];
}

/** A striped awning over a shop or a stall, `out` deep. */
export function awning(p: Pile, x: number, y: number, wide: number, high: number, colour: string, level = 5) {
  const n = Math.max(5, Math.round(wide / 0.045) | 1);
  const step = wide / n;
  const strip = (k: number): Ring => {
    const [a, b] = [x - wide / 2 + k * step, x - wide / 2 + (k + 1) * step];
    const up = (v: number) => x + (v - x) * 0.86;
    return [[up(a), y + high], [a, y], ...line(6, (t) => [mix(a, b, t), y - Math.sin(t * Math.PI) * step * 0.42] as [number, number]).slice(1, -1), [b, y], [up(b), y + high]];
  };
  p.put(level, colour, count(n, strip).filter((_, k) => k % 2 === 0)).put(level, CREAM, count(n, strip).filter((_, k) => k % 2 === 1));
}

interface Plot {
  y?: number;
  top?: Top;
  /** With frames, a door and tiles; without, for far away. */
  fine?: boolean;
  shop?: boolean;
  chimney?: boolean;
  wall?: string;
}
/** What a sign over the street shows: a mug, a boot, a key, a loaf, a fish. */
const TRADES: readonly ((x: number, y: number, r: number) => Cut[])[] = [
  (x, y, r) => [lathe(x - r * 0.12, y - r * 0.6, [[r * 0.42, 0], [r * 0.46, r * 1.1], [r * 0.3, r * 1.3]]), { ring: circle(x + r * 0.42, y - r * 0.05, r * 0.32, 14), holes: [circle(x + r * 0.42, y - r * 0.05, r * 0.17, 12)] }],
  (x, y, r) => [([[-0.42, -0.6], [0.66, -0.6], [0.7, -0.36], [0.5, -0.16], [0.12, -0.04], [0.12, 0.7], [-0.4, 0.7], [-0.34, 0]] as Spot[]).map(([u, v]) => [x + u * r, y + v * r] as const)],
  (x, y, r) => [{ ring: circle(x, y + r * 0.42, r * 0.36, 16), holes: [circle(x, y + r * 0.42, r * 0.18, 12)] }, box(x, y - r * 0.72, r * 0.18, r * 0.9), box(x + r * 0.2, y - r * 0.7, r * 0.34, r * 0.15), box(x + r * 0.17, y - r * 0.4, r * 0.28, r * 0.13)],
  (x, y, r) => [line(16, (t) => [x + r * 0.78 * Math.cos(t * Math.PI), y - r * 0.38 + r * 0.8 * Math.sin(t * Math.PI) ** 0.7 * (0.88 + 0.12 * Math.abs(Math.sin(t * 12.6)))])],
  (x, y, r) => [[...line(8, (t) => [x + r * (0.7 - 1.05 * t), y + r * 0.4 * Math.sin(t * Math.PI) ** 0.8] as [number, number]), [x - r * 0.8, y + r * 0.36], [x - r * 0.62, y], [x - r * 0.8, y - r * 0.36], ...line(8, (t) => [x + r * (-0.35 + 1.05 * t), y - r * 0.4 * Math.sin(t * Math.PI) ** 0.8] as [number, number])]],
];
/** A sign on an iron arm, that swings a little. */
function hanging(p: Pile, x: number, y: number, way: number, r: number, colour: string, level = 8) {
  const at = x + way * r * 1.5;
  const move: Motion = { how: 'rock', far: 0.07, takes: 3.4 + (Math.abs(x) % 1), about: [at, y], after: x * 9 };
  const part = `sign${x.toFixed(1)}`;
  p.put(level, IRON, [box(x + way * r * 1.35, y, r * 2.8, r * 0.16), beam([x, y - r * 0.8], [x + way * r * 1.3, y], r * 0.12), circle(x + way * r * 2.8, y + r * 0.08, r * 0.17, 8)]);
  p.put(level, colour, [circle(at, y - r * 1.4, r * 1.12, 22), box(at - r * 0.5, y - r * 0.5, r * 0.09, r * 0.5), box(at + r * 0.5, y - r * 0.5, r * 0.09, r * 0.5)], { part, move }).put(level + 0.4, '#f0dcae', pick(p.d, TRADES)(at, y - r * 1.4, r * 0.84), { part, move, thick: 0.004 });
}
/** A cat that sits and looks at you. */
export function cat(p: Pile, x: number, y: number, high: number, way: number, colour = '#39323a', level = 5) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * high, y + v * high]);
  p.put(level, colour, [
    at([[-0.27, 0], [0.24, 0], [0.29, 0.1], [0.27, 0.26], [0.19, 0.44], [0.16, 0.56], [0.23, 0.64], [0.25, 0.76], [0.23, 0.99], [0.12, 0.89], [-0.01, 0.89], [-0.12, 0.99], [-0.14, 0.76], [-0.12, 0.64], [-0.06, 0.57], [-0.16, 0.44], [-0.28, 0.24], [-0.31, 0.1]]),
    // Over the edge of what it sits on, or up beside it.
    y > 0 ? rope(line(10, (t) => [x - way * high * (0.2 + 0.3 * Math.sin(t * 2.1)), y + high * (0.06 - 0.5 * t ** 1.5)]), high * 0.1, high * 0.07) : rope(line(10, (t) => [x - way * high * (0.2 + 0.34 * Math.sin(t * 2.3)), high * (0.05 + 0.62 * t ** 1.6)]), high * 0.1, high * 0.07),
  ]).put(level + 0.3, colour === '#39323a' ? '#e8dcc6' : '#f3e2c2', [at([[0.0, 0.5], [0.1, 0.5], [0.13, 0.36], [0.06, 0.2], [-0.02, 0.36]])], { thick: 0.003 })
    .put(level + 0.3, '#e3c04e', [circle(x + way * high * -0.02, y + high * 0.75, high * 0.035, 6), circle(x + way * high * 0.13, y + high * 0.75, high * 0.035, 6)], { thick: 0.003 });
}

interface Plot {
  y?: number;
  top?: Top;
  /** With frames, a door and tiles; without, for far away. */
  fine?: boolean;
  shop?: boolean;
  chimney?: boolean;
  wall?: string;
}
/** A house: `floors` storeys that are each `floor` high, and a roof. Gives how high it is. */
export function house(p: Pile, all: Style, x: number, wide: number, floors: number, floor: number, { y = 0, fine = true, top = pick(p.d, all.tops), shop = fine && p.far < 0.3 && p.d() < (all.shop ?? 0), chimney = p.d() < 0.6, wall = p.other(p.style(all).walls) }: Plot = {}): number {
  const { d } = p;
  const s = p.style(all);
  const roof = s.roofs[0];
  const wood = s.doors[0];
  const w = wide / 2;
  const eaves = y + floors * floor;
  const close = fine && p.far < 0.35; // only then one sees the panels of a door and the bricks
  const slanted = top === 'eaves' || top === 'mansard';
  const gabled = top !== 'flat' && !slanted;
  const rise = top === 'flat' ? 0.03 : top === 'eaves' ? floor * between(d, 0.75, 1.05) : top === 'mansard' ? floor * between(d, 0.95, 1.1) : top === 'gable' || top === 'hip' ? wide * between(d, 0.55, 0.78) : Math.min(wide * 0.95, floor * 1.5) * between(d, 0.9, 1.1);
  const cols = Math.max(1, Math.round(wide / (floor * (s.pane === 'plain' ? 0.6 : 0.74))));
  const step = wide / cols;
  const [pw, ph] = [Math.min(step * 0.46, floor * 0.36), floor * (s.pane === 'sash' || s.pane === 'round' ? 0.58 : 0.48)];
  const timber = fine && d() < (s.timber ?? 0);
  const shutters = !timber && d() < (s.shutters ?? 0) ? wood : '';
  const doorAt = fine && !shop ? Math.floor(d() * cols) : -1;
  const holes: Ring[] = [];
  const stone = shift(wall, -0.075);
  p.put(0, GLASS, [box(x, y, wide - 0.02, eaves - y - 0.01)]);
  if (fine) p.put(3, stone, [box(x, y, wide + 0.004, floor * 0.075)]);
  for (let f = 0; f < floors; f++)
    for (let c = 0; c < cols; c++) {
      const [cx, cy] = [x - w + step * (c + 0.5), y + f * floor + floor * 0.27];
      if (f || (!shop && c !== doorAt)) holes.push(...glass(p, f ? s : { ...s, flowers: 0 }, cx, cy, pw, ph, fine, shutters));
      else if (!shop) {
        // Two steps, a frame, a door with panels and a knob, and light over it.
        p.put(3, s.trim, [arch(cx, y, floor * 0.42, floor * 0.8, 8)]).put(4, wood, [arch(cx, y, floor * 0.32, floor * 0.73, 8)]).lit([arch(cx, y + floor * 0.52, floor * 0.22, floor * 0.14, 6)], 7);
        if (!close) continue;
        p.put(5, shift(wood, 0.07), [-1, 1].flatMap((k) => [box(cx + k * floor * 0.066, y + floor * 0.09, floor * 0.085, floor * 0.15), box(cx + k * floor * 0.066, y + floor * 0.28, floor * 0.085, floor * 0.19)]), { thick: 0.003 });
        p.put(6, '#d3a13a', [circle(cx + floor * 0.12, y + floor * 0.26, floor * 0.017, 7)], { thick: 0.004 });
        p.put(5, '#b8b0a2', [box(cx, y, floor * 0.56, floor * 0.045)]).put(6, '#cdc5b4', [box(cx, y, floor * 0.68, floor * 0.024)]);
        if (s.pane !== 'plain' && d() < 0.6 && step > floor * 0.62) {
          const [lx, ly, r] = [cx + (cx > x ? -1 : 1) * floor * 0.3, y + floor * 0.56, floor * 0.05];
          p.put(5, IRON, [box(lx, ly + r * 1.6, r * 1.7, r * 0.4), box(lx, ly + r * 1.9, r * 0.35, r * 0.7), box(lx, ly - r * 0.3, r * 1.2, r * 0.35)]).lit([lathe(lx, ly, [[r * 0.45, 0], [r * 0.75, r * 1.65]])], 4.5, '#ffd27d');
        }
      }
    }
  if (shop) {
    const [sw, sh] = [wide * 0.58, floor * 0.56];
    const at = x - wide * 0.14;
    holes.push(box(at, y + floor * 0.16, sw, sh));
    p.lit([box(at, y + floor * 0.14, sw + 0.01, sh + 0.02)]);
    p.put(3, s.trim, [{ ring: box(at, y + floor * 0.13, sw + 0.02, sh + floor * 0.05), holes: count(3, (k) => box(at + (k - 1) * sw * 0.335, y + floor * 0.16, sw * 0.305, sh)) }]);
    // What is for sale stands in the window.
    const shelf = [y + floor * 0.16, y + floor * 0.38];
    p.put(1.4, '#7a4b38', [box(at, shelf[1] - 0.004, sw, 0.006), ...shelf.flatMap((b, r) => count(6, (k) => { const [cx, r1] = [at + ((k + 0.5) / 6 - 0.5) * sw * 0.96, floor * between(d, 0.032, 0.045)]; return (k + r) % 3 ? lathe(cx, b, [[r1, 0], [r1, r1 * 2], [r1 * 0.35, r1 * 2.7], [r1 * 0.35, r1 * 3.4]]) : lathe(cx, b, [[r1 * 1.3, 0], [r1 * 1.2, r1 * 1.1], [0, r1 * 1.8]]); }))], { thick: 0.003 });
    const dx = x + wide * 0.33;
    p.put(4, wood, [box(at, y, sw + 0.03, floor * 0.13), box(x, y + floor * 0.78, wide * 0.94, floor * 0.16), box(dx, y, wide * 0.18, floor * 0.7)]).lit([box(dx, y + floor * 0.34, wide * 0.1, floor * 0.28)], 7);
    p.put(5, shift(wood, 0.08), [box(dx, y + floor * 0.06, wide * 0.1, floor * 0.2), ...count(3, (k) => box(at + (k - 1) * sw * 0.335, y + floor * 0.03, sw * 0.27, floor * 0.07))], { thick: 0.003 }).put(5, CREAM, count(7, (n) => box(x + (n - 3) * wide * 0.075, y + floor * 0.83, wide * (n % 3 === 1 ? 0.03 : 0.052), floor * 0.06)), { thick: 0.003 }).put(6, '#cdc5b4', [box(dx, y, wide * 0.23, floor * 0.035)]);
    awning(p, at, y + floor * 0.72, sw + 0.05, floor * 0.22, wood);
    if (floors > 1) hanging(p, x + w * 0.94 * (x > 0 ? -1 : 1), y + floor * 1.32, x > 0 ? -1 : 1, Math.min(0.024, floor * 0.12), wood);
  }
  const peak = gabled ? GABLES[top](w, rise) : ([[w, 0]] as Spot[]);
  if (gabled && rise > 0.07) {
    const r = Math.min(wide * 0.09, 0.028);
    const at = eaves + rise * (top === 'gable' || top === 'hip' ? 0.2 : 0.3);
    const hole = arch(x, at, r * 2, r * 2.6, 8);
    holes.push(hole);
    if (p.home(0.8)) p.lit([box(x, at, r * 2 + 0.006, r * 2.6)]);
    if (fine) p.put(3, s.trim, [{ ring: arch(x, at - 0.005, r * 2 + 0.011, r * 2.6 + 0.0105, 8), holes: [box(x - r * 0.53, at, r * 0.9, r * 1.2), box(x + r * 0.53, at, r * 0.9, r * 1.2), arch(x, at + r * 1.33, r * 1.96, r * 1.25, 8)] }, box(x, at - 0.011, r * 2 + 0.026, 0.007)]);
  }
  p.put(2, wall, [{ ring: lathe(x, eaves, [[w, y - eaves], ...peak]), holes }]);
  if (close && !timber) {
    // Here and there the bricks show, never under a frame.
    const [bw, bh] = [floor * 0.12, floor * 0.045];
    const seen = holes.map((h) => [Math.min(...h.map(([a]) => a)) - pw * (shutters ? 0.7 : 0.35) - bw * 0.6, Math.max(...h.map(([a]) => a)) + pw * (shutters ? 0.7 : 0.35) + bw * 0.6, Math.min(...h.map(([, b]) => b)) - bh * 2.4, Math.max(...h.map(([, b]) => b)) + bh * 1.6]);
    if (doorAt >= 0) { const cx = x - w + step * (doorAt + 0.5); seen.push([cx - floor * 0.42, cx + floor * 0.42, y, y + floor * 0.86]); }
    if (shop) seen.push([x - w, x + w, y, y + floor]);
    const spots = count(Math.round((s.bricks ?? 2.5) * floors * (wide / floor)) * 3, () => [between(d, x - w + bw * 0.7, x + w - bw * 0.7), y + Math.floor(between(d, 2, (eaves - y) / bh - 1)) * bh] as const).filter(([a, b]) => seen.every(([l, r, lo, hi]) => a < l || a > r || b < lo || b > hi));
    p.put(3, stone, spots.map(([a, b]) => box(a, b, bw, bh * 0.62)), { thick: 0.003 });
    if (s.corners) p.put(3, s.trim, [-1, 1].flatMap((k) => count(Math.floor((eaves - y) / 0.03), (n) => box(x + k * (w - (n % 2 ? 0.007 : 0.01)), y + n * 0.03 + 0.003, n % 2 ? 0.014 : 0.02, 0.023))));
  }
  if (timber) {
    const t = floor * 0.075;
    const beams = [box(x, eaves - t / 2, wide, t), ...count(floors, (f) => [box(x, y + f * floor - (f ? t / 2 : 0), wide, t), box(x - w + t / 2, y + f * floor, t, floor), box(x + w - t / 2, y + f * floor, t, floor), ...count(cols - 1, (c) => box(x - w + step * (c + 1), y + f * floor, t, floor)), ...(f ? [beam([x - w + t, y + f * floor], [x - w + step * 0.24, y + (f + 1) * floor], t * 0.8), beam([x + w - t, y + f * floor], [x + w - step * 0.24, y + (f + 1) * floor], t * 0.8)] : [])]).flat()];
    if (top === 'gable') beams.push(box(x, eaves + rise * 0.62, t, rise * 0.3), beam([x - w * 0.62, eaves], [x - w * 0.3, eaves + rise * 0.6], t * 0.8), beam([x + w * 0.62, eaves], [x + w * 0.3, eaves + rise * 0.6], t * 0.8));
    p.put(3, '#5b3a2b', beams);
  } else if (fine && floors > 1 && !shutters) p.put(3, s.trim, count(floors - 1, (f) => box(x, y + (f + 1) * floor - 0.004, wide, 0.008)));
  const size = s.tile ?? 0.034;
  const [under, ridged] = [fine ? shift(roof, -0.07) : roof, shift(roof, 0.05)];
  if (top === 'flat') {
    p.put(4, s.trim, [box(x, eaves - 0.006, wide + 0.02, 0.02), box(x, eaves - 0.018, wide + 0.006, 0.014)]);
    if (close) p.put(3, s.trim, count(Math.round(wide / 0.034), (n, all = Math.round(wide / 0.034)) => box(x - w + ((n + 0.5) * wide) / all, eaves - 0.029, 0.012, 0.013)));
  } else if (top === 'gable' || top === 'hip') {
    const [out, t] = [0.022, fine ? 0.032 : 0.022];
    const [cx, cy] = top === 'hip' ? [w * 0.42, rise * 0.62] : [0, rise];
    const slope: Ring = top === 'hip'
      ? [[x + w + out, eaves - out * 1.4], [x + cx + t * 0.5, eaves + cy + t * 0.4], [x - cx - t * 0.5, eaves + cy + t * 0.4], [x - w - out, eaves - out * 1.4], [x - w - out + t * 0.3, eaves - out * 1.4 - t * 0.5], [x - cx, eaves + cy - t * 0.6], [x + cx, eaves + cy - t * 0.6], [x + w + out - t * 0.3, eaves - out * 1.4 - t * 0.5]]
      : [[x + w + out, eaves - out * 1.4], [x, eaves + rise + t], [x - w - out, eaves - out * 1.4], [x - w - out + t * 0.3, eaves - out * 1.4 - t * 0.5], [x, eaves + rise - t * 0.35], [x + w + out - t * 0.3, eaves - out * 1.4 - t * 0.5]];
    p.put(4, under, [slope]);
    if (top === 'hip') p.put(5, under, [[[x - cx - t * 0.9, eaves + cy - t * 0.5], [x + cx + t * 0.9, eaves + cy - t * 0.5], [x + 0.006, eaves + rise + t * 0.6], [x - 0.006, eaves + rise + t * 0.6]]]).put(6, roof, fine ? tiles(x, eaves + cy - t * 0.5, (cx + t * 0.9) * 2, 0.03, rise - cy + t * 0.7, size) : []);
    // The board along the edge, a shade lighter, with a point on top.
    else if (fine) p.put(5, ridged, [-1, 1].map((k) => beam([x + k * (w + out) * 0.985, eaves - out * 1.25], [x + k * 0.004, eaves + rise + t * 0.62], 0.0075)).concat([lathe(x, eaves + rise + t * 0.5, [[0.008, 0], [0.004, 0.012], [0.008, 0.02], [0, 0.04]])]));
  } else if (gabled) p.put(4, s.trim, [box(x, eaves + rise * 0.985, w * (top === 'neck' ? 0.5 : 0.44), 0.012), box(x, eaves - 0.005, wide + 0.008, 0.01)]);
  else {
    const steep = top === 'mansard';
    const [low, ridge] = [wide + 0.035, steep ? wide - rise * 0.3 : wide - rise * 0.5];
    const body = steep ? rise * 0.76 : rise;
    p.put(4, under, [[[x - low / 2, eaves - 0.014], [x + low / 2, eaves - 0.014], [x + ridge / 2, eaves + body], [x - ridge / 2, eaves + body]]]);
    if (steep) p.put(4, fine ? ridged : roof, [box(x, eaves + body - 0.004, ridge + 0.02, 0.012), [[x - ridge / 2, eaves + body], [x + ridge / 2, eaves + body], [x + ridge * 0.36, eaves + rise], [x - ridge * 0.36, eaves + rise]]]);
    if (fine) p.put(5, roof, tiles(x, eaves - 0.016, low, ridge, body + 0.012, size)).put(6, ridged, steep ? [] : [box(x, eaves + rise - 0.006, ridge + 0.012, 0.014)]).put(3, s.trim, [box(x, eaves - 0.024, wide + 0.012, 0.012)]);
    if (fine && s.pane !== 'plain' && p.far < 0.45 && rise > 0.09 && (steep || d() < 0.7))
      for (const k of wide > 0.36 || (steep && wide > 0.2) ? [-0.24, 0.24] : [0]) {
        const [cx, cy, r] = [x + k * wide, eaves + rise * 0.16, floor * (steep ? 0.15 : 0.17)];
        p.put(6, s.trim, [{ ring: lathe(cx, cy, [[r, 0], [r, r * 1.7], [0, r * 2.7]]), holes: [box(cx - r * 0.33, cy + r * 0.4, r * 0.54, r * 1.3), box(cx + r * 0.33, cy + r * 0.4, r * 0.54, r * 1.3)] }]).put(5.4, GLASS, [box(cx, cy + r * 0.3, r * 1.3, r * 1.5)]);
        if (p.home(0.8)) p.lit([box(cx, cy + r * 0.3, r * 1.3, r * 1.5)], 5.6);
        p.put(7, under, [[[cx + r * 1.4, cy + r * 1.45], [cx, cy + r * 3.1], [cx - r * 1.4, cy + r * 1.45], [cx, cy + r * 2.5]]]);
      }
  }
  if (chimney) {
    const cx = x + (gabled ? w * 0.55 : w * between(d, -0.6, 0.6));
    const cy = eaves + rise * (gabled ? 0.8 : 1.25) + 0.012;
    const cw = Math.max(0.02, floor * 0.17);
    p.put(1, '#874639', [box(cx, eaves - 0.02, cw, cy - eaves)]).put(1.5, '#a65c48', [box(cx, cy - 0.032, cw * 1.4, 0.012), box(cx, cy - 0.052, cw * 1.15, 0.007)]).put(1, '#c98a5e', [lathe(cx - cw * 0.28, cy - 0.022, [[cw * 0.19, 0], [cw * 0.14, 0.032]]), lathe(cx + cw * 0.28, cy - 0.022, [[cw * 0.19, 0], [cw * 0.14, 0.026]])]);
    p.chimneys.push([cx, cy]);
  }
  return eaves + rise;
}

interface Street extends Omit<Plot, 'top' | 'y' | 'wall'> {
  floors: readonly [number, number];
  floor: number;
  wide: readonly [number, number];
  y?: (x: number) => number;
  gap?: number;
}
/** House after house from here to there. */
export function street(p: Pile, s: Style, from: number, to: number, { floors, floor, wide, y = () => 0, gap = 0, ...plot }: Street) {
  const { d } = p;
  const widths: number[] = [];
  for (let left = to - from; left > wide[0] * 0.5; left -= widths.at(-1)! + gap) widths.push(between(d, ...wide));
  const fit = (to - from - gap * (widths.length - 1)) / widths.reduce((a, b) => a + b, 0);
  let x = from;
  for (const one of widths) {
    const w = one * fit;
    house(p, s, x + w / 2, w, Math.round(between(d, floors[0] - 0.49, floors[1] + 0.49)), floor * between(d, 0.92, 1.08), { y: y(x + w / 2), ...plot });
    x += w + gap;
  }
}

/* ---- What stands in the streets ---- */

/** A gas lamp, with its light. Four sorts of paper at the most, however many there are. */
export function lamps(p: Pile, all: readonly number[], high: number, y = 0, level = 6) {
  for (const [n, x] of all.entries()) {
    const [r, top] = [high * 0.012, y + high];
    const h = high * 0.2;
    p.put(level, IRON, [
      lathe(x, y, [[r * 4, 0], [r * 4, high * 0.03], [r * 2, high * 0.05], [r * 1.7, high * 0.2], [r, high * 0.24], [r, high * 0.76], [r * 2.6, high * 0.78], [r * 2.6, high * 0.8]]),
      box(x, y + high * 0.7, high * 0.15, r * 1.6),
      { ring: lathe(x, top - h, [[h * 0.2, 0], [h * 0.34, h * 0.66], [h * 0.42, h * 0.68], [h * 0.2, h * 0.92], [h * 0.06, h * 0.96], [0, h * 1.16]]), holes: [lathe(x, top - h, [[h * 0.15, h * 0.07], [h * 0.26, h * 0.62]])] },
    ]);
    p.lit([lathe(x, top - h, [[h * 0.17, h * 0.04], [h * 0.29, h * 0.65]])], level - 1, '#ffd27d', { part: `lamp${n}`, ...(p.night && { shine: { at: [x, top - h * 0.6], wide: high * 1.5, much: 0.55, colour: '#ffbe66' } }) });
  }
}
/** A leaf that lies at a slant. */
export const leaf = (x: number, y: number, long: number, turn: number): Ring => { const [c, s] = [Math.cos(turn), Math.sin(turn)]; return ([[0, 0], [0.32, 0.2], [0.68, 0.17], [1, 0], [0.68, -0.17], [0.32, -0.2]] as Spot[]).map(([u, v]) => [x + (u * c - v * s) * long, y + (u * s + v * c) * long] as const); };
/** A tree: a trunk that forks, and a crown of lobes with the light on their upper sides. */
export function tree(p: Pile, at: number, y: number, high: number, green: string, level = 3) {
  const colour = p.open(green);
  const { d } = p;
  const r = high * between(d, 0.27, 0.32);
  // The whole crown stays on the page.
  const x = Math.sign(at) * Math.min(Math.abs(at), 1 - r * 1.3);
  const top = y + high - r * 1.02;
  const lean = between(d, -0.12, 0.12) * r;
  p.put(level, '#5a4032', [
    [[x - high * 0.058, y], [x - high * 0.03, y + high * 0.05], [x - high * 0.024 + lean * 0.4, y + high * 0.3], [x - high * 0.012 + lean, top], [x + high * 0.012 + lean, top], [x + high * 0.026 + lean * 0.4, y + high * 0.3], [x + high * 0.034, y + high * 0.05], [x + high * 0.066, y]],
    rope([[x + lean * 0.4, y + high * 0.33], [x + r * 0.34, y + high * 0.45], [x + r * 0.62, top - r * 0.05]], high * 0.032, high * 0.012), rope([[x + lean * 0.4, y + high * 0.28], [x - r * 0.3, y + high * 0.42], [x - r * 0.6, top - r * 0.1]], high * 0.032, high * 0.012),
  ]);
  const move: Motion = { how: 'drift', far: 0.006, takes: 5 };
  const more = { part: 'trees', move, high: 0.7 };
  const lobes = ([[-0.5, -0.2, 0.56], [0.52, -0.16, 0.54], [-0.26, 0.4, 0.56], [0.3, 0.42, 0.52], [0.02, 0.06, 0.74]] as const).map(([u, v, s]) => [x + lean + (u + between(d, -0.06, 0.06)) * r, top + (v + between(d, -0.05, 0.05)) * r, s * r] as const);
  p.put(level + 1, shift(colour, -0.06), lobes.map(([a, b, s]) => bush(d, a, b, s, 8)), more);
  p.put(level + 2, colour, lobes.map(([a, b, s]) => bush(d, a - s * 0.1, b + s * 0.16, s * 0.76, 7)), more);
  if (p.far > 0.4 || high < 0.3) return;
  p.put(level + 3, shift(colour, 0.06), lobes.map(([a, b, s]) => bush(d, a - s * 0.2, b + s * 0.34, s * 0.42, 6)), more);
  const leaves = lobes.flatMap(([a, b, s]) => count(5, () => { const [t, q] = [between(d, 0, 6.28), between(d, 0.45, 0.8)]; return [a + Math.cos(t) * s * q, b + Math.sin(t) * s * q * 0.9] as const; }));
  p.put(level + 3.4, shift(colour, 0.1), leaves.filter((_, n) => n % 2).map(([a, b]) => leaf(a, b, high * 0.034, between(d, 0, 6.28))), { ...more, thick: 0.004 });
}
/** A bush with light on it and a few leaves. */
export function shrub(p: Pile, x: number, y: number, r: number, colour: string, level = 2) {
  const { d } = p;
  p.put(level, shift(colour, -0.05), [bush(d, x, y, r, 9, 0.85)]).put(level + 0.6, colour, [bush(d, x - r * 0.16, y + r * 0.12, r * 0.7, 8, 0.85)]);
  p.put(level + 1, shift(colour, 0.09), count(Math.round(r * 90), () => { const [t, q] = [between(d, 0.2, 3), between(d, 0.2, 0.85) * r]; return leaf(x + Math.cos(t) * q, y + Math.sin(t) * q * 0.8, r * 0.22, between(d, 0, 6.28)); }), { thick: 0.004 });
}
export const cypress = (d: Dice, x: number, y: number, high: number): Ring => {
  const w = high * between(d, 0.1, 0.13);
  return lathe(x, y, [[w * 0.2, 0], [w * 0.2, high * 0.06], [w * 0.8, high * 0.1], [w, high * 0.28], [w * 0.8, high * 0.55], [w * 0.42, high * 0.82], [0, high]]);
};
/** Little flags on a string. */
export function bunting(p: Pile, a: Spot, b: Spot, deep: number, colours: readonly string[], level = 8) {
  const points = sag(a, b, deep, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.05));
  p.put(level, IRON, [rope(points, 0.005)]);
  points.slice(1, -1).forEach(([x, y], n) => p.put(level, colours[n % colours.length], [[[x - 0.018, y], [x + 0.018, y], [x, y - 0.044]]]));
}
export function birds(p: Pile, x: number, y: number, n: number, r = 0.022, colour = '#39404c', level = 8) {
  const { d } = p;
  p.put(level, colour, count(n, (k) => bird(x + (k - n / 2) * r * between(d, 2.4, 3.4), y + between(d, -2, 2) * r, r * between(d, 0.7, 1.1))), { part: 'birds', thick: 0.003, move: { how: 'drift', far: 0.05, takes: 11 } });
}
/** Letters above each other, for a sign: of blocks, three wide and five high. */
const LETTERS: Record<string, readonly string[]> = { H: ['x x', 'x x', 'xxx', 'x x', 'x x'], O: ['xxx', 'x x', 'x x', 'x x', 'xxx'], T: ['xxx', ' x ', ' x ', ' x ', ' x '], E: ['xxx', 'x  ', 'xx ', 'x  ', 'xxx'], L: ['x  ', 'x  ', 'x  ', 'x  ', 'xxx'] };
const sign = (word: string, x: number, y: number, wide: number, step: number): Ring[] => [...word].reverse().flatMap((c, n) => {
  const [w, h] = [wide / 3, (step * 0.78) / 5];
  return LETTERS[c].flatMap((row, r) => (row.match(/x+/g) ? [...row.matchAll(/x+/g)].map((m) => box(x - wide / 2 + (m.index + m[0].length / 2) * w, y + n * step + (4 - r) * h - 0.0004, m[0].length * w, h + 0.0008)) : []));
});
/** The hands of a clock and its face; what time it is, is up to the dice. */
export function clock(p: Pile, x: number, y: number, r: number, level = 5) {
  const at = p.d() * 12;
  const hand = (turn: number, long: number) => beam([x, y], [x + Math.sin(turn) * long, y + Math.cos(turn) * long], r * 0.16);
  p.put(level - 1, IRON, [circle(x, y, r * 1.18, 24)]).lit([circle(x, y, r, 24)], 7).put(8, IRON, [hand((at * Math.PI) / 6, r * 0.52), hand(at * Math.PI * 2, r * 0.8)]);
}
/** A church tower with a spire; nearby it has a nave and a clock too. */
export function church(p: Pile, x: number, y: number, high: number, wall: string, slate: string, way: 1 | -1 = side(p.d)) {
  const roof = p.open(slate);
  const w = high * 0.095;
  const body = high * 0.56;
  const [nx, nw, nh] = [x + way * high * 0.24, high * 0.34, high * 0.26];
  const window = (cx: number, cy: number, a: number, b: number) => (p.lit([arch(cx, cy - 0.003, a + 0.008, b + 0.007, 6)]), arch(cx, cy, a, b, 6));
  p.put(0, GLASS, [box(x, y, w * 1.8, body * 0.98)]);
  p.put(2, wall, [
    { ring: lathe(x, y, [[w, 0], [w, body]]), holes: [window(x, y + body * 0.36, w * 0.5, body * 0.16), window(x, y + body * 0.82, w * 0.45, body * 0.12), window(x - w * 0.55, y + body * 0.82, w * 0.3, body * 0.1), window(x + w * 0.55, y + body * 0.82, w * 0.3, body * 0.1)] },
  ]);
  p.put(3, shift(wall, 0.05), [box(x, y + body * 0.6, w * 2.2, high * 0.012), box(x, y + body - 0.004, w * 2.3, high * 0.018)]);
  p.put(5, roof, [lathe(x, y + body, [[w * 1.2, 0], [w * 0.62, high * 0.07], [0, high * 0.42]]), box(x, y + high * 0.96, 0.006, high * 0.08), box(x, y + high * 1.005, high * 0.034, 0.006)]);
  if (p.far > 0.45) return;
  p.put(0, GLASS, [box(nx, y, nw * 0.95, nh * 0.95)]).put(2, wall, [{ ring: box(nx, y, nw, nh), holes: count(3, (k) => window(nx + (k - 1) * nw * 0.27, y + nh * 0.25, nw * 0.12, nh * 0.55)) }]);
  p.put(4, shift(roof, -0.05), [[[nx - nw / 2 - 0.01, y + nh - 0.01], [nx + nw / 2 + 0.01, y + nh - 0.01], [nx + nw * 0.44, y + nh * 1.75], [nx - nw * 0.44, y + nh * 1.75]]]).put(5, roof, tiles(nx, y + nh - 0.012, nw + 0.02, nw * 0.88, nh * 0.75, high * 0.036));
  clock(p, x, y + body * 0.7, w * 0.42);
}
/** A well with a little roof, and a bucket on its rope; `high`: as high as all of it. */
function well(p: Pile, x: number, high: number, stone: string, roof: string, y = 0) {
  const w = high * 0.34;
  p.put(3, '#7a5436', [-1, 1].map((k) => box(x + k * w * 0.82, y + high * 0.3, high * 0.055, high * 0.44))).put(2, '#7a5436', [box(x, y + high * 0.6, w * 1.7, high * 0.045)]).put(2, '#cdb285', [box(x, y + high * 0.44, high * 0.018, high * 0.18)]).put(2, '#9a6a42', [lathe(x, y + high * 0.36, [[high * 0.05, 0], [high * 0.065, high * 0.1]])]);
  p.put(4, shift(stone, -0.09), [lathe(x, y, [[w * 0.96, 0], [w * 0.96, high * 0.34]])]).put(5, stone, [...count(3, (r) => count(4 + (r % 2), (n) => { const step = (w * 1.88) / 4; const a = Math.max(-w * 0.94, -w * 0.94 + (n - (r % 2) * 0.5) * step + 0.0015); const b = Math.min(w * 0.94, -w * 0.94 + (n + 1 - (r % 2) * 0.5) * step - 0.0015); return box(x + (a + b) / 2, y + r * high * 0.105 + 0.002, b - a, high * 0.09); })).flat(), box(x, y + high * 0.315, w * 2.14, high * 0.05)]);
  p.put(6, p.open(shift(roof, -0.05)), [[[x - w * 1.3, y + high * 0.72], [x + w * 1.3, y + high * 0.72], [x + w * 0.5, y + high], [x - w * 0.5, y + high]]]).put(7, p.open(roof), tiles(x, y + high * 0.715, w * 2.62, w, high * 0.29, high * 0.11));
}
/** A fountain: a wide basin, a bowl on a foot, and water that falls from one into the other. */
export function fountain(p: Pile, x: number, high: number, stone: string) {
  const h = high;
  p.put(2, stone, [lathe(x, 0, [[h * 0.1, h * 0.2], [h * 0.055, h * 0.3], [h * 0.05, h * 0.5], [h * 0.08, h * 0.56], [h * 0.26, h * 0.64], [h * 0.28, h * 0.68], [h * 0.07, h * 0.69], [h * 0.045, h * 0.8], [h * 0.08, h * 0.86], [h * 0.05, h * 0.95], [0, h]])]);
  const move: Motion = { how: 'drift', far: 0.002, takes: 0.7 };
  p.put(3, '#a9d3de', [-1, 1].flatMap((k) => [rope(line(9, (t) => [x + k * h * (0.03 + 0.22 * t), h * (0.98 + 0.16 * Math.sin(t * Math.PI * 0.9) - 0.32 * t * t)]), h * 0.022, h * 0.014), rope(line(7, (t) => [x + k * h * (0.27 + 0.1 * t), h * (0.67 - 0.4 * t ** 1.8)]), h * 0.024, h * 0.016), rope(line(7, (t) => [x + k * h * (0.16 + 0.05 * t), h * (0.67 - 0.4 * t ** 1.8)]), h * 0.02, h * 0.014)]), { part: 'spray', move, thick: 0.003 });
  p.put(4, shift(stone, -0.07), [lathe(x, 0, [[h * 0.56, 0], [h * 0.52, h * 0.06], [h * 0.55, h * 0.2]])]).put(5, stone, [lathe(x, h * 0.19, [[h * 0.6, 0], [h * 0.6, h * 0.055]]), lathe(x, 0, [[h * 0.62, 0], [h * 0.62, h * 0.05]]), ...count(6, (n) => box(x + (n - 2.5) * h * 0.18, h * 0.075, h * 0.13, h * 0.095))]);
}
/** Washing on a line. */
export function washing(p: Pile, a: Spot, b: Spot, deep: number, size: number, level = 7) {
  const { d } = p;
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(3, Math.floor(long / (size * 1.12)));
  const points = sag(a, b, deep, n * 2);
  p.put(level, '#4a4038', [rope(sag(a, b, deep), 0.0036)]);
  const cuts: ((x: number, y: number) => Ring)[] = [
    (x, y) => ([[-0.3, 0], [0.3, 0], [0.52, -0.28], [0.38, -0.4], [0.27, -0.26], [0.27, -0.86], [-0.27, -0.86], [-0.27, -0.26], [-0.38, -0.4], [-0.52, -0.28]] as Spot[]).map(([u, v]) => [x + u * size * 0.9, y + v * size] as const),
    (x, y) => ([[-0.26, 0], [0.26, 0], [0.3, -0.95], [0.06, -0.95], [0, -0.3], [-0.06, -0.95], [-0.3, -0.95]] as Spot[]).map(([u, v]) => [x + u * size, y + v * size] as const),
    (x, y) => [[x - size * 0.44, y], [x + size * 0.44, y], ...line(8, (t) => [x + size * (0.44 - 0.88 * t), y - size * (0.72 + 0.03 * Math.sin(t * 15))] as [number, number])],
    (x, y) => ([[-0.2, 0], [0.2, 0], [0.26, -0.3], [0.44, -0.85], [-0.44, -0.85], [-0.26, -0.3]] as Spot[]).map(([u, v]) => [x + u * size, y + v * size] as const),
  ];
  const from = Math.floor(d() * 4);
  const move: Motion = { how: 'drift', far: 0.003, takes: 2.6 };
  count(n, (k) => p.put(level + 0.3, ['#f6ecd8', '#c4573a', '#5f8fae', '#dfae3d'][(k + from) % 4], [cuts[(k * 3 + from) % 4](points[k * 2 + 1][0], points[k * 2 + 1][1] + 0.002)], { part: 'washing', move, thick: 0.004 }));
}
/** Pigeons that walk about: where each stands, and which way it looks. */
export function pigeons(p: Pile, all: readonly (readonly [number, number, 1 | -1])[], size = 0.05, colour = '#7f8791', level = 4) {
  const at = (x: number, y: number, k: number, ring: readonly Spot[]): Ring => ring.map(([u, v]) => [x + k * u * size, y + v * size]);
  p.put(level - 1, '#b5603f', all.map(([x, y]) => box(x, y, size * 0.05, size * 0.3)).concat(all.map(([x, y]) => box(x + size * 0.1, y, size * 0.05, size * 0.3))));
  p.put(level, colour, all.map(([x, y, k]) => at(x, y, k, [[-0.72, 0.36], [-0.3, 0.26], [0.08, 0.2], [0.34, 0.34], [0.42, 0.6], [0.46, 0.72], [0.58, 0.76], [0.46, 0.84], [0.36, 0.92], [0.24, 0.86], [0.18, 0.66], [-0.1, 0.62], [-0.44, 0.48]])), { thick: 0.004 });
  p.put(level + 1, shift(colour, 0.13), all.map(([x, y, k]) => at(x, y, k, [[-0.5, 0.42], [-0.1, 0.34], [0.14, 0.42], [0.08, 0.56], [-0.16, 0.56]])), { thick: 0.003 });
}
/** A pot of clay with something green in it, and flowers. */
export function pot(p: Pile, x: number, high: number, bloom = '#e2707e', clay = '#c0673f', y = 0) {
  const { d } = p;
  const r = high * 0.22;
  p.put(3, clay, [lathe(x, y, [[r * 0.72, 0], [r, high * 0.36]])]).put(4, shift(clay, 0.06), [box(x, y + high * 0.33, r * 2.3, high * 0.075)]);
  shrub(p, x, y + high * 0.62, high * 0.33, '#5f8a4c', 1);
  p.put(2.4, bloom, count(8, () => { const [t, q] = [between(d, 0, 6.28), Math.sqrt(d()) * high * 0.27]; return circle(x + Math.cos(t) * q, y + high * 0.65 + Math.sin(t) * q * 0.8, high * 0.05, 8); }), { thick: 0.004 });
}
/** A barrow on two wheels, full of flowers or of what is for sale. */
export function barrow(p: Pile, x: number, long: number, way: number, colour: string, load: readonly string[]) {
  const at = (u: number, v: number): Spot => [x + way * u * long, v * long];
  const { d } = p;
  load.forEach((c, n) => p.put(1 + (n % 2) * 0.5, c, count(7, (k) => circle(...(at(-0.3 + ((k + (n % 2) * 0.5) * 0.6) / 7, 0.46 + n * 0.055 + between(d, 0, 0.03)) as [number, number]), long * 0.062, 10))));
  p.put(3, colour, [[at(-0.4, 0.26), at(0.36, 0.26), at(0.42, 0.46), at(-0.46, 0.46)]]).put(4, shift(colour, 0.09), [[at(-0.42, 0.31), at(0.37, 0.31), at(0.38, 0.335), at(-0.43, 0.335)], [at(-0.44, 0.385), at(0.39, 0.385), at(0.4, 0.41), at(-0.45, 0.41)]]);
  p.put(3, '#54331f', [beam(at(0.36, 0.33), at(0.66, 0.4), long * 0.035), beam(at(0.34, 0.28), at(0.34, 0), long * 0.035)]);
  const [cx, cy] = at(-0.12, 0.19);
  const r = long * 0.19;
  p.put(5, '#54331f', [{ ring: circle(cx, cy, r, 24), holes: [circle(cx, cy, r * 0.78, 22)] }, ...count(4, (n) => { const a = (n * Math.PI) / 4; return beam([cx - Math.cos(a) * r * 0.85, cy - Math.sin(a) * r * 0.85], [cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85], r * 0.12); }), circle(cx, cy, r * 0.2, 10)]);
}
/** A round red letter box. */
export function letterbox(p: Pile, x: number, high: number) {
  const r = high * 0.17;
  p.put(3, '#a8322d', [lathe(x, 0, [[r, high * 0.05], [r, high * 0.84]])]).put(4, '#c04a3c', [lathe(x, high * 0.82, [[r * 1.2, 0], [r * 1.2, high * 0.035], [r * 0.95, high * 0.08], [r * 0.5, high * 0.13], [0, high * 0.145]]), box(x, 0, r * 2.3, high * 0.07)]).put(4, '#2f2830', [box(x, high * 0.69, r * 1.15, high * 0.032)]).put(4, CREAM, [box(x, high * 0.47, r * 0.95, high * 0.14)]).put(5, '#a8322d', [box(x, high * 0.52, r * 0.6, high * 0.012), box(x, high * 0.555, r * 0.6, high * 0.012)]).put(4, '#8a2824', [box(x - r * 0.72, high * 0.09, r * 0.2, high * 0.71)]);
}
/** A horse that stands still, its head a little down; one high at the withers. */
export const STEED: readonly Spot[] = [[-0.62, 0.0], [-0.52, 0.0], [-0.5, 0.06], [-0.53, 0.28], [-0.45, 0.42], [-0.36, 0.54], [-0.1, 0.5], [0.2, 0.5], [0.32, 0.54], [0.34, 0.4], [0.32, 0.26], [0.32, 0.05], [0.31, 0], [0.42, 0], [0.42, 0.06], [0.42, 0.28], [0.46, 0.46], [0.55, 0.64], [0.6, 0.8], [0.7, 0.98], [0.76, 0.94], [0.92, 0.76], [1.0, 0.74], [1.04, 0.8], [1.02, 0.9], [0.9, 1.08], [0.84, 1.18], [0.83, 1.29], [0.77, 1.21], [0.66, 1.2], [0.48, 1.06], [0.34, 0.98], [0.1, 0.95], [-0.2, 0.95], [-0.44, 1.0], [-0.6, 0.94], [-0.68, 0.8], [-0.66, 0.6], [-0.6, 0.44], [-0.66, 0.28]];
export function steed(p: Pile, x: number, high: number, way: number, coat: string, more: Partial<Card> = {}, level = 3) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * high, v * high]);
  p.put(level - 0.6, shift(coat, -0.08), [at([[-0.44, 0.0], [-0.34, 0], [-0.33, 0.28], [-0.24, 0.42], [-0.22, 0.56], [-0.5, 0.56], [-0.45, 0.42], [-0.48, 0.28]]), at([[0.2, 0], [0.3, 0], [0.3, 0.28], [0.34, 0.56], [0.12, 0.56], [0.2, 0.28]])], more);
  p.put(level, coat, [at(STEED)], more).put(level + 0.5, '#2f2830', [
    at([[-0.62, 0.95], [-0.74, 0.9], [-0.82, 0.66], [-0.8, 0.34], [-0.72, 0.26], [-0.68, 0.5], [-0.66, 0.8]]), at([[0.8, 1.24], [0.68, 1.24], [0.5, 1.12], [0.34, 1.02], [0.36, 0.92], [0.5, 0.96], [0.66, 1.1]]),
    ...[-0.57, 0.365].map((u) => at([[u - 0.055, 0], [u + 0.055, 0], [u + 0.045, 0.055], [u - 0.045, 0.055]])), circle(x + way * 0.84 * high, 1.03 * high, high * 0.02, 7),
  ], more);
}
/** A cab for two with its driver high up behind: `high` is how high the horse is. */
export function cab(p: Pile, x: number, high: number, way: number) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * high, v * high]);
  const [cx, cy, r] = [x - way * 0.62 * high, 0.52 * high, 0.52 * high];
  steed(p, x + way * 0.78 * high, high, way, '#6b4632');
  p.put(5, IRON, [at([[-0.1, 0.62], [1.2, 0.78], [1.2, 0.83], [-0.1, 0.67]]), at([[1.02, 0.5], [1.09, 0.5], [1.09, 0.98], [1.02, 0.98]])]);
  p.put(2, '#2c3a48', [at([[-1.12, 0.5], [0.05, 0.42], [0.05, 0.62], [-0.18, 0.7], [-0.2, 1.62], [-1.0, 1.66], [-1.16, 1.2]])]).put(3, '#3d5468', [at([[-1.02, 1.02], [-0.3, 1.0], [-0.3, 0.72], [-1.02, 0.76]])]).put(3, IRON, [at([[-1.08, 1.6], [-0.1, 1.58], [-0.1, 1.66], [-1.08, 1.7]])]);
  p.lit([at([[-0.94, 1.1], [-0.34, 1.09], [-0.34, 1.5], [-0.94, 1.52]])], 3, '#ffd27d').put(4, '#a8322d', [at([[-0.94, 1.52], [-0.72, 1.52], [-0.86, 1.3], [-0.94, 1.1]]), at([[-0.34, 1.5], [-0.52, 1.5], [-0.42, 1.3], [-0.34, 1.1]])], { thick: 0.003 });
  p.put(5, '#cf9f45', [{ ring: circle(cx, cy, r, 34), holes: [circle(cx, cy, r * 0.86, 32)] }, ...count(6, (n) => { const a = (n * Math.PI) / 6; return beam([cx - Math.cos(a) * r * 0.9, cy - Math.sin(a) * r * 0.9], [cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9], r * 0.055); }), circle(cx, cy, r * 0.15, 12)]);
  // The driver in his top hat, with a whip.
  p.put(2.5, '#2f2830', [at([[-1.5, 1.24], [-1.1, 1.24], [-1.02, 1.5], [-1.0, 1.72], [-1.1, 1.96], [-1.34, 1.98], [-1.46, 1.8]]), at([[-1.37, 2.2], [-1.05, 2.18], [-1.05, 2.22], [-1.1, 2.24], [-1.09, 2.5], [-1.32, 2.51], [-1.32, 2.26], [-1.37, 2.24]]), beam(...(at([[-1.04, 1.74], [-0.76, 2.5]]) as [Spot, Spot]), high * 0.03)]).put(2.2, '#dba67f', [at([[-1.3, 1.94], [-1.12, 1.94], [-1.08, 2.06], [-1.09, 2.22], [-1.31, 2.23]])]);
  const [lx, ly] = [x - way * 0.12 * high, 1.16 * high];
  p.lit([circle(lx, ly, high * 0.07, 12)], 6, '#ffe0a0', { part: 'cablamp', ...(p.night && { shine: { at: [lx, ly], wide: 0.5, much: 0.5, colour: '#ffbe66' } }) });
}
/** Dry-stone wall, or stones on a quay: a strip of blocks. */
export function blocks(p: Pile, from: number, to: number, high: number, colour: string, level = 2, y = 0) {
  const { d } = p;
  const rows = Math.max(1, Math.round(high / 0.045));
  const size = high / rows;
  p.put(level, shift(colour, -0.1), [box((from + to) / 2, y, to - from, high - 0.004)]);
  const stones: Ring[] = [];
  for (let r = 0; r < rows; r++) for (let x = from - (r % 2 ? size : 0); x < to - 0.01; ) {
    const w = size * between(d, 1.5, 2.5);
    const [a, b] = [Math.max(from, x) + 0.003, Math.min(to, x + w) - 0.003];
    if (b - a > 0.012) stones.push([[a, y + r * size + 0.005], [b, y + r * size + 0.003], [b, y + (r + 1) * size - 0.003], [a, y + (r + 1) * size - 0.001]]);
    x += w;
  }
  p.put(level + 1, colour, stones);
}
/** One strip of water that rocks to and fro. */
export const water = ({ d, mood }: Making, z: number, high: number, colour: string, far: number, after: number): Layer =>
  sheet(z, [{ shapes: [waves(d, HALF, high, between(d, 0.2, 0.28))], tone: mood.bare(colour, far, { low: mood.bare(shift(colour, -0.05), far, {}, 0.5).top, high: high * 1.2 }, 0.5), move: { how: 'drift', far: 0.022, takes: 5 + after, after } }], 80, -1);
/** The glow of the lamps on the ground, and on whoever walks there. */
export const glow = (mood: Mood, x: number, y: number, z: number, much = 0.34, colour = '#ffae58'): Setting['fire'] => (mood.dark > 0.3 ? { at: [x, y, z], colour, much: much * 1.9 * mood.dark } : undefined);

/** The same colour, but one sees through it. */
export const thin = (colour: string, much: number) => `${colour}${Math.round(much * 255).toString(16).padStart(2, '0')}`;
/** Paving on both sides of a street that comes out from between the houses, from `gap` at the back to `mouth` in front. */
export function pavements(mood: Mood, gap: Spot, mouth: Spot = [-0.62, 0.62], back = -0.3, slab = '#d9cdb4'): Flat[] {
  const snow = mood.weather === 'snow';
  const at = (k: number, t: number, off = 0): Spot => [mix(gap[k], mouth[k], t ** 0.75) + (k ? off : -off), mix(back, 0.72, t)];
  const both = [0, 1];
  const kerb = both.flatMap((k) => count(15, (n): Ring => { const [a, b] = [(n + 0.06) / 15, (n + 0.94) / 15]; return [at(k, a, -0.004), at(k, b, -0.004), at(k, b, 0.026), at(k, a, 0.026)]; }));
  // The joints between the slabs run along with the kerb and across to the houses.
  const joints = both.flatMap((k) => [0.13, 0.27, 0.42].map((off) => rope(line(14, (t) => [...at(k, t, off)] as [number, number]), 0.005)).concat(count(9, (n) => { const [x, z] = at(k, (n + 0.5) / 9, 0.026); return rope([[x, z], [k ? 1 : -1, z]], 0.005); })));
  const colour = (c: string) => mood.tone(snow ? blend(c, SNOW, 0.75) : c, 0.06).top;
  return [
    { colour: thin(colour(slab), 0.62), shapes: both.map((k) => ({ ring: [...line(14, (t) => [...at(k, t)] as [number, number]), [k ? 1 : -1, 0.72], [k ? 1 : -1, back]] })) },
    { colour: thin(colour(shift(slab, -0.3)), 0.28), shapes: [...joints, ...both.map((k) => rope(line(14, (t) => [...at(k, t, -0.018)] as [number, number]), 0.026))].map((ring) => ({ ring })) },
    { colour: colour(shift(slab, 0.05)), shapes: kerb.map((ring) => ({ ring })) },
  ];
}
/** Light that falls on the ground under a lamp: x and z of each. */
export const pools = (mood: Mood, all: readonly Spot[], r = 0.2, colour = '#ffc46a'): Flat[] => (mood.dark > 0.3 ? [1, 0.68, 0.38].map((k) => ({ colour: thin(colour, 0.1 + 0.08 * mood.dark), shapes: all.map(([x, z]) => ({ ring: circle(x, z, r * k, 26, 0.72) })) })) : []);
/** What the rain leaves on the stones, with a bit of the sky in it. */
export function puddles(mood: Mood): Flat[] {
  if (mood.weather !== 'rain' && mood.weather !== 'storm') return [];
  const pool = (x: number, z: number, r: number, k = 1): Ring => line(24, (t) => { const a = t * Math.PI * 2; const q = r * k * (1 + 0.09 * Math.sin(a * 2 + x * 9) + 0.05 * Math.sin(a * 3)); return [x + q * Math.cos(a), z + q * 0.55 * Math.sin(a)]; });
  const all = [[-0.22, 0.02, 0.1], [0.3, 0.16, 0.12], [-0.08, 0.46, 0.13], [-0.66, 0.2, 0.09], [0.68, 0.42, 0.08], [0.1, -0.16, 0.07]] as const;
  return [{ colour: thin(shift(mood.haze, -0.08), 0.3), shapes: all.map(([x, z, r]) => ({ ring: pool(x, z, r) })) }, { colour: thin(shift(mood.low, 0.12), 0.45), shapes: all.map(([x, z, r]) => ({ ring: pool(x - r * 0.08, z - r * 0.06, r, 0.72) })) }];
}
/** The page: in front, at the back, and what is drawn on it. */
export const ground = (mood: Mood, near: string, back: string, far: number, drawn?: Setting['ground']['drawn'], wet = false, flat: Flat[] = []): Setting['ground'] => {
  const snow = mood.weather === 'snow';
  return { colour: mood.tone(snow ? blend(near, SNOW, 0.8) : near).top, far: mood.tone(snow && !wet ? blend(back, SNOW, 0.6) : back, far).top, drawn: snow ? 'snow' : drawn, flat: [...flat, ...puddles(mood)] };
};
/** Room for the story: in front of the houses, all of it on the ground. */
export const rows = (more: { back?: Partial<Row>; middle?: Partial<Row>; front?: Partial<Row>; air?: Partial<Row> } = {}): Setting['rows'] => ({
  back: { z: -0.19, on: () => 0, far: 0.16, tall: 0.23, ...more.back },
  middle: { z: -0.04, on: () => 0, far: 0.07, tall: 0.3, ...more.middle },
  front: { z: 0.28, on: () => 0, far: 0, tall: 0.36, ...more.front },
  air: { z: -0.36, on: () => 0.86, far: 0.15, tall: 0.22, ...more.air },
});
/** Far hills, for on the sky. */
export const range = (making: Making, low: number, high: number, colour: string, rough = 1.2, far = 0.82): Card => ({ shapes: [hills(making.d, HALF * 0.98, low, high, rough)], tone: making.mood.tone(colour, far, { high }), lift: 0.045 });

/* ---- The places ---- */

const VILLAGE: Style = { walls: ['#f0e0bb', '#e3b56c', '#d08e6e', '#f3ead4', '#c9c29a'], roofs: ['#b04c38', '#97402f', '#a85a35'], trim: '#f6ecd6', doors: ['#2f6470', '#4d6b41', '#8c3230'], tops: ['gable', 'eaves', 'hip', 'gable', 'eaves'], pane: 'cross', timber: 0.45, shutters: 0.7, flowers: 0.5, bricks: 1.6 };
const village: Place = {
  when: 'an old European village: cottages, a church, chimneys that smoke',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const snow = mood.weather === 'snow';
    const slope = (x: number) => 0.13 + 0.09 * Math.cos((x - way * 0.2) * 3);
    // On the hill the last houses, fields with hedges round them, and trees.
    const far = new Pile(making, 0.5);
    far.put(2, '#86995c', [land(HALF, slope)]);
    const field = (a: number, b: number): Ring => [...line(6, (t) => [mix(a, b, t), slope(mix(a, b, t)) - 0.004] as [number, number]), ...line(6, (t) => [mix(b, a, t) * 1.04, slope(mix(b, a, t)) - 0.1] as [number, number])];
    far.put(3, far.open('#c9b45c', 0.7), [field(-way * 0.42, -way * 0.18), field(way * 0.52, way * 0.7)]).put(3, far.open('#9fb06a', 0.7), [field(way * 0.26, way * 0.5)]);
    far.put(1, '#5f7f4c', [-0.88, -0.5, -0.12, 0.2, 0.46, 0.84].map((x) => bush(d, x, slope(x) + 0.045, between(d, 0.045, 0.075), 8)));
    street(far, VILLAGE, -0.88, way > 0 ? -0.08 : -0.42, { floors: [1, 2], floor: 0.12, wide: [0.12, 0.18], y: (x) => slope(x) - 0.03, gap: 0.035, fine: false });
    street(far, VILLAGE, way > 0 ? 0.42 : 0.08, 0.88, { floors: [1, 2], floor: 0.12, wide: [0.12, 0.18], y: (x) => slope(x) - 0.03, gap: 0.035, fine: false });
    const kirk = new Pile(making, 0.3);
    church(kirk, way * 0.11, 0.05, 0.82, '#f3e6c8', '#4f5f70', way);
    // A wall round the churchyard, with stones and a yew behind it.
    kirk.put(6, '#a89e8a', [box(way * 0.1, 0, 0.6, 0.075)]).put(7, '#c4baa4', [box(way * 0.1, 0.07, 0.61, 0.014)]).put(1, '#4a6a48', [cypress(d, -way * 0.06, 0.04, 0.3), bush(d, -way * 0.13, 0.1, 0.07)]);
    const main = new Pile(making, 0.2);
    street(main, VILLAGE, -0.92, way * 0.12 - 0.17, { floors: [1, 2], floor: 0.215, wide: [0.24, 0.32], gap: 0.012 });
    street(main, VILLAGE, way * 0.12 + 0.17, 0.92, { floors: [1, 2], floor: 0.215, wide: [0.24, 0.32], gap: 0.012 });
    main.smoke(2);
    // Roses and hollyhocks against the walls.
    if (!snow) for (const x of [-0.86, -0.5, 0.46, 0.8]) {
      const xs = count(4, (n) => [x + n * 0.022, between(d, 0.09, 0.16)] as const);
      main.put(7, '#5f8a4a', xs.map(([a, h]) => box(a, 0, 0.005, h)).concat([bush(d, x + 0.03, 0.012, 0.045, 7, 0.7)])).put(8, pick(d, ['#d9707a', '#e8b0b4', '#c4506a']), xs.flatMap(([a, h]) => count(4, (n) => circle(a + (n % 2 ? 0.004 : -0.004), h * (0.5 + n * 0.17), 0.0095 - n * 0.001, 8))), { thick: 0.004 });
    }
    // In the middle of the square the well, and a barrow.
    const square = new Pile(making, 0.14);
    well(square, -way * 0.17, 0.25, '#b8ad98', '#9a4a36');
    barrow(square, way * 0.27, 0.15, way, '#8c5a38', ['#5f8a4a', '#e07f6a', '#e5b53c']);
    const near = new Pile(making, 0.06);
    house(near, VILLAGE, way * 0.75, 0.34, 2, 0.235, { top: 'gable', shop: false });
    pot(near, way * 0.6, 0.085, '#d9566a');
    tree(near, -way * 0.76, 0, 0.56, '#6f8f45', 3);
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) {
      blocks(edge, k > 0 ? 0.52 : -0.92, k > 0 ? 0.92 : -0.52, 0.085, '#b8ab94');
      edge.put(5, '#cfc3ab', count(7, (n) => box(k * (0.55 + n * 0.0567), 0.083, 0.052, 0.018)));
      shrub(edge, k * 0.86, 0.11, 0.085, '#5f8042', 0);
      if (!snow) edge.put(6, k === way ? '#e07f8f' : '#dfae3d', count(6, (n) => circle(k * (0.55 + n * 0.024), 0.03 + 0.03 * Math.abs(Math.sin(n * 2.1)), 0.0085, 8))).put(5.5, '#6b9150', count(9, (n) => leaf(k * (0.54 + n * 0.018), 0, between(d, 0.03, 0.06), between(d, 1.1, 2))));
    }
    cat(edge, -way * 0.67, 0.1, 0.1, way);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, more: [range(making, 0.32, 0.5, '#7f9a78')] }), far.layer(-0.46), kirk.layer(-0.385), main.layer(-0.29), square.layer(-0.17, 80, -1), near.layer(0.06), edge.layer(0.52)],
      ground: ground(mood, '#b3a67c', '#a39a6c', 0.4, 'stones', false, pavements(mood, [way * 0.12 - 0.15, way * 0.12 + 0.15], [-0.66, 0.66], -0.28, '#d8cda0')),
      rows: rows({ back: { taken: [[Math.min(-way * 0.27, -way * 0.07), Math.max(-way * 0.27, -way * 0.07)]] } }),
      fire: glow(mood, 0, 0.4, 0.02),
    };
  },
};

const TERRACE: Style = { walls: ['#94493b', '#743c39', '#b06a4c', '#cdb48c', '#83524a'], roofs: ['#4a5160', '#3f4654', '#5a5058'], trim: '#e8d8b6', doors: ['#23404a', '#6e2430', '#2c4636', '#2b2c36'], tops: ['mansard', 'gable', 'flat', 'eaves', 'mansard', 'step'], pane: 'sash', shop: 0.6, tile: 0.026, bricks: 5, corners: true, flowers: 0.12 };
const oldStreet: Place = {
  when: 'a Victorian or Edwardian town: brick terraces, gas lamps, chimneys, fog, detectives',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const back = new Pile(making, 0.72);
    street(back, TERRACE, -0.9, 0.9, { floors: [3, 4], floor: 0.17, wide: [0.15, 0.24], fine: false });
    church(back, way * 0.12, 0.1, 1.0, '#a98f78', '#4a5160', way);
    const row = new Pile(making, 0.42);
    street(row, TERRACE, -0.92, way * 0.11 - 0.15, { floors: [3, 3], floor: 0.17, wide: [0.19, 0.27] });
    street(row, TERRACE, way * 0.11 + 0.16, 0.92, { floors: [3, 3], floor: 0.17, wide: [0.19, 0.27] });
    row.smoke(3, 1.1, '#cfc6bc');
    // Far down the street it narrows: low houses, and washing across the lane.
    const lane = new Pile(making, 0.56);
    street(lane, { ...TERRACE, tops: ['eaves', 'gable'], shop: 0 }, way * 0.11 - 0.2, way * 0.11 + 0.2, { floors: [2, 2], floor: 0.13, wide: [0.13, 0.17], fine: false });
    washing(row, [way * 0.11 - 0.15, 0.4], [way * 0.11 + 0.16, 0.42], 0.03, 0.055);
    const near = new Pile(making, 0.14);
    street(near, TERRACE, -0.92, -0.42, { floors: [2, 3], floor: 0.2, wide: [0.23, 0.27] });
    street(near, TERRACE, 0.44, 0.92, { floors: [2, 3], floor: 0.2, wide: [0.23, 0.27] });
    const traffic = new Pile(making, 0.12);
    cab(traffic, -way * 0.03, 0.135, way);
    const edge = new Pile(making, 0);
    lamps(edge, [-0.3, 0.31], 0.46);
    const post = new Pile(making, 0);
    lamps(post, [way * 0.86], 0.54);
    post.put(2, IRON, [-1, 1].flatMap((k) => [box(k * 0.73, 0.1, 0.34, 0.008), box(k * 0.73, 0.03, 0.34, 0.008), ...count(12, (n) => lathe(k * 0.73 - 0.165 + n * 0.03, 0, [[0.003, 0], [0.003, 0.11], [0.007, 0.122], [0, 0.145]]))]));
    for (const k of [-1, 1]) shrub(post, k * 0.66, 0.02, 0.05, '#4f7048', 0);
    // Two barrels in front of a shop: nothing from one country only, this street stands in many.
    post.put(3, '#8a5f3c', [[0.85, 0.05], [0.755, 0.036]].map(([x, r]) => lathe(-way * x, 0, [[r * 0.8, 0], [r, r * 1.2], [r * 0.8, r * 2.5]])));
    post.put(4, IRON, [[0.85, 0.05], [0.755, 0.036]].flatMap(([x, r]) => [0.4, 1.95].map((y) => box(-way * x, r * y, r * 1.86, 0.007))));
    cat(post, way * 0.64, 0, 0.1, -way, '#39323a', 4);
    return {
      layers: [heaven(making, {}), back.layer(-0.5), lane.layer(-0.42), row.layer(-0.34), near.layer(-0.2, 76, -1), traffic.layer(-0.13, 80, -1), edge.layer(0.1), post.layer(0.53)],
      ground: ground(mood, '#8d8478', '#7d766f', 0.4, 'stones', false, [...pavements(mood, [way * 0.11 - 0.13, way * 0.11 + 0.14], [-0.6, 0.6], -0.3, '#c2b7a4'), ...pools(mood, [[-0.3, 0.12], [0.31, 0.12], [way * 0.86, 0.54]], 0.26)]),
      rows: rows({ back: { z: -0.16 }, middle: { z: -0.02 } }),
      fire: glow(mood, 0, 0.42, 0.12, 0.42),
    };
  },
};

/** A tower of glass or stone: rows of small windows, of which some are lit. */
export function tower(p: Pile, x: number, y: number, wide: number, high: number, colour: string, kind = Math.floor(p.d() * 4)) {
  const { d } = p;
  const top = y + high;
  const body = kind === 1 ? high * 0.86 : high;
  const [cell, tall] = [kind === 2 ? wide - 0.02 : kind === 3 ? 0.02 : 0.034, kind === 3 ? 0.07 : 0.034];
  const [cols, floors] = [Math.max(1, Math.floor((wide - 0.014) / cell)), Math.floor((body - 0.05) / tall)];
  const at = (c: number, f: number, w: number, h: number) => box(x + (c - (cols - 1) / 2) * ((wide - 0.014) / cols), y + 0.02 + f * tall, w, h);
  const [w, h] = kind === 2 ? [wide - 0.026, tall * 0.5] : [((wide - 0.014) / cols) * 0.62, tall * (kind === 3 ? 0.84 : 0.6)];
  const all = count(cols * floors, (n) => [n % cols, Math.floor(n / cols)] as const);
  // Glass towers have the sky in their windows.
  p.put(0, kind > 1 && !p.night ? blend(p.mood.top, '#e6f3f0', 0.55) : blend(GLASS, '#4c7f95', 0.45), [box(x, y, wide - 0.008, body - 0.008)]);
  p.lit(all.filter(() => d() < (p.night ? 0.42 : 0.16)).map(([c, f]) => (kind === 2 ? box(x + between(d, -0.2, 0.2) * wide, y + 0.02 + f * tall - 0.002, wide * between(d, 0.3, 0.55), h + 0.004) : at(c, f, w + 0.004, h + 0.004))), 1, p.far > 0.4 || d() < 0.7 ? LAMP : '#ff9d4d');
  p.put(2, colour, [{ ring: box(x, y, wide, body), holes: all.map(([c, f]) => at(c, f, w, h)) }]);
  const trim = shift(colour, 0.07);
  if (kind === 1) {
    p.put(2, colour, [box(x, y + body - 0.004, wide * 0.72, high * 0.07), box(x, y + body + high * 0.06, wide * 0.44, high * 0.07)]);
    p.put(3, trim, [box(x, y + body - 0.006, wide + 0.012, 0.012), box(x, y + body + high * 0.06, wide * 0.76, 0.01), lathe(x, y + body + high * 0.13, [[wide * 0.14, 0], [0.004, high * 0.06], [0.003, high * 0.2], [0, high * 0.2]])]);
  } else {
    p.put(3, trim, [box(x, top - 0.012, wide + 0.01, 0.014)]);
    if (d() < 0.5) p.put(1, IRON, [box(x - wide * 0.2, top, wide * 0.3, 0.03), box(x + wide * 0.2, top, 0.006, 0.09)]);
    else p.put(1, '#7a5a48', [box(x + wide * 0.16, top, 0.004, 0.03), box(x + wide * 0.32, top, 0.004, 0.03), lathe(x + wide * 0.24, top + 0.022, [[0.022, 0], [0.022, 0.034], [0, 0.052]])]);
  }
  return top;
}
const SHOPS: Style = { walls: ['#b8644a', '#d9c6a2', '#4f7f88', '#cf9f45'], roofs: ['#46505e'], trim: '#f2e8d4', doors: ['#a23b36', '#2b6a70', '#d08a2e', '#30384a'], tops: ['flat'], pane: 'sash', shop: 1, bricks: 4 };
/** Stairs of iron down the front of a house, from floor to floor. */
function escape(p: Pile, x: number, y: number, wide: number, floors: number, floor: number, level = 6) {
  p.put(level, IRON, count(floors, (f) => {
    const b = y + f * floor;
    const k = f % 2 ? 1 : -1;
    return [box(x, b, wide, 0.007), box(x, b + 0.042, wide, 0.004), ...count(7, (n) => box(x + (n / 6 - 0.5) * wide * 0.98, b, 0.003, 0.044)), ...(f < floors - 1 ? [beam([x - k * wide * 0.4, b], [x + k * wide * 0.32, b + floor], 0.009)] : [])];
  }).flat(), { thick: 0.004 });
}
const city: Place = {
  when: 'a modern city: towers of glass and stone, traffic, neon',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const paint = ['#3f7f98', '#e6cfa0', '#33597a', '#c4673f', '#7fb0a8', '#a8463c'];
    const horizon = new Pile(making, 0.86);
    horizon.put(5, '#4d6f82', count(17, (n) => box(-0.85 + n * 0.106, 0, between(d, 0.07, 0.12), 0.34 + 0.3 * Math.exp(-((n - 8 - way * 2) ** 2) / 14) * between(d, 0.5, 1.2) + d() * 0.08)));
    const skyline = (p: Pile, from: number, to: number, wide: [number, number], high: (x: number) => number) => {
      for (let x = from; x < to - wide[0] * 0.6; ) {
        const w = Math.min(between(d, ...wide), to - x);
        tower(p, x + w / 2, 0, w, high(x + w / 2) * between(d, 0.8, 1.12), p.other(paint));
        x += w + between(d, 0.004, 0.03);
      }
    };
    const far = new Pile(making, 0.44);
    tower(far, way * 0.16, 0, 0.2, 1.02, '#e6cfa0', 1);
    skyline(far, -0.88, way > 0 ? 0.04 : -0.28, [0.14, 0.2], (x) => 0.84 - 0.24 * Math.abs(x));
    skyline(far, way > 0 ? 0.28 : -0.04, 0.88, [0.14, 0.2], (x) => 0.84 - 0.24 * Math.abs(x));
    const main = new Pile(making, 0.26);
    skyline(main, -0.92, -0.2, [0.17, 0.24], (x) => 0.36 + 0.26 * Math.abs(x));
    skyline(main, 0.2, 0.92, [0.17, 0.24], (x) => 0.36 + 0.26 * Math.abs(x));
    // Between them the trees of a square.
    for (const x of [-0.16, 0.0, 0.17]) tree(main, x, 0, between(d, 0.2, 0.26), '#5f8a52', 6);
    const near = new Pile(making, 0.08);
    for (const k of [-1, 1]) {
      const floor = between(d, 0.205, 0.225);
      house(near, SHOPS, k * 0.73, 0.38, 3, floor, { shop: true, chimney: false, top: 'flat' });
      escape(near, k * 0.79, floor, 0.17, 3, floor);
    }
    tank(near, way * 0.76, 0.66, 0.2);
    // Signs that light up, on the sides of the shops: a hotel and a cup of coffee.
    const [hx, cup] = [way * 0.51, -way * 0.505];
    near.put(8, '#2a2f45', [box(hx, 0.47, 0.074, 0.33), box(hx + way * 0.02, 0.6, 0.06, 0.009), box(cup, 0.49, 0.012, 0.12), circle(cup, 0.55, 0.066, 28)]).lit(sign('HOTEL', hx, 0.488, 0.042, 0.059), 9, '#ff6f7d');
    near.lit([lathe(cup - 0.006, 0.522, [[0.014, 0], [0.026, 0.012], [0.028, 0.036]]), { ring: circle(cup + 0.024, 0.542, 0.014, 16), holes: [circle(cup + 0.024, 0.542, 0.007, 12)] }, box(cup - 0.004, 0.511, 0.07, 0.006), ...[-0.012, 0.004].map((q) => rope(line(6, (t) => [cup + q + 0.004 * Math.sin(t * 6), 0.565 + t * 0.026] as [number, number]), 0.005))], 9, '#6fe0d8');
    // The pavement, and a taxi that waits.
    const road = new Pile(making, 0.12);
    road.put(0, '#c9c1b0', [box(0, 0, 1.86, 0.024)]);
    car(road, way * 0.27, 0.42, way, '#eeb02f', true);
    car(road, -way * 0.24, 0.36, way, '#a8433a');
    const edge = new Pile(making, 0);
    // Planters with a low wall, and on the kerb a hydrant.
    for (const k of [-1, 1]) {
      edge.put(2, '#8f8a82', [box(k * 0.75, 0, 0.3, 0.05)]).put(3, '#b8b0a2', [box(k * 0.75, 0.038, 0.32, 0.016), ...count(4, (n) => box(k * 0.75 + (n - 1.5) * 0.073, 0.008, 0.062, 0.024))]);
      for (const [n, x] of [0.66, 0.75, 0.84].entries()) shrub(edge, k * x, 0.085, n === 1 ? 0.06 : 0.05, '#4f7d56', 0);
      if (mood.weather !== 'snow') edge.put(1.8, k > 0 ? '#e07f6a' : '#e5b53c', count(9, (n) => circle(k * (0.63 + n * 0.03), 0.075 + 0.02 * (n % 3), 0.0085, 8)), { thick: 0.004 });
    }
    const hx2 = way * 0.56;
    edge.put(3, '#b5402f', [lathe(hx2, 0, [[0.026, 0], [0.026, 0.01], [0.018, 0.013], [0.018, 0.07], [0.024, 0.073], [0.022, 0.085], [0.012, 0.1], [0, 0.104]]), box(hx2, 0.044, 0.062, 0.018)]).put(4, '#d9695a', [circle(hx2, 0.053, 0.011, 12), box(hx2, 0.071, 0.05, 0.006)]);
    const x = -way * 0.9;
    edge.put(4, IRON, [box(x, 0, 0.014, 0.32), { ring: box(x, 0.3, 0.062, 0.15), holes: count(3, (n) => circle(x, 0.325 + n * 0.05, 0.017, 14)) }, box(x, 0, 0.034, 0.014)]);
    ['#4fd08a', '#ffc04d', '#ff5a4a'].forEach((c, n) => edge.put(3, c, [circle(x, 0.325 + n * 0.05, 0.02, 14)], n === 0 || mood.dark < 0.3 ? { tone: { top: c, glow: 1.4 } } : { far: 0.1 }));
    // Lines on the road, and a crossing.
    const white = mood.tone(mood.weather === 'snow' ? SNOW : '#efe8d6', 0.05).top;
    const lines: Flat[] = [{ colour: thin(white, 0.72), shapes: [...count(7, (n) => box(-0.36 + n * 0.12, 0.34, 0.062, 0.2)), ...[-1, 1].flatMap((k) => count(6, (n) => box(k * (0.12 + n * 0.16), -0.0, 0.09, 0.012)))].map((ring) => ({ ring })) }, { colour: thin(mood.tone('#4a4e54', 0.05).top, 0.5), shapes: [circle(way * 0.2, 0.15, 0.052, 24, 0.7)].map((ring) => ({ ring })) }, { colour: thin(white, 0.22), shapes: [{ ring: circle(way * 0.2, 0.15, 0.04, 24, 0.7), holes: [circle(way * 0.2, 0.15, 0.03, 24, 0.7)] }] }];
    return {
      layers: [heaven(making, { more: horizon.layer(0).cards.map((c) => ({ ...c, lift: 0.04 })) }), far.layer(-0.47), main.layer(-0.3), road.layer(-0.15, 80, -1), near.layer(0.02), edge.layer(0.52)],
      ground: ground(mood, '#7f8488', '#697078', 0.3, undefined, false, [...pavements(mood, [-0.55, 0.55], [-0.5, 0.5], -0.14, '#bdb6a8'), ...lines, ...pools(mood, [[-0.7, 0.12], [0.7, 0.12]], 0.24)]),
      rows: rows({ back: { z: -0.21 }, air: { on: () => 0.98 } }),
      fire: glow(mood, 0, 0.42, 0.06, 0.34, '#ffc58a'),
    };
  },
};

const HALLS: Style = { ...VILLAGE, walls: ['#d99a5b', '#f0e0bb', '#b9583f', '#e8c27a', '#9fb09a'], tops: ['step', 'bell', 'neck', 'hip', 'step'], timber: 0, shutters: 0.3, pane: 'cross', flowers: 0.35, bricks: 2.2, corners: true };
/** A market stall: posts, a striped awning, and what is for sale. */
export function stall(p: Pile, x: number, wide: number, high: number, colour: string, wares: readonly string[]) {
  const table = high * 0.34;
  p.put(2, '#6b4632', [box(x - wide * 0.46, 0, 0.014, high * 0.8), box(x + wide * 0.46, 0, 0.014, high * 0.8)]);
  p.put(1, '#50392f', [box(x, 0, wide * 0.86, high * 0.72)]);
  p.put(3, '#a8764a', [box(x, 0, wide * 0.96, table)]).put(4, '#c08d5a', count(4, (n) => box(x + (n - 1.5) * wide * 0.235, 0.012, wide * 0.21, table - 0.03)));
  wares.forEach((c, k) => {
    const at = x + (k - 1) * wide * 0.3;
    p.put(5, c, [[-1, 0, 1].map((n) => circle(at + n * wide * 0.075, table + 0.012, wide * 0.046, 12)), [-0.5, 0.5].map((n) => circle(at + n * wide * 0.075, table + 0.034, wide * 0.046, 12)), [circle(at, table + 0.055, wide * 0.046, 12)]].flat());
  });
  awning(p, x, high * 0.74, wide * 1.1, high * 0.26, colour, 6);
  if (p.night) p.lit([circle(x + wide * 0.24, high * 0.62, 0.016, 12)], 5, '#ffdf9a', { part: `lantern${x.toFixed(1)}`, shine: { at: [x + wide * 0.24, high * 0.62], wide: 0.6, much: 0.5, colour: '#ffbe66' } });
}
const market: Place = {
  when: 'a market square: stalls with striped awnings, a town hall, a fair, a crowd',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const hall = new Pile(making, 0.32);
    // The town hall, with a tower and a clock.
    const [x, stone, roof] = [way * 0.12, '#e8bd7a', '#3f7a7c'];
    const frames = (w: { x: number; y: number; h: number }): Outline => ({ ring: arch(w.x, w.y - 0.006, 0.064, w.h + 0.013, 8), holes: [box(w.x - 0.0135, w.y, 0.023, w.h * 0.55), box(w.x + 0.0135, w.y, 0.023, w.h * 0.55), arch(w.x, w.y + w.h * 0.6, 0.05, w.h * 0.4, 8)] });
    const holes = [...count(5, (n) => ({ x: x + (n - 2) * 0.105, y: 0.07, h: 0.13 })), ...count(5, (n) => ({ x: x + (n - 2) * 0.105, y: 0.27, h: 0.1 }))].filter((w) => Math.abs(w.x - x) > 0.05 || w.y > 0.2);
    hall.put(0, GLASS, [box(x, 0, 0.5, 0.4), box(x, 0.4, 0.09, 0.4)]).lit(holes.filter(() => hall.home(0.7)).map((w) => box(w.x, w.y, 0.06, w.h)));
    hall.put(2, stone, [{ ring: box(x, 0, 0.54, 0.42), holes: holes.map((w) => arch(w.x, w.y, 0.05, w.h, 8)) }, { ring: lathe(x, 0.4, [[0.062, 0], [0.062, 0.36]]), holes: [arch(x - 0.026, 0.63, 0.026, 0.08, 6), arch(x + 0.026, 0.63, 0.026, 0.08, 6)] }]);
    hall.lit([box(x, 0.62, 0.09, 0.1)]).put(3, shift(stone, 0.05), [box(x, 0.225, 0.56, 0.014), box(x, 0.41, 0.58, 0.018), box(x, 0.6, 0.142, 0.012), box(x, 0.752, 0.15, 0.014), arch(x, 0, 0.13, 0.2, 10)]).put(4, '#7b3a30', [arch(x, 0, 0.095, 0.175, 10)]);
    hall.put(1, shift(roof, -0.05), [[[x - 0.28, 0.42], [x + 0.28, 0.42], [x + 0.2, 0.56], [x - 0.2, 0.56]]]).put(4, roof, [lathe(x, 0.764, [[0.082, 0], [0.066, 0.03], [0.05, 0.075], [0.022, 0.1], [0.022, 0.13], [0.03, 0.136], [0, 0.23]])]);
    clock(hall, x, 0.52, 0.044);
    // Stone frames, corners of dressed stone, steps, and the flags of the town.
    hall.put(3, '#f3e6cb', [...holes.map(frames), ...[-1, 1].flatMap((k) => count(13, (n) => box(x + k * (0.262 - (n % 2) * 0.004), n * 0.031 + 0.003, n % 2 ? 0.022 : 0.014, 0.024)))]).put(6, '#cfc3ab', [box(x, 0, 0.24, 0.016), box(x, 0.014, 0.2, 0.015)]).put(5, '#cf9f45', [circle(x + 0.03, 0.085, 0.006, 8), box(x, 0.0, 0.003, 0.17)]);
    hall.put(5, roof, tiles(x, 0.418, 0.58, 0.41, 0.145, 0.028).map((r) => r), { thick: 0.004 });
    for (const [n, k] of [-1, 1].entries()) hall.put(6, IRON, [beam([x + k * 0.075, 0.2], [x + k * 0.13, 0.285], 0.005)]).put(6, n ? '#b8392f' : '#2f6f74', [[[x + k * 0.128, 0.283], [x + k * 0.1, 0.24], [x + k * 0.1, 0.175], [x + k * 0.114, 0.19], [x + k * 0.128, 0.175]]], { part: `town${n}`, move: { how: 'rock', far: 0.05, takes: 3 + n * 0.4, about: [x + k * 0.128, 0.28] } });
    street(hall, HALLS, -0.9, x - 0.29, { floors: [3, 3], floor: 0.16, wide: [0.17, 0.23] });
    street(hall, HALLS, x + 0.29, 0.9, { floors: [3, 3], floor: 0.16, wide: [0.17, 0.23] });
    const near = new Pile(making, 0.14);
    for (const k of [-1, 1]) street(near, HALLS, k > 0 ? 0.6 : -0.92, k > 0 ? 0.92 : -0.6, { floors: [2, 3], floor: 0.2, wide: [0.28, 0.34], shop: false });
    bunting(near, [-0.6, 0.62], [0.6, 0.62], 0.075, ['#b9402f', CREAM, '#2f6f74']);
    // The fountain in the middle, with pigeons round it, and more stalls behind.
    const square = new Pile(making, 0.16);
    fountain(square, -way * 0.17, 0.25, '#6f8f88');
    pigeons(square, [[-way * 0.37, 0, 1], [way * 0.04, 0, -1], [way * 0.1, 0, 1]], 0.05, '#5f6873');
    barrow(square, way * 0.3, 0.17, -way, '#3f6b62', ['#5f8a4a', '#e07f8f', '#f0d060']);
    const stalls = new Pile(making, 0.05);
    const colours = d() < 0.5 ? ['#b8392f', '#2f6f74', '#cf8a2a'] : ['#2f6f74', '#b8392f', '#5e7d3c'];
    const wares = pick(d, [['#c8402f', '#e08a2c', '#7f9b3a'], ['#e5b53c', '#c8402f', '#6f8f45'], ['#7a3f63', '#d9762f', '#e5b53c']]);
    stall(stalls, -0.68, 0.34, 0.42, colours[0], wares);
    stall(stalls, 0.68, 0.34, 0.42, colours[1], wares);
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) {
      edge.put(2, '#8f6242', [box(k * 0.8, 0, 0.17, 0.08)]).put(3, '#b98656', count(3, (n) => box(k * 0.8, 0.006 + n * 0.026, 0.18, 0.019)));
      edge.put(1, k === way ? '#c8402f' : '#e0962f', count(5, (n) => circle(k * 0.8 + (n - 2) * 0.034, 0.088 + (n % 2) * 0.014, 0.022, 14)));
    }
    edge.put(3, '#a57a4c', [lathe(way * 0.62, 0, [[0.045, 0], [0.058, 0.05], [0.05, 0.075]])]).put(4, '#c39a62', count(3, (n) => box(way * 0.62, 0.012 + n * 0.02, 0.108 + n * 0.004 - (n === 2 ? 0.008 : 0), 0.008)));
    // Cabbages in the basket, a sack of flour, and the cat that waits for fish.
    for (const [q, r] of [[-0.024, 0.026], [0.024, 0.026], [0, 0.03]]) edge.put(1.5, '#7f9b4a', [bush(d, way * 0.62 + q, 0.083 + (q ? 0 : 0.012), r, 7)]).put(1.8, '#a5bd6a', [bush(d, way * 0.62 + q, 0.086 + (q ? 0 : 0.012), r * 0.55, 6)], { thick: 0.004 });
    edge.put(3, '#dcc79a', [([[-0.05, 0], [0.052, 0], [0.058, 0.05], [0.04, 0.098], [0.018, 0.108], [0.034, 0.13], [-0.034, 0.132], [-0.016, 0.108], [-0.042, 0.096], [-0.056, 0.05]] as Spot[]).map(([a, b]) => [-way * 0.63 + a, b] as const)]).put(4, '#a8322d', [box(-way * 0.63, 0.105, 0.036, 0.007)]).put(4, '#c4ab78', [rope([[-way * 0.63 - 0.02, 0.09], [-way * 0.63 - 0.026, 0.05]], 0.004), rope([[-way * 0.63 + 0.012, 0.092], [-way * 0.63 + 0.02, 0.04]], 0.004)]);
    cat(edge, -way * 0.54, 0, 0.1, way, '#b8703a', 5);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3 }), hall.layer(-0.44, 82), near.layer(-0.27), square.layer(-0.16, 80, -1), stalls.layer(0.06), edge.layer(0.53)],
      ground: ground(mood, '#c2aa84', '#a8977c', 0.4, 'stones', false, [{ colour: thin(mood.tone(mood.weather === 'snow' ? SNOW : '#e2d2ac', 0.05).top, 0.5), shapes: [0.94, 0.7, 0.4].map((k) => ({ ring: circle(-way * 0.04, 0.16, 0.6 * k, 44, 0.72), holes: [circle(-way * 0.04, 0.16, 0.6 * k - 0.05, 44, 0.72)] })) }, ...pools(mood, [[-0.66, 0.2], [0.66, 0.2]], 0.24)]),
      rows: rows({ back: { z: -0.19, taken: [[-0.4, 0.4]] }, middle: { z: -0.06, taken: [[-0.86, -0.5], [0.5, 0.86]] } }),
      fire: glow(mood, 0, 0.42, 0.08, 0.42),
    };
  },
};

/** A round tower of a castle: battlements or a pointed roof, slits of windows, and a flag now and then. */
function keep(p: Pile, x: number, y: number, wide: number, high: number, stone: string, roof = '', flags = '') {
  const { d } = p;
  const w = wide / 2;
  const slits = count(Math.max(1, Math.round(high / 0.2)), (n) => arch(x + (n % 2 ? 0.16 : -0.16) * wide, y + high * 0.3 + n * 0.15, wide * 0.15, wide * 0.36, 6)).filter((s) => s[0][1] < y + high * 0.74);
  const middle = (s: Ring): Spot => [(s[0][0] + s[1][0]) / 2, s[0][1]];
  p.put(0, GLASS, [box(x, y, wide * 0.9, high * 0.95)]).lit(slits.filter(() => p.home(0.75)).map((s) => box(...(middle(s) as [number, number]), wide * 0.2, wide * 0.42)));
  p.put(2, stone, [{ ring: box(x, y, wide, high * 0.88), holes: slits }]);
  // The shadow on its far side makes it round, and stones show here and there.
  p.put(2.6, shift(stone, -0.05), [box(x + w * 0.74, y, w * 0.52, high * 0.86)]).put(3, shift(stone, 0.06), slits.map((s) => box(middle(s)[0], middle(s)[1] - 0.009, wide * 0.24, 0.009)));
  if (p.far < 0.35) p.put(3, shift(stone, -0.08), count(Math.round(high * 26), () => [x + between(d, -0.38, 0.38) * wide, y + Math.floor(between(d, 1, (high * 0.78) / 0.021)) * 0.021] as const).filter(([a, b]) => slits.every((s) => Math.abs(a - middle(s)[0]) > wide * 0.24 || b < middle(s)[1] - 0.03 || b > middle(s)[1] + wide * 0.42)).map(([a, b]) => box(a, b, between(d, 0.02, 0.034), 0.012)), { thick: 0.003 });
  const [cx, cy, out] = [x, y + high * 0.84, w * 1.2];
  p.put(3, shift(stone, 0.045), [[...battlement(cx - out, cx + out, cy + high * 0.09, wide / 7, cy)], ...count(5, (n) => lathe(cx + (n - 2) * out * 0.44, cy - 0.022, [[0.0, 0], [out * 0.13, 0.024]]))]);
  if (roof) {
    const [ry, rh] = [cy + high * 0.09 + (wide / 7) * 0.6, wide * between(d, 1.35, 1.7)];
    const half = (t: number) => w * (t < 0.46 ? mix(1.02, 0.42, t / 0.46) : mix(0.42, 0, (t - 0.46) / 0.54));
    p.put(1, p.open(roof, 0.6), [[[x - w * 1.02, ry - 0.03], [x + w * 1.02, ry - 0.03], [x + w * 0.42, ry + rh * 0.46], [x, ry + rh], [x - w * 0.42, ry + rh * 0.46]]]);
    if (p.mood.weather !== 'snow') p.put(1.6, shift(roof, 0.05), count(5, (n) => { const t = 0.14 + n * 0.15; return line(12, (u) => { const r = half(t) * 0.94; return [x + (2 * u - 1) * r, ry + rh * t - Math.abs(Math.sin(u * Math.PI * 4)) * rh * 0.022] as [number, number]; }).concat([[x + half(t) * 0.93, ry + rh * (t + 0.022)], [x - half(t) * 0.93, ry + rh * (t + 0.022)]]); }), { thick: 0.003 });
    if (flags) pennant(p, x, ry + rh, flags);
    else p.put(4, '#d3a13a', [lathe(x, ry + rh - 0.012, [[0.004, 0], [0.009, 0.012], [0.003, 0.022], [0, 0.04]])]);
  } else if (flags) pennant(p, x, y + high * 0.93, flags);
}
function pennant(p: Pile, x: number, y: number, colour: string, size = 1) {
  p.put(4, IRON, [box(x, y - 0.012, 0.006, 0.105 * size)]);
  p.put(4, colour, [flag(x, y + 0.088 * size, 0.085 * size, 0.05 * size)], { part: `flag${x.toFixed(2)}`, move: { how: 'rock', far: 0.09, takes: 2.6 + (Math.abs(x) % 1), about: [x, y + 0.06], after: x * 7 } });
}
/** A round tent for a tournament, in stripes. */
function pavilion(p: Pile, x: number, wide: number, high: number, colour: string, pale: string) {
  const [w, eaves] = [wide / 2, high * 0.52];
  const n = 8;
  const strip = (k: number): Ring => { const [a, b] = [(k / n) * 2 - 1, ((k + 1) / n) * 2 - 1]; return [[x + a * w * 1.04, 0], [x + b * w * 1.04, 0], [x + b * w * 0.94, eaves], [x + a * w * 0.94, eaves]]; };
  const slope = (k: number): Ring => { const [a, b] = [(k / n) * 2 - 1, ((k + 1) / n) * 2 - 1]; const at = (u: number, t: number): Spot => [x + u * w * mix(1.12, 0.02, t ** 0.8), eaves + (high - eaves) * t]; return [...line(5, (t) => [...at(b, t)] as [number, number]), ...line(5, (t) => [...at(a, 1 - t)] as [number, number])]; };
  p.put(2, pale, [box(x, 0, wide * 1.02, eaves)]).put(3, colour, count(n, strip).filter((_, k) => k % 2 === 0));
  p.put(4, '#3a2c30', [[[x - w * 0.3, 0], [x + w * 0.2, 0], [x + w * 0.02, eaves * 0.94], [x - w * 0.06, eaves * 0.94]]]);
  if (p.night) p.lit([[[x - w * 0.24, 0], [x + w * 0.14, 0], [x + w * 0.0, eaves * 0.8], [x - w * 0.05, eaves * 0.8]]], 4.4, '#ffb35c');
  p.put(5, pale, [[[x - w * 1.12, eaves], [x + w * 1.12, eaves], [x, high]]]).put(6, colour, count(n, slope).filter((_, k) => k % 2 === 1));
  p.put(7, '#d3a13a', count(n, (k) => { const [a, b] = [(k / n) * 2 - 1, ((k + 1) / n) * 2 - 1].map((u) => x + u * w * 1.12); return [[a, eaves + 0.006], ...line(5, (t) => [mix(a, b, t), eaves - w * 0.16 * Math.sin(t * Math.PI)] as [number, number]).slice(1, -1), [b, eaves + 0.006]] as Spot[]; }));
  pennant(p, x, high - 0.01, colour, 0.8);
}
const castle: Place = {
  when: 'outside, at the foot of a castle: towers, a gate, knights, kings',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const stone = pick(d, ['#b8a98e', '#aaa69e', '#c4a684']);
    const [roof, banner] = pick(d, [['#3d5f7c', '#b8392f'], ['#8d3f35', '#d9a233'], ['#4a4f6e', '#2f7a78']]);
    const rock = (x: number) => 0.2 + 0.13 * Math.exp(-((x - way * 0.1) ** 2) * 9);
    const far = new Pile(making, 0.44);
    far.put(6, '#6f8a5c', [land(HALF, (x) => rock(x) - 0.12 + 0.02 * Math.sin(x * 23) * Math.sin(x * 9))]);
    const cx = way * 0.1;
    keep(far, cx, 0.18, 0.2, 0.62, stone, roof, banner);
    keep(far, cx - 0.19, 0.14, 0.13, 0.5, stone, roof);
    keep(far, cx + 0.2, 0.14, 0.14, 0.42, stone, roof, banner);
    keep(far, cx - 0.36, 0.1, 0.12, 0.34, stone, roof);
    keep(far, cx + 0.38, 0.1, 0.11, 0.38, stone, roof);
    // The great hall between them, with tall windows.
    const tall = [-0.1, -0.03, 0.04, 0.11].map((k) => ogive(cx + k * 1.15, 0.4, 0.03, 0.1));
    far.put(1, shift(stone, -0.05), [battlement(cx - 0.4, cx + 0.42, 0.36, 0.022, 0.1)]).put(0.5, roof, [[[cx - 0.34, 0.37], [cx + 0.36, 0.37], [cx + 0.3, 0.46], [cx - 0.28, 0.46]]]).lit(tall.filter(() => far.home(0.9)), 3).put(5, '#4f6f4a', count(9, (n) => bush(d, cx - 0.5 + n * 0.13, rock(cx - 0.5 + n * 0.13) - 0.11, between(d, 0.035, 0.06), 7)));
    const wall = new Pile(making, 0.2);
    // The gate between two towers, with a portcullis half up.
    const gate = arch(0, 0, 0.2, 0.3, 14);
    wall.put(0, '#241f2a', [box(0, 0, 0.24, 0.32)]).put(1, IRON, [...count(6, (n) => box(-0.083 + n * 0.033, 0.13, 0.009, 0.2)), ...count(3, (n) => box(0, 0.16 + n * 0.045, 0.2, 0.008)), ...count(6, (n) => lathe(-0.083 + n * 0.033, 0.112, [[0, 0], [0.009, 0.02]]))].map((r) => r));
    if (mood.dark > 0.3) wall.put(0, '#ff9d45', [box(0, 0, 0.19, 0.12)], { tone: { top: '#5a2f28', low: '#ffb35c', high: 0.14, glow: 1 }, part: 'inside' });
    wall.put(2, stone, [{ ring: battlement(-0.18, 0.18, 0.44, 0.032), holes: [gate] }]);
    for (const k of [-1, 1]) {
      const [a, b] = [k > 0 ? 0.24 : -0.92, k > 0 ? 0.92 : -0.24];
      wall.put(2, shift(stone, -0.035), [battlement(a, b, 0.3, 0.034)]).put(3, shift(stone, 0.045), [box((a + b) / 2, 0.262, b - a, 0.012), ...count(12, (n) => lathe(mix(a, b, (n + 0.5) / 12), 0.244, [[0.006, 0], [0.011, 0.019]]))]);
      wall.put(3, shift(stone, -0.085), count(34, () => box(between(d, a + 0.03, b - 0.03), 0.02 + Math.floor(between(d, 0, 10)) * 0.021, between(d, 0.028, 0.045), 0.012)), { thick: 0.003 });
      // Banners on the wall, and ivy that climbs it.
      const x = k * 0.46;
      wall.put(4, banner, [[[x - 0.036, 0.235], [x + 0.036, 0.235], [x + 0.036, 0.09], [x, 0.065], [x - 0.036, 0.09]]], { part: `banner${k}`, move: { how: 'rock', far: 0.02, takes: 4 + k * 0.5, about: [x, 0.235] } }).put(5, CREAM, [star(x, 0.165, 0.022, 4, 0.36), box(x, 0.217, 0.072, 0.006), box(x, 0.105, 0.072, 0.005)], { part: `banner${k}`, move: { how: 'rock', far: 0.02, takes: 4 + k * 0.5, about: [x, 0.235] }, thick: 0.004 }).put(5, '#7a5436', [box(x, 0.232, 0.094, 0.009)]);
      wall.put(5, '#5f7f46', count(26, (n) => { const t = n / 26; return circle(k * (0.62 + 0.09 * Math.sin(t * 9) * (1 - t) + between(d, -0.03, 0.03)), 0.01 + t * 0.24, 0.018 * (1.1 - 0.6 * t), 7); }));
    }
    wall.put(3, shift(stone, 0.06), [{ ring: arch(0, 0, 0.246, 0.33, 14), holes: [gate] }]).put(4, banner, [lathe(0, 0.335, [[0, 0], [0.03, 0.022], [0.03, 0.08]])]).put(5, CREAM, [star(0, 0.38, 0.017, 4, 0.4)]);
    if (wall.night) for (const k of [-1, 1]) wall.put(5, '#54331f', [box(k * 0.142, 0.15, 0.012, 0.05)]).lit([lathe(k * 0.142, 0.198, [[0.008, 0], [0.014, 0.012], [0.006, 0.034], [0, 0.05]])], 6, '#ffb14a', { part: `torch${k}`, tone: { top: '#ffb14a', glow: 1.5 }, move: { how: 'rock', far: 0.08, takes: 1.1, about: [k * 0.142, 0.2] }, shine: { at: [k * 0.142, 0.22], wide: 0.6, much: 0.55, colour: '#ff9f45' } });
    const towers = new Pile(making, 0.14);
    keep(towers, -0.235, 0, 0.17, 0.56, stone, roof, banner);
    keep(towers, 0.235, 0, 0.17, 0.56, stone, roof, banner);
    keep(towers, way * 0.83, 0, 0.19, 0.48, stone);
    // The moat with its bridge: chains, planks and two posts.
    const bank = new Pile(making, 0.1);
    for (const k of [-1, 1]) {
      bank.put(3, '#7a9450', [[[k * 0.2, 0], [k * 0.93, 0], ...line(16, (t) => [k * mix(0.93, 0.2, t), 0.026 + 0.012 * Math.sin(t * 21)] as [number, number])]]).put(2, '#5f8046', count(11, (n) => { const x = k * (0.27 + n * 0.06 + between(d, -0.02, 0.02)); return [[x - 0.006, 0], [x + 0.006, 0], [x + between(d, -0.015, 0.015), between(d, 0.055, 0.1)]] as Spot[]; }));
      bank.put(4, '#6b4632', [box(k * 0.15, 0, 0.024, 0.1), circle(k * 0.15, 0.105, 0.016, 12)]).put(2, IRON, [rope(sag([k * 0.15, 0.095], [k * 0.112, 0.3], 0.02), 0.006)]);
    }
    const near = new Pile(making, 0.05);
    tree(near, -way * 0.8, 0, 0.6, '#5f8145', 3);
    tree(near, -way * 0.6, 0, 0.34, '#7b9650', 3);
    pavilion(near, way * 0.75, 0.25, 0.34, banner, '#f1e3c4');
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) {
      shrub(edge, k * 0.85, 0.02, 0.1, '#54763f', 1);
      shrub(edge, k * 0.7, 0.01, 0.06, '#54763f', 1);
      edge.put(3, '#9a9388', [bush(d, k * 0.77, 0, 0.055, 5, 0.8)]).put(4, '#b8b0a2', [bush(d, k * 0.765, 0.008, 0.035, 5, 0.7)]);
      if (mood.weather !== 'snow') edge.put(3.5, k > 0 ? '#e5b53c' : '#e8dcc6', count(7, (n) => circle(k * (0.58 + n * 0.018), 0.03 + 0.02 * Math.abs(Math.sin(n * 2.2)), 0.009, 8))).put(2.5, '#6b9150', count(10, (n) => leaf(k * (0.57 + n * 0.014), 0, between(d, 0.03, 0.055), between(d, 1.1, 2))));
    }
    const wet = mood.tone('#3d6f8e', 0.16).top;
    const plank = mood.tone('#8a6244', 0.12).top;
    const moat: Flat[] = mood.weather === 'snow' ? [] : [
      { colour: wet, shapes: [{ ring: [[-1, -0.24], [1, -0.24], [1, -0.12], [-1, -0.12]] }] },
      { colour: thin(mood.low, 0.3), shapes: count(12, (n) => ({ ring: box(-0.85 + n * 0.155, -0.22 + (n % 3) * 0.03, 0.09, 0.007) })) },
      { colour: plank, shapes: [{ ring: [[-0.12, -0.32], [0.12, -0.32], [0.14, -0.08], [-0.14, -0.08]] }] },
      { colour: thin('#2f2830', 0.35), shapes: count(7, (n) => ({ ring: box(0, -0.3 + n * 0.033, 0.27, 0.005) })) },
    ];
    return {
      layers: [heaven(making, { more: [{ ...range(making, 0.36, 0.7, '#62748a', 1.9), lift: 0.045 }] }), far.layer(-0.47), wall.layer(-0.32, 81), towers.layer(-0.28, 80), bank.layer(-0.11, 80, -1), near.layer(0.04), edge.layer(0.52)],
      ground: ground(mood, '#8d9c58', '#8a9360', 0.4, 'path', false, moat),
      rows: rows({ back: { z: -0.17 } }),
      fire: glow(mood, 0, 0.3, -0.1, 0.36),
    };
  },
};

/** Barrels and crates, at the front edge. */
function cargo(p: Pile, x: number, way: number) {
  const barrel = (cx: number, r: number): Ring => lathe(cx, 0, [[r * 0.8, 0], [r, r * 1.1], [r * 0.8, r * 2.3]]);
  p.put(3, '#9a6a42', [barrel(x, 0.045), barrel(x + way * 0.1, 0.04)]).put(4, IRON, [[x, 0.045], [x + way * 0.1, 0.04]].flatMap(([cx, r]) => [box(cx, r * 0.45, r * 1.94, 0.007), box(cx, r * 1.7, r * 1.94, 0.007)]));
  const [cx, w] = [x - way * 0.115, 0.115];
  p.put(2, '#7d5638', [box(cx, 0, w, w)]).put(3, '#bd8e5c', [box(cx, 0.004, w, 0.02), box(cx, w - 0.022, w, 0.02), box(cx - w / 2 + 0.011, 0, 0.02, w), box(cx + w / 2 - 0.011, 0, 0.02, w), beam([cx - w * 0.42, 0.01], [cx + w * 0.42, w - 0.01], 0.017)]);
}
/** A sailing ship, side on: hull, masts, sails and pennants. */
function ship(p: Pile, x: number, y: number, long: number, colour: string, way: number) {
  const part = 'ships';
  const at = (u: number, v: number): Spot => [x + way * u * long, y + v * long];
  const shape = (...all: Spot[]): Ring => all.map(([u, v]) => at(u, v));
  const more = { part, move: { how: 'rock', far: 0.013, takes: 6, about: [0, y] } satisfies Motion as Motion };
  const masts: [number, number][] = [[-0.27, 0.82], [0.03, 1], [0.31, 0.78]];
  p.put(4, colour, [shape([-0.42, 0], [0.36, 0], [0.47, 0.1], [0.55, 0.2], [0.34, 0.155], [-0.24, 0.145], [-0.27, 0.22], [-0.5, 0.235], [-0.47, 0.1])], more);
  p.put(5, CREAM, [shape([-0.475, 0.105], [0.475, 0.105], [0.497, 0.132], [-0.478, 0.132])], more);
  p.lit(count(3, (n) => box(...at(-0.43 + n * 0.065, 0.165), long * 0.035, long * 0.035)), 5, LAMP, more);
  p.put(1, '#5a4032', [...masts.map(([u, v]) => beam(at(u, 0.1), at(u, v), 0.012)), beam(at(0.45, 0.17), at(0.78, 0.33), 0.01), beam(at(0.31, 0.74), at(0.78, 0.33), 0.0035), beam(at(-0.27, 0.78), at(-0.49, 0.23), 0.0035)], more);
  // Two sails to a mast, full of wind, and a jib.
  const sails = masts.flatMap(([u, v]) => [[0.25, 0.6, 0.15, 0.125], [0.63, 0.92, 0.115, 0.085]].map(([a, b, low, top]) => shape([u - low, v * a], ...line(6, (t) => [mix(u - low, u + low, t), v * a + 0.035 * Math.sin(t * Math.PI)] as [number, number]).slice(1, -1), [u + low, v * a], [u + low * 1.12, v * mix(a, b, 0.45)], [u + top, v * b], [u - top, v * b], [u - low * 0.8, v * mix(a, b, 0.5)])));
  p.put(2, '#f3e6c8', [...sails, shape([0.36, 0.62], [0.72, 0.31], [0.46, 0.27])], more);
  p.put(3, '#5a4032', masts.flatMap(([u, v]) => [[0.61, 0.135], [0.925, 0.095]].map(([b, r]) => beam(at(u - r, v * b), at(u + r, v * b), 0.008))), more);
  p.put(3, '#b8392f', masts.map(([u, v]) => flag(at(u, 0)[0], y + (v + 0.045) * long, 0.06, 0.028, -way)), more);
}
const STORES: Style = { walls: ['#a2482f', '#c07a40', '#6d3f3a', '#44696c', '#8a5a3c'], roofs: ['#474a58', '#6b3a32'], trim: '#ead9b5', doors: ['#2f5a62', '#5b3a2b', '#7a2f2c'], tops: ['gable', 'step', 'neck', 'gable', 'bell'], pane: 'round', shutters: 0.5, bricks: 3.5, corners: true };
const harbour: Place = {
  when: 'a harbour or port: a quay, sailing ships, warehouses, sailors, setting out or coming home',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const far = new Pile(making, 0.36);
    // Warehouses on either side, and between them the open sea with a lighthouse.
    for (const k of [-1, 1]) {
      const [a, b] = [k > 0 ? 0.4 : -0.92, k > 0 ? 0.92 : -0.4];
      street(far, STORES, a, b, { floors: [2, 3], floor: 0.17, wide: [0.18, 0.26], y: () => 0.05, shop: false, chimney: false });
      blocks(far, a, b, 0.07, '#a99c88', 5);
      // A beam with a hook under the gables, to get the bales up.
      far.put(8, '#54331f', [box(k * 0.62 + 0.02, 0.44, 0.07, 0.012), box(k * 0.62 + 0.05, 0.3, 0.004, 0.14)]).put(8.5, '#c3a06a', [box(k * 0.62 + 0.05, 0.25, 0.045, 0.052)]).put(8.8, '#7a5436', [box(k * 0.62 + 0.05, 0.25, 0.006, 0.052), box(k * 0.62 + 0.05, 0.273, 0.046, 0.005)], { thick: 0.003 });
    }
    const lx = way * 0.2;
    far.put(1, '#6f7f7a', [bush(d, lx, 0.03, 0.12, 7, 0.55)], { far: 0.6 }).put(2, '#f3e6cc', [lathe(lx, 0.06, [[0.036, 0], [0.022, 0.3]])], { far: 0.42 }).put(3, '#b8392f', [box(lx, 0.14, 0.063, 0.05), box(lx, 0.24, 0.055, 0.05), lathe(lx, 0.405, [[0.032, 0], [0, 0.045]]), box(lx, 0.355, 0.06, 0.01)], { far: 0.42 });
    far.lit([box(lx, 0.365, 0.034, 0.04)], 2, '#ffe6a8', { part: 'beacon', shine: { at: [lx, 0.385], wide: 0.7, much: 0.7, colour: '#ffdf9a' } });
    // Sails on the horizon.
    for (const [x, r] of [[-way * 0.06, 0.07], [way * 0.33, 0.05]]) far.put(1.5, '#efe2c8', [[[x - r * 0.6, 0.1], [x + r * 0.05, 0.1 + r * 1.3], [x + r * 0.05, 0.1]], [[x + r * 0.12, 0.1], [x + r * 0.12, 0.1 + r], [x + r * 0.6, 0.1]]], { far: 0.62 }).put(1.6, '#5a4a4a', [[[x - r * 0.7, 0.097], [x + r * 0.75, 0.097], [x + r * 0.5, 0.078], [x - r * 0.55, 0.078]]], { far: 0.62 });
    const fleet = new Pile(making, 0.16);
    ship(fleet, -way * 0.36, 0.045, 0.7, '#2f4a5c', way);
    sloop(fleet, way * 0.56, 0.05, 0.3, -way);
    const quay = new Pile(making, 0.05);
    blocks(quay, -0.93, 0.93, 0.05, '#b3a68f');
    for (const x of [-0.6, 0.24, 0.7]) quay.put(4, IRON, [lathe(x * way, 0.04, [[0.018, 0], [0.013, 0.03], [0.024, 0.036], [0.018, 0.052]])]);
    quay.put(5, '#cdb285', [rope(sag([way * 0.24, 0.07], [way * 0.7, 0.07], 0.022), 0.007)]);
    // The crane, with a load that swings.
    const crane = new Pile(making, 0.04);
    const [cx, tip] = [way * 0.84, way * 0.5];
    crane.put(2, '#6e4a33', [box(cx, 0, 0.035, 0.44), beam([cx, 0.1], [cx - way * 0.16, 0], 0.022), beam([cx + way * 0.05, 0], [cx, 0.16], 0.022), beam([cx + way * 0.05, 0.38], [tip, 0.64], 0.026), beam([cx, 0.24], [mix(cx, tip, 0.55), 0.52], 0.018)]);
    crane.put(3, IRON, [circle(cx, 0.22, 0.045, 20), beam([cx, 0.22], [tip, 0.64], 0.004)]).put(4, '#c79b62', [circle(cx, 0.22, 0.03, 20)]);
    const swing = { part: 'load', move: { how: 'rock', far: 0.05, takes: 4.4, about: [tip, 0.64] } satisfies Motion as Motion };
    crane.put(4, IRON, [box(tip, 0.42, 0.004, 0.22), beam([tip, 0.47], [tip - 0.045, 0.42], 0.004), beam([tip, 0.47], [tip + 0.045, 0.42], 0.004)], swing).put(5, '#b98652', [box(tip, 0.33, 0.11, 0.09)], swing).put(6, '#8a5f3b', [box(tip - 0.03, 0.33, 0.008, 0.09), box(tip + 0.03, 0.33, 0.008, 0.09)], swing);
    lamps(crane, [-way * 0.8], 0.48);
    const edge = new Pile(making, 0);
    cargo(edge, way * 0.8, -way);
    // A coil of rope, an anchor that leans on a barrel, a basket of herring and somebody who likes that.
    const ax = -way * 0.8;
    edge.put(5, '#cdb285', count(4, (n) => ({ ring: circle(-way * 0.6, 0.02 + n * 0.015, 0.068 - n * 0.004, 24, 0.27), holes: [circle(-way * 0.6, 0.027 + n * 0.015, 0.05 - n * 0.004, 20, 0.2)] })));
    edge.put(2, '#8f6242', [lathe(ax, 0, [[0.048, 0], [0.06, 0.065], [0.048, 0.135]])]).put(3, IRON, [box(ax, 0.026, 0.113, 0.008), box(ax, 0.1, 0.113, 0.008)]).put(2.5, '#a8764a', [-0.03, 0, 0.03].map((q) => box(ax + q, 0.002, 0.016, 0.13)));
    const tilt = (u: number, v: number): Spot => [ax - way * 0.045 + way * (u * 0.96 + v * 0.27), 0.012 + v * 0.96 - u * 0.27];
    edge.put(4, '#4a5560', [rope([tilt(0, 0), tilt(0, 0.17)], 0.015), rope([tilt(-0.042, 0.145), tilt(0.042, 0.145)], 0.012), rope(line(12, (t) => [...tilt(-0.066 + t * 0.132, 0.05 - 0.05 * Math.sin(t * Math.PI))] as [number, number]), 0.014), [tilt(-0.082, 0.045), tilt(-0.048, 0.05), tilt(-0.07, 0.08)], [tilt(0.082, 0.045), tilt(0.048, 0.05), tilt(0.07, 0.08)], { ring: circle(...(tilt(0, 0.185) as [number, number]), 0.017, 14), holes: [circle(...(tilt(0, 0.185) as [number, number]), 0.009, 12)] }]);
    const fx = way * 0.54;
    edge.put(2, '#9fb0ba', count(5, (n) => { const [x, y] = [fx + (n - 2) * 0.016, 0.052 + (n % 2) * 0.007]; return [[x - 0.004, y - 0.012], [x + 0.006, y - 0.01], [x + 0.008, y + 0.018], [x + 0.016, y + 0.034], [x + 0.003, y + 0.03], [x - 0.008, y + 0.036], [x - 0.003, y + 0.018]] as Spot[]; })).put(3, '#b98a52', [lathe(fx, 0, [[0.042, 0], [0.056, 0.05]])]).put(4, '#8f6838', [box(fx, 0.044, 0.118, 0.01), ...count(5, (n) => box(fx + (n - 2) * 0.018, 0.004, 0.006, 0.042))]);
    cat(edge, way * 0.65, 0, 0.1, -way, '#8f8a82', 6);
    birds(crane, -way * 0.3, 0.68, 3, 0.03, '#f4efe2');
    return {
      layers: [heaven(making, { more: [range(making, 0.2, 0.42, '#5f7f86')] }), far.layer(-0.47), water(making, -0.37, 0.075, '#3f7f93', 0.3, 0), fleet.layer(-0.3), water(making, -0.23, 0.075, '#4688a0', 0.16, 1.4), quay.layer(-0.09, 80, -1), crane.layer(0.03), edge.layer(0.53)],
      ground: ground(mood, '#b19f83', '#3f7f93', 0.3, 'stones', true, [{ colour: thin(mood.tone('#d9ccb2', 0.05).top, 0.6), shapes: count(15, (n) => ({ ring: box(-0.9 + n * 0.128, -0.045, 0.12, 0.05) })) }, { colour: thin(mood.tone('#6b5a4a', 0.05).top, 0.32), shapes: [0.0, 0.07].map((z) => ({ ring: box(0, 0.06 + z, 2, 0.008) })) }, ...pools(mood, [[-way * 0.8, 0.06]], 0.3)]),
      rows: rows({ back: { z: -0.165, on: () => 0.02 }, middle: { z: -0.02 }, air: { on: () => 0.8 } }),
      fire: glow(mood, 0, 0.42, 0.08, 0.5),
    };
  },
};

/** A steam engine with its carriages, side on: from `x` it goes `way`. */
function train(p: Pile, x: number, y: number, high: number, way: number, colour: string) {
  const at = (u: number, v: number): Spot => [x + way * u * high, y + v * high];
  const shape = (...all: Spot[]): Ring => all.map(([u, v]) => at(u, v));
  const slab = (u: number, v: number, w: number, h: number) => shape([u, v], [u + w, v], [u + w, v + h], [u, v + h]);
  const wheel = (u: number, r: number): Outline => ({ ring: circle(...at(u, r), r * high, 24), holes: count(6, (n) => { const a = (n * Math.PI) / 3; return [0.35, 0.8].flatMap((k, i) => (i ? [0.75, 0.25] : [0.25, 0.75]).map((q) => { const [px, py] = at(u, r); return [px + Math.cos(a + q) * r * k * high, py + Math.sin(a + q) * r * k * high] as Spot; })); }) });
  p.put(2, colour, [slab(-0.52, 0.3, 0.5, 0.74), shape([-0.1, 0.36], [0.98, 0.36], [1.02, 0.42], [1.02, 0.76], [0.98, 0.82], [-0.1, 0.82]), slab(-1.05, 0.28, 0.48, 0.4)]);
  p.put(3, IRON, [shape([-0.58, 1.02], [0.04, 1.02], [0.0, 1.08], [-0.52, 1.1]), shape([0.76, 0.8], [0.9, 0.8], [0.88, 1.02], [0.94, 1.1], [0.72, 1.1], [0.78, 1.02]), slab(-1.05, 0.22, 2.15, 0.09), shape([1.08, 0.08], [1.24, 0.06], [1.08, 0.34]), circle(...at(1.03, 0.6), 0.09 * high, 16)]);
  p.put(3, '#d8a545', [shape([0.28, 0.81], [0.46, 0.81], [0.43, 0.92], [0.37, 0.95], [0.31, 0.92]), slab(0.18, 0.36, 0.03, 0.46), slab(0.58, 0.36, 0.03, 0.46), slab(-0.52, 0.42, 0.5, 0.025)]);
  p.put(5, '#b43b30', [wheel(0.02, 0.23), wheel(0.42, 0.23), wheel(0.8, 0.14), wheel(-0.4, 0.14), wheel(-0.72, 0.14), wheel(-0.95, 0.14)]).put(6, '#d9d2c4', [slab(-0.02, 0.2, 0.48, 0.035)]);
  p.lit([slab(-0.42, 0.62, 0.17, 0.24), slab(-0.2, 0.62, 0.12, 0.24)], 4).lit([circle(...at(1.08, 0.88), 0.055 * high, 14)], 5, '#ffe3a6', { part: 'headlight', ...(p.night && { shine: { at: [...at(1.12, 0.88)] as [number, number], wide: 0.7, much: 0.6, colour: '#ffd890' } }) });
  p.chimneys.push([...at(0.83, 1.08)]);
  for (const [n, u] of [-2.72, -4.32].entries()) {
    p.put(2, n ? '#d9b36a' : '#c99a4e', [{ ring: slab(u, 0.26, 1.52, 0.72), holes: count(5, (k) => slab(u + 0.1 + k * 0.275, 0.56, 0.2, 0.28)) }]).put(0, GLASS, [slab(u + 0.03, 0.3, 1.46, 0.62)]).lit(count(5, (k) => k).filter(() => p.d() < 0.8).map((k) => slab(u + 0.09 + k * 0.275, 0.55, 0.22, 0.3)));
    p.put(3, IRON, [shape([u - 0.03, 0.97], [u + 1.55, 0.97], [u + 1.46, 1.08], [u + 0.06, 1.08]), slab(u - 0.04, 0.2, 1.6, 0.08)]).put(3, '#8c3a2e', [slab(u, 0.3, 1.52, 0.17)]).put(5, '#5c5560', [wheel(u + 0.24, 0.13), wheel(u + 0.52, 0.13), wheel(u + 1.0, 0.13), wheel(u + 1.28, 0.13)]);
  }
}
const station: Place = {
  when: 'an old railway station: a platform, a steam train, a farewell, a journey',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const brick = pick(d, ['#a8573f', '#c08a5c', '#8f5046']);
    const hall = new Pile(making, 0.42);
    // The great roof of iron and glass, seen from its open end: a fan of panes.
    const [w, h] = [0.6, 0.78];
    const fan = (a: number, k: number): Spot => [Math.cos(a) * w * k, 0.12 + Math.sin(a) * (h - 0.12) * k];
    const panes = [[0.3, 0.55], [0.59, 0.76], [0.79, 0.93]].flatMap(([from, to], ring) => count(ring ? 14 : 7, (n) => {
      const [a, b] = [0, 1].map((k) => 0.05 + ((n + k) / (ring ? 14 : 7)) * (Math.PI - 0.1));
      const g = 0.016 / to;
      return [...line(3, (t) => fan(mix(a + g, b - g, t), from) as [number, number]), ...line(3, (t) => fan(mix(b - g, a + g, t), to) as [number, number])] as Ring;
    }));
    const round = (k: number): Ring => [[w * k, 0], ...line(30, (t) => fan(t * Math.PI, k) as [number, number]), [-w * k, 0]];
    hall.put(2, '#41585f', [{ ring: round(1), holes: [...panes, [[w * 0.24, 0], ...line(12, (t) => fan(t * Math.PI, 0.24) as [number, number]), [-w * 0.24, 0]], ...[-1, 1].flatMap((k) => count(3, (n) => box(k * w * (0.38 + n * 0.21), 0.012, w * 0.17, 0.1)))] }]).put(3, '#d9c08a', [{ ring: round(1.03), holes: [round(0.975)] }, lathe(0, h * 1.02, [[0.05, 0], [0.03, 0.05], [0, 0.1]])]);
    if (mood.dark > 0.3) hall.put(1, LAMP, [round(0.97)], { tone: { top: '#c9814a', low: '#ffd28a', high: 0.7, glow: 0.85 }, part: 'glass' });
    else hall.put(1, '#bcd6d6', [round(0.97)], { far: 0.62 });
    const wings: Style = { ...TERRACE, walls: [brick], tops: ['eaves'], pane: 'round', trim: '#ead9b5' };
    for (const k of [-1, 1]) street(hall, wings, k > 0 ? 0.6 : -0.92, k > 0 ? 0.92 : -0.6, { floors: [2, 2], floor: 0.2, wide: [0.3, 0.32], shop: false });
    const [tx, th] = [way * 0.66, 0.86];
    hall.put(5, brick, [box(tx, 0, 0.15, th)]).put(6, '#ead9b5', [box(tx, th - 0.012, 0.18, 0.02), box(tx, th - 0.19, 0.162, 0.012), box(tx, 0.3, 0.162, 0.012)]).put(6, '#46555f', [lathe(tx, th + 0.006, [[0.088, 0], [0.05, 0.07], [0.02, 0.1], [0, 0.19]])]);
    hall.lit([arch(tx, 0.4, 0.05, 0.13)], 6);
    clock(hall, tx, th - 0.095, 0.052, 7);
    // Baskets of flowers and a board with where the trains go, under the great roof.
    const rails = new Pile(making, 0.14);
    train(rails, way * 0.45, 0.02, 0.31, way, pick(d, ['#2f5d4a', '#2f4a6e', '#7a2f2c']));
    rails.put(0, '#6d6257', [box(0, 0, 1.86, 0.03)]).smoke(1, 2.3);
    const platform = new Pile(making, 0.06);
    // On the platform stands a trunk or two, a clock on a post, and milk churns.
    const px = -way * 0.14;
    platform.put(5, '#7a4b38', [box(px, 0.035, 0.13, 0.075)]).put(6, '#cf9f45', [box(px - 0.036, 0.035, 0.01, 0.075), box(px + 0.036, 0.035, 0.01, 0.075), box(px, 0.075, 0.018, 0.014)]).put(5, '#3d6f8e', [box(px + 0.012, 0.11, 0.09, 0.042)]).put(6, '#e3cfa6', [box(px + 0.012, 0.126, 0.09, 0.007), rope(line(6, (t) => [px + 0.012 + 0.016 * Math.cos(t * Math.PI), 0.152 + 0.012 * Math.sin(t * Math.PI)]), 0.005)]);
    for (const k of [0, 1]) platform.put(5, '#9aa3ab', [lathe(way * (0.2 + k * 0.065), 0.035, [[0.024, 0], [0.026, 0.045], [0.014, 0.062], [0.013, 0.074], [0.018, 0.08], [0.018, 0.088]])]).put(6, '#c3ccd2', [box(way * (0.2 + k * 0.065) - 0.009, 0.042, 0.006, 0.036), box(way * (0.2 + k * 0.065), 0.108, 0.038, 0.006)]);
    platform.put(2, '#a3937c', [box(0, 0, 1.86, 0.035)]).put(3, '#efe0b8', [box(0, 0.026, 1.86, 0.012)]);
    // The roof over the platform, on iron pillars.
    const cover = new Pile(making, 0.03);
    const paint = pick(d, ['#3f6b62', '#7a3b35', '#39566e']);
    for (const k of [-1, 1]) {
      const [a, b] = [k * 0.42, k * 0.93];
      const n = 13;
      const step = (b - a) / n;
      cover.put(5, paint, [[[a - k * 0.02, 0.6], [b, 0.6], [b, 0.665], [a + k * 0.03, 0.665]]]).put(4, CREAM, count(n, (i): Ring => [[a + i * step + step * 0.06, 0.6], [a + (i + 1) * step - step * 0.06, 0.6], [a + (i + 1) * step - step * 0.06, 0.565], [a + (i + 0.5) * step, 0.54], [a + i * step + step * 0.06, 0.565]]));
      for (const x of [k * 0.53, k * 0.82]) cover.put(3, paint, [lathe(x, 0, [[0.026, 0], [0.026, 0.05], [0.014, 0.065], [0.01, 0.46], [0.022, 0.475], [0.022, 0.49], [0.01, 0.5], [0.01, 0.6]]), ...[-1, 1].map((q) => rope(line(8, (t) => [x + q * 0.1 * (1 - Math.cos((t * Math.PI) / 2)), 0.47 + 0.12 * Math.sin((t * Math.PI) / 2)]), 0.01))]);
      cover.put(6, '#5f8a4a', [bush(d, k * 0.5, 0.485, 0.036, 8, 0.7)]).put(7, '#e07f8f', count(7, (n) => circle(k * 0.5 + (n - 3) * 0.0095, 0.485 + 0.013 * Math.sin(n * 2.3), 0.007, 7)), { thick: 0.004 }).put(5, IRON, [beam([k * 0.5 - 0.024, 0.5], [k * 0.5, 0.56], 0.003), beam([k * 0.5 + 0.024, 0.5], [k * 0.5, 0.56], 0.003)]);
      cover.lit([lathe(k * 0.675, 0.45, [[0.02, 0], [0.028, 0.03], [0, 0.045]])], 3, '#ffd27d', { part: `lamp${k}`, ...(cover.night && { shine: { at: [k * 0.675, 0.47], wide: 0.75, much: 0.5, colour: '#ffbe66' } }) }).put(3, IRON, [box(k * 0.675, 0.49, 0.005, 0.11)]);
    }
    const edge = new Pile(making, 0);
    // A trolley with trunks.
    const x = way * 0.74;
    edge.put(4, IRON, [circle(x - 0.08, 0.026, 0.026, 18), circle(x + 0.08, 0.026, 0.026, 18), box(x, 0.045, 0.28, 0.012), beam([x + way * 0.13, 0.05], [x + way * 0.17, 0.2], 0.01)]);
    edge.put(3, '#8f5a36', [box(x - 0.045, 0.057, 0.15, 0.075)]).put(3, '#3f6470', [box(x + 0.075, 0.057, 0.08, 0.1)]).put(3, '#b5533c', [box(x - 0.055, 0.134, 0.11, 0.05)]);
    edge.put(4, '#e0bd80', [box(x - 0.09, 0.057, 0.012, 0.075), box(x, 0.057, 0.012, 0.075), box(x + 0.075, 0.095, 0.08, 0.01), box(x - 0.055, 0.155, 0.11, 0.007)]);
    // And a bench.
    cat(edge, -x + way * 0.06, 0.098, 0.1, way, '#b8703a', 5);
    edge.put(3, '#a8764a', count(5, (n) => box(-x, 0.075 + n * 0.022 + (n > 1 ? 0.012 : 0), 0.27, 0.015))).put(2, IRON, [-1, 1].flatMap((k) => [box(-x + k * 0.11, 0, 0.012, 0.19), beam([-x + k * 0.11, 0.07], [-x + k * 0.145, 0], 0.01)]));
    return {
      layers: [heaven(making, { clouds: 2 }), hall.layer(-0.49, 82), rails.layer(-0.27, 81), platform.layer(-0.16, 80, -1), cover.layer(0.05), edge.layer(0.53)],
      ground: ground(mood, '#b98f66', '#8a7360', 0.3, 'boards', false, [{ colour: thin(mood.tone('#f1e3c4', 0.05).top, 0.75), shapes: [{ ring: box(0, -0.115, 2, 0.028) }] }, ...pools(mood, [[-0.675, 0.1], [0.675, 0.1]], 0.26)]),
      rows: rows({ back: { z: -0.12 }, middle: { z: -0.03 } }),
      fire: glow(mood, 0, 0.45, 0.06, 0.5),
    };
  },
};

const HOMES: Style = { walls: ['#efe3c9', '#b9cbbf', '#e2a982', '#d3c08f', '#a9bccb'], roofs: ['#5c5a66', '#a2543f', '#6d5148', '#47606a'], trim: '#fbf4e4', doors: ['#b5402f', '#2f6470', '#d39a35', '#44603f'], tops: ['gable', 'eaves', 'hip'], pane: 'cross', shutters: 0.5, tile: 0.03, bricks: 1, flowers: 0.5 };
/** A car, side on, with its nose towards `way`. */
function car(p: Pile, x: number, long: number, way: number, colour: string, taxi = false) {
  const shape = (...all: Spot[]): Ring => all.map(([u, v]) => [x + way * u * long, v * long]);
  const wheels = [-0.29, 0.3].map((u): Spot => [x + way * u * long, 0.075 * long]);
  p.put(3, colour, [{ ring: shape([-0.48, 0.07], [0.48, 0.07], [0.5, 0.13], [0.49, 0.2], [0.44, 0.235], [0.23, 0.255], [0.1, 0.38], [0.05, 0.395], [-0.23, 0.395], [-0.29, 0.37], [-0.38, 0.265], [-0.48, 0.25], [-0.5, 0.15]), holes: [shape([-0.32, 0.262], [-0.1, 0.262], [-0.1, 0.36], [-0.24, 0.36]), shape([-0.075, 0.262], [0.17, 0.262], [0.07, 0.36], [-0.075, 0.36])] }]);
  p.put(1, '#50656f', [shape([-0.34, 0.24], [0.2, 0.24], [0.08, 0.38], [-0.26, 0.38])]).put(4, IRON, wheels.map(([a, b]) => circle(a, b, long * 0.078, 22))).put(5, '#d9d4c8', wheels.map(([a, b]) => circle(a, b, long * 0.036, 16))).put(4, shift(colour, -0.09), [shape([-0.5, 0.12], [0.5, 0.12], [0.5, 0.14], [-0.5, 0.14]), shape([-0.09, 0.14], [-0.082, 0.14], [-0.082, 0.25], [-0.09, 0.25])]);
  if (taxi) p.put(5, IRON, count(12, (n) => shape([-0.47 + n * 0.08, 0.185 + (n % 2) * 0.018], [-0.43 + n * 0.08, 0.185 + (n % 2) * 0.018], [-0.43 + n * 0.08, 0.203 + (n % 2) * 0.018], [-0.47 + n * 0.08, 0.203 + (n % 2) * 0.018]))).lit([shape([-0.15, 0.395], [-0.01, 0.395], [-0.03, 0.445], [-0.13, 0.445])], 3, '#ffe9b8');
  const at = shape([0.475, 0.19])[0];
  p.lit([circle(...(at as [number, number]), long * 0.028, 14)], 4, '#ffe9b8', { part: 'headlight', ...(p.night && { shine: { at: [...at] as [number, number], wide: 0.5, much: 0.6, colour: '#ffe2a0' } }) });
}
const suburb: Place = {
  when: 'a suburb: modern family houses with gardens, a quiet road, cars, neighbours',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const snow = mood.weather === 'snow';
    const green = pick(d, ['#6f9650', '#7f9c4a', '#c98a3c']);
    const back = new Pile(making, 0.42);
    const rise = (x: number) => 0.13 + 0.04 * Math.sin(x * 5 + way);
    back.put(1, '#5f8252', count(9, (n) => bush(d, -0.8 + n * 0.2 + between(d, -0.05, 0.05), between(d, 0.28, 0.38), between(d, 0.08, 0.13))));
    street(back, HOMES, -0.88, 0.88, { floors: [1, 2], floor: 0.15, wide: [0.18, 0.25], gap: 0.09, y: (x) => rise(x) - 0.03, fine: false });
    back.put(6, '#8aa165', [land(HALF, rise)]).put(7, '#5f8252', count(12, (n) => { const x = -0.86 + n * 0.156; return bush(d, x, rise(x) - 0.01, between(d, 0.03, 0.05), 7); }));
    const main = new Pile(making, 0.2);
    // Each house has a garage beside it, a porch over the door, and roses along the wall.
    const villa = (x: number, k: number) => {
      const wall = main.other(main.style(HOMES).walls);
      const g = x + k * 0.235;
      const roof = main.style(HOMES).roofs[0];
      const wood = main.style(HOMES).doors[0];
      main.put(2, wall, [box(g, 0, 0.21, 0.2)]).put(3, '#fbf4e4', [box(g, 0, 0.17, 0.158)]).put(4, wood, [box(g, 0, 0.15, 0.145)]).put(5, shift(wood, 0.08), count(12, (n) => box(g + ((n % 4) - 1.5) * 0.035, 0.012 + Math.floor(n / 4) * 0.044, 0.029, 0.036)));
      main.put(4, shift(roof, -0.07), [[[g - 0.12, 0.19], [g + 0.12, 0.19], [g + 0.1, 0.28], [g - 0.1, 0.28]]]).put(5, roof, tiles(g, 0.188, 0.24, 0.2, 0.1, 0.03)).put(6, shift(roof, 0.05), [box(g, 0.276, 0.21, 0.012)]);
      house(main, HOMES, x, 0.33, 2, 0.215, { top: 'gable', wall });
      if (!snow) for (const q of [-0.1, 0.02, 0.12]) main.put(8, '#5f8a4a', [bush(d, x + q, 0.02, 0.036, 7, 0.8)]).put(8.6, q > 0.1 ? '#e58aa0' : '#e5b53c', count(5, (n) => circle(x + q + (n - 2) * 0.012, 0.025 + (n % 2) * 0.014, 0.0075, 7)), { thick: 0.004 });
      tree(main, x - k * 0.235, 0, between(d, 0.4, 0.48), green, 6);
    };
    villa(-0.52, d() < 0.5 ? 1 : -1);
    villa(0.52, d() < 0.5 ? 1 : -1);
    main.smoke(1, 0.9);
    // Washing between two poles in the gap between the gardens, and a fence in front of it.
    main.put(3, '#8a6244', [box(-0.115, 0, 0.011, 0.25), box(0.115, 0, 0.011, 0.25)]);
    washing(main, [-0.11, 0.24], [0.11, 0.24], 0.012, 0.062, 4);
    // Hedges along the pavement, with a way through.
    const kerb = new Pile(making, 0.1);
    for (const k of [-1, 1]) {
      kerb.put(2, '#557a45', [box(k * 0.6, 0, 0.64, 0.06), ...count(9, (n) => circle(k * (0.31 + n * 0.072), 0.056, 0.04, 14, 0.62))]).put(3, '#6b9152', count(26, (n) => leaf(k * (0.3 + n * 0.0235), between(d, 0.015, 0.07), 0.017, between(d, 0, 6.28))), { thick: 0.004 });
      kerb.put(4, '#fbf4e4', [box(k * 0.262, 0, 0.022, 0.105), lathe(k * 0.262, 0.1, [[0.016, 0], [0.016, 0.006], [0, 0.02]])]);
    }
    const pavement = new Pile(making, 0.08);
    pavement.put(1, '#cfc8b8', [box(0, 0, 1.86, 0.022)]).put(2, '#8f8b84', count(15, (n) => box(-0.87 + n * 0.124, 0, 0.004, 0.022)));
    // A tricycle that somebody left.
    const [tx, r] = [-way * 0.06, 0.028];
    pavement.put(4, IRON, [[tx + way * 0.05, r], [tx - way * 0.035, r * 0.72]].map(([a, b]) => ({ ring: circle(a, 0.022 + b, b, 18), holes: [circle(a, 0.022 + b, b * 0.68, 16)] }))).put(5, '#c04a3c', [beam([tx + way * 0.05, 0.05], [tx + way * 0.036, 0.1], 0.009), beam([tx + way * 0.042, 0.082], [tx - way * 0.035, 0.044], 0.01)]).put(6, IRON, [beam([tx + way * 0.018, 0.106], [tx + way * 0.044, 0.1], 0.008), box(tx - way * 0.016, 0.072, 0.034, 0.009)]);
    const near = new Pile(making, 0.04);
    car(near, way * 0.65, 0.54, -way, pick(d, ['#b5432f', '#2f6f86', '#d99f38', '#6c8f7c']));
    const x = -way * 0.76;
    tree(near, x, 0, 0.74, green, 3);
    const swing = { part: 'swing', move: { how: 'rock', far: 0.16, takes: 3.2, about: [x + way * 0.13, 0.42] } satisfies Motion as Motion };
    near.put(2, '#e2cfa4', [box(x + way * 0.1, 0.11, 0.005, 0.33), box(x + way * 0.16, 0.11, 0.005, 0.33)], swing).put(3, '#b5402f', [box(x + way * 0.13, 0.1, 0.085, 0.014)], swing);
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) {
      edge.put(3, '#fbf4e4', [box(k * 0.73, 0.035, 0.36, 0.012), box(k * 0.73, 0.085, 0.36, 0.012), ...count(9, (n) => lathe(k * 0.73 + (n - 4) * 0.042, 0, [[0.013, 0], [0.013, 0.115], [0, 0.135]]))]);
      shrub(edge, k * 0.83, 0.06, 0.08, '#557a45', 0);
      shrub(edge, k * 0.68, 0.05, 0.06, '#557a45', 0);
      if (!snow) edge.put(2, k > 0 ? '#e58aa0' : '#e5b53c', count(9, (n) => circle(k * (0.61 + n * 0.032), 0.09 + 0.045 * Math.sin(n * 2.4), 0.0115, 9))).put(2.5, CREAM, count(9, (n) => circle(k * (0.61 + n * 0.032), 0.09 + 0.045 * Math.sin(n * 2.4), 0.004, 6)), { thick: 0.004 });
    }
    // The letter box with its flag, and a cat on the post of the fence.
    edge.put(4, '#7d5a42', [box(way * 0.9, 0, 0.018, 0.18)]).put(5, '#3d6f8e', [[[way * 0.9 - 0.055, 0.17], [way * 0.9 + 0.055, 0.17], ...line(8, (t) => [way * 0.9 + 0.055 * Math.cos(t * Math.PI), 0.2 + 0.034 * Math.sin(t * Math.PI)] as [number, number])]]).put(6, '#b5402f', [box(way * 0.9 - way * 0.03, 0.2, 0.006, 0.05), box(way * 0.9 - way * 0.018, 0.232, 0.026, 0.018)]);
    cat(edge, -way * 0.77, 0.122, 0.1, way, '#8f8a82', 4);
    const white = mood.tone('#f3ead2', 0.05).top;
    const lawn = mood.tone(snow ? SNOW : '#86a35a', 0.1).top;
    const sky = mood.tone(shift('#8f9092', 0.12), 0.05).top;
    // Lawns, a kerb, and squares in chalk to hop on.
    const hop = [0, 1, 2, 3].flatMap((n) => (n % 2 ? [-1, 1].map((k) => [-way * 0.02 + k * 0.042, 0.3 - n * 0.1] as const) : [[-way * 0.02, 0.3 - n * 0.1] as const])).map(([a, b]): Outline => ({ ring: box(a, b, 0.084, 0.1), holes: [box(a, b + 0.009, 0.072, 0.082)] }));
    return {
      layers: [heaven(making, { more: [range(making, 0.3, 0.46, '#86a383')] }), back.layer(-0.46), main.layer(-0.3), kerb.layer(-0.17, 80, -1), pavement.layer(-0.1, 80, -1), near.layer(0.05), edge.layer(0.53)],
      ground: ground(mood, '#8f9092', '#7f9a55', 0.3, undefined, false, [
        { colour: lawn, shapes: [{ ring: [[-1, 0.46], [1, 0.46], [1, 0.75], [-1, 0.75]] }] },
        { colour: mood.tone(snow ? SNOW : '#cfc8b8', 0.05).top, shapes: [...count(15, (n) => box(-0.9 + n * 0.128, 0.42, 0.122, 0.05))].map((ring) => ({ ring })) },
        { colour: thin(sky, 0.4), shapes: count(7, (n) => ({ ring: box(-0.84 + n * 0.28, 0.04, 0.15, 0.014) })) },
        ...(snow ? [] : [{ colour: thin(white, 0.75), shapes: hop }]),
      ]),
      rows: rows({ back: { z: -0.12 }, middle: { z: -0.04 } }),
      fire: glow(mood, 0, 0.42, 0.0, 0.4),
    };
  },
};

const WEST: Style = { walls: ['#c9a274', '#b0634a', '#7f9a93', '#e6d6b4', '#a9835f'], roofs: ['#7a4b3c', '#5b5a62'], trim: '#f4e8cf', doors: ['#7a2f2c', '#2f5a62', '#7a5230'], tops: ['flat'], pane: 'sash', bricks: 0 };
/** A shop of planks with a false front and a porch. */
function porched(p: Pile, x: number, wide: number, floors: number, floor: number) {
  const { d } = p;
  const wall = p.other(p.style(WEST).walls);
  const paint = pick(d, p.style(WEST).doors);
  const top = floors * floor;
  const peak = pick(d, [[[0.5, 0.0], [0.5, 0.09], [0.34, 0.09], [0.34, 0.16], [0, 0.16]], [[0.5, 0], [0.5, 0.06], [0, 0.17]], [[0.5, 0], [0.5, 0.07], [0.3, 0.07], ...line(8, (t) => [0.3 * Math.cos((t * Math.PI) / 2), 0.07 + 0.11 * Math.sin((t * Math.PI) / 2)])]] as Spot[][]).map(([r, h]): Spot => [r * wide, h * 1.15 - 0.012]);
  p.put(2, wall, [lathe(x, top, peak)]);
  p.put(3, WEST.trim, [{ ring: lathe(x, top, peak.map(([r, h]) => [r * 1.05 + 0.002, h + 0.012])), holes: [lathe(x, top - 0.014, [[wide * 0.5, 0.014], ...peak.slice(1)])] }]);
  house(p, WEST, x, wide, floors, floor, { wall, chimney: false, shop: false });
  // The planks.
  p.put(2.5, shift(wall, -0.045), count(floors * 5, (n) => box(x, 0.02 + (n * top) / (floors * 5), wide, 0.0035)));
  // Swing doors, a barrel, and a lantern under the roof of the porch.
  p.put(6.5, '#8f6242', [lathe(x + wide * 0.36, 0.012, [[0.02, 0], [0.025, 0.028], [0.02, 0.058]])]).put(7.5, IRON, [box(x + wide * 0.36, 0.026, 0.049, 0.005), box(x + wide * 0.36, 0.052, 0.049, 0.005)]);
  p.lit([lathe(x + wide * 0.16, floor * 0.6, [[0.009, 0], [0.012, 0.022], [0.004, 0.03]])], 7.6, '#ffd27d', { part: 'porches' }).put(7.6, IRON, [box(x + wide * 0.16, floor * 0.6 + 0.028, 0.004, 0.02)]);
  p.put(4, paint, [box(x, top - 0.02, wide * 0.72, 0.05)]).put(5, CREAM, count(6, (n) => box(x + (n - 2.5) * wide * 0.1, top - 0.007, wide * (n % 3 === 1 ? 0.045 : 0.07), 0.024)));
  const eave = floor * 0.86;
  p.put(8, paint, [[[x - wide * 0.52, eave - 0.02], [x + wide * 0.52, eave - 0.02], [x + wide * 0.47, eave + 0.03], [x - wide * 0.47, eave + 0.03]]]);
  p.put(7, WEST.trim, [...count(4, (n) => box(x + (n - 1.5) * wide * 0.32, 0, 0.012, eave)), ...[-1, 1].flatMap((k) => [box(x + k * wide * 0.32, 0.06, wide * 0.32, 0.007), ...count(5, (n) => box(x + k * wide * (0.2 + n * 0.055), 0, 0.005, 0.06))]), box(x, 0, wide, 0.014)]);
}
const smallTown: Place = {
  when: 'a small American or colonial town: a main street, porches, a white church, a western',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const leaf = pick(d, ['#7f9a4c', '#c9772f', '#8a9c50']);
    const far = new Pile(making, 0.42);
    far.put(2, '#a8a566', [land(HALF, (x) => 0.07 + 0.03 * Math.sin(x * 4 + way))]);
    const kirk = new Pile(making, 0.26);
    church(kirk, way * 0.07, 0.02, 0.74, '#fbf4e4', '#5f6470', way);
    for (const x of [-0.62, -0.42, 0.52, 0.74]) tree(far, x, 0.06, between(d, 0.34, 0.5), leaf, 3);
    // A water tower.
    const wx = -way * 0.3;
    far.put(3, '#6b4a38', [beam([wx - 0.07, 0.05], [wx - 0.045, 0.42], 0.01), beam([wx + 0.07, 0.05], [wx + 0.045, 0.42], 0.01), beam([wx - 0.065, 0.12], [wx + 0.05, 0.3], 0.006), beam([wx + 0.065, 0.12], [wx - 0.05, 0.3], 0.006)]).put(4, '#a8714b', [box(wx, 0.42, 0.15, 0.13)]).put(5, '#7a4b3c', [lathe(wx, 0.545, [[0.09, 0], [0, 0.07]]), box(wx, 0.45, 0.155, 0.007), box(wx, 0.51, 0.155, 0.007)]);
    const main = new Pile(making, 0.18);
    porched(main, -0.74, 0.34, 1, 0.24);
    porched(main, -0.38, 0.32, 2, 0.21);
    porched(main, 0.4, 0.32, d() < 0.5 ? 2 : 1, 0.22);
    porched(main, 0.75, 0.33, 2, 0.2);
    // In the street a horse waits at the rail, by its trough.
    const street2 = new Pile(making, 0.13);
    const sx = -way * 0.14;
    steed(street2, sx, 0.16, way, pick(d, ['#8a5a38', '#6b4632', '#a8764a']));
    street2.put(3.6, '#8c3a2e', [[[sx - way * 0.034, 0.158], [sx + way * 0.02, 0.153], [sx + way * 0.024, 0.128], [sx - way * 0.03, 0.12]]]).put(3.9, '#54331f', [[[sx - way * 0.036, 0.168], [sx - way * 0.024, 0.16], [sx + way * 0.008, 0.158], [sx + way * 0.022, 0.174], [sx + way * 0.016, 0.15], [sx - way * 0.034, 0.15]], box(sx, 0.07, 0.006, 0.08), box(sx, 0.062, 0.018, 0.01)]);
    street2.put(5, '#7a5436', [box(way * 0.05, 0, 0.018, 0.115), box(way * 0.27, 0, 0.018, 0.115), box(way * 0.16, 0.085, 0.27, 0.016)]).put(4, '#94693f', [[[way * 0.16 - 0.085, 0.052], [way * 0.16 + 0.085, 0.052], [way * 0.16 + 0.072, 0], [way * 0.16 - 0.072, 0]]]).put(4.5, '#6b4a30', [box(way * 0.16, 0.022, 0.158, 0.005)]).put(3.5, '#7fb0bd', [box(way * 0.16, 0.05, 0.16, 0.009)]);
    const near = new Pile(making, 0.04);
    // A pump that turns in the wind.
    const [px, py] = [way * 0.8, 0.6];
    near.put(2, '#6b4a38', [beam([px - 0.075, 0], [px, py], 0.012), beam([px + 0.075, 0], [px, py], 0.012), ...count(4, (n) => box(px, 0.09 + n * 0.12, 0.13 - n * 0.032, 0.007)), beam([px - 0.06, 0.1], [px + 0.045, 0.21], 0.006), beam([px + 0.045, 0.21], [px - 0.035, 0.33], 0.006)]);
    near.put(4, '#e4d8c0', count(12, (n) => { const a = (n * Math.PI) / 6; const s = (r: number, b: number): Spot => [px + Math.cos(a + b) * r, py + Math.sin(a + b) * r]; return [s(0.025, 0), s(0.115, -0.17), s(0.115, 0.17)]; }), { part: 'vane', move: { how: 'turn', far: 0, takes: mood.weather === 'wind' || mood.weather === 'storm' ? 2.5 : 9, about: [px, py] } }).put(5, '#b5402f', [circle(px, py, 0.018, 14)]).put(3, '#b5402f', [[[px, py - 0.004], [px + way * 0.09, py - 0.004], [px + way * 0.12, py + 0.04], [px + way * 0.12, py - 0.045], [px + way * 0.09, py + 0.006], [px, py + 0.006]]]);
    lamps(near, [-way * 0.3], 0.44);
    const edge = new Pile(making, 0);
    const k = way;
    edge.put(3, '#8a6244', [box(k * 0.62, 0, 0.022, 0.15), box(k * 0.86, 0, 0.022, 0.15), box(k * 0.74, 0.11, 0.31, 0.018)]).put(2, '#a9924f', count(9, (n) => { const x = k * (0.62 + n * 0.033); return [[x - 0.007, 0], [x + 0.007, 0], [x + between(d, -0.03, 0.03), between(d, 0.05, 0.1)]] as Spot[]; }));
    cargo(edge, -way * 0.76, way);
    cat(edge, -way * 0.875, 0.115, 0.095, way, '#b8703a', 5);
    // A wheel that came off, against the fence, and sage.
    const [wx2, wr] = [k * 0.68, 0.062];
    edge.put(5, '#6b4632', [{ ring: circle(wx2, wr, wr, 26), holes: [circle(wx2, wr, wr * 0.8, 24)] }, ...count(4, (n) => { const a = (n * Math.PI) / 4 + 0.2; return beam([wx2 - Math.cos(a) * wr * 0.86, wr - Math.sin(a) * wr * 0.86], [wx2 + Math.cos(a) * wr * 0.86, wr + Math.sin(a) * wr * 0.86], 0.007); }), circle(wx2, wr, wr * 0.2, 12)]);
    shrub(edge, k * 0.86, 0.01, 0.055, '#8f9a5c', 4);
    shrub(edge, -k * 0.56, 0, 0.045, '#8f9a5c', 2);
    // The ruts of the carts.
    const rut = (off: number): Ring => rope(line(18, (t) => [way * (0.03 + 0.1 * Math.sin(t * 2.6)) + off * (0.55 + t * 0.6), -0.32 + t * 1.05]), 0.014, 0.03);
    return {
      layers: [heaven(making, { more: [range(making, 0.22, 0.44, '#a08a6c', 1)] }), far.layer(-0.47), kirk.layer(-0.4), main.layer(-0.27), street2.layer(-0.16, 80, -1), near.layer(0.05), edge.layer(0.53)],
      ground: ground(mood, '#d2ab74', '#b99b69', 0.35, 'sand', false, [...(mood.weather === 'snow' ? [] : [{ colour: thin(mood.tone('#8f6a42', 0.1).top, 0.3), shapes: [-0.19, 0.0, 0.17].map((o) => ({ ring: rut(o) })) }]), ...pools(mood, [[-way * 0.3, 0.07]], 0.28)]),
      rows: rows({ back: { z: -0.19 }, middle: { z: -0.05 } }),
      fire: glow(mood, 0, 0.42, 0.04, 0.45),
    };
  },
};

/** A round hut with a roof of thatch in three tiers. */
function hut(p: Pile, x: number, wide: number, wall: string, y = 0) {
  const { d } = p;
  const [w, high] = [wide / 2, wide * 0.46];
  const straw = p.open(pick(d, ['#b98a45', '#a87a3e', '#c49a52']));
  const door = pick(d, [-0.18, 0, 0.16]) * wide;
  p.put(0, '#2b1f22', [box(x, y, wide * 0.8, high * 0.9)]);
  const window = x + (door > 0 ? -0.28 : 0.3) * wide;
  p.put(2, wall, [{ ring: lathe(x, y, [[w * 0.84, 0], [w * 0.8, high]]), holes: [arch(x + door, y + 0.004, wide * 0.2, high * 0.7, 10), circle(window, y + high * 0.52, wide * 0.042, 12)] }]);
  if (p.night) p.lit([box(x + door, y, wide * 0.24, high * 0.7), circle(window, y + high * 0.52, wide * 0.05, 12)], 1, '#ff9d4d');
  // A painted band.
  const n = 11;
  const tooth = (wide * 0.8) / n;
  p.put(3, pick(d, ['#8c3a28', '#f0e0bd', '#3f3a44']), count(n, (k) => x - wide * 0.4 + (k + 0.5) * tooth).filter((cx) => Math.abs(cx - x - door) > wide * 0.13).map((cx) => [[cx - tooth * 0.42, y + high * 0.1], [cx + tooth * 0.42, y + high * 0.1], [cx, y + high * 0.3]] as Spot[]));
  count(3, (k) => {
    const [foot, r, up] = [y + high * 0.86 + k * wide * 0.17, w * (1.24 - k * 0.38), wide * (0.27 + (k === 2 ? 0.06 : 0))];
    const inner = k === 2 ? 0 : r * 0.42;
    const fringe = 15 - k * 4;
    p.put(4 + k, shift(straw, (k - 1) * 0.035), [[...count(fringe, (i) => { const a = x - r + (i * 2 * r) / fringe; return [[a, foot + 0.012], [a + r / fringe, foot - between(d, 0.004, 0.016)]] as Spot[]; }).flat(), [x + r, foot + 0.012], [x + inner, foot + up], [x - inner, foot + up]]]);
  });
  p.put(7, '#6b4630', [lathe(x, y + high * 0.86 + wide * 0.62, [[wide * 0.045, 0], [wide * 0.03, 0.02], [0, 0.045]])]);
}
/** A goat, with a beard and small horns. */
export function goat(p: Pile, x: number, high: number, way: number, coat: string, level = 4) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * high, v * high]);
  p.put(level - 1, shift(coat, -0.12), [at([[-0.36, 0], [-0.28, 0], [-0.26, 0.4], [-0.4, 0.4]]), at([[0.2, 0], [0.28, 0], [0.3, 0.4], [0.16, 0.4]])]);
  p.put(level, coat, [at([[-0.52, 0], [-0.43, 0], [-0.4, 0.3], [-0.28, 0.38], [0.18, 0.34], [0.32, 0.38], [0.34, 0], [0.43, 0], [0.45, 0.44], [0.56, 0.66], [0.66, 0.72], [0.84, 0.66], [0.9, 0.7], [0.88, 0.8], [0.7, 0.96], [0.58, 0.97], [0.44, 0.88], [0.3, 0.74], [-0.42, 0.74], [-0.56, 0.86], [-0.62, 0.82], [-0.54, 0.64], [-0.56, 0.4]])]);
  p.put(level + 1, '#4a3a34', [rope([[0.62, 0.94], [0.54, 1.12], [0.4, 1.18]].map(([u, v]) => [x + way * u * high, v * high] as const), high * 0.07, high * 0.03), at([[0.72, 0.67], [0.82, 0.66], [0.74, 0.5]]), at([[0.5, 0.9], [0.56, 0.86], [0.4, 0.74], [0.38, 0.8]]), circle(x + way * 0.72 * high, 0.84 * high, high * 0.025, 6)], { thick: 0.004 });
}
/** A flat-topped thorn tree. */
function acacia(p: Pile, x: number, y: number, high: number, level = 3, colour = '#6d7a3a') {
  const { d } = p;
  p.put(level, '#4f382c', [rope([[x, y], [x + high * 0.03, y + high * 0.4], [x - high * 0.02, y + high * 0.72]], high * 0.06, high * 0.03), ...[-0.4, -0.2, 0.22, 0.42].map((k) => rope([[x + high * 0.025, y + high * 0.4], [x + k * high * 0.6, y + high * 0.62], [x + k * high, y + high * 0.82]], high * 0.03, high * 0.012))]);
  const crown = (cx: number, cy: number, w: number): Ring => { const bumps = 6; return [...line(30, (t) => [cx + (t - 0.5) * 2 * w, cy + w * 0.3 * Math.sin(t * Math.PI) ** 0.6 * (0.86 + 0.16 * Math.abs(Math.sin(t * bumps * Math.PI)))] as [number, number]), [cx + w * 0.7, cy - w * 0.09], [cx, cy - w * 0.05], [cx - w * 0.7, cy - w * 0.09]]; };
  p.put(level + 1, colour, [crown(x, y + high * 0.8, high * between(d, 0.56, 0.64)), crown(x - high * 0.22, y + high * 0.7, high * 0.3)]).put(level + 2, shift(colour, 0.05), [crown(x + high * 0.1, y + high * 0.86, high * 0.36)]);
}
/** The thick old tree of the village. */
function baobab(p: Pile, x: number, high: number) {
  const { d } = p;
  const w = high * 0.15;
  const arms: [number, number, number][] = [[-0.46, 0.8, 0.055], [-0.26, 0.93, 0.05], [0.02, 0.98, 0.05], [0.27, 0.92, 0.05], [0.46, 0.78, 0.055]];
  p.put(3, '#7d5a48', [lathe(x, 0, [[w * 1.35, 0], [w * 1.02, high * 0.06], [w * 0.95, high * 0.3], [w * 0.75, high * 0.55], [w * 0.3, high * 0.62]]), ...arms.map(([u, v, t]) => rope([[x + u * high * 0.18, high * 0.46], [x + u * high * 0.5, high * 0.66], [x + u * high, high * v]], high * t * 1.7, high * 0.014)), ...arms.flatMap(([u, v]) => [-1, 1].map((k) => rope([[x + u * high * 0.75, high * mix(0.66, v, 0.5)], [x + (u + k * 0.1) * high, high * (v - 0.02)]], high * 0.026, 0.004)))]);
  p.put(4, shift('#7d5a48', -0.05), [-0.5, 0, 0.45].map((k) => rope([[x + k * w * 1.5, 0.01], [x + k * w * 1.1, high * 0.2], [x + k * w * 0.9, high * 0.42]], 0.008, 0.002)));
  arms.forEach(([u, v], n) => {
    p.put(5 + (n % 2), n % 2 ? '#7f8f45' : '#6a7d3c', [bush(d, x + u * high, high * v, high * 0.115, 8, 0.55), bush(d, x + (u - Math.sign(u) * 0.12) * high, high * (v - 0.07), high * 0.075, 7, 0.55)], { part: `leaves${n % 2}`, move: { how: 'rock', far: 0.01, takes: 5 + (n % 2), about: [x, 0] } });
  });
}
const africanVillage: Place = {
  when: 'a village in Africa: round huts with thatched roofs, a great old tree, red earth',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const walls = ['#c9824e', '#dba768', '#b5663f', '#e0bd8a'];
    const far = new Pile(making, 0.55);
    far.put(2, '#c19a55', [land(HALF, (x) => 0.1 + 0.025 * Math.sin(x * 4 + way))]);
    acacia(far, -way * 0.6, 0.08, 0.4);
    acacia(far, way * 0.12, 0.08, 0.3);
    acacia(far, -way * 0.2, 0.09, 0.2);
    for (const x of [-0.38, 0.36]) hut(far, x * way, 0.2, far.other(walls), 0.05);
    for (const x of [-0.8, 0.78]) hut(far, x, 0.17, far.other(walls), 0.06);
    const main = new Pile(making, 0.2);
    baobab(main, way * 0.5, 0.8);
    hut(main, -way * 0.66, 0.42, main.other(walls));
    hut(main, -way * 0.2, 0.32, main.other(walls));
    // A store for the grain on legs, cloth that dries, and goats.
    const gx = way * 0.12;
    main.put(3, '#6b4630', [-0.045, 0, 0.045].map((k) => box(gx + k, 0, 0.011, 0.075))).put(4, '#c9995a', [lathe(gx, 0.07, [[0.062, 0], [0.072, 0.05], [0.066, 0.12]])]).put(5, '#8c5a34', [box(gx, 0.1, 0.142, 0.006), box(gx, 0.145, 0.142, 0.006), box(gx, 0.122, 0.034, 0.04)]).put(6, main.open('#b98a45'), [lathe(gx, 0.18, [[0.096, 0], [0.06, 0.04], [0, 0.1]])]);
    const yard = new Pile(making, 0.13);
    const [ga, gb] = [-way * 0.03, -way * 0.13];
    for (const [x, s, k, c] of [[ga, 0.092, 1, '#f0e4cc'], [gb, 0.076, -1, '#7a5436']] as const) goat(yard, x, s, k, c);
    yard.put(3, '#6b4630', [box(-way * 0.27, 0, 0.012, 0.21), box(-way * 0.55, 0, 0.012, 0.21)]).put(4, '#4a4038', [rope(sag([-way * 0.27, 0.2], [-way * 0.55, 0.2], 0.014), 0.004)]);
    // Cloth with a pattern, printed by hand.
    for (const [n, c] of ['#c4573a', '#2f6f7a', '#dfae3d'].entries()) {
      const x = -way * (0.325 + n * 0.085);
      yard.put(5, c, [[[x - 0.036, 0.19], [x + 0.036, 0.19], [x + 0.034, 0.075], [x - 0.034, 0.078]]], { part: 'cloths', move: { how: 'drift', far: 0.003, takes: 2.8 } }).put(6, '#f1e3c4', [...count(3, (q) => [[x - 0.024 + q * 0.024 - 0.009, 0.14], [x - 0.024 + q * 0.024, 0.152], [x - 0.024 + q * 0.024 + 0.009, 0.14], [x - 0.024 + q * 0.024, 0.128]] as Spot[]), box(x, 0.17, 0.07, 0.005), box(x, 0.1, 0.069, 0.005), box(x, 0.09, 0.069, 0.004)], { part: 'cloths', move: { how: 'drift', far: 0.003, takes: 2.8 }, thick: 0.003 });
    }
    const near = new Pile(making, 0.06);
    hut(near, way * 0.72, 0.36, near.other(walls));
    // A fence of sticks.
    near.put(3, '#8a6242', [...count(8, (n) => { const x = -way * (0.6 + n * 0.042); return rope([[x, 0], [x + between(d, -0.012, 0.012), between(d, 0.13, 0.18)]], 0.012, 0.007); }), beam([-way * 0.58, 0.06], [-way * 0.91, 0.07], 0.007), beam([-way * 0.58, 0.11], [-way * 0.91, 0.105], 0.007)]);
    const fx = way * 0.24;
    const flame = (r: number, h: number): Ring => lathe(fx, 0.03, [[r * 0.5, 0], [r, h * 0.28], [r * 0.6, h * 0.55], [r * 0.24, h * 0.78], [0, h]]);
    near.put(5, '#5a4032', [beam([fx - 0.075, 0.012], [fx + 0.065, 0.045], 0.02), beam([fx + 0.075, 0.012], [fx - 0.065, 0.045], 0.02)]);
    near.put(3, '#ff7a2e', [flame(0.05, 0.17)], { tone: { top: '#ff6f2a', glow: 1.3 }, part: 'fire', move: { how: 'rock', far: 0.06, takes: 1.3, about: [fx, 0.03] }, shine: { at: [fx, 0.09], wide: 0.8, much: 0.6, colour: '#ff9440' } }).put(4, '#ffd25e', [flame(0.03, 0.1)], { tone: { top: '#ffd25e', glow: 1.5 }, part: 'fire2', move: { how: 'rock', far: 0.09, takes: 0.9, about: [fx, 0.03] } });
    near.chimneys.push([fx, 0.2]);
    near.smoke(1, 0.9);
    const edge = new Pile(making, 0);
    // Pots, with a band of paint.
    const pot = (x: number, h: number, c: string) => edge.put(3, c, [lathe(x, 0, [[h * 0.22, 0], [h * 0.46, h * 0.34], [h * 0.4, h * 0.62], [h * 0.18, h * 0.82], [h * 0.28, h * 0.98]])]).put(4, '#f0dcb0', count(5, (n) => { const cx = x + (n - 2) * h * 0.155; return [[cx - h * 0.07, h * 0.38], [cx + h * 0.07, h * 0.38], [cx, h * 0.52]] as Spot[]; }));
    pot(-way * 0.8, 0.15, '#a34c30');
    pot(-way * 0.67, 0.11, '#c98249');
    for (const x of [way * 0.62, way * 0.84]) edge.put(2, '#a8953f', count(11, (n) => { const a = (n - 5) * 0.16; return [[x + n * 0.004 - 0.026, 0], [x + n * 0.004 - 0.012, 0], [x + Math.sin(a) * 0.15, between(d, 0.09, 0.15) * Math.cos(a)]] as Spot[]; }));
    return {
      layers: [heaven(making, { clouds: 1, more: [range(making, 0.18, 0.36, '#a0785a', 1)] }), far.layer(-0.46), main.layer(-0.27), yard.layer(-0.16, 80, -1), near.layer(0.03), edge.layer(0.53)],
      ground: ground(mood, '#cc8c52', '#c6995a', 0.35, 'sand', false, pools(mood, [[fx, 0.08]], 0.4, '#ff9a45')),
      rows: rows({ back: { z: -0.19 }, middle: { z: -0.05, taken: [[Math.min(fx, 0) - 0.02, Math.max(fx, 0) + 0.08]] } }),
      fire: { at: [fx, 0.16, 0.1], colour: '#ff9a45', much: 0.1 + 0.55 * mood.dark },
    };
  },
};

const WORKS: Style = { walls: ['#97493a', '#7d4038', '#a8604a'], roofs: ['#4d5059'], trim: '#d9b98c', doors: ['#2e4650', '#4a3a34'], tops: ['flat', 'gable'], pane: 'round', shop: 0, bricks: 4, corners: true };
const factory: Place = {
  when: 'a factory or works: brick halls, tall chimneys, smoke, industry, workers',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const stacks = (p: Pile, all: readonly [number, number][]) => {
      for (const [x, high] of all) {
        const w = 0.024 + high * 0.022;
        p.put(2, '#8f4a3b', [lathe(x, 0, [[w * 1.5, 0], [w, high], [w, high + 0.001]])]).put(3, '#d8c3a0', [box(x, high * 0.93, w * 2.35, 0.022), box(x, high * 0.84, w * 2.3, 0.01), box(x, high - 0.01, w * 2.6, 0.014)]);
        p.chimneys.push([x, high]);
      }
    };
    const far = new Pile(making, 0.6);
    stacks(far, [[-way * 0.78, 0.66], [-way * 0.1, 0.9], [way * 0.12, 0.78], [way * 0.8, 0.7]]);
    far.smoke(4, 1.6, '#b3a9a3');
    // Sheds with roofs like the teeth of a saw: their steep side is glass.
    const mid = new Pile(making, 0.42);
    const n = 6;
    const [tooth, base, up] = [1.72 / n, 0.3, 0.15];
    const left = (k: number) => -0.86 + k * tooth;
    const saw: Ring = [[-0.86, 0], [0.86, 0], ...count(n, (i) => { const k = n - 1 - i; return way > 0 ? ([[left(k) + tooth, base], [left(k) + tooth * 0.2, base + up], [left(k), base]] as Spot[]) : ([[left(k) + tooth, base], [left(k) + tooth * 0.8, base + up], [left(k), base]] as Spot[]); }).flat()];
    const rows2 = count(n * 3, (k) => -0.86 + ((k + 0.5) * 1.72) / (n * 3));
    mid.put(0, GLASS, [box(0, 0, 1.7, base)]).lit(rows2.filter(() => mid.home(0.7)).map((x) => box(x, 0.13, 0.066, 0.12)));
    mid.put(2, '#a65a46', [{ ring: saw, holes: rows2.map((x) => arch(x, 0.135, 0.056, 0.11, 8)) }]).put(3, '#4d5059', count(n, (k) => (way > 0 ? beam([left(k) + tooth * 0.18, base + up + 0.004], [left(k) + tooth, base], 0.022) : beam([left(k) + tooth * 0.82, base + up + 0.004], [left(k), base], 0.022))));
    mid.lit(count(n, (k): Ring => { const c = left(k) + tooth * (way > 0 ? 0.3 : 0.7); return [[c - 0.028, base + 0.012], [c + 0.028, base + 0.012], [c + 0.028, base + up * 0.56], [c - 0.028, base + up * 0.56]]; }), 4, '#ffb35c').put(5, '#4d5059', count(n, (k) => { const c = left(k) + tooth * (way > 0 ? 0.3 : 0.7); return [box(c, base + 0.01, 0.005, up * 0.6), box(c, base + up * 0.28, 0.06, 0.005)]; }).flat());
    const main = new Pile(making, 0.16);
    // The great hall, with its gate.
    const [x, w, eaves] = [way * 0.46, 0.44, 0.4];
    const tall = [-0.145, 0.145].flatMap((k) => [arch(x + k, 0.1, 0.1, 0.27, 12)]);
    main.put(0, GLASS, [box(x, 0, w - 0.02, eaves)]).lit([...[-0.145, 0.145].map((k) => box(x + k, 0.095, 0.11, 0.28)), circle(x, 0.475, 0.05, 20)], 1, '#ffb35c');
    main.put(2, '#97493a', [{ ring: lathe(x, 0, [[w / 2, 0], [w / 2, eaves], [w * 0.4, eaves + 0.02], [0, eaves + 0.2]]), holes: [...tall, circle(x, 0.475, 0.045, 20)] }]);
    main.put(3, '#d9b98c', [...tall.map((r) => ({ ring: arch((r[0][0] + r[1][0]) / 2, 0.09, 0.12, 0.29, 12), holes: [r] })), { ring: circle(x, 0.475, 0.058, 20), holes: [circle(x, 0.475, 0.045, 20)] }, box(x, eaves - 0.01, w + 0.012, 0.014), beam([x - w / 2 - 0.01, eaves + 0.005], [x, eaves + 0.21], 0.022), beam([x + w / 2 + 0.01, eaves + 0.005], [x, eaves + 0.21], 0.022)]);
    // Bricks that show, pilasters between the windows, and a lamp over the gate.
    main.put(3, '#7f3c30', count(46, () => [x + between(d, -0.2, 0.2), Math.floor(between(d, 1, 21)) * 0.019] as const).filter(([a, b]) => Math.abs(Math.abs(a - x) - 0.145) > 0.085 && (Math.abs(a - x) > 0.085 || b > 0.24)).map(([a, b]) => box(a, b, 0.026, 0.009)), { thick: 0.003 }).put(3, '#a8604a', [-0.2, -0.078, 0.078, 0.2].map((k) => box(x + k, 0.05, 0.022, 0.34))).put(5, '#cdc5b4', [box(x, 0.206, 0.17, 0.012)]);
    main.put(5, IRON, [lathe(x, 0.232, [[0.026, 0], [0.018, 0.013], [0.004, 0.02], [0.004, 0.034]])]).lit([circle(x, 0.23, 0.009, 9)], 4.5, '#ffe0a0', { part: 'gatelamp', ...(main.night && { shine: { at: [x, 0.22], wide: 0.6, much: 0.5, colour: '#ffbe66' } }) });
    main.put(2, IRON, [-0.145, 0.145].flatMap((k) => [box(x + k - 0.017, 0.1, 0.005, 0.26), box(x + k + 0.017, 0.1, 0.005, 0.26), ...count(4, (i) => box(x + k, 0.14 + i * 0.05, 0.1, 0.005))])).put(3, '#3c545c', [box(x, 0, 0.13, 0.2)]).put(4, '#2c3e46', [box(x - 0.032, 0.006, 0.056, 0.185), box(x + 0.032, 0.006, 0.056, 0.185)]);
    // Offices on the other side, and a pipe over the yard.
    street(main, WORKS, way > 0 ? -0.9 : 0.4, way > 0 ? -0.4 : 0.9, { floors: [2, 2], floor: 0.17, wide: [0.23, 0.27] });
    main.put(1, '#6d7a7c', [box(0, 0.3, 0.9, 0.034), ...[-0.3, -0.1, 0.12, 0.24].map((k) => box(k, 0.292, 0.016, 0.05))]);
    stacks(main, [[-way * 0.32, 0.66]]);
    main.smoke(1, 1.5, '#cfc4ba');
    // A wagon with coal on the rails of the yard.
    const yard = new Pile(making, 0.13);
    const wx = -way * 0.08;
    yard.put(2, '#2f2830', [bush(d, wx - 0.05, 0.125, 0.045, 7, 0.6), bush(d, wx + 0.04, 0.128, 0.052, 7, 0.6)]).put(3, '#6d4a3a', [[[wx - 0.13, 0.13], [wx + 0.13, 0.13], [wx + 0.115, 0.045], [wx - 0.115, 0.045]]]).put(4, '#8a6048', [box(wx, 0.082, 0.244, 0.006), box(wx, 0.105, 0.252, 0.006), ...[-0.08, 0, 0.08].map((k) => box(wx + k, 0.046, 0.01, 0.084))]).put(4, IRON, [box(wx, 0.035, 0.29, 0.013), box(wx - 0.146, 0.034, 0.012, 0.022), box(wx + 0.146, 0.034, 0.012, 0.022)]).put(5, '#4d5059', [-0.075, 0.075].map((k) => ({ ring: circle(wx + k, 0.028, 0.028, 18), holes: [circle(wx + k, 0.028, 0.012, 12)] })));
    yard.put(3, '#8f6242', [lathe(way * 0.2, 0, [[0.03, 0], [0.037, 0.042], [0.03, 0.085]])]).put(4, IRON, [box(way * 0.2, 0.02, 0.07, 0.006), box(way * 0.2, 0.06, 0.07, 0.006)]);
    const near = new Pile(making, 0.04);
    // Water on tall legs.
    const tx = -way * 0.78;
    near.put(2, IRON, [beam([tx - 0.085, 0], [tx - 0.06, 0.36], 0.013), beam([tx + 0.085, 0], [tx + 0.06, 0.36], 0.013), beam([tx - 0.08, 0.05], [tx + 0.062, 0.3], 0.006), beam([tx + 0.08, 0.05], [tx - 0.062, 0.3], 0.006), box(tx, 0.17, 0.15, 0.008)]);
    near.put(3, '#50757a', [lathe(tx, 0.34, [[0.03, 0], [0.095, 0.045], [0.095, 0.17]])]).put(4, '#38565c', [lathe(tx, 0.505, [[0.11, 0], [0, 0.07]]), box(tx, 0.43, 0.194, 0.008)]);
    lamps(near, [way * 0.86], 0.46);
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) {
      edge.put(2, '#8a4638', [box(k * 0.78, 0, 0.29, 0.1), box(k * 0.61, 0, 0.07, 0.17)]).put(3, '#d8c3a0', [box(k * 0.78, 0.094, 0.3, 0.014), box(k * 0.61, 0.165, 0.09, 0.016)]);
      // Coal on one side, cogs that wait for the workshop on the other.
      if (k === way) edge.put(4, '#3a343c', [bush(d, k * 0.8, 0, 0.07, 9, 0.75), bush(d, k * 0.88, 0, 0.045, 7, 0.75)]).put(5, '#5a5560', count(7, (n) => bush(d, k * (0.75 + n * 0.02), 0.012 + 0.018 * Math.abs(Math.sin(n * 1.7)), 0.012, 5)));
      else for (const [cx, r, c] of [[k * 0.8, 0.055, '#6d7a7c'], [k * 0.88, 0.036, '#a8764a']] as const) edge.put(4, c, [{ ring: line(48, (t, n) => { const a = t * Math.PI * 2; const q = r * (n % 6 < 3 ? 1 : 0.82); return [cx + q * Math.cos(a), r * 0.96 + q * Math.sin(a)] as [number, number]; }).slice(0, -1), holes: [circle(cx, r * 0.96, r * 0.3, 14)] }]).put(5, shift(c, 0.07), [{ ring: circle(cx, r * 0.96, r * 0.62, 22), holes: [circle(cx, r * 0.96, r * 0.46, 20)] }]);
      edge.put(3, shift('#8a4638', 0.05), count(8, (i) => box(k * (0.67 + (i % 4) * 0.075), 0.02 + Math.floor(i / 4) * 0.04, 0.04, 0.013)));
    }
    return {
      layers: [heaven(making, { clouds: 3 }), far.layer(-0.5), mid.layer(-0.43, 82), main.layer(-0.26, 81), yard.layer(-0.15, 80, -1), near.layer(0.04), edge.layer(0.53)],
      ground: ground(mood, '#9b8b7a', '#857a70', 0.35, 'stones', false, [{ colour: thin(mood.tone('#54433a', 0.06).top, 0.55), shapes: count(26, (n) => ({ ring: box(-0.98 + n * 0.078, -0.13, 0.034, 0.09) })) }, { colour: mood.tone('#9aa3ab', 0.08).top, shapes: [-0.115, -0.06].map((z) => ({ ring: box(0, z, 2, 0.012) })) }, ...pools(mood, [[way * 0.86, 0.07], [way * 0.46, -0.16]], 0.26)]),
      rows: rows({ back: { z: -0.19 }, middle: { z: -0.04 }, air: { on: () => 0.95 } }),
      fire: glow(mood, 0, 0.42, 0.04, 0.45, '#ff9f4a'),
    };
  },
};

/** A piece of wall that was left standing: a broken edge, and windows with only air in them. */
function remains(p: Pile, from: number, to: number, high: (t: number) => number, colour: string, floor: number, level = 2) {
  const { d } = p;
  const step = 0.032;
  const n = Math.round((to - from) / step);
  const tops = count(n, (k) => Math.max(0.04, high((k + 0.5) / n) + between(d, -0.035, 0.035)));
  // Here a step of whole stones, there a slope of broken ones.
  const crumbled = count(n, () => d() < 0.55);
  const over = (a: number, b: number) => Math.min(...tops.slice(Math.max(0, Math.floor((a - from) / step)), Math.ceil((b - from) / step)));
  const cols = Math.max(1, Math.round((to - from) / 0.16));
  const w = ((to - from) / cols) * 0.42;
  const spots = count(cols * 5, (k) => [from + ((k % cols) + 0.5) * ((to - from) / cols), 0.06 + Math.floor(k / cols) * floor] as const).filter(([x, y]) => over(x - w, x + w) > y + floor * 0.72);
  const holes = spots.map(([x, y]) => (y < 0.1 ? box(x, y, w, floor * 0.5) : arch(x, y, w, floor * 0.6, 8)));
  p.put(level, colour, [{ ring: [[from, 0], [to, 0], ...tops.map((h, k): Spot[] => { const [a, b] = [from + (k * (to - from)) / n, from + ((k + 1) * (to - from)) / n]; return k && k < n - 1 && crumbled[k] ? [[(a + b) / 2, h]] : [[b, h - (crumbled[k] ? 0.012 : 0)], [a, h]]; }).reverse().flat()], holes }]);
  p.put(level + 1, shift(colour, 0.06), [...spots.map(([x, y]) => box(x, y - 0.014, w * 1.35, 0.013)), ...count(Math.floor(tops.reduce((a, b) => Math.max(a, b)) / floor), (f) => (f + 1) * floor + 0.02).flatMap((y) => { const free = tops.findIndex((h) => h > y + 0.03); let till = free; while (till < n && tops[till] > y + 0.03) till++; return free < 0 || till - free < 3 ? [] : [box(from + ((free + till) / 2) * step, y, (till - free) * step - 0.004, 0.011)]; })]);
  p.put(level + 1, shift(colour, -0.07), count(Math.round((to - from) * 16), () => [between(d, from + 0.03, to - 0.03), between(d, 0.03, 0.5)] as const).filter(([x, y]) => over(x - 0.02, x + 0.02) > y + 0.03 && spots.every(([a, b]) => Math.abs(x - a) > w * 0.75 + 0.02 || y < b - 0.03 || y > b + floor * 0.64)).map(([x, y]) => box(x, y, between(d, 0.025, 0.04), 0.012)));
  return tops;
}
/** Fallen stones in a heap. */
export const rubble = (d: Dice, x: number, wide: number, high: number, many = 12): Ring[] => count(many, () => {
  const u = between(d, -1, 1);
  const r = between(d, 0.014, 0.032);
  const [cx, cy, a] = [x + (u * wide) / 2, Math.max(r * 0.5, high * (1 - Math.abs(u) ** 1.4) * d()), d() * 3];
  return count(5, (k) => [cx + Math.cos(a + k * 1.26) * r * between(d, 0.8, 1.15), Math.max(0, cy + Math.sin(a + k * 1.26) * r * 0.8)] as Spot);
});
/** A tree without leaves. */
export function bare(d: Dice, x: number, y: number, long: number, turn: number, thick: number, deep = 5): Ring[] {
  const end: Spot = [x + Math.sin(turn) * long, y + Math.cos(turn) * long];
  const twigs = deep ? count(deep > 3 ? 2 : 2 + Math.floor(d() * 1.4), (k) => bare(d, ...end, long * between(d, 0.62, 0.8), turn + (k - 0.5) * between(d, 0.7, 1.1), thick * 0.64, deep - 1)).flat() : [];
  return [rope([[x, y], end], thick, thick * 0.62), ...twigs];
}
/** Ivy that hangs down over an edge. */
export const ivy = (d: Dice, x: number, y: number, wide: number, long: number): Ring[] => count(Math.round(wide / 0.022), (k) => { const cx = x + (k + 0.5) * 0.022 - wide / 2; const down = long * between(d, 0.25, 1); return count(Math.max(1, Math.round(down / 0.022)), (n) => circle(cx + between(d, -0.007, 0.007), y - n * 0.022, between(d, 0.012, 0.018), 7)); }).flat();
const ruins: Place = {
  when: 'ruins: bombed houses, war, or old walls that fell down long ago',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [stone, dark] = pick(d, [['#d9b183', '#96604f'], ['#c98f68', '#7f5450'], ['#cdbd98', '#77737c']]);
    const far = new Pile(making, 0.56);
    remains(far, -0.88, -0.42, (t) => 0.5 - 0.25 * t + 0.1 * Math.sin(t * 9), dark, 0.16);
    remains(far, -0.3, 0.26, (t) => 0.26 + 0.26 * Math.abs(Math.sin(t * 4 + way)), stone, 0.16);
    remains(far, 0.36, 0.88, (t) => 0.3 + 0.32 * t * t + 0.05 * Math.sin(t * 11), dark, 0.16);
    // The green has come back between them.
    far.put(5, '#6f8f58', count(9, (n) => bush(d, -0.8 + n * 0.2 + between(d, -0.05, 0.05), 0.01, between(d, 0.06, 0.13), 8, 0.7)));
    const main = new Pile(making, 0.2);
    // What is left of a church: one great window, open to the sky.
    const gx = way * 0.4;
    const wall = (k: number): Spot[] => (k > 0 ? [[0.25, 0], [0.25, 0.3], [0.225, 0.31], [0.225, 0.42], [0.2, 0.44], [0.185, 0.54], [0.16, 0.6], [0.13, 0.62], [0.09, 0.74], [0.03, 0.82]] : [[-0.02, 0.84], [-0.05, 0.79], [-0.09, 0.75], [-0.13, 0.61], [-0.17, 0.57], [-0.19, 0.38], [-0.22, 0.34], [-0.23, 0.17], [-0.26, 0.13], [-0.26, 0]]);
    const pointed = (w: number, y: number, h: number): Ring => { const top = y + h; return [[gx - w / 2, y], [gx + w / 2, y], ...line(8, (t) => [gx + w / 2 - (w / 2) * t ** 1.7, top - w * 0.95 * (1 - t ** 0.9)] as [number, number]), ...line(8, (t) => [gx - (w / 2) * (1 - (1 - t) ** 1.7), top - w * 0.95 * (1 - (1 - t) ** 0.9)] as [number, number]).slice(1)]; };
    const [great, door] = [pointed(0.2, 0.25, 0.4), pointed(0.105, 0.001, 0.185)];
    main.put(2, stone, [{ ring: [...wall(1), ...wall(-1)].map(([x, y]) => [gx + way * x, y] as Spot), holes: [great, door] }]);
    main.put(3, shift(stone, 0.07), [{ ring: pointed(0.25, 0.235, 0.445), holes: [great] }, { ring: pointed(0.145, 0, 0.22), holes: [door] }, box(gx, 0.222, 0.3, 0.018), box(gx + way * 0.236, 0, 0.034, 0.29), box(gx - way * 0.225, 0, 0.034, 0.15)]);
    main.put(1.5, shift(stone, -0.12), [box(gx - 0.034, 0.25, 0.009, 0.23), box(gx + 0.034, 0.25, 0.009, 0.2), { ring: circle(gx, 0.51, 0.052, 24), holes: [circle(gx, 0.51, 0.041, 20)] }]);
    // Some of the coloured glass is still in it, and at night it glows as if somebody had lit the candles.
    const shard = (x: number, w: number, y: number, h: number): Ring => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h * between(d, 0.7, 1.1)], [x + w * between(d, -0.2, 0.2), y + h * between(d, 0.75, 1.25)], [x - w / 2, y + h * between(d, 0.7, 1.1)]];
    const petal = (n: number): Ring => { const a = n * (Math.PI / 4); const p = (r: number, t: number): Spot => [gx + Math.cos(a + t) * r, 0.51 + Math.sin(a + t) * r]; return [p(0.01, 0), p(0.042, -0.34), p(0.042, 0.34)]; };
    const panes: Ring[][] = [[], [], [], []];
    const lancets: readonly [number, number, number][] = [[-0.068, 0.056, 4], [0, 0.056, 2], [0.068, 0.056, 3]];
    lancets.forEach(([x, w, rows], c) => count(rows + (d() < 0.4 ? 1 : 0), (r) => panes[(c + r * 3 + (r > 1 ? 1 : 0)) % 4].push(r === rows ? shard(gx + x, w, 0.25 + r * 0.045, 0.034) : box(gx + x, 0.25 + r * 0.045, w, 0.041))));
    count(8, (n) => n).filter(() => d() < 0.8).forEach((n) => panes[n % 2 ? 0 : 2].push(petal(n)));
    ['#d6402f', '#2f86c8', '#f2b23a', '#3f9f63'].forEach((c, n) => main.lit(panes[n], 1, c, { tone: main.night ? { top: c, glow: 1.25 } : mood.bare(c, 0.05), ...(n === 2 && main.night && { shine: { at: [gx, 0.42], wide: 0.9, much: 0.5, colour: '#ffb35c' } }) }));
    if (main.night) main.lit([box(gx, 0, 0.13, 0.19)], 0, '#ff9d4d', { part: 'candle', tone: { top: '#7a3f34', low: '#ffbe62', high: 0.18, glow: 1.1 } });
    remains(main, way > 0 ? -0.9 : 0.24, way > 0 ? -0.24 : 0.9, (t) => { const u = way > 0 ? t : 1 - t; return 0.66 - 0.5 * u ** 1.4 + 0.07 * Math.sin(u * 14); }, shift(dark, 0.05), 0.19);
    main.put(4, '#6d8a45', [...ivy(d, gx + way * 0.19, 0.44, 0.09, 0.3), ...ivy(d, -way * 0.72, 0.5, 0.16, 0.26), ...ivy(d, -way * 0.44, 0.3, 0.1, 0.16)]);
    main.put(4, shift(stone, -0.02), rubble(d, way * 0.02, 0.36, 0.09, 22)).put(5, shift(stone, 0.06), rubble(d, way * -0.02, 0.26, 0.06, 12));
    birds(main, -way * 0.3, 0.86, 4, 0.026, '#2d2c34');
    // What was once a home: a bath, a chair, a door that stands by itself.
    const lost = new Pile(making, 0.13);
    const [dx, cx] = [-way * 0.09, way * 0.13];
    lost.put(3, '#8f6a4a', [{ ring: box(dx, 0, 0.115, 0.235), holes: [box(dx, 0, 0.088, 0.215)] }]).put(2.5, '#3f6a70', [[[dx - way * 0.044, 0.005], [dx + way * 0.028, -0.0], [dx + way * 0.028, 0.196], [dx - way * 0.044, 0.213]]]).put(3.2, '#588890', [[[dx - way * 0.034, 0.03], [dx + way * 0.018, 0.026], [dx + way * 0.018, 0.09], [dx - way * 0.034, 0.094]], [[dx - way * 0.034, 0.115], [dx + way * 0.018, 0.11], [dx + way * 0.018, 0.178], [dx - way * 0.034, 0.19]]]).put(3.4, '#d3a13a', [circle(dx + way * 0.02, 0.1, 0.005, 8)]);
    const chair = (all: readonly Spot[]): Ring => all.map(([u, v]) => [cx + way * (u * 0.93 - v * 0.2), 0.004 + v * 0.95 + u * 0.12] as const);
    lost.put(3, '#a8503c', [chair([[-0.045, 0.055], [0.045, 0.055], [0.045, 0.068], [-0.045, 0.068]])]).put(2.5, '#7a5436', [chair([[-0.045, 0], [-0.036, 0], [-0.036, 0.15], [-0.045, 0.15]]), chair([[0.034, 0.005], [0.043, 0.005], [0.043, 0.06], [0.034, 0.06]]), chair([[-0.047, 0.13], [-0.012, 0.128], [-0.012, 0.142], [-0.047, 0.146]])]).put(4, shift(stone, 0.02), rubble(d, cx + way * 0.1, 0.16, 0.035, 8)).put(4, shift(dark, 0.05), rubble(d, dx - way * 0.09, 0.14, 0.03, 7));
    const near = new Pile(making, 0.08);
    near.put(3, '#4a3a36', bare(d, -way * 0.72, 0, 0.17, way * 0.08, 0.042));
    remains(near, way > 0 ? 0.6 : -0.92, way > 0 ? 0.92 : -0.6, (t) => 0.12 + 0.26 * (way > 0 ? t : 1 - t), stone, 0.24);
    near.put(4, shift(stone, -0.05), [...rubble(d, way * 0.62, 0.26, 0.09, 12), ...rubble(d, -way * 0.72, 0.3, 0.05, 9)]).put(5, '#6d8a45', [...ivy(d, way * 0.84, 0.32, 0.12, 0.2), bush(d, -way * 0.84, 0.01, 0.07, 8, 0.7), bush(d, -way * 0.63, 0, 0.05, 7, 0.7)]);
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) edge.put(3, shift(stone, k * 0.03), rubble(d, k * 0.76, 0.34, 0.07, 14)).put(2, '#66803f', [...count(13, (n): Ring => { const x = k * (0.58 + n * 0.027); return [[x - 0.007, 0], [x + 0.007, 0], [x + between(d, -0.03, 0.03), between(d, 0.08, 0.15)]]; }), ...count(5, (n) => box(k * (0.6 + n * 0.062), 0, 0.005, 0.14 + 0.03 * Math.sin(n * 2.4 + k)))]);
    // Poppies.
    edge.put(4, '#d6402f', [-1, 1].flatMap((k) => count(5, (n) => { const [x, y] = [k * (0.6 + n * 0.062), 0.145 + 0.03 * Math.sin(n * 2.4 + k)]; return lathe(x, y - 0.008, [[0.006, 0], [0.021, 0.012], [0.02, 0.026], [0.009, 0.022], [0, 0.027]]); }))).put(5, '#33242b', [-1, 1].flatMap((k) => count(5, (n) => circle(k * (0.6 + n * 0.062), 0.147 + 0.03 * Math.sin(n * 2.4 + k), 0.005, 8))));
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 3, more: [range(making, 0.16, 0.36, '#8b9478')] }), far.layer(-0.47), main.layer(-0.29), lost.layer(-0.16, 80, -1), near.layer(0.04), edge.layer(0.53)],
      ground: ground(mood, '#a8a06a', '#94905f', 0.35, 'stones', false, [{ colour: thin(mood.tone(mood.weather === 'snow' ? SNOW : '#7f9650', 0.08).top, 0.5), shapes: [[-0.7, -0.1, 0.24], [0.62, 0.02, 0.28], [-0.2, 0.3, 0.17], [0.35, 0.5, 0.2], [-0.75, 0.52, 0.2], [0.08, -0.12, 0.13]].map(([a, b, r]) => ({ ring: line(26, (t) => { const q = t * Math.PI * 2; const w = r * (1 + 0.14 * Math.sin(q * 5 + a * 9) + 0.08 * Math.sin(q * 9)); return [a + w * Math.cos(q), b + w * 0.5 * Math.sin(q)] as [number, number]; }) })) }]),
      rows: rows({ back: { z: -0.2 }, air: { on: () => 0.98 } }),
      falls: mood.falls ?? 'dust',
      fire: glow(mood, gx * 0.8, 0.26, -0.02, 0.45),
    };
  },
};

/** A column: foot, shaft with grooves, and a capital. */
function column(p: Pile, x: number, y: number, high: number, wide: number, colour: string, level = 3) {
  const w = wide / 2;
  p.put(level, colour, [lathe(x, y, [[w * 1.35, 0], [w * 1.35, w * 0.5], [w * 1.1, w * 0.6], [w * 1.04, high * 0.4], [w * 0.86, high - w * 1.5], [w * 1.0, high - w * 1.3], [w * 1.45, high - w * 0.7], [w * 1.5, high - w * 0.1], [w * 1.5, high]])]);
  if (wide > 0.03) p.put(level + 1, shift(colour, -0.075), [-0.55, 0, 0.55].map((k) => [[x + k * w * 1.2 - w * 0.09, y + w * 0.9], [x + k * w * 1.2 + w * 0.09, y + w * 0.9], [x + k * w + w * 0.07, y + high - w * 1.9], [x + k * w - w * 0.07, y + high - w * 1.9]] as Spot[]));
}
/** A temple from the front, on its steps. */
function temple(p: Pile, x: number, y: number, wide: number, stone: string, roof: string) {
  const [s, h] = [wide * 0.035, wide * 0.42];
  p.put(3, stone, [0, 1, 2].map((k) => box(x, y + k * s, wide * (1.12 - k * 0.05), s + 0.002))).put(4, shift(stone, -0.06), [1, 2].map((k) => box(x, y + k * s - 0.002, wide * (1.17 - k * 0.05), 0.004)));
  const foot = y + 3 * s;
  p.put(0, '#5d4038', [box(x, foot, wide * 0.94, h)]).lit([box(x, foot, wide * 0.17, h * 0.78)], 1, '#ffb050').put(1, '#a8503c', [box(x - wide * 0.24, foot, wide * 0.26, h * 0.86), box(x + wide * 0.24, foot, wide * 0.26, h * 0.86)]);
  for (let n = 0; n < 6; n++) column(p, x + (n - 2.5) * wide * 0.178, foot, h, wide * 0.074, shift(stone, 0.03), 3);
  const top = foot + h;
  p.put(5, stone, [box(x, top - 0.002, wide * 1.02, wide * 0.075), [[x - wide * 0.55, top + wide * 0.072], [x + wide * 0.55, top + wide * 0.072], [x, top + wide * 0.27]]]).put(6, roof, [[[x - wide * 0.43, top + wide * 0.093], [x + wide * 0.43, top + wide * 0.093], [x, top + wide * 0.238]], ...count(9, (n) => box(x + (n - 4) * wide * 0.115, top + wide * 0.018, wide * 0.05, wide * 0.036))]).put(7, shift(stone, 0.05), [circle(x, top + wide * 0.145, wide * 0.036, 16), ...[-1, 1].map((k) => [[x + k * wide * 0.09, top + wide * 0.1], [x + k * wide * 0.27, top + wide * 0.1], [x + k * wide * 0.1, top + wide * 0.17]] as Spot[]), lathe(x, top + wide * 0.262, [[wide * 0.03, 0], [wide * 0.018, wide * 0.03], [0, wide * 0.075]])]);
}
const ANCIENT: Style = { walls: ['#efe0c0', '#e3c391', '#d9a47a', '#f3ead4'], roofs: ['#b9603f', '#a5523a'], trim: '#fbf2dc', doors: ['#2f5f73', '#8c3a2e', '#5b4a35'], tops: ['eaves', 'flat', 'eaves'], pane: 'plain', tile: 0.026, bricks: 2, shutters: 0.5, flowers: 0.3 };
/** A floor of mosaic in the middle of the square: a border of keys, and a sun. */
function meander(mood: Mood): Flat[] {
  const [red, pale] = ['#a8503c', '#f1e3c4'].map((c) => mood.tone(mood.weather === 'snow' ? blend(c, SNOW, 0.7) : c, 0.06).top);
  const [w, z0, z1] = [0.36, 0.0, 0.42];
  const frame = (o: number, t: number): Outline => ({ ring: box(0, z0 + o, 2 * (w - o), z1 - z0 - 2 * o), holes: [box(0, z0 + o + t, 2 * (w - o - t), z1 - z0 - 2 * (o + t))] });
  const key = (x: number, z: number): Ring[] => [box(x, z, 0.036, 0.008), box(x + 0.014, z, 0.008, 0.03), box(x - 0.002, z + 0.022, 0.026, 0.008), box(x - 0.012, z + 0.012, 0.008, 0.018)];
  return [{ colour: thin(pale, 0.6), shapes: [{ ring: box(0, z0, 2 * w, z1 - z0) }] }, { colour: thin(red, 0.6), shapes: [frame(0.0, 0.01), frame(0.052, 0.008), ...[z0 + 0.016, z1 - 0.046].flatMap((z) => count(13, (n) => key(-0.3 + n * 0.05, z)).flat().map((ring) => ({ ring }))), { ring: star(0, 0.21, 0.115, 12, 0.6).map(([x, z]) => [x, 0.21 + (z - 0.21) * 0.8] as const), holes: [circle(0, 0.21, 0.045, 20, 0.8)] }] }];
}
const ancientCity: Place = {
  when: 'outside in an ancient city: Greece, Rome, Troy: a temple on a hill, columns, the gods; indoors take "greek house"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const marble = pick(d, ['#efe2c6', '#e9d5b0', '#ece5d6']);
    const hill = (x: number) => 0.1 + 0.24 * (1 / (1 + Math.exp((Math.abs(x - way * 0.08) - 0.44) * 14)));
    const far = new Pile(making, 0.42);
    far.put(2, '#b3a472', [land(HALF, hill, 60)]).put(3, shift('#b3a472', 0.05), [land(HALF, (x) => hill(x) - 0.09 + 0.012 * Math.sin(x * 21), 60)]);
    const up = new Pile(making, 0.4);
    temple(up, way * 0.08, 0.33, 0.52, marble, pick(d, ['#b5523c', '#2f6a80', '#c99a3c']));
    // The holy way goes up the hill in steps, between low walls.
    up.put(5, shift(marble, -0.03), count(13, (n) => box(way * 0.08, 0.06 + n * 0.0205, 0.2 - n * 0.004, 0.0215))).put(6, shift(marble, -0.13), count(13, (n) => box(way * 0.08, 0.076 + n * 0.0205, 0.2 - n * 0.004, 0.005))).put(6, shift(marble, 0.03), [-1, 1].map((k) => [[way * 0.08 + k * 0.1, 0.06], [way * 0.08 + k * 0.125, 0.06], [way * 0.08 + k * 0.1, 0.34], [way * 0.08 + k * 0.075, 0.34]] as Spot[]));
    up.put(3, '#5f7348', [-0.36, -0.3, 0.33, 0.4, 0.47].map((x) => cypress(d, way * 0.08 + x, 0.26, between(d, 0.16, 0.24))));
    const main = new Pile(making, 0.2);
    const town = { floors: [1, 2], floor: 0.17, wide: [0.17, 0.25], chimney: false } as const;
    street(main, ANCIENT, -0.92, -0.3, { ...town });
    street(main, ANCIENT, 0.32, 0.92, { ...town });
    main.put(1, '#4f6b44', [-0.84, -0.56, 0.5, 0.78, 0.86].map((x) => cypress(d, x, 0, between(d, 0.4, 0.58))));
    // An aqueduct goes off to one side of the hill.
    const [qa, qb] = way > 0 ? [-0.9, -0.42] : [0.42, 0.9];
    far.put(1, shift(marble, -0.07), [{ ring: box((qa + qb) / 2, 0, qb - qa, 0.42), holes: count(6, (n) => arch(mix(qa, qb, (n + 0.5) / 6), 0.24, 0.056, 0.15, 10)) }]).put(1.5, marble, [box((qa + qb) / 2, 0.41, qb - qa + 0.01, 0.014), box((qa + qb) / 2, 0.215, qb - qa, 0.01)]);
    // Steps up to the temple.
    main.put(3, marble, count(6, (n) => box(0, n * 0.022, 0.5 - n * 0.045, 0.0235))).put(4, shift(marble, -0.08), count(6, (n) => box(0, n * 0.022 + 0.018, 0.5 - n * 0.045, 0.004)));
    // A god of marble on a plinth, a stall with a cloth over it, and laurel in pots.
    const square = new Pile(making, 0.14);
    const sx = -way * 0.2;
    const hero = (all: readonly Spot[]): Ring => all.map(([u, v]) => [sx + way * u * 0.2, 0.09 + v * 0.2] as const);
    square.put(3, shift(marble, -0.06), [box(sx, 0.012, 0.1, 0.07)]).put(4, marble, [box(sx, 0, 0.13, 0.016), box(sx, 0.078, 0.12, 0.013)]).put(5, '#b5603f', [box(sx, 0.035, 0.06, 0.02)]);
    square.put(3, shift(marble, 0.04), [hero([[-0.13, 0], [-0.03, 0], [-0.01, 0.3], [0.04, 0], [0.14, 0], [0.12, 0.34], [0.13, 0.5], [0.12, 0.7], [0.17, 0.78], [0.36, 0.92], [0.42, 1.04], [0.38, 1.06], [0.3, 0.98], [0.12, 0.88], [0.05, 0.9], [0.06, 0.94], [0.09, 0.98], [0.08, 1.1], [0.0, 1.13], [-0.07, 1.08], [-0.06, 0.96], [-0.04, 0.9], [-0.14, 0.86], [-0.2, 0.7], [-0.2, 0.5], [-0.15, 0.44], [-0.14, 0.3]])]).put(2, '#cf9f45', [beam(hero([[0.4, 0.2]])[0] as Spot, hero([[0.39, 1.3]])[0] as Spot, 0.006)]).put(4, shift(marble, -0.08), [hero([[-0.12, 0.84], [-0.06, 0.86], [0.13, 0.52], [0.13, 0.4], [-0.16, 0.42]])]);
    const tx = way * 0.21;
    square.put(2, '#7a5436', [-1, 1].map((k) => box(tx + k * 0.088, 0, 0.01, 0.18))).put(3, '#a8764a', [box(tx, 0, 0.17, 0.064)]).put(3.5, '#8a5e38', [box(tx, 0.03, 0.17, 0.005)]);
    for (const [n, c] of ['#6d4a6a', '#d98a3a', '#73995b'].entries()) square.put(4, c, count(3, (q) => circle(tx + (n - 1) * 0.055 + (q - 1) * 0.014, 0.07 + (q === 1 ? 0.009 : 0), 0.0095, 9)));
    square.put(5, '#a8322d', [[[tx - 0.105, 0.16], ...line(12, (t) => [tx - 0.105 + 0.21 * t, 0.158 - 0.012 * Math.abs(Math.sin(t * Math.PI * 5))] as [number, number]), [tx + 0.105, 0.16], [tx + 0.09, 0.205], [tx - 0.09, 0.205]]]).put(6, '#e3cfa6', [-0.06, 0, 0.06].map((q) => [[tx + q - 0.012, 0.158], [tx + q + 0.012, 0.158], [tx + q * 0.86 + 0.01, 0.206], [tx + q * 0.86 - 0.01, 0.206]] as Spot[]), { thick: 0.003 });
    const near = new Pile(making, 0.05);
    // Two pairs of columns, as the sides of the stage.
    for (const k of [-1, 1]) {
      for (const x of [0.62, 0.84]) column(near, k * x, 0, 0.5, 0.062, marble, 3);
      near.put(5, marble, [box(k * 0.73, 0.5, 0.36, 0.05)]).put(6, shift(marble, 0.04), [box(k * 0.73, 0.546, 0.39, 0.018)]).put(6, '#b5603f', count(7, (n) => box(k * 0.73 + (n - 3) * 0.048, 0.512, 0.018, 0.024)));
    }
    if (d() < 0.6) near.put(7, '#5f7a45', ivy(d, way * 0.86, 0.55, 0.11, 0.2));
    for (const k of [-1, 1]) {
      const x = k * 0.45;
      near.put(3, '#8a6a4a', [lathe(x, 0, [[0.03, 0], [0.008, 0.03], [0.008, 0.17], [0.036, 0.2], [0.04, 0.212]])]);
      if (near.night) near.put(2, '#ffab45', [lathe(x, 0.205, [[0.02, 0], [0.028, 0.02], [0.012, 0.052], [0, 0.085]])], { part: `flame${k}`, tone: { top: '#ffb14a', glow: 1.5 }, move: { how: 'rock', far: 0.08, takes: 1.1 + (k > 0 ? 0.2 : 0), about: [x, 0.2] }, shine: { at: [x, 0.24], wide: 0.75, much: 0.6, colour: '#ff9f45' } });
    }
    const edge = new Pile(making, 0);
    const jar = (x: number, h: number, c: string) => edge.put(3, c, [lathe(x, 0, [[h * 0.1, 0], [h * 0.14, h * 0.05], [h * 0.32, h * 0.42], [h * 0.3, h * 0.6], [h * 0.11, h * 0.74], [h * 0.1, h * 0.9], [h * 0.17, h]])]).put(2, c, [-1, 1].map((k) => rope([[x + k * h * 0.12, h * 0.9], [x + k * h * 0.31, h * 0.84], [x + k * h * 0.29, h * 0.6]], h * 0.055))).put(4, '#332a2c', [box(x, h * 0.44, h * 0.61, h * 0.035), box(x, h * 0.56, h * 0.58, h * 0.03)]);
    jar(way * 0.72, 0.2, '#c0673f');
    jar(way * 0.85, 0.14, '#d39a5c');
    shrub(edge, -way * 0.84, 0.02, 0.09, '#6f8a52', 0);
    // A capital that fell long ago, with a cat on it.
    const fx = -way * 0.7;
    edge.put(3, marble, [lathe(fx, 0, [[0.05, 0], [0.055, 0.035], [0.075, 0.052], [0.08, 0.075]])]).put(4, shift(marble, -0.09), [-0.6, -0.2, 0.2, 0.6].map((k) => box(fx + k * 0.05, 0.004, 0.006, 0.03))).put(4, shift(marble, 0.05), [box(fx, 0.064, 0.17, 0.014), ...[-1, 1].map((k) => ({ ring: circle(fx + k * 0.062, 0.046, 0.018, 14), holes: [circle(fx + k * 0.062, 0.046, 0.007, 10)] }))]);
    cat(edge, fx, 0.077, 0.095, way, '#b8703a', 5);
    if (mood.weather !== 'snow') edge.put(5, '#cf4632', count(5, (n) => circle(way * (0.6 + n * 0.017), 0.045 + 0.025 * Math.abs(Math.sin(n * 2)), 0.01, 9))).put(2, '#73995b', count(9, (n) => leaf(way * (0.59 + n * 0.011), 0, between(d, 0.04, 0.07), between(d, 1.2, 1.95))));
    return {
      layers: [heaven(making, { more: [range(making, 0.24, 0.46, '#7f93a0', 1.5)] }), far.layer(-0.49), up.layer(-0.46), main.layer(-0.29), square.layer(-0.16, 80, -1), near.layer(0.03), edge.layer(0.53)],
      ground: ground(mood, '#d9c193', '#bfa878', 0.35, 'stones', false, [...meander(mood), ...pools(mood, [[-0.45, 0.08], [0.45, 0.08]], 0.26)]),
      rows: rows({ back: { z: -0.19, taken: [[-0.32, 0.32]] } }),
      fire: glow(mood, 0, 0.42, 0.05, 0.5, '#ff9f4a'),
    };
  },
};

/** An arch with a point. */
export const ogive = (x: number, y: number, w: number, h: number): Ring => lathe(x, y, [[w / 2, 0], [w / 2, h - w * 0.85], ...line(7, (t) => [(w / 2) * Math.cos((t * Math.PI) / 2) ** 0.8, h - w * 0.85 * (1 - t ** 1.25)] as [number, number]).slice(1, -1), [0, h]]);
/** An onion or a half ball on a drum, with a gold point. */
export function dome(p: Pile, x: number, y: number, r: number, colour: string, level = 4, onion = 0.12, more: Partial<Card> = {}) {
  const at = line(12, (t) => { const a = -0.25 + t * (Math.PI / 2 + 0.25); return [r * Math.cos(a) * (1 + (a < 0.5 ? onion * 0.4 : 0)), r * (0.25 + Math.sin(a) * (1 + onion))] as [number, number]; }).slice(0, -1);
  const top = r * (1.3 + onion * 2.4);
  p.put(level, p.open(colour, 0.5), [lathe(x, y, [...at, [0, top]])], more);
  p.put(level + 1, shift(colour, 0.07), [-0.5, 0, 0.5].map((k) => rope(line(7, (t) => [x + k * r * 1.1 * Math.cos(t * 1.45), y + r * (0.12 + 1.1 * Math.sin(t * 1.45))] as [number, number]), r * 0.05, r * 0.02)), more);
  p.put(level + 1, '#d9a63f', [lathe(x, y + top - 0.012, [[0.005, 0], [0.005, 0.02], [0.012, 0.03], [0.004, 0.042], [0, 0.075]])], more);
}
function minaret(p: Pile, x: number, y: number, high: number, colour: string, cap: string) {
  const w = 0.021;
  p.put(2, colour, [lathe(x, y, [[w * 1.3, 0], [w * 1.3, high * 0.16], [w, high * 0.18], [w * 0.92, high * 0.58], [w * 0.74, high * 0.6], [w * 0.7, high * 0.82]])]).put(3, shift(colour, 0.06), [0.58, 0.8].map((k) => lathe(x, y + high * k - 0.016, [[w * 0.9, 0], [w * 1.75, 0.014], [w * 1.75, 0.03]]))).put(4, cap, [lathe(x, y + high * 0.82, [[w * 0.98, 0], [w * 0.7, high * 0.06], [0, high * 0.18]])]);
  p.lit([ogive(x, y + high * 0.67, 0.012, 0.045)], 3);
}
/** A roof that swings up at its corners. */
export const swoop = (x: number, y: number, wide: number, high: number, ridge = 0.3): Ring => { const w = wide / 2; return lathe(x, y, [[w * 0.62, 0], [w * 0.86, high * 0.04], [w * 1.0, high * 0.24], [w * 0.985, high * 0.34], ...line(6, (t) => [w * mix(0.9, ridge, t ** 0.62), high * mix(0.32, 1, t ** 1.35)] as [number, number]).slice(1)]); };
/** Lanterns on a string. */
function lanterns(p: Pile, a: Spot, b: Spot, deep: number, n: number, colour: string, level = 7) {
  p.put(level, IRON, [rope(sag(a, b, deep), 0.004)]);
  const all = sag(a, b, deep, n + 1).slice(1, -1);
  p.lit(all.map(([x, y]) => circle(x, y - 0.034, 0.024, 16, 0.86)), level + 1, colour, { part: 'lanterns', tone: p.night ? { top: colour, low: '#ffb85a', high: a[1] + 0.1, glow: 1.25 } : p.mood.tone(colour), ...(p.night && { shine: { at: [all[0][0], all[0][1] - 0.03], wide: 0.6, much: 0.35, colour: '#ff9a55' } }) });
  p.put(level + 1, '#d9a63f', all.flatMap(([x, y]) => [box(x, y - 0.014, 0.02, 0.006), box(x, y - 0.06, 0.02, 0.006), box(x, y - 0.075, 0.003, 0.016)]));
}
/** Tiles in the ground, in stars with eight points. */
function zellige(mood: Mood, blue: string): Flat[] {
  const paper = (c: string) => mood.tone(mood.weather === 'snow' ? blend(c, SNOW, 0.7) : c, 0.06).top;
  const at = (r: number, inner: number, points = 8, turn = 0): Ring => star(0, 0, r, points, inner).map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), 0.2 + 0.72 * (x * Math.sin(turn) + y * Math.cos(turn))] as const);
  return [
    { colour: thin(paper('#f1e3c4'), 0.65), shapes: [{ ring: circle(0, 0.2, 0.4, 48, 0.72) }] },
    { colour: thin(paper(blue), 0.65), shapes: [{ ring: circle(0, 0.2, 0.39, 48, 0.72), holes: [circle(0, 0.2, 0.37, 48, 0.72)] }, { ring: at(0.34, 0.72), holes: [at(0.29, 0.72)] }, { ring: at(0.16, 0.62), holes: [at(0.08, 0.62)] }] },
    { colour: thin(paper('#c4573a'), 0.6), shapes: count(8, (n) => { const a = ((n + 0.5) * Math.PI) / 4; return { ring: star(0.225 * Math.cos(a), 0.2 + 0.72 * 0.225 * Math.sin(a), 0.034, 4, 0.6) }; }) },
  ];
}
function domes(making: Making): Setting {
  const { d, mood } = making;
  const way = side(d);
  const [sand, blue] = pick(d, [['#e6c896', '#2f8a90'], ['#ead8b4', '#3a6f9c'], ['#dcb083', '#4f9a86']]);
  const far = new Pile(making, 0.42);
  // The great mosque.
  const x = way * 0.1;
  const arches = [-0.21, -0.105, 0.105, 0.21].map((k) => ogive(x + k, 0.05, 0.062, 0.17));
  far.put(0, '#3b3a4c', [box(x, 0, 0.56, 0.3)]).lit([box(x, 0, 0.14, 0.3), ...[-0.21, -0.105, 0.105, 0.21].map((k) => box(x + k, 0.045, 0.07, 0.18))], 1, '#ffbe62');
  far.put(2, sand, [{ ring: box(x, 0, 0.58, 0.32), holes: arches }]).put(3, shift(sand, 0.05), [{ ring: box(x, 0, 0.19, 0.4), holes: [ogive(x, 0, 0.13, 0.3)] }, box(x, 0.31, 0.6, 0.014)]).put(4, blue, [{ ring: ogive(x, 0, 0.16, 0.34), holes: [ogive(x, 0, 0.13, 0.3)] }, box(x, 0.372, 0.17, 0.012)]);
  far.put(1, sand, [box(x, 0.3, 0.32, 0.16), box(x - 0.215, 0.3, 0.1, 0.06), box(x + 0.215, 0.3, 0.1, 0.06)]).lit(count(5, (n) => ogive(x + (n - 2) * 0.055, 0.405, 0.022, 0.045)), 2);
  dome(far, x, 0.45, 0.165, blue, 2);
  dome(far, x - 0.215, 0.35, 0.052, blue, 3);
  dome(far, x + 0.215, 0.35, 0.052, blue, 3);
  for (const [k, h] of [[-0.35, 0.86], [0.35, 0.86], [-0.62, 0.62], [0.6, 0.66]]) minaret(far, x + k, 0, h, sand, blue);
  const main = new Pile(making, 0.18);
  const homes: Style = { walls: ['#e8cfa0', '#d69a68', '#f0e0c0', '#c98558'], roofs: [blue], trim: shift(sand, 0.08), doors: ['#2f6f78', '#8c3a2e', '#46507a'], tops: ['flat'], pane: 'round', shop: 0.5, shutters: 0.4, bricks: 1.4, flowers: 0.25 };
  // Houses climb behind each other, white and ochre.
  const rear = new Pile(making, 0.36);
  for (const k of [-1, 1]) street(rear, homes, k > 0 ? 0.36 : -0.9, k > 0 ? 0.9 : -0.36, { floors: [3, 3], floor: 0.145, wide: [0.15, 0.22], chimney: false, fine: false });
  dome(rear, way * 0.76, 0.42, 0.07, blue, 1);
  for (const k of [-1, 1]) street(main, homes, k > 0 ? 0.24 : -0.92, k > 0 ? 0.92 : -0.24, { floors: [1, 2], floor: 0.19, wide: [0.2, 0.28], chimney: false });
  dome(main, -way * 0.74, 0.34, 0.085, '#d8b06a', 1);
  dome(main, way * 0.52, 0.34, 0.065, blue, 1);
  // Carpets over the walls, cloth over the lane, and the stalls of the bazaar.
  const rug = (p: Pile, x: number, y: number, w: number, h: number, c: string, level = 7) => p.put(level, c, [box(x, y, w, h)]).put(level + 0.4, '#f1e3c4', [{ ring: box(x, y + h * 0.08, w * 0.84, h * 0.84), holes: [box(x, y + h * 0.12, w * 0.7, h * 0.76)] }, star(x, y + h * 0.5, w * 0.24, 4, 0.55), ...count(6, (n) => box(x + (n - 2.5) * w * 0.17, y - h * 0.07, w * 0.05, h * 0.07))], { thick: 0.003 }).put(level + 0.7, '#dfae3d', [star(x, y + h * 0.5, w * 0.11, 4, 0.55)], { thick: 0.003 });
  rug(main, -way * 0.34, 0.19, 0.085, 0.14, '#a8322d');
  rug(main, way * 0.66, 0.2, 0.08, 0.13, '#2f5f73');
  washing(main, [-way * 0.25, 0.33], [way * 0.25, 0.35], 0.03, 0.06, 7);
  const bazaar = new Pile(making, 0.13);
  stall(bazaar, -way * 0.22, 0.2, 0.24, '#c4573a', ['#dfae3d', '#a8322d', '#8c5a2c']);
  stall(bazaar, way * 0.24, 0.2, 0.23, blue, ['#d9762f', '#73995b', '#6d4a6a']);
  for (const [n, c] of ['#b5703a', '#c98a4a', '#d3a13a'].entries()) bazaar.put(4, c, [lathe(way * (0.02 + (n - 1) * 0.052), 0, [[0.012, 0], [0.024, 0.03], [0.018, 0.05], [0.009, 0.062], [0.014, 0.078 - n * 0.006]])]);
  const near = new Pile(making, 0.05);
  // A gate with a pointed arch on one side, palms on the other.
  const gx = way * 0.75;
  near.put(2, sand, [{ ring: battlement(gx - 0.17, gx + 0.17, 0.5, 0.026), holes: [ogive(gx, 0, 0.19, 0.38)] }]).put(3, blue, [{ ring: box(gx, 0, 0.27, 0.46), holes: [ogive(gx, 0, 0.21, 0.4)] }]).put(4, shift(sand, 0.08), [...count(7, (n) => star(gx + (n - 3) * 0.036, 0.432, 0.014, 4, 0.6)), ...[-1, 1].flatMap((k) => count(6, (n) => star(gx + k * 0.119, 0.05 + n * 0.062, 0.012, 4, 0.6)))]);
  palm(near, -way * 0.72, 0.6);
  palm(near, -way * 0.58, 0.44);
  lanterns(near, [-0.58, 0.56], [0.58, 0.56], 0.05, 9, pick(d, ['#f0a03c', '#e2703a']));
  const edge = new Pile(making, 0);
  // Baskets of spices, a pot of brass, and a cat.
  cat(edge, way * 0.535, 0, 0.1, way, '#b8703a', 5);
  for (const [n, c] of ['#d9552f', '#e5b23c', '#8c5a2c'].entries()) edge.put(2, c, [lathe(way * (0.65 + n * 0.105), 0.06, [[0.044, 0], [0, 0.05]])]).put(3, '#a87a4c', [lathe(way * (0.65 + n * 0.105), 0, [[0.036, 0], [0.05, 0.058], [0.05, 0.068]])]);
  edge.put(2, '#5f8a5a', [bush(d, -way * 0.8, 0.09, 0.06, 7), bush(d, -way * 0.66, 0.08, 0.05, 7)]).put(3, blue, [lathe(-way * 0.8, 0, [[0.03, 0], [0.05, 0.05], [0.042, 0.085]]), lathe(-way * 0.66, 0, [[0.025, 0], [0.042, 0.04], [0.036, 0.07]])]);
  return {
    layers: [heaven(making, { clouds: 1, more: [range(making, 0.14, 0.3, '#b08c6a', 0.9)] }), far.layer(-0.48), rear.layer(-0.38), main.layer(-0.28), bazaar.layer(-0.15, 80, -1), near.layer(0.03), edge.layer(0.53)],
    ground: ground(mood, '#dcb67f', '#c49f70', 0.35, 'sand', false, [...zellige(mood, blue), ...pools(mood, [[-0.22 * way, -0.08], [0.24 * way, -0.08]], 0.2)]),
    rows: rows({ back: { z: -0.19, taken: [[-0.36, 0.36]] } }),
    fire: glow(mood, 0, 0.42, 0.05, 0.5),
  };
}
export function palm(p: Pile, x: number, high: number, level = 3) {
  const { d } = p;
  const lean = between(d, -0.05, 0.05);
  const top: Spot = [x + lean, high * 0.78];
  p.put(level, '#8a6242', [rope(line(6, (t) => [x + lean * t * t, top[1] * t] as [number, number]), high * 0.055, high * 0.03)]);
  const leaf = (a: number, long: number): Ring => {
    const at = (t: number): Spot => [top[0] + Math.cos(a) * long * t, top[1] + Math.sin(a) * long * t - long * 0.62 * t * t];
    return [...line(8, (t) => at(t) as unknown as [number, number]), ...line(8, (t) => { const [u, v] = at(1 - t); return [u, v - long * 0.17 * Math.sin((1 - t) * Math.PI) ** 0.7 * (0.75 + 0.25 * (Math.round(t * 8) % 2))] as [number, number]; }).slice(1, -1)];
  };
  const move: Motion = { how: 'rock', far: 0.03, takes: 5, about: [...top], after: x * 5 };
  p.put(level + 1, '#4f7d4a', [-0.35, 0.5, 1.3, 2.0, 2.75, 3.45].map((a) => leaf(a, high * 0.36)), { part: `palm${x.toFixed(1)}`, move }).put(level + 2, '#6b9a55', [0.15, 0.95, 2.3, 3.05].map((a) => leaf(a, high * 0.32)), { part: `palm${x.toFixed(1)}`, move });
}
/** A pagoda: one roof above the other. */
function pagoda(p: Pile, x: number, y: number, tiers: number, wide: number, floor: number, wall: string, tiled: string, beamed: string) {
  const roof = p.open(tiled);
  for (let n = 0; n < tiers; n++) {
    const [w, foot] = [wide * (1 - n * 0.13), y + n * floor * 1.12];
    const holes = [-0.25, 0, 0.25].map((k) => box(x + k * w * 0.92, foot + floor * 0.12, w * 0.17, floor * 0.42));
    p.put(0, '#2d2530', [box(x, foot, w * 0.88, floor)]).lit(holes.filter(() => p.home(0.8)).map((r) => box((r[0][0] + r[1][0]) / 2, foot + floor * 0.11, w * 0.18, floor * 0.45)));
    p.put(2, wall, [{ ring: box(x, foot, w * 0.94, floor * 1.05), holes }]).put(3, beamed, [...[-0.46, -0.125, 0.125, 0.46].map((k) => box(x + k * w, foot, 0.011, floor * 0.66)), box(x, foot + floor * 0.6, w * 0.98, 0.012), box(x, foot + floor * 0.04, w * 1.04, 0.012)]);
    // A lattice in front of the paper windows, and a rail along every floor but the lowest.
    if (p.far < 0.5) p.put(2.6, '#54331f', holes.flatMap((r) => { const cx = (r[0][0] + r[1][0]) / 2; return [...[-0.25, 0.25].map((k) => box(cx + k * w * 0.17, foot + floor * 0.12, 0.0035, floor * 0.42)), ...[0.26, 0.4].map((v) => box(cx, foot + floor * v, w * 0.17, 0.0035))]; }), { thick: 0.003 });
    if (n && p.far < 0.5) p.put(3.4, shift(beamed, 0.05), [box(x, foot + floor * 0.17, w * 1.12, 0.006), ...count(9, (k) => box(x + (k / 8 - 0.5) * w * 1.1, foot + floor * 0.02, 0.005, floor * 0.16))]);
    const [rx, ry, rw, rh] = [x, foot + floor * 0.66, w * 1.62, floor * 0.52];
    p.put(4, roof, [swoop(rx, ry, rw, rh, 0.5)]).put(5, shift(roof, 0.07), [rope(line(10, (t) => { const u = (t - 0.5) * 2; return [x + u * w * 0.8, foot + floor * (0.68 + 0.14 * Math.abs(u) ** 3)] as [number, number]; }), 0.008), box(rx, ry + rh - 0.006, rw * 0.53, 0.011)]);
    // The ribs of the tiles run down to the edge, and little bells hang at the corners.
    if (p.far < 0.5) p.put(4.6, shift(roof, -0.07), count(11, (k) => { const u = (k - 5) / 5.4; return beam([rx + u * rw * 0.25, ry + rh * 0.94], [rx + u * rw * 0.44, ry + rh * (0.24 + 0.1 * u * u)], 0.004); }), { thick: 0.003 }).put(5, '#d3a13a', [-1, 1].map((k) => lathe(rx + k * rw * 0.47, ry + rh * 0.06, [[0.008, 0], [0.005, 0.012], [0.0015, 0.014], [0.0015, 0.024]])));
  }
  const top = y + tiers * floor * 1.12;
  p.put(5, '#d9a63f', [lathe(x, top, [[0.012, 0], [0.004, 0.02], [0.012, 0.035], [0.003, 0.05], [0.009, 0.066], [0, 0.12]])]);
}
/** A shop of wood with a deep roof: sliding windows of paper above, below a counter behind short curtains with a crest. */
function machiya(p: Pile, x: number, wide: number, floor: number, wood: string, tiled: string, cloth: string) {
  const { d } = p;
  const roof = p.open(tiled);
  const w = wide / 2;
  const upper = [-0.3, 0, 0.3].map((k) => box(x + k * wide, floor * 1.24, wide * 0.24, floor * 0.42));
  const lower = box(x, 0.012, wide * 0.86, floor * 0.74);
  p.put(0, '#2d2530', [box(x, 0, wide * 0.96, floor * 1.8)]).lit([...upper.filter(() => p.home(0.85)).map((r) => box((r[0][0] + r[1][0]) / 2, floor * 1.23, wide * 0.25, floor * 0.44)), ...(p.night || d() < 0.5 ? [lower] : [])], 1, '#ffcf80');
  p.put(2, wood, [{ ring: box(x, 0, wide, floor * 1.84), holes: [...upper, lower] }]);
  p.put(2.6, shift(wood, -0.09), [...upper.flatMap((r) => { const cx = (r[0][0] + r[1][0]) / 2; return [...[-0.33, 0, 0.33].map((k) => box(cx + k * wide * 0.24, floor * 1.24, 0.004, floor * 0.42)), ...[0.14, 0.28].map((v) => box(cx, floor * (1.24 + v), wide * 0.24, 0.004))]; }), ...count(9, (n) => box(x + wide * (0.09 + n * 0.042), 0.012, 0.004, floor * 0.74))], { thick: 0.004 });
  // Jars and bowls on the counter.
  p.put(3, '#a8764a', [box(x - wide * 0.2, 0, wide * 0.44, floor * 0.26)]).put(3.4, shift('#a8764a', 0.07), [box(x - wide * 0.2, floor * 0.245, wide * 0.48, floor * 0.04)]).put(3, '#5f8fae', count(4, (n) => lathe(x - wide * 0.35 + n * wide * 0.1, floor * 0.285, [[0.006, 0], [0.012, 0.012], [0.007, 0.022]])));
  const strips = 5;
  p.put(4, cloth, count(strips, (n) => box(x + (n - 2) * wide * 0.17, floor * 0.5, wide * 0.158, floor * 0.25)), { part: 'noren', move: { how: 'drift', far: 0.0025, takes: 3 } }).put(4.5, '#f1e3c4', count(strips, (n) => ({ ring: circle(x + (n - 2) * wide * 0.17, floor * 0.615, wide * 0.05, 14), holes: [circle(x + (n - 2) * wide * 0.17, floor * 0.615, wide * 0.026, 10)] })), { part: 'noren', move: { how: 'drift', far: 0.0025, takes: 3 }, thick: 0.003 });
  const eave = (y: number, out: number, high: number, level: number) => {
    const at = (u: number, t: number): Spot => [x + u * mix(w + out, w * 0.94, t), y + high * t + 0.022 * Math.abs(u) ** 5 * (1 - t)];
    p.put(level, roof, [[...line(12, (t) => [...at(2 * t - 1, 0)] as [number, number]), at(1, 1), at(-1, 1)]]).put(level + 0.4, shift(roof, -0.07), count(Math.round(wide / 0.024), (n, all = Math.round(wide / 0.024)) => { const u = ((n + 0.5) / all) * 2 - 1; return beam(at(u, 0.06), at(u, 0.96), 0.004); }), { thick: 0.003 }).put(level + 0.6, shift(roof, 0.07), [rope(line(12, (t) => [...at(2 * t - 1, 0.03)] as [number, number]), 0.0075)]);
  };
  eave(floor * 0.8, 0.028, floor * 0.24, 5);
  eave(floor * 1.78, 0.045, floor * 0.52, 5);
  p.put(6, shift(roof, 0.07), [box(x, floor * 2.29, wide * 0.98, 0.014), ...[-1, 1].map((k) => circle(x + k * w * 0.96, floor * 2.3, 0.013, 10))]);
}
/** A long narrow banner beside a shop, with crests. */
function banner(p: Pile, x: number, high: number, colour: string, level = 7) {
  const more = { part: `flag${x.toFixed(1)}`, move: { how: 'rock', far: 0.02, takes: 3.4 + (Math.abs(x) % 1), about: [x, high] } satisfies Motion as Motion };
  p.put(level, '#6b4632', [box(x - 0.029, 0, 0.007, high + 0.02), box(x, high, 0.062, 0.006)]).put(level, colour, [box(x, high * 0.32, 0.05, high * 0.68)], more).put(level + 0.4, '#f1e3c4', [0.86, 0.68, 0.5].map((v, n) => (n === 1 ? star(x, high * v, 0.016, 5, 0.5) : { ring: circle(x, high * v, 0.015, 14), holes: [circle(x, high * v, 0.0075, 10)] })), { ...more, thick: 0.003 });
}
function pagodas(making: Making): Setting {
  const { d, mood } = making;
  const way = side(d);
  const snow = mood.weather === 'snow';
  const [roof, red] = pick(d, [['#3f5a66', '#b8402f'], ['#4a4a5e', '#c25a35'], ['#3f6358', '#a8392f']]);
  const cream = '#f1e4c8';
  const hall = (p: Pile, x: number, wide: number, floor: number, y = 0, tiers = 1) => pagoda(p, x, y, tiers, wide, floor, cream, roof, red);
  const far = new Pile(making, 0.44);
  far.put(6, '#7f9668', [land(HALF, (x) => 0.07 + 0.03 * Math.sin(x * 4 + way))]).put(1, '#5f8052', count(8, (n) => bush(d, -0.8 + n * 0.23, 0.2, between(d, 0.06, 0.1), 8)));
  pagoda(far, way * 0.24, 0.05, 5, 0.25, 0.135, cream, roof, red);
  hall(far, -way * 0.1, 0.18, 0.15, 0.05);
  hall(far, -way * 0.36, 0.22, 0.15, 0.05, 2);
  hall(far, -way * 0.72, 0.2, 0.14, 0.05, 3);
  hall(far, way * 0.7, 0.22, 0.17, 0.05, 2);
  const pink = pick(d, ['#e8a0ae', '#f0b9b4', '#d9823f']);
  const main = new Pile(making, 0.18);
  // A street of shops, each with its own curtains and banner.
  const [indigo, rust, moss] = ['#2c4a63', '#a8432f', '#4f6f5a'];
  const woods = ['#8a5e42', '#a8764a', '#7a5040'];
  machiya(main, -way * 0.75, 0.33, 0.2, woods[0], roof, rust);
  machiya(main, -way * 0.38, 0.32, 0.185, woods[1], roof, indigo);
  machiya(main, way * 0.4, 0.3, 0.19, woods[2], roof, moss);
  machiya(main, way * 0.75, 0.33, 0.21, woods[1], roof, rust);
  banner(main, -way * 0.565, 0.3, red);
  banner(main, way * 0.575, 0.3, '#2f6470');
  // In the middle a red bridge over a pond, with lilies.
  const garden = new Pile(making, 0.13);
  const arc = (x: number) => 0.022 + 0.07 * Math.cos((x / 0.19) * (Math.PI / 2));
  const bow = (up: number, thick: number, level: number, c: string) => garden.put(level, c, [rope(line(18, (t) => [way * -0.03 + (t - 0.5) * 0.38, arc((t - 0.5) * 0.38) + up]), thick)]);
  bow(0, 0.02, 4, red);
  bow(0.06, 0.009, 4, shift(red, 0.05));
  bow(0.035, 0.005, 4, shift(red, 0.05));
  garden.put(5, red, count(7, (n) => { const x = (n / 6 - 0.5) * 0.37; return box(way * -0.03 + x, arc(x) - 0.004, 0.0095, 0.078); })).put(6, '#d3a13a', count(7, (n) => { const x = (n / 6 - 0.5) * 0.37; return circle(way * -0.03 + x, arc(x) + 0.077, 0.008, 8); }));
  garden.put(5, '#8f8a82', [-0.24, 0.24].map((k) => bush(d, way * -0.03 + k, 0, 0.035, 6, 0.8))).put(3, '#73995b', [-0.28, 0.29].map((k) => bush(d, way * -0.03 + k, 0.012, 0.045, 7)));
  const near = new Pile(making, 0.05);
  // A red gate over the way in, and an old tree in blossom.
  tree(near, -way * 0.77, 0, 0.62, pink, 3);
  const gx = way * 0.76;
  near.put(3, red, [lathe(gx - 0.105, 0, [[0.019, 0], [0.015, 0.42]]), lathe(gx + 0.105, 0, [[0.019, 0], [0.015, 0.42]]), box(gx, 0.33, 0.29, 0.024)]).put(4, '#2f2830', [box(gx - 0.105, 0, 0.046, 0.035), box(gx + 0.105, 0, 0.046, 0.035)]).put(4, red, [box(gx, 0.35, 0.026, 0.075)]).put(5, roof, [[[gx - 0.17, 0.46], ...line(10, (t) => { const u = (t - 0.5) * 2; return [gx + u * 0.15, 0.417 + 0.02 * u * u] as [number, number]; }), [gx + 0.17, 0.46], ...line(10, (t) => { const u = (0.5 - t) * 2; return [gx + u * 0.18, 0.448 + 0.03 * u * u] as [number, number]; })]]);
  // A rope of straw with folded paper.
  near.put(5, '#dcc48a', [rope(sag([gx - 0.09, 0.32], [gx + 0.09, 0.32], 0.02), 0.012)]).put(5.5, '#f6f0e0', [-0.045, 0, 0.045].map((k) => [[gx + k - 0.008, 0.3], [gx + k + 0.006, 0.3], [gx + k + 0.001, 0.282], [gx + k + 0.011, 0.282], [gx + k - 0.002, 0.25], [gx + k - 0.003, 0.274], [gx + k - 0.012, 0.275]] as Spot[]), { thick: 0.004 });
  lanterns(near, [-0.6, 0.57], [0.62, 0.57], 0.05, 9, '#e2482f');
  const edge = new Pile(making, 0);
  // A stone lantern, a pine that was cut into shape, and bamboo.
  const lx = way * 0.66;
  edge.put(3, '#a8a294', [lathe(lx, 0, [[0.045, 0], [0.045, 0.018], [0.018, 0.03], [0.018, 0.09], [0.04, 0.1], [0.04, 0.112]]), { ring: box(lx, 0.11, 0.06, 0.055), holes: [box(lx, 0.12, 0.034, 0.036)] }, swoop(lx, 0.158, 0.13, 0.05, 0.12), circle(lx, 0.212, 0.01, 10)]).lit([box(lx, 0.116, 0.044, 0.044)], 2, '#ffc566', { part: 'stone', ...(edge.night && { shine: { at: [lx, 0.14], wide: 0.6, much: 0.55, colour: '#ffb75e' } }) });
  edge.put(3, '#5a4032', [rope([[way * 0.86, 0], [way * 0.875, 0.06], [way * 0.83, 0.1], [way * 0.86, 0.16]], 0.018, 0.009)]);
  for (const [a, b, r] of [[0.87, 0.18, 0.045], [0.81, 0.12, 0.038], [0.9, 0.09, 0.035]]) edge.put(4, edge.open('#4f7447', 0.6), [[...line(14, (t) => [way * a + r * 1.25 * Math.cos(t * Math.PI), b + r * 0.72 * Math.sin(t * Math.PI) * (0.88 + 0.12 * Math.abs(Math.sin(t * 12.6)))] as [number, number])]]).put(4.5, edge.open('#73995b', 0.6), [[...line(12, (t) => [way * a - r * 0.1 + r * 0.8 * Math.cos(t * Math.PI), b + r * 0.24 + r * 0.42 * Math.sin(t * Math.PI)] as [number, number])]], { thick: 0.004 });
  edge.put(2, '#5f8a50', count(7, (n) => rope([[-way * (0.62 + n * 0.045), 0], [-way * (0.615 + n * 0.047), between(d, 0.17, 0.28)]], 0.012, 0.008))).put(2.6, '#8aac62', count(28, (n) => { const x = -way * (0.62 + (n % 7) * 0.045); return box(x, 0.03 + Math.floor(n / 7) * 0.045, 0.014, 0.004); }), { thick: 0.004 });
  edge.put(3, '#7fa65c', count(20, (n) => { const [x, y] = [-way * (0.61 + (n % 7) * 0.046), between(d, 0.09, 0.26)]; const k = n % 2 ? 1 : -1; return leaf(x, y, between(d, 0.045, 0.07), k > 0 ? between(d, -0.5, 0.3) : Math.PI + between(d, -0.3, 0.5)); }));
  const wet = mood.tone('#3d7f8e', 0.14).top;
  const pond = (k: number): Ring => line(30, (t) => { const a = t * Math.PI * 2; const r = k * (1 + 0.1 * Math.sin(a * 3 + 1)); return [way * -0.03 + 0.33 * r * Math.cos(a), -0.17 + 0.09 * r * Math.sin(a)]; });
  return {
    layers: [heaven(making, { clouds: 2, more: [range(making, 0.3, 0.62, '#6f8a96', 2)] }), far.layer(-0.47), main.layer(-0.29), garden.layer(-0.15, 80, -1), near.layer(0.04), edge.layer(0.53)],
    ground: ground(mood, '#b8ab90', '#a39a80', 0.35, 'stones', false, [...pavements(mood, [-0.36, 0.36], [-0.56, 0.56], -0.08, '#d3c6a4'), { colour: mood.tone(snow ? SNOW : '#8a9a62', 0.1).top, shapes: [{ ring: pond(1.3) }] }, { colour: wet, shapes: [{ ring: pond(1) }] }, { colour: thin(mood.low, 0.35), shapes: [-0.2, -0.05, 0.12].map((x) => ({ ring: box(x, -0.19 + Math.abs(x) * 0.2, 0.1, 0.007) })) }, ...pools(mood, [[lx, 0.55], [-way * 0.38, -0.2], [way * 0.75, -0.18]], 0.24)]),
    rows: rows({ back: { z: -0.21 } }),
    falls: mood.falls ?? (mood.dark < 0.3 && pink !== '#d9823f' ? 'petals' : undefined),
    fire: glow(mood, 0, 0.42, 0.05, 0.5, '#ff8f4a'),
  };
}
const easternCity: Place = {
  when: 'a city in China, Japan or Burma: pagodas and paper lanterns',
  make: (making) => pagodas(making),
};
const domed: Place = {
  when: 'a city with domes and minarets, in India, Arabia, Persia or North Africa; a bazaar',
  make: domes,
};

/** A palace on the water: rows of pointed windows with balconies. */
function palace(p: Pile, x: number, wide: number, floors: number, floor: number, wall: string, y: number) {
  const { d } = p;
  const pale = '#f6ead0';
  const n = Math.max(3, Math.round(wide / 0.062));
  const step = (wide - 0.03) / n;
  const [holes, frames]: [Ring[], Outline[]] = [[], []];
  p.put(0, GLASS, [box(x, y, wide - 0.02, floors * floor - 0.01)]);
  for (let f = 0; f < floors; f++)
    for (let c = 0; c < n; c++) {
      const [cx, cy] = [x - wide / 2 + 0.015 + (c + 0.5) * step, y + f * floor + (f ? 0.036 : 0)];
      const door = f === 0 && c === Math.floor(n / 2);
      if (f === 0 && !door && c % 2) continue;
      const [w, h] = [step * (door ? 0.85 : 0.6), floor * (door ? 0.8 : 0.66)];
      const hole = ogive(cx, cy + (f || door ? 0 : floor * 0.2), w, h * (f || door ? 1 : 0.75));
      holes.push(hole);
      frames.push({ ring: ogive(cx, hole[0][1] - 0.001, w * 1.42, h * (f || door ? 1 : 0.75) + w * 0.26), holes: [hole] });
      if (d() < (p.night ? 0.66 : 0.25)) p.lit([box(cx, hole[0][1], w * 1.15, h * (f || door ? 1 : 0.75))]);
    }
  p.put(2, wall, [{ ring: box(x, y, wide, floors * floor), holes }]).put(3, pale, frames);
  for (let f = 1; f < floors; f++) p.put(4, pale, [box(x, y + f * floor + 0.008, wide * 0.8, 0.007), box(x, y + f * floor + 0.034, wide * 0.8, 0.006), ...count(Math.round(wide / 0.02), (k) => box(x - wide * 0.38 + (k * wide * 0.76) / (Math.round(wide / 0.02) - 1), y + f * floor + 0.012, 0.005, 0.024))]);
  const top = y + floors * floor;
  p.put(4, pale, [box(x, top - 0.012, wide + 0.016, 0.018)]);
  if (d() < 0.5) p.put(3, pale, count(n * 2, (k) => lathe(x - wide / 2 + ((k + 0.5) * wide) / (n * 2), top, [[0.011, 0], [0.004, 0.014], [0.008, 0.022], [0, 0.042]])));
  else p.put(3, '#b5583c', [[[x - wide / 2 - 0.012, top], [x + wide / 2 + 0.012, top], [x + wide * 0.4, top + 0.055], [x - wide * 0.4, top + 0.055]]]);
}
/** A gondola, with its comb of iron at the bow. */
function gondola(p: Pile, x: number, y: number, long: number, way: number) {
  const at = (u: number, v: number): Spot => [x + way * u * long, y + v * long];
  const more = { part: 'gondola', move: { how: 'rock', far: 0.03, takes: 5, about: [x, y] } satisfies Motion as Motion };
  const under = line(12, (t) => at(-0.5 + t * 0.98, 0.075 * Math.abs(2 * t - 1) ** 2.4 * 2.2) as unknown as [number, number]);
  const over = line(12, (t) => at(0.5 - t, 0.075 + 0.085 * Math.abs(1 - 2 * t) ** 3 * 2) as unknown as [number, number]);
  p.put(3, '#26242e', [[...under, ...over], [at(0.47, 0.2), at(0.52, 0.22), at(0.55, 0.36), at(0.5, 0.33), at(0.47, 0.26)], beam(at(-0.3, 0.1), at(0.02, -0.03), 0.006)], more);
  p.put(4, '#d9a63f', [rope(line(8, (t) => at(-0.4 + t * 0.8, 0.075 + 0.09 * Math.abs(2 * t - 1) ** 3) as unknown as [number, number]), 0.006)], more).put(2, '#b8392f', [[at(-0.12, 0.07), at(0.1, 0.07), at(0.1, 0.13), at(-0.06, 0.13), at(-0.12, 0.2)]], more);
  const [lx, ly] = at(0.36, 0.2);
  p.put(2, IRON, [box(lx, y + 0.06, 0.005, ly - y - 0.05)], more).lit([lathe(lx, ly, [[0.01, 0], [0.015, 0.02], [0.005, 0.034]])], 5, '#ffd27d', { ...more, ...(p.night && { shine: { at: [lx, ly + 0.015] as [number, number], wide: 0.6, much: 0.55, colour: '#ffbe66' } }) });
}
const CANAL: Style = { walls: ['#8f4a3b', '#e3d0aa', '#3f5a68', '#c4744f', '#6f3f3a', '#d9a860'], roofs: ['#54515a', '#8f4334'], trim: '#f4e9d0', doors: ['#23404a', '#2c4636', '#6e2430'], tops: ['neck', 'step', 'bell', 'neck', 'step', 'bell'], pane: 'cross', shutters: 0.15, bricks: 3, flowers: 0.25 };
/** What is the same in both: water between the houses and a quay in front, where people walk. */
function onWater(making: Making, back: Layer[], boats: Pile, near: Pile, edge: Pile, colour: string, stone: string, lights: Flat[] = []): Setting {
  const { mood } = making;
  const quay = new Pile(making, 0.05);
  blocks(quay, -0.93, 0.93, 0.055, stone);
  return {
    layers: [...back, water(making, -0.27, 0.07, colour, 0.24, 0), boats.layer(-0.21, 79, -1), water(making, -0.145, 0.07, shift(colour, 0.03), 0.14, 1.4), water(making, -0.045, 0.055, shift(colour, 0.06), 0.06, 2.6), quay.layer(0.02, 80, -1), near.layer(0.07), edge.layer(0.53)],
    ground: ground(mood, '#c3b094', shift(colour, -0.02), 0.2, 'stones', true, [{ colour: thin(mood.tone(mood.weather === 'snow' ? SNOW : '#e3d6bc', 0.05).top, 0.6), shapes: count(15, (n) => ({ ring: box(-0.9 + n * 0.128, 0.05, 0.12, 0.055) })) }, ...lights]),
    rows: rows({ back: { z: -0.03, tall: 0.24, far: 0.1 }, middle: { z: 0.1 }, front: { z: 0.31 } }),
    fire: glow(mood, 0, 0.42, 0.0, 0.5),
  };
}
function venice(making: Making): Setting {
  const { d } = making;
  const way = side(d);
  const rose = ['#d98e76', '#e8b46e', '#c4604f', '#f0dcb8', '#d99a4e'];
  const far = new Pile(making, 0.38);
  // The bell tower, and the white church with its great dome.
  const [bx, cx] = [-way * 0.2, way * 0.2];
  far.put(2, '#c0694f', [box(bx, 0, 0.1, 0.66)]).put(3, '#f3e6cc', [box(bx, 0.65, 0.115, 0.014), { ring: box(bx, 0.66, 0.1, 0.1), holes: [-0.027, 0, 0.027].map((k) => arch(bx + k, 0.672, 0.018, 0.07, 6)) }, box(bx, 0.758, 0.118, 0.014)]).put(4, '#5f8a80', [lathe(bx, 0.77, [[0.055, 0], [0, 0.2]])]).lit([box(bx, 0.665, 0.085, 0.09)]).put(5, '#d9a63f', [box(bx, 0.96, 0.006, 0.045)]).put(3, shift('#c0694f', -0.06), [box(bx - 0.022, 0.1, 0.008, 0.52), box(bx + 0.022, 0.1, 0.008, 0.52)]);
  far.put(2, '#f3e8d2', [box(cx, 0, 0.34, 0.27), box(cx, 0.26, 0.2, 0.12)]).lit(count(5, (n) => arch(cx + (n - 2) * 0.038, 0.29, 0.018, 0.06, 6)), 3).put(3, '#fffaf0', [box(cx, 0.265, 0.37, 0.013), box(cx, 0.375, 0.22, 0.012), { ring: arch(cx, 0, 0.16, 0.24, 12), holes: [arch(cx, 0, 0.12, 0.21, 12)] }]);
  dome(far, cx, 0.37, 0.1, '#a9bcc0', 4, 0.05);
  dome(far, cx + way * 0.15, 0.27, 0.045, '#a9bcc0', 3, 0.05);
  const main = new Pile(making, 0.22);
  const sides = (from: number, to: number) => { for (let x = from; x < to - 0.1; ) { const w = Math.min(to - x, between(d, 0.24, 0.32)); const all = to - x - w < 0.14 ? to - x : w; palace(main, x + all / 2, all - 0.008, d() < 0.55 ? 3 : 2, between(d, 0.165, 0.185), main.other(rose), 0.03); x += all; } };
  sides(-0.92, -0.3);
  sides(0.34, 0.92);
  // Washing between the houses and flowers on the balconies.
  washing(main, [-0.3, 0.33], [0.34, 0.36], 0.05, 0.06, 7);
  for (const x of [-0.78, -0.46, 0.48, 0.8]) main.flowers(x, 0.225, 0.13);
  main.put(1, '#5f7a4c', [bush(d, 0.0, 0.05, 0.13, 9, 0.8), cypress(d, -0.24, 0.02, 0.34), cypress(d, 0.27, 0.02, 0.28)]);
  const boats = new Pile(making, 0.14);
  gondola(boats, way * 0.24, 0.045, 0.66, -way);
  const poles = (p: Pile, all: readonly (readonly [number, number])[], colour: string) => all.forEach(([x, h]) => p.put(3, '#f6ead0', [box(x, 0, 0.024, h)]).put(4, colour, count(Math.floor(h / 0.05), (n): Ring => [[x - 0.012, n * 0.05 + 0.006], [x + 0.012, n * 0.05 + 0.024], [x + 0.012, n * 0.05 + 0.048], [x - 0.012, n * 0.05 + 0.03]])).put(5, '#d9a63f', [circle(x, h + 0.008, 0.015, 12)]));
  poles(boats, [[-way * 0.32, 0.27], [-way * 0.4, 0.22], [way * 0.68, 0.25]], '#2f5f8a');
  const near = new Pile(making, 0.04);
  lamps(near, [-0.66, 0.66], 0.48);
  pigeons(near, [[-way * 0.12, 0, 1], [-way * 0.05, 0, -1], [way * 0.14, 0, 1]], 0.05, '#7f8791', 5);
  const edge = new Pile(making, 0);
  poles(edge, [[way * 0.84, 0.26], [way * 0.74, 0.2]], '#b8392f');
  edge.put(3, '#c0673f', [lathe(-way * 0.78, 0, [[0.05, 0], [0.066, 0.07], [0.072, 0.075], [0.072, 0.09]])]).put(2, '#5f7f4c', [bush(d, -way * 0.78, 0.13, 0.075)]).put(3, '#e2707e', count(7, (n) => circle(-way * 0.78 + between(d, -0.055, 0.055), 0.12 + between(d, -0.02, 0.06), 0.012 + (n % 2) * 0.003, 9)));
  return onWater(making, [heaven(making, { clouds: 2 }), far.layer(-0.49), main.layer(-0.34)], boats, near, edge, pick(d, ['#3f8f94', '#4a8f86']), '#d9c8ab', pools(making.mood, [[-0.66, 0.12], [0.66, 0.12]], 0.26));
}
function amsterdam(making: Making): Setting {
  const { d } = making;
  const way = side(d);
  const far = new Pile(making, 0.52);
  street(far, CANAL, -0.9, 0.9, { floors: [3, 4], floor: 0.145, wide: [0.13, 0.18], fine: false });
  church(far, way * 0.12, 0.16, 0.86, '#c9a487', '#5f7a78', way);
  const main = new Pile(making, 0.24);
  const narrow = { floors: [3, 3], floor: 0.165, wide: [0.17, 0.215], y: () => 0.03, chimney: false } as const;
  street(main, CANAL, -0.92, -0.26, narrow);
  street(main, CANAL, 0.28, 0.92, narrow);
  // Beams with a hook, to get the furniture in.
  for (const x of [-0.83, -0.62, 0.41, 0.6, 0.82]) main.put(8, '#4a3a34', [box(x, 0.6, 0.012, 0.045), box(x, 0.592, 0.022, 0.01)]);
  // A bridge with arches, and light in them.
  const boats = new Pile(making, 0.14);
  const deck = (x: number) => 0.1 + 0.075 * Math.cos((x * Math.PI) / 1.0);
  const spans = [-0.25, 0, 0.25].map((x) => arch(x, 0.0, x ? 0.17 : 0.2, x ? 0.105 : 0.135, 14));
  const profile = (up: number, half = 0.5): Ring => [[-half, 0], [half, 0], ...line(20, (t) => [half - t * 2 * half, deck(half - t * 2 * half) + up] as [number, number])];
  boats.put(2, '#9a5442', [{ ring: profile(0.012), holes: spans }]).put(3, '#efe0c0', [...spans.map((r, n) => { const [x, w, h] = [(n - 1) * 0.25, n === 1 ? 0.235 : 0.2, n === 1 ? 0.153 : 0.121]; return { ring: arch(x, 0, w, h, 14), holes: [r] }; }), rope(line(20, (t) => [-0.5 + t, deck(-0.5 + t) + 0.014] as [number, number]), 0.012)]);
  boats.put(3, IRON, [rope(line(20, (t) => [-0.5 + t, deck(-0.5 + t) + 0.07] as [number, number]), 0.006), ...count(17, (n) => box(-0.48 + n * 0.06, deck(-0.48 + n * 0.06) + 0.01, 0.005, 0.06))]);
  // Little lamps along the arches, as on winter nights.
  if (boats.night) boats.lit(spans.flatMap((r) => r.slice(2).filter((_, n) => n % 2 === 0).map(([x, y]) => circle(x, y, 0.0075, 8))), 4, '#ffe0a0');
  const boat = (x: number, long: number, colour: string) => {
    const more = { part: 'boats', move: { how: 'rock', far: 0.014, takes: 5.5, about: [0, 0.02] } satisfies Motion as Motion };
    boats.put(5, colour, [[[x - long / 2, 0.075], [x - long * 0.44, 0.0], [x + long * 0.42, 0.0], [x + long / 2, 0.085]]], more).put(6, CREAM, [[[x - long / 2, 0.066], [x + long * 0.495, 0.074], [x + long / 2, 0.088], [x - long / 2, 0.08]]], more).put(4, '#a8764a', [box(x - long * 0.08, 0.07, long * 0.46, 0.052)], more).lit(count(3, (n) => box(x - long * 0.08 + (n - 1) * long * 0.13, 0.085, long * 0.07, 0.022)), 5, LAMP, more);
  };
  boat(way * 0.68, 0.38, '#2f5a62');
  boat(-way * 0.72, 0.3, '#8c3a2e');
  const near = new Pile(making, 0.04);
  const green = pick(d, ['#7f9a4c', '#c9833a', '#8f9f52']);
  tree(near, way * 0.75, 0, 0.6, green, 3);
  tree(near, -way * 0.78, 0, 0.5, green, 3);
  lamps(near, [-way * 0.56], 0.44);
  const edge = new Pile(making, 0);
  // A bicycle against the railing.
  const bx = way * 0.74;
  const wheel = (x: number): Outline => ({ ring: circle(x, 0.055, 0.055, 26), holes: [circle(x, 0.055, 0.047, 24)] });
  const rail = (k: number) => [box(k * 0.75, 0.15, 0.36, 0.011), ...count(4, (n) => lathe(k * (0.58 + n * 0.113), 0, [[0.009, 0], [0.009, 0.15], [0.014, 0.165], [0, 0.182]])), box(k * 0.75, 0.075, 0.36, 0.006)];
  edge.put(2, '#3a5a50', [...rail(1), ...rail(-1)]).put(4, '#24242e', [wheel(bx - 0.08), wheel(bx + 0.085)]);
  const [saddle, front, pedal, hub, fork]: Spot[] = [[bx - 0.028, 0.125], [bx + 0.06, 0.128], [bx, 0.05], [bx - 0.08, 0.055], [bx + 0.085, 0.055]];
  edge.put(5, pick(d, ['#b8392f', '#2f6f74', '#24242e']), [beam(saddle, pedal, 0.009), beam([bx - 0.02, 0.112], front, 0.009), beam(pedal, front, 0.009), beam(pedal, hub, 0.008), beam(saddle, hub, 0.007), beam([bx + 0.055, 0.155], fork, 0.008)]).put(6, IRON, [box(bx - 0.032, 0.128, 0.044, 0.011), beam([bx + 0.055, 0.155], [bx + 0.022, 0.163], 0.008), ...count(4, (n) => box(bx - 0.08 + (n % 2) * 0.165, 0.055, 0.0025, 0.0025)), circle(...pedal, 0.013, 12)]);
  edge.put(3, '#b98656', [box(-bx, 0.075, 0.19, 0.045)]).put(2, '#5f8a4c', [bush(d, -bx, 0.13, 0.06, 9, 0.6)]).put(4, pick(d, ['#e0503f', '#f0b83f', '#e68aa0']), count(7, (n) => lathe(-bx + (n - 3) * 0.026, 0.135 + (n % 2) * 0.018, [[0.006, 0], [0.011, 0.012], [0.009, 0.024], [0, 0.017]])));
  return onWater(making, [heaven(making, { clouds: 1 }), far.layer(-0.48), main.layer(-0.34)], boats, near, edge, pick(d, ['#4a7f86', '#4f7a72']), '#a98672', pools(making.mood, [[-way * 0.56, 0.12]], 0.28));
}
const canal: Place = {
  when: 'a city with canals, tall brick houses and bicycles, such as Amsterdam or Copenhagen',
  make: amsterdam,
};
const lagoon: Place = {
  when: 'Venice: palaces on the water, gondolas',
  make: venice,
};

const bridge: Place = {
  when: 'a great bridge over a wide river, with a town on the far bank; a crossing, a parting',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const hung = d() < 0.5;
    const river = pick(d, ['#2f7f9f', '#2f8590', '#3f7a9a']);
    const far = new Pile(making, 0.68);
    const bank: Style = { ...(hung ? TERRACE : VILLAGE), shop: 0 };
    street(far, bank, -0.9, 0.9, { floors: [1, 3], floor: 0.12, wide: [0.13, 0.21], y: () => 0.05, fine: false });
    church(far, -way * 0.2, 0.05, 0.72, '#dcc6a2', '#5f7f7c', way);
    dome(far, way * 0.42, 0.36, 0.085, '#6f9a92', 1);
    far.put(1, '#dcc6a2', [box(way * 0.42, 0.05, 0.16, 0.33)]).put(6, '#8f8f7c', [box(0, 0, 1.84, 0.062)]);
    const span = new Pile(making, 0.17);
    const deck = hung ? 0.25 : 0.2;
    if (hung) {
      // Two towers of stone with pointed arches, and cables like a harp.
      const stone = pick(d, ['#b58f72', '#a9a092', '#a8674f']);
      const [tx, high] = [0.5, 0.82];
      for (const k of [-1, 1]) {
        const x = k * tx;
        const gates = [-1, 1].map((q) => ogive(x + q * 0.045, deck + 0.02, 0.06, 0.32));
        span.put(3, stone, [{ ring: lathe(x, 0, [[0.125, 0], [0.125, 0.08], [0.11, 0.09], [0.105, high]]), holes: gates }]).put(4, shift(stone, 0.06), [box(x, high - 0.045, 0.235, 0.018), box(x, high - 0.004, 0.25, 0.026), box(x, 0.075, 0.262, 0.018), ...gates.map((g, n) => ({ ring: ogive(x + (n ? 0.045 : -0.045), deck + 0.02, 0.076, 0.337), holes: [g] }))]);
        pennant(span, x, high + 0.02, '#b8392f', 0.8);
      }
      const low = deck + 0.055;
      const cables = [sag([-tx, high], [tx, high], high - low, 26), sag([tx, high], [1.42, high], high - low, 26).filter(([x]) => x < 0.925), sag([-1.42, high], [-tx, high], high - low, 26).filter(([x]) => x > -0.925)];
      span.put(5, '#5a4a48', [...cables.map((c) => rope(c, 0.011)), ...cables.flatMap((c) => c.slice(1).filter(([x, y]) => y > low + 0.01 && Math.abs(Math.abs(x) - tx) > 0.1).map(([x, y]) => box(x, deck, 0.003, y - deck)))]);
      span.put(6, '#7a4a3e', [box(0, deck - 0.03, 1.86, 0.035)]).put(7, '#d9b98c', [box(0, deck - 0.002, 1.86, 0.008), box(0, deck + 0.035, 1.86, 0.005), ...count(47, (n) => box(-0.92 + n * 0.04, deck, 0.0035, 0.036))]);
      span.put(5, '#5a4a48', count(23, (n): Ring => (n % 2 ? beam([-0.9 + n * 0.08, deck - 0.062], [-0.82 + n * 0.08, deck - 0.03], 0.005) : beam([-0.9 + n * 0.08, deck - 0.03], [-0.82 + n * 0.08, deck - 0.062], 0.005)))).put(5, '#7a4a3e', [box(0, deck - 0.067, 1.86, 0.008)]);
      if (span.night) span.lit(cables.flat().filter((_, n) => n % 2 === 0).map(([x, y]) => circle(x, y, 0.0075, 8)), 7, '#ffe6b0');
    } else {
      // Old arches of stone, with a tower at either end.
      const stone = pick(d, ['#c2aa86', '#b59a80', '#b0a592']);
      const n = 5;
      const w = 1.86 / n;
      const holes = count(n, (k) => arch((k - (n - 1) / 2) * w, 0, w * 0.76, deck - 0.035, 18));
      span.put(3, stone, [{ ring: box(0, 0, 1.86, deck + 0.012), holes }]).put(4, shift(stone, 0.06), [box(0, deck + 0.004, 1.86, 0.016), ...holes.map((h, k) => ({ ring: arch((k - (n - 1) / 2) * w, 0, w * 0.84, deck - 0.02, 18), holes: [h] }))]);
      span.put(5, shift(stone, -0.05), count(n - 1, (k) => lathe((k - (n - 2) / 2) * w, 0, [[0.05, 0], [0.05, 0.055], [0.022, 0.1], [0.022, deck + 0.014]])));
      span.put(2, shift(stone, -0.03), [battlement(-0.93, 0.93, deck + 0.04, 0.0145, deck)]);
      for (const k of [-1, 1]) {
        const x = k * 0.72;
        const gate = ogive(x, deck + 0.01, 0.085, 0.14);
        span.put(0, '#3a2f35', [box(x, deck, 0.1, 0.16)]).put(3, stone, [{ ring: box(x, deck, 0.17, 0.34), holes: [gate, arch(x - 0.035, deck + 0.21, 0.026, 0.06, 6), arch(x + 0.035, deck + 0.21, 0.026, 0.06, 6)] }]).lit([box(x, deck + 0.2, 0.12, 0.08)], 1);
        span.put(4, shift(stone, 0.06), [box(x, deck + 0.17, 0.185, 0.012), box(x, deck + 0.335, 0.2, 0.018)]).put(4, '#5a4f5c', [lathe(x, deck + 0.352, [[0.105, 0], [0.05, 0.13], [0.03, 0.14], [0, 0.26]]), ...[-1, 1].map((q) => lathe(x + q * 0.085, deck + 0.335, [[0.018, 0], [0, 0.085]]))]);
      }
      lamps(span, [-0.37, -0.02, 0.33].map((x) => x + 0.02), 0.2, deck + 0.012);
    }
    // Somebody crosses, slowly.
    const cart = new Pile(making, 0.2);
    const cross = { part: 'cart', move: { how: 'drift', far: 0.23, takes: 40, after: d() * 40 } satisfies Motion as Motion };
    const cx = way * 0.46; // on one page: a card can't drive over the crease
    if (hung) cart.put(3, '#b8392f', [{ ring: box(cx, deck + 0.012, 0.19, 0.085), holes: count(5, (n) => box(cx + (n - 2) * 0.034, deck + 0.05, 0.024, 0.03)) }], cross).put(4, CREAM, [box(cx, deck + 0.036, 0.192, 0.007), box(cx, deck + 0.094, 0.2, 0.009)], cross).lit([box(cx, deck + 0.046, 0.175, 0.038)], 2, LAMP, cross).put(4, IRON, [-0.055, 0.055].map((x) => circle(cx + x, deck + 0.013, 0.013, 12)), cross);
    else cart.put(3, '#7a4a34', [[[cx - 0.06, deck + 0.05], [cx + 0.06, deck + 0.05], [cx + 0.07, deck + 0.085], [cx - 0.07, deck + 0.085]]], cross).put(2, '#d9b968', [hay(cx, deck + 0.08, 0.13)], cross).put(4, IRON, [{ ring: circle(cx, deck + 0.036, 0.03, 18), holes: [circle(cx, deck + 0.036, 0.023, 16)] }, box(cx, deck + 0.01, 0.004, 0.05), box(cx, deck + 0.034, 0.05, 0.004), beam([cx + 0.06, deck + 0.055], [cx + 0.12, deck + 0.05], 0.005)], cross).put(3, '#3f3036', [HORSE.map(([x, y]) => [cx + 0.16 + x * 0.115, deck + 0.012 + y * 0.115] as Spot)], cross);
    const near = new Pile(making, 0.05);
    near.put(2, '#7f9555', [land(HALF, (x) => 0.03 + 0.1 * Math.max(0, Math.abs(x) - 0.45))]).put(3, '#8a9a5a', count(40, (n) => { const x = (n % 2 ? 1 : -1) * between(d, 0.5, 0.91); return [[x - 0.007, 0.03], [x + 0.007, 0.03], [x + between(d, -0.02, 0.02), between(d, 0.09, 0.17)]] as Spot[]; }));
    tree(near, way * 0.8, 0.04, 0.5, '#7b9650', 4);
    const edge = new Pile(making, 0);
    for (const k of [-1, 1]) blocks(edge, k > 0 ? 0.54 : -0.92, k > 0 ? 0.92 : -0.54, 0.09, '#b0a48e');
    edge.put(1, '#5f8042', [bush(d, -way * 0.84, 0.1, 0.075), bush(d, way * 0.7, 0.08, 0.06)]);
    lamps(edge, [-way * 0.66], 0.44);
    // A bench to look at the river from, daisies, and a cat on the wall.
    if (mood.weather !== 'snow') edge.put(5, '#73995b', count(16, (n) => leaf((n % 2 ? 1 : -1) * between(d, 0.54, 0.9), 0, between(d, 0.03, 0.06), between(d, 1.1, 2)))).put(6, CREAM, count(9, (n) => circle((n % 2 ? 1 : -1) * between(d, 0.55, 0.9), between(d, 0.03, 0.06), 0.009, 8)));
    cat(edge, way * 0.82, 0.091, 0.1, -way, '#39323a', 5);
    const seat = new Pile(making, 0.06);
    const bx = -way * 0.3;
    seat.put(3, '#8a5e38', count(4, (n) => box(bx, 0.055 + n * 0.02 + (n > 0 ? 0.012 : 0), 0.21, 0.013))).put(2, IRON, [-1, 1].flatMap((k) => [box(bx + k * 0.085, 0, 0.01, 0.145), box(bx + k * 0.085, 0, 0.026, 0.007)]));
    const boat = new Pile(making, 0.1);
    sloop(boat, way * 0.2, 0.03, 0.3, way);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, more: [range(making, 0.2, 0.42, '#7f9486')] }), far.layer(-0.5), water(making, -0.39, 0.06, river, 0.36, 0), cart.layer(-0.29, 81), span.layer(-0.27, 81), water(making, -0.2, 0.07, river, 0.2, 1.3), boat.layer(-0.14, 80, -1), water(making, -0.09, 0.07, shift(river, 0.03), 0.1, 2.2), water(making, -0.0, 0.055, shift(river, 0.07), 0.04, 3.1), near.layer(0.07, 80, -1), seat.layer(0.1), edge.layer(0.53)],
      ground: ground(mood, '#a3a468', river, 0.25, 'grass', true, [{ colour: thin(mood.tone(mood.weather === 'snow' ? SNOW : '#e0cf9f', 0.05).top, 0.75), shapes: [{ ring: [...line(20, (t) => [-1 + 2 * t, 0.3 + 0.05 * Math.sin(t * 5 + 1)] as [number, number]), ...line(20, (t) => [1 - 2 * t, 0.44 + 0.05 * Math.sin((1 - t) * 5 + 1)] as [number, number])] }] }, ...pools(mood, [[-way * 0.66, 0.54]], 0.3)]),
      rows: rows({ back: { z: -0.045, on: () => 0.03, tall: 0.24 }, middle: { z: 0.12 }, front: { z: 0.31 }, air: { on: () => 0.95 } }),
      fire: glow(mood, 0, 0.42, 0.08, 0.4),
    };
  },
};
/** A load of hay. */
const hay = (x: number, y: number, wide: number): Ring => line(16, (t) => [x + (0.5 - t) * wide, y + wide * 0.42 * Math.sin(t * Math.PI) ** 0.6 * (0.9 + 0.1 * Math.abs(Math.sin(t * 16)))]);
/** A horse that walks to the right, one high. */
const HORSE: readonly Spot[] = [[-0.42, 0], [-0.34, 0], [-0.32, 0.24], [-0.24, 0.4], [0.14, 0.4], [0.16, 0.2], [0.22, 0], [0.3, 0], [0.26, 0.24], [0.28, 0.46], [0.36, 0.62], [0.44, 0.76], [0.56, 0.68], [0.62, 0.74], [0.5, 0.92], [0.42, 0.98], [0.4, 1.04], [0.36, 0.96], [0.2, 0.76], [0.1, 0.68], [-0.28, 0.7], [-0.4, 0.62], [-0.48, 0.3], [-0.52, 0.32], [-0.46, 0.66], [-0.42, 0.42], [-0.46, 0.24]];
/** A small boat with one sail. */
function sloop(p: Pile, x: number, y: number, size: number, way: number) {
  const at = (...all: Spot[]): Ring => all.map(([u, v]) => [x + way * u * size, y + v * size]);
  const more = { part: 'sloop', move: { how: 'rock', far: 0.04, takes: 4.6, about: [x, y] } satisfies Motion as Motion };
  p.put(3, '#a8432f', [at([-0.42, 0.16], [-0.32, 0], [0.32, 0], [0.5, 0.19])], more).put(4, CREAM, [at([-0.42, 0.15], [0.48, 0.175], [0.5, 0.2], [-0.43, 0.18])], more).put(1, '#5a4032', [at([-0.012, 0.1], [0.012, 0.1], [0.01, 1.12], [-0.01, 1.12])], more).put(2, '#f3e6c8', [at([-0.03, 0.28], [-0.03, 1.08], [-0.2, 0.75], [-0.42, 0.26]), at([0.04, 0.25], [0.42, 0.24], [0.26, 0.55], [0.04, 0.95])], more);
}

/* ---- Fields to play on ---- */

const BROOKLYN: Style = { walls: ['#a2553f', '#7f4038', '#b8785a', '#94493b'], roofs: ['#4a4a54'], trim: '#d9bf96', doors: ['#2e4650', '#4a3a34'], tops: ['flat'], pane: 'sash', shop: 0 };
const TERRACES: Style = { ...TERRACE, walls: ['#a65a46', '#8a4a40', '#b97a5a'], tops: ['eaves', 'gable'], shop: 0 };
const [CHALK, CLAY] = ['#fbf4e2', '#c98a58'];
/** A line on the ground, or a ring of it: x and z. */
const chalk = (points: readonly Spot[], wide = 0.011) => rope(points, wide);
const oval = (z: number, rx: number, rz: number, wide = 0.011, from = 0, to = 1) => rope(line(40, (t) => { const a = mix(from, to, t) * Math.PI * 2; return [rx * Math.cos(a), z + rz * Math.sin(a)]; }), wide);
/** Grass that was mown to and fro: bands from left to right, every other one lighter. */
const mown = (mood: Mood, colour: string, from: number, to: number, many: number, far = 0.05): Flat => ({ colour: mood.tone(shift(colour, 0.035), far).top, shapes: count(many, (k) => ({ ring: [[-1, mix(from, to, k / many)], [1, mix(from, to, k / many)], [1, mix(from, to, (k + 0.5) / many)], [-1, mix(from, to, (k + 0.5) / many)]] })) });

/** Wire in diamonds between posts, with a rail on top. */
function mesh(p: Pile, from: number, to: number, y: number, high: number, level = 3, colour = '#8f9a98') {
  const n = Math.round((to - from) / 0.03);
  p.put(level, colour, count(n, (k) => from + ((k + 0.5) * (to - from)) / n).flatMap((x) => [-1, 1].map((q) => [x - (q * high) / 2, x + (q * high) / 2] as const).filter(([a, b]) => Math.min(a, b) > from && Math.max(a, b) < to).map(([a, b]) => beam([a, y], [b, y + high], 0.0032))), { thick: 0.002 });
  const posts = Math.max(1, Math.round((to - from) / 0.23));
  p.put(level + 1, '#5f6c6c', [...count(posts + 1, (k) => box(from + (k * (to - from)) / posts, y - 0.02, 0.009, high + 0.03)), box((from + to) / 2, y + high, to - from, 0.008)]);
}
/** A round tank for water on a roof, on legs. */
function tank(p: Pile, x: number, y: number, high: number) {
  const r = high * 0.28;
  p.put(3, IRON, [-0.9, -0.3, 0.3, 0.9].map((k) => box(x + k * r, y, 0.008, high * 0.42)).concat([beam([x - r, y + 0.004], [x + r, y + high * 0.38], 0.005), beam([x + r, y + 0.004], [x - r, y + high * 0.38], 0.005)]));
  p.put(4, '#96694a', [box(x, y + high * 0.4, r * 2.2, high * 0.38)]).put(5, '#5b4034', [box(x, y + high * 0.47, r * 2.26, 0.006), box(x, y + high * 0.62, r * 2.26, 0.006), [[x - r * 1.3, y + high * 0.77], [x + r * 1.3, y + high * 0.77], [x, y + high]]]);
}
/** What is painted on the boards along a field: every sign says what it sells without a word. `r`: half as high as the board. */
const SIGNS: readonly ((x: number, y: number, r: number) => Cut[])[] = [
  (x, y, r) => [[[x - r * 0.6, y + r * 0.35], [x + r * 0.42, y + r * 0.35], [x + r * 0.28, y - r * 0.55], [x - r * 0.46, y - r * 0.55]], { ring: circle(x + r * 0.46, y - r * 0.05, r * 0.28, 14), holes: [circle(x + r * 0.46, y - r * 0.05, r * 0.15, 12)] }, box(x - r * 0.1, y - r * 0.72, r * 1.5, r * 0.12), ...[-0.35, 0.05].map((q) => rope(line(6, (t) => [x + r * (q + 0.07 * Math.sin(t * 6)), y + r * (0.45 + t * 0.35)]), r * 0.09))], // coffee
  (x, y, r) => [star(x, y, r * 0.8, 5, 0.45)],
  (x, y, r) => [lathe(x, y - r * 0.78, [[r * 0.32, 0], [r * 0.32, r * 0.75], [r * 0.12, r * 1.08], [r * 0.12, r * 1.45], [r * 0.16, r * 1.47], [r * 0.16, r * 1.58]]), circle(x - r * 0.72, y - r * 0.4, r * 0.2, 12), circle(x + r * 0.72, y - r * 0.4, r * 0.2, 12)], // something to drink
  (x, y, r) => [[[x - r * 1.05, y - r * 0.5], [x + r * 1.05, y - r * 0.5], [x + r * 0.98, y - r * 0.32], [x + r * 0.5, y - r * 0.26], [x + r * 0.4, y + r * 0.52], [x + r * 0.05, y + r * 0.4], [x - r * 0.35, y + r * 0.55], [x - r * 0.5, y - r * 0.26], [x - r * 1, y - r * 0.32]]], // a hat
  (x, y, r) => [circle(x, y, r * 0.36, 18), ...count(10, (k) => { const a = (k * Math.PI) / 5; return beam([x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5], [x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84], r * 0.13); })], // soap, or the sun
  (x, y, r) => [[[x - r * 0.95, y - r * 0.45], [x + r * 0.95, y - r * 0.45], [x + r * 0.95, y - r * 0.2], [x + r * 0.45, y + r * 0.02], [x - r * 0.05, y + r * 0.18], [x - r * 0.4, y + r * 0.6], [x - r * 0.9, y + r * 0.5]], box(x, y - r * 0.68, r * 1.9, r * 0.14)], // a shoe
  (x, y, r) => [...[-1, 1].map((k) => ({ ring: circle(x + k * r * 0.52, y, r * 0.42, 18), holes: [circle(x + k * r * 0.52, y, r * 0.3, 16)] })), box(x, y - 0.002, r * 0.26, r * 0.12)], // spectacles
];
function boards(p: Pile, from: number, to: number, y: number, high: number, level = 3) {
  const { d } = p;
  const n = Math.round((to - from) / (high * 1.75));
  const step = (to - from) / n;
  const papers = [['#e9d3a0', '#a23b34'], ['#a8463a', '#f3e2b8'], ['#2f6a72', '#f0d9a0'], ['#d6a03e', '#3a3440'], ['#efe4cc', '#2f5a7a']];
  const [start, first] = [Math.floor(d() * papers.length), Math.floor(d() * SIGNS.length)];
  for (let k = 0; k < n; k++) {
    const x = from + step * (k + 0.5);
    const [paper, ink] = papers[(start + k * 2) % papers.length];
    p.put(level, paper, [box(x, y, step - 0.014, high)]).put(level + 1, ink, SIGNS[(first + k * 3) % SIGNS.length](x, y + high / 2, high * 0.42), { thick: 0.004 });
  }
}
/** Tiers of people from here to there, the lowest in front, on a floor that climbs. `y`: how high the first of them sit. */
function tiers(p: Pile, from: number, to: number, many: number, y: (x: number) => number, step: number, r: number, papers: readonly string[], level = 1) {
  const { d } = p;
  for (let k = many - 1; k >= 0; k--) {
    const c = crowd(d, from, to, r, (x) => y(x) + k * step, (x) => y(x) + (k - 1) * step - 0.02);
    const at = level + (many - 1 - k) * 0.5;
    p.put(at, papers[k % papers.length], [c.bodies]).put(at + 0.12, papers[(k + 2) % papers.length], c.some, { thick: 0.003 });
    for (const [n, skin] of ['#e7bd9a', '#8a5a3e'].entries()) p.put(at + 0.24, skin, c.faces.filter((_, i) => (i % 5 === 2 ? 1 : 0) === n), { thick: 0.003 });
    // Straw hats and caps, as everybody wore them.
    const hats = c.faces.filter((_, i) => (i + k) % 3 !== 1).map((f) => [f.reduce((s, [a]) => s + a, 0) / f.length, f.reduce((s, [, b]) => s + b, 0) / f.length] as const);
    p.put(at + 0.36, k % 2 ? '#f0dfb4' : '#5b4a48', hats.map(([a, b]): Ring => [[a - r * 1.05, b + r * 0.2], [a + r * 1.05, b + r * 0.2], [a + r * 0.62, b + r * 0.42], [a + r * 0.55, b + r * 0.95], [a - r * 0.55, b + r * 0.95], [a - r * 0.62, b + r * 0.42]]), { thick: 0.003 });
  }
}
/** Lamps on a tall mast, for games in the evening. */
function floods(p: Pile, x: number, high: number, n: number) {
  p.put(2, '#56616a', [rope([[x, 0], [x, high]], 0.024, 0.012), box(x, high, 0.2, 0.115), box(x, high * 0.5, 0.07, 0.007), box(x, high * 0.74, 0.055, 0.007)]);
  p.lit(count(8, (k) => circle(x + ((k % 4) - 1.5) * 0.045, high + 0.032 + Math.floor(k / 4) * 0.05, 0.018, 12)), 4, '#fff0cc', { part: `floods${n}`, ...(p.night && { shine: { at: [x, high + 0.06], wide: 0.95, much: 0.6, colour: '#fff0c8' } }) });
}

/** A baseball bat that leans over to one side, from here to there along it; `more`: that much thicker. */
function bat(x: number, lean: number, more: number, from = 0, to = 1): Ring {
  const half = (t: number) => more + (t < 0.04 ? 0.01 : t < 0.35 ? 0.0058 : 0.0058 + 0.0105 * Math.sin((t - 0.35) * 2.4) ** 1.3) * (t > 0.97 ? 0.7 : 1);
  const edge = (way: 1 | -1) => line(24, (n) => { const t = mix(from, to, n); return [x + lean * mix(-0.08, 0.09, t) - way * 0.64 * half(t), mix(0.013, 0.15, t) + way * lean * 0.77 * half(t)]; });
  return [...edge(1), ...edge(-1).reverse()];
}

const ballpark: Place = {
  when: 'a baseball field: bases, a grandstand, a match between boys or the big league, softball too',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const team = pick(d, ['#2f5f96', '#a83a34', '#2f6a72']);
    // Behind the fence the backs of brick houses, with tanks for water; on one roof they look for free.
    const town = new Pile(making, 0.4);
    const roofs: [x: number, y: number, wide: number][] = [];
    for (let x = -0.92; x < 0.8; ) {
      const w = Math.min(between(d, 0.24, 0.32), 0.92 - x);
      roofs.push([x + w / 2, house(town, BROOKLYN, x + w / 2, w, 3 + Math.floor(d() * 2.4) - (Math.abs(x + w / 2) < 0.3 ? 1 : 0), between(d, 0.128, 0.142), { chimney: false }), w]);
      x += w + 0.004;
    }
    const tall = [...roofs].sort((a, b) => b[1] - a[1]);
    for (const [x, y, w] of [tall[0], tall[2]]) tank(town, x + w * between(d, -0.2, 0.2), y - 0.02, 0.2);
    const [fx, fy, fw] = tall.at(-1)!;
    const free = crowd(d, fx - fw * 0.36, fx + fw * 0.36, 0.017, () => fy - 0.024, () => fy - 0.05);
    town.put(1, '#3f4f66', [free.bodies]).put(2, '#e7bd9a', free.faces, { thick: 0.003 });
    // The fence with what is for sale, wire above it, and the board with the score.
    const fence = new Pile(making, 0.24);
    fence.put(1, '#2c5344', [box(0, 0, 1.86, 0.17)]).put(2, '#3b6a55', [box(0, 0.162, 1.86, 0.012), box(0, 0, 1.86, 0.018)]);
    const [sx, sw] = [way * 0.27, 0.42];
    const ends = [[-0.92, sx - sw / 2 - 0.01], [sx + sw / 2 + 0.01, 0.92]] as const;
    for (const [a, b] of ends) { boards(fence, a, b, 0.03, 0.122); mesh(fence, a, b, 0.176, 0.12); }
    fence.put(2, '#22463b', [box(sx, 0, sw, 0.45)]).put(3, '#e8d8b0', [{ ring: box(sx, 0.028, sw - 0.03, 0.4), holes: [box(sx, 0.04, sw - 0.054, 0.376)] }, box(sx, 0.448, sw + 0.04, 0.018)]);
    const cell = (c: number, r: number) => box(sx - 0.095 + c * 0.033, 0.21 - r * 0.062, 0.025, 0.046);
    const score = count(18, (n) => [n % 9, Math.floor(n / 9)] as const);
    fence.put(4, '#3f6f5c', score.filter(([c]) => c > 5).map(([c, r]) => cell(c, r))).lit(score.filter(([c]) => c < 6).map(([c, r]) => cell(c, r)), 4, '#ffe7a8', { part: 'score' });
    fence.put(4, team, [flag(sx - 0.165, 0.256, 0.045, 0.04)]).put(4, '#d6a03e', [flag(sx - 0.165, 0.194, 0.045, 0.04)]);
    clock(fence, sx, 0.35, 0.052, 4);
    fence.lit([[-0.15, 0], [-0.105, 0], [0.105, 0], [0.15, 0]].map(([x]) => circle(sx + x, 0.35, 0.016, 12)), 4, '#ffb35c', { part: 'score' }).lit(count(6, (n) => circle(sx + (n % 3 - 1) * 0.034, 0.075 + Math.floor(n / 3) * 0.032, 0.0095, 10)), 4, '#ff8a5a', { part: 'score' });
    for (const [n, k] of [-1, 1].entries()) fence.put(1, IRON, [box(sx + k * 0.19, 0.44, 0.007, 0.16)]).put(2, k > 0 ? team : '#d6a03e', [flag(sx + k * 0.19 + 0.003, 0.595, 0.11, 0.065)], { part: `flag${n}`, move: { how: 'rock', far: 0.07, takes: 2.6 + n * 0.4, about: [sx + k * 0.19, 0.56], after: n } });
    // On one side a grandstand of wood with a roof, on the other plain benches under a mast with lamps.
    const stand = new Pile(making, 0.08);
    const [inner, outer, m] = [0.6, 0.93, -way];
    const at = (x: number) => Math.max(0, x * m - inner);
    const across = (a: number, b: number): [number, number] => (m > 0 ? [a, b] : [-b, -a]);
    const strip = (low: (x: number) => number, high: (x: number) => number): Ring => [...line(8, (t) => [m * mix(inner, outer, t), low(m * mix(inner, outer, t))] as [number, number]), ...line(8, (t) => [m * mix(outer, inner, t), high(m * mix(outer, inner, t))] as [number, number])];
    const roof = (x: number) => 0.45 + at(x) * 0.22;
    stand.put(0, '#3a463f', [strip(() => 0, (x) => roof(x) + 0.01)]);
    tiers(stand, ...across(inner, outer), 4, (x) => 0.15 + at(x) * 0.16, 0.063, 0.021, ['#e6d2a6', '#7a8a86', '#b5694c', '#4f6a7f']);
    stand.put(4, '#3b6a55', [strip(() => 0, (x) => 0.135 + at(x) * 0.12)]).put(4.5, '#4d7f67', count(6, (n) => box(m * (inner + 0.03 + n * 0.055), 0.012, 0.043, 0.092))).put(5, CREAM, [strip((x) => 0.128 + at(x) * 0.12, (x) => 0.144 + at(x) * 0.12)]);
    const swag = (x: number, r: number): Ring => line(12, (t) => [x + r * Math.cos(t * Math.PI), 0.128 + at(x) * 0.12 - r * 0.86 * Math.sin(t * Math.PI)]);
    for (const [n, c] of ['#a83a34', CREAM, '#2f5f96'].entries()) stand.put(5.5 + n * 0.3, c, count(3, (k) => swag(m * (inner + 0.056 + k * 0.109), 0.05 - n * 0.016)), { thick: 0.003 });
    stand.put(6.5, '#2f5a4a', count(3, (k) => { const x = m * mix(inner + 0.012, outer - 0.012, k / 2); return [box(x, 0.13, 0.012, roof(x) - 0.13), beam([x, roof(x) - 0.075], [x - 0.05, roof(x)], 0.007), beam([x, roof(x) - 0.075], [x + 0.05, roof(x)], 0.007)].map((r) => r.map(([a, b]) => [Math.max(-0.95, Math.min(0.95, a)), b] as const)); }).flat());
    stand.put(7, '#6e4a3a', [strip((x) => roof(x) - 0.012, (x) => roof(x) + 0.075)]).put(7.5, CREAM, [[...strip((x) => roof(x) - 0.02, (x) => roof(x) + 0.008)]]);
    for (const k of [0, 1, 2]) { const x = m * mix(inner + 0.03, outer - 0.06, k / 2); stand.put(6, IRON, [box(x, roof(x) + 0.06, 0.006, 0.13)]).put(5, k % 2 ? '#d6a03e' : team, [[[x, roof(x) + 0.19], [x + 0.09, roof(x) + 0.163], [x, roof(x) + 0.136]]], { part: `pennant${k}`, move: { how: 'rock', far: 0.06, takes: 2.4 + k * 0.3, about: [x, roof(x)], after: k } }); }
    const bench = new Pile(making, 0.1);
    const seat = (x: number) => 0.105 + Math.max(0, -x * m - 0.62) * 0.14;
    const plain = (a: number, b: number): [number, number] => (m > 0 ? [-b, -a] : [a, b]);
    tiers(bench, ...plain(0.62, 0.93), 3, seat, 0.056, 0.02, ['#c98a4a', '#e6d2a6', '#5f7d86']);
    bench.put(4, '#8a6242', [[[-m * 0.62, 0], [-m * 0.93, 0], [-m * 0.93, 0.13], [-m * 0.62, 0.09]]]).put(5, '#a87a52', count(3, (n) => beam([-m * 0.62, 0.016 + n * 0.029], [-m * 0.93, 0.024 + n * 0.04], 0.013)));
    floods(bench, -m * 0.86, 0.74, 0);
    // In front only what lies about: a glove with a ball in it, and bats against a rack.
    const edge = new Pile(making, 0);
    const [gx, bx] = [way * 0.8, -way * 0.8];
    const g = 0.13;
    const glove: Spot[] = [[-0.3, 0], [0.34, 0], [0.46, 0.3], [0.44, 0.62], [0.36, 0.66], [0.3, 0.98], [0.18, 1.02], [0.12, 0.72], [0.09, 1.12], [-0.04, 1.14], [-0.08, 0.74], [-0.14, 1.08], [-0.27, 1.06], [-0.29, 0.62], [-0.38, 0.5], [-0.52, 0.72], [-0.64, 0.66], [-0.58, 0.34]];
    edge.put(2, '#9c5f36', [glove.map(([x, y]) => [gx + x * g, y * g] as const)]).put(3, '#7a4527', [oval(0, 0, 0), beam([gx - 0.3 * g, 0.12 * g], [gx + 0.38 * g, 0.12 * g], 0.006)].slice(1)).put(4, '#fbf6e8', [circle(gx - 0.02 * g, 0.42 * g, 0.038, 20)]).put(5, '#b8392f', [-1, 1].map((k) => rope(line(8, (t) => [gx - 0.02 * g + k * (0.03 - 0.014 * Math.sin(t * Math.PI)), 0.42 * g - 0.022 + t * 0.044]), 0.0035)), { thick: 0.002 });
    for (const [n, k] of [-1, 1].entries()) edge.put(2 + n * 1.5, n ? '#d9ab6c' : '#b98550', [bat(bx, k, 0)]).put(2.6 + n * 1.5, '#3a3440', [bat(bx, k, 0.0008, 0.06, 0.3)]);
    edge.put(1, '#4f8a48', count(30, (n) => { const x = (n % 2 ? 1 : -1) * between(d, 0.62, 0.92); return [[x - 0.006, 0], [x + 0.006, 0], [x + between(d, -0.012, 0.012), between(d, 0.02, 0.05)]] as Spot[]; }));

    // The diamond, seen from behind the plate: a fan of clay with grass in it.
    const [home, first, second, middle] = [[0, 0.52], [0.5, 0.09], [0, -0.3], 0.1] as const;
    const far = [first[0] - home[0], first[1] - home[1]] as const;
    const along = (t: number, out = 0): Spot => [home[0] + far[0] * t + 0.065 * out, home[1] + far[1] * t + 0.05 * out];
    const reach = (x: number, z: number) => (x / 0.6) ** 2 + ((z - middle) / 0.47) ** 2;
    let corner = 0;
    while (reach(...along(corner, 1)) < 1 && corner < 2) corner += 0.01;
    const [ex, ez] = along(corner, 1);
    const from = Math.atan2((ez - middle) / 0.47, ex / 0.6);
    const right: Spot[] = [along(0.1, 1), [ex, ez], ...line(20, (t): [number, number] => { const a = mix(from, -Math.PI / 2, t); return [0.6 * Math.cos(a), middle + 0.47 * Math.sin(a)]; })];
    const clay: Ring = [...right, ...right.slice(0, -1).reverse().map(([x, z]) => [-x, z] as const)];
    // The grass inside keeps clear of the bases.
    const inset = 0.8;
    const bow = (x: number, z: number, turn: number): Spot[] => line(8, (t) => { const a = turn + mix(-0.86, 0.86, t); return [x * inset - 0.115 * Math.cos(a), middle + (z - middle) * inset - 0.085 * Math.sin(a)]; });
    const lawn: Ring = [...bow(0.46, middle, 0).reverse(), ...bow(0, 0.5, Math.PI / 2).reverse(), ...bow(-0.46, middle, Math.PI).reverse(), ...bow(0, -0.3, -Math.PI / 2).reverse()];
    const base = (x: number, z: number, r = 0.034): Ring => [[x - r, z], [x, z + r * 0.72], [x + r, z], [x, z - r * 0.72]];
    const white = mood.tone(CHALK, 0.03).top;
    const grassy = '#5f9d52';
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 3 }), town.layer(-0.5), fence.layer(-0.4), stand.layer(-0.12), bench.layer(-0.06), edge.layer(0.46)],
      ground: { ...ground(mood, grassy, grassy, 0.25, 'grass'), flat: [
        mown(mood, grassy, -0.44, 0.7, 7),
        { colour: mood.tone(CLAY, 0.05).top, shapes: [{ ring: clay }, { ring: oval(home[1], 0.09, 0.062, 0.15) }, { ring: circle(...home, 0.15, 30, 0.7) }] },
        { colour: mood.tone(grassy, 0.08).top, shapes: [{ ring: lawn }] },
        { colour: mood.tone(shift(CLAY, 0.03), 0.04).top, shapes: [{ ring: circle(0, middle + 0.02, 0.085, 24, 0.7) }] },
        { colour: white, shapes: [...[-1, 1].map((k) => chalk([home, along(1.86)].map(([x, z]) => [x * k, z] as const), 0.012)), box(0, middle + 0.014, 0.06, 0.013), base(first[0] - 0.02, first[1]), base(-first[0] + 0.02, first[1]), base(...second), [[-0.03, 0.5], [0.03, 0.5], [0.03, 0.52], [0, 0.545], [-0.03, 0.52]] as Ring, ...[-1, 1].map((k) => { const r = [[0.05, 0.455], [0.115, 0.455], [0.115, 0.575], [0.05, 0.575]].map(([x, z]) => [x * k, z] as const); return chalk([...r, r[0]], 0.007); })].map((ring) => ({ ring })) },
      ] },
      rows: rows({ back: { z: -0.27 }, middle: { z: -0.01, taken: [[-0.95, -0.6], [0.6, 0.95]] }, front: { z: 0.27 }, air: { on: () => 0.86 } }),
      fire: glow(mood, 0, 0.8, 0.2, 0.7, '#fff0d0'),
    };
  },
};

const goalmouth: Place = {
  when: 'a football ground: a goal with a net, white lines, a small stand; soccer and rugby',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [ours, theirs] = pick(d, [['#b8372f', '#f0dcae'], ['#2f5f96', '#f0dcae'], ['#d98a2e', '#2c4a63'], ['#2f7a5a', '#f2e6c4']]);
    const town = new Pile(making, 0.5);
    street(town, TERRACES, way > 0 ? -0.9 : 0.02, way > 0 ? -0.02 : 0.9, { floors: [2, 2], floor: 0.105, wide: [0.16, 0.2] });
    town.smoke(2, 0.9);
    const trees = new Pile(making, 0.42);
    for (const k of [0, 1, 2, 3]) tree(trees, way * (0.2 + k * 0.2), 0, between(d, 0.4, 0.56), pick(d, ['#6f9a50', '#5f8a4c', '#84a65a']), 3);
    // A little stand on one side, on the other a rail where people lean, and boards all along.
    const stand = new Pile(making, 0.22);
    const [a, b] = way > 0 ? [0.3, 0.92] : [-0.92, -0.3];
    stand.put(0, '#3d4650', [box((a + b) / 2, 0, b - a, 0.42)]);
    tiers(stand, a + 0.01, b - 0.01, 3, () => 0.165, 0.068, 0.021, [ours, theirs, shift(ours, -0.1)]);
    stand.put(4, '#e9dcc0', [box((a + b) / 2, 0, b - a, 0.15)]).put(5, ours, [box((a + b) / 2, 0.142, b - a, 0.014)]);
    stand.put(6, '#4a5a62', count(4, (k) => box(mix(a + 0.012, b - 0.012, k / 3), 0.14, 0.011, 0.29)));
    stand.put(6, ours, [[[a - 0.02, 0.415], [b + 0.01, 0.415], [b - 0.01, 0.5], [a, 0.5]]]).put(7, theirs, [...count(8, (k): Ring => { const s = (b - a + 0.03) / 8; const x = a - 0.02 + s * k; return [[x, 0.425], ...line(6, (t) => [x + s * t, 0.418 - 0.022 * Math.sin(t * Math.PI)] as [number, number]), [x + s, 0.425]]; })]);
    for (const k of [0, 1, 2]) { const x = mix(a + 0.06, b - 0.1, k / 2); stand.put(4, IRON, [box(x, 0.49, 0.006, 0.15)]).put(3, k % 2 ? theirs : ours, [flag(x + 0.003, 0.64, 0.1, 0.06)], { part: `flag${k}`, move: { how: 'rock', far: 0.07, takes: 2.5 + k * 0.35, about: [x, 0.6], after: k } }); }
    const [c, e] = way > 0 ? [-0.92, 0.27] : [-0.27, 0.92];
    const fans = way > 0 ? [-0.9, -0.42] : [0.42, 0.9];
    tiers(stand, fans[0], fans[1], 1, () => 0.17, 0.06, 0.023, [theirs], 1);
    stand.put(3, '#e9dcc0', [box((c + e) / 2, 0.142, e - c, 0.011), ...count(8, (k) => box(mix(c + 0.01, e - 0.01, k / 7), 0, 0.012, 0.15))]);
    boards(stand, -0.92, 0.92, 0.012, 0.1, 6);
    const lights = new Pile(making, 0.34);
    floods(lights, -way * 0.8, 0.82, 0);
    // One goal for both games: a net under the bar, and posts that go on.
    const goal = new Pile(making, 0.06);
    const [w, h] = [0.31, 0.25];
    goal.put(1, '#e6e6da', [...count(15, (k) => beam([-w * 0.9 + (k * w * 1.8) / 14, 0.02], [-w + (k * w * 2) / 14, h], 0.003)), ...count(6, (k) => box(0, 0.03 + k * 0.038, w * (1.82 + k * 0.03), 0.003))], { thick: 0.002 });
    goal.put(3, '#fffaf0', [box(-w, 0, 0.019, 0.7), box(w, 0, 0.019, 0.7), box(0, h - 0.008, w * 2, 0.018)]).put(4, ours, [box(-w, 0, 0.032, 0.15), box(w, 0, 0.032, 0.15)]);
    for (const [n, k] of [-1, 1].entries()) goal.put(2, '#f3ead2', [box(k * 0.86, 0, 0.008, 0.2)]).put(3, '#e0a63c', [[[k * 0.86, 0.2], [k * 0.86 - k * 0.075, 0.172], [k * 0.86, 0.145]]], { part: `corner${n}`, move: { how: 'rock', far: 0.07, takes: 2.3 + n * 0.4, about: [k * 0.86, 0.15], after: n } });
    const edge = new Pile(making, 0);
    const bx = -way * 0.79;
    edge.put(2, '#fbf6e8', [circle(bx, 0.056, 0.056, 28)]).put(3, '#2b2c36', [star(bx, 0.056, 0.021, 5, 0.8), ...count(5, (k) => { const t = Math.PI / 2 + (k * Math.PI * 2) / 5; return [[Math.cos(t - 0.27) * 0.055, Math.sin(t - 0.27) * 0.055], [Math.cos(t) * 0.055, Math.sin(t) * 0.055], [Math.cos(t + 0.27) * 0.055, Math.sin(t + 0.27) * 0.055], [Math.cos(t) * 0.037, Math.sin(t) * 0.037]].map(([x, y]) => [bx + x, 0.056 + y] as const); })], { thick: 0.003 });
    // A crate with bottles for the break.
    const kx = way * 0.8;
    edge.put(2, '#e3efe9', count(4, (k) => lathe(kx - 0.069 + k * 0.046, 0.03, [[0.015, 0], [0.015, 0.058], [0.006, 0.075], [0.006, 0.09]]))).put(3, '#a87a4c', [box(kx, 0, 0.21, 0.056)]).put(4, '#7d5836', [box(kx, 0.024, 0.21, 0.006), box(kx - 0.1, 0, 0.012, 0.06), box(kx + 0.1, 0, 0.012, 0.06)]);
    edge.put(1, '#4f8a48', count(34, (n) => { const x = (n % 2 ? 1 : -1) * between(d, 0.6, 0.92); return [[x - 0.006, 0], [x + 0.006, 0], [x + between(d, -0.012, 0.012), between(d, 0.02, 0.05)]] as Spot[]; }));
    const turf = '#579a50';
    const [g, r] = [-0.27, 0.47];
    const boxed = (x: number, z: number) => chalk([[-x, g], [-x, z], [x, z], [x, g]]);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 3, more: [range(making, 0.12, 0.26, '#7f9a78')] }), town.layer(-0.52), trees.layer(-0.47), lights.layer(-0.43), stand.layer(-0.37), goal.layer(-0.24, 80, -1), edge.layer(0.46)],
      ground: { ...ground(mood, turf, turf, 0.22, 'grass'), flat: [
        mown(mood, turf, g, 0.69, 7),
        { colour: mood.tone(CHALK, 0.03).top, shapes: [chalk([[-0.86, 0.75], [-0.86, g], [0.86, g], [0.86, 0.75]]), boxed(0.42, -0.14), boxed(0.62, 0.05), circle(0, -0.02, 0.013, 14, 0.8), oval(-0.02, 0.2, 0.15, 0.011, 0.077, 0.423), chalk([[-0.86, r], [0.86, r]]), oval(r, 0.3, 0.2), circle(0, r, 0.015, 14, 0.8)].map((ring) => ({ ring })) },
      ] },
      rows: rows({ back: { z: -0.2 }, middle: { z: -0.02 }, front: { z: 0.28 }, air: { on: () => 0.86 } }),
      fire: glow(mood, 0, 0.8, 0.2, 0.6, '#fff0d0'),
    };
  },
};

/* ---- The country, with people's houses in it ---- */

/** A hedge along a line: round bumps that stand on each other's feet. */
function hedgerow(p: Pile, points: readonly Spot[], size: number, colour: string, level = 3) {
  const { d } = p;
  const long = points.slice(1).reduce((sum, [x, y], n) => sum + Math.hypot(x - points[n][0], y - points[n][1]), 0);
  const steps = Math.max(2, Math.round(long / (size * 0.85)));
  const at = (t: number): Spot => { const k = Math.min(points.length - 1.0001, t * (points.length - 1)); const n = Math.floor(k); return [mix(points[n][0], points[n + 1][0], k - n), mix(points[n][1], points[n + 1][1], k - n)]; };
  p.put(level, colour, [rope(line(steps, (t) => { const [x, y] = at(t); return [x, y + size * 0.3]; }), size * 0.75), ...count(steps, (k) => { const [x, y] = at((k + 0.5) / steps); return circle(Math.max(-0.9, Math.min(0.9, x)), y + size * between(d, 0.42, 0.62), size * between(d, 0.5, 0.68), 12, 0.85); })]);
}
/** Sheep, a long way off. */
const flock = (all: readonly (readonly [number, number, number, number])[]) => ({
  wool: all.map(([x, y, s, way]): Ring => line(20, (t) => { const a = t * Math.PI * 2; const r = s * (0.5 + 0.03 * Math.cos(a * 8)); return [x + r * Math.cos(a) * 1.05 - way * s * 0.05, y + s * 0.62 + r * 0.66 * Math.sin(a)]; }).slice(0, -1)),
  dark: all.flatMap(([x, y, s, way]): Ring[] => [...[-0.3, -0.18, 0.16, 0.27].map((k) => box(x + k * s, y, s * 0.075, s * 0.36)), [[x + way * s * 0.36, y + s * 0.86], [x + way * s * 0.5, y + s * 0.96], [x + way * s * 0.74, y + s * 0.68], [x + way * s * 0.68, y + s * 0.56], [x + way * s * 0.46, y + s * 0.6]]]),
});
/** A roof of straw, thick and round like a loaf, over a wall that is `wide`. */
function thatch(p: Pile, x: number, y: number, wide: number, high: number, straw: string, level = 5, out = 0.04) {
  const { d } = p;
  const w = wide / 2 + out;
  const part = 'barn';
  /** How far out it comes, from its thick edge (0) to the ridge (1). */
  const half = (t: number) => w * (t < 0.12 ? 0.955 + 0.045 * Math.sin((t / 0.12) * (Math.PI / 2)) : 1 - 0.27 * ((t - 0.12) / 0.88) ** 1.7);
  const sagged = (u: number) => 1 - 0.045 * (1 - u * u);
  const at = (u: number, t: number): Spot => [x + u * half(t), y + high * t * (t > 0.8 ? mix(1, sagged(u), (t - 0.8) * 5) : 1)];
  p.put(level, shift(straw, -0.12), [[...line(12, (t) => [...at(1, t)] as [number, number]), ...line(10, (t) => [...at(1 - 2 * t, 1)] as [number, number]), ...line(12, (t) => [...at(-1, 1 - t)] as [number, number])]], { part });
  // Three coats, each with a ragged edge, and the long strokes of the straw.
  const coats = [0.05, 0.36, 0.66];
  const n = Math.round(wide / 0.011);
  p.put(level + 1, straw, coats.map((a, r): Ring => { const b = r < 2 ? coats[r + 1] + 0.03 : 0.97; return [...line(n, (t) => { const u = 2 * t - 1; return [...at(u * 0.985, a + between(d, 0, 0.055) * (r ? 1 : 0.4))] as [number, number]; }), ...line(8, (t) => [...at(1 - 2 * t, b)] as [number, number])]; }), { part });
  p.put(level + 2, shift(straw, -0.085), count(Math.round(wide / 0.0055), (k) => { const [u, r] = [between(d, -0.95, 0.95), k % 3]; const a = coats[r] + between(d, 0.05, 0.12); return rope([at(u, a), at(u * 0.99, a + between(d, 0.08, 0.17))], 0.0034, 0.0018); }), { part, thick: 0.002 });
  // Along the ridge it is cut in scallops and held down with hazel.
  const teeth = Math.round(wide / 0.075);
  p.put(level + 3, shift(straw, -0.05), [[...line(10, (t) => { const [a, b] = at(1 - 2 * t, 1); return [x + (a - x) * 1.02, b + 0.012] as [number, number]; }), ...line(teeth * 8, (t) => { const [a, b] = at(2 * t - 1, 0.86); return [x + (a - x) * 1.015, b - high * 0.075 * Math.abs(Math.sin(t * teeth * Math.PI))] as [number, number]; })]], { part });
  p.put(level + 4, '#7d5a34', [rope(line(teeth * 2, (t, k) => { const [a, b] = at(2 * t - 1, 0.9); return [a, b + (k % 2 ? 0.011 : -0.007)] as [number, number]; }), 0.003), rope(line(teeth * 2, (t, k) => { const [a, b] = at(2 * t - 1, 0.9); return [a, b + (k % 2 ? -0.007 : 0.011)] as [number, number]; }), 0.003)], { part, thick: 0.002 });
}
const FARMHOUSE: Style = { walls: ['#cdb489'], roofs: ['#6d6460'], trim: '#f4ead2', doors: ['#3f6a58'], tops: ['eaves'], pane: 'sash', shop: 0, tile: 0.028 };
/** A house of brick or grey-yellow stone, with a chimney at either end and roses round the door. */
function farmhouse(p: Pile, x: number, wide: number, floor: number, wall: string, roof: string, door: string) {
  const { d } = p;
  const s: Style = { ...FARMHOUSE, walls: [wall], roofs: [roof], doors: [door] };
  const eaves = floor * 2;
  const rise = floor * 0.92;
  const w = wide / 2;
  const cols = [-0.36, 0, 0.36].map((k) => x + k * wide);
  const [pw, ph] = [floor * 0.36, floor * 0.5];
  const holes = [0, 1].flatMap((f) => cols.flatMap((cx, c) => (!f && c === 1 ? [] : glass(p, s, cx, f * floor + floor * 0.26, pw, ph, true, '', 0.8))));
  p.put(0, GLASS, [box(x, 0, wide - 0.02, eaves - 0.01)]).put(2, wall, [{ ring: box(x, 0, wide, eaves), holes }]);
  // Some of its stones, a row of them over every window, and the corners.
  const free = (a: number, b: number) => cols.every((cx) => Math.abs(a - cx) > pw * 0.75 + 0.014 || [0, 1].every((f) => b > f * floor + floor * 0.86 || b < f * floor + floor * 0.12));
  p.put(3, shift(wall, -0.055), count(44, () => [between(d, x - w + 0.03, x + w - 0.03), Math.floor(between(d, 0.4, (eaves - 0.02) / 0.026)) * 0.026] as const).filter(([a, b]) => free(a, b)).map(([a, b]) => box(a, b, 0.026, 0.011)));
  p.put(3, shift(wall, 0.06), [-1, 1].flatMap((k) => count(Math.floor(eaves / 0.034), (n) => box(x + k * (w - (n % 2 ? 0.012 : 0.017)), n * 0.034 + 0.002, n % 2 ? 0.024 : 0.034, 0.029))));
  p.put(3, s.trim, [box(x, 0, floor * 0.46, floor * 0.84), [[x - floor * 0.33, floor * 0.84], [x + floor * 0.33, floor * 0.84], [x, floor * 1.06]]]).put(4, door, [box(x, 0, floor * 0.34, floor * 0.74)]).lit([box(x, floor * 0.52, floor * 0.24, floor * 0.14)], 7);
  p.put(4, p.open(shift(roof, -0.07)), [[[x - w - 0.022, eaves - 0.014], [x + w + 0.022, eaves - 0.014], [x + w + 0.006, eaves + rise], [x - w - 0.006, eaves + rise]]]).put(5, p.open(roof), tiles(x, eaves - 0.016, wide + 0.044, wide + 0.012, rise + 0.012, 0.028));
  for (const k of [-1, 1]) {
    const cx = x + k * (w - 0.03);
    p.put(4, shift(wall, -0.03), [box(cx, eaves + rise * 0.55, 0.052, rise * 0.45 + 0.075), box(cx, eaves + rise + 0.06, 0.066, 0.014)]).put(5, '#a8563c', [-0.013, 0.013].map((q) => box(cx + q, eaves + rise + 0.074, 0.013, 0.03)));
    p.chimneys.push([cx, eaves + rise + 0.104]);
  }
  p.put(8, '#5f8a4a', [-1, 1].flatMap((k) => count(8, (n) => circle(x + k * floor * (0.27 + 0.05 * Math.sin(n * 2.4) - (n > 5 ? 0.09 * (n - 5) : 0)), 0.012 + n * floor * 0.145, 0.0125, 9)))).put(9, '#d9707a', [-1, 1].flatMap((k) => count(6, (n) => circle(x + k * floor * (0.27 + 0.06 * Math.sin(n * 3.1 + k)), 0.03 + n * floor * 0.17, 0.0065, 7))));
}

const englishFarm: Place = {
  when: 'a farm or the countryside in England, Ireland, France or the rest of Europe: a stone farmhouse, a thatched barn, hedges round the fields, sheep (Hardy, Austen, James Herriot)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [wall, roof, door] = pick(d, [['#cdb387', '#756a62', '#3f6a58'], ['#b5684c', '#5f5a5e', '#2f5a72'], ['#c2b79e', '#8a5a44', '#8c3a34']] as const);
    const [HEDGE, wold] = ['#4f7440', 0.5 * way];
    // Hills like a quilt: every field its own colour, and hedges for the seams.
    const hill = (x: number) => 0.36 + 0.09 * Math.cos((x + wold) * 2.6) + 0.02 * Math.sin(x * 6);
    const far = new Pile(making, 0.52);
    const fields = ['#a3b95c', '#e2c058', '#84aa58', '#cfa95c', '#6f9a52'];
    const seams = [-0.93, -0.62, -0.3, 0.02, 0.36, 0.66, 0.93];
    const lean = (x: number, t: number) => x + (x * 0.16 + 0.05 * way) * (1 - t);
    seams.slice(1).forEach((b, n) => {
      const a = seams[n];
      const clip = (x: number) => Math.max(-HALF, Math.min(HALF, x));
      const half = (x: number) => hill(x) * 0.62;
      far.put(2, far.open(fields[(n * 2) % 5], 0.7), [[...line(8, (t) => [clip(mix(a, b, t)), hill(mix(a, b, t))] as [number, number]), ...line(8, (t) => [clip(lean(mix(b, a, t), 0.62)), half(mix(b, a, t))] as [number, number])]], { part: 'fields' });
      far.put(2, far.open(fields[(n * 2 + 3) % 5], 0.7), [[...line(8, (t) => [clip(lean(mix(a, b, t), 0.62)), half(mix(a, b, t))] as [number, number]), ...line(4, (t) => [clip(lean(mix(b, a, t), 0)), 0] as [number, number])]], { part: 'fields' });
      if (n) hedgerow(far, [[a, hill(a) - 0.008], [clip(lean(a, 0.62)), half(a)], [clip(lean(a, 0.2)), 0.1]], 0.018, HEDGE, 3);
    });
    hedgerow(far, line(16, (t) => { const x = -0.92 + 1.84 * t; return [x, hill(x) * 0.62 - 0.008] as [number, number]; }), 0.022, HEDGE, 3);
    for (const x of [-0.62, 0.02, 0.36].map((k) => k + between(d, -0.05, 0.05))) far.put(4, HEDGE, [bush(d, x, hill(x) + 0.035, between(d, 0.035, 0.05), 7)]).put(3, '#5a4a3a', [box(x, hill(x) - 0.01, 0.01, 0.03)]);
    // The meadow nearby, with a gate in its hedge.
    const mid = new Pile(making, 0.3);
    const lawn = (x: number) => 0.13 + 0.025 * Math.sin(x * 2.4 + way);
    const gate = -way * 0.08;
    mid.put(2, '#8fae58', [land(HALF, lawn)]);
    for (const [a, b] of [[-0.92, gate - 0.09], [gate + 0.09, 0.92]]) hedgerow(mid, line(10, (t) => { const x = mix(a, b, t); return [x, lawn(x) - 0.012] as [number, number]; }), 0.05, '#557d44', 3);
    mid.put(4, '#efe3c6', [box(gate - 0.085, lawn(gate) - 0.03, 0.013, 0.085), box(gate + 0.085, lawn(gate) - 0.03, 0.013, 0.085), ...[0, 1, 2].map((k) => box(gate, lawn(gate) - 0.012 + k * 0.02, 0.17, 0.007)), beam([gate - 0.08, lawn(gate) - 0.01], [gate + 0.08, lawn(gate) + 0.034], 0.007)]);
    const sheep = flock([[-0.02, 0.055, 0.075, 1], [0.12, 0.075, 0.065, -1], [-0.16, 0.07, 0.06, 1]].map(([x, y, s, k]) => [gate + x * way, y, s, k * way] as const));
    mid.put(6, '#4a4040', sheep.dark, { part: 'sheep' }).put(7, '#f6eedc', sheep.wool, { part: 'sheep', high: 0.05 });
    // The house on one side, on the other the barn under its straw.
    const yard = new Pile(making, 0.14);
    farmhouse(yard, way * 0.55, 0.5, 0.15, wall, roof, door);
    yard.smoke(1, 1.3);
    const [bx, bw, bh] = [-way * 0.6, 0.46, 0.14];
    const boards = '#7a5640';
    yard.put(1, '#33262a', [box(bx, 0, 0.16, 0.2)], { part: 'barn' }).put(2, boards, [{ ring: box(bx, 0, bw, bh + 0.02), holes: [box(bx, 0.001, 0.15, bh)] }], { part: 'barn' }).put(3, shift(boards, -0.05), count(5, (n) => n).flatMap((n) => [-1, 1].map((k) => box(bx + k * (bw / 4 + 0.037), 0.034 + n * 0.022, bw / 2 - 0.08, 0.004))), { part: 'barn' }).put(3, shift(wall, 0.02), [-1, 1].map((k) => box(bx + k * (bw / 4 + 0.037), 0, bw / 2 - 0.074, 0.026)));
    // Hay inside, and one leaf of the door stands open.
    yard.put(1, '#d3aa4e', [line(12, (t) => [bx + 0.074 - 0.148 * t, 0.062 * Math.sin(t * Math.PI) ** 0.5 + 0.02 * Math.sin(t * 9)] as [number, number])], { part: 'barn' }).put(4, '#94694a', [box(bx - way * 0.058, 0, 0.048, bh - 0.004), box(bx + way * 0.112, 0, 0.07, bh - 0.004)], { part: 'barn' }).put(4, '#4a352c', [box(bx + way * 0.112, 0.03, 0.07, 0.006), box(bx + way * 0.112, bh - 0.035, 0.07, 0.006), beam([bx + way * 0.082, 0.036], [bx + way * 0.142, bh - 0.034], 0.006)], { part: 'barn' });
    thatch(yard, bx, bh, bw, 0.27, yard.open('#cfa860'), 5);
    yard.put(1, '#5f8646', [bush(d, way * 0.86, 0.1, 0.1), bush(d, -way * 0.33, 0.045, 0.06, 7), bush(d, way * 0.25, 0.04, 0.05, 7)]);
    const near = new Pile(making, 0.05);
    tree(near, -way * 0.8, 0, 0.56, '#64893f', 3);
    // Hens in the yard.
    const hen = (x: number, s: number, k: number) => [[[x - k * s * 0.62, s * 0.95], [x - k * s * 0.34, s * 0.68], [x + k * s * 0.12, s * 0.7], [x + k * s * 0.3, s * 1.02], [x + k * s * 0.42, s * 1.06], [x + k * s * 0.5, s * 0.92], [x + k * s * 0.42, s * 0.5], [x + k * s * 0.18, s * 0.22], [x - k * s * 0.2, s * 0.22], [x - k * s * 0.46, s * 0.5]]] as Spot[][];
    for (const [n, [x, s, k, c]] of ([[way * 0.72, 0.07, -way, '#b5683c'], [way * 0.82, 0.062, way, '#f3e8d0']] as const).entries())
      near.put(3, c, hen(x, s, k), { part: `hen${n}` }).put(4, '#c23a2e', [circle(x + k * s * 0.4, s * 1.08, s * 0.09, 8), circle(x + k * s * 0.47, s * 0.84, s * 0.055, 8)], { part: `hen${n}` }).put(2, '#d9a040', [box(x - s * 0.08, 0, s * 0.06, s * 0.26), box(x + s * 0.12, 0, s * 0.06, s * 0.26)], { part: `hen${n}` }).put(4, '#e0a040', [[[x + k * s * 0.48, s * 0.98], [x + k * s * 0.66, s * 0.9], [x + k * s * 0.48, s * 0.87]]], { part: `hen${n}` });
    // A cart with hay, and ducks that walk to the pond.
    const cart = new Pile(making, 0.13);
    const [hx, cw] = [-way * 0.12, '#8f6242'];
    cart.put(2, '#dcb458', [line(16, (t) => [hx + 0.125 * Math.cos(t * Math.PI), 0.105 + 0.088 * Math.sin(t * Math.PI) ** 0.7 + 0.004 * Math.sin(t * 31)] as [number, number])]).put(3, '#c69a42', count(20, () => { const [a, u] = [between(d, 0.4, 2.74), between(d, 0.25, 0.8)]; const [x, y] = [hx + 0.115 * u * Math.cos(a), 0.108 + 0.075 * u * Math.sin(a)]; const q = between(d, -0.012, 0.012); return beam([x - 0.012, y - q], [x + 0.012, y + q], 0.004); }), { thick: 0.003 });
    cart.put(4, cw, [[[hx - 0.125, 0.115], [hx + 0.125, 0.115], [hx + 0.105, 0.062], [hx - 0.105, 0.062]], beam([hx + way * 0.1, 0.075], [hx + way * 0.235, 0.012], 0.011)]).put(4.5, shift(cw, -0.09), [box(hx, 0.088, 0.225, 0.004), ...[-0.07, 0, 0.07].map((k) => box(hx + k, 0.063, 0.007, 0.05))], { thick: 0.003 });
    cart.put(5, '#a8432f', [{ ring: circle(hx, 0.052, 0.052, 26), holes: [circle(hx, 0.052, 0.042, 24)] }, circle(hx, 0.052, 0.012, 12), ...count(4, (n) => { const a = (n * Math.PI) / 4; return beam([hx - Math.cos(a) * 0.045, 0.052 - Math.sin(a) * 0.045], [hx + Math.cos(a) * 0.045, 0.052 + Math.sin(a) * 0.045], 0.0065); })]);
    for (const [n, q] of [0.17, 0.235, 0.285].entries()) {
      const [x, z] = [way * q, n ? 0.034 : 0.046];
      const duck = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x - way * u * z, v * z] as const);
      cart.put(4, n ? '#e5b53c' : '#f6eedc', [duck([[-0.8, 0.75], [-0.5, 0.55], [0.1, 0.6], [0.2, 0.95], [0.16, 1.15], [0.3, 1.32], [0.5, 1.28], [0.58, 1.1], [0.5, 0.9], [0.52, 0.55], [0.36, 0.24], [-0.36, 0.22], [-0.62, 0.42]])]).put(5, '#d9822f', [duck([[0.55, 1.14], [0.84, 1.04], [0.55, 1.0]]), duck([[0.0, 0.24], [0.08, 0.24], [0.16, 0], [-0.04, 0]])]);
    }
    const edge = new Pile(making, 0);
    // A wall without mortar, with cow parsley and poppies along it, and a churn for the milk.
    blocks(edge, way > 0 ? -0.92 : 0.5, way > 0 ? -0.5 : 0.92, 0.09, '#b7ab93');
    edge.put(5, shift('#b7ab93', 0.05), count(9, (n) => { const x = -way * (0.52 + n * 0.0475); return [[x - 0.02, 0.088], [x + 0.021, 0.088], [x + 0.018, 0.114], [x - 0.017, 0.112]] as Spot[]; }));
    cat(edge, -way * 0.62, 0.11, 0.1, way, '#b8703a', 6);
    const stalks = count(9, (n) => [way * (0.55 + n * 0.042), between(d, 0.09, 0.17)] as const);
    edge.put(2, '#5f8a48', stalks.map(([x, h]) => box(x, 0, 0.005, h)).concat(count(26, (n) => { const x = way * (0.5 + n * 0.0165); return [[x - 0.007, 0], [x + 0.007, 0], [x + between(d, -0.02, 0.02), between(d, 0.03, 0.07)]] as [number, number][]; })));
    edge.put(3, '#fbf5e6', stalks.filter((_, n) => n % 3).flatMap(([x, h]) => count(5, (k) => circle(x + (k - 2) * 0.012, h + 0.006 - Math.abs(k - 2) * 0.004, 0.0085, 8)))).put(4, '#cf4632', stalks.filter((_, n) => n % 3 === 0 && mood.weather !== 'snow').map(([x, h]) => circle(x, h * 0.72, 0.017, 10, 0.8)));
    // The cart track comes from the gate, past the pond.
    const snow = mood.weather === 'snow';
    const track = (off: number): Spot[] => line(20, (t) => [-way * (0.12 + 0.16 * Math.sin(t * 2.7)) + off * (0.5 + t * 0.7), -0.3 + t * 1.04]);
    const [px, pz] = [way * 0.2, 0.09];
    const pond = (k: number): Ring => line(30, (t) => { const a = t * Math.PI * 2; const r = k * (1 + 0.09 * Math.sin(a * 3 + 1)); return [px + 0.19 * r * Math.cos(a), pz + 0.085 * r * Math.sin(a)]; });
    return {
      layers: [heaven(making, { more: [range(making, 0.42, 0.56, '#7f9a86', 1)] }), far.layer(-0.5), mid.layer(-0.4), yard.layer(-0.27), cart.layer(-0.16, 80, -1), near.layer(0.05), edge.layer(0.52)],
      ground: ground(mood, '#93ad5c', '#8fae58', 0.3, 'grass', false, [
        { colour: thin(mood.tone(snow ? SNOW : '#cdb27c', 0.08).top, 0.8), shapes: [{ ring: [...track(-0.11), ...track(0.11).reverse()] }] },
        { colour: thin(mood.tone(snow ? SNOW : '#a3bb62', 0.08).top, 0.6), shapes: [{ ring: [...track(-0.02), ...track(0.02).reverse()] }] },
        { colour: mood.tone(snow ? SNOW : '#cfc08a', 0.1).top, shapes: [{ ring: pond(1.14) }] },
        { colour: mood.tone(snow ? '#c9dde6' : '#4f8f9c', 0.14).top, shapes: [{ ring: pond(1) }] },
        { colour: thin(mood.low, 0.4), shapes: [[-0.05, 0.03], [0.04, -0.01], [0.0, -0.035]].map(([a, b]) => ({ ring: box(px + a, pz + b, 0.1, 0.007) })) },
      ]),
      rows: rows({ back: { z: -0.21 }, front: { taken: [] } }),
      fire: glow(mood, way * 0.5, 0.3, 0),
    };
  },
};

/** An olive tree: a trunk that twisted round itself for five hundred years, and thin silver leaves in clumps. */
function olive(p: Pile, x: number, y: number, high: number, k: number, level = 2, part = `olive${x.toFixed(2)}`) {
  const { d } = p;
  const at = (u: number, v: number): Spot => [x + k * u * high, y + v * high];
  const [bark, leafs] = ['#7a6857', p.open('#80946a')];
  p.put(level, bark, [
    [at(-0.15, 0), at(-0.1, 0.03), at(-0.075, 0.1), at(-0.09, 0.2), at(-0.06, 0.3), at(-0.1, 0.42), at(-0.2, 0.56), at(-0.165, 0.58), at(-0.05, 0.46), at(-0.01, 0.43), at(0.02, 0.6), at(0.055, 0.6), at(0.05, 0.42), at(0.09, 0.42), at(0.2, 0.54), at(0.235, 0.52), at(0.12, 0.37), at(0.05, 0.29), at(0.075, 0.2), at(0.05, 0.1), at(0.09, 0.03), at(0.15, 0)],
  ], { part, high: 0.02 }).put(level + 1, shift(bark, -0.13), [
    [at(-0.02, 0.05), at(0.012, 0.1), at(0.018, 0.17), at(-0.004, 0.23), at(-0.022, 0.16)], rope([at(-0.06, 0.02), at(-0.045, 0.12), at(-0.05, 0.24), at(-0.02, 0.36)], high * 0.012, high * 0.004), rope([at(0.055, 0.02), at(0.03, 0.12), at(0.045, 0.2), at(0.02, 0.32), at(0.06, 0.4)], high * 0.012, high * 0.004),
  ], { part, thick: 0.004 });
  const clumps: [number, number, number][] = [[-0.23, 0.6, 0.12], [-0.05, 0.63, 0.12], [0.16, 0.6, 0.13], [-0.14, 0.75, 0.13], [0.06, 0.8, 0.14], [0.26, 0.7, 0.1]];
  const move: Motion = { how: 'rock', far: 0.008, takes: 4.6, about: [x, y] };
  p.put(level + 2, leafs, clumps.map(([a, b, r]) => bush(d, ...at(a, b), r * high, 8, 0.78)), { part, move, high: 0.7 });
  // Narrow leaves: the lighter side turns up in the wind.
  const sprig = ([a, b]: Spot, turn: number, long: number): Ring => { const [c, s] = [Math.cos(turn), Math.sin(turn)]; return ([[0, 0], [0.5, 0.17], [1, 0], [0.5, -0.17]] as Spot[]).map(([u, v]) => [a + (u * c - v * s) * long, b + (u * s + v * c) * long] as const); };
  p.put(level + 3, shift(leafs, 0.1), clumps.flatMap(([a, b, r]) => count(13, () => { const [t, q] = [between(d, 0, 6.28), Math.sqrt(d()) * 0.92]; return sprig(at(a + Math.cos(t) * q * r, b + Math.sin(t) * q * r * 0.76), between(d, -0.4, 3.5), high * 0.062); })), { part, move, high: 0.7, thick: 0.004 });
  p.put(level + 4, '#4a4638', clumps.flatMap(([a, b, r]) => count(3, () => circle(...(at(a + between(d, -0.6, 0.6) * r, b + between(d, -0.6, 0.3) * r) as [number, number]), high * 0.0105, 7))), { part, move, thick: 0.004 });
}
const SOUTH: Style = { walls: ['#f4ead4'], roofs: ['#b8694a'], trim: '#fbf5e4', doors: ['#2f6f8c'], tops: ['eaves'], pane: 'plain', shop: 0, tile: 0.026 };
const oliveGrove: Place = {
  when: 'the country in Greece, Italy, Spain or the south of France, now or in ancient times: olive trees, vines, a low white house, cypresses, dry walls, goats and shepherds; a farm or villa there (Attica, Tuscany, Corfu)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [wall, roof, door, white] = pick(d, [['#f6eedc', '#c98d66', '#2f7096', 1], ['#dcbb85', '#b5613f', '#4f7a63', 0], ['#e9d3a6', '#a9573c', '#7a4a34', 0]] as const);
    const soil = '#d6b878';
    // Terraces climb the hill, each on a wall of stones, with olive trees like dots.
    const far = new Pile(making, 0.48);
    const step = (k: number) => (x: number) => 0.4 - k * 0.09 + (0.07 - k * 0.012) * Math.cos((x - way * 0.35) * 2.3);
    for (const k of [0, 1, 2]) {
      far.put(2 + k * 2, ['#b9ab6c', '#c3b06c', '#cdb472'][k], [land(HALF, step(k), 40)]);
      far.put(3 + k * 2, '#e3d2a4', [[...line(24, (t) => { const x = -HALF + 2 * HALF * t; return [x, step(k)(x) - 0.004] as [number, number]; }), ...line(24, (t) => { const x = HALF - 2 * HALF * t; return [x, step(k)(x) - 0.021] as [number, number]; })]]);
      const n = 9 - k;
      far.put(3 + k * 2, '#7a8f63', count(n, (i) => -0.84 + (1.68 * (i + 0.5 * (k % 2))) / (n - 1)).filter((x) => Math.abs(x) < 0.88 && (k < 1 || Math.abs(x + way * 0.36) > 0.12)).map((x) => bush(d, x, step(k)(x) + 0.018 + k * 0.006, 0.026 + k * 0.007, 7, 0.8)));
    }
    // A chapel up there, or a neighbour.
    const cx = -way * 0.36;
    const cy = step(1)(cx) - 0.03;
    far.put(5, white ? '#fbf6ea' : '#ecd9b0', [box(cx, cy, 0.12, 0.085), lathe(cx, cy, [[0.026, 0], [0.026, 0.12], [0, 0.15]])]).put(6, white ? '#3f7fa3' : '#b5613f', white ? [line(10, (t) => [cx + way * 0.03 + 0.03 * Math.cos(t * Math.PI), cy + 0.085 + 0.032 * Math.sin(t * Math.PI)] as [number, number])] : [[[cx - 0.07, cy + 0.08], [cx + 0.07, cy + 0.08], [cx + 0.05, cy + 0.115], [cx - 0.05, cy + 0.115]]]).put(6, '#5a4a44', [arch(cx, cy + 0.088, 0.014, 0.026, 6)]).lit([arch(cx - way * 0.03, cy, 0.022, 0.045, 6)], 6);
    const dark = new Pile(making, 0.3);
    dark.put(3, '#4f6b48', [way * 0.1, way * 0.17, way * 0.9, -way * 0.62, -way * 0.56].map((x) => cypress(d, x, 0.02, between(d, 0.44, 0.58))));
    // Vines on their stakes, row before row.
    for (const [k, y] of [0.115, 0.062].entries()) {
      const xs = count(8 - k, (n) => -way * (0.2 + 0.012 * k + n * (0.092 + k * 0.012))).filter((x) => Math.abs(x) < 0.9);
      dark.put(1 + k * 4, '#c9ac70', [box(0, 0, 1.84, y + 0.005)]);
      dark.put(2 + k * 4, '#7a5c44', xs.map((x) => box(x, y, 0.007, 0.1))).put(3 + k * 4, '#7d9a4c', [...xs.map((x) => bush(d, x, y + 0.062, 0.034, 7, 0.85)), rope(xs.map((x, n) => [x, y + 0.066 + (n % 2) * 0.008] as const), 0.022)]).put(4 + k * 4, '#6a3f5f', xs.flatMap((x, n) => (n % 2 ? [] : [0, 1, 2, 3].map((q) => circle(x + 0.012 + [-0.006, 0.006, 0, 0][q], y + 0.044 - [0, 0, 0.009, 0.018][q], 0.007, 8)))));
    }
    // The house: low, thick walls, a stair outside, and a vine over the door.
    const yard = new Pile(making, 0.14);
    const s: Style = { ...SOUTH, walls: [wall], roofs: [roof], doors: [door], trim: shift(wall, white ? -0.1 : 0.05) };
    const [hx, hw, hh] = [way * 0.57, 0.5, 0.22];
    const windows = [-0.36, 0.36].map((k) => hx + k * hw * way);
    const holes = windows.flatMap((x) => glass(yard, s, x, 0.085, 0.052, 0.075, true, door, 0.9));
    yard.put(0, GLASS, [box(hx, 0, hw - 0.02, hh - 0.01)]).put(2, wall, [{ ring: box(hx, 0, hw, hh), holes }]).put(3, shift(wall, -0.06), count(16, () => [between(d, hx - hw / 2 + 0.02, hx + hw / 2 - 0.02), between(d, 0.015, hh - 0.03)] as const).filter(([a]) => windows.every((x) => Math.abs(a - x) > 0.075)).map(([a, b]) => box(a, b, between(d, 0.016, 0.03), 0.01)));
    const upper = hx + way * 0.1;
    yard.put(0, GLASS, [box(upper, hh, 0.26, 0.12)]).put(2, shift(wall, -0.02), [{ ring: box(upper, hh - 0.01, 0.28, 0.15), holes: glass(yard, s, upper, hh + 0.05, 0.05, 0.062, true, door, 0.7) }]);
    if (white) yard.put(4, shift(wall, 0.02), [box(hx, hh - 0.004, hw + 0.016, 0.018), box(upper, hh + 0.136, 0.296, 0.016)]).put(3, shift(wall, 0.03), [box(hx - way * 0.17, hh + 0.012, 0.04, 0.06), [[hx - way * 0.17 - 0.028, hh + 0.072], [hx - way * 0.17 + 0.028, hh + 0.072], [hx - way * 0.17, hh + 0.09]]]);
    else yard.put(4, yard.open(shift(roof, -0.07)), [[[hx - hw / 2 - 0.02, hh - 0.012], [hx + hw / 2 + 0.02, hh - 0.012], [hx + hw / 2 - 0.02, hh + 0.05], [hx - hw / 2 + 0.02, hh + 0.05]], [[upper - 0.165, hh + 0.13], [upper + 0.165, hh + 0.13], [upper + 0.12, hh + 0.2], [upper - 0.12, hh + 0.2]]]).put(5, yard.open(roof), [...tiles(hx, hh - 0.014, hw + 0.04, hw - 0.04, 0.066, 0.026), ...tiles(upper, hh + 0.128, 0.33, 0.24, 0.074, 0.026)]);
    yard.chimneys.push([hx - way * 0.17, hh + 0.095]);
    const dx = hx - way * 0.02;
    yard.put(3, s.trim, [arch(dx, 0, 0.088, 0.152, 10)]).put(4, door, [arch(dx, 0, 0.066, 0.138, 10)]);
    yard.lit([arch(dx, 0.098, 0.044, 0.034, 6)], 7);
    yard.put(6, '#8a6a4c', [box(dx - 0.13, 0, 0.011, 0.185), box(dx + 0.13, 0, 0.011, 0.185), box(dx, 0.182, 0.33, 0.011)]).put(8, '#6f8f45', [...count(9, (n) => bush(d, dx - 0.14 + n * 0.035, 0.19 + (n % 2) * 0.008, 0.026, 7, 0.75)), ...count(4, (n) => bush(d, dx + 0.13 + 0.006 * (n % 2 ? 1 : -1), 0.04 + n * 0.04, 0.017, 6))]).put(9, '#6a3f5f', [-0.09, 0.02, 0.085].flatMap((q) => [0, 1, 2, 3, 4].map((k) => circle(dx + q + [-0.008, 0.008, 0, -0.004, 0.001][k], 0.17 - [0, 0, 0.011, 0.011, 0.022][k], 0.008, 8))));
    yard.put(3, '#bf6b42', [[dx - 0.07, 0.044], [dx + 0.07, 0.038]].map(([x, h]) => lathe(x, 0, [[h * 0.3, 0], [h * 0.46, h * 0.85], [h * 0.54, h * 0.86], [h * 0.54, h]]))).put(4, '#d9506a', [dx - 0.07, dx + 0.07].flatMap((x) => count(4, (n) => circle(x + (n - 1.5) * 0.013, 0.052 + (n % 2) * 0.012, 0.0095, 8))));
    // Old trees on both sides, as the wings of the stage.
    const near = new Pile(making, 0.05);
    olive(near, -way * 0.68, 0, 0.62, way);
    // A well in the middle, and goats that look for something green.
    const herd = new Pile(making, 0.13);
    const ox = way * 0.1;
    herd.put(4, '#c9b48c', [box(ox, 0, 0.15, 0.075)]).put(5, shift('#c9b48c', 0.06), [box(ox, 0.07, 0.17, 0.014)]).put(5, shift('#c9b48c', -0.08), count(9, (n) => box(ox + ((n % 3) - 1) * 0.046 + (Math.floor(n / 3) % 2 ? 0.012 : -0.008), 0.008 + Math.floor(n / 3) * 0.021, 0.034, 0.014)), { thick: 0.003 });
    herd.put(3, '#6b4a34', [box(ox - 0.062, 0.07, 0.011, 0.125), box(ox + 0.062, 0.07, 0.011, 0.125), box(ox, 0.188, 0.155, 0.012)]).put(3.5, IRON, [circle(ox, 0.172, 0.013, 12), box(ox, 0.115, 0.004, 0.06)]).put(5, '#8f6242', [lathe(ox, 0.092, [[0.012, 0], [0.017, 0.03]])]);
    goat(herd, -way * 0.12, 0.1, -way, '#f0e4cc');
    goat(herd, -way * 0.25, 0.082, way, '#7a5436');
    const edge = new Pile(making, 0);
    blocks(edge, way > 0 ? 0.5 : -0.92, way > 0 ? 0.92 : -0.5, 0.085, '#d8c49a');
    edge.put(1, '#8f9a5c', [bush(d, way * 0.88, 0.1, 0.05, 7), bush(d, way * 0.62, 0.09, 0.035, 7)]).put(5, '#9a6fa8', count(12, (n) => { const x = way * (0.56 + n * 0.028); return circle(x, 0.1 + 0.03 * Math.abs(Math.sin(n * 2.3)), 0.0075, 7); }));
    cat(edge, way * 0.75, 0.085, 0.1, -way, '#39323a', 6);
    // A jar for the oil, and a basket with what was picked.
    const jx = -way * 0.82;
    edge.put(3, '#bd6c43', [lathe(jx, 0, [[0.02, 0], [0.03, 0.012], [0.064, 0.09], [0.06, 0.13], [0.026, 0.158], [0.024, 0.186], [0.036, 0.2]])]).put(2, '#bd6c43', [-1, 1].map((k) => rope([[jx + k * 0.024, 0.182], [jx + k * 0.062, 0.17], [jx + k * 0.058, 0.128]], 0.011))).put(4, '#8f4a30', [box(jx, 0.094, 0.127, 0.006), box(jx, 0.108, 0.124, 0.006)]);
    const kx = -way * 0.66;
    edge.put(3, '#55603a', count(11, (n) => circle(kx + (n - 5) * 0.0125, 0.066 + (n % 2) * 0.009 + 0.006 * Math.cos((n - 5) * 0.3), 0.0105, 9))).put(4, '#c39a58', [[[kx - 0.062, 0], [kx + 0.062, 0], [kx + 0.082, 0.064], [kx - 0.082, 0.064]]]).put(5, '#94703c', [box(kx, 0.054, 0.168, 0.012), ...count(3, (r) => count(7 - (r % 2), (n) => box(kx + (n - 3 + (r % 2) * 0.5) * 0.02, 0.006 + r * 0.016, 0.01, 0.01))).flat()]);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, more: [range(making, 0.44, 0.64, '#8aa0b0', 1.4)] }), far.layer(-0.5), dark.layer(-0.41), yard.layer(-0.27), herd.layer(-0.16, 80, -1), near.layer(0.04), edge.layer(0.52)],
      ground: ground(mood, soil, '#c4b070', 0.3, 'sand', false, mood.weather === 'snow' ? [] : [
        // Flat stones to the door, and thin grass.
        { colour: thin(mood.tone('#f3e6c6', 0.05).top, 0.8), shapes: count(13, (n) => { const t = n / 12; const [x, z, r] = [way * (0.5 - 0.62 * t ** 1.4) + (n % 2 ? 0.035 : -0.035), -0.2 + t * 0.86, 0.05 + 0.02 * t]; return { ring: line(9, (u) => { const a = u * Math.PI * 2; const q = r * (1 + 0.12 * Math.sin(a * 2 + n)); return [x + q * Math.cos(a), z + q * 0.55 * Math.sin(a)] as [number, number]; }) }; }) },
        { colour: thin(mood.tone('#93a05c', 0.08).top, 0.45), shapes: [[-0.66, 0.1, 0.25], [0.34, 0.38, 0.17], [-0.34, 0.42, 0.13], [0.72, 0.16, 0.18]].map(([a, b, r]) => ({ ring: line(26, (t) => { const q = t * Math.PI * 2; const w = r * (1 + 0.13 * Math.sin(q * 5 + a * 9) + 0.07 * Math.sin(q * 9)); return [way * a + w * Math.cos(q), b + w * 0.5 * Math.sin(q)] as [number, number]; }) })) },
      ]),
      rows: rows({ back: { z: -0.21 }, middle: { taken: [way > 0 ? [-0.95, -0.55] : [0.55, 0.95]] } }),
      fire: glow(mood, way * 0.5, 0.3, 0),
    };
  },
};

/** A long low hut of boards, seen from its end: a door, a window on either side, and a stovepipe. */
function barrack(p: Pile, x: number, y: number, wide: number, long: number, way: number, wood: string) {
  const [w, h, rise] = [wide / 2, wide * 0.5, wide * 0.2];
  const back = x + way * long;
  // The side goes away from us, so it gets lower.
  p.put(1, shift(wood, -0.09), [[[x + way * w * 0.9, y], [back, y + 0.012], [back, y + h * 0.82], [x + way * w * 0.9, y + h]]]).put(3, '#4f4c4c', [[[x, y + h + rise + 0.012], [x + way * w * 1.12, y + h - 0.008], [back + way * 0.006, y + h * 0.82 - 0.004], [back - way * (w * 0.75), y + (h + rise) * 0.86]]]);
  const n = Math.floor(long / 0.09);
  const panes = count(n, (k) => { const [a, b] = [x + way * (w + 0.025 + k * 0.075), x + way * (w + 0.06 + k * 0.075)]; const top = mix(h * 0.76, h * 0.62, k / n); return [[a, y + h * 0.42 + k * 0.001], [b, y + h * 0.42 + k * 0.001], [b, y + top], [a, y + top]] as Spot[]; }).filter((r) => (r[1][0] - back) * way < -0.01);
  p.lit(panes.filter(() => p.home(0.7)), 3, '#e8c47c').put(2, '#39404a', panes);
  const holes = [-1, 1].map((k) => box(x + k * w * 0.58, y + h * 0.42, wide * 0.15, h * 0.34));
  p.put(3, wood, [{ ring: [[x - w, y], [x + w, y], [x + w, y + h], [x, y + h + rise], [x - w, y + h]], holes }]).put(2, '#39404a', holes.map((r) => r.map(([a, b]) => [a, b] as const)));
  for (const r of holes) if (p.home(0.8)) p.lit([r], 2.5, '#e8c47c');
  p.put(4, shift(wood, -0.075), [...count(Math.floor(h / 0.02), (k) => box(x, y + k * 0.02 + 0.012, wide, 0.003)).filter((_, k) => k * 0.02 + 0.012 < h * 0.38 || k * 0.02 + 0.012 > h * 0.8), box(x, y, wide * 0.27, h * 0.78)]).put(5, shift(wood, -0.16), [box(x, y, wide * 0.21, h * 0.72), ...holes.flatMap((_, k) => { const cx = x + (k ? 1 : -1) * w * 0.58; return [box(cx, y + h * 0.42, 0.004, h * 0.34), box(cx, y + h * 0.58, wide * 0.15, 0.004)]; })]).put(6, '#5a4a40', [box(x, y - 0.002, wide * 0.36, 0.012), box(x, y + 0.01, wide * 0.29, 0.01)]);
  p.put(4, '#4f4c4c', [[[x + w + 0.014, y + h - 0.012], [x, y + h + rise + 0.016], [x - w - 0.014, y + h - 0.012], [x - w - 0.014, y + h + 0.004], [x, y + h + rise + 0.034], [x + w + 0.014, y + h + 0.004]]]);
  const px = x + way * (w + long * 0.18);
  p.put(1, '#3a3a40', [box(px, y + h, 0.014, rise + 0.07), box(px, y + h + rise + 0.066, 0.026, 0.01)]);
  p.chimneys.push([px, y + h + rise + 0.08]);
}
/** Posts that lean over at the top, with wire between them: a row from here to there. */
function barbed(p: Pile, from: number, to: number, y: (x: number) => number, high: number, lean: number, step: number, level = 3, post = '#8f8a82') {
  const n = Math.round((to - from) / step);
  const at = (k: number) => mix(from, to, k / n);
  const over = high * 0.16;
  p.put(level + 1, post, count(n + 1, (k) => rope([[at(k), y(at(k))], [at(k), y(at(k)) + high * 0.84], [at(k) + lean * over * 0.4, y(at(k)) + high * 0.93], [at(k) + lean * over, y(at(k)) + high]], high * 0.045, high * 0.03)));
  const run = (v: number): Ring => rope(line(n * 4, (t) => { const x = mix(from, to, t); return [x + (v > 0.84 ? lean * over * (v - 0.84) * 6 : 0), y(x) + high * v - high * 0.012 * Math.abs(Math.sin(t * n * Math.PI))] as [number, number]; }), 0.0032);
  const wires = [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.97];
  p.put(level, '#4c4a4e', wires.map(run), { thick: 0.002 });
  // The barbs.
  p.put(level, '#4c4a4e', wires.flatMap((v, r) => count(n * 3, (k) => { const x = mix(from, to, (k + 0.3 + (r % 2) * 0.4) / (n * 3)); const [a, b] = [x + (v > 0.84 ? lean * over * (v - 0.84) * 6 : 0), y(x) + high * v - 0.002]; return beam([a - 0.004, b - 0.0055], [a + 0.004, b + 0.0055], 0.0024); })), { thick: 0.002 });
}
const camp: Place = {
  when: 'a camp of wooden huts behind barbed wire, with a watchtower and bare ground: prisoners, a concentration or labour camp, prisoners of war, an army camp or barracks',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const wood = pick(d, ['#8d7c6a', '#857a70', '#94806a']);
    const earth = pick(d, ['#a89a83', '#a3978a', '#ab9a7c']);
    // Flat land, a dark wood far away, and more huts than one can count.
    const far = new Pile(making, 0.6);
    far.put(1, '#5f6a62', count(26, (n) => { const x = -0.9 + n * 0.072; const h = between(d, 0.09, 0.15); return lathe(x, 0.1, [[0.042, 0], [0.03, h * 0.5], [0.012, h * 0.85], [0, h]]); }).concat([box(0, 0, 1.84, 0.13)]));
    far.put(2, shift(earth, 0.02), [land(HALF, () => 0.1)]);
    const rest = new Pile(making, 0.42);
    for (const k of [0, 1, 2, 3]) { const x = way * (-0.2 + k * 0.155); rest.put(2, wood, [[[x - 0.06, 0.07], [x + 0.06, 0.07], [x + 0.06, 0.125], [x, 0.155], [x - 0.06, 0.125]]]).put(3, '#4f4c4c', [[[x - 0.068, 0.12], [x, 0.157], [x + 0.068, 0.12], [x + 0.068, 0.131], [x, 0.17], [x - 0.068, 0.131]]]).put(3, '#4a4442', [box(x, 0.07, 0.022, 0.042)]).lit([box(x - 0.036, 0.092, 0.015, 0.018), box(x + 0.036, 0.092, 0.015, 0.018)].filter(() => rest.home(0.6)), 3, '#e8c47c'); }
    rest.put(4, earth, [land(HALF, () => 0.072)]);
    const fence = new Pile(making, 0.28);
    barbed(fence, -0.9, 0.9, () => 0.02, 0.27, way, 0.15, 3);
    // The tower, with a lamp that can look everywhere.
    const tower = new Pile(making, 0.22);
    const [tx, ty] = [-way * 0.36, 0.45];
    const beams = '#6a5848';
    tower.put(2, beams, [...[-1, 1].map((k) => rope([[tx + k * 0.105, 0], [tx + k * 0.068, ty]], 0.017)), ...count(3, (n) => { const [a, b] = [n * 0.15, (n + 1) * 0.15]; const w = (y: number) => 0.105 - (0.037 * y) / ty; return [beam([tx - w(a), a], [tx + w(b), b], 0.008), beam([tx + w(a), a], [tx - w(b), b], 0.008), box(tx, b - 0.006, w(b) * 2, 0.01)]; }).flat()]);
    tower.put(1, shift(beams, -0.05), [...[-0.02, 0.02].map((k) => beam([tx + way * 0.09 + k, 0], [tx + way * 0.02 + k, ty], 0.005)), ...count(11, (n) => { const t = (n + 0.5) / 11; return box(tx + way * mix(0.09, 0.02, t), ty * t, 0.04, 0.005); })]);
    tower.put(1, '#33343a', [box(tx, ty + 0.08, 0.15, 0.08)]).put(4, wood, [box(tx, ty, 0.2, 0.08), ...[-1, 0, 1].map((k) => box(tx + k * 0.083, ty + 0.07, 0.012, 0.095))]).put(5, shift(wood, -0.08), [...count(3, (n) => box(tx, ty + 0.02 + n * 0.02, 0.2, 0.003)), box(tx, ty + 0.076, 0.21, 0.01), box(tx, ty - 0.004, 0.216, 0.012)]).put(5, '#4f4c4c', [[[tx - 0.135, ty + 0.158], [tx + 0.135, ty + 0.158], [tx + 0.03, ty + 0.225], [tx - 0.03, ty + 0.225]]]);
    // Somebody is up there: only a cap and shoulders.
    tower.put(2, '#26272d', [lathe(tx - way * 0.035, ty + 0.075, [[0.028, 0], [0.026, 0.018], [0.009, 0.026], [0.013, 0.04], [0.017, 0.048], [0.01, 0.058], [0, 0.06]])]);
    const lx = tx + way * 0.06;
    tower.put(6, IRON, [circle(lx, ty + 0.1, 0.027, 18), box(lx, ty + 0.074, 0.01, 0.02)]).lit([circle(lx + way * 0.004, ty + 0.1, 0.02, 16)], 7, '#fff2cc', { part: 'searchlight', ...(tower.night && { shine: { at: [lx + way * 0.05, ty + 0.06], wide: 1.1, much: 0.75, colour: '#fff0c8' } }) });
    const huts = new Pile(making, 0.13);
    barrack(huts, way * 0.52, 0, 0.36, 0.42, way, wood);
    barrack(huts, -way * 0.8, 0, 0.24, 0.16, -way, wood);
    huts.smoke(1, 1.2, '#cfcac0');
    // A lamp under a tin shade, on its pole.
    const near = new Pile(making, 0.05);
    const px = way * 0.8;
    near.put(3, '#6a5c50', [rope([[px, 0], [px, 0.66]], 0.02, 0.015)]).put(3, IRON, [rope([[px, 0.62], [px - way * 0.06, 0.65], [px - way * 0.12, 0.63]], 0.008), lathe(px - way * 0.12, 0.585, [[0.044, 0], [0.036, 0.018], [0.012, 0.036], [0.01, 0.048]]), beam([px, 0.54], [px - way * 0.07, 0.642], 0.006)]);
    near.lit([circle(px - way * 0.12, 0.582, 0.016, 12)], 2, '#ffe4a8', { part: 'lamp', ...(near.night && { shine: { at: [px - way * 0.12, 0.56], wide: 0.9, much: 0.55, colour: '#ffdc9a' } }) });
    const edge = new Pile(making, 0);
    // Wire at the edge of the page as well, and tufts that nobody trod on.
    for (const k of [-1, 1]) barbed(edge, k > 0 ? 0.52 : -0.9, k > 0 ? 0.9 : -0.52, () => 0, 0.2, k, 0.19, 3, '#7d766c');
    edge.put(5, '#8b8a5c', count(18, (n) => { const x = (n % 2 ? 1 : -1) * between(d, 0.5, 0.91); return [[x - 0.008, 0], [x + 0.008, 0], [x + between(d, -0.012, 0.012), between(d, 0.025, 0.055)]] as Spot[]; }));
    return {
      layers: [heaven(making, { clouds: 3 }), far.layer(-0.52), rest.layer(-0.46), fence.layer(-0.39), tower.layer(-0.35), huts.layer(-0.26), near.layer(0.03), edge.layer(0.52)],
      ground: ground(mood, earth, '#97907e', 0.3, 'sand'),
      rows: rows(),
      fire: glow(mood, -way * 0.2, 0.5, 0, 0.4, '#ffe6b8'),
    };
  },
};

export const TOWN: Record<string, Place> = {
  village, 'old street': oldStreet, city, market, castle, harbour, station, suburb, 'small town': smallTown, 'african village': africanVillage, factory, ruins, 'ancient city': ancientCity, 'eastern city': easternCity, 'city of domes': domed, canal, venice: lagoon, bridge, 'baseball field': ballpark, 'football ground': goalmouth, 'english farm': englishFarm, 'olive grove': oliveGrove, camp,
};
