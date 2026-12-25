/** What comes down in a scene, or flies up: rain, snow, leaves, sparks. Small bits of paper, all drawn at once. */
import { CircleGeometry, Color, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3, Euler } from 'three';
import { dice } from './draw';
import type { Falls } from './scene';

interface Kind {
  count: number;
  /** Wide and high. */
  size: [number, number];
  colours: string[];
  /** Widths of a page a second; less than nothing goes up. */
  speed: number;
  sway: number;
  spins: number;
  /** Comes and goes, like a firefly. */
  blinks?: boolean;
}
const KINDS: Record<Falls, Kind> = {
  rain: { count: 90, size: [0.005, 0.075], colours: ['#c9dbe8', '#a9c3d6'], speed: 1.7, sway: 0, spins: 0 },
  snow: { count: 90, size: [0.018, 0.018], colours: ['#ffffff', '#eef4fb'], speed: 0.13, sway: 0.05, spins: 1 },
  leaves: { count: 26, size: [0.04, 0.024], colours: ['#d9892f', '#b5502a', '#d9b04a', '#8a6b32'], speed: 0.2, sway: 0.16, spins: 2.2 },
  petals: { count: 34, size: [0.026, 0.02], colours: ['#f7c9d0', '#fbe3e4', '#efa9b6'], speed: 0.14, sway: 0.12, spins: 1.6 },
  embers: { count: 34, size: [0.012, 0.012], colours: ['#ffb14a', '#ff7a2e', '#ffd98a'], speed: -0.22, sway: 0.06, spins: 2, blinks: true },
  fireflies: { count: 22, size: [0.017, 0.017], colours: ['#ffee9a', '#e6f58a'], speed: -0.015, sway: 0.16, spins: 0.4, blinks: true },
  dust: { count: 36, size: [0.008, 0.008], colours: ['#ffe9c0', '#fff5dd'], speed: 0.02, sway: 0.08, spins: 0.6, blinks: true },
  bubbles: { count: 26, size: [0.02, 0.02], colours: ['#c9eef2', '#e6fafa'], speed: -0.16, sway: 0.04, spins: 0 },
  stars: { count: 30, size: [0.014, 0.014], colours: ['#fff3c9', '#ffffff'], speed: 0.015, sway: 0.03, spins: 0.3, blinks: true },
};
const ROUND = new Set<Falls>(['bubbles', 'snow', 'fireflies', 'dust']);
const HIGH = 1.15;

export class Fall {
  readonly mesh: InstancedMesh;
  private readonly kind: Kind;
  private readonly bits: { x: number; y: number; z: number; pace: number; turn: number }[];

  constructor(what: Falls, seed: string) {
    const kind = (this.kind = KINDS[what]);
    const d = dice(seed + what);
    const material = new MeshBasicMaterial({ side: DoubleSide, transparent: true, opacity: what === 'rain' ? 0.55 : what === 'bubbles' ? 0.6 : 1, depthWrite: false });
    this.mesh = new InstancedMesh(ROUND.has(what) ? new CircleGeometry(kind.size[0] / 2, 12) : new PlaneGeometry(...kind.size), material, kind.count);
    this.mesh.frustumCulled = false;
    this.bits = Array.from({ length: kind.count }, (_, n) => {
      this.mesh.setColorAt(n, colour.set(kind.colours[Math.floor(d() * kind.colours.length)]));
      return { x: (d() * 2 - 1) * 0.88, y: d() * HIGH, z: (d() * 2 - 1) * 0.56, pace: 0.7 + d() * 0.6, turn: d() * 7 };
    });
  }

  /** @param open nothing falls in a book that is half shut */
  step(time: number, open: number) {
    const { kind, bits, mesh } = this;
    const there = Math.max(0, (open - 0.7) / 0.3);
    mesh.visible = there > 0;
    if (!there) return;
    bits.forEach((b, n) => {
      const y = (((b.y - (time * kind.speed * b.pace) / HIGH) % HIGH) + HIGH) % HIGH;
      const s = time * 0.7 * b.pace + b.turn;
      at.set(b.x + Math.sin(s) * kind.sway, y, b.z + Math.cos(s * 0.8) * kind.sway * 0.4);
      facing.setFromEuler(turn.set(kind.spins * s, kind.spins * s * 0.7, kind.spins ? s : 0));
      // Small where it comes from and where it goes to, so nothing pops up.
      const edge = Math.min(1, y / 0.07, (HIGH - y) / 0.12);
      size.setScalar(there * edge * (kind.blinks ? 0.35 + 0.65 * Math.max(0, Math.sin(s * 2.3)) : 1));
      mesh.setMatrixAt(n, placed.compose(at, facing, size));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}
const colour = new Color();
const [at, size] = [new Vector3(), new Vector3()];
const facing = new Quaternion();
const turn = new Euler();
const placed = new Matrix4();
