/** Places out of doors, away from people. */
import { blend } from '../colour';
import type { Outline, Ring } from '../cut';
import { arch, between, box, circle, fir, hills, land, line, star, waves, type Dice } from '../draw';
import type { Mood } from '../mood';
import type { Tone } from '../paper';
import type { Card, Falls, Layer, Motion, Row, Setting } from '../scene';
import { HALF, heaven, sheet, type Making, type Place } from './common';

type Point = [number, number];
type High = (x: number) => number;

// --- Scissors: lines, leaves and beasts that several places need ---

const pick = <T>(d: Dice, from: readonly T[]): T => from[Math.floor(d() * from.length)];
const times = <T>(count: number, make: (n: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n));

/** On the soft line through b and c, coming from a and going on to e. */
const between4 = (a: Point, b: Point, c: Point, e: Point, t: number): Point =>
  [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t ** 3)) as Point;
/** A soft shape through these points. */
const soft = (points: Point[], steps = 5): Outline => {
  const at = (n: number) => points[(n + points.length) % points.length];
  return { ring: points.flatMap((p, n) => times(steps, (k) => between4(at(n - 1), p, at(n + 1), at(n + 2), k / steps))) };
};
/** A strip along a bent line, thinner towards its end: trunks, ropes, legs, smoke. */
function strip(points: Point[], wide: number, end = wide * 0.35, steps = 5): Outline {
  const at = (n: number) => points[Math.max(0, Math.min(points.length - 1, n))];
  const path = points.length < 3 ? points : [...points.slice(1).flatMap((_, n) => times(steps, (k) => between4(at(n - 1), at(n), at(n + 1), at(n + 2), k / steps))), at(points.length)];
  const last = path.length - 1;
  const sides = path.map(([x, y], n) => {
    const [a, b] = [path[Math.max(0, n - 1)], path[Math.min(last, n + 1)]];
    const w = (wide + ((end - wide) * n) / last) / 2 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    return [[x - (b[1] - a[1]) * w, y + (b[0] - a[0]) * w], [x + (b[1] - a[1]) * w, y - (b[0] - a[0]) * w]] as [Point, Point];
  });
  return { ring: [...sides.map((s) => s[0]), ...sides.reverse().map((s) => s[1])] };
}
const moved = (shapes: Outline[], x: number, y: number, size = 1, flip = 1): Outline[] => {
  const at = (ring: Ring): Ring => ring.map(([a, b]) => [x + a * size * flip, y + b * size] as const);
  return shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) }));
};
const round = (x: number, y: number, r: number, squash = 1): Outline => ({ ring: circle(x, y, r, 18, squash) });

/** Slow hills as a height for every x, so that things can stand on them. */
function rolling(d: Dice, low: number, high: number, rough = 1): High {
  const [a, b, p, q] = [between(d, 1.6, 2.6) * rough, between(d, 4, 5.4) * rough, d() * 7, d() * 7];
  return (x) => low + (high - low) * (0.5 + 0.34 * Math.sin(x * a + p) + 0.16 * Math.sin(x * b + q));
}
/** Land with a fringe of grass. */
function meadow(d: Dice, high: High, blade: number, count = 90): Outline {
  const lean = between(d, -0.4, 0.4);
  const edge = times(count, (n) => {
    const x = -HALF + ((n + 0.5) / count) * HALF * 2;
    const up = blade * between(d, 0.3, 1);
    return [[x - HALF / count, high(x)], [Math.max(-HALF, Math.min(HALF, x + up * lean)), high(x) + up]] as Point[];
  }).flat();
  return { ring: [[-HALF, 0], ...edge, [HALF, high(HALF)], [HALF, 0]] };
}
/** One tuft: grass, reeds or a fern, as wide as it is told. */
function tuft(d: Dice, x: number, y: number, high: number, wide = high * 0.8, blades = 7): Outline {
  const edge = times(blades, (n) => {
    const t = (n + 0.5) / blades - 0.5;
    return [[x + t * wide * 1.5 + between(d, -0.1, 0.1) * wide, y + high * between(d, 0.65, 1) * (1 - Math.abs(t) * 0.7)], [x + ((n + 1) / blades - 0.5) * wide * 0.5, y + high * 0.16]] as Point[];
  }).flat();
  return { ring: [[x - wide * 0.25, y], ...edge.slice(0, -1), [x + wide * 0.25, y]] };
}
/** The crown of a leafy tree, a bush, a coral: a round shape with lobes. */
function crown(d: Dice, x: number, y: number, rx: number, ry = rx * 0.8, lobes = 10): Outline {
  const [p, size] = [d() * 7, times(lobes, () => between(d, 0.92, 1.08))];
  return {
    ring: line(lobes * 6, (t) => {
      const r = size[Math.floor(t * lobes) % lobes] * (0.85 + 0.15 * Math.sin(Math.PI * ((t * lobes) % 1)) ** 0.7);
      return [x + rx * r * Math.cos(t * Math.PI * 2 + p), y + ry * r * Math.sin(t * Math.PI * 2 + p)];
    }).slice(0, -1),
  };
}
/** A leaf from its stalk outwards, with its veins cut out. */
function leaf(x: number, y: number, long: number, wide: number, angle: number, veins = 0): Outline {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (a: number, b: number): Point => [x + a * long * c - b * wide * s, y + a * long * s + b * wide * c];
  const edge = (t: number) => 0.5 * Math.sin(Math.PI * t ** 0.8) ** 0.9;
  return {
    ring: [...line(10, (t) => at(t, edge(t))), ...line(10, (t) => at(1 - t, -edge(1 - t))).slice(1, -1)],
    holes: times(veins, (n) => n).flatMap((n) => {
      const t = 0.2 + (0.62 * n) / veins;
      return [1, -1].map((side) => [at(t, side * 0.05), at(t + 0.1 + 0.05 * edge(t), side * edge(t) * 0.76), at(t + 0.055, side * 0.05)]);
    }),
  };
}
/** The leaf of a palm: it bows, and its lower edge is cut in teeth. */
function frond(x: number, y: number, long: number, angle: number, droop = 0.6): Outline {
  const way = Math.cos(angle) < 0 ? -1 : 1;
  const spine = (t: number): Point => [x + Math.cos(angle) * long * t * (1 - 0.12 * t), y + Math.sin(angle) * long * t - droop * long * t * t];
  const teeth = 9;
  return {
    ring: [
      ...line(9, (t) => [spine(t)[0], spine(t)[1] + long * 0.035 * Math.sin(Math.PI * t)] as Point),
      ...times(teeth, (n) => {
        const t = 1 - (n + 0.6) / teeth;
        const [a, b] = [spine(t), spine(Math.max(0, t - 0.03))];
        const deep = long * 0.25 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) ** 0.8;
        return [[a[0] + way * deep * 0.25, a[1] - deep], [b[0], b[1] - long * 0.022]] as Point[];
      }).flat(),
    ],
  };
}
const gull = (x: number, y: number, s: number): Outline => soft(([[-1, 0.12], [-0.5, 0.42], [0, 0.04], [0.5, 0.46], [1, 0.2], [0.48, 0.24], [0, -0.16], [-0.46, 0.2]] as Point[]).map(([a, b]) => [x + a * s, y + b * s]), 3);
/** A rock with flat sides. */
const boulder = (d: Dice, x: number, wide: number, high: number): Outline =>
  ({ ring: [[-0.5, 0], [-0.46, 0.4], [-0.28, 0.82], [0.05, 1], [0.3, 0.78], [0.45, 0.42], [0.52, 0]].map(([a, b]) => [x + a * wide * between(d, 0.88, 1.12), b * high * between(d, 0.88, 1.08)] as const) });

/** Beasts one high, that look to the right: only for far away. */
const legs = (xs: number[], high: number, wide: number) => xs.map((x, n) => strip([[x, high], [x + (n % 2 ? 0.03 : -0.02), 0]], wide, wide * 0.7));
const BEASTS = {
  camel: [soft([[-0.42, 0.5], [-0.38, 0.7], [-0.2, 0.8], [-0.04, 1], [0.12, 0.78], [0.34, 0.7], [0.38, 0.54], [0, 0.45]]), ...legs([-0.34, -0.24, 0.2, 0.3], 0.56, 0.075), strip([[0.28, 0.62], [0.48, 0.56], [0.58, 0.76], [0.6, 0.98]], 0.16, 0.08), soft([[0.54, 1.02], [0.64, 1.05], [0.8, 0.96], [0.76, 0.91], [0.58, 0.93]])],
  giraffe: [soft([[-0.24, 0.42], [-0.22, 0.54], [0, 0.6], [0.16, 0.66], [0.2, 0.5], [0.12, 0.42]]), ...legs([-0.2, -0.13, 0.09, 0.16], 0.48, 0.045), strip([[0.12, 0.54], [0.24, 0.78], [0.32, 1]], 0.13, 0.055), soft([[0.27, 1.03], [0.33, 1.07], [0.48, 0.98], [0.46, 0.94], [0.33, 0.95]]), strip([[-0.22, 0.5], [-0.27, 0.32]], 0.02, 0.03)],
  elephant: [soft([[-0.56, 0.44], [-0.55, 0.78], [-0.3, 0.96], [0.1, 0.93], [0.36, 0.86], [0.34, 0.4], [-0.1, 0.36]]), ...legs([-0.46, -0.3, 0.12, 0.27], 0.5, 0.15), soft([[0.2, 0.62], [0.28, 0.98], [0.5, 1.02], [0.62, 0.8], [0.5, 0.56]]), strip([[0.54, 0.8], [0.68, 0.52], [0.66, 0.24], [0.76, 0.12]], 0.18, 0.06), strip([[0.54, 0.58], [0.72, 0.52], [0.82, 0.58]], 0.045, 0.01)],
  sheep: [soft([[-0.55, 0.45], [-0.5, 0.78], [-0.2, 0.95], [0.2, 0.92], [0.44, 0.74], [0.42, 0.42], [0, 0.3]]), ...legs([-0.36, -0.2, 0.18, 0.32], 0.45, 0.09), soft([[0.36, 0.8], [0.5, 0.92], [0.74, 0.66], [0.66, 0.56], [0.44, 0.6]])],
} satisfies Record<string, Outline[]>;

// --- Paper: cards and layers ---

const card = (shapes: Outline | Outline[], tone: Tone, lift = 0, more: Partial<Card> = {}): Card => ({ shapes: Array.isArray(shapes) ? shapes : [shapes], tone, lift, ...more });
/** Tall things stand on this one: it folds down in front of the sky, never through it. */
const upright = (z: number, cards: Card[]): Layer => sheet(z, cards, 81, -1);
const sway = (x: number, n: number, far = 0.008, y = 0): Motion => ({ how: 'rock', far, takes: 4 + (n % 3) * 0.8, about: [x, y], after: n * 1.3 });
const drift = (n: number, far = 0.02, takes = 6): Motion => ({ how: 'drift', far, takes: takes + n * 1.1, after: n * 1.7 });
/** A window: lit when it is dark. */
const pane = (mood: Mood, shapes: Outline[], lift: number, at: Point, far = 0, wide = 0.5): Card =>
  mood.dark > 0.3 ? card(shapes, { top: '#ffd27a', glow: 1.3 }, lift, { shine: { at, wide, much: 0.45, colour: '#ffc873' } }) : card(shapes, mood.bare('#4d4a4c', far), lift);
/** The colour of the ground: snow lies thicker on it than on whatever stands there. */
const earth = (mood: Mood, colour: string, far = 0, more: Partial<Tone> = {}): Tone => (mood.weather === 'snow' ? mood.bare(blend(colour, '#f7f9fb', 0.84), far, more) : mood.tone(colour, far, more));
/** Smoke out of a chimney. */
const smoke = (mood: Mood, x: number, y: number, high: number, lift: number): Card => {
  const at = (t: number, side: number): Point => [x + high * (0.14 * Math.sin(t * 6.5) * (0.3 + t) + side * (0.03 + 0.075 * Math.sin(Math.PI * t ** 1.3))), y + high * t];
  return card({ ring: [...line(18, (t) => at(t, 1 - t ** 6)), ...line(18, (t) => at(1 - t, (1 - t) ** 6 - 1)).slice(1)] }, mood.tone('#f6eee0', 0.2, { high: 0.02 }), lift, { move: sway(x, 0, 0.06, y) });
};
const gulls = (d: Dice, mood: Mood, side: number, colour = '#f7f1e2', count = 3): Card[] =>
  times(count, (n) => card(gull(side * (0.28 + n * 0.14 + d() * 0.05), 0.66 + (n % 2) * 0.09 + d() * 0.05, between(d, 0.032, 0.05)), mood.tone(colour, 0.15), 0.055 + n * 0.006, { part: 'gulls', move: { ...drift(n, 0.035, 7) } }));
/** A butterfly that hangs about one spot; its wings beat. */
const flutter = (mood: Mood, x: number, y: number, s: number, colour: string, n: number, lift: number): Card =>
  card(moved([-1, 1].flatMap((side) => moved([soft([[0.04, 0], [0.3, 0.75], [0.95, 0.85], [0.9, 0.25], [0.62, 0.02], [0.72, -0.45], [0.4, -0.62], [0.06, -0.2]], 3)], 0, 0, 1, side)).concat(strip([[0, 0.4], [0, -0.45]], 0.12, 0.05)), x, y, s), mood.tone(colour), lift, { part: `butterfly${n}`, thick: 0.003, move: { how: 'flap', far: 0.32, takes: 2.6 + n * 0.7, about: [x, y], after: n } });
/** What falls in fair weather at night: nothing if the weather itself sends something down. */
const byNight = (mood: Mood, falls: Falls): Falls | undefined => mood.falls ?? (mood.time === 'night' && mood.weather === 'clear' ? falls : undefined);

const ROOM = {
  back: { z: -0.37, on: () => 0.06, far: 0.4, tall: 0.2 },
  middle: { z: -0.08, on: () => 0, far: 0.14, tall: 0.3 },
  front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
  air: { z: -0.42, on: () => 0.78, far: 0.2, tall: 0.24 },
} satisfies Record<string, Row>;
const room = (other: { [K in keyof typeof ROOM]?: Partial<Row> } = {}): Setting['rows'] =>
  ({ back: { ...ROOM.back, ...other.back }, middle: { ...ROOM.middle, ...other.middle }, front: { ...ROOM.front, ...other.front }, air: { ...ROOM.air, ...other.air } });
/** From a to b, on the left or on the right. */
const beside = (side: number, a: number, b: number): [number, number] => (side > 0 ? [a, b] : [-b, -a]);

/** A broad old tree: roots and arms, and a crown in two greens. */
function oak(d: Dice, mood: Mood, x: number, high: number, wide: number, colour: string, far: number, n: number, lift = 0, bark = '#5b4334'): Card[] {
  const w = high * 0.12;
  const at = (points: Point[]): Point[] => points.map(([a, b]) => [x + a * w, b * high]);
  const more = { part: `tree${n}`, move: sway(x, n, 0.006) };
  const trunk = [{ ring: soft(at([[-1.5, 0], [-0.62, 0.07], [-0.46, 0.25], [-0.6, 0.55], [0.55, 0.55], [0.46, 0.25], [0.7, 0.07], [1.6, 0], [0.4, 0.012], [-0.3, 0.012]]), 4).ring }, strip(at([[-0.2, 0.32], [-1.2, 0.46], [-2, 0.64]]), w * 0.5), strip(at([[0.2, 0.36], [1.1, 0.48], [2.1, 0.62]]), w * 0.5)];
  const leafs = [crown(d, x, high * 0.74, wide * 0.36, high * 0.25), crown(d, x - wide * 0.27, high * 0.62, wide * 0.24, high * 0.16, 8), crown(d, x + wide * 0.27, high * 0.64, wide * 0.24, high * 0.17, 8)];
  const light = [crown(d, x - wide * 0.1, high * 0.8, wide * 0.23, high * 0.14, 8), crown(d, x - wide * 0.3, high * 0.66, wide * 0.13, high * 0.08, 7), crown(d, x + wide * 0.24, high * 0.7, wide * 0.13, high * 0.08, 7)];
  return [card(trunk, mood.tone(bark, far), lift, more), card(leafs, mood.tone(colour, far, { high: high * 0.9 }), lift + 0.012, more), card(light, earth(mood, blend(colour, '#e4dc8a', 0.32), far, { high }), lift + 0.02, more)];
}
/** A palm that leans: a trunk and two hands of leaves. */
function palm(d: Dice, mood: Mood, x: number, high: number, lean: number, far: number, n: number, lift = 0, colour = '#3f7d55', y = 0): Card[] {
  const [tx, ty] = [x + lean * high, y + high * 0.8];
  const long = high * 0.42;
  const more = { part: `palm${n}`, move: sway(x, n, 0.014, y) };
  const hand = (angles: number[], size: number) => angles.map((a) => frond(tx, ty, long * size * between(d, 0.92, 1.08), (a * Math.PI) / 180 + between(d, -0.08, 0.08)));
  return [
    card([strip([[x, y], [x + lean * high * 0.25, y + high * 0.4], [tx, ty]], high * 0.07, high * 0.035)], mood.tone('#8a6844', far), lift, more),
    card(hand([172, 150, 118, 62, 28, 6], 1), mood.tone(colour, far, { high: high * 0.9 }), lift + 0.01, more),
    card(hand([192, 138, 88, 42, -12], 0.74), mood.tone(blend(colour, '#d9d37a', 0.3), far, { high }), lift + 0.018, more),
  ];
}
/** An acacia as flat as an umbrella. */
function acacia(d: Dice, x: number, high: number, wide: number): { trunk: Outline[]; top: Outline[] } {
  const w = high * 0.065;
  const pad = (px: number, py: number, r: number): Outline => {
    const [p, k] = [d() * 7, Math.round(between(d, 5, 7))];
    return { ring: [...line(28, (t) => [px - r + 2 * r * t, py + r * 0.3 * Math.sin(Math.PI * t) ** 0.55 * (0.88 + 0.12 * Math.abs(Math.sin(t * k * 3 + p)))] as Point), ...line(9, (t) => [px + r * 0.94 * (1 - 2 * t), py - r * 0.045 * (1 + Math.sin(t * 19 + p))] as Point)] };
  };
  const fork: Point = [x + w * 0.4, high * 0.36];
  return {
    trunk: [strip([[x, 0], [x + w * 0.1, high * 0.18], fork], w * 1.5, w), ...([[-0.36, 0.7], [-0.12, 0.84], [0.14, 0.84], [0.36, 0.76]] as Point[]).map(([a, b]) => strip([fork, [x + a * wide * 0.45, high * (0.36 + (b - 0.36) * 0.62)], [x + a * wide, high * b]], w * 0.75, w * 0.3))],
    top: [pad(x - wide * 0.26, high * 0.7, wide * 0.24), pad(x + wide * 0.27, high * 0.75, wide * 0.23), pad(x, high * 0.83, wide * 0.34)],
  };
}
/** A mountain with its shadow side and its snow. */
function peak(d: Dice, x: number, high: number, wide: number) {
  const way = (side: number, rough: number): Point[] => line(7, (t, n) => [x + side * wide * (t ** 1.12 + (n % 7 ? between(d, -1, 1) * rough : 0)), high * (1 - t)]);
  const [left, right] = [way(-1, 0.035), way(1, 0.035)];
  const ridge = line(7, (t, n) => [x + wide * (0.16 * t + (n ? (n % 2 ? 0.09 : -0.07) * (0.4 + t) : 0)), high * (1 - t)]);
  const cap = (n: number, zig: number): Point[] => line(zig, (t, k) => [right[n][0] + (left[n][0] - right[n][0]) * t, right[n][1] + (k % zig ? (k % 2 ? -0.13 : 0.05) * high * between(d, 0.7, 1.2) : 0)]);
  return {
    body: { ring: [...left].reverse().concat(right.slice(1)) } as Outline,
    shade: { ring: [...ridge, ...[...right].reverse().slice(0, -1)] } as Outline,
    snow: { ring: [...left.slice(0, 3)].reverse().concat(right.slice(1, 3), cap(2, 7).slice(1, -1)) } as Outline,
  };
}
const mountain = (d: Dice, mood: Mood, x: number, high: number, wide: number, colour: string, far: number, lift: number, white = true): Card[] => {
  const { body, shade, snow } = peak(d, x, high, wide);
  const more = { part: `peak${x}` };
  return [card(body, mood.tone(colour, far, { high }), lift, more), card(shade, mood.tone(blend(colour, '#1f2a48', 0.3), far, { high }), lift + 0.004, more), ...(white ? [card(snow, mood.tone('#fffcf6', far * 0.3, { high: 0.01, glow: 0.15 }), lift + 0.009, more)] : [])];
};
/** A dune: the wind side in the light, the lee behind a crest like an S. */
function dune(mood: Mood, x: number, high: number, wide: number, side: number, colour: string, far: number, lift: number): Card[] {
  const edge = (t: number) => Math.sin((Math.PI / 2) * t) ** 1.7;
  const at = (a: number, b: number): Point => [Math.max(-HALF, Math.min(HALF, x + a * wide * side)), b * high];
  const [up, down] = [line(18, (t) => at(t - 1, edge(t))), line(14, (t) => at(t * 0.85, edge(1 - t) ** 0.8))];
  const crest = line(14, (t) => at(0.1 * t - 0.2 * Math.sin(t * Math.PI * 1.2), 1 - t));
  return [card({ ring: [...up, ...down.slice(1)] }, mood.tone(colour, far, { high: high * 1.1 }), lift), card({ ring: [...down, ...crest.reverse().slice(0, -1)] }, mood.tone(blend(colour, '#6a2f3c', 0.38), far, { high: high * 1.6 }), lift + 0.005)];
}
/** A koppie: slopes of scree, and flat on top. */
function koppie(d: Dice, x: number, high: number, wide: number, flat = 0.42): [Outline, Outline] {
  const edge = (side: number): Point[] => [[1, 0], [0.8, 0.16], [0.63, 0.4], [0.53, 0.62], [0.5, 0.66], [0.47, 0.8], [0.455, 0.82], [flat, 0.97]].map(([a, b]) => [x + side * a * wide * between(d, 0.97, 1.03), b * high]);
  const [left, right] = [edge(-1), edge(1)];
  const top: Point[] = line(5, (t, n) => [x + (2 * t - 1) * flat * wide * 0.96, high * (n % 2 ? 1 : 0.985)]);
  const scree = line(10, (t, n) => [right[4][0] + (left[4][0] - right[4][0]) * t, high * (n % 2 ? 0.58 : 0.68)] as Point);
  return [{ ring: [...left, ...top, ...right.reverse()] }, { ring: [...left.slice(4), ...top, ...right.slice(0, 4), ...scree.slice(1, -1)] }];
}
/** A fence of posts with rails or wires. */
const fence = (from: number, to: number, on: High, high: number, step: number, rails: number[], thin = 0.012, wire = 0.008): Outline[] => {
  const count = Math.max(1, Math.round((to - from) / step));
  const at = (n: number) => from + ((to - from) * n) / count;
  return [...times(count + 1, (n) => ({ ring: box(at(n), on(at(n)) - 0.02, thin, high + 0.02) })), ...rails.flatMap((r) => times(count, (n) => strip([[at(n), on(at(n)) + high * r], [at(n + 1), on(at(n + 1)) + high * r]], wire, wire)))];
};
/** Flowers of one kind in a bed: their green, their petals, their hearts. */
function flowers(d: Dice, spots: Point[], high: [number, number], r: number, kind: 'daisy' | 'tulip' | 'bell') {
  const heads = spots.map(([x, y]): [number, number, number] => [x + between(d, -0.015, 0.015), y + between(d, ...high), r * between(d, 0.85, 1.15)]);
  return {
    green: heads.flatMap(([x, y], n) => [strip([[spots[n][0], spots[n][1]], [x, y]], 0.009, 0.007), leaf(spots[n][0], spots[n][1], (y - spots[n][1]) * 0.6, 0.03, 1.1), leaf(spots[n][0], spots[n][1], (y - spots[n][1]) * 0.55, 0.03, 2.1)]),
    petals: heads.flatMap(([x, y, s]): Outline[] => kind === 'daisy' ? [{ ring: line(40, (t) => { const q = s * (0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * 7))); return [x + q * Math.cos(t * Math.PI * 2), y + q * Math.sin(t * Math.PI * 2)] as Point; }).slice(0, -1) }]
      : kind === 'tulip' ? [{ ring: ([[-0.3, -0.7], [-0.72, -0.2], [-0.66, 0.9], [-0.3, 0.35], [0, 1.05], [0.3, 0.35], [0.66, 0.9], [0.72, -0.2], [0.3, -0.7]] as Point[]).map(([a, b]) => [x + a * s, y + b * s] as const) }]
      : times(6, (k) => round(x + (k % 2 ? 0.4 : -0.4) * s * (1 - k * 0.11), y + s * (k * 0.55 - 1.6), s * (0.5 - k * 0.045)))),
    hearts: kind === 'daisy' ? heads.map(([x, y, s]) => round(x, y, s * 0.32)) : [],
  };
}

/** The sheet at the very back, as large as the sky, for where there is no sky. */
const surface: High = (x) => 1.3 * (0.72 + 0.28 * Math.max(0, Math.sin((Math.PI * (x + HALF)) / HALF / 2)) ** 0.6);
const back: Outline = land(HALF, surface);

/** One row of waves; `long` from crest to crest. */
const surfOf = ({ d, mood }: Making, long: number) => (z: number, high: number, colour: string, far: number, after: number): Layer =>
  sheet(z, [card(waves(d, HALF, high, long * between(d, 0.85, 1.15)), mood.tone(colour, far, { high: 0.11 }), 0, { move: { how: 'drift', far: 0.028, takes: 5 + after, after } })], 80, z < 0.05 ? -1 : 1);

// --- The places ---

/** With people in it the sea is seen from a ship: planks to stand on, a rail, a mast, and the water behind that. */
function onDeck(making: Making, side: number): Setting {
  const { d, mood } = making;
  const surf = surfOf(making, 0.3);
  const wood = '#9a6a44';
  const [post, rail, light] = [mood.tone('#6d4630', 0.05), mood.tone('#7d5236', 0.02), mood.tone('#c99a63', 0)];
  const posts = times(15, (n) => -0.9 + (n * 1.8) / 14);
  const mast = side * 0.74;
  const ropes = times(4, (n) => strip([[mast - side * 0.02, 0.98 - n * 0.01], [mast - side * (0.2 + n * 0.055), 0.2]], 0.005, 0.005));
  const rungs = times(6, (n) => { const y = 0.3 + n * 0.1; const t = (0.98 - y) / 0.78; return strip([[mast - side * (0.02 + 0.18 * t), y], [mast - side * (0.02 + 0.34 * t), y]], 0.005, 0.005); });
  const wheel = { x: -side * 0.7, y: 0.25, r: 0.1 };
  const [coil, pail] = [side * 0.76, -side * 0.84];
  return {
    layers: [
      heaven(making, { more: gulls(d, mood, side) }),
      surf(-0.42, 0.3, '#2f6690', 0.5, 0),
      surf(-0.26, 0.23, '#3579a6', 0.3, 1.3),
      sheet(-0.06, [
        card([{ ring: box(mast, 0, 0.042, 1.02) }, { ring: box(mast, 0.79, 0.4, 0.022) }], mood.tone('#5a3a2a', 0.1), 0, { part: 'mast' }),
        // The sail, rolled up along its yard.
        card(times(5, (n) => ({ ring: line(24, (t) => [mast + (n - 2) * 0.072 + 0.043 * Math.cos(t * 2 * Math.PI), 0.775 + 0.03 * Math.sin(t * 2 * Math.PI)] as Point).slice(0, -1) })), mood.tone('#f3e6c8', 0.05), 0.01, { part: 'mast' }),
        card([...ropes, ...rungs], mood.tone('#3b2d28', 0.1), 0.004, { thick: 0.002, part: 'mast' }),
        card(posts.map((x) => ({ ring: box(x, 0, 0.02, 0.13) })), post, 0.006),
        card([{ ring: box(0, 0.12, 1.86, 0.026) }, { ring: box(0, 0, 1.86, 0.035) }], rail, 0.012),
      ], 81, -1),
      sheet(0.08, [
        card([{ ring: box(wheel.x, 0, 0.05, wheel.y - 0.05) }], post, 0),
        card(times(4, (n) => strip([[wheel.x + Math.cos((n * Math.PI) / 4) * wheel.r * 1.35, wheel.y + Math.sin((n * Math.PI) / 4) * wheel.r * 1.35], [wheel.x - Math.cos((n * Math.PI) / 4) * wheel.r * 1.35, wheel.y - Math.sin((n * Math.PI) / 4) * wheel.r * 1.35]], 0.013, 0.013)), post, 0.008, { part: 'wheel' }),
        card([{ ring: circle(wheel.x, wheel.y, wheel.r, 40), holes: [circle(wheel.x, wheel.y, wheel.r * 0.76, 36)] }, round(wheel.x, wheel.y, wheel.r * 0.24)], light, 0.012, { part: 'wheel' }),
      ], 80),
      sheet(0.5, [
        // A rope that lies coiled up, and a bucket for the deck.
        card([...times(4, (n): Outline => ({ ring: circle(coil, 0.02 + n * 0.017, 0.082 - n * 0.003, 28, 0.24) })), strip([[coil - side * 0.05, 0.012], [coil - side * 0.1, 0.018], [coil - side * 0.135, 0.004]], 0.016, 0.012)], mood.tone('#cfae78'), 0, { part: 'rope' }),
        card([...times(3, (n) => n).flatMap((n) => times(8, (k) => { const u = (k - 3.5) / 4.2; const [x, y] = [coil + u * 0.08, 0.012 + n * 0.017 - 0.017 * Math.sqrt(1 - u * u)]; return strip([[x - 0.004, y], [x + 0.005, y + 0.012]], 0.003, 0.003); })), { ring: circle(coil, 0.074, 0.052, 24, 0.22), holes: [circle(coil, 0.074, 0.045, 24, 0.2)] }], mood.tone('#9c7c4c'), 0.006, { part: 'rope', thick: 0.003 }),
        card({ ring: circle(coil, 0.072, 0.03, 20, 0.22) }, mood.tone('#6d4a34'), 0.007, { part: 'rope', thick: 0.003 }),
        card(strip(line(12, (t) => [pail + 0.05 * Math.cos(Math.PI * t), 0.1 + 0.055 * Math.sin(Math.PI * t)] as Point), 0.006, 0.006, 1), mood.tone('#4a4038'), 0, { part: 'pail' }),
        card({ ring: [[pail - 0.04, 0], [pail + 0.04, 0], [pail + 0.054, 0.104], [pail - 0.054, 0.104]] }, mood.tone('#a8764a'), 0.006, { part: 'pail' }),
        card([{ ring: box(pail, 0.022, 0.094, 0.009) }, { ring: box(pail, 0.076, 0.108, 0.009) }], mood.tone('#4f4540'), 0.012, { part: 'pail' }),
      ], 78),
    ],
    ground: { colour: mood.tone(wood).top, far: mood.tone(wood, 0.25).top, drawn: 'boards' },
    rows: {
      back: { z: -0.34, on: () => 0.1, far: 0.35, tall: 0.24 },
      middle: { z: -0.18, on: () => 0.1, far: 0.2, tall: 0.28 },
      front: { z: 0.34, on: () => 0, far: 0, tall: 0.34 },
      air: { z: -0.4, on: () => 0.72, far: 0.2, tall: 0.24 },
    },
  };
}

/** Nothing but water, and another ship a long way off. */
const water: Place['make'] = (making) => {
  const { d, mood } = making;
  const row = (z: number, high: number, colour: string, far: number, after: number): Layer =>
    sheet(z, [{ shapes: [waves(d, HALF, high, between(d, 0.24, 0.34))], tone: { ...mood.tone(colour, far), low: mood.tone(colour, far + 0.1).top, high: 0.16 }, move: { how: 'drift', far: 0.028, takes: 5 + after, after } }], 80);
  const side = d() < 0.5 ? -1 : 1;
  const sail = side * between(d, 0.3, 0.5);
  const boat = (shapes: Point[][], colour: string, lift: number) =>
    card(moved(shapes.map((ring) => ({ ring })), sail, 0.17, 0.23, side), mood.tone(colour, 0.3), lift, { part: 'sail', move: { how: 'rock', far: 0.05, takes: 6, about: [sail, 0.14] } });
  return {
    layers: [
      heaven(making, { more: [{ shapes: [hills(d, HALF * 0.98, 0.1, 0.32, 1.2)], tone: mood.tone('#4d6a78', 0.8), lift: 0.045 }, ...gulls(d, mood, side)] }),
      // Another ship, a long way off.
      upright(-0.42, [boat([[[-0.4, 0.14], [0.44, 0.14], [0.3, -0.1], [-0.3, -0.1]], [[-0.02, 0.1], [0.02, 0.1], [0.02, 0.98], [-0.02, 0.98]]], '#5a3a34', 0), boat([[[0.05, 0.22], [0.42, 0.22], [0.05, 0.92]], [[-0.05, 0.22], [-0.38, 0.22], [-0.05, 0.78]]], '#fbf1dc', 0.008)]),
      row(-0.34, 0.21, '#2f6690', 0.5, 0),
      row(0.02, 0.17, '#3579a6', 0.28, 1.3),
      row(0.24, 0.15, '#4a96b8', 0.12, 2.1),
      row(0.48, 0.12, '#86c5cf', 0, 3.4),
    ],
    ground: { colour: mood.tone('#3b86ac').top, far: mood.tone('#2f6690', 0.4).top, drawn: 'waves' },
    rows: {
      back: { z: -0.22, on: () => 0.08, far: 0.35, tall: 0.2 },
      middle: { z: -0.1, on: () => 0.05, far: 0.2, tall: 0.3 },
      front: { z: 0.36, on: () => 0.03, far: 0, tall: 0.34 },
      air: { z: -0.4, on: () => 0.72, far: 0.2, tall: 0.24 },
    },
  };
};
const sideOf = (d: Dice) => (d() < 0.5 ? -1 : 1);
const sea: Place = {
  when: 'at sea, a voyage, far from land: people stand on the deck of a ship, and whoever rows or swims is in the water',
  make: (making) => (making.peopled ? onDeck(making, sideOf(making.d)) : water(making)),
};
const deck: Place = {
  when: 'on the deck of a ship: planks, a rail, the wheel and the mast, sailors, a captain, whalers, passengers, a storm at sea',
  make: (making) => onDeck(making, sideOf(making.d)),
};
const openSea: Place = {
  when: 'out on the water itself, no ship under them: a rowing boat, a lifeboat, a raft, a castaway, a swimmer, a shipwreck',
  make: water,
};

const forest: Place = {
  when: 'in a wood, among fir trees',
  make: (making) => {
    const { d, mood } = making;
    const row = (z: number, count: number, low: number, high: number, colour: string, far: number, clear = 0): Layer => {
      const ground: Outline = hills(d, HALF, 0.03, 0.09, 1.4);
      const cards: Card[] = [{ shapes: [ground], tone: earth(mood, colour, far, { high: 0.2 }), lift: 0.012 }];
      for (let n = 0; n < count; n++) {
        const x = -0.86 + (1.72 * (n + between(d, 0.2, 0.8))) / count;
        if (Math.abs(x) >= clear) cards.push({ shapes: [fir(d, x, between(d, low, high))], tone: mood.tone(colour, far + 0.04 * (n % 2), { high: 0.4 }), lift: n % 2 ? 0.02 : 0, part: `tree${n}`, move: { how: 'rock', far: 0.008, takes: 4 + (n % 3), about: [x, 0], after: n } });
      }
      return z < 0.3 ? upright(z, cards) : sheet(z, cards);
    };
    return {
      layers: [
        heaven(making, { clouds: 1, more: [{ shapes: [hills(d, HALF * 0.98, 0.34, 0.62, 1.5)], tone: mood.tone('#4f6b5c', 0.85, { high: 0.5 }), lift: 0.05 }] }),
        row(-0.44, 13, 0.42, 0.7, '#2f5a48', 0.62),
        row(-0.26, 9, 0.45, 0.8, '#28533f', 0.36, 0.16),
        row(0.06, 8, 0.4, 0.68, '#1f4a38', 0.14, 0.48),
        row(0.5, 6, 0.22, 0.36, '#163a30', 0, 0.68),
      ],
      ground: { colour: mood.tone('#5d7f4c').top, far: mood.tone('#5d7f4c', 0.6).top, drawn: 'grass' },
      rows: {
        back: { z: -0.34, on: () => 0.07, far: 0.45, tall: 0.22 },
        middle: { z: -0.08, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.27, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.8, far: 0.2, tall: 0.24 },
      },
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const coast: Place = {
  when: 'where the land meets the sea: a beach, cliffs, a bay, smugglers',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const rock = pick(d, ['#efe3c9', '#d99a6c', '#c9b496']);
    // Drawn as if the land were on the right.
    const brow = (high: number, rise: number) => (t: number) => high * (1 + rise * (1 - t) ** 1.4 + 0.03 * Math.sin(t * 7));
    const cliff = (edge: number, high: number, rise: number, far: number, lift: number): Card[] => {
      const face: Point[] = [[edge, 0.92], [edge + 0.03, 0.8], [edge - 0.02, 0.62], [edge - 0.01, 0.5], [edge - 0.06, 0.36], [edge - 0.05, 0.22], [edge - 0.12, 0.1], [edge - 0.13, 0]].map(([a, b]) => [a + between(d, -0.012, 0.012), b * high]);
      const down = brow(high, rise);
      const top = line(14, (t) => [HALF + (edge + 0.03 - HALF) * t, down(t)] as Point);
      const turf = line(22, (t, n) => [edge - 0.015 + (HALF - edge + 0.015) * t, down(1 - t) - (n % 2 ? 0.075 : 0.035) - 0.04 * t] as Point);
      const crack = times(4, (n) => { const y = high * (0.76 - n * 0.18); return strip([[edge + 0.02 + 0.05 * (n % 2), y], [edge + 0.2, y + 0.01], [edge + 0.36 + 0.06 * n, y + 0.05]], 0.016, 0.003); });
      return [card(moved([{ ring: [[HALF, 0], ...top, ...face] }], 0, 0, 1, side), mood.tone(rock, far, { high }), lift), card(moved(crack, 0, 0, 1, side), mood.tone(blend(rock, '#7a5a52', 0.45), far), lift + 0.004), card(moved([{ ring: [...top, ...turf] }], 0, 0, 1, side), mood.tone('#7d9a55', far, { high }), lift + 0.012)];
    };
    const [near, far] = [between(d, 0.2, 0.26), between(d, -0.2, -0.08)];
    const surf = surfOf(making, 0.31);
    // A white cottage up there, with its lamp lit at night.
    const [cx, cy] = [0.13 * side, brow(0.4, 0.75)((HALF - 0.13) / (HALF - far - 0.03)) - 0.015];
    const cottage: Card[] = [
      card([{ ring: box(cx, cy, 0.13, 0.07) }, { ring: box(cx + 0.045, cy + 0.08, 0.02, 0.055) }], mood.bare('#fdf6e6', 0.14), 0, { part: 'cottage' }), card({ ring: [[-0.08, 0.06], [-0.055, 0.115], [0.055, 0.115], [0.08, 0.06]].map(([a, b]) => [cx + a, cy + b] as const) }, mood.tone('#4f6272', 0.16), 0.008, { part: 'cottage' }),
      pane(mood, [-0.036, 0.036].map((a) => ({ ring: box(cx + a, cy + 0.022, 0.022, 0.028) })), 0.0095, [cx, cy + 0.04], 0.2, 0.5),
    ];
    const dunes = (x: number) => 0.035 + 0.1 * Math.max(0, x * side) ** 2 + 0.05 * Math.max(0, -x * side) ** 3;
    const stack = moved([{ ring: [[-0.12, 0], [-0.1, 0.16], [-0.075, 0.27], [0.02, 0.3], [0.08, 0.26], [0.13, 0.12], [0.15, 0], [0.075, 0], ...line(8, (t) => [0.02 + 0.055 * Math.cos(t * Math.PI), 0.06 + 0.09 * Math.sin(t * Math.PI)] as Point), [-0.035, 0]] }], -0.52 * side, 0.02, 1, side);
    return {
      layers: [
        heaven(making, { more: [card(land(HALF * 0.98, () => 0.24), earth(mood, '#3f83a0', 0.35, { high: 0.26 }), 0.04), card(moved([{ ring: [[0.2, 0.2], [0.24, 0.31], [0.5, 0.38], [0.9, 0.42], [0.9, 0.2]] }], 0, 0, 1, side), mood.tone(rock, 0.72, { high: 0.5 }), 0.05), ...gulls(d, mood, -side)] }),
        upright(-0.47, [...cottage, ...cliff(far, 0.4, 0.75, 0.34, 0.016), card(stack, mood.tone(rock, 0.3), 0.004)]),
        surf(-0.38, 0.1, '#3f8aa8', 0.26, 0),
        sheet(-0.24, cliff(near, 0.24, 0.7, 0.1, 0)),
        surf(-0.02, 0.075, '#6fb7bd', 0.06, 1.4),
        surf(0.1, 0.05, '#f5efdf', 0, 2.2),
        sheet(0.49, [card(land(HALF, dunes), earth(mood, '#e9cd96', 0, { high: 0.12 })), card(times(9, (n) => { const x = side * (n < 6 ? 0.9 - n * 0.075 : -0.86 + (n - 6) * 0.07); return tuft(d, x, dunes(x) - 0.01, between(d, 0.1, 0.19)); }), mood.tone('#93994f', 0, { high: 0.2 }), 0.01, { move: sway(0.6 * side, 1, 0.01) }), card([{ ring: star(-0.2 * side, 0.03, 0.026, 5, 0.45) }], mood.tone('#d8694c'), 0.012, { part: 'star' })]),
      ],
      ground: { colour: mood.tone('#ecd3a0').top, far: mood.tone('#58a9b8', 0.1).top, drawn: 'sand' },
      rows: room({ back: { z: -0.31, on: (x) => (x * side > near ? 0.21 : 0.03), far: 0.25, taken: [beside(side, -1, near - 0.04)] }, middle: { z: -0.12, on: () => 0.015, far: 0.1 } }),
    };
  },
};

const river: Place = {
  when: 'on or beside a river or a lake, a ferry, fishing, a bridge in the country',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    // A bank from one side of the page to where the water begins.
    const bank = (way: number, to: number, high: number): Outline => ({ ring: moved([{ ring: [[HALF, 0], ...line(18, (t) => [HALF + (to - HALF) * t, high * (1 - t ** 3) * (1 + 0.12 * Math.sin(t * 9 + high * 40)) + 0.004] as Point), [to, 0]] }], 0, 0, 1, way)[0].ring });
    const poplar = (x: number, high: number, y = 0) => soft([[x - 0.012, y], [x - high * 0.13, y + high * 0.3], [x - high * 0.1, y + high * 0.7], [x, y + high], [x + high * 0.1, y + high * 0.68], [x + high * 0.13, y + high * 0.28], [x + 0.012, y]], 4);
    const bridge = (x: number, wide: number, high: number): Outline => {
      const deck = (t: number) => high * (0.72 + 0.28 * Math.sin(Math.PI * t));
      return { ring: [[x - wide / 2, 0], ...line(20, (t) => [x + (t - 0.5) * wide, deck(t)] as Point), [x + wide / 2, 0]], holes: [[-0.29, 0.17, 0.6], [0, 0.22, 0.78], [0.29, 0.17, 0.6]].map(([a, w, h]) => arch(x + a * wide, 0.002, w * wide, h * high)) };
    };
    const willow = -side * between(d, 0.6, 0.66);
    const strands = times(15, (n) => { const t = n / 14 - 0.5; const [x, top] = [willow + t * 0.5, 0.56 + 0.12 * Math.cos(t * 3)]; const low = 0.12 + 0.16 * Math.abs(Math.sin(n * 2.3)); return strip([[x * 0.6 + willow * 0.4, top], [x, top - 0.08], [x + t * 0.05, (top + low) / 2], [x + t * 0.02, low]], 0.034, 0.012, 3); });
    const surf = surfOf(making, 0.24);
    const lily = side * between(d, 0.2, 0.4);
    return {
      layers: [
        heaven(making, { more: [card(hills(d, HALF * 0.98, 0.3, 0.52, 1.3), earth(mood, '#6c8f86', 0.8, { high: 0.5 }), 0.045)] }),
        upright(-0.47, [
          card([...times(6, (n) => poplar(side * (0.38 + n * 0.09), between(d, 0.34, 0.5), 0.07)), ...times(3, (n) => poplar(-side * (0.6 + n * 0.12), between(d, 0.28, 0.4), 0.07))], mood.tone('#5d8464', 0.5, { high: 0.5 }), 0),
          card([bank(1, 0.05, 0.13), bank(-1, 0.12, 0.11)], earth(mood, '#87a566', 0.46, { high: 0.15 }), 0.012),
        ]),
        upright(-0.3, [card(bridge(0.08 * side, 1.02, 0.27), mood.tone('#c7a98a', 0.22, { high: 0.3 }), 0), card(strip(line(12, (t) => [0.08 * side + (t - 0.5) * 1.04, 0.27 * (0.74 + 0.28 * Math.sin(Math.PI * t))] as Point), 0.028, 0.028, 1), mood.tone('#8f6f5c', 0.2), 0.008), card([bank(side, 0.42, 0.17), bank(-side, 0.36, 0.13)], earth(mood, '#6f9450', 0.26, { high: 0.18 }), 0.02)]),
        surf(-0.17, 0.085, '#4a9db0', 0.14, 0),
        surf(-0.06, 0.07, '#5fb0bb', 0.06, 1.6),
        upright(0.02, [
          card([strip([[willow, 0], [willow + 0.02 * side, 0.3], [willow - 0.02 * side, 0.6]], 0.1, 0.04), strip([[willow, 0.36], [willow + 0.14, 0.58]], 0.04), strip([[willow, 0.36], [willow - 0.14, 0.58]], 0.04)], mood.tone('#66503e', 0.1), 0, { part: 'willow' }),
          card(crown(d, willow, 0.6, 0.24, 0.13, 9), mood.tone('#5d8a4c', 0.08, { high: 0.7 }), 0.01, { part: 'willow', move: sway(willow, 0) }),
          card(strands, mood.tone('#7da255', 0.06, { high: 0.65 }), 0.02, { part: 'willow', move: sway(willow, 0, 0.02, 0.62) }),
          card([bank(-side, 0.38, 0.11), bank(side, 0.66, 0.08)], earth(mood, '#5d8745', 0.08, { high: 0.12 }), 0.03),
        ]),
        sheet(0.12, [
          card(meadow(d, (x) => 0.03 + 0.05 * Math.abs(x) ** 2 + 0.008 * Math.sin(x * 9), 0.028, 120), earth(mood, '#6a9a4c', 0.04, { high: 0.1 }), 0.012),
          card(times(7, (n) => { const x = (n % 2 ? 1 : -1) * (0.86 - n * 0.05); return tuft(d, x, 0.04, between(d, 0.12, 0.2), 0.06, 5); }), mood.tone('#4d7a4c', 0.05, { high: 0.2 }), 0, { move: sway(0, 1, 0.006) }),
        ]),
        sheet(0.46, [
          card(meadow(d, (x) => 0.03 + 0.09 * Math.abs(x) ** 2.2, 0.035), earth(mood, '#4a7440', 0, { high: 0.14 })),
          card(times(9, (n) => { const x = (n % 2 ? 1 : -1) * (0.88 - n * 0.038); return tuft(d, x, 0.06, between(d, 0.2, 0.32), 0.07, 5); }), mood.tone('#3c6547', 0, { high: 0.3 }), 0.01, { move: sway(0, 2, 0.006) }),
          card(times(8, (n) => { const x = (n % 2 ? 1 : -1) * (0.86 - n * 0.045); return [strip([[x, 0.05], [x + 0.006, 0.26 + 0.05 * (n % 3)]], 0.007, 0.006), { ring: circle(x + 0.006, 0.28 + 0.05 * (n % 3), 0.013, 12, 3) }]; }).flat(), mood.tone('#7a4a30'), 0.02, { move: sway(0, 2, 0.006) }),
          card([-0.09, -0.03, 0.05].map((x, n) => ({ ring: star(lily + x, 0.075 + 0.02 * (n % 2), 0.024, 7, 0.55) })), mood.tone('#fbf3e0'), 0.016), card([-0.09, -0.03, 0.05].map((x, n) => round(lily + x, 0.075 + 0.02 * (n % 2), 0.008)), mood.tone('#e8b53f'), 0.024),
        ]),
      ],
      ground: { colour: mood.tone('#7da653').top, far: mood.tone('#2f86a4', 0.1).top, drawn: 'grass' },
      // Boats lie in the water behind the near bank; whoever walks stands on it.
      rows: room({ back: { z: -0.4, on: (x) => 0.08 * Math.abs(x), far: 0.4 }, middle: { z: 0.05, on: () => 0.01, far: 0.08 }, front: { z: 0.32 } }),
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const wood: Place = {
  when: 'under broad old trees: an oak wood, a park, an enchanted wood, Robin Hood',
  make: (making) => {
    const { d, mood } = making;
    const autumn = d() < 0.3 && mood.weather !== 'snow';
    const [a, b, c] = autumn ? ['#c98a3a', '#b8622c', '#8f3f26'] : ['#8fae55', '#5f8a45', '#3b6a3e'];
    const side = d() < 0.5 ? -1 : 1;
    const grey = (x: number, high: number, w: number): Outline[] => [strip([[x, 0], [x + 0.01, high * 0.5], [x - 0.01, high]], w, w * 0.5), strip([[x, high * 0.5], [x + 0.07, high * 0.8]], w * 0.5), strip([[x, high * 0.56], [x - 0.07, high * 0.84]], w * 0.5)];
    const ground = rolling(d, 0.03, 0.09);
    const caps = times(5, (n) => { const x = side * (n < 3 ? 0.62 + n * 0.075 : -0.72 - (n - 3) * 0.08); return { x, y: 0.04, s: between(d, 0.035, 0.06) }; });
    return {
      layers: [
        heaven(making, { clouds: 1, more: [card(times(9, (n) => crown(d, -0.8 + n * 0.2, 0.38 + 0.1 * Math.abs(n - 4) * 0.5 + d() * 0.06, 0.17, 0.2)).concat(land(0.9, () => 0.36)), mood.tone(a, 0.75, { high: 0.7 }), 0.05)] }),
        upright(-0.47, [
          card(times(9, (n) => grey(-0.8 + n * 0.2 + between(d, -0.04, 0.04), 0.62, 0.04)).flat(), mood.tone('#6d5a4a', 0.52), 0),
          card(times(8, (n) => crown(d, (n - 3.5) * 0.21, 0.58 + 0.055 * Math.abs(n - 3.5) + d() * 0.06, 0.155, 0.17)), mood.tone(a, 0.46, { high: 0.8 }), 0.012),
          card(land(HALF, rolling(d, 0.05, 0.11)), earth(mood, '#7f9a55', 0.46), 0.024),
        ]),
        upright(-0.27, [...oak(d, mood, -0.6 + d() * 0.06, 0.94, 0.6, b, 0.22, 1), ...oak(d, mood, 0.58 - d() * 0.06, 0.88, 0.62, b, 0.24, 2, 0.004), card(land(HALF, ground), earth(mood, '#6d8d4a', 0.24, { high: 0.14 }), 0.045)]),
        upright(0.02, [...oak(d, mood, side * 0.69, 0.74, 0.44, c, 0.05, 3), card(meadow(d, (x) => 0.012 + 0.07 * Math.abs(x) ** 3, 0.03), earth(mood, '#557c42', 0.06, { high: 0.1 }), 0.04)]),
        sheet(0.48, [
          card(meadow(d, (x) => 0.02 + 0.08 * Math.abs(x) ** 2.5, 0.03), earth(mood, '#3f6638', 0, { high: 0.14 })),
          card(times(6, (n) => { const x = (n % 2 ? 1 : -1) * (0.84 - n * 0.05); return [2.6, 2.1, 1.57, 1.05, 0.55].map((r, k) => frond(x, 0.03, between(d, 0.15, 0.2) * (k === 2 ? 1.1 : 1), r, 0.3)); }).flat(), mood.tone('#4f7f45', 0, { high: 0.2 }), 0.01, { move: sway(0, 1, 0.006) }),
          card(caps.map(({ x, y, s }) => strip([[x, 0], [x, y + s]], s * 0.5, s * 0.4)), mood.tone('#f3e6cd'), 0.02, { part: 'caps' }),
          card(caps.map(({ x, y, s }) => ({ ring: [...line(12, (t) => [x + s * Math.cos(t * Math.PI), y + s * 0.8 + s * 0.85 * Math.sin(t * Math.PI)] as Point)], holes: [[-0.4, 1.2], [0.05, 1.4], [0.45, 1.15]].map(([p, q]) => circle(x + p * s, y + q * s, s * 0.13, 8)) })), mood.bare('#c0432f'), 0.03, { part: 'caps' }),
        ]),
      ],
      ground: { colour: mood.tone(autumn ? '#94814a' : '#67874a').top, far: mood.tone('#8fa45e', 0.5).top, drawn: 'grass' },
      rows: room({ back: { on: () => 0.07, taken: [[-0.72, -0.48], [0.48, 0.72]] }, middle: { taken: [beside(side, 0.6, 0.8)] } }),
      falls: autumn ? mood.falls ?? 'leaves' : byNight(mood, 'fireflies'),
    };
  },
};

const jungle: Place = {
  when: 'a jungle or rain forest, tropical, lianas and wild beasts',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const fall = side * between(d, 0.16, 0.24);
    const hot = pick(d, ['#e2574c', '#e8803a', '#d84f86']);
    const liana = (x: number, top: number, low: number, n: number): Card => card([strip([[x, top], [x + 0.02, (top + low) / 2], [x - 0.01, low]], 0.013, 0.008), ...times(4, (k) => leaf(x + 0.01, low + ((top - low) * (k + 0.3)) / 4, 0.07, 0.036, k % 2 ? -0.7 : -2.4))], mood.tone('#3f7a4d', 0.16), 0.03 + n * 0.006, { move: sway(x, n, 0.035, top) });
    // Big leaves out of one foot, those behind darker.
    const clump = (x: number, size: number, angles: number[], colour: string, far: number, lift: number, veins: number, n: number): Card => card(angles.map((g) => (g * Math.PI) / 180).map((g) => leaf(x, 0.01, size * between(d, 0.9, 1.1) * (1 - 0.42 * Math.max(0, Math.cos(g) * Math.sign(x))), size * 0.36, g, veins)), mood.tone(colour, far, { high: size }), lift, { part: `clump${n}`, move: sway(x, n, 0.014) });
    const blooms = [[-0.83, 0.15], [-0.7, 0.08], [0.7, 0.14], [0.82, 0.08]].map(([x, y]): Point => [x + d() * 0.03, y + d() * 0.03]);
    return {
      layers: [
        heaven(making, {
          clouds: 1, more: [
            card(hills(d, HALF * 0.98, 0.62, 0.86, 1.3), mood.tone('#3f8a78', 0.7, { high: 0.8 }), 0.036),
            card({ ring: moved([{ ring: [[-0.95, 0], [-0.93, 0.62], [-0.7, 0.72], [-0.3, 0.7], [-0.1, 0.66], [0.1, 0.67], [0.3, 0.73], [0.62, 0.68], [0.6, 0]] }], fall, 0, 1)[0].ring.map(([x, y]) => [Math.max(-0.9, Math.min(0.9, x)), y] as const) }, mood.tone('#4a8f6c', 0.46, { high: 0.7 }), 0.046),
            card(strip([[fall, 0.68], [fall + 0.012, 0.5], [fall - 0.004, 0.1]], 0.12, 0.19), mood.tone('#f3f7ec', 0.12, { high: 0.02 }), 0.054, { thick: 0.003 }),
            card([strip([[fall - 0.034, 0.64], [fall - 0.044, 0.2]], 0.01, 0.015), strip([[fall + 0.004, 0.52], [fall + 0.002, 0.2]], 0.008, 0.013), strip([[fall + 0.038, 0.6], [fall + 0.05, 0.16]], 0.009, 0.014)], mood.tone('#a9d3cf', 0.2), 0.058, { thick: 0.003, move: { how: 'bob', far: 0.02, takes: 2.6 } }),
          ],
        }),
        upright(-0.47, [card([...times(7, (n) => crown(d, (n - 3) * 0.27, 0.2 + 0.05 * Math.abs(n - 3) + d() * 0.05, 0.17, 0.13)), land(HALF, () => 0.16)], mood.tone('#3f8a5a', 0.32, { high: 0.4 }), 0.02), ...palm(d, mood, -0.62, 0.86, 0.06, 0.46, 1, 0, '#4a8a62'), ...palm(d, mood, 0.66, 0.8, -0.08, 0.46, 2, 0.002, '#4a8a62')]),
        upright(-0.27, [
          ...[-1, 1].flatMap((way, n) => {
            const x = way * 0.73;
            const at = (points: Point[]): Point[] => points.map(([p, q]) => [x + p * way, q]);
            return [
              card([{ ring: soft(at([[0.15, 0], [0.07, 0.12], [0.055, 0.4], [0.08, 0.72], [-0.05, 0.72], [-0.045, 0.4], [-0.07, 0.14], [-0.2, 0.0]]), 4).ring }, strip(at([[-0.02, 0.44], [-0.14, 0.58], [-0.3, 0.68]]), 0.045, 0.02), strip(at([[-0.05, 0.12], [-0.1, 0.05], [-0.26, 0]]), 0.04, 0.012)], mood.tone('#5a4b3c', 0.2, { high: 0.6 }), n * 0.003, { part: `giant${n}` }),
              card([crown(d, x - way * 0.02, 0.8, 0.19, 0.1, 10), crown(d, x - way * 0.24, 0.72, 0.16, 0.075, 9), crown(d, x + way * 0.02, 0.62, 0.13, 0.065, 8)], mood.tone('#2f6a4a', 0.18, { high: 0.9 }), 0.012 + n * 0.003, { part: `giant${n}` }),
              card([...[0.1, 0.02, -0.06, -0.14, -0.22, -0.3].map((p, k) => leaf(x + p * way, 0.73 - (k > 2 ? 0.06 : 0.0) - 0.02 * (k % 2), 0.13, 0.05, -1.57 + way * (0.35 - k * 0.12))), crown(d, x - way * 0.08, 0.84, 0.11, 0.05, 8), crown(d, x - way * 0.27, 0.745, 0.08, 0.035, 7)], mood.tone('#4f9150', 0.16, { high: 0.9 }), 0.02 + n * 0.003, { part: `giant${n}` }),
            ];
          }),
          liana(-0.42, 0.68, 0.34, 0), liana(-0.6, 0.66, 0.24, 1), liana(0.46, 0.68, 0.28, 2), liana(0.63, 0.64, 0.4, 3),
          card(meadow(d, rolling(d, 0.04, 0.1), 0.05, 60), mood.tone('#3f7a50', 0.22, { high: 0.14 }), 0.055),
        ]),
        upright(0.08, [...(mood.falls || mood.dark > 0.9 ? [] : [flutter(mood, side * 0.34, 0.36, 0.075, '#4aa3e0', 0, 0.05), flutter(mood, -side * 0.42, 0.27, 0.06, '#f0b63f', 1, 0.055)]), clump(-0.7, 0.4, [150, 120, 92, 64, 38], '#2d6a4a', 0.07, 0, 4, 1), clump(0.7, 0.38, [142, 114, 86, 60, 30], '#2d6a4a', 0.07, 0.002, 4, 2), clump(-0.66, 0.25, [140, 105, 70, 40], '#5b9a4e', 0.03, 0.012, 3, 3), clump(0.68, 0.25, [140, 108, 74, 42], '#5b9a4e', 0.03, 0.014, 3, 4)]),
        sheet(0.48, [
          card(meadow(d, (x) => 0.02 + 0.09 * Math.abs(x) ** 3, 0.03), mood.tone('#1f5140', 0, { high: 0.14 }), 0.02),
          clump(-0.77, 0.22, [146, 112, 78, 46, 20], '#1d5542', 0, 0, 4, 5), clump(0.77, 0.22, [160, 134, 102, 68, 34], '#1d5542', 0, 0.001, 4, 6),
          card(blooms.flatMap(([x, y]) => [strip([[x, 0.02], [x, y]], 0.01, 0.008), ...[2.5, 2, 1.57, 1.14, 0.64].map((g) => leaf(x, y, 0.075, 0.032, g))]), { ...mood.tone(hot), glow: mood.dark > 0.9 ? 0.45 : 0 }, 0.03, { part: 'blooms', move: sway(0, 3, 0.005) }),
        ]),
      ],
      ground: { colour: mood.tone('#4d7a48').top, far: mood.tone('#5f9a74', 0.4).top, drawn: 'grass' },
      rows: room({ back: { on: () => 0.05 }, middle: { taken: [[-0.95, -0.72], [0.72, 0.95]] }, air: { on: () => 0.7 } }),
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const mountains: Place = {
  when: 'high mountains, a climb, a pass, the Alps, dragons and dwarfs',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const top = between(d, 0.92, 1.02);
    const low = rolling(d, 0.05, 0.12);
    const firs = (spots: [number, number][], y: High) => spots.map(([x, h]) => fir(d, x, h, y(x) - 0.02));
    const slope: High = (x) => 0.04 + 0.2 * Math.max(0, x * side) ** 1.6;
    const hut = -side * between(d, 0.56, 0.68);
    const foot = low(hut) - 0.015;
    return {
      layers: [
        heaven(making, { more: [...mountain(d, mood, -side * 0.5, 0.74, 0.5, '#6b83a0', 0.68, 0.034), ...mountain(d, mood, side * 0.62, 0.66, 0.4, '#6b83a0', 0.72, 0.05), card(gull(-side * 0.42, 0.9, 0.085), mood.tone('#4a3a3c', 0.1), 0.068, { part: 'eagle', move: drift(1, 0.06, 13) })] }),
        upright(-0.47, [...mountain(d, mood, side * 0.14, top, 0.62, '#5c7391', 0.34, 0), ...mountain(d, mood, -side * 0.56, 0.6, 0.38, '#54708a', 0.3, 0.018), ...mountain(d, mood, side * 0.68, 0.52, 0.3, '#54708a', 0.28, 0.034)]),
        upright(-0.28, [card(land(HALF, rolling(d, 0.1, 0.24, 1.4)), earth(mood, '#4d7568', 0.26, { high: 0.26 }), 0.01), card(firs(times(13, (n) => [-0.86 + n * 0.143 + between(d, -0.03, 0.03), between(d, 0.14, 0.26)]), () => 0.09), mood.tone('#335c50', 0.2, { high: 0.3 }), 0.02), card(land(HALF, low), earth(mood, '#7d9a5c', 0.18, { high: 0.14 }), 0.032),
          ...(mood.weather === 'storm' ? [] : [smoke(mood, hut + 0.045, foot + 0.17, 0.2, 0.034)]),
          card([{ ring: box(hut, foot, 0.19, 0.1) }, { ring: box(hut + 0.045, foot + 0.1, 0.022, 0.08) }], mood.bare('#8a5a3c', 0.1), 0.04, { part: 'hut' }), card({ ring: [[-0.135, 0.075], [0, 0.175], [0.135, 0.075], [0.115, 0.06], [0, 0.14], [-0.115, 0.06]].map(([a, b]) => [hut + a, foot + b] as const) }, mood.tone('#4d3a3a', 0.08), 0.048, { part: 'hut' }),
          card({ ring: [[hut - 0.08, foot + 0.1], [hut + 0.08, foot + 0.1], [hut, foot + 0.15]] }, mood.bare('#a9764e', 0.1), 0.044, { part: 'hut' }), pane(mood, [-0.05, 0.05].map((x) => ({ ring: box(hut + x, foot + 0.04, 0.034, 0.036) })), 0.05, [hut, foot + 0.06], 0.1, 0.5)]),
        upright(0, [card(firs([[0.62, 0.42], [0.74, 0.56], [0.86, 0.4]].map(([x, h]) => [x * side, h * between(d, 0.9, 1.1)]), slope), mood.tone('#24503f', 0.05, { high: 0.5 }), 0, { part: 'firs', move: sway(0.74 * side, 1) }), card(land(HALF, slope), earth(mood, '#6d9150', 0.06, { high: 0.2 }), 0.014)]),
        sheet(0.49, [card(meadow(d, (x) => 0.02 + 0.05 * Math.abs(x) ** 2, 0.022), earth(mood, '#527a42', 0, { high: 0.12 })), card([boulder(d, -0.76 * side, 0.26, 0.17), boulder(d, -0.6 * side, 0.15, 0.09), boulder(d, 0.82 * side, 0.18, 0.1)], mood.tone('#8a8f98', 0, { high: 0.2 }), 0.012), card([[-0.47, 0.05], [-0.4, 0.075], [-0.33, 0.045], [0.5, 0.05], [0.57, 0.08], [0.64, 0.055], [0.71, 0.085]].map(([x, y]) => ({ ring: star(x * side, y + 0.03, 0.03, 7, 0.5) })), mood.tone('#fdf6e4'), 0.02), card([[-0.47, 0.05], [-0.4, 0.075], [-0.33, 0.045], [0.5, 0.05], [0.57, 0.08], [0.64, 0.055], [0.71, 0.085]].map(([x, y]) => round(x * side, y + 0.03, 0.009)), mood.tone('#e3ae3c'), 0.028)]),
      ],
      ground: { colour: mood.tone('#6f9250').top, far: mood.tone('#7d9f72', 0.5).top, drawn: 'grass' },
      rows: room({ back: { z: -0.35, on: () => 0.13, far: 0.3, taken: [[hut - 0.14, hut + 0.14]] }, middle: { taken: [beside(side, 0.62, 0.95)] } }),
    };
  },
};

const desert: Place = {
  when: 'a sandy desert, dunes, a caravan, an oasis, the Arabian Nights',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const sand = pick(d, ['#e9b872', '#e3a05e', '#ecc58c']);
    const oasis = -side * between(d, 0.58, 0.66);
    const walk = side * between(d, 0.05, 0.12);
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 0 : 3, more: [card(land(HALF * 0.98, rolling(d, 0.24, 0.4, 1.3)), mood.tone(sand, 0.72, { high: 0.4 }), 0.045)] }),
        upright(-0.47, [...dune(mood, -side * 0.34, 0.5, 0.75, side, sand, 0.4, 0), ...dune(mood, side * 0.5, 0.36, 0.7, side, sand, 0.32, 0.012)]),
        upright(-0.36, [card(times(4, (n) => moved(BEASTS.camel, walk + side * n * 0.17, 0.155 + 0.012 * Math.sin(n * 2), 0.12, side)).flat(), mood.tone('#7a4a34', 0.16), 0, { part: 'caravan', move: { how: 'drift', far: 0.03, takes: 22 } }), card(land(HALF, (x) => 0.16 + 0.02 * Math.sin(x * 4) - 0.1 * Math.max(0, -x * side - 0.1)), mood.tone(sand, 0.24, { high: 0.2 }), 0.012)]),
        upright(-0.1, [...palm(d, mood, oasis, 0.62, 0.12 * side, 0.1, 1), ...palm(d, mood, oasis + 0.05 * side, 0.46, 0.3 * side, 0.12, 2, 0.003), ...palm(d, mood, oasis - 0.08 * side, 0.5, -0.12 * side, 0.12, 3, 0.006), card([-0.16, -0.05, 0.09, 0.18].map((x) => tuft(d, oasis + x, 0.02, 0.12)), mood.tone('#6f8a4a', 0.1), 0.03), card(land(HALF, (x) => 0.012 + 0.07 * Math.exp(-(((x - oasis) / 0.24) ** 2))), mood.tone(sand, 0.1, { high: 0.1 }), 0.036)]),
        sheet(0.5, [...dune(mood, side * 0.6, 0.19, 0.5, side, sand, 0, 0.006), card(land(HALF, (x) => 0.02 + 0.07 * Math.max(0, -x * side) ** 2), mood.tone(sand, 0, { high: 0.12 }), 0), card([tuft(d, -side * 0.8, 0.05, 0.14), tuft(d, -side * 0.7, 0.04, 0.09), tuft(d, side * 0.42, 0.02, 0.1)], mood.tone('#a08748'), 0.016, { move: sway(0, 1, 0.006) })]),
      ],
      ground: { colour: mood.tone(sand).top, far: mood.tone(sand, 0.4).top, drawn: 'sand' },
      rows: room({ back: { z: -0.28, on: () => 0.02, far: 0.2 }, middle: { z: -0.02, taken: [[oasis - 0.12, oasis + 0.12]] } }),
    };
  },
};

const savanna: Place = {
  when: 'African grassland: a safari, lions, elephants, the Serengeti or the bushveld',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const gold = pick(d, ['#dcae55', '#d79a4a', '#cdb060']);
    const flat = (h: number, wave = 0.012): High => { const p = d() * 7; return (x) => h + wave * Math.sin(x * 3 + p); };
    const [far, mid] = [acacia(d, -side * 0.5, 0.42, 0.5), acacia(d, side * 0.22, 0.34, 0.38)];
    const big = acacia(d, side * 0.6, 0.8, 0.6);
    const herd = d() < 0.5 ? ([['giraffe', -0.1, 0.27], ['giraffe', -0.24, 0.22], ['giraffe', 0.0, 0.17]] as const) : ([['elephant', -0.02, 0.15], ['elephant', -0.22, 0.13], ['elephant', -0.36, 0.08]] as const);
    const [y1, y2, y3] = [flat(0.15), flat(0.09), flat(0.035)];
    const more = { part: 'acacia', move: sway(side * 0.6, 1, 0.005) };
    const tops = big.top.map((o) => ({ ring: o.ring.map(([x, y]) => [x * 0.86 + side * 0.6 * 0.14 - 0.012, y * 0.94 + 0.055] as const) }));
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, more: [card({ ring: [[-0.9, 0], [-0.9, 0.26], ...line(20, (t) => { const u = Math.abs(t - 0.5) * 2; return [side * 0.3 + (t - 0.5) * 1.1, 0.26 + 0.24 * (1 - Math.min(1, Math.max(0, u - 0.16) / 0.84)) ** 1.6] as Point; }), [0.9, 0.26], [0.9, 0]] }, mood.tone('#7d8f9a', 0.62, { high: 0.5 }), 0.045), card({ ring: [...line(8, (t) => [side * 0.3 + (t - 0.5) * 0.3, 0.485 + 0.015 * Math.sin(Math.PI * t)] as Point), ...line(9, (t, n) => [side * 0.3 + (0.5 - t) * 0.36, n % 2 ? 0.425 : 0.46] as Point)] }, mood.tone('#fffaf0', 0.2), 0.052), ...gulls(d, mood, -side, '#5a3f3a')] }),
        upright(-0.47, [card([...far.trunk, ...far.top, ...mid.trunk, ...mid.top], mood.tone('#6f7a45', 0.42, { high: 0.4 }), 0), card(meadow(d, y1, 0.03, 120), earth(mood, gold, 0.42, { high: 0.18 }), 0.012)]),
        upright(-0.34, [card(herd.flatMap(([what, x, s]) => moved(BEASTS[what], x * side, 0.07, s, side)), mood.tone('#75523c', 0.24), 0, { part: 'herd', move: { how: 'drift', far: 0.012, takes: 16 } }), card(meadow(d, y2, 0.035, 110), earth(mood, gold, 0.24, { high: 0.14 }), 0.012)]),
        upright(-0.06, [card(big.trunk, mood.tone('#5c4030', 0.06), 0, more), card(big.top, mood.tone('#5a6e35', 0.06, { high: 0.8 }), 0.01, more), card(tops, mood.tone('#8f9a48', 0.04, { high: 0.8 }), 0.018, more), card(meadow(d, y3, 0.045, 90), earth(mood, blend(gold, '#b0702e', 0.2), 0.08, { high: 0.1 }), 0.03)]),
        sheet(0.49, [card(meadow(d, (x) => 0.02 + 0.07 * Math.abs(x) ** 2, 0.06, 80), earth(mood, blend(gold, '#8a4f22', 0.35), 0, { high: 0.16 }), 0.01), card(times(8, (n) => { const x = (n % 2 ? 1 : -1) * (0.86 - n * 0.045); return tuft(d, x, 0.03, between(d, 0.18, 0.28), 0.16); }), mood.tone(blend(gold, '#6a4a1f', 0.55), 0, { high: 0.25 }), 0, { move: sway(0, 2, 0.008) })]),
      ],
      ground: { colour: mood.tone(blend(gold, '#b87a35', 0.25)).top, far: mood.tone(gold, 0.35).top, drawn: 'grass' },
      rows: room({ back: { z: -0.26, on: () => 0.02, far: 0.22 }, middle: { z: 0.04, taken: [beside(side, 0.5, 0.7)] }, air: { on: () => 0.82 } }),
    };
  },
};

const karoo: Place = {
  when: 'the Karoo, dry stony land in South Africa: koppies with flat tops, farms far apart, bare earth and bushes, wide sky',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const [px, top] = [side * between(d, 0.56, 0.62), 0.6];
    const soil = pick(d, ['#cf8f5c', '#d3a06a', '#c98658']);
    const pump = [strip([[px - 0.1, 0], [px - 0.012, top]], 0.014, 0.01), strip([[px + 0.1, 0], [px + 0.012, top]], 0.014, 0.01), ...times(4, (n) => { const [y, z] = [n * 0.14, (n + 1) * 0.14]; const w = (h: number) => 0.1 - (0.088 * h) / top; return [strip([[px - w(y), y], [px + w(z), z]], 0.007, 0.007), strip([[px + w(y), y], [px - w(z), z]], 0.007, 0.007), strip([[px - w(z), z], [px + w(z), z]], 0.008, 0.008)]; }).flat()];
    const vane = moved([{ ring: [[0, -0.006], [0.12, -0.008], [0.14, -0.05], [0.24, -0.06], [0.22, 0], [0.24, 0.06], [0.14, 0.05], [0.12, 0.008], [0, 0.006]] }], px, top, 1, -side);
    const wheel: Outline[] = [{ ring: circle(px, top, 0.104, 28), holes: [circle(px, top, 0.096, 28)] }, { ring: circle(px, top, 0.05, 20), holes: [circle(px, top, 0.043, 20)] }, round(px, top, 0.016), ...times(14, (n) => { const g = (n / 14) * Math.PI * 2; const at = (r: number, a: number): Point => [px + r * Math.cos(g + a), top + r * Math.sin(g + a)]; return { ring: [at(0.014, 0), at(0.13, -0.13), at(0.132, 0.15)] }; })];
    const bush = (x: number, y: number, s: number) => crown(d, x, y + s * 0.3, s, s * 0.55, 8);
    const [k1, k2, k3] = [koppie(d, -side * 0.42, 0.46, 0.5), koppie(d, side * 0.36, 0.36, 0.3, 0.2), koppie(d, -side * 0.74, 0.3, 0.19, 0.4)];
    const home = -side * between(d, 0.24, 0.32);
    const wall = -side * 0.02 + px * 0.62;
    return {
      layers: [
        heaven(making, { clouds: 3, more: [card(koppie(d, side * 0.5, 0.34, 0.4, 0.45)[0], mood.tone('#8d7f93', 0.74, { high: 0.4 }), 0.045), card(land(HALF * 0.98, () => 0.2), earth(mood, '#a8917f', 0.68), 0.052)] }),
        upright(-0.47, [card([k1[0], k2[0]], mood.tone('#a8745c', 0.4, { high: 0.45 }), 0), card([k1[1], k2[1]], mood.tone('#7d5058', 0.36, { high: 0.45 }), 0.006), card(k3[0], mood.tone('#a8745c', 0.3, { high: 0.3 }), 0.014), card(k3[1], mood.tone('#7d5058', 0.28, { high: 0.3 }), 0.02), card(land(HALF, () => 0.1), earth(mood, soil, 0.42), 0.03)]),
        upright(-0.35, [
          card([{ ring: box(home, 0.05, 0.2, 0.075) }, { ring: box(home - 0.07, 0.15, 0.022, 0.05) }], mood.bare('#f4ead6', 0.12), 0, { part: 'home' }), card({ ring: [[home - 0.12, 0.12], [home - 0.09, 0.17], [home + 0.09, 0.17], [home + 0.12, 0.12]] }, mood.tone('#a34a36', 0.16), 0.006, { part: 'home' }),
          pane(mood, [{ ring: box(home - 0.055, 0.075, 0.026, 0.028) }, { ring: box(home + 0.055, 0.075, 0.026, 0.028) }], 0.008, [home, 0.1], 0.2, 0.4),
          card([0.15, 0.2, 0.26, -0.15].map((x) => crown(d, home + x, 0.11, 0.045, 0.06, 7)), mood.tone('#5f7350', 0.2), 0.004), card(land(HALF, () => 0.058), earth(mood, soil, 0.26), 0.014),
        ]),
        upright(-0.05, [
          card(pump, mood.bare('#6d6a6c', 0.06), 0, { part: 'pump' }), card(vane, mood.bare('#a8412f', 0.04), 0.012, { part: 'pump', move: { how: 'rock', far: 0.05, takes: 7, about: [px, top] } }),
          card(wheel, mood.tone('#e6e0d2', 0.02, { high: 0.3 }), 0.026, { part: 'pump', thick: 0.004, move: { how: 'turn', far: 1, takes: mood.weather === 'storm' || mood.weather === 'wind' ? 3 : 9, about: [px, top] } }),
          card([{ ring: box(wall, 0, 0.2, 0.085), holes: times(8, (n) => box(wall - 0.084 + n * 0.024, 0.012, 0.004, 0.06)) }], mood.tone('#b9b5ab', 0.06), 0.03, { part: 'dam' }),
          card([bush(px + side * 0.17, 0, 0.06), bush(px - side * 0.05, 0, 0.045), bush(-px, 0, 0.07), bush(-px + side * 0.14, 0, 0.05)], mood.tone('#7d8a5c', 0.1), 0.04),
        ]),
        sheet(0.52, [card(fence(-0.9, 0.9, () => 0.015, 0.105, 0.3, [0.45, 0.68, 0.9], 0.016, 0.0045), mood.tone('#5d4a40'), 0), card(land(HALF, rolling(d, 0.02, 0.045)), earth(mood, soil, 0, { high: 0.08 }), 0.008), card([[-0.84, 0.09], [-0.7, 0.055], [-0.42, 0.04], [0.5, 0.045], [0.74, 0.08], [0.86, 0.05]].map(([x, s]) => bush(x, 0.02, s)), mood.tone('#6d7a4c', 0, { high: 0.1 }), 0.016), card([-0.6, -0.55, 0.6, 0.66].map((x) => tuft(d, x, 0.02, 0.11)), mood.tone('#d9bd72', 0, { high: 0.1 }), 0.024)]),
      ],
      ground: { colour: mood.tone(soil).top, far: mood.tone(soil, 0.4).top, drawn: 'sand' },
      rows: room({ back: { z: -0.28, on: () => 0.01, far: 0.22, taken: [[home - 0.14, home + 0.14]] }, middle: { z: 0.04, taken: [beside(side, Math.abs(px) - 0.32, Math.abs(px) + 0.2)] }, air: { on: () => 0.84 } }),
    };
  },
};

const veld: Place = {
  when: 'the wide open grassland of South Africa, the Free State or the highveld: yellow grass to the horizon, no mountains, a windpump far away, a lonely farm road, a big sky',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const gold = pick(d, ['#e0be74', '#d9b05f', '#d8bb80']);
    const red = blend(gold, '#b5714a', 0.4);
    const flat = (h: number, wave: number): High => { const p = d() * 7; return (x) => h + wave * Math.sin(x * 2.3 + p); };
    const [y1, y2, y3, y4] = [flat(0.2, 0.006), flat(0.145, 0.01), flat(0.085, 0.012), flat(0.03, 0.008)];
    // The windpump, small against the sky, with its dam and the only trees for miles.
    const px = -side * between(d, 0.3, 0.42);
    const [foot, top] = [y1(px) - 0.01, y1(px) + 0.25];
    const leg = (y: number) => 0.036 * (1 - (y - foot) / (top - foot)) + 0.004;
    const pump = [-1, 1].map((k) => strip([[px + k * leg(foot), foot], [px + k * leg(top), top]], 0.007, 0.005)).concat(times(4, (n) => { const [a, b] = [n, n + 1].map((k) => foot + ((top - foot) * k) / 4.4); return [strip([[px - leg(a), a], [px + leg(b), b]], 0.0035, 0.0035), strip([[px + leg(a), a], [px - leg(b), b]], 0.0035, 0.0035)]; }).flat());
    const blades = times(12, (n): Outline => { const g = (n / 12) * Math.PI * 2; const at = (r: number, a: number): Point => [px + r * Math.cos(g + a), top + r * Math.sin(g + a)]; return { ring: [at(0.008, 0), at(0.056, -0.15), at(0.057, 0.17)] }; });
    const vane = moved([{ ring: [[0, -0.004], [0.062, -0.004], [0.075, -0.024], [0.112, -0.028], [0.104, 0], [0.112, 0.028], [0.075, 0.024], [0.062, 0.004], [0, 0.004]] }], px, top, 1, side);
    const gums = [-0.17, -0.135, -0.1, 0.13].map((q) => px + q * side);
    const home = px - side * 0.225;
    // Poles for the telephone, smaller and smaller towards the horizon.
    const poles = times(6, (n) => { const t = 0.8 ** n; return { x: side * (0.1 + 0.78 * t), h: 0.09 + 0.36 * t ** 1.4, y: y1(0) - 0.004 - 0.09 * t }; });
    const line2 = (k: number) => poles.slice(1).map((b, n) => { const a = poles[n]; const at = (p: typeof a): Point => [p.x + k * p.h * 0.1, p.y + p.h * 0.93]; const [p, q] = [at(a), at(b)]; return strip([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - a.h * 0.05], q], 0.0035, 0.002); });
    const tree = acacia(d, -side * 0.7, 0.5, 0.36);
    const more = { part: 'thorn', move: sway(-side * 0.7, 1, 0.005) };
    const mounds = [[side * 0.34, 0.075], [side * 0.44, 0.05], [-side * 0.16, 0.055], [side * 0.8, 0.085]].map(([x, h]): Outline => ({ ring: line(14, (t) => [x + h * 0.95 * Math.cos(Math.PI * t), y3(x) - 0.02 + h * 1.25 * Math.sin(Math.PI * t) ** 0.7] as Point) }));
    const cattle = [[0.02, 0.075, 1], [0.14, 0.066, -1], [0.27, 0.06, 1], [-0.1, 0.058, -1]].map(([x, s, k]) => [side * x, y2(side * x) - 0.022, s, k * side] as const);
    const cow = [soft([[-0.55, 0.42], [-0.56, 0.72], [-0.3, 0.8], [0.1, 0.76], [0.4, 0.86], [0.5, 0.72], [0.42, 0.44], [0, 0.38]]), ...legs([-0.46, -0.34, 0.24, 0.36], 0.48, 0.08), soft([[0.42, 0.88], [0.56, 0.94], [0.8, 0.66], [0.74, 0.58], [0.48, 0.66]]), strip([[0.54, 0.9], [0.62, 1.04], [0.58, 1.12]], 0.05, 0.02), strip([[-0.54, 0.72], [-0.62, 0.4]], 0.04, 0.03)];
    // Red grass with heavy heads, as high as a knee, at the sides of the page.
    const heads: Point[] = times(26, (n) => { const x = (n % 2 ? 1 : -1) * (0.9 - Math.floor(n / 2) * 0.025); return [x, between(d, 0.12, 0.24) * (0.55 + Math.abs(x) * 0.6)]; });
    const bend = (x: number) => 0.035 * side + between(d, -0.012, 0.012) + x * 0.01;
    const stems = heads.map(([x, h]) => ({ x, h, b: bend(x) }));
    const post = side * 0.66;
    const perch = (all: Point[]): Point[] => all.map(([a, b]) => [post + side * a, 0.245 + b]);
    const track = (from: number, to: number): Outline => ({ ring: [...line(16, (t) => { const z = 0.74 - 1.1 * t; return [side * (0.05 * Math.sin(t * 3)) + from * (1 - t * 0.72) - side * 0.12 * t * t, z] as Point; }), ...line(16, (t) => { const s = 1 - t; const z = 0.74 - 1.1 * s; return [side * (0.05 * Math.sin(s * 3)) + to * (1 - s * 0.72) - side * 0.12 * s * s, z] as Point; })] });
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 3 : 5, more: [card(land(HALF * 0.98, () => 0.225), mood.tone('#b9b48e', 0.72, { high: 0.3 }), 0.045)] }),
        upright(-0.5, [
          card([...gums.map((x, n) => crown(d, x, y1(x) + 0.055 + (n % 2) * 0.016, 0.026, 0.05, 7)), ...gums.map((x) => ({ ring: box(x, y1(x) - 0.01, 0.007, 0.05) }))], mood.tone('#6d7f5a', 0.4, { high: 0.4 }), 0),
          card([{ ring: box(home, y1(home) - 0.005, 0.085, 0.038) }], mood.bare('#f4ead6', 0.25), 0.004, { part: 'home' }), card({ ring: [[home - 0.054, y1(home) + 0.03], [home + 0.054, y1(home) + 0.03], [home + 0.036, y1(home) + 0.056], [home - 0.036, y1(home) + 0.056]] }, mood.tone('#a34a36', 0.3), 0.008, { part: 'home' }),
          pane(mood, [-0.02, 0.02].map((k) => ({ ring: box(home + k, y1(home) + 0.008, 0.012, 0.014) })), 0.01, [home, y1(home) + 0.02], 0.3, 0.3),
          card(pump, mood.bare('#5f5c60', 0.22), 0.006, { part: 'pump', thick: 0.004 }), card(vane, mood.bare('#a8412f', 0.2), 0.012, { part: 'pump', thick: 0.004 }),
          card(blades, mood.bare('#eae4d6', 0.12), 0.018, { part: 'pump', thick: 0.003, move: { how: 'turn', far: 1, takes: mood.weather === 'storm' || mood.weather === 'wind' ? 3 : 9, about: [px, top] } }),
          card({ ring: box(px + side * 0.075, foot, 0.062, 0.03) }, mood.tone('#a9a69c', 0.3), 0.02),
          card(meadow(d, y1, 0.012, 150), earth(mood, blend(gold, '#e9d6a0', 0.3), 0.42, { high: 0.24 }), 0.026),
        ]),
        upright(-0.4, [
          card(poles.map((p) => ({ ring: box(p.x, p.y, 0.004 + p.h * 0.018, p.h) })).concat(poles.map((p) => ({ ring: box(p.x, p.y + p.h * 0.88, p.h * 0.24, p.h * 0.028) }))), mood.tone('#6a5242', 0.2), 0, { part: 'poles' }),
          card([...line2(-1), ...line2(1)], mood.tone('#4a3f3c', 0.2), 0.004, { part: 'poles', thick: 0.002 }),
          card(cattle.flatMap(([x, y, s, k]) => moved(cow, x, y, s, k)), mood.bare('#8a4a34', 0.2), 0.012, { part: 'cattle', move: { how: 'drift', far: 0.01, takes: 17 } }),
          card(meadow(d, y2, 0.022, 130), earth(mood, gold, 0.27, { high: 0.18 }), 0.02),
        ]),
        upright(-0.25, [card(mounds, mood.tone('#a5663f', 0.14, { high: 0.12 }), 0), card(meadow(d, y3, 0.034, 120), earth(mood, red, 0.16, { high: 0.14 }), 0.012)]),
        upright(-0.05, [card(tree.trunk, mood.tone('#5c4030', 0.06), 0, more), card(tree.top, mood.tone('#6a7a42', 0.06, { high: 0.5 }), 0.01, more), card(tree.top.map((o) => ({ ring: o.ring.map(([x, y]) => [x * 0.84 - side * 0.7 * 0.16, y * 0.94 + 0.034] as const) })), mood.tone('#93994f', 0.04, { high: 0.5 }), 0.018, more), card(meadow(d, y4, 0.04, 100), earth(mood, blend(gold, '#c98a4a', 0.25), 0.07, { high: 0.08 }), 0.026)]),
        sheet(0.5, [
          card([strip([[post, 0], [post + side * 0.006, 0.23]], 0.024, 0.019), ...[0.09, 0.15, 0.205].flatMap((y) => [strip([[post, y], [post + side * 0.12, y - 0.008], [post + side * 0.25, y - 0.002]], 0.0038, 0.0038)]), strip([[post + side * 0.24, 0], [post + side * 0.236, 0.225]], 0.02, 0.016)], mood.tone('#6a5242'), 0, { part: 'fence' }),
          // A sakabula: the black bird with the long tail that sits on every post.
          ...([
            [[soft(perch([[-0.05, 0.05], [-0.03, 0.073], [0.0, 0.066], [0.035, 0.04], [0.048, 0.012], [0.022, -0.006], [-0.012, -0.004], [-0.038, 0.014]]), 4), soft(perch([[0.022, 0.032], [0.07, 0.022], [0.13, -0.03], [0.17, -0.1], [0.13, -0.075], [0.1, -0.052], [0.085, -0.075], [0.06, -0.018], [0.02, 0.0]]), 4)], '#26222a', 0.036],
            [[soft(perch([[-0.012, 0.04], [0.012, 0.043], [0.03, 0.03], [0.012, 0.02], [-0.008, 0.026]]), 3)], '#d8542e', 0.042],
            [[{ ring: perch([[-0.044, 0.066], [-0.07, 0.054], [-0.046, 0.05]]) }, { ring: perch([[-0.004, 0], [0.002, 0], [0.002, -0.018], [-0.004, -0.018]]) }], '#cbb58a', 0.034],
          ] as [Outline[], string, number][]).map(([shapes, colour, lift]) => card(shapes, mood.bare(colour), lift, { part: 'bird', thick: 0.004, move: { how: 'rock', far: 0.03, takes: 3.4, about: [post, 0.23] } })),
          card(stems.map(({ x, h, b }) => strip([[x, 0], [x + b * 0.3, h * 0.55], [x + b, h]], 0.0055, 0.003)), mood.tone(blend(gold, '#8a5a2a', 0.45), 0, { high: 0.2 }), 0.022, { part: 'grass', move: sway(0, 2, 0.01) }),
          card(stems.flatMap(({ x, h, b }) => times(4, (k) => leaf(x + b * (1 - k * 0.07), h - k * 0.017, 0.038, 0.011, Math.PI / 2 - side * (0.75 + (k % 2) * 0.4)))), mood.tone(blend(red, '#7a3524', 0.4), 0, { high: 0.25 }), 0.028, { part: 'grass', move: sway(0, 2, 0.01) }),
          card(meadow(d, (x) => 0.008 + 0.05 * Math.max(0, Math.abs(x) - 0.35), 0.05, 100), earth(mood, blend(gold, '#a8743a', 0.25), 0, { high: 0.12 }), 0.034),
        ]),
      ],
      ground: { colour: mood.tone(blend(gold, '#c99a4e', 0.2)).top, far: mood.tone(gold, 0.3).top, drawn: 'grass', flat: [{ colour: earth(mood, '#c98f63', 0.04).top, shapes: [track(-0.17, -0.09), track(0.09, 0.17)] }] },
      rows: room({ back: { z: -0.17, on: () => 0, far: 0.2 }, middle: { z: 0.04, taken: [beside(-side, 0.56, 0.84)] }, air: { on: () => 0.84 } }),
    };
  },
};

const farmed = (when: string, cape: boolean): Place => ({
  when,
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const x = side * 0.46;
    const [a, b] = [rolling(d, 0.26, 0.4, 0.9), rolling(d, 0.13, 0.24, 1)];
    // Furrows run over the hill, close together where they are far.
    const furrows = (high: High, count: number, gap: number) => times(count, (n) => strip(line(8, (t) => { const u = -0.9 + 1.8 * t; return [u, Math.max(0.01, high(u) - gap * (n + 1) ** 1.25)] as Point; }), 0.007, 0.007, 2));
    const barn: Card[] = cape
      ? [
          card([{ ring: box(x, 0, 0.6, 0.17) }], mood.bare('#f3ead8', 0.16), 0, { part: 'house' }),
          card([{ ring: [[x - 0.33, 0.16], [x - 0.28, 0.33], [x + 0.28, 0.33], [x + 0.33, 0.16]] }], mood.tone('#7d6248', 0.2, { high: 0.4 }), 0.006, { part: 'house' }),
          card([{ ring: [[-0.1, 0], [-0.1, 0.19], [-0.115, 0.2], [-0.115, 0.215], [-0.075, 0.23], [-0.085, 0.28], [-0.06, 0.31], [-0.045, 0.33], [-0.045, 0.36], [-0.03, 0.385], [0, 0.395]].flatMap(([p, q]) => [[x + p, q] as const]).concat([[0.03, 0.385], [0.045, 0.36], [0.045, 0.33], [0.06, 0.31], [0.085, 0.28], [0.075, 0.23], [0.115, 0.215], [0.115, 0.2], [0.1, 0.19], [0.1, 0]].map(([p, q]) => [x + p, q] as const)) }, { ring: box(x - 0.25, 0.3, 0.04, 0.1) }, { ring: box(x + 0.25, 0.3, 0.04, 0.1) }], mood.bare('#fbf4e4', 0.08), 0.018, { part: 'house' }),
          card([{ ring: arch(x, 0, 0.062, 0.125) }, ...[-0.2, 0.2].flatMap((p) => [box(x + p - 0.038, 0.045, 0.018, 0.08), box(x + p + 0.038, 0.045, 0.018, 0.08)].map((ring) => ({ ring })))], mood.bare('#2f6a66', 0.08), 0.026, { part: 'house' }),
          pane(mood, [{ ring: arch(x, 0.24, 0.04, 0.06) }, { ring: box(x - 0.2, 0.045, 0.05, 0.08) }, { ring: box(x + 0.2, 0.045, 0.05, 0.08) }], 0.027, [x, 0.16], 0.1, 0.8),
        ]
      : [
          card([{ ring: [[x + side * 0.02, 0], [x + side * 0.02, 0.21], [x + side * 0.4, 0.21], [x + side * 0.4, 0]] }], mood.bare('#8f3428', 0.14), 0, { part: 'house' }),
          card([{ ring: [[x, 0.2], [x, 0.4], [x + side * 0.38, 0.4], [x + side * 0.43, 0.2]] }], mood.tone('#5d5350', 0.2, { high: 0.4 }), 0.008, { part: 'house' }),
          card([{ ring: [[-0.17, 0], [-0.17, 0.23], [-0.12, 0.35], [0, 0.42], [0.12, 0.35], [0.17, 0.23], [0.17, 0]].map(([p, q]) => [x - side * 0.02 + p, q] as const) }], mood.bare('#b5402f', 0.06), 0.018, { part: 'house' }),
          card([strip([[x - side * 0.02 - 0.19, 0.21], [x - side * 0.02 - 0.128, 0.36]], 0.018, 0.018), strip([[x - side * 0.02 - 0.13, 0.355], [x - side * 0.02 + 0.002, 0.43]], 0.018, 0.018), strip([[x - side * 0.02 + 0.19, 0.21], [x - side * 0.02 + 0.128, 0.36]], 0.018, 0.018), strip([[x - side * 0.02 + 0.13, 0.355], [x - side * 0.02 - 0.002, 0.43]], 0.018, 0.018), ...[-0.045, 0.045].map((p): Outline => { const c = x - side * 0.02 + p; return { ring: box(c, 0, 0.084, 0.17), holes: [[[-0.025, 0.02], [0.025, 0.02], [0, 0.075]], [[-0.025, 0.15], [0.025, 0.15], [0, 0.095]], [[-0.033, 0.03], [-0.033, 0.14], [-0.008, 0.085]], [[0.033, 0.03], [0.033, 0.14], [0.008, 0.085]]].map((h) => h.map(([p2, q]) => [c + p2, q] as const)) }; })], mood.bare('#f6ecd8', 0.04), 0.027, { part: 'house' }),
          pane(mood, [{ ring: arch(x - side * 0.02, 0.24, 0.07, 0.09) }], 0.03, [x, 0.28], 0.1, 0.7),
        ];
    const chimney = x + 0.25;
    const bales = [[-0.79, 0.075], [-0.63, 0.07]].map(([p, r]): Point => [p * side, r]);
    return {
      layers: [
        heaven(making, { more: [card(hills(d, HALF * 0.98, 0.4, 0.56, 1), earth(mood, '#7d9a86', 0.8, { high: 0.5 }), 0.045), ...gulls(d, mood, -side, '#4a4552')] }),
        upright(-0.47, [
          card(times(7, (n) => { const p = -side * (0.2 + n * 0.1); return soft([[p - 0.01, a(p) - 0.03], [p - 0.034, a(p) + 0.07], [p, a(p) + between(d, 0.18, 0.25)], [p + 0.034, a(p) + 0.07], [p + 0.01, a(p) - 0.03]], 4); }), mood.tone('#4f7550', 0.48, { high: 0.5 }), 0),
          card(land(HALF, a), earth(mood, '#c9b054', 0.44, { high: 0.4 }), 0.01), card(furrows(a, 8, 0.012), mood.tone('#a88a3c', 0.42), 0.014),
        ]),
        upright(-0.36, [card(land(HALF, b), earth(mood, '#86a552', 0.28, { high: 0.25 }), 0), card(furrows(b, 6, 0.012), mood.tone('#6a8a42', 0.26), 0.004), card([...moved(BEASTS.sheep, -side * 0.3, b(-side * 0.3) - 0.03, 0.065, side), ...moved(BEASTS.sheep, -side * 0.44, b(-side * 0.44) - 0.05, 0.07, -side), ...moved(BEASTS.sheep, -side * 0.62, b(-side * 0.62) - 0.03, 0.06, side)], mood.tone('#fbf3e2', 0.12, { high: 0.02 }), 0.012, { part: 'sheep' })]),
        upright(-0.22, [...barn, ...(cape && mood.weather !== 'storm' ? [smoke(mood, chimney, 0.39, 0.34, 0.004)] : []), card([crown(d, x + side * 0.42, 0.24, 0.1, 0.17, 9), strip([[x + side * 0.42, 0], [x + side * 0.42, 0.16]], 0.03)], mood.tone('#4a7544', 0.12, { high: 0.4 }), 0.034, { part: 'elm', move: sway(x + side * 0.42, 1) }), card(land(HALF, () => 0.02), earth(mood, '#7d9c4c', 0.16), 0.042)]),
        sheet(0.06, [card(bales.map(([p, r]) => round(p, r * 0.95, r)), mood.bare('#dcb252', 0.05, { high: 0.1 }), 0, { part: 'bales' }), card(bales.map(([p, r]) => strip(line(26, (t) => [p + r * 0.82 * (1 - t) * Math.cos(t * 15), r * 0.95 + r * 0.82 * (1 - t) * Math.sin(t * 15)] as Point), 0.007, 0.005, 1)), mood.bare('#a87a30', 0.05), 0.005, { part: 'bales' }), card(meadow(d, () => 0.012, 0.025, 110), earth(mood, '#7a9a45', 0.06, { high: 0.06 }), 0.014)]),
        sheet(0.5, [card([...fence(-0.9, -0.46, () => 0.02, 0.115, 0.15, [0.42, 0.84], 0.02, 0.014), ...fence(0.46, 0.9, () => 0.02, 0.115, 0.15, [0.42, 0.84], 0.02, 0.014)], mood.tone('#f1e4c8', 0, { high: 0.1 }), 0, { part: 'fence' }), card(meadow(d, (p) => 0.015 + 0.03 * Math.abs(p), 0.03), earth(mood, '#5a8040', 0, { high: 0.1 }), 0.012), card([0.42, 0.52, 0.6, 0.74, 0.84, -0.44, -0.58, -0.66, -0.8].map((p) => round(p, 0.06 + 0.03 * d(), 0.014)), mood.bare('#d2503c'), 0.02)]),
      ],
      ground: { colour: mood.tone('#7d9c4c').top, far: mood.tone('#9fb35c', 0.35).top, drawn: 'grass' },
      rows: room({ back: { z: -0.29, on: () => 0.02, far: 0.25, taken: [beside(side, 0.1, 0.9)] }, middle: { z: -0.06, taken: [beside(-side, 0.56, 0.95)] } }),
    };
  },
});
const farm = farmed('a farm in America (or Canada, Australia): a big red wooden barn, white fences, wheat fields, animals, harvest; for Europe take "english farm" or "olive grove", for South Africa "cape farm"', false);
const capeFarm = farmed('a farm in South Africa: a white farmhouse with a gable, fields', true);

const garden: Place = {
  when: 'a garden: roses, a hedge, a secret gate, a tea party, a swing',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const gate = -side * between(d, 0.24, 0.3);
    const [c1, c2, c3] = pick(d, [['#d9546a', '#f2c14e', '#8a6bb0'], ['#e8775a', '#f7efe0', '#5f7fb5'], ['#c9507f', '#f4d98a', '#e98f6a']]);
    const tree = side * 0.66;
    const hedge = 0.36;
    const top: Point[] = line(60, (t, n) => [-HALF + 2 * HALF * t, hedge + (n % 2 ? 0.008 : 0) + (Math.abs(-HALF + 2 * HALF * t - gate) < 0.19 ? 0.17 * Math.cos(((-HALF + 2 * HALF * t - gate) / 0.19) * (Math.PI / 2)) ** 0.6 : 0)]);
    const way = arch(gate, 0.001, 0.2, 0.38);
    const roses = times(15, (n) => { const g = (n / 14) * Math.PI * 1.3 - 0.47; return [gate + 0.145 * Math.cos(g) * between(d, 0.92, 1.1), Math.max(0.05, 0.3 + 0.15 * Math.sin(g) * between(d, 0.92, 1.1))] as Point; });
    const bed = (from: number, to: number, count: number) => times(count, (n): Point => [from + ((to - from) * (n + between(d, 0.2, 0.8))) / count, 0.02]);
    const [f1, f2, f3, f4] = [flowers(d, [...bed(0.6, 0.9, 5), ...bed(-0.9, -0.64, 4)], [0.09, 0.15], 0.036, 'daisy'), flowers(d, [...bed(-0.9, -0.5, 5), ...bed(0.5, 0.9, 5)], [0.06, 0.11], 0.03, 'tulip'), flowers(d, [...bed(-0.88, -0.72, 2), ...bed(0.72, 0.89, 2)], [0.18, 0.24], 0.032, 'bell'), flowers(d, bed(-0.88, 0.88, 13).filter(([x]) => Math.abs(x - gate) > 0.16), [0.08, 0.16], 0.024, 'daisy')];
    const cone = (x: number, n: number): Outline[] => (n % 2 ? [round(x, hedge + 0.05, 0.075), round(x, hedge + 0.15, 0.045)] : [{ ring: [[x - 0.07, hedge], [x - 0.012, hedge + 0.22], [x + 0.012, hedge + 0.22], [x + 0.07, hedge]] }, round(x, hedge + 0.235, 0.02)]);
    const hang = tree - side * 0.19;
    const string = (t: number): Point => [gate + side * (0.16 + 0.74 * t), 0.5 + 0.06 * t - 0.09 * Math.sin(Math.PI * ((t * 2) % 1))];
    const bulbs = times(15, (n) => string((n + 0.5) / 15)).filter(([x]) => Math.abs(x) > 0.02);
    return {
      layers: [
        heaven(making, { more: [card([...times(8, (n) => crown(d, (n - 3.5) * 0.235, 0.44 + d() * 0.12, 0.15, 0.15)), land(0.9, () => 0.44)], mood.tone('#7fa07c', 0.74, { high: 0.6 }), 0.045)] }),
        upright(-0.45, [
          card([-0.8, -0.5, 0.1, 0.42, 0.78].filter((x) => Math.abs(x - gate) > 0.24).flatMap(cone), mood.tone('#4d7a50', 0.3, { high: 0.6 }), 0),
          card({ ring: [[-HALF, 0], ...top, [HALF, 0]], holes: [way] }, mood.tone('#5b8a52', 0.26, { high: 0.5 }), 0.012),
          card(roses.map(([x, y]) => crown(d, x, y, 0.024, 0.024, 5)), mood.bare(c1, 0.14), 0.022),
          card(times(46, (n) => leaf(-0.88 + n * 0.038, 0.06 + 0.25 * ((n * 0.618) % 1), 0.05, 0.022, between(d, 0.5, 2.6))).filter((o) => Math.abs(o.ring[0][0] - gate) > 0.2 && Math.abs(o.ring[0][0]) > 0.05), mood.tone('#79a565', 0.24, { high: 0.4 }), 0.02),
        ]),
        upright(-0.42, [card(strip(line(24, string), 0.005, 0.005, 1), mood.tone('#4a4038', 0.2), 0, { part: 'lamps' }), card(bulbs.map(([x, y]) => round(x, y - 0.014, 0.0125, 1.25)), mood.dark > 0.3 ? { top: '#ffdf94', glow: 1.4 } : mood.bare('#fdf3d6', 0.05), 0.006, { part: 'lamps', shine: { at: string(0.25), wide: 0.8, much: 0.35, colour: '#ffc873' } })]),
        upright(-0.38, [card([...times(5, (n) => { const x = gate - 0.08 + n * 0.04; const h = 0.15 + 0.035 * Math.sin((n / 4) * Math.PI); return { ring: [[x - 0.013, 0], [x - 0.013, h], [x, h + 0.02], [x + 0.013, h], [x + 0.013, 0]] } as Outline; }), { ring: box(gate, 0.04, 0.19, 0.016) }, { ring: box(gate, 0.115, 0.19, 0.016) }], mood.tone('#fbf4e4', 0.1, { high: 0.02 }), 0, { part: 'gate' })]),
        upright(-0.24, [card([...f4.green, ...times(12, (n) => tuft(d, -0.85 + n * 0.155, 0.01, 0.07)).filter((o) => Math.abs(o.ring[0][0] - gate) > 0.14)], mood.tone('#4f7f4a', 0.16, { high: 0.12 }), 0), card(f4.petals, mood.bare(c3, 0.1), 0.01), card(f4.hearts, mood.tone('#f6e3a0', 0.08), 0.016)]),
        upright(-0.03, [
          ...oak(d, mood, tree, 0.78, 0.5, '#5f9048', 0.06, 1), card(strip([[tree, 0.4], [tree - side * 0.12, 0.47], [tree - side * 0.25, 0.47]], 0.04, 0.02), mood.tone('#5b4334', 0.05), 0.006, { part: 'tree1' }),
          card([strip([[hang - 0.04, 0.46], [hang - 0.04, 0.12]], 0.006, 0.006), strip([[hang + 0.04, 0.46], [hang + 0.04, 0.12]], 0.006, 0.006), { ring: box(hang, 0.11, 0.12, 0.014) }], mood.tone('#c98a4a', 0.02), 0.03, { part: 'swing', move: { how: 'rock', far: 0.13, takes: 3.6, about: [hang, 0.47] } }),
          ...(mood.dark < 0.9 && !mood.falls ? [flutter(mood, -side * 0.44, 0.32, 0.055, c2, 0, 0.01), flutter(mood, -side * 0.6, 0.2, 0.045, c1, 1, 0.014)] : []),
          card(meadow(d, () => 0.008, 0.02, 110), earth(mood, '#7ea653', 0.06), 0.04),
        ]),
        sheet(0.48, [
          card(f3.green.concat(f1.green), mood.tone('#3f7044', 0, { high: 0.2 }), 0, { move: sway(0, 1, 0.005) }), card(f3.petals, mood.bare(c3), 0.008, { move: sway(0, 1, 0.005) }), card(f1.petals, mood.bare(c1), 0.016, { move: sway(0, 1, 0.005) }), card(f1.hearts, mood.tone('#f7dc8c'), 0.021, { move: sway(0, 1, 0.005) }),
          card(f2.green, mood.tone('#5a8a4a', 0, { high: 0.14 }), 0.026), card(f2.petals, mood.bare(c2), 0.034), card(meadow(d, (x) => 0.012 + 0.03 * Math.abs(x), 0.02), earth(mood, '#4f7f42', 0, { high: 0.08 }), 0.042),
        ]),
      ],
      ground: { colour: mood.tone('#86ab58').top, far: mood.tone('#93b46a', 0.3).top, drawn: 'grass' },
      rows: room({ back: { z: -0.31, on: () => 0, far: 0.2, taken: [[gate - 0.13, gate + 0.13]] }, middle: { z: -0.08, taken: [beside(side, 0.38, 0.78)] } }),
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const snowfield: Place = {
  when: 'snow and ice: the Arctic, a winter journey, Lapland, Siberia',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const [y1, y2, y3] = [rolling(d, 0.2, 0.36, 1.1), rolling(d, 0.1, 0.18, 1.1), rolling(d, 0.02, 0.07)];
    const white = (far: number, blue = 0) => mood.tone(blend('#fbf9f4', '#8fb1cf', blue), far, { low: mood.tone('#a9c4da', far).top, high: 0.3 });
    // Firs that carry snow: the tree, and on it a smaller one with holes for the dark.
    const laden = (x: number, high: number, y: number) => {
      const wide = high * 0.27;
      const load = times(4, (k): Outline => { const [t, w] = [y + high * (0.26 + k * 0.2), wide * (1 - k * 0.21)]; return { ring: [[x - w * 0.9, t - high * 0.09], [x - w * 0.3, t + high * 0.1], [x, t + high * (k === 3 ? 0.17 : 0.13)], [x + w * 0.28, t + high * 0.1], [x + w * 0.86, t - high * 0.09], [x + w * 0.5, t - high * 0.03], [x + w * 0.25, t - high * 0.075], [x, t - high * 0.02], [x - w * 0.3, t - high * 0.08], [x - w * 0.55, t - high * 0.025]] }; });
      return { tree: fir(d, x, high, y), load };
    };
    const group = (spots: [number, number][], y: High, far: number, lift: number, n: number): Card[] => {
      const all = spots.map(([x, h]) => laden(x, h, y(x) - 0.015));
      const more = { part: `firs${n}`, move: sway(spots[0][0], n, 0.005) };
      return [card(all.map((o) => o.tree), mood.tone('#3a6070', far, { high: 0.5 }), lift, more), card(all.flatMap((o) => o.load), mood.tone('#fbf8f2', far * 0.7, { high: 0.02 }), lift + 0.008, more)];
    };
    // Northern lights: curtains of rays that lie on each other, the brightest at their hem.
    const curtain = (high: number, colour: string, dim: number, lift: number): Card => {
      const hem = (t: number) => 0.62 + 0.06 * Math.sin(t * 8 + side) + 0.1 * t * side - 0.05 * side;
      const ray = (t: number, n: number) => (0.6 + 0.24 * Math.sin(t * 13 + 1) * Math.sin(t * 29) + (n % 2 ? 0.16 : 0)) * Math.sin(Math.PI * t) ** 0.7;
      return card({ ring: [...line(64, (t, n) => [-0.82 + 1.64 * t + 0.03 * Math.sin(t * 16), hem(t) + high * ray(t, n) + 0.002] as Point), ...line(48, (t) => [0.82 - 1.64 * t, hem(1 - t)] as Point)] }, { top: blend(colour, mood.top, dim), glow: 0.8 }, lift, { thick: 0.002, move: drift(lift * 200, 0.02, 9) });
    };
    const north = mood.time === 'night' && mood.weather === 'clear';
    const lights = north ? ([[0.56, '#6a6fe0', 0.62], [0.42, '#3fa9c9', 0.5], [0.29, '#45d6a4', 0.36], [0.16, '#7df0a8', 0.18], [0.045, '#e2ffe0', 0]] as const).map(([high, colour, dim], n) => curtain(high, colour, dim, 0.0095 + n * 0.0024)) : [];
    const birch = -side * 0.8;
    return {
      layers: [
        heaven(making, { clouds: north ? 0 : mood.weather === 'clear' ? 1 : 3, more: [...lights, ...mountain(d, mood, -side * 0.42, 0.6, 0.48, '#8aa5c4', 0.6, 0.036), ...mountain(d, mood, side * 0.34, 0.5, 0.56, '#8aa5c4', 0.66, 0.05)] }),
        upright(-0.47, [...group([[side * 0.3, 0.24], [side * 0.42, 0.3], [side * 0.56, 0.26], [-side * 0.68, 0.24], [-side * 0.8, 0.3]], y1, 0.4, 0, 0), card(land(HALF, y1), white(0.36, 0.18), 0.02)]),
        upright(-0.3, [...group([[side * 0.6, 0.46], [side * 0.76, 0.56], [-side * 0.62, 0.4]], y2, 0.2, 0, 1), card(land(HALF, y2), white(0.16, 0.12), 0.02)]),
        upright(0, [...group([[side * 0.8, 0.6], [side * 0.64, 0.4]], () => 0.02, 0.05, 0, 2), card(land(HALF, (x) => 0.012 + 0.11 * Math.max(0, x * side) ** 2.4), white(0.05, 0.06), 0.02)]),
        sheet(0.5, [
          card([strip([[birch, 0], [birch + 0.02 * side, 0.2], [birch, 0.42]], 0.028, 0.008), ...([[0.14, 0.1, 0.27], [0.2, -0.09, 0.32], [0.26, 0.09, 0.38], [0.31, -0.06, 0.42]] as [number, number, number][]).map(([y, x, t]) => strip([[birch + 0.01 * side, y], [birch + x * 0.6, y + 0.05], [birch + x, t]], 0.012, 0.003))], mood.tone('#5a4a52'), 0, { part: 'birch', move: sway(birch, 1) }),
          card(land(HALF, (x) => y3(x) + 0.08 * Math.abs(x) ** 3), white(0), 0.01),
          card([tuft(d, -side * 0.62, 0.05, 0.1), tuft(d, side * 0.7, 0.07, 0.12), tuft(d, side * 0.78, 0.08, 0.08)], mood.tone('#a08f6c'), 0.005),
        ]),
      ],
      ground: { colour: mood.tone('#eef1f2').top, far: mood.tone('#b9d0e2', 0.3).top, drawn: 'snow' },
      rows: room({ back: { on: (x) => y2(x) - 0.02, far: 0.3 }, middle: { taken: [beside(side, 0.6, 0.95)] } }),
    };
  },
};

const island: Place = {
  when: 'a small tropical island: a castaway, pirates, a treasure, palms',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const x = -side * between(d, 0.34, 0.4);
    const surf = surfOf(making, 0.26);
    const mound = (wide: number, high: number, cx = x): Outline => ({ ring: [...line(24, (t) => [cx + (2 * t - 1) * wide, 0.005 + high * Math.sin(Math.PI * t) ** 0.8] as Point)] });
    const shore: High = (p) => 0.025 + 0.13 * Math.max(0, p * side) ** 1.8;
    const root = side * 0.76;
    return {
      layers: [
        heaven(making, { more: [card(land(HALF * 0.98, () => 0.25), mood.tone('#2f86a0', 0.36, { high: 0.27 }), 0.04), card({ ring: [[0.42, 0.24], [0.52, 0.31], [0.6, 0.38], [0.66, 0.36], [0.74, 0.29], [0.84, 0.24]].map(([a, b]) => [a * side, b] as const) }, mood.tone('#5a8f8c', 0.68, { high: 0.4 }), 0.05), ...gulls(d, mood, side)] }),
        surf(-0.5, 0.17, '#2f8aa6', 0.3, 0),
        upright(-0.36, [
          card({ ring: [...line(20, (t, n) => [x + (2 * t - 1) * 0.3, 0.05 + 0.4 * Math.sin(Math.PI * t) ** 1.3 + (n % 2 ? 0.012 : 0)] as Point)] }, mood.tone('#4f8a5c', 0.3, { high: 0.45 }), 0), card({ ring: [...line(9, (t, n) => [x + 0.02 + 0.26 * t, 0.45 * (1 - t ** 1.4) + (n % 2 ? 0.012 : 0)] as Point), [x + 0.02, 0.05], [x + 0.05, 0.2], [x - 0.01, 0.34]] }, mood.tone('#336a50', 0.28, { high: 0.45 }), 0.005),
          ...palm(d, mood, x + 0.24 * side, 0.56, 0.16 * side, 0.16, 1, 0.01), ...palm(d, mood, x - 0.22 * side, 0.5, -0.14 * side, 0.18, 2, 0.013),
          card(times(6, (n) => crown(d, x - 0.22 + n * 0.09, 0.12, 0.065, 0.05, 7)), mood.tone('#5f9a55', 0.18, { high: 0.16 }), 0.04), card(mound(0.42, 0.1), mood.tone('#f0d79f', 0.12, { high: 0.1 }), 0.05),
        ]),
        surf(-0.24, 0.085, '#4aa9b5', 0.12, 1.3),
        surf(-0.08, 0.055, '#8ed0cb', 0.02, 2.2),
        upright(0.06, [card(land(HALF, (p) => 0.012 + 0.09 * Math.max(0, p * side) ** 2), mood.tone('#f3dcab', 0.02, { high: 0.1 }), 0.03), ...palm(d, mood, root, 0.74, -0.16 * side, 0.02, 3, 0, '#3a8056'), card([boulder(d, side * 0.84, 0.16, 0.13)], mood.tone('#8a7f78', 0.04), 0.024)]),
        sheet(0.5, [card(land(HALF, shore), mood.tone('#efd196', 0, { high: 0.14 }), 0), card([0.72, 0.8, 0.88].map((p) => tuft(d, p * side, shore(p * side) - 0.01, 0.13)), mood.tone('#5c9152'), 0.008, { move: sway(0, 1, 0.005) }), card([{ ring: star(side * 0.5, 0.05, 0.03, 5, 0.45) }, { ring: star(-side * 0.56, 0.028, 0.02, 5, 0.45) }], mood.tone('#e0664a'), 0.012, { part: 'star' })]),
      ],
      ground: { colour: mood.tone('#f0d6a2').top, far: mood.tone('#2f8fa8', 0.15).top, drawn: 'waves' },
      rows: room({ back: { z: -0.3, on: (p) => (Math.abs(p - x) < 0.4 ? 0.07 : 0.02), far: 0.2 }, middle: { z: -0.12, on: () => 0.015 }, front: { z: 0.33 } }),
    };
  },
};

const cave: Place = {
  when: 'in a cave or under the earth: a mine, a dragon’s den, a hiding place',
  inside: true,
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const stone = pick(d, ['#6d5b7a', '#56687f', '#7a5f5c']);
    const spark = pick(d, ['#66e0d0', '#9fb8ff', '#ff9ed0']);
    // A wall with a hole in it, that hangs full of points.
    const wall = (high: number, wide: number, up: number, off: number): Outline => {
      const outer = line(34, (t) => [HALF * (2 * t - 1), high * (0.74 + 0.26 * Math.sin(Math.PI * t) ** 0.7) + (d() - 0.5) * 0.075] as Point);
      const drips = times(11, (n) => ({ at: 0.55 + (2.04 * (n + between(d, 0.15, 0.85))) / 11, long: between(d, 0.05, 0.2), w: between(d, 0.05, 0.085) }));
      const inner = line(110, (t, n) => {
        const g = Math.PI * t;
        const drip = drips.reduce((most, p) => Math.max(most, p.long * Math.max(0, 1 - Math.abs(g - p.at) / p.w) ** 1.7), 0);
        return [off + wide * Math.cos(g) * (1 + 0.035 * Math.sin(n * 0.55) + 0.02 * Math.sin(n * 1.3)), Math.max(0, up * Math.sin(g) ** 0.7 - drip)] as Point;
      });
      return { ring: [[-HALF, 0], ...outer, [HALF, 0], ...inner] };
    };
    // Cracks and layers in the stone, over the hole and beside it.
    const cracks = (high: number, wide: number, tone: Tone, lift: number): Card => card(times(9, (n) => {
      const g = Math.PI * (0.06 + 0.88 * ((n + between(d, 0.2, 0.8)) / 9));
      const [r, long] = [between(d, 0.4, 0.75), between(d, 0.09, 0.2)];
      const [x, y] = [(wide + (HALF - wide) * r) * Math.cos(g) * 0.97, 0.7 + (high * 0.94 - 0.7) * r * Math.sin(g) - 0.55 * (1 - Math.sin(g))];
      return strip([[x - long / 2, y - 0.015], [x - long * 0.1, y + 0.012], [x + long * 0.14, y - 0.012], [x + long / 2, y + 0.02]], 0.004, 0.011, 1);
    }), tone, lift, { thick: 0.004 });
    const spikes = (list: [number, number, number][]): Outline[] => list.map(([x, h, w]) => ({ ring: line(20, (t) => { const u = 2 * t - 1; return [x + u * w * (1 + 0.12 * Math.sin(u * 14)), h * Math.min(0.97 + 0.03 * (1 - Math.abs(u)), (1.06 - Math.abs(u)) ** 1.9)] as Point; }) }));
    const gems = (x: number, s: number): [Outline[], Outline[]] => {
      const all = ([[-0.5, 0.6, -0.5], [-0.2, 1, -0.16], [0.18, 0.78, 0.2], [0.46, 0.5, 0.55]] as [number, number, number][]).map(([a, h, lean]) => ({ a: x + a * s, h: h * s, lean: lean * s * 0.6, w: s * 0.15 }));
      return [all.map(({ a, h, lean, w }) => ({ ring: [[a - w, 0], [a - w + lean * 0.8, h * 0.8], [a + lean, h], [a + w + lean * 0.8, h * 0.76], [a + w, 0]] })), all.map(({ a, h, lean, w }) => ({ ring: [[a + w * 0.2, 0], [a + w * 0.1 + lean * 0.8, h * 0.72], [a + lean, h], [a + w + lean * 0.8, h * 0.76], [a + w, 0]] }))];
    };
    const [g1, g2] = [gems(-side * 0.68, 0.26), gems(side * 0.52, 0.15)];
    const gx = -side * 0.68;
    const night = mood.time === 'night';
    return {
      layers: [
        // Stone everywhere, and one way out.
        sheet(-0.6, [
          card(back, mood.tone(blend(stone, '#241a30', 0.1), 0.5, { high: 1.2 })), card({ ring: box(0, 0, 1.3, 0.86) }, { top: mood.top, low: mood.low, high: 0.7, glow: 0.55 }, 0.01),
          ...(night ? [card(times(12, (n) => ({ ring: star(side * 0.08 - 0.32 + n * 0.055, 0.42 + ((n * 0.618) % 1) * 0.3, between(d, 0.007, 0.014)) })), { top: '#fff0c0', glow: 1.6 }, 0.018, { thick: 0.002 })] : []),
          card(round(side * 0.16, 0.43, 0.068), { top: mood.sun, glow: 1.3 }, 0.024, { part: 'sun', shine: { at: [side * 0.12, 0.42], wide: 1.1, much: 0.6, colour: mood.sun } }), card(hills(d, HALF * 0.7, 0.24, 0.36, 1.5), mood.tone('#5f8f7c', 0.45), 0.04), card(times(5, (n) => fir(d, -side * (0.02 + n * 0.075), between(d, 0.12, 0.2), 0.2)), mood.tone('#3f6f5c', 0.3, { high: 0.4 }), 0.05),
        ]),
        upright(-0.5, [card(wall(1.17, 0.42, 0.72, side * 0.08), mood.tone(stone, 0.4, { high: 1 }), 0), cracks(1.17, 0.42, mood.tone(blend(stone, '#241a30', 0.3), 0.36), 0.006), card([-0.2, -0.06, 0.13, 0.24].flatMap((x, n) => { const [p, y] = [side * 0.08 + x, 0.74 - 0.5 * x * x]; const long = between(d, 0.14, 0.3); return [strip([[p, y], [p + 0.012, y - long / 2], [p - 0.006, y - long]], 0.01, 0.005), ...times(5, (k) => leaf(p, y - (long * (k + 0.7)) / 5.4, 0.045, 0.024, k % 2 ? -0.6 : -2.5 + n * 0.05))]; }), mood.tone('#5a8f52', 0.28), 0.014, { part: 'ivy', move: sway(0, 1, 0.01, 0.8) })]),
        upright(-0.38, [card(wall(1.06, 0.6, 0.74, side * 0.03), mood.tone(blend(stone, '#241a30', 0.14), 0.22, { high: 0.9 }), 0), cracks(1.06, 0.6, mood.tone(blend(stone, '#241a30', 0.42), 0.2), 0.006), card(spikes([[-0.46, 0.18, 0.07], [0.36, 0.1, 0.06], [0.48, 0.22, 0.08]]), mood.tone(stone, 0.24, { high: 0.2 }), 0.012), ...[[-0.16, 0.42, 0.06], [0.08, 0.36, 0.045]].map(([x, y, s], n) => card(moved([{ ring: [[0, 0.16], [0.1, 0.34], [0.16, 0.14], [0.5, 0.42], [1, 0.3], [0.8, -0.02], [0.6, 0.06], [0.42, -0.14], [0.24, 0], [0, -0.3], [-0.24, 0], [-0.42, -0.14], [-0.6, 0.06], [-0.8, -0.02], [-1, 0.3], [-0.5, 0.42], [-0.16, 0.14], [-0.1, 0.34]] }], x * side, y, s), mood.tone('#2c2230', 0.05), 0.02 + n * 0.006, { part: `bat${n}`, move: { how: 'flap', far: 0.3, takes: 2 + n * 0.6, about: [x * side, y], after: n } }))]),
        upright(-0.24, [card(wall(0.9, 0.74, 0.7, 0), mood.tone(blend(stone, '#241a30', 0.3), 0.08, { high: 0.8 }), 0), cracks(0.9, 0.74, mood.tone(blend(stone, '#241a30', 0.55), 0.06), 0.006), card(g2[0], { ...mood.tone(spark, 0.05), glow: 0.7 }, 0.012, { part: 'gems2', shine: { at: [side * 0.52, 0.08], wide: 0.6, much: 0.4, colour: spark } }), card(g2[1], { ...mood.tone(blend(spark, '#274a78', 0.45), 0.05), glow: 0.5 }, 0.018, { part: 'gems2' })]),
        upright(0.06, [card([...spikes([[side * 0.82, 0.5, 0.11], [side * 0.68, 0.24, 0.09], [-side * 0.86, 0.36, 0.07]]), land(HALF, (x) => 0.01 + 0.13 * Math.abs(x) ** 5)], mood.tone(blend(stone, '#241a30', 0.4), 0, { high: 0.5 }), 0), card(g1[0], { ...mood.tone(spark), glow: 0.8 }, 0.014, { part: 'gems1', shine: { at: [gx, 0.12], wide: 1, much: 0.5, colour: spark } }), card(g1[1], { ...mood.tone(blend(spark, '#274a78', 0.45)), glow: 0.55 }, 0.02, { part: 'gems1' })]),
        sheet(0.5, [card([land(HALF, (x) => 0.02 + 0.15 * Math.abs(x) ** 3 + 0.012 * Math.sin(x * 23)), ...spikes([[-0.82, 0.24, 0.1], [-0.64, 0.12, 0.08], [0.7, 0.13, 0.08], [0.84, 0.28, 0.09]])], mood.tone(blend(stone, '#1c1428', 0.6), 0, { high: 0.3 }), 0)]),
      ],
      ground: { colour: mood.tone(blend(stone, '#241a30', 0.15)).top, far: mood.tone(blend(stone, '#e8d6b8', 0.2), 0.3).top, drawn: 'sand' },
      rows: room({ back: { z: -0.31, on: () => 0.01, far: 0.2 }, middle: { z: -0.05, taken: [[-0.95, -0.78], [0.78, 0.95]] }, air: { z: -0.3, on: () => 0.46 } }),
      fire: { at: [gx * 0.9, 0.2, 0.32], colour: spark, much: 0.8 },
    };
  },
};

const underwater: Place = {
  when: 'under the sea: a reef, mermaids, a submarine, the sea floor',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const night = mood.time === 'night';
    const lit = night ? 0.6 : 0;
    const [top, haze, deep] = night ? ['#2b6fa0', '#1d5580', '#0c2a4c'] : mood.time === 'day' ? pick(d, [['#a4e4dc', '#45a5b8', '#1d6b8a'], ['#c0ead0', '#4ba99f', '#1c6a78']]) : ['#e6d9b0', '#5aa3a4', '#235f78'];
    // Down here the water takes the colours, not the evening.
    const wet = (colour: string, far = 0, high = 0.35): Tone => { const c = blend(blend(colour, deep, night ? 0.42 : 0.12), haze, far * 0.85); return { top: c, low: blend(c, night ? deep : haze, 0.2), high }; };
    const kelp = (x: number, high: number, n: number, colour: string, far: number, lift: number): Card => {
      const at = (t: number): Point => [x + 0.03 * Math.sin(t * 7 + n), high * t];
      return card([strip(line(6, at), 0.016, 0.005, 3), ...times(9, (k) => { const t = 0.12 + k * 0.095; return leaf(...at(t), 0.1 * (1.1 - t * 0.5), 0.032, k % 2 ? 0.95 : 2.2); }), leaf(...at(0.97), 0.09, 0.03, 1.6)], wet(colour, far, high), lift, { part: `kelp${n}`, move: sway(x, n, 0.05) });
    };
    // Coral that forks, as a tree without leaves.
    const fork = (x: number, y: number, long: number, angle: number, wide: number, left: number): Outline[] => {
      const end: Point = [x + Math.cos(angle) * long, y + Math.sin(angle) * long];
      return [strip([[x, y], end], wide, wide * 0.8), round(...end, wide * 0.42), ...(left ? [-0.42, 0.42].flatMap((g) => fork(...end, long * between(d, 0.7, 0.86), angle + g * between(d, 0.8, 1.2), wide * 0.8, left - 1)) : [])];
    };
    const fish = (x: number, y: number, s: number, way: number) => moved([soft([[-0.6, 0], [-0.1, 0.36], [0.45, 0.26], [0.72, 0], [0.45, -0.24], [-0.1, -0.34]]), { ring: [[-0.48, 0], [-1, 0.36], [-0.86, 0], [-1, -0.36]] }], x, y, s, way);
    const shoal = (cx: number, cy: number, count: number, s: number, way: number) => times(count, (n) => fish(cx + ((n * 0.618) % 1 - 0.5) * 0.4, cy + ((n * 0.382 + 0.1) % 1 - 0.5) * 0.17, s * between(d, 0.8, 1.15), way)).flat();
    // A fan as fine as lace, and sponges like vases.
    const fx = -side * 0.72;
    const fan: Outline = { ring: [[fx - 0.02, 0], ...line(30, (t) => { const g = Math.PI * (1.12 - 1.24 * t); const q = 0.2 + 0.012 * Math.sin(t * 60); return [fx + q * 0.86 * Math.cos(g), 0.17 + q * Math.sin(g)] as Point; }), [fx + 0.02, 0]], holes: [0.075, 0.115, 0.155].flatMap((q, k) => times(5 + k * 3, (n) => { const g = Math.PI * (1.02 - (1.04 * (n + 0.5)) / (5 + k * 3)); return circle(fx + q * 0.86 * Math.cos(g), 0.17 + q * Math.sin(g), 0.0125, 8); })) };
    const vases = [[-0.54, 0.19, 0.034], [-0.47, 0.12, 0.028], [-0.88, 0.14, 0.032]].map(([p, h, w]): Outline => { const v = p * side; return { ...soft([[v - w * 0.45, 0], [v - w * 0.7, h * 0.5], [v - w, h * 0.98], [v, h * 1.04], [v + w, h * 0.98], [v + w * 0.7, h * 0.5], [v + w * 0.45, 0]], 4), holes: [circle(v, h * 0.95, w * 0.7, 14, 0.28)] }; });
    const jx = -side * between(d, 0.36, 0.5);
    const jelly = night || d() < 0.4;
    const beams = [[-0.5, 0.12], [-0.12, 0.18], [0.3, 0.14]].map(([x, w]): Outline => ({ ring: [[x + 0.2, surface(x + 0.2)], [x + 0.2 + w * 0.7, surface(x + 0.2 + w * 0.7)], [x - 0.05 + w * 1.5, 0.16], [x - 0.24, 0.16]] }));
    return {
      layers: [
        sheet(-0.6, [
          card(back, { top, low: blend(haze, deep, 0.35), high: 1.15, glow: 0.3 }), card(beams, { top: blend(top, '#fffbe0', night ? 0.12 : 0.45), low: blend(haze, deep, 0.2), high: 1, glow: 0.35 }, 0.007, { thick: 0.002, move: drift(1, 0.03, 9) }),
          card(land(HALF * 0.98, rolling(d, 0.34, 0.56, 1.6)), wet('#3f7f92', 0.72, 0.6), 0.035),
          card(shoal(side * 0.3, 0.72, 9, 0.042, side), wet('#35708c', 0.36), 0.05, { part: 'shoal', move: drift(2, 0.06, 11) }),
        ]),
        upright(-0.45, [kelp(side * 0.8, 0.86, 1, '#4a8f6c', 0.42, 0), kelp(side * 0.66, 0.66, 2, '#4a8f6c', 0.46, 0.006), kelp(-side * 0.82, 0.7, 3, '#4a8f6c', 0.44, 0.003), card([crown(d, -side * 0.6, 0.14, 0.16, 0.16), crown(d, side * 0.44, 0.1, 0.13, 0.12)], wet('#c9708f', 0.34), 0.012), card(land(HALF, rolling(d, 0.08, 0.17)), wet('#b9b08a', 0.5), 0.022)]),
        upright(-0.28, [
          ...(jelly ? [card([soft([[jx - 0.09, 0.52], [jx - 0.075, 0.6], [jx, 0.645], [jx + 0.075, 0.6], [jx + 0.09, 0.52], [jx + 0.045, 0.535], [jx, 0.52], [jx - 0.045, 0.535]]), ...times(6, (n) => { const p = jx - 0.06 + n * 0.024; return strip([[p, 0.54], [p + 0.014, 0.46], [p - 0.012, 0.38], [p + 0.008, 0.29 + 0.03 * (n % 3)]], 0.011, 0.003); })], { ...wet('#f6b7c8', 0.05), glow: 0.9 }, 0, { part: 'jelly', move: { how: 'bob', far: 0.035, takes: 7 }, shine: { at: [jx, 0.56], wide: 0.7, much: 0.5, colour: '#ff9fc0' } })] : []),
          card(shoal(side * 0.42, 0.52, 6, 0.05, -side), wet('#f0a04a', 0.1), 0.01, { part: 'shoal2', move: drift(3, 0.05, 8) }),
          card([...fork(-side * 0.7, 0.02, 0.13, 1.6, 0.034, 3), ...fork(side * 0.62, 0.02, 0.1, 1.5, 0.028, 3)], { ...wet('#e2604a', 0.1, 0.4), glow: lit }, 0.016, { part: 'coral' }), card(land(HALF, rolling(d, 0.03, 0.08)), wet('#d2c391', 0.26), 0.026),
        ]),
        upright(0.03, [
          kelp(side * 0.82, 0.62, 4, '#2f7a5c', 0.06, 0), kelp(side * 0.73, 0.46, 5, '#4f9460', 0.04, 0.008), card(fan, { ...wet('#e8904a', 0.02), glow: lit }, 0.012, { part: 'fan', move: sway(-side * 0.72, 2, 0.02) }), card(vases, { ...wet('#c9618a', 0.04, 0.2), glow: lit }, 0.02, { part: 'vases' }), card(land(HALF, (x) => 0.012 + 0.05 * Math.abs(x) ** 3), wet('#e2cf98', 0.06), 0.02),
        ]),
        sheet(0.49, [
          card([...fork(side * 0.74, 0.02, 0.085, 1.7, 0.026, 3), ...fork(-side * 0.84, 0.02, 0.06, 1.5, 0.022, 2)], { ...wet('#d84f6c'), glow: lit * 1.4 }, 0, { part: 'coral2' }), card([crown(d, -side * 0.7, 0.05, 0.1, 0.1, 9), crown(d, side * 0.88, 0.04, 0.06, 0.07, 7)], { ...wet('#8a62a0'), glow: lit }, 0.01),
          card(land(HALF, (x) => 0.02 + 0.05 * Math.abs(x) ** 2), wet('#ead8a2', 0, 0.1), 0.018), card([{ ring: star(-side * 0.44, 0.03, 0.03, 5, 0.45) }], wet('#e87a4a'), 0.026, { part: 'star' }),
        ]),
      ],
      ground: { colour: wet('#e4d29c').top, far: wet('#b9b88e', 0.5).top, drawn: 'sand' },
      rows: room({ back: { on: () => 0.05 }, middle: { taken: [[-0.95, -0.72], [0.72, 0.95]] }, air: { z: -0.2, on: () => 0.44, far: 0.1, tall: 0.3 } }),
      falls: 'bubbles',
      light: { key: night ? '#a9d0ff' : '#e4fbf2', sky: night ? '#5f98d0' : '#a9e0e4', floor: night ? '#1f4a78' : '#4f9098', behind: night ? '#081a30' : '#123f4e', dark: night ? 1 : Math.max(0.3, mood.dark) },
    };
  },
};

const moor: Place = {
  when: 'a lonely moor, heath or bog: wind, mist, ghosts, standing stones, Wuthering Heights',
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const heath = pick(d, ['#96608f', '#a5678a', '#82649c']);
    const tor = side * between(d, 0.4, 0.5);
    const home = -side * between(d, 0.32, 0.4);
    const t = -side * 0.68;
    // Two hills lean against each other: the one with the rocks behind, the one with the lonely house before it.
    const swell = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));
    const [p, q] = [d() * 7, d() * 7];
    const high: High = (x) => 0.21 + 0.24 * swell(x - tor, 0.42) + 0.012 * Math.sin(x * 9 + p);
    const heather: High = (x) => 0.12 + 0.2 * swell(x - home * 1.25, 0.5) + 0.01 * Math.sin(x * 11 + q);
    const rocks: Outline[] = ([[-0.09, 0, 0.13, 0.08], [0.07, 0, 0.17, 0.07], [-0.07, 0.07, 0.17, 0.055], [0.085, 0.062, 0.1, 0.05], [-0.06, 0.118, 0.12, 0.05], [-0.075, 0.16, 0.07, 0.035]] as const).map(([a, b, w, h]) =>
      soft([[tor + a - w / 2, high(tor) + b - 0.03], [tor + a - w * 0.46, high(tor) + b + h - 0.02], [tor + a + w * 0.44, high(tor) + b + h - 0.024], [tor + a + w / 2, high(tor) + b - 0.03]], 4));
    // The path comes down from the door and is wider the nearer it is.
    const path = line(16, (k) => [home + 0.02 * side + side * (0.1 * Math.sin(k * 5.2) * (0.35 + k) + 0.16 * k * k), (heather(home) - 0.005) * (1 - k) ** 1.15] as Point);
    const road: Outline = { ring: [...path.map(([x, y], n): Point => [x - 0.006 - 0.05 * (n / 16) ** 1.3, y]), ...path.map(([x, y], n): Point => [x + 0.006 + 0.05 * (n / 16) ** 1.3, y]).reverse()] };
    // The wind has always come from the same side.
    const lean = (points: Point[]): Point[] => points.map(([a, b]) => [t + a * side * 1.22, b * 1.22]);
    const bare = [strip(lean([[0, 0], [-0.03, 0.16], [0.03, 0.32], [0.12, 0.44]]), 0.07, 0.026), ...([[[0, 0.26], [0.1, 0.34], [0.24, 0.38]], [[0.03, 0.32], [0.05, 0.44], [0.16, 0.53]], [[0.1, 0.42], [0.2, 0.48], [0.31, 0.49]], [[-0.02, 0.2], [0.08, 0.25], [0.19, 0.27]], [[0.06, 0.45], [0.12, 0.54], [0.22, 0.58]]] as Point[][]).map((o) => strip(lean(o), 0.024, 0.005)), ...([[[0.12, 0.35], [0.18, 0.42]], [[0.17, 0.365], [0.26, 0.34]], [[0.1, 0.49], [0.13, 0.55]], [[0.2, 0.48], [0.28, 0.55]], [[0.12, 0.26], [0.2, 0.31]]] as Point[][]).map((o) => strip(lean(o), 0.011, 0.003))];
    const mist = (y: number, n: number, lift: number): Card => card(times(3, (k) => { const [x, w] = [-0.56 + k * 0.52 + between(d, -0.1, 0.1), between(d, 0.18, 0.27)]; return soft([[x - w, y], [x - w * 0.4, y + 0.022], [x + w * 0.3, y + 0.016], [x + w, y + 0.004], [x + w * 0.4, y - 0.014], [x - w * 0.5, y - 0.016]], 5); }), { ...mood.tone('#f2eee6', 0.4, { high: 0.01 }), glow: 0.08 }, lift, { thick: 0.003, move: drift(n, 0.05, 12) });
    const misty = mood.weather === 'fog' || mood.weather === 'rain' || (mood.time === 'dawn' && mood.weather === 'clear');
    // Cushions of heather in groups, the lit side of each on top of it.
    const cushions = ([[-0.84, 0.09], [-0.7, 0.06], [-0.4, 0.055], [-0.3, 0.075], [0.16, 0.05], [0.44, 0.085], [0.56, 0.06], [0.82, 0.08]] as Point[]).map(([x, r]): Point => [x + between(d, -0.03, 0.03), r * between(d, 0.85, 1.15)]);
    // Lights over the bog, that nobody should follow.
    const wisp = (x: number, y: number, n: number): Card => card(soft([[x - 0.016, y], [x - 0.012, y + 0.022], [x + 0.004, y + 0.062], [x + 0.012, y + 0.022], [x + 0.016, y], [x, y - 0.014]], 4), { top: '#d6fff0', low: '#8fe8d8', high: y + 0.05, glow: 1.4 }, 0.03 + n * 0.006, { part: `wisp${n}`, thick: 0.003, move: { how: 'bob', far: 0.03, takes: 5 + n * 1.3, after: n * 2 }, shine: { at: [x, y + 0.01], wide: 0.36, much: 0.6, colour: '#8ff0d8' } });
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, more: [card(hills(d, HALF * 0.98, 0.3, 0.44, 0.8), earth(mood, '#6f7f9c', 0.7, { high: 0.5 }), 0.045)] }),
        upright(-0.48, [card(rocks, mood.tone('#655f70', 0.34, { high: 0.6 }), 0, { part: 'tor' }), card(land(HALF, high), earth(mood, '#77805e', 0.42, { high: 0.45 }), 0.012)]),
        upright(-0.37, [
          ...(mood.weather === 'storm' ? [] : [smoke(mood, home - 0.05, heather(home) + 0.13, 0.2, 0)]),
          card([{ ring: box(home, heather(home) - 0.03, 0.17, 0.1) }, { ring: box(home - 0.05, heather(home) + 0.08, 0.026, 0.06) }, { ring: box(home + 0.066, heather(home) + 0.08, 0.026, 0.05) }], mood.bare('#7d7683', 0.2), 0.006, { part: 'home' }),
          card({ ring: [[home - 0.1, heather(home) + 0.065], [home - 0.07, heather(home) + 0.115], [home + 0.07, heather(home) + 0.115], [home + 0.1, heather(home) + 0.065]] }, mood.tone('#453e4e', 0.2), 0.012, { part: 'home' }),
          pane(mood, [-0.045, 0.055].map((x) => ({ ring: box(home + x, heather(home) + 0.015, 0.026, 0.032) })), 0.015, [home, heather(home) + 0.03], 0.3, 0.5),
          card(land(HALF, heather), earth(mood, heath, 0.24, { high: 0.32 }), 0.02), card(road, mood.tone('#dcc9a4', 0.2, { high: 0.02 }), 0.028, { thick: 0.004 }), ...(misty ? [mist(0.14, 1, 0.04)] : []),
        ]),
        upright(-0.21, [
          card(meadow(d, (x) => 0.02 + 0.05 * Math.abs(x + side * 0.3), 0.03, 100), earth(mood, '#7c7d4a', 0.16, { high: 0.12 }), 0.012),
          card(cushions.map(([x, r]) => crown(d, x, 0.04, r, r * 0.75, 9)), mood.tone(blend(heath, '#4a2c50', 0.25), 0.1, { high: 0.12 }), 0.02), card(cushions.flatMap(([x, r]) => [crown(d, x - r * 0.25, 0.04 + r * 0.3, r * 0.55, r * 0.36, 7), crown(d, x + r * 0.45, 0.04 + r * 0.12, r * 0.34, r * 0.24, 6)]), mood.tone(blend(heath, '#f09ac0', 0.45), 0.1, { high: 0.1 }), 0.028),
        ]),
        upright(0, [card(bare, mood.bare('#352b33', 0.03, { high: 0.7 }), 0, { part: 'thorn', move: sway(t, 1, 0.012) }), card([[0.6, 0.1, 0.24], [0.73, 0.13, 0.4], [0.86, 0.12, 0.28]].map(([x, w, h]) => boulder(d, side * x, w, h)), mood.tone('#8b8791', 0.05, { high: 0.3 }), 0.004, { part: 'stones' }), card(meadow(d, (x) => 0.012 + 0.06 * Math.abs(x) ** 3, 0.03, 90), earth(mood, '#75763f', 0.06, { high: 0.1 }), 0.02), ...(mood.dark > 0.9 && !mood.falls ? [wisp(-side * 0.26, 0.1, 0), wisp(side * 0.2, 0.16, 1), wisp(side * 0.42, 0.08, 2)] : [])]),
        sheet(0.49, [
          card(times(8, (n) => { const x = (n % 2 ? 1 : -1) * (0.86 - n * 0.045); return tuft(d, x, 0.03, between(d, 0.14, 0.24), 0.13, 8); }), mood.tone('#a8965a', 0, { high: 0.2 }), 0, { move: sway(0, 2, 0.008) }), card(meadow(d, (x) => 0.018 + 0.06 * Math.abs(x) ** 2, 0.022), earth(mood, '#5a5a34', 0, { high: 0.1 }), 0.01),
          card(flowers(d, times(14, (n): Point => [(n % 2 ? 1 : -1) * (0.88 - n * 0.04), 0.035]), [0.07, 0.13], 0.02, 'bell').petals, mood.tone(blend(heath, '#f08abc', 0.5)), 0.018),
        ]),
      ],
      ground: { colour: mood.tone('#80804c').top, far: mood.tone('#8f7f74', 0.3).top, drawn: 'grass' },
      rows: room({ back: { z: -0.29, on: () => 0.02, far: 0.22 }, middle: { taken: [beside(-side, 0.56, 0.8), beside(side, 0.66, 0.95)] } }),
    };
  },
};

export const NATURE: Record<string, Place> = { sea, forest, coast, river, wood, jungle, mountains, desert, savanna, karoo, farm, 'cape farm': capeFarm, garden, snowfield, island, cave, underwater, moor, 'ship’s deck': deck, 'open sea': openSea, veld };
