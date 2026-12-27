/** Places that the best loved books asked for: a spaceship that isn't friendly, a shop full of clocks, a labyrinth of books, a monastery above the clouds, a plain that broke into pieces. */
import { arch, between, box, circle, line, star } from '../draw';
import { blend, shift } from '../colour';
import type { Ring } from '../cut';
import type { Card } from '../scene';
import { finished } from './abroad';
import { HALF, heaven, type Making, type Place } from './common';
import { card as sheetOf, earth, horizon, stones, treeline, rolling, upright } from './land';
import { outside, peak } from './nature';
import { band, bounds, flow, frame, grown, leaf, many, pick, pointed, rect, ribbon, room, soft, stand, turned, within, type High, type Shape } from './room';
import { GLASS, IRON, Pile, SNOW, beam, bush, count, glow, ground, lamps, lathe, mix, pools, rope, rows, shrub, side, thin, tiles, type Spot } from './town';

const two = [-1, 1] as const;
const paper = ({ mood }: Making, colour: string, far = 0.06) => mood.tone(mood.weather === 'snow' ? blend(colour, SNOW, 0.75) : colour, far).top;

/* ---- On board of somebody who doesn't like visitors ---- */

const alienShip = room('on board of a grim spaceship of aliens: ribs of iron like those of a whale, plates with rivets, pipes, dim green lamps, a hatch with stars behind it; a hold, a bridge, hitchhikers and prisoners, a captain who shouts (The Hitchhiker’s Guide to the Galaxy); for our own astronauts take "space capsule"', (k) => {
  const { d, card } = k;
  const plate = '#4a6159';
  const rib = '#33443f';
  const slime = '#b9e05a';
  const high: High = (x) => 1.08 - 0.3 * Math.abs(x / HALF) ** 2.6;
  const hatch: Ring = many(8, (n) => { const a = ((n + 0.5) / 8) * Math.PI * 2; return [0.27 * Math.cos(a), 0.66 + 0.2 * Math.sin(a)] as const; });
  const ribs = (s: number, x: number, wide: number): Ring => ribbon(flow([[s * x, 0], [s * (x + 0.045), 0.35], [s * (x - 0.02), 0.68], [s * (x - 0.2), 0.93], [s * (x - 0.42), 1.04]], 6), wide, wide * 0.55);
  const screens = [[-0.2, 0.2, 0.1, 0.075], [-0.07, 0.2, 0.1, 0.075], [0.065, 0.2, 0.11, 0.075], [0.2, 0.2, 0.09, 0.075]] as const;
  return {
    layers: [
      stand(-0.6, [
        { shapes: [{ ring: rect(-0.5, 0.3, 0.5, 0.95) }], tone: { top: '#0b1026', low: '#1b1a44', high: 0.9, glow: 0.4 } },
        { shapes: many(60, () => ({ ring: star(between(d, -0.3, 0.3), between(d, 0.44, 0.88), between(d, 0.004, 0.011)) })), tone: { top: '#fff3d0', glow: 1.5 }, lift: 0.006, thick: 0.002 },
        { shapes: [{ ring: circle(0.09, 0.6, 0.085, 26) }], tone: { top: '#c97a4a', low: '#7a3f4a', high: 0.68, glow: 0.8 }, lift: 0.012 },
        { shapes: [{ ring: circle(0.09, 0.6, 0.15, 30, 0.24), holes: [circle(0.09, 0.606, 0.115, 28, 0.2)] }], tone: { top: '#e8c79a', glow: 0.8 }, lift: 0.018, thick: 0.002 },
      ]),
      stand(-0.5, [
        ...k.wall({ high, colour: plate, holes: [hatch], pattern: 'blocks', far: 0.1 }),
        card(shift(plate, -0.12), count(12, (n) => count(9, (m) => circle(-0.86 + m * 0.215 + (n % 2) * 0.08, 0.05 + n * 0.082, 0.0055, 6))).flat().filter((r) => { const [l, b, , t] = bounds(r); return Math.hypot(l, (b + t) / 2 - 0.66) > 0.32 && t < high(l) - 0.03; }), 0.011, 0.1, { thick: 0.002 }),
        card(shift(rib, 0.1), [{ ring: grown(hatch, 0.055), holes: [hatch] }], 0.012, 0.08), card('#8f8a5a', many(8, (n) => { const a = (n / 8) * Math.PI * 2; return circle(0.31 * Math.cos(a), 0.66 + 0.235 * Math.sin(a), 0.011, 8); }), 0.019, 0.05),
        card('#8a5a3c', [ribbon([[-0.92, 0.5], [-0.46, 0.5], [-0.46, 0.94]], 0.026), ribbon([[0.92, 0.42], [0.5, 0.42], [0.5, 0.96]], 0.02)], 0.02, 0.06), card('#a87850', [[-0.7, 0.5], [-0.46, 0.7], [0.72, 0.42], [0.5, 0.62]].map(([x, y]) => box(x, y - 0.02, 0.04, 0.04)), 0.027, 0.05),
      ]),
      stand(-0.42, [
        card(rib, [...two.map((s) => ribs(s, 0.62, 0.07)), rect(-HALF, 0, HALF, 0.035)], 0, 0.06),
        // Where one steers: a desk with screens, and one of them shows what they have just done.
        card(shift(rib, -0.05), [[[-0.33, 0], [0.33, 0], [0.29, 0.17], [-0.29, 0.17]]], 0.012), card('#5d7469', [[[-0.31, 0.16], [0.31, 0.16], [0.27, 0.3], [-0.27, 0.3]]], 0.02),
        k.glows('#8fd86a', screens.map(([x, y, w, h]) => box(x, y, w, h)), 0.027, [0, 0.25, 0.9, 0.35, '#a8e86a'], { always: true }), card('#1f3a2c', [...screens.flatMap(([x, y, w], n) => count(3, (m) => box(x - w * 0.12 + (m % 2) * 0.014, y + 0.014 + m * 0.02, w * (0.45 + ((n + m) % 3) * 0.13), 0.006)))], 0.034, 0, { thick: 0.0015 }),
        card('#d9563a', many(7, (n) => circle(-0.24 + n * 0.08, 0.1, 0.012, 9)), 0.02), card('#d8b84a', many(6, (n) => circle(-0.2 + n * 0.08, 0.065, 0.009, 8)), 0.02),
      ]),
      stand(-0.24, [
        card(shift(rib, -0.05), two.map((s) => ribs(s, 0.83, 0.095)), 0), card(shift(rib, 0.07), two.flatMap((s) => many(6, (n) => circle(s * (0.838 + 0.03 * Math.sin(n * 0.8)), 0.09 + n * 0.1, 0.011, 8))), 0.007),
        // Lamps in cages, and cables that hang.
        card('#23302c', [ribbon(flow([[-0.5, 1.0], [-0.28, 0.86], [0, 0.91], [0.24, 0.85], [0.5, 1.0]], 6), 0.011), ribbon(flow([[-0.6, 0.94], [-0.2, 0.93], [0.16, 0.81], [0.62, 0.95]], 6), 0.007)], 0.003),
        k.glows(slime, [-0.52, 0.52].map((x) => turned(x, 0.7, [[0.012, 0], [0.036, 0.02], [0.036, 0.075], [0.02, 0.095]], 1, 2)), 0.008, [0, 0.72, 1.5, 0.3, '#c8f07a'], { always: true, part: 'lamps' }), card('#23302c', [-0.52, 0.52].flatMap((x) => [box(x, 0.795, 0.05, 0.016), box(x, 0.81, 0.006, 0.16), box(x, 0.7, 0.004, 0.095), box(x - 0.022, 0.71, 0.004, 0.08), box(x + 0.022, 0.71, 0.004, 0.08), box(x, 0.742, 0.076, 0.004)]), 0.0145, 0, { part: 'lamps' }),
      ]),
      stand(0.46, [
        // Barrels with something in them, and a hose.
        card('#6a4a3a', [turned(-0.8, 0, [[0.07, 0], [0.078, 0.07], [0.07, 0.15]], 1, 2), turned(-0.655, 0, [[0.052, 0], [0.06, 0.05], [0.052, 0.11]], 1, 2)], 0), card('#8f8a5a', [box(-0.8, 0.03, 0.156, 0.012), box(-0.8, 0.105, 0.156, 0.012), box(-0.655, 0.025, 0.118, 0.009), box(-0.655, 0.078, 0.118, 0.009)], 0.007),
        card(slime, [soft([[-0.86, 0.15], [-0.83, 0.17], [-0.79, 0.163], [-0.75, 0.172], [-0.735, 0.15], [-0.745, 0.1], [-0.757, 0.13], [-0.79, 0.14], [-0.8, 0.075], [-0.812, 0.138]], 3)], 0.013),
        card('#23302c', [ribbon(flow([[0.93, 0.03], [0.8, 0.09], [0.68, 0.03], [0.6, 0.07], [0.56, 0.02]], 7), 0.03)], 0), card('#8a5a3c', many(7, (n) => box(0.86 - n * 0.043, 0.045 + 0.028 * Math.sin(n * 1.2 + 0.6), 0.009, 0.036)), 0.007),
      ]),
    ],
    ground: k.ground('#5d7067', 'octagons', { accent: '#3d4f49', on: [k.laid('#c8f07a22', [circle(0, -0.12, 0.42, 30, 0.5)]), k.laid('#c8f07a22', [circle(0, -0.12, 0.27, 30, 0.5)])] }),
    rows: k.rows(0.6),
    fire: k.burning([0, 0.5, 0.05], 0.55, '#d8f0a0'),
  };
});

/* ---- Somebody came in by the chimney ---- */

const blastedRoom = room('a sitting room of today into which somebody has just broken through the wall: a hole where the fireplace was, bricks and planks on the carpet, dust that hangs in the air, a sofa, a television; an explosion, a car through the front, wizards who come by the chimney (Harry Potter)', (k) => {
  const { d, card } = k;
  const wallpaper = pick(d, ['#e6c79a', '#dcc0a6', '#d8cba0']);
  const brick = '#a8533c';
  const window = rect(-0.72, 0.36, -0.38, 0.76);
  const hole: Ring = many(26, (n) => { const a = -0.12 + (n / 25) * (Math.PI + 0.24); const r = 1 + (n % 2 ? 0.13 : -0.05) + between(d, -0.05, 0.05); return [0.12 + 0.23 * r * Math.cos(a), Math.max(0.0, 0.2 + 0.36 * r * Math.sin(a))] as const; });
  const chunk = (x: number, y: number, s: number, a: number): Ring => ([[-1, -0.5], [0.9, -0.55], [1, 0.5], [-0.6, 0.55], [-1, 0.2]] as const).map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * s, y + (u * Math.sin(a) + v * Math.cos(a)) * s] as const);
  const puff = (x: number, y: number, r: number): Ring => bush(d, x, y, r, 9, 0.62);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.55, 0.66]], land: 'town', from: 0.38, half: 0.86 })),
      stand(-0.5, [
        ...k.wall({ high: 1.0, colour: wallpaper, holes: [window, hole], pattern: 'sprig', edge: '#f7efdd' }),
        card('#f7efdd', [frame(window, 2, 2, 0.014, 0.026), box(-0.55, 0.32, 0.42, 0.024)], 0.012, 0.05), ...k.drapes(-0.55, 0.52, 0.28, 0.84, '#7a8a5a', 0.02), card('#6a4a34', [box(-0.55, 0.838, 0.58, 0.018)], 0.034),
        // The bricks one sees at the edge of the hole.
        card(brick, many(24, (n) => { const [x, y] = hole[n]; return chunk(x * 1.0 + 0.012 * Math.cos(n), y + 0.008, between(d, 0.022, 0.034), between(d, -0.3, 0.3)); }).filter((_, n) => hole[n][1] > 0.05), 0.014, 0.06), card(shift(brick, 0.09), many(11, (n) => chunk(hole[n * 2 + 1][0] * 1.04, hole[n * 2 + 1][1] + 0.02, 0.024, 0.2 * n)), 0.021, 0.05),
        ...k.pictures([[0.68, 0.56, 0.2, 0.15, 'cottage']], '#c9973f', 0.012), ...k.pictures([[0.72, 0.34, 0.11, 0.14]], '#c9973f', 0.012).map((c) => ({ ...c, shapes: c.shapes.map((s) => { const turn = (r: Ring): Ring => r.map(([x, y]) => { const [u, v] = [x - 0.67, y - 0.5]; return [0.67 + u * 0.96 - v * 0.27, 0.5 + u * 0.27 + v * 0.96] as const; }); return { ring: turn(s.ring), holes: s.holes?.map(turn) }; }) })),
      ]),
      // In the hole: the black inside of the chimney, and some light that comes down it.
      stand(-0.55, [card('#241a1e', [rect(-0.2, 0, 0.46, 0.62)], 0), card('#3a2c30', [rect(-0.12, 0, 0.0, 0.62), rect(0.2, 0, 0.3, 0.62)], 0.006, 0.05), { shapes: [{ ring: soft([[0.02, 0.4], [0.06, 0.62], [0.2, 0.62], [0.24, 0.4], [0.18, 0.12], [0.08, 0.12]], 4) }], tone: { top: '#8a7f86', low: '#3a2c30', high: 0.62, glow: 0.35 }, lift: 0.012 }]),
      stand(-0.36, [
        // What is left of the mantelpiece, and a television on its cupboard that has nothing to do with it.
        card('#f3ead6', [chunk(-0.19, 0.18, 0.001, 0), rect(-0.205, 0, -0.135, 0.36), [[0.375, 0], [0.445, 0], [0.445, 0.21], [0.42, 0.25], [0.4, 0.2], [0.375, 0.235]], [[-0.25, 0.36], [-0.03, 0.405], [-0.01, 0.37], [-0.04, 0.35], [-0.25, 0.315]]], 0.004), card('#d9ccb0', [rect(-0.195, 0.03, -0.187, 0.32), rect(-0.155, 0.03, -0.147, 0.32), rect(0.39, 0.03, 0.398, 0.18)], 0.01, 0, { thick: 0.002 }),
        card('#8a5f3c', [rect(0.56, 0.0, 0.88, 0.2)], 0), card('#a8764a', [rect(0.575, 0.02, 0.715, 0.18), rect(0.725, 0.02, 0.865, 0.18), rect(0.55, 0.19, 0.89, 0.212)], 0.006),
        card('#3a3436', [soft([[0.6, 0.214], [0.59, 0.3], [0.6, 0.4], [0.72, 0.412], [0.84, 0.4], [0.85, 0.3], [0.84, 0.214]], 3)], 0.004), card('#8fb0b8', [soft([[0.625, 0.235], [0.62, 0.31], [0.627, 0.38], [0.7, 0.388], [0.768, 0.38], [0.773, 0.31], [0.768, 0.235], [0.7, 0.228]], 3)], 0.011), card('#c8dcdc', [[[0.64, 0.33], [0.66, 0.37], [0.7, 0.374], [0.65, 0.29]]], 0.018, 0, { thick: 0.0015 }), card('#c9973f', [0.36, 0.33, 0.3].map((y) => circle(0.81, y, 0.011, 8)), 0.011),
      ]),
      stand(-0.2, [
        // Dust that has not come down yet.
        ...[[-0.2, 0.09, 0.13], [0.1, 0.12, 0.17], [0.4, 0.08, 0.13], [-0.03, 0.26, 0.1], [0.27, 0.3, 0.11]].map(([x, y, r], n): Card => ({ ...card(n > 2 ? '#e2d5c0' : '#d3c3aa', [puff(x, y, r)], 0.004 + n * 0.0065, 0.3, { part: `dust${n}`, thick: 0.003, move: { how: 'drift', far: 0.02, takes: 5 + n, after: n } }) })),
      ]),
      stand(0.46, [
        // Bricks, planks and the electric fire that stood before the boards.
        card(brick, [chunk(-0.86, 0.03, 0.045, 0.1), chunk(-0.76, 0.028, 0.042, -0.2), chunk(-0.82, 0.085, 0.04, 0.35), chunk(-0.66, 0.02, 0.03, 0.5), chunk(0.88, 0.03, 0.042, -0.1), chunk(0.78, 0.025, 0.036, 0.25)], 0), card(shift(brick, 0.1), [chunk(-0.7, 0.075, 0.032, -0.4), chunk(-0.91, 0.075, 0.028, 0.7), chunk(0.84, 0.08, 0.034, 0.3)], 0.007),
        card('#b98a5c', [ribbon([[-0.92, 0.17], [-0.6, 0.05]], 0.034), ribbon([[-0.74, 0.02], [-0.56, 0.12]], 0.028)], 0.012), card('#54331f', [circle(-0.88, 0.155, 0.005, 6), circle(-0.64, 0.066, 0.005, 6), circle(-0.585, 0.107, 0.005, 6)], 0.018, 0, { thick: 0.0015 }),
        card('#c3bcae', [[[0.54, 0.0], [0.74, 0.0], [0.75, 0.13], [0.55, 0.15]]], 0.004), card('#3a3436', [[[0.555, 0.02], [0.725, 0.018], [0.733, 0.108], [0.563, 0.128]]], 0.01), card('#d9693a', [[[0.565, 0.045], [0.72, 0.043], [0.721, 0.054], [0.566, 0.057]], [[0.568, 0.085], [0.723, 0.076], [0.724, 0.087], [0.569, 0.097]]], 0.016, 0, { thick: 0.002 }),
      ]),
    ],
    ground: { ...k.floor('#c79a86'), flat: [k.laid(k.veil(0.05), many(30, (n) => rect(-0.955, -0.7 + n * 0.048, 0.955, -0.7 + n * 0.048 + 0.012))), k.laid('#eadfcaaa', [soft([[-0.4, -0.4], [-0.5, -0.1], [-0.3, 0.16], [0.05, 0.3], [0.42, 0.18], [0.62, -0.1], [0.5, -0.4]], 5)]), k.laid('#f3ebdaaa', [soft([[-0.2, -0.4], [-0.27, -0.12], [0.02, 0.1], [0.32, 0.0], [0.42, -0.4]], 5)]), k.laid(brick, many(16, () => { const [x, z] = [between(d, -0.45, 0.6), between(d, -0.3, 0.42)]; return chunk(x, z, between(d, 0.012, 0.03), between(d, 0, 3)); })), k.laid('#8a7a68', many(22, () => circle(between(d, -0.6, 0.7), between(d, -0.3, 0.5), between(d, 0.005, 0.011), 5)))] },
    rows: k.rows(0.62),
    fire: k.burning([0.12, 0.35, -0.1], 0.5, '#e8e0a8'),
  };
});

/* ---- Where every clock is right ---- */

const clockShop = room('in the shop or the workshop of a clockmaker: a wall full of clocks that all show the same time, tall ones with pendulums, a cuckoo, a workbench with cogs and small tools, a lamp, a window with the street behind it; watchmakers, time, an order for a strange clock (Thief of Time, Hugo Cabret); for the works inside a clock take "clock"', (k) => {
  const { d, card } = k;
  const wall = pick(d, ['#3f5f5c', '#5a4a5f', '#4f5f42']);
  const wood = '#7a4f30';
  const dark = '#4a2f20';
  const brass = '#d3a243';
  const window = rect(0.4, 0.34, 0.74, 0.8);
  const at = between(d, 0, 12); // the hour, and it is the same on every one of them
  const cards: Record<string, Shape[]> = { case: [], dark: [], face: [], ink: [], brass: [], rim: [] };
  /** A face with its hours and hands, all at the same time. */
  const face = (x: number, y: number, r: number) => {
    cards.face.push(circle(x, y, r, 26));
    cards.rim.push({ ring: circle(x, y, r * 1.16, 26), holes: [circle(x, y, r * 0.97, 26)] });
    const hand = (turn: number, long: number, wide: number): Ring => { const a = Math.PI / 2 - turn * Math.PI * 2; return beam([x - Math.cos(a) * r * 0.12, y - Math.sin(a) * r * 0.12], [x + Math.cos(a) * r * long, y + Math.sin(a) * r * long], r * wide); };
    cards.ink.push(hand(at / 12, 0.5, 0.13), hand(at % 1, 0.78, 0.085), ...many(12, (n) => { const a = (n / 12) * Math.PI * 2; return beam([x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78], [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9], r * (n % 3 ? 0.05 : 0.1)); }));
  };
  const swing: Card[] = [];
  const pendulum = (x: number, y: number, long: number, r: number, lift: number, n: number) => swing.push(card(brass, [box(x, y - long, 0.006, long), circle(x, y - long, r, 16)], lift, 0.04, { part: `bob${n}`, thick: 0.003, move: { how: 'rock', far: 0.16, takes: 2, about: [x, y] } }));
  // On the wall behind: round ones, a cuckoo, one with a little roof, one of black marble on the shelf.
  for (const [x, y, r] of [[-0.8, 0.83, 0.062], [-0.57, 0.86, 0.05], [-0.36, 0.8, 0.075], [0.16, 0.85, 0.055], [-0.7, 0.62, 0.048]] as const) { cards.case.push(circle(x, y, r * 1.34, 28)); face(x, y, r); }
  const cuckoo = [-0.1, 0.72] as const;
  cards.case.push([[cuckoo[0] - 0.085, cuckoo[1] - 0.07], [cuckoo[0] + 0.085, cuckoo[1] - 0.07], [cuckoo[0] + 0.085, cuckoo[1] + 0.085], [cuckoo[0], cuckoo[1] + 0.17], [cuckoo[0] - 0.085, cuckoo[1] + 0.085]]);
  cards.dark.push([[cuckoo[0] - 0.12, cuckoo[1] + 0.06], [cuckoo[0], cuckoo[1] + 0.195], [cuckoo[0] + 0.12, cuckoo[1] + 0.06], [cuckoo[0] + 0.105, cuckoo[1] + 0.042], [cuckoo[0], cuckoo[1] + 0.16], [cuckoo[0] - 0.105, cuckoo[1] + 0.042]], arch(cuckoo[0], cuckoo[1] + 0.075, 0.038, 0.05), ...two.map((s) => leaf(cuckoo[0], cuckoo[1] - 0.07, 0.09, s > 0 ? -0.35 : Math.PI + 0.35, 0.3)));
  face(cuckoo[0], cuckoo[1], 0.052);
  pendulum(cuckoo[0], cuckoo[1] - 0.075, 0.12, 0.018, 0.016, 0);
  for (const [n, x] of [cuckoo[0] - 0.045, cuckoo[0] + 0.045].entries()) cards.brass.push(box(x, cuckoo[1] - 0.3 + n * 0.07, 0.003, 0.22 - n * 0.07), soft([[x - 0.012, cuckoo[1] - 0.31 + n * 0.07], [x + 0.012, cuckoo[1] - 0.31 + n * 0.07], [x + 0.008, cuckoo[1] - 0.26 + n * 0.07], [x - 0.008, cuckoo[1] - 0.26 + n * 0.07]], 2));
  const wide = [-0.44, 0.47] as const;
  cards.case.push([[wide[0] - 0.12, wide[1]], [wide[0] + 0.12, wide[1]], [wide[0] + 0.105, wide[1] + 0.05], ...line(10, (t) => [wide[0] + 0.07 * Math.cos(t * Math.PI), wide[1] + 0.05 + 0.1 * Math.sin(t * Math.PI)] as [number, number]), [wide[0] - 0.105, wide[1] + 0.05]]);
  face(wide[0], wide[1] + 0.075, 0.046);
  cards.case.push(turned(0.15, 0.47, [[0.06, 0], [0.05, 0.02], [0.046, 0.12], [0.06, 0.13], [0.001, 0.18]]));
  face(0.15, 0.545, 0.036);
  // Tall ones stand along the wall.
  const tall = (x: number, high: number, w: number, n: number) => {
    cards.case.push(rect(x - w * 0.62, 0, x + w * 0.62, high * 0.24), { ring: rect(x - w * 0.42, high * 0.22, x + w * 0.42, high * 0.74), holes: [rect(x - w * 0.26, high * 0.29, x + w * 0.26, high * 0.69)] }, [[x - w * 0.58, high * 0.73], [x + w * 0.58, high * 0.73], [x + w * 0.58, high * 0.95], [x + w * 0.3, high * 0.965], [x, high * 1.03], [x - w * 0.3, high * 0.965], [x - w * 0.58, high * 0.95]]);
    cards.dark.push(rect(x - w * 0.66, high * 0.225, x + w * 0.66, high * 0.25), rect(x - w * 0.64, high * 0.715, x + w * 0.64, high * 0.74), rect(x - w * 0.68, 0, x + w * 0.68, high * 0.03));
    cards.brass.push(...two.map((s) => turned(x + s * w * 0.5, high * 0.955, [[0.004, 0], [0.012, 0.014], [0.001, 0.045]], 1, 2)));
    face(x, high * 0.845, w * 0.4);
    pendulum(x, high * 0.7, high * 0.3, w * 0.17, 0.004, n);
  };
  tall(-0.8, 0.52, 0.15, 1);
  tall(0.86, 0.66, 0.13, 2);
  const cog = (x: number, y: number, r: number, teeth: number): Shape => ({ ring: line(teeth * 4, (t, n) => { const a = t * Math.PI * 2; const q = r * (n % 4 < 2 ? 1 : 0.8); return [x + q * Math.cos(a), y + q * Math.sin(a)] as [number, number]; }).slice(0, -1), holes: [circle(x, y, r * 0.24, 12), ...many(4, (n) => { const a = (n / 4) * Math.PI * 2 + 0.4; return circle(x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a), r * 0.17, 10); })] });
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.57, 0.7]], land: 'town', from: 0.36 })),
      stand(-0.5, [
        ...k.wall({ high: 1.06, colour: wall, holes: [window], pattern: 'stripes', edge: '#e8d6ac', far: 0.1 }), ...k.panelling(0.27, wood),
        card(wood, [frame(window, 3, 4, 0.01, 0.028), box(0.57, 0.3, 0.42, 0.024)], 0.014, 0.05), card(dark, [rect(-0.62, 0.435, 0.3, 0.46), ...[-0.55, -0.16, 0.24].map((x): Ring => [[x - 0.012, 0.435], [x + 0.012, 0.435], [x + 0.006, 0.375], [x - 0.006, 0.375]])], 0.02, 0.05),
        ...swing.map((c, n) => ({ ...c, lift: 0.0265 + n * 0.0005 })), card('#33262a', [rect(-0.85, 0.12, -0.75, 0.38), rect(0.815, 0.16, 0.905, 0.48)], 0.0195, 0.05),
        card(wood, cards.case, 0.033, 0.03), card(dark, cards.dark, 0.0395, 0.03), card('#f6ecd2', cards.face, 0.0405, 0.01, { tone: { ...k.mood.tone('#f6ecd2', 0.01), glow: 0.35 } }), card(brass, [...cards.rim, ...cards.brass], 0.047, 0.02), card('#2f2830', cards.ink, 0.0475, 0, { thick: 0.0015 }),
      ]),
      stand(-0.32, [
        // The bench where he works: a vice, a lamp, wheels of brass, one clock that is still open.
        card(dark, [rect(-0.3, 0, -0.27, 0.2), rect(0.27, 0, 0.3, 0.2), rect(-0.28, 0.05, 0.28, 0.07)], 0), card(wood, [rect(-0.33, 0.19, 0.33, 0.222), rect(-0.28, 0.14, 0.28, 0.19)], 0.006), card(brass, [-0.17, 0, 0.17].map((x) => circle(x, 0.166, 0.008, 8)), 0.013),
        card(brass, [cog(-0.05, 0.275, 0.05, 12), cog(0.028, 0.258, 0.034, 10), cog(-0.13, 0.248, 0.026, 9)], 0.008), card('#b87a3a', [cog(0.09, 0.246, 0.024, 9), circle(-0.05, 0.275, 0.011, 9)], 0.014),
        card('#2f4a46', [turned(0.22, 0.222, [[0.035, 0], [0.03, 0.012], [0.005, 0.018], [0.005, 0.1]])], 0.008), k.glows('#e8c25a', [turned(0.215, 0.315, [[0.055, 0], [0.026, 0.05], [0.01, 0.056]])], 0.0145, [0.215, 0.31, 0.7, 0.5], { always: k.mood.dark > 0.1 }),
      ]),
      stand(0.46, [
        card(wood, [rect(-0.93, 0, -0.62, 0.075), rect(-0.95, 0.072, -0.6, 0.088)], 0), card(brass, [cog(-0.83, 0.135, 0.05, 12), cog(-0.735, 0.12, 0.034, 10)], 0.004), card('#b87a3a', [cog(-0.78, 0.125, 0.04, 11)], 0.011), card(dark, [rect(-0.9, 0.02, -0.79, 0.055), rect(-0.76, 0.02, -0.65, 0.055)], 0.006), card('#c3ccd2', [ribbon([[-0.675, 0.09], [-0.64, 0.15]], 0.007), ribbon([[-0.655, 0.09], [-0.655, 0.16]], 0.005)], 0.004),
        // A mantel clock under a dome of glass.
        card(dark, [rect(0.62, 0, 0.9, 0.05)], 0), card('#e8dcc0', [turned(0.76, 0.05, [[0.062, 0], [0.06, 0.018]])], 0.006), card(brass, [turned(0.76, 0.068, [[0.03, 0], [0.012, 0.014], [0.012, 0.05]]), { ring: circle(0.76, 0.155, 0.042, 22), holes: [circle(0.76, 0.155, 0.034, 20)] }], 0.012), card('#f6ecd2', [circle(0.76, 0.155, 0.034, 20)], 0.006), card('#2f2830', [beam([0.76, 0.155], [0.76 + 0.018 * Math.sin((at / 12) * 6.283), 0.155 + 0.018 * Math.cos((at / 12) * 6.283)], 0.005), beam([0.76, 0.155], [0.76 + 0.028 * Math.sin((at % 1) * 6.283), 0.155 + 0.028 * Math.cos((at % 1) * 6.283)], 0.0035)], 0.0125, 0, { thick: 0.0015 }), { ...card('#cfe4e8', [{ ring: turned(0.76, 0.068, [[0.066, 0], [0.066, 0.1], [0.045, 0.15], [0.001, 0.17]], 1, 3), holes: [turned(0.76, 0.074, [[0.061, 0], [0.061, 0.094], [0.041, 0.141], [0.001, 0.159]], 1, 3)] }], 0.019, 0, { thick: 0.002 }) },
      ]),
    ],
    ground: k.ground('#a9754c', 'planks', { on: k.round({ wide: 0.42, deep: 0.27, field: '#7a2f34', border: '#33504e', accent: '#d3a243' }) }),
    rows: k.rows(0.66),
    fire: k.burning([0.1, 0.55, 0], 0.6),
  };
});

/* ---- A labyrinth of books ---- */

/** Bookcases to the roof, with passages under them, stairs up and bridges across. Above is a dome of glass, or the rock out of which it was cut. */
const labyrinth = (cut: 'glass' | 'rock') => (k: Parameters<Parameters<typeof room>[1]>[0]) => {
  const { d, card } = k;
  const rock = cut === 'rock';
  const wood = rock ? '#7d6a5c' : pick(d, ['#7a5233', '#6a4a36']);
  const [stone, trim] = rock ? ['#8f7a6c', '#b59c88'] : ['#c9ab7c', '#ead3a2'];
  const spines = rock ? ['#8a5a44', '#5f6f86', '#a8864f', '#6f5a6a', '#4f6a66', '#c9b48c'] : undefined;
  const passage = (x: number, y: number, w: number, h: number) => pointed(x, y, w, h);
  const doors = [passage(-0.42, 0.0, 0.17, 0.34), passage(0, 0.0, 0.2, 0.4), passage(0.42, 0.0, 0.17, 0.34)];
  const upper = [passage(-0.22, 0.56, 0.12, 0.24), passage(0.22, 0.56, 0.12, 0.24)];
  const top: High = (x) => (rock ? 1.12 - 0.2 * Math.abs(x) ** 2 + 0.03 * Math.sin(x * 13) + 0.016 * Math.sin(x * 29) : 0.86);
  const steps = (from: Spot, to: Spot, n: number): Ring => { const [a, b] = [(to[0] - from[0]) / n, (to[1] - from[1]) / n]; const up: Spot[] = count(n, (m) => [[from[0] + a * m, from[1] + b * (m + 1)], [from[0] + a * (m + 1), from[1] + b * (m + 1)]] as Spot[]).flat(); return [from, ...up, [to[0], to[1] - 0.055], [from[0] + a * 0.9, from[1]]]; };
  const rail = (from: Spot, to: Spot, n: number): Shape[] => [beam([from[0], from[1] + 0.09], [to[0], to[1] + 0.09], 0.009), ...count(n + 1, (m) => { const [x, y] = [mix(from[0], to[0], m / n), mix(from[1], to[1], m / n)]; return box(x, y, 0.005, 0.09); })];
  const globe = rock ? '#bfe0ff' : '#ffd98a';
  const lampAt: Spot[] = [[-0.62, 0.52], [0.62, 0.52], [-0.12, 0.5], [0.12, 0.5]];
  return {
    layers: [
      stand(-0.6, rock ? [card('#4a3c3a', [rect(-HALF, 0, HALF, 1)], 0)] : [
        ...k.outside({ sun: [[0.12, 1.02]], land: 'none', high: 1.2 }).map((c) => ({ ...c, shapes: c.shapes.map(({ ring }) => ({ ring: ring.length === 4 ? ([[-HALF, 0], [HALF, 0], ...line(40, (t) => { const u = 1 - 2 * t; return [u * 0.925, 0.86 + 0.34 * Math.sqrt(1 - u * u)] as [number, number]; })] as Ring) : ring })) })),
        // The dome: ribs that run together, and rings of glass.
        card('#6a5a4a', [...many(9, (n) => { const u = (n - 4) / 4; return ribbon(flow([[u * 0.92, 0.84], [u * 0.74, 1.02], [u * 0.36, 1.16], [0, 1.2]], 5), 0.012, 0.006); }), ribbon(line(24, (t) => { const u = 2 * t - 1; return [u * 0.93, 0.85 + 0.0 * u] as [number, number]; }), 0.03), ribbon(line(24, (t) => { const u = 2 * t - 1; return [u * 0.72, 1.035 + 0.02 * (1 - u * u)] as [number, number]; }), 0.008), ribbon(line(24, (t) => { const u = 2 * t - 1; return [u * 0.4, 1.135 + 0.02 * (1 - u * u)] as [number, number]; }), 0.007)], 0.055, 0.1),
      ]),
      stand(-0.5, [
        ...k.wall({ high: top, colour: stone, holes: [...doors, ...upper], pattern: rock ? 'none' : 'blocks', far: 0.2 }),
        ...(rock ? [card(shift(stone, -0.08), [band((x) => top(x) - 0.06 - 0.03 * Math.sin(x * 9), 0, 0.02), ribbon(flow([[-0.9, 0.98], [-0.5, 1.03], [0, 1.0], [0.4, 1.04], [0.9, 0.96]], 6), 0.012)], 0.006, 0.2, { thick: 0.002 })] : [card(trim, [band(top, -0.03, 0.012)], 0.012, 0.15)]),
        card(trim, [...doors, ...upper].map((w) => ({ ring: grown(w, 0.018), holes: [w] })), 0.012, 0.15),
        ...k.books([[-0.9, 0.0, -0.53, 0.42, 5], [-0.31, 0.0, -0.13, 0.42, 5], [0.13, 0.0, 0.31, 0.42, 5], [0.53, 0.0, 0.9, 0.42, 5], [-0.9, 0.53, -0.32, 0.8, 3], [-0.12, 0.53, 0.12, 0.8, 3], [0.32, 0.53, 0.9, 0.8, 3]], 0.014, wood, 0.18, spines),
      ]),
      // What lies behind the passages: more books, and a light somewhere.
      stand(-0.56, [card('#2f2430', [rect(-0.6, 0, 0.6, 0.85)], 0), k.glows(globe, [circle(-0.42, 0.16, 0.017, 12), circle(0.02, 0.2, 0.02, 12), circle(0.42, 0.14, 0.016, 12), circle(0.22, 0.66, 0.014, 12)], 0.006, [0, 0.2, 1.2, 0.3, globe], { always: true })]),
      stand(-0.42, [
        // The gallery, half way up.
        card(shift(wood, -0.06), [rect(-HALF, 0.47, HALF, 0.505)], 0, 0.12), card(shift(wood, 0.05), [rect(-HALF, 0.5, HALF, 0.512), ...many(13, (n): Ring => { const x = -0.84 + n * 0.14; return [[x - 0.01, 0.47], [x + 0.01, 0.47], [x + 0.004, 0.44], [x - 0.004, 0.44]]; })], 0.007, 0.1), card(trim, rail([-0.92, 0.512], [0.92, 0.512], 46), 0.012, 0.08, { thick: 0.003 }),
        k.glows(globe, lampAt.map(([x, y]) => circle(x, y - 0.075, 0.018, 14)), 0.012, [0, 0.45, 1.6, 0.3, globe], { always: true, part: 'globes' }), card(IRON, lampAt.map(([x, y]) => box(x, y - 0.058, 0.004, 0.035)), 0.006),
      ]),
      stand(-0.31, [
        // A stair up to it on one side, and beyond it one that goes who knows where.
        card(shift(wood, -0.04), [steps([-0.88, 0], [-0.42, 0.5], 13)], 0, 0.06), card(shift(wood, 0.1), count(13, (n) => box(-0.88 + (n + 0.5) * (0.46 / 13), (n + 1) * (0.5 / 13) - 0.006, 0.46 / 13 + 0.004, 0.009)), 0.006, 0.05), card(IRON, rail([-0.87, 0.03], [-0.42, 0.51], 13), 0.011, 0.04, { thick: 0.003 }),
        card(shift(wood, -0.02), [steps([0.9, 0.14], [0.52, 0.5], 10)], 0, 0.06), card(IRON, rail([0.9, 0.16], [0.52, 0.51], 10), 0.011, 0.04, { thick: 0.003 }),
        // One more, that starts on the gallery and crosses over to somewhere higher.
        card(shift(wood, 0.02), [steps([-0.4, 0.51], [0.12, 0.8], 12), rect(0.1, 0.752, 0.62, 0.8)], 0.0005, 0.06), card(shift(wood, 0.12), [...count(12, (n) => box(-0.4 + (n + 0.5) * (0.52 / 12), 0.51 + (n + 1) * (0.29 / 12) - 0.006, 0.52 / 12 + 0.004, 0.008)), rect(0.12, 0.794, 0.62, 0.804)], 0.0065, 0.05), card(IRON, [...rail([-0.4, 0.53], [0.12, 0.81], 12), ...rail([0.12, 0.8], [0.62, 0.8], 14)], 0.012, 0.04, { thick: 0.003 }),
      ]),
      stand(-0.2, [
        // Cases that stand free on both sides, taller than anybody.
        ...k.books([[-0.93 + 0.02, 0, -0.7, 0.66, 6], [0.7, 0, 0.91, 0.72, 7]], 0, shift(wood, 0.03), 0, spines),
        card('#c79a5c', [ribbon([[0.6, 0], [0.69, 0.62]], 0.012), ribbon([[0.655, 0], [0.735, 0.62]], 0.012), ...many(9, (n) => beam([0.6 + 0.09 * ((n + 0.7) / 10), 0.62 * ((n + 0.7) / 10)], [0.655 + 0.08 * ((n + 0.7) / 10), 0.62 * ((n + 0.7) / 10)], 0.009))], 0.04, 0),
      ]),
      stand(0.46, [
        ...[[-0.8, 5], [-0.65, 3], [0.82, 4]].flatMap(([x, n], s) => many(n, (m) => card(['#a8402f', '#2f5f73', '#c99a45', '#58734c', '#6d4a6a'][(m + s * 2) % 5], [rect(x - 0.062 + (m % 3) * 0.007, m * 0.027, x + 0.058 - (m % 2) * 0.012, m * 0.027 + 0.024)], 0.002 + m * 0.0004, 0, { part: `heap${s}` }))),
        card('#f1e4c6', [[-0.8, 5], [-0.65, 3], [0.82, 4]].flatMap(([x, n]) => many(n, (m) => rect(x + 0.02, m * 0.027 + 0.005, x + 0.056 - (m % 2) * 0.012, m * 0.027 + 0.019))), 0.0085, 0, { thick: 0.0015 }),
        card(IRON, [turned(0.67, 0, [[0.026, 0], [0.026, 0.01], [0.022, 0.012]]), box(0.67, 0.075, 0.044, 0.008), { ring: circle(0.67, 0.098, 0.018, 14), holes: [circle(0.67, 0.098, 0.013, 12)] }, box(0.65, 0.01, 0.004, 0.07), box(0.69, 0.01, 0.004, 0.07)], 0.008), k.glows(globe, [rect(0.652, 0.012, 0.688, 0.075)], 0.002, [0.67, 0.05, 0.6, 0.5, globe], { always: true }),
      ]),
    ],
    ground: k.ground(rock ? '#8a7668' : '#b08a5c', 'flags', { on: [k.laid(rock ? '#cfe6ff24' : '#ffe6a830', [soft([[-0.2, -0.45], [0.2, -0.45], [0.42, 0.5], [-0.42, 0.5]], 3)])] }),
    rows: { ...k.rows(0.6), back: { ...k.rows(0.6).back!, on: () => 0 } },
    fire: k.burning([0, 0.6, 0.05], 0.7, rock ? '#dcebff' : '#ffce8a'),
  };
};
const bookLabyrinth = room('in a labyrinth of books: cases up to the roof, passages under them, stairs and galleries that cross each other, a dome of glass through which light falls; the Cemetery of Forgotten Books (The Shadow of the Wind), The Name of the Rose, a library without end, a book that waits for somebody', labyrinth('glass'));
const rockLibrary = room('in a library cut out of the rock: galleries of books up to a vault of bare stone, passages, stairs, lamps like stars and no window anywhere; a scholar and her pupil, a secret that is looked up, the Palanaeum (The Way of Kings), dwarfs, monks, a library under a city', labyrinth('rock'));

/* ---- The window at which somebody taps ---- */

const nightWindow: Place = room('in an old bedroom by one large window with small panes, one of them broken, and the weather outside: a bed of oak, panelling, a candle, a chest; a ghost at the window (Wuthering Heights), Peter Pan, a vampire, a lover, somebody who taps on the glass. Somebody far stands outside, behind the window', (k) => {
  const { d, card, mood } = k;
  const oak = '#6f4a30';
  const deep = shift(oak, -0.13);
  const pale = shift(oak, 0.08);
  // So low that somebody can put an arm out.
  const window = rect(-0.27, 0.17, 0.27, 0.78);
  const at = ([x, y]: readonly [number, number]): Spot => [x + 0.04, y - 0.22];
  const snow = mood.weather === 'snow';
  const top: High = () => 1.1;
  const gap: Ring = [[0.03, 0.55], [0.075, 0.535], [0.12, 0.56], [0.127, 0.62], [0.1, 0.655], [0.05, 0.645], [0.02, 0.61]].map((p) => at(p as unknown as Spot));
  const panes = many(3 * 4, (n) => { const [c, r] = [n % 3, Math.floor(n / 3)]; return rect(-0.262 + c * 0.176, 0.178 + r * 0.1505, -0.262 + c * 0.176 + 0.168, 0.178 + r * 0.1505 + 0.1435); });
  const boughs = [flow([[0.5, 0.36], [0.3, 0.52], [0.16, 0.56], [0.02, 0.66]], 5), flow([[0.3, 0.52], [0.22, 0.68], [0.1, 0.78]], 5), flow([[0.16, 0.56], [0.06, 0.52], [-0.02, 0.53]], 4), flow([[0.5, 0.75], [0.3, 0.84], [0.12, 0.88]], 4)].map((q) => q.map(([x, y]): Spot => [x, y - 0.15]));
  return {
    layers: [
      stand(-0.62, k.outside({ sun: [[0.15, 0.69]], half: 0.6, from: 0.24, land: 'hills' })),
      stand(-0.5, [
        ...k.wall({ high: top, colour: pick(d, ['#8a7a68', '#7f7a72', '#8f7a5c']), holes: [window], pattern: 'blocks', far: 0.12 }),
        // Oak all round the window, as in a bed that is built in.
        card(deep, [{ ring: rect(-0.62, 0, 0.62, 1.02), holes: [window] }], 0.01, 0.06), card(oak, [{ ring: rect(-0.6, 0, 0.6, 1.0), holes: [window, ...two.flatMap((s) => [0.06, 0.38, 0.7].map((y) => box(s * 0.45, y, 0.21, y === 0.7 ? 0.24 : 0.27))), box(-0.14, 0.03, 0.23, 0.085), box(0.14, 0.03, 0.23, 0.085), box(0, 0.84, 0.44, 0.1)] }], 0.017, 0.05),
        card(pale, [rect(-0.65, 0.99, 0.65, 1.03), rect(-0.33, 0.135, 0.33, 0.168), ...two.flatMap((s) => [0.06, 0.38, 0.7].map((y) => ({ ring: box(s * 0.45, y + 0.024, 0.165, (y === 0.7 ? 0.24 : 0.27) - 0.048), holes: [box(s * 0.45, y + 0.036, 0.141, (y === 0.7 ? 0.24 : 0.27) - 0.072)] })))], 0.024, 0.04), card('#a8764a', [star(0, 0.965, 0.022, 6, 0.55), ...two.map((s) => star(s * 0.45, 0.965, 0.018, 6, 0.55))], 0.024, 0.03),
        card('#d9cba8', [{ ring: grown(window, 0.02), holes: panes.map((p) => p) }], 0.024, 0.03), { ...card('#dfeef4', [gap].map((r) => ({ ring: grown(r, 0.012), holes: [r] })), 0.0305, 0, { thick: 0.0015 }), tone: { top: '#e8f4f8', glow: 0.5 } }, { ...card('#dfeef4', [[[0.03, 0.55], [-0.02, 0.5]], [[0.12, 0.56], [0.16, 0.51]], [[0.127, 0.62], [0.2, 0.66]], [[0.1, 0.655], [0.12, 0.74]], [[0.02, 0.61], [-0.05, 0.65]]].map(([a, b]) => ribbon([at(a as unknown as Spot), at(b as unknown as Spot)], 0.004, 0.001)), 0.031, 0, { thick: 0.0012 }), tone: { top: '#e8f4f8', glow: 0.5 } },
        ...(snow ? [card('#f4f7fb', [[...line(16, (t) => [-0.262 + 0.524 * t, 0.178 + 0.03 + 0.012 * Math.sin(t * 9)] as [number, number]).reverse(), [-0.262, 0.17], [0.262, 0.17]]], 0.02, 0)] : []),
      ]),
      // The bough that keeps tapping.
      stand(-0.595, [card('#33262a', boughs.map((b) => within(ribbon(b, 0.016, 0.003), [-0.4, 0.15, 0.4, 0.79])), 0.002, 0.1, { part: 'bough', move: { how: 'rock', far: 0.02, takes: 3, about: [0.5, 0.25] } }), ...(snow ? [card('#f4f7fb', [ribbon(boughs[0].slice(2, 12).map(([x, y]) => [x, y + 0.009] as const), 0.006, 0.002)], 0.008, 0, { part: 'bough' })] : [])]),
      stand(-0.36, [
        // A curtain of the bed on each side, on a rail.
        card(IRON, [rect(-0.93, 0.955, -0.62, 0.968), rect(0.62, 0.955, 0.93, 0.968)], 0.012), ...two.flatMap((s) => [card('#7a2f34', [[[s * 0.66, 0.955], [s * 0.93, 0.955], [s * 0.93, 0.0], [s * 0.72, 0.0], [s * 0.735, 0.3], [s * 0.7, 0.62]] as Ring], 0, 0, { part: `bed${s}` }), card('#5a2228', [0.75, 0.81, 0.87].map((x) => ribbon([[s * x, 0.95], [s * (x + 0.012), 0.5], [s * (x + 0.004), 0.01]], 0.01, 0.016)), 0.006, 0, { part: `bed${s}`, thick: 0.003 }), card('#d8a840', [box(s * 0.8, 0.1, 0.24, 0.01), ...many(6, (n) => box(s * (0.71 + n * 0.042), 0.075, 0.006, 0.028))], 0.0115, 0, { part: `bed${s}`, thick: 0.003 })]),
      ]),
      stand(0.46, [
        ...k.trunk(-0.78, 0, 0.27, 0.15, '#7a5a3c', 0), card(oak, [rect(0.66, 0, 0.9, 0.015), rect(0.68, 0.015, 0.7, 0.1), rect(0.86, 0.015, 0.88, 0.1), rect(0.64, 0.1, 0.92, 0.118)], 0), card('#8f3a34', [rect(0.69, 0.118, 0.8, 0.14)], 0.004), card('#33504e', [rect(0.7, 0.14, 0.79, 0.158)], 0.004), ...k.candles([[0.85, 0.118, 0.06]], 0.008, 0.7, 0.55),
      ]),
    ],
    ground: k.ground('#7d5a40', 'planks', { on: k.persian({ wide: 0.45, deep: 0.22, field: '#5a2f34', border: '#33454e', accent: '#c98a3a' }) }),
    rows: { ...k.rows(0.68), middle: { z: -0.575, on: () => 0.142, far: 0.05, tall: 0.34, clear: [-0.29, 0.1] } },
    fire: k.burning([0.55, 0.4, 0.2], 0.75),
  };
});

/* ---- In an old farmhouse ---- */

const farmhouse = room('in the kitchen or the great room of an old farmhouse: a wide open hearth with a kettle on its chain, black beams with hams and herbs, a dresser full of pewter, a settle with a high back, flagstones, a small deep window; Wuthering Heights, Hardy, the Brontës, Scotland, a stranger who comes in from the rain, long before there were taps and stoves', (k) => {
  const { d, card } = k;
  const lime = pick(d, ['#d9c39a', '#cfbfa2', '#dcc8a8']);
  const oak = '#5f3f2a';
  const stone = '#94877a';
  const pewter = '#b4bcc0';
  const window = rect(0.52, 0.42, 0.72, 0.66);
  const hearth = -0.08;
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.62, 0.58]], from: 0.42, half: 0.86 })),
      stand(-0.5, [
        ...k.wall({ high: 1.0, colour: lime, holes: [window], pattern: 'none', far: 0.12 }), card(shift(lime, -0.06), many(9, () => bush(d, between(d, -0.88, 0.88), between(d, 0.1, 0.9), between(d, 0.03, 0.06), 6, 0.6)).filter((r) => { const [l, b, q, t] = bounds(r); return q < 0.46 || l > 0.78 || b > 0.72 || t < 0.36; }), 0.004, 0.14, { thick: 0.004 }),
        card(shift(stone, 0.08), [{ ring: grown(window, 0.035), holes: [window] }, box(0.62, 0.372, 0.32, 0.022)], 0.01, 0.06), card(IRON, [box(0.62, 0.42, 0.007, 0.24), box(0.62, 0.5, 0.2, 0.006), box(0.62, 0.58, 0.2, 0.006), box(0.57, 0.42, 0.004, 0.24), box(0.67, 0.42, 0.004, 0.24)], 0.004, 0.06),
        ...k.panelling(0.0, oak).slice(0, 0),
      ]),
      stand(-0.42, [
        // The hearth: one could stand in it. A kettle hangs over the fire, and guns over the shelf.
        card('#231b1c', [rect(hearth - 0.24, 0, hearth + 0.24, 0.46)], 0), ...k.fire(hearth, 0.03, 0.3, 0.26, 0.008), card('#4a3226', [ribbon([[hearth - 0.14, 0.02], [hearth + 0.13, 0.05]], 0.034), ribbon([[hearth - 0.12, 0.055], [hearth + 0.14, 0.018]], 0.034)], 0.026),
        card(IRON, [box(hearth, 0.29, 0.007, 0.17), { ring: circle(hearth, 0.235, 0.06, 18, 0.95), holes: [circle(hearth, 0.24, 0.05, 16, 0.95)] }, soft([[hearth - 0.072, 0.235], [hearth - 0.066, 0.165], [hearth, 0.145], [hearth + 0.066, 0.165], [hearth + 0.072, 0.235]], 3), box(hearth, 0.232, 0.15, 0.011)], 0.031, 0, { part: 'kettle' }),
        card(stone, [{ ring: [[hearth - 0.34, 0], [hearth + 0.34, 0], [hearth + 0.33, 0.56], [hearth + 0.24, 0.94], [hearth - 0.24, 0.94], [hearth - 0.33, 0.56]], holes: [[[hearth - 0.24, 0.003], [hearth + 0.24, 0.003], [hearth + 0.24, 0.36], [hearth + 0.14, 0.42], [hearth - 0.14, 0.42], [hearth - 0.24, 0.36]]] }], 0.034),
        card(shift(stone, -0.05), [...two.flatMap((s) => many(5, (n) => box(hearth + s * 0.29, 0.02 + n * 0.076, n % 2 ? 0.075 : 0.055, 0.062))), ...many(7, (n) => box(hearth - 0.2 + (n % 4) * 0.13 + (n > 3 ? 0.06 : 0), 0.64 + Math.floor(n / 4) * 0.1, 0.1, 0.07))], 0.041, 0, { thick: 0.004 }), card(oak, [box(hearth, 0.45, 0.74, 0.055)], 0.046), card(shift(oak, 0.1), [box(hearth, 0.498, 0.77, 0.014)], 0.053),
        card('#8a5a3c', [ribbon([[hearth - 0.2, 0.6], [hearth + 0.16, 0.625]], 0.014, 0.008), ribbon([[hearth - 0.19, 0.6], [hearth - 0.24, 0.585]], 0.028, 0.03), ribbon([[hearth + 0.2, 0.67], [hearth - 0.16, 0.695]], 0.014, 0.008), ribbon([[hearth + 0.19, 0.67], [hearth + 0.24, 0.655]], 0.028, 0.03)], 0.046), card('#c9973f', [[-0.13, 0], [0.13, 0]].map(([x]) => turned(hearth + x * 2, 0.512, [[0.02, 0], [0.007, 0.01], [0.006, 0.05], [0.013, 0.056]])), 0.05), card('#e8d9b8', [turned(hearth, 0.512, [[0.02, 0], [0.028, 0.02], [0.02, 0.05]], 1, 2)], 0.05),
      ]),
      stand(-0.34, [
        // The dresser with plates and jugs, up to the ceiling.
        card(shift(oak, -0.05), [rect(0.5, 0, 0.92, 0.3), rect(0.52, 0.3, 0.9, 0.36)], 0), card(oak, [rect(0.48, 0.29, 0.93, 0.32), rect(0.52, 0.03, 0.7, 0.26), rect(0.72, 0.03, 0.9, 0.26)], 0.007), card('#c9973f', [circle(0.69, 0.15, 0.007, 8), circle(0.73, 0.15, 0.007, 8)], 0.013),
        card(pewter, [...[0.55, 0.65, 0.75, 0.85].map((x) => circle(x, 0.37, 0.042, 20)), turned(0.6, 0.32, [[0.02, 0], [0.026, 0.02], [0.016, 0.055], [0.02, 0.066]], 1, 2), turned(0.8, 0.32, [[0.02, 0], [0.026, 0.02], [0.016, 0.055], [0.02, 0.066]], 1, 2)], 0.012), card(shift(pewter, -0.09), [0.55, 0.65, 0.75, 0.85].map((x) => ({ ring: circle(x, 0.37, 0.03, 18), holes: [circle(x, 0.37, 0.026, 18)] })), 0.018, 0, { thick: 0.0015 }),
        // The settle: a bench with a back that keeps the draught off.
        card(oak, [[[-0.9, 0], [-0.52, 0], [-0.52, 0.44], [-0.55, 0.47], [-0.87, 0.47], [-0.9, 0.44]]], 0), card(shift(oak, 0.07), [...many(3, (n) => box(-0.82 + n * 0.115, 0.23, 0.095, 0.2)), rect(-0.92, 0.15, -0.5, 0.18)], 0.007), card(shift(oak, -0.06), [rect(-0.88, 0.02, -0.54, 0.14)], 0.007), card('#8f3a34', [soft([[-0.86, 0.18], [-0.86, 0.21], [-0.7, 0.215], [-0.56, 0.21], [-0.56, 0.18]], 3)], 0.012),
      ]),
      stand(-0.2, [
        card(oak, [rect(-HALF, 0.88, HALF, 0.95), ...[-0.66, -0.22, 0.22, 0.66].map((x): Ring => [[x - 0.03, 0.95], [x + 0.03, 0.95], [x + 0.042, 1.02], [x - 0.042, 1.02]])], 0), card(shift(oak, -0.08), [ribbon([[-0.9, 0.9], [-0.3, 0.895]], 0.006), ribbon([[0.1, 0.92], [0.85, 0.918]], 0.006)], 0.0065, 0, { thick: 0.002 }),
        // What hangs from the beams: hams, onions, bunches of herbs.
        card('#b0653f', [-0.6, 0.44].map((x) => soft([[x, 0.88], [x + 0.034, 0.8], [x + 0.045, 0.73], [x, 0.69], [x - 0.045, 0.73], [x - 0.034, 0.8]], 3)), 0.006, 0, { part: 'hams' }), card('#e6c9a0', [-0.6, 0.44].map((x) => soft([[x - 0.038, 0.73], [x, 0.7], [x + 0.038, 0.73], [x, 0.745]], 3)), 0.012, 0, { part: 'hams' }),
        card('#7f9a5a', [-0.42, 0.62].flatMap((x) => many(6, (n) => leaf(x, 0.88, 0.13, -Math.PI / 2 + (n - 2.5) * 0.2, 0.18))), 0.006), card('#d9a85a', many(7, (n) => circle(0.28 + (n % 2 ? 0.012 : -0.012), 0.86 - n * 0.021, 0.016, 10)), 0.006),
      ]),
      stand(0.46, [
        card('#a9743f', [turned(-0.8, 0, [[0.062, 0], [0.07, 0.05], [0.075, 0.12]], 1, 2)], 0), card(shift(oak, 0.02), [box(-0.8, 0.03, 0.137, 0.01), box(-0.8, 0.09, 0.148, 0.01)], 0.006), card('#f3ecd9', [turned(-0.8, 0.112, [[0.066, 0], [0.066, 0.01]])], 0.004), card('#7a5a3c', [ribbon([[-0.79, 0.12], [-0.72, 0.24]], 0.012)], 0.002),
        card('#8f8a86', [turned(-0.64, 0, [[0.032, 0], [0.042, 0.03], [0.028, 0.07], [0.034, 0.085]], 1, 2)], 0.004),
        card('#c9a06a', [soft([[0.62, 0], [0.6, 0.06], [0.64, 0.1], [0.78, 0.105], [0.9, 0.09], [0.92, 0.04], [0.9, 0]], 4)], 0), card('#a9743f', many(5, (n) => ribbon([[0.62 + n * 0.066, 0.004], [0.64 + n * 0.064, 0.092]], 0.006)), 0.006), card('#7a5233', [ribbon([[0.62, 0.11], [0.76, 0.13]], 0.03), ribbon([[0.76, 0.115], [0.9, 0.12]], 0.028), ribbon([[0.69, 0.135], [0.84, 0.15]], 0.026)], 0.003), card('#d9b582', [circle(0.62, 0.11, 0.0125, 10), circle(0.9, 0.12, 0.0115, 10), circle(0.84, 0.15, 0.011, 10)], 0.009, 0, { thick: 0.002 }),
      ]),
    ],
    ground: k.ground('#a39382', 'flags'),
    rows: k.rows(0.66),
    fire: k.burning([hearth, 0.25, -0.15], 1.1, '#ff9d4a'),
  };
});

/* ---- Inside a stone of a peach ---- */

const peachRoom = room('inside a giant peach: the round room in its stone, with brown walls full of grooves, a lamp that is a glow-worm, small chairs and a sofa, and a tunnel through the orange flesh that drips with juice; James and the Giant Peach, a house for insects', (k) => {
  const { card } = k;
  const nut = '#a8683c';
  const flesh = '#f2a24a';
  const vault: High = (x) => 1.08 * Math.sqrt(Math.max(0.12, 1 - (x / 1.02) ** 2)) ** 0.9;
  const tunnel = circle(-0.36, 0.27, 0.215, 34, 1.12);
  const groove = (x: number, bend: number): Ring => ribbon(flow(many(9, (n) => { const t = n / 8; const y = 0.03 + t * (vault(x * (1 - 0.25 * t)) - 0.09); return [x * (1 - 0.34 * t * t) + bend * 0.03 * Math.sin(t * 9 + x * 20), y] as Spot; }), 4), 0.02, 0.008);
  const grooves = many(12, (n) => -0.85 + n * 0.155).filter((x) => Math.abs(x + 0.36) > 0.29);
  return {
    layers: [
      stand(-0.58, [
        // The tunnel: flesh behind flesh, darker the further one looks.
        card('#e8873a', [circle(-0.36, 0.27, 0.27, 34, 1.12)], 0), card('#d96a34', [{ ring: circle(-0.36, 0.27, 0.23, 30, 1.1), holes: [] }], 0.006), card('#b04f34', [circle(-0.345, 0.28, 0.16, 28, 1.1)], 0.012), card('#6a2f34', [circle(-0.335, 0.29, 0.095, 24, 1.1)], 0.018), { shapes: [{ ring: circle(-0.33, 0.31, 0.045, 18) }], tone: { top: '#d8e2ff', glow: 0.8 }, lift: 0.024 },
      ]),
      stand(-0.5, [
        { ...card(nut, [{ ring: [[-HALF, 0], ...line(56, (t) => { const x = -HALF + 2 * HALF * t; return [x, vault(x)] as [number, number]; }), [HALF, 0]], holes: [tunnel] }], 0, 0.06) },
        card(shift(nut, -0.09), grooves.map((x, n) => groove(x, n % 2 ? 1 : -1)), 0.006, 0.06, { thick: 0.004 }), card(shift(nut, 0.07), grooves.map((x, n) => groove(x + 0.024, n % 2 ? 1 : -1)), 0.0062, 0.05, { thick: 0.003 }),
        card(flesh, [{ ring: circle(-0.36, 0.27, 0.25, 40, 1.12).map(([x, y], n) => [x + 0.012 * Math.sin(n * 2.4), Math.max(0, y + 0.012 * Math.cos(n * 3.1))] as const), holes: [tunnel] }], 0.012, 0.03), card('#ffd08a', [-0.52, -0.46, -0.25, -0.2].map((x, n) => soft([[x - 0.008, 0.46 - (n % 2) * 0.04], [x + 0.008, 0.46 - (n % 2) * 0.04], [x + 0.012, 0.42 - (n % 2) * 0.04], [x, 0.405 - (n % 2) * 0.04], [x - 0.012, 0.42 - (n % 2) * 0.04]], 2)), 0.019, 0, { thick: 0.003 }),
      ]),
      stand(-0.34, [
        // A sofa that somebody carried in, and a cupboard made of a walnut.
        card('#7a2f44', [soft([[0.24, 0.1], [0.2, 0.26], [0.26, 0.37], [0.47, 0.4], [0.68, 0.37], [0.74, 0.26], [0.7, 0.1]], 5)], 0), card('#a8475a', [soft([[0.29, 0.14], [0.27, 0.27], [0.32, 0.33], [0.47, 0.35], [0.62, 0.33], [0.67, 0.27], [0.65, 0.14]], 5)], 0.006), card('#7a2f44', [[0.38, 0.26], [0.47, 0.27], [0.56, 0.26], [0.42, 0.2], [0.52, 0.2]].map(([x, y]) => circle(x, y, 0.009, 8)), 0.012, 0, { thick: 0.002 }), card('#c26a76', [soft([[0.24, 0.1], [0.24, 0.16], [0.47, 0.175], [0.7, 0.16], [0.7, 0.1]], 4), ...two.map((s) => soft([[0.47 + s * 0.22, 0.05], [0.47 + s * 0.21, 0.19], [0.47 + s * 0.255, 0.23], [0.47 + s * 0.3, 0.19], [0.47 + s * 0.29, 0.05]], 4))], 0.013), card('#54331f', [0.26, 0.68].map((x) => turned(x, 0, [[0.01, 0], [0.018, 0.03], [0.012, 0.055]], 1, 2)), 0.004),
      ]),
      stand(-0.2, [
        // The lamp hangs by its tail from the ceiling and shines.
        card('#54331f', [box(0.02, 0.86, 0.006, 0.16)], 0), card('#7fae6a', [soft([[0.02, 0.88], [0.05, 0.84], [0.04, 0.8], [0.0, 0.8], [-0.01, 0.84]], 3)], 0.004, 0, { part: 'glow' }), k.glows('#dff07a', [soft([[0.02, 0.82], [0.065, 0.78], [0.075, 0.71], [0.02, 0.67], [-0.035, 0.71], [-0.025, 0.78]], 4)], 0.0105, [0.02, 0.74, 1.5, 0.6, '#eaff9a'], { always: true, part: 'glow' }), card('#b8c85a', [box(0.02, 0.775, 0.075, 0.006), box(0.02, 0.745, 0.098, 0.006), box(0.02, 0.715, 0.1, 0.006)], 0.017, 0, { part: 'glow', thick: 0.0015 }),
      ]),
      stand(0.46, [
        // Toadstools to sit on, and a puddle of juice.
        card('#f1e2c4', [[-0.8, 0.09], [-0.66, 0.06], [0.8, 0.08]].map(([x, h]) => turned(x, 0, [[0.026, 0], [0.018, h * 0.6], [0.022, h]], 1, 2)), 0), card('#c4452f', [[-0.8, 0.09, 0.085], [-0.66, 0.06, 0.06], [0.8, 0.08, 0.078]].map(([x, h, r]) => [...line(16, (t) => [x + r * Math.cos(t * Math.PI), h + r * 0.62 * Math.sin(t * Math.PI)] as [number, number]), [x, h - 0.012]] as Ring), 0.006), card('#f7ecd6', [[-0.83, 0.115], [-0.78, 0.128], [-0.755, 0.105], [-0.68, 0.075], [-0.645, 0.084], [0.77, 0.1], [0.82, 0.112], [0.85, 0.095]].map(([x, y]) => circle(x, y, 0.0105, 9)), 0.012, 0, { thick: 0.003 }),
      ]),
    ],
    ground: { ...k.floor('#c98a54'), flat: [k.laid(k.veil(0.14), many(9, (n) => ribbon(flow([[-0.95, -0.6 + n * 0.16], [-0.4, -0.64 + n * 0.17], [0.2, -0.58 + n * 0.16], [0.95, -0.62 + n * 0.165]], 5), 0.012))), ...k.round({ x: 0.02, wide: 0.44, deep: 0.27, field: '#e3a04a', border: '#7a2f44', accent: '#5f8a5a' }), k.laid('#f7b45aaa', [circle(-0.55, -0.24, 0.16, 20, 0.4), circle(-0.62, 0.02, 0.07, 16, 0.5)])] },
    rows: k.rows(0.68),
    fire: k.burning([0.02, 0.62, 0.05], 0.7, '#f2f0a0'),
  };
});

/* ---- In the palace, by the light of jewels ---- */

const jewelHall = room('in a passage of a palace of stone at night: pillars, a long red carpet, lamps in which jewels shine blue, a ceiling of heavy slabs, an open balcony with stars at its end; guards, an assassin, a king in another world (The Way of Kings), a fantasy at court', (k) => {
  const { d, card } = k;
  const stone = pick(d, ['#8a8494', '#928a86', '#7f8a94']);
  const jewel = '#8fd0ff';
  const arc = pointed(0, 0.0, 0.42, 0.62);
  const top = 1.02;
  const pillar = (x: number, w: number): Ring => turned(x, 0, [[w, 0], [w, 0.04], [w * 0.72, 0.06], [w * 0.66, 0.78], [w * 0.95, 0.83], [w * 1.05, 0.9]]);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.06, 0.5]], land: 'none', from: 0.12, half: 0.5, high: 0.8 })),
      stand(-0.5, [
        ...k.wall({ high: top, colour: shift(stone, -0.04), holes: [arc], pattern: 'blocks', far: 0.12 }), card(shift(stone, 0.1), [{ ring: grown(arc, 0.032), holes: [arc] }], 0.01, 0.08), card('#c9973f', [{ ring: grown(arc, 0.042), holes: [grown(arc, 0.034)] }], 0.017, 0.05, { thick: 0.003 }),
        card(shift(stone, 0.06), [rect(-0.21, 0.1, 0.21, 0.12), ...many(9, (n) => turned(-0.18 + n * 0.045, 0, [[0.012, 0], [0.006, 0.02], [0.013, 0.05], [0.006, 0.08], [0.012, 0.1]], 1, 1))], 0.004, 0.1),
        // Tapestries: a crown over a tower.
        card('#33507f', [-0.52, 0.52].map((x) => rect(x - 0.12, 0.24, x + 0.12, 0.84)), 0.012, 0.05, { part: 'cloth' }), card('#d8b45a', [-0.52, 0.52].flatMap((x): Shape[] => [{ ring: rect(x - 0.11, 0.25, x + 0.11, 0.83), holes: [rect(x - 0.1, 0.26, x + 0.1, 0.82)] }, [[x - 0.055, 0.6], [x + 0.055, 0.6], [x + 0.07, 0.72], [x + 0.03, 0.655], [x, 0.735], [x - 0.03, 0.655], [x - 0.07, 0.72]], [[x - 0.045, 0.35], [x + 0.045, 0.35], [x + 0.035, 0.54], [x + 0.05, 0.54], [x + 0.05, 0.57], [x + 0.02, 0.57], [x + 0.02, 0.555], [x - 0.02, 0.555], [x - 0.02, 0.57], [x - 0.05, 0.57], [x - 0.05, 0.54], [x - 0.035, 0.54]]]), 0.019, 0.04, { part: 'cloth', thick: 0.003 }),
      ]),
      stand(-0.38, [
        card(stone, [-0.33, 0.33].map((x) => pillar(x, 0.05)), 0, 0.06), card(shift(stone, 0.08), [-0.33, 0.33].flatMap((x) => [box(x - 0.014, 0.07, 0.008, 0.7), box(x + 0.012, 0.07, 0.008, 0.7)]), 0.006, 0.05, { thick: 0.002 }),
        card(shift(stone, 0.04), [rect(-HALF, 0.9, HALF, 1.0)], 0.004, 0.06),
      ]),
      stand(-0.2, [
        card(shift(stone, 0.03), [-0.78, 0.78].map((x) => pillar(x, 0.085)), 0), card(shift(stone, 0.11), [-0.78, 0.78].flatMap((x) => [-0.028, 0, 0.028].map((u) => box(x + u, 0.07, 0.01, 0.7))), 0.006, 0, { thick: 0.002 }),
        // The lamps: a bowl of bronze on an arm with a cut stone in it.
        ...[-0.62, 0.62].flatMap((x, n) => [k.glows(jewel, [[[x - 0.03, 0.585], [x - 0.018, 0.555], [x + 0.018, 0.555], [x + 0.03, 0.585], [x + 0.014, 0.632], [x - 0.014, 0.632]]], 0.004 + n * 0.0003, [x, 0.59, 1.1, 0.55, '#a8dcff'], { always: true, part: `gem${n}` }), card('#e8f7ff', [[[x - 0.014, 0.632], [x + 0.002, 0.632], [x - 0.006, 0.59], [x - 0.03, 0.585]]], 0.0105 + n * 0.0003, 0, { part: `gem${n}`, thick: 0.0015 }), card('#b5863a', [turned(x, 0.5, [[0.008, 0], [0.012, 0.02], [0.04, 0.05], [0.044, 0.062]], 1, 1), ribbon([[x, 0.51], [x + Math.sign(x) * 0.09, 0.49], [x + Math.sign(x) * 0.12, 0.54]], 0.011)], 0.006 + n * 0.0003, 0, { part: `gem${n}` })]),
      ]),
      // The ceiling comes forward over one's head: whoever can walk on it does.
      stand(-0.08, [card(shift(stone, 0.02), [[[-HALF, 0.985], [HALF, 0.985], [HALF, 1.07], [-HALF, 1.07]]], 0), card(shift(stone, -0.09), [rect(-HALF, 0.98, HALF, 0.995), ...many(9, (n) => box(-0.82 + n * 0.205, 0.995, 0.007, 0.075))], 0.006, 0, { thick: 0.003 }), card('#c9973f', [rect(-HALF, 1.045, HALF, 1.055)], 0.0062, 0, { thick: 0.002 })]),
    ],
    ground: k.ground(shift(stone, 0.05), 'diamonds', { accent: '#5f5a70', on: [k.laid('#8a2f3a', [[[-0.13, -0.55], [0.13, -0.55], [0.27, 0.7], [-0.27, 0.7]]]), k.laid('#d8b45a', two.map((s): Ring => [[s * 0.115, -0.55], [s * 0.122, -0.55], [s * 0.252, 0.7], [s * 0.238, 0.7]])), k.laid('#a8dcff1f', [-0.55, 0.55].map((x) => circle(x, 0.05, 0.3, 26, 0.7)))] }),
    rows: { ...k.rows(0.64), ceiling: { z: 0.02, on: () => 0.985, far: 0, tall: 0.3 } },
    fire: k.burning([0, 0.6, 0.1], 0.62, '#bfe0ff'),
  };
});

const ROOMS_OF_TALES: Record<string, Place> = { 'alien ship': alienShip, 'broken-in room': blastedRoom, 'clock shop': clockShop, 'book labyrinth': bookLabyrinth, 'rock library': rockLibrary, 'night window': nightWindow, 'old farmhouse': farmhouse, 'inside a peach': peachRoom, 'palace passage': jewelHall };

/* ---- Above the clouds ---- */

/** A big roof of the east: it curves up at its corners, with a ridge of gold. */
function eaves(p: Pile, x: number, y: number, wide: number, high: number, colour: string, level: number) {
  const w = wide / 2;
  const tile = p.open(colour, 0.7);
  const side = (s: number): Spot[] => [[x + s * w * 1.12, y + high * 0.2], [x + s * w * 0.9, y + high * 0.08], [x + s * w * 0.62, y + high * 0.42], [x + s * w * 0.42, y + high]];
  p.put(level, tile, [[...side(1), ...side(-1).reverse(), [x - w * 0.86, y], [x + w * 0.86, y]]]).put(level + 0.3, shift(tile, -0.08), count(Math.max(5, Math.round(wide / 0.03)), (n) => { const u = -0.78 + (n * 1.56) / (Math.max(5, Math.round(wide / 0.03)) - 1); return beam([x + u * w, y + high * 0.06], [x + u * w * 0.5, y + high * 0.95], 0.0045); }), { thick: 0.0015 }).put(level + 0.5, '#d9a53a', [box(x, y + high * 0.96, w * 0.9, high * 0.1), lathe(x, y + high * 1.04, [[w * 0.05, 0], [w * 0.08, high * 0.14], [w * 0.03, high * 0.26], [0, high * 0.42]])]);
}
const monastery: Place = {
  when: 'a monastery high in the mountains, above the clouds: white walls with red and golden roofs one above the other against a peak of snow, a terrace of raked gravel, cherry trees in blossom, flags for prayers, steps; monks, a novice and his master, a wise old man who sweeps the path (Thief of Time), Tibet, Shangri-La, Seven Years in Tibet',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const sky = heaven(making, { clouds: 1, sunAt: [s * 0.6, 0.92] });
    const giant = (x: number, high: number, wide: number, colour: string, far: number, lift: number): Card[] => { const m = peak(d, x, high, wide); return [sheetOf(m.body, mood.tone(colour, far, { high }), lift), sheetOf(m.shade, mood.tone(blend(colour, '#3a4a78', 0.34), far, { high }), lift + 0.003, { thick: 0.003 }), sheetOf(m.snow, mood.tone('#fbf6ee', far * 0.25), lift + 0.006, { thick: 0.004 })]; };
    sky.cards.push(...giant(s * 0.52, 0.82, 0.5, '#8296b2', 0.62, 0.034));
    const crest = [...giant(-s * 0.3, 1.16, 0.7, '#6a7f9c', 0.36, 0)];
    // The clouds lie lower than the terrace.
    const cloud = (y: number, r: number, n: number): Card => ({ ...sheetOf(count(9, (k) => ({ ring: bush(d, -0.84 + k * 0.21, y + between(d, -0.02, 0.02), r * between(d, 0.8, 1.2), 9, 0.6).map(([a, b]) => [Math.max(-0.97, Math.min(0.97, a)), Math.max(0, b)] as const) })), mood.tone('#fbf3ea', 0.35 - n * 0.1), 0.016 + n * 0.007), part: `cloud${n}`, move: { how: 'drift', far: 0.012, takes: 9 + n * 2, after: n } });
    const house = new Pile(making, 0.24);
    const hall = (x: number, y: number, wide: number, high: number, roof: string, level: number, door = false) => {
      house.put(level, '#f4ead6', [[[x - wide * 0.52, y], [x + wide * 0.52, y], [x + wide * 0.47, y + high], [x - wide * 0.47, y + high]]]).put(level + 0.3, '#9a3a30', [box(x, y + high * 0.84, wide * 0.95, high * 0.16)]).put(level + 0.6, '#d9a53a', count(Math.round(wide / 0.045), (n) => circle(x - wide * 0.42 + (n + 0.5) * ((wide * 0.84) / Math.round(wide / 0.045)), y + high * 0.92, 0.006, 8)), { thick: 0.002 });
      const windows = count(Math.max(2, Math.round(wide / 0.08)), (n) => x - wide * 0.38 + (n + 0.5) * ((wide * 0.76) / Math.max(2, Math.round(wide / 0.08)))).filter((u) => !door || Math.abs(u - x) > 0.045);
      const panes = windows.map((u) => [[u - 0.014, y + high * 0.38], [u + 0.014, y + high * 0.38], [u + 0.011, y + high * 0.66], [u - 0.011, y + high * 0.66]] as Spot[]);
      house.put(level + 0.3, '#4a2f34', panes.map((r) => grown(r, 0.006)));
      house.lit(panes, level + 0.5);
      if (door) house.put(level + 0.4, '#d9a53a', [arch(x, y, 0.076, high * 0.62)]).put(level + 0.6, '#8a2f2c', [arch(x, y, 0.06, high * 0.56)]).put(level + 0.8, '#d9a53a', [box(x, y, 0.004, high * 0.5), circle(x - 0.011, y + high * 0.25, 0.005, 8), circle(x + 0.011, y + high * 0.25, 0.005, 8)], { thick: 0.0015 });
      eaves(house, x, y + high * 0.98, wide * 1.16, high * 0.42, roof, level + 1);
    };
    const [red, gold] = ['#b04a34', '#d08a3a'];
    // Rock under it, and stairs that zigzag up.
    const rock = '#8d8290';
    house.put(0, rock, [[[-0.9, 0], [0.9, 0], [0.86, 0.14], [0.6, 0.2], [0.44, 0.33], [0.2, 0.4], [-0.16, 0.44], [-0.42, 0.34], [-0.62, 0.21], [-0.88, 0.13]].map(([x, y]) => [x * s, y] as const)]).put(0.3, shift(rock, 0.07), count(14, () => { const x = between(d, -0.75, 0.75); return bush(d, x, between(d, 0.05, 0.28 - Math.abs(x) * 0.2), between(d, 0.02, 0.045), 5, 0.6); }), { thick: 0.003 });
    hall(-s * 0.04, 0.42, 0.26, 0.17, gold, 1);
    hall(s * 0.3, 0.3, 0.3, 0.15, red, 2);
    hall(-s * 0.36, 0.3, 0.32, 0.16, red, 2);
    hall(-s * 0.02, 0.2, 0.46, 0.19, gold, 3.4, true);
    house.put(5.2, '#cfc4b8', count(8, (n) => box(-s * 0.02, 0.055 + n * 0.0185, 0.2 - n * 0.012, 0.0165))).put(5, '#a89c94', [box(-s * 0.02, 0.05, 0.22, 0.155)]);
    const line0 = (p: Pile, a: Spot, b: Spot, level: number) => { const all = count(13, (n) => { const t = (n + 0.5) / 13; return [mix(a[0], b[0], t), mix(a[1], b[1], t) - 0.06 * 4 * t * (1 - t)] as const; }); p.put(level, '#6a5a52', [rope([a, ...all, b], 0.003)], { thick: 0.0015 }); for (const [c, colour] of ['#3f7fb0', '#f4ead6', '#c4432f', '#4f8f5a', '#e2b23a'].entries()) p.put(level + 0.1 + c * 0.02, colour, all.filter((_, n) => n % 5 === c).map(([x, y]) => [[x - 0.013, y], [x + 0.013, y], [x + 0.011, y - 0.034], [x - 0.012, y - 0.031]] as Spot[]), { thick: 0.0015, part: `flags${level}`, move: { how: 'bob', far: 0.004, takes: 2.4 } }); };
    const near = new Pile(making, 0.08);
    // Cherry trees, and flags from one to the other.
    const cherry = (x: number, high: number, k: number) => {
      near.put(3, '#5f4640', [rope([[x, 0], [x + k * 0.02, high * 0.3], [x - k * 0.01, high * 0.55], [x + k * 0.03, high * 0.8]], 0.034, 0.012), rope([[x + k * 0.01, high * 0.42], [x + k * 0.1, high * 0.62], [x + k * 0.16, high * 0.68]], 0.018, 0.006), rope([[x, high * 0.5], [x - k * 0.09, high * 0.7]], 0.016, 0.006)]);
      const tufts = [[0.03, 0.88, 0.1], [0.15, 0.72, 0.085], [-0.09, 0.76, 0.085], [0.09, 0.98, 0.075], [-0.03, 0.98, 0.07]].map(([u, v, r]) => [Math.max(-0.88, Math.min(0.88, x + k * u)), high * v, r] as const);
      const bloom = snow ? '#f3f5f8' : '#e79fae';
      near.put(4, shift(bloom, -0.05), tufts.map(([a, b, r]) => bush(d, a, b, r, 9)), { part: `cherry${k}` }).put(4.5, shift(bloom, 0.07), tufts.map(([a, b, r]) => bush(d, a - r * 0.15, b + r * 0.16, r * 0.7, 8)), { part: `cherry${k}`, thick: 0.004 }).put(5, '#fdeef0', tufts.flatMap(([a, b, r]) => count(6, () => star(a + between(d, -0.8, 0.8) * r, b + between(d, -0.7, 0.75) * r, 0.0105, 5, 0.6))), { part: `cherry${k}`, thick: 0.0015 });
    };
    cherry(-0.76, 0.6, 1);
    cherry(0.78, 0.5, -1);
    line0(near, [-0.6, 0.5], [0.62, 0.44], 6);
    const edge = new Pile(making, 0);
    // A lantern of stone, a small mountain in a dish, and moss.
    const lx = s * 0.78;
    edge.put(3, '#b0a79c', [lathe(lx, 0, [[0.055, 0], [0.05, 0.014], [0.018, 0.02], [0.016, 0.09], [0.04, 0.1], [0.04, 0.108]]), { ring: box(lx, 0.106, 0.062, 0.052), holes: [box(lx, 0.114, 0.032, 0.034)] }, [[lx - 0.068, 0.158], [lx + 0.068, 0.158], [lx + 0.026, 0.186], [lx, 0.206], [lx - 0.026, 0.186]]]).lit([box(lx, 0.11, 0.04, 0.042)], 2.6);
    const bx = -s * 0.76;
    edge.put(3, '#7a4a3a', [[[bx - 0.12, 0.03], [bx + 0.12, 0.03], [bx + 0.095, 0], [bx - 0.095, 0]]]).put(3.4, '#8d8290', [[[bx - 0.1, 0.03], [bx - 0.05, 0.1], [bx - 0.03, 0.08], [bx + 0.005, 0.165], [bx + 0.035, 0.1], [bx + 0.055, 0.12], [bx + 0.1, 0.03]]]).put(3.8, '#fbf6ee', [[[bx - 0.02, 0.107], [bx + 0.005, 0.165], [bx + 0.027, 0.117], [bx + 0.012, 0.125], [bx + 0.002, 0.108], [bx - 0.008, 0.122]]], { thick: 0.002 }).put(4, '#6f9050', [bush(d, bx - 0.07, 0.04, 0.026, 7, 0.7), bush(d, bx + 0.075, 0.04, 0.024, 7, 0.7), bush(d, bx + 0.02, 0.036, 0.018, 7, 0.7)]);
    if (!snow) for (const [x, r] of [[s * 0.64, 0.03], [s * 0.9, 0.035], [-s * 0.6, 0.028], [-s * 0.91, 0.032]] as const) edge.put(2, '#7f9a56', [bush(d, x, 0.004, r, 7, 0.6)]);
    const rake = (z: number): Ring => { const wave = (x: number) => z + 0.012 * Math.sin(x * 7); return [...line(30, (t) => { const x = -0.95 + 1.9 * t; return [x, wave(x)] as [number, number]; }), ...line(30, (t) => { const x = 0.95 - 1.9 * t; return [x, wave(x) + 0.009] as [number, number]; })]; };
    return {
      layers: [sky, upright(-0.52, [...crest, cloud(0.16, 0.13, 0), cloud(0.07, 0.12, 1)]), house.layer(-0.4, 81, -1), near.layer(-0.16, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#e3d6bd', '#c9bba4', 0.3, 'sand', false, [
        { colour: paper(making, '#cdbd9f'), shapes: count(15, (n) => ({ ring: rake(-0.36 + n * 0.072) })) },
        { colour: paper(making, '#a89c90'), shapes: count(9, (n) => ({ ring: circle(0.05 * Math.sin(n * 1.9), -0.32 + n * 0.115, 0.07 + n * 0.006, 12, 0.55) })) },
        { colour: paper(making, '#c0b5a6'), shapes: count(9, (n) => ({ ring: circle(0.05 * Math.sin(n * 1.9) - 0.006, -0.327 + n * 0.115, 0.058 + n * 0.006, 12, 0.52) })) },
        ...(snow ? [] : [{ colour: paper(making, '#f0b4be'), shapes: count(46, () => ({ ring: circle((d() < 0.5 ? -1 : 1) * between(d, 0.25, 0.92), between(d, -0.28, 0.62), between(d, 0.005, 0.009), 5, 0.7) })) }]),
      ]),
      rows: rows({ back: { z: -0.24 }, middle: { z: -0.05, taken: [[-1, -0.66], [0.66, 1]] }, air: { on: () => 1 } }),
      falls: snow ? undefined : 'petals',
      fire: glow(mood, 0, 0.4, 0.02, 0.4),
    };
  },
};

/* ---- A plain in pieces ---- */

const chasms = outside({
  when: 'a high plain of bare rock that is broken into pieces: flat tops as large as fields with deep black chasms between them, one behind the other to the horizon, buds of rock, hard light, a storm that has blown everything away; an army that crosses on bridges, the Shattered Plains (The Way of Kings), canyons, another world, the Grand Canyon',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const rock = pick(d, ['#c26a48', '#b8744e']);
    const sky = heaven(making, { clouds: 2 });
    /** A row of tables of rock with gaps between them: a lit top, a wall with layers in it that goes down into the dark. */
    const mesas = (y: number, from: number, deep: number, wide: [number, number], gap: [number, number], far: number, lift: number): Card[] => {
      const tops: Ring[] = [];
      const [walls, bands, cracks]: Ring[][] = [[], [], []];
      for (let x = from; x < 0.93; ) {
        const w = Math.min(0.93 - x, between(d, ...wide));
        const h = y + between(d, -0.015, 0.02);
        const edge = (n: number): Spot[] => line(n, (t, k) => [x + w * t, h - (k % 2 ? 0.006 : 0)] as [number, number]);
        const taper = Math.min(0.05, w * 0.14);
        walls.push([[x + taper, Math.max(0, h - deep)], [x + w - taper, Math.max(0, h - deep)], ...[...edge(8)].reverse()]);
        tops.push([...edge(8), [x + w - 0.012, h + 0.03], [x + w * 0.5, h + 0.036], [x + 0.012, h + 0.03]]);
        for (const q of [0.28, 0.5, 0.74]) if (h - deep * q > 0.004) bands.push([[x + taper * q + 0.006, h - deep * q], [x + w - taper * q - 0.006, h - deep * q - 0.004], [x + w - taper * q - 0.008, h - deep * q + 0.006], [x + taper * q + 0.006, h - deep * q + 0.009]]);
        for (let c = x + 0.05; c < x + w - 0.03; c += between(d, 0.06, 0.13)) cracks.push([[c, h - 0.004], [c + 0.01, h - 0.004], [c + 0.004, Math.max(0, h - deep * between(d, 0.4, 0.9))]]);
        x += w + between(d, ...gap);
      }
      return [
        sheetOf(walls.map((ring) => ({ ring })), mood.tone(shift(rock, -0.05), far, { high: y, low: mood.tone(blend(rock, '#2a1f38', 0.72), far * 0.6).top }), lift), sheetOf(bands.map((ring) => ({ ring })), mood.tone(shift(rock, 0.06), far), lift + 0.005, { thick: 0.002 }), sheetOf(cracks.map((ring) => ({ ring })), mood.tone(shift(rock, -0.19), far), lift + 0.0052, { thick: 0.002 }), sheetOf(tops.map((ring) => ({ ring })), earth(mood, shift(rock, 0.12), far), lift + 0.008),
      ];
    };
    const buds = (spots: [number, number, number][], far: number, lift: number): Card[] => [sheetOf(spots.map(([x, y, r]) => ({ ring: [...line(14, (t) => [x + r * Math.cos(t * Math.PI), y + r * 0.9 * Math.sin(t * Math.PI)] as [number, number]), [x - r * 0.9, y - 0.005], [x + r * 0.9, y - 0.005]] })), mood.tone('#8a6a5a', far), lift), sheetOf(spots.flatMap(([x, y, r]) => count(4, (n) => ({ ring: leaf(x, y + r * 0.72, r * 1.25, Math.PI / 2 + (n - 1.5) * 0.42, 0.18) }))), mood.tone('#7fa05a', far), lift - 0.004)];
    const back = [sheetOf([{ ring: [[-HALF, 0], [HALF, 0], [HALF, 0.3], [-HALF, 0.3]] }], mood.tone('#3a2a44', 0.3), 0), ...mesas(0.39, -0.93, 0.12, [0.24, 0.5], [0.03, 0.05], 0.5, 0.004), ...mesas(0.27, -0.93, 0.27, [0.34, 0.6], [0.08, 0.13], 0.3, 0.02)];
    const mid = [sheetOf([{ ring: [[-HALF, 0], [HALF, 0], [HALF, 0.09], [-HALF, 0.09]] }], mood.tone('#2f2238', 0.15), 0), ...mesas(0.15, -0.93, 0.15, [0.5, 0.75], [0.13, 0.18], 0.12, 0.006), ...buds([[-s * 0.7, 0.175, 0.03], [s * 0.62, 0.175, 0.036], [s * 0.3, 0.175, 0.022]], 0.12, 0.034)];
    return {
      layers: [sky, upright(-0.5, back), upright(-0.38, mid), upright(0.52, [...stones(making, [[-0.82, 0.2, 0.1], [0.8, 0.24, 0.085], [0.62, 0.1, 0.045]], '#9a6a52', 0, 0.004), ...buds([[-0.62, 0.0, 0.05], [0.9, 0.05, 0.045], [-0.93 + 0.06, 0.09, 0.03]], 0, 0.03)])],
      ground: { colour: mood.tone('#c98f6c').top, far: mood.tone('#a8684c', 0.1).top, drawn: 'sand', flat: [
        { colour: paper(making, '#8f5a48'), shapes: count(15, () => { const [x, z, a] = [between(d, -0.9, 0.9), between(d, -0.16, 0.62), between(d, -0.7, 0.7)]; return { ring: ribbon([[x, z], [x + 0.08 * Math.cos(a), z + 0.05 * Math.sin(a) + 0.015], [x + 0.19 * Math.cos(a), z + 0.11 * Math.sin(a)]], 0.011, 0.002) }; }) },
        { colour: paper(making, '#dba886'), shapes: count(16, () => ({ ring: circle(between(d, -0.9, 0.9), between(d, -0.1, 0.62), between(d, 0.03, 0.08), 9, 0.4) })) },
        { colour: '#2a1f38', shapes: [{ ring: [...line(20, (t) => [-0.96 + 1.92 * t, -0.215 + 0.012 * Math.sin(t * 23)] as [number, number]), [0.96, -0.7], [-0.96, -0.7]] }] },
        { colour: paper(making, '#e0a27a'), shapes: [{ ring: ribbon(line(30, (t) => [-0.95 + 1.9 * t, -0.205 + 0.012 * Math.sin(t * 23)] as [number, number]), 0.022) }] },
      ] },
      rows: rows({ back: { z: -0.33, on: () => 0.17, far: 0.24, tall: 0.18 }, middle: { z: -0.1 }, air: { on: () => 0.92 } }),
    };
  },
});

/* ---- On the lawn, with the water in front ---- */

const bayLawn: Place = {
  when: 'on the lawn of a great white house by the water in the summer: pillars, lit windows, marble steps, clipped hedges, deck chairs, across the bay the other shore with its small lights; a party of the twenties, a rich man alone, The Great Gatsby, the Riviera, Long Island',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const night = mood.dark > 0.3;
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, sunAt: [-s * 0.1, 0.98] });
    // Across the bay: a low shore with houses, and one lamp at the end of a jetty.
    const shore = new Pile(making, 0.46);
    const high = (x: number) => 0.335 + 0.03 * Math.sin(x * 4 + s) + 0.012 * Math.sin(x * 13);
    shore.put(1, '#6f8f6a', [{ ring: [[-HALF, 0.28], ...line(50, (t) => { const x = -HALF + 2 * HALF * t; return [x, high(x)] as [number, number]; }), [HALF, 0.28]] }]).put(1.6, '#567a58', count(17, (n) => bush(d, -0.86 + n * 0.107, high(-0.86 + n * 0.107) - 0.004, between(d, 0.018, 0.036), 7)));
    for (const [x, w] of [[-0.66, 0.12], [-0.3, 0.09], [0.02, 0.14], [0.36, 0.1], [0.68, 0.12]] as const) { shore.put(2.4, '#efe3cf', [box(x, 0.3, w, 0.05)]).put(2.8, '#8a5a4a', [[[x - w * 0.56, 0.348], [x + w * 0.56, 0.348], [x + w * 0.4, 0.375], [x - w * 0.4, 0.375]]]); shore.lit(count(3, (n) => box(x - w * 0.3 + n * w * 0.3, 0.314, 0.012, 0.018)).filter(() => shore.home(0.7)), 2.7); }
    const dock = -s * 0.2;
    const bay = [...horizon(making, 0.31, undefined, 0), sheetOf([{ ring: box(dock, 0.262, 0.15, 0.01) }, ...count(4, (n) => ({ ring: box(dock - 0.06 + n * 0.04, 0.235, 0.006, 0.03) }))], mood.tone('#6a4a3a', 0.3), 0.03), sheetOf([{ ring: box(dock - s * 0.06, 0.27, 0.007, 0.075) }], mood.tone('#6a4a3a', 0.3), 0.03),
      { ...sheetOf([{ ring: circle(dock - s * 0.06, 0.352, 0.0145, 16) }], mood.tone('#4fd98a', 0), 0.034), tone: { top: '#6dffa0', glow: night ? 1.6 : 0.7 }, ...(night && { shine: { at: [dock - s * 0.06, 0.352] as [number, number], wide: 0.55, much: 0.75, colour: '#5dff9a' } }), part: 'green light' }, ...(night ? [{ ...sheetOf(count(7, (n) => ({ ring: box(dock - s * 0.06 + 0.004 * Math.sin(n * 2), 0.225 - n * 0.026, 0.03 + n * 0.007 - (n % 2) * 0.014, 0.0065) })), mood.tone('#4fd98a', 0), 0.036, { thick: 0.002 }), tone: { top: '#6dffa0', glow: 0.9 } }] : [])];
    // The house itself stands at the side and goes on beyond the page.
    const house = new Pile(making, 0.08);
    const [a, b] = s > 0 ? [0.42, 0.93] : [-0.93, -0.42];
    const at = (u: number) => (s > 0 ? mix(a, b, u) : mix(b, a, u));
    const wall = '#f1e6d2';
    const wins: Ring[] = [0.2, 0.5, 0.82].flatMap((u) => [box(at(u), 0.12, 0.075, 0.22), box(at(u), 0.47, 0.07, 0.17)]);
    house.lit(wins, 0.6, '#ffd98f', night ? { shine: { at: [at(0.4), 0.24], wide: 1.1, much: 0.5, colour: '#ffcf80' }, part: 'windows' } : { part: 'windows' });
    house.put(2, wall, [{ ring: [[a, 0], [b, 0], [b, 0.8], [a, 0.8]], holes: wins }]).put(3, '#fffaf0', [box((a + b) / 2, 0.795, b - a + 0.02, 0.026), box((a + b) / 2, 0.405, b - a, 0.016), box((a + b) / 2, 0, b - a + 0.02, 0.06), ...wins.map((w) => ({ ring: grown(w, 0.012), holes: [w] }))]).put(3.4, '#fffaf0', wins.flatMap((w) => { const [l, y, r, t] = bounds(w); return [box((l + r) / 2, y, 0.005, t - y), box((l + r) / 2, y + (t - y) * 0.55, r - l, 0.005)]; }), { thick: 0.003 });
    house.put(3.6, '#fffaf0', count(Math.round((b - a) / 0.036), (n) => lathe(a + 0.02 + n * 0.036, 0.82, [[0.009, 0], [0.005, 0.014], [0.01, 0.032], [0.005, 0.048], [0.009, 0.056]])).concat([box((a + b) / 2, 0.874, b - a + 0.01, 0.013)]));
    // Ivy, thin and new, and pillars before the door.
    house.put(4, '#6f9a5a', count(26, () => leaf(at(1 - d() * 0.3), between(d, 0.06, 0.62), between(d, 0.026, 0.04), between(d, 3.6, 5.8), 0.4)));
    house.put(5, '#fffaf0', [0.05, 0.35, 0.65].map((u) => lathe(at(u), 0.06, [[0.03, 0], [0.028, 0.014], [0.019, 0.022], [0.016, 0.31], [0.026, 0.325], [0.028, 0.34]]))).put(5, '#e6d9c2', [box((a + b) / 2 - s * 0.01, 0.398, b - a + 0.04, 0.03)]);
    house.put(6, '#efe5d3', count(3, (n) => box(at(0.33), 0.04 - n * 0.02, 0.34 + n * 0.05, 0.02)));
    // Clipped balls of box, and a hedge along the water.
    const hedge = new Pile(making, 0.18);
    hedge.put(2, '#4f7a4c', [[[-HALF, 0], [HALF, 0], [HALF, 0.052], ...line(40, (t) => [HALF - 2 * HALF * t, 0.056 + 0.004 * Math.sin(t * 90)] as [number, number]), [-HALF, 0.052]]]).put(2.4, '#668f5a', count(30, () => leaf(between(d, -0.9, 0.9), between(d, 0.012, 0.045), 0.02, between(d, 0, 6.2), 0.4)), { thick: 0.003 });
    const edge = new Pile(making, 0);
    const deck = (x: number, k: number, cloth: string) => { edge.put(3, '#a9743f', [beam([x - k * 0.09, 0], [x + k * 0.1, 0.17], 0.011), beam([x + k * 0.08, 0], [x - k * 0.05, 0.085], 0.011), beam([x + k * 0.04, 0.1], [x + k * 0.1, 0], 0.008)]).put(2.6, cloth, [ribbon(flow([[x - k * 0.065, 0.075], [x - k * 0.0, 0.05], [x + k * 0.055, 0.095], [x + k * 0.094, 0.163]], 5), 0.03)]).put(3.4, '#fbf3e0', [ribbon(flow([[x - k * 0.065, 0.075], [x - k * 0.0, 0.05], [x + k * 0.055, 0.095], [x + k * 0.094, 0.163]], 5), 0.008)], { thick: 0.0015 }); };
    deck(-s * 0.76, -s, '#3f6f8a');
    edge.put(3, '#c9b89a', [lathe(s * 0.8, 0, [[0.05, 0], [0.045, 0.014], [0.022, 0.024], [0.024, 0.034], [0.06, 0.075], [0.066, 0.085]])]).put(2.6, '#5f8a4c', [bush(d, s * 0.8, 0.13, 0.06, 9)]).put(3.6, '#f4f0ea', count(8, () => circle(s * 0.8 + between(d, -0.045, 0.045), between(d, 0.1, 0.17), 0.012, 9)), { thick: 0.004 });
    shrub(edge, -s * 0.9, 0.03, 0.05, '#5f8a4c', 1);
    const stripe = (n: number): Ring => { const [p, q] = [-0.95 + n * 0.19, -0.95 + n * 0.19 + 0.095]; return [[p * 0.8, -0.3], [q * 0.8, -0.3], [q * 1.15, 0.72], [p * 1.15, 0.72]].map(([x, z]) => [Math.max(-0.955, Math.min(0.955, x)), z] as const); };
    return {
      layers: [sky, shore.layer(-0.54, 81, -1), upright(-0.47, bay), hedge.layer(-0.33, 80, -1), house.layer(-0.2, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#8fae5c', '#7a9a54', 0.2, 'grass', false, [{ colour: thin(paper(making, '#a8c46e'), 0.6), shapes: count(11, (n) => ({ ring: stripe(n) })) }, ...pools(mood, [[s * 0.55, 0.02], [s * 0.3, 0.1]], 0.26)]),
      rows: rows({ back: { z: -0.28, taken: [[Math.min(a, b), Math.max(a, b)]] }, middle: { z: -0.09, taken: [[Math.min(a, b), Math.max(a, b)]] }, air: { on: () => 0.95 } }),
      fire: glow(mood, s * 0.45, 0.36, 0.06, 0.4),
    };
  },
};

/* ---- Before a manor ---- */

const manor: Place = {
  when: 'outside a great country house in England, close to its wall: grey stone, a row of tall windows with a chandelier behind them, a door with pillars and steps, clipped trees, a lawn, a park behind; who is rich and who stands outside, spying through the glass (Wuthering Heights), a ball, Jane Austen, Brideshead, a detective who arrives. For a house in the south with a balcony take "under a window"',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const lit = mood.dark > 0.3;
    const snow = mood.weather === 'snow';
    const park = new Pile(making, 0.5);
    park.put(1, '#6f8a62', count(9, (n) => bush(d, -0.84 + n * 0.21, between(d, 0.38, 0.5), between(d, 0.13, 0.18), 9)).map((r) => r.map(([x, y]) => [Math.max(-0.97, Math.min(0.97, x)), y] as const)));
    const wall = new Pile(making, 0.14);
    const stone = pick(d, ['#b9a88c', '#aca595', '#c2ad86']);
    const pale = '#e9dcc2';
    const [w, top] = [0.8, 0.96];
    const door = s * 0.42;
    const tall = [-0.62, -0.3, 0.02].map((x) => box(s * x, 0.13, 0.2, 0.42));
    const upper = [-0.62, -0.3, 0.02, 0.42, 0.67].map((x) => box(s * x, 0.67, 0.12, 0.2));
    const small = [box(s * 0.68, 0.17, 0.1, 0.27)];
    const holes = [...tall, ...upper, ...small];
    wall.put(0, GLASS, upper).lit(tall, 0.6, '#ffd28a', { part: 'windows', ...(lit && { shine: { at: [s * -0.3, 0.36] as [number, number], wide: 1.5, much: 0.8, colour: '#ffca7a' } }) }).lit(small, 0.6);
    if (lit) wall.lit(upper.slice(1, 2), 0.7);
    // Within: walls of crimson, a chandelier, a mirror, the back of a chair.
    for (const [n, q] of tall.entries()) {
      const [l, b, r, t] = bounds(q);
      const x = (l + r) / 2;
      wall.put(1, '#d98a52', [rect(l, b, r, b + 0.09)], { thick: 0.0015 }).put(1.2, '#b86a3a', [rect(l, b + 0.086, r, b + 0.093)], { thick: 0.0015 });
      if (n === 1) wall.put(1.4, '#c98f2f', [box(x, t - 0.09, 0.004, 0.09), rope([[x - 0.06, t - 0.105], [x - 0.03, t - 0.13], [x + 0.03, t - 0.13], [x + 0.06, t - 0.105]], 0.006), ...[-0.06, -0.02, 0.02, 0.06].map((u) => box(x + u, t - 0.11, 0.004, 0.022))], { thick: 0.002 }).lit([-0.06, -0.02, 0.02, 0.06].map((u) => circle(x + u, t - 0.082, 0.009, 8)), 1.6, '#fff0c0');
      else wall.put(1.4, '#b86a3a', [{ ring: box(x, b + 0.17, 0.075, 0.1), holes: [box(x, b + 0.18, 0.055, 0.08)] }], { thick: 0.002 }).put(1.3, '#e8b87a', [box(x, b + 0.18, 0.055, 0.08)], { thick: 0.0015 });
      wall.curtains(x, b, r - l, t - b, true);
    }
    wall.put(2, stone, [{ ring: [[-w, 0], [w, 0], [w, top], [-w, top]], holes }]);
    wall.put(2.4, shift(stone, 0.05), count(46, () => { const [x, y] = [between(d, -w + 0.06, w - 0.06), 0.09 + Math.floor(between(d, 0, 15)) * 0.057]; return box(x, y, between(d, 0.06, 0.1), 0.046); }).filter((r) => { const [l, b, q, t] = bounds(r); return holes.every((h) => { const [a, c, e, f] = bounds(h); return q < a - 0.02 || l > e + 0.02 || t < c - 0.03 || b > f + 0.03; }) && Math.abs((l + q) / 2 - door) > 0.13; }), { thick: 0.0025 });
    wall.put(3, pale, [box(0, 0, w * 2 + 0.03, 0.05), box(0, 0.6, w * 2 + 0.02, 0.024), box(0, top - 0.02, w * 2 + 0.05, 0.036), ...two.flatMap((k) => count(12, (n) => box(k * (w - (n % 2 ? 0.028 : 0.038)), 0.055 + n * 0.0755, n % 2 ? 0.056 : 0.076, 0.068))), ...holes.map((h) => ({ ring: grown(h, 0.018), holes: [h] })), ...tall.map((h) => { const [l, , r, t] = bounds(h); return [[l - 0.03, t + 0.014], [r + 0.03, t + 0.014], [(l + r) / 2, t + 0.056]] as Spot[]; }), ...holes.map((h) => { const [l, b, r] = bounds(h); return box((l + r) / 2, b - 0.022, r - l + 0.056, 0.014); })]);
    wall.put(3.4, pale, holes.flatMap((h) => { const [l, b, r, t] = bounds(h); const n = r - l > 0.15 ? 3 : 2; return [...count(n - 1, (m) => box(l + ((m + 1) * (r - l)) / n, b, 0.005, t - b)), ...count(3, (m) => box((l + r) / 2, b + ((m + 1) * (t - b)) / 4, r - l, m === 1 ? 0.008 : 0.004))]; }), { thick: 0.003 });
    wall.put(3.2, '#5a2f2c', [box(door, 0.09, 0.13, 0.34)]).put(3.5, shift('#5a2f2c', 0.07), two.flatMap((k) => [0.11, 0.21, 0.31].map((y) => box(door + k * 0.031, y, 0.045, 0.08)))).put(3.8, '#d9a53a', [circle(door + s * 0.012, 0.245, 0.007, 8), { ring: circle(door - s * 0.03, 0.33, 0.012, 12), holes: [circle(door - s * 0.03, 0.33, 0.007, 10)] }]);
    const roof = wall.open('#5a5f6c');
    wall.put(4, roof, [[[-w - 0.02, top + 0.014], [w + 0.02, top + 0.014], [w - 0.12, top + 0.13], [-w + 0.12, top + 0.13]]]).put(4.3, shift(roof, -0.07), tiles(0, top + 0.02, w * 2, w * 2 - 0.24, 0.1, 0.03), { thick: 0.002 }).put(3.7, stone, [-0.5, 0.1, 0.56].map((x) => box(s * x, top + 0.06, 0.11, 0.17))).put(4.6, '#a8644a', [-0.5, 0.1, 0.56].flatMap((x) => [-0.03, 0, 0.03].map((u) => box(s * x + u, top + 0.225, 0.018, 0.035))));
    wall.chimneys.push([s * 0.1, top + 0.26], [s * 0.56, top + 0.26]);
    wall.smoke(1, 0.8);
    const porch = new Pile(making, 0.08);
    porch.put(3, pale, two.map((k) => lathe(door + k * 0.105, 0.075, [[0.026, 0], [0.024, 0.014], [0.018, 0.02], [0.015, 0.36], [0.023, 0.372], [0.026, 0.388]]))).put(3.4, pale, [box(door, 0.462, 0.29, 0.032), [[door - 0.155, 0.494], [door + 0.155, 0.494], [door, 0.565]]]).put(3.8, shift(pale, -0.07), [[[door - 0.115, 0.502], [door + 0.115, 0.502], [door, 0.55]]], { thick: 0.002 }).put(4, shift(pale, -0.03), count(4, (n) => box(door, n * 0.0195, 0.42 - n * 0.045, 0.0185)));
    lamps(porch, [door + s * 0.24], 0.27, 0, 4);
    for (const x of [-0.76, -0.46, -0.14, 0.16]) porch.put(2, '#5f8450', [lathe(s * x, 0, [[0.006, 0], [0.006, 0.03]])]).put(2.4, porch.open('#5f8450', 0.6), [bush(d, s * x, 0.075, 0.056, 10, 0.95)]).put(2.8, porch.open('#7a9c62', 0.6), [bush(d, s * x - 0.012, 0.09, 0.036, 8, 0.9)], { thick: 0.003 });
    const edge = new Pile(making, 0);
    for (const k of two) { edge.put(2, edge.open('#4f7448', 0.5), [[[k * 0.93, 0], [k * 0.56, 0], [k * 0.56, 0.075], [k * 0.93, 0.085]]]).put(2.5, edge.open('#6a9058', 0.5), count(18, () => leaf(k * between(d, 0.58, 0.91), between(d, 0.012, 0.07), 0.026, between(d, 0, 6.2), 0.4)), { thick: 0.003 }); edge.put(3, stone, [lathe(k * 0.55, 0, [[0.036, 0], [0.034, 0.1], [0.044, 0.108], [0.044, 0.12]]), circle(k * 0.55, 0.148, 0.031, 18)]); }
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3, sunAt: [-s * 0.68, 1.02] }), park.layer(-0.5, 81, -1), wall.layer(-0.36, 81, -1), porch.layer(-0.22, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#8a9a5c', '#77864f', 0.25, snow ? undefined : 'grass', false, [{ colour: paper(making, '#cbb98f'), shapes: [{ ring: [[door - 0.16, -0.24], [door + 0.16, -0.24], [door + s * 0.1 + 0.3, 0.72], [door + s * 0.1 - 0.26, 0.72]].map(([x, z]) => [Math.max(-0.955, Math.min(0.955, x)), z] as const) }] }, ...(lit ? tall.map((h) => { const [l, , r] = bounds(h); return { colour: thin('#ffc46a', 0.26), shapes: [{ ring: [[l + 0.01, -0.24], [r - 0.01, -0.24], [r + 0.04 - s * 0.05, 0.3], [l - 0.04 - s * 0.05, 0.3]] as Spot[] }] }; }) : [])]),
      rows: rows({ back: { z: -0.19 }, middle: { z: -0.05 }, air: { on: () => 1 } }),
      fire: glow(mood, -s * 0.3, 0.32, 0.05, 0.6),
    };
  },
};

/* ---- A town of clay ---- */

const clay = (when: string, above: boolean): Place => ({
  when,
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const sky = heaven(making, { clouds: 1 });
    const giant = (x: number, high: number, wide: number, colour: string, far: number, lift: number): Card[] => { const m = peak(d, x, high, wide); return [sheetOf(m.body, mood.tone(colour, far, { high }), lift), sheetOf(m.shade, mood.tone(blend(colour, '#3a4a78', 0.34), far, { high }), lift + 0.003, { thick: 0.003 }), sheetOf(m.snow, mood.tone('#fbf6ee', far * 0.25), lift + 0.006, { thick: 0.004 })]; };
    sky.cards.push(...giant(s * 0.5, 0.78, 0.56, '#9aa3b8', 0.66, 0.034), ...giant(-s * 0.25, 0.86, 0.6, '#9298b0', 0.58, 0.046));
    const clays = ['#d9ac7c', '#cc9668', '#e2bd8e', '#c08a60'];
    /** A house like a box, with a rail of clay round its roof; now and then somebody stands on it. */
    const cube = (p: Pile, x: number, y: number, w: number, h: number, fine: boolean, level: number) => {
      const clay = p.other(clays);
      const l = x - w / 2;
      const n = Math.max(1, Math.round(w / 0.085));
      const panes = count(n, (k) => box(l + ((k + 0.5) * w) / n, y + h * 0.45, 0.028, h * 0.28));
      p.put(level, '#4a3a3c', panes);
      p.lit(panes.filter(() => p.home(0.6)), level + 0.2);
      p.put(level + 0.4, clay, [{ ring: [[l - 0.004, y - 0.03], [l + w + 0.004, y - 0.03], [l + w, y + h], [l, y + h]], holes: panes }]).put(level + 0.7, '#7a5238', panes.flatMap((q) => [{ ring: grown(q, 0.005), holes: [q] }, box((q[0][0] + q[1][0]) / 2, q[0][1], 0.0035, h * 0.28)]), { thick: 0.002 });
      p.put(level + 0.6, '#6f4f3a', count(Math.round(w / 0.03), (k) => circle(l + 0.015 + k * 0.03, y + h * 0.9, 0.0055, 7)), { thick: 0.003 }).put(level + 0.8, p.open(shift(clay, 0.06), 0.9), [box(x, y + h * 0.985, w + 0.014, 0.022)]);
      if (fine && !snow && d() < 0.5) p.put(level + 0.9, pick(d, ['#a8322d', '#3f6f8a', '#d8933a']), [box(x + w * 0.2, y + h * 0.72, w * 0.24, h * 0.3)]).put(level + 1, '#f0dcae', [box(x + w * 0.2, y + h * 0.77, w * 0.24, 0.005), box(x + w * 0.2, y + h * 0.84, w * 0.24, 0.005)], { thick: 0.0015 });
    };
    const hill = new Pile(making, 0.42);
    const slope = (x: number) => 0.24 + 0.17 * Math.cos((x + s * 0.35) * 2.1);
    hill.put(0, hill.open('#b99a78'), [[[-HALF, 0], ...line(40, (t) => { const x = -HALF + 2 * HALF * t; return [x, slope(x)] as [number, number]; }), [HALF, 0]]]);
    for (const r of [2, 1, 0]) for (let x = -0.86 + (r % 2) * 0.07; x < 0.88; x += between(d, 0.13, 0.17)) cube(hill, x, Math.max(0.02, slope(x) - 0.05 - (2 - r) * 0.075), between(d, 0.1, 0.13), between(d, 0.06, 0.085), false, 1 + (2 - r) * 1.2);
    const mid = new Pile(making, 0.22);
    // The mosque, with a dome of blue tiles and a thin tower.
    const mx = -s * 0.3;
    mid.put(1, '#e2c79a', [box(mx, 0, 0.26, 0.27), lathe(mx + s * 0.18, 0, [[0.022, 0], [0.018, 0.4], [0.03, 0.41], [0.03, 0.425], [0.014, 0.43], [0.013, 0.48]])]).put(1.5, mid.open('#3f8fa0', 0.45), [lathe(mx, 0.265, [[0.085, 0], [0.098, 0.05], [0.08, 0.11], [0.03, 0.155], [0.004, 0.18]]), lathe(mx + s * 0.18, 0.478, [[0.015, 0], [0.012, 0.02], [0, 0.045]])]).put(2, '#d9a53a', [box(mx, 0.44, 0.004, 0.035), { ring: circle(mx, 0.486, 0.011, 14), holes: [circle(mx + 0.005, 0.489, 0.009, 12)] }]).put(1.7, '#3f8fa0', [{ ring: pointed(mx, 0, 0.13, 0.21), holes: [pointed(mx, 0, 0.09, 0.165)] }, box(mx, 0.235, 0.24, 0.018)]).put(1.4, '#5a3f3a', [pointed(mx, 0, 0.09, 0.165)]);
    const poplar = (p: Pile, x: number, y: number, high: number, level: number) => { const half = (t: number) => high * 0.1 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ** 0.7; if (snow) p.put(level, '#8a7466', [box(x, y, 0.009, high * 0.92), ...count(9, (n) => beam([x, y + high * (0.2 + n * 0.075)], [x + (n % 2 ? 1 : -1) * high * 0.07, y + high * (0.32 + n * 0.075)], 0.0045))]); else p.put(level, '#7a6450', [box(x, y, 0.012, high * 0.3)]).put(level + 0.2, '#9aa04c', [[...line(20, (t) => [x + half(t), y + high * (0.1 + 0.9 * t)] as [number, number]), ...line(20, (t) => [x - half(1 - t), y + high * (0.1 + 0.9 * (1 - t))] as [number, number])]]); };
    for (const x of [0.16, 0.235, -0.62]) poplar(mid, s * x, 0, between(d, 0.4, 0.48), 0.5);
    cube(mid, s * 0.45, 0.0, 0.3, 0.22, true, 2.4);
    cube(mid, s * 0.76, 0.0, 0.28, 0.28, true, 2.4);
    cube(mid, -s * 0.76, 0.0, 0.3, 0.25, true, 2.4);
    // Walls of the lane, with a gate in one of them.
    const near = new Pile(making, 0.08);
    const lane = (k: number, high: number, gate: boolean) => {
      const [a, b] = [k * 0.93, k * 0.4];
      const clay = '#d3a474';
      const gx = k * 0.66;
      near.put(2, clay, [{ ring: [[a, 0], [b, 0], [b, high - 0.02], [a, high]], holes: gate ? [arch(gx, 0, 0.13, 0.24)] : [] }]).put(2.4, near.open(shift(clay, 0.07), 0.95), [[[a, high - 0.012], [b, high - 0.032], [b, high], [a, high + 0.022]]]).put(2.3, shift(clay, -0.05), count(16, () => box(k * between(d, 0.43, 0.9), between(d, 0.03, high - 0.06), between(d, 0.03, 0.06), 0.006)).filter((r) => !gate || Math.abs((r[0][0] + r[1][0]) / 2 - gx) > 0.12), { thick: 0.0015 });
      if (gate) near.put(1.4, '#3f7f9a', [arch(gx, 0, 0.13, 0.24)]).put(1.8, shift('#3f7f9a', 0.09), [...two.map((q) => box(gx + q * 0.031, 0.03, 0.045, 0.08)), ...two.map((q) => box(gx + q * 0.031, 0.125, 0.045, 0.07))], { thick: 0.003 }).put(2.6, '#8a5f3c', [{ ring: arch(gx, 0, 0.16, 0.258), holes: [arch(gx, 0, 0.13, 0.24)] }]).put(2.2, '#d9a53a', [circle(gx - 0.01, 0.115, 0.006, 8), circle(gx + 0.01, 0.115, 0.006, 8)]);
    };
    lane(s, 0.3, true);
    lane(-s, 0.26, false);
    poplar(near, -s * 0.84, 0.2, 0.5, 1);
    const edge = new Pile(making, 0);
    const bike = (x: number, r: number) => { const c = '#33404e'; edge.put(4, c, [x - 0.085, x + 0.085].flatMap((q) => [{ ring: circle(q, r, r, 22), holes: [circle(q, r, r * 0.84, 20)] }])).put(4.4, '#a8322d', [beam([x - 0.085, r], [x - 0.02, r * 2.1], 0.007), beam([x - 0.02, r * 2.1], [x + 0.055, r * 2.1], 0.007), beam([x + 0.055, r * 2.3], [x + 0.085, r], 0.007), beam([x - 0.005, r * 0.95], [x + 0.055, r * 2.1], 0.007), beam([x - 0.005, r * 0.95], [x - 0.03, r * 2.4], 0.006)]).put(4.8, c, [box(x - 0.033, r * 2.38, 0.045, 0.012), beam([x + 0.045, r * 2.5], [x + 0.08, r * 2.62], 0.007)]).put(3.8, '#9aa3ab', [x - 0.085, x + 0.085].flatMap((q) => count(4, (n) => { const a = (n / 4) * Math.PI; return beam([q + Math.cos(a) * r * 0.88, r + Math.sin(a) * r * 0.88], [q - Math.cos(a) * r * 0.88, r - Math.sin(a) * r * 0.88], 0.0022); })), { thick: 0.0015 }); };
    bike(s * 0.76, 0.052);
    edge.put(3, '#b0653f', [lathe(-s * 0.8, 0, [[0.03, 0], [0.05, 0.04], [0.044, 0.085], [0.02, 0.105], [0.026, 0.118]])]).put(3.4, '#d9905a', [lathe(-s * 0.8 - 0.014, 0.03, [[0.006, 0], [0.009, 0.02], [0.004, 0.044]])], { thick: 0.0015 }).put(3, '#a9743f', [[[-s * 0.68 - 0.06, 0], [-s * 0.68 + 0.06, 0], [-s * 0.68 + 0.07, 0.055], [-s * 0.68 - 0.07, 0.055]]]).put(2.6, '#d9693a', count(7, (n) => circle(-s * 0.68 - 0.046 + (n % 4) * 0.031 + (n > 3 ? 0.015 : 0), 0.06 + (n > 3 ? 0.02 : 0), 0.018, 10)));
    if (above) {
      // Up here there is only dry grass, a low wall of loose stones that has fallen down here and there, and old graves that lean.
      const brow = new Pile(making, 0.16);
      const rim = (x: number) => 0.1 + 0.035 * Math.cos((x - s * 0.5) * 2.6) + 0.006 * Math.sin(x * 23);
      brow.put(1, brow.open('#b99c6c'), [[[-HALF, 0], ...line(50, (t) => { const x = -HALF + 2 * HALF * t; return [x, rim(x)] as [number, number]; }), [HALF, 0]]]).put(1.4, '#a08a58', count(46, () => { const x = between(d, -0.9, 0.9); const y = rim(x) - between(d, 0.002, 0.06); return rope([[x, y], [x + between(d, -0.012, 0.012), y + between(d, 0.025, 0.05)]], 0.005, 0.001); }), { thick: 0.002 });
      for (const [x, high, lean] of [[-s * 0.78, 0.17, 0.12], [-s * 0.64, 0.12, -0.2], [s * 0.6, 0.15, -0.1], [s * 0.78, 0.19, 0.16]] as const) brow.put(2.2, pick(d, ['#a39a90', '#948c86']), [turned(x, 0.05, arch(0, 0, 0.075, high, 10), lean)]).put(2.6, '#7f7872', count(3, (n) => turned(x, 0.05, box(0, high * (0.4 + n * 0.14), 0.042, 0.006), lean)), { thick: 0.0015 });
      const wall = new Pile(making, 0.06);
      for (const k of two) for (let x = 0.4; x < 0.9; x += 0.062) { const n = x > 0.62 ? 3 : x > 0.5 ? 2 : 1; for (let m = 0; m < n; m++) wall.put(2 + m * 0.1, pick(d, ['#b0a08c', '#9c8d7c', '#c0ae96']), [circle(k * (x + (m % 2) * 0.03), 0.026 + m * 0.044, 0.034, 9, 0.72)]); }
      const verge = new Pile(making, 0);
      for (const [x, n] of [[-0.78, 11], [-0.66, 7], [0.69, 8], [0.79, 11]] as const) verge.put(2, pick(d, ['#b5a15a', '#9c9450']), count(n, (k) => { const a = (k - (n - 1) / 2) * 0.17; const h = 0.13 + 0.03 * (n % 3); return rope([[x + a * 0.05, 0], [x + a * h * 0.6, h * 0.6], [x + a * h * 1.4, h * (1 - Math.abs(a) * 0.4)]], 0.01, 0.002); }));
      verge.put(3, '#a39584', [circle(-0.6, 0.012, 0.045, 10, 0.6), circle(0.6, 0.014, 0.055, 10, 0.6)]);
      return {
        layers: [sky, hill.layer(-0.5, 81, -1), brow.layer(-0.36, 81, -1), wall.layer(-0.27, 80, -1), verge.layer(0.52)],
        ground: ground(mood, '#c9ab74', '#b0925f', 0.25, 'grass', false, [{ colour: paper(making, '#dcc48e'), shapes: count(9, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.15, 0.55), between(d, 0.06, 0.16), 14, 0.35) })) }, { colour: paper(making, '#9a9050'), shapes: count(34, () => ({ ring: circle(between(d, -0.88, 0.88), between(d, -0.2, 0.6), between(d, 0.008, 0.024), 7, 0.6) })) }]),
        rows: rows({ back: { z: -0.3 }, middle: { z: -0.12 }, air: { z: -0.42, on: () => 0.84 } }),
      };
    }
    return {
      layers: [sky, hill.layer(-0.48, 81, -1), mid.layer(-0.36, 81, -1), near.layer(-0.2, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#cbaa82', '#b4936e', 0.3, 'sand', false, snow ? [{ colour: thin('#8fa6c4', 0.3), shapes: count(2, (k) => ({ ring: ribbon(line(16, (t) => [(k ? 1 : -1) * (0.05 + 0.1 * t) + 0.03 * Math.sin(t * 4), -0.26 + t] as [number, number]), 0.018, 0.034) })) }] : [{ colour: paper(making, '#dcc096'), shapes: [{ ring: [[-0.16, -0.28], [0.16, -0.28], [0.44, 0.72], [-0.44, 0.72]] }] }, { colour: paper(making, '#9a7c5c'), shapes: count(30, () => ({ ring: circle(between(d, -0.85, 0.85), between(d, -0.2, 0.6), between(d, 0.005, 0.015), 7, 0.7) })) }]),
      rows: rows({ back: { z: -0.27 }, middle: { z: -0.06 }, air: { z: -0.4, on: () => 0.82 } }),
      fire: glow(mood, 0, 0.4, 0.02, 0.4),
    };
  },
});
const clayTown = clay('a town of clay walls and flat roofs that climbs a hill, with bare mountains of snow behind: Kabul, Herat, Afghanistan or Persia in the seventies, Tibet or Yemen; lanes between walls with wooden gates, poplars, a mosque with a blue dome, bicycles, boys who fly kites from the roofs in winter (The Kite Runner), a street in the snow', false);
const hillAbove = clay('on a bare dry hill above a town of clay houses in Afghanistan or Persia: yellow grass, a wall of loose stones that has half fallen down, an old graveyard with leaning stones, mountains of snow; a tree where two friends sit and read (The Kite Runner), a shepherd, a lonely grave', true);

/* ---- Pools among the reeds ---- */

const reedPools = outside({
  when: 'pools among the reeds in Africa on a hot day: papyrus, water lilies, a sandbank, a marsh that goes on until the haze, great trees, a heron, the eyes of a hippo; women who bathe or fetch water, a crocodile, something that comes out of the swamp (Raka), the Okavango, long ago',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const sky = heaven(making, { clouds: 1 });
    const up = rolling(d, 0.36, 0.42);
    const crown = (x: number, y: number, w: number): { ring: Ring }[] => count(4, (n) => ({ ring: circle(x + (n - 1.5) * w * 0.28, y + (n % 2) * w * 0.05, w * 0.26, 18, 0.3) }));
    const papyrus = (spots: [number, number][], y: number, colour: string, far: number, lift: number): Card[] => {
      const heads = spots.map(([x, h], n) => { const lean = ((n % 3) - 1) * h * 0.1; return { x, h, lean, top: [x + lean, y + h] as Spot }; });
      return [
        sheetOf(heads.map((q) => ({ ring: rope([[q.x, y], [q.x + q.lean * 0.3, y + q.h * 0.5], q.top], 0.009, 0.005) })), mood.tone(shift(colour, -0.05), far), lift), sheetOf(heads.flatMap((q) => count(11, (n) => ({ ring: rope([q.top, [q.top[0] + Math.cos((n / 10) * Math.PI) * q.h * 0.2, q.top[1] + Math.sin((n / 10) * Math.PI) * q.h * 0.19 - (n % 9 === 0 ? 0.012 : 0)]], 0.004, 0.0015) }))), mood.tone(colour, far), lift + 0.004, { thick: 0.002 }), sheetOf(heads.map((q) => ({ ring: circle(...q.top, 0.011, 9) })), mood.tone('#c9a24a', far), lift + 0.007, { thick: 0.003 }),
      ].map((c, n) => ({ ...c, part: `papyrus${lift}`, move: { how: 'rock' as const, far: 0.012, takes: 5, about: [0, y] as [number, number], after: n * 0.1 } }));
    };
    const reeds = (from: number, to: number, y: number, high: number, n: number): { ring: Ring }[] => count(n, (k) => { const x = mix(from, to, (k + between(d, 0, 1)) / n); const h = high * between(d, 0.6, 1.1); const lean = between(d, -0.25, 0.25) * h; return { ring: [[x - 0.006, y], [x + 0.006, y], [x + lean * 0.5 + 0.004, y + h * 0.6], [x + lean, y + h]] as Ring }; });
    const back: Card[] = [
      sheetOf(treeline(d, up, 'leaf', 0.05, 0.7), mood.tone('#8fa878', 0.6), 0), sheetOf([...crown(-s * 0.55, 0.6, 0.34), ...crown(s * 0.3, 0.54, 0.26)], mood.tone('#7f9a5a', 0.42), 0.006), sheetOf([{ ring: rope([[-s * 0.55, 0.36], [-s * 0.545, 0.5], [-s * 0.6, 0.6]], 0.02, 0.01) }, { ring: rope([[-s * 0.545, 0.48], [-s * 0.47, 0.6]], 0.012, 0.007) }, { ring: rope([[s * 0.3, 0.36], [s * 0.3, 0.46], [s * 0.35, 0.54]], 0.016, 0.008) }, { ring: rope([[s * 0.3, 0.45], [s * 0.24, 0.54]], 0.01, 0.006) }], mood.tone('#6a5040', 0.42), 0.003),
      sheetOf(reeds(-0.92, 0.92, 0.27, 0.13, 90), mood.tone('#a8ae5c', 0.45), 0.012), sheetOf([{ ring: [[-HALF, 0], [HALF, 0], [HALF, 0.285], [-HALF, 0.285]] }], mood.tone('#a8b86a', 0.45), 0.01),
    ];
    const pool: Card[] = [...horizon(making, 0.25, undefined, 0, '#5f9a9a'), sheetOf(reeds(-0.92, -0.45, 0.17, 0.2, 34).concat(reeds(0.5, 0.92, 0.17, 0.22, 34)), mood.tone('#8f9e4a', 0.28), 0.03), ...papyrus([[-0.84, 0.38], [-0.76, 0.46], [-0.66, 0.36], [0.7, 0.4], [0.79, 0.48], [0.87, 0.37]], 0.14, '#7fa04a', 0.24, 0.034)];
    const hx = s * 0.26;
    const low: Card[] = [
      sheetOf([{ ring: [[-HALF, 0], [HALF, 0], ...line(40, (t) => { const x = HALF - 2 * HALF * t; return [x, 0.075 + 0.006 * Math.sin(x * 21)] as [number, number]; })] }], mood.tone('#4f8f92', 0.16), 0),
      // Only its eyes, its ears and its nostrils are above the water.
      sheetOf([{ ring: soft([[hx - 0.075, 0.07], [hx - 0.068, 0.098], [hx - 0.03, 0.1], [hx, 0.095], [hx + 0.045, 0.118], [hx + 0.075, 0.1], [hx + 0.08, 0.07]], 3) }, { ring: circle(hx + 0.03, 0.122, 0.0125, 10) }, { ring: circle(hx + 0.062, 0.122, 0.0125, 10) }, { ring: circle(hx + 0.078, 0.112, 0.011, 9) }], mood.tone('#8a6a70', 0.14), 0.007, { part: 'hippo', move: { how: 'bob', far: 0.006, takes: 6 } }), sheetOf([[hx + 0.03, 0.125], [hx + 0.06, 0.125], [hx - 0.062, 0.093], [hx - 0.048, 0.096]].map(([x, y]) => ({ ring: circle(x, y, 0.0045, 7) })), mood.tone('#2f2430', 0.1), 0.013, { part: 'hippo', thick: 0.0015, move: { how: 'bob', far: 0.006, takes: 6 } }),
      sheetOf([-0.36, -0.22, 0.02, 0.46].map((x, n) => ({ ring: circle(s * x, 0.04 + (n % 2) * 0.012, 0.045, 16, 0.24) })), mood.tone('#6f9a4c', 0.1), 0.014, { thick: 0.003 }), sheetOf([-0.36, 0.02].flatMap((x, n) => count(5, (k) => ({ ring: leaf(s * x, 0.048 + (n % 2) * 0.01, 0.034, 0.5 + k * 0.54, 0.24) }))), mood.tone('#f3dce6', 0.05), 0.018, { thick: 0.003 }), sheetOf([-0.36, 0.02].map((x, n) => ({ ring: circle(s * x, 0.053 + (n % 2) * 0.01, 0.0075, 8) })), mood.tone('#e8b83f', 0.05), 0.022, { thick: 0.002 }),
    ];
    const front: Card[] = [...papyrus([[-0.88, 0.22], [-0.78, 0.28], [0.8, 0.24], [0.9, 0.29]], 0, '#8fae4c', 0, 0.012), sheetOf(reeds(-0.93, -0.6, 0, 0.12, 22).concat(reeds(0.62, 0.93, 0, 0.12, 22)), mood.tone('#7d9040', 0), 0.004), ...stones(making, [[-0.66, 0.12, 0.05], [0.7, 0.14, 0.055]], '#a08a72', 0, 0.026)];
    return {
      layers: [sky, upright(-0.52, back), upright(-0.4, pool), upright(-0.27, low), upright(0.52, front)],
      ground: { colour: mood.tone('#dcb884').top, far: mood.tone('#4f8f92', 0.1).top, drawn: 'sand', flat: [
        { colour: mood.tone('#5f9ea0', 0.05).top, shapes: [{ ring: [...line(24, (t) => { const x = -0.96 + 1.92 * t; return [x, -0.02 + 0.07 * Math.cos(x * 3.2 + s) + 0.015 * Math.sin(x * 11)] as [number, number]; }), [0.96, -0.7], [-0.96, -0.7]] }] },
        { colour: mood.tone('#cfe6da', 0).top, shapes: [{ ring: ribbon(line(40, (t) => { const x = -0.95 + 1.9 * t; return [x, 0 + 0.07 * Math.cos(x * 3.2 + s) + 0.015 * Math.sin(x * 11)] as [number, number]; }), 0.012) }, ...count(9, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.36, -0.12), between(d, 0.03, 0.08), 12, 0.09) }))] },
        { colour: mood.tone('#c79e6c', 0.02).top, shapes: count(26, () => ({ ring: circle(between(d, -0.88, 0.88), between(d, 0.12, 0.62), between(d, 0.008, 0.02), 8, 0.6) })) },
      ] },
      rows: rows({ back: { z: -0.33, on: () => 0.04, far: 0.2, tall: 0.2 }, middle: { z: -0.12 }, air: { on: () => 0.92 } }),
    };
  },
});

/* ---- A rock on a hill, where the wolves meet ---- */

const councilRock = outside({
  when: 'on a bare hilltop of flat rocks and boulders above the jungle, where animals hold a council in the light of the full moon: one high rock for whoever leads them, forest far below, long grass; the wolves of The Jungle Book, a gathering, a sacrifice; for a temple that is overgrown take "temple"',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const stone = pick(d, ['#a89a8c', '#9c9690']);
    const sky = heaven(making, { clouds: 1, sunAt: [-s * 0.42, 0.86] });
    /** A block of stone: a top that catches the light, a wall with cracks and beds in it. */
    const block = (x: number, y: number, w: number, h: number, far: number, lift: number): Card[] => {
      const j = () => between(d, -0.018, 0.018);
      const top: Spot[] = [[x - w * 0.5, y + h * 0.82 + j()], [x - w * 0.36, y + h * 0.97 + j()], [x - w * 0.05, y + h], [x + w * 0.3, y + h * 0.95 + j()], [x + w * 0.48, y + h * 0.78 + j()]];
      const lip: Spot[] = [[x + w * 0.42, y + h * 0.72], [x + w * 0.1, y + h * 0.8], [x - w * 0.2, y + h * 0.78], [x - w * 0.44, y + h * 0.72]];
      return [
        sheetOf([{ ring: [[x - w * 0.52, y], [x - w * 0.53, y + h * 0.4 + j()], ...top, [x + w * 0.53, y + h * 0.4 + j()], [x + w * 0.5, y]] }], mood.tone(shift(stone, -0.09), far, { high: y + h, low: mood.tone(shift(stone, -0.24), far).top }), lift), sheetOf([{ ring: [...top, ...lip] }], mood.tone(shift(stone, 0.1), far), lift + 0.006),
        sheetOf([[-0.24, 0.7], [0.14, 0.74], [0.34, 0.66]].map(([a, b]) => ({ ring: rope([[x + w * a, y + h * b], [x + w * (a + 0.03), y + h * b * 0.66], [x + w * (a - 0.02), y + h * 0.1]], 0.009, 0.003) })), mood.tone(shift(stone, -0.28), far), lift + 0.004, { thick: 0.002 }), sheetOf(count(3, (n) => ({ ring: leaf(x - w * (0.3 - n * 0.28), y + h * (0.7 - (n % 2) * 0.3), w * 0.13, between(d, -0.3, 0.3) + (n % 2 ? 3.1 : 0), 0.3) })), mood.tone('#7a8a58', far), lift + 0.008, { thick: 0.003 }),
      ];
    };
    const hills = [sheetOf([treeline(d, rolling(d, 0.36, 0.46), 'leaf', 0.05)], mood.tone('#6f8f78', 0.62), 0), sheetOf([treeline(d, rolling(d, 0.25, 0.33), 'leaf', 0.07)], mood.tone('#4f7a5c', 0.42), 0.012)];
    const palm = (x: number, y: number, h: number): { ring: Ring }[] => [{ ring: rope([[x, y - 0.12], [x + 0.012, y + h * 0.5], [x + 0.004, y + h]], 0.014, 0.008) }, ...count(9, (n) => ({ ring: leaf(x + 0.004, y + h, h * 0.62, -0.5 + n * 0.52, 0.16) }))];
    const below = [sheetOf([...palm(-s * 0.78, 0.28, 0.2), ...palm(s * 0.84, 0.26, 0.24), ...palm(-s * 0.58, 0.24, 0.14)], mood.tone('#41684e', 0.3), 0), sheetOf([treeline(d, rolling(d, 0.16, 0.22), 'leaf', 0.08)], mood.tone('#3f6a4c', 0.26), 0.008)];
    const rocks = [...block(s * 0.34, 0, 0.5, 0.36, 0.14, 0.004), ...block(s * 0.72, 0, 0.42, 0.24, 0.1, 0.02), ...block(-s * 0.62, 0, 0.56, 0.17, 0.12, 0.004), ...block(-s * 0.86, 0, 0.2, 0.27, 0.16, 0), ...block(-s * 0.16, 0, 0.36, 0.1, 0.08, 0.02)];
    const grass = new Pile(making, 0);
    const tuft = (x: number, h: number, n: number) => grass.put(3, pick(d, ['#a8a45c', '#8f9a54']), count(n, (k) => { const a = (k - (n - 1) / 2) * 0.17; return rope([[x + a * 0.05, 0], [x + a * h * 0.6, h * 0.6], [x + a * h * 1.5, h * (1 - Math.abs(a) * 0.4)]], 0.011, 0.002); }));
    tuft(-0.82, 0.17, 9); tuft(-0.68, 0.11, 7); tuft(0.82, 0.18, 9); tuft(0.68, 0.1, 7);
    return {
      layers: [sky, upright(-0.54, hills), upright(-0.42, below), upright(-0.3, rocks), { ...grass.layer(0.5) }, upright(0.53, stones(making, [[-0.76, 0.2, 0.075], [0.78, 0.22, 0.08], [0.6, 0.09, 0.035]], '#9a8f84', 0, 0.004))],
      ground: { colour: mood.tone(shift(stone, 0.08)).top, far: mood.tone(shift(stone, -0.02), 0.1).top, drawn: 'sand', flat: [
        { colour: paper(making, shift(stone, -0.08)), shapes: count(9, () => { const [x, z, a] = [between(d, -0.86, 0.86), between(d, -0.2, 0.58), between(d, -0.5, 0.5)]; return { ring: ribbon([[x, z], [x + 0.13 * Math.cos(a), z + 0.07 * Math.sin(a) + 0.02], [x + 0.3 * Math.cos(a), z + 0.13 * Math.sin(a)]], 0.012, 0.003) }; }) },
        { colour: paper(making, shift(stone, 0.17)), shapes: count(9, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.1, 0.55), between(d, 0.06, 0.15), 9, 0.45) })) },
        { colour: paper(making, '#8a9a5c'), shapes: count(12, () => ({ ring: circle(between(d, -0.9, 0.9), between(d, -0.2, 0.62), between(d, 0.02, 0.05), 9, 0.5) })) },
      ] },
      rows: rows({ back: { z: -0.36, on: () => 0.2, far: 0.24, tall: 0.18 }, middle: { z: -0.08 }, air: { on: () => 0.95 } }),
    };
  },
});

/* ---- A beach without a hill in sight ---- */

const flatBeach = outside({
  when: 'a wide flat beach on a level coast: sand, low dunes with marram grass, a grey sea with herring boats, nets hung up to dry, tarred posts, gulls, a windmill far off, no cliffs anywhere; Yarmouth and Mr Peggotty’s boat (David Copperfield), the North Sea, Holland, Zeeland, Denmark; with cliffs take "coast"',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const own = '#5f93a0';
    const sand = '#ead2a4';
    const sky = heaven(making, { clouds: 4 });
    const hull = (x: number, y: number, k: number, colour: string, sail: string, far: number, lift: number): Card[] => [
      sheetOf([{ ring: soft([[x - 0.1 * k, y + 0.045 * k], [x, y + 0.03 * k], [x + 0.11 * k, y + 0.05 * k], [x + 0.075 * k, y], [x - 0.07 * k, y]], 3) }, { ring: rope([[x - 0.005 * k, y + 0.03 * k], [x - 0.002 * k, y + 0.26 * k]], 0.008 * k, 0.005 * k) }], mood.tone(colour, far), lift, { part: `boat${lift}` }), sheetOf([{ ring: [[x + 0.006 * k, y + 0.235 * k], [x + 0.085 * k, y + 0.19 * k], [x + 0.095 * k, y + 0.07 * k], [x + 0.006 * k, y + 0.06 * k]] }, { ring: [[x - 0.012 * k, y + 0.22 * k], [x - 0.012 * k, y + 0.07 * k], [x - 0.085 * k, y + 0.075 * k]] }], mood.tone(sail, far), lift + 0.005, { part: `boat${lift}` })];
    const spit = -s * 0.62;
    const sea = [...horizon(making, 0.27, undefined, 0, own), sheetOf([{ ring: [[spit - 0.4, 0.262], [spit - 0.2, 0.285], [spit + 0.1, 0.28], [spit + 0.32, 0.264]].map(([x, y]) => [Math.max(-HALF, Math.min(HALF, x)), y] as Spot) }], mood.tone('#a8ac7a', 0.55), 0.04),
      // A mill on the last bit of land.
      sheetOf([{ ring: [[spit - 0.028, 0.28], [spit + 0.028, 0.28], [spit + 0.017, 0.375], [spit - 0.017, 0.375]] }, { ring: circle(spit, 0.378, 0.0185, 12) }], mood.tone('#8a6a58', 0.48), 0.045), sheetOf(count(4, (n) => { const a = 0.5 + (n * Math.PI) / 2; return { ring: beam([spit, 0.378], [spit + 0.085 * Math.cos(a), 0.378 + 0.085 * Math.sin(a)], 0.012) }; }), mood.tone('#f1e6cc', 0.4), 0.052, { thick: 0.003, move: { how: 'turn', far: 1, takes: 40, about: [spit, 0.378] as [number, number] } }),
      ...hull(-s * 0.08, 0.25, 0.62, '#4a3a3a', '#b5654a', 0.4, 0.056), ...hull(s * 0.24, 0.262, 0.4, '#4a3a3a', '#d8b98a', 0.5, 0.05), ...hull(-s * 0.33, 0.258, 0.36, '#4a3a3a', '#b5654a', 0.5, 0.05)];
    const surf = [sheetOf([{ ring: [[-HALF, 0], [HALF, 0], ...line(50, (t) => { const x = HALF - 2 * HALF * t; return [x, 0.135 + 0.008 * Math.sin(x * 15)] as [number, number]; })] }], mood.tone('#6fa3a8', 0.3), 0), sheetOf([0.06, 0.1].map((y, n) => ({ ring: ribbon(line(50, (t) => { const x = -HALF + 2 * HALF * t; return [x, y + 0.012 * Math.abs(Math.sin(x * (7 + n * 2) + n))] as [number, number]; }), 0.012) })), mood.tone('#fbf6ea', 0.2), 0.006, { thick: 0.003, move: { how: 'bob', far: 0.004, takes: 5 } })];
    const blades = (x: number, y: number, h: number, n: number): { ring: Ring }[] => count(n, (k) => { const a = (k - (n - 1) / 2) * 0.2 + s * 0.24; return { ring: rope([[x + (k - n / 2) * 0.006, y], [x + a * h * 0.5, y + h * 0.62], [x + a * h * 1.35, y + h * (0.98 - Math.abs(a) * 0.35)]], 0.008, 0.0015) }; });
    const mound = (at: number, w: number, h: number): Spot[] => line(24, (t) => { const x = at - w + 2 * w * t; return [Math.max(-HALF, Math.min(HALF, x)), h * Math.cos(((t - 0.5) * Math.PI)) ** 1.4 * (1 + 0.1 * Math.sin(t * 13))] as [number, number]; });
    const dunes = [sheetOf([{ ring: [...mound(-s * 0.8, 0.42, 0.18)] }, { ring: [...mound(s * 0.88, 0.34, 0.13)] }], mood.tone('#e0c794', 0.16), 0.004), sheetOf([-0.95, -0.86, -0.76, -0.66, -0.56].flatMap((x, n) => blades(s * x * 0.98, 0.1 + 0.07 * Math.cos((x + 0.8) * 3.6), between(d, 0.07, 0.11), 7 + (n % 2) * 2)).concat([0.72, 0.82, 0.9].flatMap((x) => blades(s * x, 0.09, between(d, 0.06, 0.09), 7))), mood.tone('#9aa463', 0.16), 0.0, { thick: 0.003, move: { how: 'rock', far: 0.008, takes: 4, about: [0, 0.1] as [number, number] } }),
      // Nets on poles, tarred posts in a row down to the water.
      sheetOf([-0.42, -0.24].map((x) => ({ ring: rope([[s * x, 0], [s * x + 0.004, 0.2]], 0.014, 0.01) })), mood.tone('#6a4a34', 0.14), 0.012), sheetOf(count(6, (n) => ({ ring: rope([[s * (-0.42 + n * 0.036), 0.19 - 0.02 * Math.sin((n / 5) * Math.PI)], [s * (-0.415 + n * 0.034), 0.05]], 0.0035) })).concat(count(5, (n) => ({ ring: rope(line(7, (t) => [s * (-0.42 + 0.18 * t), 0.19 - n * 0.032 - 0.024 * Math.sin(t * Math.PI)] as [number, number]), 0.0035) }))), mood.tone('#8a7a62', 0.14), 0.01, { thick: 0.0015 })];
    const front = new Pile(making, 0);
    front.put(1, '#e6cd9a', [mound(-s * 0.82, 0.3, 0.075), mound(s * 0.84, 0.24, 0.06)]).put(0.6, '#a3a75f', [-0.8, -0.73, -0.66].flatMap((x) => blades(s * x, 0.045, between(d, 0.12, 0.17), 9)).concat([0.74, 0.82].flatMap((x) => blades(s * x, 0.035, between(d, 0.1, 0.14), 8))).map((q) => q.ring));
    // An anchor that nobody needs, and a lobster pot.
    front.put(3, '#5a5660', [rope([[s * 0.56, 0.012], [s * 0.66, 0.1]], 0.012, 0.01), rope([[s * 0.5, 0.05], [s * 0.535, 0.012], [s * 0.6, 0.01], [s * 0.625, 0.035]], 0.012, 0.008), beam([s * 0.628, 0.105], [s * 0.675, 0.072], 0.009)]);
    return {
      layers: [sky, upright(-0.54, sea), upright(-0.44, surf), upright(-0.32, dunes), front.layer(0.51)],
      ground: { colour: mood.tone(sand).top, far: mood.tone(sand, 0.1).top, drawn: 'sand', flat: [
        { colour: paper(making, '#f4e3bd'), shapes: count(10, () => ({ ring: circle(between(d, -0.86, 0.86), between(d, -0.24, 0.6), between(d, 0.07, 0.17), 14, 0.25) })) }, { colour: paper(making, '#d2b583'), shapes: count(16, () => { const [x, z] = [between(d, -0.8, 0.8), between(d, -0.24, 0.6)]; return { ring: ribbon([[x, z], [x + 0.07, z + 0.01], [x + 0.15, z]], 0.007, 0.001) }; }) }, { colour: paper(making, '#fbf3e4'), shapes: count(16, () => ({ ring: circle(between(d, -0.88, 0.88), between(d, -0.1, 0.62), between(d, 0.006, 0.011), 7, 0.7) })) },
      ] },
      rows: rows({ back: { z: -0.39, on: () => 0.06, far: 0.24, tall: 0.2 }, middle: { z: -0.12 }, air: { on: () => 0.92 } }),
    };
  },
});

export const TALES: Record<string, Place> = { ...ROOMS_OF_TALES, monastery: finished(monastery), 'broken plain': chasms, 'bay lawn': finished(bayLawn), manor: finished(manor), 'clay town': finished(clayTown), 'hill above the town': finished(hillAbove), 'reed pools': reedPools, 'council rock': councilRock, 'flat beach': flatBeach };
