/** Three rooms where one works or dines out of sight: a police station of the fairies in the rock, a cellar all of glass, a shed where they print. */
import { between, box, circle, line, star } from '../draw';
import { blend, shift } from '../colour';
import type { Ring } from '../cut';
import type { Card } from '../scene';
import { HALF, type Place } from './common';
import { bounds, flame, flow, frame, leaf, many, pick, rect, ribbon, room, soft, stand, turned, within, type High, type Point, type Shape } from './room';

const two = [-1, 1] as const;
/** A box whose corners were rounded off. */
const eased = (l: number, b: number, r: number, t: number, q: number): Ring =>
  ([[r - q, b + q, -0.5], [r - q, t - q, 0], [l + q, t - q, 0.5], [l + q, b + q, 1]] as const).flatMap(([x, y, a]) => line(5, (s) => [x + q * Math.cos((a + s / 2) * Math.PI), y + q * Math.sin((a + s / 2) * Math.PI)] as [number, number]));
const ringed = (x: number, y: number, r: number, wide: number, squash = 1): Shape => ({ ring: circle(x, y, r, 34, squash), holes: [circle(x, y, r - wide, 32, squash)] });

/* ---- The police under the earth ---- */

const policeStation = room('in a police station of the fairies, deep under the earth: a low modern room cut out of the rock, a glow of lava behind a thick pane, screens, a scanner on an arm that looks into somebody’s eye, helmets and mechanical wings on a rack; Artemis Fowl, the secret base of an underground people, machines better than ours (for people at a desk above ground take "office")', (k) => {
  const { d, card } = k;
  const rock = pick(d, ['#6d5a76', '#5f5d7c', '#77596a']);
  const [plate, pale, green] = ['#93aba4', '#c4d3ca', '#3f7d57'];
  const cyan = '#7fe6ea';
  const [p, q] = [between(d, 0, 6), between(d, 0, 6)];
  const rough = (x: number) => 0.022 * Math.sin(x * 11 + p) + 0.014 * Math.sin(x * 23 + q);
  const high: High = (x) => 0.95 - 0.1 * Math.abs(x) ** 2 + rough(x);
  const pane = eased(-0.58, 0.27, -0.06, 0.66, 0.07);
  const [ex, ey] = [0.38, 0.5]; // the eye on the large screen
  const lid = (s: number, w = 0.15, h = 0.082): Ring => flow([[ex - w * s, ey - 0.012 * s], [ex - w * 0.45 * s, ey + h * 0.8 * s], [ex + 0.01, ey + h * s], [ex + w * 0.55 * s, ey + h * 0.66 * s], [ex + w * s, ey + 0.012 * s], [ex + w * 0.5 * s, ey - h * 0.7 * s], [ex, ey - h * 0.88 * s], [ex - w * 0.5 * s, ey - h * 0.68 * s]], 4, true);
  const hot = (colour: string, glow = 1, low?: string) => ({ tone: { top: colour, low: low ?? colour, high: 0.6, glow } });
  const lava = (y: number, a: number, f: number): Ring => [[-0.72, 0.2], ...line(30, (t) => [-0.72 + 0.74 * t, y + a * Math.sin(t * f + p) + a * 0.5 * Math.sin(t * f * 2.3 + q)] as [number, number]), [0.02, 0.2]];
  // The rock over their heads, near by: one looks in under it.
  const near = (wide: number, up: number, top: number): Ring => [[-HALF, 0], ...line(40, (t) => { const x = -HALF + 2 * HALF * t; return [x, top - 0.12 * x * x + rough(x * 1.3 + 2)] as [number, number]; }), [HALF, 0], ...line(48, (t) => { const a = Math.PI * t; const c = Math.cos(a); return [Math.sign(c) * wide * Math.abs(c) ** 0.42 * (1 + 0.012 * Math.sin(t * 40)), up * Math.sin(a) ** 0.36 + 0.012 * Math.sin(t * 31 + p) * Math.sin(a)] as [number, number]; })];
  const [hx, hy] = [-0.13, 0.475]; // the head of the scanner: beside the crease, that would cut it in two
  /** Rock in front of the lamps still gets some of their light. */
  const lighted = (c: Card): Card => ({ ...c, tone: { ...c.tone, low: blend(c.tone.top, '#ff9a5a', 0.16), high: 0.7, glow: 0.22 } });
  const helmet = (x: number, y: number, s: number, lift: number): Card[] => k.piece(`helmet${x}${y}`, x, y, s, [
    [green, lift, [soft([[-0.5, 0], [-0.54, 0.45], [-0.36, 0.86], [0.04, 1], [0.42, 0.84], [0.54, 0.45], [0.46, 0]], 4)]],
    ['#f0b45a', lift + 0.005, [soft([[-0.3, 0.2], [-0.42, 0.42], [-0.32, 0.62], [0.08, 0.66], [0.44, 0.56], [0.48, 0.36], [0.36, 0.2]], 3)]],
    ['#fbe0a4', lift + 0.0085, [ribbon([[-0.26, 0.53], [0.02, 0.57]], 0.07, 0.03)]],
  ]);
  const wing = (x: number, y: number, s: number): Shape[] => many(4, (n) => leaf(x, y, s * (1 - n * 0.14), Math.PI * (0.62 + n * 0.17), 0.2));
  return {
    layers: [
      stand(-0.6, [
        // What there is behind the pane: a cavern, a fall of lava and the lake it runs into.
        { shapes: [{ ring: rect(-0.76, 0.18, 0.04, 0.76) }], tone: { top: '#7a1f2a', low: '#ff8a30', high: 0.62, glow: 0.8 }, shine: { at: [-0.35, 0.42], wide: 1.5, much: 0.6, colour: '#ff8a3a' } },
        { ...card('#4a1626', [[[-0.76, 0.76], [-0.76, 0.36], [-0.68, 0.42], [-0.62, 0.56], [-0.55, 0.6], [-0.5, 0.52], [-0.46, 0.63], [-0.36, 0.66], [-0.3, 0.6], [-0.22, 0.64], [-0.16, 0.5], [-0.12, 0.6], [-0.06, 0.4], [0.04, 0.34], [0.04, 0.76]]], 0.01), ...hot('#5a1a2c', 0.45) },
        { ...card('#ffb03a', [soft([[-0.37, 0.67], [-0.3, 0.67], [-0.29, 0.52], [-0.265, 0.4], [-0.23, 0.32], [-0.42, 0.32], [-0.385, 0.42], [-0.38, 0.55]], 4)], 0.016), ...hot('#ff9a2a', 1.1) },
        { ...card('#ffe08a', [ribbon(flow([[-0.345, 0.67], [-0.35, 0.52], [-0.36, 0.42], [-0.375, 0.33]], 4), 0.016, 0.01), ribbon(flow([[-0.318, 0.67], [-0.312, 0.5], [-0.29, 0.36]], 4), 0.01, 0.014)], 0.021), ...hot('#ffe48a', 1.3) },
        { ...card('#3a1224', [[[-0.62, 0.2], [-0.6, 0.38], [-0.555, 0.44], [-0.52, 0.36], [-0.5, 0.2]], [[-0.19, 0.2], [-0.17, 0.36], [-0.13, 0.41], [-0.1, 0.35], [-0.08, 0.2]]], 0.026), ...hot('#43152a', 0.3) },
        { ...card('#ff7a1e', [lava(0.345, 0.008, 9)], 0.032), ...hot('#ff8420', 1.05, '#ffb03a'), part: 'lava', move: { how: 'bob', far: 0.006, takes: 5 } },
        { ...card('#ffd25e', [ribbon([[-0.6, 0.325], [-0.5, 0.33], [-0.42, 0.323]], 0.009, 0.002), ribbon([[-0.3, 0.315], [-0.2, 0.322], [-0.12, 0.316]], 0.009, 0.002), circle(-0.46, 0.35, 0.011, 10, 0.7), circle(-0.24, 0.348, 0.008, 10, 0.7)], 0.038, 0, { thick: 0.003 }), ...hot('#ffdc6e', 1.3), part: 'lava', move: { how: 'bob', far: 0.006, takes: 5 } },
      ]),
      stand(-0.5, [
        ...k.wall({ high, colour: rock, holes: [pane], pattern: 'none', far: 0.08 }),
        // It was hewn: planes of the rock that catch the light.
        card(shift(rock, 0.055), many(22, (n) => { const [x, y] = [-0.86 + n * 0.082, 0.8 + 0.05 * Math.sin(n * 2.4) - 0.08 * (((n - 10.5) * 0.082) ** 2)]; const s = between(d, 0.028, 0.05); return [[x - s, y - s * 0.3], [x + s * 0.2, y - s * 0.62], [x + s, y + s * 0.1], [x + s * 0.1, y + s * 0.7]] as Ring; }), 0.004, 0.08, { thick: 0.004 }),
        card(shift(rock, -0.06), many(18, (n) => { const [x, y] = [-0.82 + n * 0.098, 0.77 + 0.055 * Math.cos(n * 1.9)]; const s = between(d, 0.018, 0.034); return [[x - s, y], [x, y - s * 0.7], [x + s, y - s * 0.1], [x + s * 0.2, y + s * 0.3]] as Ring; }), 0.0045, 0.08, { thick: 0.004 }),
        // The lining: smooth plates with round corners, and a strip of light over them.
        card(plate, [{ ring: eased(-0.9, 0, 0.9, 0.735, 0.06), holes: [pane] }], 0.012, 0.05), card(shift(plate, -0.07), [rect(-0.89, 0.2, 0.89, 0.212), rect(0.03, 0.02, 0.038, 0.7), ...[-0.72, 0.72].map((x) => rect(x - 0.004, 0.02, x + 0.004, 0.7)), rect(-0.36, 0.02, -0.352, 0.2), rect(0.38, 0.02, 0.388, 0.2)], 0.0185, 0.05, { thick: 0.002 }),
        card(green, [rect(-0.89, 0.12, 0.89, 0.16)], 0.0185, 0.05, { thick: 0.003 }),
        k.glows('#e9fff4', [eased(-0.84, 0.695, 0.84, 0.713, 0.008)], 0.019, [0, 0.7, 1.6, 0.25, '#cdfff0'], { always: true }),
        // The frame of the pane is as thick as a door.
        card('#5f7672', [{ ring: eased(-0.64, 0.21, 0, 0.72, 0.1), holes: [pane] }], 0.0245, 0.03), card(pale, [{ ring: eased(-0.625, 0.225, -0.015, 0.705, 0.092), holes: [eased(-0.598, 0.252, -0.042, 0.678, 0.08)] }], 0.031, 0.02, { thick: 0.004 }),
        card('#3c4f4e', [...many(6, (n) => circle(-0.545 + n * 0.09, 0.238, 0.0085, 9)), ...many(6, (n) => circle(-0.545 + n * 0.09, 0.692, 0.0085, 9)), ...two.flatMap((s) => many(3, (n) => circle(-0.32 + s * 0.2915, 0.36 + n * 0.105, 0.0085, 9)))], 0.0355, 0.02, { thick: 0.002 }),
        { ...card('#ffd9a0', [[[-0.565, 0.46], [-0.425, 0.65], [-0.39, 0.65], [-0.565, 0.415]], [[-0.565, 0.385], [-0.37, 0.65], [-0.358, 0.65], [-0.565, 0.368]]], 0.0125, 0, { thick: 0.002 }), ...hot('#ffc890', 0.8) },
        // The large screen: an eye, and what the machine reads in it.
        card('#2c3a42', [eased(0.1, 0.33, 0.67, 0.67, 0.03)], 0.025, 0.02), { ...card('#134a5c', [eased(0.12, 0.35, 0.65, 0.65, 0.018)], 0.032), ...hot('#14506a', 0.75, '#1d7486'), shine: { at: [ex, ey], wide: 0.9, much: 0.4, colour: cyan } },
        { ...card('#d8f6f0', [lid(1)], 0.037, 0, { thick: 0.003 }), ...hot('#cdf3ee', 0.8) }, { ...card('#2f9fb4', [circle(ex, ey, 0.068, 30)], 0.041, 0, { thick: 0.003 }), ...hot('#2f9fb4', 0.8) }, { ...card('#8ff0e0', many(20, (n) => { const a = (n / 20) * Math.PI * 2; return ribbon([[ex + 0.033 * Math.cos(a), ey + 0.033 * Math.sin(a)], [ex + (n % 2 ? 0.062 : 0.052) * Math.cos(a), ey + (n % 2 ? 0.062 : 0.052) * Math.sin(a)]], 0.006, 0.002); }), 0.0445, 0, { thick: 0.002 }), ...hot('#9ff5e6', 0.9) },
        { ...card('#0c2230', [circle(ex, ey, 0.03, 22)], 0.0447, 0, { thick: 0.002 }), ...hot('#0c2230', 0.1) }, { ...card('#ffffff', [circle(ex + 0.022, ey + 0.026, 0.011, 12)], 0.048, 0, { thick: 0.002 }), ...hot('#ffffff', 1.1) },
        { ...card(cyan, [...two.flatMap((a) => two.map((b): Ring => [[ex + a * 0.225, ey + b * 0.115], [ex + a * 0.225, ey + b * 0.075], [ex + a * 0.217, ey + b * 0.075], [ex + a * 0.217, ey + b * 0.107], [ex + a * 0.18, ey + b * 0.107], [ex + a * 0.18, ey + b * 0.115]])), ...many(4, (n) => rect(0.55, 0.385 + n * 0.024, 0.58 + 0.018 * ((n * 7) % 3), 0.385 + n * 0.024 + 0.011)), ...many(5, (n) => box(0.15 + n * 0.018, 0.385, 0.011, 0.014 + 0.012 * ((n * 5) % 4)))], 0.0395, 0, { thick: 0.002 }), ...hot('#a6fbf4', 1.1) },
      ]),
      stand(-0.4, [
        // The desk below it: keys, lights, three small screens, and carrots for whoever has the night shift.
        card('#3b4b50', [[[0.1, 0], [0.72, 0], [0.7, 0.15], [0.12, 0.15]]], 0, 0.02), card('#54686c', [0.135, 0.33, 0.525].map((x) => eased(x, 0.03, x + 0.16, 0.125, 0.012)), 0.006, 0.02, { thick: 0.003 }), k.glows('#8ff0a0', [0.135, 0.33, 0.525].map((x) => rect(x + 0.05, 0.1, x + 0.11, 0.107)), 0.0095, undefined, { always: true, thick: 0.002 }), card(plate, [[[0.08, 0.145], [0.74, 0.145], [0.7, 0.225], [0.12, 0.225]]], 0.006), card(pale, [rect(0.075, 0.135, 0.745, 0.15)], 0.0125),
        card('#2c3a42', [[[0.215, 0.158], [0.465, 0.158], [0.458, 0.208], [0.225, 0.208]]], 0.0125), card('#dfe9e2', many(3, (r) => many(9, (n) => box(0.236 + r * 0.002 + n * 0.0255, 0.163 + r * 0.0145, 0.019, 0.01))).flat(), 0.0195, 0, { thick: 0.002 }),
        ...[['#ffd25e', 0], ['#8ff0a0', 1]].map(([c, m]) => k.glows(c as string, [0, 1].map((r) => circle(0.148 + (m as number) * 0.03, 0.172 + r * 0.026, 0.009, 10)), 0.0126 + (m as number) * 0.0002, undefined, { always: true, thick: 0.004 })),
        card('#f3ead6', [turned(0.655, 0.205, [[0.028, 0], [0.036, 0.008], [0.056, 0.036]], 1, 2)], 0.02, 0, { part: 'carrots' }), card('#f08a3a', [[0.623, 0.9], [0.647, 0.35], [0.672, -0.2], [0.695, -0.8]].map(([x, a]) => ribbon([[x, 0.225], [x - Math.sin(a) * 0.055, 0.225 + Math.cos(a) * 0.075]], 0.012, 0.022)), 0.014, 0, { part: 'carrots' }), card('#6fae5a', [[0.623, 0.9], [0.647, 0.35], [0.672, -0.2], [0.695, -0.8]].flatMap(([x, a]) => [-0.4, 0.1, 0.5].map((b) => leaf(x - Math.sin(a) * 0.055, 0.225 + Math.cos(a) * 0.075, 0.036, Math.PI / 2 + a + b, 0.2))), 0.0125, 0, { part: 'carrots', thick: 0.003 }),
      ]),
      stand(-0.27, [
        // A rack with helmets, and the wings that go with them.
        card('#3b4b50', [{ ring: eased(-0.86, 0, -0.61, 0.62, 0.03), holes: [eased(-0.84, 0.33, -0.63, 0.6, 0.02), eased(-0.84, 0.05, -0.63, 0.3, 0.02)] }], 0.006), card('#26333a', [rect(-0.85, 0.01, -0.62, 0.61)], 0), k.glows(cyan, [rect(-0.825, 0.57, -0.645, 0.578)], 0.0125, [-0.74, 0.5, 0.5, 0.25, cyan], { always: true, thick: 0.002 }),
        card(pale, [rect(-0.85, 0.32, -0.62, 0.335), rect(-0.85, 0.035, -0.62, 0.05)], 0.0125), ...helmet(-0.735, 0.336, 0.125, 0.014),
        ...[['#e8efe6', 0.0135, 0.15], ['#a9c9c4', 0.0165, 0.1]].map(([c, l, s]) => card(c as string, two.flatMap((w) => wing(0, 0, s as number).map((r) => (r as Ring).map(([x, y]) => [-0.735 - w * (x - 0.012) * 0.86, 0.17 + y] as const))), l as number, 0, { part: 'wings', thick: 0.003 })), card('#5f7672', [eased(-0.757, 0.1, -0.713, 0.23, 0.014)], 0.02, 0, { part: 'wings' }), k.glows('#8ff0a0', [circle(-0.735, 0.2, 0.008, 10)], 0.0245, undefined, { always: true, part: 'wings', thick: 0.002 }),
      ]),
      stand(-0.2, [
        lighted(card(shift(rock, -0.03), [near(0.875, 0.85, 1.03)], 0)),
        // Planes that the light of the room catches, darker ones between them, and stone that dripped.
        ...[[0.06, 9], [-0.045, 8], [0.025, 7]].map(([light, count], m) => lighted(card(shift(rock, light), many(count, (n) => { const x = -0.84 + ((n + m * 0.34) * 1.7) / count; const [w, h, y] = [between(d, 0.055, 0.082), between(d, 0.018, 0.03), 0.935 - 0.1 * x * x + (m - 1) * 0.05 + between(d, -0.006, 0.006)]; const [way, a1, a2, a3] = [n % 2 ? 1 : -1, between(d, -0.6, 0.1), between(d, 0.2, 0.8), between(d, -0.5, 0.4)]; return [[-1, a3 * 0.6], [a1, -1], [a2, -0.75], [1, -a3 * 0.4], [a2 - 0.5, 1]].map(([a, b]) => [Math.max(-0.92, Math.min(0.92, x + a * w * way)), y + b * h] as const); }), 0.006 + m * 0.0002, 0, { thick: 0.004 }))),
        lighted(card(shift(rock, -0.03), [[-0.69, 0.1, 0.055], [-0.6, 0.05, 0.035], [0.52, 0.045, 0.034], [0.62, 0.11, 0.055], [0.71, 0.06, 0.035]].map(([x, long, w]) => { const y = 0.85 * Math.sin(Math.acos((Math.abs(x) / 0.875) ** 2.38)) ** 0.36; return flow([[x - w, y + 0.03], [x - w * 0.42, y - long * 0.3], [x - w * 0.14, y - long * 0.8], [x + w * 0.06, y - long], [x + w * 0.22, y - long * 0.7], [x + w * 0.5, y - long * 0.25], [x + w, y + 0.03]], 3); }), 0.0035, 0, { thick: 0.0045 })),
        // The scanner comes down out of the rock on its arm, and looks somebody in the eye.
        card('#5f7672', [eased(0.02, 0.83, 0.22, 0.89, 0.02)], 0.012, 0, { part: 'scanner' }), card('#d9e4dc', [ribbon([[0.12, 0.85], [0.21, 0.66]], 0.036), ribbon([[0.21, 0.66], [hx + 0.06, hy + 0.075]], 0.03)], 0.018, 0, { part: 'scanner' }), card('#7f9a94', [ribbon([[0.131, 0.827], [0.198, 0.686]], 0.008), ribbon([[0.186, 0.65], [hx + 0.09, hy + 0.09]], 0.007)], 0.024, 0, { part: 'scanner', thick: 0.002 }), card('#3c4f4e', [circle(0.21, 0.66, 0.028, 18), circle(0.12, 0.852, 0.025, 18), circle(hx + 0.066, hy + 0.078, 0.021, 18)], 0.0245, 0, { part: 'scanner' }), card('#f0b45a', [circle(0.21, 0.66, 0.012, 14), circle(0.12, 0.852, 0.01, 14)], 0.031, 0, { part: 'scanner', thick: 0.003 }),
        card('#3c4f4e', [circle(hx, hy, 0.094, 36)], 0.0265, 0, { part: 'scanner' }), card('#d9e4dc', [ringed(hx, hy, 0.088, 0.02)], 0.033, 0, { part: 'scanner' }), k.glows('#1f93a8', [circle(hx, hy, 0.067, 30)], 0.0325, [hx, hy, 0.8, 0.5, cyan], { always: true, part: 'scanner' }), k.glows('#c9fffa', [ringed(hx, hy, 0.054, 0.008), ...many(12, (n) => { const a = (n / 12) * Math.PI * 2; return ribbon([[hx + 0.026 * Math.cos(a), hy + 0.026 * Math.sin(a)], [hx + 0.041 * Math.cos(a), hy + 0.041 * Math.sin(a)]], 0.004); })], 0.0395, undefined, { always: true, part: 'scanner', thick: 0.002 }), card('#0c2a38', [circle(hx, hy, 0.022, 20)], 0.04, 0, { part: 'scanner', thick: 0.002 }), card('#ffffff', [circle(hx + 0.014, hy + 0.014, 0.007, 10)], 0.043, 0, { part: 'scanner', thick: 0.002 }),
      ]),
      stand(0.46, [
        // Toadstools in a trough shine, as street lamps do up there, and a case stands ready.
        card('#5f7672', [[[-0.9, 0], [-0.62, 0], [-0.6, 0.07], [-0.92, 0.07]]], 0.012), card(pale, [rect(-0.93, 0.064, -0.59, 0.08)], 0.018), card('#efe2cf', [[-0.86, 0.15], [-0.79, 0.2], [-0.72, 0.14], [-0.65, 0.17]].map(([x, y]) => ribbon([[x + 0.004, 0.06], [x, y]], 0.018, 0.012)), 0.004), k.glows('#8fe8c0', [[-0.86, 0.15, 0.036], [-0.72, 0.14, 0.032]].map(([x, y, r]) => [...line(10, (t) => [x + r * Math.cos(t * Math.PI), y - 0.008 + r * 1.05 * Math.sin(t * Math.PI)] as [number, number])]), 0.0102, [-0.77, 0.15, 0.6, 0.45, '#8fe8c0'], { always: true, part: 'toadstools' }), k.glows('#f0a86a', [[-0.79, 0.2, 0.042], [-0.65, 0.17, 0.036]].map(([x, y, r]) => [...line(10, (t) => [x + r * Math.cos(t * Math.PI), y - 0.008 + r * 1.05 * Math.sin(t * Math.PI)] as [number, number])]), 0.0104, undefined, { always: true, part: 'toadstools' }),
        card('#fff4dc', [[-0.8, 0.215], [-0.775, 0.21], [-0.655, 0.183], [-0.868, 0.163], [-0.848, 0.156], [-0.72, 0.153]].map(([x, y]) => circle(x, y, 0.006, 7)), 0.0165, 0, { part: 'toadstools', thick: 0.002 }),
        card(green, [eased(0.62, 0.0, 0.9, 0.13, 0.018)], 0), card(shift(green, 0.12), [rect(0.622, 0.082, 0.898, 0.09), rect(0.67, 0.0, 0.684, 0.13), rect(0.836, 0.0, 0.85, 0.13)], 0.007, 0, { thick: 0.003 }), card('#d9e4dc', [{ ring: eased(0.71, 0.122, 0.81, 0.165, 0.014), holes: [eased(0.722, 0.13, 0.798, 0.154, 0.008)] }, box(0.76, 0.066, 0.034, 0.03)], 0.0075),
      ]),
    ],
    ground: { ...k.floor('#52646a'), flat: [
      ...[0, 1, 2].map((m) => k.laid(k.veil([0.16, -0.06, 0.05][m]), many(17 * 11, (n) => n).filter((n) => (n * 7 + Math.floor(n / 17) * 5) % 3 === m).map((n) => { const [c, q] = [(n % 17) - 8, Math.floor(n / 17) - 5]; const [x, z] = [(c + (q % 2 ? 0.5 : 0)) * 0.128, q * 0.111]; return within(many(6, (e) => { const a = ((e + 0.5) / 6) * Math.PI * 2; return [x + 0.07 * Math.cos(a), z + 0.07 * Math.sin(a)] as const; }), [-0.955, -0.7, 0.955, 0.7]); }).filter((q) => q.length > 2))),
      k.laid('#ff9a4a3c', [[[-0.62, -0.5], [-0.08, -0.5], [0.0, -0.06], [-0.66, -0.06]]]), k.laid('#ffc06a34', [[[-0.5, -0.5], [-0.18, -0.5], [-0.14, -0.2], [-0.52, -0.2]]]),
      // Here one has to stand still.
      k.laid('#7fe6ea55', [ringed(0, 0.12, 0.34, 0.018, 0.62), ringed(0, 0.12, 0.27, 0.007, 0.62)]), k.laid('#c9fffa70', many(12, (n) => { const a = (n / 12) * Math.PI * 2; return ribbon([[0.285 * Math.cos(a), 0.12 + 0.177 * Math.sin(a)], [0.31 * Math.cos(a), 0.12 + 0.192 * Math.sin(a)]], 0.01); })), k.laid('#7fe6ea1c', [circle(0, 0.12, 0.26, 40, 0.62)]),
    ] },
    rows: { ...k.rows(0.64, 0.6), back: k.row(-0.17, 0.08, 0.24, [[-1, -0.64], [0.7, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.57], [0.56, 1]]) },
    fire: k.burning([-0.35, 0.42, -0.3], 0.55, '#ff9a5a'),
    light: { dark: Math.max(0.72, k.mood.dark), much: k.mood.light.much * 0.75, sky: '#a9d9dc', key: '#e6f4ee' },
  };
});

/* ---- A cellar all of glass ---- */

const glassCellar = room('in a round vaulted cellar whose walls are of smooth green glass that shines by itself, older than the town above it: a long dark table laid with silver and gold, high-backed chairs, a narrow stair going up, no window; the den of rich thieves (The Lies of Locke Lamora), a feast in a secret place, elves or sorcerers at table (for a cellar with bottles and coal take "cellar")', (k) => {
  const { d, card } = k;
  const [deep, sea, light] = pick(d, [['#1f7a68', '#57c3a0', '#c8f7dc'], ['#1f7472', '#55b9ad', '#c9f5e6'], ['#2b7f5a', '#6ac792', '#d5f8d2']] as const);
  const [wood, silver, gold] = ['#3a2530', '#cfd9de', '#dcae4c'];
  const [foot, rise] = [0.36, 0.8];
  /** Where the glass is: so far round the wall, and so far up the vault (below nothing it is still upright). */
  const at = (round: number, up: number, r = 0.93): Point => [r * Math.sin(round) * Math.cos(Math.max(0, up)), up < 0 ? foot * (1 + up) : foot + rise * Math.sin(up)];
  const COUNT = 9;
  const top = 1.5;
  const gore = (a: number, b: number): Ring => [at(a, -1), at(b, -1), ...line(14, (t) => at(b, t * top) as [number, number]), ...line(14, (t) => at(a, (1 - t) * top) as [number, number])];
  const edge = (n: number) => -Math.PI / 2 + (n / COUNT) * Math.PI;
  const way: Ring = [[0.497, 0], [0.677, 0], ...line(12, (t) => [0.587 + 0.09 * Math.cos(t * Math.PI), 0.47 + 0.1 * Math.sin(t * Math.PI)] as [number, number])];
  const glass = (light: string, low: string, glow: number) => ({ tone: { top: light, low, high: 0.95, glow } });
  const streak = (round: number, from: number, to: number, wide: number): Ring => ribbon(line(12, (t) => at(round, from + (to - from) * t) as [number, number]), wide, wide * 0.25);
  const hoop = (r: number, high: number, wide: number, s = 0.36): Ring => { const half = (q: number, h: number) => line(40, (t) => { const a = Math.PI * t; const c = Math.cos(a); return [q * c, t === 0 || t === 1 ? 0 : s + (h - s) * Math.sin(a)] as [number, number]; }); return [...half(r, high), ...half(r - wide, high - wide * 0.8).reverse()]; };
  const chair = (x: number, n: number): Card[] => k.piece(`chair${n}`, x, 0, 1, [
    [wood, 0.0, [[[-0.052, 0], [0.052, 0], [0.056, 0.42], [0.036, 0.445], [0, 0.475], [-0.036, 0.445], [-0.056, 0.42]]]],
    ['#8a2f3f', 0.006, [soft([[-0.036, 0.2], [-0.04, 0.4], [0, 0.428], [0.04, 0.4], [0.036, 0.2]], 3)]],
    [gold, 0.0105, [circle(0, 0.448, 0.009, 9), ...many(5, (m) => circle(-0.028 + m * 0.014, 0.397 + 0.008 * (1 - Math.abs(m - 2) / 2), 0.0036, 6)), ...two.map((s) => circle(s * 0.05, 0.432, 0.009, 9))]],
  ]);
  const T = 0.215; // the board of the table
  const goblet = (x: number, s = 1): Ring => turned(x, T + 0.006, [[0.014 * s, 0], [0.004 * s, 0.006], [0.004 * s, 0.026 * s], [0.017 * s, 0.036 * s], [0.018 * s, 0.062 * s]], 1);
  const plate = (x: number, w = 0.036): Ring => circle(x, T + 0.004, w, 18, 0.26);
  return {
    layers: [
      stand(-0.6, [
        // The stair, step by step, up to a light.
        { shapes: [{ ring: rect(0.44, 0, 0.75, 0.7) }], tone: { top: '#123f3e', low: '#174f4a', glow: 0.25 } }, k.glows('#ffe2a0', [[[0.6, 0.44], [0.71, 0.44], [0.71, 0.6], [0.6, 0.6]]], 0.0078, [0.64, 0.5, 0.6, 0.6, '#ffd28a'], { always: true, thick: 0.002 }),
        ...many(8, (n) => 7 - n).map((n, m) => { const [y, w, x] = [n * 0.058, 0.2 - n * 0.013, 0.587 + 0.0011 * n * n]; return { ...card(blend(sea, '#123f3e', 0.25 + n * 0.055), [rect(x - w / 2, 0, x + w / 2, y + 0.05)], 0.0125 + m * 0.005), ...glass(blend(sea, '#0f3836', 0.35 + n * 0.05), blend(sea, '#0f3836', 0.45 + n * 0.05), 0.3) } as Card; }),
        ...many(8, (n) => 7 - n).map((n, m) => { const [y, w, x] = [n * 0.058, 0.2 - n * 0.013, 0.587 + 0.0011 * n * n]; return { ...card(light, [rect(x - w / 2, y + 0.041, x + w / 2, y + 0.051)], 0.0162 + m * 0.005, 0, { thick: 0.002 }), ...glass(blend(light, '#ffe2a0', n / 12), light, 0.6 - n * 0.03) } as Card; }),
      ]),
      stand(-0.5, [
        { shapes: [{ ring: [at(-Math.PI / 2, -1), at(Math.PI / 2, -1), ...line(50, (t) => { const a = Math.PI * t; return [0.93 * Math.cos(a), foot + rise * Math.sin(a)] as [number, number]; })], holes: [way] }], tone: { top: deep, low: sea, high: 0.9, glow: 0.4 }, shine: { at: [0, 0.6], wide: 2, much: 0.35, colour: light } },
        // Sheets of glass as high as the room, each bent to the middle of the vault; the light stands in them as in water.
        ...[0, 1, 2].map((m) => ({ ...card(sea, many(COUNT, (n) => n).filter((n) => n % 3 === m).map((n) => ({ ring: gore(edge(n) + 0.016, edge(n + 1) - 0.016), holes: n === 6 ? [way] : [] })), 0.007 + m * 0.0003), ...glass(blend(deep, sea, [0.45, 0.3, 0.15][m]), blend(sea, light, [0.42, 0.24, 0.34][m]), 0.5) }) as Card),
        { ...card(light, many(COUNT, (n) => (n === 6 ? [] : [streak(edge(n) + 0.09, -0.85 + 0.14 * ((n * 3) % 4), 0.9 + 0.1 * ((n * 5) % 4), 0.032)])).flat(), 0.0135, 0, { thick: 0.003 }), ...glass(sea, blend(sea, light, 0.75), 0.6) }, { ...card(light, many(COUNT, (n) => [streak(edge(n) + 0.05, n === 6 ? 0.45 : -0.75 + 0.16 * ((n * 5) % 4), 1.0 + 0.09 * ((n * 7) % 4), 0.009), streak(edge(n + 1) - 0.06, n === 6 ? 0.5 : -0.4 + 0.2 * ((n * 7) % 3), 0.7 + 0.13 * ((n * 5) % 4), 0.006)]).flat(), 0.0165, 0, { thick: 0.002 }), ...glass(blend(sea, light, 0.6), light, 0.85) },
        // Bubbles that never got out.
        { ...card(light, many(46, () => circle(...at(between(d, -1.35, 1.35), between(d, -0.7, 1.05)), between(d, 0.003, 0.009), 8)).filter((r) => { const [l, , q] = bounds(r); return q < 0.46 || l > 0.71; }), 0.0145, 0, { thick: 0.002 }), ...glass(light, light, 0.8) },
        // A ledge where the vault begins.
        { ...card(light, [ribbon(line(30, (t) => { const a = -1.55 + 3.1 * t; return [0.925 * Math.sin(a), foot + 0.02 * Math.cos(a)] as [number, number]; }).filter(([x]) => x < 0.48), 0.018), ribbon(line(8, (t) => { const a = 0.835 + 0.715 * t; return [0.925 * Math.sin(a), foot + 0.02 * Math.cos(a)] as [number, number]; }), 0.018)], 0.022), ...glass(blend(sea, light, 0.5), blend(sea, light, 0.5), 0.55) },
        card(gold, [{ ring: [[0.477, 0], [0.697, 0], ...line(14, (t) => [0.587 + 0.11 * Math.cos(t * Math.PI), 0.475 + 0.116 * Math.sin(t * Math.PI)] as [number, number])], holes: [[[0.4971, 0.001], [0.6769, 0.001], ...way.slice(2)]] }], 0.02, 0.04),
      ]),
      stand(-0.4, [
        // The next ring of the vault, nearer to us.
        { ...card(deep, [hoop(0.93, 1.17, 0.085)], 0), ...glass(blend(deep, '#0d3a3a', 0.25), blend(deep, sea, 0.5), 0.35) }, { ...card(light, [hoop(0.852, 1.109, 0.012)], 0.006, 0, { thick: 0.003 }), ...glass(sea, light, 0.7) },
        ...[-0.42, -0.25, -0.08, 0.09, 0.26].flatMap((x, n) => chair(x, n).map((c) => ({ ...c, lift: (c.lift ?? 0) + 0.012 + n * 0.0002 }))),
      ]),
      stand(-0.28, [
        // The table: legs like claws, a cloth down the middle, and what nobody down here has paid for.
        card(shift(wood, -0.05), [...[-0.5, 0.33].flatMap((x) => [turned(x, 0, [[0.045, 0], [0.05, 0.012], [0.02, 0.03], [0.014, 0.07], [0.032, 0.11], [0.036, 0.14], [0.022, 0.17], [0.03, 0.18]], 1, 2)]), rect(-0.5, 0.045, 0.33, 0.062)], 0), card(wood, [rect(-0.57, 0.155, 0.4, 0.19)], 0.006),
        card(shift(wood, 0.13), [[[-0.62, 0.188], [0.45, 0.188], [0.41, 0.236], [-0.58, 0.236]]], 0.012), card(shift(wood, 0.04), [rect(-0.625, 0.176, 0.455, 0.194)], 0.018), card(gold, many(19, (n) => circle(-0.59 + n * 0.0561, 0.17, 0.0058, 8)), 0.0125),
        card('#8a2f3f', [[[-0.21, 0.236], [0.04, 0.236], [0.05, 0.188], [0.05, 0.085], ...line(20, (t) => [0.05 - 0.27 * t, 0.085 - 0.014 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number]), [-0.22, 0.188]]], 0.0215), card(gold, [ribbon(line(24, (t) => [0.05 - 0.27 * t, 0.102 - 0.012 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number]), 0.007), ...many(8, (n) => box(-0.203 + n * 0.0338, 0.052 + 0.012 * (n % 2), 0.006, 0.022)), star(-0.085, 0.142, 0.02, 8, 0.5)], 0.026, 0, { thick: 0.002 }),
        // A goose on a dish of silver.
        card(silver, [circle(-0.085, 0.216, 0.1, 30, 0.2)], 0.0275, 0, { part: 'goose' }), card('#b8682c', [soft([[-0.165, 0.226], [-0.15, 0.27], [-0.1, 0.298], [-0.04, 0.29], [0.0, 0.255], [-0.005, 0.226], [-0.08, 0.216]], 4), ribbon([[-0.02, 0.25], [0.022, 0.278]], 0.03, 0.012)], 0.0325, 0, { part: 'goose' }), card('#dc924a', [soft([[-0.14, 0.258], [-0.105, 0.286], [-0.06, 0.284], [-0.075, 0.266], [-0.115, 0.256]], 3), soft([[-0.065, 0.236], [-0.04, 0.258], [-0.008, 0.25], [-0.02, 0.232]], 3)], 0.038, 0, { part: 'goose', thick: 0.003 }), card('#f3ead6', [circle(0.026, 0.281, 0.008, 8), circle(0.031, 0.273, 0.007, 8)], 0.038, 0, { part: 'goose', thick: 0.003 }), card('#6f9a4a', [-0.17, -0.15, -0.012, 0.004].map((x, n) => leaf(x, 0.218, 0.034, n < 2 ? 2.4 - n * 0.5 : 0.6 + (3 - n) * 0.5, 0.3)), 0.0385, 0, { part: 'goose', thick: 0.003 }),
        // Candlesticks, cups, a jug and a bowl of fruit.
        card(gold, [-0.31, 0.15].flatMap((x): Ring[] => [turned(x, T + 0.004, [[0.032, 0], [0.028, 0.01], [0.007, 0.02], [0.012, 0.045], [0.006, 0.06], [0.008, 0.13], [0.018, 0.138]], 1), ...two.map((s) => ribbon(flow([[x, T + 0.075], [x + s * 0.03, T + 0.07], [x + s * 0.052, T + 0.088], [x + s * 0.052, T + 0.112]], 4), 0.008)), ...two.map((s) => box(x + s * 0.052, T + 0.108, 0.026, 0.007))]), 0.0222), ...k.candles([-0.31, 0.15].flatMap((x): [number, number, number][] => [[x - 0.052, T + 0.114, 0.04], [x, T + 0.142, 0.045], [x + 0.052, T + 0.114, 0.04]]), 0.0225, 0.8, 0.35),
        card(silver, [plate(-0.5), plate(-0.38), plate(0.25), plate(0.36), turned(0.37, T + 0.004, [[0.024, 0], [0.012, 0.01], [0.034, 0.035], [0.032, 0.06], [0.012, 0.085], [0.018, 0.105]], 1, 2), ribbon(flow([[0.395, T + 0.095], [0.425, T + 0.075], [0.4, T + 0.035]], 4), 0.007)], 0.0286), card('#f4fafa', [ribbon([[0.352, T + 0.035], [0.353, T + 0.06]], 0.007)], 0.033, 0, { thick: 0.002 }), card(gold, [goblet(-0.44), goblet(-0.235, 0.92), goblet(0.07), goblet(0.3), turned(-0.53, T + 0.004, [[0.02, 0], [0.008, 0.01], [0.05, 0.034]], 1, 2)], 0.0288), card('#a83244', [circle(-0.552, T + 0.047, 0.016, 12), circle(-0.51, T + 0.044, 0.015, 12)], 0.022), card('#e0a23a', [circle(-0.532, T + 0.056, 0.017, 12)], 0.0245), card('#6f4a8a', many(6, (n) => circle(-0.497 + (n % 3) * 0.01, T + 0.03 - Math.floor(n / 3) * 0.011, 0.008, 8)), 0.0345, 0, { thick: 0.003 }),
      ]),
      stand(-0.19, [{ ...card(deep, [hoop(0.93, 1.13, 0.05)], 0), ...glass(blend(deep, '#0d3a3a', 0.5), blend(deep, sea, 0.2), 0.3) }, { ...card(light, [hoop(0.886, 1.092, 0.008)], 0.006, 0, { thick: 0.003 }), ...glass(sea, light, 0.7) }]),
      stand(0.46, [
        // Bottles in a tub of silver, and a chest that wouldn't shut any more.
        card('#2f5a44', [turned(-0.79, 0.08, [[0.024, 0], [0.024, 0.09], [0.009, 0.125], [0.009, 0.16]], 1)], 0.004), card('#6a2438', [ribbon([[-0.72, 0.09], [-0.695, 0.19]], 0.044, 0.04), ribbon([[-0.695, 0.185], [-0.68, 0.245]], 0.018)], 0.0065), card(gold, [box(-0.79, 0.222, 0.022, 0.026)], 0.0095), card(silver, [turned(-0.75, 0, [[0.06, 0], [0.064, 0.01], [0.045, 0.02], [0.092, 0.06], [0.1, 0.12]], 1, 2), ...two.map((s) => ribbon(flow([[-0.75 + s * 0.092, 0.1], [-0.75 + s * 0.122, 0.095], [-0.75 + s * 0.115, 0.065], [-0.75 + s * 0.088, 0.062]], 3), 0.008))], 0.012), card('#f4fafa', [turned(-0.75, 0.112, [[0.102, 0], [0.103, 0.012]]), ribbon(flow([[-0.82, 0.1], [-0.81, 0.06], [-0.785, 0.035]], 3), 0.01, 0.004)], 0.018, 0, { thick: 0.003 }), card('#8d9ba4', many(7, (n) => ribbon([[-0.785 + n * 0.014, 0.036], [-0.8 + n * 0.0185, 0.095]], 0.005)).slice(1), 0.0178, 0, { thick: 0.002 }),
        card(shift(wood, 0.04), [[[0.64, 0.12], [0.9, 0.12], [0.915, 0.23], [0.66, 0.235]]], 0), card(gold, [ringed(0.715, 0.135, 0.05, 0.012), circle(0.715, 0.135, 0.028, 16), ...many(9, (n) => circle(0.665 + n * 0.026, 0.118 + 0.012 * (n % 2), 0.013, 10)), turned(0.855, 0.11, [[0.012, 0], [0.012, 0.03], [0.028, 0.045], [0.03, 0.08]], 1)], 0.0065), card(silver, [circle(0.785, 0.135, 0.042, 22), ribbon([[0.83, 0.11], [0.9, 0.2]], 0.008)], 0.0045), card(blend(silver, '#8d9ba4', 0.5), [ringed(0.785, 0.135, 0.03, 0.005)], 0.0095, 0, { thick: 0.002 }), card(shift(wood, 0.1), [rect(0.64, 0, 0.9, 0.12)], 0.013), card(gold, [rect(0.632, 0.108, 0.908, 0.124), rect(0.632, 0, 0.908, 0.012), rect(0.632, 0, 0.65, 0.124), rect(0.89, 0, 0.908, 0.124), box(0.77, 0.06, 0.036, 0.05)], 0.019, 0, { thick: 0.004 }), card('#2a1a24', [circle(0.77, 0.09, 0.006, 8), box(0.77, 0.07, 0.006, 0.02)], 0.0245, 0, { thick: 0.002 }),
      ]),
    ],
    ground: { ...k.floor('#4f8f82'), flat: [
      // Rings of glass, and a carpet over them.
      ...[0.95, 0.82, 0.69].map((r, n) => k.laid(n % 2 ? '#c8f7dc26' : '#0d3a3a30', [ringed(0, 0.02, r, 0.06, 0.62)])), k.laid('#c8f7dc55', [0.89, 0.76, 0.63].map((r) => ringed(0, 0.02, r, 0.006, 0.62))), k.laid('#0d3a3a40', many(18, (n) => { const a = ((n + 0.5) / 18) * Math.PI * 2; return ribbon([[0.62 * Math.cos(a), 0.02 + 0.385 * Math.sin(a)], [0.95 * Math.cos(a), 0.02 + 0.59 * Math.sin(a)]], 0.006); })),
      ...k.round({ at: 0.13, wide: 0.5, deep: 0.31, field: '#7a2436', border: '#33284a', accent: '#d3a243' }),
    ] },
    rows: { ...k.rows(0.68, 0.72), back: k.row(-0.2, 0.08, 0.24, [[-1, 0.44], [0.8, 1]]) },
    fire: k.burning([0, 0.6, 0.0], 0.4, '#d8ffdc'),
    light: { dark: Math.max(0.7, k.mood.dark), much: k.mood.light.much * 0.72, key: '#eafbe6', sky: '#a5e2cc', floor: '#4f8f82' },
  };
});

/* ---- Where the news is printed ---- */

const printingShed = room('in a small printing works long ago: a low wooden shed with cases full of lead letters, printed sheets that hang on lines to dry, a slab of stone to set the pages on, a small window, a lamp; the first newspaper of a town (The Truth), pamphlets, a printer’s boy, a forbidden book; the press itself is a thing, "printing press"', (k) => {
  const { d, card } = k;
  const wood = pick(d, ['#8b7560', '#80736a', '#937459']);
  const [dark, brown, honey] = [shift(wood, -0.17), '#7d5236', '#b5834f'];
  const [sheet, ink, lead] = ['#f3ead2', '#3a3540', '#7d8794'];
  const high: High = (x) => 0.98 - 0.13 * x;
  const window = rect(-0.5, 0.4, -0.2, 0.63);
  const snow = k.mood.weather === 'snow';
  /** One printed sheet: its head, a picture on some, and columns of small print. x is its middle, y its upper edge. */
  const page = (x: number, y: number, w: number, h: number, lean: number, n: number): [Ring, Ring[], Ring[]] => {
    const turn = (r: Ring): Ring => r.map(([a, b]) => [x + a * Math.cos(lean) - b * Math.sin(lean), y + a * Math.sin(lean) + b * Math.cos(lean)] as const);
    const cut = n % 3 === 1;
    const lines = (l: number, r: number, from: number, to: number) => many(Math.max(1, Math.round((from - to) / 0.0125)), (m) => { const b = from - m * 0.0125; return rect(l, b - 0.0045, m % 4 === 3 ? l + (r - l) * 0.6 : r, b); });
    return [
      turn([[-w / 2, 0], [w / 2, 0], [w / 2 + 0.003, -h * 0.55], [w / 2 - 0.004, -h], [-w * 0.1, -h + 0.006], [-w / 2 + 0.003, -h - 0.002]]),
      [rect(-w * 0.38, -0.028, w * 0.38, -0.014), ...lines(-w * 0.4, -w * 0.04, cut ? -h * 0.62 : -0.042, -h + 0.014), ...lines(w * 0.05, w * 0.4, -0.042, -h + 0.014)].map(turn),
      cut ? [turn(rect(-w * 0.4, -h * 0.55, -w * 0.04, -0.042))] : [],
    ];
  };
  const hang = (all: [number, number, number][], rope: (x: number) => number, w: number, h: number, lift: number, part: string): Card[] => {
    const pages = all.map(([x, lean, n]) => page(x, rope(x) + 0.004, w, h, lean, n));
    const more = { part, move: { how: 'drift', far: 0.004, takes: 6 } } as const;
    return [card(sheet, pages.map((q) => q[0]), lift, 0.02, { ...more, tone: { ...k.mood.tone(sheet, 0.02), glow: 0.12 } }), card(ink, pages.flatMap((q) => q[1]), lift + 0.0055, 0.03, { ...more, thick: 0.002 }), card('#8d8578', pages.flatMap((q) => q[2]), lift + 0.0053, 0.03, { ...more, thick: 0.002 }), card(honey, all.flatMap(([x]) => two.map((s) => box(x + s * w * 0.36, rope(x + s * w * 0.36) - 0.012, 0.009, 0.028))), lift + 0.0095, 0, { ...more, thick: 0.003 })];
  };
  const first = (x: number) => 0.84 - 0.05 * x - 0.05 * Math.cos((x / HALF) * 1.5);
  /** A case of type: a tray full of little boxes, and in each of them a heap of letters. */
  const tray = (l: number, b: number, r: number, t: number, across: number, up: number, lift: number): Card[] => {
    const cells = many(across * up, (n) => { const [w, h] = [(r - l) / across, (t - b) / up]; const [x, y] = [l + (n % across) * w, b + Math.floor(n / across) * h]; return [x + 0.0035, y + 0.0035, x + w - 0.0035, y + h - 0.0035] as const; });
    return [
      card('#3b2a26', [rect(l, b, r, t)], lift), card(lead, cells.map(([x, y, u, v]) => { const h = (v - y) * between(d, 0.35, 0.8); return [[x, y], [u, y], [u, y + h * between(d, 0.5, 1)], [x + (u - x) * 0.6, y + h], [x + (u - x) * 0.25, y + h * 0.75], [x, y + h * between(d, 0.4, 0.9)]] as Ring; }), lift + 0.004, 0, { thick: 0.003 }), card('#c3ccd4', cells.filter(() => d() < 0.8).map(([x, y, u, v]) => box(x + (u - x) * between(d, 0.3, 0.7), y + (v - y) * between(d, 0.1, 0.35), 0.007, 0.007)), lift + 0.0075, 0, { thick: 0.002 }),
      card(honey, [{ ring: rect(l - 0.013, b - 0.013, r + 0.013, t + 0.013), holes: cells.map(([x, y, u, v]) => rect(x, y, u, v)) }], lift + 0.0105),
    ];
  };
  const lamp: Point = [0.3, 0.63];
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[-0.36, 0.56]], land: 'town', from: 0.35, half: 0.6, high: 0.84 }),
        ...(snow ? [card('#f7fbff', [[[-0.56, 0.34], [-0.14, 0.34], [-0.14, 0.44], ...line(14, (t) => [-0.14 - 0.42 * t, 0.44 + 0.012 * Math.sin(t * 9) + 0.02 * t] as [number, number])]], 0.056)] : []),
      ]),
      stand(-0.5, [
        ...k.wall({ high, colour: wood, holes: [window], pattern: 'planks', far: 0.1 }), card(shift(wood, -0.11), many(20, (n) => { const x = -0.86 + n * 0.092; return ribbon(flow([[x, between(d, 0.05, 0.2)], [x + between(d, -0.012, 0.012), 0.4], [x, between(d, 0.7, 0.85)]], 3), 0.004, 0.002); }).filter((r) => { const [l, , u] = bounds(r); return u < -0.51 || l > -0.19; }), 0.0102, 0.08, { thick: 0.002 }), card('#4a4038', many(20, (n) => [0.12, 0.78].map((y) => circle(-0.876 + n * 0.092, y, 0.0045, 6))).flat(), 0.0104, 0.05, { thick: 0.002 }),
        card(dark, [[[-HALF, 0.34], [HALF, 0.34], [HALF, 0.315], [-HALF, 0.315]]], 0.0105, 0.06),
        // The window, with snow in its corners.
        card('#d9c9a8', [frame(window, 3, 2, 0.012, 0.028), box(-0.35, 0.355, 0.4, 0.024)], 0.018, 0.04), ...(snow ? [card('#fbfdff', many(6, (n) => { const [x, y] = [-0.5 + (n % 3) * 0.1, 0.4 + Math.floor(n / 3) * 0.115]; return [[x, y], [x + 0.1, y], ...line(10, (t) => [x + 0.1 * (1 - t), y + 0.017 + 0.03 * Math.abs(t - 0.4) ** 1.7 + (n % 2 ? 0.006 * t : 0)] as [number, number])] as Ring; }), 0.0145, 0, { thick: 0.003, tone: { top: '#fbfdff', glow: 0.35 } })] : []),
        // A shelf with ink in bottles, and paper that is still white.
        card(brown, [rect(0.0, 0.46, 0.34, 0.482), ...[0.05, 0.29].map((x): Ring => [[x - 0.012, 0.462], [x + 0.012, 0.462], [x + 0.006, 0.4], [x - 0.006, 0.4]])], 0.018, 0.04), card('#33333f', [0.05, 0.11].map((x) => turned(x, 0.482, [[0.022, 0], [0.023, 0.05], [0.009, 0.064], [0.009, 0.08]], 1)), 0.0195, 0.03), card('#8a2f35', [turned(0.165, 0.482, [[0.02, 0], [0.021, 0.036], [0.009, 0.048], [0.009, 0.06]], 1)], 0.0197, 0.03), card('#d9c9a8', [box(0.05, 0.562, 0.014, 0.014), box(0.11, 0.562, 0.014, 0.014), box(0.165, 0.542, 0.014, 0.014), box(0.05, 0.496, 0.034, 0.022), box(0.11, 0.496, 0.034, 0.022)], 0.0245, 0.03, { thick: 0.003 }), card(sheet, many(5, (n) => rect(0.21 + (n % 2) * 0.004, 0.482 + n * 0.014, 0.315 + (n % 3) * 0.004, 0.494 + n * 0.014)), 0.0199, 0.03),
      ]),
      stand(-0.42, [
        // The capitals above, the small letters below, and drawers with more of them.
        card(shift(brown, -0.08), [[[0.39, 0], [0.89, 0], [0.89, 0.66], [0.39, 0.66]]], 0), card(brown, many(4, (n) => rect(0.41, 0.022 + n * 0.054, 0.87, 0.07 + n * 0.054)), 0.006), card('#d3a243', many(4, (n) => [0.525, 0.755].map((x) => box(x, 0.041 + n * 0.054, 0.034, 0.01))).flat(), 0.0125), ...tray(0.42, 0.455, 0.865, 0.635, 9, 5, 0.006), ...tray(0.405, 0.262, 0.88, 0.42, 8, 4, 0.013),
        // The slab of stone, a page in its iron frame, and the pad with the ink.
        card(brown, [rect(-0.835, 0, -0.8, 0.24), rect(-0.505, 0, -0.47, 0.24), rect(-0.825, 0.06, -0.485, 0.085), rect(-0.845, 0.2, -0.46, 0.24)], 0), card('#b9bcc0', [[[-0.875, 0.242], [-0.43, 0.242], [-0.46, 0.29], [-0.845, 0.29]]], 0.006), card('#e2e3e0', [rect(-0.88, 0.225, -0.425, 0.246)], 0.0125),
        card('#4a4650', [[[-0.785, 0.25], [-0.61, 0.25], [-0.62, 0.284], [-0.77, 0.284]]], 0.0127, 0, { thick: 0.003 }), card('#c3ccd4', many(4, (r) => [-0.763, -0.687].map((x) => rect(x + r * 0.002, 0.256 + r * 0.0066, x + 0.062, 0.2598 + r * 0.0066))).flat(), 0.0165, 0, { thick: 0.002 }), card(ink, [turned(-0.515, 0.262, [[0.03, 0], [0.036, 0.014], [0.02, 0.032]], 1, 2)], 0.0129), card(honey, [turned(-0.515, 0.292, [[0.012, 0], [0.007, 0.012], [0.014, 0.042], [0.001, 0.05]], 1, 2)], 0.0182),
        // Paper under it.
        card(sheet, many(6, (n) => rect(-0.775 + (n % 2) * 0.006, 0.086 + n * 0.014, -0.555 - (n % 3) * 0.005, 0.097 + n * 0.014)), 0.003),
      ]),
      stand(-0.36, [
        card('#cbb995', [ribbon(line(30, (t) => { const x = -0.92 + 1.84 * t; return [x, first(x)] as [number, number]; }), 0.006)], 0), ...hang([[-0.81, 0.02, 0], [-0.655, -0.03, 1], [-0.13, 0.03, 2], [0.1, -0.02, 3], [0.48, 0.03, 5], [0.64, -0.03, 4], [0.795, 0.02, 6]], first, 0.12, 0.165, 0.004, 'line'),
      ]),
      stand(-0.24, [
        // Posts and the beam of the roof; the second line is tied to them.
        card(dark, [rect(-0.93, 0, -0.89, 1.06), rect(0.89, 0, 0.93, 0.92), [[-0.93, 1.05], [0.93, 0.91], [0.93, 0.86], [-0.93, 1.0]], ribbon([[-0.905, 0.84], [-0.76, 1.01]], 0.034), ribbon([[0.905, 0.72], [0.77, 0.89]], 0.034)], 0), card(shift(dark, 0.07), [[[-0.93, 1.05], [0.93, 0.91], [0.93, 0.9], [-0.93, 1.04]], rect(-0.915, 0.02, -0.908, 0.98), rect(0.905, 0.02, 0.912, 0.86), ribbon([[-0.6, 1.005], [-0.2, 0.975]], 0.005, 0.002), ribbon([[0.2, 0.945], [0.6, 0.915]], 0.005, 0.002)], 0.006, 0, { thick: 0.003 }),
        // The lamp.
        card('#3a3436', [ribbon([[lamp[0], 0.93], [lamp[0], lamp[1] + 0.12]], 0.006), turned(lamp[0], lamp[1] + 0.09, [[0.012, 0], [0.012, 0.035]]), { ring: circle(lamp[0], lamp[1] + 0.135, 0.014, 12), holes: [circle(lamp[0], lamp[1] + 0.135, 0.008, 12)] }], 0.012, 0, { part: 'lamp' }), card('#4f6f66', [turned(lamp[0], lamp[1] + 0.035, [[0.095, 0], [0.09, 0.008], [0.03, 0.05], [0.018, 0.062]], 1)], 0.02, 0, { part: 'lamp' }), k.glows('#ffdf8a', [turned(lamp[0], lamp[1] - 0.05, [[0.018, 0], [0.034, 0.03], [0.03, 0.065], [0.02, 0.088]], 1, 2)], 0.014, [lamp[0], lamp[1], 1.3, 0.6, '#ffc873'], { always: true, part: 'lamp' }), card('#c08a3a', [turned(lamp[0], lamp[1] - 0.075, [[0.012, 0], [0.036, 0.01], [0.032, 0.028], [0.02, 0.034]], 1, 2)], 0.0205, 0, { part: 'lamp' }), k.glows('#fff6cc', [flame(lamp[0], lamp[1] - 0.038, 0.05)], 0.0205, undefined, { always: true, part: 'lamp', thick: 0.002 }),
      ]),
      stand(0.46, [
        // The news in bundles, ready to go out; and a hod of letters somebody has still to sort.
        ...[0, 1, 2].flatMap((n): Card[] => { const [x, y] = [n === 2 ? -0.77 : -0.79, n * 0.056]; return [card(['#e9dcbd', '#f3ead2', '#ebdfc4'][n], [rect(x - 0.105 + n * 0.006, y, x + 0.105 - n * 0.004, y + 0.053)], n * 0.0004, 0, { part: 'news' }), card('#b8a988', many(3, (m) => rect(x - 0.1 + n * 0.006, y + 0.011 + m * 0.013, x + 0.1 - n * 0.004, y + 0.0135 + m * 0.013)), 0.006 + n * 0.0004, 0, { part: 'news', thick: 0.002 })]; }),
        card('#a8503a', [box(-0.79, 0, 0.008, 0.17), ...[0.053, 0.109].map((y) => rect(-0.896, y, -0.684, y + 0.004))], 0.0095, 0, { part: 'news', thick: 0.002 }),
        card(sheet, [[[-0.88, 0.168], [-0.69, 0.168], [-0.72, 0.2], [-0.855, 0.2]]], 0.0098, 0, { part: 'news' }), card(ink, [[[-0.85, 0.19], [-0.73, 0.19], [-0.728, 0.1955], [-0.848, 0.1955]], ...many(3, (m): Ring => [[-0.868 + m * 0.004, 0.173 + m * 0.005], [-0.79, 0.173 + m * 0.005], [-0.79, 0.1755 + m * 0.005], [-0.867 + m * 0.004, 0.1755 + m * 0.005]]), ...many(3, (m): Ring => [[-0.78, 0.173 + m * 0.005], [-0.705 - m * 0.004, 0.173 + m * 0.005], [-0.706 - m * 0.004, 0.1755 + m * 0.005], [-0.78, 0.1755 + m * 0.005]])], 0.0155, 0, { part: 'news', thick: 0.002 }),
        card(brown, [[[0.62, 0], [0.9, 0], [0.915, 0.075], [0.605, 0.075]]], 0.0125, 0, { part: 'hod' }), card(honey, [rect(0.595, 0.068, 0.925, 0.086), rect(0.61, 0, 0.91, 0.012), rect(0.735, 0.012, 0.785, 0.07)], 0.019, 0, { part: 'hod' }), card(shift(lead, -0.08), [soft([[0.62, 0.07], [0.65, 0.11], [0.72, 0.13], [0.77, 0.145], [0.83, 0.125], [0.88, 0.1], [0.9, 0.07]], 3)], 0.002, 0, { part: 'hod' }),
        ...(['#c3ccd4', '#98a4b0'] as const).map((c, m) => card(c, many(13, (n) => { const x = 0.645 + ((n + m * 0.5) / 13) * 0.24; const [y, a] = [0.088 + (n % 3) * 0.013 + 0.012 * (1 - Math.abs(x - 0.76) / 0.12), between(d, 0, 3.1)]; return ribbon([[x - 0.013 * Math.cos(a), y - 0.013 * Math.sin(a)], [x + 0.013 * Math.cos(a), y + 0.013 * Math.sin(a)]], 0.013); }), 0.0072 + m * 0.0022, 0, { part: 'hod', thick: 0.003 })),
      ]),
    ],
    ground: k.ground('#8d7560', 'planks', { on: [
      ...k.sunlit(window, 3, 2, { from: -0.26, deep: 0.4, much: 0.7 }), ...[0.52, 0.42, 0.32, 0.22].map((r) => k.laid('#ffd99a16', [circle(0.16, 0.08, r, 44, 0.55)])), k.laid('#2f2a3838', [soft([[0.3, 0.02], [0.36, -0.03], [0.44, 0.0], [0.46, 0.06], [0.38, 0.08], [0.33, 0.07]], 3), circle(0.5, 0.0, 0.012, 9), circle(0.27, 0.08, 0.009, 9)]),
      // Sheets that didn't come out right.
      ...[[-0.42, 0.42, 0.4, 1], [0.38, 0.46, -0.3, 0], [0.52, -0.16, 0.7, 2]].flatMap(([x, z, a, n]) => { const [s, t, c] = page(0, 0, 0.13, 0.17, 0, n as number); const lay = (r: Ring): Ring => r.map(([u, v]) => [x + u * Math.cos(a) + v * Math.sin(a), z + u * Math.sin(a) - v * Math.cos(a)] as const); return [k.laid(sheet, [lay(s)]), k.laid('#6a6468', t.map(lay)), k.laid('#a89f90', c.map(lay))]; }),
      k.laid('#5d6672', many(14, () => { const [x, z] = [between(d, 0.4, 0.8), between(d, 0.12, 0.4)]; return box(x, z, 0.009, 0.013); })),
    ] }),
    rows: { ...k.rows(0.66, 0.62), back: k.row(-0.27, 0.08, 0.24, [[-1, -0.46], [0.42, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.62], [0.56, 1]]) },
    falls: 'dust',
    fire: k.burning([0.26, 0.58, 0.05], 0.85, '#ffc070'),
    light: { dark: Math.max(0.38, k.mood.dark) },
  };
});

export const CELLARS: Record<string, Place> = { 'fairy police station': policeStation, 'glass cellar': glassCellar, 'printing shed': printingShed };
