/**
 * The bookcase as the thing it is, in two halves that can turn: its boards, its back and sides, and a block for every book
 * in it. Made from its measurements, so it fits what the kept picture shows of it.
 */
import { BufferAttribute, BufferGeometry, Color, Quaternion, Vector3 } from 'three';
import type { Id, Unit } from '../data/types';
import { spacesOf, type Pose as Standing, type Solid } from '../twin/arrange';
import { carcassOf } from '../twin/carcass';
import { quatOf } from './turn';

/** Triangles: where each corner is, which way it faces, its own colour, and how much light gets there. */
export class Faces {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly tint: number[] = [];
  /** How far it falls when what it lay on has gone, and when. */
  readonly fall: number[] = [];
  /** Which corners wait for which books. */
  readonly waits: { from: number; to: number; on: Id[] }[] = [];

  corner(p: number[], n: number[], [r, g, b]: number[], light: number) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0], n[1], n[2]);
    this.tint.push(r, g, b, light);
    this.fall.push(0, 1e3);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('tint', new BufferAttribute(new Float32Array(this.tint), 4));
    g.setAttribute('fall', new BufferAttribute(new Float32Array(this.fall), 2));
    return g;
  }
}

const linear = (colour: string) => new Color(colour).toArray(); // three keeps colours linear
const PAPER = [0.5, 0.44, 0.34];
const DARK = 0.1; // of the light in front, at the back of a shelf
const lightAt = (z: number, deep: number) => DARK + (1 - DARK) * Math.exp((3.2 * Math.min(0, z)) / deep);

/** What is on one side of an upright line, of a row of corners that go round. Each corner is a list of numbers, x first. */
export function upTo(ring: number[][], at: number, left: boolean): number[][] {
  const inside = (c: number[]) => (left ? c[0] <= at : c[0] >= at);
  return ring.flatMap((a, n) => {
    const b = ring[(n + 1) % ring.length];
    const out = inside(a) ? [a] : [];
    if (inside(a) !== inside(b) && Math.abs(b[0] - a[0]) > 1e-9) {
      const t = (at - a[0]) / (b[0] - a[0]);
      out.push(a.map((v, i) => v + (b[i] - v) * t));
    }
    return out;
  });
}

type Stands = Map<Id, { solid: Solid; pose: Standing }>;

/** What a book takes up from the front. */
function spanOf({ solid, pose }: { solid: Solid; pose: Standing }) {
  const [t, h] = [pose.yaw < -1 ? solid.size[2] : (pose.thick ?? solid.size[0]), solid.size[1]];
  const [c, s] = [Math.abs(Math.cos(pose.roll)), Math.abs(Math.sin(pose.roll))];
  const [w, tall] = [(t * c + h * s) / 2, (t * s + h * c) / 2];
  const x = pose.yaw < -1 ? pose.x + t / 2 : pose.x;
  return { left: x - w, right: x + w, low: pose.y - tall, high: pose.y + tall };
}

/** Who loses what they lie on when these go: how far down it is to the next thing, and who has to have left. */
export function fallsOf(stands: Stands, floors: { left: number; right: number; floor: number; tallest: number }[], gone: Set<Id>): Map<Id, { far: number; on: Id[] }> {
  const falls = new Map<Id, { far: number; on: Id[] }>();
  const all = [...stands].map(([id, it]) => ({ id, ...spanOf(it), now: 0 })).sort((a, b) => a.low - b.low);
  for (const me of all) me.now = me.high;
  all.forEach((me, n) => {
    if (gone.has(me.id)) return;
    const wide = me.right - me.left;
    const under = all.slice(0, n).filter((o) => o.high < me.low + 0.012 && Math.min(o.right, me.right) - Math.max(o.left, me.left) > wide * 0.2);
    const floor = floors.find((f) => (me.left + me.right) / 2 > f.left && (me.left + me.right) / 2 < f.right && me.low > f.floor - 0.03 && me.low < f.tallest);
    if (!floor) return;
    const here = under.filter((o) => o.high > floor.floor);
    const lay = here.filter((o) => gone.has(o.id) || falls.has(o.id));
    const rests = Math.max(floor.floor, ...here.filter((o) => !gone.has(o.id)).map((o) => o.now));
    const far = me.low - rests;
    if (!lay.length || far < 0.006) return;
    me.now = me.high - far;
    falls.set(me.id, { far, on: [...new Set(lay.flatMap((o) => (gone.has(o.id) ? [o.id] : falls.get(o.id)!.on)))] });
  });
  return falls;
}

function block(into: Faces, { solid, pose }: { solid: Solid; pose: Standing }, deep: number) {
  const q = quatOf([0, 0, pose.roll]).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), pose.yaw));
  const [t, h, d] = [pose.thick ?? solid.size[0], solid.size[1], Math.min(solid.size[2], deep - 0.03)];
  const cloth = linear(solid.colour);
  const at = (x: number, y: number, z: number) => new Vector3(x * t, y * h, z * d).applyQuaternion(q).add(new Vector3(pose.x, pose.y, pose.z)).toArray();
  const face = (corners: [number, number, number][], n: [number, number, number], colour: number[]) => {
    const facing = new Vector3(...n).applyQuaternion(q).toArray();
    const c = corners.map(([x, y, z]) => at(x, y, z));
    for (const i of [0, 1, 2, 0, 2, 3]) into.corner(c[i], facing, colour, lightAt(c[i][2], deep));
  };
  const s = 0.5;
  face([[-s, -s, 0], [s, -s, 0], [s, s, 0], [-s, s, 0]], [0, 0, 1], cloth);
  for (const x of [-s, s]) face([[x, -s, 0], [x, s, 0], [x, s, -1], [x, -s, -1]], [Math.sign(x), 0, 0], cloth);
  for (const y of [-s, s]) face([[-s, y, 0], [s, y, 0], [s, y, -1], [-s, y, -1]], [0, Math.sign(y), 0], PAPER);
}

/** `gone`: the books that leave. They are not in it, but they did stand before what is behind them, so they come apart. */
export function halvesOf(unit: Unit, stands: Stands, seam: number, gone: Set<Id>): { left: Faces; right: Faces; gone: Faces } {
  const halves = { left: new Faces(), right: new Faces(), gone: new Faces() };
  const deep = unit.depth / 1000;
  const wood = linear(unit.appearance?.board_colour ?? '#6b4a30');
  const { position, normal } = carcassOf(unit);
  for (let n = 0; n < position.length; n += 9) {
    const facing = normal.slice(n, n + 3);
    const ring = [0, 3, 6].map((i) => position.slice(n + i, n + i + 3));
    for (const left of [true, false]) {
      const part = upTo(ring, seam, left);
      for (let i = 1; i + 1 < part.length; i++) for (const c of [part[0], part[i], part[i + 1]]) halves[left ? 'left' : 'right'].corner(c, facing, wood, lightAt(c[2], deep));
    }
  }
  // Where the two halves meet each has a side of its own.
  const xs = (unit.outline ?? [[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]]).map(([x, y]) => [x / 1000, (unit.height - y) / 1000]);
  const heights = upTo(xs, seam, true).filter(([x]) => Math.abs(x - seam) < 1e-6).map(([, y]) => y);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  if (high > low) {
    const side = [[seam, low, 0], [seam, high, 0], [seam, high, -deep], [seam, low, -deep]];
    for (const left of [true, false]) for (const i of [0, 1, 2, 0, 2, 3]) halves[left ? 'left' : 'right'].corner(side[i], [left ? 1 : -1, 0, 0], wood, 0.7);
  }
  const falls = fallsOf(stands, spacesOf(unit), gone);
  for (const [id, it] of stands) {
    const half = gone.has(id) ? halves.gone : it.pose.x <= seam ? halves.left : halves.right;
    const from = half.fall.length / 2;
    block(half, it, deep);
    const fall = falls.get(id);
    if (!fall) continue;
    const to = half.fall.length / 2;
    for (let n = from; n < to; n++) half.fall[n * 2] = fall.far;
    half.waits.push({ from, to, on: fall.on });
  }
  return halves;
}
