/** Places out of doors, away from people. */
import { blend } from '../colour';
import type { Outline } from '../cut';
import { arch, between, box, circle, hills, land, line, star, type Dice } from '../draw';
import type { Mood } from '../mood';
import type { Tone } from '../paper';
import type { Card, Falls, Flat, Row, Setting } from '../scene';
import { fog, HALF, heaven, mist, sheet, sunIn, type Making, type Place } from './common';
import {
  atHour, banks, bare, beds, birch, blades, bloom, bush, card, corner, crown, drift, earth, ferns, flowers, foamy, frond, horizon, inSnow, leaf, lit, meadow, moved, oak, patches, pick, pine, puddles,
  ripples, rolling, round, snowy, soft, spruce, steps, stones, strewn, strip, sunny, sway, swell, tide, times, trail, treeline, tuft, upright, water, type High, type Point,
} from './land';

// --- What only grows or stands out here ---

export const gull = (x: number, y: number, s: number): Outline => soft(([[-1, 0.12], [-0.5, 0.42], [0, 0.04], [0.5, 0.46], [1, 0.2], [0.48, 0.24], [0, -0.16], [-0.46, 0.2]] as Point[]).map(([a, b]) => [x + a * s, y + b * s]), 3);
/** Beasts one high, that look to the right: only for far away. */
const legs = (xs: number[], high: number, wide: number) => xs.map((x, n) => strip([[x, high], [x + (n % 2 ? 0.03 : -0.02), 0]], wide, wide * 0.7));
export const BEASTS = {
  camel: [soft([[-0.42, 0.5], [-0.38, 0.7], [-0.2, 0.8], [-0.04, 1], [0.12, 0.78], [0.34, 0.7], [0.38, 0.54], [0, 0.45]]), ...legs([-0.34, -0.24, 0.2, 0.3], 0.56, 0.075), strip([[0.28, 0.62], [0.48, 0.56], [0.58, 0.76], [0.6, 0.98]], 0.16, 0.08), soft([[0.54, 1.02], [0.64, 1.05], [0.8, 0.96], [0.76, 0.91], [0.58, 0.93]])],
  giraffe: [soft([[-0.24, 0.42], [-0.22, 0.54], [0, 0.6], [0.16, 0.66], [0.2, 0.5], [0.12, 0.42]]), ...legs([-0.2, -0.13, 0.09, 0.16], 0.48, 0.045), strip([[0.12, 0.54], [0.24, 0.78], [0.32, 1]], 0.13, 0.055), soft([[0.27, 1.03], [0.33, 1.07], [0.48, 0.98], [0.46, 0.94], [0.33, 0.95]]), strip([[-0.22, 0.5], [-0.27, 0.32]], 0.02, 0.03)],
  elephant: [soft([[-0.56, 0.44], [-0.55, 0.78], [-0.3, 0.96], [0.1, 0.93], [0.36, 0.86], [0.34, 0.4], [-0.1, 0.36]]), ...legs([-0.46, -0.3, 0.12, 0.27], 0.5, 0.15), soft([[0.2, 0.62], [0.28, 0.98], [0.5, 1.02], [0.62, 0.8], [0.5, 0.56]]), strip([[0.54, 0.8], [0.68, 0.52], [0.66, 0.24], [0.76, 0.12]], 0.18, 0.06), strip([[0.54, 0.58], [0.72, 0.52], [0.82, 0.58]], 0.045, 0.01)],
  sheep: [soft([[-0.55, 0.45], [-0.5, 0.78], [-0.2, 0.95], [0.2, 0.92], [0.44, 0.74], [0.42, 0.42], [0, 0.3]]), ...legs([-0.36, -0.2, 0.18, 0.32], 0.45, 0.09), soft([[0.36, 0.8], [0.5, 0.92], [0.74, 0.66], [0.66, 0.56], [0.44, 0.6]])],
} satisfies Record<string, Outline[]>;

/** A window: lit when it is dark. */
export const pane = (mood: Mood, shapes: Outline[], lift: number, at: Point, far = 0, wide = 0.5): Card =>
  mood.dark > 0.3 ? card(shapes, { top: '#ffd27a', glow: 1.3 }, lift, { shine: { at, wide, much: 0.45, colour: '#ffc873' } }) : card(shapes, mood.bare('#4d4a4c', far), lift);
/** Smoke out of a chimney. */
export const smoke = (mood: Mood, x: number, y: number, high: number, lift: number): Card => {
  const at = (t: number, side: number): Point => [x + high * (0.14 * Math.sin(t * 6.5) * (0.3 + t) + side * (0.03 + 0.075 * Math.sin(Math.PI * t ** 1.3))), y + high * t];
  return card({ ring: [...line(18, (t) => at(t, 1 - t ** 6)), ...line(18, (t) => at(1 - t, (1 - t) ** 6 - 1)).slice(1)] }, mood.tone('#f6eee0', 0.2, { high: 0.02 }), lift, { move: sway(x, 0, 0.06, y) });
};
export const gulls = (d: Dice, mood: Mood, side: number, colour = '#f7f1e2', count = 3): Card[] =>
  times(count, (n) => card(gull(side * (0.28 + n * 0.14 + d() * 0.05), 0.66 + (n % 2) * 0.09 + d() * 0.05, between(d, 0.032, 0.05)), mood.tone(colour, 0.15), 0.055 + n * 0.006, { part: 'gulls', move: { ...drift(n, 0.035, 7) } }));
/** A butterfly that hangs about one spot; its wings beat. */
export const flutter = (mood: Mood, x: number, y: number, s: number, colour: string, n: number, lift: number): Card =>
  card(moved([-1, 1].flatMap((side) => moved([soft([[0.04, 0], [0.3, 0.75], [0.95, 0.85], [0.9, 0.25], [0.62, 0.02], [0.72, -0.45], [0.4, -0.62], [0.06, -0.2]], 3)], 0, 0, 1, side)).concat(strip([[0, 0.4], [0, -0.45]], 0.12, 0.05)), x, y, s), mood.tone(colour), lift, { part: `butterfly${n}`, thick: 0.003, move: { how: 'flap', far: 0.32, takes: 2.6 + n * 0.7, about: [x, y], after: n } });
/** What falls in fair weather at night: nothing if the weather itself sends something down. */
export const byNight = (mood: Mood, falls: Falls): Falls | undefined => mood.falls ?? (mood.time === 'night' && mood.weather === 'clear' ? falls : undefined);

const ROOM = {
  back: { z: -0.37, on: () => 0.06, far: 0.4, tall: 0.2 },
  middle: { z: -0.08, on: () => 0, far: 0.14, tall: 0.3 },
  front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
  air: { z: -0.42, on: () => 0.78, far: 0.2, tall: 0.24 },
} satisfies Record<string, Row>;
export const room = (other: { [K in keyof typeof ROOM]?: Partial<Row> } = {}): Setting['rows'] =>
  ({ back: { ...ROOM.back, ...other.back }, middle: { ...ROOM.middle, ...other.middle }, front: { ...ROOM.front, ...other.front }, air: { ...ROOM.air, ...other.air } });
/** From a to b, on the left or on the right. */
export const beside = (side: number, a: number, b: number): [number, number] => (side > 0 ? [a, b] : [-b, -a]);

/** A palm that leans: a trunk and two hands of leaves. */
export function palm(d: Dice, mood: Mood, x: number, high: number, lean: number, far: number, n: number, lift = 0, colour = '#3f7d55', y = 0): Card[] {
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
export function peak(d: Dice, x: number, high: number, wide: number) {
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
export const mountain = (d: Dice, mood: Mood, x: number, high: number, wide: number, colour: string, far: number, lift: number, white = true): Card[] => {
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
/** An aloe: a rosette of thick leaves on its skirt of dry ones, and candles in flower. */
export function aloe({ d, mood }: Making, x: number, high: number, lift: number, n: number): Card[] {
  const y = high * 0.32;
  const more = { part: `aloe${n}` };
  const star2 = (angles: number[], long: number, wide: number) => angles.map((a) => leaf(x, y, high * long * between(d, 0.9, 1.1), high * wide, a));
  const spikes: Point[] = [[-0.16, 0.92], [0.04, 1.06], [0.2, 0.86]].map(([a, b]) => [x + a * high, b * high]);
  return [
    card([strip([[x, 0], [x, y * 1.1]], high * 0.15, high * 0.12), ...star2([-2.6, -2.2, -1.9, -1.2, -0.9, -0.5], 0.27, 0.07)], mood.tone('#8f6d4c', 0), lift, more), card(spikes.map(([a, b]) => strip([[x, y], [(x + a) / 2 + (a - x) * 0.2, (y + b) / 2], [a, b]], high * 0.024, high * 0.016)), mood.tone('#8a6a4a', 0), lift + 0.004, { ...more, thick: 0.003 }),
    card(star2([3.3, 2.9, 2.45, 1.95, 1.2, 0.7, 0.25, -0.15], 0.46, 0.12), mood.tone('#5f8577', 0, { high }), lift + 0.008, more), card(star2([2.7, 2.2, 1.57, 0.95, 0.45], 0.35, 0.11), mood.tone('#92b09a', 0, { high }), lift + 0.014, { ...more, thick: 0.005 }),
    ...(inSnow(mood) ? [] : [card(spikes.map(([a, b]) => ({ ring: circle(a, b, high * 0.042, 14, 3.1) })), mood.bare('#b8402c'), lift + 0.018, more), card(spikes.map(([a, b]) => ({ ring: circle(a - high * 0.008, b + high * 0.045, high * 0.024, 12, 3) })), mood.bare('#e58a4a'), lift + 0.022, { ...more, thick: 0.003 })]),
  ];
}
/** A koppie: slopes of scree, and flat on top. */
export function koppie(d: Dice, x: number, high: number, wide: number, flat = 0.42): [Outline, Outline] {
  const edge = (side: number): Point[] => [[1, 0], [0.8, 0.16], [0.63, 0.4], [0.53, 0.62], [0.5, 0.66], [0.47, 0.8], [0.455, 0.82], [flat, 0.97]].map(([a, b]) => [x + side * a * wide * between(d, 0.97, 1.03), b * high]);
  const [left, right] = [edge(-1), edge(1)];
  const top: Point[] = line(5, (t, n) => [x + (2 * t - 1) * flat * wide * 0.96, high * (n % 2 ? 1 : 0.985)]);
  const scree = line(10, (t, n) => [right[4][0] + (left[4][0] - right[4][0]) * t, high * (n % 2 ? 0.58 : 0.68)] as Point);
  return [{ ring: [...left, ...top, ...right.reverse()] }, { ring: [...left.slice(4), ...top, ...right.slice(0, 4), ...scree.slice(1, -1)] }];
}
/** A fence of posts with rails or wires. */
export const fence = (from: number, to: number, on: High, high: number, step: number, rails: number[], thin = 0.012, wire = 0.008): Outline[] => {
  const count = Math.max(1, Math.round((to - from) / step));
  const at = (n: number) => from + ((to - from) * n) / count;
  return [...times(count + 1, (n) => ({ ring: box(at(n), on(at(n)) - 0.02, thin, high + 0.02) })), ...rails.flatMap((r) => times(count, (n) => strip([[at(n), on(at(n)) + high * r], [at(n + 1), on(at(n + 1)) + high * r]], wire, wire)))];
};
/** The sheet at the very back, as large as the sky, for where there is no sky. */
const surface: High = (x) => 1.3 * (0.72 + 0.28 * Math.max(0, Math.sin((Math.PI * (x + HALF)) / HALF / 2)) ** 0.6);
const back: Outline = land(HALF, surface);

// --- The places ---

/** With people in it the sea is seen from a ship: planks to stand on, a rail, a mast, and the water behind that. */
function onDeck(making: Making, side: number): Setting {
  const { d, mood } = making;
  const sky = heaven(making, { more: gulls(d, mood, side) });
  sky.cards.push(...horizon(making, 0.3, sunIn(sky)), ...farShip(making, -side * between(d, 0.3, 0.44), 0.29, 0.16, 0.052));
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
      sky,
      upright(-0.46, swell(making, { high: 0.06, long: 0.24, foot: 0.17, far: 0.62 })), upright(-0.36, swell(making, { high: 0.075, long: 0.31, foot: 0.11, far: 0.42, way: -1, n: 1 })), upright(-0.24, swell(making, { high: 0.09, long: 0.4, foot: 0.05, far: 0.2, n: 2 })),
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
    ground: { colour: mood.tone(wood).top, far: mood.tone(wood, 0.25).top, drawn: 'boards', flat: inSnow(mood) ? [] : [{ colour: mood.tone(blend(wood, '#e0b684', 0.3)).top, shapes: times(7, (n) => ({ ring: box((n - 3) * 0.24 + 0.05, -0.6 + 0.16 * (n % 4), 0.108, 0.62) })) }, { colour: mood.tone(blend(wood, '#5a3622', 0.3)).top, shapes: times(26, (n) => ({ ring: circle(-0.84 + ((n * 0.618) % 1) * 1.68, -0.6 + n * 0.05, 0.007, 8) })) }] },
    rows: {
      back: { z: -0.34, on: () => 0.1, far: 0.35, tall: 0.24 },
      middle: { z: -0.18, on: () => 0.1, far: 0.2, tall: 0.28 },
      front: { z: 0.34, on: () => 0, far: 0, tall: 0.34 },
      air: { z: -0.4, on: () => 0.72, far: 0.2, tall: 0.24 },
    },
  };
}

/** Another ship a long way off, under sail. */
export function farShip({ d, mood }: Making, x: number, y: number, size: number, lift: number): Card[] {
  const way = d() < 0.5 ? 1 : -1;
  const more = { part: 'ship', thick: 0.004, move: { how: 'rock', far: 0.035, takes: 6, about: [x, y] as Point } } satisfies Partial<Card>;
  const put = (rings: Point[][]) => moved(rings.map((ring) => ({ ring })), x, y, size, way);
  const sail = (a: number, low: number, high: number, w: number): Point[] => [[a - w, low], [a + w * 0.9, low], [a + w * 1.12, (low + high) / 2], [a + w * 0.72, high], [a - w * 0.74, high], [a - w * 0.72, (low + high) / 2]];
  return [
    card(put([[[-0.62, 0.2], [-0.5, 0.12], [0.5, 0.12], [0.86, 0.24], [0.5, -0.06], [-0.44, -0.06]], ...[-0.3, 0.04, 0.34].map((a): Point[] => [[a - 0.014, 0.1], [a + 0.014, 0.1], [a + 0.01, 1.06], [a - 0.01, 1.06]])]), mood.tone('#5a3f38', 0.32), lift, more),
    card(put([sail(-0.3, 0.2, 0.5, 0.13), sail(-0.3, 0.54, 0.76, 0.1), sail(0.04, 0.2, 0.54, 0.16), sail(0.04, 0.58, 0.84, 0.13), sail(0.04, 0.87, 1.02, 0.09), sail(0.34, 0.2, 0.48, 0.12), sail(0.34, 0.52, 0.74, 0.09), [[0.46, 0.22], [0.82, 0.26], [0.42, 0.72]]]), mood.tone('#fbf1dc', 0.24), lift + 0.005, more),
    card(put([[[0.04, 1.06], [0.04, 1.14], [-0.14, 1.11]]]), mood.bare('#b8402f', 0.2), lift + 0.008, more),
  ];
}
/** Nothing but water, and another ship a long way off. */
/** The sea with nobody's ship under one. Long ago there is no other ship either, and no land. */
const seaAlone = (making: Making, empty = false): Setting => {
  const { d, mood } = making;
  const side = sideOf(d);
  const sky = heaven(making, { more: gulls(d, mood, side) });
  const sun = sunIn(sky);
  sky.cards.push(...(empty ? [] : [card(land(HALF * 0.98, (x) => 0.3 + 0.09 * Math.max(0, Math.sin(x * 3.4 + side * 1.1)) ** 1.5), mood.tone('#7f93a4', 0.86, { high: 0.4 }), 0.0355)]), ...horizon(making, 0.3, sun, 0.04), ...(empty ? [] : farShip(making, side * between(d, 0.3, 0.46), 0.285, 0.2, 0.054)));
  const jump = -side * between(d, 0.3, 0.42);
  const leap = (x: number, y: number, s: number): Outline => moved([soft([[-1, -0.2], [-0.62, 0.22], [-0.1, 0.5], [0.05, 0.86], [0.2, 0.5], [0.6, 0.3], [0.86, 0], [1.14, -0.12], [0.84, -0.14], [0.5, 0], [0, 0.16], [-0.5, 0.0], [-0.84, -0.42]], 4)], x, y, s, side)[0];
  return {
    layers: [
      sky,
      upright(-0.5, swell(making, { high: 0.05, long: 0.2, foot: 0.17, far: 0.74 })),
      upright(-0.41, [...swell(making, { high: 0.06, long: 0.27, foot: 0.11, far: 0.56, way: -1, n: 1 })]),
      upright(-0.3, [...(mood.weather === 'storm' ? [] : [card([leap(jump, 0.19, 0.085), leap(jump + side * 0.17, 0.17, 0.066)], mood.bare('#4f6478', 0.16), -0.012, { part: 'dolphins', move: { how: 'bob', far: 0.035, takes: 4.5 } })]), ...swell(making, { high: 0.075, long: 0.34, foot: 0.055, far: 0.4, n: 2 })]),
      upright(-0.02, swell(making, { high: 0.07, long: 0.42, foot: 0.018, far: 0.24, way: -1, n: 3 })),
      sheet(0.2, swell(making, { high: 0.075, long: 0.46, foot: 0.014, far: 0.12, n: 4 })),
      sheet(0.5, swell(making, { high: 0.085, long: 0.52, foot: 0.016, far: 0, way: -1, n: 5 })),
    ],
    ground: { colour: water(mood, 0.06), far: water(mood, 0.42), drawn: 'waves', flat: [ripples(d, water(mood, 0.4, undefined, 0.03), 26, 0.12), ...(sun && sunny(mood) ? [lit(d, blend(mood.sun, water(mood, 0.4), 0.3), sun.x)] : []), { colour: foamy(mood).top, shapes: ripples(d, '', 14, 0.05).shapes }] },
    rows: {
      back: { z: -0.35, on: () => 0.08, far: 0.35, tall: 0.2 },
      middle: { z: -0.1, on: () => 0.05, far: 0.2, tall: 0.3 },
      front: { z: 0.36, on: () => 0.03, far: 0, tall: 0.34 },
      air: { z: -0.42, on: () => 0.72, far: 0.2, tall: 0.24 },
    },
  };
};
export const sideOf = (d: Dice) => (d() < 0.5 ? -1 : 1);
const sea: Place = {
  when: 'at sea, a voyage, far from land: people stand on the deck of a ship, and whoever rows or swims is in the water',
  make: (making) => (making.peopled ? onDeck(making, sideOf(making.d)) : seaAlone(making)),
};
const deck: Place = {
  when: 'on the deck of a ship: planks, a rail, the wheel and the mast, sailors, a captain, whalers, passengers, a storm at sea',
  make: (making) => onDeck(making, sideOf(making.d)),
};
const openSea: Place = {
  when: 'out on the water itself, no ship under them: a rowing boat, a lifeboat, a raft, a castaway, a swimmer, a shipwreck',
  make: (making) => seaAlone(making),
};
const oldSea: Place = {
  when: 'the open sea with nothing on it, no ship and no land anywhere: the sea of the myths and of long ago (Ulysses, Midas, Jonah, Narnia, the first day of the world), a swimmer, a god or a monster in the waves; for a steamer or a sailing ship in the distance take "open sea"',
  make: (making) => seaAlone(making, true),
};

const forest: Place = {
  when: 'in a wood, among fir trees',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const [y1, y2] = [rolling(d, 0.05, 0.1, 1.2), rolling(d, 0.03, 0.06, 1.2)];
    /** Trees from one side to the other, with a gap in the middle where the light comes from. */
    const row = (count: number, clear: number, low: number, high: number, colour: string, far: number, n: number, y: High, others = 0.2): Card[] =>
      times(count, (k) => {
        const t = (k + between(d, 0.2, 0.8)) / count;
        const x = (k % 2 ? 1 : -1) * (clear + (0.88 - clear) * t);
        const one = { x, high: between(d, low, high) * (0.82 + 0.3 * t), colour, far: far + 0.05 * (k % 3), n: n + k, lift: 0.002 + (k % 5) * 0.0045, y: y(x) - 0.02 };
        const kind = d();
        return kind > others ? spruce(making, one) : kind > others * 0.45 ? pine(making, { ...one, high: one.high * 1.1 }) : birch(making, { ...one, colour: '#93ab55', high: one.high * 0.95 });
      }).flat();
    const caps = [0.6, 0.66, 0.735].map((x, n): Point => [side * x, [0.055, 0.085, 0.05][n]]);
    return {
      layers: [
        heaven(making, {
          more: [
            card(land(HALF * 0.98, rolling(d, 0.5, 0.74, 1.5)), mood.tone('#6d8ca0', 0.86, { high: 0.7 }), 0.036), card(treeline(d, rolling(d, 0.36, 0.52, 1.2), 'fir', 0.075), mood.tone('#4f7a78', 0.74, { high: 0.55 }), 0.044),
            card(treeline(d, rolling(d, 0.22, 0.36, 1.2), 'fir', 0.12), mood.tone('#41705f', 0.6, { high: 0.45 }), 0.053),
          ],
        }),
        upright(-0.49, [...row(12, 0.1, 0.34, 0.56, '#3a6b55', 0.46, 1, y1, 0.1), card(land(HALF, y1), earth(mood, '#7c9a5c', 0.5, { high: 0.12 }), 0.034)]),
        upright(-0.34, [...row(8, 0.24, 0.48, 0.74, '#2f6049', 0.28, 13, y2, 0.3), card(meadow(d, y2, 0.018, 130), earth(mood, '#6c8d4e', 0.3, { high: 0.08 }), 0.036), ...bush(making, beds(d, 0.2, 0.86, 3, 0.03).map(([x, y]) => [x, y, between(d, 0.045, 0.07)]), '#4b7a48', 0.28, 0.042)]),
        upright(-0.13, [...row(4, 0.56, 0.62, 0.86, '#275641', 0.12, 21, () => 0, 0.3), ...ferns(making, beds(d, 0.45, 0.8, 2, 0.01).map(([x, y]) => [x, y, 0.13]), '#5c8a48', 0.14, 0.03), card(banks(d, 0.07, 0.34, 0.03), earth(mood, '#5f8547', 0.12, { high: 0.1 }), 0.04)]),
        sheet(0.49, [
          ...spruce(making, { x: -side * 0.8, high: 0.36, colour: '#1f4c3a', far: 0, n: 25, lift: 0 }), ...corner(making, '#4a7440', { high: 0.1, clear: 0.44, lift: 0.016 }), ...ferns(making, [[-side * 0.64, 0.02, 0.17], [side * 0.86, 0.02, 0.2]], '#4f8244', 0, 0.036),
          ...stones(making, [[side * 0.76, 0.2, 0.12], [side * 0.9, 0.12, 0.08], [-side * 0.89, 0.13, 0.07]], '#8b8a88', 0, 0.044),
          ...(inSnow(mood) ? [] : [
            card(caps.map(([x, y]) => strip([[x, 0], [x + 0.004, y + 0.04]], 0.026, 0.02)), mood.bare('#f3e6cd'), 0.054, { part: 'caps' }),
            card(caps.map(([x, y]): Outline => ({ ring: line(14, (t) => [x + 0.046 * Math.cos(t * Math.PI), y + 0.03 + 0.042 * Math.sin(t * Math.PI)] as Point), holes: [[-0.022, 0.014], [0.002, 0.024], [0.024, 0.013]].map(([a, b]) => circle(x + a, y + 0.03 + b, 0.006, 8)) })), mood.bare('#b8402f'), 0.06, { part: 'caps' }),
          ]),
        ]),
      ],
      ground: {
        colour: mood.tone('#6c8f4e').top, far: mood.tone('#7c9a5c', 0.4).top, drawn: 'grass',
        flat: [patches(d, mood.tone('#86a45c').top, 9, 0.17), patches(d, mood.tone('#9cb56a').top, 5, 0.08), trail(d, side, mood.tone('#c9ae7c', 0.05).top, 0.3), strewn(d, mood.bare('#f3e9c8').top, 26, 0.0075), strewn(d, mood.tone('#4f7340').top, 34, 0.011)],
      },
      rows: {
        back: { z: -0.4, on: () => 0.05, far: 0.4, tall: 0.22 },
        middle: { z: -0.08, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.27, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.42, on: () => 0.8, far: 0.2, tall: 0.24 },
      },
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const coast: Place = {
  when: 'where the land meets the sea: a beach, cliffs, a bay, smugglers',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const rock = pick(d, ['#efe3c9', '#d99a6c', '#c9b496']);
    const own = '#3f97a8';
    // Drawn as if the land were on the right.
    const brow = (high: number, rise: number) => (t: number) => high * (1 + rise * Math.max(0, 1 - t) ** 1.4 + 0.03 * Math.sin(t * 7));
    const cliff = (edge: number, high: number, rise: number, far: number, lift: number): Card[] => {
      const face: Point[] = [[edge, 0.92], [edge + 0.03, 0.8], [edge - 0.02, 0.62], [edge - 0.01, 0.5], [edge - 0.06, 0.36], [edge - 0.05, 0.22], [edge - 0.12, 0.1], [edge - 0.13, 0]].map(([a, b]) => [a + between(d, -0.012, 0.012), b * high]);
      const down = brow(high, rise);
      const top = line(14, (t) => [HALF + (edge + 0.03 - HALF) * t, down(t)] as Point);
      const turf = line(44, (t, n) => [edge - 0.015 + (HALF - edge + 0.015) * t, down(1 - t) - (n % 2 ? 0.045 : 0.03) - 0.03 * t - 0.012 * d()] as Point);
      // Beds of stone that slope a little, and buttresses with a side in the shade.
      const beds2 = times(5, (n) => { const y = high * (0.82 - n * 0.155); return strip([[edge + 0.015 + 0.04 * (n % 2), y], [edge + 0.2, y + 0.012], [edge + 0.36 + 0.06 * n, y + 0.05]], 0.012, 0.003); });
      const folds = [0.12, 0.31, 0.5].filter((a) => edge + a < 0.86).map((a, n): Outline => { const [x, h] = [edge + a, down(1 - a / (HALF - edge)) - 0.07]; return { ring: [[x, h], [x + 0.035, h * 0.94], [x + 0.022, h * 0.7], [x + 0.06, h * 0.42], [x + 0.045, h * 0.2], [x + 0.1, 0], [x - 0.02, 0], [x + 0.012, h * 0.3], [x - 0.012, h * 0.55 + 0.01 * n]] }; });
      const flip = (o: Outline[]) => moved(o, 0, 0, 1, side);
      return [
        card(flip([{ ring: [[HALF, 0], ...top, ...face] }]), mood.tone(rock, far, { high }), lift), card(flip(folds), mood.tone(blend(rock, '#6d5a78', 0.34), far, { high }), lift + 0.004), card(flip(beds2), mood.tone(blend(rock, '#7a5a52', 0.36), far), lift + 0.008, { thick: 0.003 }),
        card(flip([{ ring: [...top, ...turf] }]), earth(mood, '#6f9150', far, { high }), lift + 0.013), card(flip([{ ring: [...top, ...turf.map(([x, y]): Point => [x, y + (down((HALF - x) / (HALF - edge)) - y) * 0.45])] }]), earth(mood, '#93ad62', far, { high }), lift + 0.018, { thick: 0.004 }),
      ];
    };
    const [near, far] = [between(d, 0.26, 0.32), between(d, -0.18, -0.06)];
    // A white cottage up there, with its lamp lit at night.
    const [cx, cy] = [0.13 * side, brow(0.38, 0.75)((HALF - 0.13) / (HALF - far - 0.03)) - 0.015];
    const cottage: Card[] = [
      card([{ ring: box(cx, cy, 0.13, 0.07) }, { ring: box(cx + 0.045, cy + 0.08, 0.02, 0.055) }], mood.bare('#fdf6e6', 0.14), 0, { part: 'cottage' }), card({ ring: [[-0.08, 0.06], [-0.055, 0.115], [0.055, 0.115], [0.08, 0.06]].map(([a, b]) => [cx + a, cy + b] as const) }, mood.tone('#4f6272', 0.16), 0.008, { part: 'cottage' }),
      pane(mood, [-0.036, 0.036].map((a) => ({ ring: box(cx + a, cy + 0.022, 0.022, 0.028) })), 0.0095, [cx, cy + 0.04], 0.2, 0.5),
    ];
    const stack = moved([{ ring: [[-0.12, 0], [-0.1, 0.16], [-0.075, 0.27], [0.02, 0.3], [0.08, 0.26], [0.13, 0.12], [0.15, 0], [0.075, 0], ...line(8, (t) => [0.02 + 0.055 * Math.cos(t * Math.PI), 0.06 + 0.09 * Math.sin(t * Math.PI)] as Point), [-0.035, 0]] }], -0.54 * side, 0.02, 1, side);
    const cap = moved([{ ring: [[-0.09, 0.21], [-0.075, 0.275], [0.02, 0.306], [0.085, 0.265], [0.095, 0.22], [0.05, 0.245], [0.02, 0.23], [-0.03, 0.25], [-0.06, 0.225]] }], -0.54 * side, 0.02, 1, side);
    const sky = heaven(making, { more: [
      card(moved([{ ring: [[0.05, 0.2], [0.1, 0.3], [0.3, 0.37], [0.6, 0.4], [0.92, 0.5], [0.92, 0.2]] }], 0, 0, 1, side), mood.tone(blend(rock, '#7f97a8', 0.5), 0.84, { high: 0.5 }), 0.036), card(moved([{ ring: [[0.24, 0.2], [0.27, 0.3], [0.52, 0.34], [0.92, 0.4], [0.92, 0.2]] }], 0, 0, 1, side), mood.tone(rock, 0.66, { high: 0.5 }), 0.041),
      ...gulls(d, mood, -side),
    ] });
    sky.cards.push(...horizon(making, 0.255, sunIn(sky), 0.046, own), card(moved([{ ring: [[0, 0], [0.07, 0], [0.055, -0.018], [0.012, -0.018]] }, { ring: [[0.03, 0.008], [0.03, 0.09], [0.004, 0.012]] }, { ring: [[0.036, 0.008], [0.036, 0.1], [0.075, 0.014]] }], -0.3 * side, 0.262, 1, side), mood.bare('#f7efdd', 0.3), 0.056, { part: 'sail', move: drift(3, 0.04, 20) }));
    const sand = '#ecd3a0';
    return {
      layers: [
        sky,
        upright(-0.5, [...cottage, ...cliff(far, 0.38, 0.75, 0.34, 0.016), card(stack, mood.tone(rock, 0.3, { high: 0.3 }), 0.004), card(cap, earth(mood, '#7d9a55', 0.3), 0.01)]),
        upright(-0.4, swell(making, { high: 0.055, long: 0.26, foot: 0.035, far: 0.5, own })),
        upright(-0.28, cliff(near, 0.22, 0.7, 0.12, 0)),
        upright(-0.24, [...swell(making, { high: 0.045, long: 0.33, foot: 0.018, far: 0.4, way: -1, own, n: 1 }), ...stones(making, [[near * side - 0.09 * side, 0.12, 0.075], [near * side - 0.2 * side, 0.08, 0.04], [near * side + 0.03 * side, 0.16, 0.05]], '#8f8478', 0.12, 0.016, '#6f7f56')]),
        sheet(0.49, [
          ...corner(making, '#a8a25c', { high: 0.09, clear: 0.46, blade: 0, grass: 0.2, tufts: 6 }).map((c, n) => (n % 2 ? { ...c, tone: earth(mood, n > 1 ? '#efd9a8' : '#d9bd86', 0, { high: 0.1 }) } : c)),
          ...bloom(making, [[side * 0.72, 0.03], [side * 0.66, 0.02], [side * 0.8, 0.04], [-side * 0.8, 0.04], [-side * 0.86, 0.05]], [0.05, 0.1], 0.02, 'daisy', '#d98aa0', '#8a9a5c', 0, 0.026),
          card(soft(([[0.38, 0], [0.42, 0.028], [0.56, 0.04], [0.7, 0.03], [0.74, 0.012], [0.7, 0]] as Point[]).map(([x, y]) => [-side * x, y]), 4), mood.bare('#9d8468'), 0.03, { part: 'log' }), card([strip([[-side * 0.44, 0.024], [-side * 0.68, 0.022]], 0.005, 0.003), strip([[-side * 0.5, 0.03], [-side * 0.47, 0.065], [-side * 0.44, 0.075]], 0.014, 0.006)], mood.bare('#c4ac8c'), 0.034, { part: 'log', thick: 0.003 }),
          card([{ ring: star(side * 0.5, 0.026, 0.028, 5, 0.45) }], mood.bare('#d8694c'), 0.034, { part: 'star' }),
        ]),
      ],
      ground: { colour: mood.tone(sand).top, far: mood.tone(sand, 0.1).top, drawn: 'sand', flat: [patches(d, mood.tone('#f4e2b8').top, 6, 0.2, 0.2), ...tide(d, mood, -0.12, mood.tone(sand).top, own, side * 0.06), strewn(d, mood.bare('#fbf3e4').top, 16, 0.009, 0, 0.16), strewn(d, mood.bare('#c98a6a').top, 9, 0.008, 0, 0.16)] },
      rows: room({ back: { z: -0.33, on: (x) => (x * side > near ? 0.2 : 0.03), far: 0.25, taken: [beside(side, -1, near - 0.04)] }, middle: { z: -0.12, on: () => 0.01, far: 0.1 } }),
    };
  },
};

const river: Place = {
  when: 'on or beside a river or a lake, a ferry, fishing, a bridge in the country',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const own = '#4b93a2';
    // A bank from one side of the page to where the water begins.
    const bank = (way: number, to: number, high: number, blade = 0): Outline => ({ ring: moved([{ ring: [[HALF, 0], ...line(blade ? 60 : 18, (t, n) => [HALF + (to - HALF) * t, high * (1 - t ** 3) * (1 + 0.12 * Math.sin(t * 9 + high * 40)) + 0.004 + (blade && n % 2 ? blade * between(d, 0.4, 1) * (1 - t * 0.6) : 0)] as Point), [to, 0]] }], 0, 0, 1, way)[0].ring });
    const poplar = (x: number, high: number, y = 0) => soft([[x - 0.012, y], [x - high * 0.13, y + high * 0.3], [x - high * 0.1, y + high * 0.7], [x, y + high], [x + high * 0.1, y + high * 0.68], [x + high * 0.13, y + high * 0.28], [x + 0.012, y]], 4);
    const [bx, wide, high] = [0.08 * side, 1.02, 0.24];
    const deck = (t: number) => high * (0.72 + 0.28 * Math.sin(Math.PI * t));
    const ways = [[-0.29, 0.17, 0.6], [0, 0.22, 0.78], [0.29, 0.17, 0.6]] as const;
    const bridge: Outline = { ring: [[bx - wide / 2, 0], ...line(20, (t) => [bx + (t - 0.5) * wide, deck(t)] as Point), [bx + wide / 2, 0]], holes: ways.map(([a, w, h]) => arch(bx + a * wide, 0.002, w * wide, h * high)) };
    const vaults = ways.flatMap(([a, w, h]) => times(9, (n): Outline => { const at = (r: number, g: number): Point => { const half = (w * wide) / 2; return [bx + a * wide + (half + r) * Math.cos(g), h * high - half + (half + r) * Math.sin(g)]; }; const [g, e] = [(Math.PI * (n + 0.08)) / 9, (Math.PI * (n + 0.92)) / 9]; return { ring: [at(0.002, g), at(0.024, g), at(0.024, e), at(0.002, e)] }; }));
    const willow = -side * between(d, 0.66, 0.72);
    const strands = (count: number, long: number) => times(count, (n) => { const t = n / (count - 1) - 0.5; const [x, top] = [willow + t * 0.46, 0.62 + 0.13 * Math.cos(t * 3)]; const low = top - long * (0.7 + 0.5 * Math.abs(Math.sin(n * 2.3))); return { ring: strip([[x * 0.6 + willow * 0.4, top], [x, top - 0.07], [x + t * 0.06, (top + low) / 2], [x + t * 0.02, low]], 0.03, 0.008, 3).ring.map(([a, b]) => [Math.max(-0.99, Math.min(0.99, a)), b] as const) }; });
    const sky = heaven(making, { more: [card(hills(d, HALF * 0.98, 0.42, 0.6, 1.3), mood.tone('#7d9cb0', 0.86, { high: 0.6 }), 0.036), card(treeline(d, rolling(d, 0.28, 0.4), 'leaf', 0.06), mood.tone('#6c9484', 0.74, { high: 0.5 }), 0.045), card(treeline(d, rolling(d, 0.18, 0.26), 'mixed', 0.09), mood.tone('#5d8a6c', 0.6, { high: 0.4 }), 0.053)] });
    const sun = sunIn(sky);
    const reeds = beds(d, 0.6, 0.9, 5, 0.02);
    const grass = '#6a9a4c';
    const shore = (off: number) => line(40, (t) => { const x = -1 + 2 * t; return [x, 0.15 + off + 0.03 * Math.sin(x * 5 + side) - 0.05 * x * x] as Point; });
    const under = (colour: string, off: number): Flat => ({ colour, shapes: [{ ring: [[-1, -0.4], ...shore(off), [1, -0.4]] }] });
    return {
      layers: [
        sky,
        upright(-0.49, [
          card([...times(6, (n) => poplar(side * (0.38 + n * 0.09), between(d, 0.34, 0.5), 0.07)), ...times(3, (n) => poplar(-side * (0.6 + n * 0.12), between(d, 0.28, 0.4), 0.07))], mood.tone('#557d5c', 0.48, { high: 0.5 }), 0), card(times(6, (n) => poplar(side * (0.372 + n * 0.09), between(d, 0.24, 0.36), 0.1)).map((o) => ({ ring: o.ring.map(([x, y]) => [x * 0.995, y] as const) })), mood.tone('#84a568', 0.46, { high: 0.5 }), 0.004, { thick: 0.003 }),
          card([bank(1, 0.04, 0.13), bank(-1, 0.05, 0.11)], earth(mood, '#8dab68', 0.46, { high: 0.15 }), 0.012), ...bush(making, [[-0.5, 0.05, 0.06], [-0.4, 0.04, 0.045], [0.3, 0.04, 0.05], [0.84, 0.06, 0.07]], '#5f8a50', 0.42, 0.018),
        ]),
        upright(-0.33, [
          card(bridge, mood.tone('#c2a78c', 0.22, { high: 0.3 }), 0, { part: 'bridge' }), card(vaults, mood.tone('#e0cba8', 0.2, { high: 0.3 }), 0.006, { part: 'bridge', thick: 0.004 }), card(strip(line(12, (t) => [bx + (t - 0.5) * 1.04, high * (0.76 + 0.28 * Math.sin(Math.PI * t))] as Point), 0.03, 0.03, 1), mood.tone('#8f6f5c', 0.2), 0.008, { part: 'bridge' }),
          card(times(16, (n): Outline => { const t = 0.06 + ((n * 0.618) % 1) * 0.88; return { ring: box(bx + (t - 0.5) * wide, deck(t) * between(d, 0.8, 0.86), 0.04, 0.012) }; }), mood.tone('#a68a72', 0.22), 0.0035, { part: 'bridge', thick: 0.003 }),
          card([bank(side, 0.44, 0.15, 0.02), bank(-side, 0.36, 0.12, 0.02)], earth(mood, '#6f9450', 0.26, { high: 0.18 }), 0.02), ...bush(making, [[side * 0.6, 0.07, 0.07], [side * 0.72, 0.08, 0.055], [-side * 0.5, 0.04, 0.05]], '#4f7f48', 0.24, 0.026),
        ]),
        upright(0.0, [
          card([strip([[willow - 0.03, 0], [willow + 0.02 * side, 0.3], [willow - 0.02 * side, 0.66]], 0.1, 0.04), strip([[willow, 0.38], [willow + 0.12, 0.64]], 0.04), strip([[willow, 0.38], [willow - 0.12, 0.64]], 0.04)], mood.tone('#66503e', 0.1), 0, { part: 'willow' }),
          ...(inSnow(mood) ? [card(strands(15, 0.3), mood.bare('#8a7a58', 0.08), 0.01, { part: 'willow', move: sway(willow, 0, 0.02, 0.62) }), card([crown(d, willow, 0.75, 0.16, 0.06, 9)], snowy(mood, 0.05, { high: 0.02 }), 0.016, { part: 'willow', move: sway(willow, 0) })] : [
            card([...strands(17, 0.46), crown(d, willow, 0.74, 0.19, 0.13, 10)], mood.tone('#4c7a49', 0.1, { high: 0.8 }), 0.01, { part: 'willow', move: sway(willow, 0, 0.012, 0.62) }),
            card([...strands(13, 0.36), crown(d, willow - 0.05, 0.75, 0.1, 0.09, 8), crown(d, willow + 0.08, 0.72, 0.08, 0.07, 7)], mood.tone('#6f9c50', 0.07, { high: 0.8 }), 0.018, { part: 'willow', move: sway(willow, 1, 0.018, 0.62) }),
            card(strands(9, 0.25), mood.tone('#a3c067', 0.05, { high: 0.8 }), 0.026, { part: 'willow', thick: 0.004, move: sway(willow, 2, 0.024, 0.62) }),
            card(times(16, (n) => leaf(willow + 0.13 * Math.cos(n * 2.4) * (n / 16) ** 0.5, 0.76 + 0.075 * Math.sin(n * 2.4) * (n / 16) ** 0.5, 0.05, 0.02, -1.57 + 0.5 * Math.sin(n * 3))), mood.tone('#b9cf7c', 0.05, { high: 0.8 }), 0.031, { part: 'willow', thick: 0.003 }),
          ]),
          card([bank(-side, 0.42, 0.075, 0.03), bank(side, 0.7, 0.06, 0.03)], earth(mood, '#5d8745', 0.08, { high: 0.12 }), 0.034),
        ]),
        sheet(0.49, [
          card(reeds.flatMap(([x, y]) => blades(d, x, y, between(d, 0.2, 0.32) * (0.6 + Math.abs(x) * 0.5), 0.07, 5, 0.012)), mood.tone('#3c6b4a', 0, { high: 0.3 }), 0, { move: sway(0, 2, 0.006) }), ...corner(making, '#4f7f44', { high: 0.09, clear: 0.42, lift: 0.004, tufts: 4 }),
          card(reeds.filter((_, n) => n % 5 < 3).flatMap(([x], n) => { const h = 0.22 + 0.04 * (n % 3); return [strip([[x, 0.03], [x + 0.008, h]], 0.006, 0.005), { ring: circle(x + 0.009, h + 0.022, 0.011, 14, 2.6) }, strip([[x + 0.009, h + 0.04], [x + 0.01, h + 0.075]], 0.004, 0.002)]; }), mood.bare('#7a4a30'), 0.03, { move: sway(0, 2, 0.006) }),
          ...bloom(making, beds(d, 0.48, 0.8, 4), [0.06, 0.11], 0.021, 'daisy', '#f4e9c4', '#5f8a45', 0, 0.034),
        ]),
      ],
      ground: {
        colour: mood.tone(grass).top, far: mood.tone('#7da653', 0.3).top, drawn: 'grass',
        flat: [
          patches(d, mood.tone('#86ad58').top, 6, 0.15, 0.3), under(mood.tone('#a08a5c').top, 0.028), under(water(mood, 0.5, own, 0.05), 0.012), under(water(mood, 0.3, own), 0), under(water(mood, 0.42, own), -0.17), under(water(mood, 0.6, own), -0.33),
          { colour: water(mood, 0.14, own), shapes: times(14, (n) => ({ ring: line(12, (t) => { const g = t * Math.PI * 2; return [willow + (n - 7) * 0.034 + 0.028 * Math.cos(g), 0.02 + 0.012 * (n % 3) + 0.045 * Math.sin(g)] as Point; }).slice(0, -1) })) },
          ripples(d, water(mood, 0.66, own, 0.05), 20, 0.1, -0.34, 0.08), ...(sun && sunny(mood) ? [{ ...lit(d, blend(mood.sun, water(mood, 0.5, own), 0.3), sun.x, -0.38, 0.12) }] : []),
          // Water lilies, near the bank.
          { colour: mood.tone('#5f9250').top, shapes: times(9, (n) => { const [x, z, r] = [side * (0.16 + (n % 5) * 0.075), 0.03 + 0.055 * (n % 2) + 0.01 * (n % 3), between(d, 0.022, 0.032)]; return { ring: [[x, z] as Point, ...line(14, (t) => [x + r * Math.cos(0.5 + t * 5.6), z + r * 0.8 * Math.sin(0.5 + t * 5.6)] as Point)] }; }) },
          { colour: mood.bare('#fbe9e4').top, shapes: times(4, (n) => ({ ring: star(side * (0.18 + n * 0.09), 0.04 + 0.04 * (n % 2), 0.02, 7, 0.5) })) },
          strewn(d, mood.bare('#f6e6b4').top, 18, 0.0075, 0, 0.24),
        ],
      },
      // Boats lie in the water behind the near bank; whoever walks stands on it.
      rows: room({ back: { z: -0.4, on: (x) => 0.08 * Math.abs(x), far: 0.4 }, middle: { z: 0.05, on: () => 0.005, far: 0.08 }, front: { z: 0.32 } }),
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const wood: Place = {
  when: 'under broad old trees: an oak wood, a park, an enchanted wood, Robin Hood',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const autumn = d() < 0.3 && mood.weather !== 'snow';
    const [a, b, c, moss] = autumn ? ['#d19a45', '#c4702f', '#a34a2a', '#a08a4a'] : ['#8fae55', '#668f48', '#457544', '#7f9a55'];
    const y1 = rolling(d, 0.05, 0.1);
    const caps = times(5, (n) => { const x = side * (n < 3 ? 0.62 + n * 0.075 : -0.74 - (n - 3) * 0.08); return { x, y: 0.045, s: between(d, 0.03, 0.05) }; });
    const far = times(8, (n) => { const x = (n % 2 ? 1 : -1) * (0.17 + Math.floor(n / 2) * 0.22 + between(d, -0.03, 0.03)); return oak(making, { x, high: between(d, 0.5, 0.64), wide: 0.34, colour: n % 3 ? a : b, far: 0.44 + 0.06 * (n % 2), n: n + 1, lift: (n % 3) * 0.006, y: y1(x) - 0.02, bark: '#6d5a4a' }); }).flat();
    const mid = [-1, 1].flatMap((way, n) => [
      ...oak(making, { x: way * between(d, 0.46, 0.52), high: between(d, 0.7, 0.8), wide: 0.46, colour: n ? b : a, far: 0.25, n: 10 + n, lift: n * 0.003 }), ...birch(making, { x: way * between(d, 0.24, 0.3), high: between(d, 0.52, 0.62), colour: autumn ? '#dcae4c' : '#a3b85c', far: 0.28, n: 12 + n, lift: 0.03 + n * 0.003 }),
    ]);
    return {
      layers: [
        heaven(making, { more: [card(treeline(d, rolling(d, 0.5, 0.62), 'leaf', 0.13), mood.tone(a, 0.84, { high: 0.7 }), 0.038), card(treeline(d, rolling(d, 0.34, 0.46), 'leaf', 0.17), mood.tone(b, 0.68, { high: 0.6 }), 0.05)] }),
        upright(-0.5, [...far, card(meadow(d, y1, 0.014, 130), earth(mood, blend(moss, '#a9b86a', 0.3), 0.46, { high: 0.14 }), 0.044)]),
        upright(-0.32, [...mid, card(meadow(d, rolling(d, 0.03, 0.06), 0.02, 130), earth(mood, moss, 0.28, { high: 0.1 }), 0.05), ...bush(making, beds(d, 0.3, 0.88, 3, 0.02).map(([x, y]) => [x, y, between(d, 0.045, 0.075)]), autumn ? '#8f7a3c' : '#4f7f48', 0.24, 0.056)]),
        upright(-0.1, [...[-1, 1].flatMap((way, n) => oak(making, { x: way * between(d, 0.74, 0.79), high: between(d, 0.94, 1.02), wide: 0.52, colour: n ? c : blend(c, b, 0.4), far: 0.08, n: 14 + n, lift: n * 0.003 })), ...ferns(making, [[-0.55, 0.01, 0.15], [0.56, 0.01, 0.14], [-0.9, 0.02, 0.18]], autumn ? '#a5813c' : '#5c8a48', 0.1, 0.034), card(banks(d, 0.08, 0.36, 0.03), earth(mood, blend(moss, '#4a7440', 0.4), 0.1, { high: 0.1 }), 0.044)]),
        sheet(0.49, [
          ...corner(making, autumn ? '#7f7038' : '#4a7440', { high: 0.09, clear: 0.42 }), ...ferns(making, [[-side * 0.7, 0.02, 0.2], [side * 0.87, 0.02, 0.19], [-side * 0.88, 0.03, 0.15]], autumn ? '#a8763a' : '#4f8244', 0, 0.022), ...stones(making, [[-side * 0.58, 0.13, 0.065], [side * 0.5, 0.09, 0.04]], '#96938c', 0, 0.034),
          ...bloom(making, beds(d, 0.46, 0.8, 4), [0.1, 0.16], 0.02, 'bell', autumn ? '#c98a5a' : '#6f78b8', '#547f45', 0, 0.036),
          ...(inSnow(mood) ? [] : [
            card(caps.map(({ x, y, s }) => strip([[x, 0], [x + 0.003, y + s]], s * 0.5, s * 0.4)), mood.bare('#f3e6cd'), 0.05, { part: 'caps' }),
            card(caps.map(({ x, y, s }) => ({ ring: [...line(12, (t) => [x + s * Math.cos(t * Math.PI), y + s * 0.8 + s * 0.85 * Math.sin(t * Math.PI)] as Point)], holes: [[-0.4, 1.2], [0.05, 1.4], [0.45, 1.15]].map(([p, q]) => circle(x + p * s, y + q * s, s * 0.13, 8)) })), mood.bare('#b8402f'), 0.056, { part: 'caps' }),
          ]),
        ]),
      ],
      ground: {
        colour: mood.tone(autumn ? '#9c8a4e' : '#6f9350').top, far: mood.tone(moss, 0.4).top, drawn: 'grass',
        flat: [patches(d, mood.tone(autumn ? '#b8a05a' : '#8cae5c').top, 9, 0.17), patches(d, mood.tone(autumn ? '#ccb468' : '#abc070').top, 6, 0.07), trail(d, side, mood.tone('#c9ae7c', 0.05).top, 0.26), ...(autumn ? ['#c4702f', '#a34a2a', '#dcae4c'].map((q) => strewn(d, mood.bare(q).top, 26, 0.014)) : [strewn(d, mood.bare('#f3e9c8').top, 24, 0.0075), strewn(d, mood.tone('#557a42').top, 26, 0.011)])],
      },
      rows: room({ back: { z: -0.4, on: () => 0.05 } }),
      falls: autumn ? mood.falls ?? 'leaves' : byNight(mood, 'fireflies'),
    };
  },
};

const jungle: Place = {
  when: 'a jungle or rain forest, tropical, lianas and wild beasts',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const fall = side * between(d, 0.16, 0.24);
    const hot = pick(d, ['#d9534a', '#e07b3a', '#c94f7c']);
    const liana = (x: number, top: number, low: number, n: number): Card => card([strip([[x, top], [x + 0.02, (top + low) / 2], [x - 0.01, low]], 0.013, 0.008), ...times(5, (k) => leaf(x + 0.01, low + ((top - low) * (k + 0.3)) / 5, 0.07, 0.036, k % 2 ? -0.7 : -2.4))], mood.tone('#4c8a4f', 0.16), 0.036 + n * 0.006, { move: sway(x, n, 0.035, top) });
    // Big leaves out of one foot, those behind darker.
    const clump = (x: number, size: number, angles: number[], colour: string, far: number, lift: number, veins: number, n: number): Card => card(angles.map((g) => (g * Math.PI) / 180).map((g) => leaf(x, 0.01, size * between(d, 0.9, 1.1) * (1 - 0.42 * Math.max(0, Math.cos(g) * Math.sign(x))), size * 0.36, g, veins)), mood.tone(colour, far, { high: size }), lift, { part: `clump${n}`, move: sway(x, n, 0.014) });
    const blooms = [[-0.83, 0.15], [-0.7, 0.08], [0.7, 0.14], [0.82, 0.08]].map(([x, y]): Point => [x + d() * 0.03, y + d() * 0.03]);
    const cliff = moved([{ ring: [[-0.95, 0], [-0.93, 0.62], [-0.7, 0.72], [-0.3, 0.7], [-0.1, 0.66], [0.1, 0.67], [0.3, 0.73], [0.62, 0.68], [0.6, 0]] }], fall, 0, 1)[0].ring.map(([x, y]) => [Math.max(-0.9, Math.min(0.9, x)), y] as const);
    const moss = '#4d8a54';
    return {
      layers: [
        heaven(making, {
          clouds: 1, more: [
            card(treeline(d, rolling(d, 0.66, 0.84, 1.2), 'leaf', 0.09), mood.tone('#5b9a8c', 0.82, { high: 0.9 }), 0.034), card({ ring: cliff }, mood.tone('#4a8570', 0.62, { high: 0.7 }), 0.041),
            card(treeline(d, (x) => 0.38 + 0.26 * Math.min(1, Math.abs(x - fall) * 1.7) ** 1.5, 'leaf', 0.12), mood.tone('#4c8f68', 0.5, { high: 0.7 }), 0.047),
            card(strip([[fall, 0.68], [fall + 0.012, 0.5], [fall - 0.004, 0.1]], 0.12, 0.19), mood.tone('#f3f7ec', 0.12, { high: 0.02, glow: 0.12 }), 0.054, { thick: 0.003 }),
            card([strip([[fall - 0.034, 0.64], [fall - 0.044, 0.2]], 0.01, 0.015), strip([[fall + 0.004, 0.52], [fall + 0.002, 0.2]], 0.008, 0.013), strip([[fall + 0.038, 0.6], [fall + 0.05, 0.16]], 0.009, 0.014)], mood.tone('#a9d3cf', 0.2), 0.058, { thick: 0.003, move: { how: 'bob', far: 0.02, takes: 2.6 } }),
            // Where it lands there is spray.
            card([crown(d, fall - 0.06, 0.22, 0.08, 0.035, 7), crown(d, fall + 0.07, 0.21, 0.09, 0.04, 7), crown(d, fall, 0.2, 0.1, 0.045, 8)], foamy(mood, 0.3), 0.062, { thick: 0.003, move: { how: 'bob', far: 0.008, takes: 3 } }),
          ],
        }),
        upright(-0.49, [...palm(d, mood, -0.62, 0.86, 0.06, 0.44, 1, 0, '#4a8a62'), ...palm(d, mood, 0.66, 0.8, -0.08, 0.44, 2, 0.002, '#4a8a62'), ...palm(d, mood, -side * 0.3, 0.6, 0.05 * side, 0.5, 3, 0.004, '#5a9a68'), ...bush(making, times(7, (n) => [(n - 3) * 0.27, 0.05 + 0.04 * Math.abs(n - 3) + d() * 0.03, 0.14]), '#4c9060', 0.36, 0.026), card(land(HALF, () => 0.05), mood.tone(moss, 0.36, { high: 0.1 }), 0.04)]),
        upright(-0.28, [
          ...[-1, 1].flatMap((way, n) => {
            const x = way * 0.73;
            const at = (points: Point[]): Point[] => points.map(([p, q]) => [x + p * way, q]);
            const more = { part: `giant${n}` };
            return [
              card([{ ring: soft(at([[0.15, 0], [0.07, 0.12], [0.055, 0.4], [0.08, 0.72], [-0.05, 0.72], [-0.045, 0.4], [-0.07, 0.14], [-0.2, 0.0]]), 4).ring }, strip(at([[-0.02, 0.44], [-0.14, 0.58], [-0.3, 0.68]]), 0.045, 0.02), strip(at([[-0.05, 0.12], [-0.1, 0.05], [-0.26, 0]]), 0.04, 0.012)], mood.tone('#5f4d3c', 0.2, { high: 0.6 }), n * 0.003, more),
              card([strip(at([[-0.03, 0.02], [-0.02, 0.2], [-0.025, 0.55]]), 0.02, 0.01), strip(at([[0.03, 0.05], [0.02, 0.3], [0.03, 0.6]]), 0.012, 0.006)], mood.tone('#927552', 0.2), 0.0055 + n * 0.003, { ...more, thick: 0.003 }),
              card([crown(d, x - way * 0.02, 0.8, 0.19, 0.1, 10), crown(d, x - way * 0.24, 0.72, 0.16, 0.075, 9), crown(d, x + way * 0.02, 0.62, 0.13, 0.065, 8)], mood.tone('#2f6a4a', 0.18, { high: 0.9 }), 0.012 + n * 0.003, more),
              card([...[0.1, 0.02, -0.06, -0.14, -0.22, -0.3].map((p, k) => leaf(x + p * way, 0.73 - (k > 2 ? 0.06 : 0.0) - 0.02 * (k % 2), 0.13, 0.05, -1.57 + way * (0.35 - k * 0.12))), crown(d, x - way * 0.08, 0.84, 0.11, 0.05, 8), crown(d, x - way * 0.27, 0.745, 0.08, 0.035, 7)], mood.tone('#5a9a50', 0.16, { high: 0.9 }), 0.02 + n * 0.003, more),
              card([crown(d, x - way * 0.03, 0.865, 0.07, 0.028, 7), ...times(7, (k) => leaf(x + way * (0.08 - k * 0.055), 0.8 - 0.05 * (k % 3), 0.055, 0.024, k % 2 ? 0.4 : 2.6))], mood.tone('#9cc063', 0.14, { high: 0.9 }), 0.027 + n * 0.003, { ...more, thick: 0.004 }),
            ];
          }),
          liana(-0.42, 0.68, 0.34, 0), liana(-0.6, 0.66, 0.24, 1), liana(0.46, 0.68, 0.28, 2), liana(0.63, 0.64, 0.4, 3),
          card(meadow(d, rolling(d, 0.025, 0.05), 0.035, 80), mood.tone('#4a8a54', 0.24, { high: 0.1 }), 0.06), ...ferns(making, [[-0.36, 0.02, 0.15], [0.34, 0.02, 0.14], [-0.52, 0.02, 0.17], [0.56, 0.02, 0.16]], '#4f9a56', 0.22, 0.066),
        ]),
        upright(0.06, [...(mood.falls || mood.dark > 0.9 ? [] : [flutter(mood, side * 0.3, 0.42, 0.07, '#4a8fc0', 0, 0.05), flutter(mood, -side * 0.34, 0.5, 0.055, '#e0b03f', 1, 0.055)]), clump(-0.72, 0.42, [150, 120, 92, 64, 38], '#2d6a4a', 0.07, 0, 4, 1), clump(0.72, 0.4, [142, 114, 86, 60, 30], '#2d6a4a', 0.07, 0.002, 4, 2), clump(-0.68, 0.27, [140, 105, 70, 40], '#5b9a4e', 0.03, 0.012, 3, 3), clump(0.7, 0.27, [140, 108, 74, 42], '#5b9a4e', 0.03, 0.014, 3, 4), clump(-0.76, 0.15, [130, 95, 58], '#9cba58', 0.02, 0.022, 0, 7), clump(0.78, 0.15, [124, 88, 50], '#9cba58', 0.02, 0.024, 0, 8), card(banks(d, 0.06, 0.5, 0.03), mood.tone('#3f7a48', 0.06, { high: 0.1 }), 0.032)]),
        sheet(0.49, [
          clump(-0.79, 0.24, [146, 112, 78, 46, 20], '#1d5542', 0, 0, 4, 5), clump(0.79, 0.24, [160, 134, 102, 68, 34], '#1d5542', 0, 0.001, 4, 6), ...ferns(making, [[-0.62, 0.02, 0.15], [0.62, 0.02, 0.16]], '#3f8050', 0, 0.01),
          card(blooms.flatMap(([x, y]) => [strip([[x, 0.02], [x, y]], 0.01, 0.008), ...[2.5, 2, 1.57, 1.14, 0.64].map((g) => leaf(x, y, 0.075, 0.032, g))]), { ...mood.tone(hot), glow: mood.dark > 0.9 ? 0.45 : 0 }, 0.024, { part: 'blooms', move: sway(0, 3, 0.005) }), card(blooms.flatMap(([x, y]) => [2.2, 1.57, 0.94].map((g) => leaf(x, y, 0.05, 0.018, g))), { ...mood.tone(blend(hot, '#ffe0b0', 0.55)), glow: mood.dark > 0.9 ? 0.4 : 0 }, 0.029, { part: 'blooms', thick: 0.003, move: sway(0, 3, 0.005) }),
          card(banks(d, 0.09, 0.46, 0.03), mood.tone('#25604a', 0, { high: 0.14 }), 0.034), card(banks(d, 0.045, 0.4, 0.024), mood.tone('#3f8050', 0, { high: 0.1 }), 0.04),
        ]),
      ],
      ground: {
        colour: mood.tone('#558a4c').top, far: mood.tone(moss, 0.36).top, drawn: 'grass',
        // The water of the fall runs through it to the front.
        flat: [patches(d, mood.tone('#6fa256').top, 9, 0.16), patches(d, mood.tone('#8cb85e').top, 5, 0.07), trail(d, -side, mood.tone('#3f7048').top, 0.36, fall), trail(d, -side, water(mood, 0.4, '#4a9a94'), 0.3, fall), strewn(d, mood.bare(hot).top, 14, 0.011), strewn(d, mood.tone('#356a42').top, 28, 0.013)],
      },
      rows: room({ back: { on: () => 0.05 }, middle: { taken: [[-0.95, -0.72], [0.72, 0.95]] }, air: { on: () => 0.7 } }),
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const mountains: Place = {
  when: 'high mountains, a climb, a pass, the Alps, dragons and dwarfs',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const top = between(d, 0.92, 1.02);
    const low = rolling(d, 0.05, 0.11);
    const hut = -side * between(d, 0.4, 0.5);
    const foot = low(hut) - 0.015;
    const stand = (spots: [number, number][], colour: string, far: number, n: number, y: High, lift = 0): Card[] => spots.flatMap(([x, h], k) => spruce(making, { x: side * x, high: h * between(d, 0.9, 1.1), colour, far, n: n + k, y: y(side * x) - 0.015, lift: lift + k * 0.004 }));
    return {
      layers: [
        heaven(making, { more: [card(land(HALF * 0.98, (x) => 0.5 + 0.13 * Math.abs(Math.sin(x * 5 + side)) + 0.05 * Math.abs(Math.sin(x * 13))), mood.tone('#8fa6bd', 0.9, { high: 0.7 }), 0.032), ...mountain(d, mood, -side * 0.5, 0.78, 0.5, '#7189a6', 0.7, 0.036), ...mountain(d, mood, side * 0.62, 0.7, 0.42, '#7189a6', 0.74, 0.05), card(gull(-side * 0.38, 0.95, 0.075), mood.tone('#4a3a3c', 0.1), 0.07, { part: 'eagle', move: drift(1, 0.06, 13) })] }),
        upright(-0.5, [...mountain(d, mood, side * 0.14, top, 0.62, '#5c7391', 0.36, 0), ...mountain(d, mood, -side * 0.6, 0.6, 0.36, '#54708a', 0.34, 0.018), ...mountain(d, mood, side * 0.7, 0.52, 0.3, '#54708a', 0.32, 0.034), card(treeline(d, rolling(d, 0.13, 0.24, 1.3), 'fir', 0.09), earth(mood, '#557f74', 0.36, { high: 0.3 }), 0.05)]),
        upright(-0.36, [card(treeline(d, rolling(d, 0.08, 0.16, 1.4), 'fir', 0.13), mood.tone('#3c6a5a', 0.26, { high: 0.26 }), 0), card(land(HALF, low), earth(mood, '#83a05e', 0.22, { high: 0.14 }), 0.012),
          ...(mood.weather === 'storm' ? [] : [smoke(mood, hut + 0.045, foot + 0.17, 0.2, 0.014)]),
          card([{ ring: box(hut, foot, 0.19, 0.1) }, { ring: box(hut + 0.045, foot + 0.1, 0.022, 0.08) }], mood.bare('#8a5a3c', 0.1), 0.02, { part: 'hut' }), card(times(3, (n) => ({ ring: box(hut, foot + 0.022 + n * 0.026, 0.19, 0.005) })), mood.bare('#6a4430', 0.1), 0.0235, { part: 'hut', thick: 0.002 }),
          card({ ring: [[hut - 0.08, foot + 0.1], [hut + 0.08, foot + 0.1], [hut, foot + 0.15]] }, mood.bare('#a9764e', 0.1), 0.024, { part: 'hut' }), card({ ring: [[-0.135, 0.075], [0, 0.175], [0.135, 0.075], [0.115, 0.06], [0, 0.14], [-0.115, 0.06]].map(([a, b]) => [hut + a, foot + b] as const) }, mood.tone('#4d3a3a', 0.08), 0.028, { part: 'hut' }), pane(mood, [-0.05, 0.05].map((x) => ({ ring: box(hut + x, foot + 0.04, 0.034, 0.036) })), 0.03, [hut, foot + 0.06], 0.1, 0.5),
          ...stand([[-0.72, 0.24], [-0.64, 0.19], [0.36, 0.22], [0.46, 0.28], [0.56, 0.24]], '#35604e', 0.2, 1, low, 0.03)]),
        upright(-0.08, [...stand([[0.62, 0.5], [0.86, 0.52], [0.75, 0.7], [-0.86, 0.5]], '#27543f', 0.06, 7, () => 0.03), card(banks(d, 0.1, 0.4, 0.022), earth(mood, '#6d9150', 0.08, { high: 0.14 }), 0.026), ...stones(making, [[-side * 0.62, 0.17, 0.12], [-side * 0.74, 0.12, 0.07], [side * 0.48, 0.1, 0.05]], '#9298a2', 0.06, 0.034)]),
        sheet(0.49, [
          ...corner(making, '#55803f', { high: 0.08, clear: 0.42, grass: 0.12, tufts: 6 }), ...stones(making, [[-side * 0.8, 0.26, 0.17], [-side * 0.63, 0.15, 0.08], [side * 0.86, 0.18, 0.1]], '#9a9da4', 0, 0.022),
          ...bloom(making, beds(d, 0.44, 0.72, 4), [0.05, 0.09], 0.03, 'daisy', '#fbf3e2', '#5f8a45', 0, 0.034), ...bloom(making, beds(d, 0.5, 0.88, 4), [0.045, 0.08], 0.02, 'tulip', '#4f62a8', '#5f8a45', 0, 0.046),
        ]),
      ],
      ground: {
        colour: mood.tone('#7a9c55').top, far: mood.tone('#83a05e', 0.3).top, drawn: 'grass',
        flat: [patches(d, mood.tone('#93b166').top, 9, 0.18), patches(d, mood.tone('#a9c274').top, 5, 0.08), trail(d, -side, mood.tone('#d3bd94', 0.05).top, 0.22, hut * 0.5), strewn(d, mood.bare('#fbf3e2').top, 26, 0.008), strewn(d, mood.bare('#d3a8c0').top, 16, 0.0075), strewn(d, mood.bare('#a5a6a8').top, 9, 0.013)],
      },
      rows: room({ back: { z: -0.4, on: () => 0.09, far: 0.3, taken: [[hut - 0.14, hut + 0.14]] }, middle: { taken: [beside(side, 0.58, 0.95)] } }),
    };
  },
};

const desert: Place = {
  when: 'a sandy desert, dunes, a caravan, an oasis, the Arabian Nights',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const sand = pick(d, ['#e9b872', '#e3a05e', '#ecc58c']);
    const [light, shade] = [blend(sand, '#fff0cc', 0.4), blend(sand, '#a8623c', 0.3)];
    const oasis = -side * between(d, 0.6, 0.68);
    const walk = side * between(d, 0.03, 0.1);
    // Lines that the wind has drawn on a slope.
    const combed = (x: number, y: number, long: number, count: number, gap: number): Outline[] => times(count, (n) => strip(line(6, (t) => [x + (t - 0.5) * long * (1 - n * 0.09), y - n * gap + 0.012 * Math.sin(t * 7 + n * 0.8)] as Point), 0.004, 0.002, 2));
    const pool = { x: oasis * 0.86, z: 0.05 };
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 0 : 3, more: [
          card(land(HALF * 0.98, (x) => 0.4 + 0.09 * Math.sin(x * 3.2 + side) + 0.03 * Math.sin(x * 7.7)), mood.tone(blend(sand, '#b98a8e', 0.4), 0.86, { high: 0.5 }), 0.034),
          ...dune(mood, side * 0.34, 0.4, 0.8, -side, sand, 0.72, 0.042), ...dune(mood, -side * 0.6, 0.35, 0.6, side, sand, 0.62, 0.052),
        ] }),
        upright(-0.5, [...dune(mood, -side * 0.34, 0.5, 0.75, side, blend(sand, light, 0.6), 0.38, 0), ...dune(mood, side * 0.5, 0.34, 0.7, side, blend(sand, light, 0.4), 0.3, 0.012), card(combed(-side * 0.6, 0.2, 0.26, 4, 0.03), mood.tone(shade, 0.42), 0.006, { thick: 0.002 })]),
        upright(-0.38, [card(times(4, (n) => moved(BEASTS.camel, walk + side * n * 0.17, 0.125 + 0.012 * Math.sin(n * 2), 0.13, side)).flat(), mood.tone('#6d4436', 0.14), 0.004, { part: 'caravan', move: { how: 'drift', far: 0.03, takes: 22 } }), card(times(4, (n) => moved([soft([[-0.2, 0.76], [-0.1, 0.98], [0.02, 0.99], [0.14, 0.76], [0.1, 0.58], [-0.16, 0.6]], 3)], walk + side * n * 0.17, 0.125 + 0.012 * Math.sin(n * 2), 0.13, side)).flat(), mood.bare(pick(d, ['#a8322d', '#3d6f8e'])), 0.01, { part: 'caravan', thick: 0.004, move: { how: 'drift', far: 0.03, takes: 22 } }), card(land(HALF, (x) => 0.13 + 0.02 * Math.sin(x * 4) - 0.07 * Math.max(0, -x * side - 0.1)), mood.tone(sand, 0.26, { high: 0.2 }), 0.018), card(combed(side * 0.5, 0.11, 0.6, 3, 0.026).concat(combed(-side * 0.2, 0.1, 0.4, 3, 0.022)), mood.tone(shade, 0.26), 0.022, { thick: 0.002 })]),
        upright(-0.12, [
          ...palm(d, mood, oasis, 0.7, 0.12 * side, 0.1, 1), ...palm(d, mood, oasis + 0.05 * side, 0.52, 0.3 * side, 0.12, 2, 0.003), ...palm(d, mood, oasis - 0.08 * side, 0.56, -0.12 * side, 0.12, 3, 0.006), ...bush(making, [[oasis - 0.12, 0.01, 0.07], [oasis + 0.14, 0.01, 0.06], [oasis + 0.02, 0.01, 0.05]], '#6f8f4c', 0.1, 0.03),
          card([-0.18, -0.05, 0.09, 0.2].flatMap((x) => blades(d, oasis + x, 0.01, 0.13, 0.06, 6)), mood.tone('#8fa556', 0.08), 0.042), card(banks(d, 0.09, 0.3, 0, 1.2), mood.tone(sand, 0.12, { high: 0.12 }), 0.048), ...stones(making, [[side * 0.66, 0.2, 0.12], [side * 0.8, 0.14, 0.17], [side * 0.54, 0.09, 0.05]], '#b98660', 0.1, 0.054, blend(sand, '#fff0cc', 0.3)),
        ]),
        sheet(0.5, [
          card(banks(d, 0.15, 0.4, 0, 1.7), mood.tone(shade, 0, { high: 0.2 }), 0), card(banks(d, 0.1, 0.34, 0, 1.3), mood.tone(sand, 0, { high: 0.14 }), 0.012), card(banks(d, 0.045, 0.42, 0, 1.1), mood.tone(light, 0, { high: 0.1 }), 0.024),
          card([[-side * 0.82, 0.16], [-side * 0.72, 0.1], [side * 0.7, 0.12]].flatMap(([x, h]) => blades(d, x, 0.03, h, h * 0.7, 9)), mood.tone('#a08748'), 0.018, { move: sway(0, 1, 0.006) }), ...stones(making, [[side * 0.84, 0.15, 0.085], [side * 0.58, 0.08, 0.035]], '#c08f68', 0, 0.03, light),
        ]),
      ],
      ground: {
        colour: mood.tone(sand).top, far: mood.tone(sand, 0.3).top, drawn: 'sand',
        flat: [
          patches(d, mood.tone(light).top, 7, 0.22), { colour: mood.tone(shade, 0.05).top, shapes: times(13, (n) => strip(line(8, (t) => [(n % 2 ? 0.45 : -0.45) + (t - 0.5) * 0.9 + 0.02 * n, -0.34 + n * 0.083 + 0.016 * Math.sin(t * 8 + n)] as Point), 0.009, 0.003, 2)) },
          { colour: mood.tone('#7f9a50').top, shapes: [{ ring: circle(pool.x, pool.z, 0.27, 40, 0.42) }] }, { colour: water(mood, 0.35, '#3f9a9a'), shapes: [{ ring: circle(pool.x, pool.z, 0.24, 40, 0.38) }] }, { colour: water(mood, 0.62, '#3f9a9a', 0.04), shapes: times(4, (n) => ({ ring: circle(pool.x - 0.03 + n * 0.03, pool.z - 0.05 + n * 0.028, 0.08 - n * 0.01, 14, 0.07) })) }, strewn(d, mood.tone(shade).top, 14, 0.01),
        ],
      },
      rows: room({ back: { z: -0.3, on: () => 0.02, far: 0.2 }, middle: { z: -0.02, taken: [[oasis - 0.12, oasis + 0.12]] } }),
    };
  },
};

const savanna: Place = {
  when: 'African grassland: a safari, lions, elephants, the Serengeti or the bushveld',
  make: (making) => {
    const { d, mood } = making;
    const side = sideOf(d);
    const gold = pick(d, ['#dcae55', '#d79a4a', '#cdb060']);
    const flat = (h: number, wave = 0.012): High => { const p = d() * 7; return (x) => h + wave * Math.sin(x * 3 + p); };
    const [far, mid, off] = [acacia(d, -side * 0.5, 0.42, 0.5), acacia(d, side * 0.22, 0.34, 0.38), acacia(d, -side * 0.82, 0.3, 0.26)];
    const big = acacia(d, side * 0.62, 0.86, 0.66);
    const herd = d() < 0.5 ? ([['giraffe', -0.1, 0.29], ['giraffe', -0.24, 0.23], ['giraffe', 0.0, 0.18]] as const) : ([['elephant', -0.02, 0.17], ['elephant', -0.22, 0.14], ['elephant', -0.36, 0.09]] as const);
    const [y1, y2] = [flat(0.14), flat(0.08)];
    const more = { part: 'acacia', move: sway(side * 0.62, 1, 0.005) };
    const lit = (o: Outline, by = 0.86, up = 0.055): Outline => { const cx = (Math.min(...o.ring.map(([x]) => x)) + Math.max(...o.ring.map(([x]) => x))) / 2; const cy = Math.min(...o.ring.map(([, y]) => y)); return { ring: o.ring.map(([x, y]) => [cx + (x - cx) * by - 0.012, cy + (y - cy) * 0.66 + up] as const) }; };
    const kili = side * 0.3;
    const mound = -side * between(d, 0.62, 0.72);
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, more: [
          card({ ring: [[-0.9, 0], [-0.9, 0.26], ...line(24, (t) => { const u = Math.abs(t - 0.5) * 2; return [kili + (t - 0.5) * 1.1, 0.26 + 0.3 * (1 - Math.min(1, Math.max(0, u - 0.16) / 0.84)) ** 1.6] as Point; }), [0.9, 0.26], [0.9, 0]] }, mood.tone('#7d8f9a', 0.68, { high: 0.5 }), 0.036),
          card({ ring: [...line(8, (t) => [kili + (t - 0.5) * 0.3, 0.545 + 0.015 * Math.sin(Math.PI * t)] as Point), ...line(9, (t, n) => [kili + (0.5 - t) * 0.36, n % 2 ? 0.47 : 0.515] as Point)] }, mood.tone('#fffaf0', 0.2, { glow: 0.1 }), 0.042), card(land(HALF * 0.98, rolling(d, 0.24, 0.32, 1.3)), mood.tone('#8a8f86', 0.74, { high: 0.4 }), 0.048), card(treeline(d, flat(0.2, 0.008), 'leaf', 0.035), mood.tone('#8f9168', 0.6, { high: 0.3 }), 0.056),
          ...gulls(d, mood, -side, '#5a3f3a'),
        ] }),
        upright(-0.5, [card([...far.trunk, ...mid.trunk, ...off.trunk], mood.tone('#6b5240', 0.4), 0), card([...far.top, ...mid.top, ...off.top], mood.tone('#6f7a45', 0.42, { high: 0.4 }), 0.004), card([...far.top, ...mid.top, ...off.top].map((o) => lit(o, 0.84, 0.024)), mood.tone('#a3a35a', 0.4, { high: 0.4 }), 0.009, { thick: 0.004 }), card(meadow(d, y1, 0.022, 140), earth(mood, blend(gold, '#efd99a', 0.3), 0.42, { high: 0.18 }), 0.016)]),
        upright(-0.38, [card(herd.flatMap(([what, x, s]) => moved(BEASTS[what], x * side, 0.06, s, side)), mood.tone(herd[0][0] === 'giraffe' ? '#a0693c' : '#75696a', 0.16), 0, { part: 'herd', move: { how: 'drift', far: 0.012, takes: 16 } }), card(meadow(d, y2, 0.03, 130), earth(mood, gold, 0.26, { high: 0.12 }), 0.012), card(times(18, (n) => blades(d, -0.88 + n * 0.103, y2(0) - 0.03, 0.07, 0.03, 5)).flat(), mood.tone(blend(gold, '#8a5a2a', 0.35), 0.24), 0.018, { thick: 0.004 })]),
        upright(-0.1, [
          card(big.trunk, mood.tone('#5c4030', 0.06), 0, more), card(big.top, mood.tone('#54682f', 0.06, { high: 0.8 }), 0.01, more), card(big.top.map((o) => lit(o)), mood.tone('#8f9a48', 0.04, { high: 0.8 }), 0.018, more), card(big.top.map((o) => lit(o, 0.5, 0.075)), mood.tone('#c2bd68', 0.04, { high: 0.8 }), 0.025, more),
          card(soft([[mound - 0.09, 0], [mound - 0.075, 0.1], [mound - 0.03, 0.2], [mound + 0.005, 0.27], [mound + 0.035, 0.17], [mound + 0.075, 0.12], [mound + 0.1, 0]], 4), mood.tone('#b06a42', 0.08, { high: 0.3 }), 0.004, { part: 'mound' }), card(soft([[mound - 0.075, 0], [mound - 0.06, 0.1], [mound - 0.022, 0.19], [mound - 0.002, 0.24], [mound, 0.12], [mound - 0.02, 0]], 4), mood.tone('#d39a68', 0.08, { high: 0.3 }), 0.009, { part: 'mound', thick: 0.004 }),
          card(banks(d, 0.07, 0.34, 0.045), earth(mood, blend(gold, '#b0702e', 0.2), 0.08, { high: 0.12 }), 0.03),
        ]),
        sheet(0.49, [
          ...corner(making, blend(gold, '#8a5a26', 0.4), { high: 0.08, clear: 0.42, blade: 0.05, grass: 0.32, tufts: 7 }), ...stones(making, [[-side * 0.62, 0.15, 0.08], [side * 0.84, 0.18, 0.09]], '#a98a70', 0, 0.026, blend(gold, '#fff0c0', 0.3)),
          card(beds(d, 0.6, 0.9, 5, 0.03).flatMap(([x, y]) => { const h = between(d, 0.2, 0.3) * (0.6 + Math.abs(x) * 0.5); const b = side * 0.03; return [strip([[x, y], [x + b * 0.4, h * 0.6], [x + b, h]], 0.005, 0.003), ...times(5, (k) => leaf(x + b * (1 - k * 0.08), h - k * 0.017, 0.036, 0.011, Math.PI / 2 - side * (0.6 + (k % 2) * 0.5)))]; }), mood.tone(blend(gold, '#7a3f24', 0.5), 0, { high: 0.3 }), 0.02, { move: sway(0, 2, 0.01), thick: 0.004 }),
        ]),
      ],
      ground: { colour: mood.tone(blend(gold, '#b87a35', 0.2)).top, far: mood.tone(gold, 0.3).top, drawn: 'grass', flat: [patches(d, mood.tone(blend(gold, '#f3dfa0', 0.4)).top, 9, 0.18), patches(d, mood.tone(blend(gold, '#8f8a48', 0.4)).top, 6, 0.09), trail(d, side, mood.tone('#c98a5c', 0.05).top, 0.24), strewn(d, mood.tone(blend(gold, '#7a4a24', 0.5)).top, 34, 0.009)] },
      rows: room({ back: { z: -0.3, on: () => 0.02, far: 0.22 }, middle: { z: 0.02, taken: [beside(side, 0.5, 0.74), beside(-side, 0.54, 0.82)] }, air: { on: () => 0.82 } }),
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
    const [k1, k2, k3] = [koppie(d, -side * 0.42, 0.46, 0.5), koppie(d, side * 0.36, 0.36, 0.3, 0.2), koppie(d, -side * 0.74, 0.3, 0.19, 0.4)];
    const home = -side * between(d, 0.24, 0.32);
    const wall = -side * 0.02 + px * 0.62;
    return {
      layers: [
        heaven(making, { clouds: 3, more: [card(koppie(d, side * 0.55, 0.46, 0.44, 0.45).slice(0, 1), mood.tone('#8f86a0', 0.86, { high: 0.5 }), 0.036), card(koppie(d, -side * 0.06, 0.36, 0.3, 0.3).slice(0, 1), mood.tone('#93809a', 0.78, { high: 0.4 }), 0.042),
          card(land(HALF * 0.98, (x) => 0.25 + 0.02 * Math.sin(x * 5 + side) + (Math.abs(x + side * 0.6) < 0.2 ? 0.05 * Math.cos(((x + side * 0.6) / 0.2) * (Math.PI / 2)) ** 0.4 : 0)), mood.tone('#a08578', 0.68, { high: 0.4 }), 0.049), card(land(HALF * 0.98, rolling(d, 0.18, 0.21, 1.4)), earth(mood, '#b8987c', 0.6), 0.056)] }),
        upright(-0.47, [card([k1[0], k2[0]], mood.tone('#a8745c', 0.4, { high: 0.45 }), 0), card([k1[1], k2[1]], mood.tone('#7d5058', 0.36, { high: 0.45 }), 0.006), card(k3[0], mood.tone('#a8745c', 0.3, { high: 0.3 }), 0.014), card(k3[1], mood.tone('#7d5058', 0.28, { high: 0.3 }), 0.02), card(land(HALF, rolling(d, 0.09, 0.115)), earth(mood, blend(soil, '#f0d3a4', 0.25), 0.42, { high: 0.14 }), 0.03), card(times(26, (n) => { const x = -0.88 + n * 0.07 + d() * 0.03; return crown(d, x, 0.085 + 0.02 * d(), between(d, 0.012, 0.024), 0.012, 6); }), mood.tone('#7f8a62', 0.4), 0.036, { thick: 0.004 })]),
        upright(-0.35, [
          card([{ ring: box(home, 0.05, 0.2, 0.075) }, { ring: box(home - 0.07, 0.15, 0.022, 0.05) }], mood.bare('#f4ead6', 0.12), 0, { part: 'home' }), card({ ring: [[home - 0.12, 0.12], [home - 0.09, 0.17], [home + 0.09, 0.17], [home + 0.12, 0.12]] }, mood.tone('#a34a36', 0.16), 0.006, { part: 'home' }),
          pane(mood, [{ ring: box(home - 0.055, 0.075, 0.026, 0.028) }, { ring: box(home + 0.055, 0.075, 0.026, 0.028) }], 0.008, [home, 0.1], 0.2, 0.4),
          card([0.15, 0.2, 0.26, -0.15].map((x) => crown(d, home + x, 0.11, 0.045, 0.06, 7)), mood.tone('#5f7350', 0.2), 0.004), card(land(HALF, () => 0.058), earth(mood, soil, 0.26, { high: 0.1 }), 0.014), card(times(20, (n) => crown(d, -0.88 + n * 0.092 + d() * 0.03, 0.04 + 0.012 * d(), between(d, 0.016, 0.032), 0.016, 7)), mood.tone('#7a8a5c', 0.24), 0.02, { thick: 0.004 }),
        ]),
        upright(-0.05, [
          card(pump, mood.bare('#6d6a6c', 0.06), 0, { part: 'pump' }), card(vane, mood.bare('#a8412f', 0.04), 0.012, { part: 'pump', move: { how: 'rock', far: 0.05, takes: 7, about: [px, top] } }),
          card(wheel, mood.tone('#e6e0d2', 0.02, { high: 0.3 }), 0.026, { part: 'pump', thick: 0.004, move: { how: 'turn', far: 1, takes: mood.weather === 'storm' || mood.weather === 'wind' ? 3 : 9, about: [px, top] } }),
          card([{ ring: box(wall, 0, 0.2, 0.085), holes: times(8, (n) => box(wall - 0.084 + n * 0.024, 0.012, 0.004, 0.06)) }], mood.tone('#b9b5ab', 0.06), 0.03, { part: 'dam' }),
          card(banks(d, 0.05, 0.36, 0), earth(mood, soil, 0.08, { high: 0.08 }), 0.036), ...bush(making, [[px + side * 0.17, 0, 0.06], [px - side * 0.05, 0, 0.045], [-px, 0, 0.075], [-px + side * 0.14, 0, 0.05], [-px - side * 0.13, 0, 0.055]], '#7d8a5c', 0.08, 0.042),
        ]),
        sheet(0.5, [
          card([-1, 1].flatMap((w) => fence(w < 0 ? -0.9 : 0.46, w < 0 ? -0.46 : 0.9, () => 0.02, 0.13, 0.22, [0.45, 0.68, 0.9], 0.016, 0.0045)), mood.tone('#5d4a40'), 0, { part: 'fence' }), card(banks(d, 0.08, 0.4, 0), earth(mood, blend(soil, '#8a5238', 0.3), 0, { high: 0.1 }), 0.006),
          ...aloe(making, -side * 0.74, 0.3, 0.014, 1), ...aloe(making, side * 0.85, 0.2, 0.02, 2), ...stones(making, [[side * 0.66, 0.2, 0.11], [side * 0.54, 0.09, 0.05], [-side * 0.88, 0.14, 0.08], [-side * 0.56, 0.11, 0.05]], '#b08468', 0, 0.034, blend(soil, '#fff0cc', 0.4)),
          ...bush(making, [[-side * 0.62, 0.01, 0.045], [side * 0.75, 0.01, 0.05], [-side * 0.47, 0.01, 0.03]], '#6d7a4c', 0, 0.046), card(beds(d, 0.5, 0.86, 3, 0.02).flatMap(([x, y]) => blades(d, x, y, 0.13, 0.06, 7)), mood.tone('#d9bd72', 0, { high: 0.12 }), 0.058, { move: sway(0, 1, 0.008), thick: 0.004 }), card(banks(d, 0.035, 0.44, 0), earth(mood, soil, 0, { high: 0.08 }), 0.064),
        ]),
      ],
      ground: { colour: mood.tone(soil).top, far: mood.tone(soil, 0.4).top, drawn: 'sand', flat: [patches(d, mood.tone(blend(soil, '#f5dcae', 0.4)).top, 8, 0.2), patches(d, mood.tone(blend(soil, '#8a4f38', 0.25)).top, 5, 0.1), trail(d, -side, mood.tone(blend(soil, '#f7e2bc', 0.55), 0.03).top, 0.28), strewn(d, mood.bare(blend(soil, '#7a4a3a', 0.45)).top, 30, 0.012), strewn(d, mood.tone('#87925f').top, 14, 0.018)] },
      rows: room({ back: { z: -0.28, on: () => 0.01, far: 0.22, taken: [[home - 0.14, home + 0.14]] }, middle: { z: 0.04, taken: [beside(side, Math.abs(px) - 0.32, Math.abs(px) + 0.2)] }, air: { on: () => 0.84 } }),
    };
  },
};

/** Springbok that graze, and one that jumps. */
const springbok = (side: number, y: High, mood: Mood): Card[] => {
  const all = [[0.2, 0.082, 1], [0.32, 0.074, -1], [0.47, 0.078, 1], [-0.06, 0.066, -1], [0.62, 0.066, -1]].map(([x, s, k]) => [side * x, y(side * x) - 0.018, s, k * side] as const);
  const coat = [soft([[-0.4, 0.5], [-0.42, 0.72], [-0.16, 0.76], [0.14, 0.72], [0.34, 0.78], [0.4, 0.62], [0.3, 0.48], [0, 0.42]]), ...legs([-0.36, -0.28, 0.22, 0.3], 0.54, 0.055), strip([[0.3, 0.64], [0.44, 0.88], [0.48, 1.0]], 0.15, 0.08), soft([[0.42, 1.04], [0.52, 1.08], [0.72, 0.96], [0.68, 0.9], [0.46, 0.94]])];
  const horns = [strip([[0.47, 1.05], [0.42, 1.2], [0.5, 1.34]], 0.035, 0.015), strip([[0.51, 1.05], [0.5, 1.2], [0.58, 1.32]], 0.035, 0.015), strip([[-0.36, 0.58], [0, 0.53], [0.32, 0.58]], 0.075, 0.03)];
  const move = { how: 'drift', far: 0.01, takes: 17 } as const;
  return [card(all.flatMap(([x, y0, s, k]) => moved(coat, x, y0, s, k)), mood.bare('#b9763f', 0.16), 0.012, { part: 'cattle', move }), card(all.flatMap(([x, y0, s, k]) => moved(horns, x, y0, s, k)), mood.bare('#4f3428', 0.16), 0.0165, { part: 'cattle', thick: 0.003, move }), card(all.flatMap(([x, y0, s, k]) => moved([soft([[-0.32, 0.43], [0, 0.4], [0.28, 0.44], [0.3, 0.5], [-0.34, 0.5]], 3), soft([[-0.42, 0.5], [-0.46, 0.68], [-0.36, 0.7]], 3), soft([[0.56, 1.02], [0.7, 0.955], [0.67, 0.91], [0.52, 0.96]], 3)], x, y0, s, k)), mood.bare('#f7ead0', 0.12), 0.017, { part: 'cattle', thick: 0.003, move })];
};
/** Grass to the horizon. Long ago without anything of iron, wire or brick in it. */
const grassland = (when: string, old = false): Place => ({
  when,
  make: (making) => {
    const { d, mood } = making;
    const side = d() < 0.5 ? -1 : 1;
    const gold = pick(d, ['#e0be74', '#d9b05f', '#d8bb80']);
    const red = blend(gold, '#b5714a', 0.4);
    const flat = (h: number, wave: number): High => { const p = d() * 7; return (x) => h + wave * Math.sin(x * 2.3 + p); };
    const [y1, y2, y3] = [flat(0.2, 0.006), flat(0.145, 0.01), flat(0.085, 0.012)];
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
        heaven(making, { clouds: mood.weather === 'clear' ? 3 : 5, more: [card(land(HALF * 0.98, (x) => 0.255 + 0.012 * Math.sin(x * 3 + side)), mood.tone('#a3aaa0', 0.86, { high: 0.32 }), 0.038), card(treeline(d, (x) => 0.225 + 0.006 * Math.sin(x * 4), 'leaf', 0.018), mood.tone('#a5a884', 0.72, { high: 0.3 }), 0.047)] }),
        upright(-0.5, [
          ...(old ? [
            // Thorn trees, flat on top, where otherwise the farm lies.
            card([-0.19, -0.03, 0.12, 0.3].map((q, n) => crown(d, px + q * side, y1(px) + [0.072, 0.114, 0.082, 0.06][n], [0.05, 0.085, 0.06, 0.04][n], [0.017, 0.026, 0.02, 0.014][n], 9)), mood.tone('#77804f', 0.4, { high: 0.4 }), 0.006), card([-0.19, -0.03, 0.12, 0.3].flatMap((q, n) => { const [x, y, h] = [px + q * side, y1(px) - 0.01, [0.078, 0.122, 0.088, 0.064][n]]; return [strip([[x, y], [x + h * 0.06, y + h * 0.5], [x, y + h]], 0.008, 0.005), strip([[x + h * 0.04, y + h * 0.45], [x + h * 0.32, y + h * 0.98]], 0.005, 0.003), strip([[x + h * 0.02, y + h * 0.5], [x - h * 0.3, y + h * 0.98]], 0.005, 0.003)]; }), mood.tone('#6a5442', 0.36), 0),
          ] : [
            card([...gums.map((x, n) => crown(d, x, y1(x) + 0.055 + (n % 2) * 0.016, 0.026, 0.05, 7)), ...gums.map((x) => ({ ring: box(x, y1(x) - 0.01, 0.007, 0.05) }))], mood.tone('#6d7f5a', 0.4, { high: 0.4 }), 0),
            card([{ ring: box(home, y1(home) - 0.005, 0.085, 0.038) }], mood.bare('#f4ead6', 0.25), 0.004, { part: 'home' }), card({ ring: [[home - 0.054, y1(home) + 0.03], [home + 0.054, y1(home) + 0.03], [home + 0.036, y1(home) + 0.056], [home - 0.036, y1(home) + 0.056]] }, mood.tone('#a34a36', 0.3), 0.008, { part: 'home' }),
            pane(mood, [-0.02, 0.02].map((k) => ({ ring: box(home + k, y1(home) + 0.008, 0.012, 0.014) })), 0.01, [home, y1(home) + 0.02], 0.3, 0.3),
            card(pump, mood.bare('#5f5c60', 0.22), 0.006, { part: 'pump', thick: 0.004 }), card(vane, mood.bare('#a8412f', 0.2), 0.012, { part: 'pump', thick: 0.004 }),
            card(blades, mood.bare('#eae4d6', 0.12), 0.018, { part: 'pump', thick: 0.003, move: { how: 'turn', far: 1, takes: mood.weather === 'storm' || mood.weather === 'wind' ? 3 : 9, about: [px, top] } }),
            card({ ring: box(px + side * 0.075, foot, 0.062, 0.03) }, mood.tone('#a9a69c', 0.3), 0.02),
          ]),
          card(meadow(d, y1, 0.012, 150), earth(mood, blend(gold, '#e9d6a0', 0.3), 0.42, { high: 0.24 }), 0.026),
        ]),
        upright(-0.4, [
          ...(old ? [] : [card(poles.map((p) => ({ ring: box(p.x, p.y, 0.004 + p.h * 0.018, p.h) })).concat(poles.map((p) => ({ ring: box(p.x, p.y + p.h * 0.88, p.h * 0.24, p.h * 0.028) }))), mood.tone('#6a5242', 0.2), 0, { part: 'poles' }),
          card([...line2(-1), ...line2(1)], mood.tone('#4a3f3c', 0.2), 0.004, { part: 'poles', thick: 0.002 })]),
          ...(old ? springbok(side, y2, mood) : [card(cattle.flatMap(([x, y, s, k]) => moved(cow, x, y, s, k)), mood.bare('#8a4a34', 0.2), 0.012, { part: 'cattle', move: { how: 'drift', far: 0.01, takes: 17 } })]),
          card(meadow(d, y2, 0.022, 130), earth(mood, gold, 0.27, { high: 0.18 }), 0.02),
        ]),
        upright(-0.25, [card(mounds, mood.tone('#a5663f', 0.14, { high: 0.12 }), 0), card(meadow(d, y3, 0.034, 120), earth(mood, red, 0.16, { high: 0.14 }), 0.012)]),
        upright(-0.05, [card(tree.trunk, mood.tone('#5c4030', 0.06), 0, more), card(tree.top, mood.tone('#6a7a42', 0.06, { high: 0.5 }), 0.01, more), card(tree.top.map((o) => ({ ring: o.ring.map(([x, y]) => [x * 0.84 - side * 0.7 * 0.16, y * 0.94 + 0.034] as const) })), mood.tone('#93994f', 0.04, { high: 0.5 }), 0.018, more), card(banks(d, 0.06, 0.34, 0.045), earth(mood, blend(gold, '#c98a4a', 0.25), 0.07, { high: 0.1 }), 0.026)]),
        sheet(0.5, [
          old ? card([strip([[post - side * 0.004, 0], [post + side * 0.02, 0.09], [post - side * 0.004, 0.17], [post, 0.236]], 0.03, 0.012), strip([[post + side * 0.018, 0.085], [post + side * 0.085, 0.13], [post + side * 0.1, 0.2]], 0.017, 0.006), strip([[post + side * 0.07, 0.12], [post + side * 0.14, 0.135]], 0.009, 0.004), strip([[post, 0.15], [post - side * 0.05, 0.19]], 0.011, 0.004)], mood.tone('#7a6350'), 0, { part: 'fence' }) : card([strip([[post, 0], [post + side * 0.006, 0.23]], 0.024, 0.019), ...[0.09, 0.15, 0.205].flatMap((y) => [strip([[post, y], [post + side * 0.12, y - 0.008], [post + side * 0.25, y - 0.002]], 0.0038, 0.0038)]), strip([[post + side * 0.24, 0], [post + side * 0.236, 0.225]], 0.02, 0.016)], mood.tone('#6a5242'), 0, { part: 'fence' }),
          // A sakabula: the black bird with the long tail that sits on every post.
          ...([
            [[soft(perch([[-0.05, 0.05], [-0.03, 0.073], [0.0, 0.066], [0.035, 0.04], [0.048, 0.012], [0.022, -0.006], [-0.012, -0.004], [-0.038, 0.014]]), 4), soft(perch([[0.022, 0.032], [0.07, 0.022], [0.13, -0.03], [0.17, -0.1], [0.13, -0.075], [0.1, -0.052], [0.085, -0.075], [0.06, -0.018], [0.02, 0.0]]), 4)], '#26222a', 0.036],
            [[soft(perch([[-0.012, 0.04], [0.012, 0.043], [0.03, 0.03], [0.012, 0.02], [-0.008, 0.026]]), 3)], '#d8542e', 0.042],
            [[{ ring: perch([[-0.044, 0.066], [-0.07, 0.054], [-0.046, 0.05]]) }, { ring: perch([[-0.004, 0], [0.002, 0], [0.002, -0.018], [-0.004, -0.018]]) }], '#cbb58a', 0.034],
          ] as [Outline[], string, number][]).map(([shapes, colour, lift]) => card(shapes, mood.bare(colour), lift, { part: 'bird', thick: 0.004, move: { how: 'rock', far: 0.03, takes: 3.4, about: [post, 0.23] } })),
          card(stems.map(({ x, h, b }) => strip([[x, 0], [x + b * 0.3, h * 0.55], [x + b, h]], 0.0055, 0.003)), mood.tone(blend(gold, '#8a5a2a', 0.45), 0, { high: 0.2 }), 0.022, { part: 'grass', move: sway(0, 2, 0.01) }),
          card(stems.flatMap(({ x, h, b }) => times(4, (k) => leaf(x + b * (1 - k * 0.07), h - k * 0.017, 0.038, 0.011, Math.PI / 2 - side * (0.75 + (k % 2) * 0.4)))), mood.tone(blend(red, '#7a3524', 0.4), 0, { high: 0.25 }), 0.028, { part: 'grass', move: sway(0, 2, 0.01) }),
          card(banks(d, 0.09, 0.44, 0.055), earth(mood, blend(gold, '#a8743a', 0.32), 0, { high: 0.12 }), 0.034), card(banks(d, 0.05, 0.4, 0.05), earth(mood, blend(gold, '#efd99a', 0.2), 0, { high: 0.1 }), 0.041), ...bloom(making, beds(d, 0.5, 0.86, 5), [0.07, 0.15], 0.021, 'daisy', '#d99ab4', '#8a8a50', 0, 0.046),
        ]),
      ],
      ground: { colour: mood.tone(blend(gold, '#c99a4e', 0.2)).top, far: mood.tone(gold, 0.3).top, drawn: 'grass', flat: [patches(d, mood.tone(blend(gold, '#f3dfa8', 0.45)).top, 8, 0.2), patches(d, mood.tone(blend(gold, '#a3a060', 0.35)).top, 6, 0.1), { colour: earth(mood, '#c98f63', 0.04).top, shapes: [track(-0.17, -0.09), track(0.09, 0.17)] }, strewn(d, mood.tone(blend(gold, '#8a5a2e', 0.5)).top, 30, 0.008)] },
      rows: room({ back: { z: -0.17, on: () => 0, far: 0.2 }, middle: { z: 0.04, taken: [beside(-side, 0.56, 0.84)] }, air: { on: () => 0.84 } }),
    };
  },
});
const veld = grassland('the wide open grassland of South Africa, the Free State or the highveld: yellow grass to the horizon, no mountains, a windpump far away, a lonely farm road, a big sky');
const oldVeld = grassland('the grassland of South Africa before there were wires, fences and windpumps: yellow grass to the horizon, springbok, thorn trees, anthills, wagon ruts and nothing else; the Great Trek, Zulu and Boer, hunters, the time before 1880; for later take "veld"', true);

/** Sunflowers, each with its face a little to the side. */
function sunflowers({ d, mood }: Making, spots: Point[], lift: number): Card[] {
  if (inSnow(mood)) return [];
  const all = spots.map(([x, h]) => ({ x, h: h * between(d, 0.92, 1.08), r: between(d, 0.036, 0.046) }));
  const more = { part: 'sunflowers', move: sway(all[0].x, 1, 0.01) };
  return [
    card(all.flatMap(({ x, h }) => [strip([[x, 0], [x + 0.006, h * 0.6], [x, h]], 0.011, 0.009), leaf(x, h * 0.35, 0.085, 0.045, 0.5), leaf(x, h * 0.5, 0.08, 0.042, 2.6), leaf(x, h * 0.68, 0.06, 0.03, 0.6)]), mood.tone('#5a8542', 0, { high: 0.3 }), lift, more),
    card(all.map(({ x, h, r }) => ({ ring: star(x, h, r * 1.18, 15, 0.7) })), mood.bare('#cf8f2c'), lift + 0.005, { ...more, thick: 0.004 }), card(all.map(({ x, h, r }) => ({ ring: star(x, h, r, 13, 0.62) })), mood.bare('#ecc048'), lift + 0.009, { ...more, thick: 0.004 }),
    card(all.map(({ x, h, r }) => round(x, h, r * 0.48)), mood.bare('#5f3b26'), lift + 0.013, { ...more, thick: 0.004 }), card(all.flatMap(({ x, h, r }) => times(7, (k) => round(x + r * 0.27 * Math.cos(k * 0.9), h + r * 0.27 * Math.sin(k * 0.9), r * 0.05))), mood.bare('#a8743c'), lift + 0.017, { ...more, thick: 0.002 }),
  ];
}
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
        heaven(making, { more: [...(cape ? [koppie(d, -side * 0.34, 0.8, 0.62, 0.42), koppie(d, side * 0.52, 0.66, 0.42, 0.2)].flatMap(([foot, rim], n) => [card(foot, mood.tone('#8a97ae', 0.76, { high: 0.8 }), 0.034 - n * 0.006), card(rim, mood.tone('#6d7a98', 0.7, { high: 0.8 }), 0.037 - n * 0.006)]) : []), card(hills(d, HALF * 0.98, 0.46, 0.62, 1), mood.tone('#86a0a0', 0.86, { high: 0.6 }), 0.042), card(treeline(d, rolling(d, 0.36, 0.48), 'leaf', 0.055), mood.tone('#7d9a7c', 0.72, { high: 0.5 }), 0.051), ...gulls(d, mood, -side, '#4a4552')] }),
        upright(-0.47, [
          card(times(7, (n) => { const p = -side * (0.2 + n * 0.1); return soft([[p - 0.01, a(p) - 0.03], [p - 0.034, a(p) + 0.07], [p, a(p) + between(d, 0.18, 0.25)], [p + 0.034, a(p) + 0.07], [p + 0.01, a(p) - 0.03]], 4); }), mood.tone('#4f7550', 0.48, { high: 0.5 }), 0),
          card(land(HALF, a), earth(mood, '#c9b054', 0.44, { high: 0.4 }), 0.01), card(furrows(a, 8, 0.012), earth(mood, '#a88a3c', 0.42), 0.014, { thick: 0.003 }),
        ]),
        upright(-0.36, [card(land(HALF, b), earth(mood, '#86a552', 0.28, { high: 0.25 }), 0), card(furrows(b, 6, 0.012), earth(mood, '#6a8a42', 0.26), 0.004, { thick: 0.003 }), card([...moved(BEASTS.sheep, -side * 0.3, b(-side * 0.3) - 0.03, 0.065, side), ...moved(BEASTS.sheep, -side * 0.44, b(-side * 0.44) - 0.05, 0.07, -side), ...moved(BEASTS.sheep, -side * 0.62, b(-side * 0.62) - 0.03, 0.06, side)], mood.tone('#fbf3e2', 0.12, { high: 0.02 }), 0.012, { part: 'sheep' })]),
        upright(-0.22, [...barn, ...(cape && mood.weather !== 'storm' ? [smoke(mood, chimney, 0.39, 0.34, 0.004)] : []), ...oak(making, { x: x + side * 0.4, high: 0.62, wide: 0.28, colour: '#5f8a48', far: 0.12, n: 1, lift: -0.03 }), ...oak(making, { x: -side * 0.7, high: 0.56, wide: 0.4, colour: '#6f9850', far: 0.16, n: 2, lift: 0 }), card(banks(d, 0.05, 0.5, 0.02), earth(mood, '#7d9c4c', 0.16, { high: 0.08 }), 0.042), ...bush(making, [[x - side * 0.36, 0, 0.05], [-side * 0.62, 0.02, 0.07], [-side * 0.78, 0.02, 0.09], [side * 0.9, 0.01, 0.07]], '#5a8548', 0.14, 0.048)]),
        sheet(0.06, [card(bales.map(([p, r]) => round(p, r * 0.95, r)), mood.bare('#dcb252', 0.05, { high: 0.1 }), 0, { part: 'bales' }), card(bales.map(([p, r]) => strip(line(26, (t) => [p + r * 0.82 * (1 - t) * Math.cos(t * 15), r * 0.95 + r * 0.82 * (1 - t) * Math.sin(t * 15)] as Point), 0.007, 0.005, 1)), mood.bare('#a87a30', 0.05), 0.005, { part: 'bales' }), card(banks(d, 0.03, 0.5, 0.03), earth(mood, '#7a9a45', 0.06, { high: 0.06 }), 0.014)]),
        sheet(0.5, [card([...fence(-0.9, -0.46, () => 0.02, 0.115, 0.15, [0.42, 0.84], 0.02, 0.014), ...fence(0.46, 0.9, () => 0.02, 0.115, 0.15, [0.42, 0.84], 0.02, 0.014)], mood.tone('#f1e4c8', 0, { high: 0.1 }), 0, { part: 'fence' }), ...corner(making, '#5f8542', { high: 0.07, clear: 0.42, grass: 0.13, lift: 0.008, tufts: 5 }),
          ...(cape ? [] : sunflowers(making, [[-side * 0.88, 0.34], [-side * 0.78, 0.27], [-side * 0.68, 0.32], [side * 0.86, 0.25]], 0.012)), ...bloom(making, beds(d, 0.44, 0.88, 6), [0.05, 0.1], cape ? 0.03 : 0.022, cape ? 'daisy' : 'tulip', cape ? '#e08a3c' : '#c4483a', '#5f8542', 0, 0.034, '#5a3a2c'), ...bloom(making, beds(d, 0.46, 0.86, 4), [0.04, 0.07], 0.02, 'daisy', '#fbf1dc', '#5f8542', 0, 0.046)]),
      ],
      ground: { colour: mood.tone('#7d9c4c').top, far: mood.tone('#9fb35c', 0.35).top, drawn: 'grass', flat: [patches(d, mood.tone('#97b25c').top, 9, 0.18), patches(d, mood.tone('#b4c06a').top, 5, 0.09), trail(d, -side, mood.tone('#cfae7a', 0.05).top, 0.3, x * 0.7), strewn(d, mood.bare('#f7efd4').top, 24, 0.008), strewn(d, mood.bare('#e0b04c').top, 18, 0.0075)] },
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
    const [f1, f2, f3, f4] = [flowers(d, [...bed(0.6, 0.9, 5), ...bed(-0.9, -0.64, 4)], [0.09, 0.15], 0.036, 'daisy'), flowers(d, [...bed(-0.9, -0.52, 6), ...bed(0.52, 0.9, 6)], [0.06, 0.11], 0.03, 'tulip'), flowers(d, [...bed(-0.88, -0.72, 2), ...bed(0.72, 0.89, 2)], [0.18, 0.24], 0.032, 'bell'), flowers(d, bed(-0.88, 0.88, 13).filter(([x]) => Math.abs(x - gate) > 0.16), [0.08, 0.16], 0.024, 'daisy')];
    const cone = (x: number, n: number): Outline[] => (n % 2 ? [round(x, hedge + 0.05, 0.075), round(x, hedge + 0.15, 0.045)] : [{ ring: [[x - 0.07, hedge], [x - 0.012, hedge + 0.22], [x + 0.012, hedge + 0.22], [x + 0.07, hedge]] }, round(x, hedge + 0.235, 0.02)]);
    const hang = tree - side * 0.19;
    return {
      layers: [
        heaven(making, { more: [card([...times(8, (n) => crown(d, (n - 3.5) * 0.235, 0.44 + d() * 0.12, 0.15, 0.15)), land(0.9, () => 0.44)], mood.tone('#86a88c', 0.8, { high: 0.6 }), 0.04), card(treeline(d, () => 0.4, 'mixed', 0.09), mood.tone('#6f9868', 0.6, { high: 0.6 }), 0.052)] }),
        upright(-0.45, [
          card([-0.8, -0.5, 0.1, 0.42, 0.78].filter((x) => Math.abs(x - gate) > 0.24).flatMap(cone), mood.tone('#4d7a50', 0.3, { high: 0.6 }), 0),
          card({ ring: [[-HALF, 0], ...top, [HALF, 0]], holes: [way] }, mood.tone('#5b8a52', 0.26, { high: 0.5 }), 0.012),
          card(times(5, (n) => { const x = -0.86 + n * 0.43 + between(d, -0.05, 0.05); return times(7, (k) => crown(d, x + between(d, -0.09, 0.09), hedge - 0.01 - 0.035 * k * d(), between(d, 0.012, 0.02), 0.014, 5)); }).flat().filter((o) => Math.abs(o.ring[0][0] - gate) > 0.24), mood.bare(c3, 0.2), 0.025),
          card(times(12, (n) => crown(d, -0.86 + n * 0.156, hedge - 0.012, 0.085, 0.022, 9)).filter((o) => Math.abs(o.ring[0][0] - gate) > 0.3), inSnow(mood) ? snowy(mood, 0.2) : mood.tone('#7ba562', 0.24, { high: 0.5 }), 0.017),
          card(roses.map(([x, y]) => crown(d, x, y, 0.024, 0.024, 5)), mood.bare(c1, 0.14), 0.022),
          card(times(46, (n) => leaf(-0.88 + n * 0.038, 0.06 + 0.25 * ((n * 0.618) % 1), 0.05, 0.022, between(d, 0.5, 2.6))).filter((o) => Math.abs(o.ring[0][0] - gate) > 0.2 && Math.abs(o.ring[0][0]) > 0.05), mood.tone('#79a565', 0.24, { high: 0.4 }), 0.02),
        ]),
        upright(-0.38, [card([...times(5, (n) => { const x = gate - 0.08 + n * 0.04; const h = 0.15 + 0.035 * Math.sin((n / 4) * Math.PI); return { ring: [[x - 0.013, 0], [x - 0.013, h], [x, h + 0.02], [x + 0.013, h], [x + 0.013, 0]] } as Outline; }), { ring: box(gate, 0.04, 0.19, 0.016) }, { ring: box(gate, 0.115, 0.19, 0.016) }], mood.tone('#fbf4e4', 0.1, { high: 0.02 }), 0, { part: 'gate' })]),
        upright(-0.24, [card([...f4.green, ...times(12, (n) => tuft(d, -0.85 + n * 0.155, 0.01, 0.07)).filter((o) => Math.abs(o.ring[0][0] - gate) > 0.14)], mood.tone('#4f7f4a', 0.16, { high: 0.12 }), 0), card(f4.petals, mood.bare(c3, 0.1), 0.01), card(f4.hearts, mood.tone('#f6e3a0', 0.08), 0.016)]),
        upright(-0.03, [
          ...oak(making, { x: tree, high: 0.8, wide: 0.52, colour: '#6a9a4c', far: 0.06, n: 1 }), card(strip([[tree, 0.4], [tree - side * 0.12, 0.47], [tree - side * 0.25, 0.47]], 0.04, 0.02), mood.tone('#5b4334', 0.05), 0.008, { part: 'tree1' }),
          card([strip([[hang - 0.04, 0.46], [hang - 0.04, 0.12]], 0.006, 0.006), strip([[hang + 0.04, 0.46], [hang + 0.04, 0.12]], 0.006, 0.006), { ring: box(hang, 0.11, 0.12, 0.014) }], mood.tone('#c98a4a', 0.02), 0.03, { part: 'swing', move: { how: 'rock', far: 0.13, takes: 3.6, about: [hang, 0.47] } }),
          ...(mood.dark < 0.9 && !mood.falls ? [flutter(mood, -side * 0.44, 0.32, 0.055, c2, 0, 0.01), flutter(mood, -side * 0.6, 0.2, 0.045, c1, 1, 0.014)] : []),
          card(banks(d, 0.04, 0.4, 0.024), earth(mood, '#7ea653', 0.06, { high: 0.07 }), 0.04),
        ]),
        sheet(0.48, [
          card(f3.green.concat(f1.green), mood.tone('#3f7044', 0, { high: 0.2 }), 0, { move: sway(0, 1, 0.005) }), card(f3.petals, mood.bare(c3), 0.008, { move: sway(0, 1, 0.005) }), card(f1.petals, mood.bare(c1), 0.016, { move: sway(0, 1, 0.005) }), card(f1.hearts, mood.tone('#f7dc8c'), 0.021, { move: sway(0, 1, 0.005) }),
          card(f2.green, mood.tone('#5a8a4a', 0, { high: 0.14 }), 0.026), card(f2.petals, mood.bare(c2), 0.034), card(banks(d, 0.06, 0.44, 0.026), earth(mood, '#5a8a48', 0, { high: 0.08 }), 0.042),
        ]),
      ],
      ground: { colour: mood.tone('#86ab58').top, far: mood.tone('#93b46a', 0.3).top, drawn: 'grass',
        // The lawn was mown in stripes; flat stones lead from the gate to the front.
        flat: [
          { colour: mood.tone('#94b964').top, shapes: times(6, (n) => { const [a, b] = [-0.9 + n * 0.3, -0.75 + n * 0.3]; return { ring: [[a, 0.72], [b, 0.72], [b * 0.72, -0.5], [a * 0.72, -0.5]] as Point[] }; }) },
          ...[[0.035, '#6f9a4c'], [0, '#d9c9a8'], [-0.034, '#ead9b8']].map(([grow, colour]) => ({ colour: mood.tone(colour as string, 0.04).top, shapes: times(9, (n) => { const t = n / 8; const r = (0.105 - 0.055 * t) * (1 + (grow as number) * 6 * (0.5 + 0.5 * t)); return { ring: circle(gate * t ** 0.8 + side * 0.13 * Math.sin(t * 3.6) * (1 - t) + 0.012 * (n % 2 ? 1 : -1), 0.64 - 1.0 * t, r, 16, 0.55) }; }) })),
          strewn(d, mood.bare('#fbf3e0').top, 26, 0.0075, 0.1), strewn(d, mood.bare(c1).top, 14, 0.009),
        ],
      },
      rows: room({ back: { z: -0.31, on: () => 0, far: 0.2, taken: [[gate - 0.13, gate + 0.13]] }, middle: { z: -0.08, taken: [beside(side, 0.38, 0.78)] } }),
      falls: byNight(mood, 'fireflies'),
    };
  },
};

const snowfield: Place = {
  when: 'snow and ice: the Arctic, a winter journey, Lapland, Siberia',
  make: (making) => {
    const { d, mood } = making;
    // Here the trees carry snow whatever falls today.
    const cold: Making = { ...making, mood: { ...mood, weather: 'snow' } };
    const side = d() < 0.5 ? -1 : 1;
    const [y1, y2] = [rolling(d, 0.16, 0.28, 1.1), rolling(d, 0.07, 0.13, 1.1)];
    const white = (far: number, more: Partial<Tone> = {}) => snowy(mood, far, more);
    let n0 = 1;
    const group = (spots: [number, number][], y: High, far: number, lift: number): Card[] => spots.flatMap(([x, h], k) => spruce(cold, { x, high: h * between(d, 0.9, 1.1), colour: '#3a6070', far, n: n0++, lift: lift + k * 0.005, y: y(x) - 0.015 }));
    // Northern lights: curtains of rays that lie on each other, the brightest at their hem.
    const curtain = (high: number, colour: string, dim: number, lift: number): Card => {
      const hem = (t: number) => 0.62 + 0.06 * Math.sin(t * 8 + side) + 0.1 * t * side - 0.05 * side;
      const ray = (t: number, n: number) => (0.6 + 0.24 * Math.sin(t * 13 + 1) * Math.sin(t * 29) + (n % 2 ? 0.07 : 0)) * Math.sin(Math.PI * t) ** 0.7;
      return card({ ring: [...line(64, (t, n) => [-0.82 + 1.64 * t + 0.03 * Math.sin(t * 16), hem(t) + high * ray(t, n) + 0.002] as Point), ...line(48, (t) => [0.82 - 1.64 * t, hem(1 - t)] as Point)] }, { top: blend(colour, mood.top, dim), glow: 0.8 }, lift, { thick: 0.002, move: drift(1, 0.02, 9) });
    };
    const north = mood.time === 'night' && mood.weather === 'clear';
    // Not every night has them: every other winter does (which one is read from the hills, so that no die is thrown for it).
    const lights = north && Math.floor(Math.abs(y1(0.31)) * 1e5) % 2 === 0 ? ([[0.56, '#6a6fe0', 0.62], [0.42, '#3fa9c9', 0.5], [0.29, '#45d6a4', 0.36], [0.16, '#7df0a8', 0.18], [0.045, '#e2ffe0', 0]] as const).map(([high, colour, dim], n) => curtain(high, colour, dim, 0.0165 + n * 0.0017)) : [];
    const birch = -side * 0.8;
    return {
      layers: [
        heaven(making, { clouds: north ? 0 : mood.weather === 'clear' ? 1 : 3, more: [...lights, ...mountain(d, mood, -side * 0.42, 0.66, 0.48, '#8aa5c4', 0.68, 0.036), ...mountain(d, mood, side * 0.34, 0.54, 0.56, '#8aa5c4', 0.74, 0.05), card(treeline(d, rolling(d, 0.24, 0.34, 1.1), 'fir', 0.07), mood.bare('#7d9ab4', 0.6, { high: 0.4 }), 0.062)] }),
        upright(-0.5, [...group([[side * 0.3, 0.24], [side * 0.42, 0.3], [side * 0.56, 0.26], [-side * 0.68, 0.24], [-side * 0.8, 0.3], [-side * 0.36, 0.2]], y1, 0.4, 0), card(land(HALF, y1), white(0.42), 0.034), card(land(HALF, (x) => y1(x) * 0.72 + 0.012 * Math.sin(x * 7)), white(0.3), 0.04)]),
        upright(-0.33, [...group([[side * 0.6, 0.46], [side * 0.76, 0.6], [-side * 0.62, 0.42], [-side * 0.76, 0.32], [side * 0.46, 0.3]], y2, 0.2, 0), card(land(HALF, y2), white(0.2), 0.032)]),
        upright(-0.06, [...group([[side * 0.82, 0.66], [side * 0.66, 0.42], [-side * 0.86, 0.46]], () => 0.02, 0.05, 0), card(banks(d, 0.12, 0.34, 0), white(0.06), 0.022), ...stones(cold, [[-side * 0.62, 0.16, 0.09]], '#7f8796', 0.06, 0.028)]),
        sheet(0.5, [
          ...bare(cold, { x: birch * 1.02, high: 0.44, colour: '', far: 0, n: 40, bark: '#54464f' }), card(banks(d, 0.13, 0.36, 0, 1.6), white(0, { low: snowy(mood).low, top: blend(snowy(mood).top, snowy(mood).low!, 0.45) }), 0.012),
          card([[-side * 0.62, 0.11], [side * 0.7, 0.14], [side * 0.8, 0.1]].flatMap(([x, h]) => blades(d, x, 0.03, h, h * 0.5, 7)), mood.bare('#b0925e'), 0.02, { move: sway(0, 1, 0.006), thick: 0.004 }),
          // A sprig with red berries.
          card([strip([[side * 0.88, 0.03], [side * 0.86, 0.16], [side * 0.8, 0.24]], 0.01, 0.004), strip([[side * 0.865, 0.13], [side * 0.92, 0.2]], 0.007, 0.003), strip([[side * 0.84, 0.19], [side * 0.77, 0.17]], 0.006, 0.003)], mood.bare('#54464f'), 0.0225, { part: 'berries' }), card([[0.8, 0.245], [0.915, 0.205], [0.77, 0.165], [0.845, 0.2], [0.87, 0.15], [0.895, 0.18]].map(([x, y]) => round(side * x, y, 0.0125)), mood.bare('#b83a34'), 0.027, { part: 'berries', thick: 0.004 }),
          card(banks(d, 0.07, 0.42, 0, 1.2), white(0), 0.034),
        ]),
      ],
      // A frozen pond, blown clean, and the way somebody went.
      ground: { colour: snowy(mood).top, far: snowy(mood, 0.25).low!, drawn: 'snow', snowed: true, flat: [{ colour: blend(snowy(mood).low!, water(mood, 0.6), 0.35), shapes: [{ ring: line(40, (t2) => { const g = t2 * Math.PI * 2; const q = 1 + 0.08 * Math.sin(g * 3 + side) + 0.05 * Math.sin(g * 5); return [-side * 0.36 + 0.33 * q * Math.cos(g), 0.02 + 0.12 * q * Math.sin(g)] as Point; }).slice(0, -1) }] }, { colour: blend(snowy(mood).top, water(mood, 0.8), 0.4), shapes: times(7, (n) => strip([[-side * 0.36 - 0.2 + n * 0.05, 0.08 - (n % 3) * 0.05], [-side * 0.36 - 0.08 + n * 0.05, 0.06 - (n % 3) * 0.05]], 0.008, 0.003)) }, ...steps(d, mood)] },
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
    const own = '#3aa0a8';
    const sand = '#f0d6a2';
    const mound = (wide: number, high: number, cx = x): Outline => ({ ring: [...line(24, (t) => [cx + (2 * t - 1) * wide, 0.005 + high * Math.sin(Math.PI * t) ** 0.8] as Point)] });
    const root = side * 0.76;
    const sky = heaven(making, { more: gulls(d, mood, side) });
    sky.cards.push(card({ ring: [[0.4, 0.24], [0.46, 0.3], [0.54, 0.33], [0.6, 0.41], [0.65, 0.39], [0.74, 0.31], [0.88, 0.24]].map(([a, b]) => [a * side, b] as const) }, mood.tone('#5a8f8c', 0.76, { high: 0.45 }), 0.036), card({ ring: [[0.64, 0.24], [0.72, 0.29], [0.79, 0.34], [0.84, 0.3], [0.92, 0.24]].map(([a, b]) => [a * side, b] as const) }, mood.tone('#4a8078', 0.62, { high: 0.4 }), 0.041), ...horizon(making, 0.26, sunIn(sky), 0.046, own));
    // The hill of the island: woods in the light on one side and dark on the other.
    const hill = (from: number, to: number, h: number) => line(26, (t): Point => { const u = from + (to - from) * t; return [x + u * 0.3, 0.05 + h * Math.max(0, Math.cos((u * Math.PI) / 2)) ** 1.25 + 0.012 * Math.abs(Math.sin(u * 14))]; });
    return {
      layers: [
        sky,
        upright(-0.5, swell(making, { high: 0.05, long: 0.21, foot: 0.09, far: 0.66, own })),
        upright(-0.4, [
          card({ ring: hill(-1, 1, 0.42) }, mood.tone('#4a8258', 0.3, { high: 0.45 }), 0, { part: 'hill' }), card({ ring: [...hill(-1, 0.06, 0.4), [x + 0.05, 0.3], [x - 0.02, 0.2], [x + 0.04, 0.05]] }, mood.tone('#7fae66', 0.28, { high: 0.45 }), 0.005, { part: 'hill' }), card(times(7, (n) => crown(d, x - 0.2 + n * 0.055, 0.1 + 0.05 * (n % 3), 0.045, 0.03, 7)), mood.tone('#3a7350', 0.28, { high: 0.3 }), 0.009, { part: 'hill' }),
          ...palm(d, mood, x + 0.24 * side, 0.56, 0.16 * side, 0.16, 1, 0.014), ...palm(d, mood, x - 0.22 * side, 0.5, -0.14 * side, 0.18, 2, 0.017), ...palm(d, mood, x + 0.12 * side, 0.4, 0.1 * side, 0.18, 4, 0.02),
          ...bush(making, times(6, (n) => [x - 0.22 + n * 0.09, 0.07, 0.055]), '#5f9a55', 0.18, 0.042), card(mound(0.44, 0.09), mood.tone('#f0d79f', 0.12, { high: 0.1 }), 0.054),
        ]),
        upright(-0.3, swell(making, { high: 0.045, long: 0.27, foot: 0.02, far: 0.5, way: -1, own, n: 1 })),
        upright(-0.02, [...palm(d, mood, root, 0.82, -0.16 * side, 0.02, 3, 0, '#3a8056'), ...palm(d, mood, root + side * 0.1, 0.54, 0.06 * side, 0.04, 5, 0.004, '#4a8f5c'), card(banks(d, 0.07, 0.44, 0, 1.4).slice(side > 0 ? 1 : 0, side > 0 ? 2 : 1), mood.tone('#f3dcab', 0.02, { high: 0.1 }), 0.03), ...stones(making, [[side * 0.86, 0.16, 0.13], [side * 0.6, 0.12, 0.06]], '#9a8c80', 0.04, 0.036), ...ferns(making, [[side * 0.7, 0.01, 0.13], [side * 0.9, 0.02, 0.15]], '#5c9a52', 0.04, 0.05)]),
        sheet(0.5, [
          card(banks(d, 0.12, 0.4, 0, 1.6), mood.tone('#e0bd80', 0, { high: 0.14 }), 0), card([[side * 0.76, 0.17], [side * 0.86, 0.22], [-side * 0.84, 0.15], [side * 0.66, 0.12]].flatMap(([p, h]) => blades(d, p, 0.03, h, h * 0.6, 9)), mood.tone('#5c9152'), 0.008, { move: sway(0, 1, 0.006) }), card(banks(d, 0.06, 0.34, 0, 1.2), mood.tone(sand, 0, { high: 0.1 }), 0.016),
          // A shell, a coconut and two stars that the sea has left.
          card([{ ring: star(side * 0.5, 0.035, 0.03, 5, 0.45) }, { ring: star(-side * 0.56, 0.026, 0.02, 5, 0.45) }], mood.bare('#d8694c'), 0.022, { part: 'star' }), card(soft([[-side * 0.72 - 0.045, 0.012], [-side * 0.72 - 0.05, 0.05], [-side * 0.72 - 0.022, 0.078], [-side * 0.72 + 0.022, 0.078], [-side * 0.72 + 0.05, 0.05], [-side * 0.72 + 0.045, 0.012], [-side * 0.72, 0.003]], 4), mood.bare('#f0c9b4'), 0.022, { part: 'shell' }), card([-0.026, -0.009, 0.009, 0.026].map((a) => strip([[-side * 0.72 + a * 0.35, 0.01], [-side * 0.72 + a * 1.2, 0.07]], 0.004, 0.005)), mood.bare('#c98a74'), 0.027, { part: 'shell', thick: 0.002 }),
          card(round(side * 0.62, 0.032, 0.032, 0.9), mood.bare('#7a5236'), 0.024, { part: 'nut' }), card([[-0.008, 0.045], [0.008, 0.047], [0, 0.034]].map(([a, b]) => round(side * 0.62 + a, b, 0.004)), mood.bare('#3f2a20'), 0.029, { part: 'nut', thick: 0.002 }),
        ]),
      ],
      ground: { colour: mood.tone(sand).top, far: mood.tone(sand, 0.1).top, drawn: 'sand', flat: [patches(d, mood.tone('#f8e6bc').top, 6, 0.2, 0.2), ...tide(d, mood, -0.08, mood.tone(sand).top, own, -side * 0.1), strewn(d, mood.bare('#fbf3e4').top, 16, 0.009, 0, 0.18), strewn(d, mood.bare('#d08a6a').top, 10, 0.008, 0, 0.18)] },
      rows: room({ back: { z: -0.3, on: (p) => (Math.abs(p - x) < 0.4 ? 0.07 : 0.02), far: 0.2 }, middle: { z: -0.12, on: () => 0.01, far: 0.1 }, front: { z: 0.33 } }),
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
    const cracks = (high: number, wide: number, tone: Tone, lift: number): Card => card(times(8, (n) => {
      const g = Math.PI * (0.05 + 0.9 * ((n + between(d, 0.2, 0.8)) / 8));
      const [r, long, bow] = [between(d, 0.35, 0.8), between(d, 0.2, 0.36), between(d, -0.02, 0.02)];
      const [x, y] = [(wide + (HALF - wide) * r) * Math.cos(g) * 0.92, 0.7 + (high * 0.92 - 0.7) * r * Math.sin(g) - 0.55 * (1 - Math.sin(g))];
      return strip(line(5, (t) => [Math.max(-0.92, Math.min(0.92, x + (t - 0.5) * long)), y - 0.1 * (t - 0.5) * Math.cos(g) + bow * Math.sin(t * 6)] as Point), 0.012, 0.002, 3);
    }), tone, lift, { thick: 0.003 });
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
          card(round(side * 0.16, 0.43, 0.068), { top: mood.sun, glow: 1.3 }, 0.024, { part: 'sun', shine: { at: [side * 0.12, 0.42], wide: 1.1, much: 0.6, colour: mood.sun } }), card(land(HALF * 0.7, rolling(d, 0.36, 0.5, 1.6)), mood.tone('#86a8b0', 0.6, { high: 0.5 }), 0.034), card(treeline(d, rolling(d, 0.24, 0.34, 1.4), 'fir', 0.07), mood.tone('#5f8f7c', 0.45, { high: 0.4 }), 0.042), card(treeline(d, (x) => 0.1 + 0.4 * Math.max(0, -x * side - 0.02), 'fir', 0.12), mood.tone('#3f6f5c', 0.28, { high: 0.4 }), 0.052),
        ]),
        upright(-0.5, [card(wall(1.17, 0.42, 0.72, side * 0.08), mood.tone(stone, 0.4, { high: 1 }), 0), cracks(1.17, 0.42, mood.tone(blend(stone, '#241a30', 0.3), 0.36), 0.006), card([-0.2, -0.06, 0.13, 0.24].flatMap((x, n) => { const [p, y] = [side * 0.08 + x, 0.74 - 0.5 * x * x]; const long = between(d, 0.14, 0.3); return [strip([[p, y], [p + 0.012, y - long / 2], [p - 0.006, y - long]], 0.01, 0.005), ...times(5, (k) => leaf(p, y - (long * (k + 0.7)) / 5.4, 0.045, 0.024, k % 2 ? -0.6 : -2.5 + n * 0.05))]; }), mood.tone('#5a8f52', 0.28), 0.014, { part: 'ivy', move: sway(0, 1, 0.01, 0.8) })]),
        upright(-0.38, [card(wall(1.06, 0.6, 0.74, side * 0.03), mood.tone(blend(stone, '#241a30', 0.14), 0.22, { high: 0.9 }), 0), cracks(1.06, 0.6, mood.tone(blend(stone, '#241a30', 0.42), 0.2), 0.006), card(spikes([[-0.46, 0.18, 0.07], [0.36, 0.1, 0.06], [0.48, 0.22, 0.08]]), mood.tone(stone, 0.24, { high: 0.2 }), 0.012), ...[[-0.16, 0.42, 0.06], [0.08, 0.36, 0.045]].map(([x, y, s], n) => card(moved([{ ring: [[0, 0.16], [0.1, 0.34], [0.16, 0.14], [0.5, 0.42], [1, 0.3], [0.8, -0.02], [0.6, 0.06], [0.42, -0.14], [0.24, 0], [0, -0.3], [-0.24, 0], [-0.42, -0.14], [-0.6, 0.06], [-0.8, -0.02], [-1, 0.3], [-0.5, 0.42], [-0.16, 0.14], [-0.1, 0.34]] }], x * side, y, s), mood.tone('#2c2230', 0.05), 0.02 + n * 0.006, { part: `bat${n}`, move: { how: 'flap', far: 0.3, takes: 2 + n * 0.6, about: [x * side, y], after: n } }))]),
        upright(-0.24, [card(wall(0.9, 0.74, 0.7, 0), mood.tone(blend(stone, '#241a30', 0.3), 0.08, { high: 0.8 }), 0), cracks(0.9, 0.74, mood.tone(blend(stone, '#241a30', 0.55), 0.06), 0.006), card(g2[0], { ...mood.tone(spark, 0.05), glow: 0.7 }, 0.012, { part: 'gems2', shine: { at: [side * 0.52, 0.08], wide: 0.6, much: 0.4, colour: spark } }), card(g2[1], { ...mood.tone(blend(spark, '#274a78', 0.45), 0.05), glow: 0.5 }, 0.018, { part: 'gems2' })]),
        upright(0.06, [card([...spikes([[side * 0.82, 0.5, 0.11], [side * 0.68, 0.24, 0.09], [-side * 0.86, 0.36, 0.07]]), ...banks(d, 0.1, 0.5, 0)], mood.tone(blend(stone, '#241a30', 0.4), 0, { high: 0.5 }), 0), card(spikes([[side * 0.8, 0.44, 0.045], [side * 0.665, 0.19, 0.04], [-side * 0.87, 0.31, 0.03]]), mood.tone(blend(stone, '#cbb8c8', 0.12), 0, { high: 0.5 }), 0.006, { thick: 0.004 }), card(g1[0], { ...mood.tone(spark), glow: 0.8 }, 0.014, { part: 'gems1', shine: { at: [gx, 0.12], wide: 1, much: 0.5, colour: spark } }), card(g1[1], { ...mood.tone(blend(spark, '#274a78', 0.45)), glow: 0.55 }, 0.02, { part: 'gems1' })]),
        sheet(0.5, [card([...banks(d, 0.14, 0.42, 0, 1.6), ...spikes([[-0.82, 0.26, 0.1], [-0.64, 0.13, 0.08], [0.7, 0.14, 0.08], [0.84, 0.3, 0.09]])], mood.tone(blend(stone, '#1c1428', 0.6), 0, { high: 0.3 }), 0), card(spikes([[-0.835, 0.21, 0.04], [-0.65, 0.09, 0.034], [0.69, 0.1, 0.034], [0.825, 0.25, 0.036]]), mood.tone(blend(stone, '#1c1428', 0.3), 0, { high: 0.3 }), 0.006, { thick: 0.004 }),
          // Toadstools that shine by themselves.
          card([[side * 0.6, 0.06], [side * 0.65, 0.09], [side * 0.53, 0.04], [-side * 0.74, 0.07]].map(([x, h]) => strip([[x, 0], [x + 0.004, h]], 0.016, 0.012)), mood.bare('#d9cfc4'), 0.012, { part: 'glow' }), card([[side * 0.6, 0.06], [side * 0.65, 0.09], [side * 0.53, 0.04], [-side * 0.74, 0.07]].map(([x, h]) => ({ ring: line(12, (t) => [x + 0.004 + 0.036 * Math.cos(t * Math.PI), h - 0.004 + 0.034 * Math.sin(t * Math.PI)] as Point) })), { ...mood.tone(blend(spark, '#ffffff', 0.2)), glow: 0.9 }, 0.017, { part: 'glow', shine: { at: [side * 0.6, 0.07], wide: 0.5, much: 0.4, colour: spark } }), card(banks(d, 0.05, 0.46, 0), mood.tone(blend(stone, '#1c1428', 0.42), 0, { high: 0.1 }), 0.023)]),
      ],
      ground: { colour: mood.tone(blend(stone, '#241a30', 0.15)).top, far: mood.tone(blend(stone, '#e8d6b8', 0.2), 0.3).top, drawn: 'sand', flat: [patches(d, mood.tone(blend(stone, '#cbb8c8', 0.18)).top, 9, 0.18), ...[1, 0.72].map((q, n) => ({ colour: mood.tone(blend(stone, '#e8d6b8', 0.2 + n * 0.16), 0.15).top, shapes: [{ ring: line(30, (t) => { const g = t * Math.PI * 2; return [side * 0.05 + 0.36 * q * Math.cos(g) * (1 + 0.1 * Math.sin(g * 3)), -0.3 + 0.36 * q * Math.sin(g)] as Point; }).slice(0, -1) }] })), ...puddles(d, { ...mood, low: blend(stone, mood.low, 0.6), top: blend(stone, mood.top, 0.5) }), strewn(d, mood.tone(blend(stone, '#241a30', 0.4)).top, 26, 0.014), strewn(d, blend(mood.tone(stone).top, spark, 0.6), 14, 0.009)] },
      rows: room({ back: { z: -0.31, on: () => 0.01, far: 0.2 }, middle: { z: -0.05, taken: [[-0.95, -0.78], [0.78, 0.95]] }, air: { z: -0.3, on: () => 0.46 } }),
      fire: { at: [gx * 0.9, 0.2, 0.32], colour: spark, much: 0.8 },
    };
  },
};
/** The same without anything that shines: where animals live, or people of long ago. */
const den: Place = {
  ...cave,
  when: 'inside a plain cave of bare rock, closed all round: the den of wolves or a bear, a shelter from the rain, people of the stone age, a hermit (The Jungle Book); for a mine or a dragon with crystals take "cave"',
  make: (making) => {
    const made = cave.make(making);
    // The far end is closed: whoever wants to come in has to come past the front.
    return { ...made, layers: made.layers.map((l, n) => ({ ...l, cards: (n ? l.cards : l.cards.slice(0, 1).map((c) => ({ ...c, tone: { top: '#2a2028', low: '#43313a', high: 0.8 } }))).filter((c) => !/^(gems|glow)/.test(c.part ?? '')) })), fire: { at: [0.1, 0.7, 0.1], colour: '#ffd9a0', much: 1.1 } };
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
          card(land(HALF * 0.98, rolling(d, 0.5, 0.74, 1.4)), wet('#3f7f92', 0.86, 0.8), 0.03), card(land(HALF * 0.98, rolling(d, 0.34, 0.5, 1.8)), wet('#3f7f92', 0.7, 0.6), 0.038), card(land(HALF * 0.98, rolling(d, 0.2, 0.32, 2)), wet('#3f7f86', 0.54, 0.5), 0.045),
          card(shoal(side * 0.3, 0.72, 9, 0.042, side), wet('#35708c', 0.36), 0.05, { part: 'shoal', move: drift(2, 0.06, 11) }),
        ]),
        upright(-0.45, [kelp(side * 0.8, 0.86, 1, '#4a8f6c', 0.42, 0), kelp(side * 0.66, 0.66, 2, '#4a8f6c', 0.46, 0.006), kelp(-side * 0.82, 0.7, 3, '#4a8f6c', 0.44, 0.003), card([crown(d, -side * 0.6, 0.14, 0.16, 0.16), crown(d, side * 0.44, 0.1, 0.13, 0.12)], wet('#c9708f', 0.34), 0.012), card(land(HALF, rolling(d, 0.08, 0.17)), wet('#b9b08a', 0.5), 0.022)]),
        upright(-0.28, [
          ...(jelly ? [card([soft([[jx - 0.09, 0.52], [jx - 0.075, 0.6], [jx, 0.645], [jx + 0.075, 0.6], [jx + 0.09, 0.52], [jx + 0.045, 0.535], [jx, 0.52], [jx - 0.045, 0.535]]), ...times(6, (n) => { const p = jx - 0.06 + n * 0.024; return strip([[p, 0.54], [p + 0.014, 0.46], [p - 0.012, 0.38], [p + 0.008, 0.29 + 0.03 * (n % 3)]], 0.011, 0.003); })], { ...wet('#f6b7c8', 0.05), glow: 0.9 }, 0, { part: 'jelly', move: { how: 'bob', far: 0.035, takes: 7 }, shine: { at: [jx, 0.56], wide: 0.7, much: 0.5, colour: '#ff9fc0' } })] : []),
          card(shoal(side * 0.42, 0.52, 6, 0.05, -side), wet('#f0a04a', 0.1), 0.01, { part: 'shoal2', move: drift(3, 0.05, 8) }),
          card([...fork(-side * 0.7, 0.02, 0.13, 1.6, 0.034, 3), ...fork(side * 0.62, 0.02, 0.1, 1.5, 0.028, 3)], { ...wet('#e2604a', 0.1, 0.4), glow: lit }, 0.016, { part: 'coral' }), card(land(HALF, rolling(d, 0.03, 0.08)), wet('#d2c391', 0.26), 0.026),
        ]),
        upright(0.03, [
          kelp(side * 0.82, 0.62, 4, '#2f7a5c', 0.06, 0), kelp(side * 0.73, 0.46, 5, '#4f9460', 0.04, 0.008), card(fan, { ...wet('#e8904a', 0.02), glow: lit }, 0.012, { part: 'fan', move: sway(-side * 0.72, 2, 0.02) }), card(vases, { ...wet('#c9618a', 0.04, 0.2), glow: lit }, 0.02, { part: 'vases' }), card(banks(d, 0.07, 0.4, 0), wet('#e2cf98', 0.06), 0.028),
        ]),
        sheet(0.49, [
          card([...fork(side * 0.74, 0.02, 0.085, 1.7, 0.026, 3), ...fork(-side * 0.84, 0.02, 0.06, 1.5, 0.022, 2)], { ...wet('#d84f6c'), glow: lit * 1.4 }, 0, { part: 'coral2' }), card([crown(d, -side * 0.7, 0.05, 0.1, 0.1, 9), crown(d, side * 0.88, 0.04, 0.06, 0.07, 7)], { ...wet('#8a62a0'), glow: lit }, 0.01),
          card([crown(d, -side * 0.72, 0.075, 0.06, 0.05, 8), crown(d, side * 0.87, 0.06, 0.035, 0.035, 7)], { ...wet('#b98fc4'), glow: lit }, 0.014, { thick: 0.004 }), card(beds(d, 0.5, 0.88, 4, 0.02).flatMap(([x, y]) => blades(d, x, y, 0.15, 0.05, 6, 0.012)), wet('#4f9a6c', 0, 0.2), 0.0175, { move: sway(0, 2, 0.03) }), card(banks(d, 0.08, 0.42, 0), wet('#d9c48e', 0, 0.12), 0.021), card(banks(d, 0.04, 0.36, 0, 1.1), wet('#f0dfae', 0, 0.1), 0.026), card([{ ring: star(-side * 0.44, 0.03, 0.03, 5, 0.45) }], wet('#e87a4a'), 0.032, { part: 'star' }),
        ]),
      ],
      ground: {
        colour: wet('#e4d29c').top, far: wet('#c9bf90', 0.36).top, drawn: 'sand',
        // The light comes down through the waves as a net.
        flat: [patches(d, wet('#cdbb86').top, 7, 0.16), { colour: blend(wet('#f6e8bc').top, top, 0.3), shapes: times(26, (n) => { const [cx, cz, r] = [-0.84 + ((n * 0.618) % 1) * 1.68, -0.55 + n * 0.046, between(d, 0.07, 0.13)]; const ring = (q: number) => line(7, (t, k) => [cx + r * q * (1 + 0.24 * Math.sin(k * 2.4 + n)) * Math.cos(t * 2 * Math.PI), cz + r * 0.62 * q * (1 + 0.2 * Math.sin(k * 1.7 + n)) * Math.sin(t * 2 * Math.PI)] as Point).slice(0, -1); return { ring: ring(1), holes: [ring(0.8)] }; }) }, strewn(d, wet('#fbf0dc').top, 18, 0.011), strewn(d, wet('#c98a86').top, 10, 0.012)],
      },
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
        heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, more: [card(land(HALF * 0.98, rolling(d, 0.42, 0.56, 1)), mood.tone('#7f8fae', 0.86, { high: 0.6 }), 0.036), card(land(HALF * 0.98, rolling(d, 0.32, 0.46, 1.2)), mood.tone('#75789c', 0.74, { high: 0.5 }), 0.043), card(land(HALF * 0.98, rolling(d, 0.24, 0.34, 1.4)), mood.tone('#7d7490', 0.6, { high: 0.4 }), 0.051)] }),
        upright(-0.48, [card(rocks, mood.tone('#655f70', 0.34, { high: 0.6 }), 0, { part: 'tor' }), card(land(HALF, high), earth(mood, '#77805e', 0.42, { high: 0.45 }), 0.012)]),
        upright(-0.37, [
          ...(mood.weather === 'storm' ? [] : [smoke(mood, home - 0.05, heather(home) + 0.13, 0.2, 0)]),
          card([{ ring: box(home, heather(home) - 0.03, 0.17, 0.1) }, { ring: box(home - 0.05, heather(home) + 0.08, 0.026, 0.06) }, { ring: box(home + 0.066, heather(home) + 0.08, 0.026, 0.05) }], mood.bare('#7d7683', 0.2), 0.006, { part: 'home' }),
          card({ ring: [[home - 0.1, heather(home) + 0.065], [home - 0.07, heather(home) + 0.115], [home + 0.07, heather(home) + 0.115], [home + 0.1, heather(home) + 0.065]] }, mood.tone('#453e4e', 0.2), 0.012, { part: 'home' }),
          pane(mood, [-0.045, 0.055].map((x) => ({ ring: box(home + x, heather(home) + 0.015, 0.026, 0.032) })), 0.015, [home, heather(home) + 0.03], 0.3, 0.5),
          card(land(HALF, heather), earth(mood, heath, 0.24, { high: 0.32 }), 0.02), card(road, mood.tone('#dcc9a4', 0.2, { high: 0.02 }), 0.028, { thick: 0.004 }), ...(misty ? [mist(0.14, 1, 0.04)] : []),
        ]),
        upright(-0.21, [
          card(meadow(d, (x) => 0.02 + 0.03 * Math.abs(x + side * 0.3), 0.026, 130), earth(mood, '#84854f', 0.2, { high: 0.1 }), 0.012),
          card(cushions.map(([x, r]) => crown(d, x, 0.04, r, r * 0.75, 9)), mood.tone(blend(heath, '#4a2c50', 0.25), 0.1, { high: 0.12 }), 0.02), card(cushions.flatMap(([x, r]) => [crown(d, x - r * 0.25, 0.04 + r * 0.3, r * 0.55, r * 0.36, 7), crown(d, x + r * 0.45, 0.04 + r * 0.12, r * 0.34, r * 0.24, 6)]), mood.tone(blend(heath, '#f09ac0', 0.45), 0.1, { high: 0.1 }), 0.028),
        ]),
        upright(0, [card(bare, mood.bare('#352b33', 0.03, { high: 0.7 }), 0, { part: 'thorn', move: sway(t, 1, 0.012) }), ...stones(making, [[side * 0.6, 0.1, 0.26], [side * 0.73, 0.13, 0.42], [side * 0.86, 0.12, 0.3]], '#928d98', 0.05, 0.004, '#8a8f52'), card(banks(d, 0.07, 0.36, 0.034), earth(mood, '#75763f', 0.06, { high: 0.1 }), 0.02), ...bush(making, [[side * 0.54, 0.01, 0.05], [-side * 0.52, 0.01, 0.06], [-side * 0.86, 0.02, 0.08]], blend(heath, '#5a3a5c', 0.2), 0.06, 0.026), ...(mood.dark > 0.9 && !mood.falls ? [wisp(-side * 0.26, 0.1, 0), wisp(side * 0.2, 0.16, 1), wisp(side * 0.42, 0.08, 2)] : [])]),
        sheet(0.49, [
          ...bush(making, [[-side * 0.84, 0.02, 0.1], [-side * 0.66, 0.01, 0.065], [side * 0.88, 0.02, 0.08]], blend(heath, '#4a2c50', 0.15), 0, 0.006),
          card(times(8, (n) => { const x = (n % 2 ? 1 : -1) * (0.86 - n * 0.045); return tuft(d, x, 0.03, between(d, 0.14, 0.24), 0.13, 8); }), mood.tone('#a8965a', 0, { high: 0.2 }), 0, { move: sway(0, 2, 0.008) }), card(banks(d, 0.09, 0.44, 0.03), earth(mood, '#5f5f38', 0, { high: 0.12 }), 0.0185), ...stones(making, [[side * 0.66, 0.17, 0.085], [-side * 0.54, 0.09, 0.04]], '#8f8a94', 0, 0.034, '#8a8f52'), card(banks(d, 0.045, 0.38, 0.026), earth(mood, '#7f8048', 0, { high: 0.08 }), 0.046),
          ...bloom(making, beds(d, 0.46, 0.9, 8, 0.03), [0.07, 0.14], 0.019, 'bell', blend(heath, '#e090b8', 0.5), '#6b6f44', 0, 0.024),
        ]),
      ],
      ground: { colour: mood.tone('#80804c').top, far: mood.tone('#8f7f74', 0.3).top, drawn: 'grass', flat: [patches(d, mood.tone('#989656').top, 8, 0.17), patches(d, mood.tone(blend(heath, '#8a6a7a', 0.3)).top, 9, 0.1), trail(d, side, mood.tone('#cdb98f', 0.06).top, 0.24, home * 0.8), { colour: water(mood, 0.3), shapes: [{ ring: circle(-side * 0.32, 0.12, 0.17, 28, 0.36) }] }, { colour: water(mood, 0.62), shapes: [{ ring: circle(-side * 0.34, 0.1, 0.11, 20, 0.16) }] }, strewn(d, mood.bare(blend(heath, '#e8a8c8', 0.5)).top, 30, 0.0085)] },
      rows: room({ back: { z: -0.29, on: () => 0.02, far: 0.22 }, middle: { taken: [beside(-side, 0.56, 0.8), beside(side, 0.66, 0.95)] } }),
    };
  },
};

/** What the hour and the weather do to all of them: snow on the ground with somebody's steps in it, puddles, fog between the trees. */
export const outside = (place: Place): Place => place.inside ? place : {
  ...place,
  make: (given) => {
    const { d } = given;
    const making = { ...given, mood: atHour(given.mood) };
    const { mood } = making;
    const made = place.make(making);
    const { ground } = made;
    const { weather } = mood;
    const dry = ground.drawn !== 'waves' && ground.drawn !== 'boards';
    if (weather === 'snow' && ground.drawn !== 'waves' && !ground.snowed) made.ground = { colour: snowy(mood).top, far: snowy(mood, 0.3).low!, drawn: 'snow', flat: dry ? steps(d, mood) : [], snowed: true };
    if ((weather === 'rain' || weather === 'storm') && dry) made.ground = { ...ground, flat: [...(ground.flat ?? []), ...puddles(d, mood)] };
    // It lies between the sheets, thinner the nearer it is.
    if (weather === 'fog') made.layers = made.layers.map((l, n) => {
      const top = Math.max(...l.cards.map((c) => c.lift ?? 0));
      return l.z > -0.55 && l.z < -0.3 ? { ...l, cards: [...l.cards, fog(making, l.z < -0.42 ? 0.24 : 0.13, top + 0.012, n)] } : l.z < 0.1 && l.z > -0.55 ? { ...l, cards: [...l.cards, mist(making, 0.13, top + 0.014, n, 0.06)] } : l;
    });
    return made;
  },
};

const ALL: Record<string, Place> = { sea, forest, coast, river, wood, jungle, mountains, desert, savanna, karoo, farm, 'cape farm': capeFarm, garden, snowfield, island, cave, den, underwater, moor, 'ship’s deck': deck, 'open sea': openSea, 'sea of long ago': oldSea, veld, 'old veld': oldVeld };
export const NATURE = Object.fromEntries(Object.entries(ALL).map(([name, place]) => [name, outside(place)]));
