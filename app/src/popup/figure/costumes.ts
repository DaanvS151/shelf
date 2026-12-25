/** Clothes of long ago and far away: armour, a toga, a kimono, the robe of a king. As in clothes.ts. */
import { armLimb, limb, type Arm, type Body, type Point } from './body';
import { trunk, type Outfit } from './clothes';
import type { Joint, Knot, Paper, Pen, Shape } from './shape';

const STEEL: Paper = '#c6ccd1';
const IRON: Paper = '#9aa3ab';
const GOLD: Paper = '#d3a13a';
const LEATHER: Paper = '#6b4429';

type Edge = (t: number, across: number) => Point;
/** A strip of the skirt: from `t` to `t`, and from here to there across. */
const strip = (edge: Edge, [from, to]: [number, number], [a, b]: [number, number], wider = 0): Knot[] => {
  const many = to - from > 0.7 ? 6 : 2;
  const down = Array.from({ length: many + 1 }, (_, n) => n / many);
  const at = (f: number, across: number): Knot => { const [x, y] = edge(from + (to - from) * f, across); return { x, y, corner: f === 0 || f === 1 }; };
  return [...down.map((f) => at(f, a - wider * f)), ...down.reverse().map((f) => at(f, b + wider * f))];
};
/** Along the upper arm: 0,0 is the shoulder, and down is to the elbow. */
const upper = (p: Pen, { shoulder: [x, y], bend }: Arm, size: number, draw: (q: Pen) => void, turn = 1) => void p.at({ x, y, rot: -bend[0] * turn, size }, draw);
const joints = (p: Pen, b: Body, draw: (q: Pen) => void) => b.legs.forEach(({ knee: [x, y], bend }) => p.at({ x, y, rot: -(bend[0] + bend[1]) / 2, size: b.build.thick * 0.88 }, draw));
const ankles = (p: Pen, b: Body, draw: (q: Pen) => void) => b.legs.forEach(({ ankle: [x, y], bend }) => p.at({ x, y, rot: -bend[1], size: b.build.thick }, draw));
const waist = (b: Body) => (b.her ? 122 : 142);
/** The black tips in white fur. */
const tips = (p: Pen, ...at: Point[]) => p.add('dark', ...at.map(([x, y]): Shape => `${x},${y - 7}! ${x + 4},${y + 3} ${x},${y + 7} ${x - 4},${y + 3}`));

/** What a ghost has instead of feet: the cloth goes on in rags, and away with the draught. */
export function wisps(p: Pen, { legs, build: { thick: k } }: Body): void {
  if (legs.some(({ bend }) => Math.abs(bend[0]) > 40 || Math.abs(bend[1]) > 40)) return;
  const [back, front] = [...legs].sort((a, b) => a.ankle[0] - b.ankle[0]);
  const y = Math.max(back.ankle[1], front.ankle[1]);
  const [from, to] = [back.ankle[0] - 38 * k, front.ankle[0] + 38 * k];
  // As if it hung from somebody who is drawn along slowly.
  const rag = (t: number, back: number, down: number, wide: number): Joint[] => { const x = from + (to - from) * t; return [[x, y - 90, wide * k], [x - back * 0.12, y - 40 + down * 0.3, wide * 0.92 * k], [x - back * 0.48, y - 22 + down * 0.8, wide * 0.55 * k], [x - back, y - 26 + down, 1.5]]; };
  p.add('main', ...[rag(0.1, 150, 18, 46), rag(0.34, 128, 34, 46), rag(0.62, 104, 40, 50), rag(0.85, 62, 42, 44)].map((r) => limb(r)));
}

/** Open at the front over a lighter one, edged with white fur, and a cape of fur on the shoulders. Hers is wider. */
const ROYAL: Outfit = {
  legs: 'bare', legOf: 'dark',
  chest: (p, b) => {
    p.add('main', trunk(b.her, waist(b)));
    p.at({ wide: b.her ? 0.78 : 1 }, (q) => {
      q.add('second', `-4,60! 26,60! 26,${b.her ? 118 : 140}! -8,${b.her ? 118 : 140}!`);
      q.add('light', '-22,-12! 0,2 20,-12! 48,4 66,30 70,78! 44,94 10,96 -30,92!');
      tips(q, [44, 34], [26, 60], [52, 68], [12, 32]);
    });
  },
  skirt: { long: 0.985, flare: [36, 66], folds: 'third' },
  over: (p, b, edge) => {
    p.add('second', strip(edge, [0, 1], [0.44, 0.74], 0.03)).add('light', strip(edge, [0, 1], [0.37, 0.45], 0.02), strip(edge, [0, 1], [0.735, 0.81], 0.02), strip(edge, [0.93, 1], [0.01, 0.4]), strip(edge, [0.93, 1], [0.78, 0.99]));
    tips(p, ...[0.34, 0.54, 0.74, 0.9].flatMap((t) => [edge(t, 0.405), edge(t, 0.775)]));
    p.at(b.chest, (q) => { const w = b.her ? 28 : 50; const y = b.her ? 112 : 134; q.add(GOLD, `${-w},${y}! 0,${y + 7} ${w},${y}! ${w + 1},${y + 12}! 0,${y + 19} ${-w - 1},${y + 12}!`); });
  },
  plate: (p, b, _, near) => { if (near) p.at({ ...b.chest, wide: (b.chest.wide ?? 1) * (b.her ? 0.8 : 1) }, (q) => { q.add('light', '-24,-16! -4,2 8,20! 6,60 0,94! -36,104 -70,104 -92,92! -92,48 -66,12'); tips(q, [-40, 26], [-66, 50], [-20, 58], [-46, 80], [-76, 82], [-12, 26]); }); },
  sleeve: { wide: [38, 42, 46], cuff: 'light', edge: 'second' },
};

export const COSTUMES = {
  /** A white tunic, and over it the great cloth that goes from the far shoulder to the near hip. */
  toga: {
    legs: 'bare', shoeOf: LEATHER,
    chest: (p, b) => {
      const k = b.her ? 0.8 : 1;
      p.add('light', trunk(b.her, waist(b)));
      p.fold('second', '-22,12,2 -26,50,4 -34,96,2', '-6,10,2 -10,44,4 -18,78,2');
      p.at({ wide: k }, (q) => q.add('main', '20,-6! 44,6 62,26 64,60 56,100 54,146! 0,152 -52,146! -58,116! -30,104 0,66 12,24!')
        .fold('second', '40,12,2 30,70,6 -20,134,3', '54,36,2 46,90,6 8,142,3', '26,2,2 16,56,6 -34,118,3'));
    },
    skirt: { long: 0.92, flare: [32, 46], folds: 'second' },
    over: (p, _, edge) => void p.add('third', strip(edge, [0.925, 0.975], [0.008, 0.992])),
    // The end of it is thrown over the far arm.
    plate: (p, b, arm, near) => { if (!near) p.add('main', limb(armLimb(arm, [46, 50, 60].map((w) => w * b.build.thick) as [number, number, number], 0.66), 'end')).fold('second', armLimb(arm, [2, 6, 8], 0.65, 0.12)); },
    sleeve: { of: 'light', to: 0.4, wide: [40, 42, 42], edge: 'second' },
  },
  kimono: {
    legs: 'bare', legOf: 'dark', shoeOf: 'light',
    chest: (p, b) => {
      p.add('main', trunk(b.her, waist(b)));
      p.add('light', '-17,-9! 0,-2 16,-9! 22,4 8,40! -20,6!');
      p.add('skin', '-10,-12! 10,-12! 12,2 6,18! -8,2!');
      p.add('second', '17,-10! 26,0 22,30 -2,72! -12,66! 8,34 12,6!', '-17,-10! -26,0! -6,48 24,104! 34,94! 8,44 -8,6!');
    },
    skirt: { long: 0.95, flare: [26, 32], folds: 'second', slit: true },
    over: (p, b, edge) => {
      if (b.her) for (const [t, across] of [[0.94, 0.2], [0.8, 0.12], [0.86, 0.44], [0.95, 0.8], [0.72, 0.3]] as const) { const [x, y] = edge(t, across); p.at({ x, y, size: 0.9 }, (q) => q.dots('light', 5.5, [0, -8], [7.6, -2.5], [4.7, 6.5], [-4.7, 6.5], [-7.6, -2.5])); }
      p.at(b.chest, (q) => void (b.her ? q.add('dark', '-32,76! 0,82 34,76! 27,124! 0,130 -28,124!').line('second', '-31,100,6 0,105,6 30,100,6').add('dark', '-34,72! -56,66 -66,82 -58,106 -34,110!') : q.add('dark', '-50,126! 0,132 50,126! 52,146! 0,153 -52,146!').add('dark', '10,138! 26,136! 22,190! 12,196! 14,160!')));
    },
    // The sleeve is a wide bag that hangs from the lower arm.
    plate: (p, b, arm, near) => {
      const { elbow: [x, y], wrist: [u, v] } = arm;
      const r = ((b.pose.rot ?? 0) * Math.PI) / 180;
      const [gx, gy] = [Math.sin(r), Math.cos(r)];
      const far = Math.hypot(u - x, v - y) || 1;
      const flat = Math.sqrt(Math.max(0, 1 - (((u - x) * gx + (v - y) * gy) / far) ** 2));
      const deep = (12 + 44 * flat) * b.build.thick;
      // Under an arm that hangs down it is behind it.
      const [bx, by] = [-gy * (1 - flat) * 26, gx * (1 - flat) * 26];
      const bag: Knot[] = [
        { x: x - gx * 12, y: y - gy * 12 }, { x: u - gx * 9, y: v - gy * 9, corner: true }, { x: u + gx * deep + bx, y: v + gy * deep + by },
        { x: (x + u) / 2 + gx * (deep + 7) + bx * 1.3, y: (y + v) / 2 + gy * (deep + 7) + by * 1.3 }, { x: x + gx * deep * 0.8 - 6 + bx, y: y + gy * deep * 0.8 + by }, { x: x - 14, y: y + 4 },
      ];
      if (near) p.at({ x: 4, y: 2 }, (q) => q.add('second', bag));
      p.add('main', bag);
    },
    sleeve: { wide: [38, 42, 40], edge: 'second' },
  },
  /** A coat of steel under a coloured one with a cross. */
  armour: {
    legs: 'trousers', legOf: STEEL, shoeOf: STEEL, gloves: STEEL,
    chest: (p, b) => {
      p.add('main', trunk(b.her, waist(b)));
      p.add(IRON, '-24,-10! 0,-4 22,-11! 34,8 2,26 -34,8!');
      p.at({ wide: b.her ? 0.78 : 1 }, (q) => q.add('light', '0,38! 16,38! 16,60! 40,60! 40,75! 16,75! 16,122! 0,122! 0,75! -24,75! -24,60! 0,60!'));
    },
    skirt: { long: 0.33, flare: [26, 38], folds: 'second' },
    over: (p, b) => {
      p.at(b.chest, (q) => { const w = b.her ? 29 : 51; const y = b.her ? 116 : 138; q.add('dark', `${-w},${y}! 0,${y + 7} ${w},${y}! ${w + 1},${y + 14}! 0,${y + 21} ${-w - 1},${y + 14}!`).add(GOLD, `-3,${y + 4}! 14,${y + 3}! 14,${y + 21}! -3,${y + 22}!`); });
      joints(p, b, (q) => q.line(IRON, '-20,-15,4 0,-20,4 21,-15,4', '-19,20,4 0,16,4 19,20,4').add('light', '2,-15 18,-8 20,4 8,16 -10,14 -17,0 -12,-12'));
    },
    plate: (p, b, arm) => {
      const [x, y] = arm.elbow;
      p.add(IRON, limb(armLimb(arm, [30, 30, 34].map((w) => w * b.build.thick) as [number, number, number], 1, 0.86), 'both')).at({ x, y, size: b.build.thick }, (q) => q.dots(IRON, 20, [0, 0]));
      upper(p, arm, b.build.thick, (q) => q.add(IRON, '-29,-2! -26,24! -28,44! 0,52 27,44! 25,24! 29,-2!').add(STEEL, '-22,-18! 0,-30 20,-20 28,2 25,24! 0,31 -26,24! -29,2'));
      p.at({ x, y, size: b.build.thick }, (q) => q.dots(STEEL, 13, [0, 0]));
    },
    sleeve: { of: STEEL, edge: IRON, wide: [36, 32, 26] },
  },
  /** Bands of steel over a red tunic, and strips of leather over the skirt. */
  'roman armour': {
    legs: 'bare', shoeOf: LEATHER,
    chest: (p, b) => {
      p.add(STEEL, trunk(b.her, waist(b)));
      p.add('main', '-22,-10! 0,-3 21,-11! 30,8 8,24 -8,22 -30,9!');
      p.at({ wide: b.her ? 0.62 : 1 }, (q) => q.line(IRON, ...[50, 72, 94, 116].map((y) => `-52,${y},4 0,${y + 8},4 52,${y},4`)));
    },
    skirt: { long: 0.36, flare: [28, 42], folds: LEATHER },
    over: (p, b, edge) => {
      for (let n = 0; n < 6; n++) p.add(LEATHER, strip(edge, [0.12, 0.66], [0.03 + n * 0.16, 0.03 + n * 0.16 + 0.115], 0.012));
      p.at(b.chest, (q) => { const w = b.her ? 29 : 51; const y = b.her ? 114 : 136; q.add(LEATHER, `${-w},${y}! 0,${y + 7} ${w},${y}! ${w + 1},${y + 16}! 0,${y + 23} ${-w - 1},${y + 16}!`).add(GOLD, `-5,${y + 5}! 14,${y + 4}! 14,${y + 23}! -5,${y + 24}!`); });
      p.dots(GOLD, 5, ...Array.from({ length: 6 }, (_, n) => edge(0.6, 0.0875 + n * 0.16)));
      ankles(p, b, (q) => q.line(LEATHER, '-11,-8,5 11,-15,5', '-12,-24,5 12,-31,5', '-13,-40,5 14,-47,5', '-13,-15,4 12,-6,4', '-14,-31,4 13,-22,4'));
    },
    plate: (p, b, arm) => upper(p, arm, b.build.thick, (q) => q.add(STEEL, '-25,-16! 0,-30 22,-20 28,0 27,24! 0,32 -27,24! -30,0').line(IRON, '-28,-2,4 0,6,4 28,-2,4', '-28,14,4 0,22,4 28,14,4')),
    sleeve: { to: 0.44, wide: [40, 41, 40], edge: 'main' },
  },
  /** Small plates tied together with cord, large ones on the shoulders, and wide trousers. */
  'samurai armour': {
    legs: 'wide', legOf: 'dark', shoeOf: 'light', gloves: 'dark',
    chest: (p, b) => {
      p.add('main', trunk(b.her, waist(b)));
      p.add('dark', '-22,-10! 0,0 21,-11! 32,8 6,32 -32,8!');
      p.at({ wide: b.her ? 0.62 : 1 }, (q) => q.line('light', ...[44, 53, 78, 87, 112, 121].map((y) => `-50,${y},3 0,${y + 7},3 50,${y},3`)));
    },
    skirt: { long: 0.3, flare: [32, 50], folds: 'main' },
    over: (p, b, edge) => {
      // The pleats of the trousers.
      const k = b.build.thick;
      b.legs.forEach(({ knee: [x, y], bend }) => p.at({ x, y, rot: -bend[1] }, (q) => q.fold('second', `${-10 * k},-20,1 ${-12 * k},50,3 ${-16 * k},140,6`, `${10 * k},-20,1 ${9 * k},50,3 ${10 * k},140,6`)));
      // Four hanging plates with rows of cord.
      const rows = (t: number) => [0, 1, 2, 3].map((n) => [edge(t, 0.02 + n * 0.25), edge(t, 0.23 + n * 0.25)].map(([x, y]) => `${x},${y},3`).join(' '));
      p.line('light', ...rows(0.3), ...rows(0.36), ...rows(0.6), ...rows(0.66)).line('dark', ...[0.25, 0.5, 0.75].map((a) => [0.1, 0.4, 0.72].map((t) => { const [x, y] = edge(t, a); return `${x},${y},5`; }).join(' ')));
      p.at(b.chest, (q) => { const w = b.her ? 29 : 51; const y = b.her ? 114 : 134; q.add(GOLD, `${-w},${y}! 0,${y + 7} ${w},${y}! ${w + 1},${y + 14}! 0,${y + 21} ${-w - 1},${y + 14}!`); });
    },
    plate: (p, b, arm) => upper(p, arm, b.build.thick, (q) => q.add('main', '-24,-24! 0,-30 24,-24! 31,46! 0,53 -31,46!').line('light', ...[-8, 0, 22, 30].map((y) => `-28,${y},3 0,${y + 6},3 28,${y},3`)), 0.8),
    sleeve: { of: 'dark', edge: 'dark', wide: [38, 42, 28] },
  },
  'royal robe': { ...ROYAL, skirt: { long: 0.985, flare: [40, 100], folds: 'third' }, his: ROYAL },
} satisfies Record<string, Outfit>;
