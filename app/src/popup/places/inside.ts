/** Rooms: a wall with windows you can see through, furniture against it, wings as in a theatre, and a floor to stand on. */
import { blend, shift } from '../colour';
import type { Outline, Ring } from '../cut';
import { arch, between, box, circle, cloud, hills, land, line, star, type Dice } from '../draw';
import type { Card, Row, Scene, Setting, Rug } from '../scene';
import { HALF, sheet, type Making, type Place } from './common';

type Point = readonly [number, number];
type Shape = Ring | Outline;
type High = (x: number) => number;
/** Left, foot, right, top. */
type Rect = [number, number, number, number];

// ---- The scissors: shapes that rooms are full of ----

const many = <T>(count: number, make: (n: number, t: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n, count > 1 ? n / (count - 1) : 0.5));
const pick = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];
const rect = (l: number, b: number, r: number, t: number): Ring => [[l, b], [r, b], [r, t], [l, t]];
const mirror = (ring: Ring): Ring => ring.map(([x, y]) => [-x, y] as const);
const both = (rings: Ring[]): Ring[] => [...rings, ...rings.map(mirror)];
const moved = (ring: Ring, x: number, y: number, size = 1, flip = 1): Ring => ring.map(([a, b]) => [x + a * size * flip, y + b * size] as const);

/** A flowing line through these points. */
function flow(points: readonly Point[], steps = 5, closed = false): Point[] {
  const n = points.length;
  const p = (k: number) => (closed ? points[(k + n) % n] : points[Math.min(n - 1, Math.max(0, k))]);
  const out: Point[] = [];
  for (let k = 0; k < (closed ? n : n - 1); k++)
    for (let s = 0; s < steps; s++) {
      const [a, b, c, e, t] = [p(k - 1), p(k), p(k + 1), p(k + 2), s / steps];
      const at = (i: 0 | 1) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - e[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + e[i]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  return closed ? out : [...out, points[n - 1]];
}
const soft = (points: readonly Point[], steps = 5): Ring => flow(points, steps, true);
/** As if it came from a lathe: only the right side is given, from the foot up, as [how far out, how high]. */
const turned = (x: number, y: number, side: readonly Point[], size = 1, round = 0): Ring => {
  const right = round ? flow(side, round) : side;
  return [...right.map(([a, b]) => [x + a * size, y + b * size] as const), ...[...right].reverse().map(([a, b]) => [x - a * size, y + b * size] as const)];
};
/** A line as paper: string, wire, a branch. It may run out thin. */
function ribbon(points: readonly Point[], wide: number, end = wide): Ring {
  const side = (s: number) =>
    points.map(([x, y], n) => {
      const [a, b] = [points[Math.max(0, n - 1)], points[Math.min(points.length - 1, n + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const w = (s * (wide + (end - wide) * (n / (points.length - 1)))) / 2;
      return [x - ((b[1] - a[1]) / long) * w, y + ((b[0] - a[0]) / long) * w] as const;
    });
  return [...side(1), ...side(-1).reverse()];
}
const bounds = (ring: Ring): Rect => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];
const grown = (ring: Ring, by: number): Ring => {
  const [l, b, r, t] = bounds(ring);
  const [x, y] = [(l + r) / 2, (b + t) / 2];
  return ring.map(([a, c]) => [x + (a - x) * (1 + (2 * by) / (r - l)), y + (c - y) * (1 + (2 * by) / (t - b))] as const);
};
/** What of it lies inside this box. */
function within(ring: Ring, [l, b, r, t]: Rect): Ring {
  let out: Point[] = [...ring];
  for (const [i, edge, way] of [[0, l, 1], [0, r, -1], [1, b, 1], [1, t, -1]] as const)
    out = out.flatMap((p, n) => {
      const q = out[(n + 1) % out.length];
      const [a, c] = [(p[i] - edge) * way, (q[i] - edge) * way];
      const kept: Point[] = a >= 0 ? [p] : [];
      if (a >= 0 !== c >= 0) kept.push([p[0] + ((q[0] - p[0]) * a) / (a - c), p[1] + ((q[1] - p[1]) * a) / (a - c)]);
      return kept;
    });
  return out;
}
/** A frame round this hole, with bars across it. */
function frame(ring: Ring, across = 2, up = 3, bar = 0.012, rim = 0.022): Outline {
  const [l, b, r, t] = bounds(ring);
  const [w, h] = [(r - l) / across, (t - b) / up];
  const holes = many(across * up, (n) => {
    const [x, y] = [l + (n % across) * w, b + Math.floor(n / across) * h];
    return within(ring, [x + (n % across ? bar / 2 : 0.001), y + (n >= across ? bar / 2 : 0.001), x + w - bar / 2, y + h - bar / 2]);
  });
  return { ring: grown(ring, rim), holes: holes.filter((hole) => hole.length > 2) };
}
/** A pointed arch, as in a church. */
const pointed = (x: number, y: number, wide: number, high: number, steps = 9): Ring => {
  const w = wide / 2;
  const spring = high - wide * 0.86;
  const side = line(steps, (t) => [w - wide * (1 - Math.cos((t * Math.PI) / 3)), spring + wide * Math.sin((t * Math.PI) / 3)] as [number, number]);
  return turned(x, y, [[w, 0], ...side.slice(0, -1), [0.0005, high]]);
};
/** What stays of these boxes when the windows are cut out. */
const around = (boxes: Rect[], holes: readonly Ring[]): Ring[] =>
  holes.map(bounds).reduce(
    (all, [l, b, r, t]) =>
      all.flatMap((a): Rect[] =>
        a[0] >= r || a[2] <= l || a[1] >= t || a[3] <= b ? [a] : ([[a[0], a[1], a[2], b], [a[0], t, a[2], a[3]], [a[0], Math.max(b, a[1]), l, Math.min(t, a[3])], [r, Math.max(b, a[1]), a[2], Math.min(t, a[3])]] as Rect[]).filter((c) => c[2] - c[0] > 0.004 && c[3] - c[1] > 0.004)),
    boxes,
  ).map((a) => rect(...a));

/** A strip that follows the top of the wall. */
const band = (high: High, from: number, to: number, half = HALF): Ring => [...line(48, (t) => [-half + 2 * half * t, high(-half + 2 * half * t) + from] as [number, number]), ...line(48, (t) => [half - 2 * half * t, high(half - 2 * half * t) + to] as [number, number])];
/** A wall with a way through it, right down to the floor: the way is given as the ring of an arch. */
const gate = (high: High, way: Ring, half = HALF): Ring => {
  const [first, second, ...rest] = way; // left foot, right foot, then up and over
  return [[-half, 0], ...line(48, (t) => [-half + 2 * half * t, high(-half + 2 * half * t)] as [number, number]), [half, 0], second, ...rest, first];
};
/** The lower edge of a cloth or a carpet, in bows. */
const bows = (l: number, r: number, y: number, top: number, count: number, drop: number): Ring => [[r, top], [l, top], ...line(count * 6, (t) => [l + (r - l) * t, y - drop * Math.abs(Math.sin(t * count * Math.PI))] as [number, number])];
/** A curtain that is tied back. `wide` is negative for the one on the right. */
function curtain(x: number, wide: number, low: number, top: number): { cloth: Ring; folds: Ring[] } {
  const h = top - low;
  const inner = flow([[x + wide, top], [x + wide * 0.9, top - h * 0.3], [x + wide * 0.34, low + h * 0.36], [x + wide * 0.5, low + h * 0.18], [x + wide * 0.56, low]], 6);
  return { cloth: [[x, low], [x, top], ...inner], folds: [0.3, 0.55, 0.8].map((s) => ribbon(inner.map(([a, b]) => [x + (a - x) * s, b] as const), 0.008, 0.012)) };
}
const flame = (x: number, y: number, high: number, lean = 0): Ring => soft([[x, y], [x + high * 0.24, y + high * 0.2], [x + high * 0.2, y + high * 0.48], [x + (0.04 + lean) * high, y + high], [x - high * 0.14, y + high * 0.56], [x - high * 0.25, y + high * 0.24]], 4);
const leaf = (x: number, y: number, long: number, way: number, wide = 0.16): Ring => {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return flow([[0, 0], [0.35, wide], [0.75, wide * 0.7], [1, 0], [0.75, -wide * 0.5], [0.35, -wide * 0.7]], 3, true).map(([a, b]) => [x + (a * c - b * s) * long, y + (a * s + b * c) * long] as const);
};

/** Stones round an arch, like the hours round a clock. */
const arched = (ring: Ring, r: number, wide: number, count: number): Ring[] => {
  const top = bounds(ring)[3] - r;
  return many(count, (_, t) => {
    const [a, half] = [t * Math.PI, (Math.PI / count) * 0.4];
    const at = (angle: number, out: number): Point => [out * Math.cos(angle), top + out * Math.sin(angle)];
    return [at(a - half, r + 0.004), at(a - half, r + wide), at(a + half, r + wide), at(a + half, r + 0.004)];
  });
};
/** Some of the stones of a wall, beside and over the way through. */
const blocksAround = (d: Dice, way: Ring): Ring[] => {
  const boxes: Rect[] = [];
  for (let n = 0; n < 12; n++) for (let m = 0; m < 11; m++) {
    const x = -0.92 + m * 0.168 + (n % 2) * 0.08;
    if (x < 0.76 && n * 0.084 + 0.08 < 1.08 - 0.3 * Math.max(Math.abs(x), Math.abs(x + 0.16)) ** 2 && d() < 0.6) boxes.push([x, n * 0.084 + 0.006, x + 0.16, n * 0.084 + 0.08]);
  }
  return around(boxes, [grown(way, 0.012)]);
};
/** Every other strip of the cloth of a tent, from the ground to where it hangs from the pole. */
const strips = (high: High, way: Ring, count = 13): Ring[] =>
  many(count, (n) => n).filter((n) => n % 2).flatMap((n) => {
    const [a, b] = [n, n + 1].map((m) => -1 + (2 * m) / count);
    // Slanting lines that all go to the top of the pole; what is in the way of the door is left out.
    const edge = (u: number, t: number): Point => { const x = u * HALF * (1 - t * 0.93); return [x, Math.min(high(x) - 0.012, 0.01 + t * (high(0) - 0.02))]; };
    const ring: Ring = [...line(16, (t) => edge(a, t) as [number, number]), ...line(16, (t) => edge(b, 1 - t) as [number, number])];
    const [l, , r, t] = bounds(way);
    return bounds(ring)[0] < r && bounds(ring)[2] > l && Math.abs(a + b) / 2 < 0.45 ? [within(ring, [-HALF, t + 0.02, HALF, 2])] : [ring];
  }).filter((r) => r.length > 2);

/** What is high stands flatter, or its corners would stick out of the book when it shuts. */
const stand = (z: number, cards: Card[]) => sheet(z, cards, z < -0.2 ? 83 : 79);

// ---- What every room is made with ----

const tools = (making: Making) => {
  const { d, mood } = making;
  const lit = mood.dark > 0.3;
  const card = (colour: string, shapes: readonly Shape[], lift: number, far = 0, more: Partial<Card> & { high?: number } = {}): Card => {
    const { high = 0.5, ...rest } = more;
    return { shapes: shapes.map((s) => ('ring' in s ? s : { ring: s })), tone: mood.tone(colour, far, { high }), lift, ...rest };
  };
  /** Something that burns when it is dark; `at` is where it shines, how wide and how much. */
  const glows = (colour: string, shapes: readonly Shape[], lift: number, at?: [number, number, number, number?, string?], more: Partial<Card> & { always?: boolean } = {}): Card => {
    const { always, ...rest } = more;
    const burns = lit || always;
    return { ...card(colour, shapes, lift), ...(burns && { tone: { top: colour, glow: 1.1 } }), ...(burns && at && { shine: { at: [at[0], at[1]], wide: at[2], much: at[3] ?? 0.45, colour: at[4] ?? '#ffbf6b' } }), thick: 0.005, ...rest };
  };
  /** The world behind the windows. `sun`: where one can see it. */
  const outside = ({ sun, high = 0.98, half = 0.9, land: lands = 'hills', from = 0.3 }: { sun: Point[]; high?: number; half?: number; land?: 'hills' | 'town' | 'none'; from?: number }): Card[] => {
    const night = mood.time === 'night';
    const covered = !['clear', 'wind'].includes(mood.weather);
    const cards: Card[] = [{ shapes: [{ ring: rect(-half, 0, half, high) }], tone: { top: mood.top, low: mood.low, high: high * 0.95, glow: night ? 0.35 : 0.9 } }];
    /** Out there it is as light as the day: the wall keeps the light of the scene off it. */
    const beyond = (colour: string, shapes: readonly Shape[], lift: number, far: number): Card => { const c = card(colour, shapes, lift, far); return { ...c, tone: { ...c.tone, glow: night ? 0.2 : 1 } }; };
    const at = pick(d, sun.map(([x, y]): Point => [x, y - 0.05])); // seen from above, what is behind the wall seems higher
    if (covered) cards.push({ ...card(blend(mood.low, mood.top, 0.45), sun.map(([x, y]) => cloud(d, x + 0.03, y - 0.02, 0.26, 4)), 0.03, 0.3), move: { how: 'drift', far: 0.02, takes: 14 } });
    else {
      if (night) cards.push({ shapes: many(70, () => ({ ring: star(between(d, -half, half) * 0.97, between(d, from + 0.1, high - 0.03), between(d, 0.005, 0.012)) })).filter((s) => Math.hypot(s.ring[0][0] - at[0], s.ring[0][1] - at[1]) > 0.09), tone: { top: '#fff0c0', glow: 1.6 }, lift: 0.008, thick: 0.002 });
      const sunny = night ? mood.sun : blend(mood.sun, '#ffb42e', 0.7); // so nobody takes the sun for the moon
      cards.push({ shapes: [{ ring: circle(...at, night ? 0.052 : 0.06, 30) }], tone: { top: sunny, glow: 1.4 }, lift: 0.014, part: 'sun', shine: { at: [at[0], at[1]], wide: 0.5, much: 0.5, colour: sunny } });
    }
    if (lands === 'hills') cards.push(beyond('#54786a', [hills(d, half, from + 0.02, from + 0.13, 2.4)], 0.02, 0.6), beyond('#3f6350', [hills(d, half, from - 0.04, from + 0.07, 3.4)], 0.036, 0.3));
    if (lands === 'town') {
      const roofs: Shape[] = [];
      const lights: Ring[] = [];
      for (let x = -half; x < half - 0.1; ) {
        const [w, h] = [between(d, 0.07, 0.13), from + between(d, 0.03, 0.2)];
        roofs.push(d() < 0.5 ? [[x, 0], [x + w, 0], [x + w, h], [x + w / 2, h + w * 0.45], [x, h]] : rect(x, 0, x + w, h));
        for (let y = h - 0.035; y > from - 0.1; y -= 0.036) for (const s of [0.28, 0.66]) if (d() < 0.5) lights.push(box(x + w * s, y, 0.014, 0.018));
        x += w + 0.004;
      }
      cards.push(beyond('#46536b', roofs, 0.02, 0.45), { shapes: lights.map((ring) => ({ ring })), tone: lit ? { top: '#ffd27a', glow: 1.3 } : mood.tone('#c9d6da', 0.5), lift: 0.03, thick: 0.002 });
    }
    if (mood.weather === 'rain' || mood.weather === 'storm') cards.push({ ...card('#dbe8ee', many(80, () => { const [x, y] = [between(d, -half + 0.05, half - 0.05), between(d, from, high - 0.08)]; return [[x, y], [x + 0.004, y], [x + 0.022, y + 0.06], [x + 0.018, y + 0.06]] as Ring; }), 0.05), thick: 0.002 });
    if (mood.weather === 'snow') cards.push({ ...card('#fbfaf4', many(90, () => circle(between(d, -half + 0.03, half - 0.03), between(d, from, high - 0.03), between(d, 0.005, 0.01), 7)), 0.05), thick: 0.002, move: { how: 'bob', far: 0.02, takes: 5 } });
    return cards;
  };
  /** The wall itself, with real holes for the windows and a pattern in a second tone. */
  const wall = ({ high, colour, second = shift(colour, 0.045), holes = [], pattern = 'stripes', from = 0, far = 0.16, edge }: { high: number | High; colour: string; second?: string; holes?: Ring[]; pattern?: 'stripes' | 'planks' | 'blocks' | 'tiles' | 'dots' | 'none'; from?: number; far?: number; edge?: string }): Card[] => {
    const top: High = typeof high === 'number' ? () => high : high;
    const flat = typeof high === 'number';
    const most = Math.max(...line(20, (t) => [0, top(-HALF + 2 * HALF * t)]).map((p) => p[1]));
    const shapes: Ring[] = [];
    if (pattern === 'stripes' || pattern === 'planks') {
      const [step, w] = pattern === 'stripes' ? [0.075, 0.036] : [0.092, 0.084];
      const boxes: Rect[] = [];
      for (let x = -HALF + 0.012; x < HALF - 0.03; x += step) boxes.push([x, from, Math.min(HALF - 0.008, x + w), Math.min(top(x), top(x + w)) - 0.012]);
      shapes.push(...around(boxes, holes));
    } else if (pattern === 'blocks' || pattern === 'tiles') {
      const [w, h, gap] = pattern === 'blocks' ? [0.17, 0.082, 0.008] : [0.062, 0.062, 0.005];
      const boxes: Rect[] = [];
      for (let y = from, n = 0; y < most; y += h, n++)
        for (let x = -HALF - (n % 2 && pattern === 'blocks' ? w / 2 : 0); x < HALF; x += w) {
          const b: Rect = [Math.max(-HALF + 0.008, x), y, Math.min(HALF - 0.008, x + w - gap), y + h - gap];
          if (b[2] - b[0] > 0.02 && b[3] < Math.min(top(b[0]), top(b[2])) - 0.01 && (pattern === 'tiles' || d() < 0.62)) boxes.push(b);
        }
      shapes.push(...around(boxes, holes));
    } else if (pattern === 'dots')
      for (let y = from + 0.05, n = 0; y < most - 0.05; y += 0.085, n++)
        for (let x = -0.88 + (n % 2) * 0.055; x < 0.9; x += 0.11) if (holes.map(bounds).every(([l, b, r, t]) => x < l - 0.02 || x > r + 0.02 || y < b - 0.02 || y > t + 0.02) && y < top(x) - 0.04) shapes.push(star(x, y, 0.017, 4, 0.45));
    return [
      { shapes: [flat ? { ring: rect(-HALF, 0, HALF, most), holes } : { ...land(HALF, top), holes }], tone: mood.tone(colour, far, { high: 0.9 }) },
      ...(shapes.length ? [{ ...card(second, shapes, 0.003, far, { high: 0.9 }), thick: 0.0062 }] : []),
      ...(edge ? [card(edge, [band(top, -0.05, 0.014)], 0.02, far * 0.6, { high: 2 }), card(shift(edge, -0.06), [band(top, -0.07, -0.045)], 0.012, far * 0.6, { high: 2 })] : []),
    ];
  };
  /** Wood along the foot of the wall, with panels cut into it. */
  const panelling = (high: number, colour: string, count = 11, far = 0.1): Card[] => {
    const w = (HALF * 2) / count;
    return [
      card(shift(colour, -0.05), [rect(-HALF, 0, HALF, high)], 0.01, far),
      card(colour, [{ ring: rect(-HALF, 0, HALF, high), holes: many(count, (n) => rect(-HALF + n * w + 0.024, 0.05, -HALF + (n + 1) * w - 0.024, high - 0.035)) }, rect(-HALF, high - 0.012, HALF, high + 0.012)], 0.018, far),
    ];
  };
  /** Pictures on the wall, all in one kind of frame: at, how wide, how high. */
  const pictures = (all: [number, number, number, number][], colour: string, lift: number, canvas = '#d9c9a0'): Card[] => [
    card(canvas, all.map(([x, y, w, h]) => box(x, y, w, h)), lift, 0.12),
    card('#5a5a4a', all.map(([x, y, w, h]) => (h > w ? turned(x, y + 0.004, [[w * 0.4, 0], [w * 0.36, h * 0.26], [w * 0.12, h * 0.38], [w * 0.2, h * 0.52], [w * 0.19, h * 0.7], [0.001, h * 0.82]], 1, 3) : moved(hills(d, w * 0.48, h * 0.2, h * 0.62, 6).ring, x, y + 0.004))), lift + 0.006, 0.15),
    card(colour, all.map(([x, y, w, h]) => ({ ring: box(x, y - 0.018, w + 0.036, h + 0.036), holes: [box(x, y + 0.004, w - 0.008, h - 0.008)] })), lift + 0.014, 0.06),
  ];
  /** A fire that always burns: two sheets of flames that sway against each other. */
  const fire = (x: number, y: number, wide: number, high: number, lift: number): Card[] => {
    const row = (count: number, tall: number): Ring[] => many(count, (n, t) => flame(x + (t - 0.5) * wide * (count > 1 ? 0.72 : 0), y, high * tall * (1 - Math.abs(t - 0.5) * 0.9) * between(d, 0.85, 1.1), n % 2 ? 0.1 : -0.1));
    return [
      glows('#e2521f', row(4, 1), lift, [x, y + high * 0.45, wide * 3, 0.3, '#ff7a30'], { always: true, tone: { top: '#cf3f14', low: '#e8741f', high: y + high, glow: 0.55 }, part: 'fire', move: { how: 'rock', far: 0.06, takes: 1.3, about: [x, y] } }),
      glows('#ffb02e', row(3, 0.62), lift + 0.008, undefined, { always: true, tone: { top: '#f39a1e', glow: 0.7 }, part: 'fire', move: { how: 'rock', far: 0.08, takes: 0.9, about: [x, y], after: 0.4 } }),
    ];
  };
  /** Candles, all on one card: at and how high. */
  const candles = (all: [number, number, number][], lift: number, wide = 0.35, much = 0.5): Card[] => [
    card('#f3e6c8', all.map(([x, y, h]) => box(x, y, 0.014, h)), lift),
    glows('#ffd37a', all.map(([x, y, h]) => flame(x, y + h + 0.002, 0.034)), lift + 0.004, [all.reduce((sum, c) => sum + c[0], 0) / all.length, all[0][1] + all[0][2] + 0.02, wide, much], { always: true, part: 'candle' }),
  ];
  const drapes = (x: number, wide: number, low: number, top: number, colour: string, lift: number, far = 0.05): Card[] => {
    const all = [curtain(x - wide / 2, wide * 0.36, low, top), curtain(x + wide / 2, -wide * 0.36, low, top)];
    return [card(colour, all.map((c) => c.cloth), lift, far), card(shift(colour, -0.07), all.flatMap((c) => c.folds), lift + 0.004, far)];
  };
  /** Bookcases full of books, all on the same few cards: left, foot, right, top, and how many shelves. */
  const books = (cases: [number, number, number, number, number][], lift: number, wood: string, far = 0.08, colours = ['#a8402f', '#2f5f73', '#c99a45', '#58734c']): Card[] => {
    const all: Ring[][] = colours.map(() => []);
    for (const [l, y, r, top, shelves] of cases) for (let s = 0, h = (top - y) / shelves; s < shelves; s++)
      for (let x = l + 0.02; x < r - 0.034; ) {
        const w = between(d, 0.014, 0.027);
        const tall = h * between(d, 0.52, 0.8);
        if (d() < 0.06) x += between(d, 0.01, 0.03); // a gap: somebody is reading it
        else all[Math.floor(d() * colours.length)].push(rect(x, y + s * h + 0.012, x + w - 0.0025, y + s * h + 0.012 + tall));
        x += w;
      }
    return [
      card(shift(wood, -0.12), cases.map(([l, y, r, top]) => rect(l, y, r, top)), lift, far),
      ...all.map((shapes, n) => card(colours[n], shapes, lift + 0.008 + n * 0.002, far)),
      card(wood, cases.flatMap(([l, y, r, top, shelves]) => { const h = (top - y) / shelves; return [{ ring: rect(l - 0.012, y, r + 0.012, top + 0.02), holes: many(shelves, (s) => rect(l + 0.014, y + s * h + 0.012, r - 0.014, y + (s + 1) * h - 0.004)) }, rect(l - 0.024, top + 0.018, r + 0.024, top + 0.04)]; }), lift + 0.022, far),
    ];
  };
  /** A lamp on a chain, or on a foot: the shade shines. */
  const shade = (x: number, y: number, wide: number, colour: string, lift: number, shine = 0.6): Card => glows(colour, [turned(x, y, [[wide / 2, 0], [wide * 0.24, wide * 0.56]])], lift, [x, y, shine]);
  const plant = (x: number, y: number, size: number, lift: number, pot = '#b0603c'): Card[] => [
    card('#3f6f4a', many(9, (_, t) => leaf(x, y + size * 0.3, size * between(d, 0.55, 0.8), Math.PI * (0.04 + 0.92 * t))), lift, 0, { move: { how: 'rock', far: 0.02, takes: 5, about: [x, y] }, part: `plant${x}` }),
    card(pot, [turned(x, y, [[size * 0.13, 0], [size * 0.18, size * 0.27], [size * 0.21, size * 0.27], [size * 0.21, size * 0.33]])], lift + 0.01, 0, { part: `plant${x}` }),
  ];
  /** An armchair, from the front. */
  const armchair = (x: number, size: number, colour: string, lift: number): Card[] => {
    const at = (shape: Ring) => moved(shape, x, 0, size);
    return [
      card(shift(colour, -0.06), [at(soft([[-0.36, 0.1], [-0.4, 0.6], [-0.3, 0.98], [0, 1.06], [0.3, 0.98], [0.4, 0.6], [0.36, 0.1]]))], lift, 0, { part: 'chair' }),
      card(colour, [at(rect(-0.36, 0.1, 0.36, 0.32)), ...[-1, 1].map((s) => at(soft([[s * 0.32, 0.1], [s * 0.3, 0.5], [s * 0.4, 0.6], [s * 0.52, 0.5], [s * 0.5, 0.1]])))], lift + 0.022, 0, { part: 'chair' }),
      card(shift(colour, 0.06), [at(soft([[-0.29, 0.31], [-0.28, 0.42], [0, 0.45], [0.28, 0.42], [0.29, 0.31]]))], lift + 0.014, 0, { part: 'chair' }),
      card('#4a2e20', [-0.4, 0.4].map((a) => at(box(a, 0, 0.07, 0.11))), lift + 0.012, 0, { part: 'chair' }),
    ];
  };
  /** A trunk with straps and a lock. */
  const trunk = (x: number, y: number, wide: number, tall: number, colour: string, lift: number): Card[] => [
    card(colour, [rect(x - wide / 2, y, x + wide / 2, y + tall * 0.62), soft([[x - wide / 2, y + tall * 0.6], [x - wide / 2, y + tall * 0.84], [x - wide * 0.3, y + tall], [x + wide * 0.3, y + tall], [x + wide / 2, y + tall * 0.84], [x + wide / 2, y + tall * 0.6]], 4)], lift, 0, { part: `trunk${x}` }),
    card('#4a3226', [box(x, y + tall * 0.58, wide * 1.03, tall * 0.07), box(x - wide * 0.32, y, wide * 0.07, tall * 0.97), box(x + wide * 0.32, y, wide * 0.07, tall * 0.97)], lift + 0.008, 0, { part: `trunk${x}` }),
    card('#d3a243', [box(x, y + tall * 0.47, wide * 0.1, tall * 0.2)], lift + 0.016, 0, { part: `trunk${x}` }),
  ];
  const row = (z: number, far: number, tall: number, taken?: [number, number][]): Row => ({ z, on: () => 0, far, tall, taken });
  /** The three strips where the story goes, with the sides kept free for the wings. */
  const rows = (side = 0.7, air = 0.66): Setting['rows'] => ({ back: row(-0.3, 0.12, 0.24, [[-1, -side], [side, 1]]), middle: row(-0.02, 0.05, 0.3, [[-1, -side], [side, 1]]), front: row(0.28, 0, 0.36), air: { ...row(-0.32, 0.1, 0.22), on: () => air } });
  const floor = (colour: string, drawn?: Scene['ground']['drawn']): Scene['ground'] => ({ colour: mood.tone(colour).top, far: mood.tone(shift(colour, -0.06), 0.2).top, drawn });
  const burning = (at: [number, number, number], much = 1, colour = '#ffa552'): Scene['fire'] => ({ at, colour, much: much * (0.7 + 1.1 * mood.dark) });
  return { d, mood, abed: making.abed, lit, card, glows, outside, wall, panelling, pictures, fire, candles, drapes, books, shade, plant, armchair, trunk, rows, row, floor, burning };
};
type Tools = ReturnType<typeof tools>;

/** The same room seen in a mirror: half of all books get it that way round. */
function mirrored(s: Setting): Setting {
  const turn = (r?: Row): Row | undefined => r && { ...r, on: (x) => r.on(-x), taken: r.taken?.map(([a, b]) => [-b, -a]) };
  return {
    ...s,
    layers: s.layers.map((l) => ({
      ...l,
      cards: l.cards.map((c) => ({
        ...c,
        shapes: c.shapes.map(({ ring, holes }) => ({ ring: mirror(ring), holes: holes?.map(mirror) })),
        ...(c.shine && { shine: { ...c.shine, at: [-c.shine.at[0], c.shine.at[1]] as [number, number] } }),
        ...(c.move?.about && { move: { ...c.move, about: [-c.move.about[0], c.move.about[1]] as [number, number] } }),
      })),
    })),
    rows: { back: turn(s.rows.back), middle: turn(s.rows.middle)!, front: turn(s.rows.front)!, air: turn(s.rows.air) },
    fire: s.fire && { ...s.fire, at: [-s.fire.at[0], s.fire.at[1], s.fire.at[2]] },
  };
}
/** On the floor, in the light of the room. */
const rug = ({ mood }: Tools, colour: string, edge: string, shape: Omit<Rug, 'colour' | 'edge'>): Rug => ({ colour: mood.bare(colour, 0.05).top, edge: mood.bare(edge, 0.05).top, ...shape });

const room = (when: string, make: (k: Tools) => Setting): Place => ({ when, inside: true, make: (making) => (making.d() < 0.5 ? make(tools(making)) : mirrored(make(tools(making)))) });

// ---- The rooms ----

const parlour = room('in a living room or sitting room, by the fire at home', (k) => {
  const { d, card } = k;
  const [paper, cloth, seat] = pick(d, [['#7f9c86', '#b5533a', '#a8432f'], ['#a65a4e', '#e0c48c', '#3f6a6b'], ['#557a87', '#d9a04e', '#b5533a'], ['#c9a25c', '#4f7468', '#8a3b3a']] as const);
  const wood = '#8a5534';
  const window = box(0.42, 0.36, 0.34, 0.5);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.35, 0.72], [0.48, 0.74]], from: 0.4 })),
      stand(-0.5, [
        ...k.wall({ high: 1.08, colour: paper, holes: [window], from: 0.26, edge: '#efe2c6' }),
        ...k.panelling(0.27, '#e6d7b8'),
        card('#f3e8d0', [frame(window)], 0.026),
        ...k.drapes(0.42, 0.56, 0.12, 0.94, cloth, 0.04),
        card(shift(cloth, 0.05), [bows(0.12, 0.72, 0.89, 0.965, 7, 0.028)], 0.06),
        ...k.pictures([[-0.42, 0.58, 0.24, 0.18], [-0.76, 0.6, 0.11, 0.16], [-0.08, 0.6, 0.1, 0.15]], '#c99a45', 0.03),
      ]),
      stand(-0.4, [
        card('#241a1c', [box(-0.42, 0, 0.3, 0.27)], 0),
        ...k.fire(-0.42, 0.035, 0.2, 0.17, 0.01),
        card('#5a3826', [ribbon([[-0.52, 0.035], [-0.34, 0.05]], 0.026), ribbon([[-0.5, 0.055], [-0.32, 0.03]], 0.026)], 0.03),
        card('#d8c7a6', [{ ring: box(-0.42, 0, 0.46, 0.33), holes: [arch(-0.42, 0.006, 0.26, 0.25)] }], 0.036),
        card('#b9a27c', [box(-0.62, 0.02, 0.03, 0.26), box(-0.22, 0.02, 0.03, 0.26), box(-0.42, 0.275, 0.3, 0.028)], 0.046),
        card(wood, [box(-0.42, 0.33, 0.54, 0.028), box(-0.42, 0.318, 0.5, 0.014)], 0.058),
        ...k.candles([[-0.62, 0.36, 0.07], [-0.57, 0.36, 0.05]], 0.066),
        card('#c99a45', [turned(-0.42, 0.358, [[0.05, 0], [0.05, 0.014], [0.036, 0.02], [0.038, 0.05], [0.001, 0.09]], 1, 3)], 0.066),
        card('#fbf3dd', [circle(-0.42, 0.405, 0.021, 18)], 0.076),
      ]),
      stand(-0.22, [
        // The tall clock ticks on one side, the lamp stands on the other.
        card(shift(wood, -0.08), [turned(-0.8, 0, [[0.085, 0], [0.085, 0.07], [0.062, 0.09], [0.062, 0.36], [0.085, 0.38], [0.085, 0.54], [0.05, 0.57], [0.02, 0.62], [0.001, 0.63]])], 0.01, 0, { part: 'clock' }),
        card('#2a1c1a', [box(-0.8, 0.12, 0.08, 0.22)], 0.018, 0, { part: 'clock' }),
        card('#d9ab4e', [box(-0.8, 0.2, 0.006, 0.13), circle(-0.8, 0.195, 0.022, 16)], 0.026, 0, { part: 'clock', move: { how: 'rock', far: 0.13, takes: 2, about: [-0.8, 0.34] } }),
        card('#fbf0d4', [circle(-0.8, 0.46, 0.06, 26)], 0.02, 0, { part: 'clock' }),
        card('#2a1c1a', [ribbon([[-0.8, 0.46], [-0.77, 0.485]], 0.008), ribbon([[-0.8, 0.46], [-0.81, 0.505]], 0.007)], 0.028, 0, { part: 'clock' }),
        card('#4a2e20', [turned(0.78, 0, [[0.07, 0], [0.06, 0.016], [0.012, 0.03], [0.009, 0.42]])], 0.012, 0, { part: 'lamp' }),
        k.shade(0.78, 0.4, 0.24, '#ffd98f', 0.024, 1),
        // The cat has the best place.
        card('#33292c', [soft([[-0.2, 0], [-0.215, 0.045], [-0.18, 0.1], [-0.165, 0.125], [-0.135, 0.125], [-0.12, 0.1], [-0.085, 0.045], [-0.1, 0]], 4), circle(-0.15, 0.14, 0.032, 16), [[-0.18, 0.15], [-0.176, 0.19], [-0.155, 0.168]], [[-0.12, 0.15], [-0.124, 0.19], [-0.145, 0.168]]], 0.02, 0, { part: 'cat' }),
        card('#33292c', [ribbon(flow([[-0.1, 0.014], [-0.05, 0.012], [-0.03, 0.05], [-0.045, 0.09]], 6), 0.018, 0.01)], 0.016, 0, { part: 'cat', move: { how: 'rock', far: 0.16, takes: 2.8, about: [-0.1, 0.014] } }),
      ]),
      stand(0.42, [
        ...k.armchair(0.73, 0.31, seat, 0.01),
        ...([
          [shift(wood, -0.03), 0.01, [turned(0, 0, [[0.09, 0], [0.065, 0.02], [0.016, 0.04], [0.024, 0.1], [0.012, 0.17]], 1, 3), box(0, 0.168, 0.3, 0.02)]],
          ['#f6ecd6', 0.018, [turned(-0.02, 0.188, [[0.038, 0], [0.058, 0.04], [0.044, 0.08], [0.016, 0.088], [0.01, 0.104], [0.001, 0.11]], 1, 3), ribbon(flow([[0.028, 0.215], [0.06, 0.235], [0.072, 0.272]], 4), 0.018, 0.011), { ring: circle(-0.076, 0.232, 0.03, 16), holes: [circle(-0.076, 0.232, 0.017, 16)] }, turned(0.108, 0.188, [[0.014, 0], [0.026, 0.018], [0.028, 0.034]])]],
          [cloth, 0.026, [box(-0.02, 0.22, 0.106, 0.014)]],
        ] as [string, number, Shape[]][]).map(([colour, lift, shapes]) => card(colour, shapes.map((s): Outline => { const o = 'ring' in s ? s : { ring: s }; return { ring: moved(o.ring, -0.75, 0), holes: o.holes?.map((h) => moved(h, -0.75, 0)) }; }), lift, 0, { part: 'tea' })),
      ]),
    ],
    ground: { ...k.floor('#a8754a', 'boards'), rug: rug(k, '#8f3b34', '#e0c48f', { wide: 0.62, deep: 0.62, round: true }) },
    rows: { ...k.rows(0.66), back: k.row(-0.3, 0.12, 0.24, [[-1, -0.02], [0.62, 1]]), front: k.row(0.26, 0, 0.36, [[0.56, 1], [-1, -0.62]]) },
    fire: k.burning([-0.36, 0.3, 0.06], 1.3),
  };
});

const library = room('in a library or a study full of books', (k) => {
  const { d, card } = k;
  const [paper, wood] = pick(d, [['#3f5a4c', '#8a5330'], ['#5a3340', '#7a4a2e'], ['#35505f', '#94603a']] as const);
  const window = arch(0, 0.42, 0.34, 0.56, 16);
  const ladder = (x: number, lean: number, high: number): Shape[] => [ribbon([[x, 0], [x + lean, high]], 0.017), ribbon([[x + 0.12, 0], [x + 0.1 + lean, high]], 0.017), ...many(9, (n) => { const t = (n + 0.7) / 9.4; return ribbon([[x + lean * t, high * t], [x + 0.12 + (lean - 0.02) * t, high * t]], 0.012); })];
  const globe: Point = [0.78, 0.21];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.08, 0.78], [0.08, 0.76]], from: 0.46 })),
      stand(-0.5, [
        ...k.wall({ high: 1.16, colour: paper, holes: [window], edge: wood, pattern: 'none' }),
        card('#efe2c6', [frame(window, 2, 4)], 0.012),
        ...k.books([[-0.9, 0.02, -0.25, 1.02, 6], [0.25, 0.02, 0.9, 1.02, 6], [-0.21, 0.02, 0.21, 0.34, 2]], 0.02, wood, 0.12),
      ]),
      stand(-0.36, [card('#c08a4c', ladder(-0.6, 0.12, 0.9), 0.02, 0.02, { part: 'ladder' })]),
      stand(-0.22, k.books([[-0.92, 0.02, -0.72, 0.9, 5], [0.72, 0.02, 0.92, 0.9, 5]], 0.01, shift(wood, -0.05), 0.02)),
      stand(0.08, [
        card(shift(wood, -0.08), [turned(globe[0], 0, [[0.08, 0], [0.06, 0.02], [0.012, 0.03], [0.012, 0.08]]), { ring: circle(...globe, 0.118, 30), holes: [circle(...globe, 0.105, 30)] }], 0.01, 0, { part: 'globe' }),
        card('#4d8a92', [circle(...globe, 0.095, 30)], 0.02, 0, { part: 'globe' }),
        card('#d9b765', [soft([[0.7, 0.24], [0.74, 0.27], [0.78, 0.25], [0.76, 0.21], [0.72, 0.19]]), soft([[0.78, 0.19], [0.82, 0.2], [0.82, 0.15], [0.78, 0.13]]), soft([[0.69, 0.17], [0.73, 0.17], [0.73, 0.13], [0.7, 0.14]])], 0.03, 0, { part: 'globe' }),
      ]),
      stand(0.42, [
        ...k.armchair(0.72, 0.31, '#a8432f', 0.01),
        ...many(4, (n) => card(['#a8402f', '#2f5f73', '#c99a45', '#58734c'][n], [box(-0.76 + (n % 2) * 0.025, n * 0.036, 0.23 - n * 0.018, 0.034)], 0.01 + n * 0.006, 0, { part: 'pile' })),
        card('#c99a45', [turned(-0.76, 0.144, [[0.045, 0], [0.04, 0.012], [0.007, 0.02], [0.007, 0.12]])], 0.012, 0, { part: 'lamp' }),
        k.shade(-0.76, 0.25, 0.17, '#ffd98f', 0.03, 0.9),
      ]),
    ],
    ground: { ...k.floor('#8f5a38', 'boards'), rug: rug(k, '#2f4f66', '#d9b98a', { wide: 0.6, deep: 0.56 }) },
    rows: { ...k.rows(0.66), front: k.row(0.26, 0, 0.36, [[0.62, 1], [-1, -0.62]]) },
    falls: 'dust',
    fire: k.burning([-0.6, 0.45, 0.35], 0.8, '#ffc27a'),
  };
});

const kitchen = room('in a kitchen, cooking, a baker', (k) => {
  const { d, card } = k;
  const [paper, tile, wood] = pick(d, [['#e8c98a', '#f4ead2', '#4f7d7b'], ['#8fb5ad', '#f4ead2', '#a8603a'], ['#d99a72', '#f6e6cc', '#4a6b84']] as const);
  const window = box(0.46, 0.38, 0.3, 0.36);
  const pan = (x: number, y: number, r: number): Shape[] => [circle(x, y - 0.1 - r, r, 22), box(x, y - 0.11, 0.014, 0.11)];
  const jar = (x: number, y: number, size: number) => turned(x, y, [[size * 0.3, 0], [size * 0.42, size * 0.2], [size * 0.42, size * 0.6], [size * 0.26, size * 0.78], [size * 0.32, size * 0.8], [size * 0.32, size * 0.95], [0.001, size]]);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.42, 0.64], [0.52, 0.63]], from: 0.42 })),
      stand(-0.5, [
        ...k.wall({ high: 1.02, colour: paper, holes: [window], from: 0.62, edge: '#f3e8d0' }),
        card(shift(tile, -0.09), around([[-HALF, 0, HALF, 0.6]], [window]), 0.012, 0.12),
        card(tile, around(many(30 * 9, (n): Rect => [-0.925 + (n % 30) * 0.0617, 0.03 + Math.floor(n / 30) * 0.062, -0.869 + (n % 30) * 0.0617, 0.086 + Math.floor(n / 30) * 0.062]), [window]), 0.016, 0.12),
        card('#f8efdb', [frame(window), box(0.46, 0.35, 0.38, 0.022)], 0.026),
        card('#c9573f', [bows(0.27, 0.65, 0.72, 0.79, 6, 0.022)], 0.045),
        ...k.plant(0.4, 0.372, 0.11, 0.046),
        // Shelves with plates and jars.
        card(shift(wood, -0.04), [rect(-0.12, 0.6, 0.2, 0.618), rect(-0.12, 0.76, 0.2, 0.778), rect(-0.1, 0.57, -0.088, 0.6), rect(0.17, 0.57, 0.182, 0.6)], 0.05, 0.05),
        card('#fbf5e6', [-0.07, 0.02, 0.11].map((x) => circle(x, 0.818, 0.04, 22)), 0.04, 0.03),
        card('#5d8fa3', [-0.07, 0.02, 0.11].map((x) => ({ ring: circle(x, 0.818, 0.029, 20), holes: [circle(x, 0.818, 0.022, 20)] })), 0.048, 0.03),
        card('#a8432f', [jar(-0.08, 0.618, 0.09), jar(0.07, 0.618, 0.1)], 0.042, 0.03),
        card('#d9a347', [jar(-0.005, 0.618, 0.11), jar(0.145, 0.618, 0.085)], 0.046, 0.03),
      ]),
      stand(-0.4, [
        // The stove under its hood, and copper pans on a rail.
        card(shift(tile, -0.03), [[[-0.76, 0.5], [-0.28, 0.5], [-0.38, 0.72], [-0.41, 0.98], [-0.63, 0.98], [-0.66, 0.72]]], 0.01, 0.05),
        card(wood, [rect(-0.79, 0.47, -0.25, 0.51)], 0.03, 0.04),
        card('#c9743a', [-0.7, -0.6, -0.5, -0.42, -0.34].flatMap((x, n) => pan(x, 0.48, [0.034, 0.027, 0.038, 0.024, 0.03][n])), 0.024, 0, { part: 'pans' }),
        card('#2f3338', [rect(-0.76, 0, -0.28, 0.2), rect(-0.78, 0.2, -0.26, 0.222)], 0.02, 0.02),
        card('#171a1e', [arch(-0.62, 0.04, 0.15, 0.12)], 0.028),
        ...k.fire(-0.62, 0.045, 0.09, 0.09, 0.034),
        card('#59616a', [{ ring: grown(arch(-0.62, 0.04, 0.15, 0.12), 0.012), holes: [arch(-0.62, 0.042, 0.146, 0.116)] }, box(-0.4, 0.05, 0.14, 0.11), box(-0.4, 0.17, 0.14, 0.01)], 0.046),
        card('#a8432f', [turned(-0.44, 0.222, [[0.05, 0], [0.056, 0.05], [0.06, 0.056], [0.05, 0.062], [0.01, 0.075], [0.01, 0.088]])], 0.034, 0, { part: 'pot' }),
        card('#fdf7ea', [ribbon(flow([[-0.45, 0.33], [-0.43, 0.37], [-0.465, 0.41], [-0.44, 0.46]], 5), 0.02, 0.004)], 0.044, 0, { move: { how: 'drift', far: 0.008, takes: 3 } }),
        // The sink under the window.
        card(wood, [rect(0.2, 0, 0.84, 0.2)], 0.012, 0.04),
        card(shift(wood, 0.06), [0.31, 0.52, 0.73].map((x) => box(x, 0.025, 0.17, 0.15)), 0.02, 0.04),
        card('#f8efdb', [rect(0.18, 0.2, 0.86, 0.225), circle(0.31, 0.1, 0.009, 8), circle(0.52, 0.1, 0.009, 8), circle(0.73, 0.1, 0.009, 8)], 0.032),
      ]),
      stand(-0.21, [
        card(shift(wood, -0.05), [rect(0.7, 0, 0.93, 0.24), rect(0.68, 0.24, 0.93, 0.262), rect(0.72, 0.262, 0.93, 0.72), rect(0.69, 0.72, 0.93, 0.75)], 0.01),
        card('#fbf5e6', [0.36, 0.5, 0.64].flatMap((y) => [0.76, 0.835, 0.905].map((x) => circle(x, y - 0.015, 0.031, 18))), 0.02),
        card(shift(wood, 0.05), [rect(0.72, 0.285, 0.93, 0.3), rect(0.72, 0.43, 0.93, 0.445), rect(0.72, 0.57, 0.93, 0.585), box(0.8, 0.05, 0.13, 0.16)], 0.03),
      ]),
      stand(0.08, [
        card('#d9c49a', [soft([[0.7, 0], [0.69, 0.12], [0.72, 0.19], [0.71, 0.225], [0.8, 0.215], [0.87, 0.225], [0.86, 0.19], [0.89, 0.12], [0.88, 0]], 4)], 0.01, 0, { part: 'sack' }),
        card('#a8432f', [box(0.79, 0.185, 0.145, 0.014), circle(0.79, 0.1, 0.032, 18)], 0.018, 0, { part: 'sack' }),
        card('#d99a52', [soft([[0.61, 0], [0.6, 0.07], [0.635, 0.12], [0.63, 0.145], [0.69, 0.138], [0.735, 0.145], [0.73, 0.115], [0.755, 0.06], [0.75, 0]], 4)], 0.026, 0, { part: 'sack' }),
      ]),
      stand(0.42, [
        card('#7a4a2c', [rect(-0.93, 0.15, -0.5, 0.176), ...[-0.89, -0.54].map((x) => turned(x, 0, [[0.012, 0], [0.018, 0.04], [0.01, 0.06], [0.02, 0.15]], 1, 3))], 0.01, 0, { part: 'table' }),
        card('#d99a52', [soft([[-0.88, 0.178], [-0.88, 0.22], [-0.8, 0.245], [-0.72, 0.22], [-0.72, 0.178]])], 0.02, 0, { part: 'bread' }),
        card('#8a5228', [-0.84, -0.8, -0.76].map((x) => ribbon([[x - 0.012, 0.205], [x + 0.012, 0.232]], 0.009)), 0.03, 0, { part: 'bread' }),
        card('#5d8fa3', [turned(-0.6, 0.176, [[0.03, 0], [0.06, 0.03], [0.068, 0.055]], 1, 3)], 0.024, 0, { part: 'bowl' }),
        card('#b8402f', [circle(-0.63, 0.24, 0.024, 16), circle(-0.585, 0.243, 0.026, 16), circle(-0.61, 0.268, 0.023, 16)], 0.014, 0, { part: 'bowl' }),
      ]),
    ],
    ground: k.floor('#c98d62', 'tiles'),
    rows: { ...k.rows(0.62), front: k.row(0.26, 0, 0.36, [[-1, -0.46]]) },
    fire: k.burning([-0.52, 0.32, 0.06], 1.1),
  };
});

const bedroom = room('in a bedroom, asleep or awake in the night, dreaming', (k) => {
  const { d, card } = k;
  const [paper, quilt, wood] = pick(d, [['#6f86a6', '#c9573f', '#8a5534'], ['#b98a96', '#4f7d7b', '#7a4a2e'], ['#7fa392', '#d9a347', '#8a5534']] as const);
  const window = arch(-0.42, 0.34, 0.34, 0.54, 14);
  const patch = (n: number): Ring[] => many(28, (m) => m).filter((m) => (m + Math.floor(m / 7)) % 3 === n).map((m) => { const [c, r] = [m % 7, Math.floor(m / 7)]; return box(0.42 + (c - 3) * 0.07, 0.035 + r * 0.046, 0.064, 0.04); });
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.47, 0.72], [-0.36, 0.7]], from: 0.38 })),
      stand(-0.5, [
        ...k.wall({ high: 1.02, colour: paper, holes: [window], pattern: 'dots', from: 0.2, edge: '#f0e4cb' }),
        card('#e6d7b8', [rect(-HALF, 0, HALF, 0.07)], 0.012, 0.08),
        card('#f6ecd6', [frame(window, 2, 3)], 0.02),
        ...k.drapes(-0.42, 0.54, 0.08, 0.95, blend(quilt, '#f3e2c0', 0.35), 0.034),
        card(wood, [box(-0.42, 0.945, 0.62, 0.02), circle(-0.73, 0.955, 0.018, 12), circle(-0.11, 0.955, 0.018, 12)], 0.05),
        ...k.pictures([[0.42, 0.64, 0.2, 0.14], [0.74, 0.62, 0.1, 0.14]], '#c99a45', 0.03),
      ]),
      stand(-0.36, [
        // Whoever is in bed has one of their own in front: then a chest of drawers stands here, with a jug and a basin.
        ...(k.abed ? [
          card(shift(wood, -0.05), [box(0.42, 0.035, 0.54, 0.3), ...[0.19, 0.65].map((x) => turned(x, 0, [[0.014, 0], [0.024, 0.04]], 1, 2)), box(0.42, 0.335, 0.6, 0.022)], 0, 0, { part: 'drawers' }),
          card(shift(wood, 0.06), many(6, (n) => box(0.42 + (n % 2 ? 0.127 : -0.127), 0.055 + Math.floor(n / 2) * 0.093, 0.236, 0.078)), 0.01, 0, { part: 'drawers' }),
          card('#d3a243', many(6, (n) => circle(0.42 + (n % 2 ? 0.127 : -0.127), 0.095 + Math.floor(n / 2) * 0.093, 0.011, 12)), 0.02, 0, { part: 'drawers' }),
          card('#f4ead4', [bows(0.3, 0.54, 0.325, 0.36, 5, 0.018)], 0.022, 0, { part: 'drawers' }),
          card('#f7f1e2', [turned(0.33, 0.358, [[0.04, 0], [0.05, 0.012], [0.09, 0.075], [0.096, 0.08]], 1, 2), turned(0.5, 0.358, [[0.032, 0], [0.056, 0.05], [0.05, 0.1], [0.026, 0.135], [0.034, 0.18]], 1, 4), ribbon(flow([[0.535, 0.51], [0.595, 0.5], [0.585, 0.43], [0.548, 0.405]], 5), 0.013)], 0.03, 0, { part: 'jug' }),
          card(quilt, [box(0.33, 0.405, 0.158, 0.01), box(0.5, 0.415, 0.106, 0.011), box(0.5, 0.488, 0.058, 0.008)], 0.036, 0, { part: 'jug', thick: 0.003 }),
        ] : [
          card(shift(wood, -0.05), [turned(0.42, 0, [[0.31, 0], [0.31, 0.4], [0.27, 0.42], [0.2, 0.46], [0.001, 0.53]], 1, 0)], 0),
          card(wood, [turned(0.42, 0.1, [[0.25, 0], [0.25, 0.28], [0.17, 0.33], [0.001, 0.38]]), circle(0.11, 0.415, 0.024, 14), circle(0.73, 0.415, 0.024, 14)], 0.01),
          card('#fbf4e4', [soft([[0.2, 0.2], [0.18, 0.28], [0.29, 0.31], [0.4, 0.28], [0.39, 0.2]]), soft([[0.45, 0.2], [0.44, 0.28], [0.55, 0.31], [0.66, 0.28], [0.64, 0.2]])], 0.022, 0, { part: 'pillow' }),
          card(quilt, [[[0.13, 0.02], [0.71, 0.02], [0.69, 0.2], [0.65, 0.235], [0.19, 0.235], [0.15, 0.2]]], 0.036, 0, { part: 'bed' }),
          card(shift(quilt, 0.1, 0.8), patch(0), 0.042, 0, { part: 'bed' }),
          card('#f0dcae', patch(1), 0.044, 0, { part: 'bed' }),
          card('#fbf4e4', [soft([[0.17, 0.2], [0.17, 0.245], [0.42, 0.255], [0.67, 0.245], [0.67, 0.2], [0.42, 0.212]])], 0.05, 0, { part: 'bed' }),
        ]),
        card(shift(wood, -0.03), [box(-0.03, 0, 0.17, 0.15), box(-0.03, 0.15, 0.2, 0.016)], 0.02),
        card(shift(wood, 0.07), [box(-0.03, 0.03, 0.13, 0.045), box(-0.03, 0.09, 0.13, 0.045)], 0.028),
        card('#4f7d7b', [turned(-0.05, 0.166, [[0.02, 0], [0.03, 0.03], [0.008, 0.06], [0.006, 0.08]], 1, 3)], 0.03),
        k.shade(-0.05, 0.235, 0.12, '#ffd98f', 0.04, 0.85),
      ]),
      stand(-0.21, [
        card(shift(wood, -0.08), [turned(-0.79, 0, [[0.13, 0], [0.13, 0.72], [0.15, 0.73], [0.15, 0.75], [0.08, 0.79], [0.001, 0.81]])], 0.01),
        card(shift(wood, 0.02), [-0.85, -0.735].flatMap((x) => [box(x, 0.05, 0.095, 0.27), box(x, 0.35, 0.095, 0.33)]), 0.02),
        card('#e2b45a', [circle(-0.8, 0.36, 0.009, 10), circle(-0.785, 0.36, 0.009, 10)], 0.03),
      ]),
      stand(0.06, [
        // The dressing table and its glass.
        card(shift(wood, 0.02), [rect(0.66, 0.15, 0.92, 0.17), ...[0.69, 0.89].map((x) => turned(x, 0, [[0.01, 0], [0.016, 0.05], [0.012, 0.15]], 1, 3)), box(0.79, 0.1, 0.2, 0.05), { ring: circle(0.79, 0.29, 0.1, 30, 1.15), holes: [circle(0.79, 0.29, 0.082, 30, 1.17)] }], 0.02, 0, { part: 'glass' }),
        card('#cfe2e2', [circle(0.79, 0.29, 0.088, 30, 1.16)], 0.012, 0, { part: 'glass' }),
        card('#d3a243', [circle(0.79, 0.125, 0.009, 8), turned(0.7, 0.17, [[0.012, 0], [0.018, 0.02], [0.006, 0.04], [0.01, 0.05]], 1, 2), turned(0.88, 0.17, [[0.014, 0], [0.014, 0.03]])], 0.03, 0, { part: 'glass' }),
      ]),
      stand(0.43, [
        // A teddy bear on a stool, and a chest at the foot.
        card('#a8703c', [soft([[-0.78, 0.09], [-0.8, 0.17], [-0.74, 0.21], [-0.68, 0.17], [-0.7, 0.09]]), ...([[0, 0.245, 0.05], [-0.04, 0.288, 0.02], [0.04, 0.288, 0.02], [-0.055, 0.11, 0.026], [0.055, 0.11, 0.026], [-0.065, 0.17, 0.02], [0.065, 0.17, 0.02]] as const).map(([x, y, size]) => circle(-0.74 + x, y, size, 18))], 0.02, 0, { part: 'bear' }),
        card('#d9ab6e', [circle(-0.74, 0.232, 0.021, 14), circle(-0.74, 0.14, 0.032, 16), circle(-0.795, 0.11, 0.014, 10), circle(-0.685, 0.11, 0.014, 10)], 0.027, 0, { part: 'bear' }),
        card('#2a1c1a', [circle(-0.758, 0.257, 0.006, 8), circle(-0.722, 0.257, 0.006, 8), circle(-0.74, 0.24, 0.007, 8)], 0.034, 0, { part: 'bear' }),
        card(quilt, [rect(-0.86, 0.07, -0.62, 0.095)], 0.012),
        card(wood, [ribbon([[-0.83, 0], [-0.8, 0.075]], 0.018), ribbon([[-0.65, 0], [-0.68, 0.075]], 0.018)], 0.008),
        card(shift(wood, -0.02), [rect(0.56, 0, 0.9, 0.12), rect(0.545, 0.12, 0.915, 0.155)], 0.01, 0, { part: 'chest' }),
        card('#d9ab4e', [box(0.73, 0.09, 0.034, 0.05), rect(0.6, 0, 0.615, 0.12), rect(0.845, 0, 0.86, 0.12)], 0.02, 0, { part: 'chest' }),
      ]),
    ],
    ground: { ...k.floor('#9c6a48', 'boards'), rug: rug(k, '#5b6f8f', '#efe0c2', { wide: 0.5, deep: 0.5, round: true }) },
    rows: { ...k.rows(0.62), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [0.54, 1]]) },
    fire: k.burning([-0.05, 0.4, -0.15], 0.75, '#ffbe78'),
  };
});


const classroom = room('at school, in a classroom, lessons', (k) => {
  const { card } = k;
  const [paper, dado] = pick(k.d, [['#ecdca6', '#5f8068'], ['#a9c6bf', '#8a5534'], ['#e9c79f', '#456a76']] as const);
  const window = box(-0.62, 0.36, 0.38, 0.5);
  const desks = (at: number, size: number): Card[] => {
    const two = (make: (x: number) => Ring[]) => [-at, at].flatMap(make);
    const part = `desk${at}`;
    return [
      card('#3b3a3c', two((x) => [-0.4, 0.4].map((a) => moved([[-0.09, 0], [0.09, 0], [0.03, 0.06], [0.03, 0.5], [-0.03, 0.5], [-0.03, 0.06]], x + a * size, 0, size))), 0.01, 0, { part }),
      card('#a5693c', two((x) => [box(x, 0.46 * size, 1.1 * size, 0.24 * size)]), 0.01 + 0.012, 0, { part }),
      card('#c98a50', two((x) => [box(x, 0.68 * size, 1.2 * size, 0.07 * size), box(x, 0.2 * size, 1.05 * size, 0.09 * size)]), 0.01 + 0.024, 0, { part }),
      card(size > 0.27 ? '#b5432f' : '#35657a', two((x) => [box(x - 0.2 * size, 0.75 * size, 0.36 * size, 0.06 * size), box(x - 0.17 * size, 0.81 * size, 0.3 * size, 0.05 * size)]), 0.01 + 0.016, 0, { part }),
    ];
  };
  const chalk: Shape[] = [
    { ring: circle(0.02, 0.65, 0.055, 24), holes: [circle(0.02, 0.65, 0.047, 24)] },
    ribbon([[0.02, 0.65], [0.07, 0.67]], 0.006),
    { ring: [[0.14, 0.59], [0.32, 0.59], [0.14, 0.71]], holes: [[[0.148, 0.598], [0.297, 0.598], [0.148, 0.697]]] },
    ...many(4, (n) => ribbon(flow([[0.4, 0.7 - n * 0.034], [0.45, 0.706 - n * 0.034], [0.5, 0.697 - n * 0.034], [0.6 - (n % 3) * 0.04, 0.702 - n * 0.034]], 3), 0.007)),
    ribbon(flow([[-0.06, 0.5], [0, 0.55], [0.06, 0.46], [0.12, 0.55], [0.18, 0.46], [0.24, 0.52]], 5), 0.007),
    ribbon([[-0.08, 0.5], [0.27, 0.5]], 0.004),
    star(0.4, 0.5, 0.04, 5, 0.45),
    star(0.5, 0.5, 0.04, 5, 0.45),
  ];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.68, 0.74], [-0.55, 0.76]], from: 0.42 })),
      stand(-0.5, [
        ...k.wall({ high: 1.04, colour: paper, holes: [window], pattern: 'none', edge: '#f3e8d0' }),
        ...k.panelling(0.3, dado, 18),
        card('#f8efdb', [frame(window, 3, 3), box(-0.62, 0.325, 0.46, 0.02)], 0.026),
        card('#8a5534', [{ ring: box(0.28, 0.36, 0.86, 0.45), holes: [box(0.28, 0.385, 0.81, 0.4)] }, box(0.28, 0.345, 0.88, 0.022)], 0.05),
        card('#2f4d45', [box(0.28, 0.37, 0.84, 0.43)], 0.028, 0.03),
        card('#f4f0df', chalk, 0.034, 0),
        // A string of paper flags, and the clock that is always too slow.
        ...['#c9573f', '#4f8a8b'].map((colour, n) => card(colour, many(12, (m) => m).filter((m) => m % 2 === n).map((m): Ring => { const x = -0.1 + m * 0.052; const y = 0.955 - 0.05 * Math.sin((m / 11) * Math.PI); return [[x - 0.021, y], [x + 0.021, y], [x, y - 0.056]]; }), 0.03 + n * 0.002)),
        card('#8a5534', [{ ring: circle(0.72, 0.905, 0.062, 28), holes: [circle(0.72, 0.905, 0.05, 28)] }, ribbon([[0.72, 0.905], [0.72, 0.945]], 0.008), ribbon([[0.72, 0.905], [0.748, 0.89]], 0.008)], 0.04),
        card('#fbf5e6', [circle(0.72, 0.905, 0.055, 28)], 0.032),
      ]),
      stand(-0.36, [
        // The desk of the teacher.
        card('#8a5534', [rect(0.24, 0.0, 0.36, 0.18), rect(0.6, 0, 0.72, 0.18), rect(0.36, 0.09, 0.6, 0.18)], 0.01),
        card('#b5794a', [rect(0.21, 0.18, 0.75, 0.202), box(0.3, 0.03, 0.09, 0.055), box(0.3, 0.1, 0.09, 0.055), box(0.66, 0.03, 0.09, 0.055), box(0.66, 0.1, 0.09, 0.055)], 0.022),
        card('#4d8a92', [circle(0.65, 0.295, 0.055, 26)], 0.016, 0, { part: 'globe' }),
        card('#c99a45', [turned(0.65, 0.2, [[0.035, 0], [0.03, 0.012], [0.008, 0.02], [0.008, 0.04]]), { ring: circle(0.65, 0.295, 0.068, 26), holes: [circle(0.65, 0.295, 0.06, 26)] }], 0.024, 0, { part: 'globe' }),
        card('#c0392b', [circle(0.42, 0.224, 0.022, 16)], 0.018, 0, { part: 'apple' }),
        card('#35657a', [box(0.31, 0.202, 0.13, 0.02), box(0.32, 0.225, 0.12, 0.018)], 0.014),
        card('#3b3a3c', [-0.32, 0.12].map((x) => box(x, 0.88, 0.006, 0.18)), 0.02),
        ...[-0.32, 0.12].map((x, n) => k.shade(x, 0.83, 0.16, '#ffe0a0', 0.03 + n * 0.003, 0.6)),
      ]),
      stand(-0.21, [
        card(shift(dado, -0.08), [rect(-0.93, 0, -0.7, 0.24)], 0.004),
        ...k.books([[-0.92, 0.01, -0.71, 0.26, 2]], 0.01, '#a5693c', 0, ['#a8402f', '#d9a347']),
        ...k.plant(-0.82, 0.3, 0.2, 0.05),
        // A map of an island on its stand.
        card('#8a5534', [box(0.8, 0, 0.016, 0.72), ribbon([[0.72, 0], [0.8, 0.1], [0.88, 0]], 0.014), box(0.8, 0.7, 0.28, 0.02), box(0.8, 0.31, 0.28, 0.018)], 0.012, 0, { part: 'map' }),
        card('#a9cdd0', [rect(0.68, 0.32, 0.92, 0.71)], 0.02, 0, { part: 'map' }),
        card('#d9b765', [soft([[0.72, 0.6], [0.76, 0.66], [0.82, 0.63], [0.88, 0.64], [0.87, 0.55], [0.82, 0.5], [0.84, 0.43], [0.78, 0.38], [0.76, 0.47], [0.71, 0.52]])], 0.026, 0, { part: 'map' }),
      ]),
      stand(0.08, desks(0.78, 0.24)),
      stand(0.43, desks(0.72, 0.3)),
    ],
    ground: k.floor('#b98a5c', 'boards'),
    rows: { ...k.rows(0.6), front: k.row(0.26, 0, 0.36, [[-1, -0.52], [0.52, 1]]) },
    fire: k.burning([-0.1, 0.75, -0.1], 0.7, '#ffd9a0'),
  };
});

const ballroom = room('in a palace, a throne room, a ball, a feast at court', (k) => {
  const { d, card, glows } = k;
  const [paper, cloth, marble] = pick(d, [['#5f86a0', '#a8323a', '#efe2cd'], ['#a5484a', '#3f6f73', '#f3e6d2'], ['#6d9384', '#8c3a5a', '#efe2cd']] as const);
  const gold = '#d3a243';
  const windows = [-0.68, -0.25, 0.25, 0.68].map((x) => arch(x, 0.17, 0.25, 0.66, 14));
  const chandelier = (x: number, y: number, size: number, lift: number): Card[] => {
    const at = (r: Ring) => moved(r, x, y, size);
    const spots: [number, number][] = [[-0.5, 0.18], [-0.27, 0.1], [0, 0.07], [0.27, 0.1], [0.5, 0.18]];
    return [
      card(gold, [at(turned(0, 0, [[0.001, -0.14], [0.05, -0.08], [0.03, 0], [0.11, 0.08], [0.05, 0.2], [0.025, 0.3], [0.07, 0.4], [0.02, 0.5], [0.012, 1.1]], 1, 3)), ...both([[[0.02, 0.02], [0.2, -0.05], [0.46, 0], [0.5, 0.16]] as Point[], [[0.02, 0.05], [0.12, 0], [0.24, 0], [0.27, 0.09]] as Point[]].map((p) => ribbon(flow(p, 6), 0.032))).map(at), ...both([ribbon(flow([[0.04, 0.42], [0.2, 0.3], [0.48, 0.16]], 6), 0.014)]).map(at)], lift, 0, { part: `chandelier${x}`, move: { how: 'rock', far: 0.012, takes: 5, about: [x, y + size] } }),
      card('#eaf3f2', spots.flatMap(([a, b]) => [at(box(a, b, 0.045, 0.11)), at([[a, b - 0.17], [a + 0.025, b - 0.1], [a, b - 0.05], [a - 0.025, b - 0.1]])]), lift + 0.01, 0, { part: `chandelier${x}`, move: { how: 'rock', far: 0.012, takes: 5, about: [x, y + size] } }),
      glows('#ffd67f', spots.map(([a, b]) => at(flame(a, b + 0.11, 0.13))), lift + 0.016, [x, y + size * 0.15, 0.95, 0.5], { always: true, part: `chandelier${x}`, move: { how: 'rock', far: 0.012, takes: 5, about: [x, y + size] } }),
    ];
  };
  const column = (x: number, wide: number, high: number, lift: number): Card[] => [
    card(marble, [box(x, 0.06, wide, high - 0.1)], lift, 0, { high: 0.8 }),
    card(shift(marble, -0.08), many(3, (n) => box(x + (n - 1) * wide * 0.3, 0.08, wide * 0.1, high - 0.16)), lift + 0.004, 0, { high: 0.8 }),
    card(gold, [turned(x, 0, [[wide * 0.8, 0], [wide * 0.8, 0.03], [wide * 0.62, 0.05], [wide * 0.62, 0.075]]), turned(x, high - 0.1, [[wide * 0.55, 0], [wide * 0.6, 0.02], [wide * 0.62, 0.05], [wide * 0.85, 0.075], [wide * 0.85, 0.1]])], lift + 0.012),
  ];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.27, 0.72], [0.27, 0.72], [0.66, 0.7]], from: 0.24, high: 0.95 })),
      stand(-0.5, [
        ...k.wall({ high: 1.14, colour: paper, holes: windows, pattern: 'dots', from: 0.86, edge: gold }),
        ...k.panelling(0.15, marble, 9),
        card(marble, windows.map((w) => frame(w, 2, 4, 0.01, 0.026)), 0.026),
        card(marble, [-0.895, -0.465, 0, 0.465, 0.895].map((x) => box(x, 0.02, 0.07, 1.06)), 0.034, 0.08, { high: 0.9 }),
        card(gold, [-0.895, -0.465, 0, 0.465, 0.895].flatMap((x) => [turned(x, 0.98, [[0.036, 0], [0.036, 0.015], [0.05, 0.05], [0.05, 0.065]]), box(x, 0.03, 0.08, 0.04)]), 0.044, 0.05),
        // Red cloth in bows over the windows.
        card(cloth, [-0.68, -0.25, 0.25, 0.68].flatMap((x) => [bows(x - 0.17, x + 0.17, 0.85, 0.94, 2, 0.06), [[x - 0.17, 0.94], [x - 0.12, 0.94], [x - 0.135, 0.62], [x - 0.175, 0.58]] as Ring, [[x + 0.17, 0.94], [x + 0.12, 0.94], [x + 0.135, 0.62], [x + 0.175, 0.58]] as Ring]), 0.05, 0.05),
        card(gold, [-0.68, -0.25, 0.25, 0.68].map((x) => box(x, 0.93, 0.37, 0.022)), 0.064, 0.03),
      ]),
      stand(-0.36, [...chandelier(-0.465, 0.62, 0.4, 0.01), ...chandelier(0.465, 0.62, 0.4, 0.01)]),
      stand(-0.21, [...column(-0.82, 0.12, 1.02, 0.01), ...column(0.82, 0.12, 1.02, 0.01)]),
      stand(0.43, [
        // A harp on one side, a chair of gold on the other.
        card(gold, [ribbon(flow([[-0.86, 0.03], [-0.87, 0.2], [-0.86, 0.42]], 5), 0.026), ribbon(flow([[-0.87, 0.42], [-0.82, 0.44], [-0.77, 0.36], [-0.7, 0.34], [-0.66, 0.38]], 6), 0.026), ribbon(flow([[-0.66, 0.37], [-0.71, 0.2], [-0.85, 0.05]], 6), 0.03, 0.05), rect(-0.9, 0, -0.76, 0.035), circle(-0.875, 0.43, 0.024, 14)], 0.014, 0, { part: 'harp' }),
        card('#f7edd2', many(9, (_, t) => { const x = -0.84 + t * 0.15; return ribbon([[x, 0.07 + t * 0.2], [x, 0.42 - 0.075 * Math.min(1, t * 1.5)]], 0.004); }), 0.01, 0, { part: 'harp' }),
        card(gold, [turned(0.74, 0.17, [[0.1, 0], [0.12, 0.17], [0.09, 0.22], [0.03, 0.235], [0.001, 0.27]], 1, 4), ...[0.64, 0.84].map((x) => turned(x, 0, [[0.012, 0], [0.007, 0.03], [0.016, 0.1], [0.016, 0.16]], 1, 3)), rect(0.61, 0.13, 0.87, 0.155)], 0.01, 0, { part: 'chair' }),
        card(cloth, [turned(0.74, 0.19, [[0.075, 0], [0.09, 0.14], [0.06, 0.18], [0.001, 0.2]], 1, 4), soft([[0.62, 0.15], [0.63, 0.18], [0.74, 0.19], [0.85, 0.18], [0.86, 0.15]])], 0.022, 0, { part: 'chair' }),
      ]),
    ],
    ground: { ...k.floor('#d9b083', 'tiles'), rug: rug(k, '#9c2f3a', '#e2b85c', { wide: 0.26, deep: 2, at: 0.5 }) },
    rows: { ...k.rows(0.68), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [0.58, 1]]) },
    fire: k.burning([0, 0.8, -0.05], 1, '#ffd08a'),
  };
});

const church = room('inside a church, a chapel, a cathedral or a monastery', (k) => {
  const { d, mood, card } = k;
  const stone = pick(d, ['#d8bd92', '#c6b59c', '#d6a985']);
  const glass = pick(d, [['#2f6aa8', '#c23a3a', '#e6ab3c', '#3f8f73'], ['#6a4aa0', '#d9672f', '#ecc052', '#2f7f9a'], ['#1f7f94', '#b8325a', '#f0b949', '#4b62b0']]);
  const windows = [pointed(0, 0.4, 0.26, 0.66), pointed(-0.27, 0.4, 0.17, 0.5), pointed(0.27, 0.4, 0.17, 0.5)];
  const panes: Ring[][] = glass.map(() => []);
  for (const w of windows) {
    const [l, b, r, t] = bounds(w);
    const [across, up] = [r - l > 0.2 ? 4 : 3, Math.round((t - b) / 0.055)];
    for (let n = 0; n < across * up; n++) {
      const [c, y] = [n % across, Math.floor(n / across)];
      const piece = within(w, [l + (c * (r - l)) / across, b + (y * (t - b)) / up, l + ((c + 1) * (r - l)) / across, b + ((y + 1) * (t - b)) / up]);
      // The same on the left and on the right, as a glazier would.
      if (piece.length > 2) panes[(Math.min(c, across - 1 - c) * 2 + y + (y % 3 === 0 ? 1 : 0) + (r - l > 0.2 ? 0 : 1)) % glass.length].push(piece);
    }
  }
  const round = pointed(0, 0, 1.24, 1.08, 14);
  const pew = (x: number, wide: number, high: number, lift: number): Card[] => [
    card('#7a4a2c', [box(x, 0.02, wide, high * 0.78)], lift, 0, { part: `pew${x}` }),
    card('#9a6238', [box(x, high * 0.78, wide, high * 0.13), box(x, high * 0.4, wide, high * 0.05), ...[-1, 1].map((s) => turned(x + (s * wide) / 2, 0, [[0.024, 0], [0.024, high * 0.86], [0.03, high * 0.9], [0.001, high * 1.08]], 1, 2))], lift + 0.012, 0, { part: `pew${x}` }),
  ];
  const vault: High = (x) => 1.07 - 0.22 * x * x;
  const inside = flow([[0.68, 0.6], [0.655, 0.74], [0.58, 0.88], [0.44, vault(0.44)]], 6);
  const side = (s: number): Shape[] => [[...inside, ...line(10, (t) => [0.44 + 0.49 * t, vault(0.44 + 0.49 * t)] as [number, number]), [0.93, 0], [0.7, 0], [0.7, 0.6]].map(([x, y]) => [x * s, y] as const)];
  const niches = [-0.8, 0.8].map((x) => pointed(x, 0.645, 0.13, 0.22));
  const shafts = (s: number): Ring[] => [0.715, 0.765, 0.815, 0.865].map((x) => box(x * s, 0.07, 0.03, 0.5));
  return {
    layers: [
      stand(-0.58, [{ shapes: [{ ring: rect(-0.5, 0, 0.5, 1.02) }], tone: { top: mood.top, low: mood.low, glow: 0.5 } }]),
      stand(-0.5, [
        ...k.wall({ high: (x) => 1.2 - 0.42 * Math.abs(x) ** 1.6, colour: shift(stone, -0.1), holes: windows, pattern: 'blocks', far: 0.16 }),
        ...glass.map((colour, n): Card => ({ shapes: panes[n].map((ring) => ({ ring })), tone: { top: colour, glow: mood.time === 'night' ? 0.75 : 1.7 }, lift: 0.004 + n * 0.001, thick: 0.004, ...(n === 0 && { shine: { at: [0, 0.72], wide: 1.1, much: 0.3, colour: mood.time === 'night' ? '#7f9ad0' : '#ffe0a8' } }) })),
        card('#33303a', windows.map((w, n) => frame(w, n ? 3 : 4, Math.round((n ? 0.5 : 0.66) / 0.055), 0.006, 0.006)), 0.012),
        card(shift(stone, 0.05), windows.map((w) => ({ ring: grown(w, 0.03), holes: [grown(w, 0.002)] })), 0.02, 0.1),
        // The altar.
        card('#8a6a4c', [box(0, 0, 0.62, 0.05), box(0, 0.05, 0.5, 0.035)], 0.05, 0.05),
        card('#fbf3e0', [bows(-0.2, 0.2, 0.13, 0.225, 7, 0.02), box(0, 0.08, 0.36, 0.1)], 0.066),
        card('#a8323a', [box(-0.09, 0.075, 0.05, 0.15), box(0.09, 0.075, 0.05, 0.15)], 0.076),
        card('#d3a243', [box(0, 0.225, 0.02, 0.19), box(0, 0.342, 0.11, 0.02), box(0, 0.225, 0.07, 0.016)], 0.07),
        ...k.candles([[-0.17, 0.225, 0.07], [-0.12, 0.225, 0.05], [0.12, 0.225, 0.05], [0.17, 0.225, 0.07]], 0.068, 0.45, 0.25),
      ]),
      stand(-0.4, [
        card(stone, [gate((x) => 1.1 - 0.24 * Math.abs(x) ** 1.8, round)], 0, 0.1, { high: 0.9 }),
        card(shift(stone, 0.06), [ribbon([...round.slice(1), round[0]], 0.04)], 0.012, 0.06),
        card(shift(stone, 0.035), blocksAround(d, round), 0.004, 0.08, { high: 0.9 }),
      ]),
      stand(-0.21, [
        card(shift(stone, 0.05), [...side(1), ...side(-1)], 0, 0, { high: 0.8 }),
        card(shift(stone, 0.12), [...shafts(1), ...shafts(-1), ...both([ribbon([[0.69, 0.62], ...inside.slice(1)].map(([x, y]) => [x + 0.012, y] as const), 0.026), line(20, (t) => { const x = 0.45 + 0.96 * Math.min(t, 1 - t); return [x, vault(x) - (t > 0.5 ? 0.028 : 0)] as [number, number]; })])], 0.01, 0, { high: 0.8 }),
        card(shift(stone, -0.04), [...both([rect(0.67, 0, 0.93, 0.07), rect(0.67, 0.57, 0.93, 0.62)]), ...niches.map((w) => ({ ring: grown(w, 0.018), holes: [grown(w, 0.001)] }))], 0.018),
        { ...card(glass[0], niches, 0.008), tone: { top: glass[0], low: glass[3], high: 0.85, glow: mood.time === 'night' ? 0.6 : 1.3 }, thick: 0.004 },
        card('#f3dfa8', niches.flatMap((w): Shape[] => { const [l, b, r] = bounds(w); const x = (l + r) / 2; return [turned(x, b, [[0.04, 0], [0.028, 0.05], [0.032, 0.1], [0.022, 0.124], [0.001, 0.13]], 1, 3), circle(x, b + 0.143, 0.014, 14), { ring: circle(x, b + 0.146, 0.03, 18), holes: [circle(x, b + 0.146, 0.022, 18)] }]; }), 0.014),
        // Two small lamps that never go out.
        card('#d3a243', both([ribbon([[0.5, 0.94], [0.5, 0.62]], 0.004), ribbon([[0.5, 0.66], [0.462, 0.585]], 0.004), ribbon([[0.5, 0.66], [0.538, 0.585]], 0.004), turned(0.5, 0.52, [[0.001, -0.02], [0.008, -0.004], [0.028, 0.008], [0.043, 0.034], [0.046, 0.06], [0.053, 0.066], [0.053, 0.074]])]), 0.052),
        ...[-0.5, 0.5].map((x, n) => k.glows('#ff8a4a', [turned(x, 0.565, [[0.03, 0], [0.034, 0.03], [0.022, 0.056], [0.001, 0.062]], 1, 3)], 0.042 + n * 0.002, [x, 0.6, 0.55, 0.5, '#ff9a55'], { always: true })),
      ]),
      stand(0.04, [...pew(-0.76, 0.32, 0.17, 0.01), ...pew(0.76, 0.32, 0.17, 0.01)]),
      stand(0.28, [...pew(-0.76, 0.34, 0.19, 0.01), ...pew(0.76, 0.34, 0.19, 0.01)]),
      stand(0.47, [...pew(-0.72, 0.4, 0.2, 0.01), ...pew(0.72, 0.4, 0.2, 0.01)]),
    ],
    ground: { ...k.floor('#a99a86', 'tiles'), rug: rug(k, '#8a2b35', '#d9b05a', { wide: 0.2, deep: 2, at: 0.5 }) },
    rows: { ...k.rows(0.52, 0.7), front: k.row(0.22, 0, 0.36, [[-1, -0.5], [0.5, 1]]) },
    falls: 'dust',
    fire: k.burning([0, 0.4, -0.2], 1.25, '#ffc988'),
  };
});

const prison = room('in prison, locked up in a cell', (k) => {
  const { d, mood, card } = k;
  const stone = pick(d, ['#7f8a92', '#8a8478', '#75857f']);
  const window = box(0.2, 0.66, 0.26, 0.24);
  const iron = '#34363c';
  const bars = (l: number, r: number, high: number): Shape[] => [...many(Math.round((r - l) / 0.075) + 1, (_, t) => box(l + (r - l) * t, 0, 0.018, high)), rect(l - 0.02, 0.1, r + 0.02, 0.124), rect(l - 0.02, high - 0.1, r + 0.02, high - 0.076)];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.16, 0.82], [0.24, 0.82]], land: 'none', from: 0.6 })),
      stand(-0.5, [
        ...k.wall({ high: 1.04, colour: stone, holes: [window], pattern: 'blocks', far: 0.2 }),
        card(shift(stone, 0.07), [{ ring: box(0.2, 0.63, 0.34, 0.3), holes: [box(0.2, 0.662, 0.256, 0.236)] }], 0.016, 0.1),
        card(iron, [...many(4, (n) => box(0.11 + n * 0.06, 0.65, 0.014, 0.26)), box(0.2, 0.77, 0.28, 0.012)], 0.012),
        // How many days it has been.
        card('#e8e2d0', [[0.52, 0.5], [0.61, 0.5], [0.52, 0.4], [0.61, 0.4]].flatMap(([x, y]) => [...many(4, (n) => ribbon([[x + n * 0.014, y], [x + 0.003 + n * 0.014, y + 0.065]], 0.005)), ribbon([[x - 0.012, y + 0.015], [x + 0.056, y + 0.05]], 0.005)]), 0.012),
        // The light that falls in: a pale cone on the wall, and in it paler rays between the shadows of the bars.
        ...([[0.2, 0.004, [[0.075, 0.65], [0.325, 0.65], [0.44, 0], [-0.26, 0]]], [0.42, 0.01, many(5, (n) => [[0.078 + n * 0.053, 0.65], [0.104 + n * 0.053, 0.65], [-0.105 + n * 0.132, 0], [-0.2 + n * 0.132, 0]])]] as [number, number, Ring | Ring[]][]).map(([pale, lift, rays], n): Card => ({ ...card(blend(stone, mood.sun, pale), n ? (rays as Ring[]) : [rays as Ring], lift, 0.12, { high: 0.7, thick: 0.004 }), ...(n && { shine: { at: [0.18, 0.62], wide: 0.7, much: 0.35, colour: mood.sun } }) })),
        // The door, with its little hatch.
        card('#5b4a42', [arch(-0.5, 0, 0.32, 0.62, 14)], 0.014),
        card(iron, [{ ring: grown(arch(-0.5, 0, 0.32, 0.62, 14), 0.012).map(([x, y]): Point => [x, Math.max(0, y)]), holes: [arch(-0.5, 0.012, 0.3, 0.59, 14)] }, box(-0.5, 0.12, 0.3, 0.03), box(-0.5, 0.46, 0.3, 0.03), ...many(4, (n) => box(-0.545 + n * 0.03, 0.33, 0.008, 0.08)), { ring: box(-0.5, 0.32, 0.13, 0.1), holes: [box(-0.5, 0.332, 0.106, 0.076)] }, circle(-0.39, 0.27, 0.018, 12)], 0.03),
        k.glows('#ffc873', [box(-0.5, 0.33, 0.11, 0.08)], 0.022, [-0.5, 0.37, 0.4, 0.35]),
      ]),
      stand(-0.38, [
        card('#6b4a34', [rect(0.42, 0.13, 0.9, 0.155), ribbon([[0.46, 0], [0.46, 0.14]], 0.022), ribbon([[0.86, 0], [0.86, 0.14]], 0.022)], 0.02, 0, { part: 'bunk' }),
        card('#d9ccb0', [soft([[0.42, 0.155], [0.42, 0.18], [0.66, 0.187], [0.9, 0.18], [0.9, 0.155]]), soft([[0.75, 0.17], [0.75, 0.22], [0.82, 0.232], [0.89, 0.215], [0.89, 0.17]], 4)], 0.012, 0, { part: 'bunk' }),
        card('#a85240', [[...flow([[0.43, 0.17], [0.44, 0.205], [0.56, 0.21], [0.7, 0.2], [0.71, 0.13]], 5), ...line(18, (t) => [0.71 - 0.28 * t, 0.075 - 0.012 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number])]], 0.03, 0, { part: 'bunk' }),
        card('#d9a05c', [rect(0.435, 0.095, 0.706, 0.107), rect(0.66, 0.08, 0.674, 0.2)], 0.037, 0, { part: 'bunk' }),
        card(iron, [ribbon([[0.47, 0.155], [0.53, 0.42]], 0.008), ribbon([[0.76, 0.155], [0.72, 0.42]], 0.008)], 0.008, 0, { part: 'bunk' }),
      ]),
      stand(-0.21, [
        card(shift(stone, -0.07), [[[-0.93, 0], [-0.76, 0], [-0.77, 0.2], [-0.75, 0.4], [-0.78, 0.6], [-0.76, 0.98], [-0.93, 0.98]], [[0.93, 0], [0.8, 0], [0.81, 0.3], [0.79, 0.5], [0.81, 0.98], [0.93, 0.98]]], 0),
        card(shift(stone, 0), many(9, (n) => rect(n % 2 ? -0.92 : -0.86, 0.03 + n * 0.103, n % 2 ? -0.86 : -0.79, 0.115 + n * 0.103)).concat(many(9, (n) => rect(0.83, 0.03 + n * 0.103, 0.92, 0.115 + n * 0.103))), 0.006),
        card(iron, [{ ring: circle(-0.83, 0.7, 0.022, 14), holes: [circle(-0.83, 0.7, 0.014, 14)] }, ...many(6, (n) => ({ ring: circle(-0.83, 0.668 - n * 0.034, 0.018, 12, 1.15), holes: [circle(-0.83, 0.668 - n * 0.034, 0.01, 12, 1.2)] })), { ring: circle(-0.83, 0.44, 0.036, 18), holes: [circle(-0.83, 0.44, 0.024, 18)] }], 0.02, 0, { part: 'chain', move: { how: 'rock', far: 0.05, takes: 3.4, about: [-0.83, 0.72] } }),
      ]),
      stand(0.47, [
        card(iron, [...bars(-0.9, -0.66, 0.5), ...bars(0.7, 0.9, 0.5), box(-0.66, 0, 0.034, 0.54), box(0.7, 0, 0.034, 0.54)], 0.02, 0, { part: 'bars' }),
        // Its only friend.
        card('#5a4c48', [soft([[-0.44, 0], [-0.45, 0.04], [-0.4, 0.07], [-0.34, 0.055], [-0.3, 0.03], [-0.29, 0.014], [-0.33, 0]]), circle(-0.345, 0.063, 0.013, 10), ribbon(flow([[-0.44, 0.012], [-0.5, 0.01], [-0.53, 0.04], [-0.58, 0.03]], 5), 0.009, 0.003)], 0.01, 0, { part: 'rat' }),
      ]),
    ],
    ground: k.floor('#7d7a74', 'stones'),
    rows: { ...k.rows(0.7, 0.6), back: k.row(-0.28, 0.12, 0.25, [[0.36, 1], [-1, -0.72]]), front: k.row(0.24, 0, 0.36, [[-1, -0.6], [0.66, 1]]) },
    falls: 'dust',
    fire: k.burning([-0.45, 0.4, -0.25], 0.55),
  };
});

/** Glass with something in it: what is inside shines a little. */
const FLASK: Point[] = [[0.42, 0], [0.46, 0.05], [0.13, 0.62], [0.13, 0.94], [0.19, 0.96], [0.19, 1]];
const BULB: Point[] = [[0.18, 0], [0.36, 0.1], [0.42, 0.3], [0.32, 0.5], [0.12, 0.62], [0.12, 0.94], [0.18, 0.96], [0.18, 1]];
const TUBE: Point[] = [[0.1, 0], [0.16, 0.06], [0.16, 0.95], [0.22, 0.97], [0.22, 1]];

const laboratory = room('in a laboratory, an inventor or mad scientist, an alchemist', (k) => {
  const { d, card, glows } = k;
  const [paper, tile, brew] = pick(d, [['#3f6a70', '#dfe6d6', '#7fd66b'], ['#5a4f78', '#d8d3e0', '#4fd0c0'], ['#7a5a48', '#e8dcc0', '#e86aa0']] as const);
  const window = arch(-0.56, 0.4, 0.34, 0.5, 14);
  const brews = [brew, '#f0a63c', '#e25a4a', '#4f9fd8'];
  const glass = (all: [number, number, number, Point[], number][], lift: number): Card[] => [
    card('#d9ebe6', all.map(([x, y, size, form]) => turned(x, y, form, size, form === BULB ? 3 : 0)), lift, 0.02),
    ...brews.map((colour, n) => glows(colour, all.filter((a) => a[4] === n).map(([x, y, size, form]) => within(moved(turned(0, 0.04, form, 0.86, form === BULB ? 3 : 0), x, y, size), [x - size, y, x + size, y + size * 0.5])), lift + 0.007, undefined)).filter((c) => c.shapes.length),
  ];
  const [cx, cy] = [0.8, 0.52];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.62, 0.78], [-0.5, 0.78]], land: 'town', from: 0.48 })),
      stand(-0.5, [
        ...k.wall({ high: 1.04, colour: paper, holes: [window], pattern: 'stripes', from: 0.34, edge: shift(paper, -0.1) }),
        card(tile, many(30 * 5, (n) => box(-0.897 + (n % 30) * 0.0618, 0.01 + Math.floor(n / 30) * 0.062, 0.056, 0.056)), 0.01, 0.12),
        card('#8a5534', [rect(-HALF, 0.325, HALF, 0.345)], 0.02, 0.05),
        card('#2f3a40', [frame(window, 3, 4, 0.01, 0.02)], 0.024),
        // Two shelves full of what may not be drunk.
        card('#8a5534', [rect(-0.2, 0.6, 0.5, 0.618), rect(-0.2, 0.8, 0.5, 0.818), ...[-0.14, 0.44].flatMap((x) => [rect(x, 0.57, x + 0.014, 0.6), rect(x, 0.77, x + 0.014, 0.8)])], 0.05, 0.03),
        ...glass(many(12, (n) => [-0.15 + (n % 6) * 0.115 + between(d, -0.01, 0.01), n < 6 ? 0.618 : 0.818, between(d, 0.1, 0.135), [FLASK, BULB, TUBE][Math.floor(d() * 3)], n % 4]), 0.034),
      ]),
      stand(-0.36, [
        card('#6d432b', [rect(-0.28, 0.0, -0.22, 0.2), rect(0.48, 0, 0.54, 0.2), rect(-0.22, 0.05, 0.48, 0.08)], 0.006),
        card('#a8693e', [rect(-0.32, 0.2, 0.58, 0.225)], 0.02),
        // It drips from the one into the other, over a small flame.
        ...glass([[-0.16, 0.3, 0.2, BULB, 0], [0.26, 0.225, 0.19, FLASK, 1], [0.44, 0.225, 0.13, TUBE, 0], [0.49, 0.225, 0.13, TUBE, 1]], 0.024),
        card('#d9ebe6', [ribbon(flow([[-0.16, 0.49], [-0.13, 0.53], [-0.06, 0.5], [0, 0.44]], 6), 0.013), ribbon(line(60, (t) => [0.02 + t * 0.17 + 0.012 * Math.cos(t * 40), 0.43 - t * 0.02 + 0.028 * Math.sin(t * 40)] as [number, number]), 0.008), ribbon(flow([[0.18, 0.42], [0.24, 0.45], [0.26, 0.4]], 6), 0.012)], 0.04),
        card('#2f3a40', [box(-0.16, 0.29, 0.13, 0.01), ribbon([[-0.21, 0.225], [-0.2, 0.29]], 0.009), ribbon([[-0.11, 0.225], [-0.12, 0.29]], 0.009), box(-0.16, 0.225, 0.03, 0.02)], 0.03),
        glows('#ffb02e', [flame(-0.16, 0.243, 0.05)], 0.036, [-0.16, 0.27, 0.45, 0.4], { always: true, move: { how: 'rock', far: 0.1, takes: 0.8, about: [-0.16, 0.243] } }),
        glows(brew, many(6, (n) => circle(-0.16 + between(d, -0.035, 0.035), 0.56 + n * 0.035, between(d, 0.007, 0.014), 12)), 0.03, [-0.16, 0.4, 0.6, 0.35, brew], { move: { how: 'bob', far: 0.025, takes: 3 } }),
      ]),
      stand(-0.21, [
        // The machine: a coil with a ball on top, and lightning.
        card('#4a3a34', [turned(cx, 0, [[0.12, 0], [0.12, 0.05], [0.1, 0.06], [0.1, 0.16], [0.06, 0.18], [0.06, 0.2]])], 0.01, 0, { part: 'coil' }),
        card('#c9743a', many(9, (n) => box(cx, 0.2 + n * 0.028, 0.085, 0.02)), 0.016, 0, { part: 'coil' }),
        card('#d9d2c0', [turned(cx, 0.45, [[0.03, 0], [0.09, 0.03], [0.11, 0.07], [0.09, 0.11], [0.001, 0.135]], 1, 4), circle(cx - 0.045, 0.11, 0.028, 18), circle(cx + 0.045, 0.11, 0.028, 18)], 0.022, 0, { part: 'coil' }),
        glows('#bfe4ff', [[[0.7, 0.6], [0.65, 0.68], [0.68, 0.685], [0.6, 0.8], [0.66, 0.7], [0.63, 0.695], [0.69, 0.59]], [[0.85, 0.62], [0.9, 0.72], [0.86, 0.73], [0.92, 0.85], [0.83, 0.72], [0.87, 0.71], [0.83, 0.62]]] as Ring[], 0.014, [cx, cy + 0.08, 0.7, 0.5, '#8fc4ff'], { always: true, part: 'coil', move: { how: 'rock', far: 0.07, takes: 0.7, about: [cx, cy] } }),
        ...k.books([[-0.92, 0.01, -0.74, 0.52, 3]], 0.01, '#8a5534', 0, ['#a8402f', '#c99a45']),
        ...glass([[-0.87, 0.565, 0.16, FLASK, 2], [-0.78, 0.565, 0.12, BULB, 2]], 0.012),
      ]),
      stand(0.43, [
        // A microscope, and the great flask.
        card('#6d432b', [rect(-0.92, 0.1, -0.56, 0.125), rect(-0.89, 0, -0.86, 0.1), rect(-0.62, 0, -0.59, 0.1)], 0.01),
        card('#2f3a40', [soft([[-0.84, 0.125], [-0.84, 0.15], [-0.68, 0.15], [-0.68, 0.125]]), ribbon(flow([[-0.72, 0.14], [-0.67, 0.22], [-0.7, 0.31], [-0.76, 0.34]], 6), 0.026), box(-0.775, 0.19, 0.12, 0.014)], 0.02, 0, { part: 'microscope' }),
        card('#d3a243', [ribbon([[-0.79, 0.215], [-0.75, 0.35]], 0.034), ribbon([[-0.752, 0.345], [-0.735, 0.4]], 0.024), circle(-0.69, 0.235, 0.018, 14)], 0.03, 0, { part: 'microscope' }),
        ...glass([[0.74, 0, 0.42, BULB, 0]], 0.014),
        card('#f3fbf0', many(7, () => circle(0.74 + between(d, -0.09, 0.09), between(d, 0.06, 0.17), between(d, 0.007, 0.015), 12)), 0.032, 0, { move: { how: 'bob', far: 0.015, takes: 2.6 }, thick: 0.004 }),
      ]),
    ],
    ground: k.floor('#8a8f8a', 'tiles'),
    rows: { ...k.rows(0.64), front: k.row(0.26, 0, 0.36, [[-1, -0.5], [0.52, 1]]) },
    fire: k.burning([-0.1, 0.35, -0.15], 0.8, blend(brew, '#ffd9a0', 0.55)),
  };
});

const hospital = room('in a hospital, ill in bed, a doctor or a nurse at work', (k) => {
  const { card } = k;
  const [paper, blanket] = pick(k.d, [['#a9ccc0', '#4f86a0'], ['#e6d6b0', '#b5574a'], ['#a9c3d6', '#5f8f7a']] as const);
  const windows = [-0.46, 0, 0.46].map((x) => arch(x, 0.44, 0.24, 0.48, 12));
  const beds = (at: number[], lift: number): Card[] => {
    const all = (rings: Ring[]) => at.flatMap((x) => rings.map((r) => moved(r, x, 0)));
    return [
      card('#f7f4ea', [...at.map((x) => ({ ring: arch(x, 0.02, 0.34, 0.4, 14), holes: [arch(x, 0.24, 0.31, 0.165, 14)] })), ...all([-0.09, -0.03, 0.03, 0.09].map((a) => box(a, 0.2, 0.01, 0.2)))], lift, 0.03, { part: 'beds' }),
      card('#ffffff', all([soft([[-0.11, 0.2], [-0.12, 0.26], [0, 0.285], [0.12, 0.26], [0.11, 0.2]])]), lift + 0.012, 0, { part: 'beds' }),
      card(blanket, all([[[-0.165, 0.04], [0.165, 0.04], [0.15, 0.21], [-0.15, 0.21]]]), lift + 0.022, 0, { part: 'beds' }),
      card('#fbf8ee', all([soft([[-0.15, 0.185], [-0.15, 0.22], [0, 0.23], [0.15, 0.22], [0.15, 0.185], [0, 0.195]]), box(-0.165, 0, 0.018, 0.15), box(0.165, 0, 0.018, 0.15), box(0, 0.13, 0.33, 0.016), box(0, 0.045, 0.33, 0.012)]), lift + 0.032, 0, { part: 'beds' }),
    ];
  };
  const screen = (x: number, wide: number, low: number, high: number, lift: number): Card[] => [
    card(shift(paper, 0.05), [bows(x - wide / 2, x + wide / 2, low, high, 5, 0.012)], lift, 0, { move: { how: 'rock', far: 0.006, takes: 5, about: [x, high] } }),
    card(shift(paper, -0.04), many(5, (_, t) => ribbon([[x + (t - 0.5) * wide * 0.8, low + 0.01], [x + (t - 0.5) * wide * 0.8, high]], 0.014, 0.006)), lift + 0.004, 0, { move: { how: 'rock', far: 0.006, takes: 5, about: [x, high] } }),
    card('#7c868a', [box(x, high, wide + 0.05, 0.016), box(x - wide / 2 - 0.012, 0, 0.014, high + 0.02), box(x + wide / 2 + 0.012, 0, 0.014, high + 0.02)], lift + 0.012),
  ];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.46, 0.8], [0.46, 0.8]], from: 0.5 })),
      stand(-0.5, [
        ...k.wall({ high: 1.06, colour: paper, holes: windows, pattern: 'none', edge: '#f7f4ea' }),
        card('#f4efe0', [rect(-HALF, 0, HALF, 0.36)], 0.008, 0.12),
        card(shift(paper, -0.12), [rect(-HALF, 0.36, HALF, 0.385), rect(-HALF, 0, HALF, 0.04)], 0.014, 0.08),
        card('#fbf8ee', windows.map((w) => frame(w, 2, 4)), 0.022),
        card(shift(paper, -0.12), [{ ring: circle(-0.76, 0.76, 0.066, 28), holes: [circle(-0.76, 0.76, 0.053, 28)] }, ribbon([[-0.76, 0.76], [-0.76, 0.8]], 0.008), ribbon([[-0.76, 0.76], [-0.73, 0.75]], 0.008)], 0.03),
        card('#fffdf5', [circle(-0.76, 0.76, 0.06, 28)], 0.02),
        // Charts: how the fever went.
        card('#fffdf5', [box(-0.23, 0.5, 0.11, 0.15), box(0.23, 0.5, 0.11, 0.15), box(0.77, 0.6, 0.2, 0.26)], 0.022),
        card('#c0463c', [ribbon([[-0.27, 0.54], [-0.25, 0.58], [-0.23, 0.55], [-0.21, 0.61], [-0.19, 0.57]], 0.007), ribbon([[0.19, 0.6], [0.21, 0.56], [0.23, 0.59], [0.25, 0.54], [0.27, 0.55]], 0.007), box(0.77, 0.64, 0.05, 0.18), box(0.77, 0.705, 0.15, 0.05)], 0.03),
      ]),
      stand(-0.36, [
        ...beds([-0.46, 0.02, 0.5], 0.01),
        card('#c9a06a', [-0.22, 0.26].flatMap((x) => [box(x, 0, 0.11, 0.15), box(x, 0.15, 0.13, 0.014)]), 0.012),
        card('#4f86a0', [turned(-0.24, 0.164, TUBE, 0.09), turned(0.28, 0.164, BULB, 0.09, 3)], 0.02),
        k.shade(-0.2, 0.23, 0.08, '#ffe0a0', 0.03, 0.6),
        card('#d3a243', [box(-0.2, 0.164, 0.01, 0.07), box(-0.2, 0.164, 0.05, 0.01)], 0.022),
        card('#c0463c', [circle(0.24, 0.225, 0.016, 12), circle(0.262, 0.24, 0.016, 12), circle(0.222, 0.245, 0.014, 12)], 0.026),
        card('#4f7f56', [ribbon([[0.24, 0.164], [0.24, 0.22]], 0.006), ribbon([[0.25, 0.164], [0.262, 0.235]], 0.005), box(0.245, 0.164, 0.03, 0.035)], 0.022),
      ]),
      stand(-0.21, [...screen(-0.8, 0.22, 0.08, 0.74, 0.01), ...screen(0.82, 0.2, 0.08, 0.74, 0.01)]),
      stand(0.42, [
        // The trolley, and a drip on wheels.
        card('#6f7f88', [rect(0.55, 0.055, 0.91, 0.08), ...[0.565, 0.895].flatMap((x) => [box(x, 0.02, 0.018, 0.2), circle(x, 0.02, 0.022, 16)]), ribbon(flow([[0.895, 0.2], [0.93, 0.225], [0.93, 0.27]], 4), 0.016)], 0.012, 0, { part: 'trolley' }),
        card('#fffdf5', [bows(0.545, 0.915, 0.165, 0.225, 6, 0.02), box(0.66, 0.08, 0.15, 0.07)], 0.02, 0, { part: 'trolley' }),
        card('#c0463c', [turned(0.72, 0.225, TUBE, 0.15), box(0.66, 0.108, 0.05, 0.014), box(0.66, 0.09, 0.014, 0.05), rect(0.59, 0.225, 0.68, 0.28)], 0.028, 0, { part: 'trolley' }),
        card('#fffdf5', [box(0.635, 0.246, 0.036, 0.011), box(0.635, 0.234, 0.011, 0.036), box(0.72, 0.27, 0.05, 0.035)], 0.035, 0, { part: 'trolley' }),
        card('#4f86a0', [turned(0.83, 0.225, BULB, 0.17, 3), turned(0.82, 0.08, FLASK, 0.09)], 0.026, 0, { part: 'trolley' }),
        card('#8f9ba0', [box(-0.76, 0.02, 0.014, 0.5), box(-0.76, 0.5, 0.14, 0.012), ribbon([[-0.84, 0.01], [-0.76, 0.05], [-0.68, 0.01]], 0.014)], 0.012, 0, { part: 'drip' }),
        card('#8cc3cf', [soft([[-0.845, 0.36], [-0.87, 0.4], [-0.87, 0.48], [-0.82, 0.505], [-0.77, 0.48], [-0.77, 0.4], [-0.795, 0.36]])], 0.022, 0, { part: 'drip' }),
        card('#c0463c', [ribbon(flow([[-0.82, 0.38], [-0.82, 0.28], [-0.72, 0.2], [-0.62, 0.24], [-0.58, 0.1]], 6), 0.007)], 0.028, 0, { part: 'drip' }),
      ]),
    ],
    ground: k.floor('#b9c4ba', 'tiles'),
    rows: { ...k.rows(0.66), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [0.5, 1]]) },
    fire: k.burning([-0.2, 0.35, -0.15], 0.6, '#ffdca8'),
  };
});

const theatre = room('on stage or in a theatre, an opera, a play', (k) => {
  const { d, card, glows, mood } = k;
  const red = pick(d, ['#a8262f', '#a8262f', '#8c2a4a', '#1f5f5a']);
  const gold = '#d3a243';
  const night = d() < 0.5; // in the play, not in the world
  const [top, low, hill] = night ? ['#22386b', '#7f86b8', '#2f4a6b'] : ['#5fa3b8', '#f3dcae', '#5f8a5c'];
  const front = (r: Ring) => r.map(([x, y]): Point => [x, Math.max(0, y)]);
  const mouth: Ring = [[0.62, 0], [-0.62, 0], ...line(30, (t) => { const a = Math.PI * (1 - t); return [0.62 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5, 0.58 + 0.26 * Math.sin(a) ** 0.8] as [number, number]; })];
  const opening: Ring = [mouth[1], mouth[0], ...[...mouth.slice(2)].reverse()];
  const box2 = (s: number, y: number): { red: Ring[]; dark: Ring[]; gold: Shape[] } => ({
    dark: [arch(s * 0.79, y + 0.07, 0.17, 0.24, 10)],
    red: [bows(s * 0.79 - 0.1, s * 0.79 + 0.1, y - 0.0, y + 0.08, 4, 0.018)],
    gold: [box(s * 0.79, y + 0.075, 0.22, 0.018), { ring: grown(arch(s * 0.79, y + 0.07, 0.17, 0.24, 10), 0.014), holes: [arch(s * 0.79, y + 0.071, 0.168, 0.236, 10)] }],
  });
  /** The painted cloth stands in the light of the stage. */
  const lamplit = (c: Card): Card => ({ ...c, tone: { ...c.tone, glow: 0.4 } });
  const seats = [box2(-1, 0.1), box2(1, 0.1), box2(-1, 0.48), box2(1, 0.48)];
  return {
    layers: [
      // What is painted on the cloth at the back.
      stand(-0.6, [
        { shapes: [{ ring: rect(-0.64, 0, 0.64, 0.86) }], tone: { ...mood.tone(top), low: mood.tone(low).top, high: 0.75, glow: 0.45 } },
        ...(night ? [glows('#fff0c0', many(26, () => star(between(d, -0.55, 0.55), between(d, 0.42, 0.8), between(d, 0.008, 0.018))), 0.006, undefined, { always: true })] : []),
        glows(night ? '#fff0c8' : '#ffc85a', [night ? [...line(26, (t) => [0.26 + 0.1 * Math.cos(-1.2 + t * 4.4), 0.62 + 0.1 * Math.sin(-1.2 + t * 4.4)] as [number, number]), ...line(20, (t) => [0.296 + 0.086 * Math.cos(3.35 - t * 4.7), 0.632 + 0.086 * Math.sin(3.35 - t * 4.7)] as [number, number]).slice(1, -1)] : star(0.26, 0.62, 0.13, 14, 0.7)], 0.02, [0.26, 0.62, 0.6, 0.35], { always: true, part: 'sun', move: { how: 'bob', far: 0.012, takes: 6 } }),
        lamplit(card(hill, [hills(d, 0.66, 0.2, 0.42, 2.6)], 0.03, 0.2)),
      ]),
      stand(-0.5, [
        card('#f7efdc', [cloud(d, -0.3, 0.6, 0.3, 4), cloud(d, 0.4, 0.5, 0.24, 4), ribbon([[-0.36, 0.62], [-0.36, 0.95]], 0.004), ribbon([[-0.24, 0.62], [-0.24, 0.95]], 0.004)], 0.01, 0, { move: { how: 'drift', far: 0.03, takes: 9 } }),
        lamplit(card(shift(hill, -0.08), [hills(d, 0.7, 0.08, 0.26, 3.4)], 0.02, 0.05)),
        card(night ? '#e8cf9a' : '#c9743a', [rect(-0.4, 0.16, -0.24, 0.32), [[-0.42, 0.32], [-0.22, 0.32], [-0.22, 0.35], [-0.25, 0.35], [-0.25, 0.335], [-0.28, 0.335], [-0.28, 0.35], [-0.31, 0.35], [-0.31, 0.335], [-0.34, 0.335], [-0.34, 0.35], [-0.37, 0.35], [-0.37, 0.335], [-0.4, 0.335], [-0.4, 0.35], [-0.42, 0.35]], rect(-0.25, 0.16, -0.18, 0.42), [[-0.265, 0.42], [-0.165, 0.42], [-0.215, 0.52]]], 0.012, 0.05, { part: 'castle' }),
      ]),
      stand(-0.42, [
        ...[-1, 1].flatMap((s, n) => { const c = curtain(s * 0.68, -s * 0.34, 0.01, 0.9); return [card(red, [c.cloth], 0.01 + n * 0.002, 0, { high: 0.8, part: 'curtain' }), card(shift(red, -0.07), c.folds, 0.018 + n * 0.002, 0, { part: 'curtain' }), card(gold, [ribbon([[s * 0.67, 0.31], [s * 0.55, 0.335]], 0.024)], 0.026 + n * 0.002, 0, { part: 'curtain' })]; }),
        card(shift(red, 0.03), [bows(-0.64, 0.64, 0.74, 0.92, 7, 0.05)], 0.034, 0, { high: 0.95 }),
        card(gold, [ribbon(line(84, (t) => [-0.64 + 1.28 * t, 0.737 - 0.05 * Math.abs(Math.sin(t * 7 * Math.PI))] as [number, number]), 0.016)], 0.042),
      ]),
      stand(-0.36, [
        card(shift(red, -0.1), [gate((x) => 0.96 + 0.07 * Math.cos((x / HALF) * (Math.PI / 2)), opening)], 0.01, 0.04, { high: 0.9 }),
        card(gold, [ribbon([...opening.slice(1), opening[0]], 0.045), band((x) => 0.96 + 0.07 * Math.cos((x / HALF) * (Math.PI / 2)), -0.04, 0.014)], 0.022, 0.02, { high: 1.2 }),
        card(shift(gold, 0.08), [turned(0, 0.8, [[0.001, 0], [0.09, 0.05], [0.1, 0.13], [0.14, 0.18], [0.001, 0.2]], 1, 4), ...both([soft([[0.12, 0.86], [0.2, 0.9], [0.3, 0.87], [0.22, 0.93], [0.13, 0.95]])])], 0.034),
        card(red, both([soft([[0.045, 0.86], [0.012, 0.9], [0.03, 0.95], [0.06, 0.94], [0.075, 0.9]])]), 0.044),
      ]),
      stand(-0.21, [
        card(shift(red, -0.14), seats.flatMap((s) => s.dark), 0.012),
        card(shift(red, -0.05), [rect(-0.93, 0, -0.67, 0.9), rect(0.67, 0, 0.93, 0.9)], 0, 0, { high: 0.9 }),
        card(red, seats.flatMap((s) => s.red), 0.024),
        card(gold, [...seats.flatMap((s) => s.gold), rect(-0.93, 0.88, -0.65, 0.91), rect(0.65, 0.88, 0.93, 0.91)], 0.034),
        glows('#ffd67f', both([0.36, 0.74].map((y) => circle(0.79, y - 0.02, 0.024, 16))), 0.03, [-0.79, 0.34, 0.5, 0.35], { always: true }),
      ]),
      stand(0.4, [
        // Footlights along the edge of the stage.
        card(gold, many(9, (n) => front(circle(-0.8 + n * 0.2, 0.012, 0.05, 20))), 0.018, 0, { thick: 0.01 }),
        glows('#ffe09a', many(9, (n) => front(circle(-0.8 + n * 0.2, 0.012, 0.034, 18))), 0.008, [0, 0.04, 2, 0.25], { always: true }),
        card(shift(red, -0.12), [rect(-HALF, 0, HALF, 0.014)], 0.03),
      ]),
      stand(0.5, [
        card('#2a1c2a', [
          ...[-0.82, -0.6, 0.6, 0.81].flatMap((x, n) => { const size = 1 + (n % 2) * 0.14; return [turned(x, 0, [[0.105, 0], [0.095, 0.045], [0.06, 0.068], [0.026, 0.078], [0.024, 0.1]], size, 3), circle(x, 0.128 * size, 0.042 * size, 20, 1.12)]; }),
          // One hat, one bun with a feather.
          rect(-0.86, 0.158, -0.78, 0.168), rect(-0.848, 0.166, -0.792, 0.225), circle(0.6, 0.182, 0.02, 14), leaf(0.605, 0.18, 0.085, 1.1, 0.2),
        ], 0.02, 0, { part: 'public' }),
      ]),
    ],
    ground: k.floor('#b07a48', 'boards'),
    rows: { ...k.rows(0.6, 0.55), back: k.row(-0.3, 0.05, 0.25, [[-1, -0.52], [0.52, 1]]), front: k.row(0.22, 0, 0.36) },
    fire: k.burning([0, 0.5, 0.58], 1.1, '#ffd08a'),
  };
});

const inn = room('in an inn, a tavern, a pub, a bar', (k) => {
  const { d, card, glows } = k;
  const [plaster, wood] = pick(d, [['#e3c893', '#6b4029'], ['#c9a27a', '#5a3a2a'], ['#d9b98c', '#74452a']] as const);
  const window = box(0.0, 0.44, 0.36, 0.3);
  const light = shift(wood, 0.1);
  const barrel = (x: number, y: number, r: number): { wood: Ring; hoop: Shape; staves: Ring[] } => ({ wood: circle(x, y, r, 26), hoop: { ring: circle(x, y, r, 26), holes: [circle(x, y, r * 0.84, 26)] }, staves: [-0.45, 0, 0.45].map((s) => box(x + s * r, y - r * 0.7, 0.005, r * 1.4)) });
  const barrels = [barrel(-0.72, 0.135, 0.115), barrel(-0.47, 0.135, 0.115), barrel(-0.595, 0.34, 0.115)];
  const mugs = (all: [number, number, number][], lift: number): Card[] => [
    card('#c98a50', all.flatMap(([x, y, size]): Shape[] => [box(x, y, size * 0.6, size * 0.75), { ring: box(x + size * 0.38, y + size * 0.15, size * 0.32, size * 0.45), holes: [box(x + size * 0.36, y + size * 0.24, size * 0.18, size * 0.27)] }]), lift, 0, { part: 'mugs' }),
    card('#fdf6e3', all.map(([x, y, size]) => soft([[x - size * 0.34, y + size * 0.72], [x - size * 0.3, y + size * 0.92], [x, y + size], [x + size * 0.32, y + size * 0.9], [x + size * 0.34, y + size * 0.72]])), lift + 0.006, 0, { part: 'mugs' }),
  ];
  const lantern = (x: number, y: number, size: number, lift: number, top: number): Card[] => {
    const move = { how: 'rock', far: 0.06, takes: 4.2, about: [x, top] as [number, number] } as const;
    return [
      glows('#ffd27a', [moved(turned(0, 0.1, [[0.22, 0], [0.28, 0.6]]), x, y, size)], lift, [x, y + size * 0.4, 0.75, 0.5], { always: true, move, part: `lantern${x}` }),
      card('#33292a', [{ ring: moved(turned(0, 0, [[0.3, 0], [0.3, 0.09], [0.25, 0.1], [0.33, 0.7], [0.36, 0.72], [0.1, 0.95], [0.06, 1.05]]), x, y, size), holes: [-1, 1].map((s) => moved([[s * 0.03, 0.14], [s * 0.2, 0.14], [s * 0.26, 0.64], [s * 0.03, 0.64]], x, y, size)) }, box(x, y + size, 0.007, top - y - size)], lift + 0.008, 0, { move, part: `lantern${x}` }),
    ];
  };
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.08, 0.68], [0.08, 0.68]], from: 0.46, high: 0.86 })),
      stand(-0.5, [
        ...k.wall({ high: 0.98, colour: plaster, holes: [window], pattern: 'none' }),
        // Timber, as in an old house.
        card(wood, [...[-0.9, -0.26, 0.26, 0.9].map((x) => box(x, 0, 0.055, 0.98)), rect(-HALF, 0.8, HALF, 0.86), rect(-0.28, 0.37, 0.28, 0.42), ribbon([[-0.88, 0.55], [-0.66, 0.82]], 0.045), ribbon([[0.88, 0.55], [0.66, 0.82]], 0.045), rect(-HALF, 0.93, HALF, 1)], 0.014, 0.06),
        card('#3a2a22', [frame(window, 5, 4, 0.007, 0.014)], 0.02),
        ...k.drapes(0, 0.42, 0.42, 0.78, '#b5432f', 0.026),
        // The good bottles.
        card(light, [rect(-0.8, 0.58, -0.32, 0.6), rect(0.34, 0.66, 0.82, 0.68)], 0.05, 0.03),
        ...['#3f6b4a', '#a8432f', '#d9a347'].map((colour, n) => card(colour, many(5, (m) => turned(-0.755 + (m * 3 + n) * 0.0285, 0.6, [[0.012, 0], [0.013, 0.07], [0.005, 0.095], [0.005, 0.12 + (m % 2) * 0.02]])), 0.03 + n * 0.003, 0.03)),
        card('#d8d2c0', many(5, (m) => turned(0.4 + m * 0.09, 0.68, [[0.026, 0], [0.032, 0.05], [0.03, 0.075]])), 0.036, 0.03),
      ]),
      stand(-0.4, [
        card(shift(wood, -0.04), [rect(-HALF, 0.94, HALF, 1.03), ribbon([[-0.86, 0.66], [-0.62, 0.95]], 0.05), ribbon([[0.86, 0.66], [0.62, 0.95]], 0.05), box(-0.88, 0, 0.07, 0.96), box(0.88, 0, 0.07, 0.96)], 0.02),
        ...lantern(-0.3, 0.68, 0.14, 0.034, 0.95),
        ...lantern(0.24, 0.72, 0.12, 0.05, 0.95),
        // Barrels, and the hearth on the other side.
        card(light, barrels.map((b) => b.wood), 0.0, 0.02, { part: 'barrels' }),
        card(shift(light, -0.06), barrels.flatMap((b) => b.staves), 0.005, 0.02, { part: 'barrels' }),
        card('#3a2f2e', barrels.map((b) => b.hoop), 0.009, 0, { part: 'barrels' }),
        card('#d3a243', barrels.slice(0, 3).flatMap((b) => { const [x, y] = [bounds(b.wood)[0] + 0.115, bounds(b.wood)[1] + 0.05]; return [box(x, y, 0.016, 0.04), box(x, y + 0.036, 0.044, 0.01)]; }), 0.014, 0, { part: 'barrels' }),
        card(shift(wood, -0.06), [rect(-0.86, 0, -0.33, 0.03)], 0.016),
      ]),
      stand(-0.33, [
        card('#241a1c', [box(0.54, 0, 0.3, 0.27)], 0),
        ...k.fire(0.54, 0.03, 0.22, 0.2, 0.008),
        card('#8f8478', [{ ring: [[0.32, 0], [0.76, 0], [0.76, 0.34], [0.7, 0.4], [0.66, 0.72], [0.42, 0.72], [0.38, 0.4], [0.32, 0.34]], holes: [arch(0.54, 0.006, 0.28, 0.26)] }], 0.03),
        card('#a89c8c', [box(0.36, 0.05, 0.05, 0.04), box(0.72, 0.12, 0.05, 0.045), box(0.36, 0.2, 0.05, 0.04), box(0.5, 0.46, 0.08, 0.04), box(0.6, 0.54, 0.07, 0.04), box(0.49, 0.62, 0.07, 0.035), box(0.72, 0.03, 0.05, 0.035)], 0.037),
        card(wood, [box(0.54, 0.32, 0.5, 0.045)], 0.048),
        ...k.candles([[0.68, 0.365, 0.05]], 0.056),
      ]),
      stand(0.42, [
        card(light, [rect(-0.93, 0.16, -0.48, 0.185), ribbon([[-0.86, 0], [-0.62, 0.16]], 0.024), ribbon([[-0.62, 0], [-0.86, 0.16]], 0.024)], 0.01, 0, { part: 'table' }),
        ...mugs([[-0.82, 0.185, 0.1], [-0.57, 0.185, 0.1], [0.76, 0.25, 0.1]], 0.014),
        ...k.candles([[-0.7, 0.185, 0.07]], 0.03, 0.7),
        card(light, [turned(0.76, 0, [[0.1, 0], [0.13, 0.1], [0.13, 0.16], [0.105, 0.25]], 1, 4)], 0.01, 0, { part: 'cask' }),
        card('#3a2f2e', [turned(0.76, 0.045, [[0.118, 0], [0.126, 0.026]]), turned(0.76, 0.185, [[0.13, 0], [0.12, 0.026]])], 0.02, 0, { part: 'cask' }),
        card(shift(light, -0.08), [-0.055, 0, 0.055].map((x) => box(0.76 + x, 0.075, 0.006, 0.105)), 0.017, 0, { part: 'cask' }),
      ]),
    ],
    ground: k.floor('#94643e', 'boards'),
    rows: { ...k.rows(0.62, 0.55), back: k.row(-0.24, 0.1, 0.25, [[-1, -0.3], [0.32, 1]]), front: k.row(0.24, 0, 0.36, [[-1, -0.46], [0.6, 1]]) },
    fire: k.burning([0.44, 0.32, 0.12], 1.4),
  };
});

const office = room('in an office: a detective, a newspaper, a lawyer, business, the police', (k) => {
  const { card, glows } = k;
  const [paper, wood, chair] = pick(k.d, [['#6d7f6a', '#7a4a2c', '#8c3a2e'], ['#a5835a', '#5f3b2a', '#3f5f5a'], ['#5d7480', '#8a5534', '#8c3a2e']] as const);
  const window = box(0, 0.36, 0.66, 0.46);
  const slats = many(15, (n) => box(0, 0.8 - n * 0.0185, 0.645, 0.009));
  const pins: Point[] = [[0.56, 0.68], [0.7, 0.74], [0.84, 0.67], [0.6, 0.55], [0.77, 0.56]];
  const door = -0.58;
  /** The front page leans against the pile. */
  const page = (ring: Ring): Ring => ring.map(([x, y]) => [0.655 + x + y * 0.12, y - x * 0.12 + 0.012] as const);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.24, 0.57], [0.16, 0.57]], land: 'town', from: 0.42 })),
      stand(-0.5, [
        ...k.wall({ high: 1.02, colour: paper, holes: [window], pattern: 'none', edge: wood }),
        ...k.panelling(0.28, wood, 14),
        card(shift(wood, -0.05), [frame(window, 4, 1, 0.014), box(0, 0.325, 0.76, 0.022)], 0.026),
        card('#efe2c4', [...slats, ...[-0.22, 0.22].map((x) => box(x, 0.53, 0.005, 0.28)), box(0, 0.525, 0.65, 0.014), box(0, 0.81, 0.68, 0.035)], 0.04, 0.02, { move: { how: 'bob', far: 0.002, takes: 4 } }),
        // The door with the frosted glass: somebody is still up in the corridor.
        card(shift(wood, 0.04), [{ ring: box(door, 0, 0.3, 0.68), holes: [box(door, 0.33, 0.2, 0.28)] }, box(door, 0.09, 0.2, 0.16)], 0.03),
        card(shift(wood, -0.05), [{ ring: box(door, 0, 0.36, 0.72), holes: [box(door, 0.01, 0.296, 0.67)] }], 0.036),
        glows('#f4dca0', [box(door, 0.32, 0.22, 0.3)], 0.02, [door, 0.47, 0.5, 0.3]),
        card(shift(wood, -0.08), [box(door, 0.5, 0.13, 0.014), box(door, 0.465, 0.09, 0.012), circle(door + 0.12, 0.29, 0.016, 12)], 0.042),
        // The board where everything hangs together.
        card('#c9a06a', [box(0.7, 0.48, 0.38, 0.34)], 0.022, 0.05),
        card(shift(wood, -0.03), [{ ring: box(0.7, 0.465, 0.41, 0.37), holes: [box(0.7, 0.482, 0.376, 0.336)] }], 0.032, 0.05),
        card('#f6ecd4', pins.map(([x, y], n) => moved(box(0, 0, 0.075, n % 2 ? 0.06 : 0.09), x, y - 0.05)), 0.03),
        card('#5a5a5a', pins.map(([x, y], n) => (n % 2 ? box(x, y - 0.03, 0.05, 0.022) : turned(x, y - 0.045, [[0.026, 0], [0.024, 0.016], [0.008, 0.028], [0.016, 0.04], [0.014, 0.058], [0.001, 0.066]], 1, 2))), 0.036),
        card('#c0342b', [[0, 1], [1, 2], [2, 4], [4, 3], [3, 1]].map(([a, b]) => ribbon([pins[a], pins[b]], 0.005)).concat(pins.map(([x, y]) => circle(x, y, 0.009, 8))), 0.042),
      ]),
      stand(-0.36, [
        // The desk, the chair behind it, the lamp and the typewriter.
        card(chair, [turned(-0.06, 0.1, [[0.09, 0], [0.11, 0.14], [0.1, 0.24], [0.001, 0.27]], 1, 4)], 0),
        card(shift(wood, -0.02), [rect(-0.38, 0, 0.26, 0.19)], 0.016),
        card(shift(wood, 0.07), [rect(-0.41, 0.185, 0.29, 0.21), ...[-0.3, 0.18].flatMap((x) => [box(x, 0.02, 0.12, 0.07), box(x, 0.1, 0.12, 0.07)]), box(-0.06, 0.03, 0.27, 0.14)], 0.026),
        card('#d3a243', [...[-0.3, 0.18].flatMap((x) => [box(x, 0.05, 0.03, 0.01), box(x, 0.13, 0.03, 0.01)]), turned(-0.29, 0.21, [[0.04, 0], [0.036, 0.01], [0.007, 0.018], [0.007, 0.09]])], 0.034),
        glows(k.lit ? '#6fd08a' : '#3f8a5c', [soft([[-0.36, 0.292], [-0.34, 0.33], [-0.29, 0.345], [-0.24, 0.33], [-0.22, 0.292]], 4)], 0.042, [-0.29, 0.28, 0.85, 0.5]),
        card('#2b2d33', [[[-0.0, 0.21], [0.18, 0.21], [0.165, 0.25], [0.145, 0.275], [0.035, 0.275], [0.015, 0.25]], box(0.09, 0.275, 0.18, 0.022), circle(0.0, 0.286, 0.013, 10), circle(0.18, 0.286, 0.013, 10)], 0.03, 0, { part: 'typewriter' }),
        card('#fbf5e6', [box(0.09, 0.285, 0.1, 0.08), ...many(5, (n) => circle(0.05 + n * 0.02, 0.232, 0.006, 8))], 0.024, 0, { part: 'typewriter' }),
        card('#f6ecd4', [box(-0.14, 0.21, 0.12, 0.012), box(-0.135, 0.222, 0.11, 0.012), box(-0.145, 0.234, 0.12, 0.01)], 0.03),
      ]),
      stand(-0.21, [
        // Coat and hat on their stand.
        card(shift(wood, -0.06), [box(-0.83, 0, 0.018, 0.66), ribbon([[-0.9, 0], [-0.83, 0.07], [-0.74, 0]], 0.016), ribbon(flow([[-0.92, 0.62], [-0.86, 0.57], [-0.78, 0.57], [-0.72, 0.62]], 5), 0.013)], 0.004, 0, { part: 'coat' }),
        card('#b08d5e', [turned(-0.82, 0, [[0.1, 0.1], [0.062, 0.33], [0.074, 0.45], [0.082, 0.27], [0.112, 0.275], [0.106, 0.5], [0.08, 0.555], [0.024, 0.59]])], 0.014, 0, { part: 'coat', move: { how: 'rock', far: 0.012, takes: 5, about: [-0.82, 0.58] } }),
        card('#86663f', [ribbon([[-0.82, 0.47], [-0.815, 0.1]], 0.007), turned(-0.82, 0.32, [[0.068, 0], [0.066, 0.024]]), ...[1, -1].map((s): Ring => [[-0.82 + s * 0.026, 0.6], [-0.82 + s * 0.062, 0.562], [-0.82 + s * 0.05, 0.5], [-0.82 + s * 0.002, 0.44]]), ...[1, -1].map((s) => box(-0.82 + s * 0.097, 0.3, 0.034, 0.012)), ...[0.37, 0.41, 0.24, 0.28].map((y) => circle(-0.795, y, 0.006, 8))], 0.022, 0, { part: 'coat', move: { how: 'rock', far: 0.012, takes: 5, about: [-0.82, 0.58] } }),
        card('#4a3a34', [soft([[-0.92, 0.625], [-0.83, 0.64], [-0.72, 0.625], [-0.83, 0.612]]), turned(-0.83, 0.63, [[0.056, 0], [0.05, 0.05], [0.03, 0.066], [0.001, 0.056]], 1, 3)], 0.03, 0, { part: 'coat' }),
        card('#5f7268', [rect(0.7, 0, 0.93, 0.46)], 0.01, 0, { part: 'files' }),
        card('#7d9186', many(3, (n) => box(0.815, 0.02 + n * 0.146, 0.2, 0.13)), 0.018, 0, { part: 'files' }),
        card('#e2d6b0', many(3, (n) => box(0.815, 0.09 + n * 0.146, 0.07, 0.03)), 0.026, 0, { part: 'files' }),
        ...k.plant(0.81, 0.46, 0.2, 0.02),
      ]),
      stand(0.43, [
        card('#d9c8a4', many(7, (n) => box(0.79 + [0, 0.012, -0.01, 0.006, -0.008, 0.01, 0][n], n * 0.028, 0.24, 0.025)), 0.006, 0, { part: 'papers' }),
        card('#a8432f', [box(0.79, 0, 0.012, 0.198), rect(0.672, 0.092, 0.908, 0.102)], 0.014, 0, { part: 'papers' }),
        card('#f6ecd6', [page(rect(-0.1, 0, 0.1, 0.27))], 0.024, 0, { part: 'papers' }),
        card('#4a4440', [rect(-0.082, 0.222, 0.082, 0.254), rect(-0.082, 0.21, 0.082, 0.214), rect(-0.082, 0.112, 0.01, 0.114), rect(-0.082, 0.194, 0.01, 0.196), rect(-0.082, 0.112, -0.08, 0.196), rect(0.008, 0.112, 0.01, 0.196), [[-0.07, 0.112], [-0.064, 0.138], [-0.036, 0.147], [-0.008, 0.138], [-0.002, 0.112]] as Ring, circle(-0.036, 0.164, 0.019, 14), ...many(5, (n) => rect(0.022, 0.186 - n * 0.018, 0.082 - (n % 2) * 0.012, 0.193 - n * 0.018)), ...many(4, (n) => rect(-0.082, 0.09 - n * 0.02, 0.082 - (n % 3) * 0.03, 0.097 - n * 0.02))].map(page), 0.03, 0, { part: 'papers', thick: 0.003 }),
        ...k.armchair(-0.74, 0.29, chair, 0.01),
      ]),
    ],
    ground: k.floor('#8a5c3c', 'boards'),
    rows: { ...k.rows(0.66), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [0.54, 1]]) },
    fire: k.burning([-0.28, 0.42, -0.2], 0.8, '#ffd292'),
  };
});

const attic = room('in an attic or a loft, among old things, treasures under the roof', (k) => {
  const { d, mood, card } = k;
  const wood = pick(d, ['#a8774c', '#94684a', '#a5835e']);
  const beam = shift(wood, -0.16);
  const high: High = (x) => 1.2 - 0.86 * Math.abs(x);
  const window = circle(0, 0.72, 0.15, 36);
  const web = (s: number): Shape[] => [...many(4, (_, t) => ribbon([[s * 0.3, 0.86], [s * (0.3 + 0.2 * Math.sin(t * 1.4)), 0.86 - 0.2 * Math.cos(t * 1.4) * 0.9]], 0.003)), ...many(3, (n) => ribbon(line(9, (t) => { const r = (0.06 + n * 0.05) * (1 - 0.12 * Math.abs(Math.sin(t * 3 * Math.PI))); return [s * (0.3 + r * Math.sin(t * 1.4)), 0.86 - r * 0.9 * Math.cos(t * 1.4)] as [number, number]; }), 0.003))];
  /** The mouth of the horn, half turned away. */
  const bell = (r: number, deep: number): Ring => circle(0, 0, 1, 28).map(([a, b]): Point => [-0.68 + a * deep * 0.9 - b * r * 0.43, 0.435 + a * deep * 0.43 + b * r * 0.9]);
  const horse = (r: Ring) => moved(r, 0.7, 0, 0.9);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[0.03, 0.78], [-0.04, 0.8]], from: 0.62, half: 0.24, high: 0.9 })),
      stand(-0.5, [
        ...k.wall({ high, colour: wood, holes: [window], pattern: 'planks' }),
        card('#efe2c4', [frame(window, 2, 2, 0.014, 0.026)], 0.014),
        card(beam, [band(high, -0.06, 0.012), rect(-0.52, 0.36, 0.52, 0.4)], 0.024, 0.06, { high: 2 }),
        // What was put away: boxes, a picture, a birdcage.
        card('#c99a62', [box(-0.42, 0, 0.24, 0.17), box(-0.37, 0.17, 0.17, 0.12), box(0.16, 0, 0.2, 0.13)], 0.04, 0.04),
        card('#efe2c4', [box(-0.42, 0.075, 0.24, 0.022), box(-0.37, 0.22, 0.17, 0.018), box(0.16, 0.055, 0.2, 0.018)], 0.047, 0.04),
        card('#d3a243', [{ ring: arch(0.38, 0.4, 0.15, 0.22, 12), holes: many(4, (n) => within(arch(0.38, 0.412, 0.134, 0.2, 12), [0.313 + n * 0.0335 + 0.003, 0.4, 0.313 + (n + 1) * 0.0335 - 0.003, 0.7])) }, { ring: circle(0.38, 0.632, 0.014, 12), holes: [circle(0.38, 0.632, 0.008, 12)] }], 0.05, 0.02),
      ]),
      stand(-0.38, [
        // One pair of rafters nearer; between them hangs a bulb.
        card(shift(beam, 0.02), [band((x) => 1.07 - 0.86 * Math.abs(x), -0.055, 0.02), box(-0.74, 0, 0.055, 0.42), box(0.74, 0, 0.055, 0.42)], 0.01, 0.02, { high: 2 }),
        card('#ddd6c8', [...web(1), ...web(-1)], 0.024, 0, { thick: 0.002 }),
        card('#33292a', [box(-0.24, 0.64, 0.006, 0.22), box(-0.24, 0.62, 0.028, 0.035)], 0.03, 0, { part: 'bulb', move: { how: 'rock', far: 0.1, takes: 3.6, about: [-0.24, 0.86] } }),
        k.glows('#ffdf90', [soft([[-0.254, 0.62], [-0.272, 0.58], [-0.24, 0.55], [-0.208, 0.58], [-0.226, 0.62]])], 0.036, [-0.24, 0.585, 0.8, 0.6], { always: true, part: 'bulb', move: { how: 'rock', far: 0.1, takes: 3.6, about: [-0.24, 0.86] } }),
        // A tailor's dummy.
        card('#c9705a', [turned(-0.56, 0.22, [[0.075, 0], [0.085, 0.04], [0.05, 0.12], [0.08, 0.2], [0.075, 0.24], [0.022, 0.265], [0.022, 0.3], [0.001, 0.31]], 1, 4)], 0.024, 0, { part: 'dummy' }),
        card(beam, [box(-0.56, 0.03, 0.014, 0.2), ribbon([[-0.63, 0], [-0.56, 0.06], [-0.49, 0]], 0.014), circle(-0.56, 0.535, 0.016, 12)], 0.018, 0, { part: 'dummy' }),
        card('#f3e6c8', [ribbon(flow([[-0.605, 0.44], [-0.57, 0.4], [-0.53, 0.42], [-0.515, 0.3]], 5), 0.012)], 0.034, 0, { part: 'dummy' }),
        ...k.trunk(0.44, 0, 0.32, 0.2, '#5f7f7a', 0.03),
      ]),
      stand(-0.21, [
        // A looking glass on its stand; on the trunk a gramophone.
        card(shift(beam, 0.08), [{ ring: circle(0.8, 0.22, 0.1, 32, 1.5), holes: [circle(0.8, 0.22, 0.082, 32, 1.56)] }, box(0.69, 0.02, 0.018, 0.27), box(0.91, 0.02, 0.018, 0.27), rect(0.68, 0.05, 0.92, 0.066), ribbon([[0.65, 0], [0.69, 0.035], [0.73, 0]], 0.016), ribbon([[0.87, 0], [0.91, 0.035], [0.93, 0]], 0.016), circle(0.69, 0.3, 0.015, 10), circle(0.91, 0.3, 0.015, 10)], 0.02, 0, { part: 'mirror' }),
        card('#bcd6d8', [circle(0.8, 0.22, 0.09, 32, 1.53)], 0.012, 0, { part: 'mirror' }),
        card('#eef5ee', [ribbon([[0.755, 0.2], [0.82, 0.31]], 0.012), ribbon([[0.775, 0.17], [0.85, 0.29]], 0.02)], 0.017, 0, { part: 'mirror', thick: 0.003 }),
        card(beam, [rect(-0.86, 0.19, -0.68, 0.25), rect(-0.875, 0.245, -0.665, 0.262)], 0.02, 0, { part: 'gramophone' }),
        card('#d3a243', [ribbon(flow([[-0.835, 0.262], [-0.86, 0.31], [-0.84, 0.36], [-0.79, 0.385], [-0.73, 0.41], [-0.68, 0.435]], 4), 0.006, 0.165), ribbon([[-0.84, 0.255], [-0.845, 0.31]], 0.016), circle(-0.77, 0.218, 0.014, 10), ribbon([[-0.69, 0.22], [-0.65, 0.22], [-0.65, 0.245]], 0.009)], 0.028, 0, { part: 'gramophone' }),
        card('#efc566', [bell(0.09, 0.032)], 0.034, 0, { part: 'gramophone' }),
        card('#8a5a24', [bell(0.074, 0.022)], 0.04, 0, { part: 'gramophone' }),
        ...k.trunk(-0.76, 0, 0.3, 0.19, '#a8503a', 0.03),
      ]),
      stand(0.42, [
        // The rocking horse still rocks.
        ...([['#e9dcc0', 0.016, [soft([[-0.17, 0.2], [-0.19, 0.27], [-0.12, 0.31], [0.02, 0.29], [0.08, 0.33], [0.1, 0.42], [0.15, 0.455], [0.17, 0.44], [0.235, 0.37], [0.22, 0.34], [0.17, 0.355], [0.14, 0.27], [0.12, 0.2], [0, 0.18]], 4), ribbon([[-0.14, 0.24], [-0.19, 0.06]], 0.045, 0.024), ribbon([[-0.09, 0.22], [-0.09, 0.06]], 0.045, 0.024), ribbon([[0.08, 0.22], [0.1, 0.06]], 0.045, 0.024), ribbon([[0.11, 0.24], [0.19, 0.07]], 0.045, 0.024)]],
          ['#a8432f', 0.026, [ribbon(flow([[-0.3, 0.09], [-0.18, 0.03], [0, 0.008], [0.18, 0.03], [0.3, 0.09]], 5), 0.026), soft([[-0.08, 0.2], [-0.08, 0.3], [0.02, 0.295], [0.02, 0.2]])]],
          ['#5a3a2a', 0.034, [ribbon(flow([[0.13, 0.46], [0.09, 0.42], [0.07, 0.35], [0.04, 0.3]], 5), 0.036, 0.012), ribbon(flow([[-0.18, 0.28], [-0.25, 0.24], [-0.24, 0.14]], 5), 0.036, 0.008), circle(0.17, 0.405, 0.008, 8)]]] as [string, number, Ring[]][]).map(([colour, lift, shapes]) => card(colour, shapes.map(horse), lift, 0, { part: 'horse', move: { how: 'rock', far: 0.07, takes: 2.6, about: [0.7, 0] } })),
        ...many(3, (n) => card(['#58734c', '#a8402f', '#c99a45'][n], [box(-0.76 + (n % 2) * 0.02, n * 0.034, 0.22 - n * 0.02, 0.032)], 0.012 + n * 0.005, 0, { part: 'pile' })),
        ...k.candles([[-0.76, 0.115, 0.06]], 0.02, 0.6),
        card('#d3a243', [turned(-0.76, 0.102, [[0.04, 0], [0.044, 0.012]])], 0.026),
      ]),
    ],
    ground: k.floor(shift(wood, -0.05), 'boards'),
    rows: { ...k.rows(0.66, 0.55), back: k.row(-0.26, 0.1, 0.24, [[-1, -0.46], [0.24, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.62], [0.44, 1]]) },
    falls: 'dust',
    fire: k.burning([-0.22, 0.55, -0.15], mood.dark > 0.5 ? 0.9 : 0.7, '#ffcf88'),
  };
});

const dungeon = room('in a dungeon, a crypt, a vault, a cave under a castle', (k) => {
  const { d, mood, card, glows } = k;
  const stone = pick(d, ['#7a7488', '#6d7788', '#86747a']);
  const iron = '#2e2b30';
  const round = arch(0, 0, 1.2, 0.98, 26);
  const inner = arch(0.02, 0, 0.62, 0.72, 20);
  const torch = (x: number, y: number, size: number, lift: number, n: number): Card[] => [
    card(iron, [turned(x, y, [[0.02, 0], [0.035, 0.1], [0.06, 0.24], [0.07, 0.3]], size), ribbon([[x, y + 0.08 * size], [x + 0.09 * size, y + 0.02 * size]], 0.018 * size)], lift + 0.02, 0, { part: `torch${n}` }),
    glows('#d9481a', [flame(x, y + 0.26 * size, 0.42 * size)], lift, [x, y + 0.42 * size, 1.15 * size * 1.6, 0.5, '#ff8a3a'], { always: true, tone: { top: '#d9481a', low: '#f08a2a', high: y + size * 0.6, glow: 0.8 }, part: `torch${n}`, move: { how: 'rock', far: 0.07, takes: 1.1 + n * 0.13, about: [x, y + 0.26 * size] } }),
    glows('#ffc24a', [flame(x, y + 0.27 * size, 0.25 * size, -0.08)], lift + 0.008, undefined, { always: true, part: `torch${n}`, move: { how: 'rock', far: 0.09, takes: 0.8 + n * 0.11, about: [x, y + 0.26 * size] } }),
  ];
  const rubble: Ring[] = [[[-0.92, 0], [-0.925, 0.1], [-0.8, 0.125], [-0.77, 0]], [[-0.76, 0], [-0.75, 0.085], [-0.6, 0.1], [-0.57, 0]], [[-0.86, 0.12], [-0.83, 0.205], [-0.71, 0.18], [-0.73, 0.098]], [[0.72, 0], [0.71, 0.1], [0.9, 0.125], [0.92, 0]], [[0.77, 0.112], [0.78, 0.19], [0.89, 0.2], [0.895, 0.126]]];
  const chain = (x: number, top: number, links: number, lift: number, n: number): Card => card('#8a8790', [...many(links, (m) => ({ ring: circle(x, top - m * 0.034, 0.018, 12, 1.2), holes: [circle(x, top - m * 0.034, 0.01, 12, 1.3)] })), { ring: circle(x, top - links * 0.034 - 0.02, 0.036, 18), holes: [circle(x, top - links * 0.034 - 0.02, 0.024, 18)] }], lift, 0, { part: `chain${n}`, move: { how: 'rock', far: 0.05, takes: 3.2 + n * 0.5, about: [x, top] } });
  const pillar = (s: number): Ring => [...flow([[s * 0.72, 0.5], [s * 0.7, 0.66], [s * 0.62, 0.8], [s * 0.5, 0.94]], 5), ...line(8, (t) => [s * (0.5 + 0.43 * t), 0.98 - 0.15 * (0.5 + 0.43 * t) ** 2]), [s * 0.93, 0], [s * 0.72, 0]];
  /** How far the stones of such a pillar reach, at this height. */
  const reach = (y: number) => (y < 0.55 ? 0.735 : 0.735 - 1.1 * (y - 0.55) ** 1.7);
  return {
    layers: [
      // Steps go up behind the furthest arch, to where there is some light.
      stand(-0.6, [
        { shapes: [{ ring: rect(-0.5, 0, 0.5, 0.8) }], tone: { top: '#c98a4a', low: '#5a4038', high: 0.7, glow: 0.35 } },
        ...many(3, (g) => card(shift(stone, 0.03 - g * 0.035), many(3, (n) => { const step = (2 - g) * 3 + (2 - n); return rect(-0.32 + step * 0.03, step * 0.045, 0.36, step * 0.045 + 0.045); }), 0.008 + g * 0.014, 0.05)),
      ]),
      stand(-0.5, [
        ...k.wall({ high: 1, colour: shift(stone, -0.05), pattern: 'none' }).map((c) => ({ ...c, shapes: [{ ring: gate((x) => 1.12 - 0.3 * x * x, inner) }] })),
        card(shift(stone, 0.02), blocksAround(d, inner), 0.004, 0.14),
        card(shift(stone, 0.07), [ribbon([...inner.slice(1), inner[0]], 0.04)], 0.014, 0.08),
        // A gate that has been pulled up.
        card(iron, [...many(7, (n) => { const x = -0.25 + n * 0.09; return [[x - 0.008, 0.52], [x, 0.49], [x + 0.008, 0.52], [x + 0.008, 0.68], [x - 0.008, 0.68]] as Ring; }), rect(-0.28, 0.6, 0.32, 0.614), rect(-0.26, 0.54, 0.3, 0.554)].map((r) => within(r, [-0.29, 0.4, 0.33, 0.7])), -0.012),
      ]),
      stand(-0.4, [
        card(stone, [gate((x) => 1.08 - 0.2 * Math.abs(x) ** 2, round)], 0, 0.06, { high: 0.9 }),
        card(shift(stone, 0.06), arched(round, 0.6, 0.075, 17), 0.01, 0.03),
      ]),
      stand(-0.21, [
        card(shift(stone, 0.02), [pillar(1), pillar(-1)], 0, 0, { high: 0.8 }),
        card(shift(stone, 0.07), both(many(10, (n) => { const [y, l] = [0.02 + n * 0.085, reach(0.06 + n * 0.085)]; return n % 2 ? [rect(l, y, l + 0.1, y + 0.076)] : [rect(l, y, l + 0.045, y + 0.076), rect(l + 0.055, y, 0.92, y + 0.076)]; }).flat()), 0.007),
        ...torch(-0.79, 0.4, 0.42, 0.02, 0), ...torch(0.79, 0.4, 0.42, 0.024, 1),
        chain(-0.6, 0.76, 6, 0.012, 0), chain(0.62, 0.74, 4, 0.012, 1),
      ]),
      stand(0.42, [
        // Stones that fell, and somebody who stayed.
        ...([[0.03, 0.006, rubble], [0.09, 0.013, rubble.map((r) => { const [, b, , t] = bounds(r); return r.map(([x, y]): Point => [x, Math.max(y, b + (t - b) * 0.68)]); })]] as [number, number, Ring[]][]).map(([light, lift, shapes]) => card(shift(blend(stone, '#a08468', 0.4), light), shapes, lift, 0, { part: 'rubble' })),
        card('#ece2c8', [soft([[0.6, 0.045], [0.55, 0.06], [0.535, 0.11], [0.565, 0.155], [0.62, 0.165], [0.67, 0.145], [0.685, 0.095], [0.66, 0.06], [0.655, 0.02], [0.61, 0.018]], 4), ribbon([[0.48, 0.012], [0.74, 0.03]], 0.018), circle(0.48, 0.02, 0.014, 10), circle(0.48, 0.004, 0.012, 10), circle(0.74, 0.04, 0.014, 10), circle(0.745, 0.02, 0.013, 10)], 0.02, 0, { part: 'skull' }),
        card(iron, [circle(0.583, 0.098, 0.018, 12), circle(0.636, 0.098, 0.018, 12), [[0.603, 0.07], [0.617, 0.07], [0.61, 0.085]]], 0.028, 0, { part: 'skull' }),
        ...k.candles([[-0.62, 0.1, 0.07], [-0.66, 0.1, 0.045]], 0.014, 0.6),
      ]),
    ],
    ground: k.floor('#6d655f', 'stones'),
    rows: { ...k.rows(0.68, 0.6), front: k.row(0.26, 0, 0.36, [[-1, -0.52], [0.48, 1]]) },
    falls: 'embers',
    fire: k.burning([0, 0.5, 0.15], 1.5, '#ff9a4a'),
    // No day down here.
    light: { dark: 0.9, much: mood.light.much * 0.62, key: blend(mood.light.key, '#d8c4e0', 0.6), behind: '#17131c' },
  };
});

const courtroom = room('in court, a trial, a judge', (k) => {
  const { d, card } = k;
  const [wall, wood, cloth] = pick(d, [['#5f7a6a', '#8a5230', '#a8323a'], ['#d9c49a', '#7a4630', '#3f5f80'], ['#7d5a5a', '#94603a', '#2f5f5a']] as const);
  const gold = '#d3a243';
  const light = shift(wood, 0.07);
  const windows = [-0.6, 0.6].map((x) => arch(x, 0.44, 0.24, 0.5, 14));
  const rail = (l: number, r: number, high: number, lift: number): Card[] => {
    const count = Math.round((r - l) / 0.062);
    return [
      card(light, many(count, (_, t) => turned(l + 0.03 + (r - l - 0.06) * t, 0.03, [[0.013, 0], [0.007, 0.12], [0.019, 0.4], [0.008, 0.78], [0.013, 1]].map(([a, b]): Point => [a, b * (high - 0.06)]), 1, 3)), lift, 0, { part: `rail${l}` }),
      card(wood, [rect(l, 0, r, 0.032), rect(l - 0.01, high - 0.034, r + 0.01, high), rect(l - 0.012, 0, l + 0.024, high + 0.03), rect(r - 0.024, 0, r + 0.012, high + 0.03)], lift + 0.01, 0, { part: `rail${l}` }),
    ];
  };
  const pan = (s: number): Ring[] => [ribbon([[s * 0.145, 0.885], [s * 0.105, 0.79]], 0.004), ribbon([[s * 0.145, 0.885], [s * 0.185, 0.79]], 0.004), ...[[[0.095, 0.79], [0.195, 0.79], [0.17, 0.765], [0.12, 0.765]] as Ring].map((r) => (s > 0 ? r : mirror(r)))];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.62, 0.8], [0.62, 0.8]], land: 'town', from: 0.48 })),
      stand(-0.5, [
        ...k.wall({ high: 1.1, colour: wall, holes: windows, from: 0.42, edge: wood }),
        ...k.panelling(0.42, wood, 13),
        card('#f3e8d0', windows.map((w) => frame(w, 3, 4, 0.01, 0.024)), 0.026),
        card('#efe2c8', [-0.4, 0.4, -0.86, 0.86].map((x) => box(x, 0.42, 0.07, 0.6)), 0.03, 0.08),
        card(gold, [-0.4, 0.4, -0.86, 0.86].flatMap((x) => [box(x, 0.97, 0.1, 0.035), box(x, 0.42, 0.09, 0.03)]), 0.04, 0.05),
        // The scales over the judge.
        card(cloth, [[[-0.29, 1.03], [-0.29, 0.62], [0, 0.55], [0.29, 0.62], [0.29, 1.03]]], 0.02, 0.05, { high: 1 }),
        card(gold, [turned(0, 0.68, [[0.06, 0], [0.05, 0.018], [0.01, 0.03], [0.01, 0.2], [0.022, 0.225], [0.001, 0.26]], 1, 0), rect(-0.155, 0.88, 0.155, 0.894), ...pan(1), ...pan(-1)], 0.03, 0),
      ]),
      stand(-0.38, [
        // Up there sits the judge.
        card(cloth, [turned(0, 0.3, [[0.1, 0], [0.11, 0.2], [0.09, 0.26], [0.001, 0.28]], 1, 3)], 0.008),
        card(shift(wood, -0.06), [{ ring: turned(0, 0.3, [[0.13, 0], [0.14, 0.22], [0.11, 0.29], [0.04, 0.31], [0.001, 0.35]], 1, 3), holes: [turned(0, 0.31, [[0.095, 0], [0.105, 0.19], [0.085, 0.245], [0.001, 0.262]], 1, 3)] }], 0.014),
        card(shift(wood, -0.03), [rect(-0.36, 0, 0.36, 0.35), rect(-0.56, 0, 0.56, 0.2)], 0.022, 0.02),
        card(light, [rect(-0.39, 0.345, 0.39, 0.375), rect(-0.58, 0.195, -0.36, 0.22), rect(0.36, 0.195, 0.58, 0.22), ...[-0.27, -0.09, 0.09, 0.27].map((x) => ({ ring: box(x, 0.03, 0.15, 0.29), holes: [box(x, 0.05, 0.11, 0.25)] })), ...[-0.47, 0.47].map((x) => ({ ring: box(x, 0.02, 0.17, 0.16), holes: [box(x, 0.04, 0.13, 0.12)] }))], 0.032, 0.02),
        card(gold, [-0.29, 0.29].map((x) => turned(x, 0.375, [[0.03, 0], [0.026, 0.01], [0.006, 0.018], [0.006, 0.07]])), 0.04),
        ...[-0.29, 0.29].map((x, n) => k.glows('#ffd98f', [soft([[x - 0.05, 0.435], [x - 0.04, 0.465], [x, 0.478], [x + 0.04, 0.465], [x + 0.05, 0.435]], 4)], 0.046 + n * 0.002, [x, 0.44, 0.55, 0.45])),
        card('#4a2c20', [box(0.14, 0.375, 0.07, 0.014), ribbon([[0.11, 0.4], [0.2, 0.425]], 0.01), ribbon([[0.105, 0.385], [0.095, 0.425]], 0.03)], 0.048, 0, { part: 'gavel' }),
        card('#f6ecd4', [box(-0.12, 0.375, 0.14, 0.018), box(-0.115, 0.393, 0.12, 0.014)], 0.044),
      ]),
      stand(-0.21, [
        // The jury on one side, the witness on the other.
        card(shift(wood, -0.05), [rect(-0.93, 0, -0.62, 0.26), rect(0.68, 0, 0.93, 0.26)], 0.008),
        card(light, [rect(-0.93, 0.255, -0.6, 0.28), rect(0.66, 0.255, 0.93, 0.28), ...[-0.87, -0.775, -0.68, 0.75, 0.86].map((x) => ({ ring: box(x, 0.03, 0.082, 0.2), holes: [box(x, 0.048, 0.05, 0.164)] }))], 0.018),
        card(cloth, [-0.86, -0.76, -0.66].map((x) => turned(x, 0.26, [[0.036, 0], [0.04, 0.1], [0.001, 0.13]], 1, 3)), 0.002),
      ]),
      stand(0.5, [...rail(-0.9, -0.54, 0.13, 0.01), ...rail(0.54, 0.9, 0.13, 0.01)]),
    ],
    ground: k.floor('#a06a42', 'boards'),
    rows: { ...k.rows(0.6, 0.6), back: k.row(-0.25, 0.1, 0.25, [[-1, -0.58], [0.6, 1]]), front: k.row(0.24, 0, 0.36) },
    fire: k.burning([0, 0.55, -0.15], 0.75, '#ffd292'),
  };
});

const train = room('on a train, in a railway carriage, a journey by rail', (k) => {
  const { d, mood, card, glows } = k;
  const [wood, plush, cream] = pick(d, [['#7a4228', '#a8323a', '#f0dfb8'], ['#6b4a34', '#2f6a64', '#efe0c0'], ['#8a5230', '#35567f', '#f3e3c0']] as const);
  const gold = '#d3a243';
  const night = mood.time === 'night';
  const middle = [-0.45, 0.45];
  const windows = middle.map((x) => soft([[x - 0.21, 0.47], [x - 0.215, 0.65], [x - 0.21, 0.83], [x, 0.84], [x + 0.21, 0.83], [x + 0.215, 0.65], [x + 0.21, 0.47], [x, 0.462]], 4));
  const hung = middle.flatMap((x) => [curtain(x - 0.26, 0.09, 0.44, 0.89), curtain(x + 0.26, -0.09, 0.44, 0.89)]);
  /** The land outside is a wheel of paper that turns behind the wall: so it goes by for ever. */
  type Rim = (a: number, out: number) => Point;
  const wheel = (x: number, y: number, r: number, takes: number, parts: { colour: string; lift: number; far: number; cut: (at: Rim, ground: Ring) => Ring[] }[]): Card[] => {
    const phase = d() * 7;
    const at: Rim = (a, up) => { const out = r + 0.013 * (Math.sin(a * 4 + phase) + 0.5 * Math.sin(a * 7 + phase * 2)) + up; return [x + out * Math.cos(a), y + out * Math.sin(a)]; };
    const ground = line(72, (t) => at(t * Math.PI * 2, 0) as [number, number]).slice(0, -1);
    return parts.map(({ colour, lift, far, cut }) => { const c = card(colour, cut(at, ground), lift, far, { move: { how: 'turn', far: 1, takes, about: [x, y] } }); return { ...c, tone: { top: c.tone.top, glow: night ? 0.15 : 0.9 } }; });
  };
  const tree = (at: Rim, a: number, tall: number): Ring => { const w = tall * 0.9; return [at(a - w * 0.25, -0.01), at(a - w, tall * 0.35), at(a - w * 0.8, tall * 0.8), at(a, tall), at(a + w * 0.8, tall * 0.8), at(a + w, tall * 0.35), at(a + w * 0.25, -0.01)]; };
  const pole = (at: Rim, a: number): Ring[] => [[at(a - 0.013, -0.02), at(a - 0.01, 0.19), at(a + 0.01, 0.19), at(a + 0.013, -0.02)], ...[0.135, 0.165].map((h): Ring => [at(a - 0.085, h), at(a - 0.085, h + 0.009), at(a + 0.085, h + 0.009), at(a + 0.085, h)])];
  const house = (at: Rim, a: number): Ring => [at(a - 0.07, -0.01), at(a - 0.07, 0.03), at(a, 0.062), at(a + 0.07, 0.03), at(a + 0.07, -0.01)];
  const back = soft([[-0.075, 0.08], [-0.085, 0.4], [-0.09, 0.58], [-0.07, 0.655], [-0.01, 0.675], [0.055, 0.65], [0.075, 0.58], [0.055, 0.42], [0.07, 0.24], [0.06, 0.08]], 4);
  const seats = (size: number): Card[] => {
    const at = (r: Ring) => [-1, 1].map((s) => moved(r, s * 0.86, 0, size, -s));
    const part = `seats${size}`;
    return [
      card(wood, [...at([[0, 0], [0.3, 0], [0.3, 0.07], [0.02, 0.07], [0.0, 0.62], [-0.07, 0.64], [-0.07, 0]]), ...at(rect(0.19, 0.08, 0.222, 0.34))], 0.01, 0, { part }),
      card(plush, [...at(soft([[-0.02, 0.1], [-0.02, 0.24], [0.16, 0.255], [0.32, 0.245], [0.345, 0.2], [0.33, 0.1], [0.16, 0.09]], 4)), ...at(back)], 0.01 + 0.01, 0, { part }),
      card(shift(plush, -0.07), [0.12, 0.19, 0.26].flatMap((a) => at(ribbon([[a, 0.105], [a, 0.245]], 0.007))).concat(at(ribbon([[0.0, 0.245], [0.34, 0.235]], 0.008)), at(ribbon(flow([[0.066, 0.25], [0.05, 0.36], [0.062, 0.48]], 4), 0.007))), 0.01 + 0.016, 0, { part }),
      card(cream, [...at(within(back, [-1, 0.52, 1, 1])), ...[-0.055, -0.018, 0.019, 0.056].flatMap((a) => at(circle(a, 0.522, 0.0185, 12)))], 0.01 + 0.022, 0, { part }),
      card(shift(plush, 0.05), at(soft([[-0.03, 0.335], [-0.03, 0.37], [0.12, 0.385], [0.24, 0.38], [0.27, 0.35], [0.24, 0.325], [0.1, 0.33]], 4)), 0.01 + 0.03, 0, { part }),
    ];
  };
  const bag = (x: number, y: number, wide: number, tall: number, colour: string, lift: number): Card[] => [
    card(colour, [box(x, y, wide, tall)], lift, 0, { part: `bag${x}` }),
    card(blend(colour, '#2a1c1a', 0.5), [box(x - wide * 0.3, y, wide * 0.07, tall), box(x + wide * 0.3, y, wide * 0.07, tall), { ring: box(x, y + tall - 0.004, wide * 0.24, 0.028), holes: [box(x, y + tall, wide * 0.16, 0.014)] }], lift + 0.008, 0, { part: `bag${x}` }),
  ];
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[-0.38, 0.78], [0.5, 0.78]], land: 'none', from: 0.5, high: 0.88, half: 0.8 }),
        ...middle.flatMap((x, n) => [
          ...wheel(x, 0.29, 0.375, 60, [{ colour: '#8fb3a4', lift: 0.022 + n * 0.001, far: 0.45, cut: (_, ground) => [ground] }]),
          ...wheel(x, 0.26, 0.325, 30, [
            { colour: '#c9573f', lift: 0.032 + n * 0.001, far: 0.2, cut: (at) => many(3, (m) => house(at, m * 2.1 + 0.3)) },
            { colour: '#5f8f5a', lift: 0.036 + n * 0.001, far: 0.2, cut: (at, ground) => [ground, ...many(9, (m) => tree(at, m * 0.7 + d() * 0.2, between(d, 0.045, 0.085)))] },
          ]),
          ...wheel(x, 0.24, 0.262, 14, [
            { colour: '#5a4030', lift: 0.048 + n * 0.001, far: 0, cut: (at) => many(3, (m) => m).flatMap((m) => pole(at, (m * Math.PI * 2) / 3)) },
            { colour: '#b9a24e', lift: 0.052 + n * 0.001, far: 0.06, cut: (_, ground) => [ground] },
          ]),
        ]),
      ]),
      stand(-0.46, [
        ...k.wall({ high: (x) => 0.94 + 0.12 * Math.cos((x / HALF) * (Math.PI / 2)), colour: cream, holes: windows, pattern: 'none' }),
        card(wood, [{ ring: rect(-HALF, 0, HALF, 0.43) }, ...windows.map((w) => ({ ring: grown(w, 0.03), holes: [grown(w, 0.001)] })), rect(-0.12, 0.43, -0.09, 0.93), rect(0.09, 0.43, 0.12, 0.93), rect(-HALF, 0.9, HALF, 0.93)], 0.012, 0.06),
        card(shift(wood, 0.06), many(8, (n) => ({ ring: box(-0.805 + n * 0.23, 0.05, 0.19, 0.32), holes: [box(-0.805 + n * 0.23, 0.07, 0.15, 0.28)] })), 0.02, 0.06),
        card(gold, [rect(-HALF, 0.41, HALF, 0.424), ...middle.map((x) => box(x, 0.885, 0.52, 0.012))], 0.026, 0.02),
        card(plush, hung.map((q) => q.cloth), 0.034, 0.03, { move: { how: 'drift', far: 0.003, takes: 1.6 } }),
        card(shift(plush, -0.07), hung.flatMap((q) => q.folds), 0.04, 0.03, { move: { how: 'drift', far: 0.003, takes: 1.6 } }),
        // A looking glass between the windows, and the lamps.
        card('#cfe0de', [box(0, 0.52, 0.13, 0.28)], 0.02, 0.05),
        card(gold, [{ ring: box(0, 0.5, 0.17, 0.32), holes: [box(0, 0.52, 0.126, 0.276)] }, ...[-0.8, 0.8].flatMap((x) => [box(x, 0.56, 0.03, 0.1), box(x, 0.65, 0.07, 0.012)])], 0.03, 0.02),
        glows('#ffd98f', [-0.8, 0.8].map((x) => turned(x, 0.662, [[0.024, 0], [0.042, 0.025], [0.05, 0.08]], 1, 3)), 0.036, [-0.8, 0.7, 0.6, 0.5]),
        // A little table under the window.
        card(wood, [rect(0.28, 0.33, 0.62, 0.352), turned(0.45, 0, [[0.06, 0], [0.05, 0.015], [0.014, 0.03], [0.018, 0.16], [0.012, 0.27], [0.04, 0.33]], 1, 3)], 0.07),
        card('#fbf5e6', [turned(0.38, 0.352, [[0.026, 0], [0.034, 0.03], [0.036, 0.045]]), box(0.38, 0.352, 0.09, 0.006), box(0.53, 0.352, 0.11, 0.008)], 0.076),
        // The rack with its net, and what one takes along.
        card(gold, both([rect(0.7, 0.768, 0.93, 0.78), ...many(3, (n) => ribbon(line(24, (t) => [0.71 + 0.21 * t, 0.768 - (0.012 + n * 0.012) * Math.abs(Math.sin(t * Math.PI * 3))] as [number, number]), 0.004)), ribbon(flow([[0.72, 0.775], [0.735, 0.74], [0.72, 0.715], [0.705, 0.73]], 5), 0.008), ribbon(flow([[0.91, 0.775], [0.895, 0.74], [0.91, 0.715], [0.925, 0.73]], 5), 0.008)]), 0.066),
        ...bag(-0.82, 0.78, 0.19, 0.095, '#a8693e', 0.05), ...bag(0.81, 0.78, 0.17, 0.085, '#4f7468', 0.052),
      ]),
      stand(-0.28, [
        ...seats(0.66),
      ]),
      sheet(0.17, seats(0.8), 84, -1), // forwards, or they would go through the wall as the book shuts
      stand(0.46, [
        ...bag(-0.72, 0, 0.3, 0.17, '#b5713a', 0.01), ...bag(-0.7, 0.172, 0.22, 0.1, '#4f6f86', 0.018),
        card('#c9705a', [turned(0.76, 0, [[0.11, 0], [0.11, 0.1]]), turned(0.76, 0.1, [[0.12, 0], [0.12, 0.03]])], 0.012, 0, { part: 'hatbox' }),
        card('#f3e3c0', [-0.07, 0, 0.07].map((x) => box(0.76 + x, 0, 0.022, 0.1)).concat([0.35, 0.95, 2.2, 2.8].map((a) => leaf(0.76, 0.128, 0.09, a, 0.3))), 0.02, 0, { part: 'hatbox' }),
      ]),
    ],
    ground: k.floor('#8c5a44', 'boards'),
    rows: { ...k.rows(0.6, 0.6), back: k.row(-0.3, 0.1, 0.25, [[-1, -0.58], [0.58, 1]]), front: k.row(0.28, 0, 0.36, [[-1, -0.54], [0.6, 1]]) },
    fire: k.burning([-0.55, 0.65, -0.1], 0.6, '#ffd292'),
  };
});

const cabin = room("below deck, in a ship's cabin, the captain at his table", (k) => {
  const { d, mood, card, glows } = k;
  const [wood, cloth, paint] = pick(d, [['#9a6238', '#a8323a', '#4f7f82'], ['#86563a', '#a8323a', '#7d9270'], ['#a5713f', '#d3a243', '#4f6f8c']] as const);
  const brass = '#d9a83f';
  const beam = shift(wood, -0.14);
  const high: High = (x) => 0.94 + 0.12 * Math.cos((x / HALF) * (Math.PI / 2));
  const ports = [circle(-0.56, 0.62, 0.135, 34), circle(0.56, 0.62, 0.135, 34)];
  const water = (y: number, colour: string, lift: number, far: number, takes: number): Card => {
    const start = d() * 7;
    const c = card(colour, [land(0.86, (x) => y + 0.016 * Math.abs(Math.sin(x * 14 + start)), 90)], lift, far, { move: { how: 'drift', far: 0.035, takes, after: takes / 3 } });
    return { ...c, tone: { ...c.tone, glow: mood.time === 'night' ? 0.2 : 0.8 } };
  };
  const about: [number, number] = [0.2, 0.93];
  const swing = { how: 'rock', far: 0.09, takes: 4.4, about } as const;
  const isle = soft([[-0.17, 0.59], [-0.13, 0.66], [-0.08, 0.64], [-0.04, 0.69], [0.03, 0.68], [0.05, 0.63], [0.1, 0.61], [0.05, 0.56], [-0.01, 0.58], [-0.06, 0.53], [-0.12, 0.55]], 4);
  // A string of signal flags, from one rib to the other.
  const rope = (x: number) => 0.8 + 0.3 * x * x;
  const flags = many(13, (n): Ring => { const x = -0.6 + n * 0.1; const [l, r] = [x - 0.034, x + 0.034]; return n % 3 === 1 ? [[l, rope(l)], [x, rope(x) - 0.088], [r, rope(r)]] : [[l, rope(l)], [l, rope(l) - 0.075], [r, rope(r) - 0.075], [r, rope(r)]]; });
  const rib = (s: number): Ring => { const inner = flow([[0.8, 0], [0.852, 0.28], [0.82, 0.56], [0.7, 0.78], [0.46, high(0.46) - 0.09]], 7); return [...inner, ...line(8, (t) => [0.46 + 0.47 * t, high(0.46 + 0.47 * t) - 0.05] as [number, number]), [0.93, 0]].map(([x, y]) => [x * s, y] as const); };
  return {
    layers: [
      stand(-0.6, [...k.outside({ sun: [[-0.52, 0.71], [0.52, 0.71]], land: 'none', from: 0.5, high: 0.86 }), water(0.58, '#3f7ca0', 0.03, 0.4, 7), water(0.53, '#2f6690', 0.044, 0.15, 5)]),
      stand(-0.5, [
        ...k.wall({ high, colour: paint, holes: ports, pattern: 'none' }),
        // Planks lie, on a ship.
        card(shift(paint, 0.05), around(many(11, (n): Rect => [-HALF + 0.008, 0.01 + n * 0.084, HALF - 0.008, 0.088 + n * 0.084]).filter((r) => r[3] < 0.95), ports.map((p) => grown(p, -0.03))), 0.004, 0.14),
        card(brass, ports.map((p) => ({ ring: grown(p, 0.036), holes: [grown(p, 0.001)] })), 0.026, 0.02),
        card(shift(brass, -0.12), ports.flatMap((p) => { const [l, b, r, t] = bounds(p); return many(8, (n) => circle((l + r) / 2 + 0.154 * Math.cos((n * Math.PI) / 4 + 0.39), (b + t) / 2 + 0.154 * Math.sin((n * Math.PI) / 4 + 0.39), 0.009, 8)); }), 0.034),
        // The chart, with the cross where it must be.
        card('#ecd9a8', [soft([[-0.25, 0.44], [-0.24, 0.6], [-0.255, 0.74], [0, 0.735], [0.25, 0.745], [0.245, 0.6], [0.255, 0.445], [0, 0.45]], 4)], 0.014, 0.04),
        card('#a9834c', [{ ring: rect(-0.225, 0.47, 0.225, 0.715), holes: [rect(-0.219, 0.476, 0.219, 0.709)] }, star(0.17, 0.655, 0.045, 4, 0.22), star(0.17, 0.655, 0.024, 4, 0.9), ...many(3, (n) => ribbon(flow([[-0.2 + n * 0.025, 0.69 - n * 0.016], [-0.185 + n * 0.025, 0.696 - n * 0.016], [-0.17 + n * 0.025, 0.69 - n * 0.016], [-0.155 + n * 0.025, 0.696 - n * 0.016]], 3), 0.004))], 0.02, 0.03, { thick: 0.004 }),
        card('#7fa07a', [isle, soft([[0.13, 0.52], [0.16, 0.55], [0.2, 0.53], [0.18, 0.495]], 4), circle(-0.18, 0.505, 0.014, 10)], 0.026, 0.03),
        card('#a8323a', [ribbon([[-0.05, 0.6], [-0.01, 0.64]], 0.011), ribbon([[-0.01, 0.6], [-0.05, 0.64]], 0.011), ...many(9, (n) => { const at = (t: number): Point => [0.16 - t * 0.17, 0.525 + t * 0.08 + 0.018 * Math.sin(t * 7)]; return ribbon([at(n / 9), at((n + 0.5) / 9)], 0.007); })], 0.034),
        // A ship in a bottle, and a rope on its peg.
        card(wood, [rect(-0.72, 0.315, -0.4, 0.333), rect(-0.68, 0.285, -0.664, 0.316), rect(-0.456, 0.285, -0.44, 0.316), box(-0.62, 0.333, 0.03, 0.012), box(-0.51, 0.333, 0.03, 0.012)], 0.05, 0.03),
        card('#cfe4e2', [[...flow([[-0.67, 0.35], [-0.69, 0.385], [-0.665, 0.42], [-0.56, 0.425], [-0.51, 0.4], [-0.45, 0.397]], 4), [-0.45, 0.372], ...flow([[-0.51, 0.37], [-0.56, 0.343], [-0.665, 0.345]], 4)]], 0.036, 0.02, { part: 'bottle' }),
        card('#a8323a', [[[-0.655, 0.365], [-0.57, 0.365], [-0.585, 0.352], [-0.645, 0.352]], [[-0.635, 0.369], [-0.635, 0.412], [-0.605, 0.369]], [[-0.6, 0.369], [-0.6, 0.404], [-0.575, 0.369]], box(-0.443, 0.374, 0.02, 0.021)], 0.044, 0, { part: 'bottle' }),
        card('#d9bf86', [0.075, 0.058, 0.041].map((r) => ({ ring: circle(0.6, 0.33, r, 26, 1.2), holes: [circle(0.6, 0.33, r - 0.012, 26, 1.22)] })), 0.036, 0.02),
        // Signal flags under the beam.
        card('#e9dcc0', [ribbon(line(24, (t) => [-0.68 + 1.36 * t, rope(-0.68 + 1.36 * t)] as [number, number]), 0.006)], 0.046, 0),
        ...['#c9402f', '#e0ac3c', '#3f6f9a'].map((colour, n) => card(colour, flags.filter((_, m) => m % 3 === n), 0.05 + n * 0.002, 0, { part: 'flags', move: { how: 'drift', far: 0.003, takes: 4 } })),
        card(beam, [band(high, -0.075, 0.014), rect(-HALF, 0.0, HALF, 0.04)], 0.03, 0.05, { high: 2 }),
      ]),
      stand(-0.38, [
        // The table: a lantern swings over it.
        card(shift(wood, -0.08), [turned(0.12, 0, [[0.09, 0], [0.09, 0.02], [0.03, 0.04], [0.045, 0.09], [0.025, 0.17], [0.06, 0.2]], 1, 3)], 0.014),
        card(shift(wood, 0.05), [rect(-0.22, 0.2, 0.46, 0.226)], 0.028),
        card('#f3e6c4', [soft([[-0.12, 0.226], [-0.13, 0.242], [0.06, 0.248], [0.24, 0.242], [0.23, 0.226]], 3), circle(-0.13, 0.243, 0.017, 14), circle(0.245, 0.243, 0.017, 14)], 0.036),
        card(brass, [turned(0.38, 0.226, [[0.04, 0], [0.04, 0.03], [0.034, 0.036], [0.001, 0.038]]), ribbon([[-0.06, 0.25], [-0.02, 0.33]], 0.006), ribbon([[0.02, 0.25], [-0.02, 0.33]], 0.006), circle(-0.02, 0.333, 0.009, 8)], 0.044, 0, { part: 'compass' }),
        glows('#ffd27a', [turned(0.2, 0.68, [[0.03, 0], [0.042, 0.04], [0.03, 0.08]], 1, 3)], 0.05, [0.2, 0.72, 1, 0.6], { always: true, move: swing, part: 'lantern' }),
        card('#3a3230', [{ ring: turned(0.2, 0.66, [[0.045, 0], [0.045, 0.018], [0.05, 0.02], [0.05, 0.1], [0.045, 0.104], [0.02, 0.13], [0.01, 0.15]]), holes: [box(0.176, 0.684, 0.036, 0.072), box(0.224, 0.684, 0.036, 0.072)] }, box(0.2, 0.8, 0.006, 0.13)], 0.058, 0, { move: swing, part: 'lantern' }),
        card(shift(beam, 0.03), [band((x) => high(x) - 0.03, -0.07, 0.03)], 0.02, 0, { high: 2 }),
        // The bunk with its curtain.
        card(shift(wood, -0.04), [rect(-0.86, 0, -0.36, 0.17)], 0.02),
        card(shift(wood, 0.06), [box(-0.74, 0.03, 0.2, 0.1), box(-0.49, 0.03, 0.2, 0.1), rect(-0.88, 0.165, -0.34, 0.185)], 0.03),
        card('#fbf3e0', [soft([[-0.83, 0.18], [-0.84, 0.23], [-0.72, 0.25], [-0.68, 0.2], [-0.68, 0.18]], 4)], 0.012),
        card(cloth, [soft([[-0.7, 0.18], [-0.68, 0.225], [-0.55, 0.24], [-0.4, 0.22], [-0.38, 0.18]], 4)], 0.016),
      ]),
      stand(-0.21, [
        // The ribs of the ship.
        card(beam, [rib(1), rib(-1)], 0.01, 0, { high: 0.9 }),
        card(shift(beam, 0.08), [1, -1].map((s) => ribbon(rib(s).slice(0, 28).map(([x, y]) => [x + s * 0.012, y] as const), 0.012)), 0.016, 0, { high: 0.9 }),
        card(brass, [turned(0.86, 0.52, [[0.001, -0.02], [0.008, 0], [0.004, 0.06]], 1, 0), { ring: circle(0.87, 0.44, 0.05, 24), holes: [circle(0.87, 0.44, 0.038, 24)] }], 0.022),
        card('#fbf3e0', [circle(0.87, 0.44, 0.04, 24)], 0.018),
        card('#a8323a', [ribbon([[0.852, 0.42], [0.888, 0.462]], 0.009, 0.003)], 0.026),
      ]),
      stand(0.42, [
        // A chest that is not quite shut, and a coil of rope.
        glows('#ffd158', [soft([[0.58, 0.14], [0.62, 0.18], [0.68, 0.17], [0.74, 0.19], [0.8, 0.17], [0.86, 0.18], [0.9, 0.14]], 4)], 0.012, [0.74, 0.18, 0.5, 0.3], { part: 'chest' }),
        card('#7a4a2c', [rect(0.56, 0, 0.92, 0.15)], 0.02, 0, { part: 'chest' }),
        card(shift('#7a4a2c', -0.05), [[[0.57, 0.15], [0.545, 0.25], [0.6, 0.3], [0.88, 0.3], [0.935, 0.25], [0.91, 0.15]]], 0.0, 0, { part: 'chest' }),
        card(brass, [box(0.74, 0.09, 0.05, 0.06), rect(0.6, 0, 0.622, 0.15), rect(0.858, 0, 0.88, 0.15)], 0.028, 0, { part: 'chest' }),
        card('#f3e6c4', [[-0.8, 0.07], [-0.76, 0], [-0.71, -0.06], [-0.68, -0.12]].map(([x, lean], n) => ribbon([[x, 0.12], [x - lean * 0.6, 0.33 + (n % 2) * 0.05]], 0.034)), 0.004, 0, { part: 'cask' }),
        card(cloth, [ribbon([[-0.784, 0.235], [-0.752, 0.24]], 0.012), ribbon([[-0.702, 0.26], [-0.668, 0.254]], 0.012)], 0.012, 0, { part: 'cask' }),
        card('#8f4a36', [turned(-0.74, 0, [[0.095, 0], [0.122, 0.1], [0.105, 0.21]], 1, 5)], 0.018, 0, { part: 'cask' }),
        card('#3a3230', [...[-0.05, 0, 0.05].map((x) => box(-0.74 + x, 0.01, 0.004, 0.19)), turned(-0.74, 0.035, [[0.109, 0], [0.116, 0.024]]), turned(-0.74, 0.155, [[0.12, 0], [0.114, 0.024]])], 0.03, 0, { part: 'cask' }),
      ]),
    ],
    ground: k.floor('#a06c44', 'boards'),
    rows: { ...k.rows(0.7, 0.55), back: k.row(-0.24, 0.1, 0.25, [[-1, -0.32], [0.72, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [0.52, 1]]) },
    fire: k.burning([0.2, 0.6, -0.1], 0.9),
  };
});

const tent = room('in a tent: an expedition, nomads, an army tent on campaign, a circus tent', (k) => {
  const { d, mood, card, glows } = k;
  const [one, two, rim] = pick(d, [['#d9b987', '#c9a06e', '#8c4a3c'], ['#b5432f', '#f0dcb0', '#d3a243'], ['#3f6f73', '#e9d3a0', '#c9672f']] as const);
  const high: High = (x) => 0.34 + 0.84 * (1 - Math.abs(x) / HALF) ** 1.55;
  // The way out, with its two flaps folded back.
  const door: Ring = [[-0.21, 0], [0.21, 0], ...line(16, (t) => { const a = t * Math.PI; return [0.21 * Math.cos(a), 0.36 + 0.3 * Math.sin(a) ** 0.75] as [number, number]; })];
  const about: [number, number] = [-0.32, 0.72];
  const swing = { how: 'rock', far: 0.07, takes: 4, about } as const;
  // The cloth in front hangs along the roof, with a scalloped border.
  const eaves: High = (x) => high(x) + 0.09;
  const side = (s: number): Ring => [...line(10, (t) => [s * (0.52 + 0.41 * t), eaves(0.52 + 0.41 * t)] as [number, number]), [s * 0.93, 0], ...flow([[s * 0.72, 0], [s * 0.77, 0.12], [s * 0.82, 0.27], [s * 0.68, 0.4], [s * 0.52, eaves(0.52)]], 6)];
  const border = (s: number, deep: number, out: number): Ring => [...line(12, (t) => [s * (0.5 + 0.43 * t), eaves(0.5 + 0.43 * t) + out] as [number, number]), ...line(36, (t) => { const x = 0.93 - 0.43 * t; return [s * x, eaves(x) - deep - 0.028 * Math.abs(Math.sin(t * Math.PI * 5))] as [number, number]; })];
  const flap = (s: number): Ring => [...flow([[s * 0.2, 0.62], [s * 0.23, 0.42], [s * 0.3, 0.3], [s * 0.25, 0.14], [s * 0.3, 0.0]], 5), ...flow([[s * 0.4, 0], [s * 0.35, 0.2], [s * 0.34, 0.34], [s * 0.3, 0.48], [s * 0.04, 0.7]], 5)];
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[-0.07, 0.62], [0.08, 0.6]], from: 0.2, half: 0.34, high: 0.72 }),
        card(two, [[[-0.17, 0.06], [-0.02, 0.06], [-0.095, 0.24]], [[0.1, 0.06], [0.21, 0.06], [0.155, 0.19]]], 0.05, 0.2),
      ]),
      stand(-0.5, [
        { ...card(one, [{ ring: gate(high, door) }], 0, 0.1, { high: 1.1 }), thick: 0.006 },
        // The cloth goes up to the pole in strips.
        card(two, strips(high, door), 0.004, 0.1, { high: 1.1 }),
        card(rim, [band(high, -0.03, 0.02), ribbon([...door.slice(1), door[0]], 0.018)], 0.014, 0.05, { high: 2 }),
        card(shift(one, 0.05), [flap(1), flap(-1)], 0.024, 0.03, { move: { how: 'rock', far: 0.01, takes: 4, about: [0, 0.7] } }),
      ]),
      stand(-0.38, [
        card('#7a5234', [box(-0.5, 0, 0.026, high(0.5) - 0.02), box(0.5, 0, 0.026, high(0.5) - 0.02), ribbon([[-0.5, 0.53], [-0.32, 0.72], [0, 0.93]], 0.018), ribbon([[0.5, 0.53], [0.32, 0.72], [0, 0.93]], 0.018)], 0.01, 0.02),
        glows('#ffd27a', [turned(-0.32, 0.5, [[0.026, 0], [0.04, 0.04], [0.026, 0.085]], 1, 3)], 0.03, [-0.32, 0.55, 0.95, 0.6], { always: true, move: swing, part: 'lantern' }),
        card('#3a3230', [turned(-0.32, 0.484, [[0.034, 0], [0.034, 0.018]]), turned(-0.32, 0.585, [[0.032, 0], [0.012, 0.025], [0.006, 0.04]]), box(-0.32, 0.62, 0.005, 0.1), box(-0.355, 0.5, 0.005, 0.09), box(-0.285, 0.5, 0.005, 0.09)], 0.038, 0, { move: swing, part: 'lantern' }),
        // A camp bed.
        card('#7a5234', [ribbon([[0.4, 0], [0.5, 0.12]], 0.016), ribbon([[0.5, 0], [0.4, 0.12]], 0.016), ribbon([[0.76, 0], [0.86, 0.12]], 0.016), ribbon([[0.86, 0], [0.76, 0.12]], 0.016), rect(0.36, 0.11, 0.9, 0.128)], 0.02, 0, { part: 'bed' }),
        card('#8c4a3c', [soft([[0.38, 0.125], [0.38, 0.17], [0.56, 0.19], [0.75, 0.175], [0.75, 0.125]], 4)], 0.03, 0, { part: 'bed' }),
        card('#fbf3e0', [soft([[0.72, 0.125], [0.73, 0.185], [0.82, 0.2], [0.89, 0.18], [0.88, 0.125]], 4)], 0.024, 0, { part: 'bed' }),
        // The map on a folding table.
        card('#a8774c', [rect(-0.86, 0.17, -0.5, 0.19), ribbon([[-0.82, 0], [-0.56, 0.17]], 0.018), ribbon([[-0.56, 0], [-0.82, 0.17]], 0.018)], 0.026, 0, { part: 'table' }),
        card('#f3e6c4', [soft([[-0.79, 0.19], [-0.79, 0.21], [-0.68, 0.216], [-0.58, 0.21], [-0.58, 0.19]], 3), circle(-0.795, 0.208, 0.016, 12)], 0.034, 0, { part: 'table' }),
        card('#4f7f8a', [turned(-0.56, 0.19, [[0.022, 0], [0.03, 0.02], [0.03, 0.05]], 1, 0)], 0.04, 0, { part: 'table' }),
      ]),
      stand(-0.21, [
        // The cloth at the sides, bound up.
        card(one, [side(1), side(-1)], 0.01, 0, { high: 0.7 }),
        card(shift(one, -0.07), both([0.35, 0.6, 0.85].map((t) => ribbon(flow([[0.93 - 0.2 * t, 0], [0.925 - 0.15 * t, 0.12], [0.925 - 0.1 * t, 0.27], [0.93 - 0.22 * t, 0.4], [0.93 - 0.34 * t, 0.52]], 5), 0.008, 0.005))), 0.017),
        card(blend(rim, one, 0.2), both([border(1, 0.035, 0.006)]), 0.024, 0, { high: 0.7 }),
        card(two, both([ribbon([[0.93, 0.255], [0.8, 0.275]], 0.03), ribbon(line(12, (t) => [0.5 + 0.43 * t, eaves(0.5 + 0.43 * t)] as [number, number]), 0.022)]), 0.032),
      ]),
      stand(0.42, [
        // A trunk with a rug rolled up on it.
        ...k.trunk(-0.74, 0, 0.32, 0.2, '#4f7468', 0.02),
        card(rim, [circle(-0.74, 0.255, 0.058, 26)], 0.03, 0, { part: 'rug' }),
        card('#f3e6c4', [ribbon(line(50, (t) => [-0.74 + 0.045 * (1 - t) * Math.cos(t * 16), 0.255 + 0.045 * (1 - t) * Math.sin(t * 16)] as [number, number]), 0.007)], 0.038, 0, { part: 'rug' }),
        // Cushions to sit on, and the kettle.
        card(rim, [soft([[0.66, 0.01], [0.64, 0.06], [0.67, 0.11], [0.78, 0.12], [0.89, 0.11], [0.92, 0.06], [0.9, 0.01], [0.78, 0]], 4)], 0.01, 0, { part: 'cushions' }),
        card('#4f7f8a', [soft([[0.68, 0.11], [0.665, 0.15], [0.69, 0.195], [0.78, 0.205], [0.87, 0.195], [0.895, 0.15], [0.88, 0.11], [0.78, 0.1]], 4)], 0.018, 0, { part: 'cushions' }),
        card('#f0dcae', [...many(5, (n) => star(0.7 + n * 0.04, 0.153, 0.016, 4, 0.5)), ...many(4, (n) => box(0.705 + n * 0.05, 0.02, 0.014, 0.075)), circle(0.655, 0.115, 0.012, 8), circle(0.905, 0.115, 0.012, 8)], 0.026, 0, { part: 'cushions' }),
        card('#c9743a', [turned(0.58, 0, [[0.05, 0], [0.066, 0.035], [0.055, 0.08], [0.018, 0.098], [0.01, 0.116], [0.001, 0.12]], 1, 3), ribbon(flow([[0.53, 0.03], [0.495, 0.055], [0.478, 0.098]], 5), 0.024, 0.012), { ring: circle(0.58, 0.09, 0.06, 24), holes: [circle(0.58, 0.09, 0.05, 24)] }], 0.034, 0, { part: 'kettle' }),
      ]),
    ],
    ground: { ...k.floor(mood.weather === 'snow' ? '#c9b79a' : '#c2a06c', 'sand'), rug: rug(k, '#9a4a34', '#e6c98e', { wide: 0.6, deep: 0.6 }) },
    rows: { ...k.rows(0.6, 0.55), back: k.row(-0.24, 0.1, 0.25, [[-1, -0.44], [0.34, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.5], [0.46, 1]]) },
    fire: k.burning([-0.3, 0.5, -0.1], 1),
  };
});

const hall = room('in the hall of a mansion or a manor, with portraits and a grand staircase; for the Middle Ages take "castle hall"', (k) => {
  const { d, card } = k;
  const [paper, wood, carpet] = pick(d, [['#5f7f74', '#7a4630', '#a8323a'], ['#a5604a', '#5f3b2a', '#2f5f73'], ['#6d6a8a', '#7a4a34', '#a8323a']] as const);
  const gold = '#d3a243';
  const stone = '#e9dcc2';
  const window = arch(0, 0.56, 0.36, 0.48, 18);
  const up = 9;
  // Seen from the front the stairs grow narrower as they go up to the landing.
  const step = (n: number) => ({ y: (n * 0.4) / up, h: 0.4 / up, w: 0.42 - n * 0.018 });
  const flight = (from: number, to: number, lift: number): Card[] => {
    const all = many(to - from, (n) => step(from + n));
    return [
      card(stone, all.map((s) => rect(-s.w, s.y, s.w, s.y + s.h - 0.007)), lift, 0.05),
      card(shift(stone, -0.12), all.map((s) => rect(-s.w - 0.012, s.y + s.h - 0.009, s.w + 0.012, s.y + s.h + 0.002)), lift + 0.006, 0.05),
      card(carpet, all.map((s) => rect(-s.w * 0.5, s.y, s.w * 0.5, s.y + s.h - 0.001)), lift + 0.01, 0.02),
      card(shift(carpet, 0.09), all.map((s) => rect(-s.w * 0.5, s.y + s.h - 0.012, s.w * 0.5, s.y + s.h + 0.003)), lift + 0.015, 0.02),
    ];
  };
  const balusters = (l: number, r: number, y: number, high: number): Ring[] => many(Math.round((r - l) / 0.045), (_, t) => turned(l + 0.02 + (r - l - 0.04) * t, y, [[0.01, 0], [0.005, 0.15], [0.013, 0.45], [0.006, 0.8], [0.01, 1]].map(([a, b]): Point => [a, b * high]), 1, 0));
  const banister = (s: number): { rail: Ring; posts: Ring[] } => {
    const at = (t: number): Point => [s * (0.45 - 0.17 * t), 0.4 * t];
    return { rail: ribbon([[at(0)[0], 0.13], [at(1)[0], 0.53]], 0.024), posts: many(9, (_, t) => { const [x, y] = at(t); return ribbon([[x, y], [x, y + 0.125]], 0.011); }) };
  };
  const rails = [banister(1), banister(-1)];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.08, 0.88], [0.08, 0.87]], from: 0.6, half: 0.5, high: 1.06 })),
      stand(-0.5, [
        ...k.wall({ high: 1.14, colour: paper, holes: [window], from: 0.44, edge: stone }),
        card(shift(wood, -0.04), [rect(-HALF, 0, HALF, 0.4)], 0.008, 0.1),
        card(wood, [-0.77, 0.77, -0.55, 0.55].map((x) => ({ ring: box(x, 0.02, 0.19, 0.34), holes: [box(x, 0.05, 0.13, 0.28)] })), 0.016, 0.08),
        card('#efe2c8', [frame(window, 4, 5, 0.008, 0.026)], 0.022),
        ...k.pictures([[-0.72, 0.68, 0.16, 0.24], [-0.44, 0.7, 0.13, 0.19], [0.44, 0.7, 0.13, 0.19], [0.72, 0.68, 0.16, 0.24]], gold, 0.024),
        // The gallery to the left and to the right of the landing.
        card(stone, [rect(-HALF, 0.385, HALF, 0.42)], 0.05, 0.05),
        card(wood, [...balusters(-0.93, -0.28, 0.42, 0.12), ...balusters(0.28, 0.93, 0.42, 0.12)], 0.056, 0.03),
        card(shift(wood, -0.05), [rect(-HALF, 0.535, -0.26, 0.557), rect(0.26, 0.535, HALF, 0.557), box(-0.27, 0.42, 0.034, 0.17), box(0.27, 0.42, 0.034, 0.17)], 0.064, 0.02),
      ]),
      stand(-0.42, [...flight(4, up, 0), ...flight(0, 4, 0.05)]),
      stand(-0.33, [
        card(wood, rails.flatMap((r) => r.posts), 0.0),
        card(shift(wood, -0.05), [...rails.map((r) => r.rail), ...[-0.47, 0.47].map((x) => turned(x, 0, [[0.032, 0], [0.032, 0.03], [0.02, 0.05], [0.024, 0.17], [0.036, 0.19], [0.036, 0.205]]))], 0.01),
        card(gold, [-0.47, 0.47].map((x) => turned(x, 0.205, [[0.022, 0], [0.008, 0.02], [0.012, 0.06], [0.006, 0.09]], 1, 2)), 0.016),
        ...[-0.47, 0.47].map((x, n) => k.glows('#ffdc98', [circle(x, 0.325, 0.036, 20)], 0.022 + n * 0.002, [x, 0.325, 0.6, 0.5])),
      ]),
      stand(-0.21, [
        // A knight who has stood here for ever, and a column on either side.
        card(stone, both([rect(0.84, 0.07, 0.93, 0.92)]), 0, 0, { high: 0.8 }),
        card(shift(stone, -0.08), both([rect(0.82, 0, 0.93, 0.07), rect(0.82, 0.9, 0.93, 0.98), rect(0.865, 0.09, 0.873, 0.88), rect(0.9, 0.09, 0.908, 0.88)]), 0.01),
        card('#8d99a5', [turned(-0.7, 0.04, [[0.06, 0], [0.036, 0.03], [0.045, 0.14], [0.052, 0.18], [0.05, 0.22], [0.075, 0.3], [0.09, 0.335], [0.03, 0.36], [0.036, 0.4], [0.03, 0.445], [0.001, 0.47]], 1, 3), ribbon(flow([[-0.78, 0.36], [-0.81, 0.27], [-0.785, 0.2]], 4), 0.034), ribbon(flow([[-0.62, 0.36], [-0.59, 0.27], [-0.6, 0.2]], 4), 0.034)], 0.024, 0, { part: 'knight' }),
        card('#4a525c', [box(-0.7, 0.42, 0.046, 0.009), box(-0.7, 0.04, 0.008, 0.18), box(-0.7, 0.255, 0.1, 0.014), box(-0.595, 0.04, 0.012, 0.56), ribbon(flow([[-0.74, 0.35], [-0.7, 0.33], [-0.66, 0.35]], 4), 0.008), rect(-0.8, 0, -0.6, 0.045)], 0.032, 0, { part: 'knight' }),
        card('#c3ccd2', [turned(-0.595, 0.58, [[0.012, 0], [0.024, 0.04], [0.001, 0.12]])], 0.04, 0, { part: 'knight' }),
        card(carpet, [ribbon(flow([[-0.7, 0.505], [-0.73, 0.57], [-0.79, 0.58], [-0.81, 0.53]], 5), 0.034, 0.01)], 0.018, 0, { part: 'knight' }),
        card(shift(wood, -0.02), [turned(0.7, 0, [[0.09, 0], [0.09, 0.03], [0.03, 0.05], [0.03, 0.17], [0.1, 0.19], [0.1, 0.21]])], 0.02),
        card('#3f6f86', [turned(0.7, 0.21, [[0.03, 0], [0.06, 0.05], [0.055, 0.1], [0.022, 0.14], [0.032, 0.16]], 1, 3)], 0.028),
        card('#4f7f56', many(7, (_, t) => leaf(0.7, 0.36, 0.17, Math.PI * (0.16 + 0.68 * t))), 0.02),
        card('#e0a0a8', many(7, (_, t) => circle(0.7 + 0.15 * Math.cos(Math.PI * (0.14 + 0.72 * t)), 0.37 + (0.12 + (Math.round(t * 6) % 2) * 0.045) * Math.sin(Math.PI * (0.14 + 0.72 * t)), 0.028, 12)), 0.034),
      ]),
      stand(0.43, [
        ...k.plant(-0.77, 0, 0.24, 0.014, stone), ...k.plant(0.77, 0, 0.24, 0.014, stone),
      ]),
    ],
    ground: { ...k.floor('#cbb491', 'tiles'), rug: rug(k, '#8f2f38', '#dcb35e', { wide: 0.24, deep: 2, at: 0.5 }) },
    rows: { ...k.rows(0.6, 0.62), back: k.row(-0.18, 0.08, 0.25, [[-1, -0.54], [0.56, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.64], [0.64, 1]]) },
    fire: k.burning([-0.4, 0.45, -0.1], 0.9, '#ffd292'),
  };
});

// ---- Added later ----

/** What stands on the shelves of a shop, from here to there: jars, tins, boxes and bottles, each on its own paper. */
const wares = ({ d }: Tools, shelves: [number, number, number, number][]): Record<'jars' | 'lids' | 'tins' | 'boxes' | 'labels' | 'bottles', Ring[]> => {
  const all = { jars: [] as Ring[], lids: [] as Ring[], tins: [] as Ring[], boxes: [] as Ring[], labels: [] as Ring[], bottles: [] as Ring[] };
  for (const [l, y, r, h] of shelves) {
    for (let x = l; x < r - 0.05; ) {
      const kind = pick(d, ['jars', 'tins', 'boxes', 'bottles'] as const);
      const [n, w] = { jars: [2, 0.05], tins: [3, 0.036], boxes: [2, 0.046], bottles: [4, 0.026] }[kind];
      const tall = h * between(d, 0.62, 0.86);
      const fits = Math.min(n, Math.floor((r - x) / w));
      for (let k = 0; k < fits; k++, x += w) {
        const c = x + w / 2;
        if (kind === 'jars') { all.jars.push(turned(c, y, [[w * 0.4, 0], [w * 0.44, tall * 0.2], [w * 0.44, tall * 0.72], [w * 0.3, tall * 0.84]])); all.lids.push(box(c, y + tall * 0.83, w * 0.66, tall * 0.13), circle(c, y + tall * 0.98, w * 0.1, 8)); }
        else if (kind === 'tins') { const row = tall > h * 0.74 ? 2 : 1; for (let q = 0; q < row; q++) { all.tins.push(box(c, y + q * h * 0.37, w * 0.86, h * 0.35)); all.labels.push(box(c, y + q * h * 0.37 + h * 0.09, w * 0.86, h * 0.15)); } }
        else if (kind === 'boxes') { all.boxes.push(box(c, y, w * 0.9, tall)); all.labels.push(circle(c, y + tall * 0.58, w * 0.25, 10)); }
        else { all.bottles.push(turned(c, y, [[w * 0.36, 0], [w * 0.36, tall * 0.56], [w * 0.13, tall * 0.76], [w * 0.13, tall * 0.98]])); all.labels.push(box(c, y + tall * 0.16, w * 0.72, tall * 0.24)); }
      }
      x += 0.012;
    }
  }
  return all;
};
/** The old kind of till, all brass and keys: the price jumps up behind the glass. */
const till = ({ card }: Tools, x: number, y: number, s: number, lift: number): Card[] => {
  const at = (r: Ring): Ring => moved(r, x, y, s);
  const part = 'till';
  return [
    card('#f7efd8', [at(box(-0.02, 1.16, 0.74, 0.22))], lift, 0, { part }),
    card('#b98a3c', [at([[-0.62, 0.3], [-0.6, 0.62], [-0.48, 0.92], [-0.48, 1.1], [0.48, 1.1], [0.48, 0.92], [0.6, 0.62], [0.62, 0.3]]), { ring: at(turned(0, 1.08, [[0.5, 0], [0.5, 0.3], [0.36, 0.42], [0.12, 0.46]])), holes: [at(box(0, 1.15, 0.72, 0.18))] }], lift + 0.006, 0, { part }),
    card('#7d5a2a', [at(rect(-0.68, 0, 0.68, 0.3)), at(rect(-0.56, 0.6, 0.56, 0.64)), at(ribbon([[0.62, 0.42], [0.84, 0.5], [0.84, 0.72]], 0.055))], lift + 0.013, 0, { part }),
    card('#fbf3dd', [...many(3, (r) => many(7, (k) => at(circle(-0.4 + k * 0.133 + (r % 2) * 0.03, 0.4 + r * 0.17 - (r > 0 ? 0.0 : 0.02), 0.045, 9)))).flat(), at(circle(0.84, 0.74, 0.06, 10)), at(box(0, 0.12, 0.2, 0.05))], lift + 0.02, 0, { part, thick: 0.004 }),
    card('#3a3233', [at(box(-0.2, 1.19, 0.035, 0.12)), at(box(-0.02, 1.19, 0.1, 0.035)), at(box(-0.02, 1.275, 0.1, 0.035)), at(box(0.14, 1.19, 0.1, 0.035)), at(box(0.14, 1.275, 0.1, 0.035))], lift + 0.003, 0, { part, thick: 0.004 }),
  ];
};
/** Scales with two pans. */
const scales = ({ card }: Tools, x: number, y: number, s: number, lift: number): Card[] => [
  card('#c39a45', [turned(x, y, [[0.36 * s, 0], [0.32 * s, 0.1 * s], [0.07 * s, 0.16 * s], [0.05 * s, 0.8 * s], [0.09 * s, 0.86 * s], [0.001, 0.98 * s]]), ribbon([[x - 0.72 * s, y + 0.74 * s], [x, y + 0.82 * s], [x + 0.72 * s, y + 0.86 * s]], 0.055 * s), soft([[x - s, y + 0.34 * s], [x - 0.72 * s, y + 0.25 * s], [x - 0.44 * s, y + 0.34 * s], [x - 0.44 * s, y + 0.38 * s], [x - s, y + 0.38 * s]], 3), soft([[x + s, y + 0.46 * s], [x + 0.72 * s, y + 0.37 * s], [x + 0.44 * s, y + 0.46 * s], [x + 0.44 * s, y + 0.5 * s], [x + s, y + 0.5 * s]], 3)], lift, 0, { part: 'scales' }),
  card('#6d5228', [-1, 1].flatMap((k) => { const top = y + (k < 0 ? 0.74 : 0.86) * s; const pan = y + (k < 0 ? 0.37 : 0.49) * s; return [-1, 1].map((q) => ribbon([[x + k * 0.72 * s, top], [x + (k * 0.72 + q * 0.26) * s, pan]], 0.018 * s)); }), lift + 0.004, 0, { part: 'scales', thick: 0.003 }),
];
const shop = room('in a shop, behind or before the counter: a grocer, a corner shop, a general store, a chemist, a bookseller at the till', (k) => {
  const { d, card } = k;
  const [paint, wood, cloth] = pick(d, [['#7f9c86', '#7a4a2e', '#a8432f'], ['#c79a5b', '#5f3b2a', '#2f6470'], ['#8fa7ac', '#8a5534', '#b5532f']] as const);
  const door = -0.72;
  const pane = box(door, 0.24, 0.2, 0.4);
  const window = box(-0.3, 0.3, 0.44, 0.4);
  const [l, r] = [0.04, 0.9];
  const h = 0.125;
  const ys = many(5, (n) => 0.235 + n * h);
  const all = wares(k, [...ys.slice(0, 4).map((y): [number, number, number, number] => [l + 0.02, y + 0.012, r - 0.02, h - 0.012])]);
  const lampAt = [-0.42, 0.22];
  const goods = many(12, (n) => n);
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.36, 0.62], [-0.26, 0.6]], land: 'town', from: 0.36, high: 0.86 })),
      stand(-0.5, [
        ...k.wall({ high: 0.98, colour: paint, holes: [pane, window], pattern: 'none', edge: '#f0e2c4' }),
        ...k.panelling(0.24, shift(paint, -0.09), 12).map((c) => ({ ...c, shapes: c.shapes.map((s) => ({ ring: within(s.ring, [door + 0.15, 0, HALF, 1]), holes: s.holes?.filter((q) => bounds(q)[0] > door + 0.15) })) })),
        // The door with its bell and the card on a string; the window with what is for sale in it.
        card(wood, [{ ring: box(door, 0, 0.29, 0.7), holes: [pane] }, frame(window, 3, 2, 0.01, 0.02), box(-0.3, 0.262, 0.52, 0.026)], 0.018, 0.05),
        card(shift(wood, 0.07), [{ ring: box(door, 0, 0.33, 0.735), holes: [box(door, 0.001, 0.275, 0.69)] }, { ring: box(door, 0.045, 0.2, 0.14), holes: [box(door, 0.062, 0.17, 0.106)] }], 0.026, 0.04),
        card('#d9a63f', [circle(door + 0.115, 0.32, 0.016, 12), box(door, 0.1, 0.14, 0.012), turned(door + 0.09, 0.735, [[0.034, 0], [0.028, 0.012], [0.02, 0.038], [0.001, 0.05]]), circle(door + 0.09, 0.73, 0.009, 8)], 0.034, 0, { part: 'bell', move: { how: 'rock', far: 0.05, takes: 3.2, about: [door + 0.09, 0.79] } }),
        card('#f8efda', [box(door - 0.01, 0.42, 0.12, 0.075)], 0.036, 0, { part: 'card' }), card(cloth, [box(door - 0.01, 0.455, 0.08, 0.012), box(door - 0.01, 0.435, 0.055, 0.008)], 0.041, 0, { part: 'card', thick: 0.004 }), card('#4a3a34', [ribbon([[door - 0.06, 0.494], [door - 0.01, 0.535], [door + 0.04, 0.494]], 0.004)], 0.033, 0, { part: 'card', thick: 0.004 }),
        card('#d8923a', many(5, (n) => turned(-0.46 + n * 0.08, 0.288, [[0.024, 0], [0.03, 0.03], [0.018, 0.055], [0.001, 0.06]], 1, 2)), 0.03, 0.03),
        card('#a9b86a', many(4, (n) => turned(-0.42 + n * 0.08, 0.288, [[0.02, 0], [0.026, 0.024], [0.018, 0.044], [0.001, 0.05]], 1, 2)), 0.036, 0.03),
        // The wall behind the counter: shelves up to where one needs the ladder.
        card(shift(wood, -0.13), [rect(l, 0.2, r, ys[4])], 0.02, 0.06),
        card('#cfe0d6', all.jars, 0.03, 0.05), card('#b5843f', all.lids, 0.034, 0.05), card(cloth, all.tins, 0.031, 0.05), card('#d9ac52', all.boxes, 0.032, 0.05), card('#47694c', all.bottles, 0.033, 0.05), card('#f7ecd2', all.labels, 0.038, 0.04, { thick: 0.003 }),
        card(wood, [{ ring: rect(l - 0.012, 0.2, r + 0.012, ys[4] + 0.022), holes: ys.slice(0, 4).map((y) => rect(l + 0.014, y + 0.012, r - 0.014, y + h - 0.002)) }, rect(l - 0.03, ys[4] + 0.02, r + 0.03, ys[4] + 0.045)], 0.044, 0.05),
        card(shift(wood, 0.09), [ys[4] + 0.045].flatMap((y) => [turned(0.2, y, [[0.06, 0], [0.075, 0.03], [0.07, 0.07], [0.04, 0.085]], 1, 2), box(0.42, y, 0.13, 0.05), box(0.43, y + 0.05, 0.1, 0.04), turned(0.66, y, [[0.05, 0], [0.055, 0.05], [0.03, 0.075], [0.03, 0.09]], 1, 2)]), 0.04, 0.06),
      ]),
      stand(-0.4, [
        // From the beam hang the lamps, a ham, sausages and brooms.
        card(shift(wood, -0.05), [rect(-HALF, 0.95, HALF, 1.03)], 0.012),
        ...lampAt.flatMap((x, n) => [card('#3a3233', [box(x, 0.86, 0.006, 0.1)], 0.02, 0, { part: `lamp${n}` }), { ...k.shade(x, 0.8, 0.15, '#f0cf8a', 0.026 + n * 0.002, 0.7), part: `lamp${n}` }]),
        card('#a5503c', [soft([[0.5, 0.93], [0.52, 0.9], [0.575, 0.83], [0.57, 0.76], [0.52, 0.735], [0.465, 0.76], [0.46, 0.83], [0.485, 0.9]], 4), ...[[0.7, 0.9, 1], [0.722, 0.835, -1], [0.7, 0.77, 1], [0.722, 0.705, -1]].map(([x, y, q]) => soft([[x - 0.016 - q * 0.008, y + 0.024], [x - q * 0.004, y + 0.034], [x + 0.016 - q * 0.004, y + 0.022], [x + 0.018 + q * 0.004, y - 0.01], [x + 0.008 + q * 0.008, y - 0.032], [x - 0.01 + q * 0.006, y - 0.028], [x - 0.018 + q * 0.002, y]], 3))], 0.02, 0, { part: 'ham', move: { how: 'rock', far: 0.025, takes: 4.4, about: [0.6, 0.95] } }),
        card('#ecd9b0', [soft([[0.5, 0.86], [0.545, 0.83], [0.54, 0.775], [0.51, 0.76], [0.485, 0.79], [0.485, 0.84]], 3)], 0.027, 0, { part: 'ham', thick: 0.004, move: { how: 'rock', far: 0.025, takes: 4.4, about: [0.6, 0.95] } }),
        card(shift(wood, 0.1), [box(-0.84, 0.6, 0.011, 0.33)], 0.02, 0, { part: 'broom' }), card('#d3ab58', [soft([[-0.852, 0.62], [-0.828, 0.62], [-0.815, 0.57], [-0.792, 0.478], [-0.84, 0.47], [-0.888, 0.478], [-0.865, 0.57]], 3)], 0.026, 0, { part: 'broom' }), card('#9a4a32', [box(-0.84, 0.585, 0.04, 0.008), box(-0.84, 0.562, 0.054, 0.008)], 0.032, 0, { part: 'broom', thick: 0.004 }),
      ]),
      stand(-0.33, [
        // The counter.
        card(shift(wood, -0.04), [rect(0.06, 0, 0.92, 0.2)], 0), card(shift(wood, 0.05), [rect(0.03, 0.196, 0.93, 0.224), rect(0.05, 0, 0.93, 0.024), ...many(6, (n) => ({ ring: box(0.135 + n * 0.143, 0.036, 0.124, 0.148), holes: [box(0.135 + n * 0.143, 0.052, 0.094, 0.116)] }))], 0.01),
        ...till(k, 0.64, 0.224, 0.15, 0.014), ...scales(k, 0.36, 0.224, 0.115, 0.018),
        card('#d9e6e0', [turned(0.16, 0.224, [[0.042, 0], [0.05, 0.02], [0.05, 0.07], [0.034, 0.09]], 1, 0), turned(0.85, 0.224, [[0.034, 0], [0.04, 0.02], [0.04, 0.055], [0.027, 0.07]])], 0.016, 0, { part: 'sweets' }),
        card('#d2503c', goods.map((n) => circle(0.135 + (n % 4) * 0.0165, 0.238 + Math.floor(n / 4) * 0.0165, 0.0075, 8)).concat(goods.slice(0, 9).map((n) => circle(0.834 + (n % 3) * 0.016, 0.238 + Math.floor(n / 3) * 0.015, 0.007, 8))), 0.024, 0, { part: 'sweets', thick: 0.004 }),
        card('#b5843f', [box(0.16, 0.312, 0.076, 0.014), circle(0.16, 0.332, 0.009, 8), box(0.85, 0.292, 0.06, 0.012), circle(0.85, 0.31, 0.008, 8)], 0.022, 0, { part: 'sweets' }),
      ]),
      stand(0.43, [
        // Sacks with their tops rolled down, and a crate of apples.
        card('#efe0c0', [soft([[-0.86, 0.13], [-0.8, 0.155], [-0.74, 0.13], [-0.8, 0.11]], 4)], 0.004), card('#7d5836', [soft([[-0.69, 0.1], [-0.64, 0.12], [-0.59, 0.1], [-0.64, 0.084]], 4)], 0.012),
        card('#c2a273', [soft([[-0.885, 0], [-0.89, 0.07], [-0.875, 0.125], [-0.8, 0.12], [-0.725, 0.125], [-0.71, 0.07], [-0.715, 0]], 4)], 0.008, 0, { part: 'sacks' }), card('#d6b98a', [soft([[-0.705, 0], [-0.71, 0.05], [-0.698, 0.096], [-0.64, 0.09], [-0.582, 0.096], [-0.57, 0.05], [-0.575, 0]], 4)], 0.018, 0, { part: 'sacks' }),
        card('#a5875a', [ribbon(flow([[-0.88, 0.124], [-0.8, 0.116], [-0.72, 0.124]], 5), 0.018), ribbon(flow([[-0.702, 0.095], [-0.64, 0.088], [-0.578, 0.095]], 5), 0.016), ribbon([[-0.77, 0.12], [-0.735, 0.19]], 0.012)], 0.026, 0, { part: 'sacks' }),
        card('#c03a2c', many(13, (n) => circle(0.665 + (n % 7) * 0.036 + (n > 6 ? 0.018 : 0), 0.1 + (n > 6 ? 0.026 : 0), 0.02, 12)), 0.006, 0, { part: 'apples' }), card('#5f8a48', many(6, (n) => leaf(0.68 + n * 0.038, 0.128 + (n % 2) * 0.012, 0.03, 0.9 + (n % 3) * 0.6, 0.3)), 0.012, 0, { part: 'apples' }),
        card(shift(wood, 0.16), [rect(0.63, 0.006, 0.92, 0.04), rect(0.63, 0.047, 0.92, 0.088)], 0.018, 0, { part: 'apples' }), card(shift(wood, 0.04), [0.645, 0.775, 0.905].map((x) => box(x, 0, 0.022, 0.094)), 0.026, 0, { part: 'apples' }),
      ]),
    ],
    ground: k.floor('#a5754a', 'boards'),
    rows: { ...k.rows(0.66, 0.6), back: k.row(-0.22, 0.1, 0.25, [[-1, -0.6], [0.0, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.56], [0.6, 1]]) },
    fire: k.burning([-0.1, 0.6, 0.05], 0.9, '#ffd292'),
  };
});

/** An aeroplane from the side, one long: its nose to the right. */
const PLANE = {
  body: flow([[-0.5, 0.055], [-0.42, 0.1], [-0.2, 0.115], [0.28, 0.115], [0.4, 0.1], [0.47, 0.062], [0.5, 0.03], [0.47, 0.002], [0.38, -0.012], [-0.24, -0.012], [-0.38, 0.014]], 5, true) as Ring,
  tail: [[-0.49, 0.08], [-0.52, 0.255], [-0.44, 0.255], [-0.3, 0.108]] as Ring,
  wing: [[0.08, 0.02], [-0.12, -0.05], [-0.18, -0.05], [-0.06, 0.03]] as Ring,
  fin: [[-0.4, 0.085], [-0.52, 0.115], [-0.56, 0.115], [-0.47, 0.07]] as Ring,
  engine: flow([[0.06, -0.012], [0.06, -0.052], [-0.02, -0.056], [-0.05, -0.034], [-0.02, -0.01]], 4, true) as Ring,
};
const airport = room('at an airport: waiting for a flight, a departure lounge, saying goodbye, coming home, a journey by plane in our own time', (k) => {
  const { d, mood, card, glows, lit } = k;
  const [livery, seats] = pick(d, [['#b8382f', '#3f6a80'], ['#2f5f96', '#c07a3a'], ['#2c6f73', '#8c3f38']] as const);
  const steel = '#dfe3e0';
  const night = mood.time === 'night';
  /** Out there it is as light as the day. */
  const out = (colour: string, shapes: readonly Shape[], lift: number, far: number, more: Partial<Card> = {}): Card => { const c = card(colour, shapes, lift, far, more); return { ...c, tone: { ...c.tone, glow: night ? 0.3 : 0.9 } }; };
  const jet = (x: number, y: number, long: number, turn = 0) => (ring: Ring): Ring => ring.map(([a, b]) => [x + (a * Math.cos(turn) - b * Math.sin(turn)) * long, y + (a * Math.sin(turn) + b * Math.cos(turn)) * long] as const);
  const [big, small] = [jet(0.18, 0.36, 0.98), jet(-0.5, 0.79, 0.2, 0.32)];
  // The glass wall: tall panes between thin posts, up to the roof.
  const bays = 7;
  const w = (HALF * 2 - 0.02) / bays;
  const panes = many(bays, (n) => -HALF + 0.01 + w * (n + 0.5)).flatMap((x) => [box(x, 0.13, w - 0.014, 0.46), box(x, 0.604, w - 0.014, 0.3)]);
  const board = -0.36;
  const letters = (y: number, from: number, to: number) => { const all: Ring[] = []; for (let x = from; x < to; x += 0.0125) if (d() < 0.84) all.push(box(x, y, 0.009, 0.013)); return all; };
  const lines = many(6, (n) => 0.838 - n * 0.026);
  const row = (x: number, n: number, lift: number): Card[] => [
    card('#4a5158', [rect(x - n * 0.06, 0.075, x + n * 0.06, 0.09), ...[-1, 1].flatMap((s) => [box(x + s * (n * 0.06 - 0.05), 0, 0.012, 0.08), box(x + s * (n * 0.06 - 0.05), 0, 0.06, 0.01)])], lift, 0, { part: 'seats' }),
    card(shift(seats, -0.05), many(n, (i) => soft([[x + (i - (n - 1) / 2) * 0.12 - 0.05, 0.1], [x + (i - (n - 1) / 2) * 0.12 - 0.052, 0.2], [x + (i - (n - 1) / 2) * 0.12 - 0.034, 0.222], [x + (i - (n - 1) / 2) * 0.12 + 0.034, 0.222], [x + (i - (n - 1) / 2) * 0.12 + 0.052, 0.2], [x + (i - (n - 1) / 2) * 0.12 + 0.05, 0.1]], 3)), lift + 0.006, 0, { part: 'seats' }),
    card(shift(seats, 0.05), many(n, (i) => soft([[x + (i - (n - 1) / 2) * 0.12 - 0.052, 0.086], [x + (i - (n - 1) / 2) * 0.12 - 0.05, 0.116], [x + (i - (n - 1) / 2) * 0.12 + 0.05, 0.116], [x + (i - (n - 1) / 2) * 0.12 + 0.052, 0.086]], 3)), lift + 0.02, 0, { part: 'seats' }),
    card('#c9ced0', many(n + 1, (i) => box(x + (i - n / 2) * 0.12, 0.088, 0.01, 0.06)).concat(many(n + 1, (i) => box(x + (i - n / 2) * 0.12, 0.146, 0.022, 0.009))), lift + 0.026, 0, { part: 'seats' }),
  ];
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[0.5, 0.78], [0.3, 0.8]], land: 'none', high: 0.95, from: 0.3 }),
        out('#6d8a86', [land(0.9, (x) => 0.3 + 0.012 * Math.sin(x * 5))], 0.02, 0.6),
        out('#e9eef0', [small(PLANE.body), small(PLANE.wing), small(PLANE.engine)], 0.026, 0.2, { part: 'jet', move: { how: 'drift', far: 0.02, takes: 9 } }), out(livery, [small(PLANE.tail)], 0.03, 0.2, { part: 'jet', move: { how: 'drift', far: 0.02, takes: 9 } }),
        // The tower where they watch over it all.
        out('#c6cdca', [turned(-0.72, 0.26, [[0.03, 0], [0.022, 0.24], [0.05, 0.28], [0.05, 0.29]]), box(-0.72, 0.625, 0.12, 0.014), box(-0.72, 0.638, 0.007, 0.06)], 0.034, 0.3), out(night ? '#ffd890' : '#3f5a66', [[[-0.77, 0.552], [-0.67, 0.552], [-0.658, 0.625], [-0.782, 0.625]]], 0.04, 0.2),
        out('#a3a8a3', [rect(-0.9, 0, 0.9, 0.285)], 0.046, 0.3), out('#f0e2a8', many(9, (n) => rect(-0.86 + n * 0.2, 0.232, -0.76 + n * 0.2, 0.242)), 0.05, 0.2, { thick: 0.003 }),
      ]),
      stand(-0.555, [
        out(shift(livery, 0.02), [big(PLANE.tail)], 0, 0.06), out('#f4f2ea', [big(PLANE.body)], 0.006, 0.04), out('#c9cfd0', [big(PLANE.fin), big(PLANE.wing)], 0.016, 0.06), out('#9aa5a9', [big(PLANE.engine)], 0.02, 0.05),
        out(livery, [big([[-0.46, 0.036], [0.485, 0.036], [0.49, 0.024], [-0.43, 0.024]])], 0.012, 0.05, { thick: 0.004 }),
        out(night ? '#ffe0a0' : '#35505c', [...many(22, (n) => big(box(-0.3 + n * 0.029, 0.062, 0.013, 0.022))), big([[0.405, 0.072], [0.435, 0.072], [0.415, 0.092], [0.39, 0.092]])], 0.012, 0, { thick: 0.004 }),
        out('#4a5056', [0.36, -0.02, -0.08].flatMap((x) => [big(box(x, -0.075, 0.008, 0.068)), big(circle(x, -0.078, 0.02, 14))]), 0.004, 0.1),
      ]),
      stand(-0.5, [
        // The steel between the panes, and the wall under it.
        card(steel, [{ ring: rect(-HALF, 0, HALF, 0.98), holes: panes }], 0, 0.08), card(shift(steel, -0.1), [rect(-HALF, 0.115, HALF, 0.135), rect(-HALF, 0.9, HALF, 0.94), ...many(12, (n) => box(-0.855 + n * 0.1555, 0.02, 0.13, 0.08))], 0.008, 0.06),
        card('#f4f1e6', [[[-HALF, 0.94], [HALF, 0.94], [HALF, 1.04], ...line(24, (t) => [HALF - 2 * HALF * t, 1.04 + 0.05 * Math.sin(t * Math.PI)] as [number, number])]], 0.016, 0.05),
        glows('#fff2d0', many(9, (n) => box(-0.8 + n * 0.2, 0.968, 0.11, 0.02)), 0.024, [0, 0.96, 1.4, 0.3, '#fff0d0']),
      ]),
      stand(-0.38, [
        // The board that says who goes where, and when.
        card('#8f989c', [box(board - 0.17, 0.87, 0.008, 0.1), box(board + 0.17, 0.87, 0.008, 0.1), box(board, 0.672, 0.52, 0.224)], 0), card('#20262c', [box(board, 0.684, 0.5, 0.2)], 0.008),
        glows('#f3c24a', lines.flatMap((y) => [...letters(y, board - 0.225, board - 0.185), ...letters(y, board + 0.17, board + 0.21)]), 0.015, [board, 0.76, 0.7, 0.3, '#ffd890'], { always: true, tone: { top: '#f0bd45', glow: lit ? 0.9 : 0.35 }, thick: 0.003 }), glows('#f7f3e4', lines.flatMap((y) => [...letters(y, board - 0.16, board - 0.16 + between(d, 0.09, 0.19)), ...letters(y, board + 0.085, board + 0.12)]), 0.017, undefined, { always: true, tone: { top: '#f2eedf', glow: lit ? 0.8 : 0.3 }, thick: 0.003 }),
        card('#e8b63c', [box(0.52, 0.72, 0.34, 0.1)], 0.004), card('#8f989c', [box(0.4, 0.82, 0.008, 0.14), box(0.64, 0.82, 0.008, 0.14)], 0),
        // A plane going up, and the way to the gates.
        card('#26262c', [...[[[-0.05, 0], [0.012, 0.012], [0.05, 0.005], [0.05, -0.004], [0.012, -0.012], [-0.05, -0.006]], [[0.012, 0.004], [-0.018, 0.042], [-0.03, 0.042], [-0.012, 0.0]], [[0.012, -0.004], [-0.018, -0.042], [-0.03, -0.042], [-0.012, 0.0]], [[-0.036, 0.0], [-0.054, 0.02], [-0.06, 0.02], [-0.052, -0.02], [-0.046, -0.02]]].map((r): Ring => r.map(([a, b]) => [0.43 + (a * 0.8 - b * 0.6) * 0.85, 0.77 + (a * 0.6 + b * 0.8) * 0.85] as const)), box(0.545, 0.761, 0.1, 0.014), [[0.59, 0.742], [0.63, 0.768], [0.59, 0.794]]], 0.011, 0, { thick: 0.004 }),
      ]),
      stand(-0.31, [...row(-0.6, 5, 0), ...row(0.66, 4, 0)]),
      stand(0.43, [
        // A trolley with everything they own, and on the other side a rope to wait behind.
        card('#8f989c', [ribbon([[0.93, 0.24], [0.9, 0.035], [0.62, 0.035]], 0.014), ribbon([[0.93, 0.24], [0.915, 0.26], [0.885, 0.262]], 0.016)], 0.004, 0, { part: 'cases' }), card('#33343a', [0.67, 0.87].map((x) => circle(x, 0.018, 0.018, 14)), 0.012, 0, { part: 'cases' }),
        card(livery, [[[0.636, 0.045], [0.63, 0.052], [0.63, 0.135], [0.637, 0.142], [0.873, 0.142], [0.88, 0.135], [0.88, 0.052], [0.874, 0.045]]], 0.01, 0, { part: 'cases' }), card('#d3a55a', [[[0.671, 0.146], [0.665, 0.152], [0.665, 0.22], [0.671, 0.226], [0.849, 0.226], [0.855, 0.22], [0.855, 0.152], [0.849, 0.146]]], 0.01, 0, { part: 'cases' }),
        card('#3a3c44', [...many(3, (n) => box(0.69 + n * 0.065, 0.05, 0.007, 0.086)), { ring: box(0.755, 0.138, 0.06, 0.02), holes: [box(0.755, 0.138, 0.044, 0.011)] }, box(0.71, 0.146, 0.012, 0.08), box(0.81, 0.146, 0.012, 0.08), { ring: box(0.76, 0.222, 0.05, 0.022), holes: [box(0.76, 0.222, 0.036, 0.013)] }], 0.02, 0, { part: 'cases' }), card('#fbf5e6', [[[0.853, 0.2], [0.872, 0.196], [0.876, 0.15], [0.857, 0.15]]], 0.026, 0, { part: 'cases', thick: 0.004 }),
        card('#5b636a', [-0.86, -0.6].flatMap((x) => [turned(x, 0, [[0.045, 0], [0.04, 0.012], [0.009, 0.02], [0.009, 0.2], [0.016, 0.205], [0.016, 0.222]])]), 0.01, 0, { part: 'rope' }), card(livery, [ribbon(flow([[-0.86, 0.206], [-0.73, 0.196], [-0.6, 0.206]], 5), 0.022)], 0.004, 0, { part: 'rope' }),
      ]),
    ],
    ground: k.floor('#c9cbc2', 'tiles'),
    rows: { ...k.rows(0.68, 0.6), back: k.row(-0.2, 0.1, 0.25, [[-1, -0.3], [0.42, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.56], [0.6, 1]]) },
    fire: k.burning([0, 0.7, 0.1], 0.6, '#fff0d4'),
  };
});

const castleHall = room('in the great hall of a castle, long ago: bare stone, banners, a long table, a wide hearth and torches; kings, knights, a feast, a murder at night (Macbeth, Lear, Hamlet, Beowulf)', (k) => {
  const { d, card } = k;
  const stone = pick(d, ['#8f8a86', '#978b7c', '#868c92']);
  const [first, second] = pick(d, [['#8e2b2f', '#d8a840'], ['#2f4f7a', '#e2cf9c'], ['#2f5a45', '#d8a840']] as const);
  const wood = '#5a3c2a';
  const iron = '#2b292e';
  const windows = [-0.3, 0, 0.3].map((x) => pointed(x, 0.56, 0.1, 0.36));
  const top: High = (x) => 1.04 + 0.1 * (1 - Math.abs(x) / HALF);
  /** A long cloth with two points, and what a family has on its shield. */
  const banner = (x: number, y: number, w: number, h: number, n: number): { cloth: Ring; rod: Ring; edge: Ring; sign: Ring[] } => ({
    cloth: [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y - h], [x + w * 0.25, y - h * 0.86], [x, y - h * 0.97], [x - w * 0.25, y - h * 0.86], [x - w / 2, y - h]],
    rod: box(x, y - 0.006, w + 0.04, 0.012),
    edge: [[x - w / 2, y - h * 0.1], [x + w / 2, y - h * 0.1], [x + w / 2, y - h * 0.14], [x - w / 2, y - h * 0.14]],
    sign: n % 2
      ? [[[x - w * 0.09, y - h * 0.3], [x + w * 0.09, y - h * 0.3], [x + w * 0.09, y - h * 0.42], [x + w * 0.3, y - h * 0.42], [x + w * 0.3, y - h * 0.52], [x + w * 0.09, y - h * 0.52], [x + w * 0.09, y - h * 0.74], [x - w * 0.09, y - h * 0.74], [x - w * 0.09, y - h * 0.52], [x - w * 0.3, y - h * 0.52], [x - w * 0.3, y - h * 0.42], [x - w * 0.09, y - h * 0.42]]]
      // A lily: one leaf up, two that fall over, and the band round them.
      : [soft([[x, y - h * 0.25], [x + w * 0.13, y - h * 0.42], [x + w * 0.05, y - h * 0.55], [x - w * 0.05, y - h * 0.55], [x - w * 0.13, y - h * 0.42]], 3), ...[-1, 1].map((s) => soft([[x + s * w * 0.07, y - h * 0.55], [x + s * w * 0.18, y - h * 0.43], [x + s * w * 0.31, y - h * 0.4], [x + s * w * 0.36, y - h * 0.5], [x + s * w * 0.27, y - h * 0.52], [x + s * w * 0.2, y - h * 0.5], [x + s * w * 0.12, y - h * 0.57]], 3)), box(x, y - h * 0.585, w * 0.36, h * 0.035), soft([[x - w * 0.07, y - h * 0.59], [x + w * 0.07, y - h * 0.59], [x + w * 0.11, y - h * 0.68], [x, y - h * 0.74], [x - w * 0.11, y - h * 0.68]], 3)],
  });
  const back = [banner(-0.15, 0.98, 0.13, 0.4, 0), banner(0.15, 0.98, 0.13, 0.4, 0)];
  const near = [banner(-0.84, 0.9, 0.15, 0.42, 0), banner(0.84, 0.9, 0.15, 0.42, 0)];
  const crossed = (x: number, y: number, s: number): Card[] => [
    card('#c3ccd2', [-1, 1].map((q) => ribbon([[x + q * s * 0.2, y - s * 0.62], [x - q * s * 0.42, y + s * 0.6]], s * 0.09, s * 0.03)), 0.014, 0.08, { part: 'arms' }), card(iron, [-1, 1].flatMap((q) => [ribbon([[x + q * s * 0.05, y - s * 0.46], [x + q * s * 0.33, y - s * 0.32]], s * 0.06), circle(x + q * s * 0.25, y - s * 0.72, s * 0.05, 8), ribbon([[x + q * s * 0.25, y - s * 0.7], [x + q * s * 0.2, y - s * 0.52]], s * 0.055)]), 0.02, 0.06, { part: 'arms' }),
    card(second, [soft([[x - s * 0.3, y + s * 0.34], [x, y + s * 0.38], [x + s * 0.3, y + s * 0.34], [x + s * 0.27, y - s * 0.06], [x, y - s * 0.4], [x - s * 0.27, y - s * 0.06]], 3)], 0.028, 0.05, { part: 'arms' }), card(first, [[[x, y + s * 0.335], [x + s * 0.255, y + s * 0.3], [x + s * 0.24, y - s * 0.02], [x, y - s * 0.02]], [[x, y - s * 0.02], [x, y - s * 0.34], [x - s * 0.14, y - s * 0.22], [x - s * 0.235, y - s * 0.02]]], 0.034, 0.04, { part: 'arms', thick: 0.004 }),
  ];
  const hearth = 0.6;
  const torch = (x: number, y: number, s: number, lift: number, n: number): Card[] => [
    card(iron, [turned(x, y, [[0.02 * s, 0], [0.035 * s, 0.1 * s], [0.06 * s, 0.24 * s], [0.07 * s, 0.3 * s]])], lift + 0.02, 0, { part: `torch${n}` }),
    k.glows('#d9481a', [flame(x, y + 0.26 * s, 0.42 * s)], lift, [x, y + 0.42 * s, 1.7 * s, 0.5, '#ff8a3a'], { always: true, tone: { top: '#d9481a', low: '#f08a2a', high: y + s * 0.6, glow: 0.8 }, part: `torch${n}`, move: { how: 'rock', far: 0.07, takes: 1.1 + n * 0.13, about: [x, y + 0.26 * s] } }), k.glows('#ffc24a', [flame(x, y + 0.27 * s, 0.25 * s, -0.08)], lift + 0.008, undefined, { always: true, part: `torch${n}`, move: { how: 'rock', far: 0.09, takes: 0.8 + n * 0.11, about: [x, y + 0.26 * s] } }),
  ];
  const chairs = [-0.5, -0.36, -0.2, -0.04, 0.1];
  const lamp = { x: 0, y: 0.76, r: 0.24 };
  const hammer = (s: number): Shape[] => [ribbon(flow([[s * 0.86, 0.6], [s * 0.76, 0.76], [s * 0.58, 0.88], [s * 0.36, 0.94]], 6), 0.045), rect(Math.min(s * 0.36, s * HALF), 0.925, Math.max(s * 0.36, s * HALF), 0.965), ribbon(flow([[s * 0.4, 0.95], [s * 0.3, 1.02], [s * 0.14, 1.075], [0, 1.09]], 6), 0.04), ribbon([[s * 0.93, 0.98], [0, 1.15]], 0.045)];
  return {
    layers: [
      stand(-0.6, k.outside({ sun: [[-0.3, 0.8], [0, 0.82], [0.3, 0.8]], land: 'none', half: 0.6, high: 1.02 })),
      stand(-0.5, [
        ...k.wall({ high: top, colour: stone, holes: windows, pattern: 'blocks' }),
        card(shift(stone, 0.09), windows.map((w) => ({ ring: grown(w, 0.022), holes: [w] })), 0.01, 0.1), card(iron, windows.flatMap((w) => { const [l, b, r, t] = bounds(w); return [box((l + r) / 2, b, 0.006, t - b), ...[0.25, 0.5, 0.72].map((q) => box((l + r) / 2, b + (t - b) * q, r - l, 0.005))]; }), 0.004, 0.1),
        card(first, back.map((b) => b.cloth), 0.024, 0.06, { part: 'banners' }), card(second, back.flatMap((b) => [...b.sign, b.edge]), 0.031, 0.05, { part: 'banners', thick: 0.004 }), card(wood, back.map((b) => b.rod), 0.036, 0.05, { part: 'banners' }),
        ...crossed(-0.55, 0.72, 0.19),
      ]),
      stand(-0.42, [
        // The high table: tall chairs behind it, a cloth, cups and candles.
        card(shift(wood, -0.05), [rect(-0.7, 0, 0.26, 0.05), rect(-0.74, 0, 0.3, 0.026)], 0.006),
        card(wood, chairs.map((x, n): Shape => { const high = n === 2 ? 0.44 : 0.36; const w = n === 2 ? 0.062 : 0.05; return { ring: [[x - w, 0.05], [x + w, 0.05], [x + w, high - 0.02], [x + w * 0.82, high + 0.012], [x, high + (n === 2 ? 0.07 : 0.045)], [x - w * 0.82, high + 0.012], [x - w, high - 0.02]], holes: [box(x, high - 0.08, w * 1.2, 0.065)] }; }), 0),
        card(first, chairs.map((x) => box(x, 0.2, 0.072, 0.1)), 0.005),
        card('#efe3c8', [[[-0.66, 0.236], [0.22, 0.236], [0.22, 0.216], ...line(40, (t) => [0.22 - 0.88 * t, 0.125 - 0.016 * Math.abs(Math.sin(t * Math.PI * 7))] as [number, number]), [-0.66, 0.216]]], 0.018), card(second, [rect(-0.66, 0.146, 0.22, 0.156)], 0.026, 0, { thick: 0.004 }), card(shift(wood, 0.03), [-0.62, 0.18].map((x) => box(x, 0.05, 0.036, 0.09)), 0.012),
        card('#cf9f45', [-0.57, -0.42, -0.27, 0.02, 0.15].flatMap((x) => [turned(x, 0.236, [[0.016, 0], [0.004, 0.008], [0.004, 0.024], [0.017, 0.034], [0.02, 0.058]])]).concat([turned(-0.12, 0.236, [[0.05, 0], [0.012, 0.008], [0.012, 0.016], [0.06, 0.03]])]), 0.022, 0, { part: 'cups' }),
        card('#b5733f', [soft([[-0.165, 0.264], [-0.155, 0.298], [-0.11, 0.312], [-0.075, 0.29], [-0.07, 0.264]], 4)], 0.018, 0, { part: 'cups' }), ...k.candles([[-0.5, 0.236, 0.075], [-0.34, 0.236, 0.09], [0.09, 0.236, 0.08]], 0.028, 0.7, 0.45),
      ]),
      stand(-0.33, [
        // The hearth, wide enough for a tree.
        card('#1f191b', [box(hearth, 0, 0.36, 0.3)], 0), ...k.fire(hearth, 0.035, 0.28, 0.24, 0.008), card('#4a3226', [ribbon([[hearth - 0.13, 0.02], [hearth + 0.12, 0.045]], 0.034), ribbon([[hearth - 0.11, 0.05], [hearth + 0.13, 0.018]], 0.034)], 0.02),
        card(shift(stone, 0.04), [{ ring: [[hearth - 0.25, 0], [hearth + 0.25, 0], [hearth + 0.25, 0.4], [hearth + 0.2, 0.44], [hearth + 0.15, 0.8], [hearth - 0.15, 0.8], [hearth - 0.2, 0.44], [hearth - 0.25, 0.4]], holes: [[[hearth - 0.17, 0.004], [hearth + 0.17, 0.004], [hearth + 0.17, 0.2], [hearth + 0.11, 0.265], [hearth, 0.29], [hearth - 0.11, 0.265], [hearth - 0.17, 0.2]]] }], 0.03),
        card(shift(stone, -0.04), [...many(4, (n) => [-1, 1].map((s) => box(hearth + s * 0.21, 0.02 + n * 0.09, n % 2 ? 0.06 : 0.044, 0.07))).flat(), box(hearth - 0.05, 0.53, 0.09, 0.05), box(hearth + 0.06, 0.61, 0.09, 0.05), box(hearth - 0.02, 0.7, 0.09, 0.05)], 0.038), card(shift(stone, 0.12), [box(hearth, 0.395, 0.54, 0.045)], 0.044),
        card(second, [soft([[hearth - 0.05, 0.58], [hearth, 0.59], [hearth + 0.05, 0.58], [hearth + 0.045, 0.52], [hearth, 0.47], [hearth - 0.045, 0.52]], 3)], 0.05), card(first, [soft([[hearth - 0.032, 0.565], [hearth, 0.572], [hearth + 0.032, 0.565], [hearth + 0.028, 0.525], [hearth, 0.492], [hearth - 0.028, 0.525]], 3)], 0.057, 0, { thick: 0.004 }),
      ]),
      stand(-0.215, [
        // Beams as heavy as ships, and an iron wheel full of candles.
        card(wood, [...hammer(1), ...hammer(-1)], 0), card(shift(stone, -0.02), both([rect(0.8, 0, 0.93, 0.6), rect(0.78, 0.58, 0.93, 0.64), rect(0.78, 0, 0.93, 0.06)]), 0.01), card(shift(stone, 0.05), both(many(6, (n) => rect(n % 2 ? 0.81 : 0.855, 0.075 + n * 0.083, n % 2 ? 0.86 : 0.92, 0.145 + n * 0.083))), 0.017),
        card(first, near.map((b) => b.cloth), 0.028, 0, { part: 'near' }), card(second, near.flatMap((b) => [...b.sign, b.edge]), 0.035, 0, { part: 'near', thick: 0.004 }), card(wood, near.map((b) => b.rod), 0.04, 0, { part: 'near' }),
        ...torch(-0.76, 0.24, 0.42, 0.02, 0),
        card(iron, [{ ring: circle(lamp.x, lamp.y, lamp.r, 40, 0.15), holes: [circle(lamp.x, lamp.y, lamp.r - 0.018, 40, 0.11)] }, ...[-1, 0, 1].map((s) => ribbon([[lamp.x + s * lamp.r * 0.96, lamp.y + (s ? 0.004 : 0.03)], [lamp.x, 0.95]], 0.005)), box(lamp.x, 0.93, 0.006, 0.17)], 0.03, 0, { part: 'wheel' }),
      ].concat(k.candles(many(9, (n) => { const a = Math.PI * (1 + (n + 0.5) / 9); return [lamp.x + lamp.r * 0.97 * Math.cos(a), lamp.y + lamp.r * 0.13 * Math.sin(a), 0.038] as [number, number, number]; }), 0.038, 1.1, 0.5).map((c) => ({ ...c, part: 'wheel' })))),
      stand(0.43, [
        // A bench, and a hound that waits for bones.
        card(wood, [rect(-0.92, 0.1, -0.58, 0.124), ...[-0.87, -0.63].map((x): Ring => [[x - 0.03, 0], [x + 0.03, 0], [x + 0.018, 0.1], [x - 0.018, 0.1]])], 0.01, 0, { part: 'bench' }), card('#cf9f45', [turned(-0.7, 0.124, [[0.024, 0], [0.006, 0.01], [0.006, 0.03], [0.024, 0.044], [0.028, 0.076]])], 0.018, 0, { part: 'bench' }),
        card('#7d6450', [
          soft([[0.665, 0.012], [0.655, 0.06], [0.69, 0.1], [0.75, 0.118], [0.82, 0.112], [0.872, 0.088], [0.895, 0.05], [0.888, 0.008]], 4), // the back, and the haunch
          soft([[0.7, 0.085], [0.685, 0.108], [0.655, 0.116], [0.632, 0.104], [0.612, 0.074], [0.576, 0.05], [0.566, 0.034], [0.58, 0.022], [0.62, 0.022], [0.66, 0.034], [0.7, 0.05]], 4), // the head on its paws
          soft([[0.56, 0.003], [0.552, 0.012], [0.562, 0.022], [0.64, 0.024], [0.7, 0.026], [0.7, 0.003]], 3), ribbon(flow([[0.888, 0.014], [0.92, 0.01], [0.93, 0.03], [0.915, 0.048]], 5), 0.013, 0.005),
        ], 0.01, 0, { part: 'hound' }),
        card('#4d3a30', [soft([[0.672, 0.112], [0.694, 0.106], [0.706, 0.07], [0.698, 0.038], [0.682, 0.036], [0.672, 0.07]], 3), circle(0.571, 0.04, 0.008, 8), ribbon(flow([[0.616, 0.068], [0.625, 0.062], [0.635, 0.066]], 3), 0.0045), ribbon(flow([[0.8, 0.02], [0.8, 0.055], [0.832, 0.078], [0.866, 0.064]], 5), 0.005), ribbon([[0.8, 0.02], [0.84, 0.016]], 0.005)], 0.018, 0, { part: 'hound', thick: 0.004 }), card(second, [ribbon(flow([[0.7, 0.1], [0.716, 0.07], [0.712, 0.03]], 4), 0.011)], 0.021, 0, { part: 'hound', thick: 0.004 }),
      ]),
    ],
    ground: { ...k.floor('#8a8278', 'stones'), rug: rug(k, first, second, { wide: 0.26, deep: 1.5, at: 0.35 }) },
    rows: { ...k.rows(0.66, 0.6), back: k.row(-0.2, 0.1, 0.25, [[-1, -0.66], [0.62, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.56], [0.56, 1]]) },
    fire: k.burning([0.46, 0.35, 0.05], 1.5, '#ff9a4a'),
    light: { dark: Math.max(0.55, k.mood.dark), much: k.mood.light.much * 0.8 },
  };
});

/** A pot as the Greeks painted them: the shape, and what is black on it. */
const potted = (x: number, y: number, h: number, kind: 'amphora' | 'krater' | 'hydria'): { clay: Ring[]; black: Ring[]; ears: Ring[] } => {
  const side: Point[] = { amphora: [[0.13, 0], [0.13, 0.04], [0.07, 0.07], [0.28, 0.44], [0.27, 0.6], [0.1, 0.72], [0.09, 0.9], [0.16, 0.96], [0.16, 1]] as Point[], krater: [[0.2, 0], [0.2, 0.06], [0.08, 0.12], [0.1, 0.22], [0.34, 0.42], [0.38, 0.72], [0.48, 0.96], [0.48, 1]] as Point[], hydria: [[0.15, 0], [0.15, 0.05], [0.09, 0.09], [0.33, 0.5], [0.3, 0.64], [0.11, 0.74], [0.1, 0.9], [0.17, 0.96], [0.17, 1]] as Point[] }[kind];
  const at = (t: number) => { const n = Math.max(1, side.findIndex(([, b]) => b >= t)); const [a, b] = [side[n - 1], side[n]]; return a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1] || 1); };
  const ring = (from: number, to: number, less = 0): Ring => turned(x, y, line(6, (t) => { const q = from + (to - from) * t; return [Math.max(0.01, at(q) - less), q] as [number, number]; }), h);
  const belly = kind === 'krater' ? [0.44, 0.7] : [0.34, 0.6];
  // A dancer or a warrior, as big as a thumb.
  const small = (cx: number, s: number): Ring[] => { const q = (a: number, b: number): Point => [x + (cx + a * s) * h, y + (belly[0] + 0.03 + b * (belly[1] - belly[0] - 0.05)) * h]; return [[q(-0.03, 0), q(-0.005, 0), q(0.012, 0.42), q(0.05, 0), q(0.08, 0), q(0.045, 0.5), q(0.04, 0.72), q(0.1, 0.88), q(0.09, 0.92), q(0.02, 0.8), q(-0.05, 0.6), q(-0.06, 0.56), q(-0.02, 0.62), q(-0.01, 0.45)], circle(...(q(0.02, 0.9) as [number, number]), 0.018 * h, 8)]; };
  const out = kind === 'krater' ? 0.4 : 0.3;
  return {
    clay: [turned(x, y, side, h, 0)],
    black: [ring(0, 0.05, -0.002), ring(kind === 'krater' ? 0.14 : 0.1, belly[0] - 0.03, -0.002), ring(belly[1] + 0.02, belly[1] + (kind === 'krater' ? 0.16 : 0.08), -0.002), ring(kind === 'krater' ? 0.95 : 0.8, 0.998, -0.002), ...[-0.13, 0, 0.13].flatMap((c) => small(c * (kind === 'krater' ? 1.5 : 1), 1))],
    ears: [-1, 1].map((s) => (kind === 'krater' ? ribbon(flow([[x + s * out * 0.9 * h, y + 0.5 * h], [x + s * out * 1.22 * h, y + 0.56 * h], [x + s * out * 1.1 * h, y + 0.68 * h]], 5), 0.045 * h) : ribbon(flow([[x + s * 0.09 * h, y + 0.9 * h], [x + s * 0.25 * h, y + 0.88 * h], [x + s * 0.27 * h, y + 0.62 * h]], 5), 0.045 * h))),
  };
};
/** The key pattern that runs on for ever. */
const meander = (from: number, to: number, y: number, h: number): Ring[] => {
  const n = Math.round((to - from) / (h * 1.25));
  const w = (to - from) / n;
  const t = h * 0.15;
  return many(n, (k): Ring => { const [a, b] = [from + k * w, from + (k + 1) * w]; const q = w - t * 1.0; return [[a, y], [b + 0.0005, y], [b + 0.0005, y + t], [a + t, y + t], [a + t, y + h - t], [a + q - t, y + h - t], [a + q - t, y + h * 0.5 + t / 2], [a + q * 0.55, y + h * 0.5 + t / 2], [a + q * 0.55, y + h * 0.5 - t / 2], [a + q, y + h * 0.5 - t / 2], [a + q, y + h], [a, y + h]]; });
};
/** A wall or a frame with a square way through it, down to the floor. */
const doorway = (half: number, high: number, wide: number, up: number): Ring => [[-half, 0], [-half, high], [half, high], [half, 0], [wide, 0], [wide, up], [-wide, up], [-wide, 0]];
const greekHouse = room('in a house or a palace in ancient Greece (or Rome): columns round a court, couches for a banquet, painted jars, oil lamps; philosophers, a symposium, Odysseus at home, a tragedy', (k) => {
  const { d, card, glows, mood } = k;
  const [wall, low, cloth] = pick(d, [['#e8cf9c', '#a5432f', '#3a6a7a'], ['#e6d6b4', '#8f3a30', '#6a4a72'], ['#e2bd86', '#2f5f6d', '#a5432f']] as const);
  const [clay, black] = ['#c9683a', '#2a2226'];
  const marble = '#f3ead6';
  const pillar = (x: number, w: number, high: number, foot = 0): { shaft: Ring; red: Ring; lines: Ring[]; caps: Ring[] } => ({
    shaft: turned(x, foot, [[w * 0.5, 0], [w * 0.47, high * 0.3], [w * 0.41, high * 0.9]]), red: turned(x, foot, [[w * 0.505, 0.01], [w * 0.475, high * 0.34]]),
    lines: [-0.26, 0, 0.26].map((s) => ribbon([[x + s * w, foot + high * 0.37], [x + s * w * 0.84, foot + high * 0.89]], w * 0.05)),
    caps: [box(x, foot - 0.002, w * 1.3, high * 0.03), turned(x, foot + high * 0.89, [[w * 0.42, 0], [w * 0.5, high * 0.025], [w * 0.7, high * 0.05]]), box(x, foot + high * 0.94, w * 1.5, high * 0.045)],
  });
  const far = [-0.25, 0.25].map((x) => pillar(x, 0.05, 0.6, 0.02));
  const mid = [-0.4, 0.4].map((x) => pillar(x, 0.082, 0.8));
  const near = [-0.84, 0.84].map((x) => pillar(x, 0.12, 0.94));
  const paint = (all: ReturnType<typeof pillar>[], lift: number, away: number): Card[] => [card(marble, all.map((p) => p.shaft), lift, away), card(low, all.map((p) => p.red), lift + 0.005, away), card(shift(marble, -0.09), all.flatMap((p) => p.lines), lift + 0.005, away, { thick: 0.004 }), card(shift(marble, 0.02), all.flatMap((p) => p.caps), lift + 0.011, away)];
  /** A couch to lie on at dinner: turned legs, a mattress with stripes, a cushion at the head end. */
  const couch = (x: number, w: number, way: number, colour: string, lift: number, n: number): Card[] => {
    const part = `couch${n}`;
    const leg = (q: number) => turned(x + q, 0, [[0.012, 0], [0.018, 0.02], [0.008, 0.035], [0.018, 0.06], [0.012, 0.09], [0.016, 0.13]]);
    return [
      card('#7a4e30', [leg(-w / 2 + 0.03), leg(w / 2 - 0.03), rect(x - w / 2, 0.115, x + w / 2, 0.142), ribbon(flow([[x + way * (w / 2 - 0.012), 0.13], [x + way * (w / 2 + 0.006), 0.2], [x + way * (w / 2 + 0.028), 0.235]], 4), 0.02)], lift, 0, { part }),
      card(colour, [soft([[x - w / 2 + 0.006, 0.142], [x - w / 2 + 0.002, 0.172], [x - w / 2 + 0.02, 0.186], [x + w / 2 - 0.02, 0.186], [x + w / 2 - 0.004, 0.172], [x + w / 2 - 0.006, 0.142]], 3), [[x - w * 0.22, 0.15], [x + w * 0.12, 0.15], [x + w * 0.12, 0.07], ...line(16, (t) => [x + w * 0.12 - w * 0.34 * t, 0.066 - 0.008 * Math.abs(Math.sin(t * Math.PI * 4))] as [number, number])]], lift + 0.008, 0, { part }),
      card('#ecd8a8', [...many(9, (m) => box(x - w / 2 + 0.03 + (m * (w - 0.06)) / 8, 0.146, 0.007, 0.036)), rect(x - w * 0.22, 0.082, x + w * 0.12, 0.092)], lift + 0.014, 0, { part, thick: 0.004 }),
      card(shift(low, 0.03), [soft([[x + way * (w / 2 - 0.1), 0.184], [x + way * (w / 2 - 0.105), 0.226], [x + way * (w / 2 - 0.05), 0.25], [x + way * (w / 2 + 0.006), 0.236], [x + way * (w / 2), 0.186]], 4)], lift + 0.012, 0, { part }),
    ];
  };
  const lampstand = (x: number, h: number, lift: number, n: number): Card[] => [
    card('#5a4030', [turned(x, 0, [[0.05, 0], [0.012, 0.02], [0.007, 0.05], [0.007, h - 0.02], [0.034, h]]), soft([[x - 0.035, h + 0.002], [x - 0.03, h + 0.024], [x + 0.02, h + 0.028], [x + 0.052, h + 0.024], [x + 0.03, h + 0.002]], 3)], lift, 0, { part: `lamp${n}` }),
    glows('#ffc85a', [flame(x + 0.05, h + 0.022, 0.055)], lift + 0.006, [x + 0.05, h + 0.04, 0.75, 0.5, '#ffb35a'], { always: true, part: `lamp${n}`, move: { how: 'rock', far: 0.08, takes: 1.2, about: [x + 0.05, h + 0.022] } }),
  ];
  const pots = [potted(-0.7, 0, 0.27, 'amphora'), potted(-0.86, 0, 0.19, 'hydria'), potted(0.78, 0, 0.21, 'krater')];
  const lyre = (x: number, y: number, s: number): { frame: Ring[]; strings: Ring[] } => ({ frame: [...[-1, 1].map((q) => ribbon(flow([[x + q * 0.1 * s, y], [x + q * 0.34 * s, y + 0.3 * s], [x + q * 0.3 * s, y + 0.7 * s], [x + q * 0.4 * s, y + s]], 5), 0.075 * s, 0.05 * s)), box(x, y + 0.82 * s, 0.86 * s, 0.05 * s), soft([[x - 0.24 * s, y + 0.1 * s], [x, y + 0.18 * s], [x + 0.24 * s, y + 0.1 * s], [x + 0.16 * s, y - 0.16 * s], [x - 0.16 * s, y - 0.16 * s]], 4)], strings: many(5, (n) => box(x + (n - 2) * 0.075 * s, y + 0.1 * s, 0.012 * s, 0.74 * s)) });
  const song = lyre(-0.64, 0.54, 0.16);
  const tree = 0.02;
  return {
    layers: [
      stand(-0.6, [
        ...k.outside({ sun: [[-0.16, 0.66], [0.17, 0.66]], land: 'none', half: 0.6, high: 0.9 }),
        // The court: a wall, a roof of tiles, an old olive and the altar.
        card('#e9dcbc', [rect(-0.55, 0, 0.55, 0.36)], 0.026, 0.3), card('#b86a48', [[[-0.55, 0.36], [0.55, 0.36], [0.55, 0.42], [-0.55, 0.42]]], 0.034, 0.3), card('#8f4a34', many(26, (n) => box(-0.54 + n * 0.0432, 0.36, 0.006, 0.056)), 0.04, 0.28, { thick: 0.004 }),
        card('#6d5a48', [ribbon(flow([[tree - 0.03, 0], [tree, 0.12], [tree - 0.02, 0.22], [tree + 0.02, 0.34]], 5), 0.045, 0.02), ribbon(flow([[tree, 0.18], [tree + 0.06, 0.26], [tree + 0.1, 0.32]], 4), 0.02, 0.01)], 0.046, 0.2), card('#7d9064', many(9, (n) => { const a = n * 0.7; return soft(many(8, (m) => { const t = (m / 8) * Math.PI * 2; return [tree + 0.02 + Math.cos(a) * 0.08 * (n ? 1 : 0) + 0.055 * Math.cos(t) * between(d, 0.85, 1.1), 0.41 + Math.sin(a) * 0.05 * (n ? 1 : 0) + 0.04 * Math.sin(t) * between(d, 0.85, 1.1)] as Point; }), 3); }), 0.052, 0.2, { part: 'olive', move: { how: 'rock', far: 0.012, takes: 5, about: [tree, 0] } }),
      ]),
      stand(-0.55, [...paint(far, 0, 0.18), card(marble, [rect(-0.5, 0.612, 0.5, 0.66), rect(-0.5, 0, 0.5, 0.024)], 0.016, 0.18)]),
      stand(-0.5, [
        card(wall, [doorway(HALF, 1, 0.34, 0.74)], 0, 0.12),
        card(low, both([rect(0.37, 0, HALF, 0.3)]), 0.008, 0.1), card(shift(low, -0.06), both(many(4, (n) => rect(0.44 + n * 0.125, 0.04, 0.54 + n * 0.125, 0.26))), 0.013, 0.1),
        card('#f3e6c4', [rect(-HALF, 0.8, HALF, 0.9), ...both([rect(0.37, 0.3, HALF, 0.325)])], 0.01, 0.1), card(black, meander(-0.92, 0.92, 0.82, 0.06), 0.017, 0.08, { thick: 0.004 }), card(low, [rect(-HALF, 0.79, HALF, 0.802), rect(-HALF, 0.898, HALF, 0.91)], 0.017, 0.08),
        card(marble, [doorway(0.385, 0.785, 0.345, 0.745)], 0.022, 0.08),
        // A lyre on its nail, and a shelf with cups.
        card('#8f5a34', [...song.frame, circle(-0.64, 0.7, 0.008, 8)], 0.026, 0.06, { part: 'lyre' }), card('#f7ecd0', song.strings, 0.021, 0.05, { part: 'lyre', thick: 0.003 }),
        card('#7a4e30', [rect(0.5, 0.52, 0.8, 0.536), box(0.54, 0.49, 0.014, 0.034), box(0.76, 0.49, 0.014, 0.034)], 0.026, 0.06), card(black, [...[0.56, 0.74].map((x) => turned(x, 0.536, [[0.022, 0], [0.006, 0.01], [0.006, 0.02], [0.044, 0.044], [0.046, 0.052]])), ...[0.56, 0.74].flatMap((x) => [-1, 1].map((s) => ribbon([[x + s * 0.04, 0.578], [x + s * 0.064, 0.588]], 0.007))), turned(0.65, 0.536, [[0.018, 0], [0.034, 0.04], [0.012, 0.07], [0.02, 0.09]])], 0.026, 0.05), card(clay, [turned(0.65, 0.55, [[0.026, 0], [0.0325, 0.022]]), box(0.56, 0.576, 0.06, 0.006), box(0.74, 0.576, 0.06, 0.006)], 0.032, 0.05, { thick: 0.004 }),
        card(marble, [rect(-HALF, 0.985, HALF, 1.03)], 0.03, 0.06),
      ]),
      stand(-0.4, [...paint(mid, 0, 0.05), card(marble, [rect(-HALF, 0.795, HALF, 0.85)], 0.024, 0.05), card(cloth, [curtain(0.36, -0.13, 0.02, 0.79).cloth, curtain(-0.36, 0.13, 0.02, 0.79).cloth], -0.012, 0.05), card(shift(cloth, -0.07), [...curtain(0.36, -0.13, 0.02, 0.79).folds, ...curtain(-0.36, 0.13, 0.02, 0.79).folds], -0.007, 0.05)]),
      stand(-0.31, [
        ...couch(-0.6, 0.38, -1, cloth, 0, 0), ...couch(0.6, 0.38, 1, cloth, 0.002, 1),
        // A low table before each of them, with grapes and bread.
        card('#94643e', [-0.6, 0.6].flatMap((x) => [rect(x - 0.09, 0.075, x + 0.09, 0.088), ...[-0.07, 0, 0.07].map((q) => ribbon([[x + q, 0.076], [x + q * 1.15, 0.03], [x + q, 0]], 0.012))]), 0.03, 0, { part: 'tables' }), card('#6a3f63', [-0.63, 0.57].flatMap((x) => many(7, (n) => circle(x + (n % 4) * 0.011 - (n > 3 ? -0.005 : 0), 0.094 + (n > 3 ? 0.01 : 0), 0.0075, 8))), 0.036, 0, { part: 'tables' }), card('#d9a758', [-0.55, 0.65].map((x) => soft([[x - 0.03, 0.088], [x - 0.026, 0.106], [x, 0.114], [x + 0.026, 0.106], [x + 0.03, 0.088]], 3)), 0.036, 0, { part: 'tables' }),
      ]),
      stand(-0.215, [...paint(near, 0, 0), ...lampstand(-0.41, 0.42, 0.03, 0), ...lampstand(0.41, 0.42, 0.034, 1)]),
      stand(0.43, [card(clay, pots.flatMap((p) => p.clay), 0.01, 0, { part: 'pots' }), card(black, pots.flatMap((p) => p.ears), 0.004, 0, { part: 'pots' }), card(black, pots.flatMap((p) => p.black), 0.017, 0, { part: 'pots', thick: 0.004 })]),
    ],
    ground: { ...k.floor('#d9c39a', 'tiles'), rug: rug(k, shift(low, 0.03), '#f0dfb4', { wide: 0.4, deep: 0.62, at: 0.16 }) },
    rows: { ...k.rows(0.62, 0.62), back: k.row(-0.2, 0.1, 0.25, [[-1, -0.42], [0.42, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.56], [0.6, 1]]) },
    fire: k.burning([-0.4, 0.45, 0], 0.9 + mood.dark * 0.3, '#ffb060'),
  };
});

/** What a crowd looks like with the light behind the ring: shoulders and hats, no faces. */
const publicRow = (d: Dice, y: number, r: number, from = -HALF, to = HALF): Ring => {
  const n = Math.round((to - from) / (r * 2.7));
  const w = (to - from) / n;
  return [[from, 0], ...many(n, (k): Point[] => {
    const x = from + w * (k + 0.5) + between(d, -0.1, 0.1) * w;
    const up = y + between(d, 0, r * 0.9);
    const hat = d() < 0.6;
    const head: Point[] = hat
      ? [[-1.25, 1.75], [-0.72, 1.85], [-0.66, 2.7], [0.6, 2.75], [0.7, 1.88], [1.25, 1.75]].map(([a, b]) => [x + a * r * 0.8, up + b * r])
      : line(7, (t) => [x - Math.cos(t * Math.PI) * r * 0.78, up + (1.45 + 0.95 * Math.sin(t * Math.PI)) * r]);
    return [[Math.max(from, x - w * 0.52), y - r], [x - w * 0.46, up + r * 0.45], [x - r * 0.5, up + r * 0.85], ...head, [x + r * 0.5, up + r * 0.85], [x + w * 0.46, up + r * 0.45], [Math.min(to, x + w * 0.52), y - r]];
  }).flat(), [to, 0]];
};
const ring = room('in a boxing ring: ropes, bright lamps, a dark hall full of people; a fight for money or for the title, wrestling', (k) => {
  const { d, card, glows, mood } = k;
  const [one, two, rope] = pick(d, [['#b5322c', '#2f5489', '#f0e4c8'], ['#a8322d', '#2c6f73', '#e8c98a'], ['#c0622a', '#2f4a72', '#f0e4c8']] as const);
  const hall = '#4a4158';
  const heights = [0.115, 0.185, 0.255];
  /** A post with its cushion: red for the one, blue for the other. */
  const posts = (x: number, high: number, w: number, lift: number, colours: [string, string]): Card[] => [
    card('#8c8f96', both([box(x, 0, w * 0.36, high), circle(x, high, w * 0.28, 12)]), lift, 0),
    ...colours.map((c, n) => card(c, [soft([[-w / 2, heights[0] - 0.035], [-w / 2, heights[2] + 0.04], [-w * 0.3, heights[2] + 0.052], [w * 0.3, heights[2] + 0.052], [w / 2, heights[2] + 0.04], [w / 2, heights[0] - 0.035], [w * 0.3, heights[0] - 0.047], [-w * 0.3, heights[0] - 0.047]].map(([a, b]): Point => [(n ? 1 : -1) * x + a, b]), 2)], lift + 0.01, 0)),
    card(rope, both(heights.map((y) => box(x, y - 0.007, w * 1.05, 0.012))), lift + 0.018, 0, { thick: 0.004 }),
  ];
  const ropes = (half: number, thin: number, dip: number, lift: number): Card[] => heights.map((y, n) => card(n === 1 ? rope : n ? two : one, [ribbon(flow([[-half, y], [-half / 2, y - dip * 0.7], [0, y - dip], [half / 2, y - dip * 0.7], [half, y]], 6), thin)], lift + n * 0.003, 0, { move: { how: 'bob', far: 0.003, takes: 3 + n * 0.4, after: n } }));
  const lamps = [-0.45, -0.15, 0.15, 0.45];
  const corner = -0.78;
  return {
    layers: [
      stand(-0.6, [
        card('#2a2433', [land(HALF, (x) => 1.0 + 0.16 * (1 - (x / HALF) ** 2))], 0, 0.1, { high: 0.9 }),
        // Iron under the roof, and smoke that hangs in the light.
        card('#453c50', [...many(9, (n) => { const x = -0.88 + n * 0.22; return ribbon([[x, 0.98 + 0.12 * (1 - x * x)], [x + (n % 2 ? -0.11 : 0.11), 0.86]], 0.012); }), rect(-0.92, 0.85, 0.92, 0.868), ...many(4, (n) => box(-0.66 + n * 0.44, 0.4, 0.02, 0.46))], 0.008, 0.1),
        card('#5a5066', [cloud(d, -0.4, 0.72, 0.7, 6), cloud(d, 0.42, 0.66, 0.66, 6)], 0.018, 0.1, { move: { how: 'drift', far: 0.03, takes: 14 } }),
        card(hall, [publicRow(d, 0.52, 0.022)], 0.028, 0.1), card(shift(hall, 0.06), [publicRow(d, 0.44, 0.024)], 0.036, 0.08),
      ]),
      stand(-0.5, [card(shift(hall, 0.005), [publicRow(d, 0.35, 0.028)], 0, 0.06), card(shift(hall, 0.09), [publicRow(d, 0.26, 0.032)], 0.01, 0.04), card('#f3e3b8', many(5, (n) => { const x = between(d, -0.85, 0.85); return box(x, 0.38 + (n % 3) * 0.05, 0.016, 0.01); }), 0.016, 0, { thick: 0.003 })]),
      stand(-0.42, [
        card(shift(hall, 0.01), [publicRow(d, 0.15, 0.038)], 0, 0.03), card(shift(hall, 0.075), [publicRow(d, 0.06, 0.042)], 0.012, 0.02),
      ]),
      stand(-0.36, [
        // The lamps over the ring: big tin shades on one beam.
        card('#23202a', [rect(-0.62, 0.93, 0.62, 0.95), ...[-0.5, 0.5].map((x) => box(x, 0.94, 0.008, 0.14)), ...lamps.map((x) => box(x, 0.88, 0.009, 0.06))], 0),
        card('#3f6b62', lamps.map((x) => turned(x, 0.8, [[0.105, 0], [0.098, 0.014], [0.034, 0.066], [0.022, 0.09]])), 0.01), ...lamps.map((x, n) => glows('#fff1c4', [soft([[x - 0.075, 0.799], [x - 0.04, 0.782], [x, 0.777], [x + 0.04, 0.782], [x + 0.075, 0.799]], 3)], 0.004 + n * 0.001, [x, 0.76, 0.9, 0.55, '#fff0c8'], { always: true, tone: { top: '#fff1c4', glow: 1.3 } })),
      ]),
      stand(-0.27, [
        // The far side: the floor of the ring stands higher than the public.
        card(shift(one, -0.06), [rect(-0.93, 0, 0.93, 0.03)], 0), ...ropes(0.8, 0.013, 0.012, 0.008), ...posts(0.8, 0.31, 0.06, 0.018, [one, '#e8dfca']),
      ]),
      sheet(0.5, [
        ...ropes(0.86, 0.0115, 0.02, 0.0), ...posts(0.86, 0.32, 0.075, 0.012, ['#e8dfca', two]),
      ], 78, 1),
      stand(0.4, [
        // The stool, the towel and the bucket of the man in this corner.
        card('#8a5634', [rect(corner - 0.06, 0.088, corner + 0.06, 0.106), ribbon([[corner - 0.036, 0.09], [corner - 0.052, 0]], 0.014), ribbon([[corner + 0.036, 0.09], [corner + 0.052, 0]], 0.014), box(corner, 0.036, 0.08, 0.01)], 0, 0, { part: 'stool' }), card('#fbf5e6', [[[corner - 0.026, 0.112], [corner + 0.024, 0.112], [corner + 0.028, 0.046], [corner - 0.022, 0.042]]], 0.008, 0, { part: 'stool' }), card(two, [box(corner + 0.001, 0.056, 0.048, 0.008)], 0.013, 0, { part: 'stool', thick: 0.003 }),
        card('#8f9aa3', [turned(corner + 0.13, 0, [[0.03, 0], [0.042, 0.066]])], 0.004, 0, { part: 'pail' }), card('#5f6a74', [box(corner + 0.13, 0.062, 0.09, 0.008), ribbon(flow([[corner + 0.09, 0.066], [corner + 0.13, 0.112], [corner + 0.17, 0.066]], 5), 0.005)], 0.01, 0, { part: 'pail', thick: 0.004 }),
      ]),
    ],
    ground: { ...k.floor('#d9cdb2'), flat: [{ colour: mood.tone(shift(two, 0.02), 0.04).top, shapes: [{ ring: circle(0, 0.16, 0.24, 48, 0.78), holes: [circle(0, 0.16, 0.222, 48, 0.77)] }, { ring: star(0, 0.16, 0.13, 5, 0.42).map(([x, y]) => [x, 0.32 - y] as const) }] }] },
    rows: { ...k.rows(0.76, 0.6), back: k.row(-0.18, 0.06, 0.26, [[-1, -0.76], [0.76, 1]]), middle: k.row(-0.04, 0.03, 0.31, [[-1, -0.78], [0.78, 1]]), front: k.row(0.22, 0, 0.36, [[-1, -0.6], [0.8, 1]]) },
    fire: { at: [0, 0.72, 0.05], colour: '#fff0cc', much: 2.2 },
    light: { dark: 0.85, much: mood.light.much * 0.55, key: blend(mood.light.key, '#ffe6bc', 0.5), behind: '#15121b' },
  };
});

/** Rooms to look at things in. In the middle stands the skeleton of a lizard, or somebody of marble. */
const showing = (about: string, lizard: boolean) => room(about, (k) => {
  const { d, card, glows, lit } = k;
  const [paper, wood, velvet] = pick(d, [['#8a3f3a', '#5f3b2a', '#a8323a'], ['#4d6f66', '#5a3a2a', '#a8432f'], ['#46607c', '#5f3b2a', '#a8323a']] as const);
  const [gold, marble, bone] = ['#cf9f45', '#ece3d0', '#efe3c4'];
  const way = arch(0, 0.001, 0.52, 0.8, 18);
  const beyond = arch(0, 0.001, 0.3, 0.56, 16);
  /** Something to look at in every frame: hills with a moon, a ship, a vase with flowers. */
  const art = (x: number, y: number, w: number, h: number, what: number): [string, Shape[]][] => what === 0
    ? [['#c9d3c0', [box(x, y, w, h)]], ['#f0c766', [circle(x + w * 0.2, y + h * 0.7, h * 0.11, 16)]], ['#5d7f6a', [moved(hills(d, w / 2, h * 0.24, h * 0.5, 8).ring, x, y)]], ['#3a5a48', [moved(hills(d, w / 2, h * 0.1, h * 0.27, 10).ring, x, y)]]]
    : what === 1
      ? [['#d9b98a', [box(x, y, w, h)]], ['#3f6b82', [rect(x - w / 2, y, x + w / 2, y + h * 0.3)]], ['#5a3a2a', [[[x - w * 0.24, y + h * 0.33], [x + w * 0.26, y + h * 0.33], [x + w * 0.18, y + h * 0.2], [x - w * 0.18, y + h * 0.2]], box(x, y + h * 0.3, w * 0.02, h * 0.56)]], ['#f7ecd2', [[[x + w * 0.02, y + h * 0.4], [x + w * 0.24, y + h * 0.42], [x + w * 0.02, y + h * 0.84]], [[x - w * 0.02, y + h * 0.4], [x - w * 0.2, y + h * 0.42], [x - w * 0.02, y + h * 0.74]]]]]
      : [['#4a3a3a', [box(x, y, w, h)]], ['#7d9a5c', many(5, (_, t) => leaf(x, y + h * 0.42, h * 0.32, Math.PI * (0.15 + 0.7 * t)))], ['#e08a6a', many(5, (_, t) => circle(x + h * 0.26 * Math.cos(Math.PI * (0.1 + 0.8 * t)), y + h * 0.48 + h * 0.26 * Math.sin(Math.PI * (0.1 + 0.8 * t)), h * 0.085, 12))], ['#d8c9a0', [turned(x, y + h * 0.08, [[w * 0.1, 0], [w * 0.2, h * 0.14], [w * 0.16, h * 0.28], [w * 0.1, h * 0.34]], 1, 3)]]];
  const hung: [number, number, number, number, number][] = [[-0.68, 0.46, 0.3, 0.22, 0], [-0.4, 0.5, 0.13, 0.17, 2], [0.42, 0.48, 0.15, 0.19, 2], [0.7, 0.46, 0.27, 0.22, 1]];
  const canvases = hung.map(([x, y, w, h, what]) => art(x, y, w, h, what));
  // The lizard: seen from the side, with its tail in the air and all its ribs.
  const [bx, by, s] = [-0.04, 0.0, 0.6];
  const B = (a: number, b: number): Point => [bx + a * s, by + b * s];
  const spine: Point[] = [B(-0.82, 0.6), B(-0.62, 0.52), B(-0.42, 0.53), B(-0.22, 0.58), B(0, 0.62), B(0.2, 0.66), B(0.34, 0.76), B(0.42, 0.88)];
  const back = flow(spine, 6);
  const ribs = many(9, (n) => { const x = -0.1 + n * 0.038; const top = 0.6 + n * 0.008; const deep = 0.2 * Math.sin(Math.PI * (0.22 + 0.6 * (n / 8))) + 0.03; return ribbon(flow([B(x, top), B(x + 0.03, top - deep * 0.5), B(x + 0.012, top - deep)], 4), 0.0095, 0.005); });
  const limb = (all: [number, number][], from: number, to: number): Ring => ribbon(flow(all.map(([a, b]) => B(a, b)), 5), from, to);
  const skeleton: Shape[] = [
    ribbon(back, 0.017, 0.02), ...many(26, (n) => { const p = back[4 + Math.round(n * 1.35)] ?? back.at(-1)!; return ribbon([[p[0], p[1]], [p[0] - 0.005, p[1] + 0.022]], 0.0075); }), ...ribs,
    // Hip and legs, small arms, and a head that is mostly teeth.
    soft([B(-0.22, 0.6), B(-0.12, 0.63), B(-0.08, 0.55), B(-0.14, 0.47), B(-0.22, 0.52)], 3), limb([[-0.13, 0.54], [-0.03, 0.4], [-0.02, 0.36]], 0.03, 0.022), limb([[-0.02, 0.36], [-0.15, 0.2], [-0.16, 0.16]], 0.022, 0.016), limb([[-0.16, 0.16], [-0.09, 0.09], [-0.1, 0.075]], 0.018, 0.013), limb([[-0.1, 0.082], [-0.02, 0.07], [0.03, 0.066]], 0.012, 0.005), limb([[-0.17, 0.54], [-0.17, 0.4], [-0.15, 0.37]], 0.024, 0.018), limb([[-0.15, 0.37], [-0.29, 0.23], [-0.29, 0.2]], 0.018, 0.013), limb([[-0.29, 0.2], [-0.24, 0.1], [-0.25, 0.076]], 0.014, 0.01), limb([[-0.25, 0.08], [-0.17, 0.072], [-0.13, 0.066]], 0.011, 0.005),
    limb([[0.23, 0.6], [0.26, 0.5], [0.3, 0.47]], 0.012, 0.008), limb([[0.3, 0.47], [0.36, 0.5], [0.38, 0.48]], 0.009, 0.005),
    { ring: [B(0.36, 0.9), B(0.4, 0.99), B(0.5, 1.0), B(0.62, 0.95), B(0.72, 0.9), B(0.73, 0.86), ...many(7, (n): Point[] => [B(0.7 - n * 0.032, 0.82), B(0.684 - n * 0.032, 0.86)]).flat(), B(0.46, 0.85), B(0.4, 0.85)], holes: [circle(...(B(0.465, 0.94) as [number, number]), 0.014, 12), soft([B(0.53, 0.945), B(0.59, 0.925), B(0.58, 0.9), B(0.52, 0.905)], 3)] },
    [B(0.4, 0.85), B(0.46, 0.8), B(0.56, 0.775), B(0.68, 0.77), B(0.7, 0.79), ...many(5, (n): Point[] => [B(0.67 - n * 0.032, 0.82), B(0.655 - n * 0.032, 0.79)]).flat(), B(0.47, 0.83)],
  ];
  const stage = 0.045;
  const lifted = (shape: Shape): Shape => { const up = (r: Ring): Ring => r.map(([x, y]) => [x, y + stage] as const); return 'ring' in shape ? { ring: up(shape.ring), holes: shape.holes?.map(up) } : up(shape); };
  /** A case of glass on legs, with a treasure in it. */
  const glassCase = (x: number, w: number, n: number): Card[] => [
    card(wood, [box(x, 0, w, 0.11), ...[-1, 1].map((q) => box(x + q * (w / 2 - 0.006), 0.1, 0.012, 0.2)), box(x, 0.294, w + 0.016, 0.016), box(x, 0.105, w + 0.016, 0.014)], 0.02, 0, { part: `case${n}` }), card(shift(wood, 0.07), [{ ring: box(x, 0.015, w - 0.03, 0.08), holes: [box(x, 0.028, w - 0.056, 0.054)] }], 0.028, 0, { part: `case${n}` }), glows('#fff0cc', [box(x, 0.284, w - 0.03, 0.008)], 0.012, [x, 0.22, 0.5, 0.45, '#ffe6b4'], { part: `case${n}` }), card(velvet, [box(x, 0.118, w * 0.6, 0.028)], 0.006, 0, { part: `case${n}` }), card(blend(paper, '#e6ede6', 0.42), [box(x, 0.11, w - 0.02, 0.19)], 0, 0.05, { part: `case${n}` }),
  ];
  /** Somebody of marble on a pedestal: where, how large, and how far in front. */
  const goddess = (x: number, y: number, size: number, lift: number, part: string): Card[] => {
    const at = (all: Ring[]): Ring[] => all.map((r) => r.map(([a, b]) => [x + (a - 0.71) * size, y + b * size] as const));
    return [
      card(shift(marble, -0.05), at([rect(0.63, 0, 0.79, 0.024), rect(0.645, 0.024, 0.775, 0.15), rect(0.63, 0.15, 0.79, 0.17)]), lift + 0.02, 0, { part }),
      card('#f6efe0', at([soft([[0.68, 0.17], [0.672, 0.24], [0.666, 0.3], [0.676, 0.345], [0.664, 0.385], [0.65, 0.42], [0.66, 0.436], [0.69, 0.444], [0.699, 0.452], [0.696, 0.468], [0.69, 0.49], [0.7, 0.516], [0.722, 0.518], [0.734, 0.496], [0.728, 0.468], [0.722, 0.45], [0.745, 0.436], [0.762, 0.418], [0.756, 0.39], [0.738, 0.375], [0.735, 0.34], [0.752, 0.3], [0.756, 0.24], [0.746, 0.17]], 4)]), lift + 0.028, 0, { part }),
      card(shift(marble, -0.13), at([...[0.0, 0.022, 0.044].map((q) => ribbon(flow([[0.748 - q * 0.5, 0.3], [0.716 - q * 0.4, 0.25], [0.7 - q * 0.3 + q * 0.6, 0.175]], 4), 0.0045)), ribbon(flow([[0.67, 0.3], [0.71, 0.285], [0.752, 0.302]], 4), 0.01), ribbon(flow([[0.691, 0.5], [0.712, 0.504], [0.733, 0.49]], 4), 0.006)]), lift + 0.034, 0, { part, thick: 0.004 }),
    ];
  };
  return {
    layers: [
      stand(-0.6, [
        // The next room, with a goddess at the end of it.
        card(shift(paper, 0.1), [rect(-0.45, 0, 0.45, 0.92)], 0, 0.3), card(marble, [gate(() => 0.92, beyond, 0.45)], 0.01, 0.3), card(shift(paper, 0.2), [beyond], 0.004, 0.36), card(shift(marble, -0.08), [ribbon([...beyond.slice(1), beyond[0]], 0.02)], 0.016, 0.25),
      ]),
      stand(-0.5, [
        ...k.wall({ high: 1.02, colour: paper, pattern: 'none', edge: marble }).slice(0, 1).map((c) => ({ ...c, shapes: [{ ring: gate(() => 1.02, way) }] })), card(marble, [rect(-HALF, 0.96, HALF, 1.03), rect(-HALF, 0.88, HALF, 0.9)], 0.012, 0.08), card(shift(marble, -0.07), many(31, (n) => box(-0.9 + n * 0.06, 0.93, 0.03, 0.03)), 0.018, 0.08),
        card(shift(paper, -0.06), both([rect(0.29, 0, HALF, 0.22)]), 0.008, 0.1), card(marble, both([rect(0.29, 0.22, HALF, 0.236), rect(0.29, 0, HALF, 0.03)]), 0.014, 0.08), card(marble, [ribbon([...way.slice(1), way[0]], 0.052)], 0.022, 0.05), card(gold, [star(0, 0.845, 0.034, 8, 0.5)], 0.03, 0.03),
        // The paintings: every one hangs from a cord, and has a lamp of its own.
        card('#3a2f2c', hung.flatMap(([x, y, w, h]) => [ribbon([[x - w * 0.3, y + h], [x, 0.875]], 0.0035), ribbon([[x + w * 0.3, y + h], [x, 0.875]], 0.0035)]), 0.012, 0.08, { thick: 0.003 }),
        ...canvases.flatMap((c, n) => c.map(([colour, shapes], m) => card(colour, shapes, 0.02 + m * 0.0032 + n * 0.0004, 0.06, { thick: 0.003, part: `painting${n}` }))),
        card(gold, hung.map(([x, y, w, h]) => ({ ring: box(x, y - 0.024, w + 0.05, h + 0.05), holes: [box(x, y + 0.003, w - 0.006, h - 0.006)] })), 0.036, 0.04), card(shift(gold, -0.12), hung.map(([x, y, w, h]) => ({ ring: box(x, y - 0.009, w + 0.02, h + 0.02), holes: [box(x, y - 0.001, w + 0.003, h + 0.003)] })), 0.043, 0.04, { thick: 0.004 }),
        glows(lit ? '#ffe2a0' : '#d8b66a', hung.map(([x, y, w, h]) => box(x, y + h + 0.038, w * 0.4, 0.013)), 0.05, [-0.6, 0.6, 0.8, 0.35, '#ffe0a4']),
      ]),
      stand(-0.41, [
        card(marble, [rect(-0.62, 0, 0.5, stage)], 0.012, 0.03), card(shift(marble, -0.09), [rect(-0.64, stage - 0.004, 0.52, stage + 0.006)], 0.018, 0.02), ...(lizard ? [
          card('#5a4a44', [box(bx - 0.09 * s, stage, 0.008, 0.52 * s), box(bx + 0.24 * s, stage, 0.008, 0.62 * s)], 0.004, 0.02), card(bone, skeleton.map(lifted), 0.022, 0.02, { part: 'lizard', move: { how: 'rock', far: 0.006, takes: 6, about: [bx, stage] } }),
        ] : goddess(0, stage, 1.75, 0.02, 'goddess')),
      ]),
      stand(-0.215, [
        card(marble, both([rect(0.85, 0.08, 0.93, 0.9)]), 0, 0, { high: 0.8 }), card(shift(marble, -0.07), both([rect(0.83, 0, 0.93, 0.08), rect(0.83, 0.88, 0.93, 0.96), ...[0.866, 0.89, 0.914].map((x) => box(x, 0.1, 0.006, 0.76))]), 0.008),
        ...glassCase(-0.7, 0.2, 0), card('#c9683a', [turned(-0.7, 0.146, [[0.022, 0], [0.012, 0.012], [0.042, 0.06], [0.038, 0.08], [0.015, 0.098], [0.022, 0.122]])], 0.012, 0, { part: 'case0' }), card('#2a2226', [turned(-0.7, 0.2, [[0.0425, 0], [0.043, 0.012]]), turned(-0.7, 0.248, [[0.016, 0], [0.022, 0.02]]), ...[-1, 1].map((q) => ribbon(flow([[-0.7 + q * 0.014, 0.258], [-0.7 + q * 0.04, 0.254], [-0.7 + q * 0.04, 0.224]], 3), 0.006))], 0.016, 0, { part: 'case0', thick: 0.004 }),
        // On the other side somebody of marble, without arms.
        ...goddess(0.71, 0, 1, 0, 'statue'),
      ]),
      stand(0.43, [
        // A rope, so nobody comes too near, and a bench to sit and look.
        card(gold, [-0.88, -0.66].map((x) => turned(x, 0, [[0.036, 0], [0.034, 0.01], [0.008, 0.02], [0.007, 0.15], [0.013, 0.156], [0.013, 0.17], [0.001, 0.182]])), 0.012, 0, { part: 'rope' }), card(velvet, [ribbon(flow([[-0.88, 0.158], [-0.82, 0.118], [-0.77, 0.106], [-0.72, 0.118], [-0.66, 0.158]], 5), 0.019)], 0.004, 0, { part: 'rope' }),
        card(wood, [ribbon(flow([[0.64, 0.0], [0.655, 0.05], [0.66, 0.08]], 3), 0.014), ribbon(flow([[0.9, 0.0], [0.885, 0.05], [0.88, 0.08]], 3), 0.014), rect(0.62, 0.078, 0.92, 0.092)], 0.008, 0, { part: 'bench' }), card(velvet, [soft([[0.626, 0.092], [0.624, 0.114], [0.65, 0.124], [0.89, 0.124], [0.916, 0.114], [0.914, 0.092]], 3)], 0.014, 0, { part: 'bench' }), card(gold, many(5, (n) => circle(0.67 + n * 0.05, 0.11, 0.005, 8)), 0.021, 0, { part: 'bench', thick: 0.003 }),
      ]),
    ],
    ground: k.floor('#a8784c', 'boards'),
    rows: { ...k.rows(0.6, 0.64), back: k.row(-0.24, 0.1, 0.25, [[-1, -0.56], [0.58, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.58], [0.58, 1]]) },
    fire: k.burning([0, 0.7, 0.05], 0.8, '#ffe2b0'),
  };
});
const museum = showing('in a museum: a skeleton of a dinosaur, treasure behind glass, paintings, science, old bones, archaeology', true);
const gallery = showing('in an art gallery or a palace full of art: paintings in gold frames, statues, treasure behind glass, a visit, a theft', false);

/** A figure of plaster in the clothes of the season, without a head. */
const dummy = ({ card }: Tools, x: number, s: number, colour: string, way: number, lift: number, n: number): Card[] => {
  const at = (all: readonly Point[]): Point[] => all.map(([a, b]) => [x + a * s * way, b * s]);
  const part = `dummy${n}`;
  return [
    card('#4a3a34', [turned(x, 0, [[0.12 * s, 0], [0.1 * s, 0.02 * s], [0.018 * s, 0.05 * s], [0.018 * s, 0.4 * s]])], lift, 0, { part }),
    card('#ead9bd', [soft(at([[-0.03, 0.9], [-0.035, 1.0], [-0.02, 1.04], [0.02, 1.04], [0.035, 1.0], [0.03, 0.9]]), 3), circle(x, 1.06 * s, 0.022 * s, 10)], lift + 0.004, 0, { part }),
    card(colour, [soft(at([[-0.05, 0.94], [-0.13, 0.9], [-0.15, 0.8], [-0.1, 0.7], [-0.07, 0.62], [-0.12, 0.46], [-0.19, 0.24], [-0.24, 0.11], [0, 0.085], [0.26, 0.11], [0.2, 0.26], [0.12, 0.46], [0.075, 0.62], [0.12, 0.72], [0.15, 0.8], [0.13, 0.9], [0.05, 0.94], [0, 0.88]]), 4)], lift + 0.01, 0, { part }),
    card(shift(colour, -0.08), [...[-0.12, -0.02, 0.1].map((q) => ribbon(flow(at([[q * 0.45, 0.56], [q * 0.8, 0.34], [q * 1.5, 0.11]]), 4), 0.012 * s)), soft(at([[-0.075, 0.645], [0, 0.63], [0.08, 0.645], [0.08, 0.6], [0, 0.588], [-0.075, 0.6]]), 3)], lift + 0.017, 0, { part, thick: 0.004 }),
  ];
};
const store = room('in a department store: floors of glass counters under a glass dome, hats, gloves and dresses, a grand staircase; shopping, a shop girl, a lady of fashion', (k) => {
  const { d, card, glows, lit } = k;
  const [paint, metal, carpet] = pick(d, [['#e6d3ae', '#b98a3c', '#a8323a'], ['#dccdb8', '#a5803f', '#2f5f6d'], ['#e8d2b4', '#b98a3c', '#5f3f72']] as const);
  const glassy = ['#d98a4a', '#5f9a8f', '#e6c36a', '#a8463c'];
  const [cx, cy] = [0, 0.8];
  // The dome, as one sees it from below: a fan of coloured panes.
  const fan = (r: number, a: number): Point => [cx + r * Math.cos(a) * 1.28, cy + r * Math.sin(a)];
  const rings = [[0.07, 0.17], [0.18, 0.27], [0.28, 0.345]];
  const panes = glassy.map(() => [] as Ring[]);
  rings.forEach(([a, b], r) => { const n = [7, 14, 21][r]; for (let m = 0; m < n; m++) { const [p, q] = [((m + 0.06) / n) * Math.PI, ((m + 0.94) / n) * Math.PI]; panes[(m + r) % (r === 1 ? 4 : 2) + (r === 2 ? 2 : 0)].push([fan(a, p), fan(b, p), fan(b, (p + q) / 2), fan(b, q), fan(a, q), fan(a, (p + q) / 2)]); } });
  const storeys = [0.32, 0.58];
  const bays = [-0.79, -0.5, 0.5, 0.79];
  const rail = (y: number): Ring[] => both([rect(0.32, y + 0.075, HALF, 0.088 + y), ...many(17, (n) => box(0.335 + n * 0.0365, y + 0.02, 0.005, 0.058)), ...many(5, (n) => circle(0.39 + n * 0.12, y + 0.048, 0.017, 12))]);
  const stripes = (x: number, y: number, high: number): Ring[] => many(4, (n) => box(x - 0.072 + n * 0.048, y, 0.032, high));
  // Whoever is upstairs is only a shape.
  const people = [-0.86, -0.7, -0.43, 0.44, 0.58, 0.87].map((x, n): [number, number, boolean] => [x, storeys[n % 2], n % 2 === 0]);
  const steps = many(8, (n) => ({ y: n * 0.04, w: 0.3 - n * 0.012 }));
  const counter = (x: number, w: number, n: number): Card[] => [
    card(shift(paint, -0.02), [rect(x - w / 2, 0, x + w / 2, 0.075)], 0.004, 0, { part: `counter${n}` }), card('#c9d8d2', [rect(x - w / 2 + 0.008, 0.075, x + w / 2 - 0.008, 0.19)], 0, 0.04, { part: `counter${n}` }), card(metal, [rect(x - w / 2 - 0.008, 0.188, x + w / 2 + 0.008, 0.204), rect(x - w / 2, 0.066, x + w / 2, 0.08), ...[-1, -0.333, 0.333, 1].map((q) => box(x + q * (w / 2 - 0.005), 0.07, 0.009, 0.125)), rect(x - w / 2 - 0.004, 0, x + w / 2 + 0.004, 0.014)], 0.016, 0, { part: `counter${n}` }),
  ];
  const hat = (x: number, y: number, s: number): Ring => [[x - 0.5 * s, y], [x + 0.5 * s, y], [x + 0.46 * s, y + 0.08 * s], [x + 0.24 * s, y + 0.1 * s], [x + 0.2 * s, y + 0.36 * s], [x - 0.2 * s, y + 0.38 * s], [x - 0.24 * s, y + 0.1 * s], [x - 0.46 * s, y + 0.08 * s]];
  return {
    layers: [
      stand(-0.6, [
        card(shift(paint, -0.03), [rect(-HALF, 0, HALF, 0.8), line(40, (t) => [...fan(0.37, Math.PI * t)] as [number, number])], 0, 0.2), ...glassy.map((c, n) => glows(blend(c, '#fff3d4', lit ? 0.1 : 0.32), panes[n], 0.012 + n * 0.0008, n ? undefined : [0, 1, 1.2, 0.4, '#ffdc9a'], { always: true, tone: { top: blend(c, '#fff3d4', lit ? 0.1 : 0.32), glow: lit ? 0.55 : 0.8 }, thick: 0.004 })),
        card(metal, [{ ring: line(40, (t) => [...fan(0.365, t * Math.PI)] as [number, number]).concat(line(40, (t) => [...fan(0.345, Math.PI * (1 - t))] as [number, number])) }, line(12, (t) => [...fan(0.062, t * Math.PI)] as [number, number])], 0.02, 0.1),
      ]),
      stand(-0.5, [
        // Two galleries round the hall, with goods and visitors behind the rail.
        card(shift(paint, 0.03), [...both([rect(0.32, 0, HALF, 0.8)]), [[-HALF, 0.79], [-HALF, 1.02], ...line(40, (t) => [...fan(0.41, Math.PI * (1 - t))] as [number, number]).filter(([, y]) => y > 1.02), [HALF, 1.02], [HALF, 0.79], ...line(40, (t) => [...fan(0.365, Math.PI * t)] as [number, number])]], 0, 0.1),
        card('#5f4a42', bays.flatMap((x) => [arch(x, 0.345, 0.22, 0.2, 14), arch(x, 0.605, 0.22, 0.18, 14), arch(x, 0.02, 0.22, 0.27, 14)]), 0.006, 0.1), glows(lit ? '#e8a95a' : '#8a6a52', bays.flatMap((x) => [arch(x, 0.345, 0.19, 0.18, 14), arch(x, 0.605, 0.19, 0.162, 14), arch(x, 0.02, 0.19, 0.25, 14)]), 0.01, [0.6, 0.5, 1.1, 0.25, '#ffd08a'], { tone: lit ? { top: '#d9954e', glow: 0.5 } : k.mood.tone('#8a6a52', 0.1) }),
        card(carpet, [...bays.filter((_, n) => n % 2 === 0).flatMap((x) => stripes(x, 0.36, 0.1)), ...bays.filter((_, n) => n % 2).flatMap((x) => stripes(x, 0.62, 0.085))], 0.016, 0.08), card('#e9dcc0', [...bays.filter((_, n) => n % 2).flatMap((x) => [hat(x - 0.045, 0.4, 0.075), hat(x + 0.045, 0.4, 0.075)]), ...bays.filter((_, n) => n % 2 === 0).flatMap((x) => [hat(x - 0.045, 0.655, 0.07), hat(x + 0.045, 0.655, 0.07)])], 0.016, 0.06),
        card('#3a2f3a', people.flatMap(([x, y, her]): Ring[] => [her ? turned(x, y + 0.02, [[0.034, 0], [0.018, 0.075], [0.026, 0.1], [0.024, 0.118], [0.008, 0.13]]) : turned(x, y + 0.02, [[0.02, 0], [0.024, 0.1], [0.026, 0.12], [0.008, 0.134]]), circle(x, y + 0.165, 0.0165, 12), her ? hat(x, y + 0.172, 0.062) : turned(x, y + 0.174, [[0.024, 0], [0.024, 0.005], [0.015, 0.006], [0.015, 0.03]])]), 0.022, 0.05, { part: 'visitors', move: { how: 'drift', far: 0.006, takes: 9 } }),
        card(paint, storeys.flatMap((y) => both([rect(0.3, y - 0.025, HALF, y + 0.022)])), 0.036, 0.05), card(metal, storeys.flatMap((y) => [...rail(y), ...both([rect(0.3, y - 0.012, HALF, y - 0.006)])]), 0.043, 0.04, { thick: 0.004 }),
        card(shift(paint, 0.05), both([0.335, 0.645, 0.915].flatMap((x) => [box(x, 0, 0.034, 0.79), box(x, 0.755, 0.06, 0.03), box(x, 0, 0.05, 0.03)])), 0.03, 0.05), card(metal, both([0.335, 0.645, 0.915].flatMap((x) => [box(x, 0.745, 0.044, 0.012), circle(x, 0.7, 0.012, 10)])), 0.036, 0.04, { thick: 0.004 }),
      ]),
      stand(-0.42, [
        // The stairs that everybody wants to come down.
        card(shift(paint, 0.06), steps.map(({ y, w }) => rect(-w, y, w, y + 0.034)), 0, 0.06), card(shift(paint, -0.12), steps.map(({ y, w }) => rect(-w - 0.008, y + 0.032, w + 0.008, y + 0.042)), 0.006, 0.05), card(carpet, steps.map(({ y, w }) => rect(-w * 0.56, y, w * 0.56, y + 0.041)), 0.012, 0.03), card(shift(carpet, 0.09), steps.map(({ y, w }) => rect(-w * 0.56, y + 0.032, w * 0.56, y + 0.043)), 0.017, 0.03, { thick: 0.004 }),
        card(metal, [-1, 1].flatMap((q) => [ribbon(flow([[q * 0.36, 0.13], [q * 0.32, 0.15], [q * 0.24, 0.4]], 5), 0.017), ...many(8, (n) => { const t = (n + 0.5) / 8; const x = q * (0.325 - 0.082 * t); return box(x, 0.03 + 0.29 * t, 0.007, 0.115); }), turned(q * 0.36, 0, [[0.022, 0], [0.018, 0.02], [0.01, 0.03], [0.012, 0.12], [0.018, 0.13]])]), 0.022, 0.03), ...[-1, 1].map((q, n) => glows('#ffe6b0', [circle(q * 0.36, 0.158, 0.026, 16)], 0.026 + n * 0.002, [q * 0.36, 0.16, 0.5, 0.4])),
        // Crystal under the dome.
        card(metal, [box(0, 0.86, 0.006, 0.2), turned(0, 0.8, [[0.03, 0], [0.012, 0.05], [0.004, 0.07]]), ...[-1, 1].flatMap((q) => [ribbon(flow([[0, 0.82], [q * 0.06, 0.785], [q * 0.12, 0.83]], 5), 0.008), ribbon(flow([[0, 0.82], [q * 0.03, 0.79], [q * 0.065, 0.83]], 5), 0.007)])], 0.03, 0.02, { part: 'crystal' }), glows('#fff0c4', [-0.12, -0.065, 0, 0.065, 0.12].map((x) => turned(x, 0.832, [[0.011, 0], [0.016, 0.014], [0.001, 0.042]], 1, 2)), 0.036, [0, 0.84, 1, 0.5], { always: true, part: 'crystal' }), card('#f4f0e4', [-0.12, -0.06, 0, 0.06, 0.12].flatMap((x) => many(3, (n) => turned(x, (x ? 0.775 : 0.755) - n * 0.02, [[0.001, 0], [0.006, 0.008], [0.001, 0.016]]))), 0.036, 0, { part: 'crystal', thick: 0.004 }),
      ]),
      stand(-0.31, [
        ...counter(-0.62, 0.42, 0), ...counter(0.62, 0.42, 1),
        // In the glass and on it: hats on their stands, gloves, bottles of scent.
        card(carpet, [hat(-0.76, 0.27, 0.13), hat(0.52, 0.27, 0.12)], 0.024, 0, { part: 'hats' }), card('#3f6470', [hat(-0.6, 0.3, 0.12), hat(0.72, 0.29, 0.13)], 0.024, 0, { part: 'hats' }), card('#4a3a34', [[-0.76, 0.27], [-0.6, 0.3], [0.52, 0.27], [0.72, 0.29]].map(([x, y]) => turned(x, 0.204, [[0.024, 0], [0.006, 0.01], [0.006, y - 0.2]])), 0.018, 0, { part: 'hats' }), card('#f7ecd2', [box(-0.76, 0.284, 0.054, 0.009), box(-0.6, 0.313, 0.05, 0.008), box(0.52, 0.283, 0.05, 0.008), box(0.72, 0.304, 0.054, 0.009)], 0.03, 0, { part: 'hats', thick: 0.004 }),
        card('#d99a4a', [-0.49, -0.45, 0.83].flatMap((x) => [turned(x, 0.204, [[0.016, 0], [0.018, 0.02], [0.006, 0.032], [0.006, 0.04], [0.011, 0.043], [0.001, 0.06]])]), 0.02, 0, { part: 'scent' }), card('#7a9ab0', [-0.47, 0.8, 0.86].map((x) => turned(x, 0.204, [[0.011, 0], [0.014, 0.034], [0.005, 0.044], [0.009, 0.05], [0.001, 0.062]])), 0.026, 0, { part: 'scent' }),
        card('#f3e2c4', [-0.78, -0.7, -0.62, -0.54, 0.46, 0.54, 0.62, 0.7, 0.78].map((x, n) => (n % 2 ? soft([[x - 0.014, 0.09], [x - 0.016, 0.13], [x - 0.026, 0.14], [x - 0.012, 0.15], [x - 0.008, 0.17], [x + 0.012, 0.17], [x + 0.014, 0.09]], 3) : box(x, 0.088, 0.05, 0.03))), 0.008, 0.02, { part: 'gloves' }), card(carpet, [-0.78, -0.62, 0.46, 0.62, 0.78].filter((_, n) => n !== 2).map((x) => box(x, 0.098, 0.05, 0.007)), 0.013, 0.02, { part: 'gloves', thick: 0.004 }),
      ]),
      stand(0.43, [
        ...dummy(k, -0.8, 0.32, carpet, 1, 0.004, 0),
        // Boxes with ribbons that somebody has to carry home.
        card('#e8c9a0', [box(0.76, 0, 0.22, 0.085)], 0.006, 0, { part: 'boxes' }), card('#7fa39a', [turned(0.75, 0.085, [[0.075, 0], [0.075, 0.056]])], 0.008, 0, { part: 'boxes' }), card(carpet, [box(0.76, 0, 0.018, 0.085), box(0.76, 0.036, 0.22, 0.012), turned(0.75, 0.141, [[0.082, 0], [0.082, 0.016]])], 0.014, 0, { part: 'boxes' }), card('#f7ecd2', [soft([[0.75, 0.158], [0.715, 0.186], [0.7, 0.174], [0.712, 0.158]], 3), soft([[0.75, 0.158], [0.785, 0.186], [0.8, 0.174], [0.788, 0.158]], 3), circle(0.75, 0.161, 0.008, 8), box(0.75, 0.085, 0.012, 0.056)], 0.02, 0, { part: 'boxes', thick: 0.005 }),
      ]),
    ],
    ground: { ...k.floor('#d9c6a4', 'tiles'), rug: rug(k, carpet, '#e6c57a', { wide: 0.2, deep: 2, at: 0.5 }) },
    rows: { ...k.rows(0.7, 0.6), back: k.row(-0.2, 0.08, 0.25, [[-1, -0.38], [0.38, 1]]), front: k.row(0.26, 0, 0.36, [[-1, -0.6], [0.6, 1]]) },
    fire: k.burning([0, 0.7, 0], 1, '#ffd99a'),
  };
});

export const INSIDE: Record<string, Place> = {
  parlour, library, kitchen, bedroom, classroom, ballroom, 'church inside': church, prison, laboratory, hospital, theatre, inn, office, attic, dungeon, courtroom, 'train carriage': train, 'ship cabin': cabin, tent, 'mansion hall': hall, shop, airport, 'castle hall': castleHall, 'greek house': greekHouse, 'boxing ring': ring, museum, 'art gallery': gallery, 'department store': store,
};
