/**
 * The horse's head on the knight, carved. In millimetres: x towards its nose, y up from its foot, z to its left.
 *
 * Soft shapes that have grown together say where the wood is. Rings that run from the mane to the throat
 * feel their way out to that surface, and the locks and the mouth are cut along those rings.
 */
import { clamp, mix, smooth } from '../kit';
import { body, faces, upTo, type Part } from './body';

const FOOT = 17.6;
/** It was sawn from a plank: narrower from ear to ear than from mane to nose. */
const FLAT = 1.18;

/** Two shapes as one, with a soft hollow where they meet. */
const grown = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const without = (a: number, b: number, k: number) => -grown(-a, b, k);

/** Distance to a limb that runs from one round end to the other. */
const limb = (x: number, y: number, z: number, ax: number, ay: number, ar: number, bx: number, by: number, br: number) => {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  return Math.sqrt((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 + z * z) - ar - (br - ar) * t;
};

/** Below 0 inside the wood, above 0 outside it. */
function wood(x: number, y: number, side: number): number {
  const z = Math.abs(side) * FLAT;
  const neck = Math.min(
    limb(x, y, z, 0.6, -3, 5.8, -0.4, 5, 8.2),
    limb(x, y, z, -0.4, 5, 8.2, -3.4, 12, 8.5),
    limb(x, y, z, -3.4, 12, 8.5, -5.9, 20, 7),
    limb(x, y, z, -5.9, 20, 7, -5, 27, 6.6),
    limb(x, y, z, -5, 27, 6.6, -2.2, 31.6, 5.8),
  );
  let d = grown(neck, limb(x, y, z, -1, 9.5, 6, 7.4, 6.6, 2.4), 4); // the breast
  d = grown(d, limb(x, y, z, -1.2, 30.4, 6.7, 8.7, 23.8, 3.6), 2); // the head
  d = grown(d, limb(x, y, z - 2.7, 0.2, 28.2, 3.7, 1.6, 26.6, 3.6), 1.2); // the cheek
  d = grown(d, limb(x, y, z - 1, 9.7, 23.5, 3, 10.2, 22.4, 2.7), 1.6); // the muzzle
  d = grown(d, limb(x, y, z - 3.8, 2.2, 33, 1.3, 4.8, 31.3, 0.9), 1.4); // the brow
  d = without(d, limb(x, y, z - 6, 3.9, 29.6, 1.6, 5.4, 28.7, 1.2), 1); // the eye lies under it
  return without(d, limb(x, y, z - 4.3, 11.3, 24, 0.8, 11.9, 23.2, 0.7), 0.8); // a nostril
}

/** From inside the wood along a line to where it ends. */
function feel(x: number, y: number, z: number, gx: number, gy: number, gz: number, from = 0): number {
  let far = from;
  for (let n = 0; n < 16; n++) {
    const d = wood(x + gx * far, y + gy * far, z + gz * far);
    far -= d * 0.94;
    if (d > -0.04) break;
  }
  return far;
}

/** The rings: from where on the mane to where on the throat, and how many of them to the next. */
const RAILS: [x: number, y: number, x: number, y: number, rings: number][] = [
  [-5.4, -0.4, 6.2, -0.4, 4], [-8.8, 5, 9.4, 5.4, 5], [-11.7, 11.5, 6.4, 11.2, 5], [-12.8, 18.5, 2, 16.4, 5], [-12, 26, 0.5, 18.9, 5],
  [-9, 32.5, 0.7, 20.1, 4], [-5, 37, 1.1, 20.9, 3], [-0.4, 38, 1.7, 21.3, 3], [4.6, 33, 2.8, 21.5, 3], [8.4, 28.8, 5.6, 20.9, 2], [10.4, 26.9, 7.6, 20.1, 0],
];
const NOSE = RAILS.length - 1;
const CAP = 4;
/** Steps from the mane to the throat, on either side. */
const HALF = 8;
const ROUND = HALF * 2;

export function horse(): Part[] {
  const rings: { rail: number[]; lean: number; along: number }[] = [];
  const main: number[] = []; // the few for from afar
  RAILS.slice(0, NOSE).forEach(([, , , , count], k) => {
    main.push(rings.length);
    for (let i = 0; i < count; i++) rings.push({ rail: [0, 1, 2, 3].map((c) => mix(RAILS[k][c], RAILS[k + 1][c], i / count)), lean: 0, along: k + i / count });
  });
  for (let i = 0; i <= CAP; i++) rings.push({ rail: RAILS[NOSE], lean: (i / CAP) * (Math.PI / 2), along: NOSE + i / CAP });
  main.push(rings.length - 1 - CAP, rings.length - 1 - CAP / 2, rings.length - 1);

  const position = new Array<number>(rings.length * ROUND * 3).fill(0);
  const open = new Array<number>(rings.length * ROUND).fill(1);
  const last = new Array<number>(HALF + 1).fill(0);
  rings.forEach(({ rail: [ax, ay, bx, by], lean, along }, i) => {
    const [x, y, long] = [(ax + bx) / 2, (ay + by) / 2, Math.hypot(ax - bx, ay - by)];
    const [ux, uy] = [(ax - bx) / long, (ay - by) / long];
    for (let j = 0; j <= HALF; j++) {
      const from = (j / HALF) * Math.PI; // 0 at the mane, half a turn at the throat
      const [up, on, out] = [Math.cos(from) * Math.cos(lean), Math.sin(lean), Math.sin(from) * Math.cos(lean)];
      const [gx, gy] = [ux * up + uy * on, uy * up - ux * on];
      // No further than the throat, or a ring would slip down along the neck.
      const far = Math.min(feel(x, y, 0, gx, gy, out, last[j] * 0.6), up < -0.4 ? long / 2 / -up : Infinity);
      last[j] = far;
      let [px, py, pz] = [x + gx * far, y + gy * far, out * far];
      const here = wood(px, py, pz);
      let [nx, ny, nz] = [wood(px + 0.2, py, pz) - here, wood(px, py + 0.2, pz) - here, wood(px, py, pz + 0.2) - here];
      const steep = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      [nx, ny, nz] = [nx / steep, ny / steep, nz / steep];
      let light = 1.15; // less, the nearer other wood is
      for (let n = 0; n < REACH.length; n++) light -= (WEIGHT[n] * Math.max(0, REACH[n] - wood(px + nx * REACH[n], py + ny * REACH[n], pz + nz * REACH[n]))) / REACH[n];
      const cut = knife(i, j, along);
      if (cut < 0) light *= 0.55;
      light *= 1 - 0.7 * smooth(3.6, 1.6, Math.hypot(px - 4.6, py - 29.2)); // or the hollow round the eye shines like the white of one
      [px, py, pz] = [px + nx * cut, py + ny * cut, pz + nz * cut];
      for (const [column, side] of [[j, 1], [(ROUND - j) % ROUND, -1]]) {
        const at = i * ROUND + column;
        [position[at * 3], position[at * 3 + 1], position[at * 3 + 2]] = [px, py + FOOT, pz * side];
        open[at] = clamp(light, 0.12) * clamp((py + 6) / 9, 0.5);
      }
    }
  });
  const corner = (i: number, j: number) => i * ROUND + (j % ROUND);
  const right = (j: number) => j >= HALF;
  const skin = body(position, faces(upTo(rings.length - 1), upTo(ROUND), corner, right), faces(main, upTo(ROUND, 2), corner, right), open);
  return [skin, ear(1), ear(-1), eye(1), eye(-1)];
}
const REACH = [0.9, 2, 4, 7];
const WEIGHT = [0.55, 0.36, 0.2, 0.12];

/** How deep the knife goes (below 0) or how much wood it leaves, on ring i at j steps from the mane. */
function knife(i: number, j: number, along: number): number {
  const mane = along > 0.7 && along < 7.3; // from the withers to between the ears
  if (mane && j < 4) return (i + j) % 3 === 0 ? -0.6 : 0.4;
  if (mane && along < 6 && j === 4) return -0.25;
  if (along > 8.3 && along < NOSE + 0.6 && j === 6) return -0.7; // the mouth
  return 0;
}

/** An ear like a leaf, open to the front and a little to the side. */
function ear(side: number): Part {
  const [position, open]: [number[], number[]] = [[], []];
  const round = 6;
  const rows = [[-2, 2.2, 0], [1.2, 2.6, 0.9], [3.8, 2.2, 1], [5.9, 1.3, 0.6], [7.6, 0.05, 0]];
  for (const [up, wide, hollow] of rows) {
    for (let j = 0; j < round; j++) {
      const a = (j / round) * Math.PI * 2; // 0 is its open side
      const inside = Math.max(0, Math.cos(a)) ** 2 * hollow;
      const [f, s] = [Math.cos(a) * wide - inside * 2.4, Math.sin(a) * wide * 0.7 * side];
      const out = 2.4 + up * 0.28 - up * up * 0.034; // the tips turn to each other
      position.push(-2.4 + f * 0.9 - s * 0.42 * side + up * up * 0.012, 35.2 + up + FOOT, side * out + f * 0.42 * side + s * 0.9);
      open.push(up < 0 ? 0.3 : 0.95 - inside * 0.7);
    }
  }
  const corner = (i: number, j: number) => i * round + (side > 0 ? round - j : j) % round;
  return body(position, faces(upTo(4), upTo(round), corner), faces([0, 2, 4], upTo(round, 2), corner), open);
}

function eye(side: number): Part {
  const position: number[] = [];
  const [rows, round] = [3, 6];
  const [x, y] = [4.4, 29.5];
  const z = feel(x, y, 0, 0, 0, 1) - 0.55;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < round; j++) {
      const [a, b] = [1.5 - (i / (rows - 1)) * 1.5, (j / round) * Math.PI * 2];
      const [f, up] = [1.25 * Math.sin(a) * Math.cos(b), 0.85 * Math.sin(a) * Math.sin(b)];
      position.push(x + f * 0.82 + up * 0.57, y - f * 0.57 + up * 0.82 + FOOT, side * (z + 0.95 * Math.cos(a)));
    }
  const corner = (i: number, j: number) => i * round + (side > 0 ? j : round - j) % round;
  return body(position, faces(upTo(rows - 1), upTo(round), corner), [], 0.8, [0.22, 0.17, 0.15]);
}
