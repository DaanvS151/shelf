/** Shapes cut out of paper: from outlines to something with a front and an edge. */
import { ShapeUtils, Vector2 } from 'three';

/** x to the right and y up, closed by itself. */
export type Ring = readonly (readonly [number, number])[];
export interface Outline {
  ring: Ring;
  holes?: readonly Ring[];
}

export const THICK = 0.007;
/** Thinner than this the edge can't be seen, so it isn't made. */
const SEEN = 0.002;
const SEEN_FAR = 0.0036;
/** Points that lie closer to the line than this are left out: half a dot on a phone. */
const NEAR = 0.0007;
const NEAR_FAR = 0.0012;
/** Both halves go this far over the crease, or a dark line runs through everything that stands in the middle. */
const OVERLAP = 0.0016;

/** Corners of triangles: x y z and the direction they face, six numbers each. */
export interface Halves {
  left: number[];
  right: number[];
}

/** The same outline with fewer points. */
export function thinned(ring: Ring, near = NEAR): Ring {
  if (ring.length < 9) return ring;
  const keep = new Uint8Array(ring.length + 1);
  const at = (n: number) => ring[n % ring.length];
  const half = ring.length >> 1;
  keep[0] = keep[half] = keep[ring.length] = 1;
  const todo: [number, number][] = [[0, half], [half, ring.length]];
  while (todo.length) {
    const [from, to] = todo.pop()!;
    const [[ax, ay], [bx, by]] = [at(from), at(to)];
    const [dx, dy] = [bx - ax, by - ay];
    const long = Math.hypot(dx, dy);
    let [most, where] = [near, -1];
    for (let n = from + 1; n < to; n++) {
      const [x, y] = at(n);
      const off = long > 1e-9 ? Math.abs((x - ax) * dy - (y - ay) * dx) / long : Math.hypot(x - ax, y - ay);
      // Beyond the ends of the line counts as well, or a spike along it goes unseen.
      const along = long > 1e-9 ? ((x - ax) * dx + (y - ay) * dy) / long : 0;
      const far = Math.max(off, -along, along - long);
      if (far > most) [most, where] = [far, n];
    }
    if (where < 0) continue;
    keep[where] = 1;
    todo.push([from, where], [where, to]);
  }
  const left = ring.filter((_, n) => keep[n]);
  return left.length > 2 ? left : ring;
}

/**
 * One sheet of paper with these shapes, in two halves where it goes over the crease (x = 0): each half turns
 * with its own page. `over`: how much further than the crease each half goes, for a sheet that stands out from its fold.
 * What stands `far` back is cut a little less finely, which nobody can see. There is no back: nobody ever sees it, and it would be half of all there is to draw.
 */
export function cut(outlines: readonly Outline[], thick = THICK, over = 0, far = false): Halves {
  const lap = OVERLAP + over;
  const halves: Halves = { left: [], right: [] };
  type Corner = number[]; // x y z nx ny nz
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
  const lay = (a: Corner, b: Corner, c: Corner) => {
    for (const side of [-1, 1] as const) {
      const [ax, bx, cx] = [a[0] * side, b[0] * side, c[0] * side];
      const into = side < 0 ? halves.left : halves.right;
      if (ax >= -lap && bx >= -lap && cx >= -lap) into.push(...a, ...b, ...c);
      else if (ax > 1e-6 - over || bx > 1e-6 - over || cx > 1e-6 - over) {
        const kept = part([a, b, c], side);
        for (let k = 2; k < kept.length; k++) into.push(...kept[0], ...kept[k - 1], ...kept[k]);
      }
    }
  };
  for (const { ring, holes = [] } of outlines) {
    const turned = (r: Ring, on: boolean) => {
      const points = thinned(r, far ? NEAR_FAR : NEAR).map(([x, y]) => new Vector2(x, y));
      if (points.length > 1 && points[0].equals(points.at(-1)!)) points.pop();
      return ShapeUtils.isClockWise(points) === on ? points.reverse() : points;
    };
    const rings = [turned(ring, true), ...holes.map((h) => turned(h, false))].filter((r, n) => !n || r.length > 2);
    const all = rings.flat();
    const front = all.map(({ x, y }): Corner => [x, y, thick, 0, 0, 1]);
    for (const [a, b, c] of ShapeUtils.triangulateShape(rings[0], rings.slice(1))) lay(front[a], front[b], front[c]);
    if (thick < (far ? SEEN_FAR : SEEN)) continue;
    for (const r of rings)
      r.forEach((a, n) => {
        const b = r[(n + 1) % r.length];
        const long = Math.hypot(b.x - a.x, b.y - a.y);
        if (long < 1e-7) return;
        const [nx, ny] = [(b.y - a.y) / long, (a.x - b.x) / long];
        const [af, bf, bb, ab] = [[a.x, a.y, thick], [b.x, b.y, thick], [b.x, b.y, 0], [a.x, a.y, 0]].map((c) => [...c, nx, ny, 0]);
        lay(ab, bb, bf);
        lay(ab, bf, af);
      });
  }
  return halves;
}
