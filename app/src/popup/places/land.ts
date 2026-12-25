/** What a landscape is cut from: hills, trees, ferns, grass, stones, water, and what lies on the ground. */
import { blend, shift } from '../colour';
import type { Outline, Ring } from '../cut';
import { between, circle, line, type Dice } from '../draw';
import type { Mood } from '../mood';
import type { Tone } from '../paper';
import type { Card, Flat, Layer, Motion } from '../scene';
import { bright, HALF, sheet, type Making } from './common';

export type Point = [number, number];
export type High = (x: number) => number;

// --- Scissors ---

export const pick = <T>(d: Dice, from: readonly T[]): T => from[Math.floor(d() * from.length)];
export const times = <T>(count: number, make: (n: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n));
const kept = (x: number) => Math.max(-1, Math.min(1, x));

/** On the soft line through b and c, coming from a and going on to e. */
const between4 = (a: Point, b: Point, c: Point, e: Point, t: number): Point =>
  [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t ** 3)) as Point;
/** A soft shape through these points. */
export const soft = (points: Point[], steps = 5): Outline => {
  const at = (n: number) => points[(n + points.length) % points.length];
  return { ring: points.flatMap((p, n) => times(steps, (k) => between4(at(n - 1), p, at(n + 1), at(n + 2), k / steps))) };
};
/** A strip along a bent line, thinner towards its end: trunks, ropes, legs, smoke. */
export function strip(points: Point[], wide: number, end = wide * 0.35, steps = 5): Outline {
  const at = (n: number) => points[Math.max(0, Math.min(points.length - 1, n))];
  const path = points.length < 3 ? points : [...points.slice(1).flatMap((_, n) => times(steps, (k) => between4(at(n - 1), at(n), at(n + 1), at(n + 2), k / steps))), at(points.length)];
  const last = path.length - 1;
  const sides = path.map(([x, y], n) => {
    const [a, b] = [path[Math.max(0, n - 1)], path[Math.min(last, n + 1)]];
    const w = (wide + ((end - wide) * n) / last) / 2 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    return [[x - (b[1] - a[1]) * w, y + (b[0] - a[0]) * w], [x + (b[1] - a[1]) * w, y - (b[0] - a[0]) * w]] as [Point, Point];
  });
  return { ring: [...sides.map((s) => s[0]), ...sides.reverse().map((s) => s[1])] };
}
export const moved = (shapes: Outline[], x: number, y: number, size = 1, flip = 1): Outline[] => {
  const at = (ring: Ring): Ring => ring.map(([a, b]) => [x + a * size * flip, y + b * size] as const);
  return shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) }));
};
export const round = (x: number, y: number, r: number, squash = 1): Outline => ({ ring: circle(x, y, r, 18, squash) });

/** Slow hills as a height for every x, so that things can stand on them. */
export function rolling(d: Dice, low: number, high: number, rough = 1): High {
  const [a, b, p, q] = [between(d, 1.6, 2.6) * rough, between(d, 4, 5.4) * rough, d() * 7, d() * 7];
  return (x) => low + (high - low) * (0.5 + 0.34 * Math.sin(x * a + p) + 0.16 * Math.sin(x * b + q));
}
/** Land with a fringe of grass. */
export function meadow(d: Dice, high: High, blade: number, count = 90): Outline {
  const lean = between(d, -0.4, 0.4);
  const edge = times(count, (n) => {
    const x = -HALF + ((n + 0.5) / count) * HALF * 2;
    const up = blade * between(d, 0.3, 1);
    return [[x - HALF / count, high(x)], [Math.max(-HALF, Math.min(HALF, x + up * lean)), high(x) + up]] as Point[];
  }).flat();
  return { ring: [[-HALF, 0], ...edge, [HALF, high(HALF)], [HALF, 0]] };
}
/**
 * Ground in the two corners only, that runs out before it comes to the middle: a strip over the whole page shows its fold as
 * a hard V. `high` at the edge of the page, nothing at `clear` from the crease.
 */
export function banks(d: Dice, high: number, clear: number, blade = 0.03, bend = 1.4): Outline[] {
  return [-1, 1].map((side) => {
    const [from, h, p, lean] = [clear * between(d, 0.8, 1.2), high * between(d, 0.8, 1.15), d() * 7, between(d, -0.5, 0.5)];
    const at = (t: number) => h * t ** bend * (1 + (blade ? 0.16 : 0.24) * Math.sin(t * (blade ? 7 : 5.4) + p));
    const count = Math.max(8, Math.round((HALF - from) * (blade ? 48 : 20)));
    const edge = times(count, (n) => {
      const t = (n + 0.5) / count;
      const x = from + (HALF - from) * t;
      const up = blade * between(d, 0.3, 1) * Math.min(1, t * 5 + 0.25);
      return (blade ? [[x - (HALF - from) / count / 2, at(t)], [Math.min(HALF, x + up * lean), at(t) + up]] : [[x, at(t)]]) as Point[];
    }).flat();
    const ring: Point[] = [[from - 0.02, 0], ...edge, [HALF, at(1)], [HALF, 0]];
    return { ring: ring.map(([x, y]) => [x * side, Math.max(0, y)] as const) };
  });
}
/** Land far away with trees on its edge: spires of firs, or round tops. */
export function treeline(d: Dice, high: High, kind: 'fir' | 'leaf' | 'mixed', size: number, dense = 1): Outline {
  const edge: Point[] = [];
  for (let x = -HALF; x < HALF - 0.004; ) {
    const s = size * between(d, 0.55, 1.1);
    const fir = kind === 'fir' || (kind === 'mixed' && d() < 0.4);
    const w = Math.min(HALF - x, s * (fir ? between(d, 0.36, 0.5) : between(d, 0.7, 1.15)));
    const y = high(x + w / 2);
    if (fir) edge.push([x, y], [x + w * 0.28, y + s * 0.36], [x + w * 0.2, y + s * 0.36], [x + w * 0.4, y + s * 0.68], [x + w * 0.35, y + s * 0.68], [x + w / 2, y + s], [x + w * 0.65, y + s * 0.68], [x + w * 0.6, y + s * 0.68], [x + w * 0.8, y + s * 0.36], [x + w * 0.72, y + s * 0.36], [x + w, y]);
    // Leafy ones are round heads that run into one another.
    else edge.push(...line(9, (t): Point => [x + w * t, y + s * (0.2 + 0.42 * Math.sin(Math.PI * t) ** 0.8 * (1 + 0.07 * Math.sin(t * 16)))]));
    x += w * (fir && d() < 0.16 ? 1.5 : 1) * (1.02 / dense);
    if (dense > 1) edge.pop();
  }
  return { ring: [[-HALF, 0], ...edge.filter(([x]) => x <= HALF), [HALF, high(HALF)], [HALF, 0]] };
}
/** The crown of a leafy tree, a bush, a coral: a round shape with lobes. */
export function crown(d: Dice, x: number, y: number, rx: number, ry = rx * 0.8, lobes = 10): Outline {
  const [p, size] = [d() * 7, times(lobes, () => between(d, 0.92, 1.08))];
  return {
    ring: line(lobes * 6, (t) => {
      const r = size[Math.floor(t * lobes) % lobes] * (0.85 + 0.15 * Math.sin(Math.PI * ((t * lobes) % 1)) ** 0.7);
      return [x + rx * r * Math.cos(t * Math.PI * 2 + p), y + ry * r * Math.sin(t * Math.PI * 2 + p)];
    }).slice(0, -1),
  };
}
/** Little leaves strewn over a crown: each a pointed oval. */
const specks = (d: Dice, x: number, y: number, rx: number, ry: number, size: number, count: number): Outline[] =>
  times(count, () => {
    const [g, q, a] = [d() * Math.PI * 2, Math.sqrt(d()) * 0.8, between(d, -0.9, 0.9) + (d() < 0.5 ? 0 : Math.PI)];
    const [cx, cy, c, s] = [x + rx * q * Math.cos(g), y + ry * q * Math.sin(g), Math.cos(a), Math.sin(a)];
    return { ring: ([[0, 0], [0.4, 0.26], [0.7, 0.2], [1, 0], [0.7, -0.2], [0.4, -0.26]] as Point[]).map(([u, v]) => [cx + (u * c - v * s) * size, cy + (u * s + v * c) * size] as const) };
  });
/** One tuft: grass, reeds, as wide as it is told. */
export function tuft(d: Dice, x: number, y: number, high: number, wide = high * 0.8, blades = 7): Outline {
  const edge = times(blades, (n) => {
    const t = (n + 0.5) / blades - 0.5;
    return [[x + t * wide * 1.5 + between(d, -0.1, 0.1) * wide, y + high * between(d, 0.65, 1) * (1 - Math.abs(t) * 0.7)], [x + ((n + 1) / blades - 0.5) * wide * 0.5, y + high * 0.16]] as Point[];
  }).flat();
  return { ring: [[x - wide * 0.25, y], ...edge.slice(0, -1), [x + wide * 0.25, y]] };
}
/** Long blades out of one foot, that bow. */
export const blades = (d: Dice, x: number, y: number, high: number, spread: number, count = 9, wide = high * 0.055): Outline[] =>
  times(count, (n) => {
    const u = ((n + 0.5) / count - 0.5) * 2 + between(d, -0.18, 0.18);
    const h = high * between(d, 0.7, 1.05) * (1 - 0.32 * Math.abs(u));
    const foot = x + u * spread * 0.22;
    const tip: Point = [x + u * spread, y + h * (1 - 0.12 * Math.abs(u))];
    const mid: Point = [foot + (tip[0] - foot) * 0.34, y + h * 0.62];
    return { ring: ([[foot - wide / 2, y], [mid[0] - wide * 0.42, mid[1]], tip, [mid[0] + wide * 0.42, mid[1] - wide * 0.2], [foot + wide / 2, y]] as Point[]).map(([a, b]) => [kept(a), b] as const) };
  });
/** A leaf from its stalk outwards, with its veins cut out. */
export function leaf(x: number, y: number, long: number, wide: number, angle: number, veins = 0): Outline {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (a: number, b: number): Point => [x + a * long * c - b * wide * s, y + a * long * s + b * wide * c];
  const edge = (t: number) => 0.5 * Math.sin(Math.PI * t ** 0.8) ** 0.9;
  return {
    ring: [...line(10, (t) => at(t, edge(t))), ...line(10, (t) => at(1 - t, -edge(1 - t))).slice(1, -1)],
    holes: times(veins, (n) => n).flatMap((n) => {
      const t = 0.2 + (0.62 * n) / veins;
      return [1, -1].map((side) => [at(t, side * 0.05), at(t + 0.1 + 0.05 * edge(t), side * edge(t) * 0.76), at(t + 0.055, side * 0.05)]);
    }),
  };
}
/** The leaf of a palm: it bows, and its lower edge is cut in teeth. */
export function frond(x: number, y: number, long: number, angle: number, droop = 0.6): Outline {
  const way = Math.cos(angle) < 0 ? -1 : 1;
  const spine = (t: number): Point => [x + Math.cos(angle) * long * t * (1 - 0.12 * t), y + Math.sin(angle) * long * t - droop * long * t * t];
  const teeth = 9;
  return {
    ring: [
      ...line(9, (t) => [spine(t)[0], spine(t)[1] + long * 0.035 * Math.sin(Math.PI * t)] as Point),
      ...times(teeth, (n) => {
        const t = 1 - (n + 0.6) / teeth;
        const [a, b] = [spine(t), spine(Math.max(0, t - 0.03))];
        const deep = long * 0.25 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) ** 0.8;
        return [[a[0] + way * deep * 0.25, a[1] - deep], [b[0], b[1] - long * 0.022]] as Point[];
      }).flat(),
    ],
  };
}
/** The leaf of a fern: a stalk that bows, with small leaves on both sides that get shorter to the tip. */
export function fern(x: number, y: number, long: number, angle: number, droop = 0.4): Outline {
  const count = 9;
  const spine = (t: number): Point => [x + Math.cos(angle) * long * t, y + Math.sin(angle) * long * t - droop * long * t * t * (0.3 + 0.7 * Math.abs(Math.cos(angle)))];
  const side = (s: number): Point[] => times(count, (n) => {
    const t = 0.14 + (0.8 * n) / count;
    const [a, b] = [spine(t), spine(t + 0.05)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const w = long * 0.17 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.8)) ** 0.8;
    const out = (p: Point, along: number, off: number): Point => [p[0] + u * along - v * off * s, p[1] + v * along + u * off * s];
    return [out(a, 0, long * 0.008), out(a, w * 0.42, w), out(b, 0, long * 0.008)];
  }).flat();
  return { ring: [spine(0), ...side(1), spine(1), ...side(-1).reverse()].map(([a, b]) => [kept(a), b] as const) };
}
/** A rock with flat sides. */
export const boulder = (d: Dice, x: number, wide: number, high: number): Outline =>
  ({ ring: [[-0.5, 0], [-0.46, 0.4], [-0.28, 0.82], [0.05, 1], [0.3, 0.78], [0.45, 0.42], [0.52, 0]].map(([a, b]) => [kept(x + a * wide * between(d, 0.88, 1.12)), b * high * between(d, 0.88, 1.08)] as const) });
/** Bare boughs that fork, and fork again. */
export function boughs(d: Dice, x: number, y: number, long: number, angle: number, wide: number, left: number, spread = 0.5): { from: Point; to: Point; wide: number; end: number }[] {
  const to: Point = [kept(x + Math.cos(angle) * long), y + Math.sin(angle) * long];
  const own = { from: [x, y] as Point, to, wide, end: wide * 0.68 };
  return [own, ...(left ? times(left > 2 ? 3 : 2, (n) => (left > 2 ? n - 1 : n * 2 - 1)).flatMap((g) => boughs(d, ...to, long * between(d, 0.62, 0.84), angle + g * spread * between(d, 0.75, 1.35) + (Math.PI / 2 - angle) * 0.1, wide * 0.64, left - 1, spread)) : [])];
}

// --- Colours ---

/** The same light, and what the hour does to land: in the evening whatever is far turns plum, in the morning blue. */
export function atHour(mood: Mood): Mood {
  const [into, near, far] = mood.time === 'dusk' ? ['#245a5e', 0.22, 0.4] : mood.time === 'dawn' ? ['#7f8ab4', 0.04, 0.26] : ['#5f86a8', 0, mood.weather === 'snow' ? 0.45 : 0.12];
  if (mood.time === 'night') return mood;
  const violet = blend(mood.haze, '#64489a', 0.68);
  return {
    ...mood,
    haze: mood.time === 'dusk' ? blend(mood.haze, violet, 0.7) : mood.haze,
    tone: (colour, away = 0, more) => {
      const seen = mood.tone(blend(colour, into, near + (far - near) * Math.min(1, away)), away, more);
      return mood.time === 'dusk' ? { ...seen, top: blend(seen.top, violet, away * 0.55), low: blend(seen.low!, violet, away * 0.35), ...more } : seen;
    },
  };
}
const SNOW: Record<Mood['time'], [string, string]> = { dawn: ['#fdf1ec', '#aeb2dc'], day: ['#fdfdfb', '#94b2d4'], dusk: ['#fae4de', '#9b86bf'], night: ['#c9d2f6', '#5b68b2'] };
/** Snow: white where the light comes, blue or plum at its foot. */
export const snowy = (mood: Mood, far = 0, more: Partial<Tone> = {}): Tone => {
  const [white, blue] = SNOW[mood.time].map((c) => blend(c, mood.haze, Math.min(0.7, far * 0.6)));
  return { top: blend(white, blue, 0.05), low: blend(white, blue, 0.42), high: 0.3, glow: bright(mood, mood.time === 'night' ? 0.1 : 0.15), ...more };
};
export const inSnow = (mood: Mood) => mood.weather === 'snow';
/** The colour of the ground: under snow it is snow. */
export const earth = (mood: Mood, colour: string, far = 0, more: Partial<Tone> = {}): Tone => (inSnow(mood) ? snowy(mood, far, more) : mood.tone(colour, far, more));
/** Leaves keep their colour under snow: that lies on them as a sheet of its own. */
const green = (mood: Mood, colour: string, far: number, more: Partial<Tone> = {}): Tone => (inSnow(mood) ? mood.bare(blend(colour, '#41606e', 0.4), far, more) : mood.tone(colour, far, more));

const WATER: Record<Mood['time'], string[]> = {
  day: ['#256f8f', '#3a8ba8', '#6cb0bf', '#a9d3d4'],
  dawn: ['#3d6f92', '#6f93b4', '#b3b0c8', '#f0cbbb'],
  dusk: ['#36406f', '#6a4d80', '#b0667a', '#eba57c'],
  night: ['#142450', '#223a74', '#3f5c9e', '#7f92cc'],
};
/**
 * Water has the colour of what is above it: 0 close by, where one looks into it, 1 on the horizon, where it is the sky again.
 * By day it keeps something of its own colour.
 */
export function water(mood: Mood, t: number, own?: string, light = 0): string {
  const ramp = WATER[mood.time];
  const at = Math.max(0, Math.min(2.999, t * 3));
  const plain = blend(ramp[Math.floor(at)], ramp[Math.floor(at) + 1], at % 1);
  const mine = own ? blend(plain, own, { day: 0.6, dawn: 0.28, dusk: 0.12, night: 0.12 }[mood.time] * (1 - t * 0.6)) : plain;
  const sky = blend(mine, blend(mood.low, mood.haze, 0.5), 0.08 + 0.26 * t);
  const grey = { cloudy: 0.2, rain: 0.42, storm: 0.6, fog: 0.4, snow: 0.35, wind: 0.05, clear: 0 }[mood.weather];
  return shift(blend(sky, mood.time === 'night' ? '#1f2a4c' : mood.weather === 'storm' ? '#40566a' : mood.time === 'dusk' ? '#6f6684' : '#7d98a4', grey), light);
}
export const foamy = (mood: Mood, far = 0): Tone => ({ top: blend({ day: '#fbf9ee', dawn: '#fff0e6', dusk: '#ffe6d0', night: '#c4d0f4' }[mood.time], mood.haze, 0.1 + far * 0.6), glow: bright(mood, 0.16) });
/** Grass and ferns: under snow what is left of them is straw. */
const straw = (mood: Mood, colour: string, far: number, more: Partial<Tone> = {}): Tone => (inSnow(mood) ? mood.bare(blend(colour, '#b08a5c', 0.72), far, more) : mood.tone(colour, far, more));

// --- Cards ---

/** One sheet. What would stick out of the book is cut off along the edge of the page. */
export const card = (shapes: Outline | Outline[], tone: Tone, lift = 0, more: Partial<Card> = {}): Card => ({
  shapes: (Array.isArray(shapes) ? shapes : [shapes]).map((o) => (o.ring.some(([x]) => Math.abs(x) > 1) ? { ...o, ring: o.ring.map(([x, y]) => [kept(x), y] as const) } : o)), tone, lift, ...more,
});
/** Tall things stand on this one: it folds down in front of the sky, never through it. */
export const upright = (z: number, cards: Card[]): Layer => sheet(z, cards, 81, -1);
export const sway = (x: number, n: number, far = 0.008, y = 0): Motion => ({ how: 'rock', far, takes: 4 + (n % 3) * 0.8, about: [x, y], after: n * 1.3 });
export const drift = (n: number, far = 0.02, takes = 6): Motion => ({ how: 'drift', far, takes: takes + n * 1.1, after: n * 1.7 });

/** One row of the sea: waves that lean, a line inside each, and foam along the crests. */
export function swell({ d, mood }: Making, { high, long, foot = high * 0.6, far, way = 1, lift = 0, own, foam = true, n = 0 }: { high: number; long: number; foot?: number; far: number; way?: number; lift?: number; own?: string; foam?: boolean; n?: number }): Card[] {
  const start = -HALF - d() * long;
  const crests = times(Math.ceil((HALF * 2) / long) + 2, (k) => ({ x: start + long * (k + between(d, -0.07, 0.07)), a: high * between(d, 0.72, 1.12) }));
  const on = (c: { x: number; a: number }, u: number, off = 0): Point => [c.x + way * ((long / 2 / Math.PI) * (u - 0.62 * Math.sin(u)) + long * 0.16 * ((1 + Math.cos(u)) / 2) ** 1.4), Math.max(0.002, foot + (c.a * (1 + Math.cos(u))) / 2 - off)];
  const inside = (p: Point) => Math.abs(p[0]) < HALF - 0.004;
  const all = crests.flatMap((c) => { const one = line(20, (t) => on(c, (t * 2 - 1) * Math.PI)); return way > 0 ? one : one.reverse(); }).filter(inside);
  const move: Motion = { how: 'drift', far: 0.026, takes: 5.5 + n * 1.2, after: n * 1.9 };
  const more = { move, part: `sea${n}` };
  const whole = crests.filter((c) => Math.abs(c.x + way * long * 0.1) < HALF - long * 0.44);
  const band = (from: number, to: number, off: number, thick: number, lobes: number) => whole.map((c): Outline => ({
    ring: [...line(16, (t) => on(c, from + (to - from) * t, off * c.a)), ...line(lobes * 4, (t) => { const s = 1 - t; const deep = thick * c.a * Math.sin(Math.PI * Math.min(0.98, s + 0.02)) ** 0.7 * (0.62 + 0.38 * Math.abs(Math.sin(s * Math.PI * lobes)) ** 0.6); return on(c, from + (to - from) * s, off * c.a + deep); }).slice(1, -1)],
  }));
  const [body, pale] = [water(mood, far, own), water(mood, Math.min(1, far + 0.16), own, 0.045)];
  return [
    card({ ring: [[-HALF, 0], [-HALF, all[0][1]], ...all, [HALF, all.at(-1)![1]], [HALF, 0]] }, { top: body, low: water(mood, Math.max(0, far - 0.14), own, -0.035), high: foot + high, glow: 0.06 }, lift, more),
    card(band(-1.9, 2.3, 0.5, 0.17, 1), { top: pale, glow: 0.06 }, lift + 0.004, { ...more, thick: 0.003 }),
    ...(foam ? [card(band(-1.45, 1.95, -0.03, 0.42, 5), foamy(mood, far), lift + 0.008, { ...more, thick: 0.004 })] : []),
  ];
}
/** The sea to the horizon, with light on it under the sun: lies on the sheet of the sky. `up`: how high the horizon is. */
export function horizon({ d, mood }: Making, up: number, sun: { x: number } | undefined, lift = 0.036, own?: string): Card[] {
  const bars = (count: number, from: number, to: number, wide: number) => times(count, (): Outline => { const [x, y, w] = [between(d, -0.8, 0.8), between(d, from, to), wide * between(d, 0.5, 1.2)]; return lens(Math.max(-HALF + w, Math.min(HALF - w, x)), y, w, 0.0035); });
  return [
    card({ ring: [[-HALF, 0], [-HALF, up], [HALF, up], [HALF, 0]] }, { top: water(mood, 0.95, own), low: water(mood, 0.5, own), high: up, glow: 0.2 }, lift),
    card(bars(12, up * 0.4, up * 0.9, 0.09), { top: water(mood, 0.55, own), glow: 0.1 }, lift + 0.003, { thick: 0.002, move: drift(1, 0.02, 8) }),
    ...(sun && sunny(mood) ? [card(glitter(d, sun.x, up * 0.99, up * 0.25, 11), { top: blend(mood.sun, mood.low, 0.15), glow: 0.8 }, lift + 0.006, { thick: 0.002, move: drift(2, 0.008, 4) })] : []),
  ];
}
export const sunny = (mood: Mood) => mood.weather === 'clear' || mood.weather === 'wind';
const lens = (x: number, y: number, wide: number, tall: number): Outline => ({ ring: [[x - wide, y], [x - wide * 0.4, y + tall], [x + wide * 0.4, y + tall], [x + wide, y], [x + wide * 0.4, y - tall], [x - wide * 0.4, y - tall]] });
/** The road that the sun or the moon lays over water. */
export const glitter = (d: Dice, x: number, from: number, to: number, count: number): Outline[] =>
  times(count, (n) => { const t = (n + 0.4) / count; const w = 0.02 + 0.07 * t * between(d, 0.6, 1.2) + 0.012 * (n % 2); return lens(x + between(d, -0.3, 0.3) * w, from + (to - from) * t, w, 0.0035 + 0.003 * t); });

// --- Trees ---

interface Stand {
  x: number;
  high: number;
  colour: string;
  far: number;
  /** Which one it is: the same number, the same tree to tap. */
  n: number;
  lift?: number;
  y?: number;
  wide?: number;
  bark?: string;
}
const partOf = ({ x, n, y = 0 }: Stand, far = 0.006) => ({ part: `tree${n}`, move: sway(x, n, far, y) });

/** A spruce: skirts of boughs over each other, dark under each, the light on the left. */
export function spruce({ d, mood }: Making, s: Stand): Card[] {
  const { x, high, colour, far, lift = 0, y = 0, wide = high * between(d, 0.2, 0.29) } = s;
  const tiers = Math.max(4, Math.round(between(d, 5, 7.6) * Math.min(1, high / 0.35 + 0.25)));
  const slim = between(d, 0.85, 1.15);
  const step = (high * 0.88) / tiers;
  const at = (k: number) => y + high * 0.1 + step * k;
  const reach = [-1, 1].map(() => times(tiers + 1, (k) => (k === tiers ? 0 : wide * (1 - k / (tiers + 0.35)) ** slim * between(d, 0.84, 1.12))));
  const side = (w: number): Point[] => {
    const r = reach[w > 0 ? 1 : 0];
    return [[x + w * wide * 0.08, y], [x + w * wide * 0.07, at(0) - high * 0.01], ...times(tiers, (k): Point[] => [
      [x + w * r[k] * 0.55, at(k) - high * 0.004], [x + w * r[k] * 0.62, at(k) - high * 0.022], [x + w * r[k], at(k) - high * 0.026], [x + w * r[k] * 0.66, at(k) + step * 0.34], [x + w * r[k] * 0.34, at(k) + step * 0.96],
    ]).flat()];
  };
  const skirts = (left: number, right: number, drop: number, inside: number): Outline[] => times(tiers, (k) => {
    const [l, r, a] = [reach[0][k] * left, reach[1][k] * right, at(k) + step * drop];
    const teeth = 4;
    return { ring: [[x - l, a - high * 0.022], [x - l * 0.6, a + step * 0.42], [x - l * 0.22, a + step * inside], [x + r * 0.22, a + step * inside], [x + r * 0.7, a + step * 0.34], [x + r, a - high * 0.016], ...times(teeth, (n): Point[] => { const t = (n + 0.5) / teeth; const at2 = (q: number) => x + r + (-l - r) * q; return [[at2(t - 0.06), a + step * 0.17], [at2(t + 0.09), a - step * 0.04]]; }).flat()] };
  });
  const more = partOf(s);
  const own = blend(colour, pick(d, ['#7d8f3e', '#2c5f63', '#4c7a3e', '#24483f']), 0.2);
  return [
    card({ ring: [...side(1), [x, y + high], ...side(-1).reverse()] }, green(mood, shift(own, -0.035), far, { high: high * 0.9 + y }), lift, more),
    card(skirts(0.86, 0.3, 0.12, 0.95), green(mood, blend(own, '#a9bd6a', 0.26), far, { high: high + y }), lift + 0.005, { ...more, thick: 0.004 }),
    ...(inSnow(mood) ? [card(skirts(0.9, 0.84, 0.3, 0.98), snowy(mood, far * 0.8, { high: 0.02 }), lift + 0.01, more)] : []),
  ];
}
/** A pine: a tall bare trunk that leans, and flat cushions of needles high up. */
export function pine({ d, mood }: Making, s: Stand): Card[] {
  const { x, high, colour, far, lift = 0, y = 0, wide = high * 0.42, bark = '#9a5f42' } = s;
  const lean = between(d, -0.07, 0.07) * high;
  const pad = (px: number, py: number, r: number): Outline => ({ ring: [...line(24, (t) => [kept(px - r + 2 * r * t), py + r * 0.52 * Math.sin(Math.PI * t) ** 0.6 * (0.84 + 0.16 * Math.abs(Math.sin(t * 11 + px * 9)))] as Point), ...line(7, (t) => [kept(px + r * 0.9 * (1 - 2 * t)), py - r * 0.07 * (1 + Math.sin(t * 15))] as Point)] });
  const pads = ([[-0.52, 0.6, 0.24], [0.5, 0.68, 0.26], [-0.34, 0.78, 0.3], [0.26, 0.84, 0.28], [-0.02, 0.92, 0.24]] as const).map(([a, b, r]) => [x + lean * b + a * wide * between(d, 0.8, 1.1), y + high * b * 0.97, r * wide * between(d, 0.9, 1.12)] as const);
  const more = partOf(s);
  const leafs = [pads.slice(0, 2), pads.slice(2)];
  return [
    card([strip([[x, y], [x + lean * 0.3, y + high * 0.4], [x + lean, y + high * 0.93]], high * 0.05, high * 0.018), ...pads.slice(0, 4).map(([a, b]) => strip([[x + lean * 0.62, y + (b - y) * 0.86], [(x + a) / 2 + lean * 0.3, b - high * 0.03], [a, b + high * 0.01]], high * 0.018, high * 0.008))], mood.tone(bark, far), lift, more),
    card(leafs[0].map((o) => pad(...o)), green(mood, shift(colour, -0.04), far, { high }), lift + 0.006, more), card(leafs[1].map((o) => pad(...o)), green(mood, colour, far, { high }), lift + 0.012, more),
    card(pads.map(([a, b, r]) => pad(a - r * 0.16, b + r * 0.2, r * 0.66)), inSnow(mood) ? snowy(mood, far) : green(mood, blend(colour, '#c2c572', 0.3), far, { high }), lift + 0.018, { ...more, thick: 0.004 }),
  ];
}
/** A tree without leaves; snow lies along its boughs. */
export function bare({ d, mood }: Making, s: Stand): Card[] {
  const { x, high, far, lift = 0, y = 0, bark = '#4f4048' } = s;
  const all = boughs(d, x, y, high * 0.34, Math.PI / 2 + between(d, -0.08, 0.08), high * 0.075, high > 0.4 ? 4 : 3, 0.46);
  const more = partOf(s, 0.008);
  const top = Math.max(...all.map((b) => b.to[1])) - y;
  const fit = ([a, b]: Point): Point => [a, y + (b - y) * Math.min(1, high / top)];
  return [
    card([strip([[x - high * 0.02, y], [x, y + high * 0.05]], high * 0.14, high * 0.07), ...all.map((b) => strip([fit(b.from), fit(b.to)], b.wide, b.end))], mood.bare(bark, far, { high }), lift, more),
    ...(inSnow(mood) ? [card(all.filter((b) => Math.abs(b.to[0] - b.from[0]) > Math.abs(b.to[1] - b.from[1]) * 0.35).map((b) => { const [p, q] = [fit(b.from), fit(b.to)]; const up = b.wide * 0.36 + 0.001; return strip([[p[0], p[1] + up], [q[0], q[1] + up]], b.wide * 0.42 + 0.0012, b.end * 0.36 + 0.0012); }), snowy(mood, far, { high: 0.02 }), lift + 0.006, { ...more, thick: 0.004 })] : []),
  ];
}
/** A birch: a white trunk with dark marks, and light leaves in small bunches. */
export function birch(making: Making, s: Stand): Card[] {
  const { d, mood } = making;
  const { x, high, colour, far, lift = 0, y = 0, wide = high * 0.34 } = s;
  const lean = between(d, -0.05, 0.05) * high;
  const spine = (t: number): Point => [x + lean * t * t, y + high * 0.94 * t];
  const w = high * 0.045;
  const more = partOf(s, 0.01);
  const arms = times(7, (n) => { const t = 0.36 + n * 0.085; const way = n % 2 ? 1 : -1; const from = spine(t); return { from, to: [kept(from[0] + way * wide * (0.62 - t * 0.42) * between(d, 0.85, 1.15)), from[1] + high * between(d, 0.09, 0.15)] as Point }; });
  const bunches = [...arms.map((a) => a.to), spine(0.97), spine(0.86)];
  return [
    card([strip([spine(0), spine(0.5), spine(1)], w, w * 0.3), ...arms.map(({ from, to }) => strip([from, [(from[0] + to[0]) / 2, from[1] + (to[1] - from[1]) * 0.35], to], w * 0.36, w * 0.12))], mood.bare('#efe9dc', far), lift, more),
    card(times(9, (n) => { const [a, b] = spine(0.05 + n * 0.095 + between(d, 0, 0.03)); const r = w * 0.5 * (1 - n * 0.07); const way = n % 2 ? 1 : -1; return { ring: [[a + way * r, b], [a - way * r * between(d, 0.1, 0.6), b + high * 0.006], [a + way * r, b + high * 0.017]] as Point[] }; }), mood.bare('#4a4144', far), lift + 0.0035, { ...more, thick: 0.002 }),
    ...(inSnow(mood) ? [card(arms.map(({ from, to }) => strip([[from[0], from[1] + w * 0.2], [(from[0] + to[0]) / 2, from[1] + (to[1] - from[1]) * 0.35 + w * 0.22], [to[0], to[1] + w * 0.12]], w * 0.26, w * 0.14)), snowy(mood, far), lift + 0.006, more)]
      : [card(bunches.map(([a, b]) => crown(d, a, b, wide * between(d, 0.2, 0.28), high * between(d, 0.05, 0.075), 7)), green(mood, colour, far, { high }), lift + 0.008, more), card(bunches.flatMap(([a, b]) => specks(d, a, b, wide * 0.24, high * 0.075, high * 0.032, 6)), green(mood, blend(colour, '#f0e08a', 0.45), far, { high }), lift + 0.013, { ...more, thick: 0.003 })]),
  ];
}
/** A broad old tree: roots and arms, and a crown in three greens with leaves strewn on it. */
export function oak(making: Making, s: Stand): Card[] {
  const { d, mood } = making;
  if (inSnow(mood)) return bare(making, { ...s, high: s.high * 0.94 });
  const { x, high, colour, far, lift = 0, y = 0, wide = high * 0.7, bark = '#5b4334' } = s;
  const w = high * 0.12;
  const at = (points: Point[]): Point[] => points.map(([a, b]) => [kept(x + a * w), y + b * high]);
  const more = partOf(s);
  const trunk = [{ ring: soft(at([[-1.5, 0], [-0.62, 0.07], [-0.46, 0.25], [-0.6, 0.55], [0.55, 0.55], [0.46, 0.25], [0.7, 0.07], [1.6, 0], [0.4, 0.012], [-0.3, 0.012]]), 4).ring }, strip(at([[-0.2, 0.32], [-1.2, 0.46], [-2, 0.64]]), w * 0.5), strip(at([[0.2, 0.36], [1.1, 0.48], [2.1, 0.62]]), w * 0.5)];
  const grain = [strip(at([[-0.62, 0.05], [-0.26, 0.2], [-0.32, 0.42]]), w * 0.16, w * 0.05), strip(at([[0.06, 0.03], [0.1, 0.18], [0.04, 0.34]]), w * 0.1, w * 0.04)];
  const lobes: [number, number, number, number][] = [[0, 0.75, 0.36, 0.23], [-0.27, 0.62, 0.23, 0.155], [0.27, 0.64, 0.23, 0.16], [-0.17, 0.84, 0.2, 0.13], [0.17, 0.83, 0.21, 0.13]].map(([a, b, rx, ry]) => [x + a * wide + between(d, -0.02, 0.02) * wide, y + b * high, rx * wide, ry * high]);
  return [
    card(trunk, mood.tone(bark, far), lift, more), card(grain, mood.tone(blend(bark, '#d9a878', 0.35), far), lift + 0.004, { ...more, thick: 0.003 }),
    card(lobes.slice(0, 3).map(([a, b, rx, ry]) => crown(d, a, b, rx, ry)), green(mood, shift(colour, -0.05), far, { high: high * 0.9 }), lift + 0.01, more),
    card([...lobes.slice(3), lobes[1], lobes[2]].map(([a, b, rx, ry]) => crown(d, a - rx * 0.12, b + ry * 0.12, rx * 0.84, ry * 0.8, 9)), green(mood, colour, far, { high }), lift + 0.016, more),
    card(lobes.map(([a, b, rx, ry]) => crown(d, a - rx * 0.3, b + ry * 0.34, rx * 0.5, ry * 0.46, 7)), green(mood, blend(colour, '#e4dc8a', 0.32), far, { high }), lift + 0.022, more),
    card(lobes.flatMap(([a, b, rx, ry]) => specks(d, a + rx * 0.1, b - ry * 0.1, rx * 0.85, ry * 0.8, high * 0.034, 8)), green(mood, blend(colour, '#f3eaa4', 0.5), far, { high }), lift + 0.026, { ...more, thick: 0.003 }),
  ];
}
/** A bush with its lit side. */
export const bush = ({ d, mood }: Making, spots: [x: number, y: number, r: number][], colour: string, far: number, lift: number): Card[] => [
  card(spots.map(([x, y, r]) => crown(d, x, y + r * 0.45, r, r * 0.72, 9)), green(mood, colour, far, { high: 0.16 }), lift),
  card(spots.map(([x, y, r]) => crown(d, x - r * 0.2, y + r * 0.72, r * 0.62, r * 0.4, 7)), inSnow(mood) ? snowy(mood, far) : green(mood, blend(colour, '#dfd989', 0.3), far, { high: 0.16 }), lift + 0.005),
  ...(inSnow(mood) ? [] : [card(spots.flatMap(([x, y, r]) => specks(d, x, y + r * 0.5, r * 0.85, r * 0.55, r * 0.24, 6)), green(mood, blend(colour, '#f0e6a0', 0.48), far, { high: 0.16 }), lift + 0.009, { thick: 0.003 })]),
];
/** Ferns, each a fan of leaves: the ones behind dark, the ones in front light. */
export function ferns({ d, mood }: Making, spots: [x: number, y: number, size: number][], colour: string, far: number, lift: number): Card[] {
  const fan = (angles: number[], size: number) => spots.flatMap(([x, y, s]) => angles.map((a) => fern(x, y, s * size * between(d, 0.88, 1.1), a + between(d, -0.1, 0.1), 0.42)));
  const move = sway(spots[0][0], 1, 0.008);
  return [card(fan([2.75, 2.05, 1.5, 0.95, 0.38], 1), straw(mood, shift(colour, -0.06), far, { high: 0.24 }), lift, { move }), card(fan([2.4, 1.75, 1.2, 0.66], 0.82), straw(mood, blend(colour, '#c9d27a', 0.28), far, { high: 0.24 }), lift + 0.006, { move, thick: 0.005 })];
}
/** Stones: the side in the light, and moss or snow on top. */
export function stones({ d, mood }: Making, spots: [x: number, wide: number, high: number][], colour: string, far: number, lift: number, moss = '#7d9450'): Card[] {
  const all = spots.map(([x, w, h]) => ({ x, w, h, o: boulder(d, x, w, h) }));
  const top = ({ o }: (typeof all)[number]) => o.ring;
  return [
    card(all.map(({ o }) => o), mood.bare(colour, far, { high: 0.2 }), lift, { part: 'stones' }),
    card(all.map((s): Outline => { const r = top(s); return { ring: [r[1], r[2], r[3], [s.x + s.w * 0.02, s.h * 0.66], [s.x - s.w * 0.2, s.h * 0.5]] }; }), mood.bare(blend(colour, '#f4e8d2', 0.32), far, { high: 0.2 }), lift + 0.004, { part: 'stones', thick: 0.003 }),
    card(all.map((s): Outline => { const r = top(s); return { ring: [[r[2][0] - s.w * 0.03, r[2][1] - s.h * 0.06], [r[2][0], r[2][1] + s.h * 0.03], [r[3][0], r[3][1] + s.h * 0.05], [r[4][0], r[4][1] + s.h * 0.03], [r[4][0] + s.w * 0.02, r[4][1] - s.h * 0.1], ...[0.75, 0.5, 0.25].map((t, n): Point => [r[2][0] + (r[4][0] - r[2][0]) * t, s.h * (n % 2 ? 0.8 : 0.68)])] }; }), inSnow(mood) ? snowy(mood, far) : mood.tone(moss, far, { high: 0.2 }), lift + 0.008, { part: 'stones', thick: 0.004 }),
  ];
}
/** A corner in front: dark ground behind, lighter ground before it, and long grass between. */
export function corner({ d, mood }: Making, colour: string, { high = 0.1, clear = 0.42, blade = 0.035, grass = 0.18, lift = 0, tufts = 5, far = 0 }: { high?: number; clear?: number; blade?: number; grass?: number; lift?: number; tufts?: number; far?: number } = {}): Card[] {
  const long = (count: number, size: number) => times(count, (n) => { const x = (n % 2 ? 1 : -1) * (0.88 - ((n * 0.618) % 1) * (0.84 - clear)); return blades(d, x, 0.02, size * between(d, 0.6, 1.1) * (0.45 + Math.abs(x) * 0.6), size * 0.45, 7); }).flat();
  return [
    ...(grass ? [card(long(tufts * 2, grass), straw(mood, shift(colour, -0.08), far, { high: grass }), lift, { move: sway(0, 2, 0.006), thick: 0.004 })] : []),
    card(banks(d, high * 1.35, clear + 0.1, blade), earth(mood, shift(colour, -0.05), far, { high: high * 1.4 }), lift + 0.005),
    ...(grass ? [card(long(tufts * 2, grass * 0.7), straw(mood, blend(colour, '#dcd98c', 0.24), far, { high: grass }), lift + 0.011, { move: sway(0, 1, 0.006), thick: 0.004 })] : []),
    card(banks(d, high * 0.72, clear, blade * 0.8), earth(mood, blend(colour, '#cfd07c', 0.14), far, { high }), lift + 0.017),
  ];
}
/** Flowers of one kind in a bed: their green, their petals, their hearts. */
export function flowers(d: Dice, spots: Point[], high: [number, number], r: number, kind: 'daisy' | 'tulip' | 'bell') {
  const heads = spots.map(([x, y]): [number, number, number] => [x + between(d, -0.015, 0.015), y + between(d, ...high), r * between(d, 0.85, 1.15)]);
  return {
    green: heads.flatMap(([x, y], n) => [strip([[spots[n][0], spots[n][1]], [x, y]], 0.009, 0.007), leaf(spots[n][0], spots[n][1], (y - spots[n][1]) * 0.6, 0.03, 1.1), leaf(spots[n][0], spots[n][1], (y - spots[n][1]) * 0.55, 0.03, 2.1)]),
    petals: heads.flatMap(([x, y, s]): Outline[] => kind === 'daisy' ? [{ ring: line(40, (t) => { const q = s * (0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * 7))); return [x + q * Math.cos(t * Math.PI * 2), y + q * Math.sin(t * Math.PI * 2)] as Point; }).slice(0, -1) }]
      : kind === 'tulip' ? [{ ring: ([[-0.3, -0.7], [-0.72, -0.2], [-0.66, 0.9], [-0.3, 0.35], [0, 1.05], [0.3, 0.35], [0.66, 0.9], [0.72, -0.2], [0.3, -0.7]] as Point[]).map(([a, b]) => [x + a * s, y + b * s] as const) }]
      : times(6, (k) => round(x + (k % 2 ? 0.4 : -0.4) * s * (1 - k * 0.11), y + s * (k * 0.55 - 1.6), s * (0.5 - k * 0.045)))),
    hearts: kind === 'daisy' ? heads.map(([x, y, s]) => round(x, y, s * 0.32)) : [],
  };
}
/** Those flowers as cards. Under snow there are none. */
export function bloom({ d, mood }: Making, spots: Point[], high: [number, number], r: number, kind: 'daisy' | 'tulip' | 'bell', colour: string, stalk: string, far: number, lift: number, heart = '#f0c04e'): Card[] {
  if (inSnow(mood)) return [];
  const f = flowers(d, spots, high, r, kind);
  const move = sway(0, 1, 0.005);
  return [card(f.green, mood.tone(stalk, far, { high: 0.2 }), lift, { move, thick: 0.004 }), card(f.petals, mood.bare(colour, far), lift + 0.006, { move, thick: 0.005 }), ...(f.hearts.length ? [card(f.hearts, mood.bare(heart, far), lift + 0.011, { move, thick: 0.003 })] : [])];
}
/** From a to b on either side of the page, for `count` on each. */
export const beds = (d: Dice, a: number, b: number, count: number, y = 0.02): Point[] => [-1, 1].flatMap((side) => times(count, (n): Point => [side * (a + ((b - a) * (n + between(d, 0.15, 0.85))) / count), y]));

// --- On the ground: x as on the cards, z to the front ---

const blot = (d: Dice, x: number, z: number, rx: number, rz: number): Outline => { const [p, q] = [d() * 7, d() * 7]; return { ring: line(22, (t) => { const r = 1 + 0.13 * Math.sin(t * 6 * Math.PI + p) + 0.08 * Math.sin(t * 10 * Math.PI + q); return [x + rx * r * Math.cos(t * 2 * Math.PI), z + rz * r * Math.sin(t * 2 * Math.PI)] as Point; }).slice(0, -1) }; };
/** Light that falls through leaves, or patches of another grass. `from`: how far to the back they lie. */
export const patches = (d: Dice, colour: string, count: number, size: number, from = -0.4): Flat => ({ colour, shapes: times(count, () => blot(d, between(d, -0.85, 0.85), between(d, from, 0.62), size * between(d, 0.4, 1.2), size * between(d, 0.3, 0.7))) });
/** A path that winds from the front to the back, narrower and narrower. */
export function trail(d: Dice, side: number, colour: string, wide = 0.2, to = 0): Flat {
  const [p, bend] = [between(d, 3.6, 4.6), between(d, 0.16, 0.24)];
  const mid = (t: number) => to * t + side * bend * Math.sin(t * p + 0.5) * (1 - t * 0.7);
  const half = (t: number) => wide * (0.12 + 0.88 * (1 - t) ** 1.5) * (1 + 0.06 * Math.sin(t * 31) + 0.05 * Math.sin(t * 17));
  const at = (t: number, s: number): Point => [mid(t) + (s * half(t)) / 2, 0.72 - 1.26 * t];
  return { colour, shapes: [{ ring: [...line(44, (t) => at(t, -1)), ...line(44, (t) => at(1 - t, 1))] }] };
}
/** Small things strewn about: petals, pebbles, fallen leaves. */
export const strewn = (d: Dice, colour: string, count: number, size: number, clear = 0, from = -0.45): Flat => ({ colour, shapes: times(count, () => { const [x, z, a, s] = [between(d, clear, 0.88) * (d() < 0.5 ? -1 : 1), between(d, from, 0.66), d() * 7, size * between(d, 0.6, 1.2)]; return { ring: line(7, (t) => [x + s * Math.cos(t * 2 * Math.PI) * (1 + 0.2 * Math.sin(a + t * 9)), z + s * 0.8 * Math.sin(t * 2 * Math.PI)] as Point).slice(0, -1) }; }) });
/** Flat glints on water, wide and thin. */
export const ripples = (d: Dice, colour: string, count: number, wide = 0.12, from = -0.6, to = 0.68): Flat => ({ colour, shapes: times(count, () => lens(between(d, -0.8, 0.8), between(d, from, to), wide * between(d, 0.4, 1.2), 0.0075)) });
/** The light of the sun on it, all the way to the front. */
export const lit = (d: Dice, colour: string, x: number, from = -0.6, to = 0.7): Flat => ({ colour, shapes: times(20, (n) => { const t = (n + 0.5) / 20; const w = 0.045 + 0.1 * t * between(d, 0.5, 1.2); return lens(x * (1 - t * 0.3) + between(d, -0.4, 0.4) * w, from + (to - from) * t, w, 0.009); }) });
/** Water that stands on the ground after rain. */
export const puddles = (d: Dice, mood: Mood): Flat[] => {
  const all = times(6, (n) => ({ x: (n % 2 ? 1 : -1) * between(d, 0.08, 0.7), z: -0.3 + n * 0.17, r: between(d, 0.07, 0.15) }));
  const sky = blend(mood.low, mood.top, 0.35);
  return [{ colour: shift(sky, -0.14), shapes: all.map((p) => blot(d, p.x, p.z, p.r * 1.12, p.r * 0.5)) }, { colour: sky, shapes: all.map((p) => blot(d, p.x, p.z + 0.004, p.r, p.r * 0.42)) }, { colour: shift(sky, 0.1), shapes: all.map((p) => lens(p.x - p.r * 0.2, p.z - p.r * 0.1, p.r * 0.45, 0.006)) }];
};
/** Somebody went here before: a row of steps in the snow, away to the back. */
export const steps = (d: Dice, mood: Mood): Flat[] => {
  const [side, p] = [d() < 0.5 ? -1 : 1, between(d, 2.6, 3.6)];
  const blue = blend(snowy(mood).low!, SNOW[mood.time][1], 0.4);
  return [
    { colour: blend(snowy(mood).top, SNOW[mood.time][1], 0.22), shapes: times(9, () => blot(d, between(d, -0.8, 0.8), between(d, -0.4, 0.62), between(d, 0.14, 0.3), between(d, 0.025, 0.05))) },
    { colour: blue, shapes: times(17, (n) => { const t = n / 17; const s = 0.026 * (1 - t * 0.55); const x = side * (0.14 * Math.sin(t * p) - 0.05) + (n % 2 ? s : -s) * 1.1; return { ring: line(9, (q) => [x + s * 0.8 * Math.cos(q * 2 * Math.PI), 0.64 - 1.05 * t + s * 1.7 * Math.sin(q * 2 * Math.PI)] as Point).slice(0, -1) }; }) },
  ];
};
/** The edge of the sea on a beach: water behind, wet sand before it, and foam where they meet. `from`: how near it comes. */
export function tide(d: Dice, mood: Mood, from: number, sand: string, own?: string, bend = 0): Flat[] {
  const [p, q] = [d() * 7, d() * 7];
  const edge = (off: number) => (t: number): Point => { const x = -1 + 2 * t; return [x, from + off + bend * x + 0.035 * Math.sin(x * 4.2 + p) + 0.016 * Math.sin(x * 10 + q)]; };
  const down = (off: number, colour: string): Flat => ({ colour, shapes: [{ ring: [[-1, -0.73], ...line(48, edge(off)), [1, -0.73]] }] });
  const lace = (off: number, wide: number, lobes: number): Outline => ({ ring: [...line(48, edge(off)), ...line(96, (t) => { const [x, z] = edge(off)(1 - t); return [x, z - wide * (0.45 + 0.55 * Math.abs(Math.sin(t * Math.PI * lobes + p)))] as Point; })] });
  const foam = foamy(mood).top;
  return [
    down(0.13, blend(sand, water(mood, 0.15, own), 0.16)), down(0.065, blend(sand, water(mood, 0.2, own), 0.34)), down(0, water(mood, 0.52, own, 0.04)), down(-0.07, water(mood, 0.38, own, 0.02)), down(-0.16, water(mood, 0.26, own)),
    { colour: foam, shapes: [lace(0.008, 0.034, 9), lace(-0.12, 0.018, 7)] }, { colour: blend(foam, water(mood, 0.3, own), 0.45), shapes: [lace(-0.2, 0.013, 6)] }, ripples(d, water(mood, 0.5, own, 0.06), 10, 0.1, -0.6, from - 0.2),
  ];
}
