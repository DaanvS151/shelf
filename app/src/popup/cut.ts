/** Shapes cut out of paper: from outlines to something with a front, a back and an edge. */
import { ExtrudeGeometry, Path, Shape } from 'three';

/** x to the right and y up, closed by itself. */
export type Ring = readonly (readonly [number, number])[];
export interface Outline {
  ring: Ring;
  holes?: readonly Ring[];
}

export const THICK = 0.007;
/** Both halves go this far over the crease, or a dark line runs through everything that stands in the middle. */
const OVERLAP = 0.0016;

/** Corners of triangles: x y z and the direction they face, six numbers each. */
export interface Halves {
  left: number[];
  right: number[];
}

/**
 * One sheet of paper with these shapes, in two halves where it goes over the crease (x = 0): each half turns
 * with its own page. `over`: how much further than the crease each half goes, for a sheet that stands out from its fold.
 */
export function cut(outlines: readonly Outline[], thick = THICK, over = 0): Halves {
  const lap = OVERLAP + over;
  const shapes = outlines.map(({ ring, holes = [] }) => {
    const shape = new Shape();
    ring.forEach(([x, y], n) => (n ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    for (const hole of holes) {
      const path = new Path();
      hole.forEach(([x, y], n) => (n ? path.lineTo(x, y) : path.moveTo(x, y)));
      shape.holes.push(path);
    }
    return shape;
  });
  const solid = new ExtrudeGeometry(shapes, { depth: thick, bevelEnabled: false, curveSegments: 1 });
  const [at, normal] = [solid.getAttribute('position'), solid.getAttribute('normal')];
  const halves: Halves = { left: [], right: [] };
  type Corner = number[]; // x y z nx ny nz
  const corner = (n: number): Corner => [at.getX(n), at.getY(n), at.getZ(n), normal.getX(n), normal.getY(n), normal.getZ(n)];
  const part = (corners: Corner[], side: 1 | -1): Corner[] =>
    corners.flatMap((a, n) => {
      const b = corners[(n + 1) % corners.length];
      const [ina, inb] = [a[0] * side >= -lap, b[0] * side >= -lap];
      const kept = ina ? [a] : [];
      if (ina !== inb) {
        const t = (a[0] + lap * side) / (a[0] - b[0]);
        kept.push(a.map((v, i) => v + (b[i] - v) * t));
      }
      return kept;
    });
  for (let n = 0; n < at.count; n += 3) {
    const three = [corner(n), corner(n + 1), corner(n + 2)];
    for (const [name, side] of [['left', -1], ['right', 1]] as const) {
      const kept = three.every((c) => c[0] * side >= -lap) ? three : three.some((c) => c[0] * side > 1e-6 - over) ? part(three, side) : [];
      for (let k = 2; k < kept.length; k++) halves[name].push(...kept[0], ...kept[k - 1], ...kept[k]);
    }
  }
  solid.dispose();
  return halves;
}
