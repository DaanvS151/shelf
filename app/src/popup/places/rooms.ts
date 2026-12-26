/** More rooms: bare ones, dark ones and strange ones. They are made with the same scissors as those in inside.ts. */
import { blend, shift } from '../colour';
import { arch, between, box, circle, hills, line, star, type Dice } from '../draw';
import type { Outline, Ring } from '../cut';
import { moodOf, type Time } from '../mood';
import type { Card, Setting } from '../scene';
import { HALF, type Place } from './common';
import { many, pick, rect, mirror, both, moved, flow, soft, turned, ribbon, bounds, grown, within, frame, around, band, curtain, flame, frond, leaf, stand, room, type Point, type Shape, type High, type Rect, type Tools } from './room';

// ---- What stands about in more than one of them ----

/** A line that wanders, with a branch here and there: old plaster. */
export const crack = (d: Dice, x: number, y: number, long: number, way: number, wide = 0.007): Ring[] => {
  let [a, b, w] = [x, y, way];
  const points: Point[] = [[a, b]];
  const more: Ring[] = [];
  for (let n = 0; n < 7; n++) {
    w = way + between(d, -0.8, 0.8);
    a += (Math.cos(w) * long) / 7;
    b += (Math.sin(w) * long) / 7;
    points.push([a, b]);
    if (n === 2 || n === 4) { const v = way + (n === 2 ? 1 : -0.9); more.push(ribbon([[a, b], [a + Math.cos(v) * long * 0.12, b + Math.sin(v) * long * 0.12], [a + Math.cos(v + 0.5) * long * 0.2, b + Math.sin(v + 0.5) * long * 0.2]], wide * 0.7, 0.001)); }
  }
  return [ribbon(points, wide, 0.0015), ...more];
};
/** Where the plaster came off: its edge, and the bricks one sees there. */
export const bare = (d: Dice, x: number, y: number, w: number, h: number): { edge: Ring; rim: Ring; bricks: Ring[] } => {
  const at = many(11, (n) => { const a = (n / 11) * Math.PI * 2; const r = between(d, 0.72, 1.1); return [x + (w / 2) * r * Math.cos(a), y + (h / 2) * r * Math.sin(a)] as Point; });
  const edge = soft(at, 2);
  const [bw, bh] = [0.062, 0.03];
  const inside = ([p, q]: Point) => edge.reduce((is, [ax, ay], n) => { const [bx, by] = edge[(n + 1) % edge.length]; return (ay > q) !== (by > q) && p < ((bx - ax) * (q - ay)) / (by - ay) + ax ? !is : is; }, false);
  const bricks: Ring[] = [];
  for (let r = -6; r <= 6; r++) for (let c = -5; c <= 5; c++) {
    const [bx, by] = [x + c * bw + (r % 2 ? bw / 2 : 0), y + r * bh];
    const all: Ring = rect(bx - bw / 2 + 0.003, by - bh / 2 + 0.003, bx + bw / 2 - 0.003, by + bh / 2 - 0.003);
    const [l, m] = [all.filter((p) => inside(p)).length, inside([bx, by])];
    if (l === 4) bricks.push(all);
    else if (l >= 2 && m) { const half = inside([bx - bw * 0.3, by]) ? rect(bx - bw / 2 + 0.003, by - bh / 2 + 0.003, bx + bw * 0.08, by + bh / 2 - 0.003) : rect(bx - bw * 0.08, by - bh / 2 + 0.003, bx + bw / 2 - 0.003, by + bh / 2 - 0.003); if (half.every((p) => inside(p))) bricks.push(half); }
  }
  return { edge, rim: grown(edge, 0.009), bricks };
};
/** An iron bedstead from the side, its two ends a little turned towards us. */
const ironBed = (k: Tools, x: number, wide: number, lift: number, { iron = '#3a3a40', blanket = '#4f6b7d', stripe = '#c9a860', patch = '#a5523f' } = {}): Card[] => {
  const { card } = k;
  const [l, r, part] = [x - wide / 2, x + wide / 2, `bed${x}`];
  const end = (at: number, w: number, high: number): Shape[] => [{ ring: arch(at, 0, w, high, 14), holes: [arch(at, 0.0005, w - 0.026, high - 0.013, 14)] }, ...many(3, (_, t) => box(at + (t - 0.5) * (w - 0.026) * 0.56, 0.1, 0.006, high - 0.135 + 0.03 * Math.sin(Math.PI * t))), rect(at - w / 2 + 0.006, 0.1, at + w / 2 - 0.006, 0.109), rect(at - w / 2 + 0.006, high - w * 0.44, at + w / 2 - 0.006, high - w * 0.44 + 0.008), ...[-1, 1].map((q) => circle(at + q * (w / 2 - 0.006), high - w * 0.5, 0.013, 10))];
  const fold = (a: Point[]): Ring => ribbon(flow(a, 3), 0.007, 0.002);
  return [
    card(iron, [...end(l + 0.045, 0.13, 0.4), rect(l + 0.05, 0.1, r - 0.05, 0.116)], lift, 0, { part }),
    card('#e3d9c0', [soft([[l + 0.045, 0.114], [l + 0.035, 0.15], [l + 0.05, 0.19], [x, 0.196], [r - 0.05, 0.19], [r - 0.035, 0.15], [r - 0.045, 0.114]], 3)], lift + 0.008, 0, { part }), card('#7b8fa3', many(6, (n) => ribbon([[l + 0.062 + n * 0.026, 0.118], [l + 0.06 + n * 0.026, 0.188]], 0.006)), lift + 0.0125, 0, { part, thick: 0.003 }),
    card('#f3ead6', [soft([[l + 0.05, 0.186], [l + 0.03, 0.225], [l + 0.06, 0.262], [l + 0.13, 0.258], [l + 0.188, 0.232], [l + 0.19, 0.19]], 4)], lift + 0.01, 0, { part }), card('#cdbfa2', [fold([[l + 0.06, 0.24], [l + 0.09, 0.224], [l + 0.13, 0.232]]), fold([[l + 0.165, 0.206], [l + 0.135, 0.212], [l + 0.105, 0.205]])], lift + 0.0165, 0, { part, thick: 0.003 }),
    card(blanket, [[...flow([[l + 0.17, 0.18], [l + 0.19, 0.23], [l + 0.29, 0.242], [x + wide * 0.1, 0.228], [r - 0.08, 0.226], [r - 0.045, 0.18], [r - 0.05, 0.08]], 5), ...line(30, (t) => [r - 0.05 - (wide - 0.235) * t, 0.062 + 0.012 * Math.sin(t * 5) - 0.01 * Math.abs(Math.sin(t * Math.PI * 5))] as [number, number])]], lift + 0.018, 0, { part }),
    card(shift(blanket, 0.13), [[...flow([[l + 0.165, 0.18], [l + 0.185, 0.232], [l + 0.235, 0.241]], 4), ...flow([[l + 0.27, 0.236], [l + 0.235, 0.19], [l + 0.235, 0.09], [l + 0.183, 0.082]], 4)]], lift + 0.0235, 0, { part, thick: 0.004 }),
    card(stripe, [0.09, 0.109].map((y, n) => ribbon(line(20, (t) => [r - 0.053 - (wide - 0.29) * t, y + 0.012 * Math.sin(t * 5)] as [number, number]), n ? 0.005 : 0.012)), lift + 0.0235, 0, { part, thick: 0.003 }), card(patch, [[[x + 0.03, 0.142], [x + 0.115, 0.148], [x + 0.11, 0.205], [x + 0.026, 0.2]]], lift + 0.024, 0, { part, thick: 0.003 }), card('#efe2c4', many(4, (n): Ring[] => [ribbon([[x + 0.04 + n * 0.021, 0.136], [x + 0.041 + n * 0.021, 0.153]], 0.004), ribbon([[x + 0.037 + n * 0.021, 0.195], [x + 0.038 + n * 0.021, 0.211]], 0.004)]).flat(), lift + 0.0285, 0, { part, thick: 0.002 }),
    card(shift(blanket, -0.09), [fold([[r - 0.13, 0.222], [r - 0.145, 0.18], [r - 0.13, 0.135]]), fold([[x - 0.02, 0.23], [x - 0.04, 0.18], [x - 0.025, 0.14]])], lift + 0.0235, 0, { part, thick: 0.003 }),
    card(iron, [...end(r - 0.045, 0.12, 0.3)], lift + 0.031, 0, { part }),
  ];
};
/** A little round stove of iron with its pipe: it glows behind its door. `pipe`: up to there, and how far aside it goes into the wall. */
const stove = (k: Tools, x: number, s: number, lift: number, pipe: [up: number, aside: number], iron = '#35343a'): Card[] => {
  const at = (r: Ring): Ring => moved(r, x, 0, s);
  const [up, aside] = pipe;
  const pale = shift(iron, 0.1);
  return [
    k.card(shift(iron, 0.03), [ribbon(aside ? [[x, 0.5 * s], [x, up - 0.03], [x + aside * 0.12, up - 0.008], [x + aside * 0.3, up], [x + aside, up]] : [[x, 0.5 * s], [x, up]], 0.075 * s)], lift), k.card(pale, [box(x, 0.56 * s, 0.1 * s, 0.022 * s), box(x, (up + 0.5 * s) / 2, 0.095 * s, 0.02 * s), ...(aside ? [box(x + aside * 0.55, up - 0.05 * s, 0.022 * s, 0.1 * s), circle(x + aside, up, 0.065 * s, 14)] : [])], lift + 0.007),
    k.card(iron, [at([[-0.19, 0], [-0.15, 0], [-0.12, 0.09], [-0.17, 0.09]]), at([[0.19, 0], [0.15, 0], [0.12, 0.09], [0.17, 0.09]]), at(turned(0, 0.07, [[0.17, 0], [0.18, 0.03], [0.14, 0.05], [0.18, 0.14], [0.185, 0.22], [0.15, 0.33], [0.12, 0.37], [0.12, 0.4]], 1, 4))], lift + 0.012, 0, { part: 'stove' }),
    k.card(pale, [at(box(0, 0.462, 0.32, 0.026)), at(box(0, 0.108, 0.36, 0.018)), at(turned(0, 0.4, [[0.128, 0], [0.128, 0.018]])), { ring: at(soft([[-0.09, 0.19], [-0.09, 0.32], [0, 0.345], [0.09, 0.32], [0.09, 0.19], [0, 0.175]], 3)), holes: many(4, (n) => at(box(-0.045 + n * 0.03, 0.215, 0.016, 0.085))) }, at(circle(0.112, 0.255, 0.013, 8))], lift + 0.02, 0, { part: 'stove' }),
    k.glows('#ff8a2e', [at(box(0, 0.205, 0.13, 0.105))], lift + 0.0165, [x, 0.25 * s, 0.75, 0.5, '#ff9a4a'], { always: true, part: 'stove', thick: 0.002 }),
  ];
};
/** A kettle with a spout, on top of something. */
const kettle = (k: Tools, x: number, y: number, s: number, colour: string, lift: number): Card[] => k.piece(`kettle${x}`, x, y, s, [
  [shift(colour, -0.1), 0, [ribbon(flow([[-0.16, 0.3], [-0.14, 0.5], [0, 0.57], [0.14, 0.5], [0.16, 0.3]], 4), 0.035)]],
  [colour, 0.006, [turned(0, 0, [[0.2, 0], [0.235, 0.05], [0.21, 0.2], [0.12, 0.31], [0.08, 0.33]], 1, 3), ribbon(flow([[0.17, 0.12], [0.28, 0.16], [0.32, 0.28], [0.38, 0.33]], 4), 0.085, 0.04)]],
  [shift(colour, 0.12), 0.011, [turned(0, 0.32, [[0.09, 0], [0.05, 0.03], [0.018, 0.035], [0.024, 0.06], [0.001, 0.075]]), ribbon(flow([[-0.15, 0.07], [-0.155, 0.16], [-0.1, 0.25]], 3), 0.03, 0.012)]],
]).map((c) => ({ ...c, lift: (c.lift ?? 0) + lift }));
/** A candle that has run down over the neck of a bottle. */
export const bottled = (k: Tools, x: number, y: number, s: number, lift: number, glass = '#3f6650', wide = 0.6, much = 0.55): Card[] => [
  k.card(glass, [turned(x, y, [[0.05 * s, 0], [0.055 * s, 0.02 * s], [0.055 * s, 0.13 * s], [0.02 * s, 0.19 * s], [0.02 * s, 0.24 * s]], 1, 3)], lift, 0, { part: `bottle${x}` }), k.card(shift(glass, 0.2), [ribbon([[x - 0.032 * s, y + 0.03 * s], [x - 0.032 * s, y + 0.12 * s]], 0.01 * s)], lift + 0.0055, 0, { part: `bottle${x}`, thick: 0.002 }),
  k.card('#f3e6c8', [box(x, y + 0.23 * s, 0.032 * s, 0.1 * s), soft([[x - 0.03 * s, y + 0.25 * s], [x + 0.03 * s, y + 0.25 * s], [x + 0.034 * s, y + 0.2 * s], [x + 0.02 * s, y + 0.15 * s], [x + 0.012 * s, y + 0.2 * s], [x - 0.012 * s, y + 0.18 * s], [x - 0.024 * s, y + 0.13 * s], [x - 0.033 * s, y + 0.2 * s]], 3)], lift + 0.008, 0, { part: `bottle${x}` }),
  k.glows('#ffd37a', [flame(x, y + 0.332 * s, 0.09 * s)], lift + 0.012, [x, y + 0.37 * s, wide, much], { always: true, part: `bottle${x}`, move: { how: 'rock', far: 0.06, takes: 1.7, about: [x, y + 0.33 * s] } }),
];
/** A lantern of iron and glass with a ring to carry it by. */
export const lantern = (k: Tools, x: number, y: number, s: number, lift: number, { move, metal = '#3a3230', wide = 1, much = 0.6, part = `lantern${x}` }: { move?: Card['move']; metal?: string; wide?: number; much?: number; part?: string } = {}): Card[] => [
  k.glows('#ffd27a', [turned(x, y + 0.14 * s, [[0.15 * s, 0], [0.2 * s, 0.2 * s], [0.14 * s, 0.42 * s]], 1, 4)], lift, [x, y + 0.35 * s, wide, much], { always: true, move, part }), k.glows('#fff0b8', [flame(x, y + 0.17 * s, 0.26 * s)], lift + 0.006, undefined, { always: true, move, part }),
  k.card(metal, [{ ring: circle(x, y + 0.86 * s, 0.11 * s, 18), holes: [circle(x, y + 0.86 * s, 0.08 * s, 18)] }, turned(x, y, [[0.22 * s, 0], [0.22 * s, 0.06 * s], [0.16 * s, 0.14 * s]]), turned(x, y + 0.55 * s, [[0.22 * s, 0], [0.12 * s, 0.13 * s], [0.06 * s, 0.15 * s], [0.06 * s, 0.21 * s]]), ...[-1, 1].map((q) => ribbon(flow([[x + q * 0.17 * s, y + 0.12 * s], [x + q * 0.225 * s, y + 0.34 * s], [x + q * 0.17 * s, y + 0.57 * s]], 4), 0.022 * s)), box(x, y + 0.33 * s, 0.42 * s, 0.018 * s)], lift + 0.012, 0, { move, part }),
];
/** A coat that hangs from its nail by the collar: `s` is how long it is. */
const hung = (k: Tools, x: number, y: number, s: number, colour: string, lift: number, lining = '#8a7a66'): Card[] => k.piece(`coat${x}`, x, y, s, [
  [shift(colour, -0.09), lift, [soft([[-0.13, -0.09], [-0.2, -0.3], [-0.215, -0.52], [-0.165, -0.545], [-0.13, -0.5], [-0.09, -0.2]], 3), soft([[0.13, -0.09], [0.195, -0.3], [0.225, -0.5], [0.175, -0.53], [0.135, -0.49], [0.09, -0.2]], 3)]],
  [colour, lift + 0.006, [[[-0.04, -0.01], [0.04, -0.01], [0.13, -0.075], [0.145, -0.14], [0.13, -0.4], [0.17, -0.97], [0.1, -1], [0.01, -0.975], [-0.08, -1], [-0.165, -0.965], [-0.13, -0.4], [-0.145, -0.14], [-0.13, -0.075]]]],
  [lining, lift + 0.0115, [[[-0.035, -0.012], [0.035, -0.012], [0.03, -0.1], [0.005, -0.2], [-0.03, -0.1]]]],
  [shift(colour, 0.07), lift + 0.0145, [[[-0.045, -0.005], [-0.02, -0.03], [-0.014, -0.12], [0.004, -0.23], [-0.05, -0.17], [-0.085, -0.1]], [[0.045, -0.005], [0.02, -0.03], [0.02, -0.12], [0.004, -0.23], [0.06, -0.17], [0.088, -0.1]], [[-0.115, -0.56], [-0.03, -0.55], [-0.03, -0.585], [-0.115, -0.595]], [[0.05, -0.55], [0.125, -0.56], [0.127, -0.595], [0.05, -0.585]]]],
  [shift(colour, -0.12), lift + 0.0145, [ribbon([[0.004, -0.23], [0.01, -0.6], [0.006, -0.97]], 0.012), ribbon(flow([[-0.1, -0.7], [-0.085, -0.82], [-0.1, -0.96]], 3), 0.012, 0.004), ribbon(flow([[0.1, -0.68], [0.09, -0.8], [0.115, -0.95]], 3), 0.012, 0.004)]],
  ['#d9c79c', lift + 0.018, [0.3, 0.42, 0.54].map((q) => circle(0.034, -q, 0.011, 8))],
]);
/** A barrel on its foot: staves of two woods, three hoops. */
export const barrel = (k: Tools, x: number, y: number, w: number, h: number, wood: string, lift: number, part = `barrel${x}`): Card[] => {
  const side = (t: number) => (w / 2) * (0.8 + 0.2 * Math.sin(Math.PI * t));
  const stave = (a: number, b: number): Ring => [...line(8, (t) => [x + a * side(t), y + h * t] as [number, number]), ...line(8, (t) => [x + b * side(1 - t), y + h * (1 - t)] as [number, number])];
  return [
    k.card(wood, [stave(-1, 1)], lift, 0, { part }), k.card(shift(wood, 0.055), [stave(-0.66, -0.36), stave(-0.02, 0.32), stave(0.66, 0.88)], lift + 0.0055, 0, { part, thick: 0.003 }),
    k.card('#3d3a3e', [0.06, 0.29, 0.66, 0.88].map((t) => [...line(6, (q) => [x + (q * 2 - 1) * (side(t) + 0.002), y + h * t - 0.006 * Math.sin(q * Math.PI)] as [number, number]), ...line(6, (q) => [x + (1 - q * 2) * (side(t + 0.06) + 0.002), y + h * (t + 0.06) - 0.006 * Math.sin(q * Math.PI)] as [number, number])]), lift + 0.0105, 0, { part, thick: 0.004 }),
  ];
};
/** A crate of slats. */
export const crate = (k: Tools, x: number, y: number, w: number, h: number, wood: string, lift: number, part = `crate${x}`): Card[] => [
  k.card(shift(wood, -0.16), [box(x, y, w, h)], lift, 0, { part }), k.card(wood, many(4, (n) => box(x, y + (n * h) / 4 + 0.003, w, h / 4 - 0.006)), lift + 0.006, 0, { part }), k.card(shift(wood, 0.07), [box(x - w * 0.44, y, w * 0.12, h), box(x + w * 0.44, y, w * 0.12, h)], lift + 0.012, 0, { part }), k.card('#4a4038', [-1, 1].flatMap((q) => many(4, (n) => circle(x + q * w * 0.44, y + (n + 0.5) * (h / 4), 0.004, 6))), lift + 0.0175, 0, { part, thick: 0.002 }),
];
/** The hours of the night in here, whatever the clock says: how much light there still is. */
const dim = (k: Tools, much: number, soft = 1) => ({ dark: Math.max(0.6, k.mood.dark), much: k.mood.light.much * much, soft: k.mood.light.soft * soft });

// ---- The rooms ----

const poor = room('in a poor room: bare cracked plaster, an iron bed, a little stove, one window, a candle; a shack, a hut on a farm in Africa, a cheap flat, a servant’s or a student’s room, hunger and cold', (k) => {
  const { d, mood, card } = k;
  const [plaster, wash] = pick(d, [['#b9a888', '#7d8a78'], ['#b3a493', '#6f8590'], ['#bda184', '#8a7158']] as const);
  const wood = '#6f5743';
  const window = box(0.1, 0.46, 0.27, 0.34);
  const [off, low] = [bare(d, -0.62, 0.83, 0.26, 0.17), bare(d, 0.6, 0.56, 0.2, 0.15)];
  const high: High = (x) => 1.02 - 0.05 * x;
  const dado = (x: number) => 0.35 + 0.006 * Math.sin(x * 9);
  const sack = curtain(-0.05, 0.13, 0.42, 0.82);
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[0.05, 0.73], [0.14, 0.73]], land: 'none', half: 0.5, high: 0.96 }),
        // Not much of a view: a bare hill, and roofs of tin.
        card('#8c9a80', [hills(d, 0.5, 0.53, 0.58, 3)], 0.02, 0.4), card('#8a7a6a', [[[-0.06, 0.4], [0.09, 0.4], [0.09, 0.53], [-0.06, 0.56]], rect(0.15, 0.4, 0.32, 0.52), box(0.03, 0.5, 0.024, 0.12)], 0.028, 0.2), card('#a35e45', [[[-0.08, 0.555], [0.11, 0.525], [0.11, 0.543], [-0.08, 0.575]], [[0.13, 0.515], [0.34, 0.545], [0.34, 0.563], [0.13, 0.533]]], 0.034, 0.2), k.glows(k.lit ? '#ffd27a' : '#4a4640', [box(0.045, 0.48, 0.024, 0.028), box(0.2, 0.47, 0.024, 0.028)], 0.034, undefined, { thick: 0.002 }),
      ]),
      stand(-0.5, [
        ...k.wall({ high, colour: plaster, holes: [window], pattern: 'none' }),
        // Whitewash that somebody once put on as high as they could reach, and rain that came in.
        card(blend(plaster, wash, 0.75), [{ ring: [[-HALF, 0], [HALF, 0], ...line(40, (t) => [HALF - 2 * HALF * t, dado(HALF - 2 * HALF * t)] as [number, number])] }], 0.0065, 0.14, { thick: 0.004 }), card(shift(plaster, -0.07), [soft([[0.52, 0.985], [0.5, 0.86], [0.6, 0.78], [0.66, 0.66], [0.72, 0.8], [0.84, 0.84], [0.92, 0.92], [0.92, 0.972]], 4), soft([[-0.32, 1.02], [-0.33, 0.93], [-0.27, 0.86], [-0.2, 0.94], [-0.16, 1.015]], 3)], 0.008, 0.14, { thick: 0.003 }), card(shift(plaster, -0.03), [soft([[0.58, 0.982], [0.57, 0.88], [0.65, 0.82], [0.72, 0.86], [0.84, 0.88], [0.9, 0.973]], 4)], 0.0115, 0.14, { thick: 0.003 }),
        card(shift(plaster, 0.09), [off.rim, low.rim], 0.0125, 0.12, { thick: 0.004 }), card('#5f4438', [off.edge, low.edge], 0.017, 0.12, { thick: 0.003 }), card('#a4644a', [...off.bricks, ...low.bricks], 0.0205, 0.12, { thick: 0.004 }),
        card(shift(plaster, -0.22), [...crack(d, -0.5, 0.78, 0.44, -1.1), ...crack(d, 0.27, 0.86, 0.3, 0.1), ...crack(d, 0.52, 0.5, 0.3, -2.3), ...crack(d, -0.12, 0.44, 0.24, -2.1), ...crack(d, 0.7, 0.32, 0.26, -1.9)].map((c) => within(c, [-HALF, 0, HALF, 0.955])).filter((c) => c.length > 2), 0.0165, 0.1, { thick: 0.002 }),
        // The window: one pane is cardboard, and half a sack hangs before it.
        card('#cbbd9f', [frame(window, 2, 2, 0.016, 0.026), box(0.1, 0.425, 0.36, 0.022)], 0.016, 0.06), card('#a8855a', [rect(0.108, 0.466, 0.232, 0.622)], 0.023, 0.04), card('#7a5c3c', [ribbon([[0.12, 0.48], [0.222, 0.61]], 0.009), ribbon([[0.222, 0.478], [0.12, 0.612]], 0.009)], 0.029, 0.04, { thick: 0.003 }),
        card('#a9875c', [sack.cloth.map(([x, y]) => [x, y + (y < 0.43 ? 0.014 * Math.sin(x * 90) : 0)] as const)], 0.034, 0.03, { part: 'sack', move: { how: 'drift', far: 0.003, takes: 5 } }), card('#86683f', [...sack.folds], 0.0395, 0.03, { part: 'sack', move: { how: 'drift', far: 0.003, takes: 5 } }), card('#4a3a30', [ribbon([[-0.09, 0.826], [0.29, 0.818]], 0.007), circle(-0.09, 0.826, 0.01, 8), circle(0.29, 0.818, 0.01, 8)], 0.044, 0.02),
        // Nails with everything there is to wear; a shelf with a tin, a mug and half a loaf.
        card('#4a3a30', [rect(0.36, 0.775, 0.72, 0.797), ...[0.42, 0.53, 0.65].map((x) => circle(x, 0.773, 0.011, 8))], 0.026, 0.04), ...hung(k, 0.42, 0.775, 0.42, '#4f6272', 0.034), card('#b0885a', [soft([[0.53, 0.775], [0.495, 0.765], [0.48, 0.745], [0.53, 0.735], [0.58, 0.745], [0.565, 0.765]], 3), soft([[0.5, 0.758], [0.51, 0.8], [0.55, 0.8], [0.56, 0.758]], 3)], 0.034, 0.03, { part: 'cap' }),
        card(wood, [rect(-0.44, 0.585, -0.1, 0.605), ribbon([[-0.4, 0.586], [-0.4, 0.54]], 0.012), ribbon([[-0.14, 0.586], [-0.14, 0.54]], 0.012)], 0.046, 0.04), card('#9aa3ab', [rect(-0.41, 0.605, -0.36, 0.675)], 0.034, 0.03), card('#a8322d', [rect(-0.411, 0.618, -0.359, 0.655)], 0.04, 0.03, { thick: 0.003 }), card('#c98f52', [soft([[-0.33, 0.606], [-0.335, 0.645], [-0.29, 0.662], [-0.24, 0.645], [-0.238, 0.606]], 3)], 0.034, 0.03), card('#5f8fae', [rect(-0.2, 0.605, -0.155, 0.655), { ring: circle(-0.152, 0.63, 0.018, 12), holes: [circle(-0.152, 0.63, 0.01, 12)] }], 0.034, 0.03),
        card(wood, [band(high, -0.05, 0.012)], 0.05, 0.05, { high: 2 }), card(shift(wood, -0.08), [rect(-HALF, 0, HALF, 0.035)], 0.03, 0.06),
      ]),
      stand(-0.36, [
        ...stove(k, -0.47, 0.62, 0.0, [0.74, -0.3]), ...kettle(k, -0.47, 0.303, 0.24, '#7f8f98', 0.028),
        ...(k.abed ? [] : ironBed(k, 0.24, 0.68, 0.004)),
        // Under the bed the suitcase that never was unpacked, and a pair of boots.
        ...(k.abed ? [] : [card('#8a5a3a', [box(0.33, 0, 0.17, 0.062)], 0.0015), card('#4a3226', [circle(0.33, 0.054, 0.012, 8), box(0.28, 0, 0.012, 0.062), box(0.38, 0, 0.012, 0.062)], 0.0035, 0, { thick: 0.003 })]),
      ]),
      stand(-0.21, [
        // A door of old boards that stands open, and a blanket on a line for a wall.
        card(shift(wood, -0.1), [[[-0.93, 0], [-0.74, 0], [-0.74, 0.72], [-0.93, 0.76]]], 0.0), card(wood, many(3, (n): Ring => [[-0.925 + n * 0.062, 0.006], [-0.869 + n * 0.062, 0.006], [-0.869 + n * 0.062, 0.734 - n * 0.013], [-0.925 + n * 0.062, 0.748 - n * 0.013]]), 0.006), card(shift(wood, 0.07), [[[-0.925, 0.12], [-0.745, 0.12], [-0.745, 0.17], [-0.925, 0.17]], [[-0.925, 0.55], [-0.745, 0.54], [-0.745, 0.59], [-0.925, 0.6]], [[-0.925, 0.17], [-0.89, 0.17], [-0.745, 0.54], [-0.78, 0.54]]], 0.012), card('#35343a', [box(-0.775, 0.35, 0.028, 0.05), ribbon([[-0.775, 0.375], [-0.735, 0.375]], 0.012)], 0.0185),
        card('#8c4a3c', [[...line(20, (t) => [0.68 + 0.25 * t, 0.83 - 0.02 * Math.sin(t * Math.PI) - 0.006 * Math.abs(Math.sin(t * Math.PI * 5))] as [number, number]), ...line(20, (t) => [0.93 - 0.24 * t, 0.2 - 0.02 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number])]], 0.006, 0, { part: 'hung', move: { how: 'drift', far: 0.004, takes: 6 } }), card('#c99a5a', [0.29, 0.32, 0.7].map((y, n) => [...line(14, (t) => [0.688 - 0.004 * n + (0.242 + 0.004 * n) * t, y - 0.012 * Math.sin(t * 9)] as [number, number]), ...line(14, (t) => [0.93 - (0.242 + 0.004 * n) * t, y + (n === 1 ? 0.008 : 0.022) - 0.012 * Math.sin((1 - t) * 9)] as [number, number])]), 0.0115, 0, { part: 'hung', thick: 0.003, move: { how: 'drift', far: 0.004, takes: 6 } }), card('#6f382e', [0.74, 0.8, 0.87].map((x, n) => ribbon(flow([[x, 0.81], [x - 0.008, 0.6], [x + 0.006, 0.4], [x - 0.002, 0.2]], 4), 0.009, 0.004 + n * 0.001)), 0.0155, 0, { part: 'hung', thick: 0.003, move: { how: 'drift', far: 0.004, takes: 6 } }),
        card('#d9c8a0', [ribbon(flow([[0.6, 0.87], [0.78, 0.825], [0.93, 0.835]], 5), 0.006), ...[0.69, 0.79, 0.91].map((x) => box(x, 0.805, 0.012, 0.036))], 0.02),
      ]),
      stand(0.43, [
        // A box for a table: a candle in a bottle, a bowl and a spoon.
        ...crate(k, 0.75, 0, 0.27, 0.15, '#a07c52', 0.004), ...bottled(k, 0.69, 0.15, 0.42, 0.014, '#3f6650', 0.8, 0.6), card('#d9dcd4', [turned(0.8, 0.15, [[0.026, 0], [0.03, 0.006], [0.052, 0.034]], 1, 2)], 0.018, 0, { part: 'bowl' }), card('#3d6f8e', [turned(0.8, 0.178, [[0.047, 0], [0.053, 0.007]])], 0.0235, 0, { part: 'bowl', thick: 0.003 }), card('#8d969c', [ribbon([[0.81, 0.18], [0.85, 0.23]], 0.008, 0.006), circle(0.852, 0.232, 0.009, 8)], 0.0125, 0, { part: 'bowl' }),
        // The bucket under the leak.
        ...k.piece('bucket', -0.74, 0, 1, [['#4f5a60', 0.004, [ribbon(flow([[-0.072, 0.13], [-0.055, 0.2], [0, 0.222], [0.055, 0.2], [0.072, 0.13]], 4), 0.008)]], ['#7f8c93', 0.01, [turned(0, 0, [[0.056, 0], [0.076, 0.14]])]], ['#aab5ba', 0.016, [ribbon([[-0.042, 0.012], [-0.056, 0.125]], 0.014), turned(0, 0.132, [[0.079, 0], [0.079, 0.012]]), turned(0, 0.05, [[0.066, 0], [0.067, 0.008]])]]]),
        card('#bcd6dc', [soft([[-0.735, 0.34], [-0.747, 0.315], [-0.735, 0.302], [-0.723, 0.315]], 3)], 0.02, 0, { part: 'drop', move: { how: 'bob', far: 0.09, takes: 2.6 } }),
        ...k.piece('broom', -0.88, 0, 1, [['#a07c52', 0.006, [ribbon([[0.02, 0.12], [-0.02, 0.5]], 0.014)]], ['#c9a65c', 0.012, [[[-0.015, 0], [0.07, 0], [0.045, 0.13], [0.0, 0.13]]]], ['#8a6a34', 0.018, [box(0.022, 0.1, 0.05, 0.012), ...many(3, (n) => ribbon([[0.006 + n * 0.02, 0.005], [0.012 + n * 0.011, 0.095]], 0.004))]]]),
      ]),
    ],
    ground: k.ground('#86705a', 'planks', { on: [...k.sunlit(window, 2, 2, { from: -0.24, deep: 0.4, much: 0.8 }), k.laid('#9c8a6c', many(18, (n) => [-0.345, 0.345].map((x) => ribbon([[x * 0.94, 0.015 + n * 0.018], [x + 0.0, 0.017 + n * 0.018 + between(d, -0.006, 0.006)]], 0.005))).flat()), ...many(11, (n) => k.laid(['#7a5a50', '#8f8468', '#5f6f78', '#a08a5f', '#7a5a50', '#6a7560'][n % 6], [[...line(10, (t) => [-0.325 + 0.65 * t, 0.006 + n * 0.0295 + 0.004 * Math.sin(t * 9 + n * 0.3)] as [number, number]), ...line(10, (t) => [0.325 - 0.65 * t, 0.0355 + n * 0.0295 + 0.004 * Math.sin((1 - t) * 9 + n * 0.3 + 0.3)] as [number, number])]])), k.laid(k.veil(0.12), [soft([[-0.84, 0.34], [-0.62, 0.32], [-0.58, 0.46], [-0.7, 0.55], [-0.88, 0.5]], 3)])] }),
    rows: { ...k.rows(0.66, 0.6), back: k.row(-0.26, 0.1, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.64], [-0.2, 0.2], [0.66, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.58, 1]]) },
    falls: 'dust',
    fire: k.burning([0.4, 0.42, 0.1], 0.9, '#ffb866'),
    light: { dark: Math.max(0.35, mood.dark), much: mood.light.much * 0.9 },
  };
});

/** A heap of hay: ragged at its edge, with straws of three colours on it. */
const hay = (k: Tools, x: number, y: number, w: number, h: number, lift: number, part = `hay${x}`): Card[] => {
  const { d } = k;
  const top = (t: number) => h * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.62;
  const edge = (size: number, rough: number): Ring => [[x - (w / 2) * size, y], [x + (w / 2) * size, y], ...line(38, (t, n) => [x + (0.5 - t) * w * size + between(d, -0.006, 0.006), y + top(1 - t) * size + (n % 2 ? rough : -rough * 0.3) * between(d, 0.4, 1.3)] as [number, number])];
  const straws = (count: number, wide: number): Ring[] => many(count, () => { const t = between(d, 0.06, 0.94); const [a, b, way, long] = [x + (t - 0.5) * w * 0.94, y + top(t) * between(d, 0.08, 0.9), between(d, -0.7, 0.7) + (t - 0.5) * -1.6, between(d, 0.03, 0.075)]; return ribbon([[a, Math.max(y + 0.003, b)], [a + Math.cos(way) * long * 0.5, Math.max(y + 0.003, b + Math.sin(way) * long * 0.5 + 0.004)], [a + Math.cos(way) * long, Math.max(y + 0.003, b + Math.sin(way) * long)]], wide, wide * 0.5); });
  return [
    k.card('#b48a3e', [edge(1, 0.012)], lift, 0, { part }), k.card('#cfa650', [edge(0.86, 0.012)], lift + 0.007, 0, { part, thick: 0.005 }),
    k.card('#e3c477', straws(Math.round(w * 110), 0.005), lift + 0.0135, 0, { part, thick: 0.003 }), k.card('#93702f', straws(Math.round(w * 60), 0.004), lift + 0.0125, 0, { part, thick: 0.003 }),
  ];
};

const barn = room('inside a barn or a stable: great beams, a hay loft with a ladder, a horse in its stall, a lantern, light through the planks; farm work, a birth among the animals, somebody who hides or sleeps in the hay', (k) => {
  const { d, mood, card } = k;
  const wood = pick(d, ['#8f6a48', '#9a7250', '#84624a']);
  const [beam, pale] = [shift(wood, -0.13), shift(wood, 0.07)];
  const high: High = (x) => (Math.abs(x) < 0.52 ? 1.2 - 0.36 * Math.abs(x) : 1.013 - 0.86 * (Math.abs(x) - 0.52));
  const door = box(0.06, 0.004, 0.42, 0.62);
  // Where the planks have shrunk, the day comes in.
  const slits = many(20, (n) => n + 1).map((n) => n).flatMap((n): Ring[] => { const x = -HALF + 0.012 + 0.092 * n - 0.004; const [low, top] = [between(d, 0.06, 0.2), Math.min(high(x) - 0.14, between(d, 0.5, 0.92))]; const inDoor = x > -0.2 && x < 0.32; if (Math.abs(x) > 0.86 || d() < 0.12) return []; const [a, b] = [inDoor ? 0.7 : low, top]; return b - a > 0.08 ? [rect(x - 0.0034, a, x + 0.0034, b)] : []; });
  const horse = (r: Ring) => moved(r, 0.53, 0.225, 1.12);
  const coat = pick(d, ['#7a4a2e', '#5a4038', '#94683e']);
  const leafOf = (s: number): Ring => [[0.06 + s * 0.215, 0], [0.06 + s * 0.34, -0], [0.06 + s * 0.34, 0.655], [0.06 + s * 0.215, 0.62]];
  const about: [number, number] = [-0.12, 0.98];
  const swing = { how: 'rock', far: 0.05, takes: 4.2, about } as const;
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[-0.02, 0.58], [0.14, 0.58]], half: 0.51, high: 0.98, from: 0.2 }), { shapes: both([rect(0.5, 0, 0.9, 0.6)]).map((ring) => ({ ring })), tone: { top: mood.low, glow: mood.time === 'night' ? 0.3 : 0.9 }, lift: 0.002 }]),
      stand(-0.5, [
        ...k.wall({ high, colour: wood, holes: [door, ...slits], pattern: 'planks', far: 0.14 }),
        card(beam, [band(high, -0.05, 0.014), { ring: rect(-HALF, 0.66, HALF, 0.71) }, rect(-0.575, 0, -0.525, 0.98), rect(0.525, 0, 0.575, 0.98), rect(-0.2, 0.004, -0.158, 0.66), rect(0.278, 0.004, 0.32, 0.66), ribbon([[-0.55, 0.42], [-0.3, 0.68]], 0.03), ribbon([[0.55, 0.42], [0.42, 0.68]], 0.03), ribbon([[0, 1.17], [0, 0.7]], 0.045)], 0.014, 0.08, { high: 2 }),
        // The doors stand open; one of them has seen better days.
        card(shift(wood, -0.05), [leafOf(-1), leafOf(1)], 0.026, 0.05), card(shift(wood, 0.03), [-1, 1].flatMap((s) => many(3, (n): Ring => { const [a, b] = [0.22 + n * 0.041, 0.254 + n * 0.041]; return [[0.06 + s * a, 0.008], [0.06 + s * b, 0.008], [0.06 + s * b, 0.612 + (b - 0.215) * 0.28], [0.06 + s * a, 0.612 + (a - 0.215) * 0.28]]; })), 0.032, 0.05, { thick: 0.004 }), card(beam, [-1, 1].flatMap((s) => [ribbon([[0.06 + s * 0.218, 0.12], [0.06 + s * 0.338, 0.12]], 0.03), ribbon([[0.06 + s * 0.218, 0.52], [0.06 + s * 0.338, 0.545]], 0.03), ribbon([[0.06 + s * 0.222, 0.135], [0.06 + s * 0.334, 0.525]], 0.026)]), 0.038, 0.04, { thick: 0.005 }),
        // An old wheel, a horse collar, and a scythe on the wall.
        card('#5f4434', [{ ring: circle(-0.38, 0.17, 0.155, 34), holes: [circle(-0.38, 0.17, 0.132, 34)] }, ...many(10, (n) => { const a = (n * Math.PI) / 5; return ribbon([[-0.38 + 0.02 * Math.cos(a), 0.17 + 0.02 * Math.sin(a)], [-0.38 + 0.138 * Math.cos(a), 0.17 + 0.138 * Math.sin(a)]], 0.013); }), circle(-0.38, 0.17, 0.032, 14)], 0.034, 0.03, { part: 'wheel' }), card('#9aa3ab', [{ ring: circle(-0.38, 0.17, 0.16, 34), holes: [circle(-0.38, 0.17, 0.15, 34)] }, circle(-0.38, 0.17, 0.014, 10)], 0.0405, 0.03, { part: 'wheel', thick: 0.003 }),
        // A swallow's nest under the ridge.
        card('#7a6248', [soft([[0.05, 1.03], [0.055, 1.0], [0.09, 0.985], [0.125, 1.0], [0.13, 1.03]], 3)], 0.024, 0.04, { part: 'nest' }), card('#2f3a4a', [soft([[0.07, 1.03], [0.08, 1.055], [0.1, 1.05], [0.108, 1.03]], 3), ribbon([[0.105, 1.045], [0.122, 1.041]], 0.007, 0.001)], 0.019, 0.04, { part: 'nest' }),
      ]),
      stand(-0.37, [
        // The loft: hay hangs over its edge, and the ladder leans against it.
        ...hay(k, -0.66, 0.655, 0.56, 0.24, 0.002, 'loft'), card(beam, [rect(-0.93, 0.61, -0.36, 0.655), rect(-0.42, 0, -0.375, 0.63), ribbon([[-0.4, 0.4], [-0.6, 0.62]], 0.03)], 0.02, 0.02, { high: 2 }), card(pale, [rect(-0.93, 0.645, -0.355, 0.662)], 0.027, 0.02, { thick: 0.004 }), card('#cfa650', many(22, (_, t) => { const [x, long] = [-0.9 + 0.52 * t, between(d, 0.03, 0.09)]; return ribbon([[x, 0.665], [x + between(d, -0.01, 0.01), 0.655 - long * 0.5], [x + between(d, -0.02, 0.02), 0.655 - long]], 0.007, 0.002); }), 0.033, 0.01, { part: 'loft', thick: 0.003 }),
        card('#b98d58', [ribbon([[-0.33, 0], [-0.45, 0.76]], 0.02), ribbon([[-0.2, 0], [-0.34, 0.76]], 0.02), ...many(8, (n) => { const t = (n + 0.6) / 8.6; return ribbon([[-0.33 - 0.12 * t, 0.76 * t], [-0.2 - 0.14 * t, 0.76 * t]], 0.015); })], 0.042, 0, { part: 'ladder' }),
        // The stall, and who lives there.
        ...([[shift(coat, -0.06), 0.004, [[[-0.015, 0.3], [-0.03, 0.375], [0.008, 0.31]]]], [coat, 0.01, [soft([[0.04, -0.05], [0.0, 0.05], [-0.02, 0.135], [-0.05, 0.15], [-0.09, 0.11], [-0.135, 0.065], [-0.165, 0.052], [-0.193, 0.068], [-0.195, 0.1], [-0.165, 0.14], [-0.125, 0.205], [-0.09, 0.27], [-0.05, 0.305], [0.0, 0.31], [0.07, 0.285], [0.15, 0.19], [0.22, 0.05], [0.25, -0.05]], 4), [[-0.045, 0.29], [-0.048, 0.37], [-0.012, 0.3]]]],
          [shift(coat, -0.13), 0.016, [soft([[-0.055, 0.315], [-0.035, 0.335], [0.03, 0.33], [0.1, 0.28], [0.18, 0.17], [0.235, 0.05], [0.25, -0.03], [0.215, 0.0], [0.2, 0.07], [0.165, 0.1], [0.165, 0.15], [0.12, 0.17], [0.11, 0.215], [0.07, 0.22], [0.055, 0.26], [0.01, 0.26], [-0.01, 0.295]], 3), soft([[-0.05, 0.32], [-0.085, 0.27], [-0.08, 0.225], [-0.06, 0.25], [-0.035, 0.24], [-0.03, 0.29]], 3)]],
          ['#efe2c8', 0.0165, [soft([[-0.105, 0.225], [-0.142, 0.165], [-0.15, 0.125], [-0.135, 0.13], [-0.115, 0.17], [-0.095, 0.21]], 3)]], ['#2f2322', 0.021, [circle(-0.075, 0.222, 0.0115, 12), soft([[-0.186, 0.09], [-0.176, 0.098], [-0.17, 0.09], [-0.178, 0.082]], 2), ribbon(flow([[-0.17, 0.066], [-0.15, 0.075], [-0.135, 0.09]], 3), 0.005, 0.002)]], ['#fff6e6', 0.025, [circle(-0.078, 0.226, 0.0035, 6)]],
          ['#a8323a', 0.022, [ribbon(flow([[-0.152, 0.158], [-0.13, 0.13], [-0.115, 0.082]], 3), 0.011), ribbon(flow([[-0.1, 0.268], [-0.045, 0.22], [-0.025, 0.14]], 4), 0.011), ribbon(flow([[-0.137, 0.14], [-0.08, 0.17], [-0.03, 0.17]], 3), 0.009)]], ['#d3a13a', 0.026, [circle(-0.133, 0.138, 0.0095, 10), circle(-0.03, 0.17, 0.0095, 10)]],
        ] as [string, number, Ring[]][]).map(([colour, lift, shapes]) => card(colour, shapes.map(horse), lift, 0.01, { part: 'horse', thick: 0.004, move: { how: 'rock', far: 0.025, takes: 5.5, about: [0.66, 0.2] } })),
        card(shift(wood, -0.04), [rect(0.4, 0, 0.93, 0.25)], 0.028, 0.02), card(wood, many(3, (n) => rect(0.4, 0.014 + n * 0.08, 0.93, 0.084 + n * 0.08)), 0.034, 0.02, { thick: 0.004 }), card(beam, [rect(0.385, 0, 0.425, 0.4), rect(0.38, 0.252, 0.93, 0.28), circle(0.405, 0.41, 0.026, 14)], 0.04, 0.02), card('#d3a13a', [{ ring: soft([[0.5, 0.205], [0.485, 0.17], [0.49, 0.125], [0.515, 0.125], [0.508, 0.165], [0.53, 0.187], [0.552, 0.165], [0.545, 0.125], [0.57, 0.125], [0.575, 0.17], [0.56, 0.205], [0.53, 0.218]], 3) }], 0.041, 0),
      ]),
      stand(-0.2, [
        // The near beams, and the lantern on its hook.
        card(beam, [...both([rect(0.84, 0, 0.91, 0.665), ribbon(flow([[0.865, 0.42], [0.8, 0.54], [0.66, 0.64]], 5), 0.045), ribbon([[0.93, 0.62], [0.52, 0.99]], 0.05), ribbon([[0.52, 0.98], [0, 1.165]], 0.05)]), rect(-0.7, 0.93, 0.7, 0.98)], 0.004, 0, { high: 2 }), card(shift(beam, 0.06), [...both([rect(0.852, 0.02, 0.864, 0.6), rect(0.885, 0.1, 0.893, 0.5)]), rect(-0.66, 0.957, 0.66, 0.966)], 0.0105, 0, { thick: 0.003, high: 2 }), card('#35343a', [ribbon([[-0.12, 0.95], [-0.12, 0.835]], 0.006), ...both([circle(0.875, 0.57, 0.008, 8), circle(0.875, 0.62, 0.008, 8)])], 0.012, 0, { part: 'lantern' }),
        ...lantern(k, -0.12, 0.64, 0.22, 0.016, { move: swing, part: 'lantern', wide: 1.2, much: 0.6 }),
        // Harness on a peg, and a rope.
        card('#6a3a28', [{ ring: soft([[0.86, 0.5], [0.81, 0.45], [0.795, 0.35], [0.82, 0.27], [0.86, 0.25], [0.9, 0.27], [0.925, 0.35], [0.91, 0.45]], 4), holes: [soft([[0.86, 0.455], [0.838, 0.42], [0.828, 0.35], [0.842, 0.3], [0.86, 0.29], [0.878, 0.3], [0.892, 0.35], [0.882, 0.42]], 4)] }], 0.018, 0, { part: 'collar' }), card('#d3a13a', [circle(0.818, 0.43, 0.01, 8), circle(0.902, 0.43, 0.01, 8), ribbon([[0.845, 0.5], [0.838, 0.535]], 0.01), ribbon([[0.875, 0.5], [0.882, 0.535]], 0.01)], 0.0245, 0, { part: 'collar' }),
        card('#d9bf86', [0.075, 0.058, 0.041].map((r) => ({ ring: circle(-0.87, 0.42, r * 0.8, 22, 1.4), holes: [circle(-0.87, 0.42, r * 0.8 - 0.01, 22, 1.44)] })).concat([{ ring: box(-0.87, 0.5, 0.02, 0.05), holes: [] }]), 0.018, 0, { part: 'rope' }),
      ]),
      stand(0.43, [
        // A heap with a fork in it, and a hen that has made herself at home.
        card('#8a6a44', [ribbon([[-0.86, 0.06], [-0.92, 0.5]], 0.016)], 0.0, 0, { part: 'fork' }), card('#8d969c', [ribbon([[-0.86, 0.1], [-0.852, 0.05]], 0.012)], 0.001, 0, { part: 'fork' }), ...hay(k, -0.74, 0, 0.36, 0.13, 0.006),
        ...k.piece('hen', -0.68, 0.118, 0.17, [
          ['#a8503a', 0.0, [soft([[0.28, 0.28], [0.42, 0.62], [0.55, 0.66], [0.52, 0.5], [0.62, 0.48], [0.5, 0.36], [0.56, 0.28], [0.42, 0.14]], 3)]], ['#f0e2c6', 0.005, [soft([[-0.42, 0.0], [-0.47, 0.22], [-0.42, 0.44], [-0.47, 0.6], [-0.42, 0.72], [-0.3, 0.72], [-0.22, 0.58], [-0.12, 0.42], [0.1, 0.34], [0.34, 0.38], [0.42, 0.2], [0.34, 0.0]], 4)]],
          ['#d9bd92', 0.01, [soft([[-0.14, 0.28], [0.06, 0.3], [0.3, 0.26], [0.34, 0.16], [0.16, 0.08], [-0.04, 0.1]], 4)]], ['#b5332c', 0.011, [soft([[-0.44, 0.7], [-0.46, 0.8], [-0.4, 0.77], [-0.36, 0.84], [-0.31, 0.77], [-0.27, 0.8], [-0.29, 0.7]], 2), soft([[-0.47, 0.56], [-0.5, 0.46], [-0.45, 0.44], [-0.42, 0.54]], 3)]], ['#d3a13a', 0.0095, [[[-0.46, 0.64], [-0.57, 0.6], [-0.46, 0.57]]]], ['#2f2322', 0.014, [circle(-0.39, 0.64, 0.024, 8)]],
        ]).map((c) => ({ ...c, lift: (c.lift ?? 0) + 0.02 })),
        // A churn and the stool one milks on.
        ...k.piece('churn', 0.66, 0, 1, [['#7f8c93', 0.004, [turned(0, 0, [[0.06, 0], [0.064, 0.14], [0.036, 0.19], [0.036, 0.215], [0.05, 0.225], [0.05, 0.24]], 1, 0)]], ['#aab5ba', 0.01, [ribbon([[-0.04, 0.015], [-0.042, 0.13]], 0.014), turned(0, 0.132, [[0.066, 0], [0.064, 0.01]]), turned(0, 0.02, [[0.0635, 0], [0.0635, 0.008]]), turned(0, 0.238, [[0.054, 0], [0.04, 0.02], [0.012, 0.024], [0.012, 0.036]])]], ['#5f6a70', 0.0095, [ribbon(flow([[0.05, 0.17], [0.082, 0.16], [0.076, 0.115], [0.058, 0.11]], 3), 0.008)]]]),
        ...k.piece('stool', 0.83, 0, 1, [[beam, 0.004, [ribbon([[-0.05, 0.1], [-0.075, 0]], 0.02), ribbon([[0.05, 0.1], [0.075, 0]], 0.02), ribbon([[0, 0.1], [0.004, 0.012]], 0.02)]], [pale, 0.01, [soft([[-0.085, 0.1], [-0.08, 0.124], [0, 0.128], [0.08, 0.124], [0.085, 0.1]], 3)]]]),
      ]),
    ],
    // The light lies in strips on the planks, and straw everywhere.
    ground: k.ground('#8f7656', 'planks', { on: [...(mood.dark < 0.7 && ['clear', 'wind'].includes(mood.weather) ? [k.laid('#fff0c042', [[[-0.12, -0.5], [0.24, -0.5], [0.44, 0.14], [-0.02, 0.14]], ...many(6, (n): Ring => { const x = 0.38 + n * 0.09; return [[x, -0.44], [x + 0.016, -0.44], [x + 0.11, -0.05 + (n % 3) * 0.09], [x + 0.085, -0.05 + (n % 3) * 0.09]]; })])] : []), k.laid('#cfa650', many(130, () => { const [x, z, a] = [between(d, -0.93, 0.93), between(d, -0.5, 0.66), between(d, 0, 3)]; return ribbon([[x, z], [x + 0.05 * Math.cos(a), z + 0.035 * Math.sin(a)]], 0.005); })), k.laid('#a98238', many(60, () => { const [x, z, a] = [between(d, -0.93, 0.93), between(d, -0.5, 0.66), between(d, 0, 3)]; return ribbon([[x, z], [x + 0.045 * Math.cos(a), z + 0.03 * Math.sin(a)]], 0.005); }))] }),
    rows: { ...k.rows(0.68, 0.8), back: k.row(-0.26, 0.1, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.68], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [-0.18, 0.18], [0.58, 1]]) },
    falls: 'dust',
    fire: k.burning([-0.12, 0.6, -0.02], mood.dark > 0.5 ? 1 : 0.7, '#ffbe74'),
    light: { dark: Math.max(0.35, mood.dark), much: mood.light.much * 0.88 },
  };
});

/** The roofs of an old town behind the windows, far ones and near ones, with chimneys that smoke; when it snows they are white. */
const roofs = (k: Tools, from: number, half: number, tower: 'dome' | 'spire' | 'none' = 'spire', at = 0.1): Card[] => {
  const { d, mood } = k;
  const night = mood.time === 'night';
  const beyond = (colour: string, shapes: readonly Shape[], lift: number, far: number): Card => { const c = k.card(colour, shapes, lift, far); return { ...c, tone: { ...c.tone, glow: night ? 0.2 : 0.85 } }; };
  const row = (low: number, high: number, wide: number) => {
    const [walls, caps, panes, pots]: Ring[][] = [[], [], [], []];
    for (let x = -half; x < half - 0.03; ) {
      const [w, h] = [Math.min(half - x, between(d, wide * 0.8, wide * 1.35)), from + between(d, low, high)];
      const peak = Math.min(w * 0.62, 0.075);
      walls.push(rect(x, 0, x + w - 0.002, h));
      caps.push(d() < 0.55 ? [[x - 0.006, h - 0.002], [x + w + 0.004, h - 0.002], [x + w / 2, h + peak]] : [[x - 0.006, h - 0.002], [x + w + 0.004, h - 0.002], [x + w * 0.86, h + peak * 0.7], [x + w * 0.14, h + peak * 0.7]]);
      const c = x + w * (d() < 0.5 ? 0.24 : 0.76);
      pots.push(box(c, h + peak * 0.2, w * 0.16, peak * 0.75), box(c, h + peak * 0.95 - 0.001, w * 0.22, 0.007));
      for (let y = h - 0.03; y > from - 0.12; y -= 0.036) for (const s of [0.3, 0.7]) if (d() < 0.62) panes.push(box(x + w * s, y, 0.013, 0.019));
      x += w;
    }
    return { walls, caps, panes, pots };
  };
  const [back, front] = [row(0.05, 0.12, 0.085), row(-0.03, 0.04, 0.115)];
  const snowy = mood.weather === 'snow';
  const top = from + 0.1;
  return [
    ...(tower === 'none' ? [] : [beyond('#8fa0ac', tower === 'dome' ? [box(at, 0, 0.15, top), turned(at, top, [[0.052, 0], [0.052, 0.03], [0.058, 0.034], [0.054, 0.066], [0.034, 0.096], [0.012, 0.108], [0.012, 0.13], [0.003, 0.135], [0.003, 0.16]])] : [box(at, 0, 0.044, top + 0.05), [[at - 0.03, top + 0.048], [at + 0.03, top + 0.048], [at, top + 0.16]]], 0.018, 0.5)]),
    beyond('#7d8594', back.walls, 0.022, 0.42), beyond(snowy ? '#e6edf2' : '#6a6f82', [...back.caps], 0.026, 0.38), beyond('#6a6f82', back.pots, 0.024, 0.38), { ...beyond(night || k.lit ? '#ffd27a' : '#c3cdd0', back.panes, 0.03, 0), ...(k.lit && { tone: { top: '#ffcf78', glow: 1.1 } }), thick: 0.002 },
    beyond('#9a7862', front.walls, 0.036, 0.16), beyond(snowy ? '#f6f8f8' : '#8c4a3c', [...front.caps], 0.042, 0.14), beyond('#6f4a3e', front.pots, 0.039, 0.14), { ...beyond('#e6dcc0', front.panes, 0.046, 0.05), ...(k.lit && { tone: { top: '#ffd98a', glow: 1.3 } }), thick: 0.002 },
  ];
};

/** A high desk to stand at, or to sit at on a high stool: a sloping top with a ledger on it. */
const highDesk = (k: Tools, x: number, s: number, wood: string, lift: number, part = `desk${x}`): Card[] => {
  const { d } = k;
  const at = (r: Ring): Ring => moved(r, x, 0, s);
  const c = (colour: string, n: number, shapes: Ring[], thick = 0.005): Card => k.card(colour, shapes.map(at), lift + n, 0, { part, thick });
  const slope = (u: number, v: number): Point => [u * (0.27 - 0.05 * v), 0.6 + 0.15 * v];
  const quad = (l: number, r: number, a: number, b: number): Ring => [slope(l, a), slope(r, a), slope(r, b), slope(l, b)];
  return [
    c(shift(wood, -0.1), 0, [...[-0.2, 0.2].map((q) => box(q, 0, 0.034, 0.5))]),
    c(shift(wood, -0.04), 0.006, [...[-0.245, 0.245].map((q) => turned(q, 0, [[0.026, 0], [0.018, 0.03], [0.026, 0.08], [0.017, 0.14], [0.017, 0.36], [0.026, 0.42], [0.026, 0.5]])), box(0, 0.1, 0.48, 0.028), box(0, 0.46, 0.54, 0.14)]),
    c(shift(wood, 0.05), 0.012, [box(-0.13, 0.482, 0.22, 0.092), box(0.13, 0.482, 0.22, 0.092), box(0, 0.585, 0.58, 0.022)]), c('#cf9f45', 0.018, [box(-0.13, 0.522, 0.05, 0.012), box(0.13, 0.522, 0.05, 0.012)], 0.004),
    c(wood, 0.0125, [quad(-1.04, 1.04, 0, 1)]), c(shift(wood, 0.1), 0.018, [quad(-1.04, 1.04, 0, 0.1)], 0.004), c('#4f6650', 0.0185, [quad(-0.86, 0.86, 0.14, 0.92)], 0.003),
    c('#cf9f45', 0.008, [box(0, 0.785, 0.42, 0.01), ...[-0.2, 0, 0.2].map((q) => box(q, 0.74, 0.01, 0.05))]),
    // The ledger: two pages full of columns.
    c('#8a3a30', 0.0225, [quad(-0.64, 0.66, 0.16, 0.9)], 0.003), c('#f3e8cd', 0.0265, [quad(-0.6, -0.005, 0.2, 0.86), quad(0.02, 0.62, 0.2, 0.86)], 0.003), c('#8d8272', 0.0305, [...many(6, (n) => n).flatMap((n) => [quad(-0.54, -0.54 + between(d, 0.2, 0.34), 0.3 + n * 0.085, 0.33 + n * 0.085), quad(-0.14, -0.05, 0.3 + n * 0.085, 0.33 + n * 0.085), ...(n > 2 ? [quad(0.08, 0.08 + between(d, 0.2, 0.34), 0.3 + n * 0.085, 0.33 + n * 0.085), quad(0.47, 0.56, 0.3 + n * 0.085, 0.33 + n * 0.085)] : [])])], 0.002), c('#a8322d', 0.0305, [quad(-0.18, -0.17, 0.2, 0.86), quad(0.43, 0.44, 0.2, 0.86)], 0.002),
    // Ink, and a feather in it.
    c('#2c3440', 0.012, [turned(0.19, 0.735, [[0.026, 0], [0.03, 0.02], [0.013, 0.032], [0.016, 0.042]])]), c('#f3ead6', 0.009, [frond(0.19, 0.77, 0.17, 1.15, 0.2, -0.1)]),
  ];
};
/** A stool with long legs. */
const highStool = (k: Tools, x: number, s: number, wood: string, lift: number): Card[] => k.piece(`stool${x}`, x, 0, s, [
  [shift(wood, -0.08), lift, [ribbon([[-0.05, 0.36], [-0.11, 0]], 0.026, 0.02), ribbon([[0.05, 0.36], [0.11, 0]], 0.026, 0.02), rect(-0.1, 0.09, 0.1, 0.108), rect(-0.08, 0.2, 0.08, 0.216)]], [shift(wood, 0.04), lift + 0.006, [ribbon([[0, 0.36], [0.006, 0.012]], 0.024, 0.02)]], [shift(wood, 0.1), lift + 0.011, [soft([[-0.115, 0.355], [-0.11, 0.39], [0, 0.398], [0.11, 0.39], [0.115, 0.355], [0, 0.347]], 3)]],
]);
/** Coins in piles: how high each of them is. */
const coins = (k: Tools, x: number, y: number, piles: number[], lift: number, s = 1): Card[] => [
  k.card('#b98a35', piles.map((n, m) => box(x + m * 0.036 * s, y, 0.031 * s, n * 0.0085 * s)), lift, 0, { part: 'coins' }), k.card('#e6bf5c', piles.flatMap((n, m) => many(n, (q) => box(x + m * 0.036 * s + (q % 2) * 0.002, y + q * 0.0085 * s + 0.0018, 0.031 * s, 0.005 * s))), lift + 0.006, 0, { part: 'coins', thick: 0.003 }),
];

const countingHouse = room('in an old counting-house or a clerk’s office of the 19th century: high desks, ledgers, many small window panes, a mean little coal fire, candles; Scrooge, Bartleby, Dickens, a bank, a merchant, a lawyer long ago', (k) => {
  const { d, card } = k;
  const [paint, wood] = pick(d, [['#7d8570', '#66452f'], ['#8a7a60', '#5a3d2c'], ['#6f7f82', '#6b4a33']] as const);
  const window = rect(-0.27, 0.5, 0.21, 0.93);
  const [iron, brass, hearth] = ['#2f2d32', '#cf9f45', 0.55];
  const rolls = many(20, (n): Point => [-0.755 + (n % 5) * 0.073, 0.6 + Math.floor(n / 5) * 0.077]);
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[-0.14, 0.87], [0.1, 0.87]], land: 'none', from: 0.56, half: 0.5 }), ...roofs(k, 0.6, 0.4, 'dome', -0.02)]),
      stand(-0.5, [
        ...k.wall({ high: 1.06, colour: paint, holes: [window], pattern: 'none' }), ...k.panelling(0.46, wood, 12),
        card(shift(wood, 0.12), [frame(window, 6, 4, 0.011, 0.024)], 0.014), card(shift(wood, 0.04), [box(-0.03, 0.455, 0.58, 0.026), box(-0.03, 0.952, 0.56, 0.03)], 0.022), card(shift(wood, 0.14), [box(-0.03, 0.976, 0.6, 0.014)], 0.029),
        // Pigeonholes, with a roll of paper in nearly every one.
        card('#33241e', [rect(-0.8, 0.585, -0.425, 0.915)], 0.022, 0.05), card('#e6d6b0', rolls.filter((_, n) => n % 7 !== 3).flatMap(([x, y], n) => [circle(x - 0.012, y + 0.018, 0.0145, 10), circle(x + 0.014, y + 0.018, 0.0125, 10), ...(n % 3 ? [circle(x + 0.002, y + 0.041, 0.013, 10)] : [])]), 0.028, 0.04), card('#a8322d', rolls.filter((_, n) => n % 3 === 1).map(([x, y]) => circle(x - 0.012, y + 0.018, 0.0055, 8)), 0.0355, 0.03, { thick: 0.003 }),
        card(wood, [{ ring: rect(-0.815, 0.572, -0.41, 0.93), holes: rolls.map(([x, y]) => rect(x - 0.032, y - 0.004, x + 0.032, y + 0.064)) }, rect(-0.835, 0.925, -0.39, 0.945)], 0.04, 0.03), card(shift(wood, 0.1), [rect(-0.84, 0.942, -0.385, 0.954), rect(-0.825, 0.565, -0.4, 0.575)], 0.047, 0.03, { thick: 0.004 }),
        card(shift(wood, -0.05), [rect(-HALF, 1.02, HALF, 1.07)], 0.03, 0.06), card(shift(wood, 0.03), [rect(-HALF, 1.052, HALF, 1.066)], 0.037, 0.05),
        // On a peg: a tall hat, and a muffler as long as the winter.
        card(brass, [circle(0.31, 0.79, 0.012, 8)], 0.03), card('#2f2b33', [soft([[0.275, 0.775], [0.27, 0.86], [0.31, 0.868], [0.35, 0.86], [0.345, 0.775]], 3), soft([[0.25, 0.775], [0.31, 0.764], [0.37, 0.775], [0.31, 0.787]], 3)], 0.036, 0.02, { part: 'hat' }), card('#8a3a34', [rect(0.273, 0.783, 0.347, 0.8)], 0.0425, 0.02, { part: 'hat', thick: 0.003 }), card('#c4573a', [ribbon(flow([[0.29, 0.745], [0.283, 0.66], [0.29, 0.56], [0.284, 0.49]], 4), 0.03), ribbon(flow([[0.32, 0.745], [0.33, 0.68], [0.322, 0.6]], 4), 0.03), circle(0.306, 0.745, 0.025, 12)], 0.03, 0.02, { part: 'hat' }), card('#e9d9b8', [0.51, 0.53, 0.63, 0.65].map((y) => box(0.287, y, 0.032, 0.009)).concat([0.62, 0.64].map((y) => box(0.324, y, 0.032, 0.009))), 0.0365, 0.02, { part: 'hat', thick: 0.003 }),
      ]),
      stand(-0.4, [
        // A fireplace as narrow as its master: one coal at a time.
        card('#1f191b', [box(hearth, 0, 0.24, 0.3)], 0), card('#6f4a3c', many(18, (n) => box(hearth - 0.09 + (n % 3) * 0.09 + (Math.floor(n / 3) % 2) * 0.04, 0.02 + Math.floor(n / 3) * 0.045, 0.08, 0.037)).map((r) => within(r, [hearth - 0.115, 0, hearth + 0.115, 0.29])).filter((r) => r.length > 2), 0.0055, 0, { thick: 0.002 }),
        ...k.fire(hearth, 0.105, 0.11, 0.095, 0.013), card('#2a2427', many(6, (n) => circle(hearth - 0.055 + n * 0.022, 0.1 + (n % 2) * 0.009, 0.0165, 7)), 0.033), card(iron, [...many(7, (n) => ribbon(flow([[hearth - 0.075 + n * 0.025, 0.055], [hearth - 0.079 + n * 0.0263, 0.09], [hearth - 0.081 + n * 0.027, 0.13]], 2), 0.007)), box(hearth, 0.05, 0.18, 0.01), box(hearth, 0.126, 0.185, 0.01), ribbon([[hearth - 0.075, 0.055], [hearth - 0.09, 0]], 0.012), ribbon([[hearth + 0.075, 0.055], [hearth + 0.09, 0]], 0.012)], 0.04),
        card(shift(wood, -0.07), [{ ring: box(hearth, 0, 0.42, 0.44), holes: [arch(hearth, 0.001, 0.215, 0.29, 14)] }], 0.034), card(shift(wood, 0.02), [...both([]), ...[-1, 1].flatMap((q) => [box(hearth + q * 0.165, 0.05, 0.055, 0.3), box(hearth + q * 0.165, 0, 0.075, 0.04), box(hearth + q * 0.165, 0.365, 0.075, 0.03)]), box(hearth, 0.33, 0.2, 0.045)], 0.041), card(shift(wood, 0.09), [box(hearth, 0.43, 0.5, 0.026)], 0.05), card(shift(wood, -0.02), [box(hearth, 0.41, 0.46, 0.022)], 0.0475),
        // On the mantelpiece: a clock that has no patience, and a candle.
        card(shift(wood, -0.03), [soft([[hearth - 0.075, 0.457], [hearth - 0.07, 0.56], [hearth, 0.615], [hearth + 0.07, 0.56], [hearth + 0.075, 0.457], [hearth, 0.455]], 4), box(hearth, 0.455, 0.17, 0.014)], 0.036, 0, { part: 'clock' }), card('#f3e8cd', [circle(hearth, 0.54, 0.041, 24)], 0.0425, 0, { part: 'clock' }), card(brass, [{ ring: circle(hearth, 0.54, 0.047, 24), holes: [circle(hearth, 0.54, 0.039, 24)] }, circle(hearth, 0.625, 0.01, 8)], 0.049, 0, { part: 'clock' }), card('#2c2624', [ribbon([[hearth, 0.54], [hearth + 0.002, 0.572]], 0.0055, 0.003), ribbon([[hearth, 0.54], [hearth - 0.02, 0.552]], 0.006, 0.004), ...many(12, (n) => circle(hearth + 0.034 * Math.sin(n * 0.5236), 0.54 + 0.034 * Math.cos(n * 0.5236), 0.0028, 5))], 0.0495, 0, { part: 'clock', thick: 0.002 }),
        card(brass, [turned(hearth + 0.17, 0.456, [[0.03, 0], [0.026, 0.008], [0.007, 0.014], [0.007, 0.04], [0.014, 0.046]])], 0.036), ...k.candles([[hearth + 0.17, 0.502, 0.05]], 0.04, 0.45, 0.45), card('#5f8fae', [turned(hearth - 0.17, 0.456, [[0.018, 0], [0.026, 0.03], [0.014, 0.06], [0.018, 0.07]], 1, 3)], 0.036),
        // The scuttle, nearly empty on purpose.
        card('#4a4348', [[[0.3, 0], [0.4, 0], [0.42, 0.085], [0.35, 0.105], [0.27, 0.115]], ribbon(flow([[0.3, 0.1], [0.32, 0.17], [0.39, 0.165], [0.41, 0.09]], 4), 0.009)], 0.03, 0, { part: 'scuttle' }), card('#25202a', [circle(0.32, 0.112, 0.018, 7), circle(0.35, 0.108, 0.015, 7)], 0.026, 0, { part: 'scuttle' }),
      ]),
      stand(-0.31, [
        ...highStool(k, -0.5, 0.62, wood, 0.0), ...highDesk(k, -0.3, 0.68, shift(wood, 0.04), 0.004, 'first'), ...highDesk(k, 0.1, 0.68, shift(wood, 0.02), 0.0045, 'second'),
        card(brass, [turned(-0.42, 0.512, [[0.03, 0], [0.026, 0.008], [0.008, 0.012], [0.008, 0.02]]), turned(-0.02, 0.512, [[0.03, 0], [0.026, 0.008], [0.008, 0.012], [0.008, 0.02]])], 0.018), ...k.candles([[-0.42, 0.53, 0.07], [-0.02, 0.53, 0.045]], 0.022, 0.8, 0.55),
      ]),
      stand(-0.2, [
        ...k.books([[-0.92, 0.02, -0.73, 0.82, 5]], 0.004, wood, 0.02, ['#7a3f34', '#4f5f50', '#8f6f42', '#5a4a48', '#a58a5c', '#e3cfa6']),
        // The cage where the money is paid out.
        card(shift(wood, -0.04), [rect(0.71, 0, 0.93, 0.4)], 0.004), card(shift(wood, 0.04), [{ ring: rect(0.71, 0, 0.93, 0.4), holes: [rect(0.74, 0.05, 0.91, 0.33)] }, rect(0.69, 0.395, 0.93, 0.42)], 0.01), card(shift(wood, 0.1), [rect(0.765, 0.075, 0.885, 0.305)], 0.0105, 0, { thick: 0.004 }),
        card(brass, [...many(6, (n) => rect(0.726 + n * 0.036, 0.42, 0.734 + n * 0.036, n > 0 && n < 5 ? 0.79 : 0.8)).flatMap((r) => { const [l, , q, t] = bounds(r); return l > 0.75 && l < 0.88 ? [rect(l, 0.55, q, t)] : [r]; }), arch(0.83, 0.42, 0.15, 0.13, 12).length ? { ring: arch(0.83, 0.42, 0.158, 0.14, 14), holes: [arch(0.83, 0.4205, 0.142, 0.131, 14)] } : [], rect(0.705, 0.78, 0.93, 0.795), rect(0.705, 0.66, 0.93, 0.669), ...many(6, (n) => star(0.73 + n * 0.036, 0.815, 0.017, 4, 0.4))] as Shape[], 0.014),
      ]),
      stand(0.43, [
        // The strongbox, with a lock as big as a fist, and what goes into it.
        card('#4f3a30', [rect(-0.93, 0, -0.58, 0.17)], 0.004, 0, { part: 'chest' }), card('#6b4d3a', [soft([[-0.935, 0.165], [-0.925, 0.205], [-0.86, 0.24], [-0.65, 0.24], [-0.585, 0.205], [-0.575, 0.165]], 3)], 0.01, 0, { part: 'chest' }), card('#5f4636', many(3, (n) => rect(-0.922, 0.008 + n * 0.054, -0.588, 0.054 + n * 0.054)), 0.0095, 0, { part: 'chest', thick: 0.003 }), card(iron, [-0.885, -0.755, -0.625].flatMap((x) => [box(x, 0, 0.024, 0.24)]).concat([rect(-0.94, 0.158, -0.57, 0.172), rect(-0.93, 0, -0.58, 0.012)]), 0.016, 0, { part: 'chest' }), card('#6f6c74', [-0.885, -0.755, -0.625].flatMap((x) => [0.03, 0.08, 0.13, 0.2].map((y) => circle(x, y, 0.0055, 6))), 0.0225, 0, { part: 'chest', thick: 0.003 }),
        card(brass, [box(-0.755, 0.075, 0.062, 0.062), { ring: arch(-0.755, 0.128, 0.044, 0.05, 10), holes: [arch(-0.755, 0.1285, 0.026, 0.04, 10)] }], 0.026, 0, { part: 'chest' }), card(iron, [circle(-0.755, 0.11, 0.008, 8), [[-0.759, 0.108], [-0.751, 0.108], [-0.748, 0.086], [-0.762, 0.086]]], 0.0325, 0, { part: 'chest', thick: 0.003 }), ...coins(k, -0.89, 0.235, [3, 6, 4], 0.002, 0.9),
        // Books that have been closed, one year on the other.
        ...many(5, (n): Card[] => { const [y, w, x] = [n * 0.039, 0.25 - (n % 3) * 0.022, 0.75 + (n % 2) * 0.014]; const colour = ['#7a3f34', '#4f5f50', '#8f6f42', '#3f5264', '#7a3f34'][n]; return [card(colour, [box(x, y, w, 0.037)], 0.004 + n * 0.0008, 0, { part: 'ledgers' }), card('#eadcb8', [rect(x + w / 2 - 0.022, y + 0.006, x + w / 2 + 0.002, y + 0.031)], 0.0125 + n * 0.0002, 0, { part: 'ledgers', thick: 0.003 }), card('#cf9f45', [box(x - w * 0.36, y, 0.008, 0.037), box(x - w * 0.28, y, 0.008, 0.037)], 0.0128 + n * 0.0002, 0, { part: 'ledgers', thick: 0.003 })]; }).flat(),
        ...coins(k, 0.67, 0.195, [5, 3], 0.008, 0.9), card('#f3e8cd', [[[0.76, 0.195], [0.86, 0.195], [0.868, 0.205], [0.765, 0.208]]], 0.008, 0, { part: 'ledgers' }), card(brass, [turned(0.81, 0.206, [[0.03, 0], [0.012, 0.012], [0.008, 0.03], [0.016, 0.042], [0.001, 0.052]])], 0.012, 0, { part: 'ledgers' }),
      ]),
    ],
    ground: k.ground('#7a5a42', 'planks', { on: [...k.sunlit(window, 6, 4, { from: -0.3, deep: 0.5, much: 0.6 }), k.laid('#efe4c8', [[[-0.24, 0.32], [-0.12, 0.29], [-0.09, 0.37], [-0.21, 0.4]], [[0.2, 0.05], [0.3, 0.07], [0.28, 0.14], [0.18, 0.12]]])] }),
    rows: { ...k.rows(0.66, 0.7), back: k.row(-0.22, 0.1, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.68], [-0.2, 0.2], [0.68, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.56], [-0.18, 0.18], [0.6, 1]]) },
    falls: 'dust',
    fire: k.burning([-0.1, 0.58, 0.0], 0.9, '#ffbe78'),
    light: { dark: Math.max(0.4, k.mood.dark), much: k.mood.light.much * 0.82 },
  };
});

/** The same cards, moved over. */
const aside = (cards: Card[], x: number, y = 0): Card[] => {
  const at = (r: Ring): Ring => r.map(([a, b]) => [a + x, b + y] as const);
  return cards.map((c) => ({ ...c, shapes: c.shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) })), ...(c.shine && { shine: { ...c.shine, at: [c.shine.at[0] + x, c.shine.at[1] + y] as [number, number] } }), ...(c.move?.about && { move: { ...c.move, about: [c.move.about[0] + x, c.move.about[1] + y] as [number, number] } }) }));
};
const nightClub = room('in a night club or a bar of the twenties: a small stage with coloured lamps, a mirror ball, round tables, a lit bar, a neon glass; jazz, dancing, gangsters, a singer, the small hours', (k) => {
  const { d, card, glows } = k;
  const [wall, deepRed, glowing] = pick(d, [['#5a3350', '#8e2f3c', '#e08a9a'], ['#2f5560', '#7d2f4a', '#e6a35a'], ['#5f2f34', '#3d3f6a', '#e6a35a']] as const);
  const [gold, dark] = ['#d3a13a', '#2f2632'];
  const fan = (r: number, a: number, b: number, y = 0.12): Ring => { const at = (q: number, v: number): Point => [v * Math.cos(q), y + v * Math.sin(q)]; return [at(a, 0.05), ...line(5, (t) => at(a + (b - a) * t, r) as [number, number]), at(b, 0.05)]; };
  const RAYS = 13;
  const beam = (n: number) => [Math.PI * (n / RAYS), Math.PI * ((n + 1) / RAYS)] as const;
  const stage = arch(0, 0.1, 0.9, 0.72, 30);
  const spots = many(46, (): Point => [between(d, -0.88, 0.88), between(d, 0.5, 1.0)]).filter(([x, y]) => Math.hypot(x, y - 0.4) > 0.5 && Math.hypot(x - 0.03, y - 0.92) > 0.14 && !(x > 0.45 && y < 0.95));
  const about: [number, number] = [0, 1.1];
  const lampAt = [-0.33, -0.2, -0.07, 0.07, 0.2, 0.33];
  const HUES = ['#ff7a5a', '#ffcf5a', '#6fc9b8', '#ffcf5a', '#c98ae0', '#ff7a5a'];
  const lamplit = (c: string) => ({ top: shift(blend(c, '#ffb27a', 0.15), 0), low: blend(c, wall, 0.5), high: 0.24, glow: 0.3 });
  const neon = (colour: string, shapes: Shape[], lift: number, at?: [number, number, number, number?, string?]): Card => glows(colour, shapes, lift, at, { always: true, tone: { top: colour, glow: 1.2 }, part: 'neon' });
  /** A round table under a cloth, with a little lamp and two glasses. */
  const table = (x: number, s: number, lift: number, cloth: string, shadeOf: string): Card[] => [
    card(shift(cloth, -0.1), [turned(x, 0, [[0.19 * s, 0], [0.175 * s, 0.24 * s], [0.17 * s, 0.33 * s]])], lift, 0, { part: `table${x}`, tone: lamplit(shift(cloth, -0.12)) }), card(cloth, [-0.72, -0.28, 0.18, 0.64].map((q): Ring => [[x + q * 0.172 * s, 0.33 * s], [x + (q + 0.22) * 0.172 * s, 0.33 * s], [x + (q + 0.3) * 0.192 * s, 0.003], [x + (q - 0.04) * 0.192 * s, 0.003]]), lift + 0.006, 0, { part: `table${x}`, thick: 0.004, tone: lamplit(cloth) }), card(shift(cloth, 0.08), [circle(x, 0.335 * s, 0.185 * s, 30, 0.13)], lift + 0.012, 0, { part: `table${x}`, tone: lamplit(shift(cloth, 0.05)) }),
    card(gold, [turned(x, 0.34 * s, [[0.04 * s, 0], [0.034 * s, 0.012 * s], [0.008 * s, 0.022 * s], [0.008 * s, 0.13 * s]])], lift + 0.016, 0, { part: `table${x}` }), glows(shadeOf, [soft([[x - 0.066 * s, 0.45 * s], [x - 0.05 * s, 0.53 * s], [x, 0.56 * s], [x + 0.05 * s, 0.53 * s], [x + 0.066 * s, 0.45 * s]], 4)], lift + 0.022, [x, 0.46 * s, 0.7, 0.5, '#ffbf7a'], { always: true, part: `table${x}` }), card(gold, many(9, (n) => circle(x + (n - 4) * 0.0155 * s, 0.443 * s, 0.006 * s, 6)), lift + 0.028, 0, { part: `table${x}`, thick: 0.003 }),
    card('#cfe0de', [-0.115, 0.112].map((q) => turned(x + q * s, 0.34 * s, [[0.022 * s, 0], [0.004 * s, 0.006 * s], [0.004 * s, 0.05 * s], [0.012 * s, 0.058 * s], [0.042 * s, 0.098 * s]])), lift + 0.018, 0, { part: `table${x}` }), card('#e6bf5c', [-0.115, 0.112].map((q) => turned(x + q * s, 0.396 * s, [[0.008 * s, 0], [0.034 * s, 0.032 * s]])), lift + 0.0245, 0, { part: `table${x}`, thick: 0.003 }),
  ];
  return {
    layers: [
      stand(-0.5, [
        ...k.wall({ high: 1.1, colour: wall, pattern: 'stripes', edge: '#8a6a3a' }),
        // The light of the ball, all over the walls.
        { ...glows('#ffe9c0', spots.map(([x, y]) => circle(x, y, between(d, 0.009, 0.016), 8, 0.7)), 0.012, undefined, { always: true }), tone: { top: blend(wall, '#ffe9c0', 0.6), glow: 0.7 }, thick: 0.002, move: { how: 'drift', far: 0.05, takes: 9 } },
        // A shell of gold behind the band.
        card(shift(deepRed, -0.08), [stage], 0.012), card(deepRed, many(RAYS, (n) => n).filter((n) => n % 2).map((n) => within(fan(0.72, ...beam(n)), [-0.45, 0.1, 0.45, 1]).map(([x, y]) => { const r = Math.hypot(x, y - 0.12); const most = 0.44; return r > most ? [(x / r) * most, 0.12 + ((y - 0.12) / r) * most * 1.12] as const : [x, y] as const; })), 0.019), card('#c9853f', many(RAYS, (n) => fan(0.2 + (n % 2) * 0.05, ...beam(n))), 0.026), card('#e6bf5c', many(RAYS, (n) => n).filter((n) => n % 2 === 0).map((n) => fan(0.17, ...beam(n))), 0.032, 0, { thick: 0.004 }),
        card(gold, [{ ring: grown(stage, 0.045).map(([x, y]): Point => [x, Math.max(0, y)]), holes: [stage] }], 0.026), card('#8a5a2a', [{ ring: grown(stage, 0.031).map(([x, y]): Point => [x, Math.max(0.02, y)]), holes: [grown(stage, 0.014).map(([x, y]): Point => [x, Math.max(0.09, y)])] }], 0.033, 0, { thick: 0.004 }), ...[0, 1].map((o) => glows(o ? '#ffb27a' : '#ffe9a8', many(26, (n) => n).filter((n) => n % 2 === o).map((n) => { const a = Math.PI * ((n + 0.5) / 26); return circle(0.472 * Math.cos(a), 0.37 + 0.475 * Math.sin(a), 0.0105, 9); }), 0.036 + o * 0.0004, o ? undefined : [0, 0.6, 1.4, 0.2, '#ffcf8a'], { always: true })),
        // A glass of neon, with an olive in it.
        ...aside([
        card(dark, [soft([[0.55, 0.62], [0.55, 0.98], [0.9, 0.98], [0.9, 0.62]].map(([x, y]) => [x, y] as Point), 1)], 0.03, 0, { part: 'neon' }), neon('#ff8fa8', [ribbon([[0.625, 0.92], [0.725, 0.79], [0.825, 0.92]], 0.013), ribbon([[0.622, 0.917], [0.828, 0.917]], 0.013), ribbon([[0.725, 0.79], [0.725, 0.68]], 0.013), ribbon(flow([[0.665, 0.67], [0.725, 0.682], [0.785, 0.67]], 4), 0.013)], 0.038, [0.725, 0.8, 0.8, 0.4, '#ff7a98']), neon('#7fe0cf', [ribbon([[0.655, 0.872], [0.795, 0.872]], 0.01), ribbon([[0.74, 0.83], [0.81, 0.965]], 0.009), ...many(3, (n) => ribbon(flow([[0.59 + n * 0.0, 0.64 + n * 0.0], [0.6, 0.65]], 1), 0.001)).slice(0, 0)], 0.0385), neon('#c6e06a', [{ ring: circle(0.735, 0.842, 0.022, 14), holes: [circle(0.735, 0.842, 0.011, 12)] }], 0.039), neon('#ffcf6a', [star(0.6, 0.73, 0.03, 4, 0.3), star(0.858, 0.76, 0.024, 4, 0.3), star(0.6, 0.83, 0.017, 4, 0.3)], 0.0392),
        ], -0.075),
      ]),
      stand(-0.4, [
        // Curtains that follow the arch.
        ...(() => { const cloth = (q: number): Ring => [[q * 0.45, 0.1], [q * 0.45, 0.37], ...line(14, (t) => [q * 0.45 * Math.cos(t * 1.36), 0.37 + 0.45 * Math.sin(t * 1.36)] as [number, number]), ...flow([[q * 0.094, 0.81], [q * 0.2, 0.66], [q * 0.37, 0.42], [q * 0.4, 0.34], [q * 0.37, 0.25], [q * 0.35, 0.1]], 6).slice(1)]; const folds = (q: number) => [[0.16, 0.8, 0.3, 0.6, 0.405], [0.25, 0.74, 0.35, 0.56, 0.42], [0.33, 0.67, 0.4, 0.52, 0.436]].map(([a, h, m, g, e]) => ribbon(flow([[q * a, h], [q * m, g], [q * (e + 0.004), 0.35], [q * (e - 0.012), 0.24], [q * (e - 0.018), 0.1]], 5), 0.006, 0.011)); return [card(shift(deepRed, 0.09), [cloth(1), cloth(-1)], 0.0), card(shift(deepRed, 0.01), [...folds(1), ...folds(-1)], 0.0065, 0, { thick: 0.003 }), card(gold, [-1, 1].map((q) => ribbon(flow([[q * 0.452, 0.36], [q * 0.42, 0.335], [q * 0.385, 0.345]], 4), 0.02)), 0.0105)]; })(),
        // The stage, and what they play on: drums, a double bass, and a microphone that waits.
        card('#6a4330', [rect(-0.5, 0, 0.5, 0.1)], 0.02), card('#a8744a', [rect(-0.52, 0.092, 0.52, 0.112)], 0.034), card(gold, many(12, (n) => arch(-0.458 + n * 0.0833, 0.012, 0.07, 0.07, 8)), 0.027), card('#7d4a30', many(12, (n) => arch(-0.458 + n * 0.0833, 0.012, 0.046, 0.05, 8)), 0.033, 0, { thick: 0.003 }),
        card(gold, [circle(-0.33, 0.34, 0.06, 18, 0.16), circle(-0.02, 0.36, 0.055, 18, 0.16), box(-0.33, 0.11, 0.007, 0.23), box(-0.02, 0.11, 0.007, 0.25)], 0.005, 0, { part: 'drums' }), card('#e9dcc0', [circle(-0.175, 0.205, 0.092, 28)], 0.014, 0, { part: 'drums' }), card(deepRed, [{ ring: circle(-0.175, 0.205, 0.098, 28), holes: [circle(-0.175, 0.205, 0.084, 28)] }, rect(-0.3, 0.2, -0.235, 0.26), rect(-0.115, 0.215, -0.045, 0.275)], 0.021, 0, { part: 'drums' }), card(gold, [star(-0.175, 0.205, 0.05, 8, 0.45), rect(-0.305, 0.255, -0.23, 0.265), rect(-0.305, 0.196, -0.23, 0.204), rect(-0.12, 0.27, -0.04, 0.28), rect(-0.12, 0.211, -0.04, 0.219), ribbon([[-0.28, 0.196], [-0.3, 0.11]], 0.006), ribbon([[-0.25, 0.196], [-0.24, 0.11]], 0.006), ribbon([[-0.09, 0.21], [-0.1, 0.11]], 0.006), ribbon([[-0.065, 0.21], [-0.055, 0.11]], 0.006)], 0.0275, 0, { part: 'drums', thick: 0.004 }),
        card('#8a4a26', [soft([[0.16, 0.125], [0.13, 0.17], [0.14, 0.225], [0.17, 0.25], [0.16, 0.285], [0.17, 0.33], [0.215, 0.365], [0.26, 0.33], [0.27, 0.285], [0.26, 0.25], [0.29, 0.225], [0.3, 0.17], [0.27, 0.125], [0.215, 0.117]], 4)], 0.008, 0, { part: 'bass' }), card('#b5703a', [soft([[0.165, 0.137], [0.142, 0.175], [0.152, 0.22], [0.182, 0.25], [0.172, 0.288], [0.18, 0.325], [0.215, 0.352], [0.25, 0.325], [0.258, 0.288], [0.248, 0.25], [0.278, 0.22], [0.288, 0.175], [0.265, 0.137], [0.215, 0.129]], 4)], 0.0145, 0, { part: 'bass', thick: 0.004 }), card('#3a2622', [box(0.215, 0.27, 0.017, 0.28), circle(0.215, 0.555, 0.014, 10), ribbon([[0.198, 0.525], [0.232, 0.525]], 0.007), ribbon([[0.198, 0.54], [0.232, 0.54]], 0.007), ribbon(flow([[0.18, 0.21], [0.185, 0.23], [0.178, 0.25]], 3), 0.005), ribbon(flow([[0.25, 0.21], [0.245, 0.23], [0.252, 0.25]], 3), 0.005), [[0.195, 0.2], [0.235, 0.2], [0.228, 0.212], [0.202, 0.212]]], 0.0195, 0, { part: 'bass', thick: 0.004 }),
        card('#b8c0c4', [box(0.06, 0.12, 0.007, 0.27), turned(0.06, 0.112, [[0.04, 0], [0.034, 0.01], [0.006, 0.016]]), soft([[0.036, 0.39], [0.034, 0.43], [0.06, 0.452], [0.086, 0.43], [0.084, 0.39], [0.06, 0.38]], 4)], 0.03, 0, { part: 'mike' }), card(dark, [...[0.4, 0.413, 0.426].map((y) => box(0.06, y, 0.038, 0.006))], 0.0365, 0, { part: 'mike', thick: 0.003 }),
        // Lamps in all colours along the front of the stage.
        ...['#ff8a6a', '#ffd76a', '#7fd0c0', '#d09ae6'].map((c, n) => glows(c, many(12, (m) => m).filter((m) => m % 4 === n).map((m) => circle(-0.458 + m * 0.0833, 0.036, 0.016, 12)), 0.0385 + n * 0.0003, [-0.4 + n * 0.27, 0.09, 0.5, 0.35, c], { always: true })),
      ]),
      stand(-0.3, [
        // The ball turns; coloured lamps look down.
        card(dark, [rect(-0.44, 0.985, 0.44, 1.0), ...lampAt.map((x) => box(x, 0.95, 0.007, 0.04)), ...lampAt.map((x): Ring => [[x - 0.018, 0.955], [x + 0.018, 0.955], [x + 0.034, 0.9], [x - 0.034, 0.9]])], 0.004), ...lampAt.map((x, n) => glows(HUES[n], [circle(x, 0.9, 0.031, 14, 0.36)], 0.011 + n * 0.0002, [x, 0.87, 0.4, 0.35, HUES[n]], { always: true })),
        card('#8a93a6', [circle(0, 0.76, 0.088, 32), box(0, 0.84, 0.006, 0.15), box(0, 0.843, 0.03, 0.014)], 0.02, 0, { part: 'ball', move: { how: 'rock', far: 0.03, takes: 5, about } }),
        ...['#e9eef2', '#c3cbd8', '#f6d9b0', '#c99ac0'].map((c, n) => glows(c, many(7 * 10, (m) => m).filter((m) => (m * 7 + Math.floor(m / 10) * 3) % 4 === n).flatMap((m): Ring[] => { const [r, q] = [Math.floor(m / 10), m % 10]; const v = -0.86 + (r + 0.5) * (1.72 / 7); const half = Math.sqrt(1 - v * v); const [a, b] = [-Math.PI / 2 + (q * Math.PI) / 10, -Math.PI / 2 + ((q + 1) * Math.PI) / 10].map((g) => Math.sin(g) * half * 0.085); return b - a < 0.004 ? [] : [rect(a + 0.0012, 0.76 + v * 0.086 - 0.0088, b - 0.0012, 0.76 + v * 0.086 + 0.0088)]; }), 0.0268 + n * 0.0002, n ? undefined : [0, 0.76, 0.6, 0.4, '#fff0d6'], { always: true, tone: { top: c, glow: 0.65 }, part: 'ball', thick: 0.0015, move: { how: 'rock', far: 0.03, takes: 5, about } })),
      ]),
      stand(-0.2, [
        // The bar, with its bottles against the light.
        card('#4a2f2a', [rect(-0.93, 0, -0.66, 0.88), rect(-0.93, 0.87, -0.64, 0.9)], 0.0), glows(glowing, [0.42, 0.57, 0.72].map((y) => rect(-0.915, y, -0.68, y + 0.13)), 0.0065, [-0.8, 0.6, 0.8, 0.5, '#ffbf7a'], { always: true, tone: { top: shift(glowing, 0.05), glow: 0.75 } }),
        ...['#3f6650', '#7a3a2a', '#c98f3a', '#3d5f7e', '#cfe0de'].map((c, n) => card(c, many(18, (m) => m).filter((m) => m % 5 === n).map((m) => { const [x, y, tall] = [-0.892 + (m % 6) * 0.0375, 0.422 + Math.floor(m / 6) * 0.15, between(d, 0.8, 1.05)]; return turned(x, y, m % 3 ? [[0.0125, 0], [0.0125, 0.05 * tall], [0.005, 0.068 * tall], [0.005, 0.1 * tall]] : [[0.015, 0], [0.016, 0.03], [0.006, 0.052], [0.006, 0.08 * tall]]); }), 0.0125 + n * 0.0003, 0, { part: 'bottles' })), card(gold, [0.41, 0.56, 0.71].map((y) => rect(-0.92, y, -0.675, y + 0.012)), 0.02),
        card(shift('#4a2f2a', 0.05), [rect(-0.93, 0, -0.62, 0.31)], 0.027), card(gold, [-0.885, -0.815, -0.745, -0.675].flatMap((x) => [{ ring: rect(x - 0.026, 0.05, x + 0.026, 0.26), holes: [rect(x - 0.02, 0.056, x + 0.02, 0.254)] } as Shape]).concat([rect(-0.93, 0.02, -0.62, 0.03)]), 0.0335, 0, { thick: 0.004 }), card('#8a5a3a', [rect(-0.93, 0.305, -0.6, 0.333)], 0.036), card('#cfe0de', [turned(-0.7, 0.333, [[0.02, 0], [0.004, 0.006], [0.004, 0.045], [0.036, 0.085]])], 0.03, 0, { part: 'drink' }), card('#c65a45', [turned(-0.7, 0.385, [[0.006, 0], [0.028, 0.026]])], 0.0365, 0, { part: 'drink', thick: 0.003 }),
        // On the other side a pillar, as they built them then.
        card('#4a2f3a', [rect(0.81, 0, 0.93, 1.02)], 0.004), card(gold, [...many(3, (n) => rect(0.827 + n * 0.033, 0.12, 0.836 + n * 0.033, 0.86)), rect(0.795, 0.06, 0.93, 0.08), rect(0.785, 0, 0.93, 0.03), ...many(4, (n) => rect(0.812 - n * 0.018, 0.88 + n * 0.036, 0.93, 0.9 + n * 0.036))], 0.0105),
      ]),
      stand(0.42, [...table(-0.74, 0.62, 0.004, '#efe2cc', '#ff9a8a'), ...table(0.76, 0.66, 0.0045, '#efe2cc', '#ffc46a')]),
    ],
    ground: k.ground('#5f4048', 'diamonds', { accent: '#33242e', on: [k.laid('#d3a13a', [{ ring: circle(0, 0.1, 0.42, 48, 0.62), holes: [circle(0, 0.1, 0.4, 48, 0.61)] }, star(0, 0.1, 0.19, 12, 0.45).map(([x, z]) => [x, 0.1 + (z - 0.1) * 0.62] as const)]), k.laid('#ffe9c05c', many(70, () => circle(between(d, -0.9, 0.9), between(d, -0.4, 0.66), between(d, 0.012, 0.022), 8, 0.6)))] }),
    rows: { ...k.rows(0.6, 0.55), back: k.row(-0.24, 0.08, 0.24, [[-1, -0.6], [0.7, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.62], [-0.2, 0.2], [0.72, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [-0.18, 0.18], [0.6, 1]]) },
    fire: k.burning([0, 0.5, 0.0], 1, '#ffb07a'),
    light: { ...dim(k, 0.62), dark: 0.95, key: '#e9b0c4', sky: '#b98ac0', floor: '#6a3f55', behind: '#1d1220' },
  };
});

const japanese = room('in a Japanese room: paper screens, straw mats, a low table with tea, an alcove with a scroll, a garden behind the open screens; a tea house, geishas, samurai at home, Kyoto', (k) => {
  const { d, mood, card, glows } = k;
  const [plaster, wood, silk] = pick(d, [['#cdb488', '#5f3f2b', '#a8323a'], ['#b9b48f', '#54331f', '#3d5f7e'], ['#d3b592', '#6a4630', '#6d4a6a']] as const);
  const [paper, gold, ink] = ['#f6ecd2', '#d8b04c', '#3a3633'];
  const night = mood.time === 'night';
  const way = rect(-0.3, 0.003, 0.28, 0.71);
  const beyond = (colour: string, shapes: readonly Shape[], lift: number, far: number): Card => { const c = card(colour, shapes, lift, far); return { ...c, tone: { ...c.tone, glow: night ? 0.22 : 0.9 } }; };
  const cloudy = (x: number, y: number, r: number, squash = 0.62): Ring => soft(many(11, (n) => { const a = (n / 11) * Math.PI * 2; const q = r * (n % 2 ? 1.08 : 0.9); return [x + q * Math.cos(a), y + q * squash * Math.sin(a)] as Point; }), 3);
  const snowy = mood.weather === 'snow';
  const [leafy, red] = [snowy ? '#e9f0f2' : '#4a7350', snowy ? '#f3f5f6' : pick(d, ['#c4472f', '#e39aa8'])];
  /** A screen of paper in a grid of thin wood. */
  const shoji = (l: number, r: number, foot: number, top: number, across: number, up: number): Outline => ({ ring: rect(l, foot, r, top), holes: many(across * up, (n) => { const [c, q] = [n % across, Math.floor(n / across)]; const [w, h] = [(r - l - 0.02) / across, (top - foot - 0.11) / up]; return rect(l + 0.01 + c * w + 0.003, foot + 0.1 + q * h + 0.003, l + 0.01 + (c + 1) * w - 0.003, foot + 0.1 + (q + 1) * h - 0.003); }) });
  const crane = (x: number, y: number, s: number, way1 = 1): [Ring[], Ring[], Ring[]] => { const at = (r: Ring) => moved(r, x, y, s, way1); return [[at(soft([[-0.3, 0.02], [-0.1, 0.12], [0.12, 0.08], [0.22, 0.0], [0.05, -0.07], [-0.15, -0.05]], 3)), at(soft([[-0.02, 0.08], [-0.16, 0.42], [-0.34, 0.6], [-0.22, 0.3], [-0.18, 0.06]], 3)), at(soft([[0.06, 0.08], [0.1, 0.4], [0.02, 0.66], [-0.08, 0.36], [-0.06, 0.08]], 3)), at(ribbon(flow([[0.18, 0.0], [0.32, 0.06], [0.44, 0.02]], 4), 0.05, 0.03))], [at(soft([[-0.34, 0.6], [-0.26, 0.5], [-0.24, 0.36], [-0.32, 0.46]], 2)), at(soft([[0.02, 0.66], [0.06, 0.54], [0.0, 0.46], [-0.03, 0.54]], 2)), at(ribbon([[-0.28, 0.0], [-0.5, -0.06]], 0.024, 0.01)), at(ribbon([[0.44, 0.02], [0.54, -0.005]], 0.022, 0.006)), at(ribbon(flow([[0.24, 0.04], [0.32, 0.06], [0.4, 0.04]], 2), 0.022))], [at(circle(0.42, 0.04, 0.026, 8))]]; };
  const [body, tips, crown] = crane(-0.77, 0.4, 0.23, 1);
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[-0.12, 0.6], [0.08, 0.62]], land: 'none', from: 0.3, half: 0.42, high: 0.86 }),
        // The garden: a far mountain, pines cut like clouds, a maple, a lantern of stone and steps across the pond.
        beyond(snowy ? '#cfdbe4' : '#8fa9b4', [[[-0.4, 0.3], [-0.2, 0.36], [-0.06, 0.52], [0.0, 0.52], [0.14, 0.38], [0.4, 0.3], [0.4, 0.1], [-0.4, 0.1]]], 0.018, 0.5), beyond('#f3f3ee', [[[-0.105, 0.47], [-0.06, 0.52], [0.0, 0.52], [0.05, 0.47], [0.02, 0.48], [-0.01, 0.462], [-0.04, 0.485], [-0.07, 0.465]]], 0.022, 0.2), beyond(snowy ? '#dfe8ea' : '#7f9f78', [hills(d, 0.4, 0.27, 0.34, 6)], 0.026, 0.3),
        beyond('#5a4438', [ribbon(flow([[-0.2, 0.14], [-0.17, 0.26], [-0.22, 0.36], [-0.17, 0.47]], 4), 0.022, 0.012), ribbon([[-0.2, 0.34], [-0.27, 0.38]], 0.011), ribbon([[0.2, 0.14], [0.215, 0.3]], 0.016, 0.01), ribbon([[0.21, 0.27], [0.16, 0.34]], 0.009, 0.005)], 0.031, 0.1), beyond(leafy, [cloudy(-0.16, 0.5, 0.065, 0.45), cloudy(-0.25, 0.41, 0.055, 0.42), cloudy(-0.13, 0.38, 0.045, 0.42), cloudy(-0.08, 0.23, 0.05, 0.6), cloudy(0.03, 0.215, 0.035, 0.6)], 0.036, 0.12), beyond(shift(leafy, 0.09), [cloudy(-0.17, 0.51, 0.042, 0.35), cloudy(-0.255, 0.418, 0.034, 0.35), cloudy(-0.09, 0.24, 0.03, 0.5)], 0.041, 0.1), beyond(red, [cloudy(0.21, 0.39, 0.08, 0.72), cloudy(0.14, 0.35, 0.045, 0.7), cloudy(0.26, 0.33, 0.045, 0.7)], 0.0365, 0.05), beyond(shift(red, 0.08), many(16, () => star(between(d, 0.12, 0.29), between(d, 0.31, 0.45), 0.013, 5, 0.45)), 0.0415, 0.03),
        beyond(snowy ? '#e6eef0' : '#7f9a62', [hills(d, 0.4, 0.15, 0.18, 5)], 0.044, 0.1), beyond('#6f9fae', [soft([[-0.2, 0.08], [-0.1, 0.13], [0.08, 0.135], [0.2, 0.1], [0.16, 0.06], [-0.08, 0.05]], 4)], 0.049, 0.08), beyond('#b8b0a2', [box(0.075, 0.15, 0.03, 0.055), box(0.075, 0.14, 0.055, 0.016), box(0.075, 0.2, 0.055, 0.012), [[0.03, 0.245], [0.12, 0.245], [0.088, 0.272], [0.062, 0.272]], circle(0.075, 0.28, 0.011, 8), ...[0.055, 0.095].map((x) => box(x, 0.21, 0.01, 0.036)), ...[-0.09, -0.02, 0.05, 0.12].map((x, n) => circle(x, 0.085 + n * 0.009, 0.021, 12, 0.4))], 0.054, 0.05), glows('#ffd98a', [box(0.075, 0.211, 0.03, 0.034)], 0.051, night ? [0.075, 0.23, 0.3, 0.4] : undefined),
        // The veranda.
        card('#8a5f3e', [rect(-0.42, 0, 0.42, 0.055)], 0.07), card('#a87a50', [rect(-0.42, 0.047, 0.42, 0.06)], 0.077, 0, { thick: 0.004 }),
      ]),
      stand(-0.5, [
        ...k.wall({ high: 1.02, colour: plaster, holes: [way], pattern: 'none' }),
        // The alcove: a scroll with a branch of plum, and one flower in a jar.
        card(shift(plaster, -0.12), [rect(0.48, 0.09, 0.9, 0.74)], 0.01, 0.12), ...aside([card(shift(silk, 0.02), [rect(0.6, 0.235, 0.78, 0.68)], 0.017, 0.06, { part: 'scroll' }), card(paper, [rect(0.618, 0.285, 0.762, 0.635)], 0.0235, 0.03, { part: 'scroll' }), card(ink, [ribbon(flow([[0.635, 0.3], [0.67, 0.38], [0.66, 0.45], [0.715, 0.53], [0.72, 0.6]], 5), 0.013, 0.004), ribbon(flow([[0.668, 0.42], [0.7, 0.44], [0.735, 0.43]], 4), 0.007, 0.002), ribbon(flow([[0.68, 0.48], [0.65, 0.53], [0.645, 0.57]], 4), 0.007, 0.002), rect(0.637, 0.52 + 0.06, 0.645, 0.625)], 0.0285, 0, { part: 'scroll', thick: 0.003 }), card('#c9474a', [[0.7, 0.45], [0.737, 0.437], [0.652, 0.545], [0.645, 0.58], [0.71, 0.545], [0.722, 0.6], [0.668, 0.4]].map(([x, y]) => star(x, y, 0.012, 5, 0.6)).concat([box(0.745, 0.298, 0.013, 0.016)]), 0.0325, 0, { part: 'scroll', thick: 0.003 }), card(ink, [rect(0.585, 0.222, 0.795, 0.238), rect(0.59, 0.676, 0.79, 0.688), ribbon([[0.64, 0.687], [0.69, 0.735], [0.74, 0.687]], 0.004)], 0.0245, 0, { part: 'scroll' })], -0.115),
        card(shift(wood, 0.08), [rect(0.46, 0, 0.93, 0.105)], 0.03, 0.05), card(shift(wood, 0.16), [rect(0.46, 0.092, 0.93, 0.108)], 0.037, 0.04), ...aside([card('#4f6f7a', [turned(0.855, 0.108, [[0.022, 0], [0.036, 0.03], [0.03, 0.06], [0.013, 0.078], [0.018, 0.09]], 1, 3)], 0.03, 0.02, { part: 'jar' }), card('#6a4a34', [ribbon(flow([[0.855, 0.19], [0.85, 0.26], [0.81, 0.33], [0.82, 0.4]], 4), 0.007, 0.003), ribbon(flow([[0.852, 0.25], [0.88, 0.31], [0.87, 0.36]], 4), 0.006, 0.002)], 0.026, 0.02, { part: 'jar' }), card('#f3c9cf', [[0.82, 0.4], [0.808, 0.35], [0.825, 0.31], [0.87, 0.36], [0.882, 0.315], [0.848, 0.275]].map(([x, y]) => star(x, y, 0.016, 5, 0.62)), 0.032, 0.02, { part: 'jar' })], -0.19),
        // Doors of gold paper with a crane on them.
        card('#dcb765', [rect(-0.915, 0.02, -0.625, 0.7)], 0.01, 0.06), card('#ecd28e', [cloudy(-0.84, 0.6, 0.07, 0.3), cloudy(-0.7, 0.56, 0.06, 0.28), cloudy(-0.85, 0.2, 0.06, 0.3), cloudy(-0.69, 0.16, 0.075, 0.3)], 0.0165, 0.05, { thick: 0.003 }), card('#fbf6e8', body, 0.021, 0.02, { part: 'crane', thick: 0.004 }), card(ink, tips, 0.026, 0.02, { part: 'crane', thick: 0.003 }), card('#c4322f', crown, 0.03, 0.02, { part: 'crane', thick: 0.003 }), card('#4f7447', many(5, (n) => frond(-0.905 + n * 0.018, 0.025, 0.15 + (n % 3) * 0.04, 1.25 - n * 0.09, 0.09, 0.15)), 0.0215, 0.03, { thick: 0.003 }),
        // Posts and beams, and a lattice over them.
        card(wood, [rect(-0.625, 0, -0.595, 0.98), rect(0.44, 0, 0.475, 0.98), rect(-HALF, 0.7, HALF, 0.74), rect(-HALF, 0.955, HALF, 1.03), rect(-HALF, 0, -0.3, 0.022), rect(-0.768, 0.02, -0.756, 0.7), rect(-HALF, 0.02, -0.915, 0.98), rect(0.905, 0.02, HALF, 0.98)], 0.038, 0.03), card(shift(wood, 0.1), [rect(-HALF, 0.728, HALF, 0.74), rect(-HALF, 1.012, HALF, 1.03)], 0.045, 0.02, { thick: 0.004 }), card(shift(wood, 0.04), [...many(22, (n) => rect(-0.585 + n * 0.0482, 0.74, -0.577 + n * 0.0482, 0.955)), rect(-0.595, 0.81, 0.44, 0.818), rect(-0.595, 0.88, 0.44, 0.888)], 0.0165, 0.04), { ...card(paper, [rect(-0.595, 0.74, 0.44, 0.955)], 0.0095, 0.04), tone: { ...mood.tone(paper), glow: 0.25 } }, card('#2f2a2a', [circle(-0.78, 0.33, 0.013, 12), circle(-0.744, 0.33, 0.013, 12)], 0.045, 0, { thick: 0.004 }),
      ]),
      stand(-0.42, [
        // The paper screens, pushed aside: the light comes through them.
        { shapes: [{ ring: rect(-0.585, 0.01, -0.29, 0.69) }, { ring: rect(0.27, 0.01, 0.43, 0.69) }], tone: { ...mood.tone(night ? '#f3d9a0' : paper), glow: night ? 0.55 : 0.6 }, lift: 0.004, thick: 0.004 }, card(wood, [shoji(-0.59, -0.285, 0, 0.7, 5, 7), shoji(0.265, 0.435, 0, 0.7, 3, 7)], 0.01), card(shift(wood, 0.1), [rect(-0.578, 0.014, -0.297, 0.088), rect(0.277, 0.014, 0.423, 0.088)], 0.0165, 0, { thick: 0.004 }),
      ]),
      stand(-0.3, [
        // A low table with tea, between two cushions.
        card(silk, [-0.3, 0.3].map((x) => soft([[x - 0.1, 0.004], [x - 0.108, 0.024], [x - 0.09, 0.042], [x, 0.046], [x + 0.09, 0.042], [x + 0.108, 0.024], [x + 0.1, 0.004]], 3)), 0.0), card(gold, [-0.3, 0.3].flatMap((x) => [circle(x, 0.026, 0.008, 8), ...[-1, 1].map((q) => ribbon([[x + q * 0.1, 0.024], [x + q * 0.118, 0.01]], 0.007))]), 0.0065, 0, { thick: 0.003 }),
        card(shift(wood, -0.05), [[[-0.16, 0], [-0.13, 0], [-0.12, 0.1], [-0.17, 0.1]], [[0.16, 0], [0.13, 0], [0.12, 0.1], [0.17, 0.1]], rect(-0.165, 0.078, 0.165, 0.1)], 0.01), card('#8e2f2a', [soft([[-0.2, 0.098], [-0.195, 0.118], [0, 0.122], [0.195, 0.118], [0.2, 0.098], [0, 0.095]], 3)], 0.018),
        ...k.piece('tea', -0.02, 0.118, 0.17, [['#5a3a2a', 0.015, [ribbon(flow([[-0.16, 0.3], [-0.12, 0.58], [0.12, 0.58], [0.16, 0.3]], 5), 0.035)]], ['#4f6b66', 0.02, [turned(0, 0, [[0.14, 0], [0.24, 0.1], [0.23, 0.24], [0.12, 0.32]], 1, 4), ribbon(flow([[0.18, 0.12], [0.3, 0.2], [0.34, 0.3]], 3), 0.075, 0.04)]], ['#6f8f88', 0.026, [turned(0, 0.31, [[0.12, 0], [0.06, 0.05], [0.02, 0.055], [0.028, 0.085]]), ribbon(flow([[-0.17, 0.1], [-0.17, 0.2], [-0.12, 0.26]], 3), 0.035, 0.015)]]]), card('#f3ead6', [-0.13, 0.095].map((x) => turned(x, 0.118, [[0.012, 0], [0.013, 0.004], [0.021, 0.014], [0.023, 0.033]], 1, 0)), 0.022, 0, { part: 'cups' }), card('#3d5f7e', [-0.13, 0.095].map((x) => turned(x, 0.136, [[0.0225, 0], [0.023, 0.005]])), 0.0275, 0, { part: 'cups', thick: 0.003 }), card('#a8323a', [box(0.145, 0.12, 0.05, 0.007)], 0.021), card('#f0b9c0', [circle(0.135, 0.135, 0.01, 10), circle(0.155, 0.135, 0.01, 10)], 0.022, 0, { part: 'sweets' }),
      ]),
      stand(-0.2, [
        // A kimono spread out on its rack, and a screen of two leaves.
        card('#2f2422', [rect(-0.93, 0.68, -0.64, 0.697), rect(-0.915, 0, -0.9, 0.72), rect(-0.67, 0, -0.655, 0.72), rect(-0.93, 0, -0.88, 0.016), rect(-0.69, 0, -0.635, 0.016)], 0.0, 0, { part: 'kimono' }), card(silk, [[[-0.81, 0.7], [-0.76, 0.7], [-0.66, 0.69], [-0.645, 0.42], [-0.71, 0.41], [-0.715, 0.5], [-0.7, 0.09], [-0.87, 0.09], [-0.855, 0.5], [-0.86, 0.41], [-0.925, 0.42], [-0.91, 0.69]]], 0.0065, 0, { part: 'kimono' }), card(shift(silk, -0.1), [ribbon([[-0.785, 0.7], [-0.785, 0.09]], 0.007), ribbon([[-0.713, 0.67], [-0.715, 0.5]], 0.005), ribbon([[-0.858, 0.67], [-0.855, 0.5]], 0.005)], 0.0135, 0, { part: 'kimono', thick: 0.003 }), card(paper, [ribbon([[-0.81, 0.703], [-0.785, 0.63]], 0.012), ribbon([[-0.76, 0.703], [-0.785, 0.63]], 0.012), ...[[-0.83, 0.17], [-0.79, 0.13], [-0.735, 0.16], [-0.845, 0.255], [-0.755, 0.225], [-0.72, 0.27], [-0.8, 0.31], [-0.895, 0.48], [-0.675, 0.475], [-0.885, 0.56], [-0.68, 0.57]].map(([x, y], n) => star(x, y, n % 3 ? 0.021 : 0.027, 5, 0.66))], 0.0135, 0, { part: 'kimono', thick: 0.003 }), card(gold, [[-0.83, 0.17], [-0.79, 0.13], [-0.735, 0.16], [-0.845, 0.255], [-0.755, 0.225], [-0.72, 0.27], [-0.8, 0.31], [-0.895, 0.48], [-0.675, 0.475], [-0.885, 0.56], [-0.68, 0.57]].map(([x, y]) => circle(x, y, 0.0065, 7)).concat([rect(-0.868, 0.092, -0.702, 0.104)]), 0.0175, 0, { part: 'kimono', thick: 0.003 }),
        card(wood, [[[0.66, 0], [0.8, 0.02], [0.8, 0.66], [0.66, 0.64]], [[0.8, 0.02], [0.93, 0], [0.93, 0.64], [0.8, 0.66]]], 0.002, 0, { part: 'screen' }), card('#dcb765', [[[0.672, 0.016], [0.792, 0.034], [0.792, 0.646], [0.672, 0.628]]], 0.0085, 0, { part: 'screen' }), card('#cba552', [[[0.808, 0.034], [0.925, 0.016], [0.925, 0.628], [0.808, 0.646]]], 0.0085, 0, { part: 'screen' }), card('#54402f', [ribbon(flow([[0.71, 0.04], [0.74, 0.18], [0.71, 0.32], [0.77, 0.44]], 5), 0.026, 0.012), ribbon(flow([[0.82, 0.46], [0.86, 0.42], [0.91, 0.44]], 4), 0.012, 0.005), ribbon(flow([[0.725, 0.27], [0.76, 0.3], [0.785, 0.29]], 3), 0.011, 0.005)], 0.0145, 0, { part: 'screen', thick: 0.004 }), card('#3f6650', [cloudy(0.735, 0.5, 0.058, 0.42), cloudy(0.76, 0.33, 0.034, 0.5), cloudy(0.7, 0.37, 0.03, 0.5), cloudy(0.88, 0.47, 0.05, 0.45), cloudy(0.86, 0.3, 0.036, 0.4)].map((r) => within(r, bounds(r)[0] > 0.8 ? [0.808, 0, 0.925, 1] : [0.672, 0, 0.792, 1])), 0.0195, 0, { part: 'screen', thick: 0.004 }), card('#c4472f', [circle(0.87, 0.565, 0.03, 20)], 0.0145, 0, { part: 'screen', thick: 0.004 }), card('#efe0b0', [cloudy(0.72, 0.14, 0.045, 0.3), cloudy(0.88, 0.12, 0.045, 0.3)].map((r) => within(r, bounds(r)[0] > 0.8 ? [0.808, 0, 0.925, 1] : [0.672, 0, 0.792, 1])), 0.0195, 0, { part: 'screen', thick: 0.003 }),
      ]),
      stand(0.43, [
        // A lamp of paper on the floor, and a brazier with the kettle.
        { ...glows('#ffdc98', [rect(0.7, 0.05, 0.82, 0.31)], 0.004, [0.76, 0.19, 0.9, 0.6], { always: true, part: 'andon' }), tone: { top: '#ffd68c', low: '#fff0c0', high: 0.3, glow: k.lit ? 1 : 0.5 } }, card('#3a2822', [rect(0.69, 0, 0.705, 0.335), rect(0.815, 0, 0.83, 0.335), rect(0.68, 0.036, 0.84, 0.052), rect(0.68, 0.31, 0.84, 0.324), rect(0.757, 0.05, 0.763, 0.31), rect(0.7, 0.135, 0.82, 0.141), rect(0.7, 0.225, 0.82, 0.231), ribbon(flow([[0.7, 0.33], [0.72, 0.385], [0.8, 0.385], [0.82, 0.33]], 4), 0.008)], 0.011, 0, { part: 'andon' }),
        ...k.piece('hibachi', -0.76, 0, 1, [['#3d5f7e', 0.004, [turned(0, 0, [[0.07, 0], [0.074, 0.012], [0.105, 0.05], [0.112, 0.1], [0.1, 0.135]], 1, 3)]], ['#f3ead6', 0.0105, [ribbon(line(24, (t) => [-0.1 + 0.2 * t, 0.066 + 0.014 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number]), 0.006), ribbon(line(24, (t) => [-0.092 + 0.184 * t, 0.046 + 0.013 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number]), 0.005), turned(0, 0.132, [[0.106, 0], [0.106, 0.01]])]]]), glows('#ff8a3a', [soft([[-0.84, 0.14], [-0.82, 0.156], [-0.76, 0.16], [-0.7, 0.156], [-0.68, 0.14]], 3)], 0.001, [-0.76, 0.16, 0.45, 0.4, '#ff9a4a'], { always: true }), ...kettle(k, -0.76, 0.15, 0.27, '#3a3638', 0.002),
      ]),
    ],
    ground: (() => {
      // Mats of straw, two by one, with their dark hems.
      const mats: Rect[] = [[-0.955, -0.7, -0.32, -0.38], [-0.32, -0.7, 0.32, -0.38], [0.32, -0.7, 0.955, -0.38], [-0.955, -0.38, -0.64, 0.26], [-0.64, -0.38, 0, -0.06], [0, -0.38, 0.64, -0.06], [0.64, -0.38, 0.955, 0.26], [-0.64, -0.06, 0, 0.26], [0, -0.06, 0.64, 0.26], [-0.955, 0.26, -0.32, 0.58], [-0.32, 0.26, 0.32, 0.58], [0.32, 0.26, 0.955, 0.58], [-0.955, 0.58, -0.32, 0.7], [-0.32, 0.58, 0.32, 0.7], [0.32, 0.58, 0.955, 0.7]];
      const long = ([l, b, r, t]: Rect) => r - l > t - b;
      return { ...k.floor('#c3b27a'), flat: [
        ...[0, 1, 2].map((q) => k.laid(k.veil([0.02, 0.07, -0.08][q]), mats.filter((_, n) => n % 3 === q).map((m) => rect(m[0] + 0.004, m[1] + 0.004, m[2] - 0.004, m[3] - 0.004)))), k.laid(k.veil(0.07), mats.flatMap((m) => (long(m) ? many(Math.floor((m[2] - m[0]) / 0.03), (n) => rect(m[0] + n * 0.03, m[1], m[0] + n * 0.03 + 0.006, m[3])) : many(Math.floor((m[3] - m[1]) / 0.03), (n) => rect(m[0], m[1] + n * 0.03, m[2], m[1] + n * 0.03 + 0.006))))),
        k.laid('#4a5a4a', mats.flatMap((m) => (long(m) ? [rect(m[0], m[1] + 0.001, m[2], m[1] + 0.019), rect(m[0], m[3] - 0.019, m[2], m[3] - 0.001)] : [rect(m[0] + 0.001, m[1], m[0] + 0.019, m[3]), rect(m[2] - 0.019, m[1], m[2] - 0.001, m[3])]))), ...k.sunlit(way, 1, 1, { from: -0.46, deep: 0.42, much: 0.8 }),
      ] };
    })(),
    rows: { ...k.rows(0.62, 0.7), back: k.row(-0.24, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.62], [-0.2, 0.2], [0.62, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.62, 1]]) },
    fire: k.burning([0.6, 0.35, 0.2], 0.9, '#ffcf8a'),
    light: { dark: Math.max(0.35, mood.dark), much: mood.light.much * 0.95 },
  };
});

/** Stairs in a tower, by the light of a torch or only of the moon. */
const stairInTower = (when: string, flames: boolean) => room(when, (k) => {
  const { d, mood, card } = k;
  const stone = pick(d, ['#7f8490', '#8a8377', '#76827f']);
  const [iron, pale, dark] = ['#2b292e', shift(stone, 0.1), shift(stone, -0.16)];
  const night = mood.time === 'night';
  const slit = (x: number, y: number, h: number): Ring => [[x - 0.017, y], [x + 0.017, y], [x + 0.017, y + h * 0.42], [x + 0.05, y + h * 0.42], [x + 0.05, y + h * 0.56], [x + 0.017, y + h * 0.56], [x + 0.017, y + h * 0.94], [x, y + h], [x - 0.017, y + h * 0.94], [x - 0.017, y + h * 0.56], [x - 0.05, y + h * 0.56], [x - 0.05, y + h * 0.42], [x - 0.017, y + h * 0.42]];
  const slits = [slit(-0.5, 0.62, 0.24), slit(-0.05, 0.74, 0.24)];
  // Up there the wall is broken, and one sees the sky.
  const jag = many(26, (_, t) => ({ x: -HALF + 2 * HALF * t, y: between(d, -0.03, 0.03) }));
  const high: High = (x) => { const step = jag[Math.min(25, Math.round(((x + HALF) / (2 * HALF)) * 25))].y; return 1.2 + step; };
  const gap: Ring = [[0.2, 0.96], [0.24, 0.93], [0.3, 0.95], [0.36, 0.91], [0.44, 0.93], [0.5, 0.92], [0.55, 0.97], [0.6, 1.0], [0.57, 1.05], [0.5, 1.09], [0.43, 1.075], [0.36, 1.1], [0.28, 1.08], [0.23, 1.03]];
  /** Steps from here to there; those that are gone are left out. */
  const flight = (from: Point, to: Point, count: number, gone: number[], tall: number): { risers: Ring[]; treads: Ring[]; joints: Ring[]; under: Ring[] } => {
    const [w, h] = [(to[0] - from[0]) / count, (to[1] - from[1]) / count];
    const steps = many(count, (n) => n).filter((n) => !gone.includes(n)).map((n) => ({ n, x: from[0] + n * w, y: from[1] + (n + 1) * h }));
    const at = (a: number, b: number, c: number, e: number): Ring => rect(Math.min(a, c), b, Math.max(a, c), e);
    return {
      under: steps.map(({ x, y }): Ring => [[x, Math.max(0, y - tall)], [x + w * 1.04, Math.max(0, y - tall + h)], [x + w * 1.04, y - 0.01], [x, y - 0.01]]), risers: steps.map(({ x, y }) => at(x, Math.max(0, y - h - 0.012), x + w * 1.04, y)), treads: steps.map(({ x, y }) => at(x - w * 0.12, y - 0.012, x + w * 1.06, y + 0.006)),
      joints: steps.flatMap(({ n, x, y }) => (y - h * 2 < 0.03 ? [] : [at(x + w * (n % 2 ? 0.3 : 0.62), Math.max(0.01, y - h * 1.85), x + w * (n % 2 ? 0.34 : 0.66), y - h - 0.012)])),
    };
  };
  const [first, second] = [flight([-0.72, 0], [0.5, 0.66], 12, [8], 0.2), flight([0.93, 0.64], [0.36, 0.98], 6, [], 0.13)];
  const torch = (x: number, y: number, s: number, lift: number): Card[] => [
    card(iron, [turned(x, y, [[0.02 * s, 0], [0.035 * s, 0.1 * s], [0.06 * s, 0.24 * s], [0.07 * s, 0.3 * s]]), box(x, y + 0.12 * s, 0.16 * s, 0.03 * s)], lift + 0.02, 0, { part: 'torch' }), k.glows('#d9481a', [flame(x, y + 0.26 * s, 0.46 * s)], lift, [x, y + 0.42 * s, 2.4 * s, 0.55, '#ff8a3a'], { always: true, tone: { top: '#d9481a', low: '#f08a2a', high: y + s * 0.6, glow: 0.8 }, part: 'torch', move: { how: 'rock', far: 0.07, takes: 1.1, about: [x, y + 0.26 * s] } }), k.glows('#ffc24a', [flame(x, y + 0.27 * s, 0.27 * s, -0.08)], lift + 0.008, undefined, { always: true, part: 'torch', move: { how: 'rock', far: 0.09, takes: 0.8, about: [x, y + 0.26 * s] } }),
  ];
  const beam = ([x, y]: Point, lean: number): Ring => [[x - 0.016, y + 0.2], [x + 0.016, y + 0.2], [x + lean + 0.09, 0.02], [x + lean - 0.09, 0.02]];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.29, 1.07], [0.31, 1.06]], land: 'none', half: 0.86, high: 1.12, from: 0.5 })),
      stand(-0.5, [
        ...k.wall({ high, colour: stone, second: shift(stone, 0.05), holes: [...slits, gap], pattern: 'blocks', far: 0.1 }), card(shift(stone, -0.08), many(26, () => { const [x, y] = [between(d, -0.88, 0.8), between(d, 0.05, 0.82)]; return rect(x, y, x + 0.11, y + 0.05); }).filter((r) => slits.every((s) => { const [l, b, q, t] = bounds(s); return r[0][0] > q + 0.02 || r[1][0] < l - 0.02 || r[0][1] > t + 0.02 || r[2][1] < b - 0.02; })), 0.0105, 0.1, { thick: 0.003 }),
        card(pale, slits.map((s) => ({ ring: rect(bounds(s)[0] - 0.022, bounds(s)[1] - 0.024, bounds(s)[2] + 0.022, bounds(s)[3] + 0.026), holes: [s] })), 0.014, 0.08),
        // The moon falls in through the slits.
        { shapes: [beam([-0.5, 0.64], 0.2), beam([-0.05, 0.76], 0.22)].map((ring) => ({ ring })), tone: { top: blend(stone, night ? '#cfdcff' : mood.sun, 0.5), low: blend(stone, night ? '#a9b8e6' : mood.sun, 0.12), high: 0.7, glow: 0.22 }, lift: 0.0125, thick: 0.002, shine: { at: [-0.46, 0.7], wide: 0.6, much: 0.3, colour: night ? '#cfdcff' : mood.sun } },
        // A door at the top, and ivy that has found its way in.
        card('#1b181c', [arch(0.68, 0.655, 0.22, 0.3, 14)], 0.012, 0), card(pale, k.d() < 2 ? [arch(0.68, 0.655, 0.22, 0.3, 14)].map((a) => ({ ring: grown(a, 0.026).map(([x, y]): Point => [x, Math.max(0.65, y)]), holes: [a] })) : [], 0.0185, 0.06), card('#5a3f2e', [[[0.57, 0.66], [0.655, 0.64], [0.655, 0.93], [0.57, 0.86]]], 0.024, 0.02), card(iron, [[[0.57, 0.71], [0.655, 0.694], [0.655, 0.711], [0.57, 0.727]], [[0.57, 0.81], [0.655, 0.844], [0.655, 0.861], [0.57, 0.827]], circle(0.64, 0.765, 0.01, 8)], 0.0305, 0.02, { thick: 0.004 }),
      ]),
      stand(-0.42, [
        card(dark, first.under, 0.0), card(stone, first.risers, 0.012), card(shift(stone, -0.09), first.joints, 0.0072, 0, { thick: 0.003 }), card(shift(stone, 0.13), first.treads, 0.02),
        // Where the step is gone, splinters of stone, and darkness.
        card(shift(stone, -0.05), [[[0.09, 0.27], [0.1, 0.37], [0.115, 0.35], [0.105, 0.31], [0.118, 0.28]], [[0.205, 0.4], [0.192, 0.36], [0.2, 0.33], [0.185, 0.29], [0.21, 0.3]]], 0.0145, 0, { thick: 0.004 }),
        // A rope to hold on to, through rings of iron.
        card(iron, many(6, (n) => ({ ring: circle(-0.6 + n * 0.215, 0.28 + n * 0.116, 0.015, 12), holes: [circle(-0.6 + n * 0.215, 0.28 + n * 0.116, 0.008, 10)] })), 0.004), card('#c9a870', [...many(5, (n) => (n === 3 ? ribbon(flow([[-0.6 + n * 0.215, 0.278 + n * 0.116], [-0.58 + n * 0.215, 0.2 + n * 0.116], [-0.585 + n * 0.215, 0.13 + n * 0.116]], 4), 0.009, 0.004) : ribbon(line(8, (t) => [-0.6 + (n + t) * 0.215, 0.28 + (n + t) * 0.116 - 0.045 * Math.sin(Math.PI * t)] as [number, number]), 0.009)))], 0.0095, 0, { thick: 0.004 }),
      ]),
      ...(flames ? [stand(-0.335, torch(-0.27, 0.42, 0.4, 0.004))] : []),
      stand(-0.21, [
        // The stair goes on over our heads; the wall comes round on both sides.
        card(dark, [[[-0.93, 0], [-0.8, 0], [-0.79, 0.2], [-0.81, 0.4], [-0.78, 0.6], [-0.8, 0.85], [-0.76, 1.0], [-0.93, 1.03]], [[0.93, 0], [0.79, 0], [0.8, 0.3], [0.78, 0.55], [0.93, 0.56]]], 0.0), card(stone, [...many(12, (n) => rect(-0.925, 0.01 + n * 0.083, n % 2 ? -0.87 : -0.84, 0.083 + n * 0.083)), ...many(12, (n) => rect(n % 2 ? -0.862 : -0.832, 0.01 + n * 0.083, -0.805, 0.083 + n * 0.083)), ...many(6, (n) => rect(n % 2 ? 0.87 : 0.84, 0.01 + n * 0.083, 0.925, 0.083 + n * 0.083)), ...many(6, (n) => rect(0.805, 0.01 + n * 0.083, n % 2 ? 0.862 : 0.832, 0.083 + n * 0.083))], 0.0065, 0, { thick: 0.004 }),
        card(shift(dark, 0.02), second.under, 0.01), card(shift(stone, 0.02), second.risers, 0.017), card(shift(stone, 0.14), second.treads, 0.025), card(shift(stone, -0.02), [[[0.36, 0.855], [0.335, 0.9], [0.35, 0.93], [0.325, 0.96], [0.37, 0.975], [0.4, 0.9]]], 0.0235),
        card('#4f7447', [...many(11, (n, t) => leaf(-0.84 + 0.05 * Math.sin(t * 9), 0.98 - 0.52 * t, 0.055, n % 2 ? -0.5 : -2.6, 0.42)), ribbon(flow([[-0.86, 1.02], [-0.8, 0.86], [-0.87, 0.7], [-0.82, 0.5], [-0.84, 0.43]], 5), 0.008, 0.003)], 0.013, 0, { part: 'ivy', move: { how: 'rock', far: 0.012, takes: 6, about: [-0.84, 1] } }), card('#7d9a5f', many(8, (n, t) => leaf(-0.835 + 0.05 * Math.sin(t * 8 + 1), 0.93 - 0.46 * t, 0.042, n % 2 ? -2.3 : -0.8, 0.42)), 0.019, 0, { part: 'ivy', thick: 0.004, move: { how: 'rock', far: 0.012, takes: 6, about: [-0.84, 1] } }),
        // An owl on the edge of nothing.
        ...k.piece('owl', 0.45, 0.98, 0.12, [['#7a5a3e', 0.026, [soft([[-0.28, 0], [-0.36, 0.4], [-0.33, 0.8], [-0.36, 1.05], [-0.2, 0.96], [0, 1.0], [0.2, 0.96], [0.36, 1.05], [0.33, 0.8], [0.36, 0.4], [0.28, 0], [0, -0.05]], 4)]], ['#c9a878', 0.032, [soft([[-0.17, 0.06], [-0.2, 0.36], [0, 0.52], [0.2, 0.36], [0.17, 0.06], [0, 0.0]], 4), circle(-0.145, 0.73, 0.15, 18), circle(0.145, 0.73, 0.15, 18)]], ['#ffcf5a', 0.037, [circle(-0.145, 0.73, 0.1, 16), circle(0.145, 0.73, 0.1, 16)]], ['#2a2224', 0.041, [circle(-0.135, 0.73, 0.052, 12), circle(0.135, 0.73, 0.052, 12)]], ['#d3a13a', 0.0385, [[[-0.045, 0.66], [0.045, 0.66], [0, 0.53]]]], ['#5a4030', 0.0365, [0.14, 0.26, 0.38].flatMap((y, n) => many(3 - (n % 2), (m) => [[(m - (n % 2 ? 0.5 : 1)) * 0.11 - 0.03, y + 0.03], [(m - (n % 2 ? 0.5 : 1)) * 0.11 + 0.03, y + 0.03], [(m - (n % 2 ? 0.5 : 1)) * 0.11, y - 0.03]] as Ring))]]),
      ]),
      stand(0.43, [
        // What fell down.
        ...[[-0.8, 0.0, 0.17, 0.09, 0], [-0.66, 0, 0.12, 0.06, 1], [-0.76, 0.088, 0.1, 0.055, 2], [0.84, 0, 0.14, 0.075, 3]].flatMap(([x, y, w, h, n]): Card[] => [card(shift(stone, -0.04), [[[x - w / 2, y], [x + w / 2, y], [x + w * 0.47, y + h * 0.8], [x + w * 0.2, y + h], [x - w * 0.36, y + h * 0.94], [x - w * 0.52, y + h * 0.5]]], 0.004 + n * 0.0011, 0, { part: 'rubble' }), card(pale, [[[x - w * 0.36, y + h * 0.94], [x + w * 0.2, y + h], [x + w * 0.47, y + h * 0.8], [x + w * 0.1, y + h * 0.72], [x - w * 0.4, y + h * 0.68]]], 0.0102 + n * 0.0011, 0, { part: 'rubble', thick: 0.003 })]),
        card(iron, [{ ring: circle(0.7, 0.03, 0.03, 16), holes: [circle(0.7, 0.03, 0.02, 14)] }, ...many(4, (n) => ({ ring: circle(0.655 - n * 0.032, 0.014, 0.02, 12, 0.62), holes: [circle(0.655 - n * 0.032, 0.014, 0.012, 10, 0.5)] }))], 0.006, 0, { part: 'chain' }), card('#4f7447', [frond(-0.88, 0, 0.13, 1.9, 0.14, 0.4), frond(-0.88, 0, 0.15, 1.3, 0.14, 0.4), frond(-0.88, 0, 0.12, 0.8, 0.14, 0.4), frond(0.92, 0, 0.12, 2.1, 0.14, 0.4), frond(0.91, 0, 0.13, 1.5, 0.14, 0.4)], 0.013, 0, { part: 'fern' }),
      ]),
    ],
    ground: k.ground(shift(stone, -0.02), 'flags', { on: [k.laid(night ? '#cfdcff2e' : '#fff0c03a', [[[-0.4, -0.42], [-0.26, -0.42], [-0.06, 0.12], [-0.3, 0.16]], [[0.08, -0.42], [0.24, -0.42], [0.46, 0.1], [0.22, 0.14]]]), k.laid(k.veil(0.12), many(9, () => circle(between(d, -0.9, 0.9), between(d, -0.4, 0.6), between(d, 0.015, 0.04), 9, 0.7)))] }),
    rows: { ...k.rows(0.7, 0.55), back: k.row(-0.26, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.6, 1]]) },
    falls: 'dust',
    fire: flames ? k.burning([-0.2, 0.55, -0.05], 1.3, '#ff9a4a') : k.burning([-0.24, 0.72, 0.12], 0.6, night ? '#a9bcf0' : mood.sun),
    light: { ...dim(k, flames ? 0.72 : 0.62), dark: Math.max(0.7, mood.dark) },
  };
});
const towerStair = stairInTower('on a stone stair in a tower: steps along the wall, some of them gone, arrow slits with moonlight, a torch, an owl; climbing up in the dark, fleeing, a prisoner at the top, a trap (Kidnapped, Gothic novels, fairy tales)', true);
const darkStair = stairInTower('on a stone stair in a tower without any light but what falls in through the slits: no torch, no candle; feeling one’s way up in the dark, a step that is missing (Kidnapped); with a flame take "tower stair"', false);

const bunkhouse = room('in a bunkhouse or a barrack: wooden bunks one above the other, a table with cards, an oil lamp, boots and hats; farm hands, miners, soldiers, boarding school, a camp (Of Mice and Men)', (k) => {
  const { d, mood, card } = k;
  const wood = pick(d, ['#9a7650', '#8c6c4e', '#a08058']);
  const [beam, pale, iron] = [shift(wood, -0.15), shift(wood, 0.08), '#35343a'];
  const window = box(0, 0.56, 0.26, 0.26);
  const about: [number, number] = [0, 1.0];
  const swing = { how: 'rock', far: 0.04, takes: 4.6, about } as const;
  const BLANKETS = [['#8a4438', '#d9b06a'], ['#4f6b7d', '#e3cfa6'], ['#6b7a4c', '#c4573a'], ['#8a6a4a', '#e3cfa6']];
  /** Two beds, one over the other: posts, boards, and a blanket that nobody folded. */
  const bunk = (x: number, w: number, lift: number, first: number): Card[] => {
    const [l, r] = [x - w / 2, x + w / 2];
    const beds = [0.16, 0.5];
    const part = `bunk${first}`;
    return [
      card(shift(wood, -0.2), [rect(l, 0.04, r, 0.8)], lift, 0.06, { thick: 0.004 }), card(shift(wood, -0.12), many(7, (n) => rect(l + 0.012, 0.05 + n * 0.108, r - 0.012, 0.147 + n * 0.108)), lift + 0.0035, 0.06, { thick: 0.004 }),
      ...beds.flatMap((y, n) => {
        const [cloth, stripe] = BLANKETS[(first + n) % 4];
        const s = n ? -1 : 1; // they lie the other way round
        const at = (q: number) => x + s * (q - 0.5) * w;
        return [
          card('#eee2c6', [soft([[at(0.05), y + 0.03], [at(0.04), y + 0.085], [at(0.12), y + 0.105], [at(0.26), y + 0.095], [at(0.28), y + 0.03]], 4)], lift + 0.012, 0, { part }), card('#d6c8a6', [rect(l + 0.02, y + 0.012, r - 0.02, y + 0.045)], lift + 0.009, 0, { part }),
          card(cloth, [[...flow([[at(0.25), y + 0.03], [at(0.27), y + 0.09], [at(0.4), y + 0.104], [at(0.62), y + 0.09], [at(0.86), y + 0.098], [at(0.97), y + 0.07], [at(0.97), y - 0.055]], 4), ...line(20, (t) => [at(0.97 - (n ? 0.5 : 0.3) * t), y - 0.06 + 0.012 * Math.sin(t * 8)] as [number, number]), [at(n ? 0.45 : 0.65), y + 0.0], [at(0.25), y + 0.004]]], lift + 0.024, 0, { part }), card(stripe, [0.8, 0.87].map((q, m) => ribbon(flow([[at(q), y + 0.09], [at(q + 0.006), y + 0.02], [at(q), y - 0.05]], 4), m ? 0.007 : 0.014)), lift + 0.0305, 0, { part, thick: 0.003 }), card(shift(cloth, -0.08), [ribbon(flow([[at(0.45), y + 0.095], [at(0.48), y + 0.05], [at(0.46), y + 0.01]], 3), 0.006, 0.002), ribbon(flow([[at(0.66), y + 0.085], [at(0.69), y + 0.04], [at(0.68), y - 0.03]], 3), 0.006, 0.002)], lift + 0.0305, 0, { part, thick: 0.003 }),
        ];
      }),
      card(pale, beds.map((y) => rect(l, y - 0.012, r, y + 0.026)), lift + 0.018, 0), card(wood, [rect(l - 0.022, 0, l + 0.018, 0.86), rect(r - 0.018, 0, r + 0.022, 0.86), rect(l, 0.795, r, 0.82)], lift + 0.035, 0), card(shift(wood, 0.12), [rect(l - 0.014, 0.02, l - 0.006, 0.84), rect(r - 0.01, 0.02, r - 0.002, 0.84)], lift + 0.0415, 0, { thick: 0.003 }), card(iron, beds.flatMap((y) => [l, r].map((q) => circle(q, y + 0.006, 0.007, 7))), lift + 0.042, 0, { thick: 0.003 }),
    ];
  };
  const boot = (x: number, s: number, way: number, lift: number, colour: string, n: number, y = 0): Card[] => k.piece(`boots${n}`, x, y, s, [[colour, lift, [soft([[-0.3, 0.02], [-0.28, 0.35], [-0.32, 0.95], [-0.05, 1.0], [0.05, 0.98], [0.06, 0.5], [0.2, 0.34], [0.52, 0.28], [0.6, 0.12], [0.56, 0.02]], 4)]], [shift(colour, -0.12), lift + 0.006, [rect(-0.3, 0, -0.08, 0.075), rect(-0.08, 0.03, 0.59, 0.075), ribbon(flow([[0.04, 0.5], [0.1, 0.4], [0.2, 0.36]], 3), 0.04, 0.02)]], [shift(colour, 0.1), lift + 0.0065, [ribbon([[-0.3, 0.94], [0.04, 0.93]], 0.06), ribbon(flow([[-0.2, 0.8], [-0.17, 0.5], [-0.2, 0.25]], 3), 0.05, 0.02)]]], { flip: way < 0 });
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.04, 0.76], [0.05, 0.76]], half: 0.36, high: 0.94, from: 0.6 })),
      stand(-0.5, [
        ...k.wall({ high: 1.02, colour: wood, holes: [window], pattern: 'planks' }),
        card(shift(wood, 0.12), [frame(window, 2, 2, 0.013, 0.024), box(0, 0.532, 0.34, 0.018)], 0.014, 0.06), card(beam, [rect(-HALF, 0.965, HALF, 1.035), rect(-HALF, 0, HALF, 0.03), rect(-0.225, 0, -0.185, 0.99), rect(0.185, 0, 0.225, 0.99)], 0.022, 0.06),
        // Boxes nailed to the wall: soap, a razor, a picture out of a magazine.
        card(shift(wood, -0.16), [rect(-0.165, 0.39, 0.165, 0.5)], 0.014), card(pale, [{ ring: rect(-0.175, 0.38, 0.175, 0.512), holes: [rect(-0.162, 0.393, -0.006, 0.5), rect(0.006, 0.393, 0.162, 0.5)] }], 0.032, 0.02), card('#c9707a', [rect(-0.145, 0.393, -0.1, 0.41)], 0.021), card('#5f8fae', [turned(-0.06, 0.393, [[0.013, 0], [0.013, 0.05], [0.006, 0.06], [0.006, 0.076]])], 0.021), card('#d3a13a', [rect(0.03, 0.393, 0.075, 0.45), rect(0.09, 0.393, 0.1, 0.47)], 0.021), card('#a8322d', [rect(0.031, 0.41, 0.074, 0.434), rect(0.108, 0.393, 0.122, 0.465), rect(0.128, 0.393, 0.14, 0.458)], 0.028, 0, { thick: 0.003 }), card('#eadfc4', [[[-0.07, 0.87], [-0.01, 0.86], [0.0, 0.94], [-0.06, 0.95]], [[0.03, 0.865], [0.08, 0.875], [0.07, 0.945], [0.02, 0.935]]], 0.014, 0.04), card('#7a9aa6', [[[-0.058, 0.885], [-0.018, 0.878], [-0.013, 0.915], [-0.053, 0.922]]], 0.0205, 0.03, { thick: 0.003 }), card('#c4573a', [circle(0.05, 0.905, 0.015, 12)], 0.0205, 0.03, { thick: 0.003 }),
      ]),
      stand(-0.38, [
        ...bunk(-0.53, 0.56, 0.0, 0), ...bunk(0.53, 0.56, 0.0003, 2),
        // Hats on the posts, and a towel.
        ...[[-0.255, 0.85, '#b08a54'], [0.265, 0.85, '#6a4a36']].flatMap(([x, y, c], n) => [card(c as string, [soft([[(x as number) - 0.075, (y as number) + 0.008], [(x as number) - 0.03, (y as number) - 0.004], [(x as number) + 0.03, (y as number) - 0.004], [(x as number) + 0.075, (y as number) + 0.008], [(x as number) + 0.035, (y as number) + 0.016], [(x as number) - 0.035, (y as number) + 0.016]], 3), soft([[(x as number) - 0.037, (y as number) + 0.01], [(x as number) - 0.034, (y as number) + 0.058], [x as number, (y as number) + 0.05], [(x as number) + 0.034, (y as number) + 0.058], [(x as number) + 0.037, (y as number) + 0.01]], 3)], 0.045 + n * 0.0004, 0, { part: `hat${n}` }), card(n ? '#c9a45c' : '#5a3a28', [box(x as number, (y as number) + 0.012, 0.072, 0.012)], 0.052 + n * 0.0004, 0, { part: `hat${n}`, thick: 0.003 })]),
        card('#e9dcc0', [[[-0.72, 0.532], [-0.63, 0.532], [-0.632, 0.36], [-0.722, 0.352]]], 0.047, 0, { part: 'towel', move: { how: 'rock', far: 0.01, takes: 5, about: [-0.68, 0.53] } }), card('#c4573a', [[[-0.7215, 0.385], [-0.631, 0.393], [-0.631, 0.405], [-0.7212, 0.397]]], 0.0535, 0, { part: 'towel', thick: 0.003, move: { how: 'rock', far: 0.01, takes: 5, about: [-0.68, 0.53] } }),
        ...boot(-0.6, 0.075, 1, 0.044, '#5a3d2c', 0), ...boot(-0.52, 0.075, 1, 0.0445, '#5a3d2c', 0), ...boot(0.62, 0.08, -1, 0.044, '#3f3a3c', 1),
      ]),
      stand(-0.3, [
        // The table in the middle: a game that somebody will come back to.
        card(shift(wood, -0.07), [ribbon([[-0.17, 0], [-0.14, 0.2]], 0.026), ribbon([[0.17, 0], [0.14, 0.2]], 0.026), rect(-0.16, 0.09, 0.16, 0.108)], 0.006), card(shift(wood, 0.03), [rect(-0.19, 0.17, 0.19, 0.2)], 0.012), card(pale, [[[-0.215, 0.198], [0.215, 0.198], [0.185, 0.232], [-0.185, 0.232]]], 0.018), card('#f7efdc', [...many(4, (n) => { const x = -0.1 + n * 0.034; return [[x, 0.206 + (n % 2) * 0.003], [x + 0.03, 0.206 + (n % 2) * 0.003], [x + 0.027, 0.224 + (n % 2) * 0.003], [x - 0.001, 0.224 + (n % 2) * 0.003]] as Ring; }), [[0.1, 0.203], [0.133, 0.205], [0.126, 0.224], [0.096, 0.222]], box(0.02, 0.23, 0.02, 0.034), box(0.045, 0.229, 0.02, 0.034)], 0.0245, 0, { part: 'cards' }), card('#a8322d', [box(-0.085, 0.211, 0.007, 0.008), box(-0.018, 0.211, 0.007, 0.008), box(0.113, 0.21, 0.01, 0.009), circle(0.02, 0.247, 0.005, 7)], 0.0295, 0, { part: 'cards', thick: 0.003 }), card('#2f2a2a', [box(-0.05, 0.214, 0.007, 0.008), box(0.018 + 0.034, 0.211, 0.007, 0.008), circle(0.045, 0.246, 0.005, 7)], 0.0295, 0, { part: 'cards', thick: 0.003 }),
        card('#9aa3ab', [turned(-0.145, 0.222, [[0.018, 0], [0.018, 0.04]]), { ring: circle(-0.123, 0.242, 0.012, 10), holes: [circle(-0.123, 0.242, 0.006, 8)] }], 0.0245, 0, { part: 'mug' }), card('#7a3f2a', [turned(0.155, 0.224, [[0.017, 0], [0.018, 0.045], [0.007, 0.062], [0.007, 0.088]], 1, 2)], 0.0245, 0, { part: 'whisky' }), card('#eadfc4', [rect(0.14, 0.236, 0.17, 0.258)], 0.031, 0, { part: 'whisky', thick: 0.003 }),
        // Boxes to sit on.
        ...crate(k, -0.29, 0, 0.11, 0.12, wood, 0.002, 'seat0'), ...crate(k, 0.3, 0, 0.11, 0.12, wood, 0.0022, 'seat1'),
        // The lamp under its tin shade.
        card(iron, [box(0, 0.63, 0.007, 0.37), ribbon(flow([[-0.06, 0.6], [-0.055, 0.66], [0, 0.69], [0.055, 0.66], [0.06, 0.6]], 4), 0.007)], 0.012, 0, { part: 'lamp', move: swing }), k.glows('#ffd98a', [turned(0, 0.55, [[0.018, 0], [0.027, 0.03], [0.014, 0.075], [0.014, 0.09]], 1, 3)], 0.022, [0, 0.58, 1.3, 0.6], { always: true, part: 'lamp', move: swing }), card('#d3a13a', [turned(0, 0.495, [[0.03, 0], [0.046, 0.02], [0.038, 0.045], [0.018, 0.057]], 1, 3)], 0.027, 0, { part: 'lamp', move: swing }), card('#5f6f68', [[[-0.1, 0.632], [0.1, 0.632], [0.03, 0.68], [-0.03, 0.68]]], 0.0285, 0, { part: 'lamp', move: swing }), card('#d9e0d6', [soft([[-0.1, 0.632], [0, 0.624], [0.1, 0.632], [0, 0.64]], 3)], 0.0345, 0, { part: 'lamp', thick: 0.003, move: swing }),
      ]),
      stand(-0.2, [
        // Posts under the roof, with what hangs on them.
        card(beam, both([rect(0.86, 0, 0.93, 1.0), ribbon([[0.88, 0.72], [0.7, 0.97]], 0.04), rect(0.55, 0.95, 0.93, 0.995)]), 0.0, 0), card(shift(beam, 0.06), both([rect(0.872, 0.02, 0.882, 0.98)]), 0.0065, 0, { thick: 0.003 }),
        ...hung(k, -0.83, 0.68, 0.36, '#4f6272', 0.012), card('#c9a870', [...[0.075, 0.06, 0.045].map((r) => ({ ring: circle(0.86, 0.58, r, 24, 1.25), holes: [circle(0.86, 0.58, r - 0.009, 24, 1.28)] })), ribbon(flow([[0.8, 0.53], [0.79, 0.44], [0.82, 0.4]], 4), 0.009)], 0.012, 0, { part: 'rope' }), card('#a8322d', [box(0.86, 0.668, 0.018, 0.03)], 0.0185, 0, { part: 'rope' }), card('#9aa3ab', [{ ring: soft([[0.835, 0.33], [0.82, 0.27], [0.83, 0.2], [0.852, 0.2], [0.845, 0.26], [0.87, 0.298], [0.895, 0.26], [0.888, 0.2], [0.91, 0.2], [0.92, 0.27], [0.905, 0.33], [0.87, 0.352]], 3) }], 0.013, 0, { part: 'shoe' }),
      ]),
      stand(0.43, [
        // A saddle over a rail, and somebody's bundle.
        card(shift(wood, -0.06), [ribbon([[-0.9, 0], [-0.87, 0.2]], 0.022), ribbon([[-0.6, 0], [-0.63, 0.2]], 0.022), rect(-0.93, 0.185, -0.57, 0.212)], 0.002), ...k.piece('saddle', -0.75, 0.2, 0.3, [['#c4573a', 0.007, [soft([[-0.44, 0.02], [-0.4, 0.12], [0, 0.1], [0.4, 0.12], [0.44, 0.02], [0.4, -0.2], [-0.4, -0.2]], 3)]], ['#7a4a2c', 0.013, [soft([[-0.42, 0.14], [-0.5, 0.36], [-0.38, 0.4], [-0.24, 0.2], [0.0, 0.13], [0.2, 0.18], [0.27, 0.36], [0.36, 0.4], [0.35, 0.22], [0.3, 0.06], [0.0, 0.0], [-0.32, 0.04]], 4), soft([[-0.14, 0.12], [-0.2, -0.15], [-0.12, -0.36], [0.1, -0.36], [0.16, -0.12], [0.12, 0.12]], 4)]], ['#5a3420', 0.019, [ribbon([[-0.02, 0.0], [-0.02, -0.42]], 0.05), ribbon(flow([[-0.38, 0.16], [-0.1, 0.07], [0.22, 0.12]], 4), 0.03)]], ['#d3a13a', 0.0245, [{ ring: soft([[-0.1, -0.42], [-0.12, -0.56], [0.08, -0.56], [0.06, -0.42]], 3), holes: [soft([[-0.06, -0.45], [-0.075, -0.52], [0.035, -0.52], [0.02, -0.45]], 2)] }, circle(0.31, 0.38, 0.045, 10)]]]),
        ...k.piece('bundle', 0.76, 0, 1, [['#7a8a5c', 0.004, [soft([[-0.13, 0.005], [-0.145, 0.06], [-0.12, 0.115], [0, 0.128], [0.12, 0.115], [0.145, 0.06], [0.13, 0.005], [0, 0]], 4)]], ['#667549', 0.0105, [ribbon(flow([[-0.12, 0.05], [0, 0.066], [0.12, 0.05]], 4), 0.007), ribbon(flow([[-0.1, 0.09], [0, 0.1], [0.1, 0.09]], 4), 0.006)]], ['#6a4630', 0.012, [ribbon(flow([[-0.06, 0.0], [-0.072, 0.06], [-0.06, 0.124]], 4), 0.018), ribbon(flow([[0.06, 0.0], [0.072, 0.06], [0.06, 0.124]], 4), 0.018), ribbon(flow([[-0.06, 0.12], [-0.03, 0.165], [0.03, 0.165], [0.06, 0.12]], 4), 0.013)]], ['#d3a13a', 0.0185, [box(-0.072, 0.052, 0.024, 0.02), box(0.072, 0.052, 0.024, 0.02)]]]),
      ]),
    ],
    ground: k.ground('#8f7354', 'planks', { on: [...k.sunlit(window, 2, 2, { from: -0.2, deep: 0.36, much: 0.8 }), k.laid('#c9a65c', many(26, () => { const [x, z, a] = [between(d, -0.93, 0.93), between(d, -0.4, 0.66), between(d, 0, 3)]; return ribbon([[x, z], [x + 0.04 * Math.cos(a), z + 0.03 * Math.sin(a)]], 0.004); })), k.laid('#f7efdc', [[[0.16, 0.0], [0.21, 0.012], [0.196, 0.066], [0.146, 0.054]]]), k.laid('#a8322d', [circle(0.178, 0.033, 0.011, 8)])] }),
    rows: { ...k.rows(0.68, 0.6), back: k.row(-0.24, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.22, 0.22], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [-0.18, 0.18], [0.6, 1]]) },
    falls: 'dust',
    fire: k.burning([0, 0.55, -0.06], 1, '#ffbe74'),
    light: { dark: Math.max(0.4, mood.dark), much: mood.light.much * 0.85 },
  };
});

/** A place that has its own hour, whatever the clock says. */
const always = (time: Time, when: string, make: (k: Tools) => Setting): Place => { const place = room(when, make); return { ...place, make: (m) => place.make({ ...m, mood: moodOf(m.d, time, m.mood.weather, true) }) }; };
/** A round dial of brass: where its hand points. */
const dial = (k: Tools, x: number, y: number, r: number, way: number, lift: number, n: number, face = '#f3e8cd'): Card[] => [
  k.card('#cf9f45', [circle(x, y, r * 1.22, 26)], lift, 0, { part: `dial${n}` }), k.card(face, [circle(x, y, r, 24)], lift + 0.006, 0, { part: `dial${n}`, thick: 0.004 }), k.card('#3a3230', [...many(9, (m) => { const a = Math.PI * (1.2 - (m * 1.4) / 8); return ribbon([[x + r * 0.7 * Math.cos(a), y + r * 0.7 * Math.sin(a)], [x + r * 0.9 * Math.cos(a), y + r * 0.9 * Math.sin(a)]], r * 0.08); }), circle(x, y, r * 0.12, 8)], lift + 0.0105, 0, { part: `dial${n}`, thick: 0.002 }), k.card('#a8322d', [ribbon([[x - r * 0.2 * Math.cos(way), y - r * 0.2 * Math.sin(way)], [x + r * 0.72 * Math.cos(way), y + r * 0.72 * Math.sin(way)]], r * 0.15, r * 0.04)], lift + 0.0135, 0, { part: `dial${n}`, thick: 0.002, move: { how: 'rock', far: 0.12, takes: 3 + n * 0.7, about: [x, y], after: n } }),
];
/** A round window in a frame of brass with bolts. */
export const port = (k: Tools, x: number, y: number, r: number, lift: number, rim = 0.036, bolts = 10, metal = '#cf9f45'): Card[] => [
  k.card(shift(metal, -0.1), [{ ring: circle(x, y, r + rim * 1.2, 44), holes: [circle(x, y, r - 0.001, 40)] }], lift, 0.02), k.card(metal, [{ ring: circle(x, y, r + rim, 44), holes: [circle(x, y, r + 0.004, 40)] }], lift + 0.007, 0.02), k.card(shift(metal, 0.1), [{ ring: circle(x, y, r + rim * 0.36, 40), holes: [circle(x, y, r + 0.003, 40)] }], lift + 0.0125, 0.02, { thick: 0.004 }), k.card(shift(metal, -0.17), many(bolts, (n) => circle(x + (r + rim * 0.68) * Math.cos((n * 2 * Math.PI) / bolts + 0.3), y + (r + rim * 0.68) * Math.sin((n * 2 * Math.PI) / bolts + 0.3), rim * 0.21, 8)), lift + 0.0135, 0.02, { thick: 0.004 }),
];

const capsule = always('night', 'inside a space capsule: padded walls, brass, dials, round windows with the earth among the stars, things that float; Jules Verne on his way to the moon, an astronaut, a journey between planets', (k) => {
  const { d, card, glows } = k;
  const [pad, brass, plush] = pick(d, [['#8a4238', '#cf9f45', '#2f5b57'], ['#3f5f63', '#cf9f45', '#8e2f3c'], ['#6a4a5e', '#d3a13a', '#3d5f6e']] as const);
  const high: High = (x) => 1.14 - 0.3 * x * x;
  const windows = [circle(0, 0.62, 0.255, 48), circle(-0.61, 0.68, 0.092, 30), circle(0.61, 0.68, 0.092, 30)];
  const quilt = many(17 * 12, (n) => ({ x: ((n % 17) - 8) * 0.115 + (Math.floor(n / 17) % 2) * 0.0575, y: 0.05 + Math.floor(n / 17) * 0.092 })).filter(({ x, y }) => Math.abs(x) < 0.91 && y + 0.09 < high(x) - 0.03 && windows.every((w) => { const [l, b, r, t] = bounds(w); const c = [(l + r) / 2, (b + t) / 2]; return Math.hypot(x - c[0], y - c[1]) > (r - l) / 2 + 0.075; }));
  const [ex, ey, er] = [0.06, 0.615, 0.165]; // the earth
  const on = (all: Point[], steps = 3): Ring => soft(all, steps).map(([a, b]) => { const q = Math.hypot(a, b); const c = q > 0.97 ? 0.97 / q : 1; return [ex + a * c * er, ey + b * c * er] as const; });
  const about = (n: number) => ({ how: 'bob', far: 0.012 + n * 0.003, takes: 5 + n * 1.3, after: n * 1.7 } as const);
  const rib = (s: number, x: number, w: number): Ring => { const inner = flow([[x, 0], [x + 0.045, 0.3], [x + 0.03, 0.6], [x - 0.05, 0.86], [x - 0.2, high(x - 0.2) - 0.02]], 6); return [...inner, ...inner.map(([a, b], n) => [a + w, b + (n > 14 ? 0.02 : 0)] as const).reverse()].map(([a, b]) => [Math.max(-HALF, Math.min(HALF, a)) * s, b] as const); };
  const glow = (c: string, much: number) => ({ top: c, glow: much });
  return {
    layers: [
      stand(-0.6, [
        { shapes: [{ ring: rect(-0.745, 0.3, 0.745, 0.945) }], tone: { top: '#0f1530', low: '#26204a', high: 0.95, glow: 0.5 } },
        { shapes: many(120, () => ({ ring: star(between(d, -0.73, 0.73), between(d, 0.34, 0.93), between(d, 0.004, 0.011)) })), tone: glow('#fff0c0', 1.5), lift: 0.008, thick: 0.002 },
        // The earth, with its clouds, and night over one side of it.
        { shapes: [{ ring: circle(ex, ey, er * 1.12, 44) }], tone: glow('#3d5f9a', 0.5), lift: 0.012, thick: 0.003, shine: { at: [ex, ey], wide: 0.75, much: 0.4, colour: '#9ac8f0' } }, { shapes: [{ ring: circle(ex, ey, er, 44) }], tone: glow('#3f86b8', 0.75), lift: 0.018, part: 'earth' },
        { shapes: [on([[-0.42, 0.5], [-0.2, 0.62], [0.08, 0.56], [0.26, 0.42], [0.42, 0.12], [0.3, 0.02], [0.24, -0.3], [0.08, -0.62], [-0.04, -0.6], [-0.1, -0.22], [-0.2, -0.02], [-0.48, 0.04], [-0.58, 0.24]]), on([[-0.36, 0.72], [-0.1, 0.7], [0.12, 0.72], [0.5, 0.6], [0.66, 0.66], [0.4, 0.92], [0.0, 1.0], [-0.3, 0.92]]), on([[0.36, 0.46], [0.56, 0.44], [0.62, 0.26], [0.46, 0.2]]), on([[0.42, -0.24], [0.48, -0.2], [0.44, -0.42], [0.38, -0.4]], 2)].map((ring) => ({ ring })), tone: glow('#7d9a52', 0.7), lift: 0.024, thick: 0.004, part: 'earth' }, { shapes: [on([[-0.4, 0.44], [-0.1, 0.5], [0.2, 0.38], [0.1, 0.26], [-0.2, 0.28], [-0.46, 0.26]])].map((ring) => ({ ring })), tone: glow('#d9b872', 0.75), lift: 0.0285, thick: 0.003, part: 'earth' },
        { shapes: [on([[-0.9, 0.1], [-0.6, 0.18], [-0.3, 0.1], [-0.1, 0.16], [-0.3, 0.02], [-0.65, 0.06]]), on([[0.1, -0.1], [0.4, 0.0], [0.8, -0.06], [0.95, 0.04], [0.7, -0.16], [0.3, -0.14]]), on([[-0.7, -0.5], [-0.3, -0.42], [0.1, -0.5], [0.4, -0.66], [0.0, -0.62], [-0.5, -0.62]]), on([[-0.5, 0.82], [-0.1, 0.84], [0.3, 0.9], [0.0, 1.0], [-0.4, 0.96]]), on([[-0.4, -0.88], [0, -0.84], [0.4, -0.88], [0.2, -1], [-0.2, -1]])].map((ring) => ({ ring })), tone: glow('#f6f3e8', 0.85), lift: 0.033, thick: 0.003, part: 'earth', move: { how: 'drift', far: 0.004, takes: 12 } },
        { shapes: [{ ring: [...line(24, (t) => { const a = -Math.PI * 0.62 + t * Math.PI; return [ex + er * Math.cos(a), ey + er * Math.sin(a)] as [number, number]; }), ...line(24, (t) => { const a = Math.PI * 0.38 - t * Math.PI; const [u, v] = [Math.cos(a + 0.12 * Math.PI) * 0.45, Math.sin(a + 0.12 * Math.PI)]; const g = -0.12 * Math.PI; return [ex + er * (u * Math.cos(g) - v * Math.sin(g)), ey + er * (u * Math.sin(g) + v * Math.cos(g))] as [number, number]; })] }], tone: glow('#1f3a68', 0.5), lift: 0.0375, thick: 0.003, part: 'earth' },
        // The moon in one of the small windows, a planet with a ring in the other.
        { shapes: [{ ring: circle(-0.6, 0.645, 0.055, 28) }], tone: glow('#f0e4c4', 0.9), lift: 0.018, shine: { at: [-0.6, 0.645], wide: 0.35, much: 0.35, colour: '#fff0c8' } }, { shapes: [[-0.62, 0.66, 0.014], [-0.585, 0.635, 0.01], [-0.6, 0.615, 0.012], [-0.575, 0.67, 0.007]].map(([x, y, r]) => ({ ring: circle(x, y, r, 12) })), tone: glow('#cdbd98', 0.7), lift: 0.024, thick: 0.003 },
        { shapes: [{ ring: circle(0.61, 0.645, 0.032, 22) }], tone: glow('#d98a5a', 0.8), lift: 0.018 }, { shapes: [{ ring: circle(0, 0, 0.064, 30, 0.26).map(([a, b]) => [0.61 + a * 0.94 - b * 0.34, 0.645 + a * 0.34 + b * 0.94] as const), holes: [circle(0, 0, 0.05, 30, 0.2).map(([a, b]) => [0.61 + a * 0.94 - b * 0.34, 0.645 + a * 0.34 + b * 0.94] as const)] }], tone: glow('#f0d79a', 0.9), lift: 0.024, thick: 0.003 },
      ]),
      stand(-0.5, [
        // Leather, stuffed with horsehair and buttoned down.
        ...k.wall({ high, colour: shift(pad, -0.07), holes: windows, pattern: 'none', far: 0.08 }), card(pad, quilt.map(({ x, y }) => soft([[x, y], [x + 0.05, y + 0.046], [x, y + 0.092], [x - 0.05, y + 0.046]].map(([a, b]) => [x + (a - x) * 1.06, y + 0.046 + (b - y - 0.046) * 1.06] as Point), 3)), 0.0085, 0.08, { thick: 0.006, high: 1.2 }), card(shift(pad, 0.06), quilt.map(({ x, y }) => soft([[x - 0.002, y + 0.04], [x + 0.022, y + 0.062], [x - 0.002, y + 0.082], [x - 0.026, y + 0.06]], 2)), 0.0155, 0.08, { thick: 0.003, high: 1.2 }), card(brass, quilt.map(({ x, y }) => circle(x, y, 0.0065, 7)), 0.0145, 0.05, { thick: 0.005 }),
        card(shift(brass, -0.08), [band(high, -0.05, 0.012)], 0.02, 0.04, { high: 2 }), card(shift(brass, 0.05), [band(high, -0.012, 0.004)], 0.027, 0.04, { thick: 0.004, high: 2 }), card(shift(brass, -0.2), many(19, (n) => { const x = -0.87 + n * 0.0967; return circle(x, high(x) - 0.03, 0.007, 7); }), 0.028, 0.03, { thick: 0.003 }),
        ...port(k, 0, 0.62, 0.255, 0.022, 0.05, 16, brass), ...port(k, -0.61, 0.68, 0.092, 0.022, 0.03, 8, brass), ...port(k, 0.61, 0.68, 0.092, 0.022, 0.03, 8, brass),
        card(shift(brass, -0.05), [ribbon(line(20, (t) => [0.255 * Math.sin((t - 0.5) * 0.2) - 0.0, 0.365 + 0.51 * t] as [number, number]), 0.009), ribbon([[-0.255, 0.62], [0.255, 0.62]], 0.009)], 0.03, 0.02, { thick: 0.004 }),
      ]),
      stand(-0.39, [
        // The desk of the pilot: dials, levers, and a wheel.
        card('#5a3a2a', [rect(-0.3, 0, 0.3, 0.2)], 0.0), card('#7a5236', [{ ring: rect(-0.31, 0, 0.31, 0.22), holes: [rect(-0.285, 0.03, -0.105, 0.19), rect(-0.085, 0.03, 0.085, 0.19), rect(0.105, 0.03, 0.285, 0.19)] }], 0.0065), card(brass, [[[-0.34, 0.214], [0.34, 0.214], [0.3, 0.3], [-0.3, 0.3]], rect(-0.32, 0, 0.32, 0.018)], 0.012), card(shift(brass, -0.12), [[[-0.32, 0.222], [0.32, 0.222], [0.288, 0.291], [-0.288, 0.291]]], 0.0185, 0, { thick: 0.003 }),
        ...dial(k, -0.23, 0.258, 0.023, 1.1, 0.0225, 0), ...dial(k, -0.155, 0.258, 0.023, 2.4, 0.0225, 1), ...dial(k, 0.23, 0.258, 0.023, 0.6, 0.0225, 2), card('#e9dcc0', [-0.09, -0.06, -0.03, 0.03, 0.06, 0.09].flatMap((x, n) => [ribbon([[x, 0.262], [x + (n % 2 ? 0.012 : -0.01), 0.318]], 0.006)]), 0.0225, 0, { part: 'levers' }), card('#a8322d', [-0.09, -0.06, -0.03, 0.03, 0.06, 0.09].map((x, n) => circle(x + (n % 2 ? 0.012 : -0.01), 0.322, 0.011, 10)), 0.028, 0, { part: 'levers' }), glows('#ff8a4a', [circle(0.135, 0.275, 0.009, 9), circle(0.165, 0.275, 0.009, 9)], 0.0225, [0.15, 0.27, 0.25, 0.3], { always: true }), glows('#7fd0a0', [circle(0.135, 0.247, 0.009, 9), circle(0.165, 0.247, 0.009, 9)], 0.0227, undefined, { always: true }),
        // A telescope that looks out, on three legs.
        card('#5a3a2a', [ribbon([[-0.41, 0.36], [-0.5, 0]], 0.014), ribbon([[-0.41, 0.36], [-0.41, 0]], 0.014), ribbon([[-0.41, 0.36], [-0.33, 0]], 0.014)], 0.03, 0, { part: 'telescope' }), card(brass, [ribbon([[-0.52, 0.315], [-0.42, 0.37]], 0.028), ribbon([[-0.43, 0.364], [-0.33, 0.419]], 0.038), ribbon([[-0.34, 0.413], [-0.265, 0.454]], 0.05), circle(-0.41, 0.355, 0.018, 12)], 0.036, 0, { part: 'telescope' }), card(shift(brass, 0.12), [ribbon([[-0.518, 0.324], [-0.425, 0.376]], 0.006), ribbon([[-0.43, 0.376], [-0.335, 0.428]], 0.008), ribbon([[-0.278, 0.42], [-0.262, 0.452]].map(([a, b]) => [a - 0.004, b + 0.012] as Point), 0.05)], 0.0425, 0, { part: 'telescope', thick: 0.003 }),
      ]),
      stand(-0.31, [
        // Two seats with buttons, big enough to be shot to the moon in.
        ...[-1, 1].flatMap((s, n): Card[] => { const at = (r: Ring): Ring => r.map(([x, y]) => [s * (0.66 + x), y] as const); const c = (colour: string, lift: number, shapes: Ring[], thick = 0.006): Card => card(colour, shapes.map(at), lift + n * 0.0004, 0, { part: `seat${n}`, thick }); return [
          c(brass, 0.0, [rect(-0.13, 0, -0.11, 0.1), rect(0.11, 0, 0.13, 0.1), rect(-0.14, 0.03, 0.14, 0.045)]), c(shift(plush, -0.06), 0.006, [soft([[-0.15, 0.1], [-0.16, 0.34], [-0.13, 0.45], [0, 0.475], [0.13, 0.45], [0.16, 0.34], [0.15, 0.1]], 4)]), c(plush, 0.012, [soft([[-0.125, 0.16], [-0.13, 0.34], [-0.1, 0.425], [0, 0.445], [0.1, 0.425], [0.13, 0.34], [0.125, 0.16]], 4)]), c(brass, 0.0185, [[-0.06, 0.37], [0.06, 0.37], [0, 0.32], [-0.06, 0.27], [0.06, 0.27], [0, 0.22]].map(([a, b]) => circle(a, b, 0.0075, 8)), 0.003), c(shift(plush, 0.06), 0.019, [soft([[-0.15, 0.09], [-0.155, 0.16], [0, 0.18], [0.155, 0.16], [0.15, 0.09], [0, 0.08]], 4)]), c('#5a3a2a', 0.0255, [ribbon([[-0.12, 0.44], [0.09, 0.14]], 0.018)], 0.003), c(brass, 0.029, [box(-0.015, 0.275, 0.03, 0.026)], 0.003),
          c(shift(plush, -0.02), 0.0255, [soft([[-0.19, 0.08], [-0.195, 0.24], [-0.16, 0.265], [-0.13, 0.24], [-0.135, 0.08]], 4), soft([[0.19, 0.08], [0.195, 0.24], [0.16, 0.265], [0.13, 0.24], [0.135, 0.08]], 4)]),
        ]; }),
      ]),
      stand(-0.2, [
        // Ribs of brass, pipes, and a lamp on a chain.
        card(shift(brass, -0.14), [rib(1, 0.79, 0.15), rib(-1, 0.79, 0.15)], 0.0, 0, { high: 1 }), card(brass, [rib(1, 0.8, 0.032), rib(-1, 0.8, 0.032)], 0.0065, 0, { high: 1 }), card(shift(brass, -0.22), both(many(9, (n) => { const p = flow([[0.79, 0], [0.835, 0.3], [0.82, 0.6], [0.74, 0.86], [0.59, high(0.59) - 0.02]], 6)[1 + n * 2]; return circle(p[0] + 0.06, p[1] + 0.02, 0.0075, 7); })), 0.007, 0, { thick: 0.004 }), card('#a85a3a', [ribbon(flow([[0.905, 0], [0.905, 0.5], [0.89, 0.62], [0.85, 0.66]], 5), 0.02), ribbon(flow([[-0.905, 0], [-0.905, 0.42], [-0.89, 0.5], [-0.85, 0.53]], 5), 0.02)], 0.0125), ...dial(k, 0.86, 0.45, 0.04, 2.0, 0.018, 3), ...dial(k, 0.875, 0.32, 0.027, 0.7, 0.018, 4), card('#a8322d', [{ ring: circle(-0.87, 0.34, 0.045, 22), holes: [circle(-0.87, 0.34, 0.034, 20)] }, ribbon([[-0.91, 0.34], [-0.83, 0.34]], 0.01), ribbon([[-0.87, 0.3], [-0.87, 0.38]], 0.01), circle(-0.87, 0.34, 0.012, 10)], 0.02, 0, { part: 'tap', move: { how: 'rock', far: 0.3, takes: 7, about: [-0.87, 0.34] } }),
      ]),
      stand(-0.16, [
        // Nothing weighs anything here: a cup and its tea, a book, an apple.
        ...k.piece('cup', -0.24, 0.79, 0.09, [['#f3ead6', 0.0, [turned(0, 0, [[0.18, 0], [0.32, 0.1], [0.38, 0.4]], 1, 3), { ring: circle(0.42, 0.22, 0.14, 14), holes: [circle(0.42, 0.22, 0.08, 12)] }]], ['#3d6f8e', 0.006, [turned(0, 0.3, [[0.365, 0], [0.38, 0.08]])]]], { move: about(0) }), card('#9a5a30', [circle(-0.24, 0.862, 0.016, 12), circle(-0.215, 0.89, 0.01, 10), circle(-0.255, 0.9, 0.007, 8)], 0.003, 0, { part: 'cup', move: about(1) }),
        ...k.piece('book', 0.29, 0.83, 0.12, [['#8e2f3c', 0.001, [[[-0.52, 0.12], [0, 0.0], [0.52, 0.16], [0.46, 0.62], [0, 0.44], [-0.5, 0.56]]]], ['#f3e8cd', 0.007, [[[-0.46, 0.18], [-0.01, 0.07], [-0.01, 0.46], [-0.45, 0.56]], [[0.01, 0.07], [0.46, 0.22], [0.42, 0.6], [0.01, 0.46]]]], ['#8d8272', 0.0115, many(4, (n): Ring[] => [ribbon([[-0.4, 0.26 + n * 0.075], [-0.06, 0.18 + n * 0.075]], 0.022), ribbon([[0.06, 0.18 + n * 0.075], [0.39, 0.29 + n * 0.072]], 0.022)]).flat()]], { move: about(2) }),
        ...k.piece('apple', 0.06, 0.93, 0.055, [['#a8322d', 0.002, [soft([[0, 0.02], [-0.3, 0.06], [-0.44, 0.4], [-0.3, 0.76], [0, 0.7], [0.3, 0.76], [0.44, 0.4], [0.3, 0.06]], 4)]], ['#4f7447', 0.008, [leaf(0.02, 0.8, 0.36, 0.5, 0.3), ribbon([[0, 0.68], [0.03, 0.9]], 0.06)]], ['#cf6a55', 0.0085, [soft([[-0.3, 0.36], [-0.24, 0.6], [-0.16, 0.6], [-0.22, 0.34]], 2)]]], { move: about(3) }),
      ]),
      stand(0.43, [
        // The hen that came along, and the air for the journey.
        ...k.piece('cage', -0.75, 0, 1, [['#5a3a2a', 0.0, [rect(-0.13, 0, 0.13, 0.03)]], ['#fff6e0', 0.006, [soft([[-0.07, 0.03], [-0.085, 0.08], [-0.065, 0.1], [-0.02, 0.09], [0.015, 0.1], [0.02, 0.135], [0.03, 0.16], [0.052, 0.162], [0.062, 0.145], [0.055, 0.11], [0.05, 0.06], [0.02, 0.03]], 4)]], ['#d9bd92', 0.0115, [soft([[-0.055, 0.07], [-0.02, 0.078], [0.015, 0.068], [0.0, 0.045], [-0.04, 0.045]], 3)]], ['#a8322d', 0.012, [soft([[0.028, 0.16], [0.03, 0.18], [0.04, 0.17], [0.047, 0.182], [0.056, 0.165]], 2), circle(0.06, 0.128, 0.007, 7)]], ['#d3a13a', 0.0125, [[[0.06, 0.15], [0.082, 0.143], [0.06, 0.136]], ribbon([[-0.02, 0.03], [-0.02, 0.05]], 0.006)]], ['#2a2224', 0.0165, [circle(0.047, 0.149, 0.0045, 7)]], [brass, 0.02, [{ ring: arch(0, 0.02, 0.26, 0.26, 18), holes: many(6, (n) => within(arch(0, 0.03, 0.244, 0.242, 18), [-0.122 + n * 0.0407 + 0.0022, 0.03, -0.122 + (n + 1) * 0.0407 - 0.0022, 0.4])) }, rect(-0.13, 0.195, 0.13, 0.201), { ring: circle(0, 0.294, 0.017, 14), holes: [circle(0, 0.294, 0.01, 12)] }]]]),
        ...[0.68, 0.82].flatMap((x, n) => k.piece(`tank${n}`, x, 0, 1, [[n ? '#7f8c93' : '#b5673f', 0.002 + n * 0.0004, [turned(0, 0, [[0.055, 0], [0.058, 0.02], [0.058, 0.2], [0.045, 0.24], [0.018, 0.258], [0.018, 0.275]], 1, 0)]], [n ? '#aab5ba' : '#d08a5a', 0.0085 + n * 0.0004, [ribbon([[-0.036, 0.02], [-0.036, 0.19]], 0.014)]], [brass, 0.0088 + n * 0.0004, [turned(0, 0.05, [[0.061, 0], [0.061, 0.014]]), turned(0, 0.17, [[0.061, 0], [0.061, 0.014]]), box(0, 0.272, 0.05, 0.012), circle(0, 0.292, 0.014, 10), ...(n ? [] : [ribbon(flow([[0.02, 0.278], [0.07, 0.33], [0.12, 0.29]], 5), 0.009)])]]])),
      ]),
    ],
    ground: k.ground('#6f5a4c', 'octagons', { accent: shift(brass, -0.05), on: [...k.round({ at: 0.1, wide: 0.44, deep: 0.27, field: shift(plush, 0.02), border: shift(pad, -0.02), accent: brass })] }),
    rows: { ...k.rows(0.68, 0.6), back: k.row(-0.24, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.6, 1]]) },
    fire: k.burning([-0.1, 0.62, 0.05], 0.85, '#ffd09a'),
    light: { ...k.mood.light, dark: 0.85, much: 2.2, key: '#ffe0bc', sky: '#a9b4dc', floor: '#6f5560', behind: '#11132a' },
  };
});

const submarine = room('inside a submarine: iron and brass, dials and valves, a periscope, a great round window with fish and weed behind it; Captain Nemo, a dive to the bottom of the sea, a war under water', (k) => {
  const { d, mood, card, glows } = k;
  const [hull, brass, plush] = pick(d, [['#4f6c70', '#cf9f45', '#8e2f3c'], ['#5f6f62', '#cf9f45', '#8a4a34'], ['#56657a', '#d3a13a', '#8e2f3c']] as const);
  const high: High = (x) => 1.12 - 0.26 * x * x;
  const window = circle(0, 0.6, 0.3, 52);
  const sway = (x: number, y: number, n: number): Card['move'] => ({ how: 'rock', far: 0.05, takes: 5 + n, about: [x, y], after: n });
  const sea = (colour: string, shapes: readonly Shape[], lift: number, glow = 0.7, more: Partial<Card> = {}): Card => ({ shapes: shapes.map((s) => ('ring' in s ? s : { ring: s })), tone: { top: colour, glow: mood.time === 'night' ? glow * 0.8 : glow }, lift, ...more });
  const kelp = (x: number, h: number, lean: number, w = 0.02): Ring => { const spine = line(16, (t) => [x + lean * t + 0.018 * Math.sin(t * 8 + x * 20), 0.28 + h * t] as [number, number]); return [...spine.map(([a, b], n) => [a - w * (1 - (n / 16) ** 2) * (n % 2 ? 1.25 : 0.7), b] as const), ...spine.map(([a, b], n) => [a + w * (1 - (n / 16) ** 2) * (n % 2 ? 0.7 : 1.25), b] as const).reverse()]; };
  const fish = (x: number, y: number, s: number, way: number): { body: Ring; band: Ring[]; eye: Ring } => { const at = (r: Ring) => moved(r, x, y, s, way); return { body: at(soft([[0.5, 0], [0.3, 0.2], [0.0, 0.26], [-0.26, 0.09], [-0.52, 0.26], [-0.45, 0], [-0.52, -0.24], [-0.26, -0.08], [0.0, -0.22], [0.3, -0.15]], 3)), band: [at(soft([[0.17, 0.22], [0.1, 0.235], [0.05, 0], [0.09, -0.19], [0.16, -0.18], [0.13, 0]], 3)), at(soft([[-0.06, 0.2], [-0.12, 0.16], [-0.14, 0], [-0.11, -0.13], [-0.06, -0.17], [-0.08, 0]], 3))], eye: at(circle(0.32, 0.055, 0.04, 8)) }; };
  const near = [fish(-0.12, 0.7, 0.13, 1), fish(0.13, 0.56, 0.105, -1), fish(0.03, 0.8, 0.075, 1)];
  const shoal = many(11, (n): Point => [-0.2 + (n % 4) * 0.055 + (Math.floor(n / 4) % 2) * 0.026, 0.56 - Math.floor(n / 4) * 0.032]);
  const rib = (s: number, x: number, w: number): Ring => { const inner = flow([[x - 0.02, 0], [x + 0.03, 0.28], [x + 0.01, 0.56], [x - 0.09, 0.78], [x - 0.24, 0.93]], 6); return [...inner, ...inner.map(([a, b], n) => { const t = n / (inner.length - 1); return [a + w * (1 - 0.55 * t), b + w * 0.85 * t * t] as const; }).reverse()].map(([a, b]) => [Math.min(HALF, a) * s, b] as const); };
  const valve = (x: number, y: number, r: number, colour: string, lift: number, n: number): Card => card(colour, [{ ring: circle(x, y, r, 22), holes: many(4, (m) => { const a = (m * Math.PI) / 2; const at = (g: number, q: number): Point => [x + q * r * Math.cos(g), y + q * r * Math.sin(g)]; return [at(a + 0.2, 0.34), ...line(4, (t) => at(a + 0.13 + 1.31 * t, 0.76) as [number, number]), at(a + 1.37, 0.34)]; }) }, circle(x, y, r * 0.16, 8)], lift, 0, { part: `valve${n}`, move: { how: 'rock', far: 0.35, takes: 8 + n * 2, about: [x, y], after: n * 2 } });
  return {
    layers: [
      stand(-0.6, [
        sea('#2f7f94', [rect(-0.5, 0.2, 0.5, 1.0)], 0, 0.75, { tone: { top: '#5fb3b8', low: '#1f5a78', high: 0.9, glow: mood.time === 'night' ? 0.5 : 0.8 }, shine: { at: [0, 0.62], wide: 1.2, much: 0.4, colour: '#8fe0dc' } }),
        // Light from above, a whale far off, rocks, weed, and fish that look in.
        sea('#86cbc8', [[[-0.09, 1.0], [0.01, 1.0], [-0.16, 0.3], [-0.3, 0.3]], [[0.06, 1.0], [0.12, 1.0], [0.1, 0.3], [0.0, 0.3]], [[0.18, 1.0], [0.23, 1.0], [0.32, 0.3], [0.22, 0.3]]], 0.009, 0.55, { thick: 0.002 }), sea('#3f8a9e', [soft([[0.29, 0.73], [0.24, 0.775], [0.1, 0.78], [0.0, 0.745], [-0.05, 0.75], [-0.09, 0.785], [-0.095, 0.75], [-0.115, 0.725], [-0.07, 0.725], [0.0, 0.715], [0.1, 0.705], [0.22, 0.705]], 4), soft([[0.14, 0.71], [0.1, 0.665], [0.07, 0.66], [0.09, 0.71]], 3)], 0.014, 0.6, { move: { how: 'drift', far: 0.03, takes: 22 }, part: 'whale' }),
        sea('#2a6076', [[[-0.5, 0.2], [0.5, 0.2], [0.5, 0.44], [0.4, 0.42], [0.3, 0.44], [0.22, 0.37], [0.1, 0.36], [0.0, 0.39], [-0.12, 0.34], [-0.22, 0.42], [-0.32, 0.4], [-0.4, 0.46], [-0.5, 0.45]]], 0.02, 0.55), sea('#c9d9c8', shoal.map(([x, y]) => soft([[x + 0.016, y], [x, y + 0.008], [x - 0.012, y + 0.002], [x - 0.02, y + 0.009], [x - 0.02, y - 0.008], [x - 0.012, y - 0.002], [x, y - 0.007]], 2)), 0.026, 0.7, { thick: 0.003, move: { how: 'drift', far: 0.05, takes: 13 }, part: 'shoal' }),
        sea('#d9853f', [near[0].body, near[2].body], 0.032, 0.7, { move: { how: 'drift', far: 0.035, takes: 9 }, part: 'fish' }), sea('#f6ead0', [...near[0].band, ...near[2].band], 0.037, 0.8, { thick: 0.003, move: { how: 'drift', far: 0.035, takes: 9 }, part: 'fish' }), sea('#22303a', [near[0].eye, near[2].eye], 0.0375, 0.3, { thick: 0.003, move: { how: 'drift', far: 0.035, takes: 9 }, part: 'fish' }), sea('#e0b84c', [near[1].body], 0.0325, 0.7, { move: { how: 'drift', far: 0.03, takes: 11, after: 4 }, part: 'fish2' }), sea('#7a4a6a', near[1].band, 0.0378, 0.6, { thick: 0.003, move: { how: 'drift', far: 0.03, takes: 11, after: 4 }, part: 'fish2' }), sea('#22303a', [near[1].eye], 0.038, 0.3, { thick: 0.003, move: { how: 'drift', far: 0.03, takes: 11, after: 4 }, part: 'fish2' }),
        sea('#2f7a5f', [kelp(-0.23, 0.34, 0.04), kelp(0.24, 0.28, -0.03)], 0.043, 0.55, { move: sway(0, 0.2, 1), part: 'kelp' }), sea('#5f9a5a', [kelp(-0.18, 0.22, 0.03, 0.015), kelp(0.19, 0.36, 0.02, 0.016), kelp(0.28, 0.22, -0.02, 0.015)], 0.049, 0.55, { move: sway(0, 0.2, 2), part: 'kelp' }), sea('#c45f5a', [ribbon([[-0.05, 0.3], [-0.05, 0.38]], 0.018, 0.01), ribbon([[-0.05, 0.34], [-0.085, 0.4]], 0.013, 0.008), ribbon([[-0.05, 0.35], [-0.015, 0.41]], 0.013, 0.008), ribbon([[-0.05, 0.37], [-0.055, 0.425]], 0.011, 0.007), circle(-0.085, 0.4, 0.008, 8), circle(-0.015, 0.41, 0.008, 8), circle(-0.055, 0.425, 0.008, 8)], 0.0495, 0.6), sea('#e6f4ee', many(9, (n) => ({ ring: circle(0.09 + 0.012 * Math.sin(n * 2), 0.42 + n * 0.05, 0.005 + (n % 3) * 0.003, 10) })), 0.055, 0.8, { thick: 0.003, move: { how: 'bob', far: 0.03, takes: 4 } }),
      ]),
      stand(-0.5, [
        // Plates of iron, riveted.
        ...k.wall({ high, colour: hull, holes: [window], pattern: 'none', far: 0.08 }), card(shift(hull, 0.05), around([-0.93, -0.62, -0.31, 0, 0.31, 0.62].flatMap((x, n): Rect[] => (n % 2 ? [[x + 0.005, 0.01, x + 0.305, 0.3], [x + 0.005, 0.31, x + 0.305, 0.72], [x + 0.005, 0.73, x + 0.305, Math.min(high(x), high(x + 0.31)) - 0.02]] : [[x + 0.005, 0.01, x + 0.305, 0.5], [x + 0.005, 0.51, x + 0.305, Math.min(high(x), high(x + 0.31)) - 0.02]])), [grown(window, -0.03)]), 0.0065, 0.08, { thick: 0.004 }), card(shift(hull, -0.1), [-0.6, -0.33, 0.33, 0.6].flatMap((x) => many(15, (n) => circle(x, 0.045 + n * 0.064, 0.0065, 7)).filter((c) => c[0][1] < high(x) - 0.06)).concat([-0.86, -0.78, -0.7, 0.7, 0.78, 0.86].flatMap((x) => [0.3, 0.52].map((y) => circle(x, y, 0.0065, 7)))), 0.0115, 0.06, { thick: 0.004 }),
        card(shift(hull, -0.12), [band(high, -0.055, 0.012)], 0.014, 0.05, { high: 2 }), card(shift(hull, 0.09), many(19, (n) => { const x = -0.87 + n * 0.0967; return circle(x, high(x) - 0.026, 0.0075, 7); }), 0.0215, 0.05, { thick: 0.004 }),
        ...port(k, 0, 0.6, 0.3, 0.02, 0.055, 18, brass),
        // Pipes that go where nobody knows, with valves.
        card('#a85a3a', [rect(-0.443, 0.21, -0.417, 0.93), rect(-0.9, 0.187, -0.43, 0.213), rect(-0.7, 0.915, -0.43, 0.941), circle(-0.43, 0.2, 0.021, 12), circle(-0.43, 0.928, 0.021, 12)], 0.026, 0.03), card(brass, [rect(0.419, 0.26, 0.441, 0.96), rect(0.43, 0.249, 0.9, 0.271), circle(0.43, 0.26, 0.018, 12), rect(0.467, 0.38, 0.483, 0.96), rect(0.475, 0.372, 0.9, 0.388), circle(0.475, 0.38, 0.014, 12)], 0.026, 0.03), card(shift(brass, -0.1), [box(-0.43, 0.7, 0.044, 0.02), box(-0.43, 0.42, 0.044, 0.02), box(0.43, 0.74, 0.038, 0.018), box(0.43, 0.46, 0.038, 0.018), box(0.475, 0.6, 0.03, 0.016), circle(-0.43, 0.55, 0.018, 10), circle(0.43, 0.6, 0.016, 10)], 0.0325, 0.02), valve(-0.43, 0.55, 0.044, '#a8322d', 0.041, 0), valve(0.45, 0.6, 0.04, '#dfae3d', 0.041, 1),
        ...dial(k, -0.74, 0.74, 0.055, 2.2, 0.02, 0), ...dial(k, -0.76, 0.56, 0.038, 0.9, 0.02, 1), ...dial(k, -0.51, 0.76, 0.034, 1.6, 0.02, 2), ...dial(k, 0.6, 0.79, 0.052, 1.1, 0.02, 3), ...dial(k, 0.755, 0.68, 0.045, 2.6, 0.02, 4),
        // A lamp in a cage.
        glows('#ffd98a', [turned(0.64, 0.52, [[0.034, 0], [0.04, 0.03], [0.026, 0.075]], 1, 3)], 0.02, [0.64, 0.56, 0.9, 0.5], { always: true, part: 'cage' }), card(shift(brass, -0.15), [box(0.64, 0.59, 0.07, 0.016), turned(0.64, 0.6, [[0.028, 0], [0.012, 0.022]]), ...[-0.03, 0, 0.03].map((x) => ribbon(flow([[0.64 + x * 0.8, 0.592], [0.64 + x * 1.5, 0.55], [0.64 + x, 0.512]], 3), 0.0055)), box(0.64, 0.508, 0.07, 0.009), box(0.64, 0.55, 0.092, 0.006)], 0.0265, 0, { part: 'cage' }),
      ]),
      stand(-0.4, [
        // The wheel and the board in front of the window.
        card('#5a3a2a', [rect(-0.24, 0, 0.24, 0.16)], 0.0), card('#7a5236', [{ ring: rect(-0.25, 0, 0.25, 0.185), holes: [rect(-0.225, 0.03, -0.012, 0.155), rect(0.012, 0.03, 0.225, 0.155)] }], 0.0065), card(brass, [[[-0.28, 0.18], [0.28, 0.18], [0.25, 0.235], [-0.25, 0.235]], rect(-0.26, 0, 0.26, 0.016)], 0.012), ...dial(k, -0.2, 0.208, 0.018, 2, 0.0185, 5), ...dial(k, 0.2, 0.208, 0.018, 1, 0.0185, 6), card('#e9dcc0', [-0.13, -0.1, 0.1, 0.13].map((x, n) => ribbon([[x, 0.205], [x + (n % 2 ? 0.01 : -0.01), 0.26]], 0.006)), 0.0185, 0, { part: 'levers' }), card('#a8322d', [-0.13, -0.1, 0.1, 0.13].map((x, n) => circle(x + (n % 2 ? 0.01 : -0.01), 0.263, 0.01, 9)), 0.024, 0, { part: 'levers' }),
        card('#6a4430', [{ ring: circle(0, 0.255, 0.092, 34), holes: [circle(0, 0.255, 0.074, 32)] }, ...many(8, (n) => { const a = (n * Math.PI) / 4 + 0.39; return ribbon([[0.016 * Math.cos(a), 0.255 + 0.016 * Math.sin(a)], [0.122 * Math.cos(a), 0.255 + 0.122 * Math.sin(a)]], 0.011, 0.013); }), circle(0, 0.255, 0.022, 14)], 0.026, 0, { part: 'wheel', move: { how: 'rock', far: 0.16, takes: 7, about: [0, 0.255] } }), card(brass, [{ ring: circle(0, 0.255, 0.087, 34), holes: [circle(0, 0.255, 0.081, 32)] }, circle(0, 0.255, 0.012, 12)], 0.0325, 0, { part: 'wheel', thick: 0.003, move: { how: 'rock', far: 0.16, takes: 7, about: [0, 0.255] } }),
      ]),
      stand(-0.31, [
        // The periscope, pulled down; a ladder to the hatch; charts on a table.
        card('#8d9aa0', [rect(0.315, 0.42, 0.355, 1.02), turned(0.335, 0.3, [[0.02, 0], [0.034, 0.02], [0.036, 0.13], [0.026, 0.15]])], 0.0, 0, { part: 'periscope' }), card('#b9c4c8', [rect(0.324, 0.46, 0.332, 1.0), rect(0.31, 0.33, 0.318, 0.41)], 0.0065, 0, { part: 'periscope', thick: 0.003 }), card(brass, [box(0.335, 0.62, 0.056, 0.022), box(0.335, 0.87, 0.056, 0.022), circle(0.335, 0.375, 0.024, 16), ribbon([[0.24, 0.35], [0.3, 0.35]], 0.014), ribbon([[0.37, 0.35], [0.43, 0.35]], 0.014)], 0.007, 0, { part: 'periscope' }), card('#2a2a30', [circle(0.335, 0.375, 0.014, 12), ribbon([[0.23, 0.35], [0.262, 0.35]], 0.021), ribbon([[0.408, 0.35], [0.44, 0.35]], 0.021)], 0.0135, 0, { part: 'periscope', thick: 0.004 }),
        card('#6f7d82', [rect(-0.66, 0, -0.645, 0.98), rect(-0.54, 0, -0.525, 0.98), ...many(11, (n) => rect(-0.65, 0.07 + n * 0.083, -0.535, 0.083 + n * 0.083))], 0.0),
        card('#6a4430', [ribbon([[0.56, 0], [0.58, 0.18]], 0.02), ribbon([[0.8, 0], [0.78, 0.18]], 0.02), rect(0.56, 0.16, 0.8, 0.185)], 0.0), card('#8a5f42', [[[0.52, 0.183], [0.84, 0.183], [0.81, 0.215], [0.55, 0.215]]], 0.0065), card('#f0e2bc', [[[0.56, 0.19], [0.74, 0.188], [0.73, 0.21], [0.575, 0.211]], ribbon([[0.73, 0.222], [0.82, 0.212]], 0.022)], 0.012, 0, { part: 'charts' }), card('#5f9aa8', [[[0.59, 0.194], [0.65, 0.193], [0.66, 0.206], [0.6, 0.207]]], 0.017, 0, { part: 'charts', thick: 0.003 }), card(brass, [ribbon([[0.69, 0.2], [0.705, 0.27]], 0.006), ribbon([[0.725, 0.2], [0.705, 0.27]], 0.006), circle(0.705, 0.272, 0.009, 8)], 0.018, 0, { part: 'charts' }),
      ]),
      stand(-0.2, [
        card(shift(hull, -0.13), [rib(1, 0.84, 0.13), rib(-1, 0.84, 0.13)], 0.0, 0, { high: 1 }), card(shift(hull, 0.04), [rib(1, 0.85, 0.022), rib(-1, 0.85, 0.022)], 0.0065, 0, { high: 1 }), card(brass, both(many(10, (n) => { const p = flow([[0.77, 0], [0.82, 0.28], [0.8, 0.56], [0.7, 0.78], [0.55, 0.93]], 6)[1 + n * 2]; return circle(p[0] + 0.102 - n * 0.002, p[1] + 0.022 + n * 0.002, 0.009, 8); })), 0.0068, 0, { thick: 0.004 }),
      ]),
      stand(0.43, [
        // A helmet for whoever has to go outside, and the captain's chair.
        ...k.piece('helmet', -0.75, 0, 1, [['#a8702e', 0.0, [soft([[-0.13, 0.0], [-0.135, 0.03], [-0.09, 0.06], [0.09, 0.06], [0.135, 0.03], [0.13, 0.0]], 3), box(0, 0.04, 0.15, 0.03)]], [brass, 0.006, [circle(0, 0.155, 0.1, 34), ribbon(flow([[-0.05, 0.25], [0, 0.272], [0.05, 0.25]], 3), 0.014)]], [shift(brass, 0.11), 0.0125, [ribbon(flow([[-0.078, 0.14], [-0.072, 0.19], [-0.04, 0.23]], 3), 0.013, 0.005)]], [shift(brass, -0.14), 0.013, [circle(0.012, 0.155, 0.056, 28), circle(-0.092, 0.155, 0.022, 14), box(0, 0.054, 0.17, 0.012), ...many(6, (n) => circle(-0.1 + n * 0.04, 0.026, 0.0075, 8))]], ['#2c4a54', 0.0195, [circle(0.012, 0.155, 0.043, 26)]], ['#8fc3c4', 0.024, [ribbon([[-0.012, 0.15], [0.012, 0.185]], 0.012), ribbon([[0.01, 0.13], [0.04, 0.17]], 0.006)]], [brass, 0.026, [ribbon([[0.012, 0.112], [0.012, 0.198]], 0.007), ribbon([[-0.031, 0.155], [0.055, 0.155]], 0.007)]]]),
        ...k.armchair(0.75, 0.33, plush, 0.004),
      ]),
    ],
    ground: k.ground('#6f665c', 'chequer', { accent: '#5a534c', on: k.persian({ at: 0.12, wide: 0.52, deep: 0.27, field: shift(plush, -0.02), border: '#2f4a5a', accent: brass }) }),
    rows: { ...k.rows(0.68, 0.62), back: k.row(-0.24, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.58, 1]]) },
    fire: k.burning([0.3, 0.6, 0.0], 0.8, '#ffcf92'),
    light: { ...dim(k, 0.85), dark: Math.max(0.7, mood.dark), sky: '#8fc0c4', floor: '#5a6a68', behind: '#10262e' },
  };
});

/** The other side of the street: shops with awnings, lit when it is dark, and a street lamp. */
const street = (k: Tools, from: number, half: number): Card[] => {
  const { d, mood } = k;
  const night = mood.time === 'night';
  const beyond = (colour: string, shapes: readonly Shape[], lift: number, glow = night ? 0.25 : 0.85): Card => { const c = k.card(colour, shapes, lift, 0.2, { thick: 0.004 }); return { ...c, tone: { ...c.tone, glow } }; };
  const shops = many(Math.round((half * 2) / 0.22), (n) => ({ x: -half + 0.11 + n * 0.22, c: Math.floor(d() * 3) }));
  const COLOURS = ['#b5493a', '#3f7a6a', '#d39a3a'];
  const snowy = mood.weather === 'snow';
  return [
    ...COLOURS.map((c, m) => beyond(shift(c, -0.1), shops.filter((s) => s.c === m).map(({ x }) => rect(x - 0.098, 0, x + 0.098, from + 0.2)), 0.05 + m * 0.0002)).filter((c) => c.shapes.length),
    beyond(night ? '#ffd58a' : '#a9c6c4', shops.flatMap(({ x }) => [rect(x - 0.085, from + 0.02, x + 0.02, from + 0.15), rect(x + 0.038, from - 0.05, x + 0.082, from + 0.14)]), 0.055, night ? 1 : 0.85), beyond('#5a4a48', shops.flatMap(({ x }) => [box(x - 0.055, from + 0.02, 0.018, 0.05), box(x - 0.03, from + 0.02, 0.012, 0.07), box(x - 0.005, from + 0.02, 0.02, 0.035)]), 0.0595, night ? 0.5 : 0.7),
    ...COLOURS.map((c, m) => beyond(c, shops.filter((s) => s.c === m).map(({ x }) => [[x - 0.1, from + 0.2], [x + 0.1, from + 0.2], ...line(20, (t) => [x + 0.112 - 0.224 * t, from + 0.142 - 0.009 * Math.abs(Math.sin(t * 5 * Math.PI))] as [number, number])] as Ring), 0.0602 + m * 0.0002)).filter((c) => c.shapes.length), beyond(snowy ? '#ffffff' : '#f3e8cd', shops.flatMap(({ x }) => many(3, (n) => [[x - 0.07 + n * 0.06, from + 0.2], [x - 0.05 + n * 0.06, from + 0.2], [x - 0.056 + n * 0.068, from + 0.136], [x - 0.078 + n * 0.068, from + 0.136]] as Ring)), 0.065),
    beyond(snowy ? '#eef3f6' : '#b7a892', [rect(-half, 0, half, from - 0.015)], 0.066), beyond('#2f3a42', [box(-0.05, from - 0.03, 0.01, 0.27), box(-0.05, from - 0.03, 0.022, 0.02), [[-0.07, from + 0.29], [-0.03, from + 0.29], [-0.05, from + 0.315]]], 0.0705), { ...beyond('#ffe3a0', [[[-0.062, from + 0.24], [-0.038, from + 0.24], [-0.032, from + 0.29], [-0.068, from + 0.29]]], 0.075, night ? 1.4 : 0.9), ...(k.lit && { shine: { at: [-0.05, from + 0.265] as [number, number], wide: 0.5, much: 0.5, colour: '#ffd590' } }) },
  ];
};
const hold = room('below deck in the hold of a ship: ribs of oak, barrels, crates, hammocks, a swinging lantern, light through the grating; a stowaway, people carried off as slaves, emigrants, smugglers, a storm heard from below, treasure', (k) => {
  const { d, card } = k;
  const wood = pick(d, ['#7a5a40', '#6f5544', '#82603e']);
  const [beam, pale, rope] = [shift(wood, -0.15), shift(wood, 0.09), '#c9a870'];
  const high: High = (x) => 1.05 + 0.03 * Math.cos(x * 1.4);
  const plank = many(11, (n) => { const y = 0.02 + n * 0.09; const at = (x: number, u: number) => u + 0.05 * (1 - (u / 1)) * (x * x) * 1.6; return [...line(16, (t) => [-HALF + 2 * HALF * t, at(-HALF + 2 * HALF * t, y)] as [number, number]), ...line(16, (t) => [HALF - 2 * HALF * t, at(HALF - 2 * HALF * t, y + 0.083)] as [number, number])] as Ring; });
  const timbers = [-0.78, -0.47, -0.16, 0.16, 0.47, 0.78];
  const hatch: Rect = [-0.17, 0.86, 0.17, 0.99];
  const about: [number, number] = [0.36, 0.95];
  const swing = { how: 'rock', far: 0.09, takes: 3.8, about } as const;
  /** A hammock between two hooks, and whoever sleeps in it by day has left a blanket. */
  const hammock = (x: number, y: number, w: number, lift: number, cloth: string, blanket: string, n: number): Card[] => {
    const move = { how: 'rock', far: 0.022, takes: 4.4 + n * 0.5, about: [x, y + 0.24] as [number, number], after: n } as const;
    const part = `hammock${n}`;
    const [l, r] = [x - w / 2, x + w / 2];
    const low = flow([[l, y + 0.05], [x - w * 0.28, y - 0.05], [x, y - 0.075], [x + w * 0.28, y - 0.05], [r, y + 0.05]], 6);
    return [
      card(rope, [l, r].flatMap((q, m) => { const s = m ? 1 : -1; return many(4, (i) => ribbon([[q - s * 0.004 * i, y + 0.052 - i * 0.012], [q + s * 0.085, y + 0.15]], 0.0055)).concat([ribbon([[q + s * 0.08, y + 0.143], [q + s * 0.12, y + 0.2]], 0.011)]); }), lift, 0, { part, move }),
      card(shift(cloth, -0.1), [[...flow([[l, y + 0.055], [x - w * 0.25, y + 0.03], [x, y + 0.02], [x + w * 0.25, y + 0.03], [r, y + 0.055]], 6), ...[...low].reverse()]], lift + 0.007, 0, { part, move }), card('#e9dcc0', [soft([[l + w * 0.12, y + 0.03], [l + w * 0.16, y + 0.075], [l + w * 0.3, y + 0.07], [l + w * 0.33, y + 0.0]], 4)], lift + 0.0135, 0, { part, move }), card(blanket, [soft([[x - w * 0.1, y - 0.01], [x - w * 0.06, y + 0.05], [x + w * 0.12, y + 0.055], [x + w * 0.3, y + 0.04], [x + w * 0.34, y - 0.02], [x + w * 0.31, y - 0.12], [x + w * 0.2, y - 0.15], [x + w * 0.17, y - 0.05], [x, y - 0.03]], 4)], lift + 0.0195, 0, { part, move }), card(cloth, [[...low.slice(1, -1).map(([a, b]) => [a, b + 0.062 - 0.02 * Math.abs((a - x) / (w / 2))] as Point), ...low.slice(1, -1).reverse()]], lift + 0.026, 0, { part, move }), card(shift(cloth, 0.08), [ribbon(low.slice(1, -1).map(([a, b]) => [a, b + 0.052 - 0.02 * Math.abs((a - x) / (w / 2))] as Point), 0.006), ribbon(low.slice(2, -2).map(([a, b]) => [a, b + 0.022] as Point), 0.004, 0.001)], lift + 0.0325, 0, { part, thick: 0.003, move }),
    ];
  };
  const sack = (x: number, y: number, s: number, lift: number, colour: string, n: number): Card[] => k.piece(`sack${n}`, x, y, s, [[colour, lift, [soft([[-0.4, 0.0], [-0.48, 0.25], [-0.4, 0.62], [-0.14, 0.78], [-0.2, 0.98], [0, 0.92], [0.2, 0.98], [0.14, 0.78], [0.4, 0.62], [0.48, 0.25], [0.4, 0.0]], 4)]], [shift(colour, -0.12), lift + 0.0062, [ribbon(flow([[-0.15, 0.79], [0, 0.76], [0.15, 0.79]], 3), 0.05), ribbon(flow([[-0.08, 0.72], [-0.13, 0.52], [-0.1, 0.36]], 3), 0.03, 0.005), ribbon(flow([[0.1, 0.72], [0.16, 0.5], [0.12, 0.3]], 3), 0.03, 0.005)]], ['#8a4438', lift + 0.0066, [{ ring: circle(0, 0.3, 0.12, 16), holes: [circle(0, 0.3, 0.08, 14)] }]]]);
  return {
    layers: [
      stand(-0.5, [
        ...k.wall({ high, colour: wood, holes: [], pattern: 'none', far: 0.1 }), card(shift(wood, 0.04), plank, 0.0065, 0.1, { thick: 0.004 }), card(shift(wood, -0.09), many(20, () => { const [x, y] = [between(d, -0.86, 0.7), 0.05 + Math.floor(between(d, 0, 10)) * 0.09 + between(d, 0.0, 0.03)]; return ribbon(flow([[x, y], [x + 0.06, y + 0.004], [x + between(d, 0.1, 0.17), y - 0.002]], 3), 0.0045, 0.001); }), 0.0115, 0.1, { thick: 0.002 }),
        // Water has found a way in, long ago.
        card(shift(blend(wood, '#4f7f6a', 0.55), -0.05), [[...line(44, (t) => [-HALF + 2 * HALF * t, 0.085 + 0.022 * Math.sin(t * 21) + 0.018 * Math.sin(t * 47)] as [number, number]).reverse(), [-HALF, 0], [HALF, 0]]], 0.0148, 0.08, { thick: 0.002 }),
        card(beam, timbers.map((x) => [[x * 0.9 - 0.036, 0], [x * 0.9 + 0.036, 0], ...flow([[x * 0.97 + 0.034, 0.3], [x + 0.032, 0.65], [x + 0.032, high(x) - 0.002]], 4), ...flow([[x - 0.032, high(x) - 0.002], [x - 0.032, 0.65], [x * 0.97 - 0.034, 0.3]], 4)]), 0.019, 0.05), card(shift(beam, 0.07), timbers.map((x) => ribbon(flow([[x * 0.9 - 0.022, 0.01], [x * 0.97 - 0.02, 0.3], [x - 0.019, 0.65], [x - 0.019, high(x) - 0.01]], 5), 0.007)), 0.026, 0.05, { thick: 0.003 }), card('#2b292e', timbers.flatMap((x) => [0.16, 0.4, 0.7].flatMap((y) => [circle(x * (0.9 + y * 0.12) + 0.012, y, 0.007, 7)])), 0.0265, 0.04, { thick: 0.003 }),
      ]),
      stand(-0.42, [
        // The deck above, its beams, and the grating the day falls through.
        k.glows(k.lit ? '#8fa8d8' : '#cfe6e4', [rect(...hatch)], 0.0, [0, 0.9, 1.0, 0.35], { always: true }), card(beam, [{ ring: rect(hatch[0] - 0.03, hatch[1] - 0.028, hatch[2] + 0.03, hatch[3] + 0.03), holes: many(6 * 2, (n) => rect(hatch[0] + 0.004 + (n % 6) * 0.0565, hatch[1] + 0.004 + Math.floor(n / 6) * 0.065, hatch[0] + 0.0495 + (n % 6) * 0.0565, hatch[1] + 0.058 + Math.floor(n / 6) * 0.065)) }], 0.0065, 0, { high: 1.2 }),
        { shapes: [[-0.15, -0.21], [-0.04, -0.03], [0.07, 0.15]].map(([a, b]) => ({ ring: [[a, 0.83], [a + 0.08, 0.83], [b + 0.13, 0.02], [b - 0.05, 0.02]] as Ring })), tone: { top: blend(wood, k.lit ? '#b9c9f0' : '#fff3cf', 0.62), low: blend(wood, k.lit ? '#9fb2e6' : '#fff0c4', 0.12), high: 0.85, glow: 0.3 }, lift: 0.0, thick: 0.002 },
        // A ladder up to it.
        card(pale, [ribbon([[-0.3, 0], [-0.155, 0.9]], 0.022), ribbon([[-0.19, 0], [-0.045, 0.9]], 0.022), ...many(9, (n) => { const t = 0.07 + n * 0.096; return ribbon([[-0.3 + 0.145 * t, t * 0.9], [-0.19 + 0.145 * t, t * 0.9]], 0.018); })], 0.0135),
      ]),
      stand(-0.37, [
        // The cargo, stacked and tied down.
        ...barrel(k, 0.31, 0, 0.17, 0.23, '#a0693f', 0.0, 'stack0'), ...barrel(k, 0.5, 0, 0.17, 0.23, '#94613d', 0.0003, 'stack1'), ...barrel(k, 0.69, 0, 0.17, 0.23, '#a87345', 0.0006, 'stack2'), ...barrel(k, 0.41, 0.225, 0.17, 0.23, '#8d5c3a', 0.03, 'stack3'), ...barrel(k, 0.6, 0.225, 0.17, 0.23, '#a0693f', 0.0303, 'stack4'),
        ...crate(k, -0.7, 0, 0.24, 0.2, '#a5835a', 0.0, 'box0'), ...crate(k, -0.45, 0, 0.2, 0.15, '#94754f', 0.0004, 'box1'), ...crate(k, -0.66, 0.2, 0.17, 0.14, '#b08f62', 0.0008, 'box2'), card('#5a3a2c', [box(-0.7, 0.08, 0.08, 0.02), [[-0.69, 0.25], [-0.63, 0.25], [-0.66, 0.3]]], 0.026, 0, { thick: 0.002 }),
        ...sack(-0.44, 0.15, 0.15, 0.03, '#c9b187', 0), card(rope, [ribbon(flow([[0.27, 0.2], [0.33, 0.33], [0.42, 0.4], [0.6, 0.41], [0.7, 0.32], [0.78, 0.18]], 5), 0.0085)], 0.062),
      ]),
      stand(-0.3, [
        ...hammock(-0.54, 0.63, 0.44, 0.0, '#d9c9a0', '#8a4438', 0), ...hammock(0.635, 0.7, 0.33, 0.0004, '#cdbd96', '#4f6b7d', 1),
      ]),
      stand(-0.27, [card('#3a3230', [box(0.36, 0.8, 0.008, 0.16)], 0.012, 0, { part: 'lamp', move: swing }), ...lantern(k, 0.36, 0.6, 0.2, 0.012, { move: swing, wide: 1.6, much: 0.7, part: 'lamp' })]),
      stand(-0.2, [
        // Two of the ribs close by, with the knees that carry the deck.
        card(shift(beam, -0.03), both([[...flow([[0.76, 0], [0.82, 0.25], [0.84, 0.55], [0.81, 0.78], [0.72, 0.92], [0.56, 0.97]], 5), [0.56, 1.03], [0.93, 1.03], [0.93, 0]]]), 0.0, 0, { high: 1 }), card(shift(beam, 0.06), both([ribbon(flow([[0.785, 0.02], [0.845, 0.25], [0.862, 0.55], [0.832, 0.79], [0.74, 0.935], [0.58, 0.99]], 5), 0.01)]), 0.0065, 0, { thick: 0.003, high: 1 }), card('#2b292e', both([[0.89, 0.12], [0.9, 0.4], [0.9, 0.66], [0.86, 0.86], [0.74, 0.985]].map(([x, y]) => circle(x, y, 0.01, 8))), 0.0068, 0, { thick: 0.004 }),
        card(rope, [...[0.085, 0.068, 0.051].map((r) => ({ ring: circle(-0.86, 0.46, r * 0.8, 24, 1.4), holes: [circle(-0.86, 0.46, r * 0.8 - 0.01, 24, 1.43)] }))], 0.0125, 0, { part: 'coil' }), card('#8d9aa0', [{ ring: soft([[0.86, 0.56], [0.85, 0.44], [0.875, 0.36], [0.915, 0.38], [0.925, 0.42]], 4).concat([[0.91, 0.42], [0.905, 0.4], [0.88, 0.385], [0.868, 0.44], [0.875, 0.56]] as Point[]) }], 0.0125, 0, { part: 'hook' }),
      ]),
      stand(0.43, [
        ...barrel(k, 0.77, 0, 0.2, 0.25, '#a0693f', 0.0, 'near'), ...k.piece('rat', 0.77, 0.247, 0.17, [['#6f6460', 0.031, [soft([[-0.42, 0.02], [-0.44, 0.24], [-0.24, 0.4], [0.02, 0.38], [0.2, 0.3], [0.44, 0.12], [0.45, 0.06], [0.2, 0.02]], 4), circle(0.12, 0.38, 0.085, 14)]], ['#c99a94', 0.037, [circle(0.12, 0.38, 0.05, 12), circle(0.45, 0.095, 0.025, 8), ribbon(flow([[-0.4, 0.06], [-0.62, 0.04], [-0.74, 0.16], [-0.68, 0.34]], 5), 0.035, 0.012)]], ['#1f1a1c', 0.0375, [circle(0.27, 0.2, 0.024, 8)]]]),
        ...sack(-0.84, 0, 0.2, 0.0, '#c9b187', 1), ...sack(-0.67, 0, 0.17, 0.0135, '#b59c74', 2),
      ]),
    ],
    ground: k.ground(shift(wood, 0.02), 'planks', { on: [k.laid(k.lit ? '#b9c9f02e' : '#fff0c43c', many(6, (n) => { const [a, b] = [-0.19 + (n % 3) * 0.13, Math.floor(n / 3)]; return [[a, -0.24 + b * 0.18], [a + 0.1, -0.24 + b * 0.18], [a + 0.115 + b * 0.02, -0.09 + b * 0.18], [a + 0.005, -0.09 + b * 0.18]] as Ring; })), k.laid('#3f6f744a', [soft([[-0.5, 0.3], [-0.3, 0.24], [-0.06, 0.3], [0.1, 0.4], [-0.1, 0.5], [-0.4, 0.46]], 4)]), k.laid(shift(rope, -0.02), [ribbon(flow([[0.3, 0.46], [0.42, 0.4], [0.5, 0.5], [0.38, 0.56], [0.28, 0.5], [0.4, 0.42]], 5), 0.014)])] }),
    rows: { ...k.rows(0.66, 0.6), back: k.row(-0.24, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.6, 1]]) },
    falls: 'dust',
    fire: k.burning([0.3, 0.55, 0.0], 1.35, '#ffb45e'),
    light: { ...dim(k, 0.6), dark: Math.max(0.72, k.mood.dark) },
  };
});

const bookshop = room('in a bookshop: shelves to the ceiling, tables heaped with books, a ladder, a shop window with the street behind it, a till, a cat asleep; second-hand books, a bookseller, a reader who finds something', (k) => {
  const { d, mood, card, glows } = k;
  const [wood, wall, sign] = pick(d, [['#4f6f62', '#e8dcc0', '#8e2f3c'], ['#7a4a3a', '#e3d6b4', '#2f5b57'], ['#3f5a72', '#eadfc6', '#a8482f']] as const);
  const [pale, gold] = [shift(wood, 0.08), '#cf9f45'];
  const COLOURS = ['#a8402f', '#2f5f73', '#c99a45', '#58734c', '#6d4a6a', '#e3cfa6'];
  const pane = rect(-0.31, 0.32, 0.19, 0.88);
  const door = rect(0.27, 0.0, 0.49, 0.88);
  const glass = rect(0.3, 0.26, 0.46, 0.84);
  /** A heap of books, one across the other. */
  const heap = (x: number, y: number, wide: number, count: number, lift: number, part: string): Card[] => {
    const all = many(count, (n) => ({ n, h: between(d, 0.016, 0.027), w: wide * between(d, 0.76, 1), dx: between(d, -0.1, 0.1) * wide, c: COLOURS[Math.floor(d() * 5)] }));
    const tops = all.map((_, n) => y + all.slice(0, n).reduce((s, b) => s + b.h, 0));
    const of = (c: string) => all.filter((b) => b.c === c).map((b) => rect(x + b.dx - b.w / 2, tops[b.n] + 0.001, x + b.dx + b.w / 2, tops[b.n] + b.h - 0.001));
    return [...COLOURS.map((c, n) => card(c, of(c), lift + n * 0.0002, 0, { part })).filter((c) => c.shapes.length), card('#f3e8cd', all.filter((b) => b.n % 2).map((b) => rect(x + b.dx + b.w * 0.14, tops[b.n] + 0.004, x + b.dx + b.w / 2 + 0.001, tops[b.n] + b.h - 0.004)), lift + 0.0065, 0, { part, thick: 0.003 }), card(shift(gold, 0.08), all.filter((b) => !(b.n % 2)).flatMap((b) => [-0.32, 0.32].map((q) => rect(x + b.dx + q * b.w - 0.003, tops[b.n] + 0.002, x + b.dx + q * b.w + 0.003, tops[b.n] + b.h - 0.002))), lift + 0.0067, 0, { part, thick: 0.003 })];
  };
  const top = (x: number, y: number, s: number, c: string, lift: number, part: string): Card[] => [card(c, [[[x - 0.05 * s, y], [x + 0.05 * s, y], [x + 0.046 * s, y + 0.13 * s], [x - 0.046 * s, y + 0.13 * s]]], lift, 0, { part }), card('#f3e8cd', [box(x, y + 0.075 * s, 0.06 * s, 0.026 * s), star(x, y + 0.045 * s, 0.017 * s)], lift + 0.0062, 0, { part, thick: 0.003 })];
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[-0.16, 0.8], [0.06, 0.82]], land: 'none', half: 0.68, high: 1.0, from: 0.5 }), ...roofs(k, 0.6, 0.66, 'dome', -0.14), ...street(k, 0.33, 0.66)]),
      stand(-0.5, [
        ...k.wall({ high: 1.06, colour: wall, holes: [pane, glass], pattern: 'none' }),
        // The window seen from inside, with the name of the shop the wrong way round.
        card(wood, [{ ring: rect(-0.35, 0.24, 0.23, 0.93), holes: [pane] }, { ring: door, holes: [glass] }], 0.0085, 0.06), card(pale, [frame(pane, 4, 2, 0.01, 0.014), frame(glass, 1, 2, 0.01, 0.012), rect(0.3, 0.05, 0.46, 0.21), rect(-0.36, 0.225, 0.24, 0.252)], 0.015, 0.05), card(shift(wood, -0.08), [rect(0.315, 0.065, 0.445, 0.195)], 0.0212, 0.04, { thick: 0.003 }), card(gold, [circle(0.29, 0.44, 0.012, 10), ribbon(flow([[0.29, 0.44], [0.31, 0.445], [0.325, 0.438]], 3), 0.008), ribbon(flow([[0.38, 0.99], [0.4, 1.0], [0.42, 0.97]], 4), 0.007), turned(0.42, 0.925, [[0.024, 0], [0.018, 0.012], [0.013, 0.034], [0.003, 0.045]], 1, 3)], 0.0215, 0.02, { part: 'bell', move: { how: 'rock', far: 0.03, takes: 4, about: [0.4, 1] } }),
        card('#f3e8cd', [[[0.335, 0.5], [0.425, 0.5], [0.425, 0.56], [0.335, 0.56]], ribbon([[0.345, 0.56], [0.38, 0.6]], 0.004), ribbon([[0.415, 0.56], [0.38, 0.6]], 0.004)], 0.0215, 0.02, { part: 'open' }), card(sign, [rect(0.345, 0.522, 0.415, 0.528), rect(0.352, 0.537, 0.408, 0.543)], 0.0275, 0.02, { part: 'open', thick: 0.002 }),
        card(shift(wood, -0.05), [rect(-HALF, 0.99, HALF, 1.065), rect(-HALF, 0, -0.36, 0.05)], 0.0158, 0.04), card(gold, [rect(-HALF, 0.985, HALF, 0.992)], 0.0225, 0.04, { thick: 0.003 }),
      ]),
      stand(-0.42, [
        ...k.books([[-0.92, 0.02, -0.39, 0.96, 6]], 0.0, wood, 0.02), ...k.books([[0.53, 0.02, 0.92, 0.96, 6]], 0.0004, wood, 0.02),
        // Books in the window, with their backs to the street.
        ...heap(-0.25, 0.25, 0.1, 5, 0.004, 'show0'), ...top(-0.135, 0.25, 0.9, '#2f5f73', 0.004, 'show1'), ...top(-0.02, 0.25, 0.9, '#c99a45', 0.0044, 'show1'), ...heap(0.12, 0.25, 0.11, 4, 0.004, 'show2'),
      ]),
      stand(-0.34, [
        // A ladder on wheels, along a rail of brass.
        card(gold, [rect(-0.92, 0.83, -0.38, 0.842)], 0.004), card('#b98a54', [ribbon([[-0.52, 0], [-0.5, 0.88]], 0.02), ribbon([[-0.38, 0], [-0.4, 0.88]], 0.02), ...many(8, (n) => rect(-0.515 + n * 0.0016, 0.09 + n * 0.098, -0.385 - n * 0.0016, 0.106 + n * 0.098))], 0.011, 0, { part: 'ladder' }), card('#35343a', [circle(-0.52, 0.018, 0.018, 12), circle(-0.38, 0.018, 0.018, 12)], 0.0175, 0, { part: 'ladder' }),
        // Labels over the shelves; everything has its place, except the books.
        card('#f3e8cd', [box(-0.77, 0.885, 0.13, 0.034), box(0.72, 0.885, 0.13, 0.034)], 0.0, 0), card(sign, [box(-0.77, 0.897, 0.09, 0.006), box(-0.77, 0.908, 0.06, 0.004), box(0.72, 0.897, 0.09, 0.006), box(0.72, 0.908, 0.06, 0.004)], 0.0065, 0, { thick: 0.002 }),
        // The table in the middle.
        card(shift('#8a5f3e', -0.08), [ribbon([[-0.2, 0], [-0.185, 0.18]], 0.024), ribbon([[0.2, 0], [0.185, 0.18]], 0.024), rect(-0.2, 0.05, 0.2, 0.065)], 0.0), card('#8a5f3e', [rect(-0.22, 0.15, 0.22, 0.185)], 0.0065), card(shift('#8a5f3e', 0.1), [[[-0.25, 0.183], [0.25, 0.183], [0.225, 0.208], [-0.225, 0.208]]], 0.013), ...heap(-0.15, 0.195, 0.12, 4, 0.0195, 'pile0'), ...heap(0.15, 0.195, 0.12, 5, 0.0195, 'pile1'), ...heap(0.0, 0.195, 0.13, 2, 0.0195, 'pile2'), ...heap(-0.1, 0.066, 0.13, 3, 0.004, 'under'), ...heap(0.08, 0.066, 0.14, 2, 0.004, 'under'),
        // The cat of the shop, asleep on what somebody wanted to buy.
        ...k.piece('cat', 0.0, 0.238, 0.15, [['#d98a3d', 0.027, [soft([[-0.5, 0.0], [-0.54, 0.18], [-0.38, 0.4], [-0.08, 0.44], [0.2, 0.34], [0.46, 0.2], [0.5, 0.0]], 4), soft([[0.14, 0.04], [0.12, 0.26], [0.16, 0.42], [0.25, 0.33], [0.38, 0.33], [0.47, 0.42], [0.52, 0.26], [0.5, 0.06], [0.32, 0.0]], 4)]], ['#a85f28', 0.033, [ribbon(flow([[-0.4, 0.36], [-0.34, 0.24], [-0.38, 0.14]], 3), 0.045, 0.01), ribbon(flow([[-0.24, 0.42], [-0.18, 0.28], [-0.22, 0.16]], 3), 0.045, 0.01), ribbon(flow([[-0.07, 0.42], [-0.02, 0.3], [-0.06, 0.2]], 3), 0.045, 0.01), ribbon(flow([[0.32, 0.32], [0.32, 0.25]], 2), 0.03, 0.01)]], ['#f6e4c6', 0.0332, [soft([[0.24, 0.05], [0.24, 0.15], [0.32, 0.18], [0.4, 0.15], [0.4, 0.05]], 3), soft([[-0.5, 0.02], [-0.3, 0.08], [0.05, 0.06], [0.1, 0.0]], 3)]], ['#3a2622', 0.0375, [ribbon(flow([[0.2, 0.21], [0.24, 0.185], [0.28, 0.21]], 3), 0.016), ribbon(flow([[0.36, 0.21], [0.4, 0.185], [0.44, 0.21]], 3), 0.016), [[0.3, 0.145], [0.34, 0.145], [0.32, 0.12]]]]], { move: { how: 'rock', far: 0.012, takes: 4, about: [0, 0.238] } }),
      ]),
      stand(-0.24, [
        // Two lamps with shades of green glass over the table.
        card('#35343a', [-0.2, 0.2].map((x) => box(x, 0.86, 0.006, 0.24)), 0.0), ...[-0.2, 0.2].map((x, n) => glows('#ffe0a0', [circle(x, 0.79, 0.022, 14)], 0.0062 + n * 0.0002, [x, 0.79, 0.9, 0.45], { always: true })), card('#3f7a5f', [-0.2, 0.2].map((x) => soft([[x - 0.075, 0.795], [x - 0.055, 0.835], [x, 0.865], [x + 0.055, 0.835], [x + 0.075, 0.795], [x, 0.789]], 4)), 0.0125), card(gold, [-0.2, 0.2].flatMap((x) => [box(x, 0.858, 0.022, 0.016), ribbon(flow([[x - 0.074, 0.797], [x, 0.791], [x + 0.074, 0.797]], 4), 0.006)]), 0.019, 0, { thick: 0.004 }),
      ]),
      stand(-0.2, k.books([[-0.93, 0.02, -0.76, 0.9, 5], [0.76, 0.02, 0.93, 0.9, 5]], 0.0, shift(wood, -0.04), 0.0)),
      stand(0.43, [
        // The till on its counter, and a box with books for next to nothing.
        card(wood, [rect(0.6, 0, 0.93, 0.17)], 0.0), card(pale, [{ ring: rect(0.6, 0.0, 0.93, 0.165), holes: [rect(0.625, 0.03, 0.755, 0.14), rect(0.775, 0.03, 0.905, 0.14)] }], 0.0062), card('#b98a54', [[[0.585, 0.165], [0.945, 0.165], [0.935, 0.19], [0.595, 0.19]]], 0.0125), ...k.piece('till', 0.8, 0.186, 0.19, [['#8a6a34', 0.017, [soft([[-0.5, 0], [-0.5, 0.26], [-0.36, 0.5], [-0.34, 0.8], [0.34, 0.8], [0.36, 0.5], [0.5, 0.26], [0.5, 0]], 2)]], [gold, 0.023, [rect(-0.46, 0.03, 0.46, 0.2), rect(-0.3, 0.56, 0.3, 0.76), ribbon(flow([[0.42, 0.3], [0.62, 0.36], [0.62, 0.56]], 4), 0.045)]], ['#f3e8cd', 0.029, [rect(-0.24, 0.6, -0.09, 0.73), rect(-0.075, 0.6, 0.075, 0.73), rect(0.09, 0.6, 0.24, 0.73), ...many(10, (n) => circle(-0.28 + (n % 5) * 0.14, 0.32 + Math.floor(n / 5) * 0.12, 0.042, 9))]], ['#3a2622', 0.0335, [circle(0, 0.115, 0.03, 8), rect(-0.175, 0.625, -0.155, 0.705), ...[0, 0.165].map((x) => ({ ring: circle(x, 0.665, 0.04, 12, 0.6), holes: [circle(x, 0.665, 0.022, 10, 0.5)] }))]]]), ...heap(0.655, 0.186, 0.085, 3, 0.017, 'sold'),
        ...crate(k, -0.76, 0, 0.27, 0.12, '#a5835a', 0.012, 'bargains'), ...COLOURS.slice(0, 5).map((c, n) => card(c, many(2, (m) => { const x = -0.87 + (n + m * 5) * 0.0235; const h = 0.045 + ((n * 7 + m * 3) % 5) * 0.007; return [[x, 0.09], [x + 0.02, 0.09], [x + 0.022, 0.12 + h], [x + 0.003, 0.12 + h]] as Ring; }), 0.002 + n * 0.0002, 0, { part: 'bargains' })), card('#f3e8cd', [[[-0.69, 0.16], [-0.62, 0.165], [-0.625, 0.24], [-0.695, 0.235]], ribbon([[-0.655, 0.1], [-0.657, 0.17]], 0.007)], 0.011, 0, { part: 'bargains' }), card(sign, [star(-0.657, 0.2, 0.02)], 0.0172, 0, { part: 'bargains', thick: 0.003 }),
      ]),
    ],
    ground: k.ground('#b58a5c', 'herring', { on: [...k.sunlit(pane, 4, 2, { from: -0.2, deep: 0.4, much: 0.7 }), ...k.runner({ at: 0.22, wide: 0.5, deep: 0.32, field: sign, border: shift(sign, -0.1), accent: gold })] }),
    rows: { ...k.rows(0.68, 0.62), back: k.row(-0.22, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.58, 1]]) },
    fire: k.burning([0.1, 0.72, -0.05], mood.dark > 0.3 ? 0.95 : 0.35, '#ffd292'),
  };
});

const nightStudy = always('night', 'in a study late at night: one small lamp on the desk and all the rest dark, papers, a moon in the window; writing alone, a secret letter, a detective who cannot sleep, Faust, a confession', (k) => {
  const { d, card, glows } = k;
  const [wood, wall, leather] = pick(d, [['#4a3230', '#33404f', '#6a2f33'], ['#3f3436', '#3a4a46', '#5a3a2c'], ['#4f3630', '#46384a', '#2f4a4f']] as const);
  const [pale, gold] = [shift(wood, 0.08), '#a8823f'];
  const window = arch(-0.5, 0.42, 0.3, 0.5, 20);
  const COLOURS = ['#5a3034', '#33475a', '#6f5a3c', '#3f4f40', '#4a3a50', '#8a7f6c'];
  const [lx, ly] = [0.13, 0.372]; // the lamp
  const [hung, near] = [[curtain(-0.75, 0.13, 0.27, 0.99), curtain(-0.25, -0.13, 0.27, 0.99)], curtain(-0.93, 0.16, 0, 1.0)];
  const lamplight = (c: string, much = 0.75) => ({ top: shift(blend(c, '#ffcf86', 0.18), 0.04), glow: much });
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.44, 0.76], [-0.44, 0.76]], land: 'hills', half: 0.84, high: 1.0, from: 0.5 })),
      stand(-0.5, [
        ...k.wall({ high: 1.1, colour: wall, holes: [window], pattern: 'stripes' }), ...k.panelling(0.28, wood),
        card(pale, [{ ring: arch(-0.5, 0.385, 0.37, 0.58, 22), holes: [window] }], 0.014, 0.06), card(pale, [rect(-0.506, 0.42, -0.494, 0.918), rect(-0.65, 0.6, -0.35, 0.611), rect(-0.65, 0.755, -0.35, 0.764), box(-0.5, 0.37, 0.43, 0.022)], 0.0205, 0.05, { thick: 0.004 }),
        card(shift(leather, -0.04), hung.map((c) => c.cloth), 0.0265, 0.03), card(shift(leather, -0.1), hung.flatMap((c) => c.folds), 0.0332, 0.03, { thick: 0.003 }), card(gold, [rect(-0.79, 0.985, -0.21, 0.999), circle(-0.795, 0.992, 0.016, 12), circle(-0.205, 0.992, 0.016, 12)], 0.0337, 0.02),
        // Somebody looks down from the wall, and one never sees who.
        card(gold, [{ ring: rect(-0.09, 0.62, 0.17, 0.94), holes: [rect(-0.065, 0.645, 0.145, 0.915)] }], 0.0205, 0.04), card('#221d24', [rect(-0.07, 0.64, 0.15, 0.92)], 0.012, 0.04), card('#3f3438', [soft([[-0.055, 0.65], [-0.045, 0.7], [0.005, 0.735], [0.075, 0.735], [0.125, 0.7], [0.135, 0.65]], 4)], 0.0185, 0.04, { thick: 0.002 }), card('#6f5850', [circle(0.04, 0.79, 0.04, 22, 1.25), [[0.02, 0.76], [0.06, 0.76], [0.065, 0.725], [0.015, 0.725]]], 0.0208, 0.04, { thick: 0.002 }), card('#2a2428', [soft([[-0.005, 0.79], [-0.006, 0.84], [0.04, 0.86], [0.086, 0.84], [0.085, 0.79], [0.07, 0.82], [0.02, 0.825]], 3)], 0.0228, 0.04, { thick: 0.002 }),
      ]),
      stand(-0.42, [
        ...k.books([[0.24, 0.02, 0.58, 1.0, 6], [0.6, 0.02, 0.92, 1.0, 6]], 0.0, shift(wood, -0.03), 0.02, COLOURS),
        card('#3a3436', [turned(-0.78, 0, [[0.05, 0], [0.02, 0.03], [0.014, 0.2], [0.02, 0.27], [0.06, 0.29]], 1, 3)], 0.004), card('#4f6472', [circle(-0.78, 0.39, 0.09, 30)], 0.004), card('#7a7a58', [moved(soft([[-0.4, 0.3], [-0.1, 0.5], [0.1, 0.2], [0.0, -0.2], [-0.2, -0.5], [-0.4, -0.1]], 3), -0.78, 0.39, 0.13), moved(soft([[0.25, 0.4], [0.5, 0.3], [0.5, -0.1], [0.3, 0.05]], 3), -0.78, 0.39, 0.13)], 0.0105, 0, { thick: 0.003 }), card(gold, [ribbon(line(18, (t) => [-0.78 + 0.108 * Math.cos(-1.8 + t * Math.PI), 0.39 + 0.108 * Math.sin(-1.8 + t * Math.PI)] as [number, number]), 0.01), box(-0.78, 0.278, 0.03, 0.02)], 0.0142),
      ]),
      stand(-0.33, [
        // The chair is pushed back; the desk is an island of light.
        card(shift(leather, -0.02), [soft([[-0.12, 0.2], [-0.13, 0.5], [-0.09, 0.58], [0, 0.6], [0.09, 0.58], [0.13, 0.5], [0.12, 0.2]], 4).map(([x, y]) => [x - 0.04, y] as const)], 0.0, 0, { part: 'chair', tone: lamplight(leather, 0.3) }), card(gold, many(12, (n) => { const p = soft([[-0.11, 0.24], [-0.118, 0.49], [-0.08, 0.565], [0, 0.584], [0.08, 0.565], [0.118, 0.49], [0.11, 0.24]], 2); const q = p[Math.min(p.length - 1, n + 1)]; return circle(q[0] - 0.04, q[1], 0.0055, 7); }), 0.0065, 0, { part: 'chair', thick: 0.003 }), card(shift(leather, -0.14), [...[[-0.09, 0.36], [-0.04, 0.36], [0.01, 0.36], [-0.115, 0.405], [-0.065, 0.405], [-0.015, 0.405], [0.035, 0.405], [-0.09, 0.45], [-0.04, 0.45], [0.01, 0.45], [-0.115, 0.495], [-0.065, 0.495], [-0.015, 0.495], [0.035, 0.495], [-0.09, 0.538], [-0.04, 0.542], [0.01, 0.538]].map(([x, y]) => circle(x, y, 0.0055, 7))], 0.0067, 0, { part: 'chair', thick: 0.003 }),
        card(shift(wood, -0.03), [rect(-0.31, 0, -0.1, 0.24), rect(0.1, 0, 0.31, 0.24), rect(-0.31, 0.19, 0.31, 0.24)], 0.012), card(pale, [[-0.292, 0.02], [-0.292, 0.095], [-0.292, 0.17], [0.118, 0.02], [0.118, 0.095], [0.118, 0.17]].map(([x, y]) => rect(x, y, x + 0.174, y + 0.062)).concat([rect(-0.085, 0.2, 0.085, 0.232)]), 0.0185, 0, { thick: 0.004 }), card(gold, [...[-0.205, 0.205].flatMap((x) => [0.05, 0.125, 0.2].map((y) => ribbon(flow([[x - 0.022, y + 0.005], [x, y - 0.006], [x + 0.022, y + 0.005]], 3), 0.007))), circle(0, 0.215, 0.007, 8)], 0.0235, 0, { thick: 0.004 }),
        card(shift(wood, 0.16), [[[-0.35, 0.238], [0.35, 0.238], [0.31, 0.283], [-0.31, 0.283]]], 0.0245, 0, { tone: lamplight(shift(wood, 0.14), 0.7) }), card('#3f6a55', [[[-0.18, 0.247], [0.22, 0.247], [0.2, 0.276], [-0.165, 0.276]]], 0.031, 0, { thick: 0.003, tone: lamplight('#3f6a55') }),
        card('#fff0cf', [[[-0.09, 0.25], [0.02, 0.25], [0.025, 0.272], [-0.075, 0.272]], [[0.03, 0.251], [0.075, 0.249], [0.082, 0.27], [0.04, 0.272]], [[-0.3, 0.247], [-0.21, 0.25], [-0.21, 0.268], [-0.285, 0.267]]], 0.0345, 0, { part: 'papers', thick: 0.003, tone: lamplight('#fff0cf', 1) }), card('#6a5a50', many(3, (n) => ribbon([[-0.078 + n * 0.003, 0.255 + n * 0.006], [0.008 + n * 0.002, 0.255 + n * 0.006]], 0.0022)), 0.0378, 0, { part: 'papers', thick: 0.001 }), card('#e9dcc0', [leaf(0.012, 0.262, 0.15, 1.05, 0.13)], 0.039, 0, { part: 'quill', tone: lamplight('#e9dcc0') }), card('#23252c', [turned(0.028, 0.255, [[0.018, 0], [0.018, 0.018], [0.008, 0.026], [0.008, 0.034]])], 0.0425, 0, { part: 'quill' }),
        ...[['#8e3a3a', 0.284, 0.09], ['#3f5f73', 0.306, 0.08], ['#a07a3a', 0.325, 0.085]].map(([c, y, w], n) => card(c as string, [box(-0.24, (y as number) - 0.02, (w as number) + 0.03, 0.02)], 0.0345 + n * 0.0002, 0, { part: 'pile', tone: lamplight(c as string, 0.5) })), card('#f0e2c0', [rect(-0.2, 0.268, -0.182, 0.28), rect(-0.2, 0.29, -0.187, 0.302), rect(-0.2, 0.309, -0.185, 0.321)], 0.0412, 0, { part: 'pile', thick: 0.003 }),
        // The lamp.
        card('#c99a45', [turned(lx + 0.05, 0.262, [[0.042, 0], [0.034, 0.014], [0.01, 0.024], [0.008, 0.06], [0.013, 0.068], [0.006, 0.076], [0.006, 0.12]], 1, 3)], 0.0345, 0, { part: 'lamp', tone: lamplight('#c99a45') }), glows('#fff0b8', [rect(lx - 0.03, ly - 0.004, lx + 0.13, ly + 0.012)], 0.036, [lx + 0.05, ly - 0.02, 1.1, 0.75, '#ffca78'], { always: true, part: 'lamp' }), glows('#3f9a72', [soft([[lx - 0.045, ly + 0.004], [lx - 0.03, ly + 0.05], [lx + 0.0, ly + 0.066], [lx + 0.1, ly + 0.066], [lx + 0.13, ly + 0.05], [lx + 0.145, ly + 0.004]], 3)], 0.0415, undefined, { always: true, part: 'lamp', tone: { top: '#2f7a58', low: '#8fd9a0', high: ly + 0.08, glow: 0.9 } }), card('#c99a45', [ribbon([[lx - 0.045, ly + 0.004], [lx + 0.145, ly + 0.004]], 0.006), circle(lx + 0.05, ly + 0.072, 0.01, 10)], 0.048, 0, { part: 'lamp', tone: lamplight('#c99a45') }),
      ]),
      stand(-0.2, [
        ...k.books([[0.76, 0.02, 0.93, 0.92, 5]], 0.0, shift(wood, -0.05), 0.0, COLOURS), card(shift(leather, -0.05), [near.cloth], 0.0), card(shift(leather, -0.11), near.folds, 0.0065, 0, { thick: 0.003 }),
      ]),
      stand(0.43, [
        // What was written tonight and is not good enough; books that wait on the floor.
        card('#5a4438', [[[-0.86, 0], [-0.7, 0], [-0.68, 0.19], [-0.88, 0.19]]], 0.002), card('#7a5f4c', many(4, (n) => { const y = 0.02 + n * 0.045; const w = 0.083 + n * 0.0055; return ribbon([[-0.78 - w, y], [-0.78 + w, y]], 0.018); }), 0.0085, 0, { thick: 0.004 }), card('#c9bfa8', [[-0.83, 0.19, 0.036], [-0.755, 0.195, 0.034], [-0.79, 0.225, 0.034], [-0.6, 0.026, 0.03]].map(([x, y, s]) => soft([[-1, -0.2], [-0.7, 0.6], [-0.1, 0.95], [0.6, 0.7], [1, 0.0], [0.7, -0.75], [-0.2, -0.95]].map(([a, b]) => [x + a * s, y + b * s * 0.9] as Point), 1)), 0.0008, 0), card('#9a917e', [[-0.83, 0.2, 0.03], [-0.755, 0.205, 0.028], [-0.79, 0.232, 0.028], [-0.6, 0.026, 0.024]].flatMap(([x, y, s]) => [ribbon([[x - s * 0.7, y + s * 0.2], [x, y - s * 0.1], [x + s * 0.4, y + s * 0.6]], 0.004), ribbon([[x, y - s * 0.1], [x + s * 0.6, y - s * 0.4]], 0.004)]), 0.0073, 0, { thick: 0.002 }),
        ...[['#5a3034', 0, 0.22, 0.036], ['#33475a', 0.036, 0.19, 0.03], ['#6f5a3c', 0.066, 0.2, 0.034], ['#3f4f40', 0.1, 0.16, 0.028]].map(([c, y, w, h], n) => card(c as string, [box(0.77 + (n % 2) * 0.012, y as number, w as number, (h as number) - 0.002)], 0.002 + n * 0.0002, 0, { part: 'floor' })), card('#a89b80', [[0, 0.22, 0.036], [0.036, 0.19, 0.03], [0.066, 0.2, 0.034], [0.1, 0.16, 0.028]].map(([y, w, h], n) => rect(0.77 + (n % 2) * 0.012 - w / 2 - 0.001, y + 0.005, 0.77 + (n % 2) * 0.012 - w / 2 + 0.03, y + h - 0.007)), 0.0088, 0, { part: 'floor', thick: 0.003 }), card(gold, [{ ring: circle(0.745, 0.14, 0.014, 12), holes: [circle(0.745, 0.14, 0.009, 10)] }, { ring: circle(0.785, 0.14, 0.014, 12), holes: [circle(0.785, 0.14, 0.009, 10)] }, ribbon([[0.758, 0.143], [0.772, 0.143]], 0.004)], 0.009, 0, { part: 'floor' }),
      ]),
    ],
    ground: k.ground('#5f4a42', 'herring', { on: [...k.persian({ at: 0.14, wide: 0.56, deep: 0.28, field: shift(leather, -0.02), border: shift(wall, 0.02), accent: '#a8905f' }), k.laid('#ffcf8630', [circle(0.08, -0.12, 0.42, 40, 0.5)]), k.laid('#ffd99630', [circle(0.08, -0.16, 0.28, 36, 0.5)]), k.laid('#b9c9f026', [[[-0.66, -0.4], [-0.36, -0.4], [-0.24, 0.1], [-0.62, 0.1]]])] }),
    rows: { ...k.rows(0.68, 0.62), back: k.row(-0.22, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.58, 1]]) },
    fire: k.burning([0.17, 0.42, -0.12], 1.5, '#ffb964'),
    light: { ...k.mood.light, dark: 0.9, much: k.mood.light.much * 0.5, behind: '#0c0f1c' },
  };
});

/** A hall that is nearly dark, with or without bowls of fire by the entrance. */
const hallInDark = (when: string, flames: boolean) => room(when, (k) => {
  const { d, mood, card, glows } = k;
  const [stone, light] = pick(d, [['#4f5870', '#dfe8ff'], ['#5a5260', '#ffe9c4'], ['#4a605f', '#e6fff2']] as const);
  const dark = shift(stone, -0.16);
  const high: High = (x) => 1.16 - 0.16 * Math.abs(x) ** 1.6;
  const beam: Ring = [[-0.075, 1.15], [0.075, 1.15], [0.27, 0.0], [-0.27, 0.0]];
  const shone = (c: string, much: number, low = c, y = 1): Card['tone'] => ({ top: c, low, high: y, glow: much });
  /** A column: foot, fluted shaft, and leaves at the top. */
  const column = (x: number, w: number, tall: number, lift: number, colour: string, n: string): Card[] => [
    card(colour, [turned(x, 0, [[w * 0.86, 0], [w * 0.86, 0.022], [w * 0.7, 0.03], [w * 0.76, 0.045], [w * 0.55, 0.06], [w * 0.5, tall * 0.5], [w * 0.45, tall - 0.09], [w * 0.52, tall - 0.08], [w * 0.5, tall - 0.066], [w * 0.8, tall - 0.02], [w * 0.88, tall - 0.018], [w * 0.88, tall]])], lift, 0, { part: n, high: 1.2 }), card(shift(colour, -0.09), [-0.3, -0.1, 0.1, 0.3].map((q) => ribbon([[x + q * w, 0.075], [x + q * w * 0.88, tall - 0.1]], w * 0.07, w * 0.055)), lift + 0.0062, 0, { part: n, thick: 0.003, high: 1.2 }), card(shift(colour, 0.13), [ribbon([[x - w * 0.43, 0.07], [x - w * 0.385, tall - 0.095]], w * 0.07, w * 0.06), ...[-0.34, 0, 0.34].map((q) => leaf(x + q * w, tall - 0.075, 0.055, Math.PI / 2 - q * 0.9, 0.34)), rect(x - w * 0.86, tall - 0.012, x + w * 0.86, tall - 0.003), rect(x - w * 0.84, 0.012, x + w * 0.84, 0.02)], lift + 0.0064, 0, { part: n, thick: 0.004, high: 1.2 }),
  ];
  const tall = [0.36, 0.55].map((x, n) => arch(x, 0.3 - n * 0.0, 0.085 + n * 0.02, 0.5 + n * 0.04, 14)).flatMap((w) => [w, mirror(w)]);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.36, 0.64], [0.36, 0.64]], land: 'none', half: 0.78, high: 1.0, from: 0.4 })),
      stand(-0.52, [
        ...k.wall({ high, colour: dark, holes: tall, pattern: 'blocks', far: 0.35 }), card(shift(stone, -0.05), tall.map((w) => ({ ring: grown(w, 0.018), holes: [w] })), 0.0125, 0.25), card(shift(stone, -0.1), tall.map((w) => { const [l, , r, t] = bounds(w); return ribbon([[(l + r) / 2, 0.3], [(l + r) / 2, t]], 0.007); }).concat(tall.flatMap((w) => { const [l, , r] = bounds(w); return [0.42, 0.55, 0.68].map((y) => rect(l, y, r, y + 0.006)); })), 0.0188, 0.2, { thick: 0.003 }),
        // The apse at the end, and the disc over the high chair.
        card(shift(dark, -0.05), [arch(0, 0, 0.44, 0.86, 30)], 0.0125, 0.2), card(shift(stone, 0.0), [{ ring: arch(0, 0, 0.5, 0.9, 30), holes: [arch(0, -0.01, 0.43, 0.868, 30)] }], 0.0188, 0.2), card(shift(stone, 0.1), [{ ring: arch(0, 0, 0.472, 0.886, 30), holes: [arch(0, -0.01, 0.458, 0.88, 30)] }], 0.0252, 0.15, { thick: 0.003 }),
        card(shift(stone, -0.04), [band(high, -0.07, 0.0)], 0.0315, 0.1, { high: 2 }), card(shift(stone, 0.06), [band(high, -0.075, -0.067), ...many(25, (n) => { const x = -0.88 + n * 0.0733; return box(x, high(x) - 0.052, 0.034, 0.03); })], 0.038, 0.1, { thick: 0.003, high: 2 }),
      ]),
      stand(-0.42, [
        // The shaft of light falls through a hole one cannot see.
        { shapes: [{ ring: beam }], tone: { top: light, low: blend(dark, light, 0.2), high: 1.15, glow: 0.5 }, lift: 0.0, thick: 0.001, shine: { at: [0, 0.98], wide: 0.7, much: 0.35, colour: light } }, { shapes: [{ ring: [[-0.035, 1.15], [0.035, 1.15], [0.13, 0.0], [-0.13, 0.0]] as Ring }], tone: { top: '#ffffff', low: blend(dark, light, 0.42), high: 1.15, glow: 0.5 }, lift: 0.0035, thick: 0.001 },
        // By the fires a high chair on its steps; where no fire burns, only the empty floor in the light.
        ...(flames ? [
          card(shift(stone, 0.02), [rect(-0.3, 0, 0.3, 0.045), rect(-0.24, 0.045, 0.24, 0.09), rect(-0.18, 0.09, 0.18, 0.135)], 0.007, 0, { tone: shone(shift(stone, 0.06), 0.3) }), card(blend(stone, light, 0.5), [rect(-0.3, 0.036, 0.3, 0.047), rect(-0.24, 0.081, 0.24, 0.092), rect(-0.18, 0.126, 0.18, 0.137)], 0.0135, 0, { thick: 0.004, tone: shone(blend(stone, light, 0.5), 0.45) }), card('#8e2f3c', [rect(-0.06, 0, 0.06, 0.135)], 0.0145, 0, { thick: 0.002, tone: shone('#a8323a', 0.35) }),
          // The high chair: nobody sits in it.
          card(blend(stone, '#2a2430', 0.4), [[[-0.095, 0.135], [-0.095, 0.5], [-0.055, 0.58], [0, 0.68], [0.055, 0.58], [0.095, 0.5], [0.095, 0.135]]], 0.02, 0, { part: 'throne', tone: shone('#4a3f52', 0.3) }), card('#8e2f3c', [[[-0.066, 0.24], [-0.066, 0.49], [-0.036, 0.55], [0, 0.61], [0.036, 0.55], [0.066, 0.49], [0.066, 0.24]]], 0.0265, 0, { part: 'throne', tone: shone('#a8323a', 0.35) }), card('#d3a13a', [ribbon([[-0.095, 0.5], [-0.055, 0.58], [0, 0.68], [0.055, 0.58], [0.095, 0.5]], 0.01), circle(0, 0.69, 0.018, 14), circle(-0.095, 0.51, 0.013, 12), circle(0.095, 0.51, 0.013, 12), star(0, 0.5, 0.03)], 0.0325, 0, { part: 'throne', tone: shone('#e6b94c', 0.45) }), card(blend(stone, '#2a2430', 0.2), [rect(-0.125, 0.3, -0.088, 0.325), rect(0.088, 0.3, 0.125, 0.325), rect(-0.118, 0.135, -0.098, 0.31), rect(0.098, 0.135, 0.118, 0.31), rect(-0.11, 0.135, 0.11, 0.225)], 0.033, 0, { part: 'throne', tone: shone('#6a5c70', 0.3) }), card('#b5434a', [soft([[-0.088, 0.222], [-0.09, 0.25], [0, 0.262], [0.09, 0.25], [0.088, 0.222]], 3)], 0.0395, 0, { part: 'throne', tone: shone('#b5434a', 0.4) }),
        ] : []),
      ]),
      stand(-0.37, [...column(-0.41, 0.115, 0.92, 0.0, shift(stone, -0.03), 'c0'), ...column(0.41, 0.115, 0.92, 0.0, shift(stone, -0.03), 'c1')]),
      stand(-0.28, [...column(-0.62, 0.15, 1.0, 0.0, stone, 'c2'), ...column(0.62, 0.15, 1.0, 0.0, stone, 'c3')]),
      stand(-0.17, [
        ...column(-0.85, 0.19, 1.08, 0.0, shift(stone, 0.02), 'c4').map((c) => ({ ...c, shapes: c.shapes.map((s) => ({ ...s, ring: within(s.ring, [-HALF, 0, HALF, 1.2]) })).filter((s) => s.ring.length > 2) })), ...column(0.85, 0.19, 1.08, 0.0, shift(stone, 0.02), 'c5').map((c) => ({ ...c, shapes: c.shapes.map((s) => ({ ...s, ring: within(s.ring, [-HALF, 0, HALF, 1.2]) })).filter((s) => s.ring.length > 2) })),
      ]),
      stand(0.43, [
        // Two bowls of fire by the entrance, burning low.
        ...(flames ? [-0.8, 0.8] : []).flatMap((x, n): Card[] => [card(shift(stone, -0.08), [turned(x, 0, [[0.06, 0], [0.05, 0.015], [0.015, 0.035], [0.012, 0.1], [0.022, 0.115], [0.075, 0.14], [0.085, 0.165]], 1, 3)], 0.008 + n * 0.0003, 0, { part: `bowl${n}` }), card(shift(stone, 0.12), [ribbon([[x - 0.082, 0.162], [x + 0.082, 0.162]], 0.008)], 0.0148 + n * 0.0003, 0, { part: `bowl${n}`, thick: 0.004 }), glows('#c9481f', [flame(x, 0.155, 0.1), flame(x - 0.035, 0.155, 0.06, -0.1), flame(x + 0.035, 0.155, 0.065, 0.1)], n * 0.0003, [x, 0.2, 0.7, 0.4, '#ff8a3a'], { always: true, part: `bowl${n}`, move: { how: 'rock', far: 0.06, takes: 1.2, about: [x, 0.155] } }), glows('#ffb84a', [flame(x, 0.155, 0.055, 0.05), flame(x - 0.03, 0.155, 0.03)], 0.0042 + n * 0.0003, undefined, { always: true, part: `bowl${n}`, thick: 0.003, move: { how: 'rock', far: 0.08, takes: 0.9, about: [x, 0.155] } })]),
      ]),
    ],
    ground: k.ground(shift(stone, 0.03), 'chequer', { accent: shift(stone, -0.13), on: [...(flames ? [k.laid('#8e2f3cd0', [[[-0.075, -0.6], [0.075, -0.6], [0.13, 0.7], [-0.13, 0.7]]]), k.laid('#d3a13a90', [ribbon([[-0.066, -0.6], [-0.118, 0.7]], 0.008), ribbon([[0.066, -0.6], [0.118, 0.7]], 0.008)])] : [k.laid(`${light}5c`, [circle(0, 0.02, 0.2, 36, 0.62)])]), k.laid(`${light}2c`, [circle(0, 0.02, 0.4, 44, 0.62)]), k.laid(`${light}38`, [circle(0, 0.02, 0.27, 40, 0.62)])] }),
    rows: { ...k.rows(0.68, 0.7), back: k.row(-0.22, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.6, 1]]) },
    falls: 'dust',
    fire: k.burning([0, 0.75, 0.12], 1.5, light),
    light: { dark: 0.9, much: mood.light.much * 0.5, behind: '#0d1018' },
  };
});
const darkHall = hallInDark('in a great empty hall, nearly dark: columns, a floor of marble, one shaft of light from above, a high chair at the end; a tribunal, a temple of power, loneliness, a dream, a sleeping palace, an interrogation', true);
const unlitHall = hallInDark('in a great empty hall without any fire or lamp: columns, a floor of marble, one cold shaft of light from above on an empty floor; a secret temple, a place where electric light went out, a dream; with bowls of fire and a high chair take "dark hall"', false);

/** A long flight of space: where something is that stands this deep in it (0 near, 1 far), this high, on this side. */
const deep = (eye: number, wide = 0.93, quick = 3.2) => ({
  /** On a side wall. */
  side: (t: number, h: number, s: number): Point => { const q = 1 / (1 + quick * t); return [s * wide * q, eye + (h - eye) * q]; },
  /** On the floor: from -1 to 1 across it. */
  floor: (t: number, u: number, h = 0): Point => { const q = 1 / (1 + quick * t); return [u * wide * q, eye + (h - eye) * q]; },
});

const corridor = room('in a long corridor with doors on both sides, one lamp, a window at its end: a hospital, a ministry, a hotel, a school, a block of flats; waiting, being led away, who is behind which door', (k) => {
  const { d, mood, card } = k;
  const [upper, lower, wood, run] = pick(d, [['#d9cba6', '#64806f', '#7a5236', '#8c3a34'], ['#cfc9b4', '#5f7a8c', '#6b4a36', '#7f4038'], ['#dcc39c', '#8a5a4a', '#5f4030', '#4f6650']] as const);
  const HIGH = 1.1;
  const { side, floor } = deep(0.4);
  const [pale, brass] = [shift(wood, 0.07), '#cf9f45'];
  const quad = (s: number, a: number, b: number, low: number, top: number): Ring => [side(a, low, s), side(b, low, s), side(b, top, s), side(a, top, s)];
  /** Both walls and what belongs to them, from here to there. */
  const walls = (a: number, b: number, lift: number, far: number): Card[] => [
    card(upper, [quad(-1, a, b, 0, HIGH), quad(1, a, b, 0, HIGH)], lift, far), card(lower, [quad(-1, a, b, 0, 0.42), quad(1, a, b, 0, 0.42)], lift + 0.006, far, { thick: 0.004 }), card(shift(lower, 0.17), [quad(-1, a, b, 0.42, 0.436), quad(1, a, b, 0.42, 0.436)], lift + 0.009, far, { thick: 0.004 }), card(shift(wood, -0.05), [quad(-1, a, b, 0, 0.05), quad(1, a, b, 0, 0.05), quad(-1, a, b, HIGH - 0.05, HIGH), quad(1, a, b, HIGH - 0.05, HIGH)], lift + 0.0105, far, { thick: 0.004 }),
  ];
  const doors = (all: [s: number, a: number, b: number][], lift: number, far: number): Card[] => {
    const at = (a: number, b: number, q: number) => { const [p, r] = [1 / (1 + 3.2 * a), 1 / (1 + 3.2 * b)]; const w = p + (r - p) * q; return (1 / w - 1) / 3.2; }; // even steps as one sees them
    const part = ([s, a, b]: [number, number, number], l: number, r: number, low: number, top: number): Ring => quad(s, at(a, b, l), at(a, b, r), low, top);
    return [
      card(shift(wood, -0.04), all.map((q) => part(q, -0.16, 1.16, 0, 0.79)), lift, far, { thick: 0.005 }), card(pale, all.map((q) => part(q, 0, 1, 0, 0.73)), lift + 0.0055, far, { thick: 0.004 }), card(shift(wood, -0.02), all.flatMap((q) => [part(q, 0.14, 0.46, 0.08, 0.33), part(q, 0.56, 0.88, 0.08, 0.33), part(q, 0.14, 0.46, 0.4, 0.66), part(q, 0.56, 0.88, 0.4, 0.66)]), lift + 0.009, far, { thick: 0.003 }),
      card(brass, all.flatMap((q) => { const [l, , r] = bounds(part(q, 0.84, 0.96, 0.35, 0.38)); const y = bounds(part(q, 0.84, 0.96, 0.35, 0.38))[1]; return [circle((l + r) / 2, y + 0.008, Math.max(0.0045, (r - l) * 0.55), 10), part(q, 0.36, 0.66, 0.685, 0.715)]; }), lift + 0.0125, far, { thick: 0.004 }),
    ];
  };
  const tiles = (a: number, b: number): Ring[] => { const all: Ring[] = []; for (let n = Math.round(a / 0.05); n < Math.round(b / 0.05); n++) for (let c = 0; c < 14; c++) if ((n + c) % 2) all.push([floor(n * 0.05, -1 + c / 7), floor((n + 1) * 0.05, -1 + c / 7), floor((n + 1) * 0.05, -1 + (c + 1) / 7), floor(n * 0.05, -1 + (c + 1) / 7)]); return all; };
  const ground = (a: number, b: number, lift: number, far: number): Card[] => [
    card('#ab997d', [[floor(a, -1), floor(b, -1), floor(b, 1), floor(a, 1)]], lift, far), card('#d8c8a6', tiles(a, b), lift + 0.0015, far, { thick: 0.008 }), card(shift(run, 0.06), [[floor(a, -0.3), floor(b, -0.3), floor(b, 0.3), floor(a, 0.3)]], lift + 0.006, far, { thick: 0.005 }), card('#e0c07a', [-1, 1].map((s): Ring => [floor(a, s * 0.24), floor(b, s * 0.24), floor(b, s * 0.265), floor(a, s * 0.265)]), lift + 0.0095, far, { thick: 0.003 }),
  ];
  const ceiling = (a: number, b: number, lift: number, far: number): Card[] => [card(shift(upper, 0.05), [[floor(a, -1, HIGH), floor(b, -1, HIGH), floor(b, 1, HIGH), floor(a, 1, HIGH)]], lift, far), card(shift(upper, -0.05), many(3, (_, t): Ring => { const q = a + (b - a) * (0.2 + 0.6 * t); return [floor(q, -1, HIGH), floor(q + 0.022, -1, HIGH), floor(q + 0.022, 1, HIGH), floor(q, 1, HIGH)]; }), lift + 0.0065, far, { thick: 0.004 })];
  const [f1, f2, f3, f4] = [0.1, 0.38, 0.74, 1.24];
  const [el, eb] = side(f4, 0, -1);
  const [er, et] = side(f4, HIGH, 1);
  const end = [(el + er) / 2, eb, er - el, et - eb] as const;
  const pane = box(0, end[1] + end[3] * 0.3, end[2] * 0.42, end[3] * 0.52);
  /** A globe of milky glass from the ceiling. */
  const globe = (t: number, lift: number, wide: number, much: number): Card[] => {
    const [x, y] = floor(t, 0, 0.86);
    const s = 1 / (1 + 3.2 * t);
    return [card('#3a3532', [box(x, y + 0.06 * s, 0.01 * s, (HIGH - 0.92) * s), turned(x, y + 0.055 * s, [[0.03 * s, 0], [0.034 * s, 0.012 * s], [0.01 * s, 0.03 * s]])], lift, 0, { part: `lamp${t}` }), k.glows('#ffe0a0', [circle(x, y, 0.068 * s, 24)], lift + 0.007, [x, y, wide, much], { always: true, part: `lamp${t}` })];
  };
  const near = (s: number) => { const at = (t: number, h: number) => side(t, h, s); return at; };
  return {
    layers: [
      stand(-0.6, [
        ...walls(0.42, f4, 0.004, 0.26), ...ground(0.36, f4, 0.006, 0.22), ...ceiling(0.6, f4, 0.003, 0.26), ...doors([[-1, 0.82, 1.02], [1, 0.82, 1.02]], 0.017, 0.22),
        // At the end a window: what time it is one sees there.
        card(shift(upper, -0.02), [box(end[0], end[1], end[2], end[3])], 0.012, 0.24), { shapes: [{ ring: pane }], tone: { top: mood.top, low: mood.low, high: 0.52, glow: mood.time === 'night' ? 0.5 : 1.1 }, lift: 0.018, thick: 0.004, shine: { at: [0, end[1] + end[3] * 0.55], wide: 0.5, much: 0.35, colour: mood.low } }, card('#efe4c8', [frame(pane, 2, 3, 0.006, 0.01)], 0.0235, 0.12), card(lower, [box(0, end[1], end[2], end[3] * 0.2)], 0.018, 0.22),
      ]),
      stand(-0.47, [...walls(0.2, f3, 0.004, 0.14), ...ground(0.12, f3, 0.0, 0.12), ...ceiling(0.3, f3, 0.002, 0.14), ...doors([[-1, 0.46, 0.62], [1, 0.46, 0.62]], 0.017, 0.12), ...globe(0.56, 0.02, 0.35, 0.3)]),
      stand(-0.35, [
        ...walls(0.0, f2, 0.004, 0.05), ...ground(0.0, f2, 0.0, 0.04), ...ceiling(0.0, f2, 0.002, 0.06), ...doors([[-1, 0.165, 0.285], [1, 0.165, 0.285]], 0.017, 0.04),
        card('#3a3532', [-1, 1].flatMap((s): Ring[] => { const q = near(s); const at = q(0.33, 0.62); return [box(at[0] - s * 0.012, at[1], 0.012, 0.05)]; }), 0.02), k.glows('#ffd68c', [-1, 1].map((s) => { const at = near(s)(0.33, 0.62); return turned(at[0] - s * 0.016, at[1] + 0.045, [[0.022, 0], [0.012, 0.03]]); }), 0.027, undefined, { always: false }),
      ]),
      stand(-0.21, [
        ...walls(-0.004, f1, 0.002, 0),
        // The nearest two: one is shut, behind the other somebody is awake.
        ...doors([[-1, 0.012, 0.076]], 0.016, 0), card(shift(wood, -0.04), [quad(1, 0.003, 0.085, 0, 0.79)], 0.016), k.glows('#ffd98f', [quad(1, 0.012, 0.076, 0.002, 0.735)], 0.0215, [0.8, 0.4, 0.8, 0.45], { always: true, tone: { top: '#ffd98f', low: '#f0b060', high: 0.6, glow: 0.8 } }),
        card(pale, [[side(0.012, 0, 1), side(0.044, -0.012, 0.93), side(0.044, 0.758, 0.93), side(0.012, 0.735, 1)]].map((r) => r.map(([x, y]) => [Math.min(HALF, x), Math.max(0, y)] as const)), 0.028), card(brass, [circle(side(0.044, 0.36, 0.94)[0] + 0.012, 0.37, 0.011, 10)], 0.0345),
      ]),
      stand(-0.19, globe(0.03, 0.01, 1.2, 0.6)),
      stand(0.43, [
        // A chair for whoever has to wait, with yesterday's paper.
        ...k.piece('chair', -0.75, 0, 1, [
          [shift(wood, -0.06), 0.0, [rect(-0.082, 0, -0.064, 0.2), rect(0.064, 0, 0.082, 0.2)]], [pale, 0.007, [{ ring: soft([[-0.098, 0.17], [-0.104, 0.34], [-0.092, 0.425], [0, 0.445], [0.092, 0.425], [0.104, 0.34], [0.098, 0.17]], 4), holes: [soft([[-0.073, 0.24], [-0.078, 0.34], [-0.068, 0.395], [0, 0.41], [0.068, 0.395], [0.078, 0.34], [0.073, 0.24]], 4)] }, ...[-0.034, 0, 0.034].map((x) => ribbon(flow([[x, 0.22], [x * 1.2, 0.32], [x * 0.9, 0.42]], 3), 0.0135))]],
          [pale, 0.014, [ribbon([[-0.1, 0.18], [-0.108, 0]], 0.022, 0.016), ribbon([[0.1, 0.18], [0.108, 0]], 0.022, 0.016), box(0, 0.075, 0.2, 0.012)]], [shift(wood, 0.13), 0.02, [soft([[-0.118, 0.176], [-0.105, 0.206], [0, 0.212], [0.105, 0.206], [0.118, 0.176], [0, 0.17]], 3)]], ['#efe6d0', 0.026, [[[-0.07, 0.205], [0.05, 0.2], [0.082, 0.228], [-0.03, 0.234]]]], ['#8d8272', 0.03, [[[-0.045, 0.213], [0.02, 0.21], [0.026, 0.215], [-0.038, 0.218]], [[-0.03, 0.224], [0.05, 0.22], [0.055, 0.224], [-0.024, 0.228]]]],
        ]),
        // Buckets for the fire that never comes.
        ...[0.68, 0.84].flatMap((x, n) => k.piece(`bucket${n}`, x, 0, 1, [['#5a5a5e', 0.002 + n * 0.0006, [ribbon(flow([[-0.062, 0.12], [-0.05, 0.176], [0, 0.194], [0.05, 0.176], [0.062, 0.12]], 4), 0.007)]], ['#a8322d', 0.008 + n * 0.0006, [turned(0, 0, [[0.05, 0], [0.068, 0.13]])]], ['#c65a45', 0.014 + n * 0.0006, [ribbon([[-0.036, 0.01], [-0.05, 0.118]], 0.013), turned(0, 0.122, [[0.071, 0], [0.071, 0.011]])]], ['#e3cfa6', 0.0045 + n * 0.0006, [soft([[-0.062, 0.128], [-0.03, 0.15], [0.01, 0.144], [0.04, 0.153], [0.062, 0.128]], 3)]]])),
      ]),
    ],
    ground: k.ground('#b3a184', 'chequer', { accent: '#a0896c', on: [...k.runner({ at: 0.05, wide: 0.29, deep: 0.8, field: run, border: shift(run, -0.09), accent: '#e0c07a' }), k.laid('#ffd98f3a', [[[0.7, -0.24], [0.93, -0.2], [0.93, 0.22], [0.5, 0.12]]])] }),
    rows: { ...k.rows(0.68, 0.7), back: k.row(-0.3, 0.08, 0.24, [[-1, -0.6], [0.6, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.68], [0.68, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [0.58, 1]]) },
    fire: k.burning([0, 0.7, -0.02], 1, '#ffd08a'),
    light: { dark: Math.max(0.45, mood.dark), much: mood.light.much * 0.72 },
  };
});

const bathroom = room('in a bathroom: a bath on claw feet full of foam, soap bubbles, tiles, a mirror over the basin; washing, a secret read behind a locked door, a body in the bath', (k) => {
  const { d, mood, card } = k;
  const [tile, trim, paper, cloth] = pick(d, [['#dfe8e2', '#3f7a7a', '#7fa39a', '#c4573a'], ['#efe6d2', '#4f7447', '#c9a27a', '#3d6f8e'], ['#e3e4e6', '#3d5f7e', '#c78f86', '#cf9f45']] as const);
  const brass = '#cf9f45';
  const window = arch(0.12, 0.62, 0.26, 0.36, 16);
  const TILED = 0.52;
  const [bx, bw] = [0.26, 0.78]; // the bath
  const X = (t: number) => bx + (t - 0.5) * bw;
  const BUBBLES = [[0.2, 0.47, 0.02], [0.28, 0.55, 0.013], [0.36, 0.5, 0.026], [0.44, 0.62, 0.017], [0.5, 0.53, 0.012], [0.57, 0.59, 0.023], [0.66, 0.5, 0.015], [0.4, 0.71, 0.011], [0.62, 0.69, 0.013]] as const;
  const foam = (y: number, from: number, to: number, r: number, count: number): Ring[] => many(count, (_, t) => circle(from + (to - from) * t, y + between(d, -0.3, 0.5) * r, r * between(d, 0.75, 1.25), 14));
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.08, 0.88], [0.17, 0.88]], half: 0.42, from: 0.62, high: 1.0 })),
      stand(-0.5, [
        ...k.wall({ high: 1.08, colour: paper, holes: [window], pattern: 'sprig', from: TILED + 0.05, edge: '#efe6d2' }),
        // Tiles as high as it splashes, with a band of another colour.
        card(shift(tile, -0.12), [rect(-HALF, 0, HALF, TILED)], 0.008, 0.08), card(tile, many(21 * 6, (n) => { const [c, r] = [n % 21, Math.floor(n / 21)]; return rect(-HALF + 0.004 + c * 0.0886, 0.075 + r * 0.063, -HALF + 0.0836 + c * 0.0886, 0.133 + r * 0.063); }), 0.0145, 0.08, { thick: 0.0045 }), card(trim, [rect(-HALF, 0, HALF, 0.068), rect(-HALF, 0.46, HALF, 0.468), rect(-HALF, TILED, HALF, TILED + 0.024)], 0.016, 0.06), card(trim, many(21, (n) => { const x = -HALF + 0.044 + n * 0.0886; return [[x - 0.026, 0.494], [x, 0.474], [x + 0.026, 0.494], [x, 0.514]] as Ring; }), 0.0145, 0.06, { thick: 0.0045 }), card(brass, many(20, (n) => circle(-HALF + 0.0886 + n * 0.0886, 0.494, 0.008, 8)), 0.0145, 0.06, { thick: 0.0045 }),
        // A window that nobody can look through, for the lower half.
        { ...card('#dfeae4', [within(window, [-1, 0.6, 1, 0.775])], 0.001, 0.05), tone: { top: blend('#e3ede6', mood.low, 0.35), glow: mood.time === 'night' ? 0.3 : 0.7 } }, card('#f6efdf', [frame(window, 2, 2, 0.012, 0.026), box(0.12, 0.585, 0.37, 0.024)], 0.02, 0.04), ...k.plant(0.03, 0.609, 0.11, 0.03, '#c4573a', 'broad'), card('#5f8fae', [turned(0.2, 0.609, [[0.02, 0], [0.024, 0.03], [0.01, 0.055], [0.014, 0.068]], 1, 3)], 0.034), card('#c9707a', [turned(0.243, 0.609, [[0.013, 0], [0.013, 0.034], [0.006, 0.042], [0.006, 0.054]])], 0.034),
        // The glass over the basin, a lamp on either side, and a shelf with bottles.
        card('#c3dadb', [circle(-0.47, 0.74, 0.115, 32, 1.3)], 0.022, 0.03, { part: 'mirror' }), card('#eaf4f0', [ribbon([[-0.53, 0.7], [-0.44, 0.84]], 0.016), ribbon([[-0.495, 0.66], [-0.4, 0.8]], 0.028)], 0.0285, 0.03, { part: 'mirror', thick: 0.003 }), card(brass, [{ ring: circle(-0.47, 0.74, 0.133, 32, 1.27), holes: [circle(-0.47, 0.74, 0.113, 32, 1.3)] }, soft([[-0.52, 0.905], [-0.5, 0.935], [-0.47, 0.955], [-0.44, 0.935], [-0.42, 0.905], [-0.47, 0.915]], 3)], 0.03, 0.02, { part: 'mirror' }), ...k.sconces([[-0.655, 0.76], [-0.285, 0.76]], 0.03, 0.09, '#ffe3b0'),
        card('#f6efdf', [box(-0.47, 0.545, 0.3, 0.014)], 0.05, 0.02), card('#4f7447', [turned(-0.57, 0.559, [[0.014, 0], [0.014, 0.03], [0.006, 0.038], [0.006, 0.05]])], 0.044), card('#8a3a4a', [turned(-0.53, 0.559, [[0.018, 0], [0.02, 0.018], [0.007, 0.028], [0.01, 0.04]], 1, 2)], 0.044), card('#e3cfa6', [rect(-0.41, 0.559, -0.375, 0.597)], 0.044), card('#a8322d', [ribbon([[-0.4, 0.59], [-0.412, 0.64]], 0.007), ribbon([[-0.388, 0.59], [-0.37, 0.636]], 0.007)], 0.04),
      ]),
      stand(-0.4, [
        // The basin on its foot.
        card(shift(tile, -0.05), [turned(-0.47, 0, [[0.075, 0], [0.07, 0.02], [0.036, 0.05], [0.034, 0.2], [0.06, 0.27]], 1, 3)], 0.004, 0, { part: 'basin' }), card(shift(tile, 0.05), [soft([[-0.62, 0.345], [-0.6, 0.3], [-0.53, 0.262], [-0.41, 0.262], [-0.34, 0.3], [-0.32, 0.345]], 4), rect(-0.635, 0.335, -0.305, 0.362)], 0.012, 0, { part: 'basin' }), card(shift(tile, -0.08), [ribbon(flow([[-0.585, 0.315], [-0.52, 0.283], [-0.42, 0.283], [-0.355, 0.315]], 4), 0.006)], 0.0185, 0, { part: 'basin', thick: 0.003 }), card(brass, [-0.55, -0.39].flatMap((x) => [box(x, 0.36, 0.014, 0.03), box(x, 0.388, 0.044, 0.009)]).concat([ribbon(flow([[-0.47, 0.36], [-0.47, 0.41], [-0.455, 0.425], [-0.44, 0.405]], 4), 0.014)]), 0.01, 0, { part: 'basin' }),
        // A chair with everything that was taken off.
        card('#f6efdf', [ribbon([[0.665, 0.2], [0.655, 0]], 0.016), ribbon([[0.8, 0.2], [0.81, 0]], 0.016), rect(0.655, 0.19, 0.81, 0.212), ribbon([[0.668, 0.2], [0.66, 0.47]], 0.016), ribbon([[0.8, 0.2], [0.806, 0.47]], 0.016), rect(0.655, 0.44, 0.811, 0.47)], 0.006, 0, { part: 'chair' }), card(cloth, [soft([[0.65, 0.48], [0.735, 0.49], [0.75, 0.46], [0.745, 0.3], [0.755, 0.16], [0.7, 0.15], [0.655, 0.17], [0.65, 0.3]], 4)], 0.014, 0, { part: 'chair' }), card(shift(cloth, -0.09), [ribbon(flow([[0.68, 0.47], [0.675, 0.32], [0.685, 0.17]], 4), 0.006, 0.003), ribbon(flow([[0.72, 0.47], [0.725, 0.34], [0.715, 0.17]], 4), 0.006, 0.003)], 0.0205, 0, { part: 'chair', thick: 0.003 }),
      ]),
      stand(-0.31, [
        // The bath: long enough to lie in, on the feet of a lion.
        card(brass, [ribbon(flow([[X(0.9), 0.3], [X(0.9), 0.44], [X(0.885), 0.485], [X(0.85), 0.485], [X(0.835), 0.45]], 4), 0.017), box(X(0.94), 0.36, 0.05, 0.01), box(X(0.94), 0.33, 0.012, 0.035), box(X(0.82), 0.36, 0.05, 0.01), box(X(0.82), 0.33, 0.012, 0.035)], 0.0, 0, { part: 'taps' }),
        card(shift(tile, -0.13), [[...line(20, (t) => [X(0.02 + 0.96 * t), 0.315 + 0.03 * Math.sin(Math.PI * t)] as [number, number]), [X(0.98), 0.27], [X(0.02), 0.27]]], 0.004, 0, { part: 'bath' }), card('#f9f4ea', [...foam(0.34, X(0.1), X(0.78), 0.035, 11), ...foam(0.372, X(0.2), X(0.6), 0.03, 6), ...foam(0.4, X(0.27), X(0.45), 0.022, 3)], 0.0085, 0, { part: 'foam', move: { how: 'bob', far: 0.004, takes: 5 } }), card('#d5e6e6', [...foam(0.333, X(0.14), X(0.74), 0.02, 9)], 0.0145, 0, { part: 'foam', thick: 0.004, move: { how: 'bob', far: 0.004, takes: 5 } }), card('#ffffff', many(9, () => circle(between(d, X(0.15), X(0.7)), between(d, 0.345, 0.38), 0.0065, 8)), 0.0195, 0, { part: 'foam', thick: 0.002, move: { how: 'bob', far: 0.004, takes: 5 } }),
        card(brass, [X(0.15), X(0.85)].map((x, n) => { const s = n ? 1 : -1; return soft([[x - s * 0.05, 0.085], [x + s * 0.03, 0.085], [x + s * 0.052, 0.045], [x + s * 0.062, 0.012], [x + s * 0.05, 0.002], [x + s * 0.0, 0.002], [x + s * 0.012, 0.035], [x - s * 0.01, 0.055]], 4); }), 0.018, 0, { part: 'bath' }),
        card(shift(tile, 0.03), [soft([[X(0.0), 0.3], [X(0.03), 0.2], [X(0.09), 0.1], [X(0.2), 0.06], [X(0.5), 0.052], [X(0.8), 0.06], [X(0.91), 0.1], [X(0.97), 0.2], [X(1.0), 0.3], [X(0.5), 0.3]], 5)], 0.024, 0, { part: 'bath' }), card(trim, [soft([[X(0.055), 0.17], [X(0.1), 0.098], [X(0.2), 0.06], [X(0.5), 0.052], [X(0.8), 0.06], [X(0.9), 0.098], [X(0.945), 0.17], [X(0.5), 0.15]], 5)], 0.0305, 0, { part: 'bath', thick: 0.004 }), card('#ffffff', [ribbon(flow([[X(0.05), 0.27], [X(0.08), 0.205], [X(0.1), 0.18]], 3), 0.013, 0.004), rect(X(0.14), 0.258, X(0.36), 0.268)], 0.0308, 0, { part: 'bath', thick: 0.003 }), card(shift(tile, 0.06), [soft([[X(-0.03), 0.29], [X(-0.03), 0.318], [X(0.5), 0.322], [X(1.03), 0.318], [X(1.03), 0.29], [X(0.5), 0.286]], 4)], 0.034, 0, { part: 'bath' }),
        // A towel over the edge, a brush and a sponge on the board across.
        card(cloth, [[[X(0.62), 0.325], [X(0.8), 0.328], [X(0.805), 0.12], ...line(12, (t) => [X(0.805 - 0.19 * t), 0.118 - 0.006 * Math.abs(Math.sin(t * Math.PI * 3))] as [number, number])]], 0.041, 0, { part: 'towel' }), card('#f3e8cd', [[[X(0.617), 0.15], [X(0.804), 0.15], [X(0.804), 0.164], [X(0.617), 0.164]], [[X(0.617), 0.174], [X(0.804), 0.174], [X(0.804), 0.18], [X(0.617), 0.18]]], 0.0475, 0, { part: 'towel', thick: 0.003 }), card(shift(cloth, -0.08), [ribbon(flow([[X(0.68), 0.32], [X(0.675), 0.24], [X(0.68), 0.19]], 3), 0.006, 0.002), ribbon(flow([[X(0.75), 0.32], [X(0.755), 0.25], [X(0.75), 0.19]], 3), 0.006, 0.002)], 0.0475, 0, { part: 'towel', thick: 0.003 }),
        // Steam.
        // Soap bubbles that got away.
        card(blend(paper, '#d5ecf2', 0.75), BUBBLES.map(([t, y, q]) => circle(X(t), y, q, 18)), 0.05, 0.06, { thick: 0.002, part: 'bubbles', move: { how: 'bob', far: 0.02, takes: 6 } }), card('#ffffff', BUBBLES.map(([t, y, q]) => ribbon(line(8, (u) => [X(t) + q * 0.68 * Math.cos(1.7 + u * 1.3), y + q * 0.68 * Math.sin(1.7 + u * 1.3)] as [number, number]), q * 0.22)), 0.0535, 0.06, { thick: 0.0015, part: 'bubbles', move: { how: 'bob', far: 0.02, takes: 6 } }), card(shift(blend(paper, '#7fb6c6', 0.7), 0), BUBBLES.map(([t, y, q]) => ({ ring: circle(X(t), y, q, 18), holes: [circle(X(t), y, q * 0.86, 18)] })), 0.0537, 0.06, { thick: 0.0015, part: 'bubbles', move: { how: 'bob', far: 0.02, takes: 6 } }),
      ]),
      stand(-0.2, [
        // A cupboard with clean towels, and a curtain on rings.
        card('#e9dcc0', [rect(-0.93, 0, -0.71, 0.82)], 0.002), card(shift('#e9dcc0', -0.2), [rect(-0.905, 0.3, -0.735, 0.79)], 0.0085, 0, { thick: 0.003 }), ...[['#c4573a', 0.31], ['#f6efdf', 0.36], ['#5f8fae', 0.41], ['#f6efdf', 0.485], ['#dfae3d', 0.535], ['#73995b', 0.65], ['#f6efdf', 0.7]].map(([c, y], n) => card(c as string, [soft([[-0.895, (y as number) + 0.002], [-0.9, (y as number) + 0.024], [-0.89, (y as number) + 0.044], [-0.75, (y as number) + 0.044], [-0.742, (y as number) + 0.024], [-0.748, (y as number) + 0.002]], 2)], 0.0125 + n * 0.0002, 0, { part: 'towels' })), card('#f6efdf', [{ ring: rect(-0.93, 0, -0.71, 0.82), holes: [0.3, 0.475, 0.64].map((y, n) => rect(-0.905, y + 0.01, -0.735, [0.465, 0.63, 0.79][n])) }, rect(-0.93, 0.815, -0.695, 0.84)], 0.019), card(shift('#e9dcc0', -0.08), [{ ring: rect(-0.9, 0.03, -0.74, 0.27), holes: [rect(-0.888, 0.042, -0.752, 0.258)] }], 0.0255, 0, { thick: 0.004 }), card(brass, [circle(-0.76, 0.16, 0.01, 10)], 0.026),
        card(brass, [rect(0.64, 0.885, 0.93, 0.898), circle(0.64, 0.892, 0.014, 10), ...many(6, (n) => ({ ring: circle(0.69 + n * 0.045, 0.88, 0.013, 10), holes: [circle(0.69 + n * 0.045, 0.88, 0.008, 10)] }))], 0.026), ...[0].flatMap(() => { const c = [[0.68, 0.868], [0.93, 0.868], [0.93, 0.06], ...line(24, (t) => [0.93 - 0.24 * t - 0.012 * Math.sin(t * 3), 0.06 - 0.014 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number]), ...flow([[0.69, 0.06], [0.715, 0.3], [0.7, 0.6], [0.68, 0.868]], 5)] as Ring; const sway = { how: 'drift', far: 0.004, takes: 6 } as const; return [card('#f3ead6', [c], 0.008, 0, { part: 'curtain', move: sway }), card(cloth, [0.75, 0.812, 0.874].map((x) => ribbon(flow([[x - 0.006, 0.866], [x + 0.008, 0.6], [x + 0.014, 0.3], [x - 0.002, 0.052]], 5), 0.021)), 0.0145, 0, { part: 'curtain', move: sway, thick: 0.004 }), card('#d5c6a6', [0.722, 0.782, 0.843, 0.905].map((x) => ribbon(flow([[x - 0.006, 0.86], [x + 0.008, 0.6], [x + 0.014, 0.3], [x - 0.002, 0.055]], 5), 0.006, 0.009)), 0.0145, 0, { part: 'curtain', move: sway, thick: 0.003 })]; }),
      ]),
      stand(0.43, [
        // A stool with a towel, soap and a brush; slippers, and the basket for the wash.
        ...k.piece('stool', 0.76, 0, 1, [[shift('#a8784c', -0.08), 0.004, [ribbon([[-0.075, 0.18], [-0.1, 0]], 0.02), ribbon([[0.075, 0.18], [0.1, 0]], 0.02), box(0, 0.06, 0.18, 0.013)]], ['#a8784c', 0.01, [soft([[-0.125, 0.176], [-0.12, 0.2], [0, 0.206], [0.12, 0.2], [0.125, 0.176], [0, 0.17]], 3)]], ['#c9707a', 0.012, [soft([[-0.085, 0.205], [-0.09, 0.222], [-0.055, 0.232], [-0.02, 0.222], [-0.025, 0.205]], 3)]], ['#f6efdf', 0.0105, [circle(-0.035, 0.24, 0.011, 10), circle(-0.06, 0.244, 0.008, 10), circle(-0.02, 0.232, 0.007, 8)]], ['#7a5233', 0.014, [soft([[0.01, 0.222], [0.015, 0.236], [0.06, 0.24], [0.115, 0.232], [0.112, 0.222]], 3)]], ['#e3cfa6', 0.0135, many(8, (n) => box(0.022 + n * 0.0085, 0.205, 0.0045, 0.02))]]),
        ...k.piece('basket', -0.76, 0, 1, [['#f6efdf', 0.0, [soft([[-0.09, 0.2], [-0.075, 0.26], [-0.02, 0.27], [0.03, 0.29], [0.08, 0.25], [0.095, 0.2]], 4)]], [cloth, 0.004, [soft([[-0.01, 0.2], [0.0, 0.25], [0.05, 0.255], [0.115, 0.215], [0.12, 0.13], [0.085, 0.12], [0.075, 0.2]], 4)]], ['#a8784c', 0.0025, [turned(0, 0, [[0.085, 0], [0.1, 0.21]])]], ['#cfa268', 0.0095, many(7 * 7, (n) => { const [c, r] = [n % 7, Math.floor(n / 7)]; const w = 0.17 + r * 0.0045; const x = -w / 2 + (c + 0.5 + (r % 2 ? 0.5 : 0)) * (w / 7); return x > w / 2 - 0.008 ? [] : circle(x, 0.018 + r * 0.0268, w / 15, 8, 0.8); }).filter((r) => r.length)], ['#8a5f3a', 0.0145, [turned(0, 0.198, [[0.104, 0], [0.106, 0.018]])]]]),
      ]),
    ],
    ground: k.ground('#d9d2c0', 'octagons', { accent: trim, on: [k.laid(shift(cloth, 0.08), [rect(-0.26, 0.02, 0.3, 0.27)]), k.laid('#f3e8cd', [{ ring: rect(-0.24, 0.036, 0.28, 0.254), holes: [rect(-0.228, 0.046, 0.268, 0.244)] }, ...many(9, (n) => star(-0.19 + n * 0.052, 0.145, 0.021, 4, 0.42))]), k.laid('#f3e8cd', many(28, (n) => [0.012, 0.278].map((z) => ribbon([[-0.254 + n * 0.0203, z - 0.008], [-0.254 + n * 0.0203, z + 0.008]], 0.005))).flat())] }),
    rows: { ...k.rows(0.66, 0.8), back: k.row(-0.2, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.68], [-0.2, 0.2], [0.66, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.6, 1]]) },
    falls: undefined,
    fire: k.burning([-0.4, 0.7, -0.15], 0.8, '#ffd9a4'),
  };
});

const studio = room('in the studio of a painter: a great slanting north window over the roofs, canvases against the wall, an easel, another one with a cloth over it, pots of brushes, plaster casts, a little stove; painters, a portrait, bohemian life under the roof', (k) => {
  const { d, mood, card } = k;
  const [wall, wood, cloth] = pick(d, [['#d9d2c2', '#9a744e', '#b5493a'], ['#cfd6d0', '#8a6a4c', '#3f6a7a'], ['#ddd0b8', '#94704a', '#7a5a8a']] as const);
  const [iron, linen] = ['#3a3f44', '#efe6d2'];
  const window: Ring = [[-0.36, 0.33], [0.36, 0.33], [0.36, 0.98], [0.2, 1.1], [-0.2, 1.1], [-0.36, 0.98]];
  const PAINTS = ['#c9402f', '#e0a52e', '#3f7fa8', '#5f8f4a', '#f3ecdc', '#6a4a7a', '#d9783a'];
  const mountain = (l: number, b: number, w: number, h: number): Ring => [[l, b + h * 0.3], ...line(9, (t) => [l + w * t, b + h * (0.42 + 0.22 * Math.sin(t * 5 + 1))] as [number, number]), [l + w, b + h * 0.3]];
  /** A finished picture: what is on it, and its bare edge. */
  const canvas = (x: number, y: number, w: number, h: number, lift: number, what: 'land' | 'face' | 'fruit' | 'sea' | 'back', n: number, lean = 0): Card[] => {
    const at = (r: Ring): Ring => r.map(([a, b]) => [a + (b - y) * lean, b] as const);
    const part = `canvas${n}`;
    const c = (colour: string, shapes: Ring[], up: number): Card => card(colour, shapes.map(at), lift + up, 0, { part, thick: up ? 0.002 : 0.006 });
    const [l, r, t] = [x - w / 2, x + w / 2, y + h];
    if (what === 'back') return [c('#d9c7a2', [rect(l, y, r, t)], 0), c('#a5835a', [rect(l, y, r, y + 0.018), rect(l, t - 0.018, r, t), rect(l, y, l + 0.018, t), rect(r - 0.018, y, r, t), box(x, y, 0.014, h), box(x, y + h * 0.48, w, 0.014)], 0.0062)];
    const [i, j] = [0.012, 0.012];
    const inner: Ring = rect(l + i, y + j, r - i, t - j);
    const inside = (ring: Ring) => within(ring, [l + i, y + j, r - i, t - j]);
    if (what === 'land') return [c(linen, [rect(l, y, r, t)], 0), c('#9ac3cf', [inner], 0.0062), c('#f0c765', [circle(x + w * 0.2, y + h * 0.76, w * 0.09, 16)], 0.0085), c('#5f8fa0', [inside([...mountain(l + i, y + h * 0.1, w - 2 * i, h * 0.9), [r - i, y + j], [l + i, y + j]].slice(1) as Ring)], 0.0105), c('#d9a43a', [inside([[l + i, y + j], [r - i, y + j], [r - i, y + h * 0.42], [x, y + h * 0.36], [l + i, y + h * 0.3]])], 0.0125), c('#4f7447', [leaf(l + w * 0.26, y + h * 0.18, h * 0.5, Math.PI / 2, 0.22), leaf(l + w * 0.4, y + h * 0.2, h * 0.38, Math.PI / 2, 0.22), leaf(r - w * 0.2, y + h * 0.22, h * 0.32, Math.PI / 2, 0.24)], 0.0145)];
    if (what === 'sea') return [c(linen, [rect(l, y, r, t)], 0), c('#e9b08a', [inner], 0.0062), c('#f6e2a8', [circle(x, y + h * 0.52, w * 0.12, 18)], 0.0085), c('#3f7f94', [inside(rect(l, y, r, y + h * 0.48))], 0.0105), c('#f6e2a8', many(4, (m) => box(x, y + h * (0.4 - m * 0.09), w * (0.2 - m * 0.03), 0.004)), 0.0125), c('#f3ecdc', [[[x + w * 0.2, y + h * 0.42], [x + w * 0.2, y + h * 0.72], [x + w * 0.36, y + h * 0.44]]], 0.0145)];
    if (what === 'fruit') return [c(linen, [rect(l, y, r, t)], 0), c('#4a5f58', [inner], 0.0062), c('#c9b083', [inside(rect(l, y, r, y + h * 0.36))], 0.0085), c('#cf5a3a', [circle(x - w * 0.14, y + h * 0.4, w * 0.11, 16), circle(x + w * 0.02, y + h * 0.37, w * 0.11, 16)], 0.0105), c('#e0b84c', [circle(x + w * 0.2, y + h * 0.36, w * 0.09, 16, 0.85), turned(x + w * 0.02, y + h * 0.44, [[w * 0.0, 0], [w * 0.1, 0.0]])].slice(0, 1), 0.0125), c('#7fa3b0', [turned(x - w * 0.26, y + h * 0.3, [[w * 0.05, 0], [w * 0.08, h * 0.15], [w * 0.035, h * 0.3], [w * 0.05, h * 0.36]], 1, 3)], 0.0126)];
    return [c(linen, [rect(l, y, r, t)], 0), c(shift(cloth, 0.12), [inner], 0.0062), c('#3a3342', [inside(soft([[l + w * 0.12, y], [l + w * 0.18, y + h * 0.34], [x, y + h * 0.44], [r - w * 0.18, y + h * 0.34], [r - w * 0.12, y]], 3))], 0.0085), c('#5a3426', [soft([[x - w * 0.2, y + h * 0.46], [x - w * 0.22, y + h * 0.74], [x, y + h * 0.88], [x + w * 0.22, y + h * 0.74], [x + w * 0.2, y + h * 0.46]], 4)], 0.0105), c('#e8b894', [circle(x, y + h * 0.63, w * 0.145, 20, 1.3), [[x - w * 0.055, y + h * 0.5], [x + w * 0.055, y + h * 0.5], [x + w * 0.08, y + h * 0.36], [x, y + h * 0.31], [x - w * 0.08, y + h * 0.36]]], 0.0125), c('#a83a34', [soft([[x - w * 0.045, y + h * 0.548], [x, y + h * 0.535], [x + w * 0.045, y + h * 0.548], [x, y + h * 0.558]], 3)], 0.0145), c('#3a2622', [-1, 1].flatMap((q) => [circle(x + q * w * 0.06, y + h * 0.635, w * 0.017, 10), ribbon(flow([[x + q * w * 0.03, y + h * 0.675], [x + q * w * 0.06, y + h * 0.685], [x + q * w * 0.095, y + h * 0.672]], 3), w * 0.018)]), 0.0146), c('#c98a6a', [ribbon(flow([[x + w * 0.006, y + h * 0.63], [x + w * 0.02, y + h * 0.59], [x - w * 0.006, y + h * 0.585]], 3), w * 0.013)], 0.0147)];
  };
  const pot = (x: number, y: number, s: number, colour: string, lift: number, n: number): Card[] => k.piece(`pot${n}`, x, y, s, [['#b98a54', lift, [-0.28, -0.12, 0.04, 0.2, 0.3].map((a, m) => ribbon([[a * 0.5, 0.6], [a, 1.25 + (m % 3) * 0.16]], 0.05))], [PAINTS[n % 7], lift + 0.0062, [-0.28, 0.04, 0.3].map((a, m) => leaf(a * 1.0, 1.22 + ((m * 2) % 3) * 0.16, 0.26, Math.PI / 2 - a * 0.4, 0.28))], [PAINTS[(n + 2) % 7], lift + 0.0064, [-0.12, 0.2].map((a, m) => leaf(a, 1.38 + m * 0.14, 0.26, Math.PI / 2 - a * 0.4, 0.28))], [colour, lift + 0.0125, [turned(0, 0, [[0.3, 0], [0.33, 0.35], [0.28, 0.72], [0.32, 0.78]], 1, 3)]], [shift(colour, 0.12), lift + 0.0187, [turned(0, 0.42, [[0.33, 0], [0.31, 0.12]])]]]);
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[-0.24, 0.98], [0.22, 0.98]], land: 'none', half: 0.5, high: 1.1, from: 0.5 }), ...roofs(k, 0.52, 0.49, 'dome', 0.12)]),
      stand(-0.5, [
        ...k.wall({ high: (x) => 1.16 - 0.42 * Math.max(0, Math.abs(x) - 0.4), colour: wall, holes: [window], pattern: 'none' }),
        // Where the light comes from: iron and glass, half of it in the roof.
        card(iron, [{ ring: grown(window, 0.026), holes: [window] }, ...[-0.18, 0, 0.18].map((x) => rect(x - 0.006, 0.33, x + 0.006, Math.abs(x) > 0.1 ? 1.095 : 1.1)), rect(-0.36, 0.53, 0.36, 0.54), rect(-0.36, 0.75, 0.36, 0.76), rect(-0.36, 0.965, 0.36, 0.985)], 0.0085, 0.06), card('#8a939a', [box(0.09, 0.62, 0.012, 0.05), circle(0.09, 0.62, 0.012, 10)], 0.015, 0.05), card(shift(wood, -0.06), [rect(-0.41, 0.285, 0.41, 0.312)], 0.0095, 0.02),
        // Beams, colours tried out on the plaster, sketches on pins.
        card(shift(wood, -0.1), both([ribbon([[0.93, 0.865], [0.43, 1.075]], 0.055), rect(0.4, 0, 0.44, 1.09)]).filter((_, n) => n < 4), 0.0158, 0.05), card(shift(wood, -0.14), [rect(-HALF, 0, HALF, 0.035)], 0.0222, 0.04), ...PAINTS.slice(0, 4).map((c, n) => card(c, [soft([[-0.56 + n * 0.028, 0.6], [-0.54 + n * 0.028, 0.61], [-0.538 + n * 0.028, 0.66], [-0.556 + n * 0.028, 0.655]], 1), soft([[0.53 + n * 0.022, 0.56 + n * 0.018], [0.57 + n * 0.022, 0.565 + n * 0.018], [0.568 + n * 0.022, 0.58 + n * 0.018], [0.532 + n * 0.022, 0.575 + n * 0.018]], 1)], 0.0085 + n * 0.0002, 0.05, { thick: 0.0015 })),
        card('#f6efdc', [[[-0.7, 0.7], [-0.59, 0.69], [-0.585, 0.83], [-0.695, 0.84]], [[-0.84, 0.62], [-0.74, 0.63], [-0.75, 0.75], [-0.85, 0.74]], [[0.53, 0.68], [0.65, 0.695], [0.635, 0.83], [0.515, 0.815]]], 0.0085, 0.05), card('#5a4a44', [
          // A head, somebody who stands, a jug with flowers.
          { ring: circle(-0.638, 0.775, 0.024, 20, 1.3), holes: [circle(-0.638, 0.775, 0.0205, 20, 1.34)] }, ribbon(flow([[-0.68, 0.712], [-0.665, 0.732], [-0.648, 0.738], [-0.646, 0.748]], 4), 0.004), ribbon(flow([[-0.6, 0.708], [-0.612, 0.73], [-0.628, 0.738], [-0.63, 0.748]], 4), 0.004), ribbon(flow([[-0.662, 0.78], [-0.655, 0.803], [-0.632, 0.806], [-0.615, 0.785]], 4), 0.008), box(-0.647, 0.777, 0.007, 0.003), box(-0.63, 0.777, 0.007, 0.003), box(-0.639, 0.758, 0.01, 0.003),
          { ring: circle(0.581, 0.797, 0.011, 14, 1.2), holes: [circle(0.581, 0.797, 0.0075, 14, 1.2)] }, ribbon(flow([[0.581, 0.784], [0.569, 0.772], [0.571, 0.752], [0.566, 0.734], [0.572, 0.704]], 5), 0.004), ribbon(flow([[0.582, 0.784], [0.594, 0.772], [0.589, 0.752], [0.597, 0.734], [0.594, 0.706]], 5), 0.004), ribbon(flow([[0.593, 0.773], [0.612, 0.757], [0.594, 0.748]], 4), 0.004), ribbon(flow([[0.569, 0.773], [0.556, 0.757], [0.559, 0.738]], 4), 0.004), ribbon([[0.583, 0.74], [0.582, 0.706]], 0.003),
          { ring: turned(-0.797, 0.648, [[0.012, 0], [0.02, 0.018], [0.011, 0.04], [0.014, 0.046]], 1, 4), holes: [turned(-0.797, 0.652, [[0.009, 0], [0.0155, 0.014], [0.007, 0.034], [0.009, 0.038]], 1, 4)] }, ribbon([[-0.797, 0.694], [-0.813, 0.716]], 0.003), ribbon([[-0.797, 0.694], [-0.796, 0.722]], 0.003), ribbon([[-0.797, 0.694], [-0.779, 0.713]], 0.003), star(-0.814, 0.719, 0.01), star(-0.796, 0.726, 0.01), star(-0.778, 0.716, 0.01),
        ], 0.0147, 0.05, { thick: 0.0015 }), card('#a8322d', [circle(-0.64, 0.829, 0.006, 7), circle(-0.8, 0.741, 0.005, 7), circle(0.578, 0.819, 0.005, 7)], 0.0165, 0.04),
      ]),
      stand(-0.4, [
        // A shelf with heads of plaster; pictures that nobody has bought yet.
        card(shift(wood, 0.02), [rect(-0.92, 0.5, -0.47, 0.522), ribbon([[-0.86, 0.5], [-0.86, 0.44]], 0.016), ribbon([[-0.53, 0.5], [-0.53, 0.44]], 0.016)], 0.0), ...k.piece('bust', -0.83, 0.52, 0.17, [['#e6dfd0', 0.002, [turned(0, 0, [[0.2, 0], [0.16, 0.06], [0.1, 0.1], [0.1, 0.16]]), soft([[-0.36, 0.18], [-0.34, 0.34], [-0.13, 0.42], [-0.12, 0.52], [0.12, 0.52], [0.13, 0.42], [0.34, 0.34], [0.36, 0.18], [0, 0.12]], 3), circle(0, 0.7, 0.19, 22, 1.25)]], ['#c9bfac', 0.0082, [soft([[-0.2, 0.72], [-0.2, 0.92], [0, 1.0], [0.2, 0.92], [0.2, 0.72], [0.12, 0.84], [-0.1, 0.84]], 3), ribbon([[0.0, 0.76], [0.02, 0.64]], 0.03), box(-0.08, 0.72, 0.07, 0.02), box(0.08, 0.72, 0.07, 0.02), box(0, 0.555, 0.09, 0.018)]]]), ...k.piece('hand', -0.57, 0.52, 0.14, [['#e6dfd0', 0.002, [turned(0, 0, [[0.2, 0], [0.18, 0.1], [0.13, 0.4]]), soft([[-0.16, 0.38], [-0.2, 0.66], [-0.16, 1.0], [-0.09, 1.0], [-0.07, 0.72], [-0.05, 1.08], [0.03, 1.08], [0.04, 0.72], [0.08, 1.02], [0.15, 1.0], [0.16, 0.6], [0.28, 0.74], [0.32, 0.68], [0.16, 0.4]], 2)]]]), ...k.piece('jug', -0.69, 0.52, 0.12, [['#3f7a8a', 0.003, [turned(0, 0, [[0.24, 0], [0.36, 0.3], [0.2, 0.7], [0.24, 0.9]], 1, 4), { ring: circle(0.34, 0.5, 0.2, 16, 1.2), holes: [circle(0.34, 0.5, 0.13, 14, 1.2)] }]], ['#f3ecdc', 0.0093, [turned(0, 0.28, [[0.355, 0], [0.33, 0.12]])]]]),
        ...canvas(-0.54, 0, 0.3, 0.38, 0.0, 'land', 0, 0.04), ...canvas(0.7, 0, 0.26, 0.42, 0.0, 'back', 1, -0.03), ...canvas(-0.27, 0, 0.2, 0.24, 0.0006, 'sea', 2, 0.05), ...canvas(0.655, 0, 0.22, 0.29, 0.018, 'fruit', 3, -0.05),
      ]),
      stand(-0.31, [
        // The picture under the cloth. Nobody may see it.
        card(shift(wood, -0.04), [ribbon([[0.39, 0], [0.44, 0.78]], 0.018), ribbon([[0.57, 0], [0.52, 0.78]], 0.018), rect(0.37, 0.2, 0.59, 0.222), box(0.48, 0.1, 0.018, 0.68)], 0.0, 0, { part: 'covered' }), card(shift(linen, -0.03), [[[0.335, 0.2], ...flow([[0.345, 0.45], [0.35, 0.66], [0.375, 0.7], [0.48, 0.712], [0.585, 0.7], [0.61, 0.66], [0.615, 0.45], [0.635, 0.17]], 5), ...line(24, (t) => [0.635 - 0.3 * t, 0.17 + 0.03 * t + 0.022 * Math.sin(t * 15)] as [number, number])]], 0.0065, 0, { part: 'covered', move: { how: 'rock', far: 0.006, takes: 6, about: [0.48, 0.7] } }), card(shift(linen, -0.13), [ribbon(flow([[0.385, 0.69], [0.375, 0.5], [0.385, 0.22]], 5), 0.009, 0.014), ribbon(flow([[0.575, 0.69], [0.588, 0.5], [0.575, 0.2]], 5), 0.009, 0.014), ribbon(flow([[0.45, 0.6], [0.44, 0.42], [0.452, 0.22]], 5), 0.003, 0.013), ribbon(flow([[0.52, 0.5], [0.525, 0.36], [0.515, 0.2]], 5), 0.003, 0.012), ribbon(flow([[0.4, 0.68], [0.48, 0.65], [0.56, 0.68]], 4), 0.006, 0.002)], 0.0127, 0, { part: 'covered', thick: 0.003, move: { how: 'rock', far: 0.006, takes: 6, about: [0.48, 0.7] } }),
        // A stand with everything a painter needs.
        card(shift(wood, -0.02), [rect(-0.13, 0, -0.112, 0.24), rect(0.112, 0, 0.13, 0.24), rect(-0.13, 0.07, 0.13, 0.088), rect(-0.14, 0.2, 0.14, 0.24)], 0.004), card(shift(wood, 0.1), [[[-0.165, 0.238], [0.165, 0.238], [0.145, 0.265], [-0.145, 0.265]]], 0.0102), ...pot(-0.1, 0.25, 0.1, '#8a5a40', 0.0165, 0), ...pot(-0.02, 0.255, 0.085, '#6f8f9a', 0.0168, 1), ...pot(0.115, 0.255, 0.075, '#c9a25a', 0.0166, 4), ...PAINTS.slice(0, 5).map((c, n) => card(c, [[[0.02 + n * 0.014, 0.246 + (n % 2) * 0.006], [0.03 + n * 0.014, 0.246 + (n % 2) * 0.006], [0.031 + n * 0.014, 0.266 + (n % 2) * 0.006], [0.023 + n * 0.014, 0.27 + (n % 2) * 0.006]]], 0.0165 + n * 0.0002, 0, { part: 'tubes' })), card('#d9c7a2', [ribbon([[-0.07, 0.115], [0.09, 0.11]], 0.045), ribbon([[-0.09, 0.16], [0.05, 0.165]], 0.03)], 0.004, 0, { part: 'rolls' }), card('#a8322d', [box(-0.02, 0.09, 0.008, 0.048), box(0.05, 0.088, 0.008, 0.048)], 0.0102, 0, { part: 'rolls', thick: 0.003 }),
      ]),
      stand(-0.2, [
        ...stove(k, 0.8, 0.5, 0.0, [0.8, 0.05]),
      ]),
      stand(0.43, [
        // The easel he is working at, seen from the side of the light: a face appears.
        card(shift(wood, 0.04), [ribbon([[-0.9, 0], [-0.8, 0.5]], 0.018), ribbon([[-0.62, 0], [-0.72, 0.5]], 0.018), ribbon([[-0.76, 0.04], [-0.76, 0.52]], 0.018), rect(-0.89, 0.105, -0.63, 0.127)], 0.0, 0, { part: 'easel' }), ...canvas(-0.76, 0.127, 0.22, 0.29, 0.0065, 'face', 4),
        // A stool, a palette on it, and the paint that ran.
        card(shift(wood, -0.05), [ribbon([[0.72, 0], [0.745, 0.17]], 0.018), ribbon([[0.88, 0], [0.855, 0.17]], 0.018), rect(0.735, 0.07, 0.865, 0.085)], 0.0), card(shift(wood, 0.07), [soft([[0.7, 0.17], [0.7, 0.19], [0.8, 0.198], [0.9, 0.19], [0.9, 0.17], [0.8, 0.164]], 3)], 0.0062), ...k.piece('palette', 0.8, 0.19, 0.24, [['#b98a54', 0.0125, [{ ring: soft([[-0.42, 0.1], [-0.4, 0.42], [-0.1, 0.58], [0.26, 0.5], [0.44, 0.26], [0.36, 0.06], [0.14, 0.1], [0.04, 0.0], [-0.24, 0.0]], 4), holes: [circle(0.2, 0.2, 0.05, 12)] }]], ...PAINTS.slice(0, 6).map((c, n): [string, number, Ring[]] => [c, 0.0187 + n * 0.0001, [soft(many(6, (m) => { const a = (m * Math.PI) / 3; const q = 0.052 + 0.014 * ((m * (n + 2)) % 3); return [-0.3 + 0.115 * n + q * Math.cos(a), 0.2 + 0.21 * Math.sin((n / 5) * Math.PI) + q * Math.sin(a)] as Point; }), 2)]])]), card('#e9dcc0', [ribbon([[0.86, 0.3], [0.94, 0.36]], 0.008), ribbon([[0.85, 0.29], [0.915, 0.37]], 0.008)], 0.0198, 0, { part: 'palette' }),
      ]),
    ],
    ground: k.ground(shift(wood, 0.04), 'planks', { on: [...k.sunlit(rect(-0.36, 0.33, 0.36, 0.98), 4, 3, { from: -0.24, deep: 0.45, much: 0.7 }), ...PAINTS.map((c) => k.laid(`${c}cc`, many(5, () => { const [x, z, s] = [between(d, -0.88, 0.88), between(d, -0.2, 0.66), between(d, 0.006, 0.017)]; return circle(x, z, s, 9, between(d, 0.6, 1)); })))] }),
    rows: { ...k.rows(0.68, 0.7), back: k.row(-0.22, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [-0.18, 0.18], [0.6, 1]]) },
    fire: k.burning([0.62, 0.3, 0.05], mood.dark > 0.3 ? 1.1 : 0.4, '#ff9a4a'),
  };
});

const tearoom = room('in a café or a tea room: round marble tables with bentwood chairs, cakes under glass, a big window with the street behind it, globe lamps; a meeting over coffee, gossip, writers, waiting for somebody', (k) => {
  const { d, mood, card, glows } = k;
  const [wood, wall, plush] = pick(d, [['#6b4630', '#d9e0cc', '#8e2f3c'], ['#3f5f58', '#f0dfc4', '#a8482f'], ['#7a4a38', '#d6dfe2', '#2f5b57']] as const);
  const [pale, gold, marble] = [shift(wood, 0.09), '#cf9f45', '#f3efe6'];
  const glass = rect(-0.52, 0.34, 0.3, 0.9);
  const doorGlass = rect(0.45, 0.28, 0.61, 0.86);
  const dark = mood.dark > 0.3;
  /** A chair of bent wood, from the front or from behind. */
  const chair = (x: number, s: number, lift: number, n: string, y = 0): Card[] => {
    const at = (r: Ring): Ring => r.map(([a, b]) => [x + a * s, y + b * s] as const);
    const bow = (w: number, h: number): Point[] => flow([[-w, 0.44], [-w * 1.06, 0.68], [-w * 0.8, h - 0.07], [0, h], [w * 0.8, h - 0.07], [w * 1.06, 0.68], [w, 0.44]], 5);
    return [card(wood, [ribbon(bow(0.19, 0.98), 0.036), ribbon(bow(0.105, 0.86), 0.026), ribbon(flow([[-0.17, 0.42], [-0.19, 0.2], [-0.21, 0]], 4), 0.034), ribbon(flow([[0.17, 0.42], [0.19, 0.2], [0.21, 0]], 4), 0.034), ribbon(flow([[-0.16, 0.2], [0, 0.26], [0.16, 0.2]], 4), 0.022)].map(at), lift, 0, { part: `chair${n}` }), card(plush, [at(soft([[-0.22, 0.42], [-0.21, 0.46], [0, 0.485], [0.21, 0.46], [0.22, 0.42], [0, 0.395]], 3))], lift + 0.0062, 0, { part: `chair${n}` }), card(pale, [ribbon(bow(0.198, 0.988).slice(4, 18), 0.008), at(ribbon(flow([[-0.2, 0.415], [0, 0.392], [0.2, 0.415]], 4), 0.014))].map((r, m) => (m ? r : at(r))), lift + 0.0124, 0, { part: `chair${n}`, thick: 0.003 })];
  };
  const table = (x: number, s: number, lift: number, n: string, y = 0): Card[] => { const at = (r: Ring): Ring => r.map(([a, b]) => [x + a * s, y + b * s] as const); return [card('#2f3136', [turned(0, 0.05, [[0.05, 0], [0.03, 0.06], [0.022, 0.3], [0.04, 0.4], [0.09, 0.62]], 1, 3), ribbon(flow([[0, 0.12], [-0.12, 0.08], [-0.2, 0.0]], 4), 0.036), ribbon(flow([[0, 0.12], [0.12, 0.08], [0.2, 0.0]], 4), 0.036)].map(at), lift, 0, { part: `table${n}` }), card(shift(marble, -0.1), [at(soft([[-0.36, 0.69], [-0.36, 0.665], [0, 0.61], [0.36, 0.665], [0.36, 0.69], [0, 0.64]], 3))], lift + 0.0062, 0, { part: `table${n}` }), card(marble, [at(circle(0, 0.7, 0.365, 34, 0.18))], lift + 0.0122, 0, { part: `table${n}` })]; };
  const cup = (x: number, y: number, s: number, lift: number, n: string): Card[] => k.piece(`cup${n}`, x, y, s, [['#ffffff', lift, [soft([[-0.6, 0.06], [-0.4, 0], [0.4, 0], [0.6, 0.06], [0, 0.12]], 3), { ring: circle(0.36, 0.42, 0.19, 14), holes: [circle(0.36, 0.42, 0.11, 12)] }]], [plush, lift + 0.0052, [turned(0, 0.08, [[0.14, 0], [0.28, 0.16], [0.34, 0.5]], 1, 3)]], ['#ffffff', lift + 0.0104, [turned(0, 0.42, [[0.315, 0], [0.34, 0.11]])]], ['#7a4a34', lift + 0.0135, [soft([[-0.29, 0.52], [0, 0.545], [0.29, 0.52], [0, 0.5]], 3)]]]);
  /** Cakes on a foot, under a dome of glass. */
  const cake = (x: number, y: number, s: number, kind: number, lift: number): Card[] => {
    const part = `cake${x}`;
    const at = (r: Ring): Ring => r.map(([a, b]) => [x + a * s, y + b * s] as const);
    return [card('#e6eef0', [turned(0, 0, [[0.28, 0], [0.08, 0.06], [0.07, 0.2], [0.2, 0.28]], 1, 3), box(0, 0.27, 1.0, 0.05)].map(at), lift, 0, { part }),
      ...(kind === 0 ? [card('#7a4630', [at(rect(-0.3, 0.32, 0.3, 0.62))], lift + 0.002, 0, { part }), card('#f6dfe0', [at(rect(-0.3, 0.44, 0.3, 0.49)), at([[-0.32, 0.6], [-0.32, 0.68], [0.32, 0.68], [0.32, 0.6], ...line(18, (t) => [0.32 - 0.64 * t, 0.58 - 0.05 * Math.abs(Math.sin(t * 4 * Math.PI))] as [number, number])])], lift + 0.0082, 0, { part, thick: 0.004 }), card('#c9402f', [-0.2, 0, 0.2].map((a) => at(circle(a, 0.71, 0.05, 10))), lift + 0.0124, 0, { part })] : kind === 1 ? [card('#d9a45a', [[-0.26, 0.32], [0, 0.32], [0.26, 0.32], [-0.13, 0.5], [0.13, 0.5], [0, 0.67]].map(([a, b]) => at(soft([[a - 0.13, b + 0.02], [a - 0.1, b + 0.15], [a, b + 0.18], [a + 0.1, b + 0.15], [a + 0.13, b + 0.02], [a, b]], 3))), lift + 0.002, 0, { part }), card('#f3e4c0', [[-0.26, 0.32], [0, 0.32], [0.26, 0.32], [-0.13, 0.5], [0.13, 0.5], [0, 0.67]].map(([a, b]) => at(box(a, b + 0.07, 0.24, 0.03))), lift + 0.0082, 0, { part, thick: 0.003 })] : [card('#f0c75e', [at([[-0.34, 0.32], [0.34, 0.32], [0.3, 0.46], [-0.3, 0.46]])], lift + 0.002, 0, { part }), card('#8e2f5a', [-0.22, -0.07, 0.08, 0.23].flatMap((a, m) => [at(circle(a, 0.5, 0.065, 10)), at(circle(a - 0.07, 0.59 - (m % 2) * 0.02, 0.05, 10))]), lift + 0.0082, 0, { part })]),
      { ...card('#ffffff', [{ ring: at([[-0.42, 0.32], ...line(20, (t) => [-0.42 * Math.cos(Math.PI * t), 0.62 + 0.32 * Math.sin(Math.PI * t)] as [number, number]), [0.42, 0.32]]), holes: [at([[-0.395, 0.34], ...line(20, (t) => [-0.395 * Math.cos(Math.PI * t), 0.62 + 0.295 * Math.sin(Math.PI * t)] as [number, number]), [0.395, 0.34]])] }, at(circle(0, 0.98, 0.05, 10)), at(ribbon(flow([[-0.32, 0.5], [-0.31, 0.68], [-0.2, 0.82]], 4), 0.035, 0.01))], lift + 0.0168, 0, { part, thick: 0.003 }) }];
  };
  const globes: Point[] = [[-0.34, 0.86], [0.0, 0.86], [0.34, 0.86]];
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[-0.36, 0.84], [0.1, 0.84]], land: 'none', half: 0.86, high: 1.0, from: 0.5 }), ...roofs(k, 0.62, 0.84, 'spire', 0.06), ...street(k, 0.36, 0.84)]),
      stand(-0.5, [
        ...k.wall({ high: 1.08, colour: wall, holes: [glass, doorGlass], pattern: 'stripes' }), card(wood, [{ ring: rect(-0.57, 0.27, 0.35, 0.95), holes: [glass] }, { ring: rect(0.38, 0, 0.68, 0.95), holes: [doorGlass] }], 0.0085, 0.06), card(shift(wood, -0.07), [rect(-HALF, 0, 0.375, 0.26), rect(0.685, 0, HALF, 0.26)], 0.0088, 0.06), card(pale, [...many(6, (n) => ({ ring: rect(-0.9 + n * 0.21, 0.045, -0.72 + n * 0.21, 0.22), holes: [rect(-0.885 + n * 0.21, 0.06, -0.735 + n * 0.21, 0.205)] })), { ring: rect(0.71, 0.045, 0.9, 0.22), holes: [rect(0.725, 0.06, 0.885, 0.205)] }, rect(-HALF, 0.255, 0.375, 0.272), rect(0.685, 0.255, HALF, 0.272), rect(-0.12, 0.34, -0.1, 0.9), rect(-0.52, 0.74, 0.3, 0.752), { ring: rect(0.415, 0.02, 0.645, 0.9), holes: [doorGlass, rect(0.46, 0.06, 0.6, 0.23)] }, ...many(5, (n) => rect(-0.45 + n * 0.16, 0.752, -0.443 + n * 0.16, 0.9)).filter((_, n) => n !== 2)], 0.015, 0.05, { thick: 0.004 }), card(gold, [ribbon([[0.43, 0.46], [0.43, 0.56]], 0.012), ...[-0.545, 0.33].map((x) => circle(x, 0.27, 0.0, 6)).slice(2)], 0.0195, 0.03),
        // Half a curtain, as they have it: one sees the hats go by.
        card('#fbf3e2', [[[-0.52, 0.5], [0.3, 0.5], ...line(60, (t) => [0.3 - 0.82 * t, 0.352 + 0.008 * Math.sin(t * 60)] as [number, number])]], 0.02, 0.04, { thick: 0.003 }), card('#e3d6bc', [...many(16, (n) => ribbon([[-0.495 + n * 0.0525, 0.495], [-0.493 + n * 0.0525, 0.365]], 0.006, 0.011))], 0.0235, 0.04, { thick: 0.002 }), card(gold, [rect(-0.53, 0.497, 0.31, 0.507), circle(-0.53, 0.502, 0.011, 10), circle(0.31, 0.502, 0.011, 10)], 0.0262, 0.03),
        card(wood, [rect(-HALF, 1.0, HALF, 1.085)], 0.0158, 0.05), card(gold, [rect(-HALF, 0.996, HALF, 1.004), ...many(28, (n) => rect(-0.915 + n * 0.0665, 1.02, -0.88 + n * 0.0665, 1.06))], 0.0222, 0.05, { thick: 0.003 }),
        // A looking glass and what there is today.
        card(gold, [{ ring: soft([[-0.89, 0.42], [-0.89, 0.8], [-0.84, 0.87], [-0.755, 0.91], [-0.67, 0.87], [-0.62, 0.8], [-0.62, 0.42]], 2), holes: [soft([[-0.865, 0.445], [-0.865, 0.79], [-0.82, 0.85], [-0.755, 0.88], [-0.69, 0.85], [-0.645, 0.79], [-0.645, 0.445]], 2)] }, star(-0.755, 0.92, 0.03)], 0.0155, 0.05), card(blend(wall, '#bcd3da', 0.6), [soft([[-0.875, 0.435], [-0.875, 0.795], [-0.82, 0.86], [-0.755, 0.89], [-0.69, 0.86], [-0.635, 0.795], [-0.635, 0.435]], 2)], 0.0085, 0.05), card('#ffffff', [ribbon([[-0.84, 0.56], [-0.7, 0.8]], 0.02), ribbon([[-0.8, 0.54], [-0.67, 0.76]], 0.008)], 0.0147, 0.05, { thick: 0.002 }), card('#3a4440', [rect(0.73, 0.5, 0.9, 0.8)], 0.0088, 0.05), card(pale, [{ ring: rect(0.715, 0.485, 0.915, 0.815), holes: [rect(0.733, 0.503, 0.897, 0.797)] }], 0.0155, 0.05), card('#f3ecdc', [box(0.815, 0.755, 0.1, 0.014), ...[0.71, 0.675, 0.64, 0.605].flatMap((y) => [rect(0.75, y, 0.8 + (y * 97) % 0.03, y + 0.007), rect(0.86, y, 0.882, y + 0.007)]), ribbon(flow([[0.785, 0.53], [0.79, 0.565], [0.835, 0.565], [0.84, 0.53], [0.785, 0.53]], 3), 0.005), ribbon(flow([[0.84, 0.555], [0.858, 0.55], [0.842, 0.538]], 3), 0.005)], 0.0151, 0.05, { thick: 0.002 }),
      ]),
      stand(-0.38, [
        // The first table, by the window: two cups, and nobody yet.
        ...chair(-0.4, 0.42, 0.0, 'a'), ...chair(0.02, 0.42, 0.0003, 'b'), ...table(-0.19, 0.4, 0.014, 'a'), ...cup(-0.255, 0.27, 0.075, 0.0325, 'a'), ...cup(-0.11, 0.27, 0.075, 0.0327, 'b'), ...k.piece('vase', -0.185, 0.285, 0.12, [['#5f8fae', 0.0322, [turned(0, 0, [[0.12, 0], [0.18, 0.2], [0.08, 0.45], [0.12, 0.52]], 1, 4)]], ['#4f7447', 0.0318, [ribbon([[0, 0.45], [-0.16, 0.86]], 0.035), ribbon([[0, 0.45], [0.04, 0.96]], 0.035), ribbon([[0, 0.45], [0.2, 0.82]], 0.035)]], ['#d9603a', 0.0384, [[-0.17, 0.88], [0.04, 1.0], [0.22, 0.84]].map(([x, y]) => many(6, (m) => leaf(x, y, 0.13, (m * Math.PI) / 3 + 0.3, 0.36))).flat()], [gold, 0.0444, [[-0.17, 0.88], [0.04, 1.0], [0.22, 0.84]].map(([x, y]) => circle(x, y, 0.05, 8))]]),
      ]),
      stand(-0.3, [
        // The counter with everything one would like.
        card(wood, [rect(0.4, 0, 0.92, 0.3)], 0.0), card(pale, [0.42, 0.59, 0.76].map((x) => ({ ring: rect(x, 0.03, x + 0.145, 0.27), holes: [rect(x + 0.014, 0.044, x + 0.131, 0.256)] })), 0.0062), card(plush, [0.4925, 0.6625, 0.8325].map((x) => [[x, 0.23], [x + 0.045, 0.15], [x, 0.07], [x - 0.045, 0.15]] as Ring), 0.0064, 0, { thick: 0.003 }), card(marble, [[[0.375, 0.295], [0.93, 0.295], [0.93, 0.325], [0.39, 0.325]]], 0.0125), card(shift(marble, -0.12), [rect(0.375, 0.29, 0.93, 0.3), ribbon(flow([[0.5, 0.32], [0.56, 0.306], [0.6, 0.312]], 3), 0.003), ribbon(flow([[0.7, 0.31], [0.76, 0.32]], 3), 0.003)], 0.0187, 0, { thick: 0.002 }),
        ...cake(0.475, 0.32, 0.13, 0, 0.0125), ...cake(0.62, 0.32, 0.13, 1, 0.0127), ...k.piece('urn', 0.78, 0.32, 0.25, [[gold, 0.013, [turned(0, 0, [[0.2, 0], [0.18, 0.05], [0.1, 0.1], [0.24, 0.2], [0.26, 0.6], [0.16, 0.76], [0.2, 0.79], [0.06, 0.9], [0.06, 0.98]], 1, 3), { ring: circle(-0.27, 0.5, 0.09, 14, 1.3), holes: [circle(-0.27, 0.5, 0.055, 12, 1.3)] }, { ring: circle(0.27, 0.5, 0.09, 14, 1.3), holes: [circle(0.27, 0.5, 0.055, 12, 1.3)] }]], [shift(gold, 0.13), 0.0192, [ribbon(flow([[-0.17, 0.26], [-0.18, 0.5], [-0.11, 0.68]], 4), 0.045, 0.01), turned(0, 0.4, [[0.262, 0], [0.262, 0.025]])]], ['#3a2f2c', 0.0194, [box(0, 0.24, 0.05, 0.05), ribbon([[0, 0.26], [0, 0.16]], 0.04), circle(0, 1.0, 0.045, 10)]]]),
      ]),
      stand(-0.2, [
        card(wood, [rect(-0.93, 0, -0.87, 1.0), rect(-0.93, 0.95, -0.8, 1.0)].slice(0, 1), 0.0), card(pale, [rect(-0.912, 0.03, -0.888, 0.96)], 0.0062, 0, { thick: 0.004 }),
        // Hats and coats of those who are already inside.
        card('#4a3228', [ribbon([[-0.75, 0.02], [-0.75, 0.84]], 0.022), ribbon(flow([[-0.75, 0.1], [-0.81, 0.05], [-0.84, 0.0]], 4), 0.018), ribbon(flow([[-0.75, 0.1], [-0.69, 0.05], [-0.66, 0.0]], 4), 0.018), ribbon(flow([[-0.75, 0.68], [-0.81, 0.7], [-0.84, 0.77]], 4), 0.014), ribbon(flow([[-0.75, 0.68], [-0.69, 0.7], [-0.66, 0.77]], 4), 0.014), circle(-0.75, 0.85, 0.018, 12), circle(-0.84, 0.775, 0.012, 9), circle(-0.66, 0.775, 0.012, 9)], 0.004, 0, { part: 'coats' }), ...hung(k, -0.7, 0.7, 0.42, '#5a6f7f', 0.0165), ...k.piece('bowler', -0.835, 0.775, 0.12, [['#2f2c30', 0.0105, [soft([[-0.56, 0.08], [-0.3, 0.02], [0.3, 0.02], [0.56, 0.08], [0.4, 0.14], [-0.4, 0.14]], 3), soft([[-0.3, 0.08], [-0.3, 0.4], [0, 0.56], [0.3, 0.4], [0.3, 0.08]], 4)]], [plush, 0.0167, [box(0, 0.12, 0.6, 0.09)]]]),
        // Globes of light on brass.
        card(gold, globes.flatMap(([x, y]) => [box(x, y + 0.06, 0.007, 0.16), turned(x, y + 0.045, [[0.03, 0], [0.012, 0.022]])]), 0.0), ...globes.map(([x, y], n) => glows('#fff0c8', [circle(x, y, 0.05, 24)], 0.0062 + n * 0.0001, [x, y, dark ? 1.1 : 0.6, dark ? 0.5 : 0.25], { always: true })),
      ]),
      stand(0.43, [
        ...chair(-0.86, 0.36, 0.0, 'c'), ...table(-0.7, 0.36, 0.014, 'c'), ...cup(-0.765, 0.246, 0.072, 0.0325, 'c'), ...cake(-0.66, 0.246, 0.11, 2, 0.0325),
        ...chair(0.86, 0.36, 0.0, 'd'), ...table(0.7, 0.36, 0.014, 'd'), ...cup(0.655, 0.246, 0.072, 0.0325, 'd'), ...k.piece('news', 0.765, 0.248, 0.14, [['#f3ecdc', 0.0322, [[[-0.5, 0.0], [0.42, 0.0], [0.5, 0.2], [-0.4, 0.22]]]], ['#4a4644', 0.0384, [[[-0.36, 0.15], [0.38, 0.14], [0.4, 0.17], [-0.35, 0.18]], ...[0.03, 0.07, 0.11].flatMap((y) => [rect(-0.4 + y * 0.4, y, -0.06, y + 0.015), rect(0.02, y, 0.38, y + 0.015)])]], [wood, 0.0386, [ribbon([[-0.56, 0.1], [-0.42, 0.12]], 0.05)]]]),
      ]),
    ],
    ground: k.ground('#d9cbb0', 'octagons', { accent: shift(plush, -0.02), on: k.sunlit(glass, 5, 2, { from: -0.24, deep: 0.42, much: 0.8 }) }),
    rows: { ...k.rows(0.66, 0.62), back: k.row(-0.24, 0.08, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [-0.2, 0.2], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.56], [-0.18, 0.18], [0.56, 1]]) },
    fire: k.burning([0.0, 0.8, 0.0], dark ? 1.15 : 0.35, '#ffd292'),
  };
});

export const ROOMS: Record<string, Place> = {
  'poor room': poor, 'barn inside': barn, 'counting-house': countingHouse, corridor, bathroom, 'night club': nightClub, 'japanese room': japanese, 'tower stair': towerStair, 'dark tower stair': darkStair, bunkhouse,
  'space capsule': capsule, submarine, 'ship’s hold': hold, bookshop, 'study at night': nightStudy, 'dark hall': darkHall, 'unlit hall': unlitHall, studio, 'tea room': tearoom,
};
