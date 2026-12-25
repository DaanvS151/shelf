/** The last rooms: under glass, under the ground, on the stairs, and in the round. They are made with the scissors of room.ts. */
import { blend, shift } from '../colour';
import { arch, between, box, circle, line, star } from '../draw';
import type { Outline, Ring } from '../cut';
import type { Card } from '../scene';
import { HALF, type Place } from './common';
import { band, bounds, bows, flow, frame, frond, grown, leaf, many, moved, pick, rect, ribbon, room, soft, stand, turned, within, type High, type Point, type Shape, type Tools } from './room';
import { barrel, bottled, crack, crate, lantern } from './rooms';

/** The parts of a shape round this place, this large. */
const put = (x: number, y: number, s: number, flip = 1) => (r: Ring): Ring => moved(r, x, y, s, flip);
/** Somewhere between here and there. */
const mid = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- A house of glass ----

/** A palm in the ground: a stem with rings, and leaves like feathers, each cut on both sides. */
const palmTree = (k: Tools, x: number, high: number, size: number, lift: number, lean = 0, part = `palm${x}`): Card[] => {
  const { d, card } = k;
  const top: Point = [x + lean, high];
  const stem = flow([[x, 0], [x + lean * 0.35, high * 0.45], top], 6);
  const move = { how: 'rock', far: 0.015, takes: 6, about: [top[0], top[1]] as [number, number] } as const;
  const feather = (way: number, long: number): Ring => {
    const n = 13;
    const at = (t: number): Point => [top[0] + Math.cos(way) * long * t, top[1] + Math.sin(way) * long * t - 0.62 * long * t * t * (0.35 + Math.abs(Math.cos(way)))];
    const side = (q: number) => many(n, (m): Point[] => { const t = (m + 0.35) / n; const [a, b] = [at(t), at(Math.min(1, t + 0.04))]; const w = long * 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) ** 0.7; const v = Math.atan2(b[1] - a[1], b[0] - a[0]) - q * 0.95; return [a, [a[0] + Math.cos(v) * w, a[1] + Math.sin(v) * w]]; }).flat();
    return [top, ...side(1), at(1), ...side(-1).reverse()];
  };
  const leaves = many(11, (n, t) => ({ back: n % 2 === 0, way: Math.PI * (-0.08 + 1.16 * t) + between(d, -0.08, 0.08), long: size * between(d, 0.86, 1.1) }));
  return [
    card('#7a5a40', [ribbon(stem, size * 0.13, size * 0.09)], lift, 0, { part }), card('#94714f', many(Math.round(high / 0.034), (_, t) => { const [a, b] = stem[Math.floor(t * (stem.length - 1))]; return box(a, b, size * 0.115, 0.008); }), lift + 0.0055, 0, { part, thick: 0.003 }),
    card('#3f7050', leaves.filter((l) => l.back).map((l) => feather(l.way, l.long)), lift + 0.004, 0, { part, move }), card('#6b9a58', leaves.filter((l) => !l.back).map((l) => feather(l.way, l.long)), lift + 0.0095, 0, { part, move }), card('#a9c079', leaves.map((l) => ribbon(line(7, (t) => [top[0] + Math.cos(l.way) * l.long * t * 0.92, top[1] + Math.sin(l.way) * l.long * t * 0.92 - 0.62 * l.long * (t * 0.92) ** 2 * (0.35 + Math.abs(Math.cos(l.way)))] as [number, number]), 0.006, 0.002)), lift + 0.0135, 0, { part, move, thick: 0.003 }),
    card('#c98a4a', many(5, (n) => circle(top[0] + (n - 2) * size * 0.035, top[1] - size * 0.05 - (n % 2) * size * 0.03, size * 0.03, 9)), lift + 0.0155, 0, { part }),
  ];
};
/** A case of glass in brass, with sand, a dry branch and a bowl of water in it. Nobody is at home: whoever lives there is put in by the story. */
const glassCase = (k: Tools, x: number, y: number, w: number, h: number, lift: number, ajar = false): Card[] => {
  const { card, d } = k;
  const [l, r, part, brass] = [x - w / 2, x + w / 2, `case${x}`, '#b98a3c'];
  const pane = blend(k.mood.haze, '#dbece4', 0.6);
  return [
    card(shift(pane, -0.05), [rect(l, y, r, y + h)], lift, 0.1, { part }), card('#d9bd84', [[[l, y], [r, y], [r, y + h * 0.17], ...line(12, (t) => [r - w * t, y + h * (0.17 + 0.05 * Math.sin(t * 7 + x * 9))] as [number, number])]], lift + 0.003, 0, { part, thick: 0.003 }), card('#b89a64', many(9, () => circle(between(d, l + 0.01, r - 0.01), y + between(d, 0.012, h * 0.15), 0.004, 6)), lift + 0.0062, 0, { part, thick: 0.0015 }),
    card('#7a5a40', [ribbon(flow([[l + w * 0.16, y + h * 0.14], [l + w * 0.36, y + h * 0.4], [l + w * 0.6, y + h * 0.5], [l + w * 0.86, y + h * 0.78]], 4), 0.013, 0.005), ribbon([[l + w * 0.5, y + h * 0.46], [l + w * 0.46, y + h * 0.74]], 0.008, 0.003), ribbon([[l + w * 0.66, y + h * 0.55], [l + w * 0.82, y + h * 0.46]], 0.007, 0.003)], lift + 0.006, 0, { part, thick: 0.004 }), card('#6f9a58', [1.1, 1.7, 2.3].map((a) => leaf(r - w * 0.14, y + h * 0.17, h * 0.3, a, 0.2)), lift + 0.0064, 0, { part, thick: 0.003 }), card('#8fb6bd', [soft([[l + w * 0.5, y + h * 0.12], [l + w * 0.54, y + h * 0.2], [l + w * 0.76, y + h * 0.2], [l + w * 0.8, y + h * 0.12]], 3)], lift + 0.0068, 0, { part, thick: 0.003 }),
    card('#f2faf5', [[[l + w * 0.1, y + h * 0.2], [l + w * 0.18, y + h * 0.2], [l + w * 0.42, y + h * 0.94], [l + w * 0.34, y + h * 0.94]], [[l + w * 0.24, y + h * 0.2], [l + w * 0.27, y + h * 0.2], [l + w * 0.51, y + h * 0.94], [l + w * 0.48, y + h * 0.94]]], lift + 0.0104, 0, { part, thick: 0.0012 }),
    card(brass, [{ ring: rect(l - 0.006, y - 0.006, r + 0.006, y + h + 0.006), holes: [rect(l + 0.005, y + 0.005, x - 0.0025, y + h - 0.005), rect(x + 0.0025, y + 0.005, r - 0.005, y + h - 0.005)] }], lift + 0.013, 0, { part }), card(shift(brass, 0.1), [ajar ? [[l - 0.012, y + h + 0.012], [r + 0.01, y + h + 0.052], [r + 0.012, y + h + 0.062], [l - 0.012, y + h + 0.024]] : rect(l - 0.012, y + h + 0.004, r + 0.012, y + h + 0.016), ajar ? circle(x, y + h + 0.045, 0.009, 10) : circle(x, y + h + 0.021, 0.009, 10)], lift + 0.0185, 0, { part }),
  ];
};
/** What grows in a pot on the bench. */
const potted = (k: Tools, x: number, y: number, s: number, what: number, lift: number): Card[] => {
  const { d, card } = k;
  const part = `pot${x}`;
  const at = put(x, y, s);
  const clay = pick(d, ['#b8643f', '#c67a4e', '#a85a40']);
  const green = pick(d, ['#5b8a55', '#6f9a4e', '#4f7f5c']);
  const plant: Card[] =
    what === 0 ? [card(green, many(9, (_, t) => at(leaf(0, 0.34, 0.42, Math.PI * (0.06 + 0.88 * t), 0.24))), lift - 0.004, 0, { part }), card('#d8607a', many(7, (n) => at(circle(-0.3 + n * 0.1, 0.62 + 0.14 * Math.sin(n * 2.2), 0.075, 9))), lift, 0, { part }), card('#f3b8bd', many(7, (n) => at(circle(-0.3 + n * 0.1, 0.63 + 0.14 * Math.sin(n * 2.2), 0.03, 7))), lift + 0.005, 0, { part, thick: 0.002 })]
    : what === 1 ? [card('#5f8f62', [at(turned(0, 0.3, [[0.13, 0], [0.18, 0.16], [0.17, 0.42], [0.09, 0.56], [0.001, 0.6]], 1, 3)), at(ribbon(flow([[0.14, 0.5], [0.3, 0.52], [0.31, 0.72]], 4), 0.1, 0.08))], lift - 0.003, 0, { part }), card('#a9c98a', [-0.09, 0, 0.09].map((q) => at(ribbon([[q, 0.34], [q * 0.9, 0.8]], 0.018))), lift + 0.003, 0, { part, thick: 0.002 }), card('#e58a5a', [at(star(0, 0.92, 0.1, 7, 0.5))], lift + 0.003, 0, { part })]
    : what === 2 ? [card(shift(green, -0.05), many(13, (_, t) => at(frond(0, 0.33, 0.6, Math.PI * (0.05 + 0.9 * t), 0.09, 0.7))), lift - 0.004, 0, { part }), card(shift(green, 0.09), many(8, (_, t) => at(frond(0, 0.33, 0.46, Math.PI * (0.14 + 0.72 * t), 0.09, 0.7))), lift + 0.001, 0, { part })]
    : [card(green, [at(ribbon(flow([[0, 0.3], [0.04, 0.6], [-0.06, 0.95], [-0.2, 1.05]], 4), 0.022, 0.01)), at(leaf(0, 0.33, 0.36, 0.3, 0.2)), at(leaf(0, 0.33, 0.36, 2.8, 0.2)), at(leaf(0, 0.33, 0.3, 1.2, 0.2))], lift - 0.003, 0, { part }), card('#f3ead6', [[0.02, 0.68], [-0.02, 0.86], [-0.12, 1.0], [-0.24, 1.05]].flatMap(([a, b]) => [at(star(a, b, 0.1, 5, 0.6))]), lift + 0.002, 0, { part }), card('#b04a78', [[0.02, 0.68], [-0.02, 0.86], [-0.12, 1.0], [-0.24, 1.05]].map(([a, b]) => at(circle(a, b - 0.012, 0.03, 7))), lift + 0.0065, 0, { part, thick: 0.002 })];
  return [...plant, card(clay, [at(turned(0, 0, [[0.13, 0], [0.19, 0.28]]))], lift + 0.007, 0, { part }), card(shift(clay, 0.06), [at(box(0, 0.26, 0.44, 0.085)), at([[-0.12, 0.02], [-0.07, 0.02], [-0.1, 0.24], [-0.155, 0.24]])], lift + 0.0125, 0, { part, thick: 0.004 })];
};
const glasshouse = room('in a glasshouse or an orangery: a house of iron and glass, palms, orchids, benches with pots, glass cases in which something could live (they are empty: put a snake or a lizard in), a watering can; a botanist, a zoo, a forbidden talk among the leaves, a winter garden, heat', (k) => {
  const { d, mood, card, lit } = k;
  const [iron, brick] = pick(d, [['#eef0e6', '#a8614a'], ['#5f7f74', '#b06a50'], ['#dfe8e0', '#9a6a5a']] as const);
  const high: High = (x) => 0.72 + 0.58 * Math.sqrt(Math.max(0, 1 - (x / (HALF + 0.004)) ** 2));
  const bays = 9;
  const step = (2 * HALF - 0.02) / bays;
  const [doorL, doorR] = [-step * 1.5, step * 1.5];
  /** Every pane between the iron, the ones at the top cut to the round of the roof. */
  const cell = (l: number, r: number, b: number, t: number): Ring => { const roof = (x: number) => high(x) - 0.034; const top = line(6, (q) => { const x = r + (l - r) * q; return [x, Math.min(t, roof(x))] as [number, number]; }).filter(([, y]) => y > b + 0.012); return top.length > 2 ? [[top[top.length - 1][0], b], [top[0][0], b], ...top] : []; };
  const panes: Ring[] = [];
  for (let c = 0; c < bays; c++) {
    const [l, r] = [-HALF + 0.01 + c * step + 0.007, -HALF + 0.01 + (c + 1) * step - 0.007];
    const door = Math.abs(c - (bays - 1) / 2) <= 1;
    const half = (l + r) / 2;
    if (!door) for (const [b, t] of [[0.235, 0.44], [0.452, 0.68]]) panes.push(cell(l, half - 0.003, b, t), cell(half + 0.003, r, b, t));
    for (const [b, t] of [[0.74, 0.92], [0.934, 1.12], [1.134, 1.4]]) panes.push(cell(l, half - 0.003, b, t), cell(half + 0.003, r, b, t));
  }
  // The door: two leaves of glass, and over it a fan.
  const fan = many(7, (n): Ring => { const [a, b] = [(Math.PI * (n + 0.06)) / 7, (Math.PI * (n + 0.94)) / 7]; const [r0, r1] = [0.09, 0.215]; const at = (q: number, r: number): Point => [Math.cos(q) * r * 1.18, 0.5 + Math.sin(q) * r * 0.82]; return [at(a, r0), at(a, r1), at((a + b) / 2, r1), at(b, r1), at(b, r0)]; });
  const doors = [-1, 1].flatMap((q) => [rect(...(q < 0 ? [-0.245, 0.21, -0.135, 0.46] : [0.135, 0.21, 0.245, 0.46]) as [number, number, number, number]), rect(...(q < 0 ? [-0.121, 0.21, -0.012, 0.46] : [0.012, 0.21, 0.121, 0.46]) as [number, number, number, number])]);
  const holes = [...panes, ...fan, ...doors].filter((r) => r.length > 2);
  const [first, ...world] = k.outside({ sun: [[-0.44, 0.96], [0.42, 0.98]], half: 0.86, high: 1.02, from: 0.24 });
  const roof: Ring = [[-HALF, 0], [HALF, 0], ...line(40, (t) => { const x = HALF - 2 * HALF * t; return [x, high(x) - 0.012] as [number, number]; })];
  const bench = (l: number, r: number, y: number, lift: number): Card[] => [card('#4a5550', [...[l + 0.03, r - 0.03].map((x) => ribbon(flow([[x, y], [x - 0.012, y * 0.6], [x + 0.012, y * 0.3], [x, 0]], 4), 0.014)), ribbon(flow([[l + 0.03, y * 0.35], [(l + r) / 2, y * 0.75], [r - 0.03, y * 0.35]], 5), 0.009)], lift), card('#a98a62', [rect(l, y - 0.004, r, y + 0.018)], lift + 0.007), card('#c2a478', [rect(l, y + 0.012, r, y + 0.019), rect(l + 0.02, y * 0.3, r - 0.02, y * 0.3 + 0.012)], lift + 0.0125, 0, { thick: 0.003 })];
  const hanging = (x: number, y: number, lift: number): Card[] => { const part = `basket${x}`; const sway = { how: 'rock', far: 0.02, takes: 5.5, about: [x, high(x) - 0.03] as [number, number] } as const; return [card('#4a5550', [ribbon([[x, high(x) - 0.04], [x, y + 0.13]], 0.004), ribbon([[x, y + 0.13], [x - 0.07, y + 0.02]], 0.004), ribbon([[x, y + 0.13], [x + 0.07, y + 0.02]], 0.004)], lift, 0, { part, move: sway }), card('#5b8a55', [...many(9, (_, t) => frond(x + (t - 0.5) * 0.12, y + 0.02, between(d, 0.12, 0.2), Math.PI * (0.02 + 0.96 * t), 0.14, 1.1)), ...many(5, (n) => ribbon(flow([[x - 0.05 + n * 0.025, y], [x - 0.065 + n * 0.032, y - 0.08], [x - 0.05 + n * 0.026, y - 0.13 - (n % 2) * 0.05]], 3), 0.007, 0.003))], lift + 0.004, 0, { part, move: sway }), card('#8a6a48', [soft([[x - 0.075, y + 0.022], [x - 0.05, y - 0.035], [x, y - 0.05], [x + 0.05, y - 0.035], [x + 0.075, y + 0.022]], 4)], lift + 0.009, 0, { part, move: sway }), card('#e08a9a', many(9, (n) => circle(x - 0.08 + n * 0.02, y + 0.03 + 0.024 * Math.sin(n * 2.4), 0.0115, 8)), lift + 0.0125, 0, { part, move: sway, thick: 0.004 })]; };
  return {
    layers: [
      stand(-0.6, [{ ...first, shapes: [{ ring: roof }] }, ...world]),
      stand(-0.5, [
        card(iron, [{ ring: [[-HALF, 0], [HALF, 0], ...line(48, (t) => { const x = HALF - 2 * HALF * t; return [x, high(x)] as [number, number]; })], holes }], 0, 0.08, { high: 1.1 }),
        // Low walls of brick beside the door; iron posts, and arches that branch from them under the roof.
        ...[-1, 1].flatMap((q, n) => { const [l, r] = q < 0 ? [-HALF, doorL] : [doorR, HALF]; return [card(shift(brick, -0.07), [rect(l, 0, r, 0.2)], 0.0068 + n * 0.0001, 0.08, { thick: 0.004 }), card(brick, many(7 * 14, (m): Ring => { const [c, w] = [m % 14, Math.floor(m / 14)]; const x = l + c * 0.056 - (w % 2 ? 0.028 : 0); const [a, b] = [Math.max(l, x), Math.min(r, x + 0.051)]; return b - a > 0.012 ? rect(a, w * 0.028 + 0.003, b, w * 0.028 + 0.025) : []; }).filter((s) => s.length), 0.0108 + n * 0.0001, 0.08, { thick: 0.003 }), card(shift(iron, 0.02), [rect(l, 0.198, r, 0.222)], 0.0145 + n * 0.0001, 0.06)]; }),
        card(shift(iron, -0.09), many(bays - 1, (n) => -HALF + 0.01 + (n + 1) * step).flatMap((x) => { const t = high(x) - 0.03; return [rect(x - 0.0045, Math.abs(x) < step ? 0.72 : 0.2, x + 0.0045, t)]; }), 0.0072, 0.06, { thick: 0.004, high: 1.1 }), card(shift(iron, 0.04), [rect(-HALF, 0.688, HALF, 0.728), band(high, -0.03, 0.006, HALF)], 0.0125, 0.05, { high: 1.1 }), card(shift(iron, -0.1), many(37, (n) => circle(-0.9 + n * 0.05, 0.708, 0.0085, 8)), 0.0188, 0.05, { thick: 0.002 }),
        card(shift(iron, -0.03), [-3.5, -2.5, 2.5, 3.5].flatMap((m) => [-1, 1].map((q) => ribbon(many(12, (_, t): Point => { const a = t * 1.5 * Math.PI * 2 * 0.8; const r = 0.05 * (1 - t * 0.75); return [m * step + q * (0.008 + 0.05 - Math.cos(a) * r), 0.632 + Math.sin(a) * r * 0.9]; }), 0.0065, 0.004))), 0.013, 0.05, { thick: 0.003 }),
        // The door stands in its own frame; brass handles.
        card(shift(iron, 0.05), [{ ring: [[doorL, 0], [doorL + 0.026, 0], [doorL + 0.026, 0.49], ...line(20, (t) => [-Math.cos(t * Math.PI) * 0.257, 0.5 + Math.sin(t * Math.PI) * 0.18] as [number, number]), [doorR - 0.026, 0.49], [doorR - 0.026, 0], [doorR, 0], [doorR, 0.5], ...line(20, (t) => [Math.cos(t * Math.PI) * 0.285, 0.5 + Math.sin(t * Math.PI) * 0.205] as [number, number])] }, rect(-0.257, 0.478, 0.257, 0.5)], 0.0128, 0.04), card(shift(iron, -0.07), [rect(-0.0035, 0.02, 0.0035, 0.478), ...[-0.19, -0.066, 0.066, 0.19].map((x) => ({ ring: box(x, 0.035, 0.098, 0.14), holes: [box(x, 0.047, 0.076, 0.116)] })), ribbon(line(12, (t) => [-Math.cos(t * Math.PI) * 0.1, 0.5 + Math.sin(t * Math.PI) * 0.07] as [number, number]), 0.008)], 0.0125, 0.04, { thick: 0.004 }), card('#cf9f45', [ribbon([[-0.02, 0.26], [-0.02, 0.33]], 0.008), ribbon([[0.02, 0.26], [0.02, 0.33]], 0.008)], 0.0168, 0.03),
        // The ridge has a crest of iron lilies.
        card(shift(iron, -0.02), many(25, (n) => { const x = -0.78 + n * 0.065; const y = high(x) + 0.0; return [turned(x, y - 0.004, [[0.004, 0], [0.004, 0.012], [0.013, 0.024], [0.001, 0.045]], 1, 2)]; }).flat(), 0.0126, 0.06, { high: 1.2 }), card('#cf9f45', [turned(0, high(0), [[0.014, 0], [0.008, 0.014], [0.02, 0.034], [0.007, 0.054], [0.001, 0.09]], 1, 3)], 0.0185, 0.05),
      ]),
      stand(-0.4, [...palmTree(k, -0.66, 0.74, 0.34, 0.0, 0.05), ...palmTree(k, 0.72, 0.6, 0.3, 0.0, -0.06), ...hanging(-0.3, 0.86, 0.006), ...hanging(0.3, 0.88, 0.006),
        // Big leaves with holes in them, low in the corner.
        ...[[0.9, 0.0, 1], [-0.9, 0.0, -1]].flatMap(([x, y, q], n) => { const leaves = many(5, (_, t) => { const a = Math.PI / 2 + q * (0.1 + 1.15 * t); const long = 0.26 + 0.05 * Math.sin(t * 9); return { a, x: x + Math.cos(a) * long, y: y + 0.2 + Math.sin(a) * long * 0.8 - 0.05 * t }; }); return [card('#3f6b4a', leaves.map((l) => ribbon(flow([[x, y], [mid(x, l.x, 0.4), mid(y, l.y, 0.7)], [l.x, l.y]], 4), 0.008, 0.005)), 0.012 + n * 0.0002), card('#4f8a5a', leaves.map((l): Outline => { const at = (a: number, b: number): Point => { const [c, s] = [Math.cos(l.a - 0.5 * q), Math.sin(l.a - 0.5 * q)]; return [Math.max(-0.95, Math.min(0.95, l.x + (a * c - b * s) * 0.2)), l.y + (a * s + b * c) * 0.2]; }; return { ring: flow([[-0.12, 0], [-0.2, 0.3], [0.1, 0.46], [0.5, 0.38], [0.86, 0.02], [0.5, -0.36], [0.1, -0.46], [-0.2, -0.3]], 3, true).map(([a, b]) => at(a, b)), holes: [[0.12, 0.2], [0.42, 0.18], [0.12, -0.2], [0.42, -0.18]].map(([a, b]) => circle(a, b, 0.07, 8, 0.6).map(([u, v]) => at(u, v))) }; }), 0.018 + n * 0.0002)]; }),
      ]),
      stand(-0.3, [
        ...bench(-0.93, -0.5, 0.25, 0.0), ...potted(k, -0.86, 0.268, 0.2, 2, 0.008), ...potted(k, -0.745, 0.268, 0.155, 0, 0.0083), ...potted(k, -0.645, 0.268, 0.18, 3, 0.0086), ...potted(k, -0.55, 0.268, 0.14, 1, 0.0089), ...[-0.84, -0.77, -0.7, -0.6].map((x, n) => card(shift('#b8643f', n % 2 ? 0.05 : -0.03), [turned(x, 0.087, [[0.02, 0], [0.028, 0.045]]), box(x, 0.13, 0.064, 0.012)], 0.0135 + n * 0.0001)),
        ...bench(0.48, 0.93, 0.25, 0.0), ...glassCase(k, 0.6, 0.275, 0.2, 0.15, 0.008), ...glassCase(k, 0.825, 0.275, 0.185, 0.21, 0.0082, true), ...[0.56, 0.65].map((x, n) => card('#e9dcc0', [rect(x - 0.035, 0.09, x + 0.035, 0.09 + 0.04 + n * 0.02)], 0.0135)), card('#8a5a3c', [turned(0.8, 0.09, [[0.06, 0], [0.075, 0.05]])], 0.0135), card('#a9774c', [0.108, 0.124].map((y) => box(0.8, y, 0.146, 0.006)), 0.0195, 0, { thick: 0.002 }),
      ]),
      stand(0.43, [
        // A watering can, pots in a heap, a trowel, and a fern by the door.
        ...k.piece('can', -0.71, 0, 1, [['#5f8a86', 0.0, [ribbon(flow([[-0.05, 0.1], [-0.115, 0.11], [-0.11, 0.045], [-0.05, 0.03]], 4), 0.011), ribbon(flow([[-0.045, 0.115], [0, 0.18], [0.045, 0.115]], 4), 0.009)]], ['#5f8a86', 0.004, [ribbon([[0.045, 0.03], [0.15, 0.135]], 0.024, 0.014), turned(0, 0, [[0.062, 0], [0.058, 0.115]])]], ['#83aaa2', 0.0095, [box(0, 0.012, 0.128, 0.008), box(0, 0.098, 0.122, 0.01), [[0.136, 0.135], [0.15, 0.121], [0.182, 0.138], [0.153, 0.167]], ribbon([[-0.036, 0.026], [-0.034, 0.09]], 0.008)]], ['#3f625f', 0.0145, many(3, (n) => circle(0.163 + n * 0.005, 0.15 - n * 0.007, 0.0026, 6))]]),
        ...potted(k, -0.85, 0, 0.25, 2, 0.006),
        card('#a85a40', [turned(0.72, 0, [[0.036, 0], [0.048, 0.07]]), turned(0.83, 0, [[0.036, 0], [0.048, 0.07]])], 0.0, 0, { part: 'heap' }), card('#c67a4e', [box(0.72, 0.066, 0.112, 0.02), box(0.83, 0.066, 0.112, 0.02)], 0.0065, 0, { part: 'heap' }), card('#b8643f', [turned(0.775, 0.086, [[0.036, 0], [0.048, 0.066]])], 0.003, 0, { part: 'heap' }), card('#d08a5c', [box(0.775, 0.148, 0.112, 0.02), [[0.745, 0.094], [0.757, 0.094], [0.75, 0.142], [0.738, 0.142]]], 0.009, 0, { part: 'heap' }), card('#8f9a9c', [soft([[0.63, 0.004], [0.6, 0.022], [0.565, 0.018], [0.54, 0.004]], 3)], 0.004, 0, { part: 'trowel' }), card('#8a5a3c', [ribbon([[0.625, 0.014], [0.672, 0.03]], 0.013)], 0.008, 0, { part: 'trowel' }),
      ]),
    ],
    ground: k.ground('#c9b69a', 'octagons', { accent: '#8fa08a', on: [
      // The grating over the warm pipes, and the shadow of the iron.
      k.laid('#4f5b56', [[[-0.1, -0.5], [0.1, -0.5], [0.13, 0.7], [-0.13, 0.7]]]), k.laid('#7d8a82', many(26, (n) => { const z = -0.47 + n * 0.0455; const w = 0.092 + (z + 0.5) * 0.024; return [rect(-w, z, -0.006, z + 0.016), rect(0.006, z, w, z + 0.016)]; }).flat()),
      ...(['clear', 'wind'].includes(mood.weather) ? [k.laid(lit ? '#c3d2ff20' : '#fff6cc4a', many(5 * 4, (n): Ring => { const [c, r] = [(n % 5) - 2, Math.floor(n / 5)]; const z = -0.3 + r * 0.22; const x = c * 0.3 + r * 0.05; return [[x - 0.115, z], [x + 0.115, z], [x + 0.16, z + 0.185], [x - 0.07, z + 0.185]]; }))] : []),
      k.laid('#7fa05a', many(16, () => circle(between(d, -0.9, 0.9) || 0.5, between(d, -0.35, 0.6), between(d, 0.005, 0.012), 7, 0.6))),
    ] }),
    rows: { ...k.rows(0.66, 0.72), back: k.row(-0.2, 0.08, 0.24, [[-1, -0.5], [0.5, 1]]), middle: k.row(-0.02, 0.05, 0.3), front: k.row(0.26, 0, 0.36, [[-1, -0.52], [0.5, 1]]) },
    fire: lit ? k.burning([0, 0.6, -0.1], 0.5, '#ffd9a0') : undefined,
  };
});

// ---- Under the house ----

const cellar = room('in the cellar of a house: a rack full of bottles, jars and hams, a heap of coal under a small high window, barrels, wooden steps up to a door with light behind it; hiding from bombs or soldiers, something buried under the floor, wine, a child that is locked in, a secret still (for chains and bars take "dungeon")', (k) => {
  const { d, mood, card, glows } = k;
  const [stone, wood] = pick(d, [['#8a8078', '#7a5a40'], ['#7f8582', '#6f5240'], ['#947f70', '#74563e']] as const);
  const high: High = (x) => 0.98 - 0.03 * Math.cos(x * 5);
  const window = rect(-0.06, 0.7, 0.24, 0.87);
  const bright = mood.time === 'night' ? '#b9caf0' : blend(mood.low, '#fff3cf', 0.6);
  // Rough stones in rows, each with its own shape.
  const stones: Ring[][] = [[], [], []];
  for (let r = 0; r < 11; r++) for (let x = -HALF - between(d, 0, 0.1); x < HALF; ) {
    const w = between(d, 0.09, 0.19);
    const [l, t, b, u] = [Math.max(-HALF + 0.004, x + 0.005), Math.min(HALF - 0.004, x + w - 0.005), r * 0.088 + 0.006, (r + 1) * 0.088 - 0.004];
    if (t - l > 0.03 && u < high(x) - 0.012 && !(t > -0.13 && l < 0.31 && u > 0.64 && b < 0.93)) stones[Math.floor(d() * 3)].push(soft([[l, b + 0.012], [l + 0.014, b], [t - 0.012, b + 0.002], [t, b + 0.016], [t - 0.003, u - 0.012], [t - 0.016, u], [l + 0.012, u - 0.002], [l + 0.002, u - 0.014]], 2));
    x += w;
  }
  const shone = (r: Ring) => { const [l, b, u, t] = bounds(r); const [x, y] = [(l + u) / 2, (b + t) / 2]; const q = (0.8 - y) / 0.6; return y < 0.7 && y > 0.05 && x > -0.07 - 0.3 * q && x < 0.25 - 0.16 * q; };
  const RACK = [-0.92, 0.0, -0.44, 0.66] as const;
  const s = 0.08;
  const cells = many(6 * 8, (n) => ({ c: n % 6, r: Math.floor(n / 6) })).map(({ c, r }) => ({ x: RACK[0] + 0.04 + c * s, y: 0.05 + r * s, n: d() }));
  const jars: [number, number, string][] = [['#a8322d', 0.03, '0'], ['#cf8f3a', 0.034, '1'], ['#5f7f42', 0.028, '2'], ['#c9a050', 0.034, '3'], ['#7a3a55', 0.03, '4'], ['#d07a3e', 0.032, '5'], ['#8a9a50', 0.03, '6'], ['#b5472e', 0.033, '7']].map(([c, w, n]) => [+n, w, c] as [number, number, string]);
  const shelf = (y: number, from: number, all: [number, number, string][], lift: number): Card[] => all.flatMap(([n, w, c], m) => { const x = from + m * 0.083; const h = 0.07 + (n % 3) * 0.012; return [card(c, [turned(x, y + 0.004, [[w, 0], [w, h * 0.8], [w * 0.7, h]], 1, 2)], lift, 0, { thick: 0.004 }), card('#eadfc2', [turned(x, y + h - 0.002, [[w * 0.86, 0], [w * 0.95, 0.007], [w * 0.7, 0.02]], 1, 2), box(x, y + h * 0.28, w * 1.1, h * 0.26)], lift + 0.0045, 0, { thick: 0.003 }), card(shift(c, 0.16), [ribbon([[x - w * 0.66, y + 0.014], [x - w * 0.66, y + h * 0.7]], 0.006)], lift + 0.0047, 0, { thick: 0.002 })]; });
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[0.08, 0.86]], half: 0.3, high: 0.95, land: 'none', from: 0.6 }),
        // What one sees from down here: grass, and somebody's boots, or a wheel.
        card('#5f7f4c', many(26, (n) => { const x = -0.09 + n * 0.014; return [[x - 0.006, 0.66], [x + 0.006, 0.66], [x + between(d, -0.012, 0.012), 0.76 + between(d, -0.02, 0.03)]] as Ring; }), 0.03, 0.15)]),
      stand(-0.5, [
        ...k.wall({ high, colour: shift(stone, -0.12), holes: [window], pattern: 'none', far: 0.1 }), ...stones.map((r, n) => card(shift(stone, [0.0, 0.05, -0.05][n]), r.filter((q) => !shone(q)), 0.007 + n * 0.0002, 0.1, { thick: 0.0062, high: 1 })),
        // The light of the street falls down over the stones on to the coal.
        { ...card(stone, stones.flat().filter(shone), 0.0078, 0, { thick: 0.0062 }), tone: { top: blend(stone, bright, 0.82), low: blend(stone, bright, 0.3), high: 0.78, glow: mood.time === 'night' ? 0.42 : 0.62 }, shine: { at: [0.02, 0.6], wide: 0.62, much: 0.34, colour: bright } },
        card(shift(stone, 0.09), [[[-0.115, 0.655], [0.295, 0.655], [0.25, 0.7], [-0.07, 0.7]], [[-0.1, 0.91], [0.28, 0.91], [0.25, 0.87], [-0.07, 0.87]]], 0.014, 0.05), card('#33343a', [frame(window, 5, 1, 0.012, 0.012)], 0.0145, 0.03),
        // Damp, and a pipe that drips.
        card(shift(stone, -0.09), [soft([[0.34, 0.95], [0.32, 0.78], [0.38, 0.64], [0.43, 0.76], [0.46, 0.95]], 4)], 0.0145, 0.08, { thick: 0.002 }), card('#8a5a42', [ribbon(flow([[-0.93, 0.84], [-0.3, 0.84], [-0.18, 0.835]], 6), 0.026)], 0.018), card('#a9745a', [-0.8, -0.5, -0.24].map((x) => box(x, 0.822, 0.022, 0.036)), 0.0245),
        // The beams of the kitchen floor.
        card(shift(wood, -0.08), [rect(-HALF, 0.915, HALF, 0.99)], 0.026, 0, { high: 2 }), card(shift(wood, 0.02), many(9, (n) => box(-0.84 + n * 0.21, 0.875, 0.075, 0.078)), 0.033, 0, { high: 2 }), card(shift(wood, -0.12), many(9, (n) => ({ ring: circle(-0.84 + n * 0.21, 0.913, 0.022, 14), holes: [circle(-0.84 + n * 0.21, 0.913, 0.014, 12)] })), 0.0395, 0, { thick: 0.002 }),
        // Two hams, onions and a sausage on a hook.
        ...[[-0.315, 0.73, 1, '#9a4a3a'], [-0.21, 0.755, 0.8, '#a8553f']].flatMap(([x, y, q, c], n) => { const at = put(x as number, y as number, q as number); return [card('#3a3034', [at(ribbon([[0, 0.02], [0, 0.14]], 0.005))], 0.036, 0, { part: `ham${n}` }), card(c as string, [at(soft([[-0.018, 0.03], [0.018, 0.03], [0.03, -0.03], [0.062, -0.1], [0.035, -0.165], [-0.03, -0.165], [-0.058, -0.105], [-0.028, -0.03]], 4))], 0.04, 0, { part: `ham${n}` }), card('#e9d2b8', [at(soft([[-0.006, 0.01], [0.008, -0.04], [0.018, -0.1], [0.0, -0.15], [-0.04, -0.13], [-0.045, -0.09], [-0.02, -0.03]], 3))], 0.0465, 0, { part: `ham${n}`, thick: 0.002 })]; }),
      ]),
      stand(-0.4, [
        card('#2e2b32', [[[-0.4, 0], [0.38, 0], [0.31, 0.07], [0.24, 0.12], [0.17, 0.2], [0.1, 0.25], [0.02, 0.29], [-0.06, 0.255], [-0.12, 0.2], [-0.2, 0.15], [-0.28, 0.08]]], 0.004, 0, { part: 'coal' }), ...[['#45414b', 26], ['#5d5866', 15]].map(([c, n], q) => card(c as string, many(n as number, (): Ring => { const x = between(d, -0.3, 0.29); const top = 0.27 - 0.85 * Math.abs(x + 0.01); const y = between(d, 0.01, Math.max(0.03, top - 0.02)); const r = between(d, 0.014, 0.028) * (q ? 0.75 : 1); return [[x - r, y], [x - r * 0.3, y - r * 0.6], [x + r, y - r * 0.2], [x + r * 0.7, y + r * 0.7], [x - r * 0.4, y + r]].map(([a, b]) => [a, Math.max(0.002, b)] as const); }), 0.0105 + q * 0.005, 0, { part: 'coal' })),
        card('#8a6040', [ribbon([[0.04, 0.17], [0.2, 0.52]], 0.017), ribbon([[0.17, 0.527], [0.232, 0.5]], 0.017)], 0.022, 0, { part: 'shovel' }), card('#7d868c', [soft([[-0.012, 0.21], [0.078, 0.17], [0.045, 0.07], [-0.012, 0.055], [-0.05, 0.1]], 3)], 0.0225, 0, { part: 'shovel' }), card('#9aa3a8', [ribbon([[0.026, 0.165], [0.0, 0.09]], 0.008)], 0.029, 0, { part: 'shovel', thick: 0.002 }),
      ]),
      stand(-0.33, [
        // The rack: bottles lie in squares that stand on their points, some of them missing.
        card(shift(wood, -0.2), [rect(...RACK)], 0), card('#2b2a2f', cells.map(({ x, y }) => circle(x, y + s * 0.44, s * 0.33, 14)), 0.0055, 0, { thick: 0.002 }), ...[['#35563f', 0, 0.42], ['#4a3f2c', 0.42, 0.62], ['#5a2f38', 0.62, 0.82]].map(([c, a, b], n) => card(c as string, cells.filter((q) => q.n >= (a as number) && q.n < (b as number)).map(({ x, y }) => circle(x, y + s * 0.42, s * 0.29, 14)), 0.0082 + n * 0.0002)), card('#c9402f', cells.filter((q) => q.n < 0.4).map(({ x, y }) => circle(x, y + s * 0.42, s * 0.12, 10)), 0.0148, 0, { thick: 0.003 }), card('#d9b45a', cells.filter((q) => q.n >= 0.4 && q.n < 0.82).map(({ x, y }) => circle(x, y + s * 0.42, s * 0.12, 10)), 0.0149, 0, { thick: 0.003 }),
        card(wood, [...many(7, (n) => rect(RACK[0] + n * s - 0.006, 0, RACK[0] + n * s + 0.006, RACK[3])), ...many(9, (n) => rect(RACK[0], 0.042 + n * s - 0.012, RACK[2], 0.042 + n * s))], 0.0185), card(shift(wood, 0.08), [rect(RACK[0] - 0.012, RACK[3], RACK[2] + 0.012, RACK[3] + 0.022), ...many(9, (n) => rect(RACK[0], 0.042 + n * s - 0.004, RACK[2], 0.042 + n * s))], 0.0245, 0, { thick: 0.003 }),
        ...bottled(k, -0.82, RACK[3] + 0.022, 0.5, 0.012), ...shelf(RACK[3] + 0.018, -0.7, jars.slice(0, 3), 0.012),
      ]),
      stand(-0.24, [
        // Steps up into the light of the kitchen, and what stands under them.
        card(shift(stone, -0.03), [rect(0.7, 0.6, 0.93, 0.62)], 0), glows('#ffd68c', [rect(0.735, 0.6, 0.93, 0.95)], 0.0, [0.84, 0.75, 0.9, 0.55, '#ffcf8a'], { always: true, thick: 0.004 }), card(shift(wood, -0.03), [{ ring: rect(0.71, 0.6, 0.93, 0.98), holes: [rect(0.74, 0.6, 0.918, 0.95)] }], 0.0065), card(shift(wood, 0.05), [[[0.8, 0.6], [0.925, 0.6], [0.925, 0.95], [0.8, 0.935]]], 0.0125), card(shift(wood, -0.06), [[[0.815, 0.64], [0.905, 0.637], [0.905, 0.75], [0.815, 0.75]], [[0.815, 0.78], [0.905, 0.78], [0.905, 0.915], [0.815, 0.905]]], 0.0185, 0, { thick: 0.002 }), card('#cf9f45', [circle(0.816, 0.765, 0.0095, 10)], 0.0215),
        ...many(8, (n) => { const y = 0.6 - n * 0.075; const x = 0.79 - n * 0.055; return card(shift(wood, 0.09 - n * 0.006), [rect(x - 0.05, y - 0.014, Math.min(0.93, x + 0.12), y + 0.006)], 0.0145 + n * 0.0002); }), card(shift(wood, -0.05), [[[0.79, 0.6], [0.83, 0.6], [0.39, 0], [0.34, 0]]], 0.0215), card(shift(wood, 0.0), [ribbon([[0.38, 0.27], [0.79, 0.83]], 0.016), ribbon([[0.4, 0.05], [0.4, 0.3]], 0.016), ribbon([[0.6, 0.33], [0.6, 0.56]], 0.014)], 0.028),
        ...barrel(k, 0.83, 0, 0.19, 0.25, '#9a6e46', 0.0065), ...barrel(k, 0.67, 0, 0.15, 0.19, '#8a6040', 0.0225), card('#cf9f45', [box(0.67, 0.045, 0.012, 0.03), box(0.67, 0.07, 0.03, 0.008)], 0.036),
      ]),
      stand(0.43, [
        // Potatoes, a trap with its cheese, and the one who ate it.
        ...crate(k, -0.79, 0, 0.24, 0.1, '#a88058', 0.004), card('#b8925c', many(9, (n) => soft([[-0.89 + n * 0.024, 0.092], [-0.9 + n * 0.024, 0.115 + (n % 3) * 0.008], [-0.875 + n * 0.024, 0.128 + (n % 3) * 0.008], [-0.862 + n * 0.024, 0.11]], 3)), 0.0, 0, { part: 'potatoes' }), ...lantern(k, 0.8, 0, 0.21, 0.004, { wide: 0.9, much: 0.55 }),
        ...k.piece('mouse', 0.63, 0, 1, [['#8a8088', 0.002, [ribbon(flow([[0.03, 0.008], [0.06, 0.004], [0.085, 0.02], [0.1, 0.012]], 4), 0.005, 0.002), soft([[-0.05, 0.012], [-0.03, 0.036], [0.01, 0.044], [0.04, 0.022], [0.036, 0.002], [-0.03, 0.002]], 4)]], ['#a89da4', 0.007, [circle(-0.022, 0.04, 0.0135, 12)]], ['#26222a', 0.0075, [circle(-0.036, 0.022, 0.003, 7)]]]),
      ]),
    ],
    ground: k.ground(blend(stone, '#8a7a68', 0.4), 'flags', { on: [k.laid('#2e2b3270', [circle(-0.02, -0.36, 0.44, 40, 0.24), ...many(16, () => circle(between(d, -0.5, 0.5), between(d, -0.3, 0.05), between(d, 0.006, 0.018), 7, 0.7))]), k.laid('#ffd99a30', [[[0.45, -0.24], [0.9, -0.24], [0.4, 0.4], [0.05, 0.3]]]), k.laid(k.veil(0.12), [circle(0.42, 0.18, 0.09, 24, 0.42)])] }),
    rows: { ...k.rows(0.66, 0.6), back: k.row(-0.2, 0.08, 0.24, [[-1, -0.42], [0.36, 1]]), middle: k.row(-0.02, 0.05, 0.3), front: k.row(0.26, 0, 0.36, [[-1, -0.62], [0.54, 1]]) },
    falls: 'dust',
    fire: k.burning([0.7, 0.62, 0.0], 0.75, '#ffcf8f'),
    light: { dark: Math.max(0.7, mood.dark), much: mood.light.much * 0.5, soft: mood.light.soft * 0.75 },
  };
});

// ---- Where the dead lie ----

const mortuary = room('in a mortuary or a dissecting room: white tiles, a bank of steel drawers with one that stands open, a table with somebody under a sheet, an enamel lamp, a scale, cold light; a post-mortem, a body that has to be named, a forensic detective, medical students', (k) => {
  const { d, mood, card, glows, lit } = k;
  const [tile, trim, paint] = pick(d, [['#e3ebe6', '#4f7f7a', '#a9bdb4'], ['#e6ebee', '#4a6a80', '#a8b8c2'], ['#ece9dd', '#5f7f5c', '#b6bca4']] as const);
  const [steel, dark] = ['#aeb9bd', '#5c686e'];
  const window = rect(0.02, 0.66, 0.44, 0.92);
  const [cw, ch] = [0.0744, 0.062];
  const tiles = many(25 * 13, (n) => ({ c: n % 25, r: Math.floor(n / 25) })).map(({ c, r }) => rect(-HALF + 0.004 + c * cw, 0.006 + r * ch, -HALF - 0.002 + (c + 1) * cw, (r + 1) * ch)).filter((r) => { const [l, b, e, t] = bounds(r); return !(l < 0.46 && e > 0.0 && t > 0.64 && b < 0.94); });
  // Three by three doors, and behind one of them somebody waits.
  const door = many(9, (n) => { const [c, r] = [n % 3, Math.floor(n / 3)]; return { x: -0.8 + c * 0.187, y: 0.05 + r * 0.2, open: n === 5 }; });
  const [w, h] = [0.172, 0.185];
  const sheet = blend(trim, '#eaf2f4', 0.72);
  // Under the sheet, from the feet to the head.
  const body: Point[] = [[0.436, 0.305], [0.434, 0.37], [0.424, 0.412], [0.405, 0.428], [0.385, 0.408], [0.366, 0.365], [0.3, 0.352], [0.215, 0.366], [0.15, 0.362], [0.07, 0.378], [-0.01, 0.402], [-0.08, 0.404], [-0.128, 0.386], [-0.156, 0.352], [-0.17, 0.352], [-0.184, 0.388], [-0.212, 0.416], [-0.248, 0.414], [-0.275, 0.384], [-0.284, 0.34], [-0.288, 0.305]];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.16, 0.86], [0.34, 0.86]], half: 0.5, high: 1.0, from: 0.6, land: 'none' })),
      stand(-0.5, [
        ...k.wall({ high: 1.08, colour: paint, holes: [window], pattern: 'none' }), card(shift(tile, -0.12), [{ ring: rect(-HALF, 0, HALF, 0.812), holes: [] }].map(() => [[-HALF, 0], [HALF, 0], [HALF, 0.812], [0.46, 0.812], [0.46, 0.65], [0.0, 0.65], [0.0, 0.812], [-HALF, 0.812]] as Ring), 0.007, 0.08), card(tile, tiles.filter((_, n) => n % 7 !== 3), 0.0135, 0.08, { thick: 0.0045 }), card(shift(tile, -0.045), tiles.filter((_, n) => n % 7 === 3), 0.0136, 0.08, { thick: 0.0045 }),
        card(trim, [rect(-HALF, 0.806, 0.0, 0.83), rect(0.46, 0.806, HALF, 0.83), rect(-HALF, 0, HALF, 0.03)], 0.0148, 0.06), card(shift(paint, 0.08), [rect(-HALF, 1.04, HALF, 1.085)], 0.008, 0.06),
        // Glass one cannot look through, in an iron frame.
        { ...card('#dfeae8', [window], 0.001, 0.05), tone: { top: blend('#dfeae8', mood.low, 0.3), low: blend('#e9f1ee', mood.low, 0.12), high: 0.95, glow: mood.time === 'night' ? 0.32 : 0.75 } }, card('#eef2ec', [frame(window, 4, 2, 0.01, 0.022), box(0.23, 0.622, 0.5, 0.02)], 0.0205, 0.04),
        // A clock; pipes; a board with the numbers of the drawers.
        card('#f6f3e8', [circle(-0.12, 0.93, 0.062, 28)], 0.0148, 0.04), card(dark, [{ ring: circle(-0.12, 0.93, 0.072, 30), holes: [circle(-0.12, 0.93, 0.059, 28)] }, ribbon([[-0.12, 0.93], [-0.12, 0.977]], 0.006, 0.003), ribbon([[-0.12, 0.93], [-0.153, 0.915]], 0.007, 0.004), ...many(12, (n) => circle(-0.12 + 0.049 * Math.cos((n * Math.PI) / 6), 0.93 + 0.049 * Math.sin((n * Math.PI) / 6), 0.0028, 5))], 0.021, 0.04, { thick: 0.003 }), card(steel, [ribbon(flow([[0.93, 0.93], [0.6, 0.93], [0.56, 0.9], [0.56, 0.5]], 6), 0.018), box(0.7, 0.914, 0.02, 0.032), box(0.85, 0.914, 0.02, 0.032)], 0.0215, 0.03),
      ]),
      stand(-0.42, [
        // The drawers.
        card(shift(steel, -0.07), [rect(-0.905, 0, -0.33, 0.68)], 0), card(dark, door.filter((q) => q.open).map(({ x, y }) => box(x, y + 0.006, w - 0.012, h - 0.012)), 0.0062, 0, { thick: 0.002 }), card(steel, door.filter((q) => !q.open).map(({ x, y }) => box(x, y, w, h)), 0.0068), card(shift(steel, 0.09), [...door.filter((q) => !q.open).flatMap(({ x, y }) => [box(x, y + h - 0.012, w - 0.012, 0.006), ribbon([[x - w * 0.36, y + 0.03], [x - w * 0.1, y + h - 0.03]], 0.008), ribbon([[x - w * 0.24, y + 0.03], [x + 0.02 * 1, y + h - 0.03]], 0.004)]), rect(-0.92, 0.676, -0.315, 0.7)], 0.0132, 0, { thick: 0.002 }),
        card('#f6f3e8', door.filter((q) => !q.open).map(({ x, y }) => box(x + 0.014, y + h * 0.62, 0.056, 0.032)), 0.0136, 0, { thick: 0.003 }), card(dark, door.filter((q) => !q.open).flatMap(({ x, y }, n) => [box(x + 0.014, y + h * 0.62 + 0.019, 0.036, 0.004), box(x + 0.008, y + h * 0.62 + 0.009, 0.024, 0.004), box(x - 0.052, y + h * 0.5, 0.02, 0.05), ...(n % 2 ? [] : []), box(x - w * 0.47, y + 0.03, 0.01, 0.02), box(x - w * 0.47, y + h - 0.05, 0.01, 0.02)]), 0.017, 0, { thick: 0.003 }), card('#dfe6e6', door.filter((q) => !q.open).map(({ x, y }) => ribbon([[x - 0.052, y + h * 0.66], [x - 0.052, y + h * 0.36]], 0.012, 0.009)), 0.0202, 0, { thick: 0.004 }),
        // The one that is open: a door that stands aside, two feet under a cloth, and a label on a toe.
        ...door.filter((q) => q.open).flatMap(({ x, y }): Card[] => [card(steel, [[[x + w * 0.5, y], [x + w * 0.86, y - 0.012], [x + w * 0.86, y + h + 0.012], [x + w * 0.5, y + h]]], 0.0165), card(shift(steel, 0.09), [[[x + w * 0.56, y + 0.016], [x + w * 0.8, y + 0.008], [x + w * 0.8, y + h - 0.008], [x + w * 0.56, y + h - 0.016]]], 0.0225, 0, { thick: 0.002 }), card(shift(steel, 0.03), [box(x, y + 0.012, w - 0.02, 0.018)], 0.009), card('#d9b89a', [-0.026, 0.024].flatMap((q) => [soft([[x + q - 0.017, y + 0.03], [x + q - 0.02, y + 0.075], [x + q, y + 0.1], [x + q + 0.02, y + 0.075], [x + q + 0.017, y + 0.03]], 3), ...many(4, (n) => circle(x + q - 0.014 + n * 0.0095, y + 0.099 - Math.abs(n - 1) * 0.003, 0.006, 8))]), 0.0092), card(sheet, [[...bows(x - w * 0.45, x + w * 0.45, y + 0.034, y + 0.05, 4, 0.01)]], 0.0152, 0, { thick: 0.003 }), card('#f0dca0', [[[x + 0.036, y + 0.092], [x + 0.052, y + 0.084], [x + 0.058, y + 0.05], [x + 0.04, y + 0.048]]], 0.0153, 0, { thick: 0.003 })]),
      ]),
      stand(-0.33, [
        // A basin with a hose, and over it the scale.
        card(shift(tile, -0.05), [turned(0.74, 0, [[0.07, 0], [0.05, 0.03], [0.042, 0.26], [0.09, 0.3]], 1, 3)], 0.0), card('#f3f6f2', [soft([[0.57, 0.4], [0.585, 0.33], [0.65, 0.295], [0.83, 0.295], [0.895, 0.33], [0.91, 0.4]], 4), rect(0.555, 0.388, 0.925, 0.414)], 0.0062), card(steel, [ribbon(flow([[0.74, 0.41], [0.74, 0.5], [0.76, 0.52], [0.785, 0.505], [0.787, 0.48]], 4), 0.014), box(0.67, 0.41, 0.012, 0.036), box(0.67, 0.446, 0.046, 0.009), box(0.83, 0.41, 0.012, 0.036), box(0.83, 0.446, 0.046, 0.009)], 0.0), card('#8a4a42', [ribbon(flow([[0.6, 0.4], [0.585, 0.3], [0.6, 0.18], [0.66, 0.13], [0.62, 0.08], [0.55, 0.12]], 5), 0.012)], 0.013),
        card(steel, [ribbon([[0.74, 0.92], [0.74, 0.84]], 0.007), circle(0.74, 0.79, 0.056, 28), ...[-1, 1].map((q) => ribbon([[0.74, 0.735], [0.74 + q * 0.08, 0.62]], 0.004)), soft([[0.65, 0.625], [0.67, 0.585], [0.74, 0.57], [0.81, 0.585], [0.83, 0.625]], 4)], 0.002, 0, { part: 'scale' }), card('#f6f3e8', [circle(0.74, 0.79, 0.045, 26)], 0.0082, 0, { part: 'scale', thick: 0.003 }), card('#b5432f', [ribbon([[0.74, 0.79], [0.715, 0.822]], 0.007, 0.003), circle(0.74, 0.79, 0.006, 8)], 0.0145, 0, { part: 'scale', thick: 0.002 }), card(dark, many(9, (n) => { const a = Math.PI * (1.3 - (n * 1.6) / 8); return circle(0.74 + 0.036 * Math.cos(a), 0.79 + 0.036 * Math.sin(a), 0.0026, 5); }), 0.0115, 0, { part: 'scale', thick: 0.002 }),
      ]),
      stand(-0.3, [
        // The table on its one foot, and somebody under a sheet.
        card(shift(tile, -0.08), [turned(0.07, 0, [[0.16, 0], [0.155, 0.02], [0.07, 0.04], [0.05, 0.1], [0.05, 0.2], [0.1, 0.25]], 1, 3)], 0.0, 0, { part: 'table' }), card('#f3f6f2', [[[-0.32, 0.282], [-0.27, 0.243], [0.41, 0.243], [0.46, 0.282]], [[-0.345, 0.278], [0.485, 0.278], [0.49, 0.284], [0.49, 0.304], [0.485, 0.31], [-0.345, 0.31], [-0.35, 0.304], [-0.35, 0.284]]], 0.0065, 0, { part: 'table' }),
        card(sheet, [[...flow(body, 4), [-0.285, 0.3], ...line(40, (t) => [-0.292 + 0.73 * t, 0.2 - 0.01 * Math.abs(Math.sin(t * Math.PI * 9)) + 0.01 * Math.sin(t * 5)] as [number, number])]], 0.0135, 0, { part: 'table' }), card(shift(sheet, -0.1), [...[[-0.235, 0.09], [-0.12, 0.11], [0.0, 0.1], [0.12, 0.11], [0.235, 0.1], [0.335, 0.11], [0.41, 0.1]].map(([x, l]) => ribbon(flow([[x, 0.312], [x + 0.008, 0.312 - l * 0.5], [x - 0.003, 0.312 - l]], 3), 0.004, 0.009)), ribbon(flow([[-0.163, 0.35], [-0.168, 0.325], [-0.15, 0.31]], 3), 0.008, 0.003), ribbon(flow([[-0.05, 0.36], [0.06, 0.338], [0.17, 0.335], [0.33, 0.325]], 5), 0.007, 0.002), ribbon(flow([[0.372, 0.36], [0.38, 0.335], [0.4, 0.318]], 3), 0.007, 0.002)], 0.02, 0, { part: 'table', thick: 0.003 }), card('#ffffff', [ribbon(flow([[-0.268, 0.375], [-0.24, 0.404], [-0.208, 0.405]], 4), 0.007, 0.003), ribbon(flow([[-0.11, 0.386], [-0.04, 0.396], [0.05, 0.376], [0.13, 0.355]], 4), 0.007, 0.003), ribbon(flow([[0.39, 0.398], [0.408, 0.418], [0.42, 0.4]], 3), 0.007, 0.003), ribbon(line(24, (t) => [-0.285 + 0.715 * t, 0.216 + 0.01 * Math.sin(t * 5)] as [number, number]), 0.004)], 0.0202, 0, { part: 'table', thick: 0.003 }),
      ]),
      stand(-0.24, [
        // The lamp of white enamel that can be pulled down over the table.
        card(dark, [ribbon([[0.07, 1.1], [0.07, 0.83]], 0.008), box(0.07, 1.075, 0.07, 0.022)], 0.0, 0, { part: 'lamp' }), glows('#f1fbff', [soft([[-0.055, 0.722], [0.07, 0.69], [0.195, 0.722], [0.07, 0.735]], 3)], 0.0045, [0.07, 0.66, 1.25, 0.6, '#d9f0ff'], { always: true, part: 'lamp', tone: { top: '#f1fbff', glow: 1.1 } }), card(trim, [turned(0.07, 0.722, [[0.142, 0], [0.13, 0.026], [0.07, 0.066], [0.03, 0.078], [0.026, 0.11], [0.012, 0.115]], 1, 2)], 0.008, 0, { part: 'lamp' }), card(shift(trim, 0.14), [ribbon(flow([[-0.045, 0.75], [0.0, 0.778], [0.04, 0.795]], 3), 0.008, 0.003), box(0.07, 0.718, 0.288, 0.009)], 0.0145, 0, { part: 'lamp', thick: 0.003 }),
        // A white coat on its hook.
        ...k.piece('coat', -0.9 + 0.045, 0.92, 0.34, [['#dfe5e2', 0.0, [soft([[-0.13, -0.09], [-0.19, -0.3], [-0.2, -0.62], [-0.15, -0.64], [-0.12, -0.3]], 3), soft([[0.13, -0.09], [0.19, -0.3], [0.21, -0.6], [0.16, -0.63], [0.12, -0.3]], 3)]], ['#f3f5f1', 0.006, [[[-0.04, 0], [0.04, 0], [0.13, -0.07], [0.15, -0.95], [0.02, -0.97], [-0.15, -0.95], [-0.13, -0.07]]]], ['#c9d2cf', 0.0125, [ribbon([[0, -0.2], [0.004, -0.95]], 0.012), ribbon([[-0.045, 0], [0, -0.2]], 0.014), ribbon([[0.045, 0], [0, -0.2]], 0.014), box(-0.075, -0.62, 0.085, 0.014), box(0.075, -0.62, 0.085, 0.014)]], ['#b5432f', 0.0128, [box(0.07, -0.33, 0.014, 0.07)]]]),
      ]),
      stand(0.43, [
        // A trolley with what one needs, and an enamel pail.
        card(steel, [rect(0.65, 0.03, 0.66, 0.19), rect(0.9, 0.03, 0.91, 0.19), rect(0.65, 0.085, 0.91, 0.096), circle(0.66, 0.016, 0.015, 12), circle(0.9, 0.016, 0.015, 12)], 0.0, 0, { part: 'trolley' }), card(shift(steel, 0.1), [rect(0.635, 0.182, 0.925, 0.2)], 0.0062, 0, { part: 'trolley' }), card('#6a4a34', [turned(0.86, 0.2, [[0.023, 0], [0.023, 0.05], [0.009, 0.062], [0.009, 0.08]], 1, 2)], 0.0, 0, { part: 'trolley' }), card('#5f8f9a', [turned(0.81, 0.2, [[0.018, 0], [0.018, 0.034], [0.008, 0.043], [0.008, 0.056]], 1, 2)], 0.0002, 0, { part: 'trolley' }), card('#f3ead6', [box(0.86, 0.21, 0.034, 0.026)], 0.006, 0, { part: 'trolley', thick: 0.002 }), card('#dfe6e6', [ribbon([[0.65, 0.206], [0.77, 0.206]], 0.007, 0.003), ribbon([[0.665, 0.216], [0.75, 0.214]], 0.006, 0.003)], 0.003, 0, { part: 'trolley' }), card('#f3f6f2', [turned(0.72, 0.096, [[0.03, 0], [0.042, 0.032]]), box(0.84, 0.096, 0.07, 0.02)], 0.0062, 0, { part: 'trolley' }),
        card('#f3f6f2', [turned(-0.8, 0, [[0.055, 0], [0.07, 0.11]])], 0.004, 0, { part: 'pail' }), card(trim, [box(-0.8, 0.104, 0.152, 0.011), box(-0.8, 0.0, 0.114, 0.008)], 0.0105, 0, { part: 'pail' }), card(dark, [ribbon(flow([[-0.87, 0.106], [-0.86, 0.06], [-0.8, 0.036], [-0.74, 0.06], [-0.73, 0.106]], 4), 0.006)], 0.0108, 0, { part: 'pail', thick: 0.003 }), card('#cfe0de', [soft([[-0.9, 0.0], [-0.92, 0.01], [-0.88, 0.024], [-0.85, 0.012], [-0.855, 0.0]], 3)], 0.0, 0, { part: 'cloth' }),
      ]),
    ],
    ground: k.ground('#cfd6d0', 'chequer', { accent: shift(trim, 0.1), on: [k.laid('#6a767a', [circle(0.03, 0.18, 0.055, 26, 0.7)]), k.laid('#2f383c', [...many(5, (n) => rect(0.03 - 0.034, 0.156 + n * 0.0115, 0.03 + 0.034, 0.1605 + n * 0.0115))]), k.laid('#eefaff40', [circle(0.06, 0.02, 0.46, 44, 0.55), circle(0.06, 0.02, 0.3, 40, 0.55)])] }),
    rows: { ...k.rows(0.7, 0.66), back: k.row(-0.2, 0.08, 0.24, [[-1, -0.6], [-0.3, 0.46], [0.6, 1]]), middle: k.row(-0.02, 0.05, 0.3), front: k.row(0.26, 0, 0.36, [[-1, -0.66], [0.58, 1]]) },
    fire: k.burning([0.06, 0.62, 0.02], lit ? 0.9 : 0.6, '#d5ecff'),
    light: { dark: Math.max(0.55, mood.dark), much: mood.light.much * 0.75 },
  };
});

// ---- The stairs of a block of flats ----

const stairwell = room('on the stairs of a block of flats: flights that go round and up into the dark, a banister, doors with a bell and a number, letter boxes, one bare bulb; coming home at night, neighbours who listen, a man who goes up with an axe under his coat (Crime and Punishment), the police at six in the morning', (k) => {
  const { d, mood, card, glows } = k;
  const [paint, wash, wood, doorC] = pick(d, [['#5f7f6c', '#d9cda8', '#6b4632', '#7a3a34'], ['#5d7088', '#d6cdb8', '#5c4436', '#4a5f3f'], ['#8a5a48', '#d9c8a4', '#4f3f3a', '#2f5563']] as const);
  const stone = '#a39a90';
  const high = 1.36;
  const B = 0.45; // the first landing
  const C = 0.9; // the second
  const DADO = 0.27;
  /** Steps from here to there, seen from the side; what is under them, and the rail beside them. */
  const flight = (x0: number, y0: number, x1: number, y1: number, n: number, lift: number, part: string): Card[] => {
    const [w, h] = [(x1 - x0) / n, (y1 - y0) / n];
    const up: Point[] = many(n, (m): Point[] => [[x0 + m * w, y0 + m * h], [x0 + m * w, y0 + (m + 1) * h], [x0 + (m + 1) * w, y0 + (m + 1) * h]]).flat();
    const thick = 0.052;
    const rail = 0.2;
    const at = (t: number, off: number): Point => [mid(x0, x1, t), mid(y0, y1, t) + h * 0.5 + off];
    return [
      card(shift(stone, -0.12), [[...up, [x1, y1 - thick - h], [x0 + w * 0.8, Math.max(0, y0 - thick)], [x0, y0]]], lift, 0, { part, high: 1.2 }), card(shift(stone, 0.05), many(n, (m) => { const a = x0 + m * w; return rect(Math.min(a, a + w) - 0.007, y0 + (m + 1) * h - 0.0115, Math.max(a, a + w) + 0.007, y0 + (m + 1) * h + 0.003); }), lift + 0.0065, 0, { part, thick: 0.004, high: 1.2 }),
      card('#2f3036', many(n * 2, (m) => { const [a, b] = at((m + 0.5) / (n * 2), 0); return rect(a - 0.0032, b - 0.012, a + 0.0032, b + rail); }).concat(many(n, (m) => { const [a, b] = at((m + 0.5) / n, rail * 0.55); return circle(a, b, 0.012, 10); })), lift + 0.0105, 0, { part, thick: 0.004, high: 1.2 }), card(wood, [ribbon([at(-0.02, rail), at(1.02, rail)], 0.02)], lift + 0.0148, 0, { part, high: 1.2 }), card(shift(wood, 0.1), [ribbon([at(-0.02, rail + 0.006), at(1.02, rail + 0.006)], 0.005)], lift + 0.0212, 0, { part, thick: 0.002, high: 1.2 }),
    ];
  };
  const landing = (l: number, r: number, y: number, lift: number): Card[] => [card(shift(stone, -0.15), [rect(l, y - 0.05, r, y - 0.006)], lift, 0, { high: 1.2 }), card(shift(stone, 0.05), [rect(l - 0.006, y - 0.0115, r + 0.006, y + 0.003)], lift + 0.0065, 0, { high: 1.2, thick: 0.004 })];
  const railAt = (l: number, r: number, y: number, lift: number): Card[] => [card('#2f3036', many(Math.round((r - l) / 0.034), (n, t) => rect(mid(l, r, t) - 0.0032 + n * 0, y, mid(l, r, t) + 0.0032, y + 0.2)), lift, 0, { thick: 0.004, high: 1.2 }), card(wood, [rect(l - 0.008, y + 0.19, r + 0.008, y + 0.21)], lift + 0.0045, 0, { high: 1.2 })];
  const newel = (x: number, y: number, h: number, lift: number): Card[] => [card(wood, [turned(x, y, [[0.017, 0], [0.017, 0.05], [0.011, 0.06], [0.013, h * 0.5], [0.011, h - 0.05], [0.018, h - 0.04], [0.018, h - 0.02], [0.011, h - 0.012]]), circle(x, y + h + 0.004, 0.0195, 16)], lift, 0, { high: 1.2 }), card(shift(wood, 0.12), [circle(x - 0.005, y + h + 0.01, 0.0065, 8)], lift + 0.0063, 0, { thick: 0.002 })];
  /** The door of a flat: panels, a brass number, a bell, a slot for letters; `open` lets a strip of light out. */
  const flat = (x: number, y: number, s: number, lift: number, number: number, light = false): Card[] => {
    const at = (r: Ring) => moved(r, x, y, s);
    const [w, h] = [0.22, 0.46];
    const part = `door${x}${y}`;
    return [
      card(shift(wash, -0.2), [at(rect(-w / 2 - 0.03, 0, w / 2 + 0.03, h + 0.034))], lift, 0.05, { part }), ...(light ? [glows('#ffcf7c', [at(rect(-w / 2, 0, w / 2, h))], lift + 0.002, [x, y + 0.1, 0.55, 0.45], { always: true, part })] : []), card(doorC, [at(light ? [[-w / 2 + 0.035, 0.002], [w / 2, 0.0], [w / 2, h], [-w / 2 + 0.035, h - 0.008]] : rect(-w / 2, 0.0, w / 2, h))], lift + 0.0068, 0.03, { part }), card(shift(doorC, -0.07), [[-0.045, 0.05, 0.13], [0.048, 0.05, 0.13], [-0.045, 0.235, 0.19], [0.048, 0.235, 0.19]].map(([a, b, c]) => at(box(a + (light ? 0.017 : 0), b, 0.066, c))), lift + 0.0132, 0.03, { part, thick: 0.002 }), card('#cf9f45', [at(box(0.0, 0.195, 0.064, 0.02)), at(circle(-0.078 + (light ? 0.03 : 0), 0.22, 0.0105, 10)), at(circle(0.0, 0.34, 0.006, 8)), at(rect(-w / 2 - 0.062, 0.24, -w / 2 - 0.042, 0.27))], lift + 0.0165, 0.02, { part, thick: 0.004 }),
      card('#f3e3b0', k.read(number === 1 ? [at(ribbon([[0, 0.365], [0, 0.4]], 0.007))] : number === 2 ? [at(ribbon(flow([[-0.01, 0.392], [0.0, 0.402], [0.01, 0.391], [-0.01, 0.366], [0.012, 0.366]], 3), 0.006))] : [at(ribbon(flow([[-0.01, 0.4], [0.008, 0.396], [0.0, 0.384], [0.011, 0.373], [-0.01, 0.367]], 3), 0.006))], x), lift + 0.0166, 0.02, { part, thick: 0.003 }), card(shift(wash, -0.08), [at(box(0, -0.004, w + 0.075, 0.012))], lift + 0.0166, 0, { part }),
    ];
  };
  const bulb: Point = [-0.02, 0.8];
  const sway = { how: 'rock', far: 0.02, takes: 4.5, about: [bulb[0], high - 0.02] as [number, number] } as const;
  const top = rect(0.5, 0.99, 0.72, 1.24);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.58, 1.17], [0.64, 1.17]], half: 0.86, high: 1.28, from: 0.9, land: 'town' })),
      stand(-0.5, [
        ...k.wall({ high, colour: wash, holes: [top], pattern: 'none', far: 0.12 }),
        // Oil paint as high as one's shoulder, on every floor, with a line over it; damp and scratches.
        card(paint, [rect(-HALF, 0, HALF, DADO + 0.05), { ring: [[-HALF, C], [-0.25, C], [-0.25, C + DADO], [-HALF, C + DADO]] }, { ring: [[0.6, B], [HALF, B], [HALF, B + DADO], [0.6, B + DADO]] }], 0.0065, 0.1, { high: 1.2 }), card(shift(paint, -0.12), [rect(-HALF, DADO + 0.05, HALF, DADO + 0.058), rect(-HALF, C + DADO, -0.25, C + DADO + 0.008), rect(0.6, B + DADO, HALF, B + DADO + 0.008)], 0.007, 0.1, { high: 1.2 }), card(shift(paint, 0.07), [soft([[-0.1, 0.06], [-0.04, 0.05], [0.02, 0.09], [-0.03, 0.14], [-0.1, 0.12]], 3), soft([[0.86, B + 0.05], [0.92, B + 0.06], [0.91, B + 0.15], [0.87, B + 0.13]], 3)], 0.0128, 0.1, { thick: 0.002 }),
        card(shift(wash, -0.14), [...crack(d, -0.2, 0.74, 0.34, -1.2), ...crack(d, 0.3, 1.24, 0.3, -2.0), ...crack(d, 0.84, 0.98, 0.24, -1.4)].filter((r) => r.length > 2), 0.0068, 0.1, { thick: 0.002, high: 1.2 }),
        card('#cbbd9f', [frame(top, 2, 2, 0.01, 0.018), box(0.61, 0.962, 0.28, 0.018)], 0.0135, 0.05, { high: 1.2 }),
        ...flat(-0.74, C, 0.88, 0.0135, 3), ...flat(-0.46, C, 0.88, 0.0137, 2, true), ...flat(-0.72, 0, 1, 0.0139, 1),
        // The letter boxes: one of them has not been emptied for weeks.
        card(shift(wood, -0.05), [rect(-0.51, 0.3, -0.27, 0.52)], 0.0135), card('#8d9a9c', many(6, (n) => box(-0.47 + (n % 3) * 0.0795, 0.312 + Math.floor(n / 3) * 0.102, 0.07, 0.092)), 0.02), card('#4f5a5e', many(6, (n) => box(-0.47 + (n % 3) * 0.0795, 0.312 + Math.floor(n / 3) * 0.102 + 0.066, 0.046, 0.007)).concat(many(6, (n) => circle(-0.47 + (n % 3) * 0.0795, 0.312 + Math.floor(n / 3) * 0.102 + 0.022, 0.005, 7))), 0.0265, 0, { thick: 0.002 }), card('#f3ead6', [[[-0.334, 0.478], [-0.292, 0.482], [-0.297, 0.52], [-0.34, 0.514]], [[-0.326, 0.48], [-0.284, 0.478], [-0.282, 0.512], [-0.324, 0.514]], [[-0.415, 0.382], [-0.376, 0.378], [-0.374, 0.4], [-0.413, 0.404]]], 0.0268, 0, { thick: 0.002 }),
        card(shift(wash, -0.25), [band(() => high, -0.03, 0, HALF)], 0.0135, 0, { high: 1.6 }),
      ]),
      stand(-0.42, [...landing(-HALF, -0.24, C, 0.0), ...flight(0.62, B, -0.25, C, 11, 0.0002, 'second'), ...railAt(-0.92, -0.27, C, 0.0105), ...newel(-0.25, C, 0.25, 0.016)]),
      stand(-0.33, [
        ...landing(0.6, HALF, B, 0.0), card(shift(stone, -0.22), [rect(0.6, 0, 0.93, B - 0.045)], 0.0001), ...flight(-0.05, 0, 0.62, B, 11, 0.0015, 'first'), ...railAt(0.64, 0.92, B, 0.0105), ...newel(0.625, B, 0.25, 0.0175), ...newel(-0.075, 0, 0.27, 0.0175),
        // Under the first flight: a little door, and a pram that nobody carries up.
        card(shift(wood, 0.05), [[[0.4, 0], [0.56, 0], [0.56, 0.3], [0.4, 0.21]]], 0.0085), card(shift(wood, -0.06), [ribbon([[0.413, 0.02], [0.413, 0.2]], 0.005), ribbon([[0.48, 0.01], [0.48, 0.25]], 0.005), ribbon([[0.545, 0.01], [0.545, 0.285]], 0.005)], 0.0148, 0, { thick: 0.002 }), card('#cf9f45', [circle(0.425, 0.12, 0.008, 9)], 0.0165),
      ]),
      stand(-0.27, [
        card('#26262b', [circle(0.68, 0.035, 0.034, 20), circle(0.86, 0.035, 0.034, 20)], 0.0, 0, { part: 'pram' }), card('#8d9a9c', [{ ring: circle(0.68, 0.035, 0.034, 22), holes: [circle(0.68, 0.035, 0.026, 20)] }, { ring: circle(0.86, 0.035, 0.034, 22), holes: [circle(0.86, 0.035, 0.026, 20)] }, circle(0.68, 0.035, 0.007, 8), circle(0.86, 0.035, 0.007, 8), ribbon(flow([[0.68, 0.035], [0.72, 0.09], [0.82, 0.09], [0.86, 0.035]], 4), 0.007), ribbon(flow([[0.65, 0.17], [0.6, 0.21], [0.575, 0.235]], 4), 0.009)], 0.0062, 0, { part: 'pram', thick: 0.004 }), card('#2f4a60', [[...flow([[0.64, 0.175], [0.65, 0.12], [0.7, 0.09], [0.84, 0.09], [0.89, 0.12], [0.9, 0.175]], 4), [0.9, 0.18], [0.64, 0.18]]], 0.0105, 0, { part: 'pram' }), card('#3d5d76', [[[0.78, 0.18], ...line(14, (t) => [0.78 + 0.13 * Math.sin((t * Math.PI) / 2), 0.18 + 0.13 * Math.cos((t * Math.PI) / 2 - 0.0) * (1 - 0.0)] as [number, number]).filter(([, y]) => y >= 0.18)]], 0.0085, 0, { part: 'pram' }), card('#f3ead6', [rect(0.645, 0.172, 0.79, 0.184)], 0.0168, 0, { part: 'pram' }), card('#5f8099', [0.25, 0.5, 0.75].map((t) => ribbon([[0.785, 0.183], [0.78 + 0.125 * Math.sin((t * Math.PI) / 2), 0.18 + 0.125 * Math.cos((t * Math.PI) / 2)]], 0.004)), 0.0148, 0, { part: 'pram', thick: 0.002 }),
      ]),
      stand(-0.2, [
        // The one bulb, on its wire, all the way down the well.
        card('#2b2a2f', [ribbon([[bulb[0], high - 0.02], [bulb[0], bulb[1] + 0.055]], 0.005), turned(bulb[0], bulb[1] + 0.03, [[0.0125, 0], [0.0125, 0.022], [0.006, 0.03]])], 0.0, 0, { part: 'bulb', move: sway }), glows('#ffe39a', [turned(bulb[0], bulb[1] - 0.034, [[0.001, 0], [0.018, 0.006], [0.026, 0.026], [0.02, 0.046], [0.011, 0.066]], 1, 3)], 0.004, [bulb[0], bulb[1], 1.35, 0.75, '#ffd58a'], { always: true, part: 'bulb', move: sway, tone: { top: '#fff0bf', glow: 1.5 } }),
      ]),
      stand(0.43, [
        // Milk, a mat, and the cat of the house.
        card('#8a6a48', [[[-0.93, 0.0], [-0.67, 0.0], [-0.68, 0.016], [-0.92, 0.016]]], 0.004), card('#eef2ec', [turned(-0.86, 0.014, [[0.021, 0], [0.021, 0.05], [0.011, 0.072], [0.013, 0.086]], 1, 2), turned(-0.8, 0.014, [[0.021, 0], [0.021, 0.05], [0.011, 0.072], [0.013, 0.086]], 1, 2)], 0.008, 0, { part: 'milk' }), card('#4f7f9a', [box(-0.86, 0.095, 0.03, 0.01), box(-0.8, 0.095, 0.03, 0.01)], 0.0145, 0, { part: 'milk', thick: 0.003 }), card('#e6d6ac', [[[-0.77, 0.014], [-0.69, 0.014], [-0.69, 0.05], [-0.77, 0.05]]], 0.0082, 0, { part: 'paper' }), card('#6a6460', many(3, (n) => box(-0.73, 0.022 + n * 0.009, 0.062, 0.003)), 0.0145, 0, { part: 'paper', thick: 0.002 }),
        ...k.piece('cat', 0.79, 0, 1, [['#4a4148', 0.0, [ribbon(flow([[0.045, 0.012], [0.095, 0.01], [0.105, 0.05], [0.085, 0.075]], 5), 0.015, 0.008)]], ['#5a5058', 0.004, [soft([[-0.036, 0], [-0.042, 0.05], [-0.024, 0.095], [0.012, 0.1], [0.048, 0.055], [0.056, 0]], 4), soft([[-0.052, 0.1], [-0.056, 0.13], [-0.03, 0.148], [0.002, 0.142], [0.008, 0.115], [-0.02, 0.092]], 4), [[-0.054, 0.132], [-0.05, 0.164], [-0.03, 0.144]], [[-0.016, 0.146], [0.004, 0.164], [0.006, 0.13]]]], ['#efe4d2', 0.01, [soft([[-0.034, 0.03], [-0.036, 0.07], [-0.022, 0.09], [-0.01, 0.06], [-0.016, 0.028]], 3)]], ['#ffd75e', 0.0102, [circle(-0.041, 0.123, 0.0052, 8), circle(-0.016, 0.124, 0.0052, 8)]]]),
      ]),
    ],
    ground: k.ground('#b9ae9c', 'chequer', { accent: shift(paint, 0.02), on: [k.laid('#fff0c03a', [circle(-0.02, 0.02, 0.5, 44, 0.6), circle(-0.02, 0.02, 0.3, 40, 0.6)])] }),
    rows: { ...k.rows(0.7, 0.8), back: k.row(-0.22, 0.08, 0.24, [[0.55, 1]]), middle: k.row(-0.02, 0.05, 0.3), front: k.row(0.26, 0, 0.36, [[-1, -0.62], [0.66, 1]]) },
    fire: k.burning([-0.02, 0.74, 0.0], 0.85, '#ffd796'),
    light: { dark: Math.max(0.74, mood.dark), much: mood.light.much * 0.45, soft: mood.light.soft * 0.72, behind: '#14121a' },
  };
});

// ---- A room of a king ----

const palaceRoom = room('in a room of a palace: a king’s bedroom or cabinet with gilt panels, tall windows on a park, a mirror over a marble table, a painted ceiling, a chandelier, a state bed under plumes, a crown on its cushion; Versailles, a queen who receives in bed, a minister at the morning rising, intrigue, a coup, a prince who is bored', (k) => {
  const { d, card, lit } = k;
  const [silk, cloth, paint] = pick(d, [['#8fa89a', '#a5323c', '#eee6d2'], ['#a8475a', '#35507a', '#f0e4d0'], ['#6f90a8', '#8a2f45', '#ebe5d6']] as const);
  const [gold, deep] = ['#d3a13a', '#a87a26'];
  const top = 1.16;
  const windows = [-0.7, -0.14].map((x) => arch(x, 0.2, 0.25, 0.74, 18));
  const curl = (x: number, y: number, r: number, q: number, from = 0, turns = 1.3): Ring => ribbon(many(14, (_, t): Point => { const a = from + t * turns * Math.PI * 2; const w = r * (1 - 0.82 * t); return [x + q * Math.cos(a) * w, y + Math.sin(a) * w]; }), r * 0.2, r * 0.1);
  const [bx, bw] = [0.56, 0.56];
  const [bl, br] = [bx - bw / 2, bx + bw / 2];
  const mx = -0.42;
  /** A garland that hangs between two bows. */
  const garland = (l: number, r: number, y: number, drop: number): Ring[] => many(13, (_, t) => circle(l + (r - l) * t, y - drop * Math.sin(Math.PI * t), 0.007 + 0.006 * Math.sin(Math.PI * t), 8));
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.7, 0.78], [-0.14, 0.78]], half: 0.9, high: 1.0, from: 0.3 }).concat([
        // The park: hedges cut into cones, and a fountain.
        card('#4f7f58', [-0.8, -0.62, -0.24, -0.04].flatMap((x) => [turned(x, 0.24, [[0.03, 0], [0.024, 0.05], [0.001, 0.17]])]), 0.05, 0.15), card('#6b9a62', [rect(-0.9, 0.18, 0.1, 0.25)], 0.055, 0.15), card('#e4eef0', [-0.7, -0.14].flatMap((x) => [-1, 0, 1].map((q) => ribbon(flow([[x + 0.005, 0.26], [x + q * 0.012, 0.39], [x + q * 0.034, 0.37], [x + q * 0.046, 0.28]], 4), 0.006, 0.003))), 0.053, 0.1, { thick: 0.002 }),
      ])),
      stand(-0.5, [
        ...k.wall({ high: top, colour: silk, holes: windows, pattern: 'damask', from: 0.24, far: 0.06 }),
        // The ceiling comes down to the wall in a curve, and it is painted: sky, clouds and birds in frames of gold.
        card(paint, [rect(-HALF, 1.09, HALF, 1.36)], 0.012, 0.05, { high: 2 }), card('#8db6c4', [-0.62, 0, 0.62].map((x) => circle(x, 1.235, 0.225, 40, 0.42)), 0.0185, 0.05, { high: 2 }), card('#f0cfae', [-0.62, 0, 0.62].map((x) => within(soft([[x - 0.23, 1.15], [x - 0.12, 1.2], [x + 0.02, 1.185], [x + 0.14, 1.215], [x + 0.23, 1.17], [x + 0.1, 1.13], [x - 0.1, 1.13]], 3), [x - 0.19, 1.145, x + 0.19, 1.33])), 0.0235, 0.05, { high: 2, thick: 0.003 }), card('#fbf4e4', [-0.62, 0, 0.62].flatMap((x) => [[-0.09, 1.215, 0.032], [-0.055, 1.235, 0.034], [-0.02, 1.215, 0.03], [0.07, 1.255, 0.026], [0.1, 1.268, 0.028], [0.13, 1.252, 0.022]].map(([a, b, r]) => circle(x + a, b, r, 12, 0.7))), 0.0268, 0.05, { high: 2, thick: 0.003 }), card('#5a4a54', [-0.62, 0, 0.62].flatMap((x) => [[0.02, 1.285], [0.05, 1.3], [-0.04, 1.295]].map(([a, b]) => ribbon(flow([[x + a - 0.014, b + 0.006], [x + a - 0.005, b + 0.007], [x + a, b], [x + a + 0.005, b + 0.007], [x + a + 0.014, b + 0.006]], 2), 0.004, 0.003))), 0.0302, 0.03, { high: 2, thick: 0.002 }),
        card(gold, [...[-0.62, 0, 0.62].flatMap((x): Shape[] => [{ ring: circle(x, 1.235, 0.245, 44, 0.42), holes: [circle(x, 1.235, 0.222, 44, 0.41)] }]), ...[-0.31, 0.31].flatMap((x) => [curl(x - 0.032, 1.2, 0.03, 1, Math.PI), curl(x + 0.032, 1.2, 0.03, -1, Math.PI), turned(x, 1.225, [[0.008, 0], [0.022, 0.03], [0.009, 0.062], [0.001, 0.09]], 1, 3), leaf(x, 1.17, 0.05, -2.4, 0.3), leaf(x, 1.17, 0.05, -0.74, 0.3)]), rect(-HALF, 1.338, HALF, 1.362)], 0.031, 0.02, { high: 2 }),
        card(gold, [rect(-HALF, 1.082, HALF, 1.108)], 0.0385, 0.02, { high: 2 }), card(paint, [rect(-HALF, 1.058, HALF, 1.084)], 0.0345, 0.02, { high: 2 }), card(shift(gold, 0.08), many(46, (n) => circle(-0.9 + n * 0.04, 1.07, 0.0085, 8)), 0.0405, 0.02, { thick: 0.003, high: 2 }),
        // Panels in white and gold below.
        ...k.panelling(0.2, paint, 9, 0.04), card(gold, [rect(-HALF, 0.19, HALF, 0.203), ...many(9, (n): Outline => { const x = -HALF + (n + 0.5) * ((HALF * 2) / 9); return { ring: box(x, 0.046, 0.158, 0.122), holes: [box(x, 0.053, 0.144, 0.108)] }; })], 0.0245, 0.02, { thick: 0.003 }),
        // Windows down to the knee, with shells of gold over them.
        card(paint, windows.map((w) => frame(w, 2, 4, 0.01, 0.026)), 0.0255, 0.03), card(gold, windows.flatMap((w) => { const [l,, r, t] = bounds(w); const x = (l + r) / 2; return [{ ring: grown(w, 0.0335), holes: [grown(w, 0.0265)] }, ...many(7, (n) => leaf(x, t + 0.012, 0.062, Math.PI * (0.12 + 0.127 * n), 0.2)), circle(x, t + 0.014, 0.0145, 14)]; }), 0.0318, 0.02),
        ...k.drapes(-0.7, 0.42, 0.03, 1.02, cloth, 0.0355), ...k.drapes(-0.14, 0.42, 0.03, 1.02, cloth, 0.0357), card(shift(cloth, 0.05), [-0.7, -0.14].flatMap((x) => [bows(x - 0.215, x + 0.215, 0.965, 1.03, 5, 0.05)]), 0.045, 0.02), card(gold, [-0.7, -0.14].flatMap((x) => [rect(x - 0.222, 1.02, x + 0.222, 1.036), ribbon(line(60, (t) => [x - 0.215 + 0.43 * t, 0.965 - 0.05 * Math.abs(Math.sin(t * 5 * Math.PI))] as [number, number]), 0.009), ...[-1, 1].flatMap((q) => [box(x + q * 0.158, 0.36, 0.062, 0.014), turned(x + q * 0.142, 0.3, [[0.003, 0], [0.012, 0.006], [0.009, 0.05], [0.004, 0.06]])])]), 0.0515, 0.01, { thick: 0.004 }),
      ]),
      stand(-0.42, [
        // A glass between the windows, as high as the wall, and a table of marble on legs of gold.
        card('#bcd2d4', [arch(mx, 0.335, 0.185, 0.56, 18)], 0, 0.02, { part: 'mirror' }), card('#e6f2ee', [[[mx - 0.075, 0.42], [mx - 0.045, 0.42], [mx + 0.065, 0.74], [mx + 0.035, 0.74]], [[mx - 0.03, 0.4], [mx - 0.018, 0.4], [mx + 0.078, 0.68], [mx + 0.066, 0.68]]], 0.0062, 0.02, { part: 'mirror', thick: 0.002 }), card(gold, [{ ring: arch(mx, 0.322, 0.222, 0.592, 20), holes: [arch(mx, 0.336, 0.18, 0.552, 18)] }, ...[-1, 1].flatMap((q) => [curl(mx + q * 0.034, 0.925, 0.032, -q, 0.2), curl(mx + q * 0.108, 0.72, 0.022, -q, -1.2), curl(mx + q * 0.108, 0.5, 0.022, -q, 1.2)]), turned(mx, 0.91, [[0.012, 0], [0.026, 0.024], [0.01, 0.05], [0.001, 0.08]], 1, 3)], 0.0085, 0, { part: 'mirror' }),
        card(gold, [-1, 1].flatMap((q) => [ribbon(flow([[mx + q * 0.12, 0.27], [mx + q * 0.142, 0.2], [mx + q * 0.1, 0.1], [mx + q * 0.112, 0.0]], 5), 0.02, 0.012)]).concat([ribbon(flow([[mx - 0.105, 0.09], [mx, 0.045], [mx + 0.105, 0.09]], 5), 0.012), ...garland(mx - 0.12, mx + 0.12, 0.262, 0.035), turned(mx, 0.05, [[0.008, 0], [0.02, 0.02], [0.006, 0.05], [0.001, 0.06]], 1, 2)]), 0.012, 0, { part: 'console' }), card('#d9a59a', [rect(mx - 0.158, 0.27, mx + 0.158, 0.292)], 0.0185, 0, { part: 'console' }), card('#f0cbbd', [rect(mx - 0.158, 0.284, mx + 0.158, 0.293), ribbon([[mx - 0.09, 0.274], [mx - 0.03, 0.281]], 0.003)], 0.025, 0, { part: 'console', thick: 0.002 }),
        ...k.piece('clock', mx, 0.292, 1, [[gold, 0.018, [soft([[-0.05, 0], [-0.045, 0.03], [-0.026, 0.05], [-0.04, 0.09], [0, 0.128], [0.04, 0.09], [0.026, 0.05], [0.045, 0.03], [0.05, 0]], 3)]], ['#f8f1dc', 0.0242, [circle(0, 0.078, 0.024, 20)]], ['#2f2a33', 0.0275, [ribbon([[0, 0.078], [0, 0.096]], 0.004, 0.002), ribbon([[0, 0.078], [0.012, 0.074]], 0.004, 0.002)]]]), ...[-1, 1].flatMap((q) => k.piece(`vase${q}`, mx + q * 0.115, 0.292, 1, [['#4f7fa0', 0.018, [turned(0, 0, [[0.012, 0], [0.01, 0.008], [0.022, 0.03], [0.02, 0.05], [0.009, 0.062], [0.013, 0.072]], 1, 3)]], [gold, 0.0242, [box(0, 0.03, 0.04, 0.005)]], ['#7fa05a', 0.0145, many(5, (_, t) => leaf(0, 0.066, 0.055, Math.PI * (0.15 + 0.7 * t), 0.24))], ['#f0c8c4', 0.0195, many(5, (_, t) => circle(0.04 * Math.cos(Math.PI * (0.1 + 0.8 * t)), 0.082 + 0.036 * Math.sin(Math.PI * (0.1 + 0.8 * t)), 0.0135, 10))]])),
      ]),
      stand(-0.4, [
        // The state bed: curtains, a crown of plumes, a coverlet sewn with lilies.
        card(shift(cloth, -0.1), [rect(bl + 0.03, 0.05, br - 0.03, 0.98)], 0.0, 0, { part: 'bed' }), card(deep, many(4 * 5, (n) => { const [c, r] = [n % 4, Math.floor(n / 4)]; const x = bl + 0.11 + c * 0.113 + (r % 2 ? 0.028 : 0); const y = 0.62 + r * 0.07; return [turned(x, y, [[0.003, 0], [0.007, 0.012], [0.001, 0.03]]), ribbon(flow([[x - 0.012, y + 0.018], [x - 0.007, y + 0.022], [x, y + 0.008], [x + 0.007, y + 0.022], [x + 0.012, y + 0.018]], 2), 0.003)]; }).flat().filter((r) => bounds(r)[2] < br - 0.04), 0.0062, 0, { part: 'bed', thick: 0.002 }),
        card(gold, [[...flow([[bx - 0.2, 0.32], [bx - 0.205, 0.46], [bx - 0.14, 0.54], [bx - 0.06, 0.55], [bx, 0.61], [bx + 0.06, 0.55], [bx + 0.14, 0.54], [bx + 0.205, 0.46], [bx + 0.2, 0.32]], 5)]], 0.0085, 0, { part: 'bed' }), card(shift(cloth, 0.03), [soft([[bx - 0.165, 0.34], [bx - 0.17, 0.45], [bx - 0.09, 0.51], [bx, 0.55], [bx + 0.09, 0.51], [bx + 0.17, 0.45], [bx + 0.165, 0.34]], 4)], 0.0148, 0, { part: 'bed' }), card(gold, [star(bx, 0.488, 0.026, 8, 0.5)], 0.021, 0, { part: 'bed', thick: 0.003 }),
        card('#fbf5e8', [soft([[bx - 0.19, 0.31], [bx - 0.2, 0.37], [bx - 0.1, 0.405], [bx - 0.005, 0.375], [bx - 0.01, 0.31]], 4), soft([[bx + 0.01, 0.31], [bx + 0.005, 0.375], [bx + 0.1, 0.405], [bx + 0.2, 0.37], [bx + 0.19, 0.31]], 4)], 0.021, 0, { part: 'bed' }), card('#dccdb0', [[bx - 0.17, 0.35], [bx + 0.03, 0.352]].map(([x, y]) => ribbon(flow([[x, y], [x + 0.06, y + 0.02], [x + 0.12, y + 0.006]], 4), 0.004, 0.002)), 0.0272, 0, { part: 'bed', thick: 0.002 }), card('#f3e8d2', [soft([[bl + 0.04, 0.28], [bl + 0.05, 0.325], [bx, 0.34], [br - 0.05, 0.325], [br - 0.04, 0.28]], 4)], 0.0278, 0, { part: 'bed' }),
        card(cloth, [[[bl + 0.035, 0.302], ...line(12, (t) => [bl + 0.035 + (bw - 0.07) * t, 0.302 + 0.014 * Math.sin(Math.PI * t)] as [number, number]), [br - 0.03, 0.085], ...line(24, (t) => [br - 0.03 - (bw - 0.06) * t, 0.082 - 0.008 * Math.abs(Math.sin(t * Math.PI * 8))] as [number, number])]], 0.034, 0, { part: 'bed' }), card(gold, [ribbon(line(36, (t) => [bl + 0.032 + (bw - 0.064) * t, 0.09 - 0.008 * Math.abs(Math.sin(t * Math.PI * 8))] as [number, number]), 0.012), ribbon(line(12, (t) => [bl + 0.035 + (bw - 0.07) * t, 0.285 + 0.014 * Math.sin(Math.PI * t)] as [number, number]), 0.007), ...many(5, (n): Ring[] => { const [x, y] = [bl + 0.09 + n * 0.095, 0.155 + (n % 2) * 0.045]; return [turned(x, y, [[0.006, 0], [0.014, 0.026], [0.001, 0.06]], 1, 2), curl(x - 0.016, y + 0.022, 0.014, -1, Math.PI, 0.9), curl(x + 0.016, y + 0.022, 0.014, 1, Math.PI, 0.9), box(x, y + 0.004, 0.034, 0.006)]; }).flat()], 0.0405, 0, { part: 'bed', thick: 0.003 }),
        card(shift(paint, -0.05), [rect(bl - 0.03, 0, br + 0.03, 0.046)], 0.0355, 0, { part: 'bed' }), card(gold, [rect(bl - 0.03, 0.038, br + 0.03, 0.049)], 0.042, 0, { part: 'bed', thick: 0.003 }),
        // Its curtains and its roof.
        ...[-1, 1].flatMap((q, n) => { const e = q < 0 ? bl : br; const c: Ring = [[e, 0.05], [e, 1.0], [e - q * 0.15, 1.0], ...flow([[e - q * 0.14, 0.8], [e - q * 0.045, 0.52], [e - q * 0.08, 0.3], [e - q * 0.095, 0.05]], 5)]; return [card(shift(cloth, 0.02), [c], 0.0452 + n * 0.0002, 0, { part: 'curtain' }), card(shift(cloth, -0.09), [0.35, 0.68].map((t) => ribbon(flow([[e - q * 0.15 * t, 0.99], [e - q * 0.13 * t, 0.78], [e - q * 0.045 * t, 0.52], [e - q * 0.08 * t, 0.3], [e - q * 0.095 * t, 0.06]], 5), 0.005, 0.008)), 0.0515 + n * 0.0002, 0, { part: 'curtain', thick: 0.003 }), card(gold, [ribbon([[e, 0.525], [e - q * 0.054, 0.515]], 0.016), turned(e - q * 0.05, 0.43, [[0.004, 0], [0.013, 0.006], [0.01, 0.06], [0.004, 0.08]])], 0.0552 + n * 0.0002, 0, { part: 'curtain', thick: 0.004 })]; }),
        card(cloth, [bows(bl - 0.02, br + 0.02, 0.935, 1.02, 7, 0.036)], 0.0605, 0, { part: 'roof' }), card(gold, [ribbon(line(84, (t) => [bl - 0.02 + (bw + 0.04) * t, 0.937 - 0.036 * Math.abs(Math.sin(t * 7 * Math.PI))] as [number, number]), 0.011), rect(bl - 0.032, 1.01, br + 0.032, 1.036), ...many(6, (n) => turned(bl + 0.06 + n * 0.088, 0.965, [[0.002, 0], [0.01, 0.012], [0.001, 0.028]]))], 0.0668, 0, { part: 'roof', thick: 0.005 }), card(shift(gold, -0.05), [soft([[bx - 0.17, 1.03], [bx - 0.1, 1.07], [bx, 1.09], [bx + 0.1, 1.07], [bx + 0.17, 1.03]], 4)], 0.0605, 0, { part: 'roof' }),
        card('#fbf5e8', [bl, bx, br].flatMap((x, n) => many(n === 1 ? 5 : 3, (m, t) => { const a = Math.PI / 2 + (0.5 - t) * (n === 1 ? 1.5 : 1.1); const long = n === 1 ? 0.13 : 0.1; const y = n === 1 ? 1.075 : 1.032; return flow([[0, 0], [0.4, 0.17], [0.85, 0.24], [1.02, 0.02 + 0.16 * Math.sign(0.5 - t) + m * 0], [0.8, -0.18], [0.4, -0.15]], 3, true).map(([u, v]): Point => [x + (u * Math.cos(a) - v * Math.sin(a)) * long, y + (u * Math.sin(a) + v * Math.cos(a)) * long]); })), 0.0565, 0, { part: 'roof', high: 1.4 }), card(gold, [bl, bx, br].map((x, n) => turned(x, n === 1 ? 1.06 : 1.02, [[0.014, 0], [0.024, 0.02], [0.012, 0.034]], 1, 2)), 0.0672, 0, { part: 'roof' }),
      ]),
      stand(-0.28, [
        // Forty candles in drops of glass.
        card(deep, [ribbon([[mx + 0.28, 1.2], [mx + 0.28, 1.0]], 0.006)], 0, 0, { part: 'lustre', high: 1.4 }), card(gold, [turned(mx + 0.28, 0.8, [[0.001, 0], [0.018, 0.02], [0.01, 0.045], [0.026, 0.07], [0.01, 0.1], [0.018, 0.14], [0.006, 0.17], [0.012, 0.2]], 1, 3), ...[-1, 1].flatMap((q) => [ribbon(flow([[mx + 0.28, 0.86], [mx + 0.28 + q * 0.07, 0.82], [mx + 0.28 + q * 0.13, 0.86], [mx + 0.28 + q * 0.13, 0.885]], 5), 0.009), ribbon(flow([[mx + 0.28, 0.9], [mx + 0.28 + q * 0.04, 0.85], [mx + 0.28 + q * 0.072, 0.88], [mx + 0.28 + q * 0.072, 0.905]], 5), 0.009)]), ...[-0.13, -0.072, 0.072, 0.13].map((q) => turned(mx + 0.28 + q, Math.abs(q) > 0.1 ? 0.88 : 0.9, [[0.006, 0], [0.019, 0.008]]))], 0.004, 0, { part: 'lustre', high: 1.4 }), card('#e3f0f0', [...[-0.13, -0.1, -0.072, -0.036, 0, 0.036, 0.072, 0.1, 0.13].map((q) => turned(mx + 0.28 + q, 0.838 - 0.075 * (1 - Math.abs(q) / 0.14) ** 1.3, [[0.001, 0], [0.008, 0.012], [0.001, 0.03]])), ...[-1, 1].flatMap((q) => many(7, (_, t) => circle(mx + 0.28 + q * (0.012 + 0.112 * t), 0.985 - 0.11 * t - 0.035 * Math.sin(Math.PI * t), 0.0052, 8)))], 0.0103, 0, { part: 'lustre', thick: 0.004, high: 1.4 }),
        ...k.candles([-0.13, -0.072, 0.072, 0.13].map((q) => [mx + 0.28 + q, (Math.abs(q) > 0.1 ? 0.888 : 0.908), 0.034] as [number, number, number]), 0.0045, 1.0, lit ? 0.5 : 0.25),
      ]),
      stand(-0.2, [
        // A chair for whoever may sit down in here.
        ...k.piece('chair', -0.8, 0, 1, [[gold, 0.0, [ribbon(flow([[-0.085, 0.2], [-0.095, 0.1], [-0.075, 0.0]], 4), 0.018, 0.01), ribbon(flow([[0.085, 0.2], [0.095, 0.1], [0.075, 0.0]], 4), 0.018, 0.01), circle(0, 0.365, 0.092, 30, 1.12), ribbon([[-0.055, 0.29], [-0.06, 0.2]], 0.014), ribbon([[0.055, 0.29], [0.06, 0.2]], 0.014)]], [cloth, 0.0062, [circle(0, 0.365, 0.074, 28, 1.14)]], [gold, 0.0065, [[[-0.03, 0.462], [-0.02, 0.485], [0, 0.496], [0.02, 0.485], [0.03, 0.462]], [[-0.106, 0.175], [0.106, 0.175], [0.1, 0.2], [-0.1, 0.2]]]], [shift(cloth, 0.05), 0.0125, [soft([[-0.1, 0.196], [-0.105, 0.225], [0, 0.24], [0.105, 0.225], [0.1, 0.196], [0, 0.19]], 3)]], [shift(gold, 0.1), 0.0128, [star(0, 0.365, 0.03, 6, 0.5), ...many(7, (n) => circle(-0.084 + n * 0.028, 0.186, 0.005, 8))]], [gold, 0.0185, [-1, 1].map((q) => ribbon(flow([[q * 0.082, 0.33], [q * 0.12, 0.305], [q * 0.118, 0.24], [q * 0.1, 0.215]], 4), 0.013))]]),
      ]),
      stand(0.43, [
        // A stool with a cushion, and on the cushion the crown.
        ...k.piece('stool', -0.78, 0, 1, [[gold, 0.0, [-1, 1].map((q) => ribbon(flow([[q * 0.075, 0.1], [q * 0.095, 0.055], [q * 0.07, 0.0]], 4), 0.017, 0.01)).concat([ribbon(flow([[-0.075, 0.05], [0, 0.03], [0.075, 0.05]], 4), 0.009), box(0, 0.09, 0.19, 0.018)])], [cloth, 0.0062, [soft([[-0.115, 0.108], [-0.12, 0.135], [-0.06, 0.153], [0.06, 0.153], [0.12, 0.135], [0.115, 0.108], [0, 0.103]], 4)]], [gold, 0.0125, [-1, 1].map((q) => turned(q * 0.118, 0.072, [[0.003, 0], [0.01, 0.005], [0.007, 0.032], [0.004, 0.044]]))], ['#7a2f3c', 0.0105, [soft([[-0.05, 0.165], [-0.055, 0.2], [-0.02, 0.222], [0.02, 0.222], [0.055, 0.2], [0.05, 0.165]], 3)]], [gold, 0.0145, [[[-0.058, 0.148], [0.058, 0.148], [0.066, 0.208], [0.044, 0.186], [0.03, 0.216], [0.014, 0.188], [0, 0.224], [-0.014, 0.188], [-0.03, 0.216], [-0.044, 0.186], [-0.066, 0.208]], circle(0, 0.242, 0.008, 10), box(0, 0.228, 0.005, 0.03), box(0, 0.246, 0.018, 0.005)]], ['#f6eede', 0.0208, [soft([[-0.063, 0.146], [-0.063, 0.162], [0, 0.166], [0.063, 0.162], [0.063, 0.146], [0, 0.142]], 3)]], ['#35507a', 0.021, [-0.036, 0.036].map((x) => circle(x, 0.176, 0.006, 8))], ['#a5323c', 0.0212, [circle(0, 0.18, 0.007, 8), circle(-0.064, 0.21, 0.005, 8), circle(0.064, 0.21, 0.005, 8)]], ['#2f2a33', 0.0245, [-0.045, -0.02, 0.005, 0.03, 0.052].map((x) => ribbon([[x, 0.158], [x + 0.003, 0.15]], 0.004, 0.002))]]),
        // The dog of the house, on a cushion of its own.
        ...k.piece('dog', 0.78, 0, 1.1, [[shift(cloth, -0.03), 0.0, [soft([[-0.115, 0.0], [-0.125, 0.025], [-0.07, 0.042], [0.07, 0.042], [0.125, 0.025], [0.115, 0.0]], 4)]], [gold, 0.0062, [-1, 1].map((q) => circle(q * 0.12, 0.012, 0.0085, 9))], ['#f3e8d6', 0.0065, [soft([[-0.075, 0.036], [-0.06, 0.075], [0.0, 0.09], [0.06, 0.075], [0.08, 0.045], [0.06, 0.034]], 4), ribbon(flow([[0.06, 0.06], [0.1, 0.075], [0.105, 0.1], [0.085, 0.105]], 4), 0.02, 0.012)]], ['#a8693a', 0.0125, [soft([[-0.01, 0.085], [0.02, 0.088], [0.055, 0.075], [0.05, 0.055], [0.01, 0.06]], 3)]], ['#f3e8d6', 0.0155, [circle(-0.062, 0.095, 0.03, 18), soft([[-0.098, 0.08], [-0.1, 0.092], [-0.075, 0.096], [-0.07, 0.076]], 3)]], ['#a8693a', 0.0212, [soft([[-0.05, 0.12], [-0.03, 0.116], [-0.022, 0.08], [-0.03, 0.06], [-0.045, 0.075]], 3), soft([[-0.075, 0.122], [-0.092, 0.11], [-0.083, 0.098], [-0.068, 0.108]], 3)]], ['#2a2428', 0.0215, [circle(-0.101, 0.089, 0.005, 8), circle(-0.076, 0.1, 0.0035, 7)]]]),
      ]),
    ],
    ground: k.ground('#b98a5a', 'herring', { on: [...k.sunlit(windows[0], 2, 4, { deep: 0.5 }), ...k.sunlit(windows[1], 2, 4, { deep: 0.5 }), ...k.persian({ at: 0.13, wide: 0.6, deep: 0.27, field: shift(cloth, 0.02), border: silk, accent: gold })] }),
    rows: { ...k.rows(0.68, 0.7), back: k.row(-0.22, 0.08, 0.24, [[-1, -0.66], [0.28, 0.84]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [0.72, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.62], [0.62, 1]]) },
    fire: lit ? k.burning([-0.1, 0.8, 0.0], 0.8, '#ffd695') : undefined,
  };
});

// ---- In the round ----

const hutInside = room('inside a round African hut: walls of clay with a painted band, poles and thatch over one’s head, mats, pots and calabashes, a small fire between three stones, light that falls in through the low door; a village, a grandmother who tells stories, a chief, a healer, a birth, a guest who sits down on the mat', (k) => {
  const { d, mood, card } = k;
  const [clay, band1, band2] = pick(d, [['#b9835c', '#f0e2c4', '#7a3a2c'], ['#c09468', '#e9dcc0', '#3f3a3e'], ['#a9775a', '#f0dcb8', '#8a4030']] as const);
  const [reed, pole] = ['#b8935a', '#6b4c34'];
  const high: High = (x) => 1.3 - 0.62 * Math.abs(x / HALF) ** 1.25;
  const wallTop: High = (x) => 0.66 + 0.04 * (1 - (x / HALF) ** 2);
  const dx = 0.12;
  const door = arch(dx, 0, 0.29, 0.5, 18);
  const peak: Point = [0, 1.42];
  const zig = (y: number, h: number, step: number, from: number, to: number): Ring[] => many(Math.floor((to - from) / step), (n) => { const x = from + n * step; return [[x, y], [x + step, y], [x + step / 2, y + h]] as Ring; });
  const free = (r: Ring) => { const [l, b, t, u] = bounds(r); return t < dx - 0.2 || l > dx + 0.2 || b > 0.58 || u < 0; };
  /** A pot of clay with a scratched band. */
  const clayPot = (x: number, y: number, s: number, colour: string, lift: number, wide = 1): Card[] => [card(colour, [turned(x, y, [[0.28 * wide, 0], [0.46 * wide, 0.2], [0.5 * wide, 0.42], [0.36 * wide, 0.66], [0.25 * wide, 0.74], [0.32 * wide, 0.86]].map(([a, b]) => [a * s, b * s] as const), 1, 3)], lift, 0, { part: `pot${x}` }), card(shift(colour, -0.11), [turned(x, y + s * 0.5, [[0.475 * wide * s, 0], [0.44 * wide * s, 0.06 * s]]), ...many(7, (n) => { const a = x + (n - 3) * 0.118 * wide * s; return [[a - 0.045 * s, y + 0.48 * s], [a + 0.045 * s, y + 0.48 * s], [a, y + 0.38 * s]] as Ring; })], lift + 0.0062, 0, { part: `pot${x}`, thick: 0.003 }), card(shift(colour, 0.1), [ribbon(flow([[x - 0.38 * wide * s, y + 0.2 * s], [x - 0.42 * wide * s, y + 0.36 * s], [x - 0.33 * wide * s, y + 0.58 * s]], 4), 0.03 * s, 0.012 * s), box(x, y + 0.83 * s, 0.62 * wide * s, 0.035 * s)], lift + 0.0065, 0, { part: `pot${x}`, thick: 0.003 })];
  const gourd = (x: number, y: number, s: number, colour: string, lift: number): Card[] => [card(colour, [turned(x, y, [[0.1, 0], [0.34, 0.12], [0.38, 0.32], [0.2, 0.54], [0.1, 0.68], [0.12, 0.92], [0.07, 1.0]].map(([a, b]) => [a * s, b * s] as const), 1, 3)], lift, 0, { part: `gourd${x}` }), card(shift(colour, -0.16), [turned(x, y + 0.98 * s, [[0.05 * s, 0], [0.05 * s, 0.08 * s]]), ...many(5, (n) => circle(x + (n - 2) * 0.13 * s, y + 0.34 * s, 0.032 * s, 8)), box(x, y + 0.2 * s, 0.7 * s, 0.022 * s), box(x, y + 0.45 * s, 0.56 * s, 0.022 * s)], lift + 0.0062, 0, { part: `gourd${x}`, thick: 0.003 })];
  const sun = mood.time === 'night' ? '#aebfe8' : blend(mood.low, '#ffedba', 0.62);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[dx - 0.02, 0.43]], half: 0.42, high: 0.62, from: 0.2, land: 'none' }).concat([
        // The yard: another hut, a tree, the sand.
        card('#cfae78', [rect(-0.28, 0, 0.5, 0.2)], 0.02, 0.1), card('#8f9a5c', [soft([[-0.2, 0.19], [-0.1, 0.235], [0.05, 0.225], [0.2, 0.24], [0.42, 0.2], [0.4, 0.18], [-0.2, 0.18]], 3)], 0.018, 0.4), card('#b0805a', [rect(dx + 0.015, 0.17, dx + 0.115, 0.255)], 0.026, 0.15), card('#4a3a34', [arch(dx + 0.065, 0.17, 0.03, 0.055, 8)], 0.032, 0.1, { thick: 0.002 }), card('#c0995e', [[[dx - 0.012, 0.245], [dx + 0.142, 0.245], [dx + 0.065, 0.345]]], 0.0325, 0.15), card('#6a5038', [ribbon(flow([[dx - 0.09, 0.16], [dx - 0.082, 0.27], [dx - 0.1, 0.35]], 4), 0.013, 0.006), ribbon([[dx - 0.084, 0.28], [dx - 0.05, 0.35]], 0.007, 0.004)], 0.0265, 0.15), card('#7a9450', [circle(dx - 0.1, 0.37, 0.05, 14, 0.5), circle(dx - 0.05, 0.36, 0.045, 14, 0.5)], 0.0326, 0.15),
      ])),
      stand(-0.5, [
        // Under the roof: reeds, and poles that run together at the top.
        card(shift(reed, -0.14), [{ ring: [[-HALF, 0.4], [HALF, 0.4], ...line(40, (t) => { const x = HALF - 2 * HALF * t; return [x, high(x)] as [number, number]; })], holes: [rect(dx - 0.19, 0.401, dx + 0.19, 0.6)] }], 0, 0.05, { high: 1.3 }), card(reed, many(74, (_, t) => { const x = -HALF * 0.985 + 2 * HALF * 0.985 * t; const at = (q: number): Point => [mid(x, peak[0], q), mid(wallTop(x) - 0.03, high(x * 0.2) - 0.03, q)]; const end = 0.94 - between(d, 0, 0.12); return ribbon([at(0), at(end)], 0.014, 0.004); }).filter((r) => r.every(([x, y]) => y < high(x) - 0.004)), 0.0065, 0.04, { thick: 0.004, high: 1.3 }),
        card(pole, many(11, (_, t) => { const x = -0.84 + 1.68 * t; const to: Point = [x * 0.06, 1.265]; const reach = high(x) - 0.02; return within(ribbon([[x, wallTop(x) - 0.02], [mid(x, to[0], 0.5), mid(wallTop(x), to[1], 0.52)], to], 0.02, 0.012), [-HALF, 0, HALF, Math.max(reach, 1.28)]); }), 0.0128, 0.02, { high: 1.3 }), card(shift(pole, 0.09), [0.82, 0.97, 1.11].map((y, n) => { const w = [0.74, 0.5, 0.27][n]; return ribbon(line(22, (t) => [-w + 2 * w * t, y + 0.035 * Math.sin(Math.PI * t)] as [number, number]), 0.014); }), 0.0192, 0.02, { high: 1.3 }), card('#d9b87a', [0.82, 0.97, 1.11].flatMap((y, n) => { const w = [0.74, 0.5, 0.27][n]; return many(11, (_, t) => { const f = 0.03 + 0.94 * t; return box(-w + 2 * w * f, y + 0.035 * Math.sin(Math.PI * f) - 0.012, 0.009, 0.026); }); }), 0.0256, 0.02, { thick: 0.002, high: 1.3 }), card(pole, [circle(0, 1.25, 0.034, 18)], 0.0258, 0.02),
        // The wall: clay that one sees was put on by hand.
        card(clay, [{ ring: [[-HALF, 0], [dx - 0.145, 0], ...door.slice(2).reverse(), [dx + 0.145, 0], [HALF, 0], ...line(40, (t) => { const x = HALF - 2 * HALF * t; return [x, wallTop(x)] as [number, number]; })] }], 0.0265, 0.03), card(shift(clay, 0.045), many(26, () => { const [x, y] = [between(d, -0.86, 0.86), between(d, 0.3, 0.6)]; return ribbon(line(8, (t) => [x + (t - 0.5) * 0.1, y + 0.014 * Math.sin(Math.PI * t)] as [number, number]), 0.007, 0.003); }).filter(free), 0.0332, 0.03, { thick: 0.002 }), card(shift(clay, -0.09), [ribbon(line(40, (t) => { const x = -HALF + 2 * HALF * t; return [x, wallTop(x) - 0.006] as [number, number]; }), 0.018)], 0.0332, 0.02),
        // Painted by the women of the house: a band round the wall, and round the door.
        card(band1, [[-HALF, dx - 0.185], [dx + 0.185, HALF]].map(([a, b]) => rect(a, 0.05, b, 0.235)).concat([[...line(24, (t) => [dx + 0.185 * Math.cos(Math.PI * t), 0.36 + 0.185 * Math.sin(Math.PI * t)] as [number, number]), [dx - 0.185, 0], [dx - 0.148, 0], ...line(24, (t) => [dx - 0.148 * Math.cos(Math.PI * t), 0.355 + 0.148 * Math.sin(Math.PI * t)] as [number, number]), [dx + 0.148, 0], [dx + 0.185, 0]]]), 0.0335, 0.03), card(band2, [[-HALF + 0.004, dx - 0.19], [dx + 0.19, HALF - 0.004]].flatMap(([a, b]) => [rect(a, 0, b, 0.05), rect(a, 0.228, b, 0.24), ...zig(0.058, 0.062, 0.0742, a, b), ...zig(0.22, -0.062, 0.0742, a, b)]), 0.0402, 0.02, { thick: 0.004 }), card('#cf8a3a', [[-HALF + 0.004, dx - 0.19], [dx + 0.19, HALF - 0.004]].flatMap(([a, b]) => many(Math.floor((b - a) / 0.0742) - 1, (n): Ring => { const x = a + (n + 1) * 0.0742; return [[x - 0.018, 0.139], [x, 0.118], [x + 0.018, 0.139], [x, 0.16]]; })), 0.0404, 0.02, { thick: 0.004 }), card(band2, many(13, (n) => { const a = Math.PI * (0.02 + (n * 0.96) / 12); return circle(dx + 0.166 * Math.cos(a), 0.36 + 0.166 * Math.sin(a), 0.0085, 8); }).concat(many(4, (n) => [-1, 1].map((q) => circle(dx + q * 0.166, 0.05 + n * 0.085, 0.0085, 8))).flat()), 0.0405, 0.02, { thick: 0.003 }),
        // What hangs on the wall: a shield, two spears, a bag, beads.
        card(pole, [ribbon([[-0.72, 0.28], [-0.5, 0.86]], 0.009), ribbon([[-0.46, 0.28], [-0.68, 0.86]], 0.009)], 0.0466), card('#a9b0b0', [[[-0.5, 0.86], [-0.515, 0.89], [-0.478, 0.95], [-0.482, 0.88]], [[-0.68, 0.86], [-0.665, 0.89], [-0.702, 0.95], [-0.698, 0.88]]], 0.0468), card('#8a5a3a', [turned(-0.59, 0.36, [[0.001, 0], [0.06, 0.07], [0.085, 0.2], [0.06, 0.33], [0.001, 0.4]], 1, 4)], 0.053), card('#f0e2c4', [turned(-0.59, 0.41, [[0.001, 0], [0.04, 0.05], [0.054, 0.15], [0.04, 0.25], [0.001, 0.3]], 1, 4)], 0.0595, 0, { thick: 0.004 }), card('#4a3430', [ribbon([[-0.59, 0.37], [-0.59, 0.75]], 0.012), ...many(5, (n) => box(-0.59, 0.44 + n * 0.055, 0.05 + 0.03 * Math.sin((n * Math.PI) / 4), 0.012))], 0.064, 0, { thick: 0.003 }),
        card('#a5713e', [soft([[0.52, 0.36], [0.5, 0.44], [0.53, 0.5], [0.64, 0.5], [0.67, 0.44], [0.65, 0.36], [0.585, 0.345]], 4)], 0.0466), card('#d9b87a', [ribbon(flow([[0.535, 0.49], [0.585, 0.62], [0.635, 0.49]], 5), 0.007), ...many(9, (n) => ribbon([[0.53 + n * 0.0135, 0.36], [0.53 + n * 0.0135, 0.32]], 0.005, 0.003)), rect(0.512, 0.42, 0.66, 0.43), rect(0.512, 0.45, 0.66, 0.457)], 0.0528, 0, { thick: 0.003 }), ...[['#c4473a', 0.0], ['#3f7f8a', 0.018], ['#e6b04a', 0.036]].map(([c, q], n) => card(c as string, many(15, (_, t) => circle(0.76 + (0.05 + (q as number)) * Math.cos(Math.PI * (1 + t)), 0.6 + (0.11 + (q as number) * 1.4) * Math.sin(Math.PI * (1 + t)), 0.0068, 8)), 0.0466 + n * 0.0002, 0, { thick: 0.004 })), card(pole, [circle(0.76, 0.605, 0.011, 10), box(0.76, 0.598, 0.17, 0.008)], 0.047),
      ]),
      stand(-0.38, [
        // A bench of clay along the wall with all one owns: pots, gourds, a basket with a lid.
        card(shift(clay, -0.05), [soft([[-0.92, 0.001], [-0.92, 0.12], [-0.9, 0.14], [-0.4, 0.14], [-0.38, 0.12], [-0.37, 0.001]], 3)], 0.0), card(shift(clay, 0.06), [rect(-0.915, 0.128, -0.385, 0.143)], 0.0065, 0, { thick: 0.004 }), card(band2, zig(0.02, 0.05, 0.066, -0.9, -0.39), 0.0066, 0, { thick: 0.003 }), ...clayPot(-0.83, 0.14, 0.2, '#8a4a34', 0.004), ...clayPot(-0.66, 0.14, 0.15, '#4f4244', 0.0042), ...gourd(-0.54, 0.14, 0.17, '#d9a852', 0.0044), ...gourd(-0.45, 0.14, 0.12, '#c98f45', 0.0046),
        // Mats that are rolled up in the day, and a drum.
        ...[[0.88, 0.44, '#d0a860', 0], [0.81, 0.4, '#b98a4c', 1]].flatMap(([x, h, c, n]): Card[] => [card(c as string, [rect((x as number) - 0.032, 0, (x as number) + 0.032, h as number)], 0.002 + (n as number) * 0.0085, 0, { part: `mat${n}` }), card(shift(c as string, -0.13), [...many(3, (m) => box(x as number, (h as number) * (0.2 + 0.3 * m), 0.068, 0.012)), ribbon([[(x as number) + 0.01, 0.01], [(x as number) + 0.01, (h as number) - 0.01]], 0.004)], 0.0083 + (n as number) * 0.0085, 0, { part: `mat${n}`, thick: 0.002 }), card(shift(c as string, 0.1), [circle(x as number, h as number, 0.032, 16, 0.3)], 0.0084 + (n as number) * 0.0085, 0, { part: `mat${n}`, thick: 0.004 })]),
        ...k.piece('drum', 0.65, 0, 1, [['#7a4a30', 0.004, [turned(0, 0, [[0.05, 0], [0.036, 0.06], [0.04, 0.12], [0.075, 0.25]], 1, 3)]], ['#f0e2c4', 0.0102, [ribbon(many(13, (n) => [-0.066 + n * 0.011, n % 2 ? 0.236 : 0.15] as Point), 0.005)]], ['#efdcb8', 0.0105, [circle(0, 0.25, 0.078, 22, 0.2)]], ['#cf8a3a', 0.0103, [box(0, 0.134, 0.1, 0.01), box(0, 0.02, 0.09, 0.012)]]]),
      ]),
      stand(-0.26, [
        // The fire: three stones, a pot with three feet, a thin smoke.
        card('#6a605c', [soft([[-0.21, 0], [-0.215, 0.03], [-0.18, 0.045], [-0.15, 0.028], [-0.15, 0]], 3), soft([[0.0, 0], [0.0, 0.032], [0.03, 0.044], [0.062, 0.026], [0.06, 0]], 3)].map((r) => moved(r, -0.15, 0)), 0.0125, 0, { part: 'hearth' }), ...k.fire(-0.225, 0.005, 0.12, 0.1, -0.004), card('#5a3f30', [ribbon([[-0.33, 0.006], [-0.17, 0.03]], 0.016), ribbon([[-0.12, 0.008], [-0.27, 0.032]], 0.016)], 0.0128, 0, { part: 'hearth' }), card('#3a3438', [turned(-0.225, 0.085, [[0.05, 0], [0.075, 0.03], [0.07, 0.07], [0.05, 0.09], [0.06, 0.104]], 1, 3), ribbon([[-0.265, 0.095], [-0.285, 0.03]], 0.011, 0.007), ribbon([[-0.185, 0.095], [-0.165, 0.03]], 0.011, 0.007)], 0.019, 0, { part: 'hearth' }), card('#5c5458', [box(-0.225, 0.182, 0.122, 0.009), ribbon(flow([[-0.285, 0.115], [-0.288, 0.14], [-0.275, 0.162]], 3), 0.007, 0.003)], 0.0252, 0, { part: 'hearth', thick: 0.003 }), card('#a8784c', [ribbon([[-0.21, 0.185], [-0.165, 0.265]], 0.011, 0.008)], 0.0175, 0, { part: 'hearth' }),
        card('#d8cdbd', [ribbon(flow([[-0.225, 0.21], [-0.2, 0.31], [-0.25, 0.42], [-0.2, 0.54], [-0.24, 0.66]], 6), 0.022, 0.004)], 0.002, 0.15, { part: 'steam', thick: 0.0015, move: { how: 'drift', far: 0.012, takes: 5 } }),
      ]),
      stand(0.43, [
        // A stone to grind on, a basket of millet, a carved stool.
        ...k.piece('stool', -0.8, 0, 1, [['#7a4a30', 0.0, [soft([[-0.1, 0.13], [-0.095, 0.1], [0, 0.085], [0.095, 0.1], [0.1, 0.13], [0, 0.115]], 4), ribbon(flow([[-0.05, 0.095], [-0.03, 0.055], [-0.06, 0.01]], 4), 0.02), ribbon(flow([[0.05, 0.095], [0.03, 0.055], [0.06, 0.01]], 4), 0.02), box(0, 0, 0.16, 0.014)]], ['#a06a44', 0.0062, [ribbon(flow([[-0.085, 0.118], [0, 0.102], [0.085, 0.118]], 4), 0.006), ...[-0.045, 0, 0.045].map((x) => circle(x, 0.007, 0.0045, 7))]]]),
        ...k.piece('basket', 0.72, 0, 1, [['#e6c26a', 0.0, [soft([[-0.09, 0.09], [-0.06, 0.12], [0, 0.133], [0.06, 0.12], [0.09, 0.09]], 4)]], ['#c08a48', 0.004, [turned(0, 0, [[0.06, 0], [0.095, 0.055], [0.105, 0.1]], 1, 3)]], ['#8a4030', 0.0102, [0.028, 0.066].flatMap((y) => many(9, (n) => { const w = 0.07 + y * 0.38; const x = -w + ((n + 0.5) * 2 * w) / 9; return [[x - w / 9, y - 0.008], [x + w / 9, y - 0.008], [x, y + 0.01]] as Ring; }))], ['#e0b878', 0.0104, [box(0, 0.092, 0.216, 0.011), box(0, 0.045, 0.176, 0.005)]]]),
        ...k.piece('stone', 0.88, 0, 1, [['#8d857d', 0.0, [soft([[-0.06, 0], [-0.065, 0.03], [-0.02, 0.045], [0.05, 0.05], [0.06, 0.02], [0.055, 0]], 3)]], ['#a89f94', 0.0062, [soft([[-0.025, 0.045], [-0.02, 0.066], [0.02, 0.07], [0.03, 0.05], [0.0, 0.04]], 3)]]]),
      ]),
    ],
    ground: k.ground(shift(clay, 0.05), 'flags', { on: [
      // No flags here, but a floor of beaten clay, swept in circles; mats; and the day that comes in.
      k.laid(shift(clay, 0.03), [rect(-0.95, -0.7, 0.95, 0.7)]), k.laid(k.veil(0.07), many(8, (n): Outline => ({ ring: circle(0, -0.05, 0.2 + n * 0.12, 60, 0.6), holes: [circle(0, -0.05, 0.19 + n * 0.12, 60, 0.6)] })).map((o) => ({ ring: within(o.ring, [-0.95, -0.69, 0.95, 0.69]), holes: o.holes?.map((h) => within(h, [-0.949, -0.689, 0.949, 0.689])) })).slice(0, 5)),
      k.laid('#d9b56a', [rect(-0.36, 0.05, 0.4, 0.33)]), k.laid('#a8502f', [...many(10, (n) => rect(-0.35 + n * 0.0755, 0.062, -0.332 + n * 0.0755, 0.318)), rect(-0.36, 0.062, 0.4, 0.074), rect(-0.36, 0.306, 0.4, 0.318)]), k.laid('#4a3a34', many(9, (n): Ring => { const x = -0.303 + n * 0.0755; return [[x - 0.018, 0.19], [x, 0.15], [x + 0.018, 0.19], [x, 0.23]]; })), k.laid('#f0dcae', many(56, (n) => [0.042, 0.33].map((z) => rect(-0.357 + n * 0.0137, z, -0.352 + n * 0.0137, z + 0.012))).flat()),
      k.laid(`${sun}${mood.time === 'night' ? '3a' : '70'}`, [[[dx - 0.13, -0.5], [dx + 0.13, -0.5], [dx + 0.3, 0.12], [dx + 0.2, 0.26], [dx + 0.05, 0.3], [dx - 0.1, 0.26], [dx - 0.16, 0.12]]]), k.laid('#4a3a3470', [circle(-0.225, -0.22, 0.13, 26, 0.45)]),
    ] }),
    rows: { ...k.rows(0.68, 0.72), back: k.row(-0.2, 0.08, 0.24, [[-1, -0.05]]), middle: k.row(-0.02, 0.05, 0.3), front: k.row(0.26, 0, 0.36, [[-1, -0.66], [0.58, 1]]) },
    fire: k.burning([-0.22, 0.2, -0.05], 0.75, '#ff9a4a'),
    light: { dark: Math.max(0.45, mood.dark), much: mood.light.much * 0.8 },
  };
});

// ---- The long white room of a steamer ----

const steamerSaloon = room('in the saloon of a river steamer: white wood carved like lace, doors of cabins with painted panels, windows of coloured glass under the ceiling, a bar, a piano, a table for cards, brass lamps, the river behind the glass door; gamblers, a swindler, planters and their ladies, a captain’s dinner (Mark Twain, The Confidence-Man); it serves for a ship of the 19th century too', (k) => {
  const { d, mood, card, glows, lit } = k;
  const [red, green] = pick(d, [['#a5323c', '#3f7a6a'], ['#35607a', '#b5803a'], ['#7a3a55', '#3f6f7f']] as const);
  const [white, gold, wood] = ['#f3ecdb', '#cf9f45', '#6f4630'];
  const high: High = (x) => 1.12 + 0.1 * (1 - (x / HALF) ** 2);
  const bay = 0.262;
  const at = many(7, (n) => (n - 3) * bay);
  const glass = arch(0, 0.2, 0.19, 0.5, 16);
  const above = at.map((x) => { const t = high(x) - 0.09; return [[x - 0.105, 0.86], [x + 0.105, 0.86], ...line(10, (q) => [x + 0.105 - 0.21 * q, t - 0.012 - 0.05 * Math.abs(2 * q - 1) ** 2] as [number, number])] as Ring; });
  const day = mood.time === 'night' ? '#6f86b0' : blend(mood.low, '#fff2cc', 0.55);
  const bottle = (x: number, y: number, h: number, w: number): Ring => turned(x, y, [[w, 0], [w, h * 0.55], [w * 0.4, h * 0.72], [w * 0.4, h]], 1, 2);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0, 0.6]], half: 0.3, high: 0.8, from: 0.36, land: 'hills' }).concat([card('#7fa3a4', [rect(-0.2, 0.1, 0.2, 0.36)], 0.05, 0.2), card('#a9c6c2', many(8, (n) => ribbon([[-0.09 + (n % 3) * 0.05, 0.22 + n * 0.016], [-0.02 + (n % 3) * 0.05, 0.22 + n * 0.016]], 0.004, 0.002)), 0.055, 0.15, { thick: 0.002 }), card('#f6efde', [rect(-0.12, 0.3, 0.12, 0.31), ...many(9, (n) => rect(-0.1 + n * 0.025, 0.2, -0.096 + n * 0.025, 0.3))], 0.06, 0.05)])),
      stand(-0.5, [
        ...k.wall({ high, colour: white, holes: [glass], pattern: 'planks', second: shift(white, 0.025), far: 0.05 }),
        // Coloured glass under the ceiling, lit by the day or by the lamps on deck.
        { ...card('#e8c46a', above, 0.0125), tone: { top: blend('#f0cf7a', day, 0.35), glow: lit ? 0.45 : 0.75 } }, { ...card(red, above.map((r) => { const [l, b, e, t] = bounds(r); const x = (l + e) / 2; return circle(x, (b + t) / 2 - 0.008, 0.043, 20); }), 0.0195, 0, { thick: 0.002 }), tone: { top: blend(red, '#ff9a7a', 0.35), glow: lit ? 0.4 : 0.6 } }, { ...card(green, above.flatMap((r) => { const [l, b, e, t] = bounds(r); return [[l + 0.026, b + 0.03], [e - 0.026, b + 0.03], [l + 0.026, t - 0.06], [e - 0.026, t - 0.06]].map(([x, y]) => [[x - 0.02, y], [x, y - 0.024], [x + 0.02, y], [x, y + 0.024]] as Ring); }), 0.0196, 0, { thick: 0.002 }), tone: { top: blend(green, '#bff0d0', 0.3), glow: lit ? 0.4 : 0.6 } }, { ...card('#fbf0cf', above.map((r) => { const [l, b, e, t] = bounds(r); return star((l + e) / 2, (b + t) / 2 - 0.008, 0.034, 8, 0.45); }), 0.022, 0, { thick: 0.002 }), tone: { top: '#fff4d2', glow: lit ? 0.5 : 0.8 } },
        card(shift(white, 0.04), above.map((r) => ({ ring: grown(r, 0.014), holes: [r] })), 0.0242), card(gold, [rect(-HALF, 0.826, HALF, 0.838)], 0.023), card(shift(white, 0.03), [band(high, -0.05, 0.012)], 0.0235, 0, { high: 1.4 }), card(gold, [band(high, -0.055, -0.045), ...many(31, (n) => { const x = -0.9 + n * 0.06; return circle(x, high(x) - 0.018, 0.009, 9); })], 0.03, 0, { thick: 0.003, high: 1.4 }),
        // The doors of the cabins: red panels with a flower on each, a number in gold; and the one to the deck.
        card(shift(white, -0.09), at.filter((x) => x).map((x) => arch(x, 0, 0.176, 0.66, 14)), 0.0125), card(red, at.filter((x) => x).map((x) => arch(x, 0, 0.158, 0.645, 14)), 0.0188), card(shift(red, 0.1), at.filter((x) => x).map((x) => ({ ring: arch(x, 0.33, 0.118, 0.285, 14), holes: [arch(x, 0.342, 0.096, 0.262, 14)] })), 0.0252, 0, { thick: 0.003 }), card(shift(red, -0.07), at.filter((x) => x).flatMap((x) => many(8, (n) => box(x, 0.055 + n * 0.028, 0.114, 0.018))), 0.0253, 0, { thick: 0.003 }), card('#f0dcae', at.filter((x) => x).flatMap((x) => [star(x, 0.47, 0.027, 6, 0.55), leaf(x, 0.44, 0.06, -2.3, 0.24), leaf(x, 0.44, 0.06, -0.84, 0.24), leaf(x, 0.5, 0.05, 2.1, 0.24), leaf(x, 0.5, 0.05, 1.04, 0.24)]), 0.0254, 0, { thick: 0.003 }), card(gold, at.filter((x) => x).flatMap((x) => [circle(x, 0.47, 0.009, 9), circle(x + 0.062, 0.3, 0.0095, 10), box(x, 0.585, 0.02, 0.018)]), 0.0288, 0, { thick: 0.004 }),
        card(red, [{ ring: arch(0, 0, 0.222, 0.735, 18), holes: [glass] }], 0.0188), card(white, [frame(glass, 2, 3, 0.008, 0.012)], 0.0254), card(shift(red, 0.1), [-0.052, 0.052].map((x) => ({ ring: box(x, 0.03, 0.082, 0.135), holes: [box(x, 0.042, 0.06, 0.111)] })), 0.0255, 0, { thick: 0.003 }), card(gold, [circle(0.012, 0.18, 0.0095, 10)], 0.029),
        // Columns as thin as a candle, and lace of wood between them.
        card(shift(white, 0.05), many(8, (n) => (n - 3.5) * bay).map((x) => turned(Math.max(-0.905, Math.min(0.905, x)), 0, [[0.023, 0], [0.023, 0.045], [0.015, 0.058], [0.012, 0.3], [0.012, 0.64], [0.021, 0.655], [0.013, 0.672], [0.022, 0.7], [0.022, 0.83]], 1, 1)), 0.0318), card(shift(white, 0.05), at.map((x): Outline => ({ ring: [[x - bay / 2, 0.826], [x - bay / 2, 0.66], ...line(26, (t) => { const a = Math.PI * t; return [x - Math.cos(a) * bay * 0.44, 0.665 + Math.sin(a) * 0.098 - 0.007 * Math.abs(Math.sin(t * Math.PI * 9))] as [number, number]; }), [x + bay / 2, 0.66], [x + bay / 2, 0.826]], holes: [...[-1, 1].flatMap((q) => [circle(x + q * 0.093, 0.784, 0.0165, 12), circle(x + q * 0.052, 0.797, 0.01, 10), circle(x + q * 0.109, 0.746, 0.0075, 8)]), circle(x, 0.798, 0.0125, 10)] })), 0.0319), card(gold, at.flatMap((x) => [turned(x, 0.722, [[0.002, 0], [0.011, 0.014], [0.003, 0.032]])]).concat(many(8, (n) => (n - 3.5) * bay).map((x) => box(Math.max(-0.905, Math.min(0.905, x)), 0.67, 0.03, 0.008))), 0.0382, 0, { thick: 0.003 }),
      ]),
      stand(-0.38, [
        // The bar, with a glass behind it and all that is poured there.
        card(wood, [rect(-0.93, 0.27, -0.46, 0.78), [[-0.93, 0.78], [-0.46, 0.78], [-0.5, 0.82], [-0.6, 0.83], [-0.695, 0.875], [-0.79, 0.83], [-0.89, 0.82], [-0.93, 0.8]]], 0.0), card('#bcd0ce', [rect(-0.9, 0.31, -0.49, 0.74)], 0.0065, 0, { thick: 0.003 }), card('#e4efe9', [[[-0.84, 0.31], [-0.8, 0.31], [-0.62, 0.74], [-0.66, 0.74]], [[-0.77, 0.31], [-0.755, 0.31], [-0.575, 0.74], [-0.59, 0.74]]], 0.01, 0, { thick: 0.0015 }), card(shift(wood, 0.08), [rect(-0.91, 0.505, -0.48, 0.52), { ring: rect(-0.93, 0.29, -0.46, 0.765), holes: [rect(-0.9, 0.31, -0.49, 0.74)] }], 0.0118), ...[['#3f6650', 0], ['#8a4a2a', 1], ['#c98a3a', 2], ['#7a2f3c', 3]].map(([c, m], n) => card(c as string, many(12, (q) => q).filter((q) => q % 4 === m).map((q) => bottle(-0.875 + q * 0.0325, 0.52, 0.1 + ((q * 7) % 3) * 0.02, 0.011)), 0.0125 + n * 0.0002)), card('#f0e2c0', many(12, (q) => box(-0.875 + q * 0.0325, 0.535, 0.015, 0.022)), 0.019, 0, { thick: 0.002 }), card('#e6eef0', many(9, (q) => turned(-0.86 + q * 0.042, 0.33, [[0.009, 0], [0.002, 0.006], [0.002, 0.024], [0.011, 0.034], [0.012, 0.058]])), 0.0125, 0, { thick: 0.003 }),
      ]),
      stand(-0.3, [
        card(shift(wood, -0.03), [rect(-0.93, 0, -0.41, 0.27)], 0), card(shift(wood, 0.05), many(4, (n): Outline => ({ ring: box(-0.866 + n * 0.13, 0.04, 0.112, 0.185), holes: [box(-0.866 + n * 0.13, 0.054, 0.088, 0.157)] })), 0.0062, 0, { thick: 0.004 }), card(gold, [ribbon([[-0.93, 0.035], [-0.4, 0.035]], 0.009), ...many(4, (n) => star(-0.866 + n * 0.13, 0.132, 0.024, 4, 0.42))], 0.0105, 0, { thick: 0.004 }), card(shift(wood, 0.1), [rect(-0.93, 0.265, -0.395, 0.292)], 0.008), card('#e6eef0', [turned(-0.52, 0.292, [[0.014, 0], [0.017, 0.04]]), turned(-0.47, 0.292, [[0.014, 0], [0.017, 0.04]])], 0.0, 0, { thick: 0.004 }), card('#b5703a', [box(-0.52, 0.294, 0.026, 0.018), box(-0.47, 0.294, 0.026, 0.012), bottle(-0.6, 0.292, 0.12, 0.017)], 0.0045, 0, { thick: 0.004 }), card('#f0e2c0', [box(-0.6, 0.31, 0.024, 0.028)], 0.009, 0, { thick: 0.002 }),
        // The piano.
        card(shift(wood, -0.08), [rect(0.49, 0, 0.93, 0.44)], 0, 0, { part: 'piano' }), card(shift(wood, -0.02), [{ ring: rect(0.505, 0.235, 0.915, 0.425), holes: [rect(0.525, 0.255, 0.635, 0.405), rect(0.655, 0.255, 0.765, 0.405), rect(0.785, 0.255, 0.895, 0.405)] }, rect(0.475, 0.436, 0.945, 0.456), rect(0.5, 0.02, 0.92, 0.15)], 0.0065, 0, { part: 'piano' }), card(red, [0.58, 0.71, 0.84].map((x) => box(x, 0.257, 0.108, 0.146)), 0.0062, 0, { part: 'piano', thick: 0.002 }), card(gold, [0.58, 0.71, 0.84].flatMap((x) => [star(x, 0.33, 0.02, 8, 0.5), ...many(6, (n) => leaf(x + 0.024 * Math.cos((n * Math.PI) / 3 + 0.52), 0.33 + 0.024 * Math.sin((n * Math.PI) / 3 + 0.52), 0.03, (n * Math.PI) / 3 + 0.52, 0.24)), ribbon(line(16, (t) => [x - 0.042 + 0.084 * t, 0.276 - 0.008 * Math.sin(Math.PI * t)] as [number, number]), 0.004), ribbon(line(16, (t) => [x - 0.042 + 0.084 * t, 0.384 + 0.008 * Math.sin(Math.PI * t)] as [number, number]), 0.004)]), 0.0095, 0, { part: 'piano', thick: 0.002 }), card('#f8f1de', [rect(0.51, 0.19, 0.91, 0.216)], 0.0185, 0, { part: 'piano' }), card('#26232a', many(27, (n) => n).filter((n) => ![2, 6].includes(n % 7)).map((n) => rect(0.52 + n * 0.0142, 0.2, 0.527 + n * 0.0142, 0.216)), 0.0245, 0, { part: 'piano', thick: 0.003 }), card(wood, [rect(0.49, 0.17, 0.93, 0.192), rect(0.49, 0, 0.518, 0.175), rect(0.902, 0, 0.93, 0.175)], 0.0215, 0, { part: 'piano' }), card('#f6efde', [[[0.655, 0.4], [0.708, 0.405], [0.708, 0.475], [0.655, 0.47]], [[0.712, 0.405], [0.765, 0.4], [0.765, 0.47], [0.712, 0.475]]], 0.0128, 0, { part: 'piano', thick: 0.003 }), card('#4a4348', [0.665, 0.722].flatMap((x) => many(4, (n) => box(x + 0.017, 0.418 + n * 0.012, 0.034, 0.0025))), 0.0165, 0, { part: 'piano', thick: 0.0015 }),
        ...k.candles([[0.545, 0.456, 0.04], [0.875, 0.456, 0.04]], 0.0, 0.5, lit ? 0.4 : 0.2),
      ]),
      stand(-0.2, [
        // Lamps of brass that swing with the ship.
        ...[-0.26, 0.28].flatMap((x, n): Card[] => { const part = `lamp${n}`; const move = { how: 'rock', far: 0.03, takes: 5, about: [x, high(x)] as [number, number], after: n } as const; const y = 0.86; return [card(gold, [ribbon([[x, high(x) - 0.01], [x, y + 0.13]], 0.006), turned(x, y - 0.045, [[0.002, 0], [0.012, 0.01], [0.034, 0.026], [0.034, 0.045]]), { ring: circle(x, y + 0.04, 0.084, 28), holes: [circle(x, y + 0.04, 0.076, 28)] }, turned(x, y + 0.108, [[0.014, 0], [0.006, 0.02], [0.012, 0.034]], 1, 2)], 0.0002 * n, 0, { part, move, high: 1.3 }), glows('#ffdf9a', [turned(x, y, [[0.03, 0], [0.043, 0.025], [0.03, 0.055], [0.017, 0.075], [0.017, 0.1]], 1, 3)], 0.006 + 0.0002 * n, [x, y + 0.04, 1.0, 0.45], { part, move })]; }),
      ]),
      stand(0.43, [
        // The table for cards: a hand laid down, a heap of money, and the ace that fell under it. A palm in a brass tub.
        card(shift(wood, -0.04), [turned(-0.76, 0, [[0.075, 0], [0.06, 0.012], [0.018, 0.03], [0.014, 0.09], [0.03, 0.115]], 1, 2)], 0.0, 0, { part: 'table' }), card(wood, [soft([[-0.92, 0.122], [-0.9, 0.108], [-0.76, 0.1], [-0.62, 0.108], [-0.6, 0.122], [-0.76, 0.13]], 4)], 0.0062, 0, { part: 'table' }), card('#3f7a5a', [soft([[-0.905, 0.13], [-0.76, 0.112], [-0.615, 0.13], [-0.76, 0.146]], 5)], 0.0125, 0, { part: 'table', thick: 0.004 }), card('#f8f3e6', [...many(5, (n) => { const a = (n - 2) * 0.24; const [c, s] = [Math.cos(a), Math.sin(a)]; return [[-0.016, 0], [0.016, 0], [0.016, 0.052], [-0.016, 0.052]].map(([u, v]) => [-0.82 + u * c + v * s + n * 0.004, 0.128 - u * s + v * c] as const); }), [[-0.672, 0.002], [-0.63, 0.002], [-0.622, 0.018], [-0.664, 0.018]]], 0.0165, 0, { part: 'table', thick: 0.003 }), card(red, [...many(5, (n) => { const a = (n - 2) * 0.24; return circle(-0.82 + 0.03 * Math.sin(a) + n * 0.004, 0.128 + 0.03 * Math.cos(a), 0.006, 6); }), circle(-0.647, 0.01, 0.0045, 6)], 0.0198, 0, { part: 'table', thick: 0.002 }), card(gold, many(9, (n) => box(-0.715 + (n % 3) * 0.023, 0.127 + Math.floor(n / 3) * 0.0065 * ((n % 3) + 1) * 0.6, 0.02, 0.006)), 0.0168, 0, { part: 'table' }),
        ...k.plant(0.75, 0, 0.26, 0.0, '#c9973f', 'palm'),
      ]),
    ],
    ground: k.ground('#b98a5c', 'planks', { on: k.runner({ x: 0, at: 0.06, wide: 0.3, deep: 0.62, field: red, border: shift(green, -0.04), accent: gold }) }),
    rows: { ...k.rows(0.68, 0.7), back: k.row(-0.2, 0.08, 0.24, [[-1, -0.38], [0.46, 1]]), middle: k.row(-0.02, 0.05, 0.3), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [0.6, 1]]) },
    fire: lit ? k.burning([0, 0.8, 0.0], 0.75, '#ffd695') : undefined,
  };
});

export const INDOORS: Record<string, Place> = { glasshouse, cellar, mortuary, stairwell, 'palace room': palaceRoom, 'hut inside': hutInside, 'steamer saloon': steamerSaloon };
