/**
 * How the books get from the shelves of the house to those of a genre's room. Only sums: give it a moment, and it says where
 * a book is, how it is turned and how far its covers are open.
 *
 * They fly as birds do. A book slides out of its row, opens, and beats its covers; all of them go one way, as a flock:
 * towards you and past you, over your shoulders. The bookcase opens. Then they come from behind you, into the new room, and
 * each goes down to its place, shuts, and slides in. So nothing hangs before the new room while that opens.
 *
 * Everything happens before one pair of eyes, so all places are as those see them: metres to the right, up, and (negative)
 * ahead.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { chance } from '../twin/arrange';
import type { Three } from './pack';
import { clamp, mix, QUARTER, quatOf, smooth, TURN, type Pose } from './turn';

/** One book's way. Knots: 0 in its row, 1 drawn out, 2 in the flock, 3 beside your head, 4 behind you, 5 beside your head again, 6 in the new room, 7 before its place, 8 there. */
export interface Path {
  at: number[];
  p: Three[];
  /** The speeds at the knots. */
  v: Three[];
  /** How it is turned in its row, drawn out, before its place, and there. */
  row: Quaternion;
  drawn: Quaternion;
  before: Quaternion;
  end: Quaternion;
  /** Comes in from the side: it stands in another room of the house. */
  side: boolean;
  land: number;
  heavy: number;
  /** How it beats: times a second, where it begins, how it leans. */
  beat: number;
  phase: number;
  lean: number;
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
  /** Passes closest by. */
  near: boolean;
  /** It ends with its cover to you. */
  fronts?: boolean;
  /** One of the few that end right before you, after all the others and slowly: 0 is the very last. */
  last?: number;
}

// Seconds.
export const SHIVER = 0.12; // the first one stirs
const FIRST = 0.42;
const WAVE = 1.2; // from the first that slides out to the last
const SLIDE = 0.46;
const PAST = 1.0; // from its shelf to beside your head
/** The new room opens then. If it isn't there yet, the flock flies round you until it is. */
export const OPENS = 2.3;
const ENTERS = 0.5; // after that the first come from behind you
const STREAM = 1.45; // and so long after those the last
const IN = 1.5;
const SETTLE = 0.42;
const LAST = 6.05; // the last of all is set down before you
const APART = 0.22;
const GENTLY = 0.6;
const TURNS = 0.6; // before it is at its place it begins to turn to how it will stand
export const LONGEST = 6.8;
/** Whoever has seen it before begins here: they come from behind you. */
export const AGAIN = OPENS + ENTERS - 0.05;

const BEHIND = 1.25; // metres: how far from you they fly round
const DAMP = 5.2; // how soon a book is still that was pushed home
/** How far the swing of that gets: a thick book swings slower. */
const swingOf = (heavy: number) => 1.75 * Math.PI * mix(1.1, 0.9, (heavy - 0.5) / 1.5);

const sub = (a: Three, b: Three, k = 1): Three => [(a[0] - b[0]) * k, (a[1] - b[1]) * k, (a[2] - b[2]) * k];
const plus = (a: Three, b: Three, k = 1): Three => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** `half`: half of the width that is seen at a metre. */
export function pathOf(book: Leaving, half: number): Path {
  const { id, from, to, near, last } = book;
  const c = (salt: string) => chance(`${id}${salt}`);
  const s = (salt: string) => 2 * c(salt) - 1;
  const heavy = clamp(book.thick / 0.03, 0.5, 2);
  // Two wings of one flock: past your left and past your right. Most go one way.
  const way = c('strand') < 0.62 ? -1 : 1;
  // Its own place in the flock, that it keeps.
  const [round, off] = [TURN * c('round'), Math.sqrt(c('off'))];
  const lane: Three = [Math.cos(round) * off, Math.sin(round) * off, s('deep')];

  const leaves = FIRST + WAVE * book.turn + 0.05 * s('when');
  const slide = SLIDE * mix(0.88, 1.16, (heavy - 0.5) / 1.5);
  const past = leaves + slide + PAST * mix(0.94, 1.08, c('way'));
  const land = last === undefined ? OPENS + ENTERS + STREAM * clamp(book.turn * 0.86 + 0.14 * c('in'), 0, 1) + IN : LAST - APART * last;
  const enters = land - (last === undefined ? IN : IN + 0.25);
  const settle = last === undefined ? SETTLE * mix(0.88, 1.15, (heavy - 0.5) / 1.5) : GENTLY;

  // Beside your head, where they go out of sight; and behind you, spread over half a circle in the order they came.
  const wide = Math.max(1, half / 0.29);
  const shoulder = (side: number, close: number): Three => [side * (0.34 + 0.16 * lane[0] * side) * mix(1, wide, 0.6) * close, 0.36 + 0.2 * lane[1], -0.3 + 0.1 * lane[2]];
  const far = (side: number): Three => {
    const angle = side * mix(0.95, -0.95, clamp(book.turn, 0, 1)) + 0.1 * lane[2];
    return [Math.sin(angle) * (BEHIND + 0.16 * lane[0]), 0.22 + 0.2 * lane[1], Math.cos(angle) * (BEHIND + 0.16 * lane[0])];
  };
  const flock: Three = [-way * half * 0.55 + lane[0] * (near ? 0.2 : 0.42) * wide, 0.16 + lane[1] * 0.26, -1.55 + 0.25 * lane[2]];

  const row = new Quaternion();
  const drawn = new Quaternion();
  const p: Three[] = [];
  if (from) {
    quatOf(from.e, row);
    // Its head comes first, as when a finger tips it out.
    drawn.copy(row).multiply(quatOf([0, 0.5 + 0.12 * s('tip'), 0.06 * s('roll')]));
    p.push(from.p, plus(plus(from.p, from.out, 0.19 + 0.05 * c('out')), [0, 0.012, 0]));
  } else {
    // From the other room: past the edge of what you see.
    const z = -1.9 - 0.5 * c('z');
    const at: Three = [-way * (half * -z + 0.35 + 0.2 * c('x')), 0.1 + 0.3 * s('y'), z];
    p.push([at[0] - way * 0.3, at[1] - 0.05, at[2] - 0.1], at);
    quatOf([-QUARTER, 0, 0], row);
    drawn.copy(row);
  }
  const ahead = 0.17 + 0.05 * c('ahead') + (book.fronts ? 0.04 : 0);
  const before = last === undefined ? plus(plus(to.p, to.out, ahead), [0, 0.02 + (book.fronts ? 0.03 : 0), 0]) : plus(plus(to.p, to.out, 0.04), [0, 0.09, 0]);
  // On its way in it stays above what stands in the room, and comes down to its place in an arc.
  // Each at a height of its own, or the flock is a flat band from where you stand.
  const over: Three = [mix(way * half * 0.35, to.p[0], 0.5) + lane[0] * 0.2, mix(0.5, to.p[1], 0.36) + lane[1] * 0.32, mix(-0.35, to.p[2], 0.52) + 0.2 * lane[2]];
  p.push(flock, shoulder(way, 1), far(way), shoulder(-way, 0.92), over, before, to.p);
  const at = [leaves, leaves + slide, mix(leaves + slide, past, 0.56), past, mix(past, enters, 0.5), enters, enters + (land - enters) * 0.52, land, land + settle];

  const v = p.map((_, n): Three => {
    if (n === 0 || n === p.length - 1) return [0, 0, 0];
    // What it does before and after a knot counts by how short that takes: nothing jumps, and it stays near its knots.
    const [a, b] = [at[n] - at[n - 1], at[n + 1] - at[n]];
    const [u, w] = [sub(p[n], p[n - 1], 1 / a), sub(p[n + 1], p[n], 1 / b)];
    return [0, 1, 2].map((i) => (u[i] * b + w[i] * a) / (a + b)) as Three;
  });
  // Drawn out it hangs there for a moment and sinks a little: that is its weight.
  if (from) v[1] = plus(plus([0, 0, 0], v[1], 0.22), [0, -0.22 * heavy, 0]);
  // It comes to its place slowly, and straight.
  v[7] = sub(p[8], p[7], (DAMP - 0.25 * swingOf(heavy)) / settle);

  const end = quatOf(to.e);
  const leansIn = quatOf(book.fronts ? [0.12 * s('e'), 0.08, 0] : [0.16 * s('e'), 0.14, 0.05 * s('f')]);
  return {
    at, p, v, row, drawn, end, before: end.clone().multiply(leansIn), side: !from, land: at[8] - SETTLE * 0.55, heavy,
    beat: mix(3, 1.9, (heavy - 0.5) / 1.5) * mix(0.9, 1.12, c('beat')), phase: TURN * c('phase'), lean: s('lean'),
  };
}

export interface Now {
  p: Three;
  q: Quaternion;
  /** 0 in its row … 1 all of it out of there. */
  out: number;
  /** 0 on its way … 1 in its new place. */
  there: number;
  /** How far each cover is open, in radians, and how much it bends. */
  open: number;
  bend: number;
  /** How much of it is behind you: what goes round while we wait. */
  adrift: number;
}
export const nowhere = (): Now => ({ p: [0, 0, 0], q: new Quaternion(), out: 0, there: 0, open: 0, bend: 0, adrift: 0 });

const [head, belly, wing, speed, pull] = [0, 1, 2, 3, 4].map(() => new Vector3());
const flying = new Quaternion();
const matrix = new Matrix4();

const knot = (at: number[], t: number) => {
  let n = 0;
  while (t > at[n + 1]) n++;
  return n;
};
/** Where it is between two knots. */
function curve({ at, p, v }: Path, n: number, s: number, o: Three) {
  const long = at[n + 1] - at[n];
  const [s2, s3] = [s * s, s * s * s];
  const [a, b, c, d] = [2 * s3 - 3 * s2 + 1, s3 - 2 * s2 + s, 3 * s2 - 2 * s3, s3 - s2];
  for (let i = 0; i < 3; i++) o[i] = a * p[n][i] + b * long * v[n][i] + c * p[n + 1][i] + d * long * v[n + 1][i];
}

/** How it is turned in the air: its head goes first, its covers are below, and it leans into a bend as a bird does. */
function heads(path: Path, t: number, o: Three, out: Quaternion) {
  const { at, p, v } = path;
  const n = knot(at, t);
  const long = at[n + 1] - at[n];
  const s = (t - at[n]) / long;
  curve(path, n, s, o);
  const s2 = s * s;
  const [a, b, c, d] = [6 * s2 - 6 * s, 3 * s2 - 4 * s + 1, 6 * s - 6 * s2, 3 * s2 - 2 * s];
  const along = (i: number) => (a * p[n][i] + c * p[n + 1][i]) / long + b * v[n][i] + d * v[n + 1][i];
  speed.set(along(0), along(1), along(2));
  // How the way bends: from a little before to a little after, or it would lean over with a jerk at every knot.
  const bends = (i: number) => {
    const at_ = (u: number) => {
      const m = knot(at, u);
      const w = at[m + 1] - at[m];
      const r = (u - at[m]) / w;
      return ((6 * r * r - 6 * r) * p[m][i] + (6 * r - 6 * r * r) * p[m + 1][i]) / w + (3 * r * r - 4 * r + 1) * v[m][i] + (3 * r * r - 2 * r) * v[m + 1][i];
    };
    const [from, to] = [Math.max(at[1] + 1e-4, t - 0.12), Math.min(at[7], t + 0.12)];
    return (at_(to) - at_(from)) / (to - from);
  };
  pull.set(bends(0), bends(1) * 0.3, bends(2)).clampLength(0, 14).multiplyScalar(0.08);
  const fast = speed.length();
  head.copy(speed).setY(speed.y * 0.75 + 0.12 * fast + 0.05).normalize();
  // Up for a bird; the covers turn to you a little, so that you see which book it is.
  belly.set(o[0], o[1] * 0.4, o[2]).normalize().multiplyScalar(mix(0.42, 1.15, smooth(at[4], at[6], t))).add(pull);
  belly.y += 1;
  belly.x += 0.22 * path.lean;
  belly.addScaledVector(head, -belly.dot(head)).normalize().negate();
  wing.crossVectors(head, belly);
  out.setFromRotationMatrix(matrix.makeBasis(wing, head, belly));
}

/** Where a book is at this moment. */
export function sample(path: Path, t: number, into: Now = nowhere()): Now {
  const { at, p, heavy } = path;
  const { p: o, q } = into;
  into.out = clamp((t - at[0]) / (at[1] - at[0]), 0, 1);
  into.there = smooth(at[5] + 0.1, at[7], t);
  into.adrift = smooth(at[2], at[4], t) * (1 - smooth(at[4], at[5], t));
  into.open = into.bend = 0;
  if (t >= at[8]) {
    for (let i = 0; i < 3; i++) o[i] = p[8][i];
    q.copy(path.end);
    return into;
  }
  if (t <= at[0]) {
    for (let i = 0; i < 3; i++) o[i] = p[0][i];
    q.copy(path.row);
    if (path.side) return into;
    // Before it goes it is pressed in a little, as whoever jumps bends their knees first.
    const before = at[0] - t;
    const stir = smooth(0.26, 0.05, before) * smooth(0, 0.05, before) * smooth(0, SHIVER, t);
    for (let i = 0; i < 3; i++) o[i] -= (p[1][i] - p[0][i]) * 0.04 * stir;
    return into;
  }
  if (t > at[7]) return arrive(path, (t - at[7]) / (at[8] - at[7]), into);
  if (t < at[1]) {
    let s = (t - at[0]) / (at[1] - at[0]);
    q.copy(path.row).slerp(path.drawn, s * s);
    s = s * s * (2.3 - 1.3 * s); // from standstill
    curve(path, 0, s, o);
    return into;
  }
  // While it slows down, which way it goes says nothing any more: it turns from how it flew to how it will stand.
  const lands = at[7] - TURNS;
  if (t > lands) {
    heads(path, lands, o, flying);
    q.copy(flying).slerp(path.before, smooth(lands, at[7], t));
  } else {
    heads(path, t, o, flying);
    q.copy(path.drawn).slerp(flying, smooth(at[1], at[1] + 0.4, t));
  }
  const n = knot(at, t);
  curve(path, n, (t - at[n]) / (at[n + 1] - at[n]), o);

  // It beats hard when it goes up, glides on the way in, and spreads its covers to slow down before it shuts them.
  const beats = path.beat * (t - at[1]) * TURN + (path.phase - TURN / 2) * smooth(at[1], at[3], t);
  const hard = mix(1, 0.4, smooth(at[5], at[6], t)) * mix(1.15, 1, smooth(at[1], at[2], t));
  const opens = smooth(at[1] - 0.02, at[1] + 0.26, t) * (1 - smooth(at[7] - 0.44, at[7] - 0.02, t));
  const beat = Math.sin(beats - 0.45 * Math.sin(beats)); // down faster than up
  into.open = opens * (1.16 + 0.44 * hard * beat);
  into.bend = opens * -0.75 * hard * Math.cos(beats);
  o[1] -= opens * hard * beat * 0.014 * mix(1.2, 0.8, (heavy - 0.5) / 1.5);
  return into;
}

/** The last bit: in with a small overshoot, like something that is pushed home. */
function arrive({ p, before, end, heavy }: Path, s: number, into: Now): Now {
  // A spring that ends exactly: it goes past its place by a few percent of the way, and comes back.
  const swing = swingOf(heavy);
  const left = Math.exp(-DAMP * s) * (Math.cos(swing * s) + 0.25 * Math.sin(swing * s)) * (1 - s * s * s);
  for (let i = 0; i < 3; i++) into.p[i] = p[8][i] + (p[7][i] - p[8][i]) * left;
  into.q.copy(end).slerp(before, clamp(left, 0, 1));
  return into;
}

const upright = new Vector3(0, 1, 0);
/** Turned round you, for what flies round while the room isn't there yet. */
export function carried(now: Now, round: number): void {
  const w = round * now.adrift;
  if (!w) return;
  const [c, s] = [Math.cos(w), Math.sin(w)];
  const [x, , z] = now.p;
  now.p[0] = c * x + s * z;
  now.p[2] = -s * x + c * z;
  now.p[1] += Math.sin(w * 2) * 0.05 * now.adrift;
  now.q.premultiply(flying.setFromAxisAngle(upright, w));
}

const SOFT = 0.05;
const soft = (x: number) => (x / SOFT > 30 ? x : SOFT * Math.log(1 + Math.exp(x / SOFT)));
/**
 * While the new room isn't there the doors stay shut, but the books go on: into the flock, which flies round you. `waited`:
 * for how long. Later the others catch up with those that are far already. Gives what time it is for this one.
 */
export function timeFor(path: Path, t: number, waited: number, waits: boolean): number {
  if (!waited) return t;
  const most = path.at[4];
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
  // The first few alone, then more and more: a flock begins with a few.
  return new Map(keyed.map(({ id }, n) => [id, Math.sqrt((n + 0.5) / keyed.length) * mix(0.82, 1, (n + 0.5) / keyed.length)]));
}
