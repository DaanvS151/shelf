/** The body under the clothes: where the joints are, for this age and in this pose. */
import type { HandKind, Pose } from './pose';
import { limb, type Joint, type Knot, type Paper, type Pen, type Turn } from './shape';

export type Age = 'child' | 'teen' | 'grown' | 'old';
export interface Build {
  /** 1 for a grown-up man. */
  high: number;
  head: number;
  torso: number;
  thigh: number;
  shin: number;
  arm: number;
  fore: number;
  /** Shoulders and hips. */
  wide: number;
  /** Arms and legs. */
  thick: number;
  stoop: number;
  /** 1 is stout, less than 0 thin. */
  stout: number;
}
export const buildOf = (age: Age, her: boolean, stout = 0): Build => {
  const of: Record<Age, Omit<Build, 'stout'>> = {
    child: { high: 0.66, head: 1.66, torso: 170, thigh: 122, shin: 122, arm: 62, fore: 62, wide: 0.92, thick: 0.86, stoop: 0 },
    teen: { high: 0.9, head: 1.42, torso: 188, thigh: 144, shin: 142, arm: 72, fore: 72, wide: 0.88, thick: 0.86, stoop: 0 },
    grown: { high: 1, head: 1.34, torso: 196, thigh: 146, shin: 144, arm: 78, fore: 74, wide: 1, thick: 1, stoop: 0 },
    old: { high: 0.93, head: 1.38, torso: 196, thigh: 138, shin: 138, arm: 78, fore: 74, wide: 1.02, thick: 0.96, stoop: 13 },
  };
  const b: Build = { ...of[age], stout };
  if (her) Object.assign(b, { high: b.high * (age === 'child' ? 0.98 : 0.95), wide: b.wide * 0.94, thick: b.thick * 0.8, arm: b.arm * 0.96, fore: b.fore * 0.96 });
  b.wide *= 1 + stout * 0.2;
  b.thick *= 1 + stout * 0.1;
  return b;
};

export type Point = [number, number];
export interface Leg {
  hip: Point;
  knee: Point;
  ankle: Point;
  bend: [number, number];
}
export interface Arm {
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  bend: [number, number];
}
/** Where everything is: the hips at 0,0. */
export interface Body {
  build: Build;
  pose: Pose;
  her: boolean;
  /** The chest: 0,0 is where the neck begins, y goes down to the hips, and it leans along. */
  chest: Turn;
  /** The head: 0,0 is its middle, 84 from the crown to the chin. */
  head: Turn;
  near: Arm;
  far: Arm;
  legs: [Leg, Leg];
  /** From how high the clothes hang with the legs, instead of the back. */
  bent: boolean;
}

const go = ([x, y]: Point, deg: number, far: number): Point => [x + Math.sin((deg * Math.PI) / 180) * far, y + Math.cos((deg * Math.PI) / 180) * far];

export function bodyOf(build: Build, pose: Pose, her: boolean): Body {
  const { torso, wide, stoop } = build;
  const upright = pose.seat !== 'bed' && (pose.lean ?? 0) > -40;
  const lean = (pose.lean ?? 0) + (upright ? stoop : 0);
  const on = (deg: number, [u, v]: Point): Point => {
    const a = (deg * Math.PI) / 180;
    return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
  };
  const neck = on(lean, [0, -torso]);
  const from = (p: Point): Point => { const [x, y] = on(lean, p); return [neck[0] + x, neck[1] + y]; };
  const tilt = lean * 0.62 + (pose.head ?? 0);
  const [hx, hy] = on(tilt, [4, -46 * build.head]);
  const nape = from([0, 0]);
  const arm = (shoulder: Point, bend: [number, number]): Arm => {
    const elbow = go(shoulder, bend[0], build.arm);
    return { shoulder, elbow, wrist: go(elbow, bend[1], build.fore), bend };
  };
  const leg = (x: number, bend: [number, number]): Leg => {
    const knee = go([x, 0], bend[0], build.thigh);
    return { hip: [x, 0], knee, ankle: go(knee, bend[1], build.shin), bend };
  };
  const across = her ? 32 : 40;
  return {
    build, pose, her,
    chest: { x: neck[0], y: neck[1], rot: lean, wide },
    head: { x: nape[0] + hx, y: nape[1] + hy, rot: tilt, size: build.head },
    near: arm(from([-across * wide, her ? 32 : 38]), pose.near),
    far: arm(from([(across + 6) * wide, her ? 34 : 40]), pose.far),
    legs: [leg(-13 * wide, pose.legs[0]), leg(13 * wide, pose.legs[1])],
    bent: Math.max(pose.legs[0][0], pose.legs[1][0]) - lean > 50 || pose.seat !== undefined,
  };
}

const mid = (a: Point, b: Point, t = 0.5): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** An arm as deep as it is in its sleeve: so wide at the shoulder, the elbow and the wrist, and until how far it goes. */
export function armLimb({ shoulder, elbow, wrist }: Arm, wide: [number, number, number], to = 1, from = 0): Joint[] {
  const all: Joint[] = [[...shoulder, wide[0]], [...mid(shoulder, elbow, 0.55), (wide[0] + wide[1]) / 2], [...elbow, wide[1]], [...mid(elbow, wrist, 0.5), (wide[1] + wide[2]) / 2], [...wrist, wide[2]]];
  return part(all, from, to);
}
export function legLimb({ hip, knee, ankle }: Leg, wide: [number, number, number], to = 1, from = 0): Joint[] {
  const all: Joint[] = [[...hip, wide[0]], [...mid(hip, knee, 0.55), (wide[0] + wide[1]) / 2 + 1], [...knee, wide[1]], [...mid(knee, ankle, 0.4), (wide[1] * 0.62 + wide[2] * 0.38)], [...ankle, wide[2]]];
  return part(all, from, to);
}
/** The piece of a limb between two spots on it, 0 to 1. */
function part(all: Joint[], from: number, to: number): Joint[] {
  const far = all.map((q, n) => (n ? Math.hypot(q[0] - all[n - 1][0], q[1] - all[n - 1][1]) : 0));
  const total = far.reduce((a, b) => a + b, 0);
  const at = (t: number): Joint => {
    let left = t * total;
    for (let n = 1; n < all.length; n++) {
      if (left <= far[n] || n === all.length - 1) { const f = Math.min(1, left / far[n]); return all[n].map((v, i) => all[n - 1][i] + (v - all[n - 1][i]) * f) as Joint; }
      left -= far[n];
    }
    return all[0];
  };
  let sum = 0;
  const between = all.filter((_, n) => { sum += far[n]; return sum > from * total + 4 && sum < to * total - 4; });
  return [from > 0 ? at(from) : all[0], ...between, to < 1 ? at(to) : all.at(-1)!];
}

/** How far a foot is turned: whoever sits on the ground or runs has it at an angle. */
export const footOf = ({ bend }: Leg): number => (Math.abs(bend[1]) < 16 ? 0 : Math.max(-70, Math.min(70, -bend[1] * (bend[1] < 0 ? 0.85 : 0.6))));
/** A shoe under a leg. */
export function shoe(pen: Pen, it: Leg, { size = 1, of = 'dark', high = 0, bare = false }: { size?: number; of?: Paper; high?: number; bare?: boolean } = {}): void {
  const { ankle, bend } = it;
  pen.at({ x: ankle[0], y: ankle[1], rot: bend[1] > 60 ? -bend[1] : footOf(it), size }, (p) => p.add(bare ? 'skin' : of, bare ? '-9,-12! -11,4 -11,14! 24,14 34,11 28,4 12,-2 9,-12!' : `-13,${-14 - high}! -15,2 -15,15! 0,14 14,14 40,15! 45,10 36,2 20,-4 12,${-14 - high}!`));
}
/** `deg`: which way the lower arm goes. */
export function hand(pen: Pen, wrist: Point, deg: number, kind: HandKind, size = 1, of: Paper = 'skin'): void {
  const shape = {
    fist: '-9,-6! -11,6 -8,18 2,22 11,16 12,5 8,-6!',
    open: '-8,-8! -9,8 -9,20 -4,31 3,34 7,26 8,18 13,22 15,15 11,5 8,-8!',
    flat: '-8,-8! -9,6 -7,20 -2,34 4,35 8,22 9,8 8,-8!',
    point: '-9,-7! -11,6 -8,18 -2,22 1,42! 7,42! 9,20 13,10 8,-7!',
  }[kind];
  pen.at({ x: wrist[0], y: wrist[1], rot: -deg, size }, (p) => p.add(of, shape));
}
export { limb };
export type { Knot };
