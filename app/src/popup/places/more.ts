/** Places that were still missing: from an Italian square to a street in the dark. */
import { arch, between, box, circle, land, line, star, type Dice } from '../draw';
import { blend, shift } from '../colour';
import type { Ring } from '../cut';
import { moodOf } from '../mood';
import type { Layer } from '../scene';
import { finished, prop, railing, terrace } from './abroad';
import { HALF, heaven, type Making, type Place } from './common';
import { INDOORS } from './indoors';
import { bare } from './land';
import { palm as coco } from './nature';
import {
  GLASS, IRON, SNOW, STEED, Pile, battlement, beam, bush, cat, clock, count, cypress, fountain, glow, ground, house, lathe, leaf, mix, pigeons, pools, range, rope, rows, sag, shrub, side, thin, tiles, tree, type Spot, type Style,
} from './town';

const both = [-1, 1] as const;
const pick = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];
/** What lies on the ground in this colour, white when it snows. */
const laid = ({ mood }: Making, colour: string, far = 0.06) => mood.tone(mood.weather === 'snow' ? blend(colour, SNOW, 0.75) : colour, far).top;
/** Stones that show in a wall here and there, and never over a window: left, right, foot and top of what they keep away from. */
const masonry = (d: Dice, [from, to, low, high]: readonly number[], size: number, n: number, keep: readonly (readonly number[])[]): Ring[] =>
  count(n, () => { const w = size * between(d, 1.4, 2.3); return box(between(d, from + w / 2 + 0.004, to - w / 2 - 0.004), low + Math.floor(between(d, 0, (high - low) / size - 0.01)) * size + size * 0.09, w, size * 0.82); })
    .filter((r) => keep.every(([a, b, c, e]) => r[1][0] < a - 0.006 || r[0][0] > b + 0.006 || r[2][1] < c - 0.006 || r[0][1] > e + 0.006));

/** Half a ring of stones over an opening. */
const hoop = (x: number, y: number, r: number, thick: number, steps = 18): Ring => [...line(steps, (t) => [x + (r + thick) * Math.cos(t * Math.PI), y + (r + thick) * Math.sin(t * Math.PI)] as [number, number]), ...line(steps, (t) => [x - r * Math.cos(t * Math.PI), y + r * Math.sin(t * Math.PI)] as [number, number])];

/* ---- A square in Florence ---- */

const TUSCAN: Style = { walls: ['#e6bd7c', '#d99f66', '#efd6a4', '#d58e64'], roofs: ['#b4593b'], trim: '#f3e2bf', doors: ['#4c6d52', '#6b4a36', '#5a6b48'], tops: ['eaves'], pane: 'sash', shutters: 1, bricks: 1.2, tile: 0.027 };
/** The town hall of a proud town: rough stone, windows in pairs, battlements on brackets with coats of arms between them, and a tower that stands on it all. */
function palazzo(p: Pile, x: number, wide: number, high: number, at: number, stone: string) {
  const { d } = p;
  const w = wide / 2;
  const [dark, pale] = [shift(stone, -0.12), shift(stone, 0.09)];
  const holes: Ring[] = [];
  const keep: number[][] = [];
  const cols = 4;
  // Two arches with a little column between them, under a round one.
  for (const [r, y] of [high * 0.38, high * 0.68].entries()) for (let c = 0; c < cols; c++) {
    const [cx, ww, h] = [x + ((c + 0.5) / cols - 0.5) * wide * 0.94, wide * 0.115, high * 0.17];
    const two = both.map((k) => arch(cx + k * ww * 0.26, y, ww * 0.42, h * 0.78, 7));
    holes.push(...two);
    keep.push([cx - ww * 0.72, cx + ww * 0.72, y - 0.012, y + h * 1.2]);
    p.put(0, GLASS, [box(cx, y - 0.003, ww * 1.05, h * 0.85)]);
    if (p.home(r ? 0.45 : 0.7)) p.lit([box(cx, y - 0.003, ww * 1.05, h * 0.85)]);
    p.put(3, pale, [{ ring: arch(cx, y, ww * 1.36, h * 1.16, 12), holes: [arch(cx, y, ww * 1.06, h * 1.02, 12)] }, box(cx, y - 0.009, ww * 1.5, 0.01), box(cx, y, ww * 0.07, h * 0.52)]).put(3, dark, [circle(cx, y + h * 0.84, ww * 0.1, 10)], { thick: 0.003 });
  }
  const gate = arch(x - w * 0.12, 0, wide * 0.16, high * 0.23, 12);
  keep.push([x - w * 0.36, x + w * 0.12, 0, high * 0.29]);
  p.put(3, pale, [{ ring: arch(x - w * 0.12, 0, wide * 0.23, high * 0.28, 14), holes: [gate] }]).put(3, '#5a3d2a', [gate]).put(4, '#7a5538', both.flatMap((k) => count(3, (n) => box(x - w * 0.12 + k * wide * 0.038, 0.008 + n * high * 0.055, wide * 0.055, high * 0.043))), { thick: 0.003 }).put(4.5, '#cf9f45', both.map((k) => circle(x - w * 0.12 + k * wide * 0.012, high * 0.1, 0.0045, 8)), { thick: 0.003 });
  for (const k of [-0.76, 0.36, 0.76]) { const h = box(x + k * w, high * 0.14, wide * 0.055, high * 0.075); holes.push(h); keep.push([h[0][0] - 0.01, h[1][0] + 0.01, high * 0.13, high * 0.225]); p.put(0, GLASS, [box(x + k * w, high * 0.13, wide * 0.07, high * 0.09)]).put(3, IRON, [box(x + k * w, high * 0.14, 0.003, high * 0.075), box(x + k * w, high * 0.175, wide * 0.055, 0.003)], { thick: 0.0015 }); }
  p.put(2, stone, [{ ring: box(x, 0, wide, high), holes }]);
  p.put(2.5, dark, masonry(d, [x - w, x + w, 0.02, high * 0.92], 0.026, 46, keep), { thick: 0.003 }).put(2.5, pale, masonry(d, [x - w, x + w, 0.02, high * 0.92], 0.026, 30, keep), { thick: 0.003 });
  p.put(3, pale, [box(x, high * 0.335, wide + 0.012, 0.011), box(x, high * 0.635, wide + 0.012, 0.011), box(x, 0, wide + 0.016, 0.026)]);
  /** Battlements that stand out from the wall on small arches. */
  const crown = (cx: number, half: number, y: number, size: number, arms: boolean) => {
    const n = Math.max(3, Math.round((half * 2) / (size * 1.5)));
    const [out, step] = [half + size * 0.42, ((half + size * 0.42) * 2) / n];
    p.put(4, stone, [{ ring: [...battlement(cx - out, cx + out, y + size * 2.6, size * 0.8, y + size)], holes: [] }]).put(4, stone, [{ ring: box(cx, y, out * 2, size * 1.05), holes: count(n, (k) => arch(cx - out + (k + 0.5) * step, y - 0.0001 + size * 0.06, step * 0.68, size * 0.8, 8)) }]).put(3.4, shift(stone, -0.2), [box(cx, y + size * 0.05, out * 1.94, size * 0.9)]);
    p.put(5, pale, [box(cx, y + size * 1.02, out * 2 + 0.008, size * 0.17), box(cx, y + size * 2.5, out * 2 + 0.006, size * 0.14)]);
    if (arms) p.put(3.8, '#f3e8cf', count(n, (k) => k).filter((k) => k % 2 === 0).map((k) => { const u = cx - out + (k + 0.5) * step; return lathe(u, y + size * 0.12, [[0, 0], [step * 0.2, size * 0.2], [step * 0.24, size * 0.58]]); })).put(3.8, '#b23a30', count(n, (k) => k).filter((k) => k % 2 === 1).map((k) => { const u = cx - out + (k + 0.5) * step; return lathe(u, y + size * 0.12, [[0, 0], [step * 0.2, size * 0.2], [step * 0.24, size * 0.58]]); })).put(4.3, '#b23a30', count(n, (k) => k).filter((k) => k % 2 === 0).map((k) => { const u = cx - out + (k + 0.5) * step; return circle(u, y + size * 0.44, step * 0.085, 7); }), { thick: 0.0015 }).put(4.3, '#e8c35c', count(n, (k) => k).filter((k) => k % 2 === 1).map((k) => { const u = cx - out + (k + 0.5) * step; return box(u, y + size * 0.36, step * 0.44, size * 0.13); }), { thick: 0.0015 });
    else p.put(5.4, dark, count(n * 2, (k) => box(cx - out + (k + 0.5) * step * 0.5, y + size * 1.55, step * 0.12, size * 0.5)), { thick: 0.0015 });
    return y + size * 3.4;
  };
  const roof = crown(x, w, high, 0.034, true);
  // The tower, a little out of the middle, as they do things there.
  const [tw, foot] = [wide * 0.105, roof - 0.03];
  p.put(2, shift(stone, 0.02), [box(at, foot, tw * 2, 0.27)]).put(3, dark, [...masonry(d, [at - tw, at + tw, foot + 0.03, foot + 0.26], 0.022, 16, [[at - 0.03, at + 0.03, foot + 0.1, foot + 0.2]])], { thick: 0.003 }).put(3, '#3d3230', [box(at, foot + 0.05, 0.008, 0.032), box(at, foot + 0.225, 0.008, 0.026)], { thick: 0.0015 });
  clock(p, at, foot + 0.15, tw * 0.52, 5);
  const up = crown(at, tw, foot + 0.26, 0.026, false);
  // Four round columns that carry the bell, and once more battlements.
  p.put(1, '#5b4a44', [box(at, up - 0.03, tw * 1.3, 0.13)]).put(1.5, '#b98d4e', [lathe(at, up + 0.012, [[tw * 0.34, 0], [tw * 0.26, 0.018], [tw * 0.2, 0.036], [0, 0.044]])]).put(2, stone, both.map((k) => box(at + k * tw * 0.66, up - 0.03, tw * 0.34, 0.11))).put(3, pale, both.map((k) => box(at + k * tw * 0.66, up + 0.074, tw * 0.44, 0.01)));
  const last = crown(at, tw * 0.84, up + 0.08, 0.018, false);
  p.put(3, p.open('#a8553a'), [lathe(at, last - 0.022, [[tw * 0.74, 0], [tw * 0.1, 0.085], [0, 0.085]])]).put(3, '#d9a63f', [circle(at, last + 0.072, 0.0085, 10), box(at, last + 0.075, 0.0036, 0.042), lathe(at + 0.007, last + 0.1, [[0.011, 0], [0.008, 0.012]])]);
  return last;
}
/** A hall of three great arches, open to the square, with marble people standing in its shade. */
function loggia(p: Pile, x: number, wide: number, high: number, stone: string, way: number) {
  const [n, w] = [3, wide / 2];
  const step = wide / n;
  const spring = high * 0.44;
  const bays = count(n, (k) => x - w + (k + 0.5) * step);
  const r = step * 0.405;
  const open = bays.map((cx) => arch(cx, 0.045, r * 2, spring - 0.045 + r, 18));
  const [pale, dark] = [shift(stone, 0.08), shift(stone, -0.1)];
  p.put(0, '#7c5640', [box(x, 0.03, wide * 0.96, high * 0.74)]).put(0.4, p.night ? '#a86e42' : '#9a6c4c', bays.map((cx) => ({ ring: arch(cx, 0.045, r * 1.72, spring - 0.05 + r * 0.8, 16), holes: [arch(cx, 0.045, r * 1.5, spring - 0.06 + r * 0.72, 16)] })), { thick: 0.003 });
  if (p.night) p.lit(bays.map((cx) => circle(cx, spring + r * 0.36, 0.017, 14)), 1.2, '#ffd27d', { shine: { at: [x, spring], wide: 1, much: 0.5, colour: '#ffb964' } }).put(1.1, IRON, bays.map((cx) => box(cx, spring + r * 0.44, 0.003, r * 0.5)), { thick: 0.0015 });
  // Somebody with a sword, somebody who is thinking, somebody who is carried off.
  const figure = (cx: number, all: readonly Spot[], k: number): Ring => all.map(([u, v]) => [cx + k * u * high * 0.3, 0.115 + v * high * 0.3]);
  p.put(1.6, '#d9ccb4', bays.map((cx) => box(cx, 0.045, step * 0.3, 0.07))).put(2.2, '#efe6d3', [...bays.map((cx) => box(cx, 0.107, step * 0.36, 0.01)), ...bays.map((cx) => box(cx, 0.045, step * 0.36, 0.01))]);
  p.put(1.6, '#f4ecdc', [
    figure(bays[0], [[-0.12, 0], [-0.04, 0], [0, 0.3], [0.05, 0], [0.13, 0], [0.12, 0.3], [0.13, 0.5], [0.12, 0.7], [0.2, 0.8], [0.34, 1.0], [0.4, 1.26], [0.44, 1.26], [0.4, 1.02], [0.38, 0.96], [0.2, 0.7], [0.1, 0.9], [0.09, 0.94], [0.1, 1.06], [0.02, 1.12], [-0.06, 1.06], [-0.05, 0.94], [-0.14, 0.86], [-0.24, 0.62], [-0.38, 0.6], [-0.38, 0.52], [-0.16, 0.5], [-0.14, 0.3]], way),
    figure(bays[1], [[-0.2, 0], [0.24, 0], [0.24, 0.12], [0.14, 0.2], [0.16, 0.42], [0.3, 0.46], [0.3, 0.56], [0.14, 0.6], [0.16, 0.76], [0.08, 0.84], [0.1, 1.0], [0.02, 1.06], [-0.06, 1.02], [-0.07, 0.9], [-0.18, 0.82], [-0.2, 0.5], [-0.26, 0.3]], -way),
    figure(bays[2], [[-0.14, 0], [-0.05, 0], [-0.01, 0.26], [0.04, 0], [0.13, 0], [0.11, 0.34], [0.14, 0.6], [0.24, 0.66], [0.34, 0.86], [0.3, 1.1], [0.4, 1.24], [0.34, 1.27], [0.22, 1.14], [0.14, 1.18], [0.06, 1.12], [0.1, 1.0], [0.06, 0.92], [0.02, 1.0], [-0.06, 0.98], [-0.08, 0.88], [-0.16, 0.8], [-0.2, 0.56], [-0.14, 0.34]], -way),
  ]).put(2, '#cfc2a8', [figure(bays[0], [[-0.13, 0.42], [0.13, 0.46], [0.12, 0.56], [-0.15, 0.52]], way), figure(bays[1], [[-0.2, 0.26], [0.13, 0.36], [0.14, 0.44], [-0.21, 0.36]], -way), figure(bays[2], [[-0.12, 0.36], [0.1, 0.52], [0.12, 0.6], [-0.16, 0.46]], -way)], { thick: 0.003 });
  p.put(3, stone, [{ ring: box(x, 0, wide, high), holes: open }]).put(4, pale, bays.map((cx) => hoop(cx, spring, r, r * 0.13)));
  // Bundles of columns with leaves on top.
  const piers = count(n + 1, (k) => x - w + k * step);
  const near = (cx: number) => Math.max(x - w + 0.024, Math.min(x + w - 0.024, cx));
  p.put(4, pale, piers.map((cx) => lathe(near(cx), 0.045, [[0.03, 0], [0.03, 0.014], [0.021, 0.024], [0.021, spring - 0.09], [0.026, spring - 0.082], [0.033, spring - 0.046]]))).put(4.6, dark, piers.flatMap((cx) => [-0.007, 0.007].map((q) => box(near(cx) + q, 0.075, 0.0032, spring - 0.12))), { thick: 0.0015 }).put(4.6, shift(stone, 0.14), piers.flatMap((cx) => [-0.018, 0, 0.018].map((q) => leaf(near(cx) + q, spring - 0.046, 0.022, Math.PI / 2 - q * 22))), { thick: 0.003 });
  // Shields between the arches, a frieze, and a railing of stone.
  p.put(4, '#3d6f8e', piers.slice(1, -1).map((cx) => circle(cx, spring + r * 0.86, 0.021, 18))).put(4.6, '#e8c35c', piers.slice(1, -1).map((cx) => star(cx, spring + r * 0.86, 0.015, 5, 0.5)), { thick: 0.003 });
  p.put(4, pale, [box(x, high * 0.835, wide + 0.012, 0.013), box(x, high - 0.012, wide + 0.034, 0.02)]).put(4, dark, count(17, (k) => arch(x + (k - 8) * wide * 0.057, high * 0.868, wide * 0.032, high * 0.07, 6)), { thick: 0.003 }).put(2, stone, [box(x, high, wide * 0.98, 0.02)]).put(2, pale, [box(x, high + 0.05, wide * 0.99, 0.011), ...count(26, (k) => lathe(x + (k - 12.5) * wide * 0.0377, high + 0.018, [[0.0045, 0], [0.0065, 0.012], [0.0035, 0.024], [0.0045, 0.034]]))]);
  p.put(5, shift(stone, 0.04), count(3, (k) => box(x, k * 0.015, wide + 0.07 - k * 0.022, 0.0162))).put(5.6, dark, count(3, (k) => box(x, k * 0.015 + 0.0128, wide + 0.066 - k * 0.022, 0.003)), { thick: 0.0015 });
}
const italianSquare: Place = {
  when: 'a square in Florence, Siena or another old Italian town: a loggia with statues, a town hall with a tall tower and battlements, a fountain, a rider of bronze, houses with green shutters, warm stone; the Renaissance as well as travellers now (A Room with a View, Dante, the Medici, Romeo and Juliet)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const stone = pick(d, ['#d0a468', '#c99a66', '#d6b07a']);
    // Hills with cypresses; the red dome, and beside it the tower of white, green and pink marble.
    const hills = new Pile(making, 0.62);
    const rise = (x: number) => 0.3 + 0.07 * Math.sin(x * 2.6 + way) + 0.03 * Math.sin(x * 6);
    hills.put(1, '#8f9a62', [land(HALF, rise)]).put(2, '#5f7650', [-0.78, -0.72, -0.3, -0.24, 0.3, 0.37, 0.72, 0.8].map((x) => cypress(d, x, rise(x) - 0.02, between(d, 0.1, 0.17)))).put(2, '#e0bd8c', [box(-way * 0.72, rise(-way * 0.72) - 0.01, 0.09, 0.05), box(way * 0.6, rise(way * 0.6) - 0.01, 0.07, 0.045)]).put(3, '#b4593b', [[[-way * 0.72 - 0.055, rise(-way * 0.72) + 0.038], [-way * 0.72 + 0.055, rise(-way * 0.72) + 0.038], [-way * 0.72, rise(-way * 0.72) + 0.068]]]);
    const far = new Pile(making, 0.4);
    const [dx, dy, r] = [0, 0.4, 0.155];
    const shell = (k: number): Spot[] => line(12, (t) => { const a = (t * Math.PI) / 2; return [r * k * Math.cos(a) ** 0.82, dy + 0.06 + r * 1.22 * Math.sin(a) ** 1.08]; });
    far.put(2, '#ecdcba', [box(dx, 0.2, r * 2.1, 0.27), box(dx, dy + 0.04, r * 2.16, 0.024)]).put(3, '#5f7a68', [...count(7, (n) => circle(dx + (n - 3) * r * 0.29, dy + 0.004, 0.0125, 12)), box(dx, 0.36, r * 2.1, 0.007), ...both.map((k) => box(dx + k * r * 0.99, 0.2, 0.008, 0.24))], { thick: 0.003 });
    far.put(2.6, far.open('#bf5f3e', 0.5), [[...shell(1).map(([a, b]): Spot => [dx + a, b]), ...shell(1).reverse().map(([a, b]): Spot => [dx - a, b])]]).put(3.2, '#f0e2c2', [-0.72, -0.27, 0.27, 0.72].map((k) => rope(shell(k).slice(0, -1).map(([a, b]) => [dx + a, b]), 0.007, 0.004)), { thick: 0.003 });
    far.put(3, '#f0e2c2', [lathe(dx, dy + 0.06 + r * 1.2, [[0.028, 0], [0.028, 0.008], [0.017, 0.012], [0.015, 0.05], [0.021, 0.055], [0, 0.088]])]).put(3.4, '#5b5a66', [-0.007, 0.007].map((q) => box(dx + q, dy + 0.076 + r * 1.2, 0.005, 0.03)), { thick: 0.0015 }).put(3.4, '#d9a63f', [circle(dx, dy + 0.15 + r * 1.2, 0.0078, 9), box(dx, dy + 0.155 + r * 1.2, 0.003, 0.028), box(dx, dy + 0.168 + r * 1.2, 0.014, 0.003)], { thick: 0.003 });
    const bell = dx - way * 0.225;
    far.put(3, '#efe0c0', [box(bell, 0.15, 0.078, 0.6), box(bell, 0.745, 0.094, 0.022)]).put(3.6, '#6f8c78', [0.3, 0.42, 0.55, 0.68].flatMap((y) => [box(bell, y, 0.078, 0.006), box(bell, y + 0.014, 0.078, 0.003)]), { thick: 0.0015 }).put(3.6, '#c98a7a', [0.33, 0.45].flatMap((y) => both.map((k) => box(bell + k * 0.022, y + 0.012, 0.018, 0.05))), { thick: 0.0015 }).put(3.8, '#5b5a66', [...[0.47, 0.6].flatMap((y) => both.map((k) => arch(bell + k * 0.017, y, 0.014, 0.05, 6)))], { thick: 0.0015 });
    // Houses in the colours of bread and apricots.
    const rear = new Pile(making, 0.24);
    const homes = [[-way * 0.8, 0.24, 4], [-way * 0.56, 0.23, 4], [-way * 0.33, 0.2, 3]] as const;
    for (const [x, w, f] of homes) house(rear, TUSCAN, x, w, f, 0.165 * between(d, 0.97, 1.05), { shop: false, top: 'eaves' });
    house(rear, TUSCAN, way * 0.86, 0.15, 4, 0.16, { shop: false, top: 'eaves' });
    rear.smoke(1, 0.8, '#e9dfce');
    const hall = new Pile(making, 0.16);
    palazzo(hall, way * 0.52, 0.52, 0.6, way * 0.42, stone);
    const open = new Pile(making, 0.13);
    loggia(open, -way * 0.555, 0.68, 0.44, shift(stone, 0.08), way);
    // The rider of bronze on his plinth, and the fountain.
    const mid = new Pile(making, 0.08);
    fountain(mid, -way * 0.06, 0.27, '#e9dcc4');
    const [hx, hy, hh] = [way * 0.35, 0.155, 0.135];
    const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [hx - way * u * hh, hy + v * hh]);
    const bronze = '#5d7f70';
    mid.put(3, '#ddccac', [box(hx, 0.02, 0.17, 0.12)]).put(4, '#efe2c8', [box(hx, 0, 0.22, 0.022), box(hx, 0.022, 0.19, 0.012), box(hx, 0.136, 0.195, 0.02)]).put(4, '#c3ad88', [{ ring: box(hx, 0.045, 0.12, 0.075), holes: [box(hx, 0.052, 0.106, 0.061)] }, box(hx, 0.075, 0.07, 0.006), box(hx, 0.088, 0.05, 0.006)], { thick: 0.003 });
    mid.put(2.4, shift(bronze, -0.06), [at([[0.2, 0], [0.3, 0], [0.3, 0.28], [0.34, 0.56], [0.12, 0.56], [0.2, 0.28]]), at([[-0.44, 0.0], [-0.34, 0], [-0.33, 0.28], [-0.24, 0.42], [-0.22, 0.56], [-0.5, 0.56], [-0.45, 0.42], [-0.48, 0.28]])], { part: 'rider' }).put(3, bronze, [at(STEED)], { part: 'rider' }).put(3.6, shift(bronze, -0.08), [at([[-0.62, 0.95], [-0.74, 0.9], [-0.82, 0.66], [-0.8, 0.34], [-0.72, 0.26], [-0.68, 0.5], [-0.66, 0.8]]), at([[0.8, 1.24], [0.68, 1.24], [0.5, 1.12], [0.34, 1.02], [0.36, 0.92], [0.5, 0.96], [0.66, 1.1]])], { part: 'rider' });
    mid.put(3.8, shift(bronze, 0.07), [at([[-0.2, 0.9], [-0.22, 1.24], [-0.13, 1.46], [-0.06, 1.5], [-0.07, 1.56], [-0.1, 1.62], [-0.08, 1.74], [0.0, 1.78], [0.08, 1.74], [0.1, 1.62], [0.06, 1.5], [0.12, 1.46], [0.26, 1.24], [0.46, 1.2], [0.45, 1.13], [0.22, 1.14], [0.14, 1.22], [0.14, 0.96], [0.24, 0.84], [0.22, 0.5], [0.32, 0.42], [0.31, 0.37], [0.13, 0.4], [0.1, 0.78], [-0.02, 0.88]])], { part: 'rider' });
    const edge = new Pile(making, 0);
    // Lemon trees in pots of red clay.
    for (const [x, h] of [[way * 0.83, 0.33], [way * 0.67, 0.24]] as const) {
      edge.put(3, '#bf663c', [lathe(x, 0, [[h * 0.15, 0], [h * 0.215, h * 0.3]])]).put(4, '#d17e50', [box(x, h * 0.29, h * 0.48, h * 0.06), ...count(5, (n) => circle(x + (n - 2) * h * 0.075, h * 0.17 - Math.abs(n - 2) * h * -0.012, h * 0.022, 8))]).put(2, '#7a5a3e', [box(x, h * 0.3, h * 0.05, h * 0.26)]);
      shrub(edge, x, h * 0.74, h * 0.25, '#5b8a4a', 2.4);
      if (mood.weather !== 'snow') edge.put(4.4, '#f0c944', count(7, (n) => { const a = n * 0.92; return lathe(x + Math.cos(a) * h * 0.15, h * 0.68 + Math.sin(a) * h * 0.13, [[h * 0.004, 0], [h * 0.03, h * 0.022], [h * 0.024, h * 0.05], [h * 0.004, h * 0.066]]); }), { thick: 0.004 });
    }
    terrace(edge, -way * 0.78, 0.17, -way, '#4c6d52');
    pigeons(edge, [[-way * 0.5, 0, 1], [way * 0.5, 0, -1], [way * 0.42, 0, 1]], 0.056, '#8b8f98', 4);
    const slab = laid(making, '#e6d2a8');
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, more: [range(making, 0.36, 0.5, '#8a9aa8', 1.2)] }), hills.layer(-0.54), far.layer(-0.48), rear.layer(-0.4, 81, -1), hall.layer(-0.31, 81, -1), open.layer(-0.24, 80, -1), mid.layer(-0.13, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#c9ae84', '#b99f78', 0.36, 'stones', false, [{ colour: slab, shapes: [...count(7, (n) => { const k = (n - 3) / 3; return rope([[k * 0.42, -0.32], [k * 1.0, 0.72]], 0.012, 0.03); }), ...[-0.24, -0.06, 0.16, 0.42].map((z) => box(0, z, 2, 0.013 + (z + 0.3) * 0.016))].map((ring) => ({ ring: ring.map(([x, z]) => [Math.max(-1, Math.min(1, x)), z] as const) })) }, ...pools(mood, [[-way * 0.55, -0.14], [way * 0.45, -0.18]], 0.3)]),
      rows: rows({ back: { z: -0.18, taken: [[-0.28, 0.5]] }, middle: { z: 0.0 }, air: { on: () => 0.98 } }),
      fire: glow(mood, -way * 0.4, 0.4, 0.05, 0.44),
    };
  },
};

/* ---- A town in the tropics ---- */

/** A bungalow on legs: a veranda in the shade, doors of slats, and a roof that comes down low over it all. */
function bungalow(p: Pile, x: number, wide: number, high: number, way: number, wall: string, slats: string, thatch: string, y = 0) {
  const w = wide / 2;
  const [deck, eaves] = [y + high * 0.25, y + high * 0.58];
  const bays = Math.max(3, Math.round(wide / (high * 0.27)));
  const step = (wide * 0.94) / bays;
  const post = (n: number) => x - wide * 0.47 + n * step;
  // Legs, with the dark under the floor between them, and the steps.
  p.put(1, '#4c4038', [box(x, y, wide * 0.9, high * 0.24)]).put(2, '#8a6a4a', count(bays + 1, (n) => box(post(n), y, high * 0.03, high * 0.26)));
  const doors = count(bays, (n) => n).filter((n) => n % 2 === 0).map((n) => post(n) + step / 2);
  const inner = p.far < 0.3;
  p.put(1, shift(wall, -0.08), [{ ring: box(x, deck, wide * 0.92, eaves - deck + 0.02), holes: doors.map((c) => box(c, deck + 0.004, step * 0.56, high * 0.24)) }]).put(0.4, GLASS, doors.map((c) => box(c, deck, step * 0.62, high * 0.25)));
  for (const c of doors) {
    if (p.home(0.75)) p.lit([box(c, deck, step * 0.6, high * 0.25)], 0.7);
    p.put(1.8, slats, both.map((k) => box(c + k * step * 0.36, deck + 0.004, step * 0.26, high * 0.24)));
    if (inner) p.put(2.2, shift(slats, 0.1), both.flatMap((k) => count(7, (n) => box(c + k * step * 0.36, deck + high * (0.02 + n * 0.031), step * 0.2, high * 0.013))), { thick: 0.0015 });
  }
  p.put(3, '#f8f1e0', [...count(bays + 1, (n) => box(post(n), deck, high * 0.026, eaves - deck + 0.02)), box(x, deck - high * 0.03, wide * 0.98, high * 0.035), box(x, deck + high * 0.115, wide * 0.94, high * 0.016), ...count(bays, (n) => { const c = post(n) + step / 2; const r = step * 0.46; return [[c - r, eaves + 0.01], [c - r, eaves - high * 0.05], ...line(7, (t) => [c - r * Math.cos(t * Math.PI) * 0.92, eaves - high * (0.05 - 0.036 * Math.sin(t * Math.PI))] as [number, number]), [c + r, eaves - high * 0.05], [c + r, eaves + 0.01]] as Ring; })]);
  p.put(3, '#f8f1e0', count(Math.round(wide / (high * 0.034)), (n, all = Math.round(wide / (high * 0.034))) => box(x - wide * 0.47 + ((n + 0.5) * wide * 0.94) / all, deck, high * 0.0085, high * 0.12)), { thick: 0.0015 });
  const sx = x + way * step * 0.5 * (bays % 2 ? 0 : 1);
  p.put(4, '#b98f62', count(5, (n) => box(sx, y + (n * high * 0.25) / 5, step * (0.92 - n * 0.03), (high * 0.25) / 5))).put(4.4, '#8a6a4a', count(5, (n) => box(sx, y + ((n + 0.72) * high * 0.25) / 5, step * (0.92 - n * 0.03), high * 0.008)), { thick: 0.0015 }).put(4.4, '#f8f1e0', both.map((k) => beam([sx + k * step * 0.48, y + high * 0.1], [sx + k * step * 0.43, deck + high * 0.13], high * 0.014)));
  // The roof: a broad skirt, a strip of air, and a small roof on top.
  const [out, mid, top] = [w + high * 0.13, y + high * 0.79, y + high];
  const roof = p.open(thatch);
  p.put(5, shift(roof, -0.07), [[[x - out, eaves - high * 0.03], [x + out, eaves - high * 0.03], [x + w * 0.62, mid], [x - w * 0.62, mid]]]).put(6, roof, tiles(x, eaves - high * 0.035, out * 2, w * 1.24, mid - eaves + high * 0.03, high * 0.062)).put(4.6, '#6d5a48', [box(x, mid - 0.004, w * 1.0, high * 0.05)]).put(4.8, '#f8f1e0', count(7, (n) => box(x + (n - 3) * w * 0.15, mid - 0.004, high * 0.01, high * 0.05)), { thick: 0.0015 });
  p.put(6.5, shift(roof, -0.05), [[[x - w * 0.74, mid + high * 0.03], [x + w * 0.74, mid + high * 0.03], [x + w * 0.36, top], [x - w * 0.36, top]]]).put(7, roof, tiles(x, mid + high * 0.026, w * 1.5, w * 0.72, top - mid - high * 0.022, high * 0.062)).put(7.5, shift(roof, 0.09), [box(x, top - high * 0.012, w * 0.78, high * 0.024), ...both.map((k) => [[x + k * w * 0.38, top], [x + k * w * 0.46, top + high * 0.055], [x + k * w * 0.32, top + high * 0.012]] as Ring)]);
}
/** A stupa like a bell, gold from its foot to its umbrella. */
function stupa(p: Pile, x: number, y: number, high: number, gold: string) {
  const h = high;
  p.put(2, '#f3e8d2', [lathe(x, y, [[h * 0.5, 0], [h * 0.5, h * 0.05], [h * 0.42, h * 0.05], [h * 0.42, h * 0.1]])]);
  p.put(3, gold, [lathe(x, y + h * 0.08, [[h * 0.37, 0], [h * 0.36, h * 0.04], [h * 0.3, h * 0.05], [h * 0.3, h * 0.09], [h * 0.25, h * 0.1], [h * 0.235, h * 0.15], [h * 0.2, h * 0.24], [h * 0.15, h * 0.34], [h * 0.115, h * 0.38], [h * 0.12, h * 0.4], [h * 0.09, h * 0.42], [h * 0.098, h * 0.44], [h * 0.072, h * 0.46], [h * 0.078, h * 0.48], [h * 0.056, h * 0.5], [h * 0.066, h * 0.56], [h * 0.03, h * 0.66], [h * 0.016, h * 0.78], [0, h * 0.9]])]);
  p.put(4, shift(gold, 0.1), [[0.09, 0.62], [0.2, 0.46], [0.235, 0.42], [0.42, 0.21], [0.475, 0.17]].map(([v, w]) => box(x, y + h * (v + 0.08), h * w, h * 0.014)).concat([rope([[x - h * 0.14, y + h * 0.24], [x - h * 0.125, y + h * 0.33], [x - h * 0.085, y + h * 0.43]], h * 0.03, h * 0.012)]), { thick: 0.003 }).put(4, shift(gold, -0.12), count(9, (n) => arch(x + (n - 4) * h * 0.062, y + h * 0.085, h * 0.03, h * 0.035, 5)), { thick: 0.0015 });
  // Small ones stand round its foot.
  p.put(4, gold, [-0.46, -0.33, 0.33, 0.46].map((k) => lathe(x + k * h, y + h * 0.04, [[h * 0.055, 0], [h * 0.05, h * 0.03], [h * 0.03, h * 0.07], [h * 0.012, h * 0.11], [0, h * 0.18]])));
}
/** A banana plant: broad leaves, torn by the wind. */
const banana = (d: Dice, x: number, y: number, high: number): [Ring[], Ring[]] => {
  const one = (a: number, long: number): Ring => { const at = (t: number, k: number): Spot => { const w = long * 0.15 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.6 * (Math.round(t * 12) % 3 ? 1 : 0.72); const [u, v] = [Math.cos(a) * long * t, high * 0.42 + Math.sin(a) * long * t - long * 0.4 * t * t]; return [x + u - Math.sin(a) * w * k, Math.max(0, y + v + Math.cos(a) * w * k)]; }; return [...line(12, (t) => [...at(t, 1)] as [number, number]), ...line(12, (t) => [...at(1 - t, -1)] as [number, number])]; };
  return [[2.85, 2.15, 1.0, 0.25].map((a) => one(a + between(d, -0.08, 0.08), high * 0.64)), [2.5, 1.62, 0.66].map((a) => one(a + between(d, -0.08, 0.08), high * 0.62))];
};
const tropicalTown: Place = {
  when: 'a small town in the tropics: Burma, Malaya, Ceylon, Java, the Congo: white bungalows on legs with verandas, palms and bananas, a golden stupa far off, a fence of bamboo, red earth, heat; the club, a planter, a missionary, a district officer (Burmese Days, Conrad, Somerset Maugham)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [slats, thatch] = [pick(d, ['#4f7f72', '#3f6f7a', '#6f8a4f']), pick(d, ['#b08a58', '#a87a50', '#b59a66'])];
    const far = new Pile(making, 0.52);
    const rise = (x: number) => 0.24 + 0.08 * Math.sin(x * 2.4 + way * 0.8) + 0.02 * Math.sin(x * 9);
    far.put(1, '#5f8a62', [line(90, (t) => { const x = HALF * (2 * t - 1); return [x, rise(x) + 0.02 * Math.abs(Math.sin(x * 34)) + 0.01 * Math.sin(x * 61)] as [number, number]; }).concat([[HALF, 0], [-HALF, 0]])]).put(2, '#4f7d5a', [line(90, (t) => { const x = HALF * (2 * t - 1); return [x, rise(x) - 0.09 + 0.022 * Math.abs(Math.sin(x * 27 + 2)) + 0.012 * Math.sin(x * 47)] as [number, number]; }).concat([[HALF, 0], [-HALF, 0]])]);
    const gold = new Pile(making, 0.3);
    stupa(gold, way * 0.06, 0.21, 0.66, '#e3aa32');
    gold.put(1, '#5f8a4c', count(9, (n) => bush(d, way * 0.06 + (n - 4) * 0.085, 0.2, between(d, 0.045, 0.07), 8)));
    const palms = [[-0.86, 0.74, 0.04], [-0.42, 0.62, -0.05], [0.36, 0.56, 0.06], [0.84, 0.7, -0.05]].flatMap(([x, h, lean], n) => coco(d, mood, x, h * between(d, 0.94, 1.05), lean * between(d, 0.6, 1.4), 0.26, n, n * 0.0006, '#4f8a58', 0.05));
    const rear = new Pile(making, 0.24);
    rear.put(2, '#6f8f4c', [land(HALF, (x) => 0.075 + 0.012 * Math.sin(x * 7 + way))]);
    bungalow(rear, -way * 0.12, 0.3, 0.3, way, '#f0e6d0', slats, thatch, 0.06);
    const main = new Pile(making, 0.1);
    bungalow(main, -way * 0.6, 0.52, 0.54, way, '#f3ead6', slats, thatch);
    bungalow(main, way * 0.66, 0.42, 0.44, -way, '#efe2c6', slats, thatch);
    // Jars for the rain, a lamp by the steps.
    main.put(5, '#a8583a', [-0.31, -0.25].map((k) => lathe(way * k, 0, [[0.016, 0], [0.032, 0.03], [0.03, 0.055], [0.018, 0.068], [0.022, 0.076]])));
    const yard = new Pile(making, 0.05);
    for (const [x, h] of [[way * 0.4, 0.4], [-way * 0.27, 0.34]] as const) {
      const [one, two] = banana(d, x, 0, h);
      const move = { how: 'rock', far: 0.02, takes: 5, about: [x, 0] as [number, number], after: x * 4 } as const;
      yard.put(2, '#8a7a4a', [lathe(x, 0, [[h * 0.07, 0], [h * 0.042, h * 0.45]])]).put(3, yard.open('#5a9150'), one, { part: `banana${x.toFixed(1)}`, move }).put(4, yard.open('#7fb05c'), two, { part: `banana${x.toFixed(1)}`, move }).put(5, '#c9d98a', [2.5, 1.62, 0.66].map((a) => rope(line(6, (t) => [x + Math.cos(a) * h * 0.55 * t, h * 0.42 + Math.sin(a) * h * 0.55 * t - h * 0.22 * t * t] as [number, number]), 0.004, 0.002)), { part: `banana${x.toFixed(1)}`, move, thick: 0.0015 });
    }
    // A fence of split bamboo, tied with cord.
    const [fa, fb] = way > 0 ? [-0.92, -0.66] : [0.66, 0.92];
    const canes = count(11, (n) => mix(fa, fb, (n + 0.5) / 11));
    const edge = new Pile(making, 0);
    edge.put(2, '#c9a659', [beam([fa, 0.052], [fb, 0.056], 0.012), beam([fa, 0.125], [fb, 0.12], 0.012)]).put(3, '#dcc07a', canes.map((x, n) => { const h = 0.17 + (n % 3) * 0.012 + between(d, -0.006, 0.006); return [[x - 0.0085, 0], [x + 0.0085, 0], [x + 0.0085, h - (n % 2 ? 0.012 : 0)], [x - 0.0085, h - (n % 2 ? 0 : 0.012)]] as Ring; })).put(4, '#a8843c', canes.flatMap((x, n) => [0.04, 0.088, 0.142].map((y) => box(x, y + (n % 3) * 0.006, 0.0185, 0.0036))), { thick: 0.0015 }).put(4.4, '#7a5a38', canes.filter((_, n) => n % 2 === 0).flatMap((x) => [0.054, 0.1225].map((y) => rope([[x - 0.009, y - 0.008], [x + 0.009, y + 0.008]], 0.0045))), { thick: 0.0015 });
    // Red flowers that climb through it, a hen with her chicks, a jar.
    shrub(edge, (fa + fb) / 2 - way * 0.06, 0.05, 0.085, '#4f8a4a', 4.6);
    if (mood.weather !== 'snow') edge.put(6, '#d8443a', count(7, (n) => star((fa + fb) / 2 - way * 0.06 + Math.cos(n * 1.9) * 0.055, 0.06 + Math.sin(n * 1.3) * 0.045, 0.0165, 5, 0.6)), { thick: 0.004 }).put(6.4, '#f0c944', count(7, (n) => circle((fa + fb) / 2 - way * 0.06 + Math.cos(n * 1.9) * 0.055, 0.06 + Math.sin(n * 1.3) * 0.045, 0.004, 7)), { thick: 0.003 });
    prop(edge, 'chicken', way * 0.7, 0, 0.13, { way: -way, level: 3 });
    prop(edge, 'chick', way * 0.84, 0, 0.055, { way: -way, level: 3 });
    prop(edge, 'chick', way * 0.57, 0, 0.05, { way: -way, level: 3 });
    edge.put(3, '#b5603c', [lathe(way * 0.9, 0, [[0.02, 0], [0.042, 0.045], [0.038, 0.085], [0.02, 0.105], [0.028, 0.118]])]).put(4, '#d98a5c', [box(way * 0.9, 0.05, 0.08, 0.006), box(way * 0.9, 0.066, 0.079, 0.004)], { thick: 0.003 });
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 3 : 5, more: [range(making, 0.36, 0.52, '#6f8f96', 1.3)] }), far.layer(-0.54), gold.layer(-0.49), { ...rear.layer(-0.41, 81, -1), cards: [...palms.map((c) => ({ ...c, lift: (c.lift ?? 0) * 0.3 - 0.012 })), ...rear.layer(-0.41, 81, -1).cards] }, main.layer(-0.22, 81, -1), yard.layer(-0.12, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#c98a5a', '#b58a58', 0.32, 'sand', false, [{ colour: laid(making, '#8f9a54'), shapes: [...both.map((k) => ({ ring: [[k * 1, -0.5], [k * 0.3, -0.5], ...line(16, (t) => [k * (0.34 + 0.28 * t + 0.025 * Math.sin(t * 13 + k)), -0.4 + t * 1.0] as [number, number]), [k * 1, 0.62]] as Ring }))] }, { colour: laid(making, '#a5a862'), shapes: count(14, (n) => { const k = n % 2 ? 1 : -1; return { ring: circle(k * between(d, 0.6, 0.92), between(d, -0.3, 0.5), between(d, 0.02, 0.05), 12, 0.4) }; }) }, ...pools(mood, [[-way * 0.6, -0.06], [way * 0.66, -0.08]], 0.28)]),
      rows: rows({ back: { z: -0.3, on: () => 0.02, taken: [[-0.3, 0.3]] }, middle: { z: 0.0 } }),
      fire: glow(mood, 0, 0.42, 0.05, 0.42),
    };
  },
};

/* ---- A street of today ---- */

/** A block of today, of brick or of plaster: tall windows in black frames, some of them doors with a rail, and a front of glass below. */
function block(p: Pile, x: number, wide: number, floors: number, floor: number, wall: string, front: string, what: 'coffee' | 'bread' | 'books') {
  const { d, night } = p;
  const w = wide / 2;
  const frame = '#2e3138';
  const base = floor * 1.16;
  const top = base + (floors - 1) * floor;
  const cols = Math.max(2, Math.round(wide / 0.115));
  const step = wide / cols;
  const sky = night ? GLASS : blend(p.mood.top, '#dcebea', 0.5);
  const holes: Ring[] = [];
  const keep: number[][] = [];
  p.put(0, sky, [box(x, base * 0.1, wide - 0.02, top - base * 0.1 - 0.01)]).put(0.4, shift(sky, night ? 0.04 : 0.09), count(floors * 2, (n) => { const y = base + (n / (floors * 2)) * (top - base); return [[x - w + 0.01, y], [x - w + 0.01, y + 0.03], [x + w - 0.01, y + 0.09], [x + w - 0.01, y + 0.05]] as Ring; }), { thick: 0.0015 });
  for (let f = 1; f < floors; f++) for (let c = 0; c < cols; c++) {
    const y = base + (f - 1) * floor;
    const door = (c + f) % 3 === 0;
    const [cx, ww, wy, wh] = [x - w + (c + 0.5) * step, step * 0.62, y + floor * (door ? 0.07 : 0.24), floor * (door ? 0.72 : 0.55)];
    const hole = box(cx, wy, ww, wh);
    holes.push(hole);
    keep.push([cx - ww * 0.6, cx + ww * 0.6, wy - 0.012, wy + wh + 0.014]);
    const burns = p.home(0.6);
    if (burns) p.lit([box(cx, wy - 0.002, ww + 0.004, wh + 0.004)]);
    if (d() < 0.55) p.put(1.4, '#efe6d6', [box(cx, wy + wh * between(d, 0.45, 0.8), ww, wh * 0.6).map(([a, b]) => [a, Math.min(b, wy + wh)] as const)], { thick: 0.0015 });
    else if (d() < 0.6) p.put(1.4, '#5f8a52', [bush(d, cx + ww * 0.22, wy + 0.012, 0.012, 7), ...[1.1, 1.6, 2.1].map((a) => leaf(cx + ww * 0.22, wy + 0.016, 0.026, a))], { thick: 0.0015 });
    p.put(3, frame, [{ ring: box(cx, wy - 0.003, ww + 0.008, wh + 0.006), holes: both.map((k) => box(cx + k * (ww / 4 + 0.0006), wy + 0.002, ww / 2 - 0.0045, wh - 0.004)) }]).put(3, shift(wall, 0.1), [box(cx, wy - 0.012, ww + 0.02, 0.008), box(cx, wy + wh + 0.005, ww + 0.016, 0.012)]);
    if (door) { railing(p, cx - ww * 0.62, cx + ww * 0.62, wy - 0.004, floor * 0.27, 0.012, 6, frame); p.put(5, '#a8aba9', [box(cx, wy - 0.012, ww * 1.36, 0.009)]); }
  }
  // The shop: glass from side to side, a door in it, and lamps that hang over the counter.
  const [sy, sh] = [base * 0.11, base * 0.62];
  const bays = cols * 2;
  const bay = (wide * 0.9) / bays;
  const pane = count(bays, (n) => box(x - wide * 0.45 + (n + 0.5) * bay, n === bays - 2 ? 0.008 : sy, bay * 0.9, n === bays - 2 ? sh + sy - 0.008 : sh));
  holes.push(...pane);
  p.lit([box(x, 0.004, wide * 0.93, sh + sy)], 1, '#ffd592').put(1.3, blend(front, '#f0dcb4', 0.55), [box(x, base * 0.1, wide * 0.92, base * 0.2)]).put(1.6, '#8a5c3c', [box(x, base * 0.3, wide * 0.92, 0.008), box(x, base * 0.52, wide * 0.6, 0.005)], { thick: 0.003 }).put(1.6, IRON, count(cols, (n) => box(x + ((n + 0.5) / cols - 0.5) * wide * 0.8, base * 0.6, 0.0022, base * 0.13)), { thick: 0.0015 }).put(1.8, night ? '#fff0c4' : '#e5b85a', count(cols, (n) => lathe(x + ((n + 0.5) / cols - 0.5) * wide * 0.8, base * 0.55, [[0.016, 0], [0.013, 0.012], [0.003, 0.018]])), night ? { part: 'hang', tone: { top: '#ffe9b0', glow: 1.3 }, thick: 0.003 } : { thick: 0.003 });
  const goods = ['#c4573a', '#3d6f8e', '#dfae3d', '#5f8a52', '#f1e3c4'];
  goods.forEach((c, k) => p.put(1.9, c, count(Math.round(wide / 0.06), (n) => n).filter((n) => n % goods.length === k).map((n) => { const u = x - wide * 0.27 + n * 0.029; return what === 'books' ? box(u, base * 0.53, 0.014, 0.024 + (n % 3) * 0.004) : what === 'bread' ? lathe(u, base * 0.53, [[0.012, 0], [0.012, 0.008], [0, 0.017]]) : lathe(u, base * 0.53, [[0.007, 0], [0.009, 0.018]]); }), { thick: 0.0015 }));
  p.put(3, front, [{ ring: box(x, 0, wide, base * 0.96), holes: pane }]).put(4, shift(front, 0.07), [box(x, base * 0.965, wide + 0.012, 0.012)]).put(4.4, '#d3a13a', [box(x - wide * 0.45 + (bays - 1.86) * bay, base * 0.28, 0.0045, base * 0.16)], { thick: 0.003 });
  // Its sign: a cup, a loaf or a book, and a line of letters nobody has to read.
  const [ax, ay, r] = [x - wide * 0.3, base * 0.85, base * 0.07];
  const cream = '#f6ecd6';
  p.put(4.4, cream, [...(what === 'coffee' ? [lathe(ax, ay - r * 0.7, [[r * 0.5, 0], [r * 0.8, r * 1.2]]), { ring: circle(ax + r * 0.9, ay - r * 0.02, r * 0.42, 12), holes: [circle(ax + r * 0.9, ay - r * 0.02, r * 0.22, 10)] }, box(ax, ay - r * 0.95, r * 2.4, r * 0.2)] : what === 'bread' ? [lathe(ax, ay - r * 0.7, [[r * 1.2, 0], [r * 1.25, r * 0.6], [r * 0.6, r * 1.3], [0, r * 1.35]])] : both.map((k) => [[ax, ay - r * 0.7], [ax + k * r * 1.3, ay - r * 0.5], [ax + k * r * 1.3, ay + r * 0.7], [ax, ay + r * 0.5]] as Ring)), ...count(8, (n) => box(x - wide * 0.17 + n * wide * 0.062, ay - r * 0.55, wide * (n % 3 === 1 ? 0.02 : 0.042), r * 1.05))], { thick: 0.003, ...(night && { tone: { top: '#ffeec4', glow: 0.9 } }) });
  p.put(2, wall, [{ ring: box(x, 0, wide, top), holes }]);
  if (what !== 'coffee') p.put(2.5, shift(wall, -0.06), masonry(d, [x - w, x + w, base * 1.04, top - 0.02], 0.014, 60, keep), { thick: 0.0015 });
  else p.put(2.5, shift(wall, -0.05), count(floors - 1, (f) => box(x, base + f * floor + 0.004, wide, 0.003)), { thick: 0.0015 });
  p.put(4, shift(wall, 0.08), [box(x, top - 0.004, wide + 0.014, 0.018)]);
  // On the roof one grows vegetables now, and there is the box of the lift.
  p.put(1, shift(wall, -0.1), [box(x + w * 0.45, top, wide * 0.24, 0.055)]).put(1.4, frame, [box(x + w * 0.45, top + 0.05, wide * 0.27, 0.008)]).put(1, p.open('#6f9a52'), count(5, (n) => bush(d, x - w * 0.75 + n * wide * 0.1, top + 0.02, between(d, 0.018, 0.03), 7)));
  return top;
}
/** A tower of glass with the sky in it. */
function glassFront(p: Pile, x: number, wide: number, floors: number, floor: number, steel: string) {
  const { d, night } = p;
  const top = floors * floor * 1.02;
  const cols = Math.max(4, Math.round(wide / 0.05));
  const step = wide / cols;
  const sky = night ? '#2f4152' : blend(p.mood.top, '#d9eceb', 0.42);
  const cells = count(cols * floors, (n) => [n % cols, Math.floor(n / cols)] as const);
  const at = (c: number, f: number): Ring => box(x - wide / 2 + (c + 0.5) * step, f * floor + floor * 0.14, step * 0.86, floor * 0.78);
  p.put(0, sky, [box(x, 0, wide - 0.008, top - 0.004)]);
  // A cloud and the houses across the street, as the glass sees them.
  p.put(0.4, shift(sky, night ? 0.05 : 0.11), [bush(d, x - wide * 0.14, top * 0.72, wide * 0.22, 9, 0.5), bush(d, x + wide * 0.16, top * 0.66, wide * 0.17, 8, 0.45), ...count(3, (n) => [[x - wide * 0.49, top * (0.36 + n * 0.21)], [x - wide * 0.49, top * (0.41 + n * 0.21)], [x + wide * 0.49, top * (0.6 + n * 0.21)], [x + wide * 0.49, top * (0.55 + n * 0.21)]].map(([a, b]) => [a, Math.min(top - 0.006, b)] as const))], { thick: 0.0015 }).put(0.7, shift(sky, -0.09), [...count(4, (n) => box(x + (n - 1.5) * wide * 0.23, floor * 0.9, wide * 0.17, floor * (0.7 + ((n * 7) % 4) * 0.34)))], { thick: 0.0015 });
  p.lit(cells.filter(([c, f]) => f > 0 && d() < (night ? 0.4 : 0.1) && c >= 0).map(([c, f]) => at(c, f)), 1, '#ffd592').lit([box(x, 0, wide * 0.96, floor * 0.94)], 1, '#ffe2a8');
  p.put(1.6, '#5f8a52', both.flatMap((k) => [bush(d, x + k * wide * 0.34, floor * 0.34, 0.03, 8), ...[0.7, 1.2, 1.9, 2.4].map((a) => leaf(x + k * wide * 0.34, floor * 0.32, 0.055, a))]), { thick: 0.003 }).put(1.8, '#c4573a', both.map((k) => lathe(x + k * wide * 0.34, 0.012, [[0.014, 0], [0.019, 0.034]])), { thick: 0.003 });
  p.put(2, steel, [{ ring: box(x, 0, wide, top), holes: cells.map(([c, f]) => at(c, f)) }]).put(3, shift(steel, 0.09), [...count(cols + 1, (c) => box(x - wide / 2 + c * step, 0, 0.0045, top)), box(x, top - 0.004, wide + 0.012, 0.014)], { thick: 0.004 });
  p.put(3.6, '#dfe5e2', [box(x, floor * 0.96, wide * 0.44, 0.012), ...both.map((k) => box(x + k * wide * 0.12, 0.006, 0.004, floor * 0.86))]).put(3.6, IRON, both.map((k) => box(x + k * 0.008, floor * 0.3, 0.0035, floor * 0.26)), { thick: 0.0015 });
  return top;
}
/** Where one waits for the bus: a roof and walls of glass, a bench, a poster with a light in it, and the post with its number. */
function busStop(p: Pile, x: number, high: number, way: number, colour: string) {
  const h = high;
  const [a, b] = [x - h * 0.72, x + h * 0.72];
  const poster = x + way * h * 0.58;
  p.put(1, blend(p.mood.haze, '#dff0ee', 0.5), [box(x, h * 0.1, h * 1.36, h * 0.78)], { thick: 0.003, far: 0.12 }).put(1.6, shift(blend(p.mood.haze, '#dff0ee', 0.5), 0.09), [[[x - h * 0.42, h * 0.1], [x - h * 0.24, h * 0.1], [x + h * 0.12, h * 0.88], [x - h * 0.06, h * 0.88]]], { thick: 0.0015 });
  p.put(3, '#3d4249', [box(a, 0, h * 0.045, h * 0.94), box(b, 0, h * 0.045, h * 0.94), box(x - way * h * 0.12, h * 0.08, h * 0.028, h * 0.84), box(x, h * 0.1, h * 1.44, h * 0.022)]).put(4, colour, [box(x, h * 0.92, h * 1.66, h * 0.075)]).put(5, '#f6ecd6', [box(x - h * 0.3, h * 0.94, h * 0.6, h * 0.03)], { thick: 0.003 });
  p.put(3.4, '#a8784c', [box(x - way * h * 0.22, h * 0.27, h * 0.76, h * 0.04), box(x - way * h * 0.22, h * 0.36, h * 0.76, h * 0.03)]).put(3, '#3d4249', both.map((k) => box(x - way * h * 0.22 + k * h * 0.28, 0, h * 0.03, h * 0.28)));
  p.put(3, '#3d4249', [box(poster, h * 0.08, h * 0.36, h * 0.72)]).lit([box(poster, h * 0.11, h * 0.31, h * 0.66)], 4, '#ffe6b4', { part: 'poster', ...(p.night && { shine: { at: [poster, h * 0.44], wide: h * 1.8, much: 0.45, colour: '#ffe0a8' } }) }).put(4.6, '#c4573a', [circle(poster, h * 0.52, h * 0.09, 16)], { thick: 0.003 }).put(4.6, '#3d6f8e', [[[poster - h * 0.145, h * 0.13], [poster + h * 0.145, h * 0.13], [poster + h * 0.145, h * 0.32], [poster + h * 0.02, h * 0.42], [poster - h * 0.145, h * 0.26]]], { thick: 0.003 });
  const post = x - way * h * 1.0;
  p.put(3, '#3d4249', [box(post, 0, h * 0.035, h * 1.12)]).put(4, colour, [circle(post, h * 1.12, h * 0.12, 20)]).put(4.6, '#f6ecd6', [box(post, h * 1.075, h * 0.14, h * 0.07), ...both.map((k) => circle(post + k * h * 0.045, h * 1.07, h * 0.02, 8))], { thick: 0.003 }).put(4, '#f6ecd6', [box(post, h * 0.68, h * 0.15, h * 0.24)]).put(4.6, '#3d4249', count(4, (n) => box(post, h * (0.72 + n * 0.045), h * 0.1, h * 0.014)), { thick: 0.0015 });
}
const streetOfToday: Place = {
  when: 'a street in a city of today: fronts of glass and brick, a café and a bakery with flats above them, a bus stop, bicycles, a zebra crossing, young trees, thin modern lamps; people with telephones, a walk to work, a novel that plays now; for towers and neon take "city", for gas lamps "london"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [paint, bus] = [pick(d, ['#2f6470', '#a8432f', '#3f6b4c']), pick(d, ['#c4473a', '#2f7a72', '#3b6fa0'])];
    const far = new Pile(making, 0.62);
    // Towers in the haze, one of them still being built.
    count(9, (n) => { const x = -0.83 + n * 0.2 + (n > 3 ? 0.04 : 0); const [w, h] = [between(d, 0.11, 0.16), (n % 3 === 1 ? 0.78 : 0.56) * between(d, 0.85, 1.1)]; far.put(2, n % 2 ? '#7fa3ae' : '#b5c0bd', [box(x, 0, w, h)]).put(3, n % 2 ? '#d3e4e4' : '#5f7f8c', count(Math.floor(h / 0.045) - 2, (r) => box(x, 0.06 + r * 0.045, w * 0.86, 0.014)), { thick: 0.0015 }); });
    const cx = -way * 0.13;
    far.put(4, '#d8903a', [box(cx, 0.4, 0.011, 0.62), beam([cx - 0.09, 0.985], [cx + 0.27, 0.985], 0.009), beam([cx, 1.04], [cx + 0.26, 0.99], 0.0035), beam([cx, 1.04], [cx - 0.085, 0.99], 0.0035), box(cx + 0.2, 0.8, 0.0025, 0.185), box(cx - 0.075, 0.945, 0.034, 0.034)], { thick: 0.003 });
    const rear = new Pile(making, 0.3);
    glassFront(rear, -way * 0.3, 0.26, 5, 0.128, '#cfd6d3');
    block(rear, way * 0.24, 0.3, 4, 0.142, '#d9b48c', '#5b6f78', 'books');
    tree(rear, -way * 0.05, 0, 0.27, '#7f9f56', 7);
    const main = new Pile(making, 0.1);
    block(main, way * 0.69, 0.46, 4, 0.18, '#a3573f', paint, 'bread');
    block(main, -way * 0.72, 0.42, 4, 0.182, '#e9dcc4', '#33404a', 'coffee');
    const walk = new Pile(making, 0.06);
    busStop(walk, -way * 0.56, 0.24, way, bus);
    // Young trees in a square of iron, and lamps like a drawn line.
    for (const [x, h] of [[way * 0.4, 0.46], [way * 0.86, 0.5]] as const) { tree(walk, x, 0.01, h, pick(d, ['#7fa554', '#93ab4e', '#6f9a58']), 3); walk.put(3, IRON, [box(x, 0, 0.11, 0.012)]); }
    const lamp = way * 0.2;
    walk.put(5, '#5c646c', [lathe(lamp, 0, [[0.008, 0], [0.0055, 0.04], [0.004, 0.56]]), rope([[lamp, 0.55], [lamp, 0.585], [lamp - way * 0.03, 0.6], [lamp - way * 0.12, 0.606]], 0.007, 0.006), box(lamp - way * 0.115, 0.592, 0.07, 0.01)]).lit([box(lamp - way * 0.115, 0.586, 0.06, 0.007)], 5.6, '#fff0cc', { part: 'led', ...(walk.night && { shine: { at: [lamp - way * 0.115, 0.56], wide: 1.1, much: 0.55, colour: '#ffe6bc' } }) });
    prop(walk, 'bicycle', way * 0.6, 0.004, 0.135, { way: -way, level: 6 });
    const edge = new Pile(making, 0);
    // A box with grasses and lavender, a table of the café, and a bicycle that somebody left.
    edge.put(3, '#5c646c', [box(way * 0.79, 0, 0.26, 0.062)]).put(4, '#79828a', [box(way * 0.79, 0.054, 0.272, 0.012)]).put(1.4, edge.open('#7f9a5c'), count(15, (n) => { const x = way * 0.79 + (n - 7) * 0.0165; return rope([[x, 0.05], [x + (n - 7) * 0.002, 0.1], [x + (n - 7) * 0.0055, between(d, 0.12, 0.175)]], 0.007, 0.0025); }));
    if (mood.weather !== 'snow') edge.put(2, '#8a78b0', count(8, (n) => { const x = way * 0.79 + (n - 3.5) * 0.031; return lathe(x + (n - 3.5) * 0.007, 0.118 + (n % 3) * 0.01, [[0.0045, 0], [0.008, 0.016], [0.003, 0.05], [0, 0.056]]); }), { thick: 0.004 });
    terrace(edge, -way * 0.78, 0.165, -way, '#c4573a');
    pigeons(edge, [[-way * 0.57, 0, 1], [-way * 0.49, 0, -1]], 0.052, '#8b8f98', 4);
    const kerb = laid(making, '#d6cfc2');
    const line2 = laid(making, '#efece2', 0.02);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 }), far.layer(-0.53), rear.layer(-0.42, 81, -1), main.layer(-0.27, 80, -1), walk.layer(-0.13, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#85888c', '#8f9294', 0.3, undefined, false, [
        // Pavements of slabs, a kerb, and the stripes to cross by.
        ...both.map((k) => ({ colour: laid(making, '#c9c0b0'), shapes: [{ ring: [[k * 0.2, -0.36], [k * 0.54, 0.72], [k * 1, 0.72], [k * 1, -0.36]] as Ring }] })),
        { colour: laid(making, '#b5ac9c'), shapes: both.flatMap((k) => [...[0.26, 0.42, 0.58, 0.74].map((u) => rope([[k * (0.2 + u * 0.8), -0.36], [k * (0.54 + u * 0.46), 0.72]], 0.004, 0.007)), ...count(10, (n) => { const t = (n + 0.6) / 10; const z = -0.36 + 1.08 * t ** 1.15; return box(k * (0.2 + 0.34 * ((z + 0.36) / 1.08) + 1) * 0.5, z, 1 - 0.2 - 0.34 * ((z + 0.36) / 1.08), 0.005); })]).map((ring) => ({ ring })) },
        { colour: kerb, shapes: both.map((k) => ({ ring: [[k * 0.2, -0.36], [k * 0.215, -0.36], [k * 0.57, 0.72], [k * 0.535, 0.72]] as Ring })) },
        { colour: line2, shapes: count(7, (n) => { const u = (n - 3) / 3.5; return { ring: [[u * 0.3 - 0.028, 0.0], [u * 0.3 + 0.028, 0.0], [u * 0.36 + 0.034, 0.2], [u * 0.36 - 0.034, 0.2]] as Ring }; }) },
        ...pools(mood, [[lamp, -0.06], [-way * 0.6, -0.04]], 0.3, '#ffe0a8'),
      ]),
      rows: rows({ back: { z: -0.22, taken: [[-1, -0.2], [0.2, 1]] }, middle: { z: 0.0 }, air: { on: () => 0.95 } }),
      fire: glow(mood, 0, 0.42, 0.05, 0.42, '#ffdca0'),
    };
  },
};

/* ---- A lane in the dark ---- */

/** Houses in which nobody has a light. */
class Asleep extends Pile {
  override lit(): this { return this; }
  override home = () => { this.d(); return false; };
  override curtains(x: number, y: number, w: number, h: number): this { return super.curtains(x, y, w, h, false); }
}
const LANE: Style = { walls: ['#6f6a72', '#7d6f68', '#5f6470'], roofs: ['#3f3f4c'], trim: '#8a8480', doors: ['#3a3440', '#4a3a38'], tops: ['gable', 'eaves', 'hip'], pane: 'sash', shutters: 0.6, bricks: 3 };
const darkStreet: Place = {
  when: 'a lane at night with almost no light: black houses, shutters closed, wet stones, one lit window far off; somebody is followed, a curfew, a black-out, a murder, a body that is found, going home alone; it is night here at whatever hour one asks for',
  make: (given) => {
    const { d } = given;
    const mood = given.mood.time === 'night' ? given.mood : moodOf(d, 'night', given.mood.weather);
    const making = { ...given, mood };
    const way = side(d);
    const lane = (far: number, spots: readonly (readonly [number, number, number, number])[]) => {
      const p = new Asleep(making, far);
      for (const [x, w, floors, floor] of spots) house(p, LANE, x, w, floors, floor * between(d, 0.95, 1.05), { shop: false });
      return p;
    };
    const end = lane(0.4, [[-way * 0.17, 0.17, 2, 0.12], [way * 0.17, 0.18, 2, 0.135]]);
    // The house at the end of the lane, and the one window that is lit.
    const last = new Asleep(making, 0.3);
    house(last, { ...LANE, walls: ['#565a68'], pane: 'plain' }, way * 0.01, 0.17, 2, 0.13, { shop: false, top: 'gable', chimney: false, fine: false });
    const [lx, ly] = [way * 0.012, 0.165];
    const bright = new Pile(making, 0);
    bright.put(3, '#4a4448', [{ ring: box(lx, ly - 0.006, 0.05, 0.068), holes: [box(lx, ly, 0.038, 0.056)] }]).lit([box(lx, ly - 0.002, 0.042, 0.06)], 2, '#ffc861', { part: 'window', tone: { top: '#ffcc6a', glow: 1.7 }, shine: { at: [lx, ly + 0.03], wide: 0.75, much: 0.75, colour: '#ffb85a' } }).put(3.4, '#4a4448', [box(lx, ly, 0.0036, 0.056), box(lx, ly + 0.03, 0.038, 0.0036)], { thick: 0.0015 }).put(2.6, '#7a4a30', [lathe(lx + way * 0.006, ly, [[0.0075, 0], [0.0085, 0.018], [0.003, 0.022], [0.0055, 0.03], [0, 0.036]])], { thick: 0.0015 });
    const deep = lane(0.24, [[-0.37, 0.24, 3, 0.125], [0.38, 0.25, 3, 0.13]]);
    const mid = lane(0.13, [[-0.6, 0.27, 3, 0.16], [0.61, 0.26, 3, 0.165]]);
    const near = lane(0.04, [[-0.84, 0.2, 4, 0.19], [0.84, 0.2, 4, 0.185]]);
    // A lamp whose light has gone out hangs from the wall; a drainpipe; a bin; a cat of which one sees the eyes.
    near.put(6, '#26262e', [box(way * 0.715, 0.6, 0.06, 0.008), beam([way * 0.742, 0.56], [way * 0.7, 0.602], 0.005), lathe(way * 0.693, 0.5, [[0.012, 0], [0.02, 0.05], [0.026, 0.054], [0.008, 0.074], [0, 0.1]]), box(-way * 0.755, 0.02, 0.011, 0.7), ...[0.16, 0.36, 0.58].map((y) => box(-way * 0.755, y, 0.02, 0.008))]);
    const edge = new Pile(making, 0);
    const bx = -way * 0.78;
    edge.put(3, '#3c414c', [lathe(bx, 0, [[0.058, 0], [0.066, 0.14]])]).put(4, '#4d5360', [...count(5, (n) => box(bx + (n - 2) * 0.023, 0.01, 0.006, 0.12)), lathe(bx, 0.136, [[0.073, 0], [0.073, 0.012], [0.06, 0.03], [0.01, 0.036], [0.01, 0.046]])]).put(3, '#4a3d38', [box(bx - way * 0.105, 0, 0.1, 0.075)]).put(4, '#5c4c44', [box(bx - way * 0.105, 0.03, 0.1, 0.012), box(bx - way * 0.105, 0.056, 0.1, 0.012), ...both.map((k) => box(bx - way * 0.105 + k * 0.042, 0, 0.012, 0.075))]);
    const [kx, kh] = [way * 0.76, 0.16];
    cat(edge, kx, 0, kh, -way, '#1f1d26', 5);
    edge.put(6, '#ffd95a', [-0.02, 0.13].map((u) => circle(kx - way * u * kh, kh * 0.75, kh * 0.036, 8)), { part: 'eyes', thick: 0.003, tone: { top: '#ffdf6a', glow: 1.5 } });
    const wet = thin('#ffc061', 0.16);
    return {
      layers: [heaven(making, { clouds: 4 }), last.layer(-0.52), bright.layer(-0.505), end.layer(-0.47, 81, -1), deep.layer(-0.37, 81, -1), mid.layer(-0.24, 80, -1), near.layer(-0.1, 80, -1), edge.layer(0.52)],
      // Its light runs down the wet stones and is gone before it gets here.
      ground: ground(mood, '#5d606c', '#4c5060', 0.2, 'stones', false, [
        { colour: thin('#14151f', 0.3), shapes: both.map((k) => ({ ring: [[k * 0.12, -0.52], [k * 0.46, 0.72], [k * 1, 0.72], [k * 1, -0.52]] as Ring })) },
        { colour: thin('#b8c4e6', 0.13), shapes: count(16, (n) => ({ ring: circle(between(d, -0.4, 0.4), -0.3 + n * 0.06, between(d, 0.03, 0.09), 14, 0.14) })) },
        ...[[0.05, 0.1, 0.34], [0.03, 0.06, 0.2], [0.018, 0.03, 0.06]].map(([a, b, to]) => ({ colour: wet, shapes: [{ ring: [[lx - a, -0.5], [lx + a, -0.5], [lx + b, to - 0.02], [lx, to], [lx - b, to - 0.02]] as Ring }, ...count(4, (n) => ({ ring: circle(lx + between(d, -0.03, 0.03), to * (0.2 + n * 0.3) - 0.04, b * between(d, 0.7, 1.3), 14, 0.16) }))] })),
      ]),
      rows: rows({ back: { z: -0.2 }, middle: { z: 0.0 }, air: { on: () => 0.95 } }),
      light: { ...mood.light, dark: 0.92, much: mood.light.much * 0.5, soft: mood.light.soft * 0.82, behind: '#0b0d18' },
    };
  },
};

/* ---- A village that was burned down ---- */

const burnedVillage: Place = {
  when: 'a village, a farm or a town after the fire: black beams, chimneys that still stand, smoke, embers, burned trees; a raid, a war, the plague, a farm of which the army has burned the house (the Boer War, the Vikings, a dragon was here); people who come home too late',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [coal, brown, ash] = ['#332c2e', '#55423a', '#8f8780'];
    const red = (p: Pile, shapes: Ring[], level: number, at: Spot, wide = 0.45) => p.put(level, '#e8622a', shapes, { part: 'embers', tone: { top: '#ff6f2e', glow: 0.35 + 0.9 * mood.dark }, thick: 0.004, ...(mood.dark > 0.15 && { shine: { at: [...at] as [number, number], wide, much: 0.5, colour: '#ff6a2c' } }) });
    /** What is left of a house: posts, half of the rafters, and beams that came down. */
    const frame = (p: Pile, x: number, wide: number, high: number, k: number) => {
      const w = wide / 2;
      const at = (u: number, v: number): Spot => [x + k * u * w, v * high];
      p.put(2, brown, [beam(at(-0.62, 0), at(-0.56, 0.5), 0.017), beam(at(0.3, 0), at(0.34, 0.56), 0.017), rope([at(-0.56, 0.47), at(0.3, 0.52)], 0.015)]);
      p.put(3, coal, [
        [at(-1, 0), at(-0.9, 0), at(-0.89, 0.62), at(-0.93, 0.66), at(-0.97, 0.61)], [at(-0.16, 0), at(-0.06, 0), at(-0.05, 0.98), at(-0.1, 1.04), at(-0.13, 0.95), at(-0.16, 1)], [at(0.86, 0), at(0.97, 0), at(0.95, 0.36), at(0.92, 0.43), at(0.89, 0.37), at(0.87, 0.41)],
        rope([at(-1.03, 0.58), at(-0.6, 0.605), at(0.1, 0.6)], 0.021, 0.013), rope([at(-0.96, 0.6), at(-0.52, 0.83), at(-0.08, 1.02)], 0.021, 0.018), rope([at(-0.08, 1.0), at(0.22, 0.84), at(0.4, 0.71)], 0.02, 0.008), rope([at(-0.6, 0.6), at(-0.58, 0.79)], 0.014), rope([at(0.12, 0.6), at(0.95, 0.02)], 0.02, 0.016), rope([at(-0.9, 0.02), at(-0.4, 0.2), at(-0.1, 0.26)], 0.016, 0.011),
        [at(0.4, 0), at(1.04, 0), at(0.9, 0.07), at(0.72, 0.13), at(0.58, 0.1)],
      ]).put(3.6, '#5a5154', [rope([at(-0.99, 0.12), at(-0.965, 0.44)], 0.005, 0.003), rope([at(-0.13, 0.2), at(-0.12, 0.7)], 0.005, 0.003), rope([at(-0.86, 0.66), at(-0.3, 0.93)], 0.005, 0.003), rope([at(0.28, 0.5), at(0.78, 0.15)], 0.005, 0.003)], { thick: 0.0015 });
      red(p, [rope([at(0.4, 0.735), at(0.36, 0.71), at(0.41, 0.68)], 0.012), rope([at(0.12, 0.612), at(0.08, 0.6), at(0.12, 0.588)], 0.011), [at(0.5, 0.0), at(0.94, 0.0), at(0.84, 0.045), at(0.7, 0.065), at(0.6, 0.05)]], 4, at(0.7, 0.05));
    };
    /** A hearth with its chimney: the only thing a fire leaves standing. */
    const chimney = (p: Pile, x: number, wide: number, high: number, brick: string) => {
      const h = high;
      p.put(3, brick, [[[x - wide / 2, 0], [x + wide / 2, 0], [x + wide / 2, h * 0.36], [x + wide * 0.27, h * 0.48], [x + wide * 0.25, h * 0.96], [x + wide * 0.12, h], [x + wide * 0.03, h * 0.95], [x - wide * 0.1, h * 0.985], [x - wide * 0.24, h * 0.93], [x - wide * 0.27, h * 0.48], [x - wide / 2, h * 0.36]]]);
      p.put(3.5, shift(brick, -0.09), masonry(d, [x - wide * 0.24, x + wide * 0.24, h * 0.42, h * 0.9], 0.016, 22, []), { thick: 0.0015 }).put(3.5, shift(brick, 0.07), masonry(d, [x - wide * 0.47, x + wide * 0.47, h * 0.02, h * 0.34], 0.016, 24, [[x - wide * 0.29, x + wide * 0.29, 0, h * 0.26]]), { thick: 0.0015 }).put(4, coal, [arch(x, 0, wide * 0.5, h * 0.22, 12), [[x - wide * 0.13, h * 0.26], [x + wide * 0.14, h * 0.26], [x + wide * 0.08, h * 0.44], [x + wide * 0.02, h * 0.36], [x - wide * 0.05, h * 0.47]]], { thick: 0.003 }).put(4.4, shift(brick, 0.1), [box(x, h * 0.245, wide * 0.74, 0.012)]);
      p.put(4.6, '#8a8178', [lathe(x, h * 0.025, [[0.012, 0], [0.022, 0.012], [0.02, 0.028]])], { thick: 0.003 });
      p.chimneys.push([x, h * 0.96]);
    };
    const far = new Pile(making, 0.56);
    const rise = (x: number) => 0.2 + 0.05 * Math.sin(x * 2.7 + way);
    far.put(2, '#8a8068', [land(HALF, rise)]).put(3, '#5b5054', [-0.74, -0.5, 0.2, 0.46, 0.8].flatMap((x, n) => { const [y, h] = [rise(x) - 0.01, between(d, 0.09, 0.14)]; return n % 2 ? [box(x, y, 0.024, h * 1.2), box(x, y, 0.055, 0.045)] : [beam([x - 0.04, y], [x - 0.036, y + h * 0.7], 0.008), beam([x + 0.04, y], [x + 0.036, y + h * 0.5], 0.008), beam([x - 0.05, y + h * 0.66], [x + 0.006, y + h * 1.15], 0.008), beam([x + 0.006, y + h * 1.15], [x + 0.03, y + h * 0.85], 0.007)]; }));
    red(far, [-0.5, 0.46, 0.2].map((x) => bush(d, x + 0.02, rise(x) + 0.004, 0.022, 7, 0.5)), 4, [0.2, 0.22], 0.8);
    for (const x of [-0.74, 0.2, 0.8]) far.chimneys.push([x, rise(x) + 0.12]);
    far.smoke(3, 1.3, '#6f6768');
    const mid = new Pile(making, 0.24);
    chimney(mid, -way * 0.33, 0.14, 0.52, '#9a6a56');
    frame(mid, way * 0.36, 0.42, 0.44, -way);
    red(mid, [arch(-way * 0.33, 0.004, 0.056, 0.05, 8)], 4.2, [-way * 0.33, 0.04]);
    mid.chimneys.push([way * 0.3, 0.3]);
    mid.smoke(2, 1.7, '#77706f');
    const main = new Pile(making, 0.1);
    frame(main, -way * 0.7, 0.46, 0.62, way);
    // A wall of stone with the window still in it, and sky behind the window.
    const [sx, sw] = [way * 0.74, 0.34];
    const hole = box(sx - way * 0.02, 0.17, 0.1, 0.12);
    main.put(3, '#8f857a', [{ ring: [[sx - sw / 2, 0], [sx + sw / 2, 0], [sx + sw / 2, 0.4], [sx + sw * 0.32, 0.43], [sx + sw * 0.24, 0.38], [sx + sw * 0.08, 0.41], [sx - sw * 0.06, 0.36], [sx - sw * 0.2, 0.38], [sx - sw * 0.3, 0.28], [sx - sw * 0.42, 0.3], [sx - sw / 2, 0.2]].map(([a, b]) => [way > 0 ? a : 2 * sx - a, b] as const), holes: [hole] }]).put(3.5, '#a39a8c', masonry(d, [sx - sw / 2, sx + sw / 2, 0.02, 0.2], 0.03, 20, [[sx - 0.08, sx + 0.06, 0.15, 0.31]]), { thick: 0.003 }).put(4, coal, [[[sx - way * 0.02 - 0.062, 0.285], [sx - way * 0.02 + 0.062, 0.285], [sx - way * 0.02 + 0.056, 0.305], [sx - way * 0.02 - 0.054, 0.309]], ...[-0.036, 0.004, 0.034].map((q) => [[sx - way * 0.02 + q - 0.012, 0.31], [sx - way * 0.02 + q + 0.012, 0.31], [sx - way * 0.02 + q + 0.004, 0.35 + q * 0.4]] as Ring)]).put(4, '#a89d8e', [box(sx - way * 0.02, 0.158, 0.124, 0.014)]);
    main.put(4, brown, [beam([sx - way * 0.17, 0.005], [sx + way * 0.1, 0.13], 0.02), beam([sx + way * 0.16, 0.01], [sx - way * 0.06, 0.06], 0.017)]).put(5, coal, [bush(d, sx, 0.0, 0.075, 9, 0.5), bush(d, sx + way * 0.1, 0.0, 0.05, 8, 0.5)]);
    red(main, [bush(d, sx + 0.01, 0.0, 0.04, 8, 0.5), rope([[sx + way * 0.1, 0.134], [sx + way * 0.108, 0.128], [sx + way * 0.1, 0.12]], 0.01)], 6, [sx, 0.04]);
    // Here and there it still burns.
    const lick = (x: number, h: number, k: number) => { for (const [q, c] of [[1, '#ff6f2a'], [0.58, '#ffc24e']] as const) main.put(q === 1 ? 6.4 : 7, c, [lathe(x, 0.012, [[h * 0.2 * q, 0], [h * 0.34 * q, h * 0.24 * q], [h * 0.2 * q, h * 0.52 * q], [h * 0.07 * q, h * 0.78 * q], [0, h * q]])], { part: `lick${k}${q}`, tone: { top: c, glow: 0.7 + 0.7 * mood.dark }, thick: 0.004, move: { how: 'rock', far: 0.08 * (2 - q), takes: 0.9 + k * 0.23 + q * 0.2, about: [x, 0.01] } }); };
    [[-way * 0.545, 0.1], [-way * 0.5, 0.065], [way * 0.66, 0.075]].forEach(([x, h], k) => lick(x, h, k));
    const tree1 = bare(making, { x: way * 0.5, high: 0.62, colour: coal, bark: '#3a3032', far: 0.14, n: 1, lift: 0.002 });
    const edge = new Pile(making, 0);
    // A wheel, a pot, a child's horse on wheels, and ash.
    const [wx, wy, r] = [-way * 0.77, 0.085, 0.092];
    edge.put(3, '#4a3a34', [{ ring: circle(wx, wy, r, 30), holes: [circle(wx, wy, r * 0.8, 28)] }, ...[0.3, 1.2, 1.95, 2.8, 4.1, 5.3].map((a) => beam([wx, wy], [wx + Math.cos(a) * r * 0.86, wy + Math.sin(a) * r * 0.86], 0.0085)), circle(wx, wy, r * 0.2, 12)]).put(4, brown, [beam([wx - way * 0.16, 0.004], [wx + way * 0.13, 0.036], 0.018)]).put(5, ash, [bush(d, wx + way * 0.05, 0.0, 0.05, 9, 0.36), bush(d, wx - way * 0.07, 0.0, 0.042, 8, 0.34)]);
    edge.put(3, '#5b5358', [lathe(way * 0.82, 0, [[0.022, 0], [0.046, 0.02], [0.05, 0.05], [0.036, 0.07], [0.042, 0.08]])]).put(2.4, '#5b5358', [{ ring: circle(way * 0.82, 0.078, 0.036, 18, 1.1), holes: [circle(way * 0.82, 0.078, 0.0305, 18, 1.1)] }]).put(4, '#77706f', [box(way * 0.82, 0.066, 0.076, 0.005)], { thick: 0.003 });
    edge.put(2, '#c4573a', [[[-0.62, 0.26], [-0.62, 0.0], [-0.5, 0.0], [-0.46, 0.24], [0.2, 0.24], [0.24, 0.0], [0.36, 0.0], [0.36, 0.3], [0.44, 0.5], [0.56, 0.72], [0.74, 0.6], [0.84, 0.66], [0.8, 0.8], [0.56, 0.98], [0.5, 1.06], [0.44, 0.96], [0.26, 0.74], [0.1, 0.54], [-0.4, 0.52], [-0.56, 0.46]].map(([u, v]) => [way * 0.66 - way * u * 0.105, 0.018 + v * 0.105] as const)]).put(3, '#4a3a34', [box(way * 0.665, 0.012, 0.13, 0.01), ...both.map((k) => circle(way * 0.665 + k * 0.05, 0.012, 0.012, 12))]).put(3, '#f1e3c4', [rope([[way * 0.66 - way * 0.05, 0.12], [way * 0.66 - way * 0.034, 0.098], [way * 0.66 - way * 0.014, 0.078]], 0.011, 0.006)], { thick: 0.003 });
    return {
      layers: [heaven(making, { clouds: 4, more: [{ shapes: [{ ring: [...line(20, (t) => [-HALF * 0.97 + t * HALF * 1.94, 0.44 + 0.07 * Math.sin(t * 9 + way) + 0.03 * Math.sin(t * 23)] as [number, number]), [HALF * 0.97, 0], [-HALF * 0.97, 0]] as Ring }], tone: mood.tone('#8a7a78', 0.6, { high: 0.5 }), lift: 0.042 }] }), far.layer(-0.53), mid.layer(-0.4, 81, -1), (({ cards, ...l }) => ({ ...l, cards: [...cards, ...tree1.map((c) => ({ ...c, lift: (c.lift ?? 0) - 0.012 }))] }))(main.layer(-0.2, 80, -1)), edge.layer(0.52)],
      ground: ground(mood, '#8d857c', '#7d746c', 0.3, 'sand', false, [
        { colour: laid(making, '#5a504e'), shapes: [[-way * 0.68, -0.12, 0.26], [way * 0.7, -0.12, 0.22], [way * 0.3, -0.34, 0.22], [-way * 0.3, -0.36, 0.12], [-way * 0.8, 0.4, 0.16]].map(([x, z, r1]) => ({ ring: line(26, (t) => { const a = t * Math.PI * 2; const q = r1 * (1 + 0.12 * Math.sin(a * 3 + x * 9) + 0.08 * Math.sin(a * 5)); return [Math.max(-1, Math.min(1, x + q * Math.cos(a))), z + q * 0.42 * Math.sin(a)] as [number, number]; }) })) },
        { colour: laid(making, '#3f3636'), shapes: [[-0.66, 0.02, 0.17, 0.3], [-0.5, -0.12, 0.13, -0.5], [0.62, 0.04, 0.16, -0.25], [0.36, -0.24, 0.14, 0.4], [0.84, 0.18, 0.1, 0.8], [-0.82, 0.24, 0.11, -0.7]].map(([x, z, long, turn]) => ({ ring: rope([[way * x - Math.cos(turn) * long * 0.5, z - Math.sin(turn) * long * 0.4], [way * x + Math.cos(turn) * long * 0.5, z + Math.sin(turn) * long * 0.4]], 0.019, 0.011) })) },
        { colour: laid(making, '#b0a79c'), shapes: count(16, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.2, 0.6), between(d, 0.02, 0.06), 12, 0.36) })) },
        { colour: thin('#ff7a34', 0.25 + 0.55 * mood.dark), shapes: count(20, () => ({ ring: circle((d() < 0.5 ? -1 : 1) * between(d, 0.5, 0.88), between(d, -0.2, 0.04), between(d, 0.004, 0.009), 7, 0.7) })) },
      ]),
      rows: rows({ back: { z: -0.3 }, middle: { z: 0.0 } }),
      falls: mood.falls ?? 'embers',
      fire: { at: [way * 0.3, 0.24, -0.1], colour: '#ff7a3a', much: 0.12 + 0.75 * mood.dark },
    };
  },
};

/* ---- A gate in a mountain ---- */

const stoneGate: Place = {
  when: 'before a huge closed door in a wall of rock: signs in the stone that shine at night, two bare trees, steps, dark still water in front; the gate of a kingdom under the mountain (Moria), a riddle, a password, a tomb, a treasure house, Ali Baba',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const rock = pick(d, ['#6c7280', '#77706e', '#66757a']);
    const white = mood.weather === 'snow';
    /** A cliff from here to there: how high it is at each place, broken off straight, with the light on some of its sides. */
    const cliff = (z: number, high: (x: number) => number, from: number, to: number, colour: string, far: number, n: number, keep: (x: number, y: number) => boolean = () => true): Layer => {
      const p = new Pile(making, far);
      const step = (to - from) / n;
      const top = count(n + 1, (k): Spot => [from + k * step, high(from + k * step) * between(d, 0.94, 1.06)]);
      const jag = top.flatMap(([x, y], k): Spot[] => (k < n ? [[x, y], [x + step * between(d, 0.55, 0.8), y - between(d, 0.0, 0.05)]] : [[x, y]]));
      p.put(1, colour, [[[to, 0], ...[...jag].reverse(), [from, 0]]], { high: 1.2 });
      // Pillars of rock that run down from the edge, one side in the light and one in the shade, and cracks between them.
      const pillars = jag.slice(0, -1).map(([x, y], k) => { const [u, v] = jag[k + 1]; const free = keep(x, y * 0.4) && keep(u, y * 0.4); const down = free ? between(d, 0.03, 0.42) * y : between(d, gh + 0.15, gh + 0.27); return { x, y, u, v, down: Math.min(down, y - 0.12), at: mix(x, u, between(d, 0.2, 0.8)) }; });
      const side1 = ({ x, y, u, v, down, at: t }: (typeof pillars)[number]): Ring => [[x, y - 0.01], [u, v - 0.01], [mix(u, t, 0.25), mix(v, down, 0.4)], [mix(u, t, 0.1), mix(v, down, 0.55)], [t, down], [mix(x, t, 0.5), mix(y, down, 0.5)]];
      p.put(2, shift(colour, 0.055), pillars.filter((_, k) => k % 2 === 0).map(side1), { thick: 0.005, high: 1.2 }).put(2.4, shift(colour, -0.06), pillars.filter((_, k) => k % 4 === 1).map(side1), { thick: 0.005, high: 1.2 });
      p.put(3, shift(colour, 0.095), pillars.filter((_, k) => k % 4 === 0).map(({ x, y, u, v, down, at: t }): Ring => [[x + 0.004, y - 0.012], [mix(x, u, 0.45), mix(y, v, 0.45) - 0.012], [mix(x, t, 0.6), mix(y, down, 0.42)], [mix(x, t, 0.8), mix(y, down, 0.72)], [mix(x, t, 0.4), mix(y, down, 0.45)]]), { thick: 0.004, high: 1.2 });
      p.put(3, shift(colour, -0.13), pillars.filter((q, k) => k % 3 === 0 && q.down < 0.5).map(({ u, v, down, at: t }) => rope([[mix(u, t, 0.4) + 0.012, mix(v, down, 0.35)], [mix(u, t, 0.4) - 0.004, mix(v, down, 0.55)], [mix(u, t, 0.5) + 0.012, mix(v, down, 0.8)], [t + 0.006, Math.max(0.02, down - 0.06)]], 0.007, 0.002)), { thick: 0.0015, high: 1.2 });
      // Ledges, where a little lies on top.
      const ledges = count(n, () => ({ x: between(d, from + 0.09, to - 0.09), y: between(d, 0.1, 0.7), w: between(d, 0.05, 0.12) })).filter(({ x, y, w }) => keep(Math.abs(x) - w, y) && y < high(x) - 0.2 && Math.abs(x) - w > 0.02);
      p.put(3.6, shift(colour, 0.03), ledges.map(({ x, y, w }): Ring => [[x - w * 0.5, y], [x - w * 0.2, y - 0.03], [x + w * 0.1, y - 0.022], [x + w * 0.3, y - 0.045], [x + w * 0.5, y + 0.004], [x + w * 0.2, y + 0.014], [x - w * 0.3, y + 0.01]]), { thick: 0.007, high: 1.2 }).put(4, white ? '#f5f7fb' : shift(colour, 0.15), ledges.map(({ x, y, w }): Ring => [[x - w * 0.5, y], [x - w * 0.3, y + 0.01], [x + w * 0.2, y + 0.014], [x + w * 0.5, y + 0.004], [x + w * 0.2, y + 0.004], [x - w * 0.3, y]]), { thick: 0.003, high: 1.2 });
      p.put(3, shift(colour, 0.12), jag.slice(0, -1).map(([x, y], k): Ring => { const [u, v] = jag[k + 1]; return [[x, y], [u, v], [u - 0.004, v - 0.018], [x + 0.006, y - 0.012]]; }), { thick: 0.003, high: 1.2, ...(white && { tone: mood.tone('#f5f7fb', far * 0.5) }) });
      return p.layer(z, 82, -1);
    };
    const [gw, gh] = [0.235, 0.7];
    const clear = (x: number, y: number) => Math.abs(x) > gw + 0.1 || y > gh + 0.13;
    const wall = cliff(-0.5, (x) => 1.12 + 0.07 * Math.sin(x * 4 + way) - 0.1 * Math.abs(x), -HALF, HALF, shift(rock, -0.02), 0.2, 13, clear);
    const arms = both.map((k) => cliff(-0.37 - (k > 0 ? 0.004 : 0), (x) => 0.34 + 0.56 * Math.max(0, (Math.abs(x) - 0.36) / 0.57) ** 0.8, k > 0 ? 0.4 : -HALF, k > 0 ? HALF : -0.4, shift(rock, 0.025), 0.1, 5));
    // The doors: smooth, as high as five men, and no handle on them.
    const gate = new Pile(making, 0.12);
    const leafOf = (k: number, w: number, h: number, y = 0.03): Ring => [[k * 0.003, y], [k * w, y], ...line(12, (t) => { const a = (t * Math.PI) / 2; return [k * w * Math.cos(a), h - w + w * Math.sin(a)] as [number, number]; }).slice(0, -1), [k * 0.003, h]];
    const smooth = shift(rock, 0.045);
    gate.put(1, shift(rock, -0.2), [arch(0, 0.0, gw * 2 + 0.05, gh + 0.035, 26)]).put(2, smooth, both.map((k) => leafOf(k, gw, gh)), { high: 0.9 });
    gate.put(3, shift(rock, 0.1), [{ ring: arch(0, 0, gw * 2 + 0.19, gh + 0.095, 28), holes: [arch(0, 0.0004, gw * 2 + 0.036, gh + 0.02, 26)] }], { high: 0.9 });
    gate.put(4, shift(rock, -0.05), [...count(15, (n) => { const a = Math.PI * ((n + 0.5) / 15); const [r1, r2] = [gw + 0.024, gw + 0.089]; const cy = gh - gw; return beam([Math.cos(a) * r1, cy + Math.sin(a) * r1], [Math.cos(a) * r2, cy + Math.sin(a) * r2], 0.0045); }), ...both.flatMap((k) => count(6, (n) => box(k * (gw + 0.056), 0.06 + n * 0.072, 0.065, 0.0045)))], { thick: 0.0015 });
    // What is drawn on them: two trees with their arms round each other's pillars, a crown, seven stars and one more.
    const cy = gh - gw;
    const [tw, r0] = [gw * 0.62, gw * 0.84];
    const curl = (x: number, y: number, r: number, k: number, from = 0.2, turns = 1.35): Spot[] => line(14, (t) => { const a = from + t * turns * Math.PI * 2; const q = r * (1 - 0.8 * t); return [x + k * (Math.cos(a) * q), y + Math.sin(a) * q]; });
    const signs: Ring[] = [
      hoop(0, cy, r0, 0.0085, 26), hoop(0, cy, r0 - 0.022, 0.0045, 26),
      ...both.flatMap((k) => [box(k * (r0 + 0.004), 0.06, 0.0085, cy - 0.06), box(k * (r0 - 0.02), 0.06, 0.0045, cy - 0.06), box(k * (r0 - 0.008), 0.05, 0.05, 0.0085), box(k * (r0 - 0.008), cy - 0.018, 0.044, 0.007),
        // A tree: its stem, its roots, and branches that end in a curl with a moon in it.
        rope([[k * tw * 0.72, 0.07], [k * tw * 0.7, 0.2], [k * tw * 0.76, 0.32], [k * tw * 0.66, 0.43]], 0.015, 0.006), rope([[k * tw * 0.72, 0.1], [k * tw * 0.9, 0.07], [k * tw * 1.08, 0.072]], 0.007, 0.003), rope([[k * tw * 0.72, 0.1], [k * tw * 0.54, 0.07], [k * tw * 0.38, 0.072]], 0.007, 0.003),
        ...([[0.33, 0.36, 0.036, 1], [0.24, 0.27, 0.03, 1], [0.42, 0.49, 0.034, 1], [0.34, 0.38, 0.03, -1], [0.25, 0.3, 0.026, -1], [0.43, 0.52, 0.03, -1]] as const).flatMap(([y0, y1, r, q]) => { const cx = k * (tw * 0.72 + q * (q > 0 ? 0.052 : 0.05)); return [rope([[k * tw * 0.72, y0 - 0.035], [k * (tw * 0.72 + q * 0.018), y0], [cx + k * q * r * 0.9, y1 - 0.01]], 0.0065, 0.004), rope(curl(cx, y1, r, k * q), 0.0055, 0.003)]; })]),
      // The crown over the anvil, and the stars.
      [[-0.036, cy + 0.02], [0.036, cy + 0.02], [0.044, cy + 0.066], [0.02, cy + 0.045], [0, cy + 0.076], [-0.02, cy + 0.045], [-0.044, cy + 0.066]], box(0, cy + 0.007, 0.074, 0.007), [[-0.05, cy - 0.032], [0.034, cy - 0.032], [0.034, cy - 0.044], [0.014, cy - 0.058], [0.014, cy - 0.076], [0.03, cy - 0.088], [-0.03, cy - 0.088], [-0.014, cy - 0.076], [-0.014, cy - 0.054]],
      ...count(7, (n) => { const a = Math.PI * (0.5 + (n - 3) * 0.105); const r = r0 * 0.75; return star(Math.cos(a) * r, cy + Math.sin(a) * r, n === 3 ? 0.017 : 0.0125, 4, 0.36); }), star(0, 0.25, 0.052, 8, 0.42),
    ];
    const silver = mood.dark > 0.3;
    gate.put(4, silver ? '#dff1ff' : '#c9d6d8', signs.map((r) => ({ ring: r })), { part: 'signs', thick: 0.003, ...(silver ? { tone: { top: '#e6f6ff', low: '#a9d4f4', high: 0.7, glow: 0.7 + 0.6 * mood.dark }, shine: { at: [0, 0.4], wide: 1.1, much: 0.5, colour: '#a9d6ff' } } : {}) });
    // Steps, and what fell from the rock.
    gate.put(5, shift(rock, 0.06), count(3, (n) => box(0, n * 0.021, 0.78 - n * 0.085, 0.0225))).put(5.6, shift(rock, -0.07), count(3, (n) => box(0, n * 0.021 + 0.0185, 0.776 - n * 0.085, 0.0036)), { thick: 0.0015 });
    // Two trees that have stood here since the door was made.
    const old = both.flatMap((k, n) => bare(making, { x: k * 0.52, high: 0.68 * between(d, 0.94, 1.06), colour: '#4a4048', bark: '#4b4046', far: 0.06, n: n + 1, lift: 0.002 }));
    const front = new Pile(making, 0.05);
    const stone = (p: Pile, x: number, w: number, h: number, level: number) => p.put(level, shift(rock, -0.03), [[[x - w / 2, 0], [x + w / 2, 0], [x + w * 0.46, h * 0.5], [x + w * 0.2, h * 0.92], [x - w * 0.12, h], [x - w * 0.42, h * 0.66]]]).put(level + 0.5, shift(rock, 0.09), [[[x - w * 0.42, h * 0.66], [x - w * 0.12, h], [x + w * 0.2, h * 0.92], [x + w * 0.02, h * 0.7], [x - w * 0.2, h * 0.54]]], { thick: 0.003 });
    for (const [x, w, h] of [[-0.36, 0.09, 0.05], [0.4, 0.12, 0.065], [0.71, 0.16, 0.11], [-0.76, 0.18, 0.13], [-0.88, 0.1, 0.07]]) stone(front, x * way, w, h, 4);
    const edge = new Pile(making, 0);
    for (const [x, w, h, l] of [[-0.82, 0.2, 0.1, 5], [-0.68, 0.11, 0.055, 6], [0.86, 0.15, 0.075, 5], [0.62, 0.08, 0.035, 5]]) stone(edge, x * way, w, h, l);
    const reeds = (x: number, n: number) => edge.put(4, edge.open('#6f7a5c'), count(n, (k) => rope([[x + (k - n / 2) * 0.013, 0], [x + (k - n / 2) * 0.017, 0.08], [x + (k - n / 2) * 0.024, between(d, 0.12, 0.2)]], 0.0075, 0.002)), { part: 'reeds', move: { how: 'rock', far: 0.02, takes: 5, about: [x, 0] } });
    reeds(way * 0.78, 8);
    reeds(-way * 0.9, 5);
    // The water: black and still, with the doors and the moon in it.
    const deep = blend(blend('#23333f', mood.top, 0.22), mood.haze, 0.06);
    const shore = (off: number): Ring => [...line(40, (t) => { const x = -1 + 2 * t; return [x, 0.375 + off + 0.028 * Math.sin(x * 5 + way) + 0.014 * Math.sin(x * 13)] as [number, number]; }), [1, 0.74], [-1, 0.74]];
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 }), wall, gate.layer(-0.455, 82, -1), ...arms.map((l, n) => ({ ...l, z: -0.37 - n * 0.004 })), { ...front.layer(-0.17, 81, -1), cards: [...old.map((c) => ({ ...c, lift: (c.lift ?? 0) - 0.014 })), ...front.layer(-0.17, 81, -1).cards] }, edge.layer(0.53)],
      ground: {
        colour: laid(making, blend(rock, '#8a8478', 0.4)), far: laid(making, shift(rock, -0.05), 0.2), drawn: white ? 'snow' : 'sand',
        flat: [
          { colour: laid(making, blend(rock, '#a9a294', 0.5)), shapes: [...count(9, (n) => ({ ring: rope([[(n % 2 ? 0.015 : -0.015) - 0.13 + n * 0.004, -0.34 + n * 0.083], [0.14 - n * 0.004, -0.335 + n * 0.083]], 0.058) })), ...count(18, () => ({ ring: circle(between(d, -0.9, 0.9), between(d, -0.3, 0.3), between(d, 0.012, 0.035), 9, 0.5) }))] },
          { colour: laid(making, shift(rock, -0.1)), shapes: count(22, () => ({ ring: circle(between(d, -0.9, 0.9), between(d, -0.34, 0.34), between(d, 0.006, 0.02), 7, 0.55) })) },
          { colour: blend(deep, laid(making, '#a9a79c'), 0.42), shapes: [{ ring: shore(-0.022) }] }, { colour: deep, shapes: [{ ring: shore(0) }] },
          { colour: thin(silver ? '#bfe2ff' : '#dfe9ea', silver ? 0.34 : 0.22), shapes: [...count(6, (n) => ({ ring: circle((n % 2 ? 1 : -1) * 0.015, 0.44 + n * 0.048, 0.2 - n * 0.014, 20, 0.045) })), ...count(9, () => ({ ring: circle(between(d, -0.85, 0.85), between(d, 0.46, 0.7), between(d, 0.05, 0.13), 18, 0.03) }))] },
          // Something moved under it: rings, on the side where nobody looks.
          { colour: thin('#dbe9ee', 0.3), shapes: [0.05, 0.09, 0.135].map((r) => ({ ring: circle(way * 0.5, 0.58, r, 30, 0.36), holes: [circle(way * 0.5, 0.58, r - 0.0055, 30, 0.35)] })) },
        ],
        snowed: white,
      },
      rows: rows({ back: { z: -0.3, taken: [[-0.42, 0.42]] }, middle: { z: -0.03 }, front: { z: 0.2 }, air: { on: () => 0.95 } }),
      fire: silver ? { at: [0, 0.4, -0.12], colour: '#b5dcff', much: 0.5 * mood.dark } : undefined,
    };
  },
};

/* ---- On a river steamer ---- */

const riverSteamer: Place = {
  when: 'on the deck of a paddle steamer on a great river: white railings with carved wood, two tall black chimneys, the wheel in its painted box, a pilot house on top, cotton bales, the bank going by; the Mississippi, the Congo, the Nile, the Volga, gamblers, planters, slaves, travellers (Mark Twain, Uncle Tom, The Confidence-Man, Heart of Darkness)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [red, white, black] = [pick(d, ['#b03a30', '#2f6a72', '#8f3b4a']), '#f6efde', '#33313a'];
    // The other bank: old trees with moss in them, a jetty, a house with columns.
    const far = new Pile(making, 0.56);
    far.put(3, '#7f9a66', [land(HALF, (x) => 0.265 + 0.008 * Math.sin(x * 11))]).put(1, '#5f8262', count(17, (n) => { const x = -0.88 + n * 0.11; return bush(d, x, 0.29 + between(d, 0, 0.03), between(d, 0.05, 0.085), 9, 0.9); })).put(2, '#77996a', count(15, (n) => bush(d, -0.85 + n * 0.12, 0.28, between(d, 0.03, 0.055), 8, 0.85)));
    const hx = -way * 0.1;
    far.put(2.4, '#f6efde', [box(hx, 0.27, 0.15, 0.07), ...count(6, (n) => box(hx + (n - 2.5) * 0.028, 0.27, 0.008, 0.075)), [[hx - 0.086, 0.343], [hx + 0.086, 0.343], [hx, 0.384]]]).put(2.6, '#5a6a70', count(5, (n) => box(hx + (n - 2) * 0.028, 0.28, 0.01, 0.04)), { thick: 0.0015 });
    far.put(3.4, '#7a6048', [box(hx + way * 0.2, 0.25, 0.13, 0.008), ...count(4, (n) => box(hx + way * 0.2 + (n - 1.5) * 0.036, 0.226, 0.006, 0.03))]);
    // The house of the steamer: cabins, over them a deck with its railing, on top the man who steers.
    const cabin = new Pile(making, 0.16);
    const [cx, cw] = [way * 0.5, 0.86];
    const [a, b] = [Math.max(-0.93, cx - cw / 2), Math.min(0.93, cx + cw / 2)];
    const [mx, wide] = [(a + b) / 2, b - a];
    const deck2 = 0.4;
    const bays = 6;
    const step = wide / bays;
    const post = (n: number) => a + n * step;
    const holes: Ring[] = [];
    cabin.put(0, GLASS, [box(mx, 0.02, wide - 0.02, deck2 - 0.05)]);
    count(bays, (n) => {
      const c = post(n) + step / 2;
      const door = n % 2 === 0;
      const h = arch(c, door ? 0.012 : 0.12, step * 0.44, door ? 0.27 : 0.16, 10);
      holes.push(h);
      if (door) cabin.put(1.4, red, both.map((k) => box(c + k * step * 0.11, 0.012, step * 0.2, 0.2))).put(1.8, shift(red, 0.08), both.flatMap((k) => count(8, (q) => box(c + k * step * 0.11, 0.026 + q * 0.022, step * 0.14, 0.009))), { thick: 0.0015 }).lit([arch(c, 0.215, step * 0.44, 0.067, 8)], 1);
      else if (cabin.home(0.9)) cabin.lit([box(c, 0.115, step * 0.5, 0.18)]).put(1.4, '#c98a6a', both.map((k) => box(c + k * step * 0.17, 0.115, step * 0.1, 0.16)), { thick: 0.003 });
      cabin.put(3, '#e0d2b4', [{ ring: arch(c, door ? 0.0 : 0.112, step * 0.56, door ? 0.294 : 0.18, 12), holes: [h] }]);
      if (!door) cabin.put(1.9, white, [box(c, 0.115, 0.006, 0.17), box(c, 0.166, step * 0.46, 0.0055), box(c, 0.218, step * 0.46, 0.0055)], { thick: 0.003 }).put(3.4, red, both.map((k) => box(c + k * step * 0.36, 0.112, step * 0.13, 0.17)));
    });
    cabin.put(2, white, [{ ring: box(mx, 0, wide, deck2), holes }]).put(2.4, shift(white, -0.07), count(9, (n) => box(mx, 0.035 + n * 0.041, wide, 0.003)), { thick: 0.0015 });
    // Carved wood between the posts, all along.
    const lace = (p: Pile, x0: number, x1: number, y: number, s: number, level: number) => { const r = (x1 - x0) / 2; const c = (x0 + x1) / 2; p.put(level, white, [{ ring: [[x0, y], [x0, y - s * 1.1], ...line(16, (t) => { const u = -Math.cos(t * Math.PI); return [c + u * r * 0.93, y - s * (0.98 - 0.8 * Math.sin(t * Math.PI) ** 0.7) - s * 0.09 * Math.abs(Math.sin(t * Math.PI * 7))] as [number, number]; }), [x1, y - s * 1.1], [x1, y]], holes: both.map((k) => circle(c + k * r * 0.74, y - s * 0.32, s * 0.15, 10)) }, lathe(c, y - s * 0.44, [[s * 0.04, 0], [s * 0.1, s * 0.14], [s * 0.04, s * 0.28]])]); };
    count(bays, (n) => lace(cabin, post(n), post(n + 1), deck2, 0.07, 6));
    cabin.put(6, white, [...count(bays + 1, (n) => lathe(Math.max(a + 0.008, Math.min(b - 0.008, post(n))), 0, [[0.012, 0], [0.012, 0.03], [0.007, 0.04], [0.007, 0.3], [0.011, 0.31], [0.007, 0.32], [0.007, deck2]])), box(mx, deck2 - 0.006, wide + 0.02, 0.022)]).put(7, red, [box(mx, deck2 + 0.004, wide + 0.02, 0.006)], { thick: 0.003 });
    railing(cabin, a + 0.01, b - 0.01, deck2 + 0.016, 0.082, 0.0215, 6, white, 0.0058);
    // The pilot house, all windows, with a roof like a hat, and in front of it the bell.
    const px = way * 0.55;
    const panes = count(4, (n) => box(px + (n - 1.5) * 0.062, deck2 + 0.115, 0.05, 0.075));
    cabin.put(1, GLASS, [box(px, deck2 + 0.02, 0.24, 0.18)]).lit(panes.filter(() => cabin.home(1)).map((r) => box(r[0][0] + 0.025, deck2 + 0.11, 0.054, 0.085)), 1.4).put(1.8, '#7a5236', [{ ring: circle(px + 0.031, deck2 + 0.142, 0.034, 22), holes: [circle(px + 0.031, deck2 + 0.142, 0.027, 20)] }, ...count(4, (n) => { const q = (n * Math.PI) / 4; return beam([px + 0.031 - Math.cos(q) * 0.043, deck2 + 0.142 - Math.sin(q) * 0.043], [px + 0.031 + Math.cos(q) * 0.043, deck2 + 0.142 + Math.sin(q) * 0.043], 0.005); })], { thick: 0.003 });
    cabin.put(2.6, white, [{ ring: box(px, deck2 + 0.012, 0.27, 0.2), holes: panes }]).put(3.4, red, [box(px, deck2 + 0.092, 0.274, 0.007), ...count(4, (n) => ({ ring: box(px + (n - 1.5) * 0.062, deck2 + 0.028, 0.05, 0.052), holes: [box(px + (n - 1.5) * 0.062, deck2 + 0.034, 0.039, 0.04)] }))], { thick: 0.003 });
    cabin.put(4, cabin.open(red), [[[px - 0.17, deck2 + 0.208], [px + 0.17, deck2 + 0.208], [px + 0.13, deck2 + 0.236], [px + 0.05, deck2 + 0.254], [px, deck2 + 0.262], [px - 0.05, deck2 + 0.254], [px - 0.13, deck2 + 0.236]]]).put(4.6, white, [box(px, deck2 + 0.2, 0.33, 0.011), ...count(15, (n) => lathe(px + (n - 7) * 0.0222, deck2 + 0.186, [[0, 0], [0.008, 0.014]]))], { thick: 0.004 }).put(4.6, '#d9a63f', [lathe(px, deck2 + 0.256, [[0.009, 0], [0.004, 0.014], [0.013, 0.027], [0.004, 0.044], [0, 0.066]])]);
    const bell = way * 0.24;
    cabin.put(7, '#d3a13a', [lathe(bell, deck2 + 0.05, [[0.026, 0], [0.018, 0.012], [0.015, 0.034], [0, 0.044]])]).put(7.4, '#8a6a2a', [circle(bell, deck2 + 0.05, 0.006, 8)], { thick: 0.003 }).put(6.6, white, [...both.map((k) => box(bell + k * 0.034, deck2 + 0.016, 0.006, 0.095)), box(bell, deck2 + 0.105, 0.09, 0.008)]);
    // Two chimneys with crowns of iron, a star between them.
    const pipes = new Pile(making, 0.18);
    const spots = [way * 0.3, way * 0.8];
    for (const x of spots) { pipes.put(3, black, [lathe(x, 0.35, [[0.031, 0], [0.031, 0.79], [0.033, 0.8], [0.056, 0.865], [0.05, 0.868], [0.038, 0.845], [0.03, 0.85], [0.022, 0.88], [0.012, 0.852], [0, 0.888]])]).put(4, red, [box(x, 0.86, 0.066, 0.034)]).put(4, '#55525c', [box(x - 0.017, 0.4, 0.007, 0.45), box(x, 1.142, 0.07, 0.009), box(x, 0.915, 0.066, 0.006)], { thick: 0.003 }).put(4.4, '#d9a63f', [box(x, 0.856, 0.067, 0.005), box(x, 0.894, 0.067, 0.005)], { thick: 0.003 }); pipes.chimneys.push([x, 1.21]); }
    const sx = (spots[0] + spots[1]) / 2;
    pipes.put(2, '#d9a63f', [box(sx, 1.0, 0.47, 0.007), beam([spots[0], 1.09], [sx, 1.006], 0.004), beam([spots[1], 1.09], [sx, 1.006], 0.004)]).put(4, '#e8bb4c', [star(sx, 1.0, 0.052, 5, 0.46)]).put(4.6, red, [circle(sx, 1.0, 0.013, 14)], { thick: 0.003 });
    pipes.smoke(2, 1.2, '#8d8790');
    // The box over the wheel, painted like the sun coming up; the wheel throws the water out from under it.
    const wheel = new Pile(making, 0.14);
    const [wx, r] = [-way * 0.55, 0.31];
    const half = (q: number): Ring => line(30, (t) => [wx + Math.cos(t * Math.PI) * r * q, 0.17 + Math.sin(t * Math.PI) * r * q * 0.96] as [number, number]);
    wheel.put(1, '#5b4a44', [box(wx, 0.0, r * 1.9, 0.19)]).put(1.6, red, count(8, (n) => box(wx + (n - 3.5) * r * 0.24, 0.02, r * 0.17, 0.13))).put(3, white, [half(1), box(wx, 0.13, r * 2.06, 0.052)]);
    wheel.put(4, red, count(9, (n): Ring => { const [q0, q1] = [(n + 0.16) / 9, (n + 0.84) / 9].map((t) => t * Math.PI); const [i, o] = [r * 0.36, r * 0.86]; return [[wx + Math.cos(q0) * i, 0.185 + Math.sin(q0) * i], [wx + Math.cos(q0) * o, 0.185 + Math.sin(q0) * o * 0.96], [wx + Math.cos((q0 + q1) / 2) * o * 1.03, 0.185 + Math.sin((q0 + q1) / 2) * o], [wx + Math.cos(q1) * o, 0.185 + Math.sin(q1) * o * 0.96], [wx + Math.cos(q1) * i, 0.185 + Math.sin(q1) * i]]; })).put(4, '#d9a63f', [hoop(wx, 0.182, r * 0.9, 0.0085, 30), hoop(wx, 0.185, r * 0.29, 0.007, 20), box(wx, 0.176, r * 1.82, 0.007)], { thick: 0.004 });
    wheel.put(4.6, '#e8bb4c', [line(16, (t) => [wx + Math.cos(t * Math.PI) * r * 0.2, 0.186 + Math.sin(t * Math.PI) * r * 0.2] as [number, number]), ...count(7, (n) => { const q = Math.PI * ((n + 0.5) / 7); return [[wx + Math.cos(q - 0.13) * r * 0.21, 0.186 + Math.sin(q - 0.13) * r * 0.21], [wx + Math.cos(q) * r * 0.275, 0.186 + Math.sin(q) * r * 0.275], [wx + Math.cos(q + 0.13) * r * 0.21, 0.186 + Math.sin(q + 0.13) * r * 0.21]] as Ring; })], { thick: 0.004 }).put(4, '#3b5668', [box(wx, 0.132, r * 1.5, 0.036)]).put(4.6, '#f0dca8', count(11, (n) => box(wx + (n - 5) * r * 0.125, 0.14, r * (n % 4 === 2 ? 0.03 : 0.085), 0.02)), { thick: 0.003 });
    wheel.put(5, '#eef6f4', count(9, (n) => bush(d, wx + (n - 4) * r * 0.25, 0.015 + (n % 3) * 0.008, between(d, 0.024, 0.042), 7, 0.75)), { part: 'foam', move: { how: 'bob', far: 0.008, takes: 1.1 } });
    // Our own railing, with posts that carry the deck above.
    const rail = new Pile(making, 0.05);
    const [ra, rb] = way > 0 ? [-0.92, 0.05] : [-0.05, 0.92];
    railing(rail, ra, rb, 0.018, 0.15, 0.031, 4, white, 0.0085);
    rail.put(4.6, '#9a6a44', [box((ra + rb) / 2, 0.166, rb - ra + 0.012, 0.014)]).put(3, '#dccfb2', [box((ra + rb) / 2, 0, rb - ra, 0.02)]).put(5, white, [ra + 0.014, rb - 0.014].map((x) => lathe(x, 0, [[0.017, 0], [0.017, 0.035], [0.012, 0.045], [0.012, 0.172], [0.018, 0.178], [0.012, 0.2], [0.006, 0.212], [0, 0.216]])));
    // A ring to throw after whoever falls in.
    const [bx, by, br] = [mix(ra, rb, way > 0 ? 0.76 : 0.24), 0.092, 0.05];
    rail.put(6, white, [{ ring: circle(bx, by, br, 28), holes: [circle(bx, by, br * 0.56, 24)] }]).put(6.6, red, count(4, (n): Ring => { const q = n * (Math.PI / 2) + 0.5; return [...line(5, (t) => [bx + Math.cos(q + t * 0.62) * br, by + Math.sin(q + t * 0.62) * br] as [number, number]), ...line(5, (t) => [bx + Math.cos(q + (1 - t) * 0.62) * br * 0.56, by + Math.sin(q + (1 - t) * 0.62) * br * 0.56] as [number, number])]; }), { thick: 0.003 });
    // Bales of cotton with rope round them, a trunk, a coil of rope.
    const edge = new Pile(making, 0);
    const bale = (x: number, y: number, w: number, h: number, l: number) => edge.put(l, '#cdb58a', [[[x - w / 2, y + 0.006], [x - w * 0.47, y], [x + w * 0.47, y], [x + w / 2, y + 0.006], [x + w / 2, y + h - 0.008], [x + w * 0.45, y + h], [x - w * 0.45, y + h], [x - w / 2, y + h - 0.008]]]).put(l + 0.5, '#f8f3e6', [...count(5, (n) => bush(d, x + (n - 2) * w * 0.2, y + h * 0.99, w * 0.07, 7, 0.7)), bush(d, x + w * 0.2, y + h * 0.55, w * 0.075, 7, 0.8), bush(d, x - w * 0.18, y + h * 0.3, w * 0.05, 7, 0.8)]).put(l + 0.8, '#7d6242', [box(x - w * 0.31, y, 0.006, h), box(x + w * 0.02, y, 0.006, h), box(x + w * 0.34, y, 0.006, h), box(x, y + h * 0.42, w, 0.005)], { thick: 0.003 });
    bale(-way * 0.8, 0, 0.2, 0.115, 3);
    bale(-way * 0.62, 0, 0.15, 0.1, 3);
    bale(-way * 0.75, 0.105, 0.17, 0.1, 4.6);
    edge.put(3, '#8a5534', [box(way * 0.82, 0, 0.19, 0.098)]).put(4, '#a06a42', [box(way * 0.82, 0.092, 0.2, 0.034), box(way * 0.82, 0, 0.2, 0.01)]).put(5, '#d3a13a', [...both.map((k) => box(way * 0.82 + k * 0.062, 0, 0.014, 0.126)), box(way * 0.82, 0.078, 0.022, 0.028)], { thick: 0.003 }).put(5, '#54331f', [rope(sag([way * 0.82 - 0.03, 0.06], [way * 0.82 + 0.03, 0.06], 0.012), 0.007)], { thick: 0.003 });
    edge.put(3, '#c9a870', count(3, (n) => ({ ring: circle(way * 0.62, 0.02 + n * 0.014, 0.058 - n * 0.004, 22, 0.34), holes: [circle(way * 0.62, 0.02 + n * 0.014, 0.026, 18, 0.34)] })));
    // The river is wide and slow here: long low sheets, and light that lies on it in strips.
    const calm = (z: number, high: number, colour: string, q: number): Layer => {
      const p = new Pile(making, q);
      p.put(1, colour, [land(HALF, (x) => high + 0.006 * Math.sin(x * 9 + q * 20) + 0.003 * Math.sin(x * 23))], { high: 0.3 });
      for (const [n, by] of [[0, 0.13], [1, -0.05]] as const) p.put(2 + n, shift(colour, by), count(13, (k) => { const x = -0.86 + k * 0.143 + between(d, -0.03, 0.03); const y = high * between(d, 0.2, 0.88); const w = between(d, 0.03, 0.085); return [[x - w, y], [x - w * 0.3, y + 0.0045], [x + w * 0.5, y + 0.0035], [x + w, y], [x + w * 0.3, y - 0.003], [x - w * 0.5, y - 0.0025]] as Ring; }), { part: `light${n}`, thick: 0.002, high: 0.3, move: { how: 'drift', far: 0.012, takes: 7 + n * 2 } });
      return p.layer(z, 81, -1);
    };
    const river = '#6f9a9c';
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, more: [range(making, 0.3, 0.42, '#7f9a94', 1)] }), far.layer(-0.55), calm(-0.5, 0.232, river, 0.4), calm(-0.44, 0.15, shift(river, -0.045), 0.26), pipes.layer(-0.4, 82, -1), wheel.layer(-0.35, 81, -1), cabin.layer(-0.28, 80, -1), rail.layer(-0.17, 80, -1), edge.layer(0.52)],
      ground: { ...ground(mood, '#c09a6c', '#a88458', 0.12, 'boards'), snowed: mood.weather === 'snow' },
      rows: rows({ back: { z: -0.31, on: () => 0.05, taken: way > 0 ? [[0.0, 1]] : [[-1, 0.0]] }, middle: { z: -0.03 }, air: { on: () => 0.9 } }),
      fire: glow(mood, way * 0.3, 0.42, 0.05, 0.46),
    };
  },
};

export const MORE: Record<string, Place> = { ...Object.fromEntries(Object.entries({
  'italian square': italianSquare, 'tropical town': tropicalTown, 'street of today': streetOfToday, 'dark street': darkStreet, 'burned village': burnedVillage, 'stone gate': stoneGate, 'river steamer': riverSteamer,
}).map(([name, place]) => [name, finished(place)])), ...INDOORS };
