/** The chessboard for its own page: squares of two woods in a dark frame. In the room there is a whole table. */
import { BufferAttribute, BufferGeometry, type CanvasTexture, type Mesh } from 'three';
import { chance, type Kit } from '../kit';
import { SQUARE } from './men';

/** From the middle to the outer edge. */
export const EDGE = 0.26;
const SIZE = 1024;
const FIELD = SQUARE * 8;

/** Fills the shape that is drawn with wood: a colour, and the grain in it. */
function plank(pen: CanvasRenderingContext2D, grain: CanvasPattern, colour: string, turned: boolean, scale: number, n: number) {
  pen.save();
  pen.clip();
  pen.fillStyle = colour;
  pen.fillRect(0, 0, SIZE, SIZE);
  pen.globalCompositeOperation = 'multiply';
  if (turned) pen.rotate(Math.PI / 2);
  pen.scale(scale, scale);
  pen.translate(chance(n) * 256, chance(n + 0.5) * 256);
  pen.fillStyle = grain;
  pen.fillRect(-4 * SIZE, -4 * SIZE, 8 * SIZE, 8 * SIZE);
  pen.restore();
}

export function boardOf(kit: Kit, grain: CanvasTexture): Mesh {
  const px = SIZE / (EDGE * 2);
  const inner = (EDGE - FIELD / 2) * px;
  const square = SQUARE * px;
  const map = kit.drawn(SIZE, SIZE, (pen) => {
    const pattern = pen.createPattern(grain.image as HTMLCanvasElement, 'repeat')!;
    // Four planks, sawn at an angle where they meet.
    for (let n = 0; n < 4; n++) {
      const corners = [[0, 0], [SIZE, 0], [SIZE - inner, inner], [inner, inner]].map(([x, y]) => [[x, y], [SIZE - y, x], [SIZE - x, SIZE - y], [y, SIZE - x]][n]);
      pen.beginPath();
      for (const [x, y] of corners) pen.lineTo(x, y);
      pen.closePath();
      plank(pen, pattern, '#4a2f22', n % 2 === 0, 0.8, n + 70);
    }
    for (let n = 0; n < 64; n++) {
      const [x, y] = [inner + (n % 8) * square, inner + (n >> 3) * square];
      pen.beginPath();
      pen.rect(x, y, square, square);
      const light = (n + (n >> 3)) % 2 === 0;
      plank(pen, pattern, light ? '#dba852' : '#5f3721', false, 0.5, n);
      // Not every plank is as dark as the next.
      pen.fillStyle = `rgba(${chance(n + 9) > 0.5 ? '255,236,200' : '30,12,4'},${0.09 * chance(n + 5)})`;
      pen.fillRect(x, y, square, square);
    }
    pen.strokeStyle = 'rgba(24,10,4,0.5)';
    pen.lineWidth = 0.8;
    pen.beginPath();
    for (let n = 0; n <= 8; n++) {
      pen.moveTo(inner + n * square, inner);
      pen.lineTo(inner + n * square, SIZE - inner);
      pen.moveTo(inner, inner + n * square);
      pen.lineTo(SIZE - inner, inner + n * square);
    }
    pen.stroke();
  });
  return kit.mesh(slab(), kit.surface({ map, tinted: true, rough: 0.36 }));
}

/** The slab under it, with a rounded edge and a hollow below that. */
function slab(): BufferGeometry {
  // Distance from the middle, height, how the outside looks up there, and how open it lies.
  const edge = [
    [EDGE - 0.003, 0, 1, 1], [EDGE - 0.0009, -0.0009, 0.7, 1], [EDGE, -0.003, 0, 0.95], [EDGE, -0.009, 0, 0.85],
    [EDGE - 0.002, -0.0105, -0.4, 0.5], [EDGE - 0.004, -0.013, 0.2, 0.45], [EDGE - 0.0045, -0.02, 0, 0.6], [EDGE - 0.006, -0.022, -0.7, 0.25],
  ];
  const [position, normal, color, uv, index]: number[][] = [[], [], [], [], []];
  const corner = (x: number, y: number, z: number, n: [number, number, number], open: number, fold = 0) => {
    position.push(x, y, z);
    normal.push(...n);
    color.push(1, 1, 1, open);
    const [u, v] = [x, z].map((at) => 0.5 + (Math.sign(at) * Math.min(Math.abs(at), EDGE - 0.001 - (Math.abs(at) > EDGE - 0.007 ? fold : 0))) / (EDGE * 2));
    uv.push(u, 1 - v);
    return position.length / 3 - 1;
  };
  const e = edge[0][0];
  const top = [[-e, e], [e, e], [e, -e], [-e, -e]].map(([x, z]) => corner(x, 0, z, [0, 1, 0], 1));
  index.push(top[0], top[1], top[2], top[0], top[2], top[3]);
  for (let side = 0; side < 4; side++) {
    const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
    let last: number[] = [];
    for (const [r, y, up, open] of edge) {
      const flat = Math.sqrt(1 - up * up);
      const row = [-1, 1].map((end) => corner(r * c - end * r * s, y, r * s + end * r * c, [c * flat, up, s * flat], open, -y));
      if (last.length) index.push(last[0], last[1], row[0], last[1], row[1], row[0]);
      last = row;
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 4], ['uv', uv, 2]] as const) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  geometry.setIndex(index);
  return geometry;
}
