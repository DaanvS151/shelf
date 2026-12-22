/** One loop past the shelves: out of its place, down along the books, close by whoever watches, and home. */
import { CatmullRomCurve3, Quaternion, Vector3 } from 'three';
import { clamp, mix, smooth } from '../kit';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** Seen from the spot where it stands, in metres. */
const WAY = [
  [0, 0, 0],
  [0.005, 0.03, 0.09],
  [0.08, 0.045, 0.17],
  [0.195, -0.02, 0.22],
  [0.275, -0.14, 0.27],
  [0.26, -0.27, 0.34],
  [0.14, -0.33, 0.39],
  [-0.01, -0.27, 0.37],
  [-0.1, -0.12, 0.3],
  [-0.115, 0.03, 0.22],
  [-0.07, 0.08, 0.17],
  [-0.01, 0.045, 0.115],
  [0, 0.014, 0.05],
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
