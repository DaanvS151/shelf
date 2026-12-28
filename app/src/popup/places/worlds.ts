/** What the second wave asked for: the bridge of an elegant starship, a splendid city that rots, a laboratory of today. */
import { between, circle, line, star } from '../draw';
import { blend, shift } from '../colour';
import type { Ring } from '../cut';
import type { Card } from '../scene';
import { finished } from './abroad';
import { HALF, heaven, type Making, type Place } from './common';
import { outside } from './nature';
import { bounds, flow, many, pick, rect, ribbon, room, soft, stand, tools, turned, within, type High, type Point, type Shape } from './room';
import { Pile, beam, count, glow, lathe, mix, rope, rows, side, type Spot } from './town';

const two = [-1, 1] as const;
/** A box with round corners. */
const pill = (x: number, y: number, w: number, h: number, r = Math.min(w, h) / 2, steps = 5): Ring => ([[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const).flatMap(([p, q, n]) => line(steps, (t) => { const a = ((n + t) * Math.PI) / 2; return [x + p * (w / 2 - r) + r * Math.cos(a), y + h / 2 + q * (h / 2 - r) + r * Math.sin(a)] as [number, number]; }));

/* ---- A ship that somebody was proud of ---- */

const starshipBridge = room('on the bridge of a bright, new, elegant starship: white rounded walls, a wide dark window full of stars, a control panel of marble with small screens, a tall drinks machine with a cup under its spout; a stolen ship of the future, a captain, a crew between the stars, a computer that talks (The Restaurant at the End of the Universe); for a grim one take "alien ship", for astronauts of our own time "space capsule"', (k) => {
  const { d, mood, card } = k;
  const [body, trim, shine, slab] = pick(d, [['#2f8c94', '#d8a94a', '#8ff0ea', '#9fc4b4'], ['#d9694f', '#d8b06a', '#9fdcff', '#c3a9b8'], ['#5a63ae', '#d9a860', '#a8e6ff', '#a9b8cf']] as const);
  const [cx, cy, a0, b0] = [0, 0.63, 0.62, 0.225];
  /** Round about the window: 1 at its own edge, and further out the wall. */
  const oval = (a: number, b: number, t: number, p = 2.7): Spot => { const [c, q] = [Math.cos(t), Math.sin(t)]; const x = a * Math.sign(c) * Math.abs(c) ** (2 / p); return [cx + x, cy + b * Math.sign(q) * Math.abs(q) ** (2 / p) + 0.035 * (1 - (x / a) ** 2)]; };
  const ringOf = (by: number, steps = 64): Ring => many(steps, (n) => oval(a0 + by, b0 + by, (n / steps) * Math.PI * 2));
  const high: High = (x) => 0.66 + 0.46 * (1 - Math.min(1, Math.abs(x) / 0.99) ** 3) ** (1 / 3);
  const window = ringOf(0);
  // The wall is laid out in white petals round the window.
  const petals = many(14, (n): Ring => { const [p, q] = [((n + 0.04) / 14) * Math.PI * 2, ((n + 0.96) / 14) * Math.PI * 2]; const by = (u: number, a: number, b: number) => line(6, (t) => { const [x, y] = oval(a, b, mix(p, q, u ? t : 1 - t)); return [x, Math.min(y, high(x) - 0.03)] as [number, number]; }); return [...by(1, a0 + 0.085, b0 + 0.085), ...by(0, 0.9, 0.46)]; }).map((r) => within(r, [-HALF, 0.02, HALF, 1.2])).filter((r) => r.length > 2);
  const arcOf = (s: number, x: number, wide: number, end: number): Ring => ribbon(flow([[s * x, 0], [s * (x + 0.05), 0.3], [s * (x + 0.02), 0.62], [s * (x - 0.13), 0.88], [s * (x - 0.36), 1.02], [s * (x - 0.6), 1.075], [s * 0.001, 1.09]], 6), wide, end);
  // The spiral of another galaxy, seen from the side.
  const [gx, gy, lean] = [-0.27, 0.7, 0.42];
  const tilt = (u: number, v: number): Spot => [gx + u * Math.cos(lean) - v * Math.sin(lean), gy + u * Math.sin(lean) + v * Math.cos(lean)];
  const disc = (r: number, flat = 0.34): Ring => circle(0, 0, r, 36, flat).map(([u, v]) => tilt(u, v));
  const arm = (from: number, r: number, wide: number): Ring => ribbon(line(26, (t) => { const a = from + t * 3.9; const q = r * (0.16 + 0.84 * t); return tilt(q * Math.cos(a), q * Math.sin(a) * 0.34) as [number, number]; }), wide, 0.003);
  const space = (colour: string, shapes: readonly Shape[], lift: number, glow: number, more: Partial<Card> = {}): Card => ({ ...card(colour, shapes, lift), tone: { top: colour, glow }, thick: 0.002, ...more });
  const mx = 0.7; // where the drinks come from
  const M = (r: Ring): Ring => r.map(([x, y]) => [mx + x, y] as const);
  const [milk, seam, shade] = ['#f4f2ee', '#c3c9d6', '#dcdee6'];
  /** White, and it stays white: the walls themselves give a little light. */
  const white = (shapes: readonly Shape[], lift: number, more: Partial<Card> = {}): Card => ({ ...card(milk, shapes, lift), tone: { top: '#fbf8f1', low: '#dfe3ee', high: 0.75, glow: 0.24 }, ...more });
  const keys = many(3 * 13, (n): Spot => { const [c, r] = [(n % 13) - 6, Math.floor(n / 13)]; return [c * (0.0475 - r * 0.0012), 0.2 + r * 0.02 + 0.004 * (1 - (c / 6) ** 2)]; });
  return {
    layers: [
      stand(-0.6, [
        { shapes: [{ ring: rect(-0.72, 0.3, 0.72, 0.98) }], tone: { top: '#0b1030', low: '#2b1f58', high: 0.95, glow: 0.5 } },
        space('#241d56', [soft([[-0.7, 0.42], [-0.3, 0.46], [0.1, 0.62], [0.5, 0.66], [0.7, 0.86], [0.7, 0.98], [0.3, 0.86], [-0.1, 0.8], [-0.5, 0.62], [-0.7, 0.58]], 5)], 0.004, 0.6), space('#3a2d74', [soft([[-0.2, 0.55], [0.16, 0.66], [0.5, 0.7], [0.7, 0.9], [0.4, 0.84], [0.1, 0.78], [-0.1, 0.68]], 5)], 0.007, 0.65),
        space('#4a4192', [disc(0.2)], 0.011, 0.7), space('#8f86d8', [arm(0.3, 0.2, 0.03), arm(0.3 + Math.PI, 0.2, 0.03)], 0.014, 0.9), space('#ffe3b0', [disc(0.052, 0.55)], 0.018, 1.2), space('#fff8e4', [disc(0.026, 0.6)], 0.021, 1.5),
        space('#dfe6ff', many(110, () => circle(between(d, -0.62, 0.62), between(d, 0.4, 0.92), between(d, 0.0025, 0.0048), 6)), 0.0165, 1.2), space('#fff3cf', many(20, () => star(between(d, -0.6, 0.6), between(d, 0.42, 0.9), between(d, 0.009, 0.016), 4, 0.32)), 0.0225, 1.5),
        space('#ffffff', [star(0.3, 0.75, 0.042, 8, 0.24), star(0.05, 0.52, 0.026, 8, 0.24)], 0.024, 1.7, { part: 'stars', shine: { at: [0.3, 0.75], wide: 0.35, much: 0.35, colour: '#cfe0ff' } }),
      ]),
      stand(-0.5, [
        ...k.wall({ high, colour: seam, holes: [window], pattern: 'none', far: 0.06 }),
        white(petals, 0.005), card(shade, [[0.0], [1.0]].map(([n]) => pill((n ? 1 : -1) * 0.79, 0.2, 0.1, 0.11, 0.02)), 0.0115, 0.03),
        card(shade, [{ ring: ringOf(0.07), holes: [ringOf(0.004)] }], 0.0125, 0.02), k.glows(shine, [{ ring: ringOf(0.052), holes: [ringOf(0.041)] }], 0.0195, [0, 0.62, 1.5, 0.26, shine], { always: true, thick: 0.003 }), card(trim, [{ ring: ringOf(0.024), holes: [ringOf(-0.002)] }, ...two.map((s) => ribbon(flow([[s * 0.2, 0.41], [s * 0.232, 0.62], [s * 0.232, 0.875]], 4), 0.013))], 0.0205, 0.02),
      ]),
      stand(-0.42, [
        card(shift(seam, -0.05), two.map((s) => arcOf(s, 0.8, 0.08, 0.04)), 0, 0.04), white(two.map((s) => arcOf(s, 0.806, 0.05, 0.02)), 0.007),
        k.glows(shine, two.map((s) => ribbon(flow([[s * 0.846, 0.08], [s * 0.856, 0.3], [s * 0.826, 0.6], [s * 0.74, 0.8]], 6), 0.007, 0.004)), 0.0145, undefined, { always: true, thick: 0.002 }),
      ]),
      stand(-0.36, [
        // Where they steer: a white bow with a slab of marble on it, and small screens that float above.
        card(shift(seam, -0.04), [[...flow([[-0.36, 0], [-0.4, 0.09], [-0.5, 0.205]], 4), ...flow([[0.5, 0.205], [0.4, 0.09], [0.36, 0]], 4)]], 0, 0.02), white([[...flow([[-0.3, 0.014], [-0.34, 0.1], [-0.43, 0.2]], 4), ...flow([[0.43, 0.2], [0.34, 0.1], [0.3, 0.014]], 4)]], 0.007), k.glows(shine, [rect(-0.3, 0.03, 0.3, 0.039)], 0.0145, undefined, { always: true, thick: 0.002 }), card(trim, [ribbon(flow([[-0.17, 0.16], [0, 0.09], [0.17, 0.16]], 6), 0.007), circle(0, 0.142, 0.021, 20)], 0.0146, 0, { thick: 0.003 }), white([circle(0, 0.142, 0.0135, 16)], 0.018, { thick: 0.002 }),
        // The screens stand on its far edge.
        ...[[-0.3, 0.17, 0.09], [0, 0.22, 0.1], [0.3, 0.17, 0.09]].flatMap(([x, w, h], n): Card[] => { const [y, bow] = [0.29, 0.012]; const pane = (g: number): Ring => [...line(8, (t) => [x + (t - 0.5) * (w + g * 2) , y - g - bow * Math.sin(t * Math.PI)] as [number, number]), ...line(8, (t) => [x - (t - 0.5) * (w * 1.1 + g * 2), y + h + g - bow * Math.sin(t * Math.PI)] as [number, number])]; const at = 0.0008 * n; const lines: Ring[] = n === 1 ? [{ r: 0.036 }, { r: 0.02 }].map(({ r: q }) => [...circle(0, y + h * 0.42, q, 22, 0.8), ...[...circle(0, y + h * 0.42, q - 0.0045, 22, 0.8)].reverse()]) : [ribbon(line(18, (t) => [x + (t - 0.5) * w * 0.78, y + h * (0.42 + 0.24 * Math.sin(t * 11 + n * 2) * Math.sin(t * 3.1 + 0.1))] as [number, number]), 0.005)]; const dots = n === 1 ? [[-0.075, 0.6], [-0.075, 0.42], [-0.075, 0.24], [0.075, 0.6], [0.075, 0.42], [0.075, 0.24]].map(([a, b]) => rect(x + a - 0.018, y + h * b, x + a + 0.018, y + h * b + 0.006)) : []; return [{ ...card(trim, [{ ring: pane(0.007), holes: [pane(0)] }, rect(x - 0.006, 0.262, x + 0.006, 0.284)], 0.004 + at) }, { ...card('#1c4a66', [pane(0.002)], 0.0015 + at, 0, { thick: 0.0035, part: 'screens' }), tone: { top: blend(shine, '#1c4a78', 0.62), low: '#17305c', high: y + h, glow: 0.8 } }, { ...card(shine, [...lines, ...dots], 0.0055 + at, 0, { thick: 0.0015, part: 'screens' }), tone: { top: n === 1 ? '#ffd98a' : '#dffcff', glow: 1.4 } }]; }),
        card(slab, [[...line(16, (t) => [-0.535 + 1.07 * t, 0.19 - 0.01 * Math.sin(t * Math.PI)] as [number, number]), ...line(16, (t) => [0.47 - 0.94 * t, 0.272 + 0.012 * Math.sin(t * Math.PI)] as [number, number])]], 0.015), card(shift(slab, -0.14), [[...line(16, (t) => [-0.535 + 1.07 * t, 0.178 - 0.01 * Math.sin(t * Math.PI)] as [number, number]), ...line(16, (t) => [0.535 - 1.07 * t, 0.193 - 0.01 * Math.sin(t * Math.PI)] as [number, number])]], 0.0215),
        card(shift(slab, 0.15), [ribbon(flow([[-0.51, 0.205], [-0.43, 0.236], [-0.38, 0.229], [-0.32, 0.272]], 5), 0.01, 0.003), ribbon(flow([[0.52, 0.202], [0.45, 0.222], [0.41, 0.25], [0.35, 0.274]], 5), 0.011, 0.003), ribbon(flow([[-0.46, 0.262], [-0.42, 0.244], [-0.36, 0.25]], 5), 0.006, 0.002), ribbon(flow([[0.47, 0.262], [0.43, 0.24], [0.38, 0.216]], 5), 0.006, 0.002)], 0.0215, 0, { thick: 0.0015 }), card(shift(slab, -0.16), [ribbon(flow([[-0.49, 0.225], [-0.42, 0.216], [-0.36, 0.236]], 5), 0.005, 0.001), ribbon(flow([[0.5, 0.232], [0.44, 0.206], [0.37, 0.235]], 5), 0.005, 0.001)], 0.0217, 0, { thick: 0.0015 }),
        ...[0, 1, 2].map((q) => ({ ...k.glows(['#fbf8ee', '#ffb648', shine][q], keys.filter((_, n) => (n % 5 !== 2 ? 0 : n % 2 ? 1 : 2) === q).map(([x, y]) => pill(x, y, 0.034, 0.012, 0.005, 2)), 0.0235 + q * 0.0001, undefined, { always: true, thick: 0.003 }), ...(!q && { tone: { top: '#fbf8ee', glow: 0.35 } }) })),
      ]),
      // A lamp like a halo.
      stand(-0.34, [
        card(trim, [{ ring: circle(0, 1.06, 0.3, 40, 0.13), holes: [circle(0, 1.064, 0.258, 40, 0.11)] }, ...two.map((s) => rect(s * 0.2 - 0.002, 1.085, s * 0.2 + 0.002, 1.15))], 0), k.glows('#fff3d2', [{ ring: circle(0, 1.056, 0.292, 40, 0.12), holes: [circle(0, 1.062, 0.268, 40, 0.108)] }], 0.0075, [0, 1.04, 1.1, 0.26, '#fff0d0'], { always: true, thick: 0.003 }),
      ]),
      stand(-0.13, [
        // It is as tall as a person, it has one round eye, and it means so well.
        card(shift(body, -0.12), [M(pill(0, 0, 0.32, 0.05, 0.02)), M(pill(0, 0.02, 0.29, 0.71, 0.12, 8))], 0, 0, { part: 'drinks' }), card(body, [M(pill(0, 0.045, 0.264, 0.672, 0.108, 8))], 0.007, 0, { part: 'drinks', high: 0.7 }), card(shift(body, 0.1), [M(ribbon(flow([[-0.114, 0.1], [-0.114, 0.58], [-0.1, 0.65], [-0.06, 0.692]], 5), 0.012, 0.004))], 0.0135, 0, { part: 'drinks', thick: 0.0015 }),
        card(trim, [{ ring: M(pill(0, 0.128, 0.2, 0.26, 0.036)), holes: [M(pill(0, 0.14, 0.176, 0.236, 0.028))] }, { ring: M(circle(0, 0.565, 0.072, 30)), holes: [M(circle(0, 0.565, 0.055, 28))] }, M(rect(-0.108, 0.094, 0.108, 0.102)), M(rect(-0.108, 0.074, 0.108, 0.082))], 0.0138, 0, { part: 'drinks' }), card('#1f2b40', [M(pill(0, 0.138, 0.18, 0.24, 0.028)), M(circle(0, 0.565, 0.057, 28)), ...many(4, (n) => M(pill(0, 0.41 + n * 0.0165, 0.11 - Math.abs(n - 1.5) * 0.014, 0.008, 0.004, 2)))], 0.0136, 0, { part: 'drinks', thick: 0.003 }),
        k.glows('#ffc75a', [M(circle(0, 0.565, 0.044, 26))], 0.0175, [mx, 0.565, 0.42, 0.5, '#ffc266'], { always: true, part: 'drinks', thick: 0.003 }), card('#fff6d8', [M(circle(-0.013, 0.579, 0.013, 12))], 0.0215, 0, { part: 'drinks', thick: 0.0015, tone: { top: '#fff6d8', glow: 1.2 } }), k.glows('#d9f3f2', [M(rect(-0.076, 0.36, 0.076, 0.369))], 0.0176, [mx, 0.27, 0.3, 0.35, '#e8fbff'], { always: true, part: 'drinks', thick: 0.0015 }),
        // The spout, what comes out of it, and what it isn't.
        card('#e9e6de', [M([[-0.036, 0.378], [0.036, 0.378], [0.028, 0.342], [0.012, 0.332], [0.012, 0.308], [-0.012, 0.308], [-0.012, 0.332], [-0.028, 0.342]]), M(pill(0, 0.136, 0.182, 0.018, 0.006, 2))], 0.021, 0, { part: 'drinks' }), card('#a8652f', [M(rect(-0.0045, 0.21, 0.0045, 0.31))], 0.0205, 0, { part: 'drinks', thick: 0.002 }),
        card('#fbfaf6', [M([[-0.034, 0.154], [0.034, 0.154], [0.049, 0.254], [-0.049, 0.254]])], 0.0225, 0, { part: 'drinks' }), card('#a8652f', [M([[-0.0405, 0.196], [0.0405, 0.196], [0.0445, 0.222], [-0.0445, 0.222]])], 0.0296, 0, { part: 'drinks', thick: 0.0015 }), card('#f3ead6', [-0.092, 0.092].flatMap((x) => [0, 1, 2].map((n) => M(circle(x, 0.42 + n * 0.028, 0.0085, 10)))), 0.0137, 0, { part: 'drinks' }),
      ]),
      stand(0.46, [
        ...k.plant(-0.83, 0, 0.2, 0, '#eeece8', 'broad'),
        // A few that he didn't drink.
        card('#fbfaf6', [[[0.8, 0], [0.845, 0], [0.856, 0.075], [0.789, 0.075]], [[0.655, 0.012], [0.72, 0], [0.728, 0.062], [0.656, 0.05]]], 0), card('#cfd6de', [pill(0.8225, 0.071, 0.074, 0.009, 0.004, 2), soft([[0.724, -0.0], [0.735, 0.012], [0.738, 0.05], [0.728, 0.064], [0.716, 0.05], [0.713, 0.012]], 3)], 0.007), card('#a8652f', [[[0.7965, 0.026], [0.8485, 0.026], [0.852, 0.05], [0.793, 0.05]]], 0.0072, 0, { thick: 0.0015 }),
      ]),
    ],
    ground: { ...k.floor('#b3bbcc'), flat: [
      ...[1.06, 0.9, 0.74, 0.58].map((r, n) => k.laid(n % 2 ? '#a9b5c9' : '#c6ccd8', [within(circle(0, -0.42, r, 60, 0.92), [-0.955, -0.7, 0.955, 0.7])])), ...[0.905, 0.585].map((r) => k.laid(trim, [{ ring: within(circle(0, -0.42, r, 60, 0.92), [-0.955, -0.7, 0.955, 0.7]), holes: [within(circle(0, -0.42, r - 0.011, 60, 0.92), [-0.95, -0.69, 0.95, 0.69])] }])),
      k.laid('#98a3ba', count(9, (n) => { const a = (n + 0.5) * (Math.PI / 9); return ribbon([[0.905 * Math.cos(a), -0.42 + 0.905 * 0.92 * Math.sin(a)], [0.59 * Math.cos(a), -0.42 + 0.59 * 0.92 * Math.sin(a)]], 0.008); }).map((r) => within(r, [-0.955, -0.7, 0.955, 0.7])).filter((r) => r.length > 2)), k.laid('#a8652f99', [circle(0.62, 0.5, 0.06, 18, 0.5)]),
    ] },
    rows: { ...k.rows(0.62), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [0.5, 1]]), front: k.row(0.28, 0, 0.36, [[0.58, 1]]) },
    fire: { at: [0, 0.8, 0.1], colour: '#fff1d8', much: 0.7 },
    light: { dark: 0.5 + 0.2 * mood.dark, key: '#fbf8ff', much: 3.3 - 0.5 * mood.dark, sky: '#dde4f8', floor: '#a9a6b6', soft: 1.35, behind: '#1b1c40' },
  };
});

/* ---- The finest city in the world, ten years after ---- */

const SLIME = '#5d4426';
/** What runs down from an edge: a rim that hangs in drops, long ones and short ones. */
function drips(d: Making['d'], from: number, to: number, y: number, long: number, step = 0.03): { ring: Ring; runs: [x: number, foot: number, wide: number][] } {
  const n = Math.max(2, Math.round((to - from) / step));
  const all = count(n, () => between(d, 0.6, 1.4));
  const sum = all.reduce((a, b) => a + b, 0);
  const runs: [number, number, number][] = [];
  let x1 = to;
  const under = all.flatMap((part): Spot[] => {
    const w = (part / sum) * (to - from);
    const x = x1 - w / 2;
    x1 -= w;
    const far = d();
    const deep = long * (far < 0.3 ? between(d, 0.7, 1) : far < 0.6 ? between(d, 0.3, 0.55) : between(d, 0.06, 0.18));
    const r = w * between(d, 0.2, 0.3);
    if (deep > long * 0.25) runs.push([x, y - deep, r]);
    return [[x + w * 0.5, y - 0.007], [x + w * 0.34, y - 0.016], [x + r, y - Math.min(0.034, deep * 0.5)], [x + r * 0.72, y - deep * 0.72], ...line(6, (t) => [x + r * 1.05 * Math.cos(t * Math.PI), y - deep - r * 1.1 * Math.sin(t * Math.PI)] as [number, number]), [x - r * 0.72, y - deep * 0.72], [x - r, y - Math.min(0.034, deep * 0.5)], [x - w * 0.34, y - 0.016]];
  });
  return { ring: [[from, y - 0.006], [from + 0.004, y + 0.007], ...count(4, (k): Spot => [mix(from, to, (k + 1) / 5), y + between(d, 0.007, 0.013)]), [to - 0.004, y + 0.007], [to, y - 0.006], ...under], runs };
}
/** Slime on this layer: dark, and a wet shine along it. */
const ooze = (p: Pile, x: number, y: number, wide: number, long: number, level = 7) => {
  const { ring, runs } = drips(p.d, x - wide / 2, x + wide / 2, y, long, Math.max(0.03, wide / 9));
  p.put(level, SLIME, [ring], { thick: 0.004 }).put(level + 0.5, shift(SLIME, 0.13), runs.filter(([, b]) => b < y - long * 0.45).map(([a, b, q]) => rope([[a - q * 0.35, b + q * 0.5], [a - q * 0.3, mix(b, y, 0.4)]], q * 0.6, q * 0.15)), { thick: 0.0015 });
};
/** An arch that comes to a point with a swing, as over the windows of a palace in a fairy tale. */
const ogee = (x: number, y: number, w: number, h: number): Ring => lathe(x, y, [[w / 2, 0], [w / 2, h - w * 0.95], [w * 0.47, h - w * 0.68], [w * 0.34, h - w * 0.42], [w * 0.16, h - w * 0.24], [w * 0.05, h - w * 0.1], [0, h + w * 0.08]]);
/** A dome like an onion, `r` wide to each side; `broken`: a piece fell out of it, and one sees its ribs. */
function onion(p: Pile, x: number, y: number, r: number, colour: string, gold: string, broken: 0 | 1 | -1, level = 5) {
  const half = flow([[0.86, 0], [1.03, 0.24], [1.04, 0.5], [0.9, 0.82], [0.62, 1.12], [0.32, 1.36], [0.12, 1.6], [0.02, 1.9]].map(([a, b]): Spot => [a * r, b * r]), 4);
  const whole = lathe(x, y, half);
  p.put(level - 0.6, p.open(gold), [rectOf(x, y - r * 0.12, r * 2.0, r * 0.16)]);
  if (!broken) {
    p.put(level, p.open(colour), [whole]).put(level + 0.5, p.open(shift(colour, 0.08)), [[...half.map(([a, b]) => [x - a * 0.9, y + b] as const), ...[...half].reverse().map(([a, b]) => [x - a * 0.52, y + b] as const)]], { thick: 0.002 });
    p.put(level + 0.6, shift(colour, -0.12), [-0.5, 0.06, 0.6].map((k) => rope(half.map(([a, b]) => [x + a * k, y + b] as const), 0.004, 0.002)), { thick: 0.0015 });
    p.put(level + 0.7, gold, [lathe(x, y + r * 1.82, [[r * 0.1, 0], [r * 0.05, r * 0.12], [r * 0.13, r * 0.24], [r * 0.04, r * 0.36], [0, r * 0.66]])]);
    return;
  }
  // Its ribs still stand, the skin only on one side.
  p.put(level - 0.5, '#4a3a38', [lathe(x, y, half.map(([a, b]): Spot => [a * 0.96, b * 0.62]))]);
  p.put(level - 0.2, shift(colour, -0.16), [...[-1, -0.55, 0.0, 0.55, 1].map((k) => rope(half.slice(0, k ? undefined : 20).map(([a, b]) => [x + a * k * 0.97, y + b] as const), r * 0.09, r * 0.05)), rectOf(x, y + r * 0.62, r * 1.92, r * 0.07)], { thick: 0.004 });
  const jag: Spot[] = [[0.2, 0], [0.02, 0.2], [0.24, 0.38], [-0.02, 0.6], [-0.22, 0.72], [-0.16, 0.92], [-0.44, 1.0]];
  p.put(level, p.open(colour), [[...jag.map(([a, b]) => [x - broken * a * -1 * r, y + b * r] as const), ...half.filter(([, b]) => b < r * 1.06).reverse().map(([a, b]) => [x - broken * a, y + b] as const)], [...half.filter(([, b]) => b < r * 0.4).map(([a, b]) => [x + broken * a, y + b] as const), [x + broken * r * 0.8, y + r * 0.3], [x + broken * r * 0.66, y + r * 0.42], [x + broken * r * 0.5, y + r * 0.16], [x + broken * r * 0.2, y + r * 0.1], [x + broken * r * 0.2, y]]]);
}
const rectOf = (x: number, y: number, w: number, h: number): Ring => rect(x - w / 2, y, x + w / 2, y + h);

interface Splendour { wall: string; trim: string; roof: string; gold: string; top: 'dome' | 'broken' | 'jagged' | 'spire'; floors: number; way?: 1 | -1 }
/** A tall slender house that was somebody's pride: pillars at its corners, carved bands, windows like flames, and slime on all of it. */
function pride(p: Pile, x: number, w: number, h: number, { wall, trim, roof, gold, top, floors, way = 1 }: Splendour) {
  const { d } = p;
  const [l, r, f] = [x - w / 2, x + w / 2, h / floors];
  const dark = '#2c2630';
  const holes: Ring[] = [];
  const jag: Spot[] = top === 'jagged' ? [[r, h * 0.78], [r - w * 0.12, h * 0.83], [r - w * 0.2, h * 0.8], [r - w * 0.36, h * 0.91], [r - w * 0.5, h * 0.88], [r - w * 0.62, h * 0.99], [r - w * 0.82, h * 0.97], [l, h * 1.04]].map(([a, b]): Spot => [way > 0 ? a : 2 * x - a, b]) : [];
  const upper = (a: number) => { if (top !== 'jagged') return h; const t = way > 0 ? (r - a) / w : (a - l) / w; return h * (0.76 + 0.24 * t); };
  p.put(0, dark, [top === 'jagged' ? [[l + 0.008, 0], [r - 0.008, 0], [r - 0.008, upper(r) * 0.94], [l + 0.008, upper(l) * 0.94]] : rect(l + 0.008, 0, r - 0.008, h - 0.01)]);
  const slim = w < 0.15;
  const spots = slim ? [0] : [-0.21, 0.21];
  for (let n = 0; n < floors; n++) {
    const y = n * f;
    const [ww, wh] = [w * (slim ? 0.36 : 0.23), f * 0.6];
    if (!n) {
      const door = ogee(x, 0.0, w * 0.4, f * 0.8);
      holes.push(door);
      p.put(3, trim, [{ ring: ogee(x, 0, w * 0.56, f * 0.94), holes: [door] }]).put(4, trim, [rectOf(x, 0, w * 0.62, f * 0.06)]);
      p.put(4.2, gold, two.map((k) => circle(x + k * w * 0.34, f * 0.66, w * 0.045, 10)), { thick: 0.003 });
      continue;
    }
    for (const k of spots) {
      const cx = x + k * w;
      if (y + wh + f * 0.3 > upper(cx - 0.02) || y + wh + f * 0.3 > upper(cx + 0.02)) continue;
      const hole = ogee(cx, y + f * 0.2, ww, wh);
      holes.push(hole);
      p.put(3, trim, [{ ring: ogee(cx, y + f * 0.185, ww * 1.5, wh * 1.16), holes: [hole] }, rectOf(cx, y + f * 0.15, ww * 1.7, f * 0.045)]);
      // What is left of the bars.
      if (d() < 0.7) p.put(1, shift(trim, -0.1), [rectOf(cx, y + f * 0.2, ww * 0.1, wh * between(d, 0.4, 0.9))], { thick: 0.002 });
      if (d() < 0.5) ooze(p, cx, y + f * 0.165, ww * 1.6, f * between(d, 0.35, 0.75));
    }
  }
  p.put(2, wall, [{ ring: top === 'jagged' ? [[l, 0], [r, 0], ...(way > 0 ? jag : [...jag].reverse())] : rect(l, 0, r, h), holes }]);
  // Pillars, bands with carving, and lozenges in them.
  const pillar = w * 0.085;
  p.put(3, trim, two.map((k) => { const a = x + k * (w / 2 - pillar * 0.45); return rectOf(a, 0, pillar, upper(a) - f * 0.06); }));
  for (let n = 1; n <= floors; n++) {
    const y = n * f;
    if (y > Math.min(upper(l), upper(r)) + 0.004) continue;
    p.put(4, trim, [rectOf(x, y - f * 0.055, w * 1.05, f * 0.1)]).put(5, shift(wall, -0.16), count(Math.round(w / 0.028), (c, all = Math.round(w / 0.028)) => { const a = l + ((c + 0.5) * w) / all; return c % 2 ? [[a - 0.008, y - f * 0.005], [a, y - f * 0.04], [a + 0.008, y - f * 0.005], [a, y + f * 0.03]] : circle(a, y - f * 0.005, 0.0045, 8); }), { thick: 0.002 });
  }
  // Damp that climbs up from below, and patches where the plaster fell.
  const tide = f * between(d, 0.5, 0.95);
  p.put(2.6, blend(wall, SLIME, 0.42), [{ ring: [[l, 0], [r, 0], ...line(9, (t) => [r - w * t, tide * (0.7 + 0.34 * Math.sin(t * 7 + x * 9) + 0.12 * Math.sin(t * 17))] as [number, number])], holes: [ogee(x, 0.0004, w * 0.42, f * 0.8)] }], { thick: 0.002 });
  // Cracks.
  const crack = (a: number, b: number, long: number, q: number): Ring => rope([[a, b], [a + q * 0.012, b - long * 0.28], [a - q * 0.004, b - long * 0.5], [a + q * 0.016, b - long * 0.78], [a + q * 0.01, b - long]], 0.0065, 0.0015);
  p.put(3.4, dark, [crack(x + way * w * 0.38, upper(x + way * w * 0.38) * 0.97, h * 0.24, -way), crack(x - way * w * 0.02, f * 1.98, f * 0.7, way)], { thick: 0.0015 });
  if (top === 'dome' || top === 'broken') {
    p.put(4, trim, [rectOf(x, h, w * 1.16, 0.022), rectOf(x, h + 0.022, w * 0.86, 0.05), rectOf(x, h + 0.07, w * 1.0, 0.014)]).put(5, dark, count(slim ? 3 : 4, (n, all = slim ? 3 : 4) => ogee(x + ((n + 0.5) / all - 0.5) * w * 0.8, h + 0.026, w * 0.1, 0.036)), { thick: 0.002 });
    onion(p, x, h + 0.086, w * 0.46, roof, gold, top === 'broken' ? way : 0);
    ooze(p, x - way * w * 0.12, h + 0.02, w * 0.8, f * 0.8);
  } else if (top === 'spire') {
    p.put(4, trim, [rectOf(x, h, w * 1.16, 0.022)]).put(3.6, trim, two.map((k) => lathe(x + k * w * 0.46, h + 0.02, [[w * 0.07, 0], [w * 0.05, 0.02], [w * 0.08, 0.034], [0, 0.085]]))).put(5, p.open(roof), [lathe(x, h + 0.02, [[w * 0.46, 0], [w * 0.36, 0.03], [w * 0.16, 0.12], [w * 0.05, 0.21], [0, 0.27]])]).put(5.5, shift(roof, 0.08), [[[x - w * 0.4, h + 0.024], [x - w * 0.18, h + 0.024], [x - 0.002, h + 0.27], [x - w * 0.17, h + 0.12]]], { thick: 0.002 }).put(5.6, gold, [circle(x, h + 0.285, 0.011, 12), rope([[x, h + 0.27], [x, h + 0.34]], 0.005, 0.001)]);
    ooze(p, x + way * w * 0.1, h + 0.02, w * 0.9, f * 0.7);
  } else {
    // One storey lies open: a beam still sticks out of it.
    p.put(1, '#6b5240', [beam([x + way * w * 0.1, h * 0.8], [x + way * w * 0.62, h * 0.845], 0.012)]);
    ooze(p, x - way * w * 0.24, upper(x - way * w * 0.24) * 1.0, w * 0.42, f * 0.9);
  }
}

const ruinedCity: Place = outside({
  when: 'inside a splendid city that has rotted: tall slender houses with carved fronts and windows like flames, broken domes, half an arch, cracked paving, brown slime that runs down everything and lies in puddles, and behind it a high wall with a closed gate; a fallen capital of magicians, whoever is shut in there for good (Elantris), a cursed or a dead city out of a fantasy; after a war take "ruins", for Rome and Greece "ancient city"',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const [wall, wall2, wall3, trim, roof, gold] = pick(d, [['#d6c094', '#c4a398', '#a9b5ab', '#f8f0dc', '#4f8f88', '#c39a45'], ['#d3b0a2', '#b0a8c2', '#d2bf8c', '#f8efe2', '#6179a6', '#c79c4c'], ['#bcc6ae', '#d8bd8a', '#bca3b0', '#f7f3e4', '#a85f50', '#c39a45']] as const);
    const dark = '#2c2630';
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, sunAt: [-s * 0.3, 0.98] });
    // The wall round it all, and the gate that opens only one way.
    const far = new Pile(making, 0.2);
    const high = 0.6;
    // One comes in by the gate, or one is in the city and sees it from the side.
    const inside = d() >= 0.5;
    const gx = inside ? -s * 0.4 : 0;
    const stone = blend(wall3, '#a89c94', 0.5);
    const clear = (x: number, w: number) => Math.abs(x - gx) > 0.26 + w;
    far.put(1, stone, [rect(-HALF, 0, HALF, high)], { high: 0.6 }).put(2, shift(stone, 0.07), [rect(-HALF, high - 0.05, HALF, high - 0.036), rect(-HALF, high, HALF, high + 0.022), ...count(9, (n) => -0.84 + n * 0.21).filter((x) => clear(x, 0.02)).map((x) => rectOf(x, 0, 0.034, high - 0.05))]).put(2, stone, count(31, (n) => arc(-0.9 + n * 0.06, high + 0.02, 0.044, 0.05))).put(2.4, shift(stone, -0.09), count(26, (n): Spot => [-0.86 + ((n * 0.618) % 1) * 1.72, 0.06 + ((n * 0.381) % 1) * 0.44]).filter(([x]) => clear(x, 0.03)).map(([x, y]) => rectOf(x, y, 0.05, 0.022)), { thick: 0.002 });
    const [gw, gh] = [0.3, 0.52];
    const door = ogee(gx, 0, gw, gh);
    far.put(3, shift(stone, 0.04), [rect(gx - 0.25, 0, gx + 0.25, high + 0.09)], { high: 0.7 }).put(3.5, trim, [{ ring: ogee(gx, 0, gw * 1.3, gh * 1.12), holes: [door] }, rect(gx - 0.262, high + 0.07, gx + 0.262, high + 0.096), ...two.map((k) => rectOf(gx + k * 0.228, 0, 0.04, high + 0.07))]).put(4, gold, [...two.flatMap((k) => count(4, (n) => circle(gx + k * 0.228, 0.12 + n * 0.14, 0.011, 10))), star(gx, high + 0.035, 0.03, 8, 0.55)], { thick: 0.003 });
    // Two leaves of old bronze with a sun on them, and heavy bars.
    const bronze = '#7a5c38';
    far.put(3.2, bronze, [door], { high: 0.6 }).put(4, shift(bronze, 0.15), [{ ring: circle(gx, 0.25, 0.1, 32), holes: [circle(gx, 0.25, 0.087, 30)] }, { ring: circle(gx, 0.25, 0.05, 24), holes: [circle(gx, 0.25, 0.038, 22)] }, ...count(12, (n) => { const a = ((n + 0.5) / 12) * Math.PI * 2; return beam([gx + 0.054 * Math.cos(a), 0.25 + 0.054 * Math.sin(a)], [gx + 0.083 * Math.cos(a), 0.25 + 0.083 * Math.sin(a)], 0.008); }), ...two.flatMap((k) => [ogee(gx + k * 0.075, 0.375, 0.05, 0.06), rectOf(gx + k * 0.103, 0.035, 0.058, 0.07)])], { thick: 0.003 }).put(5, dark, [rect(gx - 0.004, 0, gx + 0.004, gh)], { thick: 0.0015 }).put(6, '#40363e', [rect(gx - 0.158, 0.116, gx + 0.158, 0.144), rect(gx - 0.158, 0.348, gx + 0.158, 0.374)]).put(6.5, '#8a7f80', [0.13, 0.361].flatMap((y) => two.map((k) => circle(gx + k * 0.13, y, 0.0075, 8))), { thick: 0.002 });
    ooze(far, gx - s * 0.05, high + 0.074, 0.26, 0.13); ooze(far, gx || -s * 0.5, high + 0.004, 0.36, 0.3); ooze(far, s * 0.52, high + 0.004, 0.4, 0.28);
    // The street: the highest houses at the edges, so that one sees the gate.
    const back = new Pile(making, 0.1);
    if (inside) {
      // A palace of the magicians: a row of arches, a gallery, and over it what is left of a great dome.
      const [cx, cw, ch] = [s * 0.2, 0.46, 0.46];
      const low = count(3, (n) => ogee(cx + (n - 1) * 0.145, 0, 0.095, 0.26));
      const up = count(7, (n) => ogee(cx + (n - 3) * 0.0615, 0.322, 0.036, 0.1));
      back.put(0, dark, [rectOf(cx, 0, cw - 0.02, ch - 0.02)]).put(2, wall, [{ ring: rectOf(cx, 0, cw, ch), holes: [...low, ...up] }], { high: 0.4 });
      back.put(3, trim, [...low.map((hole, n) => ({ ring: ogee(cx + (n - 1) * 0.145, 0, 0.126, 0.295), holes: [hole] })), ...up.map((hole, n) => ({ ring: ogee(cx + (n - 3) * 0.0615, 0.316, 0.05, 0.115), holes: [hole] })), ...[-1.5, -0.5, 0.5, 1.5].map((n) => rectOf(cx + n * 0.145, 0, 0.022, 0.3))]).put(4, trim, [rectOf(cx, 0.296, cw * 1.03, 0.02), rectOf(cx, ch - 0.01, cw * 1.05, 0.026)]).put(5, shift(wall, -0.18), count(19, (n) => { const a = cx + (n - 9) * 0.0238; return n % 2 ? [[a - 0.008, 0.306], [a, 0.298], [a + 0.008, 0.306], [a, 0.314]] : circle(a, 0.306, 0.0045, 8); }), { thick: 0.002 });
      back.put(3.4, dark, [rope([[cx + s * 0.19, ch], [cx + s * 0.17, 0.4], [cx + s * 0.2, 0.33], [cx + s * 0.165, 0.27], [cx + s * 0.19, 0.18]], 0.012, 0.002), rope([[cx - s * 0.05, ch], [cx - s * 0.075, 0.42]], 0.008, 0.002)], { thick: 0.0015 });
      back.put(4, trim, [rectOf(cx, ch + 0.012, 0.33, 0.05), rectOf(cx, ch + 0.06, 0.36, 0.014)]).put(5, dark, count(8, (n) => ogee(cx + (n - 3.5) * 0.039, ch + 0.018, 0.019, 0.034)), { thick: 0.002 });
      onion(back, cx, ch + 0.078, 0.165, roof, gold, -s as 1 | -1);
      for (const k of two) { const [x, top] = [cx + k * 0.232, k === s ? 0.36 : 0.68]; back.put(6, shift(wall, 0.03), [k === s ? [[x - 0.026, 0], [x + 0.026, 0], [x + 0.025, top], [x + 0.008, top - 0.03], [x - 0.006, top + 0.02], [x - 0.025, top - 0.012]] : lathe(x, 0, [[0.027, 0], [0.024, top]])]).put(6.6, trim, [0, 0.14, 0.29, 0.44, 0.59].filter((y) => y < top - 0.03).map((y) => rectOf(x, y, 0.066, 0.016)), { thick: 0.003 }); if (k !== s) { back.put(6.6, trim, [rectOf(x, top, 0.082, 0.02), rectOf(x, top + 0.018, 0.04, 0.04)]); onion(back, x, top + 0.058, 0.032, roof, gold, 0, 7.6); } }
      ooze(back, cx, ch + 0.012, 0.44, 0.2, 7); ooze(back, cx - s * 0.02, 0.3, 0.4, 0.13, 7);
    } else {
      pride(back, -s * 0.47, 0.16, 0.7, { wall: wall2, trim, roof, gold, top: 'broken', floors: 4, way: -s as 1 | -1 });
      pride(back, s * 0.455, 0.135, 0.76, { wall: wall3, trim, roof, gold, top: 'spire', floors: 4, way: s });
    }
    const main = new Pile(making, 0.03);
    pride(main, -s * 0.76, inside ? 0.19 : 0.215, 0.88, { wall: inside ? wall3 : wall, trim, roof, gold, top: inside ? 'spire' : 'broken', floors: 5, way: s });
    pride(main, s * 0.74, 0.22, 0.86, { wall: wall2, trim, roof, gold, top: 'jagged', floors: 4, way: -s as 1 | -1 });
    // Half an arch that once went over the street.
    const arcade = new Pile(making, 0.02);
    const ax = s * 0.9;
    const inner = line(12, (t) => { const a = t * 1.86; return [ax - s * 0.06 - s * 0.17 * (1 - Math.cos(a)), 0.33 + 0.17 * Math.sin(a)] as [number, number]; });
    const outer = line(12, (t) => { const a = t * 1.7; return [ax + s * 0.0 - s * 0.23 * (1 - Math.cos(a)) , 0.33 + 0.235 * Math.sin(a)] as [number, number]; });
    arcade.put(2, wall, [[[ax - s * 0.06, 0], ...inner, ...[...outer].reverse(), [ax, 0]]]).put(3, trim, [rope(inner, 0.018, 0.014), rectOf(ax - s * 0.03, 0.31, 0.088, 0.026), rectOf(ax - s * 0.03, 0, 0.09, 0.035)]).put(4, shift(wall, -0.15), count(6, (n) => { const [p1, p2] = [inner[n * 2 + 1], outer[n * 2 + 1]]; return beam(p1, p2, 0.004); }), { thick: 0.0015 }).put(4, gold, [circle(ax - s * 0.03, 0.19, 0.014, 12)], { thick: 0.003 });
    ooze(arcade, ax - s * 0.03, 0.312, 0.086, 0.15); ooze(arcade, ax - s * 0.16, 0.49, 0.1, 0.06);
    // A pillar that broke on the other side.
    const px = -s * 0.85;
    arcade.put(2, wall3, [[[px - 0.036, 0.03], [px + 0.036, 0.03], [px + 0.034, 0.24], [px + 0.018, 0.27], [px + 0.004, 0.25], [px - 0.014, 0.29], [px - 0.034, 0.265]]]).put(3, trim, [rectOf(px, 0, 0.1, 0.034)]).put(3, shift(wall3, -0.12), [-0.017, 0, 0.017].map((k) => rectOf(px + k, 0.04, 0.0055, 0.19)), { thick: 0.0015 });
    ooze(arcade, px, 0.236, 0.07, 0.13);
    // In front lies what fell down: the head of a pillar, a piece of a dome, stones.
    const near = new Pile(making, 0);
    const [hx, bx] = [-s * 0.825, s * 0.81];
    near.put(2, trim, [[[hx - 0.09, 0.0], [hx + 0.075, 0.012], [hx + 0.07, 0.1], [hx + 0.095, 0.13], [hx + 0.085, 0.15], [hx - 0.105, 0.128], [hx - 0.1, 0.106], [hx - 0.078, 0.085]]]).put(3, shift(wall, -0.16), [...[-0.045, 0, 0.045].map((k) => rope(line(16, (t) => { const a = t * 7.4; const q = 0.022 * (1 - t * 0.78); return [hx + k + q * Math.cos(a), 0.074 + k * 0.1 + q * Math.sin(a)] as [number, number]; }), 0.005, 0.003)), rope([[hx - 0.085, 0.112], [hx + 0.08, 0.132]], 0.004)], { thick: 0.0015 });
    near.put(2, roof, [[[bx - 0.12, 0], [bx - 0.105, 0.05], [bx - 0.06, 0.085], [bx - 0.045, 0.07], [bx - 0.012, 0.1], [bx + 0.03, 0.082], [bx + 0.05, 0.1], [bx + 0.1, 0.045], [bx + 0.115, 0]]]).put(3, gold, [rope([[bx - 0.03, 0.0], [bx - 0.028, 0.05], [bx - 0.012, 0.094]], 0.01, 0.007), rope([[bx + 0.05, 0.0], [bx + 0.05, 0.05], [bx + 0.04, 0.086]], 0.01, 0.007)], { thick: 0.002 });
    near.put(1, wall2, [[[hx - 0.13, 0], [hx - 0.12, 0.05], [hx - 0.08, 0.06], [hx - 0.06, 0]], [[bx + 0.1, 0], [bx + 0.09, 0.06], [bx + 0.13, 0.075], [bx + 0.15, 0]]]).put(4, wall3, [[[hx + s * 0.12 - 0.035, 0], [hx + s * 0.12 - 0.03, 0.03], [hx + s * 0.12 + 0.01, 0.04], [hx + s * 0.12 + 0.034, 0]], [[bx - s * 0.16 - 0.03, 0], [bx - s * 0.16 - 0.02, 0.028], [bx - s * 0.16 + 0.02, 0.034], [bx - s * 0.16 + 0.03, 0]]]);
    ooze(near, hx - 0.01, 0.135, 0.13, 0.07, 6); ooze(near, bx + 0.0, 0.084, 0.09, 0.05, 6);
    // Underfoot: slabs, cracks, and more of it.
    const k = tools(making);
    const pave = k.ground('#c3b69f', 'flags');
    const pool = (x: number, z: number, r: number, q: number): Ring => line(30, (t) => { const a = t * Math.PI * 2; const u = r * q * (1 + 0.16 * Math.sin(a * 3 + x * 9) + 0.09 * Math.sin(a * 5 + z * 7)); return [x + u * Math.cos(a), z + u * 0.5 * Math.sin(a)]; });
    const lakes = [[-s * 0.6, 0.02, 0.15], [s * 0.2, 0.0, 0.09], [s * 0.6, 0.4, 0.15], [-s * 0.16, 0.5, 0.12], [-s * 0.5, 0.44, 0.06], [s * 0.42, 0.08, 0.05]] as const;
    const flaw = (x: number, z: number, long: number, turn: number): Ring[] => { const pts = line(7, (t) => [x + Math.cos(turn) * long * t + (t && t < 1 ? between(d, -0.025, 0.025) : 0), z + Math.sin(turn) * long * t * 0.8 + (t && t < 1 ? between(d, -0.02, 0.02) : 0)] as [number, number]); return [rope(pts, 0.013, 0.002), rope([pts[3], [pts[3][0] + 0.05, pts[3][1] - 0.06], [pts[3][0] + 0.07, pts[3][1] - 0.12]], 0.007, 0.001)]; };
    return {
      layers: [sky, far.layer(-0.52), back.layer(-0.43), main.layer(-0.31), arcade.layer(-0.17), near.layer(0.52)],
      ground: { ...pave, flat: [...(pave.flat ?? []), k.laid('#4a3d38', [flaw(-0.34, -0.2, 0.5, 0.7), flaw(0.12, 0.62, 0.55, -0.9), flaw(0.66, -0.1, 0.4, 1.9), flaw(-0.86, 0.3, 0.4, 0.4)].flat()), k.laid('#3f2d1a', lakes.map(([x, z, r]) => pool(x, z, r, 1))), k.laid(SLIME, lakes.map(([x, z, r]) => pool(x, z - r * 0.03, r, 0.86))), k.laid('#8f7044', lakes.map(([x, z, r]) => rope(line(8, (t) => { const a = 3.5 + t * 1.1; return [x + r * 0.62 * Math.cos(a), z + r * 0.3 * Math.sin(a)] as [number, number]; }), r * 0.07, r * 0.02)))] },
      rows: rows({ back: { z: -0.24, tall: 0.24 }, air: { on: () => 0.98 } }),
      falls: mood.falls,
      fire: glow(mood, -s * 0.2, 0.5, 0.1, 0.3, '#b9c6ff'),
    };
  },
});
const arc = (x: number, y: number, w: number, h: number): Ring => lathe(x, y, [[w / 2, 0], [w / 2, h * 0.5], [w * 0.28, h * 0.72], [0, h]]);

/* ---- Where they find things out now ---- */

const laboratoryOfToday = room('in a laboratory of today: white walls and glass, a long bench with screens, a microscope and racks of tubes, a fume hood with a light in it, shelves with bottles, cool clean light; scientists in white coats, medicine, a virus, physics, genes, a secret institute (Angels and Demons, The Fallen); for an inventor of long ago or an alchemist take "laboratory", and when no lamp is lit "laboratory without light"', (k) => {
  const { d, mood, card, glows } = k;
  const [front, deep, accent] = pick(d, [['#5f9aa8', '#3d6f80', '#f0a63c'], ['#6d8fbd', '#48679a', '#e9785a'], ['#6fa592', '#467a6c', '#e8b048']] as const);
  const [white, grey, steel, ink] = ['#f3f5f4', '#c9d3d8', '#94a5b0', '#26384a'];
  const cool = '#c9f1ff';
  const clean = (shapes: readonly Shape[], lift: number, more: Partial<Card> = {}): Card => ({ ...card(white, shapes, lift), tone: { top: '#f8faf9', low: '#dbe5ea', high: 0.6, glow: 0.14 }, ...more });
  const window = rect(-0.5, 0.44, 0.24, 0.88);
  const land = many(3, () => d())[2] < 0.5 ? 'town' : 'hills';
  const view = k.outside({ sun: [[-0.34, 0.76], [0.08, 0.76]], half: 0.66, land, from: 0.46 });
  // Far mountains, behind the hills.
  const tops: Spot[] = [[-0.62, 0.6], [-0.5, 0.7], [-0.41, 0.63], [-0.27, 0.78], [-0.15, 0.66], [-0.04, 0.73], [0.05, 0.65], [0.19, 0.76], [0.33, 0.62]];
  const peaks: Card[] = [{ ...card('#8ea9bb', [[[-0.64, 0.4], ...tops, [0.36, 0.4]]], 0.0155, 0.35, { thick: 0.002 }) }, { ...card('#f6f8f8', [1, 3, 5, 7].map((n): Ring => { const [x, y] = tops[n]; return [[x - 0.045, y - 0.036], [x, y], [x + 0.045, y - 0.036], [x + 0.02, y - 0.028], [x + 0.004, y - 0.046], [x - 0.018, y - 0.03]]; }), 0.0172, 0.1, { thick: 0.002 }) }].map((c) => ({ ...c, tone: { ...c.tone, glow: mood.time === 'night' ? 0.2 : 0.8 } }));
  const brews = ['#4fb8c9', accent, '#d9607a', '#7cb65a'];
  // Glass of our own time: a bottle with a cap, a cone, a measuring glass.
  const BOTTLE: Point[] = [[0.26, 0], [0.28, 0.05], [0.28, 0.58], [0.13, 0.74], [0.13, 0.84]];
  const CONE: Point[] = [[0.34, 0], [0.35, 0.06], [0.1, 0.66], [0.1, 0.92], [0.14, 0.96]];
  const TALL: Point[] = [[0.22, 0], [0.22, 0.03], [0.1, 0.05], [0.1, 0.98], [0.13, 1]];
  type Ware = [x: number, y: number, size: number, form: Point[], brew: number, full: number];
  const wares = (all: Ware[], lift: number, part?: string): Card[] => [
    card('#dcebee', all.map(([x, y, q, form]) => turned(x, y, form, q)), lift, 0, { part, thick: 0.004 }),
    ...brews.map((c, n) => glows(c, all.filter((a) => a[4] === n).map(([x, y, q, form, , full]) => within(turned(x, y + q * 0.025, form, q * 0.9), [x - q, y, x + q, y + q * full])), lift + 0.0045 + n * 0.0001, undefined, { part, thick: 0.002, tone: mood.tone(c) })).filter((c) => c.shapes.length),
    card('#ffffff', all.map(([x, y, q, form]) => rect(x - form[2][0] * q * 0.62, y + q * 0.1, x - form[2][0] * q * 0.38, y + q * 0.4)), lift + 0.007, 0, { part, thick: 0.0015 }), card(deep, all.filter((a) => a[3] === BOTTLE).map(([x, y, q]) => rectOf(x, y + q * 0.82, q * 0.32, q * 0.15)), lift + 0.0072, 0, { part, thick: 0.003 }),
  ];
  const shelf = [0.475, 0.635, 0.795];
  const [sl, sr] = [0.32, 0.6];
  const hx = 0.76; // the fume hood
  const H = (r: Ring): Ring => r.map(([x, y]) => [hx + x, y] as const);
  const bench = 0.255;
  const screen = (x: number, w: number, h: number, n: number): Card[] => {
    const y = bench + 0.05;
    const plot: Shape[] = n === 0 ? [0.3, 0.55, 0.42, 0.75, 0.6, 0.9].map((v, m) => rectOf(x - w * 0.34 + m * w * 0.136, y + h * 0.16, w * 0.085, h * 0.62 * v)) : n === 1 ? two.map((q) => ribbon(line(24, (t) => [x + (t - 0.5) * w * 0.82, y + h * 0.5 + q * h * 0.26 * Math.sin(t * 9.4)] as [number, number]), 0.0065)) : [circle(x - w * 0.12, y + h * 0.5, h * 0.27, 20)];
    const more: Shape[] = n === 0 ? [rectOf(x, y + h * 0.11, w * 0.84, 0.004)] : n === 1 ? count(9, (m) => { const t = (m + 0.5) / 9; const a = Math.abs(h * 0.26 * Math.sin(t * 9.4)); return rectOf(x + (t - 0.5) * w * 0.82, y + h * 0.5 - a, 0.0045, a * 2); }) : [circle(x - w * 0.12, y + h * 0.5, h * 0.1, 12), ...count(4, (m) => rect(x + w * 0.16, y + h * (0.26 + m * 0.15), x + w * (0.3 + (m % 2) * 0.1), y + h * (0.26 + m * 0.15) + 0.006))];
    return [
      card(steel, [rectOf(x, bench, w * 0.36, 0.009), rectOf(x, bench + 0.006, 0.018, 0.05)], 0.003, 0, { part: `screen${n}` }), card(ink, [pill(x, y, w, h, 0.01, 3)], 0.0095 + n * 0.0002, 0, { part: `screen${n}` }),
      { ...card(deep, [rectOf(x, y + 0.01, w - 0.02, h - 0.02)], 0.0135 + n * 0.0002, 0, { part: `screen${n}`, thick: 0.004 }), tone: { top: '#17506e', low: '#0f3552', high: y + h, glow: 0.75 }, shine: { at: [x, y + h / 2], wide: 0.34, much: 0.3, colour: cool } },
      { ...card(cool, plot, 0.0165 + n * 0.0002, 0, { part: `screen${n}`, thick: 0.002 }), tone: { top: ['#7fe6d8', '#a8e8ff', '#ffb070'][n], glow: 1.2 } }, { ...card(white, more, n === 1 ? 0.0155 : 0.0185, 0, { part: `screen${n}`, thick: 0.002 }), tone: { top: ['#dffaff', '#ffd98a', '#fff0d0'][n], glow: 1.1 } },
    ];
  };
  const tubes = (x: number, y: number, n: number, lift: number): Card[] => [
    card('#e4f1f3', many(n, (m) => pill(x + (m - (n - 1) / 2) * 0.024, y + 0.008, 0.015, 0.082, 0.007, 3)), lift, 0, { part: 'rack', thick: 0.003 }), ...[0, 1, 2].map((c) => card(brews[c], many(n, (m) => m).filter((m) => m % 3 === c).map((m) => pill(x + (m - (n - 1) / 2) * 0.024, y + 0.009, 0.013, 0.036 + (m % 2) * 0.014, 0.006, 3)), lift + 0.0035 + c * 0.0001, 0, { part: 'rack', thick: 0.002 })),
    card(accent, [rectOf(x, y, n * 0.024 + 0.022, 0.012), rectOf(x, y + 0.05, n * 0.024 + 0.022, 0.011), ...two.map((q) => rectOf(x + q * (n * 0.012 + 0.007), y, 0.008, 0.061))], lift + 0.007, 0, { part: 'rack', thick: 0.004 }),
  ];
  // A microscope with two eyepieces, from the side.
  const mic = -0.4;
  const m = (all: readonly Point[]): Ring => all.map(([x, y]) => [mic + x, bench + y] as const);
  return {
    layers: [
      stand(-0.6, [...view, ...(land === 'hills' ? peaks : [])]),
      stand(-0.5, [
        ...k.wall({ high: 1.06, colour: '#dfe9ec', holes: [window], pattern: 'none', far: 0.03 }), card(steel, [rect(-HALF, 1.045, HALF, 1.066)], 0.012, 0.03, { thick: 0.004 }),
        // Large plates of white, and a band of colour that runs along the wall.
        clean(platesRound(window), 0.0045, { thick: 0.003 }), card(front, [rect(-HALF, 0.355, HALF, 0.378)], 0.0085, 0.02, { thick: 0.003 }),
        card(white, [{ ring: rect(-0.525, 0.415, 0.265, 0.905), holes: [rect(-0.5, 0.44, -0.262, 0.88), rect(-0.248, 0.44, -0.012, 0.88), rect(0.002, 0.44, 0.24, 0.88)] }], 0.012, 0.02), card(steel, [rect(-0.54, 0.4, 0.28, 0.419)], 0.019, 0.02),
        // Shelves of glass.
        card(steel, [rect(sl - 0.012, 0.42, sl, 0.94), rect(sr, 0.42, sr + 0.012, 0.94)], 0.012, 0.02), card('#a9d3dc', shelf.map((y) => rect(sl - 0.012, y - 0.013, sr + 0.012, y)), 0.034, 0.02), glows(cool, shelf.map((y) => rect(sl, y - 0.018, sr, y - 0.013)), 0.0345, [0.46, 0.75, 0.6, 0.3, cool], { thick: 0.0015, always: true }),
        ...wares(shelf.flatMap((y, r) => many(4, (n): Ware => [sl + 0.043 + n * 0.065, y, [0.118, 0.13, 0.105][(n + r) % 3], [BOTTLE, CONE, TALL][(n * 2 + r) % 3], (n + r * 2) % 4, 0.24 + ((n * 3 + r) % 4) * 0.08])), 0.0165),
        // The time, on a plain round clock.
        card(steel, [circle(-0.72, 0.83, 0.066, 28)], 0.012, 0.02), clean([circle(-0.72, 0.83, 0.057, 28)], 0.0165, { thick: 0.003 }), card(ink, [beam([-0.72, 0.83], [-0.692, 0.848], 0.008), beam([-0.72, 0.83], [-0.727, 0.876], 0.006), ...count(12, (n) => circle(-0.72 + 0.047 * Math.cos((n * Math.PI) / 6), 0.83 + 0.047 * Math.sin((n * Math.PI) / 6), n % 3 ? 0.0025 : 0.0045, 6))], 0.02, 0, { thick: 0.0015 }),
      ]),
      stand(-0.41, [
        // The hood: whatever smells or bites is done behind this pane.
        card(steel, [H(rectOf(0, 0.93, 0.1, 0.2)), ...[0.97, 1.04].map((y) => H(rectOf(0, y, 0.122, 0.014)))], 0), clean([H(rectOf(0, 0, 0.32, 0.94))], 0.004), card(grey, [H(rectOf(0, 0.81, 0.32, 0.012)), H(rectOf(0, 0.925, 0.34, 0.02)), H(rectOf(0, 0.0, 0.32, 0.03))], 0.0115), card(front, [H(rectOf(-0.077, 0.04, 0.138, 0.24)), H(rectOf(0.077, 0.04, 0.138, 0.24))], 0.0112), card(white, [H(rectOf(-0.022, 0.13, 0.007, 0.06)), H(rectOf(0.022, 0.13, 0.007, 0.06))], 0.0185, 0, { thick: 0.003 }),
        card(ink, [H(rectOf(0, 0.345, 0.276, 0.445))], 0.0112), { ...glows('#d9f6fb', [H(rectOf(0, 0.352, 0.262, 0.432))], 0.0185, [hx, 0.58, 0.7, 0.4, cool], { always: true, thick: 0.002 }), tone: { top: '#c3e6ee', low: '#7fb4c4', high: 0.78, glow: 0.7 } }, glows('#ffffff', [H(rectOf(0, 0.766, 0.22, 0.01))], 0.0209, undefined, { always: true, thick: 0.0015 }),
        // In it a glass that bubbles on a plate, held by a clamp.
        card(steel, [H(rect(0.074, 0.352, 0.082, 0.64)), H(rect(0.0, 0.515, 0.08, 0.523)), H(rectOf(-0.012, 0.352, 0.13, 0.034))], 0.0211), ...wares([[hx - 0.012, 0.386, 0.17, CONE, 2, 0.34], [hx - 0.1, 0.352, 0.1, BOTTLE, 0, 0.45]], 0.0275, 'hood'), card(accent, [H(circle(0.036, 0.369, 0.006, 8))], 0.0282, 0, { thick: 0.002 }), card('#ffffff', count(5, (n) => circle(hx - 0.012 + (n % 2 ? 0.006 : -0.007), 0.412 + n * 0.026, 0.0055 - n * 0.0005, 8)), 0.0365, 0, { part: 'bubbles', thick: 0.0015, move: { how: 'bob', far: 0.01, takes: 3 } }),
        // The pane, half up.
        card('#eefafc', [{ ring: H(rectOf(0, 0.575, 0.286, 0.225)), holes: [H(rectOf(0, 0.59, 0.264, 0.2))] }, H([[0.05, 0.7], [0.066, 0.7], [0.1, 0.785], [0.084, 0.785]]), H([[0.08, 0.7], [0.086, 0.7], [0.12, 0.785], [0.114, 0.785]])], 0.038, 0, { thick: 0.003 }), card(ink, [H(rectOf(0, 0.572, 0.12, 0.01))], 0.0415, 0, { thick: 0.002 }), card(steel, [H(rectOf(0, 0.322, 0.34, 0.024))], 0.038),
        glows('#7fe08a', [H(circle(0.115, 0.865, 0.01, 10))], 0.0116, undefined, { always: true, thick: 0.003 }), card(ink, [H(rectOf(-0.02, 0.845, 0.16, 0.042))], 0.0117, 0, { thick: 0.003 }), glows(cool, [H(rectOf(-0.05, 0.861, 0.06, 0.009)), H(rectOf(0.02, 0.861, 0.03, 0.009))], 0.0151, undefined, { always: true, thick: 0.0015 }),
      ]),
      stand(-0.33, [
        // The long bench: white above, drawers below.
        card(deep, [rect(-0.8, 0, 0.5, 0.03)], 0), card(front, [rect(-0.82, 0.028, 0.52, 0.23)], 0.003), card(shift(front, 0.09), [-0.71, -0.49, 0.19, 0.41].flatMap((x) => [rectOf(x, 0.04, 0.195, 0.11), rectOf(x, 0.158, 0.195, 0.06)]), 0.0105, 0, { thick: 0.004 }), card(ink, [rect(-0.375, 0.028, 0.08, 0.225)], 0.0104, 0, { thick: 0.003 }), card(white, [-0.71, -0.49, 0.19, 0.41].flatMap((x) => [rectOf(x, 0.184, 0.06, 0.008), rectOf(x, 0.128, 0.06, 0.008)]), 0.015, 0, { thick: 0.003 }), clean([rect(-0.84, 0.228, 0.54, 0.257)], 0.016), card(grey, [rect(-0.84, 0.224, 0.54, 0.231)], 0.0235, 0, { thick: 0.002 }),
        ...screen(-0.17, 0.2, 0.135, 0), ...screen(0.045, 0.2, 0.135, 1),
        card(grey, [[[-0.24, bench], [-0.1, bench], [-0.108, bench + 0.012], [-0.232, bench + 0.012]], [[-0.02, bench], [0.11, bench], [0.102, bench + 0.012], [-0.012, bench + 0.012]]], 0.0215, 0, { thick: 0.004 }),
        card(ink, [m(pill(0, 0, 0.13, 0.02, 0.008, 3)), m(ribbon(flow([[0.05, 0.015], [0.068, 0.07], [0.052, 0.13], [0.012, 0.15]], 6), 0.026)), m(rectOf(-0.018, 0.062, 0.09, 0.011))], 0.003, 0, { part: 'microscope' }), card(white, [m(ribbon([[-0.022, 0.092], [-0.008, 0.16]], 0.03)), m(ribbon([[-0.004, 0.152], [0.026, 0.198]], 0.024)), m(rectOf(0.055, 0.055, 0.02, 0.03))], 0.0098, 0, { part: 'microscope' }), card(accent, [m(rectOf(-0.024, 0.078, 0.013, 0.02)), m(circle(0.056, 0.036, 0.013, 12))], 0.0165, 0, { part: 'microscope', thick: 0.003 }), glows('#fff3c0', [m(rectOf(-0.022, 0.021, 0.034, 0.012))], 0.0099, [mic - 0.02, bench + 0.05, 0.16, 0.4, '#fff3c0'], { always: true, part: 'microscope', thick: 0.003 }),
        ...tubes(-0.58, bench, 5, 0.003), ...wares([[-0.74, bench, 0.15, CONE, 1, 0.3], [0.21, bench, 0.13, BOTTLE, 3, 0.4], [0.285, bench, 0.16, TALL, 0, 0.55], [0.44, bench, 0.17, CONE, 2, 0.32]], 0.0032),
      ]),
      stand(-0.22, [
        // Long lamps under the ceiling.
        card(steel, two.flatMap((q) => [rectOf(q * 0.42, 1.0, 0.44, 0.022), rectOf(q * 0.42 - 0.16, 1.02, 0.004, 0.14), rectOf(q * 0.42 + 0.16, 1.02, 0.004, 0.14)]), 0), glows('#f2fcff', two.map((q) => rectOf(q * 0.42, 0.988, 0.42, 0.014)), 0.0075, [0, 0.99, 1.6, 0.26, '#e6f8ff'], { always: true, thick: 0.004 }),
      ]),
      stand(0.46, [
        // A flask of steel in which something is kept very cold, and a stool on wheels.
        card(steel, [turned(-0.82, 0.012, [[0.062, 0], [0.066, 0.012], [0.066, 0.1], [0.05, 0.13], [0.026, 0.142], [0.026, 0.158]])], 0, 0, { part: 'dewar' }), card(shift(steel, 0.12), [rect(-0.868, 0.03, -0.852, 0.115), turned(-0.82, 0.156, [[0.034, 0], [0.034, 0.014], [0.012, 0.018], [0.012, 0.028]])], 0.0075, 0, { part: 'dewar', thick: 0.004 }), card(accent, [rectOf(-0.808, 0.05, 0.062, 0.04)], 0.0076, 0, { part: 'dewar', thick: 0.003 }), card(ink, [star(-0.808, 0.07, 0.016, 6, 0.3), circle(-0.868, 0.008, 0.01, 8), circle(-0.772, 0.008, 0.01, 8)], 0.0112, 0, { part: 'dewar', thick: 0.0015 }),
        card(steel, [rectOf(0.81, 0.02, 0.012, 0.09), ...two.map((q) => beam([0.81, 0.036], [0.81 + q * 0.06, 0.015], 0.01))], 0, 0, { part: 'stool' }), card(ink, [-0.06, 0, 0.06].map((x) => circle(0.81 + x, 0.009, 0.0095, 10)), 0.0074, 0, { part: 'stool' }), card(front, [pill(0.81, 0.104, 0.15, 0.03, 0.013)], 0.0075, 0, { part: 'stool' }), card(shift(front, 0.1), [pill(0.81, 0.12, 0.13, 0.01, 0.005, 3)], 0.015, 0, { part: 'stool', thick: 0.002 }),
      ]),
    ],
    ground: { ...k.floor('#a3b6bf'), flat: [
      ...[0, 1].map((o) => k.laid(o ? '#99aeb9' : '#b3c4cb', count(12 * 8, (n) => n).filter((n) => ((n % 12) + Math.floor(n / 12)) % 2 === o).map((n) => { const [a, b] = [-0.96 + (n % 12) * 0.16, -0.7 + Math.floor(n / 12) * 0.176]; return within(rect(a + 0.003, b + 0.003, a + 0.157, b + 0.173), [-0.955, -0.7, 0.955, 0.7]); }))),
      k.laid('#f4fcff40', two.map((q) => [[q * 0.2, -0.3], [q * 0.44, -0.3], [q * 0.56, 0.5], [q * 0.22, 0.5]] as Ring)), k.laid(accent, [rect(-0.955, 0.625, 0.955, 0.64)].map((r) => within(r, [-0.7, 0, 0.7, 1]))),
    ] },
    rows: { ...k.rows(0.7), back: k.row(-0.24, 0.1, 0.24, [[-1, -0.7], [0.6, 1]]) },
    fire: { at: [0, 0.85, 0.15], colour: '#e9f7ff', much: 0.5 + 0.5 * mood.dark },
    light: { dark: Math.max(0.3, 0.62 * mood.dark), key: '#f3f9ff', much: 3.5 - 0.7 * mood.dark, sky: '#d6e8f4', floor: '#93a6b0', soft: 1.3, behind: mood.time === 'night' ? '#101d2e' : '#24404e' },
  };
});
/** Plates on the wall, with the window left out. */
function platesRound(window: Ring): Ring[] {
  const [l, b, r, t] = bounds(window);
  return count(6, (n) => n).flatMap((n) => { const [x0, x1] = [-0.924 + n * 0.3095, -0.924 + (n + 1) * 0.3095 - 0.007]; return [[0.385, 0.7], [0.707, 1.045], [0.02, 0.35]].flatMap(([y0, y1]) => { const out = x1 < l || x0 > r || y1 < b || y0 > t; if (out) return [rect(x0, y0, x1, y1)]; return [x0 < l && rect(x0, y0, l, y1), x1 > r && rect(r, y0, x1, y1), y0 < b && rect(Math.max(x0, l), y0, Math.min(x1, r), b), y1 > t && rect(Math.max(x0, l), t, Math.min(x1, r), y1)].filter((q) => !!q) as Ring[]; }); });
}

export const WORLDS: Record<string, Place> = { 'starship bridge': starshipBridge, 'ruined splendid city': finished(ruinedCity), 'laboratory of today': laboratoryOfToday };
