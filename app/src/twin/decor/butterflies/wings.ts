/** The butterflies themselves, in the colours of the tin: chestnut and gold, dark edges, pale spots. */
import { BufferAttribute, BufferGeometry, type Texture } from 'three';
import { type Kit } from '../kit';

type Pen = CanvasRenderingContext2D;
type Point = readonly [out: number, ahead: number];

/** Both wings lie in a square of this size, the hinge along its left side. */
const SIDE = 256;
/** What the picture of one wing covers, in spans: from the hinge to the tip, and from back to front. */
const OUT = 0.5;
const LONG = 0.5;
/** How far the front wing's picture reaches behind the shoulder, and that of the hind wing. */
const FRONT_FROM = -0.1;
const HIND_FROM = -0.42;

/** The outlines, from the shoulder along the front edge to the tip and back. */
const FRONT: Point[] = [[0, 0.05], [0.1, 0.15], [0.26, 0.29], [0.4, 0.36], [0.475, 0.345], [0.485, 0.27], [0.45, 0.16], [0.415, 0.06], [0.37, -0.02], [0.27, -0.055], [0.12, -0.055], [0, -0.04]];
const HIND: Point[] = [[0, 0.04], [0.14, 0.055], [0.29, 0.03], [0.375, -0.05], [0.385, -0.15], [0.335, -0.235], [0.255, -0.3], [0.2, -0.385], [0.155, -0.31], [0.08, -0.27], [0.025, -0.19], [0, -0.09]];

/** A smooth closed line through the points. */
function outline(pen: Pen, points: Point[], place: (p: Point) => Point) {
  const at = points.map(place);
  const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  pen.beginPath();
  const start = middle(at[at.length - 1], at[0]);
  pen.moveTo(...start);
  at.forEach((p, n) => pen.quadraticCurveTo(...p, ...middle(p, at[(n + 1) % at.length])));
  pen.closePath();
}

/** A drop of colour that starts at `from` and grows towards `to`: the cell between two veins. */
function cell(pen: Pen, from: Point, to: Point, wide: number, colour: string) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  const [nx, ny] = [(-dy / long) * wide, (dx / long) * wide];
  pen.fillStyle = colour;
  pen.beginPath();
  pen.moveTo(...from);
  pen.bezierCurveTo(from[0] + dx * 0.4 + nx, from[1] + dy * 0.4 + ny, to[0] - dx * 0.1 + nx * 1.3, to[1] - dy * 0.1 + ny * 1.3, ...to);
  pen.bezierCurveTo(to[0] - dx * 0.1 - nx * 1.3, to[1] - dy * 0.1 - ny * 1.3, from[0] + dx * 0.4 - nx, from[1] + dy * 0.4 - ny, ...from);
  pen.fill();
}

function dot(pen: Pen, [x, y]: Point, r: number, colour: string, tall = 1) {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.ellipse(x, y, r, r * tall, 0, 0, Math.PI * 2);
  pen.fill();
}

/** One wing: dark, with light cells that fan out from the shoulder, and a row of pale spots along the edge. */
function wing(pen: Pen, points: Point[], place: (p: Point) => Point, cells: { to: Point; wide: number }[], hind: boolean) {
  const root = place([0.015, 0]);
  outline(pen, points, place);
  pen.save();
  pen.clip();
  pen.fillStyle = '#34231a';
  pen.fillRect(0, 0, SIDE, SIDE);
  for (const { to, wide } of cells) {
    const end = place(to);
    const warm = pen.createLinearGradient(...root, ...end);
    warm.addColorStop(0, '#54321c');
    warm.addColorStop(0.45, hind ? '#a96c30' : '#985a29');
    warm.addColorStop(0.8, '#d5a04c');
    warm.addColorStop(1, '#efd797');
    pen.save();
    cell(pen, root, end, wide, '#000');
    pen.clip();
    pen.fillStyle = warm;
    pen.fillRect(0, 0, SIDE, SIDE);
    pen.restore();
  }
  // Fine brush strokes from the shoulder outwards, as on the tin.
  pen.globalAlpha = 0.2;
  pen.lineWidth = 0.8;
  for (let n = 0; n < 46; n++) {
    const a = (hind ? -1.7 : -0.42) + (n / 45) * (hind ? 1.9 : 1.6);
    const end = place([Math.cos(a) * 0.6, Math.sin(a) * 0.6]);
    pen.strokeStyle = n % 3 ? '#4a2a14' : '#ffe9b0';
    pen.beginPath();
    pen.moveTo(...root);
    pen.quadraticCurveTo((root[0] + end[0]) / 2 + ((n * 7) % 5) - 2, (root[1] + end[1]) / 2, ...end);
    pen.stroke();
  }
  pen.globalAlpha = 1;
  // The dark edge, with its spots.
  outline(pen, points, place);
  pen.strokeStyle = '#2b1c15';
  pen.lineWidth = hind ? 22 : 24;
  pen.stroke();
  const rim: Point[] = hind
    ? [[0.345, -0.055], [0.358, -0.125], [0.325, -0.2], [0.262, -0.262], [0.13, -0.272]]
    : [[0.46, 0.305], [0.452, 0.235], [0.427, 0.165], [0.402, 0.095], [0.375, 0.025]];
  rim.forEach((p, n) => dot(pen, place(p), 3.3 - n * 0.15, '#f3e4bd', 1.35));
  if (hind) [[0.29, -0.105], [0.262, -0.178], [0.198, -0.232]].forEach((p, n) => {
    dot(pen, place(p as [number, number]), 7.4 - n * 0.6, '#332a35');
    dot(pen, place(p as [number, number]), 5 - n * 0.4, '#8fa2c8');
    dot(pen, place([p[0] + 0.004, p[1] + 0.006]), 2, '#edf2fb');
  });
  else [[0.4, 0.315], [0.375, 0.262]].forEach((p) => dot(pen, place(p as [number, number]), 5.4, '#f0d79c', 0.8));
  outline(pen, points, place);
  pen.strokeStyle = hind ? '#d9bd8b' : '#5b3a22';
  pen.lineWidth = hind ? 3.4 : 2.6;
  pen.stroke();
  pen.restore();
}

/** Upper half: a front wing; lower half: a hind wing. */
export const wingSheet = (kit: Kit): Texture =>
  kit.drawn(SIDE, SIDE * 2, (pen) => {
    const place = (from: number) => ([x, z]: Point): Point => [(x / OUT) * SIDE, SIDE - ((z - from) / LONG) * SIDE];
    wing(pen, FRONT, place(FRONT_FROM), [
      { to: [0.35, 0.265], wide: 9 }, { to: [0.4, 0.2], wide: 10 }, { to: [0.375, 0.115], wide: 12 }, { to: [0.34, 0.035], wide: 12 }, { to: [0.23, -0.025], wide: 9 },
    ], false);
    pen.translate(0, SIDE);
    wing(pen, HIND, place(HIND_FROM), [
      { to: [0.29, -0.005], wide: 11 }, { to: [0.31, -0.08], wide: 13 }, { to: [0.255, -0.155], wide: 14 }, { to: [0.17, -0.2], wide: 13 }, { to: [0.07, -0.19], wide: 9 },
    ], true);
  });

/** One wing on the right of the body, its hinge at the origin and the head towards +z; one span is 1. The left one is this one, turned over. */
export function wingShape(hind: boolean): BufferGeometry {
  const from = hind ? HIND_FROM : FRONT_FROM;
  const base = hind ? 0 : 0.5;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, from, OUT, 0, from, OUT, 0, from + LONG, 0, 0, from + LONG]), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([-0.1, 1, 0, 0.35, 1, -0.2, 0.35, 1, 0.2, -0.1, 1, 0]), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, base, 1, base, 1, base + 0.5, 0, base + 0.5]), 2));
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  return geometry;
}

/** A slim furry body with a head and two feelers, along z. */
export function bodyShape(): BufferGeometry {
  const rings: [z: number, r: number, y: number][] = [[-0.2, 0.004, -0.012], [-0.14, 0.013, -0.01], [-0.05, 0.017, -0.004], [0, 0.019, 0], [0.05, 0.025, 0.002], [0.09, 0.02, 0.001], [0.105, 0.014, 0], [0.125, 0.018, 0.001], [0.145, 0.006, -0.002]];
  const around = 7;
  const [position, index]: [number[], number[]] = [[], []];
  for (const [z, r, y] of rings) for (let k = 0; k < around; k++) position.push(Math.cos((k / around) * Math.PI * 2) * r, y + Math.sin((k / around) * Math.PI * 2) * r, z);
  for (let n = 0; n < rings.length - 1; n++) for (let k = 0; k < around; k++) {
    const [a, b] = [n * around + k, n * around + ((k + 1) % around)];
    index.push(a, b, a + around, b, b + around, a + around);
  }
  for (const side of [-1, 1]) {
    const n = position.length / 3;
    position.push(side * 0.006, 0.008, 0.138, side * 0.012, 0.01, 0.136, side * 0.055, 0.05, 0.235, side * 0.063, 0.052, 0.232, side * 0.085, 0.058, 0.262, side * 0.092, 0.056, 0.252);
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4, n + 3, n + 5, n + 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
