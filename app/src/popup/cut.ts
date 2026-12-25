/** Shapes cut out of paper: from outlines to something with a front, a back and an edge. */
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape } from 'three';

/** x to the right and y up, closed by itself. */
export type Ring = readonly (readonly [number, number])[];
export interface Outline {
  ring: Ring;
  holes?: readonly Ring[];
}

export const THICK = 0.007;

export interface Halves {
  left?: BufferGeometry;
  right?: BufferGeometry;
}

/**
 * One sheet of paper with these shapes, in two halves where it goes over the crease (x = 0): each half turns
 * with its own page. The numbers per corner: 1 on what was cut (the pale edge of the paper), 0 on its face.
 */
export function cut(outlines: readonly Outline[], thick = THICK): Halves {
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
  const halves: Record<'left' | 'right', number[]> = { left: [], right: [] };
  type Corner = number[]; // x y z nx ny nz
  const corner = (n: number): Corner => [at.getX(n), at.getY(n), at.getZ(n), normal.getX(n), normal.getY(n), normal.getZ(n)];
  const part = (corners: Corner[], side: 1 | -1): Corner[] =>
    corners.flatMap((a, n) => {
      const b = corners[(n + 1) % corners.length];
      const [ina, inb] = [a[0] * side >= 0, b[0] * side >= 0];
      const kept = ina ? [a] : [];
      if (ina !== inb) {
        const t = a[0] / (a[0] - b[0]);
        kept.push(a.map((v, i) => (i ? v + (b[i] - v) * t : 0)));
      }
      return kept;
    });
  for (let n = 0; n < at.count; n += 3) {
    const three = [corner(n), corner(n + 1), corner(n + 2)];
    for (const [name, side] of [['left', -1], ['right', 1]] as const) {
      const kept = three.every((c) => c[0] * side >= 0) ? three : three.some((c) => c[0] * side > 1e-6) ? part(three, side) : [];
      for (let k = 2; k < kept.length; k++) halves[name].push(...kept[0], ...kept[k - 1], ...kept[k]);
    }
  }
  solid.dispose();
  const geometry = (all: number[]) => {
    if (!all.length) return undefined;
    const g = new BufferGeometry();
    const count = all.length / 6;
    const [position, normals, uv] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2)];
    for (let n = 0; n < count; n++) {
      position.set(all.slice(n * 6, n * 6 + 3), n * 3);
      normals.set(all.slice(n * 6 + 3, n * 6 + 6), n * 3);
      uv.set([all[n * 6], all[n * 6 + 1]], n * 2);
    }
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    return g;
  };
  return { left: geometry(halves.left), right: geometry(halves.right) };
}
