/** Shapes that more than one ornament is made with. */
import { BufferAttribute, BufferGeometry } from 'three';

/** Several shapes as one, so they are drawn in one go. They must carry the same things: normals, uv, colours. */
export function join(...parts: BufferGeometry[]): BufferGeometry {
  const whole = new BufferGeometry();
  for (const name of Object.keys(parts[0].attributes)) {
    const all = parts.map((p) => p.getAttribute(name));
    const out = new Float32Array(all.reduce((sum, a) => sum + a.array.length, 0));
    let at = 0;
    for (const a of all) {
      out.set(a.array, at);
      at += a.array.length;
    }
    whole.setAttribute(name, new BufferAttribute(out, all[0].itemSize));
  }
  const index: number[] = [];
  let from = 0;
  for (const p of parts) {
    const { count } = p.getAttribute('position');
    const own = p.getIndex();
    for (let i = 0; i < (own?.count ?? count); i++) index.push(from + (own ? own.getX(i) : i));
    from += count;
    p.dispose();
  }
  whole.setIndex(index);
  return whole;
}

/** A point of an outline: how far inwards, and how high. */
export type Point = readonly [inset: number, up: number];

const ARC = 3;

/**
 * Four walls out of one outline: it runs up the outside, over the rim and down the inside.
 * `on` says which spot of the picture belongs to a point: along its side, how high, and how far along the outline.
 */
export function walls(w: number, d: number, round: number, outline: readonly Point[], on: (side: number, along: number, up: number, path: number) => [number, number]): BufferGeometry {
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  const slopes = outline.slice(1).map(([inset, up], n) => {
    const [a, b] = [inset - outline[n][0], up - outline[n][1]];
    const long = Math.hypot(a, b);
    return [b / long, a / long];
  });
  let path = 0;
  outline.forEach(([inset, up], n) => {
    if (n) path += Math.hypot(inset - outline[n - 1][0], up - outline[n - 1][1]);
    const [a, b] = [slopes[Math.max(0, n - 1)], slopes[Math.min(slopes.length - 1, n)]];
    const long = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    const [away, high] = [(a[0] + b[0]) / long, (a[1] + b[1]) / long];
    const r = Math.max(round - inset, 0.0002);
    for (let side = 0; side < 4; side++) {
      const [c, s] = [[1, 0], [0, -1], [-1, 0], [0, 1]][side]; // the way along this side, in x and z
      const [half, out] = side % 2 ? [d / 2 - inset, w / 2 - inset] : [w / 2 - inset, d / 2 - inset];
      for (let k = 0; k < 2 * (ARC + 1); k++) {
        const end = k > ARC ? 1 : -1;
        const turn = (((k > ARC ? k - ARC - 1 : k - ARC) / ARC) * Math.PI) / 4;
        const [along, far] = [end * (half - r) + Math.sin(turn) * r, out - r + Math.cos(turn) * r];
        position.push(c * along - s * far, up, s * along + c * far);
        normal.push((c * Math.sin(turn) - s * Math.cos(turn)) * away, high, (s * Math.sin(turn) + c * Math.cos(turn)) * away);
        uv.push(...on(side, along, up, path));
      }
    }
  });
  const row = 4 * 2 * (ARC + 1);
  for (let n = 1; n < outline.length; n++) {
    for (let k = 0; k < row; k++) {
      if (k % (2 * (ARC + 1)) === 2 * ARC + 1) continue; // the next side starts afresh
      const a = (n - 1) * row + k;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  shape.setIndex(index);
  return shape;
}
