/** Places that are no landscape and no town: other worlds, old wars, a circus, a stage, a table. */
import { arch, between, box, circle, cloud, hills, land, line, star, type Dice } from '../draw';
import type { Outline, Ring } from '../cut';
import { blend, shift } from '../colour';
import type { Mood } from '../mood';
import type { Tone } from '../paper';
import type { Card, Layer } from '../scene';
import { HALF, heaven, sheet as fold, type Making, type Place } from './common';

type Spot = readonly [number, number];
type Shapes = readonly (Outline | Ring)[];
const { PI, sin, cos, abs, max, min } = Math;

/** At the back every sheet leans as the sky does (80 degrees), or it would go through it when the book shuts. */
const sheet = (z: number, cards: Card[], degrees = z < -0.2 ? 80 : 78, way?: 1 | -1): Layer => fold(z, cards, degrees, way);

const pick = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];
const sideOf = (d: Dice): 1 | -1 => (d() < 0.5 ? -1 : 1);
/** Nothing may hang over the edge of the page: it would stick out of the shut book. What goes further bends in, or it would look cut off. */
const tuck = (x: number) => (abs(x) <= HALF ? x : Math.sign(x) * (HALF + 0.045 * Math.tanh((abs(x) - HALF) / 0.12)));
const outline = (s: Outline | Ring): Outline => {
  const { ring, holes }: Outline = 'ring' in s ? s : { ring: s };
  return { ring: ring.map(([x, y]) => [tuck(x), y] as const), holes };
};
/** Cards on top of each other, the first at the back: close together, or they come through the cover when the book shuts. Shapes of one colour share a card: that is quicker to draw. */
const pile = (lift: number, ...all: [Shapes, Tone, Partial<Card>?][]): Card[] =>
  all.flatMap(([shapes, tone, more], n) => (shapes.length ? [{ shapes: shapes.map(outline), tone, lift: lift + n * 0.0088, ...more }] : []));

/** The upper half of an egg: the smaller `full`, the more it bulges. */
const dome = (x: number, y: number, wide: number, high: number, full = 1): Ring => line(20, (t) => [x + (wide / 2) * Math.sign(cos(PI * t)) * abs(cos(PI * t)) ** full, y + high * sin(PI * t)]);
/** Turned round 0, 0, then made larger, then put there. */
const put = (ring: Ring, x: number, y: number, size = 1, turn = 0, wide = size): Ring => ring.map(([a, b]) => [x + (a * cos(turn) - b * sin(turn)) * wide, y + (a * sin(turn) + b * cos(turn)) * size] as const);
/** A soft line through these spots. */
const bend = (spots: readonly Spot[], steps = 5): Spot[] =>
  spots.slice(0, -1).flatMap((b, n) => {
    const [a, c, e] = [spots[max(0, n - 1)], spots[n + 1], spots[min(spots.length - 1, n + 2)]];
    const on = (t: number, i: 0 | 1) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - e[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + e[i]) * t ** 3);
    return line(steps, (t) => [on(t, 0), on(t, 1)]).slice(0, n === spots.length - 2 ? undefined : -1);
  });
/** A strip of paper along a line: a rope, a branch, a road. */
function strip(spots: readonly Spot[], wide: (t: number) => number): Ring {
  const sides = spots.map(([x, y], n) => {
    const [a, b] = [spots[max(0, n - 1)], spots[min(spots.length - 1, n + 1)]];
    const half = max(0.0008, wide(n / (spots.length - 1)) / 2) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    return [[x - (b[1] - a[1]) * half, y + (b[0] - a[0]) * half], [x + (b[1] - a[1]) * half, y - (b[0] - a[0]) * half]] as const;
  });
  return [...sides.map((s) => s[0]), ...sides.map((s) => s[1]).reverse()];
}
const bar = (a: Spot, b: Spot, wide: number, end = wide) => strip([a, b], (t) => wide + (end - wide) * t);
/** A piece of a flat ring, from one angle to another. */
const hoop = (x: number, y: number, rx: number, ry: number, inner: number, from = 0, to = PI * 2, turn = 0): Ring => {
  const run = (k: number, t: number): [number, number] => [rx * k * cos(from + (to - from) * t), ry * k * sin(from + (to - from) * t)];
  return put([...line(40, (t) => run(1, t)), ...line(40, (t) => run(inner, 1 - t))], x, y, 1, turn);
};
/** From here in this direction, and then rolled up like a fern. */
function curl(from: Spot, heading: number, long: number, r: number, way: 1 | -1, turns = 1.2): Spot[] {
  const [a, b] = [from[0] + cos(heading) * long, from[1] + sin(heading) * long];
  const [x, y] = [a + cos(heading + (way * PI) / 2) * r, b + sin(heading + (way * PI) / 2) * r];
  const start = heading - (way * PI) / 2;
  return [from, [(from[0] + a) / 2, (from[1] + b) / 2], ...line(Math.round(turns * 16), (t) => [x + cos(start + way * t * turns * 2 * PI) * r * (1 - 0.72 * t), y + sin(start + way * t * turns * 2 * PI) * r * (1 - 0.72 * t)])];
}
/** Land with blades of grass on it that bend over, higher towards the edges so that the middle stays free. */
function grass(d: Dice, low: number, high: number, few = 60): Outline {
  const blades = Math.round(few * 1.5);
  const lean = between(d, -0.3, 0.3);
  const foot = (x: number) => low * (0.8 + 0.2 * cos(x * 3 + lean * 9));
  const w = (HALF / blades) * 0.98;
  const top = line(blades, (t, n) => [HALF * (2 * t - 1), n]).flatMap(([x], n) => {
    const h = between(d, 0.3, 1) * high * (0.35 + 0.65 * abs(x / HALF) ** 1.5) * (n % 3 ? 1 : 0.5) * (0.5 + 0.6 * abs(sin(x * 7 + lean * 20)));
    const to = h * (lean + between(d, -0.45, 0.45));
    const y = foot(x);
    return [[x - w, y], [x - w * 0.62 + to * 0.12, y + h * 0.4], [x - w * 0.2 + to * 0.45, y + h * 0.78], [x + to, y + h], [x + w * 0.22 + to * 0.4, y + h * 0.68], [x + w * 0.66 + to * 0.1, y + h * 0.3], [x + w, y]] as Spot[];
  });
  return { ring: [[-HALF, 0], ...top.map(([x, y]) => [max(-HALF, min(HALF, x)), max(0, y)] as const), [HALF, 0]] };
}
/** A bank of clouds from edge to edge. */
export function bank(d: Dice, low: number, high: number, bumps: number): Outline {
  const humps = line(bumps, (t) => [HALF * (2 * t - 1) + between(d, -0.04, 0.04), between(d, 0.8, 1.25)]).map(([x, k]) => ({ x, r: ((HALF * 1.35) / bumps) * k, y: between(d, low, high) }));
  return land(HALF, (x) => max(low * 0.6, ...humps.map((h) => (abs(x - h.x) < h.r ? h.y - h.r * 0.6 + Math.sqrt(h.r ** 2 - (x - h.x) ** 2) : 0))), 130);
}
/** Heads in a row, over the line `y`, and all below them down to `foot`. */
function heads(d: Dice, from: number, to: number, r: number, y: (x: number) => number, foot: (x: number) => number): Ring {
  const count = Math.round((to - from) / (r * 2.5));
  const step = (to - from) / count;
  const top = Array.from({ length: count }, (_, n) => {
    const [x, up] = [from + step * (n + 0.5), between(d, 0, r * 0.7)];
    return [[x - step / 2, y(x)] as Spot, ...line(7, (t) => [x - cos(t * PI) * r, y(x) + up + r * 0.4 + sin(t * PI) * r]), [x + step / 2, y(x)] as Spot];
  }).flat();
  return [...top, ...line(20, (t) => [to + (from - to) * t, foot(to + (from - to) * t)])];
}
/** The crown of a tree or a bush: scallops all round. */
function leafy(d: Dice, x: number, y: number, wide: number, high = wide, lobes = 11): Ring {
  const [from, all] = [between(d, 0, 7), Array.from({ length: lobes }, () => between(d, 0.88, 1.08))];
  return line(lobes * 6, (t) => {
    const u = min(t * lobes, lobes - 0.001);
    const r = all[Math.floor(u)] * (0.84 + 0.16 * sin(PI * (u % 1)) ** 0.7);
    return [x + (wide / 2) * r * cos(t * 2 * PI + from), y + (high / 2) * r * sin(t * 2 * PI + from)];
  }).slice(0, -1);
}
/** Leaves by themselves on something green: small almonds that point where they like. */
const leaves = (d: Dice, spots: readonly Spot[], size: number): Ring[] => spots.map(([x, y]) => put([[-1, 0], [-0.4, 0.36], [0.3, 0.36], [1, 0], [0.3, -0.36], [-0.4, -0.36]], x, y, size * between(d, 0.75, 1.2), between(d, 0, PI)));
/** A tree with a round crown in three greens over its boughs, that moves in the wind. */
function tree(d: Dice, mood: Mood, [x, y, high]: readonly [number, number, number], green: string, far: number, lift: number, part: string, wide = 0.72): Card[] {
  const [w, top] = [high * wide * between(d, 0.94, 1.06), y + high * 0.66];
  const more: Partial<Card> = { part, move: { how: 'rock', far: 0.012, takes: between(d, 4, 7), about: [x, y], after: d() * 7 } };
  const wood = high * 0.05;
  return pile(lift,
    [[leafy(d, x + w * 0.06, top - high * 0.02, w, high * 0.66, 13)], mood.tone(shift(green, -0.075), far, { high: 0.9 }), more],
    [[strip([[x - wood * 0.2, y], [x, y + high * 0.2], [x, y + high * 0.62]], (t) => wood * (1.5 - 0.9 * t)), bar([x, y + high * 0.3], [x - w * 0.2, y + high * 0.52], wood * 0.6, wood * 0.3), bar([x, y + high * 0.36], [x + w * 0.2, y + high * 0.55], wood * 0.55, wood * 0.3)], mood.tone('#5f4632', far), more],
    [[leafy(d, x - w * 0.2, top + high * 0.02, w * 0.56, high * 0.36, 9), leafy(d, x + w * 0.2, top + high * 0.05, w * 0.52, high * 0.34, 9), leafy(d, x - w * 0.02, top + high * 0.19, w * 0.54, high * 0.3, 9)], mood.tone(green, far, { high: 0.9 }), more],
    [[leafy(d, x - w * 0.23, top + high * 0.06, w * 0.34, high * 0.2, 8), leafy(d, x - w * 0.02, top + high * 0.23, w * 0.34, high * 0.17, 8), leafy(d, x + w * 0.2, top + high * 0.1, w * 0.26, high * 0.15, 7), ...leaves(d, [[x - w * 0.36, top - high * 0.12], [x + w * 0.34, top - high * 0.08], [x + w * 0.1, top - high * 0.14], [x - w * 0.12, top - high * 0.1], [x + w * 0.02, top + high * 0.06]], high * 0.022)], mood.tone(shift(green, 0.065, 1.05), far, { high: 0.9 }), more]);
}
/** Flowers on stalks, with two leaves at each foot. */
function posy(d: Dice, spots: readonly Spot[], y: number, size: number, petals = 5) {
  const all = spots.map(([x, h]) => ({ x, h, to: x + between(d, -0.15, 0.15) * h }));
  return {
    green: all.flatMap(({ x, h, to }): Ring[] => [strip(bend([[x, y], [x + (to - x) * 0.3, y + h * 0.55], [to, y + h]], 4), () => 0.006), ...[-1, 1].map((k): Ring => [[x, y], [x + k * h * 0.16, y + h * 0.28], [x + k * h * 0.3, y + h * 0.56], [x + k * h * 0.09, y + h * 0.3]])]),
    petals: all.map(({ h, to }): Ring => line(petals * 6, (t) => { const r = size * (0.5 + 0.5 * abs(sin(t * petals * PI)) ** 0.6); return [to + r * cos(t * 2 * PI), y + h + r * sin(t * 2 * PI)]; }).slice(0, -1) as Ring),
    hearts: all.map(({ h, to }) => circle(to, y + h, size * 0.34, 12)),
  };
}
/** The edge of a land or a leaf that is never straight: a rough round shape. */
function blob(d: Dice, x: number, y: number, r: number, squash = 0.75, steps = 44): Ring {
  const [a, b, c, e] = [between(d, 0, 7), between(d, 0, 7), between(d, 0, 7), between(d, 0, 7)];
  return line(steps, (t): [number, number] => { const v = t * PI * 2; const k = r * (1 + 0.2 * sin(2 * v + a) + 0.13 * sin(3 * v + b) + 0.08 * sin(7 * v + c) + 0.04 * sin(12 * v + e)); return [x + k * cos(v), y + k * squash * sin(v)]; }).slice(0, -1);
}
/** Nothing of it lies outside this disc. */
const inDisc = (ring: Ring, x: number, y: number, r: number): Ring => ring.map(([a, b]) => { const far = Math.hypot(a - x, b - y); return far > r ? [x + ((a - x) * r) / far, y + ((b - y) * r) / far] as const : [a, b] as const; });
/** A wall with battlements on it. */
const battlements = (from: number, to: number, y: number, high: number, teeth: number): Ring => {
  const w = (to - from) / (teeth * 2 - 1);
  return [[from, y], ...Array.from({ length: teeth }, (_, n): Spot[] => { const x = from + n * 2 * w; return [[x, high], [x + w, high], ...(n < teeth - 1 ? [[x + w, high - w * 0.9], [x + 2 * w, high - w * 0.9]] as Spot[] : [])]; }).flat(), [to, y]];
};

/** People in a row on a stand: their shoulders and all below them, and their faces. */
export function crowd(d: Dice, from: number, to: number, r: number, y: (x: number) => number, foot: (x: number) => number): { bodies: Ring; faces: Ring[]; some: Ring[] } {
  const count = Math.round((to - from) / (r * 2.7));
  const step = (to - from) / count;
  const all = Array.from({ length: count }, (_, n) => ({ x: from + step * (n + 0.5), up: between(d, 0, r * 0.8), scarf: d() < 0.4 }));
  const shoulders = ({ x, up }: (typeof all)[number]) => line(6, (t): [number, number] => [x - cos(t * PI) * step * 0.48, y(x) + up + sin(t * PI) * r * 0.9]);
  return {
    bodies: [...all.flatMap((one) => shoulders(one)), ...line(20, (t): [number, number] => [to + (from - to) * t, foot(to + (from - to) * t)])],
    faces: all.map(({ x, up }) => circle(x, y(x) + up + r * 1.5, r * 0.8, 10)),
    some: all.filter((one) => one.scarf).map((one) => [...shoulders(one), [one.x + step * 0.42, y(one.x) - r], [one.x - step * 0.42, y(one.x) - r]] as Spot[]),
  };
}
/** A heap of clouds that towers up: every lobe is round, and the whole a hill. */
export function tower(d: Dice, x: number, y: number, wide: number, high: number, lobes = 7): Outline {
  const all = line(lobes - 1, (t) => [x + (t - 0.5) * wide * 0.84, y + high * 0.72 * sin(PI * (0.1 + 0.8 * t)) ** 1.3 * between(d, 0.86, 1.1)]).map(([a, b], n) => ({ x: a, y: b, r: (wide / lobes) * between(d, 0.85, 1.1) * (n === 0 || n === lobes - 1 ? 0.75 : 1) }));
  const top = line(90, (t): [number, number] => { const at = x + (t - 0.5) * wide; return [at, y + max(0.004, ...all.map((l) => (abs(at - l.x) < l.r ? l.y - y + Math.sqrt(l.r ** 2 - (at - l.x) ** 2) : 0)))]; });
  return { ring: [[x + wide / 2, y], [x - wide / 2, y], ...top] };
}
/** A tree without leaves. */
function bare(d: Dice, x: number, y: number, high: number, twigs = 4): Ring[] {
  const all: Ring[] = [];
  const grow = (from: Spot, a: number, long: number, wide: number, left: number) => {
    const to: Spot = [from[0] + cos(a) * long, from[1] + sin(a) * long];
    const by = between(d, -0.13, 0.13) * long;
    all.push(strip(bend([from, [(from[0] + to[0]) / 2 - sin(a) * by, (from[1] + to[1]) / 2 + cos(a) * by], to], 3), (t) => wide * (1 - 0.5 * t)));
    if (left) for (const way of [-1, 1]) grow(to, a + way * between(d, 0.25, 0.75) + (PI / 2 - a) * 0.12, long * between(d, 0.62, 0.82), wide * 0.55, left - 1);
  };
  all.push([[x - high * 0.07, y - 0.01], [x + high * 0.07, y - 0.01], [x + high * 0.03, y + high * 0.08], [x - high * 0.03, y + high * 0.08]]);
  grow([x, y], PI / 2 + between(d, -0.12, 0.12), high * 0.32, high * 0.075, twigs);
  return all;
}
/** A plume of smoke that leans with the wind, in one piece. */
function smoke(d: Dice, x: number, y: number, high: number, wide: number, lean = 0.3): Ring {
  const puffs = line(8, (t) => [t, 0]).map(([t], n) => ({ x: x + lean * high * t ** 1.5 + (n % 2 ? 1 : -1) * between(d, 0.08, 0.2) * wide * (0.5 + t), y: y + high * t, r: wide * (0.2 + 0.36 * t) * between(d, 0.88, 1.12) }));
  const last = puffs[8];
  const edge = (way: 1 | -1) => line(60, (t) => {
    const at = y + t * (high + last.r * 0.97);
    return [Math.max(...puffs.filter((p) => abs(p.y - at) < p.r).map((p) => way * p.x + Math.sqrt(p.r ** 2 - (p.y - at) ** 2)), way * (x + lean * high * t) + 0.01) * way, at];
  });
  return [...edge(1), ...edge(-1).reverse()];
}

const lit = (mood: Mood) => mood.dark > 0.3;
/** Grass on the page: at night it takes the blue of the moon, or it would turn grey. */
const meadow = (mood: Mood, green: string, far = 0) => mood.tone(blend(green, '#2f7f86', 0.4 * mood.dark), far).top;
/** Glass or a lantern: it burns when it is dark. */
const lamp = (mood: Mood, colour = '#ffd27a', glow = 1.2, day = blend(colour, '#e9dcc0', 0.4)): Tone => (lit(mood) ? { top: colour, glow } : mood.tone(day));
/** What a lamp or a fire throws on everything near it, when it is dark. */
const light = (mood: Mood, at: [number, number, number], much: number, colour = '#ffcf90') => (lit(mood) ? { fire: { at, much: much * mood.dark, colour } } : {});
const shine = (mood: Mood, at: Spot, wide: number, much = 0.5, colour = '#ffc873'): Partial<Card> => (lit(mood) ? { shine: { at: [...at], wide, much, colour } } : {});

/** When it snows, it lies thick on all that is green, the hills and the trees and the grass, and thin on the rest: so there is colour left. */
const frost = (mood: Mood, colour: string, dry: Tone): Tone => {
  if (mood.falls !== 'snow' || dry.glow) return dry;
  const [r, g, b] = [1, 3, 5].map((n) => parseInt(colour.slice(n, n + 2), 16));
  const [green, white] = [g > r && g > b * 1.06, blend('#eef4fc', mood.over, mood.much * 0.6)];
  return { ...dry, top: blend(dry.top, white, green ? 0.72 : 0.16), low: blend(dry.low ?? dry.top, white, green ? 0.5 : 0.05) };
};

/** The same hour with other colours over it: tone looks at the ones it was made with. */
const tinted = (mood: Mood): Mood => ({
  ...mood,
  tone: (colour, far = 0, more = {}) => {
    const seen = blend(blend(colour, mood.over, mood.much * (mood.time === 'night' ? 1 : 0.5 + 0.5 * min(1, far * 2))), mood.haze, min(0.9, far * 0.75));
    return frost(mood, colour, { top: seen, low: blend(seen, mood.haze, 0.1 + 0.3 * far), high: 0.35, ...more });
  },
});
/** A light of its own, whatever the hour is outside: in space and under the ground. */
const own = (mood: Mood, look: Pick<Mood, 'top' | 'low' | 'haze' | 'over' | 'much'>): Mood => tinted({ ...mood, ...look, time: 'night', weather: 'clear', falls: undefined, dark: 1 });

/** A round planet: the disc, stripes across it, and its dark side. */
function globe(x: number, y: number, r: number, turn: number, bands: Spot[], dark: 1 | -1 = 1) {
  const on = (v: number) => Math.sqrt(max(0, r * r - v * v));
  return {
    disc: circle(x, y, r, 44),
    bands: bands.map(([a, b]) => put([...line(8, (t) => [on(r * (a + (b - a) * t)), r * (a + (b - a) * t)]), ...line(8, (t) => [-on(r * (b + (a - b) * t)), r * (b + (a - b) * t)])], x, y, 1, turn)),
    dark: put([...line(24, (t) => [r * cos(PI * (t - 0.5)), r * sin(PI * (t - 0.5))]), ...line(24, (t) => [r * 0.62 * cos(PI * (0.5 - t)), r * sin(PI * (0.5 - t))])], x, y, 1, dark > 0 ? -0.5 : PI + 0.5),
  };
}
const stars = (d: Dice, count: number, y: (x: number) => number, r = 0.013): Ring[] => Array.from({ length: count }, () => between(d, -0.88, 0.88)).map((x) => star(x, y(x), r * between(d, 0.6, 1.3)));

const space: Place = {
  when: 'in space, among planets and stars',
  make: ({ d, mood: day }) => {
    const [top, low, haze, warm, cool] = pick(d, [['#101542', '#43479c', '#7d62b8', '#e58a5a', '#5fb0b5'], ['#0d2145', '#2d6f8e', '#4a8fae', '#e8a24e', '#c9718a'], ['#1d1240', '#7a4790', '#b5689c', '#e9a765', '#5f9fc9']]);
    const mood = own(day, { top, low, haze, over: top, much: 0.12 });
    const s = sideOf(d);
    const [x, y, r] = [s * between(d, 0.42, 0.46), between(d, 0.8, 0.84), between(d, 0.16, 0.18)];
    const turn = s * between(d, 0.25, 0.45);
    const big = globe(x, y, r, turn, [[-0.78, -0.62], [-0.44, -0.16], [0.06, 0.2], [0.42, 0.62], [0.78, 0.86]], s);
    const small = globe(-s * 0.7, 0.9, 0.07, 0.4, [[-0.3, 0], [0.3, 0.5]], s);
    // Another world, so near that only its upper half comes over the clouds.
    const [wx, wy, wr] = [-s * 0.44, 0.24, 0.38];
    const world = globe(wx, wy, wr, 0, [], s);
    const lands = [[-0.35, 0.55, 0.3], [0.42, 0.5, 0.22], [0.05, 0.86, 0.17], [-0.75, 0.2, 0.22], [0.2, 0.2, 0.2], [0.8, 0.12, 0.2]].map(([a, b, k]) => inDisc(blob(d, wx + a * wr, wy + b * wr, k * wr, 0.7), wx, wy, wr * 0.985));
    const wisps = [[-0.1, 0.7, 0.5], [0.35, 0.36, 0.42], [-0.5, 0.38, 0.4]].map(([a, b, k]) => inDisc(strip(bend([[wx + (a - k) * wr, wy + (b - 0.05) * wr], [wx + a * wr, wy + b * wr], [wx + (a + k) * wr, wy + (b - 0.09) * wr]], 8), (t) => 0.026 * sin(PI * t)), wx, wy, wr * 0.98));
    const dust = (z: number, a: number, b: number, bumps: number, colour: string, n: number) => {
      const ground = bank(d, a, b, bumps);
      const on = (at: number) => ground.ring.reduce((best, p) => (p[1] && abs(p[0] - at) < abs(best[0] - at) ? p : best), [9, 0] as Spot)[1];
      const inner: Outline = { ring: ground.ring.map(([p, q]) => [p, q > 0 ? max(0.004, q * 0.72 - 0.012 + 0.012 * sin(p * 11 + n)) : 0] as const) };
      const move: Card['move'] = { how: 'drift', far: 0.014, takes: 11 + n * 2, after: n };
      return sheet(z, pile(0, [[ground], { top: colour, low: blend(top, colour, 0.5), high: b * 1.2, glow: 0.12 }, { move }], [[inner], { top: blend(top, colour, 0.72), low: blend(top, colour, 0.35), high: b }, { move: { ...move, far: 0.007 } }], [stars(d, 12, (at) => on(at) * between(d, 0.15, 0.8)), { top: '#ffe9b8', glow: 1.3 }, { thick: 0.003 }]));
    };
    // Stars that people have seen pictures in.
    const picture = (at: Spot, size: number, dots: readonly Spot[], lines: readonly Spot[]): { lines: Ring[]; dots: Ring[] } => {
      const on = (n: number): Spot => [at[0] + dots[n][0] * size, at[1] + dots[n][1] * size];
      return { lines: lines.map(([a, b]) => bar(on(a), on(b), 0.0032)), dots: dots.map((_, n) => star(...on(n), 0.017, 4, 0.42)) };
    };
    const plough = picture([-s * 0.36, 0.9], 0.3, [[0, 0], [0.26, -0.1], [0.45, -0.14], [0.64, -0.3], [0.96, -0.28], [1, -0.56], [0.66, -0.54]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]);
    const queen = picture([s * 0.6, 0.52], 0.2, [[0, 0], [0.28, 0.3], [0.5, 0], [0.8, 0.26], [1, -0.08]], [[0, 1], [1, 2], [2, 3], [3, 4]]);
    // A satellite with two wings that comes by.
    const [ax, ay] = [s * 0.1, 0.64];
    const craft = (rings: Ring[]) => rings.map((ring) => put(ring, ax, ay, 1, s * 0.35));
    const comes: Partial<Card> = { part: 'craft', move: { how: 'drift', far: 0.05, takes: 21 } };
    const ruts = [[-0.8, 0.075, 0.07], [-0.62, 0.035, 0.05], [-0.34, 0.025, 0.036], [0.1, 0.02, 0.03], [0.4, 0.03, 0.045], [0.7, 0.05, 0.065], [0.86, 0.1, 0.045]];
    const moon = (at: number) => 0.055 + 0.075 * (at / HALF) ** 2 + 0.01 * sin(at * 9 + turn * 9);
    return {
      layers: [
        heaven({ d, mood }, { clouds: 0, sun: false, more: pile(0.022,
          [[...plough.lines, ...queen.lines], { top: blend(low, '#cfd6ff', 0.45), glow: 0.4 }, { thick: 0.002 }],
          [[...plough.dots, ...queen.dots], { top: '#fff4d2', glow: 1.6 }, { thick: 0.003 }],
          [[small.disc], mood.tone(cool, 0.15)], [small.bands, mood.tone(shift(cool, 0.1), 0.15)], [[small.dark], mood.tone(shift(cool, -0.14), 0.15)],
          [[strip([[s * 0.24, 1.16], [s * 0.1, 1.1], [s * -0.05, 1.01]], (t) => 0.002 + 0.034 * t), strip([[s * 0.16, 1.15], [s * 0.05, 1.08], [s * -0.05, 1.01]], (t) => 0.002 + 0.02 * t)], { top: '#a8b8f0', glow: 0.8 }, { move: { how: 'drift', far: 0.05, takes: 17 }, part: 'comet' }],
          [[star(s * -0.06, 1.005, 0.046, 5, 0.5)], { top: '#fff2cf', glow: 1.4 }, { move: { how: 'drift', far: 0.05, takes: 17 }, part: 'comet', shine: { at: [s * -0.06, 1.0], wide: 0.4, much: 0.5, colour: '#ffe9b8' } }]) }),
        sheet(-0.49, pile(0,
          [[hoop(x, y, r * 2, r * 0.56, 0.86, 0, PI, turn), hoop(x, y, r * 1.62, r * 0.45, 0.8, 0, PI, turn)], mood.tone(shift(warm, 0.06), 0.1)],
          [[big.disc], mood.tone(warm, 0), { shine: { at: [x, y], wide: r * 5, much: 0.3, colour: warm }, part: 'planet' }],
          [big.bands, mood.tone(shift(warm, 0.1), 0), { part: 'planet', thick: 0.004 }],
          [[put(circle(0, 0, r * 0.2, 20, 0.55), x + r * 0.2 * s, y - r * 0.3, 1, turn)], mood.tone('#c4573a', 0), { part: 'planet', thick: 0.004 }],
          [[big.dark], mood.tone(shift(warm, -0.17), 0.1), { part: 'planet' }],
          [[hoop(x, y, r * 2, r * 0.56, 0.86, PI, PI * 2, turn)], mood.tone(shift(warm, 0.16), 0)],
          [[hoop(x, y, r * 1.62, r * 0.45, 0.8, PI, PI * 2, turn)], mood.tone('#f0d9ae', 0)])),
        sheet(-0.43, [
          ...pile(0,
            [[circle(wx, wy, wr * 1.07, 60)], { top: blend(cool, '#e8fbff', 0.35), glow: 0.35 }, { shine: { at: [wx, wy], wide: wr * 3.6, much: 0.32, colour: cool } }],
            [[circle(wx, wy, wr, 60)], mood.tone('#3f7fa8', 0)], [lands, mood.tone('#6f9f5e', 0)], [wisps, mood.tone('#f2f4ee', 0), { move: { how: 'drift', far: 0.008, takes: 15 }, thick: 0.004 }],
            [[world.dark], mood.tone('#1c3560', 0)]).map((c) => ({ ...c, part: 'world' })),
          ...pile(0.05, [craft([box(-0.085, -0.026, 0.09, 0.052), box(0.085, -0.026, 0.09, 0.052), bar([-0.05, 0], [0.05, 0], 0.008)]), mood.tone('#d9a648'), comes],
            [craft([...[-0.105, -0.065, 0.065, 0.105].flatMap((a) => [box(a, -0.021, 0.032, 0.018), box(a, 0.003, 0.032, 0.018)])]), mood.tone('#3a5f9a'), { ...comes, thick: 0.003 }],
            [craft([box(0, -0.032, 0.05, 0.064), bar([0, 0.03], [0, 0.056], 0.006), dome(0, 0.05, 0.05, -0.016)]), mood.tone('#e9e2d2'), comes]),
        ]),
        dust(-0.36, 0.22, 0.36, 7, blend(top, haze, 0.9), 1),
        dust(-0.26, 0.14, 0.24, 8, blend(blend(top, haze, 0.75), warm, 0.32), 4),
        dust(-0.14, 0.07, 0.15, 6, blend(top, cool, 0.5), 2),
        sheet(0.48, pile(0, [[land(HALF, moon, 60)], mood.tone('#a9a3c4', 0, { high: 0.12 })], [ruts.map(([a, b, k]) => circle(a, min(b, moon(a) - k * 0.5), k, 24, 0.36)), mood.tone('#8a84aa')], [ruts.map(([a, b, k]) => circle(a, min(b, moon(a) - k * 0.5) + k * 0.07, k * 0.8, 24, 0.3)), mood.tone('#5f5a86')])),
      ],
      ground: { colour: blend(top, low, 0.3), far: blend(low, haze, 0.35), second: haze, drawn: 'stars' },
      rows: {
        back: { z: -0.3, on: () => 0.2, far: 0.3, tall: 0.2 },
        middle: { z: -0.08, on: () => 0.06, far: 0.08, tall: 0.3 },
        front: { z: 0.28, on: () => 0.02, far: 0, tall: 0.36 },
        air: { z: -0.12, on: () => 0.56, far: 0, tall: 0.3 },
      },
      falls: 'stars',
      light: { dark: 1, key: '#eceaff', much: 2.7, sky: '#a3aef2', floor: '#4a4a98', soft: 1.6, behind: blend(top, '#05060f', 0.45) },
    };
  },
};

/** A pillar of rock that the wind has eaten at, with a stone balanced on it: the rock, its layers, and the side that lies in the shade. */
function spire(d: Dice, x: number, wide: number, high: number): { rock: Ring; bands: Ring[]; shade: Ring } {
  const lean = between(d, -0.08, 0.08);
  const half = bend([1.6, 1.12, 0.84, 0.94, 0.64, 0.72, 0.46, 0.34, 0.8, 0.94, 0.7, 0.12].map((k, n): Spot => [(wide / 2) * k * between(d, 0.92, 1.08), high * [0, 0.08, 0.22, 0.34, 0.47, 0.58, 0.7, 0.77, 0.82, 0.89, 0.96, 1][n]]), 4);
  const at = (k: number, way: number): Spot => [x + way * half[k][0] + lean * half[k][1], half[k][1]];
  const count = half.length - 1;
  return {
    rock: [...half.map((_, k) => at(k, 1)), ...half.map((_, k) => at(count - k, -1))],
    bands: [5, 9, 14, 19, 25, 34, 38].map((k) => [at(k, -1), at(k + 1, -1), at(k + 2, -1), [at(k + 1, 0)[0], at(k + 2, 0)[1] - high * 0.012], at(k + 2, 1), at(k + 1, 1), at(k, 1), [at(k, 0)[0], at(k, 0)[1] - high * 0.014]]),
    shade: [...half.map((_, k) => at(k, 1)), ...half.map((_, k) => at(count - k, 0.3 + 0.16 * sin((count - k) * 0.9)))],
  };
}

const planet: Place = {
  when: 'on a strange planet, science fiction',
  make: ({ d, mood: plain }) => {
    const [air, dust, rock, plant] = pick(d, [['#8f4466', '#f29a78', '#b34a36', '#2f8a83'], ['#a05a92', '#f0b066', '#5f4a98', '#c9506a'], ['#cf7a4a', '#f0d08a', '#3a7a7c', '#a8456a']]);
    const night = plain.time === 'night';
    // The blue of our night would turn this red earth grey, so here the dark is violet.
    const mood = tinted({ ...plain, top: blend(plain.top, air, night ? 0.6 : 0.82), low: night ? blend(plain.low, '#b85a78', 0.62) : blend(plain.low, shift(dust, 0.05), 0.78), haze: night ? blend(plain.haze, '#a8567e', 0.6) : blend(plain.haze, dust, 0.66), ...(night && { over: '#53265e', much: 0.42 }) });
    const s = sideOf(d);
    const [x, y, r] = [s * between(d, 0.38, 0.44), 0.84, between(d, 0.21, 0.24)];
    const turn = s * 0.32;
    const moon = globe(x, y, r, turn, [[-0.7, -0.5], [-0.24, 0.06], [0.3, 0.42]], s);
    const face = lit(mood) ? '#f7d9b8' : blend(mood.low, '#fff6e6', 0.55);
    const far = (c: string, f: number, more?: Partial<Tone>): Tone => { const t = mood.tone(c, 0, more); return { ...t, top: blend(t.top, mood.low, f), low: blend(t.low ?? t.top, mood.low, min(0.95, f + 0.12)) }; };
    const rocks = (z: number, spots: Spot[], wide: number, f: number, low: number, more: Card[] = []) => {
      const all = spots.map(([at, high]) => spire(d, at, wide * between(d, 0.8, 1.25), high));
      return sheet(z, [...pile(0, [all.map((a) => a.rock), far(rock, f, { high: 0.5 })], [all.flatMap((a) => a.bands), far(shift(rock, 0.1), f), { thick: 0.004 }], [all.map((a) => a.shade), far(shift(rock, -0.09), f, { high: 0.5 })]), ...more, ...pile(0.05, [[hills(d, HALF, low, low * 2, 1.6)], far(shift(dust, -0.1), f)])]);
    };
    // A bridge of rock that the wind has left standing.
    const [bx, bw] = [-s * 0.3, 0.3];
    const over: Ring = [...line(22, (t) => [bx - bw + 2 * bw * t, (0.46 + 0.02 * sin(t * 17)) * sin(PI * (0.06 + 0.88 * t)) ** 0.5]), [bx + bw, 0], [bx + bw * 0.62, 0], ...line(18, (t) => [bx + bw * (0.6 - 1.24 * t), 0.33 * sin(PI * t) ** 0.55 + 0.004]), [bx - bw, 0]] as Spot[];
    // Somebody lives here: domes with light in them, and a mast.
    const [hx, hy] = [s * 0.16, 0.08];
    const domes: [number, number][] = [[hx, 0.13], [hx + 0.16, 0.085], [hx - 0.14, 0.07]];
    const base = pile(0.026,
      [[bar([hx + 0.06, hy], [hx + 0.06, 0.4], 0.009, 0.005), bar([hx + 0.03, 0.31], [hx + 0.09, 0.31], 0.005), put(dome(0, 0, 0.07, 0.022), hx + 0.06, 0.35, 1, -0.6)], far('#e9e2d2', 0.2)],
      [domes.map(([a, k]) => dome(a, hy, k * 1.5, k * 1.1)), far('#eef0ea', 0.14, { high: 0.3 })],
      [domes.flatMap(([a, k]) => [-0.62, 0, 0.62].map((q) => strip(line(8, (t) => [a + q * k * 0.75 * cos((PI / 2) * t), hy + k * 1.1 * sin((PI / 2) * t)]), () => 0.005))), far('#8f9aa6', 0.2), { thick: 0.003 }],
      [[...domes.flatMap(([a, k]) => [-0.36, 0.36].map((q) => circle(a + q * k * 0.75, hy + k * 0.42, k * 0.13, 14))), circle(hx + 0.06, 0.405, 0.011, 12)], lamp(mood, '#ffd98a', 1.4, '#4a7a90'), shine(mood, [hx, 0.16], 0.8, 0.5)]);
    // Plants like sea lilies: a handful of stalks from one foot, each with a light at its end.
    const lilies = [-s * 0.74, s * 0.8].map((at, n) => ({ at, stalks: [-0.95, -0.45, 0.05, 0.5, 0.9].map((a, k) => { const h = [0.44, 0.3][n] * [0.62, 0.86, 1, 0.8, 0.55][k] * between(d, 0.9, 1.1); return bend([[at + a * 0.02, 0], [at + a * h * 0.18, h * 0.5], [at + a * h * 0.6, h * 0.9], [at + a * h * 0.86, h * (0.94 - abs(a) * 0.1)]], 6); }) }));
    const crystals = [[-0.86, 0.13, 0.3], [-0.8, 0.2, 0.05], [-0.73, 0.12, -0.35], [0.88, 0.17, -0.12], [0.81, 0.12, 0.25]].map(([at, h, a]) => ({ left: put([[-h * 0.17, 0], [0, 0], [0, h], [-h * 0.17, h * 0.74]], at, 0.03, 1, a), right: put([[0, 0], [h * 0.17, 0], [h * 0.17, h * 0.7], [0, h]], at, 0.03, 1, a) }));
    const pits = [[-0.42, 0.02, 0.13], [0.3, 0.2, 0.1], [0.58, -0.1, 0.09], [-0.2, 0.4, 0.075], [-0.7, 0.32, 0.08]];
    return {
      layers: [
        heaven({ d, mood }, { sun: false, clouds: 1, more: pile(0.022,
          [[circle(-s * 0.5, 1.0, 0.06, 30)], lamp(mood, '#ffe2b4', 0.9, blend(mood.low, '#ffffff', 0.4))],
          [[hoop(x, y, r * 1.75, r * 0.46, 0.8, 0, PI, turn)], lit(mood) ? { top: '#e9b48c', glow: 0.5 } : { top: blend(face, dust, 0.6) }],
          [[moon.disc], lamp(mood, '#f7d9b8', 0.75, face), { ...shine(mood, [x, y], r * 4.5, 0.4, '#ffd9b0'), part: 'moon' }],
          [moon.bands, lit(mood) ? { top: '#eebf98', glow: 0.6 } : { top: blend(face, dust, 0.42) }, { thick: 0.004, part: 'moon' }],
          [[moon.dark], lit(mood) ? { top: blend('#f7d9b8', mood.top, 0.4), glow: 0.5 } : { top: blend(face, mood.top, 0.32) }, { part: 'moon' }],
          [[hoop(x, y, r * 1.75, r * 0.46, 0.8, PI, PI * 2, turn)], lit(mood) ? { top: '#ffe2bc', glow: 0.7 } : { top: blend(face, '#ffffff', 0.35) }]) }),
        sheet(-0.5, pile(0, [[over], far(rock, 0.6, { high: 0.5 })], [[strip(line(20, (t) => [bx - bw * 0.86 + bw * 1.72 * t, 0.4 * sin(PI * (0.08 + 0.84 * t)) ** 0.5]), (t) => 0.016 + 0.008 * sin(t * 20))], far(shift(rock, 0.1), 0.58), { thick: 0.004 }])),
        rocks(-0.44, [[-0.78, 0.45], [-0.56, 0.62], [s * 0.44, 0.38], [0.66, 0.6], [0.86, 0.46]], 0.15, 0.42, 0.06, base),
        rocks(-0.24, [[s * 0.7, 0.62], [s * 0.88, 0.4], [-s * 0.84, 0.46]], 0.18, 0.12, 0.03),
        sheet(0.08, [
          ...lilies.flatMap(({ at, stalks }, n) => {
            const more: Partial<Card> = { part: `lily${n}`, move: { how: 'rock', far: 0.025, takes: 6 + n, about: [at, 0], after: n * 2 } };
            return pile(n * 0.004, [stalks.map((p) => strip(p, (t) => 0.024 - 0.015 * t)), mood.tone(plant, 0.02, { high: 0.3 }), more],
              [stalks.map((p, k) => star(...p.at(-1)!, [0.032, 0.04, 0.052, 0.04, 0.03][k], 7, 0.62)), mood.tone(shift(plant, 0.12), 0.02), more],
              [stalks.map((p, k) => circle(...p.at(-1)!, [0.017, 0.022, 0.03, 0.022, 0.016][k], 18)), lamp(mood, '#ffe08a', 1.3), { ...more, ...shine(mood, stalks[2].at(-1)!, 0.6, 0.45) }],
              [[dome(at, 0, 0.15, 0.055), dome(at + 0.12, 0, 0.09, 0.034)], mood.tone(shift(plant, -0.08), 0.02), { part: `lily${n}` }]);
          }),
        ]),
        sheet(0.48, pile(0,
          [crystals.map((c) => c.left), lit(mood) ? { top: '#a8e6dc', low: '#4a9a9a', high: 0.2, glow: 0.7 } : mood.tone('#a8dcd2')], [crystals.map((c) => c.right), lit(mood) ? { top: '#5fb5b5', low: '#2f6f80', high: 0.2, glow: 0.5 } : mood.tone('#5fa8a8')],
          [[[-0.64, 0.1], [0.62, 0.08], [0.71, 0.13]].map(([at, h]) => dome(at, 0.03, h * 0.8, h, 0.6)), mood.tone(plant, 0, { high: 0.2 })],
          [[[-0.64, 0.1], [0.62, 0.08], [0.71, 0.13]].flatMap(([at, h]) => [[-0.2, 0.6], [0.14, 0.75], [0.2, 0.4], [-0.08, 0.32]].map(([a, b]) => circle(at + a * h, 0.03 + b * h, h * 0.055, 10))), lamp(mood, '#ffe08a', 1.2)],
          [[hills(d, HALF, 0.045, 0.085, 1.8)], mood.tone(blend(dust, rock, 0.6), 0)])),
      ],
      ground: { colour: mood.tone(dust).top, far: far(dust, 0.35).top, drawn: 'sand', flat: [
        { colour: mood.tone(blend(dust, rock, 0.36)).top, shapes: pits.map(([a, b, k]) => ({ ring: circle(a, b, k, 30, 0.8) })) },
        { colour: mood.tone(shift(dust, 0.06)).top, shapes: pits.map(([a, b, k]) => ({ ring: circle(a, b, k, 30, 0.8), holes: [circle(a + k * 0.06, b - k * 0.07, k * 0.84, 30, 0.76)] })) },
      ] },
      rows: {
        back: { z: -0.34, on: () => 0.08, far: 0.4, tall: 0.2 },
        middle: { z: -0.06, on: () => 0, far: 0.1, tall: 0.3, taken: [[-0.95, -0.6], [0.6, 0.95]] },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.38, on: () => 0.68, far: 0.15, tall: 0.24 },
      },
      ...light(mood, [s * 0.62, 0.4, 0.2], 0.9, '#ffe0a0'),
      light: { behind: blend(plain.light.behind, air, 0.25), ...(night && { key: '#ffdcd8', much: 2.5, floor: '#7a4a78' }) },
    };
  },
};

/** A long flag with two tails that hangs from a cross-bar, with a border and a sign on it. */
function banner(mood: Mood, x: number, high: number, colour: string, n: number, sign: Ring): Card[] {
  const w = high * 0.32;
  const more: Partial<Card> = { move: { how: 'rock', far: 0.018, takes: 4 + n, about: [x, 0], after: n * 1.3 }, part: `banner${n}` };
  const cloth = (k: number, up: number): Ring => [[x - (w / 2) * k, high * (0.93 - up)], [x + (w / 2) * k, high * (0.93 - up)], [x + w * 0.46 * k, high * (0.3 + up * 1.7)], [x + w * 0.23 * k, high * (0.36 + up)], [x, high * (0.46 + up * 0.4)], [x - w * 0.23 * k, high * (0.36 + up)], [x - w * 0.46 * k, high * (0.3 + up * 1.7)]];
  return pile(n * 0.006,
    [[bar([x, 0], [x, high], 0.016), bar([x - w * 0.62, high * 0.93], [x + w * 0.62, high * 0.93], 0.014), circle(x - w * 0.63, high * 0.93, 0.013, 12), circle(x + w * 0.63, high * 0.93, 0.013, 12), star(x, high * 1.03, 0.034, 4, 0.45)], mood.tone('#8a5c34'), more],
    [[cloth(1, 0)], mood.tone('#e6c27a', 0, { high: high * 0.8 }), more], [[cloth(0.84, 0.022)], mood.tone(colour, 0, { high: high * 0.8 }), more],
    [[put(sign, x, high * 0.72, w * 0.29)], mood.tone('#f0dcae'), more]);
}

/** Hills under snow are white, however far away. */
const whitened = (mood: Mood) => (colour: string) => (mood.weather === 'snow' ? blend(colour, '#f3f5f9', 0.84) : colour);

const battlefield: Place = {
  when: 'a battlefield long ago: knights, armies, spears and banners',
  make: (making) => {
    const { d, mood } = making;
    const white = whitened(mood);
    const s = sideOf(d);
    const [mine, theirs] = pick(d, [['#a8322d', '#2f5489'], ['#2c5f73', '#b8862e'], ['#7a2f4a', '#3f6b43']]);
    // Behind it all a castle on its rock, and two hosts that go down the slopes towards each other.
    const [cx, wave] = [s * 0.06, between(d, 0, 7)];
    const ridge = (x: number) => 0.32 + 0.12 * Math.exp(-(((x - cx) / 0.24) ** 2)) + 0.07 * abs(x) + 0.012 * sin(x * 9 + wave);
    const slope = (x: number) => 0.17 + 0.16 * abs(x) ** 1.3 + 0.012 * sin(x * 7 + wave);
    const keep = (x: number, w: number, y: number, high: number): Ring => battlements(x - w / 2, x + w / 2, y, high, 3);
    const cap = (x: number, w: number, y: number, high: number): Ring => [[x - w * 0.62, y], [x + w * 0.62, y], [x, y + high]];
    const troops = [-0.84, -0.6, -0.38, 0.38, 0.6, 0.84].map((x) => ({ x: x + between(d, -0.02, 0.02), wide: between(d, 0.085, 0.105), lean: -Math.sign(x) * between(d, 0.06, 0.16) }));
    const pikes = troops.flatMap(({ x, wide, lean }) => line(8, (t) => [x + (2 * t - 1) * wide * 0.92, between(d, 0.12, 0.17)]).map(([at, h]) => ({ at, h, lean: lean + between(d, -0.05, 0.05) })));
    const shields = troops.flatMap(({ x, wide }) => line(4, (t) => [x + (2 * t - 1) * wide * 0.8, 0]).map(([at]): Ring => put([[-0.016, 0.016], [0.016, 0.016], [0.016, -0.002], [0, -0.02], [-0.016, -0.002]], at, slope(at) + 0.008)));
    const troop = ({ x, wide }: (typeof troops)[number], up: number) => heads(d, x - wide, x + wide, 0.0165, (at) => slope(at) + up, (at) => slope(at) - 0.05);
    const tents = [[-0.68, 0.4], [-0.4, 0.27], [0.42, 0.29], [0.7, 0.42]].map(([x, h]) => [x + between(d, -0.03, 0.03), h * between(d, 0.94, 1.06)] as Spot);
    const roof = (x: number, h: number, a: number, b: number): Ring => [[x, h], [x + h * 0.16 * a, h * 0.8], [x + h * 0.5 * a, h * 0.56], [x + h * 0.44 * a, h * 0.48], [x + h * 0.44 * b, h * 0.48], [x + h * 0.5 * b, h * 0.56], [x + h * 0.16 * b, h * 0.8]];
    const flap = (x: number, h: number): Ring[] => Array.from({ length: 6 }, (_, k): Ring => { const a = x - h * 0.45 + k * h * 0.15; return [[a, h * 0.57], [a + h * 0.15, h * 0.57], [a + h * 0.15, h * 0.52], [a + h * 0.075, h * 0.45], [a, h * 0.52]]; });
    const shield = (k: number) => put([[-0.075, 0.08], [0, 0.065], [0.075, 0.08], ...line(10, (t) => [0.075 * cos((t * PI) / 2) ** 0.7, -0.1 * sin((t * PI) / 2)]), ...line(10, (t) => [-0.075 * cos(((1 - t) * PI) / 2) ** 0.7, -0.1 * sin(((1 - t) * PI) / 2)])], s * 0.8, 0.15, k, s * 0.2);
    const sign = pick(d, [star(0, 0, 1, 5, 0.45), [[-0.2, 1], [0.2, 1], [0.2, 0.3], [0.8, 0.3], [0.8, -0.1], [0.2, -0.1], [0.2, -1], [-0.2, -1], [-0.2, -0.1], [-0.8, -0.1], [-0.8, 0.3], [-0.2, 0.3]] as Ring, circle(0, 0, 0.7)]);
    // A machine that throws stones: two trestles, an arm with a weight at one end.
    const [mx, my] = [-s * 0.16, 0.07];
    const engine = (rings: Ring[]) => rings.map((r) => r.map(([a, b]) => [mx + s * a, my + b] as const));
    const helm = (ring: Ring) => put(ring, -s * 0.58, 0.075, 1, -s * 0.12);
    const sword = (rings: Ring[]) => rings.map((r) => put(r, -s * 0.78, 0.0, 1, -s * 0.16));
    return {
      layers: [
        heaven(making, { more: pile(0.03,
          [[keep(cx - 0.1, 0.066, 0.4, 0.62), keep(cx + 0.11, 0.074, 0.4, 0.67), keep(cx, 0.17, 0.4, 0.55), keep(cx + 0.03, 0.05, 0.5, 0.73)], mood.tone('#a59a8c', 0.52, { high: 0.8 })],
          [[cap(cx - 0.1, 0.066, 0.622, 0.09), cap(cx + 0.11, 0.074, 0.672, 0.1), cap(cx + 0.03, 0.05, 0.73, 0.09)], mood.tone(theirs, 0.45)],
          [[arch(cx - 0.02, 0.43, 0.045, 0.07), box(cx - 0.1, 0.54, 0.014, 0.03), box(cx + 0.11, 0.58, 0.014, 0.03), box(cx - 0.05, 0.5, 0.012, 0.024), box(cx + 0.04, 0.5, 0.012, 0.024), box(cx + 0.03, 0.66, 0.012, 0.026)], lamp(mood, '#ffcf7a', 1.2, '#54505a'), shine(mood, [cx, 0.52], 0.6, 0.35)],
          [[land(HALF * 0.98, ridge)], mood.tone(white('#7f9070'), 0.62, { high: 0.45 })]) }),
        sheet(-0.5, pile(0,
          [[...pikes.map(({ at, h, lean }) => put([[-0.003, -0.03], [0.003, -0.03], [0.003, h], [0.009, h], [0, h + 0.036], [-0.009, h], [-0.003, h]], at, slope(at), 1, lean)), ...troops.map(({ x, lean }) => put(box(0, 0, 0.006, 0.27), x, slope(x), 1, lean))], mood.tone('#5a4a44', 0.32)],
          [troops.map(({ x, lean }) => put([[0, 0.27], [0.1, 0.244], [0.07, 0.224], [0.1, 0.198], [0, 0.186]], x, slope(x), 1, lean)), mood.tone(theirs, 0.16)],
          [troops.map((t) => troop(t, 0.035)), mood.tone('#5f6470', 0.38)], [troops.map((t) => troop(t, 0.012)), mood.tone('#8a909a', 0.3)],
          [shields, mood.tone(theirs, 0.18), { thick: 0.004 }],
          [[land(HALF, slope)], mood.tone(white('#6f8752'), 0.36, { high: 0.35 })])),
        sheet(-0.4, [
          ...pile(0,
            [tents.flatMap(([x, h]) => [bar([x - h * 0.44, h * 0.5], [x - h * 0.62, 0.02], 0.004), bar([x + h * 0.44, h * 0.5], [x + h * 0.62, 0.02], 0.004)]), mood.tone('#8a6a4a', 0.2), { thick: 0.003 }],
            [tents.map(([x, h]): Ring => [[x - h * 0.4, 0], [x + h * 0.4, 0], [x + h * 0.42, h * 0.55], [x - h * 0.42, h * 0.55]]), mood.tone('#efe2c4', 0.16)],
            [tents.flatMap(([x, h]) => [-0.36, -0.2, 0.13, 0.29].map((a): Ring => [[x + a * h, 0], [x + (a + 0.08) * h, 0], [x + (a + 0.08) * h, h * 0.52], [x + a * h, h * 0.52]])), mood.tone(mine, 0.18)],
            [tents.map(([x, h]): Ring => [[x - h * 0.1, 0.03], [x + h * 0.1, 0.03], [x + h * 0.02, h * 0.46], [x - h * 0.02, h * 0.46]]), lamp(mood, '#ffc56a', 1.1, '#4a3230'), shine(mood, [-0.6, 0.14], 0.7, 0.4)],
            [tents.map(([x, h]) => roof(x, h, 1, -1)), mood.tone(mine, 0.12)],
            [tents.flatMap(([x, h]) => [roof(x, h, 0.75, 0.38), roof(x, h, 0.02, -0.36), roof(x, h, -0.74, -1)]), mood.tone('#efe2c4', 0.1)],
            [tents.flatMap(([x, h]) => flap(x, h).filter((_, k) => k % 2 === 0)), mood.tone(mine, 0.08), { thick: 0.004 }], [tents.flatMap(([x, h]) => flap(x, h).filter((_, k) => k % 2)), mood.tone('#f4e8cc', 0.08), { thick: 0.004 }],
            [[hills(d, HALF, 0.03, 0.08, 1.3)], mood.tone(white('#66804f'), 0.24, { high: 0.2 })]),
          { shapes: tents.map(([x, h]) => ({ ring: [[x - 0.004, h * 0.97], [x + 0.004, h * 0.97], [x + 0.004, h + 0.04], [x + 0.08, h + 0.055], [x - 0.004, h + 0.085]] as Ring })), tone: mood.tone(theirs, 0.1), lift: 0.078 },
        ]),
        sheet(-0.27, pile(0,
          [engine([bar([-0.11, 0], [-0.01, 0.17], 0.016), bar([0.09, 0], [-0.01, 0.17], 0.016), bar([-0.15, 0.006], [0.14, 0.006], 0.018), bar([-0.07, 0.07], [0.05, 0.07], 0.01)]), mood.tone('#6d4a30', 0.16)],
          [engine([bar([0.075, 0.105], [-0.2, 0.31], 0.017, 0.009)]), mood.tone('#a8784c', 0.12)],
          [engine([[[0.045, 0.115], [0.105, 0.115], [0.115, 0.05], [0.035, 0.05]], hoop(-0.012, 0.17, 0.018, 0.018, 0.01), circle(-0.205, 0.3, 0.018, 12)]), mood.tone('#6f6a68', 0.12)],
          [[hills(d, HALF, 0.05, 0.085, 1.7)], mood.tone(white('#6f8a50'), 0.16, { high: 0.12 })])),
        sheet(-0.12, [...banner(mood, -0.82, 0.56, mine, 0, sign), ...banner(mood, 0.82, 0.6, mine, 1, sign), ...pile(0.05, [[grass(d, 0.02, 0.07, 46)], mood.tone('#5a7a48', 0.1)])]),
        sheet(0.48, pile(0,
          [[[s * 0.66, 0.2, 0.25], [s * 0.6, 0.17, -0.2], [-s * 0.88, 0.17, 0.25], [s * 0.9, 0.21, -0.28]].map(([x, h, a]) => put([[-0.004, 0], [0.004, 0], [0.004, h * 0.72], [0.02, h * 0.78], [0.02, h], [0, h * 0.94], [-0.02, h], [-0.02, h * 0.78], [-0.004, h * 0.72]], x, 0.03, 1, a)), mood.tone('#a8784c')],
          [sword([[[-0.014, 0.02], [0.014, 0.02], [0.012, 0.155], [-0.012, 0.155]]]), mood.tone('#c9ced0')], [sword([box(0, 0.15, 0.085, 0.015), bar([0, 0.16], [0, 0.205], 0.014), circle(0, 0.213, 0.013, 14)]), mood.tone('#c8963e')],
          [[shield(1)], mood.tone('#e2c078')], [[shield(0.86)], mood.tone(theirs)], [[put(sign, s * 0.8, 0.15, 0.042, s * 0.2)], mood.tone('#f0dcae')],
          [[helm([[-0.05, -0.05], [0.05, -0.05], [0.052, 0.01], ...line(12, (t): [number, number] => [0.05 * cos(PI * t), 0.012 + 0.052 * sin(PI * t)]), [-0.052, 0.01]])], mood.tone('#a8b0b6')],
          [[helm(box(0, 0.002, 0.084, 0.012)), helm(box(0, -0.05, 0.012, 0.06)), ...[-0.028, -0.014, 0.014, 0.028].map((a) => helm(box(a, -0.032, 0.005, 0.02)))], mood.tone('#4a4c56'), { thick: 0.004 }],
          [[helm(bend([[-0.045, 0.05], [-0.05, 0.1], [0, 0.118], [0.05, 0.1], [0.075, 0.06], [0.03, 0.078], [0, 0.066]], 4))], mood.tone(mine)],
          [[grass(d, 0.04, 0.11)], mood.tone('#4a6b3c')])),
      ],
      ...light(mood, [0, 0.3, 0], 0.8, '#ffb870'),
      ground: { colour: meadow(mood, '#7d8f55'), far: meadow(mood, '#7d8f55', 0.35), drawn: 'grass' },
      rows: {
        back: { z: -0.3, on: () => 0.03, far: 0.3, tall: 0.2 },
        middle: { z: -0.04, on: () => 0, far: 0.1, tall: 0.3, taken: [[-0.95, -0.68], [0.68, 0.95]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.45, on: () => 0.8, far: 0.2, tall: 0.22 },
      },
    };
  },
};

/** A tree that a shell has broken. */
function stump(d: Dice, x: number, high: number): Ring[] {
  const [w, lean] = [high * 0.075, between(d, -0.12, 0.12)];
  const at = (t: number, way: number): Spot => [x + lean * high * t + (way * w * (1 - 0.4 * t)) / 2, high * t];
  const limb = (t: number, way: 1 | -1) => bar(at(t, 0), [at(t, 0)[0] + way * high * between(d, 0.12, 0.24), high * (t + between(d, 0.1, 0.18))], w * 0.55, w * 0.1);
  return [[at(0, -1.7), at(0, 1.7), at(0.1, 1), at(0.88, 1), at(1, 0.6), at(0.9, 0.1), at(1.05, -0.4), at(0.92, -1), at(0.1, -1)], limb(0.55, 1), limb(0.68, -1)];
}
/** Posts with coils of wire between them. */
function wire(d: Dice, from: number, to: number, high: number, posts: number): Ring[] {
  const at = line(posts - 1, (t) => [from + (to - from) * t, 0]).map(([x]) => x);
  const loops = Math.round(((to - from) / high) * 2.2);
  const coil = line(loops * 14, (t) => [from + (to - from) * t + cos(t * loops * 2 * PI) * high * 0.3, high * (0.58 + 0.3 * sin(t * loops * 2 * PI))]);
  return [...at.flatMap((x) => [bar([x - high * 0.2, 0], [x + high * 0.16, high], 0.014), bar([x + high * 0.2, 0], [x - high * 0.16, high], 0.014)]), strip(coil, () => 0.0055), ...line(loops * 2, (t) => [from + (to - from) * t, 0]).map(([x]) => star(x, high * between(d, 0.35, 0.85), 0.016, 4, 0.25))];
}

const trenches: Place = {
  when: 'a modern war: trenches, barbed wire, ruins and smoke',
  make: (making) => {
    const { d, mood: plain } = making;
    const night = lit(plain);
    const mood = tinted({ ...plain, top: blend(plain.top, night ? '#5a3a44' : '#7a8488', 0.4), low: blend(plain.low, '#eaa566', plain.dark > 0.5 ? 0.45 : 0.5), haze: blend(plain.haze, '#d9b088', 0.45), over: blend(plain.over, night ? '#4a2c44' : '#6a4a4a', night ? 0.85 : 0.4), much: plain.much * 0.7 });
    const white = whitened(mood);
    const s = sideOf(d);
    const bags = (from: number, to: number, rows: number): Ring[] => Array.from({ length: rows }, (_, k) => { const n = Math.round((to - from) / 0.105) - Math.floor(k * 0.7); const start = from < 0 ? from : to - n * 0.105; return Array.from({ length: n }, (_, i) => put(line(16, (t) => [0.055 * Math.sign(cos(t * 2 * PI)) * abs(cos(t * 2 * PI)) ** 0.5, 0.031 * Math.sign(sin(t * 2 * PI)) * abs(sin(t * 2 * PI)) ** 0.6]), start + 0.052 + i * 0.105 + (k % 2) * 0.03, 0.03 + k * 0.054, 1, between(d, -0.07, 0.07))); }).flat();
    const all = [...bags(-0.91, -0.46, 4), ...bags(0.48, 0.91, 3)];
    const middleOf = (ring: Ring): Spot => [ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length];
    const seams = all.map(middleOf).flatMap(([x, y]) => [bar([x - 0.034, y + 0.006], [x + 0.034, y + 0.008], 0.004), bar([x + 0.041, y - 0.016], [x + 0.043, y + 0.018], 0.005)]);
    // What is left of a village: a church without its roof, and a house of which one gable stands.
    const c = s * 0.5;
    const church: Outline = { ring: [[c - 0.09, 0], [c - 0.09, 0.44], [c - 0.05, 0.47], [c - 0.045, 0.55], [c - 0.01, 0.51], [c + 0.015, 0.62], [c + 0.045, 0.57], [c + 0.05, 0.48], [c + 0.07, 0.46], [c + 0.075, 0.3], [c + 0.12, 0.27], [c + 0.14, 0.3], [c + 0.19, 0.22], [c + 0.23, 0.25], [c + 0.27, 0.17], [c + 0.29, 0]], holes: [arch(c - 0.01, 0.33, 0.06, 0.12), arch(c - 0.01, 0.1, 0.07, 0.15), arch(c + 0.13, 0.09, 0.04, 0.1), arch(c + 0.2, 0.09, 0.04, 0.09)] };
    const g = -s * 0.36;
    const gable: Outline = { ring: [[g - 0.12, 0], [g - 0.12, 0.2], [g - 0.09, 0.23], [g - 0.05, 0.32], [g - 0.02, 0.34], [g + 0.01, 0.42], [g + 0.04, 0.38], [g + 0.045, 0.31], [g + 0.09, 0.26], [g + 0.1, 0.18], [g + 0.14, 0.15], [g + 0.16, 0]], holes: [box(g - 0.05, 0.12, 0.045, 0.07), box(g + 0.045, 0.12, 0.045, 0.06)] };
    const bricks = (x: number, spots: Spot[]) => spots.map(([a, b]) => box(x + a, b, 0.032, 0.012));
    const plume = (x: number, n: number, far: number): [Shapes, Tone, Partial<Card>][] => {
      const move: Card['move'] = { how: 'drift', far: 0.02, takes: 14 + n * 3 };
      const low = night ? { low: '#e07a3e', glow: 0.22 } : { low: mood.tone('#c98a62', far).top };
      return [[[smoke(d, x, 0.24, 0.56, 0.22, s * 0.32)], { ...mood.tone('#5f5a66', far, { high: 0.8 }), ...low }, { move }], [[smoke(d, x - s * 0.02, 0.22, 0.42, 0.15, s * 0.28)], { ...mood.tone('#857a80', far * 0.9, { high: 0.7 }), ...low }, { move: { ...move, far: 0.012 } }]];
    };
    // An aeroplane with two wings, seen from the side, and a balloon that keeps watch on a long rope.
    const plane = (x: number, y: number, size: number, n: number): Card[] => {
      const at = (rings: Ring[]) => rings.map((r) => put(r.map(([a, b]) => [-s * a, b] as const), x, y, size, -s * 0.1));
      const more: Partial<Card> = { part: `plane${n}`, move: { how: 'drift', far: 0.05, takes: 12 + n * 3, after: n * 5 } };
      return pile(0.075 + n * 0.018, [at([[[-1, 0.1], [-0.85, 0.42], [-0.7, 0.42], [-0.62, 0.12], [0.5, 0.17], [0.62, 0.02], [0.5, -0.14], [-0.2, -0.13], [-1, 0.02]], bar([0.05, -0.12], [0.18, -0.34], 0.05), bar([0.33, -0.12], [0.2, -0.34], 0.05), bar([0.08, 0.38], [0.05, -0.12], 0.035), bar([0.4, 0.38], [0.36, -0.12], 0.035), bar([0.66, 0.36], [0.66, -0.34], 0.035)]), mood.tone('#4f4a44', 0.2), more], [at([box(0.24, 0.36, 0.72, 0.075), box(0.2, -0.13, 0.66, 0.075), circle(0.19, -0.35, 0.1, 14)]), mood.tone('#a8874e', 0.15), more], [at([circle(-0.36, 0.0, 0.1, 14)]), mood.tone('#b0342a', 0.1), { ...more, thick: 0.004 }]);
    };
    const watch = [-s * 0.24, 0.84] as const;
    const rays = plain.time === 'night' ? [[-0.6, 0.55], [0.32, -0.42], [0.74, -0.15]].map(([x, a]): Ring => put([[-0.01, 0], [0.01, 0], ...line(10, (t): [number, number] => [0.075 * cos(PI * t), 0.74 + 0.05 * sin(PI * t)])], x, 0.2, 1, -a * 0.7)) : [];
    const poppies = posy(d, [-0.88, -0.79, -0.71, -0.62, 0.6, 0.68, 0.79, 0.88].map((x) => [x, between(d, 0.085, 0.14)] as Spot), 0.02, 0.026, 4);
    const pools = [[-0.3, 0.3, 0.15], [0.42, 0.14, 0.11], [0.12, 0.5, 0.12], [-0.55, -0.06, 0.1]];
    return {
      layers: [
        heaven({ d, mood }, { clouds: 0, sun: false, more: [
          ...pile(0.018, [rays, { top: blend(blend(mood.top, mood.low, 0.55), '#ffe3a4', 0.24), glow: 0.25, low: '#ffe3a4', high: 0.75 }, { thick: 0.002, move: { how: 'drift', far: 0.02, takes: 9 } }], ...plume(-s * 0.7, 0, 0.42), ...plume(s * 0.24, 1, 0.5), [[hills(d, HALF * 0.98, 0.2, 0.32, 1.6)], mood.tone(white('#8a6e54'), 0.5), shine(mood, [-s * 0.6, 0.3], 1.2, 0.6, '#ff8a4a')]),
          ...pile(0.06, [[bar([watch[0], watch[1] - 0.1], [watch[0] + s * 0.05, 0.3], 0.003), bar([watch[0] - 0.02, watch[1] - 0.05], [watch[0], watch[1] - 0.12], 0.003), bar([watch[0] + 0.03, watch[1] - 0.05], [watch[0], watch[1] - 0.12], 0.003), box(watch[0], watch[1] - 0.14, 0.022, 0.022)], mood.tone('#4f4540', 0.25), { thick: 0.003 }], [[dome(0, 0, 0.09, 0.09).map(([a, b]) => [watch[0] + s * (0.07 + a * 0.6), watch[1] - 0.045 + b * 0.5] as const), circle(watch[0], watch[1], 0.1, 30, 0.42)], mood.tone('#d9c49a', 0.2), { part: 'balloon' }], [[strip(line(12, (t) => [watch[0] - 0.09 + 0.18 * t, watch[1] - 0.012 - 0.012 * sin(PI * t)]), () => 0.007), strip(line(8, (t) => [watch[0] + 0.03 * sin(PI * t), watch[1] - 0.038 + 0.076 * t]), () => 0.005)], mood.tone('#a8874e', 0.2), { part: 'balloon', thick: 0.003 }]),
          ...plane(s * 0.12, 1.08, 0.13, 0), ...plane(s * 0.66, 0.92, 0.09, 1),
        ] }),
        sheet(-0.45, pile(0,
          [[gable], mood.tone('#8a6552', 0.34)], [bricks(g, [[-0.08, 0.06], [-0.01, 0.24], [0.06, 0.22], [0.1, 0.08], [0.0, 0.09]]), mood.tone('#a87a60', 0.3), { thick: 0.004 }],
          [[arch(c - 0.01, 0.3, 0.09, 0.17), box(c + 0.16, 0.06, 0.13, 0.14)], night ? { top: '#e8864a', low: '#ffb45e', glow: 0.7 } : mood.tone('#54463e', 0.3)],
          [[church], mood.tone('#a5907a', 0.32, { high: 0.5 })], [[...bricks(c, [[-0.06, 0.4], [0.03, 0.44], [-0.06, 0.22], [0.045, 0.28], [0.1, 0.22], [0.05, 0.06], [0.24, 0.1]]), box(c - 0.01, 0.29, 0.12, 0.016)], mood.tone('#c2ab90', 0.28), { thick: 0.004 }],
          [[-0.84, -0.6, -0.1, 0.12, 0.88].flatMap((x) => stump(d, -s * x, between(d, 0.34, 0.54))), mood.tone('#4a3d36', 0.28, { high: 0.6 })],
          [[hills(d, HALF, 0.05, 0.11, 2.2)], mood.tone(white('#7a6648'), 0.3)])),
        sheet(-0.22, pile(0, [[...stump(d, s * 0.86, 0.5), ...stump(d, -s * 0.84, 0.42)], mood.tone('#3a302b', 0.1, { high: 0.5 })], [wire(d, -0.86, 0.86, 0.15, 7), mood.tone('#3a3332', 0.08), { thick: 0.004 }], [[hills(d, HALF, 0.02, 0.05, 2.4)], mood.tone(white('#8a7048'), 0.14)])),
        sheet(0.1, pile(0,
          [[-0.9, -0.78, -0.6, -0.48, 0.5, 0.63, 0.76, 0.9].map((x) => box(x, 0, 0.022, x < 0 ? 0.27 : 0.22)).concat([box(-0.69, 0.225, 0.46, 0.02), box(0.7, 0.17, 0.44, 0.02)]), mood.tone('#7a5638', 0.02)],
          [[bar([-s * 0.52, 0], [-s * 0.47, 0.36], 0.014), bar([-s * 0.62, 0], [-s * 0.57, 0.36], 0.014), ...[0.06, 0.13, 0.2, 0.27, 0.33].map((y) => bar([-s * (0.625 - y * 0.15), y], [-s * (0.505 - y * 0.15), y], 0.012))], mood.tone('#a88052')],
          [all.filter((_, n) => n % 2 === 0), mood.tone('#dcc594', 0.02)], [all.filter((_, n) => n % 2 === 1), mood.tone('#bda072', 0.02)], [seams, mood.tone('#8f744c', 0.02), { thick: 0.003 }],
          [[[...dome(s * 0.72, 0.17, 0.1, 0.058, 0.8), [s * 0.72 - 0.068, 0.166], [s * 0.72 + 0.068, 0.166]]], mood.tone('#5f6a4a')])),
        sheet(0.48, pile(0,
          [[...wire(d, -0.89, -0.62, 0.11, 3), ...wire(d, 0.62, 0.89, 0.11, 3)], mood.tone('#3a3030'), { thick: 0.004 }],
          [poppies.green, mood.tone('#5a6b3a'), { thick: 0.004 }], [poppies.petals, mood.tone('#c23a2c', 0, { high: 0.08 })], [poppies.hearts, mood.tone('#33262a'), { thick: 0.004 }],
          [[grass(d, 0.026, 0.05, 50)], mood.tone('#6b5c34')])),
      ],
      ground: { colour: mood.tone('#a8875a').top, far: mood.tone('#94764e', 0.25).top, drawn: 'sand', flat: [
        { colour: mood.tone('#7a5f40').top, shapes: pools.map(([a, b, r]) => ({ ring: blob(d, a, b, r * 1.12, 0.5) })) }, { colour: blend(mood.low, mood.tone('#8a8a80').top, 0.5), shapes: pools.map(([a, b, r]) => ({ ring: blob(d, a, b, r * 0.9, 0.44) })) },
        // Planks over the mud.
        { colour: mood.tone('#6a4e34').top, shapes: Array.from({ length: 9 }, (_, n) => ({ ring: put(box(0, 0, 0.2, 0.05), -0.02 * s + n * 0.012 * s, -0.16 + n * 0.085, 1, between(d, -0.05, 0.05)) })) },
        { colour: mood.tone('#b08a5c').top, shapes: Array.from({ length: 9 }, (_, n) => ({ ring: put(box(0, 0.004, 0.19, 0.036), -0.02 * s + n * 0.012 * s, -0.16 + n * 0.085, 1, between(d, -0.05, 0.05)) })) },
      ] },
      ...light(mood, [0, 0.4, 0.05], 1.7, '#ffb07a'),
      rows: {
        back: { z: -0.32, on: () => 0.03, far: 0.35, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.35 },
        air: { z: -0.45, on: () => 0.82, far: 0.2, tall: 0.24 },
      },
    };
  },
};

/** A gravestone, standing not quite straight: the stone, what is cut into it, and its thickness at one side. */
function stone(d: Dice, x: number, high: number, y = 0): { stone: Outline; marks: Ring[]; side: Ring } {
  const [w, turn, kind] = [high * between(d, 0.54, 0.64), between(d, -0.09, 0.09), Math.floor(d() * 4)];
  const plus = (cy: number, r: number): Ring => [[-r * 0.2, cy - r], [r * 0.2, cy - r], [r * 0.2, cy - r * 0.05], [r * 0.65, cy - r * 0.05], [r * 0.65, cy + r * 0.35], [r * 0.2, cy + r * 0.35], [r * 0.2, cy + r], [-r * 0.2, cy + r], [-r * 0.2, cy + r * 0.35], [-r * 0.65, cy + r * 0.35], [-r * 0.65, cy - r * 0.05], [-r * 0.2, cy - r * 0.05]];
  const at = (r: Ring) => put(r, x, y, 1, turn);
  const words = (from: number, rows: number) => Array.from({ length: rows }, (_, n) => at(box(0, high * (from - n * 0.1), w * (n % 2 ? 0.4 : 0.58), high * 0.035)));
  const behind = (r: Ring) => at(r.map(([a, b]) => [a + high * 0.05, b - high * 0.012] as const));
  if (kind === 0) {
    const cross: Ring = [[-w * 0.32, -0.02], [w * 0.32, -0.02], [w * 0.32, high * 0.14], ...plus(high * 0.57, high * 0.43).slice(1, -1), [-high * 0.086, high * 0.14], [-w * 0.32, high * 0.14]];
    return { stone: { ring: at(cross) }, marks: [at(hoop(0, high * 0.635, high * 0.17, high * 0.17, 0.74))], side: behind(cross) };
  }
  const shape: Ring = kind === 1 ? [[-w / 2, -0.02], [w / 2, -0.02], [w / 2, high * 0.7], [w * 0.36, high * 0.74], [0, high], [-w * 0.36, high * 0.74], [-w / 2, high * 0.7]] : kind === 2 ? [[-w / 2, -0.02], [w / 2, -0.02], [w / 2, high * 0.76], [w * 0.34, high * 0.78], ...line(10, (t): [number, number] => [w * 0.32 * cos(PI * t), high * 0.8 + high * 0.2 * sin(PI * t)]), [-w * 0.34, high * 0.78], [-w / 2, high * 0.76]] : arch(0, -0.02, w, high + 0.02);
  return { stone: { ring: at(shape) }, marks: [at(plus(high * (kind === 1 ? 0.74 : 0.76), w * 0.2)), ...words(0.48, 3)], side: behind(shape) };
}
/** Iron railings with points. */
const railings = (from: number, to: number, high: number, y = 0): Ring[] => [
  ...line(Math.round((to - from) / 0.05), (t) => [from + (to - from) * t, 0]).map(([x], n): Ring => { const h = high * (n % 2 ? 0.88 : 1); return [[x - 0.005, y], [x + 0.005, y], [x + 0.005, y + h - 0.035], [x + 0.013, y + h - 0.03], [x, y + h], [x - 0.013, y + h - 0.03], [x - 0.005, y + h - 0.035]]; }),
  bar([from, y + high * 0.2], [to, y + high * 0.2], 0.01), bar([from, y + high * 0.72], [to, y + high * 0.72], 0.01),
];

const graveyard: Place = {
  when: 'among graves: a churchyard, death, ghosts, mourning',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const c = s * 0.4;
    const cypress = (x: number, h: number, k = 1, off = 0): Ring => [...line(12, (t) => [x + off + h * 0.12 * k * sin(PI * t ** 0.7) * (1 + 0.1 * sin(t * 31)) + 0.003, 0.05 + h * (off ? 0.12 + 0.76 * t : t)]), ...line(12, (t) => [x + off - h * 0.12 * k * sin(PI * (1 - t) ** 0.7) * (1 + 0.1 * sin(t * 29)) - 0.003, 0.05 + h * (off ? 0.12 + 0.76 * (1 - t) : 1 - t)])] as Spot[];
    const dark = [-0.84, -0.68, -0.14, 0.02, 0.76, 0.88].map((x) => [s * x, between(d, 0.4, 0.6)] as Spot);
    const stones = (all: ReturnType<typeof stone>[], colour: string, far: number, lift = 0): Card[] => pile(lift, [all.map((a) => a.side), mood.tone(shift(colour, -0.17), far)], [all.map((a) => a.stone), mood.tone(colour, far, { high: 0.3 })], [all.flatMap((a) => a.marks), mood.tone(shift(colour, -0.13), far), { thick: 0.003 }]);
    const pillar = (x: number): Ring[] => [box(x, 0, 0.066, 0.13), box(x, 0.125, 0.09, 0.02), box(x, 0.145, 0.05, 0.01)];
    const lantern = (x: number): Ring[] => [box(x, 0.153, 0.05, 0.008), [[x - 0.032, 0.21], [x + 0.032, 0.21], [x, 0.238]], bar([x - 0.02, 0.155], [x - 0.024, 0.212], 0.005), bar([x + 0.02, 0.155], [x + 0.024, 0.212], 0.005), bar([x, 0.155], [x, 0.21], 0.003), hoop(x, 0.244, 0.01, 0.01, 0.5)];
    const oak: Spot = [-s * 0.62, 0];
    const crow = (x: number, y: number, k: 1 | -1): Ring => [[-1, -0.1], [-0.5, 0.1], [-0.1, 0.42], [0.25, 0.5], [0.5, 0.42], [0.86, 0.3], [0.5, 0.24], [0.42, 0], [0.1, -0.24], [0.04, -0.5], [-0.02, -0.5], [-0.06, -0.24], [-0.5, -0.12]].map(([a, b]) => [x + a * 0.036 * k, y + b * 0.036] as const);
    const mist = mood.time === 'night' || mood.weather === 'fog' || mood.time === 'dawn';
    return {
      layers: [
        heaven(making, { more: pile(0.04, [[hills(d, HALF * 0.98, 0.26, 0.42, 1.2)], mood.tone('#6f8a80', 0.72, { high: 0.45 })], [[bank(d, 0.16, 0.24, 17)], mood.tone('#52705c', 0.58, { high: 0.3 })]) }),
        sheet(-0.46, pile(0,
          [dark.map(([x, h]) => cypress(x, h)), mood.tone('#2f4f42', 0.36, { high: 0.6 })], [dark.map(([x, h]) => cypress(x, h, 0.5, -h * 0.03)), mood.tone('#426a50', 0.36, { high: 0.6 })],
          [[box(c + s * 0.12, 0.08, 0.3, 0.26), arch(c - s * 0.1, 0.08, 0.1, 0.5)], lamp(mood, '#ffc56a', 1.2, '#454a58'), shine(mood, [c, 0.28], 0.9, 0.5)],
          [[{ ring: [[c - s * 0.02, 0.04], [c + s * 0.32, 0.04], [c + s * 0.32, 0.3], [c - s * 0.02, 0.3]], holes: [0.06, 0.15, 0.24].map((a) => arch(c + s * a, 0.12, 0.042, 0.13)) }], mood.tone('#b8b0a2', 0.3)],
          [[[[c - s * 0.03, 0.29], [c + s * 0.34, 0.29], [c + s * 0.29, 0.42], [c - s * 0.03, 0.42]]], mood.tone('#5f5a6a', 0.3)], [Array.from({ length: 4 }, (_, n) => box(c + s * (0.15), 0.31 + n * 0.028, 0.3 - n * 0.02, 0.006)), mood.tone('#7a748a', 0.3), { thick: 0.003 }],
          [[{ ring: box(c - s * 0.1, 0.04, 0.17, 0.52), holes: [arch(c - s * 0.1, 0.06, 0.07, 0.14), arch(c - s * 0.1, 0.4, 0.05, 0.1), circle(c - s * 0.1, 0.29, 0.03, 16)] }], mood.tone('#c9c1b2', 0.26, { high: 0.5 })],
          [[box(c - s * 0.1, 0.36, 0.18, 0.014), box(c - s * 0.1, 0.55, 0.19, 0.018), hoop(c - s * 0.1, 0.29, 0.042, 0.042, 0.72), ...[0.06, 0.15, 0.24].map((a) => box(c + s * a, 0.105, 0.056, 0.012)), box(c + s * 0.15, 0.28, 0.34, 0.012)], mood.tone('#e0d8c6', 0.22), { thick: 0.004 }],
          [[[[c - s * 0.1 - 0.1, 0.565], [c - s * 0.1 + 0.1, 0.565], [c - s * 0.1 + 0.025, 0.7], [c - s * 0.1, 0.88], [c - s * 0.1 - 0.025, 0.7]]], mood.tone('#6a6478', 0.26)],
          [[bar([c - s * 0.1, 0.87], [c - s * 0.1, 0.97], 0.008), bar([c - s * 0.1 - 0.024, 0.935], [c - s * 0.1 + 0.024, 0.935], 0.008)], mood.tone('#caa04e', 0.15)],
          [[hills(d, HALF, 0.1, 0.16, 1.1)], mood.tone('#5f7a58', 0.32, { high: 0.25 })])),
        sheet(-0.38, [...stones([-0.76, -0.56, -0.38, -0.2, 0.2, 0.38, 0.58, 0.8].map((x) => stone(d, x + between(d, -0.03, 0.03), between(d, 0.12, 0.16), 0.03)), '#b9b5a8', 0.26), ...pile(0.036, [[hills(d, HALF, 0.04, 0.075, 1.5)], mood.tone('#587552', 0.24)])]),
        sheet(-0.22, [...pile(0, [bare(d, ...oak, 0.84, 5).map((b) => b.map(([x, y]) => [oak[0] + (x - oak[0]) * (abs(x) > abs(oak[0]) ? 0.68 : 1), y] as const)), mood.tone('#3a3034', 0.12, { high: 0.7 }), { part: 'tree', move: { how: 'rock', far: 0.006, takes: 6, about: [...oak] } }]),
          ...pile(0.012, [[crow(oak[0] + s * 0.1, 0.4, -s as 1 | -1), crow(s * 0.3, 0.225, s)], mood.tone('#26242e', 0.05), { part: 'crow', move: { how: 'bob', far: 0.004, takes: 2.6 } }]),
          ...stones([stone(d, -s * 0.38, 0.19), stone(d, s * 0.3, 0.2), stone(d, s * 0.58, 0.22), stone(d, s * 0.84, 0.19)], '#aaa79c', 0.12, 0.02), ...pile(0.05, [[grass(d, 0.02, 0.045, 54)], mood.tone('#4f6f4a', 0.12)])]),
        ...(mist ? [sheet(-0.05, pile(0, [[cloud(d, -0.5, 0.05, 0.86, 8), cloud(d, 0.54, 0.03, 0.78, 8)], { top: blend(mood.tone('#e6ecec', 0.2).top, mood.haze, 0.3), low: blend(mood.tone('#dfe6e8', 0.3).top, meadow(mood, '#6a8a5a'), 0.45), high: 0.11, glow: 0.22 }, { move: { how: 'drift', far: 0.04, takes: 16 }, thick: 0.004 }]))] : []),
        sheet(0.06, [...stones([stone(d, -0.8, 0.26), stone(d, -0.5, 0.22), stone(d, 0.52, 0.22), stone(d, 0.82, 0.27)], '#bcb7aa', 0.02), ...pile(0.032, [[grass(d, 0.012, 0.055, 50)], mood.tone('#4a6b46', 0.04)])]),
        sheet(0.46, pile(0,
          [[...railings(-0.91, -0.74, 0.14, 0.01), ...railings(0.74, 0.91, 0.14, 0.01), ...railings(-0.66, -0.52, 0.11, 0.01), ...railings(0.52, 0.66, 0.11, 0.01)], mood.tone('#2c2a34')],
          [[...pillar(-0.7), ...pillar(0.7)], mood.tone('#a39e92')], [[-0.7, 0.7].flatMap((x) => [box(x - 0.012, 0.02, 0.03, 0.022), box(x + 0.016, 0.052, 0.026, 0.02), box(x - 0.014, 0.086, 0.026, 0.02)]), mood.tone('#bcb6a8'), { thick: 0.004 }],
          [[-0.7, 0.7].map((x) => [[x - 0.02, 0.158], [x + 0.02, 0.158], [x + 0.025, 0.21], [x - 0.025, 0.21]] as Ring), lamp(mood, '#ffd27a', 1.3, '#d9cfae'), shine(mood, [s * 0.7, 0.18], 0.75, 0.55)],
          [[-0.7, 0.7].flatMap(lantern), mood.tone('#2c2a34'), { ...shine(mood, [-s * 0.7, 0.18], 0.6, 0.5) }],
          [[grass(d, 0.026, 0.055, 54)], mood.tone('#3b5a40')])),
      ],
      ...light(mood, [s * 0.5, 0.4, 0.3], 0.8),
      ground: { colour: meadow(mood, '#6a8a5a'), far: meadow(mood, '#63805a', 0.35), drawn: 'path' },
      rows: {
        back: { z: -0.34, on: () => 0.05, far: 0.35, tall: 0.2 },
        middle: { z: -0.08, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.26, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.76, far: 0.2, tall: 0.22 },
      },
    };
  },
};

const road: Place = {
  when: 'on the road, a journey over land',
  make: (making) => {
    const { d, mood } = making;
    const [s, dry] = [sideOf(d), d() < 0.35];
    const green = dry ? '#c2a060' : pick(d, ['#6f9a48', '#86a344', '#5a9058']);
    const crop = dry ? '#b8803c' : '#d6b45c';
    // In the snow the grass, the trees and the fields are white, and no flower stands there.
    const snowy = mood.weather === 'snow';
    const pale = (colour: string, much = 0.8) => (snowy ? blend(colour, '#f2f6fa', much) : colour);
    const way = '#ead3a2';
    const [p, q] = [between(d, 0, 7), between(d, 0, 7)];
    const near = (x: number) => 0.17 + 0.05 * sin(x * 3 + p) + 0.02 * sin(x * 7 + q);
    const mid = (x: number) => 0.33 + 0.06 * sin(x * 2.6 + q) + 0.02 * sin(x * 6 + p);
    const farther = (x: number) => 0.46 + 0.07 * sin(x * 2.2 + p + 1);
    // The road goes over one hill after the other, and each hill hides a bit of it.
    const over = (spots: Spot[], a: number, b: number): Ring => strip(bend(spots, 8), (t) => a + (b - a) * t ** 0.7).map(([x, y]) => [x, max(0, y)] as const);
    const [x1, x2, x3] = [s * 0.16, -s * 0.12, s * 0.1];
    const roadTo = (spots: Spot[], a: number, b: number, far: number, lift: number): Card[] => pile(lift, [[over(spots, a * 1.22, b * 1.3)], mood.tone(shift(way, -0.14), far), { thick: 0.003 }], [[over(spots, a, b)], mood.tone(way, far), { thick: 0.003 }]).map((c, n) => ({ ...c, lift: lift + n * 0.004 }));
    // Fields: furrows that follow the hill, in the colour of what grows there.
    const furrows = (from: number, to: number, hill: (x: number) => number, deep: number, rows: number): Ring[] => Array.from({ length: rows }, (_, k) => strip(line(14, (t) => { const x = from + (to - from) * t; return [x + (x - (from + to) / 2) * 0.1 * k, hill(x) - 0.018 - (deep * (k + 0.5)) / rows]; }), () => (deep / rows) * 0.46));
    const hedge = (hill: (x: number) => number, xs: number[], size: number) => xs.map((x) => leafy(d, x, hill(x) + size * 0.2, size * between(d, 0.9, 1.4), size, 7));
    const woods = (z: number, spots: Spot[], y: number, far: number, n: number): Card[] => spots.flatMap(([x, h], k) => tree(d, mood, [x, y, h * between(d, 0.94, 1.06)], pale(dry ? '#7f7f3c' : k % 2 ? '#4f8048' : '#3f7048', 0.82), far, 0.018 + k * 0.004, `tree${n}${k}${z}`, 0.66));
    const post = -s * 0.62;
    const board = (y: number, to: 1 | -1, long: number, k = 0): Ring => [[post - to * (0.05 - k), y + k], [post + to * long, y + k], [post + to * (long + 0.04 - k * 1.4), y + 0.028], [post + to * long, y + 0.056 - k], [post - to * (0.05 - k), y + 0.056 - k]];
    // A farm on the second hill, with smoke from its chimney.
    const [fx, fy] = [-s * 0.42, mid(-s * 0.42) - 0.015];
    const farm = pile(0.02,
      [[smoke(d, fx + 0.035, fy + 0.13, 0.17, 0.06, s * 0.5)], mood.tone('#f0ebe0', 0.4), { move: { how: 'drift', far: 0.006, takes: 7 }, thick: 0.004 }],
      [[box(fx, fy, 0.13, 0.065), box(fx + 0.035, fy + 0.08, 0.018, 0.055), box(fx - s * 0.12, fy - 0.01, 0.09, 0.06)], mood.tone('#efe3c8', 0.26)],
      [[[[fx - 0.078, fy + 0.062], [fx + 0.078, fy + 0.062], [fx + 0.05, fy + 0.118], [fx - 0.05, fy + 0.118]], [[fx - s * 0.12 - 0.054, fy + 0.046], [fx - s * 0.12 + 0.054, fy + 0.046], [fx - s * 0.12, fy + 0.1]]], mood.tone(pale('#b0503a', 0.75), 0.24)],
      [[box(fx - 0.036, fy + 0.022, 0.02, 0.022), box(fx + 0.036, fy + 0.022, 0.02, 0.022), box(fx, fy, 0.02, 0.042)], lamp(mood, '#ffcf7a', 1.3, '#5a6a78'), shine(mood, [fx, fy + 0.04], 0.5, 0.45)]);
    const blooms = [-0.88, -0.78, -0.7, 0.74, 0.82, 0.9].map((x) => [x, between(d, 0.1, 0.17)] as Spot);
    const beside = blooms.map(([x, y]): Spot => [x * s > 0 ? x * 0.86 - s * 0.02 : x, y]);
    const [one, two] = [posy(d, beside.filter((_, n) => n % 2 === 0), 0.03, 0.026, 6), posy(d, beside.filter((_, n) => n % 2), 0.03, 0.023, 5)];
    // At the very edge, where it stands on nobody's toes; the flowers that grew there make room for it.
    const mile = s * 0.862;
    /** The top of a stone, from this height on. */
    const capOf = (x: number, from: number, wide: number, high: number): Ring => [[x - wide / 2, from], [x + wide / 2, from], ...arch(x, 0, wide, high).filter(([, y]) => y > from)];
    const rails = (hill: (x: number) => number, from: number, to: number, high: number, posts: number) => { const xs = line(posts - 1, (t) => [from + (to - from) * t, 0]).map(([x]) => x); return [...xs.map((x) => box(x, hill(x) - 0.01, 0.011, high + 0.012)), ...[0.42, 0.84].map((k) => strip(xs.map((x) => [x, hill(x) + high * k] as Spot), () => 0.008))]; };
    return {
      layers: [
        heaven(making, { more: [
          ...pile(0.026, [[land(HALF * 0.98, (x) => farther(x) + 0.09 + 0.05 * sin(x * 3.4 + q))], mood.tone(blend(green, '#6a90a0', 0.65), 0.76, { high: 0.6 })], [[land(HALF * 0.98, farther)], mood.tone(blend(green, '#5a8a80', 0.4), 0.55, { high: 0.5 })],
            [[...furrows(s * 0.3, s * 0.72, farther, 0.075, 4)], mood.tone(pale(crop, 0.6), 0.56), { thick: 0.003 }], [hedge(farther, [-0.8, -0.72, -0.62, -0.3, 0.26, 0.86].map((x) => s * x), 0.05), mood.tone(pale('#4a7058', 0.62), 0.52)]),
          ...roadTo([[x2, mid(x2) - 0.02], [x2 + s * 0.12, 0.4], [x3, farther(x3)]], 0.024, 0.007, 0.5, 0.056), ...flock(d, mood, -s * 0.1, 0.72, 0.06)] }),
        sheet(-0.5, [...pile(0, [[land(HALF, mid)], mood.tone(pale(shift(green, 0.03)), 0.32, { high: 0.4 })], [[...furrows(-s * 0.9, -s * 0.6, mid, 0.09, 4), ...furrows(s * 0.42, s * 0.86, mid, 0.1, 5)], mood.tone(pale(crop, 0.6), 0.32), { thick: 0.003 }]), ...farm,
          ...roadTo([[x1, near(x1) - 0.03], [x1 + s * 0.17, 0.23], [x2 + s * 0.02, 0.28], [x2, mid(x2)]], 0.055, 0.018, 0.3, 0.012), ...pile(0.034, [hedge(mid, [-0.3, 0.3, 0.36, 0.62, 0.9].map((x) => s * x), 0.075), mood.tone(pale('#4a6f48', 0.62), 0.3)], [hedge(mid, [-0.31, 0.29, 0.61].map((x) => s * x), 0.045), mood.tone(pale('#628a55', 0.85), 0.3)])]),
        sheet(-0.34, [...pile(0, [[land(HALF, near)], mood.tone(pale(green), 0.14, { high: 0.3 })], [leaves(d, Array.from({ length: 26 }, (): Spot => { const x = between(d, -0.88, 0.88); return [x, near(x) * between(d, 0.2, 0.85)]; }).filter(([x]) => abs(x) > 0.2), 0.014), mood.tone(pale(shift(green, 0.07), 0.62), 0.12), { thick: 0.003 }]), ...roadTo([[0, 0], [-s * 0.1, 0.05], [s * 0.13, 0.1], [x1, near(x1)]], 0.13, 0.045, 0.12, 0.014),
          ...woods(1, [[-0.82, 0.46], [-0.58, 0.36], [0.6, 0.38], [0.84, 0.48]], 0.1, 0.2, 0), ...pile(0.05, [[...rails(near, s * 0.24, s * 0.5, 0.05, 5), ...rails(near, -s * 0.46, -s * 0.26, 0.05, 4)], mood.tone('#e9dcc0', 0.12), { thick: 0.004 }])]),
        sheet(-0.02, [...woods(2, [[-s * 0.86, 0.6], [s * 0.82, 0.68]], 0, 0.05, 1), ...pile(0.056,
          [[bar([post, 0], [post, 0.44], 0.024, 0.02), [[post - 0.02, 0.436], [post + 0.02, 0.436], [post, 0.47]]], mood.tone('#6d4a30')],
          [[board(0.35, 1, 0.13), board(0.27, -1, 0.11), board(0.19, 1, 0.09)], mood.tone('#a8784c')], [[board(0.35, 1, 0.13, 0.006), board(0.27, -1, 0.11, 0.006), board(0.19, 1, 0.09, 0.006)], mood.tone('#f2e4c2'), { thick: 0.004 }],
          [[[0.35, 1, 0.11], [0.27, -1, 0.09], [0.19, 1, 0.07]].flatMap(([y, to, long]) => [box(post + to * long * 0.42, y + 0.024, long * 0.78, 0.008)]), mood.tone('#7a5a40'), { thick: 0.003 }],
          [[grass(d, 0.012, 0.055, 46)], mood.tone(pale(shift(green, -0.07), 0.72), 0.06)])]),
        sheet(0.48, pile(0,
          // A milestone: short and stout, with a red cap, a band, and the miles in strokes.
          [[arch(mile, 0, 0.108, 0.17)], mood.tone('#ddd4bf')], [[capOf(mile, 0.127, 0.108, 0.17), box(mile, 0.115, 0.108, 0.006)], mood.tone('#b5402f')], [[-0.017, 0, 0.017].map((k) => box(mile + k, 0.072, 0.0065, 0.03)), mood.tone('#6a5f52')],
          [snowy ? [] : [...one.green, ...two.green], mood.tone(shift(green, -0.02)), { thick: 0.004 }], [snowy ? [] : one.petals, mood.tone('#f6ead0')], [snowy ? [] : two.petals, mood.tone(pick(d, ['#d9574a', '#6f7fc0', '#c9707a']))], [snowy ? [] : [...one.hearts, ...two.hearts], mood.tone('#e0ac3c'), { thick: 0.004 }],
          [[grass(d, 0.045, 0.1)], mood.tone(pale(shift(green, -0.12), 0.76))])),
      ],
      ground: { colour: meadow(mood, green), far: meadow(mood, green, 0.3), drawn: 'path' },
      rows: {
        back: { z: -0.22, on: () => 0, far: 0.25, tall: 0.2 },
        middle: { z: -0.1, on: () => 0, far: 0.1, tall: 0.3, taken: [[post - 0.16, post + 0.16]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.42, on: () => 0.8, far: 0.2, tall: 0.22 },
      },
    };
  },
};

/** Clouds just there, x, y and wide, where they hide nothing that has to be seen. */
const cloudsAt = ({ d, mood }: Making, spots: readonly [number, number, number][], lift: number): Card[] => {
  const pale = mood.time === 'night' ? mood.haze : blend('#fffaf0', mood.low, 0.2);
  return spots.map(([x, y, wide], n) => ({ shapes: [cloud(d, x + between(d, -0.02, 0.02), y, wide)], tone: { top: pale, low: blend(pale, mood.top, 0.35), high: y + 0.12, glow: 0.12 }, lift: lift + n * 0.012, part: `cloud${n}`, move: { how: 'drift', far: 0.02, takes: 13 + n * 4, after: n * 5 } }));
};
/** Birds far away: two wings and no more. */
const bird = (x: number, y: number, size: number): Ring => { const wing = bend([[-1, 0.28], [-0.55, 0.5], [0, 0], [0.55, 0.5], [1, 0.28]], 5); return put([...wing, ...[...wing].reverse().map(([a, b]): Spot => [a * 0.96, b - 0.2 * (1 - abs(a) ** 2)])], x, y, size); };
const flock = (d: Dice, mood: Mood, x: number, y: number, lift: number, colour = '#3a3a4a'): Card[] =>
  [[0, 0], [0.09, 0.05], [-0.08, 0.07], [0.17, 0.1]].map(([a, b], n) => ({ shapes: [{ ring: bird(x + a, y + b, 0.03) }], tone: mood.tone(colour, 0.3), lift: lift + n * 0.002, thick: 0.003, part: 'birds', move: { how: 'flap', far: 1, takes: 7 + n, about: [x + a, y + b], after: d() * 7 } }));

/** A balloon with a basket: gores, a band with stars, ropes, and sandbags over the edge. */
function balloon(mood: Mood, x: number, y: number, r: number, colour: string, far: number, lift: number): Card[] {
  const half = (t: number, k: number): [number, number] => [x + r * k * (t < 0.55 ? sin((t / 0.55) * (PI / 2)) ** 0.75 : 1 - 0.82 * ((t - 0.55) / 0.45) ** 1.7), y + r * (1.1 - 2.3 * t)];
  const gore = (a: number, b: number): Ring => [...line(18, (t) => half(t, a)), ...line(18, (t) => half(1 - t, b))];
  const band = (from: number, to: number): Ring => [...line(12, (t): [number, number] => { const k = -1 + 2 * t; const [px, py] = half(from, k); return [px, py - r * 0.14 * (1 - k * k)]; }), ...line(12, (t): [number, number] => { const k = 1 - 2 * t; const [px, py] = half(to, k); return [px, py - r * 0.14 * (1 - k * k)]; })];
  const more: Partial<Card> = { part: 'balloon', move: { how: 'bob', far: 0.02, takes: 8 } };
  const foot = y - r * 1.5;
  return pile(lift,
    [[...[-1, -0.35, 0.35, 1].map((k) => bar([x + k * r * 0.17, y - r * 1.15], [x + k * r * 0.13, foot], r * 0.03))], mood.tone('#6a4a3a', far), { ...more, thick: 0.003 }],
    [[gore(-1, 1)], lit(mood) ? { ...mood.tone('#f0dcb4', far), glow: 0.5 } : mood.tone('#f0dcb4', far), { ...more, ...shine(mood, [x, y - r * 0.6], r * 5, 0.35) }],
    [[gore(-1, -0.72), gore(-0.42, -0.12), gore(0.18, 0.48), gore(0.76, 1)], mood.tone(colour, far, { high: y + r, ...(lit(mood) && { glow: 0.25 }) }), more],
    [[band(0.44, 0.56), [[x - r * 0.19, foot + r * 0.03], [x + r * 0.19, foot + r * 0.03], [x + r * 0.19, foot - r * 0.03], [x - r * 0.19, foot - r * 0.03]]], mood.tone('#d9a648', far), { ...more, thick: 0.004 }],
    [[[[x - r * 0.17, foot], [x + r * 0.17, foot], [x + r * 0.13, foot - r * 0.3], [x - r * 0.13, foot - r * 0.3]]], mood.tone('#8a5c34', far), more],
    [[bar([x - r * 0.15, foot - r * 0.1], [x + r * 0.15, foot - r * 0.1], r * 0.03), bar([x - r * 0.14, foot - r * 0.2], [x + r * 0.14, foot - r * 0.2], r * 0.03), ...[-0.4, 0, 0.4].map((k) => star(...((): Spot => { const [a, b] = half(0.5, k); return [a, b - r * 0.14 * (1 - k * k)]; })(), r * 0.075, 5, 0.45))], mood.tone('#f4e2ba', far), { ...more, thick: 0.003 }]);
}

const sky: Place = {
  when: 'high up in the sky, above the clouds',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    // The sun reaches the top of every cloud; what lies under it takes the blue of the sky, or the glow of the evening.
    const day = mood.time === 'day';
    const under = day ? blend(mood.top, '#a8b4e0', 0.35) : blend(mood.low, mood.top, 0.45);
    const puff = (high: number, far: number, light = 0): Tone => { const white = blend(shift(mood.tone('#fff6e4', 0).top, light), blend(mood.low, under, 0.35), far); return { top: white, low: blend(white, under, day ? 0.72 : 0.8), high, glow: 0.12 }; };
    /** A bank of clouds with a second, smaller one before it that lies in the light. */
    const row = (z: number, low: number, high: number, bumps: number, far: number, n: number): Card[] => pile(z < -0.4 ? 0.03 : 0,
      [[bank(d, low, high, bumps)], puff(high * 1.25, far, -0.05), { move: { how: 'drift', far: 0.022, takes: 12 + n * 3, after: n * 3 } }],
      [[bank(d, low * 0.5, high * 0.68, bumps + 2)], puff(high * 0.95, far * 0.8), { move: { how: 'drift', far: 0.014, takes: 15 + n * 3, after: n * 2 } }]);
    // One cloud towers over all the others, in four sheets with the light on the foremost.
    const [tx, tw] = [-s * 0.6, 0.62];
    const heap = pile(0, [[tower(d, tx, 0.1, tw, 0.76, 6)], puff(1.0, 0.5, -0.03)], [[tower(d, tx - s * 0.05, 0.1, tw * 0.84, 0.6, 6)], puff(0.85, 0.32)], [[tower(d, tx + s * 0.08, 0.1, tw * 0.7, 0.42, 6)], puff(0.66, 0.16)], [[tower(d, tx - s * 0.03, 0.08, tw * 0.6, 0.28, 5)], puff(0.46, 0.04, 0.02)]).map((c, n): Card => ({ ...c, part: 'heap', move: { how: 'drift', far: 0.008 + n * 0.005, takes: 19 } }));
    const [one, two] = d() < 0.5 ? ['#b8423a', '#2c6f86'] : ['#c4573a', '#8a3f6a'];
    const peak = (x: number, w: number, h: number) => ({
      rock: [[x - w, 0], [x - w * 0.45, h * 0.62], [x - w * 0.3, h * 0.66], [x, h], [x + w * 0.35, h * 0.6], [x + w * 0.5, h * 0.56], [x + w, 0]] as Ring,
      shade: [[x, h], [x + w * 0.35, h * 0.6], [x + w * 0.5, h * 0.56], [x + w, 0], [x + w * 0.1, 0], [x + w * 0.2, h * 0.3], [x + w * 0.04, h * 0.5], [x + w * 0.1, h * 0.72]] as Ring,
      snow: [[x - w * 0.3, h * 0.66], [x, h], [x + w * 0.35, h * 0.6], [x + w * 0.2, h * 0.66], [x + w * 0.1, h * 0.57], [x - w * 0.02, h * 0.68], [x - w * 0.14, h * 0.6]] as Ring,
    });
    const peaks = [peak(s * 0.04, 0.3, 0.56), peak(s * 0.34, 0.3, 0.46), peak(s * 0.78, 0.24, 0.5), peak(-s * 0.3, 0.2, 0.4)];
    // Geese on their way: a long neck, two wings, one behind the other.
    const goose = (x: number, y: number, size: number, n: number): Card[] => {
      const at = (rings: Ring[]) => rings.map((r) => put(r.map(([a, b]) => [-s * a, b] as const), x, y, size));
      const move: Card['move'] = { how: 'bob', far: 0.012, takes: 3.4 + n * 0.3, after: n };
      return pile(0.03 + n * 0.002, [at([[[-0.1, 0.05], [0.12, 0.6], [0.42, 0.95], [0.34, 0.5], [0.3, 0.04]]]), mood.tone('#8f8a86', 0.1), { move, part: `goose${n}` }], [at([strip(bend([[-1.05, 0.12], [-0.72, 0.1], [-0.35, 0.02], [0.2, -0.02], [0.72, 0.06]], 5), (t) => 0.07 + 0.2 * sin(PI * min(1, t * 1.02)) ** 2.2), circle(-1.06, 0.13, 0.085, 12), [[0.6, 0.12], [0.95, 0.14], [0.9, 0], [0.6, 0]]]), mood.tone('#f2ece0', 0.08), { move, part: `goose${n}` }], [at([[[-0.18, 0.06], [-0.1, 0.5], [0.12, 0.98], [0.2, 0.5], [0.24, 0.04]], [[-1.13, 0.15], [-1.3, 0.09], [-1.13, 0.07]]]), mood.tone('#d9d2c6', 0.08), { move, part: `goose${n}` }]);
    };
    return {
      layers: [
        heaven(making, { clouds: 0, more: [...pile(0.026, [peaks.map((p) => p.rock), mood.tone('#7a8fb4', 0.36, { high: 0.6 })], [peaks.map((p) => p.shade), mood.tone('#566c96', 0.4, { high: 0.6 })], [peaks.map((p) => p.snow), mood.tone('#fbf4ea', 0.08)]), ...cloudsAt(making, [[-s * 0.34, 1.08, 0.3], [s * 0.8, 0.98, 0.2]], 0.05)] }),
        sheet(-0.46, [...row(-0.46, 0.18, 0.3, 8, 0.5, 0), ...balloon(mood, s * 0.6, 0.78, 0.15, one, 0.03, 0.056), ...balloon(mood, s * 0.2, 1.0, 0.062, two, 0.22, 0.056).map((c) => ({ ...c, part: 'balloon2' }))]),
        sheet(-0.34, heap),
        sheet(-0.24, [...row(-0.22, 0.11, 0.18, 7, 0.24, 1), ...[[0, 0], [0.13, 0.035], [0.26, 0.075], [0.12, -0.07], [0.25, -0.12]].flatMap(([a, b], n) => goose(-s * 0.12 + s * a, 0.68 + b, 0.066, n))]),
        sheet(0.04, row(0.06, 0.05, 0.12, 6, 0.1, 2)),
        sheet(0.48, row(0.48, 0.05, 0.12, 8, 0, 3)),
      ],
      ground: { colour: blend(mood.tone('#f6f4ee').top, under, 0.16), far: blend(mood.tone('#f4f6f4').top, under, 0.62), drawn: 'clouds' },
      rows: {
        back: { z: -0.29, on: () => 0.14, far: 0.2, tall: 0.2 },
        middle: { z: -0.08, on: () => 0.06, far: 0.1, tall: 0.3 },
        front: { z: 0.28, on: () => 0.02, far: 0, tall: 0.36 },
        air: { z: -0.14, on: () => 0.58, far: 0.05, tall: 0.3 },
      },
    };
  },
};

/** A toadstool: its foot, the shade under the hat with its folds, the hat, the light on it, and its spots. */
function toadstool(d: Dice, x: number, y: number, high: number, wide: number) {
  const w = wide / 2;
  const lean = between(d, -0.06, 0.06) * high;
  const cap = y + high * 0.62;
  const h = high * 0.38;
  const at = (k: number, t: number): [number, number] => [x + lean + w * k * cos(PI * t), cap + h * k * sin(PI * t) ** 0.8];
  return {
    foot: strip(bend([[x, y - 0.01], [x + lean * 0.2, y + high * 0.25], [x + lean, cap + 0.02]]), (t) => wide * (0.3 - 0.14 * sin(PI * min(1, t * 1.15)) - 0.04 * t)),
    gills: circle(x + lean, cap, w * 0.93, 30, 0.24),
    folds: Array.from({ length: 11 }, (_, n) => (n - 5) / 5.6).map((a) => bar([x + lean + a * w * 0.3, cap - w * 0.02], [x + lean + a * w * 0.9, cap - w * 0.2 * Math.sqrt(1 - a * a)], w * 0.022)),
    hat: [...line(22, (t) => at(1, t)), [x + lean - w * 0.5, cap + h * 0.05], [x + lean, cap + h * 0.09], [x + lean + w * 0.5, cap + h * 0.05]] as Ring,
    light: [...line(20, (t) => at(0.985, 0.22 + 0.74 * t)), ...line(16, (t): [number, number] => { const [a, b] = at(0.86, 0.94 - 0.7 * t); return [a - w * 0.05, b - h * 0.24 * sin(PI * t)]; })] as Ring,
    spots: [[-0.55, 0.36, 0.1], [-0.12, 0.68, 0.13], [0.36, 0.52, 0.11], [0.68, 0.22, 0.07], [0.02, 0.28, 0.08], [-0.78, 0.13, 0.05], [0.32, 0.14, 0.045], [-0.34, 0.12, 0.045]].map(([a, b, r]) => circle(x + lean + a * w, cap + b * h + h * 0.04, r * w, 16, 0.85)),
    at: [x + lean * 0.3, y] as Spot,
  };
}

const fairyland: Place = {
  when: 'fairyland, an enchanted wood, magic and elves',
  make: ({ d, mood: plain }) => {
    const [hat, other, wood, veil] = pick(d, [['#c23f45', '#d98a3a', '#2f5a62', '#e6a5c4'], ['#b0487f', '#d9a441', '#3a4f7a', '#a9b8e8'], ['#d0673a', '#8a4f94', '#2f6a5a', '#8fd6d0']]);
    const night = lit(plain);
    const mood: Mood = { ...plain, top: blend(plain.top, veil, 0.3), low: blend(plain.low, night ? veil : blend(veil, '#ffe6b8', 0.4), night ? 0.25 : 0.5) };
    const s = sideOf(d);
    const layer = (list: ReturnType<typeof toadstool>[], colour: string, far: number, lift: number) => pile(lift, [list.map((m) => m.foot), mood.tone('#f0e0c4', far)], [list.map((m) => m.gills), mood.tone('#c9a78c', far)], [list.flatMap((m) => m.folds), mood.tone('#a88468', far), { thick: 0.003 }], [list.map((m) => m.hat), mood.tone(shift(colour, -0.05), far, { high: 0.8 })], [list.map((m) => m.light), mood.tone(shift(colour, 0.03), far, { high: 0.8 })], [list.flatMap((m) => m.spots), mood.tone('#fbf0dc', far * 0.7)]);
    const twist = (x: number, h: number, way: 1 | -1): { tree: Ring[]; light: Ring[] } => {
      const trunk = curl([x, 0], PI / 2 + way * 0.1, h * 0.72, h * 0.13, way, 1.25);
      const arm = (t: number, to: 1 | -1, r: number) => curl([x - way * h * 0.07 * t, h * 0.72 * t], PI / 2 - to * 0.85, h * 0.2, h * r, to === 1 ? 1 : -1, 1.1);
      const arms = [arm(0.5, way, 0.075), arm(0.68, -way as 1 | -1, 0.065), arm(0.34, -way as 1 | -1, 0.05)];
      return { tree: [strip(trunk, (t) => h * (0.12 - 0.105 * t ** 0.6)), [[x - h * 0.15, 0], [x + h * 0.15, 0], [x + h * 0.05, h * 0.1], [x - h * 0.05, h * 0.1]], ...arms.map((a) => strip(a, (k) => h * (0.04 - 0.028 * k)))], light: [strip(trunk.map(([a, b]) => [a - h * 0.012, b] as const), (t) => h * 0.022 * (1 - t) ** 0.6 + 0.001), ...arms.slice(0, 2).flatMap((a) => leaves(d, a.filter((_, n) => n % 5 === 2).map(([p, q]) => [p, q + h * 0.03] as const), h * 0.032))] };
    };
    const [big, small] = [toadstool(d, s * 0.62, 0, 0.72, 0.54), toadstool(d, -s * 0.72, 0, 0.5, 0.4)];
    const lanterns: [number, number][] = [[-s * 0.5, 0.74], [-s * 0.26, 0.6], [s * 0.2, 0.68], [s * 0.4, 0.8]];
    const cord = bend([[-s * 0.92, 0.82], [-s * 0.6, 0.86], [-s * 0.3, 0.76], [s * 0.05, 0.82], [s * 0.3, 0.8], [s * 0.6, 0.92]]);
    const hang = (x: number) => cord.reduce((best, p) => (abs(p[0] - x) < abs(best[0] - x) ? p : best))[1];
    const [dx, dy] = big.at;
    const [ex, ey] = small.at;
    const woods = [...([[-0.7, 0.74, 1], [-0.42, 0.56, -1], [0.42, 0.6, 1], [0.7, 0.78, -1]] as const), [-s * 0.1, 0.42, 1] as const].map(([x, h, way]) => twist(x, h, way));
    // Far away on its hill stands a castle that is thinner than any castle can be.
    const c = -s * 0.12;
    const towers: [number, number, number][] = [[c, 0.03, 0.78], [c - 0.075, 0.022, 0.66], [c + 0.08, 0.024, 0.7], [c + 0.14, 0.016, 0.58], [c - 0.13, 0.016, 0.56]];
    const small3 = [toadstool(d, -s * 0.86, 0, 0.25, 0.2), toadstool(d, -s * 0.7, 0, 0.16, 0.15), toadstool(d, s * 0.85, 0, 0.28, 0.23), toadstool(d, s * 0.68, 0, 0.13, 0.12)];
    const bells = posy(d, [[-0.56, 0.1], [0.54, 0.09], [0.65, 0.13]], 0.03, 0.022, 6);
    return {
      layers: [
        heaven({ d, mood }, { clouds: 1, more: pile(0.03,
          [towers.map(([x, w, h]) => box(x, 0.36, w * 2, h - 0.36)).concat([battlements(c - 0.15, c + 0.16, 0.36, 0.52, 7)]), mood.tone(blend('#f3e2cf', veil, 0.35), 0.42)], [towers.map(([x, w, h]): Ring => [[x - w * 1.35, h - 0.005], [x + w * 1.35, h - 0.005], [x + w * 0.3, h + w * 2.4], [x, h + w * 4.6], [x - w * 0.3, h + w * 2.4]]), mood.tone(hat, 0.4)],
          [towers.map(([x, w, h]) => arch(x, h - 0.075, w * 0.66, 0.04)).concat([arch(c + 0.04, 0.4, 0.05, 0.08)]), lamp(mood, '#ffd98a', 1.3, '#7a6a80'), shine(mood, [c, 0.6], 0.8, 0.4)],
          [[hills(d, HALF * 0.98, 0.34, 0.5, 1.9)], mood.tone(blend(wood, veil, 0.35), 0.66, { high: 0.5 })]) }),
        sheet(-0.47, pile(0, [woods.flatMap((w) => w.tree), mood.tone(wood, 0.36, { high: 0.7 })], [woods.flatMap((w) => w.light), mood.tone(shift(wood, 0.12), 0.34, { high: 0.7 }), { thick: 0.004 }], [[hills(d, HALF, 0.08, 0.14, 2)], mood.tone(blend(wood, '#6f9a5a', 0.5), 0.36)], [[hills(d, HALF, 0.04, 0.09, 2.6)], mood.tone(blend(wood, '#6f9a5a', 0.75), 0.28)])),
        sheet(-0.3, [
          ...pile(0, [[strip(cord, () => 0.007), ...leaves(d, cord.filter((_, n) => n % 2).map(([x, y]) => [x, y + 0.012] as const), 0.02)], mood.tone('#4f7050', 0.12)]),
          ...lanterns.flatMap(([x, y], n) => { const more: Partial<Card> = { part: `lantern${n}`, move: { how: 'rock', far: 0.09, takes: 3.4 + n * 0.6, about: [x, hang(x)], after: n } }; return pile(0.012 + n * 0.004, [[bar([x, y + 0.03], [x, hang(x)], 0.004), [[x - 0.026, y + 0.034], [x + 0.026, y + 0.034], [x + 0.01, y + 0.056], [x - 0.01, y + 0.056]] as Ring, box(x, y - 0.06, 0.03, 0.012), circle(x, y - 0.01, 0.05, 24)], mood.tone('#7a4a34', 0.06), more], [[circle(x, y - 0.01, 0.041, 24)], lamp(mood, ['#ffd27a', '#ffb0a0', '#c8f0b0', '#ffc0dc'][n], 1.35), { ...more, ...shine(mood, [x, y], 0.42, 0.55) }], [[-0.02, 0, 0.02].map((a) => strip(bend([[x + a * 0.5, y + 0.03], [x + a * 1.5, y - 0.01], [x + a * 0.5, y - 0.05]], 4), () => 0.0035)), mood.tone('#7a4a34', 0.06), { ...more, thick: 0.003 }]); }),
        ]),
        sheet(-0.21, [...layer([big, small], hat, 0.08, 0), ...pile(0.056,
          [[arch(dx, dy, 0.115, 0.185), arch(ex, ey, 0.08, 0.13)], mood.tone('#d9b98a', 0.05)], [[arch(dx, dy, 0.085, 0.165), arch(ex, ey, 0.056, 0.115)], mood.tone('#7a4a2e', 0.05)],
          [[-0.02, 0.0, 0.02].map((a) => bar([dx + a, dy + 0.01], [dx + a, dy + 0.135], 0.004)).concat([bar([dx - 0.04, dy + 0.05], [dx + 0.01, dy + 0.05], 0.008), bar([dx - 0.04, dy + 0.11], [dx + 0.01, dy + 0.11], 0.008), circle(dx + 0.028, dy + 0.075, 0.007, 10), circle(ex + 0.016, ey + 0.05, 0.006, 10)]), mood.tone('#d3a13a', 0.04), { thick: 0.003 }],
          [[circle(dx - 0.005, 0.27, 0.04, 22), circle(ex, 0.19, 0.03, 18)], mood.tone('#d9b98a', 0.05)], [[circle(dx - 0.005, 0.27, 0.031, 20), circle(ex, 0.19, 0.022, 16)], lamp(mood, '#ffd27a', 1.3, '#6a8088'), shine(mood, [dx, 0.24], 0.6, 0.5)], [[bar([dx - 0.036, 0.27], [dx + 0.026, 0.27], 0.005), bar([dx - 0.005, 0.24], [dx - 0.005, 0.3], 0.005), bar([ex - 0.022, 0.19], [ex + 0.022, 0.19], 0.004), bar([ex, 0.168], [ex, 0.212], 0.004)], mood.tone('#d9b98a', 0.05), { thick: 0.003 }],
          [[grass(d, 0.022, 0.05, 54)], mood.tone('#5f8a58', 0.12)])], 80, -1),
        sheet(0.08, layer(small3, other, 0.02, 0)),
        sheet(0.48, pile(0,
          [[-0.86, -0.7, 0.74, 0.88].map((x, n) => strip(curl([x, 0], PI / 2 + (x > 0 ? -0.15 : 0.15), [0.17, 0.11, 0.18, 0.12][n], 0.034, x > 0 ? 1 : -1, 1.3), (t) => 0.017 - 0.012 * t)), mood.tone(shift(wood, 0.09))],
          [bells.green, mood.tone('#4f8050'), { thick: 0.004 }], [bells.petals, mood.tone('#f0d9ec')], [bells.hearts, mood.tone('#e0ac3c'), { thick: 0.004 }],
          [[grass(d, 0.04, 0.075, 52)], mood.tone('#3f6b4a')])),
      ],
      ...light(mood, [0, 0.6, -0.05], 0.9),
      ground: { colour: meadow(mood, '#6f9a5e'), far: meadow(mood, '#6f9a5e', 0.3), drawn: 'grass', },
      rows: {
        back: { z: -0.38, on: () => 0.05, far: 0.35, tall: 0.2 },
        middle: { z: -0.04, on: () => 0, far: 0.08, tall: 0.3 },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.12, on: () => 0.5, far: 0, tall: 0.24 },
      },
      falls: plain.falls ?? (night ? 'fireflies' : 'petals'),
    };
  },
};

/** How high a sheet with a round upper edge is at x. */
const rim = (x: number, high: number) => high * (0.72 + 0.28 * max(0, sin(((x + HALF) / HALF / 2) * PI)) ** 0.6);
/** What stands at the very back where there is no sky. */
const backdrop = (tone: Tone, high = 1.25, round = true): Card => ({ shapes: [round ? land(HALF, (x) => rim(x, high)) : { ring: box(0, 0, HALF * 2, high) }], tone: { high, ...tone } });
/** Little flags or lamps on a string that hangs between two spots. */
const string = (a: Spot, b: Spot, sag: number, steps = 24): [number, number][] => line(steps, (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t)]);

const stadium: Place = {
  when: 'a great stadium, its stands full of people: athletics, a running track, the Olympics, a concert or a big show',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [ours, theirs] = pick(d, [['#b8372f', '#f0dcae'], ['#2f5f96', '#f0dcae'], ['#d98a2e', '#2c4a63'], ['#a83a5c', '#f2c060']]);
    const tier = (k: number) => (x: number) => 0.16 + k * 0.105 + 0.16 * x * x;
    const third = pick(d, ['#dfae3d', '#5f8fae', '#c4573a']);
    const stand = [3, 2, 1, 0].map((k) => crowd(d, -HALF, HALF, 0.0175, tier(k + 1), (x) => tier(k)(x) - 0.02));
    // At the sides you see the public from nearby.
    const wings = [2, 1, 0].map((k) => [-1, 1].map((way) => { const [a, b] = [way * (0.6 + k * 0.05), way * HALF]; const y = (x: number) => 0.075 + k * 0.07 + max(0, abs(x) - 0.62) * 0.35; return crowd(d, min(a, b), max(a, b), 0.03, y, () => 0); }));
    const cloths = [ours, theirs, shift(ours, -0.1)];
    const skins = ['#e7bd9a', '#8a5a3e'];
    const podium = d() < 0.35;
    const stairs = [-0.62, -0.3, 0.3, 0.62].map((x): Ring => [[x * 0.9 - 0.014, tier(0)(x) - 0.03], [x * 0.9 + 0.014, tier(0)(x) - 0.03], [x * 1.04 + 0.012, tier(4)(x)], [x * 1.04 - 0.012, tier(4)(x)]]);
    const roof = (x: number) => 0.76 + 0.16 * x * x;
    const mast = (x: number, high: number) => ({ pole: [bar([x, 0.1], [x, high], 0.022, 0.012), box(x, high, 0.2, 0.125)], lamps: [0, 1, 2].flatMap((a) => [0, 1].map((b) => circle(x + (a - 1) * 0.06, high + 0.034 + b * 0.057, 0.022, 14))) });
    const masts = [mast(-0.78, 1.0), mast(0.78, 1.0)];
    const board = s * 0.34;
    const tubs = posy(d, [-0.08, -0.05, -0.02, 0.015, 0.05, 0.08].map((x) => [-s * 0.8 + x, between(d, 0.06, 0.1)] as Spot), 0.05, 0.022, 6);
    const bunting = [string([-0.78, 1.0], [0, 0.93], 0.05, 15), string([0, 0.93], [0.78, 1.0], 0.05, 15)];
    const flags = bunting.flatMap((b) => b.slice(1, -1).map(([x, y]): Ring => [[x - 0.02, y], [x + 0.02, y], [x, y - 0.05]]));
    // The track on the ground, wide in front: 0 is the edge of the grass and 1 the outer one.
    const lane = (k: number): Ring => line(72, (t) => {
      const [c, n] = [cos(t * PI * 2), sin(t * PI * 2)];
      return [Math.sign(c) * abs(c) ** 0.7 * (0.55 + 0.37 * k), 0.02 + Math.sign(n) * abs(n) ** 0.8 * (n > 0 ? 0.15 + 0.46 * k : 0.2 + 0.18 * k)];
    });
    return {
      layers: [
        heaven(making, { more: [] }),
        sheet(-0.5, [
          ...pile(0, [masts.flatMap((m) => m.pole), mood.tone('#5a6470', 0.35)], [masts.flatMap((m) => m.lamps), lamp(mood, '#fff4d0', 1.4, '#f4f0e2'), shine(mood, [-0.78, 1.06], 0.9, 0.6, '#fff0c8')], [[masts[1].lamps[2]], lamp(mood, '#fff4d0', 1.4, '#f4f0e2'), shine(mood, [0.78, 1.06], 0.9, 0.6, '#fff0c8')],
            [[...line(10, (t) => [-0.86 + 1.72 * t, 0]).map(([x]) => bar([x, 0.4], [x, roof(x)], 0.009)), box(board - 0.09, 0.66, 0.012, 0.16), box(board + 0.09, 0.66, 0.012, 0.16)], mood.tone('#4f5964', 0.4)],
            [[[...line(30, (t): [number, number] => [-HALF + 2 * HALF * t, roof(-HALF + 2 * HALF * t)]), ...line(30, (t): [number, number] => [HALF - 2 * HALF * t, roof(HALF - 2 * HALF * t) - 0.055 - 0.02 * abs(sin(t * PI * 8))])], box(board, 0.8, 0.27, 0.17)], mood.tone('#efe6d2', 0.3)],
            [[box(board, 0.815, 0.235, 0.14)], mood.tone('#26333f', 0.15)],
            [[...[-0.075, 0.075].flatMap((a) => [box(board + a, 0.845, 0.05, 0.075)]), box(board, 0.862, 0.012, 0.012), box(board, 0.892, 0.012, 0.012), box(board, 0.826, 0.2, 0.008)], lamp(mood, '#ffcf6a', 1.3, '#e9b44a')]),
          ...pile(0.004, [bunting.map((b) => strip(b, () => 0.0035)), mood.tone('#4f5964', 0.3), { thick: 0.003 }], [flags.filter((_, n) => n % 3 === 0), mood.tone(ours, 0.18), { thick: 0.004 }], [flags.filter((_, n) => n % 3 === 1), mood.tone('#f4ecd8', 0.18), { thick: 0.004 }], [flags.filter((_, n) => n % 3 === 2), mood.tone(third, 0.18), { thick: 0.004 }]),
          ...[-0.66, -0.42, -0.18, 0.5, 0.7].map((x, n): Card => ({ shapes: [bar([x, roof(x) - 0.02], [x, roof(x) + 0.13], 0.007), [[x, roof(x) + 0.13], [x + 0.085, roof(x) + 0.1], [x, roof(x) + 0.07]] as Ring].map(outline), tone: mood.tone(n % 2 ? theirs : ours, 0.2), lift: 0.05 + n * 0.002, move: { how: 'rock', far: 0.06, takes: 2.5 + n * 0.3, about: [x, roof(x)], after: n } })),
        ]),
        sheet(-0.42, pile(0,
          ...stand.map((c, n): [Shapes, Tone, Partial<Card>] => [[c.bodies], mood.tone(n % 2 ? ours : shift(ours, -0.08), 0.26 - n * 0.05, { high: 0.1 }), { lift: n * 0.0078 }]),
          [stand.flatMap((c) => c.some.filter((_, n) => n % 3)), mood.tone(theirs, 0.12), { thick: 0.004, lift: 0.031 }], [stand.flatMap((c) => c.some.filter((_, n) => n % 3 === 0)), mood.tone(third, 0.12), { thick: 0.004, lift: 0.0315 }], ...skins.map((skin, k): [Shapes, Tone, Partial<Card>] => [stand.flatMap((c) => c.faces.filter((_, n) => (n % 5 === 2 ? 1 : 0) === k)), mood.tone(skin, 0.1), { thick: 0.004, lift: 0.0355 }]), [stairs, mood.tone('#d8d0be', 0.3), { lift: 0.04 }],
          [[box(0, 0, 0.2, 0.12)], lamp(mood, '#ffb45a', 0.6, '#3f3a40'), { lift: 0.042 }],
          [[{ ring: land(HALF, (x) => tier(0)(x) - 0.01).ring, holes: [arch(0, 0.002, 0.15, 0.115)] }], mood.tone('#efe6d2', 0.15, { high: 0.2 }), { lift: 0.048 }],
          [[strip(line(30, (t) => [HALF * (2 * t - 1), tier(0)(HALF * (2 * t - 1)) - 0.012]), () => 0.014), hoop(0, 0.04, 0.09, 0.088, 0.84, 0, PI)], mood.tone(ours, 0.1), { lift: 0.052, thick: 0.004 }],
          [line(8, (t) => [-0.8 + 1.6 * t, 0]).filter(([x]) => abs(x) > 0.1).map(([x]) => box(x, 0.028, 0.15, 0.08)), mood.tone(ours, 0.1), { lift: 0.053, thick: 0.004 }],
          [line(8, (t) => [-0.8 + 1.6 * t, 0]).filter(([x], n) => n % 2 === 0 && abs(x) > 0.1).map(([x]) => box(x, 0.056, 0.1, 0.02)), mood.tone(theirs, 0.08), { lift: 0.056, thick: 0.004 }])),
        ...(podium ? [sheet(-0.32, pile(0, [[box(-0.17, 0, 0.17, 0.075), box(0, 0, 0.17, 0.12), box(0.17, 0, 0.17, 0.05)], mood.tone('#f4efe2', 0.05)], [[star(0, 0.062, 0.036, 5, 0.45), box(-0.17, 0.03, 0.09, 0.014), box(0.17, 0.018, 0.09, 0.014)], mood.tone(ours)]))] : []),
        sheet(-0.08, pile(0,
          ...wings.map((pair, n): [Shapes, Tone] => [pair.map((c) => c.bodies), mood.tone(cloths[n], 0.05, { high: 0.12 })]),
          [wings.flat().flatMap((c, n) => (n > 1 && n < 4 ? [] : c.some)), mood.tone(theirs, 0.03), { thick: 0.004 }], ...skins.map((skin, k): [Shapes, Tone, Partial<Card>] => [wings.flat().flatMap((c, m) => c.faces.filter((_, n) => ((n + m) % 4 === 1 ? 1 : 0) === k)), mood.tone(skin, 0.02), { thick: 0.004, lift: 0.036 }]),
          [[[[-HALF, 0], [-0.58, 0], [-0.58, 0.075], [-HALF, 0.1]], [[HALF, 0], [0.58, 0], [0.58, 0.075], [HALF, 0.1]]], mood.tone('#f4efe2', 0.02), { lift: 0.043 }], [[-0.86, -0.75, -0.64, 0.64, 0.75, 0.86].map((x) => box(x, 0.018, 0.075, 0.038)), mood.tone(ours, 0.02), { lift: 0.051 }])),
        // A hurdle, and a trough of flowers in the colours of the day.
        sheet(0.45, pile(0,
          [[...tubs.green, ...[-0.09, -0.05, 0, 0.05, 0.09].map((x) => leafy(d, -s * 0.8 + x, 0.066, 0.06, 0.05, 7))], mood.tone('#4f8048')], [tubs.petals.filter((_, n) => n % 2), mood.tone('#fbf1dc')], [tubs.petals.filter((_, n) => n % 2 === 0), mood.tone(third)], [tubs.hearts, mood.tone('#7a4a34'), { thick: 0.004 }],
          [[box(-s * 0.8, 0, 0.21, 0.066)], mood.tone('#efe6d2')], [[box(-s * 0.8, 0.024, 0.21, 0.018)], mood.tone(ours)],
          [[box(s * 0.8 - 0.085, 0, 0.014, 0.14), box(s * 0.8 + 0.085, 0, 0.014, 0.14), box(s * 0.8 - 0.085, 0, 0.05, 0.011), box(s * 0.8 + 0.085, 0, 0.05, 0.011)], mood.tone('#4f5964')],
          [[box(s * 0.8, 0.104, 0.22, 0.04)], mood.tone('#fbf4e2')], [[-0.075, 0, 0.075].map((x) => box(s * 0.8 + x, 0.104, 0.036, 0.04)), mood.tone(ours), { thick: 0.004 }])),
      ],
      ...light(mood, [0, 0.85, 0.1], 2.4, '#fff0d0'),
      ground: { colour: meadow(mood, '#5f9f57'), far: meadow(mood, '#5f9f57', 0.25), drawn: 'grass', flat: [
        { colour: mood.tone('#b9593f', 0.04).top, shapes: [{ ring: lane(1), holes: [lane(0)] }] },
        { colour: mood.tone('#fbf4e2', 0.04).top, shapes: [...[0, 1, 2, 3, 4, 5].map((n) => ({ ring: lane(n / 5 + 0.012), holes: [lane(n / 5 - 0.012)] })), { ring: bar([s * 0.3, 0.17], [s * 0.36, 0.63], 0.014, 0.018) }] },
      ] },
      rows: {
        back: { z: -0.3, on: () => 0, far: 0.2, tall: 0.2 },
        middle: { z: -0.04, on: () => 0, far: 0.08, tall: 0.3, taken: [[-0.95, -0.58], [0.58, 0.95]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.74, far: 0.1, tall: 0.22 },
      },
    };
  },
};

const circus: Place = {
  when: 'a circus or a fair: the big top, a big wheel, lights',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [red, blue, cream] = [pick(d, ['#b8372f', '#a83a52', '#c25a2e']), pick(d, ['#2f5f86', '#2c6f73', '#4a4a86']), '#f4e6c6'];
    // The big top: a roof that hollows, and walls, both cut in gores that meet at the pole.
    const [w, eave, peak] = [0.5, 0.4, 0.92];
    const edge = (k: number, t: number): [number, number] => [k * (w + 0.05) * t ** 1.35, peak - (peak - eave) * t];
    const gore = (a: number, b: number): Ring => [...line(10, (t) => edge(a, t)), ...line(6, (t): [number, number] => [(a + (b - a) * t) * (w + 0.05), eave - 0.045 * sin(PI * t)]).slice(1, -1), ...line(10, (t) => edge(b, 1 - t))];
    const gores = 10;
    const parts = Array.from({ length: gores }, (_, n) => [-1 + (2 * n) / gores, -1 + (2 * (n + 1)) / gores]);
    const odd = <T>(all: T[], k: number) => all.filter((_, n) => n % 2 === k);
    const [x, y, r] = [s * 0.66, 0.44, 0.25];
    const spokes = line(9, (t) => [t * PI * 2, 0]).slice(0, -1).map(([a]) => a);
    const wheel: Card['move'] = { how: 'turn', far: 0, takes: 46 * s, about: [x, y] };
    const booth = (at: number, high: number) => {
      const stripes = Array.from({ length: 6 }, (_, n) => at - 0.15 + n * 0.05);
      const slat = (a: number): Ring => [[at + (a - at) * 0.8, high], [at + (a + 0.05 - at) * 0.8, high], [a + 0.05, high * 0.76], ...line(6, (t): [number, number] => [a + 0.025 + 0.025 * cos(PI * t), high * 0.76 - 0.022 * sin(PI * t)]), [a, high * 0.76]];
      return { wall: { ring: box(at, 0, 0.26, high * 0.9), holes: [box(at, high * 0.36, 0.2, high * 0.34)] } as Outline, inner: box(at, high * 0.3, 0.23, high * 0.45), odd: odd(stripes, 0).map(slat), even: odd(stripes, 1).map(slat), sill: box(at, high * 0.33, 0.28, 0.022) };
    };
    const booths = [booth(-s * 0.74, 0.4), booth(s * 0.76, 0.34)];
    const ropes = [string([0, peak - 0.02], [-0.88, 0.66], 0.09, 11), string([0, peak - 0.02], [0.88, 0.66], 0.09, 11)];
    const curb = (a: number, b: number): Ring => [[a, 0], [b, 0], [b, 0.075 + 0.02 * cos(b * 1.6)], [a, 0.075 + 0.02 * cos(a * 1.6)]];
    const blocks = Array.from({ length: 12 }, (_, n) => -0.9 + n * 0.15);
    const eaves = parts.map(([a, b]): Spot => { const m = (a + b) / 2; return [m * (w + 0.05), eave - 0.05]; });
    // Somebody sells balloons: a bunch of them, and they pull at their strings.
    const [bx, by] = [-s * 0.46, 0.17];
    const bunch = [[-0.075, 0.3], [0.0, 0.36], [0.075, 0.31], [-0.035, 0.245], [0.045, 0.24]].map(([a, b]) => [bx + a, by + b] as Spot);
    const float: Partial<Card> = { part: 'bunch', move: { how: 'rock', far: 0.05, takes: 4.4, about: [bx, by] } };
    const goods = booths.flatMap((_, n) => { const at = n ? s * 0.76 : -s * 0.74; const high = n ? 0.34 : 0.4; return [-0.075, -0.025, 0.025, 0.075].map((a) => [at + a, high * 0.36 + 0.03] as Spot); });
    return {
      layers: [
        heaven(making, { clouds: 1, more: pile(0.045, [[hills(d, HALF * 0.98, 0.14, 0.24, 1.4)], mood.tone('#5a7a72', 0.75)]) }),
        sheet(-0.52, pile(0,
          [[bar([x, y], [x - 0.13, 0], 0.02), bar([x, y], [x + 0.13, 0], 0.02)], mood.tone('#4a4a5a', 0.3)],
          [[hoop(x, y, r, r, 0.94), hoop(x, y, r * 0.62, r * 0.62, 0.94), ...spokes.map((a) => bar([x, y], [x + r * cos(a), y + r * sin(a)], 0.007)), circle(x, y, 0.035, 18)], mood.tone(cream, 0.22), { move: wheel, part: 'wheel' }],
          [odd(spokes, 0).map((a) => circle(x + r * cos(a), y + r * sin(a), 0.034, 16)), mood.tone(red, 0.2), { move: wheel, part: 'wheel' }],
          [odd(spokes, 1).map((a) => circle(x + r * cos(a), y + r * sin(a), 0.034, 16)), mood.tone(blue, 0.2), { move: wheel, part: 'wheel' }],
          [line(16, (t) => [t * PI * 2, 0]).slice(1).map(([a]) => circle(x + r * 0.8 * cos(a), y + r * 0.8 * sin(a), 0.01, 8)), lamp(mood, '#ffd88a', 1.4), { move: wheel, part: 'wheel', ...shine(mood, [x, y], 1, 0.35) }])),
        sheet(-0.4, pile(0,
          [[bar([0, peak - 0.1], [0, peak + 0.17], 0.012), [[0, peak + 0.17], [0.13, peak + 0.13], [0, peak + 0.09]]], mood.tone(blue, 0.05)],
          [[box(0, 0, w * 2, eave)], mood.tone(cream, 0.14)],
          [odd(parts, 0).map(([a, b]) => [[a * w, 0], [b * w, 0], [b * w, eave], [a * w, eave]]), mood.tone(shift(red, -0.04), 0.14)],
          [[[[-0.13, 0], [0.13, 0], [0.1, 0.18], [0, 0.31], [-0.1, 0.18]]], lamp(mood, '#ffc56a', 1.1, '#4a2a30'), shine(mood, [0, 0.16], 0.8, 0.5)],
          [[[[-0.13, 0], [-0.075, 0], [-0.06, 0.13], [0, 0.31], [-0.11, 0.2]], [[0.13, 0], [0.075, 0], [0.06, 0.13], [0, 0.31], [0.11, 0.2]]], mood.tone(blue, 0.1)],
          [odd(parts, 1).map(([a, b]) => gore(a, b)), mood.tone(cream, 0.08, { high: 0.9 })],
          [odd(parts, 0).map(([a, b]) => gore(a, b)), mood.tone(red, 0.08, { high: 0.9 })],
          [eaves.map(([a, b]) => circle(a, b, 0.0135, 12)), lamp(mood, '#ffe0a0', 1.2, '#d9a648'), { thick: 0.004 }],
          [[...ropes.map((g) => strip(g, () => 0.005)), bar([-0.88, 0], [-0.88, 0.68], 0.014), bar([0.88, 0], [0.88, 0.68], 0.014)], mood.tone('#4a3a3a', 0.1)],
          [ropes.flatMap((g) => g.slice(1, -1).map(([a, b]) => circle(a, b - 0.014, 0.0145, 12))), lamp(mood, '#ffd88a', 1.4, cream)])),
        // What is small and stands on the crease has a sheet of its own: further from its fold it would be seen twice.
        sheet(-0.33, [...pile(0, [[star(0, 0.375, 0.085, 10, 0.72)], mood.tone('#d9a648', 0.05)]), ...[[circle(0, 0.375, 0.052, 24), blue], [star(0, 0.375, 0.036, 5, 0.46), cream]].map(([ring, colour], n): Card => ({ shapes: [{ ring: ring as Ring }], tone: mood.tone(colour as string, 0.03), lift: 0.003 * (n + 1), thick: 0.003 }))]),
        sheet(-0.14, pile(0,
          [booths.map((b) => b.inner), lamp(mood, '#ffc56a', 1, '#5a3a3a'), shine(mood, [-s * 0.74, 0.22], 0.6, 0.4)],
          [goods.filter((_, n) => n % 2 === 0).map(([a, b]) => star(a, b, 0.026, 5, 0.5)), mood.tone('#dfae3d', 0.03)], [goods.filter((_, n) => n % 2).map(([a, b]) => circle(a, b, 0.021, 14)), mood.tone(red, 0.03)],
          [booths.map((b) => b.wall), mood.tone(blue, 0.05)], [[-s * 0.74, s * 0.76].flatMap((at) => [-0.08, 0, 0.08].map((a) => put([[0, -0.034], [0.026, 0], [0, 0.034], [-0.026, 0]], at + a, 0.055))), mood.tone(shift(blue, 0.12), 0.04), { thick: 0.004 }], [booths.map((b) => b.sill), mood.tone(cream)],
          [booths.flatMap((b) => b.even), mood.tone(cream, 0.03, { high: 0.3 })], [booths.flatMap((b) => b.odd), mood.tone(red, 0.03, { high: 0.3 })]), 78, 1),
        sheet(0.02, pile(0,
          [bunch.map((b) => strip(bend([[bx, by - 0.17], [bx + (b[0] - bx) * 0.3, by + 0.06], b], 5), () => 0.003)), mood.tone('#6a5a5a'), { ...float, thick: 0.003 }],
          ...[red, '#dfae3d', '#4f8f86', blue, cream].map((c, n): [Shapes, Tone, Partial<Card>] => { const [a, b] = bunch[n]; return [[circle(a, b, 0.046, 24, 1.16), [[a - 0.01, b - 0.064], [a + 0.01, b - 0.064], [a, b - 0.048]]], mood.tone(c), float]; }),
          [bunch.map(([a, b]) => put(circle(0, 0, 0.011, 12, 1.6), a - 0.019, b + 0.02, 1, 0.5)), mood.tone('#fbf0dc'), { ...float, thick: 0.003 }],
          [[[[bx - 0.045, 0], [bx + 0.045, 0], [bx + 0.03, 0.05], [bx - 0.03, 0.05]]], mood.tone(blue)])),
        sheet(0.48, pile(0,
          [odd(blocks, 0).map((a) => curb(a, a + 0.15)), mood.tone(red)], [odd(blocks, 1).map((a) => curb(a, a + 0.15)), mood.tone(blue)],
          [[strip(line(24, (t) => [-0.9 + 1.8 * t, 0.082 + 0.02 * cos((-0.9 + 1.8 * t) * 1.6)]), () => 0.018), ...blocks.map((a) => star(a + 0.075, 0.042, 0.022, 5, 0.45))], mood.tone(cream)])),
      ],
      ...light(mood, [0, 0.5, 0.12], 1.5),
      ground: { colour: mood.tone('#dcb476').top, far: mood.tone('#a8a063', 0.35).top, drawn: 'sand' },
      rows: {
        back: { z: -0.3, on: () => 0, far: 0.15, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.06, tall: 0.3, taken: [[-0.95, -0.58], [0.58, 0.95]] },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.3, on: () => 0.62, far: 0.05, tall: 0.22 },
      },
    };
  },
};

/** Tongues of fire from here to there. `inner`: 1 for the whole flame, less for its heart. */
function flames(d: Dice, from: number, to: number, high: number, inner = 1): Ring {
  const count = max(2, Math.round((to - from) / (high * 0.42)));
  const w = (to - from) / count;
  return [[from, 0], ...Array.from({ length: count }, (_, n) => {
    const [x, h, lean] = [from + w * (n + 0.5), high * inner * between(d, 0.55, 1), between(d, -0.3, 0.45) * w];
    return bend([[x - w / 2, high * 0.12 * inner], [x - w * 0.36, h * 0.42], [x + lean * 0.5, h * 0.72], [x + lean, h], [x + lean * 0.7 + w * 0.12, h * 0.62], [x + w * 0.38, h * 0.36], [x + w / 2, high * 0.12 * inner]], 3);
  }).flat(), [to, 0]];
}

const underworld: Place = {
  when: 'the underworld, hell, deep caves with fire',
  make: ({ d, mood: day }) => {
    const [dark, rock, glow, fire] = pick(d, [['#1a1030', '#5a3a72', '#d8502e', '#ffb048'], ['#101a33', '#3a4c80', '#c4483f', '#ffa24a'], ['#1d1622', '#6a3f4c', '#c8562e', '#ffbe5a']]);
    const mood: Mood = { ...own(day, { top: blend(dark, glow, 0.45), low: blend(glow, fire, 0.35), haze: glow, over: dark, much: 0.18 }), weather: 'cloudy' };
    const s = sideOf(d);
    // Far away in the glow stands a gate with two towers, and stairs go up to it.
    const g = s * between(d, 0.08, 0.14);
    const spike = (x: number, w: number, h: number): Ring => [[x - w, 0.2], [x + w, 0.2], [x + w * 0.7, h], [x + w * 0.95, h + 0.012], [x + w * 0.3, h + w * 1.6], [x, h + w * 3.6], [x - w * 0.3, h + w * 1.6], [x - w * 0.95, h + 0.012], [x - w * 0.7, h]];
    const gate: Shapes = [spike(g - 0.13, 0.04, 0.5), spike(g + 0.13, 0.04, 0.55), spike(g - 0.21, 0.026, 0.42), spike(g + 0.21, 0.026, 0.45), { ring: [[g - 0.11, 0.2], [g + 0.11, 0.2], [g + 0.11, 0.5], [g + 0.06, 0.5], [g + 0.06, 0.54], [g, 0.6], [g - 0.06, 0.54], [g - 0.06, 0.5], [g - 0.11, 0.5]], holes: [arch(g, 0.29, 0.12, 0.17), circle(g, 0.51, 0.02, 14)] }, spike(-s * 0.32, 0.022, 0.36), spike(-s * 0.39, 0.016, 0.31)];
    const steps: Ring[] = Array.from({ length: 5 }, (_, n) => box(g, 0.285 - n * 0.024, 0.16 + n * 0.05, 0.008));
    // The mouth of a cave: rock all round, with stone icicles that hang from its roof.
    const cave = (high: number, open: number, roof: number, icicles: number) => {
      const edge = (t: number): [number, number] => [-open * Math.sign(cos(PI * t)) * abs(cos(PI * t)) ** 0.7, roof * sin(PI * t) ** 0.55];
      const hanging = Array.from({ length: icicles }, (_, n) => 0.17 + (0.66 * (n + between(d, 0.2, 0.8))) / icicles);
      const inner = line(60, (t, n) => { const [x, y] = edge(t); return [x + (n % 2) * 0.012, y + (n % 3) * 0.008]; });
      const cones = hanging.map((t) => ({ t, a: edge(t - 0.02), b: edge(t + 0.02), long: between(d, 0.08, 0.28) }));
      const teeth = cones.flatMap(({ t, a, b, long }) => [{ t: t - 0.02, at: a }, { t: t - 0.006, at: [a[0] * 0.68 + b[0] * 0.32, a[1] - long * 0.5] }, { t, at: [(a[0] + b[0]) / 2, a[1] - long] }, { t: t + 0.006, at: [a[0] * 0.32 + b[0] * 0.68, b[1] - long * 0.5] }, { t: t + 0.02, at: b }]);
      const all = [...inner.map((at, n) => ({ t: n / 60, at })).filter(({ t }) => hanging.every((h) => abs(h - t) > 0.024)), ...teeth].sort((a, b) => a.t - b.t).map(({ at }): Spot => [at[0], at[1]]);
      return {
        rock: [[HALF, 0], ...line(26, (t): [number, number] => { const x = HALF * (1 - 2 * t); return [x, rim(x, high) * (high > 1.2 ? 1 : between(d, 0.96, 1.02))]; }), [-HALF, 0], ...all] as Ring,
        // The light of the fire lies on the lower side of everything that hangs, and in the cracks.
        lights: cones.map(({ a, b, long }): Ring => { const [m, y] = [(a[0] + b[0]) / 2, a[1]]; return [[m - 0.006, y + 0.05], [m + 0.012, y + 0.04], [m + 0.007, y - long * 0.5], [m, y - long * 0.94], [m - 0.004, y - long * 0.45]]; }),
        slabs: Array.from({ length: 15 }, (): Ring => { const t = between(d, 0.03, 0.97); const [x, y] = edge(t); const k = between(d, 1.14, 1.36); const [p, q, r] = [max(-0.86, min(0.86, x * k)), min(rim(max(-0.86, min(0.86, x * k)), high) - 0.1, max(0.06, y * k)), between(d, 0.03, 0.065)]; return [[p - r, q - r * 0.3], [p - r * 0.3, q + r * 0.6], [p + r * 0.8, q + r * 0.45], [p + r, q - r * 0.2], [p + r * 0.2, q - r * 0.62]]; }),
      };
    };
    const [behind, before] = [cave(1.3, 0.6, 0.76, 9), cave(1.12, 0.79, 0.88, 7)];
    // Ribs and a skull, as if something huge had died here.
    const ribs = (n: number, x: number, high: number) => [-1, 1].flatMap((way) => Array.from({ length: n }, (_, k): Ring => { const [at, h] = [way * (x + k * 0.1), high * (1 - k * 0.2)]; return strip(bend([[at + way * 0.02, 0], [at + way * h * 0.16, h * 0.4], [at + way * h * 0.1, h * 0.76], [at - way * h * 0.22, h]], 6), (t) => h * (0.105 - 0.09 * t)); }));
    const [kx, ky, k] = [-s * 0.56, 0.03, 0.12];
    const skull: Outline = { ring: ([[-0.62, 0.1], [-0.72, 0.45], [-0.66, 0.85], [-0.3, 1.16], [0.24, 1.18], [0.62, 0.92], [0.7, 0.58], [1.1, 0.3], [1.12, 0.1], [0.86, 0.06], [0.8, 0.14], [0.66, 0.05], [0.54, 0.14], [0.4, 0.05], [0.24, 0.1], [0, 0.16], [-0.3, 0.06]] as Spot[]).map(([a, b]) => [kx + s * a * k, ky + b * k] as const), holes: [circle(kx + s * 0.32 * k, ky + 0.62 * k, k * 0.17, 16, 0.86), circle(kx + s * 0.84 * k, ky + 0.3 * k, k * 0.06, 10)] };
    const burn = (z: number, from: number, to: number, high: number, n: number, more: Partial<Card> = {}): Card[] => {
      const move: Card['move'] = { how: 'drift', far: 0.012, takes: 1.7 + n * 0.4, after: n };
      return pile(z, [[flames(d, from, to, high)], { top: glow, low: fire, high: high * 0.8, glow: 0.8 }, { move, ...more }], [[flames(d, from + 0.02, to - 0.02, high, 0.7)], { top: blend(glow, fire, 0.55), low: fire, high: high * 0.6, glow: 0.95 }, { move: { ...move, takes: 1.5 + n * 0.3 } }], [[flames(d, from + 0.04, to - 0.04, high, 0.42)], { top: fire, low: '#ffe9a8', high: high * 0.3, glow: 1.1 }, { move: { ...move, takes: 1.2 + n * 0.3 } }]);
    };
    const crag = (low: number, high: number): Ring => [[-HALF, 0], ...line(26, (t, n): [number, number] => { const x = HALF * (2 * t - 1) + (n % 26 ? between(d, -0.024, 0.024) : 0); return [x, low + (n % 2 ? high : high * 0.25) * (0.2 + 0.8 * abs(x / HALF) ** 1.6) * between(d, 0.7, 1.1)]; }), [HALF, 0]];
    // The left flank of every peak catches the fire.
    const flank = (ring: Ring): Ring[] => ring.slice(1, -1).flatMap(([x, y], n, all) => (n && n < all.length - 1 && y > all[n - 1][1] && y > all[n + 1][1] && y > 0.05 ? [[[x, y - 0.004], [x - (x - all[n - 1][0]) * 0.7, all[n - 1][1] + (y - all[n - 1][1]) * 0.26], [x - 0.004, y * 0.4]] as Ring] : []));
    const [far, near, front] = [crag(0.05, 0.13), crag(0.02, 0.1), crag(0.035, 0.17)];
    const chain = (x: number, from: number, to: number): Ring[] => Array.from({ length: Math.round((from - to) / 0.026) }, (_, n) => (n % 2 ? box(x, from - (n + 1) * 0.026, 0.006, 0.03) : hoop(x, from - (n + 0.5) * 0.026, 0.009, 0.017, 0.55)));
    const cages = [[-s * 0.6, 0.66], [s * 0.66, 0.56]];
    return {
      layers: [
        heaven({ d, mood }, { clouds: 0, sun: false, more: pile(0.026,
          [[behind.rock], { top: blend(dark, rock, 0.75), low: blend(rock, glow, 0.5), high: 0.75 }], [[...behind.lights, ...behind.slabs], { top: blend(rock, glow, 0.2), low: blend(rock, fire, 0.55), high: 0.7 }, { thick: 0.004 }],
          [[land(HALF * 0.98, (x) => 0.21 + 0.1 * abs(sin(x * 5 + s))), ...gate], { top: blend(dark, glow, 0.22), low: blend(rock, glow, 0.5), high: 0.55 }], [[...steps, arch(g, 0.29, 0.12, 0.05)], { top: blend(glow, fire, 0.5), glow: 0.5 }, { thick: 0.003 }]) }),
        sheet(-0.5, burn(0, -0.62, 0.62, 0.27, 0, { shine: { at: [s * 0.1, 0.2], wide: 1.6, much: 0.3, colour: glow } })),
        sheet(-0.44, pile(0, [[before.rock], { top: blend(dark, rock, 0.5), low: blend(dark, rock, 1), high: 0.8 }], [[...before.lights, ...before.slabs], { top: shift(blend(dark, rock, 0.8), 0.03), low: blend(rock, glow, 0.45), high: 0.8 }, { thick: 0.004 }],
          [cages.flatMap(([x, y]) => [...chain(x, y + 0.2, y + 0.06), hoop(x, y + 0.045, 0.012, 0.016, 0.5), dome(x, y, 0.08, 0.035), box(x, y - 0.1, 0.09, 0.01), ...[-0.036, -0.012, 0.012, 0.036].map((a) => box(x + a, y - 0.095, 0.006, 0.1))]), mood.tone('#8a7a86', 0.05), { part: 'cage' }],
          [[far], mood.tone(rock, 0.1)], [flank(far), { top: blend(rock, glow, 0.5) }, { thick: 0.004 }])),
        sheet(-0.24, pile(0, [ribs(3, 0.62, 0.62), { top: '#f0dcc0', low: '#b99a90', high: 0.4, glow: 0.12 }], [[near], mood.tone(shift(rock, 0.02), 0.06)], [flank(near), { top: blend(rock, glow, 0.4) }, { thick: 0.004 }])),
        sheet(0.12, [...burn(0, -0.9, -0.62, 0.17, 1, { shine: { at: [-0.76, 0.1], wide: 0.6, much: 0.5, colour: fire } }), ...burn(0.004, 0.66, 0.9, 0.14, 2, { shine: { at: [0.78, 0.1], wide: 0.6, much: 0.5, colour: fire } }), ...pile(0.036, [[-0.76, 0.78].flatMap((x) => [dome(x, 0, 0.36, 0.05), dome(x - 0.1, 0, 0.1, 0.075), dome(x + 0.09, 0, 0.12, 0.065)]), mood.tone(shift(rock, 0.02), 0)], [[-0.76, 0.78].flatMap((x) => [dome(x - 0.02, 0, 0.13, 0.05), dome(x + 0.15, 0, 0.09, 0.04)]), mood.tone(shift(rock, 0.09), 0)])]),
        sheet(0.48, pile(0, [[skull], { top: '#ecd9be', low: '#b99a90', high: 0.16, glow: 0.1 }], [[front], mood.tone(shift(rock, -0.04), 0, { high: 0.2 })], [flank(front), mood.tone(shift(rock, 0.09)), { thick: 0.004 }])),
      ],
      ground: { colour: blend(dark, rock, 0.72), far: blend(rock, glow, 0.3), second: blend(glow, fire, 0.25), drawn: 'embers' },
      rows: {
        back: { z: -0.34, on: () => 0.05, far: 0.2, tall: 0.2 },
        middle: { z: -0.08, on: () => 0, far: 0.06, tall: 0.3 },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.6, far: 0.1, tall: 0.22 },
      },
      falls: 'embers',
      fire: { at: [0, 0.3, -0.05], colour: '#ff9a58', much: 0.75 },
      light: { dark: 1, key: '#ffd2b4', much: 2.6, sky: blend(rock, '#c8b8e8', 0.55), floor: glow, soft: 1.45, behind: dark },
    };
  },
};

/** A bowl of fire on a foot: the foot, the flame, and the heart of it. */
const brazier = (d: Dice, x: number, y: number, size: number) => {
  const at = (ring: Ring) => ring.map(([a, b]) => [a, b + y + size * 0.55] as const);
  return { bowl: [bar([x, y], [x, y + size * 0.4], size * 0.16), box(x, y, size * 0.44, size * 0.09), [[x - size * 0.46, y + size * 0.66], [x + size * 0.46, y + size * 0.66], [x + size * 0.4, y + size * 0.52], [x + size * 0.18, y + size * 0.32], [x - size * 0.18, y + size * 0.32], [x - size * 0.4, y + size * 0.52]] as Ring], flame: at(flames(d, x - size * 0.34, x + size * 0.34, size * 1.15)), heart: at(flames(d, x - size * 0.22, x + size * 0.22, size * 0.7)) };
};

const arena: Place = {
  when: 'a Roman arena: gladiators, emperors, old Rome',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [warm, red] = [pick(d, ['#e0bd8c', '#d9c09c', '#dca97c']), pick(d, ['#a8322d', '#8f2f4a', '#8a3a2a'])];
    const up = (x: number) => 0.15 * x * x;
    // Part of the upper wall has fallen, as everyone knows it: whole piers and arches, one step lower each time.
    const step = 0.124;
    const bays = Array.from({ length: 15 }, (_, n) => -0.93 + n * step).map((x) => ({ x, m: x + step / 2 })).filter(({ m }) => m < HALF);
    const gone = (m: number) => (s * m > 0.7 ? 2 : s * m > 0.4 ? 1 : 0);
    const topOf = (m: number) => [0.95, 0.8, 0.6][gone(m)] + up(m) * 0.6;
    const top = bays.flatMap(({ x, m }, n): Spot[] => { const [y, end] = [topOf(m), min(HALF, x + step)]; const next = n < bays.length - 1 ? gone(bays[n + 1].m) !== gone(m) : false; const last = n > 0 ? gone(bays[n - 1].m) !== gone(m) : false; return [[x, y - (last ? 0.05 : 0)], ...(last ? [[x + step * 0.3, y - 0.02], [x + step * 0.36, y]] as Spot[] : []), ...(next ? [[x + step * 0.5, y], [x + step * 0.62, y - 0.035], [end, y - 0.06]] as Spot[] : [[end, y] as Spot])]; });
    const upper = bays.filter(({ m }) => !gone(m));
    const whole = bays.filter(({ m }) => gone(m) < 2);
    const run = (all: typeof bays, y: number, thick: number) => strip(line(20, (t) => { const [a, b] = [all[0].x, min(HALF, all.at(-1)!.x + step)]; const x = a + (b - a) * t; return [x, y + up(x) * 0.8]; }), () => thick);
    const tier = (k: number) => (x: number) => 0.235 + k * 0.098 + up(x);
    const seats = [2, 1, 0].map((k) => crowd(d, -HALF, HALF, 0.0175, (x) => tier(k + 1)(x) - 0.03, (x) => tier(k)(x) - 0.02));
    const sails = [-0.68, -0.4, -0.12, 0.16].map((x) => s * x).map((x) => ({ cloth: [...line(12, (t): [number, number] => [x - 0.13 + 0.26 * t, 0.94 + up(x) * 0.6]), ...line(12, (t): [number, number] => [x + 0.13 - 0.26 * t, 0.89 + up(x) * 0.6 - 0.09 * sin(PI * t) ** 0.8])] as Ring, stripes: [-0.078, 0, 0.078].map((a) => [...line(4, (t): [number, number] => [x + a - 0.015 + 0.03 * t, 0.938 + up(x) * 0.6]), ...line(4, (t): [number, number] => [x + (a + 0.015 - 0.03 * t) * 0.92, 0.892 + up(x) * 0.6 - 0.09 * sin(PI * (0.5 + (a + 0.015 - 0.03 * t) / 0.26)) ** 0.8])] as Ring) }));
    const fires = [brazier(d, -0.8, 0.46, 0.14), brazier(d, 0.8, 0.46, 0.14)];
    const pillar = (x: number, high: number): Ring[] => [box(x, 0, 0.18, 0.03), box(x, 0.028, 0.14, 0.022), [[x - 0.052, 0.045], [x + 0.052, 0.045], [x + 0.044, high - 0.05], [x - 0.044, high - 0.05]], [[x - 0.044, high - 0.055], [x + 0.044, high - 0.055], [x + 0.09, high - 0.02], [x + 0.09, high], [x - 0.09, high], [x - 0.09, high - 0.02]]];
    const flutes = [-0.8, 0.8].flatMap((x) => [-0.028, 0, 0.028].map((a) => bar([x + a, 0.06], [x + a * 0.86, 0.395], 0.007)).concat([hoop(x - 0.07, 0.425, 0.018, 0.018, 0.5), hoop(x + 0.07, 0.425, 0.018, 0.018, 0.5)]));
    const wreath = star(0, 0, 1, 8, 0.6);
    // The box where the emperor sits, over the gate: two columns, a pediment and an eagle.
    const loge = 0.255;
    const eagle: Ring = [[0, 0.055], [0.012, 0.04], [0.05, 0.062], [0.085, 0.05], [0.06, 0.03], [0.026, 0.016], [0.014, -0.012], [0, -0.03]];
    const lance = (rings: Ring[]) => rings.map((r) => put(r, s * 0.8, 0.02, 0.86, s * 0.32));
    const [hx, hy] = [-s * 0.56, 0.035];
    const helm = (ring: Ring): Ring => ring.map(([a, b]) => [hx - s * a, hy + b] as const);
    return {
      layers: [
        heaven(making, { clouds: 1 }),
        sheet(-0.52, pile(0,
          [[[[-HALF, 0], ...top, [HALF, 0]]], mood.tone(shift(warm, -0.3), 0.25)],
          [[{ ring: [[-HALF, 0.3], ...top, [HALF, 0.3]], holes: [...upper.map(({ m }) => arch(m, 0.76 + up(m) * 0.8, 0.07, 0.12)), ...whole.map(({ m }) => arch(m, 0.6 + up(m) * 0.8, 0.074, 0.13))] }], mood.tone(warm, 0.22, { high: 0.9 })],
          [[...whole.map(({ x }) => box(max(-0.918, x), 0.58 + up(x) * 0.8, 0.018, 0.17)), ...upper.map(({ x }) => box(max(-0.918, x), 0.76 + up(x) * 0.8, 0.016, 0.155))], mood.tone(shift(warm, 0.045), 0.2), { thick: 0.004 }],
          [[run(bays, 0.575, 0.022), run(whole, 0.752, 0.018), run(upper, 0.915, 0.016)], mood.tone(shift(warm, 0.07), 0.18)],
          [Array.from({ length: 16 }, (_, n) => { const x = between(d, -0.88, 0.88); return box(x, [0.7, 0.735, 0.555][n % 3] + up(x) * 0.8, 0.036, 0.011); }).filter((r) => gone(r[0][0]) < 1), mood.tone(shift(warm, -0.07), 0.2), { thick: 0.003 }],
          [sails.map((a) => a.cloth), mood.tone(red, 0.14, { high: 0.9 })], [sails.flatMap((a) => a.stripes), mood.tone('#f0dcae', 0.14), { thick: 0.004 }])),
        sheet(-0.44, pile(0,
          ...seats.map((g, k): [Shapes, Tone, Partial<Card>] => [[g.bodies], mood.tone(['#8f6a54', '#a88260', '#8f6a54'][k], 0.2 - k * 0.04), { lift: k * 0.007 }]),
          [seats.flatMap((g) => g.some.filter((_, n) => n % 3 !== 1)), mood.tone('#f2e8d4', 0.1), { thick: 0.004, lift: 0.0235 }], [seats.flatMap((g) => g.some.filter((_, n) => n % 3 === 1)), mood.tone(red, 0.1), { thick: 0.004, lift: 0.024 }],
          ...['#e7bd9a', '#a8745a'].map((skin, k): [Shapes, Tone, Partial<Card>] => [seats.flatMap((g) => g.faces.filter((_, n) => (n % 4 === 1 ? 1 : 0) === k)), mood.tone(skin, 0.08), { thick: 0.004, lift: 0.028 + k * 0.0005 }]),
          [[arch(0, 0, 0.27, 0.215)], lamp(mood, '#ff9a4a', 0.7, '#3a2a2a'), { lift: 0.034 }],
          [[-0.09, -0.045, 0, 0.045, 0.09].map((x) => bar([x, 0], [x, 0.21], 0.008)).concat([0.05, 0.1, 0.15].map((y) => box(0, y, 0.26, 0.008))), mood.tone('#4a3a34', 0.06), { lift: 0.039 }],
          [[{ ring: [[-HALF, 0], ...line(30, (t): [number, number] => [HALF * (2 * t - 1), 0.225 + up(HALF * (2 * t - 1))]), [HALF, 0]], holes: [arch(0, 0.002, 0.23, 0.19)] }], mood.tone(warm, 0.08, { high: 0.3 }), { lift: 0.046 }],
          [[strip(line(24, (t) => [HALF * (2 * t - 1), 0.222 + up(HALF * (2 * t - 1))]), () => 0.018), ...line(9, (t) => [(t - 0.5) * 1.72, 0]).filter(([x]) => abs(x) > 0.2).map(([x]) => box(x, 0.012, 0.018, 0.2 + up(x)))], mood.tone(shift(warm, 0.07), 0.05), { lift: 0.051 }],
          [[-0.67, -0.29, 0.29, 0.67].map((x): Ring => [[x - 0.05, 0.21 + up(x)], [x + 0.05, 0.21 + up(x)], [x + 0.05, 0.085], [x, 0.05], [x - 0.05, 0.085]]), mood.tone(red, 0.04), { lift: 0.056 }],
          [[...[-0.67, -0.29, 0.29, 0.67].map((x) => put(wreath, x, 0.145, 0.026)), hoop(0, 0.0, 0.152, 0.216, 0.82, 0, PI)], mood.tone('#f0d9a4', 0.04), { lift: 0.061 }])),
        sheet(-0.38, [...pile(0,
          [[box(0, loge, 0.3, 0.17)], lamp(mood, '#ffb870', 0.5, '#5a2f34')],
          [[-1, 1].map((k): Ring => [[k * 0.15, loge + 0.17], [k * 0.03, loge + 0.17], [k * 0.075, loge + 0.1], [k * 0.105, loge + 0.03], [k * 0.15, loge + 0.03]]), mood.tone(red, 0.04)],
          [[box(0, loge - 0.02, 0.36, 0.05), box(-0.145, loge + 0.02, 0.026, 0.155), box(0.145, loge + 0.02, 0.026, 0.155), box(0, loge + 0.17, 0.36, 0.018), [[-0.19, loge + 0.188], [0.19, loge + 0.188], [0, loge + 0.265]]], mood.tone('#f0e0c0', 0.04), { lift: 0.012 }],
          [[[...eagle, ...[...eagle].reverse().map(([a, b]): Spot => [-a, b])].map(([a, b]) => [a * 0.7, loge + 0.21 + b * 0.55] as const), ...[-0.1, -0.05, 0.05, 0.1].map((x) => put([[0, -0.012], [0.014, 0], [0, 0.012], [-0.014, 0]], x, loge + 0.005))], mood.tone('#c8963e', 0.02), { lift: 0.017, thick: 0.003 }])]),
        sheet(-0.06, pile(0, [[...pillar(-0.8, 0.46), ...pillar(0.8, 0.46)], mood.tone(shift(warm, 0.05), 0.02, { high: 0.4 })], [flutes, mood.tone(shift(warm, -0.12), 0.02), { thick: 0.004 }], [fires.map((f) => f.flame), { top: '#f08a3a', low: '#ffd27a', high: 0.62, glow: lit(mood) ? 1.3 : 0.5 }, { move: { how: 'drift', far: 0.004, takes: 1.1 }, ...shine(mood, [-0.8, 0.58], 0.8, 0.5, '#ff9a4a') }], [fires.map((f) => f.heart), { top: '#ffd27a', glow: lit(mood) ? 1.4 : 0.7 }, { move: { how: 'drift', far: 0.004, takes: 0.9 } }], [fires.flatMap((f) => f.bowl), mood.tone('#7a5236', 0.02), shine(mood, [0.8, 0.58], 0.8, 0.5, '#ff9a4a')]), 78, 1),
        sheet(0.48, pile(0,
          [lance([box(0, 0, 0.016, 0.3)]), mood.tone('#8a6238')], [lance([[[-0.012, 0.29], [-0.045, 0.31], [-0.045, 0.4], [-0.03, 0.42], [-0.028, 0.335], [-0.008, 0.33], [0, 0.44], [0.008, 0.33], [0.028, 0.335], [0.03, 0.42], [0.045, 0.4], [0.045, 0.31], [0.012, 0.29]]]), mood.tone('#a8b0b6')],
          [[circle(-s * 0.78, 0.115, 0.1, 34)], mood.tone('#c8963e')], [[circle(-s * 0.78, 0.115, 0.086, 34)], mood.tone(red)], [[put(wreath, -s * 0.78, 0.115, 0.062), ...line(12, (t) => [-s * 0.78 + 0.093 * cos(t * 2 * PI), 0.115 + 0.093 * sin(t * 2 * PI)]).slice(1).map((c) => circle(...c, 0.005, 8))], mood.tone('#e9c46a')], [[circle(-s * 0.78, 0.115, 0.026, 18)], mood.tone('#a8762e')],
          [[helm(bend([[-0.075, 0.03], [-0.08, 0.1], [-0.03, 0.15], [0.03, 0.135], [0.045, 0.1], [0.0, 0.1], [-0.04, 0.07]], 5))], mood.tone(red)],
          [[helm([[-0.055, 0], [-0.045, 0.085], [-0.005, 0.11], [0.04, 0.095], [0.056, 0.06], [0.075, 0.05], [0.054, 0.045], [0.05, 0], [0.02, -0.015], [0.018, 0.035], [-0.012, 0.035], [-0.016, 0.0]])], mood.tone('#d3a13a')], [[helm(strip([[-0.05, 0.05], [0.07, 0.05]], () => 0.007))], mood.tone('#f0d9a4'), { thick: 0.003 }],
          [[hills(d, HALF, 0.035, 0.065, 2.2)], mood.tone('#d9b074')])),
      ],
      ...light(mood, [0, 0.55, 0], 1.7, '#ffb26a'),
      ground: { colour: mood.tone('#e6c68e').top, far: mood.tone('#dcb882', 0.15).top, drawn: 'sand' },
      rows: {
        back: { z: -0.32, on: () => 0, far: 0.2, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.07, tall: 0.3, taken: [[-0.95, -0.66], [0.66, 0.95]] },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.8, far: 0.15, tall: 0.22 },
      },
    };
  },
};

/** A palm: its trunk with rings, and leaves that arch over, smooth above and cut into fingers below. */
function palm(d: Dice, x: number, y: number, high: number, lean: number) {
  const head: Spot = [x + lean * high, y + high * 0.76];
  const path = bend([[x, y], [x + lean * high * 0.35, y + high * 0.4], head], 6);
  const rib = (a: number, long: number) => bend([head, [head[0] + cos(a) * long * 0.52, head[1] + sin(a) * long * 0.5 + long * 0.13], [head[0] + cos(a) * long, head[1] + sin(a) * long * 0.7 - long * 0.2]], 8);
  const leaf = (mid: Spot[], long: number): Ring => {
    const k = mid.at(-1)![0] > head[0] ? 1 : -1;
    const off = (t: number, side: number, along: number): Spot => { const at = min(mid.length - 1.001, max(0, t) * (mid.length - 1)); const [n, f] = [Math.floor(at), at % 1]; const [p, q] = [mid[n], mid[n + 1]]; const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; const [ux, uy] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]; return [p[0] + (q[0] - p[0]) * f - k * uy * side + ux * along, p[1] + (q[1] - p[1]) * f + k * ux * side + uy * along]; };
    const fingers = 7;
    return [...line(12, (t) => [...off(t, long * 0.055 * sin(PI * t) ** 0.7, 0)] as [number, number]), ...Array.from({ length: fingers }, (_, n) => 1 - n / fingers).flatMap((t): Spot[] => { const w = long * 0.2 * sin(PI * min(1, t * 0.92 + 0.05)) ** 0.8; return [off(t - 0.02, -w, long * 0.035), off(t - 0.115, -w * 0.4, 0)]; })];
  };
  const make = (angles: number[], size: number) => angles.map((a) => { const long = high * size * between(d, 0.92, 1.08); const mid = rib(a + between(d, -0.08, 0.08), long); return { leaf: leaf(mid, long), rib: strip(mid.slice(0, -2), (t) => high * 0.013 * (1 - 0.7 * t)) }; });
  const [behind, before] = [make([2.75, 2.1, 1.05, 0.4], 0.46), make([3.3, 2.45, 1.6, 0.72, -0.15], 0.43)];
  const wide = (t: number) => high * (0.075 - 0.035 * t);
  return { head, trunk: strip(path, wide), rings: path.slice(1, -1).map(([a, b], n) => bar([a - wide(n / 11) * 0.4, b - high * 0.004], [a + wide(n / 11) * 0.4, b + high * 0.004], high * 0.011)), behind: behind.map((l) => l.leaf), leaves: before.map((l) => l.leaf), ribs: before.map((l) => l.rib), nuts: [[-0.03, -0.035], [0.03, -0.04], [0, -0.055]].map(([a, b]) => circle(head[0] + a * high, head[1] + b * high, high * 0.026, 12)) };
}
/** Palms as cards: they move in the wind. */
const palms = (mood: Mood, all: ReturnType<typeof palm>[], green: string, far: number, lift: number): Card[] => [
  ...pile(lift, [all.map((t) => t.trunk), mood.tone('#7d5b40', far)], [all.flatMap((t) => t.rings), mood.tone('#a07a56', far), { thick: 0.003 }]),
  ...all.flatMap((t, n) => { const more: Partial<Card> = { part: `palm${n}`, move: { how: 'rock', far: 0.022, takes: 5 + n * 0.7, about: [...t.head], after: n * 2 } }; const to = shift(green, n % 2 ? 0.03 : -0.01); return pile(lift + 0.013 + n * 0.005, [t.behind, mood.tone(shift(to, -0.07), far, { high: 0.9 }), more], [t.nuts, mood.tone('#8a5a34', far), more], [t.leaves, mood.tone(to, far, { high: 0.9 }), more], [t.ribs, mood.tone(shift(to, 0.11), far), { ...more, thick: 0.003 }]); }),
];

/** A broad leaf with its ribs, for close by. */
function frond(x: number, y: number, a: number, long: number, wide = 0.3): { leaf: Ring; ribs: Ring[] } {
  const at = (ring: Ring) => put(ring, x, y, 1, a);
  const w = (t: number) => long * wide * sin(PI * t ** 0.72) ** 0.85;
  const side = (k: number) => line(24, (t, n): [number, number] => [k * w(t) * (n % 6 === 5 ? 0.7 : 1), long * t]);
  return { leaf: at([...side(1), ...side(-1).reverse()]), ribs: [at(strip([[0, 0], [0, long * 0.94]], (t) => long * 0.035 * (1 - 0.8 * t))), ...[0.16, 0.36, 0.56, 0.74].flatMap((t) => [-1, 1].map((k) => at(bar([0, long * t], [k * w(t + 0.12) * 0.7, long * (t + 0.15)], long * 0.018, long * 0.006))))] };
}

const temple: Place = {
  when: 'an old temple overgrown by the jungle: Maya, Aztecs, a lost city',
  make: (making) => jungle(making),
};
const egypt: Place = {
  when: 'ancient Egypt: pyramids and temples in the sand',
  make: (making) => desert(making),
};
const jungle: Place['make'] = (making) => {
  const { d, mood } = making;
  const s = sideOf(d);
  const [stoneOf, leaf] = [pick(d, ['#cdb98a', '#bfb294', '#cfa680']), pick(d, ['#2f6f4a', '#3f7a42', '#267060'])];
  const steps = [0.56, 0.465, 0.375, 0.29, 0.21];
  const h = 0.118;
  const top = h * 5;
  const vine = (x: number, y: number, long: number): Ring => strip(bend([[x, y], [x + 0.02, y - long * 0.35], [x - 0.015, y - long * 0.7], [x + 0.01, y - long]], 5), (t) => 0.012 - 0.008 * t);
  const vines = ([[-0.5, 2, 0.2], [-0.36, 3, 0.22], [0.25, 4, 0.18], [0.43, 2, 0.2], [-0.24, 4, 0.12]] as const).map(([x, n, long]) => ({ x: s * x, y: h * n + 0.012, long }));
  const idol = -s * 0.74;
  const [face, trees] = [(ring: Ring) => ring.map(([a, b]) => [idol + a, b] as const), [-0.76, -0.56, 0.58, 0.77].map((x, n) => palm(d, x, 0, [0.8, 0.58, 0.6, 0.84][n] * between(d, 0.95, 1.05), -0.1 * Math.sign(x)))];
  const near = ([[-0.9, -0.1, 0.25], [-0.84, 0.55, 0.2], [-0.8, -0.65, 0.19], [0.9, 0.1, 0.26], [0.83, -0.5, 0.2], [0.8, 0.62, 0.2]] as const).map(([x, a, long]) => frond(x, 0, a, long));
  const small = ([[-0.7, 0.35, 0.14], [-0.66, -0.5, 0.12], [0.7, -0.3, 0.14], [0.66, 0.45, 0.12]] as const).map(([x, a, long]) => frond(x, 0, a, long, 0.26));
  const fires = [brazier(d, -0.2, 0.0, 0.17), brazier(d, 0.2, 0.0, 0.17)];
  const blooms = posy(d, [[-0.75, 0.13], [-0.62, 0.08], [0.76, 0.14], [0.62, 0.08]], 0.03, 0.027, 5);
  const [px, py] = [s * 0.46, 0.8];
  const parrot = (ring: Ring) => ring.map(([a, b]) => [px - s * a * 0.075, py + b * 0.075] as const);
  const fly: Partial<Card> = { part: 'parrot', move: { how: 'bob', far: 0.012, takes: 3 } };
  return {
    layers: [
      heaven(making, { clouds: 1, more: pile(0.035, [[bank(d, 0.4, 0.6, 11)], mood.tone(leaf, 0.76, { high: 0.7 })], [[bank(d, 0.26, 0.4, 14)], mood.tone(leaf, 0.6, { high: 0.5 })], [[bank(d, 0.14, 0.24, 17)], mood.tone(leaf, 0.44, { high: 0.35 })]) }),
      sheet(-0.45, pile(0,
        [[box(0, top + 0.02, 0.1, 0.13)], lamp(mood, '#ffb45a', 1.2, '#3a3230'), shine(mood, [0, top + 0.08], 0.7, 0.55)],
        [[{ ring: [[-0.16, top], [0.16, top], [0.16, top + 0.15], [0.18, top + 0.155], [0.18, top + 0.185], [0.125, top + 0.205], [0.105, top + 0.27], [0.12, top + 0.275], [0.12, top + 0.3], [0.08, top + 0.31], [0.07, top + 0.35], [-0.07, top + 0.35], [-0.08, top + 0.31], [-0.12, top + 0.3], [-0.12, top + 0.275], [-0.105, top + 0.27], [-0.125, top + 0.205], [-0.18, top + 0.185], [-0.18, top + 0.155], [-0.16, top + 0.15]], holes: [box(0, top + 0.02, 0.078, 0.11), box(-0.045, top + 0.225, 0.032, 0.045), box(0.045, top + 0.225, 0.032, 0.045)] }, ...steps.map((w, k): Ring => [[-w, k * h], [w, k * h], [w - 0.03, (k + 1) * h], [-w + 0.03, (k + 1) * h]])], mood.tone(stoneOf, 0.24, { high: 0.8 })],
        // Every step has a row of sunk panels, and a ledge that throws a shadow.
        [steps.flatMap((w, k) => { const n = Math.round((w - 0.16) / 0.1); return [-1, 1].flatMap((way) => Array.from({ length: n }, (_, i) => box(way * (0.145 + ((i + 0.5) * (w - 0.19)) / n), k * h + 0.03, ((w - 0.19) / n) * 0.62, h * 0.42))); }), mood.tone(shift(stoneOf, -0.11), 0.24, { high: 0.8 }), { thick: 0.003 }],
        [[...steps.map((w, k) => box(0, (k + 1) * h - 0.019, w * 2 - 0.02, 0.02)), box(0, top + 0.15, 0.36, 0.016), box(0, top + 0.275, 0.24, 0.012), box(-0.105, top + 0.03, 0.05, 0.012), box(0.105, top + 0.03, 0.05, 0.012)], mood.tone(shift(stoneOf, 0.07), 0.18)],
        [[[[-0.125, 0], [0.125, 0], [0.082, top], [-0.082, top]]], mood.tone(shift(stoneOf, 0.05), 0.18)],
        [line(17, (t) => [0.092 - 0.03 * t, 0.018 + (top - 0.03) * t]).map(([w, y]) => box(0, y, w * 2, 0.013)), mood.tone(shift(stoneOf, -0.12), 0.22)],
        [[...vines.map(({ x, y, long }) => vine(x, y, long)), ...vines.flatMap(({ x, y, long }) => leaves(d, [0.05, 0.3, 0.5, 0.7, 0.95].map((t, n) => [x + (n % 2 ? 0.018 : -0.014), y - long * t] as const), 0.021)), dome(-0.56, 0, 0.36, 0.09), dome(0.58, 0, 0.34, 0.11), dome(-0.34, 0, 0.2, 0.05), dome(0.36, 0, 0.18, 0.06)], mood.tone(leaf, 0.24)],
        [fires.map((f) => f.flame), { top: '#f08a3a', low: '#ffd27a', high: 0.2, glow: lit(mood) ? 1.3 : 0.5 }, { move: { how: 'drift', far: 0.004, takes: 1.1 }, ...shine(mood, [0, 0.16], 1.0, 0.45, '#ff9a4a') }], [fires.map((f) => f.heart), { top: '#ffd27a', glow: lit(mood) ? 1.4 : 0.7 }, { move: { how: 'drift', far: 0.004, takes: 0.9 } }], [fires.flatMap((f) => f.bowl), mood.tone(shift(stoneOf, -0.2), 0.12)])),
      sheet(-0.27, [...palms(mood, trees, leaf, 0.14, 0), ...pile(0.062, [[bank(d, 0.03, 0.06, 14)], mood.tone(shift(leaf, 0.05), 0.18)])]),
      sheet(-0.2, pile(0, [[parrot([[-0.1, 0.1], [0.05, 0.7], [0.35, 1.05], [0.5, 0.6], [0.4, 0.05]])], mood.tone('#2f6f9f', 0.05), fly], [[parrot(bend([[-0.95, 0.1], [-0.72, 0.28], [-0.4, 0.2], [0.1, 0.12], [0.6, -0.02], [1.35, -0.25], [0.7, -0.2], [0.1, -0.2], [-0.4, -0.14], [-0.8, -0.02]], 3))], mood.tone('#c43f34', 0.05), fly], [[parrot([[-0.2, 0.05], [-0.05, 0.6], [0.12, 0.95], [0.3, 0.5], [0.3, 0]]), parrot([[-0.9, 0.12], [-1.08, 0.0], [-0.96, -0.12], [-0.84, 0]]), parrot(bar([0.7, -0.08], [1.5, -0.33], 0.08))], mood.tone('#e0ac3c', 0.05), fly], [[parrot(circle(-0.74, 0.13, 0.05, 8))], mood.tone('#fbf0dc'), { ...fly, thick: 0.003 }])),
      sheet(0.04, pile(0,
        // An old god: a head of stone with feathers on it.
        [[...[-0.95, -0.55, -0.18, 0.18, 0.55, 0.95].map((a) => put([[-0.02, 0], [0.02, 0], [0.034, 0.1], [0, 0.145], [-0.034, 0.1]], idol + a * 0.07, 0.3, 1, -a * 0.75))], mood.tone(shift(stoneOf, -0.08), 0.05)],
        [[{ ring: face([[-0.1, 0], [0.1, 0], [0.1, 0.05], [0.09, 0.07], [0.1, 0.29], [0.125, 0.295], [0.12, 0.345], [0.06, 0.365], [-0.06, 0.365], [-0.12, 0.345], [-0.125, 0.295], [-0.1, 0.29], [-0.09, 0.07], [-0.1, 0.05]]), holes: [face(circle(-0.04, 0.225, 0.021, 16, 0.66)), face(circle(0.04, 0.225, 0.021, 16, 0.66)), face(box(0, 0.095, 0.085, 0.022))] }], mood.tone(stoneOf, 0.04)],
        [[face(bend([[-0.075, 0.248], [-0.04, 0.268], [-0.012, 0.25], [-0.02, 0.17], [0, 0.15], [0.02, 0.17], [0.012, 0.25], [0.04, 0.268], [0.075, 0.248], [0.04, 0.252], [0, 0.262], [-0.04, 0.252]], 3)), face(hoop(0, 0.106, 0.064, 0.036, 0.7)), face(hoop(-0.105, 0.18, 0.026, 0.026, 0.45)), face(hoop(0.105, 0.18, 0.026, 0.026, 0.45)), ...[-0.08, -0.04, 0, 0.04, 0.08].map((a) => face(box(a, 0.305, 0.024, 0.026)))], mood.tone(shift(stoneOf, 0.08), 0.04)],
        [[dome(idol, 0, 0.29, 0.045), dome(s * 0.78, 0, 0.3, 0.12), dome(s * 0.62, 0, 0.2, 0.07)], mood.tone(shift(stoneOf, -0.07), 0.05)],
        [[dome(s * 0.76, 0.05, 0.22, 0.078), dome(idol - 0.07, 0, 0.18, 0.05), dome(idol + 0.09, 0, 0.15, 0.035), strip(bend([[idol - 0.09, 0.05], [idol - 0.105, 0.14], [idol - 0.075, 0.22], [idol - 0.1, 0.31]], 5), () => 0.012), ...leaves(d, [[idol - 0.115, 0.1], [idol - 0.08, 0.17], [idol - 0.1, 0.25], [idol - 0.075, 0.3], [idol - 0.1, 0.34]], 0.02)], mood.tone(leaf, 0.05)])),
      sheet(0.48, pile(0,
        [near.map((l) => l.leaf), mood.tone(shift(leaf, -0.03), 0, { high: 0.3 })], [near.flatMap((l) => l.ribs), mood.tone(shift(leaf, 0.08), 0), { thick: 0.003 }],
        [small.map((l) => l.leaf), mood.tone(shift(leaf, 0.09), 0, { high: 0.2 })], [small.flatMap((l) => l.ribs), mood.tone(shift(leaf, 0.2), 0), { thick: 0.003 }],
        [blooms.petals, mood.tone(pick(d, ['#d9574a', '#e08a3c', '#d0679a']))], [blooms.hearts, mood.tone('#f0c95a'), { thick: 0.004 }],
        [[grass(d, 0.025, 0.05, 50)], mood.tone(shift(leaf, -0.07))])),
    ],
    ...light(mood, [0, 0.35, 0], 1.3, '#ffb870'),
    ground: { colour: mood.tone('#a3a478').top, far: mood.tone('#7f8f5f', 0.35).top, drawn: 'stones' },
    rows: {
      back: { z: -0.34, on: () => 0, far: 0.25, tall: 0.2 },
      middle: { z: -0.04, on: () => 0, far: 0.09, tall: 0.3, taken: [[idol - 0.16, idol + 0.16]] },
      front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
      air: { z: -0.4, on: () => 0.82, far: 0.15, tall: 0.22 },
    },
  };
};
const desert: Place['make'] = (making) => {
  const { d, mood } = making;
  const s = sideOf(d);
  const [sand, stoneOf, blue, red] = [pick(d, ['#ecc88c', '#e8ba80']), pick(d, ['#dcae70', '#d3a07a']), '#2c6f86', '#b0432f'];
  const tower = (x: number, k = 1): Ring => [[x - 0.23 * k, 0], [x + 0.23 * k, 0], [x + 0.185 * k, 0.56], [x + 0.205 * k, 0.575], [x + 0.21 * k, 0.6], [x - 0.21 * k, 0.6], [x - 0.205 * k, 0.575], [x - 0.185 * k, 0.56]];
  const far: [number, number, number][] = [[s * 0.06, 0.42, 0.98], [-s * 0.68, 0.3, 0.72], [s * 0.72, 0.22, 0.56]];
  const courses = far.flatMap(([x, w, top]) => line(7, (t) => [0.2 + 0.7 * t, 0]).map(([t]) => box(x - s * w * (1 - t) * 0.33, 0.1 + (top - 0.1) * t, w * (1 - t) * 1.16, 0.006)));
  const lotus = (x: number, h: number): Ring[] => [box(x, 0, 0.15, 0.035), [[x - 0.05, 0.03], [x + 0.05, 0.03], [x + 0.043, h - 0.1], [x - 0.043, h - 0.1]], [[x - 0.043, h - 0.1], [x + 0.043, h - 0.1], [x + 0.06, h - 0.05], [x + 0.095, h - 0.02], [x - 0.095, h - 0.02], [x - 0.06, h - 0.05]], box(x, h - 0.02, 0.13, 0.03)];
  const petals = (x: number, h: number): Ring[] => [-0.05, -0.017, 0.017, 0.05].map((a): Ring => [[x + a * 0.6, h - 0.095], [x + a * 1.05 - 0.012, h - 0.05], [x + a * 1.35, h - 0.026], [x + a * 1.05 + 0.012, h - 0.05]]);
  const needle = (x: number, h: number): Ring => [[x - 0.032, 0], [x + 0.032, 0], [x + 0.022, h], [x, h + 0.05], [x - 0.022, h]];
  const trees = [palm(d, -s * 0.83, 0, 0.7, s * 0.14), palm(d, -s * 0.66, 0, 0.5, -s * 0.03)];
  // Kings in the way they are always drawn there: a crown, a kilt, a staff, and one foot before the other.
  const king = (x: number, k: 1 | -1): Ring[] => [
    [[-0.055, 0.86], [0.05, 0.86], [0.09, 0.99], [0.035, 0.96], [0.0, 1.1], [-0.045, 1.08], [-0.075, 0.95]], circle(0.005, 0.825, 0.058, 16), box(-0.005, 0.73, 0.045, 0.06), [[-0.135, 0.75], [0.135, 0.75], [0.07, 0.5], [-0.07, 0.5]], [[-0.075, 0.53], [0.075, 0.53], [0.17, 0.31], [-0.1, 0.33]],
    bar([-0.04, 0.35], [-0.12, 0.02], 0.066, 0.046), box(-0.085, 0, 0.13, 0.034), bar([0.08, 0.35], [0.13, 0.02], 0.066, 0.046), box(0.17, 0, 0.13, 0.034),
    strip([[0.12, 0.73], [0.22, 0.55], [0.33, 0.68]], () => 0.045), bar([-0.12, 0.73], [-0.15, 0.44], 0.045), bar([0.34, 0.95], [0.34, 0.0], 0.025), circle(0.34, 0.97, 0.034, 10),
  ].map((ring) => (ring as Ring).map(([a, b]) => [x + k * a * 0.37, 0.05 + b * 0.33] as const));
  const sign = (x: number, y: number, n: number): Ring => n % 5 === 0 ? circle(x, y, 0.011, 12) : n % 5 === 1 ? hoop(x, y, 0.014, 0.009, 0.5) : n % 5 === 2 ? strip([[x - 0.014, y - 0.004], [x - 0.007, y + 0.005], [x, y - 0.004], [x + 0.007, y + 0.005], [x + 0.014, y - 0.004]], () => 0.005) : n % 5 === 3 ? [[x - 0.012, y - 0.01], [x + 0.012, y - 0.01], [x, y + 0.012]] : [[x - 0.004, y - 0.012], [x + 0.004, y - 0.012], [x + 0.004, y + 0.002], [x + 0.011, y + 0.002], [x + 0.011, y + 0.009], [x - 0.011, y + 0.009], [x - 0.011, y + 0.002], [x - 0.004, y + 0.002]];
  const signs = [-0.38, 0.38].flatMap((x) => [...line(7, (t) => [x - 0.15 + 0.3 * t, 0.488]), ...line(4, (t) => [x - Math.sign(x) * 0.17 * -1, 0.16 + 0.24 * t])].map(([a, b]) => sign(a, b, Math.floor(d() * 5))));
  // A sphinx lies on each side of the way in, and looks at whoever comes.
  const sphinx = (x: number, k: 1 | -1, size: number) => { const at = (ring: Ring): Ring => ring.map(([a, b]) => [x + k * a * size, b * size + 0.05] as const); return { body: at(bend([[-1, 0], [-1.05, 0.3], [-0.86, 0.56], [-0.3, 0.56], [-0.05, 0.66], [0.0, 1.0], [0.16, 1.22], [0.4, 1.2], [0.52, 1.02], [0.53, 0.86], [0.44, 0.74], [0.42, 0.5], [0.5, 0.26], [1.02, 0.22], [1.04, 0]], 4)), cloth: [at([[0.02, 0.98], [0.17, 1.2], [0.34, 1.21], [0.3, 0.98], [0.24, 0.62], [-0.06, 0.62]]), at(bar([-0.95, 0.06], [-0.4, 0.06], 0.05))], stripes: [0.7, 0.8, 0.9, 1.0, 1.1].map((b) => at(bar([0.0 + (b - 0.7) * 0.18, b], [0.255 + (b - 0.7) * 0.16, b + 0.01], 0.035))), foot: at([[-1.15, 0], [1.15, 0], [1.15, -0.28], [-1.15, -0.28]]) }; };
  const pair = [sphinx(-0.33, 1, 0.12), sphinx(0.33, -1, 0.12)];
  const reeds = [-0.88, -0.82, -0.75, 0.76, 0.83, 0.89].map((x) => [x, between(d, 0.09, 0.17)] as Spot);
  const bloom = posy(d, [[-0.8, 0.09], [0.79, 0.1], [-0.69, 0.06], [0.7, 0.06]], 0.04, 0.026, 7);
  return {
    layers: [
      heaven(making, { clouds: 1, more: pile(0.03, [far.map(([x, w, top]): Ring => [[x - w, 0.1], [x + w, 0.1], [x, top]]), mood.tone('#e0b076', 0.5, { high: 0.8 })], [far.map(([x, w, top]): Ring => [[x + s * w * 0.34, 0.1], [x + s * w, 0.1], [x, top]]), mood.tone('#a8704e', 0.52, { high: 0.8 })], [courses, mood.tone('#c8945e', 0.52), { thick: 0.002 }], [[hills(d, HALF * 0.98, 0.16, 0.28, 1)], mood.tone(sand, 0.5, { high: 0.35 })]) }),
      sheet(-0.46, [
        ...[-0.38, 0.38].map((x, n): Card => ({ shapes: [bar([x, 0.3], [x, 0.84], 0.011), [[x, 0.84], [x + 0.13, 0.81], [x + 0.115, 0.785], [x + 0.13, 0.76], [x, 0.76]] as Ring].map(outline), tone: mood.tone(red, 0.2), lift: n * 0.002, move: { how: 'rock', far: 0.02, takes: 3 + n, about: [x, 0.3] } })),
        ...pile(0.012,
          [[box(0, 0, 0.24, 0.36)], lamp(mood, '#ffb45a', 0.9, '#5a4038'), shine(mood, [0, 0.16], 0.9, 0.55)],
          [[{ ring: box(0, 0, 0.36, 0.44), holes: [[[-0.075, 0.002], [0.075, 0.002], [0.065, 0.33], [-0.065, 0.33]]] }], mood.tone(shift(stoneOf, 0.05), 0.22)],
          [[box(0, 0.42, 0.4, 0.035), circle(0, 0.385, 0.02, 16), ...[-1, 1].map((k) => strip(bend([[k * 0.015, 0.385], [k * 0.07, 0.4], [k * 0.14, 0.385]], 5), (t) => 0.026 - 0.02 * t))], mood.tone(blue, 0.12)],
          [[tower(-0.38), tower(0.38)], mood.tone(stoneOf, 0.2, { high: 0.6 })],
          [[...king(-0.4, 1), ...king(0.4, -1)], mood.tone(shift(stoneOf, -0.2), 0.16), { thick: 0.004 }],
          [[-0.38, 0.38].flatMap((x) => [box(x, 0.45, 0.34, 0.012), box(x, 0.512, 0.332, 0.012), box(x, 0.035, 0.41, 0.012)]).concat(signs), mood.tone(red, 0.18), { thick: 0.003 }],
          [[-0.38, 0.38].flatMap((x) => [box(x, 0.6, 0.43, 0.024), ...line(10, (t) => [x - 0.18 + 0.36 * t, 0]).map(([a]) => box(a, 0.548, 0.018, 0.024))]), mood.tone(blue, 0.14)],
          [[needle(-0.71, 0.62), needle(0.71, 0.62)], mood.tone(shift(stoneOf, 0.05), 0.15, { high: 0.5 })],
          [[-0.71, 0.71].flatMap((x) => [...[0.12, 0.2, 0.28, 0.36, 0.44, 0.52].map((y, n) => sign(x, y, n * 3 + (x > 0 ? 1 : 0))), [[x - 0.022, 0.62], [x + 0.022, 0.62], [x, 0.672]] as Ring]), mood.tone('#c8903a', 0.1), { thick: 0.003 }]),
      ]),
      sheet(-0.33, pile(0, [pair.map((p) => p.body), mood.tone(shift(stoneOf, 0.04), 0.12, { high: 0.25 })], [pair.flatMap((p) => p.cloth), mood.tone(blue, 0.1)], [pair.flatMap((p) => p.stripes), mood.tone('#e0b45a', 0.08), { thick: 0.003 }], [pair.map((p) => p.foot), mood.tone(shift(stoneOf, -0.08), 0.12)], [[hills(d, HALF, 0.012, 0.045, 1.8)], mood.tone(sand, 0.18)])),
      sheet(-0.21, [
        ...pile(0, [[...lotus(s * 0.82, 0.52), ...lotus(s * 0.62, 0.44)], mood.tone(shift(stoneOf, 0.03), 0.08, { high: 0.4 })], [[0.52, 0.44].flatMap((h, n) => { const x = s * (n ? 0.62 : 0.82); return [box(x, h - 0.115, 0.092, 0.013), box(x, 0.075, 0.104, 0.02), box(x, h * 0.5, 0.098, 0.013), ...petals(x, h)]; }), mood.tone(blue, 0.06), { thick: 0.004 }], [[0.52, 0.44].flatMap((h, n) => { const x = s * (n ? 0.62 : 0.82); return [box(x, h - 0.135, 0.094, 0.013), box(x, h * 0.5 - 0.02, 0.098, 0.011), ...[0.13, 0.17, h * 0.5 + 0.05, h * 0.5 + 0.09].map((y, k) => sign(x, y, k + n * 2))]; }), mood.tone(red, 0.06), { thick: 0.004 }]),
        ...palms(mood, trees, '#4f8348', 0.08, 0.026),
      ], 80, -1),
      sheet(0.12, pile(0, [[land(HALF, (x) => 0.012 + 0.075 * max(0, abs(x) - 0.35) ** 1.2 * (1 + 0.3 * sin(x * 9)))], mood.tone(shift(sand, -0.03), 0.06)])),
      sheet(0.48, pile(0,
        [reeds.map(([x, h]) => strip(bend([[x, 0.02], [x + 0.005, h], [x + 0.012 * Math.sign(x), h * 1.75]], 4), () => 0.006)), mood.tone('#6d8a4a')], [reeds.flatMap(([x, h]) => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((a) => bar([x + 0.012 * Math.sign(x), h * 1.75 - 0.005], [x + 0.012 * Math.sign(x) + sin(a) * 0.045, h * 1.75 + cos(a) * 0.045], 0.005, 0.008))), mood.tone('#8fa656'), { thick: 0.004 }],
        [bloom.petals, mood.tone('#e8eef0')], [bloom.hearts, mood.tone('#e0ac3c'), { thick: 0.004 }],
        [[hills(d, HALF, 0.035, 0.09, 1.5)], mood.tone(shift(sand, -0.06))])),
    ],
    ...light(mood, [0, 0.25, -0.1], 1.2),
    ground: { colour: mood.tone(sand).top, far: mood.tone(sand, 0.35).top, drawn: 'sand' },
    rows: {
      back: { z: -0.3, on: () => 0, far: 0.2, tall: 0.2 },
      middle: { z: -0.04, on: () => 0, far: 0.08, tall: 0.3 },
      front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
      air: { z: -0.4, on: () => 0.86, far: 0.15, tall: 0.22 },
    },
  };
};

/** An old ship with two masts, for a map: its hull, what is of wood on it, its sails and its flags. */
function ship(x: number, y: number, k: number) {
  const at = (ring: Ring) => ring.map(([a, b]) => [x + a * k, y + b * abs(k)] as const);
  const sail = (a: number, low: number, high: number, w: number) => at([[a - w * 0.9, high], [a + w * 0.7, high], ...line(8, (t): [number, number] => [a + w * (0.7 + 0.55 * sin(PI * t) ** 0.8), high - (high - low) * t]), [a - w, low], ...line(6, (t): [number, number] => [a - w + w * (0.1 * t + 0.34 * sin(PI * t)), low + (high - low) * t]).slice(1, -1)]);
  return {
    hull: at(bend([[-0.95, 0.34], [-0.62, 0.3], [-0.55, 0.18], [0.4, 0.15], [0.7, 0.28], [1.0, 0.33], [0.72, 0.02], [0.5, -0.16], [-0.55, -0.16], [-0.86, 0.06]], 3)),
    wood: [at(bar([-0.34, 0.14], [-0.34, 1.16], 0.04)), at(bar([0.28, 0.14], [0.28, 1.32], 0.044)), at(bar([0.8, 0.26], [1.25, 0.46], 0.035)), at(strip([[-0.85, 0.14], [-0.4, 0.04], [0.4, 0.02], [0.78, 0.16]], () => 0.04))],
    sails: [sail(-0.36, 0.3, 0.66, 0.24), sail(-0.36, 0.7, 1.0, 0.18), sail(0.26, 0.28, 0.74, 0.28), sail(0.26, 0.78, 1.14, 0.21), at([[0.6, 0.3], [1.16, 0.42], [0.56, 0.86]])],
    flags: [at([[0.28, 1.32], [0.02, 1.27], [0.28, 1.21]]), at([[-0.34, 1.16], [-0.58, 1.11], [-0.34, 1.05]]), at(star(0.36, 0.52, 0.09, 4, 0.4))],
  };
}

const map: Place = {
  when: 'an old map: travels, discoveries, history of lands and peoples',
  inside: true,
  make: ({ d, mood }) => {
    const s = sideOf(d);
    const [parchment, brown, water] = [pick(d, ['#efdcb0', '#ebd4a4', '#eddfbd']), '#7a4f30', pick(d, ['#7fbdb4', '#86b9c9', '#93c0a4'])];
    const [redOf, high] = ['#b0342a', 1.14];
    const torn = line(70, (t, n): [number, number] => [HALF * (2 * t - 1), high + 0.025 * sin(t * 19) * sin(t * 7) - (n % 2) * between(d, 0, 0.014)]);
    const sea = { x0: -0.82, x1: 0.82, y0: 0.24, y1: 1.05 };
    const inside = (ring: Ring): Ring => ring.map(([x, y]) => [max(sea.x0 + 0.01, min(sea.x1 - 0.01, x)), max(sea.y0 + 0.01, min(sea.y1 - 0.01, y))] as const);
    const wide = (ring: Ring, x: number, y: number, k: number): Ring => ring.map(([a, b]) => [x + (a - x) * k, y + (b - y) * k] as const);
    const places: [number, number, number][] = [[-s * 0.44, 0.71, 0.27], [s * 0.54, 0.46, 0.2], [s * 0.12, 0.93, 0.075], [-s * 0.04, 0.36, 0.05]];
    const coasts = places.map(([x, y, r]) => blob(d, x, y, r, 0.62));
    const [lands, foam, shore] = [coasts.map(inside), coasts.map((c, n) => inside(wide(c, places[n][0], places[n][1], 1.24 + 0.012 / places[n][2]))), coasts.map((c, n) => inside(wide(c, places[n][0], places[n][1], 1.08 + 0.01 / places[n][2])))];
    // What a mapmaker draws on the land: mountains with a dark side, woods, towns with a tower.
    const [a, b] = places;
    const spot = (p: [number, number, number], u: number, v: number): Spot => [p[0] + s * u * p[2], p[1] + v * p[2]];
    const mounts = [spot(a, -0.5, 0.12), spot(a, -0.3, 0.24), spot(a, -0.12, 0.1), spot(b, 0.05, 0.16), spot(b, 0.3, 0.02)];
    const woods = [spot(a, 0.2, 0.26), spot(a, 0.36, 0.2), spot(a, 0.5, 0.05), spot(a, 0.28, 0.08), spot(b, -0.4, 0.1), spot(b, -0.24, 0.22)];
    const towns = [spot(a, -0.1, -0.26), spot(a, 0.55, -0.16), spot(b, 0.5, -0.24)];
    const rose: Spot = [s * 0.56, 0.86];
    const route = bend([spot(a, -0.06, -0.2), [-s * 0.2, 0.5], [s * 0.06, 0.62], [s * 0.28, 0.42], spot(b, 0.02, -0.12)], 9);
    const dashes = route.slice(1, -2).flatMap((p, n) => (n % 2 ? [] : [bar(p, route[n + 2], 0.013)]));
    const end = route.at(-1)!;
    const boat = ship(s * 0.12, 0.72, s * 0.085);
    const far = ship(-s * 0.68, 0.36, s * 0.06);
    const big = ship(s * 0.76, 0.05, -s * 0.13);
    const title: Spot = [-s * 0.52, 0.985];
    const peaks = (list: [number, number][]) => list.map(([x, h]) => ({ x, h, y: 0 }));
    const chain = (z: number, list: ReturnType<typeof peaks>, away: number, foot: Outline): Layer => sheet(z, pile(0,
      [list.map(({ x, h, y }): Ring => [[x - h * 0.62, y], [x - h * 0.3, y + h * 0.56], [x - h * 0.22, y + h * 0.58], [x, y + h], [x + h * 0.24, y + h * 0.62], [x + h * 0.3, y + h * 0.52], [x + h * 0.62, y]]), mood.tone('#fff3d6', away, { high: 0.5 })],
      [list.flatMap(({ x, h, y }): Ring[] => [[[x, y + h], [x + h * 0.24, y + h * 0.62], [x + h * 0.3, y + h * 0.52], [x + h * 0.62, y], [x + h * 0.12, y], [x + h * 0.16, y + h * 0.3], [x + h * 0.02, y + h * 0.55]], ...[0.2, 0.36].map((k) => bar([x - h * k, y + h * (0.86 - k * 1.5)], [x - h * (k + 0.12), y + h * 0.08], h * 0.03, 0.001))]), mood.tone('#b5683c', away, { high: 0.5 })],
      [[foot], mood.tone(parchment, away)]));
    // A sea monster: two loops, a head with a comb, and a tail.
    const beast = -s * 0.7;
    const loop = (x: number, r: number, w: number): Ring => [...line(16, (t): [number, number] => [x + r * cos(PI * t), r * 1.25 * sin(PI * t)]), ...line(16, (t): [number, number] => [x - (r - w) * cos(PI * t), (r * 1.25 - w) * sin(PI * t)])];
    const neck = strip(bend([[beast + s * 0.24, 0], [beast + s * 0.235, 0.12], [beast + s * 0.27, 0.215], [beast + s * 0.35, 0.2]], 6), (t) => 0.05 - 0.012 * t + (t > 0.8 ? 0.024 : 0));
    const swim: Partial<Card> = { move: { how: 'bob', far: 0.008, takes: 4 }, part: 'beast' };
    const scales = [...line(6, (t) => [beast + 0.066 * cos(PI * (0.12 + 0.76 * t)), 0.084 * sin(PI * (0.12 + 0.76 * t))]), ...line(4, (t) => [beast - s * 0.16 + 0.041 * cos(PI * (0.15 + 0.7 * t)), 0.052 * sin(PI * (0.15 + 0.7 * t))]), [beast + s * 0.237, 0.06], [beast + s * 0.238, 0.1], [beast + s * 0.25, 0.145]];
    const trees = [[s * 0.76, 0.17], [s * 0.67, 0.13], [s * 0.86, 0.14]];
    return {
      layers: [
        sheet(-0.6, pile(0,
          [[[[-HALF, 0], ...torn, [HALF, 0]]], { ...mood.tone(parchment, 0.05), low: mood.tone('#cfa871', 0.05).top, high: 0.5, glow: 0.12 }],
          [[{ ring: box(0, sea.y0 - 0.035, 1.73, 0.88), holes: [box(0, sea.y0 - 0.02, 1.7, 0.85)] }, ...line(18, (_, n) => [n, n]).slice(0, -1).filter((_, n) => n % 2 === 0).flatMap(([n]) => [box(-0.82 + (1.64 * (n + 0.5)) / 18, sea.y0 - 0.014, 1.64 / 18, 0.013), box(-0.82 + (1.64 * (n + 0.5)) / 18, sea.y1 + 0.001, 1.64 / 18, 0.013)])], mood.tone(brown, 0.1), { thick: 0.003 }],
          [[[[sea.x0, sea.y0], [sea.x1, sea.y0], [sea.x1, sea.y1], [sea.x0, sea.y1]]], mood.tone(water, 0.05), { lift: 0.008 }],
          [line(16, (t) => [t * PI * 2, 0]).slice(1).map(([v]) => { const t = min(((cos(v) > 0 ? sea.x1 : sea.x0) - rose[0]) / (cos(v) || 1e-6), ((sin(v) > 0 ? sea.y1 : sea.y0) - rose[1]) / (sin(v) || 1e-6)); return bar(rose, [rose[0] + cos(v) * t, rose[1] + sin(v) * t], 0.0035); }), mood.tone(blend(water, brown, 0.4), 0.05), { thick: 0.002, lift: 0.0165 }],
          [foam, mood.tone(blend(water, '#ffffff', 0.24), 0.05), { lift: 0.0195, thick: 0.003 }], [shore, mood.tone(blend(water, '#ffffff', 0.55), 0.05), { lift: 0.024, thick: 0.004 }], [lands, mood.tone('#e9bd6c', 0.03, { high: 1 }), { lift: 0.034 }],
          [woods.flatMap(([x, y]) => [leafy(d, x, y + 0.016, 0.044, 0.04, 6), box(x, y - 0.014, 0.007, 0.02)]), mood.tone('#7a9455', 0.03), { lift: 0.0385, thick: 0.003 }],
          [mounts.map(([x, y]): Ring => [[x - 0.042, y - 0.025], [x - 0.012, y + 0.03], [x, y + 0.044], [x + 0.014, y + 0.024], [x + 0.042, y - 0.025]]), mood.tone('#fbeecb', 0.03), { lift: 0.039, thick: 0.004 }],
          [[...mounts.map(([x, y]): Ring => [[x, y + 0.044], [x + 0.014, y + 0.024], [x + 0.042, y - 0.025], [x + 0.006, y - 0.025], [x + 0.01, y + 0.005]]), ...towns.flatMap(([x, y]): Ring[] => [box(x, y - 0.016, 0.04, 0.022), box(x - 0.012, y, 0.012, 0.024), [[x - 0.022, y + 0.022], [x - 0.002, y + 0.022], [x - 0.012, y + 0.042]]])], mood.tone(brown, 0.05), { lift: 0.0425, thick: 0.003 }],
          [[...dashes, bar([end[0] - 0.03, end[1] - 0.03], [end[0] + 0.03, end[1] + 0.03], 0.015), bar([end[0] - 0.03, end[1] + 0.03], [end[0] + 0.03, end[1] - 0.03], 0.015)], mood.tone(redOf), { lift: 0.046, thick: 0.004 }],
          [[boat.hull, ...boat.wood, far.hull, ...far.wood], mood.tone(brown, 0.02), { lift: 0.049, thick: 0.004 }], [[...boat.sails, ...far.sails], mood.tone('#fbf0d6'), { lift: 0.0535, thick: 0.004 }], [[...boat.flags, ...far.flags], mood.tone(redOf), { lift: 0.058, thick: 0.003 }],
          // The name of the lands, on a ribbon.
          [[[[title[0] - 0.25, title[1] - 0.055], [title[0] - 0.14, title[1] - 0.045], [title[0] - 0.14, title[1] + 0.02], [title[0] - 0.25, title[1] + 0.01], [title[0] - 0.225, title[1] - 0.022]], [[title[0] + 0.25, title[1] - 0.055], [title[0] + 0.14, title[1] - 0.045], [title[0] + 0.14, title[1] + 0.02], [title[0] + 0.25, title[1] + 0.01], [title[0] + 0.225, title[1] - 0.022]]], mood.tone(shift(redOf, -0.05), 0.03), { lift: 0.042 }],
          [[strip(line(12, (t) => [title[0] - 0.175 + 0.35 * t, title[1] + 0.012 * sin(PI * t)]), () => 0.07)], mood.tone('#f7e6bf'), { lift: 0.05 }],
          [Array.from({ length: 9 }, (_, n) => { const t = (n + 1) / 10; return n === 4 ? star(title[0], title[1] + 0.012, 0.022, 4, 0.4) : box(title[0] - 0.175 + 0.35 * t, title[1] - 0.012 + 0.012 * sin(PI * t), 0.02, 0.02 + (n % 3) * 0.005); }), mood.tone(brown), { lift: 0.0555, thick: 0.003 }],
          [[circle(...rose, 0.112, 36)], mood.tone(brown, 0.03), { lift: 0.036, part: 'rose' }], [[circle(...rose, 0.103, 36)], mood.tone('#f7e8c6'), { lift: 0.0405, part: 'rose' }],
          [[put(star(0, 0, 0.066, 4, 0.36), ...rose, 1, PI / 4), hoop(...rose, 0.082, 0.082, 0.93)], mood.tone(brown), { lift: 0.0465, part: 'rose', thick: 0.004 }],
          [[star(...rose, 0.096, 4, 0.24)], mood.tone(redOf), { lift: 0.0525, part: 'rose', thick: 0.004 }], [[circle(...rose, 0.013, 12), star(rose[0], rose[1] + 0.128, 0.026, 4, 0.4)], mood.tone('#d9a648'), { lift: 0.057, part: 'rose', thick: 0.004 }])),
        chain(-0.4, peaks([[-0.76, 0.27], [-0.54, 0.35], [-0.34, 0.22], [0.38, 0.2], [0.58, 0.3], [0.8, 0.25]].map(([x, h]) => [s * x, h * between(d, 0.9, 1.1)])), 0.12, hills(d, HALF, 0.02, 0.06, 1.8)),
        chain(-0.22, peaks([[-0.84, 0.19], [0.68, 0.19], [0.84, 0.25]].map(([x, h]) => [s * x, h])), 0.05, land(HALF, () => 0.014)),
        sheet(0.06, [
          ...pile(0, [[loop(beast, 0.085, 0.038), loop(beast - s * 0.16, 0.055, 0.03), neck, circle(beast + s * 0.35, 0.202, 0.03, 16, 0.8), bar([beast + s * 0.36, 0.215], [beast + s * 0.41, 0.2], 0.03, 0.008), strip(bend([[beast + s * 0.255, 0.2], [beast + s * 0.24, 0.24], [beast + s * 0.2, 0.25]], 4), (t) => 0.022 - 0.02 * t)], mood.tone('#3f7a70'), swim],
            [[...scales.map(([x, y]) => circle(x, y, 0.011, 10)), circle(beast + s * 0.345, 0.212, 0.007, 10)], mood.tone('#a9d0b0'), { ...swim, thick: 0.004 }]),
          { shapes: [{ ring: [[min(beast - s * 0.24, beast + s * 0.42), 0], ...line(30, (t): [number, number] => { const [p, q] = [min(beast - s * 0.24, beast + s * 0.42), max(beast - s * 0.24, beast + s * 0.42)]; return [max(-HALF, min(HALF, p + (q - p) * t)), 0.012 + 0.034 * abs(sin(t * PI * 6))]; }), [max(beast - s * 0.24, beast + s * 0.42), 0]].map(([x, y]) => [max(-HALF, min(HALF, x)), y] as const) }], tone: mood.tone(water), lift: 0.03, move: { how: 'drift', far: 0.01, takes: 5 } },
          ...pile(0.004, [trees.map(([x, h]) => bar([x, 0], [x, h * 0.6], 0.012)), mood.tone(brown)], [trees.map(([x, h]) => leafy(d, x, h * 0.75, h * 0.68, h * 0.74, 9)), mood.tone('#6f9450')], [trees.map(([x, h]) => leafy(d, x - h * 0.08, h * 0.86, h * 0.36, h * 0.34, 7)), mood.tone('#8fb066'), { thick: 0.004 }]),
        ]),
        sheet(0.48, pile(0,
          [[big.hull, ...big.wood], mood.tone('#8a5a36'), { part: 'ship', move: { how: 'rock', far: 0.03, takes: 5, about: [s * 0.76, 0.03] } }], [big.sails, mood.tone('#fbf0d6'), { part: 'ship', move: { how: 'rock', far: 0.03, takes: 5, about: [s * 0.76, 0.03] } }], [big.flags, mood.tone(redOf), { part: 'ship', thick: 0.004, move: { how: 'rock', far: 0.03, takes: 5, about: [s * 0.76, 0.03] } }],
          [[-s * 0.82].flatMap((x) => [bar([x, 0], [x, 0.24], 0.01), [[x, 0.24], [x + 0.1, 0.205], [x, 0.17]] as Ring]), mood.tone(redOf)],
          [[land(HALF, (x) => 0.04 + 0.034 * abs(sin(x * 21 + 0.7)) * (0.4 + 0.6 * abs(x)), 130)], mood.tone(shift(water, 0.08))], [[land(HALF, (x) => 0.018 + 0.03 * abs(sin(x * 21)) * (0.4 + 0.6 * abs(x)), 130)], mood.tone(shift(water, -0.07))])),
      ],
      ...light(mood, [0, 0.75, 0.2], 1.1, '#ffdca8'),
      ground: { colour: mood.tone(shift(parchment, 0.02)).top, far: mood.tone('#dcbc84', 0.1).top, second: mood.tone(brown).top, drawn: 'chart' },
      rows: {
        back: { z: -0.3, on: () => 0.01, far: 0.1, tall: 0.2 },
        middle: { z: -0.06, on: () => 0, far: 0.04, tall: 0.3 },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.72, far: 0, tall: 0.22 },
      },
    };
  },
};

const table: Place = {
  when: 'on a kitchen table: cookery, crafts, making things',
  inside: true,
  make: ({ d, mood }) => {
    const s = sideOf(d);
    const [wall, wood, check, pot] = pick(d, [['#b6cbb0', '#8a5a38', '#b8423a', '#c98a3e'], ['#ecd29a', '#7a4e34', '#3f6f8f', '#b8523f'], ['#c0d4d6', '#94643e', '#c2703a', '#4f7a5a'], ['#edc9b0', '#7d5236', '#4f7a5a', '#3f6f8f']]);
    const [white, copper] = ['#f7eeda', '#c98450'];
    const [wx, wy, ww, wh] = [s * 0.46, 0.52, 0.46, 0.46];
    const jar = (x: number, y: number, w: number, h: number): Ring[] => [[[x - w * 0.4, y], [x + w * 0.4, y], [x + w * 0.5, y + h * 0.1], [x + w * 0.5, y + h * 0.7], [x + w * 0.32, y + h * 0.82], [x - w * 0.32, y + h * 0.82], [x - w * 0.5, y + h * 0.7], [x - w * 0.5, y + h * 0.1]], box(x, y + h * 0.86, w * 0.76, h * 0.12), box(x, y + h * 0.97, w * 0.2, h * 0.07)];
    const label = (x: number, y: number, w: number, h: number): Ring => box(x, y + h * 0.26, w * 0.62, h * 0.3);
    const shelf = -s * 0.42;
    const pans: [number, number][] = [[-0.27, 0.084], [-0.075, 0.066], [0.08, 0.05]];
    // The cloth lies over the table and hangs down in front of it, in soft folds.
    const [far, top, hem] = [0.43, 0.31, 0.06];
    const lay = (u: number, v: number): Spot => (v > 0 ? [u * (0.88 - 0.09 * v), top + (far - top) * v] : [u * (0.88 - 0.004 * v), top + v * (top - hem) - (v < -0.94 ? 0.011 * cos(u * 28) : 0)]);
    const patch = (a: number, b: number, c: number, e: number): Ring => [lay(a, c), lay((a + b) / 2, c), lay(b, c), lay(b, e), lay((a + b) / 2, e), lay(a, e)];
    const n = 17;
    const columns = Array.from({ length: n }, (_, k) => [-1 + (2 * k) / n, -1 + (2 * (k + 1)) / n]).filter((_, k) => k % 2 === 1);
    const bands = [[-0.86, -0.62], [-0.38, -0.14], [0.16, 0.5]];
    const folds = [-0.86, -0.5, -0.18, 0.2, 0.52, 0.84].map((u): Ring => [lay(u - 0.003, -0.05), lay(u + 0.003, -0.05), lay(u + 0.02, -0.97), lay(u - 0.014, -0.97)]);
    // On the far ends of the table: a loaf that has been cut, and a bowl of fruit; a jug of flowers behind it.
    const [bx, fx, ty] = [-s * 0.68, s * 0.68, 0.345];
    const flowers = posy(d, [[-0.06, 0.14], [-0.02, 0.19], [0.03, 0.15], [0.07, 0.18]].map(([a, h]) => [fx + s * 0.12 + a * 0.5, h] as Spot), ty + 0.12, 0.03, 6);
    const shade = lamp(mood, '#ffe0a0', 1.2, '#f1e3c4');
    const beam = -s * 0.06;
    const hang: Card['move'] = { how: 'rock', far: 0.02, takes: 5, about: [beam, 1.17] };
    const [cx, cy] = [-s * 0.72, 1.0];
    const drape = (k: number): Ring => [[wx + k * (ww / 2 + 0.075), wy + wh + 0.03], [wx + k * 0.06, wy + wh + 0.03], ...line(10, (t): [number, number] => [wx + k * (0.06 + (ww / 2 - 0.05) * sin((t * PI) / 2) ** 1.3), wy + wh + 0.03 - 0.27 * t]), [wx + k * (ww / 2 + 0.03), wy + 0.19], [wx + k * (ww / 2 - 0.045), wy - 0.05], [wx + k * (ww / 2 + 0.085), wy - 0.05], [wx + k * (ww / 2 + 0.07), wy + 0.19]];
    const pleat = (k: number): Ring[] => [0.32, 0.6, 0.86].map((u) => strip(bend([[wx + k * (0.06 + u * 0.24), wy + wh + 0.01], [wx + k * (ww / 2 - 0.04 + u * 0.07), wy + 0.36], [wx + k * (ww / 2 + 0.03 + u * 0.03), wy + 0.2]], 5), (t) => 0.014 - 0.008 * t));
    // Herbs and garlic dry on the same rail.
    const herbs = ([[0.18, '#6f8f56'], [0.255, '#8a7aa8'], [0.315, '#f0e4cc']] as const).flatMap(([a, colour], k) => {
      const [x, y] = [shelf + a, 0.67];
      const more: Partial<Card> = { part: `herb${k}`, move: { how: 'rock', far: 0.02, takes: 4 + k * 0.6, about: [x, 0.71], after: k } };
      return k === 2
        ? pile(0.056, [[bar([x, 0.71], [x, 0.5], 0.012)], mood.tone('#b99a6a'), more], [[0, 1, 2, 3].map((i) => put([[-0.024, 0], [-0.018, 0.018], [0, 0.04], [0.018, 0.018], [0.024, 0], [0.014, -0.016], [-0.014, -0.016]], x + (i % 2 ? 0.013 : -0.013), y - 0.05 - i * 0.034)), mood.tone(colour), more])
        : pile(0.056, [[bar([x, 0.71], [x, y - 0.02], 0.008), ...[-2, -1, 0, 1, 2].map((b) => bar([x, y - 0.03], [x + b * 0.016, y - 0.15 + abs(b) * 0.012], 0.007))], mood.tone('#5a6f42'), more], [leaves(d, [-2, -1, 0, 1, 2].flatMap((b) => [0.45, 0.72, 1].map((t) => [x + b * 0.017 * t, y - 0.03 - (0.125 - abs(b) * 0.012) * t] as const)), 0.019), mood.tone(colour), { ...more, thick: 0.004 }], [[box(x, y - 0.045, 0.026, 0.014)], mood.tone(check), { ...more, thick: 0.004 }]);
    });
    return {
      layers: [
        sheet(-0.6, [...herbs, ...pile(0,
          [[land(HALF, () => 1.24)], { ...mood.tone(wall, 0.05), low: mood.tone(shift(wall, -0.06), 0.05).top, high: 1 }],
          // Paper on the wall: stripes, with a small flower between them.
          [[...Array.from({ length: 13 }, (_, k) => box(-0.87 + k * 0.145, 0.42, 0.03, 0.8)), ...Array.from({ length: 48 }, (_, k) => star(-0.7975 + (k % 12) * 0.145, 0.52 + Math.floor(k / 12) * 0.19 + ((k % 12) % 2) * 0.095, 0.017, 4, 0.45))], mood.tone(shift(wall, 0.05), 0.05), { thick: 0.002, lift: 0.004 }],
          [[box(wx, wy, ww, wh)], { top: mood.top, low: mood.low, high: 1.0, glow: mood.time === 'night' ? 0.35 : 0.75 }, { lift: 0.012, shine: { at: [wx, wy + wh / 2], wide: 1.2, much: 0.25, colour: mood.low } }],
          [[circle(wx - s * 0.1, wy + 0.33, 0.045, 24)], { top: mood.sun, glow: 1.1 }, { lift: 0.0165 }],
          [[[[wx - ww / 2, wy], [wx + ww / 2, wy], ...line(16, (t): [number, number] => [wx + ww / 2 - ww * t, wy + 0.13 + 0.05 * sin(t * 5 + 1)])]], mood.tone('#6f9a6a', 0.45), { lift: 0.021 }],
          [[[[wx - ww / 2, wy], [wx + ww / 2, wy], ...line(16, (t): [number, number] => [wx + ww / 2 - ww * t, wy + 0.07 + 0.03 * sin(t * 6 + 3)])], ...[-0.15, -0.09, 0.13].map((a) => leafy(d, wx + a, wy + 0.12, 0.075, 0.09, 7))], mood.tone('#4f8054', 0.3), { lift: 0.0255 }],
          [[{ ring: box(wx, wy - 0.03, ww + 0.07, wh + 0.07), holes: [-1, 1].flatMap((a) => [0, 1].map((b) => box(wx + a * ww * 0.25, wy + 0.01 + b * wh * 0.5, ww * 0.46, wh * 0.46))) }, box(wx, wy - 0.05, ww + 0.13, 0.03)], mood.tone('#f6ecd6', 0.02), { lift: 0.032 }],
          [[-0.1, 0.02, 0.13].map((a) => [[wx + a - 0.033, wy + 0.055], [wx + a + 0.033, wy + 0.055], [wx + a + 0.024, wy - 0.018], [wx + a - 0.024, wy - 0.018]] as Ring), mood.tone('#c2703f', 0.02), { lift: 0.043 }],
          [[-0.1, 0.02, 0.13].flatMap((a) => leaves(d, [[wx + a - 0.022, wy + 0.075], [wx + a + 0.022, wy + 0.078], [wx + a, wy + 0.1], [wx + a - 0.012, wy + 0.062], [wx + a + 0.012, wy + 0.063]], 0.024)), mood.tone('#5f8f4a', 0.02), { lift: 0.04 }],
          [[-1, 1].map(drape), mood.tone(check, 0.03, { high: 1 }), { lift: 0.05 }], [[-1, 1].flatMap(pleat), mood.tone(shift(check, -0.07), 0.03), { lift: 0.0545, thick: 0.003 }],
          [[-1, 1].map((k) => bar([wx + k * (ww / 2 + 0.015), wy + 0.19], [wx + k * (ww / 2 + 0.085), wy + 0.195], 0.024)).concat([box(wx, wy + wh + 0.03, ww + 0.22, 0.02), circle(wx - ww / 2 - 0.115, wy + wh + 0.04, 0.018, 14), circle(wx + ww / 2 + 0.115, wy + wh + 0.04, 0.018, 14)]), mood.tone('#d3a13a', 0.02), { lift: 0.059 }],
          // Copper pans on a rail, and jars with labels on their shelf.
          [[box(shelf, 0.82, 0.74, 0.026), box(shelf - 0.3, 0.77, 0.02, 0.05), box(shelf + 0.3, 0.77, 0.02, 0.05), box(shelf, 0.7, 0.66, 0.014)], mood.tone(wood, 0.03), { lift: 0.05 }],
          [[...jar(shelf - 0.1, 0.846, 0.09, 0.14), ...jar(shelf + 0.13, 0.846, 0.105, 0.17)], mood.tone(pot, 0.02), { lift: 0.034 }],
          [[...jar(shelf + 0.012, 0.846, 0.1, 0.11), circle(shelf + 0.25, 0.905, 0.058, 28), circle(shelf + 0.305, 0.892, 0.045, 24)], mood.tone(white, 0.02), { lift: 0.03 }],
          [[label(shelf - 0.1, 0.846, 0.09, 0.14), label(shelf + 0.13, 0.846, 0.105, 0.17), hoop(shelf + 0.305, 0.892, 0.033, 0.033, 0.8)], mood.tone(blend(white, check, 0.12), 0.02), { lift: 0.0385, thick: 0.003 }],
          [pans.flatMap(([x, r]) => [circle(shelf + x, 0.7 - 0.09 - r, r, 26), bar([shelf + x, 0.705], [shelf + x, 0.6], 0.015)]), mood.tone('#8a5236', 0.03), { lift: 0.064, move: { how: 'rock', far: 0.006, takes: 5, about: [shelf, 0.7] } }],
          [pans.map(([x, r]) => circle(shelf + x, 0.7 - 0.09 - r, r * 0.8, 26)), mood.tone(copper, 0.02), { lift: 0.0725, thick: 0.004, move: { how: 'rock', far: 0.006, takes: 5, about: [shelf, 0.7] } }], [pans.map(([x, r]) => hoop(shelf + x, 0.7 - 0.09 - r, r * 0.64, r * 0.64, 0.8, 1.7, 3.0)), mood.tone('#f0bd8c', 0.02), { lift: 0.077, thick: 0.003, move: { how: 'rock', far: 0.006, takes: 5, about: [shelf, 0.7] } }],
          [[circle(cx, cy, 0.082, 36)], mood.tone(wood, 0.02), { lift: 0.03, part: 'clock' }], [[circle(cx, cy, 0.066, 32)], mood.tone(white, 0.02), { lift: 0.0365, part: 'clock' }],
          [[bar([cx, cy], [cx + 0.022, cy + 0.026], 0.009), bar([cx, cy], [cx - 0.012, cy + 0.048], 0.007), ...Array.from({ length: 12 }, (_, k) => circle(cx + 0.055 * cos((k * PI) / 6), cy + 0.055 * sin((k * PI) / 6), 0.0045, 7))], mood.tone('#3a2f38'), { lift: 0.0415, part: 'clock', thick: 0.003 }],
          [[land(HALF, () => 0.4)], mood.tone(shift(wood, 0.12), 0.08), { lift: 0.022 }], [[box(0, 0.4, HALF * 2, 0.025), box(0, 0, HALF * 2, 0.05), ...Array.from({ length: 11 }, (_, k) => box(-0.9 + k * 0.18, 0.05, 0.022, 0.35))], mood.tone(wood, 0.08), { lift: 0.032 }])]),
        sheet(-0.42, pile(0,
          [[bar([beam, 1.17], [beam, 0.98], 0.006), [[beam - 0.03, 0.98], [beam + 0.03, 0.98], [beam + 0.075, 0.955], [beam + 0.13, 0.87], [beam - 0.13, 0.87], [beam - 0.075, 0.955]] as Ring], mood.tone(check, 0.02), { move: hang, part: 'lamp' }], [[dome(beam, 0.868, 0.11, 0.05).map(([x, y]): Spot => [x, 1.736 - y])], shade, { move: hang, part: 'lamp', ...shine(mood, [beam, 0.86], 1.3, 0.5) }], [[box(beam, 0.868, 0.262, 0.014)], mood.tone(shift(check, 0.1), 0.02), { move: hang, part: 'lamp', thick: 0.004 }],
        )),
        sheet(0.42, pile(0,
          [[-0.78, 0.78].flatMap((x): Ring[] => [[[x - 0.04, 0], [x + 0.04, 0], [x + 0.05, 0.28], [x - 0.05, 0.28]], box(x, 0.08, 0.12, 0.03)]), mood.tone(wood)],
          [[[lay(-1, 1), lay(1, 1), lay(1, 0), ...line(60, (t) => [...lay(1 - 2 * t, -1)]), lay(-1, 0)]], mood.tone(white, 0, { high: 0.3 })],
          [[...columns.map(([a, b]): Ring => [lay(a, 1), lay(b, 1), lay(b, 0), lay(b, -0.97), lay(a, -0.97), lay(a, 0)]), ...bands.map(([a, b]): Ring => [lay(-1, a), lay(1, a), lay(1, b), lay(-1, b)])], { ...mood.tone(blend(check, white, 0.52)), high: 0.3 }, { thick: 0.0025, lift: 0.0145 }],
          [columns.flatMap(([a, b]) => bands.map(([c, e]) => patch(a, b, c, e))), mood.tone(check, 0, { high: 0.3 }), { thick: 0.0025, lift: 0.0175 }],
          [folds, mood.tone(blend(shift(check, -0.05), white, 0.12)), { thick: 0.002, lift: 0.0195 }],
          [[[lay(-1, 0.012), lay(1, 0.012), lay(1, -0.03), lay(-1, -0.03)], strip(line(60, (t) => { const p = lay(-1 + 2 * t, -0.96); return [p[0], p[1]]; }), () => 0.012)], mood.tone(blend(white, '#ffffff', 0.4)), { thick: 0.003, lift: 0.0205 }],
          // The jug with flowers.
          [[...flowers.green, ...leaves(d, [[fx + s * 0.1, ty + 0.16], [fx + s * 0.15, ty + 0.17], [fx + s * 0.07, ty + 0.18]], 0.032)], mood.tone('#5f8f4a'), { lift: 0.027 }], [flowers.petals, mood.tone(pick(d, ['#f3d98a', '#e9a0a4', '#f6ead8'])), { lift: 0.032 }], [flowers.hearts, mood.tone('#b86a34'), { lift: 0.0365, thick: 0.003 }],
          [[bend([[fx + s * 0.075, ty + 0.13], [fx + s * 0.085, ty + 0.085], [fx + s * 0.06, ty + 0.035], [fx + s * 0.085, ty], [fx + s * 0.155, ty], [fx + s * 0.18, ty + 0.035], [fx + s * 0.155, ty + 0.085], [fx + s * 0.165, ty + 0.13]], 3)], mood.tone(pot), { lift: 0.039 }],
          // Fruit in its bowl.
          [[[-0.05, 0.075], [0.055, 0.078]].map(([a, b]) => circle(fx - s * 0.02 + a, ty + b, 0.036, 22)), mood.tone('#b8392f'), { lift: 0.041 }], [[circle(fx - s * 0.02, ty + 0.09, 0.037, 22)], mood.tone('#e09a3a'), { lift: 0.0455 }], [[put(bend([[-0.03, 0], [-0.034, 0.03], [-0.012, 0.055], [0, 0.085], [0.012, 0.055], [0.034, 0.03], [0.03, 0]], 3), fx - s * 0.075, ty + 0.055, 1, 0.3), ...leaves(d, [[fx + 0.02, ty + 0.125], [fx - 0.03, ty + 0.12]], 0.018)], mood.tone('#93a94a'), { lift: 0.0385 }],
          [[[...line(14, (t): [number, number] => [fx - s * 0.02 - 0.12 * cos(PI * t), ty + 0.062 - 0.068 * sin(PI * t) ** 0.7]), [fx - s * 0.02 + 0.12, ty + 0.074], [fx - s * 0.02 - 0.12, ty + 0.074]], box(fx - s * 0.02, ty - 0.014, 0.09, 0.016)], mood.tone('#f4ead2'), { lift: 0.05 }], [[box(fx - s * 0.02, ty + 0.044, 0.224, 0.011), ...line(6, (t) => [fx - s * 0.02 - 0.075 + 0.15 * t, ty + 0.028]).map(([a, b]) => circle(a, b, 0.006, 8))], mood.tone(check), { lift: 0.055, thick: 0.003 }],
          // Bread on its board, with a knife.
          [[bend([[bx - 0.15, ty - 0.022], [bx + 0.15, ty - 0.022], [bx + 0.16, ty - 0.006], [bx + 0.15, ty + 0.012], [bx - 0.15, ty + 0.012], [bx - 0.16, ty - 0.006]], 3), bar([bx - s * 0.14, ty - 0.004], [bx - s * 0.2, ty - 0.004], 0.02)], mood.tone(shift(wood, 0.14)), { lift: 0.029 }],
          [[bend([[bx - 0.11, ty + 0.006], [bx - 0.128, ty + 0.05], [bx - 0.085, ty + 0.1], [bx, ty + 0.112], [bx + 0.085, ty + 0.1], [bx + 0.128, ty + 0.05], [bx + 0.11, ty + 0.006]], 4)], mood.tone('#b9743a'), { lift: 0.0355 }], [[-0.062, -0.012, 0.038].map((a) => put([[-0.008, -0.034], [0.01, -0.03], [0.012, 0.03], [-0.004, 0.034]], bx + a, ty + 0.072, 1, -0.5)), mood.tone('#eac48a'), { lift: 0.0405, thick: 0.003 }],
          [[put(bend([[-0.034, -0.03], [-0.038, 0.012], [-0.044, 0.034], [0, 0.056], [0.044, 0.034], [0.038, 0.012], [0.034, -0.03]], 3), bx + s * 0.115, ty + 0.03, 1, -s * 0.24)], mood.tone('#b9743a'), { lift: 0.0445 }], [[put(bend([[-0.026, -0.023], [-0.03, 0.012], [-0.034, 0.028], [0, 0.044], [0.034, 0.028], [0.03, 0.012], [0.026, -0.023]], 3), bx + s * 0.115, ty + 0.03, 1, -s * 0.24)], mood.tone('#f6e3b8'), { lift: 0.049, thick: 0.003 }])),
      ],
      ...light(mood, [0, 0.85, 0.3], 1.5),
      ground: { colour: mood.tone('#b98a5a').top, far: mood.tone('#9a6e48', 0.1).top, drawn: 'boards' },
      rows: {
        // Behind the table, for whoever is at work there.
        middle: { z: 0.2, on: () => 0.16, far: 0.03, tall: 0.5 },
        front: { z: 0.5, on: () => 0.335, far: 0, tall: 0.5, taken: [[-0.95, -0.46], [0.46, 0.95]] },
        air: { z: -0.2, on: () => 0.72, far: 0, tall: 0.24 },
      },
    };
  },
};

/** From light to dark, and last one of another kind that calls out. */
const IDEAS = [['#f8ead0', '#f0bf62', '#e0803f', '#ab3f42', '#54283e', '#3f8f94'], ['#f3f1dc', '#a9d6c6', '#52a59f', '#2a6c80', '#1f3f5e', '#ee8a4a'], ['#fae6d8', '#f2b395', '#d86a84', '#80468c', '#3b3170', '#f0b84a'], ['#faf0d2', '#f5c958', '#7fb27a', '#2f7e7c', '#264a62', '#d9574a']];
const idea: Place = {
  when: 'no place at all: ideas, science, how-to, the mind; calm shapes round what the book is about',
  inside: true,
  make: ({ d, mood: outside }) => {
    // Ideas have no hour: the evening only makes them a little warmer or cooler.
    const mood = tinted({ ...outside, much: outside.much * 0.4 });
    const c = pick(d, IDEAS);
    const kind = Math.floor(d() * 3);
    const s = sideOf(d);
    const high = 1.24;
    // How far a ray can go before it leaves the sheet.
    const reach = (a: number, y: number) => { let r = 0.05; while (r < 1.5 && abs(r * cos(a)) < HALF - 0.02 && y + r * sin(a) < rim(r * cos(a), high) - 0.02 && y + r * sin(a) > 0) r += 0.01; return r; };
    const ray = (a: number, b: number, y: number): Ring => [[0, y], ...line(5, (t): [number, number] => { const v = a + (b - a) * t; const r = reach(v, y); return [r * cos(v), y + r * sin(v)]; })];
    const back = (colour: string, glow = 0.2): Card => backdrop({ top: mood.tone(colour).top, low: mood.tone(shift(colour, 0.05)).top, glow }, high);
    // Every arch has an edge of its own: scallops, dots, small rays or a cord.
    const arcAt = (r: number, squash: number, t: number): Spot => [r * cos(PI * t), max(0, r * squash * sin(PI * t))];
    const along = (count: number, r: number, squash: number) => Array.from({ length: count }, (_, n) => arcAt(r, squash, (n + 0.5) / count));
    const edgeOf = (style: number, r: number, squash: number): Ring[] => {
      const count = Math.round(r * 34);
      if (style === 0) return [strip(line(60, (t) => [...arcAt(r - 0.036, squash, t)] as [number, number]), () => 0.009), ...along(Math.round(count * 0.8), r - 0.068, squash).filter(([, y]) => y > 0.012).map((p) => circle(...p, 0.0115, 12))];
      if (style === 1) return along(count, r - 0.05, squash).filter(([, y]) => y > 0.02).map(([x, y]) => { const a = Math.atan2(y / squash, x); return put([[-0.024, 0], [0, 0.0085], [0.024, 0], [0, -0.0085]], x, y, 1, a); });
      if (style === 2) return [strip(line(60, (t) => [...arcAt(r - 0.03, squash, t)] as [number, number]), () => 0.007), strip(line(60, (t) => [...arcAt(r - 0.075, squash, t)] as [number, number]), () => 0.007), ...along(Math.round(count * 0.62), r - 0.0525, squash).filter(([, y]) => y > 0.02).map(([x, y]) => star(x, y, 0.0185, 4, 0.42))];
      return along(Math.round(count * 0.6), r - 0.058, squash).filter(([, y]) => y > 0.035).map(([x, y]) => { const a = Math.atan2(y / squash, x) - PI / 2; return put(hoop(0, -0.02, 0.026, 0.036, 0.7, 0, PI), x, y, 1, a); });
    };
    const scallops = (r: number, squash: number): Ring => { const count = Math.round(r * 24); return line(count * 6, (t): [number, number] => { const [x, y] = arcAt(r - 0.018 + 0.026 * abs(sin(t * count * PI)) ** 0.7, squash, t); return [x, y]; }); };
    const step = (z: number, r: number, colour: string, style: number, ink: string, squash = 1): Layer => sheet(z, [
      { shapes: [{ ring: style === 1 || style === 3 ? scallops(r, squash) : line(60, (t) => [...arcAt(r, squash, t)] as [number, number]) }], tone: { top: mood.tone(colour).top, low: mood.tone(shift(colour, -0.05)).top, high: r * 0.8 } },
      { shapes: edgeOf(style, r, squash).map(outline), tone: mood.tone(ink), lift: 0.004, thick: 0.004 },
    ], 80);
    // Things that hang in the air: a small planet, a ring, a star, a seed with leaves.
    const floats = (colour: string, second: string) => sheet(-0.24, ([[-0.7, 0.84, 0], [0.71, 0.72, 1], [-0.8, 0.58, 2], [0.58, 0.97, 3], [-0.56, 1.0, 2], [0.83, 0.52, 3]] as const).flatMap(([a, y, what], n): Card[] => {
      const x = s * a;
      const more: Partial<Card> = { part: `float${n}`, move: { how: 'bob', far: 0.018, takes: 6 + n * 1.3, after: n * 2 } };
      if (what === 0) return pile(0, [[hoop(x, y, 0.105, 0.03, 0.74, 0, PI, 0.35)], mood.tone(second), more], [[circle(x, y, 0.058, 30)], mood.tone(colour), more], [[put(box(0, 0.012, 0.106, 0.012), x, y, 1, 0.35), put(box(0, -0.028, 0.094, 0.01), x, y, 1, 0.35)], mood.tone(shift(colour, 0.12)), { ...more, thick: 0.003 }], [[hoop(x, y, 0.105, 0.03, 0.74, PI, 2 * PI, 0.35)], mood.tone(second), more]);
      if (what === 1) return pile(0, [[hoop(x, y, 0.07, 0.07, 0.74)], mood.tone(colour), more], [[circle(x, y, 0.024, 20), ...Array.from({ length: 8 }, (_, k) => circle(x + 0.0615 * cos((k * PI) / 4), y + 0.0615 * sin((k * PI) / 4), 0.0055, 8))], mood.tone(second), { ...more, thick: 0.004 }]);
      return pile(0, [[star(x, y, what === 2 ? 0.046 : 0.032, what === 2 ? 8 : 4, what === 2 ? 0.55 : 0.34)], mood.tone(what === 2 ? second : colour), more], [[circle(x, y, what === 2 ? 0.016 : 0.007, 14)], mood.tone(what === 2 ? colour : second), { ...more, thick: 0.004 }]);
    }), 80, -1);
    const rays = 11;
    const waves = [c[1], c[2], c[3]];
    const wave = (n: number, off = 0) => (x: number) => 0.34 - n * 0.1 - off + (0.1 - n * 0.015) * sin(s * x * (2.6 + n * 0.5) + n * 2.1);
    const sun: Spot = [0, 0.66];
    const layers = [
      [
        sheet(-0.6, [back(c[1]), ...pile(0.012, [Array.from({ length: rays }, (_, n) => ray((PI * (n + 0.08)) / rays, (PI * (n + 0.58)) / rays, 0.3)), mood.tone(c[0]), { thick: 0.004 }], [Array.from({ length: rays }, (_, n) => { const v = (PI * (n + 0.33)) / rays; const r = reach(v, 0.3) - 0.1; return star(r * cos(v), 0.3 + r * sin(v), 0.026, 4, 0.36); }), mood.tone(c[2]), { thick: 0.004 }])], 80),
        step(-0.5, 0.8, c[2], 0, c[1], 1.02), step(-0.4, 0.63, c[1], 3, c[0], 1.04), step(-0.3, 0.46, c[0], 1, c[2], 1.06),
      ],
      [
        sheet(-0.6, [back(c[4]), ...pile(0.012, [Array.from({ length: 34 }, (_, n) => { const v = (PI * ((n * 0.618) % 1)); const r = between(d, 0.94, 1.12); return star(max(-0.86, min(0.86, r * cos(v))), min(0.1 + r * 1.02 * sin(v), rim(max(-0.86, min(0.86, r * cos(v))), high) - 0.05), between(d, 0.01, 0.022), 4, 0.36); }), mood.tone(c[1]), { thick: 0.004 }])], 80),
        step(-0.55, 0.88, c[3], 2, c[1], 1.13), step(-0.47, 0.75, c[2], 0, c[0], 1.1), step(-0.39, 0.61, c[1], 3, c[2], 1.08), step(-0.31, 0.47, c[0], 1, c[3], 1.05),
      ],
      [
        sheet(-0.6, [back(c[0]), ...pile(0.01,
          [[hoop(...sun, 0.535, 0.535, 0.978), hoop(...sun, 0.435, 0.435, 0.974), ...Array.from({ length: 36 }, (_, n) => { const v = (n * PI) / 18; const [a, b] = n % 3 ? [0.462, 0.482] : [0.455, 0.505]; return bar([a * cos(v), sun[1] + a * sin(v)], [b * cos(v), sun[1] + b * sin(v)], 0.007); })], mood.tone(c[2]), { thick: 0.003 }],
          [Array.from({ length: 24 }, (_, n) => { const v = ((n + 0.5) * PI) / 12; return put([[-0.022, 0], [0.022, 0], [0, n % 2 ? 0.045 : 0.068]], 0.338 * cos(v), sun[1] + 0.338 * sin(v), 1, v - PI / 2); }), mood.tone(c[2]), { thick: 0.004 }],
          [[circle(...sun, 0.335, 54)], { top: mood.tone(c[5]).top, low: mood.tone(c[1]).top, high: 1, glow: 0.3 }], [[hoop(...sun, 0.3, 0.3, 0.965), ...Array.from({ length: 24 }, (_, n) => circle(0.265 * cos((n * PI) / 12), sun[1] + 0.265 * sin((n * PI) / 12), 0.0095, 10))], mood.tone(c[0]), { thick: 0.003 }],
          [[[2.35, 0.535, 0.034], [0.15, 0.435, 0.024], [0.9, 0.535, 0.022]].map(([v, r, size]) => circle(s * r * cos(v), sun[1] + r * sin(v), size, 22)), mood.tone(c[3])])], 80),
        ...waves.map((colour, n) => sheet(-0.48 + n * 0.11, [{ shapes: [land(HALF, wave(n))], tone: mood.tone(colour, 0, { high: 0.4 }), move: { how: 'drift' as const, far: 0.01, takes: 12 + n * 3, after: n * 4 } }, { shapes: [strip(line(60, (t) => { const x = HALF * (2 * t - 1); return [x, max(0.006, wave(n, 0.028)(x))]; }), () => 0.007), ...Array.from({ length: 24 }, (_, k) => -0.88 + k * 0.0765).map((x) => [x, wave(n, 0.055)(x)] as Spot).filter(([, y]) => y > 0.02).map(([x, y]) => (n === 1 ? star(x, y, 0.017, 4, 0.4) : circle(x, y, 0.009, 10)))].map(outline), tone: mood.tone(n === 1 ? c[1] : c[n === 0 ? 0 : 2]), lift: 0.004, thick: 0.004, move: { how: 'drift' as const, far: 0.01, takes: 12 + n * 3, after: n * 4 } }], 80)),
      ],
    ][kind];
    const [ground, edge] = [[c[2], c[3]], [c[2], c[4]], [c[3], c[4]]][kind];
    const floor = blend(ground, c[1], 0.35);
    // The arches go on over the pages, as rings in the floor.
    const rings = [0.98, 0.86, 0.66, 0.54, 0.34, 0.22].map((r, n) => ({ colour: mood.tone(n % 2 ? floor : blend(floor, c[n === 2 ? 0 : 1], 0.42)).top, shapes: [{ ring: circle(0, -0.02, r, 60, 0.72) }] }));
    const lip = (x: number) => 0.035 + 0.07 * (x / HALF) ** 2;
    return {
      layers: [...layers, floats(kind === 1 ? c[5] : c[3], kind === 1 ? c[0] : c[5]), sheet(0.48, [{ shapes: [land(HALF, lip)], tone: mood.tone(edge) }, { shapes: [strip(line(40, (t) => [HALF * (2 * t - 1), lip(HALF * (2 * t - 1)) - 0.008]), () => 0.009), ...Array.from({ length: 23 }, (_, n) => -0.88 + n * 0.08).map((x) => star(x, lip(x) * 0.48, 0.014 + 0.008 * abs(x), 4, 0.4))].map(outline), tone: mood.tone(c[1]), lift: 0.005, thick: 0.004 }])],
      ground: { colour: mood.tone(floor).top, far: mood.tone(ground).top, flat: rings },
      rows: { middle: { z: -0.12, on: () => 0, far: 0.03, tall: 0.44 }, front: { z: 0.16, on: () => 0, far: 0, tall: 0.55 }, air: { z: -0.2, on: () => 0.68, far: 0, tall: 0.26 } },
      light: { dark: min(0.45, mood.dark), key: blend(mood.light.key, '#ffeed8', 0.7), much: 3, sky: blend(mood.light.sky, '#f4ecf4', 0.6), floor: blend(mood.light.floor, '#a89a90', 0.6), soft: 1.65 },
    };
  },
};

/** A street of houses seen from above the eaves: walls in two colours, roofs, chimneys and windows. */
function houses(d: Dice, low: number, high: number, wide: number, keep: (x: number) => boolean = () => true) {
  const out = { walls: [[], []] as Ring[][], roofs: [] as Ring[], tops: [] as Ring[], lit: [] as Ring[], dark: [] as Ring[], smoke: [] as Spot[] };
  for (let x = -HALF, n = 0; x < HALF - 0.02; n++) {
    const w = min(between(d, 0.75, 1.25) * wide, HALF - x);
    const [m, h, k] = [x + w / 2, between(d, low, high), Math.floor(d() * 4)];
    x += w;
    if (!keep(m)) continue;
    const r = w * between(d, 0.45, 0.62);
    out.walls[n % 2].push(k === 1 ? [[m - w / 2, 0], [m + w / 2, 0], [m + w / 2, h], [m + w * 0.34, h], [m + w * 0.34, h + r * 0.34], [m + w * 0.18, h + r * 0.34], [m + w * 0.18, h + r * 0.68], [m + w * 0.07, h + r * 0.68], [m + w * 0.07, h + r], [m - w * 0.07, h + r], [m - w * 0.07, h + r * 0.68], [m - w * 0.18, h + r * 0.68], [m - w * 0.18, h + r * 0.34], [m - w * 0.34, h + r * 0.34], [m - w * 0.34, h], [m - w / 2, h]] : box(m, 0, w, h + 0.01));
    if (k === 0) out.roofs.push([[m - w * 0.55, h - 0.01], [m + w * 0.55, h - 0.01], [m, h + r]]);
    if (k === 2) out.roofs.push([[m - w * 0.54, h - 0.01], [m + w * 0.54, h - 0.01], [m + w * 0.4, h + r * 0.75], [m - w * 0.4, h + r * 0.75]]);
    if (k === 3) out.roofs.push([[m - w * 0.54, h - 0.01], [m + w * 0.54, h - 0.01], [m + w * 0.5, h + r * 0.3], [m + w * 0.2, h + r * 0.9], [m - w * 0.2, h + r * 0.9], [m - w * 0.5, h + r * 0.3]]);
    if (d() < 0.75) { const [c, t] = [m + w * (d() < 0.5 ? 0.27 : -0.27), h + r * 0.95]; out.tops.push([[c - 0.016, h], [c + 0.016, h], [c + 0.016, t], [c - 0.016, t]], box(c, t, 0.044, 0.012), box(c - 0.008, t, 0.01, 0.026), box(c + 0.008, t, 0.01, 0.026)); out.smoke.push([c, t + 0.02]); }
    const cols = max(1, Math.round(w / 0.085));
    for (let row = 0; row * 0.085 < h - 0.06; row++) for (let c = 0; c < cols; c++) (d() < 0.42 ? out.lit : out.dark).push(box(m + ((c + 0.5) / cols - 0.5) * w * 0.86, h - 0.07 - row * 0.085, 0.028, 0.045));
    if (k) out.lit.push(k === 1 ? circle(m, h + r * 0.4, 0.017, 14) : arch(m, h + r * 0.2, 0.03, 0.045, 6));
  }
  return out;
}

const rooftops: Place = {
  when: 'on the roofs, over a town at night',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [one, two, tiles] = pick(d, [['#d9a878', '#ecd3a4', '#a2503c'], ['#d8b48c', '#e9dcc0', '#4a6a80'], ['#e2b98a', '#c98a72', '#6a5272']]);
    const street = (z: number, low: number, high: number, wide: number, far: number, n: number, keep?: (x: number) => boolean) => {
      const all = houses(d, low, high, wide, keep);
      // Only from a chimney well inside the page: smoke may not blow over its edge.
      const near = all.smoke.filter(([x]) => abs(x) < 0.7);
      const first = near[Math.floor(near.length / 2)];
      return sheet(z, pile(0,
        ...(first && n ? [[[smoke(d, first[0], first[1], 0.22, 0.12, s * 0.5)], mood.tone('#cfc8c4', far + 0.1), { thick: 0.004, move: { how: 'drift' as const, far: 0.008, takes: 7 + n } }] as [Shapes, Tone, Partial<Card>]] : []),
        [all.tops, mood.tone(shift(tiles, -0.06), far)], [all.walls[0], mood.tone(one, far, { high: high })], [all.walls[1], mood.tone(two, far, { high: high })], [all.roofs, mood.tone(tiles, far, { high: high + 0.2 })],
        [all.dark, mood.tone('#4a5060', far)], [all.lit, lamp(mood, '#ffcf78', 1.25, '#5a606c'), shine(mood, [s * 0.3, low], 1.1, 0.22)]));
    };
    const [tower, spire0] = [s * 0.5, -s * 0.4];
    // Roofs from a to b, up to their ridge, with rows of round tiles: every row lies over the one below it.
    const roofs = (all: readonly (readonly [number, number, number])[], rows: number, far: number, lift: number): [Shapes, Tone, Partial<Card>][] => {
      const slates = (row: number) => all.flatMap(([a, b, high]) => {
        const count = Math.round((b - a) / 0.105);
        const [w, off, step] = [(b - a) / count, (row % 2) / 2, (high - 0.03) / rows];
        return Array.from({ length: count + (row % 2) }, (_, k): Ring => {
          const [from, to] = [max(a, a + (k - off) * w), min(b, a + (k + 1 - off) * w)];
          return arch(0, 0, to - from - 0.006, step * 1.35, 8).map(([p, q]) => [(from + to) / 2 + p, max(0.002, high - 0.02 - row * step - q)] as const);
        });
      });
      return [
        [all.map(([a, b, high]) => box((a + b) / 2, 0, b - a, high)), mood.tone(shift(tiles, -0.06), far), { lift }],
        ...Array.from({ length: rows }, (_, n): [Shapes, Tone, Partial<Card>] => [slates(rows - 1 - n), mood.tone(shift(tiles, 0.03 + 0.045 * ((rows - 1 - n) % 2)), far, { high: 0.16 }), { lift: lift + 0.004 * (n + 1), thick: 0.004 }]),
        [all.flatMap(([a, b, high]) => line(Math.round((b - a) / 0.15) - 1, (t) => [a + 0.07 + (b - a - 0.14) * t, 0]).map(([x]) => dome(x, high - 0.012, 0.15, 0.03, 0.5))), mood.tone(shift(tiles, 0.09), far), { lift: lift + 0.004 * (rows + 2) }],
      ];
    };
    const vane: Spot = [s * 0.78, 0.4];
    // The washing hangs over the street: shirts, trousers, sheets and socks.
    const rope = string([-0.62, 0.56], [0.62, 0.53], 0.055, 40);
    const hook = (n: number) => rope[n];
    const wash = ([[4, 0], [9, 1], [13, 2], [17, 3], [22, 0], [27, 2], [31, 1], [36, 3]] as const).map(([n, what]) => { const [a, b] = hook(n); const k = 1.15; const at = (ring: Ring) => ring.map(([p, q]) => [a + p * k, b + q * k] as const); return { what, ring: at(what === 0 ? [[-0.024, 0.004], [-0.012, -0.006], [0.012, -0.006], [0.024, 0.004], [0.052, -0.028], [0.038, -0.046], [0.026, -0.034], [0.028, -0.094], [-0.028, -0.094], [-0.026, -0.034], [-0.038, -0.046], [-0.052, -0.028]] : what === 1 ? [[-0.03, 0.004], [0.03, 0.004], [0.034, -0.1], [0.008, -0.1], [0, -0.034], [-0.008, -0.1], [-0.034, -0.1]] : what === 2 ? [[-0.052, 0.004], [0.052, 0.002], [0.054, -0.088], [0.02, -0.096], [-0.02, -0.086], [-0.054, -0.094]] : [[-0.026, 0.004], [-0.006, 0.004], [-0.006, -0.04], [0.014, -0.05], [0.012, -0.062], [-0.022, -0.06]]), pegs: what === 3 ? [a - 0.018] : [a - 0.026, a + 0.026], y: b }; });
    // A cat on the ridge, and doves on the chimney.
    const cat = s * 0.665;
    const at = (ring: readonly Spot[]): Ring => ring.map(([a, b]) => [cat + s * a, 0.195 + b] as const);
    const dove = (x: number, y: number, k: number): Ring => ([[-1, 0.2], [-0.4, 0.4], [0.1, 0.72], [0.34, 1.0], [0.6, 1.0], [0.72, 0.84], [0.95, 0.78], [0.68, 0.7], [0.62, 0.4], [0.3, 0.08], [-0.1, 0]] as Spot[]).map(([a, b]) => [x + a * 0.04 * k, y + b * 0.04] as const);
    // Two lower roofs on the way there, each with a window under its own little roof.
    const lofts = [-s * 0.72, s * 0.7];
    return {
      layers: [
        heaven(making, { clouds: 0, more: [...cloudsAt(making, [[s * 0.02, 1.08, 0.36], [-s * 0.68, 1.0, 0.3], [s * 0.7, 0.92, 0.26], [-s * 0.1, 0.86, 0.3]].slice(0, mood.weather === 'clear' ? 2 : 4) as [number, number, number][], 0.075), ...pile(0.035, [[
          [...line(14, (t): [number, number] => [tower + 0.13 * cos(PI * t), 0.52 + 0.15 * sin(PI * t)]), [tower - 0.13, 0.2], [tower + 0.13, 0.2]], box(tower, 0.66, 0.03, 0.06), bar([tower, 0.7], [tower, 0.8], 0.008), box(tower, 0.505, 0.29, 0.018),
          box(spire0, 0.2, 0.1, 0.34), [[spire0 - 0.06, 0.54], [spire0 + 0.06, 0.54], [spire0, 0.88]], bar([spire0, 0.86], [spire0, 0.93], 0.006),
        ], mood.tone('#66708a', 0.62, { high: 0.8 })], [[land(HALF * 0.98, (x) => 0.3 + 0.05 * Math.round(sin(x * 17 + s) * 1.4) + 0.03 * Math.round(sin(x * 41)), 120)], mood.tone('#5a6480', 0.55, { high: 0.5 })])] }),
        street(-0.47, 0.24, 0.38, 0.2, 0.5, 1),
        street(-0.3, 0.12, 0.2, 0.26, 0.2, 0),
        sheet(-0.2, pile(0, [[strip(rope, () => 0.0045), bar([-0.62, 0], [-0.62, 0.6], 0.014), bar([0.62, 0], [0.62, 0.6], 0.014), bar([-0.67, 0.55], [-0.57, 0.55], 0.01), bar([0.67, 0.52], [0.57, 0.52], 0.01)], mood.tone('#5a4438', 0.12), { thick: 0.004 }],
          ...([['#f7eeda', 0], ['#5f86a8', 1], ['#f0dcae', 2], ['#c4573a', 3]] as const).map(([colour, what]): [Shapes, Tone, Partial<Card>] => [wash.filter((w) => w.what === what).map((w) => w.ring), mood.tone(colour, 0.08), { move: { how: 'drift', far: 0.006, takes: 3.4 + what * 0.7, after: what } }]), [wash.flatMap((w) => w.pegs.map((a) => box(a, w.y - 0.008, 0.007, 0.02))), mood.tone('#a8784c', 0.05), { thick: 0.004 }])),
        street(-0.04, 0.16, 0.24, 0.27, 0.04, 2, (x) => abs(x) > 0.5),
        sheet(0.17, pile(0,
          ...roofs([[lofts[0] - 0.21, lofts[0] + 0.21, 0.13], [lofts[1] - 0.23, lofts[1] + 0.23, 0.11]], 2, 0.02, 0),
          [lofts.map((x) => box(x, 0.05, 0.09, 0.085)), mood.tone(two, 0.02), { lift: 0.026 }], [lofts.map((x): Ring => [[x - 0.068, 0.128], [x + 0.068, 0.128], [x, 0.185]]), mood.tone(shift(tiles, -0.06), 0.02), { lift: 0.034 }],
          [lofts.map((x) => box(x, 0.064, 0.048, 0.055)), lamp(mood, '#ffcf78', 1.3, '#5a606c'), { lift: 0.038, ...shine(mood, [lofts[1], 0.09], 0.5, 0.35) }])),
        sheet(0.47, [
          ...pile(0,
            [[box(-s * 0.76, 0.05, 0.13, 0.29), box(-s * 0.76, 0.335, 0.16, 0.022), box(-s * 0.795, 0.35, 0.034, 0.055), box(-s * 0.725, 0.35, 0.034, 0.055)], mood.tone(shift(one, -0.05))], [[[0, 0.3], [0.045, 0.265], [-0.035, 0.245], [0.02, 0.22]].map(([a, b]) => box(-s * 0.76 + a, b, 0.036, 0.013)), mood.tone(shift(one, 0.05)), { thick: 0.004 }],
            [[dove(-s * 0.705, 0.404, -s), dove(-s * 0.8, 0.404, s)], mood.tone('#dfe2e6'), { part: 'doves', move: { how: 'bob', far: 0.003, takes: 2.4 } }],
            [[at(bend([[-0.045, 0], [-0.05, 0.04], [-0.028, 0.075], [0.0, 0.095], [0.0, 0.118], [0.008, 0.142], [0.02, 0.128], [0.034, 0.128], [0.046, 0.142], [0.054, 0.115], [0.048, 0.098], [0.036, 0.09], [0.036, 0.04], [0.042, 0]], 2)), at(strip(bend([[-0.04, 0.012], [-0.085, 0.004], [-0.1, -0.04], [-0.075, -0.062]], 5), (t) => 0.015 - 0.005 * t))], mood.tone('#3a3038'), { part: 'cat', lift: 0.05 }],
            ...roofs([[-HALF, HALF, 0.2]], 4, 0, 0.012)),
          { shapes: [bar([vane[0], 0.14], [vane[0], vane[1] + 0.05], 0.009), bar([vane[0] - 0.09, vane[1]], [vane[0] + 0.07, vane[1]], 0.008), [[vane[0] + 0.12, vane[1]], [vane[0] + 0.065, vane[1] + 0.026], [vane[0] + 0.065, vane[1] - 0.026]] as Ring, [[vane[0] - 0.045, vane[1] + 0.045], [vane[0] - 0.09, vane[1] + 0.11], [vane[0] - 0.05, vane[1] + 0.085], [vane[0], vane[1] + 0.08], [vane[0] + 0.02, vane[1] + 0.125], [vane[0] + 0.055, vane[1] + 0.105], [vane[0] + 0.03, vane[1] + 0.09], [vane[0] + 0.025, vane[1] + 0.045]] as Ring].map(outline), tone: mood.tone('#2f2a34'), lift: 0.006, move: { how: 'rock', far: 0.03, takes: 3.4, about: [vane[0], 0.14] } },
        ]),
      ],
      ground: { colour: mood.tone(blend(tiles, '#4a4a5e', 0.6)).top, far: mood.tone('#6d6a7a', 0.4).top, drawn: 'stones' },
      rows: {
        back: { z: -0.4, on: () => 0.2, far: 0.3, tall: 0.2 },
        middle: { z: -0.14, on: () => 0.04, far: 0.1, tall: 0.3 },
        front: { z: 0.5, on: () => 0.185, far: 0, tall: 0.34, taken: [[-s * 0.76 - 0.12, -s * 0.76 + 0.1], [s * 0.78 - 0.3, s * 0.78 + 0.12]] },
        air: { z: -0.4, on: () => 0.82, far: 0.15, tall: 0.22 },
      },
    };
  },
};

/** A cogwheel with windows between its spokes. */
function cog(x: number, y: number, r: number, teeth: number, spokes: number): Outline {
  const deep = min(0.045, r * 0.17);
  const at = (a: number, k: number): Spot => [x + k * cos(a), y + k * sin(a)];
  const ring = Array.from({ length: teeth }, (_, n) => { const a = (n / teeth) * PI * 2; const w = (PI * 2) / teeth; return [at(a, r - deep), at(a + w * 0.18, r - deep), at(a + w * 0.3, r), at(a + w * 0.7, r), at(a + w * 0.82, r - deep)]; }).flat();
  const [low, high] = [r * 0.3, (r - deep) * 0.8];
  const window = (n: number): Ring => { const [a, b] = [((n + 0.14) / spokes) * PI * 2, ((n + 0.86) / spokes) * PI * 2]; return [...line(8, (t) => [...at(a + (b - a) * t, high)]), ...line(4, (t) => [...at(b - 0.1 - (b - a - 0.2) * t, low)])] as Ring; };
  return { ring, holes: [...Array.from({ length: spokes }, (_, n) => window(n)), circle(x, y, r * 0.1, 14)] };
}

/** Roman numerals, upright round their own middle and about one unit high. */
const numeral = (n: number): Ring[] => {
  const text = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][n % 12];
  const wide = { I: 0.3, V: 0.62, X: 0.62 } as Record<string, number>;
  let x = -[...text].reduce((sum, l) => sum + wide[l], 0) / 2;
  return [...text].flatMap((l) => { const m = x + wide[l] / 2; x += wide[l]; return l === 'I' ? [box(m, -0.5, 0.15, 1)] : l === 'V' ? [bar([m - 0.22, 0.5], [m, -0.5], 0.17), bar([m + 0.22, 0.5], [m, -0.5], 0.09)] : [bar([m - 0.22, 0.5], [m + 0.22, -0.5], 0.17), bar([m + 0.22, 0.5], [m - 0.22, -0.5], 0.09)]; });
};

const clock: Place = {
  when: 'time, memory, a clockwork, machines, the works inside a clock',
  inside: true,
  make: ({ d, mood }) => {
    const [night, brass, copper, steel] = pick(d, [['#24394c', '#dcab4a', '#bd6e42', '#8fa6a4'], ['#3f2436', '#dfb260', '#b05a42', '#b8a08a'], ['#1f4343', '#dba54c', '#c4744a', '#9fb0a0']]);
    const s = sideOf(d);
    const [x, y, r] = [-s * 0.44, 0.76, 0.33];
    // A wheel, and on it a second one of another metal, with its screws.
    const wheel = (cx: number, cy: number, cr: number, teeth: number, spokes: number, colour: string, lift: number, seconds: number, part: string, far = 0.05, on?: string): Card[] => {
      const move: Card['move'] = { how: 'turn', far: 0, takes: seconds, about: [cx, cy] };
      return [{ shapes: [cog(cx, cy, cr, teeth, spokes)], tone: mood.tone(colour, far, { high: 1 }), lift, part, move }, ...(on ? pile(lift + 0.007, [[hoop(cx, cy, cr * 0.8, cr * 0.8, 0.965), cog(cx, cy, cr * 0.36, 10, 3)], mood.tone(on, far), { part, move, thick: 0.004 }], [[circle(cx, cy, cr * 0.12, 16), ...Array.from({ length: spokes }, (_, n) => circle(cx + cr * 0.6 * cos((n / spokes) * 2 * PI), cy + cr * 0.6 * sin((n / spokes) * 2 * PI), cr * 0.03, 8))], mood.tone(shift(on, 0.14), far * 0.5), { part, move, thick: 0.004 }]) : [])];
    };
    const round = (k: number, n: number, of = 12): Spot => [x + r * k * sin((n / of) * 2 * PI), y + r * k * cos((n / of) * 2 * PI)];
    const figures = Array.from({ length: 12 }, (_, n) => numeral(n).map((g) => put(g, ...round(0.79, n), r * 0.17, -(n / 12) * 2 * PI))).flat();
    const minutes = Array.from({ length: 60 }, (_, n) => (n % 5 ? bar(round(0.915, n, 60), round(0.955, n, 60), 0.004) : put([[0, -0.012], [0.007, 0], [0, 0.012], [-0.007, 0]], ...round(0.935, n, 60), 1, -(n / 60) * 2 * PI)));
    const start = d() * 60;
    const hand = (long: number, w: number, takes: number, lift: number): Card => ({ shapes: [[[x - w * 0.35, y - long * 0.24], [x + w * 0.35, y - long * 0.24], [x + w * 0.22, y + long * 0.62], [x - w * 0.22, y + long * 0.62]] as Ring, hoop(x, y + long * 0.68, w * 0.95, w * 0.95, 0.5), [[x - w * 0.45, y + long * 0.74], [x + w * 0.45, y + long * 0.74], [x, y + long]] as Ring, circle(x, y - long * 0.24, w * 0.6, 12)].map(outline), tone: mood.tone('#2a2532'), lift, part: 'dial', move: { how: 'turn', far: 0, takes: -takes, about: [x, y], after: start } });
    const bob = s * 0.13;
    const swing: Card['move'] = { how: 'rock', far: 0.2, takes: 3.2, about: [bob, 1.04] };
    const glass = s * 0.76;
    const half = (cx: number, cr: number, teeth: number): Ring => [...line(teeth * 5, (t, n): [number, number] => { const k = cr - (n % 5 === 0 || n % 5 === 4 ? min(0.03, cr * 0.16) : 0); return [cx + k * cos(PI * t), k * sin(PI * t)]; })];
    const frame = (k: number, h: number): Ring => land(HALF * k, (q) => rim(q, h)).ring.map(([a, b]) => [a, max(0.02, b)] as const);
    const rivets = Array.from({ length: 21 }, (_, n) => HALF * 0.935 * (n / 10 - 1)).map((q): Spot => [q, rim(q, 1.215)]);
    // Weights on their chains, as in a clock that stands on the floor.
    const weights = ([[s * 0.45, 0.78], [s * 0.54, 0.88]] as const).map(([a, b]) => ({ a, b }));
    const links = weights.flatMap(({ a, b }) => Array.from({ length: Math.floor((1.12 - b) / 0.026) }, (_, n) => (n % 2 ? box(a, b + n * 0.026, 0.006, 0.03) : hoop(a, b + 0.014 + n * 0.026, 0.009, 0.016, 0.5))));
    const sunray = Array.from({ length: 28 }, (_, n) => { const v = (n / 28) * PI * 2; const from: Spot = [x + r * 1.2 * cos(v), y + r * 1.2 * sin(v)]; let k = r * 1.2; while (k < 1.7) { const [a, b] = [x + k * cos(v), y + k * sin(v)]; if (abs(a) > HALF * 0.9 || b < 0.04 || b > rim(a, 1.17)) break; k += 0.02; } return k > r * 1.3 ? [bar(from, [x + k * cos(v), y + k * sin(v)], 0.012, 0.024)] : []; }).flat();
    return {
      layers: [
        sheet(-0.6, [
          backdrop({ top: mood.tone(shift(night, -0.03)).top, low: mood.tone(shift(night, 0.1)).top }, 1.28),
          ...pile(0.006, [sunray, mood.tone(shift(night, 0.035)), { thick: 0.002 }], [[{ ring: frame(0.965, 1.24), holes: [frame(0.905, 1.19)] }], mood.tone(shift(brass, -0.08), 0.12), { thick: 0.004 }], [rivets.map((q) => circle(...q, 0.0105, 10)), mood.tone(shift(brass, 0.1), 0.08), { thick: 0.004 }]),
          ...wheel(s * 0.32, 0.98, 0.17, 16, 5, shift(night, 0.17), 0.024, 40, 'far1', 0.1, shift(night, 0.26)), ...wheel(s * 0.7, 0.82, 0.19, 18, 6, shift(night, 0.12), 0.035, -45, 'far2', 0.1, shift(night, 0.22)), ...wheel(-s * 0.74, 0.34, 0.17, 15, 5, shift(night, 0.14), 0.026, 38, 'far3', 0.1, shift(night, 0.24)),
        ], 80),
        sheet(-0.52, [
          ...pile(0, [[circle(x, y, r * 1.17, 60)], mood.tone(shift(copper, -0.08), 0.03, { high: 1.1 }), { part: 'dial' }], [[circle(x, y, r * 1.1, 60)], mood.tone(brass, 0.03, { high: 1.1 }), { part: 'dial' }], [[circle(x, y, r, 56)], lit(mood) ? { top: '#f9e9c2', glow: 0.55 } : mood.tone('#f9efd8'), { part: 'dial', ...shine(mood, [x, y], r * 4, 0.3) }],
            [[circle(x, y, r * 0.5, 44), ...Array.from({ length: 16 }, (_, n) => circle(x + r * 1.135 * cos((n * PI) / 8), y + r * 1.135 * sin((n * PI) / 8), 0.008, 8))], mood.tone('#eccf92'), { part: 'dial', thick: 0.004 }], [[star(x, y, r * 0.47, 12, 0.5)], mood.tone('#f6e6c0'), { part: 'dial', thick: 0.003 }],
            [[...figures, ...minutes, hoop(x, y, r * 0.66, r * 0.66, 0.975), hoop(x, y, r * 0.5, r * 0.5, 0.965)], mood.tone('#3a2f38'), { part: 'dial', thick: 0.004 }]),
          hand(r * 0.56, 0.036, 720, 0.055), hand(r * 0.84, 0.026, 60, 0.062), ...pile(0.069, [[circle(x, y, 0.026, 18)], mood.tone(brass), { part: 'dial' }]),
        ], 80),
        sheet(-0.45, pile(0, [links, mood.tone(shift(brass, -0.06), 0.06), { thick: 0.004 }], [weights.flatMap(({ a, b }) => [box(a, b - 0.17, 0.062, 0.15), dome(a, b - 0.022, 0.062, 0.022), circle(a, b - 0.17, 0.014, 10)]), mood.tone(copper, 0.05)], [weights.flatMap(({ a, b }) => [box(a, b - 0.05, 0.07, 0.013), box(a, b - 0.15, 0.07, 0.013), box(a - 0.016, b - 0.135, 0.008, 0.08)]), mood.tone(shift(brass, 0.06), 0.03), { thick: 0.004 }]), 80, -1),
        sheet(-0.41, pile(0, [[bar([bob, 1.06], [bob, 0.42], 0.014), circle(bob, 0.38, 0.085, 36), box(bob, 0.5, 0.05, 0.02), circle(bob, 1.06, 0.022, 14)], mood.tone(brass, 0.03, { high: 0.9 }), { move: swing, part: 'swing' }], [[circle(bob, 0.38, 0.066, 32)], mood.tone(shift(brass, 0.1), 0.02), { move: swing, part: 'swing' }], [[star(bob, 0.38, 0.058, 8, 0.5)], mood.tone(copper, 0.02), { move: swing, part: 'swing', thick: 0.004 }]), 80, -1),
        sheet(-0.33, [
          ...wheel(s * 0.62, 0.42, 0.26, 24, 6, brass, 0, 32, 'big', 0.05, copper), ...wheel(s * 0.31, 0.22, 0.135, 12, 4, copper, 0.004, -16, 'mid', 0.05, brass),
          ...wheel(-s * 0.36, 0.2, 0.17, 15, 5, steel, 0, 22, 'left', 0.05, brass), ...wheel(-s * 0.68, 0.24, 0.19, 17, 5, copper, 0.012, -25, 'left2', 0.05, brass),
        ], 80),
        sheet(0.04, pile(0,
          [[[[glass - 0.075, 0.03], [glass + 0.075, 0.03], ...line(6, (t): [number, number] => [glass + 0.075 - 0.063 * t ** 0.6, 0.03 + 0.13 * t]), ...line(6, (t): [number, number] => [glass + 0.012 + 0.063 * t ** 1.7, 0.16 + 0.13 * t]), ...line(6, (t): [number, number] => [glass - 0.075 + 0.063 * t ** 0.6, 0.29 - 0.13 * t]), ...line(6, (t): [number, number] => [glass - 0.012 - 0.063 * t ** 1.7, 0.16 - 0.13 * t])]], mood.tone('#e3ebe2', 0.02)],
          [[dome(glass, 0.03, 0.12, 0.05), [[glass - 0.042, 0.255], [glass + 0.042, 0.255], [glass + 0.006, 0.17], [glass - 0.006, 0.17]], box(glass, 0.07, 0.005, 0.1)], mood.tone('#e0a24c')],
          [[box(glass, 0, 0.21, 0.02), box(glass, 0.018, 0.18, 0.016), box(glass, 0.286, 0.18, 0.016), box(glass, 0.3, 0.21, 0.02), ...[-1, 1].flatMap((k) => [bar([glass + k * 0.083, 0.03], [glass + k * 0.083, 0.29], 0.014), circle(glass + k * 0.083, 0.16, 0.016, 14), circle(glass + k * 0.083, 0.09, 0.011, 12), circle(glass + k * 0.083, 0.23, 0.011, 12)])], mood.tone(copper)], [[box(glass, 0.018, 0.17, 0.006), box(glass, 0.296, 0.17, 0.006)], mood.tone(brass), { thick: 0.004 }])),
        sheet(0.48, pile(0, [[half(-0.76, 0.15, 9), half(0.7, 0.12, 8)], mood.tone(copper)], [[half(-0.56, 0.1, 7), half(0.84, 0.095, 6), hoop(-0.76, 0, 0.09, 0.09, 0.86, 0, PI), hoop(0.7, 0, 0.07, 0.07, 0.84, 0, PI)], mood.tone(brass)], [[land(HALF, () => 0.036)], mood.tone(shift(night, 0.05))], [Array.from({ length: 24 }, (_, n) => circle(-0.885 + n * 0.077, 0.018, 0.0075, 8)), mood.tone(brass), { thick: 0.004 }])),
      ],
      ground: { colour: mood.tone(shift(night, 0.18)).top, far: mood.tone(shift(night, 0.05), 0.1).top, drawn: 'tiles' },
      rows: {
        middle: { z: -0.12, on: () => 0, far: 0.04, tall: 0.3 },
        front: { z: 0.26, on: () => 0, far: 0, tall: 0.38 },
        air: { z: -0.24, on: () => 0.66, far: 0, tall: 0.24 },
      },
      ...light(mood, [0, 0.6, 0.15], 1.9, '#ffc98a'),
      falls: 'dust',
    };
  },
};

const stage: Place = {
  when: 'a toy theatre with curtains: plays, actors, a book of many stories',
  inside: true,
  make: ({ d, mood }) => {
    const [red, gold, cream, air] = [pick(d, ['#a82f33', '#8f2a48', '#1f6a68', '#34508a']), '#d9a648', '#f3e3bf', pick(d, ['#8fc0c4', '#f0b98a', '#8fa0d0'])];
    const s = sideOf(d);
    const [w, top] = [0.68, 0.78];
    // One curtain, drawn aside and tied up: it hangs in folds.
    const drape = (k: 1 | -1, a: number, b: number): Ring => { const at = (u: number) => (v: number): Spot => { const tie = 0.27; const pull = v < tie ? (v / tie) : 1 - ((v - tie) / (1 - tie)) ** 1.6; const inner = 0.2 + 0.24 * (1 - pull) * (v > tie ? 1 : 0.35); return [k * (w + 0.06 - inner * u), (top + 0.04) * v]; }; return [...line(16, (t) => [...at(a)(t)]), ...line(16, (t) => [...at(b)(1 - t)])]; };
    const folds = Array.from({ length: 8 }, (_, n) => [n / 8, (n + 1) / 8]);
    const swag = (x: number, wide: number, deep: number, from = 0): Ring => [...line(14, (t): [number, number] => [x + wide / 2 - wide * t, top + 0.05 - (from + 0.055) - (deep * (0.3 + from * 9)) * sin(PI * t) ** 0.8]), ...line(14, (t): [number, number] => [x - wide / 2 + wide * t, top + 0.05 - from - deep * from * 9 * sin(PI * t) ** 0.8])];
    const whole = (x: number, wide: number, deep: number): Ring => [[x - wide / 2, top + 0.06], [x + wide / 2, top + 0.06], [x + wide / 2, top - 0.005], ...line(14, (t): [number, number] => [x + wide / 2 - wide * t, top - 0.005 - deep * sin(PI * t) ** 0.8]).slice(1, -1), [x - wide / 2, top - 0.005]];
    const fringe = (x: number, wide: number, deep: number): Ring => { const n = 14; return [...line(n * 2, (t, i): [number, number] => [x + wide / 2 - wide * t, top - 0.005 - deep * sin(PI * t) ** 0.8 - (i % 2 ? 0.018 : 0.008)]), ...line(14, (t): [number, number] => [x - wide / 2 + wide * t, top + 0.004 - deep * sin(PI * t) ** 0.8])]; };
    const swags = [-0.52, -0.26, 0, 0.26, 0.52];
    const crown = (x: number) => 0.93 + 0.1 * cos((x / HALF) * PI * 0.5) ** 2 + (abs(x) > 0.76 ? 0.02 : 0) + 0.07 * max(0, 1 - (abs(x) / 0.24) ** 2) ** 0.7;
    const shell = (x: number): Ring => [[x - 0.045, 0.07], ...line(8, (t): [number, number] => [x - 0.045 + 0.09 * t, 0.085 + 0.05 * sin(PI * t) + (Math.round(t * 8) % 2) * 0.006]), [x + 0.045, 0.07]];
    const feet = [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6];
    // On the backcloth: a castle on its hill, a wood, a river. Trees and clouds are cut out and stand before it.
    const c = -s * 0.2;
    const keep = [battlements(c - 0.12, c + 0.12, 0.26, 0.42, 4), battlements(c - 0.15, c - 0.09, 0.26, 0.5, 2), battlements(c + 0.09, c + 0.15, 0.26, 0.47, 2), battlements(c - 0.035, c + 0.045, 0.4, 0.55, 2)];
    const trees = [[-0.58, 0.62], [0.6, 0.56], [-0.4, 0.42], [0.43, 0.38]];
    const crowns = (k: number, y: number, size: number) => trees.map(([x, h]) => leafy(d, x + k * h, h * y, h * size, h * size * 0.95, 10));
    // The two faces of the theatre: one laughs and one cries.
    const mask = (x: number, happy: boolean, turn: number) => { const [y, k] = [crown(0) - 0.085, 0.056]; const at = (ring: Ring) => put(ring, x, y, k, turn); return { face: { ring: at(bend([[-0.86, 0.75], [0, 0.95], [0.86, 0.75], [0.84, 0.0], [0.5, -0.8], [0, -1.1], [-0.5, -0.8], [-0.84, 0]], 4)), holes: [at(hoop(-0.38, happy ? 0.14 : 0.3, 0.24, 0.2, 0.05, happy ? 0 : PI, happy ? PI : 2 * PI)), at(hoop(0.38, happy ? 0.14 : 0.3, 0.24, 0.2, 0.05, happy ? 0 : PI, happy ? PI : 2 * PI)), at(happy ? hoop(0, -0.22, 0.5, 0.44, 0.3, PI, 2 * PI) : hoop(0, -0.72, 0.42, 0.42, 0.35, 0, PI))] } as Outline, back: at(bend([[-0.86, 0.75], [0, 0.95], [0.86, 0.75], [0.84, 0.0], [0.5, -0.8], [0, -1.1], [-0.5, -0.8], [-0.84, 0]], 4)) }; };
    const masks = [mask(-0.075, true, 0.16), mask(0.082, false, -0.16)];
    const sides = [-0.805, 0.805];
    const people = [-1, 1].flatMap((k) => [0.84, 0.72, 0.6, 0.48].map((x, n) => ({ x: k * x, y: 0.058 + (n % 2) * 0.014, r: 0.029, hat: (n + (k > 0 ? 1 : 0)) % 4 === 1, bun: (n + (k > 0 ? 1 : 0)) % 4 === 3 })));
    return {
      layers: [
        sheet(-0.6, [
          backdrop({ top: mood.tone(air).top, low: mood.tone(blend(air, '#fff0d0', 0.7)).top, high: 0.65, glow: 0.7 }, 0.775, false),
          ...pile(0.006, [[star(s * 0.24, 0.53, 0.13, 16, 0.66)], mood.tone(gold), { move: { how: 'turn', far: 0, takes: 50, about: [s * 0.24, 0.53] }, part: 'sun' }], [[circle(s * 0.24, 0.53, 0.076, 30)], mood.tone('#f9e09a'), { part: 'sun' }],
            [[hills(d, HALF, 0.2, 0.3, 1.5)], mood.tone(blend('#8fb59a', air, 0.35), 0.1, { high: 0.4 })], [keep, mood.tone('#dcc6ac', 0.08)], [[c - 0.12, c + 0.12, c + 0.005].map((x, n): Ring => { const [y, k] = [[0.5, 0.47, 0.55][n], [0.04, 0.04, 0.05][n]]; return [[x - k, y - 0.004], [x + k, y - 0.004], [x, y + 0.085]]; }), mood.tone(red, 0.08)], [[arch(c, 0.28, 0.05, 0.08), box(c - 0.12, 0.42, 0.014, 0.03), box(c + 0.12, 0.39, 0.014, 0.03), box(c + 0.005, 0.47, 0.016, 0.03)], mood.tone('#6a5058', 0.06), { thick: 0.003 }],
            [[land(HALF, (x) => 0.24 + 0.07 * sin(s * x * 3 + 1.2) - 0.04 * abs(x))], mood.tone('#7fae84', 0.05, { high: 0.35 })], [[strip(bend([[c, 0.27], [c + s * 0.09, 0.2], [c + s * 0.02, 0.13], [c + s * 0.2, 0.05], [c + s * 0.1, 0.0]], 6), (t) => 0.016 + 0.07 * t)], mood.tone('#f0dcae', 0.04), { thick: 0.003 }], [[...Array.from({ length: 9 }, (_, n) => leafy(d, -0.6 + n * 0.15 + 0.03 * (n % 2), 0.21 + 0.03 * (n % 3), 0.075, 0.07, 7))].filter((r) => abs(r[0][0] - c) > 0.12), mood.tone('#558a62', 0.05)]),
        ], 80),
        sheet(-0.53, [[-s * 0.3, 0.6, 0.3], [s * 0.42, 0.52, 0.22]].map(([x, y, wide], n): Card => ({ shapes: [cloud(d, x, y, wide, 5), { ring: bar([x - wide * 0.25, y], [x - wide * 0.25, 0.77], 0.004) }, { ring: bar([x + wide * 0.25, y], [x + wide * 0.25, 0.77], 0.004) }], tone: mood.tone('#fbf2dc'), lift: n * 0.012, part: `cloud${n}`, move: { how: 'drift', far: 0.03, takes: 11 + n * 3, after: n * 4 } }))),
        sheet(-0.42, pile(0, [trees.map(([x, h]) => bar([x, 0], [x, h * 0.6], 0.04, 0.022)), mood.tone('#6d4a34', 0.05)], [crowns(0, 0.68, 0.6), mood.tone('#3f7a56', 0.05, { high: 0.6 })], [crowns(-0.08, 0.76, 0.34).concat(crowns(0.12, 0.64, 0.26)), mood.tone('#5a9468', 0.04, { high: 0.6 })], [[-1, 1].flatMap((k) => [0.3, 0.44, 0.58].map((x, n) => leafy(d, k * x, 0.03, 0.17, 0.12 + n * 0.02, 9))), mood.tone('#4f8a5c', 0.04)]), 80, -1),
        sheet(-0.28, pile(0,
          [folds.filter((_, n) => n % 2 === 0).flatMap(([a, b]) => [drape(1, a, b), drape(-1, a, b)]), mood.tone(shift(red, 0.02), 0, { high: 0.5 })],
          [folds.filter((_, n) => n % 2).flatMap(([a, b]) => [drape(1, a, b), drape(-1, a, b)]), mood.tone(shift(red, -0.07), 0, { high: 0.5 })],
          [[-1, 1].flatMap((k) => [bar([k * (w + 0.05), 0.19], [k * (w - 0.16), 0.165], 0.026), circle(k * (w - 0.15), 0.155, 0.022, 14), [[k * (w - 0.165), 0.145], [k * (w - 0.135), 0.145], [k * (w - 0.12), 0.08], [k * (w - 0.18), 0.08]] as Ring]), mood.tone(gold)],
          [swags.map((x, n) => fringe(x, 0.27, n % 2 ? 0.09 : 0.08)), mood.tone(gold)], [swags.map((x, n) => whole(x, 0.27, n % 2 ? 0.09 : 0.08)), mood.tone(shift(red, -0.05))], [swags.flatMap((x, n) => [swag(x, 0.25, n % 2 ? 0.09 : 0.08, 0.0), swag(x, 0.25, n % 2 ? 0.05 : 0.045, 0.05)]), mood.tone(shift(red, 0.045)), { thick: 0.004 }],
          [[{ ring: [[-HALF, 0], ...line(60, (t): [number, number] => [HALF * (2 * t - 1), crown(HALF * (2 * t - 1))]), [HALF, 0], [w, 0], [w, top], [w - 0.03, top + 0.03], [-w + 0.03, top + 0.03], [-w, top], [-w, 0]] }], mood.tone(cream, 0, { high: 0.7 })],
          [[...sides.flatMap((x) => [box(x, 0.09, 0.15, 0.64), box(x, 0, 0.25, 0.05), box(x, 0.78, 0.25, 0.03)]), strip(line(60, (t) => [HALF * (2 * t - 1), crown(HALF * (2 * t - 1)) - 0.012]), () => 0.026), strip(line(30, (t) => [(w - 0.03) * (2 * t - 1), top + 0.043]), () => 0.018)], mood.tone(red, 0, { high: 0.7 })],
          [[...sides.flatMap((x) => [{ ring: box(x, 0.1, 0.13, 0.62), holes: [box(x, 0.107, 0.117, 0.606)] } as Outline, ...[0.19, 0.41, 0.63].map((y) => star(x, y, 0.046, 4, 0.42)), ...[0.3, 0.52].map((y) => circle(x, y, 0.016, 14)), box(x, 0.02, 0.25, 0.01), box(x, 0.79, 0.25, 0.01)]), ...[-1, 1].flatMap((k) => [...[0.27, 0.36, 0.45, 0.54, 0.63].map((x) => circle(k * x, (top + 0.06 + crown(x)) / 2 - 0.004, 0.0165, 14)), strip(bend([[k * 0.155, crown(0) - 0.1], [k * 0.2, crown(0) - 0.14], [k * 0.24, crown(0) - 0.12], [k * 0.22, crown(0) - 0.095]], 5), (t) => 0.016 - 0.009 * t)])], mood.tone(gold), { thick: 0.004 }]), 80, -1),
        sheet(-0.21, pile(0, [masks.map((m) => m.back), mood.tone('#5a3a40')], [[masks[0].face], mood.tone('#f8ebc8')], [[masks[1].face], mood.tone(gold)]), 80, -1),
        sheet(0.44, [
          ...pile(0, [feet.map(shell), lamp(mood, '#ffd98a', 1.2, gold), shine(mood, [-0.4, 0.12], 1.1, 0.35)], [feet.flatMap((x) => [-0.022, 0, 0.022].map((a) => bar([x + a * 0.4, 0.08], [x + a, 0.122], 0.004))), mood.tone('#a8762e'), { thick: 0.003 }], [[land(HALF, () => 0.08)], mood.tone('#7a4a34')], [[box(0, 0.072, HALF * 2, 0.014), box(0, 0, HALF * 2, 0.008), ...Array.from({ length: 13 }, (_, n) => put([[0, -0.028], [0.05, 0], [0, 0.028], [-0.05, 0]], -0.84 + n * 0.14, 0.038))], mood.tone(gold)], [Array.from({ length: 13 }, (_, n) => put([[0, -0.015], [0.026, 0], [0, 0.015], [-0.026, 0]], -0.84 + n * 0.14, 0.038)), mood.tone(red), { thick: 0.003 }]),
        ]),
        // The first row of the public, seen from behind.
        sheet(0.54, pile(0, [people.flatMap(({ x, y, r, hat, bun }) => [circle(x, y, r, 18), dome(x, 0, 0.105, 0.042), ...(hat ? [box(x, y + r * 0.6, r * 2.7, 0.008), box(x, y + r * 0.6, r * 1.6, 0.045)] : []), ...(bun ? [circle(x, y + r * 1.15, r * 0.5, 12)] : [])]), mood.tone('#33283a')], [[-0.93, 0.93].map((x): Ring => box(x * 0.72, 0, 0.5, 0.02)), mood.tone(shift(red, -0.1))])),
      ],
      ...light(mood, [0, 0.4, 0.3], 1.2),
      ground: { colour: mood.tone('#b98a58').top, far: mood.tone('#a87a4e').top, drawn: 'boards' },
      rows: {
        back: { z: -0.36, on: () => 0, far: 0.08, tall: 0.2, taken: [[-0.95, -0.5], [0.5, 0.95]] },
        middle: { z: -0.12, on: () => 0, far: 0.03, tall: 0.3, taken: [[-0.95, -0.66], [0.66, 0.95]] },
        front: { z: 0.2, on: () => 0, far: 0, tall: 0.46 },
        air: { z: -0.2, on: () => 0.5, far: 0, tall: 0.22, taken: [[-0.95, -0.55], [0.55, 0.95]] },
      },
    };
  },
};

const playground: Place = {
  when: 'a cheerful play land, for books for small children',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [red, yellow, blue, green, cream] = [pick(d, ['#d9574a', '#e0705a', '#d65a7a']), '#efb63f', pick(d, ['#3f88b8', '#4a94a8', '#6a78b8']), pick(d, ['#86b85a', '#7ab47a']), '#fbf0d8'];
    const [x, y, r] = [-s * 0.5, 0.93, 0.15];
    const sun: Card['move'] = { how: 'turn', far: 0, takes: 60, about: [x, y] };
    const night = mood.time === 'night';
    const [bow, colours] = [(k: number) => hoop(s * 0.26, 0.2, 0.56 - k * 0.05, 0.56 - k * 0.05, 1 - 0.051 / (0.56 - k * 0.05), 0, PI), [red, '#e98a4a', yellow, green, blue, '#8a6ab0']];
    const lolly = (at: number, base: number, h: number) => ({ stick: bar([at, base], [at, base + h * 0.65], 0.02), ball: circle(at, base + h * 0.75, h * 0.27, 28), swirl: strip(line(34, (t) => [at + h * 0.23 * (1 - t * 0.9) * cos(t * 14), base + h * 0.75 + h * 0.23 * (1 - t * 0.9) * sin(t * 14)]), () => h * 0.035) });
    const lollies = [lolly(-0.6, 0.17, 0.27), lolly(0.48, 0.17, 0.25)];
    const [sx, sy] = [-s * 0.68, 0.44];
    const swing: Card['move'] = { how: 'rock', far: 0.22, takes: 2.8, about: [sx, sy] };
    const slide = s * 0.7;
    const cube = (at: number, base: number, size: number, turn = 0) => put(box(0, 0, size, size), at, base, 1, turn);
    const kite: Spot = [s * 0.62, 0.86];
    const flight: Card['move'] = { how: 'rock', far: 0.07, takes: 5, about: [s * 0.4, 0.4] };
    const [b1, b2, b3] = [-s * 0.8, -s * 0.64, -s * 0.73];
    const cubes = [[b1, 0.03, 0.14, 0], [b2, 0.03, 0.125, 0.06], [b3, 0.172, 0.12, -0.08]] as const;
    const inner = ([at, base, size, turn]: (typeof cubes)[number]): Outline => { const of = (k: number): Ring => box(0, (size * (1 - k)) / 2, size * k, size * k); return { ring: put(of(0.9), at, base, 1, turn), holes: [put(of(0.76), at, base, 1, turn)] }; };
    const string1 = [string([-0.9, 0.74], [-0.02, 0.68], 0.08, 13), string([0.02, 0.68], [0.9, 0.74], 0.08, 13)];
    const flags = string1.flatMap((l) => l.slice(1, -1).map(([a, b]): Ring => [[a - 0.025, b], [a + 0.025, b], [a, b - 0.058]]));
    // A small train goes over the hills.
    const [tx, ty] = [s * 0.02, 0.325];
    const train = (rings: Ring[]) => rings.map((g) => g.map(([a, b]) => [tx - s * a, ty + b] as const));
    const eye = (k: number): Spot => [x + k * r * 0.36, y + r * 0.16];
    const blooms = [[-0.88, 0.11], [-0.52, 0.09], [0.52, 0.09], [0.6, 0.13], [0.9, 0.12]].map(([a, b]) => [a, b] as Spot);
    const [one, two] = [posy(d, blooms.filter((_, n) => n % 2 === 0), 0.03, 0.03, 6), posy(d, blooms.filter((_, n) => n % 2), 0.03, 0.028, 5)];
    return {
      layers: [
        heaven(making, { sun: false, clouds: 0, more: [...cloudsAt(making, [[-s * 0.06, 1.08, 0.3], [s * 0.66, 1.04, 0.32], [-s * 0.74, 0.66, 0.26]], 0.052), ...pile(0.02,
          ...colours.map((colour, k): [Shapes, Tone, Partial<Card>] => [[bow(k)], mood.tone(colour, 0.22), { lift: 0.02 + (k % 2) * 0.0025, thick: 0.004 }]),
          [night ? [] : [star(x, y, r * 1.62, 16, 0.72)], { ...mood.tone(shift(yellow, -0.02)), glow: 0.9 }, { move: sun, part: 'sun', lift: 0.012 }],
          [[circle(x, y, r, 40)], night ? { top: mood.sun, glow: 1.1 } : { ...mood.tone('#f9d569'), glow: 1 }, { part: 'sun', lift: 0.024, shine: { at: [x, y], wide: r * 7, much: lit(mood) ? 0.5 : 0.3, colour: '#ffd98a' } }],
          // By night it sleeps.
          [[-1, 1].map((k) => circle(x + k * r * 0.58, y - r * 0.16, r * 0.15, 16, 0.8)), { ...mood.tone('#f2a06a'), glow: 0.5 }, { part: 'sun', lift: 0.032, thick: 0.003 }],
          [[strip(line(18, (t) => [x + r * 0.46 * cos(PI * (1.13 + 0.74 * t)), y - 0.004 + r * 0.46 * sin(PI * (1.13 + 0.74 * t))]), (t) => 0.007 + 0.014 * sin(PI * t)), ...[-1, 1].map((k) => (night ? hoop(...eye(k), r * 0.17, r * 0.13, 0.66, PI, 2 * PI) : circle(...eye(k), r * 0.095, 14, 1.3)))], mood.tone('#8a4a3a'), { part: 'sun', lift: 0.036 }])] }),
        sheet(-0.47, pile(0,
          [train([[[-0.13, 0.02], [0.12, 0.02], [0.12, 0.075], [0.02, 0.078], [0.02, 0.15], [0.034, 0.15], [0.034, 0.165], [-0.1, 0.165], [-0.1, 0.15], [-0.085, 0.15], [-0.085, 0.05], [-0.13, 0.05]], [[0.075, 0.07], [0.1, 0.07], [0.112, 0.125], [0.063, 0.125]]]), mood.tone(red, 0.2)], [train([box(-0.225, 0.02, 0.15, 0.07), box(-0.03, 0.09, 0.06, 0.045)]), mood.tone(blue, 0.2)], [train([circle(-0.27, 0.105, 0.024, 14), circle(-0.225, 0.11, 0.026, 14), circle(-0.18, 0.105, 0.024, 14)]), mood.tone(yellow, 0.18), { lift: 0.004 }],
          [train([-0.27, -0.18, -0.09, -0.02, 0.07].map((a) => circle(a, 0.02, 0.023, 16))), mood.tone('#4a4452', 0.18)], [train([-0.27, -0.18, -0.09, -0.02, 0.07].map((a) => circle(a, 0.02, 0.01, 10))), mood.tone(cream, 0.15), { thick: 0.004 }],
          [train([circle(0.09, 0.165, 0.021, 14), circle(0.06, 0.205, 0.028, 14), circle(0.012, 0.25, 0.036, 16)]), mood.tone('#fbf4e6', 0.15), { move: { how: 'drift', far: 0.012, takes: 4 } }])),
        sheet(-0.42, [...pile(0, [[dome(-0.52, 0, 0.82, 0.36), dome(0.62, 0, 0.62, 0.32)], mood.tone(shift(green, 0.07), 0.26, { high: 0.4 })], [[land(HALF * 0.8, (q) => 0.33 - 0.32 * q * q)], mood.tone(yellow, 0.24, { high: 0.4 })], [[-0.24, -0.09, 0.08, 0.23].flatMap((q) => [0.26, 0.17].map((b, n) => circle(q + n * 0.075, b - q * q * 0.6, 0.017, 14))).concat([-0.7, -0.62, -0.44, 0.6, 0.72].map((q) => star(q, 0.27 - (abs(q) - 0.56) ** 2 * 2, 0.021, 5, 0.5))), mood.tone(cream, 0.22), { thick: 0.003 }],
          [lollies.map((l) => l.stick), mood.tone(cream, 0.12)], [lollies.map((l) => l.ball), mood.tone(red, 0.14)], [lollies.map((l) => l.swirl), mood.tone(cream, 0.1), { thick: 0.004 }]), ...tree(d, mood, [-s * 0.84, 0.08, 0.5], '#4f9a5c', 0.14, 0.04, 'treeA', 0.62), ...tree(d, mood, [s * 0.86, 0.08, 0.44], '#5aa060', 0.14, 0.04, 'treeB', 0.62), ...pile(0.07, [[dome(-0.72, 0, 0.42, 0.18, 0.9), dome(0.72, 0, 0.42, 0.19, 0.9), dome(-0.2, 0, 0.7, 0.13), dome(0.32, 0, 0.5, 0.11)], mood.tone(green, 0.18, { high: 0.25 })])]),
        sheet(-0.3, pile(0, [[strip(bend([[s * 0.4, 0.42], [s * 0.46, 0.6], [s * 0.56, 0.7], [kite[0], kite[1] - 0.15]], 6), () => 0.004)], mood.tone('#6a5a5a'), { move: flight, part: 'kite', thick: 0.003 }],
          [[[[kite[0], kite[1] + 0.14], [kite[0] + 0.105, kite[1] + 0.02], [kite[0], kite[1] - 0.16], [kite[0] - 0.105, kite[1] + 0.02]]], mood.tone(red), { move: flight, part: 'kite' }],
          [[[[kite[0], kite[1] + 0.14], [kite[0] + 0.105, kite[1] + 0.02], [kite[0], kite[1] + 0.02]], [[kite[0], kite[1] + 0.02], [kite[0], kite[1] - 0.16], [kite[0] - 0.105, kite[1] + 0.02]]], mood.tone(yellow), { move: flight, part: 'kite', thick: 0.004 }],
          [[...[0.18, 0.46, 0.74].map((t): Ring => { const [a, b] = [kite[0] - s * (0.02 + 0.19 * t), kite[1] - 0.17 - 0.26 * t]; return [[a - 0.028, b + 0.016], [a, b], [a + 0.028, b + 0.016], [a + 0.028, b - 0.016], [a, b], [a - 0.028, b - 0.016]]; }), star(kite[0], kite[1] + 0.01, 0.034, 5, 0.5)], mood.tone(blue), { move: flight, part: 'kite', thick: 0.004 }]), 80, -1),
        // Flags from one side to the other, over everybody.
        sheet(-0.24, pile(0, [[...string1.map((l) => strip(l, () => 0.004)), bar([-0.9, 0], [-0.9, 0.76], 0.014), bar([0.9, 0], [0.9, 0.76], 0.014), circle(-0.9, 0.77, 0.018, 12), circle(0.9, 0.77, 0.018, 12)], mood.tone('#8a6a4e', 0.06), { thick: 0.004 }], ...[red, yellow, blue, cream].map((colour, k): [Shapes, Tone, Partial<Card>] => [flags.filter((_, n) => n % 4 === k), mood.tone(colour, 0.05), { lift: 0.006 }]))),
        sheet(-0.1, pile(0,
          [[-1, 1].flatMap((k) => [bar([sx + k * 0.12, sy], [sx + k * 0.19, 0], 0.022), bar([sx + k * 0.12, sy], [sx + k * 0.07, 0], 0.017)]).concat([bar([sx - 0.15, sy], [sx + 0.15, sy], 0.026)]), mood.tone(red, 0.04)],
          [[bar([sx - 0.055, sy], [sx - 0.055, 0.12], 0.007), bar([sx + 0.055, sy], [sx + 0.055, 0.12], 0.007), box(sx, 0.105, 0.15, 0.022)], mood.tone(yellow), { move: swing, part: 'swing' }],
          [[bar([slide + s * 0.12, 0], [slide + s * 0.12, 0.44], 0.02), bar([slide + s * 0.19, 0], [slide + s * 0.19, 0.44], 0.02), bar([slide + s * 0.02, 0], [slide + s * 0.02, 0.29], 0.016), box(slide + s * 0.1, 0.29, 0.2, 0.022), ...[0.07, 0.14, 0.21].map((h) => bar([slide + s * 0.12, h], [slide + s * 0.19, h], 0.015))], mood.tone(yellow, 0.04)],
          [[strip(bend([[slide + s * 0.06, 0.325], [slide - s * 0.02, 0.29], [slide - s * 0.13, 0.1], [slide - s * 0.2, 0.045], [slide - s * 0.27, 0.04]], 7), () => 0.052)], mood.tone(blue, 0.03)], [[strip(bend([[slide + s * 0.06, 0.336], [slide - s * 0.018, 0.305], [slide - s * 0.125, 0.118], [slide - s * 0.195, 0.062], [slide - s * 0.27, 0.056]], 7), () => 0.012), [[slide + s * 0.09, 0.44], [slide + s * 0.22, 0.44], [slide + s * 0.155, 0.53]]], mood.tone(shift(blue, 0.13), 0.03), { thick: 0.004 }]), 78, 1),
        sheet(0.47, [
          ...pile(0, [[cube(...cubes[0])], mood.tone(blue)], [[cube(...cubes[1])], mood.tone(yellow)], [[cube(...cubes[2])], mood.tone(red)],
            [[...cubes.map(inner), circle(b1, 0.1, 0.034, 20), star(b3 + 0.005, 0.232, 0.042, 5, 0.48), [[b2 - 0.034, 0.066], [b2 + 0.031, 0.07], [b2 - 0.004, 0.124]] as Ring], mood.tone(cream), { thick: 0.004 }],
            [[...one.green, ...two.green], mood.tone('#4f8a50'), { thick: 0.004 }], [one.petals, mood.tone(cream)], [two.petals, mood.tone('#e58aa0')], [[...one.hearts, ...two.hearts], mood.tone(yellow), { thick: 0.004 }],
            [[circle(s * 0.76, 0.115, 0.09, 34)], mood.tone(red), { part: 'ball' }], [[hoop(s * 0.76, 0.115, 0.034, 0.09, 0.1), circle(s * 0.76, 0.115, 0.018, 12)], mood.tone(cream), { part: 'ball', thick: 0.004 }], [[-1, 1].map((k) => put([[0, 0.088], [0.05, 0.072], [0.082, 0.03], [0.082, -0.03], [0.05, -0.072], [0, -0.088], [0.045, -0.045], [0.058, 0], [0.045, 0.045]], s * 0.76, 0.115, 1, k > 0 ? 0 : PI)), mood.tone(blue), { part: 'ball', thick: 0.004 }],
            [[grass(d, 0.045, 0.06, 40)], mood.tone(shift(green, -0.09))]),
        ]),
      ],
      ...light(mood, [0, 0.7, 0], 0.9, '#ffe2a8'),
      ground: { colour: meadow(mood, green), far: meadow(mood, shift(green, 0.05), 0.3), drawn: 'path' },
      rows: {
        back: { z: -0.34, on: () => 0.03, far: 0.2, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.06, tall: 0.3, taken: [[-0.95, -0.44], [0.44, 0.95]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.24, on: () => 0.56, far: 0, tall: 0.22 },
      },
    };
  },
};

const wintry = (place: Place): Place => ({
  ...place,
  make: (making) => {
    const { mood } = making;
    return place.make(mood.falls === 'snow' ? { ...making, mood: { ...mood, tone: (colour, far, more) => frost(mood, colour, mood.bare(colour, far, more, 0.5)) } } : making);
  },
});

export const OTHER: Record<string, Place> = Object.fromEntries(Object.entries({ space, planet, battlefield, trenches, graveyard, road, sky, fairyland, stadium, circus, underworld, arena, temple, 'egyptian temple': egypt, map, table, idea, rooftops, clock, stage, playground } satisfies Record<string, Place>).map(([name, place]) => [name, wintry(place)]));
