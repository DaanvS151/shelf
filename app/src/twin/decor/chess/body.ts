/** Shapes made of corners in rows and columns, and several of them put together as one piece of wood. */
import { BufferAttribute, BufferGeometry, Matrix3, Vector3, type Color, type Matrix4 } from 'three';
import { shaded, type Shade } from '../kit';

export const WOOD: Shade = [1, 1, 1];

/** Corners, and the faces between them: all for close by, and a few of them for from afar. */
export interface Part {
  corners: BufferGeometry;
  all: number[];
  few: number[];
}

/** The faces between these rows and columns. `turn` says where a face is folded the other way. */
export function faces(rows: number[], columns: number[], corner: (row: number, column: number) => number, turn?: (column: number) => boolean): number[] {
  const index: number[] = [];
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j + 1 < columns.length; j++) {
      const [a, b] = [corner(rows[i], columns[j]), corner(rows[i], columns[j + 1])];
      const [c, d] = [corner(rows[i + 1], columns[j]), corner(rows[i + 1], columns[j + 1])];
      if (turn?.(columns[j])) index.push(a, b, d, a, d, c);
      else index.push(a, b, c, b, d, c);
    }
  return index;
}

export const upTo = (count: number, step = 1) => Array.from({ length: Math.floor(count / step) + 1 }, (_, n) => n * step);

/** A shape from loose corners. Faces that share a corner run on smoothly there. */
export function body(position: number[], all: number[], few: number[], open: number | number[], tint: Shade = WOOD): Part {
  const corners = new BufferGeometry();
  corners.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  corners.setIndex(all);
  corners.computeVertexNormals();
  let n = 0;
  return { corners: shaded(corners, () => [tint, typeof open === 'number' ? open : open[n++]]), all, few };
}

/** The same piece twice, from the same corners: with all of its faces, and with few. */
export type Piece = Record<'near' | 'far', BufferGeometry>;

/**
 * Millimetres in, metres out, for close by and for from afar. The grain runs up through all parts, in rings
 * round the heart of a tree that stood just beside the piece.
 */
export function joined(parts: Part[]): Piece {
  const count = parts.reduce((sum, { corners }) => sum + corners.getAttribute('position').count, 0);
  const [position, normal, color, uv] = [3, 3, 4, 2].map((size) => new BufferAttribute(new Float32Array(count * size), size));
  const [all, few]: number[][] = [[], []];
  let first = 0;
  for (const part of parts) {
    const from = part.corners.getAttribute('position');
    for (let i = 0; i < from.count; i++) {
      const [x, y, z] = [from.getX(i), from.getY(i), from.getZ(i)];
      position.setXYZ(first + i, x * 0.001, y * 0.001, z * 0.001);
      uv.setXY(first + i, Math.sqrt((x + 27) ** 2 + (z + 19) ** 2) / 36, y / 96);
    }
    normal.array.set(part.corners.getAttribute('normal').array, first * 3);
    color.array.set(part.corners.getAttribute('color').array, first * 4);
    for (const i of part.all) all.push(first + i);
    for (const i of part.few) few.push(first + i);
    first += from.count;
  }
  const made = (index: number[]) => {
    const geometry = new BufferGeometry();
    for (const [name, attribute] of Object.entries({ position, normal, color, uv })) geometry.setAttribute(name, attribute);
    geometry.setIndex(index);
    return geometry;
  };
  return { near: made(all), far: made(few) };
}

/** Many pieces that stand still, as one: only the corners that count, each piece in its own place and colour. */
export function stood(pieces: { shape: BufferGeometry; at: Matrix4; colour: Color }[]): BufferGeometry {
  const [position, normal, color, uv, index]: number[][] = [[], [], [], [], []];
  const [v, turned] = [new Vector3(), new Matrix3()];
  for (const { shape, at, colour } of pieces) {
    const [p, n, c, t] = ['position', 'normal', 'color', 'uv'].map((name) => shape.getAttribute(name));
    const known = new Map<number, number>();
    turned.setFromMatrix4(at);
    for (const i of shape.getIndex()!.array) {
      let mine = known.get(i);
      if (mine === undefined) {
        known.set(i, (mine = position.length / 3));
        position.push(...v.fromBufferAttribute(p, i).applyMatrix4(at));
        normal.push(...v.fromBufferAttribute(n, i).applyMatrix3(turned));
        color.push(c.getX(i) * colour.r, c.getY(i) * colour.g, c.getZ(i) * colour.b, c.getW(i));
        uv.push(t.getX(i), t.getY(i));
      }
      index.push(mine);
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 4], ['uv', uv, 2]] as const) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  geometry.setIndex(index);
  return geometry;
}
