/** One loop past the shelves: out of its place, down along the books, close by whoever watches, and home. */
import { CatmullRomCurve3, Quaternion, Vector3 } from 'three';
import { clamp, mix, smooth } from '../kit';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** Seen from the spot where it stands, in metres. */
const WAY = [
  [0, 0, 0],
  [0.004, 0.026, 0.085],
  [0.045, 0.035, 0.14],
  [0.08, -0.01, 0.155],
  [0.096, -0.085, 0.175],
  [0.072, -0.15, 0.2],
  [0.022, -0.175, 0.225],
  [-0.038, -0.135, 0.21],
  [-0.058, -0.05, 0.18],
  [-0.046, 0.025, 0.15],
  [-0.01, 0.034, 0.11],
  [0, 0.012, 0.05],
  [0, 0, 0],
] as const;

const STEPS = 90;

export class Flight {
  readonly at = new Vector3();
  readonly turn = new Quaternion();
  private readonly curve = new CatmullRomCurve3(WAY.map((p) => new Vector3(...p)), false, 'centripetal');
  /** Which way it heads at every step, without jumps: once round by the end. */
  private readonly heading: number[] = [];
  private readonly q = new Quaternion();

  constructor() {
    this.curve.arcLengthDivisions = 160;
    const way = new Vector3();
    for (let n = 0; n <= STEPS; n++) {
      this.curve.getTangentAt(clamp(n / STEPS, 0.02, 0.96), way);
      let turn = Math.atan2(way.x, way.z);
      const before = this.heading.at(-1) ?? 0;
      while (turn - before > Math.PI) turn -= 2 * Math.PI;
      while (turn - before < -Math.PI) turn += 2 * Math.PI;
      this.heading.push(turn);
    }
  }

  private towards(share: number): number {
    const at = clamp(share) * STEPS;
    const n = Math.min(STEPS - 1, Math.floor(at));
    const flying = mix(this.heading[n], this.heading[n + 1], at - n);
    // It sets off facing us, and turns to face us again while it brakes.
    return mix(flying * smooth(0, 0.16, share), -2 * Math.PI, smooth(0.8, 0.985, share));
  }

  /** How far before its own spot it is by then. */
  ahead(share: number): number {
    return this.curve.getPointAt(clamp(share), this.at).z;
  }

  /** `share` of the way from 0 to 1; `lean` is how far it lies forward. */
  place(share: number, lean: number) {
    this.curve.getPointAt(clamp(share), this.at);
    const turning = (this.towards(share + 0.02) - this.towards(share - 0.02)) / 0.04;
    const bank = clamp(-turning * 0.075, -0.85, 0.85) * smooth(0, 0.12, share) * smooth(1, 0.86, share);
    this.turn.setFromAxisAngle(Y, this.towards(share)).multiply(this.q.setFromAxisAngle(Z, bank)).multiply(this.q.setFromAxisAngle(X, lean));
  }
}
