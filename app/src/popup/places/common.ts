/** What the places are made with. */
import { between, circle, line, star, type Dice } from '../draw';
import type { Outline, Ring } from '../cut';
import type { Mood } from '../mood';
import { blend } from '../colour';
import type { Card, Layer, Setting } from '../scene';

export interface Making {
  /** For this one scene: every call gives another number from 0 to 1, and the same ones the next time. */
  d: Dice;
  mood: Mood;
  /** Somebody will stand in it: then they need something to stand on. */
  peopled?: boolean;
  /** Somebody lies in a bed, and brings it along. */
  abed?: boolean;
}
export interface Place {
  /** For whoever chooses: when is it this place? A few words. */
  when: string;
  /** Under a roof. */
  inside?: boolean;
  make: (making: Making) => Setting;
}

/** Everything is drawn between -0.93 and 0.93: beyond that is the edge of the page. */
export const HALF = 0.93;

/**
 * A fold with cards on it. `degrees`: 74 to 82, the higher the flatter. At the back the crease comes towards the reader
 * (-1) and in front it goes away from them (1): so nothing sticks out of the book when it shuts.
 */
export const sheet = (z: number, cards: Card[], degrees = z < -0.2 ? 80 : 78, way: 1 | -1 = z < -0.2 ? -1 : 1): Layer => ({ z, wing: (degrees * Math.PI) / 180, way, cards });

/** How high the sky is at x: a sheet with a round upper edge. */
const skyAt = (x: number, high: number) => high * (0.72 + 0.28 * Math.max(0, Math.sin(((x + HALF) / HALF / 2) * Math.PI)) ** 0.6);

/** The glow that makes paper this much lighter at any hour: by day it counts for little (paper.ts). */
export const bright = (mood: Mood, much: number) => much / (0.12 + 0.88 * mood.dark);

/** A moon with a bite out of it: round the outside, and back along the circle that bit. */
function sickle(x: number, y: number, r: number): Ring {
  const [far, by, bite] = [0.42 * r, 0.3, 0.84 * r]; // how far away that circle is, in which direction, and how large
  const out = Math.acos((r * r + far * far - bite * bite) / (2 * r * far));
  const back = Math.acos((bite * bite + far * far - r * r) / (2 * bite * far));
  const [u, v] = [x + far * Math.cos(by), y + far * Math.sin(by)];
  const round = (cx: number, cy: number, size: number, from: number, to: number) => (t: number): [number, number] => [cx + size * Math.cos(from + (to - from) * t), cy + size * Math.sin(from + (to - from) * t)];
  return [...line(30, round(x, y, r, by + out, by - out + 2 * Math.PI)), ...line(24, round(u, v, bite, by + Math.PI + back, by + Math.PI - back)).slice(1, -1)];
}

/** A circle whose edge was cut in scallops. */
const scalloped = (x: number, y: number, r: number, lobes: number, deep: number): Ring =>
  line(lobes * 5, (t) => { const q = r * (1 - deep + deep * Math.abs(Math.sin(t * Math.PI * lobes)) ** 0.7); return [x + q * Math.cos(t * 2 * Math.PI), y + q * Math.sin(t * 2 * Math.PI)]; }).slice(0, -1);

/** Rays round a sun: a long one, a short one. */
const rays = (x: number, y: number, inner: number, long: number, short: number, count: number): Outline[] =>
  Array.from({ length: count }, (_, n) => {
    const g = (n / count) * 2 * Math.PI + 0.1;
    const w = (Math.PI / count) * (n % 2 ? 0.42 : 0.62);
    const at = (r: number, a: number): [number, number] => [x + r * Math.cos(g + a), y + r * Math.sin(g + a)];
    return { ring: [at(inner, -w), at(n % 2 ? short : long, 0), at(inner, w)] };
  });

/** A heap of cloud: small lobes at its ends, large ones in the middle, and a belly that sags a little. */
export function heap(d: Dice, x: number, y: number, wide: number, tall = wide * 0.3, lobes = 6): Outline {
  const tops = Array.from({ length: lobes }, (_, k) => {
    const u = (k + 0.5) / lobes - 0.5;
    const r = (wide / lobes) * between(d, 0.62, 0.95);
    return { x: x + u * (wide - r), y: y + tall * (1 - (2 * u) ** 2) ** 0.8 * between(d, 0.5, 0.86) - r * 0.35, r };
  });
  const upper = line(72, (t): [number, number] => {
    const at = x + (t - 0.5) * wide;
    return [at, Math.max(y + 0.004, ...tops.map((h) => (Math.abs(at - h.x) < h.r ? h.y + Math.sqrt(h.r ** 2 - (at - h.x) ** 2) : 0)))];
  });
  const p = d() * 7;
  return { ring: [...upper, ...line(18, (t): [number, number] => [x + (0.5 - t) * wide, y - wide * (0.02 + 0.022 * Math.abs(Math.sin(t * 9 + p))) * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.02)) ** 0.5])] };
}

/** A long bank of mist with soft ends. */
export function veil(d: Dice, x: number, y: number, wide: number, tall: number): Outline {
  const [p, q] = [d() * 7, d() * 7];
  const thick = (t: number) => Math.sin(Math.PI * t) ** 0.55;
  const at = (t: number, up: number): [number, number] => [Math.max(-HALF, Math.min(HALF, x + (t - 0.5) * wide)), Math.max(0, y + up)];
  return { ring: [...line(26, (t) => at(t, tall * thick(t) * (0.55 + 0.3 * Math.sin(t * 8 + p) + 0.15 * Math.sin(t * 17 + q)))), ...line(22, (t) => at(1 - t, -tall * 0.5 * thick(t) * (0.6 + 0.4 * Math.sin(t * 10 + q)))).slice(1, -1)] };
}
/** Mist that lies between the sheets, and drifts. `y`: how high it lies. */
export const mist = ({ d, mood }: Making, y: number, lift: number, n: number, thick = 0.07): Card => ({
  shapes: [veil(d, between(d, -0.55, -0.3), y, between(d, 0.7, 0.95), thick), veil(d, between(d, 0.3, 0.55), y + between(d, -0.03, 0.03), between(d, 0.7, 0.95), thick)],
  tone: { top: blend(mood.haze, mood.time === 'night' ? '#aab4e0' : '#fffaf2', mood.time === 'night' ? 0.25 : 0.5), low: mood.haze, high: y + thick, glow: 0.1 },
  lift, thick: 0.003, part: `mist${n}`, move: { how: 'drift', far: 0.035, takes: 15 + n * 3, after: n * 6 },
});

/** Fog as a whole sheet: what stands behind it has no feet. */
export const fog = ({ d, mood }: Making, high: number, lift: number, n: number): Card => {
  const [p, q] = [d() * 7, d() * 7];
  const at = (x: number) => high * (0.78 + 0.13 * Math.sin(x * 3.1 + p) + 0.06 * Math.sin(x * 7.3 + q)) + 0.018 * Math.abs(Math.sin(x * 9 + q)) ** 0.7;
  const night = mood.time === 'night';
  return {
    shapes: [{ ring: [[-HALF, 0], ...line(70, (t): [number, number] => [HALF * (2 * t - 1), at(HALF * (2 * t - 1))]), [HALF, 0]] }],
    tone: { top: blend(mood.haze, night ? '#aab4e0' : '#fdfaf4', night ? 0.12 : 0.34), low: blend(mood.haze, night ? '#aab4e0' : '#fdfaf4', night ? 0.2 : 0.55), high, glow: 0.16 },
    lift, thick: 0.003, part: `fog${n}`,
  };
};

/** A breath of wind: a line that runs along and curls up at its end. */
function gust(x: number, y: number, long: number, r: number, wide: number, way: number): Outline {
  const path: [number, number][] = [...line(14, (t): [number, number] => [x + way * long * (t - 1), y + 0.018 * Math.sin(t * 6)]), ...line(26, (t): [number, number] => { const g = -Math.PI / 2 + t * 4.6; const q = r * (1 - t * 0.62); return [x + way * q * Math.cos(g), y + r + q * Math.sin(g) - 0.005]; }).slice(1)];
  const last = path.length - 1;
  const sides = path.map(([a, b], n) => {
    const [p, q] = [path[Math.max(0, n - 1)], path[Math.min(last, n + 1)]];
    const w = (wide * Math.sin(Math.PI * Math.min(0.97, n / last + 0.03)) ** 0.6) / 2 / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1);
    return [[a - (q[1] - p[1]) * w, b + (q[0] - p[0]) * w], [a + (q[1] - p[1]) * w, b - (q[0] - p[0]) * w]] as [[number, number], [number, number]];
  });
  return { ring: [...sides.map((s) => s[0]), ...sides.reverse().map((s) => s[1])] };
}

/** Where the sun or the moon stands, for what it shines on. */
export const sunIn = (sky: Layer): { x: number; y: number; r: number } | undefined => {
  const shine = sky.cards.find((c) => c.part === 'sun')?.shine;
  return shine && { x: shine.at[0], y: shine.at[1], r: shine.wide / 7 };
};

/** The sky at the very back, with the sun or the moon, the stars, and clouds that drift. Put more cards on it with `more` (lift 0.036 to 0.06). */
export function heaven(making: Making, { high = 1.3, clouds = making.mood.weather === 'clear' ? 2 : 4, sun = true, sunAt, more = [] }: { high?: number; clouds?: number; sun?: boolean; /** Where the sun or the moon stands, if something large is in front of its usual place. */ sunAt?: [number, number]; more?: Card[] } = {}): Layer {
  const { d } = making;
  const { time, weather } = making.mood;
  const night = time === 'night';
  const wet = weather === 'rain' || weather === 'storm';
  // Grey over an orange sky is mud: a wet evening is plum.
  const plum = wet && (time === 'dusk' || time === 'dawn');
  const mood = plum ? { ...making.mood, top: blend(making.mood.top, '#4a3c62', 0.55), low: blend(making.mood.low, '#b98a9c', 0.4) } : making.mood;
  const covered = weather !== 'clear' && weather !== 'wind';
  const ring: Ring = [[-HALF, 0], ...line(44, (t) => [HALF * (2 * t - 1), skyAt(HALF * (2 * t - 1), high)]), [HALF, 0]];
  const cards: Card[] = [{ shapes: [{ ring }], tone: { top: mood.top, low: mood.low, high: high * 0.8, glow: night ? 0.25 : 0.4 } }];
  // In front of the first sheet lie three more, each a little lower and paler, so that one looks into it. Under clouds their edges are clouds too.
  const p = d() * 7;
  for (const [n, part] of [0.85, 0.69, 0.53].entries()) {
    const edge = line(covered ? 96 : 48, (t): [number, number] => {
      const x = HALF * (2 * t - 1);
      const roll = covered ? 0.05 * Math.abs(Math.sin(x * (5.2 - n * 0.7) + p + n * 1.9)) ** 0.6 + 0.022 * Math.abs(Math.sin(x * 11 + n * 2 + p)) ** 0.7 - 0.03 : 0.016 * Math.sin(x * (3.4 + n) + p + n * 2.4) + 0.008 * Math.sin(x * 9 + n + p);
      return [x, skyAt(x, high) * part - 0.05 * (1 - Math.abs(x)) + roll];
    });
    cards.push({ shapes: [{ ring: [[-HALF, 0], ...edge, [HALF, 0]] }], tone: { top: blend(mood.top, mood.low, 0.26 + n * 0.24), low: mood.low, high: high * part, glow: night ? 0.3 : 0.42 }, lift: 0.003 + n * 0.004, thick: 0.003 });
  }
  const side = d() < 0.5 ? -1 : 1;
  const usual: [number, number] = [side * between(d, 0.24, 0.5), high * (night || time === 'day' ? between(d, 0.62, 0.7) : between(d, 0.53, 0.61))];
  const at = sunAt ?? usual;
  const r = night ? between(d, 0.095, 0.125) : between(d, 0.11, 0.145);
  if (night && !covered) {
    // The milky way, and stars of three sizes: dust, small ones, and a few with long points.
    const lean = -side * between(d, 0.3, 0.5);
    const way = (t: number): [number, number] => [-0.8 + 1.6 * t, high * 0.66 + lean * (t - 0.5) * 0.7 + 0.03 * Math.sin(t * 9)];
    const under = ([x, y]: [number, number]): [number, number] => [x, Math.min(y, skyAt(x, high) - 0.05)];
    const milk = (wide: number, q: number): Outline => ({ ring: [...line(30, (t) => { const [x, y] = way(t); return under([x, y + wide * Math.sin(Math.PI * t) ** 0.5 * (0.7 + 0.3 * Math.sin(t * 21 + q))]); }), ...line(30, (t) => { const [x, y] = way(1 - t); return under([x, y - wide * Math.sin(Math.PI * t) ** 0.5 * (0.7 + 0.3 * Math.sin(t * 17 + q))]); }).slice(1, -1)] });
    cards.push({ shapes: [milk(0.105, p)], tone: { top: blend(mood.top, mood.low, 0.42), glow: 0.32 }, lift: 0.0135, thick: 0.002 }, { shapes: [milk(0.05, p + 2)], tone: { top: blend(mood.top, mood.low, 0.62), glow: 0.36 }, lift: 0.016, thick: 0.002 });
    const free = ([x, y]: [number, number], s: number) => Math.hypot(x - at[0], y - at[1]) > r * 2.2 + s && y < skyAt(x, high) - 0.035 - s;
    const some = (count: number, small: number, large: number, make: (x: number, y: number, s: number) => Ring, near = false): Outline[] =>
      Array.from({ length: count }, (_, n) => {
        const s = between(d, small, large);
        const [x, y] = near ? way(d()) : [between(d, -0.87, 0.87), between(d, 0.36, 0.95) * high];
        const spot: [number, number] = [x, near ? y + between(d, -1, 1) * 0.08 : y];
        return free(spot, s) && (n || s) ? { ring: make(...spot, s) } : undefined;
      }).filter((o) => o !== undefined);
    cards.push(
      { shapes: [...some(46, 0.0028, 0.005, (x, y, s) => circle(x, y, s, 6), true), ...some(50, 0.003, 0.0055, (x, y, s) => circle(x, y, s, 6))], tone: { top: '#dfe4ff', glow: 1.1 }, lift: 0.019, thick: 0.0015 },
      { shapes: some(34, 0.008, 0.015, (x, y, s) => star(x, y, s, 4, 0.36)), tone: { top: '#ffeebc', glow: 1.5 }, lift: 0.02, thick: 0.002 },
      { shapes: some(8, 0.024, 0.036, (x, y, s) => star(x, y, s, 8, 0.3).map(([a, b], n) => (n % 4 === 2 ? [x + (a - x) * 0.5, y + (b - y) * 0.5] : [a, b]) as [number, number])), tone: { top: '#fff6da', glow: 1.7 }, lift: 0.022, thick: 0.003 },
    );
  }
  if (sun && !wet) {
    const dim = weather === 'fog' || weather === 'snow' || weather === 'cloudy';
    const [glow, part] = [night ? 0.5 : 0.9, 'sun'];
    const air = blend(mood.top, mood.low, 0.6);
    const halo = (much: number) => ({ top: blend(air, mood.sun, much), glow: night ? 0.42 : 0.5 });
    const shine = { at, wide: r * 7, much: night ? 0.3 : 0.4, colour: mood.sun };
    const ringed = (size: number, lobes: number, much: number, lift: number): Card => ({ shapes: [{ ring: lobes ? scalloped(...at, r * size, lobes, 0.07) : circle(...at, r * size, 48) }], tone: halo(much), lift, thick: 0.003, part });
    const crescent = night && d() < 0.4;
    // Round the sun lie rings of paper, each a little lighter; by day it has rays as well.
    if (time === 'day' && !dim) cards.push({ ...ringed(2.05, 28, 0.2, 0.0165), shine }, { shapes: rays(...at, r * 1.1, r * 1.86, r * 1.5, 28), tone: halo(0.55), lift: 0.021, thick: 0.003, part }, ringed(1.24, 0, 0.72, 0.0255));
    else if (night) cards.push({ ...ringed(1.95, 0, 0.1, 0.0235), shine }, ringed(1.45, 0, 0.2, 0.027));
    else cards.push({ ...ringed(2.3, dim ? 0 : 34, 0.18, 0.0165), shine }, ringed(1.78, dim ? 0 : 26, 0.36, 0.021), ringed(1.34, 0, 0.6, 0.0255));
    cards.push({ shapes: [{ ring: crescent ? sickle(...at, r) : circle(...at, r, 44) }], tone: { top: night ? blend(mood.sun, '#a8977c', 0.3) : dim ? blend(mood.sun, mood.low, 0.3) : mood.sun, glow }, lift: 0.031, part });
    // The seas of the moon.
    if (night && !crescent) cards.push({ shapes: [[-0.34, 0.3, 0.26], [0.22, 0.44, 0.15], [0.36, -0.06, 0.2], [-0.12, -0.3, 0.3], [-0.6, -0.16, 0.12], [0.3, -0.52, 0.12]].map(([a, b, s]) => ({ ring: circle(at[0] + a * r, at[1] + b * r, s * r, 16, 0.9) })), tone: { top: blend(blend(mood.sun, '#a8977c', 0.62), mood.top, 0.16), glow: 0.3 }, lift: 0.034, thick: 0.002, part });
  }
  if (weather === 'storm') {
    const [x, y] = [-side * between(d, 0.14, 0.3), high * 0.55];
    const bolt: [number, number][] = [[0.02, 0], [-0.075, -0.2], [-0.016, -0.185], [-0.085, -0.37], [-0.034, -0.355], [-0.1, -0.56], [0.036, -0.3], [-0.012, -0.315], [0.062, -0.13], [0.012, -0.145], [0.085, 0]];
    cards.push({ shapes: [{ ring: bolt.map(([a, b]) => [x + a * 1.35, y + b * 0.95] as const) }], tone: { top: '#fff3c4', glow: 1.5 }, lift: 0.1, thick: 0.003, part: 'bolt', shine: { at: [x, y - 0.2], wide: 1.1, much: 0.55, colour: '#dfe6ff' } });
  }
  const pale = night ? blend(mood.haze, '#dfe2ff', 0.16) : '#fffaf0';
  const heavy = wet ? (weather === 'storm' ? 0.62 : 0.46) : covered ? (weather === 'cloudy' ? 0.22 : 0.08) : 0;
  const lead = night ? '#1c2444' : plum ? '#55465f' : '#5d6b76';
  const clear = bright(mood, night ? 0.12 : wet ? 0.05 : 0.17);
  for (let n = 0; n < (weather === 'fog' ? Math.min(1, clouds) : clouds + (wet ? 2 : 0)); n++) {
    const wide = wet ? between(d, 0.62, 0.84) : between(d, 0.36, 0.62);
    const way = n % 2 ? side : -side;
    const x = Math.max(wet ? between(d, 0.32, 0.5) : between(d, 0.16, 0.58), wide / 2 + 0.03) * way; // not over the crease, that would cut it in two
    const roof = skyAt(Math.min(HALF, Math.abs(x) + wide / 2), high) - wide * (wet ? 0.28 : 0.32);
    let y = Math.min(high * (wet ? 0.66 - 0.095 * Math.floor(n / 2) + between(d, -0.02, 0.02) : between(d, covered ? 0.52 : 0.46, 0.74)), roof);
    // It may lie over the foot of the sun, never over its face.
    if (sun && !wet && Math.abs(x - at[0]) < wide / 2 + r && y < at[1] + r * 2.3 && y + wide * 0.36 > at[1] - r * 0.5) y = at[1] - r * 0.55 - wide * 0.3;
    // What hangs lower is lighter.
    const body = blend(blend(pale, mood.low, between(d, 0.06, 0.22)), lead, heavy - (wet ? 0.13 * Math.floor(n / 2) : 0));
    const [lift, part, move] = [0.068 + n * 0.022, `cloud${n}`, { how: 'drift', far: 0.03, takes: 13 + n * 4, after: n * 5 } as const];
    // Three sheets: the one behind is in the shade, the one in front catches the light.
    cards.push(
      { shapes: [heap(d, x + way * wide * 0.06, y + wide * 0.035, wide * 0.84, wide * 0.33, 5)], tone: { top: blend(body, mood.top, 0.3), glow: clear * 0.7 }, lift: lift - 0.007, thick: 0.004, part, move },
      { shapes: [heap(d, x, y, wide, wide * 0.24, 7)], tone: { top: body, low: blend(body, mood.top, 0.2), high: y + wide * 0.2, glow: clear }, lift, thick: 0.004, part, move },
      { shapes: [heap(d, x - way * wide * 0.12, y - wide * 0.004, wide * 0.56, wide * 0.12, 5)], tone: { top: blend(body, night ? '#c9d0ff' : '#ffffff', wet ? 0.14 : 0.42), glow: clear * 1.2 }, lift: lift + 0.007, thick: 0.004, part, move },
    );
    // Far away it is raining already: thin strips under the cloud.
    if (wet && n < 2) cards.push({ shapes: Array.from({ length: 13 }, (_, k) => { const [a, long] = [x + (k / 12 - 0.5) * wide * 0.8, between(d, 0.2, 0.36)]; return { ring: [[a, y], [a + 0.009, y], [a - 0.055 * (long / 0.3), y - long]] as [number, number][] }; }), tone: { top: blend(body, night ? '#8f9cc8' : '#f4f6f4', 0.5), glow: 0.12 }, lift: 0.05 + n * 0.004, thick: 0.002, part, move });
  }
  if (weather === 'wind') for (let n = 0; n < 3; n++) cards.push({ shapes: [gust(((n % 2 ? 1 : -1) * between(d, 0.42, 0.62)) * side, high * (0.44 + n * 0.1), between(d, 0.24, 0.32), between(d, 0.034, 0.05), 0.012, side)], tone: { top: blend(pale, mood.low, 0.15), glow: 0.14 }, lift: 0.062 + n * 0.02, thick: 0.003, part: `gust${n}`, move: { how: 'drift', far: 0.05, takes: 5 + n, after: n * 2 } });
  // Out of the fog only the tops of the far land come.
  if (weather === 'fog') cards.push(fog(making, 0.5, 0.034, 7), fog(making, 0.26, 0.062, 8));
  return sheet(-0.6, [...cards, ...more], 80);
}
