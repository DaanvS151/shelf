/**
 * The Persian slipper of "The Musgrave Ritual", with the tobacco in its toe end. Watson only says that it is one:
 * the rest is how such slippers were made, with a turned-up toe and gold thread on red.
 * It points along +x and stands on y = 0; its heel is at `-LONG / 2`.
 */
import { type BufferGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chance, mix, shaded, smooth, type Shade } from '../kit';
import { limb, skin, through } from '../owl/shapes';

export const LONG = 0.17;
const REACH = 0.235; // along the sole, with the curl of the toe

/** Half as wide as the foot, and how high the upper stands above the sole, from heel to tip. */
const width = through([[0, 0.0015], [0.012, 0.0095], [0.035, 0.0165], [0.08, 0.0225], [0.18, 0.0255], [0.34, 0.0245], [0.5, 0.029], [0.62, 0.0275], [0.74, 0.0165], [0.86, 0.0075], [0.95, 0.0036], [1, 0.0012]]);
const height = through([[0, 0.014], [0.2, 0.015], [0.4, 0.029], [0.52, 0.034], [0.64, 0.0265], [0.76, 0.0155], [0.86, 0.0085], [0.95, 0.0042], [1, 0.0012]]);

/** The line under the foot: level, a little hollow, and at the toe up and back over itself. */
const STEPS = 240;
const line: { x: number; y: number; turn: number }[] = [];
{
  let [x, y] = [-LONG / 2, 0.0012];
  for (let n = 0; n <= STEPS; n++) {
    const s = n / STEPS;
    const turn = 3.75 * smooth(0.6, 1.06, s) ** 1.25;
    line.push({ x, y, turn });
    x += (Math.cos(turn) * REACH) / STEPS;
    y += (Math.sin(turn) * REACH) / STEPS;
  }
}
function under(s: number) {
  const at = Math.min(Math.max(s, 0), 1) * STEPS;
  const n = Math.min(STEPS - 1, Math.floor(at));
  const [a, b] = [line[n], line[n + 1]];
  return { x: mix(a.x, b.x, at - n), y: mix(a.y, b.y, at - n), turn: mix(a.turn, b.turn, at - n) };
}
/** A point `side` beside the line and `up` above it. */
function place(s: number, side: number, up: number, out: Vector3) {
  const { x, y, turn } = under(s);
  return out.set(x - Math.sin(turn) * up, y + Math.cos(turn) * up, side);
}

/** Where the upper begins: at the sides near the heel, over the foot only half-way. */
const mouth = (round: number) => mix(0.035, 0.47, Math.sin(round * Math.PI) ** 1.7);

const upper = (less: number) => (u: number, v: number, out: Vector3) => {
  const s = mix(mouth(u), 1, v);
  const turn = u * Math.PI;
  const [w, h] = [Math.max(width(s) - less, 0.0004), Math.max(height(s) - less, 0.0004)];
  return place(s, Math.cos(turn) * w, 0.002 + Math.sin(turn) ** 0.86 * h, out);
};

/** Red outside, with the gold thread in its picture. */
export function outside(): BufferGeometry {
  return shaded(skin(36, 64, (u, v, out) => upper(0)(1 - u, v, out)), (at) => [[1, 1, 1], 0.55 + 0.45 * smooth(0, 0.012, at.y)]);
}

/** What has one colour: the lining, the sole, the edge, and the little ball at the tip. */
export function plain(): BufferGeometry {
  const lining = skin(24, 40, upper(0.0012));
  const foot = skin(10, 90, (u, v, out) => place(v * 0.985, (1 - 2 * u) * Math.max(width(v * 0.985) - 0.001, 0.0003), 0.0021, out));
  // The leather under it, with a low heel.
  const sole = skin(16, 110, (u, v, out) => {
    const turn = u * Math.PI * 2;
    const w = width(v) + 0.0012;
    const heel = 0.0035 * smooth(0.27, 0.22, v);
    return place(v, Math.cos(turn) * w, 0.0004 - Math.max(0, Math.sin(turn)) * (0.0016 + heel) + Math.max(0, -Math.sin(turn)) * 0.0016, out);
  });
  const edge = limb(
    Array.from({ length: 25 }, (_, n) => {
      const at = upper(-0.0002)(n / 24, 0, new Vector3());
      return [at.x, at.y, at.z, 0.0011] as const;
    }),
    6,
    72,
  );
  const tip = place(1, 0, 0, new Vector3());
  const ball = skin(12, 8, (u, v, out) => out.set(Math.cos(u * Math.PI * 2) * Math.sin(v * Math.PI), -Math.cos(v * Math.PI), -Math.sin(u * Math.PI * 2) * Math.sin(v * Math.PI)).multiplyScalar(0.0048).add(tip));
  const tinted = (shape: BufferGeometry, tint: Shade, open: number | ((at: Vector3) => number)) => shaded(shape, (at) => [tint, typeof open === 'number' ? open : open(at)]);
  return mergeGeometries([
    tinted(lining, '#c89a52', (at) => 0.15 + 0.6 * smooth(0.04, -0.02, at.x)),
    tinted(foot, '#b98945', (at) => 0.2 + 0.75 * smooth(0.035, -0.02, at.x)),
    tinted(sole, '#5b3a22', 0.7),
    tinted(edge, '#d8ab4a', 1),
    tinted(ball, '#d8ab4a', 1),
  ])!;
}

/** Shag, stuffed into the toe end: a heap of cut leaf that comes out towards the heel, over a dark core that fills the toe. */
export function tobacco(): BufferGeometry {
  const leaf: Shade[] = ['#8a5524', '#a86f28', '#6b3f1a', '#bb8436', '#7a4a1f'];
  /** The slope of the heap: `far` from its foot (0) to where the upper covers it (1), `side` from -1 to 1. */
  const heap = (far: number, side: number, out: Vector3) => {
    const s = mix(0.33, 0.6, far);
    const full = Math.sqrt(Math.max(0, 1 - side * side)) * (height(s) - 0.0035);
    return place(s, side * (width(s) - 0.002), 0.0025 + full * smooth(0, 0.62, far) * 0.92, out);
  };
  const core = shaded(skin(16, 14, (u, v, out) => heap(v, u * 2 - 1, out)), () => ['#4a2a10', 0.6]);
  const [from, up] = [new Vector3(), new Vector3()];
  const shreds = Array.from({ length: 330 }, (_, n) => {
    const [far, side] = [0.04 + 0.86 * chance(n + 0.1), (chance(n + 0.2) * 2 - 1) * 0.86];
    heap(far, side, from);
    up.set(0, 0.0004 + 0.0016 * chance(n + 0.3) * (1 - far), 0);
    from.add(up);
    const [turn, long, bend] = [chance(n + 0.4) * Math.PI * 2, 0.006 + 0.007 * chance(n + 0.5), 0.004 * (chance(n + 0.6) - 0.5)];
    const [x, z] = [Math.cos(turn) * long * 0.5, Math.sin(turn) * long * 0.5 * (1 - Math.abs(side) * 0.7)];
    // It lies along the slope, and its ends stick out a little.
    const slope = 0.75 * (1 - smooth(0.4, 0.7, far));
    const thick = 0.0005 + 0.0004 * chance(n + 0.8);
    return shaded(
      limb([[from.x - x, from.y - x * slope + 0.001 * chance(n + 0.7), from.z - z, thick * 0.7], [from.x + bend, from.y + bend * slope + 0.0009, from.z + bend * 0.5, thick], [from.x + x, from.y + x * slope, from.z + z, thick * 0.7]], 4, 4, 0.5),
      () => [leaf[n % leaf.length], 0.65 + 0.35 * chance(n + 0.9)],
    );
  });
  return mergeGeometries([core, ...shreds])!;
}

/** Gold thread on red: a border along the edge, a row of leaves that bend at the top, and stars between them. */
export function thread(pen: CanvasRenderingContext2D, relief: boolean) {
  const { width: w, height: h } = pen.canvas; // across the foot, and from the mouth (below) to the toe
  pen.fillStyle = relief ? '#404040' : '#8c1420';
  pen.fillRect(0, 0, w, h);
  if (!relief)
    for (let y = 0; y < h; y += 3) {
      pen.fillStyle = `rgba(${y % 2 ? '255,170,150' : '30,0,6'},0.07)`;
      pen.fillRect(0, y, w, 1.5);
    }
  const gold = relief ? '#fff' : '#e0b250';
  pen.lineCap = pen.lineJoin = 'round';
  pen.strokeStyle = pen.fillStyle = gold;
  // The border.
  for (const [up, wide] of [[14, 5], [40, 5]]) {
    pen.lineWidth = wide;
    pen.beginPath();
    pen.moveTo(0, h - up);
    pen.lineTo(w, h - up);
    pen.stroke();
  }
  for (let x = 13; x < w; x += 26) {
    pen.beginPath();
    pen.arc(x, h - 27, 5, 0, Math.PI * 2);
    pen.fill();
  }
  // Leaves, one large in the middle and smaller ones beside it.
  for (const [x, y, size, way] of [[0.5, 0.74, 78, 1], [0.27, 0.76, 50, -1], [0.73, 0.76, 50, 1], [0.38, 0.52, 40, -1], [0.62, 0.52, 40, 1], [0.5, 0.38, 38, 1], [0.1, 0.72, 30, -1], [0.9, 0.72, 30, 1]]) {
    pen.save();
    pen.translate(x * w, y * h);
    pen.scale((size / 78) * way * (w / 512), size / 78);
    leaf(pen, relief ? '#a0a0a0' : '#1d5f63', gold);
    pen.restore();
  }
  for (let n = 0; n < 26; n++) {
    const [x, y] = [((n % 5) + 0.5 + 0.5 * (Math.floor(n / 5) % 2)) / 5.5, 0.06 + 0.15 * Math.floor(n / 5)];
    pen.lineWidth = 2.6;
    for (let k = 0; k < 4; k++) {
      const [a, b] = [Math.cos((k * Math.PI) / 4) * 7, Math.sin((k * Math.PI) / 4) * 7];
      pen.beginPath();
      pen.moveTo(x * w - a, y * h - b);
      pen.lineTo(x * w + a, y * h + b);
      pen.stroke();
    }
  }
}

function leaf(pen: CanvasRenderingContext2D, inside: string, gold: string) {
  const drop = (k: number) => {
    pen.beginPath();
    pen.moveTo(26 * k, -74 * k);
    pen.bezierCurveTo(44 * k, -44 * k, -46 * k, -30 * k, -40 * k, 18 * k);
    pen.bezierCurveTo(-34 * k, 62 * k, 40 * k, 60 * k, 40 * k, 14 * k);
    pen.bezierCurveTo(40 * k, -20 * k, 2 * k, -34 * k, 26 * k, -74 * k);
    pen.closePath();
  };
  pen.fillStyle = inside;
  drop(1);
  pen.fill();
  pen.strokeStyle = gold;
  pen.lineWidth = 6;
  pen.stroke();
  pen.lineWidth = 3.4;
  drop(0.62);
  pen.stroke();
  pen.fillStyle = gold;
  pen.beginPath();
  pen.arc(0, 14, 7, 0, Math.PI * 2);
  pen.fill();
}
