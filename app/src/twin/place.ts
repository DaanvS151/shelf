/**
 * A room as somebody stands in it: what they can see from where, and where they can go.
 *
 * Only numbers, worked out from the description of the room and what stands in it. Metres, as in
 * arrange.ts; angles in radians. Yaw 0 looks straight at the bookcase, minus is to the left.
 */
import { fit, type Frame, type Seen } from '../lib/view';

export const EYE = 1.55; // of somebody who stands
const LEAN = 0.14; // how far you look up or down at a shelf, at most, per metre
const LEVEL = 0.12; // the same for what you stand before
export const NEAR = 0.42;
/** From this share of the distance at which you see all of it you stand at the shelves, and a drag takes you along them. */
export const SPINES = 0.022; // m: so far the books stand behind the front of the shelves (FRONT in arrange.ts)
export const SHELVES = 0.9;
/** Within this things step aside that stand before what you look at. A little more than the furthest place a tap takes you to. */
const AT_SHELF = 2.2;
export const MOST = (110 * Math.PI) / 180; // so far you turn to either side
const UP = Math.PI / 6;
const DOWN = (40 * Math.PI) / 180;
const FACES = 1.5; // nearer than this a wall is nothing to look at
const EDGE = 0.2; // and what is so close to the side of the picture is hardly seen
const CENTRE = 0.36; // right before a wall it has to stand nearer to the middle: the wall never fills most of the picture

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export type Three = [x: number, y: number, z: number];

/** Where an eye is and how it looks. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** How far the picture is slid up or down, as a slope: like this what is upright stays upright. */
  rise: number;
  /** Pixels that a metre takes at one metre away. */
  f: number;
  /** How far away the thing is that you look at. */
  far: number;
}
export const KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'rise', 'f', 'far'] as const;

/** The picture that is made: its size in pixels, and what panels cover of it. */
export interface Lens {
  width: number;
  height: number;
  top: number;
  bottom: number;
  right: number;
  /** The `f` that shelves are looked at with. */
  aim: number;
}

/** Something that stands before the bookcase, as a box: `to` brings a point into its own coordinates (4 x 4, by column). */
export interface Block {
  /** What stands on one another moves together. */
  group: string;
  to: ArrayLike<number>;
  half: Three;
}

/** An opening or a picture that is worth standing before. */
export interface Sight {
  id: string;
  name: 'window' | 'doorway' | 'picture';
  at: Three;
  wide: number;
  high: number;
  /** Which way you look when you stand before it. Without: it can't be stood before. */
  yaw?: number;
}

export interface Place {
  width: number;
  height: number;
  /** The front of the bookcase, corner by corner. */
  outline: [x: number, y: number][];
  left: number;
  right: number;
  back: number;
  /** The wall behind the bookcase. */
  wall: number;
  /** Height of the ceiling at x = 0, and how much it drops per metre to the right. */
  ceiling: number;
  slope: number;
  sights: Sight[];
  blocks: Block[];
  /** Pieces of wall that stand free, and what is as fast: they end what you see and where you go. */
  walls: Block[];
  /** Where there is something to look at besides walls: the bookcase, windows, things. */
  marks: Three[];
  /** Those of them that are things and lamps: they are worth seeing right before a wall, too. */
  things: Three[];
  /** Views of a part of the room: whoever taps one of these things goes there. */
  corners: Corner[];
  /** Where somebody stands who comes in, as the room's description says; and on a screen that is wider than high. */
  first?: Standing;
  wide?: Standing;
  /** Where on the floor something begins, to the right of this, that is not for show: it never comes into the picture. */
  past?: [x: number, z: number];
  /** The same through a gap in a wall: `from` is where it begins behind the gap, `post` the side of the gap that hides the rest of it. */
  gaps?: { from: [x: number, z: number]; post: [x: number, z: number] }[];
}

/** Where somebody stands, and what is in the middle of their picture. */
export interface Standing {
  eye: Three;
  look: Three;
  /** Degrees from left to right that have to be in the picture, if there is more to see than the bookcase. */
  across?: number;
  /** A small room: the bookcase may run out of the picture. */
  cut?: boolean;
  /** Which things this is the view of. */
  shows?: string[];
}
export type Corner = Standing & { id: string; shows: string[] };

// ------------------------------------------------------------------------------- seeing

export const middle = ({ width, height, top, bottom, right }: Lens): [number, number] => [(width - right) / 2, (height + top - bottom) / 2];

/** The direction in which a pixel looks; how long it is says nothing. */
export function rayAt(pose: Pose, lens: Lens, px: number, py: number): Three {
  const [cx, cy] = middle(lens);
  const [u, v] = [(px - cx) / pose.f, (cy - py) / pose.f + pose.rise];
  const ahead = Math.cos(pose.pitch) - v * Math.sin(pose.pitch);
  return [u * Math.cos(pose.yaw) + ahead * Math.sin(pose.yaw), v * Math.cos(pose.pitch) + Math.sin(pose.pitch), u * Math.sin(pose.yaw) - ahead * Math.cos(pose.yaw)];
}

/** Where a point is in the picture, and how far before you. */
export function project(pose: Pose, lens: Lens, [x, y, z]: Three): [px: number, py: number, deep: number] {
  const [dx, dy, dz] = [x - pose.x, y - pose.y, z - pose.z];
  const [s, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
  const ahead = dx * s - dz * c;
  const deep = ahead * Math.cos(pose.pitch) + dy * Math.sin(pose.pitch);
  const [cx, cy] = middle(lens);
  const up = dy * Math.cos(pose.pitch) - ahead * Math.sin(pose.pitch);
  return [cx + (pose.f * (dx * c + dz * s)) / deep, cy - pose.f * (up / deep - pose.rise), deep];
}

export const along = (p: { x: number; y: number; z: number }, d: Three, t: number): Three => [p.x + d[0] * t, p.y + d[1] * t, p.z + d[2] * t];

/** The height of the ceiling. */
export const roofAt = (place: Place, x: number) => place.ceiling - place.slope * x;

/** Where a line of sight ends: at the bookcase, a wall, the floor or the ceiling. As so many times its direction. */
export function reach(place: Place, from: { x: number; y: number; z: number }, d: Three): number {
  let t = Infinity;
  const to = (v: number) => void (v > 1e-6 && v < t && (t = v));
  if (d[0]) to(((d[0] < 0 ? place.left : place.right) - from.x) / d[0]);
  if (d[1] < 0) to(-from.y / d[1]);
  const up = d[1] + place.slope * d[0];
  if (up > 0) to((roofAt(place, from.x) - from.y) / up);
  if (d[2] > 0) to((place.back - from.z) / d[2]);
  if (d[2] < 0) {
    const front = -from.z / d[2];
    if (onCase(place, along(from, d, front))) to(front);
    to((place.wall - from.z) / d[2]);
  }
  for (const wall of place.walls) to(enters(wall, along(from, d, 0), along(from, d, 1), 0)?.[0] ?? Infinity);
  return t === Infinity ? 1 : t;
}

/** Whether a point is on the front of the bookcase, or no more than `more` beside it. */
export function onCase({ outline }: Place, [x, y]: ArrayLike<number> & Iterable<number>, more = 0): boolean {
  let inside = false;
  let near = Infinity;
  outline.forEach(([x0, y0], n) => {
    const [x1, y1] = outline[(n + 1) % outline.length];
    if (y0 > y !== y1 > y && x < x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)) inside = !inside;
    const t = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2 || 1), 0, 1);
    near = Math.min(near, Math.hypot(x - mix(x0, x1, t), y - mix(y0, y1, t)));
  });
  return inside || near <= more;
}

/** What the middle of the picture shows. */
export const looksAt = (place: Place, pose: Pose, lens: Lens): Three => {
  const d = rayAt(pose, lens, ...middle(lens));
  return along(pose, d, reach(place, pose, d));
};

/** The same pose, knowing how far away the thing is that it looks at. */
export function aimed(place: Place, pose: Pose, lens: Lens): Pose {
  const at = looksAt(place, pose, lens);
  return { ...pose, far: Math.max(0.3, Math.hypot(at[0] - pose.x, at[2] - pose.z)) };
}

/** Whether there is a wall between two points. */
export const walled = (place: Place, from: Three, to: Three, room = 0) => place.walls.some((w) => (enters(w, from, to, room)?.[0] ?? 2) < 0.97);

/** Whether there is nothing in the picture but walls: nothing of the bookcase, no window, no thing. */
export function bare(place: Place, pose: Pose, lens: Lens): boolean {
  const wide = lens.width - lens.right;
  const eye: Three = [pose.x, pose.y, pose.z];
  const ahead: Three = [Math.sin(pose.yaw), 0, -Math.cos(pose.yaw)];
  const near = reach(place, pose, ahead);
  if (ahead[2] < 0 && near > -pose.z / ahead[2] - 0.01 && onCase(place, along(pose, ahead, -pose.z / ahead[2]))) return false;
  const shown = (edge: number) => (at: Three) => {
    const [x, y, deep] = project(pose, lens, at);
    return deep > 0 && x > edge * wide && x < (1 - edge) * wide && y > 0 && y < lens.height && !walled(place, eye, at);
  };
  if (near < FACES && !sightAt(place, pose, ahead, near)) return !place.things.some(shown(CENTRE));
  return !place.marks.some((at) => shown(place.walls.length && place.things.includes(at) ? CENTRE : EDGE)(at));
}

/** The window, doorway or picture in a line of sight that ends after `near` times its direction. An opening has nothing in it, or a frame; a picture lies on the wall. */
export function sightAt(place: Place, from: { x: number; y: number; z: number }, d: Three, near: number): Sight | undefined {
  const long = Math.hypot(...d);
  return place.sights.find((s) => {
    const across = s.yaw === undefined ? 1 : Math.abs(Math.sin(s.yaw)) > 0.5 ? 0 : 2;
    const t = (s.at[across] - [from.x, from.y, from.z][across]) / d[across];
    const p = along(from, d, t);
    return t > 0 && (t - near) * long < 0.12 && Math.hypot(p[0] - s.at[0], across === 1 ? 0 : p[2] - s.at[2]) < s.wide / 2 && Math.abs((across === 1 ? p[2] : p[1]) - s.at[1]) < s.high / 2;
  });
}

// ------------------------------------------------------------------------ what isn't for show

const CLEAR = Math.PI / 180;
const FAR_ENOUGH = 0.2; // m: so far you stay to the left of where it begins
const HALF = (20 * Math.PI) / 180; // of a phone's picture

/** So far to the right may you look from here, or something would come into the picture that isn't for show. */
export function rightmost({ past, gaps = [] }: Place, lens: Lens, pose: Pose): number {
  if (!past) return Infinity;
  const [dx, dz] = [past[0] - pose.x, pose.z - past[1]];
  let half = 0;
  for (let row = 0; row <= 8; row++) {
    const d = rayAt({ ...pose, yaw: 0 }, lens, lens.width, (row / 8) * lens.height);
    const down = (pose.y * Math.hypot(d[0], d[2])) / -d[1]; // so far away it meets the floor
    if (d[1] >= 0 || down > Math.hypot(dx, dz)) half = Math.max(half, Math.atan2(d[0], -d[2]));
  }
  const to = ([x, z]: [number, number]) => Math.atan2(x - pose.x, pose.z - z) - half - CLEAR;
  // Whoever looks straight at the shelves may go on doing so.
  return Math.min(to(past), ...gaps.filter((g) => pose.z > g.post[1] && to(g.from) < to(g.post)).map((g) => Math.max(0, to(g.from))));
}

/** The same pose, turned to the left as far as it has to be for that. */
export function decent(place: Place, lens: Lens, pose: Pose): Pose {
  const most = rightmost(place, lens, pose);
  return pose.yaw > most ? { ...pose, yaw: most } : pose;
}

/** Whether you see the middle of the bookcase from there without it. */
function showable(place: Place, x: number, z: number): boolean {
  const { past, width } = place;
  if (!past) return true;
  const mid = width / 2;
  return x < past[0] - FAR_ENOUGH && (z <= past[1] || Math.atan2(mid - x, z) < Math.atan2(past[0] - x, z - past[1]) - HALF) && !walled(place, [x, EYE, z], [mid, EYE, 0]);
}

// --------------------------------------------------------------------------- whole views

/** The bookcase as somebody sees it who looks level, in slopes from the middle. */
export function seenFrom({ outline }: Pick<Place, 'outline'>, { x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }): Seen {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const at = outline.map(([px, py]) => {
    const [dx, dz] = [px - x, -z];
    const deep = Math.max(0.05, dx * s - dz * c);
    return [(dx * c + dz * s) / deep, (py - y) / deep];
  });
  const [us, vs] = [at.map((p) => p[0]), at.map((p) => p[1])];
  return { left: Math.min(...us), right: Math.max(...us), low: Math.min(...vs), high: Math.max(...vs) };
}

/** Where somebody stands and which way they look, and what else has to be in the picture (`Standing`). */
type Spot = { x: number; y: number; z: number; yaw: number; rise?: number; across?: number; cut?: boolean };

/** The whole bookcase in the picture from a spot, with a wider lens if need be. The spot stays the same on every screen, so the picture of one is that of another. */
function whole(place: Place, lens: Lens, { rise, across, cut, ...at }: Spot, edge: number): Pose {
  const frame: Frame = { width: lens.width - lens.right, height: lens.height, top: lens.top + edge, bottom: lens.bottom + edge, side: edge };
  const seen = seenFrom(place, at);
  const level = rise ?? (seen.low + seen.high) / 2;
  const half = Math.max(seen.high - level, level - seen.low);
  const wide = across ? frame.width / 2 / Math.tan((across * Math.PI) / 360) : Infinity;
  return { ...at, pitch: 0, rise: level, f: Math.min(lens.aim, wide, cut ? Infinity : fit({ ...seen, low: level - half, high: level + half }, frame)), far: at.z / Math.cos(at.yaw) };
}

/** Where the room's description puts whoever comes in; or else a good spot that we find ourselves. */
export function doorstep(place: Place, first = place.first): Spot | undefined {
  if (!first) return search(place);
  const { eye, look, across, cut } = first;
  const spot = free(place, eye[0], eye[2], { wall: 0.1, shelf: 1.3, far: cut ? 1 : 0.5 }); // in a small room the next free spot is further away
  if (!spot) return search(place); // somebody put a thing there
  const [dx, dz] = [look[0] - spot[0], spot[1] - look[2]];
  return { x: spot[0], y: eye[1], z: spot[1], yaw: Math.atan2(dx, dz), ...(across && { across, cut, rise: (look[1] - eye[1]) / Math.hypot(dx, dz) }) };
}

/** The view of a corner. */
export function cornerView(place: Place, lens: Lens, corner: Corner): Pose | undefined {
  const { x, z } = { x: corner.eye[0], z: corner.eye[2] };
  if (!isFree(place, x, z, 0.12)) return undefined; // somebody put a thing there
  const [dx, dz] = [corner.look[0] - x, z - corner.look[2]];
  const far = Math.hypot(dx, dz);
  return { ...whole(place, lens, { x, y: corner.eye[1], z, yaw: Math.atan2(dx, dz), across: corner.across, cut: true, rise: (corner.look[1] - corner.eye[1]) / far }, 8), far };
}

/** The first view: the room, with the whole bookcase in it. */
export function firstView(place: Place, lens: Lens): Pose {
  const at = doorstep(place, lens.width > lens.height ? place.wide : undefined);
  if (!at) return squareOn(place, lens);
  let pose = whole(place, lens, at, 8);
  // Turned further to the left the bookcase needs another lens, and that shows more or less at the sides.
  for (let n = 0; n < 6 && pose.yaw > rightmost(place, lens, pose); n++) pose = whole(place, lens, { ...at, yaw: rightmost(place, lens, pose) }, 8);
  return pose;
}

/** The same as a picture on another screen, that keeps free what its frame says. */
export function framedView(place: Place, frame: Frame): Pose {
  const lens: Lens = { ...frame, right: 0, aim: Infinity };
  const { x, y, z, yaw } = doorstep(place) ?? squareOn(place, { ...lens, aim: 611 });
  const from = (yaw: number): Pose => ((at) => ({ ...whole(place, lens, at, 0), f: fit(seenFrom(place, at), frame) }))({ x, y, z, yaw });
  let pose = from(yaw);
  for (let n = 0; n < 6 && pose.yaw > rightmost(place, lens, pose); n++) pose = from(rightmost(place, lens, pose));
  return pose;
}

/** How far from the shelves you can stand straight before them: there may be a wall that stands free. */
export function backOff(place: Place, x: number): number {
  const behind = reach(place, { x, y: EYE, z: 1.5 }, [0, 0, 1]) + 1.5;
  return behind - (behind < place.back - 0.01 ? 0.25 : 0.12);
}

/** The whole bookcase, straight before it. */
export function squareOn(place: Place, lens: Lens): Pose {
  const { width: w, height: h } = place;
  const high = lens.height * clamp(1 - (lens.top + lens.bottom) / lens.height, 0.3, 1);
  const need = lens.aim * Math.max((w * 1.04) / (lens.width - lens.right), (h * 1.1) / high);
  const z = Math.min(need, backOff(place, w / 2));
  return { x: w / 2, y: EYE, z, yaw: 0, pitch: 0, rise: (h / 2 - EYE) / z, f: (lens.aim * z) / need, far: z };
}

/** Without a word about it: to one side of a phone's picture, turned to the bookcase, with something of the room beside it. In a small room through a wider lens. */
function search(place: Place, aim = 611): Spot | undefined {
  const phone: Lens = { width: 412, height: 798, top: 108, bottom: 100, right: 0, aim };
  const degree = Math.PI / 180;
  let best: { x: number; y: number; z: number; yaw: number } | undefined;
  let most = -Infinity;
  for (let x = place.left + 0.3; x <= place.right - 0.3; x += 0.2)
    for (let z = place.back - 0.3; z > (2.4 * aim) / 611; z -= 0.2) {
      if (!isFree(place, x, z)) continue;
      for (let turn = 8; turn <= 28; turn += 2)
        for (const yaw of [turn * degree, -turn * degree]) {
          const at = { x, y: EYE, z, yaw };
          const seen = seenFrom(place, at);
          const wide = ((seen.right - seen.left) * phone.aim) / phone.width;
          if (wide < 0.7 || fit(seen, { ...phone, top: phone.top + 8, bottom: phone.bottom + 8, side: 8 }) < phone.aim) continue;
          const pose: Pose = { ...at, pitch: 0, rise: (seen.low + seen.high) / 2, f: phone.aim, far: z };
          const hidden = place.outline.some(([px, py]) => walled(place, [x, EYE, z], [px, py, 0]) || (py > place.height * 0.4 && between(place, [x, EYE, z], [px, py, 0]).size > 0));
          if (hidden) continue;
          const shows = (p: Three) => {
            const [px, py, deep] = project(pose, phone, p);
            return deep > 0 && px > 0 && px < phone.width && py > 0 && py < phone.height && !walled(place, [x, EYE, z], p);
          };
          const corner = shows([yaw < 0 ? place.left : place.right, 1, place.wall]);
          const sight = place.sights.filter((s) => shows(s.at)).length;
          const mark = Number(corner) + sight + turn / 28 - Math.abs(wide - 0.75);
          if (mark > most) [best, most] = [at, mark];
        }
    }
  return best ?? (aim > 260 ? search(place, aim * 0.8) : undefined);
}

// -------------------------------------------------------------------------- at the shelves

/** How high your eye is when you look at a height on the shelves from so far away: you stand, and closer by you bend or reach, a little less than the shelf does. */
export function eyeAt(place: Place, x: number, y: number, z: number): number {
  const close = y + clamp(0.12 * (EYE - y), -LEAN * z, LEAN * z);
  const half = clamp(EYE, y - 0.6, y + 0.6);
  const eye = z < AT_SHELF ? mix(close, half, smooth(1.4, AT_SHELF, z)) : mix(half, EYE, smooth(AT_SHELF, 3.4, z));
  return Math.max(0.33, Math.min(eye, 2.8, roofAt(place, x) - 0.16));
}

/** Straight before a point on the shelves. */
export function shelfPose(place: Place, lens: Lens, x: number, y: number, z: number): Pose {
  const eye = eyeAt(place, x, y, z);
  return { x, y: eye, z, yaw: 0, pitch: 0, rise: (y - eye) / z, f: lens.aim, far: z };
}

/** The height on the shelves that a pose looks at. */
export const heightOf = (p: Pose) => p.y + p.rise * p.z;

/** Between which points on the shelves you go along them: there is always something to see. */
export function shelfLimits(place: Place, lens: Lens, x: number, z: number): { x: [number, number]; y: [number, number] } {
  const span = (size: number, low: number): [number, number] => [Math.min(low, size / 2 - 0.02), Math.max(size - low, size / 2 + 0.02)];
  const wide = span(place.width, ((lens.width - lens.right) / 2 / lens.aim) * z * 0.45);
  if (place.past) wide[1] = Math.max(wide[0], Math.min(wide[1], place.past[0] - 0.02 - (Math.max(0, z - place.past[1]) * lens.width) / 2 / lens.aim));
  const roof = Math.min(place.height, roofAt(place, clamp(x, ...wide)) - 0.2);
  return { x: wide, y: span(roof, ((lens.height * clamp(1 - (lens.top + lens.bottom) / lens.height, 0.3, 1)) / 2 / lens.aim) * z - 0.12) };
}

/** Whether you stand at the shelves and look at them: nearer than where you see all of it, and straight before them. */
export const atShelf = (place: Place, lens: Lens, p: Pose) => Math.abs(p.yaw) < 0.03 && Math.abs(p.pitch) < 0.03 && p.x > -0.3 && p.x < place.width + 0.3 && p.z < SHELVES * squareOn(place, lens).z + 1e-6;

// ------------------------------------------------------------------------------- the room

/** How far you can turn to the left and to the right: to the last thing that is worth it. What is between two of them you turn past. */
export function turnLimits(place: Place, lens: Lens, { x, z, f = lens.aim }: { x: number; z: number; f?: number }): [number, number] {
  const step = Math.PI / 120;
  const worth = (yaw: number) => !bare(place, { x: x + 0.1 * Math.sin(yaw), y: EYE, z: z - 0.1 * Math.cos(yaw), yaw, pitch: 0, rise: 0, f: lens.aim, far: 1 }, lens);
  const most = rightmost(place, lens, { x, y: EYE, z, yaw: 0, pitch: 0, rise: 0, f, far: 1 });
  let [left, right] = [-MOST, Math.min(MOST, most)];
  while (left < right && !worth(left)) left += step;
  while (right > left && !worth(right)) right -= step;
  const seen = left < right ? [left, right] : [0, 0];
  // Whoever stands where a corner is seen best may look at it.
  const near = place.corners.filter((c) => Math.hypot(c.eye[0] - x, c.eye[2] - z) < 0.25).map((c) => Math.atan2(c.look[0] - c.eye[0], c.eye[2] - c.look[2]));
  return [Math.min(seen[0]!, ...near, most), Math.min(Math.max(seen[1]!, ...near), most)];
}
/** Turned on to where there is something to see: the way you were going, unless that is far; or, without a `way`, the nearest. */
export function facing(place: Place, lens: Lens, pose: Pose, way = 0): Pose {
  if (!bare(place, { ...pose, pitch: 0 }, lens)) return pose;
  const [left, right] = turnLimits(place, lens, pose);
  const step = Math.PI / 180;
  const next = (to: number, most: number) => {
    for (let n = 1; n <= most; n++) {
      const yaw = pose.yaw + to * n * step;
      if (yaw >= left - 1e-6 && yaw <= right + 1e-6 && !bare(place, { ...pose, yaw, pitch: 0 }, lens)) return n;
    }
    return Infinity;
  };
  const on = way && next(way, 40);
  if (on && on < Infinity) return { ...pose, yaw: pose.yaw + way * on * step };
  const [a, b] = [next(-1, 180), next(1, 180)];
  const turn = a < b ? -a : b;
  return Number.isFinite(turn) ? { ...pose, yaw: pose.yaw + turn * step } : pose;
}
export const pitchLimits: [number, number] = [-DOWN, UP];

/** Whether somebody can stand there without a thing or a wall in the way. */
function isFree(place: Place, x: number, z: number, room = 0.2): boolean {
  return showable(place, x, z) && [...place.blocks, ...place.walls].every((b) => {
    const p = into(b, [x, 0, z]);
    const r = grown(b, room);
    // The box of a thing that stands level: only its outline on the floor counts.
    return Math.abs(p[0]) > r[0] || Math.abs(p[2]) > r[2] || heightAbove(b) > 1.9;
  });
}
/** The same spot, but beside a wall that it would be in: at the side that is nearest. */
export function besideWalls(place: Place, { x, y, z }: Pose): [x: number, z: number] {
  for (const b of place.walls) {
    const [p, r] = [into(b, [x, y, z]), grown(b, 0.06)];
    const [i, k] = [r[0] - Math.abs(p[0]), r[2] - Math.abs(p[2])];
    if (i <= 0 || k <= 0 || Math.abs(p[1]) > r[1]) continue;
    [x, z] = outof(b, i < k ? [Math.sign(p[0] || 1) * r[0], p[1], p[2]] : [p[0], p[1], Math.sign(p[2] || 1) * r[2]]);
  }
  return [x, z];
}
/** How high above the floor the underside of a thing is. */
const heightAbove = (b: Block) => -into(b, [0, 0, 0])[1] - b.half[1];

/** The free spot on the floor that is nearest to where somebody wants to stand. */
export function free(place: Place, x: number, z: number, { wall = 0.45, shelf = 1.3, far = Infinity } = {}): [x: number, z: number] | undefined {
  const inside = (px: number, pz: number): [number, number] => [clamp(px, place.left + wall, place.right - wall), clamp(pz, shelf, place.back - wall)];
  const [x0, z0] = inside(x, z);
  if (isFree(place, x0, z0)) return [x0, z0];
  let best: [number, number] | undefined;
  let nearest = far;
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      const [px, pz] = inside(x0 + i * 0.1, z0 + j * 0.1);
      const d = Math.hypot(px - x0, pz - z0);
      if (d < nearest && isFree(place, px, pz)) [best, nearest] = [[px, pz], d];
    }
  return best;
}

/** Straight before a window, a doorway or a picture; not where you can't stand, or would have to turn too far. */
export function standBefore(place: Place, lens: Lens, sight: Sight): Pose | undefined {
  if (sight.yaw === undefined) return undefined;
  const d = (sight.wide * lens.aim) / ((sight.name === 'picture' ? 0.75 : 0.88) * Math.min(lens.width - lens.right, lens.height));
  const [x, z] = [sight.at[0] - Math.sin(sight.yaw) * d, sight.at[2] + Math.cos(sight.yaw) * d];
  const spot = free(place, x, z, { wall: 0.3, shelf: 0.9, far: 0.4 });
  if (!spot) return undefined;
  const yaw = Math.atan2(sight.at[0] - spot[0], spot[1] - sight.at[2]);
  if (Math.abs(yaw) > MOST || walled(place, [spot[0], EYE, spot[1]], sight.at)) return undefined;
  const far = Math.hypot(sight.at[0] - spot[0], sight.at[2] - spot[1]);
  const up = (sight.at[1] - EYE) / far;
  const rise = clamp(up, -LEVEL, LEVEL);
  return { x: spot[0], y: EYE, z: spot[1], yaw, pitch: level(Math.atan(up) - Math.atan(rise)), rise, f: lens.aim, far }; // what hangs high you look up to
}

/** On another spot on the floor. Before the shelves you stand straight before them; elsewhere you keep your eyes on the same thing. */
export function walkTo(place: Place, lens: Lens, from: Pose, x: number, z: number): Pose | undefined {
  const spot = free(place, x, z);
  if (!spot) return undefined;
  const at = looksAt(place, from, lens);
  if (spot[0] > 0 && spot[0] < place.width && onCase(place, at, 0.3)) {
    if (spot[1] > SHELVES * squareOn(place, lens).z) return squareOn(place, lens);
    const limits = shelfLimits(place, lens, spot[0], spot[1]);
    return shelfPose(place, lens, clamp(spot[0], ...limits.x), clamp(place.height / 2, ...limits.y), spot[1]);
  }
  return lookFrom(place, lens, { ...from, x: spot[0], y: EYE, z: spot[1], f: lens.aim }, at, GLANCE);
}

/** So far you look up or down at something you tap: the room stays a room. */
export const GLANCE = (12 * Math.PI) / 180;

/** The same spot, with a point in the middle of the picture as far as you turn, and no further up or down than that. */
export function lookFrom(place: Place, lens: Lens, from: Pose, at: Three, most = UP): Pose {
  const [dx, dz] = [at[0] - from.x, at[2] - from.z];
  const far = Math.max(0.3, Math.hypot(dx, dz));
  const up = (at[1] - from.y) / far;
  const rise = clamp(up, -LEVEL, LEVEL);
  const pitch = level(clamp(Math.atan(up) - Math.atan(rise), -Math.min(most, DOWN), Math.min(most, UP)));
  return aimed(place, facing(place, lens, { ...from, yaw: clamp(Math.atan2(dx, -dz), ...turnLimits(place, lens, from)), pitch, rise }), lens);
}

/** Nearer to a spot on a wall or a ceiling, as long as there is something to see from there. */
export function approach(place: Place, lens: Lens, from: Pose, at: Three): Pose | undefined {
  const long = Math.hypot(at[0] - from.x, at[2] - from.z);
  const go = (long - 1.4) / long;
  const spot = go > 0.1 && free(place, mix(from.x, at[0], go), mix(from.z, at[2], go), { wall: 0.6, shelf: 1.3, far: 0.5 });
  const to = spot && lookFrom(place, lens, { ...from, x: spot[0], y: EYE, z: spot[1], f: lens.aim }, at, GLANCE);
  return to && !bare(place, to, lens) ? to : undefined;
}

/** The spot to go by when a wall stands in the way: the nearest corner of it that is free. Undefined: there is no way; `true`: straight on. */
export function wayRound(place: Place, a: Pose, b: Pose): [x: number, z: number] | true | undefined {
  const walls = place.walls.filter((w) => heightAbove(w) < 1.9); // you walk under a lintel
  const clear = (via?: [number, number]) => {
    for (let n = 0; n <= 40; n++) {
      const s = n / 40;
      const p: Three = [mix(a.x, b.x, s) + bow(s) * (via ? via[0] - (a.x + b.x) / 2 : 0), 0, mix(a.z, b.z, s) + bow(s) * (via ? via[1] - (a.z + b.z) / 2 : 0)];
      if (p[0] < place.left + 0.1 || p[0] > place.right - 0.1 || p[2] > place.back - 0.05) return false;
      if (walls.some((w) => ((q, r) => Math.abs(q[0]) < r[0] && Math.abs(q[2]) < r[2])(into(w, p), grown(w, 0.1)))) return false;
    }
    return true;
  };
  if (clear()) return true;
  let best: [number, number] | undefined;
  let least = Infinity;
  for (const w of walls)
    for (const more of [0.25, 0.45, 0.7])
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const via = outof(w, [i * (w.half[0] + more), 0, j * (w.half[2] + more)]);
        const long = Math.hypot(via[0] - a.x, via[1] - a.z) + Math.hypot(b.x - via[0], b.z - via[1]);
        if (long < least && clear(via)) [best, least] = [via, long];
      }
  return best;
}
/** How much of a bend there is in a walk after a share of it. */
export const bow = (s: number) => 4 * s * (1 - s);

/** Nearly level is level. */
export const level = (pitch: number) => (Math.abs(pitch) < (5 * Math.PI) / 180 ? 0 : pitch);

// ------------------------------------------------------------------------- what is in the way

const into = ({ to: m }: Block, [x, y, z]: Three): Three => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
/** Its own coordinates in the room, seen from above. */
const outof = ({ to: m }: Block, [x, y, z]: Three): [number, number] => {
  const [dx, dy, dz] = [x - m[12], y - m[13], z - m[14]];
  return [m[0] * dx + m[1] * dy + m[2] * dz, m[8] * dx + m[9] * dy + m[10] * dz];
};
const grown = (b: Block, by: number): Three => [b.half[0] + by, b.half[1] + by, b.half[2] + by];

/** Where a line between two points goes into a box and out of it again, as shares of the line. */
function enters(b: Block, from: Three, to: Three, room: number): [number, number] | undefined {
  const [p, q, r] = [into(b, from), into(b, to), grown(b, room)];
  let [low, high] = [0, Infinity];
  for (const k of [0, 1, 2]) {
    const d = q[k] - p[k];
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p[k]) > r[k]) return undefined;
      continue;
    }
    const [u, v] = [(-r[k] - p[k]) / d, (r[k] - p[k]) / d];
    low = Math.max(low, Math.min(u, v));
    high = Math.min(high, Math.max(u, v));
  }
  return low <= high ? [low, high] : undefined;
}

/** The things that a line between two points goes through. */
export function between(place: Place, from: Three, to: Three, room = 0): Set<string> {
  const hit = new Set<string>();
  for (const b of place.blocks) if (!hit.has(b.group) && (enters(b, from, to, room)?.[0] ?? 2) <= 1) hit.add(b.group);
  return hit;
}

/** What steps aside for somebody who stands at the shelves: whatever they would stand in, and what stands before what they look at. */
export function aside(place: Place, lens: Lens, pose: Pose): Set<string> {
  if (!atShelf(place, lens, pose)) return new Set();
  const eye: Three = [pose.x, pose.y, pose.z];
  const away = between(place, eye, eye, 0.12);
  if (pose.z > AT_SHELF) return away;
  const [half, y] = [((lens.width - lens.right) / 2 / pose.f) * pose.z * 0.95, heightOf(pose)];
  for (const dx of [-half, -half / 2, 0, half / 2, half]) for (const dy of [-0.12, 0, 0.12]) for (const id of between(place, eye, [clamp(pose.x + dx, 0, place.width), Math.max(0.05, y + dy), 0])) away.add(id);
  return away;
}
