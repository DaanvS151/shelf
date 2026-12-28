/**
 * How the books get from the shelves of the house to those of a genre's room. Only sums: give it a moment, and it says where
 * a book is.
 *
 * Everything happens before one pair of eyes, so all places are as those see them: metres to the right, up, and (negative)
 * ahead. A book waits its turn, shivers, slides out of its row, is taken along by the stream, passes close by, turns, and
 * goes to its place.
 */
import { chance } from '../twin/arrange';
import type { Three } from './pack';
import { clamp, mix, nearest, QUARTER, smooth, TURN, type Pose } from './turn';

/** One book's way. Knots: 0 in its row, 1 drawn out, 2 to 4 in the stream, 5 before its new place, 6 there. */
export interface Path {
  at: number[];
  p: Three[];
  e: Three[];
  /** The speeds at the knots. */
  vp: Three[];
  ve: Three[];
  /** Shows its cover close by. */
  near: boolean;
  /** Comes in from the side: it stands in another room of the house. */
  side: boolean;
  land: number;
  heavy: number;
}

export interface Leaving {
  id: string;
  /** Where it is, and which way is out of its row. Without: it comes from the side. */
  from?: Pose & { out: Three };
  to: Pose & { out: Three };
  /** Metres. */
  thick: number;
  /** 0 the first to go … 1 the last. */
  turn: number;
  near: boolean;
  /** It ends with its cover to you. */
  fronts?: boolean;
  /** One of the few that end right before you, after all the others and slowly: 0 is the very last. */
  last?: number;
}

// Seconds. All of it together is what the eye can follow, and no longer.
export const SHIVER = 0.12; // the first one stirs
const WAVE = 0.86; // from the first that slides out to the last
const FIRST = 0.36;
const SLIDE = 0.42;
const WAY = 1.52;
const SETTLE = 0.42;
const LAST = 3.78; // the last of all is set down before you
const APART = 0.19;
const GENTLY = 0.62;
/** The new room opens then. If it isn't there yet, the stream goes round until it is. */
export const OPENS = 1.42;
export const LONGEST = 4.6;
/** Whoever has seen it before begins here. */
export const AGAIN = 2.02;

/** The middle of the stream, for a screen as wide as 1 at a distance of 1 (`half`: half of that). Two strands: most come down past you, some go round behind them. */
const STRANDS: { p: Three[]; round: number }[] = [
  { p: [[-0.62, 0.6, -2.0], [0.02, 0.02, -0.86], [0.7, -0.62, -1.62]], round: 1 },
  { p: [[0.8, 0.42, -2.3], [0.28, 0.5, -1.55], [-0.72, 0.1, -1.9]], round: -1 },
];

const DAMP = 5.2; // how soon a book is still that was pushed home
const LAG = 0.2;
/** How far the swing of that gets: a thick book swings slower. */
const swingOf = (heavy: number) => 1.75 * Math.PI * mix(1.1, 0.9, (heavy - 0.5) / 1.5);

const sub = (a: Three, b: Three, k = 1): Three => [(a[0] - b[0]) * k, (a[1] - b[1]) * k, (a[2] - b[2]) * k];
const plus = (a: Three, b: Three, k = 1): Three => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** `half`: half of the width that is seen at a metre. */
export function pathOf(book: Leaving, half: number): Path {
  const { id, from, to, near, last } = book;
  const c = (salt: string) => chance(`${id}${salt}`);
  const heavy = clamp(book.thick / 0.03, 0.5, 2);
  const late = last === undefined && c('late') > 0.93 ? 0.28 + 0.3 * c('much') : 0; // a few can't let go
  const strand = STRANDS[near || c('strand') < 0.62 ? 0 : 1];
  const leaves = FIRST + WAVE * book.turn + 0.07 * (c('when') - 0.5) + late;
  const slide = SLIDE * mix(0.85, 1.2, (heavy - 0.5) / 1.5);
  const way = WAY * mix(0.92, 1.14, c('way')) - late * 0.55;
  const wide = half / 0.29; // a phone held upright is what the strands were drawn for; a wide screen has more room
  const spread = mix(1, wide, 0.7);
  // Its own lane in the stream, that winds round the middle of it.
  const [round, off] = [TURN * c('round'), near ? 0.05 + 0.09 * c('off') : 0.13 + 0.3 * Math.sqrt(c('off'))];
  const back = near ? -0.14 * c('back') : -0.35 - 0.8 * c('back');
  const lane = (n: number): Three => {
    const [x, y, z] = strand.p[n];
    const w = round + n * 1.15 * strand.round;
    const deep = z + back * (n === 1 ? 1 : 0.5);
    // Drawn for a width: the further away, the wider.
    return [x * half * -deep * spread * 0.92 + Math.cos(w) * off * (n === 1 && near ? 1.15 : 1), y * -deep * 0.5 + Math.sin(w) * off * 0.9, deep + Math.sin(w + 1) * off * 0.5];
  };
  const [s0, s1, s2] = [lane(0), lane(1), lane(2)];

  const show = -QUARTER; // turned like this its cover is before you
  const spin = !book.fronts && c('spin') < 0.24; // some go on round and show their back as well
  const sway = (n: number, much: number) => (c(`e${n}`) - 0.5) * 2 * much;
  const calm = near ? 0.55 : 1;
  const e1: Three = [show + sway(1, 0.55), sway(2, 0.3), 0.32 * strand.round + sway(3, 0.3)];
  const e2: Three = [show + sway(4, 0.38) * calm, -0.06 + sway(5, 0.3) * calm, -0.16 * strand.round + sway(6, 0.42) * calm];
  const e3: Three = [show + (spin ? -1.7 : book.fronts ? 0.2 : 0.5) + sway(7, 0.35), sway(8, 0.25), -0.3 * strand.round + sway(9, 0.3)];

  // One that is put down before you hangs over its place for a moment, its cover to you, and sinks.
  if (last !== undefined) {
    s2.splice(0, 3, to.p[0] * 0.62 + sway(15, 0.03), to.p[1] * 0.45 + 0.02, to.p[2] * 0.6);
    e3.splice(0, 3, show + sway(7, 0.12), to.e[1] * 0.4 - 0.04, sway(9, 0.09));
  }
  const ahead = 0.16 + 0.05 * c('ahead') + (book.fronts ? 0.05 : 0);
  const before = last === undefined ? plus(plus(to.p, to.out, ahead), [0, 0.012 + (book.fronts ? 0.03 : 0), 0]) : plus(plus(to.p, to.out, 0.035), [0, 0.06, 0]);
  const e6: Three = [...to.e];
  const goal = book.fronts ? show : spin ? -TURN : 0;
  e6[0] = nearest(e6[0], goal);
  e6[2] = nearest(e6[2], 0);
  const e5: Three = [e6[0] + (book.fronts ? sway(10, last === undefined ? 0.2 : 0.06) : (spin ? 0.34 : -0.34) * (0.5 + c('e11'))), e6[1] + sway(12, 0.05), e6[2] + sway(13, 0.09)];

  const p: Three[] = [];
  const e: Three[] = [];
  if (from) {
    const drawn = plus(from.p, from.out, 0.17 + 0.07 * c('out'));
    const e0: Three = [nearest(from.e[0], show / 2), from.e[1], from.e[2]];
    p.push(from.p, drawn);
    e.push(e0, [e0[0] - 0.05, e0[1], e0[2] + sway(14, 0.04)]);
  } else {
    // From the other room: past the edge of what you see, on the side where its strand begins.
    const side = strand.round < 0 ? 1 : -1;
    const z = -1.5 - 1.1 * c('z');
    const x = side * (half * -z + 0.35 + 0.3 * c('x'));
    const y = (c('y') - 0.35) * 0.7;
    p.push([x + side * 0.5, y + 0.1, z - 0.2], [x, y, z]);
    e.push([show + side * 0.9, 0, sway(14, 0.5)], [show + side * 0.7, 0, sway(14, 0.5)]);
  }
  p.push(s0, s1, s2, before, to.p);
  e.push(e1, e2, e3, e5, e6);
  const settle = last === undefined ? SETTLE * mix(0.85, 1.2, (heavy - 0.5) / 1.5) : GENTLY;
  const land = last === undefined ? leaves + slide + way : LAST - APART * last;
  const flies = land - leaves - slide;
  const at = [leaves, leaves + slide, leaves + slide + flies * (last === undefined ? 0.31 : 0.26), leaves + slide + flies * (last === undefined ? 0.56 : 0.5), leaves + slide + flies * (last === undefined ? 0.79 : 0.68), land, land + settle];
  const slope = (k: Three[], n: number): Three => {
    if (n === 0 || n === k.length - 1) return [0, 0, 0];
    // What it does before and after a knot counts by how short that takes: nothing jumps, and it stays near its knots.
    const [a, b] = [at[n] - at[n - 1], at[n + 1] - at[n]];
    const [u, v] = [sub(k[n], k[n - 1], 1 / a), sub(k[n + 1], k[n], 1 / b)];
    return [0, 1, 2].map((i) => (u[i] * b + v[i] * a) / (a + b)) as Three;
  };
  const vp = p.map((_, n) => slope(p, n));
  const ve = e.map((_, n) => slope(e, n));
  if (from) {
    // Drawn out it hangs there for a moment: that is its weight.
    vp[1] = plus([0, 0, 0], vp[1], 0.32);
    ve[1] = plus([0, 0, 0], ve[1], 0.2);
  }
  // It comes to its place slowly, and straight.
  const [swing, long] = [swingOf(heavy), at[6] - at[5]];
  const [in_, turns] = [(DAMP - 0.25 * swing) / long, (5 + 1.25 * swing * Math.tan(LAG)) / long];
  vp[5] = sub(p[6], p[5], in_);
  ve[5] = [(e[6][0] - e[5][0]) * in_, (e[6][1] - e[5][1]) * turns, (e[6][2] - e[5][2]) * turns];
  return { at, p, e, vp, ve, near, side: !from, land: at[6] - SETTLE * 0.55, heavy };
}

export interface Now {
  p: Three;
  e: Three;
  /** 0 in its row … 1 all of it out of there. */
  out: number;
  /** 0 on its way … 1 in its new place. */
  there: number;
  /** How much of it is in the stream: what goes round while we wait. */
  adrift: number;
}

/** Where a book is at this moment. */
export function sample(path: Path, t: number, into: Now = { p: [0, 0, 0], e: [0, 0, 0], out: 0, there: 0, adrift: 0 }): Now {
  const { at, p, e, vp, ve } = path;
  const { p: q, e: r } = into;
  const end = at.length - 1;
  into.out = clamp((t - at[0]) / (at[1] - at[0]), 0, 1);
  into.there = smooth(at[4], at[6] - 0.08, t);
  into.adrift = smooth(at[1], at[2], t) * (1 - smooth(at[4], at[5], t));
  if (t >= at[end]) {
    for (let i = 0; i < 3; i++) [q[i], r[i]] = [p[end][i], e[end][i]];
    return into;
  }
  if (t <= at[0]) {
    for (let i = 0; i < 3; i++) [q[i], r[i]] = [p[0][i], e[0][i]];
    if (path.side) return into;
    // Before it goes it shivers in its row: a little out, and from side to side, faster and faster.
    const before = at[0] - t;
    const stir = smooth(0.3, 0.02, before) * smooth(0, SHIVER, t);
    r[2] += Math.sin(t * 62 + path.heavy * 9) * 0.013 * stir;
    for (let i = 0; i < 3; i++) q[i] += (p[1][i] - p[0][i]) * 0.05 * stir;
    return into;
  }
  let n = 0;
  while (t > at[n + 1]) n++;
  const long = at[n + 1] - at[n];
  let s = (t - at[n]) / long;
  if (n === 5) return arrive(path, s, into);
  // The first stretch begins from standstill, with the start that the shiver gave it.
  const start = n === 0 && !path.side ? 0.05 : 0;
  if (n === 0) s = s * s * (2.2 - 1.2 * s);
  const [s2, s3] = [s * s, s * s * s];
  const [a, b, c, d] = [2 * s3 - 3 * s2 + 1, s3 - 2 * s2 + s, 3 * s2 - 2 * s3, s3 - s2];
  for (let i = 0; i < 3; i++) {
    q[i] = a * p[n][i] + b * long * vp[n][i] + c * p[n + 1][i] + d * long * vp[n + 1][i] + start * (1 - s) * (p[1][i] - p[0][i]);
    r[i] = a * e[n][i] + b * long * ve[n][i] + c * e[n + 1][i] + d * long * ve[n + 1][i];
  }
  return into;
}

/** The last bit: in with a small overshoot, like something that is pushed home. */
function arrive({ p, e, heavy }: Path, s: number, into: Now): Now {
  // A spring that ends exactly: it goes past its place by a few percent of the way, and comes back.
  const swing = swingOf(heavy);
  const left = Math.exp(-DAMP * s) * (Math.cos(swing * s) + 0.25 * Math.sin(swing * s)) * (1 - s * s * s);
  const wobble = Math.exp(-4 * s) * (1 - s) * Math.cos(swing * 1.25 * s + LAG);
  for (let i = 0; i < 3; i++) {
    into.p[i] = p[6][i] + (p[5][i] - p[6][i]) * left;
    into.e[i] = e[6][i] + (e[5][i] - e[6][i]) * (i === 0 ? left : wobble / Math.cos(LAG));
  }
  return into;
}

/** Turned round an axis that stands before you, for what goes round while the room isn't there yet. */
export function carried(now: Now, round: number, ahead = -1.9): void {
  const w = round * now.adrift;
  if (!w) return;
  const [c, s] = [Math.cos(w), Math.sin(w)];
  const [x, z] = [now.p[0], now.p[2] - ahead];
  now.p[0] = c * x + s * z;
  now.p[2] = -s * x + c * z + ahead;
  now.p[1] += Math.sin(w * 2) * 0.05 * now.adrift;
}

const SOFT = 0.05;
const soft = (x: number) => (x / SOFT > 30 ? x : SOFT * Math.log(1 + Math.exp(x / SOFT)));
/**
 * While the new room isn't there the doors stay shut, but the books go on: up into the stream, where they go round. `waited`:
 * for how long. Later the others catch up with those that are far already. Gives what time it is for this one.
 */
export function timeFor(path: Path, t: number, waited: number, waits: boolean): number {
  if (!waited) return t;
  const most = mix(path.at[2], path.at[3], 0.35);
  const now = (waits ? t : OPENS) + waited;
  const there = now - soft(now - most);
  return waits ? Math.max(t, there) : there + soft(t - there);
}

/** The moment everything is in its place. */
export const over = (paths: Path[]) => Math.max(0, ...paths.map((p) => p.at.at(-1)!));

/** In what order they go: a wave that begins low on one side and runs over the bookcase, with some that are early. */
export function waves(places: { id: string; x: number; y: number }[]): Map<string, number> {
  const [xs, ys] = [places.map((p) => p.x), places.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const keyed = places.map((p) => ({ id: p.id, key: ((p.x - x0) / (x1 - x0 || 1)) * 0.6 + ((p.y - y0) / (y1 - y0 || 1)) * 0.55 + 0.32 * chance(`${p.id}w`) }));
  keyed.sort((a, b) => a.key - b.key);
  // The first few alone, then more and more: a stream begins with drops.
  return new Map(keyed.map(({ id }, n) => [id, Math.sqrt((n + 0.5) / keyed.length) * mix(0.82, 1, (n + 0.5) / keyed.length)]));
}
