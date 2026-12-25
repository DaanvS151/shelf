/** What comes down in a scene, or flies up: rain, snow, leaves, sparks. Small bits of paper, each kind drawn at once. */
import { BufferGeometry, CircleGeometry, Color, DoubleSide, Euler, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, RingGeometry, Vector3 } from 'three';
import { dice } from './draw';
import type { Falls } from './scene';

type Cut = 'round' | 'streak' | 'flake' | 'leaf' | 'petal' | 'spark' | 'ring' | 'bubble';
interface Kind {
  cut: Cut;
  count: number;
  /** How large, from the smallest to the largest. */
  size: [number, number];
  colours: string[];
  /** Widths of a page a second; less than nothing goes up. */
  speed: number;
  sway: number;
  spins: number;
  /** Comes and goes, like a firefly. */
  blinks?: boolean;
  clear?: number;
  /** Doesn't fall, but opens on the ground where a drop fell. */
  lands?: boolean;
}
const KINDS: Record<Falls, Kind[]> = {
  rain: [
    { cut: 'streak', count: 70, size: [0.07, 0.1], colours: ['#dbe8f0', '#b4cbda'], speed: 1.9, sway: 0, spins: 0, clear: 0.6 },
    { cut: 'streak', count: 60, size: [0.035, 0.055], colours: ['#c4d6e2', '#9db6c8'], speed: 1.4, sway: 0, spins: 0, clear: 0.45 },
    { cut: 'ring', count: 26, size: [0.03, 0.055], colours: ['#e6f0f5'], speed: 0.9, sway: 0, spins: 0, clear: 0.5, lands: true },
  ],
  snow: [
    { cut: 'round', count: 80, size: [0.009, 0.017], colours: ['#ffffff', '#eef4fb'], speed: 0.13, sway: 0.05, spins: 0 },
    { cut: 'flake', count: 34, size: [0.03, 0.052], colours: ['#ffffff', '#f4f8ff', '#e3ecf8'], speed: 0.1, sway: 0.07, spins: 0.7 },
  ],
  leaves: [{ cut: 'leaf', count: 30, size: [0.034, 0.056], colours: ['#d9892f', '#b5502a', '#d9b04a', '#8a6b32', '#c4683a'], speed: 0.2, sway: 0.16, spins: 2.2 }],
  petals: [{ cut: 'petal', count: 38, size: [0.022, 0.034], colours: ['#f7c9d0', '#fbe3e4', '#efa9b6'], speed: 0.14, sway: 0.12, spins: 1.6 }],
  embers: [{ cut: 'spark', count: 40, size: [0.008, 0.018], colours: ['#ffb14a', '#ff7a2e', '#ffd98a'], speed: -0.22, sway: 0.06, spins: 2, blinks: true }],
  fireflies: [
    { cut: 'round', count: 22, size: [0.05, 0.07], colours: ['#e8f07a'], speed: -0.015, sway: 0.16, spins: 0, blinks: true, clear: 0.2 },
    { cut: 'round', count: 22, size: [0.013, 0.019], colours: ['#fff3b0', '#f2fa9c'], speed: -0.015, sway: 0.16, spins: 0, blinks: true },
  ],
  dust: [{ cut: 'round', count: 36, size: [0.006, 0.01], colours: ['#ffe9c0', '#fff5dd'], speed: 0.02, sway: 0.08, spins: 0.6, blinks: true }],
  bubbles: [{ cut: 'bubble', count: 30, size: [0.014, 0.034], colours: ['#c9eef2', '#e6fafa'], speed: -0.16, sway: 0.04, spins: 0, clear: 0.75 }],
  stars: [{ cut: 'spark', count: 34, size: [0.012, 0.024], colours: ['#fff3c9', '#ffffff'], speed: 0.015, sway: 0.03, spins: 0.3, blinks: true }],
};
const HIGH = 1.15;

/** Flat pieces out of triangles, one wide: x y z after x y z. */
const flat = (corners: number[]) => new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
/** A shape round its middle, as a fan. */
const fan = (ring: [number, number, number?][]) => flat(ring.flatMap((a, n) => { const b = ring[(n + 1) % ring.length]; return [0, 0, 0, a[0], a[1], a[2] ?? 0, b[0], b[1], b[2] ?? 0]; }));
const CUTS: Record<Cut, () => BufferGeometry> = {
  round: () => new CircleGeometry(0.5, 12),
  // Slanting, thick below: a drop that is pulled out.
  streak: () => flat([-0.035, -0.5, 0, 0.035, -0.5, 0, 0.13, 0.5, 0]),
  // Six arms with barbs, as one cuts them out of folded paper.
  flake: () => flat(Array.from({ length: 6 }, (_, n) => {
    const [c, s] = [Math.cos((n * Math.PI) / 3), Math.sin((n * Math.PI) / 3)];
    const bar = (x1: number, y1: number, x2: number, y2: number, w: number) => {
      const l = Math.hypot(x2 - x1, y2 - y1);
      const [a, b] = [(-(y2 - y1) / l) * w, ((x2 - x1) / l) * w];
      return [[x1 + a, y1 + b], [x1 - a, y1 - b], [x2 - a, y2 - b], [x1 + a, y1 + b], [x2 - a, y2 - b], [x2 + a, y2 + b]].flatMap(([x, y]) => [x * c - y * s, x * s + y * c, 0]);
    };
    return [...bar(0, 0, 0.5, 0, 0.04), ...bar(0.25, 0, 0.4, 0.15, 0.03), ...bar(0.25, 0, 0.4, -0.15, 0.03)];
  }).flat()),
  // Folded along its vein.
  leaf: () => fan([[-0.62, 0, 0.02], [-0.5, 0, 0], [-0.25, 0.22, 0.1], [0.1, 0.24, 0.11], [0.5, 0, 0], [0.1, -0.24, 0.11], [-0.25, -0.22, 0.1], [-0.5, 0, 0]]),
  petal: () => fan([[-0.5, 0, 0], [-0.1, 0.26, 0.06], [0.3, 0.3, 0.12], [0.5, 0.12, 0.08], [0.4, 0, 0.05], [0.5, -0.12, 0.08], [0.3, -0.3, 0.12], [-0.1, -0.26, 0.06]]),
  spark: () => fan(Array.from({ length: 8 }, (_, n) => { const r = n % 2 ? 0.17 : 0.5; return [r * Math.cos((n * Math.PI) / 4), r * Math.sin((n * Math.PI) / 4)]; })),
  ring: () => new RingGeometry(0.4, 0.5, 20).rotateX(-Math.PI / 2),
  bubble: () => new RingGeometry(0.36, 0.5, 18),
};

interface Bit {
  x: number;
  y: number;
  z: number;
  pace: number;
  turn: number;
  size: number;
}

export class Fall {
  readonly mesh = new Group();
  private readonly all: { kind: Kind; mesh: InstancedMesh<BufferGeometry, MeshBasicMaterial>; bits: Bit[] }[];

  constructor(what: Falls, seed: string) {
    this.all = KINDS[what].map((kind) => {
      // The glow of a firefly goes where the firefly goes.
      const d = dice(seed + what + (kind.blinks ? '' : kind.cut + kind.size[0]));
      const mesh = new InstancedMesh(CUTS[kind.cut](), new MeshBasicMaterial({ side: DoubleSide, transparent: true, opacity: kind.clear ?? 1, depthWrite: false }), kind.count);
      mesh.frustumCulled = false;
      this.mesh.add(mesh);
      const bits = Array.from({ length: kind.count }, (_, n): Bit => {
        mesh.setColorAt(n, colour.set(kind.colours[Math.floor(d() * kind.colours.length)]));
        const [x, y, z, pace, turn, size] = [d(), d(), d(), d(), d(), d()];
        return { x: (x * 2 - 1) * 0.88, y: y * HIGH, z: (z * 2 - 1) * 0.56, pace: 0.7 + pace * 0.6, turn: turn * 7, size: kind.size[0] + (kind.size[1] - kind.size[0]) * size };
      });
      return { kind, mesh, bits };
    });
  }

  /** @param open nothing falls in a book that is half shut */
  step(time: number, open: number) {
    const there = Math.max(0, (open - 0.7) / 0.3);
    this.mesh.visible = there > 0;
    if (!there) return;
    for (const { kind, mesh, bits } of this.all) {
      bits.forEach((b, n) => {
        const s = time * 0.7 * b.pace + b.turn;
        if (kind.lands) {
          // A ring on the water or on the wet ground: it opens, and is gone.
          const t = (time * kind.speed * b.pace + b.turn) % 1;
          at.set(b.x, 0.006, b.z);
          mesh.setMatrixAt(n, placed.compose(at, facing.identity(), size.setScalar(there * b.size * (t < 0.75 ? t / 0.75 : (1 - t) * 4))));
          return;
        }
        const y = (((b.y - (time * kind.speed * b.pace) / HIGH) % HIGH) + HIGH) % HIGH;
        // Rain slants, and lands to the left of where it came from.
        const slant = kind.cut === 'streak' ? (y - HIGH / 2) * 0.095 : 0;
        at.set(b.x + slant + Math.sin(s) * kind.sway, y, b.z + Math.cos(s * 0.8) * kind.sway * 0.4);
        facing.setFromEuler(turn.set(kind.spins * s, kind.spins * s * 0.7, kind.spins ? s : 0));
        // Small where it comes from and where it goes to, so nothing pops up.
        const edge = Math.min(1, y / 0.07, (HIGH - y) / 0.12);
        size.setScalar(b.size * there * edge * (kind.blinks ? 0.35 + 0.65 * Math.max(0, Math.sin(s * 2.3)) : 1));
        mesh.setMatrixAt(n, placed.compose(at, facing, size));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const { mesh } of this.all) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}
const colour = new Color();
const [at, size] = [new Vector3(), new Vector3()];
const facing = new Quaternion();
const turn = new Euler();
const placed = new Matrix4();
