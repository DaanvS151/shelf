/** The bookcase in the house that the books leave from: its kept picture, and from where that was seen. */
import type { Library } from '../data/library';
import type { Id, Unit } from '../data/types';
import { asItIs, solidsOf, spacesOf, type Pose as Standing, type Solid } from '../twin/arrange';
import { paintSpine } from '../twin/books';
import type { Time } from '../twin/light';
import { SPINES, seenFrom, type Three } from '../twin/place';
import { fit, seenIn, STILL, stillOf, type Seen } from '../lib/view';

/** Where somebody stands, in metres from the front left foot of the bookcase, and which way they look: level. */
export interface Eye {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const KEYS = ['x', 'y', 'z', 'yaw'] as const;

/**
 * From where a bookcase looks like this. The picture says only how far it reaches to each side; there can be two such
 * places, one to each side of it, so whoever knows something more gives a `hint`.
 */
export function eyeFrom(seen: Seen, outline: [number, number][], hint?: { x: number; z: number; yaw: number }): Eye {
  const [w, h] = [Math.max(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[1]))];
  const goal = [seen.left, seen.right, seen.low, seen.high];
  const off = (e: Eye) => {
    const s = seenFrom({ outline }, e);
    return [s.left - goal[0], s.right - goal[1], s.low - goal[2], s.high - goal[3]];
  };
  const size = (r: number[]) => Math.hypot(...r);
  const far = h / Math.max(0.05, seen.high - seen.low);
  const yaws = hint ? [hint.yaw] : [0, -0.35, 0.35, -0.8, 0.8];
  let best: Eye = { x: w / 2, y: 1.5, z: far, yaw: 0 };
  let least = Infinity;
  for (const yaw of yaws) {
    let at: Eye = { x: hint?.x ?? w / 2 - Math.tan(yaw) * far, y: 1.5, z: hint?.z ?? far, yaw };
    let miss = off(at);
    for (let n = 0, soft = 1e-3; n < 60 && size(miss) > 1e-6; n++) {
      // Newton's way in four numbers, more careful when a step didn't help.
      const slopes = KEYS.map((k) => {
        const next = off({ ...at, [k]: at[k] + 1e-5 });
        return next.map((v, i) => (v - miss[i]) / 1e-5);
      });
      const A = KEYS.map((_, i) => KEYS.map((_, j) => slopes[i].reduce((sum, v, k) => sum + v * slopes[j][k], 0) * (i === j ? 1 + soft : 1) + (i === j ? 1e-9 : 0)));
      const b = slopes.map((s) => -s.reduce((sum, v, k) => sum + v * miss[k], 0));
      const step = solve(A, b);
      const next: Eye = { x: at.x + step[0], y: at.y + step[1], z: Math.max(0.3, at.z + step[2]), yaw: at.yaw + step[3] };
      const missed = off(next);
      if (size(missed) < size(miss)) [at, miss, soft] = [next, missed, soft / 4];
      else soft = Math.min(1e6, soft * 8 + 1e-6);
    }
    // Of two places that fit, the one that is less far to the side.
    const worth = size(miss) * 200 + (hint ? 0 : Math.abs(at.yaw) * 0.1);
    if (worth < least) [best, least] = [at, worth];
  }
  return best;
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    const p = M.slice(i).reduce((best, row, k) => (Math.abs(row[i]) > Math.abs(M[best][i]) ? k + i : best), i);
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) {
      const f = M[k][i] / (M[i][i] || 1e-12);
      for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
    }
  }
  const x = Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (M[i][n] - M[i].slice(i + 1, n).reduce((sum, v, k) => sum + v * x[i + 1 + k], 0)) / (M[i][i] || 1e-12);
  return x;
}

/** How the kept picture lies on the screen: pixels for a slope of 1, and where straight ahead is. */
export interface Lay {
  f: number;
  cx: number;
  cy: number;
}

const TOP = 64; // px, what lies over the bookcase
const FOOT = 74;

/** The bookcase as large as fits between what lies over it, and in the middle, but never an edge of the picture beside it. */
export function layOn(seen: Seen, width: number, height: number, top = TOP, bottom = FOOT): Lay {
  const side = 6;
  const f = Math.max(Math.min((width - 2 * side) / (seen.right - seen.left), (height - top - bottom) / (seen.high - seen.low)), (width / STILL.width) * fit(seen, STILL));
  const k = f / fit(seen, STILL);
  const reach = (STILL.width * k) / 2;
  const cx = Math.min(reach, Math.max(width - reach, width / 2 - (f * (seen.left + seen.right)) / 2));
  return { f, cx, cy: (height + top - bottom) / 2 + (f * (seen.low + seen.high)) / 2 };
}

/** The same picture as an element of the page: where it is and how large. */
export function pictureOn(seen: Seen, { f, cx, cy }: Lay) {
  const k = f / fit(seen, STILL);
  const middle = (STILL.height + STILL.top - STILL.bottom) / 2;
  const level = cy - (f * (seen.low + seen.high)) / 2;
  return { left: cx - (STILL.width * k) / 2, top: level - middle * k, width: STILL.width * k, height: STILL.height * k };
}

export interface Home {
  unit: Unit;
  seen: Seen;
  /** The kept picture, if there is a good one. */
  still?: string;
  outline: [number, number][];
  stands: ReturnType<typeof standing>;
}

export const outlineOf = (unit: Pick<Unit, 'width' | 'height' | 'outline'>) =>
  (unit.outline ?? [[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]]).map(([x, y]): [number, number] => [x / 1000, (unit.height - y) / 1000]);

/** The bookcase that most of these books stand in, as we have it on a picture. */
export function homeOf(library: Library, shelves: (Id | undefined)[], time: Time): Home | undefined {
  const many = new Map<Unit, number>();
  for (const shelf of shelves) {
    const unit = shelf && library.shelves.get(shelf)?.unit;
    if (unit) many.set(unit, (many.get(unit) ?? 0) + 1);
  }
  const [unit] = [...many].sort((a, b) => Number(Boolean(stillOf(b[0], time))) - Number(Boolean(stillOf(a[0], time))) || b[1] - a[1])[0] ?? [];
  if (!unit) return undefined;
  const still = stillOf(unit, time);
  const outline = outlineOf(unit);
  // Without a picture it is drawn from straight before it.
  const seen = still ? seenIn(unit, time) : seenFrom({ outline }, before(unit));
  return { unit, seen, still, outline, stands: standing(library, unit) };
}

export const before = (unit: Unit): Eye => ({ x: unit.width / 2000, y: unit.height / 2000, z: Math.max(unit.width, unit.height) / 700, yaw: 0 });

/** Where every book of a bookcase stands: the middle of its spine, and how it is turned. */
export function standing(library: Library, unit: Unit): Map<Id, { solid: Solid; pose: Standing }> {
  const solids = solidsOf(library, unit);
  const { poses } = asItIs(solids, unit);
  return new Map(solids.flatMap((solid) => (poses.has(solid.id) ? [[solid.id, { solid, pose: poses.get(solid.id)! }] as const] : [])));
}

/** Where a bookcase is divided from its foot to its top: there it can open. Metres from its left side. */
export function postsOf(unit: Unit): number[] {
  const spaces = spacesOf(unit);
  const ends = [...new Set(spaces.map((s) => Math.round(s.right * 100) / 100))];
  // The middle of the board between what ends there and what begins.
  return ends
    .filter((x) => spaces.every((s) => s.right <= x + 0.03 || s.left >= x - 0.03) && spaces.some((s) => s.left >= x - 0.03))
    .map((x) => (x + Math.min(...spaces.flatMap((s) => (s.left >= x - 0.03 ? [s.left] : [])))) / 2);
}

/** A bookcase that has no picture yet, drawn from straight before it: its boards, and its books in their colours. */
export function drawn(unit: Unit, seen: Seen, stands: ReturnType<typeof standing>): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: STILL.width, height: STILL.height });
  const draw = canvas.getContext('2d')!;
  const eye = before(unit);
  const k = fit(seen, STILL) / eye.z;
  const middle = (STILL.height + STILL.top - STILL.bottom) / 2 + (fit(seen, STILL) * (seen.low + seen.high)) / 2;
  const [x, y] = [(v: number) => STILL.width / 2 + (v - eye.x) * k, (v: number) => middle - (v - eye.y) * k];
  const wall = draw.createLinearGradient(0, 0, 0, STILL.height);
  wall.addColorStop(0, '#3b332b');
  wall.addColorStop(1, '#241e19');
  draw.fillStyle = wall;
  draw.fillRect(0, 0, STILL.width, STILL.height);
  const shape = (points: [number, number][]) => {
    draw.beginPath();
    points.forEach(([a, b]) => draw.lineTo(x(a), y(b)));
    draw.closePath();
    draw.fill();
  };
  draw.fillStyle = '#5d4632';
  shape(outlineOf(unit));
  draw.fillStyle = '#1d1611';
  for (const s of spacesOf(unit)) shape([[s.left, s.floor], [s.left, s.roof(s.left + 0.01)], [s.right, s.roof(s.right - 0.01)], [s.right, s.floor]]);
  for (const { solid, pose } of stands.values()) {
    const [t, h] = [(pose.yaw < -1 ? solid.size[2] : solid.size[0]) * k, solid.size[1] * k];
    draw.save();
    draw.translate(x(pose.x), y(pose.y));
    draw.rotate(-pose.roll);
    paintSpine(draw, -t / 2, -h / 2, t, h, solid.colour, '');
    draw.restore();
  }
  return canvas;
}

/** What the description of a room says of where you stand in it. */
interface Told {
  views?: Record<string, { eye: Three; look: Three }>;
  box?: { left: number; right: number; back: number; ceiling: number; slope: number };
}
export type Walls = NonNullable<Told['box']>;

export async function toldOf(scene: string | undefined, signal: AbortSignal): Promise<{ hint?: { x: number; z: number; yaw: number }; walls?: Walls }> {
  if (!scene) return {};
  const answer = await fetch(`${import.meta.env.BASE_URL}rooms/${scene}/room.json`, { signal });
  if (!answer.ok) return {};
  const { views, box } = (await answer.json()) as Told;
  const first = views?.first;
  return { walls: box, hint: first && { x: first.eye[0], z: first.eye[2], yaw: Math.atan2(first.look[0] - first.eye[0], first.eye[2] - first.look[2]) } };
}

export { SPINES };
