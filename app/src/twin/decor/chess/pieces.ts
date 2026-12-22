/**
 * The six pieces as they stand in the loft: turned on a lathe in beads and hollows, and carved after that.
 * Measured from the photo, in millimetres; what comes out is in metres.
 */
import { clamp, lathe, shaded, smooth, type Shade } from '../kit';
import { body, faces, joined, upTo, WOOD, type Part, type Piece } from './body';
import { horse } from './knight';

export type Kind = 'king' | 'queen' | 'bishop' | 'knight' | 'rook' | 'pawn';

/**
 * One cut of the turner, from where the last one ended to this radius and height. The third number bends it:
 * 1 is half a circle outwards, 0.41 a quarter, and below 0 it is hollow.
 */
type Cut = readonly [r: number, y: number, bend?: number];

const FELT: Shade = [0.12, 0.42, 0.7];

/** What they all stand on: a plinth, a bead, a groove, a cushion, and from there a hollow up to the waist. */
const foot = (r: number, plinth: number, bead: number, cushion: number, [waist, high]: Cut): Cut[] => [
  [0, 0], [r - 0.6, 0], [r, 0.6], [r, plinth - 0.6], [r - 0.6, plinth],
  [r - 1.7, plinth + 0.5], [r - 0.9, plinth + 1.1],
  [r - 1.2, bead, 0.2], [r - 3, bead + 0.3], [r - 3, bead + 1.2], [r - 1.6, bead + 1.5],
  [r * 0.62, cushion, 0.26], [waist, high, -0.28],
];

/** Two rings below the head: a broad one, and a narrow one on top of it. */
const collars = (waist: number, y: number, broad: number, narrow: number): Cut[] => [
  [waist + 0.4, y + 0.6], [broad, y + 2.3, -0.2], [broad, y + 4.5, 0.8], [narrow - 0.8, y + 5.4, -0.15],
  [narrow, y + 5.8], [narrow, y + 7.3, 0.9], [narrow - 1.4, y + 7.7],
];

const KING: Cut[] = [
  ...foot(14.6, 5.8, 17.4, 27.6, [4.2, 44.6]), ...collars(4.2, 44.6, 9.2, 7.5),
  [5.9, 53.4], [6.1, 60, -0.05], [9.3, 69.4, -0.2], [9.5, 70.7, 0.6],
  [8.7, 71.1], [4.2, 74.8, 0.2], [3.8, 77, -0.35],
  [6.3, 80.8, 0.16], [6.1, 82.8, 0.45], [2.7, 90.4, 0.04], [0, 93.6, 0.36],
];

const CROWN = 67.6;
const QUEEN: Cut[] = [
  ...foot(14, 5.4, 16.4, 25.8, [4.1, 41.4]), ...collars(4.1, 41.4, 9, 7.2),
  [5.7, 50], [5.8, 55, -0.04], [8.9, 61.6, -0.26], [9.7, 62.4, 0.2],
  [9.6, CROWN, 0.24], [8, CROWN - 0.1, 0.3], [7, 65.6], [2.5, 70.7, 0.24], [2, 71.3, -0.3], [0, 78, 0.79],
];

const MITRE: Cut[] = [[4.9, 44], [7, 51.4, 0.2], [1.5, 62, 0.15]];
const SLIT = { low: 53.6, high: 54.9, deep: 1.4 };
const BISHOP: Cut[] = [
  ...foot(13, 5, 14.6, 23.2, [3.6, 36.2]), ...collars(3.6, 36.2, 7.8, 6.3),
  ...MITRE.slice(0, 2), [6.73, SLIT.low, 0.05], [3, SLIT.low], [3, SLIT.high], [6.45, SLIT.high], MITRE[2],
  [1.3, 62.4, -0.3], [0, 67, 0.8],
];

const ROOK: Cut[] = [
  ...foot(13.2, 5, 14.6, 20.6, [6.9, 33.4]).slice(0, -2), [8.8, 20.6, 0.3], [6.9, 33.4, -0.1], [7.5, 38.2, -0.06],
  [9.6, 41.6, -0.26], [9.9, 42.3, 0.5], [9.9, 46.8], [7, 46.8], [7, 45.4], [0, 44.8],
];

const KNIGHT: Cut[] = [...foot(13.2, 5, 15, 24, [5, 38]).slice(0, 8), [9.4, 16.8, 0.14], [8.6, 17.7, -0.3], [0, 18]];

const PAWN: Cut[] = [
  ...foot(11.4, 4.2, 11.4, 17.6, [3.3, 27.2]), [3.7, 27.7], [6.2, 28.8, -0.2], [6.2, 30.2, 0.85], [4.2, 30.9], [0, 43.6, 0.72],
];

export const HEIGHT: Record<Kind, number> = { king: 0.0936, queen: 0.078, bishop: 0.067, knight: 0.062, rook: 0.0508, pawn: 0.0436 };
/** Radius of the foot. */
export const FOOT: Record<Kind, number> = { king: 0.0146, queen: 0.014, bishop: 0.013, knight: 0.0132, rook: 0.0132, pawn: 0.0114 };

/** The points of a profile. A corner comes twice, so it stays sharp. */
function profile(cuts: readonly Cut[], step = 0.42): [number, number][] {
  let [r0, y0] = cuts[0];
  let was = 0;
  const out: [number, number][] = [[r0, y0]];
  for (const [r1, y1, bend = 0] of cuts.slice(1)) {
    const long = Math.hypot(r1 - r0, y1 - y0);
    const round = 4 * Math.atan(bend);
    const start = Math.atan2(y1 - y0, r1 - r0) - round / 2;
    if (out.length > 1 && Math.cos(start - was) < 0.93) out.push([r0, y0]);
    const count = Math.max(1, Math.ceil(Math.abs(round) / (long < 3.4 ? step * 2.2 : step)));
    const far = round && long / (2 * Math.sin(round / 2));
    for (let n = 1; n < count; n++) {
      const a = start + (round * n) / count;
      out.push([r0 + far * (Math.sin(a) - Math.sin(start)), y0 + far * (Math.cos(start) - Math.cos(a))]);
    }
    out.push([r1, y1]);
    was = start + round;
    [r0, y0] = [r1, y1];
  }
  return out;
}

/** How open every point of a profile lies: rays go out in its own plane and stop at whatever stands near. */
function openness(points: readonly [number, number][]): number[] {
  const [reach, apart] = [13, 0.42];
  const count = points.length;
  const [r, y] = [0, 1].map((k) => Float64Array.from(points, (p) => p[k]));
  return points.map((_, n) => {
    const [a, b] = [Math.max(0, n - 1), Math.min(count - 1, n + 1)];
    const out = Math.atan2(y[b] - y[a], r[b] - r[a]) - Math.PI / 2;
    let [seen, all] = [0, 0];
    for (let k = -3; k <= 3; k++) {
      const [dr, dy] = [Math.cos(out + k * apart), Math.sin(out + k * apart)];
      let far = dy < -0.01 ? Math.min(reach, (y[n] + 2) / -dy) : reach; // the board
      for (let i = 1; i < count; i++) {
        const [er, ey] = [r[i] - r[i - 1], y[i] - y[i - 1]];
        const [pr, py] = [r[i - 1] - r[n], y[i - 1] - y[n]];
        const across = dr * ey - dy * er;
        if (across < 1e-6 && across > -1e-6) continue;
        const t = (pr * ey - py * er) / across;
        if (t < 0.02 || t >= far) continue;
        const s = (pr * dy - py * dr) / across;
        if (s >= 0 && s <= 1) far = t;
      }
      const weight = Math.cos(k * apart);
      seen += weight * Math.sqrt(far / reach);
      all += weight;
    }
    return seen / all;
  });
}

/** The rows that count from afar: leave out one more, and the outline is off by this many millimetres. */
function outline(points: readonly [number, number][], off: number, a = 0, b = points.length - 1): number[] {
  const [r, y] = [points[b][0] - points[a][0], points[b][1] - points[a][1]];
  const long = Math.hypot(r, y) || 1;
  let [worst, at] = [off, 0];
  for (let n = a + 1; n < b; n++) {
    const away = Math.abs((points[n][0] - points[a][0]) * y - (points[n][1] - points[a][1]) * r) / long;
    if (away > worst) [worst, at] = [away, n];
  }
  return at ? [...outline(points, off, a, at), ...outline(points, off, at, b).slice(1)] : [a, b];
}

function turned(cuts: readonly Cut[], sides: number): Part {
  const points = profile(cuts);
  const open = openness(points);
  let n = 0; // column after column, each from the foot up
  const corners = shaded(lathe(points, sides), ({ y }) => [y < 0.01 ? FELT : WOOD, open[n++ % points.length]]);
  const corner = (row: number, column: number) => column * points.length + row;
  // There is nothing between the two points of a sharp corner.
  const bands = upTo(points.length - 2).filter((k) => Math.hypot(points[k][0] - points[k + 1][0], points[k][1] - points[k + 1][1]) > 1e-6);
  return { corners, all: bands.flatMap((k) => faces([k, k + 1], upTo(sides), corner)), few: faces(outline(points, 0.7), upTo(sides, sides > 24 ? 2 : sides > 20 ? 3 : 2), corner) };
}

/** Cuts the slit: the rows round the mitre are tilted, so that two of them run along the saw. */
function slit(part: Part): Part {
  const line = profile(MITRE, 0.06);
  const radius = (y: number) => {
    const n = clamp(line.filter((p) => p[1] < y).length, 1, line.length - 1);
    const [a, b] = [line[n - 1], line[n]];
    return a[0] + (b[0] - a[0]) * clamp((y - a[1]) / (b[1] - a[1]));
  };
  const [position, normal, color] = ['position', 'normal', 'color'].map((name) => part.corners.getAttribute(name));
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (y < 43.9 || y > 62.1) continue;
    const r = Math.hypot(x, z);
    const [cx, cz] = [x / r, z / r];
    const tilt = 0.7 * smooth(43, 53, y) * (1 - smooth(55.5, 62, y));
    let [high, wide] = [y, radius(y)];
    for (let n = 0; n < 3; n++) wide = radius((high = y + tilt * wide * cx));
    const sawn = r < radius(y) - 0.5 && cx > 0 ? Math.max(0, wide - SLIT.deep / cx) : 0;
    position.setXYZ(i, cx * (wide - sawn), high, cz * (wide - sawn));
    if (sawn > 0.02) color.setW(i, 0.06);
    else {
      const slope = (radius(high + 0.1) - radius(high - 0.1)) / 0.2;
      const long = Math.hypot(1, slope);
      normal.setXYZ(i, cx / long, -slope / long, cz / long);
      if (r < radius(y) - 0.5) color.setW(i, 0.85);
    }
  }
  return part;
}

/** Eight points on the crown. */
function crown(part: Part): Part {
  const position = part.corners.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const rim = smooth(CROWN - 3, CROWN - 0.4, y) * smooth(7.2, 8, Math.hypot(x, z));
    if (rim) position.setY(i, y - rim * 1.1 * (1 - Math.cos(Math.atan2(x, z) * 8)));
  }
  return part;
}

/** Six battlements on the edge of the tower. */
function battlements(): Part {
  const [inner, outer, low, high] = [7, 9.9, 46.8, 50.8];
  const [position, all, few]: number[][] = [[], [], []];
  const quad = (into: number[][], ...corners: [r: number, y: number, a: number][]) => {
    const n = position.length / 3;
    for (const [r, y, a] of corners) position.push(r * Math.sin(a), y, r * Math.cos(a));
    for (const index of into) index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (let n = 0; n < 6; n++) {
    const [a, c] = [(n * Math.PI) / 3 - 0.33, (n * Math.PI) / 3 + 0.33];
    const b = (a + c) / 2;
    const wall = (into: number[][], p: number, q: number) => {
      quad(into, [outer, low, p], [outer, low, q], [outer, high, q], [outer, high, p]);
      quad(into, [inner, low, q], [inner, low, p], [inner, high, p], [inner, high, q]);
      quad(into, [outer, high, p], [outer, high, q], [inner, high, q], [inner, high, p]);
    };
    wall([all], a, b);
    wall([all], b, c);
    wall([few], a, c);
    quad([all], [inner, low, a], [outer, low, a], [outer, high, a], [inner, high, a]);
    quad([all], [outer, low, c], [inner, low, c], [inner, high, c], [outer, high, c]);
  }
  return body(position, all, few, 0.86);
}

export function piece(kind: Kind): Piece {
  switch (kind) {
    case 'king': return joined([turned(KING, 24)]);
    case 'queen': return joined([crown(turned(QUEEN, 32))]);
    case 'bishop': return joined([slit(turned(BISHOP, 24))]);
    case 'knight': return joined([turned(KNIGHT, 24), ...horse()]);
    case 'rook': return joined([turned(ROOK, 24), battlements()]);
    case 'pawn': return joined([turned(PAWN, 20)]);
  }
}
