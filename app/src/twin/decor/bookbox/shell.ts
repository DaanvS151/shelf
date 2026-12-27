/** The box that passes for four old books in a pile: their spines, the hole behind the third of them, and the drawer that comes out of it. */
import { BoxGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chance, shaded, smooth, type Shade } from '../kit';
import { skin } from '../owl/shapes';

/** How high each book is, of the whole pile, from the top one down; and how much narrower. */
const BOOKS = [
  { high: 0.29, less: 0, leather: '#2b1713' },
  { high: 0.23, less: 0.004, leather: '#1b3552' },
  { high: 0.23, less: 0.003, leather: '#5a1c14' },
  { high: 0.25, less: 0.006, leather: '#1c3023' },
] as const;
/** The one that is a drawer. */
export const DRAWER = 2;
const ROUND = 0.0085; // how far a spine bulges

export interface Pile {
  w: number;
  h: number;
  d: number;
}

/** Where a book lies in the pile: its foot and its height. */
export function layer({ h }: Pile, n: number): { foot: number; high: number } {
  const under = BOOKS.slice(n + 1).reduce((sum, b) => sum + b.high, 0);
  return { foot: under * h, high: BOOKS[n].high * h };
}

const white: Shade = [1, 1, 1];

/** The round back of book `n`, with the hollow grooves beside its raised bands. It looks towards +z and ends at `d / 2`. */
function back(pile: Pile, n: number): BufferGeometry {
  const { foot, high } = layer(pile, n);
  const w = pile.w - BOOKS[n].less;
  const from = BOOKS.slice(0, n).reduce((sum, b) => sum + b.high, 0);
  const lip = 0.0006;
  const round = skin(48, 12, (u, v, out) => {
    const turn = (v - 0.5) * Math.PI * 0.94;
    const band = BANDS[n].reduce((most, at) => Math.max(most, Math.exp(-(((u - at) * w) ** 2) / 0.0000016)), 0);
    return out.set((u - 0.5) * w, foot + high / 2 + Math.sin(turn) * (high / 2 - lip), pile.d / 2 - ROUND + Math.cos(turn) * (ROUND - 0.0009 + band * 0.0009));
  });
  const uv = round.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (from + (1 - uv.getY(i)) * BOOKS[n].high));
  return shaded(round, (at) => {
    const v = (at.y - foot) / high;
    return [white, 0.35 + 0.65 * smooth(0, 0.16, v) * smooth(1, 0.84, v)];
  });
}

/** Where the raised bands are, along the spine. */
const BANDS = [
  [0.07, 0.36, 0.65, 0.93],
  [0.07, 0.36, 0.65, 0.93],
  [0.07, 0.36, 0.65, 0.93],
  [0.13, 0.38, 0.62, 0.87],
];

const solid = (tint: Shade, open: number, w: number, h: number, d: number, x: number, y: number, z: number) => {
  const box = new BoxGeometry(w, h, d);
  box.translate(x, y, z);
  const uv = box.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.002, 0.002); // a corner of the picture that is white
  return shaded(box, () => [tint, open]);
};

/** Everything that stays: three books, and the two ends and the dark back of the third. */
export function pile(size: Pile): BufferGeometry {
  const { d } = size;
  const parts: BufferGeometry[] = [];
  const deep = d - ROUND;
  for (let n = 0; n < BOOKS.length; n++) {
    const { foot, high } = layer(size, n);
    const { less, leather } = BOOKS[n];
    const w = size.w - less;
    if (n !== DRAWER) {
      parts.push(back(size, n), solid(leather, 0.75, w, high - 0.0012, deep, 0, foot + high / 2, -ROUND / 2));
      continue;
    }
    for (const side of [-1, 1]) parts.push(solid(leather, 0.75, 0.004, high, deep, side * (w / 2 - 0.002), foot + high / 2, -ROUND / 2));
    parts.push(solid('#0a0605', 0.1, w - 0.004, high, 0.002, 0, foot + high / 2, -d / 2 + 0.003));
  }
  return mergeGeometries(parts)!;
}

/** The drawer as it stands in the pile: the back of the third book, and a tray behind it. */
export function drawer(size: Pile): { front: BufferGeometry; tray: BufferGeometry; floor: number; w: number; d: number } {
  const { foot, high } = layer(size, DRAWER);
  const w = size.w - BOOKS[DRAWER].less - 0.0092;
  const d = size.d - ROUND - 0.006;
  const z = size.d / 2 - ROUND - d / 2;
  const [thick, rim] = [0.0026, high - 0.006];
  const wood: Shade = '#6b4527';
  const wall = (ww: number, dd: number, x: number, zz: number) => solid(wood, 0.8, ww, rim, dd, x, foot + 0.0014 + rim / 2, zz);
  return {
    front: mergeGeometries([back(size, DRAWER), solid(BOOKS[DRAWER].leather, 0.6, w + 0.008, high - 0.0014, 0.003, 0, foot + high / 2, size.d / 2 - ROUND - 0.0005)])!,
    tray: mergeGeometries([
      wall(thick, d, -w / 2, z),
      wall(thick, d, w / 2, z),
      wall(w, thick, 0, z - d / 2 + thick / 2),
      solid('#7a1826', 0.55, w, 0.0016, d, 0, foot + 0.0022, z),
      // The cloth goes up along the walls.
      ...[-1, 1].map((side) => solid('#7a1826', 0.6, 0.0008, rim * 0.86, d - 0.006, side * (w / 2 - thick / 2 - 0.0005), foot + 0.002 + rim * 0.43, z)),
      solid('#7a1826', 0.6, w - 0.006, rim * 0.86, 0.0008, 0, foot + 0.002 + rim * 0.43, z - d / 2 + thick + 0.0005),
    ])!,
    floor: foot + 0.003,
    w,
    d,
  };
}

// ---------------------------------------------------------------------------- the leather

const GOLD = '#d9b45c';

/** Four spines under each other, as a binder tooled them in gold. As colour, or as relief. */
export function leather(pen: CanvasRenderingContext2D, relief: boolean) {
  const { width: w, height: h } = pen.canvas;
  let top = 0;
  BOOKS.forEach(({ high, leather: tone }, n) => {
    const tall = high * h;
    pen.save();
    pen.beginPath();
    pen.rect(0, top, w, tall);
    pen.clip();
    pen.translate(0, top);
    pen.fillStyle = relief ? '#808080' : tone;
    pen.fillRect(0, 0, w, tall);
    // Pores and creases.
    for (let k = 0; k < 1500; k++) {
      const [x, y] = [chance(k + n * 7.1) * w, chance(k * 1.7 + n * 3.3) * tall];
      pen.fillStyle = chance(k + 0.5) > 0.5 ? 'rgba(255,235,215,0.06)' : 'rgba(0,0,0,0.2)';
      pen.beginPath();
      pen.ellipse(x, y, 1 + 3 * chance(k + 0.2), 0.8 + 1.2 * chance(k + 0.7), chance(k + 0.9) * 3, 0, Math.PI * 2);
      pen.fill();
    }
    pen.strokeStyle = pen.fillStyle = relief ? '#3a3a3a' : GOLD;
    pen.lineCap = pen.lineJoin = 'round';
    tooled(pen, n, w, tall);
    pen.restore();
    top += tall;
  });
  // The corner that the sides take their colour from.
  if (!relief) {
    pen.fillStyle = '#fff';
    pen.fillRect(0, h - 6, 6, 6);
  }
}

function tooled(pen: CanvasRenderingContext2D, n: number, w: number, tall: number) {
  const [low, up] = [tall * 0.2, tall * 0.8];
  for (const at of BANDS[n]) {
    for (const off of [-0.017, 0.017]) {
      pen.lineWidth = 3;
      pen.beginPath();
      for (let y = 0; y <= tall; y += 4) pen.lineTo((at + off) * w + (n === 2 ? 3 * Math.sin(y * 0.3) : 0), y);
      pen.stroke();
    }
  }
  for (let k = 0; k < 3; k++) {
    const x = ((BANDS[n][k] + BANDS[n][k + 1]) / 2) * w;
    const y = tall / 2;
    [frame, lozenge, clover, ribbon][n](pen, x, y, w * (n === 3 ? 0.095 : 0.105), (up - low) / 2);
  }
}

type Motif = (pen: CanvasRenderingContext2D, x: number, y: number, a: number, b: number) => void;

/** A frame with a leaf that curls out of every corner. */
const frame: Motif = (pen, x, y, a, b) => {
  pen.lineWidth = 3.4;
  pen.strokeRect(x - a, y - b, a * 2, b * 2);
  pen.lineWidth = 4.4;
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      pen.beginPath();
      pen.moveTo(x + i * a * 0.9, y + j * b * 0.84);
      pen.bezierCurveTo(x + i * a * 0.3, y + j * b * 0.95, x + i * a * 0.14, y + j * b * 0.3, x + i * a * 0.46, y + j * b * 0.26);
      pen.bezierCurveTo(x + i * a * 0.66, y + j * b * 0.26, x + i * a * 0.62, y + j * b * 0.62, x + i * a * 0.46, y + j * b * 0.54);
      pen.stroke();
    }
};

const lozenge: Motif = (pen, x, y, a, b) => {
  for (const [size, wide] of [[0.9, 3.6], [0.5, 2.4]]) {
    pen.lineWidth = wide;
    pen.beginPath();
    pen.moveTo(x - a * 0.5 * size, y);
    pen.quadraticCurveTo(x - a * 0.1 * size, y - b * 0.18 * size, x, y - b * size);
    pen.quadraticCurveTo(x + a * 0.1 * size, y - b * 0.18 * size, x + a * 0.5 * size, y);
    pen.quadraticCurveTo(x + a * 0.1 * size, y + b * 0.18 * size, x, y + b * size);
    pen.quadraticCurveTo(x - a * 0.1 * size, y + b * 0.18 * size, x - a * 0.5 * size, y);
    pen.stroke();
  }
};

/** Four leaves on a cross. */
const clover: Motif = (pen, x, y, _a, b) => {
  pen.lineWidth = 4;
  for (let k = 0; k < 4; k++) {
    pen.save();
    pen.translate(x, y);
    pen.rotate((k * Math.PI) / 2);
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.bezierCurveTo(b * 0.75, -b * 0.75, b * 1.25, -b * 0.3, b * 0.92, 0);
    pen.bezierCurveTo(b * 1.25, b * 0.3, b * 0.75, b * 0.75, 0, 0);
    pen.stroke();
    pen.beginPath();
    pen.arc(b * 0.6, 0, b * 0.09, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
  }
};

/** A frame like a scalloped ribbon. */
const ribbon: Motif = (pen, x, y, a, b) => {
  pen.lineWidth = 3.4;
  pen.beginPath();
  const step = 13;
  for (let k = 0; k * step < a * 2; k++) for (const j of [-1, 1]) (pen.moveTo(x - a + k * step, y + j * b), pen.arc(x - a + (k + 0.5) * step, y + j * b, step / 2, Math.PI, 0, j > 0));
  for (let k = 0; k * step < b * 2 - 4; k++) for (const i of [-1, 1]) (pen.moveTo(x + i * a, y - b + k * step), pen.arc(x + i * a, y - b + (k + 0.5) * step, step / 2, -Math.PI / 2, Math.PI / 2, i > 0));
  pen.stroke();
};
