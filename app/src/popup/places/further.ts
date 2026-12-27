/** Places further away: a veranda in the heat, old China, harbours of the south, a hall of glass with a tree in it, and what else the stories still asked for. */
import { arch, between, box, circle, land, line, star, type Dice } from '../draw';
import { blend, shift } from '../colour';
import type { Outline, Ring } from '../cut';
import { moodOf } from '../mood';
import type { Card, Flat, Layer, Motion } from '../scene';
import { finished, prop } from './abroad';
import { HALF, heap, heaven, mist, sheet, sunIn, type Making, type Place } from './common';
import { banks, bare, beds, blades, boughs, bush as scrub, card, earth, horizon, patches, ripples, snowy, stones, strewn, sway, swell, tide, trail, treeline, upright, water as seaOf } from './land';
import { aloe, farShip, gulls, koppie, outside, room as natureRows } from './nature';
import { band, frond, grown, leaf as blade, many, pick, rect, ribbon, room, soft, stand, turned, within } from './room';
import {
  GLASS, IRON, Pile, SNOW, battlement, beam, birds, blocks, bush, cat, count, cypress, fountain, glow, ground, house, lathe, leaf, mix, pigeons, pools, pot, range, rope, rows, sag, shrub, side, street, thin, tiles, washing, water,
  type Spot, type Style,
} from './town';

const both = [-1, 1] as const;
const laid = ({ mood }: Making, colour: string, far = 0.06) => mood.tone(mood.weather === 'snow' ? blend(colour, SNOW, 0.75) : colour, far).top;
/** The sky, or what hangs on it, cut off where the roof begins. */
const lower = (layer: Layer, top: number): Layer => ({ ...layer, cards: layer.cards.map((c) => ({ ...c, shapes: c.shapes.map((s): Outline => (s.ring.every(([, y]) => y <= top) ? s : { ...s, ring: within(s.ring, [-HALF, 0, HALF, top]) })).filter((s) => s.ring.length > 2) })).filter((c) => c.shapes.length) });
/** What lies out there in the daylight: the roof and the walls keep the light of the scene off it, so it shines a little itself. */
const daylit = (layer: Layer, { mood }: Making, by = 0.85, night = 0.2): Layer => ({ ...layer, cards: layer.cards.map((c) => ({ ...c, tone: { ...c.tone, glow: Math.max(c.tone.glow ?? 0, mood.time === 'night' ? night : by) } })) });
/** The same place out of doors, seen from under a roof: with the weather it has there. */
const outOf = (making: Making): Making => ({ ...making, mood: moodOf(making.d, making.mood.time, making.mood.weather) });
/** Rain or snow that falls outside, for behind a railing or a window. */
const falling = ({ d, mood }: Making, [l, b, r, t]: readonly [number, number, number, number], lift: number): Card[] => {
  const much = Math.round((r - l) * (t - b) * 90);
  if (mood.weather === 'rain' || mood.weather === 'storm') return [{ shapes: count(much, () => { const [x, y] = [between(d, l, r - 0.03), between(d, b, t - 0.08)]; return { ring: [[x, y], [x + 0.004, y], [x + 0.022, y + 0.07], [x + 0.018, y + 0.07]] as Ring }; }), tone: mood.bare('#dbe8ee', 0.1), lift, thick: 0.002, move: { how: 'bob', far: 0.012, takes: 0.7 } }];
  if (mood.weather === 'snow') return [{ shapes: count(much, () => ({ ring: circle(between(d, l, r), between(d, b, t), between(d, 0.005, 0.01), 7) })), tone: mood.bare('#fbfaf4', 0.05), lift, thick: 0.002, move: { how: 'bob', far: 0.02, takes: 5 } }];
  return [];
};
/** An oval lattice: strips that cross on the slant, only where they lie inside this box. */
const weave = ([l, b, r, t]: readonly [number, number, number, number], step: number, thick: number): Ring[] => {
  const [w, h] = [r - l, t - b];
  return count(Math.ceil((w + h) / step), (n) => n * step).flatMap((s) => both.map((k): Ring => { const [a, c]: Spot[] = [[Math.min(s, w), Math.max(0, s - w)], [Math.max(0, s - h), Math.min(s, h)]]; const at = ([u, v]: Spot): Spot => [k > 0 ? l + u : r - u, b + v]; return beam(at(a), at(c), thick); }));
};

/* ---- On the veranda ---- */

/** An armchair of cane, seen from the front: a round back that is woven, a cushion, legs bound with raffia. */
function caneChair(p: Pile, x: number, h: number, cane: string, cushion: string, level = 2) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + u * h, v * h]);
  const [part, dark, pale] = [`cane${x.toFixed(1)}`, shift(cane, -0.17), shift(cane, 0.08)];
  const hoop = (k: number): Ring => soft([[-0.33, 0.36], [-0.41, 0.62], [-0.36, 0.86], [-0.18, 1], [0, 1.03], [0.18, 1], [0.36, 0.86], [0.41, 0.62], [0.33, 0.36]].map(([u, v]): Spot => [u * k, 0.66 + (v - 0.66) * k]), 4).map(([u, v]) => [x + u * h, v * h] as const);
  p.put(level, dark, [hoop(1)], { part }).put(level + 0.4, cane, weave([x - h * 0.3, h * 0.4, x + h * 0.3, h * 0.96], h * 0.075, h * 0.022).map((r) => r.map(([a, b]) => [a, Math.min(b, h * 0.95)] as const)), { part, thick: 0.003 }).put(level + 0.8, pale, [{ ring: hoop(1.04), holes: [hoop(0.83)] }], { part });
  p.put(level + 0.6, shift(cushion, -0.06), [at(soft([[-0.24, 0.42], [-0.25, 0.7], [-0.14, 0.78], [0.14, 0.78], [0.25, 0.7], [0.24, 0.42]], 3) as Spot[])], { part }).put(level + 1, shift(cushion, 0.09), [-0.12, 0, 0.12].map((u) => at([[u - 0.016, 0.43], [u + 0.016, 0.43], [u + 0.016, 0.765], [u - 0.016, 0.765]])), { part, thick: 0.0015 });
  p.put(level + 1.2, dark, [at([[-0.33, 0.1], [0.33, 0.1], [0.36, 0.34], [-0.36, 0.34]])], { part }).put(level + 1.6, cane, [...count(7, (n) => at([[(n - 3) * 0.1 - 0.012, 0.09], [(n - 3) * 0.1 + 0.012, 0.09], [(n - 3) * 0.1 + 0.012, 0.32], [(n - 3) * 0.1 - 0.012, 0.32]])), at([[-0.33, 0.19], [0.33, 0.19], [0.33, 0.22], [-0.33, 0.22]])], { part, thick: 0.003 });
  p.put(level + 2, cushion, [at(soft([[-0.35, 0.33], [-0.37, 0.41], [-0.2, 0.46], [0.2, 0.46], [0.37, 0.41], [0.35, 0.33]], 3) as Spot[])], { part });
  p.put(level + 2.4, pale, both.flatMap((k) => [at(line(10, (t) => [k * (0.36 + 0.1 * Math.sin(t * 2.6)), 0.62 - 0.6 * t + 0.02]).concat(line(10, (t) => [k * (0.3 + 0.1 * Math.sin((1 - t) * 2.6)), 0.02 + 0.58 * t]) as [number, number][])), at(soft([[k * 0.29, 0.58], [k * 0.4, 0.66], [k * 0.49, 0.6], [k * 0.43, 0.54]], 3) as Spot[])]), { part }).put(level + 2.8, dark, both.flatMap((k) => [0.1, 0.3, 0.5].map((v) => at([[k * 0.43 - 0.05, v], [k * 0.43 + 0.04, v], [k * 0.43 + 0.04, v + 0.022], [k * 0.43 - 0.05, v + 0.022]]))), { part, thick: 0.0015 });
}
/** A bluegum: a pale trunk whose bark hangs down in strips, and thin crowns of leaves that hang. */
function gum(p: Pile, x: number, high: number, green: string, level = 2) {
  const { d } = p;
  const lean = between(d, -0.08, 0.08) * high;
  const part = `gum${x.toFixed(1)}`;
  const at = (t: number, off = 0): Spot => [x + lean * t * t + off * high, high * t];
  const boughs = [[0.42, -0.2, 0.7], [0.5, 0.21, 0.76], [0.64, -0.13, 0.9], [0.66, 0.12, 0.94]] as const;
  p.put(level, '#d8c9ae', [rope(line(8, (t) => [...at(t * 0.9)] as [number, number]), high * 0.062, high * 0.02), ...boughs.map(([t, u, v]) => rope([at(t), [at(t)[0] + u * high * 0.45, high * mix(t, v, 0.6)], [x + lean + u * high, high * v]], high * 0.026, high * 0.008))], { part });
  p.put(level + 0.5, '#a8876a', count(7, (n) => { const t = 0.05 + n * 0.075; return rope([at(t, n % 2 ? 0.014 : -0.016), at(t + 0.07, n % 2 ? 0.006 : -0.008)], high * 0.014, high * 0.004); }), { part, thick: 0.003 });
  const move: Motion = { how: 'rock', far: 0.012, takes: 6, about: [x, 0], after: x * 4 };
  const heads = [...boughs.map(([, u, v]) => [x + lean + u * high, high * v, 0.13] as const), [x + lean, high * 0.96, 0.12] as const, [x + lean - 0.08 * high, high * 0.74, 0.09] as const];
  p.put(level + 1, shift(green, -0.06), heads.map(([a, b, r]) => bush(d, a, b, r * high, 8, 0.66)), { part, move }).put(level + 1.6, green, heads.map(([a, b, r]) => bush(d, a - r * high * 0.15, b + r * high * 0.14, r * high * 0.72, 7, 0.6)), { part, move });
  p.put(level + 2.2, shift(green, 0.12), heads.flatMap(([a, b, r]) => count(9, () => leaf(a + between(d, -0.9, 0.9) * r * high, b + between(d, -0.5, 0.45) * r * high, high * 0.05, between(d, -2.1, -1.1)))), { part, move, thick: 0.003 });
}
const veranda: Place = {
  when: 'on the veranda of a bungalow in a hot country: wooden posts, blinds of split bamboo, chairs of cane, a table with glasses, wooden steps down to a garden with palms or bluegums, hills behind; a planter in Burma, a farm in Africa or the Karoo, an evening drink, a letter that is read, waiting for the rains (Burmese Days, Out of Africa, Conrad, Olive Schreiner)',
  inside: true,
  make: (making) => {
    const { d, mood } = making;
    const out = outOf(making);
    const way = side(d);
    const palms = d() < 0.5;
    const [wood, slats, cushion] = pick(d, [['#8a5e3e', '#4f7f6c', '#b5543c'], ['#7d5540', '#3f6f7a', '#c98a3a'], ['#936a48', '#6f8248', '#3d6f8e']] as const);
    const white = '#f6ecd6';
    const TOP = 0.85;
    // The garden: hills, trees that belong to the heat, a hedge in flower, a path that leads away.
    const hills = new Pile(out, 0.36);
    const rise = (x: number) => 0.235 + 0.045 * Math.sin(x * 3 + way) + 0.015 * Math.sin(x * 8);
    hills.put(1, palms ? '#6fa3a8' : '#a08aa0', [land(HALF, (x) => rise(x) + 0.13 + 0.05 * Math.sin(x * 2.4 - way) + 0.02 * Math.sin(x * 7))], { far: 0.6 }).put(2, palms ? '#7fae6c' : '#c9b46c', [land(HALF, rise)]);
    // Rows of tea or of maize over the hill, and the path between them.
    hills.put(2.6, palms ? '#4f8a54' : '#9a9a4c', count(4, (n) => n).flatMap((n) => [[-0.88, -0.16], [0.2, 0.88]].map(([a, b]) => rope(line(12, (t) => { const x = mix(a, b, t); return [x, rise(x) - 0.018 - n * 0.026] as [number, number]; }), 0.012))), { thick: 0.004 });
    hills.put(3, palms ? '#4c7d52' : '#7f8a52', count(13, (n) => bush(d, -0.88 + n * 0.146, rise(-0.88 + n * 0.146) - 0.004, between(d, 0.018, 0.034), 7))).put(3, '#ecd0a0', [ribbon(line(12, (t) => [0.03 - way * 0.09 * Math.sin(t * 3.4), 0.1 + (rise(0) - 0.095) * t] as [number, number]), 0.045, 0.014)]);
    const yard = new Pile(out, 0.3);
    yard.put(3, palms ? '#7fa652' : '#b3aa5c', [land(HALF, (x) => 0.12 + 0.015 * Math.sin(x * 6 + way))]);
    yard.put(3.6, '#ecd0a0', [ribbon(line(12, (t) => [0.01 + way * 0.05 * Math.sin(t * 3.1), 0.128 * t] as [number, number]), 0.085, 0.048)], { thick: 0.003 });
    if (palms) for (const [x, h] of [[-way * 0.68, 0.86], [way * 0.2, 0.7], [way * 0.6, 0.8]] as const) tropic(yard, x, h, 1);
    else for (const [x, h] of [[-way * 0.62, 0.82], [way * 0.22, 0.7], [way * 0.7, 0.8]] as const) gum(yard, x, h, '#7f9a78', 1);
    for (const x of [-0.86, -0.7, -0.5, -0.33, 0.36, 0.52, 0.68, 0.86]) shrub(yard, x, 0.12, between(d, 0.06, 0.085), '#5f8a4c', 4);
    yard.put(5.6, palms ? '#d9527a' : '#d8602f', [-0.84, -0.7, -0.5, -0.35, 0.35, 0.54, 0.7, 0.85].flatMap((x) => count(6, () => { const a = between(d, 0, 6.28); return star(x + Math.cos(a) * 0.05, 0.13 + Math.sin(a) * 0.035, between(d, 0.011, 0.017), 5, 0.6); })), { thick: 0.004 }).put(6, '#f4dc8a', [-0.84, -0.5, 0.35, 0.7].flatMap((x) => count(3, (n) => circle(x + (n - 1) * 0.04, 0.13 + (n % 2) * 0.02, 0.0045, 7))), { thick: 0.0015 });
    // The front of the veranda: a rail with crosses in it, posts with brackets, and a board cut in points under the roof.
    const front = new Pile(making, 0.08);
    const posts = [-0.9, -0.3, 0.3, 0.9];
    for (const k of both) {
      const [a, b] = [Math.min(k * 0.3, k * 0.9), Math.max(k * 0.3, k * 0.9)];
      front.put(3, wood, [box((a + b) / 2, 0.215, b - a, 0.02), box((a + b) / 2, 0.035, b - a, 0.014), box((a + b) / 2, 0.16, b - a, 0.01)]);
      front.put(2.4, shift(wood, 0.06), count(4, (n) => a + ((n + 0.5) * (b - a)) / 4).flatMap((c) => [...both.map((q) => beam([c - q * 0.068, 0.045], [c + q * 0.068, 0.162], 0.0095)), ...count(5, (m) => box(c + (m - 2) * 0.03, 0.168, 0.006, 0.05))]), { thick: 0.004 }).put(3.4, shift(wood, 0.05), [0.25, 0.5, 0.75].map((t) => box(mix(a, b, t), 0.02, 0.013, 0.2)));
      // Blinds that roll up, one lower than the other.
      const [bl, br, low] = [a + 0.03, b - 0.03, k === way ? 0.6 : 0.69];
      front.put(4, '#cdb079', [rect(bl, low, br, TOP)], { part: `blind${k}` }).put(4.5, '#b3935c', count(Math.floor((TOP - low) / 0.017), (n) => rect(bl, low + n * 0.017, br, low + n * 0.017 + 0.005)), { part: `blind${k}`, thick: 0.0015 }).put(4.8, '#8a6a42', [0.2, 0.5, 0.8].map((t) => box(mix(bl, br, t), low, 0.006, TOP - low)), { part: `blind${k}`, thick: 0.0015 }).put(5, '#dcc490', [rect(bl - 0.006, low - 0.014, br + 0.006, low + 0.014)], { part: `blind${k}` }).put(5.6, '#8a6a42', [...[0.2, 0.8].map((t) => box(mix(bl, br, t), low - 0.016, 0.009, 0.034)), rope([[mix(bl, br, 0.8), low], [mix(bl, br, 0.82), low - 0.1]], 0.004)], { part: `blind${k}`, thick: 0.0015 });
    }
    front.put(6, wood, posts.flatMap((x) => [lathe(x, 0, [[0.024, 0], [0.024, 0.05], [0.017, 0.06], [0.017, 0.24], [0.023, 0.25], [0.016, 0.265], [0.016, TOP]])])).put(6.5, shift(wood, 0.08), posts.map((x) => box(x - 0.006, 0.27, 0.006, TOP - 0.29)), { thick: 0.0015 });
    front.put(5.8, shift(wood, 0.04), posts.flatMap((x) => both.filter((k) => Math.abs(x + k * 0.1) < HALF).flatMap((k) => [ribbon(line(9, (t) => [x + k * (0.012 + 0.12 * (1 - Math.cos((t * Math.PI) / 2))), TOP - 0.15 + 0.15 * Math.sin((t * Math.PI) / 2)] as [number, number]), 0.017), ribbon(line(9, (t) => { const a = t * 4.4; const r = 0.024 * (1 - t * 0.6); return [x + k * (0.036 + r * Math.cos(a)), TOP - 0.036 + r * Math.sin(a)] as [number, number]; }), 0.007)])));
    // The roof comes down over it: boards underneath, thatch or shingles above.
    const roof = palms ? '#b08a58' : '#9a5140';
    front.put(7, shift(wood, 0.04), [[[-HALF, TOP - 0.005], ...count(31, (n): Spot[] => { const x = -HALF + ((n + 0.5) * HALF * 2) / 31; return [[x, TOP - 0.03], [x + HALF / 31, TOP - 0.004]]; }).flat(), [HALF, TOP + 0.04], [-HALF, TOP + 0.04]]]).put(6.8, shift(roof, -0.09), [[[-0.98, TOP + 0.02], [0.98, TOP + 0.02], [0.9, TOP + 0.17], [-0.9, TOP + 0.17]]]).put(7.6, roof, tiles(0, TOP + 0.018, 1.96, 1.8, 0.155, 0.056));
    // Three steps down to the path, with a pot on either side.
    front.put(2, shift(wood, -0.05), [rect(-0.26, 0, 0.26, 0.02)]).put(7, '#b8643f', both.map((k) => lathe(k * 0.23, 0, [[0.026, 0], [0.04, 0.055], [0.036, 0.062]]))).put(7.6, '#cf7f55', both.map((k) => box(k * 0.23, 0.052, 0.088, 0.014)));
    for (const k of both) { front.put(6.2, '#4f7f4c', count(7, (n) => frond(k * 0.23, 0.06, 0.13, Math.PI * (0.06 + n * 0.147), 0.13, 0.55)), { part: `fern${k}` }).put(6.6, '#86a95c', count(4, (n) => frond(k * 0.23, 0.06, 0.105, Math.PI * (0.2 + n * 0.2), 0.12, 0.5)), { part: `fern${k}` }); }
    // A lamp on a chain.
    const lx = -way * 0.06;
    front.put(8, IRON, [box(lx, 0.69, 0.004, TOP - 0.69), ...both.map((k) => rope([[lx + k * 0.032, 0.62], [lx + k * 0.03, 0.67], [lx, 0.705]], 0.004))], { part: 'oil' }).put(8, '#cf9f45', [lathe(lx, 0.575, [[0.012, 0], [0.034, 0.012], [0.034, 0.03], [0.014, 0.04]]), lathe(lx, 0.668, [[0.048, 0], [0.02, 0.022], [0.006, 0.028]])], { part: 'oil' }).lit([lathe(lx, 0.612, [[0.013, 0], [0.024, 0.022], [0.012, 0.048], [0.011, 0.062]])], 8.4, '#ffd88c', { part: 'oil', ...(front.night && { shine: { at: [lx, 0.63], wide: 0.95, much: 0.6, colour: '#ffbe66' } }) });
    // The wall of the house on one side, with a door of slats.
    const wall = new Pile(making, 0.06);
    const [wa, wb] = way > 0 ? [0.7, HALF] : [-HALF, -0.7];
    const wx = (wa + wb) / 2;
    wall.put(1, '#5a4438', [box(wx, 0.02, 0.17, 0.62)]).put(2, white, [{ ring: rect(wa, 0, wb, TOP + 0.03), holes: [box(wx, 0.012, 0.165, 0.6)] }]).put(2.6, shift(white, -0.08), count(20, (n) => n * 0.043 + 0.012).flatMap((y) => (y < 0.62 ? [rect(wa, y, wx - 0.1, y + 0.005), rect(wx + 0.1, y, wb, y + 0.005)] : [rect(wa, y, wb, y + 0.005)])).filter((r) => r[1][0] - r[0][0] > 0.004), { thick: 0.0015 });
    wall.put(3, shift(slats, -0.07), both.map((k) => box(wx + k * 0.042, 0.012, 0.078, 0.6))).put(3.6, slats, both.flatMap((k) => count(21, (n) => box(wx + k * 0.042, 0.04 + n * 0.0265 + (n > 10 ? 0.012 : 0), 0.056, 0.016))), { thick: 0.003 }).put(4, shift(slats, 0.06), [{ ring: box(wx, 0, 0.21, 0.645), holes: [box(wx, 0.004, 0.167, 0.612)] }]).put(4.4, '#d3a13a', both.map((k) => circle(wx + k * 0.012, 0.3, 0.006, 9)), { thick: 0.003 });
    // Chairs, and between them a table with what one drinks at sunset.
    const seats = new Pile(making, 0.02);
    caneChair(seats, -way * 0.8, 0.36, '#c9a262', cushion);
    const [tx, th] = [way * 0.19, 0.17];
    seats.put(2, '#a87f48', [...both.map((k) => beam([tx + k * 0.075, 0], [tx - k * 0.05, th], 0.011)), box(tx, 0.05, 0.11, 0.008)], { part: 'tray' }).put(3, '#c9a262', [box(tx, th - 0.004, 0.21, 0.016)], { part: 'tray' }).put(3.5, '#e6c98c', [box(tx, th + 0.006, 0.215, 0.006)], { part: 'tray', thick: 0.003 });
    seats.put(4, '#4f7f62', [lathe(tx - 0.055, th + 0.012, [[0.019, 0], [0.019, 0.05], [0.007, 0.068], [0.007, 0.092]])], { part: 'tray' }).put(4.4, '#f1e3c4', [box(tx - 0.055, th + 0.024, 0.03, 0.024)], { part: 'tray', thick: 0.0015 }).put(4.4, '#8a5a34', [box(tx - 0.055, th + 0.1, 0.01, 0.012)], { part: 'tray', thick: 0.0015 }).put(4, '#cfe2de', [0.012, 0.055].map((q) => lathe(tx + q, th + 0.012, [[0.011, 0], [0.015, 0.038]])), { part: 'tray' }).put(4.4, '#e0a33c', [0.012, 0.055].map((q) => lathe(tx + q, th + 0.015, [[0.0095, 0], [0.012, 0.018]])), { part: 'tray', thick: 0.0015 });
    // In front: a palm in a brass pot, and a helmet against the sun on its stool.
    const edge = new Pile(making, 0);
    const [px, sx] = [-way * 0.84, way * 0.8];
    edge.put(2, '#3f6f4c', count(6, (n) => frond(px, 0.1, between(d, 0.17, 0.21), Math.PI * (0.04 + n * 0.184), 0.13, 0.5)).map((r) => r.map(([a, b]) => [Math.max(-0.98, Math.min(0.98, a)), b] as const)), { part: 'potted' }).put(3, '#76a058', count(5, (n) => frond(px, 0.1, between(d, 0.15, 0.18), Math.PI * (0.14 + n * 0.18), 0.12, 0.45)).map((r) => r.map(([a, b]) => [Math.max(-0.98, Math.min(0.98, a)), b] as const)), { part: 'potted' }).put(4, '#c08f35', [lathe(px, 0, [[0.03, 0], [0.026, 0.012], [0.055, 0.045], [0.05, 0.085], [0.044, 0.09]])], { part: 'potted' }).put(4.6, '#e0b85c', [box(px, 0.084, 0.102, 0.013), box(px, 0.048, 0.106, 0.006), circle(px - 0.02, 0.066, 0.007, 8)], { part: 'potted', thick: 0.003 });
    edge.put(2, '#7a5233', both.map((k) => beam([sx + k * 0.055, 0], [sx + k * 0.035, 0.075], 0.011)), { part: 'stool' }).put(3, '#9a6c46', [box(sx, 0.07, 0.15, 0.014)], { part: 'stool' }).put(3.4, '#efe2c4', [[[sx - 0.076, 0.087], [sx - 0.05, 0.1], ...line(12, (t) => [sx - 0.048 * Math.cos(t * Math.PI), 0.1 + 0.056 * Math.sin(t * Math.PI)] as [number, number]), [sx + 0.05, 0.1], [sx + 0.084, 0.084]], lathe(sx, 0.153, [[0.008, 0], [0.006, 0.009]])], { part: 'stool' }).put(4, '#a8784c', [[[sx - 0.049, 0.1], [sx + 0.049, 0.1], [sx + 0.047, 0.114], [sx - 0.047, 0.114]]], { part: 'stool', thick: 0.003 }).put(4, '#d8c8a4', [rope([[sx - 0.02, 0.114], [sx - 0.012, 0.15]], 0.004), rope([[sx + 0.02, 0.114], [sx + 0.012, 0.15]], 0.004)], { part: 'stool', thick: 0.0015 });
    return {
      layers: [daylit(lower(heaven(out, { high: 1.12, clouds: 2, sunAt: [-way * 0.12, 0.6] }), 0.8), making), daylit(lower(hills.layer(-0.52, 81, -1), 0.8), making), { ...yard.layer(-0.42, 81, -1), cards: [...daylit(lower(yard.layer(-0.42, 81, -1), 0.82), making, 0.7).cards, ...falling(out, [-0.88, 0.12, 0.88, 0.8], 0.12)] }, front.layer(-0.27, 81, -1), wall.layer(-0.16, 81, -1), seats.layer(-0.02, 80, -1), edge.layer(0.52)],
      ground: ground({ ...mood, weather: 'clear' }, '#b98d5e', '#a87e54', 0.1, 'boards', false, [{ colour: laid(out, palms ? '#7fa652' : '#b3aa5c', 0.2), shapes: [{ ring: [[-1, -0.72], [1, -0.72], [1, -0.44], [0, -0.28], [-1, -0.44]] }] }, { colour: laid(out, '#e6c795', 0.2), shapes: [{ ring: [[-0.09, -0.6], [0.11, -0.6], [0.2, -0.3], [-0.2, -0.3]] }] },
        ...count(18, (n) => (n - 9) * 0.115 + 0.05).filter((_, n) => n % 3 === way + 1).map((x) => ({ colour: thin('#e6b983', 0.35), shapes: [{ ring: rect(x, -0.27, x + 0.107, 0.72) }] })), ...pools(mood, [[lx, -0.16]], 0.3)]),
      rows: rows({ back: { z: -0.35, on: () => 0.02, far: 0.24, tall: 0.24 }, middle: { z: 0.0 }, air: { z: -0.38, on: () => 0.62 } }),
      fire: glow(mood, lx, 0.56, -0.12, 0.5),
    };
  },
};
/** A coconut palm: a ringed stem that leans, and long feathers. */
function tropic(p: Pile, x: number, high: number, level = 2) {
  const { d } = p;
  const lean = between(d, 0.04, 0.12) * (x > 0 ? -1 : 1) * high;
  const top: Spot = [x + lean, high * 0.78];
  const [part, move]: [string, Motion] = [`coco${x.toFixed(1)}`, { how: 'rock', far: 0.02, takes: 5.5, about: [...top], after: x * 5 }];
  const stem = (t: number): [number, number] => [x + lean * t ** 1.7, top[1] * t];
  const feather = (a: number, long: number): Ring => {
    const at = (t: number): Spot => [top[0] + Math.cos(a) * long * t, top[1] + Math.sin(a) * long * t - long * 0.66 * t * t];
    return [...line(9, (t) => { const [u, v] = at(t); return [u, v + long * 0.045 * Math.sin(t * Math.PI)] as [number, number]; }), ...count(11, (n): Spot[] => { const t = 1 - (n + 0.5) / 11; const [[u, v], [q, r]] = [at(t), at(Math.max(0, t - 0.045))]; const deep = long * 0.2 * Math.sin(Math.min(1, t * 0.9 + 0.12) * Math.PI) ** 0.7; return [[u + Math.cos(a) * deep * 0.3, v - deep], [q, r - long * 0.018]]; }).flat()].map(([u, v]) => [Math.max(-0.97, Math.min(0.97, u)), Math.max(0, v)] as const);
  };
  p.put(level, '#93704c', [rope(line(10, stem), high * 0.05, high * 0.026)], { part }).put(level + 0.4, '#b8946a', count(12, (n) => { const [a, b] = stem(0.06 + n * 0.076); return box(a, b, high * (0.046 - n * 0.0016), high * 0.007); }), { part, thick: 0.0015 });
  p.put(level + 0.8, '#467a50', [-0.5, 0.35, 1.05, 2.05, 2.8, 3.6].map((a) => feather(a + between(d, -0.1, 0.1), high * 0.35)), { part, move }).put(level + 1.6, '#6fa05a', [0.0, 0.75, 1.55, 2.45, 3.15].map((a) => feather(a + between(d, -0.1, 0.1), high * 0.33)), { part, move }).put(level + 1.4, '#b5763f', [-0.035, 0.005, 0.04].map((u, n) => circle(top[0] + u * high, top[1] - high * (0.03 + (n % 2) * 0.018), high * 0.022, 10)), { part, thick: 0.004 });
}

/* ---- A house in China ---- */

/** Real signs, written with a brush, in a square of 1: heaven, great, king, mountain. From chapter 25 of the Tao Te Ching: heaven is great, the king is great. */
const SIGNS = {
  heaven: [[[0.18, 0.86], [0.82, 0.88]], [[0.1, 0.58], [0.9, 0.6]], [[0.5, 0.87], [0.49, 0.56], [0.34, 0.24], [0.06, 0.04]], [[0.5, 0.58], [0.66, 0.26], [0.95, 0.05]]],
  great: [[[0.08, 0.62], [0.92, 0.65]], [[0.5, 0.96], [0.49, 0.62], [0.35, 0.28], [0.06, 0.04]], [[0.5, 0.62], [0.66, 0.28], [0.95, 0.05]]],
  king: [[[0.14, 0.88], [0.86, 0.9]], [[0.2, 0.5], [0.8, 0.52]], [[0.06, 0.08], [0.94, 0.1]], [[0.5, 0.9], [0.5, 0.08]]],
} satisfies Record<string, Spot[][]>;
const brushed = (sign: keyof typeof SIGNS, x: number, y: number, s: number): Ring[] => SIGNS[sign].map((stroke) => ribbon(stroke.map(([a, b]): Spot => [x + (a - 0.5) * s, y + b * s]), s * 0.12, s * 0.075));
/** Bars of a window in a pattern of squares within squares, as they are cut there. */
const lattice = (l: number, b: number, r: number, t: number, bar: number): Ring[] => {
  const [w, h] = [r - l, t - b];
  const at = (u: number, v: number, q: number, s: number) => rect(l + u * w, b + v * h, l + q * w, b + s * h);
  const [p, q] = [bar / w, bar / h];
  return [at(0.24, 0, 0.24 + p, 1), at(0.76 - p, 0, 0.76, 1), at(0, 0.18, 1, 0.18 + q), at(0, 0.82 - q, 1, 0.82), at(0.24, 0.34, 0.76, 0.34 + q), at(0.24, 0.66 - q, 0.76, 0.66), at(0.41, 0.34, 0.41 + p, 0.66), at(0.59 - p, 0.34, 0.59, 0.66), at(0, 0.5 - q / 2, 0.24, 0.5 + q / 2), at(0.76, 0.5 - q / 2, 1, 0.5 + q / 2), at(0.5 - p / 2, 0, 0.5 + p / 2, 0.18), at(0.5 - p / 2, 0.82, 0.5 + p / 2, 1), at(0.5 - p / 2, 0.66, 0.5 + p / 2, 0.82), at(0.5 - p / 2, 0.18, 0.5 + p / 2, 0.34)];
};
const chineseHouse = room('inside a house in China: red pillars, windows with a wooden lattice and bamboo before them, a long table with a scroll, brushes and a bowl of incense, a painting of mountains, red lanterns, tiles of grey stone; a sage, a scholar, a mandarin, a tea house, a family of long ago (Tao Te Ching, Confucius, Pearl Buck, The Dream of the Red Chamber); for Japan take "japanese room"', (k) => {
  const { d, mood, card, glows, lit } = k;
  const [plaster, red, dark] = pick(d, [['#ead9b4', '#a83a2c', '#5a3428'], ['#e3d3b8', '#9c3a30', '#4a3230'], ['#e8dcc0', '#b0452f', '#54382a']] as const);
  const HIGH = 1.0;
  const panes = both.map((q) => (q < 0 ? rect(-0.69, 0.3, -0.36, 0.76) : rect(0.36, 0.3, 0.69, 0.76)));
  const gold = '#d3a13a';
  const [first, ...world] = k.outside({ sun: [[-0.5, 0.7], [0.54, 0.7]], half: 0.86, high: 0.96, land: 'none', from: 0.3 });
  /** Bamboo close to the window: canes with knots, and leaves that hang in threes. */
  const canes = [-0.66, -0.6, -0.41, 0.4, 0.47, 0.64].map((x) => ({ x, lean: between(d, -0.03, 0.03), w: between(d, 0.013, 0.019) }));
  const peaks = (x0: number, high: number, n: number): Ring => { const all = many(n, () => [x0 + between(d, -0.24, 0.24), high * between(d, 0.7, 1.05), between(d, 0.06, 0.1)] as const); return [...line(40, (t) => { const x = x0 - 0.24 + 0.48 * t; return [x, 0.3 + Math.max(0.02, ...all.map(([c, h, w]) => h * Math.sqrt(Math.max(0, 1 - (Math.abs(x - c) / w) ** 2.6))))] as [number, number]; }), [x0 + 0.24, 0.2], [x0 - 0.24, 0.2]]; };
  const sheer = (colour: string, shapes: Ring[], lift: number, far: number): Card => { const c = card(colour, shapes, lift, far); return { ...c, tone: { ...c.tone, glow: mood.time === 'night' ? 0.2 : 0.8 } }; };
  /** A lantern of red silk with ribs, gold above and below, and a tassel. */
  const lampion = (x: number, y: number, s: number, lift: number): Card[] => {
    const part = `lampion${x}`;
    const move: Motion = { how: 'rock', far: 0.02, takes: 5, about: [x, 0.94], after: x * 7 };
    return [
      card('#3a2a28', [rect(x - 0.003, y + s * 0.4, x + 0.003, 0.94)], lift, 0, { part, move, thick: 0.003 }), card(gold, [ribbon([[x, y - s * 0.42], [x, y - s * 1.0]], s * 0.13, s * 0.17)], lift, 0, { part, move }),
      glows(lit ? '#f0552f' : '#c23a2a', [turned(x, y - s * 0.42, [[0.22, 0], [0.5, 0.14], [0.62, 0.42], [0.5, 0.7], [0.22, 0.84]], s, 4)], lift + 0.006, [x, y, 0.85, 0.5, '#ff8a4a'], { part, move, ...(lit && { tone: { top: '#f0552f', low: '#ffb35a', high: y + 0.1, glow: 1.15 } }) }),
      card(lit ? '#ff9a5a' : '#e0664a', [-0.32, 0, 0.32].map((u) => ribbon(line(8, (t) => [x + u * s * Math.sin(Math.PI * (0.12 + 0.76 * t)) * 1.1, y - s * 0.4 + s * 0.8 * t] as [number, number]), s * 0.03)), lift + 0.0125, 0, { part, move, thick: 0.0015, ...(lit && { tone: { top: '#ffb070', glow: 1.1 } }) }),
      card(gold, [box(x, y - s * 0.47, s * 0.52, s * 0.1), box(x, y + s * 0.38, s * 0.52, s * 0.1)], lift + 0.0125, 0, { part, move, thick: 0.004 }),
    ];
  };
  const scroll = (x: number, w: number, y: number, t: number, lift: number, part: string): Card[] => [card('#b89a62', [rect(x - w / 2, y, x + w / 2, t)], lift, 0.06, { part }), card('#f3e8cc', [rect(x - w / 2 + 0.014, y + 0.03, x + w / 2 - 0.014, t - 0.03)], lift + 0.004, 0.05, { part, thick: 0.004 }), card(dark, [box(x, y - 0.012, w + 0.03, 0.018), box(x, t - 0.006, w + 0.014, 0.012)], lift + 0.008, 0.04, { part }), card(gold, [-1, 1].map((q) => circle(x + q * (w / 2 + 0.016), y - 0.003, 0.01, 10)), lift + 0.0125, 0.04, { part, thick: 0.003 })];
  const TABLE = 0.27;
  return {
    layers: [
      stand(-0.6, [first, ...world, sheer('#8fa7a4', [peaks(-0.52, 0.36, 5), peaks(0.52, 0.4, 5)], 0.02, 0.6), sheer('#6f9088', [peaks(-0.5, 0.2, 5), peaks(0.54, 0.24, 5)], 0.028, 0.45),
        sheer('#7f9a4f', canes.flatMap(({ x, lean, w }) => [ribbon([[x, 0.2], [x + lean, 0.95]], w, w * 0.8)]), 0.04, 0.12), sheer('#c3cc84', canes.flatMap(({ x, lean, w }) => many(6, (n) => box(x + lean * (n * 0.13 + 0.06), 0.27 + n * 0.115, w * 1.15, 0.006))), 0.0465, 0.1),
        { ...sheer('#547f45', canes.flatMap(({ x, lean }) => many(12, (n) => { const y = 0.36 + Math.floor(n / 3) * 0.14; const q = n % 2 ? 1 : -1; return blade(x + lean * 0.6, y, between(d, 0.07, 0.1), q > 0 ? between(d, -0.9, 0.1) : Math.PI + between(d, -0.1, 0.9), 0.13); })), 0.05, 0.08), move: { how: 'drift', far: 0.006, takes: 5 } }]),
      stand(-0.5, [
        ...k.wall({ high: HIGH, colour: plaster, holes: panes, pattern: 'none', far: 0.12 }),
        // Wood along the foot, with panels; frames and lattices.
        card(shift(red, -0.08), [rect(-HALF, 0, HALF, 0.24)], 0.008, 0.08), card(red, [{ ring: rect(-HALF, 0, HALF, 0.24), holes: many(11, (n) => box(-0.84 + n * 0.168, 0.045, 0.13, 0.15)) }], 0.0135, 0.07), card(shift(red, 0.09), many(11, (n) => { const x = -0.84 + n * 0.168; return [[x - 0.04, 0.12], [x, 0.09], [x + 0.04, 0.12], [x, 0.15]] as Ring; }), 0.0155, 0.06, { thick: 0.003 }),
        card(red, panes.map((p) => ({ ring: rect(p[0][0] - 0.026, p[0][1] - 0.03, p[1][0] + 0.026, p[2][1] + 0.026), holes: [p] })), 0.0137, 0.06), card(shift(red, -0.05), panes.flatMap((p) => lattice(p[0][0], p[0][1], p[1][0], p[2][1], 0.0085)), 0.0135, 0.05, { thick: 0.005 }), card(shift(red, 0.07), panes.map((p) => rect(p[0][0] - 0.034, p[0][1] - 0.036, p[1][0] + 0.034, p[0][1] - 0.022)), 0.021, 0.05),
        // The painting: a path of water between mountains, a hut, a pine; and the two lines beside it.
        ...scroll(0, 0.28, 0.4, 0.9, 0.014, 'scroll'),
        card('#a9b3a4', [within(soft([[-0.12, 0.6], [-0.09, 0.72], [-0.05, 0.8], [-0.02, 0.84], [0.01, 0.76], [0.04, 0.66], [0.07, 0.72], [0.1, 0.62], [0.13, 0.56], [0, 0.55]], 4), [-0.124, 0.43, 0.124, 0.87])], 0.0225, 0.04, { part: 'scroll', thick: 0.0015 }), card('#66776e', [within(soft([[-0.13, 0.47], [-0.11, 0.6], [-0.07, 0.65], [-0.04, 0.58], [-0.01, 0.52], [0.05, 0.5], [0.08, 0.58], [0.11, 0.56], [0.14, 0.46], [0, 0.45]], 4), [-0.124, 0.434, 0.124, 0.87])], 0.0245, 0.04, { part: 'scroll', thick: 0.0015 }),
        card('#e9ddc0', [[[-0.03, 0.434], [0.04, 0.434], [0.015, 0.475], [0.03, 0.5], [0.0, 0.535], [-0.005, 0.5], [-0.02, 0.47]]], 0.0265, 0.04, { part: 'scroll', thick: 0.0015 }), card('#2f3a38', [ribbon([[-0.075, 0.47], [-0.07, 0.53], [-0.085, 0.57]], 0.007, 0.004), ...[[-0.09, 0.575], [-0.062, 0.55], [-0.095, 0.54]].map(([a, b]) => circle(a, b, 0.02, 12, 0.4)), [[0.06, 0.47], [0.1, 0.47], [0.1, 0.49], [0.106, 0.49], [0.08, 0.507], [0.054, 0.49], [0.06, 0.49]] as Ring], 0.0285, 0.03, { part: 'scroll', thick: 0.0015 }), card('#b8392f', [box(0.098, 0.84, 0.017, 0.017)], 0.0285, 0.03, { part: 'scroll', thick: 0.0015 }),
        ...[-1, 1].flatMap((q) => { const x = q * 0.215; return [card('#a8322d', [box(x, 0.46, 0.072, 0.4)], 0.014, 0.05), card('#2a2426', k.read([...brushed(q > 0 ? 'heaven' : 'king', x, 0.72, 0.056), ...brushed('great', x, 0.62, 0.056)], 0).map((r) => r), 0.0215, 0.03, { thick: 0.0015 }), card(gold, [box(x, 0.852, 0.08, 0.011), box(x, 0.455, 0.08, 0.009), star(x, 0.54, 0.018, 4, 0.5)], 0.0215, 0.04, { thick: 0.003 })]; }),
        // Painted beams under the roof.
        card(dark, [rect(-HALF, 0.915, HALF, HIGH + 0.02)], 0.026, 0.05, { high: 2 }), card('#3f7a6e', many(8, (n) => box(-0.8125 + n * 0.232, 0.935, 0.2, 0.052)), 0.033, 0.04, { high: 2 }), card(gold, many(8, (n) => -0.8125 + n * 0.232).flatMap((x) => [{ ring: box(x, 0.94, 0.19, 0.042), holes: [box(x, 0.944, 0.182, 0.034)] }, ...[-0.052, 0, 0.052].map((u) => star(x + u, 0.961, 0.014, 4, 0.5))]), 0.0405, 0.03, { high: 2, thick: 0.003 }),
      ]),
      stand(-0.37, [
        // Four pillars on stone feet, with brackets that branch under the beam.
        ...[-0.8, -0.3, 0.3, 0.8].flatMap((x, n) => [card(red, [box(x, 0.03, 0.07, 0.92)], 0.004 + n * 0.0001, 0.04, { high: 1 }), card(shift(red, 0.08), [box(x - 0.018, 0.05, 0.012, 0.86)], 0.0112 + n * 0.0001, 0.03, { thick: 0.003, high: 1 }), card('#a39c90', [turned(x, 0, [[0.055, 0], [0.058, 0.016], [0.044, 0.044]], 1, 2)], 0.0112 + n * 0.0001, 0.04), card(gold, [box(x, 0.86, 0.074, 0.009), box(x, 0.8, 0.074, 0.006)], 0.0145 + n * 0.0001, 0.03, { thick: 0.003 })]),
        card('#3f7a6e', [-0.8, -0.3, 0.3, 0.8].flatMap((x) => [turned(x, 0.88, [[0.045, 0], [0.05, 0.016], [0.09, 0.03], [0.095, 0.05], [0.045, 0.052]])]), 0.0185, 0.03, { high: 2 }), card(red, [rect(-HALF, 0.925, HALF, 0.96)], 0.025, 0.03, { high: 2 }), card(gold, [rect(-HALF, 0.93, HALF, 0.935), ...many(19, (n) => circle(-0.9 + n * 0.1, 0.946, 0.007, 8))], 0.0325, 0.02, { high: 2, thick: 0.003 }),
        ...lampion(-0.53, 0.75, 0.15, 0.012), ...lampion(0.53, 0.75, 0.15, 0.0122),
      ]),
      stand(-0.26, [
        // The long table with turned-up ends.
        card(shift(dark, -0.04), [rect(-0.24, 0.1, 0.24, TABLE - 0.02)], 0, 0.02), card(shift(dark, 0.07), [...[-1, 1].flatMap((q) => [box(q * 0.235, 0, 0.026, TABLE), [[q * 0.222, TABLE - 0.02], [q * 0.15, TABLE - 0.02], [q * 0.17, TABLE - 0.045], [q * 0.205, TABLE - 0.055], [q * 0.222, TABLE - 0.09]] as Ring]), rect(-0.24, 0.05, 0.24, 0.064)], 0.006), card(shift(dark, 0.02), [{ ring: rect(-0.225, TABLE - 0.06, 0.225, TABLE - 0.018), holes: many(5, (n) => box((n - 2) * 0.085, TABLE - 0.05, 0.06, 0.02)) }], 0.0035), card(shift(dark, 0.12), [[[-0.3, TABLE], [-0.27, TABLE - 0.02], [0.27, TABLE - 0.02], [0.3, TABLE], [0.302, TABLE + 0.022], [0.285, TABLE + 0.004], [0.26, TABLE - 0.002], [-0.26, TABLE - 0.002], [-0.285, TABLE + 0.004], [-0.302, TABLE + 0.022]]], 0.0125),
        // A bowl of bronze with three sticks that smoke.
        ...k.piece('incense', 0, TABLE - 0.002, 1, [['#c98a5a', 0.004, [-0.012, 0, 0.012].map((q) => ribbon([[q * 0.5, 0.05], [q * 1.6, 0.13]], 0.0035))], ['#5f7a62', 0.009, [turned(0, 0.014, [[0.034, 0], [0.05, 0.018], [0.045, 0.044], [0.053, 0.052]], 1, 3), ...[-0.03, 0, 0.03].map((q) => box(q, 0, 0.01, 0.02)), ...[-1, 1].map((q) => ({ ring: box(q * 0.05, 0.04, 0.018, 0.03), holes: [box(q * 0.05, 0.047, 0.009, 0.016)] }))]], ['#8fa583', 0.0155, [box(0, 0.05, 0.1, 0.008), box(0, 0.032, 0.09, 0.004)]], ['#ff9a4a', 0.0175, [-0.012, 0, 0.012].map((q) => circle(q * 1.6, 0.131, 0.0035, 7))]]),
        { ...card('#f3ecdf', [ribbon(line(18, (t) => [0.035 * Math.sin(t * 8) * (0.2 + t), TABLE + 0.14 + 0.32 * t] as [number, number]), 0.007, 0.024), ribbon(line(14, (t) => [0.018 - 0.03 * Math.sin(t * 7) * (0.2 + t), TABLE + 0.135 + 0.22 * t] as [number, number]), 0.005, 0.015)], 0.0205, 0.3, { part: 'fume', thick: 0.0015 }), move: { how: 'rock', far: 0.05, takes: 5, about: [0, TABLE + 0.13] } },
        // A scroll that lies open, brushes in their pot, ink, and a jar of white and blue.
        ...k.piece('writing', -0.17, TABLE - 0.002, 1, [['#f3e8cc', 0.005, [rect(-0.055, 0, 0.075, 0.012)]], ['#d8c49a', 0.01, [circle(-0.058, 0.012, 0.013, 12), circle(0.076, 0.012, 0.013, 12)]], ['#5a3428', 0.0155, [circle(-0.058, 0.012, 0.005, 8), circle(0.076, 0.012, 0.005, 8)]], ['#7a5233', 0.004, [-0.022, 0, 0.02].map((q) => ribbon([[0.02 + q * 0.6, 0.05], [0.02 + q * 1.4, 0.125]], 0.005))], ['#f3ead8', 0.005, [-0.022, 0, 0.02].map((q) => blade(0.02 + q * 1.4, 0.12, 0.028, Math.PI / 2 - q * 6, 0.2))], ['#6f8f7a', 0.0108, [box(0.02, 0.01, 0.036, 0.055)]]]),
        ...k.piece('vase', 0.18, TABLE - 0.002, 1, [['#4f7f4a', 0.002, [ribbon([[0, 0.11], [-0.01, 0.18], [0.02, 0.25]], 0.006), ...many(7, (n) => blade(-0.004 + n * 0.003, 0.15 + n * 0.015, 0.06, n % 2 ? 0.5 : 2.5, 0.16))]], ['#eef0ea', 0.009, [turned(0, 0, [[0.024, 0], [0.04, 0.03], [0.044, 0.06], [0.03, 0.09], [0.016, 0.105], [0.02, 0.125]], 1, 3)]], ['#3d5f9c', 0.0155, [box(0, 0.008, 0.055, 0.006), box(0, 0.098, 0.036, 0.005), star(0, 0.054, 0.022, 6, 0.5), blade(0.018, 0.05, 0.022, 0.6, 0.2), blade(-0.018, 0.05, 0.022, 2.5, 0.2)]]]),
      ]),
      stand(0.0, [
        // A chair with a yoke like the hat of a mandarin.
        ...k.piece('yoke', -0.82, 0, 0.42, [[shift(dark, -0.03), 0, [rect(-0.21, 0.06, 0.21, 0.4)]], [shift(dark, 0.05), 0.006, [...[-1, 1].flatMap((q) => [ribbon([[q * 0.22, 0], [q * 0.215, 0.5], [q * 0.19, 1.0]], 0.034), ribbon([[q * 0.22, 0.62], [q * 0.27, 0.66], [q * 0.29, 0.44]], 0.03)]), ribbon([[-0.3, 1.03], [-0.2, 1.0], [-0.08, 1.05], [0.08, 1.05], [0.2, 1.0], [0.3, 1.03]], 0.045), rect(-0.2, 0.07, 0.2, 0.1)]], [red, 0.0075, [soft([[-0.06, 0.45], [-0.055, 0.75], [-0.065, 1.02], [0.065, 1.02], [0.055, 0.75], [0.06, 0.45]], 3)]], [gold, 0.0145, [{ ring: circle(0, 0.82, 0.036, 16), holes: [circle(0, 0.82, 0.02, 12)] }]], [shift(dark, 0.1), 0.0135, [rect(-0.25, 0.41, 0.25, 0.455), [[-0.21, 0.41], [0.21, 0.41], [0.19, 0.34], [0.12, 0.37], [-0.12, 0.37], [-0.19, 0.34]]]]]),
      ]),
      stand(0.45, [
        // A stool of porcelain like a drum, and a little pine that is a hundred years old.
        ...k.piece('drum', -0.82, 0, 1, [['#4f8a8a', 0, [turned(0, 0, [[0.05, 0], [0.072, 0.045], [0.072, 0.095], [0.05, 0.14]], 1, 3)]], ['#dcebdf', 0.0055, [turned(0, 0.032, [[0.069, 0], [0.074, 0.038], [0.069, 0.076]], 1, 3)]], ['#3d6f8e', 0.0115, [{ ring: circle(0, 0.07, 0.024, 16), holes: [circle(0, 0.07, 0.013, 12)] }, ...[-0.05, 0.05].map((q) => star(q, 0.07, 0.014, 4, 0.5)), ...many(9, (n) => circle((n - 4) * 0.0125, 0.022, 0.004, 6)), ...many(9, (n) => circle((n - 4) * 0.0125, 0.12, 0.004, 6))]]]),
        ...k.piece('bonsai', 0.8, 0, 1, [['#6b4a34', 0.002, [ribbon([[0.02, 0.05], [0.045, 0.1], [0.0, 0.135], [-0.03, 0.17]], 0.024, 0.008), ribbon([[0.025, 0.115], [0.07, 0.15]], 0.011, 0.005)]], ['#3f6a4a', 0.008, [[-0.05, 0.17, 0.052], [0.075, 0.145, 0.042], [0.005, 0.205, 0.045]].map(([x, y, r]) => [...line(16, (t) => [x + r * Math.cos(t * Math.PI), y + r * 0.62 * Math.sin(t * Math.PI) * (0.86 + 0.14 * Math.abs(Math.sin(t * 12.5)))] as [number, number])])], ['#77a05c', 0.0135, [[-0.056, 0.182, 0.034], [0.07, 0.155, 0.028], [0.0, 0.218, 0.028]].map(([x, y, r]) => [...line(12, (t) => [x + r * Math.cos(t * Math.PI), y + r * 0.5 * Math.sin(t * Math.PI)] as [number, number])])], ['#3d5f7a', 0.009, [[[-0.062, 0.05], [0.082, 0.05], [0.07, 0.01], [-0.05, 0.01]], rect(-0.045, 0, -0.025, 0.012), rect(0.045, 0, 0.065, 0.012)]], ['#5f86a0', 0.0145, [rect(-0.066, 0.044, 0.086, 0.056)]]]),
      ]),
    ],
    ground: k.ground('#a59f95', 'diamonds', { accent: '#968f86', on: panes.flatMap((p) => k.sunlit(p, 3, 3, { from: -0.3, deep: 0.5, much: 0.9 })) }),
    rows: { ...k.rows(0.7, 0.62), back: k.row(-0.2, 0.08, 0.24, [[-1, -0.7], [-0.3, 0.3], [0.7, 1]]), middle: k.row(-0.03, 0.04, 0.3, [[-1, -0.66], [0.78, 1]]) },
    fire: k.burning([0, 0.7, -0.05], lit ? 0.95 : 0.15, '#ffc088'),
  };
});

/* ---- Old China ---- */

/** Mountains like fingers: steep on all sides and round on top. */
const karst = (d: Dice, from: number, to: number, high: readonly [number, number], wide: readonly [number, number], n: number, foot: number): Outline => {
  const all = count(n, (k) => [mix(from, to, (k + between(d, 0.2, 0.8)) / n), between(d, ...high), between(d, ...wide)] as const);
  return land(HALF, (x) => foot + Math.max(0, ...all.map(([c, h, w]) => h * Math.max(0, 1 - (Math.abs(x - c + 0.012 * Math.sin(x * 60 + c * 9)) / w) ** 2.7) ** 0.62)) + 0.008 * Math.sin(x * 40), 150);
};
/** A roof of dark tiles, bent up at its corners, with a ridge that ends in horns. */
function curled(p: Pile, x: number, y: number, wide: number, high: number, tiled: string, level = 4, ridge = 0.62) {
  const roof = p.open(tiled);
  const w = wide / 2;
  const edge = (u: number): Spot => [x + u * w, y + high * (0.02 + 0.42 * Math.abs(u) ** 4)];
  const up = (u: number): Spot => [x + u * w * ridge, y + high * (0.86 + 0.05 * u * u)];
  const slope = (u: number, t: number): Spot => { const [[a, b], [c, e]] = [edge(u), up(u)]; return [mix(a, c, t ** 0.78), mix(b, e, t ** 1.12)]; };
  p.put(level, roof, [[...line(14, (t) => [...edge(2 * t - 1)] as [number, number]), ...line(6, (t) => [...slope(1, t)] as [number, number]).slice(1), ...line(6, (t) => [...slope(-1, 1 - t)] as [number, number]).slice(0, -1)]]);
  if (p.far < 0.5) p.put(level + 0.5, shift(roof, -0.075), count(Math.max(5, Math.round(wide / 0.026)), (n, all = Math.max(5, Math.round(wide / 0.026))) => { const u = (((n + 0.5) / all) * 2 - 1) * 0.96; return rope([slope(u, 0.05), slope(u, 0.5), slope(u, 0.95)], 0.0045); }), { thick: 0.0015 });
  p.put(level + 0.8, shift(roof, 0.08), [rope(line(14, (t) => [...edge(2 * t - 1)] as [number, number]), Math.min(0.011, high * 0.09))]).put(level + 1, shift(roof, -0.05), [[...line(8, (t) => { const [a, b] = up(2 * t - 1); return [a, b - high * 0.03] as [number, number]; }), [x + w * ridge * 1.07, y + high * 1.1], [x + w * ridge * 0.94, y + high * 0.99], ...line(6, (t) => [x + w * ridge * 0.9 * (1 - 2 * t), y + high * 0.95] as [number, number]), [x - w * ridge * 0.94, y + high * 0.99], [x - w * ridge * 1.07, y + high * 1.1]]]);
}
/** A white house with dark tiles, its gables in steps like the head of a horse; lattice windows, a door with a lantern on either side. */
function whiteHouse(p: Pile, x: number, wide: number, floors: number, floor: number, tiled: string, wood: string, y = 0) {
  const { d } = p;
  const [w, eaves] = [wide / 2, y + floors * floor];
  const wall = pick(d, ['#f3ead8', '#ece0c8', '#e6dccb']);
  const holes: Ring[] = [];
  const bars: Ring[] = [];
  const cols = Math.max(2, Math.round(wide / 0.13));
  const step = (wide * 0.9) / cols;
  p.put(0, GLASS, [box(x, y, wide - 0.02, floors * floor - 0.01)]);
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const cx = x - wide * 0.45 + (c + 0.5) * step;
    if (!f && c === Math.floor(cols / 2)) {
      p.put(3, '#a39a8c', [box(cx, y, step * 0.72, floor * 0.05), { ring: box(cx, y, step * 0.62, floor * 0.76), holes: [box(cx, y + floor * 0.05, step * 0.48, floor * 0.66)] }]).put(2.6, wood, both.map((k) => box(cx + k * step * 0.12, y + floor * 0.04, step * 0.22, floor * 0.68))).put(3.4, '#d3a13a', both.map((k) => circle(cx + k * step * 0.05, y + floor * 0.36, 0.005, 8)), { thick: 0.003 });
      curled(p, cx, y + floor * 0.78, step * 1.0, floor * 0.2, tiled, 5, 0.66);
      if (p.far < 0.35) p.lit(both.map((k) => circle(cx + k * step * 0.44, y + floor * 0.62, floor * 0.062, 14, 1.1)), 6.5, '#e2502f', { part: 'paper', tone: p.night ? { top: '#f0592f', low: '#ffb45a', high: y + floor * 0.8, glow: 1.2 } : p.mood.bare('#c23a2a', p.far) }).put(6.9, '#d9a63f', both.flatMap((k) => [box(cx + k * step * 0.44, y + floor * 0.675, floor * 0.06, floor * 0.018), box(cx + k * step * 0.44, y + floor * 0.545, floor * 0.06, floor * 0.018), box(cx + k * step * 0.44, y + floor * 0.48, floor * 0.018, floor * 0.065)]), { thick: 0.0015 });
      continue;
    }
    const [a, b, e, h] = [cx - step * 0.27, y + (f + 0.3) * floor, cx + step * 0.27, y + (f + 0.74) * floor];
    holes.push(rect(a, b, e, h));
    if (p.home(0.75)) p.lit([rect(a - 0.003, b - 0.003, e + 0.003, h + 0.003)], 1, '#ffc56e');
    bars.push(...lattice(a, b, e, h, 0.0045));
    p.put(3, wood, [{ ring: rect(a - 0.008, b - 0.008, e + 0.008, h + 0.008), holes: [rect(a, b, e, h)] }]);
  }
  p.put(1.6, wood, bars, { thick: 0.003 }).put(2, wall, [{ ring: rect(x - w, y, x + w, eaves), holes }]).put(2.5, shift(wall, -0.09), [rect(x - w, y, x + w, y + floor * 0.12)], { thick: 0.003 });
  curled(p, x, eaves - 0.012, wide * 1.02, floor * 0.55, tiled, 3.6, 0.92);
  // The end walls stand higher than the roof, and go up in steps, each with its own tiles.
  for (const k of both) {
    const s = floor * 0.17;
    const at = (n: number): Spot => [x + k * (w - n * s * 1.25), eaves + floor * (0.12 + n * 0.2)];
    const steps = count(3, at);
    p.put(5, wall, [[[x + k * w, y], [x + k * (w - s * 0.72), y], [x + k * (w - s * 0.72), eaves - 0.01], ...[...steps].reverse().flatMap(([a, b], n): Spot[] => (n ? [[steps[2 - n + 1][0], b], [a, b]] : [[a - k * s * 1.25, eaves - 0.01], [a - k * s * 1.25, b], [a, b]]))]]);
    p.put(6, p.open(shift(tiled, -0.03)), steps.flatMap(([a, b]) => [[[a + k * s * 0.24, b + 0.012], [a + k * s * 0.1, b - 0.002], [a - k * s * 1.3, b - 0.002], [a - k * s * 1.3, b + 0.009], [a + k * s * 0.05, b + 0.01]] as Ring]));
  }
  return eaves + floor * 0.6;
}
/** A willow at the water: a trunk that leans, and curtains of leaves that hang down from it. */
function willow(p: Pile, x: number, high: number, green: string, level = 3) {
  const { d } = p;
  const way = x > 0 ? -1 : 1;
  const h = high;
  const part = `willow${x.toFixed(1)}`;
  const hold = (u: number) => Math.max(-0.96, Math.min(0.96, u));
  const top: Spot = [x + way * h * 0.1, h * 0.7];
  const arms = [-0.34, -0.2, -0.04, 0.12, 0.27, 0.4].map((u, n): Spot => [hold(x + way * h * (0.08 + u)), h * (0.86 + 0.1 * Math.cos(u * 4) - (n === 5 ? 0.08 : 0))]);
  p.put(level, '#6b5444', [rope([[x - way * h * 0.02, 0], [x - way * h * 0.01, h * 0.24], [x + way * h * 0.05, h * 0.5], top], h * 0.1, h * 0.045), ...arms.map((a) => rope([top, [mix(top[0], a[0], 0.55), mix(top[1], a[1], 0.8)], a], h * 0.03, h * 0.008)), [[x - way * h * 0.12, 0], [x + way * h * 0.08, 0], [x, h * 0.09]]], { part }).put(level + 0.4, '#8a7058', [rope([[x - way * h * 0.035, h * 0.03], [x - way * h * 0.022, h * 0.24], [x + way * h * 0.03, h * 0.46]], h * 0.018, h * 0.008)], { part, thick: 0.003 });
  const move: Motion = { how: 'rock', far: 0.022, takes: 5.5, about: [top[0], h], after: x * 3 };
  /** A strand: leaves in pairs down a thread. */
  const strand = (a: number, b: number, long: number, bow: number): Ring => { const n = Math.max(5, Math.round(long / (h * 0.045))); const at = (t: number): Spot => [hold(a + bow * Math.sin(t * 1.9)), Math.max(0.004, b - long * t)]; const w = h * 0.02; return [...count(n, (k): Spot[] => { const [u, v] = at((k + 0.5) / n); const [q, r] = at(k / n); return [[q + w * 0.2, r], [hold(u + w), v - h * 0.014]]; }).flat(), at(1), ...count(n, (k): Spot[] => { const t = 1 - (k + 0.5) / n; const [u, v] = at(t); const [q, r] = at(Math.max(0, t - 0.5 / n)); return [[hold(u - w), v - h * 0.014], [q - w * 0.2, r]]; }).flat()]; };
  const curtain = (many: number, long: readonly [number, number], drop: number) => count(many, (n) => { const t = (n + 0.5) / many; const u = -0.4 + 0.86 * t; const [a, b] = [hold(x + way * h * (0.08 + u)), h * (0.98 - 1.05 * u * u - drop)]; return strand(a, b, h * between(d, ...long) * (0.75 + 0.5 * Math.abs(u) * 2), h * u * 0.1 * way); });
  p.put(level - 1, shift(green, -0.09), curtain(15, [0.4, 0.6], 0.06), { part: `${part}b`, move: { ...move, after: x * 3 + 1 } }).put(level + 1, shift(green, -0.03), [bush(d, x + way * h * 0.08, h * 0.87, h * 0.2, 9, 0.55), bush(d, hold(x + way * h * 0.3), h * 0.83, h * 0.13, 8, 0.6), bush(d, hold(x - way * h * 0.16), h * 0.84, h * 0.13, 8, 0.6)], { part, move }).put(level + 1.6, green, curtain(13, [0.32, 0.54], 0.02), { part, move }).put(level + 2.4, shift(green, 0.09), curtain(8, [0.2, 0.42], 0), { part, move, thick: 0.003 });
}
const oldChina: Place = {
  when: 'old China out of doors: a town with walls and a gate, white houses with bent roofs of dark tiles, a bridge of stone over the canal, willows, a boat with a roof of mats, steep mountains in the mist; the empire, a sage on his way, a mandarin, a poem (Tao Te Ching, Confucius, Marco Polo, The Good Earth, Judge Dee); for Japan take "eastern city" or "japanese garden"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [tiled, wood] = pick(d, [['#4a5058', '#8a4632'], ['#53565f', '#7a4a34'], ['#46545a', '#9a4a34']] as const);
    const sky = heaven(making, { clouds: 1, sunAt: [way * 0.24, 1.0], more: [
      { shapes: [karst(d, -0.9, 0.9, [0.4, 0.62], [0.09, 0.15], 7, 0.3)], tone: mood.tone('#8fa8a8', 0.86, { high: 0.95 }), lift: 0.04 },
      { shapes: [karst(d, -0.92, 0.92, [0.26, 0.5], [0.08, 0.13], 8, 0.26)], tone: mood.tone('#6f9490', 0.7, { high: 0.8 }), lift: 0.047 }, { ...mist(making, 0.5, 0.055, 1, 0.07) },
    ] });
    const far = new Pile(making, 0.5);
    far.put(1, '#5f8a78', [karst(d, -0.92, -0.2, [0.2, 0.34], [0.09, 0.14], 4, 0.22), karst(d, 0.24, 0.92, [0.2, 0.36], [0.09, 0.14], 4, 0.22)]).put(2, '#4f7a5c', count(16, (n) => bush(d, -0.88 + n * 0.117, 0.27 + between(d, -0.02, 0.05), between(d, 0.03, 0.05), 7)));
    // A tower of stone far off, with seven storeys.
    const tx = -way * 0.4;
    count(7, (n) => { const [w, y] = [0.075 - n * 0.006, 0.36 + n * 0.052]; far.put(2.4, '#e0d2b4', [box(tx, y, w, 0.05)]).put(3, '#7a5a48', [box(tx, y + 0.008, w * 0.24, 0.026)], { thick: 0.003 }); curled(far, tx, y + 0.04, w * 1.6, 0.022, tiled, 3.6, 0.6); });
    far.put(4, '#c99a45', [lathe(tx, 0.725, [[0.006, 0], [0.003, 0.014], [0.006, 0.022], [0, 0.05]])]);
    // The wall of the town, and over its gate a hall with two roofs.
    const wall = new Pile(making, 0.34);
    const gx = way * 0.14;
    const brick = '#a39a8c';
    wall.put(2, brick, [battlement(-HALF, HALF, 0.24, 0.022)]).put(2.6, shift(brick, -0.06), count(70, () => { const [x, r] = [between(d, -0.88, 0.88), Math.floor(between(d, 0, 9))]; return box(x, 0.02 + r * 0.024, 0.036, 0.016); }).filter((r) => Math.abs((r[0][0] + r[1][0]) / 2 - gx) > 0.24), { thick: 0.003 }).put(2.8, shift(brick, 0.07), [box(0, 0.225, HALF * 2, 0.01)], { thick: 0.003 });
    const hole = arch(gx, 0, 0.12, 0.19, 14);
    wall.put(3, '#3a3434', [hole]).put(3.4, shift(brick, 0.04), [{ ring: [[gx - 0.23, 0], [gx + 0.23, 0], [gx + 0.205, 0.31], [gx - 0.205, 0.31]], holes: [hole] }]).put(4, shift(brick, 0.12), [{ ring: arch(gx, 0, 0.155, 0.212, 14), holes: [hole] }, box(gx, 0.3, 0.43, 0.014)]).put(3.2, '#8a4632', both.map((k) => box(gx + k * 0.046, 0, 0.026, 0.15))).put(4, '#a8322d', [box(gx, 0.235, 0.12, 0.034)]).put(4.5, '#e0b85c', [{ ring: box(gx, 0.237, 0.114, 0.03), holes: [box(gx, 0.241, 0.106, 0.022)] }, ...[-0.03, 0, 0.03].map((q) => star(gx + q, 0.252, 0.0095, 4, 0.5))], { thick: 0.0015 });
    for (const [n, [w, y, h]] of ([[0.36, 0.31, 0.115], [0.27, 0.48, 0.1]] as const).entries()) {
      const bays = 5 - n;
      const step = (w * 0.94) / bays;
      const open = count(bays, (c) => box(gx - w * 0.47 + (c + 0.5) * step, y + h * 0.16, step * 0.66, h * 0.62));
      wall.put(1.4, '#3a2c2c', [box(gx, y, w * 0.94, h)]).lit(open.filter(() => wall.home(0.9)), 1.6, '#ffb95e').put(2, '#d8c4a0', [{ ring: box(gx, y, w * 0.96, h * 1.02), holes: open }]).put(2.6, wood, [...count(bays + 1, (c) => box(gx - w * 0.47 + c * step, y, 0.012, h)), box(gx, y + h * 0.86, w * 0.98, h * 0.1), box(gx, y, w * 1.06, h * 0.09), ...open.flatMap((r) => [-0.2, 0.2].map((k) => box((r[0][0] + r[1][0]) / 2 + k * step * 0.66, r[0][1], 0.0035, h * 0.62)))]);
      curled(wall, gx, y + h * 0.9, w * 1.62, n ? 0.12 : 0.085, tiled, 4.4, n ? 0.52 : 0.62);
    }
    const main = new Pile(making, 0.17);
    whiteHouse(main, -way * 0.72, 0.42, 2, 0.195, tiled, wood);
    whiteHouse(main, way * 0.76, 0.34, 2, 0.18, tiled, wood);
    whiteHouse(main, -way * 0.38, 0.22, 1, 0.2, tiled, wood);
    // The bridge: a high round arch, blocks of stone in a ring, a railing with carved posts.
    const mid = new Pile(making, 0.09);
    const bx = way * 0.1;
    const [half, r] = [0.36, 0.13];
    const deck = (x: number) => 0.035 + 0.17 * Math.cos((Math.min(half, Math.abs(x - bx)) / half) * (Math.PI / 2)) ** 1.25;
    const stone = '#c3b69c';
    const under = line(22, (t) => [bx - r * Math.cos(t * Math.PI), 0.006 + r * 1.13 * Math.sin(t * Math.PI)] as [number, number]);
    mid.put(3, stone, [[[bx - half, 0], ...under, [bx + half, 0], ...line(36, (t) => { const x = bx + half - 2 * half * t; return [x, deck(x)] as [number, number]; })]]);
    mid.put(3.6, shift(stone, 0.08), count(13, (n): Ring => { const [a, b] = [((n + 0.06) / 13) * Math.PI, ((n + 0.94) / 13) * Math.PI]; const at = (q: number, k: number): Spot => [bx - r * k * Math.cos(q), 0.006 + r * 1.13 * k * Math.sin(q)]; return [at(a, 1.0), at(a, 1.2), at(b, 1.2), at(b, 1.0)]; }), { thick: 0.004 }).put(3.5, shift(stone, -0.08), count(26, () => { const x = bx + between(d, 0.17, 0.33) * (d() < 0.5 ? -1 : 1); return box(x, between(d, 0.01, Math.max(0.012, deck(x) - 0.035)), 0.036, 0.015); }), { thick: 0.003 });
    const rail = (up: number, thick: number) => rope(line(30, (t) => { const x = bx - half + 2 * half * t; return [x, deck(x) + up] as [number, number]; }), thick);
    mid.put(4, shift(stone, 0.05), [rail(0, 0.016), rail(0.058, 0.01)]).put(3.4, shift(stone, -0.03), count(10, (n) => { const x = bx - half + ((n + 0.5) * 2 * half) / 10; return { ring: [[x - 0.028, deck(x - 0.028) + 0.006], [x + 0.028, deck(x + 0.028) + 0.006], [x + 0.028, deck(x + 0.028) + 0.05], [x - 0.028, deck(x - 0.028) + 0.05]] as Ring, holes: [circle(x, deck(x) + 0.028, 0.012, 10)] }; })).put(4.6, shift(stone, 0.11), count(11, (n) => { const x = bx - half + (n * 2 * half) / 10; return lathe(x, deck(x) - 0.004, [[0.0085, 0], [0.0085, 0.066], [0.0055, 0.072], [0.0095, 0.082], [0.005, 0.094], [0, 0.098]]); }));
    // A boat with a roof of mats, moored beside it.
    const boat = new Pile(making, 0.05);
    const [ox, s] = [-way * 0.47, 0.42];
    const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [ox + way * u * s, v * s]);
    const rock: Partial<Card> = { part: 'sampan', move: { how: 'rock', far: 0.012, takes: 5, about: [ox, 0] } };
    boat.put(2, '#4a3a34', [at([[-0.2, 0.06], [0.2, 0.06], [0.2, 0.2], [-0.2, 0.2]])], rock).put(3, '#7a5238', [at([[-0.5, 0.13], [-0.42, 0.02], [0.4, 0.01], [0.56, 0.15], [0.5, 0.15], [0.38, 0.085], [-0.38, 0.085], [-0.46, 0.14]])], rock).put(3.6, '#a87a50', [at([[-0.47, 0.1], [0.45, 0.095], [0.47, 0.115], [-0.48, 0.12]])], { ...rock, thick: 0.003 });
    boat.put(4, '#c3a468', [at([[-0.25, 0.09], [-0.24, 0.2], ...line(10, (t): [number, number] => [-0.24 + 0.46 * t, 0.2 + 0.085 * Math.sin(t * Math.PI) ** 0.7]), [0.23, 0.09], [0.17, 0.09], ...line(8, (t): [number, number] => [0.17 - 0.32 * t, 0.17 + 0.04 * Math.sin(t * Math.PI)]), [-0.15, 0.09]])], rock).put(4.5, '#9a7a48', count(6, (n) => at([[-0.23 + n * 0.085, 0.21 + 0.06 * Math.sin((n + 0.4) * 0.52)], [-0.22 + n * 0.085, 0.21 + 0.06 * Math.sin((n + 0.4) * 0.52)], [-0.22 + n * 0.085, 0.275 - 0.02 * Math.abs(n - 2.5)], [-0.23 + n * 0.085, 0.275 - 0.02 * Math.abs(n - 2.5)]])), { ...rock, thick: 0.0015 }).put(2.5, '#5a4032', [rope([at([[-0.42, 0.06]])[0], at([[-0.62, 0.42]])[0]], 0.007, 0.005)], rock);
    const near = new Pile(making, 0.03);
    willow(near, way * 0.82, 0.86, '#86a656');
    willow(near, -way * 0.88, 0.7, '#7f9f5a');
    // The bank in front: worn stones, irises, a crane that fishes.
    const edge = new Pile(making, 0);
    for (const k of both) blocks(edge, k > 0 ? 0.56 : -0.92, k > 0 ? 0.92 : -0.56, 0.05, '#b5aa94', 2);
    edge.put(1, '#5f8a4c', count(18, (n) => { const x = (n % 2 ? 1 : -1) * (0.6 + n * 0.018); return rope([[x, 0.03], [x + between(d, -0.012, 0.012), 0.1], [x + between(d, -0.04, 0.04), between(d, 0.14, 0.2)]], 0.011, 0.002); }));
    if (mood.weather !== 'snow') edge.put(4.5, '#6f6fb0', [-0.86, -0.76, -0.65, 0.64, 0.74, 0.88].map((x, n) => { const [a, b, q] = [x, 0.13 + (n % 3) * 0.022, 0.02]; return [[a, b - q * 0.8], [a + q * 0.4, b - q * 0.1], [a + q * 1.1, b - q * 0.7], [a + q * 0.9, b + q * 0.2], [a + q * 0.45, b + q * 0.3], [a, b + q * 1.2], [a - q * 0.45, b + q * 0.3], [a - q * 0.9, b + q * 0.2], [a - q * 1.1, b - q * 0.7], [a - q * 0.4, b - q * 0.1]] as Ring; })).put(4.9, '#f0cf6a', [-0.86, -0.76, -0.65, 0.64, 0.74, 0.88].map((x, n) => circle(x, 0.13 + (n % 3) * 0.022, 0.005, 7)), { thick: 0.0015 });
    const wet = mood.tone('#5f938c', 0.14).top;
    return {
      layers: [sky, { ...far.layer(-0.54, 81, -1), cards: [...far.layer(-0.54, 81, -1).cards, { ...mist(making, 0.26, 0.055, 2, 0.05) }] }, wall.layer(-0.43, 81, -1), main.layer(-0.33, 81, -1), mid.layer(-0.17, 81, -1), boat.layer(-0.1, 81, -1), near.layer(0.06, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#c3b494', '#aca188', 0.3, 'stones', false, [
        { colour: laid(making, '#a59c86'), shapes: [{ ring: [[-1, -0.37], [0, -0.21], [1, -0.37], [1, -0.02], ...line(20, (t) => [1 - 2 * t, 0.03 + 0.02 * Math.sin(t * 9)] as [number, number])] }] },
        { colour: wet, shapes: [{ ring: [[-1, -0.35], [0, -0.19], [1, -0.35], [1, -0.05], ...line(20, (t) => [1 - 2 * t, 0.0 + 0.02 * Math.sin(t * 9)] as [number, number])] }] },
        { colour: thin(shift(mood.low, 0.05), 0.4), shapes: count(15, (n) => ({ ring: box(-0.9 + n * 0.128, -0.2 + ((n * 7) % 5) * 0.035 - Math.abs(-0.9 + n * 0.128) * 0.06, between(d, 0.06, 0.12), 0.007) })) },
        { colour: thin('#4a3f3a', 0.22), shapes: [{ ring: circle(bx, -0.09, 0.11, 22, 0.36) }] },
        ...pools(mood, [[-way * 0.72, 0.04], [way * 0.76, 0.04]], 0.24)]),
      rows: rows({ back: { z: -0.26, on: () => 0.02, taken: [[bx - 0.36, bx + 0.36]] }, middle: { z: 0.01 }, air: { on: () => 0.92 } }),
      fire: glow(mood, 0, 0.42, 0.05, 0.44, '#ff9f5a'),
    };
  },
};
/* ---- Harbours of the south ---- */

const PORT: Style = { walls: ['#e2a55c', '#d98570', '#ecc98a', '#cf7550', '#e9b7a0', '#f0dcb4'], roofs: ['#b9603f'], trim: '#fbf0d8', doors: ['#3f7a72', '#4f6f8f', '#6f8248', '#8a4a3a'], tops: ['eaves'], pane: 'sash', shutters: 1, bricks: 0, tile: 0.026 };
/** A boat of the Mediterranean with its long slanting yard; the sail is set or tied up. */
function lateen(p: Pile, x: number, y: number, long: number, way: number, hull: string, sail: string | undefined, n: number) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * long, y + v * long]);
  const more: Partial<Card> = { part: `lateen${n}`, move: { how: 'rock', far: 0.014, takes: 5 + n * 0.7, about: [x, y], after: n * 1.7 } };
  p.put(3, hull, [at([[-0.5, 0.17], [-0.44, 0.02], [-0.3, -0.03], [0.34, -0.03], [0.5, 0.06], [0.6, 0.24], [0.52, 0.22], [0.36, 0.13], [-0.3, 0.12], [-0.42, 0.18]])], more).put(3.6, '#f6ead0', [at([[-0.47, 0.13], [-0.3, 0.085], [0.38, 0.095], [0.56, 0.19], [0.575, 0.215], [0.36, 0.125], [-0.3, 0.115], [-0.46, 0.165]])], { ...more, thick: 0.003 }).put(3.6, shift(hull, -0.09), [at([[-0.43, 0.02], [-0.3, -0.03], [0.34, -0.03], [0.48, 0.05], [0.3, 0.01], [-0.3, 0.01]])], { ...more, thick: 0.003 });
  p.put(1.4, '#6b4a36', [rope([at([[0.04, 0.1]])[0], at([[0.1, 1.0]])[0]], long * 0.035, long * 0.022)], more).put(2.6, '#8a6242', [rope([at([[0.62, 0.36]])[0], at([[0.1, 0.86]])[0], at([[-0.42, 1.32]])[0]], long * 0.026, long * 0.014)], more);
  p.put(1.2, '#5a4438', [rope([at([[0.1, 0.98]])[0], at([[0.56, 0.2]])[0]], 0.0028), rope([at([[0.1, 0.98]])[0], at([[-0.44, 0.17]])[0]], 0.0028)], { ...more, thick: 0.0015 });
  if (sail) p.put(2, sail, [at([[0.6, 0.36], [0.1, 0.84], [-0.4, 1.29], ...line(8, (t): [number, number] => [-0.4 - 0.05 * Math.sin(t * Math.PI) + 0.0 * t, 1.29 - 1.04 * t]), [0.1, 0.24]])], more).put(2.3, shift(sail, -0.08), [0.34, 0.6, 0.84].map((t) => rope([at([[mix(0.6, -0.4, t), mix(0.36, 1.29, t)]])[0], at([[mix(0.5, -0.43, t), 0.28]])[0]], 0.004)), { ...more, thick: 0.0015 });
  else p.put(2.9, '#e9d9b8', count(6, (k) => { const [a, b] = [0.04 + k * 0.155, 0.04 + (k + 0.94) * 0.155]; const q = (t: number): Spot => [mix(0.6, -0.4, t), mix(0.37, 1.29, t)]; const [[u, v], [r, s]] = [q(a), q(b)]; return at([[u, v], [mix(u, r, 0.5) - 0.045, mix(v, s, 0.5) - 0.045], [r, s], [mix(u, r, 0.5) + 0.02, mix(v, s, 0.5) + 0.02]]); }), more);
}
const southernHarbour: Place = {
  when: 'a harbour in the south, on the Mediterranean: tall houses in ochre and pink with green shutters round the quay, a fort on its rock, boats with slanting yards, nets that dry, gulls, lemons; Marseilles, Naples, Genoa, Piraeus, Malta, long ago or now (The Count of Monte Cristo, Around the World in Eighty Days); for the cold north take "harbour"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const sea = pick(d, ['#2f8fa0', '#3582a8', '#2f94a8']);
    // An island with a prison far out, and the fort on its rock where one sails in.
    const far = new Pile(making, 0.5);
    const ix = -way * 0.08;
    far.put(1, '#b0a088', [[[ix - 0.16, 0.16], ...line(9, (t) => [ix - 0.14 + 0.28 * t, 0.2 + 0.014 * Math.sin(t * 25)] as [number, number]), [ix + 0.16, 0.16]]], { far: 0.62 }).put(1.6, '#cdb894', [box(ix, 0.2, 0.13, 0.06), box(ix - 0.06, 0.2, 0.05, 0.1), box(ix + 0.058, 0.2, 0.045, 0.085)], { far: 0.6 }).put(2, '#6f6456', [-0.03, 0, 0.03].map((q) => box(ix + q, 0.225, 0.008, 0.013)), { far: 0.6, thick: 0.0015 });
    const fx = way * 0.42;
    const stone = '#d9ba86';
    far.put(2, '#a3917a', [soft([[fx - way * 0.2, 0.12], [fx - way * 0.17, 0.2], [fx - way * 0.1, 0.26], [fx + way * 0.1, 0.29], [fx + way * 0.5, 0.32], [fx + way * 0.5, 0.12]], 3).map(([x, y]) => [Math.max(-HALF, Math.min(HALF, x)), y] as const)]).put(3, '#7f9468', count(7, (n) => bush(d, fx + way * (0.02 + n * 0.07), 0.27 + n * 0.008, between(d, 0.03, 0.05), 7)));
    const tower = (x: number, y: number, w: number, h: number) => far.put(4, stone, [battlement(x - w / 2, x + w / 2, y + h, w * 0.09, y)]).put(4.4, shift(stone, -0.08), [box(x, y + h * 0.86, w * 1.02, 0.007), ...count(9, () => box(x + between(d, -0.38, 0.38) * w, y + between(d, 0.08, 0.76) * h, 0.022, 0.009))], { thick: 0.003 }).put(4.8, '#5a4a40', [box(x, y + h * 0.6, 0.009, 0.026), box(x + w * 0.22, y + h * 0.36, 0.009, 0.02)], { thick: 0.0015 }).lit([box(x, y + h * 0.6, 0.009, 0.026)], 5);
    far.put(3.6, shift(stone, 0.04), [battlement(Math.min(fx - way * 0.08, fx + way * 0.34), Math.max(fx - way * 0.08, fx + way * 0.34), 0.38, 0.013, 0.22)]);
    tower(fx - way * 0.09, 0.2, 0.115, 0.27);
    tower(fx + way * 0.1, 0.24, 0.09, 0.2);
    far.put(3.4, '#6b4a36', [box(fx - way * 0.09, 0.47, 0.004, 0.09)]).put(3.6, '#b8392f', [[[fx - way * 0.09, 0.555], [fx - way * 0.03, 0.545], [fx - way * 0.03, 0.515], [fx - way * 0.09, 0.525]]], { part: 'colours', move: { how: 'rock', far: 0.05, takes: 3, about: [fx - way * 0.09, 0.54] } });
    // The town climbs up on both sides, with the dome of a church.
    const rear = new Pile(making, 0.3);
    const up = way > 0 ? [-HALF, -0.34] as const : [0.34, HALF] as const;
    rear.put(1, '#9a8f6a', [land(HALF, (x) => (x * way < -0.2 ? 0.1 + 0.32 * Math.min(1, (-x * way - 0.2) / 0.55) : 0.02))]);
    for (const [k, y] of [[0, 0.4], [1, 0.2]] as const) street(rear, PORT, up[0] + (way > 0 ? 0 : k ? 0 : 0.14), up[1] - (way > 0 ? (k ? 0 : 0.14) : 0), { floors: [2, 3], floor: 0.105, wide: [0.11, 0.16], y: (x) => y - 0.16 + 0.22 * Math.max(0, (-x * way - 0.3) / 0.6), shop: false, chimney: false, fine: false });
    const cx = -way * 0.6;
    rear.put(5, '#ecd3a0', [box(cx, 0.4, 0.13, 0.22), box(cx, 0.61, 0.145, 0.012)]).put(5.4, '#6f5a50', [-0.035, 0, 0.035].map((q) => arch(cx + q, 0.53, 0.018, 0.055, 7)), { thick: 0.003 });
    rear.put(5.6, rear.open('#4f8a86', 0.6), [[...line(16, (t) => [cx + 0.064 * Math.cos(t * Math.PI), 0.622 + 0.078 * Math.sin(t * Math.PI)] as [number, number])]]).put(6, '#e6c98a', [lathe(cx, 0.695, [[0.013, 0], [0.013, 0.026], [0.0, 0.05]]), ...[-0.5, 0, 0.5].map((q) => rope(line(6, (t) => [cx + 0.064 * q * Math.cos((t * Math.PI) / 2) * 1.0, 0.622 + 0.078 * Math.sin((t * Math.PI) / 2)] as [number, number]), 0.004))], { thick: 0.003 });
    const main = new Pile(making, 0.16);
    const [h1, h2] = [way > 0 ? -HALF : 0.42, way > 0 ? -0.42 : HALF];
    street(main, { ...PORT, shop: 0.7, flowers: 0.6 }, h1, h2, { floors: [3, 3], floor: 0.165, wide: [0.24, 0.27], chimney: false });
    washing(main, [-way * 0.86, 0.45], [-way * 0.52, 0.43], 0.035, 0.05, 8);
    house(main, { ...PORT, shop: 1 }, way * 0.81, 0.24, 2, 0.18, { chimney: false, top: 'eaves' });
    // The boats, one with its sail set.
    const fleet = new Pile(making, 0.12);
    lateen(fleet, way * 0.14, 0.04, 0.34, way, '#2f6f8f', '#f1e2c0', 1);
    lateen(fleet, -way * 0.2, 0.03, 0.29, -way, '#b8472f', undefined, 2);
    lateen(fleet, way * 0.47, 0.03, 0.24, -way, '#4f7f56', undefined, 3);
    birds(fleet, -way * 0.05, 0.74, 3, 0.036, '#fbf6ea');
    // The edge of the quay: old stone, iron rings, bollards with a gull on one, a net that hangs to dry.
    const quay = new Pile(making, 0.05);
    blocks(quay, -HALF, HALF, 0.05, '#cbb48e');
    for (const x of [-0.3, 0.32]) quay.put(4, '#5f6266', [lathe(x * way, 0.044, [[0.019, 0], [0.014, 0.028], [0.025, 0.036], [0.017, 0.05]])]);
    quay.put(5, '#d9c08c', [rope(sag([-way * 0.3, 0.07], [-way * 0.22, 0.03], 0.012), 0.006), rope(sag([way * 0.32, 0.07], [way * 0.45, 0.035], 0.012), 0.006)]);
    prop(quay, 'bird', way * 0.32, 0.092, 0.07, { way: -way, level: 6, colour: '#f6f2e6' });
    const net = new Pile(making, 0.03);
    const [na, nb] = [way * 0.62, way * 0.92];
    net.put(2, '#8a6242', [box(na, 0, 0.018, 0.4), box(nb, 0, 0.018, 0.4), beam([na - way * 0.02, 0.385], [nb + way * 0.005, 0.385], 0.014)]);
    const hem = (t: number, k: number): Spot => [mix(na, nb, t), mix(0.38 - 0.03 * Math.abs(Math.sin(t * Math.PI * 3)), 0.1 + 0.06 * Math.sin(t * 5 + 1) + 0.03 * Math.abs(Math.sin(t * Math.PI * 3)), k)];
    net.put(2.6, '#b98a5a', [...count(15, (n) => { const t = (n + 0.5) / 15; return rope(line(6, (k) => { const [a, b] = hem(Math.max(0, Math.min(1, t + (n % 2 ? 0.035 : -0.035) * Math.sin(k * 9))), k); return [a, b] as [number, number]; }), 0.0042); }), ...count(7, (n) => rope(line(16, (t) => [...hem(t, (n + 0.6) / 7.2)] as [number, number]), 0.0042)), rope(line(16, (t) => [...hem(t, 1)] as [number, number]), 0.009)], { part: 'net', thick: 0.0015, move: { how: 'rock', far: 0.008, takes: 5, about: [(na + nb) / 2, 0.38] } }).put(3.2, '#e08a4a', count(8, (n) => circle(...(hem((n + 0.5) / 8, 1) as [number, number]), 0.0115, 9)), { part: 'net', thick: 0.004, move: { how: 'rock', far: 0.008, takes: 5, about: [(na + nb) / 2, 0.38] } });
    // In front: a barrow-load of lemons and oranges, sardines, tall jars, a cat that waits.
    const edge = new Pile(making, 0);
    const jx = -way * 0.86;
    edge.put(3, '#c77a4c', [lathe(jx, 0, [[0.016, 0], [0.026, 0.02], [0.055, 0.1], [0.05, 0.135], [0.022, 0.158], [0.022, 0.18], [0.03, 0.188]]), lathe(jx + way * 0.105, 0, [[0.014, 0], [0.022, 0.016], [0.045, 0.08], [0.04, 0.108], [0.018, 0.128], [0.018, 0.144], [0.025, 0.15]])]).put(2.6, '#b0663c', both.map((k) => ({ ring: lathe(jx + k * 0.034, 0.11, [[0.022, 0], [0.024, 0.05], [0.012, 0.065]]), holes: [lathe(jx + k * 0.034, 0.12, [[0.011, 0], [0.013, 0.034], [0.006, 0.044]])] }))).put(3.4, '#f0d7a8', [box(jx, 0.095, 0.107, 0.006), box(jx, 0.083, 0.1, 0.003), box(jx + way * 0.105, 0.074, 0.086, 0.005)], { thick: 0.0015 });
    const kx = way * 0.76;
    edge.put(3, '#a8764a', [box(kx - 0.062, 0, 0.115, 0.055), box(kx + 0.062, 0, 0.115, 0.055), box(kx, 0.062, 0.115, 0.05)]).put(3.6, '#cf9f68', [[-0.062, 0], [0.062, 0], [0, 0.062]].flatMap(([q, y]) => [0.004, 0.022, 0.04].map((v) => box(kx + q, y + v, 0.116, 0.011))), { thick: 0.003 });
    edge.put(2.4, '#f0c944', count(6, (n) => lathe(kx - 0.045 + n * 0.018, 0.1 + (n % 2) * 0.008, [[0.004, 0], [0.0145, 0.009], [0.012, 0.023], [0.003, 0.029]]))).put(2.4, '#e8893a', [-0.105, -0.085, -0.066, 0.068, 0.088, 0.107].map((q, n) => circle(kx + q, 0.058 + (n % 2) * 0.006, 0.0155, 10))).put(2.7, '#5f8a4a', [leaf(kx - 0.03, 0.12, 0.035, 2.2), leaf(kx + 0.03, 0.122, 0.032, 0.8)]);
    cat(edge, way * 0.6, 0, 0.1, way, '#d3924f', 6);
    const wet = mood.tone(sea, 0.16).top;
    return {
      layers: [(() => { const sky = heaven(making, { clouds: 2, more: [range(making, 0.3, 0.44, '#a89a94', 1.1)] }); return { ...sky, cards: [...sky.cards, ...horizon(making, 0.21, sunIn(sky), 0.066, sea)] }; })(), far.layer(-0.52, 81, -1), rear.layer(-0.44, 81, -1), water(making, -0.36, 0.07, shift(sea, 0.03), 0.28, 0), main.layer(-0.32, 81, -1), fleet.layer(-0.24, 81, -1), water(making, -0.17, 0.055, sea, 0.14, 1.4), quay.layer(-0.08, 80, -1), net.layer(0.02, 80, -1), edge.layer(0.53)],
      ground: ground(mood, '#d6bc90', sea, 0.3, 'stones', true, [{ colour: wet, shapes: [{ ring: rect(-1, -0.72, 1, -0.09) }] }, { colour: thin(mood.tone('#f0dcb4', 0.05).top, 0.6), shapes: count(15, (n) => ({ ring: box(-0.9 + n * 0.128, -0.045, 0.12, 0.05) })) }, ...pools(mood, [[-way * 0.7, 0.0]], 0.3)]),
      rows: rows({ back: { z: -0.2, on: () => 0.02 }, middle: { z: -0.01, taken: [beside(na, nb)] }, air: { on: () => 0.84 } }),
      fire: glow(mood, -way * 0.5, 0.4, 0.05, 0.46),
    };
  },
};
/** A second pile on the same sheets as the first, for colours of its own: one pile makes one paper of what is nearly the same colour far away. */
const over = (under: Layer, top: Layer): Layer => { const lifts = (layer: Layer) => layer.cards.map((c) => c.lift ?? 0); const up = Math.max(...lifts(under)) + 0.006 - Math.min(...lifts(top)); return { ...under, cards: [...under.cards, ...top.cards.map((c) => ({ ...c, lift: (c.lift ?? 0) + up }))] }; };
/** From here to there, whichever way round. */
function beside(a: number, b: number): [number, number] { return [Math.min(a, b) - 0.03, Math.max(a, b) + 0.03]; }

/* ---- A ship of war ---- */

const warship: Place = {
  when: 'on the deck of a warship of the first or second world war: grey steel, a turret with its guns, the bridge with a mast and radar, a rail of wire, a life-raft, shells, the sea behind; the navy, a convoy, a mutiny, a storm (The Caine Mutiny, The Cruel Sea, HMS Ulysses)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [grey, plank] = pick(d, [['#8496a4', '#8a8478'], ['#8a979c', '#9a8a70'], ['#7f90a0', '#7f8684']] as const);
    const [dark, pale] = [shift(grey, -0.12), shift(grey, 0.09)];
    const sky = heaven(making, { clouds: 3, more: gulls(d, mood, way) });
    sky.cards.push(...horizon(making, 0.3, sunIn(sky), 0.05));
    // Another of the convoy, a long way off, with its smoke.
    const off = new Pile(making, 0.55);
    const ox = -way * 0.36;
    const tiny = (all: readonly Spot[]): Ring => all.map(([u, v]) => [ox + way * u * 0.2, 0.285 + v * 0.2]);
    off.put(2, '#5f7080', [tiny([[-0.8, 0.12], [-0.72, 0], [0.72, 0], [0.98, 0.16], [0.5, 0.12], [0.4, 0.12], [0.38, 0.3], [0.2, 0.3], [0.2, 0.44], [0.1, 0.44], [0.1, 0.12], [-0.02, 0.12], [-0.04, 0.36], [-0.16, 0.36], [-0.14, 0.12], [-0.34, 0.12], [-0.34, 0.22], [-0.5, 0.22], [-0.5, 0.12]])]).put(1.6, '#5f7080', [rope([tiny([[0.15, 0.4]])[0], tiny([[0.15, 0.78]])[0]], 0.004), rope([tiny([[0.4, 0.2]])[0], tiny([[0.68, 0.26]])[0]], 0.004)]).put(1, '#8f979c', [soft([[-0.1, 0.36], [-0.2, 0.52], [-0.5, 0.66], [-0.9, 0.7], [-0.86, 0.6], [-0.5, 0.54], [-0.26, 0.42], [-0.16, 0.36]], 4).map(([u, v]) => tiny([[u, v]])[0])], { move: { how: 'drift', far: 0.01, takes: 8 } });
    // The bridge: storeys of steel with windows all along, a funnel, a mast with yards, a radar that turns.
    const tower = new Pile(making, 0.18);
    const bx = way * 0.56;
    const at = (u: number) => bx + way * u;
    const slab = (u: number, y: number, w: number, h: number) => box(at(u), y, w, h);
    tower.put(1, dark, [slab(0.27, 0.36, 0.16, 0.36), slab(0.27, 0.33, 0.19, 0.05)]).put(1.4, pale, [slab(0.27, 0.6, 0.162, 0.03)], { thick: 0.003 }).put(1.4, '#3a4048', [slab(0.27, 0.7, 0.175, 0.03)], { thick: 0.004 });
    tower.put(1, dark, [rope([[at(0.02), 0.6], [at(0.02), 1.06]], 0.018, 0.009), rope([[at(-0.05), 0.6], [at(0.015), 0.86]], 0.008), rope([[at(0.09), 0.6], [at(0.025), 0.86]], 0.008), box(at(0.02), 0.86, 0.22, 0.008), box(at(0.02), 0.95, 0.15, 0.007), box(at(0.02), 0.8, 0.07, 0.012)]);
    tower.put(1.8, pale, [{ ring: line(12, (t) => [at(0.02) + 0.052 * Math.cos(Math.PI * (1 + t)), 1.075 - 0.03 * Math.sin(Math.PI * t)] as [number, number]).concat([[at(0.02) + 0.052, 1.085], [at(0.02) - 0.052, 1.085]]) }], { part: 'radar', move: { how: 'turn', far: 1, takes: 6, about: [at(0.02), 1.07] } });
    // Flags of the signaller, on their line.
    const [fa, fb]: Spot[] = [[at(-0.09), 0.86], [at(-0.2), 0.6]];
    tower.put(0.6, '#4a4a50', [beam(fa, fb, 0.003), beam([at(0.13), 0.86], [at(0.27), 0.72], 0.003)], { thick: 0.0015 });
    const flown = (n: number, colour: string, level: number, part: (x: number, y: number) => Ring[]) => { const t = 0.12 + n * 0.22; tower.put(level, colour, part(mix(fa[0], fb[0], t), mix(fa[1], fb[1], t)), { part: 'signals', move: { how: 'rock', far: 0.03, takes: 3, about: [...fa] } }); };
    for (const [n, c] of ['#c23f33', '#f3e8d0', '#2f5f95', '#e6b93c'].entries()) flown(n, c, 2, (x, y) => [rect(Math.min(x, x - way * 0.055), y - 0.042, Math.max(x, x - way * 0.055), y)]);
    flown(1, '#2f5f95', 2.4, (x, y) => [box(x - way * 0.0275, y - 0.029, 0.026, 0.016)]);
    flown(2, '#f3e8d0', 2.4, (x, y) => [rect(Math.min(x, x - way * 0.055), y - 0.027, Math.max(x, x - way * 0.055), y - 0.015)]);
    const windows = (y: number, from: number, to: number, n: number, w: number, h: number) => count(n, (k) => box(at(mix(from, to, (k + 0.5) / n)), y, w, h));
    const [w1, w2] = [windows(0.5, -0.15, 0.19, 7, 0.036, 0.042), windows(0.345, -0.13, 0.28, 5, 0.03, 0.03).map((r) => circle((r[0][0] + r[1][0]) / 2, r[0][1] + 0.015, 0.014, 12))];
    tower.put(1.8, GLASS, [slab(0.02, 0.49, 0.33, 0.06), slab(0.075, 0.33, 0.4, 0.06)]).lit([...w1, ...w2], 2, '#ffd58a');
    tower.put(3, grey, [{ ring: slab(0.02, 0.46, 0.36, 0.14), holes: w1 }]).put(3, shift(grey, -0.04), [{ ring: slab(0.09, 0.26, 0.5, 0.2), holes: w2 }]).put(4, pale, [slab(0.02, 0.595, 0.39, 0.013), slab(0.02, 0.452, 0.42, 0.014), ...w1.map((r) => box((r[0][0] + r[1][0]) / 2, 0.545, 0.044, 0.006))]).put(4, shift(grey, 0.04), [slab(0.13, 0, 0.42, 0.27)]).put(4.5, dark, count(26, (n) => circle(at(-0.07 + (n % 13) * 0.034), n < 13 ? 0.25 : 0.014, 0.0035, 6)), { thick: 0.0015 }).put(4.5, dark, [slab(0.05, 0.0, 0.004, 0.26), slab(0.22, 0, 0.004, 0.26)], { thick: 0.0015 });
    // A door of steel with rounded corners and its wheel, and rungs beside it.
    const door = soft([[at(0.13) - 0.052, 0.03], [at(0.13) + 0.052, 0.03], [at(0.13) + 0.052, 0.225], [at(0.13) - 0.052, 0.225]].flatMap(([x, y], n, all) => { const [u, v] = all[(n + 1) % 4]; return [[mix(x, u, 0.12), mix(y, v, 0.12)], [mix(x, u, 0.88), mix(y, v, 0.88)]] as Spot[]; }), 2);
    tower.put(5, dark, [door.map(([x, y]) => [at(0.13) + (x - at(0.13)) * 1.16, 0.127 + (y - 0.127) * 1.09] as const)]).put(5.5, shift(grey, 0.02), [door]).put(6, '#d9d2c0', [{ ring: circle(at(0.13), 0.13, 0.021, 16), holes: [circle(at(0.13), 0.13, 0.014, 14)] }, box(at(0.13), 0.1285, 0.036, 0.004), box(at(0.13), 0.112, 0.004, 0.036)], { thick: 0.004 }).put(5, pale, [...both.map((k) => box(at(0.01) + k * 0.022, 0.02, 0.005, 0.42)), ...count(12, (n) => box(at(0.01), 0.04 + n * 0.034, 0.044, 0.005))], { thick: 0.004 });
    tower.put(4.6, '#f1ead8', [star(at(0.29), 0.17, 0.034, 5, 0.45)], { thick: 0.003 });
    railingOf(tower, bx, way);
    if (tower.night) tower.lit([circle(at(0.13), 0.258, 0.011, 10)], 6, '#ffcf80', { part: 'doorlamp', shine: { at: [at(0.13), 0.25], wide: 0.6, much: 0.5, colour: '#ffb45e' } });
    // The turret: armour that slopes, two long barrels with their collars.
    const gun = new Pile(making, 0.08);
    const gx = -way * 0.44;
    const g = (all: readonly Spot[]): Ring => all.map(([u, v]) => [gx - way * u, v]);
    const barrel = (y: number, u: number): Ring[] => { const q = (t: number, k: number): Spot => [mix(0.12, 0.49, t) + u, y + t * 0.17 + k]; return [g([q(0, -0.017), q(0.3, -0.016), q(0.3, -0.012), q(0.94, -0.0085), q(0.94, -0.012), q(1, -0.012), q(1, 0.012), q(0.94, 0.012), q(0.94, 0.0085), q(0.3, 0.012), q(0.3, 0.016), q(0, 0.017)])]; };
    gun.put(2, shift(grey, -0.07), barrel(0.215, -0.01), { part: 'guns' }).put(3, shift(grey, 0.02), barrel(0.165, -0.02), { part: 'guns' }).put(3.4, dark, [...barrel(0.165, -0.02).map(() => g([[0.462, 0.313], [0.476, 0.32], [0.467, 0.342], [0.453, 0.335]])), g([[0.44, 0.355], [0.456, 0.362], [0.445, 0.386], [0.43, 0.378]])], { part: 'guns', thick: 0.003 });
    gun.put(2.4, dark, [box(gx, 0, 0.36, 0.05)]).put(4, grey, [g([[-0.2, 0.05], [0.17, 0.05], [0.2, 0.13], [0.13, 0.27], [-0.13, 0.285], [-0.21, 0.2]])]).put(4.4, shift(grey, 0.05), [g([[-0.06, 0.05], [0.17, 0.05], [0.2, 0.13], [0.13, 0.27], [-0.03, 0.276]])]).put(5, pale, [g([[0.13, 0.265], [0.13, 0.276], [-0.13, 0.292], [-0.13, 0.28]]), box(gx, 0.038, 0.4, 0.014)]).put(5, dark, [g([[0.1, 0.13], [0.155, 0.13], [0.135, 0.235], [0.09, 0.235]]), box(gx + way * 0.13, 0.2, 0.05, 0.014), ...count(11, (n) => circle(gx - 0.17 + n * 0.034, 0.062, 0.0035, 6))], { thick: 0.003 }).put(5.4, '#f1ead8', [box(gx + way * 0.09, 0.1, 0.012, 0.05), box(gx + way * 0.066, 0.1, 0.012, 0.05)], { thick: 0.0015 });
    // The rail of wire along the side, with a lifebuoy, and a raft in its cradle.
    const rail = new Pile(making, 0.1);
    rail.put(3, dark, [box(0, 0, HALF * 2, 0.03), ...count(15, (n) => box(-0.91 + n * 0.13, 0, 0.009, 0.16))]).put(3.4, pale, [0.15, 0.1, 0.06].flatMap((y) => count(14, (n) => rope(sag([-0.91 + n * 0.13, y], [-0.78 + n * 0.13, y], 0.005, 5), 0.0045))), { thick: 0.0015 });
    const lx = way * 0.13;
    const ringed = (r: number, q: number): Outline => ({ ring: circle(lx, 0.1, r, 26), holes: [circle(lx, 0.1, q, 22)] });
    rail.put(4, '#f3ead6', [ringed(0.05, 0.026)], { part: 'buoy' }).put(4.5, '#c9412f', count(4, (n) => { const a = n * 1.571 + 0.55; const p = (r: number, b: number): Spot => [lx + r * Math.cos(a + b), 0.1 + r * Math.sin(a + b)]; return [p(0.026, 0), p(0.051, 0), p(0.053, 0.22), p(0.051, 0.46), p(0.026, 0.46)]; }), { part: 'buoy', thick: 0.003 });
    // In front: shells in their rack, a crate, a coil of rope, a helmet.
    const edge = new Pile(making, 0);
    const sx = way * 0.8;
    edge.put(2, '#c9973f', count(5, (n) => lathe(sx - 0.076 + n * 0.038, 0.012, [[0.0155, 0], [0.0155, 0.1], [0.013, 0.108]]))).put(2.4, '#7f4a3a', count(5, (n) => lathe(sx - 0.076 + n * 0.038, 0.12, [[0.0125, 0], [0.0125, 0.012], [0.009, 0.035], [0, 0.056]]))).put(2.6, '#ecca7c', count(5, (n) => box(sx - 0.081 + n * 0.038, 0.02, 0.004, 0.084)), { thick: 0.0015 }).put(3, '#5f6f64', [box(sx, 0, 0.215, 0.036), ...both.map((k) => box(sx + k * 0.1, 0, 0.014, 0.085))]).put(3.5, shift('#5f6f64', 0.08), [box(sx, 0.03, 0.22, 0.008)], { thick: 0.003 });
    const rx = -way * 0.8;
    edge.put(3, '#d3b784', count(4, (n) => ({ ring: circle(rx, 0.02 + n * 0.015, 0.082 - n * 0.004, 26, 0.26), holes: [circle(rx, 0.027 + n * 0.015, 0.06 - n * 0.004, 22, 0.2)] }))).put(3.4, '#a3865a', count(24, (n) => { const [u, k] = [((n % 8) - 3.5) / 4.3, Math.floor(n / 8)]; const [x, y] = [rx + u * 0.08, 0.012 + k * 0.015 - 0.017 * Math.sqrt(1 - u * u)]; return beam([x - 0.004, y], [x + 0.004, y + 0.012], 0.003); }), { thick: 0.0015 });
    edge.put(5, '#6d7a70', [[[rx + way * 0.13 - 0.054, 0.004], [rx + way * 0.13 + 0.054, 0.004], ...line(12, (t) => [rx + way * 0.13 + 0.046 * Math.cos(t * Math.PI), 0.012 + 0.054 * Math.sin(t * Math.PI)] as [number, number])]]).put(5.5, shift('#6d7a70', 0.1), [box(rx + way * 0.13, 0.008, 0.112, 0.006), rope(line(7, (t) => [rx + way * 0.13 - 0.03 + 0.03 * t, 0.034 + 0.018 * Math.sin((t * Math.PI) / 2)] as [number, number]), 0.005, 0.003)], { thick: 0.0015 });
    const deck = mood.tone(plank);
    return {
      layers: [sky, { ...stand(-0.5, [...off.layer(0).cards, ...swell(making, { high: 0.05, long: 0.22, foot: 0.19, far: 0.6, lift: 0.03 })]) }, stand(-0.42, swell(making, { high: 0.07, long: 0.3, foot: 0.12, far: 0.42, way: -1, n: 1 })), stand(-0.3, swell(making, { high: 0.08, long: 0.38, foot: 0.05, far: 0.2, n: 2 })), rail.layer(-0.22, 81, -1), tower.layer(-0.14, 81, -1), gun.layer(-0.04, 81, -1), edge.layer(0.52)],
      ground: { colour: deck.top, far: mood.tone(plank, 0.25).top, drawn: 'boards', flat: [{ colour: thin(mood.tone(shift(plank, 0.1)).top, 0.5), shapes: count(7, (n) => ({ ring: box((n - 3) * 0.24 + 0.05, -0.2 + 0.16 * (n % 4), 0.108, 0.5) })) }, { colour: thin(mood.tone(dark).top, 0.55), shapes: [{ ring: circle(gx, -0.03, 0.25, 34, 0.56), holes: [circle(gx, -0.03, 0.232, 34, 0.56)] }, ...both.map((k) => ({ ring: rect(k * 0.1 - 0.008, 0.2, k * 0.1 + 0.008, 0.72) }))] }, { colour: thin(mood.tone('#e6b93c').top, 0.7), shapes: [{ ring: circle(gx, -0.03, 0.262, 34, 0.56), holes: [circle(gx, -0.03, 0.253, 34, 0.56)] }] }] },
      rows: rows({ back: { z: -0.36, on: () => 0.1, far: 0.35, tall: 0.24 }, middle: { z: 0.02, taken: [beside(gx - 0.2, gx + 0.2), beside(at(-0.1), at(0.3))] }, front: { z: 0.3 }, air: { z: -0.45, on: () => 0.76 } }),
      fire: glow(mood, at(0.13), 0.3, 0.1, 0.42),
    };
  },
};
function railingOf(p: Pile, bx: number, way: number) {
  const at = (u: number) => bx + way * u;
  p.put(5, '#dfe3e2', [0.655, 0.63].map((y) => box(at(0.02), y, 0.38, 0.0045)).concat(count(7, (n) => box(at(-0.165 + n * 0.0617), 0.605, 0.0045, 0.052)), [0.32, 0.297].map((y) => box(at(-0.13), y, 0.1, 0.0045)), count(3, (n) => box(at(-0.175 + n * 0.045), 0.27, 0.0045, 0.052))), { thick: 0.003 });
}

/* ---- The Karoo of long ago ---- */

const oldKaroo: Place = {
  when: 'the Karoo long ago, before there was wire or iron: koppies with flat tops, aloes in flower, a kraal of piled stones, a low house of clay under reeds, an ox-wagon, sheep, bare earth and wide sky; the eighteenth and nineteenth century, trekboers, the Khoi (Fiela se Kind, The Story of an African Farm); with a windpump and fences take "karoo"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const soil = pick(d, ['#cf8f5c', '#d3a06a', '#c98658']);
    const [k1, k2, k3] = [koppie(d, way * 0.4, 0.5, 0.5), koppie(d, -way * 0.42, 0.4, 0.34, 0.24), koppie(d, -way * 0.78, 0.33, 0.2, 0.4)];
    const [home, kraal] = [way * 0.3, -way * 0.5];
    // The house: walls of clay that lean a little, reeds on the roof, a chimney of stones, a skin on the wall.
    const hut = new Pile(making, 0.18);
    const y0 = 0.055;
    hut.put(2, '#e2c39a', [[[home - 0.15, y0], [home + 0.15, y0], [home + 0.14, y0 + 0.105], [home - 0.14, y0 + 0.105]]]).put(2, '#9a7a62', [[[home + way * 0.15, y0], [home + way * 0.215, y0], [home + way * 0.19, y0 + 0.2], [home + way * 0.155, y0 + 0.2]]]).put(2.4, '#b8957a', count(9, (n) => circle(home + way * (0.168 + (n % 2) * 0.018), y0 + 0.02 + n * 0.02, 0.009, 6)), { thick: 0.003 });
    hut.put(2.4, '#5a3f34', [box(home - way * 0.03, y0, 0.042, 0.082)]).put(2.8, '#8a5e42', [box(home - way * 0.043, y0, 0.017, 0.078)], { thick: 0.003 }).put(2.4, '#54483e', both.map((k) => box(home + k * 0.088, y0 + 0.042, 0.026, 0.028))).lit(both.map((k) => box(home + k * 0.088, y0 + 0.042, 0.026, 0.028)), 2.8, '#ffc56a', { part: 'pane', shine: { at: [home, y0 + 0.06], wide: 0.5, much: 0.4, colour: '#ffb45a' } });
    const reeds = hut.open('#b3935a');
    hut.put(3, reeds, [[[home - 0.175, y0 + 0.09], ...count(17, (n): Spot => [home - 0.165 + n * 0.0206, y0 + (n % 2 ? 0.082 : 0.094)]), [home + 0.175, y0 + 0.09], [home + 0.12, y0 + 0.2], [home - 0.12, y0 + 0.2]]]).put(3.4, shift(reeds, -0.09), count(17, (n) => { const u = (n - 8) / 8; return beam([home + u * 0.158, y0 + 0.1], [home + u * 0.112, y0 + 0.194], 0.003); }), { thick: 0.0015 }).put(3.6, shift(reeds, 0.09), [box(home, y0 + 0.19, 0.25, 0.016)]);
    hut.chimneys.push([home + way * 0.172, y0 + 0.21]);
    hut.smoke(1, 0.8, '#efe6d8');
    // The wagon with its tilt, beside the house; the oxen are out grazing.
    const wx = -way * 0.07;
    const s = 0.15;
    const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [wx + way * u * s, y0 - 0.012 + v * s]);
    const wheel = (u: number, r: number): Outline[] => [{ ring: circle(...(at([[u, r]])[0] as [number, number]), r * s, 20), holes: [circle(...(at([[u, r]])[0] as [number, number]), r * s * 0.8, 18)] }, ...count(4, (n) => { const a = (n * Math.PI) / 4; const [x, y] = at([[u, r]])[0]; return { ring: beam([x - Math.cos(a) * r * s * 0.9, y - Math.sin(a) * r * s * 0.9], [x + Math.cos(a) * r * s * 0.9, y + Math.sin(a) * r * s * 0.9], 0.0045) }; })];
    hut.put(4, '#8a5a3a', [at([[-0.7, 0.4], [0.62, 0.4], [0.7, 0.62], [-0.78, 0.62]]), rope([at([[0.6, 0.36]])[0], at([[1.3, 0.12]])[0]], 0.007)], { part: 'wagon' }).put(4.4, '#f1e4c6', [at([[-0.76, 0.6], ...line(12, (t): [number, number] => [-0.8 + 1.56 * t, 1.12 + 0.12 * Math.sin(t * Math.PI)]), [0.68, 0.6]])], { part: 'wagon' }).put(4.8, '#cdb88f', [-0.42, -0.04, 0.34].map((u) => rope([at([[u, 0.6]])[0], at([[u - 0.02, 1.22]])[0]], 0.004)), { part: 'wagon', thick: 0.0015 }).put(5, '#6b4632', [...wheel(-0.46, 0.33), ...wheel(0.42, 0.26)], { part: 'wagon' });
    // The kraal: a wall of flat stones, piled up without any clay, with a gap for the sheep.
    const wall = new Pile(making, 0.1);
    const stone = '#a98f78';
    const high = (x: number) => 0.135 + 0.012 * Math.sin(x * 23) + 0.008 * Math.sin(x * 51);
    const [ka, kb] = [Math.min(kraal - way * 0.4, kraal + way * 0.3), Math.max(kraal - way * 0.4, kraal + way * 0.3)].map((x) => Math.max(-HALF, Math.min(HALF, x)));
    const gap = kraal + way * 0.08;
    const parts = [[ka, gap - 0.055], [gap + 0.055, kb]] as const;
    wall.put(1.5, shift(stone, -0.13), parts.map(([a, b]) => [[a, 0], [b, 0], ...line(14, (t) => [mix(b, a, t), high(mix(b, a, t)) - 0.006] as [number, number])]));
    const rocks = parts.flatMap(([a, b]) => count(6, (r) => r).flatMap((r) => { const all: { ring: Ring; k: number }[] = []; let x = a - (r % 2) * 0.012; while (x < b - 0.008) { const w = between(d, 0.028, 0.058); const [l, q] = [Math.max(a, x), Math.min(b, x + w - 0.004)]; const y = r * 0.0235; if (y < high((l + q) / 2) - 0.012 && q - l > 0.012) all.push({ ring: [[l + 0.003, y + 0.002], [q - 0.002, y + 0.001], [q, y + 0.012], [q - 0.005, y + 0.0215], [l + 0.006, y + 0.022], [l, y + 0.01]], k: Math.floor(d() * 3) }); x += w; } return all; }));
    for (const k of [0, 1, 2]) wall.put(2 + k * 0.1, [stone, shift(stone, 0.07), blend(stone, '#c98a5c', 0.4)][k], rocks.filter((r) => r.k === k).map((r) => r.ring), { thick: 0.004 });
    wall.put(3, shift(stone, 0.1), parts.flatMap(([a, b]) => count(Math.round((b - a) / 0.062), (n) => { const x = a + 0.03 + n * 0.062; return x < b - 0.02 ? bush(d, x, high(x) - 0.004, 0.028, 5, 0.42) : circle(b - 0.02, 0.12, 0.012, 7); })));
    // Fat-tailed sheep, in the gap and before the wall.
    const sheep = (x: number, y: number, h: number, k: number) => { const q = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + k * u * h, y + v * h]); wall.put(4, '#4a3a34', [[-0.3, 0], [-0.18, 0], [0.18, 0], [0.3, 0]].map(([u]) => q([[u - 0.035, 0], [u + 0.035, 0], [u + 0.04, 0.4], [u - 0.04, 0.4]])), { part: 'flock' }).put(4.4, '#f0e4cc', [q(soft([[-0.46, 0.5], [-0.38, 0.78], [-0.14, 0.86], [0.14, 0.84], [0.38, 0.78], [0.44, 0.5], [0.3, 0.32], [-0.3, 0.32]], 3) as Spot[]), q([[-0.42, 0.7], [-0.6, 0.62], [-0.58, 0.28], [-0.48, 0.22], [-0.4, 0.44]])], { part: 'flock' }).put(4.8, '#6f4a3a', [q([[0.34, 0.86], [0.42, 0.98], [0.52, 1.0], [0.74, 0.76], [0.7, 0.68], [0.44, 0.66]]), q([[0.42, 0.94], [0.3, 0.86], [0.3, 0.78], [0.42, 0.86]])], { part: 'flock' }); };
    sheep(gap, 0, 0.115, -way);
    sheep(gap + way * 0.17, 0, 0.1, way);
    sheep(gap - way * 0.2, 0, 0.108, -way);
    const flat = [patches(d, mood.tone(blend(soil, '#f5dcae', 0.4)).top, 8, 0.2), patches(d, mood.tone(blend(soil, '#8a4f38', 0.25)).top, 5, 0.1), trail(d, way, mood.tone(blend(soil, '#f7e2bc', 0.55), 0.03).top, 0.28), strewn(d, mood.bare(blend(soil, '#7a4a3a', 0.45)).top, 30, 0.012), strewn(d, mood.tone('#87925f').top, 14, 0.018)];
    return {
      layers: [
        heaven(making, { clouds: 2, more: [card(koppie(d, -way * 0.1, 0.44, 0.42, 0.42).slice(0, 1), mood.tone('#8f86a0', 0.84, { high: 0.5 }), 0.036), card(koppie(d, -way * 0.62, 0.36, 0.3, 0.3).slice(0, 1), mood.tone('#93809a', 0.76, { high: 0.4 }), 0.042), card(land(HALF * 0.98, (x) => 0.19 + 0.02 * Math.sin(x * 5 + way)), earth(mood, '#b8987c', 0.6), 0.056), ...(mood.dark < 0.4 ? gulls(d, mood, way, '#4a3a38') : [])] }),
        upright(-0.47, [card([k1[0], k2[0]], mood.tone('#a8745c', 0.4, { high: 0.45 }), 0), card([k1[1], k2[1]], mood.tone('#7d5058', 0.36, { high: 0.45 }), 0.006), card(k3[0], mood.tone('#a8745c', 0.3, { high: 0.3 }), 0.014), card(k3[1], mood.tone('#7d5058', 0.28, { high: 0.3 }), 0.02), card(land(HALF, (x) => 0.105 + 0.012 * Math.sin(x * 4 - way)), earth(mood, blend(soil, '#f0d3a4', 0.25), 0.42, { high: 0.14 }), 0.03), ...scrub(making, count(20, (n): [number, number, number] => [-0.88 + n * 0.092 + between(d, -0.02, 0.02), 0.09, between(d, 0.012, 0.022)]), '#7f8a62', 0.4, 0.036)]),
        { ...hut.layer(-0.33, 81, -1), cards: [...hut.layer(-0.33, 81, -1).cards, card(land(HALF, () => 0.05), earth(mood, soil, 0.26, { high: 0.1 }), 0.05), ...scrub(making, count(12, (n): [number, number, number] => [-0.86 + n * 0.155 + between(d, -0.03, 0.03), 0.035, between(d, 0.02, 0.035)]), '#7a8a5c', 0.24, 0.056)] },
        { ...wall.layer(-0.1, 81, -1), cards: [...wall.layer(-0.1, 81, -1).cards, ...scrub(making, [[way * 0.62, 0, 0.075], [way * 0.76, 0, 0.05], [way * 0.48, 0, 0.045], [-way * 0.1, 0, 0.035]], '#7d8a5c', 0.08, 0.052)] },
        sheet(0.5, [
          card(banks(d, 0.08, 0.4, 0), earth(mood, blend(soil, '#8a5238', 0.3), 0, { high: 0.1 }), 0.006), ...aloe(making, way * 0.74, 0.34, 0.014, 1), ...aloe(making, way * 0.88, 0.22, 0.02, 2), ...aloe(making, -way * 0.86, 0.26, 0.017, 3),
          ...stones(making, [[-way * 0.66, 0.2, 0.11], [-way * 0.54, 0.09, 0.05], [way * 0.6, 0.12, 0.06]], '#b08468', 0, 0.034, blend(soil, '#fff0cc', 0.4)), ...scrub(making, [[-way * 0.75, 0.01, 0.05], [way * 0.5, 0.01, 0.03]], '#6d7a4c', 0, 0.046),
          card(beds(d, 0.5, 0.86, 3, 0.02).flatMap(([x, y]) => blades(d, x, y, 0.13, 0.06, 7)), mood.tone('#d9bd72', 0, { high: 0.12 }), 0.058, { move: sway(0, 1, 0.008), thick: 0.004 }), card(banks(d, 0.035, 0.44, 0), earth(mood, soil, 0, { high: 0.08 }), 0.064),
        ]),
      ],
      ground: { colour: mood.tone(soil).top, far: mood.tone(soil, 0.4).top, drawn: 'sand', flat },
      rows: natureRows({ back: { z: -0.26, on: () => 0.01, far: 0.22, taken: [[Math.min(wx, home) - 0.2, Math.max(wx, home) + 0.2]] }, middle: { z: 0.04 }, air: { on: () => 0.84 } }),
      fire: glow(mood, home, 0.3, -0.15, 0.36),
    };
  },
};

/* ---- Table Mountain over the water ---- */

/** The mountain as one sees it from across the bay: flat on top, a peak on either hand, cliffs, slopes, and its cloth of cloud. */
function tableMountain(p: Pile, way: number, foot: number, high: number) {
  const { d } = p;
  const at = (x: number, y: number): Spot => [x * way, foot + (y - 0.3) * high];
  const flat = 0.83;
  const rim = (t: number) => flat + 0.006 * Math.sin(t * 31) + 0.004 * Math.sin(t * 73);
  p.put(2, '#7f8ea2', [([[-0.93, 0.2], [-0.93, 0.34], [-0.84, 0.44], [-0.74, 0.6], [-0.69, 0.655], [-0.64, 0.6], [-0.585, 0.56], [-0.53, 0.6], [-0.5, 0.7], [-0.475, 0.79], [-0.45, 0.82], ...line(26, (t): [number, number] => [mix(-0.44, 0.42, t), rim(t)]), [0.44, 0.8], [0.462, 0.71], [0.49, 0.64], [0.53, 0.53], [0.6, 0.46], [0.665, 0.5], [0.71, 0.585], [0.735, 0.612], [0.765, 0.59], [0.81, 0.48], [0.88, 0.38], [0.93, 0.33], [0.93, 0.2]] as Spot[]).map(([x, y]) => at(x, y))]);
  const over = (t: number) => mix(-0.47, 0.455, t);
  const under = (t: number) => 0.585 + 0.022 * Math.sin(t * 17 + 1) + 0.014 * Math.sin(t * 41);
  p.put(2.6, '#929a9a', count(8, (n): Ring => { const [t, w] = [0.06 + n * 0.126, between(d, 0.05, 0.08)]; return ([[over(t - 0.02), 0.62], [over(t + 0.025), 0.62], [over(t + 0.03) + w * 0.5, 0.48], [over(t) + w, 0.3], [over(t) - w * 0.9, 0.3], [over(t - 0.03) - w * 0.2, 0.47]] as Spot[]).map(([x, y]) => at(x, y)); }), { part: 'cliffs' });
  p.put(3, '#b3a89e', [([...line(26, (t): [number, number] => [over(t), rim(t) - 0.012]), ...line(48, (t): [number, number] => [over(1 - t) * 1.02, under(1 - t)])] as Spot[]).map(([x, y]) => at(x, y)), ...([[[-0.69, 0.648], [-0.64, 0.59], [-0.6, 0.5], [-0.68, 0.44], [-0.72, 0.52]], [[0.735, 0.604], [0.76, 0.585], [0.79, 0.49], [0.73, 0.45], [0.7, 0.53]]] as Spot[][]).map((r) => r.map(([x, y]) => at(x, y)))], { part: 'cliffs' });
  const [faces, gullies]: [Ring[], Ring[]] = [[], []];
  for (let from = 0.012; from < 0.95;) {
    const w = between(d, 0.028, 0.075);
    const [a, b, low] = [over(from), over(Math.min(0.985, from + w)), under(from) + between(d, 0.012, 0.05)];
    faces.push(([[a, flat - 0.022], [b, flat - 0.022], [mix(a, b, 0.86), 0.76], [mix(a, b, 0.98), 0.7], [mix(a, b, 0.7), low + 0.02], [mix(a, b, 0.3), low], [mix(a, b, 0.12), 0.68], [mix(a, b, 0.2), 0.75]] as Spot[]).map(([x, y]) => at(x, y)));
    if (w > 0.045) gullies.push(([[b - 0.002, flat - 0.02], [b + 0.012, flat - 0.02], [b + 0.009, 0.7], [b + 0.002, under(from + w) - 0.01], [b - 0.003, 0.68]] as Spot[]).map(([x, y]) => at(x, y)));
    from += w + 0.014;
  }
  p.put(3.5, '#d3c2ac', faces, { part: 'cliffs' }).put(3.7, '#7b7a86', gullies, { part: 'cliffs', thick: 0.003 }).put(4, '#a89a8c', [0.755, 0.69].map((y, k) => rope(line(40, (t) => [...at(over(0.01 + t * 0.98), y + 0.006 * Math.sin(t * 23 + k))] as [number, number]), 0.004)), { thick: 0.0015, part: 'cliffs' });
  const slope = (x: number) => foot + (0.1 + 0.07 * Math.cos(x * way * 5 + 0.6) - 0.05 * x * x) * high;
  p.put(5, p.open('#7c9468'), [land(HALF, (x) => slope(x) + 0.03 * high * Math.abs(Math.sin(x * 14)))]).put(5.6, p.open('#648a62'), [land(HALF, (x) => slope(x) - 0.075 * high + 0.02 * high * Math.sin(x * 9))]);
  return { top: foot + (flat - 0.3) * high, slope };
}
const tableBay: Place = {
  when: 'Table Bay: a beach in front, the sea, and across the water Table Mountain under its cloth of cloud, with a small fort and a few white houses at its foot, a sailing ship at anchor; the Cape from Van Riebeeck to the slaves, the Khoi, whoever comes or goes by sea (Pieternella van die Kaap); for the streets of the town take "cape town"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const sand = pick(d, ['#ecd3a0', '#e6c890', '#efdcb4']);
    const sea = '#2f86a0';
    const sky = heaven(making, { clouds: 1, sunAt: [way * 0.56, 0.99], more: [] });
    sky.cards.push(...horizon(making, 0.3, sunIn(sky), 0.05, sea));
    const mountain = new Pile(making, 0.34);
    const base = 0.24;
    const { top, slope } = tableMountain(mountain, way, base, 0.98);
    // A little town: white gables, a windmill, and the fort with its five points, seen from the sea.
    const white = count(15, (n) => { const x = way * (-0.34 + n * 0.057 + between(d, -0.01, 0.01)); return [x, base - 0.018 + (n % 3) * 0.02] as const; });
    mountain.put(6, '#46684e', count(14, (n) => { const x = -0.88 + n * 0.135; return bush(d, x, Math.min(slope(x) - 0.06, base + 0.055), between(d, 0.014, 0.026), 7); })).put(6.6, '#f7eedb', white.map(([x, y]) => box(x, y, 0.036, 0.026))).put(7, '#8a6a4c', white.map(([x, y]) => [[x - 0.021, y + 0.025], [x + 0.021, y + 0.025], [x + 0.014, y + 0.041], [x - 0.014, y + 0.041]] as Ring)).lit(white.map(([x, y]) => box(x, y + 0.007, 0.008, 0.01)), 7.2);
    const fx = -way * 0.5;
    mountain.put(6.6, '#c9b48e', [battlement(fx - 0.13, fx + 0.13, base + 0.024, 0.009, base - 0.03)]).put(7, shift('#c9b48e', 0.07), both.map((k): Ring => [[fx + k * 0.17, base - 0.03], [fx + k * 0.08, base - 0.03], [fx + k * 0.09, base + 0.036], [fx + k * 0.15, base + 0.036]])).put(7.4, '#6f6252', [arch(fx, base - 0.03, 0.02, 0.034, 7)], { thick: 0.0015 }).put(6.4, '#f3e6cc', [box(fx, base + 0.02, 0.03, 0.045)]).put(6.8, '#5a5f66', [[[fx - 0.02, base + 0.064], [fx + 0.02, base + 0.064], [fx, base + 0.09]]]).put(6.2, '#6b4a36', [box(fx + way * 0.09, base + 0.03, 0.003, 0.085)]);
    for (const [n, c] of ['#d9682f', '#f6efe0', '#2f5f95'].entries()) mountain.put(6.6, c, [rect(Math.min(fx + way * 0.09, fx + way * 0.14), base + 0.105 - n * 0.0095, Math.max(fx + way * 0.09, fx + way * 0.14), base + 0.1146 - n * 0.0095)], { part: 'colours', thick: 0.004, move: { how: 'rock', far: 0.05, takes: 3, about: [fx + way * 0.09, base + 0.1] } });
    const back = mountain.layer(-0.52, 81, -1);
    const cloth = (n: number, colour: string, far: number, shapes: Outline[]): Card => ({ shapes, tone: { ...mood.tone(colour, far), ...(mood.dark > 0.5 ? { glow: 0.12 } : {}) }, lift: 0.095 + n * 0.008, thick: 0.005, part: `cloth${n}`, move: { how: 'drift', far: 0.01 + n * 0.005, takes: 11 + n * 4, after: n * 3 } });
    const hem = (seed: number, deep: number): Ring => { const drop = (t: number) => Math.sin(Math.PI * t) ** 0.4 * deep * (0.28 + 0.5 * Math.max(0, Math.sin(t * 11 + seed)) ** 2 + 0.3 * Math.max(0, Math.sin(t * 23 + seed * 2)) + 0.12 * Math.abs(Math.sin(t * 52))); const down = (t: number) => 0.08 * Math.abs(2 * t - 1) ** 5; return [...line(60, (t) => [way * mix(-0.5, 0.48, t), top + 0.018 + 0.011 * Math.abs(Math.sin(t * 19 + seed)) - down(t)] as [number, number]), ...line(90, (t) => [way * mix(0.488, -0.508, t), top - 0.008 - drop(1 - t) - down(t) * 1.25] as [number, number])]; };
    back.cards.push(cloth(0, '#cfd9dd', 0.3, [heap(d, -way * 0.14, top + 0.01, 0.5, 0.085, 9), heap(d, way * 0.2, top + 0.01, 0.4, 0.06, 8)]), cloth(1, '#fcf7ee', 0.1, [{ ring: hem(d() * 6, 0.09) }]));
    // The ships at anchor, and a sloop that rows ashore.
    const fleet = [...farShip(making, way * 0.42, 0.17, 0.3, 0.02), ...farShip(making, -way * 0.12, 0.2, 0.15, 0.012)].map((c, n) => ({ ...c, part: n < 3 ? 'ship' : 'ship2' }));
    const boat = new Pile(making, 0.08);
    // A boat pulled up on the sand, with oars, and the kelp that the sea left.
    const bx = -way * 0.6;
    const s = 0.4;
    const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [bx + way * u * s, 0.01 + v * s + way * 0 + u * 0.03]);
    boat.put(2, '#5a3f30', [at([[-0.46, 0.17], [0.5, 0.2], [0.42, 0.26], [-0.4, 0.22]])], { part: 'boat' }).put(3, '#8a5c3c', [at([[-0.5, 0.2], [-0.42, 0.04], [-0.26, 0], [0.3, 0], [0.46, 0.08], [0.58, 0.29], [0.4, 0.19], [0, 0.155], [-0.34, 0.165]])], { part: 'boat' }).put(3.5, '#c98f5c', [at([[-0.5, 0.2], [-0.34, 0.165], [0, 0.155], [0.4, 0.19], [0.58, 0.29], [0.575, 0.265], [0.4, 0.165], [0, 0.13], [-0.34, 0.14], [-0.49, 0.175]]), ...[0.045, 0.09].map((v) => rope([at([[-0.43, v]])[0], at([[0, v - 0.012]])[0], at([[0.44, v + 0.02]])[0]], 0.004))], { part: 'boat', thick: 0.003 }).put(4, '#e3c491', [rope([at([[-0.62, 0.02]])[0], at([[0.1, 0.24]])[0]], 0.008), lathe(at([[-0.63, 0.0]])[0][0], 0.004, [[0.012, 0], [0.018, 0.02], [0.006, 0.06]])], { part: 'boat' });
    const edge = new Pile(making, 0);
    // In front, on the sand: a chest and a barrel that came ashore, shells, and sour figs.
    const cx = way * 0.8;
    edge.put(3, '#8a5c3a', [lathe(cx + way * 0.05, 0, [[0.042, 0], [0.054, 0.06], [0.042, 0.125]])]).put(3.5, '#4f4a48', [box(cx + way * 0.05, 0.024, 0.099, 0.008), box(cx + way * 0.05, 0.093, 0.099, 0.008)], { thick: 0.003 }).put(3.4, '#a87650', [-0.026, 0, 0.026].map((q) => box(cx + way * 0.05 + q, 0.002, 0.014, 0.12)), { thick: 0.0015 });
    edge.put(5, '#a8683f', [box(cx - way * 0.075, 0, 0.14, 0.062)]).put(5, '#8f5636', [[[cx - way * 0.075 - 0.072, 0.062], [cx - way * 0.075 + 0.072, 0.062], ...line(10, (t) => [cx - way * 0.075 + 0.07 * Math.cos(t * Math.PI), 0.066 + 0.036 * Math.sin(t * Math.PI) ** 0.6] as [number, number])]]).put(5.5, '#d3a13a', [box(cx - way * 0.075, 0.056, 0.146, 0.009), ...[-0.05, 0.05].map((q) => box(cx - way * 0.075 + q, 0, 0.011, 0.094)), box(cx - way * 0.075, 0.042, 0.02, 0.026)], { thick: 0.003 }).put(5.9, '#4a3430', [circle(cx - way * 0.075, 0.056, 0.004, 7)], { thick: 0.0015 });
    edge.put(2, edge.open('#6f9a5c', 0.6), count(26, (n) => { const x = -way * (0.6 + (n % 13) * 0.026); return leaf(x, 0.004, between(d, 0.05, 0.085), between(d, 0.7, 2.4)); }));
    if (mood.weather !== 'snow') edge.put(3, '#d8557f', [0.63, 0.72, 0.81, 0.89].map((x, n) => star(-way * x, 0.06 + (n % 2) * 0.016, 0.027, 14, 0.5))).put(3.4, '#f3d873', [0.63, 0.72, 0.81, 0.89].map((x, n) => circle(-way * x, 0.06 + (n % 2) * 0.016, 0.0085, 9)), { thick: 0.003 });
    edge.put(4, '#f6e4cc', [-way * 0.56, way * 0.58].map((x) => [[x - 0.004, 0], [x + 0.004, 0], ...line(9, (t) => [x + 0.026 * Math.cos(t * Math.PI) * 1.1, 0.012 + 0.026 * Math.sin(t * Math.PI) * (0.9 + 0.1 * (Math.round(t * 9) % 2))] as [number, number])] as Ring));
    return {
      layers: [sky, back, stand(-0.41, [...swell(making, { high: 0.045, long: 0.22, foot: 0.17, far: 0.5, own: sea }), ...fleet.map((c) => ({ ...c, lift: (c.lift ?? 0) + 0.004 }))]), stand(-0.32, swell(making, { high: 0.055, long: 0.3, foot: 0.105, far: 0.34, way: -1, n: 1, own: sea })), stand(-0.22, swell(making, { high: 0.06, long: 0.38, foot: 0.045, far: 0.18, n: 2, own: sea })), boat.layer(-0.02, 80, -1), edge.layer(0.52)],
      ground: { colour: earth(mood, sand).top, far: seaOf(mood, 0.3, sea), drawn: 'sand', flat: [...tide(d, mood, -0.2, earth(mood, sand).top), strewn(d, mood.bare('#b89a72').top, 20, 0.009)] },
      rows: natureRows({ back: { z: -0.3, on: () => 0.09, far: 0.3 }, middle: { z: 0.04, taken: [beside(bx - 0.2, bx + 0.2)] }, air: { on: () => 0.9 } }),
      fire: glow(mood, 0, 0.4, 0.1, 0.2),
    };
  },
};

/* ---- Rome ---- */

/** A column with its leaves, or what time left of it. */
function column(p: Pile, x: number, y: number, r: number, high: number, stone: string, broken = false, level = 3) {
  const top = high - (broken ? 0 : r * 2.4);
  const shaft: Ring = broken ? [[x - r, y + r * 0.9], [x + r, y + r * 0.9], [x + r * 0.9, y + top * 0.92], [x + r * 0.5, y + top], [x + r * 0.1, y + top * 0.9], [x - r * 0.4, y + top * 0.97], [x - r * 0.88, y + top * 0.84]] : lathe(x, y + r * 0.9, [[r, 0], [r * 0.98, top * 0.4], [r * 0.86, top - r]]);
  p.put(level, stone, [shaft]).put(level + 0.5, shift(stone, -0.11), [-0.62, -0.22, 0.22, 0.62].map((k) => beam([x + k * r, y + r * 1.2], [x + k * r * 0.88, y + top * (broken ? 0.82 : 0.96)], r * 0.16)), { thick: 0.0015 }).put(level + 0.6, shift(stone, 0.08), [box(x, y, r * 2.9, r * 0.42), box(x, y + r * 0.42, r * 2.4, r * 0.5)]);
  if (!broken) p.put(level + 0.6, shift(stone, 0.08), [lathe(x, y + top - r * 0.1, [[r * 0.95, 0], [r * 0.95, r * 0.2], [r * 0.85, r * 0.3], [r * 1.35, r * 1.9], [r * 1.5, r * 1.95], [r * 1.5, r * 2.4]])]).put(level + 1, shift(stone, -0.08), [-0.6, 0, 0.6].map((k) => leaf(x + k * r, y + top + r * 0.3, r * 1.5, Math.PI / 2 - k * 0.5)), { thick: 0.0015 });
}
/** A stone pine: a bare stem and an umbrella of green. */
function umbrellaPine(p: Pile, x: number, y: number, high: number, green: string, level = 2) {
  const { d } = p;
  const lean = between(d, -0.05, 0.05) * high;
  const [cx, cy, r] = [x + lean, y + high * 0.82, high * 0.36];
  const part = `pine${x.toFixed(2)}`;
  const cap = (k: number, up: number, flat: number): Ring => [...line(26, (t) => { const a = t * Math.PI; return [Math.max(-0.97, Math.min(0.97, cx + r * k * Math.cos(a))), cy + up * r + r * flat * Math.sin(a) * (0.9 + 0.1 * Math.abs(Math.sin(t * 17)))] as [number, number]; }), ...line(12, (t) => { const u = 2 * t - 1; return [Math.max(-0.97, Math.min(0.97, cx + r * k * u * 0.96)), cy + up * r - r * 0.13 * (1 - u * u) * (0.8 + 0.4 * Math.abs(Math.sin(t * 13)))] as [number, number]; })];
  p.put(level, '#8a5f48', [rope([[x, y], [x + lean * 0.5, y + high * 0.45], [cx, cy]], high * 0.05, high * 0.032), ...[-0.62, -0.25, 0.3, 0.64].map((k) => rope([[mix(x, cx, 0.8), y + high * 0.62], [cx + r * k * 0.8, cy + r * 0.02]], high * 0.02, high * 0.009))], { part }).put(level + 0.6, shift(green, -0.08), [cap(1, 0, 0.5)], { part }).put(level + 1.1, green, [cap(0.82, 0.12, 0.42)], { part }).put(level + 1.6, shift(green, 0.1), [cap(0.5, 0.3, 0.26), ...count(9, (n) => bush(d, cx + (n - 4) * r * 0.2, cy + r * 0.1, r * 0.075, 6, 0.5))], { part, thick: 0.004 });
}
const rome: Place = {
  when: 'a square in Rome: the great dome of a church, broad steps, a fountain, an obelisk, columns and arches of the ruins, the Colosseum far off, umbrella pines, ochre walls; travellers, painters, a honeymoon, popes and cardinals, from the Renaissance until now (Middlemarch, Henry James, Roman Holiday); for the city of Caesar take "ancient city"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const stone = pick(d, ['#e3cfa8', '#e6d3b4', '#dcc6a0']);
    const ruin = '#d8b98e';
    // Far off on its hill: the Colosseum, with its wall broken off on one side.
    const far = new Pile(making, 0.5);
    const [cx, cy, cw] = [-way * 0.28, 0.27, 0.42];
    const rise = (x: number) => 0.27 + 0.03 * Math.sin(x * 3 + way) + 0.02 * Math.sin(x * 7);
    far.put(1, '#93a070', [land(HALF, rise)]);
    const tiers = [[0, 0.075, 1], [0.075, 0.066, 0.985], [0.141, 0.06, 0.975]] as const;
    const reach = (n: number) => [1, 0.72, 0.46][n];
    for (const [n, [y, h, w]] of tiers.entries()) {
      const [a, b] = [-0.5 * w, (reach(n) - 0.5) * w];
      const bays = Math.round((b - a) * 15);
      const holes = count(bays, (k) => { const u = a + ((k + 0.5) * (b - a)) / bays; const x = cx + way * -u * cw; return arch(x, cy + y + 0.008, cw * 0.036 * Math.max(0.4, 1 - Math.abs(u) ** 2 * 1.9), h * 0.7, 7); });
      far.put(1.6, far.night ? '#5a4a40' : '#6f5a48', holes).put(2, shift(ruin, n * 0.02), [{ ring: [[cx - way * a * cw, cy + y], [cx - way * b * cw, cy + y], ...(n ? [[cx - way * (b + 0.02) * cw, cy + y + h * 0.4], [cx - way * (b - 0.03) * cw, cy + y + h * 0.55]] as Spot[] : []), [cx - way * b * cw, cy + y + h], [cx - way * a * cw, cy + y + h]], holes }]).put(2.6, shift(ruin, 0.09), [rect(Math.min(cx - way * a * cw, cx - way * (b - 0.02) * cw), cy + y + h - 0.008, Math.max(cx - way * a * cw, cx - way * (b - 0.02) * cw), cy + y + h)], { thick: 0.003 });
    }
    far.put(2, shift(ruin, 0.05), [[[cx + way * 0.485 * cw, cy + 0.2], [cx + way * 0.485 * cw, cy + 0.255], [cx + way * 0.14 * cw, cy + 0.255], [cx + way * 0.1 * cw, cy + 0.23], [cx + way * 0.06 * cw, cy + 0.2]]]).put(2.6, '#8a7058', count(5, (n) => box(cx + way * (0.44 - n * 0.075) * cw, cy + 0.215, 0.009, 0.016)), { thick: 0.0015 });
    for (const [x, h] of [[-way * 0.84, 0.34], [way * 0.045, 0.34], [-way * 0.56, 0.27]] as const) umbrellaPine(far, x, rise(x) - 0.02, h, '#5f8058', 3);
    far.put(2.4, '#5a7856', [0.62, 0.68, 0.86].map((x) => cypress(d, way * x, 0.26, between(d, 0.16, 0.22))));
    // Houses in ochre along the foot of the hill.
    const town = new Pile(making, 0.3);
    street(town, { ...PORT, walls: ['#dba765', '#cf8a5c', '#e6c48e', '#c97a58'], shutters: 0.5 }, way > 0 ? -HALF : -0.18, way > 0 ? 0.18 : HALF, { floors: [2, 2], floor: 0.11, wide: [0.13, 0.19], shop: false, chimney: false, fine: false });
    // The church: a front with columns and saints, and over it the dome.
    const main = new Pile(making, 0.26);
    const [mx, w] = [way * 0.46, 0.62];
    const lead = '#8fa8b0';
    const dy = 0.6;
    main.put(1, shift(stone, -0.04), [box(mx, 0.4, 0.36, 0.17), lathe(mx, 0.56, [[0.165, 0], [0.165, 0.09]])]).put(1.4, '#6f665c', count(7, (n) => box(mx + (n - 3) * 0.046, 0.585, 0.018, 0.042)), { thick: 0.003 }).lit(count(7, (n) => box(mx + (n - 3) * 0.046, 0.585, 0.018, 0.042)), 1.5).put(1.8, shift(stone, 0.07), [...count(8, (n) => box(mx + (n - 3.5) * 0.046, 0.572, 0.012, 0.066)), box(mx, 0.636, 0.35, 0.013), box(mx, 0.564, 0.35, 0.01)]);
    const shell = (k: number): Spot[] => line(12, (t) => { const a = (t * Math.PI) / 2; return [0.155 * k * Math.cos(a) ** 0.85, dy + 0.048 + 0.185 * Math.sin(a) ** 1.05]; });
    main.put(1.4, main.open(lead, 0.6), [[...shell(1).map(([a, b]): Spot => [mx + a, b]), ...shell(1).reverse().map(([a, b]): Spot => [mx - a, b])]]).put(1.8, shift(lead, 0.12), [-0.82, -0.5, -0.17, 0.17, 0.5, 0.82].map((k) => rope(shell(k).slice(0, -1).map(([a, b]) => [mx + a, b]), 0.0075, 0.004)), { thick: 0.003 }).put(1.8, '#5b5a66', [-0.33, 0, 0.33].flatMap((k) => [0.25, 0.5].map((t) => { const [a, b] = shell(k)[Math.round(t * 11)]; return circle(mx + a, b, 0.0075, 8); })), { thick: 0.0015 });
    main.put(2, shift(stone, 0.05), [lathe(mx, dy + 0.225, [[0.034, 0], [0.034, 0.01], [0.022, 0.014], [0.02, 0.05], [0.028, 0.055], [0.008, 0.078], [0.006, 0.09]])]).put(2.4, '#5b5a66', [-0.009, 0.009].map((q) => box(mx + q, dy + 0.242, 0.006, 0.028)), { thick: 0.0015 }).put(2.4, '#d9a63f', [circle(mx, dy + 0.32, 0.009, 10), box(mx, dy + 0.326, 0.0036, 0.034), box(mx, dy + 0.343, 0.018, 0.0036)], { thick: 0.003 });
    for (const k of both) { main.put(1.6, shift(stone, 0.02), [box(mx + k * 0.22, 0.44, 0.09, 0.1)]).put(2, '#6f665c', [arch(mx + k * 0.22, 0.46, 0.026, 0.06, 7)], { thick: 0.003 }).put(2, main.open(lead, 0.6), [[...line(10, (t) => [mx + k * 0.22 + 0.046 * Math.cos(t * Math.PI), 0.542 + 0.055 * Math.sin(t * Math.PI)] as [number, number])]]).put(2.2, '#d9a63f', [lathe(mx + k * 0.22, 0.596, [[0.007, 0], [0.007, 0.012], [0, 0.034]])], { thick: 0.003 }); }
    // The front: doors behind columns, a gable in the middle, statues along the top.
    const [fy, fh] = [0.06, 0.34];
    const doors = [-0.36, -0.18, 0, 0.18, 0.36].map((k, n) => box(mx + k * w, fy, n === 2 ? 0.07 : 0.048, n === 2 ? 0.17 : 0.13));
    const above = [-0.36, -0.18, 0.18, 0.36].map((k) => box(mx + k * w, fy + 0.19, 0.034, 0.05));
    main.put(3, '#54463e', doors).lit([...doors, ...above], 3.2, '#ffc873').put(3, GLASS, above).put(4, stone, [{ ring: box(mx, 0, w, fy + fh - 0.02), holes: [...doors, ...above] }]).put(4.4, shift(stone, -0.09), [...doors.map((r): Outline => { const c = (r[0][0] + r[1][0]) / 2; const [a, b] = [r[1][0] - r[0][0], r[2][1] - fy]; return { ring: box(c, fy, a + 0.014, b + 0.01), holes: [box(c, fy, a, b)] }; }), box(mx, fy + 0.172, w * 0.99, 0.006)], { thick: 0.003 });
    for (const k of [-0.46, -0.27, -0.09, 0.09, 0.27, 0.46]) column(main, mx + k * w, fy, 0.0155, 0.285, shift(stone, 0.05), false, 5);
    main.put(6.5, shift(stone, 0.07), [box(mx, fy + 0.285, w * 1.02, 0.032), box(mx, fy + 0.31, w * 1.05, 0.01), [[mx - 0.14, fy + 0.318], [mx + 0.14, fy + 0.318], [mx, fy + 0.385]]]).put(7, shift(stone, -0.07), [[[mx - 0.106, fy + 0.324], [mx + 0.106, fy + 0.324], [mx, fy + 0.373]], ...count(16, (n) => box(mx + (n - 7.5) * w * 0.062, fy + 0.296, 0.017, 0.008))], { thick: 0.003 }).put(7.4, '#d9a63f', [circle(mx, fy + 0.34, 0.013, 14)], { thick: 0.003 });
    main.put(5.5, shift(stone, 0.02), [box(mx, fy + 0.318, w * 0.98, 0.036)]).put(5.8, shift(stone, 0.1), [-0.46, -0.36, -0.26, 0.26, 0.36, 0.46].map((k, n) => { const x = mx + k * w; const q = n % 2 ? 1 : -1; const s = 0.062; const y = fy + 0.352; return [[-0.16, 0], [0.18, 0], [0.16, 0.5], [0.2, 0.62], [0.42, 0.86], [0.4, 0.92], [0.12, 0.76], [0.08, 0.8], [0.11, 0.9], [0.04, 1], [-0.05, 0.98], [-0.09, 0.88], [-0.05, 0.79], [-0.16, 0.72], [-0.2, 0.44]].map(([a, b]) => [x + q * a * s, y + b * s] as const); }), { thick: 0.004 });
    main.put(8, shift(stone, 0.04), count(4, (n) => box(mx, n * 0.015, w + 0.12 - n * 0.026, 0.0155))).put(8.5, shift(stone, -0.09), count(4, (n) => box(mx, n * 0.015 + 0.0125, w + 0.115 - n * 0.026, 0.003)), { thick: 0.0015 });
    // The ruins on the other side: three columns that still carry something, one that is broken, an arch.
    const old = new Pile(making, 0.13);
    const rx = -way * 0.68;
    for (const k of [-0.13, 0, 0.13]) column(old, rx + k, 0.03, 0.026, 0.55, ruin, false, 3);
    old.put(5, shift(ruin, 0.06), [[[rx - 0.19, 0.58], [rx + 0.17, 0.58], [rx + 0.19, 0.605], [rx + 0.175, 0.62], [rx + 0.195, 0.655], [rx + 0.12, 0.665], [rx + 0.08, 0.65], [rx - 0.05, 0.668], [rx - 0.17, 0.655], [rx - 0.2, 0.63]]]).put(5.5, shift(ruin, -0.08), [box(rx - 0.01, 0.607, 0.35, 0.006), ...count(11, (n) => box(rx - 0.16 + n * 0.031, 0.62, 0.014, 0.014))], { thick: 0.003 }).put(2, shift(ruin, -0.04), [box(rx, 0, 0.42, 0.034)]).put(6, '#6b8a4f', [bush(d, rx + 0.1, 0.665, 0.026, 7, 0.6), ...count(9, (n) => leaf(rx + 0.05 + n * 0.012, 0.665, 0.03, between(d, 0.8, 2.3))), ...count(9, (n) => circle(rx + 0.155 + between(d, -0.01, 0.012), 0.64 - n * 0.016, 0.011, 7))]);
    column(old, -way * 0.4, 0, 0.028, 0.27, ruin, true, 3);
    old.put(4, shift(ruin, -0.03), [[[-way * 0.345, 0], [-way * 0.23, 0], [-way * 0.225, 0.028], [-way * 0.24, 0.05], [-way * 0.335, 0.052], [-way * 0.352, 0.026]]]).put(4.5, shift(ruin, 0.08), [circle(-way * 0.236, 0.026, 0.025, 16), ...[0.016, 0.034].map((y) => box(-way * 0.3, y, 0.09, 0.003))], { thick: 0.003 });
    // The fountain before the steps, and the obelisk with its signs.
    const mid = new Pile(making, 0.08);
    const ob = way * 0.1;
    mid.put(1, '#c98f74', [lathe(ob, 0.14, [[0.026, 0], [0.017, 0.4], [0, 0.44]])]).put(1.5, '#8a5a48', count(9, (n) => [star(ob, 0.19 + n * 0.038, 0.0075, 4, 0.5), circle(ob, 0.175 + n * 0.038, 0.0055, 7), box(ob, 0.2 + n * 0.038, 0.013, 0.004)][n % 3]), { thick: 0.0015 }).put(1.6, '#d9a63f', [star(ob, 0.6, 0.017, 6, 0.4), box(ob, 0.575, 0.003, 0.02)], { thick: 0.003 }).put(2, shift(stone, 0.02), [box(ob, 0.05, 0.075, 0.09), box(ob, 0.13, 0.092, 0.012), box(ob, 0.03, 0.1, 0.028)]);
    fountain(mid, ob, 0.2, '#efe2c8');
    const edge = new Pile(making, 0);
    // In front: a piece of a capital, a laurel in a pot, pigeons, a painter's stool with his box.
    const kx = way * 0.8;
    edge.put(2, shift(ruin, -0.03), [[[kx - 0.115, 0], [kx + 0.105, 0], [kx + 0.115, 0.03], [kx + 0.09, 0.05], [kx - 0.1, 0.045]]]).put(3, shift(ruin, 0.06), [[[kx - 0.05, 0.04], [kx + 0.05, 0.045], [kx + 0.085, 0.14], [kx + 0.1, 0.145], [kx + 0.098, 0.17], [kx - 0.095, 0.16], [kx - 0.094, 0.136], [kx - 0.08, 0.133]]]).put(3.5, shift(ruin, -0.09), [-0.045, 0, 0.045].map((q) => leaf(kx + q, 0.048, 0.075, Math.PI / 2 - q * 7)), { thick: 0.003 }).put(3.9, shift(ruin, 0.12), [-0.066, 0.066].map((q) => ({ ring: circle(kx + q, 0.128, 0.02, 14), holes: [circle(kx + q, 0.128, 0.011, 11)] })), { thick: 0.003 }).put(4, '#6b8a4f', count(9, (n) => leaf(kx - 0.11 + n * 0.012, 0.0, between(d, 0.03, 0.055), between(d, 0.9, 2.2))));
    const px = -way * 0.82;
    edge.put(3, '#bf663c', [lathe(px, 0, [[0.04, 0], [0.058, 0.08]])]).put(4, '#d17e50', [box(px, 0.076, 0.128, 0.018), ...count(5, (n) => circle(px + (n - 2) * 0.02, 0.044, 0.006, 8))], { thick: 0.004 }).put(2, '#7a5a3e', [box(px, 0.08, 0.012, 0.09)]);
    shrub(edge, px, 0.21, 0.075, '#5b8a4a', 2.4);
    if (mood.weather !== 'snow') edge.put(4.2, '#f0a0a8', count(8, (n) => star(px + 0.05 * Math.cos(n * 2.4) * (0.4 + (n % 3) * 0.3), 0.215 + 0.045 * Math.sin(n * 2.4), 0.012, 5, 0.6)), { thick: 0.003 });
    pigeons(edge, [[-way * 0.62, 0, 1], [way * 0.56, 0, -1], [-way * 0.52, 0, -1]], 0.056, '#8b8f98', 4);
    const slab = laid(making, '#f0e2c4');
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, sunAt: [-way * 0.3, 0.98], more: [range(making, 0.32, 0.44, '#9a9aa8', 1)] }), over(far.layer(-0.52, 81, -1), town.layer(-0.5, 81, -1)), main.layer(-0.4, 81, -1), old.layer(-0.24, 81, -1), mid.layer(-0.1, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#d0b68e', '#bfa57e', 0.34, 'stones', false, [{ colour: slab, shapes: [...count(9, (n) => { const a = ((n + 0.5) / 9) * Math.PI; return { ring: rope([[ob + 0.2 * Math.cos(a), -0.06 + 0.12 * Math.sin(a)], [ob + 1.3 * Math.cos(a), -0.06 + 0.86 * Math.sin(a)]], 0.01, 0.03).map(([x, z]) => [Math.max(-1, Math.min(1, x)), Math.min(0.72, z)] as const) }; }), { ring: circle(ob, -0.06, 0.48, 44, 0.66).map(([x, z]) => [Math.max(-1, Math.min(1, x)), z] as const), holes: [circle(ob, -0.06, 0.46, 44, 0.66)] }] }, ...pools(mood, [[mx, -0.18], [-way * 0.5, 0.0]], 0.28)]),
      rows: rows({ back: { z: -0.3, taken: [beside(mx - 0.3, mx + 0.3)] }, middle: { z: 0.02 }, air: { on: () => 0.96 } }),
      fire: glow(mood, mx, 0.4, 0, 0.44),
    };
  },
};
/* ---- A village in Spain ---- */

const WHITE: Style = { walls: ['#fbf5e8', '#f4ecda', '#f8f0df', '#efe5d0'], roofs: ['#bb6340'], trim: '#e9dcc2', doors: ['#2f6f8f', '#4f7f5c', '#8a4f34'], tops: ['eaves'], pane: 'cross', shutters: 0.35, bricks: 0, tile: 0.024 };
/** A pot on a hook against the wall: geraniums that hang over the edge. */
function geraniums(p: Pile, x: number, y: number, r: number, clay: string, bloom: string, level = 7) {
  const { d } = p;
  p.put(level, '#4f8048', [bush(d, x, y + r * 0.5, r * 1.15, 7, 0.75)]).put(level + 0.4, clay, [lathe(x, y - r * 1.05, [[r * 0.5, 0], [r * 0.78, r * 0.95]])]).put(level + 0.8, shift(clay, 0.12), [box(x, y - r * 0.22, r * 1.76, r * 0.26)], { thick: 0.003 }).put(level + 1.2, bloom, count(8, (n) => { const a = n * 2.4; const q = Math.sqrt((n + 0.6) / 8) * r; return circle(x + Math.cos(a) * q * 1.05, y + r * 0.6 + Math.sin(a) * q * 0.72, r * 0.24, 7); }), { thick: 0.004 });
}
const spanishVillage: Place = {
  when: 'a village in Spain: white houses with red tiles that climb up a dry hill to a church with a bell tower, geraniums in pots on the walls, iron grilles, an olive tree, a donkey, a guitar on a chair of rushes; Andalusia, Mallorca, a finca, the civil war, a house one buys in the sun (Casa Alta, Lorca, Driving Over Lemons)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const bloom = pick(d, ['#d6332f', '#e0436a', '#d8492c']);
    const far = new Pile(making, 0.46);
    // The hill: dry gold with rows of olives, and the village that climbs up to its church.
    const hx = way * 0.2;
    const hill = (x: number) => 0.2 + 0.27 * Math.max(0, 1 - Math.abs(x - hx) / 0.8) ** 1.25 + 0.012 * Math.sin(x * 13);
    far.put(1, '#cfa96a', [land(HALF, hill, 90)]).put(1.6, '#b98f56', count(5, (n) => rope(line(14, (t) => { const x = mix(-HALF, HALF, t); return [x, Math.max(0.03, hill(x) - 0.035 - n * 0.045)] as [number, number]; }), 0.004)), { thick: 0.003 });
    far.put(2, '#7f8f64', count(44, (n) => { const k = n % 4; const x = -0.88 + ((n * 0.618) % 1) * 1.76; return bush(d, x, Math.max(0.05, hill(x) - 0.045 - k * 0.045), between(d, 0.014, 0.024), 6, 0.85); }).filter((r) => Math.abs((r[0][0] + r[5][0]) / 2 - hx) > 0.32));
    const homes: { x: number; y: number; w: number; h: number }[] = [];
    for (let r = 0; r < 4; r++) for (let n = 0; n < 7 - r; n++) { const x = hx + (n - (6 - r) / 2) * (0.098 - r * 0.004) + between(d, -0.012, 0.012); homes.push({ x, y: 0.125 + r * 0.075 + between(d, -0.008, 0.008), w: between(d, 0.075, 0.098), h: between(d, 0.05, 0.058) }); }
    for (const [n, { x, y, w, h }] of homes.reverse().entries()) {
      if (y > hill(x) - 0.02) continue;
      const lv = 3 + (3 - Math.round((y - 0.125) / 0.075)) * 0.8;
      const panes = [box(x - w * 0.2, y + h * 0.42, w * 0.13, h * 0.26), box(x + w * 0.2, y + h * 0.42, w * 0.13, h * 0.26)];
      far.put(lv, n % 3 ? '#fbf4e6' : '#f1e6d0', [box(x, y - 0.02, w, h + 0.02)]).put(lv + 0.3, '#8a7a68', panes, { thick: 0.0015 }).put(lv + 0.4, far.open('#bb6340'), [[[x - w * 0.56, y + h * 0.94], [x + w * 0.56, y + h * 0.94], [x + w * 0.44, y + h * 1.3], [x - w * 0.44, y + h * 1.3]]], { thick: 0.004 });
      if (n % 2) far.lit(panes, lv + 0.35, '#ffcb78', { thick: 0.0015 });
    }
    // The church on the top: a tower with bells, a storks' nest.
    const [cx, cy] = [hx - way * 0.06, hill(hx) - 0.03];
    far.put(2.2, '#fbf4e6', [box(cx + way * 0.12, cy, 0.19, 0.125), box(cx, cy, 0.088, 0.3), box(cx, cy + 0.3, 0.07, 0.075)]).put(2.5, '#d9bf90', [box(cx, cy + 0.195, 0.1, 0.01), box(cx, cy + 0.297, 0.1, 0.011), box(cx, cy + 0.372, 0.082, 0.009), ...both.map((k) => box(cx + k * 0.04, cy, 0.009, 0.3))], { thick: 0.004 }).put(2.5, '#6a5648', [...both.map((k) => arch(cx + k * 0.019, cy + 0.216, 0.022, 0.062, 7)), arch(cx, cy + 0.312, 0.024, 0.046, 7), circle(cx + way * 0.16, cy + 0.085, 0.013, 12), box(cx, cy + 0.09, 0.012, 0.035)], { thick: 0.0015 }).put(2.8, '#c9973f', both.map((k) => lathe(cx + k * 0.019, cy + 0.226, [[0.009, 0], [0.006, 0.012], [0.002, 0.021]])), { thick: 0.003 });
    far.put(2.6, far.open('#bb6340'), [[[cx - 0.045, cy + 0.38], [cx + 0.045, cy + 0.38], [cx, cy + 0.45]], [[cx + way * 0.04, cy + 0.122], [cx + way * 0.225, cy + 0.122], [cx + way * 0.2, cy + 0.168], [cx + way * 0.04, cy + 0.168]]]).put(2.9, '#5a4a44', [box(cx, cy + 0.445, 0.003, 0.045), box(cx, cy + 0.468, 0.018, 0.003)], { thick: 0.0015 }).put(2.9, '#8a6a4a', [[[cx + way * 0.012, cy + 0.388], [cx + way * 0.055, cy + 0.388], [cx + way * 0.062, cy + 0.404], [cx + way * 0.006, cy + 0.404]]], { thick: 0.003 }).put(3, '#f6f0e4', [soft([[0.03, 0.404], [0.022, 0.42], [0.034, 0.43], [0.05, 0.424], [0.056, 0.41], [0.044, 0.403]], 3).map(([u, v]) => [cx + way * u, cy + v] as const), rope([[cx + way * 0.03, cy + 0.424], [cx + way * 0.022, cy + 0.446]], 0.0045)], { thick: 0.003 }).put(3.1, '#c9552f', [rope([[cx + way * 0.022, cy + 0.446], [cx + way * 0.0, cy + 0.44]], 0.003, 0.0015)], { thick: 0.0015 });
    // The street: two houses near by, white as chalk, with a blue band along their feet.
    const main = new Pile(making, 0.16);
    house(main, WHITE, -way * 0.72, 0.4, 2, 0.21, { chimney: true, shop: false });
    house(main, WHITE, way * 0.76, 0.33, 2, 0.19, { chimney: false, shop: false });
    main.put(5, '#4f86a8', [box(-way * 0.72, 0, 0.402, 0.045), box(way * 0.76, 0, 0.332, 0.045)], { thick: 0.003 });
    for (const [x, y, r] of [[-0.88, 0.17, 0.024], [-0.8, 0.2, 0.021], [-0.565, 0.18, 0.024], [-0.72, 0.225, 0.021], [0.63, 0.18, 0.022], [0.885, 0.17, 0.023], [0.76, 0.2, 0.021], [0.7, 0.225, 0.018]] as const) geraniums(main, way * x, y, r, d() < 0.6 ? '#3f7fae' : '#c9704a', d() < 0.75 ? bloom : '#f6e7ee');
    // A wall between them with an arch, and a bougainvillea that comes over it.
    const lane = new Pile(making, 0.2);
    lane.put(3, '#f6eddb', [{ ring: [[-way * 0.52, 0], [way * 0.6, 0], [way * 0.6, 0.2], [way * 0.2, 0.2], ...line(12, (t) => [way * (0.17 - 0.34 * t), 0.2 + 0.1 * Math.sin(t * Math.PI)] as [number, number]), [-way * 0.2, 0.2], [-way * 0.52, 0.2]], holes: [arch(0, 0, 0.21, 0.235, 16)] }]).put(3.5, lane.open('#bb6340'), [rope(line(14, (t) => [way * (0.185 - 0.37 * t), 0.203 + 0.1 * Math.sin(t * Math.PI)] as [number, number]), 0.017), rect(Math.min(way * 0.19, way * 0.6), 0.194, Math.max(way * 0.19, way * 0.6), 0.21), rect(Math.min(-way * 0.19, -way * 0.52), 0.194, Math.max(-way * 0.19, -way * 0.52), 0.21)]).put(3.4, '#d9bf90', [{ ring: arch(0, 0, 0.245, 0.255, 16), holes: [arch(0, 0, 0.21, 0.2345, 16)] }], { thick: 0.004 });
    lane.put(4, '#5f8a4c', count(7, (n) => bush(d, way * (0.27 + n * 0.045), 0.205 + between(d, -0.05, 0.02), between(d, 0.028, 0.042), 7))).put(4.5, '#c9307f', count(30, (n) => star(way * (0.25 + (n % 10) * 0.032), 0.215 + between(d, -0.085, 0.045), between(d, 0.0105, 0.0155), 3, 0.62)), { thick: 0.004 });
    if (lane.night) lane.put(4, IRON, [box(-way * 0.34, 0.135, 0.004, 0.03)]).lit([lathe(-way * 0.34, 0.1, [[0.009, 0], [0.014, 0.028], [0.004, 0.037]])], 4.5, '#ffd27d', { part: 'lantern', shine: { at: [-way * 0.34, 0.12], wide: 0.6, much: 0.55, colour: '#ffb75e' } });
    // An olive tree, old and twisted, and a donkey with two baskets.
    const near = new Pile(making, 0.06);
    const ox = way * 0.6;
    near.put(2, '#8a7560', [rope([[ox - 0.03, 0], [ox - 0.015, 0.09], [ox + 0.02, 0.17], [ox - 0.005, 0.27]], 0.062, 0.03), rope([[ox + 0.03, 0], [ox + 0.012, 0.08], [ox - 0.02, 0.16], [ox + 0.03, 0.26]], 0.05, 0.026), rope([[ox + 0.01, 0.2], [ox + 0.08, 0.28], [ox + 0.13, 0.35]], 0.024, 0.009), rope([[ox, 0.21], [ox - 0.08, 0.3], [ox - 0.12, 0.36]], 0.024, 0.009)], { part: 'olive' }).put(2.4, '#6d5a4a', [rope([[ox - 0.01, 0.02], [ox + 0.004, 0.09], [ox + 0.0, 0.18]], 0.01, 0.004), circle(ox + 0.004, 0.13, 0.012, 9, 1.4)], { part: 'olive', thick: 0.003 });
    const heads = [[0, 0.41, 0.1], [-0.12, 0.36, 0.075], [0.13, 0.365, 0.08], [0.05, 0.47, 0.07], [-0.055, 0.46, 0.065]] as const;
    const move: Motion = { how: 'rock', far: 0.01, takes: 5.5, about: [ox, 0] };
    near.put(3, '#7d8f72', heads.map(([u, v, r]) => bush(d, ox + u, v, r, 9, 0.8)), { part: 'olive', move }).put(3.5, '#a3b394', heads.flatMap(([u, v, r]) => count(15, () => leaf(ox + u + between(d, -0.8, 0.8) * r, v + between(d, -0.6, 0.6) * r, 0.034, between(d, 0, 6.28)))), { part: 'olive', move, thick: 0.004 }).put(3.9, '#4f4a5a', heads.flatMap(([u, v, r]) => count(3, () => circle(ox + u + between(d, -0.7, 0.7) * r, v + between(d, -0.6, 0.4) * r, 0.0065, 7))), { part: 'olive', move, thick: 0.003 });
    prop(near, 'donkey', -way * 0.35, 0, 0.27, { way: way, level: 4 });
    near.put(9, '#c79b5c', [lathe(-way * 0.36, 0.105, [[0.04, 0], [0.052, 0.07]])], { part: 'donkey' }).put(9.4, '#9a7442', [0.118, 0.135, 0.152].map((y) => box(-way * 0.36, y, 0.092 + (y - 0.118) * 0.3, 0.005)), { part: 'donkey', thick: 0.0015 }).put(8.8, '#f0a03c', count(5, (n) => circle(-way * 0.36 + (n - 2) * 0.019, 0.18 + (n % 2) * 0.007, 0.0135, 10)), { part: 'donkey', thick: 0.004 });
    // In front: a chair of rushes with a guitar, pots with flowers, a cat in the sun.
    const edge = new Pile(making, 0);
    const [sx, sh] = [-way * 0.83, 0.23];
    const chair = (all: readonly Spot[]): Ring => all.map(([u, v]) => [sx + u * sh, v * sh]);
    edge.put(3, '#3f7a9a', [chair([[-0.24, 0], [-0.17, 0], [-0.17, 1.1], [-0.24, 1.12]]), chair([[0.17, 0], [0.24, 0], [0.24, 1.12], [0.17, 1.1]]), ...[0.62, 0.8, 0.98].map((v) => chair([[-0.2, v], [0.2, v], [0.2, v + 0.065], [-0.2, v + 0.065]])), chair([[-0.2, 0.14], [0.2, 0.14], [0.2, 0.18], [-0.2, 0.18]])]).put(3.5, '#dcbb78', [chair([[-0.27, 0.42], [0.27, 0.42], [0.3, 0.33], [-0.3, 0.33]])]).put(3.8, '#b08f4f', count(6, (n) => chair([[-0.24 + n * 0.09, 0.345], [-0.22 + n * 0.09, 0.345], [-0.22 + n * 0.09, 0.405], [-0.24 + n * 0.09, 0.405]])), { thick: 0.0015 });
    prop(edge, 'guitar', sx + way * 0.025, 0.0, 0.27, { way, level: 5, lean: -way * 0.2 });
    pot(edge, way * 0.86, 0.2, bloom, '#c0673f');
    pot(edge, way * 0.75, 0.15, '#f3b0c4', '#3f7fae');
    cat(edge, way * 0.61, 0, 0.095, way, '#e0a468', 6);
    pigeons(near, [[way * 0.2, 0, -1], [way * 0.27, 0, 1]], 0.045, '#f1ece2', 5);
    return {
      layers: [heaven(making, { clouds: 1, sunAt: [-way * 0.42, 0.93], more: [range(making, 0.34, 0.56, '#a08a9a', 2)] }), far.layer(-0.5, 81, -1), main.layer(-0.3, 81, -1), lane.layer(-0.35, 80, -1), near.layer(-0.06, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#dcc194', '#cfae78', 0.3, 'stones', false, [{ colour: laid(making, '#f0e2c6'), shapes: [{ ring: [[-0.11, -0.4], [0.11, -0.4], [0.3, 0.72], [-0.3, 0.72]] }] }, { colour: laid(making, '#cdb084'), shapes: [...both.map((k) => ({ ring: [[k * 0.095, -0.4], [k * 0.11, -0.4], [k * 0.3, 0.72], [k * 0.27, 0.72]] as Ring })), ...count(12, (n) => { const z = -0.34 + n * 0.09; return { ring: box(0, z, 0.2 + ((z + 0.4) / 1.12) * 0.34, 0.006) }; })] }, ...pools(mood, [[-way * 0.34, -0.22], [way * 0.7, -0.16]], 0.24)]),
      rows: rows({ back: { z: -0.24 }, middle: { z: 0.02, taken: [beside(-way * 0.5, -way * 0.2), beside(ox - 0.08, ox + 0.08)] }, air: { on: () => 0.96 } }),
      fire: glow(mood, -way * 0.34, 0.34, 0.05, 0.42),
    };
  },
};

/* ---- A room with many beds ---- */

const ward = (when: string, wounded: boolean) => room(when, (k) => {
  const { d, card, glows, lit, mood } = k;
  const wall = pick(d, ['#cfd3c4', '#d8cdb4', '#c4cdd0']);
  const lower = pick(d, ['#6f8a7c', '#7d8a94', '#8a7f6c']);
  const blanket = pick(d, ['#7a8794', '#8a5a52', '#66785f']);
  const HIGH = 1.06;
  const windows = [-0.62, -0.31, 0.31, 0.62].map((x) => arch(x, 0.5, 0.17, 0.42, 12));
  /** A bed as one sees it from its foot: the rail with bars and knobs of brass, the blanket tucked in, far behind it the pillow and the head. */
  const bed = (x: number, s: number, lift: number, far: number, n: number): Card[] => {
    const part = `cot${n}`;
    const put = (all: readonly Spot[]): Ring => all.map(([u, v]) => [Math.max(-0.985, Math.min(0.985, x + u * s)), v * s] as const);
    const bar = (u: number, a: number, b: number, w = 0.014) => put([[u - w / 2, a], [u + w / 2, a], [u + w / 2, b], [u - w / 2, b]]);
    const iron = '#4a4c54';
    // What is further off is smaller and higher up: the head of the bed.
    return [
      card(iron, [bar(-0.13, 0.2, 0.62), bar(0.13, 0.2, 0.62), ...[-0.075, -0.025, 0.025, 0.075].map((u) => bar(u, 0.4, 0.6, 0.009)), put([[-0.135, 0.585], [0.135, 0.585], [0.135, 0.605], [-0.135, 0.605]]), put([[-0.135, 0.5], [0.135, 0.5], [0.135, 0.512], [-0.135, 0.512]])], lift, far, { part }), card('#c9a04a', both.map((q) => circle(...put([[q * 0.13, 0.63]])[0], 0.0145 * s, 10)), lift + 0.0065, far, { part, thick: 0.004 }),
      card('#f6efdf', [put(soft([[-0.115, 0.41], [-0.12, 0.48], [-0.09, 0.515], [0.09, 0.515], [0.12, 0.48], [0.115, 0.41]], 3) as Spot[])], lift + 0.007, far, { part }), card('#d9d0ba', [put([[-0.05, 0.49], [0.0, 0.475], [0.05, 0.488], [0.0, 0.482]])], lift + 0.0135, far, { part, thick: 0.0015 }),
      card(blanket, [put([[-0.125, 0.42], [0.125, 0.42], [0.175, 0.31], [0.18, 0.14], [-0.18, 0.14], [-0.175, 0.31]])], lift + 0.012, far, { part }), card('#efe6d0', [put([[-0.126, 0.4], [0.126, 0.4], [0.138, 0.445], [-0.138, 0.445]].map(([u, v]) => [u * 0.96, v] as const))], lift + 0.0185, far, { part, thick: 0.004 }), card(shift(blanket, 0.12), [0.225, 0.2].map((v, m) => put([[-0.178, v], [0.178, v], [0.178, v + (m ? 0.007 : 0.014)], [-0.178, v + (m ? 0.007 : 0.014)]])), lift + 0.0185, far, { part, thick: 0.003 }), card(shift(blanket, -0.09), [put([[-0.1, 0.38], [-0.095, 0.38], [-0.135, 0.15], [-0.142, 0.15]]), put([[0.03, 0.37], [0.035, 0.37], [0.06, 0.25], [0.054, 0.25]]), put([[-0.176, 0.3], [0.176, 0.3], [0.176, 0.305], [-0.176, 0.305]])], lift + 0.0187, far, { part, thick: 0.0015 }),
      card(iron, [bar(-0.185, 0, 0.42, 0.02), bar(0.185, 0, 0.42, 0.02), put([[-0.19, 0.395], [0.19, 0.395], [0.19, 0.418], [-0.19, 0.418]]), put([[-0.19, 0.13], [0.19, 0.13], [0.19, 0.148], [-0.19, 0.148]]), ...[-0.12, -0.06, 0, 0.06, 0.12].map((u) => bar(u, 0.14, 0.4, 0.01))], lift + 0.025, far, { part }), card('#d3ab52', both.map((q) => { const [a, b] = put([[q * 0.185, 0.442]])[0]; return circle(a, b - 0.006 * s, 0.018 * s, 12); }), lift + 0.0315, far, { part, thick: 0.004 }),
      // A card with the number, and a box for all one has.
      card('#f4ecd8', [put([[-0.035, 0.31], [0.035, 0.31], [0.035, 0.36], [-0.035, 0.36]])], lift + 0.0325, far, { part, thick: 0.003 }), card('#4a4038', [put([[-0.018, 0.33], [0.018, 0.33], [0.018, 0.338], [-0.018, 0.338]])], lift + 0.0355, far, { part, thick: 0.0015 }),
      ...(n % 2 ? [card('#8a5f42', [put([[-0.12, 0], [0.12, 0], [0.12, 0.115], [-0.12, 0.115]])], lift + 0.032, far, { part }), card('#5f4030', [put([[-0.125, 0.088], [0.125, 0.088], [0.125, 0.1], [-0.125, 0.1]]), put([[-0.02, 0.055], [0.02, 0.055], [0.02, 0.085], [-0.02, 0.085]]), bar(-0.095, 0, 0.115, 0.012), bar(0.095, 0, 0.115, 0.012)], lift + 0.0385, far, { part, thick: 0.003 })] : [card('#5a3d2c', [-0.05, 0.05].map((u) => put(soft([[u - 0.034, 0.0], [u - 0.034, 0.05], [u - 0.024, 0.1], [u + 0.024, 0.1], [u + 0.034, 0.05], [u + 0.034, 0.0]], 3) as Spot[])), lift + 0.032, far, { part }), card('#7d5a40', [-0.05, 0.05].map((u) => put([[u - 0.024, 0.088], [u + 0.024, 0.088], [u + 0.024, 0.1], [u - 0.024, 0.1]])), lift + 0.0385, far, { part, thick: 0.0015 })]),
    ];
  };
  // With people of all sizes between them the rows are lower: somebody who stands looks over the beds.
  const depth: readonly (readonly [number, number, number, number])[] = wounded ? [[-0.42, 0.24, 0.42, 0.18], [-0.31, 0.42, 0.5, 0.11], [-0.18, 0.62, 0.58, 0.05], [-0.03, 0.82, 0.66, 0]] : [[-0.42, 0.21, 0.56, 0.18], [-0.31, 0.375, 0.7, 0.11], [-0.18, 0.575, 0.87, 0.05], [-0.03, 0.815, 1.04, 0.0]];
  const [first, ...world] = k.outside({ sun: windows.map((w) => [(w[0][0] + w[1][0]) / 2, 0.78] as [number, number]), half: 0.86, high: 1.0, land: 'town', from: 0.5 });
  const lamps = [0];
  return {
    layers: [
      stand(-0.6, [first, ...world]),
      stand(-0.5, [
        ...k.wall({ high: HIGH, colour: wall, holes: windows, pattern: 'none' }), card(lower, [rect(-HALF, 0, HALF, 0.4)], 0.0125, 0.1), card(shift(lower, -0.1), [rect(-HALF, 0.392, HALF, 0.408), rect(-HALF, 0, HALF, 0.03)], 0.0188, 0.08), card(shift(lower, 0.07), many(24, (n) => box(-0.89 + n * 0.0774, 0.04, 0.004, 0.34)), 0.0188, 0.08, { thick: 0.0015 }),
        card(shift(wall, 0.1), windows.flatMap((w) => { const x = (w[0][0] + w[1][0]) / 2; return [{ ring: arch(x, 0.488, 0.196, 0.446, 12), holes: [w] }, box(x, 0.5, 0.008, 0.415), ...[0.58, 0.67, 0.76, 0.84].map((y) => box(x, y, 0.166, 0.006)), box(x, 0.476, 0.22, 0.016)]; }), 0.0142, 0.08),
        // Between the windows a text on the wall, a row of pegs with coats, and the beams above.
        card('#7a5a40', [box(0.128, 0.6, 0.14, 0.2), circle(-0.128, 0.72, 0.064, 28)], 0.0142, 0.06), card('#efe5cc', [box(0.128, 0.61, 0.122, 0.18), circle(-0.128, 0.72, 0.053, 26)], 0.0205, 0.05, { thick: 0.003 }), card('#6a4a5a', [star(0.128, 0.758, 0.016, 4, 0.4), ...[0.722, 0.698, 0.674, 0.65, 0.626].map((y, n) => box(0.128, y, [0.09, 0.1, 0.08, 0.1, 0.06][n], 0.006)), ribbon([[-0.128, 0.72], [-0.128, 0.76]], 0.006), ribbon([[-0.128, 0.72], [-0.103, 0.708]], 0.006), ...many(12, (n) => circle(-0.128 + 0.044 * Math.cos(n * 0.5236), 0.72 + 0.044 * Math.sin(n * 0.5236), 0.003, 6))], 0.0235, 0.04, { thick: 0.0015 }),
        card(shift(lower, -0.16), [rect(-HALF, 0.985, HALF, HIGH + 0.02), ...[-0.465, 0.465].map((x) => box(x, 0.4, 0.05, 0.6))], 0.021, 0.08),
      ]),
      // The stove, and its pipe that goes up and out.
      stand(-0.36, [
        card('#3a3a42', [box(0, 0.24, 0.036, 0.24), ribbon(line(8, (t) => [0.045 * (1 - Math.cos((t * Math.PI) / 2)), 0.47 + 0.045 * Math.sin((t * Math.PI) / 2)] as [number, number]), 0.036), rect(0.04, 0.497, 0.1, 0.533), rect(0.088, 0.485, 0.102, 0.545), rect(-0.026, 0.36, 0.026, 0.373), turned(0, 0.03, [[0.075, 0], [0.085, 0.02], [0.07, 0.04], [0.078, 0.16], [0.06, 0.19], [0.066, 0.2], [0.04, 0.225]], 1, 3), ...[-1, 1].map((q) => ribbon([[q * 0.055, 0.05], [q * 0.075, 0]], 0.018))], 0.0, 0.08, { part: 'stove' }), card('#55565f', [rect(-0.08, 0.07, 0.08, 0.08), rect(-0.072, 0.185, 0.072, 0.193), box(0, 0.095, 0.082, 0.072), rect(-0.013, 0.26, -0.007, 0.45)], 0.0065, 0.07, { part: 'stove', thick: 0.003 }), glows('#ff8a3a', many(4, (n) => box(-0.024 + n * 0.016, 0.108, 0.009, 0.044)), 0.0095, [0, 0.13, 0.7, 0.45, '#ff8a3a'], { always: true, part: 'stove', thick: 0.0015 }),
        // A kettle on it, and the scuttle.
        card('#8f979c', [turned(0.045, 0.24, [[0.022, 0], [0.027, 0.018], [0.014, 0.036]], 1, 3), ribbon([[0.066, 0.25], [0.088, 0.272]], 0.008, 0.004)], 0.0068, 0.06, { part: 'stove' }), card('#6d747c', [[[0.1, 0], [0.155, 0], [0.17, 0.05], [0.09, 0.062]]], 0.004, 0.06), card('#2b2a30', many(5, (n) => circle(0.103 + n * 0.014, 0.06 + (n % 2) * 0.007, 0.011, 6)), 0.0, 0.06),
      ]),
      ...depth.map(([z, x, s, far], n) => stand(z, [...bed(-x, s, 0, far, n * 2), ...bed(x, s, 0.0004, far, n * 2 + 1),
        ...(n === 1 ? lamps.flatMap((lx): Card[] => [card('#4a4a52', [rect(lx - 0.002, 0.93, lx + 0.002, 1.06)], 0.002, 0.04, { part: 'lamp', thick: 0.0015 }), card('#5f7a6c', [[[lx - 0.075, 0.89], [lx + 0.075, 0.89], [lx + 0.022, 0.935], [lx - 0.022, 0.935]]], 0.008, 0.04, { part: 'lamp' }), glows('#ffd88a', [circle(lx, 0.885, 0.023, 14)], 0.002, [lx, 0.88, 1, 0.55, '#ffc070'], { part: 'lamp' })]) : [])])),
      stand(0.47, [
        // A bear that somebody brought from home; with soldiers a pair of crutches on the floor, and a box with a red cross.
        ...(wounded ? [card('#efe6d2', [rect(-0.93, 0, -0.76, 0.095)], 0.004), card('#d8cbb0', [rect(-0.935, 0.088, -0.755, 0.102)], 0.008), card('#c4352f', [rect(-0.857, 0.022, -0.833, 0.078), rect(-0.873, 0.038, -0.817, 0.062)], 0.0095, 0, { thick: 0.002 }), card('#a87a4c', [ribbon([[-0.7, 0.012], [-0.5, 0.05]], 0.012), ribbon([[-0.51, 0.026], [-0.492, 0.074]], 0.014), ribbon([[-0.74, 0.02], [-0.55, 0.012]], 0.012), ribbon([[-0.555, -0.002 + 0.002], [-0.545, 0.034]], 0.014)], 0.012)] : k.piece('bear', -0.83, 0, 1, [['#9a6a42', 0, [circle(-0.03, 0.055, 0.02, 12), circle(0.03, 0.055, 0.02, 12), circle(-0.028, 0.142, 0.014, 12), circle(0.028, 0.142, 0.014, 12)]], ['#b98550', 0.004, [soft([[-0.036, 0.01], [-0.044, 0.05], [-0.026, 0.085], [0.026, 0.085], [0.044, 0.05], [0.036, 0.01]], 3), circle(0, 0.112, 0.036, 20), circle(-0.036, 0.015, 0.019, 12), circle(0.036, 0.015, 0.019, 12)]], ['#e3c08c', 0.0105, [circle(0, 0.1, 0.016, 12), circle(0, 0.045, 0.021, 14), circle(-0.037, 0.014, 0.01, 10), circle(0.037, 0.014, 0.01, 10)]], ['#33282a', 0.0135, [circle(-0.013, 0.122, 0.004, 7), circle(0.013, 0.122, 0.004, 7), circle(0, 0.106, 0.005, 7)]], ['#b5432f', 0.0136, [[[0, 0.08], [-0.02, 0.088], [-0.02, 0.071]], [[0, 0.08], [0.02, 0.088], [0.02, 0.071]]]]])),
        ...k.piece('basin', 0.82, 0, 1, [['#8a6242', 0, [...[-1, 1].map((q) => ribbon([[q * 0.06, 0], [q * 0.05, 0.1]], 0.012)), rect(-0.075, 0.095, 0.075, 0.108), rect(-0.055, 0.035, 0.055, 0.043)]], ['#f3efe4', 0.006, [turned(0, 0.108, [[0.03, 0], [0.066, 0.035], [0.07, 0.04]], 1, 2), turned(0.012, 0.148, [[0.02, 0], [0.03, 0.02], [0.016, 0.05], [0.022, 0.066]], 1, 3)]], ['#5f86a8', 0.0125, [rect(-0.064, 0.139, 0.064, 0.143), rect(-0.012, 0.168, 0.036, 0.171)]], ['#d9c7a0', 0.0126, [rect(-0.068, 0.02, -0.032, 0.095)]]]),
      ]),
    ],
    ground: k.ground('#a98a66', 'planks', { on: [k.laid('#8a6f5480', [[[-0.13, -0.5], [0.13, -0.5], [0.34, 0.7], [-0.34, 0.7]]]), k.laid('#d9c7a05c', [[[-0.115, -0.5], [-0.105, -0.5], [-0.3, 0.7], [-0.325, 0.7]], [[0.105, -0.5], [0.115, -0.5], [0.325, 0.7], [0.3, 0.7]]]), ...windows.slice(1, 3).flatMap((w) => k.sunlit(w, 2, 4, { from: -0.3, deep: 0.5, much: 0.9 }))] }),
    rows: { ...k.rows(0.7, 0.72), back: k.row(-0.33, 0.1, 0.22, [[-1, 1]]), middle: k.row(0.0, 0.04, 0.3, [[-1, -0.62], [0.62, 1]]) },
    fire: lit ? k.burning([0, 0.7, -0.05], 0.85, '#ffc98a') : k.burning([0, 0.2, -0.3], mood.time === 'day' ? 0.1 : 0.3, '#ff9a50'),
  };
});
const dormitory = ward('in a dormitory of a school, an orphanage, a convent or a camp hospital: two rows of iron beds with grey blankets, high bare windows, an iron stove with a long pipe, a lamp, boxes at the foot of the beds; homesick boys, girls who whisper at night (Tom Brown’s Schooldays, Jane Eyre, Oliver Twist, Madeline)', false);
const fieldHospital = ward('in a hospital for soldiers behind the front, in a school or a convent that was cleared for it: two rows of iron beds with grey blankets, high bare windows, an iron stove, a box with a red cross, crutches; a wounded comrade, the First World War (All Quiet on the Western Front, A Farewell to Arms)', true);

/* ---- Rice ---- */

const riceFields: Place = {
  when: 'rice fields in Vietnam, Java, Bali, China or the Philippines: terraces under water with rows of green, narrow dykes to walk on, palms, a hut on poles under straw, a buffalo, misty hills; farmers with wide hats, a road through the war (The Quiet American, The Sorrow of War, The Good Earth)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const young = pick(d, ['#8fbf4a', '#7fb552', '#a0bf4c']);
    const mud = '#8f6f4c';
    const shine = (far: number) => mood.bare(blend(mood.low, '#5faab4', 0.55), far, { glow: 0.14 });
    const sky = heaven(making, { clouds: 2, more: [
      card(land(HALF, (x) => 0.42 + 0.13 * Math.sin(x * 2.6 + way) + 0.05 * Math.sin(x * 6.4) + 0.015 * Math.sin(x * 17), 80), mood.tone('#7fa3a6', 0.84, { high: 0.7 }), 0.04), card(land(HALF, (x) => 0.36 + 0.1 * Math.sin(x * 3.4 - way * 1.3) + 0.02 * Math.sin(x * 11), 80), mood.tone('#6f9a86', 0.66, { high: 0.5 }), 0.047), { ...mist(making, 0.4, 0.055, 1, 0.07) }] });
    /** A hill in steps: every step a wall of earth with grass on it, a strip of water, and rows of rice in that. */
    const hill = new Pile(making, 0.4);
    const steps: Card[] = [];
    const levels = 5;
    for (let n = 0; n < levels; n++) {
      const far = 0.5 - n * 0.055;
      const y = (x: number) => 0.4 - n * 0.068 - (0.2 - n * 0.03) * Math.max(0, x * -way + 0.05) ** 1.5 + 0.014 * Math.sin(x * (7 + n) + n * 2.1 + way);
      const edge = line(50, (t) => { const x = mix(-HALF, HALF, t); return [x, Math.max(0.02, y(x))] as [number, number]; });
      const strip = (a: number, b: number, from = 0, to = 50): Ring => [...edge.slice(from, to + 1).map(([x, v]) => [x, Math.max(0.004, v + a)] as const), ...edge.slice(from, to + 1).reverse().map(([x, v]) => [x, Math.max(0.002, v + b)] as const)];
      steps.push(card([[[-HALF, 0], ...edge, [HALF, 0]] as Ring].map((ring) => ({ ring })), mood.tone(blend(young, '#4f7a42', 0.45), far, { high: 0.5 }), n * 0.009), card([{ ring: strip(-0.004, -0.028) }], shine(far - 0.1), n * 0.009 + 0.0035, { thick: 0.003 }), card(edge.slice(1, -1).flatMap(([x, v], q) => (q % 2 ? [] : [{ ring: [[x - 0.011, v - 0.018], [x - 0.009, v + 0.004], [x - 0.004, v - 0.008], [x, v + 0.011], [x + 0.004, v - 0.008], [x + 0.01, v + 0.003], [x + 0.011, v - 0.018]] as Ring }])), mood.tone(shift(young, 0.03 - n * 0.008), far - 0.08), n * 0.009 + 0.005, { thick: 0.003 }));
    }
    hill.put(1, '#4f8058', count(9, (n) => bush(d, way * (0.9 - n * 0.075), 0.4 + 0.02 * Math.sin(n * 2), between(d, 0.03, 0.05), 7)));
    // The hut on its poles, with a ladder, under a roof of straw, and palms round it.
    const main = new Pile(making, 0.2);
    const [hx, s] = [way * 0.62, 0.34];
    const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [hx + way * u * s, v * s]);
    main.put(2, '#7a5a40', [[-0.42, 0.42], [-0.15, 0.42], [0.15, 0.42], [0.42, 0.42]].map(([u, v]) => at([[u - 0.022, 0], [u + 0.022, 0], [u + 0.018, v], [u - 0.018, v]]))).put(1.5, '#5a4436', [at([[-0.45, 0.4], [0.45, 0.4], [0.45, 0.86], [-0.45, 0.86]])]).lit([at([[-0.12, 0.44], [0.08, 0.44], [0.08, 0.8], [-0.12, 0.8]]), at([[0.2, 0.55], [0.34, 0.55], [0.34, 0.74], [0.2, 0.74]])], 1.8, '#ffb95e', { part: 'hut', ...(main.night && { shine: { at: [hx, 0.62 * s], wide: 0.7, much: 0.5, colour: '#ffb45a' } }) });
    main.put(2.4, '#c9a566', [{ ring: at([[-0.46, 0.44], [0.46, 0.44], [0.44, 0.86], [-0.44, 0.86]]), holes: [at([[-0.12, 0.44], [0.08, 0.44], [0.08, 0.8], [-0.12, 0.8]]), at([[0.2, 0.55], [0.34, 0.55], [0.34, 0.74], [0.2, 0.74]])] }]).put(2.7, '#a5834a', [...count(4, (n) => at([[-0.45, 0.5 + n * 0.09], [-0.13, 0.5 + n * 0.09], [-0.13, 0.512 + n * 0.09], [-0.45, 0.512 + n * 0.09]])), ...count(5, (n) => at([[-0.41 + n * 0.065, 0.45], [-0.4 + n * 0.065, 0.45], [-0.4 + n * 0.065, 0.85], [-0.41 + n * 0.065, 0.85]]))], { thick: 0.0015 }).put(3, '#8a6446', [at([[-0.58, 0.4], [0.52, 0.4], [0.52, 0.45], [-0.58, 0.45]]), ...[-0.56, -0.47].map((u) => rope([at([[u - 0.12, 0]])[0], at([[u, 0.43]])[0]], 0.007)), ...count(5, (n) => at([[-0.665 + n * 0.024, 0.055 + n * 0.08], [-0.565 + n * 0.024, 0.055 + n * 0.08], [-0.565 + n * 0.024, 0.075 + n * 0.08], [-0.665 + n * 0.024, 0.075 + n * 0.08]])), ...[-0.55, -0.35, 0.49].map((u) => at([[u - 0.012, 0.44], [u + 0.012, 0.44], [u + 0.012, 0.6], [u - 0.012, 0.6]])), at([[-0.56, 0.585], [-0.34, 0.585], [-0.34, 0.605], [-0.56, 0.605]])]);
    const straw = main.open('#c4a05a');
    main.put(4, shift(straw, -0.07), [at([[-0.62, 0.8], ...count(25, (n): Spot => [-0.6 + n * 0.05, n % 2 ? 0.765 : 0.81]), [0.62, 0.8], [0.3, 1.2], [-0.3, 1.2]])]).put(4.5, straw, [at([[-0.52, 0.94], ...count(21, (n): Spot => [-0.5 + n * 0.05, n % 2 ? 0.915 : 0.955]), [0.52, 0.94], [0.26, 1.24], [-0.26, 1.24]])]).put(5, shift(straw, -0.12), count(17, (n) => { const u = (n - 8) / 8; return beam(at([[u * 0.56, 0.84]])[0], at([[u * 0.27, 1.2]])[0], 0.0028); }), { thick: 0.0015 }).put(5.4, shift(straw, 0.09), [at([[-0.31, 1.19], [0.31, 1.19], [0.34, 1.27], [0.28, 1.25], [-0.28, 1.25], [-0.34, 1.27]])]);
    tropic(main, way * 0.89, 0.7, 6);
    tropic(main, way * 0.36, 0.56, 6);
    tropic(main, -way * 0.84, 0.62, 6);
    main.put(5.4, '#5f9a4c', [banana(d, -way * 0.68, 0, 0.27), banana(d, way * 0.8, 0, 0.22)].flat()).put(5.8, '#8abf5c', [banana(d, -way * 0.7, 0, 0.2)].flat(), { thick: 0.004 });
    /** A row of young plants in the water. */
    const row = (z: number, from: number, to: number, high: number, far: number, n: number, gap?: [number, number]): Layer => stand(z, [card(count(n, (k) => mix(from, to, (k + 0.5) / n)).filter((x) => !gap || x < gap[0] || x > gap[1]).flatMap((x) => count(5, (q) => { const a = (q - 2) * 0.26 + between(d, -0.08, 0.08); const h = high * between(d, 0.8, 1.08) * (1 - Math.abs(q - 2) * 0.09); return { ring: rope([[x + a * 0.012, 0], [x + Math.sin(a) * h * 0.5, h * 0.62], [x + Math.sin(a) * h * 1.05, h * (0.98 - Math.abs(a) * 0.3)]], high * 0.13, high * 0.02) }; })), mood.tone(young, far, { high: high * 1.1 }), 0, { move: sway(0, Math.round(z * 10 + 9), 0.006) })]);
    const beast = new Pile(making, 0.08);
    prop(beast, 'water buffalo', -way * 0.5, 0, 0.24, { way, level: 3 });
    // A white heron, that stands on one leg.
    const wx = way * 0.12;
    beast.put(4, '#4a4440', [box(wx, 0, 0.004, 0.07)], { part: 'heron' }).put(4.5, '#fbf8ee', [soft([[-0.034, 0.06], [-0.012, 0.09], [0.012, 0.092], [0.024, 0.078], [0.008, 0.064], [-0.018, 0.058]], 3).map(([u, v]) => [wx + way * u, v] as const), rope(soft([[0.012, 0.082], [0.03, 0.1], [0.016, 0.122], [0.028, 0.138]], 4).slice(0, -4).map(([u, v]): Spot => [wx + way * u, v]), 0.0085, 0.007), circle(wx + way * 0.03, 0.138, 0.0075, 9)], { part: 'heron' }).put(4.8, '#e0a03c', [rope([[wx + way * 0.034, 0.138], [wx + way * 0.062, 0.133]], 0.0045, 0.001)], { part: 'heron', thick: 0.0015 });
    const edge = new Pile(making, 0);
    // In front: a basket of seedlings, a hat of straw on it, a lotus.
    const kx = way * 0.8;
    edge.put(2, '#8fc04e', count(16, () => leaf(kx + between(d, -0.05, 0.05), 0.07, between(d, 0.06, 0.1), between(d, 0.9, 2.2)))).put(3, '#c79b5c', [lathe(kx, 0, [[0.05, 0], [0.072, 0.075]])]).put(3.5, '#9a7442', [...[0.018, 0.038, 0.058].map((y) => box(kx, y, 0.108 + y * 0.52, 0.005)), ...count(7, (n) => beam([kx + (n - 3) * 0.015, 0.004], [kx + (n - 3) * 0.021, 0.072], 0.003))], { thick: 0.0015 });
    const cx = way * 0.62;
    edge.put(3, '#e3c684', [[[cx - 0.082, 0.004], [cx, 0.072], [cx + 0.082, 0.004], [cx + 0.05, 0], [cx - 0.05, 0]]]).put(3.5, '#bd9a58', [0.3, 0.56, 0.8].map((t) => rope([[cx - 0.082 * (1 - t), 0.004 + 0.068 * t], [cx, 0.068 * t - 0.004], [cx + 0.082 * (1 - t), 0.004 + 0.068 * t]], 0.003)), { thick: 0.0015 });
    const lx = -way * 0.8;
    edge.put(1, '#4f8a5a', [-0.1, 0.0, 0.1].map((q, n) => circle(lx + q, 0.05 + (n % 2) * 0.05, 0.058, 20, 0.34))).put(0.6, '#4f7a4c', [-0.1, 0.0, 0.1].map((q, n) => box(lx + q, 0, 0.007, 0.05 + (n % 2) * 0.05))).put(1.5, '#7fb07a', [-0.1, 0.0, 0.1].flatMap((q, n) => count(5, (k) => beam([lx + q, 0.05 + (n % 2) * 0.05], [lx + q + 0.048 * Math.cos(k * 0.78), 0.05 + (n % 2) * 0.05 + 0.016 * Math.sin(k * 0.78)], 0.0022))), { thick: 0.0015 }).put(2, '#4f7a4c', [rope([[lx + 0.05, 0], [lx + 0.045, 0.15]], 0.007)]);
    if (mood.weather !== 'snow') edge.put(2.4, '#e88aa8', [-0.9, -0.45, 0.45, 0.9].map((a) => leaf(lx + 0.045, 0.142, 0.062, Math.PI / 2 - a)), { part: 'lotus' }).put(2.8, '#f6bccb', [-0.55, 0, 0.55].map((a) => leaf(lx + 0.045, 0.142, 0.056, Math.PI / 2 - a)), { part: 'lotus', thick: 0.004 });
    const water = mood.bare(blend(mood.low, '#3f8f96', 0.72), 0.1).top;
    const green = mood.tone(young, 0.06).top;
    const dyke = mood.tone(blend(young, '#6f8a42', 0.5), 0.05).top;
    const path = mood.tone(blend(mud, '#d9b98a', 0.5), 0.03).top;
    // Two fields under water with rows of plants, and the dyke between them that one walks on.
    const field = (z0: number, z1: number, n: number): Flat[] => [{ colour: green, shapes: count(n, (r) => { const z = mix(z0, z1, (r + 0.6) / n); return count(26, (q) => ({ ring: star(-0.93 + q * 0.0745 + (r % 2) * 0.03, z, 0.019 + (z + 0.5) * 0.008, 5, 0.34).map(([x, y]) => [x, z + (y - z) * 0.55] as const) })); }).flat() }];
    return {
      layers: [sky, stand(-0.5, [...hill.layer(0).cards, ...steps.map((c) => ({ ...c, lift: c.lift! + 0.01 }))]), main.layer(-0.31, 81, -1), row(-0.2, -0.9, 0.9, 0.05, 0.1, 26), beast.layer(-0.11, 80, -1), row(-0.06, -0.9, 0.9, 0.055, 0.05, 22, [-way * 0.5 - 0.12, -way * 0.5 + 0.12]), { ...edge.layer(0.52), cards: [...edge.layer(0.52).cards, card(banks(d, 0.02, 0.5, 0.04), mood.tone(blend(young, '#4f7a42', 0.3), 0, { high: 0.1 }), 0.04)] }],
      ground: { colour: water, far: mood.bare(blend(mood.low, '#4f959a', 0.55), 0.4).top, drawn: 'waves', flat: [
        { colour: thin(shift(mood.low, 0.06), 0.4), shapes: count(16, (n) => ({ ring: box(-0.86 + ((n * 0.618) % 1) * 1.7, -0.5 + n * 0.035, between(d, 0.06, 0.14), 0.006) })) }, ...field(-0.42, 0.0, 6),
        { colour: dyke, shapes: [{ ring: [[-1, 0.06], ...line(24, (t) => [-1 + 2 * t, 0.055 + 0.018 * Math.sin(t * 9 + way)] as [number, number]), [1, 0.44], ...line(24, (t) => [1 - 2 * t, 0.43 + 0.02 * Math.sin(t * 8)] as [number, number])] }, { ring: [[-way * 0.2, 0.08], [way * 0.02, 0.08], [way * 0.38, -0.46], [way * 0.31, -0.46]] }] },
        { colour: path, shapes: [{ ring: [[-1, 0.12], ...line(24, (t) => [-1 + 2 * t, 0.125 + 0.016 * Math.sin(t * 9 + way)] as [number, number]), [1, 0.37], ...line(24, (t) => [1 - 2 * t, 0.36 + 0.018 * Math.sin(t * 8)] as [number, number])] }, { ring: [[-way * 0.15, 0.14], [-way * 0.03, 0.14], [way * 0.36, -0.45], [way * 0.33, -0.45]] }] },
        { colour: thin(mood.tone('#6f5438').top, 0.3), shapes: count(14, (n) => ({ ring: circle(-0.88 + n * 0.135, 0.2 + ((n * 5) % 4) * 0.035, 0.012, 9, 0.5) })) }, ...field(0.47, 0.7, 2)] },
      rows: rows({ back: { z: -0.24, on: () => 0.02 }, middle: { z: 0.12, on: () => 0.01 }, front: { z: 0.28 }, air: { on: () => 0.88 } }),
      fire: glow(mood, hx, 0.3, -0.12, 0.34),
    };
  },
};
/** The great torn leaves of a banana. */
const banana = (d: Dice, x: number, y: number, high: number): Ring[] => [0.35, 0.8, 1.25, 1.75, 2.2, 2.7].map((a) => {
  const long = high * between(d, 0.85, 1.05);
  const at = (t: number, off: number): Spot => { const [u, v] = [Math.cos(a) * long * t, Math.sin(a) * long * t - long * 0.34 * t * t]; return [Math.max(-0.97, Math.min(0.97, x + u - Math.sin(a) * off)), Math.max(0, y + v + Math.cos(a) * off)]; };
  const wide = (t: number) => long * 0.12 * Math.sin(Math.min(1, t * 0.96 + 0.06) * Math.PI) ** 0.6;
  return [...count(9, (n): Spot[] => { const t = (n + 0.5) / 9; return [at(t, wide(t)), at(t + 0.035, wide(t) * 0.55)]; }).flat(), at(1, 0), ...count(9, (n): Spot[] => { const t = 1 - (n + 0.5) / 9; return [at(t, -wide(t)), at(t - 0.035, -wide(t) * 0.55)]; }).flat()];
});

/* ---- The cave of Plato ---- */

const caveOfShadows: Place = {
  when: 'the cave of Plato: a fire at one’s back, a low wall behind which figures are carried past, and on the rock large clear shadows of a horse, a jar and a man; a steep path up to the daylight; prisoners who take shadows for the truth, philosophy, illusion (The Republic); for a cave with a dragon or a treasure take "cave"',
  inside: true,
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const rock = pick(d, ['#8a6350', '#7f6358', '#8f6a4c']);
    const night = '#2a1c22';
    const warm = '#ffb868';
    const rough = (points: readonly Spot[], much: number): Ring => points.map(([x, y]) => [Math.max(-HALF, Math.min(HALF, x + between(d, -much, much))), Math.max(0, y + between(d, -much, much))] as const);
    /** Rock with a wide opening in it, darker the nearer it is. */
    const hole = (wide: number, high: number, top: number, off: number): Outline => ({ ring: [[-HALF, 0], ...rough(line(26, (t) => [HALF * (2 * t - 1), top - 0.2 * Math.abs(2 * t - 1) ** 2.6] as [number, number]), 0.02), [HALF, 0], ...line(44, (t) => { const g = Math.PI * t; return [off + wide * Math.cos(g) * (1 + 0.03 * Math.sin(t * 33) + 0.02 * Math.sin(t * 71)), Math.max(0, high * Math.sin(g) ** 0.42 * (1 + 0.03 * Math.sin(t * 27)))] as [number, number]; })] });
    const lit = (colour: string, glow: number, high = 0.9): Card['tone'] => ({ top: colour, low: shift(colour, -0.06), high, glow });
    // Where the light of the fire falls on the rock.
    const [lx, ly] = [-way * 0.1, 0.52];
    const disc = (r: number): Ring => line(48, (t) => { const a = t * Math.PI * 2; const q = r * (1 + 0.04 * Math.sin(a * 5 + 1) + 0.025 * Math.sin(a * 9)); return [Math.max(-HALF, Math.min(HALF, lx + q * 1.35 * Math.cos(a))), Math.max(0, ly + q * Math.sin(a))] as [number, number]; });
    const far = card(land(HALF, (x) => 1.16 - 0.2 * Math.abs(x) ** 2 + 0.02 * Math.sin(x * 21)), lit(blend(rock, night, 0.55), 0.12), 0);
    // The shadows. A horse that trots, a jar with two handles, a man with a staff.
    const shadow = blend(rock, '#170d14', 0.82);
    const horse = (x: number, y: number, h: number, k: number): Ring[] => { const q = (all: readonly Spot[]): Ring => soft(all, 3).map(([u, v]) => [x + k * u * h, y + v * h] as const); return [
      q([[-0.5, 0.52], [-0.53, 0.7], [-0.4, 0.8], [-0.15, 0.77], [0.1, 0.76], [0.28, 0.86], [0.4, 1.06], [0.5, 1.2], [0.545, 1.3], [0.575, 1.2], [0.66, 1.12], [0.76, 0.98], [0.79, 0.9], [0.73, 0.86], [0.64, 0.92], [0.56, 0.95], [0.5, 0.8], [0.42, 0.6], [0.28, 0.48], [0, 0.44], [-0.26, 0.47], [-0.42, 0.44]]),
      q([[-0.5, 0.56], [-0.36, 0.5], [-0.42, 0.34], [-0.55, 0.22], [-0.58, 0.02], [-0.65, 0.02], [-0.63, 0.24], [-0.54, 0.38]]), q([[-0.42, 0.52], [-0.24, 0.5], [-0.24, 0.32], [-0.34, 0.2], [-0.3, 0.02], [-0.37, 0.02], [-0.42, 0.2], [-0.36, 0.34]]), q([[0.2, 0.54], [0.36, 0.56], [0.36, 0.34], [0.32, 0.18], [0.34, 0.02], [0.27, 0.02], [0.25, 0.18], [0.27, 0.34]]), q([[0.28, 0.56], [0.42, 0.62], [0.52, 0.42], [0.62, 0.4], [0.6, 0.24], [0.54, 0.24], [0.54, 0.33], [0.45, 0.34], [0.36, 0.44]]),
      q([[-0.5, 0.7], [-0.6, 0.78], [-0.72, 0.68], [-0.78, 0.44], [-0.7, 0.36], [-0.66, 0.54], [-0.58, 0.62]]), q([[0.52, 1.18], [0.4, 1.16], [0.26, 0.98], [0.18, 0.8], [0.3, 0.84], [0.44, 1.04]]),
    ]; };
    const jar = (x: number, y: number, h: number): Outline[] => [{ ring: lathe(x, y, [[h * 0.12, 0], [h * 0.14, h * 0.04], [h * 0.07, h * 0.08], [h * 0.24, h * 0.36], [h * 0.3, h * 0.56], [h * 0.25, h * 0.7], [h * 0.11, h * 0.78], [h * 0.1, h * 0.92], [h * 0.17, h * 0.96], [h * 0.17, h]]) }, ...both.map((k) => ({ ring: rope(soft([[0.1, 0.92], [0.24, 0.94], [0.34, 0.84], [0.32, 0.7], [0.26, 0.62]], 4).slice(0, -5).map(([u, v]): Spot => [x + k * u * h, y + v * h]), h * 0.05) }))];
    const man = (x: number, y: number, h: number, k: number): Ring[] => { const q = (all: readonly Spot[]): Ring => soft(all, 3).map(([u, v]) => [x + k * u * h, y + v * h] as const); return [
      q([[-0.09, 0.8], [-0.03, 0.835], [-0.03, 0.87], [-0.065, 0.9], [-0.065, 0.96], [-0.01, 1], [0.05, 0.985], [0.072, 0.945], [0.07, 0.925], [0.092, 0.905], [0.072, 0.895], [0.078, 0.87], [0.055, 0.845], [0.03, 0.845], [0.035, 0.825], [0.09, 0.79], [0.1, 0.66], [0.105, 0.5], [0.13, 0.3], [-0.12, 0.3], [-0.115, 0.5], [-0.12, 0.68]]),
      q([[-0.11, 0.33], [0.02, 0.33], [-0.06, 0.18], [-0.13, 0.06], [-0.08, 0.02], [-0.05, 0.0], [-0.18, 0.0], [-0.19, 0.06], [-0.14, 0.18]]), q([[0.0, 0.33], [0.125, 0.33], [0.13, 0.18], [0.12, 0.05], [0.2, 0.02], [0.2, 0], [0.07, 0], [0.06, 0.06], [0.055, 0.18]]), q([[0.06, 0.78], [0.13, 0.68], [0.2, 0.62], [0.27, 0.68], [0.29, 0.645], [0.21, 0.56], [0.12, 0.6], [0.04, 0.68]]),
      [[x + k * 0.262 * h, y], [x + k * 0.285 * h, y], [x + k * 0.285 * h, y + 1.02 * h], [x + k * 0.262 * h, y + 1.02 * h]],
    ]; };
    const cast = (n: number, shapes: readonly (Ring | Outline)[], x: number): Card[] => { const move: Motion = { how: 'rock', far: 0.012, takes: 2.6 + n * 0.5, about: [x, 0.2], after: n }; const all = shapes.map((s): Outline => ('ring' in s ? s : { ring: s })); return [{ shapes: all, tone: { top: shadow, glow: 0 }, lift: 0.0185 + n * 0.0002, thick: 0.0015, part: `shadow${n}`, move }]; };
    // The wall behind which they carry the figures, with three of them on sticks.
    const low = new Pile(making, 0);
    const wall = (x: number) => 0.115 + 0.012 * Math.sin(x * 9) + 0.006 * Math.sin(x * 31);
    const stones: [Ring, number][] = [];
    for (let r = 0; r < 4; r++) for (let x = -0.72 + (r % 2) * 0.03; x < 0.72;) { const w = between(d, 0.05, 0.095); const y = r * 0.03; if (y < wall(x) - 0.015) stones.push([soft(rough([[x + 0.004, y + 0.003], [x + w - 0.004, y + 0.002], [x + w - 0.003, y + 0.026], [x + 0.005, y + 0.027]], 0.002) as Spot[], 2), Math.floor(d() * 3)]); x += w; }
    low.put(1, shift(rock, -0.16), [[[-0.74, 0], [0.74, 0], ...line(20, (t) => [0.74 - 1.48 * t, wall(0.74 - 1.48 * t) - 0.006] as [number, number])]]);
    for (const n of [0, 1, 2]) low.put(2 + n * 0.1, [shift(rock, -0.03), shift(rock, 0.03), blend(rock, '#b98a66', 0.35)][n], stones.filter(([, k]) => k === n).map(([r]) => r), { thick: 0.004 });
    const puppets = new Pile(making, 0);
    const [hx, jx, mx] = [-way * 0.44, way * 0.07, way * 0.42];
    puppets.put(1, '#6b4a34', [hx, jx, mx].map((x) => box(x, 0, 0.009, 0.17))).put(2, '#c98a4c', horse(hx, 0.15, 0.088, way)).put(2, '#b8593a', jar(jx, 0.155, 0.1)).put(2.5, '#f0d9a8', [box(jx, 0.205, 0.056, 0.006), box(jx, 0.193, 0.05, 0.003)], { thick: 0.0015 }).put(2, '#d8c096', man(mx, 0.15, 0.125, -way));
    const edge = new Pile(making, 0);
    // The fire, at the back of whoever sits here: that is, nearest to us.
    const fx = -way * 0.72;
    const flame = (x: number, w: number, h: number, bend: number): Ring => soft([[x - w * 0.5, 0.03], [x - w * 0.55, 0.03 + h * 0.3], [x - w * 0.16 + bend * h * 0.3, 0.03 + h * 0.66], [x + bend * h, 0.03 + h], [x + w * 0.26 + bend * h * 0.4, 0.03 + h * 0.58], [x + w * 0.56, 0.03 + h * 0.26], [x + w * 0.46, 0.03]], 4);
    const dance = (n: number): Motion => ({ how: 'rock', far: 0.05, takes: 0.9 + n * 0.25, about: [fx, 0.03], after: n * 0.3 });
    edge.put(4, '#5a3a2c', [beam([fx - 0.12, 0.012], [fx + 0.1, 0.05], 0.026), beam([fx + 0.12, 0.012], [fx - 0.09, 0.052], 0.024), beam([fx - 0.05, 0.01], [fx + 0.14, 0.016], 0.022)]).put(4.4, '#a87850', [circle(fx + 0.1, 0.05, 0.012, 10), circle(fx - 0.09, 0.052, 0.011, 10)], { thick: 0.003 }).put(4.6, '#6f6058', [-0.17, -0.12, -0.06, 0.0, 0.07, 0.13, 0.175].map((q, n) => bush(d, fx + q, 0.004, 0.026 + (n % 2) * 0.007, 6, 0.8)));
    edge.lit([flame(fx - 0.05, 0.07, 0.12, -0.12), flame(fx, 0.1, 0.19, 0.05), flame(fx + 0.055, 0.07, 0.13, 0.12)], 1, '#e8541f', { part: 'fire', tone: { top: '#d8431a', low: '#ff8a2a', high: 0.2, glow: 1.1 }, move: dance(0), shine: { at: [fx, 0.12], wide: 1.3, much: 0.6, colour: '#ff9a45' } }).lit([flame(fx - 0.035, 0.05, 0.08, -0.05), flame(fx + 0.012, 0.066, 0.125, 0.06), flame(fx + 0.052, 0.04, 0.07, 0.05)], 2, '#ffae3a', { part: 'fire', tone: { top: '#ffae3a', glow: 1.3 }, move: dance(1) }).lit([flame(fx, 0.036, 0.065, 0.02)], 3, '#ffe9a0', { part: 'fire', tone: { top: '#ffe9a0', glow: 1.5 }, move: dance(2) });
    // On the other side a chain that lies open.
    const cx = way * 0.8;
    edge.put(3, blend(rock, night, 0.35), [bush(d, cx + way * 0.05, 0.0, 0.1, 7, 0.75), bush(d, cx - way * 0.07, 0, 0.055, 6, 0.8)]).put(3.6, blend(rock, '#d9a06a', 0.25), [bush(d, cx + way * 0.045, 0.02, 0.06, 6, 0.6)], { thick: 0.004 }).put(5, '#8f8a88', [...count(8, (n) => ({ ring: circle(cx - way * (0.05 + n * 0.024), 0.03 - n * 0.0025 + (n % 2) * 0.004, 0.0145, 12, n % 2 ? 0.45 : 0.75), holes: [circle(cx - way * (0.05 + n * 0.024), 0.03 - n * 0.0025 + (n % 2) * 0.004, 0.008, 10, n % 2 ? 0.35 : 0.7)] })), { ring: circle(cx - way * 0.26, 0.026, 0.026, 18, 0.8), holes: [circle(cx - way * 0.26, 0.026, 0.018, 16, 0.78), rect(Math.min(cx - way * 0.3, cx - way * 0.27), 0.018, Math.max(cx - way * 0.3, cx - way * 0.27), 0.034)] }]);
    // The way out: a cleft high up on the side, with the light of day, and steps that go there.
    const [ex, ey] = [way * 0.72, 0.62];
    const cleft = soft([[ex - 0.085, ey - 0.02], [ex - 0.1, ey + 0.1], [ex - 0.05, ey + 0.22], [ex + 0.01, ey + 0.27], [ex + 0.06, ey + 0.18], [ex + 0.095, ey + 0.08], [ex + 0.08, ey - 0.02]], 4);
    const day = mood.time === 'night';
    const stair = count(6, (n) => { const y = 0.14 + n * 0.084; const x = way * (0.86 - (n % 2 ? 0.03 : 0) - n * 0.022); const w = 0.17 - n * 0.012; return { x, y, w }; });
    return {
      layers: [
        stand(-0.6, [far, { shapes: [{ ring: cleft }], tone: { top: day ? mood.top : '#bfe0ee', low: day ? mood.low : '#fdf6dc', high: ey + 0.25, glow: day ? 0.7 : 1.2 }, lift: 0.008, part: 'out', shine: { at: [ex, ey + 0.12], wide: 0.9, much: 0.55, colour: day ? '#a9bcf0' : '#dff0f4' } }, ...(day ? [{ shapes: count(5, (n) => ({ ring: star(ex - 0.05 + n * 0.024, ey + 0.06 + ((n * 3) % 5) * 0.03, 0.01) })), tone: { top: '#fff0c0', glow: 1.6 }, lift: 0.0145, thick: 0.0015 } satisfies Card] : [{ shapes: [{ ring: circle(ex + way * 0.005, ey + 0.13, 0.034, 20) }], tone: { top: '#fff3b8', glow: 1.7 }, lift: 0.0145, thick: 0.003 } satisfies Card])]),
        stand(-0.5, [
          // The rock where the light of the fire falls, in rings, and the shadows on it.
          card({ ring: [[-HALF, 0], ...rough(line(24, (t) => [HALF * (2 * t - 1), 1.08 - 0.22 * Math.abs(2 * t - 1) ** 2.4] as [number, number]), 0.018), [HALF, 0]], holes: [soft(cleft.filter((_, n) => n % 4 === 0), 4)] }, lit(blend(rock, night, 0.34), 0.22), 0),
          { shapes: [{ ring: disc(0.56) }].map((s) => ({ ...s, ring: s.ring.map(([x, y]) => [way > 0 ? Math.min(x, ex - 0.13) : Math.max(x, ex + 0.13), Math.min(y, 1.0)] as const) })), tone: lit(blend(rock, warm, 0.2), 0.5), lift: 0.006, thick: 0.003 }, { shapes: [{ ring: disc(0.49) }].map((s) => ({ ...s, ring: s.ring.map(([x, y]) => [way > 0 ? Math.min(x, ex - 0.17) : Math.max(x, ex + 0.17), Math.min(y, 0.965)] as const) })), tone: lit(blend(rock, warm, 0.5), 0.75), lift: 0.0095, thick: 0.003 }, { shapes: [{ ring: disc(0.38) }], tone: lit(blend(rock, warm, 0.72), 0.95), lift: 0.013, thick: 0.003, shine: { at: [lx, ly], wide: 1.5, much: 0.35, colour: '#ffa04a' } },
          card(count(9, (n) => { const [x, y] = [lx + (n - 4) * 0.13, 0.36 + ((n * 7) % 9) * 0.06]; return { ring: rope(line(6, (t) => [Math.max(-0.9, Math.min(0.9, x + (t - 0.5) * 0.17)), y + 0.02 * Math.sin(t * 5 + n)] as [number, number]), 0.005, 0.001) }; }), lit(blend(rock, warm, 0.36), 0.7), 0.0165, { thick: 0.0015 }),
          ...cast(0, horse(-way * 0.46, 0.3, 0.42, way), -way * 0.46), ...cast(1, jar(jx, 0.33, 0.41), jx), ...cast(2, man(way * 0.41, 0.28, 0.53, -way), way * 0.41),
        ]),
        stand(-0.4, [card(stair.map(({ x, y, w }) => ({ ring: rough([[Math.max(-HALF, x - w / 2), 0], [Math.min(HALF, x + w / 2), 0], [Math.min(HALF, x + w / 2), y], [Math.max(-HALF, x - w / 2), y]], 0.004) })).filter((_, n) => n < 1), lit(blend(rock, night, 0.4), 0.12), 0), ...stair.map(({ x, y, w }, n): Card => card({ ring: rough([[x - w / 2, Math.max(0, y - 0.1)], [x + w / 2, Math.max(0, y - 0.1)], [x + w / 2 - 0.01, y], [x - w / 2 + 0.01, y]], 0.005) }, lit(blend(rock, night, 0.36 - n * 0.045), 0.1 + n * 0.05), 0.03 - n * 0.004)), card(stair.map(({ x, y, w }) => ({ ring: rect(Math.max(-HALF, x - w / 2 + 0.01), y - 0.012, Math.min(HALF, x + w / 2 - 0.01), y) })), lit(blend(rock, '#dfe6e4', 0.3), 0.4), 0.0365, { thick: 0.003 })]),
        puppets.layer(-0.27, 81, -1), low.layer(-0.24, 81, -1),
        stand(-0.08, [card(hole(0.87, 1.02, 1.17, 0), lit(blend(rock, night, 0.66), 0.05), 0), card(count(10, (n) => { const a = Math.PI * (0.06 + n * 0.098); const [x, y] = [0.9 * Math.cos(a), 1.09 * Math.sin(a) ** 0.42]; return { ring: rope(line(7, (t) => [Math.max(-0.91, Math.min(0.91, x + (t - 0.5) * 0.2)), Math.min(1.1, y - (t - 0.5) * 0.13 * Math.cos(a) + 0.008 * Math.sin(t * 9 + n))] as [number, number]), 0.007, 0.002) }; }), lit(blend(rock, night, 0.45), 0.08), 0.006, { thick: 0.003 })]),
        edge.layer(0.5),
      ],
      ground: { colour: mood.tone(blend(rock, night, 0.12)).top, far: mood.tone(blend(rock, night, 0.35), 0.2).top, drawn: 'sand', flat: [{ colour: thin('#ffb060', 0.12), shapes: [{ ring: circle(fx, 0.3, 0.62, 40, 0.6).map(([x, z]) => [Math.max(-1, x), Math.min(0.72, z)] as const) }] }, { colour: thin('#ffc078', 0.14), shapes: [{ ring: circle(fx, 0.38, 0.38, 36, 0.6).map(([x, z]) => [Math.max(-1, x), Math.min(0.72, z)] as const) }] }, { colour: thin(night, 0.28), shapes: count(20, () => ({ ring: circle(between(d, -0.88, 0.88), between(d, -0.2, 0.68), between(d, 0.008, 0.018), 8, 0.6) })) }] },
      rows: rows({ back: { z: -0.33, taken: [[-1, 1]] }, middle: { z: 0.02 }, front: { z: 0.26 }, air: { z: -0.2, on: () => 0.8 } }),
      fire: { at: [fx * 0.8, 0.35, 0.3], colour: '#ff9a4a', much: 1.7 },
      light: { dark: Math.max(0.75, mood.dark), much: mood.light.much * 0.55, behind: '#140d12' },
    };
  },
};

/* ---- A river full of ice ---- */

const frozenRiver: Place = {
  when: 'a river in the winter with blocks of ice that drift, dark water between them, bare trees and snow on both banks, a house with a light on the other side; whoever crosses it jumps from one block to the next; flight, exile, a thaw (Uncle Tom’s Cabin, Russian and Canadian novels)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const dark = '#1f4a60';
    const white = (far: number, high = 0.3) => snowy(mood, far, { high });
    const blue = (far: number, k = 0.35): Card['tone'] => { const s = snowy(mood, far); return { top: blend(s.top, '#5fa3bd', k), low: blend(s.low ?? s.top, '#3f86a6', k), high: 0.12, glow: 0.1 }; };
    const sky = heaven(making, { clouds: 3, more: [
      card(land(HALF, (x) => 0.36 + 0.06 * Math.sin(x * 2.7 + way) + 0.015 * Math.sin(x * 9)), white(0.75, 0.5), 0.04), card(treeline(d, (x) => 0.29 + 0.03 * Math.sin(x * 3 - way), 'fir', 0.06), mood.bare('#6f8a94', 0.62, { high: 0.4 }), 0.048)] });
    // The other side: a white bank, a cabin with a light, trees without leaves.
    const cabin = new Pile(making, 0.3);
    const hx = way * 0.36;
    cabin.put(2, '#7a5a48', [box(hx, 0.17, 0.17, 0.085)]).put(2.4, '#5f4438', count(4, (n) => box(hx, 0.188 + n * 0.019, 0.17, 0.004)), { thick: 0.0015 }).put(2.4, '#4a342c', [box(hx - way * 0.045, 0.17, 0.028, 0.058)]).lit([box(hx + way * 0.03, 0.2, 0.03, 0.028)], 2.8, '#ffc862', { part: 'window', tone: { top: '#ffd070', glow: 1.2 }, shine: { at: [hx + way * 0.03, 0.215], wide: 0.7, much: 0.6, colour: '#ffb95a' } }).put(3.2, '#5f4438', [box(hx + way * 0.03, 0.2, 0.003, 0.028), box(hx + way * 0.03, 0.2125, 0.03, 0.003)], { thick: 0.0015 });
    const roof: Ring = [[hx - 0.105, 0.248], [hx + 0.105, 0.248], [hx + 0.078, 0.315], [hx - 0.078, 0.315]];
    cabin.put(2, '#8a7468', [box(hx + way * 0.05, 0.3, 0.026, 0.055)]);
    cabin.chimneys.push([hx + way * 0.05, 0.36]);
    cabin.smoke(1, 0.9, '#e6e6ea');
    /** A block of ice on edge: its top white, its side blue, and under it the dark of the water. */
    const block = (x: number, y: number, w: number, h: number, far: number, lift: number, n: number): Card[] => {
      const jag = (k: number) => k * between(d, 0.7, 1.15);
      const top: Spot[] = [[-0.5, 0.42], [-0.42, 0.74], [-0.2, 0.92], [0.05, 1], [0.3, 0.86], [0.46, 0.64], [0.52, 0.38]].map(([a, b]): Spot => [x + a * w, y + jag(b) * h]);
      const more: Partial<Card> = { part: `ice${n}`, move: { how: 'rock', far: 0.02, takes: 4 + (n % 3), about: [x, y], after: n * 1.3 } };
      const front = top.map(([a, b], k): Spot => [a + w * 0.01, y + (b - y) * (0.52 + 0.1 * (k % 2))]);
      return [card({ ring: [[x - 0.5 * w, y], ...top, [x + 0.54 * w, y]] }, white(far, y + h), lift, more), card({ ring: [[x - 0.5 * w, y], ...front, [x + 0.54 * w, y]] }, blue(far), lift + 0.006, { ...more, thick: 0.005 }), card(front.slice(1, -1).map(([a, b], k) => ({ ring: rope([[a, b - 0.004], [a + (k - 2) * w * 0.02, y + h * 0.06]], 0.0045, 0.0015) })), blue(far, 0.62), lift + 0.0115, { ...more, thick: 0.0015 })];
    };
    const drifting = (z: number, list: readonly (readonly [number, number, number])[], far: number, from: number) => stand(z, list.flatMap(([x, w, h], n) => block(x, 0, w, h, far, (n % 3) * 0.004, from + n)));
    // The floes, seen from above: people stand on the large ones.
    const floe = (x: number, z: number, r: number, seed: number, grow = 1, drop = 0): Ring => count(11, (n) => { const a = (n / 11) * Math.PI * 2 + seed; const q = r * grow * (1 + 0.16 * Math.sin(n * 2.3 + seed * 5) + 0.08 * Math.sin(n * 4.1 + seed)); return [Math.max(-1, Math.min(1, x + q * 1.25 * Math.cos(a))), Math.max(-0.7, Math.min(0.72, z + drop + q * 0.62 * Math.sin(a)))] as const; });
    const floes = [[-0.5, 0.27, 0.27, 1], [0.5, 0.27, 0.27, 2.2], [0.0, 0.05, 0.19, 3.1], [-0.52, -0.06, 0.18, 4.4], [0.5, -0.08, 0.19, 5.2], [0.0, 0.42, 0.13, 0.4], [-0.84, 0.06, 0.12, 1.9], [0.86, 0.06, 0.12, 2.9], [-0.22, -0.2, 0.12, 3.7], [0.24, -0.21, 0.11, 4.9], [-0.76, -0.22, 0.12, 0.8], [0.78, -0.24, 0.13, 5.7], [0.03, -0.32, 0.1, 2.5], [-0.14, 0.24, 0.05, 1.2], [0.2, 0.22, 0.05, 2], [-0.24, 0.52, 0.05, 3], [0.24, 0.53, 0.055, 4], [-0.42, -0.34, 0.09, 5], [0.46, -0.35, 0.09, 1.5], [-0.3, 0.08, 0.035, 6], [0.28, 0.06, 0.04, 0.2]] as const;
    const topOf = snowy(mood).top;
    const water = seaOf(mood, 0, dark, -0.1);
    const trees = (list: readonly (readonly [number, number, number])[], far: number, from: number, y = 0) => list.flatMap(([x, high, w], n) => bare(making, { x, high, colour: '#6a5a58', far, n: from + n, lift: n * 0.003, y, wide: w }));
    return {
      layers: [
        sky,
        upright(-0.48, [card(land(HALF, (x) => 0.19 + 0.02 * Math.sin(x * 4 + way)), white(0.4, 0.25), 0.0), ...trees([[-way * 0.8, 0.5, 0.3], [-way * 0.52, 0.42, 0.26], [way * 0.74, 0.46, 0.3], [-way * 0.2, 0.3, 0.2]], 0.36, 0, 0.16), ...cabin.layer(0).cards.map((c) => ({ ...c, lift: (c.lift ?? 0) + 0.012 })), card({ ring: roof }, white(0.2, 0.34), 0.055), card(land(HALF, (x) => 0.155 + 0.016 * Math.sin(x * 5 - way)), white(0.32, 0.2), 0.03), card(land(HALF, (x) => 0.075 + 0.012 * Math.sin(x * 9)), { ...mood.bare('#6f8a98', 0.3) }, 0.062, { thick: 0.004 }), card(count(24, (n): Outline => { const x = -0.9 + n * 0.078; return { ring: [[x - 0.012, 0.085], [x + 0.012, 0.085], [x + 0.002, 0.085 - between(d, 0.02, 0.05)]] }; }), white(0.25, 0.1), 0.067, { thick: 0.003 })]),
        drifting(-0.36, [[-0.7, 0.26, 0.07], [-0.3, 0.2, 0.055], [0.08, 0.24, 0.07], [0.5, 0.22, 0.06], [0.82, 0.18, 0.07]], 0.24, 10),
        drifting(-0.2, [[-0.86, 0.2, 0.09], [-0.16, 0.19, 0.075], [0.3, 0.17, 0.06], [0.84, 0.22, 0.1]], 0.12, 16),
        drifting(-0.02, [[-0.82, 0.24, 0.11], [0.03, 0.17, 0.06], [0.84, 0.2, 0.09]], 0.05, 22),
        // This side: snow, a leaning tree, reeds with ice on them, prints that end at the edge.
        upright(0.5, [...trees([[-way * 0.86, 0.62, 0.36]], 0, 30), card(count(16, (n) => { const x = way * (0.62 + n * 0.018); return { ring: rope([[x, 0.03], [x + between(d, -0.01, 0.01), 0.1], [x + between(d, -0.03, 0.03), between(d, 0.13, 0.2)]], 0.008, 0.003) }; }), mood.bare('#a88a5c', 0), 0.004, { move: sway(way * 0.75, 1, 0.01) }), card(count(7, (n) => { const x = way * (0.63 + n * 0.042); return { ring: circle(x + between(d, -0.012, 0.012), between(d, 0.14, 0.18), 0.0085, 9, 3) }; }), mood.bare('#7a5236', 0), 0.0105, { move: sway(way * 0.75, 1, 0.01) }), card(banks(d, 0.1, 0.42, 0), white(0, 0.12), 0.02), card(banks(d, 0.05, 0.46, 0), white(0.02, 0.09), 0.028)]),
      ],
      ground: { colour: water, far: seaOf(mood, 0.3, dark), drawn: 'waves', snowed: true, flat: [
        { colour: thin(seaOf(mood, 0.5, dark), 0.5), shapes: ripples(d, '', 22, 0.07).shapes }, { colour: blue(0, 0.5).low!, shapes: floes.map(([x, z, r, s]) => ({ ring: floe(x, z, r, s, 1.03, 0.028) })) }, { colour: blue(0, 0.16).top, shapes: floes.map(([x, z, r, s]) => ({ ring: floe(x, z, r, s, 1.02, 0.006) })) }, { colour: topOf, shapes: floes.map(([x, z, r, s]) => ({ ring: floe(x, z, r, s, 0.93, -0.004) })) },
        { colour: thin(blue(0, 0.5).top, 0.5), shapes: floes.slice(0, 5).flatMap(([x, z, r], n) => [{ ring: rope([[x - r * 0.6, z + r * 0.12], [x - r * 0.1, z - r * 0.05], [x + r * 0.2, z + r * 0.14], [x + r * 0.7, z + 0.01]], 0.006, 0.002) }, { ring: rope([[x + r * 0.2, z + r * 0.14], [x + r * 0.1 * (n % 2 ? 1 : -1), z + r * 0.42]], 0.005, 0.002) }]) }] },
      rows: natureRows({ back: { z: -0.3, on: () => 0.02, far: 0.24 }, middle: { z: 0.02 }, air: { on: () => 0.86 } }),
      fire: glow(mood, hx, 0.3, -0.3, 0.3),
      falls: mood.falls,
    };
  },
};
/* ---- The ice garden ---- */

const iceGarden = room('a garden of ice in a striped tent: trees, roses and an arch of white ice, hedges like sugar, a fountain that froze as it fell, a cold glow, snow that comes from nowhere; a circus at night, a gift from a magician, a winter that never ends (The Night Circus, The Snow Queen)', (k) => {
  const { d, card, glows } = k;
  const [white, pale, blue, deep] = ['#f7fbfc', '#d6e8f0', '#a6cbdd', '#6f9fba'];
  const ice = (colour: string, shapes: readonly (Ring | Outline)[], lift: number, far = 0, glow = 0.42, more: Partial<Card> & { high?: number } = {}): Card => { const c = card(colour, shapes, lift, far, more); return { ...c, tone: { ...c.tone, low: blend(colour, deep, 0.28), high: 0.7, glow } }; };
  const roof = (x: number) => 0.66 + 0.56 * Math.max(0, 1 - Math.abs(x) / HALF) ** 0.82;
  const cloth: Ring = [[-HALF, 0], [HALF, 0], ...line(30, (t) => [HALF * (1 - 2 * t), roof(HALF * (1 - 2 * t))] as [number, number])];
  const stripes = count(13, (n) => n).filter((n) => n % 2).map((n): Ring => { const [a, b] = [n, n + 1].map((m) => -1 + (2 * m) / 13); const edge = (u: number, t: number): [number, number] => { const x = u * HALF * (1 - Math.max(0, t - 0.52) * 2.0); return [x, t * (t < 0.52 ? roof(x) / 0.52 * 0.52 : roof(x)) * 0.985]; }; return [...line(14, (t) => edge(a, t)), ...line(14, (t) => edge(b, 1 - t))]; });
  /** A tree of ice: boughs that fork, and on them leaves thin as glass. */
  const tree = (x: number, high: number, far: number, lift: number, n: number): Card[] => {
    const all = boughs(d, x, 0, high * 0.36, Math.PI / 2 + between(d, -0.06, 0.06), high * 0.09, 4, 0.52);
    const tips = all.filter((b) => b.wide < high * 0.03);
    const more: Partial<Card> = { part: `icetree${n}` };
    const at = (p: readonly [number, number]): Spot => [Math.max(-0.95, Math.min(0.95, p[0])), p[1]];
    return [
      ice(blue, all.map((b) => rope([at(b.from), at(b.to)], b.wide, b.end)), lift, far, 0.3, more), ice(white, all.filter((b) => b.wide > high * 0.012).map((b) => rope([at(b.from), at(b.to)].map(([a, c]) => [a - b.wide * 0.18, c] as const), b.wide * 0.4, b.end * 0.36)), lift + 0.006, far, 0.5, { ...more, thick: 0.003 }),
      ice(pale, tips.flatMap((b, m) => count(m % 2 ? 2 : 3, (q) => leaf(at(b.to)[0] + between(d, -0.02, 0.02), b.to[1] + between(d, -0.02, 0.02), high * between(d, 0.055, 0.085), between(d, 0, 6.28) + q))), lift + 0.0105, far, 0.45, { ...more, thick: 0.004 }), ice(white, tips.flatMap((b) => [leaf(at(b.to)[0], b.to[1], high * 0.06, between(d, 0.4, 2.7)), circle(at(b.to)[0] + between(d, -0.015, 0.015), b.to[1] - high * 0.03, high * 0.007, 6, 1.6)]), lift + 0.0145, far, 0.7, { ...more, thick: 0.003 }),
    ];
  };
  /** A rose, petal in petal. */
  const rose = (x: number, y: number, r: number): [Ring[], Ring[], Ring[]] => [[count(15, (n) => { const a = (n / 15) * Math.PI * 2; const q = r * (0.86 + 0.14 * Math.abs(Math.cos(a * 2.5))); return [x + q * Math.cos(a), y + q * Math.sin(a)] as const; })], [count(12, (n) => { const a = (n / 12) * Math.PI * 2 + 0.5; const q = r * 0.68 * (0.86 + 0.14 * Math.abs(Math.cos(a * 2))); return [x + q * Math.cos(a), y + q * Math.sin(a)] as const; })], [rope(line(15, (t) => { const a = t * 9.4; const q = r * 0.54 * (1 - t * 0.86); return [x + q * Math.cos(a), y + q * Math.sin(a)] as [number, number]; }), r * 0.13, r * 0.08), rope(line(6, (t) => [x + r * 0.8 * Math.cos(3.4 + t * 1.6), y + r * 0.8 * Math.sin(3.4 + t * 1.6)] as [number, number]), r * 0.09, r * 0.03), rope(line(6, (t) => [x + r * 0.8 * Math.cos(0.4 + t * 1.5), y + r * 0.8 * Math.sin(0.4 + t * 1.5)] as [number, number]), r * 0.09, r * 0.03)]];
  const roses = (all: readonly Spot[], r: number, lift: number, far: number, part: string): Card[] => { const cut = all.map(([x, y]) => rose(x, y, r * between(d, 0.85, 1.15))); return [ice(blue, cut.flatMap((c) => c[0]), lift, far, 0.4, { part }), ice(white, cut.flatMap((c) => c[1]), lift + 0.006, far, 0.65, { part, thick: 0.004 }), ice(deep, cut.flatMap((c) => c[2]), lift + 0.0105, far, 0.2, { part, thick: 0.0015 })]; };
  const thorn = (spots: readonly Spot[], long: number) => spots.flatMap(([x, y]) => count(3, (n) => leaf(x, y, long, 0.7 + n * 2.1 + between(d, -0.4, 0.4))));
  // The arch: two pillars and a round, wound about with roses.
  const [ar, ay] = [0.24, 0.44];
  const bow = (r: number): [number, number][] => [[-r, 0], [-r, ay], ...line(20, (t) => [-r * Math.cos(t * Math.PI), ay + r * 0.98 * Math.sin(t * Math.PI)] as [number, number]), [r, 0]];
  const onBow = count(15, (n): Spot => { const t = n / 14; const g = t * 2.1 - 0.55; return g < 0 ? [-ar - 0.004, ay * (1 + g / 0.55) + 0.03] : g > 1 ? [ar + 0.004, ay * (1 - (g - 1) / 0.55) + 0.03] : [-ar * Math.cos(g * Math.PI), ay + ar * Math.sin(g * Math.PI)]; });
  const hedge = (a: number, b: number, h: number): Ring => [[a, 0], [b, 0], [b, h], ...line(18, (t) => [mix(b, a, t), h + 0.008 * Math.sin(t * 40)] as [number, number]), [a, h]];
  const lights = count(9, (n) => { const x = -0.72 + n * 0.18; return [x, roof(x) - 0.12 - (n % 2) * 0.09, roof(x)] as const; });
  return {
    layers: [
      stand(-0.6, [card('#2c3148', [cloth], 0, 0.1, { high: 1.1 }), card('#c9d2de', stripes, 0.006, 0.12, { high: 1.1 }), card('#1f2236', count(26, (n): Ring => { const x = -0.9 + n * 0.072; return [[x - 0.036, roof(x - 0.036) - 0.0], [Math.min(HALF, x + 0.036), roof(x + 0.036)], [x, roof(x) - 0.05]]; }).map((r) => r.map(([a, b]) => [Math.max(-HALF, Math.min(HALF, a)), b] as const)), 0.0125, 0.08, { high: 1.2 }),
        card('#8f9ab0', lights.map(([x, y, t]) => rect(x - 0.0015, y, x + 0.0015, t)), 0.014, 0.1, { thick: 0.0015 }), glows('#e6f6ff', lights.map(([x, y]) => star(x, y, 0.026, 6, 0.42)), 0.018, [0, 0.92, 1.3, 0.4, '#bfe4ff'], { always: true, thick: 0.004, tone: { top: '#eefaff', glow: 1.2 } })]),
      stand(-0.48, [...tree(-0.66, 0.8, 0.12, 0, 0), ...tree(0.68, 0.72, 0.12, 0.0003, 1), ...tree(-0.27, 0.56, 0.18, 0.0006, 2), ...tree(0.3, 0.6, 0.18, 0.0009, 3)]),
      stand(-0.36, [
        // Clipped hedges, and over the path the arch.
        ice(blue, [hedge(-HALF, -0.31, 0.2), hedge(0.31, HALF, 0.2)], 0, 0.06, 0.28), ice(pale, [-1, 1].flatMap((q) => count(40, (n) => leaf(q * (0.33 + (n % 14) * 0.043), 0.025 + Math.floor(n / 14) * 0.06 + between(d, 0, 0.03), 0.032, between(d, 0, 6.28)))), 0.006, 0.05, 0.42, { thick: 0.003 }), ice(white, [-1, 1].flatMap((q) => [rope(line(20, (t) => [q * mix(0.31, HALF, t), 0.2 + 0.006 * Math.sin(t * 38)] as [number, number]), 0.022), circle(q * 0.345, 0.235, 0.04, 20)]), 0.0095, 0.05, 0.6, { thick: 0.004 }),
        ice(pale, [{ ring: [...bow(ar + 0.045), [ar + 0.045 - 0.018, 0], ...[...bow(ar + 0.027)].reverse(), [-ar - 0.027, 0]] as Ring }, { ring: [...bow(ar - 0.027), ...[...bow(ar - 0.045)].reverse()] as Ring }, ...count(27, (n) => { const t = n / 26; const g = t * 2.1 - 0.55; const p = (r: number): Spot => (g < 0 ? [-r, ay * (1 + g / 0.55)] : g > 1 ? [r, ay * (1 - (g - 1) / 0.55)] : [-r * Math.cos(g * Math.PI), ay + r * 0.98 * Math.sin(g * Math.PI)]); return beam(p(ar - 0.035), p(ar + 0.036), 0.0065); })], 0.012, 0.03, 0.45, { part: 'arch', high: 0.9 }),
        ice(deep, [rope(onBow.flatMap(([x, y], n): Spot[] => [[x + (n % 2 ? 0.03 : -0.03), y]]), 0.007)], 0.0185, 0.03, 0.2, { part: 'arch', thick: 0.003 }), ice(blue, thorn(onBow, 0.045), 0.0205, 0.03, 0.4, { part: 'arch', thick: 0.004 }), ...roses(onBow.filter((_, n) => n % 2 === 0), 0.032, 0.0255, 0.02, 'arch'),
        ice(white, [turned(0, ay + ar + 0.036, [[0.02, 0], [0.012, 0.012], [0.026, 0.034], [0.006, 0.06], [0.001, 0.1]], 1, 3)], 0.0255, 0.02, 0.6, { part: 'arch' }),
      ]),
      stand(-0.22, [
        // The fountain, that froze as it fell.
        ice(deep, [turned(0, 0, [[0.15, 0], [0.16, 0.025], [0.15, 0.05]], 1, 2)], 0, 0.03, 0.2, { part: 'fountain' }), ice(pale, [box(0, 0.042, 0.33, 0.014), turned(0, 0.05, [[0.03, 0], [0.018, 0.03], [0.018, 0.09], [0.075, 0.115], [0.08, 0.125]], 1, 3), turned(0, 0.17, [[0.014, 0], [0.012, 0.04], [0.042, 0.058], [0.045, 0.066]], 1, 3)], 0.006, 0.02, 0.45, { part: 'fountain' }),
        ice(white, [...count(9, (n): Ring => { const x = (n - 4) * 0.0185; return [[x - 0.006, 0.17], [x + 0.006, 0.17], [x + 0.001, 0.17 - between(d, 0.03, 0.085)]]; }), ...count(5, (n): Ring => { const x = (n - 2) * 0.019; return [[x - 0.005, 0.234], [x + 0.005, 0.234], [x, 0.234 - between(d, 0.02, 0.05)]]; }), ...[-0.055, -0.03, 0, 0.03, 0.055].map((q) => rope(line(8, (t) => [q * 1.0 * Math.sin((t * Math.PI) / 2) * 1.3, 0.236 + 0.085 * Math.sin(t * 2.5) * (1 - Math.abs(q) * 5)] as [number, number]), 0.007, 0.003))], 0.0125, 0.02, 0.75, { part: 'fountain', thick: 0.004 }),
        // Bushes of roses on both sides.
        ...[-1, 1].flatMap((q, n) => { const all = count(9, (m): Spot => [q * (0.72 + 0.075 * ((m % 3) - 1) * 1.6 + between(d, -0.012, 0.012)), 0.09 + Math.floor(m / 3) * 0.085 + between(d, -0.012, 0.012)]); return [ice(deep, all.map(([x, y]) => rope([[q * 0.72 + (x - q * 0.72) * 0.3, 0], [x * 0.7 + q * 0.72 * 0.3, y * 0.6], [x, y]], 0.008, 0.005)), 0.001 + n * 0.0003, 0.02, 0.2, { part: `bush${n}` }), ice(blue, thorn([...all, ...all.map(([x, y]): Spot => [mix(q * 0.72, x, 0.6), y * 0.62])], 0.058), 0.0075 + n * 0.0003, 0.02, 0.36, { part: `bush${n}`, thick: 0.004 }), ...roses(all, 0.038, 0.013 + n * 0.0003, 0.01, `bush${n}`)]; }),
      ]),
      stand(0.44, [
        // Crystals that grow out of the snow, and a rose that somebody could pick.
        ...[-1, 1].flatMap((q, n) => { const x = q * 0.82; const pts = ([[-0.09, 0.09, -0.02], [-0.045, 0.16, -0.012], [0.0, 0.11, 0.004], [0.045, 0.19, 0.012], [0.09, 0.1, 0.026]] as const).map(([u, h, l]) => ({ u: x + q * u, h, l: q * l })); return [ice(blue, pts.map(({ u, h, l }): Ring => [[u - 0.02, 0], [u - 0.02 + l * 0.8, h * 0.78], [u + l, h], [u + 0.02 + l * 0.8, h * 0.74], [u + 0.02, 0]]), n * 0.0003, 0, 0.35, { part: `crystal${n}` }), ice(white, pts.map(({ u, h, l }): Ring => [[u - 0.02, 0], [u - 0.02 + l * 0.8, h * 0.78], [u + l, h], [u - 0.004 + l * 0.8, h * 0.72], [u - 0.003, 0]]), 0.006 + n * 0.0003, 0, 0.6, { part: `crystal${n}`, thick: 0.004 })]; }),
        ice(deep, [rope([[-0.64, 0], [-0.632, 0.06], [-0.64, 0.13]], 0.007)], 0.002, 0, 0.25, { part: 'rose' }), ice(blue, [leaf(-0.635, 0.05, 0.05, 0.6), leaf(-0.635, 0.07, 0.045, 2.6)], 0.0055, 0, 0.4, { part: 'rose' }), ...roses([[-0.64, 0.145]], 0.032, 0.0105, 0, 'rose'),
        ice(white, [[[-HALF, 0], [-0.5, 0], ...line(10, (t) => [mix(-0.52, -HALF, t), 0.012 + 0.018 * Math.sin(t * 3.1) + 0.004 * Math.sin(t * 17)] as [number, number])], [[0.5, 0], [HALF, 0], ...line(10, (t) => [mix(HALF, 0.52, t), 0.012 + 0.018 * Math.sin((1 - t) * 3.1) + 0.004 * Math.sin(t * 17)] as [number, number])]], 0.0245, 0, 0.5),
      ]),
    ],
    ground: { ...k.ground('#dfeaf1', 'flags', { accent: '#cbdde8', on: [k.laid('#b3d0df', [[[-0.13, -0.5], [0.13, -0.5], [0.34, 0.7], [-0.34, 0.7]]]), k.laid('#e9f3f7', count(13, (n) => { const z = -0.46 + n * 0.09; const w = 0.12 + (z + 0.5) * 0.17; return circle((n % 2 ? 1 : -1) * w * 0.38, z, w * 0.42, 9, 0.5); })), k.laid('#ffffffb0', count(34, (n) => star(between(d, -0.9, 0.9), -0.45 + n * 0.033, between(d, 0.008, 0.018), 6, 0.35)))] }) },
    rows: { ...k.rows(0.66, 0.78), back: k.row(-0.28, 0.06, 0.22, [[-1, 1]]), middle: k.row(-0.04, 0.04, 0.3, [[-1, -0.56], [-0.18, 0.18], [0.56, 1]]) },
    falls: 'snow',
    fire: k.burning([0, 0.6, 0.05], 0.8, '#bfe2ff'),
    light: { dark: 0.55, behind: '#10172a' },
  };
});

/* ---- The wrong end of town ---- */

const poorSuburb: Place = {
  when: 'a poor suburb: small houses of brick under rusty iron, a fence that falls over, the wreck of a car on bricks, television aerials, dry grass, an old refrigerator in the yard, mine dumps and a tall mast behind; poor whites in Johannesburg, a township street, a family that quarrels, politics at the gate (Triomf, Fugard); for tidy gardens take "suburb"',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const snow = mood.weather === 'snow';
    const dry = pick(d, ['#cfae66', '#c9a35c', '#d4b878']);
    const soil = '#c08a5c';
    // Mine dumps, flat and yellow, the mast on its hill, wires from pole to pole.
    const far = new Pile(making, 0.52);
    const dump = (x: number, w: number, h: number): Ring => [[x - w / 2, 0.1], [x - w * 0.36, 0.2 + h], [x - w * 0.1, 0.208 + h], [x + w * 0.3, 0.2 + h * 0.96], [x + w / 2, 0.1]];
    far.put(1, '#dcc48a', [dump(-way * 0.5, 0.62, 0.17), dump(way * 0.12, 0.4, 0.11)]).put(1.5, '#b99a64', [-0.7, -0.62, -0.52, -0.42, -0.34].map((x) => rope([[way * x, 0.36], [way * x + 0.012, 0.29], [way * x - 0.004, 0.2]], 0.008, 0.003)), { thick: 0.003 });
    const mx = way * 0.56;
    far.put(1, '#8a8f6a', [land(HALF, (x) => 0.16 + 0.17 * Math.max(0, 1 - Math.abs(x - mx) / 0.42) ** 1.2)]).put(2, '#a8a4a0', [lathe(mx, 0.3, [[0.024, 0], [0.014, 0.28], [0.03, 0.3], [0.034, 0.345], [0.024, 0.36], [0.012, 0.365], [0.009, 0.45], [0.003, 0.455], [0.002, 0.58]])]).put(2.5, '#6f7480', [box(mx, 0.607, 0.064, 0.012), box(mx, 0.63, 0.064, 0.006), ...count(4, (n) => box(mx, 0.36 + n * 0.055, 0.03, 0.004))], { thick: 0.003 }).lit([circle(mx, 0.86, 0.007, 8)], 3, '#ff5a45', { part: 'beacon', ...(far.night && { tone: { top: '#ff5a45', glow: 1.4 } }) });
    const homes = new Pile(making, 0.3);
    street(homes, { ...POOR, tops: ['eaves'] }, -HALF, HALF, { floors: [1, 1], floor: 0.105, wide: [0.15, 0.2], gap: 0.035, y: () => 0.14, shop: false, chimney: true, fine: false });
    homes.put(7, '#6b5a4c', [-0.82, -0.28, 0.27, 0.8].flatMap((x) => [box(x, 0.12, 0.011, 0.42), box(x, 0.505, 0.075, 0.009)])).put(7.4, '#4a4650', [-0.82, -0.28, 0.27].flatMap((x) => both.map((k) => rope(sag([x + k * 0.034, 0.517], [x + 0.545 + k * 0.034, 0.517], 0.03), 0.0025))), { thick: 0.0015 });
    // Two little houses, each the same as all the others, and each worn in its own way.
    const main = new Pile(making, 0.16);
    const iron = main.open('#9a6a52', 0.7);
    const cottage = (x: number, w: number, k: number, brick: string, worse: boolean) => {
      const [h, half] = [0.225, w / 2];
      const door = x - k * w * 0.08;
      const holes = [box(x - k * w * 0.32, 0.085, w * 0.2, 0.085), box(x + k * w * 0.27, 0.085, w * 0.26, 0.085)];
      main.put(0, GLASS, holes).lit(holes.filter((_, n) => !worse || n), 1, '#ffc877');
      main.put(2, brick, [{ ring: box(x, 0, w, h), holes: [...holes, box(door, 0.02, w * 0.14, 0.15)] }]).put(2.4, shift(brick, -0.07), count(9 * 13, (n) => { const [c, r] = [n % 13, Math.floor(n / 13)]; const u = x - half + (c + (r % 2) * 0.5) * (w / 13) + 0.004; return box(Math.min(u, x + half - 0.012), 0.008 + r * 0.0245, w / 13 - 0.007, 0.0045); }).filter(([[a, b], [c]]) => !holes.some((o) => c > o[0][0] - 0.006 && a < o[1][0] + 0.006 && b > o[0][1] - 0.01 && b < o[2][1] + 0.006) && (c < door - w * 0.09 || a > door + w * 0.09)), { thick: 0.0015 });
      // Plaster that came off, and a crack.
      main.put(2.8, '#e2d3b4', [soft([[x - k * w * 0.49, 0.15], [x - k * w * 0.44, 0.215], [x - k * w * 0.2, 0.222], [x + k * w * 0.02, 0.215], [x - k * w * 0.02, 0.185], [x - k * w * 0.24, 0.19], [x - k * w * 0.4, 0.178]], 3), box(x, 0, w, 0.024)], { thick: 0.003 }).put(3, '#4a3832', [rope([[x + k * w * 0.1, 0.22], [x + k * w * 0.13, 0.18], [x + k * w * 0.105, 0.14], [x + k * w * 0.125, 0.1]], 0.004, 0.0015)], { thick: 0.0015 });
      main.put(3, worse ? '#5f7f86' : '#7a4a3a', [box(door, 0.02, w * 0.14, 0.15)]).put(3.4, shift(worse ? '#5f7f86' : '#7a4a3a', 0.08), [0.035, 0.1].flatMap((y) => both.map((q) => box(door + q * w * 0.031, y, w * 0.046, 0.052))), { thick: 0.003 }).put(3.8, '#d3a13a', [circle(door + k * w * 0.05, 0.092, 0.004, 7)], { thick: 0.0015 }).put(3, '#a59a8c', [box(door, 0, w * 0.2, 0.012), box(door, 0.012, w * 0.17, 0.01)]);
      for (const [n, r] of holes.entries()) { const [cx, ww] = [(r[0][0] + r[1][0]) / 2, r[1][0] - r[0][0]]; main.put(3, '#e9dcc2', [{ ring: box(cx, 0.08, ww + 0.016, 0.097), holes: [r] }, box(cx, 0.072, ww + 0.03, 0.01), box(cx, 0.085, 0.005, 0.085), box(cx, 0.127, ww, 0.004)]); if (worse && !n) main.put(3.6, '#a87a50', [beam([cx - ww * 0.62, 0.095], [cx + ww * 0.62, 0.155], 0.021), beam([cx - ww * 0.62, 0.15], [cx + ww * 0.6, 0.108], 0.021)]); else main.put(1.6, n ? '#d8a06a' : '#c97a7a', both.map((q): Ring => [[cx + q * ww * 0.5, 0.085], [cx + q * ww * 0.24, 0.085], [cx + q * ww * 0.3, 0.125], [cx + q * ww * 0.18, 0.17], [cx + q * ww * 0.5, 0.17]])); }
      // The roof: sheets of iron, with rust, and stones and a tyre that keep it down.
      const eaves = (u: number, t: number): Spot => [x + u * mix(half + 0.03, half * 0.8, t), h - 0.008 + 0.105 * t];
      main.put(4, iron, [[eaves(-1, 0), eaves(1, 0), eaves(1, 1), eaves(-1, 1)]]).put(4.4, shift(iron, 0.07), count(19, (n) => beam(eaves((n - 9) / 9.3, 0.03), eaves((n - 9) / 9.3, 0.97), 0.005)), { thick: 0.003 }).put(4.6, blend(iron, '#b5552f', 0.6), [[eaves(-0.5, 0.1), eaves(-0.27, 0.06), eaves(-0.26, 0.5), eaves(-0.42, 0.62)], [eaves(0.42, 0.45), eaves(0.62, 0.4), eaves(0.6, 0.95), eaves(0.47, 0.96)]], { thick: 0.0015 }).put(5, shift(iron, -0.09), [beam(eaves(-1, 0), eaves(1, 0), 0.011), beam(eaves(-0.99, 1), eaves(0.99, 1), 0.013)]);
      main.put(5.4, '#3f3a40', [{ ring: circle(x - k * w * 0.18, h + 0.055, 0.03, 20, 0.55), holes: [circle(x - k * w * 0.18, h + 0.055, 0.016, 16, 0.5)] }]).put(3.6, shift(brick, -0.05), [box(x + k * w * 0.3, h + 0.05, 0.045, 0.105)]).put(3.9, '#a59a8c', [box(x + k * w * 0.3, h + 0.15, 0.056, 0.012)]);
      main.chimneys.push([x + k * w * 0.3, h + 0.17]);
      // The aerial, that somebody bends every evening.
      const [ax, lean] = [x - k * w * 0.36, k * 0.022];
      main.put(3.5, '#6f747c', [beam([ax, h + 0.03], [ax + lean, h + 0.29], 0.006), beam([ax + lean - 0.075, h + 0.262], [ax + lean + 0.07, h + 0.283], 0.0048), ...count(6, (n) => { const t = n / 5; const [u, v] = [ax + lean - 0.07 + 0.13 * t, h + 0.263 + 0.019 * t]; const r = 0.032 - 0.0035 * n; return beam([u - 0.004, v - r], [u + 0.004, v + r], 0.0035); }), beam([ax, h + 0.2], [ax - 0.05, h + 0.06], 0.0018), beam([ax + lean * 0.7, h + 0.2], [ax + 0.055, h + 0.06], 0.0018)]);
    };
    cottage(-way * 0.62, 0.52, way, '#b5694a', true);
    cottage(way * 0.63, 0.5, -way, '#a65c44', false);
    main.smoke(1, 0.8, '#d9d0c4');
    washing(main, [-way * 0.32, 0.23], [way * 0.34, 0.22], 0.03, 0.07, 6);
    main.put(5, '#7a6452', [box(-way * 0.33, 0, 0.011, 0.24), box(way * 0.35, 0, 0.011, 0.23)]);
    // The fence: slabs between posts, some fallen, some leaning.
    const fence = new Pile(making, 0.09);
    const grey = '#b5aa98';
    const lean = [0, 0.05, 0, 0.32, -0.04, 0, 0.02, 0.1, 0, 0, -0.06, 0];
    for (let n = 0; n < 12; n++) { const x = -0.86 + n * 0.156; if (Math.abs(x) < 0.17 || (n === 9)) continue; const a = lean[n]; const at = (u: number, v: number): Spot => [x + u * Math.cos(a) + v * Math.sin(a), Math.max(0, v * Math.cos(a) - u * Math.sin(a) * 0.9 + (a > 0.2 ? 0.02 : 0))]; const slab = (v: number, h: number): Ring => [at(-0.07, v), at(0.07, v), at(0.07, v + h), at(-0.07, v + h)]; fence.put(2, n % 3 ? grey : shift(grey, -0.05), n === 5 ? [slab(0.004, 0.034)] : [slab(0.004, 0.034), slab(0.041, 0.034), ...(n % 4 === 2 ? [] : [slab(0.078, 0.034)])]).put(2.6, shift(grey, 0.07), [[at(-0.079, 0), at(-0.062, 0), at(-0.062, 0.125), at(-0.079, 0.125)]]); }
    fence.put(1, dry, count(40, (n) => { const x = -0.9 + n * 0.0465; return rope([[x, 0], [x + between(d, -0.01, 0.01), 0.05], [x + between(d, -0.03, 0.03), between(d, 0.07, 0.13)]], 0.008, 0.002); }));
    fence.put(4, '#5f646c', [beam([-0.17, 0], [-0.17, 0.14], 0.012), beam([0.17, 0], [0.17, 0.14], 0.012), ...count(5, (n) => beam([-0.155 + n * 0.014 + 0.0, 0.02], [-0.21 + n * 0.012 + 0.03 * n, 0.12], 0.0035)), beam([-0.16, 0.12], [-0.06, 0.128], 0.005), beam([-0.16, 0.02], [-0.09, 0.02], 0.005)]);
    // The wreck: round as a beetle, without wheels, on its bricks, one door in another colour.
    const near = new Pile(making, 0.05);
    const [cx, s] = [way * 0.62, 0.52];
    const c = (all: readonly Spot[]): Ring => all.map(([u, v]) => [cx - way * u * s, v * s]);
    const car = '#7f9a94';
    near.put(2, '#a8583c', [[-0.33, 0], [-0.24, 0], [0.24, 0], [0.33, 0], [-0.285, 0.046], [0.285, 0.046]].map(([u, v]) => c([[u - 0.043, v], [u + 0.043, v], [u + 0.043, v + 0.04], [u - 0.043, v + 0.04]])), { part: 'wreck' }).put(2.6, '#352f32', [c([[-0.42, 0.1], [0.42, 0.1], [0.38, 0.17], [-0.38, 0.17]]), c(line(12, (t): [number, number] => [-0.285 + 0.095 * Math.cos(t * Math.PI), 0.12 + 0.1 * Math.sin(t * Math.PI)])), c(line(12, (t): [number, number] => [0.285 + 0.095 * Math.cos(t * Math.PI), 0.12 + 0.1 * Math.sin(t * Math.PI)]))], { part: 'wreck' });
    const windows = [c(soft([[-0.2, 0.33], [-0.165, 0.43], [-0.02, 0.465], [-0.02, 0.33]], 3) as Spot[]), c(soft([[0.02, 0.33], [0.02, 0.465], [0.13, 0.44], [0.205, 0.35], [0.2, 0.33]], 3) as Spot[])];
    near.put(3, car, [{ ring: c([...soft([[-0.5, 0.15], [-0.49, 0.24], [-0.4, 0.31], [-0.27, 0.35], [-0.2, 0.46], [-0.08, 0.51], [0.08, 0.5], [0.2, 0.44], [0.32, 0.34], [0.43, 0.24], [0.47, 0.15]], 4).filter(([, v]) => v >= 0.14), [0.4, 0.13], ...line(12, (t): [number, number] => [0.285 + 0.105 * Math.cos(t * Math.PI), 0.12 + 0.115 * Math.sin(t * Math.PI)]), ...line(12, (t): [number, number] => [-0.285 + 0.105 * Math.cos(t * Math.PI), 0.12 + 0.115 * Math.sin(t * Math.PI)]), [-0.43, 0.13]]), holes: windows }], { part: 'wreck' }).put(1.2, '#4a4a52', windows.map((r) => r), { part: 'wreck' }).put(1.6, '#8a5a48', [c([[-0.1, 0.33], [-0.11, 0.4], [-0.06, 0.41], [-0.05, 0.33]]), c([[0.05, 0.33], [0.05, 0.39], [0.1, 0.4], [0.11, 0.33]])], { part: 'wreck' });
    near.put(3.5, '#b5694a', [c([[-0.165, 0.16], [0.02, 0.16], [0.02, 0.325], [-0.185, 0.325], [-0.19, 0.24]])], { part: 'wreck', thick: 0.004 }).put(3.5, shift(car, 0.09), [c(line(14, (t): [number, number] => [-0.285 + 0.13 * Math.cos(t * Math.PI), 0.12 + 0.145 * Math.sin(t * Math.PI)]).concat(line(14, (t): [number, number] => [-0.285 + 0.108 * Math.cos((1 - t) * Math.PI), 0.12 + 0.118 * Math.sin((1 - t) * Math.PI)]))), c(line(14, (t): [number, number] => [0.285 + 0.13 * Math.cos(t * Math.PI), 0.12 + 0.145 * Math.sin(t * Math.PI)]).concat(line(14, (t): [number, number] => [0.285 + 0.108 * Math.cos((1 - t) * Math.PI), 0.12 + 0.118 * Math.sin((1 - t) * Math.PI)]))), c([[-0.15, 0.135], [0.15, 0.135], [0.15, 0.155], [-0.15, 0.155]])], { part: 'wreck' }).put(4, '#b5552f', [c(soft([[0.06, 0.2], [0.09, 0.27], [0.14, 0.26], [0.15, 0.19], [0.1, 0.175]], 3) as Spot[]), c(soft([[-0.44, 0.2], [-0.42, 0.25], [-0.38, 0.24], [-0.39, 0.19]], 3) as Spot[]), c(soft([[0.24, 0.37], [0.27, 0.345], [0.32, 0.31], [0.28, 0.31]], 3) as Spot[])], { part: 'wreck', thick: 0.0015 }).put(4, '#d3d6d2', [c([[-0.52, 0.135], [-0.42, 0.135], [-0.42, 0.155], [-0.52, 0.16]]), c([[-0.13, 0.27], [-0.08, 0.27], [-0.08, 0.28], [-0.13, 0.28]])], { part: 'wreck', thick: 0.003 }).put(4.2, '#8f8a80', [circle(...(c([[-0.44, 0.235]])[0] as [number, number]), 0.03 * s, 14, 1.15)], { part: 'wreck', thick: 0.003 });
    near.put(5, dry, count(22, (n) => { const x = cx + (n - 11) * 0.022; return rope([[x, 0], [x + between(d, -0.006, 0.006), 0.03], [x + between(d, -0.02, 0.02), between(d, 0.035, 0.085)]], 0.007, 0.002); })).put(5.4, '#a3a35c', count(9, (n) => leaf(cx + (n - 4) * 0.055, 0, between(d, 0.03, 0.05), between(d, 0.9, 2.2))));
    // In front: the refrigerator that will never be cold again, a tyre with a plant in it, bottles in their crate.
    const edge = new Pile(making, 0);
    const [fx, fh] = [-way * 0.84, 0.25];
    edge.put(3, '#e6e2d2', [soft([[fx - 0.058, 0.008], [fx - 0.058, fh], [fx - 0.05, fh + 0.012], [fx + 0.05, fh + 0.012], [fx + 0.058, fh], [fx + 0.058, 0.008]], 2)]).put(3.5, '#cfc9b6', [box(fx, fh * 0.7, 0.112, 0.004), box(fx, 0.004, 0.112, 0.018)], { thick: 0.0015 }).put(3.8, '#8f979c', [box(fx - way * 0.038, fh * 0.5, 0.008, 0.044), box(fx - way * 0.038, fh * 0.77, 0.008, 0.03), box(fx + way * 0.022, fh * 0.9, 0.034, 0.008)], { thick: 0.004 }).put(3.6, '#b5663c', [soft([[fx + 0.056, 0.03], [fx + 0.03, 0.05], [fx + 0.04, 0.08], [fx + 0.056, 0.09]], 3), soft([[fx - 0.056, 0.02], [fx - 0.03, 0.024], [fx - 0.056, 0.05]], 3)], { thick: 0.0015 }).put(3.7, '#d8443a', [star(fx - 0.006, fh * 0.56, 0.014, 5, 0.5)], { thick: 0.0015 });
    const tx = -way * 0.68;
    edge.put(3, '#3f3b42', [{ ring: circle(tx, 0.036, 0.075, 26, 0.48), holes: [circle(tx, 0.046, 0.042, 20, 0.4)] }]).put(3.4, '#5a555e', count(9, (n) => beam([tx - 0.06 + n * 0.015, 0.008 + 0.007 * Math.abs(n - 4) ** 1.2 * 0.5], [tx - 0.058 + n * 0.015, 0.024 + 0.006 * Math.abs(n - 4) ** 1.2 * 0.5], 0.004)), { thick: 0.0015 }).put(2.4, '#7f9a5a', count(9, (n) => leaf(tx + (n - 4) * 0.008, 0.046, between(d, 0.08, 0.13), Math.PI / 2 - (n - 4) * 0.22)));
    const bx = way * 0.84;
    edge.put(2, '#6a4a2c', count(4, (n) => lathe(bx - 0.045 + n * 0.03, 0.03, [[0.0115, 0], [0.0115, 0.05], [0.0045, 0.066], [0.0045, 0.086]]))).put(2.4, '#d9b34a', count(4, (n) => box(bx - 0.045 + n * 0.03, 0.113, 0.0105, 0.007)), { thick: 0.0015 }).put(3, '#c9492f', [{ ring: box(bx, 0, 0.145, 0.066), holes: [box(bx, 0.044, 0.045, 0.012)] }]).put(3.5, '#e8d9b4', [box(bx, 0.016, 0.09, 0.018)], { thick: 0.0015 });
    if (!snow) edge.put(1, dry, count(34, (n) => { const x = (n % 2 ? 1 : -1) * (0.54 + Math.floor(n / 2) * 0.0235); return rope([[x, 0], [x + between(d, -0.008, 0.008), 0.05], [x + between(d, -0.035, 0.035), between(d, 0.06, 0.13)]], 0.008, 0.002); }));
    return {
      layers: [heaven(making, { clouds: 3 }), over(far.layer(-0.5, 81, -1), homes.layer(-0.5, 81, -1)), main.layer(-0.31, 81, -1), fence.layer(-0.14, 80, -1), near.layer(-0.03, 81, -1), edge.layer(0.52)],
      ground: ground(mood, soil, dry, 0.3, 'sand', false, [
        { colour: laid(making, '#8a8480', 0.1), shapes: [{ ring: rect(-1, -0.27, 1, -0.16) }] }, { colour: thin(laid(making, '#efe2c0', 0.1), 0.7), shapes: count(11, (n) => ({ ring: box(-0.9 + n * 0.18, -0.219, 0.085, 0.008) })) },
        { colour: thin(laid(making, dry), 0.85), shapes: count(9, (n) => ({ ring: line(16, (t) => { const a = t * Math.PI * 2; const r = between(d, 0.1, 0.15); return [Math.max(-1, Math.min(1, (n % 2 ? 1 : -1) * (0.3 + (n % 5) * 0.15) + r * 1.3 * Math.cos(a))), 0.0 + n * 0.075 + r * 0.5 * Math.sin(a)] as [number, number]; }) })) }, { colour: thin('#3a2f30', 0.28), shapes: [{ ring: circle(cx, 0.0, 0.26, 26, 0.28) }] }, { colour: thin('#6a4632', 0.4), shapes: count(22, () => ({ ring: circle(between(d, -0.9, 0.9), between(d, -0.05, 0.68), between(d, 0.006, 0.013), 7, 0.6) })) }, ...pools(mood, [[-way * 0.62, -0.1], [way * 0.6, -0.12]], 0.22)]),
      rows: rows({ back: { z: -0.21 }, middle: { z: 0.04, taken: [beside(cx - 0.27, cx + 0.27)] }, air: { on: () => 0.88 } }),
      fire: glow(mood, -way * 0.5, 0.34, 0.05, 0.4),
    };
  },
};
const POOR: Style = { walls: ['#b5694a', '#a65c44', '#c9a27a', '#9a6a52'], roofs: ['#8f6a58'], trim: '#e2d3b4', doors: ['#5f7f86', '#7a4a3a'], tops: ['eaves'], pane: 'cross', bricks: 2 };

/* ---- Under the dome of a great library ---- */

const domedLibrary = room('in the great round reading room of a library under a dome: galleries with arches and books all round, columns, statues, rings of desks with green lamps, a desk in the middle with a clock; the Library of Congress, the British Museum, a scholar, a secret that is looked up (The Lost Symbol, Possession, A Room of One’s Own, Karl Marx); for a room at home take "library"', (k) => {
  const { d, mood, card, glows, lit } = k;
  const [stone, red, gild] = pick(d, [['#d9bd90', '#9a4a3a', '#d3a13a'], ['#d3c0a0', '#8a5040', '#d8a94a'], ['#dcc498', '#5f7480', '#d3a13a']] as const);
  const wood = '#7a4c32';
  const [cy, ry] = [0.66, 0.6];
  const oculus = { y: 1.03, rx: 0.17, ry: 0.066 };
  // The dome from below: ribs that all run to the eye at the top, and between them panels that grow smaller.
  const edge: Spot[] = [...line(30, (t) => [HALF * (2 * t - 1), cy - 0.045] as [number, number]), ...line(60, (t) => { const a = t * Math.PI; return [HALF * Math.cos(a), cy + ry * Math.sin(a) ** 0.8] as [number, number]; })];
  /** Where a rib begins: `u` from 0 to 1 goes all round the rim, and round the eye with it. */
  const rim = ((): ((u: number) => Spot) => { const long = edge.map((p, n) => Math.hypot(p[0] - edge[(n + 1) % edge.length][0], p[1] - edge[(n + 1) % edge.length][1])); const all = long.reduce((q, p) => q + p, 0); return (u) => { let left = (((u % 1) + 1) % 1) * all; let n = 0; while (left > long[n] && n < edge.length - 1) left -= long[n++]; const [p, q] = [edge[n], edge[(n + 1) % edge.length]]; const t = long[n] ? left / long[n] : 0; return [mix(p[0], q[0], t) * 0.985, mix(p[1], q[1], t)]; }; })();
  const rib = (u: number, t: number): Spot => { const [x, y] = rim(u); const a = Math.atan2((y - oculus.y) * 1.5, x * 0.8); const to: Spot = [oculus.rx * 1.06 * Math.cos(a), oculus.y + oculus.ry * 1.15 * Math.sin(a)]; const q = 1 - (1 - t) ** 1.25; return [mix(x, to[0], q), mix(y, to[1], q)]; };
  const shell: Ring = [[-HALF, 0.42], [HALF, 0.42], ...line(40, (t) => { const a = t * Math.PI; return [HALF * Math.cos(a), cy + ry * Math.sin(a) ** 0.8] as [number, number]; })];
  const ribs = count(24, (n) => (n + 0.5) / 24);
  const coffers = count(24, (c) => count(5, (r) => [c, r] as const)).flat().map(([c, r]): Ring => { const [u0, u1] = [ribs[c] + 0.0075, ribs[c] + 1 / 24 - 0.0075]; const [t0, t1] = [0.05 + r * 0.175, 0.05 + r * 0.175 + 0.138]; return [rib(u0, t0), rib(u1, t0), rib(u1, t1), rib(u0, t1)]; });
  const middle = (r: Ring, s: number): Ring => { const [mx, my] = [r.reduce((q, p) => q + p[0], 0) / r.length, r.reduce((q, p) => q + p[1], 0) / r.length]; return r.map(([x, y]) => [mx + (x - mx) * s, my + (y - my) * s] as const); };
  // The wall goes round: what is further aside is narrower.
  const round = (u: number) => HALF * 0.985 * Math.sin(u * 1.32) / Math.sin(1.32);
  const bays = 7;
  const edges = count(bays + 1, (n) => round(-1 + (2 * n) / bays));
  const bay = count(bays, (n) => ({ l: edges[n], r: edges[n + 1], x: (edges[n] + edges[n + 1]) / 2, w: edges[n + 1] - edges[n] }));
  const lower = bay.map((b) => arch(b.x, 0.03, b.w * 0.62, 0.285, 12));
  const upper = bay.flatMap((b) => [-0.17, 0.17].map((q) => arch(b.x + q * b.w, 0.4, b.w * 0.22, 0.155, 9)));
  const books = (l: number, r: number, b: number, t: number, shelves: number): [Ring, string][] => { const out: [Ring, string][] = []; const h = (t - b) / shelves; for (let s = 0; s < shelves; s++) for (let x = l; x < r - 0.006;) { const w = between(d, 0.0065, 0.013); out.push([rect(x, b + s * h + 0.004, Math.min(r, x + w - 0.0012), b + s * h + h * between(d, 0.62, 0.86)), pick(d, ['#8a3a34', '#3f5f6a', '#6f7a4a', '#b0783c', '#5a4050'])]); x += w; } return out; };
  const shelved = (all: [Ring, string][], lift: number, far: number): Card[] => ['#8a3a34', '#3f5f6a', '#6f7a4a', '#b0783c', '#5a4050'].map((c) => card(c, all.filter(([, q]) => q === c).map(([r]) => r), lift, far, { thick: 0.003 })).filter((c) => c.shapes.length);
  const low = bay.flatMap((b) => books(b.x - b.w * 0.3, b.x + b.w * 0.3, 0.04, 0.24, 5));
  const column = (x: number, y: number, w: number, h: number): Ring => turned(x, y, [[w * 0.8, 0], [w * 0.8, h * 0.05], [w * 0.55, h * 0.08], [w * 0.46, h * 0.86], [w * 0.56, h * 0.88], [w * 0.85, h * 0.97], [w * 0.85, h]], 1, 1);
  /** A statue on the railing. */
  const saint = (x: number, y: number, h: number, q: number): Ring => soft([[-0.17, 0], [0.18, 0], [0.16, 0.4], [0.2, 0.62], [0.34, 0.76], [0.31, 0.83], [0.12, 0.76], [0.07, 0.8], [0.1, 0.9], [0.03, 1], [-0.06, 0.97], [-0.09, 0.88], [-0.05, 0.79], [-0.16, 0.72], [-0.2, 0.42]], 2).map(([a, b]) => [x + q * a * h, y + b * h] as const);
  const green = '#3f8a62';
  /** A desk of the ring: a slope with books, and lamps with green shades. */
  const desk = (x: number, w: number, h: number, z: number, n: number): Card[] => { const lamps = count(w > 0.4 ? 3 : 2, (m, all = w > 0.4 ? 3 : 2) => x + ((m + 0.5) / all - 0.5) * w * 0.86); return [
    card(shift(wood, -0.08), [rect(x - w / 2, 0, x + w / 2, h * 0.8)], n * 0.0003, z), card(shift(wood, 0.04), count(Math.round(w / 0.085), (m, all = Math.round(w / 0.085)) => box(x + ((m + 0.5) / all - 0.5) * w, h * 0.1, (w / all) * 0.78, h * 0.54)), 0.0065 + n * 0.0003, z, { thick: 0.004 }), card(shift(wood, 0.1), [rect(x - w / 2 - 0.012, h * 0.76, x + w / 2 + 0.012, h * 0.86)], 0.0068 + n * 0.0003, z),
    card('#cf9f45', lamps.flatMap((q) => [box(q, h * 0.86, 0.005, h * 0.42), box(q, h * 0.86, 0.026, h * 0.05)]), 0.007 + n * 0.0003, z, { part: `lamps${n}` }), glows('#ffe3a0', lamps.map((q) => box(q, h * 1.2, 0.04, h * 0.05)), 0.0128 + n * 0.0003, [x, h * 1.2, 0.6, 0.45, '#ffd890'], { part: `lamps${n}`, thick: 0.003 }), glows(green, lamps.map((q): Ring => [[q - 0.032, h * 1.24], [q + 0.032, h * 1.24], [q + 0.02, h * 1.44], [q - 0.02, h * 1.44]]), 0.0133 + n * 0.0003, undefined, { part: `lamps${n}`, ...(lit && { tone: { top: '#4faa78', glow: 0.7 } }) }),
    card('#f3e8cc', lamps.slice(0, -1).map((q, m) => { const c = (q + lamps[m + 1]) / 2; return [[c - 0.034, h * 0.87], [c - 0.004, h * 0.9], [c, h * 0.875], [c + 0.004, h * 0.9], [c + 0.034, h * 0.87], [c + 0.03, h * 1.0], [c, h * 0.98], [c - 0.03, h * 1.0]] as Ring; }), 0.0135 + n * 0.0003, z, { thick: 0.004 }),
  ]; };
  return {
    layers: [
      stand(-0.6, [
        card(shift(stone, -0.05), [shell], 0, 0.22, { high: 1.2 }), card(blend(stone, red, 0.55), coffers, 0.0062, 0.2, { thick: 0.003, high: 1.2 }), card(shift(gild, 0.04), coffers.filter((_, n) => n % 5 < 4).map((r) => { const m = middle(r, 0.42); return star((m[0][0] + m[2][0]) / 2, (m[0][1] + m[2][1]) / 2, Math.min(Math.abs(m[1][0] - m[0][0]), Math.abs(m[2][1] - m[1][1])) * 0.95 + 0.004, 6, 0.5); }), 0.0095, 0.16, { thick: 0.0015, high: 1.2 }), card(shift(stone, 0.09), ribs.map((u) => rope(line(12, (t) => [...rib(u, t)] as [number, number]), 0.017, 0.006)), 0.0098, 0.18, { thick: 0.004, high: 1.2 }),
        // The eye of the dome: by day the sky, at night a star or two.
        { shapes: [{ ring: circle(0, oculus.y, oculus.rx, 32, oculus.ry / oculus.rx) }], tone: { top: mood.time === 'night' ? mood.top : '#d9eef4', low: mood.time === 'night' ? mood.low : '#fdf6de', high: 1.15, glow: mood.time === 'night' ? 0.5 : 1.1 }, lift: 0.0145, thick: 0.003, shine: { at: [0, 1.0], wide: 1.1, much: mood.time === 'night' ? 0.2 : 0.5, colour: mood.time === 'night' ? '#a9bcf0' : '#fff3cf' } }, card(gild, [{ ring: circle(0, oculus.y, oculus.rx * 1.1, 32, 0.41), holes: [circle(0, oculus.y, oculus.rx * 0.97, 32, 0.385)] }, ...[-0.075, 0, 0.075].map((x) => box(x, oculus.y - 0.058, 0.004, 0.116))], 0.0178, 0.1, { thick: 0.003, high: 1.2 }),
      ]),
      stand(-0.51, [
        // Half-round windows under the dome, two rows of arches, books behind them.
        card('#4a3430', [rect(-HALF, 0, HALF, 0.6)], 0, 0.16), ...shelved(low, 0.0065, 0.14), glows('#ffc877', upper.map((r) => box((r[0][0] + r[1][0]) / 2, 0.4, r[1][0] - r[0][0], 0.15)), 0.0062, [0, 0.46, 1.2, 0.3, '#ffbe70']), card(shift(wood, 0.0), bay.flatMap((b) => count(5, (s) => rect(b.x - b.w * 0.31, 0.036 + s * 0.04, b.x + b.w * 0.31, 0.041 + s * 0.04))), 0.0105, 0.13, { thick: 0.0015 }),
        card(stone, [{ ring: rect(-HALF, 0, HALF, 0.615), holes: [...lower, ...upper] }], 0.013, 0.16), card(shift(stone, 0.08), [...lower.map((_, n) => ({ ring: arch(bay[n].x, 0.03, bay[n].w * 0.7, 0.3, 12), holes: [lower[n]] })), rect(-HALF, 0.35, HALF, 0.366), rect(-HALF, 0.585, HALF, 0.604)], 0.0195, 0.14, { thick: 0.004 }), card(shift(stone, -0.1), [rect(-HALF, 0.6, HALF, 0.606), rect(-HALF, 0.343, HALF, 0.35), ...upper.map((_, n) => { const b = bay[Math.floor(n / 2)]; const x = b.x + (n % 2 ? 0.17 : -0.17) * b.w; return { ring: arch(x, 0.4, b.w * 0.27, 0.168, 9), holes: [upper[n]] }; })], 0.0197, 0.14, { thick: 0.003 }),
        card(shift(stone, 0.05), edges.slice(1, -1).map((x) => column(x, 0.012, 0.03, 0.335)), 0.024, 0.1), card(blend(stone, red, 0.7), edges.slice(1, -1).map((x) => column(x, 0.372, 0.02, 0.215)), 0.0242, 0.1), card(gild, edges.slice(1, -1).flatMap((x) => [box(x, 0.328, 0.046, 0.008), box(x, 0.574, 0.032, 0.006)]), 0.0305, 0.08, { thick: 0.003 }),
        // The railing of the gallery, and those who once wrote all this, in stone.
        card(shift(stone, 0.1), [rect(-HALF, 0.408, HALF, 0.416), ...count(56, (n) => { const x = round(-1 + (n + 0.5) / 28); return turned(x, 0.366, [[0.0035, 0], [0.0052, 0.013], [0.0028, 0.028], [0.0035, 0.043]], 1, 1); })], 0.0315, 0.08, { thick: 0.003 }), card(shift(stone, 0.14), edges.slice(1, -1).map((x, n) => saint(x, 0.604, 0.105, n % 2 ? 1 : -1)), 0.0215, 0.1),
      ]),
      // Tall presses that come round on both sides, with a gallery and a ladder.
      stand(-0.34, [-1, 1].flatMap((q, n) => { const [l, r] = q < 0 ? [-HALF, -0.63] : [0.63, HALF]; const inner = q < 0 ? r : l; const all = [...books(l + 0.018, r - 0.018, 0.05, 0.32, 5), ...books(l + 0.018, r - 0.018, 0.4, 0.62, 4)]; return [
        card(shift(wood, -0.13), [rect(l, 0, r, 0.66)], n * 0.0002, 0.06), ...shelved(all, 0.0065 + n * 0.0002, 0.05), card(wood, [...count(6, (s) => rect(l + 0.01, 0.043 + s * 0.054, r - 0.01, 0.0515 + s * 0.054)), ...count(5, (s) => rect(l + 0.01, 0.392 + s * 0.055, r - 0.01, 0.4 + s * 0.055))], 0.0105 + n * 0.0002, 0.05, { thick: 0.003 }), card(shift(wood, 0.05), [rect(l, 0, l + 0.02, 0.66), rect(r - 0.02, 0, r, 0.66), rect(l, 0, r, 0.045), rect(l, 0.325, r, 0.385), rect((l + r) / 2 - 0.007, 0.04, (l + r) / 2 + 0.007, 0.64), rect(l, 0.62, r, 0.67)], 0.0135 + n * 0.0002, 0.04), card(gild, [rect(l, 0.346, r, 0.351), rect(l, 0.635, r, 0.64), ...[0.25, 0.75].map((t) => star(mix(l, r, t), 0.654, 0.01, 4, 0.5)), turned(inner - q * 0.012 * -1, 0.67, [[0.012, 0], [0.018, 0.02], [0.006, 0.036], [0.001, 0.05]], 1, 3)], 0.02 + n * 0.0002, 0.03, { thick: 0.003 }),
        card(shift(stone, 0.06), [rect(l, 0.455, r, 0.462), ...count(9, (m) => turned(mix(l, r, (m + 0.5) / 9), 0.385, [[0.004, 0], [0.006, 0.02], [0.003, 0.04], [0.004, 0.07]], 1, 1))], 0.0205 + n * 0.0002, 0.03, { thick: 0.004 }), ...(n ? [card('#b98a56', [rope([[0.7, 0], [0.735, 0.34]], 0.009), rope([[0.76, 0], [0.785, 0.34]], 0.009), ...count(8, (m) => beam([0.704 + m * 0.0044, 0.036 + m * 0.04], [0.763 + m * 0.0032, 0.036 + m * 0.04], 0.007))], 0.0245, 0.02, { part: 'ladder' })] : []),
      ]; })),
      stand(-0.2, [
        // In the middle the round desk where one asks, with its clock.
        card(shift(wood, -0.06), [turned(0, 0, [[0.17, 0], [0.175, 0.012], [0.16, 0.02], [0.16, 0.12], [0.178, 0.13]], 1, 1)], 0.0, 0.04, { part: 'desk' }), card(shift(wood, 0.06), [...count(6, (n) => { const u = (n - 2.5) / 3; return box(0.15 * Math.sin(u * 1.35), 0.032, 0.042 * Math.cos(u * 1.2), 0.076); }), rect(-0.18, 0.12, 0.18, 0.134)], 0.0065, 0.04, { part: 'desk', thick: 0.004 }), card('#5a3826', [box(0.0, 0.134, 0.05, 0.12), turned(0.0, 0.25, [[0.03, 0], [0.055, 0.012], [0.062, 0.07], [0.04, 0.1], [0.014, 0.112]], 1, 3)], 0.004, 0.03, { part: 'desk' }), card('#f6ecd2', [circle(0.0, 0.303, 0.041, 24)], 0.0108, 0.02, { part: 'desk', thick: 0.004 }), card('#3a2c2c', [ribbon([[0, 0.303], [-0.014, 0.325]], 0.005), ribbon([[0, 0.303], [0.024, 0.313]], 0.004), ...count(12, (n) => circle(0.034 * Math.cos(n * 0.5236), 0.303 + 0.034 * Math.sin(n * 0.5236), 0.0024, 6))], 0.0148, 0.02, { part: 'desk', thick: 0.0015 }), card(gild, [turned(0, 0.362, [[0.012, 0], [0.004, 0.012], [0.011, 0.024], [0.001, 0.042]], 1, 3), { ring: circle(0, 0.303, 0.047, 26), holes: [circle(0, 0.303, 0.041, 26)] }], 0.0149, 0.02, { part: 'desk', thick: 0.003 }),
      ]),
      stand(-0.1, [...desk(-0.62, 0.46, 0.13, 0.02, 0), ...desk(0.62, 0.46, 0.13, 0.02, 1)]),
      stand(0.46, [
        // A pile of folios that somebody asked for, a globe.
        ...k.piece('folios', -0.81, 0, 1, [['#8a3a34', 0, [rect(-0.08, 0, 0.08, 0.026)]], ['#3f5f6a', 0.0003, [rect(-0.07, 0.03, 0.074, 0.053)]], ['#6f7a4a', 0.0006, [rect(-0.075, 0.057, 0.058, 0.077)]], ['#f0e2c2', 0.005, [rect(-0.076, 0.005, 0.07, 0.021), rect(-0.066, 0.034, 0.064, 0.049), rect(-0.071, 0.061, 0.048, 0.073)]], [gild, 0.0085, [[-0.05, 0.0], [0.03, 0.0], [-0.04, 0.03], [0.04, 0.03], [-0.045, 0.057], [0.02, 0.057]].map(([x, y]) => rect(x, y + 0.001, x + 0.006, y + 0.022))], ['#f6ecd6', 0.009, [[[-0.07, 0.08], [-0.006, 0.088], [0, 0.082], [0.006, 0.088], [0.066, 0.08], [0.06, 0.104], [0, 0.098], [-0.064, 0.104]]]]]),
        ...k.piece('globe', 0.81, 0, 1, [['#7a4c32', 0, [turned(0, 0, [[0.05, 0], [0.045, 0.012], [0.012, 0.022], [0.01, 0.055]], 1, 2)]], ['#5f93a8', 0.003, [circle(0, 0.115, 0.062, 30)]], ['#c9b06a', 0.0095, [soft([[-0.04, 0.13], [-0.03, 0.155], [-0.004, 0.158], [0.006, 0.135], [-0.012, 0.12], [-0.008, 0.1], [-0.02, 0.085], [-0.032, 0.105]], 3), soft([[0.02, 0.14], [0.042, 0.142], [0.05, 0.12], [0.036, 0.1], [0.024, 0.112]], 3)]], [gild, 0.0098, [ribbon(line(18, (t) => [0.071 * Math.cos(-2.0 + t * 4.2), 0.115 + 0.071 * Math.sin(-2.0 + t * 4.2)] as [number, number]), 0.008)]]]),
      ]),
    ],
    ground: k.ground('#c9ae88', 'octagons', { accent: blend('#c9ae88', red, 0.35), on: [k.laid(blend(stone, '#fff6e0', 0.3), [{ ring: circle(0, 0.1, 0.84, 60, 0.62), holes: [circle(0, 0.1, 0.78, 60, 0.62)] }, { ring: circle(0, 0.1, 0.5, 50, 0.62), holes: [circle(0, 0.1, 0.47, 50, 0.62)] }]), k.laid(blend(red, stone, 0.25), [star(0, 0.1, 0.45, 16, 0.55).map(([x, z]) => [x, 0.1 + (z - 0.1) * 0.62] as const)]), k.laid(blend(stone, '#fff6e0', 0.4), [star(0, 0.1, 0.26, 8, 0.5).map(([x, z]) => [x, 0.1 + (z - 0.1) * 0.62] as const)]), k.laid(gild, [circle(0, 0.1, 0.06, 26, 0.62)])] }),
    rows: { ...k.rows(0.62, 0.78), back: k.row(-0.28, 0.08, 0.22, [[-1, 1]]), middle: k.row(0.0, 0.04, 0.3, [[-0.18, 0.18]]) },
    fire: lit ? k.burning([0, 0.55, 0.0], 0.9, '#ffc98a') : k.burning([0, 0.95, 0], 0.25, '#fff0cc'),
  };
});

/* ---- A laboratory where no light burns ---- */

const darkLaboratory = room('in a laboratory where no light is on: a black hall as large as a hangar, far away in it one glowing room of glass with screens, and a tank in which something floats; steel arches, cables, a strip along the floor to find the way by; secret research, being followed in the dark, an experiment that went on alone (The Lost Symbol, Frankenstein now); with the lamps on take "laboratory"', (k) => {
  const { d, card, glows } = k;
  const [cold, green] = pick(d, [['#7fe6f0', '#58e0a8'], ['#8fc8ff', '#5fe6d0'], ['#7ff0d8', '#6fc0ff']] as const);
  const night = '#0d1119';
  const steel = '#2b3442';
  const shone = (colour: string, glow: number, low = colour, high = 0.8): Card['tone'] => ({ top: colour, low, high, glow });
  /** One arch of the hall: legs, a slanting shoulder, struts; the nearer the darker, and a thin edge of the light behind it. */
  const portal = (half: number, high: number, w: number, n: number): Card[] => {
    const out: Spot[] = [[-half, 0], [-half, high * 0.72], [-half * 0.66, high], [half * 0.66, high], [half, high * 0.72], [half, 0]];
    const inn: Spot[] = [[-half + w, 0], [-half + w, high * 0.69], [-half * 0.66 + w * 0.42, high - w * 0.8], [half * 0.66 - w * 0.42, high - w * 0.8], [half - w, high * 0.69], [half - w, 0]];
    const colour = blend(steel, night, 0.25 + n * 0.17);
    const edge = [-1, 1].map((q) => rope(inn.filter(([x]) => x * q > 0).sort((a, b) => a[1] - b[1] || Math.abs(b[0]) - Math.abs(a[0])).map(([x, y]): Spot => [x + q * 0.003, y]), 0.0045));
    const trusses = [-1, 1].flatMap((q) => count(6, (m) => { const [y0, y1] = [m * high * 0.115, (m + 1) * high * 0.115]; const [a, b] = [q * (half - w * 0.12), q * (half - w * 0.88)]; return beam(m % 2 ? [a, y0] : [b, y0], m % 2 ? [b, y1] : [a, y1], w * 0.1); }));
    return [card(night, [{ ring: [[-HALF, 0], [-HALF, 1.18 - n * 0.02], [HALF, 1.18 - n * 0.02], [HALF, 0], [half - w * 0.4, 0], ...[...out].reverse().slice(1, -1).map(([x, y]): Spot => [x - Math.sign(x) * w * 0.4, y - w * 0.3]), [-half + w * 0.4, 0]] }], 0, 0, { tone: shone(blend(night, '#1a2230', 0.55 - n * 0.13), 0.1) }), card(colour, [{ ring: [...out, ...[...inn].reverse()] }], 0.006, 0, { tone: shone(colour, 0.16) }), card(shift(colour, 0.05), trusses, 0.0125, 0, { thick: 0.003, tone: shone(shift(colour, 0.06), 0.2) }), card(cold, edge, 0.0127, 0, { thick: 0.0015, tone: shone(blend(cold, steel, 0.35 + n * 0.12), 0.75 - n * 0.14) })];
  };
  // The room of glass, far off, with all that is alight in it.
  const [bx, by, bw, bh] = [-0.11, 0.3, 0.32, 0.23];
  const [tx, ty, th] = [0.235, 0.27, 0.34];
  const screens = [[-0.105, 0.115, 0.075, 0.05], [-0.02, 0.115, 0.07, 0.05], [0.06, 0.125, 0.06, 0.06], [-0.1, 0.055, 0.05, 0.036], [0.075, 0.06, 0.05, 0.04]] as const;
  // What floats: a long pale squid, asleep or not.
  const beast = (x: number, y: number, s: number): [Ring[], Ring[]] => [[soft([[0, 1.0], [-0.16, 0.86], [-0.24, 0.78], [-0.1, 0.76], [-0.12, 0.5], [-0.09, 0.4], [0.09, 0.4], [0.12, 0.5], [0.1, 0.76], [0.24, 0.78], [0.16, 0.86]], 4).map(([u, v]) => [x + u * s, y + v * s] as const), soft([[-0.09, 0.42], [-0.12, 0.34], [-0.06, 0.28], [0.06, 0.28], [0.12, 0.34], [0.09, 0.42]], 3).map(([u, v]) => [x + u * s, y + v * s] as const), ...count(6, (n) => rope(line(10, (t) => [x + s * ((n - 2.5) * 0.035 + 0.05 * Math.sin(t * 4 + n * 1.3) * t + (n - 2.5) * 0.02 * t), y + s * (0.3 - (0.24 + (n % 2) * 0.08) * t)] as [number, number]), s * 0.032, s * 0.008))], [-0.055, 0.055].map((q) => circle(x + q * s, y + 0.345 * s, 0.02 * s, 10))];
  const [body, eyes] = beast(tx, ty + 0.045, th * 0.72);
  const up: Motion = { how: 'bob', far: 0.01, takes: 6 };
  const lines = (from: number, to: number, y: number) => beam([from, y], [to, y], 0.003);
  return {
    layers: [
      stand(-0.6, [
        card(night, [rect(-HALF, 0, HALF, 1.14)], 0, 0, { tone: shone('#10151f', 0.12) }), card('#151d2a', [...count(9, (n) => rect(-0.8 + n * 0.2 - 0.003, 0.2, -0.8 + n * 0.2 + 0.003, 0.86)), ...[0.42, 0.62, 0.82].map((y) => rect(-0.7, y, 0.7, y + 0.004))], 0.006, 0, { thick: 0.0015, tone: shone('#1c2737', 0.25) }),
        // Its light on the floor of the hall and on the wall behind it.
        { shapes: [{ ring: circle(bx + 0.06, 0.4, 0.5, 40, 0.62) }], tone: shone('#16283a', 0.35), lift: 0.0065, thick: 0.0015 }, { shapes: [{ ring: circle(bx + 0.06, 0.4, 0.34, 40, 0.66) }], tone: shone('#1f3c4e', 0.45), lift: 0.0085, thick: 0.0015 },
      ]),
      stand(-0.5, [
        card('#0f1620', [rect(-0.62, 0, 0.62, 0.27)], 0, 0, { tone: shone('#131c28', 0.15) }), { shapes: [{ ring: [[bx - bw * 0.46, 0.29], [tx + 0.06, 0.29], [tx + 0.22, 0.02], [bx - bw * 0.95, 0.02]] }], tone: shone(blend(cold, night, 0.62), 0.5, night, 0.29), lift: 0.006, thick: 0.0015 }, { shapes: [{ ring: [[bx - bw * 0.3, 0.29], [bx + bw * 0.4, 0.29], [bx + bw * 0.6, 0.02], [bx - bw * 0.55, 0.02]] }], tone: shone(blend(cold, night, 0.35), 0.55, night, 0.29), lift: 0.0085, thick: 0.0015 },
        // The room: floor, back, desks, people's empty chairs, screens.
        card('#1f3a4a', [box(bx, by - 0.02, bw + 0.03, 0.022), box(bx, by + bh, bw + 0.03, 0.02)], 0.026, 0, { part: 'cube', tone: shone('#30506a', 0.4) }), glows('#24485c', [box(bx, by, bw, bh)], 0.0105, [bx, by + bh / 2, 1.1, 0.7, cold], { always: true, part: 'cube', tone: shone('#2f6074', 0.7, blend(cold, '#2f6074', 0.55), by + bh) }), glows('#eafcff', [box(bx, by + bh - 0.014, bw * 0.9, 0.008)], 0.0165, undefined, { always: true, part: 'cube', thick: 0.0015, tone: shone('#f2ffff', 1.5) }),
        glows(cold, screens.slice(0, 3).map(([x, y, w, h]) => box(bx + x + w * 0.5 - 0.035, by + y, w, h)), 0.0168, undefined, { always: true, part: 'cube', thick: 0.003, tone: shone(cold, 1.2) }), glows(green, screens.slice(3).map(([x, y, w, h]) => box(bx + x + w * 0.5 - 0.035, by + y, w, h)), 0.0169, undefined, { always: true, part: 'cube', thick: 0.003, tone: shone(green, 1.15) }), card('#123040', [...screens.slice(0, 3).flatMap(([x, y, w, h], n) => [ribbon(line(9, (t) => [bx + x + w * 0.5 - 0.035 + (t - 0.5) * w * 0.8, by + y + h * (0.5 + 0.26 * Math.sin(t * 9 + n * 2) * Math.sin(t * 3.1))] as [number, number]), 0.004)]), ...screens.slice(3).flatMap(([x, y, w, h]) => [0.25, 0.5, 0.75].map((q) => lines(bx + x + w * 0.5 - 0.035 - w * 0.36, bx + x + w * 0.5 - 0.035 + w * (0.1 + q * 0.3), by + y + h * q)))], 0.0205, 0, { part: 'cube', thick: 0.0015, tone: shone('#123a48', 0.3) }),
        card('#0f1a24', [box(bx, by + 0.034, bw * 0.92, 0.012), ...[-0.12, 0.0, 0.12].map((q) => box(bx + q, by, 0.008, 0.036)), ...[-0.065, 0.06].flatMap((q) => [box(bx + q, by, 0.006, 0.03), box(bx + q, by + 0.028, 0.034, 0.008), turned(bx + q + 0.014, by + 0.036, [[0.005, 0], [0.007, 0.034], [0.004, 0.04]], 1, 2)])], 0.0208, 0, { part: 'cube', tone: shone('#13212e', 0.2) }), card('#a8d8e4', [...[-0.5, -0.17, 0.17, 0.5].map((q) => box(bx + q * bw, by, 0.005, bh)), box(bx, by - 0.001, bw, 0.004)], 0.0265, 0, { part: 'cube', thick: 0.003, tone: shone(blend(cold, '#4a6a7c', 0.5), 0.7) }),
        // The tank, with what sleeps in it.
        glows(blend(green, '#0f4a4a', 0.4), [turned(tx, ty, [[0.078, 0], [0.083, 0.02], [0.083, th - 0.03], [0.07, th]], 1, 2)], 0.0107, [tx, ty + th * 0.5, 0.9, 0.6, green], { always: true, part: 'tank', tone: shone(blend(green, '#0d5a58', 0.45), 0.8, blend(green, '#ffffff', 0.12), ty + th) }), card('#e9f6e6', body, 0.0168, 0, { part: 'squid', tone: shone('#e2fbe9', 0.95, '#9fe0c8', ty + 0.2), move: up }), card('#0f2a30', eyes, 0.0232, 0, { part: 'squid', thick: 0.0015, tone: shone('#0c2026', 0.1), move: up }), card('#d5fff0', count(9, (n) => circle(tx - 0.05 + ((n * 0.618) % 1) * 0.1, ty + 0.04 + n * 0.031, 0.003 + (n % 3) * 0.0015, 8)), 0.0168, 0, { part: 'bubbles', thick: 0.0015, tone: shone('#e2fff6', 1), move: { how: 'bob', far: 0.02, takes: 4 } }),
        card('#2f4656', [box(tx, ty - 0.024, 0.19, 0.03), box(tx, ty + th - 0.008, 0.17, 0.026), box(tx, ty + th + 0.018, 0.09, 0.02), ribbon(line(9, (t) => [tx + 0.03 + 0.09 * Math.sin((t * Math.PI) / 2), ty + th + 0.035 + 0.04 * Math.sin(t * Math.PI) - 0.0 * t] as [number, number]), 0.009)], 0.0262, 0, { part: 'tank', tone: shone('#35506a', 0.45) }), card('#d9fff4', [ribbon([[tx - 0.066, ty + 0.03], [tx - 0.066, ty + th - 0.05]], 0.005), ribbon([[tx - 0.055, ty + 0.12], [tx - 0.055, ty + th - 0.09]], 0.003)], 0.0265, 0, { part: 'tank', thick: 0.0015, tone: shone(blend(green, '#ffffff', 0.55), 0.7) }),
      ]),
      stand(-0.42, portal(0.6, 0.86, 0.07, 0)),
      stand(-0.32, [...portal(0.71, 0.96, 0.085, 1), card('#1b2430', [rect(-0.71, 0.5, -0.5, 0.514), ...count(5, (n) => rect(-0.7 + n * 0.045, 0.514, -0.696 + n * 0.045, 0.565)), rect(-0.71, 0.562, -0.505, 0.567)], 0.0135, 0, { tone: shone('#2a3848', 0.35) })]),
      stand(-0.2, [...portal(0.82, 1.05, 0.1, 2),
        // Cases on both sides, with one small lamp each that says it is still at work.
        ...[-1, 1].flatMap((q, n) => { const x = q * 0.72; return [card('#161d28', [box(x, 0, 0.2, 0.3), box(x - q * 0.14, 0, 0.1, 0.19)], 0.018 + n * 0.0002, 0, { tone: shone('#1a2330', 0.2) }), card('#26313f', [...count(5, (m) => box(x, 0.03 + m * 0.052, 0.17, 0.04)), box(x - q * 0.14, 0.03, 0.08, 0.13)], 0.0245 + n * 0.0002, 0, { thick: 0.004, tone: shone('#263241', 0.28) }), glows(green, count(5, (m) => circle(x - 0.066 + (m % 2) * 0.02, 0.05 + m * 0.052, 0.0045, 8)), 0.0285 + n * 0.0002, undefined, { always: true, thick: 0.0015, tone: shone(green, 1.3) }), glows('#ff6a4a', [circle(x + 0.066, 0.05 + 0.052 * (n ? 3 : 1), 0.0055, 8)], 0.0286 + n * 0.0002, [x + 0.066, 0.05 + 0.052 * (n ? 3 : 1), 0.25, 0.4, '#ff6a4a'], { always: true, thick: 0.0015, tone: shone('#ff6a4a', 1.4) })]; })]),
      stand(-0.06, portal(0.93, 1.13, 0.1, 3).slice(1).map((c) => ({ ...c, shapes: c.shapes.map((s) => ({ ...s, ring: within(s.ring, [-HALF, 0, HALF, 1.2]) })) }))),
      stand(0.45, [
        // A drum of cable, and a desk with a keyboard that nobody shut down.
        ...k.piece('drum', -0.81, 0, 1, [['#3a3340', 0, [circle(0, 0.075, 0.075, 28)]], ['#5a4a48', 0.006, [{ ring: circle(0, 0.075, 0.075, 28), holes: [circle(0, 0.075, 0.062, 26)] }, box(0, 0.012, 0.012, 0.126), ribbon([[-0.055, 0.044], [0.055, 0.106]], 0.012), ribbon([[-0.055, 0.106], [0.055, 0.044]], 0.012)]], ['#8fb0bc', 0.012, [circle(0, 0.075, 0.014, 12)]], ['#20262e', 0.0125, [ribbon(soft([[0.05, 0.02], [0.1, 0.006], [0.14, 0.012], [0.19, 0.005]], 4), 0.009)]]]),
        ...k.piece('console', 0.8, 0, 1, [['#222b38', 0, [[[-0.1, 0], [0.1, 0], [0.085, 0.1], [-0.085, 0.1]]]], ['#34414f', 0.006, [[[-0.115, 0.1], [0.115, 0.1], [0.1, 0.125], [-0.1, 0.125]], box(0, 0.125, 0.02, 0.03), { ring: box(0, 0.15, 0.17, 0.105), holes: [box(0, 0.16, 0.146, 0.083)] }]]]), glows(cold, [box(0.8, 0.158, 0.15, 0.087)], 0.003, [0.8, 0.2, 0.7, 0.5, cold], { always: true, part: 'console', tone: shone(blend(cold, '#1f5a6a', 0.35), 0.9) }), card('#0f3a48', [ribbon(line(16, (t) => [0.735 + 0.13 * t, 0.2 + 0.022 * Math.sin(t * 20) * Math.sin(t * 3.14)] as [number, number]), 0.004), box(0.765, 0.172, 0.05, 0.004), box(0.755, 0.18, 0.03, 0.004)], 0.0095, 0, { part: 'console', thick: 0.0015, tone: shone('#0d3440', 0.3) }), glows('#a9c4d0', many(12, (n) => box(0.725 + (n % 6) * 0.03, 0.105 + Math.floor(n / 6) * 0.009, 0.02, 0.005)), 0.0125, undefined, { always: true, part: 'console', thick: 0.0015, tone: shone('#7f9caa', 0.5) }),
      ]),
    ],
    ground: k.ground('#1d2632', 'planks', { accent: '#161d28', on: [k.laid(`${cold}16`, [[[-0.3, -0.6], [0.36, -0.6], [0.62, 0.3], [-0.6, 0.3]]]), k.laid(`${cold}20`, [[[-0.2, -0.6], [0.16, -0.6], [0.26, 0.05], [-0.3, 0.05]]]), k.laid('#3a4656', [[[-0.05, -0.6], [0.05, -0.6], [0.11, 0.7], [-0.11, 0.7]]]), k.laid(`${cold}c8`, [-1, 1].flatMap((q) => count(11, (n) => { const z = -0.5 + n * 0.11; const w = 0.056 + (z + 0.6) * 0.047; return box(q * w, z, 0.007 + n * 0.0006, 0.035 + n * 0.002); })))] }),
    rows: { ...k.rows(0.62, 0.72), back: k.row(-0.26, 0.08, 0.22, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3, [[-1, -0.6], [0.6, 1]]) },
    fire: k.burning([0, 0.5, -0.1], 0.65, cold),
    light: { dark: 1, much: 0.5, key: blend(cold, '#ffffff', 0.45), sky: '#5a7ea0', floor: '#1c2a38', behind: '#05070b' },
  };
});

/* ---- A hospital train ---- */

const operatingTrain = room('inside a hospital train or an ambulance train: stretchers in bunks one above the other on both sides, wounded men under brown blankets, a small window with the land going by, a cupboard with bottles, a lamp that swings, a red cross; stretcher bearers, nurses, the Somme and after (F. R. Leavis, Testament of Youth, Regeneration, A Farewell to Arms); for travellers take "train"', (k) => {
  const { d, mood, card, glows, lit } = k;
  const [enamel, wood] = pick(d, [['#dfe3d6', '#8a6242'], ['#e3dcc8', '#7a5a44'], ['#d6dedb', '#8f6a48']] as const);
  const blanket = pick(d, ['#8a7354', '#7d7f78', '#8f6a4c']);
  const iron = '#4a4f57';
  const high = (x: number) => 0.8 + 0.26 * Math.sqrt(Math.max(0, 1 - (x / (HALF + 0.02)) ** 2));
  const window = soft([[-0.15, 0.43], [-0.15, 0.7], [-0.132, 0.72], [0.132, 0.72], [0.15, 0.7], [0.15, 0.43], [0.132, 0.41], [-0.132, 0.41]], 2);
  const speed = (far: number, takes: number): Motion => ({ how: 'drift', far, takes });
  const [first] = k.outside({ sun: [[0.03, 0.66]], half: 0.3, high: 0.86, land: 'none', from: 0.4 });
  const out = (colour: string, shapes: Ring[], lift: number, far: number, move?: Motion): Card => { const c = card(mood.weather === 'snow' ? blend(colour, SNOW, 0.7) : colour, shapes, lift, far); return { ...c, tone: { ...c.tone, glow: mood.time === 'night' ? 0.2 : 0.9 }, ...(move && { move }) }; };
  const ridge = (y: number, a: number, f: number, p: number): Ring => [[-0.3, 0.3], [0.3, 0.3], ...line(24, (t) => [0.3 - 0.6 * t, y + a * Math.sin(t * f + p)] as [number, number])];
  /** One bunk: two poles, canvas between, somebody asleep in it with his head on the side of the window or away from it. */
  const bunk = (x: number, y: number, w: number, n: number, lift: number, someone: boolean, q: number): Card[] => {
    const part = `bunk${n}`;
    const at = (u: number) => x + q * u * w;
    const skin = ['#e6bb94', '#d9a57c', '#e9c4a2'][n % 3];
    const box2 = (u0: number, v0: number, u1: number, v1: number): Ring => rect(Math.min(at(u0), at(u1)), y + v0, Math.max(at(u0), at(u1)), y + v1);
    return [
      card('#d3c39c', [[[at(-0.48), y], [at(0.48), y], [at(0.44), y - 0.024], [at(0), y - 0.03], [at(-0.44), y - 0.024]].map(([a, b]) => [a, b] as const)], lift, 0.04, { part }), card('#a87a50', [box2(-0.53, -0.004, 0.53, 0.013)], lift + 0.018, 0.03, { part }), card(shift('#a87a50', 0.1), [box2(-0.53, 0.007, 0.53, 0.0105), box2(-0.53, -0.005, -0.49, 0.0145), box2(0.49, -0.005, 0.53, 0.0145)], lift + 0.0245, 0.03, { part, thick: 0.0015 }),
      ...(someone ? [
        card('#f4ecda', [soft([[at(0.27), y + 0.01], [at(0.26), y + 0.036], [at(0.31), y + 0.05], [at(0.45), y + 0.048], [at(0.47), y + 0.03], [at(0.46), y + 0.01]], 3)], lift + 0.003, 0.03, { part }), card(skin, [soft([[at(0.25), y + 0.022], [at(0.265), y + 0.055], [at(0.3), y + 0.082], [at(0.345), y + 0.085], [at(0.385), y + 0.068], [at(0.39), y + 0.04], [at(0.35), y + 0.022]], 4), [[at(0.292), y + 0.076], [at(0.3), y + 0.096], [at(0.316), y + 0.083]]], lift + 0.0085, 0.02, { part }), card('#fbf6ea', [soft([[at(0.335), y + 0.09], [at(0.392), y + 0.076], [at(0.402), y + 0.04], [at(0.375), y + 0.024], [at(0.352), y + 0.05]], 4), ...(n % 2 ? [] : [soft([[at(0.3), y + 0.087], [at(0.335), y + 0.092], [at(0.35), y + 0.052], [at(0.325), y + 0.05]], 3)])], lift + 0.0145, 0.02, { part, thick: 0.004 }), card('#4a3430', [ribbon([[at(0.302), y + 0.068], [at(0.318), y + 0.066]], 0.003)], lift + 0.0148, 0.02, { part, thick: 0.0015 }),
        card(blanket, [soft([[at(-0.47), y + 0.004], [at(-0.48), y + 0.05], [at(-0.44), y + 0.086], [at(-0.4), y + 0.064], [at(-0.2), y + 0.055], [at(-0.05), y + 0.066], [at(0.1), y + 0.075], [at(0.22), y + 0.066], [at(0.26), y + 0.03], [at(0.25), y - 0.016], [at(0.05), y - 0.02], [at(-0.2), y - 0.012], [at(-0.44), y - 0.018]], 4)], lift + 0.013, 0.02, { part }), card(shift(blanket, -0.09), [ribbon([[at(-0.36), y + 0.056], [at(-0.3), y + 0.024]], 0.005, 0.002), ribbon([[at(-0.02), y + 0.062], [at(-0.05), y + 0.02]], 0.005, 0.002), ribbon([[at(0.13), y + 0.066], [at(0.12), y + 0.03]], 0.005, 0.002)], lift + 0.0195, 0.02, { part, thick: 0.0015 }), card('#efe6d2', [soft([[at(0.2), y + 0.069], [at(0.255), y + 0.052], [at(0.268), y - 0.012], [at(0.215), y - 0.016]], 3)], lift + 0.0196, 0.02, { part, thick: 0.004 }), ...(n % 3 === 1 ? [card('#b8392f', [box(at(-0.18), y + 0.012, 0.03, 0.01), box(at(-0.18), y + 0.002, 0.01, 0.03)], lift + 0.0198, 0.02, { part, thick: 0.0015 })] : []),
      ] : [card(blanket, [soft([[at(-0.4), y + 0.008], [at(-0.41), y + 0.04], [at(-0.36), y + 0.046], [at(-0.22), y + 0.046], [at(-0.18), y + 0.04], [at(-0.19), y + 0.008]], 3)], lift + 0.013, 0.02, { part }), card(shift(blanket, 0.12), [box2(-0.4, 0.022, -0.185, 0.026), box2(-0.4, 0.034, -0.185, 0.038)], lift + 0.0195, 0.02, { part, thick: 0.0015 })]),
    ];
  };
  const rack = (q: number, l: number, r: number, lift: number, from: number): Card[] => { const x = (l + r) / 2; const w = (r - l) * 0.9; return [
    ...[0.15, 0.4, 0.65].flatMap((y, n) => bunk(x, y, w, from + n, lift + 0.003, !(from === 0 && n === 2), q)),
    card(iron, [l + 0.014, r - 0.014].flatMap((a) => [box(a, 0, 0.017, 0.84), ...[0.15, 0.4, 0.65].map((y) => box(a, y - 0.01, 0.034, 0.012))]), lift + 0.034, 0.02), card(shift(iron, 0.13), [l + 0.014, r - 0.014].map((a) => box(a - 0.004, 0.01, 0.0035, 0.82)), lift + 0.0405, 0.01, { thick: 0.0015 }), card('#c9a874', [l + 0.05, r - 0.05].flatMap((a) => [0.41, 0.66].map((y) => box(a, y, 0.01, y > 0.6 ? 0.16 : 0.22))), lift + 0.001, 0.03, { thick: 0.003 }),
  ]; };
  return {
    layers: [
      stand(-0.6, [first, out('#8fa59a', [ridge(0.53, 0.025, 6, 1)], 0.02, 0.5), out('#9aa862', [ridge(0.49, 0.014, 8, 2)], 0.026, 0.3, speed(0.01, 9)), out('#4f6f4a', [-0.24, -0.17, -0.02, 0.06, 0.19].map((x) => turned(x, 0.47, [[0.004, 0], [0.005, 0.02], [0.02, 0.03], [0.022, 0.07], [0.008, 0.105]], 1, 3)), 0.0325, 0.2, speed(0.02, 5)), out('#6b4a36', [-0.2, -0.06, 0.08, 0.22].map((x) => box(x, 0.36, 0.007, 0.13)), 0.039, 0.1, speed(0.03, 3)), out('#7f8f4c', [ridge(0.435, 0.008, 14, 0)], 0.0455, 0.12, speed(0.03, 3))]),
      stand(-0.5, [
        // The wall of the carriage: boards below, enamel above, round under the roof.
        card(enamel, [{ ring: [[-HALF, 0], [HALF, 0], ...line(30, (t) => [HALF * (1 - 2 * t), high(HALF * (1 - 2 * t))] as [number, number])], holes: [window] }], 0, 0.1, { high: 1.1 }), card(shift(enamel, -0.07), [...count(17, (n) => { const x = -0.88 + n * 0.11; return Math.abs(x) < 0.17 ? rect(x - 0.002, 0.74, x + 0.002, high(x) - 0.02) : rect(x - 0.002, 0.33, x + 0.002, high(x) - 0.02); })], 0.0062, 0.1, { thick: 0.0015 }), card(wood, [rect(-HALF, 0, HALF, 0.32)], 0.0065, 0.08), card(shift(wood, -0.08), count(24, (n) => rect(-0.9 + n * 0.078, 0.02, -0.896 + n * 0.078, 0.31)), 0.0125, 0.08, { thick: 0.0015 }), card(shift(wood, 0.09), [rect(-HALF, 0.31, HALF, 0.332), rect(-HALF, 0, HALF, 0.022)], 0.0128, 0.07),
        card(shift(wood, 0.05), [{ ring: grown(window, 0.026), holes: [window] }, box(0, 0.374, 0.38, 0.02)], 0.0066, 0.06), card('#c9a045', [box(0, 0.555, 0.302, 0.007), circle(-0.1, 0.705, 0.008, 9), circle(0.1, 0.705, 0.008, 9)], 0.0132, 0.05, { thick: 0.003 }),
        // A blind half down, a leather strap, and the cross on the wall over it.
        card('#b5a57c', [rect(-0.148, 0.655, 0.148, 0.716)], 0.0045, 0.06), card('#8a5a3a', [box(0, 0.36, 0.016, 0.06), circle(0, 0.36, 0.011, 10)], 0.0195, 0.04, { thick: 0.003 }), card('#fbf6ea', [circle(0, 0.86, 0.072, 34)], 0.0066, 0.05), card('#c23a30', [box(0, 0.812, 0.032, 0.096), box(0, 0.844, 0.096, 0.032)], 0.0128, 0.04, { thick: 0.004 }),
        // Low windows of milk glass under the roof, and a rail with the coats of the bearers.
        ...[-1, 1].flatMap((q, n) => [glows('#dfeef0', [box(q * 0.42, 0.88, 0.2, 0.066), box(q * 0.67, 0.86, 0.2, 0.066)], 0.0066 + n * 0.0002, undefined, { part: `glass${n}`, ...(mood.time !== 'night' && { tone: { top: '#d6ecf2', glow: 0.75 } }) }), card(shift(wood, 0.05), [[0.42, 0.88], [0.67, 0.86]].map(([x, y]) => ({ ring: box(q * x, y - 0.012, 0.226, 0.09), holes: [box(q * x, y, 0.2, 0.066)] })), 0.0126 + n * 0.0002, 0.06, { thick: 0.004 }), card('#c9a045', [0.42, 0.67].flatMap((x, m) => [box(q * x, 0.88 - m * 0.02, 0.004, 0.066)]), 0.0127 + n * 0.0002, 0.05, { thick: 0.0015 })]),
        card(shift(enamel, 0.07), [band(high, -0.035, 0.012, HALF)], 0.0128, 0.08, { high: 1.1 }), card(iron, count(19, (n) => { const x = -0.87 + n * 0.0967; return circle(x, high(x) - 0.012, 0.005, 7); }), 0.0195, 0.07, { thick: 0.0015, high: 1.1 }),
      ]),
      stand(-0.4, [
        // Under the window a cupboard with a drawer, bottles, a basin, a roll of bandage; it is all held by a rail.
        card(shift(wood, 0.07), [rect(-0.165, 0, 0.165, 0.25)], 0, 0.05), card(shift(wood, -0.05), [box(-0.08, 0.025, 0.145, 0.14), box(0.08, 0.025, 0.145, 0.14), box(0, 0.178, 0.305, 0.05)], 0.0065, 0.04, { thick: 0.004 }), card('#c9a045', [box(0, 0.198, 0.04, 0.008), circle(-0.02, 0.1, 0.006, 9), circle(0.02, 0.1, 0.006, 9)], 0.011, 0.04, { thick: 0.003 }), card('#f1efe6', [rect(-0.178, 0.248, 0.178, 0.264)], 0.0066, 0.04),
        card('#7a4a2c', [turned(-0.135, 0.264, [[0.015, 0], [0.015, 0.044], [0.006, 0.054], [0.006, 0.068]], 1, 1)], 0.002, 0.03), card('#5f8f7c', [turned(-0.098, 0.264, [[0.014, 0], [0.014, 0.034], [0.006, 0.044], [0.006, 0.056]], 1, 1)], 0.0021, 0.03), card('#7fa8bc', [turned(-0.062, 0.264, [[0.013, 0], [0.013, 0.05], [0.005, 0.06], [0.005, 0.07]], 1, 1)], 0.0022, 0.03), card('#f6efdc', [box(-0.135, 0.276, 0.022, 0.018), box(-0.098, 0.273, 0.02, 0.014), box(-0.062, 0.28, 0.019, 0.018), circle(0.135, 0.283, 0.019, 16)], 0.0082, 0.02, { thick: 0.003 }), card('#d9cdb4', [{ ring: circle(0.135, 0.283, 0.012, 14), holes: [circle(0.135, 0.283, 0.007, 10)] }], 0.0115, 0.02, { thick: 0.0015 }), card('#e9eef0', [turned(0.05, 0.264, [[0.03, 0], [0.056, 0.03], [0.06, 0.034]], 1, 2)], 0.0024, 0.03), card('#3d6f9c', [rect(-0.007, 0.294, 0.107, 0.298)], 0.0085, 0.02, { thick: 0.0015 }), card('#c9a045', [rect(-0.176, 0.283, 0.176, 0.287), ...[-0.17, 0, 0.17].map((x) => box(x, 0.264, 0.005, 0.022))], 0.0148, 0.02, { thick: 0.0015 }),
      ]),
      stand(-0.3, [...rack(1, -0.9, -0.27, 0, 0), ...rack(-1, 0.27, 0.9, 0.0004, 3),
        // The lamp, that swings with the train.
        ...((): Card[] => { const move: Motion = { how: 'rock', far: 0.08, takes: 2.4, about: [0.19, 1.0] }; const [x, y] = [0.19, 0.89]; return [card(iron, [box(x, y + 0.03, 0.004, 0.11), [[x - 0.05, y], [x + 0.05, y], [x + 0.018, y + 0.034], [x - 0.018, y + 0.034]]], 0.03, 0.01, { part: 'lamp', move }), glows('#ffdf98', [turned(x, y - 0.036, [[0.008, 0], [0.021, 0.012], [0.02, 0.036]], 1, 2)], 0.024, [x, y - 0.015, 1.1, 0.6, '#ffc678'], { part: 'lamp', move })]; })()]),
      stand(0.46, [
        // On the floor: a pail, a pair of boots with a label, and a stretcher that is rolled up.
        ...k.piece('pail', -0.82, 0, 1, [['#4a4f57', 0, [ribbon(line(12, (t) => [0.052 * Math.cos(Math.PI * t), 0.1 + 0.05 * Math.sin(Math.PI * t)] as [number, number]), 0.005)]], ['#eef0ec', 0.003, [turned(0, 0, [[0.04, 0], [0.055, 0.1]], 1, 1)]], ['#3d6f9c', 0.0095, [box(0, 0.094, 0.114, 0.009), box(0, 0.004, 0.084, 0.006)]], ['#c23a30', 0.0097, [box(0, 0.036, 0.012, 0.038), box(0, 0.049, 0.038, 0.012)]], ['#f3ead6', 0.0025, [soft([[-0.045, 0.1], [-0.02, 0.125], [0.02, 0.118], [0.046, 0.1]], 3)]]]),
        ...k.piece('boots', 0.68, 0, 0.09, [['#4f3a2e', 0, [soft([[-0.3, 0.02], [-0.28, 0.4], [-0.3, 1.1], [0.02, 1.12], [0.04, 0.5], [0.2, 0.34], [0.52, 0.28], [0.6, 0.12], [0.56, 0.02]], 4), soft([[0.5, 0.02], [0.52, 0.4], [0.5, 1.04], [0.82, 1.06], [0.84, 0.5], [1.0, 0.34], [1.32, 0.28], [1.4, 0.12], [1.36, 0.02]], 4)]], ['#33262a', 0.006, [rect(-0.3, 0, 0.59, 0.07), rect(0.5, 0, 1.39, 0.07)]], ['#8a6a4a', 0.0062, [...many(5, (n) => ribbon([[-0.06, 0.5 + n * 0.11], [0.05, 0.53 + n * 0.11]], 0.03)), ...many(5, (n) => ribbon([[0.74, 0.48 + n * 0.11], [0.85, 0.51 + n * 0.11]], 0.03))]], ['#f3e8cc', 0.0098, [[[0.14, 0.9], [0.42, 0.98], [0.38, 1.24], [0.1, 1.16]]]]]),
        ...k.piece('roll', 0.87, 0, 1, [['#a87a50', 0, [box(-0.013, 0, 0.011, 0.3), box(0.013, 0, 0.011, 0.3)]], ['#cbb98c', 0.006, [soft([[-0.03, 0.03], [-0.033, 0.14], [-0.03, 0.26], [0.03, 0.26], [0.033, 0.14], [0.03, 0.03]], 3)]], ['#7a5236', 0.0125, [0.08, 0.2].map((y) => box(0, y, 0.066, 0.011))]]),
      ]),
    ],
    ground: k.ground(shift(wood, 0.05), 'planks', { on: [k.laid('#7f8a86', [[[-0.13, -0.5], [0.13, -0.5], [0.26, 0.7], [-0.26, 0.7]]]), k.laid('#96a19c', count(16, (n) => { const z = -0.45 + n * 0.072; const w = 0.115 + (z + 0.5) * 0.108; return rect(-w, z, w, z + 0.008); })), k.laid('#c9a045b0', [-1, 1].map((q): Ring => [[q * 0.13, -0.5], [q * 0.138, -0.5], [q * 0.273, 0.7], [q * 0.26, 0.7]])), ...k.sunlit(rect(-0.15, 0.41, 0.15, 0.72), 1, 2, { from: -0.24, deep: 0.4, much: 0.9 })] }),
    rows: { ...k.rows(0.62, 0.74), back: k.row(-0.35, 0.1, 0.22, [[-1, 1]]), middle: k.row(-0.02, 0.05, 0.3) },
    fire: lit ? k.burning([0, 0.8, -0.05], 0.95, '#ffc98a') : k.burning([0, 0.85, -0.05], 0.2, '#ffd9a0'),
  };
});

/* ---- Up in a watchtower ---- */

const watchtowerInside: Place = {
  when: 'up in a small watchtower of wood and bamboo, seen from inside: bags of sand, a lantern, a radio, a ladder through the floor, under the roof the flat fields far below, water that shines between the dykes, a road, a village asleep; sentries, waiting for the attack, a night in the war (The Quiet American, Vietnam, the border war)',
  inside: true,
  make: (making) => {
    const { d, mood } = making;
    const out = outOf(making);
    const way = side(d);
    const night = mood.time === 'night';
    const [bamboo, thatch, sack] = pick(d, [['#b89a5a', '#a8854c', '#b8a47c'], ['#a89458', '#9a7a48', '#ada080'], ['#c0a060', '#b08f58', '#c0aa84']] as const);
    const TOP = 0.88;
    const H = 0.56;
    // Seen from above: strips of water and green that lie closer together the further they are.
    const plain = new Pile(out, 0.4);
    plain.put(1, '#6f8a62', [rect(-HALF, 0, HALF, H)]);
    const row = (n: number) => H - 0.004 - 0.4 * (1 - (1 - n / 8) ** 0.5) ** 0 * ((n / 8) ** 1.7);
    const vanish = way * 0.1;
    const fields: [Ring, number][] = [];
    for (let r = 0; r < 8; r++) { const [t, b] = [row(r), row(r + 1)]; const cols = 13 - r; for (let c = 0; c < cols; c++) { const at = (u: number, y: number): Spot => { const k = (H + 0.05 - y) / 0.42; return [Math.max(-HALF, Math.min(HALF, vanish + (u - 0.5) * (1.6 + 2.3 * k) * 1.05)), y]; }; const [u0, u1] = [(c + 0.07) / cols, (c + 0.93) / cols]; const ring: Ring = [at(u0, b + (t - b) * 0.12), at(u1, b + (t - b) * 0.12), at(u1, t - (t - b) * 0.08), at(u0, t - (t - b) * 0.08)]; if (ring[1][0] - ring[0][0] > 0.02) fields.push([ring, Math.floor(d() * 5)]); } }
    const shine = night ? blend(out.mood.low, '#cfe6ea', 0.35) : blend(out.mood.low, '#5fa3b5', 0.68);
    plain.put(2, shine, fields.filter(([, k]) => k < 3).map(([r]) => r), { thick: 0.003, tone: { ...out.mood.bare(shine, 0.3), glow: night ? 0.5 : 0.3 } }).put(2.1, '#8fae5a', fields.filter(([, k]) => k === 3).map(([r]) => r), { thick: 0.003 }).put(2.2, '#5f7f4c', fields.filter(([, k]) => k === 4).map(([r]) => r), { thick: 0.003 });
    // The light of the moon on the water, the road with its trees, a village with one lamp, hills on the horizon.
    plain.put(2.6, '#fff3cf', fields.filter(([r, k]) => k < 3 && Math.abs((r[0][0] + r[1][0]) / 2 + way * 0.16) < 0.13).map(([r]) => { const [cx, cy] = [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[2][1]) / 2]; return circle(cx, cy, (r[1][0] - r[0][0]) * 0.3, 14, 0.16); }), { thick: 0.0015, tone: { top: blend(mood.sun, '#ffffff', 0.3), glow: night ? 1 : 0.7 } });
    plain.put(3, '#c9ae80', [[[way * 0.5, 0.05], [way * 0.68, 0.05], [way * 0.36, 0.3], [way * 0.2, 0.47], [way * 0.12, H], [way * 0.108, H], [way * 0.17, 0.47], [way * 0.3, 0.3]]], { thick: 0.003 });
    const small = (x: number, y: number, h: number) => { plain.put(3.4, '#5a4a3a', [rope([[x, y], [x + h * 0.1, y + h * 0.75]], h * 0.06, h * 0.035)]).put(3.8, '#3f6a4a', [-0.2, 0.5, 1.2, 1.9, 2.6, 3.3].map((a) => rope(line(5, (t) => [x + h * 0.1 + Math.cos(a) * h * 0.34 * t, y + h * 0.75 + Math.sin(a) * h * 0.34 * t - h * 0.24 * t * t] as [number, number]), h * 0.07, h * 0.015))); };
    for (const [x, y, h] of [[way * 0.45, 0.24, 0.17], [way * 0.27, 0.38, 0.11], [way * 0.2, 0.45, 0.075], [-way * 0.5, 0.3, 0.14], [-way * 0.57, 0.31, 0.12], [-way * 0.34, 0.42, 0.08], [-way * 0.2, 0.47, 0.06], [way * 0.6, 0.42, 0.09]] as const) small(x, y, h);
    for (const [n, [x, y, s]] of ([[-0.42, 0.31, 0.06], [-0.32, 0.325, 0.048], [-0.38, 0.35, 0.04]] as const).entries()) { plain.put(3.6, '#a8865c', [box(way * x, y, s, s * 0.45)]).put(3.9, '#7a6244', [[[way * x - s * 0.68, y + s * 0.4], [way * x + s * 0.68, y + s * 0.4], [way * x + s * 0.3, y + s * 0.95], [way * x - s * 0.3, y + s * 0.95]]]); if (!n) plain.lit([box(way * x, y + s * 0.08, s * 0.2, s * 0.26)], 4.2, '#ffc45e', { part: 'village', shine: { at: [way * x, y + 0.02], wide: 0.4, much: 0.5, colour: '#ffb75a' } }); }
    // The parapet: bags of sand, three rows, each a little different, with their seams.
    const wall = new Pile(making, 0.08);
    const bags: [Ring, Ring, number][] = [];
    for (let r = 0; r < 3; r++) for (let x = -0.84 + (r % 2) * 0.08; x < 0.87; x += 0.163) { if (r === 2 && Math.abs(x - way * 0.24) < 0.1) continue; const [w, y, q] = [0.166 * between(d, 0.96, 1.05), 0.008 + r * 0.066, between(d, -0.004, 0.004)]; const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [Math.max(-HALF, Math.min(HALF, x + u * w)), y + v * 0.075 + u * q] as const); bags.push([at(soft([[-0.5, 0.16], [-0.52, 0.52], [-0.44, 0.88], [-0.2, 1], [0.2, 0.98], [0.45, 0.86], [0.52, 0.5], [0.49, 0.14], [0.3, 0], [-0.3, 0.02]], 3) as Spot[]), at([[-0.34, 0.78], [0.1, 0.86], [0.34, 0.8], [0.34, 0.76], [0.1, 0.81], [-0.34, 0.73]]), Math.floor(d() * 3)]); }
    wall.put(1, '#5a4c3c', [rect(-HALF, 0, HALF, 0.19)]);
    for (const n of [0, 1, 2]) wall.put(2 + n * 0.12, shift(sack, [-0.05, 0, 0.05][n]), bags.filter(([, , k]) => k === n).map(([r]) => r));
    wall.put(3, shift(sack, -0.12), bags.flatMap(([r, seam]) => [seam, circle((r[0][0] * 2 + r[r.length - 3][0]) / 3 + 0.012, r[4][1] - 0.016, 0.004, 6)]), { thick: 0.0015 });
    // Posts of bamboo with their knots, tied with rope; under the roof a beam, and the edge of the straw.
    const cane = (x: number, w: number, y0: number, y1: number, level: number) => wall.put(level, bamboo, [box(x, y0, w, y1 - y0)]).put(level + 0.4, shift(bamboo, 0.1), [box(x - w * 0.2, y0, w * 0.2, y1 - y0)], { thick: 0.0015 }).put(level + 0.6, shift(bamboo, -0.13), count(Math.floor((y1 - y0) / 0.115), (n) => box(x, y0 + 0.06 + n * 0.115, w * 1.12, 0.006)), { thick: 0.003 });
    for (const x of [-0.9, -0.34, 0.34, 0.9]) cane(x, 0.034, 0, TOP + 0.03, 4);
    wall.put(5, bamboo, [rect(-HALF, TOP - 0.03, HALF, TOP), rect(-HALF, 0.225, HALF, 0.247)]).put(5.4, shift(bamboo, -0.13), count(15, (n) => [box(-0.86 + n * 0.123, TOP - 0.032, 0.006, 0.034), box(-0.82 + n * 0.123, 0.223, 0.005, 0.026)]).flat(), { thick: 0.0015 }).put(6, '#d8c08c', [-0.9, -0.34, 0.34, 0.9].flatMap((x) => [TOP - 0.024, 0.228].flatMap((y) => [0, 1, 2].map((q) => beam([x - 0.022, y + q * 0.008 - 0.004], [x + 0.022, y + q * 0.008 + 0.004], 0.005)))), { thick: 0.003 });
    // Braces, and mats of split bamboo that hang down on both sides.
    for (const k of both) { wall.put(3.6, shift(bamboo, -0.05), [beam([k * 0.36, TOP - 0.15], [k * 0.5, TOP - 0.02], 0.018), beam([k * 0.32, TOP - 0.15], [k * 0.18, TOP - 0.02], 0.018), beam([k * 0.88, TOP - 0.15], [k * 0.74, TOP - 0.02], 0.018)]); const [l, r] = k > 0 ? [0.63, 0.88] : [-0.88, -0.63]; const low = k === way ? 0.45 : 0.6; wall.put(3, '#c9ab6c', [rect(l, low, r, TOP - 0.02)], { part: `mat${k}` }).put(3.3, '#a5854c', count(Math.floor((TOP - low) / 0.026), (n) => count(5, (m) => rect(l + ((m + (n % 2) * 0.5) * (r - l)) / 5.5, low + 0.004 + n * 0.026, l + ((m + 0.5 + (n % 2) * 0.5) * (r - l)) / 5.5, low + 0.017 + n * 0.026))).flat(), { part: `mat${k}`, thick: 0.0015 }).put(3.5, '#8a6a42', [rect(l - 0.006, low - 0.008, r + 0.006, low + 0.006)], { part: `mat${k}` }); }
    const roof = new Pile(making, 0.04);
    const fringe = (y: number, out2: number, deep: number): Ring => [[-0.98, y + 0.09], ...count(66, (n): Spot => [-0.98 + (n + 0.5) * (1.96 / 66), y - (n % 2 ? deep : 0) - between(d, 0, 0.012)]), [0.98, y + 0.09], [0.9 - out2, y + 0.17], [-0.9 + out2, y + 0.17]];
    roof.put(1, shift(thatch, -0.12), [fringe(TOP + 0.02, 0.0, 0.034)]).put(2, thatch, [fringe(TOP + 0.075, 0.05, 0.028)]).put(3, shift(thatch, 0.07), [fringe(TOP + 0.13, 0.12, 0.026)]).put(3.5, shift(thatch, -0.07), count(60, () => { const [x, y] = [between(d, -0.86, 0.86), TOP + between(d, 0.05, 0.25)]; return beam([x, y], [x + between(d, -0.006, 0.006), y + 0.035], 0.0032); }), { thick: 0.0015 });
    // The lantern on its hook.
    const lx = way * 0.2;
    const swing: Partial<Card> = { part: 'storm', move: { how: 'rock', far: 0.04, takes: 4, about: [lx, TOP - 0.02] } };
    roof.put(5, IRON, [box(lx, 0.735, 0.004, TOP - 0.74), { ring: lathe(lx, 0.7, [[0.03, 0], [0.034, 0.02], [0.022, 0.044], [0, 0.05]]), holes: [lathe(lx, 0.704, [[0.024, 0], [0.027, 0.016], [0.016, 0.036]])] }, ...both.map((k) => box(lx + k * 0.031, 0.61, 0.0045, 0.1)), box(lx, 0.6, 0.052, 0.022), box(lx, 0.69, 0.05, 0.014)], swing).lit([lathe(lx, 0.622, [[0.017, 0], [0.027, 0.028], [0.015, 0.068]])], 4, '#ffcf78', { ...swing, tone: { top: '#ffd98a', glow: 1.35 }, shine: { at: [lx, 0.65], wide: 1.3, much: 0.65, colour: '#ffb35a' } });
    // On the floor: a box with a field radio and a map, a rifle against the bags, the hole with the ladder.
    const mid = new Pile(making, 0.02);
    const bx = -way * 0.8;
    mid.put(3, '#7a7350', [box(bx, 0, 0.2, 0.12)]).put(3.5, shift('#7a7350', 0.08), [box(bx, 0.105, 0.21, 0.018), ...[-0.075, 0.075].map((q) => box(bx + q, 0, 0.013, 0.12)), box(bx, 0.045, 0.2, 0.008)], { thick: 0.004 }).put(4, '#4f5a48', [box(bx - 0.02, 0.123, 0.13, 0.085)], { part: 'radio' }).put(4.5, '#2f352e', [circle(bx - 0.05, 0.165, 0.022, 16), box(bx + 0.017, 0.172, 0.05, 0.018)], { part: 'radio', thick: 0.003 }).lit([box(bx + 0.017, 0.174, 0.046, 0.014)], 4.8, '#ffe08a', { part: 'radio', thick: 0.0015 }).put(4.8, '#c9c2a4', [circle(bx - 0.001, 0.147, 0.007, 9), circle(bx + 0.02, 0.147, 0.007, 9), circle(bx + 0.039, 0.147, 0.007, 9)], { part: 'radio', thick: 0.003 }).put(3.8, '#3a3f38', [beam([bx - 0.075, 0.2], [bx - 0.098, 0.5], 0.0045)], { part: 'radio' });
    prop(mid, 'rifle', way * 0.8, 0.0, 0.085, { way, level: 4, lean: -way * 1.32 });
    const edge = new Pile(making, 0);
    const hx = way * 0.78;
    edge.put(3, bamboo, [beam([hx - 0.06, 0], [hx - 0.054, 0.25], 0.02), beam([hx + 0.06, 0], [hx + 0.054, 0.25], 0.02)]).put(3.5, shift(bamboo, 0.07), [0.05, 0.12, 0.19].map((y) => box(hx, y, 0.15, 0.018))).put(4, '#d8c08c', [0.05, 0.12, 0.19].flatMap((y) => both.map((k) => box(hx + k * 0.057, y - 0.003, 0.03, 0.024))), { thick: 0.003 });
    const kx = -way * 0.78;
    edge.put(3, '#6d7a5c', [[[kx - 0.062, 0.004], [kx + 0.062, 0.004], ...line(12, (t) => [kx + 0.052 * Math.cos(t * Math.PI), 0.014 + 0.062 * Math.sin(t * Math.PI)] as [number, number])]]).put(3.5, shift('#6d7a5c', -0.1), [rope(line(8, (t) => [kx - 0.05 + 0.1 * t, 0.032 + 0.012 * Math.sin(t * Math.PI)] as [number, number]), 0.006), ...count(5, (n) => beam([kx - 0.03 + n * 0.015, 0.042], [kx - 0.026 + n * 0.013, 0.06], 0.004))], { thick: 0.0015 }).put(3, '#a3a08c', [box(kx - way * 0.13, 0, 0.052, 0.056)]).put(3.5, '#7f7d6c', [box(kx - way * 0.13, 0.05, 0.056, 0.008), box(kx - way * 0.13, 0.024, 0.052, 0.004)], { thick: 0.003 }).put(2.5, '#7f7d6c', [{ ring: circle(kx - way * 0.166, 0.03, 0.017, 14), holes: [circle(kx - way * 0.166, 0.03, 0.01, 12)] }]);
    const far = heaven(out, { high: 1.1, clouds: 2, sunAt: [-way * 0.14, 0.74], more: [card(land(HALF, (x) => H + 0.035 + 0.05 * Math.max(0, Math.sin(x * 3 + way)) + 0.015 * Math.sin(x * 9)), out.mood.tone('#6f8a98', 0.8, { high: 0.7 }), 0.055)] });
    return {
      layers: [daylit(lower(far, TOP - 0.02), making, 0.85, 0.25), { ...plain.layer(-0.5, 81, -1), cards: [...daylit(plain.layer(-0.5, 81, -1), making, 0.55, 0.22).cards, ...falling(out, [-0.88, 0.1, 0.88, TOP - 0.02], 0.1)] }, wall.layer(-0.27, 81, -1), roof.layer(-0.2, 81, -1), mid.layer(-0.1, 80, -1), edge.layer(0.5)],
      ground: ground({ ...mood, weather: 'clear' }, '#a8895c', '#8f7450', 0.1, 'boards', false, [{ colour: thin('#5a4632', 0.5), shapes: count(15, (n) => ({ ring: box(-0.91 + n * 0.13, -0.3, 0.007, 1.02) })) }, { colour: thin('#d3b57c', 0.4), shapes: count(15, (n) => ({ ring: box(-0.875 + n * 0.13, -0.3, 0.03, 1.02) })) }, { colour: '#1f1a1c', shapes: [{ ring: rect(hx - 0.14, 0.42, hx + 0.14, 0.62) }] }, ...pools(mood, [[lx, 0.0]], 0.42)]),
      rows: rows({ back: { z: -0.35, taken: [[-1, 1]] }, middle: { z: 0.0, taken: [beside(bx - 0.1, bx + 0.1)] }, front: { z: 0.26 }, air: { z: -0.42, on: () => 0.66 } }),
      fire: { at: [lx, 0.55, 0.05], colour: '#ffb35e', much: night ? 1.5 : 0.35 + mood.dark },
    };
  },
};

/* ---- The Great Exhibition ---- */

const crystalPalace = room('inside the Crystal Palace, the Great Exhibition of 1851: a hall of glass and iron, higher than the full-grown elm that stands under its round roof, galleries on slender columns with red cloth, flags of all countries, a fountain of glass, marble figures, palms; a world fair, Victoria, the pride of steam and trade (At Home, Bill Bryson); for plants take "glasshouse"', (k) => {
  const { d, mood, card, lit } = k;
  const [iron, cloth, line2] = pick(d, [['#e6ece6', '#b03a34', '#4f86a8'], ['#dfe8ea', '#a8363a', '#5a8f7c'], ['#ece9dc', '#b8433a', '#5a7fae']] as const);
  const gold = '#d8a83e';
  const [spring, R] = [0.62, 0.62];
  const vault = (x: number) => spring + R * Math.sqrt(Math.max(0, 1 - (x / (HALF + 0.004)) ** 2)) * 0.98;
  const [first, ...world] = k.outside({ sun: [[-0.46, 1.02], [0.44, 1.02]], half: 0.9, high: 1.1, land: 'none', from: 0.3 });
  const skin: Ring = [[-HALF, 0], [HALF, 0], ...line(44, (t) => { const x = HALF * (1 - 2 * t); return [x, vault(x) - 0.012] as [number, number]; })];
  // The end of the hall: a fan of glass over upright panes.
  const at = (a: number, r: number): Spot => [(HALF - 0.004) * r * Math.cos(a), spring + R * 0.98 * r * Math.sin(a)];
  const fan = count(16, (n) => count(3, (m) => [n, m] as const)).flat().map(([n, m]): Ring => { const [a, b] = [((n + 0.07) / 16) * Math.PI, ((n + 0.93) / 16) * Math.PI]; const [r0, r1] = [[0.24, 0.47], [0.5, 0.71], [0.74, 0.955]][m]; return [...line(3, (t) => [...at(mix(a, b, t), r1)] as [number, number]), ...line(3, (t) => [...at(mix(b, a, t), r0)] as [number, number])]; });
  const uprights = count(20, (n) => count(3, (m) => [n, m] as const)).flat().map(([n, m]): Ring => { const x = -HALF + 0.018 + n * 0.0912; return rect(x, 0.05 + m * 0.187, x + 0.078, 0.05 + m * 0.187 + 0.172); });
  const HEADS = [[0, 0.84, 0.17], [-0.19, 0.7, 0.15], [0.19, 0.72, 0.15], [-0.11, 0.86, 0.12], [0.12, 0.87, 0.12], [-0.31, 0.6, 0.14], [0.32, 0.62, 0.14], [-0.24, 0.85, 0.12], [0.26, 0.86, 0.12], [0, 0.66, 0.15], [0.0, 0.96, 0.14]] as const;
  /** The elm, green as in the park where it always stood. */
  const elm = (): Card[] => {
    const all = boughs(d, 0, 0, 0.3, Math.PI / 2, 0.085, 4, 0.5).filter((b) => b.to[1] < 0.5 || HEADS.some(([x, y, r]) => Math.hypot(b.to[0] - x, b.to[1] - y) < r * 0.85));
    const part = 'elm';
    const heads = HEADS;
    const crown = (x: number, y: number, r: number, bumps = 11): Ring => bush(d, x, y, r, bumps, 0.86);
    const move: Motion = { how: 'rock', far: 0.006, takes: 7, about: [0, 0] };
    return [card('#6b5040', all.map((b) => rope([b.from, b.to], b.wide, b.end)).concat([[[-0.085, 0], [0.085, 0], [0.036, 0.075], [-0.036, 0.075]]]), 0, 0.1, { part }), card('#8f7058', all.filter((b) => b.wide > 0.03).map((b) => rope([b.from, b.to].map(([x, y]) => [x - b.wide * 0.22, y] as const), b.wide * 0.22, b.end * 0.2)), 0.0065, 0.1, { part, thick: 0.003 }), card('#4f7f46', heads.map(([x, y, r]) => crown(x, y, r)), 0.0095, 0.12, { part, move, high: 1 }), card('#6f9f54', heads.map(([x, y, r]) => crown(x - r * 0.16, y + r * 0.18, r * 0.72, 9)), 0.0155, 0.1, { part, move, high: 1 }), card('#9cc06a', heads.flatMap(([x, y, r]) => count(11, () => leaf(x + between(d, -0.75, 0.6) * r, y + between(d, -0.4, 0.75) * r, 0.03, between(d, 0, 6.28)))), 0.0215, 0.08, { part, move, thick: 0.003, high: 1 })];
  };
  const FLAGS = [['#c23a33', '#f6efe0', '#2f5a95'], ['#2f5a95', '#f6efe0', '#c23a33'], ['#3f7a52', '#f6efe0', '#c23a33'], ['#e0ac3c', '#2a2c34', '#c23a33'], ['#f6efe0', '#2f6fa0', '#f6efe0'], ['#c23a33', '#e0ac3c', '#c23a33']] as const;
  const flagOf = (x: number, y: number, s: number, n: number, lift: number, q: number): Card[] => { const f = FLAGS[n % FLAGS.length]; const part = `flag${n}`; const move: Motion = { how: 'rock', far: 0.03, takes: 4 + (n % 3) * 0.6, about: [x, y + s], after: n }; const wave = (v: number, u: number): Spot => [x + q * u * s * 1.35, y + v * s - 0.03 * s * Math.sin(u * 5) - u * s * 0.16]; const strip = (a: number, b: number): Ring => [...line(6, (t) => [...wave(b, t)] as [number, number]), ...line(6, (t) => [...wave(a, 1 - t)] as [number, number])]; return [card('#8a6242', [box(x, y - s * 0.35, 0.006, s * 1.45)], lift, 0.04, { part, thick: 0.004 }), card(gold, [circle(x, y + s * 1.12, 0.008, 9)], lift + 0.0045, 0.04, { part, thick: 0.003 }), ...f.map((c, m) => card(c, [strip(1 - (m + 1) / 3, 1 - m / 3)], lift + 0.005 + m * 0.00012, 0.04, { part, move, thick: 0.004 }))]; };
  /** A slice of the galleries: slender columns, two floors with railings, red cloth over them, girders above. */
  const gallery = (l: number, r: number, scale: number, far: number, n: number): Card[] => [-1, 1].flatMap((q, m) => {
    const x = (u: number) => q * mix(l, r, u);
    const [f1, f2, top] = [0.27 * scale, 0.5 * scale, 0.72 * scale];
    const cols = [0.05, 0.5, 0.95].filter((u) => mix(l, r, u) < 0.925);
    const lift = m * 0.0004;
    const span = (y: number, h: number): Ring => rect(Math.min(x(0), x(1)), y, Math.max(x(0), x(1)), y + h);
    return [
      card(blend('#d9b98c', line2, 0.22), [span(0, top)], lift, far, { tone: { top: blend('#e3c79a', line2, 0.15), low: blend('#b58a62', cloth, 0.2), high: top, glow: 0.16 } }), card('#f3e3c4', count(3, (c) => { const c0 = x((c + 0.5) / 3); return turned(c0, 0.012, [[0.022, 0], [0.024, 0.02], [0.012, 0.026], [0.012, 0.05], [0.02, 0.085], [0.017, 0.125], [0.006, 0.132], [0.012, 0.146], [0.006, 0.162]].map(([a, b]) => [a * scale, b * scale] as const), 1, 3); }), 0.0065 + lift, far), card(cloth, count(3, (c): Ring => { const c0 = x((c + 0.5) / 3); return box(c0, 0, 0.056 * scale, 0.018); }), 0.0067 + lift, far),
      card('#c9a27a', count(5, (c) => { const c0 = x((c + 0.5) / 5); return [turned(c0, f1 + 0.004, [[0.012, 0], [0.018, 0.03], [0.008, 0.052], [0.012, 0.06]].map(([a, b]) => [a * scale, b * scale] as const), 1, 2)]; }).flat(), 0.0068 + lift, far), card(line2, count(4, (c) => { const c0 = x((c + 0.5) / 4); return box(c0, f2 + 0.0, 0.05 * scale, 0.1 * scale); }), 0.0069 + lift, far),
      card(iron, [span(f1 - 0.026, 0.028), span(f2 - 0.026, 0.028), span(top - 0.03, 0.036)], 0.0125 + lift, far), card(shift(iron, -0.12), [f1, f2, top - 0.004].flatMap((y) => count(7, (c) => beam([x(c / 7), y - 0.024], [x((c + 1) / 7), y - 0.002], 0.0032)).concat(count(7, (c) => beam([x(c / 7), y - 0.002], [x((c + 1) / 7), y - 0.024], 0.0032)))), 0.019 + lift, far, { thick: 0.0015 }),
      card(cloth, [f1, f2].flatMap((y) => count(3, (c): Ring => { const [a, b] = [x(c / 3), x((c + 1) / 3)]; const drop = 0.052 * scale; return [[a, y + 0.044], [b, y + 0.044], [b, y + 0.03], ...line(8, (t) => [mix(b, a, t), y + 0.03 - drop * Math.sin(t * Math.PI)] as [number, number]).slice(1, -1), [a, y + 0.03]]; })), 0.0205 + lift, far, { thick: 0.004 }), card(gold, [f1, f2].flatMap((y) => [span(y + 0.041, 0.0055), ...count(3, (c) => { const [a, b] = [x(c / 3), x((c + 1) / 3)]; const drop = 0.052 * scale; return rope(line(8, (t) => [mix(b, a, t), y + 0.033 - drop * Math.sin(t * Math.PI)] as [number, number]), 0.004); })]), 0.0248 + lift, far, { thick: 0.0015 }),
      card(iron, cols.map((u) => turned(x(u), 0, [[0.018, 0], [0.018, 0.02], [0.009, 0.034], [0.009, top - 0.05], [0.016, top - 0.034], [0.02, top - 0.028]].map(([a, b]) => [a * (0.7 + scale * 0.3), b] as const), 1, 1)), 0.027 + lift, far), card(line2, cols.flatMap((u) => [box(x(u), 0.05, 0.005, top - 0.11)]), 0.0335 + lift, far, { thick: 0.0015 }), card(shift(iron, 0.05), cols.flatMap((u) => [-1, 1].map((s) => rope(line(7, (t) => [x(u) + s * 0.06 * Math.sin((t * Math.PI) / 2), top - 0.1 + 0.07 * (1 - Math.cos((t * Math.PI) / 2))] as [number, number]), 0.007, 0.005))).map((ring) => within(ring, [-HALF, 0, HALF, 2])).filter((s) => s.length > 2), 0.0337 + lift, far, { thick: 0.003 }),
      ...flagOf(x(0.12), top + 0.02, 0.1 * scale, n * 2 + m, 0.0345 + lift, q), ...(scale > 0.9 ? [] : flagOf(x(0.62), top + 0.02, 0.085 * scale, n * 2 + m + 7, 0.0347 + lift, q)),
    ];
  });
  const water = '#bfe6f0';
  return {
    layers: [
      stand(-0.6, [{ ...first, shapes: [{ ring: skin }] }, ...world]),
      stand(-0.52, [
        card(iron, [{ ring: [[-HALF, 0], [HALF, 0], ...line(48, (t) => { const x = HALF * (1 - 2 * t); return [x, vault(x)] as [number, number]; })], holes: [...fan, ...uprights] }], 0, 0.14, { high: 1.2 }), card(line2, [...count(17, (n) => { const a = (n / 16) * Math.PI; return beam(at(a, 0.22), at(a, 0.97), 0.0045); })], 0.0065, 0.12, { thick: 0.0015, high: 1.2 }), card(shift(iron, 0.05), [rope(line(40, (t) => [...at(t * Math.PI, 0.985)] as [number, number]), 0.022), rope(line(24, (t) => [...at(t * Math.PI, 0.225)] as [number, number]), 0.014), rect(-HALF, spring - 0.016, HALF, spring + 0.014)], 0.0068, 0.12, { thick: 0.004, high: 1.2 }), card(gold, [star(0, spring + 0.075, 0.04, 8, 0.45), ...count(23, (n) => circle(-0.88 + n * 0.08, spring - 0.001, 0.006, 8))], 0.0112, 0.1, { thick: 0.003, high: 1.2 }),
      ]),
      stand(-0.44, elm()),
      stand(-0.35, gallery(0.4, 0.94, 0.82, 0.12, 0)),
      stand(-0.23, gallery(0.66, 0.94, 1.0, 0.05, 1)),
      stand(-0.14, [
        // The fountain of glass: basin on basin, and the water that falls from it.
        card('#cfc4ae', [turned(0, 0, [[0.19, 0], [0.2, 0.02], [0.185, 0.045]], 1, 1)], 0, 0.02, { part: 'fountain' }), card('#e9dfca', [rect(-0.205, 0.038, 0.205, 0.05), rect(-0.21, 0, 0.21, 0.01)], 0.0065, 0.02, { part: 'fountain', thick: 0.004 }), ...[['#a9d6e2', 1, 0.001, 0.25], ['#e9fbff', 0.62, 0.0072, 0.5]].map(([c, s, lift, glow]): Card => { const w = s as number; return { ...card(c as string, [turned(0, 0.05, [[0.05 * w, 0], [0.028 * w, 0.03], [0.022 * w, 0.075], [0.09 * w, 0.1], [0.105 * w, 0.112]], 1, 2), turned(0, 0.166, [[0.02 * w, 0], [0.014 * w, 0.05], [0.055 * w, 0.072], [0.064 * w, 0.08]], 1, 2), turned(0, 0.248, [[0.012 * w, 0], [0.01 * w, 0.03], [0.03 * w, 0.046], [0.01 * w, 0.075], [0.001, 0.1]], 1, 2)], lift as number, 0.02, { part: 'fountain' }), tone: { ...card(c as string, [], 0).tone, glow: glow as number } }; }),
        { ...card(water, [-1, 1].flatMap((q) => [[0.028, 0.33, 0.07], [0.055, 0.25, 0.115], [0.1, 0.165, 0.165]].map(([a, y, b]) => rope(line(9, (t) => [q * (a + (b - a) * t), y + 0.035 * Math.sin(t * 2.4) - (y - 0.05) * t ** 2.2] as [number, number]), 0.006, 0.003))), 0.0135, 0, { part: 'jets', thick: 0.0015 }), tone: { top: water, glow: 0.5 }, move: { how: 'bob', far: 0.006, takes: 1.2 } },
      ]),
      stand(0.46, [
        // In front: a red rope between posts of brass, a palm in a tub, a book that tells one what is where.
        ...[-1, 1].flatMap((q, n) => [card(gold, [0.56, 0.71].map((u) => turned(q * u, 0, [[0.026, 0], [0.024, 0.008], [0.007, 0.016], [0.006, 0.115], [0.013, 0.13], [0.009, 0.146], [0.001, 0.152]], 1, 2)), 0.004 + n * 0.0002, 0, { part: `rope${n}` }), card(cloth, [rope(sag([q * 0.56, 0.112], [q * 0.71, 0.112], 0.04), 0.014)], 0.0008 + n * 0.0002, 0, { part: `rope${n}` })]),
        card('#3f7a4c', count(9, (n) => frond(-0.84, 0.1, between(d, 0.16, 0.2), Math.PI * (0.05 + n * 0.1125), 0.12, 0.5).map(([a, b]) => [Math.max(-0.98, Math.min(0.98, a)), b] as const)), 0.0, 0, { part: 'tub' }), card('#6fa05a', count(6, (n) => frond(-0.84, 0.1, between(d, 0.14, 0.17), Math.PI * (0.12 + n * 0.152), 0.11, 0.45).map(([a, b]) => [Math.max(-0.98, a), b] as const)), 0.006, 0, { part: 'tub' }), card('#4f86a8', [turned(-0.84, 0, [[0.036, 0], [0.05, 0.09]], 1, 1)], 0.012, 0, { part: 'tub' }), card(gold, [box(-0.84, 0.086, 0.108, 0.01), box(-0.84, 0.02, 0.08, 0.005), star(-0.84, 0.052, 0.018, 5, 0.5)], 0.0185, 0, { part: 'tub', thick: 0.003 }),
        ...k.piece('marble', 0.845, 0, 1, [['#b08f74', 0, [box(0, 0, 0.1, 0.07)]], ['#cdb095', 0.006, [box(0, 0, 0.115, 0.012), box(0, 0.062, 0.112, 0.012)]], ['#f6f1e6', 0.004, [soft([[-0.045, 0.074], [-0.05, 0.11], [-0.03, 0.128], [-0.013, 0.134], [-0.013, 0.146], [-0.026, 0.158], [-0.028, 0.186], [-0.01, 0.202], [0.014, 0.2], [0.026, 0.184], [0.026, 0.17], [0.032, 0.163], [0.025, 0.158], [0.022, 0.148], [0.012, 0.146], [0.014, 0.134], [0.034, 0.126], [0.05, 0.108], [0.045, 0.074]], 3)]], ['#dcd3c2', 0.0105, [ribbon(soft([[-0.028, 0.18], [-0.012, 0.19], [0.012, 0.19], [0.026, 0.182]], 3), 0.006), ribbon(soft([[-0.04, 0.12], [-0.01, 0.1], [0.03, 0.095], [0.046, 0.1]], 3), 0.006, 0.003), circle(-0.03, 0.17, 0.012, 12)]]]),
      ]),
    ],
    ground: k.ground('#c4a07a', 'planks', { on: [k.laid(blend(cloth, '#7a2a2c', 0.2), [[[-0.17, -0.55], [0.17, -0.55], [0.36, 0.7], [-0.36, 0.7]]]), k.laid(gold, [-1, 1].map((q): Ring => [[q * 0.153, -0.55], [q * 0.16, -0.55], [q * 0.342, 0.7], [q * 0.328, 0.7]])), k.laid(shift(cloth, 0.08), many(8, (n) => { const z = -0.32 + n * 0.13; return star(0, z, 0.055 + (z + 0.5) * 0.03, 8, 0.5).map(([x, y]) => [x, z + (y - z) * 0.6] as const); })), ...(['clear', 'wind'].includes(mood.weather) ? [k.laid(lit ? '#c3d2ff20' : '#fff6cc40', many(5 * 4, (n): Ring => { const [c, r] = [(n % 5) - 2, Math.floor(n / 5)]; const z = -0.3 + r * 0.23; const x = c * 0.33 + r * 0.05; return [[x - 0.12, z], [x + 0.12, z], [x + 0.17, z + 0.19], [x - 0.07, z + 0.19]]; }))] : [])] }),
    rows: { ...k.rows(0.62, 0.9), back: k.row(-0.18, 0.08, 0.24, [[-1, -0.6], [-0.22, 0.22], [0.6, 1]]), middle: k.row(-0.02, 0.05, 0.3) },
    fire: lit ? k.burning([0, 0.7, -0.05], 0.6, '#ffd9a0') : undefined,
  };
});
/** Whatever the dice say, no bough grows further than the book is wide. */
const kept = (place: Place): Place => ({ ...place, make: (making) => {
  const setting = place.make(making);
  const near = ([x, y]: Spot): Spot => [Math.max(-1, Math.min(1, x)), y];
  const inside = (ring: Ring): Ring => (ring.some(([x]) => Math.abs(x) > 1) ? ring.map(near) : ring);
  return { ...setting, layers: setting.layers.map((l) => ({ ...l, cards: l.cards.map((c) => ({ ...c, shapes: c.shapes.map((o) => ({ ...o, ring: inside(o.ring) })) })) })) };
} });

export const FURTHER: Record<string, Place> = Object.fromEntries(Object.entries({
  ...Object.fromEntries(Object.entries({ veranda, 'old china': oldChina, 'southern harbour': southernHarbour, warship, rome, 'spanish village': spanishVillage, 'rice fields': riceFields, 'cave of shadows': caveOfShadows, 'poor suburb': poorSuburb, 'watchtower inside': watchtowerInside }).map(([name, place]) => [name, finished(place)])),
  ...Object.fromEntries(Object.entries({ 'old karoo': oldKaroo, 'table bay': tableBay, 'frozen river': frozenRiver }).map(([name, place]) => [name, outside(place)])),
  'chinese house': chineseHouse,
  dormitory, 'field hospital': fieldHospital,
  'ice garden': iceGarden,
  'domed library': domedLibrary,
  'laboratory without light': darkLaboratory,
  'operating train': operatingTrain,
  'crystal palace': crystalPalace,
} satisfies Record<string, Place>).map(([name, place]) => [name, kept(place)]));
