/** From the description of a room (see /twin) to the room as somebody stands in it (place.ts): only numbers, no names of rooms. */
import { Matrix4, Vector3 } from 'three';
import type { Unit } from '../data/types';
import type { Block, Corner, Place, Sight, Standing, Three } from './place';

/** What a description says that decides where you can stand and what is worth seeing. The rest of it is for others. */
export interface Plan {
  /** `ceiling`: its height at the left wall, and `slope` how much it drops per metre to the right. */
  box: { left: number; right: number; back: number; ceiling: number; slope: number };
  /** Holes in the walls: from where to where along it, and from what height to what height. */
  openings?: { id: string; in: 'left' | 'right' | 'back' | 'behind' | 'ceiling'; along: [number, number]; up: [number, number] }[];
  /** Pieces of wall that stand free, half walls, counters. */
  solids?: { id: string; x: [number, number]; y: [number, number]; z: [number, number] }[];
  beams?: { at: number[]; wide: number; deep: number };
  things?: PlanThing[];
  /** Kinds of things that a photo of the shelves shows, but that don't stand there: they stood before them, and have gone. */
  without?: string[];
  /** Where you can stand; `first` is where you come in, `first-wide` on a screen that is wider than high. One that `shows` things is where a tap on them takes you. */
  views?: Record<string, Standing>;
  /** A part of the house that is not for show. Seen from anywhere it begins at `past`, on the floor, and goes on to the right; `things` stand in it and are never drawn, though a lamp there gives its light. Through a gap in a wall it begins at `from`, until `post` hides it. */
  unseen?: { past: [x: number, z: number]; gaps?: { from: [x: number, z: number]; post: [x: number, z: number] }[]; things?: string[] };
}
export interface PlanThing {
  id: string;
  kind: string;
  at: Three;
  on?: string;
  turn?: number;
  scale?: number;
  size?: Three;
  light?: { at: Three };
}
/** The boxes that are roughly the shape of a kind of thing, in its own coordinates: from corner to corner. */
export type Boxes = (kind: string) => number[][] | undefined;

const HANGS = ['picture', 'framed-print', 'wide-print']; // things that are looked at like a window
const FLAT = 0.03; // you walk over it
const LARGE = 0.25; // from here a thing is worth turning to

const blockOf = (group: string, [x0, y0, z0, x1, y1, z1]: number[], at: Matrix4): Block => {
  const half: Three = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
  return { group, half, to: at.clone().multiply(new Matrix4().setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)).invert().elements };
};

/** Where a thing stands, and what it stands on at the very bottom: those go together. */
function standing(things: PlanThing[], { on, at, turn = 0, scale = 1, id }: PlanThing): { group: string; at: Matrix4 } {
  const here = new Matrix4().makeRotationY((turn * Math.PI) / 180).scale(new Vector3(scale, scale, scale)).setPosition(...at);
  const under = things.find((t) => t.id === on);
  if (!under) return { group: id, at: here };
  const { group, at: below } = standing(things, under);
  return { group, at: below.multiply(here) };
}

/** A room with a bookcase in it. All of it is in metres, from the front left foot of the bookcase. */
export function placeFrom({ box, openings = [], solids = [], beams, things = [], views, unseen }: Plan, boxesOf: Boxes, unit: Pick<Unit, 'width' | 'height' | 'depth' | 'outline'>): Place {
  const [width, height, wall] = [unit.width / 1000, unit.height / 1000, -unit.depth / 1000];
  const outline = (unit.outline ?? [[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]]).map(([x, y]): [number, number] => [x / 1000, height - y / 1000]);
  const top = (x: number) => box.ceiling - box.slope * (x - box.left);

  const known = things.map((t) => {
    const { size: [w, h, d] = [0, 0, 0] } = t;
    const boxes = boxesOf(t.kind) ?? (w ? [[-w / 2, 0, -d / 2, w / 2, h, d / 2]] : []);
    const ends = [0, 1, 2].map((k) => [Math.min(...boxes.map((b) => b[k])), Math.max(...boxes.map((b) => b[k + 3]))]);
    return { ...t, ...standing(things, t), boxes, ends, size: ends.map(([a, b]) => b - a) as Three };
  }).filter((t) => t.boxes.length);

  const lamps = things.flatMap((t) => (t.light ? [new Vector3(...t.light.at).applyMatrix4(standing(things, t).at).toArray() as Three] : []));

  const holes = openings.map(({ id, in: side, along, up }): Sight => {
    const [mid, high] = [(along[0] + along[1]) / 2, (up[0] + up[1]) / 2];
    const at: Record<typeof side, Three> = { left: [box.left, high, mid], right: [box.right, high, mid], back: [mid, high, wall], behind: [mid, high, box.back], ceiling: [mid, top(mid), high] };
    const yaw = { left: -Math.PI / 2, right: Math.PI / 2, back: 0, behind: Math.PI, ceiling: undefined }[side];
    return { id, name: up[0] < 0.1 && side !== 'ceiling' ? 'doorway' : 'window', at: at[side], wide: along[1] - along[0], high: up[1] - up[0], yaw };
  });
  const middleOf = ({ at, ends }: (typeof known)[number]) => new Vector3(...(ends.map(([a, b]) => (a + b) / 2) as Three)).applyMatrix4(at).toArray() as Three;
  const pictures = known.filter((t) => HANGS.includes(t.kind)).map((t): Sight => ({ id: t.id, name: 'picture', at: middleOf(t), wide: t.size[0], high: t.size[1], yaw: (-(t.turn ?? 0) * Math.PI) / 180 }));
  const sights = [...holes, ...pictures];

  const worth = [...lamps, ...known.filter((t) => t.size[1] > FLAT && Math.max(...t.size) >= LARGE).map(middleOf)];
  const tilted = new Matrix4().makeRotationZ(-Math.atan(box.slope));
  const long = Math.hypot(1, box.slope) * (box.right - box.left);
  return {
    width, height, outline, wall, sights,
    left: box.left, right: box.right, back: box.back,
    ceiling: top(0), slope: box.slope,
    blocks: [
      ...known.filter((t) => t.size[1] > FLAT).flatMap((t) => t.boxes.map((b) => blockOf(t.group, b, t.at))),
      ...(beams?.at ?? []).map((z, n) => blockOf(`beam-${n}`, [0, -beams!.deep, -beams!.wide / 2, long, 0, beams!.wide / 2], tilted.clone().setPosition(box.left, box.ceiling, z))),
    ],
    walls: solids.map((s) => blockOf(s.id, [s.x[0], s.y[0], s.z[0], s.x[1], s.y[1], s.z[1]], new Matrix4())),
    marks: marksOf(outline, sights, worth),
    things: worth,
    corners: Object.entries(views ?? {}).flatMap(([id, v]): Corner[] => (v.shows ? [{ ...v, id, shows: v.shows }] : [])),
    first: views?.first,
    wide: views?.['first-wide'],
    ...(unseen && { past: unseen.past, gaps: unseen.gaps }),
  };
}

/** What there is to look at besides walls: some spots on the bookcase, along what opens or hangs, and the middle of the things. */
export function marksOf(outline: [number, number][], sights: Sight[], things: Three[]): Three[] {
  const [w, h] = [Math.max(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[1]))];
  const case_ = [0.15, 0.5, 0.85].flatMap((i) => [0.2, 0.5].map((j): Three => [i * w, j * h, 0]));
  const seen = sights.flatMap(({ at: [x, y, z], wide, yaw = 0 }) => [-0.3, 0, 0.3].map((s): Three => [x + s * wide * Math.cos(yaw), y, z + s * wide * Math.sin(yaw)]));
  return [...case_, ...seen, ...things];
}
