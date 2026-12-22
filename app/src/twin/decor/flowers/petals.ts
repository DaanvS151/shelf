/** Silk petals: their shape, their picture, and how they stand together in a rose. */
import { BufferAttribute, BufferGeometry, type Texture } from 'three';
import { chance, mix, shaded, smooth, type Kit } from '../kit';

const GRID = 4;

/**
 * One petal of length 1. It stands on the origin along y, hollow towards -z, and its tip curls away towards +z.
 * `crease` makes the second kind differ from the first.
 */
export function petal(crease: number): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
    const [u, v] = [(i / GRID) * 2 - 1, j / GRID];
    const wide = mix(0.2, 0.56, smooth(0, 0.62, v)) * (1 - 0.18 * smooth(0.7, 1, v));
    const hollow = -0.3 * u * u * mix(0.5, 1, v) * (1 - 0.55 * smooth(0.6, 1, v));
    const belly = 0.2 * Math.sin(v * Math.PI * 0.85);
    const curl = 0.3 * smooth(0.62, 1.05, v) * (0.75 + 0.5 * Math.sin(u * 2.3 + crease));
    const folds = 0.055 * v * Math.sin(u * 5.2 + v * 2.6 + crease * 2.4) + 0.04 * v * Math.sin(u * 2.1 - v * 6 + crease * 5);
    position.push(u * wide + 0.03 * v * Math.sin(v * 5 + crease * 3), v * (1 - 0.1 * u * u) - 0.1 * smooth(0.7, 1, v), hollow + belly + curl + folds);
    uv.push((u + 1) / 2, v);
    if (i < GRID && j < GRID) {
      const a = j * (GRID + 1) + i;
      index.push(a, a + 1, a + GRID + 1, a + 1, a + GRID + 2, a + GRID + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Deep between the others it is dark; the tips catch the light.
  return shaded(geometry, (at) => [[1, 1, 1], mix(0.02, 1, smooth(0.05, 0.8, at.y))]);
}

/** Red silk with a frayed edge: thin there, so more light comes through. */
export const silk = (kit: Kit): Texture =>
  kit.drawn(192, 192, (pen) => {
    const [middle, foot] = [96, 190];
    const edge = (grow: number, rough: number) => {
      pen.beginPath();
      for (let n = 0; n <= 170; n++) {
        const a = (n / 170) * Math.PI * 2;
        const torn = rough * (0.45 * Math.sin(n * 0.61) + 0.3 * Math.sin(n * 1.33 + 2) + 0.35 * chance(n) + 1.7 * Math.max(0, Math.sin(n * 0.29 + 1)) ** 9);
        const [x, y] = [Math.sin(a), -Math.cos(a)];
        const wide = 88 - grow - torn;
        pen.lineTo(middle + Math.sign(x) * Math.abs(x) ** 0.8 * wide * (y > 0 ? 1 - 0.45 * y * y : 1), 98 + Math.sign(y) * Math.abs(y) ** 0.85 * (y > 0 ? foot - 98 : wide + 3));
      }
      pen.closePath();
    };
    edge(0, 5);
    pen.clip();
    const deep = pen.createLinearGradient(0, 190, 0, 0);
    deep.addColorStop(0, '#6e6060');
    deep.addColorStop(0.45, '#b4a6a6');
    deep.addColorStop(0.85, '#dcd2d2');
    deep.addColorStop(1, '#ffffff');
    pen.fillStyle = deep;
    pen.fillRect(0, 0, 192, 192);
    // Threads and creases that fan out from the foot.
    for (let n = 0; n < 90; n++) {
      const a = (chance(n) - 0.5) * 1.7;
      const long = 90 + chance(n + 100) * 110;
      pen.strokeStyle = n % 3 ? `rgba(70,40,44,${0.05 + chance(n + 200) * 0.14})` : `rgba(255,250,245,${0.05 + chance(n + 200) * 0.16})`;
      pen.lineWidth = 0.6 + chance(n + 300) * (n % 3 ? 2.6 : 1.2);
      pen.beginPath();
      pen.moveTo(middle + a * 14, foot);
      pen.quadraticCurveTo(middle + a * 34, foot - long * 0.5, middle + Math.sin(a) * long, foot - Math.cos(a) * long);
      pen.stroke();
    }
    // Broad soft crumples.
    pen.filter = 'blur(5px)';
    for (let n = 0; n < 12; n++) {
      pen.strokeStyle = n % 2 ? 'rgba(50,20,24,0.24)' : 'rgba(255,245,240,0.22)';
      pen.lineWidth = 7;
      pen.beginPath();
      const x = 20 + chance(n + 40) * 150;
      pen.moveTo(x, 20 + chance(n + 50) * 60);
      pen.lineTo(x + (chance(n + 60) - 0.5) * 70, 90 + chance(n + 70) * 50);
      pen.stroke();
    }
    pen.filter = 'none';
    edge(1.5, 5);
    pen.strokeStyle = 'rgba(255,236,226,0.75)';
    pen.lineWidth = 3;
    pen.stroke();
  });

/** A petal in its rose: turned round the heart, leaning out so far when the rose is open, and how large it is. */
export interface Leaf {
  round: number;
  leans: number;
  size: number;
  wide: number;
  /** Its foot's distance from the heart. */
  out: number;
  twist: number;
  tone: number;
  /** 0 opens first (outside), 1 last (the heart). */
  turn: number;
}

/** From the heart outwards: tight petals, then ever wider ones. */
const RINGS: [count: number, leans: number, size: number, out: number][] = [[3, 0.12, 0.66, 0.02], [4, 0.42, 0.8, 0.06], [5, 0.84, 0.96, 0.1], [5, 1.26, 1.06, 0.13]];

export function rose(seed: number, rings = RINGS.length): Leaf[] {
  const out: Leaf[] = [];
  RINGS.slice(0, rings).forEach(([count, leans, size, away], ring) => {
    for (let n = 0; n < count; n++) {
      const luck = (k: number) => chance(seed * 31 + ring * 7 + n * 3 + k) - 0.5;
      out.push({ round: ((n + ring * 0.5 + luck(1) * 0.5) / count) * Math.PI * 2 + seed, leans: leans + luck(2) * 0.34, size: size * (1 + luck(3) * 0.24), wide: 1 + luck(4) * 0.3, out: away, twist: luck(5) * 0.7, tone: mix(0.62, 1, ring / (RINGS.length - 1)) * (1 + luck(6) * 0.34), turn: 1 - (ring + n / count) / rings });
    }
  });
  return out;
}
