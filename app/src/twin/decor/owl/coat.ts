/** Where the feathers of the body and the head go. */
import { Color, Quaternion, Vector3 } from 'three';
import { chance, mix, smooth } from '../kit';
import { DISH, dishes, onBody, onSkull, SKULL } from './body';
import { lie, type Feather } from './plumage';

const PALE = '#cab89b';
const FAWN = '#9c8469';
const BROWN = '#765f48';
const UMBER = '#574537';
const DOWN = new Vector3(0, -1, 0);

/** One of these colours, a little lighter or darker: no two pieces of wood are the same. */
export function mottled(n: number, tints: readonly string[]): Color {
  return new Color(tints[Math.floor(chance(n * 3 + 1) * tints.length)]).multiplyScalar(0.84 + 0.34 * chance(n * 7 + 2));
}

const feather = (part: Feather['part'], late: number, at: Vector3, tip: Vector3, up: Vector3, raised: number, size: [number, number, number], colour: Color): Feather => ({
  at: at.clone(),
  turn: lie(new Quaternion(), tip, up, raised),
  size: new Vector3(...size),
  colour,
  part,
  late,
});

export function coat(): Feather[] {
  return [...breast(), ...below(), ...tail(), ...cap(), ...dishes.flatMap((_, n) => face(n))];
}

/** Rows of tiles from the feet up, each half a step on from the one below. */
function breast(): Feather[] {
  const out: Feather[] = [];
  const [at, up, tip] = [new Vector3(), new Vector3(), new Vector3()];
  [20, 23, 24, 24, 23, 21, 18].forEach((many, row) => {
    const y = mix(0.0185, 0.0665, row / 6);
    for (let n = 0; n < many; n++) {
      const round = ((n + (row % 2) / 2) / many) * Math.PI * 2;
      onBody(round, y, 0.0003, at);
      onBody(round, y - 0.004, 0.0003, tip).sub(at);
      onBody(round, y, 0.002, up).sub(at);
      const id = row * 40 + n;
      const front = Math.cos(round) > 0.3;
      out.push(feather('body', row / 10, at, tip, up, 0.16, [0.0122 + 0.0015 * chance(id), 0.0148, 0.0095], mottled(id, front ? [PALE, FAWN, FAWN] : [BROWN, UMBER, BROWN])));
    }
  });
  return out;
}

/** Soft down underneath, from between the legs to the tail: it shows when the owl flies away from us. */
function below(): Feather[] {
  return [4, 5, 5, 4].flatMap((many, row) =>
    Array.from({ length: many }, (_, n) => {
      const x = (n - (many - 1) / 2) * 0.0106;
      const z = 0.027 - row * 0.0125;
      const bowl = (x * x + z * z) / 0.0009; // it is hollow in the middle, so the owl stands flat
      const at = new Vector3(x, 0.0052 + 0.0042 * bowl, z);
      return feather('body', 0, at, new Vector3(x * 4, 0.06, -1), new Vector3(-x * 16, -1, -z * 9), 0.05, [0.0158, 0.021, 0.0075], mottled(230 + row * 5 + n, [PALE, FAWN, PALE]));
    }),
  );
}

function tail(): Feather[] {
  return [-2, -1, 0, 1, 2].map((n) => {
    const off = Math.abs(n);
    const at = new Vector3(n * 0.0052, 0.027 - off * 0.0006, -0.0335 + off * 0.0009);
    const one = feather('body', 0, at, new Vector3(n * 0.1, -1, -0.5), new Vector3(n * 0.12, 0.5, -1), 0, [0.0118, 0.0262, 0.0075], mottled(260 + n, [BROWN, FAWN]));
    return Object.assign(one, { fan: n * -0.2 });
  });
}

/** The feathers of the head stream away from the beak, over the crown, and then down the neck. */
function cap(): Feather[] {
  const out: Feather[] = [];
  const [at, up, tip] = [new Vector3(), new Vector3(), new Vector3()];
  for (let row = 0; row < 12; row++) {
    const away = 0.44 + row * 0.235;
    const many = Math.max(5, Math.round(Math.sin(away) * 24));
    for (let n = 0; n < many; n++) {
      const round = ((n + (row % 2) / 2) / many) * Math.PI * 2;
      onSkull(away, round, 0.0004, at);
      const inFace = at.z > 0.004 && dishes.some((d) => Math.hypot(at.x - d.middle.x, at.y - d.middle.y) < DISH * 0.94);
      if (inFace || at.y < SKULL.at.y - 0.021) continue;
      onSkull(away + 0.03, round, 0.0004, tip).sub(at).normalize();
      onSkull(away, round, 0.002, up).sub(at).normalize();
      tip.lerp(DOWN, smooth(1.2, 2, away));
      tip.addScaledVector(up, -tip.dot(up)); // along the skull, not into it
      const id = 300 + row * 40 + n;
      const chin = Math.cos(round) < -0.55 && away < 1.7;
      out.push(feather('head', 0.62 + 0.3 * Math.max(0, Math.cos(round)), at, tip, up, 0.17, [0.0102, 0.0118, 0.0085], mottled(id, chin ? [PALE] : [BROWN, UMBER, BROWN, FAWN])));
    }
  }
  return out;
}

/** A dark ruff round the dish, and a pale brow over it. */
function face(which: number): Feather[] {
  const { middle, x, y, out: front } = dishes[which];
  const side = which ? 1 : -1;
  const out: Feather[] = [];
  const on = (turn: number, share: number, off: number) =>
    middle.clone().addScaledVector(x, side * Math.cos(turn) * share * DISH).addScaledVector(y, Math.sin(turn) * share * DISH).addScaledVector(front, off);
  const many = 17;
  for (let n = 0; n < many; n++) {
    const turn = (((n + 0.5) / many) * 1.5 - 0.75) * Math.PI;
    const tip = on(turn, 1, -0.5 * DISH).sub(middle);
    out.push(feather('head', 0.7, on(turn, 0.93, 0.0004), tip, front, 0.1, [0.0066, 0.0074, 0.006], mottled(700 + n + which * 30, [UMBER, UMBER, BROWN])));
  }
  for (let n = 0; n < 7; n++) {
    const t = n / 6;
    const turn = mix(0.96, 0.27, t) * Math.PI;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    // Along the rim, and up a little.
    const tip = new Vector3().addScaledVector(x, side * (s + c * 0.3)).addScaledVector(y, 0.42 - c + s * 0.3).addScaledVector(front, -0.14);
    out.push(feather('head', 0.8, on(turn, 0.96, mix(0.0034, 0.0018, t)), tip, new Vector3(side * 0.1, 0.4, 1), 0.14, [0.0066, mix(0.0092, 0.0128, t), 0.0062], mottled(800 + n, [PALE, '#d8caae'])));
  }
  return out;
}
