/** The body under the clothes: where the joints are, for this age and in this pose. */
import type { Print } from './clothes';
import type { HandKind, Pose } from './pose';
import { dim, limb, type Joint, type Knot, type Paper, type Pen, type Turn } from './shape';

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
    child: { high: 0.74, head: 1.66, torso: 170, thigh: 122, shin: 122, arm: 62, fore: 62, wide: 0.92, thick: 0.86, stoop: 0 },
    teen: { high: 0.9, head: 1.42, torso: 188, thigh: 144, shin: 142, arm: 72, fore: 72, wide: 0.88, thick: 0.86, stoop: 0 },
    grown: { high: 1, head: 1.34, torso: 196, thigh: 146, shin: 144, arm: 78, fore: 74, wide: 1, thick: 1, stoop: 0 },
    old: { high: 0.93, head: 1.38, torso: 196, thigh: 138, shin: 138, arm: 78, fore: 74, wide: 1.02, thick: 0.96, stoop: 13 },
  };
  const b: Build = { ...of[age], stout };
  if (her) Object.assign(b, { high: b.high * (age === 'child' ? 0.98 : 0.95), wide: b.wide * 0.94, thick: b.thick * 0.8, arm: b.arm * 0.96, fore: b.fore * 0.96 });
  // Whoever is only a little round hardly differs; whoever is stout is so all over.
  b.wide *= 1 + stout * (stout > 0.6 ? 0.27 : 0.2);
  b.thick *= 1 + stout * (stout > 0.6 ? 0.17 : 0.1);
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
  /** What is printed on their clothes, if that comes with a pattern. */
  print?: Print;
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

/** So much of the neck one sees between the collar and the chin. */
const NECK = 9;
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
  const [hx, hy] = on(tilt, [4, -46 * build.head - NECK]);
  const nape = from([0, 0]);
  const arm = (shoulder: Point, bend: [number, number]): Arm => {
    const elbow = go(shoulder, bend[0], build.arm);
    return { shoulder, elbow, wrist: go(elbow, bend[1], build.fore), bend };
  };
  const leg = (x: number, bend: [number, number]): Leg => {
    const knee = go([x, 0], bend[0], build.thigh);
    return { hip: [x, 0], knee, ankle: go(knee, bend[1], build.shin), bend };
  };
  const across = her ? 33 : 43;
  return {
    build, pose, her,
    chest: { x: neck[0], y: neck[1], rot: lean, wide },
    head: { x: nape[0] + hx, y: nape[1] + hy, rot: tilt, size: build.head },
    near: arm(from([-across * wide, her ? 31 : 35]), pose.near),
    far: arm(from([(across + 3) * wide, her ? 33 : 37]), pose.far),
    legs: [leg(-13 * wide, pose.legs[0]), leg(13 * wide, pose.legs[1])],
    bent: Math.max(pose.legs[0][0], pose.legs[1][0]) - lean > 50 || pose.seat !== undefined,
  };
}

const mid = (a: Point, b: Point, t = 0.5): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** A spot in front of a limb that goes that way, or behind it (less than 0). */
export const beyond = ([x, y]: Point, deg: number, far: number): Point => [x + Math.cos((deg * Math.PI) / 180) * far, y - Math.sin((deg * Math.PI) / 180) * far];
/** An arm in its sleeve: so wide at the shoulder, the elbow and the wrist, and until how far it goes. It swells a little under the elbow and gets slim towards the hand. */
export function armLimb({ shoulder, elbow, wrist }: Arm, wide: [number, number, number], to = 1, from = 0): Joint[] {
  const all: Joint[] = [[...shoulder, wide[0]], [...mid(shoulder, elbow, 0.55), wide[0] * 0.4 + wide[1] * 0.6], [...elbow, wide[1]], [...mid(elbow, wrist, 0.32), wide[1] * 0.86 + wide[2] * 0.14], [...mid(elbow, wrist, 0.72), wide[1] * 0.26 + wide[2] * 0.74], [...wrist, wide[2]]];
  return part(all, from, to);
}
/** The thigh is round in front, and the calf behind. */
export function legLimb({ hip, knee, ankle, bend }: Leg, wide: [number, number, number], to = 1, from = 0): Joint[] {
  const curve = Math.max(0, wide[1] - wide[2]);
  const all: Joint[] = [
    [...hip, wide[0]], [...beyond(mid(hip, knee, 0.5), bend[0], curve * 0.12), wide[0] * 0.5 + wide[1] * 0.5 + 2], [...knee, wide[1]],
    [...beyond(mid(knee, ankle, 0.32), bend[1], -curve * 0.2), wide[1] * 0.88 + wide[2] * 0.12], [...beyond(mid(knee, ankle, 0.7), bend[1], -curve * 0.06), wide[1] * 0.24 + wide[2] * 0.76], [...ankle, wide[2]],
  ];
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
/** A shoe under a leg: laced, or `slim`, a pump with a small heel that shows the instep. */
export function shoe(pen: Pen, it: Leg, { size = 1, of = 'dark', high = 0, bare = false, slim = false, under = 'skin' }: { size?: number; of?: Paper; high?: number; bare?: boolean; slim?: boolean; /** What is in it. */ under?: Paper } = {}): void {
  const { ankle, bend } = it;
  pen.at({ x: ankle[0], y: ankle[1], rot: bend[1] > 60 ? -bend[1] : footOf(it), size }, (p) => {
    if (bare) p.add(under, '-9,-14! -10,-2 -15,8 -11,15! 2,14 14,15! 34,15 38,10! 30,5 16,-1 9,-14!');
    else if (slim) p.add(under, '-8,-14! -10,2 -8,10! 24,12! 22,3 12,-3 8,-14!').add(of, '-10,-5! -15,2 -14,15! -8,15! -5,8! 6,12 18,15! 38,15 42,11 34,5 25,1! 14,8 0,5!');
    else if (high) p.add(of, `-16,${-14 - high}! -15,-4 -18,8 -16,15! -4,15! -2,12! 12,15! 40,15 45,10! 38,2 22,-4 15,${-14 - high}!`);
    else p.add(of, '-13,-15! -14,-4 -17,8 -16,15! -4,15! -2,12! 12,15! 40,15 45,10! 38,2 22,-3 13,-15!');
  });
}
const FINGERS: Record<HandKind, [hand: string, lines: string[]]> = {
  fist: ['-8,-12! -8,-3 -12,6 -11,17 -5,24 5,23 11,17 12,7 8,-3 8,-12!', ['-10,8,2 -2,10,3 3,8,2', '-10,15,2 -2,17,3 4,15,2']],
  three: ['-8,-12! -8,-3 -13,5 -13,16 -11,22! -14,48 -11,54 -7,51! -4.6,32! -3.6,57 0,62 3.6,57! 4.6,32! 8,51 12,54 14.5,48 10.5,22! 13,14 11,4 8,-12!', ['-10,15,2 -1,11,3.4 9,14,2', '4,20,2 -2,17,3 -8,20,2']],
  open: ['-7.5,-12! -7.5,-2 -11,8 -10,20 -8,32 -4,38 0,33! 1,40 6,37 7,27! 7.5,20! 12,26 17,24 16,14 11,4 7.5,-12!', ['0,21,1.6 0.5,28,3 0,35,2']],
  flat: ['-7.5,-12! -8,2 -9,14 -6,28 -1,39 4,40 7,30 8,20! 13,24 16,20 14,10 8,0 7.5,-12!', ['0,20,1.6 0,27,2.8 2,35,2']],
  point: ['-8,-12! -8,-3 -12,6 -11,16 -6,22 0,22! 1.5,42 4.5,46 8,42 9,20! 14,16 13,6 8,-12!', ['-10,9,2 -4,11,3 1,9,2', '-10,15,2 -4,17,3 1,15,2']],
};
/** `deg`: which way the lower arm goes. The thumb is on the side of the face. */
export function hand(pen: Pen, wrist: Point, deg: number, kind: HandKind, size = 1, of: Paper = 'skin'): void {
  const [shape, lines] = FINGERS[kind];
  pen.at({ x: wrist[0], y: wrist[1], rot: -deg, size }, (p) => { p.add(of, shape); if (!of.endsWith('-')) p.line(dim(of), ...lines); });
}
export { limb };
export type { Knot };
