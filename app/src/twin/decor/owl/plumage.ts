/** All feathers of the owl in one draw call. Each is carved like a roof tile and lies half under the next. */
import { BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { chance, shaded, type Kit } from '../kit';
import { skin } from './shapes';

/** Where a feather sits: its root, the way its tip points, and which side is up. */
export interface Quill {
  at: Vector3;
  turn: Quaternion;
}

export interface Feather extends Quill {
  /** Width, length and how round it is. */
  size: Vector3;
  colour: Color;
  /** Moves with this part of the owl. */
  part: 'body' | 'head' | 'left' | 'right';
  /** When the ruffle gets here: 0 at the tail, 1 on the crown. */
  late: number;
  /** How far it turns aside when the tail spreads. */
  fan?: number;
}

const [across, along, over] = [new Vector3(), new Vector3(), new Vector3()];
const basis = new Matrix4();
const hinge = new Quaternion();

/** Turns a feather so that its tip points along `tip` and its upper side looks along `up`; `raised` lifts the tip. */
export function lie(turn: Quaternion, tip: Vector3, up: Vector3, raised: number): Quaternion {
  along.copy(tip).negate().normalize();
  over.copy(up).addScaledVector(along, -up.dot(along)).normalize();
  across.crossVectors(along, over);
  turn.setFromRotationMatrix(basis.makeBasis(across, along, over));
  return raised ? turn.multiply(hinge.set(-Math.sin(raised / 2), 0, 0, Math.cos(raised / 2))) : turn;
}

const SPREAD = [0.36, 0.5, 0.52, 0.45, 0.22];
const RISE = [0.1, 0.24, 0.26, 0.2, 0.06];

/** One unit long and wide, root at the origin, tip at y = -1. */
function tile(): BufferGeometry {
  const shape = skin(2, 4, (u, v, out) => {
    const row = Math.min(3, Math.floor((1 - v) * 4));
    const t = (1 - v) * 4 - row;
    const pick = (list: number[]) => list[row] + (list[row + 1] - list[row]) * t;
    const side = u * 2 - 1;
    return out.set(side * pick(SPREAD), v - 1 + side * side * 0.07 * (1 - v), pick(RISE) - side * side * 0.24);
  });
  return shaded(shape, (at) => {
    const root = Math.min(1, -at.y / 0.8);
    const light = (0.55 + 0.45 * root) * (at.y < -0.9 ? 1.16 : 1);
    return [[light, light, light], 0.12 + 0.88 * root ** 1.3];
  });
}

/** One feather as the knife left it: a dark flame along the shaft, a few cuts to each side, a pale edge. */
function pattern(pen: CanvasRenderingContext2D, relief: boolean) {
  const { width: w, height: h } = pen.canvas;
  pen.fillStyle = relief ? '#c8c8c8' : '#fdf5e8';
  pen.fillRect(0, 0, w, h);
  if (!relief) {
    const flame = pen.createLinearGradient(w * 0.12, 0, w * 0.88, 0);
    flame.addColorStop(0, 'rgba(54,36,24,0)');
    flame.addColorStop(0.32, 'rgba(54,36,24,0.34)');
    flame.addColorStop(0.5, 'rgba(44,28,18,0.62)');
    flame.addColorStop(0.68, 'rgba(54,36,24,0.34)');
    flame.addColorStop(1, 'rgba(54,36,24,0)');
    pen.fillStyle = flame;
    pen.beginPath();
    pen.moveTo(w * 0.1, 0);
    pen.bezierCurveTo(w * 0.1, h * 0.55, w * 0.3, h * 0.72, w * 0.5, h * 0.9);
    pen.bezierCurveTo(w * 0.7, h * 0.72, w * 0.9, h * 0.55, w * 0.9, 0);
    pen.fill();
    pen.filter = 'blur(2px)';
    pen.strokeStyle = 'rgba(48,32,20,0.42)';
    pen.lineWidth = h * 0.04;
    for (const y of [0.5, 0.66, 0.81]) {
      pen.beginPath();
      pen.moveTo(w * 0.04, h * (y + 0.05));
      pen.quadraticCurveTo(w * 0.3, h * (y + 0.035), w * 0.5, h * y);
      pen.quadraticCurveTo(w * 0.7, h * (y + 0.035), w * 0.96, h * (y + 0.05));
      pen.stroke();
    }
    pen.filter = 'none';
  }
  for (let n = 0; n < 17; n++) {
    const y = (n / 17) * h * 1.25 - h * 0.3;
    pen.strokeStyle = relief ? `rgba(0,0,0,${0.35 + 0.3 * chance(n)})` : `rgba(42,28,18,${0.12 + 0.14 * chance(n)})`;
    pen.lineWidth = relief ? 3 : 2;
    for (const side of [-1, 1]) {
      pen.beginPath();
      pen.moveTo(w * 0.5, y);
      pen.quadraticCurveTo(w * (0.5 + side * 0.22), y + h * 0.1, w * (0.5 + side * 0.5), y + h * 0.3);
      pen.stroke();
    }
  }
  pen.strokeStyle = relief ? '#000' : 'rgba(36,22,14,0.55)';
  pen.lineWidth = w * 0.04;
  pen.beginPath();
  pen.moveTo(w / 2, 0);
  pen.lineTo(w / 2, h * 0.93);
  pen.stroke();
}

export class Plumage {
  readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();

  constructor(kit: Kit, readonly feathers: Feather[]) {
    const [map, relief] = [false, true].map((r) => kit.drawn(96, 192, (pen) => pattern(pen, r), !r));
    const wood = kit.surface({ map, relief: { map: relief, height: 0.0005 }, rough: 0.74, tinted: true, both: true });
    this.mesh = new InstancedMesh(kit.keep(tile()), wood, feathers.length);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(feathers.length * 3), 3);
    feathers.forEach((f, n) => this.mesh.setColorAt(n, f.colour));
  }

  /** Puts one feather down. `raised` lifts its tip, in radians. */
  put(n: number, at: Vector3, turn: Quaternion, raised: number, parent: Matrix4) {
    this.turn.copy(turn);
    if (raised) this.turn.multiply(hinge.set(-Math.sin(raised / 2), 0, 0, Math.cos(raised / 2)));
    this.mesh.setMatrixAt(n, this.matrix.compose(at, this.turn, this.feathers[n].size).premultiply(parent));
  }

  done() {
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
