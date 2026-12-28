/** Four places that the second wave asked for: the half round square in Seville, a hall with a machine sunk into its floor, a school cellar where potions are brewed, and the top of a castle wall. */
import { arch, between, box, circle, cloud, line, star } from '../draw';
import { blend, shift } from '../colour';
import type { Ring } from '../cut';
import type { Card, Flat } from '../scene';
import { finished, prop } from './abroad';
import { HALF, heaven, sunIn, type Making, type Place } from './common';
import { horizon } from './land';
import { outside } from './nature';
import { around, band, bounds, flame, flow, frame, grown, leaf as petal, many, pick, rect, ribbon, room, soft, stand, tools, turned, within, type High, type Shape } from './room';
import { battlement, beam, bush, GLASS, glow, ground, count, lamps, lathe, leaf, mix, palm, pigeons, Pile, pools, rope, rows, shrub, side, SNOW, thin, type Spot } from './town';

const two = [-1, 1] as const;
const paper = ({ mood }: Making, colour: string, far = 0.06) => mood.tone(mood.weather === 'snow' ? blend(colour, SNOW, 0.75) : colour, far).top;

/* ---- The Plaza de España in Seville ---- */

const [BRICK, SAND, BLUE, GOLD] = ['#cb7a4d', '#f3dfb8', '#2f6ba3', '#e3ae3f'];

/** One of the two towers: a shaft of brick with belts of tiles, a loggia, a lantern of eight sides, and a cap like a bell. */
function campanile(p: Pile, x: number, wide: number, high: number) {
  const w = wide / 2;
  const at = (t: number) => high * t;
  const belts = [0.2, 0.37, 0.54];
  p.put(2, BRICK, [box(x, 0, wide, at(0.6))]).put(2.4, shift(BRICK, -0.07), [box(x + w * 0.76, 0, w * 0.48, at(0.6))], { thick: 0.003 });
  // Between the belts of blue and white lie long blind arches, with a window in each.
  const panels = [[0.03, 0.15], [0.225, 0.13], [0.395, 0.13]] as const;
  p.put(3, shift(BRICK, -0.1), panels.flatMap(([y, h]) => two.map((k) => arch(x + k * w * 0.4, at(y), w * 0.5, at(h), 8))), { thick: 0.002 });
  const windows = panels.slice(1).flatMap(([y, h]) => two.map((k) => arch(x + k * w * 0.4, at(y + h * 0.22), w * 0.26, at(h * 0.56), 7)));
  p.put(3.5, GLASS, windows, { thick: 0.002 }).lit(windows.filter(() => p.home(0.5)), 3.7);
  p.put(3.6, SAND, [...two.flatMap((k) => count(13, (n) => box(x + k * w * (n % 2 ? 0.9 : 0.86), at(0.012 + n * 0.0448), w * (n % 2 ? 0.2 : 0.28), at(0.026)))), ...belts.flatMap((y) => [box(x, at(y - 0.008), wide * 1.1, at(0.009)), box(x, at(y + 0.016), wide * 1.1, at(0.009))])], { thick: 0.003 });
  p.put(4, BLUE, belts.map((y) => box(x, at(y + 0.001), wide * 1.04, at(0.015))), { thick: 0.002 });
  // A balcony, and over it the loggia where one looks through.
  p.put(4.4, SAND, [box(x, at(0.6), wide * 1.24, at(0.016)), lathe(x, at(0.58), [[w * 1.0, 0], [w * 1.2, at(0.02)]]), box(x, at(0.638), wide * 1.2, at(0.008)), ...count(9, (n) => box(x + (n - 4) * w * 0.28, at(0.612), w * 0.09, at(0.03)))]);
  const [lw, open] = [w * 0.86, two.map((k) => arch(x + k * w * 0.38, at(0.63), w * 0.42, at(0.105), 10))];
  p.put(2, BRICK, [{ ring: box(x, at(0.6), lw * 2, at(0.18)), holes: open }]).put(3.6, SAND, [...open.map((o) => ({ ring: [...o].map(([a, b]) => [a, b] as const), holes: [] })).slice(0, 0), ...[-0.94, 0, 0.94].map((k) => box(x + k * lw, at(0.62), w * 0.12, at(0.135))), box(x, at(0.757), lw * 2.2, at(0.012)), box(x, at(0.78), lw * 2.3, at(0.013))]).put(4, BLUE, [box(x, at(0.768), lw * 2.1, at(0.013))], { thick: 0.002 });
  p.put(3.6, SAND, two.flatMap((k) => [lathe(x + k * lw * 1.0, at(0.792), [[w * 0.09, 0], [w * 0.05, at(0.012)], [w * 0.09, at(0.022)], [0, at(0.055)]])]));
  // The lantern and its cap.
  const [ew, holes] = [w * 0.58, [-0.62, 0, 0.62].map((k) => arch(x + k * w * 0.52, at(0.805), w * (k ? 0.17 : 0.26), at(0.062), 8))];
  p.put(2, shift(SAND, -0.02), [{ ring: box(x, at(0.79), ew * 2, at(0.095)), holes }]).put(3.2, SAND, [box(x, at(0.878), ew * 2.26, at(0.012))]).put(3.4, BLUE, [box(x, at(0.89), ew * 2.0, at(0.009))], { thick: 0.002 });
  p.put(2.6, p.open('#4d7f9c', 0.4), [lathe(x, at(0.895), [[ew * 0.96, 0], [ew * 0.98, at(0.012)], [ew * 0.8, at(0.034)], [ew * 0.42, at(0.052)], [ew * 0.26, at(0.066)], [ew * 0.3, at(0.074)], [ew * 0.1, at(0.092)], [0.001, at(0.1)]])]).put(3, '#7fb0c4', [lathe(x - ew * 0.34, at(0.9), [[ew * 0.12, 0], [ew * 0.13, at(0.012)], [ew * 0.07, at(0.03)], [0, at(0.036)]])], { thick: 0.002 });
  p.put(3.2, GOLD, [circle(x, at(0.998), w * 0.11, 10), box(x, at(1), w * 0.05, at(0.045)), [[x, at(1.03)], [x + w * 0.42, at(1.024)], [x + w * 0.34, at(1.034)], [x + w * 0.42, at(1.044)], [x, at(1.038)]]], { part: `vane${x > 0 ? 1 : 0}`, thick: 0.003 });
  p.put(1, '#5a3a34', [box(x, 0, wide * 0.4, at(0.13))]);
}
/** A little bridge from the side, with a railing of blue and white earthenware. */
function tiledBridge(p: Pile, x: number, wide: number, high: number) {
  const w = wide / 2;
  const deck = (u: number) => high * (0.24 + 0.4 * (1 - Math.abs(u) ** 1.9));
  const along = (from: number, to: number, a = 1): Ring => [...line(20, (t) => [x + w * a * (2 * t - 1), deck((2 * t - 1) * a) + from] as [number, number]), ...line(20, (t) => [x + w * a * (1 - 2 * t), deck((1 - 2 * t) * a) + to] as [number, number])];
  const under: Ring = [[x - w * 0.52, 0], [x + w * 0.52, 0], ...line(14, (t) => [x + w * 0.52 * Math.cos(t * Math.PI), high * 0.44 * Math.sin(t * Math.PI) ** 0.9] as [number, number])];
  p.put(2, BRICK, [{ ring: [[x - w, 0], ...line(20, (t) => [x + w * (2 * t - 1), deck(2 * t - 1)] as [number, number]), [x + w, 0]], holes: [under] }]);
  p.put(3, SAND, [along(-high * 0.02, high * 0.045), { ring: [...line(16, (t) => [x + w * 0.62 * Math.cos(t * Math.PI), high * 0.53 * Math.sin(t * Math.PI) ** 0.9] as [number, number]), ...line(16, (t) => [x - w * 0.52 * Math.cos(t * Math.PI), high * 0.44 * Math.sin(t * Math.PI) ** 0.9] as [number, number])] }]);
  const posts = [-0.96, -0.5, 0, 0.5, 0.96];
  const spots = count(25, (n) => -0.94 + (n * 1.88) / 24).filter((u) => posts.every((q) => Math.abs(u - q) > 0.05));
  p.put(3.4, '#f7f1e2', spots.map((u) => lathe(x + u * w, deck(u) + high * 0.04, [[high * 0.012, 0], [high * 0.026, high * 0.07], [high * 0.011, high * 0.13], [high * 0.02, high * 0.2]])), { thick: 0.003 }).put(3.8, BLUE, [...spots.map((u) => box(x + u * w, deck(u) + high * 0.085, high * 0.044, high * 0.035)), along(high * 0.255, high * 0.275, 0.98)], { thick: 0.002 });
  p.put(4, SAND, posts.map((u) => box(x + u * w, deck(u), high * 0.09, high * 0.3))).put(3.6, '#f7f1e2', [along(high * 0.22, high * 0.265)], { thick: 0.003 }).put(4.4, BLUE, posts.flatMap((u) => [box(x + u * w, deck(u) + high * 0.08, high * 0.05, high * 0.13), lathe(x + u * w, deck(u) + high * 0.3, [[high * 0.03, 0], [high * 0.05, high * 0.05], [high * 0.02, high * 0.09], [0, high * 0.12]])]), { thick: 0.002 });
}
/** An orange tree as they stand in the streets there: a white foot, a round crown, and it is full. */
function orangeTree(p: Pile, x: number, high: number, level = 2) {
  const { d } = p;
  const r = high * 0.27;
  const y = high - r * 1.02;
  p.put(level, '#7a5a42', [rope([[x, 0], [x + high * 0.012, high * 0.3], [x - high * 0.005, y]], high * 0.05, high * 0.034), rope([[x, high * 0.34], [x + r * 0.5, y - r * 0.2]], high * 0.026, high * 0.014), rope([[x, high * 0.32], [x - r * 0.5, y - r * 0.2]], high * 0.026, high * 0.014)]).put(level + 0.3, '#f6f0e0', [[[x - high * 0.032, 0], [x + high * 0.032, 0], [x + high * 0.026, high * 0.2], [x - high * 0.024, high * 0.2]]]);
  const more = { part: `orange${x.toFixed(1)}`, move: { how: 'rock', far: 0.008, takes: 5, about: [x, 0] as [number, number] } } as const;
  const green = p.open('#3f7a45', 0.55);
  p.put(level + 1, shift(green, -0.05), [bush(d, x, y, r, 13, 0.94)], more).put(level + 1.7, green, [bush(d, x - r * 0.12, y + r * 0.14, r * 0.8, 11, 0.9)], more);
  const spots = count(26, (n) => { const [a, q] = [n * 2.4, r * 0.88 * Math.sqrt((n + 0.5) / 26)]; return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.92] as const; });
  p.put(level + 2.2, shift(green, 0.08), spots.filter((_, n) => n % 2 === 0).flatMap(([a, b]) => [leaf(a, b, r * 0.24, between(d, 0, 6.2)), leaf(a, b, r * 0.2, between(d, 0, 6.2))]), { ...more, thick: 0.003 });
  p.put(level + 2.8, '#ef8a2c', spots.filter((_, n) => n % 2).map(([a, b]) => circle(a, b, r * 0.1, 11)), { ...more, thick: 0.005 }).put(level + 3.2, '#ffc46a', spots.filter((_, n) => n % 2).map(([a, b]) => circle(a - r * 0.03, b + r * 0.035, r * 0.032, 7)), { ...more, thick: 0.0015 });
}

const seville: Place = {
  when: 'a square in Seville: the Plaza de España, one long curved building of brick with arcades and a slim tower at either end, a canal with a little bridge of blue and white tiles, orange trees, blazing sun; Andalusia and the south of Spain (Digital Fortress, Carmen, Don Juan, Figaro)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const snow = mood.weather === 'snow';
    // Palms and pines of the park behind it.
    const park = new Pile(making, 0.5);
    park.put(1, '#5d7f55', count(16, (n) => bush(d, -0.78 + n * 0.104, 0.34 + 0.1 * Math.abs(n / 7.5 - 1) + between(d, 0, 0.05), between(d, 0.075, 0.11), 9)));
    palm(park, -way * 0.36, 0.74, 2);
    palm(park, way * 0.47, 0.66, 2);
    // One building in a half circle: in the middle it is far away and low, and it comes nearer to both sides.
    const u = (x: number) => Math.min(1, Math.abs(x) / 0.8) ** 1.6;
    const tall = (x: number) => mix(0.29, 0.5, u(x));
    const foot = (x: number) => mix(0.085, 0.0, u(x));
    const at = (x: number, v: number): Spot => [x, foot(x) + v * tall(x)];
    const strip = (a: number, b: number, from: number, to: number): Ring => [...line(24, (t) => [...at(mix(from, to, t), a)] as [number, number]), ...line(24, (t) => [...at(mix(to, from, t), b)] as [number, number])];
    /** Drawn upright round the middle of its own foot, as high as this part of the building is there. */
    const bay = (x: number, v: number, ring: Ring): Ring => ring.map(([a, b]) => { const px = x + a * tall(x); return [px, foot(px) + (v + b) * tall(px)] as const; });
    const wing = new Pile(making, 0.2);
    const bays: number[] = [];
    for (let x = 0.155; x < 0.8; ) { const w = 0.2 * tall(x + 0.03); bays.push(x + w / 2); x += w; }
    const every = two.flatMap((k) => bays.map((x) => x * k));
    const arcs = every.map((x) => bay(x, 0.0, arch(0, 0, 0.135, 0.36, 12)));
    const panes = every.map((x) => bay(x, 0.545, arch(0, 0, 0.075, 0.185, 9)));
    // In the shade of the arcade are doors, and lamps.
    wing.put(0, '#6f3b30', two.map((k) => strip(0, 0.42, k * 0.14, k * 0.84))).put(0.5, '#8f5140', every.map((x) => bay(x, 0, box(0.03, 0, 0.06, 0.4))), { thick: 0.002 }).put(0.7, '#45272a', every.filter((_, n) => n % 2).map((x) => bay(x, 0, arch(-0.02, 0, 0.055, 0.22, 7))), { thick: 0.002 });
    if (wing.night) wing.lit(every.filter((_, n) => n % 2 === 0).map((x) => bay(x, 0.2, circle(0, 0, 0.026, 9))), 1, '#ffc566');
    // It stands on steps.
    wing.put(2, '#e6cfa4', [[[-0.86, 0], [0.86, 0], ...line(40, (t) => [...at(mix(0.86, -0.86, t), 0.004)] as [number, number])]]).put(2.5, shift(SAND, 0.02), [0.34, 0.68, 1].map((q): Ring => [...line(30, (t) => [mix(-0.8, 0.8, t), foot(mix(-0.8, 0.8, t)) * q + 0.002] as [number, number]), ...line(30, (t) => [mix(0.8, -0.8, t), foot(mix(0.8, -0.8, t)) * (q - 0.09)] as [number, number])]), { thick: 0.002 });
    for (const k of two) wing.put(2, BRICK, [{ ring: strip(0, 0.88, k * 0.14, k * 0.84), holes: [...arcs, ...panes].filter((r) => r[0][0] * k > 0) }]);
    wing.put(0.2, GLASS, two.map((k) => strip(0.5, 0.78, k * 0.15, k * 0.83))).lit(panes.filter(() => wing.home(0.75)).map((r) => { const [x, y] = [(r[0][0] + r[1][0]) / 2, r[0][1]]; return box(x, y - 0.004, tall(x) * 0.09, tall(x) * 0.2); }), 1);
    // White columns two by two, arches of pale stone, and over them a belt of tiles.
    const between2 = two.flatMap((k) => [0, ...bays].map((_, n) => (n === 0 ? bays[0] - 0.1 * tall(bays[0]) : n === bays.length ? bays[n - 1] + 0.1 * tall(bays[n - 1]) : (bays[n - 1] + bays[n]) / 2)).map((x) => x * k));
    wing.put(3, SAND, [...between2.flatMap((x) => two.map((q) => bay(x, 0, lathe(q * 0.014, 0, [[0.012, 0], [0.012, 0.012], [0.0075, 0.02], [0.0075, 0.268], [0.013, 0.29]])))), ...every.map((x) => bay(x, 0, [...line(10, (t) => [0.083 * Math.cos(t * Math.PI), 0.2925 + 0.083 * Math.sin(t * Math.PI)] as [number, number]), ...line(10, (t) => [-0.0675 * Math.cos(t * Math.PI), 0.2925 + 0.0675 * Math.sin(t * Math.PI)] as [number, number])]))], { thick: 0.003 });
    wing.put(3.3, SAND, two.flatMap((k) => [strip(0.405, 0.425, k * 0.14, k * 0.84), strip(0.475, 0.497, k * 0.14, k * 0.84), strip(0.835, 0.862, k * 0.14, k * 0.845), strip(0.965, 0.985, k * 0.14, k * 0.845)])).put(3.1, '#f7f1e2', two.map((k) => strip(0.42, 0.48, k * 0.14, k * 0.84)), { thick: 0.003 }).put(3.7, BLUE, every.flatMap((x) => [-0.066, -0.022, 0.022, 0.066].map((q) => bay(x, 0.434, [[q - 0.013, 0.016], [q, 0], [q + 0.013, 0.016], [q, 0.032]]))), { thick: 0.0015 });
    // Upstairs: windows in frames with a pilaster between them; on the roof a railing with vases.
    wing.put(3, SAND, every.map((x) => ({ ring: bay(x, 0.52, arch(0, 0, 0.108, 0.226, 9)), holes: [bay(x, 0.545, arch(0, 0, 0.075, 0.185, 9))] })), { thick: 0.003 }).put(2.8, shift(BRICK, 0.05), between2.map((x) => bay(x, 0.5, box(0, 0, 0.034, 0.335))), { thick: 0.003 });
    wing.put(2.4, SAND, every.flatMap((x) => [-0.075, -0.045, -0.015, 0.015, 0.045, 0.075].map((q) => bay(x, 0.86, box(q, 0, 0.015, 0.11)))), { thick: 0.003 }).put(3.5, SAND, between2.map((x) => bay(x, 0.86, lathe(0, 0, [[0.022, 0], [0.022, 0.125], [0.012, 0.135], [0.02, 0.16], [0.006, 0.18], [0, 0.205]]))));
    if (snow) wing.put(4, SNOW, two.map((k) => strip(0.98, 1.0, k * 0.14, k * 0.845)));
    // The gate in the middle: a high arch between columns, a shield of tiles, a gable and four little spires.
    const [gx, gy] = [0, foot(0)];
    const door = arch(gx, gy, 0.105, 0.235, 16);
    wing.put(0, '#4a2a30', [box(gx, gy, 0.16, 0.25)]).put(0.6, '#8a5040', [arch(gx, gy, 0.07, 0.17, 12)], { thick: 0.002 }).put(1.1, '#33202a', [arch(gx, gy, 0.05, 0.14, 10)], { thick: 0.002, ...(wing.night && { part: 'door', tone: { top: '#ffb861', glow: 1.2 }, shine: { at: [gx, gy + 0.1], wide: 0.6, much: 0.4, colour: '#ffb861' } }) });
    wing.put(4, BRICK, [{ ring: [...lathe(gx, gy, [[0.158, 0], [0.158, 0.405], [0.09, 0.41], [0.082, 0.46], [0.05, 0.475], [0.03, 0.505], [0, 0.515]])], holes: [door] }]);
    wing.put(4.6, SAND, [{ ring: arch(gx, gy, 0.135, 0.252, 16), holes: [door] }, ...[-0.135, -0.09, 0.09, 0.135].map((q) => lathe(gx + q, gy, [[0.014, 0], [0.014, 0.012], [0.008, 0.018], [0.0075, 0.262], [0.014, 0.278]])), box(gx, gy + 0.276, 0.33, 0.016), box(gx, gy + 0.32, 0.31, 0.006), box(gx, gy + 0.392, 0.34, 0.016), [...line(12, (t) => [gx + mix(-0.092, 0.092, t), gy + 0.408 + 0.115 * Math.sin(t * Math.PI) ** 1.3] as [number, number]), ...line(12, (t) => [gx + mix(0.078, -0.078, t), gy + 0.408 + 0.097 * Math.sin(t * Math.PI) ** 1.3] as [number, number])], ...[-0.146, -0.098, 0.098, 0.146].map((q) => lathe(gx + q, gy + 0.405, [[0.011, 0], [0.011, 0.02], [0.005, 0.03], [0.009, 0.045], [0, 0.09]])), lathe(gx, gy + 0.515, [[0.012, 0], [0.006, 0.014], [0.011, 0.028], [0, 0.07]])]);
    wing.put(5, BLUE, [box(gx, gy + 0.293, 0.31, 0.024), ...[-0.112, 0.112].map((q) => box(gx + q, gy + 0.335, 0.034, 0.048))], { thick: 0.002 }).put(5.4, '#f7f1e2', count(11, (n) => circle(gx - 0.14 + n * 0.028, gy + 0.305, 0.006, 8)), { thick: 0.0015 }).put(5, GLASS, [-0.048, 0.048].map((q) => arch(gx + q, gy + 0.33, 0.03, 0.054, 8)), { thick: 0.002 });
    wing.put(5, GOLD, [[[gx - 0.026, gy + 0.468], [gx + 0.026, gy + 0.468], [gx + 0.026, gy + 0.438], [gx, gy + 0.418], [gx - 0.026, gy + 0.438]]], { thick: 0.003 }).put(5.5, '#b23a34', [box(gx - 0.011, gy + 0.444, 0.018, 0.018), box(gx + 0.011, gy + 0.43, 0.014, 0.014)], { thick: 0.0015 });
    // The towers, and the tiled railing along the water.
    const towers = new Pile(making, 0.13);
    for (const k of two) campanile(towers, k * 0.79, 0.165, 1.04);
    const quay = new Pile(making, 0.13);
    const posts = count(9, (n) => -0.6 + n * 0.15);
    const stairs = (x: number) => 0.012 * (1 - (x / 0.62) ** 2);
    quay.put(1, '#f7f1e2', count(60, (n) => -0.6 + (n * 1.2) / 59).map((x) => lathe(x, stairs(x) + 0.006, [[0.0035, 0], [0.0062, 0.013], [0.003, 0.024], [0.005, 0.034]])), { thick: 0.002 }).put(2, SAND, [[...line(20, (t) => [mix(-0.62, 0.62, t), stairs(mix(-0.62, 0.62, t)) + 0.038] as [number, number]), ...line(20, (t) => [mix(0.62, -0.62, t), stairs(mix(0.62, -0.62, t)) + 0.047] as [number, number])], [[-0.63, 0], [0.63, 0], [0.63, 0.006], [0, 0.018], [-0.63, 0.006]], ...posts.map((x) => box(x, stairs(x), 0.02, 0.054))]).put(3, BLUE, posts.flatMap((x) => [box(x, stairs(x) + 0.014, 0.011, 0.024), lathe(x, stairs(x) + 0.054, [[0.006, 0], [0.01, 0.009], [0.004, 0.016], [0, 0.024]])]), { thick: 0.002 });
    lamps(quay, [-0.3, 0.3], 0.27, 0.012, 4);
    const water = new Pile(making, 0.08);
    tiledBridge(water, way * 0.64, 0.5, 0.2);
    prop(water, 'rowing boat', -way * 0.48, 0, 0.075, { way: -way, level: 3 });
    const near = new Pile(making, 0.04);
    orangeTree(near, -way * 0.81, 0.52);
    const edge = new Pile(making, 0);
    // A bench of tiles, as there is one for every province; and what fell from the tree.
    const bx = way * 0.76;
    edge.put(1, '#f7f1e2', [[[bx - 0.145, 0.05], [bx + 0.145, 0.05], [bx + 0.145, 0.19], ...line(12, (t) => [bx + mix(0.1, -0.1, t), 0.19 + 0.05 * Math.sin(t * Math.PI)] as [number, number]), [bx - 0.145, 0.19]]]).put(1.6, SAND, [box(bx, 0.186, 0.3, 0.012), { ring: line(14, (t) => [bx + 0.106 * Math.cos(t * Math.PI), 0.194 + 0.058 * Math.sin(t * Math.PI)] as [number, number]), holes: [line(14, (t) => [bx + 0.09 * Math.cos(t * Math.PI), 0.198 + 0.044 * Math.sin(t * Math.PI)] as [number, number])] }]);
    // On its back, in tiles, a town on a hill by the sea.
    edge.put(1.5, BLUE, [{ ring: box(bx, 0.092, 0.27, 0.088), holes: [box(bx, 0.101, 0.25, 0.07)] }, circle(bx, 0.217, 0.014, 14)], { thick: 0.003 }).put(1.3, '#a9d0dc', [box(bx, 0.1, 0.252, 0.072)], { thick: 0.002 }).put(1.9, GOLD, [[[bx - 0.125, 0.101], [bx + 0.125, 0.101], [bx + 0.125, 0.112], [bx + 0.06, 0.128], [bx, 0.118], [bx - 0.07, 0.136], [bx - 0.125, 0.12]], circle(bx + 0.09, 0.155, 0.009, 12)], { thick: 0.002 }).put(2.2, '#c9563c', [box(bx - 0.068, 0.133, 0.022, 0.02), box(bx - 0.046, 0.128, 0.016, 0.014), [[bx - 0.083, 0.152], [bx - 0.053, 0.152], [bx - 0.068, 0.165]]], { thick: 0.0015 });
    // The seat comes forward, and so do its arms.
    edge.put(3, SAND, [box(bx, 0.066, 0.33, 0.016), box(bx, 0, 0.33, 0.012)]).put(2.7, '#f7f1e2', [box(bx, 0.01, 0.31, 0.06)]).put(3.1, BLUE, count(8, (n) => box(bx - 0.126 + n * 0.036, 0.018, 0.028, 0.042)), { thick: 0.003 }).put(3.4, '#f3c95a', count(8, (n) => star(bx - 0.126 + n * 0.036, 0.039, 0.013, 4, 0.42)), { thick: 0.0015 });
    edge.put(3.8, SAND, two.map((k) => [[bx + k * 0.15, 0], [bx + k * 0.176, 0], [bx + k * 0.176, 0.112], [bx + k * 0.168, 0.124], [bx + k * 0.158, 0.124], [bx + k * 0.15, 0.112]] as Spot[])).put(4.1, BLUE, two.map((k) => lathe(bx + k * 0.163, 0.124, [[0.006, 0], [0.012, 0.01], [0.012, 0.018], [0.004, 0.028], [0, 0.036]])), { thick: 0.003 });
    shrub(edge, -way * 0.87, 0.02, 0.075, '#4c7f4a', 2);
    edge.put(3, '#ef8a2c', [[-0.73, 0.016], [-0.68, 0.014], [-0.62, 0.015]].map(([x, r]) => circle(way * x, r, r, 14))).put(3.6, '#ffc46a', [[-0.73, 0.016], [-0.68, 0.014], [-0.62, 0.015]].map(([x, r]) => circle(way * x - 0.004, r + 0.005, r * 0.34, 8)), { thick: 0.0015 }).put(3.6, '#3f7a45', [leaf(way * -0.68, 0.027, 0.03, 0.5)], { thick: 0.002 });
    pigeons(edge, [[way * 0.54, 0, -1]], 0.05, '#8b8f98', 4);
    // On the pages: the canal in a wide bow, its kerb, and rings of pale stone round the middle of the square.
    const [bank, shore] = [(x: number) => -0.37 + 0.12 * x * x, (x: number) => -0.2 + 0.1 * x * x];
    const between3 = (a: (x: number) => number, b: (x: number) => number): Ring => [...line(30, (t) => [mix(-1, 1, t), a(mix(-1, 1, t))] as [number, number]), ...line(30, (t) => [mix(1, -1, t), b(mix(1, -1, t))] as [number, number])];
    const blue = mood.tone(mood.time === 'dusk' ? '#3f7fa8' : blend('#3f8fa8', mood.low, 0.2), 0.12).top;
    const ringed = (r: number, wide: number): { ring: Ring; holes: Ring[] } => ({ ring: circle(0, 0.2, r, 56, 0.66), holes: [circle(0, 0.2, r - wide, 56, 0.66)] });
    const flat: Flat[] = [
      ...(snow ? [] : [
        { colour: paper(making, '#e2b98a'), shapes: [ringed(0.86, 0.2), ringed(0.42, 0.14)] }, { colour: paper(making, '#c98a62'), shapes: [ringed(0.875, 0.018), ringed(0.66, 0.018), ringed(0.43, 0.014), ringed(0.28, 0.014)] },
        { colour: paper(making, '#c98a62'), shapes: count(40, (n) => { const a = (n / 40) * Math.PI * 2; const p2 = (r: number, q: number): Spot => [r * Math.cos(a + q), 0.2 + r * 0.66 * Math.sin(a + q)]; return { ring: [p2(0.7, 0), p2(0.765, 0.035), p2(0.83, 0), p2(0.765, -0.035)] }; }) },
        { colour: paper(making, '#c98a62'), shapes: [{ ring: star(0, 0.2, 0.25, 8, 0.45).map(([a, b]) => [a, 0.2 + (b - 0.2) * 0.66] as const) }] }, { colour: paper(making, '#f8ead0'), shapes: [{ ring: star(0, 0.2, 0.15, 8, 0.5).map(([a, b]) => [a, 0.2 + (b - 0.2) * 0.66] as const) }] },
      ]),
      { colour: blue, shapes: [{ ring: between3(bank, shore) }] }, { colour: thin(shift(mood.low, 0.05), 0.5), shapes: count(22, (n) => { const x = -0.9 + n * 0.086; return { ring: box(x, mix(bank(x), shore(x), 0.25 + 0.5 * ((n * 0.62) % 1)), 0.07, 0.006) }; }) },
      { colour: paper(making, '#f6e6c4'), shapes: [{ ring: between3(shore, (x) => shore(x) + 0.03) }] }, { colour: paper(making, BLUE), shapes: count(44, (n) => { const x = -0.96 + n * 0.0446; return { ring: box(x, shore(x) + 0.009, 0.02, 0.012) }; }) },
      ...pools(mood, [[0, -0.05]], 0.3),
    ];
    return {
      layers: [heaven(making, { sunAt: mood.time === 'dusk' || mood.time === 'dawn' ? [way * 0.36, 0.72] : [way * 0.33, 0.93], clouds: mood.weather !== 'clear' ? 4 : mood.time === 'day' ? 0 : 1 }), park.layer(-0.53, 81, -1), wing.layer(-0.45, 81, -1), towers.layer(-0.39, 81, -1), quay.layer(-0.35, 81, -1), water.layer(-0.16, 80, -1), near.layer(0.06, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#f1d9ae', '#e9c795', 0.12, undefined, false, flat),
      rows: rows({ back: { z: -0.26, on: () => 0 }, middle: { z: -0.03 }, air: { on: () => 0.9 } }),
      fire: glow(mood, 0, 0.35, -0.2, 0.3),
    };
  },
};

/* ---- A computer as high as a house, sunk into the floor ---- */

const computerHall = room('in a round hall under a dome of glass, with the black rounded top of a giant computer that is sunk into the floor; glass rooms with screens along the wall, an office up a steel stair; a secret service that breaks codes, a data centre, a control room, a reactor (Digital Fortress)', (k) => {
  const { d, card, glows, lit } = k;
  const [cold, warm] = ['#8fe3ee', '#ffd28a'];
  const steel = '#6f8496';
  const deep = '#2c3f50';
  const [low, up] = [0.5, 0.6];
  const night = k.mood.time === 'night';
  const shone = (colour: string, glow: number, under = colour, high = 0.8): Card['tone'] => ({ top: colour, low: under, high, glow });
  // The far half of the dome: ribs that all go to its top, and rings that sag a little where they are furthest away.
  const on = (a: number, t: number): Spot => { const [x, r] = [0.905 * Math.sin(a) * Math.cos(t), Math.cos(a) * Math.cos(t)]; return [x, low + up * Math.sin(t) - 0.055 * r]; };
  const sky: Ring = [[-0.905, 0.1], [0.905, 0.1], ...line(40, (t) => [0.905 * Math.cos(t * Math.PI), low + up * Math.sin(t * Math.PI)] as [number, number])];
  const [ribs, rings] = [count(11, (n) => ((n - 5) / 5) * (Math.PI / 2)), [0, 0.3, 0.6, 0.9, 1.2]];
  const glass: Ring[][] = [[], []];
  const struts: Ring[] = [];
  for (let r = 0; r < rings.length - 1; r++) for (let n = 0; n < 10; n++) {
    const [a, b, c, e] = [on(ribs[n], rings[r]), on(ribs[n + 1], rings[r]), on(ribs[n + 1], rings[r + 1]), on(ribs[n], rings[r + 1])];
    const flip = (n + r) % 2 === 0;
    struts.push(beam(flip ? a : b, flip ? c : e, 0.006));
    const tri = flip ? [[a, b, c], [a, c, e]] : [[a, b, e], [b, c, e]];
    for (const q of tri) { const v = d(); if (v < 0.5) glass[v < 0.26 ? 0 : 1].push(q); }
  }
  const at: Spot = [0.34 * (d() < 0.5 ? -1 : 1), 0.83];
  const high: High = (x) => 0.445 + 0.075 * Math.abs(x / HALF) ** 2.2;
  const ringOf = (from: number, to: number) => band(high, from, to);
  // How high the glass room is: it comes nearer towards the side.
  const lift = (x: number) => mix(0.29, 0.385, (Math.abs(x) - 0.36) / 0.54);
  const slant = (x0: number, x1: number, a: number, b: number): Ring => [[x0, lift(x0) * a], [x1, lift(x1) * a], [x1, lift(x1) * b], [x0, lift(x0) * b]];
  const screens = [[-0.86, -0.755, 0.5, 0.82], [-0.735, -0.64, 0.5, 0.82], [-0.62, -0.535, 0.5, 0.82], [-0.515, -0.44, 0.5, 0.82]] as const;
  const [rx, ry] = [0.335, 0.5]; // the machine
  const hull = (s: number): Ring => line(40, (t) => { const a = Math.PI * t; return [rx * s * Math.cos(a), 0.035 + ry * s * Math.sin(a) ** 0.86] as [number, number]; });
  const seam = (q: number): Ring => rope(line(18, (t) => { const a = (t * Math.PI) / 2; return [rx * q * Math.cos(a), 0.035 + ry * Math.sin(a) ** 0.86] as [number, number]; }), 0.0045, 0.002);
  const stair = count(9, (n) => [0.42 + n * 0.031, 0.02 + n * 0.0475] as const);
  return {
    layers: [
      stand(-0.6, [
        { shapes: [{ ring: sky }], tone: { top: k.mood.top, low: k.mood.low, high: 1.05, glow: night ? 0.4 : 0.8 } },
        ...(night
          ? [{ shapes: many(70, () => { const [a, t] = [between(d, -1.3, 1.3), between(d, 0.1, 1.35)]; return { ring: star(...on(a, t), between(d, 0.005, 0.011)) }; }), tone: { top: '#fff0c0', glow: 1.6 }, lift: 0.008, thick: 0.002 }]
          : [{ ...card('#fbf7ea', [cloud(d, -at[0] * 1.1, 0.72, 0.3, 5), cloud(d, at[0] * 0.5, 0.6, 0.22, 4)], 0.009, 0.05, { thick: 0.003, move: { how: 'drift', far: 0.02, takes: 14 } }), tone: shone(blend('#ffffff', k.mood.low, 0.25), 0.8) }]),
        { shapes: [{ ring: circle(at[0], at[1], 0.06, 30) }], tone: { top: night ? k.mood.sun : blend(k.mood.sun, '#ffb42e', 0.4), glow: 1.3 }, lift: 0.014, part: 'sun', shine: { at: [at[0], at[1]], wide: 0.6, much: 0.5, colour: k.mood.sun } },
      ]),
      stand(-0.55, [
        // Every third pane has another tint.
        { shapes: [], tone: shone(cold, 0.5), lift: 0 },
        ...([[0, '#5fa5b8', 0.0], [1, '#a9d8de', 0.0012]] as const).map(([n, c, l]): Card => ({ shapes: glass[n].map((ring) => ({ ring })), tone: shone(blend(c, k.mood.top, night ? 0.72 : 0.42), night ? 0.32 : 0.6), lift: l, thick: 0.0015 })),
        card(blend(steel, '#dfeaee', 0.35), struts, 0.007, 0.1, { thick: 0.002 }),
        card(blend(steel, '#dfeaee', 0.2), [...ribs.map((a) => rope(line(16, (t) => [...on(a, t * 1.2)] as [number, number]), 0.013, 0.008)), ...rings.slice(1).map((t) => rope(line(30, (q) => [...on((q - 0.5) * Math.PI, t)] as [number, number]), 0.011))], 0.01, 0.08, { thick: 0.004 }),
        card(steel, [{ ring: [...line(44, (t) => [0.93 * Math.cos(t * Math.PI), low - 0.02 + (up + 0.045) * Math.sin(t * Math.PI)] as [number, number]), ...line(44, (t) => [-0.885 * Math.cos(t * Math.PI), low - 0.02 + up * Math.sin(t * Math.PI)] as [number, number])] }, circle(0, on(0, 1.2)[1] + 0.012, 0.062, 26, 0.5)], 0.016, 0.06),
        card(deep, [circle(0, on(0, 1.2)[1] + 0.012, 0.044, 24, 0.5)], 0.0225, 0.06, { thick: 0.002 }),
      ].filter((c) => c.shapes.length)),
      stand(-0.5, [
        card('#4b6478', [[[-HALF, 0], ...line(40, (t) => [HALF * (2 * t - 1), high(HALF * (2 * t - 1))] as [number, number]), [HALF, 0]]], 0, 0.1, { high: 0.5 }),
        card('#587389', count(15, (n) => { const x = -0.88 + n * 0.1257; return [[x - 0.052, 0.02], [x + 0.052, 0.02], [x + 0.052, high(x + 0.052) - 0.05], [x - 0.052, high(x - 0.052) - 0.05]] as Spot[]; }), 0.007, 0.1, { thick: 0.003 }),
        glows(warm, [ringOf(-0.034, -0.02)], 0.012, undefined, { always: true, thick: 0.002, tone: shone(warm, lit ? 1.2 : 0.9) }), card(shift(steel, 0.06), [ringOf(-0.018, 0.016)], 0.013, 0.06), card(shift(steel, 0.14), [ringOf(0.008, 0.02)], 0.02, 0.06, { thick: 0.003 }),
      ]),
      stand(-0.42, [
        // The room of glass where they work, with a wall of screens.
        glows('#24566a', [slant(-0.9, -0.36, 0.02, 1)], 0, [-0.62, 0.22, 1.1, 0.45, cold], { always: true, part: 'glassroom', tone: shone('#2d6477', 0.55, blend(cold, '#2d6477', 0.6), 0.36) }), glows('#eafcff', [slant(-0.88, -0.38, 0.92, 0.95)], 0.0065, undefined, { always: true, thick: 0.0015, part: 'glassroom', tone: shone('#f0fcff', 1.3) }),
        card('#142633', screens.map(([a, b, y0, y1]) => slant(a, b, y0, y1)), 0.0066, 0, { part: 'glassroom', tone: shone('#142836', 0.2) }), ...([[0, 2, cold], [1, 3, '#8ff0b0']] as const).map(([p, q, c], n) => glows(c, [p, q].map((m) => slant(screens[m][0] + 0.007, screens[m][1] - 0.007, 0.525, 0.795)), 0.0125 + n * 0.0002, undefined, { always: true, part: 'glassroom', thick: 0.0015, tone: shone(blend(c, '#17485a', 0.28), 1) })),
        card('#123846', screens.flatMap(([a, b], n) => { const w = b - a; const y = lift((a + b) / 2); return n % 2 ? many(5, (m) => rect(a + w * 0.16, y * (0.56 + m * 0.045), a + w * (0.4 + ((m * 7 + n) % 5) * 0.1), y * (0.575 + m * 0.045))) : [ribbon(line(14, (t) => [a + w * (0.14 + 0.72 * t), y * (0.66 + 0.075 * Math.sin(t * 11 + n) * Math.sin(t * 3.14))] as [number, number]), 0.005), rect(a + w * 0.14, y * 0.56, b - w * 0.14, y * 0.572)]; }), 0.0165, 0, { part: 'glassroom', thick: 0.0015, tone: shone('#123c4c', 0.3) }),
        card('#1b3444', [slant(-0.89, -0.37, 0.3, 0.35), ...[-0.81, -0.69, -0.58, -0.47].flatMap((x) => [rect(x - 0.004, 0.02, x + 0.004, 0.08), soft([[x - 0.034, 0.08], [x + 0.034, 0.08], [x + 0.03, 0.145], [x, 0.156], [x - 0.03, 0.145]], 3)])], 0.0168, 0, { part: 'glassroom', tone: shone('#1b3444', 0.25) }),
        card('#a9cbd6', [slant(-0.91, -0.35, 0.985, 1.05), slant(-0.91, -0.35, 0, 0.05), ...[-0.905, -0.765, -0.625, -0.49, -0.358].map((x) => slant(x - 0.004, x + 0.004, 0.03, 1))], 0.0225, 0, { part: 'glassroom', thick: 0.004, tone: shone(blend(cold, '#6c8ea0', 0.55), 0.45) }), card('#dff6fa', [[[-0.72, 0.06], [-0.7, 0.06], [-0.66, 0.31], [-0.68, 0.31]], [[-0.45, 0.05], [-0.438, 0.05], [-0.41, 0.27], [-0.422, 0.27]]], 0.0228, 0, { part: 'glassroom', thick: 0.0012, tone: shone(blend(cold, '#4f8494', 0.35), 0.6) }),
        // On the other side cabinets full of little lamps, a stair, and up there the office of whoever is in charge.
        card('#25323f', [0.72, 0.815, 0.905].map((x) => within(box(x, 0, 0.088, 0.36), [0, 0, 0.925, 1])), 0.0005), card('#3a4c5c', [0.72, 0.815, 0.9].flatMap((x) => count(6, (n) => within(box(x, 0.022 + n * 0.054, 0.07, 0.044), [0, 0, 0.918, 1]))), 0.0062, 0, { thick: 0.003 }), ...([['#8ff0b0', 0], ['#ffb04a', 1], [cold, 2]] as const).map(([c, m]) => glows(c, count(18, (n) => n).filter((n) => (n * 5 + (n >> 2)) % 3 === m).map((n) => circle([0.697, 0.792, 0.88][n % 3] + (n % 2) * 0.014, 0.046 + Math.floor(n / 3) * 0.054, 0.006, 8)), 0.0105 + m * 0.0002, undefined, { always: true, thick: 0.0015, tone: shone(c, 1.25) })),
        glows('#c98a4a', [rect(0.68, 0.44, 0.915, 0.665)], 0.0068, [0.8, 0.56, 0.8, 0.5, warm], { always: true, part: 'office', tone: shone('#d9964e', 0.8, warm, 0.66) }), card('#5a3a2c', [rect(0.745, 0.44, 0.88, 0.492), rect(0.74, 0.488, 0.885, 0.498), box(0.79, 0.498, 0.034, 0.04), rect(0.785, 0.49, 0.795, 0.5), turned(0.853, 0.498, [[0.012, 0], [0.003, 0.006], [0.003, 0.034], [0.022, 0.036], [0.012, 0.056]], 1)], 0.0125, 0, { part: 'office', tone: shone('#5e3c2c', 0.25) }),
        card(steel, [{ ring: rect(0.665, 0.435, 0.925, 0.69), holes: [rect(0.735, 0.458, 0.798, 0.662), rect(0.806, 0.458, 0.914, 0.662), rect(0.676, 0.442, 0.724, 0.632)] }, rect(0.655, 0.682, 0.93, 0.702)], 0.018, 0, { part: 'office' }), card(shift(steel, 0.12), count(5, (n) => rect(0.736, 0.592 + n * 0.0145, 0.913, 0.597 + n * 0.0145)), 0.0182, 0, { part: 'office', thick: 0.0015 }),
        card(shift(steel, -0.05), [rect(0.63, 0.405, 0.93, 0.435), beam([0.41, 0], [0.665, 0.415], 0.02), beam([0.455, 0], [0.705, 0.405], 0.016)], 0.0225), card(shift(steel, 0.13), [...stair.slice(0, 8).map(([x, y]) => rect(x - 0.006, y, x + 0.05, y + 0.009))], 0.029, 0, { thick: 0.003 }),
        card(shift(steel, 0.18), [beam([0.41, 0.1], [0.655, 0.515], 0.007), rect(0.65, 0.512, 0.93, 0.519), ...stair.filter((_, n) => n % 2 === 0).map(([x, y]) => rect(x - 0.002, y, x + 0.003, y + 0.086)), ...count(7, (n) => rect(0.655 + n * 0.045, 0.435, 0.659 + n * 0.045, 0.515))], 0.0292, 0, { thick: 0.002 }),
      ]),
      stand(-0.33, [
        // The machine: only its top comes out of the floor, black and smooth, three times as high as a man.
        card('#8fa2b0', [box(0, 0, 0.83, 0.022), box(0, 0.018, 0.78, 0.02)], 0, 0, { part: 'machine' }), card('#e0b23c', [box(0, 0.024, 0.76, 0.014)], 0.0062, 0, { part: 'machine', thick: 0.002 }), card('#26242a', count(19, (n) => { const x = -0.36 + n * 0.04; return [[x - 0.012, 0.0235], [x + 0.005, 0.0235], [x + 0.014, 0.0385], [x - 0.003, 0.0385]] as Spot[]; }), 0.0085, 0, { part: 'machine', thick: 0.0012 }),
        { shapes: [{ ring: [...hull(1), [-rx, 0.03], [rx, 0.03]] }], tone: shone('#333a49', 0.2, '#0d0f15', 0.52), lift: 0.009, part: 'machine' },
        // A steel lid with bolts right at the top, and a red lamp on it.
        card('#8fa2b0', [soft([[-0.085, 0.508], [0, 0.496], [0.085, 0.508], [0.07, 0.538], [0, 0.552], [-0.07, 0.538]], 5), box(0, 0.545, 0.034, 0.018)], 0.0153, 0, { part: 'machine', thick: 0.004 }), card('#4c5968', [...count(5, (n) => circle(-0.054 + n * 0.027, 0.517 - 0.004 * Math.cos((n - 2) * 0.8), 0.0045, 8))], 0.0195, 0, { part: 'machine', thick: 0.001 }), glows('#ff5a48', [soft([[-0.013, 0.563], [-0.012, 0.58], [0, 0.589], [0.012, 0.58], [0.013, 0.563]], 3)], 0.0154, [0, 0.575, 0.45, 0.5, '#ff7a5a'], { always: true, part: 'machine', thick: 0.004, tone: shone('#ff6a50', 1.4) }),
        card('#353d4b', [[...line(22, (t) => { const a = Math.PI * mix(0.56, 0.93, t); return [rx * 0.93 * Math.cos(a), 0.035 + ry * 0.94 * Math.sin(a) ** 0.86] as [number, number]; }), ...line(22, (t) => { const a = Math.PI * mix(0.93, 0.56, t); return [rx * 0.74 * Math.cos(a), 0.035 + ry * 0.86 * Math.sin(a) ** 0.86] as [number, number]; })]], 0.0152, 0, { part: 'machine', thick: 0.002, tone: shone('#56627a', 0.35) }), card('#8fa6ba', [rope(line(16, (t) => { const a = Math.PI * mix(0.62, 0.84, t); return [rx * 0.86 * Math.cos(a), 0.035 + ry * 0.92 * Math.sin(a) ** 0.86] as [number, number]; }), 0.012, 0.004)], 0.018, 0, { part: 'machine', thick: 0.0015, tone: shone('#c5d8e4', 0.6) }),
        card('#3a4150', [seam(-0.36), seam(0.36), seam(0.76), ...[0.42, 0.74].map((q) => rope(line(24, (t) => { const w = rx * Math.cos(Math.asin(q)) * 1.02; return [mix(-w, w, t), 0.035 + ry * q ** 0.86 - 0.045 * Math.sin(t * Math.PI)] as [number, number]; }), 0.005))], 0.0154, 0, { part: 'machine', thick: 0.0015, tone: shone('#5a6478', 0.28) }),
        glows('#ff5a48', count(9, (n) => circle(-0.24 + n * 0.06, 0.1 - 0.012 * Math.sin((n / 8) * Math.PI), 0.0075, 10)), 0.018, [0, 0.12, 0.9, 0.35, '#ff7a5a'], { always: true, part: 'machine', thick: 0.0018, tone: shone('#ff6a50', 1.35) }),
      ]),
      stand(-0.19, [
        card(shift(steel, 0.12), [...count(9, (n) => -0.4 + n * 0.1).flatMap((x) => [box(x, 0, 0.007, 0.082 - 0.016 * (1 - (x / 0.4) ** 2)), circle(x, 0.085 - 0.016 * (1 - (x / 0.4) ** 2), 0.0075, 9)]), ...[0.074, 0.042].map((y) => rope(line(20, (t) => [mix(-0.4, 0.4, t), y - 0.016 * Math.sin(t * Math.PI)] as [number, number]), 0.006))], 0, 0, { thick: 0.003, part: 'rail' }),
      ]),
      stand(0.45, [
        // A desk with a screen that is still on, and a chair somebody has just left; on the other side what came out of the printer.
        ...k.piece('console', -0.78, 0, 1, [['#33475a', 0, [rect(-0.13, 0, -0.1, 0.1), rect(0.04, 0, 0.13, 0.1), rect(-0.13, 0.03, 0.13, 0.06)]], [shift(steel, 0.1), 0.006, [rect(-0.145, 0.1, 0.145, 0.114), ...[0.02, 0.058].map((y) => box(0.085, y, 0.07, 0.03))]], ['#dbe2e2', 0.0065, [box(-0.03, 0.114, 0.05, 0.012), box(-0.03, 0.124, 0.02, 0.02), soft([[-0.115, 0.14], [0.055, 0.14], [0.06, 0.19], [0.055, 0.262], [-0.115, 0.262], [-0.12, 0.2]], 3)]], ['#dbe2e2', 0.0125, [rect(0.07, 0.114, 0.13, 0.12), [[0.066, 0.12], [0.134, 0.12], [0.126, 0.128], [0.074, 0.128]]]]]),
        glows('#1f6a5c', [box(-0.81, 0.156, 0.146, 0.09)], 0.0126, [-0.81, 0.2, 0.55, 0.45, '#8ff0b0'], { always: true, part: 'console', thick: 0.002, tone: shone('#1c5a50', 0.6) }), glows('#a9ffcf', many(5, (n) => rect(-0.872, 0.17 + n * 0.0145, -0.872 + [0.09, 0.05, 0.11, 0.07, 0.1][n], 0.1755 + n * 0.0145)), 0.0152, undefined, { always: true, part: 'console', thick: 0.0012, tone: shone('#a9ffcf', 1.2) }),
        ...k.piece('chair', -0.715, 0, 0.95, [['#26303a', 0.022, [box(0, 0.02, 0.01, 0.06), ribbon([[-0.045, 0.006], [0, 0.028], [0.045, 0.006]], 0.011), circle(-0.045, 0.007, 0.008, 9), circle(0.045, 0.007, 0.008, 9), circle(0, 0.007, 0.008, 9)]], ['#b8503f', 0.028, [soft([[-0.055, 0.075], [0.055, 0.075], [0.056, 0.095], [-0.056, 0.095]], 3), soft([[-0.046, 0.12], [0.046, 0.12], [0.05, 0.19], [0.03, 0.212], [-0.03, 0.212], [-0.05, 0.19]], 3)]], ['#26303a', 0.0265, [box(0, 0.09, 0.012, 0.04)]]]),
...k.piece('printed', 0.76, 0, 1, [['#b9c4c4', 0, [rect(-0.09, 0, 0.13, 0.075)]], ['#eef0e6', 0.006, count(6, (n) => rect(-0.092 + (n % 2) * 0.005, 0.002 + n * 0.0125, 0.132 - (n % 2) * 0.004, 0.0105 + n * 0.0125))], ['#f8f6ea', 0.0125, [[[-0.092, 0.076], [0.132, 0.076], [0.16, 0.105], [-0.06, 0.105]], soft([[-0.092, 0.078], [-0.12, 0.066], [-0.135, 0.03], [-0.16, 0.006], [-0.25, 0.002], [-0.25, 0.012], [-0.17, 0.02], [-0.15, 0.05], [-0.13, 0.08], [-0.09, 0.09]], 3)]], ['#8fbfa8', 0.0185, [[[-0.07, 0.083], [0.13, 0.083], [0.136, 0.089], [-0.064, 0.089]], [[-0.058, 0.095], [0.142, 0.095], [0.148, 0.1], [-0.052, 0.1]]]]]),
      ]),
    ],
    ground: { ...k.floor('#5d7183'), flat: [k.laid('#6a8092', count(12, (n) => within(rect(-0.955 + (n * 2) * 0.0796, -0.7, -0.955 + (n * 2 + 1) * 0.0796, 0.7), [-0.955, -0.7, 0.955, 0.7]))), k.laid('#50647666', count(17, (n) => rect(-0.955, -0.68 + n * 0.0825, 0.955, -0.674 + n * 0.0825))), k.laid('#a9c4d2', [{ ring: circle(0, -0.33, 0.62, 48, 0.72), holes: [circle(0, -0.33, 0.6, 48, 0.72)] }, { ring: circle(0, -0.33, 0.9, 56, 0.72), holes: [circle(0, -0.33, 0.885, 56, 0.72)] }]), k.laid('#1a1f2a38', [circle(0, -0.24, 0.42, 40, 0.5)]), k.laid('#1a1f2a66', [circle(0, -0.28, 0.36, 40, 0.44)]), k.laid('#cfeaf21f', [[[-0.2, 0.0], [-0.08, 0.0], [-0.2, 0.7], [-0.44, 0.7]], [[0.3, -0.1], [0.36, -0.1], [0.62, 0.7], [0.5, 0.7]]])] },
    rows: { ...k.rows(0.68, 0.84), back: k.row(-0.24, 0.1, 0.22, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.68], [0.68, 1]]) },
    fire: k.burning([0, 0.55, 0.05], 0.5, '#dff2ff'),
  };
});

/* ---- Lessons in a cellar ---- */

const potions = room('a classroom for potions in the cellar of a school: low vaults, long tables with cauldrons that steam in every colour, shelves full of jars, brass scales, a blackboard with drawings; a school of magic, an alchemist who teaches, a herbalist’s cellar (Harry Potter); for a prison take "dungeon"', (k) => {
  const { d, card, glows } = k;
  const stone = pick(d, ['#a89c82', '#a3a08c', '#ae9a86']);
  const wood = '#8a5532';
  const [brass, iron] = ['#d3a043', '#33303a'];
  const brews = ['#7fd6a0', '#b796ec', '#f6b35e', '#f291ae', '#7fc8ea'];
  const top: High = (x) => 0.98 - 0.1 * (x / HALF) ** 2;
  /** The vault: a wide low arch in the middle and half a one at either side, on two stout pillars. */
  const vault = (x: number, wide: number, foot: number, high: number): Ring => [[x - wide / 2, 0], [x + wide / 2, 0], ...line(22, (t) => [x + (wide / 2) * Math.cos(t * Math.PI), foot + high * Math.sin(t * Math.PI) ** 0.9] as [number, number])];
  const bays = [[0, 0.68, 0.5, 0.33], [-0.68, 0.48, 0.5, 0.27], [0.68, 0.48, 0.5, 0.27]] as const;
  const wedges = ([x, w, foot, high]: (typeof bays)[number], n: number): Ring[] => count(n, (m) => { const [a, half] = [((m + 0.5) / n) * Math.PI, (Math.PI / n) * 0.43]; const p = (q: number, o: number): Spot => [x + (w / 2 + o) * Math.cos(q), foot + (high + o) * Math.sin(q) ** 0.9]; return [p(a - half, 0.004), p(a - half, 0.05), p(a + half, 0.05), p(a + half, 0.004)]; });
  const window = arch(0, 0.695, 0.24, 0.115, 14);
  /** What rises from a cauldron: two sheets that curl, the light one in front. */
  const steam = (x: number, y: number, high: number, colour: string, lift: number, n: number): Card[] => {
    const way = n % 2 ? 1 : -1;
    const path = (off: number, h: number): Spot[] => line(26, (t) => [x + way * (off + (0.012 + 0.05 * t) * Math.sin(t * 7.5 + off * 30)), y + h * t] as [number, number]);
    const swell = (all: Spot[], wide: number): Ring => { const w = (t: number) => (wide * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.8) / 2 + 0.002; return [...all.map(([a, b], i): Spot => [a + w(i / 26), b]), ...[...all].reverse().map(([a, b], i): Spot => [a - w(1 - i / 26), b])]; };
    const curl = (cx: number, cy: number, r: number, q: number): Ring => rope(line(24, (t) => { const a = -Math.PI / 2 + t * 5.2; const s = r * (1 - 0.62 * t); return [cx + q * s * Math.cos(a), cy + s * Math.sin(a)] as [number, number]; }), r * 0.42, r * 0.14);
    const tip = path(0, high)[26];
    const low = path(0.012, high * 0.66)[26];
    const about: [number, number] = [x, y];
    const [dark, pale] = [blend(colour, stone, 0.22), blend(colour, '#fff8e8', 0.38)];
    return [
      { ...card(dark, [swell(path(0, high), 0.075), curl(tip[0] + way * 0.014, tip[1] + 0.004, 0.03, way)], lift, 0, { thick: 0.003, part: `steam${n}`, move: { how: 'rock', far: 0.035, takes: 5 + (n % 3), about, after: n } }), tone: { top: dark, low: colour, high: y + high, glow: 0.42 } },
      { ...card(pale, [swell(path(0.012, high * 0.66), 0.036), curl(low[0] - way * 0.009, low[1] + 0.003, 0.02, -way)], lift + 0.0045, 0, { thick: 0.002, part: `steam${n}`, move: { how: 'rock', far: 0.05, takes: 4.2 + (n % 3), about, after: n * 1.4 } }), tone: { top: pale, glow: 0.55 } },
    ];
  };
  /** A cauldron on a table over a small blue flame, full of something that boils over a little. */
  const cauldron = (x: number, y: number, s: number, colour: string, lift: number, n: number): Card[] => {
    const part = `kettle${n}`;
    const p = (a: number, b: number): Spot => [x + a * s, y + b * s];
    return [
      ...steam(x, y + s * 0.92, s * between(d, 2.5, 3.1), colour, lift, n),
      card(iron, [[...line(16, (t) => [...p(0.5 * Math.cos(Math.PI * (1 + t)), 0.5 + 0.36 * Math.sin(Math.PI * (1 + t)))] as [number, number]), ...line(6, (t) => [...p(0.5 - 0.09 * t, 0.5 + 0.34 * t)] as [number, number]), ...line(6, (t) => [...p(-0.41 - 0.09 * t, 0.84 - 0.34 * t)] as [number, number])], ...two.map((q) => [p(q * 0.24, 0.24), p(q * 0.38, 0.28), p(q * 0.4, 0), p(q * 0.31, 0)])], lift + 0.008, 0, { part }),
      glows('#7fb6ff', [flame(x - s * 0.08, y, s * 0.2), flame(x + s * 0.09, y, s * 0.17)], lift + 0.0082, undefined, { always: true, part, thick: 0.002, tone: { top: '#9fd0ff', glow: 1.1 } }),
      card('#4d4954', [soft([p(-0.36, 0.66), p(-0.4, 0.48), p(-0.3, 0.3), p(-0.2, 0.26), p(-0.29, 0.46), p(-0.28, 0.66)], 3)], lift + 0.0135, 0, { part, thick: 0.002 }),
      glows(colour, [soft([p(-0.42, 0.88), p(-0.3, 0.97), p(-0.14, 0.93), p(0.02, 1.0), p(0.18, 0.94), p(0.34, 0.98), p(0.43, 0.88), p(0, 0.82)], 3), soft([p(0.16, 0.86), p(0.3, 0.86), p(0.29, 0.62), p(0.255, 0.54), p(0.215, 0.62), p(0.2, 0.74)], 3)], lift + 0.0195, [x, y + s, s * 7, 0.4, colour], { always: true, part, thick: 0.004, tone: { top: colour, glow: 0.8 } }),
      card('#5c5763', [rope(line(12, (t) => [...p(-0.45 + 0.9 * t, 0.86 - 0.055 * Math.sin(t * Math.PI))] as [number, number]), s * 0.09)], lift + 0.0148, 0, { part }), card(brass, two.map((q) => ({ ring: circle(x + q * s * 0.5, y + s * 0.64, s * 0.085, 12), holes: [circle(x + q * s * 0.5, y + s * 0.64, s * 0.05, 10)] })), lift + 0.0152, 0, { part, thick: 0.003 }),
    ];
  };
  // Jars, flasks and pots on the shelves of both bays, with things in them that one had better not ask about.
  const shelves = [0.2, 0.335, 0.47];
  const jars: Ring[][] = brews.map(() => []);
  const [lids, pots, labels, shine]: Ring[][] = [[], [], [], []];
  for (const s of two) for (const [row, y] of shelves.entries()) for (let x = 0.475, last = -1; x < 0.885; ) {
    const [w, h] = [between(d, 0.034, 0.052), between(d, 0.055, 0.092)];
    if (row === 2 && x > 0.8) break;
    const [cx, kind] = [s * (x + w / 2), d()];
    let c = Math.floor(d() * brews.length);
    if (c === last) c = (c + 2) % brews.length;
    last = c;
    if (kind < 0.18) pots.push(turned(cx, y, [[w * 0.32, 0], [w * 0.5, h * 0.35], [w * 0.3, h * 0.72], [w * 0.36, h * 0.8]], 1, 2));
    else {
      jars[c].push(kind < 0.6 ? turned(cx, y, [[w * 0.44, 0], [w * 0.46, h * 0.1], [w * 0.46, h * 0.68], [w * 0.3, h * 0.8]]) : turned(cx, y, [[w * 0.46, 0], [w * 0.5, h * 0.2], [w * 0.34, h * 0.42], [w * 0.14, h * 0.55], [w * 0.14, h * 0.85]], 1, 2));
      lids.push(kind < 0.6 ? box(cx, y + h * 0.78, w * 0.72, h * 0.15) : box(cx, y + h * 0.84, w * 0.36, h * 0.13));
      shine.push(rect(cx - w * 0.3, y + h * 0.1, cx - w * 0.19, y + h * (kind < 0.6 ? 0.6 : 0.3)));
      if (kind < 0.34) labels.push(box(cx + w * 0.06, y + h * 0.2, w * 0.5, h * 0.28));
    }
    x += w + between(d, 0.006, 0.016);
  }
  const chalk: Shape[] = [
    // A kettle on its fire, and what goes into it; the moon, a leaf, drops: three of this, stir five times.
    { ring: circle(-0.02, 0.46, 0.05, 24, 0.86), holes: [circle(-0.02, 0.46, 0.043, 24, 0.86)] }, box(-0.02, 0.497, 0.1, 0.008), ...[-0.045, 0.005].map((x) => rope([[x, 0.418], [x - 0.004, 0.398]], 0.006)), ...many(3, (n) => ribbon(flow([[-0.045 + n * 0.025, 0.512], [-0.037 + n * 0.025, 0.532], [-0.05 + n * 0.025, 0.552], [-0.042 + n * 0.025, 0.57]], 3), 0.005)),
    petal(-0.235, 0.52, 0.075, 0.75, 0.24), ribbon([[-0.25, 0.505], [-0.18, 0.572]], 0.0045), ...many(3, (n) => lathe(-0.215 + n * 0.028, 0.425, [[0.0045, 0], [0.008, 0.007], [0.0045, 0.018], [0, 0.03]])), rope([[-0.142, 0.47], [-0.1, 0.47]], 0.0055), [[-0.104, 0.481], [-0.104, 0.459], [-0.084, 0.47]],
    ...[[0.115, 1], [0.165, 0.45], [0.215, -0.3]].map(([x, q]) => ({ ring: [...line(14, (t) => [x + 0.018 * Math.sin(t * Math.PI), 0.558 + 0.018 * Math.cos(t * Math.PI)] as [number, number]), ...line(14, (t) => [x - 0.018 * q * Math.sin(t * Math.PI), 0.558 - 0.018 * Math.cos(t * Math.PI)] as [number, number])] })),
    ribbon(line(40, (t) => { const a = t * 14; const r = 0.006 + 0.034 * t; return [0.125 + r * Math.cos(a), 0.455 + r * 0.8 * Math.sin(a)] as [number, number]; }), 0.005), ...many(5, (n) => rope([[0.195 + n * 0.013, 0.435], [0.195 + n * 0.013, 0.475]], 0.0045)), rope([[0.186, 0.44], [0.256, 0.47]], 0.0045),
  ];
  const table = (s: number, from: number, to: number, high: number, part: string, lift: number): Card[] => {
    const [a, b] = [Math.min(s * from, s * to), Math.max(s * from, s * to)];
    return [card(shift(wood, -0.1), [rect(a + 0.02, 0, a + 0.045, high), rect(b - 0.045, 0, b - 0.02, high), rect(a + 0.03, high * 0.28, b - 0.03, high * 0.4)], lift, 0, { part }), card(shift(wood, -0.03), [rect(a + 0.012, high * 0.74, b - 0.012, high * 0.95)], lift + 0.006, 0, { part }), card(shift(wood, 0.09), [rect(a, high * 0.94, b, high * 1.1)], lift + 0.0125, 0, { part })];
  };
  // The stones that show over the vaults.
  const over: Ring[] = [];
  for (let n = 0; n < 7; n++) for (let m = 0; m < 11; m++) { const [x, y] = [-0.915 + m * 0.17 + (n % 2) * 0.08, 0.55 + n * 0.07]; if (x < 0.76 && y + 0.066 < Math.min(top(x), top(x + 0.16)) + 0.03 && d() < 0.7) over.push(...around([[x, y, x + 0.162, y + 0.062]], bays.flatMap((b) => { const [l, , r, t] = bounds(vault(b[0], b[1], b[2], b[3])); const [w, f] = [r - l, b[2]]; return [rect(l - 0.055, 0, r + 0.055, f + (t - f) * 0.62), rect(l + w * 0.03, 0, r - w * 0.03, f + (t - f) * 0.86 + 0.02), rect(l + w * 0.14, 0, r - w * 0.14, t + 0.055)]; }))); }
  const order = [...brews].sort(() => d() - 0.5);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.03, 0.8]], from: 0.6, half: 0.4, high: 0.85 })),
      stand(-0.5, [
        ...k.wall({ high: top, colour: shift(stone, -0.08), second: shift(stone, -0.045), holes: [window], pattern: 'blocks', far: 0.1 }),
        card(shift(wood, -0.05), [frame(window, 4, 1, 0.012, 0.018)], 0.012, 0.03),
        // The board.
        card(wood, [{ ring: box(0, 0.355, 0.62, 0.285), holes: [box(0, 0.38, 0.575, 0.24)] }, box(0, 0.345, 0.65, 0.018)], 0.03), card('#2f4a45', [box(0, 0.37, 0.6, 0.258)], 0.012, 0.02), card('#3a5851', [soft([[-0.24, 0.42], [-0.05, 0.4], [0.2, 0.42], [0.25, 0.52], [0.05, 0.58], [-0.2, 0.55]], 4)], 0.0185, 0.02, { thick: 0.002 }), card('#f6f1dc', chalk, 0.021, 0, { thick: 0.0025 }), card('#f6f1dc', [box(-0.12, 0.363, 0.04, 0.009), box(0.1, 0.363, 0.03, 0.009)], 0.0365, 0),
        // Shelves in both bays.
        card(shift(wood, -0.14), two.map((s) => rect(Math.min(s * 0.45, s * 0.91), 0.0, Math.max(s * 0.45, s * 0.91), 0.6)), 0.0055, 0.05), ...jars.map((all, n) => ({ ...card(brews[n], all, 0.0125 + n * 0.0002, 0.03, { thick: 0.005 }), tone: { top: blend(brews[n], '#6a5a52', 0.18), low: blend(brews[n], '#3a3036', 0.35), high: 0.6, glow: 0.22 } })), card('#a8623c', pots, 0.0135, 0.03), card('#c9a36a', lids, 0.0185, 0.03, { thick: 0.003 }), card('#f3e6c4', labels, 0.0186, 0.03, { thick: 0.002 }), card('#f7fbf4', shine, 0.0187, 0, { thick: 0.0012 }),
        card(wood, two.flatMap((s) => [...shelves, 0.6].map((y) => rect(Math.min(s * 0.44, s * 0.915), y - 0.018, Math.max(s * 0.44, s * 0.915), y - 0.001))), 0.0225, 0.03), card(shift(wood, -0.05), two.flatMap((s) => count(4, (n) => rect(Math.min(s * (0.46 + n * 0.112), s * (0.565 + n * 0.112)), 0.02, Math.max(s * (0.46 + n * 0.112), s * (0.565 + n * 0.112)), 0.165))), 0.0125, 0.03, { thick: 0.004 }), card(brass, two.flatMap((s) => count(4, (n) => circle(s * (0.512 + n * 0.112), 0.095, 0.009, 9))), 0.017, 0.03, { thick: 0.003 }),
      ]),
      stand(-0.42, [
        { ...card(stone, [{ ring: [[-HALF, 0], ...line(40, (t) => [-HALF + 2 * HALF * t, top(-HALF + 2 * HALF * t) + 0.04] as [number, number]), [HALF, 0]], holes: bays.map(([x, w, f, h]) => vault(x, w, f, h).map(([a, b]) => [Math.max(-0.915, Math.min(0.915, a)), Math.max(0.0005, b)] as const)) }], 0, 0.05, { high: 0.9 }) },
        card(shift(stone, 0.055), [...wedges(bays[0], 13), ...bays.slice(1).flatMap((b) => wedges(b, 9))].map((r) => within(r, [-0.925, 0, 0.925, 1.02])).filter((r) => r.length > 2), 0.006, 0.03, { thick: 0.004 }),
        card(shift(stone, 0.02), over, 0.0035, 0.05, { thick: 0.002 }),
        // The pillars: blocks, a foot and a head.
        card(shift(stone, 0.03), two.flatMap((s) => count(6, (n) => box(s * 0.392, 0.05 + n * 0.073, 0.088, 0.066))), 0.0062, 0.03, { thick: 0.004 }), card(shift(stone, 0.09), two.flatMap((s) => [box(s * 0.392, 0, 0.13, 0.04), lathe(s * 0.392, 0.47, [[0.048, 0], [0.066, 0.028], [0.066, 0.046]])]), 0.013, 0.02),
      ]),
      stand(-0.33, [
        // A ring of candles, and bunches of herbs hung up to dry.
        card(iron, [rope([[0, 0.92], [0, 0.8]], 0.006), rope([[0, 0.81], [-0.12, 0.735]], 0.005), rope([[0, 0.81], [0.12, 0.735]], 0.005), box(0, 0.722, 0.27, 0.014)], 0, 0, { part: 'ring' }), ...k.candles([[-0.12, 0.735, 0.036], [-0.06, 0.735, 0.044], [0, 0.735, 0.036], [0.06, 0.735, 0.044], [0.12, 0.735, 0.036]], 0.0062, 0.9, 0.55),
        ...two.flatMap((s, m) => [card('#8a7350', [rope([[s * 0.52, 0.745], [s * 0.88, 0.72]], 0.008)], 0.0002 + m * 0.0001), ...(['#5f8450', '#b88aa8', '#a89a4e'] as const).map((c, n) => { const [x, y] = [s * (0.58 + n * 0.115), 0.727 - n * 0.006]; return card(c, many(7, (q) => petal(x, y, 0.085 + (q % 2) * 0.022, -Math.PI / 2 + (q - 3) * 0.19, 0.15)), 0.0063 + (m * 3 + n) * 0.0001, 0, { part: `herbs${m}${n}` }); }), card('#e0cfa0', count(3, (n) => box(s * (0.58 + n * 0.115), 0.708 - n * 0.006, 0.016, 0.009)), 0.0125 + m * 0.0001, 0, { thick: 0.002 })]),
      ]),
      stand(-0.31, [
        // The teacher's table: scales of brass, a mortar, a heap of books.
        ...table(1, -0.25, 0.25, 0.17, 'desk', 0),
        card(brass, [turned(0, 0.187, [[0.05, 0], [0.045, 0.012], [0.009, 0.022], [0.007, 0.13], [0.012, 0.142], [0.001, 0.158]]), rope([[-0.105, 0.322], [0, 0.332], [0.105, 0.318]], 0.009)], 0.019, 0, { part: 'scales' }), card('#8a6a2e', [[-0.105, 0.322, 0.236], [0.105, 0.318, 0.232]].flatMap(([x, a, b]) => [-0.034, 0.034].map((q) => rope([[x, a], [x + q, b]], 0.003))), 0.0195, 0, { part: 'scales', thick: 0.0015 }), card(shift(brass, 0.08), [[-0.105, 0.236], [0.105, 0.232]].map(([x, y]) => [[x - 0.042, y], [x + 0.042, y], [x + 0.026, y - 0.02], [x - 0.026, y - 0.02]] as Spot[]), 0.025, 0, { part: 'scales' }), card('#7fae72', [soft([[-0.13, 0.237], [-0.105, 0.262], [-0.08, 0.237]], 3)], 0.0252, 0, { part: 'scales', thick: 0.003 }), card('#8a7f86', [box(0.105, 0.233, 0.026, 0.022), box(0.105, 0.255, 0.01, 0.007)], 0.0254, 0, { part: 'scales', thick: 0.003 }),
        ...(['#a8402f', '#2f5f73', '#c99a45'] as const).map((c, n) => card(c, [box(-0.195 + n * 0.004, 0.187 + n * 0.022, 0.085 - n * 0.008, 0.02)], 0.0192 + n * 0.0002, 0, { part: 'pile' })), card('#c9bfae', [turned(0.2, 0.187, [[0.02, 0], [0.024, 0.008], [0.034, 0.042], [0.036, 0.046]]), rope([[0.19, 0.225], [0.228, 0.262]], 0.012, 0.016)], 0.0193, 0, { part: 'mortar' }),
      ]),
      ...two.map((s, m) => stand(-0.17 + m * 0.012, [
        ...table(s, 0.45, 0.93, 0.155, `bench${s}`, 0),
        ...cauldron(s * 0.56, 0.171, 0.108, order[m], 0.0005 + m * 0.0001, m), ...cauldron(s * 0.78, 0.171, 0.125, order[m + 2], 0.0008 + m * 0.0001, m + 2),
        card('#7fc8ea', [turned(s * 0.665, 0.171, [[0.018, 0], [0.018, 0.012], [0.006, 0.03], [0.006, 0.046]], 1)], 0.018, 0, { part: 'flask' }), card('#f3e6c4', [box(s * 0.89, 0.171, 0.05, 0.01)], 0.0181),
      ])),
      stand(0.46, [
        ...table(-1, 0.6, 0.93, 0.115, 'front', 0), ...cauldron(-0.79, 0.127, 0.125, order[4], 0.0005, 4),
        // A book open at the page, a knife, roots; and on the other side a kettle in need of a scrub, a broom, a basket of roots.
        card('#a8402f', [[[-0.7, 0.127], [-0.61, 0.127], [-0.615, 0.137], [-0.695, 0.137]]], 0.019), card('#f6ecd0', [[[-0.695, 0.137], [-0.655, 0.142], [-0.615, 0.137], [-0.62, 0.151], [-0.655, 0.146], [-0.69, 0.151]]], 0.0195, 0, { thick: 0.003 }), card('#c98a5a', [soft([[-0.92, 0.127], [-0.885, 0.127], [-0.87, 0.135], [-0.89, 0.15], [-0.918, 0.143]], 3)], 0.0192),
        ...k.piece('basket', 0.76, 0, 1, [['#b98a4a', 0.006, [turned(0, 0, [[0.07, 0], [0.09, 0.075]])]], ['#8f6430', 0.012, [box(0, 0.068, 0.19, 0.014), box(0, 0.02, 0.15, 0.006), box(0, 0.044, 0.165, 0.006)]], ['#e8d3a4', 0.0002, [soft([[-0.075, 0.07], [-0.06, 0.12], [-0.035, 0.125], [-0.02, 0.07]], 3), soft([[0.02, 0.07], [0.03, 0.115], [0.055, 0.112], [0.07, 0.07]], 3)]], ['#c96f8a', 0.0004, [soft([[-0.03, 0.07], [-0.022, 0.118], [0.006, 0.132], [0.03, 0.115], [0.034, 0.07]], 3)]], ['#6f9a56', 0.0006, [petal(0.0, 0.125, 0.07, 1.2, 0.2), petal(0.0, 0.125, 0.06, 2.1, 0.2), petal(-0.05, 0.12, 0.05, 1.9, 0.2), petal(0.045, 0.11, 0.05, 1.0, 0.2)]]]),
        ...k.piece('bottles', 0.6, 0, 1, [[brews[1], 0.001, [turned(0, 0, [[0.024, 0], [0.026, 0.02], [0.02, 0.045], [0.008, 0.058], [0.008, 0.078]], 1)]], ['#c9a36a', 0.0072, [box(0, 0.076, 0.02, 0.014)]], ['#f3e6c4', 0.0074, [box(0.002, 0.014, 0.028, 0.02)]]]),
      ]),
    ],
    ground: k.ground(blend(stone, '#a08a70', 0.5), 'flags', { on: [k.laid('#ffd98a1c', [circle(0, -0.05, 0.5, 34, 0.6)]), k.laid('#ffd98a1c', [circle(0, -0.08, 0.32, 34, 0.6)])] }),
    rows: { ...k.rows(0.6, 0.6), back: k.row(-0.26, 0.1, 0.24, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.7], [0.7, 1]]) },
    fire: k.burning([0, 0.55, 0.05], 0.85, '#ffc886'),
    light: { much: k.mood.light.much * 0.86, dark: Math.max(0.55, k.mood.light.dark), behind: '#231d22' },
  };
});

/** What stays of these stones beside what is cut out of the wall. */
const clear = (stones: Ring[], holes: Ring[]): Ring[] => around(stones.map(bounds), holes);

/* ---- Up on the wall of a castle ---- */

const battlements: Place = {
  when: 'on top of the wall of a castle, on the watch: battlements, a round tower with an open door and a flag, a brazier that burns, and far below the land, the sea and the sky; guards at night, a ghost, a siege, somebody who looks out for a ship (Hamlet); for a castle seen from the ground take "castle"',
  make: (making) => {
    const { d, mood } = making;
    const k = tools(making);
    const way = side(d);
    const snow = mood.weather === 'snow';
    const stone = pick(d, ['#a9a294', '#a3a5a2', '#b3a48e']);
    const [cloth, roof] = pick(d, [['#a8352f', '#4a5a78'], ['#2f5f86', '#7a4438'], ['#3f6f52', '#4f4a66']] as const);
    const [gold, iron] = ['#ecc65a', '#33303a'];
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 1 : 4, sunAt: [-way * 0.26, mood.time === 'day' ? 0.9 : mood.time === 'night' ? 0.86 : 0.7] });
    sky.cards.push(...horizon(making, 0.45, mood.falls ? undefined : sunIn(sky), 0.0362));
    // From up here one sees far: a cape in the sea, fields, a village with its steeple, and a sail.
    const land = new Pile(making, 0.62);
    const cape = (x: number) => 0.405 + 0.1 * Math.max(0, (-way * x - 0.05) / 0.88) ** 0.8 + 0.012 * Math.sin(x * 11);
    const near = (x: number) => 0.29 + 0.115 * Math.max(0, (way * x + 0.25) / 1.18) + 0.075 * Math.max(0, (-way * x + 0.05) / 0.98) ** 1.3 + 0.012 * Math.sin(x * 8 + 1);
    land.put(1, '#6f8a78', [[[-way * 0.93, 0.2], ...line(24, (t) => { const x = -way * mix(0.93, 0.03, t); return [x, cape(x)] as [number, number]; }), [0, 0.2]]]);
    land.put(2, '#f3ead8', [[[way * 0.16, 0.456], [way * 0.2, 0.46], [way * 0.17, 0.515]], [[way * 0.205, 0.46], [way * 0.235, 0.462], [way * 0.207, 0.503]]]).put(2.3, '#5a4034', [[[way * 0.15, 0.455], [way * 0.25, 0.455], [way * 0.235, 0.441], [way * 0.165, 0.441]]]);
    const fields = new Pile(making, 0.44);
    fields.put(1, '#6d8a56', [[[-0.93, 0], ...line(40, (t) => [mix(-0.93, 0.93, t), near(mix(-0.93, 0.93, t))] as [number, number]), [0.93, 0]]]);
    const [vx, vy] = [-way * 0.3, near(-way * 0.3) - 0.012];
    const huts = [-0.105, -0.055, 0.05, 0.1];
    fields.put(2, '#e2cfa6', [box(vx, vy, 0.032, 0.075), ...huts.map((q, n) => box(vx + q, vy - 0.006 + (n % 2) * 0.006, 0.044, 0.034))]);
    fields.put(3, fields.open('#a5553f', 0.8), [[[vx - 0.021, vy + 0.073], [vx + 0.021, vy + 0.073], [vx, vy + 0.135]], ...huts.map((q, n): Spot[] => { const [a, b] = [vx + q, vy + 0.026 + (n % 2) * 0.006]; return [[a - 0.028, b], [a + 0.028, b], [a + 0.014, b + 0.025], [a - 0.014, b + 0.025]]; })]);
    if (fields.night) fields.lit([box(vx, vy + 0.042, 0.009, 0.014), ...huts.map((q, n) => box(vx + q, vy + 0.004 + (n % 2) * 0.006, 0.01, 0.012))], 4);
    fields.put(4.4, '#4f7046', count(15, (n) => -0.86 + n * 0.123).filter((x) => Math.abs(x - vx) > 0.15).map((x) => bush(d, x, near(x) + 0.005, between(d, 0.018, 0.034), 7)));
    // The wall runs on, to a second tower with a roof.
    const on = new Pile(making, 0.27);
    const ox = -way * 0.73;
    on.put(2, stone, [{ ring: box(ox, 0, 0.21, 0.6), holes: [0.4, 0.5].map((y, n) => arch(ox + (n ? 0.03 : -0.035), y, 0.026, 0.062, 7)) }]).put(0.4, GLASS, [box(ox, 0.36, 0.17, 0.2)]).lit([box(ox - 0.035, 0.395, 0.034, 0.07), ...(on.home(0.7) ? [box(ox + 0.03, 0.495, 0.034, 0.07)] : [])], 1.2).put(2.6, shift(stone, -0.07), [box(ox + 0.075, 0, 0.06, 0.6)], { thick: 0.003 });
    on.put(3, shift(stone, 0.06), [battlement(ox - 0.128, ox + 0.128, 0.62, 0.028, 0.585), ...count(8, (n) => lathe(ox - 0.108 + n * 0.031, 0.561, [[0.004, 0], [0.011, 0.026]]))]).put(1, on.open(roof, 0.7), [[[ox - 0.112, 0.6], [ox + 0.112, 0.6], [ox + 0.045, 0.75], [ox, 0.87], [ox - 0.045, 0.75]]]);
    on.put(1.7, on.open(shift(roof, 0.05), 0.7), count(4, (n) => { const [w, y] = [0.092 * (1 - n * 0.2), 0.638 + n * 0.042]; return [[ox - w, y], [ox + w, y], [ox + w * 0.88, y + 0.011], [ox - w * 0.88, y + 0.011]] as Spot[]; }), { thick: 0.002 }).put(3.4, '#d3a13a', [lathe(ox, 0.862, [[0.004, 0], [0.01, 0.012], [0.003, 0.024], [0, 0.05]])]);
    // Where they stand: blocks as high as a man, with gaps to look through, and a step along the foot.
    const wall = new Pile(making, 0.07);
    const [a, b, step] = [-0.93, 0.93, 0.124];
    const [gap, high] = [0.165, 0.29];
    const merlons = count(8, (n) => [a + n * step * 2, a + n * step * 2 + step] as const);
    const slits = merlons.map(([l, r]) => rect((l + r) / 2 - 0.007, 0.185, (l + r) / 2 + 0.007, 0.255));
    const edgeOf: Spot[] = [[a, 0], [b, 0], ...[...merlons].reverse().flatMap(([l, r], n): Spot[] => [...(n ? [[r, gap] as Spot] : []), [r, high], [l, high], ...(n < 7 ? [[l, gap] as Spot] : [])])];
    wall.put(0, '#2a2832', slits.map((s) => grown(s, 0.006))).put(2, stone, [{ ring: edgeOf, holes: slits }]);
    const laid = count(7, (row) => row).flatMap((row) => count(16, (n) => [a + 0.008 + n * step - (row % 2) * 0.062, 0.05 + row * 0.0345] as const).filter(([x, y]) => x >= a && x + 0.112 <= b && (y + 0.03 < gap || merlons.some(([l, r]) => x >= l - 0.002 && x + 0.056 <= r)) && d() < 0.72).map(([x, y]) => rect(x, y, x + (y + 0.03 < gap ? 0.114 : 0.052), y + 0.029)));
    wall.put(3, shift(stone, -0.075), clear(laid, slits), { thick: 0.003 });
    wall.put(3.6, wall.open(shift(stone, 0.11), 0.95), [
      ...merlons.map(([l, r]): Spot[] => { const [p, q] = [Math.max(a, l - 0.01), Math.min(b, r + 0.01)]; return [[p, high - 0.004], [q, high - 0.004], [q, high + 0.012], [q - 0.022, high + 0.024], [p + 0.022, high + 0.024], [p, high + 0.012]]; }),
      ...merlons.slice(0, 7).map(([, r]) => rect(r + 0.002, gap - 0.006, r + step - 0.002, gap + 0.01)),
    ]);
    wall.put(4, shift(stone, 0.02), [rect(a, 0, b, 0.034)]).put(4.6, wall.open(shift(stone, 0.12), 0.9), [rect(a, 0.03, b, 0.042)]).put(4.7, shift(stone, -0.09), count(13, (n) => box(-0.84 + n * 0.14, 0.002, 0.005, 0.028)), { thick: 0.0015 });
    // The tower with the stair: its door is open, and there is light on the steps.
    const tower = new Pile(making, 0.06);
    const [tx, tw, th] = [way * 0.68, 0.21, 0.86];
    const wx = tx - way * 0.045;
    const doorway = arch(wx, 0.03, 0.15, 0.3, 14);
    const eyes = [[0.06, 0.47], [-0.07, 0.62]].map(([q, y]) => arch(tx + way * q, y, 0.036, 0.1, 8));
    tower.put(0, '#2a2630', [box(tx, 0.4, tw * 1.7, 0.36), box(wx, 0.02, 0.19, 0.32)]).lit(eyes.filter((_, n) => tower.night && (n === 0 || d() < 0.6)).map((q) => rect(...bounds(grown(q, 0.005)))), 1);
    if (tower.night) tower.put(0.6, '#ffb35c', [box(wx, 0.03, 0.17, 0.3)], { part: 'stairwell', tone: { top: '#7a4530', low: '#ffb35c', high: 0.3, glow: 0.95 }, shine: { at: [wx, 0.16], wide: 0.7, much: 0.5, colour: '#ffb060' } });
    tower.put(1.2, '#8f7f70', count(4, (n) => rect(wx - 0.075 + (way > 0 ? n * 0.022 : 0), 0.03 + n * 0.03, wx + 0.075 - (way > 0 ? 0 : n * 0.022), 0.057 + n * 0.03)), { thick: 0.002, ...(tower.night && { part: 'steps', tone: { top: '#c98a52', glow: 0.4 } }) });
    tower.put(2, stone, [{ ring: box(tx, 0, tw * 2, th), holes: [doorway, ...eyes] }]).put(2.5, shift(stone, -0.05), [rect(tx + tw * 0.62, 0, tx + tw, th)], { thick: 0.002 });
    const courses = count(20, (row) => 0.045 + row * 0.0405).flatMap((y, row) => { const out: Ring[] = []; for (let x = tx - tw + 0.006 - (row % 2) * 0.04; x < tx + tw - 0.02; ) { const w = between(d, 0.07, 0.1); const [l, r] = [Math.max(tx - tw + 0.005, x), Math.min(tx + tw - 0.005, x + w - 0.006)]; if (r - l > 0.02 && y + 0.034 < th && d() < 0.58) out.push(rect(l, y, r, y + 0.034)); x += w; } return out; });
    tower.put(3, shift(stone, 0.06), clear(courses, [grown(doorway, 0.035), ...eyes.map((e) => grown(e, 0.014))]), { thick: 0.003 });
    tower.put(3.4, shift(stone, 0.1), [{ ring: arch(wx, 0.0, 0.21, 0.36, 14), holes: [arch(wx, 0.0005, 0.15, 0.33, 14)] }, ...eyes.map((e) => { const [l, y, r] = bounds(e); return rect(l - 0.012, y - 0.014, r + 0.012, y); })]);
    // The door itself stands open against the wall.
    const [dx, dw] = [wx - way * 0.115, 0.075];
    tower.put(4.2, '#7a4c30', [[[dx - dw / 2, 0.012], [dx + dw / 2, 0.02], [dx + dw / 2, way > 0 ? 0.33 : 0.27], [dx, 0.318], [dx - dw / 2, way > 0 ? 0.27 : 0.33]]]).put(4.7, iron, [0.08, 0.23].map((y) => box(dx, y, dw * 0.96, 0.013)).concat([circle(dx - way * 0.02, 0.16, 0.008, 10)]), { thick: 0.002 }).put(4.5, shift('#7a4c30', -0.08), [-0.012, 0.013].map((q) => box(dx + q, 0.022, 0.0035, 0.27)), { thick: 0.0012 });
    const [cl, cr] = [Math.max(-0.945, tx - tw * 1.17), Math.min(0.945, tx + tw * 1.17)];
    tower.put(5, shift(stone, 0.06), [battlement(cl, cr, th + 0.07, 0.055, th - 0.005), ...count(9, (n) => lathe(tx + (n - 4) * tw * 0.27, th - 0.048, [[0.006, 0], [0.02, 0.046]]))].map((q) => within(q, [-0.945, 0, 0.945, 2]))).put(5.6, shift(stone, -0.03), [rect(cl, th + 0.012, cr, th + 0.022)], { thick: 0.002 });
    // The flag, and the same colours hung on the wall.
    const [fx, fy] = [tx + way * 0.03, th + 0.36];
    const wave = (from: number, to: number, long: number): Ring => { const at = (t: number, off: number): [number, number] => [fx - way * long * t, fy - off + 0.014 * Math.sin(t * 7) * (0.3 + t)]; return [...line(18, (t) => at(t, from)), ...line(18, (t) => at(1 - t, to * (1 - 0.1 * (1 - t))))]; };
    const blown = { part: 'flag', move: { how: 'rock', far: 0.05, takes: 2.6, about: [fx, fy - 0.06] as [number, number] } } as const;
    tower.put(1, '#6a4a34', [box(fx, th, 0.013, 0.385), circle(fx, th + 0.39, 0.012, 12)]).put(3, cloth, [wave(0, 0.13, 0.3)], blown).put(3.6, gold, [wave(0.004, 0.024, 0.298), wave(0.116, 0.139, 0.296), star(fx - way * 0.115, fy - 0.057, 0.034, 8, 0.45)], { ...blown, thick: 0.002 });
    const hung = { part: 'banner', move: { how: 'rock', far: 0.015, takes: 4.4, about: [tx, 0.8] as [number, number] } } as const;
    const bx = tx - way * 0.085;
    tower.put(6, cloth, [[[bx - 0.05, 0.555], [bx, 0.52], [bx + 0.05, 0.555], [bx + 0.05, 0.795], [bx - 0.05, 0.795]]], hung).put(6.4, gold, [box(bx, 0.775, 0.1, 0.008), star(bx, 0.675, 0.032, 8, 0.45), [[bx - 0.05, 0.568], [bx, 0.533], [bx + 0.05, 0.568], [bx + 0.05, 0.576], [bx, 0.541], [bx - 0.05, 0.576]]], { ...hung, thick: 0.002 }).put(6.6, '#6a4a34', [box(bx, 0.793, 0.13, 0.01)]);
    // The brazier: a basket of iron on three legs, full of coals.
    const [cx, cy] = [-way * 0.71, 0.17];
    const basket = (q: number, h: number): Spot => [cx + q * mix(0.052, 0.085, h), cy + h * 0.1];
    const fire: Card[] = [
      k.card(shift(iron, -0.04), [rope([[cx - 0.07, 0], [cx + 0.045, cy + 0.01]], 0.012), rope([[cx + 0.07, 0], [cx - 0.045, cy + 0.01]], 0.012), rope([[cx, 0.008], [cx, cy]], 0.012), box(cx, cy * 0.5, 0.05, 0.009)], 0, 0, { part: 'brazier' }),
      ...k.fire(cx, cy + 0.045, 0.17, 0.25, 0.004),
      k.glows('#e2622a', count(9, (n) => circle(cx - 0.062 + (n % 5) * 0.031 + (n > 4 ? 0.014 : 0), cy + 0.05 + Math.floor(n / 5) * 0.022, 0.019, 9)), 0.0245, [cx, cy + 0.14, 1.5, 0.6, '#ff9a4a'], { always: true, part: 'brazier', tone: { top: '#ff8a3a', low: '#a8321c', high: cy + 0.1, glow: 0.85 } }),
      k.card(iron, [...[-1, -0.5, 0, 0.5, 1].map((q) => rope([basket(q, 0), basket(q, 0.9)], 0.009)), ...[0.02, 0.48, 0.92].map((h) => rope([basket(-1.04, h), basket(1.04, h)], h > 0.9 ? 0.014 : 0.01)), ...two.map((q) => lathe(...basket(q, 0.95), [[0.006, 0], [0.01, 0.01], [0, 0.03]]))], 0.031, 0, { part: 'brazier' }),
    ];
    // In front, what one needs up here: spears in a barrel, a shield, and stones to throw.
    const edge = new Pile(making, 0);
    const [sx, px] = [way * 0.8, -way * 0.76];
    const spears = [[-0.03, 0.12, 0.4], [0.0, -0.05, 0.43], [0.03, -0.16, 0.38]] as const;
    edge.put(1, '#8a6242', spears.map(([q, lean, h]) => rope([[sx + q, 0.06], [sx + q + lean * 0.35, h * 0.92]], 0.009))).put(1.4, '#c3cad0', spears.map(([q, lean, h]) => { const [u, v] = [sx + q + lean * 0.35, h * 0.92]; return [[u - 0.013, v], [u + 0.013, v], [u + lean * 0.05, v + 0.052]] as Spot[]; }));
    edge.put(2, '#8f6238', [lathe(sx, 0, [[0.056, 0], [0.07, 0.05], [0.07, 0.09], [0.058, 0.142]])]).put(2.4, shift('#8f6238', -0.08), [-0.03, 0, 0.03].map((q) => box(sx + q, 0.004, 0.003, 0.134)), { thick: 0.0012 }).put(3, iron, [box(sx, 0.026, 0.132, 0.012), box(sx, 0.108, 0.136, 0.012)], { thick: 0.003 });
    const hx = sx - way * 0.125;
    edge.put(4, cloth, [[[hx - 0.056, 0.15], [hx, 0.162], [hx + 0.056, 0.15], [hx + 0.054, 0.076], [hx + 0.034, 0.03], [hx, 0], [hx - 0.034, 0.03], [hx - 0.054, 0.076]]]).put(4.5, gold, [[[hx - 0.056, 0.092], [hx + 0.056, 0.092], [hx + 0.055, 0.112], [hx - 0.055, 0.112]], [[hx - 0.01, 0.012], [hx + 0.01, 0.012], [hx + 0.01, 0.158], [hx - 0.01, 0.158]]], { thick: 0.002 }).put(4.9, '#c3cad0', [circle(hx, 0.102, 0.017, 14)], { thick: 0.004 });
    const balls = [[-0.09, 0.034], [-0.022, 0.034], [0.046, 0.034], [-0.056, 0.092], [0.012, 0.092], [-0.022, 0.15]] as const;
    edge.put(2, shift(stone, -0.12), balls.map(([q, y]) => circle(px + way * q, y, 0.0345, 18))).put(2.6, stone, balls.map(([q, y]) => circle(px + way * q - 0.005, y + 0.006, 0.026, 16)), { thick: 0.003 }).put(3, shift(stone, 0.12), balls.map(([q, y]) => circle(px + way * q - 0.011, y + 0.013, 0.009, 10)), { thick: 0.002 });
    const shone = mood.dark > 0.3 ? [1, 0.68, 0.4].map((q): Flat => ({ colour: thin('#ff9f4a', 0.08 + 0.05 * mood.dark), shapes: [{ ring: within(circle(cx, -0.08, 0.46 * q, 30, 0.72), [-0.95, -0.7, 0.95, 0.7]) }] })) : [];
    return {
      layers: [sky, land.layer(-0.535, 81, -1), fields.layer(-0.5, 81, -1), on.layer(-0.43, 81, -1), wall.layer(-0.32, 81, -1), tower.layer(-0.252, 81, -1), stand(-0.14, fire), edge.layer(0.5)],
      ground: { ...k.ground(shift(stone, -0.03), 'flags', { on: shone }), drawn: snow ? 'snow' : undefined },
      rows: rows({ back: { z: -0.19 }, middle: { z: -0.04 }, air: { on: () => 0.8 } }),
      falls: mood.falls ?? (mood.dark > 0.5 ? 'embers' : undefined),
      fire: { at: [cx, 0.36, -0.05], colour: '#ff9f50', much: 0.25 + 0.95 * mood.dark },
    };
  },
};

export const SQUARES: Record<string, Place> = { 'square in seville': outside(finished(seville)), 'computer hall': finished(computerHall), battlements: outside(finished(battlements)), 'potions classroom': finished(potions) };
