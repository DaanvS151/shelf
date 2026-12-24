/**
 * Somebody in the room: how they turn their head, walk, bend and come to rest.
 *
 * A finger holds the point it touched. Everything else is a walk: it begins softly, ends softly and
 * can be taken over on the way. Nothing here draws; the stage asks where the eye is.
 */
import type { Angle } from './decor/kit';
import {
  aimed, along, approach, aside, atShelf, backOff, besideWalls, between, bow, clamp, cornerView, decent, EYE, eyeAt, facing, firstView, GLANCE, heightOf, KEYS, level, lookFrom, middle, mix, NEAR, onCase, pitchLimits, project, rayAt, reach, roofAt, SHELVES, SPINES, shelfLimits,
  shelfPose, sightAt, smooth, squareOn, standBefore, turnLimits, walkTo, walled, wayRound, type Corner, type Lens, type Place, type Pose, type Sight, type Three,
} from './place';

const DEGREE = Math.PI / 180;
/** How soon things happen, per second. */
export const PACE = { finger: 40, near: 9.5, home: 8.5, room: 6.5, wheel: 14, glide: 4.2, back: 12 };
const FASTEST = 150 * DEGREE; // that a flick turns you, per second
const HEAD = 160 * DEGREE; // and that you turn by yourself
const NECK = 0.1; // your eyes are this far before what your head turns on
const GIVES = { turn: 8 * DEGREE, step: 0.06, back: 0.12 }; // how far it gives past a limit
const ASIDE = 5 * DEGREE; // turned by more than this you look elsewhere
const PAUSE = 0.22; // seconds without a turn of the wheel, and it has stopped
const MARGIN = 6; // pixels between a panel and what has to be seen
const NODS = { far: 9 * DEGREE, long: 2.4 };

export type Whole = 'first' | 'square';

/** Past a limit it follows less and less. */
export const soft = (v: number, low: number, high: number, gives: number) => {
  const over = v < low ? low - v : v > high ? v - high : 0;
  return clamp(v, low, high) + (Math.sign(v - low) * (gives * over)) / (over + gives);
};

/** The share of a walk that is done after so long: it begins and ends without a jerk. */
export const walked = (rate: number, t: number) => 1 - (1 + rate * t) * Math.exp(-rate * t);
const SLOWEST = 0.008; // metres or radians per second
const LONG = 9.5; // times 1 / rate, and you are there

const straight = (a: Pose, b: Pose, s: number) => Object.fromEntries(KEYS.map((k) => [k, mix(a[k], b[k], s)])) as unknown as Pose;

/**
 * From one pose to another, by the share that is done. Your eyes go from what you looked at to what
 * you will look at; you bend when you are nearly there, and stand up before you leave. `via`: round a corner.
 */
export function path(a: Pose, b: Pose, bends = 0.75, via?: [x: number, z: number]): (s: number) => Pose {
  const [down, up] = [a.y > b.y + 0.05 && a.z > b.z + 0.5, b.y > a.y + 0.05 && b.z > a.z + 0.5];
  const at = (p: Pose) => [p.x + Math.sin(p.yaw) * p.far, p.z - Math.cos(p.yaw) * p.far, p.y + p.rise * p.far] as const;
  const [from, to] = [at(a), at(b)];
  const turns = smooth(50 * DEGREE, 80 * DEGREE, Math.abs(b.yaw - a.yaw));
  return (s) => {
    const p = straight(a, b, s);
    if (via) [p.x, p.z] = [p.x + bow(s) * (via[0] - (a.x + b.x) / 2), p.z + bow(s) * (via[1] - (a.z + b.z) / 2)];
    p.y = mix(a.y, b.y, down ? smooth(bends, 1, s) : up ? smooth(0, 1 - bends * 0.8, s) : s);
    const [x, z, h] = [0, 1, 2].map((n) => mix(from[n], to[n], s));
    if (turns < 1) p.yaw = mix(Math.atan2(x - p.x, p.z - z), p.yaw, turns);
    // While your eyes are higher or lower than they will be, you tilt your head to keep looking at it.
    p.pitch += Math.atan((h - p.y) / p.far) - Math.atan(p.rise);
    return p;
  };
}

/** The turn of the head that brings a point under a pixel. */
export function turnTo(pose: Pose, lens: Lens, at: Three, px: number, py: number): Pose {
  const [cx, cy] = middle(lens);
  const [u, v] = [(px - cx) / pose.f, (cy - py) / pose.f + pose.rise];
  const long = Math.hypot(u, v, 1);
  const neck = [pose.x - NECK * Math.sin(pose.yaw), pose.z + NECK * Math.cos(pose.yaw)];
  let next = pose;
  for (let n = 0; n < 4; n++) {
    const d = [at[0] - next.x, at[1] - next.y, at[2] - next.z];
    const pitch = Math.asin(clamp(((d[1] / Math.hypot(...d)) * long) / Math.hypot(1, v), -1, 1)) - Math.atan(v);
    const yaw = Math.atan2(d[0], -d[2]) - Math.atan2(u, Math.cos(pitch) - v * Math.sin(pitch));
    next = headed(neck, { ...pose, pitch, yaw: pose.yaw + Math.atan2(Math.sin(yaw - pose.yaw), Math.cos(yaw - pose.yaw)) });
  }
  return next;
}
/** The same neck, with the head turned as the pose says. */
const headed = ([x, z]: number[], pose: Pose): Pose => ({ ...pose, x: x + NECK * Math.sin(pose.yaw), z: z - NECK * Math.cos(pose.yaw) });
const neckOf = (p: Pose) => [p.x - NECK * Math.sin(p.yaw), p.z + NECK * Math.cos(p.yaw)];

/** Two fingers on the shelves, `factor` times as far apart as when they began on the point `at`: you come that much nearer, and arrive straight before them. */
export function pinched(place: Place, lens: Lens, a: Pose, at: Three, px: number, py: number, factor: number, back: Pose): Pose {
  const [cx, cy] = middle(lens);
  const u = (px - cx) / a.f;
  const straightOn = backOff(place, clamp(at[0], 0.1, place.width - 0.1)); // further back you still stand aside, clear of a wall
  const z = Math.max(NEAR, Math.min(a.z / factor, back.z * (1 + GIVES.back), back.yaw ? place.back - 0.12 : straightOn + 0.1));
  const was = Number(atShelf(place, lens, a));
  const near = z < a.z ? smooth(Math.min(a.z, straightOn), Math.min(SHELVES * squareOn(place, lens).z, a.z * 0.62), z) : was; // how much you are at the shelves
  const away = z > a.z ? smooth(a.z, Math.max(a.z + 0.01, back.z), z) : 0; // and how much back where you see all of it
  const p = { ...a, z, yaw: a.yaw * (1 - near), pitch: a.pitch * (1 - near), f: mix(a.f, lens.aim, near) };
  p.x = at[0] - z * Math.tan(p.yaw + Math.atan((u * a.f) / p.f));
  const slope = () => {
    const q = project({ ...p, rise: 0 }, lens, at);
    return (cy - q[1]) / p.f - (cy - py) / p.f;
  };
  p.x = clamp(p.x, place.left + 0.3, place.right - 0.3);
  for (let n = 0; n < 2; n++) {
    p.rise = slope();
    p.y = mix(a.y, eyeAt(place, p.x, heightOf(p), z), near);
  }
  p.rise = slope();
  p.far = z / Math.cos(p.yaw);
  return away ? { ...straight(p, back, away), z } : p;
}

/** Where you are when you look at a thing from one of its sides. */
export function round(place: Place, lens: Lens, { x, y, z, d, yaw, pitch }: Angle): Pose {
  const ex = clamp(x + d * Math.sin(yaw) * Math.cos(pitch), place.left + 0.16, place.right - 0.16);
  const ez = Math.min(z + d * Math.cos(yaw) * Math.cos(pitch), place.back - 0.1);
  const ey = clamp(y + d * Math.sin(pitch), 0.18, roofAt(place, ex) - 0.16);
  const far = Math.max(0.05, Math.hypot(x - ex, z - ez));
  return { x: ex, y: ey, z: ez, yaw: Math.atan2(x - ex, ez - z), pitch: Math.atan2(y - ey, far), rise: 0, f: lens.aim, far };
}

/** As near as somebody asks, or as much further off as it takes for all it shows to lie clear of the panels. */
export function clearOf(place: Place, lens: Lens, best: Angle): Angle {
  const { shows, d } = best;
  if (!shows) return best;
  const { width, height, top, bottom, right } = lens;
  const seen = (d: number) => {
    const pose = round(place, lens, { ...best, d });
    return shows.every((p) => {
      const [x, y] = project(pose, lens, p);
      return x > MARGIN && x < width - right - MARGIN && y > top + MARGIN && y < height - bottom - MARGIN;
    });
  };
  const steps = Array.from({ length: 21 }, (_, n) => d * (1 + 0.04 * n));
  return { ...best, d: steps.find(seen) ?? steps.at(-1)! };
}

interface Hold {
  kind: 'turn' | 'step' | 'round';
  /** The point under the finger. */
  at: Three;
  from: Pose;
  x: number;
  y: number;
  /** Where it came down, and how far you can turn there. */
  x0: number;
  y0: number;
  sides: [number, number];
  /** Which whole view it was. */
  stands?: Whole;
  /** When it moved last, and how fast it takes you along: sideways and up. */
  t: number;
  speed: [number, number];
}

/** Two fingers, or a wheel. */
interface Pinch {
  a: Pose;
  stands?: Whole;
  /** What is between them, and where you go when they open: `true` is nearer to the shelves. */
  at: Three;
  to?: Pose | true;
  back: Pose;
  spread: number;
  factor: number;
  x: number;
  y: number;
  /** A wheel doesn't say when it stops: seconds until we take it that it has. */
  waits?: number;
}

const START: Pose = { x: 1, y: EYE, z: 4, yaw: 0, pitch: 0, rise: 0, f: 611, far: 4 };

export class Body {
  place?: Place;
  /** The picture as it is on the screen now, and as it will be when the panels have come to rest. */
  now: Lens = { width: 1, height: 1, top: 0, bottom: 0, right: 0, aim: 611 };
  then: Lens = this.now;
  view: Pose = { ...START };
  private to: Pose = { ...START };
  /** Where you are going, or stand. What isn't for show doesn't come into the picture from there. */
  get goal(): Pose {
    return this.to;
  }
  set goal(to: Pose) {
    this.to = this.place && !this.around ? decent(this.place, this.then, to) : to; // a thing close by is looked at from wherever it is best seen
  }
  /** The whole view you stand in, if you haven't walked away from it, and the one you had last. */
  stands?: Whole = 'first';
  last: Whole = 'first';
  /** Without movement: every change is there at once. `cut` is told just before. */
  calm = false;
  cut = () => {};
  /** What has stepped aside: what stands in the way where you go, and what your head is still in. */
  away = new Set<string>();
  private walk?: { at: (s: number) => Pose; rate: number; t: number; speed: Pose; /** Back from a thing. */ freely?: boolean };
  /** What your head would go through on this walk. */
  private passes: string[] = [];
  private rates: Partial<Record<keyof Pose, number>> = {};
  private speed: Pose = { ...START };
  /** How far the view was from where a finger took it over: that wears off. */
  private carry?: Pose;
  private hold?: Hold;
  private pinch?: Pinch;
  private around?: { asked: Angle; best: Angle; now: Angle; back: { goal: Pose; stands?: Whole } };
  /** The window, doorway or picture that you stand before. */
  private before?: string;
  private nods?: { t: number; far: number };

  // --------------------------------------------------------------------------------- where

  /** What a drag does here. */
  get state(): 'room' | 'shelf' | 'thing' {
    if (this.around) return 'thing';
    return this.place && atShelf(this.place, this.then, this.goal) ? 'shelf' : 'room';
  }

  /** Which whole view this is; or away from it, or turned aside: then there is a way back to it. */
  get at(): Whole | 'away' {
    return this.stands && !this.around && this.place && !this.turned ? this.stands : 'away';
  }

  get moves() {
    return Boolean(this.walk || this.nods || this.pinch?.waits);
  }

  private whole = (which: Whole) => (which === 'first' ? firstView : squareOn)(this.place!, this.then);

  // --------------------------------------------------------------------------------- going

  private go(to: Pose, rate: number, stands?: Whole) {
    this.around = this.before = undefined;
    this.stands = stands;
    if (stands) this.last = stands;
    this.set(to, rate);
  }

  private set(to: Pose, rate: number) {
    const { view, place } = this;
    this.hold = this.pinch = this.nods = this.carry = undefined;
    this.goal = to;
    if (!place || KEYS.every((k) => Math.abs(to[k] - view[k]) < 0.0006)) return;
    if (this.calm) return this.jump();
    // Round a corner if a wall is in the way. Where there is no way you are simply there.
    const via = wayRound(place, view, to);
    if (!via) return this.jump();
    const round = via === true ? undefined : via;
    // You bend as early as nothing is in the way of your head.
    const away = aside(place, this.then, to);
    const through = (share?: number) => {
      const way = path(view, to, share, round);
      const eyes = Array.from({ length: 21 }, (_, n) => way(n / 20)).map((p): Three => [p.x, p.y, p.z]);
      return eyes.flatMap((eye) => [...between(place, eye, eye, 0.1)].filter((id) => !away.has(id)));
    };
    const bends = [0.45, 0.6, 0.75].find((share) => !through(share).length);
    this.passes = bends ? [] : through(); // it steps aside until you are past it
    const pace = Math.min(rate, (HEAD * Math.E) / Math.max(0.01, Math.abs(to.yaw - view.yaw)));
    // You keep going the way you went, but no further past where you go than a hand's breadth.
    const keeps = Math.min(1, (0.1 * Math.E * pace) / Math.max(0.001, Math.hypot(this.speed.x, this.speed.z)));
    this.walk = { at: path(view, to, bends, round), rate: pace, t: 0, speed: Object.fromEntries(KEYS.map((k) => [k, this.speed[k] * keeps])) as unknown as Pose };
  }

  private jump() {
    this.cut();
    this.stand(this.goal);
  }
  private stand(at: Pose) {
    this.view = { ...at };
    this.speed = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as Pose;
    this.walk = undefined;
    this.clear();
  }

  /** To one of the two whole views; without a word the one you had last. `now`: you are there at once. */
  home(which = this.last, now = false) {
    if (!this.place) return;
    this.go(this.whole(which), this.state === 'shelf' ? PACE.home : PACE.room, which);
    if (now) this.stand(this.goal);
  }

  /** There, without the walk. */
  arrive() {
    this.stand(this.goal);
  }

  /** As a picture on another screen, or as somebody left it. */
  put(goal: Pose, stands?: Whole) {
    this.go(goal, PACE.room, stands);
  }

  /** The panels or the screen changed: the same view, as it is then. */
  refit() {
    const { stands, goal, place, walk } = this;
    if (!place) return;
    if (this.around) return this.around.asked.shows && this.follow(this.around.asked);
    if (stands && !this.turned) return this.home(stands);
    if (this.state !== 'shelf') return void (this.goal = { ...goal, f: this.then.aim });
    if (!walk) this.toShelf(goal.x, heightOf(goal), goal.z);
  }
  /** You stand in a whole view, but look elsewhere. */
  private get turned() {
    const whole = this.stands && this.whole(this.stands);
    return Boolean(whole && (Math.abs(this.goal.yaw - whole.yaw) > ASIDE || Math.abs(this.goal.pitch) > ASIDE));
  }

  /** Straight before a point on the shelves, from so far away. */
  toShelf(x: number, y: number, z: number) {
    const { place, then } = this;
    if (!place) return;
    const far = squareOn(place, then).z;
    if (z > far * 0.9) return this.home('square');
    z = Math.max(NEAR, z);
    const px = clamp(x, ...shelfLimits(place, then, x, z).x);
    this.go(shelfPose(place, then, px, clamp(y, ...shelfLimits(place, then, px, z).y), z), PACE.near);
  }

  /** Before a window, a doorway or a picture; or at least you look at it. Once more: back again. */
  toSight(sight: Sight) {
    if (this.before === sight.id) return this.home();
    const to = standBefore(this.place!, this.then, sight);
    if (to) {
      this.go(to, PACE.room);
      this.before = sight.id;
      return;
    }
    // From the shelves you first walk back.
    if (this.state !== 'room') Object.assign(this, { goal: this.whole(this.last), stands: this.last });
    this.look(sight.at, Infinity);
    this.before = sight.id; // from here you see it as well as you can: once more is back
  }

  /** To where you see a corner of the room best; once more: back again. Tells whether you go. */
  toCorner(corner: Corner): boolean {
    const to = cornerView(this.place!, this.then, corner);
    if (!to) return false;
    if (this.before === corner.id) this.home();
    else {
      this.go(to, PACE.room);
      this.before = corner.id;
    }
    return true;
  }
  /** Whether you stand in that view. */
  standsBefore = (id: string) => this.before === id;

  /** To a spot on the floor. */
  toFloor(x: number, z: number) {
    const to = walkTo(this.place!, this.then, this.goal, x, z);
    if (to) this.arriveAt(to);
  }
  private arriveAt(to: Pose) {
    const square = squareOn(this.place!, this.then);
    this.go(to, PACE.room, to.yaw === 0 && to.z === square.z && to.x === square.x ? 'square' : undefined);
  }

  /** Turns your head to something, unless you look at it already. */
  look(at: Three, most = GLANCE) {
    const { place, then, goal, stands } = this;
    if (!place) return;
    const to = lookFrom(place, then, goal, at, most);
    if (Math.abs(to.yaw - goal.yaw) < ASIDE && Math.abs(to.pitch - goal.pitch) < ASIDE) return;
    this.go(aimed(place, facing(place, then, headed(neckOf(goal), to)), then), PACE.room, stands);
  }

  /** Turns, or goes along the shelves, by so much: for the keys. */
  shift(right: number, up: number) {
    const { place, goal, then, stands } = this;
    if (!place) return;
    if (this.around) return this.circle(-right * 0.3, up * 0.2, PACE.near);
    if (this.state === 'shelf') return this.toShelf(goal.x + right * goal.z * 0.28, heightOf(goal) + up * goal.z * 0.28, goal.z);
    this.before = undefined;
    const yaw = clamp(goal.yaw + right * 15 * DEGREE, ...this.sides(goal));
    const to = headed(neckOf(goal), { ...goal, yaw, pitch: level(clamp(goal.pitch + up * 10 * DEGREE, ...pitchLimits)) });
    this.go(aimed(place, facing(place, then, to, Math.sign(right)), then), PACE.near, stands);
  }
  /** Drags by so many pixels at once: a wheel that goes sideways. */
  slide(pixels: number, x: number, y: number) {
    const { view } = this;
    this.view = this.goal;
    this.grab(x, y, 0);
    this.drag(x - pixels, y, 1000);
    this.drop(2000);
    this.view = view;
    this.rates = {};
  }
  private sides(p: Pose): [number, number] {
    const [left, right] = turnLimits(this.place!, this.then, p);
    return [Math.min(left, p.yaw), Math.max(right, p.yaw)];
  }

  // -------------------------------------------------------------------------- round a thing

  /** To a thing, to look at it from its best side. Gives whether you can: there may be a wall where you would stand. */
  visit(asked: Angle): boolean {
    const best = clearOf(this.place!, this.then, asked);
    const to = round(this.place!, this.then, best);
    if (walled(this.place!, [to.x, to.y, to.z], [best.x, best.y, best.z], 0.1)) return false;
    const back = this.around?.back ?? { goal: this.goal, stands: this.stands };
    this.around = { asked, best: { ...best }, now: { ...best }, back };
    this.set(to, PACE.near);
    return true;
  }

  /** It wants to be seen from elsewhere. What a finger changed meanwhile stays. */
  follow(asked: Angle) {
    const { around } = this;
    if (!around) return;
    const best = clearOf(this.place!, this.then, asked);
    around.asked = asked;
    const { best: was, now } = around;
    around.now = { ...best, d: (now.d * best.d) / was.d, yaw: now.yaw + best.yaw - was.yaw, pitch: now.pitch + best.pitch - was.pitch };
    around.best = { ...best };
    this.circle(0, 0, PACE.room);
  }

  /** Back to where you were. */
  leave() {
    const back = this.around?.back;
    if (back) this.go(back.goal, PACE.near, back.stands);
    if (back && this.walk) this.walk.freely = true;
  }

  private circle(yaw: number, pitch: number, rate?: number, closer = 1) {
    const { best, now } = this.around!;
    now.yaw = clamp(now.yaw + yaw, best.yaw - 1.3, best.yaw + 1.3);
    now.pitch = clamp(now.pitch + pitch, 0.04, 1.4);
    now.d = clamp(now.d / closer, best.d * 0.45, best.d * 1.5);
    const to = round(this.place!, this.then, now);
    if (rate) this.set(to, rate);
    else [this.goal, this.rates] = [to, {}];
  }

  // ------------------------------------------------------------------------------- a finger

  /** A finger stops what glides, but not where you are going: it may only be a tap. */
  touch() {
    this.nods = this.nods && this.fold();
    if (this.pinch?.waits) this.release();
    if (!this.walk && !this.around) this.stop();
  }
  private fold() {
    this.view = this.eye;
    this.goal = { ...this.goal, yaw: this.view.yaw, x: this.view.x, z: this.view.z };
    return undefined;
  }
  private stop() {
    this.walk = this.carry = undefined;
    this.goal = { ...this.view };
    this.rates = {};
  }

  /** The finger that came down at x0, y0 drags and is at x, y by now: what it touched comes along, softly at first, and stays under it. */
  grab(x0: number, y0: number, t0: number, x = x0, y = y0, t = t0) {
    const { place, now, then } = this;
    if (!place) return;
    const going = Boolean(this.walk);
    if (going && !this.around && wayRound(place, this.view, this.goal) !== true) return; // first round the corner
    if (going) [x0, y0] = [x, y]; // what it touched has moved on
    const common = { x, y, x0, y0, t: t0, speed: [0, 0] as [number, number], sides: [0, 0] as [number, number], stands: this.stands };
    if (this.around) {
      this.walk = undefined;
      return void (this.hold = { ...common, kind: 'round', at: [0, 0, 0], from: this.goal });
    }
    // On the way somewhere you still get there, and the finger takes you on from there: so you never end up halfway.
    if (going) this.walk = undefined;
    else this.stop();
    const { view } = this;
    const from = { ...this.goal };
    const step = atShelf(place, then, from);
    const d = rayAt(from, now, x0, y0);
    const at = along(from, d, step ? from.z / -d[2] : reach(place, from, d));
    this.hold = { ...common, kind: step ? 'step' : 'turn', at, from, sides: this.sides(from) };
    if (step) this.stands = undefined;
    else this.before = undefined;
    this.drag(x, y, t);
    if (t === t0) this.hold.speed = [0, 0];
    this.carry = Object.fromEntries(KEYS.map((k) => [k, view[k] - this.goal[k]])) as unknown as Pose;
  }

  drag(x: number, y: number, t: number) {
    const { hold, place, now, goal } = this;
    if (!hold || !place) return;
    const span = Math.max(8, t - hold.t) / 1000;
    let gone: [number, number];
    if (hold.kind === 'round') {
      this.circle((hold.x - x) * 0.006, (y - hold.y) * 0.005);
      gone = [0, 0];
    } else if (hold.kind === 'step') {
      const { from } = hold;
      const z = from.z;
      const by = (z + SPINES) / from.f; // what you hold on to is the books
      const limits = shelfLimits(place, this.then, goal.x, z);
      const px = soft(from.x - (x - hold.x0) * by, ...limits.x, GIVES.step);
      const h = soft(heightOf(from) + (y - hold.y0) * by, ...limits.y, GIVES.step);
      gone = [px - goal.x, h - heightOf(goal)];
      this.goal = { ...shelfPose(place, now, px, h, z), f: from.f };
      this.rates = {};
    } else {
      const want = turnTo(hold.from, now, hold.at, x, y);
      const yaw = soft(want.yaw, ...hold.sides, GIVES.turn);
      const pitch = soft(want.pitch, ...pitchLimits, GIVES.turn);
      gone = [yaw - goal.yaw, pitch - goal.pitch];
      this.goal = aimed(place, headed(neckOf(hold.from), { ...hold.from, yaw, pitch }), now);
      this.rates = {};
    }
    // The first bit of a move tells little about its speed, the last bit most.
    hold.speed = [0, 1].map((n) => mix(hold.speed[n], gone[n] / span, 0.4)) as [number, number];
    [hold.x, hold.y, hold.t] = [x, y, t];
  }

  /** The finger is lifted: you glide on, unless it lay still. `lost`: the phone took it away, for a swipe of its own; then nothing has happened. */
  drop(t: number, lost = false) {
    const { hold, place, goal, view } = this;
    this.hold = undefined;
    if (!place || this.around) return;
    if (!hold) {
      // It only stopped you: then you still come to rest where you may.
      if (this.walk || this.pinch || this.state === 'shelf') return;
      const [yaw, pitch] = [clamp(goal.yaw, ...turnLimits(place, this.then, goal)), level(clamp(goal.pitch, ...pitchLimits))];
      const to = facing(place, this.then, headed(neckOf(goal), { ...goal, yaw, pitch }));
      if (to.yaw === goal.yaw && pitch === goal.pitch) return;
      this.goal = aimed(place, to, this.then);
      this.rates = Object.fromEntries(KEYS.map((k) => [k, PACE.back]));
      return;
    }
    if (lost) {
      this.goal = hold.from;
      this.stands = hold.stands;
      this.rates = Object.fromEntries(KEYS.map((k) => [k, PACE.back]));
      return;
    }
    const [sx, sy] = this.calm || t - hold.t > 70 ? [0, 0] : hold.speed;
    /** Where it ends, and how soon it gets there: at a limit it slows down in time instead of bumping into it. */
    const rest = (at: number, was: number, speed: number, low: number, high: number): [number, number] => {
      if (at < low || at > high) return [clamp(at, low, high), PACE.back];
      const end = clamp(was + speed / PACE.glide, low, high);
      return Math.abs(end - was) < 1e-4 || Math.abs(speed) < 0.02 ? [at, PACE.finger] : [end, clamp(speed / (end - was), PACE.glide, PACE.finger)];
    };
    if (hold.kind === 'step') {
      const limits = shelfLimits(place, this.then, goal.x, goal.z);
      const [x, across] = rest(goal.x, view.x, sx, ...limits.x);
      const [h, up] = rest(heightOf(goal), heightOf(view), sy, ...limits.y);
      this.goal = { ...shelfPose(place, this.then, x, h, goal.z), f: goal.f };
      this.rates = { x: across, y: up, rise: up };
    } else {
      const limits = hold.sides;
      const speed = clamp(sx, -FASTEST, FASTEST);
      let [yaw, turns] = rest(goal.yaw, view.yaw, speed, ...limits);
      // Never at a bare wall: on to the next thing to see.
      const on = facing(place, this.then, headed(neckOf(goal), { ...goal, yaw }), Math.sign(speed || yaw - hold.from.yaw)).yaw;
      if (on !== yaw) [yaw, turns] = [on, PACE.glide];
      let [pitch, nods] = rest(goal.pitch, view.pitch, clamp(sy, -FASTEST, FASTEST), ...pitchLimits);
      // Who looks aside looks level again; only up or down on purpose stays.
      const [dx, dy] = [Math.abs(hold.x - hold.x0), Math.abs(hold.y - hold.y0)];
      if (dx > 1.2 * dy) [pitch, nods] = [0, PACE.room];
      else if (level(pitch) !== pitch) [pitch, nods] = [level(pitch), PACE.back];
      this.goal = aimed(place, headed(neckOf(goal), { ...goal, yaw, pitch }), this.then);
      this.rates = { x: turns, z: turns, yaw: turns, far: turns, pitch: nods };
    }
  }

  // ----------------------------------------------------------------------------- two fingers

  spread(x: number, y: number, apart: number) {
    if (!this.place) return;
    this.hold = undefined;
    if (!this.around) this.stop();
    this.pinch = this.between(this.view, x, y, apart);
  }

  /** What two fingers have between them, and where they bring you. */
  private between(a: Pose, x: number, y: number, spread: number): Pinch {
    const { place, now, then, stands } = this;
    const common = { a: { ...a }, stands, back: this.whole(this.last), spread, factor: 1, x, y };
    const d = rayAt(a, now, x, y);
    const t = reach(place!, a, d);
    const seen = along(a, d, t);
    const sight = sightAt(place!, a, d, t);
    // The shelves, or the wood and the wall just round them.
    const front = !sight && d[2] < 0 && -a.z / d[2] < t + 0.4 ? along(a, d, -a.z / d[2]) : undefined;
    if (front && (atShelf(place!, then, a) || onCase(place!, front, 0.25))) return { ...common, at: front, to: true };
    if (!sight) return { ...common, at: seen, to: seen[1] < 0.05 ? walkTo(place!, then, a, seen[0], seen[2]) : approach(place!, then, a, seen) };
    const to = standBefore(place!, then, sight);
    if (!to || Math.hypot(to.x - a.x, to.z - a.z) > 0.3) return { ...common, at: sight.at, to };
    // You stand before it already: closer still.
    const far = Math.max(0.8, to.far * 0.55);
    const go = to.far - far;
    return { ...common, at: sight.at, to: { ...to, x: to.x + Math.sin(to.yaw) * go, z: to.z - Math.cos(to.yaw) * go, rise: (to.rise * to.far) / far, far } };
  }

  squeeze(x: number, y: number, apart: number) {
    const { pinch, place, now } = this;
    if (!pinch || !place) return;
    const factor = apart / pinch.spread;
    if (this.around) this.circle(0, 0, undefined, factor / pinch.factor);
    else {
      this.goal = pinch.to === true ? pinched(place, now, pinch.a, pinch.at, x, y, factor, pinch.back) : this.halfway(pinch, factor);
      this.stands = this.before = undefined;
      this.rates = {};
    }
    Object.assign(pinch, { factor, x, y });
  }

  private round(a: Pose, b: Pose) {
    const via = wayRound(this.place!, a, b);
    return Array.isArray(via) ? via : undefined;
  }

  /** On your feet towards something else in the room, or back. */
  private halfway({ a, to, back }: Pinch, factor: number): Pose {
    const along = (b: Pose, s: number) => path(a, b, undefined, this.round(a, b))(s);
    if (factor < 1) return along(back, smooth(0, 1, (1 - factor) / 0.6));
    return typeof to === 'object' ? along(to, this.done(a, to, factor)) : a;
  }
  /** How far you are when what you go to seems so many times as large. */
  private done = (a: Pose, to: Pose, factor: number) => clamp((1 - 1 / factor) / (1 - 1 / Math.max(1.3, a.far / to.far)), 0, 1);

  /** You come to rest in one of the whole views, straight before the shelves, or before what you went to; never halfway. */
  release() {
    const { pinch, place, then, goal } = this;
    this.pinch = undefined;
    if (!pinch || !place || this.around) return;
    const { a, to, back, factor, at, x, y } = pinch;
    const rate = pinch.waits === undefined ? PACE.back : PACE.wheel;
    const again = () => this.go(a, PACE.room, pinch.stands);
    if (Math.abs(Math.log(factor)) < 0.04) return again();
    if (to !== true) {
      if (factor < 1) return factor < 0.85 ? this.home() : again();
      return typeof to === 'object' && this.done(a, to, factor) > 0.3 ? this.arriveAt(to) : again();
    }
    const square = squareOn(place, then);
    if (goal.z >= SHELVES * square.z) return this.home(factor < 1 ? this.last : this.last === 'square' || goal.z < (back.z + square.z) / 2 ? 'square' : 'first');
    // Straight before them, with the same point under the fingers.
    const [cx, cy] = middle(then);
    const px = clamp(at[0] - ((x - cx) / then.aim) * goal.z, ...shelfLimits(place, then, goal.x, goal.z).x);
    const h = clamp(at[1] - ((cy - y) / then.aim) * goal.z, ...shelfLimits(place, then, px, goal.z).y);
    this.goal = shelfPose(place, then, px, h, goal.z);
    this.rates = Object.fromEntries(KEYS.map((k) => [k, rate]));
  }

  /** The wheel and the keys: a pinch that is over when nothing follows. */
  nearer(factor: number, x: number, y: number) {
    if (!this.place) return;
    if (this.around) return this.circle(0, 0, PACE.wheel, factor);
    if (!this.pinch?.waits) {
      if (this.stands && factor < 1 && !this.turned) return;
      const from = this.goal;
      this.walk = this.carry = this.hold = undefined;
      this.pinch = this.between(from, x, y, 1);
    }
    const { pinch } = this;
    this.squeeze(pinch!.x, pinch!.y, pinch!.factor * factor);
    pinch!.waits = PAUSE;
    this.rates = Object.fromEntries(KEYS.map((k) => [k, PACE.wheel]));
  }

  // --------------------------------------------------------------------------------- moving

  /** Looks aside and back once, to show that you can. */
  nod() {
    if (!this.place || this.calm) return;
    const [left, right] = turnLimits(this.place, this.then, this.goal);
    this.nods = { t: 0, far: -left >= right ? -NODS.far : NODS.far };
  }

  /** Moves on; true as long as something moves. */
  step(dt: number): boolean {
    if (this.pinch?.waits && (this.pinch.waits -= dt) <= 0) this.release();
    const { goal, walk, nods, rates } = this;
    const before = this.view;
    const view = { ...before };
    let moving = false;
    if (nods && (nods.t += dt) >= NODS.long) this.nods = undefined;
    if (walk) {
      walk.t += dt;
      const late = walk.t * Math.exp(-walk.rate * walk.t);
      const p = walk.at(Math.min(1, walked(walk.rate, walk.t) / walked(1, LONG)));
      for (const k of KEYS) view[k] = p[k] + walk.speed[k] * late;
      moving = walk.rate * walk.t < LONG;
      if (!moving) this.walk = undefined;
    } else
      for (const k of KEYS) {
        const was = this.carry?.[k] ?? 0;
        const rest = was * Math.exp(-dt * 10);
        if (this.carry) this.carry[k] = rest;
        view[k] += (goal[k] - view[k] + was) * (1 - Math.exp(-dt * (rates[k] ?? PACE.finger))) + rest - was;
        // The last bit at an even pace: a halt before it would be seen as a jolt, and slower as a shiver.
        const more = SLOWEST * (k === 'f' ? 1000 : 1) * dt - Math.abs(view[k] - before[k]);
        if (more > 0) view[k] += clamp(goal[k] - view[k], -more, more);
        if (Math.abs(goal[k] - view[k]) > (k === 'f' ? 1e-3 : 1e-6)) moving = true;
      }
    if (!moving) this.carry = undefined;
    if (this.place) {
      // Whatever speed you came with, you stay in the room.
      const { left, right, back } = this.place;
      view.x = clamp(view.x, left + 0.12, right - 0.12);
      view.z = Math.min(view.z, back - 0.1);
      [view.x, view.z] = besideWalls(this.place, view);
      view.y = clamp(view.y, 0.18, roofAt(this.place, view.x) - 0.12);
    }
    this.view = moving ? view : { ...goal };
    this.clear();
    this.speed = Object.fromEntries(KEYS.map((k) => [k, moving ? (view[k] - before[k]) / dt : 0])) as unknown as Pose;
    return moving || Boolean(this.nods || this.pinch?.waits);
  }

  private clear() {
    const { place, view, goal, then, away } = this;
    if (!place) return;
    const eye: Three = [view.x, view.y, view.z];
    this.away = this.around ? new Set() : aside(place, then, goal);
    if (this.walk) for (const id of this.passes) this.away.add(id);
    if (away.size) for (const id of between(place, eye, eye, 0.25)) if (away.has(id)) this.away.add(id); // also under a table, until you are well clear of it
  }

  /** Where the eye is now. */
  get eye(): Pose {
    return this.place && !this.around && !this.walk?.freely ? decent(this.place, this.now, this.head) : this.head;
  }
  private get head(): Pose {
    if (!this.nods) return this.view;
    const { t, far } = this.nods;
    return headed(neckOf(this.view), { ...this.view, yaw: this.view.yaw + far * Math.sin((Math.PI * t) / NODS.long) ** 2 });
  }
}

/** The same view with the eye a little aside, and still on the same thing. */
export function leaned(p: Pose, right: number, up: number): Pose {
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const [x, z] = [p.x + s * p.far, p.z - c * p.far];
  const [ex, ez] = [p.x + c * right, p.z + s * right];
  const far = Math.hypot(x - ex, z - ez);
  return { ...p, x: ex, y: p.y + up, z: ez, yaw: Math.atan2(x - ex, ez - z), rise: (p.rise * p.far - up) / far, far };
}
