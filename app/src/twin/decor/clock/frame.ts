/** The frame of the clock: white paint that has come off in flakes, over the block that hangs on the wall. */
import type { BufferGeometry } from 'three';
import { chance, mix } from '../kit';
import { walls, type Point } from '../musicbox/shapes';

export const BORDER = 0.0535;
export const PAINT = [1024, 512] as const;
const [WIDE, HIGH] = PAINT;
const SOME = 250; // flakes that are painted in one go
const [LONG, ROUND] = [0.96, 0.145]; // metres of wood in the picture: along it, and round it from the wall to the glass

/** `back`: where the wall is. The front of the frame stands before the face. */
export function frame(w: number, h: number, back: number): BufferGeometry {
  const r = 0.0052;
  const bend = Array.from({ length: 5 }, (_, n): Point => [r * (1 - Math.cos((n / 4) * (Math.PI / 2))) - 0.0008, 0.0078 + r * Math.sin((n / 4) * (Math.PI / 2))]);
  const outline: Point[] = [[-0.0008, back], [-0.0008, 0.005], ...bend, [0.007, 0.013], [0.037, 0.0118], [0.0395, 0.0112], [0.0405, 0.0096], [0.0425, 0.0098], [0.0445, 0.0094], [0.052, 0.002], [BORDER, 0.0002]];
  return walls(w, h, 0.002, outline, (side, along, _up, path) => {
    const u = 0.5 + ((side > 1 ? -1 : 1) * along) / LONG;
    return [u, 1 - (path / ROUND + (side % 2)) / 2];
  }).rotateX(Math.PI / 2); // what went up now comes forward
}

/** Two strips of wood: for the short sides above, for the long ones below. It stops after every part, so others can go first. */
export function* flaking(pen: CanvasRenderingContext2D): Generator<void> {
  pen.fillStyle = '#ded8cc';
  pen.fillRect(0, 0, WIDE, HIGH);
  // Strokes of the brush, and dirt.
  for (let n = 0; n < 260; n++) {
    const [x, y] = [chance(n) * WIDE, chance(n + 0.5) * HIGH];
    pen.fillStyle = n % 3 ? `rgba(255,253,246,${0.1 + 0.16 * chance(n + 0.2)})` : `rgba(140,122,96,${0.05 + 0.1 * chance(n + 0.7)})`;
    pen.fillRect(x - 60, y, 60 + 200 * chance(n + 0.1), 1 + 2 * chance(n + 0.3));
  }
  const [across, round] = [WIDE / LONG, HIGH / 2 / ROUND];
  const patches: [x: number, y: number, r: number, seed: number][] = [];
  for (let n = 0; n < 70; n++) {
    // Most of it is gone along the edge, and here and there in the middle of the side.
    const strip = n % 2;
    const [x, y] = [chance(n + 3.1) * LONG, n % 5 < 2 ? 0.071 + 0.012 * (chance(n + 0.6) - 0.5) : chance(n + 0.4) * ROUND * 0.86];
    const wide = mix(0.004, 0.027, chance(n + 0.9) ** 1.5);
    for (let k = 0; k < 8 + wide * 1300; k++) {
      const [a, far] = [chance(n * 31 + k) * Math.PI * 2, wide * Math.sqrt(-0.9 * Math.log(chance(n * 17 + k + 0.5) * 0.98 + 0.01))];
      const top = y + Math.sin(a) * far * 0.8;
      if (top < 0.001 || top > ROUND - 0.014) continue;
      patches.push([(x + Math.cos(a) * far * 1.25) * across, (top + strip * ROUND) * round, mix(0.0007, 0.0062, chance(n * 7 + k) ** 2.2) * Math.exp(-far * 14), n * 13 + k]);
    }
  }
  const flakes = ([dx, dy]: Point, grow: number, tone: string, some: typeof patches) => {
    pen.beginPath();
    for (const [x, y, r, seed] of some) {
      for (let k = 0; k <= 9; k++) {
        const turn = (k / 9) * Math.PI * 2;
        const far = (r + grow) * mix(0.45, 1.25, chance(seed + (k % 9) * 0.37));
        const to: Point = [x + (Math.cos(turn) * far + dx) * across * 1.15, y + (Math.sin(turn) * far + dy) * round];
        if (k) pen.lineTo(...to);
        else pen.moveTo(...to);
      }
    }
    pen.fillStyle = tone;
    pen.fill('nonzero');
  };
  // The paint is thick: its edge catches the light on one side and throws a shadow on the other.
  const layers: [to: Point, grow: number, tone: string][] = [[[0.0004, 0.0005], 0.0003, '#f7f5f0'], [[0, 0], 0.0001, '#5d4a35'], [[0.0002, 0.0003], -0.0002, '#94795a']];
  for (const layer of layers) {
    for (let from = 0; from < patches.length; from += SOME) {
      yield;
      flakes(...layer, patches.slice(from, from + SOME));
    }
  }
  yield;
  pen.globalCompositeOperation = 'multiply';
  for (let n = 0; n < 160; n++) {
    pen.fillStyle = `rgba(150,128,100,${0.05 + 0.12 * chance(n + 5.5)})`;
    pen.fillRect(chance(n + 7) * WIDE, chance(n + 8) * HIGH, 40 + 160 * chance(n + 9), 1);
  }
  pen.globalCompositeOperation = 'source-over';
}
