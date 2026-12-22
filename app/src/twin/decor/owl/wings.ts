/** Two wings: how each feather lies when they are folded, and where it goes when they open and beat. */
import { Quaternion, Vector3 } from 'three';
import { mix, smooth } from '../kit';
import { onBody } from './body';
import { mottled } from './coat';
import { lie, type Feather } from './plumage';

/** How a wing is held. Angles in radians, up towards the owl's back. */
export interface Hold {
  /** 0 folded, 1 spread. */
  open: number;
  /** How far the arm is lifted towards the head. */
  raise: number;
  /** The beat, at the shoulder and at the tip, which always comes a little later. */
  beat: number;
  tip: number;
}

export interface Plume extends Feather {
  side: 1 | -1;
  /** On the spread wing: out along the arm, forward of it, above it; and where its tip points (0 is outward, a quarter back is -PI / 2). */
  spread: [out: number, ahead: number, above: number, aim: number];
}

const SPAN = 0.07;
const SHOULDER = new Vector3(0.029, 0.0605, -0.007);
const DEG = Math.PI / 180;

interface Row {
  many: number;
  /** On the folded wing, from its front edge to its back: degrees round the body, and height, of the roots and of the tips. */
  root: [round: number, y: number, round: number, y: number];
  tip: [round: number, y: number, round: number, y: number];
  off: number;
  wide: number;
  long: [number, number];
  /** On the spread wing, from the tip of the wing to the body. */
  out: [number, number];
  ahead: [number, number];
  above: number;
  aim: [number, number];
  tints: string[];
}

const ROWS: Row[] = [
  // the long ones of the hand, the ones of the arm, three rows of coverts, the lining, and the edge
  { many: 8, root: [70, 0.037, 116, 0.04], tip: [116, 0.0075, 152, 0.0085], off: 0.0016, wide: 0.0108, long: [0.047, 0.041], out: [0.0665, 0.043], ahead: [0.004, 0], above: 0, aim: [14, -74], tints: ['#8d765b', '#78624c'] },
  { many: 7, root: [62, 0.046, 138, 0.05], tip: [84, 0.0205, 150, 0.0225], off: 0.003, wide: 0.0118, long: [0.038, 0.032], out: [0.043, 0.006], ahead: [-0.001, -0.002], above: 0.0004, aim: [-78, -96], tints: ['#836c54', '#6d5847'] },
  { many: 8, root: [57, 0.0545, 142, 0.057], tip: [70, 0.037, 148, 0.04], off: 0.0042, wide: 0.0108, long: [0.021, 0.018], out: [0.061, 0.007], ahead: [0.003, 0], above: 0.0013, aim: [-34, -92], tints: ['#9c8469', '#725c4a'] },
  { many: 7, root: [54, 0.0615, 140, 0.063], tip: [60, 0.049, 142, 0.0515], off: 0.0047, wide: 0.0104, long: [0.0135, 0.0125], out: [0.055, 0.008], ahead: [0.005, 0.002], above: 0.0021, aim: [-52, -90], tints: ['#7f6751', '#624e3f', '#9c8469'] },
  { many: 7, root: [57, 0.0675, 134, 0.0685], tip: [57, 0.0565, 138, 0.0575], off: 0.0045, wide: 0.0104, long: [0.012, 0.0115], out: [0.052, 0.008], ahead: [0.0075, 0.005], above: 0.0027, aim: [-60, -90], tints: ['#6d5846', '#876e57'] },
  { many: 7, root: [66, 0.052, 132, 0.054], tip: [78, 0.036, 138, 0.038], off: 0.0006, wide: 0.0112, long: [0.0185, 0.017], out: [0.057, 0.008], ahead: [0.0035, 0.001], above: -0.0014, aim: [-42, -92], tints: ['#c2af93', '#af997c'] },
  { many: 4, root: [64, 0.0375, 48, 0.0655], tip: [80, 0.026, 55, 0.0535], off: 0.0044, wide: 0.0078, long: [0.0165, 0.0145], out: [0.052, 0.014], ahead: [0.0078, 0.0068], above: 0.0008, aim: [-4, -14], tints: ['#cab89b'] },
];

export function wing(side: 1 | -1): Plume[] {
  const out: Plume[] = [];
  const [at, tip, up] = [new Vector3(), new Vector3(), new Vector3()];
  ROWS.forEach((row, r) => {
    for (let n = 0; n < row.many; n++) {
      const t = n / (row.many - 1);
      const [round, y] = [mix(row.root[0], row.root[2], t) * DEG, mix(row.root[1], row.root[3], t)];
      onBody(round, y, row.off, at);
      onBody(round, y, row.off + 0.002, up).sub(at);
      onBody(mix(row.tip[0], row.tip[2], t) * DEG, mix(row.tip[1], row.tip[3], t), row.off + 0.0012, tip).sub(at);
      for (const v of [at, tip, up]) v.x *= side;
      const long = mix(row.long[0], row.long[1], t);
      out.push({
        side,
        at: at.clone(),
        turn: lie(new Quaternion(), tip, up, 0),
        size: new Vector3(row.wide, long, row.wide * 0.75),
        colour: mottled(1000 + r * 20 + n, row.tints),
        part: side > 0 ? 'right' : 'left',
        late: 0.3 + 0.4 * (at.y / 0.07),
        spread: [mix(row.out[0], row.out[1], t), mix(row.ahead[0], row.ahead[1], t), row.above, mix(row.aim[0], row.aim[1], t) * DEG],
      });
    }
  });
  return out;
}

const [x, y, up, root, tip] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [ax, ay, au] = [new Vector3(), new Vector3(), new Vector3()];

/** Where this feather is while the wing is held like that. */
export function plume(f: Plume, hold: Hold, at: Vector3, turn: Quaternion) {
  const [out, ahead, above, aim] = f.spread;
  const share = out / SPAN;
  // It opens from the shoulder to the tip and folds the other way round.
  const open = smooth(0.35 * share, 0.6 + 0.4 * share, hold.open);
  if (open <= 0) {
    at.copy(f.at);
    turn.copy(f.turn);
    return;
  }
  const [c, s] = [Math.cos(hold.raise), Math.sin(hold.raise)];
  ax.set(f.side * c, s, 0);
  ay.set(-f.side * s, c, 0);
  au.set(0, 0, -1);
  // The arm bends evenly from the shoulder to the tip.
  const bend = (hold.tip - hold.beat) / SPAN;
  const angle = hold.beat + bend * out;
  const [far, high] = Math.abs(bend) < 1e-3 ? [Math.cos(angle) * out, Math.sin(angle) * out] : [(Math.sin(angle) - Math.sin(hold.beat)) / bend, (Math.cos(hold.beat) - Math.cos(angle)) / bend];
  x.copy(ax).multiplyScalar(Math.cos(angle)).addScaledVector(au, Math.sin(angle));
  up.copy(ax).multiplyScalar(-Math.sin(angle)).addScaledVector(au, Math.cos(angle));
  y.copy(ay);
  root.set(SHOULDER.x * f.side, SHOULDER.y, SHOULDER.z).addScaledVector(ax, far).addScaledVector(au, high).addScaledVector(y, ahead).addScaledVector(up, above);
  // The hand fans out last: until then its feathers hang down from the arm like the others.
  const fan = mix(Math.min(aim, -1.4), aim, smooth(0.35, 1, open));
  tip.copy(x).multiplyScalar(Math.cos(fan)).addScaledVector(y, Math.sin(fan));
  lie(turn, tip, up, 0);
  if (open < 1) {
    turn.slerp(f.turn, 1 - open);
    root.lerp(f.at, 1 - open);
    root.x += f.side * 0.012 * Math.sin(Math.PI * open);
  }
  at.copy(root);
}
