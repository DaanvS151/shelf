/** What comes on top of the clothes: a cloak, a shawl, wings, chains; and what comes in the place of a leg or a hand. */
import { armLimb, legLimb, limb, type Arm, type Body, type Point } from './body';
import { footAt, type Change, type Outfit } from './clothes';
import { blob } from './faces';
import { knots as knotsOf, turned, type Joint, type Knot, type Paper, type Pen } from './shape';

type Draw = (p: Pen, b: Body) => void;
export interface Extra {
  /** How the clothes change for it. */
  dress?: Change;
  /** Behind everybody. */
  under?: Draw;
  /** Over the chest and the skirt. */
  on?: (p: Pen, b: Body, o: Outfit) => void;
  /** Over the head as well. */
  last?: Draw;
  /** Over the near sleeve too, but not over the hand. */
  over?: Draw;
  /** Instead of the near leg. */
  leg?: (p: Pen, b: Body, o: Outfit) => void;
  /** Instead of a hand. */
  hand?: (p: Pen, b: Body, a: Arm) => void;
}
const onChest = (draw: (p: Pen, b: Body) => void): Draw => (p, b) => void p.at(b.chest, (q) => draw(q, b));
const METAL: Paper = '#9aa3ab';
const GOLD: Paper = '#d3a13a';
const WOOD: Paper = '#7a5233';

export const EXTRAS: Record<string, Extra> = {
  cloak: {
    under: (p, b) => cloak(p, b),
    // Thrown open: over both shoulders, with a clasp under the chin.
    on: onChest((p, { her }) => p.add('third', her ? '6,-6! 20,-8! 38,8 50,26 50,60! 36,44 22,28 8,20!' : '6,-6! 20,-8! 44,8 62,26 64,66! 48,50 28,32 8,22!')),
    over: onChest((p, { her }) => p.add('third', her ? '-20,-12! -6,0 14,8! 10,22! -10,32 -28,50 -44,84 -58,122! -68,100 -64,50 -46,12' : '-22,-12! -6,0 14,8! 10,24! -12,34 -34,54 -54,88 -70,128! -82,104 -78,50 -56,12').fold('main', her ? '-20,8,2 -42,34,5 -56,92,2' : '-22,8,2 -50,36,6 -68,98,2').dots(GOLD, 8, [13, 13])),
  },
  wings: { under: (p, b) => wings(p, b) },
  shawl: {
    on: onChest((p, b) => { p.at({ wide: b.her ? 1 : 1.24 }, (q) => q.add('second', '-18,-10! 0,2 18,-10! 40,8 50,30 42,64 22,98 2,122! -8,90 -20,40').fold('main', '18,2,2 30,36,5 12,96,2')); }),
    over: onChest((p, b) => { p.at({ wide: b.her ? 1 : 1.24 }, (q) => q.line('second', ...[[-6, 116], [-22, 122], [-38, 128], [-54, 136], [-68, 143]].map(([x, y]) => `${x},${y - 4},4 ${x - 3},${y + 17},3`)).add('second', '-18,-12! 2,6 12,44 8,80 0,118! -34,126 -76,150! -78,100 -68,44 -44,8').fold('main', '-14,4,2 -34,50,6 -30,120,2', '-26,6,2 -60,56,6 -66,136,2')); }),
  },
  scarf: { last: (p, b) => scarf(p, b) },
  stethoscope: { on: onChest((p) => p.line('dark', '-20,-6,5 -26,26,5 -14,56,5 2,70,5', '19,-8,5 27,24,5 18,54,5 2,70,5', '2,68,5 4,92,5 20,110,5').dots(METAL, 11, [22, 117]).dots('dark', 4.5, [22, 117])) },
  medals: {
    on: onChest((p, { her }) => {
      const at = (her ? [10, 23, 36] : [18, 33, 48]).map((x, n): Point => [x, 62 - n * 1.5]);
      const ribbons: Paper[] = ['#a8322d', '#2f5489', '#e8dcc0'];
      at.forEach(([x, y], n) => p.add(ribbons[n], `${x - 5.5},${y}! ${x + 5.5},${y - 0.5}! ${x + 5.5},${y + 14}! ${x},${y + 19}! ${x - 5.5},${y + 14}!`));
      p.dots(GOLD, 7.5, ...at.map(([x, y]): Point => [x, y + 25]));
    }),
  },
  sash: {
    on: onChest((p, { her }) => {
      if (her) p.add('light', '18,0! 34,6! -14,134! -30,120!').add('second', '21,2! 31,5! -16,130! -27,120!').add('second', '-26,116! -12,122! -14,136! -8,196! -22,204! -34,192! -30,140!').line('light', '-34,188,4 -8,192,4');
      else p.add('light', '20,0! 42,10! -30,162! -50,146!').add('second', '24,3! 38,9! -32,157! -47,145!').add('second', '-48,138! -30,146! -32,164! -24,232! -40,242! -56,228! -50,170!').line('light', '-55,222,4 -25,227,4');
    }),
  },
  /** Trousers rolled up, and no shoes. */
  barefoot: {
    dress: (o) => {
      const rolled = o.legs === 'boots' || (o.legs === 'trousers' && !o.hoops);
      return { ...o, barefoot: true, foot: undefined, legs: rolled ? 'breeches' : o.legs, legOf: o.legs === 'bare' ? undefined : (o.legOf ?? 'dark'), sockOf: 'skin', boot: rolled ? 0.76 : o.legs === 'shorts' ? undefined : o.boot };
    },
  },
  /** With a child: the clothes go over it. */
  pregnant: { dress: (o) => ({ ...o, belly: 1 }) },
  /** Of a faun: fur down to the hooves, and they bend back. */
  'goat legs': {
    dress: (o) => ({ ...o, legAs: goatLeg }),
    under: (p, b) => { if (!lies(b.pose)) p.at({ x: -44 * b.build.wide, y: -8, rot: b.pose.lean ?? 0 }, (q) => q.add('hair', '14,12! -8,2 -26,-18 -40,-40! -44,-14 -36,4! -48,2! -34,20 -10,30 12,30!')); },
    on: (p, b, o) => { if (o.skirt || o.sleeve?.to !== 0) return; onChest((q, { her }) => q.at({ wide: her ? 0.86 : 1 }, (r) => r.add('hair', '-53,162! -40,172! -34,158! -20,174! -8,164! 2,180! 14,164! 24,174! 36,158! 42,172! 54,160! 57,206! 0,214 -57,206!')))(p, b); },
  },
  /** Baked, and cracked in the oven. */
  'clay skin': {
    dress: (o) => ({ ...o, plate: (p, b, arm, near) => { o.plate?.(p, b, arm, near); if (near && (o.sleeve?.to ?? 1) < 0.9) p.at({ x: arm.elbow[0], y: arm.elbow[1], rot: -arm.bend[1], size: b.build.thick }, (q) => q.line(BAKED, '-13,4,1.5 -4,14,3.5 -8,28,3 2,42,1.5', '11,30,1.5 3,40,3 6,54,1.5')); } }),
    on: (p, b, o) => { if (o.sleeve?.to === 0) onChest((q) => q.line(BAKED, '54,40,2 34,52,5 38,74,5 18,92,4 24,112,2', '34,52,3 20,46,3 12,34,1.5', '18,92,3 2,96,3 -6,110,1.5', '-24,150,2 -14,136,4 -20,122,1.5'))(p, b); },
    last: (p, b) => void p.at(b.head, (q) => q.line(BAKED, '-6,-43,2 0,-28,4.5 -8,-14,4 0,2,3 -4,14,1.5', '0,-28,3 12,-24,1.5', '6,44,2 10,32,3.5 4,24,1.5')),
  },
  /** All over, thickest on the shoulders and the arms: of an ape or a wild man of the woods. */
  'shaggy fur': {
    dress: (o) => ({ ...o, barefoot: true, plate: (p, b, arm, near) => { o.plate?.(p, b, arm, near); p.at({ x: arm.elbow[0], y: arm.elbow[1], rot: -arm.bend[1], size: b.build.thick }, (q) => q.add(near ? 'hair' : 'strand', '-16,-14! -26,4! -18,6! -28,24! -18,26! -26,46! -14,44! -16,60! -4,50! 2,62! 8,46! 18,54! 16,30! 24,28! 16,10! 22,2! 14,-14!').line('strand', '-6,2,1.5 -8,16,4 -10,28,1.5', '6,10,1.5 5,24,4 2,38,1.5')); } }),
    on: (p, b) => onChest((q) => q.add('hair', '-60,-6! -74,18! -62,20! -76,46! -60,46! -70,70! -54,66! -52,86! -38,72! -28,96! -16,80! -4,104! 6,84! 18,106! 28,82! 42,96! 46,72! 62,80! 58,54! 70,48! 60,30! 72,18! 58,4! 44,-12! 8,2! -30,-14!').line('strand', '-40,20,2 -44,38,5 -42,54,2', '-14,34,2 -16,54,5 -12,72,2', '14,30,2 14,52,5 20,70,2', '40,16,2 44,34,5 42,52,2').add('#8a6a58', '2,8! 22,4 40,14 36,30 18,36 4,26'))(p, b),
  },
  tail: { under: (p, b) => tail(p, b) },
  /** On the back and on the head: a hedgehog. */
  spines: { under: (p, b) => quills(p, b, 'back'), on: (p, b) => quills(p, b, 'over'), last: (p, b) => quills(p, b, 'head') },
  'boxing gloves': { dress: (o) => ({ ...o, handAs: (p, b, { wrist: [x, y], bend }) => void p.at({ x, y, rot: -bend[1], size: b.build.head > 1.2 ? 1 : b.her ? 0.92 : 1.05 }, (q) => q.add('light', '-14,-20! 14,-20! 15,-2! -15,-2!').add('#a8322d', '-15,-4! -23,14 -24,34 -12,48 8,50 24,40 26,18 15,-4!').add('#c65a4c', '10,0! 24,4 34,18 32,32 20,34 14,24 8,14!').line('dark', '-13,-14,2.5 13,-14,2.5')) }) },
  /** Sewn on the breast, for everybody to see. */
  'letter A': { on: onChest((p, { her }) => p.at({ x: her ? 10 : 18, y: her ? 62 : 72, size: her ? 1.36 : 1.5 }, (q) => q.open(GOLD, '-25,24! -25,15! -19,12.5! -7.5,-24! 11.5,-24! 23,12.5! 29,15! 29,24! 7,24! 7,15.5! 11,13! 9.5,8! -4.5,8! -6,13! -2,15.5! -2,24!', '-1,-3! 6,-3! 2.5,-14!').open('#b3202a', '-22,21! -22,17! -16,14! -5,-21! 9,-21! 20,14! 26,17! 26,21! 10,21! 10,17! 14,14! 12,5! -7,5! -9,14! -5,17! -5,21!', '-4,0! 9,0! 2.5,-19!'))) },
  /** On the arms, the chest and the neck; the sleeves are rolled up for it, but not those of a uniform. What is on the face: heads.ts. */
  tattoos: {
    dress: (o) => (o.buttoned ? o : { ...o, gloves: undefined, sleeve: { ...o.sleeve, to: Math.min(o.sleeve?.to ?? 1, 0.36), cuff: o.sleeve?.to === 0 ? undefined : o.sleeve?.cuff }, plate: (p, b, arm, near) => { o.plate?.(p, b, arm, near); inkArm(p, b, arm, near); } }),
    on: (p, b, o) => { if (o.sleeve?.to === 0) onChest((q) => q.line(INK, '-34,54,3 -26,40,4 -14,54,3 -4,40,4 8,54,3 18,40,4 30,54,3 40,42,3', '-30,66,3 -20,56,4 -10,66,3 2,56,4 12,66,3 24,56,4 34,66,3').open(INK, '6,76 26,96 6,116 -14,96', '6,83 19,96 6,109 -7,96').dots(INK, 5, [6, 96]))(p, b); },
    last: (p, b) => void p.at(b.head, (q) => q.line(INK, '-16,48,2 -6,56,4 4,50,2', '-17,58,2 -6,66,4 5,60,2')),
  },
  chains: { over: (p, b) => chains(p, b) },
  'wooden leg': {
    leg: (p, b, o) => {
      const [it, k] = [b.legs[0], b.build.thick];
      const cloth: Paper = o.legOf ?? (o.legs === 'bare' ? 'skin' : 'dark');
      const [x, y] = [it.ankle[0] - it.knee[0], it.ankle[1] - it.knee[1]].map((v) => v / Math.hypot(it.ankle[0] - it.knee[0], it.ankle[1] - it.knee[1]));
      p.add(WOOD, limb([...legLimb(it, [30 * k, 26 * k, 14], 1, 0.5), [it.ankle[0] + x * 15, it.ankle[1] + y * 15, 13]], 'end'));
      p.add(cloth, limb(legLimb(it, [54 * k, 45 * k, 34 * k], 0.56), 'both'));
      if (o.hoops) p.add(o.hoops, ...[0.08, 0.2, 0.32, 0.44].map((t) => limb(legLimb(it, [54.5 * k, 45.5 * k, 34 * k], t + 0.055, t), 'both')));
      p.add('dark', limb(legLimb(it, [40 * k, 40 * k, 24 * k], 0.63, 0.57), 'both'));
    },
  },
  hook: { hand: (p, _, { wrist: [x, y], bend }) => void p.at({ x, y, rot: -bend[1] }, (q) => q.add('#7b858e', limb('0,4,8 0,22,8 10,37,8 25,33,7 27,16,2')).add('dark', '-13,-9! 13,-9! 9,9! -9,9!')) },
};

const INK: Paper = '#2c4a5c';
const BAKED: Paper = '#6a4231';
/** Rings, points and a star down the lower arm. */
function inkArm(p: Pen, b: Body, arm: Arm, near: boolean): void {
  if (!near) return;
  const k = b.build.thick;
  const { elbow: [x, y], bend } = arm;
  const ring = (t: number, wide: number) => limb(armLimb(arm, [29 * k, 25 * k, 18 * k], t + wide, t), 'both');
  p.add(INK, ring(0.44, 0.03), ring(0.5, 0.015), ring(0.9, 0.035), ring(0.85, 0.012));
  p.at({ x, y, rot: -bend[1], size: k }, (q) => q.line(INK, '-10,14,2.5 0,22,4 10,14,2.5', '-10,22,2.5 0,30,4 10,22,2.5').open(INK, '0,34 8,43 0,52 -8,43', '0,38 4,43 0,48 -4,43'));
}

/** Fur down to the hock, that is bent the other way, and a hoof. */
const goatLeg: NonNullable<Outfit['legAs']> = (p, b, n) => {
  const [it, k] = [b.legs[n], b.build.thick];
  const { hip, knee, ankle, bend } = it;
  const back = (t: number, far: number): Point => { const a = (bend[1] * Math.PI) / 180; return [knee[0] + (ankle[0] - knee[0]) * t - Math.cos(a) * far * k, knee[1] + (ankle[1] - knee[1]) * t + Math.sin(a) * far * k]; };
  const hock = back(0.46, 24);
  footAt(p, it, 0.98, (q) => q.add('dark', '-13,-9! 14,-9! 24,15! 9,15! 6,8! 3,15! -17,15!'));
  // The shank, and a tuft over the hoof.
  p.add(n ? 'hair' : 'hair', limb([[...hock, 26 * k], [...back(0.74, 11), 19 * k], [...ankle, 19 * k]], 'none')).at({ x: ankle[0], y: ankle[1], rot: -bend[1] }, (q) => q.add('hair', '-10,-18! -17,-2! -9,-5! -6,4! 0,-3! 6,4! 10,-5! 17,-2! 11,-18!'));
  p.add('hair', limb([[...hip, 62 * k], [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2, 60 * k], [...knee, 46 * k], [...back(0.24, 12), 38 * k], [...hock, 25 * k]], 'start'));
  // Locks that hang off the back of it.
  const turn = (from: Point, to: Point) => (Math.atan2(to[0] - from[0], to[1] - from[1]) * -180) / Math.PI;
  p.at({ x: knee[0], y: knee[1], rot: turn(knee, hock), size: k }, (q) => q.add('hair', '-12,-34! -36,-16! -22,-14! -36,6! -20,6! -30,28! -14,24! -18,44! -4,34!'));
  p.at({ x: (hip[0] + knee[0]) / 2, y: (hip[1] + knee[1]) / 2, rot: turn(hip, knee), size: k }, (q) => q.line('strand', '-14,-44,1 -18,-26,4 -12,-8,1', '6,-40,1 2,-20,4 8,-2,1', '-8,0,1 -12,18,4 -6,36,1', '12,4,1 8,22,4 14,40,1', '-2,42,1 -5,58,4 1,74,1'));
};

/** Like that of a lion or of a devil: down from the back, and up again with a tuft. */
function tail(p: Pen, { pose, build }: Body): void {
  const w = build.wide;
  if (lies(pose)) return;
  p.at({ rot: pose.seat ? 0 : (pose.lean ?? 0) * 0.5 }, (q) => q.line('hair', pose.seat ? `${-30 * w},-4,17 -104,14,13 -150,-10,11 -158,-60,9 -138,-96,8` : `${-34 * w},-10,17 -80,34,14 -118,66,12 -160,58,10 -176,14,9 -160,-30,8`)
    .at(pose.seat ? { x: -140, y: -92 } : { x: -161, y: -26 }, (r) => r.add('hair', '-8,8! -22,-10 -18,-34 -2,-44! -4,-36! 12,-52 26,-50! 22,-40! 32,-32! 24,-10 8,8!').line('strand', '-2,2,1 -6,-16,4 2,-34,1', '4,2,1 8,-16,4 18,-36,1')));
}

/** The coat of a hedgehog: points all along a line round the back, a second row over it, and light tips in between. */
function quills(p: Pen, b: Body, where: 'back' | 'over' | 'head'): void {
  const deep: Paper = '#5b4230';
  const pale: Paper = '#87674a';
  /** Round an oval from one angle to the other (0 is up, less is to the back); every point leans a little on. */
  const coat = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, many: number, long: number, inside: string): Knot[] => {
    const at = (deg: number, out: number): Knot => { const a = (deg * Math.PI) / 180; return { x: cx + Math.sin(a) * (rx + out), y: cy - Math.cos(a) * (ry + out), corner: true }; };
    const step = (to - from) / many;
    return [...Array.from({ length: many }, (_, n) => [at(from + step * n, 0), at(from + step * (n + 0.95), long)]).flat(), at(to, 0), ...knotsOf(inside)];
  };
  const tips = (q: Pen, cx: number, cy: number, rx: number, ry: number, from: number, to: number, many: number, long: number) => q.add('#f0dfb8', ...Array.from({ length: many }, (_, n): Joint[] => {
    const a = ((from + ((to - from) * (n + 0.5)) / many) * Math.PI) / 180;
    const c = a - 0.1;
    return [[cx + Math.sin(a) * rx, cy - Math.cos(a) * ry, 1.5], [cx + Math.sin(c) * (rx + long), cy - Math.cos(c) * (ry + long), 4]];
  }).map((l) => limb(l)));
  if (where === 'head') {
    p.at(b.head, (q) => {
      q.add(deep, coat(-4, 0, 40, 46, 52, -140, 12, 24, '-14,30! -8,8 2,-14 22,-26!'));
      q.add(pale, coat(-4, 0, 30, 38, 50, -136, 9, 20, '-12,24! -8,4 2,-14 20,-24!'));
      tips(q, -4, 0, 34, 41, 28, -132, 9, 15);
      tips(q, -4, 0, 22, 27, 20, -120, 6, 13);
      // The ear, a pointed snout with a wet nose, an eye and a smile.
      q.add('#dcbf97', '-24,24! -2,-26! 14,-32 28,-24 36,-9 50,2 61,11! 57,20 42,25 31,35 16,42! 4,46 4,74! -20,74!').add('#c5a176', '-22,30! 2,40 18,43! 32,36 44,25! 30,29 14,31 -6,24!', '12,-31! 26,-27 34,-14! 24,-19 10,-20 2,-25!');
      q.add('#a8825f', blob(-9, -20, 11, 12)).add('#8a5f4a', blob(-7, -19, 6, 7)).add('dark', blob(60.5, 11, 6.6, 6)).line('light', '58,8,1 60.6,6.8,2.2 63,8,1');
      q.add('#2a2230', blob(23, -5, 4.4, 5.8)).add('light', blob(24.6, -7, 1.5)).line('#6b4a34', '16,-14,1.4 22,-17,3 28,-14.6,1.4', '56,18,1 46,21,2.4 37,18,1').add('#d9956f', blob(20, 9, 7, 5.6));
    });
    return;
  }
  p.at({ ...b.chest, wide: (b.chest.wide ?? 1) * (b.her ? 0.84 : 1) }, (q) => {
    if (where === 'back') { q.add(deep, coat(-20, 92, 66, 112, -8, -172, 13, 26, '0,200! 10,90 0,-16!')); return; }
    q.add(pale, coat(-10, 92, 56, 100, -6, -174, 11, 24, '-8,196! -26,90 -6,-10!'));
    tips(q, -14, 92, 60, 104, -12, -168, 11, 18);
    tips(q, -4, 92, 46, 82, -22, -158, 8, 15);
  });
}

/** Where that spot of the chest is. */
const spot = (b: Body, x: number, y: number): Point => { const [k] = turned([{ x, y }], b.chest); return [k.x, k.y]; };
const smooth = ([x, y]: Point): Knot => ({ x, y });
const corner = ([x, y]: Point): Knot => ({ x, y, corner: true });

/** On their back on the ground, and in the air. */
const lies = (pose: Body['pose']) => ((pose.rot ?? 0) < -60 && !pose.up) || (pose.lean ?? 0) < -60;
const falls = (pose: Body['pose']) => !!pose.up && ((pose.rot ?? 0) < 0 || (pose.up > 80 && (pose.lean ?? 0) < -20));
/** Which way loose cloth goes, seen from the body: down, and against the way somebody moves. */
function pull({ pose, legs }: Body): { way: Point; wind: number } {
  if (lies(pose)) return { way: [0, 1], wind: 0 };
  const kneels = Math.max(...legs.map((l) => l.bend[0] - l.bend[1])) > 60 && !pose.up;
  const stride = Math.abs(legs[1].knee[0] - legs[0].knee[0]);
  const [wind, [x, y]]: [number, Point] =
    falls(pose) ? [2.8, [-0.15, -1]]
    : pose.rot ? [2.4, [-1, -0.5]]
    : pose.seat === 'horse' || pose.seat === 'bicycle' ? [1.3, [-1, -0.2]]
    : pose.seat || kneels ? [0, [0, 0]]
    : pose.up ? [(pose.lean ?? 0) > 10 ? 1.25 : pose.up > 50 ? 0.9 : 0.12, [-1, -0.15]]
    : [stride > 60 ? Math.min(0.34, stride / 420) : 0.05, [-1, 0]];
  const a = (-(pose.rot ?? 0) * Math.PI) / 180;
  const [u, v] = [x * wind, 1 + y * wind];
  const far = Math.hypot(u, v) || 1;
  return { way: [(u * Math.cos(a) - v * Math.sin(a)) / far, (u * Math.sin(a) + v * Math.cos(a)) / far], wind };
}

/** From the shoulders nearly to the ground, behind the body. It hangs from the back, trails when somebody runs, and lies in folds where the ground is. */
function cloak(p: Pen, b: Body): void {
  const { pose, her, build, legs } = b;
  // In a bed, in the water and in a high seat one sees only what is on the shoulders.
  if (pose.seat && ['bed', 'sea', 'throne', 'armchair', 'wheelchair', 'car', 'cart', 'bedside', 'bench'].includes(pose.seat)) return;
  const lean = pose.lean ?? 0;
  if (lies(pose)) { p.at(b.chest, (q) => q.add('third', '-26,-12! -70,16 -80,110 -72,210 -86,322! -44,344 -8,328 30,348 66,322! 60,210 68,100 62,20 22,-10!').fold('main', '-58,120,2 -62,210,6 -66,324,12', '40,220,2 44,270,5 40,332,10')); return; }
  const { way, wind } = pull(b);
  const w = her ? 0.8 : 1;
  const long = (build.torso + build.thigh + build.shin) * 0.93 - 190;
  const floor = pose.rot || pose.seat === 'horse' || pose.seat === 'bicycle' || pose.up ? Infinity : Math.max(...legs.flatMap((l) => [l.ankle[1] + 12, l.knee[1] + 18]), pose.seat === 'boat' ? 124 : pose.seat ? 0 : 24);
  const tumbles = falls(pose);
  const chair = !!pose.seat && wind < 0.5;
  const steps = 5;
  /** On from there, and where it meets the ground a little along it. */
  const fall = (from: Point, far: number, more: number, side: number): Point[] => {
    const out: Point[] = [];
    let [x, y] = from;
    for (let n = 1; n <= steps; n++) {
      // Near the body it is held; further down the wind has it, and it waves.
      const t = n / steps;
      const s = far / steps;
      const wave = wind > 0.5 ? Math.sin(n * 1.9 + side) * 0.28 : 0;
      const [dx, dy] = tumbles ? [way[0] - side * way[1] * (0.3 + wave), way[1] + side * way[0] * (0.3 + wave)] : [way[0] * (0.6 + 0.6 * t) + side * more * (1 - wind * 0.3), way[1] + wave];
      const k = s / (Math.hypot(dx, dy) || 1);
      x += dx * k;
      y += dy * k;
      if (y > floor) { x += side < 0 ? -(y - floor) * 0.62 : (y - floor) * 0.1; y = floor; }
      out.push([x, y]);
    }
    return out;
  };
  const puff = Math.min(1, wind) * 26;
  const back = tumbles ? [spot(b, -30 * w, -4), spot(b, 10 * w, -16)] : [spot(b, -52 * w, 14), spot(b, -66 * w - puff * 0.4, 70), spot(b, -66 * w - puff, 138), spot(b, -62 * w - puff * 1.2, 188)];
  const front = tumbles ? [spot(b, -30 * w, 150), spot(b, 20 * w, 156)] : lean > 40 ? [spot(b, 34 * w, 12), spot(b, 40 * w, 40)] : [spot(b, 52 * w, 14), spot(b, 54 * w, 60), spot(b, 42 * w, 130), spot(b, (chair ? -10 : 40 - puff) * w, 188)];
  if (chair) front[3][0] = Math.min(front[3][0], -40);
  const behind = [...back, ...fall(back.at(-1)!, tumbles ? 200 : long, wind > 0.5 ? 0.26 : 0.17, -1)];
  // The legs push it back: it doesn't hang through them.
  if (wind < 0.5 && !pose.seat) for (const q of behind) for (const { hip, knee, ankle } of legs) for (const [m, n] of [[hip, knee], [knee, ankle]]) if (q[1] > m[1] && q[1] <= n[1] + 14 && n[1] - m[1] > 40) q[0] = Math.min(q[0], m[0] + ((n[0] - m[0]) * (q[1] - m[1])) / (n[1] - m[1]) - 36 * build.thick);
  const ahead = [...front, ...fall(front.at(-1)!, tumbles ? 150 : lean > 40 ? 120 : long * (1 - Math.min(0.2, wind * 0.16)), chair ? 0 : wind > 0.5 ? 0.62 : 0.1, 1)];
  const [r, f] = [behind.at(-1)!, ahead.at(-1)!];
  // The hem goes up and down where the folds are.
  const waves = 6;
  const hem = Array.from({ length: waves - 1 }, (_, n): Knot => {
    const t = (n + 1) / waves;
    const deep = (n % 2 ? -7 : 8) * (1 + Math.min(1, wind));
    return smooth([r[0] + (f[0] - r[0]) * t + way[0] * deep, Math.min(floor, r[1] + (f[1] - r[1]) * t + way[1] * deep)]);
  });
  p.add('third', [corner(spot(b, -20 * w, -10)), ...behind.slice(0, -1).map(smooth), corner(r), ...hem, corner(f), ...ahead.slice(0, -1).reverse().map(smooth), corner(spot(b, 18 * w, -8))]);
  const at = (list: Point[], t: number): Point => { const v = t * (list.length - 1); const n = Math.min(list.length - 2, Math.floor(v)); return [list[n][0] + (list[n + 1][0] - list[n][0]) * (v - n), list[n][1] + (list[n + 1][1] - list[n][1]) * (v - n)]; };
  if (!chair) for (const across of wind > 0.5 ? [0.2, 0.46, 0.72] : [0.13, 0.36, 0.62]) p.fold('main', [0.3, 0.5, 0.7, 0.85, 0.995].map((t, n): Joint => { const [[x, y], [u, v]] = [at(behind, t), at(ahead, t)]; return [x + (u - x) * across, y + (v - y) * across, 1 + n * n * 0.62]; }));
}

/** The two great wings of an angel: long feathers, shorter ones over them, and small ones along the arm. */
function wings(p: Pen, b: Body): void {
  const { pose } = b;
  const spread = pose.rot ? -8 : pose.up || pose.seat === 'horse' ? 22 : 0;
  const [white, shade]: Paper[] = ['light', '#d8cdb6'];
  const feathers = ['-150,-92,30 -196,-10,34 -214,92,20 -206,156,5', '-138,-86,30 -176,20,34 -186,122,20 -178,184,5', '-122,-76,30 -152,40,34 -158,142,20 -150,202,5', '-104,-60,30 -128,56,34 -130,152,20 -122,204,5', '-86,-40,30 -104,70,32 -102,150,20 -94,194,5', '-68,-14,30 -80,76,32 -76,140,20 -68,176,5', '-50,14,30 -58,80,32 -52,124,20 -44,152,5'];
  const short = ['-158,-84,28 -184,-20,30 -188,44,5', '-138,-84,28 -160,-2,30 -162,68,5', '-118,-74,28 -136,14,30 -134,82,5', '-98,-56,28 -110,26,30 -106,90,5', '-78,-34,28 -84,38,30 -78,92,5', '-58,-6,28 -60,46,30 -52,88,5'];
  const wing = (q: Pen, near: boolean) => {
    q.line(near ? white : shade, ...feathers);
    if (!near) return;
    q.line(shade, ...short);
    q.add(white, '0,56! -14,10 -44,-52 -88,-104 -134,-126 -168,-108 -182,-66 -170,-36! -156,-30 -148,-48! -138,-24 -122,-20 -116,-40! -106,-10 -92,-4 -86,-20! -76,14 -62,20 -56,4! -46,40 -30,52 -24,40! -14,66');
  };
  // Whoever lies on them has them flat.
  p.at({ ...b.chest, wide: lies(pose) ? 0.42 : b.chest.wide }, (q) => q.at({ x: -14, y: 44, rot: spread }, (r) => r.at({ x: 10, y: -40, rot: 16, size: 0.98 }, (s) => wing(s, false)).at({ x: 0, y: -40 }, (s) => wing(s, true))));
}

/** Round the neck, one end down the front; whoever runs has both ends flying behind. */
function scarf(p: Pen, b: Body): void {
  const { way, wind } = pull(b);
  const flies = wind > 0.5;
  const end = (from: Point, far: number, wave: number): Joint[] => [0, 0.3, 0.65, 1].map((t, n): Joint => [from[0] + way[0] * far * t + (flies ? 0 : wave * t), from[1] + way[1] * far * t + (flies ? Math.sin(n * 1.7 + wave) * 14 : 0), 19 + t * 7]);
  const tail = (of: Paper, line: Joint[]) => {
    const [[x, y], [u, v]] = [line[2], line[3]];
    const far = Math.hypot(u - x, v - y) || 1;
    const [dx, dy] = [(u - x) / far, (v - y) / far];
    // The fringe.
    p.add(of, ...[-9, -3, 3, 9].map((s) => limb([[u - dx * 3 - dy * s, v - dy * 3 + dx * s, 4], [u + dx * 13 - dy * s, v + dy * 13 + dx * s, 3]])));
    p.add(of, limb(line, 'end'));
  };
  if (flies) { tail('second', end(spot(b, -22, 4), 128, 0)); tail('second', end(spot(b, -20, 0), 96, 2)); }
  else tail('second', end(spot(b, -8, 14), 104, (b.pose.lean ?? 0) > 20 ? 0 : -8));
  p.at(b.chest, (q) => q.add('second', '-27,-20! -4,-10 18,-14 25,-20! 32,-4 27,10 8,20 -16,18 -33,6 -35,-8').fold('main', '-28,-6,2 -4,6,4 28,-4,2'));
}

/** Irons round the wrists and a chain between them; it breaks when the arms are too far apart. */
function chains(p: Pen, b: Body): void {
  const iron = ({ wrist: [x, y], bend }: Arm) => p.at({ x, y, rot: -bend[1] }, (q) => q.add('dark', '-14,-13! 0,-10 14,-13! 14,2! 0,5 -14,2!'));
  const [[ax, ay], [bx, by]] = [b.near.wrist, b.far.wrist];
  const far = Math.hypot(bx - ax, by - ay);
  const links = (all: Point[]) => all.forEach(([x, y], n) => {
    if (!n) return;
    const [u, v] = all[n - 1];
    const turn = { x: (x + u) / 2, y: (y + v) / 2, rot: (Math.atan2(y - v, x - u) * 180) / Math.PI };
    if (n % 2) p.at(turn, (q) => q.open(METAL, '-11,0 0,-7 11,0 0,7', '-6,0 0,-3 6,0 0,3'));
    else p.at(turn, (q) => q.line(METAL, '-9,0,5 9,0,5'));
  });
  const LINK = 14;
  if (far > 190) {
    const g = (-(b.pose.rot ?? 0) * Math.PI) / 180;
    for (const [x, y] of [[ax, ay], [bx, by]]) links(Array.from({ length: 6 }, (_, n): Point => [x - Math.sin(g) * n * LINK, y + 4 + Math.cos(g) * n * LINK]));
  } else {
    const long = Math.max(150, far * 1.12);
    // As deep as the length asks for.
    const deep = Math.sqrt(Math.max(0, (long * long - far * far) * 0.2));
    const many = Math.round((long * 1.06) / LINK);
    links(Array.from({ length: many + 1 }, (_, n): Point => { const t = n / many; return [ax + (bx - ax) * t, ay + 4 + (by - ay) * t + 4 * deep * t * (1 - t)]; }));
  }
  iron(b.near);
  iron(b.far);
}
