/** Shapes to carve with: a rounded skin, a limb that tapers, and a line through points. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { clamp } from '../kit';

/** A smooth line through these points; level before the first and after the last. */
export function through(points: readonly (readonly [at: number, value: number])[]): (at: number) => number {
  const slope = points.map((_, n) => {
    const [a, b] = [points[Math.max(0, n - 1)], points[Math.min(points.length - 1, n + 1)]];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  return (at) => {
    let n = 0;
    while (n < points.length - 2 && points[n + 1][0] < at) n++;
    const [[x0, y0], [x1, y1]] = [points[n], points[n + 1]];
    const far = x1 - x0;
    const t = clamp((at - x0) / far);
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * far * slope[n] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * far * slope[n + 1];
  };
}

/**
 * A skin over a grid: `at` gives the point for u and v from 0 to 1. Seen from the side where u runs
 * to the right and v runs up, that is the outside.
 */
export function skin(wide: number, tall: number, at: (u: number, v: number, out: Vector3) => Vector3): BufferGeometry {
  const count = (wide + 1) * (tall + 1);
  const [position, normal, uv] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2)];
  const index: number[] = [];
  const [p, a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const near = 1e-3;
  for (let j = 0, n = 0; j <= tall; j++) {
    for (let i = 0; i <= wide; i++, n++) {
      const [u, v] = [i / wide, j / tall];
      at(u, v, p).toArray(position, n * 3);
      // The slope just inside the edge, so the poles have one too.
      const [us, vs] = [clamp(u, near * 2, 1 - near * 2), clamp(v, near * 2, 1 - near * 2)];
      at(us + near, vs, a).sub(at(us - near, vs, b));
      at(us, vs + near, c).sub(at(us, vs - near, d));
      a.cross(c).normalize().toArray(normal, n * 3);
      uv.set([u, v], n * 2);
      if (i && j) index.push(n - wide - 2, n - wide - 1, n, n - wide - 2, n, n - 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** A toe, a claw, a beak: round, along these points, each with its own thickness. */
export function limb(points: readonly (readonly [x: number, y: number, z: number, thick: number])[], sides = 8, rings = points.length * 2, flat = 1): BufferGeometry {
  const line = [0, 1, 2, 3].map((k) => through(points.map((p, n) => [n / (points.length - 1), p[k]])));
  const [here, ahead, side, up] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  return skin(sides, rings, (u, v, out) => {
    here.set(line[0](v), line[1](v), line[2](v));
    const w = Math.min(v, 0.98);
    ahead.set(line[0](w + 0.02) - line[0](w), line[1](w + 0.02) - line[1](w), line[2](w + 0.02) - line[2](w)).normalize();
    side.set(ahead.z, 0, -ahead.x);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    up.crossVectors(ahead, side);
    const [turn, r] = [u * Math.PI * 2, Math.max(1e-5, line[3](v))];
    return out.copy(here).addScaledVector(side, Math.cos(turn) * r).addScaledVector(up, Math.sin(turn) * r * flat);
  });
}
