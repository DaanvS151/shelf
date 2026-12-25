/** Places that are no landscape and no town: other worlds, old wars, a circus, a stage, a table. */
import { arch, between, box, circle, cloud, hills, land, line, star, type Dice } from '../draw';
import type { Outline, Ring } from '../cut';
import { blend, shift } from '../colour';
import type { Mood } from '../mood';
import type { Tone } from '../paper';
import type { Card, Layer } from '../scene';
import { HALF, heaven, sheet as fold, type Making, type Place } from './common';

type Spot = readonly [number, number];
type Shapes = readonly (Outline | Ring)[];
const { PI, sin, cos, abs, max, min } = Math;

/** At the back every sheet leans as the sky does (80 degrees), or it would go through it when the book shuts. */
const sheet = (z: number, cards: Card[], degrees = z < -0.2 ? 80 : 78, way?: 1 | -1): Layer => fold(z, cards, degrees, way);

const pick = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];
const sideOf = (d: Dice): 1 | -1 => (d() < 0.5 ? -1 : 1);
/** Nothing may hang over the edge of the page: it would stick out of the shut book. */
const outline = (s: Outline | Ring): Outline => {
  const { ring, holes }: Outline = 'ring' in s ? s : { ring: s };
  return { ring: ring.map(([x, y]) => [max(-0.975, min(0.975, x)), y] as const), holes };
};
/** Cards on top of each other, the first at the back: close together, or they come through the cover when the book shuts. Shapes of one colour share a card: that is quicker to draw. */
const pile = (lift: number, ...all: [Shapes, Tone, Partial<Card>?][]): Card[] =>
  all.flatMap(([shapes, tone, more], n) => (shapes.length ? [{ shapes: shapes.map(outline), tone, lift: lift + n * 0.0088, ...more }] : []));

/** The upper half of an egg: the smaller `full`, the more it bulges. */
const dome = (x: number, y: number, wide: number, high: number, full = 1): Ring => line(20, (t) => [x + (wide / 2) * Math.sign(cos(PI * t)) * abs(cos(PI * t)) ** full, y + high * sin(PI * t)]);
/** Turned round 0, 0, then made larger, then put there. */
const put = (ring: Ring, x: number, y: number, size = 1, turn = 0, wide = size): Ring => ring.map(([a, b]) => [x + (a * cos(turn) - b * sin(turn)) * wide, y + (a * sin(turn) + b * cos(turn)) * size] as const);
/** A soft line through these spots. */
const bend = (spots: readonly Spot[], steps = 5): Spot[] =>
  spots.slice(0, -1).flatMap((b, n) => {
    const [a, c, e] = [spots[max(0, n - 1)], spots[n + 1], spots[min(spots.length - 1, n + 2)]];
    const on = (t: number, i: 0 | 1) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - e[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + e[i]) * t ** 3);
    return line(steps, (t) => [on(t, 0), on(t, 1)]).slice(0, n === spots.length - 2 ? undefined : -1);
  });
/** A strip of paper along a line: a rope, a branch, a road. */
function strip(spots: readonly Spot[], wide: (t: number) => number): Ring {
  const sides = spots.map(([x, y], n) => {
    const [a, b] = [spots[max(0, n - 1)], spots[min(spots.length - 1, n + 1)]];
    const half = max(0.0008, wide(n / (spots.length - 1)) / 2) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    return [[x - (b[1] - a[1]) * half, y + (b[0] - a[0]) * half], [x + (b[1] - a[1]) * half, y - (b[0] - a[0]) * half]] as const;
  });
  return [...sides.map((s) => s[0]), ...sides.map((s) => s[1]).reverse()];
}
const bar = (a: Spot, b: Spot, wide: number, end = wide) => strip([a, b], (t) => wide + (end - wide) * t);
/** A piece of a flat ring, from one angle to another. */
const hoop = (x: number, y: number, rx: number, ry: number, inner: number, from = 0, to = PI * 2, turn = 0): Ring => {
  const run = (k: number, t: number): [number, number] => [rx * k * cos(from + (to - from) * t), ry * k * sin(from + (to - from) * t)];
  return put([...line(40, (t) => run(1, t)), ...line(40, (t) => run(inner, 1 - t))], x, y, 1, turn);
};
/** From here in this direction, and then rolled up like a fern. */
function curl(from: Spot, heading: number, long: number, r: number, way: 1 | -1, turns = 1.2): Spot[] {
  const [a, b] = [from[0] + cos(heading) * long, from[1] + sin(heading) * long];
  const [x, y] = [a + cos(heading + (way * PI) / 2) * r, b + sin(heading + (way * PI) / 2) * r];
  const start = heading - (way * PI) / 2;
  return [from, [(from[0] + a) / 2, (from[1] + b) / 2], ...line(Math.round(turns * 16), (t) => [x + cos(start + way * t * turns * 2 * PI) * r * (1 - 0.72 * t), y + sin(start + way * t * turns * 2 * PI) * r * (1 - 0.72 * t)])];
}
/** Land with blades of grass on it, higher towards the edges so that the middle stays free. */
function grass(d: Dice, low: number, high: number, blades = 60): Outline {
  const lean = between(d, -0.3, 0.3);
  const top = line(blades, (t, n) => [HALF * (2 * t - 1), n]).flatMap(([x]) => {
    const h = between(d, 0.35, 1) * high * (0.35 + 0.65 * abs(x / HALF) ** 1.5);
    const w = (HALF / blades) * 0.9;
    const foot = low * (0.8 + 0.2 * cos(x * 3 + lean * 9));
    return [[x - w, foot], [x + h * (lean + between(d, -0.25, 0.25)), foot + h], [x + w, foot]] as Spot[];
  });
  return { ring: [[-HALF, 0], ...top.map(([x, y]) => [max(-HALF, min(HALF, x)), y] as const), [HALF, 0]] };
}
/** A bank of clouds from edge to edge. */
function bank(d: Dice, low: number, high: number, bumps: number): Outline {
  const humps = line(bumps, (t) => [HALF * (2 * t - 1) + between(d, -0.04, 0.04), between(d, 0.8, 1.25)]).map(([x, k]) => ({ x, r: ((HALF * 1.35) / bumps) * k, y: between(d, low, high) }));
  return land(HALF, (x) => max(low * 0.6, ...humps.map((h) => (abs(x - h.x) < h.r ? h.y - h.r * 0.6 + Math.sqrt(h.r ** 2 - (x - h.x) ** 2) : 0))), 130);
}
/** Heads in a row, over the line `y`, and all below them down to `foot`. */
function heads(d: Dice, from: number, to: number, r: number, y: (x: number) => number, foot: (x: number) => number): Ring {
  const count = Math.round((to - from) / (r * 2.5));
  const step = (to - from) / count;
  const top = Array.from({ length: count }, (_, n) => {
    const [x, up] = [from + step * (n + 0.5), between(d, 0, r * 0.7)];
    return [[x - step / 2, y(x)] as Spot, ...line(7, (t) => [x - cos(t * PI) * r, y(x) + up + r * 0.4 + sin(t * PI) * r]), [x + step / 2, y(x)] as Spot];
  }).flat();
  return [...top, ...line(20, (t) => [to + (from - to) * t, foot(to + (from - to) * t)])];
}
/** People in a row on a stand: their shoulders and all below them, and their faces. */
export function crowd(d: Dice, from: number, to: number, r: number, y: (x: number) => number, foot: (x: number) => number): { bodies: Ring; faces: Ring[]; some: Ring[] } {
  const count = Math.round((to - from) / (r * 2.7));
  const step = (to - from) / count;
  const all = Array.from({ length: count }, (_, n) => ({ x: from + step * (n + 0.5), up: between(d, 0, r * 0.8), scarf: d() < 0.4 }));
  const shoulders = ({ x, up }: (typeof all)[number]) => line(6, (t): [number, number] => [x - cos(t * PI) * step * 0.48, y(x) + up + sin(t * PI) * r * 0.9]);
  return {
    bodies: [...all.flatMap((one) => shoulders(one)), ...line(20, (t): [number, number] => [to + (from - to) * t, foot(to + (from - to) * t)])],
    faces: all.map(({ x, up }) => circle(x, y(x) + up + r * 1.5, r * 0.8, 10)),
    some: all.filter((one) => one.scarf).map((one) => [...shoulders(one), [one.x + step * 0.42, y(one.x) - r], [one.x - step * 0.42, y(one.x) - r]] as Spot[]),
  };
}
/** A heap of clouds that towers up: every lobe is round, and the whole a hill. */
function tower(d: Dice, x: number, y: number, wide: number, high: number, lobes = 7): Outline {
  const all = line(lobes - 1, (t) => [x + (t - 0.5) * wide * 0.84, y + high * 0.72 * sin(PI * (0.1 + 0.8 * t)) ** 1.3 * between(d, 0.86, 1.1)]).map(([a, b], n) => ({ x: a, y: b, r: (wide / lobes) * between(d, 0.85, 1.1) * (n === 0 || n === lobes - 1 ? 0.75 : 1) }));
  const top = line(90, (t): [number, number] => { const at = x + (t - 0.5) * wide; return [at, y + max(0.004, ...all.map((l) => (abs(at - l.x) < l.r ? l.y - y + Math.sqrt(l.r ** 2 - (at - l.x) ** 2) : 0)))]; });
  return { ring: [[x + wide / 2, y], [x - wide / 2, y], ...top] };
}
/** A tree without leaves. */
function bare(d: Dice, x: number, y: number, high: number, twigs = 4): Ring[] {
  const all: Ring[] = [];
  const grow = (from: Spot, a: number, long: number, wide: number, left: number) => {
    const to: Spot = [from[0] + cos(a) * long, from[1] + sin(a) * long];
    const by = between(d, -0.13, 0.13) * long;
    all.push(strip(bend([from, [(from[0] + to[0]) / 2 - sin(a) * by, (from[1] + to[1]) / 2 + cos(a) * by], to], 3), (t) => wide * (1 - 0.5 * t)));
    if (left) for (const way of [-1, 1]) grow(to, a + way * between(d, 0.25, 0.75) + (PI / 2 - a) * 0.12, long * between(d, 0.62, 0.82), wide * 0.55, left - 1);
  };
  all.push([[x - high * 0.07, y - 0.01], [x + high * 0.07, y - 0.01], [x + high * 0.03, y + high * 0.08], [x - high * 0.03, y + high * 0.08]]);
  grow([x, y], PI / 2 + between(d, -0.12, 0.12), high * 0.32, high * 0.075, twigs);
  return all;
}
/** A plume of smoke that leans with the wind, in one piece. */
function smoke(d: Dice, x: number, y: number, high: number, wide: number, lean = 0.3): Ring {
  const puffs = line(8, (t) => [t, 0]).map(([t], n) => ({ x: x + lean * high * t ** 1.5 + (n % 2 ? 1 : -1) * between(d, 0.08, 0.2) * wide * (0.5 + t), y: y + high * t, r: wide * (0.2 + 0.36 * t) * between(d, 0.88, 1.12) }));
  const last = puffs[8];
  const edge = (way: 1 | -1) => line(60, (t) => {
    const at = y + t * (high + last.r * 0.97);
    return [Math.max(...puffs.filter((p) => abs(p.y - at) < p.r).map((p) => way * p.x + Math.sqrt(p.r ** 2 - (p.y - at) ** 2)), way * (x + lean * high * t) + 0.01) * way, at];
  });
  return [...edge(1), ...edge(-1).reverse()];
}

const lit = (mood: Mood) => mood.dark > 0.3;
/** Glass or a lantern: it burns when it is dark. */
const lamp = (mood: Mood, colour = '#ffd27a', glow = 1.2, day = blend(colour, '#e9dcc0', 0.4)): Tone => (lit(mood) ? { top: colour, glow } : mood.tone(day));
/** What a lamp or a fire throws on everything near it, when it is dark. */
const light = (mood: Mood, at: [number, number, number], much: number, colour = '#ffcf90') => (lit(mood) ? { fire: { at, much: much * mood.dark, colour } } : {});
const shine = (mood: Mood, at: Spot, wide: number, much = 0.5, colour = '#ffc873'): Partial<Card> => (lit(mood) ? { shine: { at: [...at], wide, much, colour } } : {});

/** The same hour with other colours over it: tone looks at the ones it was made with. */
const tinted = (mood: Mood): Mood => ({
  ...mood,
  tone: (colour, far = 0, more = {}) => {
    const seen = blend(blend(colour, mood.over, mood.much * (mood.time === 'night' ? 1 : 0.5 + 0.5 * min(1, far * 2))), mood.haze, min(0.9, far * 0.75));
    return { top: seen, low: blend(seen, mood.haze, 0.1 + 0.3 * far), high: 0.35, ...more };
  },
});
/** A light of its own, whatever the hour is outside: in space and under the ground. */
const own = (mood: Mood, look: Pick<Mood, 'top' | 'low' | 'haze' | 'over' | 'much'>): Mood => tinted({ ...mood, ...look, time: 'night', weather: 'clear', dark: 1 });

/** A round planet: the disc, stripes across it, and its dark side. */
function globe(x: number, y: number, r: number, turn: number, bands: Spot[], dark: 1 | -1 = 1) {
  const on = (v: number) => Math.sqrt(max(0, r * r - v * v));
  return {
    disc: circle(x, y, r, 44),
    bands: bands.map(([a, b]) => put([...line(8, (t) => [on(r * (a + (b - a) * t)), r * (a + (b - a) * t)]), ...line(8, (t) => [-on(r * (b + (a - b) * t)), r * (b + (a - b) * t)])], x, y, 1, turn)),
    dark: put([...line(24, (t) => [r * cos(PI * (t - 0.5)), r * sin(PI * (t - 0.5))]), ...line(24, (t) => [r * 0.62 * cos(PI * (0.5 - t)), r * sin(PI * (0.5 - t))])], x, y, 1, dark > 0 ? -0.5 : PI + 0.5),
  };
}
const stars = (d: Dice, count: number, y: (x: number) => number, r = 0.013): Ring[] => Array.from({ length: count }, () => between(d, -0.88, 0.88)).map((x) => star(x, y(x), r * between(d, 0.6, 1.3)));

const space: Place = {
  when: 'in space, among planets and stars',
  make: ({ d, mood: day }) => {
    const [top, low, haze, warm, cool] = pick(d, [['#101542', '#43479c', '#7d62b8', '#e58a5a', '#5fb0b5'], ['#0d2145', '#2d6f8e', '#4a8fae', '#e8a24e', '#c9718a'], ['#1d1240', '#7a4790', '#b5689c', '#e9a765', '#5f9fc9']]);
    const mood = own(day, { top, low, haze, over: top, much: 0.12 });
    const s = sideOf(d);
    const [x, y, r] = [s * between(d, 0.42, 0.46), between(d, 0.72, 0.78), between(d, 0.17, 0.2)];
    const turn = s * between(d, 0.25, 0.45);
    const big = globe(x, y, r, turn, [[-0.62, -0.4], [-0.12, 0.14], [0.42, 0.56]], s);
    const small = globe(-s * 0.68, 0.86, 0.085, 0.4, [[-0.2, 0.25]], s);
    const near = globe(-s * 0.6, 0.42, 0.135, -s * 0.3, [[-0.55, -0.3], [0.1, 0.5]], s);
    const dust = (z: number, a: number, b: number, bumps: number, k: number, n: number) => {
      const ground = bank(d, a, b, bumps);
      const on = (at: number) => ground.ring.reduce((best, p) => (p[1] && abs(p[0] - at) < abs(best[0] - at) ? p : best), [9, 0] as Spot)[1];
      const colour = blend(top, haze, k);
      return sheet(z, pile(0, [[ground], { top: colour, low: blend(top, colour, 0.35), high: b * 1.2 }, { move: { how: 'drift', far: 0.014, takes: 11 + n * 2, after: n } }], [stars(d, 12, (at) => on(at) * between(d, 0.15, 0.8)), { top: '#ffe9b8', glow: 1.3 }, { thick: 0.003 }]));
    };
    return {
      layers: [
        heaven({ d, mood }, { clouds: 0, sun: false, more: pile(0.03,
          [[small.disc], mood.tone(cool, 0.15)], [small.bands, mood.tone(shift(cool, 0.1), 0.15)], [[small.dark], mood.tone(shift(cool, -0.14), 0.15)],
          [[strip([[s * -0.08, 1.12], [s * -0.2, 1.05], [s * -0.33, 0.94]], (t) => 0.004 + 0.03 * t), star(s * -0.34, 0.93, 0.045, 5, 0.5)], { top: '#fff2cf', glow: 1.4 }, { move: { how: 'drift', far: 0.05, takes: 17 }, shine: { at: [s * -0.34, 0.93], wide: 0.4, much: 0.5, colour: '#ffe9b8' } }]) }),
        sheet(-0.46, pile(0,
          [[hoop(x, y, r * 1.95, r * 0.56, 0.68, 0, PI, turn)], mood.tone(shift(warm, 0.12), 0.05)],
          [[big.disc], mood.tone(warm, 0), { shine: { at: [x, y], wide: r * 5, much: 0.3, colour: warm }, part: 'planet' }],
          [big.bands, mood.tone(shift(warm, 0.1), 0), { part: 'planet' }],
          [[big.dark], mood.tone(shift(warm, -0.16), 0.1), { part: 'planet' }],
          [[hoop(x, y, r * 1.95, r * 0.56, 0.68, PI, PI * 2, turn)], mood.tone(shift(warm, 0.16), 0)])),
        dust(-0.4, 0.22, 0.38, 7, 0.95, 1),
        sheet(-0.22, pile(0, [[near.disc], mood.tone(cool, 0.05)], [near.bands, mood.tone(shift(cool, 0.1), 0.05)], [[near.dark], mood.tone(shift(cool, -0.15), 0.1)]).map((c) => ({ ...c, part: 'near', move: { how: 'bob', far: 0.012, takes: 9 } }))),
        dust(-0.16, 0.08, 0.17, 6, 0.62, 2),
        dust(0.48, 0.05, 0.1, 9, 0.3, 3),
      ],
      ground: { colour: blend(top, low, 0.3), far: low },
      rows: {
        back: { z: -0.3, on: () => 0.2, far: 0.3, tall: 0.2 },
        middle: { z: -0.08, on: () => 0.08, far: 0.08, tall: 0.3 },
        front: { z: 0.28, on: () => 0.03, far: 0, tall: 0.36 },
        air: { z: -0.12, on: () => 0.56, far: 0, tall: 0.3 },
      },
      falls: 'stars',
      light: { dark: 1, key: '#eceaff', much: 2.7, sky: '#a3aef2', floor: '#4a4a98', soft: 1.6, behind: blend(top, '#05060f', 0.45) },
    };
  },
};

/** A pillar of rock that the wind has eaten at, with a stone balanced on it. */
function spire(d: Dice, x: number, wide: number, high: number): { rock: Ring; bands: Ring[] } {
  const lean = between(d, -0.08, 0.08);
  const half = bend([1.5, 1.05, 0.8, 0.92, 0.62, 0.7, 0.44, 0.36, 0.74, 0.8, 0.5, 0.1].map((k, n): Spot => [(wide / 2) * k * between(d, 0.92, 1.08), high * [0, 0.08, 0.24, 0.36, 0.5, 0.6, 0.72, 0.78, 0.83, 0.9, 0.97, 1][n]]), 4);
  const at = (k: number, way: 1 | -1): Spot => [x + way * half[k][0] + lean * half[k][1], half[k][1]];
  const count = half.length - 1;
  return {
    rock: [...half.map((_, k) => at(k, 1)), ...half.map((_, k) => at(count - k, -1))],
    bands: [6, 13, 20].map((k) => [at(k, -1), at(k + 1, -1), at(k + 2, -1), at(k + 3, -1), [x + lean * high * 0.5, at(k + 2, 1)[1]], at(k + 2, 1), at(k + 1, 1), at(k, 1), [x + lean * high * 0.5, at(k, 1)[1] - high * 0.015]]),
  };
}

const planet: Place = {
  when: 'on a strange planet, science fiction',
  make: ({ d, mood: plain }) => {
    const [air, dust, rock, plant] = pick(d, [['#3f8f94', '#f0a184', '#b8523f', '#2f8a83'], ['#a05a92', '#f3c07e', '#5a4a92', '#d9596a'], ['#d08a4a', '#f4dc9c', '#3f7a78', '#a8456a']]);
    const night = plain.time === 'night';
    // The blue of our night would turn this red earth grey, so here the dark is violet.
    const mood = tinted({ ...plain, top: blend(plain.top, air, 0.6), low: blend(plain.low, night ? shift(dust, -0.2) : dust, 0.5), haze: blend(plain.haze, dust, 0.4), ...(night && { over: '#53265e', much: 0.42 }) });
    const s = sideOf(d);
    const [x, y, r] = [s * between(d, 0.36, 0.44), 0.78, between(d, 0.22, 0.26)];
    const moon = globe(x, y, r, 0.4 * s, [], s);
    const ruts = [[-0.4, 0.3, 0.2], [0.1, -0.2, 0.14], [0.2, 0.45, 0.1], [-0.35, -0.35, 0.12]].map(([a, b, c]) => circle(x + a * r, y + b * r, c * r, 18, 0.85));
    const far = (c: string, f: number, more?: Partial<Tone>): Tone => { const t = mood.tone(c, 0, more); return { ...t, top: blend(t.top, mood.low, f), low: blend(t.low ?? t.top, mood.low, min(0.95, f + 0.15)) }; };
    const rocks = (z: number, spots: Spot[], wide: number, f: number, low: number) => {
      const all = spots.map(([at, high]) => spire(d, at, wide * between(d, 0.8, 1.25), high));
      return sheet(z, pile(0, [all.map((a) => a.rock), far(rock, f, { high: 0.5 })], [all.flatMap((a) => a.bands), far(shift(rock, 0.1), f)], [[hills(d, HALF, low, low * 2, 1.6)], far(shift(dust, -0.1), f)]));
    };
    // Plants like sea lilies: a handful of stalks from one foot, each with a light at its end.
    const lilies = [-s * 0.74, s * 0.8].map((at, n) => ({ at, stalks: [-0.95, -0.45, 0.05, 0.5, 0.9].map((a, k) => { const h = [0.44, 0.3][n] * [0.62, 0.86, 1, 0.8, 0.55][k] * between(d, 0.9, 1.1); return bend([[at + a * 0.02, 0], [at + a * h * 0.18, h * 0.5], [at + a * h * 0.6, h * 0.9], [at + a * h * 0.86, h * (0.94 - abs(a) * 0.1)]], 6); }) }));
    return {
      layers: [
        heaven({ d, mood }, { sun: false, clouds: 1, more: pile(0.022,
          [[circle(-s * 0.5, 0.98, 0.075, 30)], lamp(mood, '#ffe2b4', 0.9, blend(mood.low, '#ffffff', 0.4))],
          [[moon.disc], lamp(mood, '#f7d9b8', 0.75, blend(mood.low, '#ffffff', 0.5)), shine(mood, [x, y], r * 4.5, 0.4, '#ffd9b0')],
          [[moon.dark, ...ruts], lit(mood) ? { top: blend('#f7d9b8', mood.top, 0.35), glow: 0.6 } : { top: blend(mood.low, mood.top, 0.35) }]) }),
        rocks(-0.46, [[-0.7, 0.45], [-0.48, 0.62], [-0.16, 0.34], [0.2, 0.42], [0.52, 0.66], [0.74, 0.5]], 0.15, 0.55, 0.12),
        rocks(-0.24, [[s * 0.66, 0.6], [s * 0.84, 0.4], [-s * 0.8, 0.44]], 0.17, 0.2, 0.05),
        sheet(0.08, [
          ...lilies.flatMap(({ at, stalks }, n) => {
            const more: Partial<Card> = { part: `lily${n}`, move: { how: 'rock', far: 0.025, takes: 6 + n, about: [at, 0], after: n * 2 } };
            return pile(n * 0.004, [stalks.map((p) => strip(p, (t) => 0.024 - 0.015 * t)), mood.tone(plant, 0.02, { high: 0.3 }), more],
              [stalks.map((p, k) => circle(...p.at(-1)!, [0.02, 0.026, 0.034, 0.025, 0.018][k], 18)), lamp(mood, '#ffe08a', 1.3), { ...more, ...shine(mood, stalks[2].at(-1)!, 0.6, 0.45) }],
              [[dome(at, 0, 0.15, 0.055), dome(at + 0.12, 0, 0.09, 0.034)], mood.tone(shift(plant, -0.08), 0.02), { part: `lily${n}` }]);
          }),
        ]),
        sheet(0.48, pile(0,
          [[hills(d, HALF, 0.05, 0.1, 1.8)], mood.tone(blend(dust, rock, 0.6), 0)],
          [[[-0.76, 0.15], [-0.66, 0.1], [0.62, 0.08], [0.72, 0.12], [0.83, 0.17]].map(([at, h]) => dome(at, 0.04, h * 0.8, h, 0.6)), mood.tone(plant, 0, { high: 0.2 })],
          [[[-0.76, 0.15], [0.83, 0.17], [0.72, 0.12]].flatMap(([at, h]) => [[-0.2, 0.6], [0.14, 0.75], [0.2, 0.4], [-0.08, 0.32]].map(([a, b]) => circle(at + a * h, 0.04 + b * h, h * 0.055, 10))), lamp(mood, '#ffe08a', 1.2)])),
      ],
      ground: { colour: mood.tone(dust).top, far: far(dust, 0.4).top, drawn: 'sand' },
      rows: {
        back: { z: -0.34, on: () => 0.1, far: 0.4, tall: 0.2 },
        middle: { z: -0.06, on: () => 0, far: 0.1, tall: 0.3, taken: [[-0.95, -0.6], [0.6, 0.95]] },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.38, on: () => 0.68, far: 0.15, tall: 0.24 },
      },
      ...light(mood, [s * 0.62, 0.4, 0.2], 0.9, '#ffe0a0'),
      light: { behind: blend(plain.light.behind, air, 0.25), ...(night && { key: '#ffdcd8', much: 2.5, floor: '#7a4a78' }) },
    };
  },
};

/** A long flag that hangs from a cross-bar, with a sign on it. */
function banner(mood: Mood, x: number, high: number, colour: string, n: number, sign: Ring): Card[] {
  const w = high * 0.3;
  const move: Card['move'] = { how: 'rock', far: 0.018, takes: 4 + n, about: [x, 0], after: n * 1.3 };
  const cloth: Ring = [[x - w / 2, high * 0.93], [x + w / 2, high * 0.93], [x + w * 0.46, high * 0.4], [x + w * 0.24, high * 0.45], [x, high * 0.34], [x - w * 0.24, high * 0.45], [x - w * 0.46, high * 0.4]];
  return pile(n * 0.006, [[bar([x, 0], [x, high], 0.016), bar([x - w * 0.62, high * 0.93], [x + w * 0.62, high * 0.93], 0.014), star(x, high * 1.03, 0.032, 4, 0.45)], mood.tone('#7a5230'), { move, part: `banner${n}` }], [[cloth], mood.tone(colour, 0, { high: high * 0.8 }), { move, part: `banner${n}` }], [[put(sign, x, high * 0.7, w * 0.3), bar([x - w * 0.49, high * 0.88], [x + w * 0.49, high * 0.88], 0.012)], mood.tone('#f0dcae'), { move, part: `banner${n}` }]);
}

const battlefield: Place = {
  when: 'a battlefield long ago: knights, armies, spears and banners',
  make: (making) => {
    const { d, mood } = making;
    const [mine, theirs] = pick(d, [['#a8322d', '#2f5489'], ['#2c5f73', '#b8862e'], ['#7a2f4a', '#3f6b43']]);
    const ridge = hills(d, HALF * 0.98, 0.26, 0.42, 1.1);
    const on = (x: number) => ridge.ring.reduce((best, p) => (abs(p[0] - x) + (p[1] ? 0 : 9) < abs(best[0] - x) + (best[1] ? 0 : 9) ? p : best))[1];
    // Companies with gaps between them, each with its pikes at its own slant and one flag.
    const troops = [-0.72, -0.4, -0.1, 0.22, 0.5, 0.78].map((x) => ({ x: x + between(d, -0.04, 0.04), wide: between(d, 0.07, 0.115), lean: between(d, -0.16, 0.16) }));
    const pikes = troops.flatMap(({ x, wide, lean }) => line(7, (t) => [x + (2 * t - 1) * wide * 0.9, between(d, 0.13, 0.21)]).map(([at, h]) => ({ at, h, lean: lean + between(d, -0.05, 0.05) })));
    const troop = ({ x, wide }: (typeof troops)[number]) => heads(d, x - wide, x + wide, 0.017, (at) => on(at) + 0.025, (at) => on(at) - 0.05);
    const tents = [[-0.62, 0.36], [-0.32, 0.25], [0.36, 0.28], [0.66, 0.38]].map(([x, h]) => [x + between(d, -0.03, 0.03), h * between(d, 0.92, 1.08)] as Spot);
    const roof = (x: number, h: number, a: number, b: number): Ring => [[x, h], [x + h * 0.5 * a, h * 0.56], [x + h * 0.44 * a, h * 0.48], [x + h * 0.44 * b, h * 0.48], [x + h * 0.5 * b, h * 0.56]];
    const shield = (k: number) => put([[-0.075, 0.08], [0, 0.065], [0.075, 0.08], ...line(10, (t) => [0.075 * cos((t * PI) / 2) ** 0.7, -0.1 * sin((t * PI) / 2)]), ...line(10, (t) => [-0.075 * cos(((1 - t) * PI) / 2) ** 0.7, -0.1 * sin(((1 - t) * PI) / 2)])], 0.8, 0.14, k, 0.2);
    const sign = pick(d, [star(0, 0, 1, 5, 0.45), [[-0.2, 1], [0.2, 1], [0.2, 0.3], [0.8, 0.3], [0.8, -0.1], [0.2, -0.1], [0.2, -1], [-0.2, -1], [-0.2, -0.1], [-0.8, -0.1], [-0.8, 0.3], [-0.2, 0.3]] as Ring, circle(0, 0, 0.7)]);
    return {
      layers: [
        heaven(making, { more: pile(0.034,
          [[...pikes.map(({ at, h, lean }) => put([[-0.0032, -0.03], [0.0032, -0.03], [0.0032, h], [0.0085, h], [0, h + 0.04], [-0.0085, h], [-0.0032, h]], at, on(at), 1, lean)), ...troops.map(troop)], mood.tone('#4a4a58', 0.45)],
          [troops.map(({ x, lean }) => put([[0, 0.29], [0.1, 0.262], [0.075, 0.24], [0.1, 0.212], [0, 0.2]], x, on(x), 1, lean)).concat(troops.map(({ x, lean }) => put(box(0, 0, 0.006, 0.3), x, on(x), 1, lean))), mood.tone(theirs, 0.28)],
          [[ridge], mood.tone('#6d7f5c', 0.75, { high: 0.45 })]) }),
        sheet(-0.4, [
          ...pile(0, [[hills(d, HALF, 0.05, 0.13, 1.3)], mood.tone('#66804f', 0.42, { high: 0.2 }), { lift: 0.043 }],
            [tents.map(([x, h]): Ring => [[x - h * 0.4, 0], [x + h * 0.4, 0], [x + h * 0.42, h * 0.55], [x - h * 0.42, h * 0.55]]), mood.tone('#efe2c4', 0.22)],
            [tents.flatMap(([x, h]) => [-0.36, -0.2, 0.13, 0.29].map((a): Ring => [[x + a * h, 0], [x + (a + 0.08) * h, 0], [x + (a + 0.08) * h, h * 0.52], [x + a * h, h * 0.52]])), mood.tone(mine, 0.25)],
            [tents.map(([x, h]): Ring => [[x - h * 0.1, 0.05], [x + h * 0.1, 0.05], [x + h * 0.02, h * 0.46], [x - h * 0.02, h * 0.46]]), lamp(mood, '#ffc56a', 1.1, '#5a4038'), shine(mood, [-0.5, 0.14], 0.6, 0.35)],
            [tents.map(([x, h]) => roof(x, h, 1, -1)), mood.tone(mine, 0.2)],
            [tents.flatMap(([x, h]) => [roof(x, h, 0.75, 0.38), roof(x, h, 0.02, -0.36), roof(x, h, -0.74, -1)]), mood.tone('#efe2c4', 0.16)]),
          { shapes: tents.map(([x, h]) => ({ ring: [[x - 0.004, h * 0.97], [x + 0.004, h * 0.97], [x + 0.004, h + 0.04], [x + 0.08, h + 0.055], [x - 0.004, h + 0.085]] as Ring })), tone: mood.tone(theirs, 0.15), lift: 0.066 },
        ]),
        sheet(-0.12, [...banner(mood, -0.8, 0.52, mine, 0, sign), ...banner(mood, 0.8, 0.56, mine, 1, sign), ...pile(0.05, [[grass(d, 0.03, 0.07, 46)], mood.tone('#5a7a48', 0.16)])]),
        sheet(0.48, pile(0,
          [[[-0.8, 0.2, 0.3], [-0.7, 0.17, -0.25], [0.6, 0.18, 0.2], [0.72, 0.23, -0.15]].map(([x, h, a]) => put([[-0.004, 0], [0.004, 0], [0.004, h * 0.74], [0.02, h * 0.8], [0.02, h], [0, h * 0.94], [-0.02, h], [-0.02, h * 0.8], [-0.004, h * 0.74]], x, 0.03, 1, a)), mood.tone('#8a6238')],
          [[shield(1)], mood.tone('#e2c078')], [[shield(0.86)], mood.tone(theirs)], [[put(sign, 0.8, 0.14, 0.04, 0.2)], mood.tone('#f0dcae')],
          [[grass(d, 0.05, 0.12)], mood.tone('#4a6b3c')])),
      ],
      ...light(mood, [0, 0.3, 0], 0.8, '#ffb870'),
      ground: { colour: mood.tone('#7d8f55').top, far: mood.tone('#7d8f55', 0.5).top, drawn: 'grass' },
      rows: {
        back: { z: -0.3, on: () => 0.03, far: 0.3, tall: 0.2 },
        middle: { z: -0.04, on: () => 0, far: 0.1, tall: 0.3, taken: [[-0.95, -0.66], [0.66, 0.95]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.45, on: () => 0.8, far: 0.2, tall: 0.22 },
      },
    };
  },
};

/** A tree that a shell has broken. */
function stump(d: Dice, x: number, high: number): Ring[] {
  const [w, lean] = [high * 0.075, between(d, -0.12, 0.12)];
  const at = (t: number, way: number): Spot => [x + lean * high * t + (way * w * (1 - 0.4 * t)) / 2, high * t];
  const limb = (t: number, way: 1 | -1) => bar(at(t, 0), [at(t, 0)[0] + way * high * between(d, 0.12, 0.24), high * (t + between(d, 0.1, 0.18))], w * 0.55, w * 0.1);
  return [[at(0, -1.7), at(0, 1.7), at(0.1, 1), at(0.88, 1), at(1, 0.6), at(0.9, 0.1), at(1.05, -0.4), at(0.92, -1), at(0.1, -1)], limb(0.55, 1), limb(0.68, -1)];
}
/** Posts with coils of wire between them. */
function wire(d: Dice, from: number, to: number, high: number, posts: number): Ring[] {
  const at = line(posts - 1, (t) => [from + (to - from) * t, 0]).map(([x]) => x);
  const loops = Math.round(((to - from) / high) * 2.2);
  const coil = line(loops * 14, (t) => [from + (to - from) * t + cos(t * loops * 2 * PI) * high * 0.3, high * (0.58 + 0.3 * sin(t * loops * 2 * PI))]);
  return [...at.flatMap((x) => [bar([x - high * 0.2, 0], [x + high * 0.16, high], 0.014), bar([x + high * 0.2, 0], [x - high * 0.16, high], 0.014)]), strip(coil, () => 0.0055), ...line(loops * 2, (t) => [from + (to - from) * t, 0]).map(([x]) => star(x, high * between(d, 0.35, 0.85), 0.016, 4, 0.25))];
}

const trenches: Place = {
  when: 'a modern war: trenches, barbed wire, ruins and smoke',
  make: (making) => {
    const { d, mood: plain } = making;
    const mood = tinted({ ...plain, top: blend(plain.top, lit(plain) ? '#5a3a44' : '#8a8478', 0.4), low: blend(plain.low, '#e8a86a', plain.dark > 0.5 ? 0.45 : 0.4), haze: blend(plain.haze, '#d8b48c', 0.35), over: blend(plain.over, '#6a4a4a', 0.4), much: plain.much * 0.75 });
    const s = sideOf(d);
    const bags = (from: number, to: number, rows: number): Ring[] => Array.from({ length: rows }, (_, k) => { const n = Math.round((to - from) / 0.105) - Math.floor(k * 0.7); const start = from < 0 ? from : to - n * 0.105; return Array.from({ length: n }, (_, i) => put(line(16, (t) => [0.056 * Math.sign(cos(t * 2 * PI)) * abs(cos(t * 2 * PI)) ** 0.5, 0.03 * Math.sign(sin(t * 2 * PI)) * abs(sin(t * 2 * PI)) ** 0.6]), start + 0.052 + i * 0.105 + (k % 2) * 0.03, 0.03 + k * 0.054, 1, between(d, -0.07, 0.07))); }).flat();
    const [left, right] = [bags(-0.9, -0.46, 4), bags(0.48, 0.9, 3)];
    const all = [...left, ...right];
    const ruin: Ring = [[s * 0.34, 0], [s * 0.34, 0.3], [s * 0.38, 0.34], [s * 0.4, 0.3], [s * 0.46, 0.42], [s * 0.56, 0.52], [s * 0.6, 0.46], [s * 0.64, 0.47], [s * 0.68, 0.26], [s * 0.72, 0.22], [s * 0.76, 0]];
    const plume = (x: number, n: number, far: number): [Shapes, Tone, Partial<Card>] => [[smoke(d, x, 0.24, 0.62, 0.3, s * 0.35)], { ...mood.tone('#5c5458', far, { high: 0.8 }), low: lit(mood) ? '#e07a3e' : mood.tone('#a8705a', far).top, ...(lit(mood) && { glow: 0.22 }) }, { move: { how: 'drift', far: 0.02, takes: 14 + n * 3 } }];
    return {
      layers: [
        heaven({ d, mood }, { clouds: 1, sun: false, more: pile(0.03, plume(-s * 0.7, 0, 0.5), plume(s * 0.22, 1, 0.62), [[hills(d, HALF * 0.98, 0.2, 0.32, 1.6)], mood.tone('#7a6450', 0.6), shine(mood, [-s * 0.6, 0.3], 1.2, 0.6, '#ff8a4a')]) }),
        sheet(-0.42, pile(0,
          [[{ ring: ruin, holes: [arch(s * 0.5, 0.2, 0.08, 0.14), arch(s * 0.62, 0.18, 0.06, 0.12)] }], mood.tone('#7a6a5e', 0.45)],
          [[-0.74, -0.52, -0.3, -0.08, 0.14, 0.82].flatMap((x) => stump(d, -s * x, between(d, 0.32, 0.56))), mood.tone('#3f3833', 0.42, { high: 0.6 })],
          [[hills(d, HALF, 0.06, 0.13, 2.2)], mood.tone('#6b5c48', 0.4)])),
        sheet(-0.2, pile(0, [[...stump(d, s * 0.84, 0.44), ...stump(d, -s * 0.8, 0.36)], mood.tone('#332d2a', 0.2, { high: 0.5 })], [wire(d, -0.86, 0.86, 0.15, 7), mood.tone('#3a3332', 0.15), { thick: 0.004 }], [[hills(d, HALF, 0.025, 0.06, 2.4)], mood.tone('#75634a', 0.22)])),
        sheet(0.1, pile(0,
          [[bar([-s * 0.52, 0], [-s * 0.47, 0.34], 0.014), bar([-s * 0.62, 0], [-s * 0.57, 0.34], 0.014), ...[0.06, 0.13, 0.2, 0.27].map((y) => bar([-s * (0.625 - y * 0.15), y], [-s * (0.505 - y * 0.15), y], 0.012))], mood.tone('#8a6844')],
          [all.filter((_, n) => n % 2 === 0), mood.tone('#d2b888', 0.03)], [all.filter((_, n) => n % 2 === 1), mood.tone('#b3966a', 0.03)])),
        sheet(0.48, pile(0,
          [[...wire(d, -0.89, -0.62, 0.11, 3), ...wire(d, 0.62, 0.89, 0.11, 3)], mood.tone('#2b2626'), { thick: 0.004 }],
          [[grass(d, 0.03, 0.045, 50)], mood.tone('#54462f')],
          [[-0.84, -0.74, -0.65, 0.64, 0.73, 0.85, 0.54].flatMap((x, n) => [bar([x, 0], [x + 0.01, 0.07 + (n % 3) * 0.018], 0.005), ...[-0.02, 0, 0.02].map((a) => circle(x + 0.01 + a, 0.08 + (n % 3) * 0.018 + (a ? 0 : 0.012), 0.016, 12))]), mood.tone('#c23a2c', 0, { high: 0.08 })])),
      ],
      ground: { colour: mood.tone('#9a7d54').top, far: mood.tone('#8a6f4e', 0.35).top, drawn: 'sand' },
      ...light(mood, [0, 0.4, 0.05], 1.7, '#ffb07a'),
      rows: {
        back: { z: -0.32, on: () => 0.03, far: 0.35, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.35 },
        air: { z: -0.45, on: () => 0.82, far: 0.2, tall: 0.24 },
      },
    };
  },
};

/** A gravestone, standing not quite straight. */
function stone(d: Dice, x: number, high: number, y = 0): Outline {
  const [w, turn, kind] = [high * between(d, 0.52, 0.64), between(d, -0.09, 0.09), Math.floor(d() * 4)];
  const plus = (cy: number, r: number): Ring => [[-r * 0.2, cy - r], [r * 0.2, cy - r], [r * 0.2, cy - r * 0.05], [r * 0.65, cy - r * 0.05], [r * 0.65, cy + r * 0.35], [r * 0.2, cy + r * 0.35], [r * 0.2, cy + r], [-r * 0.2, cy + r], [-r * 0.2, cy + r * 0.35], [-r * 0.65, cy + r * 0.35], [-r * 0.65, cy - r * 0.05], [-r * 0.2, cy - r * 0.05]];
  const at = (r: Ring) => put(r, x, y, 1, turn);
  if (kind === 0) return { ring: at([[-w * 0.32, -0.02], [w * 0.32, -0.02], [w * 0.32, high * 0.14], ...plus(high * 0.57, high * 0.43).slice(1, -1), [-high * 0.086, high * 0.14], [-w * 0.32, high * 0.14]]) };
  if (kind === 1) return { ring: at([[-w / 2, -0.02], [w / 2, -0.02], [w / 2, high * 0.7], [0, high], [-w / 2, high * 0.7]]), holes: [at(circle(0, high * 0.68, w * 0.14, 14))] };
  return { ring: at(arch(0, -0.02, w, high + 0.02)), holes: [at(plus(high * 0.64, w * 0.24))] };
}
/** Iron railings with points. */
const railings = (from: number, to: number, high: number, y = 0): Ring[] => [
  ...line(Math.round((to - from) / 0.05), (t) => [from + (to - from) * t, 0]).map(([x], n): Ring => { const h = high * (n % 2 ? 0.88 : 1); return [[x - 0.005, y], [x + 0.005, y], [x + 0.005, y + h - 0.035], [x + 0.013, y + h - 0.03], [x, y + h], [x - 0.013, y + h - 0.03], [x - 0.005, y + h - 0.035]]; }),
  bar([from, y + high * 0.2], [to, y + high * 0.2], 0.01), bar([from, y + high * 0.72], [to, y + high * 0.72], 0.01),
];

const graveyard: Place = {
  when: 'among graves: a churchyard, death, ghosts, mourning',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const back = hills(d, HALF, 0.12, 0.2, 1.1);
    const tomb = s * 0.42;
    const cypress = (x: number, h: number): Ring => [...line(12, (t) => [x + h * 0.11 * sin(PI * t ** 0.7) + 0.004, 0.06 + h * t]), ...line(12, (t) => [x - h * 0.11 * sin(PI * (1 - t) ** 0.7) - 0.004, 0.06 + h * (1 - t)])] as Spot[];
    const pillar = (x: number): Ring[] => [box(x, 0, 0.065, 0.13), box(x, 0.125, 0.086, 0.02)];
    return {
      layers: [
        heaven(making, { more: pile(0.045, [[hills(d, HALF * 0.98, 0.24, 0.4, 1.2)], mood.tone('#5f7470', 0.8, { high: 0.45 })]) }),
        sheet(-0.44, pile(0,
          [[-0.8, -0.66, -0.1, 0.08, 0.7, 0.84].map((x) => cypress(s * x, between(d, 0.38, 0.58))), mood.tone('#33504a', 0.5, { high: 0.6 })],
          [[box(tomb, 0.1, 0.05, 0.2)], lamp(mood, '#ffc56a', 1.2, '#3a3a40'), shine(mood, [tomb, 0.24], 0.5, 0.45)],
          [[{ ring: [[tomb - 0.14, 0.05], [tomb + 0.14, 0.05], [tomb + 0.14, 0.36], [tomb + 0.17, 0.37], [tomb, 0.49], [tomb - 0.17, 0.37], [tomb - 0.14, 0.36]], holes: [arch(tomb, 0.12, 0.075, 0.17), circle(tomb, 0.41, 0.02, 14)] }, bar([tomb, 0.48], [tomb, 0.58], 0.012), bar([tomb - 0.028, 0.55], [tomb + 0.028, 0.55], 0.012)], mood.tone('#a8a59c', 0.4)],
          [[...line(9, (t) => [-0.82 + 1.64 * t, 0]).filter(([x]) => abs(x - tomb) > 0.2).map(([x]) => stone(d, x + between(d, -0.04, 0.04), between(d, 0.1, 0.15), 0.13))], mood.tone('#b9b5a8', 0.42)],
          [[back], mood.tone('#58705a', 0.45, { high: 0.25 })])),
        sheet(-0.24, pile(0, [bare(d, -s * 0.62, 0, 0.86), mood.tone('#3a3236', 0.22, { high: 0.7 }), { part: 'tree', move: { how: 'rock', far: 0.006, takes: 6, about: [-s * 0.62, 0] } }], [[stone(d, -s * 0.34, 0.17), stone(d, s * 0.3, 0.19), stone(d, s * 0.56, 0.2), stone(d, s * 0.8, 0.17)], mood.tone('#a5a49c', 0.24)], [[hills(d, HALF, 0.02, 0.05, 1.7)], mood.tone('#4f6a4c', 0.26)])),
        ...(mood.time === 'night' || mood.weather === 'fog' ? [sheet(-0.02, pile(0, [[cloud(d, -0.4, 0.04, 0.95, 9), cloud(d, 0.52, 0.02, 0.8, 8)], { top: mood.tone('#dfe6e8', 0.3).top, low: mood.tone('#63805a', 0.2).top, high: 0.11, glow: 0.1 }, { move: { how: 'drift', far: 0.04, takes: 16 }, thick: 0.004 }]))] : []),
        sheet(0.06, pile(0, [[stone(d, -0.8, 0.24), stone(d, -0.5, 0.21), stone(d, 0.5, 0.2), stone(d, 0.8, 0.25)], mood.tone('#b4b0a4', 0.06)], [[grass(d, 0.012, 0.05, 50)], mood.tone('#4a6546', 0.1)])),
        sheet(0.46, pile(0,
          [[...railings(-0.9, -0.74, 0.12, 0.01), ...railings(0.74, 0.9, 0.12, 0.01)], mood.tone('#26262e')],
          [[...pillar(-0.7), ...pillar(0.7)], mood.tone('#a39e92')],
          [[-0.7, 0.7].map((x) => circle(x, 0.172, 0.028, 20)), lamp(mood, '#ffd27a', 1.3, '#b9b4a6'), shine(mood, [s * 0.7, 0.17], 0.7, 0.5)],
          [[grass(d, 0.03, 0.05, 54)], mood.tone('#3b5540')])),
      ],
      ...light(mood, [s * 0.5, 0.4, 0.3], 0.8),
      ground: { colour: mood.tone('#63805a').top, far: mood.tone('#63805a', 0.5).top, drawn: 'grass' },
      rows: {
        back: { z: -0.34, on: () => 0.05, far: 0.35, tall: 0.2 },
        middle: { z: -0.08, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.26, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.76, far: 0.2, tall: 0.22 },
      },
    };
  },
};

const road: Place = {
  when: 'on the road, a journey over land',
  make: (making) => {
    const { d, mood } = making;
    const [s, dry] = [sideOf(d), d() < 0.35];
    const green = dry ? '#d0a24c' : pick(d, ['#6f9a48', '#86a344', '#5a9058']);
    const way = '#ead9b0';
    const [p, q] = [between(d, 0, 7), between(d, 0, 7)];
    const near = (x: number) => 0.17 + 0.05 * sin(x * 3 + p) + 0.02 * sin(x * 7 + q);
    const mid = (x: number) => 0.33 + 0.06 * sin(x * 2.6 + q) + 0.02 * sin(x * 6 + p);
    const farther = (x: number) => 0.45 + 0.07 * sin(x * 2.2 + p + 1);
    // The road goes over one hill after the other, and each hill hides a bit of it.
    const over = (spots: Spot[], a: number, b: number): Ring => strip(bend(spots, 8), (t) => a + (b - a) * t ** 0.7).map(([x, y]) => [x, max(0, y)] as const);
    const [x1, x2, x3] = [s * 0.16, -s * 0.12, s * 0.1];
    const poplar = (x: number, y: number, h: number): Ring[] => [bar([x, y], [x, y + h * 0.3], h * 0.045), [...line(14, (t) => [x + h * 0.12 * sin(PI * t ** 0.8) ** 0.8, y + h * (0.12 + 0.88 * t)]), ...line(14, (t) => [x - h * 0.12 * sin(PI * (1 - t) ** 0.8) ** 0.8, y + h * (0.12 + 0.88 * (1 - t))])] as Spot[]];
    const round = (x: number, y: number, h: number): Ring[] => [bar([x, y], [x, y + h * 0.5], h * 0.07), circle(x, y + h * 0.66, h * 0.3, 24, 1.1)];
    const tree = d() < 0.6 ? poplar : round;
    const trees = (z: number, spots: Spot[], y: number, far: number, n: number): Card[] => spots.map(([x, h], k) => ({ shapes: tree(x, y, h * between(d, 0.9, 1.1)).map(outline), tone: mood.tone(dry ? '#6f7a3c' : '#3f6b43', far, { high: 0.5 }), lift: 0.02 + k * 0.006, part: `tree${n}${k}`, move: { how: 'rock', far: 0.012, takes: 4 + k, about: [x, y], after: k + z } }));
    const post = -s * 0.62;
    const board = (y: number, to: 1 | -1, long: number): Ring => [[post - to * 0.05, y], [post + to * long, y], [post + to * (long + 0.04), y + 0.028], [post + to * long, y + 0.056], [post - to * 0.05, y + 0.056]];
    return {
      layers: [
        heaven(making, { more: pile(0.03, [[land(HALF * 0.98, farther)], mood.tone(blend(green, '#5a8a90', 0.5), 0.62, { high: 0.5 })], [[over([[x2, mid(x2) - 0.02], [x2 + s * 0.12, 0.4], [x3, farther(x3)]], 0.024, 0.007)], mood.tone(way, 0.6)]) }),
        sheet(-0.5, pile(0, [[land(HALF, mid)], mood.tone(shift(green, 0.03), 0.38, { high: 0.4 })], [[over([[x1, near(x1) - 0.03], [x1 + s * 0.17, 0.23], [x2 + s * 0.02, 0.28], [x2, mid(x2)]], 0.055, 0.018)], mood.tone(way, 0.4)], [[-0.5, -0.38, 0.42, 0.56, 0.7].flatMap((x) => tree(x, mid(x) - 0.02, between(d, 0.12, 0.17))), mood.tone('#4a6b4c', 0.42)])),
        sheet(-0.34, [...pile(0, [[land(HALF, near)], mood.tone(green, 0.18, { high: 0.3 })], [[over([[0, 0], [-s * 0.1, 0.05], [s * 0.13, 0.1], [x1, near(x1)]], 0.13, 0.045)], mood.tone(way, 0.18)]), ...trees(-0.34, [[-0.8, 0.44], [-0.56, 0.36], [0.6, 0.38], [0.82, 0.46]], 0.1, 0.3, 0)]),
        sheet(-0.02, [...trees(0, [[-s * 0.84, 0.6], [s * 0.8, 0.66]], 0, 0.1, 1), ...pile(0.05,
          [[bar([post, 0], [post, 0.42], 0.022), circle(post, 0.425, 0.017, 12)], mood.tone('#6d4a30')], [[board(0.33, 1, 0.13), board(0.25, -1, 0.11), board(0.17, 1, 0.09)], mood.tone('#f2e4c2')], [[grass(d, 0.012, 0.05, 46)], mood.tone(shift(green, -0.07), 0.1)])]),
        sheet(0.48, pile(0,
          [[{ ring: arch(s * 0.62, 0, 0.09, 0.17) }], mood.tone('#cfc8b8')],
          [[grass(d, 0.045, 0.1)], mood.tone(shift(green, -0.13))],
          [[-0.84, -0.74, -0.66, -0.5, 0.48, 0.76, 0.86].flatMap((x) => { const h = between(d, 0.1, 0.16); return line(5, (t) => [x + 0.013 * cos(t * 2 * PI), h + 0.013 * sin(t * 2 * PI)]).slice(1).map((c) => circle(...c, 0.009, 9)); }), mood.tone(pick(d, ['#f4e6c4', '#d9574a', '#e9b44a']))])),
      ],
      ground: { colour: mood.tone(green).top, far: mood.tone(green, 0.4).top, drawn: 'path' },
      rows: {
        back: { z: -0.22, on: () => 0, far: 0.25, tall: 0.2 },
        middle: { z: -0.1, on: () => 0, far: 0.1, tall: 0.3, taken: [[post - 0.16, post + 0.16]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.42, on: () => 0.8, far: 0.2, tall: 0.22 },
      },
    };
  },
};

/** Clouds just there, x, y and wide, where they hide nothing that has to be seen. */
const cloudsAt = ({ d, mood }: Making, spots: readonly [number, number, number][], lift: number): Card[] => {
  const pale = mood.time === 'night' ? mood.haze : blend('#fffaf0', mood.low, 0.2);
  return spots.map(([x, y, wide], n) => ({ shapes: [cloud(d, x + between(d, -0.02, 0.02), y, wide)], tone: { top: pale, low: blend(pale, mood.top, 0.35), high: y + 0.12, glow: 0.12 }, lift: lift + n * 0.012, part: `cloud${n}`, move: { how: 'drift', far: 0.02, takes: 13 + n * 4, after: n * 5 } }));
};
/** Birds far away: two wings and no more. */
const bird = (x: number, y: number, size: number): Ring => { const wing = bend([[-1, 0.28], [-0.55, 0.5], [0, 0], [0.55, 0.5], [1, 0.28]], 5); return put([...wing, ...[...wing].reverse().map(([a, b]): Spot => [a * 0.96, b - 0.2 * (1 - abs(a) ** 2)])], x, y, size); };
const flock = (d: Dice, mood: Mood, x: number, y: number, lift: number, colour = '#3a3a4a'): Card[] =>
  [[0, 0], [0.09, 0.05], [-0.08, 0.07], [0.17, 0.1]].map(([a, b], n) => ({ shapes: [{ ring: bird(x + a, y + b, 0.03) }], tone: mood.tone(colour, 0.3), lift: lift + n * 0.002, thick: 0.003, part: 'birds', move: { how: 'flap', far: 1, takes: 7 + n, about: [x + a, y + b], after: d() * 7 } }));

/** A balloon with a basket, striped. */
function balloon(mood: Mood, x: number, y: number, r: number, colour: string, far: number, lift: number): Card[] {
  const half = (t: number, k: number): [number, number] => [x + r * k * (t < 0.55 ? sin((t / 0.55) * (PI / 2)) ** 0.75 : 1 - 0.82 * ((t - 0.55) / 0.45) ** 1.7), y + r * (1.1 - 2.3 * t)];
  const gore = (a: number, b: number): Ring => [...line(18, (t) => half(t, a)), ...line(18, (t) => half(1 - t, b))];
  const more: Partial<Card> = { part: 'balloon', move: { how: 'bob', far: 0.02, takes: 8 } };
  return pile(lift, [[gore(-1, 1), bar([x - r * 0.15, y - r * 1.15], [x - r * 0.12, y - r * 1.5], 0.005), bar([x + r * 0.15, y - r * 1.15], [x + r * 0.12, y - r * 1.5], 0.005), [[x - r * 0.17, y - r * 1.48], [x + r * 0.17, y - r * 1.48], [x + r * 0.13, y - r * 1.75], [x - r * 0.13, y - r * 1.75]]], lit(mood) ? { ...mood.tone('#f0dcb4', far), glow: 0.5 } : mood.tone('#f0dcb4', far), { ...more, ...shine(mood, [x, y - r * 0.6], r * 5, 0.35) }], [[gore(-1, -0.66), gore(-0.3, 0.02), gore(0.36, 0.7)], mood.tone(colour, far, { high: y + r }), more]);
}

const sky: Place = {
  when: 'high up in the sky, above the clouds',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    // The sun reaches the top of every cloud; what lies under it takes the blue of the sky, or the glow of the evening.
    const day = mood.time === 'day';
    const under = day ? blend(mood.top, '#ffffff', 0.35) : blend(mood.low, mood.top, 0.45);
    const puff = (high: number, far: number): Tone => { const white = blend(mood.tone('#fffaf0', 0).top, mood.low, far); return { top: white, low: blend(white, under, day ? 0.6 : 0.75), high, glow: 0.14 }; };
    const row = (z: number, low: number, high: number, bumps: number, far: number, n: number): Card[] => pile(z < 0 ? 0.03 : 0, [[bank(d, low, high, bumps)], puff(high * 1.35, far), { move: { how: 'drift', far: 0.022, takes: 12 + n * 3, after: n * 3 } }]);
    // One cloud towers over all the others, in three sheets with the light on the foremost.
    const [tx, tw] = [-s * 0.6, 0.62];
    const heap = pile(0, [[tower(d, tx, 0.1, tw, 0.68, 6)], puff(0.95, 0.42)], [[tower(d, tx - s * 0.05, 0.1, tw * 0.8, 0.5, 6)], puff(0.75, 0.24)], [[tower(d, tx + s * 0.08, 0.1, tw * 0.62, 0.33, 5)], puff(0.55, 0.08)]).map((c, n): Card => ({ ...c, part: 'heap', move: { how: 'drift', far: 0.008 + n * 0.006, takes: 19 } }));
    const [one, two] = d() < 0.5 ? ['#b8423a', '#2c6f86'] : ['#c98a2e', '#8a3f6a'];
    const peak = (x: number, w: number, h: number) => ({ rock: [[x - w, 0], [x - w * 0.45, h * 0.62], [x - w * 0.3, h * 0.66], [x, h], [x + w * 0.35, h * 0.6], [x + w * 0.5, h * 0.56], [x + w, 0]] as Ring, snow: [[x - w * 0.3, h * 0.66], [x, h], [x + w * 0.35, h * 0.6], [x + w * 0.2, h * 0.66], [x + w * 0.1, h * 0.57], [x - w * 0.02, h * 0.68], [x - w * 0.14, h * 0.6]] as Ring });
    const peaks = [peak(s * 0.08, 0.36, 0.52), peak(s * 0.36, 0.3, 0.42), peak(s * 0.78, 0.22, 0.46)];
    return {
      layers: [
        heaven(making, { clouds: 0, more: [...pile(0.03, [peaks.map((p) => p.rock), mood.tone('#6a83a6', 0.42, { high: 0.6 })], [peaks.map((p) => p.snow), mood.tone('#fbf4ea', 0.1)]), ...flock(d, mood, s * 0.1, 0.72, 0.06)] }),
        sheet(-0.46, [...row(-0.46, 0.18, 0.3, 8, 0.5, 0), ...balloon(mood, s * 0.6, 0.74, 0.13, one, 0.08, 0.05), ...balloon(mood, s * 0.24, 0.94, 0.06, two, 0.3, 0.05).map((c) => ({ ...c, part: 'balloon2' }))]),
        sheet(-0.34, heap),
        sheet(-0.22, row(-0.22, 0.1, 0.18, 7, 0.2, 1)),
        sheet(0.06, row(0.06, 0.05, 0.11, 6, 0.06, 2)),
        sheet(0.48, row(0.48, 0.05, 0.12, 8, 0, 3)),
      ],
      ground: { colour: blend(mood.tone('#f4f6f4').top, under, 0.25), far: blend(mood.tone('#f4f6f4').top, under, 0.6) },
      rows: {
        back: { z: -0.29, on: () => 0.14, far: 0.2, tall: 0.2 },
        middle: { z: -0.08, on: () => 0.06, far: 0.1, tall: 0.3 },
        front: { z: 0.28, on: () => 0.03, far: 0, tall: 0.36 },
        air: { z: -0.14, on: () => 0.58, far: 0.05, tall: 0.3 },
      },
    };
  },
};

/** A toadstool: its foot, the shade under the hat, the hat, and the spots on it. */
function toadstool(d: Dice, x: number, y: number, high: number, wide: number) {
  const w = wide / 2;
  const lean = between(d, -0.06, 0.06) * high;
  const cap = y + high * 0.62;
  const h = high * 0.38;
  const dome = (k: number) => line(22, (t): [number, number] => [x + lean + w * k * cos(PI * t), cap + h * k * sin(PI * t) ** 0.8]);
  return {
    foot: strip(bend([[x, y - 0.01], [x + lean * 0.2, y + high * 0.25], [x + lean, cap + 0.02]]), (t) => wide * (0.3 - 0.14 * sin(PI * min(1, t * 1.15)) - 0.04 * t)),
    gills: circle(x + lean, cap, w * 0.93, 30, 0.24),
    hat: [...dome(1), [x + lean - w * 0.5, cap + h * 0.05], [x + lean, cap + h * 0.09], [x + lean + w * 0.5, cap + h * 0.05]] as Ring,
    spots: [[-0.55, 0.36, 0.1], [-0.12, 0.68, 0.13], [0.36, 0.52, 0.11], [0.68, 0.22, 0.07], [0.02, 0.28, 0.08], [-0.78, 0.13, 0.05]].map(([a, b, r]) => circle(x + lean + a * w, cap + b * h + h * 0.04, r * w, 16, 0.85)),
    at: [x + lean * 0.3, y] as Spot,
  };
}

const fairyland: Place = {
  when: 'fairyland, an enchanted wood, magic and elves',
  make: ({ d, mood: plain }) => {
    const [hat, other, wood, veil] = pick(d, [['#c23f45', '#d98a3a', '#2f5a62', '#e6a5c4'], ['#b0487f', '#d9a441', '#3a4f7a', '#a9b8e8'], ['#d0673a', '#8a4f94', '#2f6a5a', '#8fd6d0']]);
    const mood: Mood = { ...plain, top: blend(plain.top, veil, 0.3), low: blend(plain.low, veil, 0.25) };
    const s = sideOf(d);
    const layer = (list: ReturnType<typeof toadstool>[], colour: string, far: number, lift: number) => pile(lift, [list.map((m) => m.foot), mood.tone('#f0e0c4', far)], [list.map((m) => m.gills), mood.tone('#c9a78c', far)], [list.map((m) => m.hat), mood.tone(colour, far, { high: 0.8 })], [list.flatMap((m) => m.spots), mood.tone('#fbf0dc', far * 0.7)]);
    const twist = (x: number, h: number, way: 1 | -1): Ring[] => {
      const trunk = curl([x, 0], PI / 2 + way * 0.1, h * 0.72, h * 0.13, way, 1.25);
      const branch = (t: number, to: 1 | -1, r: number) => strip(curl([x - way * h * 0.07 * t, h * 0.72 * t], PI / 2 - to * 0.85, h * 0.2, h * r, to === 1 ? 1 : -1, 1.1), (k) => h * (0.04 - 0.028 * k));
      return [strip(trunk, (t) => h * (0.12 - 0.105 * t ** 0.6)), [[x - h * 0.13, 0], [x + h * 0.13, 0], [x + h * 0.04, h * 0.1], [x - h * 0.04, h * 0.1]], branch(0.5, way, 0.075), branch(0.68, -way as 1 | -1, 0.065)];
    };
    const [big, small] = [toadstool(d, s * 0.62, 0, 0.7, 0.52), toadstool(d, -s * 0.72, 0, 0.46, 0.36)];
    const lanterns: [number, number][] = [[-s * 0.52, 0.72], [-s * 0.28, 0.6], [s * 0.24, 0.66]];
    const door = big.at;
    return {
      layers: [
        heaven({ d, mood }, { clouds: 1, more: pile(0.045, [[hills(d, HALF * 0.98, 0.26, 0.5, 1.9)], mood.tone(blend(wood, veil, 0.35), 0.72, { high: 0.5 })]) }),
        sheet(-0.46, pile(0, [[...twist(-0.76, 0.72, 1), ...twist(-0.42, 0.56, -1), ...twist(0.12, 0.5, 1), ...twist(0.46, 0.62, -1), ...twist(0.8, 0.74, -1)], mood.tone(wood, 0.52, { high: 0.7 })], [[hills(d, HALF, 0.06, 0.13, 2)], mood.tone(blend(wood, '#6f9a5a', 0.5), 0.45)])),
        sheet(-0.3, [
          ...pile(0, [[strip(bend([[-s * 0.92, 0.8], [-s * 0.6, 0.84], [-s * 0.3, 0.74], [s * 0.05, 0.8], [s * 0.3, 0.78], [s * 0.6, 0.86]]), () => 0.007)], mood.tone('#4a3a44', 0.2)]),
          ...lanterns.flatMap(([x, y], n) => pile(0.012 + n * 0.004, [[bar([x, y + 0.03], [x, 0.79], 0.004), box(x, y + 0.028, 0.035, 0.014), box(x, y - 0.056, 0.03, 0.01), circle(x, y - 0.01, 0.047, 20)], mood.tone('#7a4a34', 0.1), { part: `lantern${n}`, move: { how: 'rock', far: 0.09, takes: 3.4 + n * 0.6, about: [x, 0.79], after: n } }], [[circle(x, y - 0.01, 0.038, 20)], lamp(mood, ['#ffd27a', '#ffb0a0', '#c8f0b0'][n], 1.35), { part: `lantern${n}`, move: { how: 'rock', far: 0.09, takes: 3.4 + n * 0.6, about: [x, 0.79], after: n }, ...shine(mood, [x, y], 0.42, 0.55) }])),
        ]),
        sheet(-0.21, [...layer([big, small], hat, 0.14, 0), ...pile(0.05, [[arch(door[0], 0, 0.085, 0.15)], mood.tone('#6d432b', 0.1)], [[circle(door[0], 0.27, 0.03, 18)], lamp(mood, '#ffd27a', 1.3, '#5a6a70'), shine(mood, [door[0], 0.24], 0.5, 0.5)], [[hills(d, HALF, 0.015, 0.04, 2.2)], mood.tone('#5f8a58', 0.2)])], 80, -1),
        sheet(0.08, layer([toadstool(d, -s * 0.84, 0, 0.24, 0.2), toadstool(d, -s * 0.68, 0, 0.16, 0.15), toadstool(d, s * 0.84, 0, 0.27, 0.22)], other, 0.04, 0)),
        sheet(0.48, pile(0,
          [[-0.82, -0.66, 0.58, 0.72, 0.86].map((x, n) => strip(curl([x, 0], PI / 2 + (x > 0 ? -0.15 : 0.15), [0.17, 0.11, 0.1, 0.19, 0.13][n], 0.034, x > 0 ? 1 : -1, 1.3), (t) => 0.017 - 0.012 * t)), mood.tone(shift(wood, 0.06))],
          [[grass(d, 0.04, 0.07, 48)], mood.tone('#3f6b4a')])),
      ],
      ...light(mood, [0, 0.6, -0.05], 0.9),
      ground: { colour: mood.tone('#6f9a5e').top, far: mood.tone('#6f9a5e', 0.45).top, drawn: 'grass' },
      rows: {
        back: { z: -0.38, on: () => 0.05, far: 0.35, tall: 0.2 },
        middle: { z: -0.04, on: () => 0, far: 0.08, tall: 0.3 },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.12, on: () => 0.5, far: 0, tall: 0.24 },
      },
      falls: plain.falls ?? (lit(mood) ? 'fireflies' : 'petals'),
    };
  },
};

/** How high a sheet with a round upper edge is at x. */
const rim = (x: number, high: number) => high * (0.72 + 0.28 * max(0, sin(((x + HALF) / HALF / 2) * PI)) ** 0.6);
/** What stands at the very back where there is no sky. */
const backdrop = (tone: Tone, high = 1.25, round = true): Card => ({ shapes: [round ? land(HALF, (x) => rim(x, high)) : { ring: box(0, 0, HALF * 2, high) }], tone: { high, ...tone } });
/** Little flags or lamps on a string that hangs between two spots. */
const string = (a: Spot, b: Spot, sag: number, steps = 24): [number, number][] => line(steps, (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t)]);

const stadium: Place = {
  when: 'a great stadium, its stands full of people: athletics, a running track, the Olympics, a concert or a big show',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [ours, theirs] = pick(d, [['#b8372f', '#f0dcae'], ['#2f5f96', '#f0dcae'], ['#d98a2e', '#2c4a63'], ['#a83a5c', '#f2c060']]);
    const tier = (k: number) => (x: number) => 0.16 + k * 0.105 + 0.16 * x * x;
    const stand = [3, 2, 1, 0].map((k) => crowd(d, -HALF, HALF, 0.0175, tier(k + 1), (x) => tier(k)(x) - 0.02));
    // At the sides you see the public from nearby.
    const wings = [2, 1, 0].map((k) => [-1, 1].map((way) => { const [a, b] = [way * (0.6 + k * 0.05), way * HALF]; const y = (x: number) => 0.075 + k * 0.07 + max(0, abs(x) - 0.62) * 0.35; return crowd(d, min(a, b), max(a, b), 0.03, y, () => 0); }));
    const cloths = [ours, theirs, shift(ours, -0.1)];
    const skins = ['#e7bd9a', '#8a5a3e'];
    const podium = d() < 0.35;
    const stairs = [-0.62, -0.3, 0.3, 0.62].map((x): Ring => [[x * 0.9 - 0.014, tier(0)(x) - 0.03], [x * 0.9 + 0.014, tier(0)(x) - 0.03], [x * 1.04 + 0.012, tier(4)(x)], [x * 1.04 - 0.012, tier(4)(x)]]);
    const roof = (x: number) => 0.76 + 0.16 * x * x;
    const mast = (x: number, high: number) => ({ pole: [bar([x, 0.1], [x, high], 0.022, 0.012), box(x, high, 0.2, 0.125)], lamps: [0, 1, 2].flatMap((a) => [0, 1].map((b) => circle(x + (a - 1) * 0.06, high + 0.034 + b * 0.057, 0.022, 14))) });
    const masts = [mast(-0.78, 1.0), mast(0.78, 1.0)];
    const board = s * 0.34;
    // The track on the ground, wide in front: 0 is the edge of the grass and 1 the outer one.
    const lane = (k: number): Ring => line(72, (t) => {
      const [c, n] = [cos(t * PI * 2), sin(t * PI * 2)];
      return [Math.sign(c) * abs(c) ** 0.7 * (0.55 + 0.37 * k), 0.02 + Math.sign(n) * abs(n) ** 0.8 * (n > 0 ? 0.15 + 0.46 * k : 0.2 + 0.18 * k)];
    });
    return {
      layers: [
        heaven(making, { more: [] }),
        sheet(-0.5, [
          ...pile(0, [masts.flatMap((m) => m.pole), mood.tone('#5a6470', 0.35)], [masts.flatMap((m) => m.lamps), lamp(mood, '#fff4d0', 1.4, '#f4f0e2'), shine(mood, [-0.78, 1.06], 0.9, 0.6, '#fff0c8')], [[masts[1].lamps[2]], lamp(mood, '#fff4d0', 1.4, '#f4f0e2'), shine(mood, [0.78, 1.06], 0.9, 0.6, '#fff0c8')],
            [[...line(10, (t) => [-0.86 + 1.72 * t, 0]).map(([x]) => bar([x, 0.4], [x, roof(x)], 0.009)), box(board - 0.09, 0.66, 0.012, 0.16), box(board + 0.09, 0.66, 0.012, 0.16)], mood.tone('#4f5964', 0.4)],
            [[[...line(30, (t): [number, number] => [-HALF + 2 * HALF * t, roof(-HALF + 2 * HALF * t)]), ...line(30, (t): [number, number] => [HALF - 2 * HALF * t, roof(HALF - 2 * HALF * t) - 0.055 - 0.02 * abs(sin(t * PI * 8))])], box(board, 0.8, 0.27, 0.17)], mood.tone('#efe6d2', 0.3)],
            [[box(board, 0.815, 0.235, 0.14)], mood.tone('#26333f', 0.15)],
            [[...[-0.075, 0.075].flatMap((a) => [box(board + a, 0.845, 0.05, 0.075)]), box(board, 0.862, 0.012, 0.012), box(board, 0.892, 0.012, 0.012), box(board, 0.826, 0.2, 0.008)], lamp(mood, '#ffcf6a', 1.3, '#e9b44a')]),
          ...[-0.66, -0.42, -0.18, 0.5, 0.7].map((x, n): Card => ({ shapes: [bar([x, roof(x) - 0.02], [x, roof(x) + 0.13], 0.007), [[x, roof(x) + 0.13], [x + 0.085, roof(x) + 0.1], [x, roof(x) + 0.07]] as Ring].map(outline), tone: mood.tone(n % 2 ? theirs : ours, 0.2), lift: 0.05 + n * 0.002, move: { how: 'rock', far: 0.06, takes: 2.5 + n * 0.3, about: [x, roof(x)], after: n } })),
        ]),
        sheet(-0.42, pile(0,
          ...stand.map((c, n): [Shapes, Tone, Partial<Card>] => [[c.bodies], mood.tone(n % 2 ? ours : shift(ours, -0.08), 0.26 - n * 0.05, { high: 0.1 }), { lift: n * 0.0078 }]),
          [stand.flatMap((c) => c.some), mood.tone(theirs, 0.12), { thick: 0.004, lift: 0.031 }], ...skins.map((skin, k): [Shapes, Tone, Partial<Card>] => [stand.flatMap((c) => c.faces.filter((_, n) => (n % 5 === 2 ? 1 : 0) === k)), mood.tone(skin, 0.1), { thick: 0.004, lift: 0.0355 }]), [stairs, mood.tone('#d8d0be', 0.3), { lift: 0.04 }],
          [[land(HALF, (x) => tier(0)(x) - 0.01)], mood.tone('#efe6d2', 0.15, { high: 0.2 }), { lift: 0.048 }],
          [line(8, (t) => [-0.8 + 1.6 * t, 0]).map(([x]) => box(x, 0.035, 0.15, 0.085)), mood.tone(ours, 0.1), { lift: 0.053, thick: 0.004 }],
          [line(8, (t) => [-0.8 + 1.6 * t, 0]).filter((_, n) => n % 2 === 0).map(([x]) => box(x, 0.066, 0.1, 0.02)), mood.tone(theirs, 0.08), { lift: 0.056, thick: 0.004 }])),
        ...(podium ? [sheet(-0.32, pile(0, [[box(-0.17, 0, 0.17, 0.075), box(0, 0, 0.17, 0.12), box(0.17, 0, 0.17, 0.05)], mood.tone('#f4efe2', 0.05)], [[star(0, 0.062, 0.036, 5, 0.45), box(-0.17, 0.03, 0.09, 0.014), box(0.17, 0.018, 0.09, 0.014)], mood.tone(ours)]))] : []),
        sheet(-0.08, pile(0,
          ...wings.map((pair, n): [Shapes, Tone] => [pair.map((c) => c.bodies), mood.tone(cloths[n], 0.05, { high: 0.12 })]),
          [wings.flat().flatMap((c, n) => (n > 1 && n < 4 ? [] : c.some)), mood.tone(theirs, 0.03), { thick: 0.004 }], ...skins.map((skin, k): [Shapes, Tone, Partial<Card>] => [wings.flat().flatMap((c, m) => c.faces.filter((_, n) => ((n + m) % 4 === 1 ? 1 : 0) === k)), mood.tone(skin, 0.02), { thick: 0.004, lift: 0.036 }]),
          [[[[-HALF, 0], [-0.58, 0], [-0.58, 0.075], [-HALF, 0.1]], [[HALF, 0], [0.58, 0], [0.58, 0.075], [HALF, 0.1]]], mood.tone('#f4efe2', 0.02), { lift: 0.043 }], [[-0.86, -0.75, -0.64, 0.64, 0.75, 0.86].map((x) => box(x, 0.018, 0.075, 0.038)), mood.tone(ours, 0.02), { lift: 0.051 }])),
        // A hurdle, and flowers in the colours of the day.
        sheet(0.45, pile(0,
          [[-0.075, -0.045, -0.015, 0.015, 0.045, 0.07].flatMap((x, n) => [bar([-s * 0.8 + x, 0.05], [-s * 0.8 + x * 1.15, 0.105 + (n % 2) * 0.016], 0.006), circle(-s * 0.8 + x * 1.15, 0.11 + (n % 2) * 0.016, 0.019, 12)]), mood.tone(theirs)],
          [[box(-s * 0.8, 0, 0.21, 0.066)], mood.tone('#efe6d2')], [[box(-s * 0.8, 0.024, 0.21, 0.018)], mood.tone(ours)],
          [[box(s * 0.8 - 0.085, 0, 0.014, 0.14), box(s * 0.8 + 0.085, 0, 0.014, 0.14), box(s * 0.8 - 0.085, 0, 0.05, 0.011), box(s * 0.8 + 0.085, 0, 0.05, 0.011)], mood.tone('#4f5964')],
          [[box(s * 0.8, 0.104, 0.22, 0.04)], mood.tone('#fbf4e2')], [[-0.075, 0, 0.075].map((x) => box(s * 0.8 + x, 0.104, 0.036, 0.04)), mood.tone(ours), { thick: 0.004 }])),
      ],
      ...light(mood, [0, 0.85, 0.1], 2.4, '#fff0d0'),
      ground: { colour: mood.tone('#5f9f57').top, far: mood.tone('#5f9f57', 0.25).top, drawn: 'grass', flat: [
        { colour: mood.tone('#b9593f', 0.04).top, shapes: [{ ring: lane(1), holes: [lane(0)] }] },
        { colour: mood.tone('#fbf4e2', 0.04).top, shapes: [...[0, 1, 2, 3, 4, 5].map((n) => ({ ring: lane(n / 5 + 0.012), holes: [lane(n / 5 - 0.012)] })), { ring: bar([s * 0.3, 0.17], [s * 0.36, 0.63], 0.014, 0.018) }] },
      ] },
      rows: {
        back: { z: -0.3, on: () => 0, far: 0.2, tall: 0.2 },
        middle: { z: -0.04, on: () => 0, far: 0.08, tall: 0.3, taken: [[-0.95, -0.58], [0.58, 0.95]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.74, far: 0.1, tall: 0.22 },
      },
    };
  },
};

const circus: Place = {
  when: 'a circus or a fair: the big top, a big wheel, lights',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [red, blue, cream] = [pick(d, ['#b8372f', '#a83a52', '#c25a2e']), pick(d, ['#2f5f86', '#2c6f73', '#4a4a86']), '#f4e6c6'];
    // The big top: a roof that hollows, and walls, both cut in gores that meet at the pole.
    const [w, eave, peak] = [0.5, 0.4, 0.92];
    const edge = (k: number, t: number): [number, number] => [k * (w + 0.05) * t ** 1.35, peak - (peak - eave) * t];
    const gore = (a: number, b: number): Ring => [...line(10, (t) => edge(a, t)), ...line(6, (t): [number, number] => [(a + (b - a) * t) * (w + 0.05), eave - 0.045 * sin(PI * t)]).slice(1, -1), ...line(10, (t) => edge(b, 1 - t))];
    const gores = 10;
    const parts = Array.from({ length: gores }, (_, n) => [-1 + (2 * n) / gores, -1 + (2 * (n + 1)) / gores]);
    const odd = <T>(all: T[], k: number) => all.filter((_, n) => n % 2 === k);
    const [x, y, r] = [s * 0.66, 0.44, 0.25];
    const spokes = line(9, (t) => [t * PI * 2, 0]).slice(0, -1).map(([a]) => a);
    const wheel: Card['move'] = { how: 'turn', far: 0, takes: 46 * s, about: [x, y] };
    const booth = (at: number, high: number) => {
      const stripes = Array.from({ length: 6 }, (_, n) => at - 0.15 + n * 0.05);
      const slat = (a: number): Ring => [[at + (a - at) * 0.8, high], [at + (a + 0.05 - at) * 0.8, high], [a + 0.05, high * 0.76], ...line(6, (t): [number, number] => [a + 0.025 + 0.025 * cos(PI * t), high * 0.76 - 0.022 * sin(PI * t)]), [a, high * 0.76]];
      return { wall: { ring: box(at, 0, 0.26, high * 0.9), holes: [box(at, high * 0.36, 0.2, high * 0.34)] } as Outline, inner: box(at, high * 0.3, 0.23, high * 0.45), odd: odd(stripes, 0).map(slat), even: odd(stripes, 1).map(slat), sill: box(at, high * 0.33, 0.28, 0.022) };
    };
    const booths = [booth(-s * 0.74, 0.4), booth(s * 0.76, 0.34)];
    const ropes = [string([0, peak - 0.02], [-0.88, 0.66], 0.09, 11), string([0, peak - 0.02], [0.88, 0.66], 0.09, 11)];
    const curb = (a: number, b: number): Ring => [[a, 0], [b, 0], [b, 0.075 + 0.02 * cos(b * 1.6)], [a, 0.075 + 0.02 * cos(a * 1.6)]];
    const blocks = Array.from({ length: 12 }, (_, n) => -0.9 + n * 0.15);
    return {
      layers: [
        heaven(making, { clouds: 1, more: pile(0.045, [[hills(d, HALF * 0.98, 0.14, 0.24, 1.4)], mood.tone('#5a7a72', 0.75)]) }),
        sheet(-0.52, pile(0,
          [[bar([x, y], [x - 0.13, 0], 0.02), bar([x, y], [x + 0.13, 0], 0.02)], mood.tone('#4a4a5a', 0.3)],
          [[hoop(x, y, r, r, 0.94), hoop(x, y, r * 0.62, r * 0.62, 0.94), ...spokes.map((a) => bar([x, y], [x + r * cos(a), y + r * sin(a)], 0.007)), circle(x, y, 0.035, 18)], mood.tone(cream, 0.22), { move: wheel, part: 'wheel' }],
          [odd(spokes, 0).map((a) => circle(x + r * cos(a), y + r * sin(a), 0.034, 16)), mood.tone(red, 0.2), { move: wheel, part: 'wheel' }],
          [odd(spokes, 1).map((a) => circle(x + r * cos(a), y + r * sin(a), 0.034, 16)), mood.tone(blue, 0.2), { move: wheel, part: 'wheel' }],
          [line(16, (t) => [t * PI * 2, 0]).slice(1).map(([a]) => circle(x + r * 0.8 * cos(a), y + r * 0.8 * sin(a), 0.01, 8)), lamp(mood, '#ffd88a', 1.4), { move: wheel, part: 'wheel', ...shine(mood, [x, y], 1, 0.35) }])),
        sheet(-0.4, pile(0,
          [[box(0, 0, w * 2, eave)], mood.tone(cream, 0.14)],
          [odd(parts, 0).map(([a, b]) => [[a * w, 0], [b * w, 0], [b * w, eave], [a * w, eave]]), mood.tone(shift(red, -0.04), 0.14)],
          [[[[-0.13, 0], [0.13, 0], [0.1, 0.18], [0, 0.31], [-0.1, 0.18]]], lamp(mood, '#ffc56a', 1.1, '#4a2a30'), shine(mood, [0, 0.16], 0.8, 0.5)],
          [[[[-0.13, 0], [-0.075, 0], [-0.06, 0.13], [0, 0.31], [-0.11, 0.2]], [[0.13, 0], [0.075, 0], [0.06, 0.13], [0, 0.31], [0.11, 0.2]]], mood.tone(blue, 0.1)],
          [odd(parts, 1).map(([a, b]) => gore(a, b)), mood.tone(cream, 0.08, { high: 0.9 })],
          [odd(parts, 0).map(([a, b]) => gore(a, b)), mood.tone(red, 0.08, { high: 0.9 })],
          [[...ropes.map((g) => strip(g, () => 0.005)), bar([-0.88, 0], [-0.88, 0.68], 0.014), bar([0.88, 0], [0.88, 0.68], 0.014)], mood.tone('#4a3a3a', 0.1)],
          [ropes.flatMap((g) => g.slice(1, -1).map(([a, b]) => circle(a, b - 0.014, 0.0145, 12))), lamp(mood, '#ffd88a', 1.4, cream)],
          [[bar([0, peak - 0.02], [0, peak + 0.17], 0.011), [[0, peak + 0.17], [0.13, peak + 0.13], [0, peak + 0.09]]], mood.tone(blue, 0.05), { move: { how: 'rock', far: 0.03, takes: 3, about: [0, peak] } }])),
        sheet(-0.14, pile(0,
          [booths.map((b) => b.inner), lamp(mood, '#ffc56a', 1, '#5a3a3a'), shine(mood, [-s * 0.74, 0.22], 0.6, 0.4)],
          [booths.map((b) => b.wall), mood.tone(blue, 0.05)], [booths.map((b) => b.sill), mood.tone(cream)],
          [booths.flatMap((b) => b.even), mood.tone(cream, 0.03, { high: 0.3 })], [booths.flatMap((b) => b.odd), mood.tone(red, 0.03, { high: 0.3 })]), 78, 1),
        sheet(0.48, pile(0,
          [odd(blocks, 0).map((a) => curb(a, a + 0.15)), mood.tone(red)], [odd(blocks, 1).map((a) => curb(a, a + 0.15)), mood.tone(blue)],
          [[strip(line(24, (t) => [-0.9 + 1.8 * t, 0.082 + 0.02 * cos((-0.9 + 1.8 * t) * 1.6)]), () => 0.018), ...blocks.map((a) => star(a + 0.075, 0.042, 0.022, 5, 0.45))], mood.tone(cream)])),
      ],
      ...light(mood, [0, 0.5, 0.12], 1.5),
      ground: { colour: mood.tone('#dcb476').top, far: mood.tone('#a8a063', 0.35).top, drawn: 'sand' },
      rows: {
        back: { z: -0.3, on: () => 0, far: 0.15, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.06, tall: 0.3, taken: [[-0.95, -0.58], [0.58, 0.95]] },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.3, on: () => 0.62, far: 0.05, tall: 0.22 },
      },
    };
  },
};

/** Tongues of fire from here to there. `inner`: 1 for the whole flame, less for its heart. */
function flames(d: Dice, from: number, to: number, high: number, inner = 1): Ring {
  const count = max(2, Math.round((to - from) / (high * 0.42)));
  const w = (to - from) / count;
  return [[from, 0], ...Array.from({ length: count }, (_, n) => {
    const [x, h, lean] = [from + w * (n + 0.5), high * inner * between(d, 0.55, 1), between(d, -0.3, 0.45) * w];
    return bend([[x - w / 2, high * 0.12 * inner], [x - w * 0.36, h * 0.42], [x + lean * 0.5, h * 0.72], [x + lean, h], [x + lean * 0.7 + w * 0.12, h * 0.62], [x + w * 0.38, h * 0.36], [x + w / 2, high * 0.12 * inner]], 3);
  }).flat(), [to, 0]];
}

const underworld: Place = {
  when: 'the underworld, hell, deep caves with fire',
  make: ({ d, mood: day }) => {
    const [dark, rock, glow, fire] = pick(d, [['#1a1030', '#4a2f62', '#d8502e', '#ffb048'], ['#101a33', '#2f3f6e', '#c4483f', '#ffa24a'], ['#0b1c22', '#22525a', '#c8622e', '#ffbe5a']]);
    const mood: Mood = { ...own(day, { top: blend(dark, glow, 0.45), low: blend(glow, fire, 0.35), haze: glow, over: dark, much: 0.18 }), weather: 'cloudy' };
    const s = sideOf(d);
    // Far away in the glow stands a gate with two towers.
    const g = s * between(d, 0.12, 0.2);
    const spike = (x: number, w: number, h: number): Ring => [[x - w, 0.2], [x + w, 0.2], [x + w * 0.7, h], [x + w * 0.95, h + 0.012], [x, h + w * 3.4], [x - w * 0.95, h + 0.012], [x - w * 0.7, h]];
    const gate: Shapes = [spike(g - 0.115, 0.034, 0.44), spike(g + 0.115, 0.034, 0.48), { ring: [[g - 0.1, 0.2], [g + 0.1, 0.2], [g + 0.1, 0.46], [g + 0.05, 0.46], [g + 0.05, 0.49], [g - 0.05, 0.49], [g - 0.05, 0.46], [g - 0.1, 0.46]], holes: [arch(g, 0.29, 0.1, 0.125)] }, spike(-s * 0.3, 0.022, 0.33), spike(-s * 0.36, 0.016, 0.29)];
    // The mouth of a cave: rock all round, with stone icicles that hang from its roof.
    const cave = (high: number, open: number, roof: number, icicles: number): Ring => {
      const edge = (t: number): [number, number] => [-open * Math.sign(cos(PI * t)) * abs(cos(PI * t)) ** 0.7, roof * sin(PI * t) ** 0.55];
      const hanging = Array.from({ length: icicles }, (_, n) => 0.2 + (0.6 * (n + between(d, 0.2, 0.8))) / icicles);
      const inner = line(60, (t, n) => { const [x, y] = edge(t); return [x + (n % 2) * 0.012, y + (n % 3) * 0.008]; });
      const teeth = hanging.flatMap((t) => { const [a, b, long] = [edge(t - 0.016), edge(t + 0.016), between(d, 0.07, 0.26)]; return [{ t: t - 0.016, at: a }, { t: t - 0.004, at: [a[0] * 0.65 + b[0] * 0.35, a[1] - long * 0.5] }, { t, at: [(a[0] + b[0]) / 2, a[1] - long] }, { t: t + 0.004, at: [a[0] * 0.35 + b[0] * 0.65, b[1] - long * 0.5] }, { t: t + 0.016, at: b }]; });
      const all = [...inner.map((at, n) => ({ t: n / 60, at })).filter(({ t }) => hanging.every((h) => abs(h - t) > 0.018)), ...teeth].sort((a, b) => a.t - b.t).map(({ at }): Spot => [at[0], at[1]]);
      return [[HALF, 0], ...line(26, (t): [number, number] => { const x = HALF * (1 - 2 * t); return [x, rim(x, high) * (high > 1.2 ? 1 : between(d, 0.96, 1.02))]; }), [-HALF, 0], ...all];
    };
    // Ribs, as if something huge had died here.
    const ribs = (n: number, x: number, high: number) => [-1, 1].flatMap((way) => Array.from({ length: n }, (_, k): Ring => { const [at, h] = [way * (x + k * 0.1), high * (1 - k * 0.2)]; return strip(bend([[at + way * 0.02, 0], [at + way * h * 0.16, h * 0.4], [at + way * h * 0.1, h * 0.76], [at - way * h * 0.22, h]], 6), (t) => h * (0.105 - 0.09 * t)); }));
    const burn = (z: number, from: number, to: number, high: number, n: number, more: Partial<Card> = {}): Card[] => {
      const move: Card['move'] = { how: 'drift', far: 0.012, takes: 1.7 + n * 0.4, after: n };
      return pile(z, [[flames(d, from, to, high)], { top: glow, low: fire, high: high * 0.8, glow: 0.85 }, { move, ...more }], [[flames(d, from + 0.02, to - 0.02, high, 0.58)], { top: fire, low: '#ffe9a8', high: high * 0.4, glow: 1.05 }, { move: { ...move, takes: 1.3 + n * 0.3 } }]);
    };
    const crag = (low: number, high: number): Ring => [[-HALF, 0], ...line(26, (t, n): [number, number] => { const x = HALF * (2 * t - 1) + (n % 26 ? between(d, -0.024, 0.024) : 0); return [x, low + (n % 2 ? high : high * 0.25) * (0.2 + 0.8 * abs(x / HALF) ** 1.6) * between(d, 0.7, 1.1)]; }), [HALF, 0]];
    return {
      layers: [
        heaven({ d, mood }, { clouds: 0, sun: false, more: pile(0.03, [[cave(1.3, 0.56, 0.72, 7)], { top: rock, low: blend(rock, glow, 0.45), high: 0.75 }], [[land(HALF * 0.98, (x) => 0.2 + 0.1 * abs(sin(x * 5 + s))), ...gate], { top: blend(rock, glow, 0.16), low: blend(rock, glow, 0.5), high: 0.5 }]) }),
        sheet(-0.5, burn(0, -0.62, 0.62, 0.26, 0, { shine: { at: [s * 0.1, 0.2], wide: 1.6, much: 0.3, colour: glow } })),
        sheet(-0.44, pile(0, [[cave(1.12, 0.77, 0.84, 6)], { top: blend(dark, rock, 0.6), low: blend(dark, rock, 0.9), high: 0.8 }], [[crag(0.05, 0.12)], mood.tone(rock, 0.1)])),
        sheet(-0.24, pile(0, [ribs(3, 0.62, 0.58), { top: '#f0dcc0', low: '#b99a90', high: 0.4, glow: 0.12 }], [[crag(0.02, 0.1)], mood.tone(rock, 0.08)])),
        sheet(0.12, [...burn(0, -0.9, -0.62, 0.17, 1, { shine: { at: [-0.76, 0.1], wide: 0.6, much: 0.5, colour: fire } }), ...burn(0.004, 0.66, 0.9, 0.14, 2, { shine: { at: [0.78, 0.1], wide: 0.6, much: 0.5, colour: fire } }), ...pile(0.03, [[-0.76, 0.78].map((x) => dome(x, 0, 0.36, 0.05)), mood.tone(rock, 0)])]),
        sheet(0.48, pile(0, [[crag(0.035, 0.17)], mood.tone(shift(rock, -0.05), 0, { high: 0.2 })])),
      ],
      ground: { colour: blend(dark, rock, 0.8), far: blend(rock, glow, 0.35), drawn: 'stones' },
      rows: {
        back: { z: -0.34, on: () => 0.05, far: 0.2, tall: 0.2 },
        middle: { z: -0.08, on: () => 0, far: 0.06, tall: 0.3 },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.6, far: 0.1, tall: 0.22 },
      },
      falls: 'embers',
      fire: { at: [0, 0.3, -0.05], colour: '#ff9a58', much: 0.75 },
      light: { dark: 1, key: '#ffd2b4', much: 2.4, sky: blend(rock, '#c8b8e8', 0.55), floor: glow, soft: 1.3, behind: dark },
    };
  },
};

/** A bowl of fire on a foot: the foot, the flame. */
const brazier = (d: Dice, x: number, y: number, size: number) => ({ bowl: [bar([x, y], [x, y + size * 0.4], size * 0.16), [[x - size * 0.42, y + size * 0.62], [x + size * 0.42, y + size * 0.62], [x + size * 0.18, y + size * 0.32], [x - size * 0.18, y + size * 0.32]] as Ring], flame: flames(d, x - size * 0.3, x + size * 0.3, size * 0.95).map(([a, b]) => [a, b + y + size * 0.55] as const) });

const arena: Place = {
  when: 'a Roman arena: gladiators, emperors, old Rome',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [warm, red] = [pick(d, ['#e0bd8c', '#d9c09c', '#dca97c']), pick(d, ['#a8322d', '#8f2f4a'])];
    const up = (x: number) => 0.15 * x * x;
    // Half of the upper wall has fallen, as everyone knows it.
    const wall = (x: number) => (s * x > 0.42 ? 0.86 - 0.05 * Math.floor((s * x - 0.42) / 0.07) : 0.93) + up(x) * 0.6;
    const top: Spot[] = [];
    for (let x = -HALF; x <= HALF + 0.001; x += 0.031) top.push([x, wall(x)], [min(HALF, x + 0.031), wall(x)]);
    const arches = (from: number, high: number, wide: number, step: number, until = 1) => line(Math.round(1.72 / step), (t) => [-0.86 + 1.72 * t, 0]).filter(([x]) => s * x < until).map(([x]) => arch(x, from + up(x), wide, high));
    const seats = [2, 1, 0].map((k) => heads(d, -HALF, HALF, 0.0165, (x) => 0.33 + k * 0.095 + up(x), (x) => 0.2 + k * 0.095 + up(x)));
    const sails = [-0.62, -0.31, 0, 0.31].map((x) => s * x).map((x): Ring => [...line(12, (t): [number, number] => [x - 0.14 + 0.28 * t, 0.9 + up(x) - 0.02]), ...line(12, (t): [number, number] => [x + 0.14 - 0.28 * t, 0.86 + up(x) - 0.1 * sin(PI * t) ** 0.8])]);
    const fires = [brazier(d, -0.78, 0.45, 0.13), brazier(d, 0.78, 0.45, 0.13)];
    const pillar = (x: number, high: number): Ring[] => [box(x, 0, 0.17, 0.04), [[x - 0.055, 0.04], [x + 0.055, 0.04], [x + 0.045, high - 0.05], [x - 0.045, high - 0.05]], [[x - 0.045, high - 0.05], [x + 0.045, high - 0.05], [x + 0.085, high - 0.02], [x + 0.085, high], [x - 0.085, high], [x - 0.085, high - 0.02]]];
    const wreath = star(0, 0, 1, 8, 0.6);
    return {
      layers: [
        heaven(making, { clouds: 1 }),
        sheet(-0.52, pile(0,
          [[[[-HALF, 0], ...top, [HALF, 0]]], mood.tone(shift(warm, -0.26), 0.3)],
          [[{ ring: [[-HALF, 0.3], ...top, [HALF, 0.3]], holes: arches(0.66, 0.15, 0.075, 0.123, 0.72) }], mood.tone(warm, 0.3, { high: 0.9 })],
          [[strip(line(30, (t) => [HALF * (2 * t - 1), 0.635 + up(HALF * (2 * t - 1))]), () => 0.022), strip(line(30, (t) => [s * (-HALF + 1.6 * t), 0.845 + up(-HALF + 1.6 * t)]), () => 0.016)], mood.tone(shift(warm, 0.06), 0.24)],
          [sails, mood.tone(red, 0.22, { high: 0.9 })])),
        sheet(-0.44, pile(0,
          ...seats.map((g, k): [Shapes, Tone] => [[g], mood.tone(k % 2 ? '#c9a27a' : '#a8785a', 0.24 - k * 0.04)]),
          [Array.from({ length: 34 }, (_, n) => { const x = between(d, -0.88, 0.88); return circle(x, 0.31 + (n % 3) * 0.095 + up(x) - between(d, 0, 0.04), 0.013, 10); }), mood.tone('#f2e4c8', 0.15), { thick: 0.004 }],
          [Array.from({ length: 20 }, (_, n) => { const x = between(d, -0.88, 0.88); return circle(x, 0.31 + (n % 3) * 0.095 + up(x) - between(d, 0, 0.04), 0.013, 10); }), mood.tone(red, 0.15), { thick: 0.004 }],
          [[arch(0, 0, 0.27, 0.235)], lamp(mood, '#ff9a4a', 0.7, '#3a2a2a')],
          [[-0.09, -0.045, 0, 0.045, 0.09].map((x) => bar([x, 0], [x, 0.23], 0.008)).concat([0.06, 0.12, 0.18].map((y) => box(0, y, 0.26, 0.008))), mood.tone('#4a3a34', 0.1)],
          [[{ ring: [[-HALF, 0], ...line(30, (t): [number, number] => [HALF * (2 * t - 1), 0.25 + up(HALF * (2 * t - 1))]), [HALF, 0]], holes: [arch(0, 0.002, 0.23, 0.205)] }], mood.tone(warm, 0.14, { high: 0.3 })],
          [[-0.6, -0.34, 0.34, 0.6].map((x): Ring => [[x - 0.05, 0.23 + up(x)], [x + 0.05, 0.23 + up(x)], [x + 0.05, 0.09], [x, 0.055], [x - 0.05, 0.09]]), mood.tone(red, 0.1)],
          [[...[-0.6, -0.34, 0.34, 0.6].map((x) => put(wreath, x, 0.15, 0.024)), hoop(0, 0.0, 0.16, 0.235, 0.82, 0, PI)], mood.tone('#f0d9a4', 0.08)])),
        sheet(-0.06, pile(0, [[...pillar(-0.78, 0.45), ...pillar(0.78, 0.45)], mood.tone(shift(warm, 0.03), 0.04, { high: 0.4 })], [fires.map((f) => f.flame), { top: '#f08a3a', low: '#ffd27a', high: 0.62, glow: lit(mood) ? 1.3 : 0.5 }, { move: { how: 'drift', far: 0.004, takes: 1.1 }, ...shine(mood, [-0.78, 0.58], 0.8, 0.5, '#ff9a4a') }], [fires.flatMap((f) => f.bowl), mood.tone('#6d4a34', 0.02), shine(mood, [0.78, 0.58], 0.8, 0.5, '#ff9a4a')]), 78, 1),
        sheet(0.48, pile(0,
          [[put(box(0, 0, 0.016, 0.3), s * 0.78, 0.03, 0.78, s * 0.42), put([[-0.012, 0.29], [-0.04, 0.34], [-0.036, 0.4], [-0.02, 0.35], [0, 0.42], [0.02, 0.35], [0.036, 0.4], [0.04, 0.34], [0.012, 0.29]], s * 0.78, 0.03, 0.78, s * 0.42)], mood.tone('#7a5a3a')],
          [[circle(-s * 0.76, 0.11, 0.1, 30)], mood.tone('#c8963e')], [[circle(-s * 0.76, 0.11, 0.082, 30)], mood.tone(red)], [[put(wreath, -s * 0.76, 0.11, 0.05), circle(-s * 0.76, 0.11, 0.022, 14)], mood.tone('#e9c46a')],
          [[hills(d, HALF, 0.03, 0.07, 2.2)], mood.tone('#d3a96c')])),
      ],
      ...light(mood, [0, 0.55, 0], 1.7, '#ffb26a'),
      ground: { colour: mood.tone('#e6c68e').top, far: mood.tone('#e6c68e', 0.3).top, drawn: 'sand' },
      rows: {
        back: { z: -0.32, on: () => 0, far: 0.2, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.07, tall: 0.3, taken: [[-0.95, -0.66], [0.66, 0.95]] },
        front: { z: 0.3, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.8, far: 0.15, tall: 0.22 },
      },
    };
  },
};

/** A palm: its trunk, and the leaves as separate sheets that hang over. */
function palm(d: Dice, x: number, y: number, high: number, lean: number) {
  const head: Spot = [x + lean * high, y + high * 0.78];
  const leaf = (a: number, long: number): Ring => {
    const mid = bend([head, [head[0] + cos(a) * long * 0.5, head[1] + sin(a) * long * 0.5 + long * 0.1], [head[0] + cos(a) * long, head[1] + sin(a) * long - long * 0.16]], 7);
    const side = (way: number) => mid.map(([p, q], n): Spot => { const t = n / (mid.length - 1); const w = long * 0.17 * sin(PI * t ** 0.7) * (n % 2 ? 1 : 0.45); return [p - way * sin(a) * w, q + way * cos(a) * w - (way < 0 ? w * 0.3 : 0)]; });
    return [...side(1), ...side(-1).reverse()];
  };
  return { trunk: strip(bend([[x, y], [x + lean * high * 0.35, y + high * 0.4], head], 6), (t) => high * (0.075 - 0.035 * t)), leaves: [2.9, 2.35, 1.75, 1.2, 0.65, 0.12, -0.35, 3.5].map((a) => leaf(a + between(d, -0.1, 0.1), high * between(d, 0.36, 0.44))) };
}

const temple: Place = {
  when: 'an old temple overgrown by the jungle: Maya, Aztecs, a lost city',
  make: (making) => jungle(making),
};
const egypt: Place = {
  when: 'ancient Egypt: pyramids and temples in the sand',
  make: (making) => desert(making),
};
const jungle: Place['make'] = (making) => {
  const { d, mood } = making;
  const s = sideOf(d);
  const [stoneOf, leaf] = [pick(d, ['#c9b78c', '#b8ae98', '#cda883']), pick(d, ['#2f6a4a', '#3f7340', '#26645a'])];
  const steps = [0.52, 0.43, 0.345, 0.265, 0.19];
  const h = 0.118;
  const vine = (x: number, y: number, long: number): Ring => strip(bend([[x, y], [x + 0.02, y - long * 0.35], [x - 0.015, y - long * 0.7], [x + 0.01, y - long]], 5), (t) => 0.012 - 0.008 * t);
  const big = (x: number, y: number, a: number, long: number): Ring => { const lobes = 6; const edge = (way: number) => line(lobes * 2, (t, n): [number, number] => { const w = long * 0.34 * sin(PI * t ** 0.62) * (n % 2 ? 1 : 0.42); return [way * w, long * (t + (n % 2 ? 0.06 : 0))]; }); return put([...edge(1), [0, long * 1.05], ...edge(-1).reverse()], x, y, 1, a); };
  const idol = -s * 0.74;
  const trees = [-0.8, -0.62, 0.66, 0.84].map((x) => palm(d, x, 0, between(d, 0.6, 0.78), -0.12 * Math.sign(x)));
  return {
    layers: [
      heaven(making, { clouds: 1, more: pile(0.035, [[bank(d, 0.34, 0.5, 12)], mood.tone(leaf, 0.72, { high: 0.6 })], [[bank(d, 0.2, 0.3, 15)], mood.tone(leaf, 0.58, { high: 0.4 })]) }),
      sheet(-0.45, pile(0,
        [[box(0, h * 5 + 0.02, 0.09, 0.12)], lamp(mood, '#ffb45a', 1.2, '#3a3230'), shine(mood, [0, h * 5 + 0.08], 0.7, 0.55)],
        [[{ ring: [[-0.15, h * 5], [0.15, h * 5], [0.15, h * 5 + 0.15], [0.17, h * 5 + 0.15], [0.17, h * 5 + 0.18], [0.12, h * 5 + 0.2], [0.09, h * 5 + 0.32], [-0.09, h * 5 + 0.32], [-0.12, h * 5 + 0.2], [-0.17, h * 5 + 0.18], [-0.17, h * 5 + 0.15], [-0.15, h * 5 + 0.15]], holes: [box(0, h * 5 + 0.02, 0.07, 0.1), box(0, h * 5 + 0.225, 0.04, 0.06), box(-0.055, h * 5 + 0.225, 0.028, 0.045), box(0.055, h * 5 + 0.225, 0.028, 0.045)] }, ...steps.filter((_, k) => k % 2 === 0).map((w, i): Ring => [[-w, i * 2 * h], [w, i * 2 * h], [w - 0.03, (i * 2 + 1) * h], [-w + 0.03, (i * 2 + 1) * h]])], mood.tone(stoneOf, 0.26, { high: 0.7 })],
        [steps.filter((_, k) => k % 2).map((w, i): Ring => [[-w, (i * 2 + 1) * h], [w, (i * 2 + 1) * h], [w - 0.03, (i * 2 + 2) * h], [-w + 0.03, (i * 2 + 2) * h]]), mood.tone(shift(stoneOf, -0.05), 0.26, { high: 0.7 })],
        [steps.map((w, k) => box(0, (k + 1) * h - 0.016, w * 2 - 0.02, 0.016)), mood.tone(shift(stoneOf, 0.06), 0.2)],
        [[[[-0.115, 0], [0.115, 0], [0.075, h * 5], [-0.075, h * 5]]], mood.tone(shift(stoneOf, 0.04), 0.2)],
        [line(16, (t) => [0.1 - 0.035 * t, 0.02 + (h * 5 - 0.03) * t]).map(([w, y]) => box(0, y, w * 2, 0.011)), mood.tone(shift(stoneOf, -0.12), 0.24)],
        [[...[-0.46, -0.31, 0.22, 0.38].map((x, n) => vine(s * x, h * (n === 0 || n === 3 ? 2 : 3) + 0.01, 0.17)), dome(-0.5, 0, 0.34, 0.09), dome(0.52, 0, 0.3, 0.11)], mood.tone(leaf, 0.26)])),
      sheet(-0.26, [
        ...pile(0, [trees.map((t) => t.trunk), mood.tone('#7a5a40', 0.16)]),
        ...trees.map((t, n): Card => ({ shapes: t.leaves.map(outline), tone: mood.tone(shift(leaf, n % 2 ? 0.04 : -0.03), 0.16, { high: 0.9 }), lift: 0.012 + n * 0.011, part: `palm${n}`, move: { how: 'rock', far: 0.02, takes: 5 + n * 0.7, about: [...t.trunk[6]], after: n * 2 } })),
        ...pile(0.062, [[bank(d, 0.03, 0.055, 14)], mood.tone(shift(leaf, 0.05), 0.18)]),
      ]),
      sheet(0.04, pile(0,
        [[{ ring: [[idol - 0.095, 0], [idol + 0.095, 0], [idol + 0.09, 0.27], [idol + 0.12, 0.28], [idol + 0.11, 0.33], [idol + 0.05, 0.38], [idol - 0.05, 0.38], [idol - 0.11, 0.33], [idol - 0.12, 0.28], [idol - 0.09, 0.27]], holes: [circle(idol - 0.04, 0.24, 0.02, 14, 0.7), circle(idol + 0.04, 0.24, 0.02, 14, 0.7), box(idol, 0.1, 0.1, 0.026)] }], mood.tone(stoneOf, 0.06)],
        [[[[idol - 0.014, 0.235], [idol + 0.014, 0.235], [idol + 0.028, 0.155], [idol - 0.028, 0.155]], bar([idol - 0.07, 0.285], [idol + 0.07, 0.285], 0.016), dome(idol, 0, 0.26, 0.05), dome(s * 0.78, 0, 0.3, 0.12), dome(s * 0.62, 0, 0.2, 0.07)], mood.tone(shift(stoneOf, -0.08), 0.08)])),
      sheet(0.48, pile(0,
        [[big(-0.87, 0, 0.1, 0.25), big(-0.67, 0, -0.5, 0.13), big(0.88, 0, 0, 0.26), big(0.66, 0, 0.45, 0.12)], mood.tone(shift(leaf, -0.02), 0, { high: 0.3 })],
        [[big(-0.82, 0, -0.5, 0.2), big(0.82, 0, 0.42, 0.21), big(-0.76, 0, 0.35, 0.14), big(0.76, 0, -0.3, 0.13)], mood.tone(shift(leaf, 0.08), 0, { high: 0.3 })],
        [[grass(d, 0.025, 0.05, 50)], mood.tone(shift(leaf, -0.06))])),
    ],
    ...light(mood, [0, 0.4, 0], 1),
    ground: { colour: mood.tone('#7f8f55').top, far: mood.tone('#7f8f55', 0.4).top, drawn: 'stones' },
    rows: {
      back: { z: -0.34, on: () => 0, far: 0.25, tall: 0.2 },
      middle: { z: -0.04, on: () => 0, far: 0.09, tall: 0.3, taken: [[idol - 0.14, idol + 0.14]] },
      front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
      air: { z: -0.4, on: () => 0.78, far: 0.15, tall: 0.22 },
    },
  };
};
const desert: Place['make'] = (making) => {
  const { d, mood } = making;
  const s = sideOf(d);
  const [sand, stoneOf, blue] = [pick(d, ['#e8c284', '#e6b67c']), pick(d, ['#d9a868', '#cf9a72']), '#2c6f86'];
  const tower = (x: number, k = 1): Ring => [[x - 0.23 * k, 0], [x + 0.23 * k, 0], [x + 0.185 * k, 0.56], [x + 0.205 * k, 0.575], [x + 0.21 * k, 0.6], [x - 0.21 * k, 0.6], [x - 0.205 * k, 0.575], [x - 0.185 * k, 0.56]];
  const far = [[s * 0.02, 0.4, 0.72], [-s * 0.72, 0.26, 0.5]];
  const lotus = (x: number, h: number): Ring[] => [box(x, 0, 0.15, 0.035), [[x - 0.05, 0.03], [x + 0.05, 0.03], [x + 0.043, h - 0.1], [x - 0.043, h - 0.1]], [[x - 0.043, h - 0.1], [x + 0.043, h - 0.1], [x + 0.06, h - 0.05], [x + 0.095, h - 0.02], [x - 0.095, h - 0.02], [x - 0.06, h - 0.05]], box(x, h - 0.02, 0.13, 0.03)];
  const needle = (x: number, h: number): Ring => [[x - 0.032, 0], [x + 0.032, 0], [x + 0.022, h], [x, h + 0.05], [x - 0.022, h]];
  const trees = [palm(d, -s * 0.86, 0, 0.62, s * 0.1), palm(d, -s * 0.7, 0, 0.46, -s * 0.02)];
  const person = (x: number, k: 1 | -1): Ring[] => [circle(x, 0.375, 0.024, 14), [[x - 0.04, 0.345], [x + 0.04, 0.345], [x + 0.02, 0.25], [x + 0.045, 0.19], [x - 0.045, 0.19], [x - 0.02, 0.25]], bar([x + k * 0.03, 0.335], [x + k * 0.1, 0.3], 0.014), bar([x + k * 0.1, 0.4], [x + k * 0.1, 0.14], 0.009), bar([x - 0.02, 0.19], [x - 0.03, 0.09], 0.018), bar([x + 0.02, 0.19], [x + 0.03, 0.09], 0.018)];
  return {
    layers: [
      heaven(making, { clouds: 1, more: pile(0.03, [far.map(([x, w, h]): Ring => [[x - w, 0.1], [x + w, 0.1], [x, h + 0.16]]), mood.tone('#d3a06a', 0.62, { high: 0.6 })], [far.map(([x, w, h]): Ring => [[x + w * 0.3, 0.1], [x + w, 0.1], [x, h + 0.16]]), mood.tone('#a8714e', 0.6, { high: 0.6 })], [[hills(d, HALF * 0.98, 0.14, 0.26, 1)], mood.tone(sand, 0.55, { high: 0.3 })]) }),
      sheet(-0.45, [
        ...[-0.4, 0.4].map((x, n): Card => ({ shapes: [bar([x, 0.3], [x, 0.82], 0.01), [[x, 0.82], [x + 0.12, 0.79], [x + 0.11, 0.75], [x, 0.74]] as Ring].map(outline), tone: mood.tone('#b8423a', 0.24), lift: n * 0.002, move: { how: 'rock', far: 0.02, takes: 3 + n, about: [x, 0.3] } })),
        ...pile(0.012,
          [[box(0, 0, 0.24, 0.36)], lamp(mood, '#ffb45a', 0.9, '#5a4038'), shine(mood, [0, 0.16], 0.9, 0.55)],
          [[{ ring: box(0, 0, 0.36, 0.44), holes: [[[-0.075, 0.002], [0.075, 0.002], [0.065, 0.33], [-0.065, 0.33]]] }], mood.tone(shift(stoneOf, 0.05), 0.24)],
          [[box(0, 0.42, 0.4, 0.035), circle(0, 0.385, 0.018, 16), ...[-1, 1].map((k) => strip(bend([[k * 0.015, 0.385], [k * 0.07, 0.4], [k * 0.13, 0.385]], 5), (t) => 0.022 - 0.018 * t))], mood.tone(blue, 0.15)],
          [[tower(-0.38), tower(0.38)], mood.tone(stoneOf, 0.24, { high: 0.6 })],
          [[-0.38, 0.38].flatMap((x) => [person(x, x < 0 ? 1 : -1), [box(x, 0.45, 0.33, 0.014), box(x, 0.525, 0.32, 0.01)]].flat()), mood.tone(shift(stoneOf, -0.17), 0.22), { thick: 0.004 }],
          [[-0.38, 0.38].map((x) => box(x, 0.6, 0.43, 0.022)), mood.tone(blue, 0.18)],
          [[needle(-0.7, 0.56), needle(0.7, 0.56)], mood.tone(shift(stoneOf, 0.04), 0.18, { high: 0.5 })],
          [[hills(d, HALF, 0.02, 0.06, 1.8)], mood.tone(sand, 0.24)]),
      ]),
      sheet(-0.21, [
        ...pile(0, [[...lotus(s * 0.8, 0.46), ...lotus(s * 0.58, 0.4)], mood.tone(shift(stoneOf, 0.03), 0.1, { high: 0.4 })], [[0.8, 0.58].flatMap((x, n) => [0.3, 0.26].map((y) => box(s * x, y - n * 0.05, 0.096, 0.014)).concat([box(s * x, 0.075, 0.105, 0.02)])), mood.tone(blue, 0.08)], [trees.map((t) => t.trunk), mood.tone('#8a6244', 0.1)]),
        ...trees.map((t, n): Card => ({ shapes: t.leaves.map(outline), tone: mood.tone(n ? '#5a8a4a' : '#47763f', 0.1, { high: 0.7 }), lift: 0.036 + n * 0.012, part: `palm${n}`, move: { how: 'rock', far: 0.02, takes: 5 + n, about: [...t.trunk[6]], after: n * 2 } })),
      ], 80, -1),
      sheet(0.12, pile(0, [[land(HALF, (x) => 0.012 + 0.075 * max(0, abs(x) - 0.35) ** 1.2 * (1 + 0.3 * sin(x * 9)))], mood.tone(shift(sand, -0.03), 0.06)])),
      sheet(0.48, pile(0, [[...[-0.8, 0.78].flatMap((x) => [-0.5, -0.2, 0.1, 0.4].map((a, n) => strip(bend([[x + a * 0.05, 0.02], [x + a * 0.12, 0.09 + (n % 2) * 0.03], [x + a * 0.3, 0.12 + (n % 3) * 0.03]], 4), (t) => 0.013 * (1 - t)))), ...[0.6, 0.68].map((x) => star(s * x, 0.075, 0.03, 5, 0.6))], mood.tone('#6d8a4a')], [[hills(d, HALF, 0.035, 0.095, 1.5)], mood.tone(shift(sand, -0.07))])),
    ],
    ...light(mood, [0, 0.25, -0.1], 1.2),
    ground: { colour: mood.tone(sand).top, far: mood.tone(sand, 0.35).top, drawn: 'sand' },
    rows: {
      back: { z: -0.32, on: () => 0, far: 0.22, tall: 0.2 },
      middle: { z: -0.04, on: () => 0, far: 0.08, tall: 0.3 },
      front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
      air: { z: -0.4, on: () => 0.82, far: 0.15, tall: 0.22 },
    },
  };
};

const map: Place = {
  when: 'an old map: travels, discoveries, history of lands and peoples',
  inside: true,
  make: ({ d, mood }) => {
    const s = sideOf(d);
    const [parchment, brown, water] = [pick(d, ['#ecd8ab', '#e8d0a0', '#eadbb8']), '#7a4f30', pick(d, ['#7fbdb4', '#86b9c9', '#93c0a4'])];
    const high = 1.12;
    const torn = line(70, (t, n): [number, number] => [HALF * (2 * t - 1), high + 0.025 * sin(t * 19) * sin(t * 7) - (n % 2) * between(d, 0, 0.014)]);
    const coast = (x: number, y: number, r: number, steps = 34): Ring => { const [a, b, c] = [between(d, 0, 7), between(d, 0, 7), between(d, 0, 7)]; return line(steps, (t): [number, number] => { const v = t * PI * 2; const k = r * (1 + 0.2 * sin(2 * v + a) + 0.13 * sin(3 * v + b) + 0.08 * sin(7 * v + c)); return [x + k * 1.25 * cos(v), y + k * 0.8 * sin(v)]; }).slice(0, -1); };
    const seaAt = { x0: -0.82, x1: 0.82, y0: 0.24, y1: 1.03 };
    const inside = (ring: Ring): Ring => ring.map(([x, y]) => [max(seaAt.x0 + 0.01, min(seaAt.x1 - 0.01, x)), max(seaAt.y0 + 0.01, min(seaAt.y1 - 0.01, y))] as const);
    const wide = (ring: Ring, x: number, y: number, k: number): Ring => ring.map(([a, b]) => [x + (a - x) * k, y + (b - y) * k] as const);
    const [one, two, three] = [coast(-s * 0.42, 0.72, 0.21), coast(s * 0.52, 0.5, 0.17), coast(s * 0.14, 0.94, 0.06)];
    const lands = [one, two, three].map(inside);
    const shores = [wide(one, -s * 0.42, 0.72, 1.12), wide(two, s * 0.52, 0.5, 1.13), wide(three, s * 0.14, 0.94, 1.25)].map(inside);
    const rose: Spot = [s * 0.55, 0.86];
    const route = bend([[-s * 0.48, 0.66], [-s * 0.24, 0.5], [s * 0.06, 0.64], [s * 0.28, 0.44], [s * 0.5, 0.5]], 9);
    const dashes = route.slice(0, -2).flatMap((a, n) => (n % 2 ? [] : [bar(a, route[n + 1], 0.013)]));
    const end = route.at(-1)!;
    const peaks = (list: [number, number][], y: number) => list.map(([x, h]) => ({ x, h, y }));
    const chain = (z: number, list: ReturnType<typeof peaks>, far: number, foot: Outline): ReturnType<typeof sheet> => sheet(z, pile(0,
      [list.map(({ x, h, y }): Ring => [[x - h * 0.62, y], [x - h * 0.3, y + h * 0.56], [x - h * 0.22, y + h * 0.58], [x, y + h], [x + h * 0.24, y + h * 0.62], [x + h * 0.3, y + h * 0.52], [x + h * 0.62, y]]), mood.tone('#fff3d6', far, { high: 0.5 })],
      [list.flatMap(({ x, h, y }): Ring[] => [[[x, y + h], [x + h * 0.24, y + h * 0.62], [x + h * 0.3, y + h * 0.52], [x + h * 0.62, y], [x + h * 0.12, y], [x + h * 0.16, y + h * 0.3], [x + h * 0.02, y + h * 0.55]], ...[0.2, 0.36].map((k) => bar([x - h * k, y + h * (0.86 - k * 1.5)], [x - h * (k + 0.12), y + h * 0.08], h * 0.03, 0.001))]), mood.tone('#b5683c', far, { high: 0.5 })],
      [[foot], mood.tone(parchment, far)]));
    // A sea monster: three loops, a head and a tail.
    const beast = -s * 0.7;
    const loop = (x: number, r: number, w: number): Ring => [...line(16, (t): [number, number] => [x + r * cos(PI * t), r * 1.25 * sin(PI * t)]), ...line(16, (t): [number, number] => [x - (r - w) * cos(PI * t), (r * 1.25 - w) * sin(PI * t)])];
    const neck = strip(bend([[beast + s * 0.24, 0], [beast + s * 0.235, 0.12], [beast + s * 0.27, 0.215], [beast + s * 0.35, 0.2]], 6), (t) => 0.05 - 0.012 * t + (t > 0.8 ? 0.024 : 0));
    const spots = [[s * 0.78, 0.06], [s * 0.7, 0.05], [s * 0.86, 0.05]];
    return {
      layers: [
        sheet(-0.6, pile(0,
          [[[[-HALF, 0], ...torn, [HALF, 0]]], { ...mood.tone(parchment, 0.05), low: mood.tone('#cfa871', 0.05).top, high: 0.5, glow: 0.12 }],
          [[{ ring: box(0, seaAt.y0 - 0.03, 1.72, 0.85), holes: [box(0, seaAt.y0 - 0.015, 1.69, 0.82)] }, ...line(18, (t, n) => [t, n]).filter((_, n) => n % 2).flatMap(([t]) => [box(-0.82 + 1.64 * t, seaAt.y0 - 0.012, 0.046, 0.012), box(-0.82 + 1.64 * t, seaAt.y1 + 0.001, 0.046, 0.012)])], mood.tone(brown, 0.1), { thick: 0.003 }],
          [[[[seaAt.x0, seaAt.y0], [seaAt.x1, seaAt.y0], [seaAt.x1, seaAt.y1], [seaAt.x0, seaAt.y1]]], mood.tone(water, 0.05), { lift: 0.008 }],
          [line(16, (t) => [t * PI * 2, 0]).slice(1).map(([a]) => { const t = min(((cos(a) > 0 ? seaAt.x1 : seaAt.x0) - rose[0]) / (cos(a) || 1e-6), ((sin(a) > 0 ? seaAt.y1 : seaAt.y0) - rose[1]) / (sin(a) || 1e-6)); return bar(rose, [rose[0] + cos(a) * t, rose[1] + sin(a) * t], 0.0035); }), mood.tone(blend(water, brown, 0.45), 0.05), { thick: 0.002, lift: 0.0165 }],
          [shores, mood.tone(blend(water, '#ffffff', 0.45), 0.05), { lift: 0.022 }], [lands, mood.tone('#e6b45e', 0.03, { high: 1 }), { lift: 0.034 }],
          [[...dashes, bar([end[0] - 0.03, end[1] - 0.03], [end[0] + 0.03, end[1] + 0.03], 0.015), bar([end[0] - 0.03, end[1] + 0.03], [end[0] + 0.03, end[1] - 0.03], 0.015)], mood.tone('#b0342a'), { lift: 0.046, thick: 0.004 }],
          [[circle(...rose, 0.105, 34)], mood.tone('#f3e4c0'), { lift: 0.04, part: 'rose' }],
          [[{ ring: circle(...rose, 0.094, 34), holes: [circle(...rose, 0.086, 34)] }, star(...rose, 0.078, 4, 0.28)], mood.tone(brown), { lift: 0.052, part: 'rose', move: { how: 'rock', far: 0.16, takes: 11, about: [...rose] } }],
          [[put(star(0, 0, 0.125, 4, 0.2), ...rose, 1, PI / 4)], mood.tone('#b0342a'), { lift: 0.063, part: 'rose', move: { how: 'rock', far: 0.16, takes: 11, about: [...rose] } }])),
        chain(-0.4, peaks([[-0.74, 0.3], [-0.52, 0.4], [-0.3, 0.26], [0.34, 0.24], [0.56, 0.34], [0.8, 0.27]].map(([x, h]) => [s * x, h * between(d, 0.9, 1.1)]), 0), 0.12, hills(d, HALF, 0.02, 0.06, 1.8)),
        chain(-0.22, peaks([[-0.84, 0.2], [0.68, 0.22], [0.84, 0.28]].map(([x, h]) => [s * x, h]), 0), 0.05, land(HALF, () => 0.014)),
        sheet(0.06, [
          ...pile(0, [[loop(beast, 0.085, 0.038), loop(beast - s * 0.16, 0.055, 0.03), neck, circle(beast + s * 0.35, 0.202, 0.03, 16, 0.8), bar([beast + s * 0.36, 0.215], [beast + s * 0.41, 0.2], 0.03, 0.008), strip(bend([[beast + s * 0.255, 0.2], [beast + s * 0.24, 0.24], [beast + s * 0.2, 0.25]], 4), (t) => 0.022 - 0.02 * t)], mood.tone('#3f7a70'), { move: { how: 'bob', far: 0.008, takes: 4 }, part: 'beast' }],
            [[circle(beast + s * 0.345, 0.212, 0.007, 10)], mood.tone('#f3e4c0'), { move: { how: 'bob', far: 0.008, takes: 4 }, part: 'beast' }]),
          { shapes: [{ ring: [[min(beast - s * 0.24, beast + s * 0.42), 0], ...line(30, (t): [number, number] => { const [a, b] = [min(beast - s * 0.24, beast + s * 0.42), max(beast - s * 0.24, beast + s * 0.42)]; return [max(-HALF, min(HALF, a + (b - a) * t)), 0.012 + 0.034 * abs(sin(t * PI * 6))]; }), [max(beast - s * 0.24, beast + s * 0.42), 0]].map(([x, y]) => [max(-HALF, min(HALF, x)), y] as const) }], tone: mood.tone(water), lift: 0.03, move: { how: 'drift', far: 0.01, takes: 5 } },
          ...pile(0.004, [spots.flatMap(([x, r]) => [bar([x, 0], [x, 0.08], 0.012), dome(x, 0.05, r * 1.7, r * 2.1, 0.7)]), mood.tone('#6f9a52')]),
        ]),
        sheet(0.48, pile(0,
          [[-s * 0.8, s * 0.62].flatMap((x, n) => [bar([x, 0], [x, 0.22 - n * 0.03], 0.008), [[x, 0.22 - n * 0.03], [x + 0.09, 0.19 - n * 0.03], [x, 0.155 - n * 0.03]] as Ring]), mood.tone('#b0342a')],
          [[land(HALF, (x) => 0.03 + 0.03 * abs(sin(x * 21)) * (0.4 + 0.6 * abs(x)), 130)], mood.tone(water)])),
      ],
      ...light(mood, [0, 0.75, 0.2], 1.1, '#ffdca8'),
      ground: { colour: mood.tone(shift(parchment, 0.02)).top, far: mood.tone('#dcbc84', 0.1).top, drawn: 'sand' },
      rows: {
        back: { z: -0.3, on: () => 0.01, far: 0.1, tall: 0.2 },
        middle: { z: -0.06, on: () => 0, far: 0.04, tall: 0.3 },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.72, far: 0, tall: 0.22 },
      },
    };
  },
};

const table: Place = {
  when: 'on a kitchen table: cookery, crafts, making things',
  inside: true,
  make: ({ d, mood }) => {
    const s = sideOf(d);
    const [wall, wood, check, pot] = pick(d, [['#a9bfa6', '#8a5a38', '#b8423a', '#c98a3e'], ['#e3c48a', '#7a4e34', '#3f6f8f', '#b8523f'], ['#b9ccd0', '#94643e', '#c2703a', '#4f7a5a'], ['#e2b8a0', '#7d5236', '#4f7a5a', '#3f6f8f']]);
    const pane = s * 0.44;
    const [wx, wy, ww, wh] = [pane, 0.52, 0.52, 0.5];
    const jar = (x: number, y: number, w: number, h: number): Ring[] => [[[x - w * 0.4, y], [x + w * 0.4, y], [x + w * 0.5, y + h * 0.1], [x + w * 0.5, y + h * 0.7], [x + w * 0.32, y + h * 0.82], [x - w * 0.32, y + h * 0.82], [x - w * 0.5, y + h * 0.7], [x - w * 0.5, y + h * 0.1]], box(x, y + h * 0.86, w * 0.76, h * 0.12)];
    const cup = (x: number, y: number, r: number): Ring[] => [[[x - r, y], [x + r, y], [x + r * 1.1, y + r * 1.7], [x - r * 1.1, y + r * 1.7]], hoop(x + r * 1.3, y + r * 0.9, r * 0.55, r * 0.55, 0.55)];
    const shelf = -pane;
    const pans = [[-0.17, 0.085], [0.02, 0.066], [0.17, 0.05]];
    // The cloth lies over the table and hangs down in front of it, in soft folds.
    const [far, top, hem] = [0.43, 0.31, 0.06];
    const lay = (u: number, v: number): Spot => (v > 0 ? [u * (0.86 - 0.09 * v), top + (far - top) * v] : [u * (0.86 - 0.004 * v), top + v * (top - hem) - (v < -0.98 ? 0.012 * cos(u * 28) : 0)]);
    const patch = (a: number, b: number, c: number, e: number): Ring => [lay(a, c), lay((a + b) / 2, c), lay(b, c), lay(b, e), lay((a + b) / 2, e), lay(a, e)];
    const n = 15;
    const columns = Array.from({ length: n }, (_, k) => [-1 + (2 * k) / n, -1 + (2 * (k + 1)) / n]).filter((_, k) => k % 2 === 1);
    const bands = [[-0.85, -0.6], [-0.38, -0.12], [0.18, 0.5]];
    const shade = lamp(mood, '#ffe0a0', 1.2, '#f1e3c4');
    const beam = -s * 0.05;
    return {
      layers: [
        sheet(-0.6, pile(0,
          [[land(HALF, () => 1.2)], { ...mood.tone(wall, 0.06), low: mood.tone(shift(wall, -0.06), 0.06).top, high: 1 }],
          [Array.from({ length: 13 }, (_, k) => box(-0.87 + k * 0.145, 0.42, 0.035, 0.78)), mood.tone(shift(wall, 0.045), 0.06), { thick: 0.002, lift: 0.004 }],
          [[box(wx, wy, ww, wh)], { top: mood.top, low: mood.low, high: 1.0, glow: mood.time === 'night' ? 0.35 : 0.75 }, { lift: 0.012, shine: { at: [wx, wy + wh / 2], wide: 1.2, much: 0.25, colour: mood.low } }],
          [[[[wx - ww / 2, wy], [wx + ww / 2, wy], ...line(16, (t): [number, number] => [wx + ww / 2 - ww * t, wy + 0.13 + 0.05 * sin(t * 5 + 1)])]], mood.tone('#6f8f6a', 0.45), { lift: 0.02 }],
          [[circle(wx - s * 0.1, wy + 0.35, 0.052, 24)], { top: mood.sun, glow: 1.1 }, { lift: 0.018 }],
          [[{ ring: box(wx, wy - 0.03, ww + 0.07, wh + 0.07), holes: [-1, 1].flatMap((a) => [0, 1].map((b) => box(wx + a * ww * 0.25, wy + 0.01 + b * wh * 0.5, ww * 0.46, wh * 0.46))) }, box(wx, wy - 0.05, ww + 0.13, 0.03)], mood.tone('#f6ecd6', 0.02), { lift: 0.032 }],
          [[-1, 1].map((k): Ring => [[wx + k * (ww / 2 + 0.06), wy + wh + 0.05], [wx + k * 0.05, wy + wh + 0.05], ...line(8, (t): [number, number] => [wx + k * (0.05 + (ww / 2 - 0.06) * t ** 0.5), wy + wh + 0.05 - 0.3 * t]), [wx + k * (ww / 2 - 0.02), wy + 0.08], [wx + k * (ww / 2 + 0.07), wy + 0.08]]), mood.tone(check, 0.04, { high: 1 }), { lift: 0.046 }],
          [[box(shelf, 0.8, 0.62, 0.026), box(shelf - 0.24, 0.75, 0.02, 0.05), box(shelf + 0.24, 0.75, 0.02, 0.05), box(shelf, 0.6, 0.5, 0.016)], mood.tone(wood, 0.03), { lift: 0.05 }],
          [[...jar(shelf - 0.23, 0.826, 0.085, 0.14), ...jar(shelf + 0.03, 0.826, 0.1, 0.17), ...cup(shelf + 0.22, 0.826, 0.034)], mood.tone(pot, 0.02), { lift: 0.034 }],
          [[...jar(shelf - 0.105, 0.826, 0.09, 0.11), ...cup(shelf + 0.135, 0.826, 0.03)], mood.tone('#f3e6cc', 0.02), { lift: 0.04 }],
          [pans.flatMap(([x, r]) => [circle(shelf + x, 0.6 - 0.09 - r, r, 24), bar([shelf + x, 0.605], [shelf + x, 0.5], 0.014)]), mood.tone('#4a4a52', 0.03), { lift: 0.064, move: { how: 'rock', far: 0.006, takes: 5, about: [shelf, 0.6] } }],
          [pans.map(([x, r]) => circle(shelf + x, 0.6 - 0.09 - r, r * 0.76, 24)), mood.tone('#c98a4e', 0.02), { lift: 0.075, move: { how: 'rock', far: 0.006, takes: 5, about: [shelf, 0.6] } }],
          [[land(HALF, () => 0.4)], mood.tone(shift(wood, 0.12), 0.08), { lift: 0.022 }], [[box(0, 0.4, HALF * 2, 0.025), ...Array.from({ length: 10 }, (_, k) => box(-0.81 + k * 0.18, 0.06, 0.01, 0.33))], mood.tone(wood, 0.08), { lift: 0.032 }])),
        sheet(-0.42, pile(0, [[bar([beam, 1.12], [beam, 0.93], 0.006), ...[[beam, 0.93]].map(([x, y]): Ring => [[x - 0.03, y], [x + 0.03, y], [x + 0.13, y - 0.1], [x - 0.13, y - 0.1]])], mood.tone(check, 0.02), { move: { how: 'rock', far: 0.02, takes: 5, about: [beam, 1.12] } }], [[dome(beam, 0.83, 0.1, 0.001).map(([x, y], k, all): Spot => [x, y - 0.05 * sin((PI * k) / (all.length - 1))])], shade, { move: { how: 'rock', far: 0.02, takes: 5, about: [beam, 1.12] }, ...shine(mood, [beam, 0.8], 1.3, 0.5) }])),
        sheet(0.42, pile(0,
          [[-0.76, 0.76].flatMap((x): Ring[] => [[[x - 0.035, 0], [x + 0.035, 0], [x + 0.045, 0.28], [x - 0.045, 0.28]]]), mood.tone(wood)],
          [[[lay(-1, 1), lay(1, 1), lay(1, 0), ...line(60, (t) => [...lay(1 - 2 * t, -1)]), lay(-1, 0)]], mood.tone('#f7ecd4', 0, { high: 0.3 })],
          [[...columns.map(([a, b]): Ring => [lay(a, 1), lay(b, 1), lay(b, 0), lay(b, -0.97), lay(a, -0.97), lay(a, 0)]), ...bands.map(([a, b]): Ring => [lay(-1, a), lay(1, a), lay(1, b), lay(-1, b)])], { ...mood.tone(blend(check, '#f7ecd4', 0.5)), high: 0.3 }, { thick: 0.0025, lift: 0.0165 }],
          [columns.flatMap(([a, b]) => bands.map(([c, e]) => patch(a, b, c, e))), mood.tone(check, 0, { high: 0.3 }), { thick: 0.0025, lift: 0.0195 }])),
      ],
      ...light(mood, [0, 0.85, 0.3], 1.5),
      ground: { colour: mood.tone('#b98a5a').top, far: mood.tone('#9a6e48', 0.1).top, drawn: 'boards' },
      rows: {
        // Behind the table, for whoever is at work there.
        middle: { z: 0.2, on: () => 0.16, far: 0.03, tall: 0.5 },
        front: { z: 0.47, on: () => 0.335, far: 0, tall: 0.5 },
        air: { z: -0.2, on: () => 0.72, far: 0, tall: 0.24 },
      },
    };
  },
};

/** From light to dark, and last one of another kind that calls out. */
const IDEAS = [['#f8ead0', '#f0bf62', '#e0803f', '#ab3f42', '#54283e', '#3f8f94'], ['#f3f1dc', '#a9d6c6', '#52a59f', '#2a6c80', '#1f3f5e', '#ee8a4a'], ['#fae6d8', '#f2b395', '#d86a84', '#80468c', '#3b3170', '#f0b84a'], ['#faf0d2', '#f5c958', '#7fb27a', '#2f7e7c', '#264a62', '#d9574a']];
const idea: Place = {
  when: 'no place at all: ideas, science, how-to, the mind; calm shapes round what the book is about',
  inside: true,
  make: ({ d, mood: outside }) => {
    // Ideas have no hour: the evening only makes them a little warmer or cooler.
    const mood = tinted({ ...outside, much: outside.much * 0.4 });
    const c = pick(d, IDEAS);
    const kind = Math.floor(d() * 3);
    const s = sideOf(d);
    const high = 1.24;
    // How far a ray can go before it leaves the sheet.
    const reach = (a: number, y: number) => { let r = 0.05; while (r < 1.5 && abs(r * cos(a)) < HALF - 0.02 && y + r * sin(a) < rim(r * cos(a), high) - 0.02 && y + r * sin(a) > 0) r += 0.01; return r; };
    const ray = (a: number, b: number, y: number): Ring => [[0, y], ...line(5, (t): [number, number] => { const v = a + (b - a) * t; const r = reach(v, y); return [r * cos(v), y + r * sin(v)]; })];
    const half = (r: number, squash = 1): Ring => line(44, (t) => [r * cos(PI * t), r * squash * sin(PI * t)]);
    const back = (colour: string, glow = 0.2): Card => backdrop({ top: mood.tone(colour).top, low: mood.tone(shift(colour, 0.05)).top, glow }, high);
    const floats = (lift: number, colour: string, z: number, y: number) => sheet(z, [[-0.68, y + 0.12, 0.05], [0.7, y, 0.062], [-0.8, y - 0.14, 0.03], [0.56, y + 0.22, 0.028]].map(([x, h, r], n): Card => ({ shapes: [{ ring: n === 1 ? hoop(s * x, h, r, r, 0.6) : n === 2 ? star(s * x, h, r * 1.3, 4, 0.35) : circle(s * x, h, r, 26) }], tone: mood.tone(n % 2 ? colour : c[5], 0), lift: lift + n * 0.006, part: `float${n}`, move: { how: 'bob', far: 0.018, takes: 6 + n * 1.3, after: n * 2 } })), 80, -1);
    const step = (z: number, r: number, colour: string, squash = 1) => sheet(z, [{ shapes: [{ ring: half(r, squash) }], tone: { top: mood.tone(colour).top, low: mood.tone(shift(colour, -0.05)).top, high: r * 0.8 } }], 80);
    const rays = 11;
    const layers = [
      [
        sheet(-0.6, [back(c[1]), ...pile(0.014, [Array.from({ length: rays }, (_, n) => ray((PI * (n + 0.08)) / rays, (PI * (n + 0.58)) / rays, 0.3)), mood.tone(c[0]), { thick: 0.004 }])], 80),
        step(-0.5, 0.8, c[2], 1.02), step(-0.4, 0.62, c[1], 1.04), step(-0.3, 0.46, c[0], 1.06),
      ],
      [
        sheet(-0.6, [back(c[4])], 80), step(-0.55, 0.88, c[3], 1.17), step(-0.47, 0.75, c[2], 1.12), step(-0.39, 0.61, c[1], 1.08), step(-0.31, 0.47, c[0], 1.05),
      ],
      [
        sheet(-0.6, [back(c[0]), ...pile(0.014, [[hoop(0, 0.66, 0.51, 0.51, 0.975), hoop(0, 0.66, 0.425, 0.425, 0.97), circle(-s * 0.36, 1.02, 0.03, 20), circle(s * 0.425, 0.66, 0.022, 18)], mood.tone(c[2]), { thick: 0.004 }], [[circle(0, 0.66, 0.34, 50)], { top: mood.tone(c[5]).top, low: mood.tone(c[1]).top, high: 1, glow: 0.3 }])], 80),
        ...[c[1], c[2], c[3]].map((colour, n) => sheet(-0.48 + n * 0.11, [{ shapes: [land(HALF, (x) => 0.34 - n * 0.1 + (0.1 - n * 0.015) * sin(s * x * (2.6 + n * 0.5) + n * 2.1))], tone: mood.tone(colour, 0, { high: 0.4 }), move: { how: 'drift', far: 0.01, takes: 12 + n * 3, after: n * 4 } }])),
      ],
    ][kind];
    const [ground, edge] = [[c[2], c[3]], [c[2], c[4]], [c[3], c[4]]][kind];
    return {
      layers: [...layers, floats(0, kind === 1 ? c[0] : c[3], -0.24, 0.72), sheet(0.48, [{ shapes: [land(HALF, (x) => 0.03 + 0.07 * (x / HALF) ** 2)], tone: mood.tone(edge) }])],
      ground: { colour: mood.tone(blend(ground, c[1], 0.35)).top, far: mood.tone(ground).top },
      rows: { middle: { z: -0.12, on: () => 0, far: 0.03, tall: 0.44 }, front: { z: 0.16, on: () => 0, far: 0, tall: 0.55 }, air: { z: -0.2, on: () => 0.68, far: 0, tall: 0.26 } },
      light: { dark: min(0.45, mood.dark), key: blend(mood.light.key, '#ffeed8', 0.7), much: 3, sky: blend(mood.light.sky, '#f4ecf4', 0.6), floor: blend(mood.light.floor, '#a89a90', 0.6), soft: 1.65 },
    };
  },
};

/** A street of houses seen from above the eaves: walls in two colours, roofs, chimneys and windows. */
function houses(d: Dice, low: number, high: number, wide: number, keep: (x: number) => boolean = () => true) {
  const out = { walls: [[], []] as Ring[][], roofs: [] as Ring[], tops: [] as Ring[], lit: [] as Ring[], dark: [] as Ring[], smoke: [] as Spot[] };
  for (let x = -HALF, n = 0; x < HALF - 0.02; n++) {
    const w = min(between(d, 0.75, 1.25) * wide, HALF - x);
    const [m, h, k] = [x + w / 2, between(d, low, high), Math.floor(d() * 4)];
    x += w;
    if (!keep(m)) continue;
    const r = w * between(d, 0.45, 0.62);
    out.walls[n % 2].push(k === 1 ? [[m - w / 2, 0], [m + w / 2, 0], [m + w / 2, h], [m + w * 0.34, h], [m + w * 0.34, h + r * 0.34], [m + w * 0.18, h + r * 0.34], [m + w * 0.18, h + r * 0.68], [m + w * 0.07, h + r * 0.68], [m + w * 0.07, h + r], [m - w * 0.07, h + r], [m - w * 0.07, h + r * 0.68], [m - w * 0.18, h + r * 0.68], [m - w * 0.18, h + r * 0.34], [m - w * 0.34, h + r * 0.34], [m - w * 0.34, h], [m - w / 2, h]] : box(m, 0, w, h + 0.01));
    if (k === 0) out.roofs.push([[m - w * 0.55, h - 0.01], [m + w * 0.55, h - 0.01], [m, h + r]]);
    if (k === 2) out.roofs.push([[m - w * 0.54, h - 0.01], [m + w * 0.54, h - 0.01], [m + w * 0.4, h + r * 0.75], [m - w * 0.4, h + r * 0.75]]);
    if (k === 3) out.roofs.push([[m - w * 0.54, h - 0.01], [m + w * 0.54, h - 0.01], [m + w * 0.5, h + r * 0.3], [m + w * 0.2, h + r * 0.9], [m - w * 0.2, h + r * 0.9], [m - w * 0.5, h + r * 0.3]]);
    if (d() < 0.75) { const [c, t] = [m + w * (d() < 0.5 ? 0.27 : -0.27), h + r * 0.95]; out.tops.push([[c - 0.016, h], [c + 0.016, h], [c + 0.016, t], [c - 0.016, t]], box(c, t, 0.044, 0.012), box(c - 0.008, t, 0.01, 0.026), box(c + 0.008, t, 0.01, 0.026)); out.smoke.push([c, t + 0.02]); }
    const cols = max(1, Math.round(w / 0.085));
    for (let row = 0; row * 0.085 < h - 0.06; row++) for (let c = 0; c < cols; c++) (d() < 0.42 ? out.lit : out.dark).push(box(m + ((c + 0.5) / cols - 0.5) * w * 0.86, h - 0.07 - row * 0.085, 0.028, 0.045));
    if (k) out.lit.push(k === 1 ? circle(m, h + r * 0.4, 0.017, 14) : arch(m, h + r * 0.2, 0.03, 0.045, 6));
  }
  return out;
}

const rooftops: Place = {
  when: 'on the roofs, over a town at night',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [one, two, tiles] = pick(d, [['#b98a6a', '#c9a784', '#7a4238'], ['#8f9aa6', '#a8a08e', '#3f5668'], ['#c2a07a', '#a87a6a', '#5a4a62']]);
    const street = (z: number, low: number, high: number, wide: number, far: number, n: number, keep?: (x: number) => boolean) => {
      const all = houses(d, low, high, wide, keep);
      const first = all.smoke[Math.floor(all.smoke.length / 2)];
      return sheet(z, pile(0,
        ...(first && n ? [[[smoke(d, first[0], first[1], 0.22, 0.12, s * 0.5)], mood.tone('#cfc8c4', far + 0.1), { thick: 0.004, move: { how: 'drift' as const, far: 0.008, takes: 7 + n } }] as [Shapes, Tone, Partial<Card>]] : []),
        [all.tops, mood.tone(shift(tiles, -0.06), far)], [all.walls[0], mood.tone(one, far, { high: high })], [all.walls[1], mood.tone(two, far, { high: high })], [all.roofs, mood.tone(tiles, far, { high: high + 0.2 })],
        [all.dark, mood.tone('#4a5060', far)], [all.lit, lamp(mood, '#ffcf78', 1.25, '#5a606c'), shine(mood, [s * 0.3, low], 1.1, 0.22)]));
    };
    const [tower, spire0] = [s * 0.5, -s * 0.4];
    // Roofs from a to b, up to their ridge, with rows of round tiles: every row lies over the one below it.
    const roofs = (all: readonly (readonly [number, number, number])[], rows: number, far: number, lift: number): [Shapes, Tone, Partial<Card>][] => {
      const slates = (row: number) => all.flatMap(([a, b, high]) => {
        const count = Math.round((b - a) / 0.105);
        const [w, off, step] = [(b - a) / count, (row % 2) / 2, (high - 0.03) / rows];
        return Array.from({ length: count + (row % 2) }, (_, k): Ring => {
          const [from, to] = [max(a, a + (k - off) * w), min(b, a + (k + 1 - off) * w)];
          return arch(0, 0, to - from - 0.006, step * 1.35, 8).map(([p, q]) => [(from + to) / 2 + p, max(0.002, high - 0.02 - row * step - q)] as const);
        });
      });
      return [
        [all.map(([a, b, high]) => box((a + b) / 2, 0, b - a, high)), mood.tone(shift(tiles, -0.06), far), { lift }],
        ...Array.from({ length: rows }, (_, n): [Shapes, Tone, Partial<Card>] => [slates(rows - 1 - n), mood.tone(shift(tiles, 0.03 + 0.045 * ((rows - 1 - n) % 2)), far, { high: 0.16 }), { lift: lift + 0.004 * (n + 1), thick: 0.004 }]),
        [all.flatMap(([a, b, high]) => line(Math.round((b - a) / 0.15) - 1, (t) => [a + 0.07 + (b - a - 0.14) * t, 0]).map(([x]) => dome(x, high - 0.012, 0.15, 0.03, 0.5))), mood.tone(shift(tiles, 0.09), far), { lift: lift + 0.004 * (rows + 2) }],
      ];
    };
    const vane: Spot = [s * 0.78, 0.4];
    // Two lower roofs on the way there, each with a window under its own little roof.
    const lofts = [-s * 0.72, s * 0.7];
    return {
      layers: [
        heaven(making, { clouds: 0, more: [...cloudsAt(making, [[s * 0.02, 1.08, 0.36], [-s * 0.68, 1.0, 0.3], [s * 0.7, 0.92, 0.26], [-s * 0.1, 0.86, 0.3]].slice(0, mood.weather === 'clear' ? 2 : 4) as [number, number, number][], 0.075), ...pile(0.035, [[
          [...line(14, (t): [number, number] => [tower + 0.13 * cos(PI * t), 0.52 + 0.15 * sin(PI * t)]), [tower - 0.13, 0.2], [tower + 0.13, 0.2]], box(tower, 0.66, 0.03, 0.06), bar([tower, 0.7], [tower, 0.8], 0.008), box(tower, 0.505, 0.29, 0.018),
          box(spire0, 0.2, 0.1, 0.34), [[spire0 - 0.06, 0.54], [spire0 + 0.06, 0.54], [spire0, 0.88]], bar([spire0, 0.86], [spire0, 0.93], 0.006),
        ], mood.tone('#66708a', 0.62, { high: 0.8 })], [[land(HALF * 0.98, (x) => 0.3 + 0.05 * Math.round(sin(x * 17 + s) * 1.4) + 0.03 * Math.round(sin(x * 41)), 120)], mood.tone('#5a6480', 0.55, { high: 0.5 })])] }),
        street(-0.47, 0.24, 0.38, 0.2, 0.5, 1),
        street(-0.3, 0.12, 0.2, 0.26, 0.2, 0),
        street(-0.04, 0.16, 0.24, 0.27, 0.04, 2, (x) => abs(x) > 0.5),
        sheet(0.17, pile(0,
          ...roofs([[lofts[0] - 0.21, lofts[0] + 0.21, 0.13], [lofts[1] - 0.23, lofts[1] + 0.23, 0.11]], 2, 0.02, 0),
          [lofts.map((x) => box(x, 0.05, 0.09, 0.085)), mood.tone(two, 0.02), { lift: 0.026 }], [lofts.map((x): Ring => [[x - 0.068, 0.128], [x + 0.068, 0.128], [x, 0.185]]), mood.tone(shift(tiles, -0.06), 0.02), { lift: 0.034 }],
          [lofts.map((x) => box(x, 0.064, 0.048, 0.055)), lamp(mood, '#ffcf78', 1.3, '#5a606c'), { lift: 0.038, ...shine(mood, [lofts[1], 0.09], 0.5, 0.35) }])),
        sheet(0.47, [
          ...pile(0,
            [[box(-s * 0.76, 0.05, 0.13, 0.29), box(-s * 0.76, 0.335, 0.16, 0.022), box(-s * 0.795, 0.35, 0.034, 0.055), box(-s * 0.725, 0.35, 0.034, 0.055)], mood.tone(shift(one, -0.05))],
            ...roofs([[-HALF, HALF, 0.2]], 4, 0, 0.009)),
          { shapes: [bar([vane[0], 0.14], [vane[0], vane[1] + 0.05], 0.009), bar([vane[0] - 0.09, vane[1]], [vane[0] + 0.07, vane[1]], 0.008), [[vane[0] + 0.12, vane[1]], [vane[0] + 0.065, vane[1] + 0.026], [vane[0] + 0.065, vane[1] - 0.026]] as Ring, [[vane[0] - 0.045, vane[1] + 0.045], [vane[0] - 0.09, vane[1] + 0.11], [vane[0] - 0.05, vane[1] + 0.085], [vane[0], vane[1] + 0.08], [vane[0] + 0.02, vane[1] + 0.125], [vane[0] + 0.055, vane[1] + 0.105], [vane[0] + 0.03, vane[1] + 0.09], [vane[0] + 0.025, vane[1] + 0.045]] as Ring].map(outline), tone: mood.tone('#2f2a34'), lift: 0.006, move: { how: 'rock', far: 0.03, takes: 3.4, about: [vane[0], 0.14] } },
        ]),
      ],
      ground: { colour: mood.tone(blend(tiles, '#4a4a5e', 0.6)).top, far: mood.tone('#6d6a7a', 0.4).top, drawn: 'stones' },
      rows: {
        back: { z: -0.4, on: () => 0.2, far: 0.3, tall: 0.2 },
        middle: { z: -0.14, on: () => 0.04, far: 0.1, tall: 0.3 },
        front: { z: 0.5, on: () => 0.185, far: 0, tall: 0.34, taken: [[-s * 0.76 - 0.12, -s * 0.76 + 0.1], [s * 0.78 - 0.1, s * 0.78 + 0.12]] },
        air: { z: -0.4, on: () => 0.82, far: 0.15, tall: 0.22 },
      },
    };
  },
};

/** A cogwheel with windows between its spokes. */
function cog(x: number, y: number, r: number, teeth: number, spokes: number): Outline {
  const deep = min(0.045, r * 0.17);
  const at = (a: number, k: number): Spot => [x + k * cos(a), y + k * sin(a)];
  const ring = Array.from({ length: teeth }, (_, n) => { const a = (n / teeth) * PI * 2; const w = (PI * 2) / teeth; return [at(a, r - deep), at(a + w * 0.18, r - deep), at(a + w * 0.3, r), at(a + w * 0.7, r), at(a + w * 0.82, r - deep)]; }).flat();
  const [low, high] = [r * 0.3, (r - deep) * 0.8];
  const window = (n: number): Ring => { const [a, b] = [((n + 0.14) / spokes) * PI * 2, ((n + 0.86) / spokes) * PI * 2]; return [...line(8, (t) => [...at(a + (b - a) * t, high)]), ...line(4, (t) => [...at(b - 0.1 - (b - a - 0.2) * t, low)])] as Ring; };
  return { ring, holes: [...Array.from({ length: spokes }, (_, n) => window(n)), circle(x, y, r * 0.1, 14)] };
}

const clock: Place = {
  when: 'time, memory, a clockwork, machines, the works inside a clock',
  inside: true,
  make: ({ d, mood }) => {
    const [night, brass, copper, steel] = pick(d, [['#24394c', '#d9a848', '#b8693e', '#8fa6a4'], ['#3f2436', '#dcae58', '#a8553f', '#b8a08a'], ['#1f4343', '#d8a24a', '#c07048', '#9fb0a0']]);
    const s = sideOf(d);
    const [x, y, r] = [-s * 0.44, 0.74, 0.32];
    const wheel = (cx: number, cy: number, cr: number, teeth: number, spokes: number, colour: string, lift: number, seconds: number, part: string, far = 0.05): Card => ({ shapes: [cog(cx, cy, cr, teeth, spokes)], tone: mood.tone(colour, far, { high: 1 }), lift, part, move: { how: 'turn', far: 0, takes: seconds, about: [cx, cy] } });
    const hub = (cx: number, cy: number, cr: number, lift: number, colour = brass): Card => ({ shapes: [{ ring: circle(cx, cy, cr, 18) }], tone: mood.tone(shift(colour, 0.08)), lift });
    const marks = Array.from({ length: 12 }, (_, n) => { const a = (n / 12) * PI * 2; const k = n % 3 ? 0.8 : 0.76; return bar([x + r * k * cos(a), y + r * k * sin(a)], [x + r * 0.9 * cos(a), y + r * 0.9 * sin(a)], n % 3 ? 0.012 : 0.026); });
    const dots = Array.from({ length: 60 }, (_, n) => (n % 5 ? circle(x + r * 0.87 * cos((n / 30) * PI), y + r * 0.87 * sin((n / 30) * PI), 0.0035, 6) : [])).filter((g) => g.length);
    const start = d() * 60;
    const hand = (long: number, w: number, takes: number, lift: number): Card => ({ shapes: [{ ring: [[x - w * 0.4, y - long * 0.2], [x + w * 0.4, y - long * 0.2], [x + w * 0.3, y + long * 0.5], [x + w * 1.1, y + long * 0.66], [x, y + long], [x - w * 1.1, y + long * 0.66], [x - w * 0.3, y + long * 0.5]] }], tone: mood.tone('#26232e'), lift, part: 'dial', move: { how: 'turn', far: 0, takes: -takes, about: [x, y], after: start } });
    const swing: Card['move'] = { how: 'rock', far: 0.2, takes: 3.2, about: [s * 0.13, 1.02] };
    const glass = s * 0.76;
    const half = (cx: number, cr: number, teeth: number): Ring => [...line(teeth * 5, (t, n): [number, number] => { const k = cr - (n % 5 === 0 || n % 5 === 4 ? min(0.03, cr * 0.16) : 0); return [cx + k * cos(PI * t), k * sin(PI * t)]; })];
    return {
      layers: [
        sheet(-0.6, [
          backdrop({ top: mood.tone(shift(night, -0.03)).top, low: mood.tone(shift(night, 0.1)).top }, 1.28),
          ...pile(0.012, [[{ ring: land(HALF * 0.95, (q) => rim(q, 1.23)).ring, holes: [land(HALF * 0.92, (q) => rim(q, 1.2)).ring.map(([a, b]) => [a, max(0.02, b)] as const)] }], mood.tone(brass, 0.2), { thick: 0.004 }]),
          wheel(s * 0.32, 0.96, 0.17, 16, 5, shift(night, 0.16), 0.02, 40, 'far1', 0.1), wheel(s * 0.7, 0.8, 0.19, 18, 6, shift(night, 0.12), 0.031, -45, 'far2', 0.1), wheel(-s * 0.72, 0.36, 0.17, 15, 5, shift(night, 0.14), 0.026, 38, 'far3', 0.1),
        ], 80),
        sheet(-0.52, [
          ...pile(0, [[circle(x, y, r * 1.12, 56)], mood.tone(copper, 0.03, { high: 1.1 }), { part: 'dial' }], [[circle(x, y, r, 52)], lit(mood) ? { top: '#f7e6bc', glow: 0.55 } : mood.tone('#f7ecd2'), { part: 'dial', ...shine(mood, [x, y], r * 4, 0.3) }], [[...marks, ...dots, { ring: circle(x, y, r * 0.68, 44), holes: [circle(x, y, r * 0.66, 44)] }], mood.tone('#3a2f38'), { part: 'dial', thick: 0.004 }]),
          hand(r * 0.52, 0.04, 720, 0.034), hand(r * 0.78, 0.026, 60, 0.045), hub(x, y, 0.028, 0.056),
        ], 80),
        sheet(-0.43, [...pile(0, [[bar([swing.about![0], 1.04], [swing.about![0], 0.42], 0.013), circle(swing.about![0], 0.38, 0.075, 34)], mood.tone(brass, 0.03, { high: 0.9 }), { move: swing, part: 'swing' }], [[circle(swing.about![0], 0.38, 0.05, 30)], mood.tone(shift(brass, 0.1), 0.02), { move: swing, part: 'swing' }])], 80),
        sheet(-0.33, [
          wheel(s * 0.6, 0.44, 0.27, 24, 6, brass, 0, 32, 'big'), hub(s * 0.6, 0.44, 0.055, 0.012, copper),
          wheel(s * 0.285, 0.225, 0.135, 12, 4, copper, 0.004, -16, 'mid'), hub(s * 0.285, 0.225, 0.03, 0.016),
          wheel(-s * 0.36, 0.2, 0.17, 15, 5, steel, 0, 22, 'left'), hub(-s * 0.36, 0.2, 0.036, 0.012), wheel(-s * 0.66, 0.25, 0.19, 17, 5, copper, 0.012, -25, 'left2'), hub(-s * 0.66, 0.25, 0.04, 0.024),
        ], 80),
        sheet(0.04, pile(0,
          [[[[glass - 0.075, 0.03], [glass + 0.075, 0.03], ...line(6, (t): [number, number] => [glass + 0.075 - 0.063 * t ** 0.6, 0.03 + 0.13 * t]), ...line(6, (t): [number, number] => [glass + 0.012 + 0.063 * t ** 1.7, 0.16 + 0.13 * t]), ...line(6, (t): [number, number] => [glass - 0.075 + 0.063 * t ** 0.6, 0.29 - 0.13 * t]), ...line(6, (t): [number, number] => [glass - 0.012 - 0.063 * t ** 1.7, 0.16 - 0.13 * t])]], mood.tone('#dfe6da', 0.02)],
          [[dome(glass, 0.03, 0.12, 0.05), [[glass - 0.042, 0.255], [glass + 0.042, 0.255], [glass + 0.006, 0.17], [glass - 0.006, 0.17]], box(glass, 0.07, 0.005, 0.1)], mood.tone('#dfa04a')],
          [[box(glass, 0, 0.2, 0.032), box(glass, 0.285, 0.2, 0.032), box(glass - 0.085, 0.03, 0.014, 0.26), box(glass + 0.085, 0.03, 0.014, 0.26)], mood.tone(copper)])),
        sheet(0.48, pile(0, [[half(-0.76, 0.14, 9), half(0.7, 0.11, 8)], mood.tone(copper)], [[half(-0.56, 0.1, 7), half(0.84, 0.085, 6)], mood.tone(brass)], [[land(HALF, () => 0.032)], mood.tone(shift(night, 0.04))])),
      ],
      ground: { colour: mood.tone(shift(night, 0.16)).top, far: mood.tone(shift(night, 0.05), 0.1).top, drawn: 'tiles' },
      rows: {
        middle: { z: -0.12, on: () => 0, far: 0.04, tall: 0.3 },
        front: { z: 0.26, on: () => 0, far: 0, tall: 0.38 },
        air: { z: -0.24, on: () => 0.66, far: 0, tall: 0.24 },
      },
      ...light(mood, [0, 0.6, 0.15], 1.9, '#ffc98a'),
      falls: 'dust',
    };
  },
};

const stage: Place = {
  when: 'a toy theatre with curtains: plays, actors, a book of many stories',
  inside: true,
  make: ({ d, mood }) => {
    const [red, gold, cream, air] = [pick(d, ['#a82f33', '#8f2a48', '#1f6a68', '#34508a']), '#d9a648', '#f3e3bf', pick(d, ['#8fc0c4', '#f0b98a', '#5f6fa8'])];
    const s = sideOf(d);
    const [w, top] = [0.68, 0.74];
    // One curtain, drawn aside and tied up: it hangs in folds.
    const drape = (k: 1 | -1, a: number, b: number): Ring => { const at = (u: number) => (v: number): Spot => { const tie = 0.27; const pull = v < tie ? (v / tie) : 1 - ((v - tie) / (1 - tie)) ** 1.6; const inner = 0.2 + 0.24 * (1 - pull) * (v > tie ? 1 : 0.35); return [k * (w + 0.06 - inner * u), (top + 0.04) * v]; }; return [...line(16, (t) => [...at(a)(t)]), ...line(16, (t) => [...at(b)(1 - t)])]; };
    const folds = Array.from({ length: 6 }, (_, n) => [n / 6, (n + 1) / 6]);
    const swag = (x: number, wide: number, deep: number): Ring => [[x - wide / 2, top + 0.06], [x + wide / 2, top + 0.06], [x + wide / 2, top - 0.005], ...line(14, (t): [number, number] => [x + wide / 2 - wide * t, top - 0.005 - deep * sin(PI * t) ** 0.8]).slice(1, -1), [x - wide / 2, top - 0.005]];
    const swags = [-0.52, -0.26, 0, 0.26, 0.52];
    const crown = (x: number) => 0.9 + 0.1 * cos((x / HALF) * PI * 0.5) ** 2 + (abs(x) > 0.76 ? 0.02 : 0);
    const flat = (x: number, h: number) => [bar([x, 0], [x, h * 0.6], 0.03), circle(x, h * 0.62, h * 0.2, 24), circle(x - 0.07, h * 0.5, h * 0.14, 20), circle(x + 0.07, h * 0.52, h * 0.15, 20), circle(x, h * 0.82, h * 0.14, 20)];
    const shell = (x: number): Ring => [[x - 0.045, 0.07], ...line(8, (t): [number, number] => [x - 0.045 + 0.09 * t, 0.085 + 0.05 * sin(PI * t) + (Math.round(t * 8) % 2) * 0.006]), [x + 0.045, 0.07]];
    const feet = [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6];
    return {
      layers: [
        sheet(-0.6, [
          backdrop({ top: mood.tone(air).top, low: mood.tone(blend(air, '#fff0d0', 0.65)).top, high: 0.6, glow: 0.35 }, 0.735, false),
          ...pile(0.012, [[star(s * 0.24, 0.49, 0.125, 14, 0.62)], mood.tone(gold), { move: { how: 'turn', far: 0, takes: 50, about: [s * 0.24, 0.49] }, part: 'sun' }], [[circle(s * 0.24, 0.49, 0.075, 30)], mood.tone('#f7dc92'), { part: 'sun' }], [[hills(d, HALF, 0.2, 0.32, 1.5)], mood.tone('#8fb59a', 0.1, { high: 0.4 })], [[hills(d, HALF, 0.09, 0.2, 1.9)], mood.tone('#5f8f68', 0.05, { high: 0.3 })]),
        ], 80),
        sheet(-0.53, [[-s * 0.27, 0.53, 0.3], [s * 0.42, 0.46, 0.2]].map(([x, y, wide], n): Card => ({ shapes: [cloud(d, x, y, wide, 4), { ring: bar([x - wide * 0.25, y], [x - wide * 0.25, 0.73], 0.004) }, { ring: bar([x + wide * 0.25, y], [x + wide * 0.25, 0.73], 0.004) }], tone: mood.tone(cream), lift: n * 0.012, part: `cloud${n}`, move: { how: 'drift', far: 0.03, takes: 11 + n * 3, after: n * 4 } }))),
        sheet(-0.42, pile(0, [[...flat(-0.56, 0.6), ...flat(0.58, 0.52)], mood.tone('#3f6f58', 0.04, { high: 0.6 })]), 80, -1),
        sheet(-0.28, pile(0,
          // Sheets that stand out from their fold leave a slit at the crease: this fills it.
          [[box(0, 0.79, 0.16, 0.178)], { top: blend(mood.tone(cream).top, '#ffffff', 0.5), glow: 0.5 }, { lift: 0.0045 }],
          [folds.filter((_, n) => n % 2 === 0).flatMap(([a, b]) => [drape(1, a, b), drape(-1, a, b)]), mood.tone(red, 0, { high: 0.5 })],
          [folds.filter((_, n) => n % 2).flatMap(([a, b]) => [drape(1, a, b), drape(-1, a, b)]), mood.tone(shift(red, -0.07), 0, { high: 0.5 })],
          [[-1, 1].flatMap((k) => [bar([k * (w + 0.05), 0.19], [k * (w - 0.16), 0.165], 0.026), circle(k * (w - 0.15), 0.155, 0.022, 14), [[k * (w - 0.165), 0.145], [k * (w - 0.135), 0.145], [k * (w - 0.12), 0.08], [k * (w - 0.18), 0.08]] as Ring]), mood.tone(gold)],
          [swags.filter((_, n) => n % 2 === 0).map((x) => swag(x, 0.27, 0.075)), mood.tone(shift(red, -0.04))], [swags.filter((_, n) => n % 2).map((x) => swag(x, 0.27, 0.085)), mood.tone(shift(red, 0.03))],
          [[{ ring: [[-HALF, 0], ...line(40, (t): [number, number] => [HALF * (2 * t - 1), crown(HALF * (2 * t - 1))]), [HALF, 0], [w, 0], [w, top], [w - 0.03, top + 0.03], [-w + 0.03, top + 0.03], [-w, top], [-w, 0]] }], mood.tone(cream, 0, { high: 0.7 })],
          [[...[-1, 1].flatMap((k) => [box(k * 0.805, 0.09, 0.14, 0.62), box(k * 0.805, 0, 0.25, 0.05), box(k * 0.805, 0.75, 0.25, 0.03)]), strip(line(30, (t) => [HALF * (2 * t - 1), crown(HALF * (2 * t - 1)) - 0.012]), () => 0.026)], mood.tone(red, 0, { high: 0.7 })],
          [[...[-1, 1].flatMap((k) => [0.18, 0.31, 0.44, 0.57].map((y) => star(k * 0.805, y, 0.045, 4, 0.42))), ...[-1, 1].flatMap((k) => [1, 2, 3].map((n) => circle(k * (0.12 + n * 0.13), 0.85 + 0.03 * (3 - n) * 0.5, 0.02, 14))), ...[-1, 1].map((k) => star(k * 0.1, 0.89, 0.055, 8, 0.6))], mood.tone(gold)]), 80, -1),
        sheet(0.44, [
          ...pile(0, [feet.map(shell), lamp(mood, '#ffd98a', 1.2, gold), shine(mood, [-0.4, 0.12], 1.1, 0.35)], [[land(HALF, () => 0.075)], mood.tone('#7a4a34')], [[box(0, 0.066, HALF * 2, 0.014), ...Array.from({ length: 13 }, (_, n) => put([[0, -0.028], [0.05, 0], [0, 0.028], [-0.05, 0]], -0.84 + n * 0.14, 0.032))], mood.tone(gold)]),
        ]),
        sheet(0.54, pile(0, [[-1, 1].flatMap((k) => [0.82, 0.68, 0.54].map((x, n) => [circle(k * x, 0.062 + (n % 2) * 0.012, 0.03, 18), dome(k * x, 0, 0.12, 0.05)]).flat()), mood.tone('#2a2230')])),
      ],
      ...light(mood, [0, 0.4, 0.3], 1.2),
      ground: { colour: mood.tone('#b98a58').top, far: mood.tone('#a87a4e').top, drawn: 'boards' },
      rows: {
        back: { z: -0.36, on: () => 0, far: 0.08, tall: 0.2, taken: [[-0.95, -0.5], [0.5, 0.95]] },
        middle: { z: -0.12, on: () => 0, far: 0.03, tall: 0.3, taken: [[-0.95, -0.66], [0.66, 0.95]] },
        front: { z: 0.2, on: () => 0, far: 0, tall: 0.46 },
        air: { z: -0.2, on: () => 0.5, far: 0, tall: 0.22, taken: [[-0.95, -0.55], [0.55, 0.95]] },
      },
    };
  },
};

const playground: Place = {
  when: 'a cheerful play land, for books for small children',
  make: (making) => {
    const { d, mood } = making;
    const s = sideOf(d);
    const [red, yellow, blue, green, cream] = [pick(d, ['#d9574a', '#e0705a', '#d65a7a']), '#efb63f', pick(d, ['#3f88b8', '#4a94a8', '#6a78b8']), pick(d, ['#86b85a', '#7ab47a']), '#fbf0d8'];
    const [x, y, r] = [-s * 0.48, 0.92, 0.15];
    const sun: Card['move'] = { how: 'turn', far: 0, takes: 60, about: [x, y] };
    const night = mood.time === 'night';
    const bow = (k: number) => hoop(s * 0.3, 0.2, 0.54 - k * 0.055, 0.54 - k * 0.055, 1 - 0.056 / (0.54 - k * 0.055), 0, PI);
    const lolly = (at: number, base: number, h: number) => ({ stick: bar([at, base], [at, base + h * 0.65], 0.02), ball: circle(at, base + h * 0.75, h * 0.27, 28), swirl: strip(line(34, (t) => [at + h * 0.23 * (1 - t * 0.9) * cos(t * 14), base + h * 0.75 + h * 0.23 * (1 - t * 0.9) * sin(t * 14)]), () => h * 0.035) });
    const lollies = [lolly(-0.82, 0.14, 0.36), lolly(-0.62, 0.17, 0.26), lolly(0.5, 0.17, 0.26), lolly(0.84, 0.14, 0.38)];
    const [sx, sy] = [-s * 0.68, 0.42];
    const swing: Card['move'] = { how: 'rock', far: 0.22, takes: 2.8, about: [sx, sy] };
    const slide = s * 0.7;
    const cube = (at: number, base: number, size: number, turn = 0) => put(box(0, 0, size, size), at, base, 1, turn);
    const kite: Spot = [s * 0.56, 0.84];
    const flight: Card['move'] = { how: 'rock', far: 0.07, takes: 5, about: [s * 0.36, 0.4] };
    const [b1, b2, b3] = [-s * 0.8, -s * 0.64, -s * 0.73];
    return {
      layers: [
        heaven(making, { sun: false, clouds: 0, more: [...cloudsAt(making, [[-s * 0.06, 1.06, 0.3], [s * 0.62, 1.0, 0.34], [-s * 0.72, 0.62, 0.26]], 0.052), ...pile(0.02,
          [[bow(0), bow(4)], mood.tone(red, 0.25)], [[bow(1)], mood.tone(yellow, 0.25), { lift: 0.022 }], [[bow(2)], mood.tone(green, 0.25), { lift: 0.024 }], [[bow(3)], mood.tone(blue, 0.25), { lift: 0.026 }],
          [night ? [] : [star(x, y, r * 1.6, 14, 0.7)], { ...mood.tone(shift(yellow, -0.02)), glow: 0.9 }, { move: sun, part: 'sun', lift: 0.012 }],
          [[circle(x, y, r, 40)], night ? { top: mood.sun, glow: 1.1 } : { ...mood.tone('#f7cf5e'), glow: 1 }, { part: 'sun', lift: 0.024, shine: { at: [x, y], wide: r * 7, much: lit(mood) ? 0.5 : 0.3, colour: '#ffd98a' } }],
          [[strip(line(18, (t) => [x + r * 0.6 * cos(PI * (1.13 + 0.74 * t)), y + 0.02 + r * 0.6 * sin(PI * (1.13 + 0.74 * t))]), (t) => 0.007 + 0.016 * sin(PI * t))], mood.tone('#b8523f'), { part: 'sun', lift: 0.036 }])] }),
        sheet(-0.44, [...pile(0, [[dome(-0.52, 0, 0.82, 0.36), dome(0.62, 0, 0.62, 0.3)], mood.tone(shift(green, 0.07), 0.3, { high: 0.4 })], [[dome(0.1, 0, 0.9, 0.3)], mood.tone(yellow, 0.3, { high: 0.4 })], [lollies.map((l) => l.stick), mood.tone(cream, 0.15)], [lollies.map((l) => l.ball), mood.tone(red, 0.18)], [lollies.map((l) => l.swirl), mood.tone(cream, 0.12), { thick: 0.004 }], [[dome(-0.72, 0, 0.42, 0.2, 0.9), dome(0.72, 0, 0.42, 0.21, 0.9), dome(-0.2, 0, 0.7, 0.16), dome(0.32, 0, 0.5, 0.13)], mood.tone(green, 0.22, { high: 0.25 })])]),
        sheet(-0.3, pile(0, [[strip(bend([[s * 0.36, 0.42], [s * 0.42, 0.6], [s * 0.5, 0.7], [kite[0], kite[1] - 0.13]], 6), () => 0.004)], mood.tone('#6a5a5a'), { move: flight, part: 'kite', thick: 0.003 }],
          [[[[kite[0], kite[1] + 0.13], [kite[0] + 0.1, kite[1] + 0.02], [kite[0], kite[1] - 0.15], [kite[0] - 0.1, kite[1] + 0.02]]], mood.tone(red), { move: flight, part: 'kite' }],
          [[[[kite[0], kite[1] + 0.13], [kite[0] + 0.1, kite[1] + 0.02], [kite[0], kite[1] + 0.02]], [[kite[0], kite[1] + 0.02], [kite[0], kite[1] - 0.15], [kite[0] - 0.1, kite[1] + 0.02]]], mood.tone(yellow), { move: flight, part: 'kite', thick: 0.004 }],
          [[0.62, 0.72, 0.82].map((t): Ring => { const [a, b] = [s * (0.42 + 0.45 * (t - 0.6)), 0.5 + (t - 0.6) * 0.95]; return [[a - 0.028, b + 0.016], [a, b], [a + 0.028, b + 0.016], [a + 0.028, b - 0.016], [a, b], [a - 0.028, b - 0.016]]; }), mood.tone(blue), { move: flight, part: 'kite', thick: 0.004 }]), 80, -1),
        sheet(-0.1, pile(0,
          [[-1, 1].flatMap((k) => [bar([sx + k * 0.12, sy], [sx + k * 0.19, 0], 0.02), bar([sx + k * 0.12, sy], [sx + k * 0.07, 0], 0.016)]).concat([bar([sx - 0.15, sy], [sx + 0.15, sy], 0.024)]), mood.tone(red, 0.04)],
          [[bar([sx - 0.055, sy], [sx - 0.055, 0.12], 0.007), bar([sx + 0.055, sy], [sx + 0.055, 0.12], 0.007), box(sx, 0.105, 0.15, 0.02)], mood.tone(yellow), { move: swing, part: 'swing' }],
          [[bar([slide + s * 0.12, 0], [slide + s * 0.12, 0.42], 0.018), bar([slide + s * 0.19, 0], [slide + s * 0.19, 0.42], 0.018), bar([slide + s * 0.02, 0], [slide + s * 0.02, 0.29], 0.016), box(slide + s * 0.1, 0.29, 0.2, 0.02), ...[0.07, 0.14, 0.21, 0.28].map((h) => bar([slide + s * 0.12, h], [slide + s * 0.19, h], 0.014))], mood.tone(yellow, 0.04)],
          [[strip(bend([[slide + s * 0.06, 0.325], [slide - s * 0.02, 0.29], [slide - s * 0.13, 0.1], [slide - s * 0.2, 0.045], [slide - s * 0.27, 0.04]], 7), () => 0.05)], mood.tone(blue, 0.03)]), 78, 1),
        sheet(0.47, [
          ...pile(0, [[cube(b1, 0.03, 0.14)], mood.tone(blue)], [[cube(b2, 0.03, 0.125, 0.06)], mood.tone(yellow)], [[cube(b3, 0.172, 0.12, -0.08)], mood.tone(red)],
            [[circle(b1, 0.1, 0.04, 20), star(b3 + 0.005, 0.232, 0.05, 5, 0.48), [[b2 - 0.045, 0.06], [b2 + 0.042, 0.065], [b2 - 0.004, 0.135]]], mood.tone(cream)],
            [[circle(s * 0.76, 0.105, 0.085, 32)], mood.tone(red), { part: 'ball' }], [[hoop(s * 0.76, 0.105, 0.03, 0.085, 0.1), circle(s * 0.76, 0.105, 0.018, 12)], mood.tone(cream), { part: 'ball' }],
            [[land(HALF, (q) => 0.042 + 0.014 * abs(sin(q * 17)), 120)], mood.tone(shift(green, -0.08))]),
        ]),
      ],
      ...light(mood, [0, 0.7, 0], 0.9, '#ffe2a8'),
      ground: { colour: mood.tone(green).top, far: mood.tone(shift(green, 0.05), 0.3).top, drawn: 'grass' },
      rows: {
        back: { z: -0.34, on: () => 0.03, far: 0.2, tall: 0.2 },
        middle: { z: -0.02, on: () => 0, far: 0.06, tall: 0.3, taken: [[-0.95, -0.44], [0.44, 0.95]] },
        front: { z: 0.28, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.24, on: () => 0.6, far: 0, tall: 0.22 },
      },
    };
  },
};

export const OTHER: Record<string, Place> = { space, planet, battlefield, trenches, graveyard, road, sky, fairyland, stadium, circus, underworld, arena, temple, 'egyptian temple': egypt, map, table, idea, rooftops, clock, stage, playground };
