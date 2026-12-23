/**
 * What a source of light does to a room, when nobody has baked it: a lamp that has just been moved,
 * or a whole room that is new. The light that comes straight from it, and one even share of what
 * the walls throw back. Simpler than a bake, but everywhere and at once.
 */
import { Vector3 } from 'three';
import type { Opening } from './hours';
import { deepOf, SIDES, type Grid, type Three } from './probes';
import type { Bounds } from './room';

/** A flat thing or a small ball that shines. */
export interface Shine {
  at: Vector3;
  /** The way it faces; a lamp shines all round. */
  faces?: Vector3;
  colour: Three;
  /** In watts, as Blender counts them. */
  watts: number;
}

const THROWN = 0.42; // the share of light that walls, floor and ceiling of a home give back
const SMALL = 0.03; // square metres: right beside a lamp it doesn't become endless

export const lamp = (at: Vector3, { colour, watts }: { colour: Three; watts: number }): Shine => ({ at, colour, watts });

/** Daylight through the window; `sky` is how strong Blender has it. */
export function skyIn({ at, across, up, sky = 60 }: Opening): Shine {
  const [a, b] = [new Vector3(...across), new Vector3(...up)];
  return { at: new Vector3(...at).addScaledVector(a, 0.5).addScaledVector(b, 0.5), faces: a.clone().cross(b).normalize(), colour: [0.8, 0.91, 1], watts: sky };
}

/** The patch that the sun lights up, as a lamp: it throws back what falls on it. */
export function patch(opening: Opening, landed: Vector3): Shine {
  const { at, faces } = skyIn(opening);
  const way = at.clone().sub(landed).normalize();
  const through = Math.abs(way.dot(faces!)) * new Vector3(...opening.across).cross(new Vector3(...opening.up)).length();
  // White sunlight of strength pi; the wood and stone it falls on are a little warm.
  return { at: landed, faces: landed.y < 0.01 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1), colour: [0.4, 0.35, 0.28], watts: Math.PI * through };
}

/** The light of it at every point of the grid. */
export function estimate(grid: Grid, { left, right, back, ceiling }: Bounds, { at, faces, colour, watts }: Shine): Float32Array {
  const [nx, ny, nz] = grid.size;
  const out = new Float32Array(nx * ny * nz * 18);
  const skin = 2 * ((right - left) * back + (right - left) * ceiling + back * ceiling);
  const even = ((watts / skin) * (THROWN / (1 - THROWN))) / Math.PI;
  const ray = new Vector3();
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        ray.set(grid.low[0] + ((grid.high[0] - grid.low[0]) * x) / (nx - 1), grid.low[1] + ((grid.high[1] - grid.low[1]) * y) / (ny - 1), deepOf(grid, z));
        const inside = Math.min(1, Math.exp(ray.z * 5)); // in a bookcase it gets darker
        ray.sub(at).negate();
        const far = ray.lengthSq() + SMALL;
        ray.normalize();
        const straight = faces ? (watts * Math.max(-ray.dot(faces), 0)) / (Math.PI ** 2 * far) : watts / (4 * Math.PI ** 2 * far);
        SIDES.forEach((side, k) => {
          const light = (straight * Math.max(ray.x * side[0] + ray.y * side[1] + ray.z * side[2], 0) + even) * inside;
          const i = (((k * nz + z) * ny + y) * nx + x) * 3;
          for (let c = 0; c < 3; c++) out[i + c] = light * colour[c];
        });
      }
  return out;
}

/** Points for a room that has no bake. */
export const gridOf = ({ left, right, back, ceiling }: Bounds): Grid => ({ size: [16, 16, 6], low: [left + 0.05, 0.05], high: [right - 0.05, ceiling - 0.05], deep: [-0.2, 0.3, Math.log2((back + 0.2) / 0.3 + 1) / 5] });
